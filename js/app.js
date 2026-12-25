/* ==========================================================================
   ELDEN RING NIGHTREIGN — Nightfarer Roulette Application Controller
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'nr_roulette_state_v1';
  const ALL_CHARS = window.NR_CHARACTERS || [];
  const CHAR_MAP = new Map(ALL_CHARS.map((c) => [c.id, c]));

  const DEFAULT_STATE = {
    enabledIds: ALL_CHARS.map((c) => c.id),
    partySize: 1, // 1 = ソロ, 2 = デュオ, 3 = トリオ
    avoidRepeat: true, // 前回選ばれた夜渡りを除外
    uniqueInParty: true, // マルチ時のパーティ内重複なし
    soundEnabled: true,
    fastSpin: false,
    playerNames: ['夜渡り I', '夜渡り II', '夜渡り III'],
    lastResultIds: [],
    history: [] // [{ timestamp, partySize, members: [{ player, charId }] }]
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);

      const validIds = Array.isArray(parsed.enabledIds)
        ? parsed.enabledIds.filter((id) => CHAR_MAP.has(id))
        : DEFAULT_STATE.enabledIds.slice();

      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        enabledIds: validIds,
        partySize: [1, 2, 3].includes(parsed.partySize) ? parsed.partySize : 1,
        playerNames:
          Array.isArray(parsed.playerNames) && parsed.playerNames.length === 3
            ? parsed.playerNames.map((n, i) => (typeof n === 'string' && n.trim() ? n : DEFAULT_STATE.playerNames[i]))
            : DEFAULT_STATE.playerNames.slice(),
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : []
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function formatTime(ts) {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const state = loadState();
    const audio = new window.NightreignAudio();
    audio.setEnabled(state.soundEnabled);

    const els = {
      canvas: document.getElementById('roulette-canvas'),
      spinBtn: document.getElementById('spin-btn'),
      spinBtnText: document.getElementById('spin-btn-text'),
      liveTicker: document.getElementById('wheel-live-ticker'),
      statusNotice: document.getElementById('status-notice'),
      resultSection: document.getElementById('result-section'),
      resultContent: document.getElementById('result-content'),
      copyResultBtn: document.getElementById('copy-result-btn'),
      soundToggleBtn: document.getElementById('sound-toggle-btn'),
      fastToggleBtn: document.getElementById('fast-toggle-btn'),
      partyButtons: document.querySelectorAll('[data-party-size]'),
      playerNamesWrap: document.getElementById('player-names-wrap'),
      playerNameInputs: [
        document.getElementById('player-name-0'),
        document.getElementById('player-name-1'),
        document.getElementById('player-name-2')
      ],
      avoidRepeatCheckbox: document.getElementById('opt-avoid-repeat'),
      uniquePartyWrap: document.getElementById('opt-unique-party-wrap'),
      uniquePartyCheckbox: document.getElementById('opt-unique-party'),
      presetButtons: document.querySelectorAll('[data-preset]'),
      poolCount: document.getElementById('pool-count'),
      rosterGrid: document.getElementById('roster-grid'),
      historyList: document.getElementById('history-list'),
      historyCount: document.getElementById('history-count'),
      clearHistoryBtn: document.getElementById('clear-history-btn')
    };

    let isSequenceRunning = false;
    let currentRollMembers = [];

    const wheel = new window.AstrolabeWheel(els.canvas, {
      audio,
      onSliceTick: (char) => {
        if (els.liveTicker && char) {
          els.liveTicker.textContent = `${char.nameJa}  ${char.nameEn}`;
        }
      }
    });

    function getEnabledChars() {
      const enabledSet = new Set(state.enabledIds);
      return ALL_CHARS.filter((c) => enabledSet.has(c.id));
    }

    function getValidationError() {
      const enabled = getEnabledChars();
      if (enabled.length === 0) {
        return '候補となる夜渡りを1人以上選択してください。';
      }
      if (state.partySize > 1 && state.uniqueInParty && enabled.length < state.partySize) {
        return `重複なしで${state.partySize}人選ぶには、候補を${state.partySize}人以上選択してください。`;
      }
      return '';
    }

    function syncWheelAndControls() {
      const enabled = getEnabledChars();
      wheel.setItems(enabled, !isSequenceRunning);

      els.poolCount.textContent = `${enabled.length} / ${ALL_CHARS.length}`;

      const err = getValidationError();
      if (err) {
        els.statusNotice.textContent = err;
        els.statusNotice.hidden = false;
        els.spinBtn.disabled = true;
      } else {
        els.statusNotice.textContent = '';
        els.statusNotice.hidden = true;
        els.spinBtn.disabled = isSequenceRunning;
      }

      if (!isSequenceRunning) {
        if (state.partySize === 1) {
          els.spinBtnText.textContent = '夜渡りを選ぶ';
        } else {
          els.spinBtnText.textContent = `${state.partySize}人編成を選ぶ`;
        }
      }

      // Sync preset active highlight
      const enabledKey = enabled.map((c) => c.id).join(',');
      const presets = {
        all: ALL_CHARS.map((c) => c.id).join(','),
        base: ALL_CHARS.filter((c) => c.category !== 'dlc')
          .map((c) => c.id)
          .join(','),
        initial: ALL_CHARS.filter((c) => c.category === 'initial')
          .map((c) => c.id)
          .join(',')
      };
      els.presetButtons.forEach((btn) => {
        const key = btn.getAttribute('data-preset');
        btn.classList.toggle('is-active', presets[key] === enabledKey);
      });
    }

    function renderRoster() {
      const enabledSet = new Set(state.enabledIds);
      // Tally pick counts from history
      const pickCounts = {};
      state.history.forEach((entry) => {
        entry.members.forEach((m) => {
          pickCounts[m.charId] = (pickCounts[m.charId] || 0) + 1;
        });
      });

      els.rosterGrid.innerHTML = '';
      ALL_CHARS.forEach((char) => {
        const isChecked = enabledSet.has(char.id);
        const count = pickCounts[char.id] || 0;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `roster-item${isChecked ? ' is-selected' : ''}`;
        btn.setAttribute('aria-pressed', String(isChecked));
        btn.dataset.charId = char.id;
        btn.style.setProperty('--char-accent', char.sliceAccent);

        const badgeHtml =
          char.category === 'dlc'
            ? '<span class="roster-tag is-dlc">DLC</span>'
            : char.category === 'unlockable'
              ? '<span class="roster-tag">解放</span>'
              : '';

        btn.innerHTML = `
          <span class="roster-emblem">${window.getNightfarerEmblemSVG(char.emblem)}</span>
          <span class="roster-meta">
            <span class="roster-name-row">
              <span class="roster-name">${char.nameJa}</span>
              ${badgeHtml}
            </span>
            <span class="roster-sub">${char.weapon}</span>
          </span>
          <span class="roster-check" aria-hidden="true">${count > 0 ? `<span class="roster-count">${count}</span>` : ''}</span>
        `;

        btn.addEventListener('click', () => {
          if (isSequenceRunning) return;
          const idx = state.enabledIds.indexOf(char.id);
          if (idx >= 0) {
            state.enabledIds.splice(idx, 1);
          } else {
            state.enabledIds.push(char.id);
          }
          saveState(state);
          renderRoster();
          syncWheelAndControls();
        });

        els.rosterGrid.appendChild(btn);
      });
    }

    function renderPartyControls() {
      els.partyButtons.forEach((btn) => {
        const sz = Number(btn.getAttribute('data-party-size'));
        const active = sz === state.partySize;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      const isMulti = state.partySize > 1;
      els.uniquePartyWrap.hidden = !isMulti;
      els.playerNamesWrap.hidden = !isMulti;

      els.playerNameInputs.forEach((input, idx) => {
        if (!input) return;
        input.value = state.playerNames[idx] || DEFAULT_STATE.playerNames[idx];
        const field = input.closest('.player-name-field');
        if (field) field.hidden = idx >= state.partySize;
      });

      els.avoidRepeatCheckbox.checked = state.avoidRepeat;
      els.uniquePartyCheckbox.checked = state.uniqueInParty;

      els.soundToggleBtn.classList.toggle('is-active', state.soundEnabled);
      els.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
      els.soundToggleBtn.querySelector('.toggle-label').textContent = state.soundEnabled ? '効果音 ON' : '効果音 OFF';

      els.fastToggleBtn.classList.toggle('is-active', state.fastSpin);
      els.fastToggleBtn.setAttribute('aria-pressed', String(state.fastSpin));
    }

    function renderResult(members) {
      currentRollMembers = members;
      if (!members || members.length === 0) {
        els.resultSection.classList.remove('has-result');
        els.copyResultBtn.hidden = true;
        els.resultContent.innerHTML = `
          <div class="result-placeholder">
            <p class="result-placeholder-title">出撃する夜渡りが未選定です</p>
            <p class="result-placeholder-note">円環を回すか Space キーを押して、リムベルドへ赴く夜渡りを定めてください。</p>
          </div>
        `;
        return;
      }

      els.resultSection.classList.add('has-result');
      els.copyResultBtn.hidden = false;

      if (members.length === 1) {
        const char = CHAR_MAP.get(members[0].charId);
        if (!char) return;
        els.resultContent.innerHTML = `
          <article class="result-solo" style="--char-accent: ${char.sliceAccent}">
            <div class="result-solo-header">
              <div class="result-emblem-crest">${window.getNightfarerEmblemSVG(char.emblem)}</div>
              <div class="result-title-group">
                <div class="result-name-line">
                  <h2 class="result-name-ja">${char.nameJa}</h2>
                  <span class="result-name-en">${char.nameEn}</span>
                  ${char.category === 'dlc' ? '<span class="result-badge-dlc">DLC</span>' : ''}
                </div>
                <p class="result-role-line">役割：${char.role}　／　得意武器：${char.weapon}</p>
              </div>
            </div>
            <p class="result-summary">${char.summary}</p>
            <dl class="result-kit-grid">
              <div class="kit-item">
                <dt>アビリティ</dt>
                <dd>${char.ability}</dd>
              </div>
              <div class="kit-item">
                <dt>スキル</dt>
                <dd>${char.skill}</dd>
              </div>
              <div class="kit-item">
                <dt>アーツ</dt>
                <dd>${char.art}</dd>
              </div>
            </dl>
          </article>
        `;
      } else {
        const cardsHtml = members
          .map((m) => {
            const char = CHAR_MAP.get(m.charId);
            if (!char) return '';
            return `
              <article class="result-party-member" style="--char-accent: ${char.sliceAccent}">
                <div class="party-member-head">
                  <span class="party-player-name">${escapeHtml(m.player)}</span>
                  <span class="party-member-weapon">${char.weapon}</span>
                </div>
                <div class="party-member-main">
                  <span class="party-emblem">${window.getNightfarerEmblemSVG(char.emblem)}</span>
                  <div>
                    <h3 class="party-char-ja">${char.nameJa}</h3>
                    <span class="party-char-en">${char.nameEn}</span>
                  </div>
                </div>
                <div class="party-member-kit">
                  <span>スキル：${char.skill}</span>
                  <span>アーツ：${char.art}</span>
                </div>
              </article>
            `;
          })
          .join('');

        els.resultContent.innerHTML = `<div class="result-party-grid">${cardsHtml}</div>`;
      }
    }

    function renderHistory() {
      els.historyCount.textContent = `${state.history.length}件`;
      els.clearHistoryBtn.hidden = state.history.length === 0;

      if (state.history.length === 0) {
        els.historyList.innerHTML = '<li class="history-empty">まだ出撃記録はありません</li>';
        return;
      }

      els.historyList.innerHTML = state.history
        .slice(0, 12)
        .map((entry) => {
          const names = entry.members
            .map((m) => {
              const c = CHAR_MAP.get(m.charId);
              if (!c) return '';
              return entry.partySize > 1
                ? `<span class="history-chip"><span class="history-player">${escapeHtml(m.player)}</span>${c.nameJa}</span>`
                : `<span class="history-chip">${c.nameJa}</span>`;
            })
            .join('');
          return `
            <li class="history-row">
              <span class="history-time">${formatTime(entry.timestamp)}</span>
              <span class="history-names">${names}</span>
            </li>
          `;
        })
        .join('');
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    async function handleSpin() {
      if (isSequenceRunning) return;
      const err = getValidationError();
      if (err) {
        syncWheelAndControls();
        return;
      }

      isSequenceRunning = true;
      els.spinBtn.disabled = true;
      els.spinBtn.classList.add('is-spinning');

      const prefersReducedMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const enabledChars = getEnabledChars();
      const chosenMembers = [];
      const takenInThisParty = new Set();

      try {
        for (let slot = 0; slot < state.partySize; slot++) {
          const playerLabel =
            state.partySize === 1
              ? 'ソロ'
              : (state.playerNames[slot] || DEFAULT_STATE.playerNames[slot]).trim() ||
                DEFAULT_STATE.playerNames[slot];

          els.spinBtnText.textContent =
            state.partySize === 1 ? '選定中…' : `${playerLabel} を選定中 (${slot + 1}/${state.partySize})`;

          // Build eligible IDs for this spin
          let candidates = enabledChars.filter((c) => {
            if (state.partySize > 1 && state.uniqueInParty && takenInThisParty.has(c.id)) {
              return false;
            }
            return true;
          });

          // Apply "avoid repeat" if possible without emptying the remaining candidates
          if (state.avoidRepeat && state.lastResultIds.length > 0) {
            const lastSet = new Set(state.lastResultIds);
            const nonRepeating = candidates.filter((c) => !lastSet.has(c.id));
            // For solo, require at least 1; for multi, only apply when enough remain for remaining slots
            const remainingNeeded = state.partySize - slot;
            if (nonRepeating.length >= (state.uniqueInParty ? remainingNeeded : 1)) {
              candidates = nonRepeating;
            }
          }

          const eligibleIds = new Set(candidates.map((c) => c.id));
          const winner = await wheel.spin({
            eligibleIds,
            fast: state.fastSpin || state.partySize > 1,
            reducedMotion: prefersReducedMotion
          });

          if (!winner) break;

          takenInThisParty.add(winner.id);
          chosenMembers.push({ player: playerLabel, charId: winner.id });
          els.liveTicker.textContent =
            state.partySize === 1
              ? `${winner.nameJa}  ${winner.nameEn}`
              : `${playerLabel}：${winner.nameJa}`;

          renderResult(chosenMembers);

          // Brief dramatic pause between party slots
          if (slot < state.partySize - 1) {
            await new Promise((r) => setTimeout(r, prefersReducedMotion ? 180 : 650));
          }
        }

        if (chosenMembers.length > 0) {
          state.lastResultIds = chosenMembers.map((m) => m.charId);
          state.history.unshift({
            timestamp: Date.now(),
            partySize: state.partySize,
            members: chosenMembers
          });
          if (state.history.length > 30) state.history.length = 30;
          saveState(state);
          renderRoster();
          renderHistory();
        }
      } finally {
        isSequenceRunning = false;
        els.spinBtn.classList.remove('is-spinning');
        syncWheelAndControls();
      }
    }

    // Event bindings
    els.spinBtn.addEventListener('click', handleSpin);

    // Clicking the center of the wheel also triggers spin
    els.canvas.addEventListener('click', () => {
      if (!isSequenceRunning && !els.spinBtn.disabled) {
        handleSpin();
      }
    });

    // Keyboard shortcut: Space to spin (unless typing in an input)
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      handleSpin();
    });

    els.partyButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isSequenceRunning) return;
        state.partySize = Number(btn.getAttribute('data-party-size'));
        saveState(state);
        renderPartyControls();
        syncWheelAndControls();
      });
    });

    els.playerNameInputs.forEach((input, idx) => {
      if (!input) return;
      input.addEventListener('input', () => {
        state.playerNames[idx] = input.value;
        saveState(state);
      });
    });

    els.avoidRepeatCheckbox.addEventListener('change', () => {
      state.avoidRepeat = els.avoidRepeatCheckbox.checked;
      saveState(state);
    });

    els.uniquePartyCheckbox.addEventListener('change', () => {
      state.uniqueInParty = els.uniquePartyCheckbox.checked;
      saveState(state);
      syncWheelAndControls();
    });

    els.presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isSequenceRunning) return;
        const preset = btn.getAttribute('data-preset');
        if (preset === 'all') {
          state.enabledIds = ALL_CHARS.map((c) => c.id);
        } else if (preset === 'base') {
          state.enabledIds = ALL_CHARS.filter((c) => c.category !== 'dlc').map((c) => c.id);
        } else if (preset === 'initial') {
          state.enabledIds = ALL_CHARS.filter((c) => c.category === 'initial').map((c) => c.id);
        }
        saveState(state);
        renderRoster();
        syncWheelAndControls();
      });
    });

    els.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      audio.setEnabled(state.soundEnabled);
      saveState(state);
      renderPartyControls();
    });

    els.fastToggleBtn.addEventListener('click', () => {
      state.fastSpin = !state.fastSpin;
      saveState(state);
      renderPartyControls();
    });

    els.copyResultBtn.addEventListener('click', async () => {
      if (!currentRollMembers || currentRollMembers.length === 0) return;
      let text = '';
      if (currentRollMembers.length === 1) {
        const c = CHAR_MAP.get(currentRollMembers[0].charId);
        if (!c) return;
        text = `【ELDEN RING NIGHTREIGN 出撃ルーレット】\n夜渡り：${c.nameJa}（${c.nameEn}）\n得意武器：${c.weapon} ／ アーツ：${c.art}`;
      } else {
        const lines = currentRollMembers.map((m) => {
          const c = CHAR_MAP.get(m.charId);
          return c ? `・${m.player}：${c.nameJa}（${c.nameEn} / ${c.weapon}）` : '';
        });
        text = `【ELDEN RING NIGHTREIGN ${currentRollMembers.length}人編成ルーレット】\n${lines.join('\n')}`;
      }

      try {
        await navigator.clipboard.writeText(text);
        const orig = els.copyResultBtn.textContent;
        els.copyResultBtn.textContent = 'コピーしました';
        setTimeout(() => {
          els.copyResultBtn.textContent = orig;
        }, 1600);
      } catch {
        // Fallback if clipboard API unavailable on file://
        window.prompt('以下の結果をコピーしてください', text);
      }
    });

    els.clearHistoryBtn.addEventListener('click', () => {
      state.history = [];
      state.lastResultIds = [];
      saveState(state);
      renderRoster();
      renderHistory();
    });

    // Initial render
    renderPartyControls();
    renderRoster();
    syncWheelAndControls();
    renderHistory();

    // Restore last drawn result on reload if available
    if (state.history.length > 0) {
      renderResult(state.history[0].members);
    } else {
      renderResult([]);
    }
  });
})();
