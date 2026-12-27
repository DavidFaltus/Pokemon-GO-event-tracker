'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Swords,
  Filter,
  Gamepad2,
  BookOpen,
  Trophy,
  Sparkles,
  ChevronRight,
  Clock,
  Smartphone,
} from 'lucide-react';
import { apiFetch } from '../config';
import type { Language } from '../data/translations';
import type { EventData } from './EventCard';
import './SocialLinksHubView.css';

interface SocialLinksHubViewProps {
  lang: Language;
}

const COPY: Record<
  Language,
  {
    badge: string;
    title: string;
    subtitle: string;
    liveSection: string;
    toolsSection: string;
    liveTag: string;
    upcomingTag: string;
    viewAllEvents: string;
    tools: {
      events: { title: string; desc: string };
      raids: { title: string; desc: string };
      filter: { title: string; desc: string };
      pokedle: { title: string; desc: string };
      rankings: { title: string; desc: string };
      guides: { title: string; desc: string };
      download: { title: string; desc: string };
    };
  }
> = {
  en: {
    badge: 'OFFICIAL SOCIAL HUB',
    title: 'PoGo Events Tracker',
    subtitle: 'Live Pokémon GO countdowns, 100% IV tables, raid counters & search strings.',
    liveSection: 'Live & Upcoming Events',
    toolsSection: 'Most Popular Trainer Tools',
    liveTag: 'LIVE NOW',
    upcomingTag: 'UPCOMING',
    viewAllEvents: 'Open Full Event Calendar',
    tools: {
      events: { title: 'Event Calendar & Countdowns', desc: 'All active & upcoming events with shiny badges' },
      raids: { title: 'Live Raid Bosses & Counters', desc: 'Top PvE counters, 100% IV CP & duo/trio guides' },
      filter: { title: 'Search String Generator', desc: '1-click copy-paste inventory & PvP filters' },
      pokedle: { title: 'Daily Pokédle Challenge', desc: 'Guess today’s Pokémon & share your streak' },
      rankings: { title: 'PvP & PvE Meta Rankings', desc: 'Great, Ultra, Master League & Top Raid Attackers' },
      guides: { title: 'Interactive Trainer Guides', desc: 'Galarian Birds calculator, Mega XL & Rocket tips' },
      download: { title: 'Android App & Overlay', desc: 'Live IV & event tracker right on your phone' },
    },
  },
  ja: {
    badge: '公式リンクまとめ',
    title: 'PoGo Events Tracker',
    subtitle: 'ポケモンGOの開催中イベント、個体値100%表、レイド対策＆検索フィルター生成。',
    liveSection: '開催中・まもなく開催のイベント',
    toolsSection: '人気のトレーナー向けツール',
    liveTag: '開催中',
    upcomingTag: 'まもなく',
    viewAllEvents: 'すべてのイベントカレンダーを見る',
    tools: {
      events: { title: 'イベントカレンダー＆カウントダウン', desc: '開催中・予定イベントと色違い情報を一覧表示' },
      raids: { title: 'レイドボス＆最強対策ポケモン', desc: '個体値100% CP・弱点・少人数討伐ガイド' },
      filter: { title: '検索フィルター自動生成', desc: 'ボックス整理・PvP厳選文字列をワンタップコピー' },
      pokedle: { title: '毎日のPokédleクイズ', desc: '今日のポケモンを当ててスコアをシェアしよう' },
      rankings: { title: 'PvP・レイド最強ランキング', desc: 'スーパー・ハイパー・マスターリーグ＆タイプ別最強' },
      guides: { title: '攻略ガイド＆確率シミュレーター', desc: 'ガラル三鳥捕獲率計算・アメXL効率化など' },
      download: { title: 'Androidアプリをダウンロード', desc: 'スマホでいつでもイベント＆対策をチェック' },
    },
  },
  cs: {
    badge: 'OFICIÁLNÍ ROZCESTNÍK',
    title: 'PoGo Events Tracker',
    subtitle: 'Živé odpočty Pokémon GO eventů, tabulky 100% IV, raid countery a filtry.',
    liveSection: 'Aktuální & Nadcházející eventy',
    toolsSection: 'Nejoblíbenější nástroje',
    liveTag: 'PRÁVĚ BĚŽÍ',
    upcomingTag: 'BRZY',
    viewAllEvents: 'Otevřít celý kalendář eventů',
    tools: {
      events: { title: 'Kalendář eventů & Odpočty', desc: 'Všechny aktivní a plánované akce s přehledem Shiny' },
      raids: { title: 'Aktuální Raid Bossové & Countery', desc: 'Nejlepší útočníci, 100% IV CP a počty hráčů' },
      filter: { title: 'Generátor vyhledávacích filtrů', desc: 'Hotové search stringy do inventáře na 1 kliknutí' },
      pokedle: { title: 'Denní hra Pokédle', desc: 'Uhádni dnešního Pokémona a sdílej svou sérii' },
      rankings: { title: 'PvP & PvE Žebříčky', desc: 'Great, Ultra, Master League a nejlepší raid útočníci' },
      guides: { title: 'Interaktivní průvodci', desc: 'Galarian Birds kalkulačka, Mega XL a Rocket tipy' },
      download: { title: 'Android aplikace', desc: 'Živé odpočty a přehledy přímo v telefonu' },
    },
  },
  ru: {
    badge: 'ОФИЦИАЛЬНЫЕ ССЫЛКИ',
    title: 'PoGo Events Tracker',
    subtitle: 'Таймеры ивентов Pokémon GO, таблицы 100% IV, контр-пики рейдов и фильтры.',
    liveSection: 'Текущие и ближайшие ивенты',
    toolsSection: 'Популярные инструменты',
    liveTag: 'СЕЙЧАС',
    upcomingTag: 'СКОРО',
    viewAllEvents: 'Открыть календарь ивентов',
    tools: {
      events: { title: 'Календарь ивентов', desc: 'Активные и предстоящие события со значками Shiny' },
      raids: { title: 'Рейд-боссы и контр-пики', desc: 'Топ-атакеры, 100% IV CP и советы по составу' },
      filter: { title: 'Генератор фильтров поиска', desc: 'Готовые строки поиска для инвентаря в 1 клик' },
      pokedle: { title: 'Ежедневный Pokédle', desc: 'Угадай покемона дня и поделись результатом' },
      rankings: { title: 'Рейтинги PvP и PvE', desc: 'Great, Ultra, Master League и топ рейд-атакеров' },
      guides: { title: 'Интерактивные гайды', desc: 'Калькулятор Галарских птиц, XL конфеты и Rocket' },
      download: { title: 'Приложение для Android', desc: 'Все таймеры и гайды прямо на смартфоне' },
    },
  },
};

function getEventDisplayName(ev: EventData, lang: Language): string {
  const loc = (ev as any).localizedName;
  if (loc && typeof loc === 'object') {
    return loc[lang] || loc.en || ev.name;
  }
  return ev.name;
}

export const SocialLinksHubView: React.FC<SocialLinksHubViewProps> = ({ lang }) => {
  const t = COPY[lang] || COPY.en;
  const [featuredEvents, setFeaturedEvents] = useState<
    Array<{ event: EventData; isLive: boolean }>
  >([]);

  useEffect(() => {
    let active = true;
    const loadEvents = async () => {
      let list: EventData[] = [];
      try {
        const res = await apiFetch('/api/events');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) list = data;
        }
      } catch {}

      if (list.length === 0) {
        try {
          const fb = await fetch('/fallback/events.json');
          if (fb.ok) {
            const data = await fb.json();
            if (Array.isArray(data)) list = data;
          }
        } catch {}
      }

      if (!active || list.length === 0) return;

      const now = Date.now();
      const filtered = list
        .filter((ev) => {
          const type = (ev.eventType || '').toLowerCase();
          if (type === 'go-battle-league' || type === 'season') return false;
          const endMs = ev.end ? Date.parse(ev.end) : NaN;
          return Number.isNaN(endMs) || endMs > now;
        })
        .map((ev) => {
          const startMs = ev.start ? Date.parse(ev.start) : now;
          const endMs = ev.end ? Date.parse(ev.end) : now + 86400_000;
          const isLive = !Number.isNaN(startMs) && startMs <= now && endMs > now;
          return { event: ev, isLive, sortMs: Number.isNaN(startMs) ? now : startMs };
        })
        .sort((a, b) => {
          if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
          return a.sortMs - b.sortMs;
        })
        .slice(0, 4);

      setFeaturedEvents(filtered.map(({ event, isLive }) => ({ event, isLive })));
    };

    void loadEvents();
    return () => {
      active = false;
    };
  }, []);

  const toolLinks = [
    { href: `/${lang}/raids`, icon: Swords, accent: 'red', ...t.tools.raids },
    { href: `/${lang}/filter`, icon: Filter, accent: 'green', ...t.tools.filter },
    { href: `/${lang}/pokedle`, icon: Gamepad2, accent: 'purple', ...t.tools.pokedle },
    { href: `/${lang}/rankings`, icon: Trophy, accent: 'gold', ...t.tools.rankings },
    { href: `/${lang}/guides`, icon: BookOpen, accent: 'cyan', ...t.tools.guides },
    { href: `/${lang}/download`, icon: Smartphone, accent: 'purple', ...t.tools.download },
  ];

  return (
    <div className="social-links-hub">
      <header className="social-links-hero">
        <span className="social-links-badge">
          <Sparkles size={13} />
          <span>{t.badge}</span>
        </span>
        <h1 className="tab-seo-title social-links-title">{t.title}</h1>
        <p className="tab-seo-description social-links-subtitle">{t.subtitle}</p>
      </header>

      {featuredEvents.length > 0 && (
        <section className="social-links-section">
          <div className="social-links-section-head">
            <Clock size={16} />
            <h2>{t.liveSection}</h2>
          </div>
          <div className="social-links-event-list">
            {featuredEvents.map(({ event, isLive }) => (
              <Link
                key={event.eventID}
                href={`/${lang}/events/${encodeURIComponent(event.eventID)}`}
                className={`social-links-card social-links-event-card ${isLive ? 'is-live' : ''}`}
              >
                <div className="social-links-event-body">
                  <span className={`social-links-status-pill ${isLive ? 'live' : 'upcoming'}`}>
                    {isLive ? t.liveTag : t.upcomingTag}
                  </span>
                  <strong>{getEventDisplayName(event, lang)}</strong>
                </div>
                <ChevronRight size={18} className="social-links-arrow" />
              </Link>
            ))}
          </div>
          <Link href={`/${lang}/events`} className="social-links-primary-cta">
            <Calendar size={17} />
            <span>{t.viewAllEvents}</span>
            <ChevronRight size={17} />
          </Link>
        </section>
      )}

      <section className="social-links-section">
        <div className="social-links-section-head">
          <Sparkles size={16} />
          <h2>{t.toolsSection}</h2>
        </div>
        <div className="social-links-tools-grid">
          {toolLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="social-links-card social-links-tool-card">
                <div className={`social-links-tool-icon tone-${item.accent}`}>
                  <Icon size={20} />
                </div>
                <div className="social-links-tool-text">
                  <strong>{item.title}</strong>
                  <span>{item.desc}</span>
                </div>
                <ChevronRight size={18} className="social-links-arrow" />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
};
