import { POKEDEX_CATALOG, POKEDEX_MAP, type PokedexCatalogEntry, type PokemonType } from '../data/pokedexCatalog';
import { pokemonRankings, getPokemonByIdOrSlug } from '../data/pokemonRankings';
import { raidCountersDb } from '../data/raidCounters';
import metaIndexData from '../data/pokedexMetaIndex.json';
import { getPokemonName } from './pokemonTranslator';
import { getCounterTypes, getTopCountersForPokemon } from './pokemonCountersHelper';
import {
  getPokemonArtworkWithFallback,
  getBaseSpeciesDexId,
  stripPokemonCostumeModifiers,
} from './imageResolver';
import {
  classifyPokemonTraits,
  findVariantRankingRow,
  formatBossTierLabel,
  isHighTierBossTier,
  isLowTierBossTier,
  type PokemonTraitClassification,
  type PokemonUniqueBadge,
} from './pokemonTraitsHelper';
import { getRaidTierRank, inferMaxBattleMeta } from './raidTierUtils';
import { splitMultiPokemonNames } from './multiPokemonUtils';
import type { EventData } from '../components/EventCard';
import type { Language } from '../data/translations';

const META_INDEX = metaIndexData as Record<string, any>;

const TYPE_LABELS_BY_LANG: Record<string, Record<Language, string>> = {
  Normal: { cs: 'Normální', en: 'Normal', ja: 'ノーマル', ru: 'Нормальный' },
  Fire: { cs: 'Ohnivý', en: 'Fire', ja: 'ほのお', ru: 'Огненный' },
  Water: { cs: 'Vodní', en: 'Water', ja: 'みず', ru: 'Водный' },
  Grass: { cs: 'Travní', en: 'Grass', ja: 'くさ', ru: 'Травяной' },
  Electric: { cs: 'Elektrický', en: 'Electric', ja: 'でんき', ru: 'Электрический' },
  Ice: { cs: 'Ledový', en: 'Ice', ja: 'こおり', ru: 'Ледяной' },
  Fighting: { cs: 'Bojový', en: 'Fighting', ja: 'かくとう', ru: 'Боевой' },
  Poison: { cs: 'Jedový', en: 'Poison', ja: 'どく', ru: 'Ядовитый' },
  Ground: { cs: 'Zemní', en: 'Ground', ja: 'じめん', ru: 'Земляной' },
  Flying: { cs: 'Létající', en: 'Flying', ja: 'ひこう', ru: 'Летающий' },
  Psychic: { cs: 'Psychický', en: 'Psychic', ja: 'エスパー', ru: 'Психический' },
  Bug: { cs: 'Hmyzí', en: 'Bug', ja: 'むし', ru: 'Насекомый' },
  Rock: { cs: 'Kamenný', en: 'Rock', ja: 'いわ', ru: 'Каменный' },
  Ghost: { cs: 'Duchový', en: 'Ghost', ja: 'ゴースト', ru: 'Призрачный' },
  Dragon: { cs: 'Dračí', en: 'Dragon', ja: 'ドラゴン', ru: 'Драконий' },
  Steel: { cs: 'Ocelový', en: 'Steel', ja: 'はがね', ru: 'Стальной' },
  Dark: { cs: 'Temný', en: 'Dark', ja: 'あく', ru: 'Темный' },
  Fairy: { cs: 'Vílí', en: 'Fairy', ja: 'フェアリー', ru: 'Волшебный' },
};

export function localizeTypeName(type: string, lang: Language): string {
  const clean = type.replace(/\s*\(.*\)$/, '').trim();
  const cap = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  const base = TYPE_LABELS_BY_LANG[cap]?.[lang] || cap;
  if (type.includes('2.56') || type.includes('2x')) {
    return `${base} (2.56×)`;
  }
  if (type.includes('1.6')) {
    return `${base} (1.6×)`;
  }
  return base;
}

const EVENT_HEADING_BY_TYPE: Record<string, Record<Language, string>> = {
  'community-day': { cs: 'Community Day', en: 'Community Day', ja: 'コミュニティ・デイ', ru: 'День сообщества' },
  'raid-battles': { cs: 'Raidové bitvy', en: 'Raid Battles', ja: 'レイドバトル', ru: 'Рейдовые битвы' },
  'raid-day': { cs: 'Raid Day', en: 'Raid Day', ja: 'レイド・デイ', ru: 'День рейдов' },
  'raid-hour': { cs: 'Raid Hour', en: 'Raid Hour', ja: 'レイドアワー', ru: 'Час рейдов' },
  'raid-weekend': { cs: 'Raid Víkend', en: 'Raid Weekend', ja: 'レイドウィークエンド', ru: 'Рейдовые выходные' },
  'pokemon-spotlight-hour': { cs: 'Spotlight Hour', en: 'Spotlight Hour', ja: 'スポットライトアワー', ru: 'Час спавна' },
  'rocket-takeover': { cs: 'Team GO Rocket Takeover', en: 'Team GO Rocket Takeover', ja: 'GOロケット団占拠', ru: 'Захват Команды GO Rocket' },
  'go-battle-league': { cs: 'GO Battle League', en: 'GO Battle League', ja: 'GOバトルリーグ', ru: 'Лига Боевых Тренеров (GBL)' },
  'max-mondays': { cs: 'Max Mondays', en: 'Max Mondays', ja: 'マックスマンデー', ru: 'Макс-понедельник' },
  'max-battles': { cs: 'Max Battles', en: 'Max Battles', ja: 'マックスバトル', ru: 'Макс-битвы' },
  'research': { cs: 'Výzkumná událost', en: 'Research Event', ja: 'リサーチイベント', ru: 'Исследовательское событие' },
  'research-day': { cs: 'Research Day', en: 'Research Day', ja: 'リサーチ・デイ', ru: 'День исследований' },
  'hatch-day': { cs: 'Hatch Day', en: 'Hatch Day', ja: 'ふかの日', ru: 'День вылупления' },
  'season': { cs: 'Sezóna', en: 'Season', ja: 'シーズン', ru: 'Сезон' },
  'event': { cs: 'Herní událost', en: 'In-Game Event', ja: 'ゲーム内イベント', ru: 'Игровое событие' },
};

export function getLocalizedEventHeading(
  event: { eventType?: string; heading?: string },
  lang: Language
): string {
  const typeKey = (event.eventType || '').toLowerCase().trim();
  if (EVENT_HEADING_BY_TYPE[typeKey]) {
    return EVENT_HEADING_BY_TYPE[typeKey][lang] || EVENT_HEADING_BY_TYPE[typeKey].en;
  }
  const headingLower = (event.heading || '').toLowerCase();
  if (headingLower.includes('raid')) return EVENT_HEADING_BY_TYPE['raid-battles'][lang];
  if (headingLower.includes('community')) return EVENT_HEADING_BY_TYPE['community-day'][lang];
  if (headingLower.includes('rocket')) return EVENT_HEADING_BY_TYPE['rocket-takeover'][lang];
  if (headingLower.includes('max')) return EVENT_HEADING_BY_TYPE['max-battles'][lang];
  if (headingLower.includes('research')) return EVENT_HEADING_BY_TYPE['research'][lang];
  if (headingLower.includes('season')) return EVENT_HEADING_BY_TYPE['season'][lang];
  return EVENT_HEADING_BY_TYPE.event[lang];
}

/**
 * Detects canceled events (e.g., "[Canceled] Max Monday") that must never be indexed.
 */
export function isCanceledEvent(event: { name?: string | { en?: string; cs?: string }; eventID?: string; id?: string }): boolean {
  const rawName =
    typeof event.name === 'string'
      ? event.name
      : `${event.name?.en || ''} ${event.name?.cs || ''}`;
  const slug = event.eventID || event.id || '';
  return /\bcancell?ed\b/i.test(rawName) || /\bcancell?ed\b/i.test(slug);
}

/**
 * Determines whether an event is substantial enough to include in sitemap-events.xml.
 * Excludes canceled events, bare GBL sub-rotations, Spotlight/Raid/Max Hours, brand promo stubs,
 * expired events, and empty far-future "save the date" placeholders with zero announced Pokémon/bonuses.
 */
export function isSitemapWorthyEvent(event: {
  name?: string | { en?: string; cs?: string };
  eventID?: string;
  id?: string;
  eventType?: string;
  start?: string;
  end?: string;
  bonuses?: any[];
  spawns?: any[];
  extraData?: any;
}): boolean {
  if (isCanceledEvent(event)) return false;

  const slug = (event.eventID || event.id || '').toLowerCase();
  const type = (event.eventType || '').toLowerCase();
  const rawName = (
    typeof event.name === 'string'
      ? event.name
      : `${event.name?.en || ''} ${event.name?.cs || ''}`
  ).toLowerCase();

  if (!slug || slug === 'default-event') return false;

  // Exclude repetitive GBL rotation boilerplate and 1-hour micro-event stubs (with or without hyphens)
  if (
    slug.startsWith('gbl-') ||
    slug.startsWith('max-mondays-') ||
    slug.includes('spotlight') ||
    slug.startsWith('raid-hour-') ||
    slug.includes('raidhour') ||
    type === 'go-battle-league' ||
    type === 'max-mondays' ||
    type.includes('spotlight') ||
    type === 'raid-hour'
  ) {
    return false;
  }

  // Exclude thin third-party brand promotional stubs
  if (/\b(adidas|duolingo|amazon|prime-gaming|verizon|starbucks|mcdonalds)\b/i.test(slug) || /\b(adidas|duolingo)\b/i.test(rawName)) {
    return false;
  }

  // Exclude already-expired events (older than 24 hours)
  if (event.end) {
    const endTs = new Date(event.end).getTime();
    if (!isNaN(endTs) && endTs < Date.now() - 24 * 60 * 60 * 1000) {
      return false;
    }
  }

  // Exclude empty far-future "Save the Date" placeholders (> 30 days ahead without concrete spawns/bosses/bonuses)
  const hasExplicitExtraData = Boolean(
    (Array.isArray(event.bonuses) && event.bonuses.length > 0) ||
    (Array.isArray(event.spawns) && event.spawns.length > 0) ||
    (Array.isArray(event.extraData?.bonuses) && event.extraData.bonuses.length > 0) ||
    (Array.isArray(event.extraData?.spawns) && event.extraData.spawns.length > 0) ||
    (Array.isArray(event.extraData?.raidbattles?.bosses) && event.extraData.raidbattles.bosses.length > 0) ||
    (Array.isArray(event.extraData?.communityday?.spawns) && event.extraData.communityday.spawns.length > 0) ||
    (Array.isArray(event.extraData?.communityday?.bonuses) && event.extraData.communityday.bonuses.length > 0) ||
    event.extraData?.generic?.hasSpawns ||
    event.extraData?.generic?.hasFieldResearchTasks
  );

  if (event.start) {
    const startTs = new Date(event.start).getTime();
    const thirtyDaysAhead = Date.now() + 30 * 24 * 60 * 60 * 1000;
    if (!isNaN(startTs) && startTs > thirtyDaysAhead && !hasExplicitExtraData) {
      return false;
    }
  }

  // Exclude unannounced generic recurring date placeholders (e.g. "january-communityday2027", "raid-day-december-2026", "minior-showers-*-2027")
  const isGenericDatePlaceholder =
    /^(january|february|march|april|may|june|july|august|september|october|november|december)-communityday/i.test(slug) ||
    /^(super-mega-)?raid-day-(january|february|march|april|may|june|july|august|september|october|november|december)/i.test(slug) ||
    /^(max-battle|hatch)-day-(january|february|march|april|may|june|july|august|september|october|november|december)/i.test(slug) ||
    /^minior-showers-.*-202[789]$/i.test(slug);

  if (isGenericDatePlaceholder && !hasExplicitExtraData) {
    return false;
  }

  return true;
}

interface BonusRule {
  test: RegExp;
  render: (match: RegExpMatchArray) => Record<Language, string>;
}

const EVENT_BONUS_RULES: BonusRule[] = [
  {
    test: /one guaranteed candy xl when trading|guaranteed candy xl.*trad/i,
    render: () => ({
      cs: 'Garantovaný 1× Candy XL z každé výměny Pokémonů (pro trenéry od úrovně 31+).',
      en: 'Guaranteed 1× Candy XL from every Pokémon trade (Trainers level 31+).',
      ja: 'ポケモン交換でアメXLが1個確定ドロップ（トレーナーレベル31以上）。',
      ru: 'Гарантированная 1× XL конфета при каждом обмене покемонами (с 31 уровня тренера).',
    }),
  },
  {
    test: /increased.*candy xl|bonus candy xl|extra candy xl/i,
    render: () => ({
      cs: 'Zvýšená šance na zisk Candy XL při chytání a vývoji Pokémonů (úroveň 31+).',
      en: 'Boosted Candy XL drop rate from catches and evolutions (Trainers level 31+).',
      ja: 'ポケモン捕獲・進化時のアメXL獲得確率アップ（TL31以上）。',
      ru: 'Повышенный шанс получения XL конфет за поимку и эволюцию (уровень 31+).',
    }),
  },
  {
    test: /increased limits? on opening gifts|open up to (\d+) gifts|gift.*limit/i,
    render: () => ({
      cs: 'Navýšený denní limit otevírání, sběru z PokéStopů a ukládání dárků (Gifts) v batohu.',
      en: 'Expanded daily capacity for opening, collecting from PokéStops, and holding Gifts.',
      ja: 'ギフトの1日開封上限・所持上限・ポケストップ獲得数が拡大。',
      ru: 'Увеличенный дневной лимит открытия, получения с Покестопов и хранения подарков.',
    }),
  },
  {
    test: /(\d+)\s*[×x]\s*(?:catch\s+)?stardust|stardust.*(\d+)\s*[×x]/i,
    render: (m) => {
      const mult = m[1] || m[2] || '2';
      return {
        cs: `${mult}× Stardust za chytání Pokémonů (lze kombinovat se Star Piece).`,
        en: `${mult}× Catch Stardust multiplier (stacks with Star Piece).`,
        ja: `ポケモン捕獲時のほしのすな${mult}倍（ほしのかけら併用可）。`,
        ru: `${mult}× звёздной пыли за поимку покемонов (суммируется со Star Piece).`,
      };
    },
  },
  {
    test: /(\d+)\s*[×x]\s*(?:catch\s+)?xp|xp.*(\d+)\s*[×x]/i,
    render: (m) => {
      const mult = m[1] || m[2] || '2';
      return {
        cs: `${mult}× XP za chytání Pokémonů (lze kombinovat s Lucky Egg).`,
        en: `${mult}× Catch XP multiplier (stacks with Lucky Egg).`,
        ja: `ポケモン捕獲時のXPが${mult}倍（しあわせタマゴ併用可）。`,
        ru: `${mult}× опыта (XP) за поимку покемонов (суммируется с Lucky Egg).`,
      };
    },
  },
  {
    test: /(\d+)\s*[×x]\s*(?:catch\s+)?candy|candy.*(\d+)\s*[×x]/i,
    render: (m) => {
      const mult = m[1] || m[2] || '2';
      return {
        cs: `${mult}× Candy za chytání Pokémonů (navíc k bonusu Pinap Berry a Mega evoluce).`,
        en: `${mult}× Catch Candy bonus (stacks with Pinap Berries and active Mega boost).`,
        ja: `ポケモン捕獲時のアメが${mult}倍（パイルのみ・メガボーナス併用可）。`,
        ru: `${mult}× конфет за поимку покемонов (суммируется с ягодой Pinap и Мега-бонусом).`,
      };
    },
  },
  {
    test: /transfer.*candy|candy.*transfer/i,
    render: () => ({
      cs: 'Bonusové Candy za posílání (Transfer) Pokémonů profesorovi.',
      en: 'Extra Candy earned when transferring Pokémon to Professor Willow.',
      ja: 'ポケモンを博士に送った際にもらえるアメが増加。',
      ru: 'Дополнительные конфеты за отправку (Transfer) покемонов профессору.',
    }),
  },
  {
    test: /(1\/4|1\/2|half|quarter).*hatch|hatch\s*distance/i,
    render: (m) => {
      const frac = /1\/4|quarter/i.test(m[0]) ? '1/4' : '1/2';
      return {
        cs: `Zkrácená vzdálenost pro líhnutí vajec na ${frac} u vajec vložených do inkubátoru během události.`,
        en: `Reduced ${frac} Egg Hatch Distance for Eggs placed into Incubators during the event.`,
        ja: `イベント期間中にふかそうちに入れたタマゴの孵化距離が${frac}に短縮。`,
        ru: `Сокращённая дистанция вылупления яиц (${frac}) для яиц, помещённых в инкубатор во время события.`,
      };
    },
  },
  {
    test: /lure\s*module/i,
    render: () => ({
      cs: 'Prodloužená doba trvání Lure Modulů aktivovaných na PokéStopech během události.',
      en: 'Extended active duration for Lure Modules deployed during the event window.',
      ja: `イベント期間中に使用したルアーモジュールの効果時間が延長。`,
      ru: 'Увеличенная длительность работы Lure-модулей во время события.',
    }),
  },
  {
    test: /incense/i,
    render: () => ({
      cs: 'Prodloužená doba trvání Incense (vyjma Daily Adventure Incense) po dobu akce.',
      en: 'Extended active duration for standard Incense (excluding Daily Adventure Incense).',
      ja: 'おこう（おさんぽおこうを除く）の効果時間が延長。',
      ru: 'Продлённое время действия Incense (кроме Daily Adventure Incense).',
    }),
  },
  {
    test: /special\s*trade/i,
    render: () => ({
      cs: 'Navýšený denní limit Speciálních výměn (Special Trades) mezi trenéry.',
      en: 'Additional Special Trades allowed per day during the event.',
      ja: '期間中の特別な交換の1日上限回数が追加。',
      ru: 'Дополнительные особые обмены (Special Trades) в день на время события.',
    }),
  },
  {
    test: /stardust.*trad|trad.*stardust|less stardust/i,
    render: () => ({
      cs: 'Snížená cena Stardustu při výměnách (Trades) mezi trenéry.',
      en: 'Discounted Stardust cost for Pokémon trades.',
      ja: 'ポケモン交換に必要なほしのすなが割引。',
      ru: 'Сниженная стоимость обмена покемонами в звёздной пыли.',
    }),
  },
  {
    test: /raid\s*pass/i,
    render: () => ({
      cs: 'Extra bezplatné Raid Passy denně při protočení Photo Discu na Gymech.',
      en: 'Extra free daily Raid Passes obtainable by spinning Gym Photo Discs.',
      ja: 'ジムのフォトディスクを回すことで追加の無料レイドパスを入手可能。',
      ru: 'Дополнительные бесплатные Raid Pass при вращении фотодисков в Гимах.',
    }),
  },
  {
    test: /remote\s*raid/i,
    render: () => ({
      cs: 'Navýšený denní limit účasti v Remote Raidech.',
      en: 'Raised daily participation cap for Remote Raids.',
      ja: 'リモートレイドの1日参加上限が引き上げ。',
      ru: 'Повышенный дневной лимит участия в Remote-рейдах.',
    }),
  },
  {
    test: /max\s*particle|power\s*spot/i,
    render: () => ({
      cs: 'Bonusový limit a zvýšený zisk Max Particles z Power Spotů a průzkumu.',
      en: 'Boosted Max Particle collection limits and rewards from Power Spots.',
      ja: 'パワースポットからのマックス粒子獲得量・上限がアップ。',
      ru: 'Увеличенный лимит и бонусный сбор Max Particles с Power Spots.',
    }),
  },
  {
    test: /frustration|team\s*go\s*rocket|charged\s*tm/i,
    render: () => ({
      cs: 'Možnost odstranit útok Frustration u Shadow Pokémonů pomocí Charged TM a častější výskyt Team GO Rocket.',
      en: 'Use Charged TMs to remove Frustration from Shadow Pokémon alongside more frequent Team GO Rocket encounters.',
      ja: 'わざマシンスペシャルでシャドウポケモンの「やつあたり」を消去可能＆GOロケット団の出現率アップ。',
      ru: 'Возможность убрать атаку Frustration у Теневых покемонов с помощью Charged TM и более частые встречи с Командой GO Rocket.',
    }),
  },
  {
    test: /shiny/i,
    render: () => ({
      cs: 'Zvýšená šance na setkání s vybranými Shiny Pokémony během události.',
      en: 'Boosted Shiny encounter rate for featured event Pokémon.',
      ja: 'イベント注目ポケモンの色違い出現率がアップ。',
      ru: 'Повышенный шанс встретить блестящих (Shiny) покемонов события.',
    }),
  },
  {
    test: /snapshot/i,
    render: () => ({
      cs: 'Překvapení při focení GO Snapshot (bonusová setkání s eventovým Pokémonem).',
      en: 'Bonus GO Snapshot photobomb encounters during the event.',
      ja: 'GOスナップショット撮影でイベントポケモンのサプライズ出現。',
      ru: 'Сюрприз-встречи с покемонами события при съёмке GO Snapshot.',
    }),
  },
  {
    test: /friendship|buddy/i,
    render: () => ({
      cs: 'Zrychlený postup přátelství (Friendship) nebo bonusové výhody pro vašeho Buddy Pokémona.',
      en: 'Accelerated Friendship level progression or Buddy Pokémon adventure bonuses.',
      ja: 'フレンドの仲良し度アップ加速または相棒ポケモンのボーナス発動。',
      ru: 'Ускоренное повышение уровня дружбы или бонусы для покемона-напарника (Buddy).',
    }),
  },
  {
    test: /pokéstop\s*showcase|showcase/i,
    render: () => ({
      cs: 'Speciální soutěže PokéStop Showcases pro hlavní Pokémony události.',
      en: 'Featured PokéStop Showcases highlighting event Pokémon.',
      ja: 'イベント注目ポケモンを対象としたポケストップおひろめ開催。',
      ru: 'Специальные конкурсы PokéStop Showcases для покемонов события.',
    }),
  },
  {
    test: /timed\s*research|field\s*research|special\s*research/i,
    render: () => ({
      cs: 'Exkluzivní tematické úkoly Field / Timed Research s odměnami a setkáními.',
      en: 'Event-exclusive Field and Timed Research tasks awarding items and encounters.',
      ja: 'イベント限定のフィールドリサーチ・タイムチャレンジが登場。',
      ru: 'Тематические задания Field и Timed Research с наградами и встречами.',
    }),
  },
  {
    test: /go\s*battle\s*league|gbl|battle\s*set/i,
    render: () => ({
      cs: 'Bonusové odměny Stardustu a navýšený limit sad v GO Battle League.',
      en: 'Extra Stardust win rewards and expanded daily battle sets in GO Battle League.',
      ja: 'GOバトルリーグの勝利報酬ほしのすなアップ・1日のセット上限拡大。',
      ru: 'Дополнительная звёздная пыль и увеличенный лимит боёв в GO Battle League.',
    }),
  },
];

/**
 * Translates and editorially paraphrases raw event bonus strings
 * so (1) English pages never copy verbatim LeekDuck phrasing and (2) CS/JA/RU pages never
 * leak raw untranslated English sentences under localized headings.
 */
export function localizeEventBonus(rawText: string, lang: Language): string | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  // If the string already contains target-script localized characters (ignoring "Pokémon"/"PokéStop" acute é), keep it as-is
  const withoutBrandAccents = trimmed.replace(/pok[eé](?:mon|stop|ball|dex)s?/gi, '');
  if (lang === 'cs' && /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/.test(withoutBrandAccents)) return trimmed;
  if (lang === 'ja' && /[\u3040-\u30ff\u4e00-\u9faf]/.test(trimmed)) return trimmed;
  if (lang === 'ru' && /[\u0400-\u04ff]/.test(trimmed)) return trimmed;

  for (const rule of EVENT_BONUS_RULES) {
    const match = trimmed.match(rule.test);
    if (match) {
      return rule.render(match)[lang];
    }
  }

  // On English, return concise original fallback if unmatched; on CS/JA/RU avoid leaking raw English copy
  if (lang === 'en') {
    return trimmed;
  }

  return null;
}

const RECOMMENDED_MEGA_BY_TYPE: Record<PokemonType, string[]> = {
  Normal: ['Mega Lopunny', 'Mega Pidgeot', 'Mega Kangaskhan'],
  Fire: ['Mega Charizard Y', 'Primal Groudon', 'Mega Blaziken'],
  Water: ['Primal Kyogre', 'Mega Swampert', 'Mega Gyarados'],
  Grass: ['Mega Sceptile', 'Primal Groudon', 'Mega Venusaur'],
  Electric: ['Mega Rayquaza', 'Mega Manectric', 'Mega Ampharos'],
  Ice: ['Mega Abomasnow', 'Mega Glalie'],
  Fighting: ['Mega Lucario', 'Mega Blaziken', 'Mega Heracross'],
  Poison: ['Mega Gengar', 'Mega Beedrill', 'Mega Venusaur'],
  Ground: ['Primal Groudon', 'Mega Garchomp', 'Mega Swampert'],
  Flying: ['Mega Rayquaza', 'Mega Pidgeot', 'Mega Salamence'],
  Psychic: ['Mega Rayquaza', 'Mega Alakazam', 'Mega Gardevoir'],
  Bug: ['Mega Heracross', 'Mega Pinsir', 'Mega Scizor'],
  Rock: ['Mega Tyranitar', 'Mega Diancie', 'Mega Aerodactyl'],
  Ghost: ['Mega Gengar', 'Mega Banette'],
  Dragon: ['Mega Rayquaza', 'Mega Garchomp', 'Mega Salamence'],
  Dark: ['Mega Tyranitar', 'Mega Houndoom', 'Mega Gyarados'],
  Steel: ['Mega Aggron', 'Mega Scizor', 'Mega Steelix'],
  Fairy: ['Mega Gardevoir', 'Mega Diancie', 'Mega Altaria'],
};

export type EventPageArchetype =
  | 'raid'
  | 'max'
  | 'spotlight'
  | 'full-event'
  | 'gbl'
  | 'announcement';

export const ARCHETYPE_LABELS: Record<EventPageArchetype, Record<Language, string>> = {
  raid: { cs: 'Raidová událost', en: 'Raid Event', ja: 'レイドイベント', ru: 'Рейдовое событие' },
  max: { cs: 'Max Battle', en: 'Max Battle', ja: 'マックスバトル', ru: 'Макс-битва' },
  spotlight: { cs: 'Spotlight Hour', en: 'Spotlight Hour', ja: 'スポットライトアワー', ru: 'Час спавна' },
  'full-event': { cs: 'Herní událost', en: 'In-Game Event', ja: 'ゲーム内イベント', ru: 'Игровое событие' },
  gbl: { cs: 'GO Battle League', en: 'GO Battle League', ja: 'GOバトルリーグ', ru: 'GO Battle League' },
  announcement: { cs: 'Oznámení & Termín', en: 'Announcement', ja: '開催予定・お知らせ', ru: 'Анонс' },
};

const WEATHER_BY_TYPE: Record<PokemonType, { id: string; icon: string; label: Record<Language, string> }> = {
  Grass: { id: 'sunny', icon: '☀️', label: { cs: 'Slunečno', en: 'Sunny', ja: '晴天', ru: 'Солнечно' } },
  Fire: { id: 'sunny', icon: '☀️', label: { cs: 'Slunečno', en: 'Sunny', ja: '晴天', ru: 'Солнечно' } },
  Ground: { id: 'sunny', icon: '☀️', label: { cs: 'Slunečno', en: 'Sunny', ja: '晴天', ru: 'Солнечно' } },
  Water: { id: 'rainy', icon: '🌧️', label: { cs: 'Déšť', en: 'Rainy', ja: '雨', ru: 'Дождь' } },
  Electric: { id: 'rainy', icon: '🌧️', label: { cs: 'Déšť', en: 'Rainy', ja: '雨', ru: 'Дождь' } },
  Bug: { id: 'rainy', icon: '🌧️', label: { cs: 'Déšť', en: 'Rainy', ja: '雨', ru: 'Дождь' } },
  Normal: { id: 'partly-cloudy', icon: '⛅', label: { cs: 'Polojasno', en: 'Partly Cloudy', ja: 'ときどき曇り', ru: 'Переменная' } },
  Rock: { id: 'partly-cloudy', icon: '⛅', label: { cs: 'Polojasno', en: 'Partly Cloudy', ja: 'ときどき曇り', ru: 'Переменная' } },
  Fairy: { id: 'cloudy', icon: '☁️', label: { cs: 'Zataženo', en: 'Cloudy', ja: '曇り', ru: 'Облачно' } },
  Fighting: { id: 'cloudy', icon: '☁️', label: { cs: 'Zataženo', en: 'Cloudy', ja: '曇り', ru: 'Облачно' } },
  Poison: { id: 'cloudy', icon: '☁️', label: { cs: 'Zataženo', en: 'Cloudy', ja: '曇り', ru: 'Облачно' } },
  Dragon: { id: 'windy', icon: '🌬️', label: { cs: 'Větrno', en: 'Windy', ja: '強風', ru: 'Ветрено' } },
  Flying: { id: 'windy', icon: '🌬️', label: { cs: 'Větrno', en: 'Windy', ja: '強風', ru: 'Ветрено' } },
  Psychic: { id: 'windy', icon: '🌬️', label: { cs: 'Větrno', en: 'Windy', ja: '強風', ru: 'Ветрено' } },
  Ice: { id: 'snow', icon: '❄️', label: { cs: 'Sníh', en: 'Snow', ja: '雪', ru: 'Снег' } },
  Steel: { id: 'snow', icon: '❄️', label: { cs: 'Sníh', en: 'Snow', ja: '雪', ru: 'Снег' } },
  Dark: { id: 'fog', icon: '🌫️', label: { cs: 'Mlha', en: 'Fog', ja: '霧', ru: 'Туман' } },
  Ghost: { id: 'fog', icon: '🌫️', label: { cs: 'Mlha', en: 'Fog', ja: '霧', ru: 'Туман' } },
};

export function getWeatherBoostsForTypes(types: PokemonType[], lang: Language): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const t of types) {
    const w = WEATHER_BY_TYPE[t];
    if (w && !seen.has(w.id)) {
      seen.add(w.id);
      labels.push(`${w.icon} ${w.label[lang]}`);
    }
  }
  return labels;
}

export type FeaturedPokemonRole =
  | 'boss'
  | 'debut'
  | 'spotlight'
  | 'spawn'
  | 'egg'
  | 'research'
  | 'attack'
  | 'featured';

export interface EventFeaturedPokemon {
  key: string;
  dexId: number;
  slug: string;
  name: string;
  localizedName: string;
  imageUrl: string;
  fallbackUrl: string;
  canBeShiny: boolean;
  role: FeaturedPokemonRole;
  tier?: string;
  exclusiveMove?: string;
  traits?: PokemonTraitClassification;
}

export interface EventBossIntelligence {
  dexId: number;
  slug: string;
  name: string;
  localizedName: string;
  imageUrl: string;
  fallbackUrl: string;
  tier: string;
  tierLabel: string;
  isMaxBattle: boolean;
  mpCost?: number;
  canBeShiny: boolean;
  types: PokemonType[];
  localizedTypes: string[];
  weatherBoosts: string[];
  weaknesses: string[];
  stats: { attack: number; defense: number; stamina: number };
  cpLv20: number;
  cpLv25: number;
  cpLv50: number;
  recommendedTrainers: string;
  traits: PokemonTraitClassification;
  pveSummary: string | null;
  pvpSummary: string | null;
  maxSummary: string | null;
  counters: {
    name: string;
    localizedName: string;
    slug: string;
    dexId: number;
    imageUrl: string;
    fallbackUrl: string;
    fastMove: string;
    chargedMove: string;
    dps: number;
  }[];
}

export interface EventCompactBoss {
  dexId: number;
  slug: string;
  name: string;
  localizedName: string;
  imageUrl: string;
  fallbackUrl: string;
  tier: string;
  tierLabel: string;
  isMaxBattle: boolean;
  mpCost?: number;
  canBeShiny: boolean;
  types: PokemonType[];
  localizedTypes: string[];
  cpLv20: number;
  cpLv25: number;
  traits: PokemonTraitClassification;
}

export interface EventSpawnIntelligence {
  dexId: number;
  slug: string;
  name: string;
  localizedName: string;
  imageUrl: string;
  fallbackUrl: string;
  types: PokemonType[];
  localizedTypes: string[];
  canBeShiny: boolean;
  role: FeaturedPokemonRole;
  tier: 'high-meta' | 'unique';
  traits: PokemonTraitClassification;
  badges: PokemonUniqueBadge[];
  exclusiveMove?: string;
  cpLv15: number;
  cpLv20: number;
  cpLv50: number;
  pveSummary: string | null;
  pvpSummary: string | null;
  maxSummary: string | null;
  recommendedMegas: string[];
  hundoFilterString: string;
  pvpFilterString: string;
}

export interface EventSpotlightSummary {
  bonusLabel: string;
  pokemon: {
    dexId: number;
    slug: string;
    name: string;
    localizedName: string;
    imageUrl: string;
    fallbackUrl: string;
    canBeShiny: boolean;
    types: PokemonType[];
    localizedTypes: string[];
    recommendedMegas: string[];
    cpLv20: number;
    cpLv50: number;
    traits: PokemonTraitClassification;
  }[];
  searchString: string;
}

export interface EventFeaturedAttackItem {
  pokemonName: string;
  localizedName: string;
  dexId: number | null;
  slug: string | null;
  moveName: string;
  isEliteMove: boolean;
  imageUrl: string;
  fallbackUrl: string;
}

export interface EventGblInfo {
  leagues: string[];
  stardustBonus4x: boolean;
  dateLabel?: string;
}

export interface EventGblLeagueBreakdown {
  leagueKey: string;
  leagueTitle: string;
  cpLimitLabel: string;
  topPicks: {
    rank: number;
    dexId: number;
    slug: string;
    name: string;
    localizedName: string;
    imageUrl: string;
    fallbackUrl: string;
    types: PokemonType[];
    score: number;
    moveset: string;
  }[];
}

export interface EventIntelligenceBundle {
  archetype: EventPageArchetype;
  leadSummary: string;
  searchString: string;
  featuredEntries: PokedexCatalogEntry[];
  featuredPokemon: EventFeaturedPokemon[];
  bossBreakdowns: EventBossIntelligence[];
  compactBosses: EventCompactBoss[];
  spawnBreakdowns: EventSpawnIntelligence[];
  spotlightSummary: EventSpotlightSummary | null;
  featuredAttacks: EventFeaturedAttackItem[];
  gblInfo: EventGblInfo | null;
  gblBreakdowns: EventGblLeagueBreakdown[];
  editorialSections: { heading: string; paragraphs: string[] }[];
  faqs: { question: string; answer: string }[];
}

function extractText(val: any, lang: Language): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    if (lang === 'ja' && val.ja) return val.ja;
    if (lang === 'cs' && val.cs) return val.cs;
    if (lang === 'ru' && val.ru) return val.ru;
    return val.en || val.cs || val.ja || '';
  }
  return String(val);
}

let sortedCatalogCache: PokedexCatalogEntry[] | null = null;
function getSortedCatalog(): PokedexCatalogEntry[] {
  if (!sortedCatalogCache) {
    sortedCatalogCache = [...POKEDEX_CATALOG].sort((a, b) => b.names.en.length - a.names.en.length);
  }
  return sortedCatalogCache;
}

const FORM_PREFIX_RE =
  /\b(Mega|Primal|Alolan|Galarian|Hisuian|Paldean|Gigantamax|G-Max|Shadow|Origin(?:\s+Forme)?|Therian(?:\s+Forme)?|Crowned\s+Sword|Crowned\s+Shield|Dusk\s+Mane|Dawn\s+Wings)\b/i;

function splitMultiPokemonString(raw: string): string[] {
  return splitMultiPokemonNames(raw);
}

function findCatalogEntryForName(rawName: string): PokedexCatalogEntry | null {
  if (!rawName || /^unannounced$/i.test(rawName.trim())) return null;
  const baseDexId = getBaseSpeciesDexId(rawName);
  if (baseDexId && POKEDEX_MAP[baseDexId]) {
    return POKEDEX_MAP[baseDexId];
  }
  const stripped = stripPokemonCostumeModifiers(rawName).toLowerCase();
  for (const entry of getSortedCatalog()) {
    const enLower = entry.names.en.toLowerCase();
    if (enLower.length < 3) continue;
    const escaped = enLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (regex.test(stripped)) {
      return entry;
    }
  }
  return null;
}

function extractFormMatchesFromText(text: string): { displayName: string; entry: PokedexCatalogEntry }[] {
  if (!text || typeof text !== 'string') return [];
  const results: { displayName: string; entry: PokedexCatalogEntry }[] = [];
  const seenKeys = new Set<string>();
  const lowerText = text.toLowerCase();

  for (const entry of getSortedCatalog()) {
    const enName = entry.names.en;
    const enLower = enName.toLowerCase();
    if (enLower.length < 3) continue;
    if (!lowerText.includes(enLower)) continue;

    const escaped = enLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fullRe = new RegExp(
      `(?:^|[^a-z0-9])((?:(?:Mega|Primal|Alolan|Galarian|Hisuian|Paldean|Gigantamax|G-Max|Shadow|Origin(?:\\s+Forme)?|Therian(?:\\s+Forme)?|Clone|Armored)\\s+)?${escaped}(?:\\s+(?:X|Y|\\(Therian(?:\\s+Forme)?\\)|\\(Origin(?:\\s+Forme)?\\)|Therian\\s+Forme|Origin\\s+Forme))?)(?=[^a-z0-9]|$)`,
      'gi'
    );
    let m: RegExpExecArray | null;
    while ((m = fullRe.exec(text)) !== null) {
      const matchedPhrase = m[1].trim().replace(/\s+/g, ' ');
      const normalizedKey = stripPokemonCostumeModifiers(matchedPhrase).toLowerCase();
      if (!seenKeys.has(normalizedKey)) {
        seenKeys.add(normalizedKey);
        results.push({ displayName: matchedPhrase, entry });
      }
      if (results.length >= 16) return results;
    }
  }
  return results;
}

function localizeDisplayPokemonName(rawName: string, entry: PokedexCatalogEntry, lang: Language): string {
  const translated = getPokemonName(rawName, lang);
  if (translated && translated !== rawName) return translated;
  if (lang === 'ja' && !FORM_PREFIX_RE.test(rawName) && !/wearing|clone|armored/i.test(rawName)) {
    return entry.names.ja || rawName;
  }
  return translated || (lang === 'ja' ? entry.names.ja : getPokemonName(entry.names.en, lang));
}

function hasKnownBossNames(event: EventData, rawDetails?: any): boolean {
  const extra = (event.extraData || {}) as any;
  const candidateNames: string[] = [];

  if (Array.isArray(extra?.raidbattles?.bosses)) {
    extra.raidbattles.bosses.forEach((b: any) => {
      const n = typeof b === 'string' ? b : extractText(b?.name || b, 'en');
      if (n) candidateNames.push(n);
    });
  }
  if (Array.isArray(extra?.maxbattles?.bosses)) {
    extra.maxbattles.bosses.forEach((b: any) => {
      const n = typeof b === 'string' ? b : extractText(b?.name || b, 'en');
      if (n) candidateNames.push(n);
    });
  }
  const rawRaids: any[] = rawDetails?.raids || extra?.raids || [];
  if (Array.isArray(rawRaids)) {
    rawRaids.forEach((rg: any) => {
      if (rg && Array.isArray(rg.list)) {
        rg.list.forEach((b: any) => {
          const n = typeof b === 'string' ? b : extractText(b?.name || b, 'en');
          if (n) candidateNames.push(n);
        });
      } else {
        const n = typeof rg === 'string' ? rg : extractText(rg?.name || rg, 'en');
        if (n) candidateNames.push(n);
      }
    });
  }

  return candidateNames.some((n) => {
    const clean = n.trim();
    return clean.length > 0 && !/^unannounced$/i.test(clean) && !/^tbd$/i.test(clean);
  });
}

function hasStructuredSpawnsOrRaids(event: EventData, rawDetails?: any): boolean {
  const extra = (event.extraData || {}) as any;
  const spawns =
    (event as any).spawns ||
    extra?.spawns ||
    extra?.communityday?.spawns ||
    rawDetails?.spawns ||
    [];
  return (Array.isArray(spawns) && spawns.length > 0) || hasKnownBossNames(event, rawDetails);
}

/**
 * Classifies every Pokémon GO event into 1 of 6 factual page archetypes:
 * 1. raid          — raid-battles, raid-hour, raid-day (with known bosses)
 * 2. max           — max-battles, max-mondays (with known bosses)
 * 3. spotlight     — pokemon-spotlight-hour
 * 4. full-event    — community-day, full event, go-pass, season, rocket-takeover
 * 5. gbl           — go-battle-league
 * 6. announcement  — isSaveTheDate, thin isMonthlyOverview w/o spawns/raids, choose-your-path,
 *                    pokemon-go-tour preview, research collab, or unannounced raid/max stub
 */
export function classifyEventArchetype(event: EventData, rawDetails?: any): EventPageArchetype {
  const extra = (event.extraData || {}) as any;
  const typeLower = (event.eventType || '').toLowerCase().trim();
  const slugLower = (event.eventID || '').toLowerCase().trim();
  const nameLower = (event.name || '').toLowerCase().trim();

  // 1. Explicit Save-the-Date stubs -> always announcement
  if (extra?.isSaveTheDate) {
    return 'announcement';
  }

  // 2. GBL rotations
  if (
    typeLower === 'go-battle-league' ||
    typeLower === 'pvp' ||
    Boolean(extra?.gbl) ||
    slugLower.startsWith('gbl-')
  ) {
    return 'gbl';
  }

  // 3. Spotlight Hour
  if (
    typeLower === 'pokemon-spotlight-hour' ||
    typeLower === 'spotlight-hour' ||
    Boolean(extra?.spotlight?.name)
  ) {
    return 'spotlight';
  }

  // 4. Thin announcements & previews without spawns/raids
  if (typeLower === 'choose-your-path') {
    return 'announcement';
  }
  if (typeLower === 'pokemon-go-tour' && !hasStructuredSpawnsOrRaids(event, rawDetails)) {
    return 'announcement';
  }
  if (typeLower === 'research' && !hasStructuredSpawnsOrRaids(event, rawDetails)) {
    return 'announcement';
  }
  if (extra?.isMonthlyOverview && !hasStructuredSpawnsOrRaids(event, rawDetails)) {
    return 'announcement';
  }

  // 5. Max Battles & Max Mondays
  const isMaxType =
    typeLower === 'max-battles' ||
    typeLower === 'max-mondays' ||
    typeLower === 'dynamax-mondays' ||
    Boolean(extra?.maxbattles?.bosses?.length);
  if (isMaxType) {
    return hasKnownBossNames(event, rawDetails) ? 'max' : 'announcement';
  }

  // 6. Raid Battles, Raid Hour, Raid Day, Raid Weekend
  const isRaidType =
    typeLower === 'raid-battles' ||
    typeLower === 'raid-hour' ||
    typeLower === 'raid-day' ||
    typeLower === 'raid-weekend';
  if (isRaidType) {
    return hasKnownBossNames(event, rawDetails) ? 'raid' : 'announcement';
  }

  // Unannounced placeholder in title with zero structured spawns/raids
  if (/\bunannounced\b/i.test(nameLower) && !hasStructuredSpawnsOrRaids(event, rawDetails)) {
    return 'announcement';
  }

  // 7. Full events (community-day, event, go-pass, season, rocket-takeover, etc.)
  return 'full-event';
}

const ROLE_PRIORITY: Record<FeaturedPokemonRole, number> = {
  debut: 1,
  boss: 2,
  spotlight: 3,
  attack: 4,
  spawn: 5,
  egg: 6,
  research: 7,
  featured: 8,
};

function inferBossTierFromContext(
  explicitTier: string | undefined,
  bossName: string,
  event: EventData
): string | undefined {
  if (explicitTier && explicitTier.trim()) return explicitTier.trim();
  const typeLower = (event.eventType || '').toLowerCase();
  const nameLower = `${event.name || ''} ${bossName}`.toLowerCase();

  if (/\b(gigantamax|g-?max)\b/i.test(bossName)) return 'gigantamax';
  if (/\bprimal\b/i.test(bossName)) return 'primal';
  if (/\bsuper\s+mega\b/i.test(nameLower)) return 'super-mega';
  if (/\bmega\b/i.test(bossName)) return 'mega';
  if (/\bdynamax\b/i.test(bossName) || typeLower === 'max-mondays') return 'max';
  if (/\bshadow\b/i.test(bossName) && (typeLower === 'raid-hour' || typeLower === 'raid-battles' || typeLower === 'raid-day')) {
    return 'shadow-5';
  }
  if (typeLower === 'raid-hour' || typeLower === 'raid-day' || typeLower === 'raid-battles') {
    const entry = findCatalogEntryForName(bossName);
    if (entry && (entry.rarityClass === 'legendary' || entry.rarityClass === 'mythical' || entry.rarityClass === 'ultra_beast')) {
      return '5';
    }
    if (typeLower === 'raid-hour') return '5';
  }
  return explicitTier;
}

/**
 * Extracts all featured Pokémon from structured event & detail arrays (flattening nested raids/eggs,
 * max battles, spotlight, debuts, spawns, featured attacks, research) plus title/editorial text fallback,
 * returning form-aware artwork URLs, exclusive moves, and safe base-species fallbacks.
 */
export function extractEventFeaturedPokemon(
  event: EventData,
  rawDetails: any,
  lang: Language
): EventFeaturedPokemon[] {
  const map = new Map<string, EventFeaturedPokemon>();

  const registerPokemon = (
    rawName: string,
    role: FeaturedPokemonRole,
    canBeShiny?: boolean,
    tier?: string,
    exclusiveMove?: string
  ) => {
    for (const part of splitMultiPokemonString(rawName)) {
      const entry = findCatalogEntryForName(part);
      if (!entry) continue;
      const cleanFormKey = stripPokemonCostumeModifiers(part).toLowerCase() || entry.slug;
      const resolvedTier = role === 'boss' ? inferBossTierFromContext(tier, part, event) : tier;
      const existing = map.get(cleanFormKey);
      const shinyFlag = Boolean(canBeShiny);
      if (existing) {
        if (ROLE_PRIORITY[role] < ROLE_PRIORITY[existing.role]) {
          existing.role = role;
        }
        if (shinyFlag) existing.canBeShiny = true;
        if (resolvedTier && (!existing.tier || (role === 'boss' && isHighTierBossTier(resolvedTier, part)))) {
          existing.tier = resolvedTier;
        }
        if (exclusiveMove && !existing.exclusiveMove) {
          existing.exclusiveMove = exclusiveMove;
        }
        if (part.length > existing.name.length && part.length <= 60) {
          existing.name = part;
          existing.localizedName = localizeDisplayPokemonName(part, entry, lang);
        }
        continue;
      }

      const art = getPokemonArtworkWithFallback(part, false);
      map.set(cleanFormKey, {
        key: cleanFormKey,
        dexId: entry.dexId,
        slug: entry.slug,
        name: part,
        localizedName: localizeDisplayPokemonName(part, entry, lang),
        imageUrl: art.imageUrl,
        fallbackUrl: art.fallbackUrl,
        canBeShiny: typeof canBeShiny === 'boolean' ? canBeShiny : entry.canBeShinyInGo,
        role,
        tier: resolvedTier,
        exclusiveMove,
      });
    }
  };

  const extra = (event.extraData || {}) as any;

  // 1. Debuts
  const debuts: any[] = rawDetails?.debuts || extra?.debuts || [];
  if (Array.isArray(debuts)) {
    debuts.forEach((d) => {
      const name = typeof d === 'string' ? d : extractText(d?.name || d, 'en');
      registerPokemon(name, 'debut', Boolean(d?.canBeShiny || d?.isShinyAvailable));
    });
  }

  // 2. Raid & Max Battle bosses (rawDetails.raids first so explicit tiers 1/3/4/5/mega/shadow-5 win)
  const rawRaids: any[] = rawDetails?.raids || extra?.raids || [];
  if (Array.isArray(rawRaids)) {
    rawRaids.forEach((rGroup: any) => {
      if (rGroup && Array.isArray(rGroup.list)) {
        const tierLabel = typeof rGroup.tier === 'string' ? rGroup.tier : undefined;
        rGroup.list.forEach((boss: any) => {
          const name = typeof boss === 'string' ? boss : extractText(boss?.name || boss, 'en');
          registerPokemon(name, 'boss', Boolean(boss?.canBeShiny || boss?.isShinyAvailable), tierLabel);
        });
      } else {
        const name = typeof rGroup === 'string' ? rGroup : extractText(rGroup?.name || rGroup, 'en');
        registerPokemon(name, 'boss', Boolean(rGroup?.canBeShiny || rGroup?.isShinyAvailable), rGroup?.tier);
      }
    });
  }
  if (Array.isArray(extra?.raidbattles?.bosses)) {
    extra.raidbattles.bosses.forEach((b: any) => {
      const name = typeof b === 'string' ? b : extractText(b?.name || b, 'en');
      registerPokemon(name, 'boss', Boolean(b?.canBeShiny || b?.isShinyAvailable), b?.tier);
    });
  }
  if (Array.isArray(extra?.maxbattles?.bosses)) {
    extra.maxbattles.bosses.forEach((b: any) => {
      const name = typeof b === 'string' ? b : extractText(b?.name || b, 'en');
      registerPokemon(name, 'boss', Boolean(b?.canBeShiny || b?.isShinyAvailable), b?.tier || 'max');
    });
  }

  // 3. Spotlight Hour (prefer structured list[] with per-Pokémon canBeShiny before falling back to spotlight.name)
  if (Array.isArray(extra?.spotlight?.list) && extra.spotlight.list.length > 0) {
    extra.spotlight.list.forEach((item: any) => {
      const name = typeof item === 'string' ? item : extractText(item?.name || item, 'en');
      const itemShiny =
        typeof item === 'object' && typeof item?.canBeShiny === 'boolean'
          ? item.canBeShiny
          : typeof item === 'object' && typeof item?.isShinyAvailable === 'boolean'
            ? item.isShinyAvailable
            : Boolean(extra.spotlight.canBeShiny);
      registerPokemon(name, 'spotlight', itemShiny);
    });
  } else if (extra?.spotlight?.name) {
    registerPokemon(extra.spotlight.name, 'spotlight', Boolean(extra.spotlight.canBeShiny));
  }

  // 4. Featured Attacks
  const featuredAttacks: any[] = rawDetails?.featuredAttacks || extra?.featuredAttacks || [];
  if (Array.isArray(featuredAttacks)) {
    featuredAttacks.forEach((fa: any) => {
      const name = typeof fa === 'string' ? fa : extractText(fa?.pokemonName || fa?.pokemon || fa?.name, 'en');
      const moveName = typeof fa === 'object' ? extractText(fa?.moveName || fa?.attack || fa?.move, 'en') : undefined;
      registerPokemon(name, 'attack', undefined, undefined, moveName);
    });
  }

  // 5. Wild Spawns & Community Day Spawns
  const spawnSources = [
    (event as any).spawns,
    extra?.spawns,
    extra?.communityday?.spawns,
    rawDetails?.spawns,
  ];
  spawnSources.forEach((list) => {
    if (!Array.isArray(list)) return;
    list.forEach((s: any) => {
      const name = typeof s === 'string' ? s : extractText(s?.name || s, 'en');
      registerPokemon(name, 'spawn', Boolean(s?.canBeShiny || s?.isShinyAvailable));
    });
  });

  // 6. Eggs
  const rawEggs: any[] = rawDetails?.eggs || extra?.eggs || [];
  if (Array.isArray(rawEggs)) {
    rawEggs.forEach((eg: any) => {
      if (eg && Array.isArray(eg.contents)) {
        const distLabel = typeof eg.distance === 'string' ? eg.distance : undefined;
        eg.contents.forEach((c: any) => {
          const name = typeof c === 'string' ? c : extractText(c?.name || c, 'en');
          registerPokemon(name, 'egg', Boolean(c?.canBeShiny || c?.isShinyAvailable), distLabel);
        });
      } else {
        const name = typeof eg === 'string' ? eg : extractText(eg?.name || eg, 'en');
        registerPokemon(name, 'egg', Boolean(eg?.canBeShiny || eg?.isShinyAvailable));
      }
    });
  }

  // 7. Field / Timed Research encounter rewards
  const rawResearch: any[] = rawDetails?.research || extra?.research || [];
  if (Array.isArray(rawResearch)) {
    rawResearch.forEach((r: any) => {
      const rewardText = extractText(r?.reward, 'en');
      if (rewardText) {
        extractFormMatchesFromText(rewardText).forEach(({ displayName }) => {
          registerPokemon(displayName, 'research', Boolean(r?.isShinyAvailable || r?.canBeShiny));
        });
      }
    });
  }

  // 8. Title scanning
  const titleCandidates = [event.name || '', event.localizedName?.en || ''].filter(Boolean).join(' | ');
  extractFormMatchesFromText(titleCandidates).forEach(({ displayName }) => {
    registerPokemon(displayName, 'featured');
  });

  // 9. Editorial summary fallback ONLY when structured arrays are sparse AND not a GBL/Save-the-Date announcement
  const archetypeHint = classifyEventArchetype(event, rawDetails);
  if (map.size === 0 && archetypeHint !== 'gbl' && !extra?.isSaveTheDate) {
    const fallbackTextParts = [
      event.editorialSummary?.en || '',
      rawDetails?.editorialSummary?.en || '',
      ...(Array.isArray(event.localizedBonuses?.en) ? event.localizedBonuses!.en : []),
    ].filter(Boolean);
    if (fallbackTextParts.length > 0) {
      extractFormMatchesFromText(fallbackTextParts.join(' ')).forEach(({ displayName }) => {
        registerPokemon(displayName, 'featured');
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role])
    .slice(0, 24);
}

/**
 * Matches Pokémon mentioned in event title, bosses, spawns, eggs, raids, max battles,
 * featured attacks, research, spotlight, or editorial summary against POKEDEX_CATALOG.
 */
export function matchFeaturedPokemonForEvent(
  event: EventData,
  rawDetails?: any
): PokedexCatalogEntry[] {
  const featured = extractEventFeaturedPokemon(event, rawDetails, 'en');
  const matchedMap = new Map<number, PokedexCatalogEntry>();
  for (const item of featured) {
    if (matchedMap.size >= 12) break;
    const entry = POKEDEX_MAP[item.dexId];
    if (entry && !matchedMap.has(entry.dexId)) {
      matchedMap.set(entry.dexId, entry);
    }
  }
  return Array.from(matchedMap.values());
}

/**
 * Trims raw editorialSummary to a concise, factual 1–2 sentence lead (max ~260 chars),
 * rejecting corrupted mixed-script text (e.g. Cyrillic leaked into Czech copy).
 */
function buildConciseLeadSummary(
  event: EventData,
  archetype: EventPageArchetype,
  displayEventName: string,
  localizedHeading: string,
  startFormatted: string,
  endFormatted: string,
  featuredNamesList: string[],
  localizedBonusList: string[],
  lang: Language
): string {
  const rawSummary = (event.editorialSummary?.[lang] || '').trim();
  const hasScriptCorruption = lang === 'cs' && /[\u0400-\u04ff]/.test(rawSummary);

  if (rawSummary && !hasScriptCorruption) {
    const firstBlock = rawSummary.split(/\n{2,}/)[0].replace(/\s+/g, ' ').trim();
    const sentences = firstBlock.match(/[^.!?。]+[.!?。]?/g) || [firstBlock];
    let concise = '';
    for (const s of sentences.slice(0, 2)) {
      const candidate = (concise ? `${concise} ${s.trim()}` : s.trim()).trim();
      if (candidate.length > 280 && concise.length >= 60) break;
      concise = candidate;
    }
    if (concise.length > 300) {
      concise = `${concise.slice(0, 297).replace(/\s+\S*$/, '')}…`;
    }
    if (concise) return concise;
  }

  const datePart = endFormatted ? `${startFormatted} – ${endFormatted}` : startFormatted;
  const monPart = featuredNamesList.length > 0 ? featuredNamesList.slice(0, 4).join(', ') : '';
  const bonusPart = localizedBonusList.length > 0 ? localizedBonusList[0] : '';

  if (lang === 'cs') {
    if (archetype === 'announcement') {
      return `Potvrzený termín události „${displayEventName}“ (${localizedHeading}): ${datePart}.${bonusPart ? ` ${bonusPart}.` : ''}`;
    }
    return `Událost „${displayEventName}“ (${localizedHeading}) probíhá ${datePart}.${monPart ? ` Hlavní Pokémoni: ${monPart}.` : ''}`;
  }
  if (lang === 'ja') {
    return `「${displayEventName}」（${localizedHeading}）の開催期間：${datePart}。${monPart ? `注目ポケモン：${monPart}。` : ''}`;
  }
  if (lang === 'ru') {
    return `Событие «${displayEventName}» (${localizedHeading}) проходит ${datePart}.${monPart ? ` Главные покемоны: ${monPart}.` : ''}`;
  }
  if (archetype === 'announcement') {
    return `Scheduled window for ${displayEventName} (${localizedHeading}): ${datePart}.${bonusPart ? ` ${bonusPart}.` : ''}`;
  }
  return `${displayEventName} (${localizedHeading}) runs ${datePart}.${monPart ? ` Featured Pokémon: ${monPart}.` : ''}`;
}

function formatPveSummary(traits: PokemonTraitClassification, lang: Language): string | null {
  if (!traits.pve) return null;
  if (!traits.pve.isHighMeta && !traits.isHighTierBoss) return null;
  const moveStr =
    traits.pve.fastMove && traits.pve.chargedMove
      ? `${traits.pve.fastMove} + ${traits.pve.chargedMove}`
      : '';
  const rankStr =
    traits.pve.typeRank !== null && traits.pve.typeRank <= 25
      ? `#${traits.pve.typeRank} ${localizeTypeName(traits.pve.attackType, lang)}`
      : `${traits.pve.score}/100`;
  return moveStr ? `${rankStr} • ${moveStr}` : rankStr;
}

function formatPvpSummary(traits: PokemonTraitClassification): string | null {
  const parts: string[] = [];
  if (traits.pvp.greatRank !== null && traits.pvp.greatRank <= 50) parts.push(`GL #${traits.pvp.greatRank}`);
  if (traits.pvp.ultraRank !== null && traits.pvp.ultraRank <= 50) parts.push(`UL #${traits.pvp.ultraRank}`);
  if (traits.pvp.masterRank !== null && traits.pvp.masterRank <= 50) parts.push(`ML #${traits.pvp.masterRank}`);
  return parts.length > 0 ? parts.join(' • ') : null;
}

function formatMaxSummary(traits: PokemonTraitClassification, lang: Language): string | null {
  if (!traits.maxBattle || !traits.maxBattle.isHighMeta) return null;
  const parts: string[] = [];
  if (traits.maxBattle.attackerRank !== null && traits.maxBattle.attackerRank <= 10) {
    const typeLabel = traits.maxBattle.attackerType
      ? localizeTypeName(traits.maxBattle.attackerType, lang)
      : '';
    parts.push(`Max Atk #${traits.maxBattle.attackerRank}${typeLabel ? ` ${typeLabel}` : ''}`);
  }
  if (traits.maxBattle.tankRank !== null && traits.maxBattle.tankRank <= 10) {
    parts.push(`Max Tank #${traits.maxBattle.tankRank}`);
  }
  if (traits.maxBattle.maxMove) {
    parts.push(traits.maxBattle.maxMove);
  }
  return parts.length > 0 ? parts.join(' • ') : null;
}

function computeRecommendedMegas(types: PokemonType[]): string[] {
  const megasSet = new Set<string>();
  types.forEach((t) => {
    (RECOMMENDED_MEGA_BY_TYPE[t] || []).forEach((m) => megasSet.add(m));
  });
  return Array.from(megasSet).slice(0, 3);
}

function buildCountersForBoss(
  displayRawName: string,
  entry: PokedexCatalogEntry,
  lang: Language
): EventBossIntelligence['counters'] {
  const rankMatch = findVariantRankingRow(displayRawName, entry.dexId);
  const computedCounters = rankMatch ? getTopCountersForPokemon(rankMatch, pokemonRankings).slice(0, 6) : [];
  if (computedCounters.length > 0) {
    return computedCounters.map((c) => {
      const cEntry = POKEDEX_MAP[c.pokemon.pokedexId];
      const cArt = getPokemonArtworkWithFallback(c.pokemon.name, false);
      return {
        name: c.pokemon.name,
        localizedName: getPokemonName(c.pokemon.name, lang),
        slug: cEntry?.slug || String(c.pokemon.pokedexId),
        dexId: c.pokemon.pokedexId,
        imageUrl: cArt.imageUrl,
        fallbackUrl: cArt.fallbackUrl,
        fastMove: c.pokemon.bestFastMove.name,
        chargedMove: c.pokemon.bestChargedMove.name,
        dps: c.pokemon.dps,
      };
    });
  }

  const dbKey = Object.keys(raidCountersDb).find(
    (k) => k.toLowerCase().includes(entry.names.en.toLowerCase())
  );
  const dbCounters = dbKey ? raidCountersDb[dbKey] : undefined;
  return (dbCounters?.advancedCounters || [])
    .slice(0, 6)
    .map((raw) => {
      const m = raw.match(/^([^(]+)\(([^)]+)\)$/);
      const cName = m ? m[1].trim() : raw.trim();
      const lowerName = cName.toLowerCase();
      const strippedName = lowerName.replace(/^(shadow|mega|primal)\s+/i, '').trim();
      const resolvedRank =
        pokemonRankings.find((p) => p.name.toLowerCase() === lowerName) ||
        getPokemonByIdOrSlug(lowerName) ||
        getPokemonByIdOrSlug(strippedName);
      if (!resolvedRank) return null;
      const cEntry = POKEDEX_MAP[resolvedRank.pokedexId];
      const cArt = getPokemonArtworkWithFallback(resolvedRank.name, false);
      return {
        name: resolvedRank.name,
        localizedName: getPokemonName(resolvedRank.name, lang),
        slug: cEntry?.slug || String(resolvedRank.pokedexId),
        dexId: resolvedRank.pokedexId,
        imageUrl: cArt.imageUrl,
        fallbackUrl: cArt.fallbackUrl,
        fastMove: resolvedRank.bestFastMove.name,
        chargedMove: m ? m[2].trim() : resolvedRank.bestChargedMove.name,
        dps: resolvedRank.dps,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export function buildEventIntelligence(
  event: EventData,
  rawDetails: any,
  lang: Language
): EventIntelligenceBundle {
  const archetype = classifyEventArchetype(event, rawDetails);
  const extra = (event.extraData || {}) as any;
  const featuredPokemon = extractEventFeaturedPokemon(event, rawDetails, lang);

  // Extract structured Featured Attacks
  const rawAttacks: any[] = rawDetails?.featuredAttacks || extra?.featuredAttacks || [];
  const attackByKey = new Map<string, { moveName: string; isEliteMove: boolean }>();
  const featuredAttacks: EventFeaturedAttackItem[] = [];
  if (Array.isArray(rawAttacks)) {
    rawAttacks.forEach((fa: any) => {
      const pName = typeof fa === 'string' ? fa : extractText(fa?.pokemonName || fa?.pokemon || fa?.name, 'en');
      const moveName = typeof fa === 'object' ? extractText(fa?.moveName || fa?.attack || fa?.move, 'en') : '';
      if (!pName || !moveName) return;
      const key = stripPokemonCostumeModifiers(pName).toLowerCase();
      attackByKey.set(key, { moveName, isEliteMove: Boolean(fa?.isEliteMove) });
      const entry = findCatalogEntryForName(pName);
      const art = getPokemonArtworkWithFallback(pName, false);
      featuredAttacks.push({
        pokemonName: pName,
        localizedName: entry ? localizeDisplayPokemonName(pName, entry, lang) : getPokemonName(pName, lang),
        dexId: entry?.dexId ?? null,
        slug: entry?.slug ?? null,
        moveName,
        isEliteMove: Boolean(fa?.isEliteMove),
        imageUrl: art.imageUrl,
        fallbackUrl: art.fallbackUrl,
      });
    });
  }

  // Classify every extracted Pokémon using the 3-Tier Smart Trait Classifier
  featuredPokemon.forEach((fp) => {
    const attackInfo = attackByKey.get(fp.key);
    const exclusiveMove = fp.exclusiveMove || attackInfo?.moveName;
    if (exclusiveMove) fp.exclusiveMove = exclusiveMove;
    fp.traits = classifyPokemonTraits({
      name: fp.name,
      dexId: fp.dexId,
      bossTier: fp.role === 'boss' ? fp.tier : undefined,
      role: fp.role,
      isDebut: fp.role === 'debut',
      exclusiveMove,
      canBeShiny: fp.canBeShiny,
    });
  });

  const featuredEntries = featuredPokemon
    .map((fp) => POKEDEX_MAP[fp.dexId])
    .filter((e): e is PokedexCatalogEntry => Boolean(e))
    .filter((e, idx, arr) => arr.findIndex((x) => x.dexId === e.dexId) === idx)
    .slice(0, 12);

  const bossBreakdowns: EventBossIntelligence[] = [];
  const compactBosses: EventCompactBoss[] = [];
  const spawnBreakdowns: EventSpawnIntelligence[] = [];
  const shownBossKeys = new Set<string>();

  // Process all bosses: strictly gate 4★+ to bossBreakdowns, 1★/3★/1★-3★ Dynamax to compactBosses
  if (archetype !== 'announcement' && archetype !== 'gbl' && archetype !== 'spotlight') {
    featuredPokemon
      .filter((fp) => fp.role === 'boss')
      .forEach((fp) => {
        const entry = POKEDEX_MAP[fp.dexId];
        if (!entry || !fp.traits) return;
        const traits = fp.traits;
        const localizedTypes = entry.types.map((t) => localizeTypeName(t, lang));
        const tierStr = fp.tier || '';
        const tierLabel = formatBossTierLabel(tierStr, fp.name, lang);
        const isMaxBattle =
          traits.isGigantamax ||
          traits.isDynamax ||
          /max|gmax|gigantamax/i.test(tierStr) ||
          archetype === 'max';

        const cpLv20 = traits.cp?.lv20 || entry.maxCp.lv20;
        const cpLv25 = traits.cp?.lv25 || entry.maxCp.lv25;
        const cpLv50 = traits.cp?.lv50 || entry.maxCp.lv50;

        if (isHighTierBossTier(tierStr, fp.name) && bossBreakdowns.length < 8) {
          const weaknessObjs = getCounterTypes(entry.types);
          const weaknesses = weaknessObjs.map((w) => localizeTypeName(`${w.type} (${w.label})`, lang));
          const hasDoubleWeakness = weaknessObjs.some((w) => w.multiplier >= 2.0);
          const weatherBoosts = getWeatherBoostsForTypes(entry.types, lang);
          const counters = buildCountersForBoss(fp.name, entry, lang);

          let recTrainers: string;
          if (traits.isGigantamax) {
            recTrainers =
              lang === 'cs'
                ? '10–20+ trenérů (Gigantamax Max Battle)'
                : lang === 'ja'
                  ? '10〜20人以上（キョダイマックス）'
                  : lang === 'ru'
                    ? '10–20+ тренеров (Гигантамакс)'
                    : '10–20+ Trainers (Gigantamax Max Battle)';
          } else if (isMaxBattle) {
            recTrainers =
              lang === 'cs'
                ? '4 trenéři (Lv 40+ Max tým)'
                : lang === 'ja'
                  ? '4人（マックスバトル最大枠）'
                  : lang === 'ru'
                    ? '4 тренера (Макс-битва)'
                    : '4 Trainers (Max Battle party)';
          } else if (hasDoubleWeakness) {
            recTrainers =
              lang === 'cs'
                ? '2–3 trenéři (2.56× dvojitá slabost)'
                : lang === 'ja'
                  ? '2〜3人（二重弱点2.56倍）'
                  : lang === 'ru'
                    ? '2–3 тренера (двойная уязвимость 2.56×)'
                    : '2–3 Trainers (2.56× double weakness)';
          } else {
            recTrainers =
              lang === 'cs'
                ? '3–5 trenérů (Party Power + Mega)'
                : lang === 'ja'
                  ? '3〜5人（チームコラボ＋メガ推奨）'
                  : lang === 'ru'
                    ? '3–5 тренеров (Party Power + Мега)'
                    : '3–5 Trainers (Party Power + Mega)';
          }

          const resolvedMaxMeta = isMaxBattle
            ? inferMaxBattleMeta(event.name, {
                isGigantamax: traits.isGigantamax,
                bossName: fp.name,
                explicitTier: tierStr,
              })
            : null;
          shownBossKeys.add(fp.key);
          bossBreakdowns.push({
            dexId: entry.dexId,
            slug: entry.slug,
            name: fp.name,
            localizedName: fp.localizedName,
            imageUrl: fp.imageUrl,
            fallbackUrl: fp.fallbackUrl,
            tier: tierStr || '5',
            tierLabel,
            isMaxBattle,
            mpCost: resolvedMaxMeta?.mpCost,
            canBeShiny: fp.canBeShiny,
            types: entry.types,
            localizedTypes,
            weatherBoosts,
            weaknesses,
            stats: entry.stats,
            cpLv20,
            cpLv25,
            cpLv50,
            recommendedTrainers: recTrainers,
            traits,
            pveSummary: formatPveSummary(traits, lang),
            pvpSummary: formatPvpSummary(traits),
            maxSummary: formatMaxSummary(traits, lang),
            counters,
          });
        } else if (isLowTierBossTier(tierStr, fp.name) || fp.role === 'boss') {
          const mpCost = isMaxBattle
            ? inferMaxBattleMeta(event.name, {
                isGigantamax: traits.isGigantamax,
                bossName: fp.name,
                explicitTier: tierStr,
              }).mpCost
            : undefined;
          shownBossKeys.add(fp.key);
          compactBosses.push({
            dexId: entry.dexId,
            slug: entry.slug,
            name: fp.name,
            localizedName: fp.localizedName,
            imageUrl: fp.imageUrl,
            fallbackUrl: fp.fallbackUrl,
            tier: tierStr || (isMaxBattle ? 'max' : '1'),
            tierLabel,
            isMaxBattle,
            mpCost,
            canBeShiny: fp.canBeShiny,
            types: entry.types,
            localizedTypes,
            cpLv20,
            cpLv25,
            traits,
          });
        }
      });
  }

  // Sort bosses descending by canonical Raid/Max tier (Gigantamax/6★ -> 5★ -> Shadow 5★ -> 4★/Mega -> 3★ -> 1★)
  bossBreakdowns.sort((a, b) => {
    const rankA = a.traits.isGigantamax ? 85 : getRaidTierRank(a.tier, a.name);
    const rankB = b.traits.isGigantamax ? 85 : getRaidTierRank(b.tier, b.name);
    return rankB - rankA;
  });
  compactBosses.sort((a, b) => getRaidTierRank(b.tier, b.name) - getRaidTierRank(a.tier, a.name));

  // Gate Featured/Spawn Highlight Cards strictly to Tier A ('high-meta') and Tier B ('unique'),
  // omitting Tier C ('none') completely AND skipping bosses already rendered above!
  if (archetype === 'full-event' || archetype === 'raid' || archetype === 'max') {
    featuredPokemon.forEach((fp) => {
      if (shownBossKeys.has(fp.key)) return;
      const traits = fp.traits;
      if (!traits || traits.tier === 'none') return;
      const qualifiedTier: 'high-meta' | 'unique' = traits.tier;
      if (spawnBreakdowns.length >= 12) return;

      const entry = POKEDEX_MAP[fp.dexId];
      if (!entry) return;
      const localizedTypes = entry.types.map((t) => localizeTypeName(t, lang));

      spawnBreakdowns.push({
        dexId: entry.dexId,
        slug: entry.slug,
        name: fp.name,
        localizedName: fp.localizedName,
        imageUrl: fp.imageUrl,
        fallbackUrl: fp.fallbackUrl,
        types: entry.types,
        localizedTypes,
        canBeShiny: fp.canBeShiny,
        role: fp.role,
        tier: qualifiedTier,
        traits,
        badges: traits.badges,
        exclusiveMove: fp.exclusiveMove,
        cpLv15: traits.cp?.lv15 || entry.maxCp.lv15,
        cpLv20: traits.cp?.lv20 || entry.maxCp.lv20,
        cpLv50: traits.cp?.lv50 || entry.maxCp.lv50,
        pveSummary: formatPveSummary(traits, lang),
        pvpSummary: formatPvpSummary(traits),
        maxSummary: formatMaxSummary(traits, lang),
        recommendedMegas: computeRecommendedMegas(entry.types),
        hundoFilterString: `${entry.dexId}&4*`,
        pvpFilterString: `${entry.dexId}&0-1attack&3-4defense&3-4hp`,
      });
    });
  }

  // Spotlight Hour single-screen factual summary
  let spotlightSummary: EventSpotlightSummary | null = null;
  if (archetype === 'spotlight') {
    const spotlightMons = featuredPokemon.filter((fp) => fp.role === 'spotlight' || fp.role === 'spawn');
    const chosenMons = spotlightMons.length > 0 ? spotlightMons : featuredPokemon.slice(0, 4);
    const rawBonus =
      event.localizedBonuses?.[lang]?.[0] ||
      (extra?.spotlight?.bonus ? localizeEventBonus(extra.spotlight.bonus, lang) || extra.spotlight.bonus : '');
    const monItems = chosenMons
      .map((fp) => {
        const entry = POKEDEX_MAP[fp.dexId];
        if (!entry || !fp.traits) return null;
        return {
          dexId: entry.dexId,
          slug: entry.slug,
          name: fp.name,
          localizedName: fp.localizedName,
          imageUrl: fp.imageUrl,
          fallbackUrl: fp.fallbackUrl,
          canBeShiny: fp.canBeShiny,
          types: entry.types,
          localizedTypes: entry.types.map((t) => localizeTypeName(t, lang)),
          recommendedMegas: computeRecommendedMegas(entry.types),
          cpLv20: fp.traits.cp?.lv20 || entry.maxCp.lv20,
          cpLv50: fp.traits.cp?.lv50 || entry.maxCp.lv50,
          traits: fp.traits,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const dexCsv = Array.from(new Set(monItems.map((m) => m.dexId))).join(',');
    spotlightSummary = {
      bonusLabel: rawBonus,
      pokemon: monItems,
      // PoGo search syntax: comma binds inside each '&' clause -> "(dex1 OR dex2) AND (4* OR shiny)"
      searchString: dexCsv ? `${dexCsv}&4*,shiny` : '',
    };
  }

  // GBL League info & breakdowns (ONLY for gbl archetype)
  let gblInfo: EventGblInfo | null = null;
  const gblBreakdowns: EventGblLeagueBreakdown[] = [];
  if (archetype === 'gbl') {
    const nameLower = (event.name || '').toLowerCase();
    const rawLeagues: string[] = Array.isArray(extra?.gbl?.leagues) ? extra.gbl.leagues : [];
    gblInfo = {
      leagues: rawLeagues,
      stardustBonus4x: Boolean(extra?.gbl?.stardustBonus4x),
      dateLabel: typeof extra?.gbl?.dateLabel === 'string' ? extra.gbl.dateLabel : undefined,
    };

    const leagueSourceText = `${nameLower} ${rawLeagues.join(' ').toLowerCase()}`;
    const activeLeagues: { key: 'great' | 'ultra' | 'master' | 'little'; title: Record<Language, string>; cpLabel: string }[] = [];
    if (leagueSourceText.includes('great') || leagueSourceText.includes('cup')) {
      activeLeagues.push({
        key: 'great',
        title: {
          cs: 'Great League & Poháry (do 1 500 CP)',
          en: 'Great League & Cups (1,500 CP Cap)',
          ja: 'スーパーリーグ＆カップ（CP 1,500以下）',
          ru: 'Великая Лига и Кубки (до 1 500 CP)',
        },
        cpLabel: 'Max 1,500 CP',
      });
    }
    if (leagueSourceText.includes('ultra')) {
      activeLeagues.push({
        key: 'ultra',
        title: {
          cs: 'Ultra League (do 2 500 CP)',
          en: 'Ultra League (2,500 CP Cap)',
          ja: 'ハイパーリーグ（CP 2,500以下）',
          ru: 'Ультра Лига (до 2 500 CP)',
        },
        cpLabel: 'Max 2,500 CP',
      });
    }
    if (leagueSourceText.includes('master')) {
      activeLeagues.push({
        key: 'master',
        title: {
          cs: 'Master League (Lv 50 Meta)',
          en: 'Master League (No CP Cap)',
          ja: 'マスターリーグ（CP無制限）',
          ru: 'Мастер Лига (Без лимита CP)',
        },
        cpLabel: 'No CP Cap',
      });
    }
    if (leagueSourceText.includes('little')) {
      activeLeagues.push({
        key: 'little',
        title: {
          cs: 'Little Cup (do 500 CP)',
          en: 'Little Cup (500 CP Cap)',
          ja: 'リトルカップ（CP 500以下）',
          ru: 'Малый Кубок (до 500 CP)',
        },
        cpLabel: 'Max 500 CP',
      });
    }
    if (activeLeagues.length === 0) {
      activeLeagues.push({
        key: 'great',
        title: {
          cs: 'GO Battle League Meta',
          en: 'GO Battle League Meta',
          ja: 'GOバトルリーグ環境トップ',
          ru: 'Мета GO Battle League',
        },
        cpLabel: '1,500 CP',
      });
    }

    activeLeagues.forEach((lg) => {
      const candidates: EventGblLeagueBreakdown['topPicks'] = [];
      for (const [, mData] of Object.entries(META_INDEX)) {
        const lgInfo = mData?.pvp?.[lg.key];
        const entry = POKEDEX_MAP[mData.dexId];
        if (lgInfo && lgInfo.rank && lgInfo.rank <= 25 && entry && entry.isReleasedInGo) {
          const pArt = getPokemonArtworkWithFallback(entry.names.en, false);
          candidates.push({
            rank: lgInfo.rank,
            dexId: entry.dexId,
            slug: entry.slug,
            name: entry.names.en,
            localizedName: lang === 'ja' ? entry.names.ja : getPokemonName(entry.names.en, lang),
            imageUrl: pArt.imageUrl,
            fallbackUrl: pArt.fallbackUrl,
            types: entry.types,
            score: lgInfo.score,
            moveset: Array.isArray(lgInfo.moveset)
              ? lgInfo.moveset.map((mv: string) => mv.replace(/_/g, ' ')).join(' + ')
              : '',
          });
        }
      }
      candidates.sort((a, b) => a.rank - b.rank);
      gblBreakdowns.push({
        leagueKey: lg.key,
        leagueTitle: lg.title[lang] || lg.title.en,
        cpLimitLabel: lg.cpLabel,
        topPicks: candidates.slice(0, 6),
      });
    });
  }

  // Concise factual lead summary (1-2 sentences) — NO editorialSections[1] tactical checklist!
  const displayEventName = event.localizedName?.[lang]?.trim() || event.name;
  const localizedHeading = getLocalizedEventHeading(event, lang);
  const startFormatted = event.start ? event.start.replace('T', ' ').slice(0, 16) : '';
  const endFormatted = event.end ? event.end.replace('T', ' ').slice(0, 16) : '';
  const featuredNamesList = Array.from(new Set(featuredPokemon.map((f) => f.localizedName))).slice(0, 5);
  const localizedBonusList: string[] =
    Array.isArray(event.localizedBonuses?.[lang]) && event.localizedBonuses![lang].length > 0
      ? event.localizedBonuses![lang]
      : [];

  const leadSummary = buildConciseLeadSummary(
    event,
    archetype,
    displayEventName,
    localizedHeading,
    startFormatted,
    endFormatted,
    featuredNamesList,
    localizedBonusList,
    lang
  );

  // Single concise editorial section (ZERO boilerplate tactical checklist!)
  const editorialSections: { heading: string; paragraphs: string[] }[] = [
    {
      heading: displayEventName,
      paragraphs: [leadSummary],
    },
  ];

  // Concise factual FAQs for JSON-LD structured data ONLY (not rendered as a visible wall)
  const faqs: { question: string; answer: string }[] = [];
  if (lang === 'cs') {
    faqs.push({
      question: `Kdy probíhá ${displayEventName} v Pokémon GO?`,
      answer: endFormatted
        ? `${displayEventName} probíhá od ${startFormatted} do ${endFormatted} místního času.`
        : `${displayEventName} začíná ${startFormatted} místního času.`,
    });
    if (featuredNamesList.length > 0) {
      faqs.push({
        question: `Kteří Pokémoni se objevují během ${displayEventName}?`,
        answer: `Hlavní Pokémoni události: ${featuredNamesList.join(', ')}.`,
      });
    }
  } else if (lang === 'ja') {
    faqs.push({
      question: `「${displayEventName}」の開催期間はいつですか？`,
      answer: endFormatted
        ? `開始：${startFormatted}、終了：${endFormatted}（現地時間）。`
        : `開始：${startFormatted}（現地時間）。`,
    });
    if (featuredNamesList.length > 0) {
      faqs.push({
        question: `「${displayEventName}」の注目ポケモンは？`,
        answer: `主な登場ポケモン：${featuredNamesList.join('・')}。`,
      });
    }
  } else if (lang === 'ru') {
    faqs.push({
      question: `Когда проходит «${displayEventName}» в Pokémon GO?`,
      answer: endFormatted
        ? `Событие проходит с ${startFormatted} по ${endFormatted} по местному времени.`
        : `Событие начинается ${startFormatted} по местному времени.`,
    });
    if (featuredNamesList.length > 0) {
      faqs.push({
        question: `Какие покемоны участвуют в «${displayEventName}»?`,
        answer: `Ключевые покемоны события: ${featuredNamesList.join(', ')}.`,
      });
    }
  } else {
    faqs.push({
      question: `When does ${displayEventName} take place in Pokémon GO?`,
      answer: endFormatted
        ? `${displayEventName} runs from ${startFormatted} to ${endFormatted} local time.`
        : `${displayEventName} starts on ${startFormatted} local time.`,
    });
    if (featuredNamesList.length > 0) {
      faqs.push({
        question: `Which Pokémon are featured during ${displayEventName}?`,
        answer: `Featured Pokémon include ${featuredNamesList.join(', ')}.`,
      });
    }
  }

  // Event-wide 1-click Pokémon GO search string for the action bar
  const uniqueSearchDexIds = Array.from(
    new Set(
      (archetype === 'spotlight' && spotlightSummary
        ? spotlightSummary.pokemon.map((p) => p.dexId)
        : featuredPokemon.slice(0, 12).map((p) => p.dexId))
    )
  );
  const searchString =
    archetype === 'spotlight' && spotlightSummary?.searchString
      ? spotlightSummary.searchString
      : uniqueSearchDexIds.length > 0 && archetype !== 'gbl' && archetype !== 'announcement'
        ? `${uniqueSearchDexIds.join(',')}&4*,shiny`
        : '';

  return {
    archetype,
    leadSummary,
    searchString,
    featuredEntries,
    featuredPokemon,
    bossBreakdowns,
    compactBosses,
    spawnBreakdowns,
    spotlightSummary,
    featuredAttacks,
    gblInfo,
    gblBreakdowns,
    editorialSections,
    faqs,
  };
}
