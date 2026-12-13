/**
 * Unified, SSR-safe Google Analytics 4 (gtag.js) event tracking helper.
 *
 * All event names and parameter keys use GA4-compliant snake_case so they can
 * be registered directly as Custom Dimensions and used in GA4 Audiences &
 * Audience Triggers.
 */

export type AnalyticsParamValue = string | number | boolean | undefined;
export type AnalyticsParams = Record<string, AnalyticsParamValue>;

export const GA_MEASUREMENT_ID = 'G-MKGYZSS7GK';
export const GA_EXCLUDE_STORAGE_KEY = 'pogo_ga_exclude';
const ADMIN_TOKEN_STORAGE_KEY = 'pogo_admin_token';
const ADMIN_PATH_RE = /(^|\/)admin(\/|$)/i;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

/**
 * Returns true when analytics should be suppressed (admin panel, localhost dev,
 * or browser permanently marked as excluded by the site owner).
 */
export function isAnalyticsExcluded(): boolean {
  if (typeof window === 'undefined') return true;
  if (window[`ga-disable-${GA_MEASUREMENT_ID}`] === true) return true;

  const host = (window.location?.hostname || '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
    return true;
  }

  const pathname = (window.location?.pathname || '').toLowerCase();
  if (ADMIN_PATH_RE.test(pathname)) {
    return true;
  }

  try {
    if (
      window.localStorage?.getItem(GA_EXCLUDE_STORAGE_KEY) === '1' ||
      Boolean(window.localStorage?.getItem(ADMIN_TOKEN_STORAGE_KEY))
    ) {
      return true;
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }

  return false;
}

/**
 * Marks the current browser as excluded from GA4 tracking (persisted in localStorage)
 * and immediately sets Google's official ga-disable kill switch.
 */
export function markBrowserAsAdminExcluded(): void {
  if (typeof window === 'undefined') return;
  window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
  try {
    window.localStorage?.setItem(GA_EXCLUDE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Low-level safe GA4 event dispatcher.
 * Strips undefined parameters and never throws when gtag is unavailable or blocked.
 */
export function trackEvent(eventName: string, params: AnalyticsParams = {}): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  if (isAnalyticsExcluded()) {
    return;
  }

  const sanitized: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sanitized[key] = value;
    }
  }

  try {
    window.gtag('event', eventName, sanitized);
  } catch {
    // Ignore errors caused by ad blockers or third-party script restrictions
  }
}

/**
 * Backwards-compatible wrapper used by legacy App.tsx navigation/filter calls.
 */
export function trackGAEvent(action: string, category: string, label?: string): void {
  trackEvent(action, {
    event_category: category,
    event_label: label,
  });
}

// ---------------------------------------------------------------------------
// High-signal product events for GA4 Audiences & Conversion Tracking
// ---------------------------------------------------------------------------

export type FilterCopySource =
  | 'filter_generator'
  | 'event_modal'
  | 'raid_card'
  | 'event_drawer';

export type FilterCopyType =
  | 'raid_counters'
  | 'mega'
  | 'full'
  | 'moves'
  | 'event_spawns';

export function trackCopyFilterString(params: {
  source: FilterCopySource;
  filterType: FilterCopyType;
  target?: string;
  filterLength: number;
}): void {
  trackEvent('copy_filter_string', {
    source: params.source,
    filter_type: params.filterType,
    target: params.target?.trim().slice(0, 60) || undefined,
    filter_length: params.filterLength,
  });
}

export function trackPokedleComplete(params: {
  mode: 'classic' | 'lore' | 'silhouette';
  playType: 'daily' | 'endless';
  won: boolean;
  attempts: number;
}): void {
  trackEvent('pokedle_game_complete', {
    pokedle_mode: params.mode,
    play_type: params.playType,
    result: params.won ? 'win' : 'give_up',
    attempts: params.attempts,
  });
}

export function trackCopyCode(params: {
  codeType: 'friend' | 'referral';
  source: 'friend_finder' | 'referral_widget';
  context?: string;
}): void {
  trackEvent('copy_code', {
    code_type: params.codeType,
    source: params.source,
    context: params.context?.trim().slice(0, 60) || undefined,
  });
}

export function trackFriendCodePublish(params: {
  purpose?: string;
  vivillonPattern?: string;
  team?: string;
}): void {
  trackEvent('friend_code_publish', {
    purpose: params.purpose,
    vivillon_pattern: params.vivillonPattern,
    team: params.team,
  });
}

export function inferPosterType(fileName: string): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.includes('community')) return 'community_day';
  if (lower.includes('spotlight')) return 'spotlight';
  if (lower.includes('raid')) return 'raid';
  if (lower.includes('rocket')) return 'rocket';
  if (lower.includes('max') || lower.includes('dynamax') || lower.includes('gigantamax')) return 'max_battle';
  if (lower.includes('season')) return 'season_summary';
  if (lower.includes('month') || lower.includes('summary')) return 'month_summary';
  return 'event';
}

export function trackExportPoster(params: {
  fileName: string;
  posterType?: string;
  lang?: string;
}): void {
  const cleanFileName = params.fileName.replace(/^.*[\\/]/, '').slice(0, 80);
  trackEvent('export_poster', {
    poster_type: params.posterType || inferPosterType(cleanFileName),
    file_name: cleanFileName,
    content_lang: params.lang,
  });
}

export function trackCrowdsourceSubmit(params: {
  category: 'raids' | 'rocket' | 'eggs' | 'research' | string;
}): void {
  trackEvent('crowdsource_submit', {
    report_category: params.category,
  });
}

export function trackAppDownloadClick(params: {
  target: 'android_apk' | 'pwa_install' | 'github_repo';
  outcome?: 'accepted' | 'dismissed' | 'manual_hint';
}): void {
  trackEvent('app_download_click', {
    download_target: params.target,
    install_outcome: params.outcome,
  });
}

export function trackOpenEventDetail(params: {
  eventId: string;
  eventType?: string;
}): void {
  trackEvent('open_event_detail', {
    event_id: params.eventId.slice(0, 80),
    event_type: (params.eventType || 'event').toLowerCase(),
  });
}

export function trackAddToCalendar(params: {
  eventId: string;
  eventType?: string;
}): void {
  trackEvent('add_to_calendar', {
    event_id: params.eventId.slice(0, 80),
    event_type: (params.eventType || 'event').toLowerCase(),
  });
}
