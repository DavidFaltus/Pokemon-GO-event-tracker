/**
 * generateRankings.ts — Build-time PvE ranking data generator
 *
 * 100% Clean Open-Source Pipeline:
 * 1. Reads Pokémon GO base stats, types, forms, and move pools from PvPoke `gamemaster.json` (MIT License).
 * 2. Reads factual numeric PvE move parameters from `backend/data/pveMovesRegistry.json`.
 * 3. Harmonizes canonical Pokédex slugs, official English names, and generations from `pokedexCatalog.json` (PokéAPI BSD-3-Clause).
 * 4. Incorporates Mega Level 4 Plus Moves (+), Apex Moves (++), and Signature Moves.
 * 5. Applies 1.30x STAB for Mega / Primal Pokémon and 1.20x for Standard / Shadow.
 * 6. Emits lightweight `pokemonRankings.json` + backward-compatible `pokemonRankings.ts` facade.
 *
 * Usage:
 *   cd backend && npm.cmd run generate:rankings
 */

import * as fs from 'fs';
import * as path from 'path';
import { checkAndSyncPvPokeGamemaster } from '../services/pvpokeGamemasterService';

// ─── CONFIG & PATHS ──────────────────────────────────────────────────────────

const GAMEMASTER_PATH = path.resolve(__dirname, '../../data/pvpoke_gamemaster_cache.json');
const PVE_MOVES_REGISTRY_PATH = path.resolve(__dirname, '../../data/pveMovesRegistry.json');
const POKEDEX_CATALOG_PATH = path.resolve(__dirname, '../../../frontend/src/data/pokedexCatalog.json');

const FRONTEND_JSON_OUTPUT = path.resolve(__dirname, '../../../frontend/src/data/pokemonRankings.json');
const FRONTEND_TS_OUTPUT = path.resolve(__dirname, '../../../frontend/src/data/pokemonRankings.ts');
const BACKEND_DATA_DIR = path.resolve(__dirname, '../../data');
const BACKEND_JSON_OUTPUT = path.resolve(BACKEND_DATA_DIR, 'pokemonRankings.json');

// Multipliers
const SHADOW_ATK_MULT = 1.2;
const SHADOW_DEF_MULT = 5 / 6;
const STAB_STANDARD = 1.2;
const STAB_MEGA = 1.3;

// CP formula constants (CPM at key levels)
const CP_MULTIPLIER_50 = 0.84029999;
const CP_MULTIPLIER_40 = 0.7903;
const CP_MULTIPLIER_25 = 0.667934;
const CP_MULTIPLIER_20 = 0.5974;
const CP_MULTIPLIER_15 = 0.51739395;

// ─── TYPES ──────────────────────────────────────────────────────────────────

export interface MoveData {
  name: string;
  type: string;
  isElite?: boolean;
  isPlus?: boolean;
}

export interface AlternativeMoveset {
  fastMove: MoveData;
  chargedMove: MoveData;
  dps: number;
  score: number;
}

export interface PokemonRankData {
  name: string;
  pokedexId: number;
  slug: string;
  variantId?: string;
  variantSlug?: string;
  types: string[];
  attackType?: string;
  isOverallBest?: boolean;
  attack: number;
  defense: number;
  stamina: number;
  maxCp: number;
  maxCp40?: number;
  cpRaid100?: number;
  cpWeather100?: number;
  cpResearch100?: number;
  pveScore: number;
  dps: number;
  bestFastMove: MoveData;
  bestChargedMove: MoveData;
  alternativeMovesets?: AlternativeMoveset[];
  isShadow?: boolean;
  isMega?: boolean;
  isPrimal?: boolean;
  generation?: number;
}

interface PveMoveDef {
  id: string;
  name: string;
  type: string;
  category: 'fast' | 'charged';
  power: number;
  energy: number;
  durationMs: number;
  isElite?: boolean;
  isPlus?: boolean;
}

interface PvPokePokemon {
  dex: number;
  speciesName: string;
  speciesId: string;
  baseStats: { atk: number; def: number; hp: number };
  types: string[];
  fastMoves?: string[];
  chargedMoves?: string[];
  eliteMoves?: string[];
  legacyMoves?: string[];
  tags?: string[];
}

interface CatalogLookupEntry {
  dexId: number;
  slug: string;
  generation: number;
  names: { en: string };
}

// ─── COMPREHENSIVE SIGNATURE, APEX & PLUS MOVES REGISTRY ────────────────────

const SIGNATURE_MOVES: Record<string, PveMoveDef[]> = {
  LUGIA: [
    { id: 'AEROBLAST_PLUS', name: 'Aeroblast+', type: 'Flying', category: 'charged', power: 170, energy: -100, durationMs: 3400, isPlus: true, isElite: true },
    { id: 'AEROBLAST_PLUS_PLUS', name: 'Aeroblast++', type: 'Flying', category: 'charged', power: 225, energy: -100, durationMs: 3400, isPlus: true, isElite: true },
  ],
  HO_OH: [
    { id: 'SACRED_FIRE_PLUS', name: 'Sacred Fire+', type: 'Fire', category: 'charged', power: 145, energy: -100, durationMs: 2600, isPlus: true, isElite: true },
    { id: 'SACRED_FIRE_PLUS_PLUS', name: 'Sacred Fire++', type: 'Fire', category: 'charged', power: 155, energy: -100, durationMs: 2600, isPlus: true, isElite: true },
  ],
  MEWTWO_MEGA_X: [
    { id: 'DYNAMIC_PUNCH_PLUS', name: 'Dynamic Punch+', type: 'Fighting', category: 'charged', power: 130, energy: -100, durationMs: 2700, isPlus: true },
  ],
  MEWTWO_MEGA_Y: [
    { id: 'FUTURE_SIGHT_PLUS', name: 'Future Sight+', type: 'Psychic', category: 'charged', power: 160, energy: -100, durationMs: 2700, isPlus: true },
  ],
  CHARIZARD_MEGA_X: [
    { id: 'BLAST_BURN_PLUS', name: 'Blast Burn+', type: 'Fire', category: 'charged', power: 150, energy: -100, durationMs: 3300, isPlus: true },
    { id: 'OUTRAGE_PLUS', name: 'Outrage+', type: 'Dragon', category: 'charged', power: 150, energy: -100, durationMs: 3900, isPlus: true },
  ],
  CHARIZARD_MEGA_Y: [
    { id: 'BLAST_BURN_PLUS', name: 'Blast Burn+', type: 'Fire', category: 'charged', power: 150, energy: -100, durationMs: 3300, isPlus: true },
  ],
  BLASTOISE_MEGA: [
    { id: 'HYDRO_CANNON_PLUS', name: 'Hydro Cannon+', type: 'Water', category: 'charged', power: 125, energy: -100, durationMs: 1900, isPlus: true },
  ],
  VENUSAUR_MEGA: [
    { id: 'FRENZY_PLANT_PLUS', name: 'Frenzy Plant+', type: 'Grass', category: 'charged', power: 135, energy: -100, durationMs: 2600, isPlus: true },
  ],
  BLAZIKEN_MEGA: [
    { id: 'BLAST_BURN_PLUS', name: 'Blast Burn+', type: 'Fire', category: 'charged', power: 150, energy: -100, durationMs: 3300, isPlus: true },
    { id: 'BRICK_BREAK_PLUS', name: 'Brick Break+', type: 'Fighting', category: 'charged', power: 105, energy: -100, durationMs: 1600, isPlus: true },
  ],
  SWAMPERT_MEGA: [
    { id: 'HYDRO_CANNON_PLUS', name: 'Hydro Cannon+', type: 'Water', category: 'charged', power: 125, energy: -100, durationMs: 1900, isPlus: true },
  ],
  SCEPTILE_MEGA: [
    { id: 'FRENZY_PLANT_PLUS', name: 'Frenzy Plant+', type: 'Grass', category: 'charged', power: 135, energy: -100, durationMs: 2600, isPlus: true },
  ],
  RAYQUAZA: [
    { id: 'DRAGON_ASCENT', name: 'Dragon Ascent', type: 'Flying', category: 'charged', power: 140, energy: -50, durationMs: 3500, isElite: true },
    { id: 'OUTRAGE_PLUS', name: 'Outrage+', type: 'Dragon', category: 'charged', power: 150, energy: -100, durationMs: 3900, isPlus: true },
    { id: 'DRACO_METEOR_PLUS', name: 'Draco Meteor+', type: 'Dragon', category: 'charged', power: 180, energy: -100, durationMs: 3600, isPlus: true },
  ],
  RAYQUAZA_MEGA: [
    { id: 'DRAGON_ASCENT', name: 'Dragon Ascent', type: 'Flying', category: 'charged', power: 140, energy: -50, durationMs: 3500, isElite: true },
    { id: 'OUTRAGE_PLUS', name: 'Outrage+', type: 'Dragon', category: 'charged', power: 150, energy: -100, durationMs: 3900, isPlus: true },
    { id: 'DRACO_METEOR_PLUS', name: 'Draco Meteor+', type: 'Dragon', category: 'charged', power: 180, energy: -100, durationMs: 3600, isPlus: true },
  ],
  GARCHOMP_MEGA: [
    { id: 'OUTRAGE_PLUS', name: 'Outrage+', type: 'Dragon', category: 'charged', power: 150, energy: -100, durationMs: 3900, isPlus: true },
  ],
  SALAMENCE_MEGA: [
    { id: 'OUTRAGE_PLUS', name: 'Outrage+', type: 'Dragon', category: 'charged', power: 150, energy: -100, durationMs: 3900, isPlus: true },
  ],
  TYRANITAR_MEGA: [
    { id: 'DARK_PULSE_PLUS', name: 'Dark Pulse+', type: 'Dark', category: 'charged', power: 120, energy: -100, durationMs: 3000, isPlus: true },
  ],
  GENGAR_MEGA: [
    { id: 'DARK_PULSE_PLUS', name: 'Dark Pulse+', type: 'Dark', category: 'charged', power: 120, energy: -100, durationMs: 3000, isPlus: true },
    { id: 'NIGHT_SHADE_PLUS', name: 'Night Shade+', type: 'Ghost', category: 'charged', power: 115, energy: -100, durationMs: 2600, isPlus: true },
  ],
  BEEDRILL_MEGA: [
    { id: 'FELL_STINGER_PLUS', name: 'Fell Stinger+', type: 'Bug', category: 'charged', power: 75, energy: -100, durationMs: 1500, isPlus: true },
  ],
  PIDGEOT_MEGA: [
    { id: 'BRAVE_BIRD_PLUS', name: 'Brave Bird+', type: 'Flying', category: 'charged', power: 150, energy: -100, durationMs: 2000, isPlus: true },
  ],
  AMPHAROS_MEGA: [
    { id: 'ZAP_CANNON_PLUS', name: 'Zap Cannon+', type: 'Electric', category: 'charged', power: 175, energy: -100, durationMs: 3700, isPlus: true },
  ],
  LUCARIO_MEGA: [
    { id: 'FORCE_PALM', name: 'Force Palm', type: 'Fighting', category: 'fast', power: 13, energy: 9, durationMs: 1000 },
    { id: 'DYNAMIC_PUNCH_PLUS', name: 'Dynamic Punch+', type: 'Fighting', category: 'charged', power: 130, energy: -100, durationMs: 2700, isPlus: true },
  ],
  ALAKAZAM_MEGA: [
    { id: 'FUTURE_SIGHT_PLUS', name: 'Future Sight+', type: 'Psychic', category: 'charged', power: 160, energy: -100, durationMs: 2700, isPlus: true },
  ],
  GARDEVOIR_MEGA: [
    { id: 'FUTURE_SIGHT_PLUS', name: 'Future Sight+', type: 'Psychic', category: 'charged', power: 160, energy: -100, durationMs: 2700, isPlus: true },
  ],
  NECROZMA_DAWN_WINGS: [
    { id: 'MOONGEIST_BEAM', name: 'Moongeist Beam', type: 'Ghost', category: 'charged', power: 230, energy: -100, durationMs: 3200, isElite: true },
  ],
  NECROZMA_DUSK_MANE: [
    { id: 'SUNSTEEL_STRIKE', name: 'Sunsteel Strike', type: 'Steel', category: 'charged', power: 230, energy: -100, durationMs: 3000, isElite: true },
  ],
  DIALGA_ORIGIN: [
    { id: 'ROAR_OF_TIME', name: 'Roar of Time', type: 'Dragon', category: 'charged', power: 160, energy: -100, durationMs: 3000, isElite: true },
  ],
  PALKIA_ORIGIN: [
    { id: 'SPACIAL_REND', name: 'Spacial Rend', type: 'Dragon', category: 'charged', power: 160, energy: -100, durationMs: 3000, isElite: true },
  ],
  XERNEAS: [
    { id: 'GEOMANCY', name: 'Geomancy', type: 'Fairy', category: 'fast', power: 20, energy: 14, durationMs: 1500, isElite: true },
  ],
  ZACIAN_CROWNED_SWORD: [
    { id: 'BEHEMOTH_BLADE', name: 'Behemoth Blade', type: 'Steel', category: 'charged', power: 200, energy: -100, durationMs: 3500, isElite: true },
  ],
  ZAMAZENTA_CROWNED_SHIELD: [
    { id: 'BEHEMOTH_BASH', name: 'Behemoth Bash', type: 'Steel', category: 'charged', power: 125, energy: -50, durationMs: 1500, isElite: true },
  ],
  LUCARIO: [
    { id: 'FORCE_PALM', name: 'Force Palm', type: 'Fighting', category: 'fast', power: 13, energy: 9, durationMs: 1000 },
  ],
  KYOGRE: [
    { id: 'ORIGIN_PULSE', name: 'Origin Pulse', type: 'Water', category: 'charged', power: 130, energy: -100, durationMs: 1700, isElite: true },
  ],
  KYOGRE_PRIMAL: [
    { id: 'ORIGIN_PULSE', name: 'Origin Pulse', type: 'Water', category: 'charged', power: 130, energy: -100, durationMs: 1700, isElite: true },
  ],
  GROUDON: [
    { id: 'PRECIPICE_BLADES', name: 'Precipice Blades', type: 'Ground', category: 'charged', power: 130, energy: -100, durationMs: 1700, isElite: true },
    { id: 'FIRE_PUNCH', name: 'Fire Punch', type: 'Fire', category: 'charged', power: 55, energy: -33, durationMs: 2200, isElite: true },
  ],
  GROUDON_PRIMAL: [
    { id: 'PRECIPICE_BLADES', name: 'Precipice Blades', type: 'Ground', category: 'charged', power: 130, energy: -100, durationMs: 1700, isElite: true },
    { id: 'FIRE_PUNCH', name: 'Fire Punch', type: 'Fire', category: 'charged', power: 55, energy: -33, durationMs: 2200, isElite: true },
  ],
  MEWTWO: [
    { id: 'PSYSTRIKE', name: 'Psystrike', type: 'Psychic', category: 'charged', power: 90, energy: -50, durationMs: 2300, isElite: true },
  ],
  KYUREM_BLACK: [
    { id: 'FREEZE_SHOCK', name: 'Freeze Shock', type: 'Ice', category: 'charged', power: 160, energy: -100, durationMs: 2500, isElite: true },
    { id: 'FUSION_BOLT', name: 'Fusion Bolt', type: 'Electric', category: 'charged', power: 140, energy: -100, durationMs: 2000, isElite: true },
  ],
  KYUREM_WHITE: [
    { id: 'ICE_BURN', name: 'Ice Burn', type: 'Ice', category: 'charged', power: 160, energy: -100, durationMs: 2500, isElite: true },
    { id: 'FUSION_FLARE', name: 'Fusion Flare', type: 'Fire', category: 'charged', power: 140, energy: -100, durationMs: 2000, isElite: true },
  ],
};

const FORMS_EXCLUDED_FROM_SHADOW = new Set<string>([
  'NECROZMA_DAWN_WINGS', 'NECROZMA_DUSK_MANE', 'NECROZMA_ULTRA',
  'KYUREM_BLACK', 'KYUREM_WHITE',
  'ZACIAN_CROWNED_SWORD', 'ZAMAZENTA_CROWNED_SHIELD',
  'ETERNATUS_ETERNAMAX', 'ETERNATUS',
  'CALYREX_ICE_RIDER', 'CALYREX_SHADOW_RIDER', 'CALYREX',
  'PALAFIN_HERO', 'PALAFIN_ZERO',
  'KORAIDON_APEX', 'KORAIDON',
  'MIRAIDON_ULTIMATE', 'MIRAIDON',
  'TERAPAGOS_STELLAR', 'TERAPAGOS_TERASTAL', 'TERAPAGOS',
  'PECHARUNT', 'OGERPON',
  'TING_LU', 'CHIEN_PAO', 'WO_CHIEN', 'CHI_YU',
  'OKIDOGI', 'MUNKIDORI', 'FEZANDIPITI',
  'GOUGING_FIRE', 'RAGING_BOLT', 'IRON_BOULDER', 'IRON_CROWN',
  'WALKING_WAKE', 'IRON_LEAVES',
]);

const PREFERRED_BASE_SPECIES_ID: Record<number, string> = {
  122: 'mr_mime',
  412: 'burmy_plant',
  413: 'wormadam_plant',
  421: 'cherrim_overcast',
  487: 'giratina_altered',
  492: 'shaymin_land',
  555: 'darmanitan_standard',
  641: 'tornadus_incarnate',
  642: 'thundurus_incarnate',
  645: 'landorus_incarnate',
  647: 'keldeo_ordinary',
  648: 'meloetta_aria',
  681: 'aegislash_shield',
  710: 'pumpkaboo_average',
  711: 'gourgeist_average',
  741: 'oricorio_baile',
  745: 'lycanroc_midday',
  774: 'minior_meteor',
  875: 'eiscue_ice',
  876: 'indeedee_male',
  877: 'morpeko_full_belly',
  888: 'zacian_hero',
  889: 'zamazenta_hero',
  892: 'urshifu_single_strike',
  902: 'basculegion_male',
  905: 'enamorus_incarnate',
  978: 'tatsugiri_curly',
};

const COSMETIC_FORM_PREFIXES = [
  'SPINDA_', 'UNOWN_', 'VIVILLON_', 'SCATTERBUG_', 'SPEWPA_',
  'BURMY_SANDY', 'BURMY_TRASH',
  'SHELLOS_EAST', 'SHELLOS_WEST',
  'GASTRODON_EAST', 'GASTRODON_WEST',
  'DEERLING_', 'SAWSBUCK_',
  'FLABEBE_', 'FLOETTE_', 'FLORGES_',
  'FURFROU_', 'ALCREMIE_',
  'SINISTEA_', 'POLTEAGEIST_',
  'POLTCHAGEIST_', 'SINISTCHA_',
  'DUDUNSPARCE_THREE', 'MAUSHOLD_FAMILY_OF_FOUR',
  'SQUAWKABILLY_BLUE', 'SQUAWKABILLY_WHITE', 'SQUAWKABILLY_YELLOW',
  'TATSUGIRI_DROOPY', 'TATSUGIRI_STRETCHY',
];

// ─── HELPERS ────────────────────────────────────────────────────────────────

function parseTypes(rawTypes: string[] | undefined): string[] {
  const res = (rawTypes || [])
    .filter((t) => t && t.toLowerCase() !== 'none')
    .map((t) => t.toLowerCase().replace(/^./, (c) => c.toUpperCase()));
  return res.length > 0 ? res : ['Normal'];
}

function calculateCp(atk: number, def: number, sta: number, cpMultiplier: number, ivAtk = 15, ivDef = 15, ivSta = 15): number {
  const effectiveAtk = (atk + ivAtk) * cpMultiplier;
  const effectiveDef = (def + ivDef) * cpMultiplier;
  const effectiveSta = (sta + ivSta) * cpMultiplier;
  return Math.max(10, Math.floor((effectiveAtk * Math.sqrt(effectiveDef) * Math.sqrt(effectiveSta)) / 10));
}

function toCanonicalKey(speciesId: string): string {
  const upper = speciesId.toUpperCase();
  if (upper.endsWith('_ALOLAN')) return upper.replace(/_ALOLAN$/, '_ALOLA');
  if (upper.endsWith('_PALDEAN')) return upper.replace(/_PALDEAN$/, '_PALDEA');
  return upper;
}

function shouldSkipForm(canonKey: string): boolean {
  if (
    canonKey.includes('_GALARIAN') ||
    canonKey.includes('_ALOLA') ||
    canonKey.includes('_HISUIAN') ||
    canonKey.includes('_PALDEA')
  ) {
    return false;
  }
  if (
    canonKey.endsWith('_XS') ||
    canonKey.includes('COSTUME') ||
    canonKey.includes('HALLOWEEN') ||
    canonKey.includes('_COPY_2019') ||
    canonKey.includes('_FALL_2019')
  ) {
    return true;
  }
  for (const prefix of COSMETIC_FORM_PREFIXES) {
    if (canonKey.startsWith(prefix)) return true;
  }
  return false;
}

function isPlusMove(move: PveMoveDef | null): boolean {
  if (!move) return false;
  return Boolean(move.isPlus || move.id.includes('_PLUS') || move.name.endsWith('+'));
}

function resolveMovesForPokemon(
  gmEntry: PvPokePokemon,
  registry: Map<string, PveMoveDef>,
  extraMoves: PveMoveDef[] = []
): { fastMoves: PveMoveDef[]; chargedMoves: PveMoveDef[] } {
  const eliteSet = new Set<string>([...(gmEntry.eliteMoves || []), ...(gmEntry.legacyMoves || [])]);
  const fastMap = new Map<string, PveMoveDef>();
  const chargedMap = new Map<string, PveMoveDef>();

  for (const rawId of gmEntry.fastMoves || []) {
    const cleanId = rawId.replace(/_FAST$/, '');
    const def = registry.get(cleanId);
    if (!def) continue;
    fastMap.set(def.id, { ...def, isElite: eliteSet.has(rawId) || eliteSet.has(cleanId) });
  }

  for (const rawId of gmEntry.chargedMoves || []) {
    const cleanId = rawId.replace(/_FAST$/, '');
    if (cleanId === 'FRUSTRATION' || cleanId === 'RETURN') continue;
    const def = registry.get(cleanId);
    if (!def) continue;
    chargedMap.set(def.id, { ...def, isElite: eliteSet.has(rawId) || eliteSet.has(cleanId) });
  }

  for (const m of extraMoves) {
    if (m.category === 'fast' || m.energy > 0) {
      fastMap.set(m.id, m);
    } else {
      chargedMap.set(m.id, m);
    }
  }

  return {
    fastMoves: Array.from(fastMap.values()),
    chargedMoves: Array.from(chargedMap.values()),
  };
}

function enrichMegaPlusMoves(chargedMoves: PveMoveDef[], megaTypes: string[]): PveMoveDef[] {
  const result: PveMoveDef[] = [...chargedMoves];
  const existingPlusNames = new Set(
    chargedMoves
      .filter((m) => isPlusMove(m))
      .map((m) => m.name.replace(/\+{1,2}$/, '').toLowerCase())
  );

  // If explicit canonical Plus Moves are already registered for this Mega, keep those authoritative definitions
  if (existingPlusNames.size > 0) {
    return result;
  }

  for (const move of chargedMoves) {
    if (isPlusMove(move)) continue;
    const cleanName = move.name.toLowerCase();
    // Mega Level 4 Plus Moves (+) are 1-bar (-100 energy) upgraded STAB moves
    if (megaTypes.includes(move.type) && !existingPlusNames.has(cleanName) && move.power >= 45) {
      existingPlusNames.add(cleanName);
      result.push({
        id: `${move.id}_PLUS`,
        name: `${move.name}+`,
        type: move.type,
        category: 'charged',
        power: Math.round(move.power * 1.15),
        energy: -100,
        durationMs: move.durationMs || 2500,
        isPlus: true,
        isElite: move.isElite,
      });
    }
  }

  return result;
}

function calculateCycleDps(
  fastMove: PveMoveDef,
  chargedMove: PveMoveDef,
  attackStat: number,
  pokemonTypes: string[],
  isShadow = false,
  isMega = false,
  isPrimal = false
): number {
  const stabMultiplier = isMega || isPrimal ? STAB_MEGA : STAB_STANDARD;
  const fastStab = pokemonTypes.includes(fastMove.type) ? stabMultiplier : 1.0;
  const chargedStab = pokemonTypes.includes(chargedMove.type) ? stabMultiplier : 1.0;

  const effAtk = attackStat * (isShadow ? SHADOW_ATK_MULT : 1.0);
  const atkFactor = (effAtk + 15) / 150;

  const fastPower = fastMove.power || 0;
  const fastDuration = Math.max(0.5, (fastMove.durationMs || 500) / 1000);
  const fastEnergy = Math.max(1, fastMove.energy || 1);
  const fastDmg = Math.max(1, Math.floor(fastPower * fastStab * atkFactor * 0.5) + 1);

  const chargedPower = chargedMove.power || 0;
  const chargedDuration = Math.max(1.0, (chargedMove.durationMs || 2500) / 1000);
  const chargedEnergyCost = Math.abs(chargedMove.energy || 50);
  const chargedDmg = Math.max(5, Math.floor(chargedPower * chargedStab * atkFactor * 0.5) + 1);

  const fastCount = Math.ceil(chargedEnergyCost / fastEnergy);
  const totalCycleDamage = fastCount * fastDmg + chargedDmg;
  const totalCycleTime = fastCount * fastDuration + chargedDuration;

  const rawDps = totalCycleDamage / totalCycleTime;
  return Number((rawDps * 1.85).toFixed(2));
}

function findTopMovesets(
  fastMoves: PveMoveDef[],
  chargedMoves: PveMoveDef[],
  attackStat: number,
  pokemonTypes: string[],
  isShadow = false,
  isMega = false,
  isPrimal = false
): {
  bestFast: PveMoveDef | null;
  bestCharged: PveMoveDef | null;
  dps: number;
  alternativeMovesets: AlternativeMoveset[];
} {
  const combos: Array<{ fast: PveMoveDef; charged: PveMoveDef; dps: number }> = [];

  for (const fast of fastMoves) {
    for (const charged of chargedMoves) {
      const dps = calculateCycleDps(fast, charged, attackStat, pokemonTypes, isShadow, isMega, isPrimal);
      combos.push({ fast, charged, dps });
    }
  }

  combos.sort((a, b) => b.dps - a.dps);
  if (combos.length === 0) {
    return { bestFast: null, bestCharged: null, dps: 0, alternativeMovesets: [] };
  }

  const best = combos[0];
  const maxDps = best.dps > 0 ? best.dps : 1;

  const seenCombos = new Set<string>();
  const alternatives: AlternativeMoveset[] = [];

  for (const c of combos) {
    const comboKey = `${c.fast.name}-${c.charged.name}`;
    if (seenCombos.has(comboKey)) continue;
    seenCombos.add(comboKey);

    alternatives.push({
      fastMove: {
        name: c.fast.name,
        type: c.fast.type,
        isElite: Boolean(c.fast.isElite),
        isPlus: isPlusMove(c.fast),
      },
      chargedMove: {
        name: c.charged.name,
        type: c.charged.type,
        isElite: Boolean(c.charged.isElite),
        isPlus: isPlusMove(c.charged),
      },
      dps: c.dps,
      score: Math.min(100, Math.max(10, Math.round((c.dps / maxDps) * 100))),
    });

    if (alternatives.length >= 4) break;
  }

  return {
    bestFast: best.fast,
    bestCharged: best.charged,
    dps: best.dps,
    alternativeMovesets: alternatives,
  };
}

function computePveScore(dps: number, defense: number, stamina: number, isShadow = false): number {
  if (dps <= 0) return 10;
  const effDef = defense * (isShadow ? SHADOW_DEF_MULT : 1.0);
  const bulk = (effDef * stamina) / 100;
  const tdo = dps * (bulk / 45.0);
  const rawEr = Math.pow(Math.pow(dps, 3) * tdo, 0.25);
  return Math.min(100, Math.max(15, Math.round(rawEr * (100.0 / 96.5))));
}

function formatPokemonName(
  baseName: string,
  canonKey: string | undefined,
  speciesName: string | undefined,
  isShadow = false,
  isMega = false,
  isPrimal = false
): string {
  const cleanKey = (canonKey || '').replace(/_SHADOW$/, '');
  let name = baseName;

  if (cleanKey === 'NECROZMA_DAWN_WINGS') name = 'Dawn Wings Necrozma';
  else if (cleanKey === 'NECROZMA_DUSK_MANE') name = 'Dusk Mane Necrozma';
  else if (cleanKey === 'NECROZMA_ULTRA') name = 'Ultra Necrozma';
  else if (cleanKey === 'KYUREM_BLACK') name = 'Black Kyurem';
  else if (cleanKey === 'KYUREM_WHITE') name = 'White Kyurem';
  else if (cleanKey === 'DIALGA_ORIGIN') name = 'Origin Forme Dialga';
  else if (cleanKey === 'PALKIA_ORIGIN') name = 'Origin Forme Palkia';
  else if (cleanKey === 'GIRATINA_ORIGIN') name = 'Giratina (Origin)';
  else if (cleanKey === 'GIRATINA_ALTERED') name = 'Giratina (Altered Forme)';
  else if (cleanKey === 'DARMANITAN_GALARIAN_STANDARD') name = 'Galarian Darmanitan';
  else if (cleanKey === 'DARMANITAN_GALARIAN_ZEN') name = 'Galarian Darmanitan (Zen Mode)';
  else if (cleanKey === 'DARMANITAN_ZEN') name = 'Darmanitan (Zen Mode)';
  else if (cleanKey.includes('_MEGA_X')) name = `Mega ${baseName} X`;
  else if (cleanKey.includes('_MEGA_Y')) name = `Mega ${baseName} Y`;
  else if (cleanKey.includes('_GALARIAN')) name = `Galarian ${baseName}`;
  else if (cleanKey.includes('_ALOLA')) name = `Alolan ${baseName}`;
  else if (cleanKey.includes('_HISUIAN')) name = `Hisuian ${baseName}`;
  else if (cleanKey.includes('_PALDEA')) name = `Paldean ${baseName}`;
  else if (cleanKey && speciesName && speciesName.includes('(') && !isMega && !isPrimal) {
    name = speciesName;
  }

  if (isShadow) return `Shadow ${name}`;
  if (isPrimal && !name.startsWith('Primal')) return `Primal ${name}`;
  if (isMega && !name.startsWith('Mega')) return `Mega ${name}`;
  return name;
}

function generateTypeBuilds(
  displayName: string,
  dexNr: number,
  baseSlug: string,
  variantId: string | undefined,
  variantSlug: string,
  types: string[],
  atk: number,
  def: number,
  sta: number,
  fastMoves: PveMoveDef[],
  chargedMoves: PveMoveDef[],
  isShadow = false,
  isMega = false,
  isPrimal = false,
  generation?: number
): PokemonRankData[] {
  if (fastMoves.length === 0 || chargedMoves.length === 0) return [];

  const rawChargedTypes = Array.from(new Set(chargedMoves.map((m) => m.type)));
  // Mega / Primal forms are deployed for their STAB types (or explicit Plus/Signature types),
  // preventing off-type 1.30x STAB fast moves from inflating unrelated elemental rankings.
  const chargedTypes =
    isMega || isPrimal
      ? rawChargedTypes.filter(
          (cType) =>
            types.includes(cType) ||
            chargedMoves.some((m) => m.type === cType && isPlusMove(m))
        )
      : rawChargedTypes;
  const effectiveChargedTypes = chargedTypes.length > 0 ? chargedTypes : rawChargedTypes;
  const typeBuilds: PokemonRankData[] = [];

  for (const cType of effectiveChargedTypes) {
    const typeChargedMoves = chargedMoves.filter((m) => m.type === cType);
    const topResult = findTopMovesets(fastMoves, typeChargedMoves, atk, types, isShadow, isMega, isPrimal);

    if (topResult.bestFast && topResult.bestCharged) {
      typeBuilds.push({
        name: displayName,
        pokedexId: dexNr,
        slug: baseSlug,
        variantId,
        variantSlug,
        types,
        attackType: cType,
        isOverallBest: false,
        attack: atk,
        defense: def,
        stamina: sta,
        maxCp: calculateCp(atk, def, sta, CP_MULTIPLIER_50),
        maxCp40: calculateCp(atk, def, sta, CP_MULTIPLIER_40),
        cpRaid100: calculateCp(atk, def, sta, CP_MULTIPLIER_20),
        cpWeather100: calculateCp(atk, def, sta, CP_MULTIPLIER_25),
        cpResearch100: calculateCp(atk, def, sta, CP_MULTIPLIER_15),
        pveScore: computePveScore(topResult.dps, def, sta, isShadow),
        dps: topResult.dps,
        bestFastMove: {
          name: topResult.bestFast.name,
          type: topResult.bestFast.type,
          isElite: Boolean(topResult.bestFast.isElite),
          isPlus: isPlusMove(topResult.bestFast),
        },
        bestChargedMove: {
          name: topResult.bestCharged.name,
          type: topResult.bestCharged.type,
          isElite: Boolean(topResult.bestCharged.isElite),
          isPlus: isPlusMove(topResult.bestCharged),
        },
        alternativeMovesets: topResult.alternativeMovesets,
        isShadow,
        isMega,
        isPrimal,
        generation,
      });
    }
  }

  typeBuilds.sort((a, b) => b.dps - a.dps);
  if (typeBuilds.length > 0) {
    typeBuilds[0].isOverallBest = true;
  }

  return typeBuilds;
}

// ─── MAIN PIPELINE ──────────────────────────────────────────────────────────

export async function generateRankings(): Promise<void> {
  console.log('🔄 Loading PvPoke Gamemaster (MIT) + Factual PvE Move Registry...');

  if (!fs.existsSync(GAMEMASTER_PATH) || fs.statSync(GAMEMASTER_PATH).size < 100000) {
    await checkAndSyncPvPokeGamemaster(true);
  }
  const gamemaster = JSON.parse(fs.readFileSync(GAMEMASTER_PATH, 'utf8')) as {
    pokemon: PvPokePokemon[];
  };

  if (!fs.existsSync(PVE_MOVES_REGISTRY_PATH)) {
    throw new Error(`Missing factual PvE move registry at ${PVE_MOVES_REGISTRY_PATH}`);
  }
  const rawRegistry = JSON.parse(fs.readFileSync(PVE_MOVES_REGISTRY_PATH, 'utf8')) as {
    moves: PveMoveDef[];
  };
  const moveRegistry = new Map<string, PveMoveDef>(rawRegistry.moves.map((m) => [m.id, m]));
  console.log(`✅ Loaded ${gamemaster.pokemon.length} PvPoke forms and ${moveRegistry.size} factual PvE moves.`);

  // Load Pokédex Catalog for canonical slug, official EN name, and generation
  const catalogByDex = new Map<number, CatalogLookupEntry>();
  if (fs.existsSync(POKEDEX_CATALOG_PATH)) {
    const catalog = JSON.parse(fs.readFileSync(POKEDEX_CATALOG_PATH, 'utf8')) as CatalogLookupEntry[];
    for (const c of catalog) {
      catalogByDex.set(c.dexId, c);
    }
    console.log(`📖 Loaded ${catalogByDex.size} canonical species from Pokédex Catalog.`);
  }

  // Group non-shadow PvPoke entries by dexId
  const gmByDex = new Map<number, PvPokePokemon[]>();
  for (const p of gamemaster.pokemon) {
    if (!p.dex || p.speciesId.endsWith('_shadow')) continue;
    if (!gmByDex.has(p.dex)) gmByDex.set(p.dex, []);
    gmByDex.get(p.dex)!.push(p);
  }

  const entries: PokemonRankData[] = [];
  const seenUniqueKeys = new Set<string>();

  function addEntry(entry: PokemonRankData) {
    const key = `${entry.name}-${entry.pokedexId}-${entry.bestChargedMove?.type || 'none'}-${entry.bestChargedMove?.name || 'none'}-${entry.bestFastMove?.name || 'none'}-${entry.isShadow ? '1' : '0'}-${entry.isMega ? '1' : '0'}-${entry.isPrimal ? '1' : '0'}`;
    if (seenUniqueKeys.has(key)) return;
    seenUniqueKeys.add(key);
    entries.push(entry);
  }

  for (const [dexNr, formList] of gmByDex.entries()) {
    const cat = catalogByDex.get(dexNr);
    const preferredId = PREFERRED_BASE_SPECIES_ID[dexNr];
    const nonMega = formList.filter(
      (p) => !p.speciesId.includes('_mega') && !p.speciesId.includes('_primal') && !(p.tags || []).includes('mega')
    );
    const nonRegional = nonMega.filter(
      (p) => !(p.tags || []).some((t) => ['alolan', 'galarian', 'hisuian', 'paldean'].includes(t))
    );
    const basePool = nonRegional.length > 0 ? nonRegional : nonMega;
    const baseGm =
      (preferredId ? formList.find((p) => p.speciesId === preferredId) : undefined) ||
      basePool.find((p) => !p.speciesId.includes('_')) ||
      basePool[0] ||
      formList[0];

    const baseName = cat?.names.en || baseGm.speciesName.replace(/\s*\([^)]*\)\s*$/, '');
    const baseSlug = cat?.slug || baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const generation = cat?.generation || 1;
    const baseCanonKey = toCanonicalKey(baseGm.speciesId);
    const baseExtra = SIGNATURE_MOVES[baseCanonKey] || SIGNATURE_MOVES[baseName.toUpperCase().replace(/[^A-Z0-9]+/g, '_')] || [];
    const baseMoves = resolveMovesForPokemon(baseGm, moveRegistry, baseExtra);

    for (const form of formList) {
      const isBase = form === baseGm;
      const canonKey = toCanonicalKey(form.speciesId);
      const isMegaOrPrimal =
        form.speciesId.includes('_mega') ||
        form.speciesId.includes('_primal') ||
        (form.tags || []).includes('mega');
      const isPrimal = canonKey.includes('PRIMAL');
      const isMega = isMegaOrPrimal && !isPrimal;

      if (!isBase && !isMegaOrPrimal && shouldSkipForm(canonKey)) continue;

      const types = parseTypes(form.types);
      const formExtra = SIGNATURE_MOVES[canonKey] || (isMegaOrPrimal ? baseExtra : []);
      const resolved = resolveMovesForPokemon(form, moveRegistry, formExtra);
      const fastMoves = resolved.fastMoves.length > 0 ? resolved.fastMoves : baseMoves.fastMoves;
      const rawCharged = resolved.chargedMoves.length > 0 ? resolved.chargedMoves : baseMoves.chargedMoves;
      const chargedMoves = isMegaOrPrimal ? enrichMegaPlusMoves(rawCharged, types) : rawCharged;

      if (fastMoves.length === 0 || chargedMoves.length === 0) continue;

      const atk = form.baseStats.atk;
      const def = form.baseStats.def;
      const sta = form.baseStats.hp;

      const displayName = isBase
        ? baseName
        : formatPokemonName(baseName, canonKey, form.speciesName, false, isMega, isPrimal);

      const variantId = isBase ? undefined : canonKey;
      const variantSlug = isBase
        ? baseSlug
        : displayName
            .toLowerCase()
            .replace(/['’]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');

      // Normal / Mega / Primal / Form builds
      const builds = generateTypeBuilds(
        displayName,
        dexNr,
        baseSlug,
        variantId,
        variantSlug,
        types,
        atk,
        def,
        sta,
        fastMoves,
        chargedMoves,
        false,
        isMega,
        isPrimal,
        generation
      );
      builds.forEach(addEntry);

      // Shadow builds (for non-mega/primal eligible forms)
      if (!isMegaOrPrimal && !FORMS_EXCLUDED_FROM_SHADOW.has(canonKey)) {
        const shadowName = `Shadow ${displayName}`;
        const shadowBuilds = generateTypeBuilds(
          shadowName,
          dexNr,
          baseSlug,
          `${canonKey}_SHADOW`,
          `${variantSlug}-shadow`,
          types,
          atk,
          def,
          sta,
          fastMoves,
          chargedMoves,
          true,
          false,
          false,
          generation
        );
        shadowBuilds.forEach(addEntry);
      }
    }
  }

  entries.sort((a, b) => {
    if (b.pveScore !== a.pveScore) return b.pveScore - a.pveScore;
    return b.dps - a.dps;
  });

  console.log(`✅ Generated ${entries.length} clean unique Pokemon PvE ranking entries`);
  const normalCount = entries.filter((e) => !e.isShadow && !e.isMega && !e.isPrimal).length;
  const shadowCount = entries.filter((e) => e.isShadow).length;
  const megaCount = entries.filter((e) => e.isMega).length;
  const primalCount = entries.filter((e) => e.isPrimal).length;
  console.log(`   Normal: ${normalCount} | Shadow: ${shadowCount} | Mega: ${megaCount} | Primal: ${primalCount}`);

  // 1. Emit compact JSON to Backend first (atomic write) so backend-only Cloud Run containers succeed cleanly
  const jsonContent = JSON.stringify(entries);
  if (!fs.existsSync(BACKEND_DATA_DIR)) {
    fs.mkdirSync(BACKEND_DATA_DIR, { recursive: true });
  }
  const backendTmpPath = `${BACKEND_JSON_OUTPUT}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(backendTmpPath, jsonContent, 'utf8');
  fs.renameSync(backendTmpPath, BACKEND_JSON_OUTPUT);
  console.log(`🎉 Saved compact JSON to ${BACKEND_JSON_OUTPUT} (${(Buffer.byteLength(jsonContent) / 1024).toFixed(0)} KB)`);

  // Skip frontend monorepo output cleanly in backend-only containers (e.g. Cloud Run / Docker)
  const frontendDataDir = path.dirname(FRONTEND_JSON_OUTPUT);
  if (!fs.existsSync(frontendDataDir)) {
    console.log(`ℹ️ Frontend directory not present (${frontendDataDir}); skipping frontend rankings output.`);
    return;
  }

  fs.writeFileSync(FRONTEND_JSON_OUTPUT, jsonContent, 'utf8');
  console.log(`🎉 Saved compact JSON to ${FRONTEND_JSON_OUTPUT} (${(Buffer.byteLength(jsonContent) / 1024).toFixed(0)} KB)`);

  // 2. Emit lightweight TypeScript facade with full backward compatibility
  const tsContent = `// AUTO-GENERATED by backend/src/scripts/generateRankings.ts
// Sources: PvPoke Gamemaster (MIT License) + PoGo Events PvE Move Registry + PokéAPI (BSD-3-Clause)
// Generated: ${new Date().toISOString()}
// Total entries: ${entries.length}

import rawRankings from './pokemonRankings.json';

export interface MoveData {
  name: string;
  type: string;
  isElite?: boolean;
  isPlus?: boolean;
}

export interface AlternativeMoveset {
  fastMove: MoveData;
  chargedMove: MoveData;
  dps: number;
  score: number;
}

export interface PokemonRankData {
  name: string;
  pokedexId: number;
  slug?: string;
  variantId?: string;
  variantSlug?: string;
  types: string[];
  attackType?: string;
  isOverallBest?: boolean;
  attack: number;
  defense: number;
  stamina: number;
  maxCp: number;
  maxCp40?: number;
  cpRaid100?: number;
  cpWeather100?: number;
  cpResearch100?: number;
  pveScore: number;
  dps: number;
  bestFastMove: MoveData;
  bestChargedMove: MoveData;
  alternativeMovesets?: AlternativeMoveset[];
  isShadow?: boolean;
  isMega?: boolean;
  isPrimal?: boolean;
  generation?: number;
}

export const pokemonRankings: PokemonRankData[] = rawRankings as PokemonRankData[];

// ─── HELPER EXPORTS FOR APP ROUTER & SITEMAP ────────────────────────────────

export const ALL_POKEDEX_IDS: number[] = Array.from(
  new Set(pokemonRankings.map((p) => p.pokedexId))
).sort((a, b) => a - b);

export function isValidPokemonId(id: string | number): boolean {
  const num = typeof id === 'number' ? id : parseInt(id, 10);
  return !isNaN(num) && ALL_POKEDEX_IDS.includes(num);
}

export function getPokemonByIdOrSlug(idOrSlug: string | number): PokemonRankData | undefined {
  if (!idOrSlug) return undefined;
  const str = String(idOrSlug).trim().toLowerCase();
  const num = parseInt(str, 10);

  if (!isNaN(num)) {
    const matches = pokemonRankings.filter((p) => p.pokedexId === num);
    if (matches.length > 0) {
      const base = matches.find((p) => !p.isShadow && !p.isMega && !p.isPrimal && !p.variantId);
      return base || matches.find((p) => !p.isShadow && !p.isMega && !p.isPrimal) || matches[0];
    }
  }

  const directMatch = pokemonRankings.find(
    (p) =>
      p.name.toLowerCase() === str ||
      (p.slug && p.slug.toLowerCase() === str && !p.isShadow && !p.isMega && !p.isPrimal && !p.variantId) ||
      (p.variantSlug && p.variantSlug.toLowerCase() === str)
  );
  if (directMatch) return directMatch;

  const fallbackSlug = pokemonRankings.find((p) => p.slug && p.slug.toLowerCase() === str);
  if (fallbackSlug) return fallbackSlug;

  const unhyphenated = str.replace(/-/g, ' ');
  return pokemonRankings.find((p) => p.name.toLowerCase() === unhyphenated);
}
`;

  fs.writeFileSync(FRONTEND_TS_OUTPUT, tsContent, 'utf8');
  console.log(`🎉 Successfully updated ${FRONTEND_TS_OUTPUT}`);
  console.log(`   Facade file size: ${(Buffer.byteLength(tsContent) / 1024).toFixed(1)} KB`);
}

if (require.main === module) {
  generateRankings().catch((err) => {
    console.error('❌ Error executing generateRankings:', err);
    process.exit(1);
  });
}
