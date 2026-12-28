export type RaidTier =
  | '6'
  | 'super-mega'
  | 'primal'
  | '5'
  | 'shadow-5'
  | '4'
  | 'mega'
  | '3'
  | 'shadow-3'
  | '1'
  | 'shadow-1';

export type RaidFilterBucket = '6' | '5' | '4-mega' | '3' | '1';

export type MaxBattleTier = '6' | '5' | '4' | '3' | '2' | '1';

export interface MaxBattleBoss {
  id: string;
  name: string;
  localizedName?: Partial<Record<string, string>> | string;
  maxType: 'gigantamax' | 'dynamax';
  tier: MaxBattleTier;
  mpCost: number | string;
  xpReward?: number;
  stardustReward?: number;
  canBeShiny: boolean;
  image: string;
  types?: string[];
  cpRange?: string | { min: number; max: number };
  start: string;
  end: string;
  eventID: string;
  eventName: string;
  eventType: string;
}

export interface MaxBattleMeta {
  maxType: 'gigantamax' | 'dynamax';
  tier: MaxBattleTier;
  mpCost: number;
  xpReward: number;
  stardustReward?: number;
}

const KNOWN_TIER_2_DYNAMAX = new Set<string>([
  'eevee',
  'darumaka',
  'feebas',
  'machop',
  'shuckle',
  'wailmer',
]);

const KNOWN_TIER_3_DYNAMAX = new Set<string>([
  'beldum',
  'metang',
  'falinks',
  'cryogonal',
  'chansey',
  'passimian',
  'sableye',
  'deino',
  'electabuzz',
  'magmar',
  'hitmonlee',
  'hitmonchan',
  'hitmontop',
  'lapras',
  'snorlax',
  'drampa',
  'duraludon',
  'ivysaur',
  'charmeleon',
  'wartortle',
  'haunter',
  'machoke',
  'eelektrik',
  'omastar',
  'kabutops',
  'wailord',
  'darmanitan',
  'excadrill',
]);

const KNOWN_TIER_4_DYNAMAX = new Set<string>(['toxtricity']);

const KNOWN_TIER_5_DYNAMAX = new Set<string>([
  'articuno',
  'zapdos',
  'moltres',
  'raikou',
  'entei',
  'suicune',
  'lugia',
  'ho-oh',
  'latias',
  'latios',
  'regirock',
  'regice',
  'registeel',
  'regieleki',
  'regidrago',
  'uxie',
  'mesprit',
  'azelf',
  'zacian',
  'zamazenta',
  'eternatus',
  'kubfu',
  'urshifu',
]);

export function getMaxBattleRewardsForTier(
  tier: MaxBattleTier,
  bossOrEventName: string = ''
): { mpCost: number; xpReward: number; stardustReward?: number } {
  const lower = bossOrEventName.toLowerCase();
  if (lower.includes('eternamax') || lower.includes('eternatus')) {
    return { mpCost: 800, xpReward: 50000, stardustReward: 25000 };
  }
  switch (tier) {
    case '6':
      return { mpCost: 800, xpReward: 25000, stardustReward: 25000 };
    case '5':
      return { mpCost: 800, xpReward: 15000, stardustReward: 15000 };
    case '4':
      return { mpCost: 800, xpReward: 10000 };
    case '3':
      return { mpCost: 400, xpReward: 7500 };
    case '2':
      return { mpCost: 400, xpReward: 6000 };
    case '1':
    default:
      return { mpCost: 250, xpReward: 5000 };
  }
}

/**
 * Authoritative client-side Max Battle tier, MP cost, XP reward, and Stardust reward resolver.
 * Matches official in-game Max Battle tables (Tiers 1-6) and backend `inferMaxBattleTierAndCost`.
 */
export function inferMaxBattleMeta(
  eventOrBossName: string,
  options?: { isGigantamax?: boolean; bossName?: string; explicitTier?: string }
): MaxBattleMeta {
  const combined = `${eventOrBossName || ''} ${options?.bossName || ''}`.toLowerCase();
  const explicitTier = (options?.explicitTier || '').toLowerCase().trim();

  if (
    options?.isGigantamax ||
    combined.includes('eternamax') ||
    combined.includes('eternatus') ||
    combined.includes('gigantamax') ||
    combined.includes('g-max') ||
    explicitTier.includes('gigantamax') ||
    explicitTier === 'gmax' ||
    explicitTier === 'g-max' ||
    explicitTier === '6' ||
    explicitTier.includes('6-star') ||
    combined.includes('6-star')
  ) {
    return { maxType: 'gigantamax', tier: '6', ...getMaxBattleRewardsForTier('6', combined) };
  }

  if (explicitTier === '5' || explicitTier === 'max-5' || explicitTier.includes('5-star') || combined.includes('5-star') || combined.includes('legendary')) {
    return { maxType: 'dynamax', tier: '5', ...getMaxBattleRewardsForTier('5', combined) };
  }
  if (explicitTier === '4' || explicitTier === 'max-4' || explicitTier.includes('4-star') || combined.includes('4-star')) {
    return { maxType: 'dynamax', tier: '4', ...getMaxBattleRewardsForTier('4', combined) };
  }
  if (explicitTier === '3' || explicitTier === 'max-3' || explicitTier.includes('3-star') || combined.includes('3-star')) {
    return { maxType: 'dynamax', tier: '3', ...getMaxBattleRewardsForTier('3', combined) };
  }
  if (explicitTier === '2' || explicitTier === 'max-2' || explicitTier.includes('2-star') || combined.includes('2-star')) {
    return { maxType: 'dynamax', tier: '2', ...getMaxBattleRewardsForTier('2', combined) };
  }
  if (explicitTier === '1' || explicitTier === 'max-1' || explicitTier.includes('1-star') || combined.includes('1-star')) {
    return { maxType: 'dynamax', tier: '1', ...getMaxBattleRewardsForTier('1', combined) };
  }

  // Species-based lookup (check explicit bossName first, then scan tokens in event name)
  const cleanBoss = (options?.bossName || eventOrBossName || '')
    .toLowerCase()
    .replace(/during\s+max\s+monday/gi, '')
    .replace(/max\s*(?:monday|battles?|battle\s*day|weekend)/gi, '')
    .replace(/^(?:dynamax|gigantamax|g-max)\s+/i, '')
    .replace(/\b(?:dynamax|gigantamax|g-max)\b/gi, '')
    .replace(/\b(?:alolan|galarian|hisuian|paldean)\b/gi, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const candidates = new Set<string>();
  if (cleanBoss) candidates.add(cleanBoss);
  for (const tok of cleanBoss.split(/\s+/)) {
    if (tok) candidates.add(tok);
  }

  for (const c of candidates) {
    if (KNOWN_TIER_5_DYNAMAX.has(c)) {
      return { maxType: 'dynamax', tier: '5', ...getMaxBattleRewardsForTier('5', combined) };
    }
  }
  for (const c of candidates) {
    if (KNOWN_TIER_4_DYNAMAX.has(c)) {
      return { maxType: 'dynamax', tier: '4', ...getMaxBattleRewardsForTier('4', combined) };
    }
  }
  for (const c of candidates) {
    if (KNOWN_TIER_3_DYNAMAX.has(c)) {
      return { maxType: 'dynamax', tier: '3', ...getMaxBattleRewardsForTier('3', combined) };
    }
  }
  for (const c of candidates) {
    if (KNOWN_TIER_2_DYNAMAX.has(c)) {
      return { maxType: 'dynamax', tier: '2', ...getMaxBattleRewardsForTier('2', combined) };
    }
  }

  // Default for standard 1★ Dynamax bosses (e.g., Magikarp, Roggenrola, Slowpoke, Mareanie, Trapinch, starters)
  return { maxType: 'dynamax', tier: '1', ...getMaxBattleRewardsForTier('1', combined) };
}

const MEGA_LEGENDARY_PATTERNS: RegExp[] = [
  /\bmega\s+rayquaza\b/i,
  /\bmega\s+latias\b/i,
  /\bmega\s+latios\b/i,
  /\bmega\s+mewtwo\b/i,
  /\bmega\s+diancie\b/i,
  /\bmega\s+zygarde\b/i,
];

export function isMegaLegendaryName(bossName: string = ''): boolean {
  const clean = bossName.trim();
  if (!clean) return false;
  return MEGA_LEGENDARY_PATTERNS.some((pattern) => pattern.test(clean));
}

export function isSuperMegaOrPrimalName(bossName: string = ''): boolean {
  const lower = bossName.toLowerCase();
  return lower.includes('primal') || lower.includes('super mega') || lower.includes('super-mega');
}

/**
 * Normalizes any raw raid tier string + boss name into the canonical RaidTier union.
 * - Preserves 4★ raids (never collapses 4★ into 1★)
 * - Detects Primal, Super Mega, and Mega Legendary (Rayquaza, Latias, Latios, Mewtwo, etc.)
 *   at the 6★ top tier while regular Mega stays at 4★ level ('mega').
 */
export function normalizeRaidTier(rawTier: unknown, bossName: string = ''): RaidTier {
  const lowerName = (bossName || '').toLowerCase().trim();
  const isShadowByName = lowerName.includes('shadow');
  const isPrimalByName = lowerName.includes('primal');
  const isSuperMegaByName = lowerName.includes('super mega') || lowerName.includes('super-mega');
  const isMegaLegendaryByName = isMegaLegendaryName(bossName);
  const isRegularMegaByName = lowerName.includes('mega') && !isSuperMegaByName && !isMegaLegendaryByName;

  if (rawTier === undefined || rawTier === null || String(rawTier).trim() === '') {
    if (isPrimalByName) return 'primal';
    if (isSuperMegaByName) return 'super-mega';
    if (isMegaLegendaryByName) return '6';
    if (isRegularMegaByName) return 'mega';
    if (isShadowByName) return 'shadow-5';
    return '5';
  }

  const lower = String(rawTier).toLowerCase().trim();
  const hasShadow = lower.includes('shadow') || isShadowByName;

  // Top tier: Primal / Super Mega / 6★ / Mega Legendary
  if (lower === 'primal' || lower.includes('primal') || isPrimalByName) {
    return 'primal';
  }
  if (lower === 'super-mega' || lower.includes('super-mega') || lower.includes('super mega') || isSuperMegaByName) {
    return 'super-mega';
  }
  if (
    lower === '6' ||
    /\b6\b/.test(lower) ||
    /6\s*[★*]/.test(lower) ||
    lower.includes('6-star') ||
    lower.includes('tier 6') ||
    lower.includes('mega-legendary') ||
    lower.includes('mega legendary') ||
    isMegaLegendaryByName
  ) {
    return '6';
  }

  // Regular Mega (4★ equivalent)
  if (lower === 'mega' || lower.includes('mega') || isRegularMegaByName) {
    return 'mega';
  }

  // 5★ / Shadow 5★ / Legendary / Elite / Ultra Beast
  if (
    lower === '5' ||
    lower === 'shadow-5' ||
    /\b5\b/.test(lower) ||
    /5\s*[★*]/.test(lower) ||
    lower.includes('5-star') ||
    lower.includes('tier 5') ||
    lower.includes('legendary') ||
    lower.includes('elite') ||
    lower.includes('ultra beast')
  ) {
    return hasShadow ? 'shadow-5' : '5';
  }

  // 4★
  if (
    lower === '4' ||
    /\b4\b/.test(lower) ||
    /4\s*[★*]/.test(lower) ||
    lower.includes('4-star') ||
    lower.includes('tier 4')
  ) {
    return '4';
  }

  // 3★ / Shadow 3★
  if (
    lower === '3' ||
    lower === 'shadow-3' ||
    /\b3\b/.test(lower) ||
    /3\s*[★*]/.test(lower) ||
    lower.includes('3-star') ||
    lower.includes('tier 3')
  ) {
    return hasShadow ? 'shadow-3' : '3';
  }

  // 1★ / Shadow 1★
  if (
    lower === '1' ||
    lower === 'shadow-1' ||
    /\b1\b/.test(lower) ||
    /1\s*[★*]/.test(lower) ||
    lower.includes('1-star') ||
    lower.includes('tier 1')
  ) {
    return hasShadow ? 'shadow-1' : '1';
  }

  return hasShadow ? 'shadow-1' : '1';
}

/**
 * Returns numeric rank for descending in-game star ordering:
 * 6★ (Super Mega / Primal / Mega Legendary) > 5★ > Shadow 5★ > 4★ / Mega > 3★ > Shadow 3★ > 1★ > Shadow 1★.
 * Higher number = higher tier (appears earlier in descending sort).
 */
export function getRaidTierRank(tier: unknown, bossName: string = ''): number {
  const normalized = normalizeRaidTier(tier, bossName);
  switch (normalized) {
    case 'super-mega':
      return 82;
    case 'primal':
      return 81;
    case '6':
      return 80;
    case '5':
      return 70;
    case 'shadow-5':
      return 60;
    case '4':
      return 51;
    case 'mega':
      return 50;
    case '3':
      return 40;
    case 'shadow-3':
      return 30;
    case '1':
      return 20;
    case 'shadow-1':
      return 10;
    default:
      return 0;
  }
}

/**
 * Returns a new array of raid bosses sorted in canonical descending in-game star order:
 * 6★ (Super Mega / Primal / Mega Legendary) → 5★ → Shadow 5★ → 4★ / Mega → 3★ → Shadow 3★ → 1★ → Shadow 1★.
 */
export function sortRaidBossesDescending<T extends { tier?: unknown; name?: string }>(bosses: readonly T[]): T[] {
  return [...bosses].sort((a, b) => {
    const rankDiff = getRaidTierRank(b.tier, b.name) - getRaidTierRank(a.tier, a.name);
    return rankDiff;
  });
}

/**
 * Maps a raid boss (or raw tier string) into the canonical UI filter pill bucket.
 */
export function getRaidFilterBucket(boss: { tier?: unknown; name?: string } | string): RaidFilterBucket {
  const normalized =
    typeof boss === 'string'
      ? normalizeRaidTier(boss, '')
      : normalizeRaidTier(boss.tier, boss.name || '');

  switch (normalized) {
    case '6':
    case 'super-mega':
    case 'primal':
      return '6';
    case '5':
    case 'shadow-5':
      return '5';
    case '4':
    case 'mega':
      return '4-mega';
    case '3':
    case 'shadow-3':
      return '3';
    case '1':
    case 'shadow-1':
    default:
      return '1';
  }
}

export function formatMaxCpRange(cpRange: MaxBattleBoss['cpRange'] | unknown): string {
  if (!cpRange) return '';
  if (typeof cpRange === 'string') {
    return cpRange.trim();
  }
  if (typeof cpRange === 'object' && cpRange !== null) {
    const obj = cpRange as { min?: unknown; max?: unknown };
    const min = typeof obj.min === 'number' ? obj.min : Number(obj.min);
    const max = typeof obj.max === 'number' ? obj.max : Number(obj.max);
    if (Number.isFinite(min) && Number.isFinite(max) && max > 0) {
      return min === max ? `${max}` : `${min} – ${max}`;
    }
    if (Number.isFinite(max) && max > 0) return `${max}`;
    if (Number.isFinite(min) && min > 0) return `${min}`;
  }
  return '';
}

function getMaxBossRank(boss: Pick<MaxBattleBoss, 'tier' | 'maxType'>): number {
  const tierNum = Number.parseInt(String(boss.tier), 10) || 1;
  const gmaxBonus = boss.maxType === 'gigantamax' ? 0.5 : 0;
  return tierNum + gmaxBonus;
}

/**
 * Filters scheduled Dynamax / Gigantamax bosses strictly by live time window:
 * `start <= nowMs <= end`.
 * Returns active bosses sorted descending by Max tier (6★ G-Max → 5★ → 3★ → 1★).
 */
export function filterActiveMaxBattles(
  maxBosses: readonly MaxBattleBoss[],
  nowMs: number = Date.now()
): MaxBattleBoss[] {
  if (!Array.isArray(maxBosses) || maxBosses.length === 0) return [];
  if (!Number.isFinite(nowMs)) return [];

  return maxBosses
    .filter((boss) => {
      if (!boss || !boss.start || !boss.end) return false;
      const startMs = Date.parse(boss.start);
      const endMs = Date.parse(boss.end);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
      return startMs <= nowMs && nowMs <= endMs;
    })
    .sort((a, b) => {
      const rankDiff = getMaxBossRank(b) - getMaxBossRank(a);
      if (rankDiff !== 0) return rankDiff;
      return Date.parse(a.end) - Date.parse(b.end);
    });
}

/**
 * Filters regular/shadow/mega raid bosses by optional `startTime` / `endTime` windows.
 * - Bosses without timestamps (e.g. evergreen live JSON tiers) remain visible.
 * - Bosses with `endTime <= nowMs` are hidden immediately so expired rotations never linger.
 * - Bosses with `startTime > nowMs` are hidden until their rotation starts.
 * - Optional `preserveBossName` keeps a deep-linked SEO counter page boss visible.
 */
export function filterActiveRaidBosses<
  T extends { name?: string; startTime?: string; endTime?: string }
>(bosses: readonly T[], nowMs: number = Date.now(), preserveBossName?: string): T[] {
  if (!Array.isArray(bosses) || bosses.length === 0) return [];
  if (!Number.isFinite(nowMs)) return [...bosses];

  const preserveLower = preserveBossName ? preserveBossName.toLowerCase().trim() : '';

  return bosses.filter((boss) => {
    if (!boss) return false;
    if (preserveLower && boss.name) {
      const lowerName = boss.name.toLowerCase().trim();
      if (lowerName === preserveLower || lowerName.includes(preserveLower)) {
        return true;
      }
    }
    if (boss.startTime) {
      const startMs = Date.parse(boss.startTime);
      if (Number.isFinite(startMs) && startMs > nowMs) return false;
    }
    if (boss.endTime) {
      const endMs = Date.parse(boss.endTime);
      if (Number.isFinite(endMs) && endMs <= nowMs) return false;
    }
    return true;
  });
}

/**
 * Returns the earliest upcoming timestamp (`startTime` or `endTime` > `nowMs`) across a list of raid bosses,
 * so the UI can arm a precision timer to refresh the rotation right when a boss enters or leaves.
 */
export function getNextRaidBoundaryMs(
  bosses: ReadonlyArray<{ startTime?: string; endTime?: string }>,
  nowMs: number = Date.now()
): number | null {
  if (!Array.isArray(bosses) || !Number.isFinite(nowMs)) return null;
  let earliest: number | null = null;
  for (const boss of bosses) {
    for (const ts of [boss?.startTime, boss?.endTime]) {
      if (!ts) continue;
      const ms = Date.parse(ts);
      if (Number.isFinite(ms) && ms > nowMs) {
        if (earliest === null || ms < earliest) earliest = ms;
      }
    }
  }
  return earliest;
}
