/* ==========================================================================
   ELDEN RING NIGHTREIGN — Nightfarers (夜渡り) Roster Data & Heraldic Emblems
   All 10 playable Nightfarers (Base 8 + DLC "The Forsaken Hollows" 2)
   ========================================================================== */

(function (root) {
root.NR_CHARACTERS = [
  {
    id: 'wylder',
    nameJa: '追跡者',
    nameEn: 'Wylder',
    category: 'initial',
    categoryLabel: '初期解放',
    role: '万能前衛',
    weapon: '大剣',
    ability: '第六感',
    skill: 'クローショット',
    art: '襲撃の楔',
    summary: '機動力と攻守のバランスに優れる正統派の夜渡り。クローショットで距離を詰め、襲撃の楔で一撃を叩き込む。',
    sliceColor: '#253142',
    sliceAccent: '#6c8ab3',
    emblem: 'greatsword'
  },
  {
    id: 'guardian',
    nameJa: '守護者',
    nameEn: 'Guardian',
    category: 'initial',
    categoryLabel: '初期解放',
    role: '重装タンク',
    weapon: '斧槍',
    ability: 'ハイガード',
    skill: 'つむじ風',
    art: '救世の翼',
    summary: '大盾とハイガードで前線を支える堅牢な盾役。救世の翼の防御陣でパーティの立て直しを担う。',
    sliceColor: '#362d21',
    sliceAccent: '#b89457',
    emblem: 'halberdShield'
  },
  {
    id: 'ironeye',
    nameJa: '鉄の目',
    nameEn: 'Ironeye',
    category: 'initial',
    categoryLabel: '初期解放',
    role: '遠距離狙撃',
    weapon: '弓',
    ability: '目利き',
    skill: 'マーキング',
    art: 'ワンショット',
    summary: '遠距離からの正確な射撃とマーキングによる弱点付与が要。貫通矢ワンショットで戦況を射抜く。',
    sliceColor: '#1f332c',
    sliceAccent: '#6ea38e',
    emblem: 'bow'
  },
  {
    id: 'duchess',
    nameJa: 'レディ',
    nameEn: 'Duchess',
    category: 'unlockable',
    categoryLabel: '本編解放',
    role: '機敏・技魔',
    weapon: '短剣',
    ability: '華麗な身こなし',
    skill: 'リステージ',
    art: 'フィナーレ',
    summary: '軽快な連続回避と、直近のダメージを再現するリステージが強力。フィナーレで隠密と奇襲を演出する。',
    sliceColor: '#32243a',
    sliceAccent: '#a783bd',
    emblem: 'pocketWatch'
  },
  {
    id: 'raider',
    nameJa: '無頼漢',
    nameEn: 'Raider',
    category: 'initial',
    categoryLabel: '初期解放',
    role: '豪腕アタッカー',
    weapon: '特大武器・大斧・大槌',
    ability: '闘争心',
    skill: '逆襲',
    art: 'トーテム・ステラ',
    summary: '圧倒的な筋力と体勢崩しで押し切る剛腕戦士。逆襲で耐えて殴り返し、巨大な墓石を叩きつける。',
    sliceColor: '#3d2520',
    sliceAccent: '#c4755b',
    emblem: 'colossalAxe'
  },
  {
    id: 'revenant',
    nameJa: '復讐者',
    nameEn: 'Revenant',
    category: 'unlockable',
    categoryLabel: '本編解放',
    role: '霊体召喚・祈祷',
    weapon: '呪爪・聖印',
    ability: '死霊術',
    skill: '霊体召喚',
    art: '不死の行進',
    summary: '霊体ファミリーと共に戦う召喚術師。アーツの不死の行進で味方を死の淵から繋ぎ留める。',
    sliceColor: '#1e323b',
    sliceAccent: '#70aebf',
    emblem: 'lyre'
  },
  {
    id: 'recluse',
    nameJa: '隠者',
    nameEn: 'Recluse',
    category: 'initial',
    categoryLabel: '初期解放',
    role: '魔術・属性操作',
    weapon: '杖',
    ability: '元素制御',
    skill: '混成魔法',
    art: '血魂の唄',
    summary: '属性痕を吸収してFPを補い、組み合わせで多彩な混成魔法を操る魔術の達人。',
    sliceColor: '#252642',
    sliceAccent: '#868ad1',
    emblem: 'arcanePrism'
  },
  {
    id: 'executor',
    nameJa: '執行者',
    nameEn: 'Executor',
    category: 'initial',
    categoryLabel: '初期解放',
    role: '弾き・妖刀',
    weapon: '刀',
    ability: '不撓',
    skill: '妖刀',
    art: '坩堝の諸相・獣',
    summary: '妖刀による鋭い弾きと連撃を極める技巧派。極限では原初の獣へと姿を変え敵を薙ぎ払う。',
    sliceColor: '#3a2028',
    sliceAccent: '#bf6b7e',
    emblem: 'katana'
  },
  {
    id: 'scholar',
    nameJa: '学者',
    nameEn: 'Scholar',
    category: 'dlc',
    categoryLabel: 'DLC',
    role: '解析・状態異常支援',
    weapon: '刺剣',
    ability: '携行知識',
    skill: '探求',
    art: '共感術',
    summary: '敵の解析と強化アイテム運用に長けた知性派。共感術で周囲の敵を繋ぎダメージを伝播させる。',
    sliceColor: '#243428',
    sliceAccent: '#84ab7a',
    emblem: 'monocleRapier'
  },
  {
    id: 'undertaker',
    nameJa: '葬儀屋',
    nameEn: 'Undertaker',
    category: 'dlc',
    categoryLabel: 'DLC',
    role: '連撃・アーツ連鎖',
    weapon: '槌',
    ability: '力の感応',
    skill: 'トランス',
    art: '不吉の一撃',
    summary: 'トランスで加速し槌の連撃を叩き込む近接アタッカー。味方のアーツに感応して不吉の一撃を連鎖させる。',
    sliceColor: '#2e2236',
    sliceAccent: '#b086a3',
    emblem: 'funeralHammer'
  }
];

/**
 * Draw crisp geometric heraldic emblem on a Canvas 2D context centered at (0, 0).
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} type
 * @param {number} size radius in px
 * @param {string} strokeColor
 */
root.drawNightfarerEmblem = function (ctx, type, size, strokeColor) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = Math.max(1.25, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const r = size;

  switch (type) {
    case 'greatsword': {
      // Blade
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.18, -r * 0.65);
      ctx.lineTo(r * 0.12, r * 0.42);
      ctx.lineTo(-r * 0.12, r * 0.42);
      ctx.lineTo(-r * 0.18, -r * 0.65);
      ctx.closePath();
      ctx.stroke();
      // Fuller
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(0, r * 0.32);
      ctx.stroke();
      // Crossguard & grip
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, r * 0.42);
      ctx.lineTo(r * 0.52, r * 0.42);
      ctx.moveTo(0, r * 0.42);
      ctx.lineTo(0, r * 0.92);
      ctx.stroke();
      break;
    }
    case 'halberdShield': {
      // Heater shield
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.58);
      ctx.lineTo(r * 0.62, -r * 0.58);
      ctx.lineTo(r * 0.56, r * 0.1);
      ctx.quadraticCurveTo(0, r * 0.85, 0, r * 0.92);
      ctx.quadraticCurveTo(0, r * 0.85, -r * 0.56, r * 0.1);
      ctx.closePath();
      ctx.stroke();
      // Winged inner cross
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.36);
      ctx.lineTo(0, r * 0.52);
      ctx.moveTo(-r * 0.34, -r * 0.08);
      ctx.lineTo(r * 0.34, -r * 0.08);
      ctx.stroke();
      break;
    }
    case 'bow': {
      // Bow arc
      ctx.beginPath();
      ctx.arc(-r * 0.15, 0, r * 0.78, -Math.PI * 0.44, Math.PI * 0.44);
      ctx.stroke();
      // Bowstring
      ctx.beginPath();
      ctx.moveTo(-r * 0.02, -r * 0.76);
      ctx.lineTo(-r * 0.02, r * 0.76);
      ctx.stroke();
      // Arrow
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, 0);
      ctx.lineTo(r * 0.86, 0);
      ctx.moveTo(r * 0.54, -r * 0.24);
      ctx.lineTo(r * 0.86, 0);
      ctx.lineTo(r * 0.54, r * 0.24);
      ctx.stroke();
      break;
    }
    case 'pocketWatch': {
      // Clock ring
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      // Top crown
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.56);
      ctx.lineTo(0, -r * 0.84);
      ctx.arc(0, -r * 0.84, r * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      // Hands
      ctx.beginPath();
      ctx.moveTo(0, r * 0.12);
      ctx.lineTo(0, -r * 0.26);
      ctx.moveTo(0, r * 0.12);
      ctx.lineTo(r * 0.32, r * 0.28);
      ctx.stroke();
      break;
    }
    case 'colossalAxe': {
      // Haft
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(0, r * 0.92);
      ctx.stroke();
      // Double axe blades
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.quadraticCurveTo(r * 0.82, -r * 0.72, r * 0.72, -r * 0.1);
      ctx.quadraticCurveTo(r * 0.42, r * 0.12, 0, r * 0.05);
      ctx.moveTo(0, -r * 0.55);
      ctx.quadraticCurveTo(-r * 0.82, -r * 0.72, -r * 0.72, -r * 0.1);
      ctx.quadraticCurveTo(-r * 0.42, r * 0.12, 0, r * 0.05);
      ctx.stroke();
      break;
    }
    case 'lyre': {
      // Curved lyre frame
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.68);
      ctx.bezierCurveTo(-r * 0.85, -r * 0.1, -r * 0.55, r * 0.78, 0, r * 0.78);
      ctx.bezierCurveTo(r * 0.55, r * 0.78, r * 0.85, -r * 0.1, r * 0.48, -r * 0.68);
      ctx.stroke();
      // Crossbar & strings
      ctx.beginPath();
      ctx.moveTo(-r * 0.54, -r * 0.52);
      ctx.lineTo(r * 0.54, -r * 0.52);
      ctx.moveTo(-r * 0.18, -r * 0.52);
      ctx.lineTo(-r * 0.18, r * 0.72);
      ctx.moveTo(0, -r * 0.52);
      ctx.lineTo(0, r * 0.76);
      ctx.moveTo(r * 0.18, -r * 0.52);
      ctx.lineTo(r * 0.18, r * 0.72);
      ctx.stroke();
      break;
    }
    case 'arcanePrism': {
      // Outer diamond & inner ring
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(r * 0.74, 0);
      ctx.lineTo(0, r * 0.9);
      ctx.lineTo(-r * 0.74, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'katana': {
      // Curved blade
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, r * 0.78);
      ctx.quadraticCurveTo(r * 0.15, r * 0.1, r * 0.62, -r * 0.82);
      ctx.stroke();
      // Tsuba
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, r * 0.28);
      ctx.lineTo(-r * 0.08, r * 0.62);
      ctx.stroke();
      // Crescent slash accent
      ctx.beginPath();
      ctx.arc(r * 0.04, -r * 0.05, r * 0.52, -Math.PI * 0.75, -Math.PI * 0.12);
      ctx.stroke();
      break;
    }
    case 'monocleRapier': {
      // Monocle lens + chain
      ctx.beginPath();
      ctx.arc(-r * 0.16, -r * 0.18, r * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      // Rapier thrust diagonally through
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, r * 0.72);
      ctx.lineTo(r * 0.76, -r * 0.72);
      ctx.stroke();
      // Basket guard
      ctx.beginPath();
      ctx.arc(-r * 0.38, r * 0.45, r * 0.22, -Math.PI * 0.3, Math.PI * 0.9);
      ctx.stroke();
      break;
    }
    case 'funeralHammer': {
      // Shaft
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.82);
      ctx.lineTo(0, r * 0.92);
      ctx.stroke();
      // Heavy mallet head
      ctx.beginPath();
      ctx.rect(-r * 0.66, -r * 0.68, r * 1.32, r * 0.44);
      ctx.stroke();
      // Engraving diamond on head
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(r * 0.2, -r * 0.46);
      ctx.lineTo(0, -r * 0.3);
      ctx.lineTo(-r * 0.2, -r * 0.46);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
};

/**
 * Generate an inline SVG string of the same heraldic emblem for HTML result cards.
 */
root.getNightfarerEmblemSVG = function (type) {
  const paths = {
    greatsword:
      '<polygon points="16,3 19,9 18,22 14,22 13,9" /><line x1="16" y1="7" x2="16" y2="20" /><line x1="8" y1="22" x2="24" y2="22" /><line x1="16" y1="22" x2="16" y2="29" />',
    halberdShield:
      '<path d="M7,6 H25 L24,18 C23,24 16,28 16,29 C16,28 9,24 8,18 Z" /><line x1="16" y1="10" x2="16" y2="23" /><line x1="11" y1="15" x2="21" y2="15" />',
    bow:
      '<path d="M15,4 A12,12 0 0 1 15,28" /><line x1="15" y1="4" x2="15" y2="28" /><line x1="6" y1="16" x2="28" y2="16" /><polyline points="23,12 28,16 23,20" />',
    pocketWatch:
      '<circle cx="16" cy="18" r="10" /><line x1="16" y1="8" x2="16" y2="5" /><circle cx="16" cy="4" r="2" /><polyline points="16,12 16,18 21,21" />',
    colossalAxe:
      '<line x1="16" y1="3" x2="16" y2="29" /><path d="M16,8 C25,6 27,13 25,17 C22,19 19,18 16,17" /><path d="M16,8 C7,6 5,13 7,17 C10,19 13,18 16,17" />',
    lyre:
      '<path d="M9,6 C4,14 8,27 16,27 C24,27 28,14 23,6" /><line x1="8" y1="9" x2="24" y2="9" /><line x1="13" y1="9" x2="13" y2="26" /><line x1="16" y1="9" x2="16" y2="27" /><line x1="19" y1="9" x2="19" y2="26" />',
    arcanePrism:
      '<polygon points="16,3 27,16 16,29 5,16" /><circle cx="16" cy="16" r="5" /><circle cx="16" cy="16" r="1.4" fill="currentColor" />',
    katana:
      '<path d="M7,27 Q18,17 25,4" /><line x1="9" y1="20" x2="15" y2="25" /><path d="M9,11 A8,8 0 0 1 22,10" />',
    monocleRapier:
      '<circle cx="13" cy="13" r="6.5" /><line x1="6" y1="26" x2="27" y2="5" /><path d="M12,20 A3.5,3.5 0 1 1 8,24" />',
    funeralHammer:
      '<line x1="16" y1="4" x2="16" y2="29" /><rect x="6" y="6" width="20" height="7" /><polygon points="16,7 19,9.5 16,12 13,9.5" />'
  };

  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[type] || ''}</svg>`;
};
})(typeof module !== 'undefined' ? module.exports : window);
