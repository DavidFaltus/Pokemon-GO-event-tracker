import fs from 'fs';
import path from 'path';
import type { Language } from '../types';

export interface PokemonListEntry {
  name: string;
  canBeShiny?: boolean;
}

const STATUS_PREFIX_RE =
  /^(gigantamax|g-max|dynamax|super\s+mega|primal|shadow|mega)\s+/i;

const COSTUME_CLAUSE_RE =
  /\b(?:wearing|with\s+(?:a|an)\s+|costumed?|holiday|festive|scarf|hat|cap|crown|ribbon|bow|shirt|attire|outfit|visor|flower|glasses|tie|cape|sunglasses)\b/i;

const PLACEHOLDER_RE = /^(?:unannounced|\?+|tba|tbd|mystery|unknown)$/i;

interface LocalizedNamePair {
  ja: string;
  ru: string;
}

const FORM_PREFIX_RULES: Array<{ match: string; ja: string; ru: string }> = [
  { match: 'crowned sword ', ja: 'けんのおう ', ru: 'Меч Короны ' },
  { match: 'crowned shield ', ja: 'たてのおう ', ru: 'Щит Короны ' },
  { match: 'gigantamax ', ja: 'キョダイマックス ', ru: 'Гигантамакс ' },
  { match: 'g-max ', ja: 'キョダイマックス ', ru: 'Гигантамакс ' },
  { match: 'dusk mane ', ja: 'たそがれのたてがみ ', ru: 'Сумеречная Грива ' },
  { match: 'dawn wings ', ja: 'あかつきのつばさ ', ru: 'Крылья Рассвета ' },
  { match: 'super mega ', ja: 'スーパーメガ', ru: 'Супер-Мега ' },
  { match: 'dynamax ', ja: 'ダイマックス ', ru: 'Динамакс ' },
  { match: 'galarian ', ja: 'ガラル', ru: 'Галарский ' },
  { match: 'hisuian ', ja: 'ヒスイ', ru: 'Хисуйский ' },
  { match: 'paldean ', ja: 'パルデア', ru: 'Палдейский ' },
  { match: 'armored ', ja: 'アーマード', ru: 'Бронированный ' },
  { match: 'crowned ', ja: 'おうのすがた ', ru: 'Коронованный ' },
  { match: 'alolan ', ja: 'アローラ', ru: 'Алольский ' },
  { match: 'shadow ', ja: 'シャドウ', ru: 'Теневой ' },
  { match: 'primal ', ja: 'ゲンシ', ru: 'Первобытный ' },
  { match: 'origin ', ja: 'オリジン', ru: 'Оригинальный ' },
  { match: 'black ', ja: 'ブラック', ru: 'Чёрный ' },
  { match: 'white ', ja: 'ホワイト', ru: 'Белый ' },
  { match: 'ultra ', ja: 'ウルトラ', ru: 'Ультра ' },
  { match: 'mega ', ja: 'メガ', ru: 'Мега ' },
  { match: 'apex ', ja: 'アペックス ', ru: 'Апекс ' }
];

const PAREN_SUFFIX_RULES: Array<{ needle: string; ja: string; ru: string }> = [
  { needle: 'crowned sword', ja: '（けんのおう）', ru: ' (Меч Короны)' },
  { needle: 'crowned shield', ja: '（たてのおう）', ru: ' (Щит Короны)' },
  { needle: 'dusk mane', ja: '（たそがれのたてがみ）', ru: ' (Сумеречная Грива)' },
  { needle: 'dawn wings', ja: '（あかつきのつばさ）', ru: ' (Крылья Рассвета)' },
  { needle: 'sun crown', ja: '（太陽の王冠）', ru: ' (Солнечная корона)' },
  { needle: 'moon crown', ja: '（月の王冠）', ru: ' (Лунная корона)' },
  { needle: 'alolan', ja: '（アローラ）', ru: ' (Алольский)' },
  { needle: 'galarian', ja: '（ガラル）', ru: ' (Галарский)' },
  { needle: 'hisuian', ja: '（ヒスイ）', ru: ' (Хисуйский)' },
  { needle: 'paldean', ja: '（パルデア）', ru: ' (Палдейский)' },
  { needle: 'incarnate', ja: '（けしん）', ru: ' (Воплощённый)' },
  { needle: 'therian', ja: '（れいじゅう）', ru: ' (Тотемный)' },
  { needle: 'altered', ja: '（アナザー）', ru: ' (Изменённый)' },
  { needle: 'origin', ja: '（オリジン）', ru: ' (Оригинальный)' },
  { needle: 'normal', ja: '（ノーマル）', ru: ' (Обычный)' },
  { needle: 'armored', ja: '（アーマード）', ru: ' (Бронированный)' },
  { needle: 'black', ja: '（ブラック）', ru: ' (Чёрный)' },
  { needle: 'white', ja: '（ホワイト）', ru: ' (Белый)' },
  { needle: 'ultra', ja: '（ウルトラ）', ru: ' (Ультра)' }
];

let cachedLocalizedNameMap: Map<string, LocalizedNamePair> | null = null;

function getLocalizedNameMap(): Map<string, LocalizedNamePair> {
  if (cachedLocalizedNameMap) return cachedLocalizedNameMap;

  const map = new Map<string, LocalizedNamePair>();
  const candidates = [
    path.resolve(__dirname, '../../data/pokemonLocalizedNames.json'),
    path.resolve(__dirname, '../../../frontend/src/data/pokemonLocalizedNames.json'),
    path.resolve(process.cwd(), 'data/pokemonLocalizedNames.json'),
    path.resolve(process.cwd(), 'frontend/src/data/pokemonLocalizedNames.json'),
    path.resolve(process.cwd(), '../frontend/src/data/pokemonLocalizedNames.json')
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, unknown>;
      for (const [key, val] of Object.entries(raw)) {
        if (Array.isArray(val) && typeof val[0] === 'string' && typeof val[1] === 'string') {
          map.set(key.toLowerCase().trim(), { ja: val[0].trim(), ru: val[1].trim() });
        }
      }
      if (map.size > 100) break;
    } catch {
      // Fall through to next candidate path
    }
  }

  // Fallback overrides
  if (!map.has('basculegion')) {
    map.set('basculegion', { ja: 'イダイトウ', ru: 'Баскулегион' });
  }

  cachedLocalizedNameMap = map;
  return map;
}

/**
 * Splits a raw string on top-level delimiters (outside parentheses) while protecting
 * costume phrases like "Pikachu wearing a red and blue scarf" and English article "a".
 */
function splitTopLevelDelimiters(input: string): string[] {
  const segments: string[] = [];
  let current = '';
  let depth = 0;

  const pushCurrent = () => {
    const cleaned = current.replace(/^[*✨\s]+|[*✨\s]+$/g, '').trim();
    if (cleaned) segments.push(cleaned);
    current = '';
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '（') {
      depth++;
      current += ch;
      continue;
    }
    if (ch === ')' || ch === '）') {
      depth = Math.max(0, depth - 1);
      current += ch;
      continue;
    }

    if (depth === 0) {
      // Single-char unambiguous separators: comma, semicolon, Japanese interpunct, slash, ampersand, plus
      if (ch === ',' || ch === ';' || ch === '・' || ch === '/' || ch === '&' || ch === '+') {
        // Protect costume phrases containing '&' (e.g. "Pikachu wearing a red & blue scarf")
        if (ch === '&' && COSTUME_CLAUSE_RE.test(current)) {
          const rest = input.slice(i + 1);
          if (COSTUME_CLAUSE_RE.test(rest) && !/[,;・/]/.test(rest)) {
            current += ch;
            continue;
          }
        }
        pushCurrent();
        continue;
      }

      // Word-boundary conjunctions: " and ", " a " (CS), " и " (RU)
      if (/\s/.test(ch)) {
        const rest = input.slice(i);
        const conjMatch = rest.match(/^\s+(and|a|и)\s+/i);
        if (conjMatch) {
          const conjWord = conjMatch[1].toLowerCase();
          const afterConj = rest.slice(conjMatch[0].length);
          const beforeTrimmed = current.trim();

          // Never split English indefinite article "a" (e.g. "wearing a hat", "with a ribbon", "in a scarf")
          const isEnglishArticleA =
            conjWord === 'a' &&
            /\b(?:wearing|with|in|holding|carrying|as|for|of|the)\s*$/i.test(beforeTrimmed);

          // Never split "and" inside a costume description ("Pikachu wearing a red and blue scarf")
          const isCostumeConjunction =
            (conjWord === 'and' || conjWord === 'a') &&
            /\b(?:wearing|with\s+(?:a|an))\b/i.test(beforeTrimmed) &&
            !/\b(?:wearing|with\s+(?:a|an))\b/i.test(afterConj) &&
            COSTUME_CLAUSE_RE.test(afterConj);

          if (!isEnglishArticleA && !isCostumeConjunction) {
            pushCurrent();
            i += conjMatch[0].length - 1;
            continue;
          }
        }
      }
    }

    current += ch;
  }

  pushCurrent();
  return segments;
}

/**
 * Canonical deterministic splitter for single or multi-Pokémon strings.
 *
 * Examples:
 * - "Plusle and Minun" -> ["Plusle", "Minun"]
 * - "Plusle & Minun" -> ["Plusle", "Minun"]
 * - "Goldeen, Remoraid, Finneon" -> ["Goldeen", "Remoraid", "Finneon"]
 * - "Dynamax Passimian and Oranguru" -> ["Dynamax Passimian", "Dynamax Oranguru"]
 * - "Shadow Articuno, Zapdos, and Moltres" -> ["Shadow Articuno", "Shadow Zapdos", "Shadow Moltres"]
 * - "Mega Charizard X & Y" -> ["Mega Charizard X", "Mega Charizard Y"]
 * - "Pikachu wearing a red and blue scarf" -> ["Pikachu wearing a red and blue scarf"]
 * - "Mr. Mime & Ho-Oh" -> ["Mr. Mime", "Ho-Oh"]
 */
export function splitMultiPokemonNames(raw: string | null | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw
    .replace(/^[*✨\s]+|[*✨\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!trimmed || PLACEHOLDER_RE.test(trimmed)) return [];

  // Special case: "Mega Charizard X & Y" / "Mega Mewtwo X and Y"
  const xyMatch = trimmed.match(
    /^((?:Mega|Shadow|Dynamax|Gigantamax|Primal)\s+[A-Za-z0-9'’.-]+)\s+([XY])\s*(?:and|&|\/|\+|a|и)\s*([XY])$/i
  );
  if (xyMatch) {
    const base = xyMatch[1].trim();
    return [`${base} ${xyMatch[2].toUpperCase()}`, `${base} ${xyMatch[3].toUpperCase()}`];
  }

  const rawParts = splitTopLevelDelimiters(trimmed)
    .map(p => p.replace(/^[*✨,\s-]+|[*✨,\s-]+$/g, '').trim())
    .filter(p => p.length > 0 && !PLACEHOLDER_RE.test(p));

  if (rawParts.length <= 1) {
    return rawParts;
  }

  // Inherit shared status prefix (e.g. "Dynamax Passimian and Oranguru" -> "Dynamax Oranguru")
  const firstPrefixMatch = rawParts[0].match(STATUS_PREFIX_RE);
  const sharedStatusPrefix = firstPrefixMatch ? firstPrefixMatch[0] : '';

  const expanded: string[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < rawParts.length; i++) {
    let part = rawParts[i];
    if (i > 0 && sharedStatusPrefix && !STATUS_PREFIX_RE.test(part)) {
      part = `${sharedStatusPrefix}${part}`.replace(/\s+/g, ' ').trim();
    }
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      expanded.push(part);
    }
  }

  return expanded;
}

/**
 * Normalizes mixed inputs (single compound string, string[], or { name, canBeShiny }[])
 * into a deduplicated array of individual Pokémon entries with per-Pokémon `canBeShiny`.
 */
export function normalizeMultiPokemonEntries(
  input:
    | string
    | Array<string | { name?: string; canBeShiny?: boolean }>
    | null
    | undefined,
  defaultCanBeShiny: boolean = true
): Array<{ name: string; canBeShiny: boolean }> {
  const results: Array<{ name: string; canBeShiny: boolean }> = [];
  const byKey = new Map<string, number>();

  const pushEntry = (rawName: string, canBeShiny: boolean) => {
    const splitNames = splitMultiPokemonNames(rawName);
    for (const name of splitNames) {
      const key = name.toLowerCase();
      const existingIdx = byKey.get(key);
      if (existingIdx !== undefined) {
        results[existingIdx].canBeShiny = results[existingIdx].canBeShiny || canBeShiny;
      } else {
        byKey.set(key, results.length);
        results.push({ name, canBeShiny });
      }
    }
  };

  if (typeof input === 'string') {
    pushEntry(input, defaultCanBeShiny);
  } else if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === 'string') {
        pushEntry(item, defaultCanBeShiny);
      } else if (item && typeof item === 'object' && typeof item.name === 'string') {
        pushEntry(
          item.name,
          typeof item.canBeShiny === 'boolean' ? item.canBeShiny : defaultCanBeShiny
        );
      }
    }
  }

  return results;
}

/**
 * Translates a single Pokémon name (with form prefixes/suffixes) to the target language.
 * Keeps official English Pokémon GO naming for 'cs' and 'en'.
 */
export function localizeSinglePokemonName(englishName: string, lang: Language): string {
  const trimmed = (englishName || '').trim();
  if (!trimmed || lang === 'cs' || lang === 'en') return trimmed;

  const lookup = getLocalizedNameMap();
  const direct = lookup.get(trimmed.toLowerCase());
  if (direct) return direct[lang];

  let working = trimmed;
  let translatedPrefix = '';

  let matchedPrefix = true;
  while (matchedPrefix) {
    matchedPrefix = false;
    const lowerWorking = working.toLowerCase();
    for (const rule of FORM_PREFIX_RULES) {
      if (lowerWorking.startsWith(rule.match)) {
        translatedPrefix += rule[lang];
        working = working.slice(rule.match.length).trim();
        matchedPrefix = true;
        break;
      }
    }
  }

  let translatedSuffix = '';
  const parenMatch = working.match(/\s*\([^)]+\)$/);
  if (parenMatch) {
    const rawSuffix = parenMatch[0];
    working = working.slice(0, working.length - rawSuffix.length).trim();
    const lowerSuffix = rawSuffix.toLowerCase();
    const rule = PAREN_SUFFIX_RULES.find(r => lowerSuffix.includes(r.needle));
    translatedSuffix = rule ? rule[lang] : rawSuffix;
  }

  let megaVariantSuffix = '';
  const xyMatch = working.match(/\s+([XY])$/);
  if (xyMatch) {
    megaVariantSuffix = ` ${xyMatch[1]}`;
    working = working.slice(0, working.length - xyMatch[0].length).trim();
  }

  const baseMatch = lookup.get(working.toLowerCase());
  if (baseMatch) {
    return `${translatedPrefix}${baseMatch[lang]}${megaVariantSuffix}${translatedSuffix}`;
  }

  return trimmed;
}

/**
 * Joins an array of already-localized names using natural conjunctions for each language:
 * - cs: "Plusle a Minun" / "Goldeen, Remoraid a Finneon"
 * - en: "Plusle & Minun" / "Goldeen, Remoraid & Finneon"
 * - ja: "プラスル・マイナン" / "トサキント・テッポウオ・ケイコウオ"
 * - ru: "Пласл и Майнан" / "Голдин, Реморейд и Финнеон"
 */
export function joinLocalizedNames(names: string[], lang: Language): string {
  const clean = names.map(n => (n || '').trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];

  if (lang === 'ja') {
    return clean.join('・');
  }

  const conj = lang === 'cs' ? ' a ' : lang === 'ru' ? ' и ' : ' & ';
  if (clean.length === 2) {
    return `${clean[0]}${conj}${clean[1]}`;
  }
  return `${clean.slice(0, -1).join(', ')}${conj}${clean[clean.length - 1]}`;
}

/**
 * Splits (if needed), translates each individual Pokémon name, and joins with language conjunctions.
 */
export function formatLocalizedPokemonList(
  namesOrRaw: string | string[],
  lang: Language
): string {
  const parts = Array.isArray(namesOrRaw)
    ? namesOrRaw.flatMap(n => splitMultiPokemonNames(n))
    : splitMultiPokemonNames(namesOrRaw);
  const localized = parts.map(p => localizeSinglePokemonName(p, lang));
  return joinLocalizedNames(localized, lang);
}

/**
 * Builds a 4-language record of localized joined Pokémon names.
 */
export function buildLocalizedPokemonListRecord(
  namesOrRaw: string | string[]
): Record<Language, string> {
  return {
    cs: formatLocalizedPokemonList(namesOrRaw, 'cs'),
    en: formatLocalizedPokemonList(namesOrRaw, 'en'),
    ja: formatLocalizedPokemonList(namesOrRaw, 'ja'),
    ru: formatLocalizedPokemonList(namesOrRaw, 'ru')
  };
}
