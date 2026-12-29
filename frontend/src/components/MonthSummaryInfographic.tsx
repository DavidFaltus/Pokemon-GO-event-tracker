import React, { useState, useEffect, useCallback } from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Calendar, ArrowLeft, ArrowRight, Check, Copy, RefreshCw, FileText } from 'lucide-react';
import type { EventData } from './EventCard';
import { getLocalizedText } from './EventCard';
import type { EventDaySummary } from '../types';
import type { Language } from '../data/translations';
import {
  extractEventPokemonNames,
  resolveImage,
  handlePokemonImageError,
  getPokemonIconUrl
} from '../utils/imageResolver';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import {
  filterEventsForMonth,
  categorizeMonthlyEvents,
  cleanEventName,
  getSpotlightBonus,
  getWeekMondayToSundayRange
} from '../utils/infographics';
import { SeasonSummaryInfographic } from './SeasonSummaryInfographic';
import { copyTextToClipboard } from '../utils/clipboard';
import './MonthSummaryInfographic.css';

interface MonthSummaryInfographicProps {
  events: EventData[];
  lang: Language;
  targetDate?: Date;
  initialOffset?: number;
  initialMode?: 'weekly' | 'monthly' | 'season';
  initialWeekNum?: number;
  initialSlideIndex?: number;
  /** Exact reference date (YYYY-MM-DD, YYYY-MM, or Date) for headless weekly/monthly rendering */
  referenceDate?: Date | string;
  /** Headless render mode: hides toolbars, download button & caption box and locks 480x600 poster layout */
  renderMode?: boolean;
  onClose?: () => void;
  showCaption?: boolean;
  isAdmin?: boolean;
}

const parseSummaryReferenceDate = (input?: Date | string): Date | null => {
  if (!input) return null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return new Date(input.getFullYear(), input.getMonth(), input.getDate());
  }
  const trimmed = String(input).trim();
  const isoDayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDayMatch) {
    return new Date(Number(isoDayMatch[1]), Number(isoDayMatch[2]) - 1, Number(isoDayMatch[3]));
  }
  const isoMonthMatch = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (isoMonthMatch) {
    return new Date(Number(isoMonthMatch[1]), Number(isoMonthMatch[2]) - 1, 1);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

const resolveWeekAnchorFromDate = (date: Date): { anchorMonthDate: Date; weekNum: number } => {
  const diffToMonday = (date.getDay() + 6) % 7;
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - diffToMonday);
  const weekNum = Math.floor((monday.getDate() - 1) / 7) + 1;
  return {
    anchorMonthDate: new Date(monday.getFullYear(), monday.getMonth(), 1),
    weekNum: Math.max(1, Math.min(5, weekNum)),
  };
};

const WEEKLY_MAX_ROWS_PER_SLIDE = 5;
const MONTHLY_MAX_CARDS_PER_SLIDE = 5;
const MONTHLY_MAX_PAGES_PER_CATEGORY = 2;

const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface WeeklyEventRow {
  date: Date;
  dayName: string;
  event: EventData;
  daySummary?: EventDaySummary;
  secondaryEvent?: EventData | null;
  secondaryDaySummary?: EventDaySummary;
}

function paginateBalanced<T>(
  items: T[],
  maxPerPage: number,
  maxPages?: number
): { pages: T[][]; overflowCount: number } {
  if (items.length === 0) return { pages: [], overflowCount: 0 };
  if (items.length <= maxPerPage) return { pages: [items], overflowCount: 0 };

  const rawPageCount = Math.ceil(items.length / maxPerPage);
  const pageCount = maxPages ? Math.min(rawPageCount, maxPages) : rawPageCount;
  const visibleCount = Math.min(items.length, pageCount * maxPerPage);
  const visible = items.slice(0, visibleCount);
  const overflowCount = Math.max(0, items.length - visible.length);

  const baseSize = Math.floor(visible.length / pageCount);
  const remainder = visible.length % pageCount;
  const pages: T[][] = [];
  let cursor = 0;
  for (let p = 0; p < pageCount; p++) {
    const size = baseSize + (p < remainder ? 1 : 0);
    pages.push(visible.slice(cursor, cursor + size));
    cursor += size;
  }

  return { pages, overflowCount };
}

function getWeeklyEventPriority(ev: EventData): number {
  const type = (ev.eventType || '').toLowerCase();
  const nameLower = (ev.name || '').toLowerCase();

  if (
    type === 'community-day' ||
    type === 'go-fest' ||
    type === 'wild-area' ||
    type === 'go-wild-area' ||
    type === 'pokemon-go-tour' ||
    nameLower.includes('community day')
  ) {
    return 100;
  }
  if (type === 'raid-day' || type === 'hatch-day' || type === 'research-day') return 90;
  if (
    type === 'max-mondays' ||
    type === 'max-monday' ||
    nameLower.includes('max monday') ||
    nameLower.includes('dynamax') ||
    nameLower.includes('gigantamax') ||
    type.startsWith('max-')
  ) {
    return 85;
  }
  if (
    type === 'raid-hour' ||
    type === 'pokemon-spotlight-hour' ||
    nameLower.includes('spotlight hour') ||
    nameLower.includes('raid hour')
  ) {
    return 80;
  }
  if (
    type === 'event' ||
    type === 'catch-mastery' ||
    type === 'rocket-takeover' ||
    type === 'team-go-rocket'
  ) {
    return 75;
  }
  if (type === 'ticket-event' || type === 'go-pass' || nameLower.includes('ticket') || nameLower.includes('pass')) {
    return 30;
  }
  if (type.includes('raid') || nameLower.includes('raid')) return 70;
  if (type === 'other-event' || type === 'season' || type === 'choose-your-path') return 10;
  return 50;
}

/**
 * Builds chronological Mon–Sun weekly event rows so dense weeks (e.g. 10–16+ events)
 * preserve every distinct major event across clean paginated slides instead of dropping or cramming rows.
 */
function buildWeeklyEventRows(
  events: EventData[],
  weekNum: number,
  monthIndex: number,
  year: number
): WeeklyEventRow[] {
  const { monday } = getWeekMondayToSundayRange(weekNum, monthIndex, year);
  const rows: WeeklyEventRow[] = [];
  const pad2 = (n: number) => String(n).padStart(2, '0');

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const dayStart = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), 23, 59, 59, 999);
    const dayIso = `${dayDate.getFullYear()}-${pad2(dayDate.getMonth() + 1)}-${pad2(dayDate.getDate())}`;

    const dayCandidates: Array<{ event: EventData; daySummary?: EventDaySummary }> = [];

    events.forEach((e) => {
      const nameLower = (e.name || '').toLowerCase();
      if (
        e.eventType === 'go-battle-league' ||
        e.eventType === 'gbl' ||
        nameLower.includes('ultra league') ||
        nameLower.includes('master league') ||
        nameLower.includes('great league') ||
        nameLower.includes('gbl') ||
        nameLower.includes('fantasy cup')
      ) {
        return;
      }

      const daySummaries = e.extraData?.summaryPreview?.daySummaries;
      if (Array.isArray(daySummaries) && daySummaries.length >= 2) {
        const matched = daySummaries.find((ds) => ds.date === dayIso);
        if (matched) {
          dayCandidates.push({ event: e, daySummary: matched });
        }
        return;
      }

      const s = new Date(e.start);
      if (Number.isNaN(s.getTime())) return;
      const rawEnd = new Date(e.end);
      const end = Number.isNaN(rawEnd.getTime()) ? s : rawEnd;
      const isActiveToday = s <= dayEnd && end >= dayStart;
      if (!isActiveToday) return;

      const durationMs = end.getTime() - s.getTime();
      const isLongTerm = durationMs > 1.5 * 24 * 60 * 60 * 1000;
      if (isLongTerm) {
        const isStartToday =
          s.getDate() === dayDate.getDate() &&
          s.getMonth() === dayDate.getMonth() &&
          s.getFullYear() === dayDate.getFullYear();
        if (!isStartToday) return;
      }

      dayCandidates.push({ event: e });
    });

    if (dayCandidates.length === 0) continue;

    dayCandidates.sort((a, b) => getWeeklyEventPriority(b.event) - getWeeklyEventPriority(a.event));

    // Deduplicate identical same-day boss names (e.g. Raid Hour + 5-Star Raids of the same trio)
    const deduped: Array<{ event: EventData; daySummary?: EventDaySummary }> = [];
    const seenCleanNames = new Set<string>();
    for (const candidate of dayCandidates) {
      const key = cleanEventName(candidate.event.name).toLowerCase();
      if (key && seenCleanNames.has(key)) continue;
      if (key) seenCleanNames.add(key);
      deduped.push(candidate);
    }

    const highPriority = deduped.filter((c) => getWeeklyEventPriority(c.event) >= 50);
    const selected = highPriority.length > 0 ? highPriority : [deduped[0]];

    selected.forEach((entry) => {
      rows.push({
        date: dayDate,
        dayName: DAY_NAMES_EN[dayDate.getDay()],
        event: entry.event,
        ...(entry.daySummary ? { daySummary: entry.daySummary } : {}),
      });
    });
  }

  return rows;
}

const MONTH_NAMES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const LOCALIZED_MONTHS_FULL: Record<Language, string[]> = {
  cs: ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'],
  en: MONTH_NAMES_EN,
  ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
};

const LOCALIZED_MONTHS_SHORT: Record<Language, string[]> = {
  cs: ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  ru: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
};

const LOCALIZED_WEEKDAYS_SHORT: Record<Language, string[]> = {
  cs: ['NE', 'PO', 'ÚT', 'ST', 'ČT', 'PÁ', 'SO'],
  en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  ru: ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'],
};

const MONTH_SUMMARY_COPY: Record<
  Language,
  {
    modeWeekly: string;
    modeMonthly: string;
    modeSeason: string;
    weekLabel: string;
    weeklyBadge: string;
    slides: {
      communityDays: string;
      specialEvents: string;
      raids: string;
      spotlights: string;
      raidHours: string;
      dynamax: string;
    };
    emptyWeekly: string;
    emptyMonthly: string;
    shinyAvailable: string;
    goPassBadge: string;
    goPassPerks: Array<{ icon: string; title: string; subtitle: string }>;
    footerCredits: string;
    saved: string;
    exporting: string;
    downloadWeekly: string;
    downloadSlide: (title: string) => string;
    captionTitle: string;
    regenerate: string;
    regenerateTooltip: string;
    copyCaption: string;
    copied: string;
    noWeeklyEventsCaption: string;
    noMonthlyEventsCaption: string;
    moreEvents: (n: number) => string;
    slideLabel: (current: number, total: number) => string;
  }
> = {
  cs: {
    modeWeekly: 'Týdenní přehled',
    modeMonthly: 'Měsíční Slidy',
    modeSeason: 'Sezóna & GO Pass',
    weekLabel: 'Týden:',
    weeklyBadge: 'TÝDENNÍ PŘEHLED',
    slides: {
      communityDays: 'Community Days & Hlavní dny',
      specialEvents: 'Speciální eventy & Festivaly',
      raids: 'Legendární & Mega Raidy',
      spotlights: 'Spotlight Hours',
      raidHours: 'Raid Hours',
      dynamax: 'Dynamax & Max Battles',
    },
    emptyWeekly: 'Pro tento týden zatím nejsou potvrzeny žádné speciální události.',
    emptyMonthly: 'V této kategorii zatím nejsou potvrzeny žádné události.',
    shinyAvailable: '✨ Shiny k dispozici',
    goPassBadge: 'MĚSÍČNÍ GO PASS',
    goPassPerks: [
      { icon: '🪙', title: 'Denní PokéCoin odměny', subtitle: 'Bonusové mince za přihlášení' },
      { icon: '🎟️', title: 'Timed Research přístup', subtitle: 'Exkluzivní sezónní setkání' },
      { icon: '⚡', title: 'Extra Raid & XP perky', subtitle: 'Vyšší XP z raidů a přátelství' },
      { icon: '🎁', title: 'Balíčky inkubátorů', subtitle: 'Týdenní zásoby pro trenéry' },
    ],
    footerCredits: 'Neoficiální fanouškovský přehled',
    saved: 'Uloženo PNG!',
    exporting: 'Exportuji 1080×1350 PNG...',
    downloadWeekly: 'Stáhnout týdenní infografiku (PNG)',
    downloadSlide: (title) => `Stáhnout ${title} (PNG)`,
    captionTitle: '📝 Popisek pro Instagram / TikTok:',
    regenerate: 'Obnovit',
    regenerateTooltip: 'Obnovit výchozí popisek',
    copyCaption: 'Zkopírovat popisek',
    copied: 'Zkopírováno!',
    noWeeklyEventsCaption: 'Žádné potvrzené speciální události pro tento týden.',
    noMonthlyEventsCaption: 'Brzy doplníme přehled nadcházejících událostí.',
    moreEvents: (n) => `+${n} dalších událostí na webu`,
    slideLabel: (current, total) => `Slide ${current} / ${total}`,
  },
  en: {
    modeWeekly: 'Weekly Summary',
    modeMonthly: 'Monthly Slides',
    modeSeason: 'Season & GO Pass',
    weekLabel: 'Week:',
    weeklyBadge: 'WEEKLY SUMMARY',
    slides: {
      communityDays: 'Community Days & Major Events',
      specialEvents: 'Special Events & Festivals',
      raids: 'Legendary & Mega Raids',
      spotlights: 'Spotlight Hours',
      raidHours: 'Raid Hours',
      dynamax: 'Dynamax Battles',
    },
    emptyWeekly: 'No confirmed special events scheduled for this week yet.',
    emptyMonthly: 'No confirmed events in this category yet.',
    shinyAvailable: '✨ Shiny Available',
    goPassBadge: 'MONTHLY GO PASS',
    goPassPerks: [
      { icon: '🪙', title: 'Daily PokéCoin Bounty', subtitle: 'Daily login bonus coins' },
      { icon: '🎟️', title: 'Timed Research Access', subtitle: 'Exclusive season encounters' },
      { icon: '⚡', title: 'Extra Raid & XP Perks', subtitle: 'Boosted friendship & raid XP' },
      { icon: '🎁', title: 'Incubator & Item Bundles', subtitle: 'Weekly delivery of supplies' },
    ],
    footerCredits: 'Not affiliated with Niantic or Nintendo',
    saved: 'Saved to Downloads!',
    exporting: 'Exporting 1080×1350 PNG...',
    downloadWeekly: 'Download Weekly Poster (PNG)',
    downloadSlide: (title) => `Download ${title} (PNG)`,
    captionTitle: '📝 IG / TikTok Post Caption:',
    regenerate: 'Regenerate',
    regenerateTooltip: 'Reset caption to default',
    copyCaption: 'Copy Caption',
    copied: 'Copied!',
    noWeeklyEventsCaption: 'No confirmed special events for this week.',
    noMonthlyEventsCaption: 'Upcoming events will be updated soon.',
    moreEvents: (n) => `+${n} more events on pogoevents.app`,
    slideLabel: (current, total) => `Slide ${current} / ${total}`,
  },
  ja: {
    modeWeekly: '週間まとめ',
    modeMonthly: '月間スライド',
    modeSeason: 'シーズン＆GOパス',
    weekLabel: '週:',
    weeklyBadge: '週間イベントまとめ',
    slides: {
      communityDays: 'コミュニティ・デイ＆大型イベント',
      specialEvents: 'スペシャルイベント＆フェス',
      raids: '伝説＆メガレイド',
      spotlights: 'スポットライトアワー',
      raidHours: 'レイドアワー',
      dynamax: 'ダイマックスバトル',
    },
    emptyWeekly: 'この週の確定イベントはまだありません。',
    emptyMonthly: 'このカテゴリの確定イベントはまだありません。',
    shinyAvailable: '✨ 色違いあり',
    goPassBadge: '月間GOパス',
    goPassPerks: [
      { icon: '🪙', title: 'デイリーポケコイン', subtitle: '毎日のログイン報酬' },
      { icon: '🎟️', title: 'タイムチャレンジ', subtitle: 'シーズン限定リワード' },
      { icon: '⚡', title: 'レイド＆XP特典', subtitle: '仲良し度＆レイドXP増量' },
      { icon: '🎁', title: 'ふかそうち＆道具', subtitle: '毎週届くアイテム特典' },
    ],
    footerCredits: '非公式ファンイベントまとめ',
    saved: 'PNGを保存しました！',
    exporting: '1080×1350 PNGを書き出し中...',
    downloadWeekly: '週間ポスターを保存 (PNG)',
    downloadSlide: (title) => `${title}を保存 (PNG)`,
    captionTitle: '📝 Instagram / TikTok 投稿キャプション:',
    regenerate: 'リセット',
    regenerateTooltip: 'デフォルトのキャプションに戻す',
    copyCaption: 'キャプションをコピー',
    copied: 'コピーしました！',
    noWeeklyEventsCaption: '今週の確定スペシャルイベントはまだありません。',
    noMonthlyEventsCaption: '今後のイベント情報は順次更新されます。',
    moreEvents: (n) => `ほか+${n}件のイベント`,
    slideLabel: (current, total) => `スライド ${current} / ${total}`,
  },
  ru: {
    modeWeekly: 'Сводка недели',
    modeMonthly: 'Месячные слайды',
    modeSeason: 'Сезон и GO Pass',
    weekLabel: 'Неделя:',
    weeklyBadge: 'СВОДКА НЕДЕЛИ',
    slides: {
      communityDays: 'Дни сообщества и главные события',
      specialEvents: 'Особые события и фестивали',
      raids: 'Легендарные и Мега-рейды',
      spotlights: 'Часы прожектора',
      raidHours: 'Часы рейдов',
      dynamax: 'Динамакс-битвы',
    },
    emptyWeekly: 'На эту неделю пока нет подтверждённых особых событий.',
    emptyMonthly: 'В этой категории пока нет подтверждённых событий.',
    shinyAvailable: '✨ Доступен Shiny',
    goPassBadge: 'МЕСЯЧНЫЙ GO PASS',
    goPassPerks: [
      { icon: '🪙', title: 'Ежедневные PokéCoin', subtitle: 'Бонусные монеты за вход' },
      { icon: '🎟️', title: 'Временные исследования', subtitle: 'Эксклюзивные встречи сезона' },
      { icon: '⚡', title: 'Бонусы рейдов и XP', subtitle: 'Увеличенный опыт за рейды' },
      { icon: '🎁', title: 'Наборы инкубаторов', subtitle: 'Еженедельные предметы' },
    ],
    footerCredits: 'Неофициальный трекер событий',
    saved: 'PNG сохранён!',
    exporting: 'Экспорт 1080×1350 PNG...',
    downloadWeekly: 'Скачать постер недели (PNG)',
    downloadSlide: (title) => `Скачать «${title}» (PNG)`,
    captionTitle: '📝 Подпись для Instagram / TikTok:',
    regenerate: 'Сбросить',
    regenerateTooltip: 'Восстановить подпись по умолчанию',
    copyCaption: 'Копировать подпись',
    copied: 'Скопировано!',
    noWeeklyEventsCaption: 'На эту неделю нет подтверждённых особых событий.',
    noMonthlyEventsCaption: 'Предстоящие события скоро будут обновлены.',
    moreEvents: (n) => `ещё +${n} событий на сайте`,
    slideLabel: (current, total) => `Слайд ${current} / ${total}`,
  },
};

/**
 * Resolves 1–3 verified Pokémon entries for weekly/monthly calendar rows
 * (supports multi-Pokémon Spotlight Hours, Raid Hours, Max Mondays, Dual CDs, daySummaries).
 */
const resolveVerifiedEventPokemons = (
  item: EventData,
  daySummary?: EventDaySummary
): Array<{ name: string; image?: string }> => {
  const results: Array<{ name: string; image?: string }> = [];
  const seen = new Set<string>();
  const pushMon = (name?: string, image?: string) => {
    if (!name || results.length >= 3) return;
    const key = name.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push({ name: name.trim(), image });
  };

  if (Array.isArray(daySummary?.featuredPokemon) && daySummary!.featuredPokemon.length > 0) {
    daySummary!.featuredPokemon.forEach((m) => pushMon(m.name, m.image));
    if (results.length > 0) return results;
  }

  if (Array.isArray(item.extraData?.spotlight?.list) && item.extraData.spotlight.list.length > 0) {
    item.extraData.spotlight.list.forEach((m) => pushMon(m.name, m.image));
    if (results.length > 0) return results;
  }

  if (Array.isArray(item.extraData?.maxbattles?.bosses) && item.extraData.maxbattles.bosses.length > 0) {
    item.extraData.maxbattles.bosses.forEach((b: any) => {
      if (typeof b === 'string') pushMon(b);
      else if (b?.name) pushMon(b.name, b.image);
    });
    if (results.length > 0) return results;
  }

  if (Array.isArray(item.extraData?.raidbattles?.bosses) && item.extraData.raidbattles.bosses.length > 0) {
    item.extraData.raidbattles.bosses.forEach((b: any) => {
      if (typeof b === 'string') pushMon(b);
      else if (b?.name) pushMon(b.name, b.image);
    });
    if (results.length > 0) return results;
  }

  if (Array.isArray(item.extraData?.summaryPreview?.featuredPokemon) && item.extraData.summaryPreview.featuredPokemon.length > 0) {
    item.extraData.summaryPreview.featuredPokemon.forEach((m) => pushMon(m.name, m.image));
    if (results.length > 0) return results;
  }

  extractEventPokemonNames(item).forEach((name) => pushMon(name));
  return results;
};

const resolveVerifiedEventPokemon = (
  item: EventData,
  daySummary?: EventDaySummary
): { name: string; image?: string } | null => {
  return resolveVerifiedEventPokemons(item, daySummary)[0] || null;
};

/**
 * Generates uniform artwork image URL via clean PokeAPI / self-hosted sprite resolver
 */
const getPokemonDbUrl = (name: string, isShiny = false): string => {
  return getPokemonIconUrl(name, isShiny);
};

export const MonthSummaryInfographic: React.FC<MonthSummaryInfographicProps> = ({
  events,
  lang,
  targetDate = new Date(),
  initialOffset = 1,
  initialMode = 'weekly',
  initialWeekNum,
  initialSlideIndex = 0,
  referenceDate,
  renderMode = false,
  onClose,
  showCaption = true,
  isAdmin = false
}) => {
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const [generatedCaption, setGeneratedCaption] = useState<string>('');
  const [captionCopied, setCaptionCopied] = useState<boolean>(false);

  const parsedRefDate = parseSummaryReferenceDate(referenceDate);
  const refWeekAnchor = parsedRefDate ? resolveWeekAnchorFromDate(parsedRefDate) : null;

  const [summaryMode, setSummaryMode] = useState<'weekly' | 'monthly' | 'season'>(initialMode);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(
    typeof initialWeekNum === 'number' && initialWeekNum >= 1 && initialWeekNum <= 5
      ? initialWeekNum
      : refWeekAnchor
        ? refWeekAnchor.weekNum
        : 1
  );
  const [monthlySlideIndex, setMonthlySlideIndex] = useState<number>(
    Number.isFinite(initialSlideIndex) && initialSlideIndex >= 0 ? initialSlideIndex : 0
  );
  const [weeklySlideIndex, setWeeklySlideIndex] = useState<number>(
    Number.isFinite(initialSlideIndex) && initialSlideIndex >= 0 ? initialSlideIndex : 0
  );
  const [selectedMonthOffset, setSelectedMonthOffset] = useState<number>(
    parsedRefDate ? 0 : initialOffset
  );

  // Keep state in sync if controlled headless props change
  useEffect(() => {
    setSummaryMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (Number.isFinite(initialSlideIndex) && initialSlideIndex >= 0) {
      setMonthlySlideIndex(initialSlideIndex);
      setWeeklySlideIndex(initialSlideIndex);
    }
  }, [initialSlideIndex]);

  useEffect(() => {
    const nextRef = parseSummaryReferenceDate(referenceDate);
    if (!nextRef) return;
    setSelectedMonthOffset(0);
    if (typeof initialWeekNum === 'number' && initialWeekNum >= 1 && initialWeekNum <= 5) {
      setSelectedWeekNum(initialWeekNum);
    } else {
      setSelectedWeekNum(resolveWeekAnchorFromDate(nextRef).weekNum);
    }
  }, [referenceDate, initialWeekNum]);

  const copy = MONTH_SUMMARY_COPY[lang] || MONTH_SUMMARY_COPY.en;
  const localizedMonthsFull = LOCALIZED_MONTHS_FULL[lang] || MONTH_NAMES_EN;
  const localizedMonthsShort = LOCALIZED_MONTHS_SHORT[lang] || LOCALIZED_MONTHS_SHORT.en;
  const localizedWeekdays = LOCALIZED_WEEKDAYS_SHORT[lang] || LOCALIZED_WEEKDAYS_SHORT.en;

  const baseAnchorDate = parsedRefDate
    ? summaryMode === 'weekly' && refWeekAnchor
      ? refWeekAnchor.anchorMonthDate
      : new Date(parsedRefDate.getFullYear(), parsedRefDate.getMonth(), 1)
    : targetDate;

  const activeDate = new Date(baseAnchorDate.getFullYear(), baseAnchorDate.getMonth() + selectedMonthOffset, 1);
  const monthIndex = activeDate.getMonth();
  const yearNum = activeDate.getFullYear();
  const monthNameEn = MONTH_NAMES_EN[monthIndex];
  const monthNameLocalized = localizedMonthsFull[monthIndex];

  const monthlyFilteredEvents = filterEventsForMonth(events, monthIndex, yearNum);
  const categorized = categorizeMonthlyEvents(monthlyFilteredEvents);

  const rawCategorySlides = [
    { key: 'communityDays', data: categorized.communityDays, theme: 'green', title: copy.slides.communityDays },
    { key: 'specialEvents', data: categorized.specialEvents, theme: 'gold', title: copy.slides.specialEvents },
    { key: 'raids', data: categorized.raids, theme: 'blue', title: copy.slides.raids },
    { key: 'spotlights', data: categorized.spotlights, theme: 'orange', title: copy.slides.spotlights },
    { key: 'raidHours', data: categorized.raidHours, theme: 'blue', title: copy.slides.raidHours },
    { key: 'dynamax', data: categorized.dynamax, theme: 'red', title: copy.slides.dynamax }
  ].filter(slide => slide.data.events.length > 0);

  const slides = rawCategorySlides.flatMap((cat) => {
    const { pages, overflowCount } = paginateBalanced(
      cat.data.events,
      MONTHLY_MAX_CARDS_PER_SLIDE,
      MONTHLY_MAX_PAGES_PER_CATEGORY
    );
    return pages.map((pageEvents, pageIndex) => ({
      key: cat.key,
      theme: cat.theme,
      baseTitle: cat.title,
      title: pages.length > 1 ? `${cat.title} (${pageIndex + 1}/${pages.length})` : cat.title,
      pageIndex,
      pageCount: pages.length,
      events: pageEvents,
      overflowCount: pageIndex === pages.length - 1 ? overflowCount : 0,
    }));
  });

  const safeSlideIndex = Math.min(monthlySlideIndex, Math.max(0, slides.length - 1));

  const currentMonthIndex = baseAnchorDate.getMonth();
  const nextMonthIndex = (currentMonthIndex + 1) % 12;

  const { monday: activeWeekMonday, sunday: activeWeekSunday } = getWeekMondayToSundayRange(
    selectedWeekNum,
    monthIndex,
    yearNum
  );
  const weeklySourceEvents =
    activeWeekMonday.getMonth() === activeWeekSunday.getMonth() &&
    activeWeekMonday.getFullYear() === activeWeekSunday.getFullYear()
      ? monthlyFilteredEvents
      : (() => {
          const seen = new Set<string>();
          const combined: EventData[] = [];
          for (const ev of [
            ...filterEventsForMonth(events, activeWeekMonday.getMonth(), activeWeekMonday.getFullYear()),
            ...filterEventsForMonth(events, activeWeekSunday.getMonth(), activeWeekSunday.getFullYear()),
          ]) {
            if (!seen.has(ev.eventID)) {
              seen.add(ev.eventID);
              combined.push(ev);
            }
          }
          return combined;
        })();

  const weeklyTimeline = buildWeeklyEventRows(weeklySourceEvents, selectedWeekNum, monthIndex, yearNum);
  const weeklyPagination = paginateBalanced(weeklyTimeline, WEEKLY_MAX_ROWS_PER_SLIDE);
  const weeklyPages = weeklyPagination.pages;
  const safeWeeklySlideIndex = Math.min(weeklySlideIndex, Math.max(0, weeklyPages.length - 1));
  const activeWeeklyRows = weeklyPages[safeWeeklySlideIndex] || [];

  const totalSlideCount =
    summaryMode === 'monthly'
      ? Math.max(1, slides.length)
      : Math.max(1, weeklyPages.length);
  const activeSlideIndex = summaryMode === 'monthly' ? safeSlideIndex : safeWeeklySlideIndex;

  const editorKey = `${summaryMode}_${monthNameEn}_${yearNum}_${summaryMode === 'weekly' ? `w${selectedWeekNum}_p${safeWeeklySlideIndex}` : `s${safeSlideIndex}`}`;
  const editor = useInfographicEditor(editorKey, 'monthSummary');

  const isEditing = isAdmin && editor.isEditing;

  const EdText = ({ fKey, children, inline }: { fKey: string; children: string; inline?: boolean }) => (
    <EditableText 
      value={editor.getTextOverride(fKey, children || '')} 
      onChange={(v) => editor.setTextOverride(fKey, v)} 
      isEditing={isEditing} 
      as={inline ? 'span' : undefined}
    />
  );
  
  const EdImg = ({ fKey, src, alt, className, onError }: any) => (
    <EditableImage
      src={editor.getImageOverride(fKey, src)}
      alt={alt}
      onChange={(v) => editor.setImageOverride(fKey, v)}
      isEditing={isEditing}
      className={className}
      onError={onError}
    />
  );

  const getWeeklyDateRangeString = () => {
    const { monday, sunday } = getWeekMondayToSundayRange(selectedWeekNum, monthIndex, yearNum);
    const startMonth = localizedMonthsShort[monday.getMonth()];
    const endMonth = localizedMonthsShort[sunday.getMonth()];
    const startYear = monday.getFullYear();
    const endYear = sunday.getFullYear();
    const spansYears = startYear !== endYear;

    if (lang === 'ja') {
      if (spansYears) {
        return `${startYear}年${startMonth}${monday.getDate()}日 – ${endYear}年${endMonth}${sunday.getDate()}日`;
      }
      if (startMonth === endMonth) {
        return `${startYear}年${startMonth}${monday.getDate()}日 – ${sunday.getDate()}日`;
      }
      return `${startYear}年${startMonth}${monday.getDate()}日 – ${endMonth}${sunday.getDate()}日`;
    }
    if (lang === 'cs' || lang === 'ru') {
      if (spansYears) {
        return `${monday.getDate()} ${startMonth} ${startYear} – ${sunday.getDate()} ${endMonth} ${endYear}`;
      }
      if (startMonth === endMonth) {
        return `${monday.getDate()} – ${sunday.getDate()} ${startMonth} ${startYear}`;
      }
      return `${monday.getDate()} ${startMonth} – ${sunday.getDate()} ${endMonth} ${startYear}`;
    }
    if (spansYears) {
      return `${startMonth} ${monday.getDate()}, ${startYear} – ${endMonth} ${sunday.getDate()}, ${endYear}`;
    }
    if (startMonth === endMonth) {
      return `${localizedMonthsFull[monday.getMonth()]} ${monday.getDate()} – ${sunday.getDate()}, ${startYear}`;
    }
    return `${startMonth} ${monday.getDate()} – ${endMonth} ${sunday.getDate()}, ${startYear}`;
  };

  const formatDateShort = (dateObj: Date) => {
    if (Number.isNaN(dateObj.getTime())) return '';
    if (lang === 'ja') {
      return `${localizedMonthsShort[dateObj.getMonth()]}${dateObj.getDate()}日`;
    }
    if (lang === 'cs' || lang === 'ru') {
      return `${dateObj.getDate()} ${localizedMonthsShort[dateObj.getMonth()]}`;
    }
    return `${localizedMonthsShort[dateObj.getMonth()]} ${dateObj.getDate()}`;
  };

  const formatEventTime = (startStr: string, endStr: string, daySummary?: EventDaySummary) => {
    if (daySummary?.startTime && daySummary?.endTime) {
      return `${daySummary.startTime} – ${daySummary.endTime}`;
    }
    const s = new Date(startStr);
    const e = new Date(endStr);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;

    const durationMs = e.getTime() - s.getTime();
    const isSingleDay = durationMs < (24 * 60 * 60 * 1000);

    if (isSingleDay) {
      const formatTimePart = (d: Date) => {
        if (lang === 'cs' || lang === 'ru' || lang === 'ja') {
          return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
        }
        let hrs = d.getHours();
        const mins = d.getMinutes().toString().padStart(2, '0');
        const ampm = hrs >= 12 ? 'PM' : 'AM';
        hrs = hrs % 12;
        hrs = hrs ? hrs : 12;
        return `${hrs}:${mins} ${ampm}`;
      };
      return `${formatTimePart(s)} – ${formatTimePart(e)}`;
    }
    return null;
  };

  const getEventVisualSrc = (item: EventData, daySummary?: EventDaySummary) => {
    const mon = resolveVerifiedEventPokemon(item, daySummary);
    if (mon) {
      return mon.image ? resolveImage(mon.image, item.eventType, mon.name) : getPokemonDbUrl(mon.name);
    }
    return resolveImage(item.image, item.eventType, item.name);
  };

  const buildCaption = useCallback((): string => {
    if (summaryMode === 'weekly') {
      const dateRangeStr = getWeeklyDateRangeString();
      const activeEventsList = weeklyTimeline
        .filter(day => day.event)
        .map(day => {
          const dayShort = localizedWeekdays[day.date.getDay()] || day.dayName.slice(0, 3);
          const dStr = `${dayShort} (${day.date.getDate()}.${day.date.getMonth() + 1}.)`;
          const baseName = day.event!.localizedName?.[lang]?.trim() || cleanEventName(day.event!.name);
          const dayTag = day.daySummary ? ` (${getLocalizedText(day.daySummary.label, lang) || `Day ${day.daySummary.dayIndex}`})` : '';
          const bonus = getSpotlightBonus(day.event!);
          const bonusStr = bonus ? ` [${bonus}]` : '';
          const time = formatEventTime(day.event!.start, day.event!.end, day.daySummary);
          const timeStr = time ? ` • ${time}` : '';
          const secondaryName = day.secondaryEvent
            ? ` + ${day.secondaryEvent.localizedName?.[lang]?.trim() || cleanEventName(day.secondaryEvent.name)}`
            : '';
          return `🗓️ ${dStr}: ${baseName}${dayTag}${timeStr}${bonusStr}${secondaryName}`;
        });

      const eventsFormatted = activeEventsList.length > 0
        ? activeEventsList.join('\n')
        : copy.noWeeklyEventsCaption;

      if (lang === 'cs') {
        return `📅 Pokémon GO: Týdenní přehled událostí (${dateRangeStr}) 📱\n\n` +
          `${eventsFormatted}\n\n` +
          `✨ Živé odpočty, IV CP tabulky, slabosti a doporučené counters najdeš na našem webu!\n` +
          `👉 https://pogoevents.app\n\n` +
          `#PokemonGO #PogoEvents #Pokemon #PokemonGOEvents #WeeklySummary #PogoWeekly #GottaCatchEmAll #PokemonGOCzech #PogoCS`;
      }
      if (lang === 'ja') {
        return `📅 Pokémon GO 週間イベントまとめ（${dateRangeStr}）📱\n\n` +
          `${eventsFormatted}\n\n` +
          `✨ リアルタイムカウントダウン・100%個体値CP・対策ポケモンはこちら！\n` +
          `👉 https://pogoevents.app\n\n` +
          `#PokemonGO #ポケモンGO #PogoEvents #ポケモンGOイベント`;
      }
      if (lang === 'ru') {
        return `📅 Pokémon GO: Сводка событий недели (${dateRangeStr}) 📱\n\n` +
          `${eventsFormatted}\n\n` +
          `✨ Таймеры, таблицы 100% IV CP, слабости и лучшие контры на нашем сайте!\n` +
          `👉 https://pogoevents.app\n\n` +
          `#PokemonGO #PogoEvents #ПокемонГО #PokemonGOEvents`;
      }

      return `📅 Pokémon GO: Weekly Events Overview (${dateRangeStr}) 📱\n\n` +
        `${eventsFormatted}\n\n` +
        `✨ Check live timers, 100% IV CP ranges, weaknesses, and top raid counters in our app!\n` +
        `👉 https://pogoevents.app\n\n` +
        `#PokemonGO #PogoEvents #Pokemon #PokemonGOEvents #WeeklySummary #PogoWeekly #GottaCatchEmAll`;
    } else {
      // Monthly summary
      const categoryHighlights: string[] = [];

      if (categorized.communityDays.events.length > 0) {
        const names = categorized.communityDays.events.map(e => `• ${e.localizedName?.[lang]?.trim() || cleanEventName(e.name)} (${formatDateShort(new Date(e.start))})`).join('\n');
        categoryHighlights.push(`🌟 ${copy.slides.communityDays}:\n${names}`);
      }
      if (categorized.specialEvents.events.length > 0) {
        const names = categorized.specialEvents.events.map(e => `• ${e.localizedName?.[lang]?.trim() || cleanEventName(e.name)} (${formatDateShort(new Date(e.start))} – ${formatDateShort(new Date(e.end))})`).join('\n');
        categoryHighlights.push(`🎉 ${copy.slides.specialEvents}:\n${names}`);
      }
      if (categorized.raids.events.length > 0) {
        const names = categorized.raids.events.map(e => `• ${e.localizedName?.[lang]?.trim() || cleanEventName(e.name)} (${formatDateShort(new Date(e.start))} – ${formatDateShort(new Date(e.end))})`).join('\n');
        categoryHighlights.push(`⚔️ ${copy.slides.raids}:\n${names}`);
      }
      if (categorized.spotlights.events.length > 0) {
        const names = categorized.spotlights.events.map(e => {
          const b = getSpotlightBonus(e);
          return `• ${e.localizedName?.[lang]?.trim() || cleanEventName(e.name)} (${formatDateShort(new Date(e.start))})${b ? ` [${b}]` : ''}`;
        }).join('\n');
        categoryHighlights.push(`⭐ ${copy.slides.spotlights}:\n${names}`);
      }
      if (categorized.dynamax.events.length > 0) {
        const names = categorized.dynamax.events.map(e => `• ${e.localizedName?.[lang]?.trim() || cleanEventName(e.name)} (${formatDateShort(new Date(e.start))})`).join('\n');
        categoryHighlights.push(`🔴 ${copy.slides.dynamax}:\n${names}`);
      }

      const highlightsStr = categoryHighlights.length > 0
        ? categoryHighlights.join('\n\n')
        : copy.noMonthlyEventsCaption;

      if (lang === 'cs') {
        return `🗓️ Pokémon GO: Přehled událostí na ${monthNameLocalized} ${yearNum}! 📱\n\n` +
          `${highlightsStr}\n\n` +
          `📱 Kompletní přehled, živé odpočty a doporučené counters najdete v naší aplikaci:\n` +
          `👉 https://pogoevents.app\n\n` +
          `#PokemonGO #PogoEvents #Pokemon #${monthNameEn}${yearNum} #PokemonGOMonthly #GottaCatchEmAll #PokemonGOCzech #PogoCS`;
      }
      if (lang === 'ja') {
        return `🗓️ Pokémon GO ${yearNum}年${monthNameLocalized} イベントまとめ！📱\n\n` +
          `${highlightsStr}\n\n` +
          `📱 詳しい攻略・タイマー・レイド対策はこちら：\n` +
          `👉 https://pogoevents.app\n\n` +
          `#PokemonGO #ポケモンGO #PogoEvents #${monthNameEn}${yearNum}`;
      }
      if (lang === 'ru') {
        return `🗓️ Pokémon GO: Обзор событий на ${monthNameLocalized} ${yearNum}! 📱\n\n` +
          `${highlightsStr}\n\n` +
          `📱 Полное расписание, таймеры и лучшие контры в нашем приложении:\n` +
          `👉 https://pogoevents.app\n\n` +
          `#PokemonGO #PogoEvents #ПокемонГО #${monthNameEn}${yearNum}`;
      }

      return `🗓️ Pokémon GO: ${monthNameLocalized} ${yearNum} Events Overview! 📱\n\n` +
        `${highlightsStr}\n\n` +
        `📱 Full guides, live countdowns, and raid counters available in our web app:\n` +
        `👉 https://pogoevents.app\n\n` +
        `#PokemonGO #PogoEvents #Pokemon #${monthNameEn}${yearNum} #PokemonGOMonthly #GottaCatchEmAll`;
    }
  }, [summaryMode, selectedWeekNum, monthIndex, yearNum, monthlyFilteredEvents, categorized, weeklyTimeline, lang, monthNameEn, monthNameLocalized]);

  useEffect(() => {
    setGeneratedCaption(buildCaption());
  }, [buildCaption]);

  const renderSpotlightBonusSubline = (item: EventData, fieldPrefix: string) => {
    const bonus = getSpotlightBonus(item);
    if (!bonus) return null;

    let icon = '🎁';
    const lower = bonus.toLowerCase();
    if (lower.includes('stardust')) icon = '✨';
    else if (lower.includes('xp')) icon = '⭐';
    else if (lower.includes('candy')) icon = '🍬';

    return (
      <div className="spotlight-bonus-subline">
        <span className="bonus-icon">{icon}</span>
        <span className="bonus-text"><EdText fKey={`${fieldPrefix}_bonus`}>{bonus}</EdText></span>
      </div>
    );
  };

  const getEventCategoryClass = (item: EventData): string => {
    const type = item.eventType;
    const nameLower = item.name.toLowerCase();

    if (type === 'max-mondays' || type === 'max-monday' || type.includes('max') || nameLower.includes('max monday') || nameLower.includes('dynamax') || nameLower.includes('gigantamax')) {
      return 'event-max-mondays event-dynamax';
    }
    if (type === 'raid-hour' || nameLower.includes('raid hour')) {
      return 'event-raid-hour';
    }
    if (type === 'pokemon-spotlight-hour' || nameLower.includes('spotlight hour')) {
      return 'event-pokemon-spotlight-hour';
    }
    if (type === 'community-day' || nameLower.includes('community day')) {
      return 'event-community-day';
    }
    if (type.includes('raid') || nameLower.includes('raid')) {
      return 'event-raid-battles';
    }
    return `event-${type}`;
  };

  const getEventBadgeLabel = (item: EventData): string => {
    const type = item.eventType;
    const nameLower = item.name.toLowerCase();

    if (type === 'max-mondays' || type === 'max-monday' || nameLower.includes('max monday') || nameLower.includes('dynamax') || nameLower.includes('gigantamax')) {
      return 'DYNAMAX MONDAY';
    }
    if (type === 'raid-hour' || nameLower.includes('raid hour')) {
      return 'RAID HOUR';
    }
    if (type === 'pokemon-spotlight-hour' || nameLower.includes('spotlight hour')) {
      return 'SPOTLIGHT HOUR';
    }
    if (type === 'community-day' || nameLower.includes('community day')) {
      return 'COMMUNITY DAY';
    }
    if (type.includes('raid')) {
      return 'RAID BATTLES';
    }
    return type.replace(/-/g, ' ').toUpperCase();
  };

  const currentSlide = slides[safeSlideIndex];

  const handleDownload = async () => {
    editor.setIsExporting(true);
    try {
      const filenameSuffix =
        summaryMode === 'weekly'
          ? `week_${selectedWeekNum}${weeklyPages.length > 1 ? `_p${safeWeeklySlideIndex + 1}` : ''}`
          : `${currentSlide?.key || 'overview'}${currentSlide && currentSlide.pageCount > 1 ? `_p${currentSlide.pageIndex + 1}` : ''}`;
      await exportAsPng(`pogo_${summaryMode}_${filenameSuffix}_${monthNameEn.toLowerCase()}_${yearNum}`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
  };

  const renderSingleEventDetail = (item: EventData, key: string) => {
    const mon = resolveVerifiedEventPokemon(item);
    const normalUrl = getEventVisualSrc(item);
    const shinyUrl = mon ? getPokemonDbUrl(mon.name, true) : null;
    const cleanedName = item.localizedName?.[lang]?.trim() || cleanEventName(item.name);
    const dateRangeStr = `${formatDateShort(new Date(item.start))} – ${formatDateShort(new Date(item.end))}`;
    const eventTime = formatEventTime(item.start, item.end);

    if (key === 'goPass') {
      return (
        <div className="single-event-detail go-pass-detail">
          <div className="detail-badge-header"><EdText fKey="go_pass_badge">{copy.goPassBadge}</EdText></div>
          <h3 className="detail-title"><EdText fKey="go_pass_title">{cleanedName}</EdText></h3>
          <span className="detail-date-pill"><EdText fKey="go_pass_date">{dateRangeStr}</EdText></span>

          <div className="go-pass-perks-grid">
            {copy.goPassPerks.map((perk, idx) => (
              <div key={idx} className="perk-card">
                <span className="perk-icon">{perk.icon}</span>
                <div className="perk-text">
                  <strong>{perk.title}</strong>
                  <span>{perk.subtitle}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="detail-pokemon-center">
            <EdImg fKey="go_pass_img" src={normalUrl} alt={item.name} className="detail-pokemon-img" onError={(e: any) => handlePokemonImageError(e.target as HTMLImageElement, item.name)} />
          </div>
        </div>
      );
    }

    return (
      <div className="single-event-detail">
        <div className="detail-badge-header"><EdText fKey={`single_${key}_badge`}>{currentSlide?.title.toUpperCase() || 'SPECIAL EVENT'}</EdText></div>
        <h3 className="detail-title"><EdText fKey={`single_${key}_title`}>{cleanedName}</EdText></h3>
        <span className="detail-date-pill">
          <EdText fKey={`single_${key}_date`}>{dateRangeStr}</EdText>
          {eventTime && <span className="detail-event-time"> {' • '} <EdText fKey={`single_${key}_time`} inline>{eventTime}</EdText></span>}
        </span>

        <div className="detail-pokemon-center">
          <EdImg fKey={`single_${key}_img`} src={normalUrl} alt={item.name} className="detail-pokemon-img" onError={(e: any) => handlePokemonImageError(e.target as HTMLImageElement, item.name)} />
          {shinyUrl && (
            <div className="shiny-badge-pill">
              <span>{copy.shinyAvailable}</span>
            </div>
          )}
        </div>

        {renderSpotlightBonusSubline(item, `single_${key}`)}
      </div>
    );
  };

  const posterMainTitle =
    summaryMode === 'weekly'
      ? getWeeklyDateRangeString()
      : lang === 'ja'
        ? `${yearNum}年${monthNameLocalized}`
        : `${monthNameLocalized.toUpperCase()} ${yearNum}`;

  return (
    <div className={`month-summary-container-inline${renderMode ? ' render-mode' : ''}`}>
      {!renderMode && (
      <div className="month-summary-controls-wrapper">
        <div className="infographic-toolbar">
          <div className="toolbar-group">
            <button
              type="button"
              className={`month-select-btn ${summaryMode === 'weekly' ? 'active' : ''}`}
              onClick={() => {
                setSummaryMode('weekly');
                setWeeklySlideIndex(0);
              }}
            >
              📅 {copy.modeWeekly}
            </button>
            <button
              type="button"
              className={`month-select-btn ${summaryMode === 'monthly' ? 'active' : ''}`}
              onClick={() => {
                setSummaryMode('monthly');
                setMonthlySlideIndex(0);
              }}
            >
              🗓️ {copy.modeMonthly}
            </button>
            <button
              type="button"
              className={`month-select-btn ${summaryMode === 'season' ? 'active' : ''}`}
              onClick={() => setSummaryMode('season')}
            >
              🏆 {copy.modeSeason}
            </button>
          </div>

          {summaryMode !== 'season' && (
            <div className="toolbar-group">
              <button
                type="button"
                className={`month-select-btn ${selectedMonthOffset === 0 ? 'active' : ''}`}
                onClick={() => {
                  setSelectedMonthOffset(0);
                  setMonthlySlideIndex(0);
                  setWeeklySlideIndex(0);
                }}
              >
                {localizedMonthsFull[currentMonthIndex]}
              </button>
              <button
                type="button"
                className={`month-select-btn ${selectedMonthOffset === 1 ? 'active' : ''}`}
                onClick={() => {
                  setSelectedMonthOffset(1);
                  setMonthlySlideIndex(0);
                  setWeeklySlideIndex(0);
                }}
              >
                ✨ {localizedMonthsFull[nextMonthIndex]}
              </button>
            </div>
          )}
        </div>

        {summaryMode === 'weekly' ? (
          <>
            <div className="weekly-week-selector">
              <span className="selector-label">{copy.weekLabel}</span>
              {[1, 2, 3, 4, 5].map((w) => (
                <button
                  key={w}
                  type="button"
                  className={`month-select-btn ${selectedWeekNum === w ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedWeekNum(w);
                    setWeeklySlideIndex(0);
                  }}
                >
                  W{w}
                </button>
              ))}
            </div>
            {weeklyPages.length > 1 && (
              <div className="weekly-carousel-controls monthly-carousel-controls">
                <button
                  type="button"
                  className="month-select-btn"
                  disabled={safeWeeklySlideIndex === 0}
                  onClick={() => setWeeklySlideIndex(Math.max(0, safeWeeklySlideIndex - 1))}
                >
                  <ArrowLeft size={16} />
                </button>
                <span className="carousel-indicator">
                  {copy.slideLabel(safeWeeklySlideIndex + 1, weeklyPages.length)}
                </span>
                <button
                  type="button"
                  className="month-select-btn"
                  disabled={safeWeeklySlideIndex === weeklyPages.length - 1}
                  onClick={() => setWeeklySlideIndex(Math.min(weeklyPages.length - 1, safeWeeklySlideIndex + 1))}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </>
        ) : summaryMode === 'monthly' ? (
          slides.length > 1 && (
            <div className="monthly-carousel-controls">
              <button
                type="button"
                className="month-select-btn"
                disabled={safeSlideIndex === 0}
                onClick={() => setMonthlySlideIndex(Math.max(0, safeSlideIndex - 1))}
              >
                <ArrowLeft size={16} />
              </button>
              <span className="carousel-indicator">
                {currentSlide?.title} ({safeSlideIndex + 1} / {slides.length})
              </span>
              <button
                type="button"
                className="month-select-btn"
                disabled={safeSlideIndex === slides.length - 1}
                onClick={() => setMonthlySlideIndex(Math.min(slides.length - 1, safeSlideIndex + 1))}
              >
                <ArrowRight size={16} />
              </button>
            </div>
          )
        ) : null}
      </div>
      )}

      {summaryMode === 'season' ? (
        <SeasonSummaryInfographic
          events={events}
          lang={lang}
          isAdmin={isAdmin}
          onClose={onClose}
        />
      ) : (
        <div className="month-summary-modal-body">
          <div 
            className={`month-summary-poster aspect-4-5 mode-${summaryMode} theme-${summaryMode === 'monthly' ? (currentSlide?.theme || 'weekly') : 'weekly'} ${isExporting || renderMode ? 'is-exporting' : ''}${renderMode ? ' render-mode' : ''}`} 
            data-slide-count={totalSlideCount}
            data-slide-index={activeSlideIndex}
            data-summary-mode={summaryMode}
            ref={posterRef}
          >
            {isAdmin && !renderMode && (
              <EditToolbar isEditing={editor.isEditing} onToggleEdit={() => editor.setIsEditing(!editor.isEditing)} hasOverrides={editor.hasOverrides} onReset={editor.resetAll} lang={lang} />
            )}
            {/* Header */}
            <div className="poster-header">
              <div className="poster-header-top-row">
                <span className="poster-header-badge">
                  <EdText fKey="header_badge">
                    {summaryMode === 'weekly'
                      ? weeklyPages.length > 1
                        ? `${copy.weeklyBadge} • ${safeWeeklySlideIndex + 1}/${weeklyPages.length}`
                        : copy.weeklyBadge
                      : (currentSlide?.title.toUpperCase() || copy.modeMonthly.toUpperCase())}
                  </EdText>
                </span>
                <div className="poster-header-brand-pill">
                  <EdText fKey="brand_logo">POKÉMON GO</EdText>
                </div>
              </div>

              <h2 className="poster-title-text">
                <EdText fKey="header_title">{posterMainTitle}</EdText>
              </h2>
            </div>

            {/* Main Content Area */}
            <div className="poster-content">
              {summaryMode === 'weekly' ? (
                activeWeeklyRows.length > 0 ? (
                  <div className={`weekly-timeline-grid days-count-${Math.min(activeWeeklyRows.length, 5)}`}>
                    {activeWeeklyRows.map((day, idx) => {
                      const eventTime = formatEventTime(day.event.start, day.event.end, day.daySummary);
                      const displayEvTitle = day.event.localizedName?.[lang]?.trim() || cleanEventName(day.event.name);
                      const dayShort = localizedWeekdays[day.date.getDay()] || day.dayName.slice(0, 3);
                      const dayLabelSuffix = day.daySummary
                        ? ` • ${getLocalizedText(day.daySummary.label, lang) || `Day ${day.daySummary.dayIndex}`}`
                        : '';
                      const secondaryTitle = day.secondaryEvent
                        ? day.secondaryEvent.localizedName?.[lang]?.trim() || cleanEventName(day.secondaryEvent.name)
                        : '';
                      const secondaryTime = day.secondaryEvent
                        ? formatEventTime(day.secondaryEvent.start, day.secondaryEvent.end, day.secondaryDaySummary)
                        : null;
                      return (
                        <div 
                          key={`${day.date.toISOString()}-${day.event.eventID}-${idx}`} 
                          className={`weekly-day-row ${getEventCategoryClass(day.event)}`}
                        >
                          <div className="day-info">
                            <span className="day-name"><EdText fKey={`day_${idx}_name`}>{dayShort}</EdText></span>
                            <span className="day-date"><EdText fKey={`day_${idx}_date`}>{formatDateShort(day.date)}</EdText></span>
                          </div>
                          
                          <div className="event-info">
                            <div className="event-badge-type">
                              <EdText fKey={`day_${idx}_badge`}>{getEventBadgeLabel(day.event)}</EdText>
                              {dayLabelSuffix && <span className="event-day-tag">{dayLabelSuffix}</span>}
                              {eventTime && <span className="event-hours-range"> {' • '} <EdText fKey={`day_${idx}_time`} inline>{eventTime}</EdText></span>}
                            </div>
                            <span className="event-title-text"><EdText fKey={`day_${idx}_event_name`}>{displayEvTitle}</EdText></span>
                            {renderSpotlightBonusSubline(day.event, `day_${idx}`)}
                            {secondaryTitle && (
                              <div className="weekly-secondary-event-pill">
                                <span className="secondary-plus">+</span>
                                <span className="secondary-name">{secondaryTitle}</span>
                                {secondaryTime && <span className="secondary-time">• {secondaryTime}</span>}
                              </div>
                            )}
                          </div>

                          <div className="event-visual">
                            {(() => {
                              const mons = resolveVerifiedEventPokemons(day.event, day.daySummary);
                              if (mons.length >= 2) {
                                return (
                                  <div className={`month-multi-visual-cluster count-${Math.min(mons.length, 3)}`}>
                                    {mons.slice(0, 3).map((m, mIdx) => (
                                      <img
                                        key={`${m.name}-${mIdx}`}
                                        src={m.image || getPokemonDbUrl(m.name, false)}
                                        alt={m.name}
                                        className="month-multi-visual-img"
                                        onError={(e: any) => handlePokemonImageError(e.target as HTMLImageElement, m.name)}
                                      />
                                    ))}
                                  </div>
                                );
                              }
                              return (
                                <EdImg fKey={`day_${idx}_img`} src={getEventVisualSrc(day.event, day.daySummary)} alt={day.event.name} className="event-visual-icon" onError={(e: any) => handlePokemonImageError(e.target as HTMLImageElement, resolveVerifiedEventPokemon(day.event, day.daySummary)?.name || day.event.name)} />
                              );
                            })()}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="poster-empty-state">
                    <Calendar size={32} className="poster-empty-icon" />
                    <p>{copy.emptyWeekly}</p>
                  </div>
                )
              ) : (
                currentSlide ? (
                  currentSlide.events.length === 1 && currentSlide.pageCount === 1 ? (
                    renderSingleEventDetail(currentSlide.events[0], currentSlide.key)
                  ) : (
                    <div className="monthly-slide-events">
                      <div className={`slide-list events-count-${Math.min(currentSlide.events.length, MONTHLY_MAX_CARDS_PER_SLIDE)}`}>
                        {currentSlide.events.map((item) => {
                          const dateRangeStr = `${formatDateShort(new Date(item.start))} – ${formatDateShort(new Date(item.end))}`;
                          const eventTime = formatEventTime(item.start, item.end);
                          return (
                            <div key={item.eventID} className="monthly-event-card">
                              <div className="card-image-holder">
                                {(() => {
                                  const mons = resolveVerifiedEventPokemons(item);
                                  if (mons.length >= 2) {
                                    return (
                                      <div className={`month-multi-visual-cluster count-${Math.min(mons.length, 3)}`}>
                                        {mons.slice(0, 3).map((m, mIdx) => (
                                          <img
                                            key={`${m.name}-${mIdx}`}
                                            src={m.image || getPokemonDbUrl(m.name, false)}
                                            alt={m.name}
                                            className="month-multi-visual-img"
                                            onError={(e: any) => handlePokemonImageError(e.target as HTMLImageElement, m.name)}
                                          />
                                        ))}
                                      </div>
                                    );
                                  }
                                  return (
                                    <EdImg fKey={`slide_event_${item.eventID}_img`} src={getEventVisualSrc(item)} alt={item.name} className="card-main-image" onError={(e: any) => handlePokemonImageError(e.target as HTMLImageElement, resolveVerifiedEventPokemon(item)?.name || item.name)} />
                                  );
                                })()}
                              </div>
                              <div className="card-text-holder">
                                <span className="card-date-badge">
                                  <EdText fKey={`slide_event_${item.eventID}_date`}>{dateRangeStr}</EdText>
                                  {eventTime && <span className="event-hours-range"> {' • '} <EdText fKey={`slide_event_${item.eventID}_time`} inline>{eventTime}</EdText></span>}
                                </span>
                                <h4 className="card-event-name"><EdText fKey={`slide_event_${item.eventID}_name`}>{item.localizedName?.[lang]?.trim() || cleanEventName(item.name)}</EdText></h4>
                                {renderSpotlightBonusSubline(item, `slide_event_${item.eventID}`)}
                              </div>
                            </div>
                          );
                        })}
                        {currentSlide.overflowCount > 0 && (
                          <div className="monthly-overflow-pill">
                            {copy.moreEvents(currentSlide.overflowCount)}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="poster-empty-state">
                    <Calendar size={32} className="poster-empty-icon" />
                    <p>{copy.emptyMonthly}</p>
                  </div>
                )
              )}
            </div>

            {/* Footer */}
            <div className="poster-footer">
              <span className="brand-url"><EdText fKey="footer_brand">pogoevents.app</EdText></span>
              <span className="credits"><EdText fKey="footer_credits">{copy.footerCredits}</EdText></span>
            </div>
          </div>

          {/* Download Action Button */}
          {!renderMode && (
          <button type="button" className="download-poster-btn" onClick={handleDownload} disabled={isExporting}>
            {exportSuccess ? (
              <>
                <Check size={20} />
                {copy.saved}
              </>
            ) : isExporting ? (
              <>
                <div className="spinner"></div>
                {copy.exporting}
              </>
            ) : (
              <>
                <Download size={20} />
                {summaryMode === 'weekly' ? copy.downloadWeekly : copy.downloadSlide(currentSlide?.title || copy.modeMonthly)}
              </>
            )}
          </button>
          )}

          {/* Social Media Caption Box */}
          {showCaption && !renderMode && (
            <div className="summary-caption-box">
              <div className="summary-caption-header">
                <div className="summary-caption-title">
                  <FileText size={16} />
                  <span>{copy.captionTitle}</span>
                </div>
                <div className="summary-caption-actions">
                  <button
                    type="button"
                    className="caption-btn"
                    onClick={() => setGeneratedCaption(buildCaption())}
                    title={copy.regenerateTooltip}
                  >
                    <RefreshCw size={13} />
                    {copy.regenerate}
                  </button>
                  <button
                    type="button"
                    className={`caption-btn copy-btn ${captionCopied ? 'copied' : ''}`}
                    onClick={() => {
                      void copyTextToClipboard(generatedCaption);
                      setCaptionCopied(true);
                      setTimeout(() => setCaptionCopied(false), 2000);
                    }}
                  >
                    {captionCopied ? <Check size={13} /> : <Copy size={13} />}
                    {captionCopied ? copy.copied : copy.copyCaption}
                  </button>
                </div>
              </div>
              <textarea
                rows={8}
                value={generatedCaption}
                onChange={(e) => setGeneratedCaption(e.target.value)}
                className="summary-caption-textarea"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
