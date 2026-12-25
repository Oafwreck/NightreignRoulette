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
    ['weapon', '非得意武器の試練', '得意武器種以外の武器をメイン装備にして3日目を戦う'],
    ['weakness', '弱点属性の徹底', '標的の弱点属性（または有効な状態異常）を持つ装備・戦技を最優先で確保する'],
    ['smithing', '初期武器の鍛錬', '初期装備武器を坑道で強化し、最終戦まで主軸として使い切る'],
    ['sorcery', '戦技・魔術の探求', '道中で拾ったレア以上の戦技・魔術・祈祷を積極的に実戦投入する'],
    ['status', '状態異常ビルド', '出血・冷気・毒・腐敗のいずれかを軸にした構成を目指す'],
    ['dual', '両手持ち・二刀流専念', '盾ガードを控え、両手持ちまたは二刀流で攻め切る'],
    ['gaol', '封牢・強敵優先ルート', '序盤から強敵や封牢を積極的に攻略して潜在する力を集める'],
    ['items', '消費アイテム活用', '壺・脂・霊薬・投げ物などの消費アイテムを惜しまず使い切る'],
    ['arts', 'アーツ連携重視', '味方とのアーツ同時発動やダウン救助・体勢崩し起点での発動を意識する'],
    ['free', '自由構築（ノー縛り）', '制約なし。その場のドロップ運に任せて最適解を組む']
  ].map(([id, name, detail]) => ({ id, name, detail }));

  const data = { targets, challenges };
  if (typeof module !== 'undefined') module.exports = data;
  else window.NR_EXPEDITION = data;
})();
