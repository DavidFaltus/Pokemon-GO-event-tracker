import axios from 'axios';
import { dataStore } from '../dataStore';
import { RaidTier, RawRaidInput } from '../types';
import { mapRaidTier } from './enrichmentPipelines';

export const POKEBATTLER_RAIDS_URL = 'https://fight.pokebattler.com/raids';
export const POKEMON_GO_API_RAIDS_URL =
  'https://pokemon-go-api.github.io/pokemon-go-api/api/raidboss.json';

const BOT_USER_AGENT = 'PoGoEventsBot/2.0 (+https://pogoevents.app)';
const LIVE_RAIDS_CACHE_KEY = 'live_community_raids_cache';
const DEFAULT_LIVE_RAIDS_TTL_MS = 30 * 60 * 1000; // 30 minutes for timely rotation sync

export interface PokebattlerRaidItem {
  pokemon?: string;
  pokemonId?: string;
  shiny?: boolean;
  verified?: boolean;
  unverified?: boolean;
  upcoming?: boolean;
  legacy?: boolean;
  startDate?: number;
  endDate?: number;
  [key: string]: unknown;
}

export interface PokebattlerTierGroup {
  type?: string;
  tier?: string;
  raids?: PokebattlerRaidItem[];
}

export interface PokebattlerRaidsPayload {
  tiers?: PokebattlerTierGroup[];
}

export interface PokemonGoApiRaidBossItem {
  id?: string;
  form?: string;
  names?: {
    English?: string;
    [lang: string]: string | undefined;
  };
  shiny?: boolean;
  level?: string;
}

export interface PokemonGoApiRaidsPayload {
  currentList?: Record<string, PokemonGoApiRaidBossItem[]>;
}

export type MaxBattleTier = '1' | '2' | '3' | '4' | '5' | '6';

export interface LiveCommunityRaidsResult {
  source: 'pokebattler' | 'pokemon-go-api' | 'cache' | 'none';
  /** Underlying upstream provider even when served from cache */
  provider?: 'pokebattler' | 'pokemon-go-api' | 'none';
  fetchedAt: string;
  raids: RawRaidInput[];
  upcomingRaids?: RawRaidInput[];
  maxBattleTierMap?: Record<string, MaxBattleTier>;
}

interface LiveCommunityRaidsCacheEntry {
  source: 'pokebattler' | 'pokemon-go-api';
  fetchedAt: string;
  fetchedAtMs: number;
  raids: RawRaidInput[];
  upcomingRaids?: RawRaidInput[];
  maxBattleTierMap?: Record<string, MaxBattleTier>;
}

/**
 * Maps active Pokébattler tier keys to canonical RaidTier values.
 * Intentionally excludes LEGACY, FUTURE, MAX, EVENTS, and UNSET buckets.
 */
const POKEBATTLER_TIER_MAP: Record<string, RaidTier> = {
  RAID_LEVEL_6: '6',
  RAID_LEVEL_MEGA_5: '6',
  RAID_LEVEL_5_MEGA_ENHANCED: 'super-mega',
  RAID_LEVEL_4_MEGA_ENHANCED: 'super-mega',
  RAID_LEVEL_5: '5',
  RAID_LEVEL_ULTRA_BEAST: '5',
  RAID_LEVEL_ELITE: '5',
  RAID_LEVEL_5_SHADOW: 'shadow-5',
  RAID_LEVEL_4: '4',
  RAID_LEVEL_MEGA: 'mega',
  RAID_LEVEL_3: '3',
  RAID_LEVEL_3_SHADOW: 'shadow-3',
  RAID_LEVEL_1: '1',
  RAID_LEVEL_1_SHADOW: 'shadow-1'
};

/**
 * Maps `pokemon-go-api.github.io/pokemon-go-api/api/raidboss.json` currentList keys
 * to canonical RaidTier values.
 */
const POKEMON_GO_API_TIER_MAP: Record<string, RaidTier> = {
  lvl6: '6',
  '6': '6',
  primal: 'primal',
  super_mega: 'super-mega',
  lvl5: '5',
  '5': '5',
  shadow_lvl5: 'shadow-5',
  lvl4: '4',
  '4': '4',
  mega: 'mega',
  lvl3: '3',
  '3': '3',
  shadow_lvl3: 'shadow-3',
  lvl1: '1',
  '1': '1',
  shadow_lvl1: 'shadow-1'
};

const SPECIAL_SPECIES_NAMES: Record<string, string> = {
  HO_OH: 'Ho-Oh',
  PORYGON_Z: 'Porygon-Z',
  PORYGON2: 'Porygon2',
  JANGMO_O: 'Jangmo-o',
  HAKAMO_O: 'Hakamo-o',
  KOMMO_O: 'Kommo-o',
  MR_MIME: 'Mr. Mime',
  MR_RIME: 'Mr. Rime',
  MIME_JR: 'Mime Jr.',
  FARFETCHD: "Farfetch'd",
  SIRFETCHD: "Sirfetch'd",
  NIDORAN_FEMALE: 'Nidoran♀',
  NIDORAN_MALE: 'Nidoran♂',
  FLABEBE: 'Flabébé',
  TYPE_NULL: 'Type: Null',
  CHIENPAO: 'Chien-Pao',
  CHIYU: 'Chi-Yu',
  TINGLU: 'Ting-Lu',
  WOCHIEN: 'Wo-Chien',
  WO_CHIEN: 'Wo-Chien',
  CHIEN_PAO: 'Chien-Pao',
  TING_LU: 'Ting-Lu',
  CHI_YU: 'Chi-Yu',
  ROARINGMOON: 'Roaring Moon',
  IRONVALIANT: 'Iron Valiant',
  IRONBOULDER: 'Iron Boulder',
  IRONCROWN: 'Iron Crown',
  IRONLEAVES: 'Iron Leaves',
  WALKINGWAKE: 'Walking Wake',
  GOUGINGFIRE: 'Gouging Fire',
  RAGINGBOLT: 'Raging Bolt'
};

function titleCaseToken(token: string): string {
  if (!token) return '';
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

function formatBaseSpeciesName(upperSnake: string): string {
  const clean = upperSnake.replace(/^_+|_+$/g, '');
  if (!clean) return '';
  if (SPECIAL_SPECIES_NAMES[clean]) {
    return SPECIAL_SPECIES_NAMES[clean];
  }
  return clean
    .split('_')
    .filter(Boolean)
    .map(titleCaseToken)
    .join(' ');
}

/**
 * Converts a Pokébattler Pokémon ID (e.g. `DIGLETT_ALOLA_FORM`, `LAPRAS_SHADOW_FORM`,
 * `SLOWBRO_MEGA`, `CHARIZARD_MEGA_X`, `FRILLISH_FEMALE_FORM`, `NECROZMA_DUSK_MANE_FORM`,
 * `MAROWAK_ALOLA_SHADOW_FORM`) into a clean canonical English display name.
 */
export function formatPokebattlerPokemonId(
  rawId: string,
  tier?: RaidTier
): string {
  if (!rawId || typeof rawId !== 'string') return '';

  let working = rawId.trim().toUpperCase();
  if (!working) return '';

  let isShadow = Boolean(tier && tier.startsWith('shadow-'));
  let megaVariant: '' | 'mega' | 'mega-x' | 'mega-y' | 'mega-z' | 'primal' = '';
  let regionalPrefix = '';
  let formSuffix = '';

  // 1. Shadow suffix
  if (working.endsWith('_SHADOW_FORM')) {
    isShadow = true;
    working = working.slice(0, -'_SHADOW_FORM'.length);
  } else if (working.endsWith('_SHADOW')) {
    isShadow = true;
    working = working.slice(0, -'_SHADOW'.length);
  }

  // 2. Primal / Mega suffixes
  if (working.endsWith('_PRIMAL')) {
    megaVariant = 'primal';
    working = working.slice(0, -'_PRIMAL'.length);
  } else if (working.endsWith('_MEGA_X')) {
    megaVariant = 'mega-x';
    working = working.slice(0, -'_MEGA_X'.length);
  } else if (working.endsWith('_MEGA_Y')) {
    megaVariant = 'mega-y';
    working = working.slice(0, -'_MEGA_Y'.length);
  } else if (working.endsWith('_MEGA_Z')) {
    megaVariant = 'mega-z';
    working = working.slice(0, -'_MEGA_Z'.length);
  } else if (working.endsWith('_MEGA')) {
    megaVariant = 'mega';
    working = working.slice(0, -'_MEGA'.length);
  }

  // 3. Regional forms
  const regionalPatterns: Array<[RegExp, string]> = [
    [/_ALOLA(?:N)?_FORM$/, 'Alolan'],
    [/_ALOLA(?:N)?$/, 'Alolan'],
    [/_GALAR(?:IAN)?_FORM$/, 'Galarian'],
    [/_GALAR(?:IAN)?$/, 'Galarian'],
    [/_HISUI(?:AN)?_FORM$/, 'Hisuian'],
    [/_HISUI(?:AN)?$/, 'Hisuian'],
    [/_PALDEA(?:N)?_FORM$/, 'Paldean'],
    [/_PALDEA(?:N)?$/, 'Paldean']
  ];
  for (const [re, prefix] of regionalPatterns) {
    if (re.test(working)) {
      regionalPrefix = prefix;
      working = working.replace(re, '');
      break;
    }
  }

  // 4. Special named forms & legendaries
  if (working === 'MEWTWO_A_FORM') {
    return isShadow ? 'Shadow Armored Mewtwo' : 'Armored Mewtwo';
  }
  if (working === 'KYUREM_BLACK_FORM') return 'Black Kyurem';
  if (working === 'KYUREM_WHITE_FORM') return 'White Kyurem';
  if (working === 'ZACIAN_CROWNED_SWORD_FORM') return 'Crowned Sword Zacian';
  if (working === 'ZAMAZENTA_CROWNED_SHIELD_FORM') return 'Crowned Shield Zamazenta';
  if (working === 'ZACIAN_HERO_FORM') working = 'ZACIAN';
  if (working === 'ZAMAZENTA_HERO_FORM') working = 'ZAMAZENTA';
  if (working === 'HOOPA_UNBOUND_FORM') return 'Hoopa Unbound';

  const namedFormPatterns: Array<[RegExp, string]> = [
    [/_DUSK_MANE_FORM$/, '(Dusk Mane)'],
    [/_DAWN_WINGS_FORM$/, '(Dawn Wings)'],
    [/_ULTRA_FORM$/, '(Ultra)'],
    [/_ORIGIN_FORM$/, '(Origin Forme)'],
    [/_ALTERED_FORM$/, '(Altered Forme)'],
    [/_THERIAN_FORM$/, '(Therian Forme)'],
    [/_INCARNATE_FORM$/, '(Incarnate Forme)'],
    [/_ATTACK_FORM$/, '(Attack)'],
    [/_DEFENSE_FORM$/, '(Defense)'],
    [/_SPEED_FORM$/, '(Speed)'],
    [/_RAPID_STRIKE_FORM$/, '(Rapid Strike)'],
    [/_SINGLE_STRIKE_FORM$/, '(Single Strike)'],
    [/_ICE_RIDER_FORM$/, '(Ice Rider)'],
    [/_SHADOW_RIDER_FORM$/, '(Shadow Rider)'],
    [/_BURN_FORM$/, '(Burn Drive)'],
    [/_CHILL_FORM$/, '(Chill Drive)'],
    [/_DOUSE_FORM$/, '(Douse Drive)'],
    [/_SHOCK_FORM$/, '(Shock Drive)'],
    [/_AMPED_FORM$/, '(Amped)'],
    [/_LOW_KEY_FORM$/, '(Low Key)'],
    [/_FEMALE_FORM$/, '(Female)'],
    [/_MALE_FORM$/, '(Male)']
  ];
  for (const [re, suffix] of namedFormPatterns) {
    if (re.test(working)) {
      formSuffix = suffix;
      working = working.replace(re, '');
      break;
    }
  }

  // Strip neutral/default form suffixes that add noise
  working = working.replace(
    /_(?:NORMAL|STANDARD|NEUTRAL|ORDINARY|AVERAGE|NATURAL)_FORM$/,
    ''
  );
  // Strip generic trailing `_FORM` if still present
  if (working.endsWith('_FORM')) {
    working = working.slice(0, -'_FORM'.length);
  }

  let baseName = formatBaseSpeciesName(working);
  if (!baseName) return '';

  if (regionalPrefix) {
    baseName = `${regionalPrefix} ${baseName}`;
  }
  if (megaVariant === 'primal') {
    baseName = `Primal ${baseName}`;
  } else if (megaVariant === 'mega') {
    baseName = `Mega ${baseName}`;
  } else if (megaVariant === 'mega-x') {
    baseName = `Mega ${baseName} X`;
  } else if (megaVariant === 'mega-y') {
    baseName = `Mega ${baseName} Y`;
  } else if (megaVariant === 'mega-z') {
    baseName = `Mega ${baseName} Z`;
  }
  if (isShadow && !/^shadow\s+/i.test(baseName)) {
    baseName = `Shadow ${baseName}`;
  }
  if (formSuffix) {
    baseName = `${baseName} ${formSuffix}`;
  }

  return baseName.replace(/\s+/g, ' ').trim();
}

/**
 * Pure parser for `https://fight.pokebattler.com/raids`.
 * Extracts ONLY factual boss data (`name`, `tier`, `canBeShiny`) for currently active raids,
 * ignoring upcoming/legacy/unverified entries and stripping all third-party asset URLs.
 */
export function parsePokebattlerRaidsResponse(
  payload: PokebattlerRaidsPayload | null | undefined,
  options?: { nowMs?: number }
): RawRaidInput[] {
  if (!payload || !Array.isArray(payload.tiers)) return [];
  const nowMs = options?.nowMs ?? Date.now();

  const results: RawRaidInput[] = [];
  const seen = new Set<string>();

  for (const tierGroup of payload.tiers) {
    if (!tierGroup || typeof tierGroup.tier !== 'string') continue;
    const mappedTier = POKEBATTLER_TIER_MAP[tierGroup.tier.trim().toUpperCase()];
    if (!mappedTier) continue;

    for (const raid of tierGroup.raids || []) {
      if (!raid || typeof raid !== 'object') continue;
      if (raid.legacy === true || raid.unverified === true) continue;

      const startMs = typeof raid.startDate === 'number' ? raid.startDate : null;
      const endMs = typeof raid.endDate === 'number' ? raid.endDate : null;

      // Skip upcoming raids whose startDate is still in the future (or unknown)
      if (raid.upcoming === true && (startMs === null || startMs > nowMs)) {
        continue;
      }
      if (startMs !== null && startMs > nowMs) continue;
      if (endMs !== null && endMs < nowMs) continue;

      const rawId = String(raid.pokemon || raid.pokemonId || '').trim();
      if (!rawId) continue;

      const name = formatPokebattlerPokemonId(rawId, mappedTier);
      if (!name) continue;

      const resolvedTier = mapRaidTier(mappedTier, name);
      const dedupeKey = `${name.toLowerCase()}|${resolvedTier}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        name,
        tier: resolvedTier,
        canBeShiny: Boolean(raid.shiny),
        ...(startMs !== null ? { startTime: new Date(startMs).toISOString() } : {}),
        ...(endMs !== null ? { endTime: new Date(endMs).toISOString() } : {}),
        rotationSource: 'live-json'
      });
    }
  }

  return results;
}

/**
 * Extracts upcoming (future-scheduled) raid bosses from Pokébattler JSON that carry
 * an explicit `startDate > nowMs`, so transition timers can auto-activate them on time.
 */
export function parsePokebattlerUpcomingRaidsResponse(
  payload: PokebattlerRaidsPayload | null | undefined,
  options?: { nowMs?: number }
): RawRaidInput[] {
  if (!payload || !Array.isArray(payload.tiers)) return [];
  const nowMs = options?.nowMs ?? Date.now();

  const results: RawRaidInput[] = [];
  const seen = new Set<string>();

  for (const tierGroup of payload.tiers) {
    if (!tierGroup || typeof tierGroup.tier !== 'string') continue;
    const mappedTier = POKEBATTLER_TIER_MAP[tierGroup.tier.trim().toUpperCase()];
    if (!mappedTier) continue;

    for (const raid of tierGroup.raids || []) {
      if (!raid || typeof raid !== 'object') continue;
      if (raid.legacy === true || raid.unverified === true) continue;

      const startMs = typeof raid.startDate === 'number' ? raid.startDate : null;
      const endMs = typeof raid.endDate === 'number' ? raid.endDate : null;
      if (startMs === null || startMs <= nowMs) continue;
      if (endMs !== null && endMs <= nowMs) continue;

      const rawId = String(raid.pokemon || raid.pokemonId || '').trim();
      if (!rawId) continue;

      const name = formatPokebattlerPokemonId(rawId, mappedTier);
      if (!name) continue;

      const resolvedTier = mapRaidTier(mappedTier, name);
      const dedupeKey = `${name.toLowerCase()}|${resolvedTier}|${startMs}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        name,
        tier: resolvedTier,
        canBeShiny: Boolean(raid.shiny),
        startTime: new Date(startMs).toISOString(),
        ...(endMs !== null ? { endTime: new Date(endMs).toISOString() } : {}),
        rotationSource: 'live-json'
      });
    }
  }

  return results;
}

const POKEBATTLER_MAX_TIER_MAP: Record<string, { tier: MaxBattleTier; isLegacy: boolean }> = {
  RAID_LEVEL_6_MAX: { tier: '6', isLegacy: false },
  RAID_LEVEL_6_MAX_LEGACY: { tier: '6', isLegacy: true },
  RAID_LEVEL_5_MAX: { tier: '5', isLegacy: false },
  RAID_LEVEL_5_MAX_LEGACY: { tier: '5', isLegacy: true },
  RAID_LEVEL_4_MAX: { tier: '4', isLegacy: false },
  RAID_LEVEL_4_MAX_LEGACY: { tier: '4', isLegacy: true },
  RAID_LEVEL_3_MAX: { tier: '3', isLegacy: false },
  RAID_LEVEL_3_MAX_LEGACY: { tier: '3', isLegacy: true },
  RAID_LEVEL_2_MAX: { tier: '2', isLegacy: false },
  RAID_LEVEL_2_MAX_LEGACY: { tier: '2', isLegacy: true },
  RAID_LEVEL_1_MAX: { tier: '1', isLegacy: false },
  RAID_LEVEL_1_MAX_LEGACY: { tier: '1', isLegacy: true }
};

/**
 * Pure parser for Pokébattler's `RAID_LEVEL_{1..6}_MAX` (active + legacy) buckets.
 * Produces a lowercase species/form -> MaxBattleTier map where currently active tiers
 * take precedence over legacy entries, while Gigantamax entries stay scoped to `gigantamax <species>`.
 */
export function parsePokebattlerMaxBattleTiers(
  payload: PokebattlerRaidsPayload | null | undefined
): Record<string, MaxBattleTier> {
  if (!payload || !Array.isArray(payload.tiers)) return {};

  const legacyMap: Record<string, MaxBattleTier> = {};
  const activeMap: Record<string, MaxBattleTier> = {};

  for (const tierGroup of payload.tiers) {
    if (!tierGroup || typeof tierGroup.tier !== 'string') continue;
    const mapping = POKEBATTLER_MAX_TIER_MAP[tierGroup.tier.trim().toUpperCase()];
    if (!mapping) continue;

    for (const raid of tierGroup.raids || []) {
      if (!raid || typeof raid !== 'object') continue;
      const rawId = String(raid.pokemon || raid.pokemonId || '').trim().toUpperCase();
      if (!rawId) continue;

      const isGmax = rawId.includes('_GIGANTAMAX') || rawId.includes('ETERNAMAX');
      const cleanedId = rawId
        .replace(/_GIGANTAMAX$/, '')
        .replace(/_ETERNAMAX_FORM$/, '');
      const formatted = formatPokebattlerPokemonId(cleanedId);
      if (!formatted) continue;

      const target = mapping.isLegacy ? legacyMap : activeMap;
      if (isGmax) {
        const gmaxKey = `gigantamax ${formatted.toLowerCase()}`;
        target[gmaxKey] = '6';
        if (rawId.includes('ETERNAMAX')) {
          target['eternamax eternatus'] = '6';
          target['eternatus'] = '6';
        }
      } else {
        const baseKey = formatted.toLowerCase();
        target[baseKey] = mapping.tier;
        // Also store base species without parenthetical form (e.g. 'toxtricity (amped)' -> 'toxtricity')
        const stripped = baseKey.replace(/\s*\([^)]*\)\s*/g, '').trim();
        if (stripped && !target[stripped]) {
          target[stripped] = mapping.tier;
        }
      }
    }
  }

  return { ...legacyMap, ...activeMap };
}

/**
 * Pure parser for fallback source `https://pokemon-go-api.github.io/pokemon-go-api/api/raidboss.json`.
 * Strips all upstream `assets` URLs and outputs only factual `{ name, tier, canBeShiny }` entries.
 */
export function parsePokemonGoApiRaidsResponse(
  payload: PokemonGoApiRaidsPayload | null | undefined
): RawRaidInput[] {
  if (!payload || !payload.currentList || typeof payload.currentList !== 'object') {
    return [];
  }

  const results: RawRaidInput[] = [];
  const seen = new Set<string>();

  for (const [tierKey, items] of Object.entries(payload.currentList)) {
    const mappedTier = POKEMON_GO_API_TIER_MAP[tierKey.trim().toLowerCase()];
    if (!mappedTier || !Array.isArray(items)) continue;

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      let name = String(item.names?.English || '').trim();
      if (!name && item.id) {
        name = formatPokebattlerPokemonId(item.form || item.id, mappedTier);
      }
      if (!name) continue;

      if (mappedTier.startsWith('shadow-') && !/^shadow\s+/i.test(name)) {
        name = `Shadow ${name}`;
      }

      const resolvedTier = mapRaidTier(mappedTier, name);
      const dedupeKey = `${name.toLowerCase()}|${resolvedTier}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        name,
        tier: resolvedTier,
        canBeShiny: item.shiny ?? true
      });
    }
  }

  return results;
}

function getCacheStoreKey(): string {
  const prefix = process.env.ROTATION_STORE_PREFIX || '';
  return `${prefix}${LIVE_RAIDS_CACHE_KEY}`;
}

/**
 * Politely fetches live active raid bosses (all tiers including 1★, 3★, Shadow 1★, Shadow 3★,
 * Shadow 5★, 5★, Mega/4★, 6★) from Pokébattler JSON with automatic fallback to
 * `pokemon-go-api.github.io` and persisted TTL caching in `dataStore`.
 */
export async function fetchLiveCommunityRaids(options?: {
  force?: boolean;
  ttlMs?: number;
  nowMs?: number;
  allowInTest?: boolean;
  httpGet?: (url: string) => Promise<any>;
}): Promise<LiveCommunityRaidsResult> {
  const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');
  if (isTestEnv && !options?.allowInTest && !options?.httpGet) {
    return { source: 'none', provider: 'none', fetchedAt: new Date().toISOString(), raids: [], upcomingRaids: [] };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? DEFAULT_LIVE_RAIDS_TTL_MS;
  const cacheKey = getCacheStoreKey();

  const cached = await dataStore
    .get<LiveCommunityRaidsCacheEntry | null>(cacheKey, { defaultValue: null })
    .catch(() => null);

  // Check if any cached active boss expired or any upcoming boss has now started
  const cacheCrossedBoundary = Boolean(
    cached &&
      ((Array.isArray(cached.raids) &&
        cached.raids.some(r => r.endTime && !Number.isNaN(Date.parse(r.endTime)) && Date.parse(r.endTime) <= nowMs)) ||
        (Array.isArray(cached.upcomingRaids) &&
          cached.upcomingRaids.some(
            r => r.startTime && !Number.isNaN(Date.parse(r.startTime)) && Date.parse(r.startTime) <= nowMs
          )))
  );

  if (
    !options?.force &&
    !cacheCrossedBoundary &&
    cached &&
    Array.isArray(cached.raids) &&
    cached.raids.length > 0 &&
    typeof cached.fetchedAtMs === 'number' &&
    nowMs - cached.fetchedAtMs < ttlMs
  ) {
    return {
      source: 'cache',
      provider: cached.source,
      fetchedAt: cached.fetchedAt,
      raids: cached.raids,
      upcomingRaids: cached.upcomingRaids || [],
      maxBattleTierMap: cached.maxBattleTierMap
    };
  }

  const httpGet =
    options?.httpGet ||
    (async <T = any>(url: string): Promise<T> => {
      const res = await axios.get<T>(url, {
        timeout: 10000,
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept: 'application/json'
        }
      });
      return res.data;
    });

  // 1. Primary source: Pokébattler Public Raids JSON
  try {
    const pbPayload = (await httpGet(POKEBATTLER_RAIDS_URL)) as PokebattlerRaidsPayload;
    const parsed = parsePokebattlerRaidsResponse(pbPayload, { nowMs });
    const upcomingRaids = parsePokebattlerUpcomingRaidsResponse(pbPayload, { nowMs });
    const maxBattleTierMap = parsePokebattlerMaxBattleTiers(pbPayload);
    if (parsed.length > 0) {
      const entry: LiveCommunityRaidsCacheEntry = {
        source: 'pokebattler',
        fetchedAt: new Date(nowMs).toISOString(),
        fetchedAtMs: nowMs,
        raids: parsed,
        upcomingRaids,
        maxBattleTierMap
      };
      await dataStore.set(cacheKey, entry).catch(() => {});
      return {
        source: 'pokebattler',
        provider: 'pokebattler',
        fetchedAt: entry.fetchedAt,
        raids: parsed,
        upcomingRaids,
        maxBattleTierMap
      };
    }
  } catch (err: any) {
    console.warn(`[liveRaidsIngest] Pokébattler fetch failed: ${err?.message || err}`);
  }

  // 2. Secondary fallback: Open-source static pokemon-go-api JSON
  try {
    const pgaPayload = (await httpGet(POKEMON_GO_API_RAIDS_URL)) as PokemonGoApiRaidsPayload;
    const parsed = parsePokemonGoApiRaidsResponse(pgaPayload);
    if (parsed.length > 0) {
      const entry: LiveCommunityRaidsCacheEntry = {
        source: 'pokemon-go-api',
        fetchedAt: new Date(nowMs).toISOString(),
        fetchedAtMs: nowMs,
        raids: parsed,
        upcomingRaids: []
      };
      await dataStore.set(cacheKey, entry).catch(() => {});
      return {
        source: 'pokemon-go-api',
        provider: 'pokemon-go-api',
        fetchedAt: entry.fetchedAt,
        raids: parsed,
        upcomingRaids: []
      };
    }
  } catch (err: any) {
    console.warn(`[liveRaidsIngest] pokemon-go-api fallback failed: ${err?.message || err}`);
  }

  // 3. Stale cache fallback if both live endpoints are temporarily unreachable (prune expired entries!)
  if (cached && Array.isArray(cached.raids) && cached.raids.length > 0) {
    const stillValid = cached.raids.filter(
      r => !r.endTime || Number.isNaN(Date.parse(r.endTime)) || Date.parse(r.endTime) > nowMs
    );
    return {
      source: 'cache',
      provider: cached.source,
      fetchedAt: cached.fetchedAt,
      raids: stillValid.length > 0 ? stillValid : cached.raids,
      upcomingRaids: cached.upcomingRaids || []
    };
  }

  return { source: 'none', provider: 'none', fetchedAt: new Date(nowMs).toISOString(), raids: [], upcomingRaids: [] };
}

/**
 * Returns the live species -> MaxBattleTier map from Pokébattler (reusing the cached
 * `/raids` payload without issuing duplicate network requests when already fresh).
 */
export async function getLiveMaxBattleTierMap(options?: {
  force?: boolean;
  allowInTest?: boolean;
  httpGet?: (url: string) => Promise<any>;
}): Promise<Record<string, MaxBattleTier>> {
  const res = await fetchLiveCommunityRaids(options).catch(() => null);
  return res?.maxBattleTierMap || {};
}
