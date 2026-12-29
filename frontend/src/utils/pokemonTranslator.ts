import type { Language } from '../data/translations';
import pokemonLocalizedNamesJson from '../data/pokemonLocalizedNames.json';
import { joinLocalizedPokemonNames, splitMultiPokemonNames } from './multiPokemonUtils';

const POKEMON_LOCALIZED_NAMES: Record<string, readonly string[]> = pokemonLocalizedNamesJson;

interface LocalizedNamePair {
  ja: string;
  ru: string;
}

/**
 * Special non-Pokédex entities (Team GO Rocket leaders), hyphenated legacy keys,
 * and catalog gap overrides (e.g. Basculegion RU Cyrillic).
 */
const SPECIAL_NAME_TRANSLATIONS: Record<string, LocalizedNamePair> = {
  'giovanni': { ja: 'サカキ', ru: 'Джованни' },
  'sierra': { ja: 'シエラ', ru: 'Сьерра' },
  'cliff': { ja: 'クリフ', ru: 'Клифф' },
  'arlo': { ja: 'アルロ', ru: 'Арло' },
  'basculegion': { ja: 'イダイトウ', ru: 'Баскулегион' },
  'kyurem-black': { ja: 'ブラックキュレム', ru: 'Чёрный Курем' },
  'kyurem-white': { ja: 'ホワイトキュレム', ru: 'Белый Курем' },
  'nihilego-shadow': { ja: 'シャドウウツロイド', ru: 'Теневой Нихилего' },
  'necrozma-dusk-mane': { ja: 'たそがれのたてがみ ネクロズマ', ru: 'Сумеречная Грива Некрозма' },
  'necrozma-dawn-wings': { ja: 'あかつきのつばさ ネクロズマ', ru: 'Крылья Рассвета Некрозма' },
};

interface PrefixRule {
  match: string;
  ja: string;
  ru: string;
}

/**
 * Ordered prefix rules (longest / most specific first).
 * Supports stacked prefixes such as "Shadow Alolan Marowak" or "Apex Shadow Lugia".
 */
const FORM_PREFIX_RULES: PrefixRule[] = [
  { match: 'crowned sword ', ja: 'けんのおう ', ru: 'Меч Короны ' },
  { match: 'crowned shield ', ja: 'たてのおう ', ru: 'Щит Короны ' },
  { match: 'gigantamax ', ja: 'キョダイマックス ', ru: 'Гигантамакс ' },
  { match: 'dusk mane ', ja: 'たそがれのたてがみ ', ru: 'Сумеречная Грива ' },
  { match: 'dawn wings ', ja: 'あかつきのつばさ ', ru: 'Крылья Рассвета ' },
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
  { match: 'apex ', ja: 'アペックス ', ru: 'Апекс ' },
];

interface SuffixRule {
  needle: string;
  ja: string;
  ru: string;
}

const PAREN_SUFFIX_RULES: SuffixRule[] = [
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
  { needle: 'ultra', ja: '（ウルトラ）', ru: ' (Ультра)' },
];

let speciesLookupCache: Map<string, LocalizedNamePair> | null = null;

function getSpeciesLookup(): Map<string, LocalizedNamePair> {
  if (speciesLookupCache) return speciesLookupCache;

  const map = new Map<string, LocalizedNamePair>();
  for (const [key, pair] of Object.entries(POKEMON_LOCALIZED_NAMES)) {
    map.set(key, { ja: pair[0], ru: pair[1] });
  }

  for (const [key, pair] of Object.entries(SPECIAL_NAME_TRANSLATIONS)) {
    map.set(key, pair);
  }

  speciesLookupCache = map;
  return map;
}

function translateParenSuffix(rawSuffix: string, lang: 'ja' | 'ru'): string {
  const lower = rawSuffix.toLowerCase();
  for (const rule of PAREN_SUFFIX_RULES) {
    if (lower.includes(rule.needle)) {
      return rule[lang];
    }
  }
  return rawSuffix;
}

function translateSinglePokemonName(englishName: string, lang: Language): string {
  if (lang === 'cs' || lang === 'en') return englishName;
  if (!englishName) return englishName;

  const trimmed = englishName.trim();
  const lookup = getSpeciesLookup();

  // 1. Direct match (e.g. exact species, Rocket leaders, or hyphenated legacy keys like "Kyurem-Black")
  const directMatch = lookup.get(trimmed.toLowerCase());
  if (directMatch) {
    return directMatch[lang];
  }

  let working = trimmed;
  let translatedPrefix = '';

  // 2. Strip one or more known form/status prefixes (supports stacked prefixes like "Shadow Alolan Marowak")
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

  // 3. Handle trailing parenthesized form suffix, e.g. " (Alolan)", " (Sun Crown)", " (Crowned Sword)"
  let translatedSuffix = '';
  const formMatch = working.match(/\s*\([^)]+\)$/);
  if (formMatch) {
    const rawSuffix = formMatch[0];
    working = working.slice(0, working.length - rawSuffix.length).trim();
    translatedSuffix = translateParenSuffix(rawSuffix, lang);
  }

  // 4. Handle trailing Mega X / Y suffix, e.g. "Mega Charizard X" -> "Charizard" + " X"
  let megaVariantSuffix = '';
  const xyMatch = working.match(/\s+([XY])$/);
  if (xyMatch) {
    megaVariantSuffix = ` ${xyMatch[1]}`;
    working = working.slice(0, working.length - xyMatch[0].length).trim();
  }

  // 5. Handle hyphenated Shadow suffix, e.g. "Mewtwo-Shadow"
  if (!translatedPrefix && working.toLowerCase().endsWith('-shadow')) {
    translatedPrefix = lang === 'ja' ? 'シャドウ' : 'Теневой ';
    working = working.slice(0, -7).trim();
  }

  const baseMatch = lookup.get(working.toLowerCase());
  if (baseMatch) {
    return `${translatedPrefix}${baseMatch[lang]}${megaVariantSuffix}${translatedSuffix}`;
  }

  return englishName;
}

/**
 * Returns a localized Pokémon name (or compound multi-Pokémon name list) for the requested UI language.
 * - Single names in 'cs' and 'en' preserve the official English Pokémon GO naming convention unchanged.
 * - Compound names (e.g. "Plusle and Minun", "Goldeen, Remoraid, Finneon") are split, translated individually,
 *   and joined with language-appropriate conjunctions (cs: "a", en: "&", ja: "・", ru: "и").
 * - For 'ja' and 'ru', resolves all 1,025 species from pokemonLocalizedNames.json plus form prefixes/suffixes.
 */
export function getPokemonName(englishName: string, lang: Language): string {
  if (!englishName) return englishName;
  const parts = splitMultiPokemonNames(englishName);
  if (parts.length > 1) {
    return joinLocalizedPokemonNames(
      parts.map((part) => translateSinglePokemonName(part, lang)),
      lang
    );
  }
  return translateSinglePokemonName(englishName, lang);
}

export type PokemonStatusTag = 'Shadow' | 'Mega' | 'Primal' | 'Dynamax' | 'Gigantamax';

const STATUS_TAG_TRANSLATIONS: Record<PokemonStatusTag, Record<Language, string>> = {
  Shadow: { cs: 'Shadow', en: 'Shadow', ja: 'シャドウ', ru: 'Теневой' },
  Mega: { cs: 'Mega', en: 'Mega', ja: 'メガ', ru: 'Мега' },
  Primal: { cs: 'Primal', en: 'Primal', ja: 'ゲンシカイキ', ru: 'Первобытный' },
  Dynamax: { cs: 'Dynamax', en: 'Dynamax', ja: 'ダイマックス', ru: 'Динамакс' },
  Gigantamax: { cs: 'Gigantamax', en: 'Gigantamax', ja: 'キョダイマックス', ru: 'Гигантамакс' },
};

/**
 * Translates Pokémon GO status tags across all 4 supported languages.
 */
export function getStatusTagName(tag: PokemonStatusTag, lang: Language): string {
  return STATUS_TAG_TRANSLATIONS[tag]?.[lang] ?? tag;
}
