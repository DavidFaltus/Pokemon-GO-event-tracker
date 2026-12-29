import fs from 'fs';
import type {
  BonusCategory,
  EventData,
  EventDaySchedule,
  EventDaySummary,
  EventScope,
  EventSummaryPreview,
  EventValueMeter,
  Language,
  PokemonStatSnapshot,
  PriorityTarget,
  SpecialEventAttack,
  SpecialEventBonus,
  SpecialEventDetails,
  SpecialEventResearch,
  SpecialEventResearchRewardItem,
  SummaryArchetype
} from '../types';
import {
  calculatePokemonCp,
  computeEncounterStats,
  extractPokemonNamesFromText,
  lookupPokemonSpecies,
  POKEBALL_FALLBACK_ICON,
  resolveCleanPokemonSprite,
  resolveLocalItemIcon
} from './pokemonStatsEngine';
import { evaluateBonusImpact } from '../meta/bonusWeights';
import { normalizeMultiPokemonEntries, splitMultiPokemonNames } from './multiPokemonUtils';
import {
  getPokedexMetaIndex,
  getPvPokeGamemasterCache,
  resolveBackendDataFile,
  type GmPokemonEntry,
  type PokedexMetaEntry
} from '../data/staticDatasetLoader';

export const ENRICHMENT_VERSION = 3;

const CPM_LEVEL_50 = 0.84029999;

// ============================================================================
// 1. Lazy Singleton Dataset Loader (100% Local, Zero Network / Zero LLM Calls)
// ============================================================================

interface RankingRow {
  name: string;
  pokedexId: number;
  slug: string;
  variantId?: string;
  types?: string[];
  attackType?: string;
  maxCp?: number;
  cpRaid100?: number;
  cpWeather100?: number;
  cpResearch100?: number;
  pveScore?: number;
  dps?: number;
  isShadow?: boolean;
  isMega?: boolean;
  isPrimal?: boolean;
}

interface EnrichmentDatasets {
  metaBySlug: Map<string, PokedexMetaEntry>;
  metaByDex: Map<number, PokedexMetaEntry>;
  gmBySpeciesId: Map<string, GmPokemonEntry>;
  gmByDex: Map<number, GmPokemonEntry[]>;
  rankingsByDex: Map<number, RankingRow[]>;
  topAttackersByType: Map<string, string[]>;
  moveTypeByName: Map<string, string>;
}

let cachedDatasets: EnrichmentDatasets | null = null;

function readJsonSafe<T>(fileName: string): T | null {
  const filePath = resolveBackendDataFile(fileName);
  if (!filePath) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function capitalizeType(t: string): string {
  const clean = (t || '').trim().toLowerCase();
  if (!clean || clean === 'none') return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function loadEnrichmentDatasets(): EnrichmentDatasets {
  if (cachedDatasets) return cachedDatasets;

  const metaBySlug = new Map<string, PokedexMetaEntry>();
  const metaByDex = new Map<number, PokedexMetaEntry>();
  const gmBySpeciesId = new Map<string, GmPokemonEntry>();
  const gmByDex = new Map<number, GmPokemonEntry[]>();
  const rankingsByDex = new Map<number, RankingRow[]>();
  const topAttackersByType = new Map<string, string[]>();
  const moveTypeByName = new Map<string, string>();

  // 1. Unified Meta Index (1,024 species) — shared cached loader
  const rawMeta = getPokedexMetaIndex();
  if (rawMeta && typeof rawMeta === 'object') {
    for (const [slug, entry] of Object.entries(rawMeta)) {
      if (!entry || typeof entry.dexId !== 'number') continue;
      const cleanSlug = slug.toLowerCase().trim();
      metaBySlug.set(cleanSlug, entry);
      metaBySlug.set(cleanSlug.replace(/-/g, '_'), entry);
      if (!metaByDex.has(entry.dexId)) {
        metaByDex.set(entry.dexId, entry);
      }
    }
  }

  // 2. PvPoke Gamemaster (1,753 forms + family evolution graph + moves) — shared cached loader
  const rawGm = getPvPokeGamemasterCache();
  if (rawGm?.pokemon && Array.isArray(rawGm.pokemon)) {
    for (const p of rawGm.pokemon) {
      if (!p || !p.speciesId || typeof p.dex !== 'number') continue;
      const id = p.speciesId.toLowerCase().trim();
      gmBySpeciesId.set(id, p);
      if (!gmByDex.has(p.dex)) gmByDex.set(p.dex, []);
      gmByDex.get(p.dex)!.push(p);
    }
  }
  if (rawGm?.moves && Array.isArray(rawGm.moves)) {
    for (const m of rawGm.moves) {
      if (!m?.name || !m?.type) continue;
      const typeCap = capitalizeType(m.type);
      if (!typeCap) continue;
      moveTypeByName.set(m.name.toLowerCase().trim(), typeCap);
      if (m.moveId) {
        moveTypeByName.set(m.moveId.toLowerCase().trim(), typeCap);
      }
    }
  }

  // 3. PvE Moves Registry (373 moves, overrides/extends move types)
  const rawMoves = readJsonSafe<{ moves?: Record<string, { id?: string; name?: string; type?: string }> }>(
    'pveMovesRegistry.json'
  );
  if (rawMoves?.moves && typeof rawMoves.moves === 'object') {
    for (const m of Object.values(rawMoves.moves)) {
      if (!m?.name || !m?.type) continue;
      const typeCap = capitalizeType(m.type);
      if (!typeCap) continue;
      moveTypeByName.set(m.name.toLowerCase().trim(), typeCap);
      if (m.id) moveTypeByName.set(m.id.toLowerCase().trim(), typeCap);
    }
  }

  // 4. PvE Rankings (6,673 variants — maxCp, pveScore, dps, top released attackers by type)
  const rawRankings = readJsonSafe<RankingRow[]>('pokemonRankings.json');
  if (Array.isArray(rawRankings)) {
    const UNRELEASED_COUNTER_RE =
      /\b(?:zen mode|eternamax|ultra necrozma|ash greninja|calyrex|koraidon|miraidon|terapagos|pecharunt|flutter mane|roaring moon|great tusk|iron valiant|iron bundle|iron hands|iron moth|iron jugulis|iron treads|iron thorns|scream tail|brute bonnet|slither wing|sandy shocks|walking wake|iron leaves|gouging fire|raging bolt|iron boulder|iron crown)\b/i;
    const RELEASED_SHADOW_LEGENDARY_DEX = new Set<number>([
      144, 145, 146, 150, 243, 244, 245, 249, 250, 377, 378, 379, 380, 381, 382, 383,
      483, 484, 485, 486, 487, 488, 643, 645
    ]);
    const isReleasedRankingRow = (row: RankingRow): boolean => {
      const name = String(row.name || '');
      if (UNRELEASED_COUNTER_RE.test(name)) return false;
      if (row.isShadow) {
        if (/galarian/i.test(name)) return false;
        if (row.pokedexId >= 810) return false;
        if (row.pokedexId >= 638 && row.pokedexId <= 809 && !RELEASED_SHADOW_LEGENDARY_DEX.has(row.pokedexId)) {
          return false;
        }
      }
      return true;
    };

    const byAttackType = new Map<string, RankingRow[]>();
    for (const row of rawRankings) {
      if (!row || typeof row.pokedexId !== 'number') continue;
      if (!rankingsByDex.has(row.pokedexId)) rankingsByDex.set(row.pokedexId, []);
      rankingsByDex.get(row.pokedexId)!.push(row);

      if (row.attackType && typeof row.dps === 'number' && isReleasedRankingRow(row)) {
        const t = capitalizeType(row.attackType);
        if (t) {
          if (!byAttackType.has(t)) byAttackType.set(t, []);
          byAttackType.get(t)!.push(row);
        }
      }
    }

    for (const [typeName, rows] of byAttackType.entries()) {
      rows.sort((a, b) => (b.pveScore || b.dps || 0) - (a.pveScore || a.dps || 0));
      const seenDex = new Set<number>();
      const topNames: string[] = [];
      for (const r of rows) {
        if (seenDex.has(r.pokedexId)) continue;
        seenDex.add(r.pokedexId);
        topNames.push(r.name);
        if (topNames.length >= 4) break;
      }
      topAttackersByType.set(typeName, topNames);
    }
  }

  cachedDatasets = {
    metaBySlug,
    metaByDex,
    gmBySpeciesId,
    gmByDex,
    rankingsByDex,
    topAttackersByType,
    moveTypeByName
  };
  return cachedDatasets;
}

// ============================================================================
// 2. Type Effectiveness & Raid Counter Computation (Zero Circular Deps)
// ============================================================================

// Exact Pokémon GO multiplicative type chart (1.6 SE, 0.625 NVE, 0.390625 Immunity/Double NVE)
const POGO_TYPE_CHART: Record<string, Record<string, number>> = {
  Normal:   { Rock: 0.625, Ghost: 0.390625, Steel: 0.625 },
  Fire:     { Fire: 0.625, Water: 0.625, Grass: 1.6, Ice: 1.6, Bug: 1.6, Rock: 0.625, Dragon: 0.625, Steel: 1.6 },
  Water:    { Fire: 1.6, Water: 0.625, Grass: 0.625, Ground: 1.6, Rock: 1.6, Dragon: 0.625 },
  Grass:    { Fire: 0.625, Water: 1.6, Grass: 0.625, Poison: 0.625, Ground: 1.6, Flying: 0.625, Bug: 0.625, Rock: 1.6, Dragon: 0.625, Steel: 0.625 },
  Electric: { Water: 1.6, Grass: 0.625, Electric: 0.625, Ground: 0.390625, Flying: 1.6, Dragon: 0.625 },
  Ice:      { Fire: 0.625, Water: 0.625, Grass: 1.6, Ice: 0.625, Ground: 1.6, Flying: 1.6, Dragon: 1.6, Steel: 0.625 },
  Fighting: { Normal: 1.6, Ice: 1.6, Poison: 0.625, Flying: 0.625, Psychic: 0.625, Bug: 0.625, Rock: 1.6, Ghost: 0.390625, Dark: 1.6, Steel: 1.6, Fairy: 0.625 },
  Poison:   { Grass: 1.6, Poison: 0.625, Ground: 0.625, Rock: 0.625, Ghost: 0.625, Steel: 0.390625, Fairy: 1.6 },
  Ground:   { Fire: 1.6, Electric: 1.6, Grass: 0.625, Poison: 1.6, Flying: 0.390625, Bug: 0.625, Rock: 1.6, Steel: 1.6 },
  Flying:   { Grass: 1.6, Electric: 0.625, Fighting: 1.6, Bug: 1.6, Rock: 0.625, Steel: 0.625 },
  Psychic:  { Fighting: 1.6, Poison: 1.6, Psychic: 0.625, Dark: 0.390625, Steel: 0.625 },
  Bug:      { Fire: 0.625, Grass: 1.6, Fighting: 0.625, Poison: 0.625, Flying: 0.625, Psychic: 1.6, Ghost: 0.625, Dark: 1.6, Steel: 0.625, Fairy: 0.625 },
  Rock:     { Fire: 1.6, Ice: 1.6, Fighting: 0.625, Ground: 0.625, Flying: 1.6, Bug: 1.6, Steel: 0.625 },
  Ghost:    { Normal: 0.390625, Psychic: 1.6, Ghost: 1.6, Dark: 0.625 },
  Dragon:   { Dragon: 1.6, Steel: 0.625, Fairy: 0.390625 },
  Dark:     { Fighting: 0.625, Psychic: 1.6, Ghost: 1.6, Dark: 0.625, Fairy: 0.625 },
  Steel:    { Fire: 0.625, Water: 0.625, Electric: 0.625, Ice: 1.6, Rock: 1.6, Steel: 0.625, Fairy: 1.6 },
  Fairy:    { Fire: 0.625, Fighting: 1.6, Poison: 0.625, Dragon: 1.6, Dark: 1.6, Steel: 0.625 }
};

function computeWeaknesses(types: string[]): string[] {
  const defenderTypes = Array.from(new Set(types.map(capitalizeType).filter(Boolean)));
  if (defenderTypes.length === 0) return [];
  const results: Array<{ type: string; mult: number }> = [];
  for (const [atkType, matchups] of Object.entries(POGO_TYPE_CHART)) {
    let mult = 1.0;
    for (const defType of defenderTypes) {
      mult *= matchups[defType] ?? 1.0;
    }
    if (mult >= 1.5) {
      results.push({ type: atkType, mult });
    }
  }
  return results.sort((a, b) => b.mult - a.mult).map(r => r.type);
}

function computeRaidDifficultySnapshot(
  tierRaw: string,
  types: string[],
  datasets: EnrichmentDatasets
): { tier: string; players: string; topCounters?: string[] } {
  const tier = (tierRaw || '5').toLowerCase().trim();
  let diffTier = 'trio';
  let players = '3-5';

  if (tier === '1' || tier === 'shadow-1') {
    diffTier = 'solo';
    players = '1';
  } else if (tier === '3' || tier === 'shadow-3') {
    diffTier = 'solo';
    players = '1-2';
  } else if (tier === 'mega' || tier === '4') {
    diffTier = 'duo';
    players = '2-3';
  } else if (tier === '5') {
    diffTier = 'trio';
    players = '3-5';
  } else if (tier === 'shadow-5') {
    diffTier = 'group';
    players = '4-6';
  } else if (tier === '6' || tier === 'primal' || tier === 'super-mega') {
    diffTier = 'hard-group';
    players = '5-8';
  } else if (tier === 'gigantamax' || tier === 'gmax' || tier === 'g-max') {
    diffTier = 'hard-group';
    players = '8+';
  } else if (tier === 'dynamax' || tier === 'max') {
    diffTier = 'duo';
    players = '2-4';
  }

  const weaknesses = computeWeaknesses(types);
  const topCounters: string[] = [];
  const seen = new Set<string>();
  for (const wType of weaknesses.slice(0, 2)) {
    const attackers = datasets.topAttackersByType.get(wType) || [];
    for (const name of attackers) {
      if (!seen.has(name)) {
        seen.add(name);
        topCounters.push(name);
        if (topCounters.length >= 2) break;
      }
    }
    if (topCounters.length >= 2) break;
  }

  return {
    tier: diffTier,
    players,
    ...(topCounters.length > 0 ? { topCounters } : {})
  };
}

// ============================================================================
// 3. Family-Aware Pokémon Stat Snapshot Resolution
// ============================================================================

function detectFormAndCostume(rawName: string): {
  formBadge?: PokemonStatSnapshot['formBadge'];
  costumeLabel?: string;
} {
  const trimmed = (rawName || '').trim();
  const lower = trimmed.toLowerCase();

  if (/^(?:gigantamax|g-max)\s+/i.test(lower)) {
    return { formBadge: 'gigantamax' };
  }
  if (/^dynamax\s+/i.test(lower)) {
    return { formBadge: 'dynamax' };
  }
  if (/^primal\s+/i.test(lower) || /\(primal\)/i.test(lower)) {
    return { formBadge: 'primal' };
  }
  if (/^mega\s+/i.test(lower) || /\(mega/i.test(lower)) {
    return { formBadge: 'mega' };
  }
  if (/^shadow\s+/i.test(lower) || /\(shadow\)/i.test(lower)) {
    return { formBadge: 'shadow' };
  }

  // Costume patterns
  const wearingMatch = trimmed.match(/\bwearing\s+(?:a\s+|an\s+)?(.+)$/i);
  if (wearingMatch) {
    return { formBadge: 'costume', costumeLabel: wearingMatch[1].trim() };
  }
  const withCostumeMatch = trimmed.match(
    /\bwith\s+(?:a\s+|an\s+)?([^()]*(?:hat|cap|ribbon|scarf|crown|bow|glasses|shirt|attire|outfit|costume|visor|flower)[^()]*)$/i
  );
  if (withCostumeMatch) {
    return { formBadge: 'costume', costumeLabel: withCostumeMatch[1].trim() };
  }
  if (/^armored\s+/i.test(lower)) {
    return { formBadge: 'costume', costumeLabel: 'Armored' };
  }
  if (/^clone\s+/i.test(lower)) {
    return { formBadge: 'costume', costumeLabel: 'Clone' };
  }
  if (/^(?:sun|moon)\s+crown\s+/i.test(lower)) {
    const crownMatch = trimmed.match(/^((?:sun|moon)\s+crown)/i);
    return { formBadge: 'costume', costumeLabel: crownMatch ? crownMatch[1] : 'Crown' };
  }
  if (/\b(?:party[- ]hat|costume|holiday|festive|detective|sunglasses)\b/i.test(lower)) {
    return { formBadge: 'costume', costumeLabel: 'Costume' };
  }

  if (/\b(alolan|galarian|hisuian|paldean)\b/i.test(lower)) {
    return { formBadge: 'regional' };
  }

  return {};
}

function collectFamilyDescendantIds(
  startSpeciesId: string,
  datasets: EnrichmentDatasets
): Array<{ speciesId: string; speciesName: string; dex: number; isEvolution: boolean }> {
  const results: Array<{ speciesId: string; speciesName: string; dex: number; isEvolution: boolean }> = [];
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: startSpeciesId.toLowerCase(), depth: 0 }];

  while (queue.length > 0 && results.length < 14) {
    const { id, depth } = queue.shift()!;
    if (!id || visited.has(id)) continue;
    visited.add(id);

    const gm = datasets.gmBySpeciesId.get(id);
    if (!gm) continue;

    results.push({
      speciesId: gm.speciesId,
      speciesName: gm.speciesName,
      dex: gm.dex,
      isEvolution: depth > 0
    });

    if (depth < 3 && Array.isArray(gm.family?.evolutions)) {
      for (const evoId of gm.family!.evolutions) {
        const cleanEvo = String(evoId || '').toLowerCase().trim();
        if (cleanEvo && !visited.has(cleanEvo)) {
          queue.push({ id: cleanEvo, depth: depth + 1 });
        }
      }
    }
  }

  return results;
}

function scoreToPveTier(typeRank: number, score: number): 'S' | 'A' | 'B' | 'C' {
  if (typeRank <= 5 || score >= 85) return 'S';
  if (typeRank <= 15 || score >= 70) return 'A';
  if (typeRank <= 30 || score >= 55) return 'B';
  return 'C';
}

function lookupMetaForSpecies(
  speciesId: string,
  dex: number,
  datasets: EnrichmentDatasets
): PokedexMetaEntry | null {
  const cleanId = speciesId
    .toLowerCase()
    .replace(/_shadow$/, '')
    .replace(/_mega(?:_[xy])?$/, '')
    .replace(/_primal$/, '')
    .trim();

  const hyphen = cleanId.replace(/_/g, '-');
  const baseNoRegion = hyphen.replace(/-(alolan|galarian|hisuian|paldean|origin|altered|therian|incarnate|defense|attack|speed)$/, '');

  return (
    datasets.metaBySlug.get(hyphen) ||
    datasets.metaBySlug.get(cleanId) ||
    datasets.metaBySlug.get(baseNoRegion) ||
    datasets.metaByDex.get(dex) ||
    null
  );
}

export type PokemonEncounterContext = 'debut' | 'wild' | 'raid' | 'egg' | 'research' | 'go-pass' | 'attack';

/**
 * Resolves a comprehensive, language-neutral `PokemonStatSnapshot` for any Pokémon name
 * using local PvPoke Gamemaster (`family.evolutions`), `pokedexMetaIndex.json`,
 * `pokemonRankings.json`, and `pokemonStatsEngine`.
 */
export function resolvePokemonStatSnapshot(
  rawName: string,
  context: PokemonEncounterContext,
  options?: {
    raidTier?: string;
    isDebut?: boolean;
    isShinyDebut?: boolean;
  }
): PokemonStatSnapshot | null {
  if (!rawName || typeof rawName !== 'string' || !rawName.trim()) return null;

  const datasets = loadEnrichmentDatasets();
  const computed = computeEncounterStats(rawName);
  const combatSpecies = lookupPokemonSpecies(rawName, { forCatchStats: false });
  const catchSpecies = lookupPokemonSpecies(rawName, { forCatchStats: true }) || combatSpecies;

  if (!computed && !catchSpecies) return null;

  const dexId = computed?.dex || catchSpecies!.dex;
  const types = computed?.types?.length ? [...computed.types] : catchSpecies?.types ? [...catchSpecies.types] : [];
  const { formBadge, costumeLabel } = detectFormAndCostume(rawName);

  // Context-matched Hundo CP
  const hundoCp: NonNullable<PokemonStatSnapshot['hundoCp']> = {};
  if (context === 'raid' && computed) {
    hundoCp.l20 = computed.lv20MaxCp;
    hundoCp.l25 = computed.lv25MaxCp;
  } else if (context === 'egg' && computed) {
    hundoCp.l20 = computed.lv20MaxCp;
  } else if (context === 'research' && computed) {
    hundoCp.l15 = computed.lv15MaxCp;
  } else if (catchSpecies) {
    const rankRows = datasets.rankingsByDex.get(dexId) || [];
    const baseRow =
      rankRows.find(r => !r.isMega && !r.isPrimal && !r.isShadow) || rankRows[0];
    const l50 =
      baseRow?.maxCp ||
      calculatePokemonCp(catchSpecies.baseStats, 15, 15, 15, CPM_LEVEL_50);
    hundoCp.l50 = l50;
  }

  // Family-aware PvE & PvP resolution (inspects species itself AND descendant evolutions!)
  const startId = (combatSpecies || catchSpecies)?.speciesId || '';
  const familyNodes = startId
    ? collectFamilyDescendantIds(startId, datasets)
    : [{ speciesId: '', speciesName: rawName, dex: dexId, isEvolution: false }];

  // If the form is a Mega/Primal/Regional whose gamemaster entry had no evolutions,
  // also check the catch species (e.g. Mega Glalie -> Glalie)
  if (catchSpecies && catchSpecies.speciesId !== startId) {
    const extraNodes = collectFamilyDescendantIds(catchSpecies.speciesId, datasets);
    const seenIds = new Set(familyNodes.map(n => n.speciesId));
    for (const n of extraNodes) {
      if (!seenIds.has(n.speciesId)) {
        familyNodes.push(n);
        seenIds.add(n.speciesId);
      }
    }
  }

  let bestPve: PokemonStatSnapshot['pve'] | undefined;
  let bestPveScoreRank = Number.MAX_SAFE_INTEGER;

  let bestPvp: PokemonStatSnapshot['pvp'] | undefined;
  let bestPvpEffectiveRank = Number.MAX_SAFE_INTEGER;

  for (const node of familyNodes) {
    const meta = lookupMetaForSpecies(node.speciesId, node.dex, datasets);
    if (!meta) continue;

    // PvE evaluation
    if (meta.pve) {
      const topTypeRank = meta.pve.typeRanks?.[0] || meta.pve.typeRank;
      const typeRank = topTypeRank?.rank || 999;
      const score = meta.pve.score || 0;
      const tier = scoreToPveTier(typeRank, score);
      const dps = meta.pve.dps;
      const typeName = topTypeRank?.type || types[0] || 'Normal';

      if (tier === 'S' || tier === 'A') {
        // Prefer lower typeRank, break ties with higher score
        const composite = typeRank * 100 - score;
        if (composite < bestPveScoreRank) {
          bestPveScoreRank = composite;
          bestPve = {
            tier,
            type: typeName,
            typeRank,
            ...(typeof dps === 'number' ? { dps } : {}),
            ...(node.isEvolution ? { evolvedFrom: node.speciesName.replace(/\s*\([^)]*\)\s*/g, '').trim() } : {})
          };
        }
      }
    }

    // PvP evaluation across GL / UL / ML / LC
    if (meta.pvp) {
      const leagueChecks: Array<{ key: 'great' | 'ultra' | 'master' | 'little'; code: 'GL' | 'UL' | 'ML' | 'LC'; maxRank: number; penalty: number }> = [
        { key: 'great', code: 'GL', maxRank: 100, penalty: 0 },
        { key: 'ultra', code: 'UL', maxRank: 100, penalty: 2 },
        { key: 'master', code: 'ML', maxRank: 80, penalty: 4 },
        { key: 'little', code: 'LC', maxRank: 25, penalty: 30 }
      ];

      for (const lc of leagueChecks) {
        const entry = meta.pvp[lc.key];
        if (!entry || typeof entry.rank !== 'number' || entry.rank > lc.maxRank) continue;
        const effectiveRank = entry.rank + lc.penalty;
        if (effectiveRank < bestPvpEffectiveRank) {
          bestPvpEffectiveRank = effectiveRank;
          bestPvp = {
            league: lc.code,
            rank: entry.rank,
            score: Math.round((entry.score || 0) * 10) / 10,
            ...(entry.isShadow ? { isShadow: true } : {}),
            ...(node.isEvolution ? { evolvedFrom: node.speciesName.replace(/\s*\([^)]*\)\s*/g, '').trim() } : {})
          };
        }
      }
    }
  }

  const snapshot: PokemonStatSnapshot = {
    dexId,
    types,
    shinyImage: computed?.shinyArtworkUrl || resolveCleanPokemonSprite(rawName, { isShiny: true }),
    ...(formBadge ? { formBadge } : {}),
    ...(costumeLabel ? { costumeLabel } : {}),
    ...(options?.isDebut ? { isDebut: true } : {}),
    ...(options?.isShinyDebut ? { isShinyDebut: true } : {}),
    ...(Object.keys(hundoCp).length > 0 ? { hundoCp } : {}),
    ...(bestPve ? { pve: bestPve } : {}),
    ...(bestPvp ? { pvp: bestPvp } : {})
  };

  if (context === 'raid' && options?.raidTier) {
    snapshot.raidDifficulty = computeRaidDifficultySnapshot(options.raidTier, types, datasets);
  }

  return snapshot;
}

// ============================================================================
// 4. Deterministic Bonus Categorizer, Value Badge & Local SVG Mapper
// ============================================================================

const SHORT_LABEL_BY_CATEGORY: Record<BonusCategory, Record<Language, string>> = {
  stardust: { cs: 'Stardust', en: 'Stardust', ja: 'ほしのすな', ru: 'Звёздная пыль' },
  xp: { cs: 'XP bonus', en: 'Bonus XP', ja: 'XPボーナス', ru: 'Бонус XP' },
  candy: { cs: 'Candy', en: 'Candy', ja: 'アメ', ru: 'Конфеты' },
  xl_candy: { cs: 'Candy XL', en: 'Candy XL', ja: 'アメXL', ru: 'Конфеты XL' },
  hatch: { cs: 'Líhnutí vajec', en: 'Hatch Dist.', ja: 'タマゴふか', ru: 'Инкубаторы' },
  raid_pass: { cs: 'Raid Passy', en: 'Raid Passes', ja: 'レイドパス', ru: 'Рейд-пассы' },
  lure: { cs: 'Lure Moduly', en: 'Lure Modules', ja: 'ルアー効果', ru: 'Приманки' },
  incense: { cs: 'Kadidlo', en: 'Incense', ja: 'おこう効果', ru: 'Благовоние' },
  shiny: { cs: 'Shiny šance', en: 'Shiny Odds', ja: '色違い確率', ru: 'Шанс Shiny' },
  trade: { cs: 'Výměny / Lucky', en: 'Trades / Lucky', ja: '交換・キラ', ru: 'Обмен / Lucky' },
  rocket: { cs: 'Team GO Rocket', en: 'GO Rocket', ja: 'GOロケット団', ru: 'Команда Rocket' },
  move: { cs: 'Speciální útok', en: 'Featured Move', ja: '特別なわざ', ru: 'Особая атака' },
  ticket: { cs: 'Ticket / GO Pass', en: 'Ticket / Pass', ja: 'チケット特典', ru: 'Билет / Pass' },
  general: { cs: 'Event bonus', en: 'Event Bonus', ja: 'イベント特典', ru: 'Бонус события' }
};

function extractValueBadge(textEn: string, category: BonusCategory): string | undefined {
  const t = textEn || '';
  const lower = t.toLowerCase();

  // Hatch distance fractions
  if (/\b1\/4\b|quarter/i.test(t)) return '¼';
  if (/\b1\/3\b|one-third/i.test(t)) return '⅓';
  if (/\b1\/2\b|half|halved/i.test(t)) return '½';

  // Guaranteed Lucky limit (e.g. "limit to 55")
  const luckyLimit = t.match(/lucky[^0-9]{0,24}(\d{2,3})/i);
  if (luckyLimit) return `Lucky ${luckyLimit[1]}`;

  // Remote Raid limit (e.g. "increased to 20")
  const remoteLimit = t.match(/remote\s+raid[^0-9]{0,24}(\d{1,3})/i);
  if (remoteLimit) return `${remoteLimit[1]} Remote`;

  // Multipliers (1.5×, 2×, 3×, 4×, 5×, 7×)
  const multMatch = t.match(/(\d+(?:[.,]\d+)?)\s*[×x](?![a-z0-9])/i);
  if (multMatch) {
    return `${multMatch[1].replace(',', '.')}×`;
  }
  if (/\btriple\b/i.test(lower)) return '3×';
  if (/\bdouble\b/i.test(lower)) return '2×';

  // Free Raid Passes per day ("up to six free Raid Passes", "additional free Raid Pass")
  if (category === 'raid_pass') {
    const wordNums: Record<string, number> = {
      one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10
    };
    const passCountMatch = lower.match(/(?:up to|additional)\s+(\d+|one|two|three|four|five|six|seven|eight|ten)\b/);
    if (passCountMatch) {
      const raw = passCountMatch[1];
      const num = /^\d+$/.test(raw) ? raw : String(wordNums[raw] || 1);
      return `+${num}`;
    }
    return '+1';
  }

  // Duration ("3-hour", "2 hour", "30 minutes")
  const hourMatch = lower.match(/(\d+)\s*[- ]?hours?\b/);
  if (hourMatch) return `${hourMatch[1]}h`;

  // Explicit bonus XP/Stardust numeric values (e.g. "3,000 additional XP", "2,027 Stardust")
  const bigNum = t.match(/\b(\d{1,3},\d{3})\b/);
  if (bigNum) return `+${bigNum[1]}`;

  // Frustration TM
  if (lower.includes('frustration')) return 'TM';

  // Boosted Shiny
  if (category === 'shiny') return '✨+';

  // Gifts limit (e.g. "Open up to 40")
  const giftNum = lower.match(/up to\s+(\d+)\b.*gifts?/);
  if (giftNum) return `${giftNum[1]} Gifts`;

  return undefined;
}

function classifyBonusCategory(textEn: string, textCs?: string): {
  category: BonusCategory;
  iconAsset: string;
} {
  const lower = `${textEn || ''} ${textCs || ''}`.toLowerCase();

  if (lower.includes('frustration') || lower.includes('rocket') || lower.includes('balloon') || lower.includes('balón')) {
    return {
      category: 'rocket',
      iconAsset: lower.includes('frustration') ? '/images/items/charged-tm.svg' : '/images/items/shadow-badge.svg'
    };
  }
  if (lower.includes('candy xl') || lower.includes('xl candy') || lower.includes('xl bonbón')) {
    return { category: 'xl_candy', iconAsset: '/images/items/candy-xl.svg' };
  }
  if (lower.includes('raid pass') || lower.includes('remote raid')) {
    return { category: 'raid_pass', iconAsset: '/images/items/premium-battle-pass.svg' };
  }
  if (lower.includes('hatch') || lower.includes('incubator') || lower.includes('egg distance') || lower.includes('líhnutí') || lower.includes('inkubátor')) {
    return { category: 'hatch', iconAsset: '/images/items/super-incubator.svg' };
  }
  if (lower.includes('lure') || lower.includes('přímank') || lower.includes('modul')) {
    return { category: 'lure', iconAsset: '/images/items/lure-module.svg' };
  }
  if (lower.includes('incense') || lower.includes('kadidl')) {
    return { category: 'incense', iconAsset: '/images/items/incense.svg' };
  }
  if (lower.includes('shiny') || lower.includes('leskl')) {
    return { category: 'shiny', iconAsset: '/images/items/shiny-sparkle.svg' };
  }
  if (lower.includes('lucky') || lower.includes('trade') || lower.includes('výměn')) {
    return { category: 'trade', iconAsset: '/images/items/trade-badge.svg' };
  }
  if (lower.includes('stardust') || lower.includes('hvězdný prach')) {
    return { category: 'stardust', iconAsset: '/images/items/stardust.svg' };
  }
  if (lower.includes('candy') || lower.includes('bonbón')) {
    return { category: 'candy', iconAsset: '/images/items/rare-candy.svg' };
  }
  if (lower.includes('featured attack') || lower.includes('exclusive move') || lower.includes('speciální útok')) {
    return { category: 'move', iconAsset: '/images/items/charged-tm.svg' };
  }
  if (/\bxp\b/.test(lower) || lower.includes('experience') || lower.includes('zkušenost')) {
    return { category: 'xp', iconAsset: '/images/items/xp-badge.svg' };
  }
  if (lower.includes('go pass') || lower.includes('ticket') || lower.includes('vstupenk')) {
    return { category: 'ticket', iconAsset: '/images/items/ticket-pass.svg' };
  }

  return {
    category: 'general',
    iconAsset: resolveLocalItemIcon(textEn) || '/images/items/poke-ball.svg'
  };
}

function buildCompactShortLabel(
  textEn: string,
  category: BonusCategory,
  existing?: Record<Language, string>
): Record<Language, string> {
  if (existing?.cs && existing?.en && existing?.ja && existing?.ru) {
    return existing;
  }
  const lower = (textEn || '').toLowerCase();

  // Specific high-value sub-labels
  if (category === 'stardust' && lower.includes('catch')) {
    return { cs: 'Stardust za chytání', en: 'Catch Stardust', ja: '捕獲ほしのすな', ru: 'Пыль за поимку' };
  }
  if (category === 'stardust' && lower.includes('gift')) {
    return { cs: 'Stardust z dárků', en: 'Gift Stardust', ja: 'ギフトほしのすな', ru: 'Пыль из подарков' };
  }
  if (category === 'candy' && lower.includes('catch')) {
    return { cs: 'Candy za chytání', en: 'Catch Candy', ja: '捕獲アメ', ru: 'Конфеты за поимку' };
  }
  if (category === 'candy' && lower.includes('hatch')) {
    return { cs: 'Candy z vajec', en: 'Hatch Candy', ja: 'ふかアメ', ru: 'Конфеты из яиц' };
  }
  if (category === 'candy' && lower.includes('transfer')) {
    return { cs: 'Candy za transfer', en: 'Transfer Candy', ja: '博士送りアメ', ru: 'Конфеты за перенос' };
  }
  if (category === 'xp' && lower.includes('raid')) {
    return { cs: 'XP z raidů', en: 'Raid XP', ja: 'レイドXP', ru: 'XP за рейды' };
  }
  if (category === 'xp' && lower.includes('catch')) {
    return { cs: 'XP za chytání', en: 'Catch XP', ja: '捕獲XP', ru: 'XP за поимку' };
  }
  if (category === 'xp' && lower.includes('friendship')) {
    return { cs: 'XP z přátelství', en: 'Friendship XP', ja: 'フレンドXP', ru: 'XP за дружбу' };
  }
  if (category === 'raid_pass' && lower.includes('remote')) {
    return { cs: 'Limit Remote Raidů', en: 'Remote Raid Limit', ja: 'リモート上限', ru: 'Лимит Remote-рейдов' };
  }
  if (category === 'rocket' && lower.includes('frustration')) {
    return { cs: 'Smazat Frustration', en: 'TM Frustration', ja: 'やつあたり消去', ru: 'Снять Frustration' };
  }
  if (category === 'trade' && lower.includes('lucky')) {
    return { cs: 'Garantovaný Lucky', en: 'Guaranteed Lucky', ja: 'キラ確定上限', ru: 'Гарант. Lucky' };
  }

  return SHORT_LABEL_BY_CATEGORY[category];
}

export function enrichBonusItem(
  bonus: SpecialEventBonus,
  defaultTier: 'free' | 'ticket' | 'deluxe' = 'free',
  rawContextLine?: string
): SpecialEventBonus {
  const en = bonus.text?.en || bonus.text?.cs || '';
  const cs = bonus.text?.cs || en;
  const combined = `${en} ${cs} ${rawContextLine || ''}`.toLowerCase();

  const { category: detectedCategory, iconAsset: detectedIcon } = classifyBonusCategory(en, cs);
  const category = bonus.category || detectedCategory;
  const iconAsset = bonus.iconAsset || detectedIcon;
  const valueBadge = bonus.valueBadge || extractValueBadge(en, category);

  let tier: 'free' | 'ticket' | 'deluxe' = bonus.tier || defaultTier;
  if (combined.includes('deluxe')) {
    tier = 'deluxe';
  } else if (
    combined.includes('paid ticket') ||
    combined.includes('ticket-exclusive') ||
    combined.includes('ticket only') ||
    combined.includes('placeného lístku')
  ) {
    tier = 'ticket';
  }

  const shortLabel = buildCompactShortLabel(en, category, bonus.shortLabel);

  return {
    ...bonus,
    category,
    iconAsset,
    ...(valueBadge ? { valueBadge } : {}),
    shortLabel,
    tier
  };
}

// ============================================================================
// 5. Research Multi-Reward Splitter & Featured Attack Enricher
// ============================================================================

const NOISE_REWARD_SEGMENTS_RE = /^(?:and\s+more|more|other\s+rewards?|encounters?|various|items?)$/i;

export function enrichResearchItem(item: SpecialEventResearch): SpecialEventResearch {
  const rawReward = (item.reward || '').trim();
  const rewardItems: SpecialEventResearchRewardItem[] = [];
  const seenNames = new Set<string>();

  // If Gemini v2 or caller already provided clean rewardItems, enrich each; otherwise split rawReward
  const rawSegments: string[] =
    Array.isArray(item.rewardItems) && item.rewardItems.length > 0
      ? item.rewardItems.map(r => r.name)
      : rawReward
          .replace(/\bencounters?\s+with\b/gi, '')
          .replace(/\band\s+more\b/gi, '')
          .split(/\s*(?:,|\/|\bor\b|\band\b)\s*/i)
          .map(s => s.replace(/\bencounters?\b/gi, '').trim())
          .filter(s => s.length >= 2 && !NOISE_REWARD_SEGMENTS_RE.test(s));

  const addPokemonReward = (name: string) => {
    const key = name.toLowerCase().trim();
    if (!key || seenNames.has(key)) return;
    seenNames.add(key);
    const computed = computeEncounterStats(name);
    const meta = resolvePokemonStatSnapshot(name, 'research') || undefined;
    rewardItems.push({
      name: name.trim(),
      kind: 'pokemon',
      image: resolveCleanPokemonSprite(name, { isShiny: false }),
      isShinyAvailable: Boolean(item.isShinyAvailable),
      ...(computed ? { l15MaxCp: computed.lv15MaxCp } : {}),
      ...(meta ? { meta } : {})
    });
  };

  const addItemReward = (name: string, icon: string) => {
    const key = `item:${name.toLowerCase().trim()}`;
    if (!name.trim() || seenNames.has(key)) return;
    seenNames.add(key);
    rewardItems.push({
      name: name.trim(),
      kind: 'item',
      image: icon
    });
  };

  for (const seg of rawSegments) {
    const cleanSeg = seg.trim();
    if (!cleanSeg) continue;

    // 1. Direct Pokémon species lookup (handles forms & costumes like "Galarian Mr. Mime", "Party-hat Squirtle")
    const directSpecies = lookupPokemonSpecies(cleanSeg, { forCatchStats: true });
    const itemIcon = resolveLocalItemIcon(cleanSeg);

    if (directSpecies && !itemIcon) {
      addPokemonReward(cleanSeg);
      continue;
    }

    // 2. Check if segment mentions a Pokémon name inside a descriptive phrase
    const mentioned = extractPokemonNamesFromText(cleanSeg, 3);
    if (mentioned.length > 0 && !/^(?:rare candy|candy|stardust|xp|incubator|star piece|battle pass|lucky egg)/i.test(cleanSeg)) {
      for (const m of mentioned) {
        addPokemonReward(m);
      }
      continue;
    }

    // 3. Item reward -> local SVG
    if (itemIcon) {
      addItemReward(cleanSeg, itemIcon);
    } else if (directSpecies) {
      addPokemonReward(cleanSeg);
    }
  }

  // Fallback if splitting yielded nothing
  if (rewardItems.length === 0 && rawReward) {
    const fallbackIcon = resolveLocalItemIcon(rawReward) || POKEBALL_FALLBACK_ICON;
    addItemReward(rawReward, fallbackIcon);
  }

  // Prefer primary Pokémon reward image over generic Poké Ball fallback
  const primaryPokemon = rewardItems.find(r => r.kind === 'pokemon');
  const primaryReward = primaryPokemon || rewardItems[0];
  const needsBetterImage =
    !item.image ||
    item.image.includes('poke-ball.png') ||
    item.image === POKEBALL_FALLBACK_ICON;

  return {
    ...item,
    image: needsBetterImage && primaryReward ? primaryReward.image : item.image || POKEBALL_FALLBACK_ICON,
    rewardItems,
    ...(primaryPokemon?.meta ? { meta: primaryPokemon.meta } : {})
  };
}

export function enrichFeaturedAttack(
  att: SpecialEventAttack,
  isNonEvolvingFn: (pokemonName: string, moveName?: string) => boolean
): SpecialEventAttack {
  const datasets = loadEnrichmentDatasets();
  const cleanMoveKey = (att.moveName || '')
    .toLowerCase()
    .replace(/[+*]+$/g, '')
    .trim();

  const moveType = att.moveType || datasets.moveTypeByName.get(cleanMoveKey);
  const pokemonImage = att.pokemonImage || resolveCleanPokemonSprite(att.pokemonName, { isShiny: false });

  let acquisition: SpecialEventAttack['acquisition'] = att.acquisition;
  if (!acquisition) {
    if (/\+$/.test((att.moveName || '').trim()) || /^mega\s+/i.test((att.pokemonName || '').trim())) {
      acquisition = 'super-max';
    } else if (isNonEvolvingFn(att.pokemonName, att.moveName)) {
      acquisition = 'catch';
    } else {
      acquisition = 'evolve';
    }
  }

  return {
    ...att,
    ...(moveType ? { moveType } : {}),
    pokemonImage,
    acquisition
  };
}

// ============================================================================
// 6. Archetype, Scope, Priority Targets, Value Meter & Summary Preview
// ============================================================================

export function inferSummaryArchetype(
  event?: Pick<EventData, 'eventID' | 'name' | 'eventType'>,
  details?: SpecialEventDetails
): SummaryArchetype {
  const eventType = (event?.eventType || '').toLowerCase().trim();
  const identity = `${event?.eventID || ''} ${details?.eventID || ''} ${event?.name || ''}`.toLowerCase();

  if (eventType === 'team-go-rocket' || identity.includes('rocket') || identity.includes('taken-over')) {
    return 'rocket';
  }
  if (eventType === 'community-day') {
    const isMultiFeatureCd =
      (details?.spawns?.length || 0) >= 4 ||
      (details?.daySchedules?.length || 0) >= 2 ||
      identity.includes('december');
    return isMultiFeatureCd ? 'festival' : 'single-feature';
  }
  if (eventType === 'pokemon-spotlight-hour') {
    return (details?.spawns?.length || 0) >= 4 ? 'festival' : 'single-feature';
  }
  if (
    eventType === 'raid-day' ||
    eventType === 'raid-hour' ||
    eventType === 'raid-battles' ||
    eventType === 'max-battles' ||
    eventType === 'max-mondays'
  ) {
    return 'raid-max';
  }
  if (
    eventType === 'hatch-day' ||
    eventType === 'research-day' ||
    eventType === 'catch-mastery' ||
    eventType === 'research' ||
    identity.includes('hatch-day') ||
    identity.includes('catch-mastery') ||
    identity.includes('research-day')
  ) {
    return 'hatch-research';
  }
  if (
    eventType === 'go-fest' ||
    eventType === 'pokemon-go-tour' ||
    eventType === 'go-wild-area' ||
    identity.includes('go-fest') ||
    identity.includes('go-tour') ||
    identity.includes('wild-area') ||
    identity.includes('city-safari')
  ) {
    return 'festival';
  }
  if (
    eventType === 'season' ||
    eventType === 'go-pass' ||
    eventType === 'go-battle-league' ||
    eventType === 'choose-your-path'
  ) {
    return 'seasonal-mini';
  }

  // Multi-feature general events: promote to 'festival' when ≥2 distinct Pokémon pools exist
  const poolCount =
    ((details?.spawns?.length || 0) > 0 ? 1 : 0) +
    ((details?.raids?.length || 0) > 0 ? 1 : 0) +
    ((details?.eggs?.length || 0) > 0 ? 1 : 0) +
    ((details?.debuts?.length || 0) > 0 ? 1 : 0);

  return poolCount >= 2 ? 'festival' : 'seasonal-mini';
}

export function inferEventScope(
  event?: Pick<EventData, 'eventID' | 'name' | 'eventType'>,
  details?: SpecialEventDetails
): EventScope {
  if (details?.scope?.type) {
    return details.scope;
  }

  const corpus = [
    event?.name || '',
    details?.localizedName?.en || '',
    details?.editorialSummary?.en || '',
    ...(details?.bonuses || []).map(b => b.text?.en || ''),
    ...(details?.research || []).map(r => r.task?.en || '')
  ].join(' ');
  const lower = corpus.toLowerCase();

  let type: EventScope['type'] = 'global';
  const regions: string[] = [];

  if (
    /\bin-person\b|\bon-site\b|\bcity safari\b/i.test(lower) ||
    /jakarta|los angeles|kaohsiung|osaka|madrid|new york|sendai|fukuoka/i.test(lower)
  ) {
    type = 'in-person';
    const cities = corpus.match(/\b(Jakarta|Los Angeles|Kaohsiung|Osaka|Madrid|New York|Sendai|Fukuoka|Melbourne|Rio de Janeiro|Buenos Aires|Santiago)\b/gi);
    if (cities) {
      for (const c of Array.from(new Set(cities.map(x => x.trim())))) {
        regions.push(c);
      }
    }
  } else if (
    /\bsouthern hemisphere\b|\bnorthern hemisphere\b|\bselected regions\b|\bavailable in\s+[A-Z]/i.test(corpus)
  ) {
    type = 'regional';
    if (/southern hemisphere/i.test(lower)) regions.push('Southern Hemisphere');
    if (/northern hemisphere/i.test(lower)) regions.push('Northern Hemisphere');
  }

  let ticketMode: EventScope['ticketMode'] = 'free';
  if (
    details?.paidTicket ||
    /\bgo pass deluxe\b|\bpaid timed research\b|\bpaid ticket\b|\bticket-exclusive\b/i.test(lower)
  ) {
    ticketMode = 'optional-ticket';
  }

  return {
    type,
    ...(regions.length > 0 ? { regions } : {}),
    ticketMode
  };
}

interface TargetCandidate {
  name: string;
  image: string;
  isShinyAvailable: boolean;
  source: PriorityTarget['source'];
  meta: PokemonStatSnapshot;
  score: number;
  reasonTag: PriorityTarget['reasonTag'];
}

function pickReasonTag(
  source: PriorityTarget['source'],
  meta: PokemonStatSnapshot,
  hasFeaturedAttack: boolean
): PriorityTarget['reasonTag'] {
  if (meta.isShinyDebut) return 'shiny-debut';
  if (meta.isDebut || source === 'debut') return 'debut';
  if (hasFeaturedAttack || source === 'attack') return 'legacy-move';
  if (meta.pve && (meta.pve.tier === 'S' || meta.pve.typeRank <= 10) && !meta.formBadge) return 'pve-top';
  if (meta.pvp && meta.pvp.rank <= 40) return 'pvp-top';
  if (meta.formBadge === 'costume') return 'costume';
  if (meta.pve) return 'pve-top';
  if (meta.pvp) return 'pvp-top';
  return 'xl-farm';
}

function scoreTargetCandidate(
  source: PriorityTarget['source'],
  meta: PokemonStatSnapshot,
  isShinyAvailable: boolean,
  hasFeaturedAttack: boolean
): number {
  let score = 0;
  if (meta.isShinyDebut) score += 7;
  else if (meta.isDebut || source === 'debut') score += 6;
  if (hasFeaturedAttack || source === 'attack') score += 5;

  if (meta.pve) {
    if (meta.pve.tier === 'S') score += 5;
    else if (meta.pve.tier === 'A') score += 3;
    else score += 1;
  }
  if (meta.pvp) {
    if (meta.pvp.rank <= 25) score += 5;
    else if (meta.pvp.rank <= 60) score += 3;
    else score += 1;
  }

  if (meta.formBadge === 'gigantamax' || meta.formBadge === 'primal' || meta.formBadge === 'mega') {
    score += 3;
  } else if (meta.formBadge === 'costume' || meta.formBadge === 'shadow') {
    score += 2;
  }

  if (source === 'raid' || source === 'go-pass') score += 1;
  if (isShinyAvailable) score += 1;

  return score;
}

function clampMeter(val: number): 0 | 1 | 2 | 3 {
  if (val >= 3) return 3;
  if (val === 2) return 2;
  if (val === 1) return 1;
  return 0;
}

/**
 * Deterministic, zero-LLM-cost enrichment of `SpecialEventDetails`:
 * - Enriches every Pokémon across `debuts`, `spawns`, `raids`, `eggs`, `research`, `featuredAttacks`, `goPass`
 *   with family-aware `PokemonStatSnapshot` (PvP/PvE ranks, Hundo CP, types, raid difficulty & counters).
 * - Categorizes all bonuses with `valueBadge`, `shortLabel` (4 langs), `iconAsset` (`/images/items/*.svg`), `tier`.
 * - Splits multi-Pokémon research rewards into `rewardItems[]`.
 * - Computes language-neutral `priorityTargets` (Top 3-4), `valueMeter`, `summaryArchetype`, `scope`,
 *   and backfills empty `highlights.pveTopPicks` / `pvpTopPicks`.
 */
export function enrichSpecialEventDetails(
  details: SpecialEventDetails,
  event?: Pick<EventData, 'eventID' | 'name' | 'eventType'> & { start?: string | null; end?: string | null },
  options?: {
    isNonEvolvingFn?: (pokemonName: string, moveName?: string) => boolean;
  }
): SpecialEventDetails {
  if (!details || typeof details !== 'object') return details;

  const isNonEvolving = options?.isNonEvolvingFn || (() => false);
  const out: SpecialEventDetails = { ...details };

  const attackSpeciesSet = new Set<string>(
    (out.featuredAttacks || []).map(a => a.pokemonName.toLowerCase().trim())
  );

  // 1. Enrich Bonuses (main, paidTicket, goPass milestones) — include localizedBonuses context so "(GO Pass Deluxe)" is preserved
  if (Array.isArray(out.bonuses)) {
    const locEn = Array.isArray(out.localizedBonuses?.en) ? out.localizedBonuses!.en : [];
    const locCs = Array.isArray(out.localizedBonuses?.cs) ? out.localizedBonuses!.cs : [];
    out.bonuses = out.bonuses.map((b, idx) => {
      const ctx = `${locEn[idx] || ''} ${locCs[idx] || ''}`.trim();
      return enrichBonusItem(b, 'free', ctx);
    });
  }
  if (out.paidTicket?.bonuses && Array.isArray(out.paidTicket.bonuses)) {
    out.paidTicket = {
      ...out.paidTicket,
      bonuses: out.paidTicket.bonuses.map(b => enrichBonusItem(b, 'ticket'))
    };
  }
  if (out.goPass?.milestones && Array.isArray(out.goPass.milestones)) {
    out.goPass = {
      ...out.goPass,
      milestones: out.goPass.milestones.map(b => enrichBonusItem(b, 'free'))
    };
  }

  // 2. Enrich Debuts
  if (Array.isArray(out.debuts)) {
    out.debuts = out.debuts.map(d => {
      const isShinyDebut = d.debutKind === 'shiny' || /\bshiny\b/i.test(`${d.name} ${d.description?.en || ''}`);
      const meta = resolvePokemonStatSnapshot(d.name, 'debut', { isDebut: true, isShinyDebut }) || undefined;
      return {
        ...d,
        image: d.image || resolveCleanPokemonSprite(d.name, { isShiny: false }),
        ...(meta ? { meta } : {})
      };
    });
  }

  // 3. Enrich Wild Spawns
  if (Array.isArray(out.spawns)) {
    out.spawns = out.spawns.map(s => {
      const meta = resolvePokemonStatSnapshot(s.name, 'wild') || undefined;
      const isHighPriority =
        Boolean(s.isHighPriority) ||
        Boolean(meta?.pve && (meta.pve.tier === 'S' || meta.pve.tier === 'A')) ||
        Boolean(meta?.pvp && meta.pvp.rank <= 50) ||
        Boolean(meta?.formBadge === 'costume');
      return {
        ...s,
        isHighPriority,
        ...(meta ? { meta } : {})
      };
    });
  }

  // 4. Enrich Raids
  if (Array.isArray(out.raids)) {
    out.raids = out.raids.map(group => ({
      ...group,
      list: Array.isArray(group.list)
        ? group.list.map(boss => {
            const meta = resolvePokemonStatSnapshot(boss.name, 'raid', { raidTier: group.tier }) || undefined;
            return {
              ...boss,
              ...(meta ? { meta } : {})
            };
          })
        : []
    }));
  }

  // 5. Enrich Eggs
  if (Array.isArray(out.eggs)) {
    out.eggs = out.eggs.map(group => ({
      ...group,
      contents: Array.isArray(group.contents)
        ? group.contents.map(egg => {
            const meta = resolvePokemonStatSnapshot(egg.name, 'egg') || undefined;
            return {
              ...egg,
              ...(meta ? { meta } : {})
            };
          })
        : []
    }));
  }

  // 6. Enrich Research (multi-reward splitter + L15 Hundo CP + local item SVG)
  if (Array.isArray(out.research)) {
    out.research = out.research.map(r => enrichResearchItem(r));
  }

  // 7. Enrich Featured Attacks (moveType + pokemonImage + acquisition)
  if (Array.isArray(out.featuredAttacks)) {
    out.featuredAttacks = out.featuredAttacks.map(att => enrichFeaturedAttack(att, isNonEvolving));
  }

  // 7b. Enrich or synthesize Day Schedules for multi-day repeated-window / multi-program events
  const WEEKDAY_SHORT: Record<Language, string[]> = {
    cs: ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    ja: ['日', '月', '火', '水', '木', '金', '土'],
    ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
  };
  const buildDefaultDayLabel = (dayIndex: number, dateIso: string): Record<Language, string> => {
    const parts = dateIso.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const wd = d.getUTCDay();
      const dayNum = parts[2];
      const monthNum = parts[1];
      return {
        cs: `Den ${dayIndex} (${WEEKDAY_SHORT.cs[wd]} ${dayNum}. ${monthNum}.)`,
        en: `Day ${dayIndex} (${WEEKDAY_SHORT.en[wd]} ${monthNum}/${dayNum})`,
        ja: `${dayIndex}日目（${monthNum}/${dayNum} ${WEEKDAY_SHORT.ja[wd]}）`,
        ru: `День ${dayIndex} (${WEEKDAY_SHORT.ru[wd]} ${dayNum}.${monthNum}.)`
      };
    }
    return {
      cs: `Den ${dayIndex}`,
      en: `Day ${dayIndex}`,
      ja: `${dayIndex}日目`,
      ru: `День ${dayIndex}`
    };
  };

  if (Array.isArray(out.daySchedules) && out.daySchedules.length >= 2) {
    out.daySchedules = out.daySchedules.map((day, idx): EventDaySchedule => {
      const dayIndex = typeof day.dayIndex === 'number' && day.dayIndex >= 1 ? day.dayIndex : idx + 1;
      const dateStr = (day.date || '').slice(0, 10);
      return {
        ...day,
        dayIndex,
        date: dateStr,
        label: day.label && day.label.en ? day.label : buildDefaultDayLabel(dayIndex, dateStr),
        ...(Array.isArray(day.spawns) && day.spawns.length > 0
          ? {
              spawns: day.spawns.map(s => {
                const meta = resolvePokemonStatSnapshot(s.name, 'wild') || undefined;
                return {
                  ...s,
                  image: s.image || resolveCleanPokemonSprite(s.name, { isShiny: false }),
                  isShinyAvailable: s.isShinyAvailable !== false,
                  isHighPriority:
                    Boolean(s.isHighPriority) ||
                    Boolean(meta?.pve && (meta.pve.tier === 'S' || meta.pve.tier === 'A')) ||
                    Boolean(meta?.pvp && meta.pvp.rank <= 50),
                  ...(meta ? { meta } : {})
                };
              })
            }
          : {}),
        ...(Array.isArray(day.raids) && day.raids.length > 0
          ? {
              raids: day.raids.map(group => ({
                ...group,
                list: Array.isArray(group.list)
                  ? group.list.map(boss => {
                      const meta = resolvePokemonStatSnapshot(boss.name, 'raid', { raidTier: group.tier }) || undefined;
                      return {
                        ...boss,
                        image: boss.image || resolveCleanPokemonSprite(boss.name, { isShiny: false }),
                        ...(meta ? { meta } : {})
                      };
                    })
                  : []
              }))
            }
          : {}),
        ...(Array.isArray(day.eggs) && day.eggs.length > 0
          ? {
              eggs: day.eggs.map(group => ({
                ...group,
                contents: Array.isArray(group.contents)
                  ? group.contents.map(egg => {
                      const meta = resolvePokemonStatSnapshot(egg.name, 'egg') || undefined;
                      return {
                        ...egg,
                        image: egg.image || resolveCleanPokemonSprite(egg.name, { isShiny: false }),
                        ...(meta ? { meta } : {})
                      };
                    })
                  : []
              }))
            }
          : {}),
        ...(Array.isArray(day.bonuses) && day.bonuses.length > 0
          ? { bonuses: day.bonuses.map(b => enrichBonusItem(b, 'free')) }
          : {}),
        ...(Array.isArray(day.featuredAttacks) && day.featuredAttacks.length > 0
          ? { featuredAttacks: day.featuredAttacks.map(att => enrichFeaturedAttack(att, isNonEvolving)) }
          : {})
      };
    });
  } else if (event?.start && event?.end) {
    const et = (event.eventType || '').toLowerCase();
    const idName = `${event.eventID || ''} ${event.name || ''}`.toLowerCase();
    const isSplittableArchetype =
      et === 'community-day' ||
      et === 'go-fest' ||
      et === 'pokemon-go-tour' ||
      et === 'go-wild-area' ||
      idName.includes('community day') ||
      idName.includes('go fest') ||
      idName.includes('go tour') ||
      idName.includes('wild area');

    const startDatePart = event.start.slice(0, 10);
    const endDatePart = event.end.slice(0, 10);
    const startTimePart = event.start.slice(11, 16);
    const endTimePart = event.end.slice(11, 16);
    const startMs = Date.parse(`${startDatePart}T00:00:00Z`);
    const endMs = Date.parse(`${endDatePart}T00:00:00Z`);
    const spanDays =
      !Number.isNaN(startMs) && !Number.isNaN(endMs)
        ? Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1
        : 1;

    if (isSplittableArchetype && spanDays >= 2 && spanDays <= 3) {
      const synthDays: EventDaySchedule[] = [];
      for (let dIdx = 0; dIdx < spanDays; dIdx++) {
        const dObj = new Date(startMs + dIdx * 24 * 60 * 60 * 1000);
        const dateIso = dObj.toISOString().slice(0, 10);
        synthDays.push({
          dayIndex: dIdx + 1,
          date: dateIso,
          ...(startTimePart ? { startTime: startTimePart } : {}),
          ...(endTimePart ? { endTime: endTimePart } : {}),
          label: buildDefaultDayLabel(dIdx + 1, dateIso)
        });
      }
      out.daySchedules = synthDays;
    }
  }

  // 8. Collect ALL candidates for Priority Targets, Value Meter & Meta Picks
  const candidatesByDex = new Map<string, TargetCandidate>();
  const shinySpeciesSeen = new Set<string>();
  let debutCount = (out.debuts || []).length;

  const registerCandidate = (
    name: string,
    image: string,
    isShinyAvailable: boolean,
    source: PriorityTarget['source'],
    meta?: PokemonStatSnapshot
  ) => {
    if (!name || !meta) return;
    const dedupeKey = `${meta.dexId}:${meta.formBadge || 'base'}:${(meta.costumeLabel || '').toLowerCase()}`;
    if (isShinyAvailable) shinySpeciesSeen.add(`${meta.dexId}:${meta.formBadge || 'base'}`);

    const hasAttack =
      attackSpeciesSet.has(name.toLowerCase().trim()) ||
      (meta.pve?.evolvedFrom ? attackSpeciesSet.has(meta.pve.evolvedFrom.toLowerCase()) : false);
    const score = scoreTargetCandidate(source, meta, isShinyAvailable, hasAttack);
    const reasonTag = pickReasonTag(source, meta, hasAttack);

    const existing = candidatesByDex.get(dedupeKey);
    if (!existing || score > existing.score) {
      candidatesByDex.set(dedupeKey, {
        name,
        image: image || resolveCleanPokemonSprite(name, { isShiny: false }),
        isShinyAvailable: Boolean(existing?.isShinyAvailable || isShinyAvailable),
        source,
        meta,
        score,
        reasonTag
      });
    } else if (isShinyAvailable && !existing.isShinyAvailable) {
      existing.isShinyAvailable = true;
    }
  };

  for (const d of out.debuts || []) {
    registerCandidate(d.name, d.image, Boolean(d.meta?.isShinyDebut), 'debut', d.meta);
  }
  for (const att of out.featuredAttacks || []) {
    const meta = resolvePokemonStatSnapshot(att.pokemonName, 'attack') || undefined;
    registerCandidate(att.pokemonName, att.pokemonImage || resolveCleanPokemonSprite(att.pokemonName), false, 'attack', meta);
  }
  for (const group of out.raids || []) {
    for (const boss of group.list || []) {
      registerCandidate(boss.name, boss.image, Boolean(boss.canBeShiny), 'raid', boss.meta);
    }
  }
  for (const s of out.spawns || []) {
    registerCandidate(s.name, s.image, Boolean(s.isShinyAvailable), 'wild', s.meta);
  }
  for (const group of out.eggs || []) {
    for (const egg of group.contents || []) {
      registerCandidate(egg.name, egg.image, Boolean(egg.isShinyAvailable), 'egg', egg.meta);
    }
  }
  for (const r of out.research || []) {
    for (const ri of r.rewardItems || []) {
      if (ri.kind === 'pokemon') {
        registerCandidate(ri.name, ri.image, Boolean(ri.isShinyAvailable), 'research', ri.meta);
      }
    }
  }

  // GO Pass featured encounter(s) & ranks
  const goPassEncounters = normalizeMultiPokemonEntries(
    Array.isArray(out.goPass?.featuredEncounters) && out.goPass!.featuredEncounters!.length > 0
      ? out.goPass!.featuredEncounters
      : out.goPass?.featuredEncounter,
    Boolean(out.goPass?.canBeShiny ?? true)
  );
  for (const gpEnc of goPassEncounters) {
    const gpMeta = resolvePokemonStatSnapshot(gpEnc.name, 'go-pass') || undefined;
    registerCandidate(
      gpEnc.name,
      resolveCleanPokemonSprite(gpEnc.name, { isShiny: false }),
      gpEnc.canBeShiny,
      'go-pass',
      gpMeta
    );
  }
  for (const rank of out.goPass?.ranks || []) {
    for (const rew of [rank.freeReward, rank.deluxeReward]) {
      if (!rew?.name) continue;
      const gpMeta = resolvePokemonStatSnapshot(rew.name, 'go-pass') || undefined;
      if (gpMeta) {
        registerCandidate(rew.name, rew.image || resolveCleanPokemonSprite(rew.name), false, 'go-pass', gpMeta);
      }
    }
  }

  // Catch Mastery featured Pokémon list
  const catchMasteryNames =
    Array.isArray(out.catchMastery?.featuredPokemonList) && out.catchMastery!.featuredPokemonList!.length > 0
      ? out.catchMastery!.featuredPokemonList!.flatMap(n => splitMultiPokemonNames(n))
      : splitMultiPokemonNames(out.catchMastery?.featuredPokemon);
  for (const cmName of catchMasteryNames) {
    const cmMeta = resolvePokemonStatSnapshot(cmName, 'wild') || undefined;
    registerCandidate(
      cmName,
      resolveCleanPokemonSprite(cmName, { isShiny: false }),
      Boolean(out.catchMastery?.shinyRateBoosted ?? true),
      'wild',
      cmMeta
    );
  }

  // Rescue fallback for legacy cached GO Pass / special events with 0 structured Pokémon pools
  // (e.g. go-pass-december-2026 mentioning Kyurem only in editorialSummary)
  if (candidatesByDex.size === 0 && out.editorialSummary?.en) {
    const mentioned = extractPokemonNamesFromText(out.editorialSummary.en, 3);
    const mentionsShiny = /\bshiny\b/i.test(out.editorialSummary.en);
    const rescueSource: PriorityTarget['source'] =
      (event?.eventType || '').toLowerCase() === 'go-pass' ? 'go-pass' : 'wild';
    for (const pName of mentioned) {
      const meta = resolvePokemonStatSnapshot(pName, rescueSource) || undefined;
      if (meta) {
        registerCandidate(pName, resolveCleanPokemonSprite(pName, { isShiny: false }), mentionsShiny, rescueSource, meta);
      }
    }
  }

  // Count shiny debuts mentioned in editorialSummary when debuts[] is empty (legacy caches)
  if (debutCount === 0 && out.editorialSummary?.en) {
    if (/\b(?:shiny\s+debut|debut\s+of\s+shiny|brand-new\s+costumed|for\s+the\s+first\s+time)\b/i.test(out.editorialSummary.en)) {
      debutCount = 1;
    }
  }

  const sortedCandidates = Array.from(candidatesByDex.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });

  const priorityTargets: PriorityTarget[] = sortedCandidates.slice(0, 4).map(c => ({
    name: c.name,
    image: c.image,
    isShinyAvailable: c.isShinyAvailable,
    source: c.source,
    reasonTag: c.reasonTag,
    meta: c.meta
  }));

  // 9. Compute Deterministic Value Meter (0..3 per axis)
  const allBonuses = [
    ...(out.bonuses || []),
    ...(out.paidTicket?.bonuses || []),
    ...(out.goPass?.milestones || [])
  ];

  let farmWeightTotal = 0;
  let hasBoostedShinyBonus = false;
  for (const b of allBonuses) {
    const evalRes = evaluateBonusImpact(b.text?.en || '', b.text?.cs || '');
    if (b.category === 'shiny') hasBoostedShinyBonus = true;
    if (['stardust', 'xp', 'candy', 'xl_candy', 'hatch', 'raid_pass', 'trade'].includes(b.category || '')) {
      farmWeightTotal += Math.max(evalRes.weight, b.valueBadge ? 1 : 0);
    } else {
      farmWeightTotal += evalRes.weight;
    }
  }

  const topPveCount = sortedCandidates.filter(c => c.meta.pve && (c.meta.pve.tier === 'S' || c.meta.pve.tier === 'A')).length;
  const hasSTierPve = sortedCandidates.some(c => c.meta.pve?.tier === 'S');
  const topPvpCount = sortedCandidates.filter(c => c.meta.pvp && c.meta.pvp.rank <= 50).length;
  const hasTop20Pvp = sortedCandidates.some(c => c.meta.pvp && c.meta.pvp.rank <= 20);

  const shinyCount = shinySpeciesSeen.size;
  const shinyScore = clampMeter(
    (debutCount > 0 ? 1 : 0) +
      (hasBoostedShinyBonus ? 2 : shinyCount >= 6 ? 2 : shinyCount >= 1 ? 1 : 0)
  );
  const pveScore = clampMeter(
    hasSTierPve ? (topPveCount >= 2 ? 3 : 2) : topPveCount >= 2 ? 2 : topPveCount >= 1 ? 1 : 0
  );
  const pvpScore = clampMeter(
    hasTop20Pvp ? (topPvpCount >= 2 ? 3 : 2) : topPvpCount >= 2 ? 2 : topPvpCount >= 1 ? 1 : 0
  );
  const farmScore = clampMeter(
    farmWeightTotal >= 5 ? 3 : farmWeightTotal >= 3 ? 2 : farmWeightTotal >= 1 ? 1 : 0
  );

  const valueMeter: EventValueMeter = {
    shinyScore,
    pvpScore,
    pveScore,
    farmScore,
    shinyCount,
    debutCount
  };

  // 10. Backfill Highlights (preserve existing sanitized mustDoBonuses, backfill empty PvE/PvP picks)
  const existingHighlights = out.highlights;
  const pvePicks =
    existingHighlights?.pveTopPicks && existingHighlights.pveTopPicks.length > 0
      ? existingHighlights.pveTopPicks
      : sortedCandidates
          .filter(c => c.meta.pve && (c.meta.pve.tier === 'S' || c.meta.pve.tier === 'A'))
          .slice(0, 5)
          .map(c => {
            const pve = c.meta.pve!;
            const evoHint = pve.evolvedFrom ? `${pve.evolvedFrom} - ` : '';
            return `${c.name} (${evoHint}${pve.tier}-Tier ${pve.type} #${pve.typeRank})`;
          });

  const pvpPicks =
    existingHighlights?.pvpTopPicks && existingHighlights.pvpTopPicks.length > 0
      ? existingHighlights.pvpTopPicks
      : sortedCandidates
          .filter(c => c.meta.pvp && c.meta.pvp.rank <= 60)
          .slice(0, 5)
          .map(c => {
            const pvp = c.meta.pvp!;
            const evoHint = pvp.evolvedFrom ? `${pvp.evolvedFrom} - ` : '';
            return `${c.name} (${evoHint}${pvp.league} #${pvp.rank})`;
          });

  const mustDoBonuses =
    existingHighlights?.mustDoBonuses && existingHighlights.mustDoBonuses.length > 0
      ? existingHighlights.mustDoBonuses
      : allBonuses
          .map(b => evaluateBonusImpact(b.text?.en || '', b.text?.cs || ''))
          .filter(res => res.weight > 0)
          .map(res => res.highlightCs)
          .slice(0, 6);

  const combinedScore = pveScore + pvpScore + farmScore + (debutCount > 0 ? 2 : 0) + ((out.featuredAttacks?.length || 0) > 0 ? 1 : 0);
  let grindScore: 'S' | 'A' | 'B' | 'C' = existingHighlights?.grindScore || 'C';
  if (!existingHighlights?.grindScore || grindScore === 'C') {
    if (combinedScore >= 6) grindScore = 'S';
    else if (combinedScore >= 4) grindScore = 'A';
    else if (combinedScore >= 2) grindScore = 'B';
    else grindScore = 'C';
  }

  out.highlights = {
    pveTopPicks: pvePicks,
    pvpTopPicks: pvpPicks,
    mustDoBonuses,
    grindScore,
    priorityTargets,
    valueMeter
  };

  out.summaryArchetype = out.summaryArchetype || inferSummaryArchetype(event, out);
  out.scope = inferEventScope(event, out);
  out.enrichmentVersion = ENRICHMENT_VERSION;

  return out;
}

/**
 * Projects a compact `EventSummaryPreview` onto `EventData.extraData.summaryPreview`
 * so feed cards (`events.json`) can display Pokémon miniatures + top bonus chips
 * without needing to fetch full `event-details.json`.
 */
export function buildEventSummaryPreview(
  event: EventData,
  details?: SpecialEventDetails | null
): EventSummaryPreview | null {
  if (!details) return null;

  const archetype = details.summaryArchetype || inferSummaryArchetype(event, details);
  const scope = details.scope || inferEventScope(event, details);

  const featuredPokemon: EventSummaryPreview['featuredPokemon'] = [];
  const seen = new Set<string>();

  const pushPokemon = (name: string, image: string, isShinyAvailable?: boolean, badge?: string) => {
    const key = (name || '').toLowerCase().trim();
    if (!key || seen.has(key) || featuredPokemon.length >= 4) return;
    seen.add(key);
    featuredPokemon.push({
      name,
      image: image || resolveCleanPokemonSprite(name, { isShiny: false }),
      ...(isShinyAvailable ? { isShinyAvailable: true } : {}),
      ...(badge ? { badge } : {})
    });
  };

  for (const t of details.highlights?.priorityTargets || []) {
    const badge =
      t.reasonTag === 'shiny-debut'
        ? 'NEW ✨'
        : t.reasonTag === 'debut'
          ? 'NEW'
          : t.meta.pve?.tier === 'S'
            ? `S ${t.meta.pve.type}`
            : t.meta.pvp && t.meta.pvp.rank <= 30
              ? `${t.meta.pvp.league} #${t.meta.pvp.rank}`
              : t.reasonTag === 'legacy-move'
                ? 'MOVE'
                : t.meta.formBadge === 'costume'
                  ? 'COSTUME'
                  : undefined;
    pushPokemon(t.name, t.image, t.isShinyAvailable, badge);
  }

  // Fallback to raw pools if priorityTargets has < 4 entries
  if (featuredPokemon.length < 4) {
    for (const group of details.raids || []) {
      for (const b of group.list || []) {
        pushPokemon(b.name, b.image, b.canBeShiny);
      }
    }
    for (const s of details.spawns || []) {
      pushPokemon(s.name, s.image, s.isShinyAvailable);
    }
    for (const group of details.eggs || []) {
      for (const e of group.contents || []) {
        pushPokemon(e.name, e.image, e.isShinyAvailable);
      }
    }
  }

  const allBonuses = [
    ...(details.bonuses || []),
    ...(details.paidTicket?.bonuses || [])
  ];
  const scoredBonuses = allBonuses
    .map(b => {
      const isPaidOrDeluxe = b.tier === 'deluxe' || b.tier === 'ticket';
      return {
        bonus: b,
        isPaidOrDeluxe,
        weight: evaluateBonusImpact(b.text?.en || '', b.text?.cs || '').weight + (b.valueBadge ? 1 : 0)
      };
    })
    .sort((a, b) => {
      // Always prefer FREE bonuses ahead of GO Pass Deluxe / Paid Ticket bonuses on feed cards
      if (a.isPaidOrDeluxe !== b.isPaidOrDeluxe) return a.isPaidOrDeluxe ? 1 : -1;
      return b.weight - a.weight;
    });

  const topBonuses: EventSummaryPreview['topBonuses'] = [];
  const seenCat = new Set<string>();
  for (const { bonus } of scoredBonuses) {
    const key = `${bonus.category || 'general'}:${bonus.valueBadge || ''}`;
    if (seenCat.has(key)) continue;
    seenCat.add(key);
    topBonuses.push({
      ...(bonus.valueBadge ? { valueBadge: bonus.valueBadge } : {}),
      ...(bonus.iconAsset ? { iconAsset: bonus.iconAsset } : {}),
      ...(bonus.shortLabel ? { shortLabel: bonus.shortLabel } : {}),
      ...(bonus.category ? { category: bonus.category } : {}),
      ...(bonus.tier ? { tier: bonus.tier } : {})
    });
    if (topBonuses.length >= 2) break;
  }

  // Project lightweight per-day summaries when multi-day daySchedules exist
  const daySummaries: EventDaySummary[] | undefined =
    Array.isArray(details.daySchedules) && details.daySchedules.length >= 2
      ? details.daySchedules.map((day, idx) => {
          const dayMons: EventDaySummary['featuredPokemon'] = [];
          const daySeen = new Set<string>();
          const pushDayMon = (name: string, image?: string, isShinyAvailable?: boolean) => {
            const k = (name || '').toLowerCase().trim();
            if (!k || daySeen.has(k) || dayMons.length >= 3) return;
            daySeen.add(k);
            dayMons.push({
              name,
              image: image || resolveCleanPokemonSprite(name, { isShiny: false }),
              ...(isShinyAvailable ? { isShinyAvailable: true } : {})
            });
          };
          for (const g of day.raids || []) {
            for (const b of g.list || []) pushDayMon(b.name, b.image, b.canBeShiny);
          }
          for (const s of day.spawns || []) {
            pushDayMon(s.name, s.image, s.isShinyAvailable);
          }
          for (const a of day.featuredAttacks || []) {
            pushDayMon(a.pokemonName, a.pokemonImage, false);
          }
          for (const g of day.eggs || []) {
            for (const e of g.contents || []) pushDayMon(e.name, e.image, e.isShinyAvailable);
          }
          if (dayMons.length === 0) {
            featuredPokemon.slice(0, 3).forEach(m => pushDayMon(m.name, m.image, m.isShinyAvailable));
          }
          return {
            dayIndex: day.dayIndex || idx + 1,
            date: day.date,
            ...(day.startTime ? { startTime: day.startTime } : {}),
            ...(day.endTime ? { endTime: day.endTime } : {}),
            ...(day.label ? { label: day.label } : {}),
            featuredPokemon: dayMons
          };
        })
      : undefined;

  // Numeric grind score (0..100) derived from valueMeter
  const vm = details.highlights?.valueMeter;
  const grindScore = vm
    ? Math.min(100, Math.round(((vm.shinyScore + vm.pvpScore + vm.pveScore + vm.farmScore) / 12) * 100))
    : undefined;

  if (featuredPokemon.length === 0 && topBonuses.length === 0) {
    return null;
  }

  return {
    featuredPokemon,
    topBonuses,
    ...(typeof grindScore === 'number' ? { grindScore } : {}),
    scopeType: scope.type,
    summaryArchetype: archetype,
    ...(daySummaries && daySummaries.length >= 2 ? { daySummaries } : {})
  };
}
