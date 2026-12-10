import type { BonusCategory } from '../types';

export interface BonusWeightResult {
  weight: number;
  category: BonusCategory | 'elite_move';
  highlightEn: string;
  highlightCs: string;
  icon: string;
  iconAsset: string;
}

const HAS_MULTIPLIER_OR_BOOST_RE =
  /(\b[2-9]\s*[×x](?![a-z0-9])|\b1[.,]5\s*[×x](?![a-z0-9])|\b1\/[234]\b|[½¼]|\b(?:double|triple|quadruple|boosted|extra|bonus|increased|more|half|halved|guaranteed|additional)\b|\b(?:dvojnásobn|trojnásobn|poloviční|zvýšen|dodatečn|extra|bonusov|zaručen)|\b\d{1,3}(?:[,\s]\d{3})+\b)/i;

const GENERIC_RESEARCH_REWARD_RE =
  /^(?:earn|get|receive|timed research featuring|field research featuring|complete .* to earn)\s+(?:xp\s+and\s+stardust|stardust\s+and\s+xp|xp,\s*stardust)/i;

export function evaluateBonusImpact(textEn: string, textCs?: string): BonusWeightResult {
  const lowerEn = (textEn || '').toLowerCase().trim();
  const lowerCs = (textCs || '').toLowerCase().trim();
  const combined = `${lowerEn} ${lowerCs}`;

  // 0. Guard against generic non-multiplier research blurbs ("Earn XP and Stardust for completing research tasks")
  if (GENERIC_RESEARCH_REWARD_RE.test(lowerEn) && !HAS_MULTIPLIER_OR_BOOST_RE.test(combined)) {
    return {
      weight: 0,
      category: 'general',
      highlightEn: textEn,
      highlightCs: textCs || textEn,
      icon: '🎁',
      iconAsset: '/images/items/poke-ball.svg'
    };
  }

  // 1. Stardust Multipliers (+2 to +3 pts) — requires an actual multiplier, boost, or specific Stardust bonus
  if (
    (lowerEn.includes('stardust') ||
      lowerEn.includes('dust') ||
      lowerCs.includes('hvězdný prach') ||
      lowerCs.includes('prach')) &&
    HAS_MULTIPLIER_OR_BOOST_RE.test(combined) &&
    !lowerEn.includes('trade stardust')
  ) {
    const isBig = /[3-9]\s*[×x]|triple|quadruple|trojnásobn/i.test(combined);
    return {
      weight: isBig ? 3 : 2,
      category: 'stardust',
      highlightEn: `✨ ${textEn} (High value grind)`,
      highlightCs: `✨ ${textCs || textEn} (Vynikající pro farmení prachu)`,
      icon: '✨',
      iconAsset: '/images/items/stardust.svg'
    };
  }

  // 2. Free Raid Passes & Remote Raid Limit (+2 pts)
  if (
    lowerEn.includes('raid pass') ||
    lowerEn.includes('raid passes') ||
    lowerEn.includes('remote raid') ||
    lowerCs.includes('raid pass') ||
    lowerCs.includes('vzdálený raid')
  ) {
    return {
      weight: 2,
      category: 'raid_pass',
      highlightEn: `🎟️ ${textEn}`,
      highlightCs: `🎟️ ${textCs || textEn}`,
      icon: '🎟️',
      iconAsset: '/images/items/premium-battle-pass.svg'
    };
  }

  // 3. Guaranteed XL Candy / Extra XL Candy (+2 pts)
  if (
    lowerEn.includes('candy xl') ||
    lowerEn.includes('xl candy') ||
    lowerEn.includes('guaranteed xl') ||
    lowerCs.includes('candy xl') ||
    lowerCs.includes('xl bonbón')
  ) {
    return {
      weight: 2,
      category: 'xl_candy',
      highlightEn: `🍬 ${textEn}`,
      highlightCs: `🍬 ${textCs || textEn}`,
      icon: '🍬',
      iconAsset: '/images/items/candy-xl.svg'
    };
  }

  // 4. Rocket Frustration Removal (+2 pts)
  if (lowerEn.includes('frustration') || lowerCs.includes('frustration')) {
    return {
      weight: 2,
      category: 'rocket',
      highlightEn: `🟣 ${textEn}`,
      highlightCs: `🟣 ${textCs || textEn}`,
      icon: '🟣',
      iconAsset: '/images/items/charged-tm.svg'
    };
  }

  // 5. Elite Move / Special Attack (+2 pts)
  if (
    lowerEn.includes('featured attack') ||
    lowerEn.includes('exclusive move') ||
    lowerEn.includes('signature attack') ||
    lowerCs.includes('speciální útok')
  ) {
    return {
      weight: 2,
      category: 'elite_move',
      highlightEn: `⚔️ ${textEn}`,
      highlightCs: `⚔️ ${textCs || textEn}`,
      icon: '⚔️',
      iconAsset: '/images/items/charged-tm.svg'
    };
  }

  // 6. Guaranteed Lucky / Special Trades (+2 pts for guaranteed Lucky, +1 pt for Special Trades)
  if (
    lowerEn.includes('guaranteed lucky') ||
    lowerEn.includes('lucky pokémon') ||
    lowerEn.includes('lucky pokemon') ||
    lowerEn.includes('lucky trade') ||
    lowerEn.includes('lucky friend') ||
    lowerCs.includes('lucky pokémon') ||
    lowerCs.includes('zaručený lucky')
  ) {
    return {
      weight: 2,
      category: 'trade',
      highlightEn: `🤝 ${textEn}`,
      highlightCs: `🤝 ${textCs || textEn}`,
      icon: '🤝',
      iconAsset: '/images/items/trade-badge.svg'
    };
  }

  // 7. Boosted Shiny Odds (+2 pts)
  if (
    (lowerEn.includes('shiny') || lowerCs.includes('shiny') || lowerCs.includes('leskl')) &&
    /increased|boosted|higher|zvýšen/i.test(combined)
  ) {
    return {
      weight: 2,
      category: 'shiny',
      highlightEn: `✨ ${textEn}`,
      highlightCs: `✨ ${textCs || textEn}`,
      icon: '✨',
      iconAsset: '/images/items/shiny-sparkle.svg'
    };
  }

  // 8. Catch / Hatch / Transfer Candy Multipliers (+1 to +2 pts)
  if (
    (lowerEn.includes('candy') || lowerCs.includes('bonbón') || lowerCs.includes('candy')) &&
    HAS_MULTIPLIER_OR_BOOST_RE.test(combined)
  ) {
    const isBig = /[3-9]\s*[×x]|triple|trojnásobn/i.test(combined);
    return {
      weight: isBig ? 2 : 1,
      category: 'candy',
      highlightEn: `🍬 ${textEn}`,
      highlightCs: `🍬 ${textCs || textEn}`,
      icon: '🍬',
      iconAsset: '/images/items/rare-candy.svg'
    };
  }

  // 9. Hatch Distance Reduction / Egg Bonuses (+1 pt)
  if (
    lowerEn.includes('hatch') ||
    lowerEn.includes('incubator') ||
    lowerEn.includes('egg distance') ||
    lowerCs.includes('líhnutí') ||
    lowerCs.includes('inkubátor') ||
    lowerCs.includes('vejce')
  ) {
    return {
      weight: 1,
      category: 'hatch',
      highlightEn: `🥚 ${textEn}`,
      highlightCs: `🥚 ${textCs || textEn}`,
      icon: '🥚',
      iconAsset: '/images/items/super-incubator.svg'
    };
  }

  // 10. XP Multipliers (+1 pt — requires actual boost/multiplier or fixed bonus XP)
  if (
    (lowerEn.includes('xp') ||
      lowerEn.includes('experience') ||
      lowerCs.includes('xp') ||
      lowerCs.includes('zkušenost')) &&
    HAS_MULTIPLIER_OR_BOOST_RE.test(combined)
  ) {
    return {
      weight: 1,
      category: 'xp',
      highlightEn: `⚡ ${textEn}`,
      highlightCs: `⚡ ${textCs || textEn}`,
      icon: '⚡',
      iconAsset: '/images/items/xp-badge.svg'
    };
  }

  // 11. Special Trades / Trade Cost (+1 pt)
  if (
    lowerEn.includes('special trade') ||
    lowerEn.includes('trade stardust') ||
    lowerCs.includes('special trade') ||
    lowerCs.includes('výměn')
  ) {
    return {
      weight: 1,
      category: 'trade',
      highlightEn: `🤝 ${textEn}`,
      highlightCs: `🤝 ${textCs || textEn}`,
      icon: '🤝',
      iconAsset: '/images/items/trade-badge.svg'
    };
  }

  return {
    weight: 0,
    category: 'general',
    highlightEn: textEn,
    highlightCs: textCs || textEn,
    icon: '🎁',
    iconAsset: '/images/items/poke-ball.svg'
  };
}
