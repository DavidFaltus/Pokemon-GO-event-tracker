import axios from 'axios';
import crypto from 'crypto';
import * as cheerio from 'cheerio';
import { dataStore } from '../dataStore';
import { EventData, Language, MonthlyScheduleData, SpecialEventDetails } from '../types';
import {
  cleanHtmlForAiIngest,
  extractMonthlyContentUpdateWithGeminiVision,
  extractOfficialNewsEventWithGemini
} from '../ai/aiFallbackIngest';
import { parseComplexEventHtml, translateTextToCs } from '../scraper';
import {
  populateSpecialEventDetailsImages,
  resolveCleanPokemonSprite
} from './pokemonStatsEngine';
import {
  normalizeSpecialEventDetailsQuality,
  syncEventQualityAndMaxBattles
} from './eventDataNormalization';
import {
  deduplicateSaveTheDateAgainstFullEvents,
  expandChooseYourPathEvents,
  expandGblScheduleEvents,
  expandSaveTheDateEvents,
  filterActiveAndUpcomingEvents,
  synthesizeMonthlyTeaserEvents,
  synthesizeRecurringScheduleEvents
} from './scheduleExpander';

export const OFFICIAL_NEWS_LISTING_URL = 'https://pokemongo.com/en/news';
export const OFFICIAL_SEASONS_URL = 'https://pokemongo.com/en/seasons';
const OFFICIAL_USER_AGENT = 'PoGoEventsBot/2.0 (+https://pogoevents.app)';
const HTTP_CACHE_STORE_KEY = 'official_news_http_cache';

export function getOfficialNewsCacheStoreKey(): string {
  const prefix = process.env.OFFICIAL_NEWS_STORE_PREFIX || (process.env.VITEST ? 'test_vitest_' : '');
  return `${prefix}${HTTP_CACHE_STORE_KEY}`;
}

const DEFAULT_ARTICLE_RECHECK_MS = 12 * 60 * 60 * 1000; // 12h cooldown before re-checking active articles
const DEFAULT_SCHEDULE_RECHECK_MS = 72 * 60 * 60 * 1000; // 72h cooldown for multi-event schedules (GBL, Save-the-Date, Monthly, Choose Your Path)
const ENDED_EVENT_LOCK_MS = 24 * 60 * 60 * 1000; // Never re-fetch articles whose event ended >24h ago

export interface OfficialNewsListingItem {
  url: string;
  slug: string;
  title: string;
  publishedAt?: string;
  image?: string;
}

export interface OfficialArticleCacheEntry {
  url: string;
  etag?: string;
  lastModified?: string;
  contentHash: string;
  imagesHash?: string;
  updatedAt: string;
  fetchedAt?: string;
  parsedBy?: 'gemini' | 'deterministic' | 'expander' | 'vision';
  event: EventData;
  details: SpecialEventDetails;
  expandedEvents?: EventData[];
  monthlySchedule?: MonthlyScheduleData;
}

export interface OfficialSeasonCacheEntry {
  url: string;
  etag?: string;
  lastModified?: string;
  contentHash: string;
  updatedAt: string;
  events: EventData[];
}

export interface OfficialNewsHttpCacheState {
  listingEtag?: string;
  listingLastModified?: string;
  listingContentHash?: string;
  listingItems: OfficialNewsListingItem[];
  articlesByUrl: Record<string, OfficialArticleCacheEntry>;
  seasonPage?: OfficialSeasonCacheEntry;
}

export interface OfficialIngestStats {
  fetched: number;
  notModified: number;
  hashHits: number;
  cacheSkips: number;
  geminiCalls: number;
  deterministicFallbacks: number;
}

const DEFAULT_CACHE_STATE: OfficialNewsHttpCacheState = {
  listingItems: [],
  articlesByUrl: {}
};

export function computeContentHash(text: string): string {
  const normalized = (text || '').replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update(normalized, 'utf-8').digest('hex');
}

export function normalizeOfficialUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return OFFICIAL_NEWS_LISTING_URL;
  let fullUrl: string;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    fullUrl = trimmed.replace(/^http:\/\//i, 'https://');
  } else if (trimmed.startsWith('/')) {
    fullUrl = `https://pokemongo.com${trimmed}`;
  } else {
    fullUrl = `https://pokemongo.com/en/news/${trimmed.replace(/^\/+/, '')}`;
  }

  // Canonicalize pokemongo.com/news/<slug> -> pokemongo.com/en/news/<slug> to maximize cache hits
  try {
    const parsed = new URL(fullUrl);
    if (
      (parsed.hostname === 'pokemongo.com' || parsed.hostname === 'www.pokemongo.com') &&
      /^\/news\/[a-z0-9][a-z0-9_-]+/i.test(parsed.pathname)
    ) {
      parsed.hostname = 'pokemongo.com';
      parsed.pathname = `/en${parsed.pathname}`;
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // Keep fullUrl as-is
  }
  return fullUrl;
}

export function isOfficialPokemonGoUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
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

/**
 * Returns true ONLY for dedicated official news/post article URLs (e.g. `/news/tropical-paradise-2026`),
 * preventing detail scrapers from accidentally fetching listing pages (`/en/news`, `/en/seasons`).
 */
export function isOfficialArticleUrl(url?: string): boolean {
  if (!isOfficialPokemonGoUrl(url)) return false;
  try {
    const parsed = new URL(url!);
    return /^\/(?:[a-z]{2}(?:-[A-Za-z]{2,4})?\/)?(?:news|post)\/[a-z0-9][a-z0-9_-]+/i.test(
      parsed.pathname
    );
  } catch {
    return false;
  }
}

/**
 * Extracts official monthly calendar infographic image URLs from a `monthly-content-update-*` article.
 * Filters out small site logos/icons and horizontal 2:1 hero banners, keeping only vertical/large schedule infographics.
 */
export function extractMonthlyInfographicUrls(html: string): string[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const urls: string[] = [];
  const seen = new Set<string>();

  $('img').each((_, el) => {
    const src = ($(el).attr('src') || '').trim();
    if (!src || !src.startsWith('http')) return;
    const lower = src.toLowerCase();
    if (lower.includes('leekduck') || lower.includes('scrapedduck') || lower.includes('pokemongohub')) {
      return;
    }

    const width = parseInt($(el).attr('width') || '0', 10);
    const height = parseInt($(el).attr('height') || '0', 10);
    const alt = ($(el).attr('alt') || '').toLowerCase();

    // Skip logos/icons
    if (alt.includes('logo') || alt.includes('pokéball') || alt.includes('pokeball') || alt.includes('the pokémon company')) {
      return;
    }

    // Official monthly schedule infographics are portrait/square (typically 960x1200)
    const isScheduleDimensions =
      (width >= 600 && height >= 700) ||
      (height >= 800 && height >= width);

    if (isScheduleDimensions && !seen.has(src)) {
      seen.add(src);
      urls.push(src);
    }
  });

  return urls;
}

export function slugifyEventId(urlOrTitle: string): string {
  try {
    if (urlOrTitle.startsWith('http')) {
      const parsed = new URL(urlOrTitle);
      const segments = parsed.pathname.split('/').filter(Boolean);
      const last = segments[segments.length - 1];
      if (last && last !== 'news' && last !== 'post') {
        return last
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '');
      }
    }
  } catch {
    // Fallback to title slugification
  }
  return (urlOrTitle || 'official-event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Pure parser for Official Pokémon GO News listing HTML (`https://pokemongo.com/en/news`).
 */
export function parseOfficialNewsListingHtml(html: string): OfficialNewsListingItem[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const results: OfficialNewsListingItem[] = [];
  const seen = new Set<string>();

  $('a').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    if (!href) return;
    const isNewsLink =
      /\/(?:en\/)?news\/[a-z0-9-]+/i.test(href) || /\/(?:en\/)?post\/[a-z0-9-]+/i.test(href);
    if (!isNewsLink) return;

    const url = normalizeOfficialUrl(href);
    if (!isOfficialPokemonGoUrl(url) || seen.has(url)) return;

    const headingEl = $(el).find('h1, h2, h3, h4, [class*="title"]').first();
    const rawTitle = (headingEl.length ? headingEl.text() : $(el).text())
      .replace(/\s+/g, ' ')
      .trim();

    const dateMatch = rawTitle.match(/^([A-Za-z]{3,9}\s+\d{1,2},\s+\d{4})\s*/);
    const publishedAt =
      $(el).find('time').attr('datetime') ||
      $(el).find('time').text().trim() ||
      (dateMatch ? dateMatch[1] : undefined);
    const title = rawTitle.replace(/^[A-Za-z]{3,9}\s+\d{1,2},\s+\d{4}\s*/, '').trim();

    if (!title || title.length < 5) return;

    const imgSrc = $(el).find('img').first().attr('src') || '';
    const image =
      imgSrc && imgSrc.startsWith('http') && !imgSrc.toLowerCase().includes('leekduck')
        ? imgSrc
        : undefined;

    seen.add(url);
    results.push({
      url,
      slug: slugifyEventId(url),
      title,
      publishedAt,
      image
    });
  });

  return results;
}

/**
 * Identifies corporate, merch, promotional, regional notice, or non-gameplay news posts
 * that should NOT clutter the Pokémon GO Event Tracker feed.
 */
export function isNonEventNewsArticle(slug: string, title: string): boolean {
  const s = (slug || '').toLowerCase().trim();
  const t = (title || '').toLowerCase().trim();

  // Never filter out explicit gameplay articles like timed research, raids, community day, go pass, gbl, save-the-date, monthly updates, or choose-your-path
  if (
    /timed-research|community-?day|raid-day|max-battle|go-pass|go-battle-league|save-the-date|monthly-content-update|choose-your-path/.test(s)
  ) {
    return false;
  }

  const nonEventSlugPatterns: RegExp[] = [
    /\bpaid-gifts\b/,
    /pokemon-crocs/,
    /pokemon-center-[a-z0-9-]+-opens/,
    /black-friday/,
    /explorer-gadget/,
    /community-meetups/,
    /friday-update/,
    /gameplay-update/,
    /stamp-rally-details/,
    /forever-stamp-rally/,
    /get-ready-for-/,
    /additional[_-]info/,
    /ana[_-]blue/,
    /^20\d{2}(?:$|[_-](?!community|go-|raid|holiday|winter|spring|summer|autumn))/,
    /^gowa(?:$|[_-](?:cdmx|global-europe|additional|info|update))/
  ];

  if (nonEventSlugPatterns.some(re => re.test(s))) {
    return true;
  }

  const nonEventTitlePatterns: RegExp[] = [
    /\bpaid gifts\b/,
    /\bcrocs\b/,
    /pok[eé]mon center .+ opens/,
    /\bblack friday\b/,
    /\bexplorer gadget\b/,
    /\bcommunity meetups?\b/,
    /\bfind your community\b/,
    /\bnotice regarding gameplay\b/,
    /\bfriday experience update\b/,
    /\bblue pok[eé]mon jet\b/,
    /\bstamp rallies clarification\b/,
    /\bdiscover more of the city\b/,
    /\bdiscover new city adventures\b/
  ];

  if (nonEventTitlePatterns.some(re => re.test(t))) {
    return true;
  }

  return false;
}

function inferEventTypeAndHeading(
  title: string,
  slug: string = ''
): { eventType: string; heading: string } {
  const lower = `${title || ''} ${slug || ''}`.toLowerCase();
  if (lower.includes('community day') || lower.includes('communityday')) {
    return { eventType: 'community-day', heading: 'Community Day' };
  }
  if (lower.includes('raid day')) {
    return { eventType: 'raid-day', heading: 'Raid Day' };
  }
  if (lower.includes('raid hour')) {
    return { eventType: 'raid-hour', heading: 'Raid Hour' };
  }
  if (lower.includes('spotlight hour')) {
    return { eventType: 'pokemon-spotlight-hour', heading: 'Pokémon Spotlight Hour' };
  }
  if (lower.includes('max monday')) {
    return { eventType: 'max-mondays', heading: 'Max Mondays' };
  }
  if (
    lower.includes('max battle') ||
    lower.includes('gigantamax') ||
    lower.includes('dynamax')
  ) {
    return { eventType: 'max-battles', heading: 'Max Battles' };
  }
  if (lower.includes('go pass') || lower.includes('go-pass')) {
    return { eventType: 'go-pass', heading: 'GO Pass' };
  }
  if (lower.includes('choose your path') || lower.includes('choose-your-path')) {
    return { eventType: 'choose-your-path', heading: 'Choose Your Path' };
  }
  if (lower.includes('hatch day') || lower.includes('hatch-day')) {
    return { eventType: 'hatch-day', heading: 'Hatch Day' };
  }
  if (lower.includes('catch mastery') || lower.includes('catch-mastery')) {
    return { eventType: 'catch-mastery', heading: 'Catch Mastery' };
  }
  if (lower.includes('research day') || lower.includes('research-day')) {
    return { eventType: 'research-day', heading: 'Research Day' };
  }
  if (lower.includes('timed research') || lower.includes('duolingo')) {
    return { eventType: 'research', heading: 'Research' };
  }
  if (lower.includes('team go rocket') || lower.includes('taken over')) {
    return { eventType: 'team-go-rocket', heading: 'Team GO Rocket Takeover' };
  }
  if (lower.includes('wild area') || lower.includes('wild-area')) {
    return { eventType: 'go-wild-area', heading: 'Pokémon GO Wild Area' };
  }
  if (lower.includes('go fest')) {
    return { eventType: 'go-fest', heading: 'Pokémon GO Fest' };
  }
  if (lower.includes('go tour')) {
    return { eventType: 'pokemon-go-tour', heading: 'Pokémon GO Tour' };
  }
  if (lower.includes('go battle league') || /\bgbl\b/.test(lower)) {
    return { eventType: 'go-battle-league', heading: 'GO Battle League' };
  }
  if (/\bseason\b/.test(lower) && !lower.includes('save the date')) {
    return { eventType: 'season', heading: 'Season' };
  }
  return { eventType: 'event', heading: 'Event' };
}

const MONTH_INDEX: Record<string, number> = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11
};

function parseTimeParts(timeStr?: string): { hours: number; minutes: number } {
  if (!timeStr) return { hours: 10, minutes: 0 };
  const m = timeStr.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/i);
  if (!m) return { hours: 10, minutes: 0 };
  let hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3].toLowerCase().replace(/\./g, '');
  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  return { hours, minutes };
}

function toIsoLocal(year: number, monthIdx: number, day: number, hours: number, minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(monthIdx + 1)}-${pad(day)}T${pad(hours)}:${pad(minutes)}:00.000`;
}

/**
 * Extract start/end ISO date strings from official Pokémon GO announcement text.
 * Returns `{ start: null, end: null }` safely if dates cannot be parsed reliably.
 */
export function extractEventDatesFromText(
  text: string,
  fallbackYear?: number
): {
  start: string | null;
  end: string | null;
} {
  if (!text) return { start: null, end: null };

  const MONTH_PAT =
    '(January|February|March|April|May|June|July|August|September|October|November|December)';
  const TIME_PAT = '(\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?m\\.?)';

  // Pattern 1: "Month D1, and [Weekday,] Month D2, YYYY, from H:MM p.m. to H:MM p.m."
  // (must run before singleDayRange so "December 12, and Sunday, December 13, 2026, from 2:00 p.m. to 5:00 p.m." keeps Dec 12!)
  const twoDayWindow = text.match(
    new RegExp(
      `\\b${MONTH_PAT}\\s+(\\d{1,2}),?\\s+and\\s+(?:[A-Za-z]+,?\\s+)?${MONTH_PAT}\\s+(\\d{1,2}),?\\s+(\\d{4}),?\\s+(?:from\\s+)?${TIME_PAT}\\s+(?:to|–|—|-)\\s+${TIME_PAT}`,
      'i'
    )
  );
  if (twoDayWindow) {
    const sMonth = MONTH_INDEX[twoDayWindow[1].toLowerCase()];
    const sDay = parseInt(twoDayWindow[2], 10);
    const eMonth = MONTH_INDEX[twoDayWindow[3].toLowerCase()];
    const eDay = parseInt(twoDayWindow[4], 10);
    const eYear = parseInt(twoDayWindow[5], 10);
    const sYear = sMonth > eMonth ? eYear - 1 : eYear;
    const startT = parseTimeParts(twoDayWindow[6]);
    const endT = parseTimeParts(twoDayWindow[7]);
    return {
      start: toIsoLocal(sYear, sMonth, sDay, startT.hours, startT.minutes),
      end: toIsoLocal(eYear, eMonth, eDay, endT.hours, endT.minutes)
    };
  }

  // Pattern 2: "Month DD, YYYY, from H:MM a.m. to H:MM p.m."
  const singleDayRange = text.match(
    new RegExp(
      `\\b${MONTH_PAT}\\s+(\\d{1,2}),?\\s+(\\d{4}),?\\s+(?:from\\s+)?${TIME_PAT}\\s+(?:to|–|—|-)\\s+${TIME_PAT}`,
      'i'
    )
  );
  if (singleDayRange) {
    const monthIdx = MONTH_INDEX[singleDayRange[1].toLowerCase()];
    const day = parseInt(singleDayRange[2], 10);
    const year = parseInt(singleDayRange[3], 10);
    const startT = parseTimeParts(singleDayRange[4]);
    const endT = parseTimeParts(singleDayRange[5]);
    return {
      start: toIsoLocal(year, monthIdx, day, startT.hours, startT.minutes),
      end: toIsoLocal(year, monthIdx, day, endT.hours, endT.minutes)
    };
  }

  // Pattern 3: "Month DD, [YYYY,] at 10:00 a.m. to [Weekday,] Month DD, YYYY, at 8:00 p.m."
  // Handles BOTH full-year ("December 10, 2026 ... to December 15, 2026")
  // AND end-year-only ("December 8, at 10:00 a.m. to Monday, December 14, 2026, at 8:00 p.m.")
  const multiDayRange = text.match(
    new RegExp(
      `\\b${MONTH_PAT}\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?(?:,?\\s+at\\s+${TIME_PAT})?\\s+(?:to|until|through|–|—|-)\\s+(?:[A-Za-z]+,?\\s+)?${MONTH_PAT}\\s+(\\d{1,2}),?\\s+(\\d{4})(?:,?\\s+at\\s+${TIME_PAT})?`,
      'i'
    )
  );
  if (multiDayRange) {
    const sMonth = MONTH_INDEX[multiDayRange[1].toLowerCase()];
    const sDay = parseInt(multiDayRange[2], 10);
    const eMonth = MONTH_INDEX[multiDayRange[5].toLowerCase()];
    const eDay = parseInt(multiDayRange[6], 10);
    const eYear = parseInt(multiDayRange[7], 10);
    const sYear = multiDayRange[3]
      ? parseInt(multiDayRange[3], 10)
      : sMonth > eMonth
        ? eYear - 1
        : eYear;
    const sTime = parseTimeParts(multiDayRange[4] || '10:00 a.m.');
    const eTime = parseTimeParts(multiDayRange[8] || '8:00 p.m.');

    return {
      start: toIsoLocal(sYear, sMonth, sDay, sTime.hours, sTime.minutes),
      end: toIsoLocal(eYear, eMonth, eDay, eTime.hours, eTime.minutes)
    };
  }

  // Pattern 4: Same-month day range with year: "February 19 to 21, 2027" / "February 27 and 28, 2027" / "November 6–8, 2026"
  const sameMonthWithYear = text.match(
    new RegExp(
      `\\b${MONTH_PAT}\\s+(\\d{1,2})\\s*(?:to|and|–|—|-)\\s*(\\d{1,2}),?\\s+(\\d{4})\\b`,
      'i'
    )
  );
  if (sameMonthWithYear) {
    const monthIdx = MONTH_INDEX[sameMonthWithYear[1].toLowerCase()];
    const sDay = parseInt(sameMonthWithYear[2], 10);
    const eDay = parseInt(sameMonthWithYear[3], 10);
    const year = parseInt(sameMonthWithYear[4], 10);
    return {
      start: toIsoLocal(year, monthIdx, sDay, 10, 0),
      end: toIsoLocal(year, monthIdx, eDay, 20, 0)
    };
  }

  // Pattern 5: Yearless multi-day range with explicit times (when fallbackYear is known from slug/title)
  if (fallbackYear) {
    const yearlessMulti = text.match(
      new RegExp(
        `\\b${MONTH_PAT}\\s+(\\d{1,2}),?\\s+at\\s+${TIME_PAT}\\s+(?:to|until|through|–|—|-)\\s+(?:[A-Za-z]+,?\\s+)?${MONTH_PAT}\\s+(\\d{1,2}),?\\s+at\\s+${TIME_PAT}`,
        'i'
      )
    );
    if (yearlessMulti) {
      const sMonth = MONTH_INDEX[yearlessMulti[1].toLowerCase()];
      const sDay = parseInt(yearlessMulti[2], 10);
      const sTime = parseTimeParts(yearlessMulti[3]);
      const eMonth = MONTH_INDEX[yearlessMulti[4].toLowerCase()];
      const eDay = parseInt(yearlessMulti[5], 10);
      const eTime = parseTimeParts(yearlessMulti[6]);
      const eYear = eMonth < sMonth ? fallbackYear + 1 : fallbackYear;
      return {
        start: toIsoLocal(fallbackYear, sMonth, sDay, sTime.hours, sTime.minutes),
        end: toIsoLocal(eYear, eMonth, eDay, eTime.hours, eTime.minutes)
      };
    }

    const yearlessShort = text.match(
      new RegExp(`\\b${MONTH_PAT}\\s+(\\d{1,2})\\s*[–—-]\\s*(\\d{1,2})\\b`, 'i')
    );
    if (yearlessShort) {
      const monthIdx = MONTH_INDEX[yearlessShort[1].toLowerCase()];
      const sDay = parseInt(yearlessShort[2], 10);
      const eDay = parseInt(yearlessShort[3], 10);
      return {
        start: toIsoLocal(fallbackYear, monthIdx, sDay, 10, 0),
        end: toIsoLocal(fallbackYear, monthIdx, eDay, 20, 0)
      };
    }
  }

  // Pattern 6: Narrative "starts on Month D [at TIME] ... until Month D, YYYY [at TIME]" (e.g. Duolingo collab)
  const narrativeWindow = text.match(
    new RegExp(
      `(?:starts?|begins?)\\s+(?:on\\s+)?${MONTH_PAT}\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?(?:,?\\s+at\\s+${TIME_PAT})?[\\s\\S]{0,220}?(?:until|through|ends?\\s+on)\\s+${MONTH_PAT}\\s+(\\d{1,2}),?\\s+(\\d{4})(?:,?\\s+at\\s+${TIME_PAT})?`,
      'i'
    )
  );
  if (narrativeWindow) {
    const sMonth = MONTH_INDEX[narrativeWindow[1].toLowerCase()];
    const sDay = parseInt(narrativeWindow[2], 10);
    const eMonth = MONTH_INDEX[narrativeWindow[5].toLowerCase()];
    const eDay = parseInt(narrativeWindow[6], 10);
    const eYear = parseInt(narrativeWindow[7], 10);
    const sYear = narrativeWindow[3]
      ? parseInt(narrativeWindow[3], 10)
      : sMonth > eMonth
        ? eYear - 1
        : eYear;
    const sTime = parseTimeParts(narrativeWindow[4] || '10:00 a.m.');
    const eTime = parseTimeParts(narrativeWindow[8] || '11:59 p.m.');
    return {
      start: toIsoLocal(sYear, sMonth, sDay, sTime.hours, sTime.minutes),
      end: toIsoLocal(eYear, eMonth, eDay, eTime.hours, eTime.minutes)
    };
  }

  return { start: null, end: null };
}

function localizeCommonBonus(enBonus: string, lang: 'ja' | 'ru'): string {
  const b = (enBonus || '').trim();
  if (!b) return b;
  const lower = b.toLowerCase();

  const rules: Array<[RegExp, { ja: string; ru: string }]> = [
    [/1\/2\s*(?:egg\s*)?hatch\s*distance/i, { ja: 'タマゴのふか距離が1/2', ru: '1/2 расстояния вылупления яиц' }],
    [/1\/4\s*(?:egg\s*)?hatch\s*distance/i, { ja: 'タマゴのふか距離が1/4', ru: '1/4 расстояния вылупления яиц' }],
    [/2[×x]\s*catch\s*stardust/i, { ja: '捕獲時のほしのすな2倍', ru: '2× Звёздной пыли за поимку' }],
    [/3[×x]\s*catch\s*stardust/i, { ja: '捕獲時のほしのすな3倍', ru: '3× Звёздной пыли за поимку' }],
    [/2[×x]\s*catch\s*xp/i, { ja: '捕獲時のXP2倍', ru: '2× XP за поимку' }],
    [/3[×x]\s*catch\s*xp/i, { ja: '捕獲時のXP3倍', ru: '3× XP за поимку' }],
    [/2[×x]\s*catch\s*candy/i, { ja: '捕獲時のアメ2倍', ru: '2× конфет за поимку' }],
    [/2[×x]\s*hatch\s*candy/i, { ja: 'タマゴふか時のアメ2倍', ru: '2× конфет за вылупление' }],
    [/2[×x]\s*transfer\s*candy/i, { ja: '博士送り時のアメ2倍', ru: '2× конфет за перенос' }],
    [/2[×x]\s*evolv(?:e|ution)\s*xp/i, { ja: '進化時のXP2倍', ru: '2× XP за эволюцию' }],
    [/seasonal mega raid/i, { ja: 'シーズン限定メガレイド＆新登場', ru: 'Сезонные Мега-рейды и дебюты' }],
    [/seasonal dynamax/i, { ja: 'ダイマックス＆キョダイマックスバトル', ru: 'Сезонные Динамакс и Гигантамакс битвы' }],
    [/seasonal go pass/i, { ja: 'シーズンGOパス＆デラックス報酬', ru: 'Сезонный GO Pass и Deluxe награды' }],
    [/monthly community day/i, { ja: '毎月のコミュニティ・デイ開催', ru: 'Ежемесячные Дни Сообщества' }],
    [/worldwide pok[eé]mon go tour/i, { ja: '全世界対象のPokémon GO Tour開催', ru: 'Глобальный праздник Pokémon GO Tour' }],
    [/regional raids, habitats/i, { ja: '地域限定レイド・生息地・色違い初登場', ru: 'Региональные рейды, биомы и дебюты Shiny' }],
    [/exclusive special research/i, { ja: '限定スペシャルリサーチ＆色違い確率アップ', ru: 'Эксклюзивный квест и повышенный шанс Shiny' }],
    [/in-person live event/i, { ja: '現地リアルイベント開催', ru: 'Офлайн-событие на месте проведения' }],
    [/frustration/i, { ja: 'わざマシンスペシャルで「やつあたり」消去可能', ru: 'Можно снять Frustration с помощью Charged TM' }]
  ];

  for (const [re, trans] of rules) {
    if (re.test(lower)) return trans[lang];
  }

  if (lang === 'ja') {
    return b
      .replace(/\bStardust\b/gi, 'ほしのすな')
      .replace(/\bCandy XL\b/gi, 'アメXL')
      .replace(/\bCandy\b/gi, 'アメ')
      .replace(/\bRaid Pass(?:es)?\b/gi, 'レイドパス')
      .replace(/\bShiny\b/gi, '色違い')
      .replace(/\bEggs?\b/gi, 'タマゴ');
  }
  return b
    .replace(/\bStardust\b/gi, 'Звёздная пыль')
    .replace(/\bCandy XL\b/gi, 'Конфеты XL')
    .replace(/\bCandy\b/gi, 'конфеты')
    .replace(/\bRaid Pass(?:es)?\b/gi, 'рейд-пассы')
    .replace(/\bEggs?\b/gi, 'яйца');
}

/**
 * Generates 100% original, concise 4-language (cs/en/ja/ru) taglines, summaries & localized fields
 * purely from extracted structured facts (zero verbatim Niantic copy, zero filler boilerplate).
 */
export function buildOriginalLocalizedEventCopy(params: {
  name: string;
  eventType: string;
  heading: string;
  start: string | null;
  end: string | null;
  bonusesEn: string[];
  spawns: string[];
  featuredMoves: string[];
}): {
  localizedName: Record<Language, string>;
  shortTagline: Record<Language, string>;
  editorialSummary: Record<Language, string>;
  localizedBonuses: Record<Language, string[]>;
} {
  const { name, heading, start, end, bonusesEn, spawns, featuredMoves } = params;

  const bonusesCs = bonusesEn.map(b => translateTextToCs(b));
  const bonusesJa = bonusesEn.map(b => localizeCommonBonus(b, 'ja'));
  const bonusesRu = bonusesEn.map(b => localizeCommonBonus(b, 'ru'));

  const topSpawnsStr = spawns.slice(0, 4).join(', ');
  const topMovesStr = featuredMoves.slice(0, 2).join(', ');
  const dateInfoEn = start && end ? `${start.slice(0, 10)} – ${end.slice(0, 10)}` : 'TBA';
  const dateInfoCs = start && end ? `${start.slice(0, 10)} – ${end.slice(0, 10)}` : 'brzy';

  const localizedName: Record<Language, string> = {
    cs: translateTextToCs(name) || name,
    en: name,
    ja: `${name}（${heading}）`,
    ru: `${name} (${heading})`
  };

  const firstBonusCs = bonusesCs[0] || heading;
  const firstBonusEn = bonusesEn[0] || heading;
  const firstBonusJa = bonusesJa[0] || heading;
  const firstBonusRu = bonusesRu[0] || heading;

  const shortTagline: Record<Language, string> = {
    cs: (topSpawnsStr ? `${topSpawnsStr} • ${firstBonusCs}` : `${localizedName.cs} • ${firstBonusCs}`).slice(0, 68),
    en: (topSpawnsStr ? `${topSpawnsStr} • ${firstBonusEn}` : `${name} • ${firstBonusEn}`).slice(0, 68),
    ja: (topSpawnsStr ? `${topSpawnsStr}・${firstBonusJa}` : `${name}・${firstBonusJa}`).slice(0, 60),
    ru: (topSpawnsStr ? `${topSpawnsStr} • ${firstBonusRu}` : `${name} • ${firstBonusRu}`).slice(0, 68)
  };

  const editorialSummary: Record<Language, string> = {
    cs: topSpawnsStr
      ? `${localizedName.cs} (${dateInfoCs}): hlavní cíle ${topSpawnsStr}${topMovesStr ? `, útoky ${topMovesStr}` : ''}${bonusesCs[0] ? ` a bonus ${bonusesCs[0]}` : ''}.`
      : `${localizedName.cs} (${dateInfoCs}): ${bonusesCs.slice(0, 2).join('; ') || heading}.`,
    en: topSpawnsStr
      ? `${name} (${dateInfoEn}): featured ${topSpawnsStr}${topMovesStr ? `, moves ${topMovesStr}` : ''}${bonusesEn[0] ? `, plus ${bonusesEn[0]}` : ''}.`
      : `${name} (${dateInfoEn}): ${bonusesEn.slice(0, 2).join('; ') || heading}.`,
    ja: topSpawnsStr
      ? `${name}（${dateInfoEn}）：注目は${topSpawnsStr}${topMovesStr ? `、特別わざ${topMovesStr}` : ''}${bonusesJa[0] ? `、${bonusesJa[0]}` : ''}。`
      : `${name}（${dateInfoEn}）：${bonusesJa.slice(0, 2).join('・') || heading}。`,
    ru: topSpawnsStr
      ? `${name} (${dateInfoEn}): ключевые покемоны — ${topSpawnsStr}${topMovesStr ? `, атаки ${topMovesStr}` : ''}${bonusesRu[0] ? `, бонус: ${bonusesRu[0]}` : ''}.`
      : `${name} (${dateInfoEn}): ${bonusesRu.slice(0, 2).join('; ') || heading}.`
  };

  const localizedBonuses: Record<Language, string[]> = {
    cs: bonusesCs,
    en: bonusesEn,
    ja: bonusesJa,
    ru: bonusesRu
  };

  return { localizedName, shortTagline, editorialSummary, localizedBonuses };
}

/**
 * Deterministic rule-based parser for an official Pokémon GO news article.
 * Used as a fast zero-cost fallback whenever GEMINI_API_KEY is not configured or unavailable.
 */
export function parseOfficialNewsArticleDeterministic(article: {
  url: string;
  title: string;
  html: string;
  eventID?: string;
  image?: string;
}): { event: EventData; details: SpecialEventDetails } {
  const eventID = article.eventID || slugifyEventId(article.url || article.title);
  const cleanText = cleanHtmlForAiIngest(article.html);
  const contentHash = computeContentHash(cleanText);
  const { eventType, heading } = inferEventTypeAndHeading(article.title, eventID);
  const yearHintMatch = `${eventID} ${article.title}`.match(/\b(202\d|203\d)\b/);
  const fallbackYear = yearHintMatch ? parseInt(yearHintMatch[1], 10) : undefined;
  const { start, end } = extractEventDatesFromText(cleanText, fallbackYear);

  const parsedDetails = parseComplexEventHtml(article.html, eventID);
  const officialUrl = isOfficialPokemonGoUrl(article.url)
    ? normalizeOfficialUrl(article.url)
    : OFFICIAL_NEWS_LISTING_URL;

  const bonusesEn = (parsedDetails.bonuses || [])
    .map(b => b.text?.en || b.text?.cs || '')
    .filter(Boolean);
  const spawnNames = (parsedDetails.spawns || []).map(s => s.name).filter(Boolean);
  const featuredMoves = (parsedDetails.featuredAttacks || [])
    .map(a => `${a.pokemonName}: ${a.moveName}`)
    .filter(Boolean);

  const { localizedName, shortTagline, editorialSummary, localizedBonuses } = buildOriginalLocalizedEventCopy({
    name: article.title,
    eventType,
    heading,
    start,
    end,
    bonusesEn,
    spawns: spawnNames,
    featuredMoves
  });

  const populatedParsed = populateSpecialEventDetailsImages(parsedDetails);

  const firstFeaturedPokemon =
    spawnNames[0] ||
    populatedParsed.raids?.[0]?.list?.[0]?.name ||
    populatedParsed.debuts?.[0]?.name;

  const featuredImage =
    article.image && !article.image.toLowerCase().includes('leekduck')
      ? article.image
      : firstFeaturedPokemon
        ? resolveCleanPokemonSprite(firstFeaturedPokemon)
        : resolveCleanPokemonSprite('Pikachu');

  const details: SpecialEventDetails = normalizeSpecialEventDetailsQuality(
    {
      ...populatedParsed,
      eventID,
      officialLink: officialUrl,
      localizedName,
      shortTagline,
      editorialSummary,
      localizedBonuses,
      contentHash,
      sourcesMerged: ['OfficialNews', 'DeterministicParser']
    },
    { eventID, name: article.title, eventType }
  );

  const event: EventData = syncEventQualityAndMaxBattles(
    {
      eventID,
      name: article.title,
      eventType,
      heading,
      link: officialUrl,
      image: featuredImage,
      start,
      end,
      localizedName: details.localizedName || localizedName,
      shortTagline: details.shortTagline || shortTagline,
      editorialSummary: details.editorialSummary || editorialSummary,
      localizedBonuses: details.localizedBonuses || localizedBonuses,
      contentHash,
      source: 'pokemongo.com'
    },
    details
  );

  return { event, details };
}

async function loadHttpCacheState(): Promise<OfficialNewsHttpCacheState> {
  const state = await dataStore.get<OfficialNewsHttpCacheState | null>(getOfficialNewsCacheStoreKey(), {
    defaultValue: null
  });
  return {
    listingEtag: state?.listingEtag,
    listingLastModified: state?.listingLastModified,
    listingContentHash: state?.listingContentHash,
    listingItems: Array.isArray(state?.listingItems) ? [...state!.listingItems] : [],
    articlesByUrl:
      state?.articlesByUrl && typeof state.articlesByUrl === 'object'
        ? { ...state.articlesByUrl }
        : {},
    seasonPage: state?.seasonPage ? { ...state.seasonPage } : undefined
  };
}

async function saveHttpCacheState(state: OfficialNewsHttpCacheState): Promise<void> {
  await dataStore.set(getOfficialNewsCacheStoreKey(), state).catch(() => {});
}

function isGblScheduleSlug(slugOrUrl: string): boolean {
  return /go-battle-league/i.test(slugOrUrl || '');
}

function isSaveTheDateSlug(slugOrUrl: string): boolean {
  return /save-the-date/i.test(slugOrUrl || '');
}

function isChooseYourPathSlug(slugOrUrl: string): boolean {
  return /choose-your-path/i.test(slugOrUrl || '');
}

function isMonthlyContentUpdateSlug(slugOrUrl: string): boolean {
  return /monthly-content-update/i.test(slugOrUrl || '');
}

function isExpandableScheduleSlug(slugOrUrl: string): boolean {
  return (
    isGblScheduleSlug(slugOrUrl) ||
    isSaveTheDateSlug(slugOrUrl) ||
    isChooseYourPathSlug(slugOrUrl) ||
    isMonthlyContentUpdateSlug(slugOrUrl)
  );
}

/**
 * Normalizes eventType & heading so Gemini outputs (or older cached entries) never
 * downgrade specialized event categories (`max-battles`, `go-pass`, `choose-your-path`, etc.)
 * to generic `event` — ensuring reliable deduplication against placeholders.
 */
function normalizeEventTypeAndHeading(event: EventData): EventData {
  if (!event) return event;
  const inferred = inferEventTypeAndHeading(event.name || '', event.eventID || '');
  const currentType = (event.eventType || '').toLowerCase().trim();
  const inferredType = inferred.eventType;
  const lowerIdentity = `${event.name || ''} ${event.eventID || ''}`.toLowerCase();

  // Fix false-positive 'go-pass' assigned by AI to regular events that merely mention GO Pass in body text
  if (
    currentType === 'go-pass' &&
    !lowerIdentity.includes('go pass') &&
    !lowerIdentity.includes('go-pass')
  ) {
    return {
      ...event,
      eventType: inferredType,
      heading: inferred.heading
    };
  }

  // Upgrade generic 'event' or 'research' to a more specific canonical type inferred from slug/title
  const shouldUpgrade =
    !currentType ||
    currentType === 'event' ||
    (currentType === 'research' && inferredType === 'choose-your-path');

  if (shouldUpgrade && inferredType !== 'event') {
    return {
      ...event,
      eventType: inferredType,
      heading: event.heading && event.heading !== 'Event' ? event.heading : inferred.heading
    };
  }
  return event;
}

function isCachedEntryEnded(entry: OfficialArticleCacheEntry, nowMs: number = Date.now()): boolean {
  const cutoff = nowMs - ENDED_EVENT_LOCK_MS;
  if (Array.isArray(entry.expandedEvents) && entry.expandedEvents.length > 0) {
    // Only locked as ended if ALL expanded events have ended >24h ago
    return entry.expandedEvents.every(ev => {
      const endStr = ev.end || ev.start;
      if (!endStr) return false;
      const ms = Date.parse(endStr);
      return !Number.isNaN(ms) && ms < cutoff;
    });
  }
  const endStr = entry.event?.end || entry.event?.start;
  if (!endStr) return false;
  const ms = Date.parse(endStr);
  return !Number.isNaN(ms) && ms < cutoff;
}

function hasConfiguredGeminiKey(explicitKey?: string): boolean {
  const key = explicitKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_KEY || '';
  return key.trim().length > 0;
}

/**
 * Ingest a single official Pokémon GO news article with multi-layer zero-waste caching:
 * 1. Ended-event lock: already-ended cached events are skipped with 0 HTTP & 0 Gemini calls.
 * 2. Recheck cooldown (`skipIfCachedWithinMs`): freshly cached articles are skipped with 0 HTTP & 0 Gemini calls.
 * 3. ETag / If-Modified-Since (HTTP 304): 0 parsing & 0 Gemini calls.
 * 4. SHA-256 content/images hash deduplication: NEVER re-calls Gemini if content is unchanged.
 * Automatically expands multi-event schedules (`go-battle-league-*`, `save-the-date-*`,
 * `choose-your-path-*`, and `monthly-content-update-*` infographics via Gemini Vision).
 */
export async function ingestSingleOfficialArticle(
  url: string,
  eventID?: string,
  options?: {
    force?: boolean;
    forceAi?: boolean;
    skipIfCachedWithinMs?: number;
    apiKey?: string;
    title?: string;
    image?: string;
    sharedCacheState?: OfficialNewsHttpCacheState;
    deferSave?: boolean;
    onCacheMutated?: () => void;
  }
): Promise<{
  event: EventData;
  details: SpecialEventDetails;
  expandedEvents?: EventData[];
  monthlySchedule?: MonthlyScheduleData;
  isMonthlyContainer?: boolean;
  cacheHit: 'cache-skip' | 'not-modified' | 'hash-hit' | 'gemini' | 'deterministic';
} | null> {
  const normalizedUrl = normalizeOfficialUrl(url);
  if (!isOfficialArticleUrl(normalizedUrl)) {
    console.warn(`[officialNewsIngest] Refused non-article or non-official URL: ${normalizedUrl}`);
    return null;
  }

  const cacheState = options?.sharedCacheState ?? (await loadHttpCacheState());
  const persistCacheIfNeeded = async () => {
    options?.onCacheMutated?.();
    if (!options?.deferSave) {
      await saveHttpCacheState(cacheState);
    }
  };
  const cached = cacheState.articlesByUrl[normalizedUrl];
  const resolvedSlugHint = eventID || slugifyEventId(normalizedUrl);
  const isMonthly =
    isMonthlyContentUpdateSlug(resolvedSlugHint) || isMonthlyContentUpdateSlug(normalizedUrl);
  const needsExpansion =
    isExpandableScheduleSlug(resolvedSlugHint) || isExpandableScheduleSlug(normalizedUrl);
  const geminiAvailable = hasConfiguredGeminiKey(options?.apiKey);

  // Check if a cached monthly update is still waiting for Gemini Vision extraction (e.g. key was just added)
  const monthlyNeedsVisionUpgrade = Boolean(
    isMonthly && geminiAvailable && cached && !cached.monthlySchedule
  );
  // Check if a cached routine article was only parsed deterministically and can be upgraded once now that Gemini is configured
  const articleNeedsAiUpgrade = Boolean(
    !needsExpansion &&
      geminiAvailable &&
      cached &&
      cached.parsedBy === 'deterministic' &&
      !isCachedEntryEnded(cached)
  );

  // If cached entry exists for an expandable article but predates expansion support, force re-parse once
  const canUseCached = Boolean(
    !options?.force &&
      cached &&
      (!needsExpansion || Array.isArray(cached.expandedEvents)) &&
      !monthlyNeedsVisionUpgrade &&
      !articleNeedsAiUpgrade
  );

  // Fast Path 0 & 1: Zero HTTP requests & Zero Gemini calls when already scraped & fresh (or ended!)
  if (canUseCached && cached) {
    const nowMs = Date.now();
    const ended = isCachedEntryEnded(cached, nowMs);
    const lastCheckedMs = Date.parse(cached.fetchedAt || cached.updatedAt || '');
    const withinCooldown =
      typeof options?.skipIfCachedWithinMs === 'number' &&
      options.skipIfCachedWithinMs > 0 &&
      !Number.isNaN(lastCheckedMs) &&
      nowMs - lastCheckedMs < options.skipIfCachedWithinMs;

    if (ended || withinCooldown) {
      const normalizedEv = normalizeEventTypeAndHeading(cached.event);
      const cleanDetails = normalizeSpecialEventDetailsQuality(cached.details, normalizedEv);
      const cleanEv = syncEventQualityAndMaxBattles(normalizedEv, cleanDetails);
      return {
        event: cleanEv,
        details: cleanDetails,
        expandedEvents: cached.expandedEvents,
        monthlySchedule: cached.monthlySchedule,
        isMonthlyContainer: isMonthly,
        cacheHit: 'cache-skip'
      };
    }
  }

  const headers: Record<string, string> = {
    'User-Agent': OFFICIAL_USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };
  if (canUseCached && cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }
  if (canUseCached && cached?.lastModified) {
    headers['If-Modified-Since'] = cached.lastModified;
  }

  try {
    const response = await axios.get<string>(normalizedUrl, {
      headers,
      timeout: 12000,
      validateStatus: status => (status >= 200 && status < 300) || status === 304
    });

    const nowIso = new Date().toISOString();

    // HTTP 304 Not Modified -> Zero parsing, Zero Gemini tokens!
    if (response.status === 304 && cached) {
      cached.fetchedAt = nowIso;
      cached.event = normalizeEventTypeAndHeading(cached.event);
      await persistCacheIfNeeded();
      return {
        event: cached.event,
        details: cached.details,
        expandedEvents: cached.expandedEvents,
        monthlySchedule: cached.monthlySchedule,
        isMonthlyContainer: isMonthly,
        cacheHit: 'not-modified'
      };
    }

    const html = typeof response.data === 'string' ? response.data : '';
    const cleanText = cleanHtmlForAiIngest(html);
    const contentHash = computeContentHash(cleanText);
    const infographicUrls = isMonthly ? extractMonthlyInfographicUrls(html) : [];
    const imagesHash =
      isMonthly && infographicUrls.length > 0
        ? computeContentHash([...infographicUrls].sort().join('|'))
        : undefined;

    // SHA-256 Content & Images Hash Deduplication -> NEVER re-call Gemini if unchanged (even on force unless forceAi)!
    const hashUnchanged = Boolean(
      cached &&
        !options?.forceAi &&
        !monthlyNeedsVisionUpgrade &&
        !articleNeedsAiUpgrade &&
        (!needsExpansion || Array.isArray(cached.expandedEvents)) &&
        cached.contentHash === contentHash &&
        (!isMonthly || cached.imagesHash === imagesHash)
    );

    if (hashUnchanged && cached) {
      cached.etag = (response.headers?.etag as string) || cached.etag;
      cached.lastModified = (response.headers?.['last-modified'] as string) || cached.lastModified;
      cached.fetchedAt = nowIso;
      cached.updatedAt = nowIso;
      cached.event = normalizeEventTypeAndHeading(cached.event);
      await persistCacheIfNeeded();
      return {
        event: cached.event,
        details: cached.details,
        expandedEvents: cached.expandedEvents,
        monthlySchedule: cached.monthlySchedule,
        isMonthlyContainer: isMonthly,
        cacheHit: 'hash-hit'
      };
    }

    const $ = cheerio.load(html);
    const pageTitle =
      options?.title ||
      $('h1').first().text().trim() ||
      $('meta[property="og:title"]').attr('content')?.trim() ||
      $('title').text().trim() ||
      slugifyEventId(normalizedUrl);
    const ogImage =
      options?.image || $('meta[property="og:image"]').attr('content')?.trim() || undefined;
    const resolvedEventId = eventID || slugifyEventId(normalizedUrl);

    // Check if this article is a multi-event schedule (GBL, Save-the-Date, Choose Your Path, or Monthly Content Update)
    let expandedEvents: EventData[] | undefined;
    let monthlySchedule: MonthlyScheduleData | undefined;
    let parsedBy: OfficialArticleCacheEntry['parsedBy'] = 'deterministic';

    if (isGblScheduleSlug(resolvedEventId) || isGblScheduleSlug(normalizedUrl)) {
      const gblEvents = expandGblScheduleEvents(html, normalizedUrl, { image: ogImage });
      if (gblEvents.length > 0) {
        expandedEvents = gblEvents;
        parsedBy = 'expander';
      }
    } else if (isSaveTheDateSlug(resolvedEventId) || isSaveTheDateSlug(normalizedUrl)) {
      const stdEvents = expandSaveTheDateEvents(html, normalizedUrl, [], { image: ogImage });
      if (stdEvents.length > 0) {
        expandedEvents = stdEvents;
        parsedBy = 'expander';
      }
    } else if (isChooseYourPathSlug(resolvedEventId) || isChooseYourPathSlug(normalizedUrl)) {
      const cypEvents = expandChooseYourPathEvents(html, normalizedUrl, {
        image: ogImage,
        title: pageTitle
      });
      if (cypEvents.length > 0) {
        expandedEvents = cypEvents;
        parsedBy = 'expander';
      }
    } else if (isMonthly) {
      // Monthly Content Update -> Extract schedule & upcoming teaser events from official infographics via Gemini Vision ONCE!
      const yearMatch = `${resolvedEventId} ${pageTitle}`.match(/\b(202\d|203\d)\b/);
      const referenceYear = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getUTCFullYear();
      const visionResult =
        infographicUrls.length > 0
          ? await extractMonthlyContentUpdateWithGeminiVision(
              {
                url: normalizedUrl,
                title: pageTitle,
                imageUrls: infographicUrls,
                referenceYear,
                referenceMonth: pageTitle
              },
              { apiKey: options?.apiKey }
            )
          : null;

      if (visionResult) {
        monthlySchedule = visionResult.schedule;
        const recurringFromMonthly = synthesizeRecurringScheduleEvents(visionResult.schedule, [], {
          sourceUrl: normalizedUrl
        });
        const teasersFromMonthly = synthesizeMonthlyTeaserEvents(
          visionResult.upcomingEvents,
          normalizedUrl,
          ogImage
        );
        expandedEvents = [...recurringFromMonthly, ...teasersFromMonthly];
        parsedBy = 'vision';
      } else {
        // Keep empty array so monthly container doesn't leak as a dateless broken event when GEMINI_API_KEY is unset
        expandedEvents = [];
        parsedBy = 'deterministic';
      }
    }

    // Pre-check dates deterministically: NEVER spend Gemini tokens on an already-ended past news article!
    const preYearMatch = `${resolvedEventId} ${pageTitle}`.match(/\b(202\d|203\d)\b/);
    const preDates = extractEventDatesFromText(
      cleanText,
      preYearMatch ? parseInt(preYearMatch[1], 10) : undefined
    );
    const preEndStr = preDates.end || preDates.start;
    const preEndMs = preEndStr ? Date.parse(preEndStr) : NaN;
    const isAlreadyEndedArticle =
      !Number.isNaN(preEndMs) && preEndMs < Date.now() - ENDED_EVENT_LOCK_MS;

    // Try Gemini 2.5 Flash extraction first (only if API key configured, not already expanded/monthly, and not already ended)
    const geminiResult =
      expandedEvents !== undefined || isMonthly || isAlreadyEndedArticle
        ? null
        : await extractOfficialNewsEventWithGemini(
            {
              url: normalizedUrl,
              title: pageTitle,
              htmlOrText: html,
              eventID: resolvedEventId
            },
            { apiKey: options?.apiKey }
          );

    let event: EventData;
    let details: SpecialEventDetails;
    let cacheHit: 'gemini' | 'deterministic';

    if (geminiResult) {
      const normalizedEventType = normalizeEventTypeAndHeading({
        eventID: resolvedEventId,
        name: geminiResult.name,
        eventType: geminiResult.eventType,
        heading: geminiResult.heading,
        link: normalizedUrl,
        image: '',
        start: geminiResult.start,
        end: geminiResult.end,
        localizedName: geminiResult.localizedName,
        ...(geminiResult.shortTagline ? { shortTagline: geminiResult.shortTagline } : {}),
        editorialSummary: geminiResult.editorialSummary,
        localizedBonuses: geminiResult.localizedBonuses,
        ...(geminiResult.scope ? { scope: geminiResult.scope } : {}),
        contentHash,
        source: 'pokemongo.com'
      });
      const populatedDetails = normalizeSpecialEventDetailsQuality(
        {
          ...geminiResult.details,
          eventID: resolvedEventId,
          officialLink: normalizedUrl,
          contentHash
        },
        normalizedEventType
      );
      const firstFeatured =
        populatedDetails.spawns?.[0]?.name ||
        populatedDetails.raids?.[0]?.list?.[0]?.name ||
        populatedDetails.debuts?.[0]?.name ||
        populatedDetails.featuredAttacks?.[0]?.pokemonName;
      const cleanImage =
        ogImage && !ogImage.toLowerCase().includes('leekduck')
          ? ogImage
          : resolveCleanPokemonSprite(firstFeatured || pageTitle);

      event = syncEventQualityAndMaxBattles(
        {
          ...normalizedEventType,
          image: cleanImage
        },
        populatedDetails
      );
      details = populatedDetails;
      cacheHit = 'gemini';
      parsedBy = 'gemini';
    } else {
      const det = parseOfficialNewsArticleDeterministic({
        url: normalizedUrl,
        title: pageTitle,
        html,
        eventID: resolvedEventId,
        image: ogImage
      });
      const normalizedEv = normalizeEventTypeAndHeading(det.event);
      details = normalizeSpecialEventDetailsQuality(det.details, normalizedEv);
      event = syncEventQualityAndMaxBattles(normalizedEv, details);
      cacheHit = parsedBy === 'vision' ? 'gemini' : 'deterministic';
    }

    cacheState.articlesByUrl[normalizedUrl] = {
      url: normalizedUrl,
      etag: response.headers?.etag as string | undefined,
      lastModified: response.headers?.['last-modified'] as string | undefined,
      contentHash,
      ...(imagesHash ? { imagesHash } : {}),
      updatedAt: nowIso,
      fetchedAt: nowIso,
      parsedBy,
      event,
      details,
      ...(expandedEvents !== undefined ? { expandedEvents } : {}),
      ...(monthlySchedule ? { monthlySchedule } : {})
    };
    await persistCacheIfNeeded();

    return {
      event,
      details,
      expandedEvents,
      monthlySchedule,
      isMonthlyContainer: isMonthly,
      cacheHit
    };
  } catch (err: any) {
    console.warn(`[officialNewsIngest] Failed to fetch ${normalizedUrl}: ${err.message}`);
    if (cached) {
      return {
        event: normalizeEventTypeAndHeading(cached.event),
        details: cached.details,
        expandedEvents: cached.expandedEvents,
        monthlySchedule: cached.monthlySchedule,
        isMonthlyContainer: isMonthly,
        cacheHit: 'not-modified'
      };
    }
    return null;
  }
}

/**
 * Polite, zero-waste poller for `https://pokemongo.com/en/news`.
 * - Uses ETag / If-Modified-Since on listing + per-article recheck cooldowns + ended-event locks + SHA-256 content/image hashing.
 * - Retains previously scraped still-active/upcoming events even after they scroll off the top 30 listing.
 * - Filters out corporate/merch posts and expands GBL, Save-the-Date, Choose Your Path, and Monthly Content Update infographics.
 */
export async function ingestOfficialPokemonGoNews(options?: {
  force?: boolean;
  forceAi?: boolean;
  maxArticles?: number;
  apiKey?: string;
  articleRecheckMs?: number;
  scheduleRecheckMs?: number;
  filterExpired?: boolean;
  nowMs?: number;
}): Promise<{
  events: EventData[];
  detailsByEventId: Record<string, SpecialEventDetails>;
  monthlySchedules: MonthlyScheduleData[];
  stats: OfficialIngestStats;
}> {
  const maxArticles = options?.maxArticles ?? 30;
  const articleRecheckMs = options?.articleRecheckMs ?? DEFAULT_ARTICLE_RECHECK_MS;
  const scheduleRecheckMs = options?.scheduleRecheckMs ?? DEFAULT_SCHEDULE_RECHECK_MS;
  const cacheState = await loadHttpCacheState();
  const stats: OfficialIngestStats = {
    fetched: 0,
    notModified: 0,
    hashHits: 0,
    cacheSkips: 0,
    geminiCalls: 0,
    deterministicFallbacks: 0
  };

  let listingItems = cacheState.listingItems;
  let cacheDirty = false;
  let mutationsSinceFlush = 0;
  const BATCH_FLUSH_THRESHOLD = 10;

  const headers: Record<string, string> = {
    'User-Agent': OFFICIAL_USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };
  if (!options?.force && cacheState.listingEtag) {
    headers['If-None-Match'] = cacheState.listingEtag;
  }
  if (!options?.force && cacheState.listingLastModified) {
    headers['If-Modified-Since'] = cacheState.listingLastModified;
  }

  try {
    const res = await axios.get<string>(OFFICIAL_NEWS_LISTING_URL, {
      headers,
      timeout: 12000,
      validateStatus: status => (status >= 200 && status < 300) || status === 304
    });

    if (res.status === 304) {
      stats.notModified++;
    } else if (typeof res.data === 'string' && res.data.length > 0) {
      const parsed = parseOfficialNewsListingHtml(res.data);
      if (parsed.length > 0) {
        listingItems = parsed;
        cacheState.listingItems = parsed;
        cacheState.listingEtag = res.headers?.etag as string | undefined;
        cacheState.listingLastModified = res.headers?.['last-modified'] as string | undefined;
        cacheState.listingContentHash = computeContentHash(res.data);
        cacheDirty = true;
      }
    }
  } catch (err: any) {
    console.warn(`[officialNewsIngest] Listing fetch failed: ${err.message}`);
  }

  const rawEvents: EventData[] = [];
  const saveTheDateEvents: EventData[] = [];
  const detailsByEventId: Record<string, SpecialEventDetails> = {};
  const monthlySchedules: MonthlyScheduleData[] = [];
  const processedUrls = new Set<string>();

  try {
    for (const item of listingItems.slice(0, maxArticles)) {
      if (isNonEventNewsArticle(item.slug, item.title)) {
        continue;
      }

      const normalizedItemUrl = normalizeOfficialUrl(item.url);
      processedUrls.add(normalizedItemUrl);

      const isSchedule =
        isExpandableScheduleSlug(item.slug) || isExpandableScheduleSlug(normalizedItemUrl);
      const result = await ingestSingleOfficialArticle(normalizedItemUrl, item.slug, {
        force: options?.force,
        forceAi: options?.forceAi,
        skipIfCachedWithinMs: isSchedule ? scheduleRecheckMs : articleRecheckMs,
        apiKey: options?.apiKey,
        title: item.title,
        image: item.image,
        sharedCacheState: cacheState,
        deferSave: true,
        onCacheMutated: () => {
          cacheDirty = true;
          mutationsSinceFlush++;
        }
      });

      if (mutationsSinceFlush >= BATCH_FLUSH_THRESHOLD) {
        await saveHttpCacheState(cacheState);
        cacheDirty = false;
        mutationsSinceFlush = 0;
      }

      if (result) {
        if (result.monthlySchedule) {
          monthlySchedules.push(result.monthlySchedule);
        }
        if (result.expandedEvents && result.expandedEvents.length > 0) {
          for (const expEv of result.expandedEvents) {
            if (expEv.extraData?.isSaveTheDate) {
              saveTheDateEvents.push(expEv);
            } else {
              rawEvents.push(expEv);
            }
          }
        } else if (!result.isMonthlyContainer) {
          rawEvents.push(result.event);
        }
        if (!result.isMonthlyContainer) {
          detailsByEventId[result.event.eventID] = result.details;
        }
        stats.fetched++;
        if (result.cacheHit === 'cache-skip') stats.cacheSkips++;
        else if (result.cacheHit === 'not-modified') stats.notModified++;
        else if (result.cacheHit === 'hash-hit') stats.hashHits++;
        else if (result.cacheHit === 'gemini') stats.geminiCalls++;
        else stats.deterministicFallbacks++;
      }
    }
  } finally {
    // Coalesce all official_news_http_cache updates into a single batched GCS write
    if (cacheDirty) {
      await saveHttpCacheState(cacheState);
      cacheDirty = false;
    }
  }

  // Retain previously scraped still-active/upcoming events that have scrolled off the top 30 of /en/news
  const latestCache = cacheState;
  const nowMs = options?.nowMs ?? Date.now();
  for (const [cachedUrl, entry] of Object.entries(latestCache.articlesByUrl || {})) {
    if (processedUrls.has(cachedUrl)) continue;
    const slug = slugifyEventId(cachedUrl);
    if (isNonEventNewsArticle(slug, entry.event?.name || '')) continue;
    if (isCachedEntryEnded(entry, nowMs)) continue;

    const isMonthly = isMonthlyContentUpdateSlug(slug) || isMonthlyContentUpdateSlug(cachedUrl);
    if (entry.monthlySchedule) {
      monthlySchedules.push(entry.monthlySchedule);
    }
    if (entry.expandedEvents && entry.expandedEvents.length > 0) {
      for (const expEv of entry.expandedEvents) {
        if (expEv.extraData?.isSaveTheDate) {
          saveTheDateEvents.push(expEv);
        } else {
          rawEvents.push(expEv);
        }
      }
    } else if (!isMonthly && entry.event) {
      const normalized = normalizeEventTypeAndHeading(entry.event);
      rawEvents.push(normalized);
      if (entry.details) {
        detailsByEventId[normalized.eventID] = entry.details;
      }
    }
  }

  // Deduplicate Save-the-Date placeholders against dedicated full articles
  const dedupedSaveTheDate = deduplicateSaveTheDateAgainstFullEvents(saveTheDateEvents, rawEvents);
  let events = [...rawEvents, ...dedupedSaveTheDate];

  if (options?.filterExpired) {
    events = filterActiveAndUpcomingEvents(events, { nowMs });
  }

  return { events, detailsByEventId, monthlySchedules, stats };
}

// ============================================================================
// Official Pokémon GO Seasons Page Poller (`https://pokemongo.com/en/seasons`)
// ============================================================================

/**
 * Pure parser for the official Pokémon GO Seasons landing page (`https://pokemongo.com/en/seasons`).
 * Extracts:
 * - Active 3-month `season` event (e.g., Daydream Destinations)
 * - `pokemon-go-tour` In-Person + Global events
 * - Seasonal Community Days & GO Pass overview (tagged `isSeasonOverview` for smart deduplication)
 */
export function parseOfficialSeasonPageHtml(
  html: string,
  sourceUrl: string = OFFICIAL_SEASONS_URL
): EventData[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const ogTitle =
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('title').text().trim() ||
    '';
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim();
  const safeImage =
    ogImage && !ogImage.toLowerCase().includes('leekduck')
      ? ogImage
      : resolveCleanPokemonSprite('Pikachu');

  $('script, style, nav, footer, header, svg').remove();
  // Ensure block/element boundaries keep whitespace so headings & dates don't concatenate (e.g. "DestinationsDecember")
  $('h1, h2, h3, h4, h5, h6, p, div, li, br, section, article, span, time').each((_, el) => {
    $(el).append(' ');
  });
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  if (!bodyText) return [];

  const events: EventData[] = [];

  // 1. Active 3-Month Season Event
  const seasonNameMatch =
    ogTitle.match(/Welcome to Pok[eé]mon GO:\s*(.+)$/i) ||
    bodyText.match(/Welcome to Pok[eé]mon GO:\s*([A-Z][A-Za-z0-9 '&:-]{2,50}?)(?=\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\b)/i);
  const seasonName = (seasonNameMatch ? seasonNameMatch[1] : ogTitle || 'Pokémon GO Season').trim();
  const seasonDates = extractEventDatesFromText(bodyText);

  const seasonStartYear = seasonDates.start
    ? parseInt(seasonDates.start.slice(0, 4), 10)
    : new Date().getUTCFullYear();
  const seasonEndYear = seasonDates.end
    ? parseInt(seasonDates.end.slice(0, 4), 10)
    : seasonStartYear;

  const seasonSlug = `season-${slugifyEventId(seasonName)}-${seasonStartYear}`;
  const seasonTitleEn = `Season: ${seasonName}`;
  const seasonBonusesEn: string[] = [];
  if (/mega-evolved|mega raid/i.test(bodyText)) {
    seasonBonusesEn.push('Seasonal Mega Raid Days & debuts');
  }
  if (/max battles|gigantamax|dynamax/i.test(bodyText)) {
    seasonBonusesEn.push('Seasonal Dynamax & Gigantamax Max Battles');
  }
  if (/go pass/i.test(bodyText)) {
    seasonBonusesEn.push('Seasonal GO Pass & GO Pass Deluxe progression tracks');
  }
  if (/community day/i.test(bodyText)) {
    seasonBonusesEn.push('Monthly Community Day & Community Day Classic events');
  }

  const seasonCopy = buildOriginalLocalizedEventCopy({
    name: seasonTitleEn,
    eventType: 'season',
    heading: 'Season',
    start: seasonDates.start,
    end: seasonDates.end,
    bonusesEn: seasonBonusesEn,
    spawns: [],
    featuredMoves: []
  });

  events.push({
    eventID: seasonSlug,
    name: seasonTitleEn,
    eventType: 'season',
    heading: 'Season',
    link: sourceUrl,
    image: safeImage,
    start: seasonDates.start,
    end: seasonDates.end,
    localizedName: {
      cs: `Sezóna: ${seasonName}`,
      en: seasonTitleEn,
      ja: `シーズン：${seasonName}`,
      ru: `Сезон: ${seasonName}`
    },
    editorialSummary: seasonCopy.editorialSummary,
    localizedBonuses: seasonCopy.localizedBonuses,
    source: 'pokemongo.com'
  });

  // 2. Pokémon GO Tour Events (In-Person + Global)
  const goTourTitleMatch = bodyText.match(/Pok[eé]mon GO Tour:\s*([A-Z][A-Za-z0-9 -]{2,30}?)(?=\s+(?:Say|Get|Experience|Trainers|is|returns|returning|–|-))/i);
  const goTourRegion = goTourTitleMatch ? goTourTitleMatch[1].trim() : null;

  if (goTourRegion || /Pok[eé]mon GO Tour/i.test(bodyText)) {
    const tourBaseName = goTourRegion ? `Pokémon GO Tour: ${goTourRegion}` : 'Pokémon GO Tour';

    // 2a. In-Person GO Tour dates: e.g. "in Los Angeles and Kaohsiung from February 19 to 21, 2027"
    const inPersonMatch = bodyText.match(
      /in-person events?\s+in\s+([A-Za-z ,&-]{3,60}?)\s+from\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\s*(?:to|–|—|-)\s*(\d{1,2}),?\s+(\d{4})/i
    );
    if (inPersonMatch) {
      const cities = inPersonMatch[1].trim();
      const mIdx = MONTH_INDEX[inPersonMatch[2].toLowerCase()];
      const sDay = parseInt(inPersonMatch[3], 10);
      const eDay = parseInt(inPersonMatch[4], 10);
      const year = parseInt(inPersonMatch[5], 10);
      const startIso = toIsoLocal(year, mIdx, sDay, 9, 0);
      const endIso = toIsoLocal(year, mIdx, eDay, 17, 0);
      const inPersonName = `${tourBaseName} – In-Person (${cities})`;
      const inPersonCopy = buildOriginalLocalizedEventCopy({
        name: inPersonName,
        eventType: 'pokemon-go-tour',
        heading: 'Pokémon GO Tour',
        start: startIso,
        end: endIso,
        bonusesEn: [`In-person live event in ${cities}`, 'Exclusive Special Research & boosted Shiny odds'],
        spawns: [],
        featuredMoves: []
      });

      events.push({
        eventID: `pokemon-go-tour-${slugifyEventId(goTourRegion || 'live')}-in-person-${year}`,
        name: inPersonName,
        eventType: 'pokemon-go-tour',
        heading: 'Pokémon GO Tour',
        link: sourceUrl,
        image: safeImage,
        start: startIso,
        end: endIso,
        localizedName: {
          cs: `${tourBaseName} – Živě (${cities})`,
          en: inPersonName,
          ja: `${tourBaseName}：リアルイベント（${cities}）`,
          ru: `${tourBaseName} — Офлайн (${cities})`
        },
        editorialSummary: inPersonCopy.editorialSummary,
        localizedBonuses: inPersonCopy.localizedBonuses,
        source: 'pokemongo.com'
      });
    }

    // 2b. Global GO Tour dates: e.g. "on February 27 and 28, 2027, Trainers around the world ... Global"
    const globalMatch = bodyText.match(
      /(?:on|from)\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\s*(?:and|to|–|—|-)\s*(\d{1,2}),?\s+(\d{4})[^.]{0,160}?Global/i
    );
    if (globalMatch) {
      const mIdx = MONTH_INDEX[globalMatch[1].toLowerCase()];
      const sDay = parseInt(globalMatch[2], 10);
      const eDay = parseInt(globalMatch[3], 10);
      const year = parseInt(globalMatch[4], 10);
      const startIso = toIsoLocal(year, mIdx, sDay, 10, 0);
      const endIso = toIsoLocal(year, mIdx, eDay, 18, 0);
      const globalName = `${tourBaseName} – Global`;
      const globalCopy = buildOriginalLocalizedEventCopy({
        name: globalName,
        eventType: 'pokemon-go-tour',
        heading: 'Pokémon GO Tour',
        start: startIso,
        end: endIso,
        bonusesEn: [
          'Worldwide Pokémon GO Tour celebration',
          'Regional raids, habitats, Special Research & Shiny debuts'
        ],
        spawns: [],
        featuredMoves: []
      });

      events.push({
        eventID: `pokemon-go-tour-${slugifyEventId(goTourRegion || 'global')}-global-${year}`,
        name: globalName,
        eventType: 'pokemon-go-tour',
        heading: 'Pokémon GO Tour',
        link: sourceUrl,
        image: safeImage,
        start: startIso,
        end: endIso,
        localizedName: {
          cs: `${tourBaseName} – Globální`,
          en: globalName,
          ja: `${tourBaseName}：グローバル`,
          ru: `${tourBaseName} — Глобальный`
        },
        editorialSummary: globalCopy.editorialSummary,
        localizedBonuses: globalCopy.localizedBonuses,
        source: 'pokemongo.com'
      });
    }
  }

  // 3. Seasonal Community Days overview (tagged isSeasonOverview so dedicated/Save-the-Date supersede them)
  const cdSectionMatch = bodyText.match(
    /Community Days[\s\S]{0,600}?(?=GO Pass|Major|Seasonal Bonuses|$)/i
  );
  if (cdSectionMatch) {
    const cdText = cdSectionMatch[0];
    const cdRe =
      /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:\s*[–—-]\s*(\d{1,2}))?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)?\s*(Community Day Classic|Community Day)\b/gi;
    const seenCdDates = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = cdRe.exec(cdText)) !== null) {
      const mIdx = MONTH_INDEX[m[1].toLowerCase()];
      const d1 = parseInt(m[2], 10);
      const d2 = m[3] ? parseInt(m[3], 10) : d1;
      const isClassic = m[4].toLowerCase().includes('classic');
      const startMonthOfSeason = seasonDates.start
        ? parseInt(seasonDates.start.slice(5, 7), 10) - 1
        : 0;
      const resolvedYear =
        mIdx < startMonthOfSeason && seasonEndYear > seasonStartYear
          ? seasonEndYear
          : seasonStartYear;
      const startIso = toIsoLocal(resolvedYear, mIdx, d1, 14, 0);
      const endIso = toIsoLocal(resolvedYear, mIdx, d2, 17, 0);
      const dateKey = startIso.slice(0, 10);
      if (seenCdDates.has(dateKey)) continue;
      seenCdDates.add(dateKey);

      const label = isClassic ? 'Community Day Classic' : 'Community Day';
      const cdName = `${m[1]} ${label} (${resolvedYear})`;
      const cdCopy = buildOriginalLocalizedEventCopy({
        name: cdName,
        eventType: 'community-day',
        heading: label,
        start: startIso,
        end: endIso,
        bonusesEn: ['Seasonal Community Day window (2:00 p.m. – 5:00 p.m. local time)'],
        spawns: [],
        featuredMoves: []
      });

      events.push({
        eventID: `season-cd-${dateKey}`,
        name: cdName,
        eventType: 'community-day',
        heading: label,
        link: sourceUrl,
        image: safeImage,
        start: startIso,
        end: endIso,
        localizedName: cdCopy.localizedName,
        editorialSummary: cdCopy.editorialSummary,
        localizedBonuses: cdCopy.localizedBonuses,
        source: 'pokemongo.com',
        extraData: { isSeasonOverview: true }
      });
    }
  }

  // 4. Seasonal GO Pass overview (tagged isSeasonOverview so dedicated monthly go-pass-* news supersedes it)
  if (/\bGO Pass\b/i.test(bodyText) && seasonDates.start && seasonDates.end) {
    const goPassName = `GO Pass: ${seasonName}`;
    const goPassCopy = buildOriginalLocalizedEventCopy({
      name: goPassName,
      eventType: 'go-pass',
      heading: 'GO Pass',
      start: seasonDates.start,
      end: seasonDates.end,
      bonusesEn: [
        'Complete Pass Tasks to earn GO Points and rank up rewards',
        'Optional GO Pass Deluxe track for upgraded milestones'
      ],
      spawns: [],
      featuredMoves: []
    });

    events.push({
      eventID: `season-go-pass-${slugifyEventId(seasonName)}-${seasonStartYear}`,
      name: goPassName,
      eventType: 'go-pass',
      heading: 'GO Pass',
      link: sourceUrl,
      image: safeImage,
      start: seasonDates.start,
      end: seasonDates.end,
      localizedName: {
        cs: `GO Pass: ${seasonName}`,
        en: goPassName,
        ja: `GOパス：${seasonName}`,
        ru: `GO Pass: ${seasonName}`
      },
      editorialSummary: goPassCopy.editorialSummary,
      localizedBonuses: goPassCopy.localizedBonuses,
      source: 'pokemongo.com',
      extraData: { isSeasonOverview: true }
    });
  }

  return events;
}

/**
 * Polite poller for `https://pokemongo.com/en/seasons` with ETag / If-Modified-Since + SHA-256 caching
 * stored in `official_news_http_cache`.
 */
export async function ingestOfficialSeasonPage(options?: {
  force?: boolean;
  skipIfCachedWithinMs?: number;
}): Promise<{
  events: EventData[];
  cacheHit: 'cache-skip' | 'not-modified' | 'hash-hit' | 'fetched' | 'fallback';
}> {
  const cacheState = await loadHttpCacheState();
  const cached = cacheState.seasonPage;

  if (
    !options?.force &&
    cached &&
    typeof options?.skipIfCachedWithinMs === 'number' &&
    options.skipIfCachedWithinMs > 0
  ) {
    const updatedMs = Date.parse(cached.updatedAt || '');
    if (!Number.isNaN(updatedMs) && Date.now() - updatedMs < options.skipIfCachedWithinMs) {
      return { events: cached.events, cacheHit: 'cache-skip' };
    }
  }

  const headers: Record<string, string> = {
    'User-Agent': OFFICIAL_USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };
  if (!options?.force && cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }
  if (!options?.force && cached?.lastModified) {
    headers['If-Modified-Since'] = cached.lastModified;
  }

  try {
    const response = await axios.get<string>(OFFICIAL_SEASONS_URL, {
      headers,
      timeout: 12000,
      validateStatus: status => (status >= 200 && status < 300) || status === 304
    });

    if (response.status === 304 && cached) {
      return { events: cached.events, cacheHit: 'not-modified' };
    }

    const html = typeof response.data === 'string' ? response.data : '';
    const finalUrl =
      (response.request?.res?.responseUrl as string | undefined) || OFFICIAL_SEASONS_URL;
    const safeUrl = isOfficialPokemonGoUrl(finalUrl) ? finalUrl : OFFICIAL_SEASONS_URL;
    const contentHash = computeContentHash(cleanHtmlForAiIngest(html));

    if (!options?.force && cached && cached.contentHash === contentHash) {
      cached.etag = (response.headers?.etag as string) || cached.etag;
      cached.lastModified = (response.headers?.['last-modified'] as string) || cached.lastModified;
      cached.updatedAt = new Date().toISOString();
      await saveHttpCacheState(cacheState);
      return { events: cached.events, cacheHit: 'hash-hit' };
    }

    const events = parseOfficialSeasonPageHtml(html, safeUrl);
    cacheState.seasonPage = {
      url: safeUrl,
      etag: response.headers?.etag as string | undefined,
      lastModified: response.headers?.['last-modified'] as string | undefined,
      contentHash,
      updatedAt: new Date().toISOString(),
      events
    };
    await saveHttpCacheState(cacheState);

    return { events, cacheHit: 'fetched' };
  } catch (err: any) {
    console.warn(`[officialNewsIngest] Seasons page fetch failed: ${err.message}`);
    if (cached && cached.events.length > 0) {
      return { events: cached.events, cacheHit: 'fallback' };
    }
    return { events: [], cacheHit: 'fallback' };
  }
}
