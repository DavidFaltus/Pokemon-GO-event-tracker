import fs from 'fs';
import path from 'path';
import type { EventData, Language, MaxBattleBoss, SpecialEventDetails } from '../types';
import {
  computeEncounterStats,
  lookupPokemonSpecies,
  populateSpecialEventDetailsImages,
  resolveCleanPokemonSprite
} from './pokemonStatsEngine';
import {
  buildEventSummaryPreview,
  enrichSpecialEventDetails,
  inferEventScope,
  inferSummaryArchetype
} from './eventStatsEnricher';

const CYRILLIC_RE = /[\u0400-\u04FF]/;

// ============================================================================
// 1. Czech Cyrillic Leak Sanitizer
// ============================================================================

const CYRILLIC_TO_CS_REPLACEMENTS: Array<[RegExp, string]> = [
  [/после\s+хотя\s+бы\s+одной\s+мега-?эволюции/gi, 'po alespoň jedné Mega evoluci'],
  [/в\s+качестве\s+вашего\s+бадди/gi, 'jako vaším parťákem'],
  [/при\s+исследовании/gi, 'při průzkumu'],
  [/исследовании/gi, 'průzkumu'],
  [/исследования/gi, 'průzkumu'],
  [/бадди/gi, 'parťákem'],
  [/мега-?эволюции/gi, 'Mega evoluci'],
  [/мега-?энергии/gi, 'Mega energie'],
  [/от\s+(\d+)\.?\s*-?го\s+уровня/gi, 'od $1. úrovně'],
  [/от\s+(\d+)\.\s*уровня/gi, 'od $1. úrovně'],
  [/(\d+)\.\s*уровня/gi, '$1. úrovně'],
  [/уровня/gi, 'úrovně'],
  [/ранга/gi, 'úrovně'],
  [/хотя\s+бы\s+одной/gi, 'alespoň jedné'],
  [/после/gi, 'po']
];

/**
 * Cleans any leaked Russian/Cyrillic text inside Czech strings (`localizedBonuses.cs`,
 * `bonuses[].text.cs`, `highlights.mustDoBonuses`, etc.).
 * Applies targeted Russian-to-Czech Pokémon GO terminology repairs first, and falls back
 * to clean English/ASCII fallback if unknown Cyrillic words remain.
 */
export function sanitizeCzechTextFromCyrillic(csText: string, enFallback?: string): string {
  if (!csText || typeof csText !== 'string') return csText;
  if (!CYRILLIC_RE.test(csText)) return csText;

  let repaired = csText;
  for (const [pattern, replacement] of CYRILLIC_TO_CS_REPLACEMENTS) {
    repaired = repaired.replace(pattern, replacement);
  }
  repaired = repaired.replace(/\s{2,}/g, ' ').trim();

  if (!CYRILLIC_RE.test(repaired)) {
    return repaired;
  }

  // If unknown Cyrillic fragments remain and a clean English fallback is provided, use it
  if (enFallback && typeof enFallback === 'string' && !CYRILLIC_RE.test(enFallback)) {
    return enFallback.trim();
  }

  // Final safety net: strip any stray Cyrillic characters
  return repaired
    .replace(/[\u0400-\u04FF]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\(\s*\)/g, '')
    .trim();
}

// ============================================================================
// 2. Non-Evolving / Direct-Catch Featured Attack Guard
// ============================================================================

const SINGLE_STAGE_OR_NON_EVOLVING_SPECIES = new Set<string>([
  'pyukumuku',
  'mewtwo',
  'mew',
  'lapras',
  'snorlax',
  'ditto',
  'aerodactyl',
  'kangaskhan',
  'pinsir',
  'tauros',
  'farfetchd',
  "farfetch'd",
  'heracross',
  'delibird',
  'skarmory',
  'miltank',
  'shuckle',
  'smeargle',
  'unown',
  'corsola',
  'stantler',
  'sableye',
  'mawile',
  'plusle',
  'minun',
  'volbeat',
  'illumise',
  'torkoal',
  'spinda',
  'zangoose',
  'seviper',
  'lunatone',
  'solrock',
  'castform',
  'kecleon',
  'tropius',
  'absol',
  'relicanth',
  'luvdisc',
  'pachirisu',
  'chatot',
  'spiritomb',
  'carnivine',
  'rotom',
  'audino',
  'throh',
  'sawk',
  'basculin',
  'maractus',
  'sigilyph',
  'emolga',
  'alomomola',
  'cryogonal',
  'stunfisk',
  'druddigon',
  'bouffalant',
  'heatmor',
  'durant',
  'hawlucha',
  'dedenne',
  'carbink',
  'klefki',
  'oricorio',
  'wishiwashi',
  'comfey',
  'oranguru',
  'passimian',
  'minior',
  'komala',
  'turtonator',
  'togedemaru',
  'mimikyu',
  'bruxish',
  'drampa',
  'dhelmise',
  'cramorant',
  'pincurchin',
  'stonjourner',
  'eiscue',
  'indeedee',
  'morpeko',
  'falinks',
  'duraludon',
  'squawkabilly',
  'klawf',
  'bombirdier',
  'orthworm',
  'flamigo',
  'veluza',
  'dondozo',
  'tatsugiri',
  'cyclizar'
]);

/**
 * Returns true if the Pokémon species/form does NOT acquire its featured event attack
 * through standard candy evolution (e.g. Mega / Super Max forms, Armored / Clone / Primal /
 * Gigantamax forms, Legendaries, Mythicals, Ultra Beasts, and single-stage species like Pyukumuku).
 */
export function isNonEvolvingOrDirectAttackSpecies(
  pokemonName: string,
  moveName?: string
): boolean {
  if (!pokemonName || typeof pokemonName !== 'string') return false;
  const trimmed = pokemonName.trim();
  const lower = trimmed.toLowerCase();

  // Super Max '+' attacks (Chilling Water+, Ice Beam+, Moonblast+) are unlocked via Super Max, not evolution
  if (moveName && /\+$/.test(moveName.trim())) {
    return true;
  }

  // Mega, Primal, Armored, Clone, Gigantamax, Dynamax forms are never obtained via standard evolution
  if (/^(mega|primal|armored|clone|gigantamax|g-max|dynamax|origin|therian|incarnate)\s+/i.test(lower)) {
    return true;
  }

  const normalizedBase = lower
    .replace(/\s*\([^)]*\)\s*/g, '')
    .replace(/^(shadow|shiny|alolan|galarian|hisuian|paldean)\s+/i, '')
    .trim();

  if (SINGLE_STAGE_OR_NON_EVOLVING_SPECIES.has(normalizedBase)) {
    return true;
  }

  const species = lookupPokemonSpecies(trimmed, { forCatchStats: true });
  if (species?.tags) {
    const tagSet = new Set(species.tags.map(t => t.toLowerCase()));
    if (tagSet.has('legendary') || tagSet.has('mythical') || tagSet.has('ultrabeast')) {
      return true;
    }
  }

  return false;
}

export function formatFeaturedAttackHighlightCs(pokemonName: string, moveName: string): string {
  const cleanName = (pokemonName || '').trim();
  const cleanMove = (moveName || '').trim();
  if (isNonEvolvingOrDirectAttackSpecies(cleanName, cleanMove)) {
    if (/^mega\s+/i.test(cleanName) || /\+$/.test(cleanMove)) {
      return `⚔️ Speciální útok: ${cleanName} získá útok ${cleanMove}`;
    }
    return `⚔️ Speciální útok: ${cleanName} s útokem ${cleanMove}`;
  }
  return `⚔️ Speciální útok: ${cleanName} získá útok ${cleanMove} při evoluci`;
}

function cleanEvolutionClaimInMustDoBonus(line: string): string {
  if (!line || !/při evoluci|upon evolution/i.test(line)) return line;
  const match = line.match(/Speciální útok:\s*(.+?)\s+získá útok\s+(.+?)\s+při evoluci/i);
  if (match) {
    const [, pName, mName] = match;
    if (isNonEvolvingOrDirectAttackSpecies(pName, mName)) {
      return formatFeaturedAttackHighlightCs(pName, mName);
    }
  }
  return line;
}

// ============================================================================
// 3. Event Details & EventData Quality Normalization
// ============================================================================

function getDetailRaidGroupOrderRank(tier: string): number {
  const t = (tier || '').toLowerCase().trim();
  if (t === 'gigantamax' || t === 'gmax' || t === 'g-max') return 0;
  if (t === '6' || t === 'super-mega' || t === 'primal') return 1;
  if (t === '5') return 2;
  if (t === 'shadow-5') return 3;
  if (t === '4' || t === 'mega') return 4;
  if (t === '3') return 5;
  if (t === 'shadow-3') return 6;
  if (t === '1') return 7;
  if (t === 'shadow-1') return 8;
  if (t === 'max' || t === 'dynamax') return 9;
  return 10;
}

/**
 * Normalizes `SpecialEventDetails` data quality:
 * - Cleans leaked Cyrillic from Czech strings (`localizedBonuses.cs`, `bonuses[].text.cs`, `highlights.mustDoBonuses`).
 * - Fixes Gigantamax raid tiers (`"5"` -> `"gigantamax"`) and Super Mega raid tiers (`"mega"` -> `"super-mega"`).
 * - Cleans erroneous `"při evoluci"` / `"upon evolution"` claims on non-evolving species in `featuredAttacks` & `highlights`.
 * - Populates clean form-aware non-shiny PokeAPI artwork URLs.
 */
export function normalizeSpecialEventDetailsQuality(
  details: SpecialEventDetails,
  event?: Pick<EventData, 'eventID' | 'name' | 'eventType'> & { start?: string | null; end?: string | null }
): SpecialEventDetails {
  if (!details || typeof details !== 'object') return details;

  const populated = populateSpecialEventDetailsImages(details);
  const out: SpecialEventDetails = { ...populated };

  const identityText = `${out.eventID || ''} ${event?.eventID || ''} ${event?.name || ''} ${out.localizedName?.en || ''}`.toLowerCase();
  const isSuperMegaEvent = identityText.includes('super-mega') || identityText.includes('super mega');

  // 1. Clean Czech Cyrillic leaks in localizedName / editorialSummary / localizedBonuses / bonuses
  if (out.localizedName?.cs) {
    out.localizedName = {
      ...out.localizedName,
      cs: sanitizeCzechTextFromCyrillic(out.localizedName.cs, out.localizedName.en)
    };
  }
  if (out.editorialSummary?.cs) {
    out.editorialSummary = {
      ...out.editorialSummary,
      cs: sanitizeCzechTextFromCyrillic(out.editorialSummary.cs, out.editorialSummary.en)
    };
  }
  if (out.localizedBonuses && Array.isArray(out.localizedBonuses.cs)) {
    out.localizedBonuses = {
      ...out.localizedBonuses,
      cs: out.localizedBonuses.cs.map((csLine, idx) =>
        sanitizeCzechTextFromCyrillic(csLine, out.localizedBonuses?.en?.[idx])
      )
    };
  }
  if (Array.isArray(out.bonuses)) {
    out.bonuses = out.bonuses.map(b => {
      if (!b?.text?.cs) return b;
      return {
        ...b,
        text: {
          ...b.text,
          cs: sanitizeCzechTextFromCyrillic(b.text.cs, b.text.en)
        }
      };
    });
  }

  // 2. Normalize raids[] tiers (Gigantamax -> 'gigantamax', Super Mega -> 'super-mega') & sort descending
  if (Array.isArray(out.raids) && out.raids.length > 0) {
    const normalizedGroups: NonNullable<SpecialEventDetails['raids']> = [];

    for (const group of out.raids) {
      if (!group || !Array.isArray(group.list) || group.list.length === 0) continue;

      const gmaxBosses = group.list.filter(b => /^(gigantamax|g-max)\s+/i.test(b?.name || ''));
      const otherBosses = group.list.filter(b => !/^(gigantamax|g-max)\s+/i.test(b?.name || ''));

      if (gmaxBosses.length > 0) {
        normalizedGroups.push({
          tier: 'gigantamax',
          list: gmaxBosses
        });
      }

      if (otherBosses.length > 0) {
        let tier = String(group.tier || '5').trim();
        const lowerTier = tier.toLowerCase();
        if (lowerTier === 'mega' && isSuperMegaEvent) {
          tier = 'super-mega';
        } else if (otherBosses.every(b => /^primal\s+/i.test(b?.name || ''))) {
          tier = 'primal';
        }
        normalizedGroups.push({
          tier,
          list: otherBosses
        });
      }
    }

    normalizedGroups.sort((a, b) => getDetailRaidGroupOrderRank(a.tier) - getDetailRaidGroupOrderRank(b.tier));
    out.raids = normalizedGroups;
  }

  // 3. Clean erroneous evolution claims on featuredAttacks descriptions
  if (Array.isArray(out.featuredAttacks)) {
    out.featuredAttacks = out.featuredAttacks.map(att => {
      if (!att?.description || !isNonEvolvingOrDirectAttackSpecies(att.pokemonName, att.moveName)) {
        return att;
      }
      return {
        ...att,
        description: {
          ...att.description,
          ...(att.description.cs
            ? {
                cs: sanitizeCzechTextFromCyrillic(
                  att.description.cs.replace(/\s*při evoluci\b/gi, '').trim(),
                  att.description.en
                )
              }
            : {}),
          ...(att.description.en
            ? { en: att.description.en.replace(/\s*upon evolution\b/gi, '').trim() }
            : {})
        }
      };
    });
  }

  // 4. Clean highlights.mustDoBonuses (Cyrillic leaks + false "při evoluci" claims)
  if (out.highlights && Array.isArray(out.highlights.mustDoBonuses)) {
    out.highlights = {
      ...out.highlights,
      mustDoBonuses: out.highlights.mustDoBonuses.map(line => {
        const cleanedCyrillic = sanitizeCzechTextFromCyrillic(line);
        return cleanEvolutionClaimInMustDoBonus(cleanedCyrillic);
      })
    };
  }

  // 5. Clean Czech Cyrillic leaks in shortTagline if present
  if (out.shortTagline?.cs) {
    out.shortTagline = {
      ...out.shortTagline,
      cs: sanitizeCzechTextFromCyrillic(out.shortTagline.cs, out.shortTagline.en)
    };
  }

  // 6. Deterministic local dataset enrichment (PokemonStatSnapshot, bonus chips, priorityTargets, valueMeter, archetype, scope)
  return enrichSpecialEventDetails(out, event, {
    isNonEvolvingFn: isNonEvolvingOrDirectAttackSpecies
  });
}

/**
 * Cleans Czech Cyrillic leaks on `EventData` and ensures `extraData.maxbattles.bosses[]`
 * is consistently populated for both `max-battles` and `max-mondays` events (skipping
 * `isSaveTheDate` stubs that have no known boss).
 */
export function syncEventQualityAndMaxBattles(
  event: EventData,
  details?: SpecialEventDetails | null
): EventData {
  if (!event || typeof event !== 'object') return event;

  const out: EventData = { ...event };

  // Clean Czech Cyrillic leaks on EventData
  if (out.localizedName?.cs) {
    out.localizedName = {
      ...out.localizedName,
      cs: sanitizeCzechTextFromCyrillic(out.localizedName.cs, out.localizedName.en)
    };
  }
  if (out.editorialSummary?.cs) {
    out.editorialSummary = {
      ...out.editorialSummary,
      cs: sanitizeCzechTextFromCyrillic(out.editorialSummary.cs, out.editorialSummary.en)
    };
  }
  if (out.localizedBonuses && Array.isArray(out.localizedBonuses.cs)) {
    out.localizedBonuses = {
      ...out.localizedBonuses,
      cs: out.localizedBonuses.cs.map((csLine, idx) =>
        sanitizeCzechTextFromCyrillic(csLine, out.localizedBonuses?.en?.[idx])
      )
    };
  }
  if (out.shortTagline?.cs) {
    out.shortTagline = {
      ...out.shortTagline,
      cs: sanitizeCzechTextFromCyrillic(out.shortTagline.cs, out.shortTagline.en)
    };
  }

  // Propagate concise summary metadata & lightweight summaryPreview from enriched details onto EventData
  if (details) {
    if (!out.shortTagline && details.shortTagline) {
      out.shortTagline = details.shortTagline;
    }
    out.summaryArchetype = details.summaryArchetype || out.summaryArchetype || inferSummaryArchetype(out, details);
    out.scope = details.scope || out.scope || inferEventScope(out, details);
    const preview = buildEventSummaryPreview(out, details);
    if (preview) {
      out.extraData = {
        ...(out.extraData || {}),
        summaryPreview: preview
      };
    }
  } else if (!out.summaryArchetype) {
    out.summaryArchetype = inferSummaryArchetype(out);
  }

  const eventType = String(out.eventType || '').toLowerCase().trim();
  if (eventType !== 'max-battles' && eventType !== 'max-mondays') {
    return out;
  }

  const existingBosses = Array.isArray(out.extraData?.maxbattles?.bosses)
    ? out.extraData!.maxbattles!.bosses.filter(
        b => b && typeof b.name === 'string' && b.name.trim() && !/^unannounced|\?+$/i.test(b.name.trim())
      )
    : [];

  const detailBosses: Array<{ name: string; image: string; canBeShiny: boolean }> = [];
  if (details && Array.isArray(details.raids)) {
    for (const group of details.raids) {
      for (const b of group.list || []) {
        const cleanName = (b?.name || '').trim();
        if (!cleanName || /^unannounced|\?+$/i.test(cleanName)) continue;
        detailBosses.push({
          name: cleanName,
          image: resolveCleanPokemonSprite(cleanName, { isShiny: false }),
          canBeShiny: Boolean(b.canBeShiny)
        });
      }
    }
  }

  // Merge existing extraData bosses + detail bosses (deduplicated)
  const mergedMap = new Map<string, { name: string; image: string; canBeShiny: boolean }>();
  for (const b of [...existingBosses, ...detailBosses]) {
    const key = b.name.trim().toLowerCase();
    const prev = mergedMap.get(key);
    mergedMap.set(key, {
      name: b.name.trim(),
      image: resolveCleanPokemonSprite(b.name.trim(), { isShiny: false }),
      canBeShiny: Boolean(prev?.canBeShiny || b.canBeShiny)
    });
  }

  // Fallback for dedicated non-Save-The-Date max-battles events whose title names the boss
  if (mergedMap.size === 0 && !out.extraData?.isSaveTheDate) {
    const titleMatch = (out.name || '').match(
      /\b((?:Gigantamax|Dynamax)\s+[A-Z][a-zA-Z0-9'’.-]+(?:\s+(?:Alolan|Galarian|Hisuian|Paldean)\s+[A-Z][a-zA-Z0-9'’.-]+)?)/
    );
    if (titleMatch) {
      const bossName = titleMatch[1].trim();
      mergedMap.set(bossName.toLowerCase(), {
        name: bossName,
        image: resolveCleanPokemonSprite(bossName, { isShiny: false }),
        canBeShiny: true
      });
    }
  }

  if (mergedMap.size > 0) {
    out.extraData = {
      ...(out.extraData || {}),
      maxbattles: {
        bosses: Array.from(mergedMap.values())
      }
    };
  }

  return out;
}

// ============================================================================
// 4. Scheduled Special Dynamax / Gigantamax Extractor (`MaxBattleBoss[]`)
// ============================================================================

const KNOWN_TIER_2_DYNAMAX_SPECIES = new Set<string>([
  'eevee',
  'darumaka',
  'feebas',
  'machop',
  'shuckle',
  'wailmer'
]);

const KNOWN_TIER_3_DYNAMAX_SPECIES = new Set<string>([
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
  'excadrill'
]);

const KNOWN_TIER_4_DYNAMAX_SPECIES = new Set<string>([
  'toxtricity'
]);

const KNOWN_TIER_5_DYNAMAX_SPECIES = new Set<string>([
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
  'urshifu'
]);

let cachedRuNamesByDex: Record<string, string> | null = null;

function loadRuNamesByDex(): Record<string, string> {
  if (cachedRuNamesByDex) return cachedRuNamesByDex;
  const candidates = [
    path.resolve(__dirname, '../../data/pokemonNamesRu.json'),
    path.resolve(process.cwd(), 'data/pokemonNamesRu.json'),
    path.resolve(process.cwd(), 'backend/data/pokemonNamesRu.json')
  ];
  const filePath = candidates.find(p => fs.existsSync(p));
  if (filePath) {
    try {
      cachedRuNamesByDex = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, string>;
      return cachedRuNamesByDex;
    } catch {
      // Ignore parse failure
    }
  }
  cachedRuNamesByDex = {};
  return cachedRuNamesByDex;
}

function slugifyBossPart(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function getMaxBattleRewardsForTier(
  tier: MaxBattleBoss['tier'],
  bossName?: string
): { mpCost: number; xpReward: number; stardustReward?: number } {
  const lower = (bossName || '').toLowerCase();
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

export function inferMaxBattleTierAndCost(
  bossName: string,
  rawDetailTier?: string,
  liveTierMap?: Record<string, MaxBattleBoss['tier']>
): {
  maxType: 'gigantamax' | 'dynamax';
  tier: MaxBattleBoss['tier'];
  mpCost: number;
  xpReward: number;
  stardustReward?: number;
} {
  const lowerName = (bossName || '').toLowerCase().trim();
  const lowerTier = (rawDetailTier || '').toLowerCase().trim();

  // Gigantamax & Eternamax are always 6-Star (800 MP)
  if (
    lowerName.includes('gigantamax') ||
    lowerName.includes('g-max') ||
    lowerName.includes('eternamax') ||
    lowerTier.includes('gigantamax') ||
    lowerTier === 'gmax' ||
    lowerTier === 'g-max' ||
    lowerTier === '6' ||
    lowerTier.includes('6-star')
  ) {
    return { maxType: 'gigantamax', tier: '6', ...getMaxBattleRewardsForTier('6', bossName) };
  }

  // Explicit Dynamax tier if present in details
  if (lowerTier === '5' || lowerTier === 'max-5' || lowerTier.includes('5-star')) {
    return { maxType: 'dynamax', tier: '5', ...getMaxBattleRewardsForTier('5', bossName) };
  }
  if (lowerTier === '4' || lowerTier === 'max-4' || lowerTier.includes('4-star')) {
    return { maxType: 'dynamax', tier: '4', ...getMaxBattleRewardsForTier('4', bossName) };
  }
  if (lowerTier === '3' || lowerTier === 'max-3' || lowerTier.includes('3-star')) {
    return { maxType: 'dynamax', tier: '3', ...getMaxBattleRewardsForTier('3', bossName) };
  }
  if (lowerTier === '2' || lowerTier === 'max-2' || lowerTier.includes('2-star')) {
    return { maxType: 'dynamax', tier: '2', ...getMaxBattleRewardsForTier('2', bossName) };
  }
  if (lowerTier === '1' || lowerTier === 'max-1' || lowerTier.includes('1-star')) {
    return { maxType: 'dynamax', tier: '1', ...getMaxBattleRewardsForTier('1', bossName) };
  }

  // Species-based lookup: prefer live Pokébattler Max tier map when available
  const strippedPrefix = lowerName.replace(/^dynamax\s+/i, '').trim();
  const baseLower = strippedPrefix
    .replace(/^(alolan|galarian|hisuian|paldean)\s+/i, '')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .trim();

  if (liveTierMap) {
    const liveTier = liveTierMap[strippedPrefix] || liveTierMap[baseLower];
    if (liveTier && liveTier !== '6') {
      return { maxType: 'dynamax', tier: liveTier, ...getMaxBattleRewardsForTier(liveTier, bossName) };
    }
  }

  if (KNOWN_TIER_5_DYNAMAX_SPECIES.has(baseLower)) {
    return { maxType: 'dynamax', tier: '5', ...getMaxBattleRewardsForTier('5', bossName) };
  }

  const species = lookupPokemonSpecies(bossName, { forCatchStats: true });
  if (species?.tags) {
    const tagSet = new Set(species.tags.map(t => t.toLowerCase()));
    if (tagSet.has('legendary') || tagSet.has('mythical') || tagSet.has('ultrabeast')) {
      return { maxType: 'dynamax', tier: '5', ...getMaxBattleRewardsForTier('5', bossName) };
    }
  }

  if (KNOWN_TIER_4_DYNAMAX_SPECIES.has(baseLower)) {
    return { maxType: 'dynamax', tier: '4', ...getMaxBattleRewardsForTier('4', bossName) };
  }

  if (KNOWN_TIER_3_DYNAMAX_SPECIES.has(baseLower)) {
    return { maxType: 'dynamax', tier: '3', ...getMaxBattleRewardsForTier('3', bossName) };
  }

  if (KNOWN_TIER_2_DYNAMAX_SPECIES.has(baseLower)) {
    return { maxType: 'dynamax', tier: '2', ...getMaxBattleRewardsForTier('2', bossName) };
  }

  return { maxType: 'dynamax', tier: '1', ...getMaxBattleRewardsForTier('1', bossName) };
}

function buildLocalizedMaxBossName(
  bossName: string,
  maxType: 'gigantamax' | 'dynamax',
  dexId?: number
): Record<Language, string> {
  const cleanFull = bossName.trim();
  const baseEn = cleanFull
    .replace(/^(gigantamax|g-max|dynamax)\s+/i, '')
    .trim();

  const ruMap = loadRuNamesByDex();
  const regionMatch = baseEn.match(/^(alolan|galarian|hisuian|paldean)\s+(.+)$/i);
  const ruRegionMap: Record<string, string> = {
    alolan: 'Алола-',
    galarian: 'Галар-',
    hisuian: 'Хисуи-',
    paldean: 'Палдея-'
  };
  const ruSpecies = (dexId && ruMap[String(dexId)]) || (regionMatch ? regionMatch[2] : baseEn);
  const ruBase = regionMatch
    ? `${ruRegionMap[regionMatch[1].toLowerCase()] || ''}${ruSpecies}`
    : ruSpecies;

  const prefixRu = maxType === 'gigantamax' ? 'Гигантамакс' : 'Динамакс';
  const prefixJa = maxType === 'gigantamax' ? 'キョダイマックス' : 'ダイマックス';

  return {
    cs: cleanFull,
    en: cleanFull,
    ja: `${prefixJa} ${baseEn}`,
    ru: `${prefixRu} ${ruBase}`
  };
}

function getMaxTierOrderRank(tier: MaxBattleBoss['tier']): number {
  switch (tier) {
    case '6':
      return 0;
    case '5':
      return 1;
    case '4':
      return 2;
    case '3':
      return 3;
    case '2':
      return 4;
    case '1':
      return 5;
    default:
      return 6;
  }
}

/**
 * Extracts all scheduled Dynamax & Gigantamax bosses from `events` + `detailsMap`
 * (`max-battles` and `max-mondays` events, skipping `isSaveTheDate` stubs with no boss).
 * Sorted by `tier` descending (`6 -> 5 -> 4 -> 3 -> 2 -> 1`), then `start` ascending.
 */
export function extractScheduledMaxBattles(
  events: EventData[],
  detailsMap?: Record<string, SpecialEventDetails>,
  liveTierMap?: Record<string, MaxBattleBoss['tier']>
): MaxBattleBoss[] {
  if (!Array.isArray(events)) return [];

  const bosses: MaxBattleBoss[] = [];
  const seenIds = new Set<string>();

  for (const rawEv of events) {
    if (!rawEv?.eventID) continue;
    const eventType = String(rawEv.eventType || '').toLowerCase().trim();
    if (eventType !== 'max-battles' && eventType !== 'max-mondays') continue;
    if (!rawEv.start || !rawEv.end) continue;
    if (Number.isNaN(Date.parse(rawEv.start)) || Number.isNaN(Date.parse(rawEv.end))) continue;

    const details = detailsMap?.[rawEv.eventID] || null;
    const syncedEv = syncEventQualityAndMaxBattles(rawEv, details);

    // Collect candidate bosses with optional raw tier hint from details.raids
    const bossCandidates = new Map<
      string,
      { name: string; canBeShiny: boolean; rawTier?: string }
    >();

    for (const b of syncedEv.extraData?.maxbattles?.bosses || []) {
      const cleanName = (b?.name || '').trim();
      if (!cleanName || /^unannounced|\?+$/i.test(cleanName)) continue;
      bossCandidates.set(cleanName.toLowerCase(), {
        name: cleanName,
        canBeShiny: Boolean(b.canBeShiny)
      });
    }

    if (details && Array.isArray(details.raids)) {
      for (const group of details.raids) {
        for (const b of group.list || []) {
          const cleanName = (b?.name || '').trim();
          if (!cleanName || /^unannounced|\?+$/i.test(cleanName)) continue;
          const key = cleanName.toLowerCase();
          const prev = bossCandidates.get(key);
          bossCandidates.set(key, {
            name: prev?.name || cleanName,
            canBeShiny: Boolean(prev?.canBeShiny || b.canBeShiny),
            rawTier: prev?.rawTier || group.tier
          });
        }
      }
    }

    // Skip Save-the-Date stubs or announcements with no confirmed boss
    if (bossCandidates.size === 0) continue;

    for (const candidate of bossCandidates.values()) {
      const { maxType, tier, mpCost, xpReward, stardustReward } = inferMaxBattleTierAndCost(
        candidate.name,
        candidate.rawTier,
        liveTierMap
      );
      const computed = computeEncounterStats(candidate.name);
      const id = `${syncedEv.eventID}--${slugifyBossPart(candidate.name)}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      bosses.push({
        id,
        name: candidate.name,
        localizedName: buildLocalizedMaxBossName(candidate.name, maxType, computed?.dex),
        maxType,
        tier,
        mpCost,
        xpReward,
        ...(stardustReward ? { stardustReward } : {}),
        canBeShiny: candidate.canBeShiny,
        image: resolveCleanPokemonSprite(candidate.name, { isShiny: false }),
        types: computed?.types ? [...computed.types] : [],
        ...(computed
          ? {
              cpRange: {
                min: computed.lv20MinCp,
                max: computed.lv20MaxCp
              }
            }
          : {}),
        start: syncedEv.start!,
        end: syncedEv.end!,
        eventID: syncedEv.eventID,
        eventName: syncedEv.name,
        eventType: eventType as 'max-battles' | 'max-mondays'
      });
    }
  }

  return bosses.sort((a, b) => {
    const tierDiff = getMaxTierOrderRank(a.tier) - getMaxTierOrderRank(b.tier);
    if (tierDiff !== 0) return tierDiff;
    const startDiff = Date.parse(a.start) - Date.parse(b.start);
    if (startDiff !== 0) return startDiff;
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });
}
