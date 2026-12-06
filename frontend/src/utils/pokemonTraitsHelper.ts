import { POKEDEX_CATALOG, POKEDEX_MAP, type PokedexCatalogEntry } from '../data/pokedexCatalog';
import { pokemonRankings, type PokemonRankData } from '../data/pokemonRankings';
import metaIndexData from '../data/pokedexMetaIndex.json';
import {
  getExtraStardustInfo,
  getRegionalTraitInfo,
  HIGH_CANDY_EVOLUTION_COST,
} from '../data/pokemonSpecialTraits';
import { getBaseSpeciesDexId, stripPokemonCostumeModifiers } from './imageResolver';
import { getPokemonName } from './pokemonTranslator';
import { getRaidTierRank, normalizeRaidTier } from './raidTierUtils';
import type { Language } from '../data/translations';

const META_INDEX = metaIndexData as Record<string, any>;

export type PokemonTraitTier = 'high-meta' | 'unique' | 'none';

export type PokemonUniqueBadgeType =
  | 'extra-stardust'
  | 'candy-farm'
  | 'debut'
  | 'exclusive-move'
  | 'costume'
  | 'regional'
  | 'shiny-boost'
  | 'special-form';

export interface PokemonUniqueBadge {
  type: PokemonUniqueBadgeType;
  label: Record<Language, string>;
  detail?: string;
  stardustAmount?: number;
  targetEvolution?: {
    dexId: number;
    slug: string;
    name: string;
    localizedName: Record<Language, string>;
    reason: string;
    candies: number;
  };
}

export interface ClassifyPokemonTraitsInput {
  name: string;
  dexId?: number;
  bossTier?: string;
  role?: string;
  isDebut?: boolean;
  exclusiveMove?: string;
  canBeShiny?: boolean;
  isShinyBoosted?: boolean;
}

export interface PokemonTraitClassification {
  tier: PokemonTraitTier;
  dexId: number | null;
  slug: string | null;
  matchedVariantName: string;
  isHighTierBoss: boolean;
  isLowTierBoss: boolean;
  isCostume: boolean;
  isArmored: boolean;
  isClone: boolean;
  isShadow: boolean;
  isMega: boolean;
  isPrimal: boolean;
  isDynamax: boolean;
  isGigantamax: boolean;
  pve: {
    score: number;
    dps: number;
    attackType: string;
    typeRank: number | null;
    fastMove: string;
    chargedMove: string;
    isHighMeta: boolean;
  } | null;
  pvp: {
    greatRank: number | null;
    ultraRank: number | null;
    masterRank: number | null;
    bestLeague: 'great' | 'ultra' | 'master' | null;
    bestRank: number | null;
    isHighMeta: boolean;
  };
  maxBattle: {
    isGigantamax: boolean;
    attackerType: string | null;
    attackerRank: number | null;
    maxMove: string | null;
    tankRank: number | null;
    isHealer: boolean;
    isHighMeta: boolean;
  } | null;
  cp: {
    lv15: number;
    lv20: number;
    lv25: number;
    lv50: number;
  } | null;
  badges: PokemonUniqueBadge[];
  highMetaReasons: Record<Language, string[]>;
}

// ── Precomputed variant-accurate type rank index from pokemonRankings.json ────

interface VariantTypeRankInfo {
  attackType: string;
  typeRank: number;
  pveScore: number;
  dps: number;
}

let rankingsByDexCache: Map<number, PokemonRankData[]> | null = null;
let bestTypeRankByVariantNameCache: Map<string, VariantTypeRankInfo> | null = null;
let sortedCatalogCache: PokedexCatalogEntry[] | null = null;

function getRankingsByDex(): Map<number, PokemonRankData[]> {
  if (rankingsByDexCache) return rankingsByDexCache;
  const map = new Map<number, PokemonRankData[]>();
  for (const row of pokemonRankings) {
    const arr = map.get(row.pokedexId);
    if (arr) {
      arr.push(row);
    } else {
      map.set(row.pokedexId, [row]);
    }
  }
  rankingsByDexCache = map;
  return map;
}

function getBestTypeRankByVariantName(): Map<string, VariantTypeRankInfo> {
  if (bestTypeRankByVariantNameCache) return bestTypeRankByVariantNameCache;
  const byType = new Map<string, PokemonRankData[]>();
  for (const row of pokemonRankings) {
    const atkType = row.attackType;
    if (!atkType) continue;
    const arr = byType.get(atkType);
    if (arr) {
      arr.push(row);
    } else {
      byType.set(atkType, [row]);
    }
  }

  const bestMap = new Map<string, VariantTypeRankInfo>();
  for (const [atkType, rows] of byType.entries()) {
    rows.sort((a, b) => (b.pveScore - a.pveScore) || (b.dps - a.dps));
    rows.forEach((row, idx) => {
      const rank = idx + 1;
      const key = row.name.toLowerCase();
      const existing = bestMap.get(key);
      if (!existing || rank < existing.typeRank || (rank === existing.typeRank && row.pveScore > existing.pveScore)) {
        bestMap.set(key, {
          attackType: atkType,
          typeRank: rank,
          pveScore: row.pveScore,
          dps: row.dps,
        });
      }
    });
  }

  bestTypeRankByVariantNameCache = bestMap;
  return bestMap;
}

function getSortedCatalog(): PokedexCatalogEntry[] {
  if (!sortedCatalogCache) {
    sortedCatalogCache = [...POKEDEX_CATALOG].sort((a, b) => b.names.en.length - a.names.en.length);
  }
  return sortedCatalogCache;
}

export function resolveCatalogEntry(rawName: string, dexId?: number): PokedexCatalogEntry | null {
  if (dexId && POKEDEX_MAP[dexId]) return POKEDEX_MAP[dexId];
  if (!rawName || /^unannounced$/i.test(rawName.trim())) return null;

  const baseId = getBaseSpeciesDexId(rawName);
  if (baseId && POKEDEX_MAP[baseId]) return POKEDEX_MAP[baseId];

  const stripped = stripPokemonCostumeModifiers(rawName).toLowerCase();
  for (const entry of getSortedCatalog()) {
    const enLower = entry.names.en.toLowerCase();
    if (enLower.length < 3) continue;
    const escaped = enLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(stripped)) {
      return entry;
    }
  }
  return null;
}

// ── Boss Tier Classification (Strict 4★+ Gate reusing raidTierUtils) ──────────

export function isHighTierBossTier(tier?: string, rawName?: string): boolean {
  const t = (tier || '').toLowerCase().trim();
  const n = (rawName || '').toLowerCase().trim();

  // Gigantamax / 5★-6★ Max Battles are always high-tier
  if (
    t.includes('gigantamax') ||
    t.includes('gmax') ||
    t.includes('g-max') ||
    /\b(gigantamax|g-?max)\b/i.test(n)
  ) {
    return true;
  }

  if (!t) {
    return false;
  }

  // Max Battle explicit tiers: max-5 / max-6 are high-tier; generic 'max'/'dynamax'/max-1..3 are low-tier
  if (t.includes('max') || t === 'dynamax') {
    return /max[- ]?[456]\b|\b[456]\s*[★*]?\s*max/i.test(t);
  }

  // Delegate standard Raid tiers (6★/Super Mega/Primal/5★/Shadow 5★/4★/Mega vs 3★/1★) to raidTierUtils
  return getRaidTierRank(t, rawName || '') >= 50;
}

export function isLowTierBossTier(tier?: string, rawName?: string): boolean {
  if (!tier) return false;
  if (isHighTierBossTier(tier, rawName)) return false;
  const t = tier.toLowerCase().trim();
  if (t === 'max' || t === 'dynamax' || /^max[- ]?[123]$/i.test(t)) {
    return true;
  }
  return getRaidTierRank(t, rawName || '') > 0 && getRaidTierRank(t, rawName || '') < 50;
}

export function formatBossTierLabel(tier?: string, rawName?: string, lang: Language = 'en'): string {
  const t = (tier || '').toLowerCase().trim();
  const n = (rawName || '').toLowerCase();

  if (t.includes('gigantamax') || t.includes('gmax') || t.includes('g-max') || /\b(gigantamax|g-?max)\b/i.test(n)) {
    return lang === 'ja' ? 'キョダイマックス' : 'Gigantamax';
  }
  if (t === 'max-5' || t === 'max 5') return '5★ Max';
  if (t === 'max' || t === 'dynamax' || /\bdynamax\b/i.test(n)) return 'Dynamax';

  const normalized = normalizeRaidTier(t, rawName || '');
  switch (normalized) {
    case 'super-mega':
      return 'Super Mega';
    case 'primal':
      return lang === 'cs' ? 'Primal Raid' : 'Primal';
    case '6':
      return '6★';
    case '5':
      return '5★';
    case 'shadow-5':
      return 'Shadow 5★';
    case '4':
      return '4★';
    case 'mega':
      return lang === 'ja' ? 'メガレイド' : 'Mega';
    case '3':
      return '3★';
    case 'shadow-3':
      return 'Shadow 3★';
    case '1':
      return '1★';
    case 'shadow-1':
      return 'Shadow 1★';
    default:
      return tier ? tier.toUpperCase() : 'Raid';
  }
}

// ── Variant-Accurate pokemonRankings.json Lookup ─────────────────────────────

interface ParsedVariantModifiers {
  isShadow: boolean;
  isMega: boolean;
  megaSuffix: 'X' | 'Y' | null;
  isPrimal: boolean;
  isArmored: boolean;
  isClone: boolean;
  isOrigin: boolean;
  isTherian: boolean;
  isIncarnate: boolean;
  isAlolan: boolean;
  isGalarian: boolean;
  isHisuian: boolean;
  isPaldean: boolean;
  isDynamax: boolean;
  isGigantamax: boolean;
  isCostume: boolean;
  specialFormTokens: string[];
}

const COSTUME_REGEX =
  /\b(wearing|costume|hat|cap|ribbon|attire|scarf|bow|holiday|party|detective|sunglasses|libre|safari|flower\s+crown|shirt|kurta|batik|balloon|visor|tiara|crown|outfit|clone|armored)\b/i;

const SPECIAL_FORM_PATTERNS: [RegExp, string][] = [
  [/\bcrowned\s+sword\b/i, 'CROWNED_SWORD'],
  [/\bcrowned\s+shield\b/i, 'CROWNED_SHIELD'],
  [/\bdusk\s+mane\b/i, 'DUSK_MANE'],
  [/\bdawn\s+wings\b/i, 'DAWN_WINGS'],
  [/\bblack\s+kyurem\b|\bkyurem\s*\(?black\)?\b/i, 'BLACK'],
  [/\bwhite\s+kyurem\b|\bkyurem\s*\(?white\)?\b/i, 'WHITE'],
  [/\bice\s+rider\b/i, 'ICE_RIDER'],
  [/\bshadow\s+rider\b/i, 'SHADOW_RIDER'],
  [/\baltered\b/i, 'ALTERED'],
  [/\bsky\b/i, 'SKY'],
  [/\bunbound\b/i, 'UNBOUND'],
  [/\battack\s+forme\b|\(attack\)/i, 'ATTACK'],
  [/\bdefense\s+forme\b|\(defense\)/i, 'DEFENSE'],
  [/\bspeed\s+forme\b|\(speed\)/i, 'SPEED'],
  [/\bpirouette\b/i, 'PIROUETTE'],
  [/\bcomplete\b/i, 'COMPLETE'],
  [/\bblade\b/i, 'BLADE'],
  [/\bwash\b/i, 'WASH'],
  [/\bheat\b/i, 'HEAT'],
  [/\bfrost\b/i, 'FROST'],
  [/\bfan\b/i, 'FAN'],
  [/\bmow\b/i, 'MOW'],
];

export function parseVariantModifiers(rawName: string): ParsedVariantModifiers {
  const s = (rawName || '').trim();
  const isShadow = /\bshadow\b/i.test(s) && !/\bshadow\s+rider\b/i.test(s);
  const isMega = /\bmega\b/i.test(s);
  const megaSuffix: 'X' | 'Y' | null = isMega
    ? /\b(x)\b/i.test(s)
      ? 'X'
      : /\b(y)\b/i.test(s)
        ? 'Y'
        : null
    : null;
  const isPrimal = /\bprimal\b/i.test(s);
  const isArmored = /\barmored\b/i.test(s);
  const isClone = /\bclone\b/i.test(s);
  const isOrigin = /\borigin\b/i.test(s);
  const isTherian = /\btherian\b/i.test(s);
  const isIncarnate = /\bincarnate\b/i.test(s);
  const isAlolan = /\balolan?\b/i.test(s);
  const isGalarian = /\bgalarian?\b/i.test(s);
  const isHisuian = /\bhisuian?\b/i.test(s);
  const isPaldean = /\bpaldean?\b/i.test(s);
  const isGigantamax = /\b(gigantamax|g-?max)\b/i.test(s);
  const isDynamax = /\b(dynamax|d-?max)\b/i.test(s) && !isGigantamax;
  const isCostume = isArmored || isClone || COSTUME_REGEX.test(s);

  const specialFormTokens: string[] = [];
  for (const [re, token] of SPECIAL_FORM_PATTERNS) {
    if (re.test(s)) specialFormTokens.push(token);
  }

  return {
    isShadow,
    isMega,
    megaSuffix,
    isPrimal,
    isArmored,
    isClone,
    isOrigin,
    isTherian,
    isIncarnate,
    isAlolan,
    isGalarian,
    isHisuian,
    isPaldean,
    isDynamax,
    isGigantamax,
    isCostume,
    specialFormTokens,
  };
}

/**
 * Finds the exact variant row in pokemonRankings.json without stripping Mega, Shadow,
 * Primal, Armored, Therian, Origin, or Regional forms.
 */
export function findVariantRankingRow(rawName: string, dexId?: number): PokemonRankData | null {
  const entry = resolveCatalogEntry(rawName, dexId);
  const resolvedDexId = dexId || entry?.dexId;
  if (!resolvedDexId) return null;

  const allDexRows = getRankingsByDex().get(resolvedDexId);
  if (!allDexRows || allDexRows.length === 0) return null;

  const mods = parseVariantModifiers(rawName);
  const overallRows = allDexRows.filter((r) => r.isOverallBest);
  const pool = overallRows.length > 0 ? overallRows : allDexRows;

  // Step 1: Strictly match Shadow / Mega / Primal flags
  let candidates = pool.filter(
    (r) =>
      Boolean(r.isShadow) === mods.isShadow &&
      Boolean(r.isMega) === mods.isMega &&
      Boolean(r.isPrimal) === mods.isPrimal
  );

  // If no exact Shadow/Mega/Primal row exists (e.g. a newly debuted Mega not yet in rankings), fallback carefully
  if (candidates.length === 0) {
    candidates = pool.filter(
      (r) => Boolean(r.isMega) === mods.isMega && Boolean(r.isPrimal) === mods.isPrimal
    );
  }
  if (candidates.length === 0) {
    candidates = pool.filter((r) => !r.isShadow && !r.isMega && !r.isPrimal);
  }
  if (candidates.length === 0) {
    candidates = pool;
  }

  // Step 2: Mega X / Y suffix
  if (mods.isMega && mods.megaSuffix) {
    const suffixRe = new RegExp(`(_MEGA_${mods.megaSuffix}\\b|\\b${mods.megaSuffix}$)`, 'i');
    const xyMatch = candidates.filter(
      (r) => suffixRe.test(r.variantId || '') || suffixRe.test(r.name)
    );
    if (xyMatch.length > 0) candidates = xyMatch;
  }

  // Step 3: Armored form (CRITICAL: never mix Armored Mewtwo with regular Mewtwo!)
  if (mods.isArmored) {
    const armoredMatch = candidates.filter(
      (r) => /armored/i.test(r.variantId || '') || /armored/i.test(r.name)
    );
    if (armoredMatch.length > 0) candidates = armoredMatch;
  } else {
    const nonArmored = candidates.filter(
      (r) => !/armored/i.test(r.variantId || '') && !/armored/i.test(r.name)
    );
    if (nonArmored.length > 0) candidates = nonArmored;
  }

  // Step 4: Origin / Therian / Incarnate forms
  if (mods.isOrigin) {
    const originMatch = candidates.filter(
      (r) => /origin/i.test(r.variantId || '') || /origin/i.test(r.name)
    );
    if (originMatch.length > 0) candidates = originMatch;
  } else {
    const nonOrigin = candidates.filter(
      (r) => !/origin/i.test(r.variantId || '') && !/origin/i.test(r.name)
    );
    if (nonOrigin.length > 0) candidates = nonOrigin;
  }

  if (mods.isTherian) {
    const therianMatch = candidates.filter(
      (r) => /therian/i.test(r.variantId || '') || /therian/i.test(r.name)
    );
    if (therianMatch.length > 0) candidates = therianMatch;
  } else if (mods.isIncarnate) {
    const incarnateMatch = candidates.filter(
      (r) => /incarnate/i.test(r.variantId || '') || !/therian/i.test(r.name)
    );
    if (incarnateMatch.length > 0) candidates = incarnateMatch;
  } else {
    const nonTherian = candidates.filter(
      (r) => !/therian/i.test(r.variantId || '') && !/therian/i.test(r.name)
    );
    if (nonTherian.length > 0) candidates = nonTherian;
  }

  // Step 5: Regional variants (Alolan, Galarian, Hisuian, Paldean)
  const regionFilter: [boolean, RegExp][] = [
    [mods.isAlolan, /alola/i],
    [mods.isGalarian, /galar/i],
    [mods.isHisuian, /hisui/i],
    [mods.isPaldean, /paldea/i],
  ];
  const hasAnyRegional = mods.isAlolan || mods.isGalarian || mods.isHisuian || mods.isPaldean;
  if (hasAnyRegional) {
    for (const [flag, re] of regionFilter) {
      if (flag) {
        const regMatch = candidates.filter(
          (r) => re.test(r.variantId || '') || re.test(r.name)
        );
        if (regMatch.length > 0) candidates = regMatch;
      }
    }
  } else {
    const nonRegional = candidates.filter(
      (r) => !/(alola|galar|hisui|paldea)/i.test(r.variantId || '') && !/(alolan|galarian|hisuian|paldean)/i.test(r.name)
    );
    if (nonRegional.length > 0) candidates = nonRegional;
  }

  // Step 6: Special battle/fusion forms (Crowned, Dusk Mane, Dawn Wings, Black/White Kyurem, etc.)
  if (mods.specialFormTokens.length > 0) {
    for (const token of mods.specialFormTokens) {
      const tokenRe = new RegExp(token.replace(/_/g, '[_\\s-]?'), 'i');
      const formMatch = candidates.filter(
        (r) => tokenRe.test(r.variantId || '') || tokenRe.test(r.name)
      );
      if (formMatch.length > 0) candidates = formMatch;
    }
  } else if (!mods.isMega && !mods.isPrimal && !mods.isArmored && !mods.isOrigin && !mods.isTherian && !hasAnyRegional) {
    // Prefer exact base row without extra battle form variantId
    const pureBase = candidates.find(
      (r) => !r.variantId || r.variantId.endsWith('_SHADOW') || r.variantId.endsWith('_INCARNATE') || r.variantId.endsWith('_INCARNATE_SHADOW')
    );
    if (pureBase) return pureBase;
  }

  candidates.sort((a, b) => (b.pveScore - a.pveScore) || (b.dps - a.dps));
  return candidates[0] || null;
}

// ── Candy-Farm Evolution Evaluation ──────────────────────────────────────────

interface CandyFarmTarget {
  dexId: number;
  slug: string;
  name: string;
  localizedName: Record<Language, string>;
  reason: string;
  candies: number;
  priority: number;
}

function findBestCandyFarmEvolution(entry: PokedexCatalogEntry): CandyFarmTarget | null {
  if (!entry.evolutions || entry.evolutions.length === 0) return null;

  // Walk forward evolution graph (BFS) to collect descendant evolutions + candy cost
  const visited = new Set<number>([entry.dexId]);
  const queue: { node: PokedexCatalogEntry; maxStepCandy: number }[] = [
    { node: entry, maxStepCandy: 0 },
  ];
  const descendants: { target: PokedexCatalogEntry; maxStepCandy: number }[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const evo of current.node.evolutions || []) {
      if (visited.has(evo.targetDexId)) continue;
      const targetEntry = POKEDEX_MAP[evo.targetDexId];
      if (!targetEntry) continue;
      visited.add(evo.targetDexId);
      const stepCandy = HIGH_CANDY_EVOLUTION_COST[current.node.dexId] || evo.candies || 25;
      const nextMaxCandy = Math.max(current.maxStepCandy, stepCandy);
      descendants.push({ target: targetEntry, maxStepCandy: nextMaxCandy });
      queue.push({ node: targetEntry, maxStepCandy: nextMaxCandy });
    }
  }

  // Fallback: check evolutionChainIds for higher-stage forms if graph was incomplete
  if (descendants.length === 0 && Array.isArray(entry.evolutionChainIds)) {
    for (const id of entry.evolutionChainIds) {
      if (id === entry.dexId || visited.has(id)) continue;
      const targetEntry = POKEDEX_MAP[id];
      if (targetEntry && targetEntry.stats.attack > entry.stats.attack) {
        const stepCandy = HIGH_CANDY_EVOLUTION_COST[entry.dexId] || 25;
        descendants.push({ target: targetEntry, maxStepCandy: stepCandy });
      }
    }
  }

  let bestTarget: CandyFarmTarget | null = null;

  for (const { target, maxStepCandy } of descendants) {
    const evoMeta = META_INDEX[target.slug];
    const pveScore: number = evoMeta?.pve?.score ?? 0;
    const pveTypeRank: number | null = evoMeta?.pve?.typeRank?.rank ?? null;
    const glRank: number | null = evoMeta?.pvp?.great?.rank ?? null;
    const ulRank: number | null = evoMeta?.pvp?.ultra?.rank ?? null;
    const mlRank: number | null = evoMeta?.pvp?.master?.rank ?? null;
    const maxAtkRank: number | null = evoMeta?.maxBattle?.attackerRank?.rank ?? null;
    const maxTankRank: number | null = evoMeta?.maxBattle?.tankRank?.rank ?? null;

    const hitsPve = pveScore >= 80 || (pveTypeRank !== null && pveTypeRank <= 15);
    const hitsPvp =
      (glRank !== null && glRank <= 50) ||
      (ulRank !== null && ulRank <= 50) ||
      (mlRank !== null && mlRank <= 50);
    const hitsMax =
      (maxAtkRank !== null && maxAtkRank <= 10) ||
      (maxTankRank !== null && maxTankRank <= 10);
    const is400Candy = maxStepCandy >= 400;

    if (!hitsPve && !hitsPvp && !hitsMax && !is400Candy) {
      continue;
    }

    const reasonParts: string[] = [];
    let priority = 0;

    if (pveTypeRank !== null && pveTypeRank <= 15) {
      reasonParts.push(`PvE #${pveTypeRank}`);
      priority += 100 - pveTypeRank;
    } else if (pveScore >= 80) {
      reasonParts.push(`PvE ${pveScore}`);
      priority += pveScore;
    }

    const pvpCandidates: [string, number][] = [];
    if (ulRank !== null && ulRank <= 50) pvpCandidates.push(['UL', ulRank]);
    if (glRank !== null && glRank <= 50) pvpCandidates.push(['GL', glRank]);
    if (mlRank !== null && mlRank <= 50) pvpCandidates.push(['ML', mlRank]);
    pvpCandidates.sort((a, b) => a[1] - b[1]);
    if (pvpCandidates.length > 0 && reasonParts.length === 0) {
      const [lg, rk] = pvpCandidates[0];
      reasonParts.push(`${lg} #${rk}`);
      priority += 95 - rk;
    }

    if (hitsMax && reasonParts.length === 0) {
      const rk = maxAtkRank !== null && maxAtkRank <= 10 ? maxAtkRank : maxTankRank!;
      reasonParts.push(`Max #${rk}`);
      priority += 90 - rk;
    }

    if (is400Candy) {
      reasonParts.push('400 Candy');
      priority += 40;
    }

    const candidate: CandyFarmTarget = {
      dexId: target.dexId,
      slug: target.slug,
      name: target.names.en,
      localizedName: {
        cs: getPokemonName(target.names.en, 'cs'),
        en: target.names.en,
        ja: target.names.ja || getPokemonName(target.names.en, 'ja'),
        ru: getPokemonName(target.names.en, 'ru'),
      },
      reason: reasonParts.join(' • '),
      candies: maxStepCandy,
      priority,
    };

    if (!bestTarget || candidate.priority > bestTarget.priority) {
      bestTarget = candidate;
    }
  }

  return bestTarget;
}

function formatStardustNum(amount: number, lang: Language): string {
  if (lang === 'cs' || lang === 'ru') {
    return amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  return amount.toLocaleString('en-US');
}

// ── Main Smart 3-Tier Classifier ─────────────────────────────────────────────

export function classifyPokemonTraits(input: ClassifyPokemonTraitsInput): PokemonTraitClassification {
  const rawName = (input.name || '').trim();
  const entry = resolveCatalogEntry(rawName, input.dexId);
  const mods = parseVariantModifiers(rawName);
  const rankingRow = findVariantRankingRow(rawName, entry?.dexId);

  const isHighTierBoss = isHighTierBossTier(input.bossTier, rawName);
  const isLowTierBoss = isLowTierBossTier(input.bossTier, rawName);

  // Variant-accurate PvE metrics
  let pve: PokemonTraitClassification['pve'] = null;
  if (rankingRow) {
    const rankInfo = getBestTypeRankByVariantName().get(rankingRow.name.toLowerCase()) || null;
    const typeRank = rankInfo?.typeRank ?? null;
    const isPveHighMeta = rankingRow.pveScore >= 80 || (typeRank !== null && typeRank <= 15);
    pve = {
      score: rankingRow.pveScore,
      dps: rankingRow.dps,
      attackType: rankInfo?.attackType || rankingRow.attackType || rankingRow.types?.[0] || 'Normal',
      typeRank,
      fastMove: rankingRow.bestFastMove?.name || '',
      chargedMove: rankingRow.bestChargedMove?.name || '',
      isHighMeta: isPveHighMeta,
    };
  }

  // PvP metrics from pokedexMetaIndex.json — NEVER borrow base Mewtwo/Mega/Primal PvP ranks onto Armored/Mega/Primal!
  const baseMeta = entry ? META_INDEX[entry.slug] : null;
  const allowBasePvpMeta = !mods.isArmored && !mods.isMega && !mods.isPrimal;
  const greatRank: number | null = allowBasePvpMeta ? (baseMeta?.pvp?.great?.rank ?? null) : null;
  const ultraRank: number | null = allowBasePvpMeta ? (baseMeta?.pvp?.ultra?.rank ?? null) : null;
  const masterRank: number | null = allowBasePvpMeta ? (baseMeta?.pvp?.master?.rank ?? null) : null;

  let bestLeague: 'great' | 'ultra' | 'master' | null = null;
  let bestRank: number | null = null;
  const leagueEntries: ['great' | 'ultra' | 'master', number | null][] = [
    ['great', greatRank],
    ['ultra', ultraRank],
    ['master', masterRank],
  ];
  for (const [lg, rk] of leagueEntries) {
    if (rk !== null && (bestRank === null || rk < bestRank)) {
      bestRank = rk;
      bestLeague = lg;
    }
  }
  const isPvpHighMeta = bestRank !== null && bestRank <= 50;

  // Max Battle metrics — apply when encounter IS Dynamax/Gigantamax or Max Battle boss
  const isMaxEncounter =
    mods.isGigantamax ||
    mods.isDynamax ||
    (input.bossTier ? /max|gmax|gigantamax/i.test(input.bossTier) : false);
  let maxBattle: PokemonTraitClassification['maxBattle'] = null;
  if (isMaxEncounter && baseMeta?.maxBattle) {
    const mb = baseMeta.maxBattle;
    const atkRank: number | null = mb.attackerRank?.rank ?? null;
    const tankRank: number | null = mb.tankRank?.rank ?? null;
    const isMaxHighMeta =
      (atkRank !== null && atkRank <= 10) ||
      (tankRank !== null && tankRank <= 10) ||
      mods.isGigantamax;
    maxBattle = {
      isGigantamax: Boolean(mods.isGigantamax || mb.isGigantamax),
      attackerType: mb.attackerRank?.type || null,
      attackerRank: atkRank,
      maxMove: mb.attackerRank?.maxMove || null,
      tankRank,
      isHealer: Boolean(mb.tankRank?.isHealer),
      isHighMeta: isMaxHighMeta,
    };
  } else if (mods.isGigantamax) {
    maxBattle = {
      isGigantamax: true,
      attackerType: entry?.types?.[0] || null,
      attackerRank: null,
      maxMove: null,
      tankRank: null,
      isHealer: false,
      isHighMeta: true,
    };
  }

  // Build Tier B Uniqueness Badges
  const badges: PokemonUniqueBadge[] = [];

  // 1. Extra Stardust
  const stardust = getExtraStardustInfo(rawName);
  if (stardust) {
    badges.push({
      type: 'extra-stardust',
      stardustAmount: stardust.base,
      label: {
        cs: `${formatStardustNum(stardust.base, 'cs')} Stardust`,
        en: `${formatStardustNum(stardust.base, 'en')} Stardust`,
        ja: `ほしのすな ${formatStardustNum(stardust.base, 'ja')}`,
        ru: `${formatStardustNum(stardust.base, 'ru')} Пыли`,
      },
    });
  }

  // 2. Debut
  if (input.isDebut || input.role === 'debut') {
    badges.push({
      type: 'debut',
      label: {
        cs: 'Debut v Pokémon GO',
        en: 'Pokémon GO Debut',
        ja: '初登場',
        ru: 'Дебют в Pokémon GO',
      },
    });
  }

  // 3. Exclusive Move
  if (input.exclusiveMove && input.exclusiveMove.trim()) {
    const mv = input.exclusiveMove.trim();
    badges.push({
      type: 'exclusive-move',
      detail: mv,
      label: {
        cs: `Exkluzivní útok: ${mv}`,
        en: `Exclusive Move: ${mv}`,
        ja: `限定技: ${mv}`,
        ru: `Особая атака: ${mv}`,
      },
    });
  }

  // 4. Costume / Armored / Clone
  if (mods.isCostume) {
    const label: Record<Language, string> = mods.isArmored
      ? { cs: 'Armored varianta', en: 'Armored Form', ja: 'アーマード姿', ru: 'Бронированная форма' }
      : mods.isClone
        ? { cs: 'Clone Pokémon', en: 'Clone Pokémon', ja: 'コピーポケモン', ru: 'Клон-покемон' }
        : { cs: 'Eventový kostým', en: 'Event Costume', ja: 'イベント衣装', ru: 'Костюм события' };
    badges.push({
      type: 'costume',
      label,
    });
  }

  // 5. Candy-Farm Evolution (only for unevolved/mid-stage species whose evolution hits High-Meta or 400 Candy)
  if (entry) {
    const candyTarget = findBestCandyFarmEvolution(entry);
    if (candyTarget) {
      const reasonSuffix = candyTarget.reason ? ` (${candyTarget.reason})` : '';
      badges.push({
        type: 'candy-farm',
        detail: `→ ${candyTarget.name}${reasonSuffix}`,
        targetEvolution: {
          dexId: candyTarget.dexId,
          slug: candyTarget.slug,
          name: candyTarget.name,
          localizedName: candyTarget.localizedName,
          reason: candyTarget.reason,
          candies: candyTarget.candies,
        },
        label: {
          cs: `Candy → ${candyTarget.localizedName.cs}${reasonSuffix}`,
          en: `Candy → ${candyTarget.localizedName.en}${reasonSuffix}`,
          ja: `アメ厳選 → ${candyTarget.localizedName.ja}${reasonSuffix}`,
          ru: `Конфеты → ${candyTarget.localizedName.ru}${reasonSuffix}`,
        },
      });
    }
  }

  // 6. Regional Exclusive
  const regional = getRegionalTraitInfo(rawName);
  if (regional) {
    badges.push({
      type: 'regional',
      detail: regional.area.en,
      label: {
        cs: `Regionální: ${regional.area.cs}`,
        en: `Regional: ${regional.area.en}`,
        ja: `地域限定: ${regional.area.ja}`,
        ru: `Региональный: ${regional.area.ru}`,
      },
    });
  }

  // 7. Shiny Boost
  if (input.isShinyBoosted) {
    badges.push({
      type: 'shiny-boost',
      label: {
        cs: 'Zvýšená Shiny šance',
        en: 'Boosted Shiny Odds',
        ja: '色違い確率アップ',
        ru: 'Повышенный шанс Shiny',
      },
    });
  }

  // 8. Special Battle Form (Mega / Primal / Gigantamax / Dynamax)
  if (mods.isGigantamax) {
    badges.push({
      type: 'special-form',
      detail: 'Gigantamax',
      label: { cs: 'Gigantamax', en: 'Gigantamax', ja: 'キョダイマックス', ru: 'Гигантамакс' },
    });
  } else if (mods.isDynamax) {
    badges.push({
      type: 'special-form',
      detail: 'Dynamax',
      label: { cs: 'Dynamax', en: 'Dynamax', ja: 'ダイマックス', ru: 'Динамакс' },
    });
  } else if (mods.isPrimal) {
    badges.push({
      type: 'special-form',
      detail: 'Primal',
      label: { cs: 'Primal', en: 'Primal', ja: 'ゲンシカイキ', ru: 'Праймал' },
    });
  } else if (mods.isMega) {
    badges.push({
      type: 'special-form',
      detail: 'Mega',
      label: { cs: 'Mega evoluce', en: 'Mega Evolution', ja: 'メガシンカ', ru: 'Мега-эволюция' },
    });
  }

  // Build concise highMetaReasons across 4 languages
  const highMetaReasons: Record<Language, string[]> = { cs: [], en: [], ja: [], ru: [] };
  if (pve?.isHighMeta) {
    const rankStr = pve.typeRank !== null && pve.typeRank <= 15 ? ` (#${pve.typeRank} ${pve.attackType})` : '';
    highMetaReasons.cs.push(`PvE ${pve.score}/100${rankStr}`);
    highMetaReasons.en.push(`PvE ${pve.score}/100${rankStr}`);
    highMetaReasons.ja.push(`PvE ${pve.score}/100${rankStr}`);
    highMetaReasons.ru.push(`PvE ${pve.score}/100${rankStr}`);
  }
  if (isPvpHighMeta && bestLeague && bestRank !== null) {
    const lgShort = bestLeague === 'great' ? 'GL' : bestLeague === 'ultra' ? 'UL' : 'ML';
    highMetaReasons.cs.push(`PvP ${lgShort} #${bestRank}`);
    highMetaReasons.en.push(`PvP ${lgShort} #${bestRank}`);
    highMetaReasons.ja.push(`PvP ${lgShort} #${bestRank}`);
    highMetaReasons.ru.push(`PvP ${lgShort} #${bestRank}`);
  }
  if (maxBattle?.isHighMeta) {
    if (maxBattle.attackerRank !== null && maxBattle.attackerRank <= 10) {
      const mStr = `Max Atk #${maxBattle.attackerRank}${maxBattle.attackerType ? ` ${maxBattle.attackerType}` : ''}`;
      highMetaReasons.cs.push(mStr);
      highMetaReasons.en.push(mStr);
      highMetaReasons.ja.push(mStr);
      highMetaReasons.ru.push(mStr);
    } else if (maxBattle.tankRank !== null && maxBattle.tankRank <= 10) {
      const mStr = `Max Tank #${maxBattle.tankRank}`;
      highMetaReasons.cs.push(mStr);
      highMetaReasons.en.push(mStr);
      highMetaReasons.ja.push(mStr);
      highMetaReasons.ru.push(mStr);
    } else if (maxBattle.isGigantamax) {
      highMetaReasons.cs.push('Gigantamax');
      highMetaReasons.en.push('Gigantamax');
      highMetaReasons.ja.push('キョダイマックス');
      highMetaReasons.ru.push('Гигантамакс');
    }
  }

  // Final 3-Tier Verdict
  const isTierA = isHighTierBoss || Boolean(pve?.isHighMeta) || isPvpHighMeta || Boolean(maxBattle?.isHighMeta);
  const tier: PokemonTraitTier = isTierA ? 'high-meta' : badges.length > 0 ? 'unique' : 'none';

  // Variant-accurate CP values
  const cp = rankingRow
    ? {
        lv15: rankingRow.cpResearch100 || entry?.maxCp.lv15 || 0,
        lv20: rankingRow.cpRaid100 || entry?.maxCp.lv20 || 0,
        lv25: rankingRow.cpWeather100 || entry?.maxCp.lv25 || 0,
        lv50: rankingRow.maxCp || entry?.maxCp.lv50 || 0,
      }
    : entry
      ? {
          lv15: entry.maxCp.lv15,
          lv20: entry.maxCp.lv20,
          lv25: entry.maxCp.lv25,
          lv50: entry.maxCp.lv50,
        }
      : null;

  return {
    tier,
    dexId: entry?.dexId ?? rankingRow?.pokedexId ?? null,
    slug: entry?.slug ?? rankingRow?.slug ?? null,
    matchedVariantName: rankingRow?.name || entry?.names.en || rawName,
    isHighTierBoss,
    isLowTierBoss,
    isCostume: mods.isCostume,
    isArmored: mods.isArmored,
    isClone: mods.isClone,
    isShadow: mods.isShadow,
    isMega: mods.isMega,
    isPrimal: mods.isPrimal,
    isDynamax: mods.isDynamax,
    isGigantamax: mods.isGigantamax,
    pve,
    pvp: {
      greatRank,
      ultraRank,
      masterRank,
      bestLeague,
      bestRank,
      isHighMeta: isPvpHighMeta,
    },
    maxBattle,
    cp,
    badges,
    highMetaReasons,
  };
}
