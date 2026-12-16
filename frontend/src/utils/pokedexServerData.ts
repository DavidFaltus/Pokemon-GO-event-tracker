import { POKEDEX_MAP, type PokedexCatalogEntry } from '../data/pokedexCatalog';
import { pokemonRankings, type PokemonRankData } from '../data/pokemonRankings';
import metaIndexData from '../data/pokedexMetaIndex.json';
import { getTopCountersForPokemon } from './pokemonCountersHelper';
import {
  analyzeGreatLeague,
  analyzeUltraLeague,
  generatePokedexEditorialAnalysis,
  type PvpLeagueAnalysis,
  type PokedexEditorialReport,
} from './pokedexSeoHelper';
import type { PokemonMetaEntry } from '../components/PokemonMetaRankingBadges';
import type { Language } from '../data/translations';

const META_INDEX = metaIndexData as Record<string, PokemonMetaEntry>;

// Pre-indexed O(1) lookup by pokedexId (preferring base non-shadow/mega/primal form)
const RANK_BY_DEX_ID = new Map<number, PokemonRankData>();
for (const entry of pokemonRankings) {
  const existing = RANK_BY_DEX_ID.get(entry.pokedexId);
  const isBase = !entry.isShadow && !entry.isMega && !entry.isPrimal;
  if (!existing) {
    RANK_BY_DEX_ID.set(entry.pokedexId, entry);
  } else if (isBase && (existing.isShadow || existing.isMega || existing.isPrimal)) {
    RANK_BY_DEX_ID.set(entry.pokedexId, entry);
  }
}

export interface PokedexNavSummary {
  dexId: number;
  slug: string;
  names: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
}

export interface PokedexCounterSummary {
  pokedexId: number;
  name: string;
  slug: string;
  bestFastMoveName: string;
  bestChargedMoveName: string;
}

export interface PokedexDetailServerData {
  prevEntry: PokedexNavSummary | null;
  nextEntry: PokedexNavSummary | null;
  familyNodes: PokedexNavSummary[];
  metaEntry: PokemonMetaEntry | null;
  pvpGreatLeague: PvpLeagueAnalysis | null;
  pvpUltraLeague: PvpLeagueAnalysis | null;
  topCounters: PokedexCounterSummary[];
  editorialReport: PokedexEditorialReport;
}

function toNavSummary(entry?: PokedexCatalogEntry | null): PokedexNavSummary | null {
  if (!entry) return null;
  return {
    dexId: entry.dexId,
    slug: entry.slug,
    names: entry.names,
  };
}

/**
 * Computes all heavy database lookups (prev/next neighbors, evolution family,
 * meta ranking badges, PvP analysis, top raid counters, and editorial analysis)
 * strictly on the server so Pokédex detail pages ship <500 KB JS instead of >10 MB.
 */
export function buildPokedexDetailServerData(
  entry: PokedexCatalogEntry,
  lang: Language
): PokedexDetailServerData {
  const prevEntry = toNavSummary(POKEDEX_MAP[entry.dexId - 1]);
  const nextEntry = toNavSummary(POKEDEX_MAP[entry.dexId + 1]);

  const familyNodes: PokedexNavSummary[] = entry.evolutionChainIds
    .map((id) => toNavSummary(POKEDEX_MAP[id]))
    .filter((node): node is PokedexNavSummary => node !== null);

  const metaEntry = META_INDEX[entry.slug.toLowerCase().trim()] || null;
  const rankMatch = RANK_BY_DEX_ID.get(entry.dexId) || null;

  const pvpGreatLeague = rankMatch ? analyzeGreatLeague(rankMatch) : null;
  const pvpUltraLeague = rankMatch ? analyzeUltraLeague(rankMatch) : null;

  const topCounters: PokedexCounterSummary[] = rankMatch
    ? getTopCountersForPokemon(rankMatch, pokemonRankings, 6)
        .slice(0, 6)
        .map((c) => {
          const poke = c.pokemon;
          const counterEntry = POKEDEX_MAP[poke.pokedexId];
          return {
            pokedexId: poke.pokedexId,
            name: poke.name,
            slug: counterEntry?.slug || poke.pokedexId.toString(),
            bestFastMoveName: poke.bestFastMove?.name || '',
            bestChargedMoveName: poke.bestChargedMove?.name || '',
          };
        })
    : [];

  const editorialReport = generatePokedexEditorialAnalysis(entry, lang);

  return {
    prevEntry,
    nextEntry,
    familyNodes,
    metaEntry,
    pvpGreatLeague,
    pvpUltraLeague,
    topCounters,
    editorialReport,
  };
}
