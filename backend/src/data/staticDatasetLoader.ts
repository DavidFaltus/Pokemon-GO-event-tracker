import fs from 'fs';
import path from 'path';

export interface PokedexMetaPvpEntry {
  rank: number;
  score: number;
  moveset?: string[];
  isShadow?: boolean;
}

export interface PokedexMetaEntry {
  slug: string;
  dexId: number;
  pvp?: {
    great?: PokedexMetaPvpEntry | null;
    ultra?: PokedexMetaPvpEntry | null;
    master?: PokedexMetaPvpEntry | null;
    little?: PokedexMetaPvpEntry | null;
  };
  pve?: {
    overallRank?: number;
    typeRank?: { type: string; rank: number };
    typeRanks?: Array<{ type: string; rank: number; dps: number }>;
    score?: number;
    dps?: number;
    bestMoveset?: { fast?: string; charged?: string };
  } | null;
  maxBattle?: any;
}

export interface GmPokemonEntry {
  dex: number;
  speciesName: string;
  speciesId: string;
  baseStats?: { atk: number; def: number; hp: number };
  types?: string[];
  tags?: string[];
  family?: {
    id?: string;
    parent?: string;
    evolutions?: string[];
  };
}

export interface GmMoveEntry {
  moveId?: string;
  name?: string;
  type?: string;
}

export interface PvPokeGamemasterCacheData {
  pokemon?: GmPokemonEntry[];
  moves?: GmMoveEntry[];
}

let pokedexMetaLoaded = false;
let pokedexMetaCache: Record<string, PokedexMetaEntry> | null = null;

let gamemasterLoaded = false;
let gamemasterCache: PvPokeGamemasterCacheData | null = null;

export function resolveBackendDataFile(fileName: string): string | null {
  const candidates = [
    path.resolve(__dirname, `../../data/${fileName}`),
    path.resolve(process.cwd(), `data/${fileName}`),
    path.resolve(process.cwd(), `backend/data/${fileName}`),
  ];
  return candidates.find(p => fs.existsSync(p)) || null;
}

/**
 * Shared in-memory cached loader for `backend/data/pokedexMetaIndex.json`.
 * Avoids reading and parsing the 438 KB JSON file multiple times across modules.
 */
export function getPokedexMetaIndex(): Record<string, PokedexMetaEntry> | null {
  if (pokedexMetaLoaded) return pokedexMetaCache;
  pokedexMetaLoaded = true;

  const filePath = resolveBackendDataFile('pokedexMetaIndex.json');
  if (!filePath) {
    pokedexMetaCache = null;
    return null;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    pokedexMetaCache = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, PokedexMetaEntry>)
      : null;
  } catch {
    pokedexMetaCache = null;
  }

  return pokedexMetaCache;
}

/**
 * Shared in-memory cached loader for `backend/data/pvpoke_gamemaster_cache.json`.
 * Avoids reading and parsing the 918 KB JSON file multiple times across modules.
 */
export function getPvPokeGamemasterCache(): PvPokeGamemasterCacheData | null {
  if (gamemasterLoaded) return gamemasterCache;
  gamemasterLoaded = true;

  const filePath = resolveBackendDataFile('pvpoke_gamemaster_cache.json');
  if (!filePath) {
    gamemasterCache = null;
    return null;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    gamemasterCache = parsed && typeof parsed === 'object'
      ? (parsed as PvPokeGamemasterCacheData)
      : null;
  } catch (err: any) {
    console.warn(`[staticDatasetLoader] Failed to load gamemaster cache: ${err?.message || err}`);
    gamemasterCache = null;
  }

  return gamemasterCache;
}

/**
 * Test-only helper to reset in-memory cached JSON datasets between test cases.
 */
export function clearStaticDatasetCacheForTests(): void {
  pokedexMetaLoaded = false;
  pokedexMetaCache = null;
  gamemasterLoaded = false;
  gamemasterCache = null;
}
