'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Share2,
  Sparkles,
  Zap,
  Search,
  X,
  RotateCcw,
  Copy,
  Check,
  ArrowRight,
} from 'lucide-react';
import type { Language } from '../../data/translations';
import type { EventData } from '../EventCard';
import { EventInfographicRouter } from '../EventInfographicRouter';
import { MonthSummaryInfographic } from '../MonthSummaryInfographic';
import { AdminSocialAutomationTab } from '../AdminSocialAutomationTab';
import type { SocialPostJob } from './AdminSocialJobPreviewModal';
import { useDynamicEventDetails } from '../../hooks/useDynamicEventDetails';
import { resolveSpecialEventDetails } from '../../data/specialEvents';
import { copyTextToClipboard } from '../../utils/clipboard';

export type SocialSubTab = 'single' | 'summary' | 'automation';

interface AdminSocialTabProps {
  token: string;
  lang: Language;
  events: EventData[];
  formatLocalizedString: (val: any, targetLang?: Language) => string;
}

const MONTH_OPTIONS_CS = [
  { value: '0', label: 'Leden' },
  { value: '1', label: 'Únor' },
  { value: '2', label: 'Březen' },
  { value: '3', label: 'Duben' },
  { value: '4', label: 'Květen' },
  { value: '5', label: 'Červen' },
  { value: '6', label: 'Červenec' },
  { value: '7', label: 'Srpen' },
  { value: '8', label: 'Září' },
  { value: '9', label: 'Říjen' },
  { value: '10', label: 'Listopad' },
  { value: '11', label: 'Prosinec' },
];

const MONTH_OPTIONS_EN = [
  { value: '0', label: 'January' },
  { value: '1', label: 'February' },
  { value: '2', label: 'March' },
  { value: '3', label: 'April' },
  { value: '4', label: 'May' },
  { value: '5', label: 'June' },
  { value: '6', label: 'July' },
  { value: '7', label: 'August' },
  { value: '8', label: 'September' },
  { value: '9', label: 'October' },
  { value: '10', label: 'November' },
  { value: '11', label: 'December' },
];

const SOCIAL_I18N: Record<Language, {
  title: string;
  subtitle: string;
  subSingle: string;
  subSummary: string;
  subAutomation: string;
  searchPlaceholder: string;
  resetFilters: string;
  monthLabel: string;
  allMonths: string;
  yearLabel: string;
  allYears: string;
  typeLabel: string;
  allTypes: string;
  statusLabel: string;
  allStatuses: string;
  upcoming: string;
  active: string;
  past: string;
  selectEventLabel: string;
  foundCount: (n: number) => string;
  selectPlaceholder: (n: number) => string;
  infographicHeading: string;
  captionLabel: string;
  copyCaption: string;
  copied: string;
  autoQueueHintTitle: string;
  autoQueueHintDesc: string;
  openAutoQueue: string;
  selectEventPrompt: string;
}> = {
  cs: {
    title: 'Sociální sítě & Infografiky (IG / TikTok / X)',
    subtitle: 'Generujte infografiky a popisky pro jednotlivé události, měsíční přehledy nebo spravujte automatické postování.',
    subSingle: 'Infografika události',
    subSummary: 'Týdenní & Měsíční shrnutí',
    subAutomation: 'Auto-Post Fronta (EN/JA)',
    searchPlaceholder: 'Hledat událost podle názvu, Pokémona či typu...',
    resetFilters: 'Reset filtrů',
    monthLabel: 'Měsíc:',
    allMonths: 'Všechny měsíce',
    yearLabel: 'Rok:',
    allYears: 'Všechny roky',
    typeLabel: 'Typ události:',
    allTypes: 'Všechny typy',
    statusLabel: 'Stav:',
    allStatuses: 'Všechny stavy',
    upcoming: 'Nadcházející',
    active: 'Probíhající',
    past: 'Uplynulé',
    selectEventLabel: '1. Vyberte událost ze seznamu:',
    foundCount: (n) => `Nalezeno: ${n} událostí`,
    selectPlaceholder: (n) => `-- Vyberte událost (${n} dostupných) --`,
    infographicHeading: 'Generátor & Náhled Infografiky (4:5)',
    captionLabel: 'Popisek pro Instagram / TikTok:',
    copyCaption: 'Zkopírovat popisek',
    copied: 'Zkopírováno!',
    autoQueueHintTitle: 'Automatická publikace (IG, TikTok, X)',
    autoQueueHintDesc: 'Plánování a přímé API publikování bez externích webhooků probíhá v záložce Auto-Post Fronta.',
    openAutoQueue: 'Otevřít Auto-Post frontu',
    selectEventPrompt: 'Vyberte událost ze seznamu výše pro generování infografiky a popisku.',
  },
  en: {
    title: 'Social Media & Infographics (IG / TikTok / X)',
    subtitle: 'Generate event posters and captions, weekly/monthly summaries, or manage native API auto-posting.',
    subSingle: 'Single Event Infographic',
    subSummary: 'Weekly & Monthly Summaries',
    subAutomation: 'Auto-Post Queue (EN/JA)',
    searchPlaceholder: 'Search event by title, Pokémon or type...',
    resetFilters: 'Reset Filters',
    monthLabel: 'Month:',
    allMonths: 'All Months',
    yearLabel: 'Year:',
    allYears: 'All Years',
    typeLabel: 'Event Type:',
    allTypes: 'All Types',
    statusLabel: 'Status:',
    allStatuses: 'All Statuses',
    upcoming: 'Upcoming',
    active: 'Active',
    past: 'Past',
    selectEventLabel: '1. Select Event:',
    foundCount: (n) => `Found: ${n} events`,
    selectPlaceholder: (n) => `-- Select an event (${n} available) --`,
    infographicHeading: 'Live Event Infographic Generator (4:5)',
    captionLabel: 'Instagram / TikTok Caption:',
    copyCaption: 'Copy Caption',
    copied: 'Copied!',
    autoQueueHintTitle: 'Native Auto-Publishing (IG, TikTok, X)',
    autoQueueHintDesc: 'Schedule renders and publish directly via OAuth APIs in the Auto-Post Queue tab.',
    openAutoQueue: 'Open Auto-Post Queue',
    selectEventPrompt: 'Select an event above to generate captions and infographics.',
  },
  ja: {
    title: 'SNS・インフォグラフィック (IG / TikTok / X)',
    subtitle: 'イベント別のインフォグラフィックや投稿文、月間まとめ、自動投稿キューを管理します。',
    subSingle: 'イベント別インフォグラフィック',
    subSummary: '週間＆月間まとめ',
    subAutomation: '自動投稿キュー (EN/JA)',
    searchPlaceholder: 'イベント名・ポケモン・種類で検索...',
    resetFilters: 'フィルターをリセット',
    monthLabel: '月:',
    allMonths: 'すべての月',
    yearLabel: '年:',
    allYears: 'すべての年',
    typeLabel: 'イベント種類:',
    allTypes: 'すべての種類',
    statusLabel: '状態:',
    allStatuses: 'すべて',
    upcoming: '開催予定',
    active: '開催中',
    past: '終了済み',
    selectEventLabel: '1. イベントを選択:',
    foundCount: (n) => `該当: ${n} 件`,
    selectPlaceholder: (n) => `-- イベントを選択 (${n} 件) --`,
    infographicHeading: 'イベントインフォグラフィック (4:5)',
    captionLabel: 'Instagram / TikTok 投稿文:',
    copyCaption: '投稿文をコピー',
    copied: 'コピーしました!',
    autoQueueHintTitle: '自動投稿パイプライン (IG / TikTok / X)',
    autoQueueHintDesc: 'OAuth APIによる直接投稿・スケジュール管理は自動投稿キューから行えます。',
    openAutoQueue: '自動投稿キューを開く',
    selectEventPrompt: '上のリストからイベントを選択してください。',
  },
  ru: {
    title: 'Соцсети и инфографики (IG / TikTok / X)',
    subtitle: 'Создание постеров и описаний для событий, сводок и управление автопостингом.',
    subSingle: 'Инфографика события',
    subSummary: 'Сводки недели и месяца',
    subAutomation: 'Очередь автопоста (EN/JA)',
    searchPlaceholder: 'Поиск события по названию, покемону или типу...',
    resetFilters: 'Сбросить фильтры',
    monthLabel: 'Месяц:',
    allMonths: 'Все месяцы',
    yearLabel: 'Год:',
    allYears: 'Все годы',
    typeLabel: 'Тип события:',
    allTypes: 'Все типы',
    statusLabel: 'Статус:',
    allStatuses: 'Все статусы',
    upcoming: 'Предстоящие',
    active: 'Активные',
    past: 'Прошедшие',
    selectEventLabel: '1. Выберите событие:',
    foundCount: (n) => `Найдено: ${n}`,
    selectPlaceholder: (n) => `-- Выберите событие (доступно: ${n}) --`,
    infographicHeading: 'Генератор инфографики (4:5)',
    captionLabel: 'Текст для Instagram / TikTok:',
    copyCaption: 'Копировать текст',
    copied: 'Скопировано!',
    autoQueueHintTitle: 'Автопубликация (IG, TikTok, X)',
    autoQueueHintDesc: 'Планирование и прямая публикация через API доступны во вкладке «Очередь автопоста».',
    openAutoQueue: 'Открыть очередь автопоста',
    selectEventPrompt: 'Выберите событие выше, чтобы создать инфографику и текст.',
  },
};

const generateSocialCaption = (
  event: EventData,
  lang: Language,
  formatLocalizedString: (val: any, targetLang?: Language) => string
): string => {
  const nameStr = formatLocalizedString(event.name, lang);
  const typeStr = event.eventType || 'Event';
  const locale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
  const startStr = new Date(event.start).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const endStr = new Date(event.end).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const cleanType = typeStr.replace(/[^a-zA-Z0-9]/g, '');
  const cleanName = nameStr.replace(/[^a-zA-Z0-9]/g, '');

  if (lang === 'cs') {
    return `🎉 Událost: ${nameStr} v Pokémon GO! 📱\n\n📅 Trvání: ${startStr} – ${endStr}\n⚡ Typ události: ${typeStr}\n\n✨ Sleduj podrobného průvodce, bossy v raidech, bonusy a nejlepší counters přímo v naší aplikaci!\n👉 https://pogoevents.app\n\n#PokemonGO #PogoEvents #Pokemon #GottaCatchEmAll #${cleanType} #${cleanName} #PokemonGOCzech #PogoCS`;
  }

  return `🎉 Event: ${nameStr} in Pokémon GO! 📱\n\n📅 Date: ${startStr} – ${endStr}\n⚡ Category: ${typeStr}\n\n✨ Check full event guide, raid bosses, counters, and bonuses in our app!\n👉 https://pogoevents.app\n\n#PokemonGO #PogoEvents #Pokemon #GottaCatchEmAll #${cleanType} #${cleanName}`;
};

export const AdminSocialTab: React.FC<AdminSocialTabProps> = ({
  token,
  lang,
  events,
  formatLocalizedString,
}) => {
  const t = SOCIAL_I18N[lang] || SOCIAL_I18N.en;
  const [socialSubTab, setSocialSubTab] = useState<SocialSubTab>('single');
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'upcoming' | 'active' | 'past'>('all');
  const [copied, setCopied] = useState<boolean>(false);
  const [captionText, setCaptionText] = useState<string>('');
  const [summaryEditorTarget, setSummaryEditorTarget] = useState<{
    mode: 'weekly' | 'monthly';
    referenceDate?: string;
    nonce: number;
  } | null>(null);

  const handleOpenInInfographicEditor = (job: SocialPostJob) => {
    const isSummary =
      job.wave === 'weekly_summary' ||
      job.wave === 'monthly_summary' ||
      Boolean(job.summaryMeta);

    if (isSummary) {
      const mode: 'weekly' | 'monthly' =
        job.summaryMeta?.kind || (job.wave === 'monthly_summary' ? 'monthly' : 'weekly');
      setSummaryEditorTarget({
        mode,
        referenceDate: job.summaryMeta?.referenceDate || job.scheduledFor?.slice(0, 10),
        nonce: Date.now(),
      });
      setSocialSubTab('summary');
      return;
    }

    setSearchQuery('');
    setFilterMonth('all');
    setFilterYear('all');
    setFilterType('all');
    setFilterStatus('all');
    setSelectedEventId(job.eventID);
    setSocialSubTab('single');
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    events.forEach((e) => {
      if (e.start) {
        const y = new Date(e.start).getFullYear();
        if (!Number.isNaN(y)) years.add(y.toString());
      }
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [events]);

  const availableTypes = useMemo(() => {
    const types = new Set<string>();
    events.forEach((e) => {
      if (e.eventType) types.add(e.eventType);
    });
    return Array.from(types).sort();
  }, [events]);

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    return events.filter((e) => {
      const startDate = new Date(e.start);
      const endDate = new Date(e.end);
      const startMs = startDate.getTime();
      const endMs = endDate.getTime();

      if (filterYear !== 'all' && startDate.getFullYear().toString() !== filterYear) return false;
      if (filterMonth !== 'all' && startDate.getMonth().toString() !== filterMonth) return false;
      if (filterType !== 'all' && e.eventType !== filterType) return false;

      if (filterStatus === 'upcoming' && startMs <= now) return false;
      if (filterStatus === 'active' && (startMs > now || endMs < now)) return false;
      if (filterStatus === 'past' && endMs >= now) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const name = formatLocalizedString(e.name, lang).toLowerCase();
        const type = (e.eventType || '').toLowerCase();
        if (!name.includes(q) && !type.includes(q) && !e.eventID.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [events, filterYear, filterMonth, filterType, filterStatus, searchQuery, lang, formatLocalizedString]);

  const selectedEvent = events.find((e) => e.eventID === selectedEventId) || null;
  const { details: dynamicDetails } = useDynamicEventDetails(
    selectedEvent?.eventID || '',
    selectedEvent?.link || '',
    Boolean(selectedEvent),
    typeof selectedEvent?.name === 'string' ? selectedEvent.name : undefined
  );
  const specialDetails = selectedEvent
    ? resolveSpecialEventDetails(
        selectedEvent.eventID,
        typeof selectedEvent.name === 'string' ? selectedEvent.name : '',
        dynamicDetails
      )
    : null;

  useEffect(() => {
    if (selectedEvent) {
      setCaptionText(generateSocialCaption(selectedEvent, lang, formatLocalizedString));
    } else {
      setCaptionText('');
    }
  }, [selectedEvent, lang, formatLocalizedString]);

  const hasFilters =
    Boolean(searchQuery) ||
    filterMonth !== 'all' ||
    filterYear !== 'all' ||
    filterType !== 'all' ||
    filterStatus !== 'all';

  return (
    <div className="admin-workspace-stack">
      <div className="admin-surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div className="admin-panel-title-group">
          <h3 className="admin-panel-title">
            <Share2 size={22} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <span>{t.title}</span>
          </h3>
          <p className="admin-panel-subtitle">{t.subtitle}</p>
        </div>

        {/* Sub-tab Navigation Bar */}
        <div className="admin-subtab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={socialSubTab === 'single'}
            className={`admin-subtab-btn ${socialSubTab === 'single' ? 'active' : ''}`}
            onClick={() => setSocialSubTab('single')}
          >
            <Share2 size={15} />
            <span>{t.subSingle}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={socialSubTab === 'summary'}
            className={`admin-subtab-btn ${socialSubTab === 'summary' ? 'active' : ''}`}
            onClick={() => setSocialSubTab('summary')}
          >
            <Sparkles size={15} />
            <span>{t.subSummary}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={socialSubTab === 'automation'}
            className={`admin-subtab-btn ${socialSubTab === 'automation' ? 'active' : ''}`}
            onClick={() => setSocialSubTab('automation')}
          >
            <Zap size={15} />
            <span>{t.subAutomation}</span>
          </button>
        </div>

        {socialSubTab === 'single' && (
          <div className="admin-workspace-stack">
            {/* Search & Filter Controls */}
            <div className="admin-subcard" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div className="search-box-container" style={{ flex: 1, minWidth: '220px' }}>
                  <Search size={16} className="search-icon" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="admin-search-input"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '4px',
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {hasFilters && (
                  <button
                    type="button"
                    className="admin-btn btn-danger admin-btn-compact"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterMonth('all');
                      setFilterYear('all');
                      setFilterType('all');
                      setFilterStatus('all');
                    }}
                  >
                    <RotateCcw size={13} />
                    <span>{t.resetFilters}</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', alignItems: 'start' }}>
                <div className="form-field">
                  <label>📅 {t.monthLabel}</label>
                  <select
                    value={filterMonth}
                    onChange={(e) => setFilterMonth(e.target.value)}
                    className="admin-select"
                  >
                    <option value="all">{t.allMonths}</option>
                    {(lang === 'cs' ? MONTH_OPTIONS_CS : MONTH_OPTIONS_EN).map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label>🗓️ {t.yearLabel}</label>
                  <select
                    value={filterYear}
                    onChange={(e) => setFilterYear(e.target.value)}
                    className="admin-select"
                  >
                    <option value="all">{t.allYears}</option>
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label>⚡ {t.typeLabel}</label>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="admin-select"
                  >
                    <option value="all">{t.allTypes}</option>
                    {availableTypes.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label>⏳ {t.statusLabel}</label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as any)}
                    className="admin-select"
                  >
                    <option value="all">{t.allStatuses}</option>
                    <option value="upcoming">{t.upcoming}</option>
                    <option value="active">{t.active}</option>
                    <option value="past">{t.past}</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Event Selector */}
            <div className="form-field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>{t.selectEventLabel}</label>
                <span style={{ fontSize: '0.75rem', color: 'var(--accent-color)', fontWeight: 700 }}>
                  {t.foundCount(filteredEvents.length)}
                </span>
              </div>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="admin-select"
              >
                <option value="">{t.selectPlaceholder(filteredEvents.length)}</option>
                {filteredEvents.map((e) => (
                  <option key={e.eventID} value={e.eventID}>
                    [{e.eventType}] {formatLocalizedString(e.name, lang)} ({new Date(e.start).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </div>

            {selectedEvent ? (
              <div className="admin-social-split">
                {/* Left Column: Infographic Preview */}
                <div className="admin-subcard" style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
                  <div style={{ width: '100%' }}>
                    <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 700, color: 'var(--accent-color)' }}>
                      📸 {t.infographicHeading}
                    </h4>
                  </div>
                  <EventInfographicRouter
                    event={selectedEvent}
                    events={events}
                    specialDetails={specialDetails}
                    lang={lang}
                    showRaidTabs={true}
                    isAdmin={true}
                  />
                </div>

                {/* Right Column: Caption Generator + Link to Native Auto-Post Queue */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="admin-subcard" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <label style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        📝 {t.captionLabel}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          void copyTextToClipboard(captionText);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="admin-btn btn-secondary admin-btn-compact"
                      >
                        {copied ? <Check size={13} style={{ color: '#22c55e' }} /> : <Copy size={13} />}
                        <span>{copied ? t.copied : t.copyCaption}</span>
                      </button>
                    </div>
                    <textarea
                      rows={11}
                      value={captionText}
                      onChange={(e) => setCaptionText(e.target.value)}
                      className="admin-textarea"
                      style={{ fontFamily: 'monospace', fontSize: '0.82rem', resize: 'vertical' }}
                    />
                  </div>

                  {/* Direct jump to native Auto-Post Queue (replaces legacy Make/Zapier webhook) */}
                  <div className="admin-subcard" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                      <Zap size={16} style={{ color: 'var(--accent-color)' }} />
                      <span>{t.autoQueueHintTitle}</span>
                    </div>
                    <p className="admin-panel-subtitle" style={{ margin: 0 }}>
                      {t.autoQueueHintDesc}
                    </p>
                    <button
                      type="button"
                      className="admin-btn btn-primary"
                      onClick={() => setSocialSubTab('automation')}
                    >
                      <span>{t.openAutoQueue}</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="admin-empty-box">{t.selectEventPrompt}</div>
            )}
          </div>
        )}

        {socialSubTab === 'summary' && (
          <div className="admin-workspace-stack">
            <MonthSummaryInfographic
              key={summaryEditorTarget ? `${summaryEditorTarget.mode}-${summaryEditorTarget.referenceDate}-${summaryEditorTarget.nonce}` : 'default-summary'}
              events={events}
              lang={lang}
              initialMode={summaryEditorTarget?.mode}
              referenceDate={summaryEditorTarget?.referenceDate}
              isAdmin={true}
            />
          </div>
        )}

        {socialSubTab === 'automation' && (
          <AdminSocialAutomationTab
            token={token}
            lang={lang}
            events={events}
            onOpenInInfographicEditor={handleOpenInInfographicEditor}
          />
        )}
      </div>
    </div>
  );
};
