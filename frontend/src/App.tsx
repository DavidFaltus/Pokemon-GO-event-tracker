'use client';

import './index.css';
import { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useNotifications } from './hooks/useNotifications';
import { EventCard } from './components/EventCard';
import type { EventData } from './components/EventCard';
import type { VisibleEventsPreference } from './components/NotificationSettings';
const NotificationSettings = dynamic(() => import('./components/NotificationSettings').then(m => ({ default: m.NotificationSettings })));
import { translations } from './data/translations';
import type { Language } from './data/translations';
import { apiFetch } from './config';
import { AdContainer } from './components/AdContainer';
import { hydrateArtworkOverrides } from './utils/costumeOverridesLoader';
import { fetchSharedScraperStatus } from './utils/scraperStatusStore';
import { trackGAEvent } from './utils/analytics';
import { useAppNavigate } from './hooks/useAppNavigate';
import { Calendar, Swords, Shield, Settings, Play, Clock, Egg, Sparkles, Trophy, Filter, LayoutList, BookOpen } from 'lucide-react';
import { Footer, InstagramLogo, TikTokLogo } from './components/Footer';
import { LegalModals, type LegalModalType } from './components/LegalModals';
import { RotationReportModal, type RotationCategory } from './components/RotationReportModal';
import { useTheme } from './context/ThemeContext';

// Code-split secondary views via next/dynamic (ssr: true by default so Next.js SSG renders full semantic HTML
// while keeping the homepage JS bundle lean instead of shipping 12+ MB of Rankings/Pokédex/Guides JSON eagerly).
const RaidView = dynamic(() => import('./components/RaidView').then(m => ({ default: m.RaidView })));
const RocketGuide = dynamic(() => import('./components/RocketGuide').then(m => ({ default: m.RocketGuide })));
const TimelineView = dynamic(() => import('./components/TimelineView').then(m => ({ default: m.TimelineView })));
const DittoEggsView = dynamic(() => import('./components/DittoEggsView').then(m => ({ default: m.DittoEggsView })));
const PokemonRankingsView = dynamic(() => import('./components/PokemonRankingsView').then(m => ({ default: m.PokemonRankingsView })));
const PokedexView = dynamic(() => import('./components/PokedexView').then(m => ({ default: m.PokedexView })));
const FilterGeneratorView = dynamic(() => import('./components/FilterGeneratorView').then(m => ({ default: m.FilterGeneratorView })));
import { PokeballLogo } from './components/PokeballLogo';
const GuidesView = dynamic(() => import('./components/GuidesView').then(m => ({ default: m.GuidesView })));
const FriendFinderView = dynamic(() => import('./components/FriendFinderView').then(m => ({ default: m.FriendFinderView })));
const FieldResearchView = dynamic(() => import('./components/FieldResearchView').then(m => ({ default: m.FieldResearchView })));
const DownloadAppView = dynamic(() => import('./components/DownloadAppView').then(m => ({ default: m.DownloadAppView })));
const NotFoundView = dynamic(() => import('./components/NotFoundView').then(m => ({ default: m.NotFoundView })));

const AdminPanelView = dynamic(
  () => import('./components/AdminPanelView').then(m => ({ default: m.AdminPanelView })),
  { ssr: false }
);

type TabType = 'events' | 'guides' | 'friends' | 'raid' | 'rocket' | 'ditto' | 'eggs' | 'ranking' | 'pokedex' | 'filter' | 'settings' | 'admin' | 'download' | 'research' | '404';


// Calculate difference between target timezone and browser local timezone
const getTargetTimezoneOffsetMs = (timeZone: string): number => {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false
    });
    const parts = formatter.formatToParts(new Date());
    const getPart = (type: string) => parseInt(parts.find(p => p.type === type)?.value || '0', 10);
    
    const year = getPart('year');
    const month = getPart('month') - 1;
    const day = getPart('day');
    const hour = getPart('hour');
    const minute = getPart('minute');
    const second = getPart('second');
    
    const targetDateLocal = new Date(year, month, day, hour, minute, second);
    const nativeDateLocal = new Date();
    
    return targetDateLocal.getTime() - nativeDateLocal.getTime();
  } catch (e) {
    console.error("Failed to calculate timezone offset:", e);
    return 0;
  }
};

// Clean self-hosted fallback events (zero LeekDuck / external unauthorized CDN URLs)
const MOCK_EVENTS: EventData[] = [
  {
    eventID: "zekrom-in-5-star-raid-battles-2026",
    name: "Zekrom in 5-star Raid Battles",
    eventType: "raid-battles",
    heading: "Raid Battles",
    link: "https://pokemongo.com/en/news",
    officialLink: "https://pokemongo.com/en/news",
    image: "/images/banners/raid-hour.svg",
    start: "2026-11-24T10:00:00.000",
    end: "2026-12-02T10:00:00.000",
    extraData: {
      raidbattles: {
        bosses: [{ name: "Zekrom", image: "", canBeShiny: true }]
      }
    }
  },
  {
    eventID: "mega-lopunny-in-mega-raids-2026",
    name: "Mega Lopunny in Mega Raids",
    eventType: "raid-battles",
    heading: "Raid Battles",
    link: "https://pokemongo.com/en/news",
    officialLink: "https://pokemongo.com/en/news",
    image: "/images/banners/mega.svg",
    start: "2026-11-24T10:00:00.000",
    end: "2026-12-02T10:00:00.000",
    extraData: {
      raidbattles: {
        bosses: [{ name: "Mega Lopunny", image: "", canBeShiny: true }]
      }
    }
  },
  {
    eventID: "community-day-featured-2026",
    name: "Pokémon GO Community Day",
    eventType: "community-day",
    heading: "Community Day",
    link: "https://pokemongo.com/en/news",
    officialLink: "https://pokemongo.com/en/news",
    image: "/images/banners/community-day.svg",
    start: "2026-12-06T14:00:00.000",
    end: "2026-12-06T17:00:00.000",
    extraData: {
      generic: { hasSpawns: true, hasFieldResearchTasks: true }
    }
  },
  {
    eventID: "team-go-rocket-takeover-2026",
    name: "Team GO Rocket Takeover",
    eventType: "rocket-takeover",
    heading: "Rocket Takeover",
    link: "https://pokemongo.com/en/news",
    officialLink: "https://pokemongo.com/en/news",
    image: "/images/banners/rocket.svg",
    start: "2026-11-26T10:00:00.000",
    end: "2026-12-01T20:00:00.000",
    extraData: {
      generic: { hasSpawns: true, hasFieldResearchTasks: true }
    }
  }
];

const sanitizeEvents = (eventList: EventData[]): EventData[] => {
  return eventList.filter(e => {
    const name = (e.name || '').toLowerCase();
    const id = (e.eventID || '').toLowerCase();
    return !name.includes('example') && !name.includes('vzor') && !name.includes('test') &&
           !id.includes('example') && !id.includes('vzor') && !id.includes('test');
  });
};

const getLangFromPath = (path: string): Language | null => {
  const cleanPath = path.toLowerCase();
  const parts = cleanPath.split('/').filter(Boolean);
  if (parts.length > 0) {
    const first = parts[0];
    if (first === 'cs' || first === 'sk') return 'cs';
    if (first === 'ja' || first === 'jp') return 'ja';
    if (first === 'ru') return 'ru';
    if (first === 'en' || first === 'us') return 'en';
  }
  return null;
};

const getPathForLang = (l: Language): string => {
  return `/${l}`;
};

const detectUserLanguage = (): Language => {
  return 'en';
};

const safeLocalStorage = {
  getItem: (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem: (key: string, value: string): void => {
    if (typeof window === 'undefined') return;
    try { localStorage.setItem(key, value); } catch {}
  },
  removeItem: (key: string): void => {
    if (typeof window === 'undefined') return;
    try { localStorage.removeItem(key); } catch {}
  }
};

const getTabFromUrlPath = (pathname: string): TabType => {
  const segments = pathname.toLowerCase().split('/').filter(Boolean);
  // Skip language segment if present
  const tabSegments = (['cs', 'en', 'ja', 'ru', 'sk', 'jp', 'us'].includes(segments[0]))
    ? segments.slice(1)
    : segments;
  const first = tabSegments[0] || '';
  if (first === 'admin') return 'admin';
  if (first === 'guides' || first === 'guide' || first === 'pruvodce') return 'guides';
  if (first === 'friends' || first === 'friend' || first === 'pratele' || first === 'codes') return 'friends';
  if (first === 'raids' || first === 'raid') return 'raid';
  if (first === 'rocket') return 'rocket';
  if (first === 'pokedex') return 'pokedex';
  if (first === 'rankings' || first === 'ranking' || first === 'pokemon') return 'ranking';
  if (first === 'ditto') return 'ditto';
  if (first === 'eggs') return 'eggs';
  if (first === 'filter') return 'filter';
  if (first === 'download' || first === 'app' || first === 'apk') return 'download';
  if (first === 'research' || first === 'vyzkum' || first === 'tasks') return 'research';
  if (first === 'settings') return 'settings';
  if (first === 'events' || first === '') return 'events';
  return '404';
};

const getGuideSlugFromUrlPath = (pathname: string): string | null => {
  const match = pathname.toLowerCase().match(/\/guides\/([^/]+)/);
  return match && match[1] ? match[1] : null;
};

const getEventIdFromUrlPath = (pathname: string): string | null => {
  const match = pathname.toLowerCase().match(/\/events\/([^/]+)/);
  return match && match[1] ? match[1] : null;
};

const getPokemonSearchFromUrlPath = (pathname: string): string | null => {
  const match = pathname.toLowerCase().match(/\/pokemon\/([^/]+)/);
  if (!match || !match[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

const getUrlPathForTab = (tab: TabType, l: Language, eventID?: string | null, pokemonSearch?: string | null, guideSlug?: string | null): string => {
  if (tab === 'admin') return '/admin';
  const prefix = `/${l}`;
  if (tab === 'events' && eventID) {
    return `${prefix}/events/${eventID}`;
  }
  if (tab === 'ranking' && pokemonSearch) {
    return `${prefix}/pokemon/${pokemonSearch}`;
  }
  if (tab === 'guides' && guideSlug) {
    return `${prefix}/guides/${guideSlug}`;
  }
  switch (tab) {
    case 'guides': return `${prefix}/guides`;
    case 'friends': return `${prefix}/friends`;
    case 'research': return `${prefix}/guides/field-research-tasks-guide`;
    case 'raid': return `${prefix}/raids`;
    case 'rocket': return `${prefix}/rocket`;
    case 'ranking': return `${prefix}/rankings`;
    case 'pokedex': return `${prefix}/pokedex`;
    case 'ditto': return `${prefix}/guides/ditto-disguises-guide`;
    case 'eggs': return `${prefix}/guides/egg-hatching-guide`;
    case 'filter': return `${prefix}/filter`;
    case 'download': return `${prefix}/download`;
    case 'settings': return `${prefix}/settings`;
    case '404': return `${prefix}/404`;
    case 'events':
    default: return `${prefix}`;
  }
};

const TAB_TITLES: Record<TabType, Record<string, string>> = {
  events: { cs: 'Události', en: 'Events', ja: 'イベント', ru: 'События' },
  guides: { cs: 'Průvodce & Články', en: 'Guides & Articles', ja: 'ガイド & 記事', ru: 'Гайды и Статьи' },
  friends: { cs: 'Přátelé & Kódy trenérů', en: 'Friend Codes & Matchmaker', ja: 'フレンド募集掲示板', ru: 'Коды друзей и рейды' },
  research: { cs: 'Polní Výzkum & Odměny', en: 'Field Research Tasks', ja: 'フィールドリサーチ', ru: 'Полевые исследования' },
  raid: { cs: 'Raid Bossi', en: 'Raid Bosses', ja: 'レイドボス', ru: 'Рейд-боссы' },
  rocket: { cs: 'Team GO Rocket', en: 'Team GO Rocket', ja: 'Team GO Rocket', ru: 'Team GO Rocket' },
  ditto: { cs: 'Ditto Přestrojení', en: 'Ditto Disguises', ja: 'メタモン変装', ru: 'Маскировки Дитто' },
  eggs: { cs: 'Líhnutí vajec', en: 'Egg Hatching', ja: 'タマゴ孵化', ru: 'Яйца' },
  ranking: { cs: 'PvP Žebříčky', en: 'PvP Rankings', ja: 'PvPランキング', ru: 'PvP Рейтинги' },
  pokedex: { cs: 'Pokédex', en: 'Pokédex', ja: 'ポケモン図鑑', ru: 'Покедекс' },
  filter: { cs: 'Vyhledávací Filtr', en: 'Search Filter', ja: '検索フィルター', ru: 'Фильтр поиска' },
  download: { cs: 'Stáhnout aplikaci & GitHub', en: 'Download App & GitHub', ja: 'アプリをダウンロード & GitHub', ru: 'Скачать приложение и GitHub' },
  settings: { cs: 'Nastavení', en: 'Settings', ja: '設定', ru: 'Настройки' },
  admin: { cs: 'Admin', en: 'Admin', ja: 'Admin', ru: 'Admin' },
  '404': { cs: 'Stránka nenalezena (404)', en: 'Page Not Found (404)', ja: 'ページが見つかりません (404)', ru: 'Страница не найдена (404)' },
};

const getPageTitle = (tab: TabType, lang: string, eventName?: string | null, guideTitle?: string | null): string => {
  const suffix = 'Pokémon GO Event Tracker';
  if (tab === 'events' && eventName) {
    return `${eventName} | ${suffix}`;
  }
  const tabTitle = TAB_TITLES[tab]?.[lang] || TAB_TITLES[tab]?.['en'] || 'Events';
  return `${tabTitle} | ${suffix}`;
};

const updateHeadMeta = (tab: TabType, lang: string, eventId?: string | null, pokemonSearch?: string | null, guideSlug?: string | null): void => {
  if (typeof window === 'undefined') return;
  const canonicalPath = getUrlPathForTab(tab, lang as Language, eventId, pokemonSearch, guideSlug);
  const canonicalUrl = `https://pogoevents.app${canonicalPath}`;
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = canonicalUrl;
};

function App({
  initialLang,
  initialTab,
  initialArticleSlug,
  initialEventId,
  initialPokemonSearch,
  initialEvents,
  initialBosses,
  initialExpandedBoss,
  initialRocketData,
  initialRocketLeader,
  initialRankingCategory,
  initialRankingType,
}: {
  initialLang?: Language;
  initialTab?: TabType;
  initialArticleSlug?: string;
  initialEventId?: string;
  initialPokemonSearch?: string;
  initialEvents?: EventData[];
  initialBosses?: any[];
  initialExpandedBoss?: string;
  initialRocketData?: any;
  initialRocketLeader?: string;
  initialRankingCategory?: string;
  initialRankingType?: string;
} = {}) {
  const isConvertedGuide = initialTab === 'ditto' || initialTab === 'eggs' || initialTab === 'research';
  const convertedSlug = initialTab === 'ditto' 
    ? 'ditto-disguises-guide' 
    : initialTab === 'eggs' 
      ? 'egg-hatching-guide' 
      : initialTab === 'research' 
        ? 'field-research-tasks-guide' 
        : initialArticleSlug;

  const [activeTab, setActiveTab] = useState<TabType>(isConvertedGuide ? 'guides' : (initialTab || 'events'));
  const [guideSlug, setGuideSlug] = useState<string | undefined>(convertedSlug);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(initialEventId || null);
  const [pokemonSearch, setPokemonSearch] = useState<string | null>(initialPokemonSearch || null);
  const [lang, setLang] = useState<Language>(initialLang || 'en');
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);
  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [reportCategory, setReportCategory] = useState<RotationCategory>('raids');
  const navigate = useAppNavigate();
  // Set to true once AdSense approves the website to restore ad placements
  const ENABLE_ADS = false;
  const showAds = ENABLE_ADS && activeTab !== 'settings' && activeTab !== 'admin';

  const [events, setEvents] = useState<EventData[]>(() => {
    if (initialEvents && initialEvents.length > 0) {
      return sanitizeEvents(initialEvents);
    }
    return sanitizeEvents(MOCK_EVENTS);
  });
  const [filterType, setFilterType] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'upcoming'>(() => {
    if (initialEventId) {
      const target = events.find(e => e.eventID === initialEventId);
      if (target && new Date() < new Date(target.start)) {
        return 'upcoming';
      }
    }
    return 'active';
  });
  const [viewMode, setViewMode] = useState<'list' | 'timeline'>(() => (initialEventId ? 'list' : 'timeline'));
  const [loading, setLoading] = useState<boolean>(false);

  const [_apiStatus, setApiStatus] = useState<'success' | 'fallback'>('fallback');
  const [scraperStatus, setScraperStatus] = useState<{
    lastScrapedAt: string | null;
    nextScrapeAt: string | null;
    isRunning: boolean;
    totalEvents: number;
  }>({ lastScrapedAt: null, nextScrapeAt: null, isRunning: false, totalEvents: 0 });

  // Sync status filter & scroll to target event when expandedEventId is specified
  useEffect(() => {
    if (!expandedEventId || loading || events.length === 0) return;

    const targetEvent = events.find(e => e.eventID === expandedEventId);
    if (targetEvent) {
      const now = new Date();
      const isUpcoming = now < new Date(targetEvent.start);
      if (isUpcoming && statusFilter !== 'upcoming') {
        setStatusFilter('upcoming');
      } else if (!isUpcoming && statusFilter !== 'active') {
        setStatusFilter('active');
      }
    }

    const timer = setTimeout(() => {
      const el = document.getElementById(`event-card-${expandedEventId}`) ||
                 document.querySelector(`[data-event-id="${expandedEventId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [expandedEventId, events, loading]);

  useEffect(() => {
    trackGAEvent('switch_tab', 'Navigation', activeTab);
  }, [activeTab]);

  useEffect(() => {
    const saved = safeLocalStorage.getItem('pogo_tracker_view_mode');
    if (saved === 'list' || saved === 'timeline') {
      setViewMode(saved);
    }
  }, []);

  useEffect(() => {
    safeLocalStorage.setItem('pogo_tracker_view_mode', viewMode);
  }, [viewMode]);

  useEffect(() => {
    if (initialTab === 'ditto') {
      setActiveTab('guides');
      setGuideSlug('ditto-disguises-guide');
    } else if (initialTab === 'eggs') {
      setActiveTab('guides');
      setGuideSlug('egg-hatching-guide');
    } else if (initialTab === 'research') {
      setActiveTab('guides');
      setGuideSlug('field-research-tasks-guide');
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialLang) {
      setLang(initialLang);
      safeLocalStorage.setItem('pogo_tracker_lang', initialLang);
    }
  }, [initialLang]);

  // Synchronize language, tab and event ID from URL on mount & popstate
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const path = window.location.pathname;
    const urlLang = getLangFromPath(path);
    const resolvedLang = urlLang || initialLang || (safeLocalStorage.getItem('pogo_tracker_lang') as Language) || detectUserLanguage();
    setLang(resolvedLang);
    safeLocalStorage.setItem('pogo_tracker_lang', resolvedLang);

    const urlTab = getTabFromUrlPath(path);
    if (urlTab) {
      if (urlTab === 'ditto') {
        setActiveTab('guides');
        setGuideSlug('ditto-disguises-guide');
      } else if (urlTab === 'eggs') {
        setActiveTab('guides');
        setGuideSlug('egg-hatching-guide');
      } else if (urlTab === 'research') {
        setActiveTab('guides');
        setGuideSlug('field-research-tasks-guide');
      } else {
        setActiveTab(urlTab);
      }
    }

    const urlEventId = getEventIdFromUrlPath(path) || initialEventId;
    if (urlEventId) {
      setExpandedEventId(urlEventId);
    }

    const urlPokemonSearch = getPokemonSearchFromUrlPath(path) || initialPokemonSearch;
    if (urlPokemonSearch) {
      setPokemonSearch(urlPokemonSearch);
    }

    const urlGuideSlug = getGuideSlugFromUrlPath(path);
    if (urlGuideSlug) {
      setGuideSlug(urlGuideSlug);
    }

    const isCapacitor = !!(window as any).Capacitor || 
                        window.location.protocol === 'capacitor:' || 
                        window.location.protocol === 'file:';

    // Automatically redirect root URL '/' or '/index.html' to canonical language route (e.g. '/en/events' or '/cs/events')
    if (!isCapacitor && (path === '/' || path === '' || path === '/index.html' || path === '/app.html')) {
      const targetPath = getUrlPathForTab(urlTab || activeTab, resolvedLang, urlEventId);
      if (window.location.pathname !== targetPath) {
        navigate.replace(targetPath);
      }
    }

    // Set initial page title, <html lang> and canonical meta on mount
    document.title = getPageTitle(urlTab || activeTab, resolvedLang);
    document.documentElement.lang = resolvedLang;
    updateHeadMeta(urlTab || activeTab, resolvedLang, urlEventId);
  }, []);

  const changeTab = (newTab: TabType) => {
    setActiveTab(newTab);
    if (newTab !== 'events') {
      setExpandedEventId(null);
    }
    if (newTab !== 'ranking') {
      setPokemonSearch(null);
    }
    if (newTab !== 'guides') {
      setGuideSlug(undefined);
    }
    if (typeof window !== 'undefined') {
      const isCapacitor = !!(window as any).Capacitor || 
                          window.location.protocol === 'capacitor:' || 
                          window.location.protocol === 'file:';
      const eventId = newTab === 'events' ? expandedEventId : null;
      const gSlug = newTab === 'guides' ? guideSlug : null;
      if (!isCapacitor) {
        const targetPath = getUrlPathForTab(newTab, lang, eventId, null, gSlug);
        if (window.location.pathname !== targetPath) {
          navigate.push(targetPath);
        }
      }
      document.title = getPageTitle(newTab, lang);
      updateHeadMeta(newTab, lang, eventId);
    }
  };

  const handleSelectGuideArticle = (slug: string | null) => {
    const newSlug = slug || undefined;
    setGuideSlug(newSlug);
    if (typeof window !== 'undefined') {
      const isCapacitor = !!(window as any).Capacitor || 
                          window.location.protocol === 'capacitor:' || 
                          window.location.protocol === 'file:';
      if (!isCapacitor) {
        const targetPath = getUrlPathForTab('guides', lang, null, null, newSlug);
        if (window.location.pathname !== targetPath) {
          navigate.push(targetPath);
        }
      }
      updateHeadMeta('guides', lang, null, null, newSlug);
    }
  };

  const handleEventToggleExpand = (eventID: string, expanded: boolean) => {
    const newExpandedId = expanded ? eventID : null;
    setExpandedEventId(newExpandedId);
    if (typeof window !== 'undefined') {
      const isCapacitor = !!(window as any).Capacitor || 
                          window.location.protocol === 'capacitor:' || 
                          window.location.protocol === 'file:';
      if (!isCapacitor) {
        const targetPath = getUrlPathForTab('events', lang, newExpandedId);
        if (window.location.pathname !== targetPath) {
          navigate.push(targetPath);
        }
      }
      const eventName = expanded ? events.find(e => e.eventID === eventID)?.name : null;
      document.title = getPageTitle('events', lang, eventName);
      updateHeadMeta('events', lang, newExpandedId);
    }
  };

  // Listen to browser Back/Forward (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const newTab = getTabFromUrlPath(window.location.pathname);
      setActiveTab(newTab);
      const urlLang = getLangFromPath(window.location.pathname);
      if (urlLang && urlLang !== lang) {
        setLang(urlLang);
        safeLocalStorage.setItem('pogo_tracker_lang', urlLang);
      }
      const urlGuideSlug = getGuideSlugFromUrlPath(window.location.pathname);
      setGuideSlug(urlGuideSlug || undefined);
      const urlEventId = getEventIdFromUrlPath(window.location.pathname);
      setExpandedEventId(urlEventId);
      // Update title and meta on browser back/forward
      const effectiveLang = urlLang || lang;
      document.title = getPageTitle(newTab, effectiveLang);
      updateHeadMeta(newTab, effectiveLang, urlEventId);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [lang]);
  
  const { theme, setTheme } = useTheme();

  const [timezone, setTimezone] = useState<string>('Europe/Prague');

  useEffect(() => {
    const saved = safeLocalStorage.getItem('pogo_tracker_timezone');
    if (saved) {
      setTimezone(saved);
    } else if (typeof window !== 'undefined') {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detectedTz) setTimezone(detectedTz);
    }
  }, []);

  const [filterModalInitialBoss, setFilterModalInitialBoss] = useState<string>('Palkia');

  const handleOpenFilterGenerator = (bossName?: string) => {
    if (bossName) {
      const cleanBoss = bossName.replace(/shadow|mega/gi, '').trim();
      setFilterModalInitialBoss(cleanBoss || bossName);
    }
    changeTab('filter');
  };

  const DEFAULT_VISIBLE_EVENTS: VisibleEventsPreference = useMemo(() => ({
    communityDays: true,
    spotlightHours: true,
    raidHours: true,
    raidBattles: true,
    rocketTakeovers: true,
    goBattleLeague: true,
    hatchDays: true,
    researchDays: true,
    showcases: true,
    maxMondays: true,
    majorEvents: true,
  }), []);

  const [visibleEvents, setVisibleEvents] = useState<VisibleEventsPreference>(DEFAULT_VISIBLE_EVENTS);
  const [hasHydratedVisibleEvents, setHasHydratedVisibleEvents] = useState(false);

  // Hydrate saved visible-event preferences post-mount (merging with defaults) before enabling persistence
  useEffect(() => {
    const raw = safeLocalStorage.getItem('pogo_tracker_visible_events');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const merged: VisibleEventsPreference = { ...DEFAULT_VISIBLE_EVENTS };
          (Object.keys(DEFAULT_VISIBLE_EVENTS) as Array<keyof VisibleEventsPreference>).forEach((key) => {
            if (typeof parsed[key] === 'boolean') {
              merged[key] = parsed[key];
            }
          });
          setVisibleEvents(merged);
        }
      } catch {
        // Ignore malformed preference JSON and keep defaults
      }
    }
    setHasHydratedVisibleEvents(true);
  }, [DEFAULT_VISIBLE_EVENTS]);

  useEffect(() => {
    if (!hasHydratedVisibleEvents) return;
    safeLocalStorage.setItem('pogo_tracker_visible_events', JSON.stringify(visibleEvents));
  }, [visibleEvents, hasHydratedVisibleEvents]);

  // Reactively track calendar filters and settings in Google Analytics
  useEffect(() => {
    if (activeTab === 'events') {
      trackGAEvent('change_filter_type', 'Calendar', filterType);
    }
  }, [filterType, activeTab]);

  useEffect(() => {
    if (activeTab === 'events') {
      trackGAEvent('change_status_filter', 'Calendar', statusFilter);
    }
  }, [statusFilter, activeTab]);

  useEffect(() => {
    trackGAEvent('change_language', 'Settings', lang);
    if (typeof window !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // Sync page title when expanded event changes or event data loads (e.g. deep link)
  useEffect(() => {
    if (typeof window === 'undefined' || !expandedEventId || activeTab !== 'events') return;
    const event = events.find(e => e.eventID === expandedEventId);
    if (event) {
      document.title = getPageTitle('events', lang, event.name);
    }
  }, [expandedEventId, events, lang, activeTab]);

  const toggleVisibleEvent = (key: keyof VisibleEventsPreference) => {
    setVisibleEvents(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const isEventVisible = useCallback((eventType: string): boolean => {
    const cleanType = eventType.toLowerCase();
    if (cleanType.includes('community-day') && !visibleEvents.communityDays) return false;
    if (cleanType.includes('spotlight-hour') && !visibleEvents.spotlightHours) return false;
    if (cleanType.includes('raid-hour') && !visibleEvents.raidHours) return false;
    if (cleanType.includes('raid-battles') && !visibleEvents.raidBattles) return false;
    if (cleanType.includes('rocket-takeover') && !visibleEvents.rocketTakeovers) return false;
    if ((cleanType.includes('battle-league') || cleanType.includes('battle-day')) && !visibleEvents.goBattleLeague) return false;
    if ((cleanType.includes('hatch') || cleanType.includes('egg')) && !visibleEvents.hatchDays) return false;
    if ((cleanType.includes('research-day') || cleanType.includes('limited-research') || cleanType.includes('breakthrough')) && !visibleEvents.researchDays) return false;
    if (cleanType.includes('showcase') && !visibleEvents.showcases) return false;
    if ((cleanType.includes('max-monday') || cleanType.includes('max-mondays')) && !visibleEvents.maxMondays) return false;
    
    const specificTypes = [
      'community-day', 'pokemon-spotlight-hour', 'raid-hour', 'raid-battles', 'rocket-takeover',
      'go-battle-league', 'go-battle-day', 'hatch-day', 'egg-hatching', 'research-day', 'limited-research', 'showcase',
      'max-monday', 'max-mondays'
    ];
    const isSpecific = specificTypes.some(t => cleanType.includes(t));
    if (!isSpecific && !visibleEvents.majorEvents) return false;
    return true;
  }, [visibleEvents]);
  
  const notificationsHook = useNotifications();
  const { triggerNotification, notifyNewEvents, addInAppNotification } = notificationsHook;

  // Poll scraper status every 5 minutes to show last update time (deduplicated with AppShell on mount)
  useEffect(() => {
    let active = true;
    const fetchScraperStatus = async (force = false) => {
      const data = await fetchSharedScraperStatus({ force });
      if (active && data) {
        setScraperStatus(data);
      }
    };

    void fetchScraperStatus(false); // Share initial mount request with AppShell
    const interval = setInterval(() => {
      void fetchScraperStatus(true);
    }, 5 * 60 * 1000); // Then refresh every 5 minutes
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const t = translations[lang] ?? translations['en'];

  const handleSetLang = (newLang: Language) => {
    setLang(newLang);
    safeLocalStorage.setItem('pogo_tracker_lang', newLang);

    if (typeof window !== 'undefined') {
      const isCapacitor = !!(window as any).Capacitor || 
                          window.location.protocol === 'capacitor:' || 
                          window.location.protocol === 'file:';
      const eventId = activeTab === 'events' ? expandedEventId : null;
      if (!isCapacitor) {
        const targetPath = getUrlPathForTab(activeTab, newLang, eventId);
        if (window.location.pathname !== targetPath) {
          navigate.push(targetPath);
        }
      }
      document.title = getPageTitle(activeTab, newLang);
      updateHeadMeta(activeTab, newLang, eventId);
    }
  };

  const adjustedEvents = useMemo<EventData[]>(() => {
    if (!timezone) return events;
    const offsetMs = getTargetTimezoneOffsetMs(timezone);
    if (offsetMs === 0) return events;
    
    const toLocalIsoString = (d: Date): string => {
      const pad = (n: number) => n.toString().padStart(2, '0');
      const year = d.getFullYear();
      const month = pad(d.getMonth() + 1);
      const day = pad(d.getDate());
      const hours = pad(d.getHours());
      const minutes = pad(d.getMinutes());
      const seconds = pad(d.getSeconds());
      const ms = d.getMilliseconds().toString().padStart(3, '0');
      return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${ms}`;
    };

    return events.map(e => {
      const startObj = new Date(e.start);
      const endObj = new Date(e.end);
      const adjStart = toLocalIsoString(new Date(startObj.getTime() - offsetMs));
      const adjEnd = toLocalIsoString(new Date(endObj.getTime() - offsetMs));
      return { ...e, start: adjStart, end: adjEnd };
    });
  }, [events, timezone]);

  const langRef = useRef<Language>(lang);
  langRef.current = lang;

  // Load cached events on startup (Offline-First) and fetch updates from PoGo Events API
  useEffect(() => {
    let cancelled = false;

    const loadCachedDataAndFetch = async () => {
      let cachedEvents: EventData[] = [];
      let isCacheValid = false;

      const detectNewlyAddedEvents = (freshEvents: any[]) => {
        const seenEventsStr = safeLocalStorage.getItem('pogo_tracker_seen_event_ids');
        let seenEventIds: string[] = [];
        if (seenEventsStr) {
          try {
            seenEventIds = JSON.parse(seenEventsStr);
          } catch (e) {
            console.error("Failed to parse seen event IDs", e);
          }
        }

        // First launch: store all current IDs as seen to avoid spamming
        if (seenEventIds.length === 0) {
          const initialIds = freshEvents.map(e => e.eventID);
          safeLocalStorage.setItem('pogo_tracker_seen_event_ids', JSON.stringify(initialIds));
          return;
        }

        const now = new Date();
        const newEvents = freshEvents.filter(e => {
          const isNotSeen = !seenEventIds.includes(e.eventID);
          const isNotExpired = new Date(e.end) >= now;
          return isNotSeen && isNotExpired;
        });

        // Fire batched notification via the hook (handles native + in-app)
        if (newEvents.length > 0) {
          notifyNewEvents(newEvents, langRef.current);
        }

        // Update seen list to full fresh list
        const updatedIds = freshEvents.map(e => e.eventID);
        safeLocalStorage.setItem('pogo_tracker_seen_event_ids', JSON.stringify(updatedIds));
      };

      // Deduplicated across AppShell & App via hydrateArtworkOverrides()
      void hydrateArtworkOverrides();

      // 1. Try to read from versioned localStorage cache (instant paint, then validate against backend scraper status)
      const EVENTS_CACHE_KEY = 'pogo_events_cache_v2';
      const EVENTS_CACHE_TIME_KEY = 'pogo_events_cache_time_v2';
      // Purge legacy v1 cache that could contain pre-fix synthetic events (Swinub/Necrozma)
      safeLocalStorage.removeItem('pogo_events_cache');
      safeLocalStorage.removeItem('pogo_events_cache_time');

      const cached = safeLocalStorage.getItem(EVENTS_CACHE_KEY);
      const cacheTime = safeLocalStorage.getItem(EVENTS_CACHE_TIME_KEY);
      const cacheTimeMs = cacheTime ? parseInt(cacheTime, 10) : 0;

      if (cached) {
        try {
          cachedEvents = JSON.parse(cached);
          if (Array.isArray(cachedEvents) && cachedEvents.length > 0) {
            if (!cancelled) {
              setEvents(sanitizeEvents(cachedEvents));
              setApiStatus('success');
              setLoading(false); // Render cache immediately
            }

            // Check if cache is fresh (< 15 min) AND backend hasn't run a newer scrape
            const ageMinutes = (Date.now() - cacheTimeMs) / (1000 * 60);
            if (cacheTimeMs > 0 && ageMinutes < 15) {
              const statusData = await fetchSharedScraperStatus();
              if (cancelled) return;
              if (statusData) {
                const lastScrapedMs = statusData.lastScrapedAt ? Date.parse(statusData.lastScrapedAt) : 0;
                if (!lastScrapedMs || lastScrapedMs <= cacheTimeMs) {
                  isCacheValid = true;
                }
              }
            }
          }
        } catch (e) {
          console.error("Failed to parse cached events", e);
        }
      }

      if (cancelled) return;

      // 2. Fetch from backend if cache is missing, stale, or backend scraped newer data
      if (!isCacheValid) {
        try {
          const response = await apiFetch('/api/events');
          if (cancelled) return;
          if (!response.ok) throw new Error('API request failed');
          const data = await response.json();
          if (cancelled) return;

          if (Array.isArray(data) && data.length > 0) {
            // Check for newly added events before updating state and cache
            detectNewlyAddedEvents(data);

            setEvents(sanitizeEvents(data));
            setApiStatus('success');
            safeLocalStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(data));
            safeLocalStorage.setItem(EVENTS_CACHE_TIME_KEY, Date.now().toString());
          } else if (cachedEvents.length === 0) {
            setEvents(sanitizeEvents(MOCK_EVENTS));
            setApiStatus('fallback');
          }
        } catch (e) {
          if (cancelled) return;
          console.error("API Fetch failed, using fallback:", e);
          if (cachedEvents.length > 0) {
            // Keep using cached data, but toggle status to fallback (offline)
            setApiStatus('fallback');
          } else {
            setEvents(sanitizeEvents(MOCK_EVENTS));
            setApiStatus('fallback');
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    };

    loadCachedDataAndFetch();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for admin events update signal to re-fetch fresh events list
  useEffect(() => {
    const handleEventsUpdated = async () => {
      console.log("Re-fetching events after admin update...");
      safeLocalStorage.removeItem('pogo_events_cache');
      safeLocalStorage.removeItem('pogo_events_cache_time');
      safeLocalStorage.removeItem('pogo_events_cache_v2');
      safeLocalStorage.removeItem('pogo_events_cache_time_v2');
      try {
        const response = await apiFetch('/api/events?nocache=true');
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data) && data.length > 0) {
            setEvents(sanitizeEvents(data));
            setApiStatus('success');
            safeLocalStorage.setItem('pogo_events_cache_v2', JSON.stringify(data));
            safeLocalStorage.setItem('pogo_events_cache_time_v2', Date.now().toString());
          }
        }
      } catch (err) {
        console.error("Failed to re-fetch events on update signal:", err);
      }
    };

    window.addEventListener('pogo_events_updated', handleEventsUpdated);
    return () => window.removeEventListener('pogo_events_updated', handleEventsUpdated);
  }, []);

  // Check for newly started events on load/refresh and trigger in-app notifications
  useEffect(() => {
    if (events.length === 0) return;

    const checkEventsForNotifications = () => {
      const now = new Date();
      const notificationLog = safeLocalStorage.getItem('pogo_tracker_notified_event_ids') || '[]';
      let notifiedIds: string[] = [];
      try { notifiedIds = JSON.parse(notificationLog); } catch(e) {}

      events.forEach(event => {
        const start = new Date(event.start);
        const end = new Date(event.end);

        // If event is active and has started in the last 24 hours
        // and we haven't notified yet
        if (now >= start && now <= end && !notifiedIds.includes(event.eventID)) {
          // Check if start is within the last 24h
          const timeSinceStartMs = now.getTime() - start.getTime();
          const oneDayMs = 24 * 60 * 60 * 1000;

          if (timeSinceStartMs < oneDayMs) {
            let bodyText = lang === 'cs'
              ? `Event ${event.name} právě probíhá! Otevřete aplikaci pro zobrazení meta doporučení.`
              : `Event ${event.name} is now active! Open the app to check raid counters and details.`;
            
            // Customize body based on event type
            if (event.eventType === 'pokemon-spotlight-hour') {
              bodyText = lang === 'cs'
                ? `Spotlight Hour pro ${event.name} právě běží! Rychle chytat!`
                : `Spotlight Hour for ${event.name} is running! Go catch 'em!`;
            } else if (event.eventType === 'raid-hour') {
              bodyText = lang === 'cs'
                ? `Raid Hour právě začíná! Připravte si Remote Passy.`
                : `Raid Hour has started! Get your Remote Passes ready.`;
            } else if (event.eventType === 'community-day') {
              bodyText = lang === 'cs'
                ? `${event.name} začíná! Získejte speciální evoluční útok!`
                : `${event.name} is starting! Evolve to get the special move!`;
            }

            addInAppNotification(
              lang === 'cs' ? `🔴 Začal event: ${event.name}` : `🔴 Active Event: ${event.name}`,
              bodyText,
              event.eventType
            );
            notifiedIds.push(event.eventID);
          }
        }
      });

      safeLocalStorage.setItem('pogo_tracker_notified_event_ids', JSON.stringify(notifiedIds));
    };

    // Delay checking slightly to allow state to settle
    const timeout = setTimeout(checkEventsForNotifications, 2000);
    return () => clearTimeout(timeout);
  }, [events, addInAppNotification, lang]);

  // Schedule native system notifications reactively
  useEffect(() => {
    if (events && events.length > 0) {
      notificationsHook.scheduleEventNotifications(events, lang);
    }
  }, [events, notificationsHook.permission, notificationsHook.preferences, lang]);

  const visibleAdjustedEvents = useMemo(
    () => adjustedEvents.filter(e => isEventVisible(e.eventType)),
    [adjustedEvents, isEventVisible]
  );

  // Category availability helper for current status tab events
  const currentStatusEvents = useMemo(() => {
    const now = new Date();
    if (statusFilter === 'active') {
      return visibleAdjustedEvents.filter(e => now >= new Date(e.start) && now <= new Date(e.end));
    }
    return visibleAdjustedEvents.filter(e => now < new Date(e.start));
  }, [visibleAdjustedEvents, statusFilter]);
  const specificCategoryTypes = ['community-day', 'pokemon-spotlight-hour', 'raid-hour'];

  const hasCommunityDay = visibleEvents.communityDays && currentStatusEvents.some(e => e.eventType === 'community-day');
  const hasSpotlightHour = visibleEvents.spotlightHours && currentStatusEvents.some(e => e.eventType === 'pokemon-spotlight-hour');
  const hasRaidHour = visibleEvents.raidHours && currentStatusEvents.some(e => e.eventType === 'raid-hour');
  const hasOtherCategory = visibleEvents.majorEvents && currentStatusEvents.some(e => !specificCategoryTypes.includes(e.eventType));

  const specificCategoryCount = (hasCommunityDay ? 1 : 0) +
                                (hasSpotlightHour ? 1 : 0) +
                                (hasRaidHour ? 1 : 0);

  const showFilterPills = specificCategoryCount > 0;

  useEffect(() => {
    if (filterType === 'all') return;
    const isCurrentVisible = 
      (filterType === 'community-day' && hasCommunityDay) ||
      (filterType === 'pokemon-spotlight-hour' && hasSpotlightHour) ||
      (filterType === 'raid-hour' && hasRaidHour) ||
      (filterType === 'other' && hasOtherCategory);

    if (!isCurrentVisible || !showFilterPills) {
      setFilterType('all');
    }
  }, [filterType, hasCommunityDay, hasSpotlightHour, hasRaidHour, hasOtherCategory, showFilterPills]);

  // Filter events by tab
  const filteredEvents = useMemo(() => {
    let list = [...visibleAdjustedEvents];

    // Filter and sort by status (active vs upcoming)
    const now = new Date();
    if (statusFilter === 'active') {
      list = list.filter(e => now >= new Date(e.start) && now <= new Date(e.end));
      list.sort((a, b) => new Date(a.end).getTime() - new Date(b.end).getTime());
    } else {
      list = list.filter(e => now < new Date(e.start));
      list.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    }

    // Filter by type if set
    if (filterType === 'all') {
      // Keep all events
    } else if (filterType === 'other') {
      const specificTypes = ['community-day', 'pokemon-spotlight-hour', 'raid-hour'];
      list = list.filter(e => !specificTypes.includes(e.eventType));
    } else {
      list = list.filter(e => e.eventType === filterType);
    }

    // Always pin the target expandedEventId at the top so /[lang]/events/[slug] renders its expanded card in SSR even if upcoming or ended
    if (expandedEventId) {
      const target = adjustedEvents.find(e => e.eventID === expandedEventId);
      if (target) {
        list = [target, ...list.filter(e => e.eventID !== expandedEventId)];
      }
    }

    return list;
  }, [adjustedEvents, visibleAdjustedEvents, statusFilter, filterType, expandedEventId]);

  return (
    <div className="content-layout-wrapper">
      <div className="app-main">
        {loading ? (
          <div className="loading-container">
            <div className="spinner"></div>
            <p>{t.loading_text}</p>
          </div>
        ) : (
            <>
              {activeTab === 'events' && (
                <div className="tab-content events-tab">
                  <header className="events-header-card">
                    <div className="events-header-bar">
                      <div className="events-header-text">
                        <h1 className="tab-seo-title">{t.tabs_events}</h1>
                      </div>
                      <div className="events-view-switcher" role="radiogroup" aria-label={t.settings_layout_title}>
                        <button 
                          type="button"
                          role="radio"
                          aria-checked={viewMode === 'list'}
                          className={`view-switch-btn ${viewMode === 'list' ? 'active' : ''}`}
                          onClick={() => setViewMode('list')}
                          title={t.settings_layout_list}
                          aria-label={t.settings_layout_list}
                        >
                          <LayoutList size={15} />
                          <span>{t.view_mode_list}</span>
                        </button>
                        <button 
                          type="button"
                          role="radio"
                          aria-checked={viewMode === 'timeline'}
                          className={`view-switch-btn ${viewMode === 'timeline' ? 'active' : ''}`}
                          onClick={() => setViewMode('timeline')}
                          title={t.settings_layout_timeline}
                          aria-label={t.settings_layout_timeline}
                        >
                          <Calendar size={15} />
                          <span>{t.view_mode_timeline}</span>
                        </button>
                      </div>
                    </div>
                    <p className="tab-seo-description events-subtitle">{t.seo_events_desc}</p>
                  </header>
                  {/* Active / Upcoming Status Tabs */}
                  {viewMode !== 'timeline' && (
                    <div className="status-tabs-container">
                      <button 
                        type="button"
                        className={`status-tab-btn ${statusFilter === 'active' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('active')}
                      >
                        <Play size={14} fill="currentColor" stroke="none" />
                        {t.status_active_tab}
                      </button>
                      <button 
                        type="button"
                        className={`status-tab-btn ${statusFilter === 'upcoming' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('upcoming')}
                      >
                        <Clock size={14} />
                        {t.status_upcoming_tab}
                      </button>
                    </div>
                  )}

                  {/* Event Category Filters - Only shown if specific sub-categories exist */}
                  {viewMode !== 'timeline' && showFilterPills && (
                    <div className="filter-pill-container" style={{ marginTop: '12px' }}>
                      <button className={`filter-pill ${filterType === 'all' ? 'active' : ''}`} onClick={() => setFilterType('all')}>{t.filter_all}</button>
                      {hasCommunityDay && (
                        <button className={`filter-pill ${filterType === 'community-day' ? 'active' : ''}`} onClick={() => setFilterType('community-day')}>{t.filter_cd}</button>
                      )}
                      {hasSpotlightHour && (
                        <button className={`filter-pill ${filterType === 'pokemon-spotlight-hour' ? 'active' : ''}`} onClick={() => setFilterType('pokemon-spotlight-hour')}>{t.filter_spotlight}</button>
                      )}
                      {hasRaidHour && (
                        <button className={`filter-pill ${filterType === 'raid-hour' ? 'active' : ''}`} onClick={() => setFilterType('raid-hour')}>{t.filter_raid_hour}</button>
                      )}
                      {hasOtherCategory && (
                        <button className={`filter-pill ${filterType === 'other' ? 'active' : ''}`} onClick={() => setFilterType('other')}>{t.filter_other}</button>
                      )}
                    </div>
                  )}

                  {/* Event Feed List or Timeline */}
                  {viewMode === 'timeline' ? (
                    <TimelineView 
                      events={visibleAdjustedEvents} 
                      lang={lang} 
                      timezone={timezone} 
                    />
                  ) : (
                    <div className="events-feed-list">
                      {filteredEvents.length === 0 ? (
                        <div className="empty-feed">
                          <p>{t.details_empty_category}</p>
                        </div>
                      ) : (
                        filteredEvents.map((event, index) => (
                          <EventCard 
                            key={event.eventID} 
                            event={event} 
                            lang={lang} 
                            timezone={timezone} 
                            defaultExpanded={event.eventID === expandedEventId}
                            useInline={event.eventID === expandedEventId}
                            priority={index === 0}
                            onOpenFilterGenerator={handleOpenFilterGenerator}
                            onToggleExpand={handleEventToggleExpand}
                          />
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'guides' && (
                <div className="tab-content guides-tab">
                  <GuidesView lang={lang} initialArticleSlug={guideSlug || initialArticleSlug} onSelectArticle={handleSelectGuideArticle} />
                </div>
              )}

              {activeTab === 'friends' && (
                <div className="tab-content friends-tab">
                  <FriendFinderView lang={lang} />
                </div>
              )}

              {activeTab === 'research' && (
                <div className="tab-content research-tab">
                  <FieldResearchView lang={lang} />
                </div>
              )}

              {activeTab === 'raid' && (
                <div className="tab-content raid-tab">
                  <RaidView
                    events={adjustedEvents}
                    lang={lang}
                    initialBosses={initialBosses}
                    initialExpandedBoss={initialExpandedBoss || initialPokemonSearch}
                    onOpenFilterGenerator={handleOpenFilterGenerator}
                    onOpenGuide={() => changeTab('guides')}
                  />
                </div>
              )}

              {activeTab === 'rocket' && (
                <div className="tab-content rocket-tab">
                  <RocketGuide
                    lang={lang}
                    initialRocketData={initialRocketData}
                    initialLeader={initialRocketLeader}
                    onOpenGuide={() => changeTab('guides')}
                  />
                </div>
              )}

              {activeTab === 'ditto' && (
                <div className="tab-content ditto-tab">
                  <DittoEggsView lang={lang} mode="ditto" />
                </div>
              )}

              {activeTab === 'eggs' && (
                <div className="tab-content eggs-tab">
                  <DittoEggsView lang={lang} mode="eggs" />
                </div>
              )}

              {activeTab === 'pokedex' && (
                <div className="tab-content pokedex-tab">
                  <PokedexView lang={lang} />
                </div>
              )}

              {activeTab === 'ranking' && (
                <div className="tab-content ranking-tab">
                  <PokemonRankingsView 
                    lang={lang} 
                    initialSearchQuery={pokemonSearch || initialPokemonSearch || ''}
                    initialCategory={initialRankingCategory}
                    initialSelectedType={initialRankingType}
                    onSearchChange={(query) => {
                      const newSearch = query.trim() || null;
                      setPokemonSearch(newSearch);
                      if (typeof window !== 'undefined') {
                        const isCapacitor = !!(window as any).Capacitor || 
                                            window.location.protocol === 'capacitor:' || 
                                            window.location.protocol === 'file:';
                        if (!isCapacitor) {
                          const targetPath = getUrlPathForTab('ranking', lang, null, newSearch);
                          if (window.location.pathname !== targetPath) {
                            navigate.replace(targetPath);
                          }
                        }
                      }
                    }}
                  />
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="tab-content settings-tab">
                  <NotificationSettings 
                    notificationsHook={notificationsHook} 
                    lang={lang} 
                    setLang={handleSetLang}
                    timezone={timezone}
                    setTimezone={setTimezone}
                    visibleEvents={visibleEvents}
                    toggleVisibleEvent={toggleVisibleEvent}
                    viewMode={viewMode}
                    setViewMode={setViewMode}
                    theme={theme}
                    setTheme={setTheme}
                  />
                </div>
              )}

              {activeTab === 'filter' && (
                <FilterGeneratorView lang={lang} initialRaidBoss={filterModalInitialBoss} />
              )}

              {activeTab === 'download' && (
                <div className="tab-content download-tab">
                  <DownloadAppView lang={lang} />
                </div>
              )}

              {activeTab === 'admin' && (
                <div className="tab-content admin-tab">
                  <Suspense fallback={<div className="loading-container"><div className="spinner"></div></div>}>
                    <AdminPanelView lang={lang} onBack={() => setActiveTab('events')} />
                  </Suspense>
                </div>
              )}

              {activeTab === '404' && (
                <div className="tab-content not-found-tab">
                  <NotFoundView lang={lang} onGoHome={() => changeTab('events')} />
                </div>
              )}
            </>
        )}
      </div>

      {/* Desktop Right Sidebar (Rendered only when ads are enabled) */}
      {showAds && (
        <aside className="desktop-right-sidebar">
          <div className="sidebar-widget-container">
            <AdContainer type="sidebar" slot="4561558504" lang={lang} />
          </div>

          <div className="sidebar-widget-container">
            <AdContainer type="rectangle" slot="3032854416" lang={lang} />
          </div>
        </aside>
      )}

      {/* Unobtrusive Crowdsourcing Rotation Report Trigger on rotation views */}
      {(activeTab === 'raid' || activeTab === 'rocket' || activeTab === 'eggs' || activeTab === 'research') && (
        <div style={{ display: 'flex', justifyContent: 'center', margin: '18px 0 6px 0' }}>
          <button
            type="button"
            onClick={() => {
              const cat: RotationCategory =
                activeTab === 'raid' ? 'raids' : activeTab === 'rocket' ? 'rocket' : activeTab === 'eggs' ? 'eggs' : 'research';
              setReportCategory(cat);
              setReportModalOpen(true);
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-secondary)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            🚩 {lang === 'cs' ? 'Nahlásit změnu rotace' : lang === 'ja' ? 'ローテーション変更を報告' : lang === 'ru' ? 'Сообщить об изменении ротации' : 'Report a Rotation Update'}
          </button>
        </div>
      )}

      {/* Phase 5 Crowdsourced Rotation Report Modal */}
      <RotationReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        lang={lang}
        defaultCategory={reportCategory}
      />

      {/* Legal Modals */}
      <LegalModals modalType={legalModal} lang={lang} onClose={() => setLegalModal(null)} />
    </div>
  );
}

export default App;
