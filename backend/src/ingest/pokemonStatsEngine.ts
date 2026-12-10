import fs from 'fs';
import path from 'path';
import { getCustomCostumeOverride, isSafeCustomAssetUrl, resolvePokeApiId } from '../assets/assetResolver';
import type { SpecialEventDetails } from '../types';

export interface PokemonBaseStats {
  atk: number;
  def: number;
  hp: number;
}

export interface GamemasterSpeciesEntry {
  dex: number;
  speciesName: string;
  speciesId: string;
  baseStats: PokemonBaseStats;
  types: string[];
  tags?: string[];
}

// Official Pokémon GO CP Multipliers (CPM) for encounter levels
export const CPM_LEVEL_15 = 0.51739395; // Field Research encounters
export const CPM_LEVEL_20 = 0.5974;     // Raid Bosses (normal) & Egg Hatches
export const CPM_LEVEL_25 = 0.667934;   // Raid Bosses (Weather Boosted)

export const TYPE_TO_WEATHER: Record<string, string> = {
  fire: 'Sunny',
  grass: 'Sunny',
  ground: 'Sunny',
  water: 'Rainy',
  electric: 'Rainy',
  bug: 'Rainy',
  normal: 'Partly Cloudy',
  rock: 'Partly Cloudy',
  fairy: 'Cloudy',
  fighting: 'Cloudy',
  poison: 'Cloudy',
  dragon: 'Windy',
  flying: 'Windy',
  psychic: 'Windy',
  ice: 'Snow',
  steel: 'Snow',
  dark: 'Fog',
  ghost: 'Fog'
};

export const POKEAPI_ARTWORK_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

export const POKEBALL_FALLBACK_ICON = '/images/items/poke-ball.svg';

/**
 * Resolves known Pokémon GO item/reward keywords to compliant local original SVG icons
 * under `/images/items/*.svg` (zero external PNG hotlinks, zero CORS issues on export).
 */
export function resolveLocalItemIcon(rawName: string): string | null {
  const lower = (rawName || '').toLowerCase().trim();
  if (!lower) return null;

  if (lower.includes('candy xl') || lower.includes('xl candy') || lower.includes('rare candy xl')) {
    return '/images/items/candy-xl.svg';
  }
  if (lower.includes('rare candy') || /\bcandy\b/.test(lower)) {
    return '/images/items/rare-candy.svg';
  }
  if (lower.includes('incubator')) {
    return '/images/items/super-incubator.svg';
  }
  if (lower.includes('battle pass') || lower.includes('raid pass') || lower.includes('remote raid')) {
    return '/images/items/premium-battle-pass.svg';
  }
  if (lower.includes('star piece')) {
    return '/images/items/star-piece.svg';
  }
  if (lower.includes('stardust')) {
    return '/images/items/stardust.svg';
  }
  if (lower.includes('lucky egg')) {
    return '/images/items/lucky-egg.svg';
  }
  if (lower.includes('mega energy')) {
    return '/images/items/mega-energy.svg';
  }
  if (lower.includes('max particle')) {
    return '/images/items/max-particle.svg';
  }
  if (lower.includes('incense')) {
    return '/images/items/incense.svg';
  }
  if (lower.includes('lure')) {
    return '/images/items/lure-module.svg';
  }
  if (/\b(?:charged|fast|elite)?\s*tm\b/.test(lower)) {
    return '/images/items/charged-tm.svg';
  }
  if (lower.includes('ticket') || lower.includes('go pass') || lower.includes('timed research code')) {
    return '/images/items/ticket-pass.svg';
  }
  if (/\bxp\b/.test(lower) || lower.includes('experience')) {
    return '/images/items/xp-badge.svg';
  }
  if (/\begg(?:s)?\b/.test(lower) && !lower.includes('exeggutor') && !lower.includes('exeggcute')) {
    return '/images/items/egg-badge.svg';
  }
  if (
    lower.includes('poké ball') ||
    lower.includes('poke ball') ||
    lower.includes('pokeball') ||
    lower.includes('great ball') ||
    lower.includes('ultra ball') ||
    lower.includes('berry') ||
    lower.includes('potion') ||
    lower.includes('revive')
  ) {
    return '/images/items/poke-ball.svg';
  }

  return null;
}

const PROHIBITED_IMAGE_HOSTS = [
  'leekduck.com',
  'cdn.leekduck.com',
  'pokemongohub.net',
  'img.pokemondb.net'
];

interface SpeciesIndex {
  bySpeciesId: Map<string, GamemasterSpeciesEntry>;
  byLowerName: Map<string, GamemasterSpeciesEntry>;
  byBaseSlug: Map<string, GamemasterSpeciesEntry>;
}

let cachedIndex: SpeciesIndex | null = null;

function normalizeKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/♀/g, ' f')
    .replace(/♂/g, ' m')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function loadGamemasterIndex(): SpeciesIndex {
  if (cachedIndex) return cachedIndex;

  const bySpeciesId = new Map<string, GamemasterSpeciesEntry>();
  const byLowerName = new Map<string, GamemasterSpeciesEntry>();
  const byBaseSlug = new Map<string, GamemasterSpeciesEntry>();

  const candidatePaths = [
    path.resolve(__dirname, '../../data/pvpoke_gamemaster_cache.json'),
    path.resolve(process.cwd(), 'data/pvpoke_gamemaster_cache.json'),
    path.resolve(process.cwd(), 'backend/data/pvpoke_gamemaster_cache.json')
  ];

  const gmPath = candidatePaths.find(p => fs.existsSync(p));
  if (gmPath) {
    try {
      const raw = JSON.parse(fs.readFileSync(gmPath, 'utf-8'));
      const list = Array.isArray(raw?.pokemon) ? raw.pokemon : [];
      for (const item of list) {
        if (!item || typeof item.dex !== 'number' || !item.baseStats) continue;
        const cleanTypes = (Array.isArray(item.types) ? item.types : [])
          .filter((t: string) => t && t !== 'none')
          .map((t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

        const entry: GamemasterSpeciesEntry = {
          dex: item.dex,
          speciesName: item.speciesName || item.speciesId,
          speciesId: item.speciesId,
          baseStats: {
            atk: Number(item.baseStats.atk) || 100,
            def: Number(item.baseStats.def) || 100,
            hp: Number(item.baseStats.hp) || 100
          },
          types: cleanTypes,
          tags: Array.isArray(item.tags) ? item.tags : []
        };

        const idKey = String(item.speciesId || '').toLowerCase();
        if (idKey) bySpeciesId.set(idKey, entry);

        const nameKey = String(item.speciesName || '').toLowerCase().trim();
        if (nameKey && !byLowerName.has(nameKey)) {
          byLowerName.set(nameKey, entry);
        }

        const normKey = normalizeKey(entry.speciesName);
        if (normKey && !byLowerName.has(normKey)) {
          byLowerName.set(normKey, entry);
        }

        // Prefer non-shadow, non-mega base form for baseSlug fallback
        const isVariant =
          idKey.includes('_shadow') ||
          idKey.includes('_mega') ||
          idKey.includes('_primal');
        const baseName = entry.speciesName.replace(/\s*\([^)]*\)\s*/g, '').trim();
        const baseNorm = normalizeKey(baseName);
        if (baseNorm && (!byBaseSlug.has(baseNorm) || !isVariant)) {
          if (!isVariant) {
            byBaseSlug.set(baseNorm, entry);
          } else if (!byBaseSlug.has(baseNorm)) {
            byBaseSlug.set(baseNorm, entry);
          }
        }
      }
    } catch (err: any) {
      console.warn(`[pokemonStatsEngine] Failed to load gamemaster cache: ${err.message}`);
    }
  }

  cachedIndex = { bySpeciesId, byLowerName, byBaseSlug };
  return cachedIndex;
}

/**
 * Resolve a Pokémon name (e.g., "Mega Charizard Y", "Shadow Mewtwo", "Hisuian Samurott",
 * "Necrozma (Dusk Mane)", "Sun Crown Pikachu") to its PvPoke Gamemaster species entry.
 * If `forCatchStats` is true, Mega/Primal prefixes resolve to the base catchable species
 * (since Raid encounters are caught in their non-Mega/non-Primal form).
 */
export function lookupPokemonSpecies(
  rawName: string,
  options?: { forCatchStats?: boolean }
): GamemasterSpeciesEntry | null {
  if (!rawName || typeof rawName !== 'string') return null;
  const index = loadGamemasterIndex();
  const forCatchStats = Boolean(options?.forCatchStats);

  let cleaned = rawName
    .replace(/✨/g, '')
    .replace(/\bwearing\b.*$/i, '')
    .replace(/\bwith\b.*$/i, '')
    .replace(/\bcostume\b.*$/i, '')
    .replace(/\bencounter\b.*$/i, '')
    .replace(/^(sun|moon)\s+crown\s+/i, '')
    .replace(/^dynamax\s+/i, '')
    .replace(/^gigantamax\s+/i, '')
    .replace(/^g-max\s+/i, '')
    .replace(/^clone\s+/i, '')
    .replace(/^armored\s+/i, '')
    .replace(/^(female|male)\s+/i, '')
    .replace(/^shiny\s+/i, '')
    .trim();

  const isShadow = /^shadow\s+/i.test(cleaned) || /\(shadow\)/i.test(cleaned);
  const isMega = /^mega\s+/i.test(cleaned) || /\(mega/i.test(cleaned);
  const isPrimal = /^primal\s+/i.test(cleaned) || /\(primal\)/i.test(cleaned);

  // Strip Shadow prefix for stats lookup (CP formula uses identical base stats)
  let working = cleaned.replace(/^shadow\s+/i, '').replace(/\s*\(shadow\)/gi, '').trim();

  if (forCatchStats) {
    working = working
      .replace(/^mega\s+/i, '')
      .replace(/^primal\s+/i, '')
      .replace(/\s*\(mega[^)]*\)/gi, '')
      .replace(/\s*\(primal\)/gi, '')
      .replace(/\s+[xy]$/i, '')
      .trim();
  }

  const lower = working.toLowerCase();
  const norm = normalizeKey(working);

  // 1. Direct exact matches
  if (index.byLowerName.has(lower)) return index.byLowerName.get(lower)!;
  if (index.bySpeciesId.has(norm)) return index.bySpeciesId.get(norm)!;
  if (index.byLowerName.has(norm)) return index.byLowerName.get(norm)!;

  // 2. Mega / Primal form patterns ("Mega Gengar" -> "gengar_mega", "Mega Charizard Y" -> "charizard_mega_y")
  if (!forCatchStats && (isMega || isPrimal)) {
    const stripped = working
      .replace(/^mega\s+/i, '')
      .replace(/^primal\s+/i, '')
      .trim();
    const megaXMatch = stripped.match(/^(.+?)\s+x$/i);
    const megaYMatch = stripped.match(/^(.+?)\s+y$/i);
    const candidates: string[] = [];
    if (isPrimal) {
      candidates.push(`${normalizeKey(stripped)}_primal`);
    } else if (megaXMatch) {
      candidates.push(`${normalizeKey(megaXMatch[1])}_mega_x`);
    } else if (megaYMatch) {
      candidates.push(`${normalizeKey(megaYMatch[1])}_mega_y`);
    } else {
      candidates.push(`${normalizeKey(stripped)}_mega`);
    }
    for (const c of candidates) {
      if (index.bySpeciesId.has(c)) return index.bySpeciesId.get(c)!;
    }
  }

  // 3. Regional prefix patterns ("Hisuian Samurott" -> "samurott_hisuian")
  const regionalMatch = working.match(/^(alolan|galarian|hisuian|paldean)\s+(.+)$/i);
  if (regionalMatch) {
    const region = regionalMatch[1].toLowerCase();
    const base = normalizeKey(regionalMatch[2]);
    const key = `${base}_${region}`;
    if (index.bySpeciesId.has(key)) return index.bySpeciesId.get(key)!;
  }

  // 4. Form prefix patterns ("Dusk Mane Necrozma" -> "necrozma_dusk_mane", "Origin Forme Dialga" -> "dialga_origin")
  const formAliases: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/^(dusk mane|dawn wings)\s+(.+)$/i, m => `${normalizeKey(m[2])}_${normalizeKey(m[1])}`],
    [/^(black|white)\s+kyurem$/i, m => `kyurem_${m[1].toLowerCase()}`],
    [/^(origin|altered)\s+(?:forme\s+)?(.+)$/i, m => `${normalizeKey(m[2])}_${m[1].toLowerCase()}`],
    [/^(.+?)\s+(origin|altered|therian|incarnate|aria|pirouette|defense|attack|speed|normal)\b.*$/i, m => `${normalizeKey(m[1])}_${m[2].toLowerCase()}`],
    [/^(therian|incarnate)\s+(?:forme\s+)?(.+)$/i, m => `${normalizeKey(m[2])}_${m[1].toLowerCase()}`],
    [/^crowned\s+(sword|shield)\s+(.+)$/i, m => `${normalizeKey(m[2])}_crowned_${m[1].toLowerCase()}`]
  ];

  for (const [regex, toId] of formAliases) {
    const m = working.match(regex);
    if (m) {
      const candidate = toId(m);
      if (index.bySpeciesId.has(candidate)) return index.bySpeciesId.get(candidate)!;
    }
  }

  // 5. Strip parenthetical form and look up base species
  const withoutParens = working.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const baseNorm = normalizeKey(withoutParens);
  if (index.bySpeciesId.has(baseNorm)) return index.bySpeciesId.get(baseNorm)!;
  if (index.byBaseSlug.has(baseNorm)) return index.byBaseSlug.get(baseNorm)!;

  // 6. Last-token species fallback for costume names ("Detective Pikachu", "Festival Pikachu")
  const tokens = withoutParens.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const lastToken = normalizeKey(tokens[tokens.length - 1]);
    if (index.bySpeciesId.has(lastToken)) return index.bySpeciesId.get(lastToken)!;
    if (index.byBaseSlug.has(lastToken)) return index.byBaseSlug.get(lastToken)!;
  }

  // Suppress unused variable warning while keeping intent clear
  void isShadow;
  return null;
}

/**
 * Exact Pokémon GO CP formula:
 * CP = max(10, floor((Atk + IVa) * sqrt(Def + IVd) * sqrt(Sta + IVs) * CPM^2 / 10))
 */
export function calculatePokemonCp(
  baseStats: PokemonBaseStats,
  ivAtk: number,
  ivDef: number,
  ivHp: number,
  cpm: number
): number {
  const atk = baseStats.atk + ivAtk;
  const def = Math.sqrt(baseStats.def + ivDef);
  const hp = Math.sqrt(baseStats.hp + ivHp);
  const raw = Math.floor((atk * def * hp * cpm * cpm) / 10);
  return Math.max(10, raw);
}

export interface ComputedEncounterStats {
  dex: number;
  types: string[];
  weatherBoosts: string[];
  lv15MinCp: number;
  lv15MaxCp: number;
  lv20MinCp: number;
  lv20MaxCp: number;
  lv25MinCp: number;
  lv25MaxCp: number;
  shadowLv20MinCp: number;
  shadowLv25MinCp: number;
  artworkUrl: string;
  shinyArtworkUrl: string;
}

/**
 * Auto-compute Lv 15 / Lv 20 / Lv 25 min & max (100% IV) CP, types, weather boosts,
 * and clean PokeAPI official-artwork URL from our local PvPoke Gamemaster dataset.
 */
export function computeEncounterStats(
  pokemonName: string,
  options?: { isShadow?: boolean }
): ComputedEncounterStats | null {
  const combatSpecies = lookupPokemonSpecies(pokemonName, { forCatchStats: false });
  const catchSpecies = lookupPokemonSpecies(pokemonName, { forCatchStats: true }) || combatSpecies;

  if (!catchSpecies) return null;

  const stats = catchSpecies.baseStats;
  const types = (combatSpecies?.types?.length ? combatSpecies.types : catchSpecies.types) || [];
  const weatherBoosts = deriveWeatherBoostsFromTypes(types);

  const lv15MinCp = calculatePokemonCp(stats, 10, 10, 10, CPM_LEVEL_15);
  const lv15MaxCp = calculatePokemonCp(stats, 15, 15, 15, CPM_LEVEL_15);
  const lv20MinCp = calculatePokemonCp(stats, 10, 10, 10, CPM_LEVEL_20);
  const lv20MaxCp = calculatePokemonCp(stats, 15, 15, 15, CPM_LEVEL_20);
  const lv25MinCp = calculatePokemonCp(stats, 10, 10, 10, CPM_LEVEL_25);
  const lv25MaxCp = calculatePokemonCp(stats, 15, 15, 15, CPM_LEVEL_25);
  const shadowLv20MinCp = calculatePokemonCp(stats, 6, 6, 6, CPM_LEVEL_20);
  const shadowLv25MinCp = calculatePokemonCp(stats, 6, 6, 6, CPM_LEVEL_25);

  const isShadow = options?.isShadow || /^shadow\s+/i.test(pokemonName);
  void isShadow;

  const artworkId = resolvePokeApiId(pokemonName) || catchSpecies.dex;

  return {
    dex: catchSpecies.dex,
    types,
    weatherBoosts,
    lv15MinCp,
    lv15MaxCp,
    lv20MinCp,
    lv20MaxCp,
    lv25MinCp,
    lv25MaxCp,
    shadowLv20MinCp,
    shadowLv25MinCp,
    artworkUrl: `${POKEAPI_ARTWORK_BASE}/${artworkId}.png`,
    shinyArtworkUrl: `${POKEAPI_ARTWORK_BASE}/shiny/${artworkId}.png`
  };
}

export function deriveWeatherBoostsFromTypes(types: string[]): string[] {
  const boosts = new Set<string>();
  for (const t of types) {
    const weather = TYPE_TO_WEATHER[t.toLowerCase().trim()];
    if (weather) boosts.add(weather);
  }
  return Array.from(boosts);
}

export function isProhibitedImageUrl(url?: string): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  return PROHIBITED_IMAGE_HOSTS.some(host => lower.includes(host));
}

let sortedSpeciesNamesCache: string[] | null = null;

function getSortedSpeciesNames(): string[] {
  if (sortedSpeciesNamesCache) return sortedSpeciesNamesCache;
  const index = loadGamemasterIndex();
  const names = new Set<string>();
  for (const entry of index.byBaseSlug.values()) {
    const clean = entry.speciesName.replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (clean.length >= 3) {
      names.add(clean);
    }
  }
  sortedSpeciesNamesCache = Array.from(names).sort((a, b) => b.length - a.length);
  return sortedSpeciesNamesCache;
}

/**
 * Extracts Pokémon species names mentioned inside free-form event titles, summaries,
 * or descriptive research reward text (e.g. "Minior Shower", "Premium Battle Pass, Metagross encounter").
 */
export function extractPokemonNamesFromText(text: string, maxResults: number = 8): string[] {
  if (!text || typeof text !== 'string') return [];
  const lowerText = text.toLowerCase();
  const found: string[] = [];
  const seen = new Set<string>();

  for (const species of getSortedSpeciesNames()) {
    if (found.length >= maxResults) break;
    const spLower = species.toLowerCase();
    // Skip very short ambiguous words unless explicitly matched
    if (spLower.length < 4 && spLower !== 'mew' && spLower !== 'muk') continue;
    if (!lowerText.includes(spLower)) continue;
    const escaped = spLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, 'i');
    if (re.test(text) && !seen.has(spLower)) {
      seen.add(spLower);
      found.push(species);
    }
  }

  return found;
}

/**
 * Resolve a clean, AdSense-safe image URL (PokeAPI BSD-3-Clause official artwork or item sprite).
 * Form-aware: resolves Alolan, Galarian, Hisuian, Paldean, Mega, Primal, Origin, Therian, and Gigantamax
 * PokeAPI IDs via `resolvePokeApiId` with safe base-species fallback for unmapped forms.
 * Strips all leekduck.com, pokemongohub.net, and img.pokemondb.net URLs.
 */
export function resolveCleanPokemonSprite(
  pokemonName: string,
  options?: { isShiny?: boolean; providedUrl?: string }
): string {
  const provided = options?.providedUrl?.trim();
  if (provided && provided.startsWith('http') && !isProhibitedImageUrl(provided)) {
    return provided;
  }

  const isShiny = Boolean(options?.isShiny);

  // 0. Custom Costume Override Registry (Option B) takes priority over PokeAPI fallback
  const customCostume = getCustomCostumeOverride(pokemonName);
  if (customCostume) {
    const chosen = isShiny && customCostume.shinyImageUrl ? customCostume.shinyImageUrl : customCostume.imageUrl;
    if (isSafeCustomAssetUrl(chosen)) {
      return chosen;
    }
  }

  // 1. Form-aware PokeAPI ID resolution (Alolan/Galarian/Hisuian/Paldean/Mega/Primal/Origin/Therian/G-Max/Cosplay/Cap/Trim)
  const pokeApiId = resolvePokeApiId(pokemonName);
  if (pokeApiId) {
    return isShiny
      ? `${POKEAPI_ARTWORK_BASE}/shiny/${pokeApiId}.png`
      : `${POKEAPI_ARTWORK_BASE}/${pokeApiId}.png`;
  }

  // 2. PvPoke Gamemaster species lookup fallback (covers newer species not yet in pokedexMetaIndex)
  const species = lookupPokemonSpecies(pokemonName, { forCatchStats: true });
  if (species?.dex) {
    return isShiny
      ? `${POKEAPI_ARTWORK_BASE}/shiny/${species.dex}.png`
      : `${POKEAPI_ARTWORK_BASE}/${species.dex}.png`;
  }

  // 3. Descriptive encounter reward extraction (e.g. "Premium Battle Pass, Metagross encounter")
  // Check encounter Pokémon BEFORE generic item icons so Pokémon rewards show Pokémon artwork.
  if (pokemonName && (/\bencounters?\b/i.test(pokemonName) || pokemonName.includes('(') || pokemonName.includes(','))) {
    const mentioned = extractPokemonNamesFromText(pokemonName, 1);
    if (mentioned.length > 0) {
      const mentionedId = resolvePokeApiId(mentioned[0]) || lookupPokemonSpecies(mentioned[0], { forCatchStats: true })?.dex;
      if (mentionedId) {
        return isShiny
          ? `${POKEAPI_ARTWORK_BASE}/shiny/${mentionedId}.png`
          : `${POKEAPI_ARTWORK_BASE}/${mentionedId}.png`;
      }
    }
  }

  // 4. Known non-Pokémon item rewards -> compliant local original SVG icons (`/images/items/*.svg`)
  const itemIcon = resolveLocalItemIcon(pokemonName);
  if (itemIcon) {
    return itemIcon;
  }

  return POKEBALL_FALLBACK_ICON;
}

/**
 * Ensures every Pokémon array in `SpecialEventDetails` (`debuts`, `spawns`, `raids[].list`,
 * `eggs[].contents`, `research`, `showcases`) has a valid, form-aware, normal (non-shiny)
 * PokeAPI official-artwork URL — eliminating empty `image: ""` and shiny-by-default URLs.
 */
export function populateSpecialEventDetailsImages(details: SpecialEventDetails): SpecialEventDetails {
  if (!details || typeof details !== 'object') return details;

  const out: SpecialEventDetails = { ...details };

  if (Array.isArray(out.debuts)) {
    out.debuts = out.debuts.map(d => ({
      ...d,
      image: resolveCleanPokemonSprite(d.name, { isShiny: false })
    }));
  }

  if (Array.isArray(out.spawns)) {
    out.spawns = out.spawns.map(s => ({
      ...s,
      image: resolveCleanPokemonSprite(s.name, { isShiny: false })
    }));
  }

  if (Array.isArray(out.raids)) {
    out.raids = out.raids.map(group => ({
      ...group,
      list: Array.isArray(group.list)
        ? group.list.map(boss => ({
            ...boss,
            image: resolveCleanPokemonSprite(boss.name, { isShiny: false })
          }))
        : []
    }));
  }

  if (Array.isArray(out.eggs)) {
    out.eggs = out.eggs.map(group => ({
      ...group,
      contents: Array.isArray(group.contents)
        ? group.contents.map(egg => ({
            ...egg,
            image: resolveCleanPokemonSprite(egg.name, { isShiny: false })
          }))
        : []
    }));
  }

  if (Array.isArray(out.research)) {
    out.research = out.research.map(r => ({
      ...r,
      image: resolveCleanPokemonSprite(r.reward, { isShiny: false })
    }));
  }

  if (Array.isArray(out.showcases)) {
    out.showcases = out.showcases.map(sc => ({
      ...sc,
      pokemonImage: resolveCleanPokemonSprite(sc.pokemonName, { isShiny: false })
    }));
  }

  return out;
}
