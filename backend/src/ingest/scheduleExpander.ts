import * as cheerio from 'cheerio';
import {
  EventData,
  Language,
  MonthlyMaxMonday,
  MonthlyRaidHour,
  MonthlyRaidRotation,
  MonthlyScheduleData,
  MonthlySpotlightHour,
  ScrapedRaidBoss
} from '../types';
import { computeEncounterStats, resolveCleanPokemonSprite } from './pokemonStatsEngine';
import {
  buildLocalizedPokemonListRecord,
  normalizeMultiPokemonEntries,
  splitMultiPokemonNames
} from './multiPokemonUtils';
import {
  MonthlyContentUpdateTeaserEvent,
  parseMonthlyScheduleWithGemini
} from '../ai/aiFallbackIngest';

const OFFICIAL_NEWS_URL = 'https://pokemongo.com/en/news';

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11
};

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const MONTH_NAMES_CS = [
  'ledna',
  'února',
  'března',
  'dubna',
  'května',
  'června',
  'července',
  'srpna',
  'září',
  'října',
  'listopadu',
  'prosince'
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateOnly(year: number, monthIdx: number, day: number): string {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function toLocalIso(dateStr: string, hours: number, minutes: number = 0): string {
  if (/T\d{2}:\d{2}/.test(dateStr)) return dateStr;
  return `${dateStr}T${pad2(hours)}:${pad2(minutes)}:00.000`;
}

function slugifyPart(input: string, maxLen: number = 48): string {
  return (input || 'event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function formatDateAddDays(baseDate: Date, offsetDays: number): string {
  const d = new Date(
    Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate() + offsetDays)
  );
  return toDateOnly(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function translateSpotlightBonus(bonusEn: string): Record<Language, string> {
  const b = (bonusEn || '').trim();
  const lower = b.toLowerCase();

  if (lower.includes('stardust')) {
    const mult = b.match(/(\d+)[x×]/i)?.[1] || '2';
    return {
      cs: `${mult}× Stardust za chytání Pokémonů`,
      en: `${mult}× Catch Stardust`,
      ja: `ポケモン捕獲時のほしのすな${mult}倍`,
      ru: `${mult}× Звёздная пыль за поимку`
    };
  }
  if (lower.includes('catch xp') || (lower.includes('xp') && !lower.includes('evolv'))) {
    const mult = b.match(/(\d+)[x×]/i)?.[1] || '2';
    return {
      cs: `${mult}× XP za chytání Pokémonů`,
      en: `${mult}× Catch XP`,
      ja: `ポケモン捕獲時のXP${mult}倍`,
      ru: `${mult}× XP за поимку`
    };
  }
  if (lower.includes('evolv') && lower.includes('xp')) {
    const mult = b.match(/(\d+)[x×]/i)?.[1] || '2';
    return {
      cs: `${mult}× XP za evoluci Pokémonů`,
      en: `${mult}× Evolution XP`,
      ja: `ポケモン進化時のXP${mult}倍`,
      ru: `${mult}× XP за эволюцию`
    };
  }
  if (lower.includes('transfer') && lower.includes('candy')) {
    const mult = b.match(/(\d+)[x×]/i)?.[1] || '2';
    return {
      cs: `${mult}× Candy za přenos (Transfer) Pokémonů`,
      en: `${mult}× Transfer Candy`,
      ja: `博士に送った際のアメ${mult}倍`,
      ru: `${mult}× Конфеты за передачу покемонов`
    };
  }
  if (lower.includes('candy')) {
    const mult = b.match(/(\d+)[x×]/i)?.[1] || '2';
    return {
      cs: `${mult}× Candy za chytání Pokémonů`,
      en: `${mult}× Catch Candy`,
      ja: `ポケモン捕獲時のアメ${mult}倍`,
      ru: `${mult}× Конфеты за поимку`
    };
  }
  return {
    cs: b || 'Speciální hodinový bonus',
    en: b || 'Special hourly bonus',
    ja: b || 'スペシャルボーナス',
    ru: b || 'Специальный бонус часа'
  };
}

function isOfficialImageUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'leekduck.com' ||
      host.endsWith('.leekduck.com') ||
      host === 'scrapedduck.com' ||
      host.endsWith('.scrapedduck.com') ||
      host === 'pokemongohub.net' ||
      host.endsWith('.pokemongohub.net')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// 1. GO Battle League Multi-Event Weekly Schedule Expander
// ============================================================================

function detectTimezoneUtcHour(text: string): number {
  // 1:00 p.m. PDT (GMT -7) => 20:00:00.000Z
  // 1:00 p.m. PST (GMT -8) => 21:00:00.000Z
  if (/\b1:00\s*p\.?m\.?\s*PDT\b/i.test(text) || /GMT\s*[−-]\s*7\b/i.test(text)) {
    return 20;
  }
  return 21;
}

function extractBaseYearFromText(text: string, fallbackYear: number): number {
  // Prefer explicit season start year like "December 1, 2026"
  const m = text.match(
    /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+(20\d{2})\b/i
  );
  if (m) return parseInt(m[1], 10);
  const y = text.match(/\b(202\d|203\d)\b/);
  return y ? parseInt(y[1], 10) : fallbackYear;
}

function buildGblEvent(params: {
  startIso: string;
  endIso: string;
  leagues: string[];
  stardustBonus4x: boolean;
  dateLabel: string;
  sourceUrl: string;
  image: string;
}): EventData {
  const cleanLeagues = Array.from(
    new Set(
      params.leagues
        .map(l => l.replace(/^\*+|\*+$/g, '').replace(/\s+/g, ' ').trim())
        .filter(l => l.length >= 3)
    )
  );
  const displayLeagues = cleanLeagues.length > 0 ? cleanLeagues : ['GO Battle League'];
  const joinedLeagues = displayLeagues.join(' & ');
  const datePart = params.startIso.slice(0, 10);
  const primarySlug = slugifyPart(displayLeagues[0], 32);
  const eventID = `gbl-${datePart}-${primarySlug}`;
  const name = `GO Battle League: ${joinedLeagues}`;

  const localizedName: Record<Language, string> = {
    cs: `GO Battle League: ${joinedLeagues}`,
    en: name,
    ja: `GOバトルリーグ：${joinedLeagues}`,
    ru: `Лига Боевых Тренеров: ${joinedLeagues}`
  };

  const localizedBonuses: Record<Language, string[]> = params.stardustBonus4x
    ? {
        cs: ['4× Stardust za výhry v zápasech (nezahrnuje odměnu za konec setu)'],
        en: ['4× Stardust from win rewards (excludes end-of-set rewards)'],
        ja: ['勝利リワードのほしのすな4倍（セット終了リワードは対象外）'],
        ru: ['4× Звёздная пыль за победы в боях (не включая награду за серию)']
      }
    : {
        cs: ['Standardní rotace lig a pohárů GO Battle League'],
        en: ['Standard GO Battle League cup rotation'],
        ja: ['GOバトルリーグ通常ローテーション'],
        ru: ['Стандартная ротация лиг и кубков GBL']
      };

  const editorialSummary: Record<Language, string> = {
    cs: [
      `Týdenní rotace GO Battle League (${params.dateLabel || datePart}) otevírá formáty ${joinedLeagues}.`,
      params.stardustBonus4x
        ? `Během tohoto týdne platí bonus 4× Stardust za výhry v zápasech — ideální okno pro použití Star Piece a intenzivní farmení Stardustu v PvP.`
        : `Připravte si týmy optimalizované pro aktuální CP limit a typová omezení poháru, abyste maximalizovali postup v žebříčku.`
    ].join('\n\n'),
    en: [
      `This weekly GO Battle League rotation (${params.dateLabel || datePart}) features ${joinedLeagues}.`,
      params.stardustBonus4x
        ? `Win rewards grant 4× Stardust all week long — an optimal window to stack Star Pieces and farm PvP Stardust.`
        : `Build teams tailored to the active CP cap and cup eligibility rules to climb the seasonal ranking ladder efficiently.`
    ].join('\n\n'),
    ja: [
      `今週のGOバトルリーグ（${params.dateLabel || datePart}）では ${joinedLeagues} が開催されます。`,
      params.stardustBonus4x
        ? `勝利リワードのほしのすなが4倍になるため、ほしのかけらを活用して効率よくほしのすなを集める絶好のチャンスです。`
        : `対象リーグのCP上限と参加ルールに合わせてパーティを調整し、ランクアップを目指しましょう。`
    ].join('\n\n'),
    ru: [
      `Еженедельная ротация GO Battle League (${params.dateLabel || datePart}) включает форматы: ${joinedLeagues}.`,
      params.stardustBonus4x
        ? `В течение недели действует бонус 4× Звёздной пыли за победы — идеальное время для активации Звёздного осколка и фарма в PvP.`
        : `Подготовьте сбалансированные команды под актуальный лимит CP и правила кубка для быстрого продвижения по рангу.`
    ].join('\n\n')
  };

  return {
    eventID,
    name,
    eventType: 'go-battle-league',
    heading: 'GO Battle League',
    link: params.sourceUrl || OFFICIAL_NEWS_URL,
    image: params.image,
    start: params.startIso,
    end: params.endIso,
    localizedName,
    editorialSummary,
    localizedBonuses,
    source: 'pokemongo.com',
    extraData: {
      gbl: {
        leagues: displayLeagues,
        stardustBonus4x: params.stardustBonus4x,
        dateLabel: params.dateLabel || datePart
      }
    }
  };
}

/**
 * Parses official `go-battle-league-*` announcement HTML into EVERY individual
 * weekly `go-battle-league` EventData entry (~12–14 events per season).
 */
export function expandGblScheduleEvents(
  html: string,
  sourceUrl: string,
  options?: { image?: string }
): EventData[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim();
  const resolvedImage = isOfficialImageUrl(options?.image)
    ? options!.image!
    : isOfficialImageUrl(ogImage)
      ? ogImage!
      : resolveCleanPokemonSprite('Lucario');

  const events: EventData[] = [];
  const seenIds = new Set<string>();

  // Strategy A: Official pokemongo.com structured `<pg-gbl-schedule>` blocks
  const blockItems = $('[data-slot="GblScheduleBlockItem"]');
  if (blockItems.length > 0) {
    blockItems.each((_, el) => {
      const startAttr = ($(el).attr('data-start-date') || '').trim();
      const endAttr = ($(el).attr('data-end-date') || '').trim();
      if (!startAttr || !endAttr || Number.isNaN(Date.parse(startAttr)) || Number.isNaN(Date.parse(endAttr))) {
        return;
      }

      const dateLabel = $(el).find('[data-slot="GblScheduleBlockDates"]').text().replace(/\s+/g, ' ').trim();
      const leagues: string[] = [];

      $(el)
        .find('[class*="League_"]')
        .each((__, leagueEl) => {
          const txt = $(leagueEl).text().replace(/\s+/g, ' ').trim();
          if (txt && !/^4[x×]\s*stardust/i.test(txt)) {
            leagues.push(txt);
          }
        });

      const footerText = $(el).find('[class*="Footer_"]').text().replace(/\s+/g, ' ').trim();
      const itemText = $(el).text();
      const stardustBonus4x =
        /4\s*[x×]\s*stardust/i.test(footerText) ||
        /4\s*[x×]\s*stardust/i.test(itemText) ||
        leagues.some(l => l.includes('*'));

      const ev = buildGblEvent({
        startIso: new Date(startAttr).toISOString(),
        endIso: new Date(endAttr).toISOString(),
        leagues,
        stardustBonus4x,
        dateLabel,
        sourceUrl,
        image: resolvedImage
      });

      if (!seenIds.has(ev.eventID)) {
        seenIds.add(ev.eventID);
        events.push(ev);
      }
    });

    if (events.length > 0) {
      return events;
    }
  }

  // Strategy B: Fallback text/HTML schedule parser (for simplified HTML or legacy GBL posts)
  $('script, style, nav, footer, header, svg').remove();
  const fullText = $('body').text().replace(/\s+/g, ' ').trim();
  const utcHour = detectTimezoneUtcHour(fullText);
  let currentYear = extractBaseYearFromText(fullText, new Date().getUTCFullYear());
  let prevStartMonth: number | null = null;

  const dateRangeRe =
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:,?\s*(\d{4}))?\s*(?:–|—|-|to)\s*(?:(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+)?(\d{1,2})(?:,?\s*(\d{4}))?\b/i;

  const candidateBlocks: Array<{
    dateLabel: string;
    startMonth: number;
    startDay: number;
    startYear?: number;
    endMonth: number;
    endDay: number;
    endYear?: number;
    leagues: string[];
    stardustBonus4x: boolean;
  }> = [];

  $('h2, h3, h4, h5, p, li, tr').each((_, el) => {
    const raw = $(el).text().replace(/\s+/g, ' ').trim();
    if (!raw || raw.length > 260) return;

    const m = raw.match(dateRangeRe);
    if (!m) return;

    const sMonth = MONTH_INDEX[m[1].toLowerCase()];
    const sDay = parseInt(m[2], 10);
    const sYearExplicit = m[3] ? parseInt(m[3], 10) : undefined;
    const eMonth = m[4] ? MONTH_INDEX[m[4].toLowerCase()] : sMonth;
    const eDay = parseInt(m[5], 10);
    const eYearExplicit = m[6] ? parseInt(m[6], 10) : undefined;
    if (sMonth === undefined || eMonth === undefined) return;

    const leagues: string[] = [];
    let stardustBonus4x = /4\s*[x×]\s*stardust/i.test(raw);

    // Check inline after colon/separator
    const afterMatch = raw.slice((m.index || 0) + m[0].length).replace(/^[:\-–—\s]+/, '').trim();
    if (afterMatch && /(league|cup)/i.test(afterMatch)) {
      const parts = afterMatch.split(/,|\/|\|/).map(s => s.trim()).filter(Boolean);
      for (const p of parts) {
        if (p.includes('*')) stardustBonus4x = true;
        if (/(league|cup)/i.test(p)) leagues.push(p);
      }
    }

    // Check sibling <ul> / <ol> / <p> if heading or date-only line
    if (leagues.length === 0) {
      const nextEl = $(el).next();
      if (nextEl.is('ul, ol')) {
        nextEl.find('li').each((__, li) => {
          const liTxt = $(li).text().replace(/\s+/g, ' ').trim();
          if (liTxt.includes('*') || /4\s*[x×]\s*stardust/i.test(liTxt)) {
            stardustBonus4x = true;
          }
          if (/(league|cup)/i.test(liTxt)) {
            leagues.push(liTxt);
          }
        });
      }
    }

    if (leagues.length > 0) {
      candidateBlocks.push({
        dateLabel: m[0],
        startMonth: sMonth,
        startDay: sDay,
        startYear: sYearExplicit,
        endMonth: eMonth,
        endDay: eDay,
        endYear: eYearExplicit,
        leagues,
        stardustBonus4x
      });
    }
  });

  for (const blk of candidateBlocks) {
    let sYear = blk.startYear ?? currentYear;
    if (!blk.startYear && prevStartMonth !== null && blk.startMonth < prevStartMonth - 3) {
      sYear = currentYear + 1;
    }
    currentYear = sYear;
    prevStartMonth = blk.startMonth;

    let eYear = blk.endYear ?? sYear;
    if (!blk.endYear && blk.endMonth < blk.startMonth) {
      eYear = sYear + 1;
    }

    const startIso = `${toDateOnly(sYear, blk.startMonth, blk.startDay)}T${pad2(utcHour)}:00:00.000Z`;
    const endIso = `${toDateOnly(eYear, blk.endMonth, blk.endDay)}T${pad2(utcHour)}:00:00.000Z`;

    const ev = buildGblEvent({
      startIso,
      endIso,
      leagues: blk.leagues,
      stardustBonus4x: blk.stardustBonus4x,
      dateLabel: blk.dateLabel,
      sourceUrl,
      image: resolvedImage
    });

    if (!seenIds.has(ev.eventID)) {
      seenIds.add(ev.eventID);
      events.push(ev);
    }
  }

  return events;
}

// ============================================================================
// 2. Save-the-Date Multi-Event Expander + Smart Deduplication
// ============================================================================

interface SaveTheDateParsedEntry {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  eventType: string;
  heading: string;
  labelEn: string;
  labelCs: string;
  labelJa: string;
  labelRu: string;
  defaultSprite: string;
}

function classifySaveTheDateLine(
  line: string,
  sectionContext: 'community-day' | 'other'
): Omit<SaveTheDateParsedEntry, 'startDate' | 'endDate'> | null {
  const lower = line.toLowerCase();

  if (lower.includes('community day classic')) {
    return {
      eventType: 'community-day',
      heading: 'Community Day Classic',
      labelEn: 'Community Day Classic',
      labelCs: 'Community Day Classic',
      labelJa: 'コミュニティ・デイ（復刻）',
      labelRu: 'Классический День сообщества',
      defaultSprite: 'Pikachu'
    };
  }
  if (lower.includes('community day') || (sectionContext === 'community-day' && !/\([^)]+\)/.test(line))) {
    return {
      eventType: 'community-day',
      heading: 'Community Day',
      labelEn: 'Community Day',
      labelCs: 'Community Day',
      labelJa: 'コミュニティ・デイ',
      labelRu: 'День сообщества',
      defaultSprite: 'Pikachu'
    };
  }
  if (lower.includes('max battle day')) {
    return {
      eventType: 'max-battles',
      heading: 'Max Battle Day',
      labelEn: 'Max Battle Day',
      labelCs: 'Max Battle Day',
      labelJa: 'マックスバトルデイ',
      labelRu: 'День Макс-битв',
      defaultSprite: 'Inteleon'
    };
  }
  if (lower.includes('super mega raid day')) {
    return {
      eventType: 'raid-day',
      heading: 'Raid Day',
      labelEn: 'Super Mega Raid Day',
      labelCs: 'Super Mega Raid Day',
      labelJa: 'スーパーメガレイド・デイ',
      labelRu: 'День Супер-Мега рейдов',
      defaultSprite: 'Mega Lucario'
    };
  }
  if (lower.includes('raid day')) {
    return {
      eventType: 'raid-day',
      heading: 'Raid Day',
      labelEn: 'Raid Day',
      labelCs: 'Raid Day',
      labelJa: 'レイド・デイ',
      labelRu: 'День рейдов',
      defaultSprite: 'Rayquaza'
    };
  }
  if (lower.includes('hatch day')) {
    return {
      eventType: 'event',
      heading: 'Hatch Day',
      labelEn: 'Hatch Day',
      labelCs: 'Hatch Day',
      labelJa: 'ふかの日',
      labelRu: 'День вылупления',
      defaultSprite: 'Riolu'
    };
  }
  if (lower.includes('research day')) {
    return {
      eventType: 'research',
      heading: 'Research Day',
      labelEn: 'Research Day',
      labelCs: 'Research Day',
      labelJa: 'リサーチ・デイ',
      labelRu: 'День исследований',
      defaultSprite: 'Ralts'
    };
  }

  return null;
}

function datesOverlap(
  aStart: string | null | undefined,
  aEnd: string | null | undefined,
  bStart: string | null | undefined,
  bEnd: string | null | undefined
): boolean {
  if (!aStart || !bStart) return false;
  const aS = aStart.slice(0, 10);
  const aE = (aEnd || aStart).slice(0, 10);
  const bS = bStart.slice(0, 10);
  const bE = (bEnd || bStart).slice(0, 10);
  return aS <= bE && bS <= aE;
}

function normalizeComparableTitle(name?: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\b20\d{2}\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function datesMatchExactly(
  aStart: string | null | undefined,
  aEnd: string | null | undefined,
  bStart: string | null | undefined,
  bEnd: string | null | undefined
): boolean {
  if (!aStart || !bStart) return false;
  const aS = aStart.slice(0, 10);
  const aE = (aEnd || aStart).slice(0, 10);
  const bS = bStart.slice(0, 10);
  const bE = (bEnd || bStart).slice(0, 10);
  return aS === bS && aE === bE;
}

/**
 * Removes Save-the-Date, Monthly-overview, or Season-overview placeholder events whenever a dedicated
 * official article already covers the same eventType and calendar date (or exact date window / title).
 */
export function deduplicateSaveTheDateAgainstFullEvents(
  placeholders: EventData[],
  fullEvents: EventData[]
): EventData[] {
  const dedicatedEvents = fullEvents.filter(
    ev => !ev.extraData?.isSaveTheDate && !ev.extraData?.isSeasonOverview && !ev.extraData?.isMonthlyOverview
  );

  return placeholders.filter(ph => {
    const phType = (ph.eventType || '').toLowerCase();
    const phTitle = normalizeComparableTitle(ph.name);
    const isSuperseded = dedicatedEvents.some(full => {
      const fullType = (full.eventType || '').toLowerCase();
      // For specialized event categories (community-day, raid-day, max-battles, go-pass), overlapping dates mean the same slot.
      // For generic 'event' teasers (e.g. Minior Shower overlapping Pokémon Champions Celebration), require exact dates or title match!
      if (
        phType !== 'event' &&
        fullType === phType &&
        datesOverlap(ph.start, ph.end, full.start, full.end)
      ) {
        return true;
      }
      // Exact calendar date match between teaser/placeholder and a dedicated event of compatible category
      if (
        datesMatchExactly(ph.start, ph.end, full.start, full.end) &&
        !['go-battle-league', 'season', 'raid-battles', 'raid-hour', 'pokemon-spotlight-hour', 'max-mondays'].includes(fullType)
      ) {
        return true;
      }
      // Title overlap on overlapping dates (e.g. "Winter Holiday" vs "Winter Holiday 2026")
      const fullTitle = normalizeComparableTitle(full.name);
      if (
        phTitle.length >= 5 &&
        fullTitle.length >= 5 &&
        (fullTitle.includes(phTitle) || phTitle.includes(fullTitle)) &&
        datesOverlap(ph.start, ph.end, full.start, full.end)
      ) {
        return true;
      }
      return false;
    });
    return !isSuperseded;
  });
}

// ============================================================================
// 2b. Choose Your Path Multi-Week Schedule Expander
// ============================================================================

/**
 * Parses official `choose-your-path-*` articles (which list 3–4 separate week-long windows
 * without repeating the year on each line) into individual `choose-your-path` EventData entries.
 */
export function expandChooseYourPathEvents(
  html: string,
  sourceUrl: string,
  options?: { image?: string; title?: string }
): EventData[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim();
  const resolvedImage = isOfficialImageUrl(options?.image)
    ? options!.image!
    : isOfficialImageUrl(ogImage)
      ? ogImage!
      : resolveCleanPokemonSprite('Eevee');

  const pageTitle =
    options?.title ||
    $('h1').first().text().trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    'Choose Your Path';

  // Detect season name from title or URL (e.g. "Daydream Destinations")
  const seasonMatch = pageTitle.match(/during\s+([A-Z][A-Za-z0-9 '&-]+?)[!.?]?$/i);
  const seasonLabel = seasonMatch ? seasonMatch[1].trim() : '';

  const yearHintMatch = `${sourceUrl} ${pageTitle}`.match(/\b(202\d|203\d)\b/);
  let currentYear = yearHintMatch ? parseInt(yearHintMatch[1], 10) : new Date().getUTCFullYear();

  $('script, style, nav, footer, header, svg').remove();
  const root = $('main, article, [role="main"]').first();
  const container = root.length ? root : $('body');

  const MONTH_PAT =
    '(January|February|March|April|May|June|July|August|September|October|November|December)';
  const TIME_PAT = '(\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?m\\.?)';
  const windowRe = new RegExp(
    `\\b${MONTH_PAT}\\s+(\\d{1,2})(?:,?\\s*(20\\d{2}))?,?\\s+at\\s+${TIME_PAT}\\s+(?:to|until|through|–|—|-)\\s+(?:[A-Za-z]+,?\\s+)?${MONTH_PAT}\\s+(\\d{1,2})(?:,?\\s*(20\\d{2}))?,?\\s+at\\s+${TIME_PAT}`,
    'i'
  );

  const parseHourMin = (rawTime: string): { h: number; m: number } => {
    const m = rawTime.match(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?/i);
    if (!m) return { h: 10, m: 0 };
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const ap = m[3].toLowerCase();
    if (ap === 'p' && h < 12) h += 12;
    if (ap === 'a' && h === 12) h = 0;
    return { h, m: min };
  };

  const events: EventData[] = [];
  const seenDates = new Set<string>();
  let prevStartMonth: number | null = null;

  container.find('p, li, div').each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    if (tag === 'div' && $(el).children('p, li, div').length > 0) return;
    if (tag === 'p' && $(el).closest('li').length > 0) return;

    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!text || text.length > 220) return;

    const m = text.match(windowRe);
    if (!m) return;

    const sMonth = MONTH_INDEX[m[1].toLowerCase()];
    const sDay = parseInt(m[2], 10);
    const sYearExplicit = m[3] ? parseInt(m[3], 10) : undefined;
    const sTime = parseHourMin(m[4]);
    const eMonth = MONTH_INDEX[m[5].toLowerCase()];
    const eDay = parseInt(m[6], 10);
    const eYearExplicit = m[7] ? parseInt(m[7], 10) : undefined;
    const eTime = parseHourMin(m[8]);

    if (sMonth === undefined || eMonth === undefined) return;

    let sYear = sYearExplicit ?? currentYear;
    if (!sYearExplicit && prevStartMonth !== null && sMonth < prevStartMonth - 3) {
      sYear = currentYear + 1;
    }
    currentYear = sYear;
    prevStartMonth = sMonth;

    let eYear = eYearExplicit ?? sYear;
    if (!eYearExplicit && eMonth < sMonth) {
      eYear = sYear + 1;
    }

    const startDate = toDateOnly(sYear, sMonth, sDay);
    const endDate = toDateOnly(eYear, eMonth, eDay);
    if (seenDates.has(startDate)) return;
    seenDates.add(startDate);

    const monthEn = MONTH_NAMES_EN[sMonth] || '';
    const monthCs = MONTH_NAMES_CS[sMonth] || '';
    const baseTitle = seasonLabel ? `Choose Your Path: ${seasonLabel}` : 'Choose Your Path';
    const fullName = `${baseTitle} (${monthEn} ${sDay}, ${sYear})`;
    const slugBase = seasonLabel ? slugifyPart(seasonLabel, 32) : 'timed-research';
    const eventID = `choose-your-path-${slugBase}-${startDate}`;

    events.push({
      eventID,
      name: fullName,
      eventType: 'choose-your-path',
      heading: 'Choose Your Path',
      link: sourceUrl || OFFICIAL_NEWS_URL,
      image: resolvedImage,
      start: toLocalIso(startDate, sTime.h, sTime.m),
      end: toLocalIso(endDate, eTime.h, eTime.m),
      localizedName: {
        cs: `${baseTitle} (${sDay}. ${monthCs} ${sYear})`,
        en: fullName,
        ja: `${baseTitle}（${startDate}）`,
        ru: `${baseTitle} (${startDate})`
      },
      editorialSummary: {
        cs: [
          `Týdenní Timed Research událost ${baseTitle} (${startDate} – ${endDate}) umožňuje zvolit si jednu ze tří herních cest: Explore, Catch nebo Battle.`,
          `Výběr cesty ovlivní úkoly i bonusy po celý týden — nezapomeňte si odměny vyzvednout před skončením události.`
        ].join('\n\n'),
        en: [
          `The weekly ${baseTitle} Timed Research (${startDate} to ${endDate}) lets trainers pick one of three paths: Explore, Catch, or Battle.`,
          `Your chosen path shapes your tasks and gameplay bonuses all week — make sure to claim all rewards before the timer expires.`
        ].join('\n\n'),
        ja: [
          `${baseTitle}（${startDate}〜${endDate}）のタイムチャレンジでは、Explore・Catch・Battleの3つのルートから選択できます。`,
          `選んだルートに応じてタスクとボーナスが変化するため、期間終了前にすべてのリワードを受け取りましょう。`
        ].join('\n\n'),
        ru: [
          `Еженедельное временное исследование ${baseTitle} (${startDate} – ${endDate}) позволяет выбрать один из трёх путей: Explore, Catch или Battle.`,
          `Выбранный путь определяет задания и бонусы на всю неделю — успейте забрать награды до окончания таймера.`
        ].join('\n\n')
      },
      localizedBonuses: {
        cs: ['Výběr ze tří cest Timed Research: Explore, Catch nebo Battle'],
        en: ['Choose one of three Timed Research paths: Explore, Catch, or Battle'],
        ja: ['Explore・Catch・Battleの3ルートから選択可能なタイムチャレンジ'],
        ru: ['Выбор одного из трёх путей временного исследования: Explore, Catch или Battle']
      },
      source: 'pokemongo.com'
    });
  });

  return events;
}

/**
 * Converts teaser upcoming events extracted from official Monthly Content Update infographics
 * into `EventData[]` tagged with `isMonthlyOverview: true` so full dedicated articles automatically supersede them.
 */
export function synthesizeMonthlyTeaserEvents(
  teasers: MonthlyContentUpdateTeaserEvent[],
  sourceUrl: string = OFFICIAL_NEWS_URL,
  fallbackImage?: string
): EventData[] {
  if (!Array.isArray(teasers) || teasers.length === 0) return [];
  const results: EventData[] = [];
  const seen = new Set<string>();

  for (const item of teasers) {
    if (!item?.name || !item?.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(item.startDate)) continue;
    const endDate =
      item.endDate && /^\d{4}-\d{2}-\d{2}$/.test(item.endDate) ? item.endDate : item.startDate;
    const cleanName = item.name.trim();
    if (!cleanName || /^\?+$/.test(cleanName) || /^unannounced/i.test(cleanName)) continue;

    const lower = cleanName.toLowerCase();
    let eventType = (item.eventType || 'event').toLowerCase();
    let heading = 'Event';
    let startHour = 10;
    let endHour = 20;
    let defaultSprite = 'Pikachu';

    if (lower.includes('community day')) {
      eventType = 'community-day';
      heading = lower.includes('classic') ? 'Community Day Classic' : 'Community Day';
      startHour = 14;
      endHour = 17;
    } else if (lower.includes('raid day')) {
      eventType = 'raid-day';
      heading = 'Raid Day';
      startHour = 14;
      endHour = 17;
      defaultSprite = 'Rayquaza';
    } else if (lower.includes('max battle day')) {
      eventType = 'max-battles';
      heading = 'Max Battle Day';
      startHour = 14;
      endHour = 17;
      defaultSprite = 'Inteleon';
    } else if (lower.includes('hatch day')) {
      eventType = 'event';
      heading = 'Hatch Day';
      startHour = 11;
      endHour = 17;
      defaultSprite = 'Riolu';
    } else if (lower.includes('minior')) {
      eventType = 'event';
      heading = 'Event';
      startHour = 17;
      endHour = 23;
      defaultSprite = 'Minior';
    } else if (lower.includes('winter holiday')) {
      defaultSprite = 'Delibird';
    } else if (lower.includes('new year')) {
      defaultSprite = 'Pikachu';
    }

    const eventID = `monthly-event-${item.startDate}-${slugifyPart(cleanName, 32)}`;
    if (seen.has(eventID)) continue;
    seen.add(eventID);

    const startIso = toLocalIso(item.startDate, startHour, 0);
    const endIso = toLocalIso(endDate, endHour, endHour === 23 ? 59 : 0);

    results.push({
      eventID,
      name: cleanName,
      eventType,
      heading,
      link: sourceUrl || OFFICIAL_NEWS_URL,
      image: isOfficialImageUrl(fallbackImage)
        ? fallbackImage!
        : resolveCleanPokemonSprite(defaultSprite),
      start: startIso,
      end: endIso,
      localizedName: {
        cs: cleanName,
        en: cleanName,
        ja: cleanName,
        ru: cleanName
      },
      editorialSummary: {
        cs: [
          `Oficiálně oznámená událost ${cleanName} (${item.startDate} – ${endDate}) z měsíčního přehledu Pokémon GO.`,
          `Podrobný seznam divokých spawnů, raidů a bonusů bude doplněn automaticky po vydání samostatného oficiálního článku.`
        ].join('\n\n'),
        en: [
          `Officially announced ${cleanName} event (${item.startDate} to ${endDate}) from the Pokémon GO Monthly Content Update.`,
          `Full spawn tables, bonuses, and research details will populate automatically once the dedicated announcement goes live.`
        ].join('\n\n'),
        ja: [
          `Pokémon GO公式の月間コンテンツアップデートで発表されたイベント「${cleanName}」（${item.startDate}〜${endDate}）です。`,
          `詳細な出現ポケモンやボーナスは公式個別記事の公開後に自動反映されます。`
        ].join('\n\n'),
        ru: [
          `Официально анонсированное событие ${cleanName} (${item.startDate} – ${endDate}) из ежемесячного обзора Pokémon GO.`,
          `Подробный список покемонов и бонусов появится автоматически после выхода отдельного официального анонса.`
        ].join('\n\n')
      },
      localizedBonuses: {
        cs: [`Potvrzený termín z oficiálního měsíčního kalendáře (${item.startDate} – ${endDate})`],
        en: [`Confirmed window from official Monthly Content Update (${item.startDate} to ${endDate})`],
        ja: [`公式月間カレンダー確定日程（${item.startDate}〜${endDate}）`],
        ru: [`Подтверждённые даты из официального календаря (${item.startDate} – ${endDate})`]
      },
      source: 'pokemongo.com',
      extraData: {
        isMonthlyOverview: true
      }
    });
  }

  return results;
}

/**
 * Parses official `save-the-date-*` articles (like `save-the-date-s25`) into individual
 * upcoming `community-day`, `max-battles`, `raid-day`, and `event` (Hatch Day) entries.
 */
export function expandSaveTheDateEvents(
  html: string,
  sourceUrl: string,
  existingEvents: EventData[] = [],
  options?: { image?: string }
): EventData[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim();
  const fallbackImg = isOfficialImageUrl(options?.image)
    ? options!.image!
    : isOfficialImageUrl(ogImage)
      ? ogImage!
      : undefined;

  $('script, style, nav, footer, header, svg').remove();
  const root = $('main, article, [role="main"]').first();
  const container = root.length ? root : $('body');

  let sectionContext: 'community-day' | 'other' = 'community-day';
  const parsedEntries: SaveTheDateParsedEntry[] = [];
  const seenKeys = new Set<string>();

  const multiDayRe =
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\s*[–—-]\s*(\d{1,2}),?\s+(20\d{2})\b/i;
  const singleDayRe =
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})\b/i;

  container.find('h2, h3, h4, p, li').each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    // Skip <p> nested inside <li> because we already inspect <li> cleanly
    if (tag === 'p' && $(el).closest('li').length > 0) return;

    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!text) return;

    const lower = text.toLowerCase();
    if (
      lower.includes('other fun in-game events') ||
      lower.includes('other in-game events') ||
      lower.includes('not the only events') ||
      lower.includes('aren’t the only events') ||
      lower.includes("aren't the only events")
    ) {
      sectionContext = 'other';
      return;
    }
    if (lower.includes('dates for next season') && lower.includes('community day')) {
      sectionContext = 'community-day';
      return;
    }

    let startDate: string | null = null;
    let endDate: string | null = null;

    const multi = text.match(multiDayRe);
    if (multi) {
      const mIdx = MONTH_INDEX[multi[1].toLowerCase()];
      const d1 = parseInt(multi[2], 10);
      const d2 = parseInt(multi[3], 10);
      const year = parseInt(multi[4], 10);
      if (mIdx !== undefined) {
        startDate = toDateOnly(year, mIdx, d1);
        endDate = toDateOnly(year, mIdx, d2);
      }
    } else {
      const single = text.match(singleDayRe);
      if (single) {
        const mIdx = MONTH_INDEX[single[1].toLowerCase()];
        const day = parseInt(single[2], 10);
        const year = parseInt(single[3], 10);
        if (mIdx !== undefined) {
          startDate = toDateOnly(year, mIdx, day);
          endDate = startDate;
        }
      }
    }

    if (!startDate || !endDate) return;

    const classification = classifySaveTheDateLine(text, sectionContext);
    if (!classification) return;

    const dedupKey = `${classification.eventType}:${startDate}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);

    parsedEntries.push({
      startDate,
      endDate,
      ...classification
    });
  });

  const generated: EventData[] = parsedEntries.map(entry => {
    const startYear = parseInt(entry.startDate.slice(0, 4), 10);
    const startMonthIdx = parseInt(entry.startDate.slice(5, 7), 10) - 1;
    const startDay = parseInt(entry.startDate.slice(8, 10), 10);
    const monthEn = MONTH_NAMES_EN[startMonthIdx] || '';
    const monthCs = MONTH_NAMES_CS[startMonthIdx] || '';
    const isMultiDay = entry.endDate !== entry.startDate;
    const endDay = parseInt(entry.endDate.slice(8, 10), 10);

    const dateReadableEn = isMultiDay
      ? `${monthEn} ${startDay}–${endDay}, ${startYear}`
      : `${monthEn} ${startDay}, ${startYear}`;
    const dateReadableCs = isMultiDay
      ? `${startDay}.–${endDay}. ${monthCs} ${startYear}`
      : `${startDay}. ${monthCs} ${startYear}`;

    const name = `${monthEn} ${entry.labelEn} (${dateReadableEn})`;
    const eventID = `save-the-date-${entry.startDate}-${slugifyPart(entry.labelEn, 28)}`;

    const localizedName: Record<Language, string> = {
      cs: `${entry.labelCs} (${dateReadableCs})`,
      en: name,
      ja: `${entry.labelJa}（${entry.startDate}）`,
      ru: `${entry.labelRu} (${entry.startDate})`
    };

    const editorialSummary: Record<Language, string> = {
      cs: [
        `Oficiálně potvrzený termín pro ${entry.labelCs} dne ${dateReadableCs} (standardní okno 14:00–17:00 místního času).`,
        `Hlavní Pokémon a detailní herní bonusy budou oznámeny v samostatném oficiálním příspěvku před začátkem události. Rezervujte si datum v kalendáři a připravte si zásobu Pokéballů a Star Piece.`
      ].join('\n\n'),
      en: [
        `Officially confirmed Save-the-Date slot for ${entry.labelEn} on ${dateReadableEn} (standard 2:00 p.m. – 5:00 p.m. local time window).`,
        `Featured Pokémon and full gameplay bonuses will be revealed in a dedicated announcement closer to launch. Mark your calendar and stock up on Poké Balls, Pinap Berries, and Raid Passes ahead of time.`
      ].join('\n\n'),
      ja: [
        `${entry.startDate} に開催予定の公式「${entry.labelJa}」（現地時間14:00〜17:00予定）の確定日程です。`,
        `対象ポケモンや詳細なイベントボーナスは開催前に公式発表されます。カレンダーに登録してアイテムを準備しておきましょう。`
      ].join('\n\n'),
      ru: [
        `Официально подтверждённая дата для события «${entry.labelRu}» — ${entry.startDate} (стандартное окно 14:00–17:00 по местному времени).`,
        `Главный покемон и полный список бонусов будут объявлены в отдельном анонсе ближе к началу. Отметьте дату в календаре заранее.`
      ].join('\n\n')
    };

    const localizedBonuses: Record<Language, string[]> = {
      cs: ['Oficiálně potvrzený termín události (14:00–17:00 místního času)'],
      en: ['Officially confirmed event window (2:00 p.m. – 5:00 p.m. local time)'],
      ja: ['公式発表済みの開催日程（現地時間14:00〜17:00予定）'],
      ru: ['Официально подтверждённая дата события (14:00–17:00 по местному времени)']
    };

    return {
      eventID,
      name,
      eventType: entry.eventType,
      heading: entry.heading,
      link: sourceUrl || OFFICIAL_NEWS_URL,
      image: fallbackImg || resolveCleanPokemonSprite(entry.defaultSprite),
      start: toLocalIso(entry.startDate, 14, 0),
      end: toLocalIso(entry.endDate, 17, 0),
      localizedName,
      editorialSummary,
      localizedBonuses,
      source: 'pokemongo.com',
      extraData: {
        isSaveTheDate: true
      }
    };
  });

  return deduplicateSaveTheDateAgainstFullEvents(generated, existingEvents);
}

// ============================================================================
// 3. Monthly Recurring Schedule Defaults, Synthesizer & Text Parser
// ============================================================================

const DEFAULT_SPOTLIGHT_POOL: Array<{ pokemon: string; bonusEn: string; canBeShiny: boolean }> = [
  { pokemon: 'Swinub', bonusEn: '2x Catch Stardust', canBeShiny: true },
  { pokemon: 'Spheal', bonusEn: '2x Catch XP', canBeShiny: true },
  { pokemon: 'Snover', bonusEn: '2x Catch Candy', canBeShiny: true },
  { pokemon: 'Delibird', bonusEn: '2x Transfer Candy', canBeShiny: true },
  { pokemon: 'Cubchoo', bonusEn: '2x Evolution XP', canBeShiny: true }
];

const DEFAULT_MAX_MONDAY_POOL: Array<{ pokemon: string; canBeShiny: boolean }> = [
  { pokemon: 'Dynamax Alolan Sandshrew', canBeShiny: true },
  { pokemon: 'Dynamax Slowpoke', canBeShiny: true },
  { pokemon: 'Dynamax Corphish', canBeShiny: true },
  { pokemon: 'Dynamax Beldum', canBeShiny: true },
  { pokemon: 'Dynamax Gastly', canBeShiny: true }
];

const DEFAULT_TIER5_BOSSES = ['Necrozma', 'Dialga', 'Palkia', 'Reshiram', 'Zekrom'];
const DEFAULT_MEGA_BOSSES = ['Mega Lucario', 'Mega Gardevoir', 'Mega Abomasnow', 'Mega Glalie'];
const DEFAULT_SHADOW5_BOSSES = ['Shadow Mewtwo', 'Shadow Registeel'];

/**
 * Generates a clean default recurring schedule covering the current week + next 4 weeks,
 * dynamically synced with active Raid Bosses so all recurring event categories are populated immediately.
 */
export function getDefaultMonthlySchedule(
  activeRaids: ScrapedRaidBoss[] = [],
  referenceDate: Date = new Date()
): MonthlyScheduleData {
  // Find Monday of the week containing referenceDate (UTC-safe)
  const dayOfWeek = referenceDate.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const week0Monday = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate() + diffToMonday
    )
  );

  const tier5Pool = activeRaids
    .filter(r => r.tier === '5' && r.name)
    .map(r => r.name);
  const megaPool = activeRaids
    .filter(r => r.tier === 'mega' && r.name)
    .map(r => r.name);
  const shadow5Pool = activeRaids
    .filter(r => r.tier === 'shadow-5' && r.name)
    .map(r => r.name);

  const effectiveTier5 = tier5Pool.length > 0 ? tier5Pool : DEFAULT_TIER5_BOSSES;
  const effectiveMega = megaPool.length > 0 ? megaPool : DEFAULT_MEGA_BOSSES;
  const effectiveShadow5 = shadow5Pool.length > 0 ? shadow5Pool : DEFAULT_SHADOW5_BOSSES;

  const spotlightHours: MonthlySpotlightHour[] = [];
  const raidHours: MonthlyRaidHour[] = [];
  const maxMondays: MonthlyMaxMonday[] = [];
  const raidRotations: MonthlyRaidRotation[] = [];

  for (let w = 0; w < 5; w++) {
    const mondayDate = formatDateAddDays(week0Monday, w * 7);
    const tuesdayDate = formatDateAddDays(week0Monday, w * 7 + 1);
    const wednesdayDate = formatDateAddDays(week0Monday, w * 7 + 2);

    const spot = DEFAULT_SPOTLIGHT_POOL[w % DEFAULT_SPOTLIGHT_POOL.length];
    spotlightHours.push({
      date: tuesdayDate,
      pokemon: spot.pokemon,
      bonusEn: spot.bonusEn,
      canBeShiny: spot.canBeShiny
    });

    const raidHourBoss = effectiveTier5[w % effectiveTier5.length];
    raidHours.push({
      date: wednesdayDate,
      bosses: [raidHourBoss],
      canBeShiny: true
    });

    const maxMon = DEFAULT_MAX_MONDAY_POOL[w % DEFAULT_MAX_MONDAY_POOL.length];
    maxMondays.push({
      date: mondayDate,
      pokemon: maxMon.pokemon,
      canBeShiny: maxMon.canBeShiny
    });
  }

  // 5-Star Raid Rotations (3 weekly windows starting Tuesday 10:00 -> Tuesday 10:00)
  for (let w = 0; w < 3; w++) {
    const startDay = formatDateAddDays(week0Monday, w * 7 + 1);
    const endDay = formatDateAddDays(week0Monday, (w + 1) * 7 + 1);
    const boss = effectiveTier5[w % effectiveTier5.length];
    raidRotations.push({
      start: toLocalIso(startDay, 10, 0),
      end: toLocalIso(endDay, 10, 0),
      tier: '5',
      bosses: [boss],
      canBeShiny: true
    });
  }

  // Mega Raid Rotations (2 weekly windows)
  for (let w = 0; w < 2; w++) {
    const startDay = formatDateAddDays(week0Monday, w * 7 + 1);
    const endDay = formatDateAddDays(week0Monday, (w + 1) * 7 + 1);
    const boss = effectiveMega[w % effectiveMega.length];
    raidRotations.push({
      start: toLocalIso(startDay, 10, 0),
      end: toLocalIso(endDay, 10, 0),
      tier: 'mega',
      bosses: [boss],
      canBeShiny: true
    });
  }

  // Shadow 5-Star Raid Weekend (upcoming Saturday 06:00 -> Sunday 22:00)
  const satDate = formatDateAddDays(week0Monday, 5);
  const sunDate = formatDateAddDays(week0Monday, 6);
  raidRotations.push({
    start: toLocalIso(satDate, 6, 0),
    end: toLocalIso(sunDate, 22, 0),
    tier: 'shadow-5',
    bosses: [effectiveShadow5[0]],
    canBeShiny: true
  });

  const labelMonth = MONTH_NAMES_EN[referenceDate.getUTCMonth()];
  return {
    monthLabel: `${labelMonth} ${referenceDate.getUTCFullYear()}`,
    updatedAt: new Date().toISOString(),
    spotlightHours,
    raidHours,
    maxMondays,
    raidRotations
  };
}

const WEEKDAY_LABELS: Record<number, { cs: string; en: string; ja: string; ru: string }> = {
  0: { cs: 'Nedělní', en: "Sunday's", ja: '日曜日', ru: 'Воскресный' },
  1: { cs: 'Pondělní', en: "Monday's", ja: '月曜日', ru: 'Понедельничный' },
  2: { cs: 'Úterní', en: "Tuesday's", ja: '火曜日', ru: 'Вторничный' },
  3: { cs: 'Středeční', en: "Wednesday's", ja: '水曜日', ru: 'Средовый' },
  4: { cs: 'Čtvrteční', en: "Thursday's", ja: '木曜日', ru: 'Четверговый' },
  5: { cs: 'Páteční', en: "Friday's", ja: '金曜日', ru: 'Пятничный' },
  6: { cs: 'Sobotní', en: "Saturday's", ja: '土曜日', ru: 'Субботний' }
};

function getWeekdayLabel(dateStr: string): { cs: string; en: string; ja: string; ru: string } {
  const parts = dateStr.split('-').map(n => parseInt(n, 10));
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const dayIdx = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
    return WEEKDAY_LABELS[dayIdx] || WEEKDAY_LABELS[4];
  }
  return WEEKDAY_LABELS[4];
}

/**
 * Converts a MonthlyScheduleData object into complete EventData entries for
 * `pokemon-spotlight-hour`, `raid-hour`, `max-mondays`, and `raid-battles`.
 */
export function synthesizeRecurringScheduleEvents(
  schedule: MonthlyScheduleData,
  activeRaids: ScrapedRaidBoss[] = [],
  options?: { sourceUrl?: string }
): EventData[] {
  if (!schedule) return [];
  const resolvedSourceUrl = options?.sourceUrl || OFFICIAL_NEWS_URL;

  const activeBossShinyMap = new Map<string, boolean>();
  for (const r of activeRaids) {
    if (r?.name) {
      activeBossShinyMap.set(r.name.toLowerCase().trim(), Boolean(r.canBeShiny));
    }
  }

  const resolveBossShiny = (name: string, explicit?: boolean): boolean => {
    if (typeof explicit === 'boolean') return explicit;
    const mapped = activeBossShinyMap.get(name.toLowerCase().trim());
    return mapped !== undefined ? mapped : true;
  };

  const events: EventData[] = [];

  // 1. Pokémon Spotlight Hours (18:00–19:00 local time)
  for (const item of schedule.spotlightHours || []) {
    if (!item?.date || (!item?.pokemon && !(Array.isArray(item?.pokemons) && item.pokemons.length > 0))) continue;
    const dateStr = item.date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

    const rawPokemonLabel = (item.pokemon || '').trim();
    const defaultShiny = item.canBeShiny ?? true;
    const normalizedEntries = normalizeMultiPokemonEntries(
      Array.isArray(item.pokemons) && item.pokemons.length > 0 ? item.pokemons : rawPokemonLabel,
      defaultShiny
    );
    const fallbackEntries =
      normalizedEntries.length > 0
        ? normalizedEntries
        : rawPokemonLabel
          ? [{ name: rawPokemonLabel, canBeShiny: defaultShiny }]
          : [];
    if (fallbackEntries.length === 0) continue;

    const pokemonList = fallbackEntries.map(entry => ({
      name: entry.name,
      image: resolveCleanPokemonSprite(entry.name, { isShiny: false }),
      canBeShiny: entry.canBeShiny
    }));
    const names = pokemonList.map(p => p.name);
    const localizedList = buildLocalizedPokemonListRecord(names);
    const displayEn = localizedList.en || rawPokemonLabel;
    const slugSource = rawPokemonLabel || names.join(' and ');
    const bonusTrans = translateSpotlightBonus(item.bonusEn || '2x Catch Stardust');
    const sprite = pokemonList[0].image;
    const anyCanBeShiny = pokemonList.some(p => p.canBeShiny);
    const eventID = `spotlight-${dateStr}-${slugifyPart(slugSource, 30)}`;
    const dayLabel = getWeekdayLabel(dateStr);

    events.push({
      eventID,
      name: `${displayEn} Spotlight Hour`,
      eventType: 'pokemon-spotlight-hour',
      heading: 'Pokémon Spotlight Hour',
      link: resolvedSourceUrl,
      image: sprite,
      start: toLocalIso(dateStr, 18, 0),
      end: toLocalIso(dateStr, 19, 0),
      localizedName: {
        cs: `Spotlight Hour: ${localizedList.cs}`,
        en: `${displayEn} Spotlight Hour`,
        ja: `スポットライトアワー：${localizedList.ja}`,
        ru: `Час спавна: ${localizedList.ru}`
      },
      editorialSummary: {
        cs: [
          `${dayLabel.cs} Pokémon Spotlight Hour (${dateStr}, 18:00–19:00) výrazně navyšuje výskyt ${localizedList.cs} v divočině po celou jednu hodinu.`,
          `Aktivní bonus: ${bonusTrans.cs}. Doporučujeme zapnout Mega evoluci shodného typu a připravit si dostatek Pokéballů, Pinap Berry a případně Star Piece nebo Lucky Egg.`
        ].join('\n\n'),
        en: [
          `${dayLabel.en} Pokémon Spotlight Hour (${dateStr}, 6:00 p.m. – 7:00 p.m. local time) boosts wild spawns of ${displayEn} for one full hour.`,
          `Featured bonus: ${bonusTrans.en}. Activate a matching-type Mega Evolution for extra Catch Candy/XL Candy and pair the hour with Star Pieces or Lucky Eggs if relevant.`
        ].join('\n\n'),
        ja: [
          `${dayLabel.ja}のスポットライトアワー（${dateStr} 18:00〜19:00）では ${localizedList.ja} が野生で大量発生します。`,
          `ボーナスは「${bonusTrans.ja}」です。同タイプのメガシンカを発動してアメとアメXLの獲得効率を高めましょう。`
        ].join('\n\n'),
        ru: [
          `Час спавна (${dateStr}, 18:00–19:00) значительно увеличивает появление ${localizedList.ru} в дикой природе на один час.`,
          `Бонус часа: ${bonusTrans.ru}. Активируйте подходящую Мега-эволюцию для дополнительных конфет и XL-конфет.`
        ].join('\n\n')
      },
      localizedBonuses: {
        cs: [bonusTrans.cs],
        en: [bonusTrans.en],
        ja: [bonusTrans.ja],
        ru: [bonusTrans.ru]
      },
      source: 'pokemongo.com',
      extraData: {
        spotlight: {
          name: displayEn,
          image: sprite,
          canBeShiny: anyCanBeShiny,
          bonus: bonusTrans.en,
          list: pokemonList
        }
      }
    });
  }

  // 2. Raid Hours (Wednesdays 18:00–19:00)
  for (const item of schedule.raidHours || []) {
    if (!item?.date || (!Array.isArray(item.bosses) && !Array.isArray(item.bossDetails))) continue;
    const dateStr = item.date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

    const bossEntries = normalizeMultiPokemonEntries(
      Array.isArray(item.bossDetails) && item.bossDetails.length > 0 ? item.bossDetails : item.bosses,
      item.canBeShiny ?? true
    );
    if (bossEntries.length === 0) continue;

    const cleanBosses = bossEntries.map(b => b.name);
    const localizedBosses = buildLocalizedPokemonListRecord(cleanBosses);
    const bossesLabel = localizedBosses.en || cleanBosses.join(', ');
    const primarySprite = resolveCleanPokemonSprite(cleanBosses[0]);
    const eventID = `raid-hour-${dateStr}-${slugifyPart(cleanBosses[0], 30)}`;

    events.push({
      eventID,
      name: `${bossesLabel} Raid Hour`,
      eventType: 'raid-hour',
      heading: 'Raid Hour',
      link: resolvedSourceUrl,
      image: primarySprite,
      start: toLocalIso(dateStr, 18, 0),
      end: toLocalIso(dateStr, 19, 0),
      localizedName: {
        cs: `Raid Hour: ${localizedBosses.cs}`,
        en: `${bossesLabel} Raid Hour`,
        ja: `レイドアワー：${localizedBosses.ja}`,
        ru: `Час рейдов: ${localizedBosses.ru}`
      },
      editorialSummary: {
        cs: [
          `Středeční Raid Hour (${dateStr}, 18:00–19:00) přináší zvýšený výskyt 5★ Raidů s ${localizedBosses.cs} na většině Gymů.`,
          `Ideální příležitost pro rychlé farmení XL Candy a 100% IV s lokální komunitou nebo Party Play bonusem.`
        ].join('\n\n'),
        en: [
          `Wednesday's Raid Hour (${dateStr}, 6:00 p.m. – 7:00 p.m. local time) spawns 5-Star Raids featuring ${bossesLabel} across almost every Gym.`,
          `Team up with local trainers and activate Party Play to chain raids quickly for XL Candy and Hundo hunting.`
        ].join('\n\n'),
        ja: [
          `水曜日のレイドアワー（${dateStr} 18:00〜19:00）では、ほとんどのジムに ${localizedBosses.ja} の伝説レイドが出現します。`,
          `チームコラボを活用して高個体値とアメXLを効率よく狙いましょう。`
        ].join('\n\n'),
        ru: [
          `Час рейдов по средам (${dateStr}, 18:00–19:00) открывает массовые 5★ рейды на ${localizedBosses.ru} почти на всех гимах.`,
          `Отличная возможность быстро пофармить XL-конфеты и 100% IV в компании с Party Play.`
        ].join('\n\n')
      },
      localizedBonuses: {
        cs: ['Zvýšený počet 5★ Raidů na Gymech mezi 18:00 a 19:00'],
        en: ['Increased 5-Star Raids on Gyms from 6:00 p.m. to 7:00 p.m.'],
        ja: ['18:00〜19:00の間、伝説レイドが大量発生'],
        ru: ['Повышенное количество 5★ рейдов с 18:00 до 19:00']
      },
      source: 'pokemongo.com',
      extraData: {
        raidbattles: {
          bosses: bossEntries.map(entry => {
            const b = entry.name;
            const stats = computeEncounterStats(b);
            return {
              name: b,
              image: resolveCleanPokemonSprite(b),
              canBeShiny: resolveBossShiny(b, entry.canBeShiny),
              ...(stats
                ? {
                    dexId: stats.dex,
                    types: stats.types,
                    minCp: stats.lv20MinCp,
                    maxCp: stats.lv20MaxCp,
                    minBoostedCp: stats.lv25MinCp,
                    maxBoostedCp: stats.lv25MaxCp,
                    weatherBoosts: stats.weatherBoosts
                  }
                : {})
            };
          })
        }
      }
    });
  }

  // 3. Max Mondays (Mondays 06:00–21:00 local time)
  for (const item of schedule.maxMondays || []) {
    if (!item?.date || (!item?.pokemon && !(Array.isArray(item?.pokemons) && item.pokemons.length > 0))) continue;
    const dateStr = item.date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

    const rawMaxLabel = (item.pokemon || '').trim();
    const defaultShiny = item.canBeShiny ?? true;
    const normalizedEntries = normalizeMultiPokemonEntries(
      Array.isArray(item.pokemons) && item.pokemons.length > 0 ? item.pokemons : rawMaxLabel,
      defaultShiny
    );
    const fallbackEntries =
      normalizedEntries.length > 0
        ? normalizedEntries
        : rawMaxLabel
          ? [{ name: rawMaxLabel, canBeShiny: defaultShiny }]
          : [];
    if (fallbackEntries.length === 0) continue;

    const maxBosses = fallbackEntries.map(entry => ({
      name: entry.name,
      image: resolveCleanPokemonSprite(entry.name.replace(/^dynamax\s+/i, '').trim() || entry.name),
      canBeShiny: entry.canBeShiny
    }));
    const names = maxBosses.map(b => b.name);
    const localizedMax = buildLocalizedPokemonListRecord(names);
    const displayEn = localizedMax.en || rawMaxLabel;
    const slugSource = rawMaxLabel || names.join(' and ');
    const sprite = maxBosses[0].image;
    const eventID = `max-monday-${dateStr}-${slugifyPart(slugSource, 30)}`;

    events.push({
      eventID,
      name: `${displayEn} during Max Monday`,
      eventType: 'max-mondays',
      heading: 'Max Mondays',
      link: resolvedSourceUrl,
      image: sprite,
      start: toLocalIso(dateStr, 6, 0),
      end: toLocalIso(dateStr, 21, 0),
      localizedName: {
        cs: `Max Monday: ${localizedMax.cs}`,
        en: `${displayEn} during Max Monday`,
        ja: `マックスマンデー：${localizedMax.ja}`,
        ru: `Макс-понедельник: ${localizedMax.ru}`
      },
      editorialSummary: {
        cs: [
          `Pondělní Max Monday (${dateStr}, 06:00–21:00) zaplaví Power Spoty souboji Max Battles s ${localizedMax.cs}.`,
          `Připravte si zásobu Max Particles a tým silných Dynamax counterů pro rychlý grind Candy a vysokého IV.`
        ].join('\n\n'),
        en: [
          `Max Monday (${dateStr}, 6:00 a.m. – 9:00 p.m. local time) features ${displayEn} taking over Power Spots in Max Battles.`,
          `Bank Max Particles beforehand and bring upgraded Dynamax counters to farm high-IV encounters and Candy efficiently.`
        ].join('\n\n'),
        ja: [
          `月曜日のマックスマンデー（${dateStr} 06:00〜21:00）では、パワースポットに ${localizedMax.ja} のマックスバトルが登場します。`,
          `マックス粒子を事前に貯めておき、強化したダイマックスポケモンで挑みましょう。`
        ].join('\n\n'),
        ru: [
          `Макс-понедельник (${dateStr}, 06:00–21:00) заполняет Power Spots Макс-битвами против ${localizedMax.ru}.`,
          `Заранее накопите Max Particles и подготовьте усиленных Dynamax-покемонов для быстрого фарма.`
        ].join('\n\n')
      },
      localizedBonuses: {
        cs: [`${localizedMax.cs} na Power Spotech během Max Monday (06:00–21:00)`],
        en: [`${displayEn} appearing at Power Spots during Max Monday (6:00 a.m. – 9:00 p.m.)`],
        ja: [`06:00〜21:00にパワースポットで${localizedMax.ja}が登場`],
        ru: [`${localizedMax.ru} на Power Spots в течение Max Monday (06:00–21:00)`]
      },
      source: 'pokemongo.com',
      extraData: {
        maxbattles: {
          bosses: maxBosses
        }
      }
    });
  }

  // 4. Raid Rotations (5-Star, Mega, Shadow 5-Star)
  for (const item of schedule.raidRotations || []) {
    if (!item?.start || !item?.end || (!Array.isArray(item.bosses) && !Array.isArray(item.bossDetails))) {
      continue;
    }
    const bossEntries = normalizeMultiPokemonEntries(
      Array.isArray(item.bossDetails) && item.bossDetails.length > 0 ? item.bossDetails : item.bosses,
      item.canBeShiny ?? true
    );
    if (bossEntries.length === 0) continue;
    const cleanBosses = bossEntries.map(b => b.name);

    const startIso = toLocalIso(item.start.trim(), 6, 0);
    const endIso = toLocalIso(item.end.trim(), 22, 0);
    if (Number.isNaN(Date.parse(startIso)) || Number.isNaN(Date.parse(endIso))) continue;

    const tier = item.tier === 'mega' || item.tier === 'shadow-5' ? item.tier : '5';
    const localizedBosses = buildLocalizedPokemonListRecord(cleanBosses);
    const bossesLabel = localizedBosses.en || cleanBosses.join(', ');
    const primarySprite = resolveCleanPokemonSprite(cleanBosses[0]);
    const eventID = `raid-rotation-${tier}-${startIso.slice(0, 10)}-${slugifyPart(cleanBosses[0], 28)}`;

    const tierTextEn =
      tier === 'mega'
        ? 'Mega Raids'
        : tier === 'shadow-5'
          ? 'Shadow Raids'
          : '5-Star Raid Battles';
    const tierTextCs =
      tier === 'mega'
        ? 'Mega Raidech'
        : tier === 'shadow-5'
          ? 'Shadow 5★ Raidech'
          : '5★ Raidech';
    const tierTextJa =
      tier === 'mega'
        ? 'メガレイド'
        : tier === 'shadow-5'
          ? 'シャドウ伝説レイド'
          : '伝説レイドバトル';
    const tierTextRu =
      tier === 'mega'
        ? 'Мега-рейдах'
        : tier === 'shadow-5'
          ? 'Теневых 5★ рейдах'
          : '5★ рейдах';

    const name = `${bossesLabel} in ${tierTextEn}`;

    events.push({
      eventID,
      name,
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: resolvedSourceUrl,
      image: primarySprite,
      start: startIso,
      end: endIso,
      localizedName: {
        cs: `${localizedBosses.cs} v ${tierTextCs}`,
        en: name,
        ja: `${tierTextJa}：${localizedBosses.ja}`,
        ru: `${localizedBosses.ru} в ${tierTextRu}`
      },
      editorialSummary: {
        cs: [
          `${localizedBosses.cs} se objevuje v ${tierTextCs} od ${startIso.slice(0, 10)} do ${endIso.slice(0, 10)}.`,
          tier === 'mega'
            ? `Sbírejte Mega Energy pro aktivaci Mega evoluce a posílení útoků i Candy bonusů celého týmu.`
            : tier === 'shadow-5'
              ? `Připravte si Purified Gems na potlačení Enraged fáze a koordinujte útok ve skupině.`
              : `Zkontrolujte nejlepší typové countery v sekci Raidy a využijte denní bezplatné Raid Passy.`
        ].join('\n\n'),
        en: [
          `${bossesLabel} features in ${tierTextEn} from ${startIso.slice(0, 10)} to ${endIso.slice(0, 10)}.`,
          tier === 'mega'
            ? `Farm Mega Energy to unlock Mega Evolution boosts for both raid damage and extra Catch Candy.`
            : tier === 'shadow-5'
              ? `Bring Purified Gems to subdue the boss when enraged and coordinate with local trainers.`
              : `Check optimal type counters in the Raids tab and maximize your daily free Raid Passes.`
        ].join('\n\n'),
        ja: [
          `${startIso.slice(0, 10)}〜${endIso.slice(0, 10)}の期間中、${tierTextJa}に ${localizedBosses.ja} が登場します。`,
          `レイド対策ポケモンを準備して高個体値や色違いを狙いましょう。`
        ].join('\n\n'),
        ru: [
          `${localizedBosses.ru} появляется в ${tierTextRu} с ${startIso.slice(0, 10)} по ${endIso.slice(0, 10)}.`,
          `Подберите лучших контр-покемонов во вкладке Рейды и используйте ежедневные бесплатные пассы.`
        ].join('\n\n')
      },
      localizedBonuses: {
        cs: [`Aktivní rotace: ${localizedBosses.cs} (${tierTextCs})`],
        en: [`Active rotation: ${bossesLabel} (${tierTextEn})`],
        ja: [`登場ボス：${localizedBosses.ja}（${tierTextJa}）`],
        ru: [`Активная ротация: ${localizedBosses.ru} (${tierTextRu})`]
      },
      source: 'pokemongo.com',
      extraData: {
        raidbattles: {
          bosses: bossEntries.map(entry => {
            const b = entry.name;
            const stats = computeEncounterStats(b);
            return {
              name: b,
              image: resolveCleanPokemonSprite(b),
              canBeShiny: resolveBossShiny(b, entry.canBeShiny),
              ...(stats
                ? {
                    dexId: stats.dex,
                    types: stats.types,
                    minCp: stats.lv20MinCp,
                    maxCp: stats.lv20MaxCp,
                    minBoostedCp: stats.lv25MinCp,
                    maxBoostedCp: stats.lv25MaxCp,
                    weatherBoosts: stats.weatherBoosts
                  }
                : {})
            };
          })
        }
      }
    });
  }

  return events;
}

// ============================================================================
// 4. Deterministic + Optional Gemini Monthly Schedule Text Parser
// ============================================================================

function parseSingleDateToken(raw: string, referenceYear: number): string | null {
  const isoMatch = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const m = raw.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:,?\s*(20\d{2}))?\b/i
  );
  if (m) {
    const monthIdx = MONTH_INDEX[m[1].toLowerCase()];
    const day = parseInt(m[2], 10);
    const year = m[3] ? parseInt(m[3], 10) : referenceYear;
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      return toDateOnly(year, monthIdx, day);
    }
  }
  return null;
}

function parseDateRangeToken(
  raw: string,
  referenceYear: number
): { start: string; end: string } | null {
  const isoRange = raw.match(/\b(20\d{2}-\d{2}-\d{2})\s*(?:to|–|—|-)\s*(20\d{2}-\d{2}-\d{2})\b/i);
  if (isoRange) {
    return {
      start: toLocalIso(isoRange[1], 10, 0),
      end: toLocalIso(isoRange[2], 10, 0)
    };
  }

  const textRange = raw.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:,?\s*(20\d{2}))?\s*(?:to|–|—|-)\s*(?:(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+)?(\d{1,2})(?:,?\s*(20\d{2}))?\b/i
  );
  if (textRange) {
    const sMonth = MONTH_INDEX[textRange[1].toLowerCase()];
    const sDay = parseInt(textRange[2], 10);
    const eMonth = textRange[4] ? MONTH_INDEX[textRange[4].toLowerCase()] : sMonth;
    const eDay = parseInt(textRange[5], 10);
    const eYear = textRange[6] ? parseInt(textRange[6], 10) : referenceYear;
    let sYear = textRange[3] ? parseInt(textRange[3], 10) : eYear;
    if (!textRange[3] && sMonth > eMonth) {
      sYear = eYear - 1;
    }
    if (sMonth !== undefined && eMonth !== undefined) {
      return {
        start: toLocalIso(toDateOnly(sYear, sMonth, sDay), 10, 0),
        end: toLocalIso(toDateOnly(eYear, eMonth, eDay), 10, 0)
      };
    }
  }

  return null;
}

/**
 * Pure deterministic parser converting pasted official monthly schedule text into MonthlyScheduleData.
 */
export function parseMonthlyScheduleTextDeterministic(
  rawText: string,
  referenceYear?: number
): MonthlyScheduleData {
  const yearMatch = (rawText || '').match(/\b(202\d|203\d)\b/);
  const baseYear = referenceYear || (yearMatch ? parseInt(yearMatch[1], 10) : new Date().getUTCFullYear());

  const spotlightHours: MonthlySpotlightHour[] = [];
  const raidHours: MonthlyRaidHour[] = [];
  const maxMondays: MonthlyMaxMonday[] = [];
  const raidRotations: MonthlyRaidRotation[] = [];

  type SectionMode = 'none' | 'spotlight' | 'raid-hour' | 'max-monday' | 'raid-5' | 'raid-mega' | 'raid-shadow';
  let section: SectionMode = 'none';
  let monthLabel: string | undefined;

  const lines = (rawText || '')
    .split(/\r?\n/)
    .map(l => l.replace(/^[\s•*-]+/, '').trim())
    .filter(Boolean);

  for (const line of lines) {
    const lower = line.toLowerCase();

    // Detect month heading like "December 2026 Schedule"
    if (!monthLabel) {
      const mh = line.match(
        /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i
      );
      if (mh && line.length < 60) {
        monthLabel = `${mh[1]} ${mh[2]}`;
      }
    }

    // Check section header transitions (lines without dates that name a section)
    const hasDate = Boolean(parseSingleDateToken(line, baseYear) || parseDateRangeToken(line, baseYear));
    if (!hasDate) {
      if (lower.includes('spotlight')) { section = 'spotlight'; continue; }
      if (lower.includes('raid hour')) { section = 'raid-hour'; continue; }
      if (lower.includes('max monday')) { section = 'max-monday'; continue; }
      if (lower.includes('mega raid')) { section = 'raid-mega'; continue; }
      if (lower.includes('shadow') && lower.includes('raid')) { section = 'raid-shadow'; continue; }
      if (lower.includes('5-star') || lower.includes('five-star') || lower.includes('raid battles') || lower.includes('raid rotation')) {
        section = 'raid-5';
        continue;
      }
      continue;
    }

    // Inline prefix overrides section mode for single lines
    let lineMode: SectionMode = section;
    let working = line;
    if (/^spotlight\s*hour\s*[:\-–—]/i.test(working)) {
      lineMode = 'spotlight';
      working = working.replace(/^spotlight\s*hour\s*[:\-–—]\s*/i, '');
    } else if (/^raid\s*hour\s*[:\-–—]/i.test(working)) {
      lineMode = 'raid-hour';
      working = working.replace(/^raid\s*hour\s*[:\-–—]\s*/i, '');
    } else if (/^max\s*monday\s*[:\-–—]/i.test(working)) {
      lineMode = 'max-monday';
      working = working.replace(/^max\s*monday\s*[:\-–—]\s*/i, '');
    } else if (/^mega\s*raids?\s*[:\-–—]/i.test(working)) {
      lineMode = 'raid-mega';
      working = working.replace(/^mega\s*raids?\s*[:\-–—]\s*/i, '');
    } else if (/^shadow\s*(?:5-?star\s*)?raids?\s*[:\-–—]/i.test(working)) {
      lineMode = 'raid-shadow';
      working = working.replace(/^shadow\s*(?:5-?star\s*)?raids?\s*[:\-–—]\s*/i, '');
    } else if (/^(?:5-?star|five-?star)\s*raids?\s*[:\-–—]/i.test(working)) {
      lineMode = 'raid-5';
      working = working.replace(/^(?:5-?star|five-?star)\s*raids?\s*[:\-–—]\s*/i, '');
    }

    if (lineMode === 'raid-5' || lineMode === 'raid-mega' || lineMode === 'raid-shadow') {
      const range = parseDateRangeToken(working, baseYear);
      if (!range) continue;
      // Extract boss list (strip date range and separators)
      const stripped = working
        .replace(
          /\b(?:20\d{2}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{1,2}(?:,?\s*20\d{2})?)\s*(?:to|–|—|-)\s*(?:20\d{2}-\d{2}-\d{2}|(?:(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+)?\d{1,2}(?:,?\s*20\d{2})?)/i,
          ''
        )
        .replace(/^[:\-–—|\s]+|[:\-–—|\s]+$/g, '')
        .trim();
      if (!stripped) continue;

      const canBeShiny = stripped.includes('*') || stripped.includes('✨') || !lower.includes('no shiny');
      const bosses = splitMultiPokemonNames(stripped.replace(/[*✨]/g, ''));
      if (bosses.length === 0) continue;

      const tier: MonthlyRaidRotation['tier'] =
        lineMode === 'raid-mega' ? 'mega' : lineMode === 'raid-shadow' ? 'shadow-5' : '5';

      raidRotations.push({
        start: range.start,
        end: range.end,
        tier,
        bosses,
        canBeShiny
      });
      continue;
    }

    const singleDate = parseSingleDateToken(working, baseYear);
    if (!singleDate) continue;

    // Extract remainder after date token
    const remainder = working
      .replace(
        /\b(?:20\d{2}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{1,2}(?:,?\s*20\d{2})?)\b/i,
        ''
      )
      .replace(/^[:\-–—|\s]+/, '')
      .trim();
    if (!remainder) continue;

    if (lineMode === 'spotlight') {
      const parenMatch = remainder.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      const pipeMatch = !parenMatch ? remainder.match(/^(.+?)\s*(?:\||–|—|-)\s*(2[x×].+|3[x×].+|bonus.+)$/i) : null;
      const pokemonRaw = (parenMatch ? parenMatch[1] : pipeMatch ? pipeMatch[1] : remainder).trim();
      const bonusRaw = (parenMatch ? parenMatch[2] : pipeMatch ? pipeMatch[2] : '2x Catch Stardust').trim();
      const pokemon = pokemonRaw.replace(/[*✨]/g, '').trim();
      const splitMons = splitMultiPokemonNames(pokemon);
      const defaultShiny = !lower.includes('no shiny');
      if (pokemon) {
        spotlightHours.push({
          date: singleDate,
          pokemon,
          ...(splitMons.length > 0
            ? { pokemons: splitMons.map(name => ({ name, canBeShiny: defaultShiny })) }
            : {}),
          bonusEn: bonusRaw,
          canBeShiny: defaultShiny
        });
      }
    } else if (lineMode === 'raid-hour') {
      const bosses = splitMultiPokemonNames(remainder.replace(/[*✨]/g, ''));
      if (bosses.length > 0) {
        raidHours.push({
          date: singleDate,
          bosses,
          canBeShiny: !lower.includes('no shiny')
        });
      }
    } else if (lineMode === 'max-monday') {
      const pokemon = remainder.replace(/[*✨]/g, '').trim();
      const splitMons = splitMultiPokemonNames(pokemon);
      const defaultShiny = !lower.includes('no shiny');
      if (pokemon) {
        maxMondays.push({
          date: singleDate,
          pokemon,
          ...(splitMons.length > 0
            ? { pokemons: splitMons.map(name => ({ name, canBeShiny: defaultShiny })) }
            : {}),
          canBeShiny: defaultShiny
        });
      }
    }
  }

  return {
    monthLabel,
    updatedAt: new Date().toISOString(),
    spotlightHours,
    raidHours,
    maxMondays,
    raidRotations
  };
}

/**
 * Parses official monthly schedule text into MonthlyScheduleData using the fast deterministic parser
 * with optional Gemini 2.5 Flash fallback when text is unstructured and GEMINI_API_KEY is available.
 */
export async function parseMonthlyScheduleText(
  rawText: string,
  options?: { useGemini?: boolean; apiKey?: string; referenceYear?: number }
): Promise<MonthlyScheduleData> {
  const deterministic = parseMonthlyScheduleTextDeterministic(rawText, options?.referenceYear);
  const detTotal =
    deterministic.spotlightHours.length +
    deterministic.raidHours.length +
    deterministic.maxMondays.length +
    deterministic.raidRotations.length;

  if (options?.useGemini === false || (detTotal >= 2 && options?.useGemini !== true)) {
    return deterministic;
  }

  const aiParsed = await parseMonthlyScheduleWithGemini(rawText, options?.apiKey);
  if (aiParsed) {
    const aiTotal =
      aiParsed.spotlightHours.length +
      aiParsed.raidHours.length +
      aiParsed.maxMondays.length +
      aiParsed.raidRotations.length;
    if (aiTotal > detTotal) {
      return aiParsed;
    }
  }

  return deterministic;
}

// ============================================================================
// 5. Multi-Stream Merge & Deduplication
// ============================================================================

/**
 * Filters out past/expired events whose end timestamp is older than `gracePeriodMs` (default 24h)
 * while keeping active, upcoming, and unannounced-date events intact.
 */
export function filterActiveAndUpcomingEvents(
  events: EventData[],
  options?: { nowMs?: number; gracePeriodMs?: number }
): EventData[] {
  const nowMs = options?.nowMs ?? Date.now();
  const gracePeriodMs = options?.gracePeriodMs ?? 24 * 60 * 60 * 1000;
  const cutoffMs = nowMs - gracePeriodMs;

  return (events || []).filter(ev => {
    const endOrStart = ev?.end || ev?.start;
    if (!endOrStart) return true; // Keep unannounced-date upcoming events
    const ms = Date.parse(endOrStart);
    if (Number.isNaN(ms)) return true;
    return ms >= cutoffMs;
  });
}

/**
 * Merges official news articles, expanded GBL/Save-the-Date/Choose-Your-Path events,
 * Monthly Content Update overview teasers, Seasons page events, and recurring monthly
 * schedule events with deterministic deduplication.
 */
export function mergeAndDeduplicateOfficialEvents(streams: {
  newsEvents?: EventData[];
  seasonEvents?: EventData[];
  recurringEvents?: EventData[];
  monthlyTeaserEvents?: EventData[];
  filterExpired?: boolean;
  nowMs?: number;
}): EventData[] {
  const news = streams.newsEvents || [];
  const season = streams.seasonEvents || [];
  const recurring = streams.recurringEvents || [];
  const monthlyTeasersInput = streams.monthlyTeaserEvents || [];

  // Separate dedicated full events from Save-the-Date / Monthly-overview / Season-overview placeholders
  const dedicatedNews = news.filter(
    e => !e.extraData?.isSaveTheDate && !e.extraData?.isSeasonOverview && !e.extraData?.isMonthlyOverview
  );
  const saveTheDateNews = news.filter(e => Boolean(e.extraData?.isSaveTheDate));
  const monthlyNewsTeasers = news.filter(e => Boolean(e.extraData?.isMonthlyOverview));
  const seasonDedicated = season.filter(e => !e.extraData?.isSeasonOverview);
  const seasonOverview = season.filter(e => Boolean(e.extraData?.isSeasonOverview));

  const allDedicated = [...dedicatedNews, ...seasonDedicated];
  const allMonthlyTeasers = [...monthlyNewsTeasers, ...monthlyTeasersInput];

  // Drop Monthly-overview teasers superseded by dedicated full articles
  const keptMonthlyTeasers = deduplicateSaveTheDateAgainstFullEvents(allMonthlyTeasers, allDedicated);

  // Drop Save-the-Date placeholders superseded by dedicated full articles OR richer monthly teasers
  const keptSaveTheDate = deduplicateSaveTheDateAgainstFullEvents(saveTheDateNews, allDedicated).filter(
    std => {
      const stdType = (std.eventType || '').toLowerCase();
      return !keptMonthlyTeasers.some(
        mt =>
          ((mt.eventType || '').toLowerCase() === stdType && datesOverlap(std.start, std.end, mt.start, mt.end)) ||
          datesMatchExactly(std.start, std.end, mt.start, mt.end)
      );
    }
  );

  // Drop Season-overview placeholders superseded by dedicated full articles, monthly teasers, OR Save-the-Date entries
  const keptSeasonOverview = seasonOverview.filter(ov => {
    const ovType = (ov.eventType || '').toLowerCase();
    const coveredByDedicated = allDedicated.some(
      d => (d.eventType || '').toLowerCase() === ovType && datesOverlap(ov.start, ov.end, d.start, d.end)
    );
    if (coveredByDedicated) return false;
    const coveredByMonthly = keptMonthlyTeasers.some(
      m => (m.eventType || '').toLowerCase() === ovType && datesOverlap(ov.start, ov.end, m.start, m.end)
    );
    if (coveredByMonthly) return false;
    const coveredByStd = keptSaveTheDate.some(
      s => (s.eventType || '').toLowerCase() === ovType && datesOverlap(ov.start, ov.end, s.start, s.end)
    );
    return !coveredByStd;
  });

  // Final pass: deduplicate by eventID (preserving priority: dedicated -> monthlyTeasers -> saveTheDate -> seasonOverview -> recurring)
  const combined = [
    ...allDedicated,
    ...keptMonthlyTeasers,
    ...keptSaveTheDate,
    ...keptSeasonOverview,
    ...recurring
  ];
  const byId = new Map<string, EventData>();
  for (const ev of combined) {
    if (!ev?.eventID) continue;
    if (!byId.has(ev.eventID)) {
      byId.set(ev.eventID, ev);
    }
  }

  let finalEvents = Array.from(byId.values());
  if (streams.filterExpired) {
    finalEvents = filterActiveAndUpcomingEvents(finalEvents, { nowMs: streams.nowMs });
  }

  return finalEvents.sort((a, b) => {
    const aMs = a.start ? Date.parse(a.start) : Number.MAX_SAFE_INTEGER;
    const bMs = b.start ? Date.parse(b.start) : Number.MAX_SAFE_INTEGER;
    const safeA = Number.isNaN(aMs) ? Number.MAX_SAFE_INTEGER : aMs;
    const safeB = Number.isNaN(bMs) ? Number.MAX_SAFE_INTEGER : bMs;
    return safeA - safeB;
  });
}
