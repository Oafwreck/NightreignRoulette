(function () {
  'use strict';
  const S = window.NR_STATE;
  const chars = window.NR_CHARACTERS;
  const { targets, challenges } = window.NR_EXPEDITION;
  const byId = (list, id) => list.find(item => item.id === id);
  const ids = list => list.map(item => item.id);
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const pressed = (button, value) => button.setAttribute('aria-pressed', String(value));
  const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const emblem = c => `<span class="emblem">${window.getNightfarerEmblemSVG(c.emblem)}</span>`;
  const tag = text => `<small class="tag">${text}</small>`;
  const percentage = (count, total) => ((total ? count / total : 0) * 100).toFixed(1) + '%';
  const tabs = all('[role="tab"]');
  const players = [$('player-name-0'), $('player-name-1'), $('player-name-2')];
  const ticker = $('wheel-live-ticker');
  const spin = $('spin-btn');
  const clear = $('clear-history-btn');
  const custom = $('custom-challenge');
  const overlay = $('result-overlay');
  let storage;
  try { storage = window.localStorage; } catch { /* A blocked origin can still spin and share. */ }
  const local = S.load(storage);
  const shared = S.decode(location.hash);
  const state = shared || local;
  state.history = local.history;
  let linkedResult = Boolean(shared?.result);
  let busy = false;
  let pendingHash = false;
  let clearTimer, toastTimer;
  const audio = new window.NightreignAudio();
  const wheel = new window.AstrolabeWheel($('roulette-canvas'), {
    audio,
    onSliceTick: entry => {
      ticker.textContent = entry.challenge
        ? `${entry.nameJa}　—　${entry.challenge.name}`
        : `${entry.nameJa}　${entry.nameEn}`;
    }
  });

  function persist() {
    local.history = state.history;
    let saved = S.save(storage, local);
    if (shared && !pendingHash) {
      try { history.replaceState(null, '', S.encode(state)); } catch { saved = false; }
    }
    $('storage-warning').hidden = saved;
  }

  function selectTab(tab) {
    for (const button of tabs) {
      const selected = button === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      $(button.getAttribute('aria-controls')).hidden = !selected;
    }
    unarmClear();
    tab.focus();
  }

  tabs.forEach((tab, i) => {
    tab.onclick = () => selectTab(tab);
    tab.onkeydown = e => {
      const next = { ArrowLeft: (i + 2) % 3, ArrowRight: (i + 1) % 3, Home: 0, End: 2 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      selectTab(tabs[next]);
    };
  });

  const presets = {
    all: ids(chars),
    base: ids(chars.filter(c => c.category !== 'dlc')),
    initial: ids(chars.filter(c => c.category === 'initial'))
  };
  const targetPresets = { all: ids(targets), base: ids(targets.filter(t => !t.dlc)) };
  const challengePresets = {
    all: ids(challenges),
    pick3: ['starter_only', 'no_signature', 'no_church']
  };

  function toggle(list, id) {
    if (list.includes(id)) list.splice(list.indexOf(id), 1);
    else list.push(id);
  }

  function buildRoster() {
    $('roster-grid').innerHTML = chars.map(c => `
      <div class="candidate" style="--char-accent:${c.sliceAccent}">
        <button class="nightfarer" data-char-id="${c.id}">
          ${emblem(c)}
          <span><strong>${c.nameJa}</strong>${c.category === 'initial' ? '' : tag(c.category === 'dlc' ? 'DLC' : '解放')}
          <small class="weapon">${c.weapon}</small></span>
        </button>
        <span class="chance"></span>
        <div class="stepper">
          <button data-step="-1" aria-label="${c.nameJa}の重みを減らす">−</button>
          <span class="weight"></span>
          <button data-step="1" aria-label="${c.nameJa}の重みを増やす">＋</button>
        </div>
      </div>`).join('');
    $('targets').innerHTML = targets.map(t => `
      <button data-target="${t.id}">${t.name}${t.dlc ? tag('DLC') : ''}
        <small>弱点　${t.weakness}</small>
      </button>`).join('');
    renderChallenges();
  }

  function renderChallenges() {
    $('challenges').innerHTML = [...challenges, ...state.customChallenges].map(c => `
      <div class="challenge">
        <button data-challenge="${c.id}" aria-pressed="${state.challengeIds.includes(c.id)}">
          <span>${esc(c.name)}${c.detail ? `<small>${esc(c.detail)}</small>` : ''}</span>
        </button>
        ${c.detail ? '' : `<button data-remove="${c.id}" aria-label="${esc(c.name)}を削除">${icon('trash')}</button>`}
      </div>`).join('');
  }

  function syncRoster() {
    const pool = S.enabled(state);
    const total = pool.reduce((sum, item) => sum + item.weight, 0);
    const entries = S.wheelEntries(state);
    const vows = S.activeChallenges(state);
    $('pool-count').textContent = `${pool.length} / ${chars.length}`;

    all('.candidate').forEach((row, i) => {
      const id = chars[i].id;
      const included = state.enabledIds.includes(id);
      const weight = state.weights[id];
      pressed(row.querySelector('.nightfarer'), included);
      row.classList.toggle('off', !included);
      row.querySelector('.chance').textContent = included ? percentage(weight, total) : '—';
      row.querySelector('.weight').textContent = '×' + weight;
      row.querySelectorAll('[data-step]').forEach(b => {
        const next = weight + Number(b.dataset.step);
        b.disabled = busy || !included || next < 1 || next > 5;
      });
    });

    const meta = $('wheel-count-meta');
    if (state.challengeEnabled && pool.length && vows.length) {
      meta.textContent = state.wheelSplit > 1
        ? `盤面項目：${pool.length}夜渡り × ${vows.length}縛り（細分化シャッフル）＝ ${entries.length}項目`
        : `盤面項目：${pool.length}夜渡り × ${vows.length}縛り ＝ ${entries.length}項目`;
      meta.hidden = false;
    } else if (state.wheelSplit > 1 && pool.length) {
      meta.textContent = `盤面項目：${pool.length}夜渡り × ${state.wheelSplit}分割シャッフル ＝ ${entries.length}項目`;
      meta.hidden = false;
    } else {
      meta.hidden = true;
    }

    const last = state.result?.members.at(-1);
    const prevHighlightValid = wheel.highlightedId && entries.some(e => e.id === wheel.highlightedId && e.charId === last?.charId);
    const selectedEntryId = prevHighlightValid
      ? wheel.highlightedId
      : last
        ? S.entryId(last.charId, state.challengeEnabled ? last.challenge?.id || null : null)
        : null;
    wheel.setItems(entries, selectedEntryId);
    ticker.textContent = last ? describeMember(last, state.partySize) : '円環を回し、夜渡りを定めよ';
    $('roulette-canvas').setAttribute('aria-label', entries.length
      ? `夜渡りの抽選円環（全${entries.length}項目）`
      : '夜渡りの抽選円環（候補なし）');
  }

  function syncPreset(button, pool, chosen) {
    pressed(button, pool.length === chosen.length && pool.every(id => chosen.includes(id)));
  }

  function syncControls() {
    audio.setEnabled(state.soundEnabled);
    pressed($('sound-toggle-btn'), state.soundEnabled);
    $('sound-toggle-btn').textContent = state.soundEnabled ? '効果音 ON' : '効果音 OFF';
    pressed($('fast-toggle-btn'), state.fastSpin);
    all('[data-party-size]').forEach(b => pressed(b, Number(b.dataset.partySize) === state.partySize));
    all('[data-wheel-split]').forEach(b => pressed(b, Number(b.dataset.wheelSplit) === state.wheelSplit));
    $('shuffle-wheel-btn').hidden = state.wheelSplit <= 1;
    $('player-names-wrap').hidden = state.partySize === 1;
    players.forEach((input, i) => {
      input.parentElement.hidden = i >= state.partySize;
      if (input !== document.activeElement) input.value = state.playerNames[i];
    });
    $('opt-avoid-repeat').checked = state.avoidRepeat;
    $('opt-unique-party').checked = state.uniqueInParty;
    $('opt-unique-party-wrap').hidden = state.partySize === 1;
    for (const id of ['target', 'challenge']) {
      const on = state[id + 'Enabled'];
      pressed($(id + '-toggle'), on);
      $(id + '-options').hidden = !on;
    }
    all('[data-target]').forEach(b => pressed(b, state.targetIds.includes(b.dataset.target)));
    all('[data-challenge]').forEach(b => pressed(b, state.challengeIds.includes(b.dataset.challenge)));
    all('[data-preset]').forEach(b => syncPreset(b, presets[b.dataset.preset], state.enabledIds));
    all('[data-target-preset]').forEach(b => syncPreset(b, targetPresets[b.dataset.targetPreset], state.targetIds));
    all('[data-challenge-preset]').forEach(b => syncPreset(b, challengePresets[b.dataset.challengePreset], state.challengeIds));
    syncValidation();
  }

  function syncValidation() {
    const error = S.validation(state);
    $('status-notice').hidden = !error;
    $('notice-text').textContent = error?.[1] || '';
    spin.disabled = busy || Boolean(error);
    $('spin-btn-text').textContent = busy
      ? '選定中…'
      : state.partySize === 1
        ? (state.challengeEnabled ? '夜渡り×縛りを選ぶ' : '夜渡りを選ぶ')
        : `${state.partySize}人編成を選ぶ`;
    all('[data-reroll]').forEach(b => { b.disabled = spin.disabled; });
  }

  $('fix-btn').onclick = () => {
    const error = S.validation(state);
    if (!error) return;
    selectTab($('tab-' + error[0]));
    const selector = error[0] === 'roster' ? '[data-preset]' :
      state.targetEnabled && !state.targetIds.length ? '[data-target]' : '[data-challenge]';
    document.querySelector(selector)?.focus();
  };

  function describeMember(m, size) {
    const c = byId(chars, m.charId);
    const base = size === 1 ? c.nameJa : `${m.player}：${c.nameJa}`;
    return m.challenge ? `${base}　—　${m.challenge.name}` : (size === 1 ? `${c.nameJa}　${c.nameEn}` : base);
  }

  function renderSlots(members = state.result?.members || [], active = -1) {
    $('slots').hidden = state.partySize === 1;
    $('slots').innerHTML = Array.from({ length: state.partySize }, (_, i) => {
      const current = active === i;
      const c = byId(chars, members[i]?.charId);
      return `<div class="${current ? 'active' : c ? 'decided' : ''}">
        <small>P${i + 1}　${esc(S.playerName(state, i))}</small>
        ${current ? '選定中…' : c ? c.nameJa : '待機'}
      </div>`;
    }).join('');
  }

  function renderResult(openCeremonialOverlay = false) {
    const r = state.result;
    $('result-section').hidden = !r;
    $('copy-result-btn').hidden = !r;
    $('share-result-btn').hidden = !r;

    if (!r) {
      $('result-content').innerHTML = '';
      closeOverlay();
      return;
    }

    // Minimalist 1-line summary bar beneath the wheel (Name + Challenge only)
    const primaryParts = r.members.map(m => {
      const c = byId(chars, m.charId);
      const name = r.partySize === 1 ? c.nameJa : `${esc(m.player)}：${c.nameJa}`;
      return m.challenge ? `${name}（${esc(m.challenge.name)}）` : name;
    });
    const t = state.targetEnabled ? byId(targets, r.targetId) : null;
    $('result-content').innerHTML = `
      <span class="strip-primary">${primaryParts.join(' ／ ')}</span>
      ${t ? `<span class="strip-sub">標的：${t.name}（弱点：${t.weakness}）</span>` : ''}
    `;

    // Build Dramatic FromSoftware Ceremonial Overlay (ONLY Character Name + Challenge if ON)
    const firstChar = byId(chars, r.members[0].charId);
    $('overlay-watermark').innerHTML = window.getNightfarerEmblemSVG(firstChar.emblem);
    $('overlay-inscription').textContent = r.partySize === 1
      ? (state.challengeEnabled ? 'NIGHTFARER & VOW CHOSEN' : 'NIGHTFARER CHOSEN')
      : 'EXPEDITION FORMED';

    let bodyHtml = '';
    if (r.partySize === 1) {
      const m = r.members[0];
      const c = byId(chars, m.charId);
      const vow = state.challengeEnabled ? m.challenge : null;
      const detail = vow ? byId(challenges, vow.id)?.detail : '';
      bodyHtml += `<p class="fs-solo-hero" data-echo="${c.nameJa}">${c.nameJa}</p>`;
      if (vow) {
        bodyHtml += `
          <div class="fs-vow-block">
            <span class="fs-vow-label">縛り内容</span>
            <p class="fs-vow-name">${esc(vow.name)}</p>
            ${detail ? `<p class="fs-vow-detail">${esc(detail)}</p>` : ''}
          </div>
        `;
      }
    } else {
      bodyHtml += `<div class="fs-party-row">`;
      r.members.forEach((m, i) => {
        const c = byId(chars, m.charId);
        const vow = state.challengeEnabled ? m.challenge : null;
        bodyHtml += `
          <div class="fs-party-slot">
            <span class="fs-party-player">P${i + 1}　${esc(m.player)}</span>
            <strong class="fs-party-char">${c.nameJa}</strong>
            ${vow ? `<span class="fs-party-vow">${esc(vow.name)}</span>` : ''}
            <button class="fs-slot-reroll" data-reroll="${i}" aria-label="${esc(m.player)}を引き直す">${icon('roll')}引き直す</button>
          </div>
        `;
      });
      bodyHtml += `</div>`;
    }

    if (t) {
      bodyHtml += `<p class="fs-target-line">標的：${t.name}　／　弱点：${t.weakness}</p>`;
    }

    $('overlay-body').innerHTML = bodyHtml;
    syncValidation();

    if (openCeremonialOverlay) {
      openOverlay();
    }
  }

  function openOverlay() {
    if (!state.result) return;
    overlay.hidden = false;
    // Restart CSS reveal animations cleanly
    const banner = overlay.querySelector('.fromsoft-banner');
    if (banner) {
      banner.style.animation = 'none';
      void banner.offsetWidth;
      banner.style.animation = '';
    }
    $('overlay-spin-btn')?.focus({ preventScroll: true });
  }

  function closeOverlay() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    spin.focus({ preventScroll: true });
  }

  const clock = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function renderHistory() {
    const members = state.history.flatMap(entry => entry.members);
    $('stats').innerHTML = chars.map(c => {
      const count = members.filter(m => m.charId === c.id).length;
      const rate = percentage(count, members.length);
      return `<li>${c.nameJa}<span class="track"><span style="width:${rate};background:${c.sliceAccent}"></span></span>
        <b>${count}回</b><small>${rate}</small></li>`;
    }).join('');
    $('history-count').textContent = state.history.length + '件';
    clear.hidden = !state.history.length;
    $('history-list').innerHTML = state.history.map(entry => {
      const target = byId(targets, entry.targetId);
      return `<li><time>${clock.format(entry.timestamp)}</time><div>
        ${entry.members.map(m => {
          const c = byId(chars, m.charId);
          const base = entry.partySize > 1 ? `${esc(m.player)}：${c.nameJa}` : c.nameJa;
          return m.challenge ? `${base}（${esc(m.challenge.name)}）` : base;
        }).join(' ／ ')}
        ${target ? `<small>標的　${target.name}</small>` : ''}
      </div></li>`;
    }).join('') || '<li class="empty">円環を回すと、ここに出撃編成が記録されます。</li>';
  }

  function updateSettings(changePool = false) {
    const previous = state.result;
    S.reconcile(state);
    if (changePool || (previous && !state.result)) syncRoster();
    else if (state.result) {
      const active = state.result.members.at(-1);
      if (active) ticker.textContent = describeMember(active, state.partySize);
    }
    syncControls();
    renderSlots();
    renderResult(false);
    persist();
  }

  function bindToggle(id, field, event = 'onclick', rebuildWheel = false) {
    $(id)[event] = () => {
      if (busy) return;
      state[field] = !state[field];
      updateSettings(rebuildWheel);
    };
  }
  bindToggle('fast-toggle-btn', 'fastSpin');
  bindToggle('sound-toggle-btn', 'soundEnabled');
  bindToggle('opt-avoid-repeat', 'avoidRepeat', 'onchange');
  bindToggle('opt-unique-party', 'uniqueInParty', 'onchange');
  bindToggle('target-toggle', 'targetEnabled');
  bindToggle('challenge-toggle', 'challengeEnabled', 'onclick', true);

  players.forEach((input, i) => {
    input.oninput = () => {
      if (busy) return;
      state.playerNames[i] = input.value.slice(0, 16);
      updateSettings();
    };
  });

  $('expedition').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || busy) return;
    const d = button.dataset;
    let rebuildWheel = false;
    if (d.partySize) state.partySize = Number(d.partySize);
    else if (d.wheelSplit) {
      state.wheelSplit = Number(d.wheelSplit);
      if (state.wheelSplit > 1) state.shuffleSeed = S.nextSeed();
      rebuildWheel = true;
    } else if (button === $('shuffle-wheel-btn')) {
      state.shuffleSeed = S.nextSeed();
      rebuildWheel = true;
    } else if (d.targetPreset) state.targetIds = [...targetPresets[d.targetPreset]];
    else if (d.target) toggle(state.targetIds, d.target);
    else if (d.challengePreset) {
      state.challengeIds = [...challengePresets[d.challengePreset]];
      rebuildWheel = true;
    } else if (d.challenge) {
      toggle(state.challengeIds, d.challenge);
      rebuildWheel = true;
    } else if (d.remove) {
      state.customChallenges = state.customChallenges.filter(c => c.id !== d.remove);
      state.challengeIds = state.challengeIds.filter(id => id !== d.remove);
      renderChallenges();
      custom.focus();
      rebuildWheel = true;
    } else return;
    updateSettings(rebuildWheel);
  });

  custom.oninput = () => custom.setCustomValidity('');
  $('add-challenge').onsubmit = e => {
    e.preventDefault();
    if (busy) return;
    const name = custom.value.trim();
    if (!name || name.length > 40) {
      custom.setCustomValidity('縛り内容を1〜40文字で入力してください。');
      custom.reportValidity();
      return;
    }
    let serial = Date.now();
    while (state.customChallenges.some(c => c.id === 'custom-' + serial)) serial++;
    const id = 'custom-' + serial;
    state.customChallenges.push({ id, name });
    state.challengeIds.push(id);
    custom.value = '';
    renderChallenges();
    updateSettings(true);
    custom.focus();
  };

  $('roster').onclick = e => {
    const button = e.target.closest('button');
    if (busy || !button) return;
    const d = button.dataset;
    if (d.preset) state.enabledIds = [...presets[d.preset]];
    else if (d.charId) toggle(state.enabledIds, d.charId);
    else if (d.step) {
      const id = button.closest('.candidate').querySelector('.nightfarer').dataset.charId;
      if (!state.enabledIds.includes(id)) return;
      state.weights[id] = Math.max(1, Math.min(5, state.weights[id] + Number(d.step)));
    } else if (button === $('reset-weights')) state.weights = S.defaults().weights;
    else return;
    updateSettings(true);
  };

  function unarmClear() {
    clearTimeout(clearTimer);
    clearTimer = null;
    clear.textContent = '消去';
    clear.classList.remove('danger');
  }

  clear.onclick = () => {
    if (busy) return;
    if (!clearTimer) {
      clear.textContent = 'もう一度押して消去';
      clear.classList.add('danger');
      clearTimer = setTimeout(unarmClear, 4000);
      return;
    }
    unarmClear();
    state.history = [];
    state.lastResultIds = [];
    renderHistory();
    persist();
    $('tab-history').focus();
  };

  let lockedControls = [];
  function lock(running) {
    busy = running;
    $('stage').setAttribute('aria-busy', String(busy));
    if (busy) {
      lockedControls = all('[role="tabpanel"] button, [role="tabpanel"] input, .header-actions button, #result-section button, #result-overlay button')
        .filter(control => !control.disabled);
    }
    for (const control of lockedControls) control.disabled = busy;
    if (!busy) lockedControls = [];
    syncValidation();
  }

  async function roll(part = 'all') {
    if (busy) return;
    const next = S.draw(state, part);
    if (!next) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    unarmClear();
    closeOverlay();
    lock(true);
    try {
      const members = part === 'all' ? [] : [...next.members];
      for (let i = 0; i < next.partySize; i++) {
        if (part !== 'all' && part !== i) continue;
        renderSlots(members, i);
        const targetEntryId = S.pickEntryForDraw(
          wheel.items,
          next.members[i].charId,
          state.challengeEnabled ? next.members[i].challenge?.id || null : null
        );
        const winner = await wheel.spin({
          targetId: targetEntryId,
          fast: state.fastSpin || next.partySize > 1,
          reducedMotion
        });
        if (!winner) throw new Error('No winner');
        members[i] = next.members[i];
        ticker.textContent = describeMember(members[i], next.partySize);
        renderSlots(members);
        if (part === 'all' && !reducedMotion && i + 1 < next.partySize) {
          await new Promise(resolve => setTimeout(resolve, 650));
        }
      }
      if (linkedResult) next.timestamp = Date.now();
      S.commit(state, next, linkedResult ? 'all' : part);
      linkedResult = false;
      persist();
      renderResult(true);
      renderHistory();
    } catch {
      syncRoster();
      notify('選定に失敗しました。もう一度お試しください。', true);
    } finally {
      renderSlots();
      lock(false);
      if (pendingHash) location.reload();
    }
  }

  spin.onclick = () => roll();
  $('roulette-canvas').onclick = () => roll();
  $('open-overlay-btn').onclick = () => openOverlay();
  $('overlay-spin-btn').onclick = () => roll();

  overlay.addEventListener('click', e => {
    if (e.target.closest('[data-close-overlay]')) {
      closeOverlay();
      return;
    }
    const rerollBtn = e.target.closest('[data-reroll]');
    if (rerollBtn && !rerollBtn.disabled) {
      const part = rerollBtn.dataset.reroll;
      roll(/^\d+$/.test(part) ? Number(part) : part);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !overlay.hidden) {
      e.preventDefault();
      closeOverlay();
      return;
    }
    if (e.code !== 'Space' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select, button, [contenteditable]')) return;
    e.preventDefault();
    if (!e.repeat) roll();
  });

  window.addEventListener('hashchange', () => {
    if (busy) pendingHash = true;
    else location.reload();
  });

  function shareText(r) {
    const lines = ['【ELDEN RING NIGHTREIGN 夜渡りルーレット】'];
    for (const m of r.members) {
      const c = byId(chars, m.charId);
      const base = r.partySize === 1 ? c.nameJa : `${m.player}：${c.nameJa}`;
      lines.push(m.challenge ? `${base} ／ 縛り：${m.challenge.name}` : base);
    }
    const t = state.targetEnabled ? byId(targets, r.targetId) : null;
    if (t) lines.push(`標的：${t.name}（弱点：${t.weakness}）`);
    return lines.join('\n');
  }

  function notify(text, error = false) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').classList.toggle('danger', error);
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2000);
  }

  async function copy(button, share) {
    if (busy || (!share && !state.result)) return;
    let text;
    try {
      text = share ? location.href.split('#')[0] + S.encode(state) : shareText(state.result);
    } catch {
      notify('URLが長すぎます。カスタム縛りを減らしてください。', true);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      const label = button.querySelector('span');
      clearTimeout(button.resetTimer);
      button.originalLabel ??= label.textContent;
      label.textContent = 'コピー済み';
      button.classList.add('done');
      notify(share ? '共有URLをコピーしました' : '結果をコピーしました');
      button.resetTimer = setTimeout(() => {
        label.textContent = button.originalLabel;
        button.classList.remove('done');
      }, 2000);
    } catch {
      window.prompt('自動コピーが使えません。以下を選択してコピーしてください。', text);
    }
  }

  $('copy-result-btn').onclick = e => copy(e.currentTarget, false);
  $('overlay-copy-btn').onclick = e => copy(e.currentTarget, false);
  all('[data-share]').forEach(button => { button.onclick = () => copy(button, true); });

  buildRoster();
  syncControls();
  syncRoster();
  renderResult(Boolean(shared?.result));
  renderSlots();
  renderHistory();
  if (!storage) $('storage-warning').hidden = false;
  document.fonts?.ready.then(() => wheel.draw());
})();
