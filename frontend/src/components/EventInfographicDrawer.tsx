'use client';

import React, { useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Share2,
  X,
} from 'lucide-react';
import {
  CardErrorBoundary,
  shouldDisableExternalLinks,
  type EventData,
} from './EventCard';
import { SpotlightInfographic } from './SpotlightInfographic';
import { CommunityDayInfographic } from './CommunityDayInfographic';
import { RaidInfographic } from './RaidInfographic';
import { RocketInfographic } from './RocketInfographic';
import { MaxInfographic } from './MaxInfographic';
import { SeasonSummaryInfographic } from './SeasonSummaryInfographic';
import { EventInfographic } from './EventInfographic';
import type { Language } from '../data/translations';
import './EventInfographicDrawer.css';

interface EventInfographicDrawerProps {
  event: EventData;
  lang: Language;
  specialDetails?: any;
  searchString?: string;
}

const LABELS: Record<
  Language,
  {
    exportPng: string;
    hidePoster: string;
    addCalendar: string;
    copyFilter: string;
    copied: string;
    share: string;
    official: string;
    drawerTitle: string;
    close: string;
    errorMsg: string;
  }
> = {
  cs: {
    exportPng: 'Stáhnout infografiku PNG',
    hidePoster: 'Skrýt infografiku',
    addCalendar: 'Přidat do kalendáře',
    copyFilter: 'Kopírovat vyhledávací filtr',
    copied: 'Zkopírováno!',
    share: 'Sdílet',
    official: 'Oficiální oznámení',
    drawerTitle: 'Interaktivní infografika k exportu (PNG 4:5)',
    close: 'Zavřít',
    errorMsg: 'Nepodařilo se načíst infografiku události.',
  },
  en: {
    exportPng: 'Export Infographic PNG',
    hidePoster: 'Hide Infographic',
    addCalendar: 'Add to Calendar',
    copyFilter: 'Copy Search Filter',
    copied: 'Copied!',
    share: 'Share',
    official: 'Official Post',
    drawerTitle: 'Interactive Event Infographic Export (PNG 4:5)',
    close: 'Close',
    errorMsg: 'Unable to render event infographic.',
  },
  ja: {
    exportPng: 'インフォグラフィックPNG保存',
    hidePoster: '画像を閉じる',
    addCalendar: 'カレンダーに追加',
    copyFilter: '検索文字列をコピー',
    copied: 'コピーしました！',
    share: '共有',
    official: '公式お知らせ',
    drawerTitle: 'イベント画像エクスポート (PNG 4:5)',
    close: '閉じる',
    errorMsg: 'インフォグラフィックを読み込めませんでした。',
  },
  ru: {
    exportPng: 'Скачать инфографику PNG',
    hidePoster: 'Скрыть инфографику',
    addCalendar: 'В календарь',
    copyFilter: 'Копировать фильтр поиска',
    copied: 'Скопировано!',
    share: 'Поделиться',
    official: 'Официальный анонс',
    drawerTitle: 'Интерактивная инфографика события (PNG 4:5)',
    close: 'Закрыть',
    errorMsg: 'Не удалось загрузить инфографику события.',
  },
};

function formatUtcForGoogleCalendar(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function buildGoogleCalendarUrl(event: EventData, lang: Language): string {
  const title = event.localizedName?.[lang]?.trim() || event.name;
  const utcStart = formatUtcForGoogleCalendar(event.start);
  const utcEnd = formatUtcForGoogleCalendar(event.end || event.start);
  const eventUrl = `https://pogoevents.app/${lang}/events/${event.eventID}`;
  const details = `${title}\n${eventUrl}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    title
  )}&dates=${utcStart}/${utcEnd}&details=${encodeURIComponent(details)}&sf=true&output=xml`;
}

export const EventInfographicDrawer: React.FC<EventInfographicDrawerProps> = ({
  event,
  lang,
  specialDetails,
  searchString,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'filter' | 'link' | null>(null);
  const t = LABELS[lang] || LABELS.en;

  const copyToClipboard = async (value: string, kind: 'filter' | 'link') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const el = document.createElement('input');
        el.value = value;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedKind(kind);
      setTimeout(() => setCopiedKind(null), 2000);
    } catch {
      setCopiedKind(kind);
      setTimeout(() => setCopiedKind(null), 2000);
    }
  };

  const handleCopyLink = () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/${lang}/events/${event.eventID}`
        : `https://pogoevents.app/${lang}/events/${event.eventID}`;
    copyToClipboard(url, 'link');
  };

  const isLinkDisabled = shouldDisableExternalLinks(event);
  const officialTarget = !isLinkDisabled
    ? event.officialLink && /pokemongo(live)?\.com/i.test(event.officialLink)
      ? event.officialLink
      : event.link && /pokemongo(live)?\.com/i.test(event.link)
        ? event.link
        : ''
    : '';

  const renderLazyInfographic = () => {
    const type = (event.eventType || '').toLowerCase();
    const name = (event.name || '').toLowerCase();

    if (type === 'pokemon-spotlight-hour' || name.includes('spotlight')) {
      return <SpotlightInfographic event={event} lang={lang} />;
    }
    if (type === 'community-day' || name.includes('community day')) {
      return <CommunityDayInfographic event={event} lang={lang} />;
    }
    if (type.includes('raid') || name.includes('raid')) {
      return <RaidInfographic event={event} lang={lang} />;
    }
    if (type.includes('rocket') || name.includes('rocket')) {
      return <RocketInfographic event={event} lang={lang} />;
    }
    if (
      type.includes('max') ||
      type.includes('dynamax') ||
      name.includes('max monday') ||
      name.includes('max battle') ||
      name.includes('gigantamax')
    ) {
      return <MaxInfographic event={event} lang={lang} />;
    }
    if (
      type === 'season' ||
      type === 'go-pass' ||
      name.includes('season') ||
      type === 'ticket-event' ||
      name.includes('go pass') ||
      name.includes('battle pass')
    ) {
      return (
        <SeasonSummaryInfographic
          event={event}
          events={[event]}
          specialDetails={specialDetails}
          lang={lang}
        />
      );
    }
    return <EventInfographic event={event} lang={lang} specialDetails={specialDetails} />;
  };

  return (
    <div className="event-infographic-drawer">
      <div className="event-action-bar" role="toolbar" aria-label="Event Actions">
        <button
          type="button"
          className={`event-action-btn primary ${isOpen ? 'active' : ''}`}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
        >
          <Download size={15} />
          <span>{isOpen ? t.hidePoster : t.exportPng}</span>
          {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        <a
          href={buildGoogleCalendarUrl(event, lang)}
          target="_blank"
          rel="noopener noreferrer"
          className="event-action-btn"
        >
          <Calendar size={15} />
          <span>{t.addCalendar}</span>
        </a>

        {searchString && (
          <button
            type="button"
            className="event-action-btn accent-cyan"
            onClick={() => copyToClipboard(searchString, 'filter')}
            title={searchString}
          >
            {copiedKind === 'filter' ? <Check size={15} color="#22c55e" /> : <Copy size={15} />}
            <span>{copiedKind === 'filter' ? t.copied : t.copyFilter}</span>
          </button>
        )}

        <button type="button" className="event-action-btn" onClick={handleCopyLink}>
          {copiedKind === 'link' ? <Check size={15} color="#22c55e" /> : <Share2 size={15} />}
          <span>{copiedKind === 'link' ? t.copied : t.share}</span>
        </button>

        {officialTarget && (
          <a
            href={officialTarget}
            target="_blank"
            rel="noopener noreferrer"
            className="event-action-btn"
          >
            <ExternalLink size={15} />
            <span>{t.official}</span>
          </a>
        )}
      </div>

      {isOpen && (
        <div className="event-drawer-panel">
          <div className="event-drawer-header">
            <span className="event-drawer-title">{t.drawerTitle}</span>
            <button
              type="button"
              className="event-drawer-close-btn"
              onClick={() => setIsOpen(false)}
              aria-label={t.close}
            >
              <X size={16} />
              <span>{t.close}</span>
            </button>
          </div>
          <CardErrorBoundary fallbackMessage={t.errorMsg}>
            <div className="event-drawer-content">{renderLazyInfographic()}</div>
          </CardErrorBoundary>
        </div>
      )}
    </div>
  );
};
