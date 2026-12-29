import fs from 'fs';
import path from 'path';
import { GEMINI_PRIMARY_MODEL } from '../ai/aiFallbackIngest';
import {
  formatLocalizedPokemonList,
  splitMultiPokemonNames
} from '../ingest/multiPokemonUtils';
import { lookupPokemonSpecies } from '../ingest/pokemonStatsEngine';
import {
  CHANNEL_META,
  SocialChannelKey,
  SocialCopyBundle,
  SocialLanguage,
  SocialQualityReport,
  SocialSceneSprite,
  SocialSummaryMeta,
  SocialVideoSceneSpec,
  SocialWave,
} from '../types/social';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const SITE_ORIGIN = 'https://pogoevents.app';

export interface SocialEventInput {
  eventID: string;
  name: string;
  eventType?: string;
  heading?: string;
  start?: string | null;
  end?: string | null;
  image?: string;
  localizedName?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  editorialSummary?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  localizedBonuses?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string[]>>;
  extraData?: any;
}

export interface SocialEventDetailsInput {
  bonuses?: any[];
  spawns?: any[];
  debuts?: any[];
  raids?: any[];
  eggs?: any[];
  research?: any[];
  featuredAttacks?: any[];
  daySchedules?: any[];
  summaryArchetype?: string;
  localizedName?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  editorialSummary?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  localizedBonuses?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string[]>>;
}

export type SocialInfographicArchetype =
  | 'spotlight'
  | 'community-day'
  | 'raid'
  | 'rocket'
  | 'max'
  | 'season-gopass'
  | 'special-event';

// ── Smart Boundary-Aware Truncation (Never Slices Mid-Word / Mid-Phrase) ────

const EN_DANGLING_TAIL_RE =
  /\s+(?:and|or|the|a|an|of|to|in|for|with|on|at|from|by|as|is|are|your|this|that)$/i;

const EN_WORD_CHAR_RE = /[A-Za-z0-9'\u2019-]/;
const ASCII_TOKEN_CHAR_RE = /[A-Za-z0-9.,:%+-]/;
const KATAKANA_CHAR_RE = /[\u30A0-\u30FFー]/;

/**
 * Truncates text cleanly to `maxLen` characters without cutting English words,
 * numeric tokens, or Japanese katakana phrases mid-word. Appends `…` when trimmed.
 */
export function truncateAtBoundary(
  text: string,
  maxLen: number,
  lang: SocialLanguage = 'en',
  options?: { preserveNewlines?: boolean }
): string {
  const preserveNewlines = Boolean(options?.preserveNewlines);
  const clean = preserveNewlines
    ? String(text || '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : String(text || '')
        .replace(/\s+/g, ' ')
        .trim();

  if (!clean || clean.length <= maxLen) return clean;
  if (maxLen <= 1) return '…';

  const budget = maxLen - 1;
  let head = clean.slice(0, budget);
  const nextChar = clean[budget] || '';

  if (lang === 'ja') {
    // 1. Never cut inside an ASCII word or formatted number (e.g. "2,027", "2027", "POGOEVENTS.APP", "100%")
    if (ASCII_TOKEN_CHAR_RE.test(head[head.length - 1] || '') && ASCII_TOKEN_CHAR_RE.test(nextChar)) {
      let cut = head.length - 1;
      while (cut > 0 && /[A-Za-z0-9.,:%+-]/.test(head[cut - 1])) {
        cut--;
      }
      if (cut >= Math.floor(budget * 0.45)) {
        head = head.slice(0, cut);
      }
    }

    // 2. If cutting inside a katakana word (e.g. "ダイマックスコイキング"), backtrack to a clean phrase boundary
    if (KATAKANA_CHAR_RE.test(head[head.length - 1] || '') && KATAKANA_CHAR_RE.test(nextChar)) {
      let boundary = -1;
      for (let i = head.length - 1; i >= Math.floor(budget * 0.45); i--) {
        const ch = head[i];
        if (/[。、！？・／\s\n「」『』（）【】〜～：:]/.test(ch)) {
          boundary = i;
          break;
        }
        // Clean boundary right before the start of the broken katakana run
        if (!KATAKANA_CHAR_RE.test(ch) && KATAKANA_CHAR_RE.test(head[i + 1] || '')) {
          boundary = i + 1;
          break;
        }
      }
      if (boundary >= Math.floor(budget * 0.45)) {
        head = head.slice(0, boundary);
      }
    } else if (!/[。、！？・／\s\n」』）】]/.test(head[head.length - 1] || '') && !/[。、！？・／\s\n「『（【]/.test(nextChar)) {
      // Prefer an existing Japanese punctuation/clause delimiter near the end if close
      for (let i = head.length - 1; i >= Math.floor(budget * 0.72); i--) {
        if (/[。、！？・／\s\n]/.test(head[i])) {
          head = head.slice(0, i);
          break;
        }
      }
    }

    // Strip dangling trailing punctuation, particles-only fragments, or unclosed opening brackets
    head = head.replace(/[「『（【\s、。・／〜～：:,;\-–—]+$/g, '');
    // Avoid leaving an unclosed trailing opening quote/bracket inside the final few chars
    const openMatch = head.match(/[「『（【][^」』）】]{0,3}$/);
    if (openMatch && openMatch.index !== undefined && openMatch.index >= Math.floor(budget * 0.45)) {
      head = head.slice(0, openMatch.index).replace(/[「『（【\s、。・／〜～：:,;\-–—]+$/g, '');
    }

    if (!head) {
      head = clean.slice(0, budget);
    }
    return `${head}…`;
  }

  // English / Latin boundary-aware truncation
  if (EN_WORD_CHAR_RE.test(head[head.length - 1] || '') && EN_WORD_CHAR_RE.test(nextChar)) {
    let lastBreak = -1;
    for (let i = head.length - 1; i >= Math.floor(budget * 0.4); i--) {
      if (/[\s,.;:!?•—–/|\n]/.test(head[i])) {
        lastBreak = i;
        break;
      }
    }
    if (lastBreak >= Math.floor(budget * 0.4)) {
      head = head.slice(0, lastBreak);
    }
  }

  // Trim trailing punctuation/connectors and avoid dangling prepositions/articles
  head = head.replace(/[\s,.;:!?•—–\-/|(\[]+$/g, '');
  const strippedDangling = head.replace(EN_DANGLING_TAIL_RE, '').trim();
  if (strippedDangling.length >= Math.floor(budget * 0.5)) {
    head = strippedDangling.replace(/[\s,.;:!?•—–\-/|(\[]+$/g, '');
  }

  if (!head) {
    head = clean.slice(0, budget).trimEnd();
  }
  return `${head}…`;
}

function stripJaCornerQuotes(text: string): string {
  return String(text || '')
    .replace(/[「」『』]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a clause for spoken TTS voiceover: NEVER appends `…`, trims trailing
 * punctuation cleanly so callers don't create `….` / `…!`, and strips nested
 * Japanese corner quotes when wrapping inside outer `「...」`.
 */
export function formatSpokenClause(
  text: string,
  maxLen: number,
  lang: SocialLanguage = 'en',
  options?: { stripJaQuotes?: boolean }
): string {
  let clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (lang === 'ja' && options?.stripJaQuotes) {
    clean = stripJaCornerQuotes(clean);
  }
  clean = clean.replace(/[.!?。！？…]+$/g, '').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;

  const head = clean.slice(0, maxLen);

  if (lang === 'ja') {
    // Prefer a clean Japanese clause boundary before maxLen (never append … to spoken VO)
    let cut = -1;
    for (let i = head.length - 1; i >= Math.floor(maxLen * 0.5); i--) {
      if (/[。、！？・\s]/.test(head[i])) {
        cut = i;
        break;
      }
    }
    if (cut >= Math.floor(maxLen * 0.5)) {
      return head.slice(0, cut).replace(/[「『（【\s、。・／〜～：:,;\-–—.!?…]+$/g, '').trim();
    }
    return truncateAtBoundary(clean, maxLen, 'ja')
      .replace(/…+$/g, '')
      .replace(/[「『（【\s、。・／〜～：:,;\-–—.!?…]+$/g, '')
      .trim();
  }

  // English: prefer sentence/clause punctuation, otherwise clean word boundary with no `…`
  let clauseCut = -1;
  for (let i = head.length - 1; i >= Math.floor(maxLen * 0.55); i--) {
    if (/[.!?;—–]/.test(head[i]) || (head[i] === ',' && head[i + 1] === ' ')) {
      clauseCut = i;
      break;
    }
  }
  if (clauseCut >= Math.floor(maxLen * 0.55)) {
    return head.slice(0, clauseCut).replace(/[\s,.;:!?•—–\-/|(\[…]+$/g, '').trim();
  }
  return truncateAtBoundary(clean, maxLen, 'en')
    .replace(/…+$/g, '')
    .replace(/[\s,.;:!?•—–\-/|(\[…]+$/g, '')
    .trim();
}

/**
 * Final voiceover hygiene guard: removes ellipsis fragments and double punctuation
 * (`….`, `…!`, `…。`) so TTS never reads cut-off fragments.
 */
function sanitizeVoiceover(text: string, lang: SocialLanguage = 'en'): string {
  let out = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/…+([.!?。！？])/g, '$1')
    .replace(/\.{2,}/g, '.')
    .replace(/。{2,}/g, '。')
    .replace(/…+/g, '')
    .replace(/「\s*」/g, '')
    .trim();
  if (lang === 'en') {
    out = out.replace(/\s+([.!?,;:])/g, '$1');
  }
  return out;
}

// ── Official Japanese Pokémon Name & Label Localization ─────────────────────

const BUILTIN_POKEMON_JA: Record<string, string> = {
  bulbasaur: 'フシギダネ',
  ivysaur: 'フシギソウ',
  venusaur: 'フシギバナ',
  charmander: 'ヒトカゲ',
  charmeleon: 'リザード',
  charizard: 'リザードン',
  squirtle: 'ゼニガメ',
  wartortle: 'カメール',
  blastoise: 'カメックス',
  caterpie: 'キャタピー',
  butterfree: 'バタフリー',
  pikachu: 'ピカチュウ',
  raichu: 'ライチュウ',
  meowth: 'ニャース',
  machop: 'ワンリキー',
  machamp: 'カイリキー',
  gastly: 'ゴース',
  haunter: 'ゴースト',
  gengar: 'ゲンガー',
  krabby: 'クラブ',
  kingler: 'キングラー',
  chansey: 'ラッキー',
  magikarp: 'コイキング',
  gyarados: 'ギャラドス',
  lapras: 'ラプラス',
  ditto: 'メタモン',
  eevee: 'イーブイ',
  snorlax: 'カビゴン',
  articuno: 'フリーザー',
  zapdos: 'サンダー',
  moltres: 'ファイヤー',
  dratini: 'ミニリュウ',
  dragonite: 'カイリュー',
  mewtwo: 'ミュウツー',
  mew: 'ミュウ',
  chikorita: 'チコリータ',
  cyndaquil: 'ヒノアラシ',
  totodile: 'ワニノコ',
  togepi: 'トゲピー',
  blissey: 'ハピナス',
  raikou: 'ライコウ',
  entei: 'エンテイ',
  suicune: 'スイクン',
  larvitar: 'ヨーギラス',
  tyranitar: 'バンギラス',
  lugia: 'ルギア',
  'ho-oh': 'ホウオウ',
  celebi: 'セレビィ',
  treecko: 'キモリ',
  torchic: 'アチャモ',
  mudkip: 'ミズゴロウ',
  ralts: 'ラルトス',
  gardevoir: 'サーナイト',
  absol: 'アブソル',
  bagon: 'タツベイ',
  salamence: 'ボーマンダ',
  beldum: 'ダンバル',
  metagross: 'メタグロス',
  regirock: 'レジロック',
  regice: 'レジアイス',
  registeel: 'レジスチル',
  latias: 'ラティアス',
  latios: 'ラティオス',
  kyogre: 'カイオーガ',
  groudon: 'グラードン',
  rayquaza: 'レックウザ',
  deoxys: 'デオキシス',
  gible: 'フカマル',
  garchomp: 'ガブリアス',
  riolu: 'リオル',
  lucario: 'ルカリオ',
  dialga: 'ディアルガ',
  palkia: 'パルキア',
  heatran: 'ヒードラン',
  regigigas: 'レジギガス',
  giratina: 'ギラティナ',
  cresselia: 'クレセリア',
  darkrai: 'ダークライ',
  drilbur: 'モグリュー',
  excadrill: 'ドリュウズ',
  axew: 'キバゴ',
  deino: 'モノズ',
  larvesta: 'メラルバ',
  cobalion: 'コバルオン',
  terrakion: 'テラキオン',
  virizion: 'ビリジオン',
  tornadus: 'トルネロス',
  thundurus: 'ボルトロス',
  reshiram: 'レシラム',
  zekrom: 'ゼクロム',
  landorus: 'ランドロス',
  kyurem: 'キュレム',
  genesect: 'ゲノセクト',
  froakie: 'ケロマツ',
  greninja: 'ゲッコウガ',
  xerneas: 'ゼルネアス',
  yveltal: 'イベルタル',
  zygarde: 'ジガルデ',
  diancie: 'ディアンシー',
  rowlet: 'モクロー',
  litten: 'ニャビー',
  popplio: 'アシマリ',
  primarina: 'アシレーヌ',
  'tapu koko': 'カプ・コケコ',
  'tapu lele': 'カプ・テテフ',
  'tapu bulu': 'カプ・ブルル',
  'tapu fini': 'カプ・レヒレ',
  solgaleo: 'ソルガレオ',
  lunala: 'ルナアーラ',
  necrozma: 'ネクロズマ',
  meltan: 'メルタン',
  melmetal: 'メルメタル',
  grookey: 'サルノリ',
  rillaboom: 'ゴリランダー',
  scorbunny: 'ヒバニー',
  cinderace: 'エースバーン',
  sobble: 'メッソン',
  inteleon: 'インテレオン',
  skwovet: 'ホシガリス',
  rookidee: 'ココガラ',
  wooloo: 'ウールー',
  toxtricity: 'ストリンダー',
  falinks: 'タイレーツ',
  dreepy: 'ドラメシヤ',
  zacian: 'ザシアン',
  zamazenta: 'ザマゼンタ',
  eternatus: 'ムゲンダイナ',
  kubfu: 'ダクマ',
  urshifu: 'ウーラオス',
  regieleki: 'レジエレキ',
  regidrago: 'レジドラゴ',
  sprigatito: 'ニャオハ',
  fuecoco: 'ホゲータ',
  quaxly: 'クワッス',
  charcadet: 'カルボウ',
  tinkatink: 'カヌチャン',
  giovanni: 'サカキ',
  sierra: 'シエラ',
  cliff: 'クリフ',
  arlo: 'アルロ',
  'kyurem-black': 'ブラックキュレム',
  'kyurem-white': 'ホワイトキュレム',
  'necrozma-dusk-mane': 'たそがれのたてがみ ネクロズマ',
  'necrozma-dawn-wings': 'あかつきのつばさ ネクロズマ',
};

const JA_FORM_PREFIX_RULES: Array<{ match: string; ja: string }> = [
  { match: 'crowned sword ', ja: 'けんのおう ' },
  { match: 'crowned shield ', ja: 'たてのおう ' },
  { match: 'gigantamax ', ja: 'キョダイマックス ' },
  { match: 'dusk mane ', ja: 'たそがれのたてがみ ' },
  { match: 'dawn wings ', ja: 'あかつきのつばさ ' },
  { match: 'dynamax ', ja: 'ダイマックス ' },
  { match: 'galarian ', ja: 'ガラル' },
  { match: 'hisuian ', ja: 'ヒスイ' },
  { match: 'paldean ', ja: 'パルデア' },
  { match: 'armored ', ja: 'アーマード' },
  { match: 'crowned ', ja: 'おうのすがた ' },
  { match: 'alolan ', ja: 'アローラ' },
  { match: 'shadow ', ja: 'シャドウ' },
  { match: 'primal ', ja: 'ゲンシ' },
  { match: 'origin ', ja: 'オリジン' },
  { match: 'black ', ja: 'ブラック' },
  { match: 'white ', ja: 'ホワイト' },
  { match: 'ultra ', ja: 'ウルトラ' },
  { match: 'mega ', ja: 'メガ' },
  { match: 'apex ', ja: 'アペックス ' },
];

const JA_PAREN_SUFFIX_RULES: Array<{ needle: string; ja: string }> = [
  { needle: 'crowned sword', ja: '（けんのおう）' },
  { needle: 'crowned shield', ja: '（たてのおう）' },
  { needle: 'dusk mane', ja: '（たそがれのたてがみ）' },
  { needle: 'dawn wings', ja: '（あかつきのつばさ）' },
  { needle: 'sun crown', ja: '（太陽の王冠）' },
  { needle: 'moon crown', ja: '（月の王冠）' },
  { needle: 'alolan', ja: '（アローラ）' },
  { needle: 'galarian', ja: '（ガラル）' },
  { needle: 'hisuian', ja: '（ヒスイ）' },
  { needle: 'paldean', ja: '（パルデア）' },
  { needle: 'incarnate', ja: '（けしん）' },
  { needle: 'therian', ja: '（れいじゅう）' },
  { needle: 'altered', ja: '（アナザー）' },
  { needle: 'origin', ja: '（オリジン）' },
  { needle: 'normal', ja: '（ノーマル）' },
  { needle: 'armored', ja: '（アーマード）' },
  { needle: 'black', ja: '（ブラック）' },
  { needle: 'white', ja: '（ホワイト）' },
  { needle: 'ultra', ja: '（ウルトラ）' },
];

let pokemonJaLookupCache: Map<string, string> | null = null;

function getPokemonJaLookup(): Map<string, string> {
  if (pokemonJaLookupCache) return pokemonJaLookupCache;

  const map = new Map<string, string>();
  const candidatePaths = [
    path.resolve(__dirname, '../../data/pokemonLocalizedNames.json'),
    path.resolve(__dirname, '../../../frontend/src/data/pokemonLocalizedNames.json'),
    path.resolve(process.cwd(), 'data/pokemonLocalizedNames.json'),
    path.resolve(process.cwd(), 'frontend/src/data/pokemonLocalizedNames.json'),
    path.resolve(process.cwd(), '../frontend/src/data/pokemonLocalizedNames.json'),
  ];

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
        for (const [key, value] of Object.entries(parsed)) {
          if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim()) {
            map.set(key.toLowerCase(), value[0].trim());
          } else if (typeof value === 'string' && value.trim()) {
            map.set(key.toLowerCase(), value.trim());
          }
        }
        if (map.size > 100) break;
      }
    } catch {
      // Ignore missing/unreadable optional catalog file and fall back cleanly
    }
  }

  for (const [key, jaName] of Object.entries(BUILTIN_POKEMON_JA)) {
    if (!map.has(key)) {
      map.set(key, jaName);
    }
  }

  pokemonJaLookupCache = map;
  return map;
}

/**
 * Localizes a Pokémon name (including Dynamax/Gigantamax/Mega/Shadow/Regional forms)
 * to official Japanese katakana when `lang === 'ja'`.
 */
export function localizePokemonName(rawName: string, lang: SocialLanguage): string {
  const cleaned = String(rawName || '')
    .replace(/\s+wearing.*$/i, '')
    .trim();
  if (!cleaned) return cleaned;

  // Handle compound multi-Pokémon names cleanly (e.g. "Plusle and Minun" -> "プラスル・マイナン" / "Plusle & Minun")
  const splitParts = splitMultiPokemonNames(cleaned);
  if (splitParts.length > 1) {
    return formatLocalizedPokemonList(splitParts, lang);
  }

  if (lang !== 'ja') return cleaned;

  const lookup = getPokemonJaLookup();
  const direct = lookup.get(cleaned.toLowerCase());
  if (direct) return direct;

  let working = cleaned;
  let translatedPrefix = '';

  let matchedPrefix = true;
  while (matchedPrefix) {
    matchedPrefix = false;
    const lower = working.toLowerCase();
    for (const rule of JA_FORM_PREFIX_RULES) {
      if (lower.startsWith(rule.match)) {
        translatedPrefix += rule.ja;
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
    const rule = JA_PAREN_SUFFIX_RULES.find((r) => lowerSuffix.includes(r.needle));
    translatedSuffix = rule ? rule.ja : rawSuffix;
  }

  let megaVariantSuffix = '';
  const xyMatch = working.match(/\s+([XY])$/);
  if (xyMatch) {
    megaVariantSuffix = ` ${xyMatch[1]}`;
    working = working.slice(0, working.length - xyMatch[0].length).trim();
  }

  if (!translatedPrefix && working.toLowerCase().endsWith('-shadow')) {
    translatedPrefix = 'シャドウ';
    working = working.slice(0, -7).trim();
  }

  const base = lookup.get(working.toLowerCase());
  if (base) {
    return `${translatedPrefix}${base}${megaVariantSuffix}${translatedSuffix}`;
  }

  // Fallback for unknown species with recognized prefix (e.g. "Dynamax Foo")
  if (translatedPrefix) {
    return `${translatedPrefix}${working}${megaVariantSuffix}${translatedSuffix}`;
  }

  return cleaned;
}

/**
 * Localizes sprite badge/tag strings cleanly for JA so no English "Shiny ✨" / "Featured" leaks.
 */
export function localizeSpriteTag(tag: string | undefined, lang: SocialLanguage): string {
  const raw = String(tag || '').trim();
  if (lang !== 'ja') {
    return raw || 'Featured ✨';
  }
  if (!raw) return 'ピックアップ ✨';

  const lower = raw.toLowerCase();
  const eggDistMatch = raw.match(/(\d+\s*km)\s*(?:egg)?/i);
  if (lower.includes('egg') || eggDistMatch) {
    return eggDistMatch ? `${eggDistMatch[1].replace(/\s+/g, '')}タマゴ ✨` : 'タマゴ ✨';
  }
  if (lower.includes('shiny') && lower.includes('debut')) return '色違い初登場 ✨';
  if (lower.includes('new shiny')) return '色違い初登場 ✨';
  if (lower.includes('shiny')) return '色違い ✨';
  if (lower.includes('gigantamax')) return 'キョダイマックス';
  if (lower.includes('dynamax')) return 'ダイマックス';
  if (lower.includes('mega raid')) return 'メガレイド';
  if (lower.includes('shadow raid')) return 'シャドウレイド';
  if (lower.includes('5★') || lower.includes('5-star')) return '5★レイド';
  if (lower.includes('raid')) return 'レイド';
  if (lower.includes('research')) return lower.includes('✨') ? 'リサーチ ✨' : 'リサーチ';
  if (lower.includes('debut')) return '初登場 ✨';
  if (lower.includes('costume')) return '衣装 ✨';
  if (lower.includes('featured')) return lower.includes('✨') ? 'ピックアップ ✨' : 'ピックアップ';
  if (lower.includes('event')) return 'イベント ✨';
  if (lower.includes('wild') || lower.includes('spawn')) return '野生出現';
  return raw;
}

function localizeEnglishEventTitleFallback(rawTitle: string): string {
  const trimmed = String(rawTitle || '').trim();
  if (!trimmed) return '';
  // Already contains Japanese characters
  if (/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(trimmed)) {
    return trimmed;
  }

  const maxMondayMatch = trimmed.match(/^(.+?)\s+during\s+max\s+monday$/i);
  if (maxMondayMatch) {
    const mon = localizePokemonName(maxMondayMatch[1].trim(), 'ja');
    return `${mon} マックスマンデー`;
  }

  const spotlightMatch = trimmed.match(/^(.+?)\s+spotlight\s+hour$/i);
  if (spotlightMatch) {
    const mon = localizePokemonName(spotlightMatch[1].trim(), 'ja');
    return `${mon} スポットライトアワー`;
  }

  const cdMatch = trimmed.match(/^(.+?)\s+community\s+day(?:\s+classic)?$/i);
  if (cdMatch) {
    const mon = localizePokemonName(cdMatch[1].trim(), 'ja');
    const classic = /classic/i.test(trimmed) ? '（復刻）' : '';
    return `${mon} コミュニティ・デイ${classic}`;
  }

  const raidHourMatch = trimmed.match(/^(.+?)\s+raid\s+hour$/i);
  if (raidHourMatch) {
    const boss = localizePokemonName(raidHourMatch[1].trim(), 'ja');
    return `${boss} レイドアワー`;
  }

  const raidDayMatch = trimmed.match(/^(.+?)\s+raid\s+day$/i);
  if (raidDayMatch) {
    const boss = localizePokemonName(raidDayMatch[1].trim(), 'ja');
    return `${boss} レイド・デイ`;
  }

  const raidBattlesMatch = trimmed.match(/^(.+?)\s+(?:mega\s+)?raid\s+battles?$/i);
  if (raidBattlesMatch) {
    const boss = localizePokemonName(raidBattlesMatch[1].trim(), 'ja');
    return `${boss} レイドバトル`;
  }

  if (/team\s+go\s+rocket/i.test(trimmed)) {
    return 'GOロケット団占拠イベント';
  }

  return trimmed;
}

function getLocalizedTitle(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage
): string {
  if (lang === 'ja') {
    const explicitJa = (event.localizedName?.ja || details?.localizedName?.ja || '').trim();
    if (explicitJa) return explicitJa;
    const baseEn = (event.localizedName?.en || details?.localizedName?.en || event.name || '').trim();
    return localizeEnglishEventTitleFallback(baseEn);
  }
  return (
    event.localizedName?.en ||
    details?.localizedName?.en ||
    event.name ||
    ''
  ).trim();
}

function getLocalizedBonuses(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage
): string[] {
  // Prefer concise curated details.bonuses[i].text[lang] over long raw scraped event.localizedBonuses
  if (Array.isArray(details?.bonuses) && details.bonuses.length > 0) {
    const structured = details.bonuses
      .map((b: any) => {
        if (typeof b === 'string') return b;
        if (b?.text && typeof b.text === 'object') return b.text[lang] || b.text.en || '';
        return b?.text || '';
      })
      .map((s: string) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (structured.length > 0) return structured;
  }
  const fromDetails = details?.localizedBonuses?.[lang];
  if (Array.isArray(fromDetails) && fromDetails.length > 0) {
    return fromDetails.map((b) => String(b).trim()).filter(Boolean).slice(0, 5);
  }
  const fromEvent = event.localizedBonuses?.[lang];
  if (Array.isArray(fromEvent) && fromEvent.length > 0) {
    return fromEvent.map((b) => String(b).trim()).filter(Boolean).slice(0, 5);
  }
  return [];
}

function extractDexIdFromUrl(url?: string): number | null {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/\/(\d+)\.(?:png|webp)(?:\?|$)/i);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return Number.isFinite(num) && num > 0 && num < 2000 ? num : null;
}

export function extractFeaturedSprites(
  event: SocialEventInput,
  details?: SocialEventDetailsInput,
  lang: SocialLanguage = 'en'
): SocialSceneSprite[] {
  const sprites: SocialSceneSprite[] = [];
  const seen = new Set<number>();

  const pushSprite = (name?: string, image?: string, dexId?: number | null, tag?: string) => {
    const splitNames = name ? splitMultiPokemonNames(name) : [];
    if (splitNames.length > 1) {
      for (const part of splitNames) {
        const sp = lookupPokemonSpecies(part, { forCatchStats: true });
        pushSprite(part, undefined, sp?.dex ?? null, tag);
      }
      return;
    }
    const resolvedDex =
      dexId && dexId > 0
        ? dexId
        : extractDexIdFromUrl(image) ||
          (name ? lookupPokemonSpecies(name, { forCatchStats: true })?.dex ?? null : null);
    if (!resolvedDex || seen.has(resolvedDex)) return;
    seen.add(resolvedDex);
    const baseName = (name || `Pokémon #${resolvedDex}`).replace(/\s+wearing.*$/i, '').trim();
    sprites.push({
      name: localizePokemonName(baseName, lang),
      dexId: resolvedDex,
      tag: localizeSpriteTag(tag || 'Featured ✨', lang),
    });
  };

  // Spotlight Hour (prefer structured list[] for per-Pokémon shiny & sprites)
  const spotlightData = event.extraData?.spotlight;
  if (spotlightData) {
    if (Array.isArray(spotlightData.list) && spotlightData.list.length > 0) {
      for (const item of spotlightData.list) {
        pushSprite(item?.name, item?.image, item?.dexId, item?.canBeShiny ? 'Shiny ✨' : 'Spotlight');
      }
    } else if (spotlightData.name) {
      for (const part of splitMultiPokemonNames(spotlightData.name)) {
        pushSprite(part, undefined, null, spotlightData.canBeShiny ? 'Shiny ✨' : 'Spotlight');
      }
    }
  }

  // Max Battles / Max Mondays bosses
  const maxBossesList = event.extraData?.maxbattles?.bosses;
  if (Array.isArray(maxBossesList)) {
    for (const b of maxBossesList) {
      if (typeof b === 'string') {
        pushSprite(b, undefined, null, 'Max ✨');
      } else if (b?.name) {
        pushSprite(b.name, b.image, b.dexId || b.meta?.dexId, b.canBeShiny ? 'Shiny ✨' : 'Max');
      }
    }
  }

  const raidBossesList = event.extraData?.raidbattles?.bosses;
  if (Array.isArray(raidBossesList)) {
    for (const b of raidBossesList) {
      if (typeof b === 'string') {
        pushSprite(b, undefined, null, 'Raid');
        continue;
      }
      pushSprite(
        b?.name,
        b?.image,
        b?.dexId || b?.meta?.dexId,
        b?.canBeShiny ? 'Shiny ✨' : 'Raid'
      );
    }
  }

  const previewList = event.extraData?.summaryPreview?.featuredPokemon;
  if (Array.isArray(previewList)) {
    for (const p of previewList) {
      pushSprite(
        p.name,
        p.image,
        p.dexId || p.meta?.dexId,
        p.badge || (p.isShinyAvailable ? 'Shiny ✨' : 'Featured')
      );
    }
  }

  const flatRaids: any[] = [];
  if (Array.isArray(details?.raids)) {
    for (const entry of details.raids) {
      if (Array.isArray(entry?.list)) {
        flatRaids.push(...entry.list);
      } else if (entry) {
        flatRaids.push(entry);
      }
    }
  }

  for (const list of [details?.debuts, flatRaids, details?.spawns]) {
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      pushSprite(
        p.name,
        p.image,
        p.meta?.dexId || p.dexId,
        p.isShinyAvailable || p.canBeShiny ? 'Shiny ✨' : 'Featured'
      );
    }
  }

  if (Array.isArray(details?.eggs)) {
    for (const group of details.eggs) {
      const contents = Array.isArray(group?.contents) ? group.contents : [];
      for (const p of contents) {
        pushSprite(p.name, p.image, p.meta?.dexId || p.dexId, `${group.distance || 'Egg'} ✨`);
      }
    }
  }

  if (Array.isArray(details?.research)) {
    for (const r of details.research) {
      const items = Array.isArray(r?.rewardItems) ? r.rewardItems : [];
      for (const item of items) {
        if (item?.kind === 'pokemon') {
          pushSprite(
            item.name,
            item.image,
            item.meta?.dexId,
            item.isShinyAvailable ? 'Research ✨' : 'Research'
          );
        }
      }
    }
  }

  if (sprites.length === 0) {
    sprites.push({
      name: localizePokemonName('Pikachu', lang),
      dexId: 25,
      tag: localizeSpriteTag('Event ✨', lang),
    });
  }

  return sprites.slice(0, 8);
}

/**
 * Canonical infographic archetype classifier mirrored from frontend `EventInfographicRouter.tsx`
 * so video voiceover and `slideIndex` stay 1-to-1 synced with the actual rendered poster.
 */
export function resolveSocialInfographicArchetype(
  event: SocialEventInput,
  details?: SocialEventDetailsInput
): SocialInfographicArchetype {
  const type = (event.eventType || '').toLowerCase().trim();
  const rawName = typeof event.name === 'string' ? event.name : '';
  const name = rawName.toLowerCase();
  const id = (event.eventID || '').toLowerCase();

  if (type === 'pokemon-spotlight-hour' || type === 'spotlight-hour' || name.includes('spotlight')) {
    return 'spotlight';
  }

  if (type === 'community-day' || name.includes('community day')) {
    const startMs = event.start ? Date.parse(event.start) : NaN;
    const endMs = event.end ? Date.parse(event.end) : NaN;
    const isMultiDay =
      !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs - startMs >= 20 * 60 * 60 * 1000;
    const isMultiFeature =
      isMultiDay ||
      /\bdecember\b/.test(name) ||
      id.includes('december') ||
      (details?.daySchedules?.length || 0) >= 2 ||
      (event.extraData?.daySchedules?.length || 0) >= 2 ||
      (event.extraData?.summaryPreview?.daySummaries?.length || 0) >= 2 ||
      (details?.spawns?.length || 0) >= 4 ||
      (details?.featuredAttacks?.length || 0) >= 4 ||
      details?.summaryArchetype === 'festival' ||
      event.extraData?.summaryPreview?.summaryArchetype === 'festival';
    return isMultiFeature ? 'special-event' : 'community-day';
  }

  if (
    type === 'go-fest' ||
    type === 'pokemon-go-tour' ||
    type === 'wild-area' ||
    type === 'go-wild-area' ||
    type === 'safari-zone' ||
    type === 'city-safari' ||
    type === 'hatch-day' ||
    type === 'research-day' ||
    type === 'limited-research' ||
    type === 'catch-mastery' ||
    type === 'showcase' ||
    type === 'pokestop-showcase'
  ) {
    return 'special-event';
  }

  if (
    type.includes('rocket') ||
    type === 'team-go-rocket' ||
    name.includes('rocket') ||
    name.includes('taken over')
  ) {
    return 'rocket';
  }

  if (
    type === 'max-mondays' ||
    type === 'max-monday' ||
    type === 'max-battles' ||
    type.startsWith('max-') ||
    type.includes('dynamax') ||
    type.includes('gigantamax') ||
    name.includes('max monday') ||
    name.includes('max battle') ||
    name.includes('dynamax') ||
    name.includes('gigantamax')
  ) {
    return 'max';
  }

  if (
    type === 'raid-battles' ||
    type === 'raid-hour' ||
    type === 'raid-day' ||
    type === 'raid-weekend' ||
    type === 'shadow-raid' ||
    type === 'mega-raid' ||
    type.includes('raid') ||
    name.includes('raid hour') ||
    name.includes('raid day') ||
    name.includes('raid battles') ||
    name.includes('raid rotation') ||
    name.includes('mega raid') ||
    name.includes('shadow raid')
  ) {
    return 'raid';
  }

  if (
    type === 'season' ||
    type === 'go-pass' ||
    type === 'ticket-event' ||
    name.includes('go pass') ||
    name.includes('battle pass') ||
    name.startsWith('season:') ||
    /^season\s+(?:of\s+|\d+)/i.test(name)
  ) {
    return 'season-gopass';
  }

  return 'special-event';
}

/**
 * Deterministic Data Quality Gate for unattended auto-post.
 * Rejects incomplete, expired, or low-signal events before rendering or publishing.
 */
export function evaluateEventSocialQuality(
  event: SocialEventInput,
  details?: SocialEventDetailsInput,
  nowMs: number = Date.now()
): SocialQualityReport {
  const reasons: string[] = [];
  let score = 1.0;

  if (!event.eventID || !event.name || event.name.trim().length < 3) {
    reasons.push('Missing eventID or title');
    score -= 0.5;
  }

  const startMs = event.start ? Date.parse(event.start) : NaN;
  const endMs = event.end ? Date.parse(event.end) : NaN;
  if (Number.isNaN(startMs)) {
    reasons.push('Missing or invalid start date');
    score -= 0.35;
  }

  if (!Number.isNaN(endMs) && endMs <= nowMs) {
    reasons.push('Event already ended');
    score -= 0.8;
  }

  const bonuses = getLocalizedBonuses(event, details, 'en');
  const sprites = extractFeaturedSprites(event, details);
  const hasRealContent =
    bonuses.length > 0 ||
    (details?.spawns?.length || 0) > 0 ||
    (details?.raids?.length || 0) > 0 ||
    (details?.eggs?.length || 0) > 0 ||
    (details?.research?.length || 0) > 0 ||
    (event.extraData?.raidbattles?.bosses?.length || 0) > 0 ||
    (event.extraData?.summaryPreview?.featuredPokemon?.length || 0) > 0;

  if (!hasRealContent) {
    reasons.push('No structured bonuses, spawns, raids, eggs, or research found');
    score -= 0.45;
  }

  if (sprites.length === 0) {
    reasons.push('No featured Pokémon sprites resolved');
    score -= 0.25;
  }

  // Skip noisy GBL weekly cup rotations from main feed unless manually enqueued
  if ((event.eventType || '').toLowerCase() === 'go-battle-league') {
    reasons.push('GBL rotation excluded from default auto-post feed');
    score -= 0.4;
  }

  const clamped = Math.max(0, Math.min(1, Number(score.toFixed(2))));
  return {
    passed: clamped >= 0.75 && reasons.length === 0,
    score: clamped,
    reasons,
  };
}

export function buildSocialTargetUrl(
  eventID: string,
  channel: SocialChannelKey,
  lang: SocialLanguage,
  wave?: SocialWave
): string {
  const utmSource = channel;
  const isSummary = wave === 'weekly_summary' || wave === 'monthly_summary';
  const basePath =
    channel === 'instagram_en' || channel === 'tiktok_en'
      ? `/${lang}/links`
      : isSummary
        ? `/${lang}/events`
        : `/${lang}/events/${encodeURIComponent(eventID)}`;
  return `${SITE_ORIGIN}${basePath}?utm_source=${encodeURIComponent(utmSource)}&utm_medium=social&utm_campaign=${encodeURIComponent(eventID)}`;
}

interface FloatingLocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/**
 * Parses floating local-time ISO strings (e.g. `2026-12-29T10:00:00.000` with NO `Z`
 * or `±HH:MM` offset). Pokémon GO events run in local wall-clock time, so these must
 * NEVER be timezone-shifted into UTC/JST (which caused off-by-one-day JA mismatches).
 */
function parseFloatingLocalIso(iso: string | null | undefined): FloatingLocalParts | null {
  if (!iso || typeof iso !== 'string') return null;
  const trimmed = iso.trim();
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) return null;
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  const hour = m[4] ? parseInt(m[4], 10) : 0;
  const minute = m[5] ? parseInt(m[5], 10) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day, hour, minute };
}

export function formatEventDateRange(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  lang: SocialLanguage,
  options?: { calendarDateOnly?: boolean }
): string {
  if (!startIso) return lang === 'ja' ? 'まもなく開催' : 'Coming Soon';

  const floatingStart = parseFloatingLocalIso(startIso);
  const floatingEnd = parseFloatingLocalIso(endIso);
  const locale = lang === 'ja' ? 'ja-JP' : 'en-US';

  if (floatingStart) {
    const utcFmt = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const startStr = utcFmt.format(
      new Date(Date.UTC(floatingStart.year, floatingStart.month - 1, floatingStart.day))
    );
    if (floatingEnd) {
      const endStr = utcFmt.format(
        new Date(Date.UTC(floatingEnd.year, floatingEnd.month - 1, floatingEnd.day))
      );
      if (startStr === endStr) return startStr;
      return lang === 'ja' ? `${startStr}〜${endStr}` : `${startStr} – ${endStr}`;
    }
    if (endIso) {
      const end = new Date(endIso);
      if (!Number.isNaN(end.getTime())) {
        const endStr = utcFmt.format(end);
        if (startStr === endStr) return startStr;
        return lang === 'ja' ? `${startStr}〜${endStr}` : `${startStr} – ${endStr}`;
      }
    }
    return startStr;
  }

  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return lang === 'ja' ? 'まもなく開催' : 'Coming Soon';

  const calendarDateOnly = Boolean(options?.calendarDateOnly);
  const timeZone = calendarDateOnly ? 'UTC' : lang === 'ja' ? 'Asia/Tokyo' : 'UTC';
  const suffix = lang === 'ja' && !calendarDateOnly ? ' (JST)' : '';
  const fmt = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    timeZone,
  });

  if (endIso) {
    const end = new Date(endIso);
    if (!Number.isNaN(end.getTime())) {
      const startStr = fmt.format(start);
      const endStr = fmt.format(end);
      if (startStr === endStr) return `${startStr}${suffix}`;
      return lang === 'ja' ? `${startStr}〜${endStr}${suffix}` : `${startStr} – ${endStr}`;
    }
  }
  return `${fmt.format(start)}${suffix}`;
}

function formatShortTimeWindow(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  lang: SocialLanguage
): string {
  if (!startIso || !endIso) return '';
  const floatingStart = parseFloatingLocalIso(startIso);
  const floatingEnd = parseFloatingLocalIso(endIso);

  if (floatingStart && floatingEnd) {
    const startUtc = Date.UTC(
      floatingStart.year,
      floatingStart.month - 1,
      floatingStart.day,
      floatingStart.hour,
      floatingStart.minute
    );
    const endUtc = Date.UTC(
      floatingEnd.year,
      floatingEnd.month - 1,
      floatingEnd.day,
      floatingEnd.hour,
      floatingEnd.minute
    );
    const diffHours = (endUtc - startUtc) / (60 * 60 * 1000);
    if (diffHours <= 0 || diffHours > 12) return '';
    const fmt = new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: lang !== 'ja',
      timeZone: 'UTC',
    });
    return `${fmt.format(new Date(startUtc))}–${fmt.format(new Date(endUtc))}`;
  }

  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const diffHours = (end.getTime() - start.getTime()) / (60 * 60 * 1000);
  if (diffHours <= 0 || diffHours > 12) return '';

  const timeZone = lang === 'ja' ? 'Asia/Tokyo' : 'UTC';
  const fmt = new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: lang !== 'ja',
    timeZone,
  });
  return `${fmt.format(start)}–${fmt.format(end)}`;
}

function formatSummaryMonthLabel(referenceDate: string, lang: SocialLanguage): string {
  const match = referenceDate.match(/^(\d{4})-(\d{2})/);
  if (!match) return lang === 'ja' ? '今月' : 'This Month';
  const year = parseInt(match[1], 10);
  const monthIdx = parseInt(match[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return lang === 'ja' ? '今月' : 'This Month';
  if (lang === 'ja') {
    return `${year}年${monthIdx + 1}月`;
  }
  const d = new Date(Date.UTC(year, monthIdx, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

// ── Poster-Specific Helpers (Mirrored from Max / Spotlight / CD / Event Posters) ──

function getMaxBattleMpCost(eventName: string, isGigantamax: boolean): string {
  const lower = eventName.toLowerCase();
  if (lower.includes('eternatus') || lower.includes('eternamax')) return '800 MP';
  if (isGigantamax || lower.includes('6-star') || lower.includes('gigantamax')) return '800 MP';
  if (lower.includes('5-star') || lower.includes('legendary')) return '800 MP';
  if (lower.includes('3-star')) return '400 MP';
  if (lower.includes('1-star')) return '250 MP';
  return '400 MP';
}

function getMaxBattleXpReward(eventName: string, isGigantamax: boolean): string {
  const lower = eventName.toLowerCase();
  if (lower.includes('eternatus') || lower.includes('eternamax')) return '50,000 XP';
  if (isGigantamax || lower.includes('6-star') || lower.includes('gigantamax')) return '25,000 XP';
  if (lower.includes('5-star') || lower.includes('legendary')) return '15,000 XP';
  if (lower.includes('4-star')) return '10,000 XP';
  if (lower.includes('3-star')) return '7,500 XP';
  if (lower.includes('2-star')) return '6,000 XP';
  if (lower.includes('1-star')) return '5,000 XP';
  return '7,500 XP';
}

function extractFeaturedNamesList(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  sprites: SocialSceneSprite[],
  lang: SocialLanguage
): string[] {
  const rawNames: string[] = [];
  const pushRaw = (val?: string) => {
    if (!val || typeof val !== 'string') return;
    for (const part of splitMultiPokemonNames(val)) {
      if (!rawNames.some((n) => n.toLowerCase() === part.toLowerCase())) {
        rawNames.push(part);
      }
    }
  };

  if (Array.isArray(event.extraData?.spotlight?.list) && event.extraData.spotlight.list.length > 0) {
    for (const item of event.extraData.spotlight.list) pushRaw(item?.name);
  } else if (event.extraData?.spotlight?.name) {
    pushRaw(event.extraData.spotlight.name);
  }

  if (rawNames.length === 0 && Array.isArray(event.extraData?.maxbattles?.bosses)) {
    for (const b of event.extraData.maxbattles.bosses) {
      pushRaw(typeof b === 'string' ? b : b?.name);
    }
  }

  if (rawNames.length === 0 && Array.isArray(event.extraData?.raidbattles?.bosses)) {
    for (const b of event.extraData.raidbattles.bosses) {
      pushRaw(typeof b === 'string' ? b : b?.name);
    }
  }

  if (rawNames.length === 0 && Array.isArray(event.extraData?.summaryPreview?.featuredPokemon)) {
    for (const p of event.extraData.summaryPreview.featuredPokemon) pushRaw(p?.name);
  }

  if (rawNames.length === 0) {
    for (const d of details?.debuts || []) pushRaw(d?.name);
    for (const rg of details?.raids || []) {
      if (Array.isArray(rg?.list)) {
        for (const b of rg.list) pushRaw(b?.name);
      } else {
        pushRaw(rg?.name);
      }
    }
    for (const s of details?.spawns || []) pushRaw(s?.name);
  }

  if (rawNames.length > 0) {
    return rawNames.slice(0, 3).map((n) => localizePokemonName(n, lang));
  }

  const realSprites = sprites.filter(
    (s) => s.name && !(s.dexId === 25 && !/pikachu/i.test(event.name || ''))
  );
  if (realSprites.length > 0) {
    return realSprites.slice(0, 3).map((s) => s.name);
  }

  const stripped = (event.name || '')
    .replace(/during\s+max\s+monday/gi, '')
    .replace(/max\s*monday/gi, '')
    .replace(/spotlight\s*hour/gi, '')
    .replace(/community\s*day(?:\s*classic)?/gi, '')
    .replace(/raid\s*(?:hour|day|battles?|weekend)/gi, '')
    .replace(/team\s*go\s*rocket\s*(?:takeover|taken\s*over)?/gi, '')
    .trim();
  if (stripped) {
    return splitMultiPokemonNames(stripped)
      .slice(0, 3)
      .map((n) => localizePokemonName(n, lang));
  }
  return [];
}

function extractPrimaryFeaturedName(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  sprites: SocialSceneSprite[],
  lang: SocialLanguage,
  fallbackEn: string,
  fallbackJa: string
): string {
  const list = extractFeaturedNamesList(event, details, sprites, lang);
  if (list.length > 0) {
    return formatNameList(list, lang, 3);
  }
  return lang === 'ja' ? fallbackJa : fallbackEn;
}

function formatNameList(names: string[], lang: SocialLanguage, maxCount = 3): string {
  const unique = names.map((n) => n.trim()).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, maxCount);
  if (unique.length === 0) return '';
  if (lang === 'ja') return unique.join('・');
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique.slice(0, -1).join(', ')}, and ${unique[unique.length - 1]}`;
}

function resolveEventInfographicParts(
  event: SocialEventInput,
  details?: SocialEventDetailsInput
): Array<'overview' | 'spawns' | 'raids' | 'research'> {
  const bonuses = getLocalizedBonuses(event, details, 'en');
  const hasOverview =
    bonuses.length > 0 ||
    Boolean(event.extraData?.summaryPreview) ||
    Boolean(event.extraData?.goPass);
  const hasSpawns =
    (details?.spawns?.length || 0) > 0 || (details?.debuts?.length || 0) > 0;
  const hasRaids = (details?.raids?.length || 0) > 0;
  const hasResearch =
    (details?.eggs?.length || 0) > 0 ||
    (details?.research?.length || 0) > 0 ||
    (details?.featuredAttacks?.length || 0) > 0;

  const parts: Array<'overview' | 'spawns' | 'raids' | 'research'> = [
    ...(hasOverview ? (['overview'] as const) : []),
    ...(hasSpawns ? (['spawns'] as const) : []),
    ...(hasRaids ? (['raids'] as const) : []),
    ...(hasResearch ? (['research'] as const) : []),
  ];
  return parts.length > 0 ? parts : ['overview'];
}

function describeSpotlightBonus(rawBonus: string, lang: SocialLanguage): { bonusText: string; tipText: string } {
  const lower = (rawBonus || '').toLowerCase();
  if (lower.includes('stardust')) {
    return lang === 'ja'
      ? { bonusText: '捕獲時のほしのすな2倍', tipText: 'ほしのかけらを使って一気にすなを稼ぎましょう' }
      : { bonusText: '2× Catch Stardust', tipText: 'Pop a Star Piece before 6 PM to stack Stardust fast' };
  }
  if (lower.includes('xp') && lower.includes('evolve')) {
    return lang === 'ja'
      ? { bonusText: '進化時のXP 2倍', tipText: 'しあわせタマゴと進化タグを事前に準備しておきましょう' }
      : { bonusText: '2× Evolve XP', tipText: 'Tag evolutions ahead of time and pop a Lucky Egg' };
  }
  if (lower.includes('xp')) {
    return lang === 'ja'
      ? { bonusText: '捕獲時のXP 2倍', tipText: 'しあわせタマゴを使ってエクセレントスローを狙いましょう' }
      : { bonusText: '2× Catch XP', tipText: 'Run a Lucky Egg and aim for Great or Excellent throws' };
  }
  if (lower.includes('candy') && lower.includes('transfer')) {
    return lang === 'ja'
      ? { bonusText: '博士に送るアメ2倍', tipText: '不要な伝説やレアポケモンをこの1時間でまとめて整理しましょう' }
      : { bonusText: '2× Transfer Candy', tipText: 'Tag spare Legendaries now and mass-transfer during the hour' };
  }
  if (lower.includes('candy')) {
    return lang === 'ja'
      ? { bonusText: '捕獲時のアメ2倍', tipText: 'パイルのみとメガシンカボーナスでアメとアメXLを集めましょう' }
      : { bonusText: '2× Catch Candy', tipText: 'Use Pinap Berries and a matching Mega Evolution for extra Candy' };
  }
  return lang === 'ja'
    ? {
        bonusText: rawBonus ? truncateAtBoundary(rawBonus, 28, 'ja') : '1時間限定ボーナス',
        tipText: 'おこうとモンスターボールを事前に準備して1時間フル活用しましょう',
      }
    : {
        bonusText: rawBonus ? truncateAtBoundary(rawBonus, 40, 'en') : '2× Catch Bonus',
        tipText: 'Stock Ultra Balls and activate Incense to maximize the hour',
      };
}

// ── Periodic Weekly & Monthly Summary Video Scenes ──────────────────────────

function buildPeriodicSummaryVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  wave: 'weekly_summary' | 'monthly_summary',
  summaryMeta?: SocialSummaryMeta
): SocialVideoSceneSpec[] {
  const isMonthly = wave === 'monthly_summary';
  const dateRange = formatEventDateRange(event.start, event.end, lang, { calendarDateOnly: true });
  const referenceDate = summaryMeta?.referenceDate || (event.start ? event.start.slice(0, 10) : '');
  const monthLabel = formatSummaryMonthLabel(referenceDate, lang);

  const rawHeadlines = (
    getLocalizedBonuses(event, details, lang).length > 0
      ? getLocalizedBonuses(event, details, lang)
      : summaryMeta?.headlineEvents || []
  ).map((h) => (lang === 'ja' ? localizeEnglishEventTitleFallback(h) : h));
  const headlines = rawHeadlines.map((h) => String(h).trim()).filter(Boolean);
  const eventCount = summaryMeta?.eventCount ?? headlines.length;
  const sprites = extractFeaturedSprites(event, details, lang);

  // Align slideIndex with MonthSummaryInfographic pagination:
  // Weekly: <=5 rows = 1 slide, 6..10 rows = 2 chronological slides, >10 rows = 3-4 chronological slides
  // Monthly: category slides (communityDays -> specialEvents -> raids -> spotlights/max)
  const slideIndices: [number, number, number, number] = isMonthly
    ? [0, 1, 2, 3]
    : eventCount <= 5
      ? [0, 0, 0, 0]
      : eventCount <= 10
        ? [0, 0, 1, 1]
        : [0, 1, 2, 3];

  // For 2-slide weekly summaries (6..10 events), mirror MonthSummaryInfographic's balanced split
  // so Scene 0 & 1 (slideIndex 0) narrate Slide 1/2 rows and Scene 2 (slideIndex 1) narrates Slide 2/2 rows!
  const isTwoSlideWeekly = !isMonthly && eventCount > 5 && eventCount <= 10 && headlines.length >= 4;
  const weeklySplitIdx = isTwoSlideWeekly
    ? Math.ceil(Math.min(eventCount, headlines.length) / 2)
    : 2;
  const rawH1 = headlines[0] || '';
  const rawH2 = headlines[1] || '';
  const rawH3 = isTwoSlideWeekly ? headlines[weeklySplitIdx] || headlines[2] || '' : headlines[2] || '';
  const rawH4 = isTwoSlideWeekly
    ? headlines[weeklySplitIdx + 1] || headlines[3] || ''
    : headlines[3] || '';

  const s1Sprites = sprites.slice(0, 2);
  const s2Sprites = sprites.slice(1, 4).length > 0 ? sprites.slice(1, 4) : sprites.slice(0, 2);
  const s3Sprites = sprites.slice(2, 5).length > 0 ? sprites.slice(2, 5) : sprites.slice(0, 3);
  const s4Sprites = sprites.slice(0, 2);

  if (lang === 'ja') {
    const h1Display = truncateAtBoundary(rawH1 || '注目イベント＆限定ボーナス', 26, 'ja');
    const h2Display = truncateAtBoundary(rawH2 || 'レイドボス＆色違いピックアップ', 26, 'ja');
    const h3Display = truncateAtBoundary(rawH3 || 'スポットライトアワー＆マックスマンデー', 26, 'ja');
    const h4Display = rawH4 ? truncateAtBoundary(rawH4, 24, 'ja') : '';

    const h1Spoken = formatSpokenClause(rawH1 || '注目イベント＆限定ボーナス', 34, 'ja', { stripJaQuotes: true });
    const h2Spoken = formatSpokenClause(rawH2 || 'レイドボス＆色違いピックアップ', 34, 'ja', { stripJaQuotes: true });
    const h3Spoken = formatSpokenClause(rawH3 || 'スポットライトアワー＆マックスマンデー', 34, 'ja', { stripJaQuotes: true });
    const h4Spoken = rawH4 ? formatSpokenClause(rawH4, 30, 'ja', { stripJaQuotes: true }) : '';

    const periodLabel = dateRange.replace(' (JST)', '');
    const countLabel = eventCount > 0 ? `${eventCount}件` : '注目多数';

    return [
      {
        id: 'scene1',
        slideIndex: slideIndices[0],
        badge: isMonthly ? `${monthLabel} 月間まとめ` : `今週のまとめ • ${periodLabel}`,
        headline: isMonthly ? `${monthLabel}のポケモンGO` : '今週のポケモンGO予定',
        subline: truncateAtBoundary(`注目イベント全${countLabel}をポスターで総まとめ`, 32, 'ja'),
        voiceover: sanitizeVoiceover(
          isMonthly
            ? `${monthLabel}のポケモンGO月間まとめ！今月は「${h1Spoken}」をはじめ、全${countLabel}の注目イベントが登場します。`
            : `${periodLabel}のポケモンGO週間まとめ！今週は「${h1Spoken}」など、全${countLabel}のイベントが開催されます。`,
          'ja'
        ),
        caption: isMonthly ? `${monthLabel} ポケモンGO月間まとめ` : `今週のポケモンGO（${periodLabel}）`,
        accent: '#facc15',
        sprites: s1Sprites,
        stats: [
          { label: isMonthly ? '対象月' : '対象期間', value: truncateAtBoundary(isMonthly ? monthLabel : periodLabel, 14, 'ja') },
          { label: '注目イベント', value: countLabel },
        ],
        aiPrompt:
          'Vertical 9:16 ultra-vibrant anime-inspired Tokyo night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: slideIndices[1],
        badge: isMonthly ? '今月の目玉イベント' : '今週の目玉イベント',
        headline: '最優先でチェックしたい回',
        subline: truncateAtBoundary(h1Display, 32, 'ja'),
        voiceover: sanitizeVoiceover(
          `まず最優先で押さえたいのは「${h1Spoken}」と「${h2Spoken}」です！`,
          'ja'
        ),
        caption: truncateAtBoundary(`${h1Display} ／ ${h2Display}`, 42, 'ja'),
        accent: '#38bdf8',
        sprites: s2Sprites,
        stats: [
          { label: '注目 #1', value: truncateAtBoundary(h1Display, 12, 'ja') },
          { label: '注目 #2', value: truncateAtBoundary(h2Display, 12, 'ja') },
        ],
        aiPrompt:
          'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: slideIndices[2],
        badge: isTwoSlideWeekly ? '後半の注目スケジュール' : 'レイド・スポットライト・マックス',
        headline: 'その他の注目スケジュール',
        subline: truncateAtBoundary(h3Display, 32, 'ja'),
        voiceover: sanitizeVoiceover(
          h4Spoken
            ? `さらに「${h3Spoken}」や「${h4Spoken}」も予定。色違いや限定ボーナスをお見逃しなく！`
            : `さらに「${h3Spoken}」も開催予定。色違いやレイド対策をしっかり準備しましょう！`,
          'ja'
        ),
        caption: truncateAtBoundary(h4Display ? `${h3Display} ／ ${h4Display}` : h3Display, 42, 'ja'),
        accent: '#a855f7',
        sprites: s3Sprites,
        stats: [
          { label: '対策＆個体値', value: '全イベント対応' },
          { label: '色違い狙い', value: 'チェック必須 ✨' },
        ],
        aiPrompt:
          'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene4',
        slideIndex: slideIndices[3],
        badge: '無料イベント攻略サイト',
        headline: 'POGOEVENTS.APP',
        subline: isMonthly
          ? '月間カレンダー・検索文字列・個体値100%表'
          : '週間カレンダー・検索文字列・個体値100%表',
        voiceover:
          '全イベントのカウントダウン、検索文字列コピー、個体値100パーセントCP表はポゴイベンツ・ドット・アップで！',
        caption: '詳しいスケジュール＆攻略 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: s4Sprites,
        stats: [
          { label: '日本語完全対応', value: 'pogoevents.app' },
          { label: 'プロフから開く', value: '無料ツール公開中' },
        ],
        aiPrompt:
          'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  // English weekly/monthly summary (~50-62 spoken words total, ~18-24s, punchy & synced to poster)
  const h1Display = truncateAtBoundary(rawH1 || 'Featured Events & Active Bonuses', 42, 'en');
  const h2Display = truncateAtBoundary(rawH2 || '5-Star & Mega Raid Rotation', 42, 'en');
  const h3Display = truncateAtBoundary(rawH3 || 'Spotlight Hour & Max Battles', 42, 'en');
  const h4Display = rawH4 ? truncateAtBoundary(rawH4, 38, 'en') : '';

  const h1Spoken = formatSpokenClause(rawH1 || 'Featured Events and Active Bonuses', 52, 'en');
  const h2Spoken = formatSpokenClause(rawH2 || '5-Star and Mega Raid Rotation', 52, 'en');
  const h3Spoken = formatSpokenClause(rawH3 || 'Spotlight Hour and Max Battles', 52, 'en');
  const h4Spoken = rawH4 ? formatSpokenClause(rawH4, 48, 'en') : '';

  const countLabel = eventCount > 0 ? `${eventCount} Events` : 'Full Lineup';
  const countSpoken = eventCount > 0 ? `${eventCount} events` : 'a packed lineup';

  return [
    {
      id: 'scene1',
      slideIndex: slideIndices[0],
      badge: isMonthly
        ? `${monthLabel.toUpperCase()} • POKÉMON GO`
        : `WEEKLY SUMMARY • ${dateRange.toUpperCase()}`,
      headline: truncateAtBoundary(
        isMonthly ? `${monthLabel.toUpperCase()} SCHEDULE` : 'THIS WEEK IN POKÉMON GO',
        42,
        'en'
      ),
      subline: isMonthly ? `${countLabel} & Raid Highlights` : `${countLabel} • ${dateRange}`,
      voiceover: sanitizeVoiceover(
        isMonthly
          ? `${monthLabel} Pokémon GO: ${countSpoken} led by ${h1Spoken} and ${h2Spoken}!`
          : `Pokémon GO ${dateRange}: ${countSpoken} led by ${h1Spoken} and ${h2Spoken}!`,
        'en'
      ),
      caption: isMonthly
        ? `${monthLabel} Pokémon GO Calendar`
        : `This Week in Pokémon GO • ${dateRange}`,
      accent: '#facc15',
      sprites: s1Sprites,
      stats: [
        { label: isMonthly ? 'MONTH' : 'WEEK', value: truncateAtBoundary(isMonthly ? monthLabel : dateRange, 16, 'en') },
        { label: 'LINEUP', value: countLabel },
      ],
      aiPrompt:
        'Vertical 9:16 ultra-vibrant anime-inspired night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: slideIndices[1],
      badge: isMonthly ? 'HEADLINE EVENTS' : 'TOP EVENTS THIS WEEK',
      headline: 'PRIORITY HIGHLIGHTS',
      subline: truncateAtBoundary(h1Display, 52, 'en'),
      voiceover: sanitizeVoiceover(
        `Don't miss ${h2Spoken}—plan your passes and shinies early!`,
        'en'
      ),
      caption: truncateAtBoundary(`${h1Display} • ${h2Display}`, 64, 'en'),
      accent: '#38bdf8',
      sprites: s2Sprites,
      stats: [
        { label: 'PRIORITY #1', value: 'Top Events' },
        { label: 'SHINY HUNT', value: 'Check Odds ✨' },
      ],
      aiPrompt:
        'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: slideIndices[2],
      badge: isTwoSlideWeekly ? 'LATER THIS WEEK' : 'RAIDS, SPOTLIGHTS & MAX',
      headline: 'MORE ON THE SCHEDULE',
      subline: truncateAtBoundary(h3Display, 52, 'en'),
      voiceover: sanitizeVoiceover(
        h4Spoken
          ? `${isTwoSlideWeekly ? 'Later this week' : 'Also on the poster'}: ${h3Spoken} and ${h4Spoken}. Save this recap!`
          : `${isTwoSlideWeekly ? 'Later this week' : 'Also on the poster'}: ${h3Spoken}. Save this recap for every bonus!`,
        'en'
      ),
      caption: truncateAtBoundary(h4Display ? `${h3Display} • ${h4Display}` : h3Display, 64, 'en'),
      accent: '#a855f7',
      sprites: s3Sprites,
      stats: [
        { label: 'RAID COUNTERS', value: 'Live Guides' },
        { label: 'HUNDO CP', value: '100% IV Tables' },
      ],
      aiPrompt:
        'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene4',
      slideIndex: slideIndices[3],
      badge: 'FREE LIVE TRACKER',
      headline: 'POGOEVENTS.APP',
      subline: isMonthly
        ? 'Monthly Calendar • Search Strings • 100% IVs'
        : 'Weekly Calendar • Search Strings • 100% IVs',
      voiceover: 'Countdowns, search strings, and 100% IVs anytime at Pogo Events dot app!',
      caption: 'Full Event Calendar & Guides → pogoevents.app',
      accent: '#22c55e',
      sprites: s4Sprites,
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

// ── Specialized Single-Slide & Multi-Slide Event Video Scenes ───────────────

function buildMaxVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  sprites: SocialSceneSprite[]
): SocialVideoSceneSpec[] {
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const timeWindow = formatShortTimeWindow(event.start, event.end, lang);
  const eventNameLower = (event.name || '').toLowerCase();
  const isGigantamax =
    eventNameLower.includes('gigantamax') || (event.eventType || '').toLowerCase().includes('gigantamax');
  const isMaxMonday =
    event.eventType === 'max-monday' ||
    event.eventType === 'max-mondays' ||
    eventNameLower.includes('monday');
  const isHighTier =
    isGigantamax ||
    eventNameLower.includes('5-star') ||
    eventNameLower.includes('6-star') ||
    eventNameLower.includes('legendary') ||
    eventNameLower.includes('eternatus');

  const featuredNames = extractFeaturedNamesList(event, details, sprites, lang);
  const isMultiBoss = featuredNames.length > 1;
  const rawBossName =
    featuredNames.length > 0
      ? formatNameList(featuredNames, lang, 3)
      : lang === 'ja'
        ? 'マックスボス'
        : 'Max Boss';
  const bossName = (() => {
    const lowerBoss = rawBossName.toLowerCase();
    if (isGigantamax) {
      if (lang === 'ja') {
        return rawBossName.includes('キョダイマックス') ? rawBossName : `キョダイマックス ${rawBossName}`;
      }
      return lowerBoss.includes('gigantamax') ? rawBossName : `Gigantamax ${rawBossName}`;
    }
    if (lang === 'ja') {
      return rawBossName.includes('ダイマックス') || rawBossName.includes('マックスボス')
        ? rawBossName
        : `ダイマックス ${rawBossName}`;
    }
    return lowerBoss.includes('dynamax') || lowerBoss.includes('max boss')
      ? rawBossName
      : `Dynamax ${rawBossName}`;
  })();
  const mpCost = getMaxBattleMpCost(event.name || '', isGigantamax);
  const xpReward = getMaxBattleXpReward(event.name || '', isGigantamax);

  const maxBosses: any[] =
    (Array.isArray(event.extraData?.maxbattles?.bosses) && event.extraData.maxbattles.bosses.length > 0
      ? event.extraData.maxbattles.bosses
      : Array.isArray(event.extraData?.raidbattles?.bosses)
        ? event.extraData.raidbattles.bosses
        : []);
  const previewMon = event.extraData?.summaryPreview?.featuredPokemon?.[0];
  const canBeShiny =
    maxBosses.length > 0
      ? maxBosses.some((b: any) => (typeof b?.canBeShiny === 'boolean' ? b.canBeShiny : true))
      : typeof previewMon?.canBeShiny === 'boolean'
        ? previewMon.canBeShiny
        : typeof previewMon?.isShinyAvailable === 'boolean'
          ? previewMon.isShinyAvailable
          : true;
  const maxSprites = sprites.slice(0, Math.max(2, Math.min(3, featuredNames.length || 2)));

  if (lang === 'ja') {
    const modeLabel = isGigantamax
      ? 'キョダイマックスバトル'
      : isMaxMonday
        ? 'マックスマンデー'
        : 'ダイマックスバトル';
    const cleanDate = dateRange.replace(' (JST)', '');
    const dateWithTime = timeWindow ? `${cleanDate} ${timeWindow}` : cleanDate;
    const shinyVoice = canBeShiny
      ? isHighTier
        ? `${bossName}の色違い確率は約1/20と高確率！`
        : `${bossName}の色違いも狙えます！`
      : `${bossName}がパワースポットに集結！`;

    return [
      {
        id: 'scene1',
        slideIndex: 0,
        badge: `${modeLabel} • ${cleanDate}`,
        headline: truncateAtBoundary(bossName, 22, 'ja'),
        subline: truncateAtBoundary(`${dateWithTime} 開催`, 30, 'ja'),
        voiceover: `ポケモンGOの${modeLabel}に「${bossName}」が${dateWithTime}に登場します！`,
        caption: truncateAtBoundary(`${modeLabel}：${bossName}（${dateWithTime}）`, 42, 'ja'),
        accent: '#f43f5e',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '開催日時', value: truncateAtBoundary(cleanDate, 14, 'ja') },
          { label: '消費MP', value: mpCost },
        ],
        aiPrompt:
          'Vertical 9:16 neon crimson and magenta energy arena with glowing pink power spot beams rising into dark violet night sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: 0,
        badge: 'マックス粒子＆報酬データ',
        headline: `${mpCost} ／ ${xpReward}`,
        subline: canBeShiny ? '色違いあり ✨ パワースポット報酬' : 'パワースポット消費MP＆報酬XP',
        voiceover: `${shinyVoice}消費マックス粒子は${mpCost}、勝利報酬は${xpReward}です。`,
        caption: truncateAtBoundary(`消費${mpCost}・報酬${xpReward}${canBeShiny ? '・色違いあり ✨' : ''}`, 42, 'ja'),
        accent: '#a855f7',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '消費MP', value: mpCost },
          { label: '報酬XP', value: xpReward },
        ],
        aiPrompt:
          'Vertical 9:16 glowing cosmic purple energy vortex with crystalline particles, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: 0,
        badge: '対策＆個体値100%',
        headline: 'POGOEVENTS.APP',
        subline: 'マックスバトル対策・個体値100%CP表・検索文字列',
        voiceover:
          '1日上限の800MPを事前に貯めて挑みましょう！対策ポケモンと個体値100%表はポゴイベンツ・ドット・アップで！',
        caption: '対策＆個体値100%表 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '日本語対応', value: 'pogoevents.app' },
          { label: '無料ツール', value: '対策＆CP表' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  const modeLabel = isGigantamax
    ? 'GIGANTAMAX BATTLE'
    : isMaxMonday
      ? 'MAX MONDAY'
      : 'DYNAMAX MAX BATTLE';
  const modeSpoken = isGigantamax
    ? 'Gigantamax Battle'
    : isMaxMonday
      ? 'Max Monday'
      : 'Max Battle';
  const dateWithTime = timeWindow ? `${dateRange}, ${timeWindow}` : dateRange;
  const shinyLine = canBeShiny
    ? isHighTier
      ? `Shiny ${bossName} ${isMultiBoss ? 'are' : 'is'} boosted to roughly 1 in 20 odds!`
      : `Shiny ${bossName} ${isMultiBoss ? 'are' : 'is'} live on encounter!`
    : `${bossName} ${isMultiBoss ? 'take' : 'takes'} over local Power Spots!`;

  return [
    {
      id: 'scene1',
      slideIndex: 0,
      badge: `${modeLabel} • ${dateRange.toUpperCase()}`,
      headline: truncateAtBoundary(bossName.toUpperCase(), 38, 'en'),
      subline: truncateAtBoundary(dateWithTime, 48, 'en'),
      voiceover: `${modeSpoken} features ${bossName} on ${dateWithTime}! Here are the exact stats from the poster.`,
      caption: truncateAtBoundary(`${modeSpoken}: ${bossName} • ${dateWithTime}`, 64, 'en'),
      accent: '#f43f5e',
      sprites: maxSprites,
      stats: [
        { label: 'DATE', value: truncateAtBoundary(dateRange, 16, 'en') },
        { label: 'MP COST', value: mpCost },
      ],
      aiPrompt:
        'Vertical 9:16 neon crimson and magenta energy arena with glowing pink power spot beams rising into dark violet night sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: 0,
      badge: 'POWER SPOT STATS',
      headline: `${mpCost} • ${xpReward}`,
      subline: canBeShiny ? 'Shiny Available ✨ • Power Spot Rewards' : 'Power Spot MP Cost & XP Reward',
      voiceover: `${shinyLine} Each Power Spot costs ${mpCost} and rewards ${xpReward}.`,
      caption: truncateAtBoundary(`${mpCost} • ${xpReward}${canBeShiny ? ' • Shiny Live ✨' : ''}`, 64, 'en'),
      accent: '#a855f7',
      sprites: maxSprites,
      stats: [
        { label: 'MP COST', value: mpCost },
        { label: 'XP REWARD', value: xpReward },
      ],
      aiPrompt:
        'Vertical 9:16 glowing cosmic purple energy vortex with crystalline particles, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: 0,
      badge: 'COUNTERS & 100% IVS',
      headline: 'POGOEVENTS.APP',
      subline: 'Max Counters • 100% IV Tables • Search Strings',
      voiceover:
        'Bank your 800 daily Max Particles early and check best Max counters plus 100% IVs at Pogo Events dot app!',
      caption: 'Max Counters & 100% IVs → pogoevents.app',
      accent: '#22c55e',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

function buildSpotlightVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  sprites: SocialSceneSprite[]
): SocialVideoSceneSpec[] {
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const timeWindow = formatShortTimeWindow(event.start, event.end, lang);
  const featuredNames = extractFeaturedNamesList(event, details, sprites, lang);
  const isMultiSpotlight = featuredNames.length > 1;
  const pokeName =
    featuredNames.length > 0
      ? formatNameList(featuredNames, lang, 3)
      : lang === 'ja'
        ? 'スポットライトポケモン'
        : 'Spotlight Pokémon';
  const spotlightList = Array.isArray(event.extraData?.spotlight?.list)
    ? event.extraData.spotlight.list
    : [];
  const canBeShiny =
    spotlightList.length > 0
      ? spotlightList.some((p: any) => Boolean(p?.canBeShiny))
      : (event.extraData?.spotlight?.canBeShiny ?? true);
  const spotlightSprites = sprites.slice(0, Math.max(2, Math.min(3, featuredNames.length || 2)));
  const rawBonus =
    event.extraData?.spotlight?.bonus ||
    getLocalizedBonuses(event, details, lang)[0] ||
    getLocalizedBonuses(event, details, 'en')[0] ||
    '';
  const { bonusText, tipText } = describeSpotlightBonus(rawBonus, lang);

  if (lang === 'ja') {
    const cleanDate = dateRange.replace(' (JST)', '');
    const dateWithTime = timeWindow ? `${cleanDate} ${timeWindow}` : cleanDate;
    return [
      {
        id: 'scene1',
        slideIndex: 0,
        badge: `スポットライトアワー • ${cleanDate}`,
        headline: truncateAtBoundary(pokeName, 22, 'ja'),
        subline: truncateAtBoundary(`${dateWithTime} 開催`, 30, 'ja'),
        voiceover: `ポケモンGOのスポットライトアワーに「${pokeName}」が${dateWithTime}に大量発生します！`,
        caption: truncateAtBoundary(`${pokeName} スポットライトアワー（${dateWithTime}）`, 42, 'ja'),
        accent: '#f59e0b',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '開催日時', value: truncateAtBoundary(cleanDate, 14, 'ja') },
          { label: 'ボーナス', value: truncateAtBoundary(bonusText, 12, 'ja') },
        ],
        aiPrompt:
          'Vertical 9:16 golden spotlight beams shining through a dark indigo stadium atmosphere, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: 0,
        badge: '開催1時間限定ボーナス',
        headline: truncateAtBoundary(bonusText, 22, 'ja'),
        subline: canBeShiny ? '色違い確率：約1/500 ✨' : '色違い：未実装',
        voiceover: `注目ボーナスは「${bonusText}」！${canBeShiny ? `${pokeName}の色違いも狙えます。` : 'アメ集めや厳選の大チャンスです。'}`,
        caption: truncateAtBoundary(`${bonusText}${canBeShiny ? '・色違いあり ✨' : ''}`, 42, 'ja'),
        accent: '#38bdf8',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '限定ボーナス', value: truncateAtBoundary(bonusText, 12, 'ja') },
          { label: '色違い', value: canBeShiny ? '約1/500 ✨' : '未実装' },
        ],
        aiPrompt:
          'Vertical 9:16 sparkling stardust and electric cyan particles in dark cosmos, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: 0,
        badge: '1時間フル活用のコツ',
        headline: 'POGOEVENTS.APP',
        subline: '検索文字列・個体値100%CP表・カウントダウン',
        voiceover: `${tipText}。検索文字列と個体値100%表はポゴイベンツ・ドット・アップで！`,
        caption: '検索文字列＆個体値100%表 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '日本語対応', value: 'pogoevents.app' },
          { label: 'プロフから', value: '検索フィルター' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  const dateWithTime = timeWindow ? `${dateRange}, ${timeWindow}` : dateRange;
  return [
    {
      id: 'scene1',
      slideIndex: 0,
      badge: `SPOTLIGHT HOUR • ${dateRange.toUpperCase()}`,
      headline: truncateAtBoundary(pokeName.toUpperCase(), 38, 'en'),
      subline: truncateAtBoundary(dateWithTime, 48, 'en'),
      voiceover: `${pokeName} Spotlight Hour hits on ${dateWithTime}! Here is what is on the poster.`,
      caption: truncateAtBoundary(`${pokeName} Spotlight Hour • ${dateWithTime}`, 64, 'en'),
      accent: '#f59e0b',
      sprites: spotlightSprites,
      stats: [
        { label: 'DATE', value: truncateAtBoundary(dateRange, 16, 'en') },
        { label: 'BONUS', value: truncateAtBoundary(bonusText, 16, 'en') },
      ],
      aiPrompt:
        'Vertical 9:16 golden spotlight beams shining through a dark indigo stadium atmosphere, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: 0,
      badge: 'ACTIVE HOUR BONUS',
      headline: truncateAtBoundary(bonusText.toUpperCase(), 38, 'en'),
      subline: canBeShiny ? 'Shiny Rate ~1 in 500 ✨' : 'Spotlight Hour Bonus Active',
      voiceover: `Active for the full hour: ${bonusText}. ${canBeShiny ? `Shiny ${pokeName} ${isMultiSpotlight ? 'are' : 'is'} also available at standard odds.` : `Great window to grind Candy and IVs.`}`,
      caption: truncateAtBoundary(`${bonusText}${canBeShiny ? ' • Shiny Live ✨' : ''}`, 64, 'en'),
      accent: '#38bdf8',
      sprites: spotlightSprites,
      stats: [
        { label: 'BONUS', value: truncateAtBoundary(bonusText, 16, 'en') },
        { label: 'SHINY', value: canBeShiny ? '~1 in 500 ✨' : 'N/A' },
      ],
      aiPrompt:
        'Vertical 9:16 sparkling stardust and electric cyan particles in dark cosmos, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: 0,
      badge: 'QUICK PREP TIP',
      headline: 'POGOEVENTS.APP',
      subline: 'Copy-Paste Search Strings • 100% IVs • Countdown',
      voiceover: `${tipText}. Grab instant search strings and hundo CP tables at Pogo Events dot app!`,
      caption: 'Search Strings & 100% IVs → pogoevents.app',
      accent: '#22c55e',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

function buildCommunityDayVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  sprites: SocialSceneSprite[]
): SocialVideoSceneSpec[] {
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const timeWindow = formatShortTimeWindow(event.start, event.end, lang);
  const pokeName = extractPrimaryFeaturedName(
    event,
    details,
    sprites,
    lang,
    'Community Day',
    'コミュニティ・デイ'
  );
  const bonuses = getLocalizedBonuses(event, details, lang);
  const rawAttacks = Array.isArray(details?.featuredAttacks) ? details.featuredAttacks : [];
  const parsedAttacks = rawAttacks
    .map((att: any) => ({
      moveName: String(att?.moveName || att?.move || '').trim(),
      pokemonName: String(att?.pokemonName || att?.pokemon || '').trim(),
    }))
    .filter((att) => att.moveName.length > 0);
  const moveNames = Array.from(new Set(parsedAttacks.map((a) => a.moveName)));
  const moveName = formatNameList(moveNames, lang, 3);
  const movePokemonList = Array.from(
    new Set(
      parsedAttacks
        .map((a) => (a.pokemonName ? localizePokemonName(a.pokemonName, lang) : ''))
        .filter(Boolean)
    )
  );
  const movePokemon = formatNameList(movePokemonList, lang, 3);

  if (lang === 'ja') {
    const cleanDate = dateRange.replace(' (JST)', '');
    const dateWithTime = timeWindow ? `${cleanDate} ${timeWindow}` : cleanDate;
    const topBonus = truncateAtBoundary(bonuses[0] || '捕獲ほしのすな3倍・アメ2倍・ルアー3時間', 32, 'ja');
    const moveSentence = moveName
      ? `進化で特別なわざ「${moveName}」${movePokemon ? `（${movePokemon}）` : ''}を習得できます！`
      : '進化で限定の特別なわざを習得できます！';

    return [
      {
        id: 'scene1',
        slideIndex: 0,
        badge: `コミュニティ・デイ • ${cleanDate}`,
        headline: truncateAtBoundary(pokeName, 22, 'ja'),
        subline: truncateAtBoundary(`${dateWithTime} 開催`, 30, 'ja'),
        voiceover: `ポケモンGOの「${pokeName}」コミュニティ・デイが${dateWithTime}に開催されます！`,
        caption: truncateAtBoundary(`${pokeName} コミュニティ・デイ（${dateWithTime}）`, 42, 'ja'),
        accent: '#10b981',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '開催日時', value: truncateAtBoundary(cleanDate, 14, 'ja') },
          { label: '色違い確率', value: '約1/25 ✨' },
        ],
        aiPrompt:
          'Vertical 9:16 emerald and golden festive celebration particles in midnight sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: 0,
        badge: '色違い＆特別なわざ',
        headline: moveName ? truncateAtBoundary(moveName, 22, 'ja') : '色違い確率 約1/25 ✨',
        subline: '終了後5時間まで進化で習得可能',
        voiceover: `色違い確率は約1/25に大幅アップ！${moveSentence}`,
        caption: truncateAtBoundary(moveName ? `色違い約1/25・特別なわざ「${moveName}」` : '色違い約1/25・進化で特別なわざ ✨', 42, 'ja'),
        accent: '#38bdf8',
        sprites: sprites.slice(0, 3),
        stats: [
          { label: '色違い確率', value: '約1/25 ✨' },
          { label: '進化ボーナス', value: '特別なわざ' },
        ],
        aiPrompt:
          'Vertical 9:16 cosmic cyan and emerald glow with sparkling light bursts, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: 0,
        badge: 'イベントボーナス＆攻略',
        headline: 'POGOEVENTS.APP',
        subline: topBonus,
        voiceover: `${topBonus}も同時開催！PvP個体値と検索文字列はポゴイベンツ・ドット・アップでチェック！`,
        caption: '検索文字列＆個体値100%表 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '日本語対応', value: 'pogoevents.app' },
          { label: '無料ツール', value: 'PvP＆100%表' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  const dateWithTime = timeWindow ? `${dateRange}, ${timeWindow}` : dateRange;
  const topBonus = truncateAtBoundary(bonuses[0] || '3× Catch Stardust, 2× Candy & 3h Lures', 50, 'en');
  const moveLine = moveName
    ? `Evolve${movePokemon ? ` into ${movePokemon}` : ''} for exclusive move ${moveName}!`
    : 'Evolve during the event or up to 5 hours after for the exclusive Featured Attack!';

  return [
    {
      id: 'scene1',
      slideIndex: 0,
      badge: `COMMUNITY DAY • ${dateRange.toUpperCase()}`,
      headline: truncateAtBoundary(pokeName.toUpperCase(), 38, 'en'),
      subline: truncateAtBoundary(dateWithTime, 48, 'en'),
      voiceover: `${pokeName} Community Day arrives on ${dateWithTime}! Here is everything on the poster.`,
      caption: truncateAtBoundary(`${pokeName} Community Day • ${dateWithTime}`, 64, 'en'),
      accent: '#10b981',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'DATE', value: truncateAtBoundary(dateRange, 16, 'en') },
        { label: 'SHINY RATE', value: '~1 in 25 ✨' },
      ],
      aiPrompt:
        'Vertical 9:16 emerald and golden festive celebration particles in midnight sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: 0,
      badge: 'SHINY ODDS & FEATURED MOVE',
      headline: moveName ? truncateAtBoundary(moveName.toUpperCase(), 38, 'en') : 'BOOSTED 1-IN-25 SHINY ✨',
      subline: 'Evolve during event + 5 hours after',
      voiceover: `Shiny odds are boosted to roughly 1 in 25! ${moveLine}`,
      caption: truncateAtBoundary(moveName ? `~1/25 Shiny • Exclusive Move: ${moveName}` : '~1/25 Shiny Rate • Exclusive Evolution Move ✨', 64, 'en'),
      accent: '#38bdf8',
      sprites: sprites.slice(0, 3),
      stats: [
        { label: 'SHINY ODDS', value: '~1 in 25 ✨' },
        { label: 'EXCLUSIVE', value: 'Featured Move' },
      ],
      aiPrompt:
        'Vertical 9:16 cosmic cyan and emerald glow with sparkling light bursts, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: 0,
      badge: 'EVENT BONUSES & PREP',
      headline: 'POGOEVENTS.APP',
      subline: topBonus,
      voiceover: `Farm ${topBonus}, and grab instant PvP IV search strings at Pogo Events dot app!`,
      caption: 'Search Strings & 100% IVs → pogoevents.app',
      accent: '#22c55e',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

function buildRocketVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  sprites: SocialSceneSprite[]
): SocialVideoSceneSpec[] {
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const bossName = extractPrimaryFeaturedName(
    event,
    details,
    sprites,
    lang,
    'Shadow Boss',
    'シャドウボス'
  );

  if (lang === 'ja') {
    const cleanDate = dateRange.replace(' (JST)', '');
    return [
      {
        id: 'scene1',
        slideIndex: 0,
        badge: `GOロケット団占拠 • ${cleanDate}`,
        headline: truncateAtBoundary(bossName, 22, 'ja'),
        subline: 'シャドウボス＆占拠イベント開催',
        voiceover: `ポケモンGOでGOロケット団占拠が${cleanDate}に開催！注目シャドウは「${bossName}」です！`,
        caption: truncateAtBoundary(`GOロケット団占拠：${bossName}（${cleanDate}）`, 42, 'ja'),
        accent: '#ef4444',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '開催期間', value: truncateAtBoundary(cleanDate, 14, 'ja') },
          { label: '注目シャドウ', value: truncateAtBoundary(bossName, 12, 'ja') },
        ],
        aiPrompt:
          'Vertical 9:16 dark crimson and shadow violet cyber neon storm sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: 0,
        badge: 'イベント重要ボーナス',
        headline: '「やつあたり」消去可能！',
        subline: 'わざマシンスペシャルでシャドウ技変更',
        voiceover:
          '一番重要なボーナスはこちら！イベント期間中、わざマシンスペシャルでシャドウポケモンの「やつあたり」を消去できます！',
        caption: 'わざマシンスペシャルで「やつあたり」を消去！',
        accent: '#a855f7',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '最優先', value: 'やつあたり消去' },
          { label: 'アイテム', value: 'わざマシンSP' },
        ],
        aiPrompt:
          'Vertical 9:16 glowing purple shadow energy crystals and neon lightning, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: 0,
        badge: 'リーダー対策＆検索文字列',
        headline: 'POGOEVENTS.APP',
        subline: 'サカキ・リーダー対策＆やつあたり検索文字列',
        voiceover:
          'シャドウ検索文字列とサカキ・リーダー対策は、ポゴイベンツ・ドット・アップで今すぐチェック！',
        caption: 'ロケット団対策＆検索文字列 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '日本語対応', value: 'pogoevents.app' },
          { label: '無料ツール', value: 'リーダー対策' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  return [
    {
      id: 'scene1',
      slideIndex: 0,
      badge: `ROCKET TAKEOVER • ${dateRange.toUpperCase()}`,
      headline: truncateAtBoundary(bossName.toUpperCase(), 38, 'en'),
      subline: 'Team GO Rocket Takeover Highlights',
      voiceover: `Team GO Rocket Takeover runs ${dateRange}, headlined by ${bossName}!`,
      caption: truncateAtBoundary(`Team GO Rocket Takeover • ${bossName}`, 64, 'en'),
      accent: '#ef4444',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'DATES', value: truncateAtBoundary(dateRange, 16, 'en') },
        { label: 'FEATURED', value: truncateAtBoundary(bossName, 16, 'en') },
      ],
      aiPrompt:
        'Vertical 9:16 dark crimson and shadow violet cyber neon storm sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: 0,
      badge: 'KEY EVENT BONUS',
      headline: 'FORGET FRUSTRATION!',
      subline: 'Use Charged TMs on Shadow Pokémon',
      voiceover:
        'Top priority on this poster: use Charged TMs right now to remove Frustration from your best Shadow Pokémon!',
      caption: 'Remove Frustration with Charged TMs!',
      accent: '#a855f7',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'PRIORITY #1', value: 'TM Frustration' },
        { label: 'SEARCH', value: '@frustration' },
      ],
      aiPrompt:
        'Vertical 9:16 glowing purple shadow energy crystals and neon lightning, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: 0,
      badge: 'LEADER COUNTERS & RANKS',
      headline: 'POGOEVENTS.APP',
      subline: 'Giovanni & Leader Counters • Shadow Rankings',
      voiceover:
        'Check Giovanni and Leader lineups plus top Shadow rankings anytime at Pogo Events dot app!',
      caption: 'Rocket Counters & Shadow Ranks → pogoevents.app',
      accent: '#22c55e',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

export interface ExtractedSocialRaidBoss {
  rawName: string;
  localizedName: string;
  dexId?: number | null;
  types?: string[];
  hundoL20?: number;
  hundoL25?: number;
  canBeShiny?: boolean;
}

const KNOWN_RAID_BOSS_TYPES: Record<string, string[]> = {
  tornadus: ['Flying'],
  thundurus: ['Electric', 'Flying'],
  landorus: ['Ground', 'Flying'],
  enamorus: ['Fairy', 'Flying'],
  uxie: ['Psychic'],
  mesprit: ['Psychic'],
  azelf: ['Psychic'],
  articuno: ['Ice', 'Flying'],
  zapdos: ['Electric', 'Flying'],
  moltres: ['Fire', 'Flying'],
  raikou: ['Electric'],
  entei: ['Fire'],
  suicune: ['Water'],
  kyogre: ['Water'],
  groudon: ['Ground'],
  rayquaza: ['Dragon', 'Flying'],
  dialga: ['Steel', 'Dragon'],
  palkia: ['Water', 'Dragon'],
  giratina: ['Ghost', 'Dragon'],
  reshiram: ['Dragon', 'Fire'],
  zekrom: ['Dragon', 'Electric'],
  kyurem: ['Dragon', 'Ice'],
  cobalion: ['Steel', 'Fighting'],
  terrakion: ['Rock', 'Fighting'],
  virizion: ['Grass', 'Fighting'],
  xerneas: ['Fairy'],
  yveltal: ['Dark', 'Flying'],
  zacian: ['Fairy'],
  zamazenta: ['Fighting'],
  'tapu koko': ['Electric', 'Fairy'],
  'tapu lele': ['Psychic', 'Fairy'],
  'tapu bulu': ['Grass', 'Fairy'],
  'tapu fini': ['Water', 'Fairy'],
  latias: ['Dragon', 'Psychic'],
  latios: ['Dragon', 'Psychic'],
  regirock: ['Rock'],
  regice: ['Ice'],
  registeel: ['Steel'],
  regieleki: ['Electric'],
  regidrago: ['Dragon'],
};

function inferKnownBossTypes(rawName: string): string[] | undefined {
  const clean = rawName
    .toLowerCase()
    .replace(/^(?:shadow|mega|primal|apex)\s+/i, '')
    .replace(/\s*\([^)]+\)/g, '')
    .trim();
  if (KNOWN_RAID_BOSS_TYPES[clean]) return KNOWN_RAID_BOSS_TYPES[clean];
  for (const [k, types] of Object.entries(KNOWN_RAID_BOSS_TYPES)) {
    if (clean.includes(k)) return types;
  }
  return undefined;
}

export function extractAllRaidBosses(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage
): ExtractedSocialRaidBoss[] {
  const bosses: ExtractedSocialRaidBoss[] = [];
  const byLower = new Map<string, ExtractedSocialRaidBoss>();

  const upsertBoss = (
    rawName?: string,
    meta?: {
      dexId?: number | null;
      image?: string;
      types?: string[];
      hundoL20?: number;
      hundoL25?: number;
      canBeShiny?: boolean;
    }
  ) => {
    const cleanName = String(rawName || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const resolvedDex = meta?.dexId || extractDexIdFromUrl(meta?.image);
    const existing = byLower.get(key);
    if (existing) {
      if (!existing.dexId && resolvedDex) existing.dexId = resolvedDex;
      if ((!existing.types || existing.types.length === 0) && meta?.types?.length) {
        existing.types = meta.types;
      }
      if (!existing.hundoL20 && meta?.hundoL20) existing.hundoL20 = meta.hundoL20;
      if (!existing.hundoL25 && meta?.hundoL25) existing.hundoL25 = meta.hundoL25;
      if (existing.canBeShiny === undefined && meta?.canBeShiny !== undefined) {
        existing.canBeShiny = meta.canBeShiny;
      }
      return;
    }
    const entry: ExtractedSocialRaidBoss = {
      rawName: cleanName,
      localizedName: localizePokemonName(cleanName, lang),
      dexId: resolvedDex || null,
      types: meta?.types?.length ? meta.types : inferKnownBossTypes(cleanName),
      hundoL20: meta?.hundoL20,
      hundoL25: meta?.hundoL25,
      canBeShiny: meta?.canBeShiny,
    };
    byLower.set(key, entry);
    bosses.push(entry);
  };

  // 1. Primary source: event.extraData.raidbattles.bosses (canonical order matching RaidInfographic!)
  const extraBosses = event.extraData?.raidbattles?.bosses;
  if (Array.isArray(extraBosses)) {
    for (const b of extraBosses) {
      if (typeof b === 'string') {
        b.split(',').forEach((part) => upsertBoss(part));
      } else if (b && typeof b === 'object') {
        upsertBoss(b.name, {
          dexId: b.dexId || b.meta?.dexId,
          image: b.image,
          types: b.types || b.meta?.types,
          hundoL20: b.maxCp || b.meta?.hundoCp?.l20,
          hundoL25: b.maxBoostedCp || b.meta?.hundoCp?.l25,
          canBeShiny: b.canBeShiny,
        });
      }
    }
  }

  // 2. Enrich or populate from details.raids (handles BOTH grouped { tier, list } and flat arrays)
  if (Array.isArray(details?.raids)) {
    for (const entry of details.raids) {
      const items = Array.isArray(entry?.list) ? entry.list : [entry];
      for (const item of items) {
        if (!item) continue;
        upsertBoss(typeof item === 'string' ? item : item.name, {
          dexId: item?.meta?.dexId || item?.dexId,
          image: item?.image,
          types: item?.meta?.types || item?.types,
          hundoL20: item?.meta?.hundoCp?.l20 || item?.maxCp,
          hundoL25: item?.meta?.hundoCp?.l25 || item?.maxBoostedCp,
          canBeShiny: item?.canBeShiny ?? item?.isShinyAvailable,
        });
      }
    }
  }

  // 3. Fallback to summaryPreview.featuredPokemon if bosses list still empty
  if (bosses.length === 0 && Array.isArray(event.extraData?.summaryPreview?.featuredPokemon)) {
    for (const p of event.extraData.summaryPreview.featuredPokemon) {
      upsertBoss(p?.name, {
        dexId: p?.dexId || p?.meta?.dexId,
        image: p?.image,
        types: p?.types || p?.meta?.types,
        hundoL20: p?.meta?.hundoCp?.l20,
        hundoL25: p?.meta?.hundoCp?.l25,
        canBeShiny: p?.isShinyAvailable ?? p?.canBeShiny,
      });
    }
  }

  return bosses.slice(0, 4);
}

function areExtractedRaidBossesDistinctTypes(bosses: ExtractedSocialRaidBoss[]): boolean {
  if (bosses.length <= 1) return false;
  const firstSig = (bosses[0].types || []).map((t) => t.toLowerCase()).sort().join(',');
  if (!firstSig) return true;
  return bosses.some((b) => {
    const sig = (b.types || []).map((t) => t.toLowerCase()).sort().join(',');
    return !sig || sig !== firstSig;
  });
}

function formatBossCpHint(boss: ExtractedSocialRaidBoss, lang: SocialLanguage): string {
  if (boss.hundoL20 && boss.hundoL25) {
    return lang === 'ja'
      ? `100%CP ${boss.hundoL20}／ブースト${boss.hundoL25}`
      : `100% CP ${boss.hundoL20} / ${boss.hundoL25} boosted`;
  }
  if (boss.hundoL20) {
    return lang === 'ja' ? `100%CP ${boss.hundoL20}` : `100% CP ${boss.hundoL20}`;
  }
  return '';
}

function buildRaidVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  sprites: SocialSceneSprite[]
): SocialVideoSceneSpec[] {
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const timeWindow = formatShortTimeWindow(event.start, event.end, lang);
  const allBosses = extractAllRaidBosses(event, details, lang);
  const isDistinctMultiBoss = areExtractedRaidBossesDistinctTypes(allBosses);
  const bossName =
    allBosses.length > 1
      ? formatNameList(
          allBosses.map((b) => b.localizedName),
          lang,
          4
        )
      : allBosses[0]?.localizedName ||
        extractPrimaryFeaturedName(event, details, sprites, lang, 'Raid Boss', 'レイドボス');

  const lower = `${event.eventType || ''} ${event.name || ''}`.toLowerCase();
  const isRaidDay = lower.includes('raid day') || lower.includes('raid-day');
  const isRaidHour = lower.includes('raid hour') || lower.includes('raid-hour');
  const isMega = lower.includes('mega');
  const shinyOddsEn = isRaidDay ? '1 in 10' : isMega ? '1 in 64' : '1 in 20';
  const shinyOddsJa = isRaidDay ? '約1/10' : isMega ? '約1/64' : '約1/20';

  // ── Variant A: Multi-Boss Distinct-Type Raids (e.g. Tornadus, Thundurus & Landorus) ──
  // Mirrors RaidInfographic renderMode flattened slides: 2 slides per boss
  // (even slideIndex = bossIdx*2 Info/CP, odd slideIndex = bossIdx*2+1 Top Counters).
  if (isDistinctMultiBoss && allBosses.length >= 2) {
    const cleanDateJa = dateRange.replace(' (JST)', '');
    const dateWithTimeEn = timeWindow ? `${dateRange}, ${timeWindow}` : dateRange;
    const dateWithTimeJa = timeWindow ? `${cleanDateJa} ${timeWindow}` : cleanDateJa;
    const allNamesLabel = formatNameList(
      allBosses.map((b) => b.localizedName),
      lang,
      4
    );
    const modeBadgeEn = isRaidDay ? 'RAID DAY' : isRaidHour ? 'RAID HOUR' : '5★ RAID ROTATION';
    const modeBadgeJa = isRaidDay ? 'レイド・デイ' : isRaidHour ? 'レイドアワー' : '伝説レイド';
    const accents = ['#ef4444', '#38bdf8', '#f59e0b', '#a855f7'];

    const pickSpriteForBoss = (boss: ExtractedSocialRaidBoss): SocialSceneSprite[] => {
      if (boss.dexId) {
        const matched = sprites.find((s) => s.dexId === boss.dexId);
        if (matched) return [matched];
        return [{ name: boss.localizedName, dexId: boss.dexId, tag: localizeSpriteTag('Shiny ✨', lang) }];
      }
      return sprites.slice(0, 2);
    };

    const scenes: SocialVideoSceneSpec[] = [];

    // 2 distinct bosses (4 slides: 0,1,2,3) -> 4 scenes covering each boss + its counters
    if (allBosses.length === 2) {
      const [b1, b2] = allBosses;
      const b1Cp = formatBossCpHint(b1, lang);
      const b2Cp = formatBossCpHint(b2, lang);

      if (lang === 'ja') {
        return [
          {
            id: 'scene1',
            slideIndex: 0,
            badge: `${modeBadgeJa} 1/2 • ${cleanDateJa}`,
            headline: truncateAtBoundary(b1.localizedName, 22, 'ja'),
            subline: truncateAtBoundary(b1Cp || `色違い確率 ${shinyOddsJa} ✨`, 32, 'ja'),
            voiceover: sanitizeVoiceover(
              `${dateWithTimeJa}の${modeBadgeJa}に${allNamesLabel}が登場！1体目の${b1.localizedName}は${b1Cp ? `${b1Cp}、` : ''}色違い確率${shinyOddsJa}です。`,
              'ja'
            ),
            caption: truncateAtBoundary(`${b1.localizedName}（${b1Cp || `色違い${shinyOddsJa}`}）`, 42, 'ja'),
            accent: '#ef4444',
            sprites: pickSpriteForBoss(b1),
            stats: [
              { label: '登場ボス', value: '全2種' },
              { label: '色違い確率', value: `${shinyOddsJa} ✨` },
            ],
            aiPrompt:
              'Vertical 9:16 blazing crimson and electric indigo battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
          },
          {
            id: 'scene2',
            slideIndex: 1,
            badge: `${truncateAtBoundary(b1.localizedName, 14, 'ja')} 対策`,
            headline: 'おすすめ対策トップ7',
            subline: truncateAtBoundary(`${b1.localizedName}に有利な高火力パーティ`, 32, 'ja'),
            voiceover: sanitizeVoiceover(
              `${b1.localizedName}の最強対策パーティはこちら！弱点タイプで一気に攻略しましょう。`,
              'ja'
            ),
            caption: truncateAtBoundary(`${b1.localizedName} 最強レイド対策`, 42, 'ja'),
            accent: '#38bdf8',
            sprites: pickSpriteForBoss(b1),
            stats: [
              { label: '対策パーティ', value: '最強DPS順' },
              { label: '高個体値', value: b1.hundoL20 ? `CP ${b1.hundoL20}` : 'PL20 / 25' },
            ],
            aiPrompt:
              'Vertical 9:16 electric cyan lightning and storm clouds over stadium, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
          },
          {
            id: 'scene3',
            slideIndex: 2,
            badge: `${modeBadgeJa} 2/2 • ${cleanDateJa}`,
            headline: truncateAtBoundary(b2.localizedName, 22, 'ja'),
            subline: truncateAtBoundary(b2Cp || `色違い確率 ${shinyOddsJa} ✨`, 32, 'ja'),
            voiceover: sanitizeVoiceover(
              `続いて2体目は${b2.localizedName}！${b2Cp ? `${b2Cp}をチェックして` : ''}高個体値と色違いを狙いましょう。`,
              'ja'
            ),
            caption: truncateAtBoundary(`${b2.localizedName}（${b2Cp || `色違い${shinyOddsJa}`}）`, 42, 'ja'),
            accent: '#f59e0b',
            sprites: pickSpriteForBoss(b2),
            stats: [
              { label: 'ボス #2', value: truncateAtBoundary(b2.localizedName, 12, 'ja') },
              { label: '100%CP', value: b2.hundoL20 ? `${b2.hundoL20}` : 'PL20 / 25' },
            ],
            aiPrompt:
              'Vertical 9:16 glowing amber and violet fantasy battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
          },
          {
            id: 'scene4',
            slideIndex: 3,
            badge: '全ボス対策＆CP表',
            headline: 'POGOEVENTS.APP',
            subline: '全ボスの最強対策・検索文字列・100%CP表',
            voiceover: sanitizeVoiceover(
              `${b2.localizedName}の最強対策もチェック！全ボスの対策と検索文字列はポゴイベンツ・ドット・アップで！`,
              'ja'
            ),
            caption: '全ボス対策＆個体値100%表 → pogoevents.app/ja',
            accent: '#22c55e',
            sprites: sprites.slice(0, 2),
            stats: [
              { label: '日本語対応', value: 'pogoevents.app' },
              { label: '対策パーティ', value: '全2種対応' },
            ],
            aiPrompt:
              'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
          },
        ];
      }

      return [
        {
          id: 'scene1',
          slideIndex: 0,
          badge: `${modeBadgeEn} 1/2 • ${dateRange.toUpperCase()}`,
          headline: truncateAtBoundary(b1.localizedName.toUpperCase(), 38, 'en'),
          subline: truncateAtBoundary(b1Cp || `Shiny Odds ~${shinyOddsEn} ✨`, 52, 'en'),
          voiceover: sanitizeVoiceover(
            `${allNamesLabel} headline ${isRaidDay ? 'Raid Day' : isRaidHour ? 'Raid Hour' : '5-Star Raids'} on ${dateWithTimeEn}! First up, ${b1.localizedName}${b1Cp ? ` with ${b1Cp}` : ''}.`,
            'en'
          ),
          caption: truncateAtBoundary(`${b1.localizedName} • ${b1Cp || `~${shinyOddsEn} Shiny`}`, 64, 'en'),
          accent: '#ef4444',
          sprites: pickSpriteForBoss(b1),
          stats: [
            { label: 'BOSSES', value: '2 Featured' },
            { label: 'SHINY ODDS', value: `~${shinyOddsEn} ✨` },
          ],
          aiPrompt:
            'Vertical 9:16 blazing crimson and electric indigo battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
        },
        {
          id: 'scene2',
          slideIndex: 1,
          badge: `${truncateAtBoundary(b1.localizedName.toUpperCase(), 22, 'en')} COUNTERS`,
          headline: 'TOP RAID COUNTERS',
          subline: truncateAtBoundary(`Best attackers against ${b1.localizedName}`, 52, 'en'),
          voiceover: sanitizeVoiceover(
            `Bring these top counters to take down ${b1.localizedName} fast and save Raid Passes.`,
            'en'
          ),
          caption: truncateAtBoundary(`Top Counters for ${b1.localizedName}`, 64, 'en'),
          accent: '#38bdf8',
          sprites: pickSpriteForBoss(b1),
          stats: [
            { label: 'COUNTERS', value: 'Live ER Rank' },
            { label: 'HUNDO CP', value: b1.hundoL20 ? `${b1.hundoL20}` : 'Lvl 20 / 25' },
          ],
          aiPrompt:
            'Vertical 9:16 electric cyan lightning and storm clouds over stadium, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
        },
        {
          id: 'scene3',
          slideIndex: 2,
          badge: `${modeBadgeEn} 2/2 • ${dateRange.toUpperCase()}`,
          headline: truncateAtBoundary(b2.localizedName.toUpperCase(), 38, 'en'),
          subline: truncateAtBoundary(b2Cp || `Shiny Odds ~${shinyOddsEn} ✨`, 52, 'en'),
          voiceover: sanitizeVoiceover(
            `Boss two is ${b2.localizedName}${b2Cp ? `—watch for ${b2Cp}` : ''} with ~${shinyOddsEn} shiny odds!`,
            'en'
          ),
          caption: truncateAtBoundary(`${b2.localizedName} • ${b2Cp || `~${shinyOddsEn} Shiny`}`, 64, 'en'),
          accent: '#f59e0b',
          sprites: pickSpriteForBoss(b2),
          stats: [
            { label: 'BOSS #2', value: truncateAtBoundary(b2.localizedName, 16, 'en') },
            { label: 'HUNDO CP', value: b2.hundoL20 ? `${b2.hundoL20}` : 'Lvl 20 / 25' },
          ],
          aiPrompt:
            'Vertical 9:16 glowing amber and violet fantasy battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
        },
        {
          id: 'scene4',
          slideIndex: 3,
          badge: 'COUNTERS & 100% IVS',
          headline: 'POGOEVENTS.APP',
          subline: 'All Boss Counters • Search Strings • 100% IVs',
          voiceover: sanitizeVoiceover(
            `Check top ${b2.localizedName} counters and copy search strings for both bosses at Pogo Events dot app!`,
            'en'
          ),
          caption: 'All Boss Counters & 100% IVs → pogoevents.app',
          accent: '#22c55e',
          sprites: sprites.slice(0, 2),
          stats: [
            { label: 'COUNTERS', value: 'All 2 Bosses' },
            { label: 'LINK IN BIO', value: 'pogoevents.app' },
          ],
          aiPrompt:
            'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
        },
      ];
    }

    // 3 or 4 distinct bosses (6 or 8 slides: 2 per boss):
    // 1 dedicated Info/CP scene per boss (slideIndex = bossIdx * 2) + 1 final Counters & CTA scene (slideIndex = last boss's counters slide)
    allBosses.forEach((boss, idx) => {
      const cpHint = formatBossCpHint(boss, lang);
      const bossTypesStr = (boss.types || []).join('/');
      const isFirst = idx === 0;
      const slideIdx = idx * 2;
      const accent = accents[idx % accents.length];

      if (lang === 'ja') {
        const vo = isFirst
          ? `${dateWithTimeJa}の${modeBadgeJa}に${allNamesLabel}の全${allBosses.length}種が登場！まずは${boss.localizedName}、${cpHint ? `${cpHint}、` : ''}色違い確率${shinyOddsJa}です。`
          : `${idx + 1}体目は${boss.localizedName}！${cpHint ? `${cpHint}をチェック、` : ''}${bossTypesStr ? `${bossTypesStr}タイプなので専用対策で挑みましょう。` : '高個体値と色違いを狙いましょう。'}`;

        scenes.push({
          id: `scene${idx + 1}`,
          slideIndex: slideIdx,
          badge: `${modeBadgeJa} ${idx + 1}/${allBosses.length} • ${cleanDateJa}`,
          headline: truncateAtBoundary(boss.localizedName, 22, 'ja'),
          subline: truncateAtBoundary(cpHint || `色違い確率 ${shinyOddsJa} ✨`, 32, 'ja'),
          voiceover: sanitizeVoiceover(vo, 'ja'),
          caption: truncateAtBoundary(
            `${idx + 1}/${allBosses.length} ${boss.localizedName}${cpHint ? `（${cpHint}）` : ''}`,
            42,
            'ja'
          ),
          accent,
          sprites: pickSpriteForBoss(boss),
          stats: [
            { label: '登場ボス', value: `${idx + 1}/${allBosses.length}` },
            { label: boss.hundoL20 ? '100%CP' : '色違い', value: boss.hundoL20 ? `${boss.hundoL20}` : `${shinyOddsJa} ✨` },
          ],
          aiPrompt:
            'Vertical 9:16 blazing crimson and electric indigo battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
        });
      } else {
        const vo = isFirst
          ? `${allNamesLabel} hit ${isRaidDay ? 'Raid Day' : isRaidHour ? 'Raid Hour' : '5-Star Raids'} on ${dateWithTimeEn}! First up, ${boss.localizedName}${cpHint ? `—${cpHint}` : ''} with ~${shinyOddsEn} shiny odds.`
          : `Next up, ${boss.localizedName}${cpHint ? ` with ${cpHint}` : ''}${bossTypesStr ? ` (${bossTypesStr} type)` : ''}—check its specific type counters on the poster!`;

        scenes.push({
          id: `scene${idx + 1}`,
          slideIndex: slideIdx,
          badge: `${modeBadgeEn} ${idx + 1}/${allBosses.length} • ${dateRange.toUpperCase()}`,
          headline: truncateAtBoundary(boss.localizedName.toUpperCase(), 38, 'en'),
          subline: truncateAtBoundary(cpHint || `Shiny Odds ~${shinyOddsEn} ✨`, 52, 'en'),
          voiceover: sanitizeVoiceover(vo, 'en'),
          caption: truncateAtBoundary(
            `${idx + 1}/${allBosses.length} ${boss.localizedName}${cpHint ? ` • ${cpHint}` : ''}`,
            64,
            'en'
          ),
          accent,
          sprites: pickSpriteForBoss(boss),
          stats: [
            { label: 'BOSS', value: `${idx + 1} of ${allBosses.length}` },
            { label: boss.hundoL20 ? '100% CP' : 'SHINY', value: boss.hundoL20 ? `${boss.hundoL20}` : `~${shinyOddsEn} ✨` },
          ],
          aiPrompt:
            'Vertical 9:16 blazing crimson and electric indigo battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
        });
      }
    });

    // Final Counters + CTA scene mapped to the final boss's counters slide
    const finalCountersSlideIdx = allBosses.length * 2 - 1;
    if (lang === 'ja') {
      scenes.push({
        id: `scene${allBosses.length + 1}`,
        slideIndex: finalCountersSlideIdx,
        badge: '全ボス最強対策＆検索文字列',
        headline: 'POGOEVENTS.APP',
        subline: `全${allBosses.length}種の最強対策・個体値100%CP表・検索文字列`,
        voiceover: sanitizeVoiceover(
          `${allNamesLabel}それぞれの最強対策パーティと100%CP表は、ポゴイベンツ・ドット・アップで今すぐチェック！`,
          'ja'
        ),
        caption: `全${allBosses.length}種対策＆100%CP表 → pogoevents.app/ja`,
        accent: '#22c55e',
        sprites: sprites.slice(0, 3),
        stats: [
          { label: '全ボス対応', value: `全${allBosses.length}種` },
          { label: '日本語対応', value: 'pogoevents.app' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      });
    } else {
      scenes.push({
        id: `scene${allBosses.length + 1}`,
        slideIndex: finalCountersSlideIdx,
        badge: 'ALL BOSS COUNTERS & 100% IVS',
        headline: 'POGOEVENTS.APP',
        subline: `Top Counters for All ${allBosses.length} Bosses • Search Strings`,
        voiceover: sanitizeVoiceover(
          `Grab top raid counters, search strings, and 100% IV tables for ${allNamesLabel} anytime at Pogo Events dot app!`,
          'en'
        ),
        caption: `Counters for All ${allBosses.length} Bosses → pogoevents.app`,
        accent: '#22c55e',
        sprites: sprites.slice(0, 3),
        stats: [
          { label: 'COUNTERS', value: `All ${allBosses.length} Bosses` },
          { label: 'LINK IN BIO', value: 'pogoevents.app' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      });
    }

    return scenes;
  }

  // ── Single Boss or Same-Type Combined Trio (e.g. Uxie/Mesprit/Azelf) ──
  const singleCpHint = allBosses[0] ? formatBossCpHint(allBosses[0], lang) : '';
  const dateWithTimeEn = timeWindow ? `${dateRange}, ${timeWindow}` : dateRange;

  if (lang === 'ja') {
    const cleanDate = dateRange.replace(' (JST)', '');
    const dateWithTimeJa = timeWindow ? `${cleanDate} ${timeWindow}` : cleanDate;
    return [
      {
        id: 'scene1',
        slideIndex: 0,
        badge: `${isRaidDay ? 'レイド・デイ' : 'レイドローテーション'} • ${cleanDate}`,
        headline: truncateAtBoundary(bossName, 22, 'ja'),
        subline: truncateAtBoundary(singleCpHint || `色違い確率 ${shinyOddsJa} ✨ 個体値100%CPをチェック`, 32, 'ja'),
        voiceover: sanitizeVoiceover(
          `ポケモンGOの${isRaidDay ? 'レイド・デイ' : 'レイド'}に「${bossName}」が${isRaidDay ? dateWithTimeJa : cleanDate}に登場！色違い確率は${shinyOddsJa}です。`,
          'ja'
        ),
        caption: truncateAtBoundary(`${bossName} ${isRaidDay ? 'レイド・デイ' : 'レイド'}（${cleanDate}・色違い${shinyOddsJa}）`, 42, 'ja'),
        accent: '#ef4444',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '開催期間', value: truncateAtBoundary(cleanDate, 14, 'ja') },
          { label: '色違い確率', value: `${shinyOddsJa} ✨` },
        ],
        aiPrompt:
          'Vertical 9:16 blazing crimson and electric indigo battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: 1,
        badge: isRaidDay ? 'レイド・デイ＆100%CP' : 'レイドアワー＆天候ブースト',
        headline: isRaidDay ? '色違い確率アップ＆無料パス' : '水曜18時レイドアワー注目',
        subline: truncateAtBoundary(singleCpHint || '通常PL20＆天候ブーストPL25の100%CPを確認', 32, 'ja'),
        voiceover: sanitizeVoiceover(
          isRaidDay
            ? `2枚目は捕獲時の個体値100%CPと天候ブースト情報！${singleCpHint ? `${singleCpHint}を` : 'PL20とPL25の100%CPを'}事前にチェックしましょう。`
            : `2枚目はレイドアワーと天候ブースト情報！捕獲前に${singleCpHint || 'PL20とブーストPL25の個体値100%CP'}を確認しておきましょう。`,
          'ja'
        ),
        caption: truncateAtBoundary(
          isRaidDay ? `レイド・デイ ${singleCpHint || 'PL20/25 100%CPをチェック'}` : 'レイドアワー・PL20/25 個体値100%CPをチェック',
          42,
          'ja'
        ),
        accent: '#38bdf8',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: isRaidDay ? '開催時間' : 'レイドアワー', value: isRaidDay ? (timeWindow || cleanDate) : '水曜 18:00〜' },
          { label: '高個体値', value: allBosses[0]?.hundoL20 ? `CP ${allBosses[0].hundoL20}` : 'PL20 / PL25' },
        ],
        aiPrompt:
          'Vertical 9:16 electric cyan lightning and storm clouds over stadium, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: 2,
        badge: '最強レイド対策＆攻略',
        headline: 'POGOEVENTS.APP',
        subline: '最強対策ランキング・推奨討伐人数・検索文字列',
        voiceover: sanitizeVoiceover(
          `3枚目の最強対策パーティで${bossName}を攻略！全対策と100%CP表はポゴイベンツ・ドット・アップで！`,
          'ja'
        ),
        caption: '最強対策＆個体値100%表 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: sprites.slice(0, 2),
        stats: [
          { label: '対策パーティ', value: '最強DPS順' },
          { label: '日本語対応', value: 'pogoevents.app' },
        ],
        aiPrompt:
          'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  return [
    {
      id: 'scene1',
      slideIndex: 0,
      badge: `${isRaidDay ? 'RAID DAY' : 'RAID ROTATION'} • ${dateRange.toUpperCase()}`,
      headline: truncateAtBoundary(bossName.toUpperCase(), 38, 'en'),
      subline: truncateAtBoundary(singleCpHint || `Shiny Odds ~${shinyOddsEn} ✨ • Catch CP & Weaknesses`, 52, 'en'),
      voiceover: sanitizeVoiceover(
        isRaidDay
          ? `${bossName} Raid Day runs ${dateWithTimeEn} with boosted ${shinyOddsEn} shiny odds!`
          : `${bossName} enters Pokémon GO Raids from ${dateRange} with roughly ${shinyOddsEn} shiny odds!`,
        'en'
      ),
      caption: truncateAtBoundary(
        `${bossName} ${isRaidDay ? 'Raid Day' : 'Raids'} • ${dateRange} (~${shinyOddsEn} Shiny)`,
        64,
        'en'
      ),
      accent: '#ef4444',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'DATES', value: truncateAtBoundary(dateRange, 16, 'en') },
        { label: 'SHINY ODDS', value: `~${shinyOddsEn} ✨` },
      ],
      aiPrompt:
        'Vertical 9:16 blazing crimson and electric indigo battle arena sky, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: 1,
      badge: isRaidDay ? 'RAID DAY HUNDO CP & WEATHER' : 'RAID HOUR & WEATHER BOOST',
      headline: 'CHECK YOUR HUNDO CP',
      subline: truncateAtBoundary(
        isRaidDay
          ? singleCpHint || `${dateWithTimeEn} • Lvl 20 & Lvl 25 Hundo CP`
          : singleCpHint || 'Wednesday 6–7 PM Raid Hour • Lvl 20 & Lvl 25 CP',
        52,
        'en'
      ),
      voiceover: sanitizeVoiceover(
        isRaidDay
          ? `Slide two shows weather boosts and exact catch CP—memorize ${singleCpHint || 'both Level 20 and boosted Level 25 hundo C P'} before raiding!`
          : `Slide two highlights Raid Hour and weather boosts—memorize ${singleCpHint || 'both Level 20 and boosted Level 25 hundo C P'} before catching!`,
        'en'
      ),
      caption: truncateAtBoundary(
        isRaidDay
          ? `Raid Day • ${singleCpHint || 'Check Level 20 & Boosted Hundo CP'}`
          : 'Raid Hour • Check Level 20 & Weather-Boosted Hundo CP',
        64,
        'en'
      ),
      accent: '#38bdf8',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: isRaidDay ? 'WINDOW' : 'RAID HOUR', value: isRaidDay ? (timeWindow || dateRange) : 'Wed 6–7 PM' },
        { label: 'HUNDO CP', value: allBosses[0]?.hundoL20 ? `${allBosses[0].hundoL20}` : 'Lvl 20 / 25' },
      ],
      aiPrompt:
        'Vertical 9:16 electric cyan lightning and storm clouds over stadium, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: 2,
      badge: 'TOP RAID COUNTERS',
      headline: 'POGOEVENTS.APP',
      subline: 'Best Counters • Recommended Party • 100% IV Tables',
      voiceover: sanitizeVoiceover(
        `Slide three lists the top ${bossName} counters! Check full ER rankings and party size at Pogo Events dot app!`,
        'en'
      ),
      caption: 'Full Raid Counters & 100% IVs → pogoevents.app',
      accent: '#22c55e',
      sprites: sprites.slice(0, 2),
      stats: [
        { label: 'COUNTERS', value: 'Live ER Rank' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 futuristic neon purple and emerald gaming arena outro, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

export function buildDefaultVideoScenes(
  event: SocialEventInput,
  details?: SocialEventDetailsInput,
  lang: SocialLanguage = 'en',
  wave?: SocialWave,
  summaryMeta?: SocialSummaryMeta
): SocialVideoSceneSpec[] {
  if (wave === 'weekly_summary' || wave === 'monthly_summary') {
    return buildPeriodicSummaryVideoScenes(event, details, lang, wave, summaryMeta);
  }

  const sprites = extractFeaturedSprites(event, details, lang);
  const archetype = resolveSocialInfographicArchetype(event, details);

  if (archetype === 'max') {
    return buildMaxVideoScenes(event, details, lang, sprites);
  }
  if (archetype === 'spotlight') {
    return buildSpotlightVideoScenes(event, details, lang, sprites);
  }
  if (archetype === 'community-day') {
    return buildCommunityDayVideoScenes(event, details, lang, sprites);
  }
  if (archetype === 'rocket') {
    return buildRocketVideoScenes(event, details, lang, sprites);
  }
  if (archetype === 'raid') {
    return buildRaidVideoScenes(event, details, lang, sprites);
  }

  // Multi-slide EventInfographic ('special-event' & 'season-gopass')
  const title = getLocalizedTitle(event, details, lang);
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const bonuses = getLocalizedBonuses(event, details, lang);
  const parts = resolveEventInfographicParts(event, details);

  const overviewIdx = Math.max(0, parts.indexOf('overview'));
  const spawnsIdx = parts.includes('spawns') ? parts.indexOf('spawns') : overviewIdx;
  const raidsIdx = parts.indexOf('raids');
  const researchIdx = parts.indexOf('research');
  const midSecondaryIdx =
    raidsIdx >= 0 ? raidsIdx : researchIdx >= 0 ? researchIdx : spawnsIdx;
  const finalIdx =
    researchIdx >= 0 && researchIdx !== midSecondaryIdx
      ? researchIdx
      : parts.length > 1
        ? parts.length - 1
        : overviewIdx;

  const debutNames = (details?.debuts || [])
    .map((p: any) => localizePokemonName(p?.name || '', lang))
    .filter(Boolean);
  const spawnNames = (details?.spawns || [])
    .map((p: any) => localizePokemonName(p?.name || '', lang))
    .filter(Boolean);
  const raidNames = (details?.raids || [])
    .flatMap((entry: any) => (Array.isArray(entry?.list) ? entry.list : [entry]))
    .map((p: any) => localizePokemonName(p?.name || '', lang))
    .filter(Boolean);
  const eggNames = (details?.eggs || [])
    .flatMap((g: any) => (Array.isArray(g?.contents) ? g.contents : []))
    .map((p: any) => localizePokemonName(p?.name || '', lang))
    .filter(Boolean);

  const headlineMonNames = formatNameList(
    [...debutNames, ...spawnNames, ...sprites.map((s) => s.name)],
    lang,
    3
  );
  const raidOrEggNames = formatNameList([...raidNames, ...eggNames], lang, 2);

  const s1Sprites = sprites.slice(0, 2);
  const s2Sprites = sprites.slice(1, 4).length > 0 ? sprites.slice(1, 4) : sprites.slice(0, 2);
  const s3Sprites = sprites.slice(2, 5).length > 0 ? sprites.slice(2, 5) : sprites.slice(0, 3);
  const s4Sprites = sprites.slice(0, 2);

  if (lang === 'ja') {
    const cleanDate = dateRange.replace(' (JST)', '');
    const titleSpoken = formatSpokenClause(title, 28, 'ja', { stripJaQuotes: true });
    const bonus1Display = truncateAtBoundary(
      bonuses[0] || 'イベント限定ボーナス＆ピックアップポケモンが登場',
      38,
      'ja'
    );
    const bonus2Display = bonuses[1] ? truncateAtBoundary(bonuses[1], 36, 'ja') : '';
    const bonus1Spoken = formatSpokenClause(
      bonuses[0] || 'イベント限定ボーナスとピックアップポケモンが登場',
      65,
      'ja',
      { stripJaQuotes: true }
    );
    const bonus2Spoken = bonuses[1]
      ? formatSpokenClause(bonuses[1], 65, 'ja', { stripJaQuotes: true })
      : '';

    const spawnsVoice = sanitizeVoiceover(
      debutNames.length > 0
        ? `注目の初登場・色違い枠は${headlineMonNames}です！`
        : headlineMonNames
          ? `注目の出現ポケモンは${headlineMonNames}！色違いを狙いましょう。`
          : 'イベント限定ピックアップポケモンの色違いを狙いましょう！',
      'ja'
    );

    const slide3Voice = sanitizeVoiceover(
      raidNames.length > 0
        ? `レイドには${formatNameList(raidNames, 'ja', 2)}が登場！${bonus2Spoken ? `さらに${bonus2Spoken}も適用されます。` : '対策パーティを準備しましょう。'}`
        : eggNames.length > 0
          ? `タマゴやリサーチでは${formatNameList(eggNames, 'ja', 2)}が狙えます！${bonus2Spoken ? `${bonus2Spoken}も注目です。` : ''}`
          : bonus2Spoken
            ? `さらに${bonus2Spoken}も適用！限定リサーチや報酬もお見逃しなく。`
            : '限定フィールドリサーチやレイド・タマゴ報酬も合わせて回収しましょう！',
      'ja'
    );

    return [
      {
        id: 'scene1',
        slideIndex: overviewIdx,
        badge: `${cleanDate} • ポケモンGO`,
        headline: truncateAtBoundary(title, 24, 'ja'),
        subline: truncateAtBoundary(bonus1Display, 32, 'ja'),
        voiceover: sanitizeVoiceover(
          `ポケモンGO「${titleSpoken}」が${cleanDate}に開催！注目ボーナスは${bonus1Spoken}です。`,
          'ja'
        ),
        caption: truncateAtBoundary(`${title}（${cleanDate}）`, 42, 'ja'),
        accent: '#facc15',
        sprites: s1Sprites,
        stats: [
          { label: '開催期間', value: truncateAtBoundary(cleanDate, 14, 'ja') },
          { label: 'ピックアップ', value: `${sprites.length}種以上` },
        ],
        aiPrompt:
          'Vertical 9:16 ultra-vibrant anime-inspired Tokyo night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        slideIndex: spawnsIdx,
        badge: '出現ポケモン＆色違い',
        headline: truncateAtBoundary(headlineMonNames || '注目ピックアップ', 22, 'ja'),
        subline: truncateAtBoundary(
          headlineMonNames ? `注目ピックアップ：${headlineMonNames}` : bonus1Display,
          32,
          'ja'
        ),
        voiceover: spawnsVoice,
        caption: truncateAtBoundary(
          headlineMonNames ? `注目：${headlineMonNames}` : bonus1Display,
          42,
          'ja'
        ),
        accent: '#38bdf8',
        sprites: s2Sprites,
        stats: [
          { label: '最優先ポイント', value: '限定ボーナス' },
          { label: '色違い狙い', value: '確率チェック ✨' },
        ],
        aiPrompt:
          'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        slideIndex: midSecondaryIdx,
        badge: raidNames.length > 0 ? 'レイド・報酬まとめ' : 'タマゴ・リサーチ・報酬',
        headline: truncateAtBoundary(raidOrEggNames || '報酬＆ボーナスも要チェック', 22, 'ja'),
        subline: truncateAtBoundary(bonus2Display || bonus1Display, 32, 'ja'),
        voiceover: slide3Voice,
        caption: truncateAtBoundary(bonus2Display || raidOrEggNames || bonus1Display, 42, 'ja'),
        accent: '#a855f7',
        sprites: s3Sprites,
        stats: [
          { label: '対戦・レイド', value: '最強評価対応' },
          { label: '個体値100%', value: 'CP早見表あり' },
        ],
        aiPrompt:
          'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene4',
        slideIndex: finalIdx,
        badge: '無料イベント攻略サイト',
        headline: 'POGOEVENTS.APP',
        subline: '開催カウントダウン・検索文字列・個体値100%表',
        voiceover:
          '検索文字列のワンタップコピーと個体値100パーセントCP表は、ポゴイベンツ・ドット・アップで今すぐチェック！',
        caption: '詳しい攻略＆検索フィルター → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: s4Sprites,
        stats: [
          { label: '日本語完全対応', value: 'pogoevents.app' },
          { label: 'プロフから開く', value: '無料ツール公開中' },
        ],
        aiPrompt:
          'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  // English multi-slide EventInfographic (~52-64 words total, ~20-24s, synced to actual slides)
  const bonus1Display = truncateAtBoundary(
    bonuses[0] || 'Boosted event bonuses and featured encounters',
    64,
    'en'
  );
  const bonus2Display = bonuses[1] ? truncateAtBoundary(bonuses[1], 60, 'en') : '';
  const bonus1Spoken = formatSpokenClause(
    bonuses[0] || 'Boosted event bonuses and featured encounters',
    115,
    'en'
  );
  const bonus2Spoken = bonuses[1] ? formatSpokenClause(bonuses[1], 115, 'en') : '';

  const spawnsVoice = sanitizeVoiceover(
    debutNames.length > 0
      ? `On the spawns slide, hunt debuts and shinies including ${headlineMonNames}!`
      : headlineMonNames
        ? `Featured Pokémon to hunt include ${headlineMonNames}—watch for boosted shinies!`
        : 'Check the featured spawns and shiny targets highlighted on this slide!',
    'en'
  );

  const slide3Voice = sanitizeVoiceover(
    raidNames.length > 0
      ? `In Raids, battle ${formatNameList(raidNames, 'en', 2)}${bonus2Spoken ? `. Also active: ${bonus2Spoken}.` : ' and check top counters.'}`
      : eggNames.length > 0
        ? `Check Eggs and Research for ${formatNameList(eggNames, 'en', 2)}${bonus2Spoken ? `. Also active: ${bonus2Spoken}.` : '.'}`
        : bonus2Spoken
          ? `Also active: ${bonus2Spoken}. Don't skip the Field Research rewards!`
          : 'Check Field Research tasks, Eggs, and Raid bosses before the timer runs out!',
    'en'
  );

  return [
    {
      id: 'scene1',
      slideIndex: overviewIdx,
      badge: `${dateRange.toUpperCase()} • POKÉMON GO`,
      headline: truncateAtBoundary(title.toUpperCase(), 40, 'en'),
      subline: truncateAtBoundary(bonus1Display, 52, 'en'),
      voiceover: sanitizeVoiceover(`${title} runs ${dateRange}! Headline bonus: ${bonus1Spoken}.`, 'en'),
      caption: truncateAtBoundary(`${title} • ${dateRange}`, 64, 'en'),
      accent: '#facc15',
      sprites: s1Sprites,
      stats: [
        { label: 'DATES', value: truncateAtBoundary(dateRange, 16, 'en') },
        { label: 'FEATURED', value: `${sprites.length}+ Pokémon` },
      ],
      aiPrompt:
        'Vertical 9:16 ultra-vibrant anime-inspired night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      slideIndex: spawnsIdx,
      badge: 'FEATURED SPAWNS & SHINIES',
      headline: truncateAtBoundary((headlineMonNames || 'TOP FEATURED').toUpperCase(), 40, 'en'),
      subline: truncateAtBoundary(
        headlineMonNames ? `Hunt ${headlineMonNames}` : bonus1Display,
        52,
        'en'
      ),
      voiceover: spawnsVoice,
      caption: truncateAtBoundary(
        headlineMonNames ? `Featured: ${headlineMonNames}` : bonus1Display,
        64,
        'en'
      ),
      accent: '#38bdf8',
      sprites: s2Sprites,
      stats: [
        { label: 'PRIORITY #1', value: 'Active Bonus' },
        { label: 'SHINY HUNT', value: 'Check Odds ✨' },
      ],
      aiPrompt:
        'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      slideIndex: midSecondaryIdx,
      badge: raidNames.length > 0 ? 'RAIDS & REWARDS' : 'EGGS, RAIDS & RESEARCH',
      headline: truncateAtBoundary(
        (raidOrEggNames || 'BONUS & REWARD HIGHLIGHTS').toUpperCase(),
        40,
        'en'
      ),
      subline: truncateAtBoundary(bonus2Display || bonus1Display, 52, 'en'),
      voiceover: slide3Voice,
      caption: truncateAtBoundary(bonus2Display || raidOrEggNames || bonus1Display, 64, 'en'),
      accent: '#a855f7',
      sprites: s3Sprites,
      stats: [
        { label: 'META CHECK', value: 'PvP & PvE' },
        { label: 'HUNDO CP', value: 'Live Tables' },
      ],
      aiPrompt:
        'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene4',
      slideIndex: finalIdx,
      badge: 'FREE LIVE TRACKER',
      headline: 'POGOEVENTS.APP',
      subline: 'Live Countdown • Search Strings • 100% IVs',
      voiceover:
        'Copy ready-made search strings, check 100% IV tables, and track live countdowns at Pogo Events dot app!',
      caption: 'Full Guide & Search Strings → pogoevents.app',
      accent: '#22c55e',
      sprites: s4Sprites,
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

export function buildTemplateCopy(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  channel: SocialChannelKey,
  wave: SocialWave,
  options?: { xOmitUrlInTweet?: boolean; summaryMeta?: SocialSummaryMeta }
): SocialCopyBundle {
  const { lang } = CHANNEL_META[channel];
  const title = getLocalizedTitle(event, details, lang);
  const isBreaking = wave === 'breaking';
  const isWeekly = wave === 'weekly_summary';
  const isMonthly = wave === 'monthly_summary';
  const isSummary = isWeekly || isMonthly;
  const dateRange = formatEventDateRange(event.start, event.end, lang, {
    calendarDateOnly: isSummary,
  });
  const bonuses = getLocalizedBonuses(event, details, lang);
  const targetUrl = buildSocialTargetUrl(event.eventID, channel, lang, wave);
  const omitXUrl = Boolean(options?.xOmitUrlInTweet);
  const summaryMeta = options?.summaryMeta;
  const referenceDate = summaryMeta?.referenceDate || (event.start ? event.start.slice(0, 10) : '');
  const monthLabel = formatSummaryMonthLabel(referenceDate, lang);
  const summaryHighlights = (
    bonuses.length > 0 ? bonuses : summaryMeta?.headlineEvents || []
  ).map((h) => (lang === 'ja' ? localizeEnglishEventTitleFallback(h) : h));

  if (isSummary) {
    const videoScenes = buildDefaultVideoScenes(event, details, lang, wave, summaryMeta);

    if (channel === 'x_ja') {
      const header = isMonthly
        ? `🗓️【${monthLabel}のポケモンGO】月間スケジュールまとめ`
        : `🗓️【今週のポケモンGO】${dateRange.replace(' (JST)', '')}`;
      const bulletLines = summaryHighlights
        .slice(0, 3)
        .map((h) => `・${truncateAtBoundary(h, 36, 'ja')}`)
        .join('\n');
      const hashtags = ['#ポケモンGO', '#PokemonGO'];
      const ctaLine = omitXUrl
        ? '👇 全イベント詳細・対策・検索文字列はプロフのリンクから！'
        : `👇 全イベント詳細・対策まとめ\n${targetUrl}`;
      const rawBody = [header, bulletLines, ctaLine, hashtags.join(' ')]
        .filter(Boolean)
        .join('\n');
      return {
        channel,
        lang: 'ja',
        text: truncateAtBoundary(rawBody, 260, 'ja', { preserveNewlines: true }),
        hashtags,
        targetUrl,
        videoScenes,
        generatedBy: 'template',
      };
    }

    if (channel === 'x_en') {
      const header = isMonthly
        ? `🗓️ ${monthLabel.toUpperCase()} POKÉMON GO SCHEDULE:`
        : `🗓️ THIS WEEK IN POKÉMON GO (${dateRange}):`;
      const bulletLines = summaryHighlights
        .slice(0, 3)
        .map((h) => `• ${truncateAtBoundary(h, 48, 'en')}`)
        .join('\n');
      const hashtags = ['#PokemonGO', '#PoGoEvents'];
      const ctaLine = omitXUrl
        ? 'Full calendar, search strings & 100% IVs via link in bio! 👇'
        : `Full calendar, search strings & 100% IVs 👇\n${targetUrl}`;
      const rawBody = [header, bulletLines, '', ctaLine, '', hashtags.join(' ')]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n');
      return {
        channel,
        lang: 'en',
        text: truncateAtBoundary(rawBody, 275, 'en', { preserveNewlines: true }),
        hashtags,
        targetUrl,
        videoScenes,
        generatedBy: 'template',
      };
    }

    if (channel === 'instagram_en') {
      const hook = isMonthly
        ? `🗓️ ${monthLabel} Pokémon GO Monthly Event Calendar!`
        : `🗓️ This Week in Pokémon GO (${dateRange})!`;
      const bullets =
        summaryHighlights.length > 0
          ? summaryHighlights
              .slice(0, 5)
              .map((h) => `✨ ${h}`)
              .join('\n')
          : '✨ Swipe through the slides for every event, raid boss, spotlight hour, and bonus!';
      const hashtags = [
        '#PokemonGO',
        '#PokemonGOEvents',
        '#PokemonGOSchedule',
        '#PoGo',
        '#ShinyPokemon',
        '#PokemonGOGuide',
        '#PoGoEvents',
      ];
      const text = [
        hook,
        isMonthly
          ? `📅 ${summaryMeta?.eventCount || summaryHighlights.length || 'All'} Events in ${monthLabel}`
          : `📅 ${dateRange}`,
        '',
        bullets,
        '',
        '💾 Save & share this schedule with your local raid group! Tap the link in bio (pogoevents.app/en/links) for live countdowns, search strings & 100% IV tables.',
        '',
        hashtags.join(' '),
      ].join('\n');

      return {
        channel,
        lang: 'en',
        text,
        hashtags,
        targetUrl,
        generatedBy: 'template',
      };
    }

    // tiktok_en
    const hashtags = ['#PokemonGO', '#PoGo', '#PokemonGOEvents', '#PokemonGOSchedule', '#Gaming'];
    const lead = summaryHighlights[0]
      ? ` — ${truncateAtBoundary(summaryHighlights[0], 38, 'en')}`
      : '';
    const tiktokTitle = truncateAtBoundary(
      isMonthly
        ? `${monthLabel} Pokémon GO Schedule${lead}! ${hashtags.join(' ')}`
        : `This Week in Pokémon GO (${dateRange})${lead}! ${hashtags.join(' ')}`,
      150,
      'en'
    );

    return {
      channel,
      lang: 'en',
      text: tiktokTitle,
      tiktokTitle,
      hashtags,
      targetUrl,
      videoScenes,
      generatedBy: 'template',
    };
  }

  if (channel === 'x_ja') {
    const prefix = isBreaking ? '🚨【速報】' : '⏰【まもなく開催】';
    const topBonus = bonuses[0] ? `\n✨ ${truncateAtBoundary(bonuses[0], 55, 'ja')}` : '';
    const hashtags = ['#ポケモンGO', '#PokemonGO'];
    const ctaLine = omitXUrl
      ? '👇 詳細・個体値100%・検索フィルターはプロフのリンクから！'
      : `👇 詳細・個体値100%・対策まとめ\n${targetUrl}`;
    const rawBody = `${prefix}${title}\n📅 ${dateRange}${topBonus}\n${ctaLine}\n${hashtags.join(' ')}`;
    return {
      channel,
      lang: 'ja',
      text: truncateAtBoundary(rawBody, 260, 'ja', { preserveNewlines: true }),
      hashtags,
      targetUrl,
      videoScenes: buildDefaultVideoScenes(event, details, 'ja'),
      generatedBy: 'template',
    };
  }

  if (channel === 'x_en') {
    const prefix = isBreaking ? '🚨 NEW EVENT:' : '⏰ STARTING SOON:';
    const topBonus = bonuses[0] ? `\n✨ ${truncateAtBoundary(bonuses[0], 80, 'en')}` : '';
    const hashtags = ['#PokemonGO', '#PoGoEvents'];
    const ctaLine = omitXUrl
      ? 'Full countdown, search strings & 100% IV tables via link in bio! 👇'
      : `Live countdown, search strings & 100% IVs 👇\n${targetUrl}`;
    const text = `${prefix} ${title} (${dateRange})${topBonus}\n\n${ctaLine}\n\n${hashtags.join(' ')}`;
    return {
      channel,
      lang: 'en',
      text: truncateAtBoundary(text, 275, 'en', { preserveNewlines: true }),
      hashtags,
      targetUrl,
      videoScenes: buildDefaultVideoScenes(event, details, 'en'),
      generatedBy: 'template',
    };
  }

  if (channel === 'instagram_en') {
    const hook = isBreaking
      ? `🚨 Just Announced: ${title}!`
      : `⏰ Get Ready for ${title}!`;
    const bullets =
      bonuses.length > 0
        ? bonuses.slice(0, 3).map((b) => `✨ ${b}`).join('\n')
        : '✨ Check the slides for featured Pokémon, shiny odds, and active bonuses!';
    const hashtags = [
      '#PokemonGO',
      '#PokemonGOEvents',
      '#PoGo',
      '#ShinyPokemon',
      '#PokemonGOCommunity',
      '#PokemonGOGuide',
      '#PoGoEvents',
    ];
    const text = [
      hook,
      `📅 ${dateRange}`,
      '',
      bullets,
      '',
      '💾 Save this infographic for quick reference & tap the link in bio (pogoevents.app/en/links) for copy-paste search strings, 100% IV tables, and live countdowns!',
      '',
      hashtags.join(' '),
    ].join('\n');

    return {
      channel,
      lang: 'en',
      text,
      hashtags,
      targetUrl,
      generatedBy: 'template',
    };
  }

  // tiktok_en (Format B video)
  const hashtags = ['#PokemonGO', '#PoGo', '#PokemonGOEvents', '#ShinyPokemon', '#Gaming'];
  const tiktokTitle = truncateAtBoundary(
    `${title} (${dateRange}) — Don't Miss These Bonuses! ${hashtags.join(' ')}`,
    150,
    'en'
  );
  const videoScenes = buildDefaultVideoScenes(event, details, 'en');
  return {
    channel,
    lang: 'en',
    text: tiktokTitle,
    tiktokTitle,
    hashtags,
    targetUrl,
    videoScenes,
    generatedBy: 'template',
  };
}

/**
 * Generates platform-optimized copy (and Format B infographic-synced video scenes)
 * via Gemini 2.5 Flash grounded strictly in verified event facts, with deterministic fallback.
 */
export async function generateSocialCopyBundle(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  channel: SocialChannelKey,
  wave: SocialWave,
  options?: { disableGemini?: boolean; xOmitUrlInTweet?: boolean; summaryMeta?: SocialSummaryMeta }
): Promise<SocialCopyBundle> {
  const omitXUrl = Boolean(options?.xOmitUrlInTweet);
  const summaryMeta = options?.summaryMeta;
  const fallback = buildTemplateCopy(event, details, channel, wave, {
    xOmitUrlInTweet: omitXUrl,
    summaryMeta,
  });
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (options?.disableGemini || !apiKey) {
    return fallback;
  }

  const isWeekly = wave === 'weekly_summary';
  const isMonthly = wave === 'monthly_summary';
  const isSummary = isWeekly || isMonthly;
  const { lang } = CHANNEL_META[channel];
  const title = getLocalizedTitle(event, details, lang);
  const dateRange = formatEventDateRange(event.start, event.end, lang, {
    calendarDateOnly: isSummary,
  });
  const bonuses = getLocalizedBonuses(event, details, lang);
  const sprites = extractFeaturedSprites(event, details, lang);
  const targetUrl = fallback.targetUrl;
  const summaryKindLabel = isMonthly ? 'monthly calendar roundup' : 'weekly schedule roundup';
  const archetype = isSummary ? wave : resolveSocialInfographicArchetype(event, details);
  const baseScenes = fallback.videoScenes || [];
  const sceneCount = baseScenes.length || 4;

  const slidePlan = baseScenes.map((sc) => ({
    id: sc.id,
    slideIndex: sc.slideIndex ?? 0,
    focus: `${sc.badge} — ${sc.headline}`,
  }));

  const allRaidBosses = archetype === 'raid' ? extractAllRaidBosses(event, details, lang) : [];
  const factBlock = JSON.stringify({
    eventID: event.eventID,
    title,
    eventType: event.eventType || 'event',
    infographicArchetype: archetype,
    dateRange,
    wave,
    summaryMeta: summaryMeta || undefined,
    bonuses,
    featuredPokemon: sprites.map((s) => `${s.name} (${s.tag})`),
    raidBosses:
      allRaidBosses.length > 0
        ? allRaidBosses.map((b) => ({
            name: b.localizedName,
            types: b.types,
            hundoCpL20: b.hundoL20,
            hundoCpL25: b.hundoL25,
          }))
        : undefined,
    slidePlan,
    summary: truncateAtBoundary(
      event.editorialSummary?.[lang] || details?.editorialSummary?.[lang] || '',
      400,
      lang
    ),
    targetUrl: omitXUrl && (channel === 'x_en' || channel === 'x_ja') ? '(omit URL - mention link in bio)' : targetUrl,
  });

  let instruction = '';
  if (channel === 'x_ja') {
    const urlRule = omitXUrl
      ? '- Do NOT include any https:// or http:// URL in the tweet text (direct users to link in bio instead to avoid X link throttling).'
      : `- Include exact URL "${targetUrl}".`;
    const topicLine = isSummary
      ? `Write BOTH a natural Japanese X (Twitter) ${summaryKindLabel} post AND a punchy ${sceneCount}-scene (~18-24s) Japanese voiceover script that directly narrates the exact infographic slides in slidePlan.`
      : `Write BOTH a natural Japanese X (Twitter) video post AND a punchy ${sceneCount}-scene (~18-24s) Japanese voiceover script that directly narrates each infographic slide in slidePlan.`;
    instruction = `${topicLine}
Rules:
- Polite gaming news tone (です/ます). Always use official Japanese Pokémon names and Japanese labels (色違い, 個体値100%, ほしのすな) — NEVER leave English Pokémon names or "Shiny" untranslated.
- Tweet text under 120 Japanese characters, include "#ポケモンGO #PokemonGO".
${urlRule}
- Return EXACTLY ${sceneCount} scenes matching slidePlan 1-to-1 (each scene narrates what the viewer sees on that exact infographic slide!).
- Keep voiceover concise & energetic (~30-48 Japanese chars per scene), headline <= 22 chars, subline <= 32 chars, caption <= 42 chars. Never end a string mid-word.
- Only use facts from the JSON input. Never invent dates, CP values, or bonuses.
Return ONLY valid JSON:
{
  "text": string,
  "hashtags": string[],
  "scenes": [
    { "headline": string, "subline": string, "voiceover": string, "caption": string }
  ]
}`;
  } else if (channel === 'x_en') {
    const urlRule = omitXUrl
      ? '- Do NOT include any https:// or http:// URL in the tweet text (direct users to link in bio instead).'
      : `- Include exact URL "${targetUrl}".`;
    const topicLine = isSummary
      ? `Write BOTH a punchy English X (Twitter) ${summaryKindLabel} post AND a tight ${sceneCount}-scene (~18-24s, ~45-65 total spoken words) English voiceover script directly narrating the exact summary infographic slides in slidePlan.`
      : `Write BOTH a punchy English X (Twitter) video post AND a tight ${sceneCount}-scene (~18-24s, ~45-65 total spoken words) English voiceover script directly narrating each infographic slide in slidePlan.`;
    instruction = `${topicLine}
Rules:
- Tweet text max 255 characters including "#PokemonGO #PoGoEvents".
${urlRule}
- Return EXACTLY ${sceneCount} scenes matching slidePlan 1-to-1 (speak directly about what is shown on that slide, no generic filler!).
- Keep each scene concise (~11-17 spoken words), headline <= 36 chars, subline <= 52 chars, caption <= 64 chars. Complete words only!
- Only use facts from the JSON input.
Return ONLY valid JSON:
{
  "text": string,
  "hashtags": string[],
  "scenes": [
    { "headline": string, "subline": string, "voiceover": string, "caption": string }
  ]
}`;
  } else if (channel === 'instagram_en') {
    const topicLine = isSummary
      ? `Write an engaging English Instagram carousel caption for a Pokémon GO ${summaryKindLabel} listing the top headline events from the JSON.`
      : `Write an engaging English Instagram carousel caption for Pokémon GO players.`;
    instruction = `${topicLine}
Rules:
- Strong scroll-stopping first line, clean bullet points of verified ${isSummary ? 'events/highlights' : 'bonuses'}, CTA to Save the post and visit pogoevents.app/en/links (link in bio) for search strings & 100% IVs, plus 7 relevant hashtags.
- Only use facts from the JSON input.
Return ONLY valid JSON: { "text": string, "hashtags": string[] }`;
  } else {
    const topicLine = isSummary
      ? `Write a high-retention ~20-24s English TikTok ${summaryKindLabel} script (${sceneCount} scenes, ~45-65 total spoken words) directly narrating the exact summary infographic slides in slidePlan.`
      : `Write a high-retention ~18-24s English TikTok video script (${sceneCount} scenes, ~45-65 total spoken words) directly narrating each infographic slide in slidePlan.`;
    instruction = `${topicLine}
Rules:
- Return EXACTLY ${sceneCount} scenes matching slidePlan 1-to-1 so the voiceover describes the exact infographic slide on screen.
- Final scene ends with a punchy CTA to Pogo Events dot app (pogoevents.app).
- Keep headlines <= 36 chars, sublines <= 52 chars, captions <= 64 chars, ~11-17 spoken words per scene. Complete words only!
- Only use facts from the JSON input.
Return ONLY valid JSON:
{
  "tiktokTitle": string,
  "hashtags": string[],
  "scenes": [
    { "headline": string, "subline": string, "voiceover": string, "caption": string }
  ]
}`;
  }

  try {
    const res = await fetch(
      `${GEMINI_API_BASE}/${GEMINI_PRIMARY_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${instruction}\n\nFACTS:\n${factBlock}` }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      return fallback;
    }

    const data: any = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText || typeof rawText !== 'string') {
      return fallback;
    }

    const parsed = JSON.parse(rawText);

    const mergeScenes = (aiScenes: any[], sceneLang: SocialLanguage): SocialVideoSceneSpec[] =>
      baseScenes.map((base, idx) => {
        const ai = aiScenes[idx];
        if (!ai || typeof ai !== 'object') return base;
        const isJa = sceneLang === 'ja';
        const rawHeadline = typeof ai.headline === 'string' && ai.headline.trim() ? ai.headline.trim() : '';
        const headline = rawHeadline
          ? truncateAtBoundary(isJa ? rawHeadline : rawHeadline.toUpperCase(), isJa ? 24 : 42, sceneLang)
          : base.headline;
        const subline =
          typeof ai.subline === 'string' && ai.subline.trim()
            ? truncateAtBoundary(ai.subline.trim(), isJa ? 36 : 58, sceneLang)
            : base.subline;
        const voiceover =
          typeof ai.voiceover === 'string' && ai.voiceover.trim()
            ? sanitizeVoiceover(
                formatSpokenClause(ai.voiceover.trim(), isJa ? 140 : 200, sceneLang),
                sceneLang
              )
            : base.voiceover;
        const caption =
          typeof ai.caption === 'string' && ai.caption.trim()
            ? truncateAtBoundary(ai.caption.trim(), isJa ? 44 : 68, sceneLang)
            : base.caption;
        return {
          ...base,
          slideIndex: base.slideIndex,
          headline,
          subline,
          voiceover,
          caption,
        };
      });

    if (channel === 'tiktok_en') {
      const aiScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      const mergedScenes = mergeScenes(aiScenes, 'en');
      const titleOut =
        typeof parsed.tiktokTitle === 'string' && parsed.tiktokTitle.trim()
          ? truncateAtBoundary(parsed.tiktokTitle.trim(), 150, 'en')
          : fallback.tiktokTitle || fallback.text;
      const hashtags =
        Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
          ? parsed.hashtags.map((h: any) => String(h).trim()).filter(Boolean).slice(0, 8)
          : fallback.hashtags;

      return {
        ...fallback,
        text: titleOut,
        tiktokTitle: titleOut,
        hashtags,
        videoScenes: mergedScenes,
        generatedBy: 'gemini',
      };
    }

    if (typeof parsed.text === 'string' && parsed.text.trim().length > 10) {
      let text = parsed.text.trim();
      if (channel === 'x_en' || channel === 'x_ja') {
        if (omitXUrl) {
          text = text.replace(/https?:\/\/\S+/gi, '').replace(/\n{3,}/g, '\n\n').trim();
        } else if (!text.includes(targetUrl)) {
          text = `${text}\n${targetUrl}`;
        }
      }
      const hashtags =
        Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
          ? parsed.hashtags.map((h: any) => String(h).trim()).filter(Boolean).slice(0, 10)
          : fallback.hashtags;

      let videoScenes = fallback.videoScenes;
      if ((channel === 'x_en' || channel === 'x_ja') && Array.isArray(parsed.scenes) && fallback.videoScenes) {
        videoScenes = mergeScenes(parsed.scenes, channel === 'x_ja' ? 'ja' : 'en');
      }

      return {
        ...fallback,
        text:
          channel === 'x_en'
            ? truncateAtBoundary(text, 280, 'en', { preserveNewlines: true })
            : channel === 'x_ja'
              ? truncateAtBoundary(text, 260, 'ja', { preserveNewlines: true })
              : text,
        hashtags,
        videoScenes,
        generatedBy: 'gemini',
      };
    }
  } catch (err) {
    console.warn(`[SocialCopy] Falling back to deterministic template for ${channel}:`, (err as Error).message);
  }

  return fallback;
}
