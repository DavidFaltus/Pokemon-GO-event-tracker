import React, { useState, useMemo } from 'react';
import './TimelineView.css';
import './CalendarView.css';
import { EventCard, getLocalizedText } from './EventCard';
import type { EventData } from './EventCard';
import type { EventDaySummary } from '../types';
import { translations } from '../data/translations';
import type { Language } from '../data/translations';
import { resolveImage } from '../utils/imageResolver';
import { splitMultiPokemonNames } from '../utils/multiPokemonUtils';

interface TimelineViewProps {
  events: EventData[];
  lang: Language;
  timezone?: string;
}

// Localized Czech/English/Japanese month names
const MONTH_NAMES: { [key in Language]: string[] } = {
  cs: [
    'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
    'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'
  ],
  en: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ],
  ja: [
    '1月', '2月', '3月', '4月', '5月', '6月',
    '7月', '8月', '9月', '10月', '11月', '12月'
  ],
  ru: [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ]
};

const WEEKDAY_NAMES: { [key in Language]: string[] } = {
  cs: ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  ja: ['月', '火', '水', '木', '金', '土', '日'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
};

export const TimelineView: React.FC<TimelineViewProps> = ({ events, lang, timezone }) => {
  const [activeModalState, setActiveModalState] = useState<{ event: EventData; dayIndex: number | null } | null>(null);
  
  const t = translations[lang];
  const dateLocale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';

  // Focus the timeline view on the current active month by default
  const initialDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, []);

  const [viewDate, setViewDate] = useState<Date>(initialDate);

  const month = viewDate.getMonth();
  const year = viewDate.getFullYear();

  // Navigation handlers
  const handlePrevMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleToday = () => {
    const now = new Date();
    setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  // Helper to get event category color class
  const getEventColorClass = (eventType: string, eventName: string = ''): string => {
    const cleanType = (eventType || '').toLowerCase();
    const nameLower = (eventName || '').toLowerCase();
    if (
      cleanType.includes('max-monday') ||
      cleanType.includes('max-mondays') ||
      cleanType.includes('dynamax') ||
      nameLower.includes('dynamax') ||
      nameLower.includes('max monday')
    ) {
      return 'max-monday';
    }
    if (nameLower.includes('shadow raid') || nameLower.includes('shadow-raid') || (cleanType.includes('raid') && nameLower.includes('shadow'))) {
      return 'shadow-raid';
    }
    if (cleanType.includes('community-day')) return 'community-day';
    if (cleanType.includes('go-pass') || nameLower.includes('go pass')) return 'go-pass';
    if (cleanType.includes('season') || nameLower.includes('season:') || nameLower.includes('sezóna:')) return 'season';
    if (cleanType.includes('spotlight-hour')) return 'spotlight-hour';
    if (cleanType.includes('raid-hour')) return 'raid-hour';
    if (cleanType.includes('raid-battles') || cleanType.includes('raid')) return 'raid-battles';
    if (cleanType.includes('rocket-takeover') || cleanType.includes('rocket')) return 'rocket-takeover';
    return 'other-event';
  };

  // Helper to extract 1–3 pokemon icons for calendar tiles (supports multi-Pokémon Spotlight, Raid, Max, CD, daySummary)
  const getEventIcons = (event: EventData, daySummary?: EventDaySummary): string[] => {
    const icons: string[] = [];
    const seen = new Set<string>();
    const pushIcon = (img?: string, name?: string) => {
      if (icons.length >= 3) return;
      const url = resolveImage(img, event.eventType, name || event.name);
      if (url && !seen.has(url)) {
        seen.add(url);
        icons.push(url);
      }
    };

    if (Array.isArray(daySummary?.featuredPokemon) && daySummary!.featuredPokemon.length > 0) {
      daySummary!.featuredPokemon.slice(0, 3).forEach((m) => pushIcon(m.image, m.name));
      if (icons.length > 0) return icons;
    }

    if (event.eventType === 'pokemon-spotlight-hour' || event.extraData?.spotlight) {
      const spList = event.extraData?.spotlight?.list;
      if (Array.isArray(spList) && spList.length > 0) {
        spList.slice(0, 3).forEach((m) => pushIcon(m.image, m.name));
        if (icons.length > 0) return icons;
      }
      if (event.extraData?.spotlight?.name) {
        const names = splitMultiPokemonNames(event.extraData.spotlight.name);
        if (names.length > 1) {
          names.slice(0, 3).forEach((n) => pushIcon(undefined, n));
          if (icons.length > 0) return icons;
        }
        pushIcon(event.extraData.spotlight.image, event.extraData.spotlight.name);
        if (icons.length > 0) return icons;
      }
    }

    if (event.eventType === 'community-day' && Array.isArray(event.extraData?.communityday?.spawns) && event.extraData.communityday.spawns.length > 0) {
      event.extraData.communityday.spawns.slice(0, 3).forEach((s) => pushIcon(s.image, s.name));
      if (icons.length > 0) return icons;
    }

    if (Array.isArray(event.extraData?.raidbattles?.bosses) && event.extraData.raidbattles.bosses.length > 0) {
      event.extraData.raidbattles.bosses.slice(0, 3).forEach((boss: any) => {
        const bossName = typeof boss === 'string' ? boss : (boss?.name || event.name);
        const bossImg = typeof boss === 'object' ? boss?.image : undefined;
        pushIcon(bossImg, bossName);
      });
      if (icons.length > 0) return icons;
    }

    const extra = event.extraData as any;
    if (Array.isArray(extra?.maxbattles?.bosses) && extra.maxbattles.bosses.length > 0) {
      extra.maxbattles.bosses.slice(0, 3).forEach((boss: any) => {
        const bossName = typeof boss === 'string' ? boss : (boss?.name || event.name);
        const bossImg = typeof boss === 'object' ? boss?.image : undefined;
        pushIcon(bossImg, bossName);
      });
      if (icons.length > 0) return icons;
    }

    const previewMons = event.extraData?.summaryPreview?.featuredPokemon;
    if (Array.isArray(previewMons) && previewMons.length > 0) {
      previewMons.slice(0, 3).forEach((m) => pushIcon(m.image, m.name));
      if (icons.length > 0) return icons;
    }

    return icons;
  };

  // Formats time to HH:MM
  const formatEventTime = (startStr: string) => {
    const d = new Date(startStr);
    const hours = d.getHours().toString().padStart(2, '0');
    const minutes = d.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  // 2. Build the 6-week (42 days) calendar grid starting on Monday
  const weeks = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const dayOfWeek = firstDay.getDay();
    const startOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // 0 = Monday, 6 = Sunday
    
    // First Monday of the grid
    const gridStart = new Date(year, month, 1 - startOffset);
    const tempDate = new Date(gridStart);
    
    const calculatedWeeks = [];

    // Helper to calculate difference in calendar days safely (DST-safe)
    const getDayOffset = (d1: Date, d2: Date) => {
      const date1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate());
      const date2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate());
      return Math.round((date1.getTime() - date2.getTime()) / (1000 * 60 * 60 * 24));
    };

    for (let w = 0; w < 6; w++) {
      const weekDays = [];
      for (let d = 0; d < 7; d++) {
        weekDays.push(new Date(tempDate));
        tempDate.setDate(tempDate.getDate() + 1);
      }

      const weekStart = weekDays[0];
      const weekEnd = new Date(weekDays[6]);
      weekEnd.setHours(23, 59, 59, 999);

      // Find all events overlapping with this week
      const allWeekEvents = events.filter(e => {
        const start = new Date(e.start);
        const end = new Date(e.end);
        return start <= weekEnd && end >= weekStart;
      });

      // Split into multi-day continuous bars vs single-day / per-day scheduled blocks
      const hasSplitDaySchedules = (e: EventData) =>
        Array.isArray(e.extraData?.summaryPreview?.daySummaries) &&
        e.extraData!.summaryPreview!.daySummaries.length >= 2;

      const multiDayEvents = allWeekEvents.filter(e => {
        if (hasSplitDaySchedules(e)) return false;
        const duration = new Date(e.end).getTime() - new Date(e.start).getTime();
        return duration >= 24 * 60 * 60 * 1000;
      });

      const singleDayEntries: Array<{ event: EventData; dateStr: string; timeLabel: string; daySummary?: EventDaySummary }> = [];
      allWeekEvents.forEach(e => {
        if (hasSplitDaySchedules(e)) {
          e.extraData!.summaryPreview!.daySummaries!.forEach(ds => {
            singleDayEntries.push({
              event: e,
              dateStr: ds.date,
              timeLabel: ds.startTime || formatEventTime(e.start),
              daySummary: ds
            });
          });
          return;
        }
        const duration = new Date(e.end).getTime() - new Date(e.start).getTime();
        if (duration < 24 * 60 * 60 * 1000) {
          const s = new Date(e.start);
          const pad2 = (n: number) => String(n).padStart(2, '0');
          singleDayEntries.push({
            event: e,
            dateStr: `${s.getFullYear()}-${pad2(s.getMonth() + 1)}-${pad2(s.getDate())}`,
            timeLabel: formatEventTime(e.start)
          });
        }
      });

      // Sort multi-day events by start date, then duration (longest first)
      const sortedMulti = [...multiDayEvents].sort((a, b) => {
        const startDiff = new Date(a.start).getTime() - new Date(b.start).getTime();
        if (startDiff !== 0) return startDiff;
        const durA = new Date(a.end).getTime() - new Date(a.start).getTime();
        const durB = new Date(b.end).getTime() - new Date(b.start).getTime();
        return durB - durA;
      });

      // Assign vertical tracks for multi-day overlapping bars
      const tracks: (EventData | null)[][] = [];
      const multiLayout = sortedMulti.map(event => {
        const eStart = new Date(event.start);
        const eEnd = new Date(event.end);

        const startCol = Math.max(0, getDayOffset(eStart, weekStart));
        const endCol = Math.min(6, getDayOffset(eEnd, weekStart));
        const span = endCol - startCol + 1;

        let trackIdx = 0;
        while (true) {
          if (!tracks[trackIdx]) {
            tracks[trackIdx] = Array(7).fill(null);
          }

          let isFree = true;
          for (let c = startCol; c <= endCol; c++) {
            if (tracks[trackIdx][c] !== null) {
              isFree = false;
              break;
            }
          }

          if (isFree) {
            for (let c = startCol; c <= endCol; c++) {
              tracks[trackIdx][c] = event;
            }
            break;
          }
          trackIdx++;
        }

        return {
          event,
          startCol,
          span,
          trackIdx
        };
      });

      calculatedWeeks.push({
        weekDays,
        multiLayout,
        numTracks: tracks.length,
        singleDayEntries
      });
    }

    return calculatedWeeks;
  }, [year, month, events]);

  if (events.length === 0) {
    return (
      <div className="empty-feed" style={{ textAlign: 'center', padding: '40px' }}>
        <p>{t.details_empty_category}</p>
      </div>
    );
  }

  const todayShortLabel =
    (t as any).calendar_today_short ||
    (lang === 'cs' ? 'dnes' : lang === 'ja' ? '今日' : lang === 'ru' ? 'сегодня' : 'today');

  return (
    <div className="calendar-month-wrapper">
      
      {/* Calendar Header with Month/Year Navigation */}
      <div className="calendar-header">
        <div className="calendar-title-nav">
          <button
            type="button"
            className="calendar-nav-btn"
            onClick={handlePrevMonth}
            aria-label={lang === 'cs' ? 'Předchozí měsíc' : lang === 'ja' ? '前の月' : lang === 'ru' ? 'Предыдущий месяц' : 'Previous Month'}
          >‹</button>
          <h2>{MONTH_NAMES[lang][month]} {year}</h2>
          <button
            type="button"
            className="calendar-nav-btn"
            onClick={handleNextMonth}
            aria-label={lang === 'cs' ? 'Další měsíc' : lang === 'ja' ? '次の月' : lang === 'ru' ? 'Следующий месяц' : 'Next Month'}
          >›</button>
          <button 
            type="button"
            className="calendar-today-btn" 
            onClick={handleToday}
          >
            {lang === 'ja' ? '今日' : lang === 'cs' ? 'Dnes' : lang === 'ru' ? 'Сегодня' : 'Today'}
          </button>
        </div>
        
        {/* Legend for Event Categories */}
        <div className="calendar-legend">
          <span className="calendar-legend-item">
            <span className="calendar-legend-swatch cd" aria-hidden="true" />
            {lang === 'ja' ? 'コミュデイ' : lang === 'ru' ? 'День сообщ.' : 'CD'}
          </span>
          <span className="calendar-legend-item">
            <span className="calendar-legend-swatch spotlight" aria-hidden="true" />
            {lang === 'ja' ? 'スポットライト' : lang === 'ru' ? 'Прожектор' : 'Spotlight'}
          </span>
          <span className="calendar-legend-item">
            <span className="calendar-legend-swatch raids" aria-hidden="true" />
            {lang === 'cs' ? 'Raidy' : lang === 'ja' ? 'レイド' : lang === 'ru' ? 'Рейды' : 'Raids'}
          </span>
          <span className="calendar-legend-item">
            <span className="calendar-legend-swatch rocket" aria-hidden="true" />
            {lang === 'cs' ? 'Rakeťáci' : lang === 'ja' ? 'ロケット団' : lang === 'ru' ? 'Команда R' : 'Rocket'}
          </span>
          <span className="calendar-legend-item">
            <span className="calendar-legend-swatch max-monday" aria-hidden="true" />
            {lang === 'ja' ? 'マックスマンデー' : lang === 'ru' ? 'Макс-пн' : 'Max Monday'}
          </span>
        </div>
      </div>

      {/* Weekday Labels (Mon-Sun) */}
      <div className="calendar-grid-header">
        {WEEKDAY_NAMES[lang].map((wDay, idx) => (
          <div key={idx} className="calendar-header-day">{wDay}</div>
        ))}
      </div>

      {/* Weeks Grid */}
      <div className="calendar-weeks-container">
        {weeks.map((week, wIdx) => {
          const todayStr = new Date().toDateString();

          return (
            <div key={wIdx} className="calendar-week-row">
              {/* 1. Multi-day Event Spanning Bars */}
              {week.numTracks > 0 && (
                <div
                  className="calendar-multi-overlay"
                  style={{
                    gridTemplateRows: `repeat(${week.numTracks}, auto)`
                  }}
                >
                  {week.multiLayout.map(({ event, startCol, span, trackIdx }, eIdx) => {
                    const colorClass = getEventColorClass(event.eventType, event.name);
                    const iconUrls = getEventIcons(event);

                    return (
                      <div
                        key={eIdx}
                        className={`calendar-multi-bar ${colorClass}`}
                        style={{
                          gridColumnStart: startCol + 1,
                          gridColumnEnd: startCol + 1 + span,
                          gridRowStart: trackIdx + 1,
                          gridRowEnd: trackIdx + 2
                        }}
                        onClick={() => setActiveModalState({ event, dayIndex: null })}
                        title={`${event.localizedName?.[lang]?.trim() || event.name} (${new Date(event.start).toLocaleString(dateLocale)} - ${new Date(event.end).toLocaleString(dateLocale)})`}
                      >
                        {iconUrls.length > 0 && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                            {iconUrls.map((url, iIdx) => (
                              <img
                                key={`${url}-${iIdx}`}
                                src={url}
                                className="short-event-icon"
                                width={18}
                                height={18}
                                loading="lazy"
                                decoding="async"
                                alt=""
                                style={iIdx > 0 ? { marginLeft: '-5px' } : undefined}
                              />
                            ))}
                          </span>
                        )}
                        <a
                          href={`/${lang}/events/${event.eventID}`}
                          className="bar-text"
                          onClick={(ev) => {
                            if (!ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
                              ev.preventDefault();
                            } else {
                              ev.stopPropagation();
                            }
                          }}
                          style={{ color: 'inherit', textDecoration: 'none' }}
                        >
                          {event.localizedName?.[lang]?.trim() || event.name}
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 2. 7-Column Day Grid (Top Border + Day Number + Short Event Tiles) */}
              <div className="calendar-days-grid">
                {week.weekDays.map((day, dIdx) => {
                  const isCurrentMonth = day.getMonth() === month;
                  const isToday = todayStr === day.toDateString();
                  const pad2 = (n: number) => String(n).padStart(2, '0');
                  const dayIso = `${day.getFullYear()}-${pad2(day.getMonth() + 1)}-${pad2(day.getDate())}`;

                  const dayEntries = week.singleDayEntries.filter(entry => entry.dateStr === dayIso);

                  return (
                    <div
                      key={dIdx}
                      className={`calendar-day-cell ${isCurrentMonth ? '' : 'other-month'} ${isToday ? 'today' : ''}`}
                    >
                      <b className="calendar-day-number">
                        {day.getDate()}
                        {isToday ? ` · ${todayShortLabel}` : ''}
                      </b>

                      {dayEntries.length > 0 && (
                        <div className="calendar-day-events-list">
                          {dayEntries.map(({ event: e, timeLabel, daySummary }, idx) => {
                            const colorClass = getEventColorClass(e.eventType, e.name);
                            const iconUrls = getEventIcons(e, daySummary);
                            const baseTitle = e.localizedName?.[lang]?.trim() || e.name;
                            const daySuffix = daySummary
                              ? ` (${getLocalizedText(daySummary.label, lang) || `Day ${daySummary.dayIndex}`})`
                              : '';
                            const timeRangeTooltip = daySummary?.startTime && daySummary?.endTime
                              ? `${daySummary.startTime} - ${daySummary.endTime}`
                              : `${formatEventTime(e.start)} - ${formatEventTime(e.end)}`;

                            return (
                              <div
                                key={`${e.eventID}-${daySummary?.dayIndex ?? idx}`}
                                className={`calendar-short-event ${colorClass}`}
                                onClick={() => setActiveModalState({ event: e, dayIndex: daySummary?.dayIndex ?? null })}
                                title={`${baseTitle}${daySuffix} (${timeRangeTooltip})`}
                              >
                                <div className="short-event-meta">
                                  <span className="short-event-dot" aria-hidden="true" />
                                  <span className="short-event-time">{timeLabel}</span>
                                  {iconUrls.length > 0 && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: 'auto' }}>
                                      {iconUrls.map((url, iIdx) => (
                                        <img
                                          key={`${url}-${iIdx}`}
                                          src={url}
                                          className="short-event-icon"
                                          width={16}
                                          height={16}
                                          loading="lazy"
                                          decoding="async"
                                          alt=""
                                          style={iIdx > 0 ? { marginLeft: '-4px' } : undefined}
                                        />
                                      ))}
                                    </span>
                                  )}
                                </div>
                                <a
                                  href={`/${lang}/events/${e.eventID}`}
                                  className="short-event-name"
                                  onClick={(ev) => {
                                    if (!ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
                                      ev.preventDefault();
                                    } else {
                                      ev.stopPropagation();
                                    }
                                  }}
                                  style={{ color: 'inherit', textDecoration: 'none' }}
                                >
                                  {baseTitle}
                                  {daySummary ? ` • D${daySummary.dayIndex}` : ''}
                                </a>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Expanded Modal Popup with Event Card Details */}
      {activeModalState && (
        <div className="calendar-modal-overlay" onClick={() => setActiveModalState(null)}>
          <div className="calendar-modal-content" onClick={e => e.stopPropagation()}>
            <button
              className="calendar-modal-close"
              onClick={() => setActiveModalState(null)}
              aria-label={lang === 'cs' ? 'Zavřít' : lang === 'ja' ? '閉じる' : lang === 'ru' ? 'Закрыть' : 'Close'}
            >✕</button>
            <EventCard 
              event={activeModalState.event} 
              lang={lang} 
              timezone={timezone} 
              defaultExpanded={true} 
              useInline={true}
              initialDayIndex={activeModalState.dayIndex}
              onToggleExpand={(id, exp) => { if (!exp) setActiveModalState(null); }}
            />
          </div>
        </div>
      )}

      <div className="timeline-tip" style={{ padding: '8px 12px', fontSize: '0.7rem', color: 'var(--text-muted)', textAlign: 'center' }}>
        💡 {lang === 'ja'
          ? 'カレンダーのバーやイベントをクリックすると、レイド対策やボーナスなどの詳細なガイドが表示されます。'
          : lang === 'cs'
            ? 'Kliknutím na pruh nebo krátkou událost v kalendáři otevřete podrobného průvodce, bossy a bonusy.'
            : lang === 'ru'
              ? 'Нажмите на любой баннер или короткое событие в календаре, чтобы открыть подробный гайд, боссов и бонусы.'
              : 'Click on any calendar banner or short event to view detailed guide, counters, and bonuses.'}
      </div>
    </div>
  );
};
