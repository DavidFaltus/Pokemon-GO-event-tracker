import type { Language } from '../data/translations';
import type {
  BonusCategory,
  EventScope,
  PokemonFormBadge,
  PriorityTargetReasonTag,
  PriorityTargetSource,
} from '../types';

export const REASON_TAG_LABELS: Record<PriorityTargetReasonTag, Record<Language, string>> = {
  'shiny-debut': {
    cs: 'Shiny debut',
    en: 'Shiny Debut',
    ja: '色違い初登場',
    ru: 'Дебют Shiny',
  },
  debut: {
    cs: 'Debut',
    en: 'Debut',
    ja: '初登場',
    ru: 'Дебют',
  },
  'legacy-move': {
    cs: 'Speciální útok',
    en: 'Legacy Move',
    ja: '特別なわざ',
    ru: 'Особая атака',
  },
  'pve-top': {
    cs: 'Top PvE',
    en: 'Top Raid DPS',
    ja: 'レイド最強格',
    ru: 'Топ PvE',
  },
  'pvp-top': {
    cs: 'Top PvP',
    en: 'Top PvP',
    ja: 'PvP上位',
    ru: 'Топ PvP',
  },
  costume: {
    cs: 'Kostým',
    en: 'Costume',
    ja: 'コスチューム',
    ru: 'Костюм',
  },
  'xl-farm': {
    cs: 'XL Farma',
    en: 'XL Farm',
    ja: 'アメXL狙い',
    ru: 'Фарм XL',
  },
};

export const VALUE_METER_LABELS: Record<'shiny' | 'pvp' | 'pve' | 'farm', Record<Language, string>> = {
  shiny: { cs: 'Shiny', en: 'Shiny', ja: '色違い', ru: 'Shiny' },
  pvp: { cs: 'PvP', en: 'PvP', ja: 'PvP', ru: 'PvP' },
  pve: { cs: 'PvE', en: 'PvE', ja: 'PvE', ru: 'PvE' },
  farm: { cs: 'Farma', en: 'Farm', ja: '育成', ru: 'Фарм' },
};

export const TIER_BADGE_LABELS: Record<'free' | 'ticket' | 'deluxe', Record<Language, string>> = {
  free: { cs: 'ZDARMA', en: 'FREE', ja: '無料', ru: 'БЕСПЛ.' },
  ticket: { cs: 'LÍSTEK', en: 'TICKET', ja: 'チケット', ru: 'БИЛЕТ' },
  deluxe: { cs: 'DELUXE', en: 'DELUXE', ja: 'デラックス', ru: 'DELUXE' },
};

export const SCOPE_LABELS: Record<'regional' | 'in-person' | 'optional-ticket' | 'ticket-only', Record<Language, string>> = {
  regional: { cs: 'Regionální', en: 'Regional', ja: '地域限定', ru: 'Региональное' },
  'in-person': { cs: 'Na místě', en: 'In-Person', ja: 'リアル開催', ru: 'Офлайн' },
  'optional-ticket': { cs: 'Volitelný lístek', en: 'Optional Ticket', ja: '有料チケット有', ru: 'Есть билет' },
  'ticket-only': { cs: 'Pouze s lístkem', en: 'Ticket Only', ja: 'チケット限定', ru: 'По билету' },
};

export const FORM_BADGE_LABELS: Record<PokemonFormBadge, Record<Language, string>> = {
  shadow: { cs: 'Shadow', en: 'Shadow', ja: 'シャドウ', ru: 'Теневой' },
  mega: { cs: 'Mega', en: 'Mega', ja: 'メガ', ru: 'Мега' },
  primal: { cs: 'Primal', en: 'Primal', ja: 'ゲンシ', ru: 'Прайм' },
  dynamax: { cs: 'D-MAX', en: 'D-MAX', ja: 'ダイマックス', ru: 'D-MAX' },
  gigantamax: { cs: 'G-MAX', en: 'G-MAX', ja: 'キョダイ', ru: 'G-MAX' },
  costume: { cs: 'KOSTÝM', en: 'COSTUME', ja: '衣装', ru: 'КОСТЮМ' },
  regional: { cs: 'REGION', en: 'REGIONAL', ja: '地域', ru: 'РЕГИОН' },
};

export const ACQUISITION_LABELS: Record<'evolve' | 'catch' | 'super-max' | 'tm', Record<Language, string>> = {
  evolve: { cs: 'Evolucí', en: 'Evolve', ja: '進化で習得', ru: 'Эволюция' },
  catch: { cs: 'Při chycení', en: 'On Catch', ja: '捕獲時習得', ru: 'При поимке' },
  'super-max': { cs: 'Super Max', en: 'Super Max', ja: 'スーパーマックス', ru: 'Супер Макс' },
  tm: { cs: 'Elite TM', en: 'Elite TM', ja: 'すごいわざマシン', ru: 'Elite TM' },
};

export const SOURCE_LABELS: Record<PriorityTargetSource, Record<Language, string>> = {
  debut: { cs: 'Debut', en: 'Debut', ja: '初登場', ru: 'Дебют' },
  wild: { cs: 'Divočina', en: 'Wild', ja: '野生', ru: 'Дикие' },
  raid: { cs: 'Raid', en: 'Raid', ja: 'レイド', ru: 'Рейд' },
  egg: { cs: 'Vejce', en: 'Egg', ja: 'タマゴ', ru: 'Яйца' },
  research: { cs: 'Výzkum', en: 'Research', ja: 'リサーチ', ru: 'Задания' },
  'go-pass': { cs: 'GO Pass', en: 'GO Pass', ja: 'GOパス', ru: 'GO Pass' },
  attack: { cs: 'Útok', en: 'Move', ja: '特別技', ru: 'Атака' },
};

export const POSTER_SECTION_LABELS: Record<
  Language,
  {
    priorityTargets: string;
    keyBonuses: string;
    poolPreview: string;
    moreCount: (n: number) => string;
    wildLabel: string;
    raidsLabel: string;
    eggsLabel: string;
    goPassFreeTrack: string;
    goPassDeluxeTrack: string;
    rank100Reward: string;
    countersLabel: string;
    hundoLabel: string;
    confirmedBonuses: string;
    fieldResearch: string;
    newBadge: string;
    fromEvoPrefix: (evo: string) => string;
  }
> = {
  cs: {
    priorityTargets: 'TOP CÍLE K LOVU',
    keyBonuses: 'KLÍČOVÉ BONUSY',
    poolPreview: 'RYCHLÝ NÁHLED VÝSKYTU',
    moreCount: (n) => `+${n} dalších`,
    wildLabel: 'Divočina',
    raidsLabel: 'Raidy',
    eggsLabel: 'Vejce',
    goPassFreeTrack: 'ZDARMA (FREE)',
    goPassDeluxeTrack: 'DELUXE TRACK',
    rank100Reward: 'Rank 100 Odměna',
    countersLabel: 'Counters:',
    hundoLabel: '100% IV',
    confirmedBonuses: 'Potvrzené bonusy',
    fieldResearch: 'Field Research',
    newBadge: 'NEW',
    fromEvoPrefix: (evo) => `→ ${evo}`,
  },
  en: {
    priorityTargets: 'TOP TARGETS TO HUNT',
    keyBonuses: 'KEY BONUSES',
    poolPreview: 'POOL PREVIEW',
    moreCount: (n) => `+${n} more`,
    wildLabel: 'Wild',
    raidsLabel: 'Raids',
    eggsLabel: 'Eggs',
    goPassFreeTrack: 'FREE TRACK',
    goPassDeluxeTrack: 'DELUXE TRACK',
    rank100Reward: 'Rank 100 Reward',
    countersLabel: 'Counters:',
    hundoLabel: '100% IV',
    confirmedBonuses: 'Confirmed Bonuses',
    fieldResearch: 'Field Research',
    newBadge: 'NEW',
    fromEvoPrefix: (evo) => `→ ${evo}`,
  },
  ja: {
    priorityTargets: '最優先ターゲット',
    keyBonuses: '主なボーナス',
    poolPreview: '出現プレビュー',
    moreCount: (n) => `他+${n}`,
    wildLabel: '野生',
    raidsLabel: 'レイド',
    eggsLabel: 'タマゴ',
    goPassFreeTrack: '無料トラック',
    goPassDeluxeTrack: 'デラックス',
    rank100Reward: 'ランク100報酬',
    countersLabel: '対策:',
    hundoLabel: '100% IV',
    confirmedBonuses: '確認済みボーナス',
    fieldResearch: 'フィールドリサーチ',
    newBadge: 'NEW',
    fromEvoPrefix: (evo) => `→ ${evo}`,
  },
  ru: {
    priorityTargets: 'ТОП ЦЕЛИ СОБЫТИЯ',
    keyBonuses: 'КЛЮЧЕВЫЕ БОНУСЫ',
    poolPreview: 'ПРЕВЬЮ ПОКЕМОНОВ',
    moreCount: (n) => `ещё +${n}`,
    wildLabel: 'Дикие',
    raidsLabel: 'Рейды',
    eggsLabel: 'Яйца',
    goPassFreeTrack: 'БЕСПЛАТНО',
    goPassDeluxeTrack: 'DELUXE ТРЕК',
    rank100Reward: 'Награда 100 ранга',
    countersLabel: 'Контры:',
    hundoLabel: '100% IV',
    confirmedBonuses: 'Подтверждённые бонусы',
    fieldResearch: 'Полевые исследования',
    newBadge: 'NEW',
    fromEvoPrefix: (evo) => `→ ${evo}`,
  },
};

export function getScopeBadgeLabel(scope: EventScope | undefined, lang: Language): string | null {
  if (!scope) return null;
  if (scope.type === 'in-person') {
    const region = scope.regions?.[0];
    return region ? `📍 ${region}` : `📍 ${SCOPE_LABELS['in-person'][lang] || SCOPE_LABELS['in-person'].en}`;
  }
  if (scope.type === 'regional') {
    const region = scope.regions?.[0];
    return region ? `🌍 ${region}` : `🌍 ${SCOPE_LABELS.regional[lang] || SCOPE_LABELS.regional.en}`;
  }
  if (scope.ticketMode === 'ticket-only') {
    return `🎟️ ${SCOPE_LABELS['ticket-only'][lang] || SCOPE_LABELS['ticket-only'].en}`;
  }
  return null;
}

export interface InferredBonusVisual {
  iconAsset: string;
  valueBadge?: string;
  shortLabel: string;
  category: BonusCategory;
}

const SHORT_CATEGORY_LABELS: Record<BonusCategory, Record<Language, string>> = {
  stardust: { cs: 'Stardust', en: 'Stardust', ja: 'ほしのすな', ru: 'Зв. пыль' },
  xp: { cs: 'XP bonus', en: 'XP Bonus', ja: 'XPアップ', ru: 'Опыт XP' },
  candy: { cs: 'Candy', en: 'Catch Candy', ja: 'アメ', ru: 'Конфеты' },
  xl_candy: { cs: 'Candy XL', en: 'Candy XL', ja: 'アメXL', ru: 'XL Конфеты' },
  hatch: { cs: 'Líhnutí vajec', en: 'Hatch Dist.', ja: 'タマゴ孵化', ru: 'Вылупление' },
  raid_pass: { cs: 'Raid Passy', en: 'Raid Passes', ja: 'レイドパス', ru: 'Рейд-пассы' },
  lure: { cs: 'Lure Moduly', en: 'Lure Modules', ja: 'ルアー', ru: 'Приманки' },
  incense: { cs: 'Incense', en: 'Incense', ja: 'おこう', ru: 'Благовоние' },
  shiny: { cs: 'Shiny šance', en: 'Shiny Odds', ja: '色違い確率', ru: 'Шанс Shiny' },
  trade: { cs: 'Výměny', en: 'Trades', ja: '交換', ru: 'Обмены' },
  rocket: { cs: 'GO Rocket', en: 'GO Rocket', ja: 'ロケット団', ru: 'GO Rocket' },
  move: { cs: 'Speciální útok', en: 'Special Move', ja: '特別なわざ', ru: 'Особая атака' },
  ticket: { cs: 'Lístek / Pass', en: 'Ticket Perk', ja: 'チケット特典', ru: 'Билет' },
  general: { cs: 'Bonus', en: 'Bonus', ja: 'ボーナス', ru: 'Бонус' },
};

/**
 * Lightweight, zero-JSON fallback mapper for bonuses that don't yet carry
 * precomputed backend `iconAsset` / `valueBadge` / `shortLabel`.
 */
export function inferBonusVisual(rawText: string, lang: Language, categoryHint?: BonusCategory): InferredBonusVisual {
  const clean = (rawText || '').replace(/\s+/g, ' ').trim();
  const lower = clean.toLowerCase();

  // Extract multiplier / numeric token (e.g. 2×, 3x, 1/2, 1/4, +5, 3h, 20)
  // Guard against matching "500 XP" as "500×" by requiring x/× NOT be followed by a letter.
  const multMatch = clean.match(/\b(\d+(?:[.,]\d+)?\s*[×x])(?![a-zA-Z])/i);
  const fracMatch = clean.match(/(1\/2|1\/4|½|¼)/);
  const hoursMatch = clean.match(/(\d+)\s*(?:h\b|hr|hour|hodin|時間|час)/i);
  const plusMatch = clean.match(/\+\s*(\d+)/);
  const upToMatch = clean.match(/(?:up to|až|最大|до)\s*(\d+)/i);
  const percentMatch = clean.match(/(\d+\s*%)/);

  let valueBadge: string | undefined;
  if (fracMatch) {
    valueBadge = fracMatch[1] === '1/2' ? '½' : fracMatch[1] === '1/4' ? '¼' : fracMatch[1];
  } else if (multMatch) {
    valueBadge = multMatch[1].replace(/\s+/g, '').replace(/x/i, '×');
  } else if (hoursMatch) {
    valueBadge = `${hoursMatch[1]}h`;
  } else if (plusMatch) {
    valueBadge = `+${plusMatch[1]}`;
  } else if (upToMatch) {
    valueBadge = `${upToMatch[1]}×`;
  } else if (percentMatch) {
    valueBadge = percentMatch[1].replace(/\s+/g, '');
  }

  let category: BonusCategory = categoryHint || 'general';
  let iconAsset = '/images/items/poke-ball.svg';

  if (lower.includes('frustration') || lower.includes('charged tm') || lower.includes('elite') || lower.includes('signature') || lower.includes('útok') || lower.includes('атак')) {
    category = 'move';
    iconAsset = '/images/items/charged-tm.svg';
    if (!valueBadge) valueBadge = 'TM';
  } else if (lower.includes('xl') && (lower.includes('candy') || lower.includes('bonb') || lower.includes('アメ') || lower.includes('конф'))) {
    category = 'xl_candy';
    iconAsset = '/images/items/candy-xl.svg';
  } else if (lower.includes('stardust') || lower.includes('hvězdný prach') || lower.includes('ほしのすな') || lower.includes('пыл')) {
    category = 'stardust';
    iconAsset = '/images/items/stardust.svg';
  } else if (lower.includes('hatch') || lower.includes('líhnut') || lower.includes('incubat') || lower.includes('inkubát') || lower.includes('ふか') || lower.includes('вылуп') || lower.includes('vajíč') || lower.includes('egg')) {
    category = 'hatch';
    iconAsset = lower.includes('incubat') || lower.includes('inkubát') || lower.includes('hatch') || lower.includes('líhnut') || lower.includes('ふか') || lower.includes('вылуп')
      ? '/images/items/super-incubator.svg'
      : '/images/items/egg-badge.svg';
  } else if (lower.includes('raid pass') || lower.includes('remote raid') || lower.includes('raid') || lower.includes('рейд') || lower.includes('レイド')) {
    category = 'raid_pass';
    iconAsset = '/images/items/premium-battle-pass.svg';
  } else if (lower.includes('lure') || lower.includes('ルアー') || lower.includes('приман')) {
    category = 'lure';
    iconAsset = '/images/items/lure-module.svg';
  } else if (lower.includes('incense') || lower.includes('kadidl') || lower.includes('おこう') || lower.includes('благовон')) {
    category = 'incense';
    iconAsset = '/images/items/incense.svg';
  } else if (lower.includes('shiny') || lower.includes('leskl') || lower.includes('色違い') || lower.includes('блестящ')) {
    category = 'shiny';
    iconAsset = '/images/items/shiny-sparkle.svg';
    if (!valueBadge) valueBadge = '✨';
  } else if (lower.includes('trade') || lower.includes('lucky') || lower.includes('výměn') || lower.includes('交換') || lower.includes('обмен')) {
    category = 'trade';
    iconAsset = '/images/items/trade-badge.svg';
  } else if (lower.includes('rocket') || lower.includes('shadow') || lower.includes('ロケット') || lower.includes('тенев')) {
    category = 'rocket';
    iconAsset = '/images/items/shadow-badge.svg';
  } else if (lower.includes('candy') || lower.includes('bonb') || lower.includes('アメ') || lower.includes('конф')) {
    category = 'candy';
    iconAsset = '/images/items/rare-candy.svg';
  } else if (lower.includes('xp') || lower.includes('zkušen') || lower.includes('опыт')) {
    category = 'xp';
    iconAsset = '/images/items/xp-badge.svg';
  } else if (lower.includes('max particle') || lower.includes('power spot') || lower.includes('マックス粒子')) {
    category = 'general';
    iconAsset = '/images/items/max-particle.svg';
  } else if (lower.includes('mega') || lower.includes('メガ')) {
    category = 'general';
    iconAsset = '/images/items/mega-energy.svg';
  } else if (lower.includes('ticket') || lower.includes('pass') || lower.includes('lístk') || lower.includes('билет') || lower.includes('チケット')) {
    category = 'ticket';
    iconAsset = '/images/items/ticket-pass.svg';
  }

  // Produce a concise micro-label (≤26 chars) instead of raw full sentences
  let shortLabel = clean;
  if (clean.length > 26) {
    shortLabel = SHORT_CATEGORY_LABELS[category]?.[lang] || clean.slice(0, 25).trim() + '…';
  } else if (valueBadge) {
    // Strip leading multiplier/fraction even when ASCII 'x' or '1/2' was normalized to '×' or '½'
    const leadingBadgeRe = new RegExp(
      `^(?:${valueBadge
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/×/g, '[×x]')
        .replace(/½/g, '(?:½|1\\/2)')
        .replace(/¼/g, '(?:¼|1\\/4)')})\\s*`,
      'i'
    );
    const stripped = shortLabel.replace(leadingBadgeRe, '').trim();
    if (stripped.length >= 2) shortLabel = stripped;
  }

  return { iconAsset, valueBadge, shortLabel, category };
}
