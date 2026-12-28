import axios from 'axios';
import { dataStore } from '../dataStore';
import { RawRocketInput, RawRocketPokemonInput } from '../types';

export const FANDOM_MEDIAWIKI_API = 'https://pokemongo.fandom.com/api.php';
export const BULBAPEDIA_MEDIAWIKI_API = 'https://bulbapedia.bulbagarden.net/w/api.php';

const BOT_USER_AGENT = 'PoGoEventsBot/2.0 (+https://pogoevents.app)';
const LIVE_ROCKET_CACHE_KEY = 'live_rocket_lineups_cache';
const DEFAULT_LIVE_ROCKET_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface LiveRocketLineupsResult {
  source: 'fandom-wiki' | 'bulbapedia' | 'cache' | 'none';
  provider: 'fandom-wiki' | 'bulbapedia' | 'none';
  fetchedAt: string;
  lineups: RawRocketInput[];
}

interface LiveRocketCacheEntry {
  source: 'fandom-wiki' | 'bulbapedia';
  fetchedAt: string;
  fetchedAtMs: number;
  lineups: RawRocketInput[];
}

const VALID_POKEMON_TYPES = new Set([
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy'
]);

const REGIONAL_FORMS = new Set(['alolan', 'galarian', 'hisuian', 'paldean']);

function titleCase(str: string): string {
  const s = (str || '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function formatSpeciesWithForm(baseSpecies: string, form?: string): string {
  const cleanBase = baseSpecies.replace(/\[\[|\]\]/g, '').trim();
  if (!cleanBase) return '';
  const cleanForm = (form || '').replace(/\[\[|\]\]/g, '').trim();
  if (!cleanForm) return cleanBase;
  if (cleanBase.toLowerCase().startsWith(cleanForm.toLowerCase() + ' ')) {
    return cleanBase;
  }
  if (REGIONAL_FORMS.has(cleanForm.toLowerCase())) {
    return `${titleCase(cleanForm)} ${cleanBase}`;
  }
  return `${cleanBase} (${cleanForm})`;
}

/**
 * Extracts balanced template calls matching `{{NAME|...}}` or `{{NAME\n|...}}` from MediaWiki wikitext.
 */
function extractTemplateBlocks(wikitext: string, templateName: string): string[] {
  if (!wikitext) return [];
  const results: string[] = [];
  const escaped = templateName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startRegex = new RegExp(`\\{\\{\\s*${escaped}(?=\\s*\\|)`, 'gi');

  let match: RegExpExecArray | null;
  while ((match = startRegex.exec(wikitext)) !== null) {
    const start = match.index;
    let depth = 0;
    let end = -1;
    for (let i = start; i < wikitext.length - 1; i++) {
      if (wikitext[i] === '{' && wikitext[i + 1] === '{') {
        depth++;
        i++;
      } else if (wikitext[i] === '}' && wikitext[i + 1] === '}') {
        depth--;
        i++;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }

    if (end === -1) break;
    results.push(wikitext.slice(start, end));
    startRegex.lastIndex = end;
  }

  return results;
}

/**
 * Splits a template's inner arguments on top-level `|` characters (ignoring nested `{{...}}` and `[[...]]`).
 */
function splitTopLevelPipes(inner: string): string[] {
  const parts: string[] = [];
  let current = '';
  let braceDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    const next = inner[i + 1];

    if (ch === '{' && next === '{') {
      braceDepth++;
      current += '{{';
      i++;
      continue;
    }
    if (ch === '}' && next === '}' && braceDepth > 0) {
      braceDepth--;
      current += '}}';
      i++;
      continue;
    }
    if (ch === '[' && next === '[') {
      bracketDepth++;
      current += '[[';
      i++;
      continue;
    }
    if (ch === ']' && next === ']' && bracketDepth > 0) {
      bracketDepth--;
      current += ']]';
      i++;
      continue;
    }

    if (ch === '|' && braceDepth === 0 && bracketDepth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts;
}

/**
 * Parses all `{{PSM|Species|Type1|Type2|form=...|s}}` templates inside a single slot chunk.
 * Extracts strictly factual game data (species name, types, shiny flag) with zero external URLs.
 */
export function parseFandomPsmSlot(
  slotWikitext: string,
  isEncounter: boolean = false
): RawRocketPokemonInput[] {
  const blocks = extractTemplateBlocks(slotWikitext, 'PSM');
  const results: RawRocketPokemonInput[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const inner = block.slice(2, -2); // strip {{ }}
    const parts = splitTopLevelPipes(inner);
    // parts[0] === 'PSM', parts[1] === species
    const rawSpecies = (parts[1] || '').trim();
    if (!rawSpecies) continue;

    const types: string[] = [];
    let form = '';
    let canBeShiny = false;

    for (let i = 2; i < parts.length; i++) {
      const token = parts[i].trim();
      if (!token) continue;
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        const key = token.slice(0, eqIdx).trim().toLowerCase();
        const val = token.slice(eqIdx + 1).trim();
        if (key === 'form' && val) {
          form = val;
        }
      } else {
        const lowerTok = token.toLowerCase();
        if (lowerTok === 's' || lowerTok === 'shiny') {
          canBeShiny = true;
        } else if (VALID_POKEMON_TYPES.has(lowerTok)) {
          const normalizedType = titleCase(lowerTok);
          if (!types.includes(normalizedType)) {
            types.push(normalizedType);
          }
        }
      }
    }

    const name = formatSpeciesWithForm(rawSpecies, form);
    if (!name) continue;
    const dedupeKey = name.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({
      name,
      ...(types.length > 0 ? { types } : {}),
      ...(isEncounter ? { isEncounter: true } : {}),
      ...(canBeShiny ? { canBeShiny: true } : {})
    });
  }

  return results;
}

/**
 * Parses a `{{GRP|h1=t|white=t|<slot1>|<slot2>|<slot3>}}` block from Pokémon GO Wiki wikitext.
 */
function parseFandomGrpBlock(grpBlock: string): {
  firstPokemon: RawRocketPokemonInput[];
  secondPokemon: RawRocketPokemonInput[];
  thirdPokemon: RawRocketPokemonInput[];
} {
  const inner = grpBlock.slice(2, -2);
  const parts = splitTopLevelPipes(inner).slice(1); // drop 'GRP'

  let h1 = false;
  let h2 = false;
  let h3 = false;
  const positional: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    const kvMatch = trimmed.match(/^([a-z0-9_]+)\s*=\s*(.*)$/i);
    if (kvMatch && !trimmed.includes('{{PSM')) {
      const key = kvMatch[1].toLowerCase();
      const val = kvMatch[2].trim().toLowerCase();
      if (key === 'h1' && val !== '' && val !== 'false' && val !== '0') h1 = true;
      if (key === 'h2' && val !== '' && val !== 'false' && val !== '0') h2 = true;
      if (key === 'h3' && val !== '' && val !== 'false' && val !== '0') h3 = true;
    } else {
      positional.push(trimmed);
    }
  }

  return {
    firstPokemon: parseFandomPsmSlot(positional[0] || '', h1),
    secondPokemon: parseFandomPsmSlot(positional[1] || '', h2),
    thirdPokemon: parseFandomPsmSlot(positional[2] || '', h3)
  };
}

/**
 * Pure parser for Pokémon GO Wiki `Team_GO_Rocket_Leaders` and `Giovanni` wikitext.
 */
export function parseFandomRocketLeadersWikitext(
  leadersWikitext: string,
  giovanniWikitext: string
): RawRocketInput[] {
  const combined = `${giovanniWikitext || ''}\n${leadersWikitext || ''}`;
  const lpBlocks = extractTemplateBlocks(combined, 'LP');
  const results: RawRocketInput[] = [];
  const seen = new Set<string>();

  for (const lpBlock of lpBlocks) {
    const inner = lpBlock.slice(2, -2);
    const parts = splitTopLevelPipes(inner);
    const rawName = (parts[1] || '').trim();
    const lowerName = rawName.toLowerCase();
    if (!['giovanni', 'cliff', 'arlo', 'sierra'].includes(lowerName)) continue;
    if (seen.has(lowerName)) continue;

    const grpBlocks = extractTemplateBlocks(lpBlock, 'GRP');
    if (grpBlocks.length === 0) continue;

    const slots = parseFandomGrpBlock(grpBlocks[0]);
    if (
      slots.firstPokemon.length === 0 &&
      slots.secondPokemon.length === 0 &&
      slots.thirdPokemon.length === 0
    ) {
      continue;
    }

    const canonicalName = titleCase(lowerName);
    seen.add(lowerName);

    results.push({
      name: canonicalName,
      title: lowerName === 'giovanni' ? 'Team GO Rocket Boss' : 'Team GO Rocket Leader',
      firstPokemon: slots.firstPokemon,
      secondPokemon: slots.secondPokemon,
      thirdPokemon: slots.thirdPokemon
    });
  }

  // Canonical order: Giovanni, Cliff, Arlo, Sierra
  const order = ['giovanni', 'cliff', 'arlo', 'sierra'];
  return results.sort((a, b) => order.indexOf(a.name.toLowerCase()) - order.indexOf(b.name.toLowerCase()));
}

/**
 * Pure parser for Pokémon GO Wiki `Team_GO_Rocket_Grunts` wikitext (`{{GP|...}}` templates).
 */
export function parseFandomRocketGruntsWikitext(gruntsWikitext: string): RawRocketInput[] {
  const gpBlocks = extractTemplateBlocks(gruntsWikitext || '', 'GP');
  const results: RawRocketInput[] = [];

  for (const gpBlock of gpBlocks) {
    const inner = gpBlock.slice(2, -2);
    const parts = splitTopLevelPipes(inner).slice(1); // drop 'GP'

    const rawType = (parts[0] || '').trim();
    let label = '';
    const positional: string[] = [];

    for (let i = 1; i < parts.length; i++) {
      const trimmed = parts[i].trim();
      const kvMatch = trimmed.match(/^([a-z0-9_]+)\s*=\s*(.*)$/i);
      if (kvMatch && !trimmed.includes('{{GRP')) {
        if (kvMatch[1].toLowerCase() === '1b') {
          label = kvMatch[2].replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a).trim();
        }
      } else {
        positional.push(trimmed);
      }
    }

    const rawQuote = (positional[0] || '')
      .replace(/<br\s*\/?>/gi, ' / ')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a)
      .replace(/'''?/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const grpBlocks = extractTemplateBlocks(gpBlock, 'GRP');
    if (grpBlocks.length === 0) continue;

    const slots = parseFandomGrpBlock(grpBlocks[0]);
    if (slots.firstPokemon.length === 0 && slots.secondPokemon.length === 0) continue;

    const resolvedType = rawType ? titleCase(rawType) : 'Normal';
    const cleanLabel = label.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const displayName = rawType
      ? `${resolvedType} Grunt`
      : cleanLabel || 'Typeless Grunt';

    // Pick first clean single quote line for phraseEn
    const primaryQuote = rawQuote.split(' / ')[0]?.trim() || rawQuote || "Don't bother, I've already won!";

    results.push({
      name: displayName,
      title: 'Team GO Rocket Grunt',
      type: resolvedType,
      quote: primaryQuote,
      firstPokemon: slots.firstPokemon,
      secondPokemon: slots.secondPokemon,
      thirdPokemon: slots.thirdPokemon
    });
  }

  return results;
}

/**
 * Parses `{{MSP/GO|shadow=yes|size=80|0088A|Grimer|Alolan Grimer|shiny=yes}}` templates
 * from Bulbapedia's `{{go-lineup}}` template.
 */
function parseBulbapediaMspSlot(
  slotWikitext: string,
  isEncounter: boolean = false
): RawRocketPokemonInput[] {
  const blocks = extractTemplateBlocks(slotWikitext, 'MSP/GO');
  const results: RawRocketPokemonInput[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const inner = block.slice(2, -2);
    const parts = splitTopLevelPipes(inner).slice(1); // drop 'MSP/GO'

    const positional: string[] = [];
    let canBeShiny = false;

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim().toLowerCase();
        const val = trimmed.slice(eqIdx + 1).trim().toLowerCase();
        if (key === 'shiny' && val && val !== 'no' && val !== 'false' && val !== '0') {
          canBeShiny = true;
        }
      } else {
        positional.push(trimmed);
      }
    }

    // positional[0] = dex code (e.g. '0088A', '0674'), positional[1] = species, positional[2] = optional display/form name (e.g. 'Alolan Grimer')
    const dexCode = positional[0] || '';
    const species = positional[1] || '';
    const displayOrForm = positional[2] || '';
    if (!species) continue;

    let name = species.trim();
    if (displayOrForm && displayOrForm.toLowerCase() !== species.toLowerCase()) {
      name = displayOrForm.trim();
    } else if (/^\d+A$/i.test(dexCode)) {
      name = `Alolan ${species}`;
    } else if (/^\d+G$/i.test(dexCode)) {
      name = `Galarian ${species}`;
    } else if (/^\d+H$/i.test(dexCode)) {
      name = `Hisuian ${species}`;
    } else if (/^\d+P$/i.test(dexCode)) {
      name = `Paldean ${species}`;
    }

    const dedupeKey = name.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({
      name,
      ...(isEncounter ? { isEncounter: true } : {}),
      ...(canBeShiny ? { canBeShiny: true } : {})
    });
  }

  return results;
}

/**
 * Pure parser for Bulbapedia leader pages (`Giovanni_(GO)`, `Cliff_(GO)`, `Arlo`, `Sierra`).
 */
export function parseBulbapediaLeaderWikitext(
  leaderName: 'Giovanni' | 'Cliff' | 'Arlo' | 'Sierra',
  wikitext: string
): RawRocketInput | null {
  const blocks = extractTemplateBlocks(wikitext || '', 'go-lineup');
  if (blocks.length === 0) return null;

  const block = blocks[0];
  const inner = block.slice(2, -2);
  const parts = splitTopLevelPipes(inner).slice(1);

  let p1 = '';
  let p2 = '';
  let p3 = '';
  let catch1 = false;
  let catch3 = false;

  for (const part of parts) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim().toLowerCase();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (key === 'pokemon1') p1 = val;
    else if (key === 'pokemon2') p2 = val;
    else if (key === 'pokemon3') p3 = val;
    else if (key === 'catch1' && val.toLowerCase() === 'yes') catch1 = true;
    else if (key === 'catch3' && val.toLowerCase() === 'yes') catch3 = true;
  }

  const isGiovanni = leaderName === 'Giovanni';
  const firstPokemon = parseBulbapediaMspSlot(p1, catch1 || !isGiovanni);
  const secondPokemon = parseBulbapediaMspSlot(p2, false);
  const thirdPokemon = parseBulbapediaMspSlot(p3, catch3 || isGiovanni);

  if (firstPokemon.length === 0 && secondPokemon.length === 0 && thirdPokemon.length === 0) {
    return null;
  }

  return {
    name: leaderName,
    title: isGiovanni ? 'Team GO Rocket Boss' : 'Team GO Rocket Leader',
    firstPokemon,
    secondPokemon,
    thirdPokemon
  };
}

function getCacheStoreKey(): string {
  const prefix = process.env.ROTATION_STORE_PREFIX || '';
  return `${prefix}${LIVE_ROCKET_CACHE_KEY}`;
}

async function fetchMediaWikiWikitext(
  apiBase: string,
  page: string,
  httpGet: (url: string) => Promise<any>
): Promise<string> {
  const url = `${apiBase}?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json`;
  const data = await httpGet(url);
  const wikitext = data?.parse?.wikitext?.['*'];
  return typeof wikitext === 'string' ? wikitext : '';
}

/**
 * Politely fetches live Team GO Rocket lineups (Giovanni, Cliff, Arlo, Sierra, and all Grunts)
 * from official community MediaWiki APIs:
 * 1. Primary: Pokémon GO Wiki (`pokemongo.fandom.com/api.php`) — Leaders, Giovanni & all Grunts
 * 2. Secondary fallback: Bulbapedia (`bulbapedia.bulbagarden.net/w/api.php`) — Leaders & Giovanni
 *
 * Strips all external images and prose, returning strictly factual `RawRocketInput[]` with TTL caching.
 */
export async function fetchLiveRocketLineups(options?: {
  force?: boolean;
  ttlMs?: number;
  nowMs?: number;
  allowInTest?: boolean;
  httpGet?: (url: string) => Promise<any>;
}): Promise<LiveRocketLineupsResult> {
  const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');
  if (isTestEnv && !options?.allowInTest && !options?.httpGet) {
    return {
      source: 'none',
      provider: 'none',
      fetchedAt: new Date().toISOString(),
      lineups: []
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? DEFAULT_LIVE_ROCKET_TTL_MS;
  const cacheKey = getCacheStoreKey();

  const cached = await dataStore
    .get<LiveRocketCacheEntry | null>(cacheKey, { defaultValue: null })
    .catch(() => null);

  if (
    !options?.force &&
    cached &&
    Array.isArray(cached.lineups) &&
    cached.lineups.length >= 4 &&
    typeof cached.fetchedAtMs === 'number' &&
    nowMs - cached.fetchedAtMs < ttlMs
  ) {
    return {
      source: 'cache',
      provider: cached.source,
      fetchedAt: cached.fetchedAt,
      lineups: cached.lineups
    };
  }

  const httpGet =
    options?.httpGet ||
    (async <T = any>(url: string): Promise<T> => {
      const res = await axios.get<T>(url, {
        timeout: 12000,
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept: 'application/json'
        }
      });
      return res.data;
    });

  // 1. Primary: Pokémon GO Wiki MediaWiki API (Leaders + Giovanni + Grunts)
  try {
    const [leadersWt, giovanniWt, gruntsWt] = await Promise.all([
      fetchMediaWikiWikitext(FANDOM_MEDIAWIKI_API, 'Team_GO_Rocket_Leaders', httpGet),
      fetchMediaWikiWikitext(FANDOM_MEDIAWIKI_API, 'Giovanni', httpGet),
      fetchMediaWikiWikitext(FANDOM_MEDIAWIKI_API, 'Team_GO_Rocket_Grunts', httpGet)
    ]);

    const leaders = parseFandomRocketLeadersWikitext(leadersWt, giovanniWt);
    const grunts = parseFandomRocketGruntsWikitext(gruntsWt);

    const hasAllLeaders =
      leaders.some(l => l.name === 'Giovanni') &&
      leaders.some(l => l.name === 'Cliff') &&
      leaders.some(l => l.name === 'Arlo') &&
      leaders.some(l => l.name === 'Sierra');

    if (hasAllLeaders) {
      const lineups = [...leaders, ...grunts];
      const entry: LiveRocketCacheEntry = {
        source: 'fandom-wiki',
        fetchedAt: new Date(nowMs).toISOString(),
        fetchedAtMs: nowMs,
        lineups
      };
      await dataStore.set(cacheKey, entry).catch(() => {});
      return {
        source: 'fandom-wiki',
        provider: 'fandom-wiki',
        fetchedAt: entry.fetchedAt,
        lineups
      };
    }
  } catch (err: any) {
    console.warn(`[liveRocketIngest] Fandom MediaWiki API fetch failed: ${err?.message || err}`);
  }

  // 2. Secondary fallback: Bulbapedia MediaWiki API (Leaders + Giovanni)
  try {
    const leaderPages: Array<{ name: 'Giovanni' | 'Cliff' | 'Arlo' | 'Sierra'; page: string }> = [
      { name: 'Giovanni', page: 'Giovanni_(GO)' },
      { name: 'Cliff', page: 'Cliff_(GO)' },
      { name: 'Arlo', page: 'Arlo' },
      { name: 'Sierra', page: 'Sierra' }
    ];

    const parsedLeaders = (
      await Promise.all(
        leaderPages.map(async ({ name, page }) => {
          const wt = await fetchMediaWikiWikitext(BULBAPEDIA_MEDIAWIKI_API, page, httpGet);
          return parseBulbapediaLeaderWikitext(name, wt);
        })
      )
    ).filter((item): item is RawRocketInput => item !== null);

    if (parsedLeaders.length >= 4) {
      // Preserve previously cached grunts if available
      const cachedGrunts = (cached?.lineups || []).filter(
        item => !['giovanni', 'cliff', 'arlo', 'sierra'].includes(item.name.toLowerCase())
      );
      const lineups = [...parsedLeaders, ...cachedGrunts];
      const entry: LiveRocketCacheEntry = {
        source: 'bulbapedia',
        fetchedAt: new Date(nowMs).toISOString(),
        fetchedAtMs: nowMs,
        lineups
      };
      await dataStore.set(cacheKey, entry).catch(() => {});
      return {
        source: 'bulbapedia',
        provider: 'bulbapedia',
        fetchedAt: entry.fetchedAt,
        lineups
      };
    }
  } catch (err: any) {
    console.warn(`[liveRocketIngest] Bulbapedia MediaWiki API fallback failed: ${err?.message || err}`);
  }

  // 3. Stale cache fallback if both live endpoints are unreachable
  if (cached && Array.isArray(cached.lineups) && cached.lineups.length > 0) {
    return {
      source: 'cache',
      provider: cached.source,
      fetchedAt: cached.fetchedAt,
      lineups: cached.lineups
    };
  }

  return {
    source: 'none',
    provider: 'none',
    fetchedAt: new Date(nowMs).toISOString(),
    lineups: []
  };
}
