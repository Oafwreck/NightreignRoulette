(function () {
  'use strict';
  const node = typeof module !== 'undefined';
  const chars = (node ? require('./characters.js') : window).NR_CHARACTERS;
  const { targets, challenges } = node ? require('./expedition-data.js') : window.NR_EXPEDITION;
  const ids = list => list.map(item => item.id);
  const charIds = ids(chars);
  const targetIds = ids(targets);
  const presetIds = ids(challenges);
  const names = ['夜渡り I', '夜渡り II', '夜渡り III'];
  const key = 'nr_roulette_state_v2';
  const oldKey = 'nr_roulette_state_v1';
  const DEFAULT_SEED = 0x5a17c3;
  const TAU = Math.PI * 2;
  const POINTER_ANGLE = -Math.PI / 2;
  const normalizeAngle = angle => ((angle % TAU) + TAU) % TAU;

  function random() {
    if (!globalThis.crypto?.getRandomValues) return Math.random();
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  }

  function nextSeed() {
    return Math.max(1, Math.floor(random() * 0x7fffffff));
  }

  function seededRng(seed) {
    let s = (seed >>> 0) || DEFAULT_SEED;
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function cumulativeAngles(items) {
    const total = items.reduce((sum, item) => sum + item.weight, 0);
    let running = 0;
    return [0, ...items.map(item => TAU * ((running += item.weight) / total))];
  }

  function currentIndex(angles, rotation) {
    const relative = normalizeAngle(POINTER_ANGLE - rotation);
    return angles.findIndex((_, i) => relative < angles[i + 1]);
  }

  function landingAngle(angles, index, rng = random) {
    const width = angles[index + 1] - angles[index];
    return normalizeAngle(POINTER_ANGLE - angles[index] - (0.18 + 0.64 * rng()) * width);
  }

  function pick(items, rng = random) {
    if (!items.length) return null;
    let ticket = rng() * items.reduce((sum, item) => sum + (item.weight ?? 1), 0);
    for (const item of items) {
      ticket -= item.weight ?? 1;
      if (ticket < 0) return item;
    }
    return items.at(-1);
  }

  function defaults() {
    return {
      enabledIds: [...charIds], weights: Object.fromEntries(charIds.map(id => [id, 1])),
      partySize: 1, avoidRepeat: true, uniqueInParty: true, soundEnabled: true, fastSpin: false,
      wheelSplit: 4, shuffleSeed: DEFAULT_SEED,
      playerNames: [...names], targetEnabled: false, targetIds: [...targetIds],
      challengeEnabled: false, challengeIds: [...presetIds], customChallenges: [],
      lastResultIds: [], result: null, history: []
    };
  }

  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const cleanText = (str, max) => typeof str === 'string' ? str.replace(/[\u0000-\u001f]/g, '').slice(0, max) : '';
  const customId = id => typeof id === 'string' && /^custom-\d{1,16}$/.test(id);
  const playerName = (state, i) => state.partySize === 1 ? 'ソロ' : state.playerNames[i].trim() || names[i];

  function customItem(item) {
    if (!customId(item?.id)) return null;
    const name = cleanText(item.name, 40).trim();
    return name ? { id: item.id, name } : null;
  }

  function readChallenge(raw) {
    if (!isObject(raw)) return null;
    const found = challenges.find(c => c.id === raw.id) || customItem(raw);
    return found ? { id: found.id, name: found.name } : null;
  }

  // Custom text belongs to each history snapshot, even after the preset is deleted.
  function readEntry(entry) {
    if (!isObject(entry) || !Array.isArray(entry.members) || ![1, 2, 3].includes(entry.members.length)
      || !Number.isFinite(entry.timestamp) || Math.abs(entry.timestamp) > 8.64e15
      || !entry.members.every(m => charIds.includes(m?.charId))) return null;
    const partySize = entry.members.length;
    const legacyChallenge = readChallenge(entry.challenge);
    const members = entry.members.map((m, i) => {
      const ch = readChallenge(m.challenge) || (i === 0 ? legacyChallenge : null);
      const item = {
        player: cleanText(m.player, 16).trim() || (partySize === 1 ? 'ソロ' : names[i]),
        charId: m.charId
      };
      if (ch) item.challenge = ch;
      return item;
    });
    const topChallenge = legacyChallenge || members[0]?.challenge || null;
    return {
      timestamp: entry.timestamp,
      partySize,
      members,
      targetId: targetIds.includes(entry.targetId) ? entry.targetId : null,
      challenge: topChallenge
    };
  }

  function allowed(list, valid) {
    if (!Array.isArray(list)) return [...valid];
    const validSet = new Set(valid);
    const filtered = [...new Set(list.filter(id => validSet.has(id)))];
    return list.length && !filtered.length ? [...valid] : filtered;
  }

  function normalize(raw, legacy = false) {
    const state = defaults();
    if (!isObject(raw)) return state;
    for (const field of ['avoidRepeat', 'uniqueInParty', 'soundEnabled', 'fastSpin', 'targetEnabled', 'challengeEnabled']) {
      if (typeof raw[field] === 'boolean') state[field] = raw[field];
    }
    if ([1, 2, 3].includes(raw.partySize)) state.partySize = raw.partySize;
    if ([1, 2, 4].includes(raw.wheelSplit)) state.wheelSplit = raw.wheelSplit;
    if (Number.isInteger(raw.shuffleSeed) && raw.shuffleSeed >= 1 && raw.shuffleSeed <= 0x7fffffff) {
      state.shuffleSeed = raw.shuffleSeed;
    }
    if (Array.isArray(raw.playerNames)) state.playerNames = names.map((fallback, i) =>
      typeof raw.playerNames[i] === 'string' ? cleanText(raw.playerNames[i], 16) : fallback);
    if (Array.isArray(raw.customChallenges)) {
      const unique = new Map();
      for (const candidate of raw.customChallenges) {
        const item = customItem(candidate);
        if (item) unique.set(item.id, item);
      }
      state.customChallenges = [...unique.values()];
    }
    state.enabledIds = allowed(raw.enabledIds, charIds);
    state.targetIds = allowed(raw.targetIds, targetIds);
    state.challengeIds = allowed(raw.challengeIds, [...presetIds, ...ids(state.customChallenges)]);
    for (const id of charIds) {
      const weight = raw.weights?.[id];
      if (Number.isInteger(weight) && weight >= 1 && weight <= 5) state.weights[id] = weight;
    }
    if (Array.isArray(raw.history)) state.history = raw.history.map(readEntry).filter(Boolean).slice(0, 30);
    state.result = legacy ? state.history[0] || null : readEntry(raw.result);
    if (Array.isArray(raw.lastResultIds)) {
      state.lastResultIds = raw.lastResultIds.filter(id => charIds.includes(id)).slice(0, 3);
    }
    reconcile(state);
    return state;
  }

  function reconcile(state) {
    const result = state.result;
    if (!result) return;
    const distinct = new Set(result.members.map(m => m.charId));
    if (result.partySize !== state.partySize || (state.uniqueInParty && distinct.size !== state.partySize)) {
      state.result = null;
      return;
    }
    const members = result.members.map((m, i) => {
      const validMemberChallenge = state.challengeEnabled && state.challengeIds.includes(m.challenge?.id);
      const next = { player: playerName(state, i), charId: m.charId };
      if (validMemberChallenge) next.challenge = m.challenge;
      return next;
    });
    const validTop = state.challengeEnabled && state.challengeIds.includes(result.challenge?.id);
    state.result = {
      timestamp: result.timestamp,
      partySize: result.partySize,
      members,
      targetId: state.targetEnabled && state.targetIds.includes(result.targetId) ? result.targetId : null,
      challenge: validTop ? result.challenge : (members[0]?.challenge || null)
    };
  }

  // Never remove the old key, including on failed writes.
  function load(storage) {
    for (const source of [key, oldKey]) {
      let raw;
      try { raw = JSON.parse(storage.getItem(source)); } catch { continue; }
      if (!isObject(raw)) continue;
      const state = normalize(raw, source === oldKey);
      if (source === oldKey) save(storage, state);
      return state;
    }
    return defaults();
  }

  function save(storage, state) {
    try {
      storage.setItem(key, JSON.stringify(state));
      return true;
    } catch { return false; }
  }

  const maxHash = 65536;
  function encode(state) {
    const { history, ...shared } = normalize(state);
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 2, ...shared }));
    if (bytes.length > maxHash * 3 / 4) throw new RangeError('URLが長すぎます');
    return '#s=' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decode(hash) {
    if (typeof hash !== 'string' || hash.length > maxHash + 3 || !/^#s=[\w-]+$/.test(hash)) return null;
    try {
      const binary = atob(hash.slice(3).replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      const raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      if (raw?.v !== 2 || 'history' in raw) return null;
      const state = normalize(raw);
      return encode(state) === hash ? state : null;
    } catch { return null; }
  }

  function enabled(state) {
    return chars.filter(c => state.enabledIds.includes(c.id)).map(c => ({ ...c, weight: state.weights[c.id] }));
  }

  function activeChallenges(state) {
    return [...challenges, ...state.customChallenges].filter(c => state.challengeIds.includes(c.id));
  }

  function entryId(charId, challengeId = null, copyIndex = 0) {
    const base = challengeId ? `${charId}::${challengeId}` : charId;
    return copyIndex > 0 ? `${base}#${copyIndex}` : base;
  }

  /**
   * Stratified circular anti-adjacent shuffle:
   * Distributes each character evenly across all quadrants and guarantees no two
   * adjacent sectors (including wrap-around from last to first) share a charId
   * whenever >= 2 distinct characters are enabled.
   */
  function arrangeRounds(rounds, rng) {
    const out = [];
    for (let r = 0; r < rounds.length; r++) {
      const block = shuffleInPlace([...rounds[r]], rng);
      if (out.length > 0 && block.length >= 2) {
        const prevChar = out.at(-1).charId;
        if (block[0].charId === prevChar) {
          const swapIdx = block.findIndex((item, idx) => idx > 0 && item.charId !== prevChar);
          if (swapIdx > 0) [block[0], block[swapIdx]] = [block[swapIdx], block[0]];
        }
      }
      if (r === rounds.length - 1 && out.length > 0 && block.length >= 2) {
        const firstChar = out[0].charId;
        const prevChar = out.at(-1).charId;
        if (block.at(-1).charId === firstChar) {
          // Pick an interior swap (or index 0 if safe) so neither boundary collides
          let swapIdx = block.findIndex((item, idx) =>
            idx > 0 && idx < block.length - 1 && item.charId !== firstChar
          );
          if (swapIdx < 0 && block[0].charId !== firstChar && block.at(-1).charId !== prevChar) {
            swapIdx = 0;
          }
          if (swapIdx >= 0) {
            const last = block.length - 1;
            [block[last], block[swapIdx]] = [block[swapIdx], block[last]];
          }
        }
      }
      out.push(...block);
    }
    return out;
  }

  /**
   * Build exact wheel sector entries:
   * - Challenge OFF + split=1: enabled Nightfarers in roster order
   * - Challenge OFF + split=2|4: each Nightfarer split into 2 or 4 pieces,
   *   scattered around the wheel with anti-adjacent circular shuffle
   * - Challenge ON + split=1: Cartesian Nightfarers x Challenges (grouped)
   * - Challenge ON + split=2|4: Cartesian pairs expanded (capped at <= 120 sectors)
   *   and scattered around the wheel with anti-adjacent circular shuffle
   */
  function wheelEntries(state) {
    const pool = enabled(state);
    if (!pool.length) return [];
    const split = [1, 2, 4].includes(state.wheelSplit) ? state.wheelSplit : 1;
    const rng = seededRng(state.shuffleSeed);

    if (!state.challengeEnabled) {
      if (split === 1) {
        return pool.map(c => ({
          ...c,
          id: entryId(c.id),
          entryId: entryId(c.id),
          charId: c.id,
          copyIndex: 0,
          splitCount: 1,
          shuffled: false,
          challenge: null,
          challengeIndex: 0,
          challengeCount: 1
        }));
      }
      const rounds = Array.from({ length: split }, (_, copy) =>
        pool.map(c => ({
          ...c,
          id: entryId(c.id, null, copy),
          entryId: entryId(c.id, null, copy),
          charId: c.id,
          copyIndex: copy,
          splitCount: split,
          shuffled: true,
          challenge: null,
          challengeIndex: 0,
          challengeCount: 1
        }))
      );
      return arrangeRounds(rounds, rng);
    }

    const vows = activeChallenges(state);
    if (!vows.length) return [];

    if (split === 1) {
      const entries = [];
      for (const c of pool) {
        vows.forEach((vow, idx) => {
          entries.push({
            ...c,
            id: entryId(c.id, vow.id),
            entryId: entryId(c.id, vow.id),
            charId: c.id,
            copyIndex: 0,
            splitCount: 1,
            shuffled: false,
            challenge: { id: vow.id, name: vow.name, detail: vow.detail || '' },
            challengeIndex: idx,
            challengeCount: vows.length
          });
        });
      }
      return entries;
    }

    // Challenge ON + Split/Shuffle: cap total sectors cleanly at <= 120 while preserving exact equal ratios
    const repeat = Math.max(1, Math.min(split, Math.floor(120 / (pool.length * vows.length))));
    const totalRounds = vows.length * repeat;
    // Shuffle each character's vow sequence independently so quadrants vary unpredictably
    const perCharVows = pool.map(() => {
      const seq = [];
      for (let rep = 0; rep < repeat; rep++) {
        vows.forEach((vow, idx) => seq.push({ vow, idx, rep }));
      }
      return shuffleInPlace(seq, rng);
    });

    const rounds = Array.from({ length: totalRounds }, (_, r) =>
      pool.map((c, ci) => {
        const { vow, idx, rep } = perCharVows[ci][r];
        return {
          ...c,
          id: entryId(c.id, vow.id, rep),
          entryId: entryId(c.id, vow.id, rep),
          charId: c.id,
          copyIndex: rep,
          splitCount: repeat,
          shuffled: true,
          challenge: { id: vow.id, name: vow.name, detail: vow.detail || '' },
          challengeIndex: idx,
          challengeCount: vows.length
        };
      })
    );
    return arrangeRounds(rounds, rng);
  }

  /**
   * Pick one concrete wheel entry ID matching a drawn { charId, challenge }.
   * When split > 1, uniformly selects among all scattered copies on the wheel.
   */
  function pickEntryForDraw(entries, charId, challengeId = null, rng = random) {
    const matches = entries.filter(e =>
      e.charId === charId && (challengeId ? e.challenge?.id === challengeId : !e.challenge)
    );
    if (!matches.length) return null;
    return matches[Math.floor(rng() * matches.length)].id;
  }

  function validation(state) {
    if (!state.enabledIds.length) return ['roster', '夜渡りを1人以上選択してください。'];
    if (state.uniqueInParty && state.enabledIds.length < state.partySize)
      return ['roster', `重複なしで選ぶには夜渡りを${state.partySize}人以上選択してください。`];
    if (state.targetEnabled && !state.targetIds.length) return ['expedition', '標的を1体以上選ぶか、標的をオフにしてください。'];
    if (state.challengeEnabled && !state.challengeIds.length) return ['expedition', '縛り内容を1件以上選ぶか、縛りをオフにしてください。'];
    return null;
  }

  function eligible(state, members, remaining) {
    const taken = new Set(members.map(m => m.charId));
    const pool = enabled(state).filter(c => !state.uniqueInParty || !taken.has(c.id));
    const fresh = pool.filter(c => !state.lastResultIds.includes(c.id));
    return state.avoidRepeat && fresh.length >= (state.uniqueInParty ? remaining : 1) ? fresh : pool;
  }

  // Full draws and slot rerolls both work on a fresh snapshot. Only commit after animation.
  function draw(state, part = 'all', rng = random, now = Date.now()) {
    const all = part === 'all';
    if (validation(state) || (!all && !state.result)) return null;
    const result = all ? { timestamp: now, partySize: state.partySize, members: [], targetId: null, challenge: null }
      : { ...state.result, members: state.result.members.map(m => ({ ...m })) };
    const vows = state.challengeEnabled ? activeChallenges(state) : [];

    if (all || Number.isInteger(part)) {
      if (!all && (part < 0 || part >= state.partySize)) return null;
      for (let i = 0; i < state.partySize; i++) {
        if (!all && i !== part) continue;
        const other = result.members.filter((_, slot) => slot !== i);
        const winner = pick(eligible(state, other, all ? state.partySize - i : 1), rng);
        if (!winner) return null;
        const slotMember = { player: playerName(state, i), charId: winner.id };
        if (state.challengeEnabled && vows.length) {
          const pickedVow = pick(vows, rng);
          slotMember.challenge = { id: pickedVow.id, name: pickedVow.name };
        }
        result.members[i] = slotMember;
      }
      result.challenge = state.challengeEnabled ? (result.members[0]?.challenge || null) : null;
    } else if (part === 'target' && state.targetEnabled) {
      result.targetId = pick(targets.filter(item => state.targetIds.includes(item.id)), rng).id;
    } else if (part === 'challenge' && state.challengeEnabled) {
      if (!vows.length) return null;
      result.members = result.members.map(m => {
        const pickedVow = pick(vows, rng);
        return { ...m, challenge: { id: pickedVow.id, name: pickedVow.name } };
      });
      result.challenge = result.members[0]?.challenge || null;
    } else {
      return null;
    }

    if (state.targetEnabled && all) {
      result.targetId = pick(targets.filter(item => state.targetIds.includes(item.id)), rng).id;
    }
    return result;
  }

  function commit(state, result, part) {
    // Replacing a slot revises that expedition instead of counting unchanged members twice.
    if (part !== 'all' && state.history[0]?.timestamp === result.timestamp) state.history.shift();
    state.result = result;
    state.lastResultIds = result.members.map(m => m.charId);
    state.history = [result, ...state.history].slice(0, 30);
  }

  const api = {
    defaults, load, save, normalize, reconcile, playerName, encode, decode,
    enabled, activeChallenges, entryId, wheelEntries, pickEntryForDraw, nextSeed,
    validation, eligible, draw, commit, pick, random, cumulativeAngles,
    currentIndex, landingAngle, normalizeAngle, POINTER_ANGLE
  };
  if (node) module.exports = api;
  else window.NR_STATE = api;
})();
