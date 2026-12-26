(function () {
  'use strict';

  // Weaknesses include status effects only where specified for the target.
  const targets = [
    ['tricephelos', '三つ首の獣', '夜の獣グラディウス', 'Tricephalos', '聖属性'],
    ['gaping_jaw', '喰らいつく顎', '夜の爵エデレ', 'Gaping Jaw', '毒'],
    ['sentient_pest', '知性の蟲', '夜の識グノスター', 'Sentient Pest', '炎属性'],
    ['augur', '兆し', '深海の夜マリス', 'Augur', '雷属性'],
    ['equilibrious_beast', '調律の魔物', '夜の魔リブラ', 'Equilibrious Beast', '発狂'],
    ['darkdrift_knight', '闇駆ける狩人', '夜光の騎士フルゴール', 'Darkdrift Knight', '雷属性'],
    ['fissure_in_the_fog', '霧の裂け目', '夜の霞カリゴ', 'Fissure in the Fog', '炎属性'],
    ['night_aspect', '夜を象る者', '夜の王ナメレス', 'Night Aspect', '聖属性'],
    ['balancers', '安寧者たち', '救いの旗手ハルモニア', 'Balancers', '睡眠', true],
    ['dreg_lord', '瓦礫の王', '反逆・衝動のストラゲス', 'Dreglord', '炎・聖／凍傷・出血', true]
  ].map(([id, name, boss, english, weakness, dlc = false]) => ({ id, name, boss, english, weakness, dlc }));

  const challenges = [
    ['starter_only', '初期武器のみ', '初期装備の武器（強化はOK）だけでクリアを目指す'],
    ['no_signature', '得意武器禁止', 'そのキャラの得意武器種を使わず、別の武器種で戦う'],
    ['no_arts', 'アーツ禁止', 'アーツ（必殺技）を使わずにクリアを目指す'],
    ['no_skill', 'スキル禁止', 'キャラクタースキルを使わずに戦う'],
    ['no_church', '教会スルー', '教会で聖杯瓶を増やさず、初期本数のまま挑む'],
    ['blue_max', '青武器以下限定', '紫・金レアの武器を使わず、青武器以下で戦う'],
    ['no_relics', '遺物なし', '遺物をすべて外した状態でプレイする'],
    ['no_shop_talisman', '商人＆タリスマン禁止', '店での購入とタリスマン装備を禁止して現地ドロップのみで戦う'],
    ['first_pickup', '最初の一本縛り', '最初に拾った武器をメインにして最後まで使う'],
    ['no_limit', '縛りなし（当たり）', '制限なし。普通にプレイしてOK']
  ].map(([id, name, detail]) => ({ id, name, detail }));

  const data = { targets, challenges };
  if (typeof module !== 'undefined') module.exports = data;
  else window.NR_EXPEDITION = data;
})();
