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
    ['starter_only', '初期武器のみ', '初期装備の武器（鍛石強化はOK）だけで3日目まで戦い抜く'],
    ['no_signature', '得意武器禁止', 'その夜渡りの得意武器種を一切使わず、別武器種で戦う'],
    ['no_arts', 'アーツ封印', 'アーツ（必殺技）を発動せずに3日目を攻略する'],
    ['no_skill', 'スキル封印', 'キャラクタースキルを使用禁止にして戦い抜く'],
    ['no_church', '教会スルー', '教会で聖杯瓶を増やさず、初期本数のまま夜の王へ挑む'],
    ['blue_max', '青武器以下限定', 'レア（紫）・レジェンド（金）武器の使用を禁止し、青以下で戦う'],
    ['no_relics', '遺物なし出撃', '遺物スロットをすべて外したすっぴん状態で出撃する'],
    ['no_shop_talisman', '商人＆タリスマン禁止', '店での購入とタリスマン装備を禁止し、現地ドロップのみで戦う'],
    ['first_pickup', '最初の一本縛り', 'フィールドで最初に拾った武器をメインに据えて最後まで使い切る'],
    ['no_limit', 'ノー縛り（当たり枠）', '制約なし。普通に全力で出撃してよい']
  ].map(([id, name, detail]) => ({ id, name, detail }));

  const data = { targets, challenges };
  if (typeof module !== 'undefined') module.exports = data;
  else window.NR_EXPEDITION = data;
})();
