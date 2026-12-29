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
import {
  buildLocalizedPokemonListRecord,
  normalizeMultiPokemonEntries,
  splitMultiPokemonNames
} from './multiPokemonUtils';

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

  // 1b. Repair legacy "[object Object] Pokémon Spotlight Hour" bug in cached Czech editorial summaries
  if (out.editorialSummary?.cs && out.editorialSummary.cs.includes('[object Object]')) {
    const startDatePart = (event?.start || '').slice(0, 10);
    const csDayNames = ['Nedělní', 'Pondělní', 'Úterní', 'Středeční', 'Čtvrteční', 'Páteční', 'Sobotní'];
    let dayPrefix = 'Úterní';
    const dParts = startDatePart.split('-').map(n => parseInt(n, 10));
    if (dParts.length === 3 && !dParts.some(Number.isNaN)) {
      dayPrefix = csDayNames[new Date(Date.UTC(dParts[0], dParts[1] - 1, dParts[2])).getUTCDay()] || 'Úterní';
    }
    out.editorialSummary = {
      ...out.editorialSummary,
      cs: out.editorialSummary.cs.replace(/\[object Object\]/g, dayPrefix)
    };
  }

  // 1c. Defensively expand any compound multi-Pokémon names in spawns / debuts / raids / eggs / goPass / catchMastery
  if (Array.isArray(out.spawns) && out.spawns.length > 0) {
    const expandedSpawns: NonNullable<SpecialEventDetails['spawns']> = [];
    const seenSpawns = new Set<string>();
    for (const s of out.spawns) {
      if (!s?.name) continue;
      const parts = splitMultiPokemonNames(s.name);
      const targets = parts.length > 0 ? parts : [s.name.trim()];
      for (const pName of targets) {
        const key = pName.toLowerCase();
        if (seenSpawns.has(key)) continue;
        seenSpawns.add(key);
        expandedSpawns.push({
          ...s,
          name: pName,
          image: parts.length > 1 ? resolveCleanPokemonSprite(pName, { isShiny: false }) : s.image
        });
      }
    }
    out.spawns = expandedSpawns;
  }

  if (Array.isArray(out.debuts) && out.debuts.length > 0) {
    const expandedDebuts: NonNullable<SpecialEventDetails['debuts']> = [];
    const seenDebuts = new Set<string>();
    for (const d of out.debuts) {
      if (!d?.name) continue;
      const parts = splitMultiPokemonNames(d.name);
      const targets = parts.length > 0 ? parts : [d.name.trim()];
      for (const pName of targets) {
        const key = pName.toLowerCase();
        if (seenDebuts.has(key)) continue;
        seenDebuts.add(key);
        expandedDebuts.push({
          ...d,
          name: pName,
          image: parts.length > 1 ? resolveCleanPokemonSprite(pName, { isShiny: false }) : d.image
        });
      }
    }
    out.debuts = expandedDebuts;
  }

  if (out.goPass && typeof out.goPass === 'object') {
    const encEntries = normalizeMultiPokemonEntries(
      Array.isArray(out.goPass.featuredEncounters) && out.goPass.featuredEncounters.length > 0
        ? out.goPass.featuredEncounters
        : out.goPass.featuredEncounter,
      Boolean(out.goPass.canBeShiny ?? true)
    );
    if (encEntries.length > 0) {
      out.goPass = {
        ...out.goPass,
        featuredEncounter: out.goPass.featuredEncounter || encEntries.map(e => e.name).join(' & '),
        featuredEncounters: encEntries
      };
    }
  }

  if (out.catchMastery && typeof out.catchMastery === 'object') {
    const cmNames = Array.isArray(out.catchMastery.featuredPokemonList) && out.catchMastery.featuredPokemonList.length > 0
      ? out.catchMastery.featuredPokemonList.flatMap(n => splitMultiPokemonNames(n))
      : splitMultiPokemonNames(out.catchMastery.featuredPokemon);
    const dedupCm = Array.from(new Set(cmNames));
    if (dedupCm.length > 0) {
      out.catchMastery = {
        ...out.catchMastery,
        featuredPokemon: out.catchMastery.featuredPokemon || dedupCm.join(' & '),
        featuredPokemonList: dedupCm
      };
    }
  }

  // 2. Normalize raids[] tiers (Gigantamax -> 'gigantamax', Super Mega -> 'super-mega') & sort descending
  if (Array.isArray(out.raids) && out.raids.length > 0) {
    const normalizedGroups: NonNullable<SpecialEventDetails['raids']> = [];

    for (const group of out.raids) {
      if (!group || !Array.isArray(group.list) || group.list.length === 0) continue;

      const expandedGroupList: typeof group.list = [];
      const seenInGroup = new Set<string>();
      for (const b of group.list) {
        if (!b?.name) continue;
        const parts = splitMultiPokemonNames(b.name);
        const targets = parts.length > 0 ? parts : [b.name.trim()];
        for (const pName of targets) {
          const key = pName.toLowerCase();
          if (seenInGroup.has(key)) continue;
          seenInGroup.add(key);
          expandedGroupList.push({
            ...b,
            name: pName,
            image: parts.length > 1 ? resolveCleanPokemonSprite(pName, { isShiny: false }) : b.image
          });
        }
      }

      const gmaxBosses = expandedGroupList.filter(b => /^(gigantamax|g-max)\s+/i.test(b?.name || ''));
      const otherBosses = expandedGroupList.filter(b => !/^(gigantamax|g-max)\s+/i.test(b?.name || ''));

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

  // Repair legacy "[object Object] Pokémon Spotlight Hour" bug in cached Czech editorial summaries
  if (out.editorialSummary?.cs && out.editorialSummary.cs.includes('[object Object]')) {
    const startDatePart = (out.start || '').slice(0, 10);
    const csDayNames = ['Nedělní', 'Pondělní', 'Úterní', 'Středeční', 'Čtvrteční', 'Páteční', 'Sobotní'];
    let dayPrefix = 'Úterní';
    const dParts = startDatePart.split('-').map(n => parseInt(n, 10));
    if (dParts.length === 3 && !dParts.some(Number.isNaN)) {
      dayPrefix = csDayNames[new Date(Date.UTC(dParts[0], dParts[1] - 1, dParts[2])).getUTCDay()] || 'Úterní';
    }
    out.editorialSummary = {
      ...out.editorialSummary,
      cs: out.editorialSummary.cs.replace(/\[object Object\]/g, dayPrefix)
    };
  }

  // Idempotent backfill for Spotlight Hour events: populate extraData.spotlight.list[], fix primary image & 4-lang localization
  const eventTypeLower = String(out.eventType || '').toLowerCase().trim();
  if (
    eventTypeLower === 'pokemon-spotlight-hour' ||
    eventTypeLower === 'spotlight-hour' ||
    out.extraData?.spotlight
  ) {
    const sp = out.extraData?.spotlight;
    const rawSpotlightName =
      (sp?.name && String(sp.name).trim()) ||
      (out.name || '').replace(/spotlight\s*hour/gi, '').trim();
    const defaultShiny = typeof sp?.canBeShiny === 'boolean' ? sp.canBeShiny : true;
    const entries = normalizeMultiPokemonEntries(
      Array.isArray(sp?.list) && sp.list.length > 0 ? sp.list : rawSpotlightName,
      defaultShiny
    );
    if (entries.length > 0) {
      const normalizedList = entries.map(e => ({
        name: e.name,
        image: resolveCleanPokemonSprite(e.name, { isShiny: false }),
        canBeShiny: e.canBeShiny
      }));
      const names = normalizedList.map(item => item.name);
      const locList = buildLocalizedPokemonListRecord(names);
      out.extraData = {
        ...(out.extraData || {}),
        spotlight: {
          name: locList.en || rawSpotlightName,
          image: normalizedList[0].image,
          canBeShiny: normalizedList.some(item => item.canBeShiny),
          bonus: sp?.bonus || out.localizedBonuses?.en?.[0] || '',
          list: normalizedList
        }
      };
      // Ensure primary card image matches the first featured Spotlight Pokémon
      if (!out.image || out.image.includes('PokeAPI/sprites') || out.image.includes('poke-ball')) {
        out.image = normalizedList[0].image;
      }
      // Repair untranslated English names in cached JA/RU/CS spotlight titles
      if (out.localizedName) {
        out.localizedName = {
          cs: `Spotlight Hour: ${locList.cs}`,
          en: `${locList.en} Spotlight Hour`,
          ja: `スポットライトアワー：${locList.ja}`,
          ru: `Час спавна: ${locList.ru}`
        };
      }
    }
  }

  // Idempotent backfill for Raid Hour / Raid Battles: expand any compound boss names
  const existingRaidBosses = out.extraData?.raidbattles?.bosses;
  if (Array.isArray(existingRaidBosses) && existingRaidBosses.length > 0) {
    const expandedBosses: typeof existingRaidBosses = [];
    const seenRaidBoss = new Set<string>();
    for (const b of existingRaidBosses) {
      if (!b?.name) continue;
      const parts = splitMultiPokemonNames(b.name);
      const targets = parts.length > 0 ? parts : [b.name.trim()];
      for (const pName of targets) {
        const key = pName.toLowerCase();
        if (seenRaidBoss.has(key)) continue;
        seenRaidBoss.add(key);
        expandedBosses.push({
          ...b,
          name: pName,
          image: resolveCleanPokemonSprite(pName, { isShiny: false })
        });
      }
    }
    if (expandedBosses.length > 0) {
      out.extraData = {
        ...(out.extraData || {}),
        raidbattles: {
          ...out.extraData!.raidbattles,
          bosses: expandedBosses
        }
      };
    }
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

  const eventType = eventTypeLower;
  if (eventType !== 'max-battles' && eventType !== 'max-mondays') {
    // Backfill lightweight summaryPreview.featuredPokemon for Spotlight / Raid Hour when full details are not attached
    if (!out.extraData?.summaryPreview?.featuredPokemon?.length) {
      const quickFeatured: Array<{ name: string; image: string; isShinyAvailable?: boolean }> = [];
      if (Array.isArray(out.extraData?.spotlight?.list) && out.extraData.spotlight.list.length > 0) {
        for (const spItem of out.extraData.spotlight.list.slice(0, 4)) {
          quickFeatured.push({
            name: spItem.name,
            image: spItem.image,
            ...(spItem.canBeShiny ? { isShinyAvailable: true } : {})
          });
        }
      } else if (Array.isArray(out.extraData?.raidbattles?.bosses) && out.extraData.raidbattles.bosses.length > 0) {
        for (const rb of out.extraData.raidbattles.bosses.slice(0, 4)) {
          quickFeatured.push({
            name: rb.name,
            image: rb.image,
            ...(rb.canBeShiny ? { isShinyAvailable: true } : {})
          });
        }
      }
      if (quickFeatured.length > 0) {
        out.extraData = {
          ...(out.extraData || {}),
          summaryPreview: {
            ...(out.extraData?.summaryPreview || { topBonuses: [] }),
            featuredPokemon: quickFeatured,
            summaryArchetype: out.summaryArchetype
          }
        };
      }
    }
    return out;
  }

  const existingBosses = Array.isArray(out.extraData?.maxbattles?.bosses)
    ? out.extraData!.maxbattles!.bosses
        .filter(
          b => b && typeof b.name === 'string' && b.name.trim() && !/^unannounced|\?+$/i.test(b.name.trim())
        )
        .flatMap(b =>
          splitMultiPokemonNames(b.name).map(cleanName => ({
            name: cleanName,
            image: resolveCleanPokemonSprite(cleanName, { isShiny: false }),
            canBeShiny: Boolean(b.canBeShiny)
          }))
        )
    : [];

  const detailBosses: Array<{ name: string; image: string; canBeShiny: boolean }> = [];
  if (details && Array.isArray(details.raids)) {
    for (const group of details.raids) {
      for (const b of group.list || []) {
        const cleanName = (b?.name || '').trim();
        if (!cleanName || /^unannounced|\?+$/i.test(cleanName)) continue;
        for (const part of splitMultiPokemonNames(cleanName)) {
          detailBosses.push({
            name: part,
            image: resolveCleanPokemonSprite(part, { isShiny: false }),
            canBeShiny: Boolean(b.canBeShiny)
          });
        }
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

  // Fallback for dedicated non-Save-The-Date max-battles events whose title names 1+ bosses
  if (mergedMap.size === 0 && !out.extraData?.isSaveTheDate) {
    const titleMatches = Array.from(
      (out.name || '').matchAll(
        /\b((?:Gigantamax|Dynamax)\s+[A-Z][a-zA-Z0-9'’.-]+(?:\s+(?:Alolan|Galarian|Hisuian|Paldean)\s+[A-Z][a-zA-Z0-9'’.-]+)?(?:\s*(?:,|&|\band\b)\s*(?:(?:Gigantamax|Dynamax)\s+)?[A-Z][a-zA-Z0-9'’.-]+)*)/g
      )
    );
    for (const m of titleMatches) {
      for (const bossName of splitMultiPokemonNames(m[1])) {
        mergedMap.set(bossName.toLowerCase(), {
          name: bossName,
          image: resolveCleanPokemonSprite(bossName, { isShiny: false }),
          canBeShiny: true
        });
      }
    }
  }

  if (mergedMap.size > 0) {
    const bossesArray = Array.from(mergedMap.values());
    out.extraData = {
      ...(out.extraData || {}),
      maxbattles: {
        bosses: bossesArray
      }
    };
    if (!out.extraData.summaryPreview?.featuredPokemon?.length) {
      out.extraData.summaryPreview = {
        ...(out.extraData.summaryPreview || { topBonuses: [] }),
        featuredPokemon: bossesArray.slice(0, 4).map(b => ({
          name: b.name,
          image: b.image,
          ...(b.canBeShiny ? { isShinyAvailable: true } : {})
        })),
        summaryArchetype: out.summaryArchetype
      };
    }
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
