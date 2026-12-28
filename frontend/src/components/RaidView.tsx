'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import './RaidView.css';
import { translations } from '../data/translations';
import type { Language } from '../data/translations';
import { TypeBadge } from './EventCard';
import { getPokemonName } from '../utils/pokemonTranslator';
import type { EventData } from './EventCard';
import { apiFetch } from '../config';
import { Sparkles, Trophy, ChevronRight, Swords, Clock, Zap } from 'lucide-react';
import { CounterItem, WeatherIcon } from './CounterItem';
import { getPokemonHubRating, getEvolutionInfo } from '../data/hubRatings';
import { findRaidCounters, raidCountersDb } from '../data/raidCounters';
import { resolveImage, handlePokemonImageError, MEGA_ICON_URL, PRIMAL_ICON_URL, handleMegaIconError, handlePrimalIconError } from '../utils/imageResolver';
import { ShadowIcon } from './icons/StatusIcons';
const DirectRaidFilterBox = dynamic(
  () => import('./DirectRaidFilterBox').then((m) => ({ default: m.DirectRaidFilterBox })),
  { ssr: false }
);
import { RaidDifficultyBox } from './RaidDifficultyBox';
import { detectUserRegion, isPokemonInUserRegion } from '../utils/regionalHelper';
import {
  normalizeRaidTier,
  sortRaidBossesDescending,
  getRaidFilterBucket,
  filterActiveMaxBattles,
  filterActiveRaidBosses,
  getNextRaidBoundaryMs,
  formatMaxCpRange,
  type RaidTier,
  type RaidFilterBucket,
  type MaxBattleBoss,
} from '../utils/raidTierUtils';

export { normalizeRaidTier };
export type { RaidTier, MaxBattleBoss };

const MegaIcon: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => (
  <img
    src={MEGA_ICON_URL}
    alt="Mega"
    className={className}
    style={{
      width: '18px',
      height: '18px',
      objectFit: 'contain',
      display: 'inline-block',
      verticalAlign: 'middle',
      ...style
    }}
    onError={(e) => handleMegaIconError(e.target as HTMLImageElement)}
  />
);

const PrimalIcon: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => (
  <img
    src={PRIMAL_ICON_URL}
    alt="Primal"
    className={className}
    style={{
      width: '18px',
      height: '18px',
      objectFit: 'contain',
      display: 'inline-block',
      verticalAlign: 'middle',
      ...style
    }}
    onError={(e) => handlePrimalIconError(e.target as HTMLImageElement)}
  />
);

const HubRatingBadge: React.FC<{ rating: string; lang: Language }> = ({ rating, lang }) => {
  if (!rating) return null;
  
  const getRatingColor = (r: string) => {
    const rLower = r.toLowerCase();
    if (rLower === 's') return { bg: '#eab308', color: '#0c0d12' }; // Gold
    if (rLower.startsWith('a+')) return { bg: '#10b981', color: '#ffffff' }; // Emerald / Bright Green
    if (rLower.startsWith('a')) return { bg: '#22c55e', color: '#0c0d12' }; // Green
    if (rLower.startsWith('b')) return { bg: '#3b82f6', color: '#ffffff' }; // Blue
    return { bg: '#9ca3af', color: '#0c0d12' }; // Gray
  };
  
  const colors = getRatingColor(rating);
  
  return (
    <span 
      className="hub-rating-badge"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '3px',
        padding: '2px 6px',
        fontSize: '0.65rem',
        fontWeight: 800,
        borderRadius: '4px',
        backgroundColor: colors.bg,
        color: colors.color,
        boxShadow: '0 1px 2px rgba(0,0,0,0.15)'
      }}
    >
      <Trophy size={10} fill="currentColor" stroke="none" />
      {lang === 'ja' ? `${rating}ランク` : `${rating} Tier`}
    </span>
  );
};

interface RaidViewProps {
  events?: EventData[]; // Left for compatibility
  lang: Language;
  initialBosses?: RaidBoss[];
  initialMaxBosses?: MaxBattleBoss[];
  initialExpandedBoss?: string;
  onOpenFilterGenerator?: (bossName?: string) => void;
  onOpenGuide?: (slug: string) => void;
}

export interface RaidBoss {
  name: string;
  tier: RaidTier;
  image: string;
  canBeShiny: boolean;
  cpRange?: string;
  boostedCpRange?: string;
  weatherBoosts?: string[];
  types?: string[];
  startTime?: string;
  endTime?: string;
  eventID?: string;
  eventName?: string;
  rotationSource?: string;
  counters?: {
    bossName: string;
    weaknesses: string[];
    megaCounters: string[];
    advancedCounters: string[];
    budgetCounters: string[];
    minCp: number;
    maxCp: number;
    minBoostedCp: number;
    maxBoostedCp: number;
    weatherBoosts: string[];
  } | null;
}

const DEFAULT_FALLBACK_BOSS_SPECS: Array<{ key: string; name: string; tier: RaidBoss['tier'] }> = [
  { key: 'mega rayquaza', name: 'Mega Rayquaza', tier: '6' },
  { key: 'zekrom', name: 'Zekrom', tier: '5' },
  { key: 'reshiram', name: 'Reshiram', tier: '5' },
  { key: 'necrozma', name: 'Necrozma', tier: '5' },
  { key: 'rayquaza', name: 'Rayquaza', tier: '5' },
  { key: 'mewtwo', name: 'Mewtwo', tier: '5' },
  { key: 'kyurem', name: 'Kyurem', tier: '5' },
  { key: 'groudon', name: 'Groudon', tier: '5' },
  { key: 'kyogre', name: 'Kyogre', tier: '5' },
  { key: 'dialga', name: 'Dialga', tier: '5' },
  { key: 'palkia', name: 'Palkia', tier: '5' },
  { key: 'giratina', name: 'Giratina', tier: '5' },
  { key: 'zacian', name: 'Zacian', tier: '5' },
  { key: 'zamazenta', name: 'Zamazenta', tier: '5' },
  { key: 'shadow mewtwo', name: 'Shadow Mewtwo', tier: 'shadow-5' },
  { key: 'shadow raikou', name: 'Shadow Raikou', tier: 'shadow-5' },
  { key: 'mega lucario', name: 'Mega Lucario', tier: 'mega' },
  { key: 'mega tyranitar', name: 'Mega Tyranitar', tier: 'mega' },
  { key: 'mega garchomp', name: 'Mega Garchomp', tier: 'mega' },
  { key: 'mega gardevoir', name: 'Mega Gardevoir', tier: 'mega' },
  { key: 'mega charizard y', name: 'Mega Charizard Y', tier: 'mega' },
  { key: 'turtonator', name: 'Turtonator', tier: '3' },
  { key: 'drampa', name: 'Drampa', tier: '3' },
  { key: 'rockruff', name: 'Rockruff', tier: '1' },
  { key: 'frigibax', name: 'Frigibax', tier: '1' },
  { key: 'jangmo-o', name: 'Jangmo-o', tier: '1' },
  { key: 'shinx', name: 'Shinx', tier: '1' },
  { key: 'timburr', name: 'Timburr', tier: '1' },
];

export function buildFallbackRaidBosses(): RaidBoss[] {
  return sortRaidBossesDescending(
    DEFAULT_FALLBACK_BOSS_SPECS.map((spec) => {
      const counters = raidCountersDb[spec.key] || findRaidCounters(spec.name);
      return {
        name: spec.name,
        tier: spec.tier,
        image: resolveImage(undefined, 'raid', spec.name),
        canBeShiny: true,
        cpRange: counters ? `${counters.minCp} - ${counters.maxCp}` : undefined,
        boostedCpRange: counters ? `${counters.minBoostedCp} - ${counters.maxBoostedCp}` : undefined,
        weatherBoosts: counters?.weatherBoosts,
        counters,
      };
    })
  );
}

export interface RegionalInfo {
  regionCode: 'EMEA' | 'Americas' | 'Asia' | 'North' | 'South';
  label: Record<Language, string>;
  shortLabel: Record<Language, string>;
}

export const REGIONAL_POKEMON: Record<string, RegionalInfo> = {
  'uxie': {
    regionCode: 'Asia',
    label: {
      cs: '🌏 Asie & Pacifik',
      en: '🌏 Asia-Pacific',
      ja: '🌏 アジア太平洋',
      ru: '🌏 Азия и Тихий океан',
    },
    shortLabel: {
      cs: '🌏 Asie & Pacifik',
      en: '🌏 Asia-Pacific',
      ja: '🌏 アジア',
      ru: '🌏 Азия',
    },
  },
  'mesprit': {
    regionCode: 'EMEA',
    label: {
      cs: '🇪🇺 Evropa, Blízký východ, Afrika & Indie',
      en: '🇪🇺 Europe, Middle East, Africa & India (EMEA)',
      ja: '🇪🇺 欧州・中東・アフリカ・インド',
      ru: '🇪🇺 Европа, Ближний Восток, Африка и Индия (EMEA)',
    },
    shortLabel: {
      cs: '🇪🇺 Evropa & EMEA',
      en: '🇪🇺 Europe / EMEA',
      ja: '🇪🇺 欧州・EMEA',
      ru: '🇪🇺 Европа / EMEA',
    },
  },
  'azelf': {
    regionCode: 'Americas',
    label: {
      cs: '🌎 Amerika & Grónsko',
      en: '🌎 Americas & Greenland',
      ja: '🌎 南北アメリカ・グリーンランド',
      ru: '🌎 Америка и Гренландия',
    },
    shortLabel: {
      cs: '🌎 Amerika',
      en: '🌎 Americas',
      ja: '🌎 アメリカ',
      ru: '🌎 Америка',
    },
  },
  'kartana': {
    regionCode: 'North',
    label: {
      cs: '🧭 Severní polokoule',
      en: '🧭 Northern Hemisphere',
      ja: '🧭 北半球',
      ru: '🧭 Северное полушарие',
    },
    shortLabel: {
      cs: '🧭 Severní polokoule',
      en: '🧭 Northern Hemisphere',
      ja: '🧭 北半球',
      ru: '🧭 Северное полушарие',
    },
  },
  'celesteela': {
    regionCode: 'South',
    label: {
      cs: '🧭 Jižní polokoule',
      en: '🧭 Southern Hemisphere',
      ja: '🧭 南半球',
      ru: '🧭 Южное полушарие',
    },
    shortLabel: {
      cs: '🧭 Jižní polokoule',
      en: '🧭 Southern Hemisphere',
      ja: '🧭 南半球',
      ru: '🧭 Южное полушарие',
    },
  },
};

type FilterTier = 'all' | RaidFilterBucket | 'max';

const RAID_VIEW_COPY: Record<
  Language,
  {
    allPill: string;
    sixStarPill: string;
    fourMegaPill: string;
    maxPill: string;
    maxColumnTitle: string;
    maxColumnSubtitle: string;
    liveNow: string;
    viewEvent: string;
    noBosses: string;
    loading: string;
    noCounters: string;
    shinyToggleTitle: string;
    shinyLabel: string;
  }
> = {
  cs: {
    allPill: 'Vše',
    sixStarPill: '6★ / Primal',
    fourMegaPill: '4★ / Mega',
    maxPill: 'Max',
    maxColumnTitle: 'Dynamax / Gigantamax',
    maxColumnSubtitle: 'Právě probíhající speciální Max souboje',
    liveNow: 'PRÁVĚ AKTIVNÍ',
    viewEvent: 'Detail eventu',
    noBosses: 'Žádní aktivní bossové v této kategorii.',
    loading: 'Načítání raidů ze serveru...',
    noCounters: 'Doporučené counters a CP pro tohoto bossa momentálně nejsou k dispozici.',
    shinyToggleTitle: 'Přepnout Shiny náhled',
    shinyLabel: 'Shiny',
  },
  en: {
    allPill: 'All',
    sixStarPill: '6★ / Primal',
    fourMegaPill: '4★ / Mega',
    maxPill: 'Max',
    maxColumnTitle: 'Dynamax / Gigantamax',
    maxColumnSubtitle: 'Special Max Battles active right now',
    liveNow: 'LIVE NOW',
    viewEvent: 'Event details',
    noBosses: 'No active bosses in this category.',
    loading: 'Loading raids from server...',
    noCounters: 'Recommended counters and CP for this boss are currently unavailable.',
    shinyToggleTitle: 'Toggle Shiny preview',
    shinyLabel: 'Shiny',
  },
  ja: {
    allPill: 'すべて',
    sixStarPill: '6★ / ゲンシ',
    fourMegaPill: '4★ / メガ',
    maxPill: 'マックス',
    maxColumnTitle: 'ダイマックス / キョダイマックス',
    maxColumnSubtitle: '現在開催中のスペシャルマックスバトル',
    liveNow: '開催中',
    viewEvent: 'イベント詳細',
    noBosses: 'このカテゴリのレイドはありません。',
    loading: 'サーバーからレイド情報を読み込み中...',
    noCounters: 'このボスの対策ポケモンとCP情報は現在利用できません。',
    shinyToggleTitle: '色違いプレビュー切替',
    shinyLabel: '色違い',
  },
  ru: {
    allPill: 'Все',
    sixStarPill: '6★ / Праймал',
    fourMegaPill: '4★ / Мега',
    maxPill: 'Макс',
    maxColumnTitle: 'Динамакс / Гигантамакс',
    maxColumnSubtitle: 'Специальные Макс-битвы, активные прямо сейчас',
    liveNow: 'АКТИВНО СЕЙЧАС',
    viewEvent: 'Детали события',
    noBosses: 'В этой категории нет активных боссов.',
    loading: 'Загрузка рейдов с сервера...',
    noCounters: 'Рекомендуемые контр-покемоны и CP для этого босса сейчас недоступны.',
    shinyToggleTitle: 'Переключить Шайни вид',
    shinyLabel: 'Шайни',
  },
};

function getLocalizedMaxBossName(boss: MaxBattleBoss, lang: Language): string {
  if (boss.localizedName && typeof boss.localizedName === 'object') {
    const localized = boss.localizedName[lang];
    if (localized && localized.trim()) return localized;
  } else if (typeof boss.localizedName === 'string' && boss.localizedName.trim() && lang === 'en') {
    return boss.localizedName.trim();
  }
  return getPokemonName(boss.name, lang);
}

function formatMaxMpCost(mpCost: number | string): string {
  if (typeof mpCost === 'number' && Number.isFinite(mpCost)) {
    return `${mpCost} MP`;
  }
  const str = String(mpCost || '').trim();
  if (!str) return '400 MP';
  return /mp$/i.test(str) ? str : `${str} MP`;
}

function formatMaxCountdown(endIso: string, nowMs: number, lang: Language): string {
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(endMs)) return '';
  const diffMs = Math.max(0, endMs - nowMs);
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let remaining = '';
  if (days > 0) {
    remaining =
      lang === 'ja'
        ? `${days}日${hours > 0 ? `${hours}時間` : ''}`
        : lang === 'ru'
        ? `${days}д ${hours}ч`
        : `${days}d ${hours}h`;
  } else if (hours > 0) {
    remaining =
      lang === 'ja'
        ? `${hours}時間${minutes > 0 ? `${minutes}分` : ''}`
        : lang === 'ru'
        ? `${hours}ч ${minutes}м`
        : `${hours}h ${minutes}m`;
  } else {
    remaining =
      lang === 'ja'
        ? `${minutes}分`
        : lang === 'ru'
        ? `${minutes}м`
        : `${minutes}m`;
  }

  const localeMap: Record<Language, string> = {
    cs: 'cs-CZ',
    en: 'en-US',
    ja: 'ja-JP',
    ru: 'ru-RU',
  };
  let endTimeLabel = '';
  try {
    endTimeLabel = new Date(endMs).toLocaleTimeString(localeMap[lang] || 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    endTimeLabel = '';
  }

  if (lang === 'cs') return endTimeLabel ? `Končí za ${remaining} (do ${endTimeLabel})` : `Končí za ${remaining}`;
  if (lang === 'ja') return endTimeLabel ? `残り ${remaining} (${endTimeLabel}まで)` : `残り ${remaining}`;
  if (lang === 'ru') return endTimeLabel ? `До конца ${remaining} (до ${endTimeLabel})` : `До конца ${remaining}`;
  return endTimeLabel ? `Ends in ${remaining} (until ${endTimeLabel})` : `Ends in ${remaining}`;
}

function formatRaidShortCountdown(endIso: string, nowMs: number, lang: Language): string {
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(endMs) || endMs <= nowMs) return '';
  const diffMs = endMs - nowMs;
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let remaining = '';
  if (days > 0) {
    remaining =
      lang === 'ja'
        ? `${days}日${hours > 0 ? `${hours}時間` : ''}`
        : lang === 'ru'
        ? `${days}д ${hours}ч`
        : `${days}d ${hours}h`;
  } else if (hours > 0) {
    remaining =
      lang === 'ja'
        ? `${hours}時間${minutes > 0 ? `${minutes}分` : ''}`
        : lang === 'ru'
        ? `${hours}ч ${minutes}м`
        : `${hours}h ${minutes}m`;
  } else {
    remaining =
      lang === 'ja'
        ? `${minutes}分`
        : lang === 'ru'
        ? `${minutes}м`
        : `${minutes}m`;
  }

  if (lang === 'cs') return `Končí za ${remaining}`;
  if (lang === 'ja') return `残り ${remaining}`;
  if (lang === 'ru') return `До конца ${remaining}`;
  return `Ends in ${remaining}`;
}

function getTierStyleKey(tier: RaidTier): string {
  if (tier === '6' || tier === 'super-mega' || tier === 'primal') return '6';
  if (tier.startsWith('shadow')) return 'shadow';
  return tier;
}

export function normalizeRaidBoss(raw: any): RaidBoss {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const tier = normalizeRaidTier(raw.tier, name);

  // CP Range extraction
  let cpRange: string | undefined = raw.cpRange;
  if (!cpRange && raw.combatPower?.normal) {
    const { min, max } = raw.combatPower.normal;
    cpRange = min === max ? `${min}` : `${min} - ${max}`;
  }

  // Boosted CP Range extraction
  let boostedCpRange: string | undefined = raw.boostedCpRange;
  if (!boostedCpRange && raw.combatPower?.boosted) {
    const { min, max } = raw.combatPower.boosted;
    boostedCpRange = min === max ? `${min}` : `${min} - ${max}`;
  }

  // Weather boosts
  let weatherBoosts: string[] | undefined = Array.isArray(raw.weatherBoosts) ? raw.weatherBoosts : undefined;
  if (!weatherBoosts && Array.isArray(raw.boostedWeather)) {
    weatherBoosts = raw.boostedWeather.map((w: any) => typeof w === 'string' ? w : w?.name).filter(Boolean);
  }

  // Types
  let types: string[] | undefined = Array.isArray(raw.types)
    ? raw.types.map((t: any) => typeof t === 'string' ? t : t?.name).filter(Boolean)
    : undefined;

  // Counters
  const counters = raw.counters || findRaidCounters(name);

  // Image
  const image = raw.image || resolveImage(undefined, 'raid', name);

  return {
    name,
    tier,
    image,
    canBeShiny: Boolean(raw.canBeShiny),
    cpRange,
    boostedCpRange,
    weatherBoosts: weatherBoosts && weatherBoosts.length > 0 ? weatherBoosts : undefined,
    types: types && types.length > 0 ? types : undefined,
    ...(typeof raw.startTime === 'string' && raw.startTime ? { startTime: raw.startTime } : {}),
    ...(typeof raw.endTime === 'string' && raw.endTime ? { endTime: raw.endTime } : {}),
    ...(typeof raw.eventID === 'string' && raw.eventID ? { eventID: raw.eventID } : {}),
    ...(typeof raw.eventName === 'string' && raw.eventName ? { eventName: raw.eventName } : {}),
    ...(typeof raw.rotationSource === 'string' && raw.rotationSource ? { rotationSource: raw.rotationSource } : {}),
    counters,
  };
}

export const RaidView: React.FC<RaidViewProps> = ({ lang, initialBosses, initialMaxBosses, initialExpandedBoss, onOpenFilterGenerator, onOpenGuide }) => {
  const initialResolvedBosses = React.useMemo(() => {
    const baseRaw = (initialBosses && initialBosses.length > 0) ? initialBosses : buildFallbackRaidBosses();
    const base = sortRaidBossesDescending(baseRaw.map(normalizeRaidBoss));
    if (initialExpandedBoss) {
      const cleanTarget = initialExpandedBoss.toLowerCase().trim();
      const exists = base.some(b => b.name.toLowerCase() === cleanTarget || b.name.toLowerCase().includes(cleanTarget));
      if (!exists) {
        const counters = findRaidCounters(initialExpandedBoss);
        const tier = normalizeRaidTier(undefined, initialExpandedBoss);
        return sortRaidBossesDescending([
          {
            name: initialExpandedBoss,
            tier,
            image: resolveImage(undefined, 'raid', initialExpandedBoss),
            canBeShiny: true,
            cpRange: counters ? `${counters.minCp} - ${counters.maxCp}` : undefined,
            boostedCpRange: counters ? `${counters.minBoostedCp} - ${counters.maxBoostedCp}` : undefined,
            weatherBoosts: counters?.weatherBoosts,
            counters,
          },
          ...base,
        ]);
      }
    }
    return base;
  }, [initialBosses, initialExpandedBoss]);

  const initialMatchedBossName = React.useMemo(() => {
    if (!initialExpandedBoss) return null;
    const cleanTarget = initialExpandedBoss.toLowerCase().trim();
    const match = initialResolvedBosses.find(
      b => b.name.toLowerCase() === cleanTarget || b.name.toLowerCase().includes(cleanTarget)
    );
    return match ? match.name : initialExpandedBoss;
  }, [initialExpandedBoss, initialResolvedBosses]);

  const [activeFilter, setActiveFilter] = useState<FilterTier>('all');
  const [expandedBoss, setExpandedBoss] = useState<string | null>(initialMatchedBossName);
  const [inlineBossName, setInlineBossName] = useState<string | null>(initialMatchedBossName);
  const [shinyBosses, setShinyBosses] = useState<Set<string>>(new Set());

  const toggleShinyBoss = (bossName: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setShinyBosses(prev => {
      const next = new Set(prev);
      if (next.has(bossName)) {
        next.delete(bossName);
      } else {
        next.add(bossName);
      }
      return next;
    });
  };
  const [bosses, setBosses] = useState<RaidBoss[]>(initialResolvedBosses);
  const [maxBosses, setMaxBosses] = useState<MaxBattleBoss[]>(Array.isArray(initialMaxBosses) ? initialMaxBosses : []);
  const [clientNowMs, setClientNowMs] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const t = translations[lang] || translations.cs;
  const copy = RAID_VIEW_COPY[lang] || RAID_VIEW_COPY.en;

  useEffect(() => {
    let isMounted = true;

    // Initialize client timestamp strictly client-side (avoids SSR/SSG hydration mismatch)
    // and tick every 30s so Raid Bosses & Max Battles appear/disappear live without a rebuild
    setClientNowMs(Date.now());
    const liveClockInterval = setInterval(() => {
      if (isMounted) setClientNowMs(Date.now());
    }, 30 * 1000);

    const fetchRaids = async (forceNoCache: boolean = false) => {
      setError(null);
      try {
        const url = `/api/raids${forceNoCache ? '?nocache=true' : ''}`;
        const response = await apiFetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error('Failed to fetch raids');
        const data = await response.json();
        if (isMounted && Array.isArray(data) && data.length > 0) {
          const normalizedData = sortRaidBossesDescending(data.map(normalizeRaidBoss));
          if (initialExpandedBoss) {
            const cleanTarget = initialExpandedBoss.toLowerCase().trim();
            const exists = normalizedData.some((b: RaidBoss) => b.name.toLowerCase() === cleanTarget || b.name.toLowerCase().includes(cleanTarget));
            if (!exists) {
              const targetEntry = initialResolvedBosses.find(b => b.name.toLowerCase().includes(cleanTarget));
              if (targetEntry) {
                setBosses(sortRaidBossesDescending([targetEntry, ...normalizedData]));
                return;
              }
            }
          }
          setBosses(normalizedData);
        }
      } catch (err) {
        console.error('Failed to load raids from backend:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    const fetchMaxBattles = async (forceNoCache: boolean = false) => {
      try {
        const url = `/api/max-battles${forceNoCache ? '?nocache=true' : ''}`;
        const response = await apiFetch(url, { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        const list = Array.isArray(data) ? data : data?.maxBattles || data?.bosses || data?.data;
        if (isMounted && Array.isArray(list)) {
          setMaxBosses(list as MaxBattleBoss[]);
          setClientNowMs(Date.now());
        }
      } catch {
        // Silent fallback: scheduled initialMaxBosses (if any) remain intact
      }
    };

    fetchRaids();
    fetchMaxBattles();

    const FOCUS_REFRESH_COOLDOWN_MS = 60 * 1000;
    let lastFocusFetchAt = Date.now();

    const handleFocus = () => {
      const now = Date.now();
      setClientNowMs(now);
      if (now - lastFocusFetchAt < FOCUS_REFRESH_COOLDOWN_MS) {
        return;
      }
      lastFocusFetchAt = now;
      fetchRaids(true);
      fetchMaxBattles(true);
    };
    window.addEventListener('focus', handleFocus);

    const interval = setInterval(() => {
      lastFocusFetchAt = Date.now();
      fetchRaids(true);
      fetchMaxBattles(true);
    }, 10 * 60 * 1000);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
      clearInterval(liveClockInterval);
    };
  }, [initialExpandedBoss, initialResolvedBosses]);

  const getTierLabel = (tier: RaidTier | string) => {
    switch (tier) {
      case '6': return '6★ Raid';
      case 'super-mega': return 'Super Mega 6★';
      case 'primal': return 'Primal 6★';
      case '5': return '5★ Raid';
      case 'shadow-5': return 'Shadow 5★';
      case '4': return '4★ Raid';
      case 'mega': return 'Mega Raid';
      case '3': return '3★ Raid';
      case 'shadow-3': return 'Shadow 3★';
      case '1': return '1★ Raid';
      case 'shadow-1': return 'Shadow 1★';
      default: return 'Raid';
    }
  };

  const userRegion = React.useMemo(() => detectUserRegion(), []);

  // Deduplicate, split composite boss names, and sort strictly descending (6★ → 5★ → Shadow 5★ → 4★/Mega → 3★ → Shadow 3★ → 1★ → Shadow 1★)
  const processedBosses = React.useMemo(() => {
    const list: RaidBoss[] = [];
    const seen = new Set<string>();

    for (const b of bosses) {
      const normalizedB = normalizeRaidBoss(b);
      const subNames = normalizedB.name.split(/,|\sand\s|&/i).map(s => s.trim()).filter(Boolean);
      for (const name of subNames) {
        const normTier = normalizeRaidTier(normalizedB.tier, name);
        const key = `${name.toLowerCase()}-${normTier}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ ...normalizedB, name, tier: normTier });
        }
      }
    }
    return sortRaidBossesDescending(list);
  }, [bosses]);

  const regionFilteredBosses = React.useMemo(() => {
    const inRegion = processedBosses.filter((boss) => isPokemonInUserRegion(boss.name, userRegion));
    if (clientNowMs === null) return inRegion;
    return filterActiveRaidBosses(inRegion, clientNowMs, initialExpandedBoss);
  }, [processedBosses, userRegion, clientNowMs, initialExpandedBoss]);

  // Arm a precision client-side boundary timer so when an active raid boss expires,
  // the page automatically refetches /api/raids and shows the next rotation without reload.
  useEffect(() => {
    if (clientNowMs === null) return;
    const nextBoundaryMs = getNextRaidBoundaryMs(bosses, clientNowMs);
    if (nextBoundaryMs === null) return;
    const delayMs = nextBoundaryMs - Date.now() + 2500;
    if (delayMs <= 0 || delayMs > 6 * 60 * 60 * 1000) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      setClientNowMs(Date.now());
      try {
        const res = await apiFetch('/api/raids', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setBosses(sortRaidBossesDescending(data.map(normalizeRaidBoss)));
        }
      } catch {
        // Silent retry on next periodic refresh
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [bosses, clientNowMs]);

  const hasSixStarBosses = React.useMemo(
    () => regionFilteredBosses.some((boss) => getRaidFilterBucket(boss) === '6'),
    [regionFilteredBosses]
  );

  const activeMaxBosses = React.useMemo(() => {
    if (clientNowMs === null) return [];
    return filterActiveMaxBattles(maxBosses, clientNowMs);
  }, [maxBosses, clientNowMs]);

  const hasActiveMaxBosses = activeMaxBosses.length > 0;

  // Reset conditional filter pills back to 'all' if those categories disappear live
  useEffect(() => {
    if (activeFilter === 'max' && !hasActiveMaxBosses) {
      setActiveFilter('all');
    } else if (activeFilter === '6' && !hasSixStarBosses) {
      setActiveFilter('all');
    }
  }, [activeFilter, hasActiveMaxBosses, hasSixStarBosses]);

  const filteredBosses = React.useMemo(() => {
    if (activeFilter === 'max') return [];
    if (activeFilter === 'all') return regionFilteredBosses;
    return regionFilteredBosses.filter((boss) => getRaidFilterBucket(boss) === activeFilter);
  }, [regionFilteredBosses, activeFilter]);
  const toggleExpandBoss = (name: string, targetEl?: HTMLElement | null) => {
    if (expandedBoss === name) {
      setExpandedBoss(null);
      setInlineBossName(null);
      return;
    }

    let isAlone = false;

    if (targetEl && targetEl.parentElement) {
      const cardEl = targetEl.closest('.raid-boss-card') as HTMLElement;
      if (cardEl && cardEl.parentElement) {
        const parent = cardEl.parentElement;
        const siblings = Array.from(parent.children) as HTMLElement[];
        const cardSiblings = siblings.filter(el => 
          el !== cardEl && 
          (el.classList.contains('event-card') || el.classList.contains('raid-boss-card')) &&
          el.offsetParent !== null
        );

        if (cardSiblings.length === 0) {
          isAlone = true;
        } else {
          const currentTop = cardEl.offsetTop;
          const hasSiblingInSameRow = cardSiblings.some(sibling => 
            Math.abs(sibling.offsetTop - currentTop) < 12
          );
          isAlone = !hasSiblingInSameRow;
        }
      }
    } else {
      isAlone = window.innerWidth < 600 || filteredBosses.length === 1;
    }

    if (isAlone) {
      setInlineBossName(name);
    } else {
      setInlineBossName(null);
    }

    setExpandedBoss(name);
  };

  useEffect(() => {
    if (expandedBoss && inlineBossName !== expandedBoss) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setExpandedBoss(null);
          setInlineBossName(null);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [expandedBoss, inlineBossName]);

  const renderRaidDetails = (boss: any, counters: any) => (
    <div className="raid-boss-expanded-details">
      <div className="expanded-divider"></div>
      
      {/* Raid Difficulty & Pokebattler Box (PLACED ABOVE WEAKNESSES AND COUNTERS) */}
      <RaidDifficultyBox
        bossName={boss.name}
        tier={boss.tier}
        playersRecommended={boss.playersRecommended || counters?.playersRecommended}
        difficultyTier={boss.difficultyTier || counters?.difficultyTier}
        difficultyNotes={boss.difficultyNotes || counters?.difficultyNotes}
        pokebattlerUrl={boss.pokebattlerUrl || counters?.pokebattlerUrl}
        lang={lang}
      />

      {counters ? (
        <div className="raid-boss-counters-card no-border" style={{ paddingBottom: 0 }}>
          <div className="counters-boss-header pad-none">
            <div className="weakness-list">
              {t.details_weaknesses}: <span className="type-badges-flex">{counters.weaknesses.map((w: string) => <TypeBadge key={w} typeStr={w} lang={lang} />)}</span>
            </div>
          </div>
          
          <div className="counters-levels-grid">
            {counters.megaCounters.length > 0 && (
              <div className="counter-level-col mega">
                <span className="level-badge mega">{t.details_level_mega}</span>
                <ul>
                  {counters.megaCounters.map((c: string) => <CounterItem key={c} counterStr={c} lang={lang} />)}
                </ul>
              </div>
            )}
            {counters.advancedCounters.length > 0 && (
              <div className="counter-level-col advanced">
                <span className="level-badge advanced">{t.details_level_advanced}</span>
                <ul>
                  {counters.advancedCounters.map((c: string) => <CounterItem key={c} counterStr={c} lang={lang} />)}
                </ul>
              </div>
            )}
            {counters.budgetCounters.length > 0 && (
              <div className="counter-level-col budget">
                <span className="level-badge budget">{t.details_level_budget}</span>
                <ul>
                  {counters.budgetCounters.map((c: string) => <CounterItem key={c} counterStr={c} lang={lang} />)}
                </ul>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="no-counters-found">
          <p style={{ margin: 0, padding: '8px 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {copy.noCounters}
          </p>
        </div>
      )}

      {/* Direct copyable filter for recommended raid counters */}
      <DirectRaidFilterBox bossName={boss.name} lang={lang} onOpenFilterGenerator={onOpenFilterGenerator} />
    </div>
  );

  if (loading) {
    return (
      <div className="loading-container" style={{ textAlign: 'center', padding: '40px' }}>
        <p>{copy.loading}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-container" style={{ textAlign: 'center', padding: '40px', color: '#ff4d4d' }}>
        <p>{error}</p>
      </div>
    );
  }

  const showMaxColumn = hasActiveMaxBosses && (activeFilter === 'all' || activeFilter === 'max');
  const showRaidsGrid = activeFilter !== 'max';

  const renderMaxBattlesColumn = (focused: boolean) => (
    <aside
      className={`max-battles-column ${focused ? 'max-battles-focused' : ''}`}
      aria-label={copy.maxColumnTitle}
    >
      <div className="max-battles-header">
        <div className="max-battles-header-top">
          <span className="max-live-badge">
            <span className="max-live-dot" aria-hidden="true" />
            {copy.liveNow}
          </span>
          <span className="max-count-pill">{activeMaxBosses.length}</span>
        </div>
        <h2 className="max-battles-title">
          <Zap size={17} className="max-title-icon" />
          {copy.maxColumnTitle}
        </h2>
        <p className="max-battles-subtitle">{copy.maxColumnSubtitle}</p>
      </div>

      <div className={`max-battles-cards-list ${focused ? 'max-battles-cards-grid' : ''}`}>
        {activeMaxBosses.map((maxBoss) => {
          const shinyKey = `max:${maxBoss.id}`;
          const isShiny = shinyBosses.has(shinyKey);
          const isGmax = maxBoss.maxType === 'gigantamax';
          const badgeLabel = isGmax ? `G-Max ${maxBoss.tier}★` : `D-Max ${maxBoss.tier}★`;
          const countdownText = clientNowMs !== null ? formatMaxCountdown(maxBoss.end, clientNowMs, lang) : '';

          return (
            <article key={maxBoss.id} className={`max-battle-card ${isGmax ? 'is-gigantamax' : 'is-dynamax'}`}>
              <div className="max-battle-card-top">
                <div className="max-avatar-wrap">
                  {maxBoss.canBeShiny && (
                    <button
                      type="button"
                      className={`shiny-poke-toggle-btn max-shiny-toggle ${isShiny ? 'active' : ''}`}
                      title={copy.shinyToggleTitle}
                      onClick={(e) => toggleShinyBoss(shinyKey, e)}
                    >
                      <Sparkles size={11} style={{ color: isShiny ? '#fff' : '#fbbf24' }} />
                    </button>
                  )}
                  <img
                    src={resolveImage(maxBoss.image, 'max-battles', maxBoss.name, isShiny)}
                    alt={getLocalizedMaxBossName(maxBoss, lang)}
                    width={58}
                    height={58}
                    loading="lazy"
                    decoding="async"
                    className="max-avatar-img"
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, maxBoss.name, isShiny)}
                  />
                </div>

                <div className="max-boss-meta">
                  <div className="max-badges-row">
                    <span className={`max-tier-badge ${isGmax ? 'gmax' : 'dmax'}`}>
                      {badgeLabel}
                    </span>
                    <span className="max-mp-badge">
                      <img
                        src="/images/items/max-particle.svg"
                        alt="MP"
                        width={14}
                        height={14}
                        className="max-mp-icon"
                      />
                      {formatMaxMpCost(maxBoss.mpCost)}
                    </span>
                  </div>

                  <h3 className="max-boss-name">{getLocalizedMaxBossName(maxBoss, lang)}</h3>

                  <div className="max-sub-badges">
                    {maxBoss.canBeShiny && (
                      <span className="shiny-star-badge max-shiny-pill">
                        <Sparkles size={9} fill="currentColor" stroke="none" /> {copy.shinyLabel}
                      </span>
                    )}
                    {(() => {
                      const formattedCp = formatMaxCpRange(maxBoss.cpRange);
                      return formattedCp ? (
                        <span className="max-cp-pill">{formattedCp} CP</span>
                      ) : null;
                    })()}
                    {typeof maxBoss.xpReward === 'number' && maxBoss.xpReward > 0 && (
                      <span className="max-cp-pill">
                        {maxBoss.xpReward.toLocaleString('en-US')} XP
                      </span>
                    )}
                  </div>

                  {Array.isArray(maxBoss.types) && maxBoss.types.length > 0 && (
                    <div className="max-types-row">
                      {maxBoss.types.map((typeStr) => (
                        <TypeBadge key={typeStr} typeStr={typeStr} lang={lang} />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="max-battle-card-footer">
                {countdownText && (
                  <span className="max-countdown-pill">
                    <Clock size={12} />
                    {countdownText}
                  </span>
                )}
                {maxBoss.eventID && (
                  <Link
                    href={`/${lang}/events/${maxBoss.eventID}`}
                    className="max-event-link"
                  >
                    <span className="max-event-link-text">{maxBoss.eventName || copy.viewEvent}</span>
                    <ChevronRight size={14} />
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </aside>
  );

  const renderRaidsGrid = () => (
    <div className="raid-bosses-grid">
      {filteredBosses.length === 0 ? (
        <div className="no-bosses-found" style={{ gridColumn: '1/-1', textAlign: 'center', padding: '20px' }}>
          <p>{copy.noBosses}</p>
        </div>
      ) : (
        filteredBosses.map((boss, idx) => {
          const isExpanded = expandedBoss === boss.name;
          const counters = boss.counters || findRaidCounters(boss.name);
          const uniqueKey = `${boss.name}-${boss.tier}-${idx}`;
          const isInline = isExpanded && inlineBossName === boss.name;
          const tierStyleKey = getTierStyleKey(boss.tier);
          const isPrimalBoss = boss.tier === 'primal' || boss.name.toLowerCase().includes('primal');
          const isMegaBoss = !isPrimalBoss && (boss.tier === 'mega' || boss.tier === 'super-mega' || boss.name.toLowerCase().includes('mega'));
          const isShadowBoss = !isPrimalBoss && !isMegaBoss && boss.tier.startsWith('shadow');

          return (
            <React.Fragment key={uniqueKey}>
              <div
                className={`raid-boss-card tier-${tierStyleKey} ${isInline ? 'expanded' : ''}`}
              >
                <div
                  className="raid-boss-summary"
                  onClick={(e) => toggleExpandBoss(boss.name, e.currentTarget)}
                >
                  {(() => {
                    const isBossShiny = shinyBosses.has(boss.name);
                    return (
                      <div className="boss-img-wrapper" style={{ position: 'relative' }}>
                        {boss.canBeShiny && (
                          <button
                            className={`shiny-poke-toggle-btn ${isBossShiny ? 'active' : ''}`}
                            title={copy.shinyToggleTitle}
                            onClick={(e) => toggleShinyBoss(boss.name, e)}
                            style={{
                              position: 'absolute',
                              top: '-6px',
                              left: '-6px',
                              background: isBossShiny ? 'rgba(245, 158, 11, 0.95)' : 'rgba(15, 23, 42, 0.85)',
                              border: '1px solid rgba(251, 191, 36, 0.7)',
                              borderRadius: '50%',
                              width: '20px',
                              height: '20px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              padding: 0,
                              zIndex: 6
                            }}
                          >
                            <Sparkles size={11} style={{ color: isBossShiny ? '#fff' : '#fbbf24' }} />
                          </button>
                        )}
                        {isPrimalBoss && (
                          <PrimalIcon
                            style={{
                              position: 'absolute',
                              top: '-4px',
                              right: '-4px',
                              width: '18px',
                              height: '18px'
                            }}
                          />
                        )}
                        {isMegaBoss && (
                          <MegaIcon
                            style={{
                              position: 'absolute',
                              top: '-4px',
                              right: '-4px',
                              width: '18px',
                              height: '18px'
                            }}
                          />
                        )}
                        {isShadowBoss && (
                          <ShadowIcon
                            className="shadow-aura-effect"
                            style={{
                              position: 'absolute',
                              top: '-4px',
                              right: '-4px',
                              width: '18px',
                              height: '18px'
                            }}
                          />
                        )}
                        <img
                          src={resolveImage(boss.image, 'raid', boss.name, isBossShiny)}
                          alt={getPokemonName(boss.name, lang)}
                          width={64}
                          height={64}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            handlePokemonImageError(e.target as HTMLImageElement, boss.name, isBossShiny);
                          }}
                          className="boss-avatar-img"
                        />
                      </div>
                    );
                  })()}

                  <div className="boss-meta-info">
                    <span className={`boss-tier-badge tier-${tierStyleKey}`}>
                      {getTierLabel(boss.tier)}
                    </span>
                    <h3 className="boss-title-name" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                      <Link
                        href={`/${lang}/raids/${boss.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-counters`}
                        onClick={(e) => e.preventDefault()}
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        {getPokemonName(boss.name, lang)}
                      </Link>
                      {/* PoGO Hub Rating & Evolution Info */}
                      {(() => {
                        const rating = getPokemonHubRating(boss.name);
                        const evoInfo = getEvolutionInfo(boss.name);
                        const showEvo = evoInfo && ['S', 'A+', 'A'].includes(evoInfo.rating) && boss.name.toLowerCase() !== evoInfo.evolution.toLowerCase();

                        if (!rating && !showEvo) return null;

                        return (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            {rating && (
                              <HubRatingBadge rating={rating} lang={lang} />
                            )}
                            {showEvo && (
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  color: '#34d399',
                                  fontWeight: 600,
                                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                  border: '1px solid rgba(16, 185, 129, 0.25)',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                              >
                                <span>➔ {boss.tier.startsWith('shadow') ? (lang === 'ja' ? 'シャドウ' : 'Shadow') : ''} {getPokemonName(evoInfo.evolution, lang)}</span>
                                <span style={{ fontWeight: 800 }}>({evoInfo.rating})</span>
                              </span>
                            )}
                          </span>
                        );
                      })()}
                    </h3>

                    {(() => {
                      const regInfo = REGIONAL_POKEMON[boss.name.toLowerCase()];
                      const timerText =
                        clientNowMs !== null && boss.endTime
                          ? formatRaidShortCountdown(boss.endTime, clientNowMs, lang)
                          : '';
                      if (!boss.canBeShiny && !regInfo && !timerText) return null;
                      return (
                        <div style={{ marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          {boss.canBeShiny && (
                            <span className="shiny-star-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', padding: '1px 5px', fontSize: '0.65rem', borderRadius: '4px', backgroundColor: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.2)' }}>
                              <Sparkles size={8} fill="currentColor" stroke="none" /> {copy.shinyLabel}
                            </span>
                          )}
                          {regInfo && (
                            <span
                              className="regional-boss-badge"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                padding: '1px 6px',
                                fontSize: '0.65rem',
                                fontWeight: 600,
                                borderRadius: '4px',
                                backgroundColor: 'rgba(59, 130, 246, 0.15)',
                                border: '1px solid rgba(96, 165, 250, 0.3)',
                                color: '#93c5fd'
                              }}
                            >
                              {regInfo.shortLabel[lang] || regInfo.shortLabel.en}
                            </span>
                          )}
                          {timerText && (
                            <span className="raid-boss-timer-badge" title={boss.eventName || boss.endTime}>
                              <Clock size={9} />
                              {timerText}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="boss-right-info" style={{ marginLeft: 'auto', marginRight: '16px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', textAlign: 'right' }}>
                    {/* CP range */}
                    {counters && counters.maxCp > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '1px' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {counters.minCp} – <strong className="hundo-label" style={{ fontWeight: 700 }}>{counters.maxCp} CP</strong>
                        </span>
                        {counters.maxBoostedCp > 0 && (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <span style={{ color: '#60a5fa' }}>⚡</span> {counters.minBoostedCp} – <strong className="hundo-label-boost" style={{ fontWeight: 600 }}>{counters.maxBoostedCp} CP</strong>
                          </span>
                        )}
                      </div>
                    ) : boss.cpRange ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '1px' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {boss.cpRange} CP
                        </span>
                        {boss.boostedCpRange && (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <span style={{ color: '#60a5fa' }}>⚡</span> {boss.boostedCpRange} CP
                          </span>
                        )}
                      </div>
                    ) : null}

                    {/* Weather Boosts */}
                    {counters && counters.weatherBoosts.length > 0 ? (
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {counters.weatherBoosts.map((w: string) => <WeatherIcon key={w} weatherStr={w} />)}
                      </div>
                    ) : boss.weatherBoosts && boss.weatherBoosts.length > 0 ? (
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {boss.weatherBoosts.map((w: string) => <WeatherIcon key={w} weatherStr={w} />)}
                      </div>
                    ) : null}
                  </div>

                  <div className="expand-chevron">
                    {isExpanded ? '▲' : '▼'}
                  </div>
                </div>

                {/* Inline expansion if single item in row */}
                {isInline && renderRaidDetails(boss, counters)}
              </div>

              {/* Glassmorphic Modal Overlay if multi-column desktop grid */}
              {isExpanded && !isInline && (
                <div className="event-modal-overlay" onClick={() => setExpandedBoss(null)}>
                  <div className="event-modal-content" onClick={(e) => e.stopPropagation()}>
                    <button className="modal-close-btn" onClick={() => setExpandedBoss(null)} aria-label="Close">
                      ✕
                    </button>

                    <div className="modal-header-section">
                      <div className="boss-img-wrapper" style={{ width: '80px', height: '80px' }}>
                        <img
                          src={resolveImage(boss.image, 'raid', boss.name)}
                          alt={getPokemonName(boss.name, lang)}
                          width={80}
                          height={80}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            handlePokemonImageError(e.target as HTMLImageElement, boss.name);
                          }}
                          className="boss-avatar-img"
                        />
                      </div>
                      <div className="modal-header-info">
                        <span className={`boss-tier-badge tier-${tierStyleKey}`}>
                          {getTierLabel(boss.tier)}
                        </span>
                        <h3 className="boss-title-name" style={{ margin: 0 }}>
                          {getPokemonName(boss.name, lang)}
                        </h3>
                      </div>
                    </div>

                    {renderRaidDetails(boss, counters)}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })
      )}
    </div>
  );

  return (
    <div className="raid-view-container">
      {/* Unified Header Card */}
      <header className="raid-header-card guides-header">
        <div className="guides-title-badge">
          <Swords size={16} />
          {lang === 'cs' ? 'Raid Boss Rotace & Countery' : lang === 'ja' ? 'レイドボス出現情報 & 対策' : lang === 'ru' ? 'Ротация рейд-боссов и контры' : 'Raid Bosses & Counters'}
        </div>
        <h1 className="tab-seo-title">{t.tabs_raid}</h1>
        <p className="tab-seo-description">{(t as any).seo_raid_desc}</p>
        {/* Tier Filter Pills (Strict descending in-game star order) */}
        <div className="filter-pill-container font-small" style={{ marginTop: '4px' }}>
          <button
            className={`filter-pill ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => { setActiveFilter('all'); setExpandedBoss(null); }}
          >
            {copy.allPill}
          </button>
          {hasSixStarBosses && (
            <button
              className={`filter-pill ${activeFilter === '6' ? 'active' : ''}`}
              onClick={() => { setActiveFilter('6'); setExpandedBoss(null); }}
            >
              {copy.sixStarPill}
            </button>
          )}
          <button
            className={`filter-pill ${activeFilter === '5' ? 'active' : ''}`}
            onClick={() => { setActiveFilter('5'); setExpandedBoss(null); }}
          >
            5★
          </button>
          <button
            className={`filter-pill ${activeFilter === '4-mega' ? 'active' : ''}`}
            onClick={() => { setActiveFilter('4-mega'); setExpandedBoss(null); }}
          >
            {copy.fourMegaPill}
          </button>
          <button
            className={`filter-pill ${activeFilter === '3' ? 'active' : ''}`}
            onClick={() => { setActiveFilter('3'); setExpandedBoss(null); }}
          >
            3★
          </button>
          <button
            className={`filter-pill ${activeFilter === '1' ? 'active' : ''}`}
            onClick={() => { setActiveFilter('1'); setExpandedBoss(null); }}
          >
            1★
          </button>
          {hasActiveMaxBosses && (
            <button
              className={`filter-pill max-pill ${activeFilter === 'max' ? 'active' : ''}`}
              onClick={() => { setActiveFilter('max'); setExpandedBoss(null); }}
            >
              <span className="max-pill-dot" aria-hidden="true" />
              {copy.maxPill}
              <span className="max-pill-count">{activeMaxBosses.length}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content: 2-column split ONLY when active Max Battles exist and filter is 'all' */}
      {showMaxColumn && showRaidsGrid ? (
        <div className="raid-view-split-layout">
          <div className="raid-view-main-column">{renderRaidsGrid()}</div>
          {renderMaxBattlesColumn(false)}
        </div>
      ) : showMaxColumn && !showRaidsGrid ? (
        renderMaxBattlesColumn(true)
      ) : (
        renderRaidsGrid()
      )}
    </div>
  );
};
