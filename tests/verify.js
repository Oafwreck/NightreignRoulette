'use strict';
// Run from any directory with Node.js 18+ (no packages, storage or browser needed).
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
const read = name => readFileSync(join(root, name), 'utf8');
const scripts = ['js', 'tests'].flatMap(dir =>
  readdirSync(join(root, dir)).filter(name => name.endsWith('.js')).map(name => dir + '/' + name));
for (const path of scripts) execFileSync(process.execPath, ['--check', join(root, path)]);
console.log('PASS node --check × ' + scripts.length);

const S = require('../js/state-utils.js');
const { NR_CHARACTERS: chars, drawNightfarerEmblem } = require('../js/characters.js');
const { targets, challenges } = require('../js/expedition-data.js');
const tests = [];
const test = (label, fn) => tests.push([label, fn]);
const first = () => 0;
const last = () => 1 - Number.EPSILON;
let seed = 0x514627;
function rng() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const memberIds = entry => entry.members.map(m => m.charId);
const ids = chars.map(c => c.id);

test('正本データ、プリセット人数、弱点', () => {
  assert.equal(new Set(ids).size, 10);
  assert.equal(chars.filter(c => c.category === 'initial').length, 6);
  assert.equal(chars.filter(c => c.category !== 'dlc').length, 8);
  assert.equal(new Set(targets.map(t => t.id)).size, 10);
  assert.equal(targets.filter(t => !t.dlc).length, 8);
  assert.deepEqual(targets.map(t => t.weakness),
    ['聖属性', '毒', '炎属性', '雷属性', '発狂', '雷属性', '炎属性', '聖属性', '睡眠', '炎・聖／凍傷・出血']);
  assert.equal(new Set(challenges.map(c => c.id)).size, 10);
});

test('累積角度、扇角、着地 10,000回、N=1〜10、重み1〜5', () => {
  assert.equal(S.currentIndex([0], 0), -1);
  assert.equal(S.POINTER_ANGLE, -Math.PI / 2);
  for (let n = 1; n <= 10; n++) {
    for (let k = 0; k < 1000; k++) {
      const pool = ids.slice(0, n).map(id => ({ id, weight: 1 + Math.floor(rng() * 5) }));
      if (n > 1 && pool.every(c => c.weight === pool[0].weight)) pool[0].weight = pool[0].weight % 5 + 1;
      const total = pool.reduce((sum, c) => sum + c.weight, 0);
      const angles = S.cumulativeAngles(pool);
      assert.equal(angles.length, n + 1);
      assert.equal(angles[0], 0);
      assert.equal(angles[n], Math.PI * 2);
      pool.forEach((item, index) => {
        assert.ok(Math.abs((angles[index + 1] - angles[index]) / (2 * Math.PI) - item.weight / total) < 1e-12);
      });
      const index = pool.indexOf(S.pick(pool, rng));
      const angle = S.landingAngle(angles, index, k === 0 ? first : k === 1 ? last : rng);
      const start = rng() * 2 * Math.PI;
      const end = start + (k % 8 + 1) * 2 * Math.PI + S.normalizeAngle(angle - start);
      assert.equal(S.currentIndex(angles, end), index);
      const fraction = (S.normalizeAngle(-Math.PI / 2 - end) - angles[index]) / (angles[index + 1] - angles[index]);
      assert.ok(fraction >= 0.18 - 1e-10 && fraction <= 0.82 + 1e-10);
    }
  }
});

test('重み分布 150,000回、各比率の誤差0.5ポイント以内', () => {
  const pool = [1, 2, 3, 4, 5].map(weight => ({ weight }));
  const counts = pool.map(() => 0);
  for (let k = 0; k < 150000; k++) counts[S.pick(pool, rng).weight - 1]++;
  counts.forEach((count, i) => assert.ok(Math.abs(count / 150000 - (i + 1) / 15) < 0.005, counts.toString()));
  assert.equal(S.pick([], first), null);
  assert.equal(S.pick(pool, last), pool[4]);
  console.log('  ×1〜×5 actual', counts.join(', '));
});

test('候補なし、重複許可、人数不足、前回除外と緩和', () => {
  const s = { ...S.defaults(), enabledIds: [] };
  assert.equal(S.draw(s), null);
  s.enabledIds = [ids[0]];
  s.lastResultIds = [ids[0]];
  assert.deepEqual(memberIds(S.draw(s)), [ids[0]]);
  s.partySize = 3;
  assert.equal(S.draw(s), null);
  s.uniqueInParty = false;
  assert.deepEqual(memberIds(S.draw(s)), Array(3).fill(ids[0]));
  s.enabledIds = ids.slice(0, 4);
  s.uniqueInParty = true;
  assert.deepEqual(memberIds(S.draw(s, 'all', first)), ids.slice(1, 4));
  s.avoidRepeat = false;
  assert.deepEqual(memberIds(S.draw(s, 'all', first)), ids.slice(0, 3));
  s.avoidRepeat = true;
  s.lastResultIds = ids.slice(0, 3);
  for (let i = 0; i < 100; i++) assert.equal(new Set(memberIds(S.draw(s, 'all', rng))).size, 3);
});

test('標的・誓約のON/OFF、空状態、単独候補、カスタム追加・削除', () => {
  const s = S.defaults();
  assert.equal(S.draw(s).targetId, null);
  assert.equal(S.draw(s).challenge, null);
  s.targetEnabled = true;
  s.targetIds = [];
  assert.equal(S.draw(s), null);
  s.targetIds = ['dreg_lord'];
  s.challengeEnabled = true;
  s.challengeIds = [];
  assert.equal(S.draw(s), null);
  const custom = { id: 'custom-1', name: '試'.repeat(40) };
  s.customChallenges.push(custom);
  s.challengeIds.push(custom.id);
  S.commit(s, S.draw(s), 'all');
  assert.equal(s.result.targetId, 'dreg_lord');
  assert.deepEqual(s.result.challenge, custom);
  s.customChallenges = [];
  s.challengeIds = [];
  S.reconcile(s);
  assert.equal(s.result.challenge, null);
  assert.equal(S.draw(s), null);
  assert.deepEqual(S.normalize(s).history[0].challenge, custom);
});

test('個別リロールは他枠を保持、重複なし、同じ出撃の二重計上なし', () => {
  const s = { ...S.defaults(), partySize: 3, targetEnabled: true, challengeEnabled: true };
  assert.equal(S.draw(s, 0), null);
  S.commit(s, S.draw(s, 'all', first, 10), 'all');
  const original = structuredClone(s.result);
  for (let i = 0; i < 3; i++) {
    const reroll = S.draw(s, i, first);
    const expected = structuredClone(original);
    expected.members[i].charId = ids[3];
    expected.members[i].challenge = { id: challenges[0].id, name: challenges[0].name };
    expected.challenge = expected.members[0].challenge;
    assert.deepEqual(reroll, expected);
  }
  assert.equal(S.draw(s, -1), null);
  assert.equal(S.draw(s, 3), null);
  assert.equal(S.draw(s, '__proto__'), null);
  assert.deepEqual(S.draw(s, 'target', last), { ...original, targetId: targets.at(-1).id });
  const { id, name } = challenges.at(-1);
  const expectedChallengeDraw = {
    ...original,
    members: original.members.map(m => ({ ...m, challenge: { id, name } })),
    challenge: { id, name }
  };
  assert.deepEqual(S.draw(s, 'challenge', last), expectedChallengeDraw);
  assert.deepEqual(s.result, original);
  s.enabledIds = ids.slice(0, 3);
  S.commit(s, S.draw(s, 2, first), 2);
  assert.deepEqual(s.result, original);
  assert.equal(s.history.length, 1);
  for (let i = 0; i < 35; i++) S.commit(s, S.draw(s, 'all', rng, i), 'all');
  assert.equal(s.history.length, 30);
  assert.equal(s.history.at(-1).timestamp, 5);
});

const injected = '<svg/onload=1>';
test('URL往復、UTF-8、重み・設定・結果を復元、履歴を除外', () => {
  for (const size of [1, 2, 3]) {
    const s = { ...S.defaults(), partySize: size, fastSpin: true, soundEnabled: false,
      playerNames: [injected, '夜 🐾', ''], customChallenges: [{ id: 'custom-123', name: '"<&>夜の誓約' }],
      targetEnabled: true, challengeEnabled: true, challengeIds: ['custom-123'] };
    s.enabledIds.reverse();
    ids.forEach((id, i) => { s.weights[id] = i % 5 + 1; });
    S.commit(s, S.draw(s, 'all', rng), 'all');
    const hash = S.encode(s);
    assert.match(hash, /^#s=[A-Za-z0-9_-]+$/);
    assert.deepEqual(S.decode(hash), { ...s, history: [] });
    assert.equal(S.encode(S.decode(hash)), hash);
  }
});

test('破損・悪意あるURL・既知外IDの拒否', () => {
  const { history, ...state } = S.defaults();
  const hash = data => '#s=' + Buffer.from(JSON.stringify({ v: 2, ...state, ...data })).toString('base64url');
  for (const invalid of [null, '#s=', 'x', '#s=%xx', '#s=1', '#s=_w', '#s=' + 'a'.repeat(70000),
    hash({ v: 3 }), hash({ enabledIds: ['unknown'] }), hash({ targetIds: ['__proto__'] }),
    hash({ challengeIds: [injected] }), hash({ playerNames: ['x'.repeat(17), '', ''] }),
    hash({ weights: { wylder: 99 } }), hash({ wheelSplit: 3 }), hash({ shuffleSeed: -1 }),
    hash({ history: [] }), hash({ result: { members: [null] } }),
    hash({ customChallenges: [{ id: injected, name: injected }] }), hash({ ['__proto__']: { polluted: true } })]) {
    assert.equal(S.decode(invalid), null);
  }
  assert.equal({}.polluted, undefined);
});

test('v1 → v2 移行、再読み込み、v1保持、保存拒否・破損の復帰', () => {
  const legacy = { enabledIds: [ids[2], 'invalid', ids[1]], partySize: 2, playerNames: ['一郎', '二郎', '三郎'],
    avoidRepeat: false, uniqueInParty: true, soundEnabled: false, fastSpin: true,
    lastResultIds: ids.slice(1, 3), history: [{ timestamp: 123, partySize: 2,
      members: [{ player: '一郎', charId: ids[1] }, { player: '二郎', charId: ids[2] }] }, null] };
  const old = 'nr_roulette_state_v1';
  const key = 'nr_roulette_state_v2';
  const data = new Map([[old, JSON.stringify(legacy)]]);
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  const migrated = S.load(storage);
  assert.ok(data.has(key));
  assert.equal(data.get(old), JSON.stringify(legacy));
  assert.deepEqual(migrated.enabledIds, [ids[2], ids[1]]);
  for (const field of ['partySize', 'playerNames', 'avoidRepeat', 'uniqueInParty', 'soundEnabled', 'fastSpin', 'lastResultIds'])
    assert.deepEqual(migrated[field], legacy[field]);
  assert.equal(migrated.history.length, 1);
  assert.deepEqual(migrated.result.members, legacy.history[0].members);
  assert.deepEqual(migrated.weights, S.defaults().weights);
  migrated.weights[ids[1]] = 5;
  assert.ok(S.save(storage, migrated));
  assert.deepEqual(S.load(storage), migrated);
  data.set(key, '{');
  const broken = { ...storage, setItem() { throw Error('quota'); } };
  assert.equal(S.save(broken, migrated), false);
  assert.deepEqual(S.load(broken).result.members, legacy.history[0].members);
  assert.deepEqual(S.load(undefined), S.defaults());
});

test('DOM ID、ARIAタブ、ボタン、スクリプト順、動的テキストのエスケープ', () => {
  const html = read('index.html');
  const app = read('js/app.js');
  const domIds = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(domIds.length, new Set(domIds).size);
  for (const [, id] of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(domIds.includes(id), id);
  for (const [, id] of app.matchAll(/bindToggle\('([^']+)'/g)) assert.ok(domIds.includes(id), id);
  for (const [, id] of html.matchAll(/(?:aria-controls|aria-labelledby|aria-describedby)="([^"]+)"/g)) assert.ok(domIds.includes(id), id);
  assert.match(html, /role="tablist"/);
  assert.match(html, /role="alert"/);
  assert.match(html, /role="status"/);
  const tabs = [...html.matchAll(/<button role="tab" id="(.*?)" aria-selected="(.*?)" aria-controls="(.*?)" tabindex="(.*?)">/g)];
  assert.equal(tabs.length, 3);
  tabs.forEach(([, id, selected, panel, tabIndex], i) => {
    assert.equal(selected, String(!i));
    assert.equal(tabIndex, i ? '-1' : '0');
    assert.ok(html.includes(`role="tabpanel" id="${panel}" aria-labelledby="${id}" tabindex="0"${i ? ' hidden' : ''}>`));
  });
  for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Space']) assert.ok(app.includes(key));
  assert.deepEqual([...html.matchAll(/<script defer src="js\/(.*?)\.js(?:\?[^"]*)?"/g)].map(m => m[1]),
    ['characters', 'expedition-data', 'state-utils', 'audio', 'wheel', 'app']);
  for (const safe of ['esc(m.player)', 'esc(vow.name)', 'esc(m.challenge.name)', 'esc(c.name)', 'esc(S.playerName']) {
    assert.ok(app.includes(safe), safe);
  }
});

test('細分化シャッフル（2分割・4分割）の非隣接分散・重み保存・着地精度', () => {
  const s = S.defaults();
  assert.equal(s.wheelSplit, 4);

  // Split=1 classic mode
  s.wheelSplit = 1;
  assert.equal(S.wheelEntries(s).length, 10);

  // Split=2 and Split=4 scattered anti-adjacent check (including wrap-around)
  for (const split of [2, 4]) {
    s.wheelSplit = split;
    ids.forEach((id, i) => { s.weights[id] = (i % 5) + 1; });
    const entries = S.wheelEntries(s);
    assert.equal(entries.length, 10 * split);
    assert.equal(new Set(entries.map(e => e.id)).size, 10 * split);

    // Every character appears exactly `split` times and never adjacent (including circular boundary)
    const counts = new Map();
    for (let i = 0; i < entries.length; i++) {
      const curr = entries[i].charId;
      const next = entries[(i + 1) % entries.length].charId;
      assert.notEqual(curr, next, `Adjacent duplicate at ${i} for split=${split}`);
      counts.set(curr, (counts.get(curr) || 0) + 1);
    }
    for (const id of ids) assert.equal(counts.get(id), split);

    // Total angular weight share per character must stay mathematically identical to unsplit weights
    const totalWeight = ids.reduce((sum, id) => sum + s.weights[id], 0);
    const angles = S.cumulativeAngles(entries);
    for (const id of ids) {
      let charSpan = 0;
      entries.forEach((e, idx) => {
        if (e.charId === id) charSpan += angles[idx + 1] - angles[idx];
      });
      assert.ok(Math.abs(charSpan / (Math.PI * 2) - s.weights[id] / totalWeight) < 1e-12);
    }

    // pickEntryForDraw hits all scattered copies across trials
    const pickedIds = new Set();
    for (let k = 0; k < 60; k++) pickedIds.add(S.pickEntryForDraw(entries, ids[0], null, rng));
    assert.equal(pickedIds.size, split);
  }
});

test('縛りON時の直積盤面（キャラ × 縛り）と100/120項目着地精度', () => {
  const s = { ...S.defaults(), wheelSplit: 1 };
  assert.equal(S.wheelEntries(s).length, 10);

  s.challengeEnabled = true;
  s.challengeIds = ['starter_only', 'no_signature', 'no_church'];
  assert.equal(S.wheelEntries(s).length, 30);

  // Split=4 with 3 vows => 10 * 3 * 4 = 120 shuffled slices (non-adjacent chars)
  s.wheelSplit = 4;
  const entries120 = S.wheelEntries(s);
  assert.equal(entries120.length, 120);
  for (let i = 0; i < entries120.length; i++) {
    assert.notEqual(entries120[i].charId, entries120[(i + 1) % entries120.length].charId);
  }

  s.challengeIds = challenges.map(c => c.id);
  ids.forEach((id, i) => { s.weights[id] = (i % 5) + 1; });
  const entries100 = S.wheelEntries(s);
  assert.equal(entries100.length, 100);
  assert.equal(new Set(entries100.map(e => e.id)).size, 100);

  const angles = S.cumulativeAngles(entries100);
  for (let k = 0; k < 500; k++) {
    const targetIdx = Math.floor(rng() * entries100.length);
    const land = S.landingAngle(angles, targetIdx, rng);
    assert.equal(S.currentIndex(angles, land), targetIdx);
  }
});

test('Canvas実装の着地・連打排他・演出終了・モーション軽減', async () => {
  const frames = new Map();
  let frame = 0;
  global.requestAnimationFrame = fn => { frames.set(++frame, fn); return frame; };
  global.cancelAnimationFrame = id => frames.delete(id);
  global.window = { NR_STATE: S, drawNightfarerEmblem, addEventListener() {} };
  require('../js/wheel.js');
  const badges = new Set();
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const ctx = new Proxy({ createRadialGradient: gradient, createLinearGradient: gradient,
    measureText: text => ({ width: String(text).length * 8 }),
    fillText: text => { if (text.startsWith('×')) badges.add(text); } }, {
    get: (target, key) => target[key] ?? noop
  });
  const wheel = new window.AstrolabeWheel({ getContext: () => ctx, style: {},
    parentElement: { getBoundingClientRect: () => ({ width: 390 }) } });
  const items = chars.map((c, i) => ({ ...c, weight: i % 5 + 1 }));
  wheel.setItems(items);
  assert.deepEqual([...badges], ['×2', '×3', '×4', '×5']);

  // Smoke-test default 40-slice split-shuffled wheel + Cartesian wheels on Canvas
  const split40 = S.wheelEntries(S.defaults());
  wheel.setItems(split40);
  assert.equal(split40.length, 40);
  const landed40 = await wheel.spin({ targetId: split40[27].id, reducedMotion: true });
  assert.equal(landed40.id, split40[27].id);
  assert.equal(wheel.getCurrentIndex(), 27);

  const cartesianState = { ...S.defaults(), wheelSplit: 1, challengeEnabled: true };
  wheel.setItems(S.wheelEntries({ ...cartesianState, challengeIds: ['starter_only', 'no_signature', 'no_church'] }));
  const full100 = S.wheelEntries(cartesianState);
  wheel.setItems(full100);
  const landed100 = await wheel.spin({ targetId: full100[73].id, reducedMotion: true });
  assert.equal(landed100.id, full100[73].id);
  assert.equal(wheel.getCurrentIndex(), 73);
  wheel.setItems(items);
  for (const c of items) {
    const result = await wheel.spin({ targetId: c.id, reducedMotion: true });
    assert.equal(result.id, items[wheel.getCurrentIndex()].id);
    assert.equal(frames.size, 0);
  }
  const tick = milliseconds => {
    const [id, fn] = [...frames][0];
    frames.delete(id);
    fn(performance.now() + milliseconds);
  };
  wheel.audio = { playLaunch() { throw Error('AudioContext unavailable'); } };
  const task = wheel.spin({ targetId: ids[8] });
  assert.equal(await wheel.spin({ targetId: ids[1] }), null);
  tick(1000);
  tick(5000);
  assert.equal(wheel.isSpinning, true);
  tick(10000);
  assert.equal(wheel.getCurrentIndex(), 8);
  assert.equal((await task).id, ids[8]);
  assert.ok(wheel.particles.length >= 18 && wheel.particles.length <= 24);
  tick(1200);
  assert.equal(wheel.revealFlash, 0);
  assert.equal(frames.size, 0);
  const draw = wheel.draw;
  wheel.draw = () => { throw Error('interrupted'); };
  const interrupted = wheel.spin({ targetId: ids[0] });
  tick(10);
  await assert.rejects(interrupted, /interrupted/);
  assert.equal(wheel.isSpinning, false);
  wheel.draw = draw;
  assert.equal((await wheel.spin({ targetId: ids[0], reducedMotion: true })).id, ids[0]);

  // Verify offscreen cache renders 120-slice disc ONCE and uses O(1) drawImage per frame
  let discBuilds = 0;
  let drawImageCalls = 0;
  const cachedCtx = new Proxy({
    createRadialGradient: gradient,
    createLinearGradient: gradient,
    measureText: text => ({ width: String(text).length * 8 }),
    drawImage: () => { drawImageCalls++; }
  }, { get: (target, key) => target[key] ?? noop });
  global.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => cachedCtx })
  };
  const cachedWheel = new window.AstrolabeWheel({
    getContext: () => cachedCtx, style: {},
    parentElement: { getBoundingClientRect: () => ({ width: 500 }) }
  });
  const origRenderDisc = cachedWheel.renderDisc.bind(cachedWheel);
  cachedWheel.renderDisc = (...args) => { discBuilds++; return origRenderDisc(...args); };
  const s120 = { ...S.defaults(), wheelSplit: 4, challengeEnabled: true, challengeIds: ['starter_only', 'no_signature', 'no_church'] };
  const items120 = S.wheelEntries(s120);
  assert.equal(items120.length, 120);
  cachedWheel.setItems(items120);
  assert.equal(discBuilds, 1);
  drawImageCalls = 0;
  const spin120 = cachedWheel.spin({ targetId: items120[88].id });
  for (let f = 1; f <= 30; f++) tick(f * 200);
  tick(10000);
  await spin120;
  assert.equal(discBuilds, 1, 'Disc must be cached once across all spin frames');
  assert.ok(drawImageCalls >= 30 * 3, 'Each spin frame composites cached offscreen layers');
  delete global.document;
});

(async () => {
  for (const [label, testCase] of tests) {
    await testCase();
    console.log('PASS ' + label);
  }
  console.log(`${tests.length}/${tests.length} tests passed`);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
