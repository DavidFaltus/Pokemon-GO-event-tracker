import React, { useEffect, useState } from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import {
  Download,
  Sparkles,
  Clock,
  Calendar,
  Check,
  ShieldCheck,
  Gift,
  Leaf,
  Search,
  Star,
  Egg,
  Swords,
  Layers,
  Zap,
  FolderArchive,
  Target,
} from 'lucide-react';
import type { EventData } from './EventCard';
import { getLocalizedText } from './EventCard';
import type { Language } from '../data/translations';
import type {
  EventDaySchedule,
  EventScope,
  EventValueMeter,
  PriorityTarget,
  SpecialEventResearchRewardItem,
} from '../types';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import { findRaidCounters } from '../data/raidCounters';
import { getBossDifficultyInfo } from './RaidDifficultyBox';
import { getTypeBackgroundStyle } from '../utils/typeBackgroundHelper';
import { resolveEventThematicBackground } from '../utils/thematicBackgroundResolver';
import { TypeIcon } from './icons/TypeIcons';
import { PokemonSummaryTile } from './PokemonSummaryTile';
import { PokemonCostumeArtwork } from './PokemonCostumeArtwork';
import { BonusIconPill } from './BonusIconPill';
import {
  ACQUISITION_LABELS,
  POSTER_SECTION_LABELS,
  VALUE_METER_LABELS,
  getScopeBadgeLabel,
} from '../utils/infographicLabels';
import './EventInfographic.css';

interface EventInfographicProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  /** Merged special-event details (bonuses, spawns, eggs, research, debuts, raids, goPass, daySchedules, highlights) */
  specialDetails?: any;
  isAdmin?: boolean;
  /** Optional 1-based dayIndex to pre-select when opened from a calendar day cell */
  initialDayIndex?: number | null;
}

// ── Per event-type theming ─────────────────────────────────────────────────────
interface EventTheme {
  accent: string;
  accentLight: string;
  accentGlow: string;
  badge: string;
  icon: React.ReactNode;
  badgeLabel: (lang: Language) => string;
}

function getEventTheme(eventType: string, eventName: string): EventTheme {
  const type = (eventType || '').toLowerCase();
  const name = (eventName || '').toLowerCase();

  if (type === 'community-day' || name.includes('community day')) {
    return {
      accent: '#5FD6A0',
      accentLight: 'rgba(95,214,160,0.18)',
      accentGlow: 'rgba(95,214,160,0.32)',
      badge: 'rgba(95,214,160,0.20)',
      icon: <Sparkles size={13} />,
      badgeLabel: (lang) =>
        lang === 'ja' ? 'コミュニティ・デイ' : lang === 'ru' ? 'ДЕНЬ СООБЩЕСТВА' : 'COMMUNITY DAY',
    };
  }
  if (name.includes('catch mastery') || type === 'catch-mastery') {
    return {
      accent: '#4FC3F7',
      accentLight: 'rgba(79,195,247,0.18)',
      accentGlow: 'rgba(79,195,247,0.30)',
      badge: 'rgba(79,195,247,0.18)',
      icon: <Sparkles size={13} />,
      badgeLabel: (lang) =>
        lang === 'cs'
          ? 'MISTROVSTVÍ CHYTÁNÍ'
          : lang === 'ja'
            ? 'キャッチマスター'
            : lang === 'ru'
              ? 'МАСТЕРСТВО ПОИМКИ'
              : 'CATCH MASTERY',
    };
  }
  if (name.includes('harvest') || type === 'harvest-festival') {
    return {
      accent: '#34d399',
      accentLight: 'rgba(52,211,153,0.18)',
      accentGlow: 'rgba(52,211,153,0.30)',
      badge: 'rgba(52,211,153,0.18)',
      icon: <Leaf size={13} />,
      badgeLabel: (lang) =>
        lang === 'cs'
          ? 'DOŽÍNKOVÝ FESTIVAL'
          : lang === 'ja'
            ? 'ハーベストフェスティバル'
            : lang === 'ru'
              ? 'ФЕСТИВАЛЬ УРОЖАЯ'
              : 'HARVEST FESTIVAL',
    };
  }
  if (type === 'hatch-day' || name.includes('hatch')) {
    return {
      accent: '#fb923c',
      accentLight: 'rgba(251,146,60,0.18)',
      accentGlow: 'rgba(251,146,60,0.28)',
      badge: 'rgba(251,146,60,0.18)',
      icon: <Egg size={13} />,
      badgeLabel: (lang) =>
        lang === 'cs'
          ? 'DEN LÍHNUTÍ'
          : lang === 'ja'
            ? 'ふかの日'
            : lang === 'ru'
              ? 'ДЕНЬ ВЫЛУПЛЕНИЯ'
              : 'HATCH DAY',
    };
  }
  if (type === 'limited-research' || type === 'research-day' || name.includes('research day') || name.includes('limited research')) {
    return {
      accent: '#34d399',
      accentLight: 'rgba(52,211,153,0.15)',
      accentGlow: 'rgba(52,211,153,0.25)',
      badge: 'rgba(52,211,153,0.15)',
      icon: <Search size={13} />,
      badgeLabel: (lang) =>
        lang === 'cs'
          ? 'DEN VÝZKUMU'
          : lang === 'ja'
            ? 'リサーチデイ'
            : lang === 'ru'
              ? 'ДЕНЬ ИССЛЕДОВАНИЙ'
              : 'RESEARCH DAY',
    };
  }
  if (type === 'showcase' || name.includes('showcase')) {
    return {
      accent: '#a78bfa',
      accentLight: 'rgba(167,139,250,0.15)',
      accentGlow: 'rgba(167,139,250,0.25)',
      badge: 'rgba(167,139,250,0.15)',
      icon: <Star size={13} />,
      badgeLabel: (lang) =>
        lang === 'ja'
          ? 'ポケストップおひろめ'
          : lang === 'ru'
            ? 'ВИТРИНА ПОКЕСТОПА'
            : 'POKÉSTOP SHOWCASE',
    };
  }
  if (type === 'raid-day' || name.includes('raid day') || name.includes('mega raid')) {
    return {
      accent: '#f87171',
      accentLight: 'rgba(248,113,113,0.15)',
      accentGlow: 'rgba(248,113,113,0.25)',
      badge: 'rgba(248,113,113,0.15)',
      icon: <Swords size={13} />,
      badgeLabel: (lang) =>
        lang === 'ja' ? 'レイド・デイ' : lang === 'ru' ? 'ДЕНЬ РЕЙДОВ' : 'RAID DAY',
    };
  }
  if (type === 'pokemon-go-tour' || name.includes('go tour')) {
    return {
      accent: '#facc15',
      accentLight: 'rgba(250,204,21,0.16)',
      accentGlow: 'rgba(250,204,21,0.28)',
      badge: 'rgba(250,204,21,0.16)',
      icon: <Sparkles size={13} />,
      badgeLabel: (lang) =>
        lang === 'ja' ? 'ポケモンGO ツアー' : 'POKÉMON GO TOUR',
    };
  }
  if (type === 'go-fest' || name.includes('go fest')) {
    return {
      accent: '#FFCB05',
      accentLight: 'rgba(255,203,5,0.18)',
      accentGlow: 'rgba(255,203,5,0.32)',
      badge: 'rgba(255,203,5,0.18)',
      icon: <Sparkles size={13} />,
      badgeLabel: (lang) =>
        lang === 'ja' ? 'ポケモンGO フェスト' : 'POKÉMON GO FEST',
    };
  }
  return {
    accent: '#38bdf8',
    accentLight: 'rgba(56,189,248,0.15)',
    accentGlow: 'rgba(56,189,248,0.25)',
    badge: 'rgba(56,189,248,0.15)',
    icon: <Sparkles size={13} />,
    badgeLabel: (lang) =>
      lang === 'cs'
        ? 'POKÉMON GO UDÁLOST'
        : lang === 'ja'
          ? 'ポケモンGO イベント'
          : lang === 'ru'
            ? 'СОБЫТИЕ POKÉMON GO'
            : 'POKÉMON GO EVENT',
  };
}

export type InfographicPart = 'all' | 'overview' | 'spawns' | 'raids' | 'research';
export type PosterDensity = 'sparse' | 'balanced' | 'dense';

interface AdaptiveTileGridConfig {
  colsClass: string;
  tileVariant: 'hero' | 'medium' | 'compact';
  limit: number;
}

function getAdaptiveTileGrid(
  count: number,
  maxCap: number,
  allowHero = true
): AdaptiveTileGridConfig {
  const safeCount = Math.max(0, count);
  if (safeCount <= 1) {
    return { colsClass: 'cols-1', tileVariant: allowHero ? 'hero' : 'medium', limit: 1 };
  }
  if (safeCount === 2) {
    return { colsClass: 'cols-2', tileVariant: allowHero ? 'hero' : 'medium', limit: 2 };
  }
  if (safeCount === 3) {
    return { colsClass: 'cols-3', tileVariant: 'medium', limit: 3 };
  }
  if (safeCount === 4) {
    return { colsClass: 'cols-2', tileVariant: 'medium', limit: 4 };
  }
  if (safeCount <= 6) {
    return { colsClass: 'cols-3', tileVariant: 'medium', limit: Math.min(6, maxCap) };
  }
  if (safeCount <= 9) {
    return { colsClass: 'cols-3', tileVariant: 'compact', limit: Math.min(9, maxCap) };
  }
  if (safeCount <= 12) {
    return { colsClass: 'cols-4', tileVariant: 'compact', limit: Math.min(12, maxCap) };
  }
  return { colsClass: 'cols-4', tileVariant: 'compact', limit: Math.min(16, maxCap) };
}

const EI_LABELS: Record<
  Language,
  {
    wildSpawnsDefault: string;
    tabAll: string;
    tabOverview: string;
    tabSpawns: string;
    tabRaids: string;
    tabResearch: string;
    boostedShinyRate: string;
    timedResearchStages: string;
    encountersLabel: string;
    mossyLureTitle: string;
    goPassTitle: string;
    activeBonuses: string;
    paidTicketBonuses: string;
    habitatSpawns: string;
    pokemonCountUnit: (count: number) => string;
    featuredSpawns: string;
    pokemonDebuts: string;
    megaRaidsAndBosses: string;
    weakLabel: string;
    legendaryOtherRaids: string;
    featuredEvolutionAttacks: string;
    eggHatchPools: string;
    fieldResearchTasks: string;
    footerTip: string;
    downloadAllParts: string;
    saved: string;
    generating: string;
    downloadPart: (part: string) => string;
    downloadInfographic: string;
    scopeSummary: string;
    daySpawnsHeading: string;
    dayMovesHeading: string;
    dayBonusesHeading: string;
    partShortLabels: Record<Exclude<InfographicPart, 'all'>, string>;
    dayFallback: (n: number) => string;
    scopeSwitcherAria: string;
    valueMeterAria: string;
    throwNice: string;
    throwGreat: string;
    throwExcellent: string;
    throwNiceSub: string;
    throwGreatSub: string;
    throwExcellentSub: string;
    sizeSmall: string;
    sizeAverage: string;
    sizeLarge: string;
    sizeSuper: string;
    sizeShowcase: string;
    detailsComingSoonTitle: string;
    detailsComingSoonBody: string;
    goPassRankPrefix: string;
  }
> = {
  cs: {
    wildSpawnsDefault: 'Divoká příroda',
    tabAll: 'Kompaktní přehled',
    tabOverview: '1. Přehled & Bonusy',
    tabSpawns: '2. Spawny & Habitaty',
    tabRaids: '3. Mega Raidy & Bossové',
    tabResearch: '4. Výzkum, Vejce & Útoky',
    boostedShinyRate: 'Zvýšená šance na Shiny!',
    timedResearchStages: '10 sad Timed Research úkolů',
    encountersLabel: 'odměn',
    mossyLureTitle: 'Mossy Lure & Sklizeň jablek',
    goPassTitle: 'GO Pass: Cesta odměn & Milníky',
    activeBonuses: 'Klíčové Bonusy',
    paidTicketBonuses: 'Bonusy placeného lístku',
    habitatSpawns: 'Výskyt Pokémonů v Habitátech',
    pokemonCountUnit: (n) => `${n} Pokémonů`,
    featuredSpawns: 'Divocí Pokémoni',
    pokemonDebuts: 'Debuty Pokémonů',
    megaRaidsAndBosses: 'Mega Raidy a Raidové Bitvy',
    weakLabel: 'Slabiny:',
    legendaryOtherRaids: 'Legendární & Ostatní Raidy',
    featuredEvolutionAttacks: 'Exkluzivní Speciální Útoky',
    eggHatchPools: 'Líhnutí Vajíček',
    fieldResearchTasks: 'Field Research Úkoly',
    footerTip: 'Podrobnosti na pogoevents.app',
    downloadAllParts: 'Stáhnout všechny části',
    saved: 'Uloženo!',
    generating: 'Generuji...',
    downloadPart: (part) => `Stáhnout tuto část (${part})`,
    downloadInfographic: 'Stáhnout Infografiku',
    scopeSummary: 'Celý souhrn',
    daySpawnsHeading: 'Hlavní Pokémoni tohoto dne',
    dayMovesHeading: 'Exkluzivní útoky dne',
    dayBonusesHeading: 'Aktivní bonusy',
    partShortLabels: {
      overview: 'Přehled',
      spawns: 'Spawny',
      raids: 'Raidy',
      research: 'Výzkum',
    },
    dayFallback: (n) => `Den ${n}`,
    scopeSwitcherAria: 'Rozsah rozvrhu události',
    valueMeterAria: 'Hodnocení události',
    throwNice: 'Nice',
    throwGreat: 'Great',
    throwExcellent: 'Excellent',
    throwNiceSub: '+1 Candy',
    throwGreatSub: '+2 Candy • XL',
    throwExcellentSub: '+3 Candy • 100% XL',
    sizeSmall: 'Malá',
    sizeAverage: 'Střední',
    sizeLarge: 'Velká',
    sizeSuper: 'Super 🏆',
    sizeShowcase: 'Showcase',
    detailsComingSoonTitle: 'Podrobnosti události se připravují',
    detailsComingSoonBody: 'Aktuální spawny, bonusy a raidy průběžně doplňujeme na pogoevents.app.',
    goPassRankPrefix: 'Rank',
  },
  en: {
    wildSpawnsDefault: 'Wild Spawns',
    tabAll: 'All-in-One',
    tabOverview: '1. Overview & Bonuses',
    tabSpawns: '2. Spawns & Habitats',
    tabRaids: '3. Mega Raids & Bosses',
    tabResearch: '4. Research & Moves',
    boostedShinyRate: 'Boosted Shiny Rate!',
    timedResearchStages: '10 Timed Research Stages',
    encountersLabel: 'encounters',
    mossyLureTitle: 'Mossy Lure & Apple Drops',
    goPassTitle: 'GO Pass: Progression & Perks',
    activeBonuses: 'Key Bonuses',
    paidTicketBonuses: 'Paid Ticket Bonuses',
    habitatSpawns: 'Habitat Biome Spawns',
    pokemonCountUnit: (n) => `${n} Pokémon`,
    featuredSpawns: 'Featured Spawns',
    pokemonDebuts: 'Pokémon Debuts',
    megaRaidsAndBosses: 'Mega Raids & Raid Bosses',
    weakLabel: 'Weak:',
    legendaryOtherRaids: 'Legendary & Other Raids',
    featuredEvolutionAttacks: 'Featured Special Attacks',
    eggHatchPools: 'Egg Hatch Pools',
    fieldResearchTasks: 'Field Research Tasks',
    footerTip: 'Full details at pogoevents.app',
    downloadAllParts: 'Download All Parts',
    saved: 'Saved!',
    generating: 'Generating...',
    downloadPart: (part) => `Download Part (${part})`,
    downloadInfographic: 'Download Infographic',
    scopeSummary: 'Full Summary',
    daySpawnsHeading: 'Featured Pokémon Today',
    dayMovesHeading: 'Featured Moves',
    dayBonusesHeading: 'Active Bonuses',
    partShortLabels: {
      overview: 'Overview',
      spawns: 'Spawns',
      raids: 'Raids',
      research: 'Research',
    },
    dayFallback: (n) => `Day ${n}`,
    scopeSwitcherAria: 'Event Schedule Scope',
    valueMeterAria: 'Event Value Meter',
    throwNice: 'Nice',
    throwGreat: 'Great',
    throwExcellent: 'Excellent',
    throwNiceSub: '+1 Candy',
    throwGreatSub: '+2 Candy • XL',
    throwExcellentSub: '+3 Candy • 100% XL',
    sizeSmall: 'Small',
    sizeAverage: 'Average',
    sizeLarge: 'Large',
    sizeSuper: 'Super 🏆',
    sizeShowcase: 'Showcase',
    detailsComingSoonTitle: 'Event Details Coming Soon',
    detailsComingSoonBody: 'Spawns, bonuses, and raid rotations update automatically at pogoevents.app.',
    goPassRankPrefix: 'Rank',
  },
  ja: {
    wildSpawnsDefault: '野生出現',
    tabAll: 'すべて表示',
    tabOverview: '1. 概要・ボーナス',
    tabSpawns: '2. 出現・生息地',
    tabRaids: '3. メガ＆レイド',
    tabResearch: '4. リサーチ・タマゴ・技',
    boostedShinyRate: '色違い出現率アップ！',
    timedResearchStages: 'タイムチャレンジ全10段階',
    encountersLabel: 'リワード遭遇',
    mossyLureTitle: 'ハーブルアー＆りんごドロップ',
    goPassTitle: 'GOパス：進行＆マイルストーン',
    activeBonuses: '主なボーナス',
    paidTicketBonuses: '有料チケットボーナス',
    habitatSpawns: '生息地別出現ポケモン',
    pokemonCountUnit: (n) => `${n}匹`,
    featuredSpawns: '野生出現ポケモン',
    pokemonDebuts: '初登場ポケモン',
    megaRaidsAndBosses: 'メガレイド＆レイドボス',
    weakLabel: '弱点:',
    legendaryOtherRaids: '伝説・その他のレイド',
    featuredEvolutionAttacks: '特別なわざ',
    eggHatchPools: 'タマゴ孵化ラインナップ',
    fieldResearchTasks: 'フィールドリサーチ',
    footerTip: '詳細は pogoevents.app へ',
    downloadAllParts: '全スライドを保存',
    saved: '保存しました！',
    generating: '生成中...',
    downloadPart: (part) => `このスライドを保存 (${part})`,
    downloadInfographic: 'インフォグラフィック保存',
    scopeSummary: '全体まとめ',
    daySpawnsHeading: '本日の対象ポケモン',
    dayMovesHeading: '特別なわざ',
    dayBonusesHeading: '開催ボーナス',
    partShortLabels: {
      overview: '概要',
      spawns: '出現',
      raids: 'レイド',
      research: 'リサーチ',
    },
    dayFallback: (n) => `${n}日目`,
    scopeSwitcherAria: 'イベント日程切替',
    valueMeterAria: 'イベント評価メーター',
    throwNice: 'ナイス',
    throwGreat: 'グレート',
    throwExcellent: 'エクセレント',
    throwNiceSub: 'アメ+1',
    throwGreatSub: 'アメ+2 • XL',
    throwExcellentSub: 'アメ+3 • 確定XL',
    sizeSmall: 'ちいさい',
    sizeAverage: 'ふつう',
    sizeLarge: 'おおきい',
    sizeSuper: 'とくだい 🏆',
    sizeShowcase: 'おひろめ',
    detailsComingSoonTitle: 'イベント詳細は順次公開予定',
    detailsComingSoonBody: '出現ポケモン・ボーナス・レイド情報は pogoevents.app で随時更新されます。',
    goPassRankPrefix: 'ランク',
  },
  ru: {
    wildSpawnsDefault: 'Дикие спавны',
    tabAll: 'Всё сразу',
    tabOverview: '1. Обзор и бонусы',
    tabSpawns: '2. Спавны и биомы',
    tabRaids: '3. Мега и Рейды',
    tabResearch: '4. Задания, яйца и атаки',
    boostedShinyRate: 'Повышенный шанс Shiny!',
    timedResearchStages: '10 этапов Timed Research',
    encountersLabel: 'встреч',
    mossyLureTitle: 'Mossy Lure и сбор яблок',
    goPassTitle: 'GO Pass: награды и вехи',
    activeBonuses: 'Ключевые бонусы',
    paidTicketBonuses: 'Бонусы платного билета',
    habitatSpawns: 'Спавны по биомам',
    pokemonCountUnit: (n) => `${n} покемонов`,
    featuredSpawns: 'Дикие покемоны',
    pokemonDebuts: 'Дебюты покемонов',
    megaRaidsAndBosses: 'Мега-рейды и рейд-боссы',
    weakLabel: 'Уязвимость:',
    legendaryOtherRaids: 'Легендарные и другие рейды',
    featuredEvolutionAttacks: 'Особые атаки',
    eggHatchPools: 'Яйца события',
    fieldResearchTasks: 'Полевые исследования',
    footerTip: 'Подробности на pogoevents.app',
    downloadAllParts: 'Скачать все части',
    saved: 'Сохранено!',
    generating: 'Генерация...',
    downloadPart: (part) => `Скачать часть (${part})`,
    downloadInfographic: 'Скачать инфографику',
    scopeSummary: 'Полная сводка',
    daySpawnsHeading: 'Покемоны этого дня',
    dayMovesHeading: 'Особые атаки дня',
    dayBonusesHeading: 'Активные бонусы',
    partShortLabels: {
      overview: 'Обзор',
      spawns: 'Спавны',
      raids: 'Рейды',
      research: 'Задания',
    },
    dayFallback: (n) => `День ${n}`,
    scopeSwitcherAria: 'Выбор дня события',
    valueMeterAria: 'Оценка события',
    throwNice: 'Nice',
    throwGreat: 'Great',
    throwExcellent: 'Excellent',
    throwNiceSub: '+1 конфета',
    throwGreatSub: '+2 конфеты • XL',
    throwExcellentSub: '+3 конфеты • 100% XL',
    sizeSmall: 'Малый',
    sizeAverage: 'Средний',
    sizeLarge: 'Большой',
    sizeSuper: 'Супер 🏆',
    sizeShowcase: 'Витрина',
    detailsComingSoonTitle: 'Подробности события скоро появятся',
    detailsComingSoonBody: 'Спавны, бонусы и рейды обновляются на pogoevents.app.',
    goPassRankPrefix: 'Ранг',
  },
};

function waitForPosterRender(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 140)));
    } else {
      setTimeout(resolve, 140);
    }
  });
}

function getPokeName(s: any): string {
  if (!s) return '';
  if (typeof s === 'string') return s;
  if (typeof s.name === 'object') return s.name.en || s.name.cs || '';
  return s.name || '';
}

const COSTUME_SUFFIX_RE =
  /^(.+?)\s+(?:wearing\s+(?:an?\s+|the\s+)?|in\s+(?:an?\s+|the\s+)?(?:costume|outfit|attire|hat|kimono|festival|holiday|new\s+year|party|spring|summer|winter|halloween|detective)|with\s+(?:an?\s+|the\s+)?(?:party\s+hat|ribbon|bow|hat|cap|crown|scarf|glasses|sunglasses|flower|costume|outfit|attire|neckerchief|tiara|visor|beanie|balloon|satchel|cloak|cape|collar|bell|top\s+hat|witch\s+hat|santa\s+hat|cake\s+hat|detective\s+hat|cowboy\s+hat|sun\s+hat|straw\s+hat|explorer\s+hat|beret))(.*)$/i;

function normalizeCostumeTarget(rawName: string, rawMeta?: any): { displayName: string; meta?: any } {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return { displayName: '', meta: rawMeta };

  // Strip "wearing ..." or known costume suffixes while preserving costumeLabel & formBadge on meta
  const wearingMatch = /^(.+?)\s+wearing\s+(?:an?\s+|the\s+)?(.+)$/i.exec(trimmed);
  if (wearingMatch) {
    const baseName = wearingMatch[1].trim();
    const costumeDesc = wearingMatch[2].trim();
    return {
      displayName: baseName,
      meta: {
        ...(rawMeta || {}),
        formBadge: rawMeta?.formBadge || 'costume',
        costumeLabel: rawMeta?.costumeLabel || costumeDesc,
      },
    };
  }

  const suffixMatch = COSTUME_SUFFIX_RE.exec(trimmed);
  if (suffixMatch) {
    const baseName = suffixMatch[1].trim();
    const costumeDesc = trimmed.slice(baseName.length).replace(/^\s+(?:in|with)\s+(?:an?\s+|the\s+)?/i, '').trim();
    return {
      displayName: baseName,
      meta: {
        ...(rawMeta || {}),
        formBadge: rawMeta?.formBadge || 'costume',
        costumeLabel: rawMeta?.costumeLabel || costumeDesc,
      },
    };
  }

  return { displayName: trimmed, meta: rawMeta };
}

function scoreSpawnForSort(s: any): number {
  let score = 0;
  if (s?.meta?.isShinyDebut || s?.meta?.isDebut) score += 50;
  if (s?.meta?.pve?.tier === 'S') score += 35;
  else if (s?.meta?.pve?.tier === 'A') score += 25;
  if (s?.meta?.pvp && s.meta.pvp.rank <= 30) score += 30;
  if (s?.isHighPriority) score += 20;
  if (s?.isShinyAvailable || s?.canBeShiny) score += 5;
  return score;
}

function renderScoreDots(score: 0 | 1 | 2 | 3): string {
  return '●'.repeat(score) + '○'.repeat(3 - score);
}

// ── Main Component ─────────────────────────────────────────────────────────────
export const EventInfographic: React.FC<EventInfographicProps> = ({
  event,
  lang,
  specialDetails,
  isAdmin = false,
  initialDayIndex = null,
}) => {
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const [isBulkExporting, setIsBulkExporting] = useState(false);
  const t = EI_LABELS[lang] || EI_LABELS.en;
  const sectionLabels = POSTER_SECTION_LABELS[lang] || POSTER_SECTION_LABELS.en;

  const editor = useInfographicEditor(event.eventID, 'event');
  const theme = getEventTheme(event.eventType, event.name);
  const { dateStr, timeStr, isMultiDay } = formatEventDateRange(event.start, event.end, lang);

  // Pull data from scraper extraData, top-level event fields, and local/dynamic specialDetails
  const extraData = (event.extraData || {}) as any;
  const daySchedules: EventDaySchedule[] =
    (Array.isArray(specialDetails?.daySchedules) && specialDetails.daySchedules.length >= 2
      ? specialDetails.daySchedules
      : Array.isArray(extraData?.daySchedules) && extraData.daySchedules.length >= 2
        ? extraData.daySchedules
        : []);
  const hasDaySchedules = daySchedules.length >= 2;
  const resolveInitialScope = (): 'summary' | number => {
    if (
      typeof initialDayIndex === 'number' &&
      daySchedules.some((d) => d.dayIndex === initialDayIndex)
    ) {
      return initialDayIndex;
    }
    return 'summary';
  };
  const [selectedScope, setSelectedScope] = useState<'summary' | number>(resolveInitialScope);

  useEffect(() => {
    setSelectedScope(resolveInitialScope());
  }, [event.eventID, initialDayIndex, daySchedules.length]);

  const activeDaySchedule: EventDaySchedule | null =
    typeof selectedScope === 'number'
      ? daySchedules.find((d) => d.dayIndex === selectedScope) || null
      : null;

  const spawns: any[] = extraData?.spawns || (event as any).spawns || specialDetails?.spawns || [];
  const rawLocalizedBonuses = Array.isArray(event.localizedBonuses?.[lang])
    ? event.localizedBonuses![lang].map((text) => ({ text, icon: '✨' }))
    : [];
  const previewFallbackBonuses = Array.isArray(extraData?.summaryPreview?.topBonuses)
    ? extraData.summaryPreview.topBonuses
    : [];
  const bonuses: any[] =
    extraData?.bonuses ||
    (event as any).bonuses ||
    specialDetails?.bonuses ||
    (rawLocalizedBonuses.length > 0 ? rawLocalizedBonuses : previewFallbackBonuses);
  const eggs: any[] = extraData?.eggs || specialDetails?.eggs || [];
  const research: any[] = extraData?.research || specialDetails?.research || [];
  const debuts: any[] = extraData?.debuts || specialDetails?.debuts || [];
  const featuredAttacks: any[] = extraData?.featuredAttacks || specialDetails?.featuredAttacks || [];
  const showcases: any[] = extraData?.showcases || specialDetails?.showcases || [];
  const paidTicket: any = extraData?.paidTicket || specialDetails?.paidTicket;
  const goPass: any = extraData?.goPass || specialDetails?.goPass;
  const highlights: any = extraData?.highlights || specialDetails?.highlights;
  const scope: EventScope | undefined = specialDetails?.scope || event.scope || extraData?.scope;
  const shortTaglineRaw = specialDetails?.shortTagline || event.shortTagline;
  const shortTagline = shortTaglineRaw ? getLocalizedText(shortTaglineRaw, lang) : '';
  const scopeLabel = getScopeBadgeLabel(scope, lang);

  const rawRaids: any[] = extraData?.raids || specialDetails?.raids || [];
  const communitydaySpawns: any[] = extraData?.communityday?.spawns || [];
  const allSpawns = spawns.length > 0 ? spawns : communitydaySpawns;

  const displaySpawns = editor.getListOverride('spawns', allSpawns);
  const displayBonuses = editor.getListOverride('bonuses', bonuses);
  const displayEggs = editor.getListOverride('eggs', eggs);
  const displayResearch = editor.getListOverride('research', research);
  const displayDebuts = editor.getListOverride('debuts', debuts);
  const displayFeaturedAttacks = editor.getListOverride('featuredAttacks', featuredAttacks);
  const displayShowcases = editor.getListOverride('showcases', showcases);

  // Collect Mega Raids and other raid bosses
  const megaRaids: any[] = [];
  const otherRaids: any[] = [];

  rawRaids.forEach((rGroup: any) => {
    const tier = (rGroup?.tier || '').toLowerCase();
    const list = rGroup?.list || [];
    list.forEach((boss: any) => {
      const bName = typeof boss === 'string' ? boss : boss.name;
      if (/mega|primal/i.test(tier) || /^mega\s+/i.test(bName) || /^primal\s+/i.test(bName)) {
        megaRaids.push(typeof boss === 'string' ? { name: boss } : boss);
      } else {
        otherRaids.push(typeof boss === 'string' ? { name: boss, tier } : { ...boss, tier });
      }
    });
  });

  if (
    megaRaids.length === 0 &&
    (event.name.toLowerCase().includes('mega') ||
      extraData?.raidbattles?.bosses?.some((b: any) => (b.name || '').toLowerCase().includes('mega')))
  ) {
    (extraData?.raidbattles?.bosses || []).forEach((b: any) => {
      const bName = typeof b === 'string' ? b : b.name;
      if ((bName || '').toLowerCase().includes('mega')) {
        megaRaids.push(typeof b === 'string' ? { name: b } : b);
      }
    });
  }

  // Special Event Detections
  const catchMastery: any = extraData?.catchMastery || specialDetails?.catchMastery;
  const isCatchMastery = Boolean(catchMastery || event.name.toLowerCase().includes('catch mastery'));
  const mechanics: any = extraData?.mechanics || specialDetails?.mechanics;
  const isHarvest = Boolean(
    mechanics?.lureMechanics || mechanics?.sizeVariants || event.name.toLowerCase().includes('harvest')
  );

  // Build Top 3–4 Priority Targets (precomputed backend priorityTargets first, graceful fallback to debuts/raids/spawns)
  const priorityTargets: PriorityTarget[] = (() => {
    const backendTargets: PriorityTarget[] = Array.isArray(highlights?.priorityTargets)
      ? highlights.priorityTargets
      : [];
    if (backendTargets.length > 0) return backendTargets.slice(0, 4);

    const derived: PriorityTarget[] = [];
    const seen = new Set<string>();
    const pushUnique = (item: PriorityTarget) => {
      const key = item.name.toLowerCase();
      if (!item.name || seen.has(key) || derived.length >= 4) return;
      seen.add(key);
      derived.push(item);
    };

    displayDebuts.forEach((d: any) => {
      const name = getPokeName(d);
      if (!name) return;
      pushUnique({
        name,
        image: d.image || '',
        isShinyAvailable: Boolean(d.isShinyAvailable || d.debutKind === 'shiny' || d.meta?.isShinyDebut),
        source: 'debut',
        reasonTag: d.debutKind === 'shiny' || d.meta?.isShinyDebut ? 'shiny-debut' : 'debut',
        meta: d.meta || { dexId: 0, types: [], isDebut: true },
      });
    });

    [...megaRaids, ...otherRaids].forEach((b: any) => {
      const name = getPokeName(b);
      if (!name) return;
      pushUnique({
        name,
        image: b.image || '',
        isShinyAvailable: b.canBeShiny !== false,
        source: 'raid',
        reasonTag: b.meta?.pve ? 'pve-top' : 'pvp-top',
        meta: b.meta || { dexId: 0, types: b.types || [] },
      });
    });

    [...displaySpawns]
      .sort((a, b) => scoreSpawnForSort(b) - scoreSpawnForSort(a))
      .forEach((s: any) => {
        const name = getPokeName(s);
        if (!name) return;
        pushUnique({
          name,
          image: s.image || '',
          isShinyAvailable: Boolean(s.isShinyAvailable || s.canBeShiny),
          source: 'wild',
          reasonTag: s.meta?.pve ? 'pve-top' : s.meta?.pvp ? 'pvp-top' : 'xl-farm',
          meta: s.meta || { dexId: 0, types: [] },
        });
      });

    if (derived.length === 0 && Array.isArray(extraData?.summaryPreview?.featuredPokemon)) {
      extraData.summaryPreview.featuredPokemon.forEach((m: any) => {
        if (!m?.name) return;
        pushUnique({
          name: m.name,
          image: m.image || '',
          isShinyAvailable: Boolean(m.isShinyAvailable),
          source: 'wild',
          reasonTag: 'pve-top',
          meta: { dexId: 0, types: [] },
        });
      });
    }

    return derived;
  })();

  // Build mini pool preview strip (items NOT already shown in priorityTargets)
  // Pulls from debuts, raids, spawns, eggs, research rewardItems, featuredAttacks, and showcases
  const priorityNameSet = new Set(priorityTargets.map((p) => p.name.toLowerCase()));
  const allPoolItems: Array<{
    name: string;
    image?: string;
    isShiny?: boolean;
    costumeLabel?: string;
    isCostume?: boolean;
    targetTab: InfographicPart;
  }> = [];
  const poolSeen = new Set<string>();
  const addPoolItem = (
    name: string,
    image: string | undefined,
    isShiny: boolean,
    targetTab: InfographicPart,
    costumeLabel?: string,
    isCostume?: boolean
  ) => {
    const key = (name || '').trim().toLowerCase();
    if (!key || priorityNameSet.has(key) || poolSeen.has(key)) return;
    poolSeen.add(key);
    allPoolItems.push({ name: name.trim(), image, isShiny, costumeLabel, isCostume, targetTab });
  };
  displayDebuts.forEach((d: any) =>
    addPoolItem(
      getPokeName(d),
      d?.image,
      Boolean(d?.isShinyAvailable || d?.debutKind === 'shiny' || d?.meta?.isShinyDebut),
      'spawns',
      d?.meta?.costumeLabel,
      d?.meta?.formBadge === 'costume'
    )
  );
  [...megaRaids, ...otherRaids].forEach((b: any) =>
    addPoolItem(
      getPokeName(b),
      b.image,
      b.canBeShiny !== false,
      'raids',
      b?.meta?.costumeLabel,
      b?.meta?.formBadge === 'costume'
    )
  );
  [...displaySpawns]
    .sort((a, b) => scoreSpawnForSort(b) - scoreSpawnForSort(a))
    .forEach((s: any) =>
      addPoolItem(
        getPokeName(s),
        s.image,
        Boolean(s.isShinyAvailable || s.canBeShiny),
        'spawns',
        s?.meta?.costumeLabel,
        s?.meta?.formBadge === 'costume'
      )
    );
  displayEggs.forEach((egg: any) => {
    (egg.contents || []).forEach((c: any) =>
      addPoolItem(
        getPokeName(c),
        c?.image,
        Boolean(c?.isShinyAvailable || c?.canBeShiny),
        'research',
        c?.meta?.costumeLabel,
        c?.meta?.formBadge === 'costume'
      )
    );
  });
  displayResearch.forEach((r: any) => {
    (Array.isArray(r?.rewardItems) ? r.rewardItems : []).forEach((item: SpecialEventResearchRewardItem) => {
      if (item?.kind === 'pokemon') {
        addPoolItem(item.name, item.image, Boolean(item.isShinyAvailable), 'research');
      }
    });
  });
  displayFeaturedAttacks.forEach((att: any) => {
    if (att?.pokemonName) {
      addPoolItem(att.pokemonName, att.pokemonImage, false, 'research');
    }
  });
  displayShowcases.forEach((sc: any) => {
    addPoolItem(getPokeName(sc), sc?.image, Boolean(sc?.isShinyAvailable || sc?.canBeShiny), 'spawns');
  });

  const valueMeter: EventValueMeter | undefined = highlights?.valueMeter;

  // Dynamic Element Type & Thematic Background Resolution
  const leadTypes = priorityTargets[0]?.meta?.types || [];
  const typeStyle = getTypeBackgroundStyle(leadTypes);
  const bgOverride = editor.getBackgroundOverride();
  const autoThematicBg = resolveEventThematicBackground(event);
  const activeBgImage = bgOverride === 'none' ? null : bgOverride || autoThematicBg;

  // Group spawns by habitat (sorted so top meta/debuts appear first)
  const habitatMap = new Map<string, any[]>();
  displaySpawns.forEach((s: any) => {
    const habName = s.habitat ? getLocalizedText(s.habitat, lang) : t.wildSpawnsDefault;
    if (!habitatMap.has(habName)) habitatMap.set(habName, []);
    habitatMap.get(habName)!.push(s);
  });
  const habitatEntries = Array.from(habitatMap.entries()).map(
    ([habName, list]) => [habName, [...list].sort((a, b) => scoreSpawnForSort(b) - scoreSpawnForSort(a))] as const
  );

  // Combine free & paid ticket bonuses for the Overview visual pill grid (bounded cleanly for 4:5)
  const hasOverviewSpecialWidget = Boolean(
    isCatchMastery ||
      isHarvest ||
      (goPass &&
        (goPass.featuredEncounter ||
          (Array.isArray(goPass.ranks) && goPass.ranks.length > 0) ||
          (Array.isArray(goPass.milestones) && goPass.milestones.length > 0)))
  );
  const overviewBonusCap = hasOverviewSpecialWidget ? 4 : 6;
  const paidBonusList: any[] = Array.isArray(paidTicket?.bonuses) ? paidTicket.bonuses.slice(0, 2) : [];
  const freeBonusCap = Math.max(2, overviewBonusCap - paidBonusList.length);
  const overviewBonusPills: Array<{ item: any; tierOverride?: 'free' | 'ticket' | 'deluxe' }> = [
    ...displayBonuses.slice(0, freeBonusCap).map((item: any) => ({ item })),
    ...paidBonusList.map((item: any) => ({
      item,
      tierOverride: 'ticket' as const,
    })),
  ].slice(0, overviewBonusCap);
  const totalOverviewBonusCount =
    displayBonuses.length + (Array.isArray(paidTicket?.bonuses) ? paidTicket.bonuses.length : 0);
  const hiddenOverviewBonusCount = Math.max(0, totalOverviewBonusCount - overviewBonusPills.length);

  const hasOverview =
    overviewBonusPills.length > 0 ||
    priorityTargets.length > 0 ||
    valueMeter !== undefined ||
    paidTicket !== undefined ||
    goPass !== undefined ||
    isCatchMastery ||
    isHarvest;
  const hasSpawns = displaySpawns.length > 0 || displayDebuts.length > 0 || displayShowcases.length > 0;
  const hasRaids = megaRaids.length > 0 || otherRaids.length > 0;
  const hasResearch =
    displayEggs.length > 0 || displayResearch.length > 0 || displayFeaturedAttacks.length > 0;

  const availableParts: Exclude<InfographicPart, 'all'>[] = [
    ...(hasOverview ? (['overview'] as const) : []),
    ...(hasSpawns ? (['spawns'] as const) : []),
    ...(hasRaids ? (['raids'] as const) : []),
    ...(hasResearch ? (['research'] as const) : []),
  ];

  const isExtensive =
    availableParts.length > 1 ||
    displaySpawns.length >= 8 ||
    habitatEntries.length > 1 ||
    megaRaids.length > 0 ||
    isCatchMastery ||
    isHarvest ||
    Boolean(goPass);

  // Default to 'overview' (Summary Cut) on multi-part events so 4:5 NEVER silently clips!
  const defaultInitialPart: InfographicPart =
    availableParts.length > 1
      ? hasOverview
        ? 'overview'
        : availableParts[0]
      : availableParts.length === 1
        ? availableParts[0]
        : 'overview';

  const [activePart, setActivePart] = useState<InfographicPart>(defaultInitialPart);
  const availablePartsKey = availableParts.join(',');

  useEffect(() => {
    setActivePart(defaultInitialPart);
  }, [event.eventID]);

  // Recover cleanly if async specialDetails hydration changes which slides are populated
  useEffect(() => {
    if (activePart !== 'all' && availableParts.length > 0 && !availableParts.includes(activePart)) {
      setActivePart(defaultInitialPart);
    }
  }, [availablePartsKey, activePart, defaultInitialPart]);

  // ── Deterministic Per-Slide Adaptive Density Engine ───────────────────────
  const hasValueMeter = Boolean(
    valueMeter &&
      (valueMeter.shinyScore > 0 ||
        valueMeter.pveScore > 0 ||
        valueMeter.pvpScore > 0 ||
        valueMeter.farmScore > 0)
  );

  const slideDensity: PosterDensity = (() => {
    if (activePart === 'overview') {
      const hasSpecialWidget = isCatchMastery || isHarvest;
      const priorityWeight =
        priorityTargets.length >= 3 ? 2 : priorityTargets.length > 0 ? 1 : 0;
      const bonusWeight =
        overviewBonusPills.length >= 5
          ? 3
          : overviewBonusPills.length >= 3
            ? 2
            : overviewBonusPills.length > 0
              ? 1
              : 0;
      const overviewWeight =
        priorityWeight +
        bonusWeight +
        (hasSpecialWidget ? 2 : 0) +
        (allPoolItems.length > 0 ? 1 : 0) +
        (hasValueMeter ? 1 : 0);

      const hasAllThreeOverviewSections =
        priorityTargets.length > 0 && overviewBonusPills.length > 0 && allPoolItems.length > 0;

      if (
        hasSpecialWidget ||
        overviewWeight >= 7 ||
        (hasAllThreeOverviewSections &&
          (priorityTargets.length >= 3 || overviewBonusPills.length >= 3 || allPoolItems.length >= 7))
      ) {
        return 'dense';
      }
      if (
        overviewWeight <= 5 &&
        !hasAllThreeOverviewSections &&
        (overviewBonusPills.length <= 2 || priorityTargets.length <= 2)
      ) {
        return 'sparse';
      }
      return 'balanced';
    }

    if (activePart === 'spawns') {
      const totalSpawnItems = displayDebuts.length + displaySpawns.length;
      if (
        habitatEntries.length >= 3 ||
        (displayDebuts.length > 0 && habitatEntries.length >= 2) ||
        displaySpawns.length >= 13
      ) {
        return 'dense';
      }
      if (habitatEntries.length <= 1 && totalSpawnItems <= 6) return 'sparse';
      return 'balanced';
    }

    if (activePart === 'raids') {
      const totalRaids = megaRaids.length + otherRaids.length;
      if (totalRaids <= 2) return 'sparse';
      if (totalRaids >= 7 || (megaRaids.length >= 3 && otherRaids.length >= 4)) return 'dense';
      return 'balanced';
    }

    if (activePart === 'research') {
      const secCount =
        (displayFeaturedAttacks.length > 0 ? 1 : 0) +
        (displayEggs.length > 0 ? 1 : 0) +
        (displayResearch.length > 0 ? 1 : 0);
      const eggMonCount = displayEggs.reduce(
        (sum: number, egg: any) => sum + (Array.isArray(egg?.contents) ? egg.contents.length : 0),
        0
      );
      const totalItems = displayFeaturedAttacks.length + eggMonCount + displayResearch.length;
      if (secCount === 1 || (secCount === 2 && totalItems <= 5)) return 'sparse';
      if (
        secCount === 3 &&
        (displayEggs.length >= 2 || displayResearch.length >= 4 || displayFeaturedAttacks.length >= 3)
      ) {
        return 'dense';
      }
      return 'balanced';
    }

    // activePart === 'all'
    return availableParts.length <= 1 && displaySpawns.length <= 6 && overviewBonusPills.length <= 3
      ? 'balanced'
      : 'dense';
  })();

  // Slide 1 adaptive capacities & variants
  const overviewPriorityVariant: 'hero' | 'medium' | 'spotlight' =
    activePart === 'overview' && priorityTargets.length <= 2
      ? 'hero'
      : activePart === 'overview' && priorityTargets.length === 3 && slideDensity === 'sparse'
        ? 'medium'
        : 'spotlight';

  const poolPreviewCapacity =
    slideDensity === 'sparse'
      ? overviewBonusPills.length === 0 || priorityTargets.length === 0
        ? 16
        : 12
      : slideDensity === 'balanced'
        ? 8
        : 6;

  const visiblePoolCount =
    allPoolItems.length > poolPreviewCapacity
      ? Math.max(1, poolPreviewCapacity - 1)
      : allPoolItems.length;
  const hiddenPoolCount = Math.max(0, allPoolItems.length - visiblePoolCount);
  const poolPreviewCols =
    slideDensity === 'sparse'
      ? poolPreviewCapacity >= 16 && allPoolItems.length > 12
        ? 8
        : allPoolItems.length <= 4
          ? Math.max(2, allPoolItems.length)
          : 6
      : Math.min(Math.max(allPoolItems.length, 4), poolPreviewCapacity);

  // Slide 2 adaptive configs (bounded to max 12 tiles = 3 rows x 4 cols for clip-free 4:5 layout)
  const singleSpawnsGrid = getAdaptiveTileGrid(
    displaySpawns.length,
    activePart === 'spawns' ? 12 : 8,
    activePart === 'spawns' && displayDebuts.length === 0
  );
  const habitatGroupsLimit = displayDebuts.length > 0 ? 2 : 3;
  const debutsGrid =
    displaySpawns.length === 0 && activePart === 'spawns'
      ? getAdaptiveTileGrid(displayDebuts.length, 12, true)
      : {
          colsClass: `cols-${Math.min(Math.max(displayDebuts.length, 1), 4)}`,
          tileVariant: (displayDebuts.length <= 2 && displaySpawns.length <= 4 && activePart === 'spawns'
            ? 'medium'
            : 'compact') as 'hero' | 'medium' | 'compact',
          limit: 4,
        };

  // Slide 3 adaptive configs (strict vertical bounds when Mega + Other raids share a slide)
  const megaRaidsLimit = otherRaids.length > 0 ? 2 : 4;
  const otherRaidsGrid =
    megaRaids.length === 0
      ? getAdaptiveTileGrid(otherRaids.length, activePart === 'raids' ? 12 : 8, activePart === 'raids')
      : {
          colsClass: `cols-${Math.min(Math.max(otherRaids.length, 2), 4)}`,
          tileVariant: (megaRaids.length === 1 && otherRaids.length <= 3 && activePart === 'raids'
            ? 'medium'
            : 'compact') as 'hero' | 'medium' | 'compact',
          limit: 4,
        };

  // Slide 4 adaptive caps based on how many sections share the slide
  const researchSectionCount =
    (displayFeaturedAttacks.length > 0 ? 1 : 0) +
    (displayEggs.length > 0 ? 1 : 0) +
    (displayResearch.length > 0 ? 1 : 0);
  const attacksLimit =
    activePart === 'research' ? (researchSectionCount >= 3 ? 2 : 4) : 2;
  const eggGroupsLimit =
    activePart === 'research' ? (researchSectionCount >= 3 ? 1 : 2) : 1;
  const researchTasksLimit =
    activePart === 'research'
      ? researchSectionCount >= 3
        ? 2
        : researchSectionCount === 2
          ? 3
          : 5
      : 2;

  // ── Download Helpers ──────────────────────────────────────────────────────
  const buildFileSlug = () => {
    const titleStr = typeof event.name === 'object' ? getLocalizedText(event.name, lang) : event.name;
    return titleStr.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'event';
  };

  const handleDownloadCurrent = async () => {
    editor.setIsExporting(true);
    const namePart = buildFileSlug();
    const partSuffix = activeDaySchedule
      ? `_day${activeDaySchedule.dayIndex}`
      : activePart !== 'all'
        ? `_${activePart}`
        : '';
    await exportAsPng(`pogo_event_${namePart}_${event.eventID}${partSuffix}_4x5`, { lang });
    editor.setIsExporting(false);
  };

  const handleDownloadAllParts = async () => {
    if (isExporting || isBulkExporting) return;
    const partsToExport: InfographicPart[] =
      availableParts.length > 0 ? availableParts : ['overview'];
    const previousPart = activePart;
    const previousScope = selectedScope;
    const namePart = buildFileSlug();
    const totalExports = partsToExport.length + (hasDaySchedules ? daySchedules.length : 0);
    let exportIdx = 0;

    setIsBulkExporting(true);
    editor.setIsExporting(true);
    try {
      setSelectedScope('summary');
      for (let i = 0; i < partsToExport.length; i++) {
        const part = partsToExport[i];
        setActivePart(part);
        await waitForPosterRender();
        exportIdx++;
        const isLast = exportIdx === totalExports;
        await exportAsPng(`pogo_event_${namePart}_${event.eventID}_${part}_4x5`, {
          lang,
          skipSuccessToast: !isLast,
        });
      }
      if (hasDaySchedules) {
        for (const day of daySchedules) {
          setSelectedScope(day.dayIndex);
          await waitForPosterRender();
          exportIdx++;
          const isLast = exportIdx === totalExports;
          await exportAsPng(`pogo_event_${namePart}_${event.eventID}_day${day.dayIndex}_4x5`, {
            lang,
            skipSuccessToast: !isLast,
          });
        }
      }
    } finally {
      setSelectedScope(previousScope);
      setActivePart(previousPart);
      editor.setIsExporting(false);
      setIsBulkExporting(false);
    }
  };

  const isEditing = isAdmin && editor.isEditing;
  const displayTitle =
    event.localizedName?.[lang]?.trim() ||
    (typeof event.name === 'object' ? getLocalizedText(event.name, lang) : event.name);

  // Per-day derived header date/time and pools when a specific Day tab is selected
  const activeDayDateStr = (() => {
    if (!activeDaySchedule?.date) return dateStr;
    const parts = activeDaySchedule.date.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return activeDaySchedule.date;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const locale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
    return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  })();
  const activeDayTimeStr =
    activeDaySchedule?.startTime && activeDaySchedule?.endTime
      ? `${activeDaySchedule.startTime} – ${activeDaySchedule.endTime}`
      : activeDaySchedule?.startTime || '';
  const activeDaySpawns: any[] = activeDaySchedule
    ? [...(activeDaySchedule.spawns || [])].sort((a, b) => scoreSpawnForSort(b) - scoreSpawnForSort(a))
    : [];
  const activeDayRaids: any[] = activeDaySchedule
    ? (activeDaySchedule.raids || []).flatMap((rg: any) =>
        (rg?.list || []).map((b: any) => (typeof b === 'string' ? { name: b, tier: rg.tier } : { ...b, tier: rg.tier }))
      )
    : [];
  const activeDayAttacks: any[] = activeDaySchedule ? activeDaySchedule.featuredAttacks || [] : [];
  const activeDayBonuses: any[] = activeDaySchedule
    ? activeDaySchedule.bonuses && activeDaySchedule.bonuses.length > 0
      ? activeDaySchedule.bonuses
      : displayBonuses.slice(0, 4)
    : [];
  const activeDaySpawnsGrid = getAdaptiveTileGrid(activeDaySpawns.length, 8, false);
  const activeDayLabel = activeDaySchedule
    ? getLocalizedText(activeDaySchedule.label, lang) || t.dayFallback(activeDaySchedule.dayIndex)
    : '';
  const activeDaySubtitle = activeDaySchedule?.subtitle
    ? getLocalizedText(activeDaySchedule.subtitle, lang)
    : '';
  const activeDaySectionCount =
    (activeDaySpawns.length > 0 ? 1 : 0) +
    (activeDayRaids.length > 0 ? 1 : 0) +
    (activeDayAttacks.length > 0 ? 1 : 0) +
    (activeDayBonuses.length > 0 ? 1 : 0);
  const activeDayDensity: PosterDensity =
    activeDaySectionCount <= 1 || (activeDaySectionCount === 2 && activeDaySpawns.length <= 4)
      ? 'sparse'
      : activeDaySectionCount >= 3 || activeDaySpawns.length >= 7
        ? 'dense'
        : 'balanced';
  const activeDaySpawnsLimit = activeDaySectionCount >= 3 ? 4 : 8;
  const activeDayRaidsLimit = 4;
  const activeDayAttacksLimit = activeDaySectionCount >= 3 ? 4 : 6;
  const activeDayBonusesLimit = activeDaySectionCount >= 3 ? 2 : 4;

  const hasGoPassVisual = Boolean(
    goPass &&
      (goPass.featuredEncounter ||
        (Array.isArray(goPass.ranks) && goPass.ranks.length > 0) ||
        (Array.isArray(goPass.milestones) && goPass.milestones.length > 0))
  );
  const isOverviewBodyEmpty =
    priorityTargets.length === 0 &&
    overviewBonusPills.length === 0 &&
    allPoolItems.length === 0 &&
    !isCatchMastery &&
    !isHarvest &&
    !hasGoPassVisual;
  const isActiveSlideEmpty =
    !activeDaySchedule &&
    ((activePart === 'overview' && isOverviewBodyEmpty) ||
      (activePart === 'all' &&
        isOverviewBodyEmpty &&
        !hasSpawns &&
        !hasRaids &&
        !hasResearch));

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="ei-wrapper">
      {/* Top Scope Switcher (Full Summary vs Per-Day Breakdown for multi-day events like December CD) */}
      {hasDaySchedules && (
        <div className="ei-scope-switcher" role="tablist" aria-label={t.scopeSwitcherAria}>
          <button
            type="button"
            role="tab"
            aria-selected={selectedScope === 'summary'}
            className={`ei-scope-btn ${selectedScope === 'summary' ? 'active' : ''}`}
            onClick={() => setSelectedScope('summary')}
          >
            <Layers size={13} />
            <span>{t.scopeSummary}</span>
          </button>
          {daySchedules.map((day) => {
            const label = getLocalizedText(day.label, lang) || t.dayFallback(day.dayIndex);
            const hrs = day.startTime && day.endTime ? `${day.startTime}–${day.endTime}` : '';
            const isSelected = selectedScope === day.dayIndex;
            return (
              <button
                key={day.dayIndex}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`ei-scope-btn ${isSelected ? 'active' : ''}`}
                onClick={() => setSelectedScope(day.dayIndex)}
              >
                <Calendar size={13} />
                <span>{label}</span>
                {hrs && <span className="ei-scope-time-badge">{hrs}</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Multi-Part Tab Bar (Overall Summary Mode — 100% preserved) */}
      {!activeDaySchedule && isExtensive && (
        <div className="ei-parts-nav">
          {availableParts.map((part, slideIdx) => {
            if (part === 'overview') {
              const overviewCount =
                overviewBonusPills.length > 0 ? overviewBonusPills.length : priorityTargets.length;
              return (
                <button
                  key={part}
                  type="button"
                  data-part={part}
                  data-slide-index={slideIdx}
                  className={`ei-part-btn ${activePart === 'overview' ? 'active' : ''}`}
                  onClick={() => setActivePart('overview')}
                >
                  <Gift size={13} />
                  <span>{t.tabOverview}</span>
                  {overviewCount > 0 && <span className="ei-part-badge">{overviewCount}</span>}
                </button>
              );
            }
            if (part === 'spawns') {
              return (
                <button
                  key={part}
                  type="button"
                  data-part={part}
                  data-slide-index={slideIdx}
                  className={`ei-part-btn ${activePart === 'spawns' ? 'active' : ''}`}
                  onClick={() => setActivePart('spawns')}
                >
                  <Leaf size={13} />
                  <span>{t.tabSpawns}</span>
                  <span className="ei-part-badge">{displaySpawns.length + displayDebuts.length}</span>
                </button>
              );
            }
            if (part === 'raids') {
              return (
                <button
                  key={part}
                  type="button"
                  data-part={part}
                  data-slide-index={slideIdx}
                  className={`ei-part-btn ${activePart === 'raids' ? 'active' : ''}`}
                  onClick={() => setActivePart('raids')}
                >
                  <Swords size={13} />
                  <span>{t.tabRaids}</span>
                  <span className="ei-part-badge">{megaRaids.length + otherRaids.length}</span>
                </button>
              );
            }
            return (
              <button
                key={part}
                type="button"
                data-part={part}
                data-slide-index={slideIdx}
                className={`ei-part-btn ${activePart === 'research' ? 'active' : ''}`}
                onClick={() => setActivePart('research')}
              >
                <Egg size={13} />
                <span>{t.tabResearch}</span>
                <span className="ei-part-badge">
                  {displayEggs.length + displayResearch.length + displayFeaturedAttacks.length}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            data-part="all"
            className={`ei-part-btn ${activePart === 'all' ? 'active' : ''}`}
            onClick={() => setActivePart('all')}
          >
            <Layers size={13} />
            <span>{t.tabAll}</span>
          </button>
        </div>
      )}

      {/* 4:5 Poster Canvas */}
      <div
        className={`ei-poster ${activeBgImage ? 'has-thematic-bg' : ''} ${isExporting ? 'is-exporting' : ''}`}
        data-slide-count={activeDaySchedule ? 1 : Math.max(1, availableParts.length)}
        data-slide-index={
          activeDaySchedule
            ? 0
            : Math.max(0, availableParts.indexOf(activePart as Exclude<InfographicPart, 'all'>))
        }
        ref={posterRef}
        style={{
          background:
            typeStyle.gradientBackground ||
            'linear-gradient(165deg, #17325A 0%, #0F1A2B 55%, #0B1120 100%)',
          borderColor: typeStyle.borderColor || '#2F456B',
        }}
      >
        {activeBgImage && (
          <div
            className="ei-thematic-bg-layer"
            style={{ backgroundImage: `url(${activeBgImage})` }}
          />
        )}
        {isAdmin && (
          <EditToolbar
            isEditing={editor.isEditing}
            onToggleEdit={() => editor.setIsEditing(!editor.isEditing)}
            hasOverrides={editor.hasOverrides}
            onReset={editor.resetAll}
            lang={lang}
            currentBackground={bgOverride}
            onSelectBackground={(bg) => editor.setBackgroundOverride(bg)}
          />
        )}

        <div
          className="ei-glow-top"
          style={{
            background: `radial-gradient(circle, ${typeStyle.radialGlowColor || theme.accentGlow} 0%, transparent 70%)`,
          }}
        />

        {/* ── Compact Visual Header ── */}
        <div className="ei-header">
          <div className="ei-header-top-row">
            <div className="ei-badge-cluster">
              <div
                className="ei-badge"
                style={{
                  background: theme.badge,
                  color: theme.accent,
                  borderColor: `${theme.accent}55`,
                }}
              >
                {theme.icon}
                <span>
                  <EditableText
                    value={editor.getTextOverride('badgeLabel', theme.badgeLabel(lang))}
                    onChange={(v) => editor.setTextOverride('badgeLabel', v)}
                    isEditing={isEditing}
                  />
                </span>
              </div>
              {scopeLabel && <span className="ei-scope-pill">{scopeLabel}</span>}
            </div>
            <div className="ei-time-pill">
              <div className="ei-time-item">
                <Calendar size={12} />
                <span>
                  <EditableText
                    value={editor.getTextOverride(activeDaySchedule ? `date_day${activeDaySchedule.dayIndex}` : 'date', activeDaySchedule ? activeDayDateStr : dateStr)}
                    onChange={(v) => editor.setTextOverride(activeDaySchedule ? `date_day${activeDaySchedule.dayIndex}` : 'date', v)}
                    isEditing={isEditing}
                  />
                </span>
              </div>
              {((activeDaySchedule && activeDayTimeStr) || (!activeDaySchedule && !isMultiDay && timeStr)) && (
                <>
                  <div className="ei-time-sep">•</div>
                  <div className="ei-time-item">
                    <Clock size={12} />
                    <span>
                      <EditableText
                        value={editor.getTextOverride(activeDaySchedule ? `time_day${activeDaySchedule.dayIndex}` : 'time', activeDaySchedule ? activeDayTimeStr : timeStr)}
                        onChange={(v) => editor.setTextOverride(activeDaySchedule ? `time_day${activeDaySchedule.dayIndex}` : 'time', v)}
                        isEditing={isEditing}
                      />
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <h2 className="ei-title">
            <EditableText
              value={editor.getTextOverride(activeDaySchedule ? `title_day${activeDaySchedule.dayIndex}` : 'title', activeDaySchedule ? `${displayTitle} — ${activeDayLabel}` : displayTitle)}
              onChange={(v) => editor.setTextOverride(activeDaySchedule ? `title_day${activeDaySchedule.dayIndex}` : 'title', v)}
              isEditing={isEditing}
            />
          </h2>

          {/* Optional concise 1-line tagline (or Day subtitle in Day mode) */}
          {(activeDaySchedule ? activeDaySubtitle : shortTagline) && (
            <p className="ei-tagline">
              <EditableText
                value={editor.getTextOverride(activeDaySchedule ? `subtitle_day${activeDaySchedule.dayIndex}` : 'shortTagline', activeDaySchedule ? activeDaySubtitle : shortTagline)}
                onChange={(v) => editor.setTextOverride(activeDaySchedule ? `subtitle_day${activeDaySchedule.dayIndex}` : 'shortTagline', v)}
                isEditing={isEditing}
              />
            </p>
          )}

          {/* Deterministic Value Meter Strip */}
          {valueMeter &&
            (valueMeter.shinyScore > 0 ||
              valueMeter.pveScore > 0 ||
              valueMeter.pvpScore > 0 ||
              valueMeter.farmScore > 0) && (
              <div className="ei-value-meter-bar" aria-label={t.valueMeterAria}>
                {valueMeter.shinyScore > 0 && (
                  <span className="ei-vm-pill vm-shiny">
                    <img src="/images/items/shiny-sparkle.svg" alt="" className="ei-vm-icon" />
                    <span>{VALUE_METER_LABELS.shiny[lang]}</span>
                    <span className="ei-vm-dots">{renderScoreDots(valueMeter.shinyScore)}</span>
                  </span>
                )}
                {valueMeter.pveScore > 0 && (
                  <span className="ei-vm-pill vm-pve">
                    <span>⚔️ {VALUE_METER_LABELS.pve[lang]}</span>
                    <span className="ei-vm-dots">{renderScoreDots(valueMeter.pveScore)}</span>
                  </span>
                )}
                {valueMeter.pvpScore > 0 && (
                  <span className="ei-vm-pill vm-pvp">
                    <span>🛡️ {VALUE_METER_LABELS.pvp[lang]}</span>
                    <span className="ei-vm-dots">{renderScoreDots(valueMeter.pvpScore)}</span>
                  </span>
                )}
                {valueMeter.farmScore > 0 && (
                  <span className="ei-vm-pill vm-farm">
                    <span>⭐ {VALUE_METER_LABELS.farm[lang]}</span>
                    <span className="ei-vm-dots">{renderScoreDots(valueMeter.farmScore)}</span>
                  </span>
                )}
              </div>
            )}
        </div>

        {/* ── Poster Body ── */}
        <div
          className={`ei-body ei-density-${activeDaySchedule ? activeDayDensity : slideDensity} ei-part-${activeDaySchedule ? 'day' : activePart}${!activeDaySchedule && activePart === 'overview' && priorityTargets.length > 0 && overviewBonusPills.length > 0 && allPoolItems.length > 0 ? ' ei-overview-three-sections' : ''}`}
          data-density={activeDaySchedule ? activeDayDensity : slideDensity}
        >
          {/* ════════════════════════════════════════════════════════════════════════
              PER-DAY 4:5 POSTER VIEW (e.g. December Community Day — Day 1 / Day 2)
          ════════════════════════════════════════════════════════════════════════ */}
          {activeDaySchedule ? (
            <>
              {activeDaySpawns.length > 0 && (
                <div className="ei-section ei-section-spawns">
                  <div className="ei-section-title" style={{ color: '#facc15' }}>
                    <Sparkles size={12} />
                    <span>{t.daySpawnsHeading}</span>
                    {activeDaySpawns.length > activeDaySpawnsLimit && (
                      <span className="ei-section-more-pill">+{activeDaySpawns.length - activeDaySpawnsLimit}</span>
                    )}
                  </div>
                  <div className={`ei-compact-tiles-grid ${activeDaySpawnsGrid.colsClass}`}>
                    {activeDaySpawns.slice(0, activeDaySpawnsLimit).map((s: any, i: number) => {
                      const norm = normalizeCostumeTarget(getPokeName(s), s?.meta);
                      return (
                        <PokemonSummaryTile
                          key={`${s.name}-${i}`}
                          name={norm.displayName}
                          image={s?.image}
                          isShinyAvailable={Boolean(s?.isShinyAvailable || s?.canBeShiny)}
                          meta={norm.meta}
                          source="wild"
                          variant={activeDaySpawns.length <= 4 && activeDaySectionCount <= 2 ? 'medium' : 'compact'}
                          theme="poster"
                          lang={lang}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {activeDayRaids.length > 0 && (
                <div className="ei-section ei-section-raids">
                  <div className="ei-section-title" style={{ color: '#f87171' }}>
                    <Swords size={12} />
                    <span>{t.megaRaidsAndBosses}</span>
                    {activeDayRaids.length > activeDayRaidsLimit && (
                      <span className="ei-section-more-pill">+{activeDayRaids.length - activeDayRaidsLimit}</span>
                    )}
                  </div>
                  <div className={`ei-compact-tiles-grid cols-${Math.min(Math.max(activeDayRaids.length, 2), 4)}`}>
                    {activeDayRaids.slice(0, activeDayRaidsLimit).map((ob: any, obi: number) => {
                      const norm = normalizeCostumeTarget(getPokeName(ob), ob.meta);
                      return (
                        <PokemonSummaryTile
                          key={obi}
                          name={norm.displayName}
                          image={ob.image}
                          isShinyAvailable={ob.canBeShiny !== false}
                          meta={norm.meta}
                          tierBadge={ob.tier ? `${ob.tier}★`.replace('★★', '★') : '5★'}
                          source="raid"
                          cpContext="raid"
                          variant="compact"
                          theme="poster"
                          lang={lang}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {activeDayAttacks.length > 0 && (
                <div className="ei-section ei-section-attacks">
                  <div className="ei-section-title" style={{ color: '#ec4899' }}>
                    <Zap size={12} />
                    <span>{t.dayMovesHeading}</span>
                    {activeDayAttacks.length > activeDayAttacksLimit && (
                      <span className="ei-section-more-pill">+{activeDayAttacks.length - activeDayAttacksLimit}</span>
                    )}
                  </div>
                  <div className="ei-attacks-grid ei-day-attacks-grid">
                    {activeDayAttacks.slice(0, activeDayAttacksLimit).map((att: any, ai: number) => {
                      const pName = att.pokemonName || '';
                      const pokeLabel = getPokemonName(pName, lang) || pName;
                      const acqKey = (att.acquisition || (att.isEliteMove ? 'evolve' : 'evolve')) as
                        | 'evolve'
                        | 'catch'
                        | 'super-max'
                        | 'tm';
                      const acqLabel = ACQUISITION_LABELS[acqKey]?.[lang] || acqKey;
                      return (
                        <div key={ai} className="ei-attack-card ei-attack-card-compact">
                          <img
                            src={resolveImage(att.pokemonImage, 'event', pName)}
                            alt={pokeLabel}
                            className="ei-attack-sprite"
                            onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, pName)}
                          />
                          <div className="ei-attack-info">
                            <span className="ei-attack-poke">{pokeLabel}</span>
                            <span className="ei-attack-move">
                              {att.moveType && <TypeIcon type={att.moveType} size={10} />}
                              <span>{att.moveName}</span>
                            </span>
                          </div>
                          <span className={`ei-acq-chip acq-${acqKey}`}>{acqLabel}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeDayBonuses.length > 0 && (
                <div className="ei-section ei-section-bonuses">
                  <div className="ei-section-title" style={{ color: theme.accent }}>
                    <Gift size={12} />
                    <span>{t.dayBonusesHeading}</span>
                    {activeDayBonuses.length > activeDayBonusesLimit && (
                      <span className="ei-section-more-pill">+{activeDayBonuses.length - activeDayBonusesLimit}</span>
                    )}
                  </div>
                  <div className="ei-bonus-pills-grid">
                    {activeDayBonuses.slice(0, activeDayBonusesLimit).map((b: any, bi: number) => (
                      <BonusIconPill key={bi} bonus={b} lang={lang} theme="poster" />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
          {/* ════════════════════════════════════════════════════════════════════════
              SLIDE 1: SUMMARY CUT (TOP TARGETS + VISUAL BONUS PILLS + POOL PREVIEW)
          ════════════════════════════════════════════════════════════════════════ */}
          {(activePart === 'all' || activePart === 'overview') && (
            <>
              {/* Top 1–4 Priority Targets Spotlight Grid (replaces old text bullet wall!) */}
              {priorityTargets.length > 0 && (
                <div className="ei-section ei-spotlight-section ei-section-spotlight">
                  <div className="ei-section-title" style={{ color: '#facc15' }}>
                    <Target size={12} />
                    <span>{sectionLabels.priorityTargets}</span>
                  </div>
                  <div
                    className={`ei-priority-grid count-${Math.min(priorityTargets.length, 4)} variant-${overviewPriorityVariant}`}
                  >
                    {priorityTargets.map((target, idx) => {
                      const norm = normalizeCostumeTarget(target.name, target.meta);
                      return (
                        <PokemonSummaryTile
                          key={`${target.name}-${idx}`}
                          name={norm.displayName}
                          image={target.image}
                          isShinyAvailable={target.isShinyAvailable}
                          meta={norm.meta}
                          reasonTag={target.reasonTag}
                          source={target.source}
                          variant={overviewPriorityVariant}
                          theme="poster"
                          lang={lang}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Catch Mastery Throw Matrix */}
              {isCatchMastery && (
                <div className="ei-catch-mastery-box">
                  <div className="ei-shiny-boost-banner">
                    <span>✨ {t.boostedShinyRate}</span>
                    <span>{catchMastery?.estimatedShinyRate || '~1/128'}</span>
                  </div>
                  <div className="ei-throw-matrix">
                    <div className="ei-throw-cell">
                      <span className="ei-throw-label nice">{t.throwNice}</span>
                      <span className="ei-throw-value">2× XP</span>
                      <span className="ei-throw-sub">{t.throwNiceSub}</span>
                    </div>
                    <div className="ei-throw-cell">
                      <span className="ei-throw-label great">{t.throwGreat}</span>
                      <span className="ei-throw-value">2× XP</span>
                      <span className="ei-throw-sub">{t.throwGreatSub}</span>
                    </div>
                    <div className="ei-throw-cell">
                      <span className="ei-throw-label excellent">{t.throwExcellent}</span>
                      <span className="ei-throw-value">2× XP</span>
                      <span className="ei-throw-sub">{t.throwExcellentSub}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Harvest Festival Pumpkaboo Sizes */}
              {isHarvest && (
                <div className="ei-harvest-box">
                  <div className="ei-pumpkaboo-sizes">
                    <div className="ei-size-card">
                      <span className="ei-size-title">{t.sizeSmall}</span>
                      <span className="ei-size-tag">0.3m</span>
                    </div>
                    <div className="ei-size-card">
                      <span className="ei-size-title">{t.sizeAverage}</span>
                      <span className="ei-size-tag">0.4m</span>
                    </div>
                    <div className="ei-size-card">
                      <span className="ei-size-title">{t.sizeLarge}</span>
                      <span className="ei-size-tag">0.5m</span>
                    </div>
                    <div className="ei-size-card best-showcase">
                      <span className="ei-size-title" style={{ color: '#facc15' }}>
                        {t.sizeSuper}
                      </span>
                      <span className="ei-size-tag gold">{t.sizeShowcase}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Compact GO Pass Progression Card (when event carries goPass data) */}
              {hasGoPassVisual && (
                <div className="ei-gopass-box">
                  <div className="ei-gopass-header">
                    <span>🎟️ {t.goPassTitle}</span>
                    {(() => {
                      const encNames: string[] =
                        Array.isArray(goPass.featuredEncounters) && goPass.featuredEncounters.length > 0
                          ? goPass.featuredEncounters.map((e: any) => e?.name).filter(Boolean)
                          : goPass.featuredEncounter
                            ? [goPass.featuredEncounter]
                            : [];
                      if (encNames.length === 0) return null;
                      return <span>{getPokemonName(encNames.join(' & '), lang)}</span>;
                    })()}
                  </div>
                  {Array.isArray(goPass.ranks) && goPass.ranks.length > 0 && (
                    <div className="ei-gopass-ranks-grid">
                      {goPass.ranks.slice(0, 3).map((rk: any, rIdx: number) => (
                        <div key={rIdx} className="ei-gopass-rank-pill">
                          <span className="ei-gopass-rank-num">
                            {t.goPassRankPrefix} {rk.rank}
                          </span>
                          <span className="ei-gopass-rank-reward">
                            {rk.deluxeReward?.name || rk.freeReward?.name || '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Graceful Visual Fallback when freshly announced event has no structured data yet */}
              {isActiveSlideEmpty && (
                <div className="ei-no-data">
                  <img
                    src={resolveImage(event.image, event.eventType, displayTitle)}
                    alt={displayTitle}
                    className="ei-no-data-img"
                    onError={(e) => {
                      const img = e.target as HTMLImageElement;
                      img.onerror = null;
                      img.src = '/images/items/poke-ball.svg';
                    }}
                  />
                  <div className="ei-no-data-title">{t.detailsComingSoonTitle}</div>
                  <p className="ei-no-data-body">{t.detailsComingSoonBody}</p>
                </div>
              )}

              {/* Visual Bonus Pills Grid (2-column, icon SVG + multiplier badge + FREE/TICKET) */}
              {overviewBonusPills.length > 0 && (
                <div className="ei-section ei-section-bonuses">
                  <div className="ei-section-title" style={{ color: theme.accent }}>
                    <Gift size={12} />
                    <span>
                      <EditableText
                        value={editor.getTextOverride('bonusesTitle', t.activeBonuses)}
                        onChange={(v) => editor.setTextOverride('bonusesTitle', v)}
                        isEditing={isEditing}
                      />
                    </span>
                    {hiddenOverviewBonusCount > 0 && (
                      <span className="ei-section-more-pill">+{hiddenOverviewBonusCount}</span>
                    )}
                  </div>
                  <div
                    className={`ei-bonus-pills-grid ${overviewBonusPills.length === 1 ? 'count-1' : overviewBonusPills.length === 2 ? 'count-2' : ''}`}
                  >
                    {overviewBonusPills.map((entry, bi) => (
                      <BonusIconPill
                        key={bi}
                        bonus={entry.item}
                        lang={lang}
                        theme="poster"
                        tierOverride={entry.tierOverride}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Categorized Mini Pool Preview Grid (Overview slide only so 'all' doesn't duplicate) */}
              {activePart === 'overview' && allPoolItems.length > 0 && (
                <div className="ei-section ei-mini-preview-section ei-section-preview">
                  <div className="ei-section-title" style={{ color: '#94a3b8' }}>
                    <Sparkles size={12} />
                    <span>{sectionLabels.poolPreview}</span>
                  </div>
                  <div
                    className={`ei-mini-preview-row ei-mini-preview-grid cols-${poolPreviewCols}`}
                    data-capacity={poolPreviewCapacity}
                  >
                    {allPoolItems.slice(0, visiblePoolCount).map((item, idx) => {
                      const norm = normalizeCostumeTarget(item.name, {
                        costumeLabel: item.costumeLabel,
                        formBadge: item.isCostume ? 'costume' : undefined,
                      });
                      return (
                        <div key={`${item.name}-${idx}`} className="ei-mini-avatar" title={getPokemonName(norm.displayName, lang)}>
                          <PokemonCostumeArtwork
                            name={norm.displayName}
                            image={item.image}
                            costumeLabel={norm.meta?.costumeLabel}
                            isCostume={norm.meta?.formBadge === 'costume'}
                            eventType={event.eventType}
                            alt={getPokemonName(norm.displayName, lang)}
                            imgClassName="ei-mini-avatar-img"
                            size="xs"
                            theme="poster"
                            lang={lang}
                          />
                          {item.isShiny && (
                            <img
                              src="/images/items/shiny-sparkle.svg"
                              alt="Shiny"
                              className="ei-mini-shiny-icon"
                            />
                          )}
                        </div>
                      );
                    })}
                    {hiddenPoolCount > 0 && (
                      <button
                        type="button"
                        className="ei-mini-more-pill"
                        onClick={() => setActivePart(hasSpawns ? 'spawns' : hasRaids ? 'raids' : 'research')}
                      >
                        {sectionLabels.moreCount(hiddenPoolCount)}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ════════════════════════════════════════════════════════════════════════
              SLIDE 2: WILD SPAWNS, HABITATS & DEBUTS
          ════════════════════════════════════════════════════════════════════════ */}
          {(activePart === 'all' || activePart === 'spawns') && (
            <>
              {displayDebuts.length > 0 && (
                <div className="ei-section">
                  <div className="ei-section-title" style={{ color: '#facc15' }}>
                    <Sparkles size={12} />
                    <span>{t.pokemonDebuts}</span>
                  </div>
                  <div className={`ei-compact-tiles-grid ${debutsGrid.colsClass}`}>
                    {displayDebuts.slice(0, debutsGrid.limit).map((d: any, di: number) => {
                      const norm = normalizeCostumeTarget(
                        getPokeName(d),
                        d?.meta || { dexId: 0, types: [], isDebut: true }
                      );
                      return (
                        <PokemonSummaryTile
                          key={`debut-${di}`}
                          name={norm.displayName}
                          image={d?.image}
                          isShinyAvailable={Boolean(d?.isShinyAvailable || d?.debutKind === 'shiny' || d?.meta?.isShinyDebut)}
                          meta={norm.meta}
                          reasonTag={d?.debutKind === 'shiny' ? 'shiny-debut' : 'debut'}
                          source="debut"
                          variant={debutsGrid.tileVariant}
                          theme="poster"
                          lang={lang}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {habitatEntries.length > 1 ? (
                <div className="ei-section ei-section-habitats">
                  <div className="ei-section-title" style={{ color: theme.accent }}>
                    <Leaf size={12} />
                    <span>{t.habitatSpawns}</span>
                    {habitatEntries.length > habitatGroupsLimit && (
                      <span className="ei-section-more-pill">+{habitatEntries.length - habitatGroupsLimit}</span>
                    )}
                  </div>
                  <div className="ei-habitats-stack">
                    {habitatEntries.slice(0, habitatGroupsLimit).map(([habName, habSpawns], hIdx) => {
                      const habTileVariant: 'medium' | 'compact' =
                        habitatEntries.length === 2 &&
                        displayDebuts.length === 0 &&
                        habSpawns.length <= 3 &&
                        activePart === 'spawns'
                          ? 'medium'
                          : 'compact';
                      const habCols = Math.min(Math.max(habSpawns.length, 1), 4);
                      return (
                        <div key={hIdx} className="ei-habitat-group">
                          <div className="ei-habitat-header" style={{ color: theme.accent }}>
                            <span>📍 {habName}</span>
                            <span style={{ opacity: 0.75, fontSize: '10px' }}>
                              {t.pokemonCountUnit(habSpawns.length)}
                            </span>
                          </div>
                          <div className={`ei-compact-tiles-grid cols-${habCols}`}>
                            {habSpawns.slice(0, 4).map((s: any, i: number) => {
                              const norm = normalizeCostumeTarget(getPokeName(s), s?.meta);
                              return (
                                <PokemonSummaryTile
                                  key={i}
                                  name={norm.displayName}
                                  image={s?.image}
                                  isShinyAvailable={Boolean(s?.isShinyAvailable || s?.canBeShiny)}
                                  meta={norm.meta}
                                  source="wild"
                                  variant={habTileVariant}
                                  theme="poster"
                                  lang={lang}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                displaySpawns.length > 0 && (
                  <div className="ei-section ei-section-spawns">
                    <div className="ei-section-title" style={{ color: theme.accent }}>
                      <Leaf size={12} />
                      <span>{t.featuredSpawns}</span>
                    </div>
                    <div className={`ei-compact-tiles-grid ${singleSpawnsGrid.colsClass}`}>
                      {[...displaySpawns]
                        .sort((a, b) => scoreSpawnForSort(b) - scoreSpawnForSort(a))
                        .slice(0, singleSpawnsGrid.limit)
                        .map((s: any, i: number) => {
                          const norm = normalizeCostumeTarget(getPokeName(s), s?.meta);
                          return (
                            <PokemonSummaryTile
                              key={i}
                              name={norm.displayName}
                              image={s?.image}
                              isShinyAvailable={Boolean(s?.isShinyAvailable || s?.canBeShiny)}
                              meta={norm.meta}
                              source="wild"
                              variant={singleSpawnsGrid.tileVariant}
                              theme="poster"
                              lang={lang}
                            />
                          );
                        })}
                    </div>
                    {displaySpawns.length > singleSpawnsGrid.limit && (
                      <div className="ei-overflow-caption">
                        {sectionLabels.moreCount(displaySpawns.length - singleSpawnsGrid.limit)}
                      </div>
                    )}
                  </div>
                )
              )}
            </>
          )}

          {/* ════════════════════════════════════════════════════════════════════════
              SLIDE 3: MEGA RAIDS & LEGENDARY / SHADOW RAID BOSSES
          ════════════════════════════════════════════════════════════════════════ */}
          {(activePart === 'all' || activePart === 'raids') && (megaRaids.length > 0 || otherRaids.length > 0) && (
            <div className="ei-section ei-section-raids">
              <div className="ei-section-title" style={{ color: '#f87171' }}>
                <Swords size={13} />
                <span>{t.megaRaidsAndBosses}</span>
              </div>

              {megaRaids.length > 0 && (
                <div
                  className={`ei-mega-grid count-${Math.min(megaRaids.length, megaRaidsLimit)} ${otherRaids.length === 0 ? 'mega-only' : ''}`}
                >
                  {megaRaids.slice(0, megaRaidsLimit).map((megaBoss: any, mi: number) => {
                    const bossName = getPokeName(megaBoss);
                    const counters = findRaidCounters(bossName);
                    const types: string[] = megaBoss?.meta?.types?.length
                      ? megaBoss.meta.types
                      : megaBoss?.types?.length
                        ? megaBoss.types
                        : [];
                    const weaknesses: string[] = counters?.weaknesses || megaBoss?.weaknesses || [];
                    const diffInfo = getBossDifficultyInfo(
                      bossName,
                      'mega',
                      megaBoss?.meta?.raidDifficulty?.players || counters?.playersRecommended,
                      counters?.difficultyTier,
                      undefined,
                      lang
                    );
                    const l20 = megaBoss?.meta?.hundoCp?.l20 || counters?.maxCp;
                    const l25 = megaBoss?.meta?.hundoCp?.l25 || counters?.maxBoostedCp;
                    const topCounters: string[] =
                      megaBoss?.meta?.raidDifficulty?.topCounters ||
                      (counters?.advancedCounters || []).slice(0, 2).map((c) => c.split('(')[0].trim());

                    return (
                      <div key={mi} className="ei-mega-card">
                        <div className="ei-mega-header">
                          <div className="ei-mega-avatar-wrap">
                            <EditableImage
                              src={resolveImage(megaBoss?.image, 'raid', bossName)}
                              alt={bossName}
                              onChange={() => {}}
                              isEditing={false}
                              className="ei-mega-avatar"
                              onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, bossName)}
                              pokemonName={bossName}
                            />
                            {megaBoss?.canBeShiny !== false && (
                              <img
                                src="/images/items/shiny-sparkle.svg"
                                alt="Shiny"
                                className="ei-raid-shiny-icon"
                              />
                            )}
                          </div>
                          <div className="ei-mega-info">
                            <span className="ei-mega-name">{getPokemonName(bossName, lang)}</span>
                            <div className="ei-mega-types">
                              {types.map((tp) => (
                                <span key={tp} className="ei-type-chip-inline" title={tp}>
                                  <TypeIcon type={tp} size={11} />
                                  <span>{tp}</span>
                                </span>
                              ))}
                              <span className={`ei-diff-chip tier-${diffInfo.difficultyTier}`}>
                                {diffInfo.recLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        {l20 && (
                          <div className="ei-mega-details-row">
                            <span className="ei-mega-cp-label">{sectionLabels.hundoLabel}:</span>
                            <span className="ei-mega-cp-value gold-hundo-text">
                              L20 {l20} {l25 ? `/ L25 ${l25}` : ''}
                            </span>
                          </div>
                        )}

                        {(weaknesses.length > 0 || topCounters.length > 0) && (
                          <div className="ei-raid-bottom-strip">
                            {weaknesses.length > 0 && (
                              <div className="ei-raid-weak-icons" title={t.weakLabel}>
                                {weaknesses.slice(0, 4).map((w) => (
                                  <TypeIcon key={w} type={w.split(' ')[0]} size={13} />
                                ))}
                              </div>
                            )}
                            {topCounters.length > 0 && (
                              <div className="ei-raid-counter-minis">
                                {topCounters.slice(0, 2).map((cName) => (
                                  <img
                                    key={cName}
                                    src={resolveImage(undefined, 'raid', cName)}
                                    alt={cName}
                                    title={cName}
                                    className="ei-counter-mini-img"
                                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, cName)}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {otherRaids.length > 0 && (
                <div className="ei-other-raids-block" style={{ marginTop: megaRaids.length > 0 ? '8px' : '0' }}>
                  <div className="ei-subsection-label">{t.legendaryOtherRaids}</div>
                  <div className={`ei-compact-tiles-grid ${otherRaidsGrid.colsClass}`}>
                    {otherRaids.slice(0, otherRaidsGrid.limit).map((ob: any, obi: number) => {
                      const norm = normalizeCostumeTarget(getPokeName(ob), ob.meta);
                      return (
                        <PokemonSummaryTile
                          key={obi}
                          name={norm.displayName}
                          image={ob.image}
                          isShinyAvailable={ob.canBeShiny !== false}
                          meta={norm.meta}
                          tierBadge={ob.tier ? `${ob.tier}★`.replace('★★', '★') : '5★'}
                          source="raid"
                          cpContext="raid"
                          variant={otherRaidsGrid.tileVariant}
                          theme="poster"
                          lang={lang}
                        />
                      );
                    })}
                  </div>
                  {otherRaids.length > otherRaidsGrid.limit && (
                    <div className="ei-overflow-caption">
                      {sectionLabels.moreCount(otherRaids.length - otherRaidsGrid.limit)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ════════════════════════════════════════════════════════════════════════
              SLIDE 4: FEATURED ATTACKS, EGG POOLS & FIELD RESEARCH
          ════════════════════════════════════════════════════════════════════════ */}
          {(activePart === 'all' || activePart === 'research') && (
            <>
              {/* Featured Attacks (Sprite + Move Type Icon + Acquisition Chip — ZERO prose!) */}
              {displayFeaturedAttacks.length > 0 && (
                <div className="ei-section ei-section-attacks">
                  <div className="ei-section-title" style={{ color: '#ec4899' }}>
                    <Zap size={12} />
                    <span>{t.featuredEvolutionAttacks}</span>
                    {displayFeaturedAttacks.length > attacksLimit && (
                      <span className="ei-section-more-pill">+{displayFeaturedAttacks.length - attacksLimit}</span>
                    )}
                  </div>
                  <div
                    className={`ei-attacks-grid count-${Math.min(displayFeaturedAttacks.length, attacksLimit)}`}
                  >
                    {displayFeaturedAttacks.slice(0, attacksLimit).map((att: any, ai: number) => {
                      const pName = att.pokemonName || '';
                      const pokeLabel = getPokemonName(pName, lang) || pName;
                      const acqKey = (att.acquisition || (att.isEliteMove ? 'tm' : 'evolve')) as
                        | 'evolve'
                        | 'catch'
                        | 'super-max'
                        | 'tm';
                      const acqLabel = ACQUISITION_LABELS[acqKey]?.[lang] || acqKey;
                      return (
                        <div key={ai} className="ei-attack-card">
                          <img
                            src={resolveImage(att.pokemonImage, 'event', pName)}
                            alt={pokeLabel}
                            className="ei-attack-sprite"
                            onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, pName)}
                          />
                          <div className="ei-attack-info">
                            <span className="ei-attack-poke">{pokeLabel}</span>
                            <span className="ei-attack-move">
                              {att.moveType && <TypeIcon type={att.moveType} size={11} />}
                              <span>{att.moveName}</span>
                            </span>
                          </div>
                          <span className={`ei-acq-chip acq-${acqKey}`}>{acqLabel}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Egg Pools with Incubator SVG */}
              {displayEggs.length > 0 && (
                <div className="ei-section ei-section-eggs">
                  <div className="ei-section-title" style={{ color: '#fb923c' }}>
                    <img src="/images/items/super-incubator.svg" alt="" className="ei-section-svg" />
                    <span>{t.eggHatchPools}</span>
                    {displayEggs.length > eggGroupsLimit && (
                      <span className="ei-section-more-pill">+{displayEggs.length - eggGroupsLimit}</span>
                    )}
                  </div>
                  {displayEggs.slice(0, eggGroupsLimit).map((egg: any, ei: number) => {
                    const dist =
                      typeof egg?.distance === 'string'
                        ? egg.distance
                        : getLocalizedText(egg?.distance, lang);
                    const eggContents: any[] = Array.isArray(egg?.contents) ? egg.contents : [];
                    const eggGrid =
                      activePart === 'research' && researchSectionCount === 1 && displayEggs.length === 1
                        ? getAdaptiveTileGrid(eggContents.length, 12, true)
                        : {
                            colsClass: `cols-${Math.min(Math.max(eggContents.length, 1), 4)}`,
                            tileVariant: (slideDensity === 'sparse' && eggContents.length <= 3 && activePart === 'research'
                              ? 'medium'
                              : 'compact') as 'hero' | 'medium' | 'compact',
                            limit: activePart === 'research' && researchSectionCount === 1 ? 8 : 4,
                          };
                    return (
                      <div key={ei} className="ei-egg-group">
                        <div className="ei-egg-label" style={{ color: '#fb923c' }}>
                          <img src="/images/items/egg-badge.svg" alt="" className="ei-egg-mini-svg" />
                          <span>{dist}</span>
                        </div>
                        <div className={`ei-compact-tiles-grid ${eggGrid.colsClass}`}>
                          {eggContents.slice(0, eggGrid.limit).map((p: any, pi: number) => {
                            const norm = normalizeCostumeTarget(getPokeName(p), p?.meta);
                            return (
                              <PokemonSummaryTile
                                key={pi}
                                name={norm.displayName}
                                image={p?.image}
                                isShinyAvailable={Boolean(p?.isShinyAvailable || p?.canBeShiny)}
                                meta={norm.meta}
                                source="egg"
                                cpContext="egg"
                                variant={eggGrid.tileVariant}
                                theme="poster"
                                lang={lang}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Field Research with Reward Sprites / Local Item SVGs + L15 Hundo CP */}
              {displayResearch.length > 0 && (
                <div className="ei-section ei-section-research">
                  <div className="ei-section-title" style={{ color: theme.accent }}>
                    <Search size={12} />
                    <span>{t.fieldResearchTasks}</span>
                    {displayResearch.length > researchTasksLimit && (
                      <span className="ei-section-more-pill">+{displayResearch.length - researchTasksLimit}</span>
                    )}
                  </div>
                  <div className="ei-research-list">
                    {displayResearch.slice(0, researchTasksLimit).map((r: any, ri: number) => {
                      const taskText = getLocalizedText(r?.task || r?.text || r, lang);
                      const rewardItems: SpecialEventResearchRewardItem[] = Array.isArray(r?.rewardItems)
                        ? r.rewardItems
                        : [];
                      const rewardText = r?.reward ? getLocalizedText(r.reward?.text || r.reward, lang) : '';

                      return (
                        <div key={ri} className="ei-research-row" style={{ borderColor: `${theme.accent}30` }}>
                          <span className="ei-research-task">{taskText}</span>
                          {rewardItems.length > 0 ? (
                            <div className="ei-research-rewards-strip">
                              {rewardItems.slice(0, 3).map((item, idx) => (
                                <span key={idx} className="ei-reward-chip">
                                  <img
                                    src={
                                      item.kind === 'item'
                                        ? item.image
                                        : resolveImage(item.image, 'event', item.name)
                                    }
                                    alt={item.name}
                                    className="ei-reward-chip-img"
                                    onError={(e) =>
                                      handlePokemonImageError(e.target as HTMLImageElement, item.name)
                                    }
                                  />
                                  <span className="ei-reward-chip-name">
                                    {item.kind === 'pokemon'
                                      ? getPokemonName(normalizeCostumeTarget(item.name).displayName, lang)
                                      : item.name}
                                  </span>
                                  {item.isShinyAvailable && (
                                    <img
                                      src="/images/items/shiny-sparkle.svg"
                                      alt="Shiny"
                                      className="ei-reward-shiny-svg"
                                    />
                                  )}
                                  {item.l15MaxCp && (
                                    <span className="ei-reward-cp gold-hundo-text">
                                      L15 {item.l15MaxCp}
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          ) : (
                            rewardText && (
                              <div className="ei-research-rewards-strip">
                                <span className="ei-reward-chip">
                                  {r.image && (
                                    <img
                                      src={resolveImage(r.image, 'event', rewardText)}
                                      alt=""
                                      className="ei-reward-chip-img"
                                      onError={(e) =>
                                        handlePokemonImageError(e.target as HTMLImageElement, rewardText)
                                      }
                                    />
                                  )}
                                  <span className="ei-reward-chip-name">{rewardText}</span>
                                </span>
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
            </>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="ei-footer">
          <div className="ei-footer-brand" style={{ color: theme.accent }}>
            <ShieldCheck size={14} />
            <span>
              <EditableText
                value={editor.getTextOverride('footerBrand', 'pogoevents.app')}
                onChange={(v) => editor.setTextOverride('footerBrand', v)}
                isEditing={isEditing}
              />
            </span>
          </div>
          <div className="ei-footer-tip">
            <EditableText
              value={editor.getTextOverride('footerTip', t.footerTip)}
              onChange={(v) => editor.setTextOverride('footerTip', v)}
              isEditing={isEditing}
            />
          </div>
        </div>
      </div>

      {/* ── Action Buttons Row ── */}
      <div className="ei-actions-row" style={{ marginTop: '12px' }}>
        {(isExtensive || hasDaySchedules) && (
          <button
            type="button"
            className="ei-download-secondary-btn"
            onClick={handleDownloadAllParts}
            disabled={isExporting || isBulkExporting}
          >
            <FolderArchive size={16} />
            <span>{t.downloadAllParts}</span>
          </button>
        )}

        <button
          type="button"
          className={`ei-download-btn ${exportSuccess ? 'success' : ''}`}
          onClick={handleDownloadCurrent}
          disabled={isExporting || isBulkExporting}
          style={{
            background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent}cc)`,
            boxShadow: `0 4px 14px ${theme.accentGlow}`,
          }}
        >
          {exportSuccess ? (
            <>
              <Check size={17} />
              {t.saved}
            </>
          ) : isExporting || isBulkExporting ? (
            <>
              <div className="ei-btn-spinner" />
              {t.generating}
            </>
          ) : (
            <>
              <Download size={17} />
              {activeDaySchedule
                ? t.downloadPart(activeDayLabel)
                : isExtensive && activePart !== 'all'
                  ? t.downloadPart(t.partShortLabels[activePart])
                  : t.downloadInfographic}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
