'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import './NotFoundView.css';
import { translations, type Language } from '../data/translations';
import { PokeballLogo } from './PokeballLogo';
import {
  Calendar,
  Swords,
  Shield,
  BookOpen,
  Search,
  Trophy,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';

interface NotFoundViewProps {
  lang?: Language;
  onGoHome?: () => void;
}

const QUICK_NAV_LABELS: Record<
  Language,
  {
    sectionTitle: string;
    backBtn: string;
    rankingsLabel: string;
    eventsDesc: string;
    raidsDesc: string;
    rocketDesc: string;
    pokedexDesc: string;
    rankingsDesc: string;
    guidesDesc: string;
  }
> = {
  cs: {
    sectionTitle: 'Kam pokračovat',
    backBtn: 'Zpět na předchozí stránku',
    rankingsLabel: 'Žebříčky',
    eventsDesc: 'Aktivní a nadcházející akce',
    raidsDesc: 'Aktuální bossové a countery',
    rocketDesc: 'Giovanni, lídři a grunti',
    pokedexDesc: 'Kompletní profily Pokémonů',
    rankingsDesc: 'PvP a PvE meta žebříčky',
    guidesDesc: 'Tipy, mechaniky a návody',
  },
  en: {
    sectionTitle: 'Explore Instead',
    backBtn: 'Go Back',
    rankingsLabel: 'Rankings',
    eventsDesc: 'Live & upcoming events',
    raidsDesc: 'Current bosses & counters',
    rocketDesc: 'Giovanni, leaders & grunts',
    pokedexDesc: 'Complete Pokémon profiles',
    rankingsDesc: 'PvP & PvE meta rankings',
    guidesDesc: 'Tips, mechanics & guides',
  },
  ja: {
    sectionTitle: 'おすすめページ',
    backBtn: '前のページに戻る',
    rankingsLabel: 'ランキング',
    eventsDesc: '開催中・今後のイベント',
    raidsDesc: 'レイドボスと対策ポケモン',
    rocketDesc: 'サカキ・リーダー・したっぱ',
    pokedexDesc: 'ポケモン完全図鑑',
    rankingsDesc: 'PvP・PvE最強ランキング',
    guidesDesc: '攻略ガイドと解説記事',
  },
  ru: {
    sectionTitle: 'Куда перейти',
    backBtn: 'Назад',
    rankingsLabel: 'Рейтинги',
    eventsDesc: 'Текущие и будущие события',
    raidsDesc: 'Боссы рейдов и контры',
    rocketDesc: 'Джованни, лидеры и гранты',
    pokedexDesc: 'Полные профили покемонов',
    rankingsDesc: 'PvP и PvE рейтинги',
    guidesDesc: 'Гайды, советы и механики',
  },
};

function detectPathLanguage(fallback: Language): Language {
  if (typeof window === 'undefined') return fallback;
  const seg = (window.location.pathname || '').split('/')[1]?.toLowerCase();
  if (seg === 'cs' || seg === 'en' || seg === 'ja' || seg === 'ru') {
    return seg;
  }
  return fallback;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({ lang = 'cs', onGoHome }) => {
  const [activeLang, setActiveLang] = useState<Language>(lang);

  useEffect(() => {
    setActiveLang(detectPathLanguage(lang));
  }, [lang]);

  const t = translations[activeLang] || translations.cs;
  const navCopy = QUICK_NAV_LABELS[activeLang] || QUICK_NAV_LABELS.cs;

  const quickLinks = [
    {
      href: `/${activeLang}/events`,
      label: t.tabs_events,
      desc: navCopy.eventsDesc,
      icon: Calendar,
      accent: 'purple',
    },
    {
      href: `/${activeLang}/raids`,
      label: t.tabs_raid,
      desc: navCopy.raidsDesc,
      icon: Swords,
      accent: 'red',
    },
    {
      href: `/${activeLang}/rocket`,
      label: t.tabs_rocket,
      desc: navCopy.rocketDesc,
      icon: Shield,
      accent: 'violet',
    },
    {
      href: `/${activeLang}/pokedex`,
      label: t.tabs_pokedex,
      desc: navCopy.pokedexDesc,
      icon: Search,
      accent: 'cyan',
    },
    {
      href: `/${activeLang}/rankings`,
      label: navCopy.rankingsLabel,
      desc: navCopy.rankingsDesc,
      icon: Trophy,
      accent: 'gold',
    },
    {
      href: `/${activeLang}/guides`,
      label: t.tabs_guides,
      desc: navCopy.guidesDesc,
      icon: BookOpen,
      accent: 'green',
    },
  ];

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else if (typeof window !== 'undefined') {
      window.location.href = `/${activeLang}/events`;
    }
  };

  return (
    <div className="not-found-wrapper">
      <header className="not-found-topbar">
        <Link href={`/${activeLang}/events`} className="not-found-brand">
          <PokeballLogo size={30} />
          <span className="not-found-brand-name">PoGo Events</span>
        </Link>
        <div className="not-found-lang-pills" aria-label="Language">
          {(['cs', 'en', 'ja', 'ru'] as Language[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setActiveLang(code)}
              className={`not-found-lang-pill ${activeLang === code ? 'active' : ''}`}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <section className="not-found-card" aria-labelledby="not-found-heading">
        <div className="not-found-hero-col">
          <div className="not-found-visual">
            <div className="not-found-glow" />
            <div className="not-found-icon-wrapper">
              <PokeballLogo size={56} />
            </div>
            <div className="not-found-code-badge">404</div>
          </div>

          <h1 id="not-found-heading" className="not-found-title">
            {t.not_found_title}
          </h1>
          <div className="not-found-subtitle">{t.not_found_subtitle}</div>
          <p className="not-found-desc">{t.not_found_desc}</p>

          <div className="not-found-primary-actions">
            {onGoHome ? (
              <button type="button" onClick={onGoHome} className="not-found-btn-primary">
                <Calendar size={18} />
                <span>{t.not_found_home_btn}</span>
              </button>
            ) : (
              <Link href={`/${activeLang}/events`} className="not-found-btn-primary">
                <Calendar size={18} />
                <span>{t.not_found_home_btn}</span>
              </Link>
            )}

            <button type="button" onClick={handleBack} className="not-found-btn-ghost">
              <ArrowLeft size={16} />
              <span>{navCopy.backBtn}</span>
            </button>
          </div>
        </div>

        <div className="not-found-nav-col">
          <div className="not-found-nav-heading">{navCopy.sectionTitle}</div>
          <nav className="not-found-links-grid" aria-label={navCopy.sectionTitle}>
            {quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`not-found-tile not-found-tile--${item.accent}`}
                >
                  <div className="not-found-tile-icon">
                    <Icon size={20} />
                  </div>
                  <div className="not-found-tile-body">
                    <span className="not-found-tile-title">{item.label}</span>
                    <span className="not-found-tile-desc">{item.desc}</span>
                  </div>
                  <ChevronRight size={16} className="not-found-tile-arrow" />
                </Link>
              );
            })}
          </nav>
        </div>
      </section>
    </div>
  );
};
