'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { translations, type Language } from '../data/translations';
import { PokeballLogo } from './PokeballLogo';
import { Footer } from './Footer';
import { LegalModals, type LegalModalType } from './LegalModals';
import { Calendar, Swords, Shield, Clock, Egg, Sparkles, Trophy, Filter, Settings, BookOpen, Download, Users, ScrollText, Zap, X, Search, ChevronRight, Sun, Moon, Gamepad2 } from 'lucide-react';
import { fetchSharedScraperStatus } from '../utils/scraperStatusStore';
import { useTheme } from '../context/ThemeContext';
import { hydrateArtworkOverrides } from '../utils/costumeOverridesLoader';
import { safeStorage } from '../utils/safeStorage';
import { InstagramLogo, TikTokLogo } from './icons/SocialIcons';
import './EventsTheme.css';

export type TabType = 'events' | 'guides' | 'friends' | 'raid' | 'rocket' | 'research' | 'ditto' | 'eggs' | 'ranking' | 'pokedex' | 'pokedle' | 'filter' | 'settings' | 'admin' | 'download' | 'types' | 'soutez' | '404';

interface AppShellProps {
  children: React.ReactNode;
  lang: Language;
}

export const AppShell: React.FC<AppShellProps> = ({ children, lang }) => {
  const pathname = usePathname() || `/${lang}`;
  const t = translations[lang] || translations.en;
  const { theme, toggleTheme } = useTheme();
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);
  const [scraperStatus, setScraperStatus] = useState<{
    lastScrapedAt: string | null;
    nextScrapeAt: string | null;
    isRunning: boolean;
    totalEvents: number;
  }>({ lastScrapedAt: null, nextScrapeAt: null, isRunning: false, totalEvents: 0 });

  // Save active language preference
  useEffect(() => {
    if (typeof window !== 'undefined') {
      safeStorage.setItem('pogo_tracker_lang', lang);
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // Fetch status from API & hydrate public costume/icon overrides (non-blocking, deduplicated)
  useEffect(() => {
    let active = true;
    void fetchSharedScraperStatus().then((data) => {
      if (active && data) {
        setScraperStatus(data);
      }
    });
    void hydrateArtworkOverrides();
    return () => {
      active = false;
    };
  }, []);

  // Determine current active section from pathname
  const getActiveTab = (): TabType => {
    const cleanPath = pathname.toLowerCase();
    if (cleanPath.includes('/soutez')) return 'soutez';
    if (cleanPath.includes('/admin')) return 'admin';
    if (cleanPath.includes('/guides')) return 'guides';
    if (cleanPath.includes('/friends')) return 'friends';
    if (cleanPath.includes('/raids')) return 'raid';
    if (cleanPath.includes('/rocket')) return 'rocket';
    if (cleanPath.includes('/research')) return 'research';
    if (cleanPath.includes('/ditto')) return 'ditto';
    if (cleanPath.includes('/eggs')) return 'eggs';
    if (cleanPath.includes('/pokedle')) return 'pokedle';
    if (cleanPath.includes('/pokedex')) return 'pokedex';
    if (cleanPath.includes('/rankings') || cleanPath.includes('/pokemon')) return 'ranking';
    if (cleanPath.includes('/filter')) return 'filter';
    if (cleanPath.includes('/types')) return 'types';
    if (cleanPath.includes('/download') || cleanPath.includes('/app')) return 'download';
    if (cleanPath.includes('/settings')) return 'settings';
    return 'events';
  };

  const activeTab = getActiveTab();
  const layoutRef = useRef<HTMLDivElement>(null);

  // Performant, zero-rerender holographic Pokémon-card shimmer tracking across ALL routes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const node = layoutRef.current;
    if (!node) return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId: number | null = null;
    let scheduled = false;
    let targetX = 50;
    let targetY = 30;
    let active = 0;

    const flushHoloVars = () => {
      scheduled = false;
      rafId = null;
      const angle = 112 + (targetX - 50) * 0.68 + (targetY - 50) * 0.34;
      node.style.setProperty('--holo-x', `${targetX.toFixed(2)}%`);
      node.style.setProperty('--holo-y', `${targetY.toFixed(2)}%`);
      node.style.setProperty('--holo-angle', `${angle.toFixed(1)}deg`);
      node.style.setProperty('--holo-active', String(active));
    };

    const scheduleFlush = () => {
      if (!scheduled) {
        scheduled = true;
        rafId = window.requestAnimationFrame(flushHoloVars);
      }
    };

    const handlePointerMove = (e: PointerEvent | MouseEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = Math.max(0, Math.min(100, (e.clientX / w) * 100));
      targetY = Math.max(0, Math.min(100, (e.clientY / h) * 100));
      active = 1;
      scheduleFlush();
    };

    const handlePointerLeave = () => {
      active = 0;
      scheduleFlush();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    document.documentElement.addEventListener('mouseleave', handlePointerLeave, { passive: true });
    window.addEventListener('blur', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      document.documentElement.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      node.style.removeProperty('--holo-x');
      node.style.removeProperty('--holo-y');
      node.style.removeProperty('--holo-angle');
      node.style.removeProperty('--holo-active');
    };
  }, []);

  // Helper to build section path for a given language
  const getSectionPath = (targetLang: Language, section: TabType = activeTab): string => {
    if (section === 'admin') return '/admin';
    const prefix = `/${targetLang}`;
    switch (section) {
      case 'guides': return `${prefix}/guides`;
      case 'friends': return `${prefix}/friends`;
      case 'raid': return `${prefix}/raids`;
      case 'rocket': return `${prefix}/rocket`;
      case 'research': return `${prefix}/guides/field-research-tasks-guide`;
      case 'ranking': return `${prefix}/rankings`;
      case 'pokedex': return `${prefix}/pokedex`;
      case 'pokedle': return `${prefix}/pokedle`;
      case 'ditto': return `${prefix}/guides/ditto-disguises-guide`;
      case 'eggs': return `${prefix}/guides/egg-hatching-guide`;
      case 'filter': return `${prefix}/filter`;
      case 'types': return `${prefix}/rankings`;
      case 'download': return `${prefix}/download`;
      case 'settings': return `${prefix}/settings`;
      case 'events':
      default: return `${prefix}`;
    }
  };

  // Preserve exact subpage route when switching language (prevents 404s on /types/[type] and preserves /guides/[slug], /raids/[slug], /privacy, etc.)
  const getLanguageSwitchPath = (targetLang: Language): string => {
    if (!pathname || pathname === '/') return `/${targetLang}`;
    if (pathname.startsWith('/admin')) return '/admin';
    if (pathname.toLowerCase().includes('/soutez')) {
      return targetLang === 'cs' ? pathname : `/${targetLang}`;
    }
    const replaced = pathname.replace(/^\/(cs|en|ja|ru)(?=\/|$)/, `/${targetLang}`);
    if (replaced.startsWith(`/${targetLang}`)) {
      return replaced;
    }
    return getSectionPath(targetLang);
  };

  // Mobile Hub Menu State
  const [isHubOpen, setIsHubOpen] = useState(false);
  const [hubSearch, setHubSearch] = useState('');

  // Lock body scroll when mobile Hub is open
  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isHubOpen) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
    };
  }, [isHubOpen]);

  // Close Hub on ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isHubOpen) {
        setIsHubOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHubOpen]);

  // Close Hub whenever pathname changes
  useEffect(() => {
    setIsHubOpen(false);
    setHubSearch('');
  }, [pathname]);

  interface HubMenuItem {
    tab: TabType;
    icon: React.ReactNode;
    title: string;
    description?: string;
    category: 'live' | 'db' | 'tools';
    keywords: string[];
  }

  const hubMenuItems: HubMenuItem[] = [
    // Live events & research
    {
      tab: 'raid',
      icon: <Swords size={20} style={{ color: '#f87171' }} />,
      title: t.tabs_raid || 'Raidy',
      description: lang === 'cs' ? 'Aktuální raid bossové & countery' : (lang === 'ja' ? 'レイドボス・対策ポケモン' : (lang === 'ru' ? 'Рейд-боссы и контр-пики' : 'Current raid bosses & counters')),
      category: 'live',
      keywords: ['raid', 'raidy', 'boss', 'mega', 'primal', 'legendary', 'рейд', 'レイド']
    },
    {
      tab: 'rocket',
      icon: <Shield size={20} style={{ color: '#ef4444' }} />,
      title: t.tabs_rocket || 'Rocket',
      description: lang === 'cs' ? 'Grunti, lídři & Giovanni' : (lang === 'ja' ? 'したっぱ・リーダー・サカキ' : (lang === 'ru' ? 'Лидеры, бойцы и Джованни' : 'Grunts, Leaders & Giovanni')),
      category: 'live',
      keywords: ['rocket', 'rakeťáci', 'giovanni', 'cliff', 'sierra', 'arlo', 'shadow', 'grunt', 'stín', 'ракета', 'ロケット団']
    },
    // Database & mechanics
    {
      tab: 'pokedex',
      icon: <BookOpen size={20} style={{ color: '#38bdf8' }} />,
      title: t.tabs_pokedex || 'Pokédex',
      description: lang === 'cs' ? 'Všech 1 024+ Pokémonů, formy & statistiky' : (lang === 'ja' ? '全1,024匹のポケモン、フォルム、ステータス' : (lang === 'ru' ? 'Все 1024+ покемонов, формы и характеристики' : 'All 1,024+ Pokémon, forms & stats')),
      category: 'db',
      keywords: ['pokedex', 'pokédex', 'pokemon', 'pokémon', 'dynamax', 'gigantamax', 'mega', 'shadow', 'stats', 'покедекс', 'ポケモン図鑑']
    },
    {
      tab: 'guides',
      icon: <BookOpen size={20} style={{ color: '#2A75BB' }} />,
      title: t.tabs_guides || 'Průvodce',
      description: lang === 'cs' ? 'Návody, Ditto, Vejce & Polní výzkum' : (lang === 'ja' ? '攻略、メタモン、タマゴ、リサーチ' : (lang === 'ru' ? 'Гайды, Дитто, Яйца и Квесты' : 'Guides, Ditto, Eggs & Research')),
      category: 'db',
      keywords: ['guides', 'průvodce', 'návody', 'infografiky', 'infographics', 'tips', 'гайды', 'ガイド', 'ditto', 'maskování', 'disguise', 'eggs', 'vejce', 'líhnutí', 'research', 'výzkum', 'úkoly', 'field', 'quest']
    },
    // Tools & More
    {
      tab: 'pokedle',
      icon: <Gamepad2 size={20} style={{ color: '#FFCB05' }} />,
      title: (t as any).tabs_pokedle || 'PoGoDle',
      description: lang === 'cs' ? 'Denní hádací hra (Klasický, Hláška, Silueta)' : (lang === 'ja' ? '毎日ポケモン当てクイズ（3モード）' : (lang === 'ru' ? 'Ежедневная угадайка покемонов' : 'Daily Pokémon GO guessing game')),
      category: 'tools',
      keywords: ['pokedle', 'pogodle', 'hra', 'kviz', 'kvíz', 'game', 'quiz', 'wordle', 'hádanka', 'silueta', 'クイズ', 'игра', 'викторина']
    },
    {
      tab: 'filter',
      icon: <Filter size={20} style={{ color: '#06b6d4' }} />,
      title: t.tabs_filter || 'Generátor filtrů',
      description: lang === 'cs' ? 'Tvorba vlastních filtrů do hry' : (lang === 'ja' ? 'カスタム検索コード生成' : (lang === 'ru' ? 'Генератор поисковых строк' : 'Custom search strings')),
      category: 'tools',
      keywords: ['filter', 'filtr', 'generátor', 'search string', 'iv', 'hundo', 'pvp', 'фильтры', 'フィルター']
    },
    {
      tab: 'download',
      icon: <Download size={20} style={{ color: '#10b981' }} />,
      title: t.tabs_download || 'Stáhnout aplikaci',
      description: lang === 'cs' ? 'Instalace PWA nebo Android APK' : (lang === 'ja' ? 'PWA / APKアプリをインストール' : (lang === 'ru' ? 'Установка PWA / APK' : 'Install PWA or Android APK')),
      category: 'tools',
      keywords: ['download', 'stáhnout', 'aplikace', 'pwa', 'apk', 'install', 'приложение', 'アプリ']
    },
    {
      tab: 'settings',
      icon: <Settings size={20} style={{ color: '#94a3b8' }} />,
      title: t.tabs_settings || 'Nastavení',
      description: lang === 'cs' ? 'Notifikace, jazyk & téma' : (lang === 'ja' ? '通知、言語、テーマ設定' : (lang === 'ru' ? 'Уведомления, язык и тема' : 'Notifications, language & theme')),
      category: 'tools',
      keywords: ['settings', 'nastavení', 'jazyk', 'language', 'theme', 'notifications', 'notifikace', 'настройки', '設定']
    },
  ];

  const searchNormalized = hubSearch.trim().toLowerCase();
  const filteredHubItems = searchNormalized
    ? hubMenuItems.filter(item =>
        item.title.toLowerCase().includes(searchNormalized) ||
        (item.description && item.description.toLowerCase().includes(searchNormalized)) ||
        item.keywords.some(k => k.toLowerCase().includes(searchNormalized))
      )
    : hubMenuItems;

  return (
    <div ref={layoutRef} className="web-app-layout events-page-theme">
      <div className="events-holo-shimmer" aria-hidden="true" />
      {/* Desktop Left Sidebar Navigation */}
      <aside className="desktop-sidebar">
        <div className="sidebar-logo">
          <PokeballLogo size={28} />
          <span className="brand-title">PoGo Events</span>
        </div>
        <div className="sidebar-stats" style={{ minHeight: '44px' }}>
          {scraperStatus.lastScrapedAt && (
            <span
              title={scraperStatus.isRunning
                ? (lang === 'cs' ? 'Stahování dat...' : 'Fetching data...')
                : (lang === 'cs' ? `Příští aktualizace: ${new Date(scraperStatus.nextScrapeAt || '').toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}` : `Next update: ${new Date(scraperStatus.nextScrapeAt || '').toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`)}
              style={{
                fontSize: '10px',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                marginTop: '2px'
              }}
            >
              {scraperStatus.isRunning ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{
                    width: '6px', height: '6px', borderRadius: '50%',
                    background: 'var(--accent-color)',
                    animation: 'pulse 1.5s ease-in-out infinite'
                  }} />
                  {lang === 'cs' ? 'Aktualizuji...' : 'Updating...'}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={10} />
                  {lang === 'cs' ? 'Aktualizováno: ' : 'Updated: '}
                  {new Date(scraperStatus.lastScrapedAt).toLocaleTimeString(
                    lang === 'cs' ? 'cs-CZ' : 'en-US',
                    { hour: '2-digit', minute: '2-digit' }
                  )}
                </span>
              )}
            </span>
          )}

          {/* Language Switcher Links & Quick Theme Toggle */}
          <div className="sidebar-lang-switcher" style={{ display: 'flex', gap: '4px', marginTop: '6px', alignItems: 'center' }}>
            {(['cs', 'en', 'ja', 'ru'] as Language[]).map(l => (
              <Link
                key={l}
                href={getLanguageSwitchPath(l)}
                className={`lang-btn ${lang === l ? 'active' : ''}`}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 'bold',
                  borderRadius: '5px',
                  border: '1px solid var(--border-color)',
                  background: lang === l ? 'var(--accent-color)' : (theme === 'light' ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)'),
                  color: lang === l ? '#ffffff' : 'var(--text-muted)',
                  textTransform: 'uppercase',
                  transition: 'all 0.2s ease'
                }}
              >
                {l}
              </Link>
            ))}
            <button
              type="button"
              onClick={toggleTheme}
              className="theme-toggle-btn"
              title={theme === 'light' ? (lang === 'cs' ? 'Přepnout na tmavý režim' : 'Switch to Dark Mode') : (lang === 'cs' ? 'Přepnout na světlý režim' : 'Switch to Light Mode')}
              aria-label="Toggle theme mode"
              style={{
                padding: '2px 6px',
                marginLeft: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: theme === 'light' ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)',
                border: '1px solid var(--border-color)',
                borderRadius: '5px',
                color: theme === 'light' ? '#d97706' : '#38bdf8',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              {theme === 'light' ? <Sun size={12} /> : <Moon size={12} />}
            </button>
          </div>
        </div>

        {/* Sidebar Nav Items */}
        <nav className="sidebar-nav">
          <Link href={getSectionPath(lang, 'events')} className={`sidebar-nav-item ${activeTab === 'events' ? 'active' : ''}`}>
            <Calendar size={18} />
            <span>{t.tabs_events}</span>
          </Link>

          <Link href={getSectionPath(lang, 'pokedex')} className={`sidebar-nav-item ${activeTab === 'pokedex' ? 'active' : ''}`}>
            <BookOpen size={18} />
            <span>{t.tabs_pokedex || 'Pokédex'}</span>
          </Link>

          <Link href={getSectionPath(lang, 'pokedle')} className={`sidebar-nav-item ${activeTab === 'pokedle' ? 'active' : ''}`}>
            <Gamepad2 size={18} />
            <span>{(t as any).tabs_pokedle || 'PoGoDle'}</span>
          </Link>

          <Link href={getSectionPath(lang, 'ranking')} className={`sidebar-nav-item ${activeTab === 'ranking' ? 'active' : ''}`}>
            <Trophy size={18} />
            <span>{t.tabs_ranking}</span>
          </Link>

          <Link href={getSectionPath(lang, 'raid')} className={`sidebar-nav-item ${activeTab === 'raid' ? 'active' : ''}`}>
            <Swords size={18} />
            <span>{t.tabs_raid}</span>
          </Link>

          <Link href={getSectionPath(lang, 'rocket')} className={`sidebar-nav-item ${activeTab === 'rocket' ? 'active' : ''}`}>
            <Shield size={18} />
            <span>{t.tabs_rocket}</span>
          </Link>

          <Link href={getSectionPath(lang, 'filter')} className={`sidebar-nav-item ${activeTab === 'filter' ? 'active' : ''}`}>
            <Filter size={18} />
            <span>{t.tabs_filter}</span>
          </Link>

          <Link href={getSectionPath(lang, 'guides')} className={`sidebar-nav-item ${activeTab === 'guides' ? 'active' : ''}`}>
            <ScrollText size={18} />
            <span>{t.tabs_guides || 'Průvodce'}</span>
          </Link>

          <Link href={getSectionPath(lang, 'friends')} className={`sidebar-nav-item ${activeTab === 'friends' ? 'active' : ''}`}>
            <Users size={18} />
            <span>{t.tabs_friends || 'Přátelé & Kódy'}</span>
          </Link>

          <Link href={getSectionPath(lang, 'settings')} className={`sidebar-nav-item settings-item ${activeTab === 'settings' ? 'active' : ''}`}>
            <Settings size={18} />
            <span>{t.tabs_settings || 'Nastavení'}</span>
          </Link>
        </nav>

        {/* Desktop Sidebar Footer */}
        <div 
          className="sidebar-footer" 
          style={{ 
            marginTop: 'auto', 
            paddingTop: '14px', 
            borderTop: '1px solid var(--border-color)', 
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          {/* Subtle download button above social links */}
          <Link
            href={getSectionPath(lang, 'download')}
            className={`sidebar-download-pill-btn ${activeTab === 'download' ? 'active' : ''}`}
          >
            <Download size={15} />
            <span>{t.tabs_download || 'Stáhnout aplikaci'}</span>
          </Link>
          <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0, lineHeight: '1.4' }}>
            {lang === 'cs'
              ? 'Neoficiální komunitní průvodce pro Pokémon GO. Nemá žádné přidružení ke společnostem Niantic, Scopely, Nintendo ani The Pokémon Company.'
              : lang === 'ja'
                ? 'Pokémon GOの非公式ファンコミュニティガイドです。Niantic、Scopely、任天堂、株式会社ポケモンとは一切関係ありません。'
                : lang === 'ru'
                  ? 'Неофициальный фанатский проект по Pokémon GO. Не связан с Niantic, Scopely, Nintendo или The Pokémon Company.'
                  : 'Unofficial Pokémon GO fan guide and tracker. Not affiliated with Niantic, Scopely, Nintendo, or The Pokémon Company.'
            }
          </p>
          <div className="sidebar-social-flex" style={{ display: 'flex', gap: '10px', marginTop: '8px', justifyContent: 'center', alignItems: 'center' }}>
            <a 
              href="https://www.instagram.com/pogoevents/" 
              target="_blank" 
              rel="noopener noreferrer"
              title="Instagram @pogoevents"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: theme === 'light' ? '#475569' : '#cbd5e1', textDecoration: 'none', fontWeight: 600, transition: 'color 0.2s' }}
              onMouseOver={(e) => (e.currentTarget.style.color = '#38bdf8')}
              onMouseOut={(e) => (e.currentTarget.style.color = theme === 'light' ? '#475569' : '#cbd5e1')}
            >
              <InstagramLogo size={13} color={theme === 'light' ? '#475569' : '#ffffff'} />
              <span>Instagram</span>
            </a>
            <span style={{ color: 'var(--border-color)', fontSize: '10px' }}>•</span>
            <a 
              href="https://www.tiktok.com/@pogoevents2?lang=en" 
              target="_blank" 
              rel="noopener noreferrer"
              title="TikTok @pogoevents2"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: theme === 'light' ? '#475569' : '#cbd5e1', textDecoration: 'none', fontWeight: 600, transition: 'color 0.2s' }}
              onMouseOver={(e) => (e.currentTarget.style.color = '#38bdf8')}
              onMouseOut={(e) => (e.currentTarget.style.color = theme === 'light' ? '#475569' : '#cbd5e1')}
            >
              <TikTokLogo size={13} color={theme === 'light' ? '#475569' : '#ffffff'} />
              <span>TikTok</span>
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-content-wrapper">
        <header className="app-header">
          <div className="header-brand">
            <PokeballLogo size={24} />
            <span className="brand-title">PoGo Events</span>
          </div>

          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div className="header-lang-switcher" style={{ display: 'flex', gap: '4px' }}>
              {(['cs', 'en', 'ja', 'ru'] as Language[]).map(l => (
                <Link
                  key={l}
                  href={getLanguageSwitchPath(l)}
                  className={`lang-btn ${lang === l ? 'active' : ''}`}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: lang === l ? 'var(--accent-color)' : (theme === 'light' ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.05)'),
                    color: lang === l ? '#ffffff' : 'var(--text-muted)',
                    textTransform: 'uppercase'
                  }}
                >
                  {l}
                </Link>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="theme-toggle-btn"
              title={theme === 'light' ? (lang === 'cs' ? 'Přepnout na tmavý režim' : 'Switch to Dark Mode') : (lang === 'cs' ? 'Přepnout na světlý režim' : 'Switch to Light Mode')}
              aria-label="Toggle theme mode"
              style={{
                padding: '4px 7px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: theme === 'light' ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: theme === 'light' ? '#d97706' : '#38bdf8',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              {theme === 'light' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="app-page-content-wrapper">
          {children}
        </main>

        {/* Footer */}
        <Footer lang={lang} onOpenTab={() => {}} onOpenLegalModal={(type) => setLegalModal(type)} />

        {/* Mobile Bottom Navigation Bar (4 Pillars + Center Pokéball Hub) */}
        <nav className="bottom-nav" aria-label="Mobile Navigation">
          {/* Pillar 1: Events */}
          <Link
            href={getSectionPath(lang, 'events')}
            className={`nav-item ${activeTab === 'events' && !isHubOpen ? 'active' : ''}`}
            onClick={() => setIsHubOpen(false)}
          >
            <span className="nav-icon"><Calendar size={20} /></span>
            <span className="nav-text">{t.tabs_events}</span>
          </Link>

          {/* Pillar 2: Pokédex */}
          <Link
            href={getSectionPath(lang, 'pokedex')}
            className={`nav-item ${activeTab === 'pokedex' && !isHubOpen ? 'active' : ''}`}
            onClick={() => setIsHubOpen(false)}
          >
            <span className="nav-icon"><BookOpen size={20} /></span>
            <span className="nav-text">{t.tabs_pokedex || 'Pokédex'}</span>
          </Link>

          {/* Pillar Center: Pokéball Hub Button */}
          <button
            type="button"
            className={`nav-item nav-hub-trigger ${isHubOpen ? 'hub-active' : ''} ${
              !['events', 'pokedex', 'ranking', 'friends', 'admin', 'soutez'].includes(activeTab) ? 'subpage-active' : ''
            }`}
            onClick={() => setIsHubOpen(prev => !prev)}
            aria-label={t.tabs_menu || 'Menu'}
            aria-expanded={isHubOpen}
          >
            <div className="nav-hub-icon-wrapper">
              <PokeballLogo size={28} />
            </div>
            <span className="nav-text">{t.tabs_menu || 'Menu'}</span>
          </button>

          {/* Pillar 3: Rankings */}
          <Link
            href={getSectionPath(lang, 'ranking')}
            className={`nav-item ${activeTab === 'ranking' && !isHubOpen ? 'active' : ''}`}
            onClick={() => setIsHubOpen(false)}
          >
            <span className="nav-icon"><Trophy size={20} /></span>
            <span className="nav-text">{t.tabs_ranking}</span>
          </Link>

          {/* Pillar 4: Friends */}
          <Link
            href={getSectionPath(lang, 'friends')}
            className={`nav-item ${activeTab === 'friends' && !isHubOpen ? 'active' : ''}`}
            onClick={() => setIsHubOpen(false)}
          >
            <span className="nav-icon"><Users size={20} /></span>
            <span className="nav-text">
              {lang === 'en' ? 'Friends' : (t.tabs_friends ? t.tabs_friends.split('&')[0].trim() : 'Přátelé')}
            </span>
          </Link>
        </nav>

        {/* Mobile Nav Backdrop */}
        <div
          className={`mobile-nav-backdrop ${isHubOpen ? 'open' : ''}`}
          onClick={() => setIsHubOpen(false)}
          aria-hidden="true"
        />

        {/* Mobile Glass Hub Sheet */}
        <div
          className={`mobile-hub-sheet ${isHubOpen ? 'open' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label={t.tabs_menu || 'Menu'}
        >
          {/* Drag Handle & Header */}
          <div className="hub-sheet-header">
            <div className="hub-drag-pill" />
            <div className="hub-title-row">
              <div className="hub-brand-badge">
                <PokeballLogo size={24} />
                <span className="brand-title">PoGo Events</span>
              </div>
              <button
                type="button"
                className="hub-close-btn"
                onClick={() => setIsHubOpen(false)}
                aria-label={t.nav_close || 'Zavřít'}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* In-Menu Instant Search Bar */}
          <div className="hub-search-container">
            <Search size={16} className="hub-search-icon" />
            <input
              type="text"
              className="hub-search-input"
              value={hubSearch}
              onChange={(e) => setHubSearch(e.target.value)}
              placeholder={t.nav_search_placeholder || 'Hledat sekci nebo nástroj...'}
              autoComplete="off"
            />
            {hubSearch && (
              <button
                type="button"
                className="hub-search-clear"
                onClick={() => setHubSearch('')}
                aria-label="Vymazat"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Categorized Menu Items */}
          <div className="hub-sheet-content">
            {filteredHubItems.length === 0 ? (
              <div className="hub-empty-state">
                <p>{t.nav_no_results || 'Žádná sekce neodpovídá hledání'}</p>
              </div>
            ) : hubSearch.trim() ? (
              <div className="hub-category-section">
                <div className="hub-category-title">{t.nav_quick_access || 'Nalezené sekce'}</div>
                <div className="hub-grid">
                  {filteredHubItems.map((item) => (
                    <Link
                      key={item.tab}
                      href={getSectionPath(lang, item.tab)}
                      className={`hub-grid-item ${activeTab === item.tab ? 'active' : ''}`}
                      onClick={() => setIsHubOpen(false)}
                    >
                      <span className="hub-item-icon">{item.icon}</span>
                      <div className="hub-item-info">
                        <span className="hub-item-title">{item.title}</span>
                        {item.description && <span className="hub-item-desc">{item.description}</span>}
                      </div>
                      <ChevronRight size={16} className="hub-item-arrow" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* 1. Live Events & Research */}
                <div className="hub-category-section">
                  <div className="hub-category-title">{t.nav_cat_live || 'Živé akce & Výzkum'}</div>
                  <div className="hub-grid">
                    {hubMenuItems.filter(i => i.category === 'live').map((item) => (
                      <Link
                        key={item.tab}
                        href={getSectionPath(lang, item.tab)}
                        className={`hub-grid-item ${activeTab === item.tab ? 'active' : ''}`}
                        onClick={() => setIsHubOpen(false)}
                      >
                        <span className="hub-item-icon">{item.icon}</span>
                        <div className="hub-item-info">
                          <span className="hub-item-title">{item.title}</span>
                          {item.description && <span className="hub-item-desc">{item.description}</span>}
                        </div>
                        <ChevronRight size={16} className="hub-item-arrow" />
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 2. Database & Mechanics */}
                <div className="hub-category-section">
                  <div className="hub-category-title">{t.nav_cat_db || 'Databáze & Mechaniky'}</div>
                  <div className="hub-grid">
                    {hubMenuItems.filter(i => i.category === 'db').map((item) => (
                      <Link
                        key={item.tab}
                        href={getSectionPath(lang, item.tab)}
                        className={`hub-grid-item ${activeTab === item.tab ? 'active' : ''}`}
                        onClick={() => setIsHubOpen(false)}
                      >
                        <span className="hub-item-icon">{item.icon}</span>
                        <div className="hub-item-info">
                          <span className="hub-item-title">{item.title}</span>
                          {item.description && <span className="hub-item-desc">{item.description}</span>}
                        </div>
                        <ChevronRight size={16} className="hub-item-arrow" />
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3. Tools & More */}
                <div className="hub-category-section">
                  <div className="hub-category-title">{t.nav_cat_tools || 'Nástroje & Ostatní'}</div>
                  <div className="hub-grid">
                    {hubMenuItems.filter(i => i.category === 'tools').map((item) => (
                      <Link
                        key={item.tab}
                        href={getSectionPath(lang, item.tab)}
                        className={`hub-grid-item ${activeTab === item.tab ? 'active' : ''}`}
                        onClick={() => setIsHubOpen(false)}
                      >
                        <span className="hub-item-icon">{item.icon}</span>
                        <div className="hub-item-info">
                          <span className="hub-item-title">{item.title}</span>
                          {item.description && <span className="hub-item-desc">{item.description}</span>}
                        </div>
                        <ChevronRight size={16} className="hub-item-arrow" />
                      </Link>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Legal Modals */}
        <LegalModals modalType={legalModal} lang={lang} onClose={() => setLegalModal(null)} />
      </div>
    </div>
  );
};
