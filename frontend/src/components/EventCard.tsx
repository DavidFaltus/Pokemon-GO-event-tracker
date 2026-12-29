'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import './EventCard.css';
import { findRaidCounters } from '../data/raidCounters';
import type { RaidCounters } from '../data/raidCounters';
import { translations } from '../data/translations';
import type { Language } from '../data/translations';
import { resolveSpecialEventDetails, getPokemonImage } from '../data/specialEvents';
import { findPokemonMeta } from '../data/pokemonMeta';
import { useDynamicEventDetails } from '../hooks/useDynamicEventDetails';
import { Calendar, ExternalLink, Star, Sparkles, Gift, Leaf, Search, Swords, Flame, RefreshCw, Plus, Check, Image as ImageIcon, LayoutList, Share2 } from 'lucide-react';
import { CounterItem, WeatherIcon } from './CounterItem';
import { resolveImage, handlePokemonImageError, getBasePokemonName, getBasePokemonNames, getPokemonIconUrl, extractEventPokemonNames } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { splitMultiPokemonNames } from '../utils/multiPokemonUtils';
import { getRegionalInfo } from '../utils/regionalHelper';
const DirectRaidFilterBox = dynamic(() => import('./DirectRaidFilterBox').then(m => ({ default: m.DirectRaidFilterBox })), { ssr: false });
import { RaidDifficultyBox } from './RaidDifficultyBox';
import { EventInfographicRouter } from './EventInfographicRouter';
import { MultiBossAvatar } from './MultiBossAvatar';
import { TypeIcon } from './icons/TypeIcons';
import { BonusIconPill } from './BonusIconPill';
import { PokemonCostumeArtwork } from './PokemonCostumeArtwork';
import { SCOPE_LABELS } from '../utils/infographicLabels';
import { copyTextToClipboard } from '../utils/clipboard';
import { trackOpenEventDetail } from '../utils/analytics';
import type { EventScope, EventSummaryPreview, SummaryArchetype } from '../types';

const EggIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 100 120" width={size} height={size} style={{ display: 'inline-block', verticalAlign: 'middle' }}>
    <path d="M50 10 C20 10, 10 60, 10 85 C10 105, 30 115, 50 115 C70 115, 90 105, 90 85 C90 60, 80 10, 50 10 Z" fill="currentColor" stroke="none"/>
  </svg>
);

export function shouldDisableExternalLinks(event?: EventData | null): boolean {
  if (!event) return false;
  const type = (event.eventType || '').toLowerCase();
  const id = (event.eventID || '').toLowerCase();
  const name = (event.name || '').toLowerCase();

  const disabledTypes = [
    'raid-hour',
    'raid-battles',
    'raid-rotation',
    'raid-day',
    'raid-weekend',
    'pokemon-spotlight-hour',
    'spotlight-hour',
    'max-monday',
    'max-mondays',
    'dynamax-monday',
    'dynamax-mondays',
    'go-battle-league',
    'pvp',
    'pvp-event'
  ];

  if (disabledTypes.includes(type)) return true;

  const disabledKeywords = [
    'raid hour',
    'raid rotation',
    'spotlight hour',
    'dynamax monday',
    'max monday',
    'great league',
    'master league',
    'ultra league',
    'little cup',
    'single type cup'
  ];

  if (disabledKeywords.some(kw => id.includes(kw) || name.includes(kw))) {
    return true;
  }

  return false;
}

export function isOfficialPokemonGoLink(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'pokemongo.com' ||
      host.endsWith('.pokemongo.com') ||
      host === 'pokemongolive.com' ||
      host.endsWith('.pokemongolive.com')
    );
  } catch {
    return false;
  }
}

export function isSafeSecondaryLink(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'leekduck.com' || host.endsWith('.leekduck.com')) return false;
    return true;
  } catch {
    return false;
  }
}

export interface EventData {
  eventID: string;
  name: string;
  localizedName?: Record<Language, string>;
  editorialSummary?: Record<Language, string>;
  shortTagline?: Partial<Record<Language, string>>;
  summaryArchetype?: SummaryArchetype;
  scope?: EventScope;
  localizedBonuses?: Record<Language, string[]>;
  eventType: string;
  heading: string;
  link: string;
  officialLink?: string;
  secondaryLink?: string;
  image: string;
  start: string;
  end: string;
  extraData?: {
    summaryPreview?: EventSummaryPreview;
    raidbattles?: {
      bosses?: { name: string; image: string; canBeShiny: boolean }[];
      shinies?: { name: string; image: string }[];
    };
    maxbattles?: {
      bosses?: { name: string; image?: string; canBeShiny?: boolean }[];
    };
    spotlight?: {
      name: string;
      canBeShiny: boolean;
      image: string;
      bonus: string;
      list?: { name: string; canBeShiny: boolean; image: string }[];
    };
    communityday?: {
      spawns?: { name: string; image: string }[];
      bonuses?: { text: string; image?: string }[];
      bonusDisclaimers?: string[];
      shinies?: { name: string; image: string }[];
      specialresearch?: {
        name?: string;
        step: number;
        tasks: { text: string; reward?: { text: string; image: string } }[];
        rewards?: { text: string; image?: string }[];
      }[];
    };
    generic?: {
      hasSpawns: boolean;
      hasFieldResearchTasks: boolean;
    };
  };
}

export interface LocalizedString {
  cs?: string;
  en?: string;
  ja?: string;
  ru?: string;
}

export function getLocalizedText(
  value: any,
  lang: Language = 'en'
): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    if (lang === 'ja' && value.ja) return value.ja;
    if (lang === 'cs' && value.cs) return value.cs;
    if (lang === 'ru' && value.ru) return value.ru;
    return value.en || value.cs || value.ja || value.ru || '';
  }
  return String(value);
}

function getBonusInfo(b: any, lang: Language): { text: string; icon: string; image?: string } {
  if (!b) return { text: '', icon: '🎁' };
  if (typeof b === 'string') return { text: b, icon: '🎁' };
  const icon = b.icon || '🎁';
  const image = b.image;
  const text = getLocalizedText(b.text, lang);
  return { text, icon, image };
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackMessage?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class CardErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("EventCard error caught by CardErrorBoundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '16px',
          margin: '12px 0',
          borderRadius: '12px',
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          color: '#fca5a5',
          fontSize: '0.85rem'
        }}>
          ⚠️ {this.props.fallbackMessage || 'Error rendering event details.'}
        </div>
      );
    }
    return this.props.children;
  }
}

const typeTranslations: Record<string, Record<Language, string>> = {
  normal: { cs: "Normální", en: "Normal", ja: "ノーマル", ru: "Обычный" },
  fire: { cs: "Ohnivý", en: "Fire", ja: "ほのお", ru: "Огненный" },
  water: { cs: "Vodní", en: "Water", ja: "みず", ru: "Водный" },
  grass: { cs: "Travní", en: "Grass", ja: "くさ", ru: "Травяной" },
  electric: { cs: "Elektrický", en: "Electric", ja: "でんき", ru: "Электрический" },
  ice: { cs: "Ledový", en: "Ice", ja: "こおり", ru: "Ледяной" },
  fighting: { cs: "Bojový", en: "Fighting", ja: "かくとう", ru: "Боевой" },
  poison: { cs: "Jedovatý", en: "Poison", ja: "どく", ru: "Ядовитый" },
  ground: { cs: "Zemní", en: "Ground", ja: "じめん", ru: "Земляной" },
  flying: { cs: "Létající", en: "Flying", ja: "ひこう", ru: "Летающий" },
  psychic: { cs: "Psychický", en: "Psychic", ja: "エスパー", ru: "Психический" },
  bug: { cs: "Hmyzí", en: "Bug", ja: "むし", ru: "Насекомый" },
  rock: { cs: "Kamenný", en: "Rock", ja: "いわ", ru: "Каменный" },
  ghost: { cs: "Duchovní", en: "Ghost", ja: "ゴースト", ru: "Призрачный" },
  dragon: { cs: "Dračí", en: "Dragon", ja: "ドラゴン", ru: "Драконий" },
  steel: { cs: "Ocelový", en: "Steel", ja: "はがね", ru: "Стальной" },
  dark: { cs: "Temný", en: "Dark", ja: "あく", ru: "Тёмный" },
  fairy: { cs: "Vílí", en: "Fairy", ja: "フェアリー", ru: "Волшебный" }
};

export const TypeBadge: React.FC<{ typeStr: string; lang?: Language }> = ({ typeStr, lang = 'en' }) => {
  const lower = typeStr.toLowerCase();
  let typeClass = 'normal';
  let label = 'Normal';

  if (lower.includes('ghost')) { typeClass = 'ghost'; }
  else if (lower.includes('dark')) { typeClass = 'dark'; }
  else if (lower.includes('bug')) { typeClass = 'bug'; }
  else if (lower.includes('fire')) { typeClass = 'fire'; }
  else if (lower.includes('ground')) { typeClass = 'ground'; }
  else if (lower.includes('dragon')) { typeClass = 'dragon'; }
  else if (lower.includes('ice')) { typeClass = 'ice'; }
  else if (lower.includes('fairy')) { typeClass = 'fairy'; }
  else if (lower.includes('fighting')) { typeClass = 'fighting'; }
  else if (lower.includes('psychic')) { typeClass = 'psychic'; }
  else if (lower.includes('flying') || lower.includes('fly')) { typeClass = 'flying'; }
  else if (lower.includes('poison')) { typeClass = 'poison'; }
  else if (lower.includes('steel')) { typeClass = 'steel'; }
  else if (lower.includes('water')) { typeClass = 'water'; }
  else if (lower.includes('grass')) { typeClass = 'grass'; }
  else if (lower.includes('rock')) { typeClass = 'rock'; }
  else if (lower.includes('electric')) { typeClass = 'electric'; }
  else if (lower.includes('normal')) { typeClass = 'normal'; }

  const trans = typeTranslations[typeClass];
  if (trans) {
    label = trans[lang] || trans.en;
  }

  // Support 2x indicator in label
  if (lower.includes('2x')) {
    label += ' (2x)';
  }

  return (
    <span className={`type-badge pogo-type-${typeClass}`}>
      <TypeIcon type={typeClass} size={14} className="type-badge-icon" />
      <span className="type-badge-text">{label}</span>
    </span>
  );
};

interface EventCardProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  defaultExpanded?: boolean;
  useInline?: boolean;
  priority?: boolean;
  ssrSpecialDetails?: any;
  hideStandaloneLink?: boolean;
  initialDayIndex?: number | null;
  onOpenFilterGenerator?: (bossName?: string) => void;
  onToggleExpand?: (eventID: string, expanded: boolean) => void;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  lang,
  timezone,
  defaultExpanded,
  useInline: propsUseInline,
  priority,
  ssrSpecialDetails,
  hideStandaloneLink,
  initialDayIndex = null,
  onOpenFilterGenerator,
  onToggleExpand
}) => {
  const [timeLeftStr, setTimeLeftStr] = useState<string>('');
  const [status, setStatus] = useState<'upcoming' | 'active' | 'ended'>('upcoming');
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded || false);

  useEffect(() => {
    if (defaultExpanded !== undefined) {
      setIsExpanded(defaultExpanded);
    }
  }, [defaultExpanded]);
  const [useInline, setUseInline] = useState<boolean>(propsUseInline ?? false);
  const [copied, setCopied] = useState<boolean>(false);
  const displayEventName = event.localizedName?.[lang]?.trim() || event.name;

  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    const url = typeof window !== 'undefined'
      ? `${window.location.origin}/${lang}/events/${event.eventID}`
      : `https://pogoevents.app/${lang}/events/${event.eventID}`;

    const copySuccess = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };

    void copyTextToClipboard(url).then(() => {
      copySuccess();
    });
  };

  const t = translations[lang] || translations.cs;

  // Load event details: live/SSG event-details.json ALWAYS takes precedence over wildcard fallbacks
  const { details: dynamicDetails, loading: dynamicLoading } = useDynamicEventDetails(
    event.eventID,
    event.link,
    isExpanded && !ssrSpecialDetails,
    event.name
  );
  const specialDetails = resolveSpecialEventDetails(
    event.eventID,
    event.name,
    ssrSpecialDetails || dynamicDetails
  );




  // Check raid bosses (handling all possible formats: array of objects, array of strings, comma-separated string, or tier object)
  const getRaidBossesList = (extraData: any): any[] => {
    if (!extraData) return [];
    let list: any[] = [];
    if (Array.isArray(extraData.raidbattles?.bosses)) list = extraData.raidbattles.bosses;
    else if (Array.isArray(extraData.raids)) list = extraData.raids;
    else if (Array.isArray(extraData.raidBosses)) list = extraData.raidBosses;
    else if (Array.isArray(extraData.bosses)) list = extraData.bosses;
    else if (extraData.raidbattles?.tiers && typeof extraData.raidbattles.tiers === 'object') {
      Object.values(extraData.raidbattles.tiers).forEach((tb: any) => {
        if (Array.isArray(tb)) list.push(...tb);
      });
    }

    const flat: any[] = [];
    list.forEach(item => {
      if (typeof item === 'string') {
        const parts = splitMultiPokemonNames(item);
        if (parts.length > 1) {
          parts.forEach(s => flat.push({ name: s }));
        } else if (item.trim()) {
          flat.push({ name: item.trim() });
        }
      } else if (typeof item === 'object' && item?.name && typeof item.name === 'string' && !item.isSingle) {
        const parts = splitMultiPokemonNames(item.name);
        if (parts.length > 1) {
          parts.forEach((s: string) => flat.push({ ...item, name: s }));
        } else {
          flat.push(item);
        }
      } else {
        flat.push(item);
      }
    });
    return flat;
  };

  const bosses = getRaidBossesList(event.extraData);

  // Find raid counters
  const matchedRaidCounters: RaidCounters[] = [];
  const titleRaidMatch = findRaidCounters(event.name);
  if (titleRaidMatch) {
    matchedRaidCounters.push(titleRaidMatch);
  }
  bosses.forEach(boss => {
    const bossRaidMatch = findRaidCounters(boss.name);
    if (bossRaidMatch && !matchedRaidCounters.some(c => c.bossName === bossRaidMatch.bossName)) {
      matchedRaidCounters.push(bossRaidMatch);
    }
  });

  const getGoogleCalendarUrl = () => {
    const formatToGoogleCalendarUtc = (dateStr: string): string => {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '';
      const pad = (n: number) => n.toString().padStart(2, '0');
      const year = d.getUTCFullYear();
      const month = pad(d.getUTCMonth() + 1);
      const day = pad(d.getUTCDate());
      const hours = pad(d.getUTCHours());
      const minutes = pad(d.getUTCMinutes());
      const seconds = pad(d.getUTCSeconds());
      return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
    };

    const utcStart = formatToGoogleCalendarUtc(event.start);
    const utcEnd = formatToGoogleCalendarUtc(event.end);

    // Build rich details text for Google Calendar
    const descriptionParts: string[] = [];
    
    const calLabels = {
      eventType: { cs: 'Typ události', en: 'Event Type', ja: 'イベント種別', ru: 'Тип события' },
      raidBosses: { cs: 'Raid Bossi', en: 'Raid Bosses', ja: 'レイドボス', ru: 'Рейд-боссы' },
      bossOverview: { cs: 'Přehled Bossů', en: 'Boss Overview', ja: 'ボス概要', ru: 'Обзор боссов' },
      officialLink: { cs: 'Oficiální odkaz', en: 'Official Link', ja: '公式リンク', ru: 'Официальная ссылка' },
      exportedFrom: {
        cs: 'Exportováno z Pokemon GO Event Tracker',
        en: 'Exported from Pokemon GO Event Tracker',
        ja: 'Pokemon GO Event Tracker からエクスポート',
        ru: 'Экспортировано из Pokemon GO Event Tracker'
      }
    };

    // Event Type
    descriptionParts.push(`${calLabels.eventType[lang]}: ${getEventTypeLabel(event.eventType)}`);
    
    // Raid Bosses
    if (bosses.length > 0) {
      const bossNames = bosses.map(b => getPokemonName(b.name, lang) + (b.canBeShiny ? ' (✨ Shiny)' : '')).join(', ');
      descriptionParts.push(`${calLabels.raidBosses[lang]}: ${bossNames}`);
    }
    
    // Counters Info
    if (matchedRaidCounters.length > 0) {
      const counterInfo = matchedRaidCounters.map(c => {
        return `- ${getPokemonName(c.bossName, lang)}: Max CP ${c.maxCp} (100% IV), Boosted Max CP ${c.maxBoostedCp} (${c.weatherBoosts.join('/')})`;
      }).join('\n');
      descriptionParts.push(`${calLabels.bossOverview[lang]}:\n${counterInfo}`);
    }
    
    // Link to details (trust backend verified pokemongo.com / pokemongolive.com or internal event guide)
    const calendarUrl =
      isOfficialPokemonGoLink(event.officialLink) && event.officialLink
        ? event.officialLink
        : isOfficialPokemonGoLink(event.link) && event.link
          ? event.link
          : `https://pogoevents.app/${lang}/events/${event.eventID}`;
    descriptionParts.push(`${calLabels.officialLink[lang]}: ${calendarUrl}`);
    descriptionParts.push(`--- \n${calLabels.exportedFrom[lang]}`);

    const details = descriptionParts.join('\n\n');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(displayEventName)}&dates=${utcStart}/${utcEnd}&details=${encodeURIComponent(details)}&sf=true&output=xml`;
  };

  // Calculate status and countdown
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const startTime = new Date(event.start);
      const endTime = new Date(event.end);

      if (now < startTime) {
        setStatus('upcoming');
        const diffMs = startTime.getTime() - now.getTime();
        setTimeLeftStr(formatTimeDiff(diffMs, t.status_starts_in));
      } else if (now >= startTime && now <= endTime) {
        setStatus('active');
        const diffMs = endTime.getTime() - now.getTime();
        setTimeLeftStr(formatTimeDiff(diffMs, t.status_ends_in));
      } else {
        setStatus('ended');
        setTimeLeftStr(t.status_ended_label);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000); // Update every minute
    return () => clearInterval(interval);
  }, [event.start, event.end, t]);

  const formatTimeDiff = (diffMs: number, prefix: string): string => {
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) {
      return `${prefix}${diffDays}d ${diffHours % 24}h`;
    }
    if (diffHours > 0) {
      return `${prefix}${diffHours}h ${diffMins % 60}m`;
    }
    return `${prefix}${diffMins}m`;
  };

  const getEventTypeLabel = (type: string) => {
    switch (type) {
      case 'pokemon-spotlight-hour':
        return lang === 'ja' ? 'スポットライトアワー' : lang === 'ru' ? 'Час прожектора' : 'Spotlight Hour';
      case 'raid-hour':
        return lang === 'ja' ? 'レイドアワー' : lang === 'ru' ? 'Час рейдов' : 'Raid Hour';
      case 'community-day':
        return lang === 'ja' ? 'コミュニティ・デイ' : lang === 'ru' ? 'День сообщества' : 'Community Day';
      case 'raid-battles':
        return lang === 'cs' ? 'Raid Rotace' : lang === 'ja' ? 'レイドローテーション' : lang === 'ru' ? 'Ротация рейдов' : 'Raid Rotation';
      case 'rocket-takeover':
        return lang === 'ja' ? 'ロケット団占拠' : lang === 'ru' ? 'Захват Команды R' : 'Rocket Takeover';
      case 'go-battle-league':
        return lang === 'ja' ? 'GOバトルリーグ' : 'GO Battle League';
      case 'max-mondays':
        return lang === 'ja' ? 'マックスマンデー' : lang === 'ru' ? 'Макс-понедельник' : 'Max Mondays';
      case 'season':
        return lang === 'cs' ? 'Sezóna' : lang === 'ja' ? 'シーズン' : lang === 'ru' ? 'Сезон' : 'Season';
      default:
        return event.heading || (lang === 'cs' ? 'Událost' : lang === 'ja' ? 'イベント' : lang === 'ru' ? 'Событие' : 'Event');
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const locale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
    return d.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone || undefined
    });
  };

  const getStatusPillLabel = (st: 'upcoming' | 'active' | 'ended'): string => {
    if (st === 'active') {
      return lang === 'cs' ? '● Probíhá' : lang === 'ja' ? '● 開催中' : lang === 'ru' ? '● Активно' : '● Active';
    }
    if (st === 'upcoming') {
      return lang === 'cs' ? 'Připravuje se' : lang === 'ja' ? '開催予定' : lang === 'ru' ? 'Скоро' : 'Upcoming';
    }
    return lang === 'cs' ? 'Ukončeno' : lang === 'ja' ? '終了' : lang === 'ru' ? 'Завершено' : 'Ended';
  };

  // Translation helper for Spotlight Hour bonuses
  const translateSpotlightBonus = (bonus: string): string => {
    if (lang === 'en') return bonus;
    const lower = bonus.toLowerCase();
    if (lower.includes('transfer candy')) {
      return lang === 'cs' ? '2× Candy za posílání (Transfer)' : lang === 'ja' ? '博士送りアメ2倍' : '2× конфет за отправку';
    }
    if (lower.includes('catch candy')) {
      return lang === 'cs' ? '2× Candy za chycení' : lang === 'ja' ? '捕獲アメ2倍' : '2× конфет за поимку';
    }
    if (lower.includes('evolve xp')) {
      return lang === 'cs' ? '2× XP za evoluci' : lang === 'ja' ? '進化XP 2倍' : '2× XP за эволюцию';
    }
    if (lower.includes('catch stardust')) {
      return lang === 'cs' ? '2× Stardust za chycení' : lang === 'ja' ? '捕獲ほしのすな2倍' : '2× звёздной пыли за поимку';
    }
    if (lower.includes('catch xp')) {
      return lang === 'cs' ? '2× XP za chycení' : lang === 'ja' ? '捕獲XP 2倍' : '2× XP за поимку';
    }
    return bonus;
  };

  const cardRef = useRef<HTMLDivElement>(null);

  const handleCardClick = () => {
    if (isExpanded) {
      setIsExpanded(false);
      onToggleExpand?.(event.eventID, false);
      return;
    }

    if (cardRef.current && cardRef.current.parentElement) {
      const parent = cardRef.current.parentElement;
      const siblings = Array.from(parent.children) as HTMLElement[];
      const cardSiblings = siblings.filter(el => 
        el !== cardRef.current && 
        (el.classList.contains('event-card') || el.classList.contains('raid-boss-card')) &&
        el.offsetParent !== null
      );

      if (cardSiblings.length === 0) {
        setUseInline(true);
        setIsExpanded(true);
        trackOpenEventDetail({ eventId: event.eventID, eventType: event.eventType });
        onToggleExpand?.(event.eventID, true);
        return;
      }

      const currentTop = cardRef.current.offsetTop;
      const hasSiblingInSameRow = cardSiblings.some(sibling => 
        Math.abs(sibling.offsetTop - currentTop) < 12
      );

      setUseInline(!hasSiblingInSameRow);
    } else {
      setUseInline(window.innerWidth < 600);
    }

    setIsExpanded(true);
    trackOpenEventDetail({ eventId: event.eventID, eventType: event.eventType });
    onToggleExpand?.(event.eventID, true);
  };

  useEffect(() => {
    if (isExpanded && !useInline) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsExpanded(false);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isExpanded, useInline]);

  const renderExpandedDetails = () => {
    const isLinkDisabled = shouldDisableExternalLinks(event);
    const candidateOfficial =
      isOfficialPokemonGoLink(event.officialLink) && event.officialLink
        ? event.officialLink
        : isOfficialPokemonGoLink(event.link) && event.link
          ? event.link
          : '';
    const officialTarget = !isLinkDisabled ? candidateOfficial : '';
    const hasOfficial = Boolean(officialTarget);
    const candidateSecondary =
      isSafeSecondaryLink(event.secondaryLink) && event.secondaryLink
        ? event.secondaryLink
        : '';
    const secondaryTarget = !isLinkDisabled && candidateSecondary && candidateSecondary !== officialTarget ? candidateSecondary : '';
    const hasSecondary = Boolean(secondaryTarget);

    const errorBoundaryMsg: Record<Language, string> = {
      cs: 'Chyba při zobrazení detailu události.',
      en: 'Error rendering event details.',
      ja: 'イベント詳細の表示中にエラーが発生しました。',
      ru: 'Ошибка отображения подробностей события.'
    };

    return (
      <CardErrorBoundary fallbackMessage={errorBoundaryMsg[lang]}>
        <div className="card-expanded-content">
          <div className="divider"></div>
          
          {/* Add to Calendar & Official Link Row */}
              <div className="expanded-row link-row">
                {!hideStandaloneLink && (
                  <a
                    href={`/${lang}/events/${event.eventID}`}
                    className="pogo-official-btn event-standalone-guide-btn"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: 'var(--pkm-yellow-gradient)',
                      color: 'var(--pkm-blue-ink)',
                      border: '2px solid var(--pkm-blue)',
                      fontWeight: 800,
                    }}
                  >
                    <LayoutList size={14} />
                    {lang === 'cs'
                      ? 'Samostatná stránka & kompletní průvodce →'
                      : lang === 'ja'
                        ? 'イベント専用攻略ページを開く →'
                        : lang === 'ru'
                          ? 'Полная страница и гайд события →'
                          : 'Open Full Event Guide Page →'}
                  </a>
                )}
                {hasOfficial && (
                  <a 
                    href={officialTarget} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="pogo-official-btn"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <ExternalLink size={14} />
                    {t.details_pokemongo_link}
                  </a>
                )}
                {hasSecondary && (
                  <a 
                    href={secondaryTarget} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="details-link-btn" 
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <ExternalLink size={14} />
                    {lang === 'cs' ? 'Průvodce / Odkaz' : lang === 'ja' ? '詳細リンク' : lang === 'ru' ? 'Подробности' : 'Guide / Link'}
                  </a>
                )}
                <a 
                  href={getGoogleCalendarUrl()} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="google-calendar-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Calendar size={14} />
                  {t.details_add_to_calendar}
                </a>
                <button 
                  onClick={handleCopyLink} 
                  className="share-event-link-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  title={
                    lang === 'cs'
                      ? 'Kopírovat přímý odkaz na událost'
                      : lang === 'ja'
                        ? 'イベントへの直リンクをコピー'
                        : lang === 'ru'
                          ? 'Копировать прямую ссылку на событие'
                          : 'Copy direct link to event'
                  }
                >
                  {copied ? <Check size={14} style={{ color: '#10b981' }} /> : <Share2 size={14} />}
                  {copied 
                    ? (lang === 'cs' ? 'Zkopírováno!' : lang === 'ja' ? 'コピーしました！' : lang === 'ru' ? 'Скопировано!' : 'Copied!') 
                    : (lang === 'cs' ? 'Sdílet odkaz' : lang === 'ja' ? 'リンクを共有' : lang === 'ru' ? 'Поделиться' : 'Share Link')}
                </button>
            </div>

            {dynamicLoading && (
              <div className="dynamic-loading-indicator" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <RefreshCw size={14} className="animate-spin" />
                {lang === 'cs'
                  ? 'Načítám podrobnosti události...'
                  : lang === 'ja'
                    ? 'イベント詳細を読み込み中...'
                    : lang === 'ru'
                      ? 'Загрузка деталей события...'
                      : 'Loading event details...'}
              </div>
            )}

            {/* Infographic Poster View (Canonical Lazy Router) */}
            <div className="expanded-row infographic-wrapper-row" style={{ marginTop: '12px' }}>
              <EventInfographicRouter
                event={event}
                lang={lang}
                timezone={timezone}
                specialDetails={specialDetails}
                initialDayIndex={initialDayIndex}
              />
            </div>

            {/* Bottom Close Button for easy collapsing after reading details */}
            <div className="expanded-close-action-row" style={{ display: 'flex', justifyContent: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border-color)' }}>
              <button 
                type="button" 
                className="event-inline-close-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsExpanded(false);
                  onToggleExpand?.(event.eventID, false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 20px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-card-hover)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                <span>▲</span>
                {t.details_close_event || (lang === 'cs' ? 'Zavřít událost' : lang === 'ja' ? 'イベントを閉じる' : lang === 'ru' ? 'Закрыть событие' : 'Close Event')}
              </button>
            </div>
          </div>
        </CardErrorBoundary>
    );
  };

  return (
    <>
      <div 
        ref={cardRef}
        id={`event-card-${event.eventID}`}
        data-event-id={event.eventID}
        className={`event-card status-${status} type-${event.eventType} ${isExpanded && useInline ? 'expanded-inline' : ''}`}
      >
        <div 
          className="card-top" 
          onClick={handleCardClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleCardClick(); } }}
          aria-expanded={isExpanded}
        >
          <div className="event-img-wrapper">
            {(() => {
              const summaryPreview = event.extraData?.summaryPreview;
              const previewMons = summaryPreview?.featuredPokemon || [];
              const hasMultiDaySummaries = Array.isArray(summaryPreview?.daySummaries) && summaryPreview.daySummaries.length >= 2;
              const extractedTitleNames = extractEventPokemonNames({
                name: event.name,
                eventType: event.eventType,
                extraData: { ...(event.extraData || {}), ...(bosses.length > 0 ? { bosses } : {}) }
              });
              const isCommunityDay =
                event.eventType?.toLowerCase().includes('community') ||
                event.name?.toLowerCase().includes('community');
              const useMultiBoss =
                (event.eventType?.toLowerCase().includes('spotlight') ||
                  (isCommunityDay && !hasMultiDaySummaries && extractedTitleNames.length <= 3 && previewMons.length <= 3) ||
                  event.eventType?.toLowerCase().includes('max-monday') ||
                  event.eventType?.toLowerCase().includes('max-battle') ||
                  event.name?.toLowerCase().includes('spotlight') ||
                  event.name?.toLowerCase().includes('max monday') ||
                  event.name?.toLowerCase().includes('max battle') ||
                  bosses.length > 1) &&
                (extractedTitleNames.length > 0 || previewMons.length === 0);

              if (useMultiBoss) {
                return (
                  <MultiBossAvatar
                    bosses={bosses}
                    extraData={event.extraData}
                    eventName={event.name}
                    eventType={event.eventType}
                    size={86}
                    priority={priority}
                  />
                );
              }

              if (previewMons.length > 0) {
                return (
                  <div
                    className={`event-preview-cluster count-${Math.min(previewMons.length, 3)}`}
                    aria-label={previewMons.map((m) => m.name).join(', ')}
                  >
                    {previewMons.slice(0, 3).map((mon, idx) => (
                      <div key={`${mon.name}-${idx}`} className="event-preview-mon">
                        <PokemonCostumeArtwork
                          name={mon.name}
                          image={mon.image}
                          eventType={event.eventType}
                          alt={getPokemonName(mon.name, lang)}
                          width={56}
                          height={56}
                          loading={priority && idx === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          size="sm"
                          theme="web"
                          lang={lang}
                        />
                        {mon.isShinyAvailable && (
                          <img
                            src="/images/items/shiny-sparkle.svg"
                            alt="Shiny"
                            className="event-preview-shiny"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                );
              }

              return (
                <img
                  src={resolveImage(event.image, event.eventType, event.name)}
                  alt={event.name}
                  width={100}
                  height={100}
                  loading={priority ? 'eager' : 'lazy'}
                  fetchPriority={priority ? 'high' : 'auto'}
                  decoding="async"
                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, event.name)}
                />
              );
            })()}
            <span className={`status-pill ${status}`}>
              {getStatusPillLabel(status)}
            </span>
          </div>
          
          <div className="event-details">
            <div className="event-badges-line">
              <span className={`event-type-badge ${event.eventType}`}>
                {getEventTypeLabel(event.eventType)}
              </span>
              {(event.extraData?.summaryPreview?.scopeType === 'regional' ||
                event.extraData?.summaryPreview?.scopeType === 'in-person' ||
                event.scope?.type === 'regional' ||
                event.scope?.type === 'in-person') && (
                <span className="event-scope-mini-pill">
                  {(event.extraData?.summaryPreview?.scopeType || event.scope?.type) === 'in-person'
                    ? `📍 ${SCOPE_LABELS['in-person'][lang]}`
                    : `🌍 ${SCOPE_LABELS.regional[lang]}`}
                </span>
              )}
            </div>
            <h3 className="event-title">
              {false ? (
                <span style={{ color: 'inherit' }}>{event.name}</span>
              ) : (
                <a 
                  href={`/${lang}/events/${event.eventID}`} 
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleCardClick(); }}
                  style={{ color: 'inherit', textDecoration: 'none' }}
                >
                  {displayEventName}
                </a>
              )}
            </h3>
            <div className="event-time-info">
              <span className="time-date" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={12} />
                {formatDate(event.start)} – {formatDate(event.end)}
              </span>
              <span className="time-countdown">{timeLeftStr}</span>
            </div>
            {Array.isArray(event.extraData?.summaryPreview?.daySummaries) &&
              event.extraData!.summaryPreview!.daySummaries.length >= 2 && (
                <div className="event-card-day-pills">
                  {event.extraData!.summaryPreview!.daySummaries.slice(0, 3).map((d) => {
                    const dayLabel = d.label ? getLocalizedText(d.label, lang) : `Day ${d.dayIndex}`;
                    const hrs = d.startTime && d.endTime ? ` ${d.startTime}–${d.endTime}` : '';
                    return (
                      <span key={d.dayIndex} className="event-card-day-pill">
                        {dayLabel}
                        {hrs}
                      </span>
                    );
                  })}
                </div>
              )}
            {Array.isArray(event.extraData?.summaryPreview?.topBonuses) &&
              event.extraData!.summaryPreview!.topBonuses.length > 0 && (
                <div className="event-card-preview-bonuses">
                  {event.extraData!.summaryPreview!.topBonuses.slice(0, 2).map((b, idx) => (
                    <BonusIconPill
                      key={idx}
                      bonus={b}
                      lang={lang}
                      compact={true}
                      theme="web"
                      showTier={b.tier === 'deluxe' || b.tier === 'ticket'}
                    />
                  ))}
                </div>
              )}
          </div>

          <div
            className="expand-indicator"
            title={
              isExpanded
                ? (lang === 'cs' ? 'Zavřít událost' : lang === 'ja' ? 'イベントを閉じる' : lang === 'ru' ? 'Закрыть событие' : 'Close Event')
                : (lang === 'cs' ? 'Zobrazit detail' : lang === 'ja' ? '詳細を表示' : lang === 'ru' ? 'Показать детали' : 'Expand Event')
            }
          >
            {isExpanded ? '▲' : '▼'}
          </div>
        </div>

        {/* Inline Expansion (single item in row / mobile) */}
        {isExpanded && useInline && renderExpandedDetails()}
      </div>

      {/* Glassmorphic Modal Overlay (multiple items in row) */}
      {isExpanded && !useInline && (
        <div className="event-modal-overlay" onClick={() => { setIsExpanded(false); onToggleExpand?.(event.eventID, false); }}>
          <div className="event-modal-content" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close-btn"
              onClick={() => { setIsExpanded(false); onToggleExpand?.(event.eventID, false); }}
              aria-label={lang === 'cs' ? 'Zavřít' : lang === 'ja' ? '閉じる' : lang === 'ru' ? 'Закрыть' : 'Close'}
            >
              ✕
            </button>

            <div className="modal-header-section">
              <div className="event-img-wrapper large">
                {(() => {
                  const modalExtracted = extractEventPokemonNames({
                    name: event.name,
                    eventType: event.eventType,
                    extraData: { ...(event.extraData || {}), ...(bosses.length > 0 ? { bosses } : {}) }
                  });
                  const isHeroMulti =
                    modalExtracted.length >= 2 &&
                    modalExtracted.length <= 3 &&
                    (event.eventType?.toLowerCase().includes('spotlight') ||
                      event.eventType?.toLowerCase().includes('max') ||
                      event.eventType?.toLowerCase().includes('raid') ||
                      event.eventType?.toLowerCase().includes('community'));
                  if (isHeroMulti) {
                    return (
                      <MultiBossAvatar
                        bosses={bosses}
                        extraData={event.extraData}
                        eventName={event.name}
                        eventType={event.eventType}
                        size={96}
                        priority={true}
                      />
                    );
                  }
                  return (
                    <img
                      src={resolveImage(event.image, event.eventType, event.name)}
                      alt={event.name}
                      width={320}
                      height={180}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        handlePokemonImageError(e.target as HTMLImageElement, getBasePokemonName(event.name) || '');
                      }}
                    />
                  );
                })()}
                <span className={`status-pill ${status}`}>
                  {getStatusPillLabel(status)}
                </span>
              </div>
              
              <div className="modal-header-info">
                <span className={`event-type-badge ${event.eventType}`}>
                  {getEventTypeLabel(event.eventType)}
                </span>
                <h3 className="event-title">
                  {false ? (
                    <span style={{ color: 'inherit' }}>{event.name}</span>
                  ) : (
                    <a 
                      href={`/${lang}/events/${event.eventID}`} 
                      style={{ color: 'inherit', textDecoration: 'none' }}
                    >
                      {displayEventName}
                    </a>
                  )}
                </h3>
                <div className="event-time-info">
                  <span className="time-date" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={12} />
                    {formatDate(event.start)} – {formatDate(event.end)}
                  </span>
                  <span className="time-countdown">{timeLeftStr}</span>
                </div>
              </div>
            </div>

            {renderExpandedDetails()}
          </div>
        </div>
      )}
    </>
  );
};
