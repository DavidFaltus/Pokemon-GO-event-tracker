import crypto from 'crypto';
import { dataStore, withResourceLock } from '../dataStore';
import {
  ALL_WAVE1_CHANNELS,
  CHANNEL_META,
  SocialAutomationConfig,
  SocialAutomationStoreData,
  SocialAutopostMode,
  SocialChannelKey,
  SocialLanguage,
  SocialPostJob,
  SocialSceneSprite,
  SocialSceneStat,
  SocialSummaryKind,
  SocialSummaryMeta,
  SocialVideoSceneSpec,
  SocialWave,
} from '../types/social';
import {
  evaluateEventSocialQuality,
  extractFeaturedSprites,
  generateSocialCopyBundle,
  SocialEventDetailsInput,
  SocialEventInput,
} from './socialCopyService';
import {
  getChannelCredentialsStatusAsync,
  publishSocialJob,
} from './socialPublisherService';

const SOCIAL_STORE_KEY = 'social_automation_store';
const SOCIAL_LOCK_KEY = 'social_automation_store';
const MAX_STORED_JOBS = 400;

function resolveInitialMode(): SocialAutopostMode {
  const raw = (process.env.SOCIAL_AUTOPOST_MODE || '').trim().toLowerCase();
  if (raw === 'live' || raw === 'paused' || raw === 'dry_run') return raw;
  return 'dry_run';
}

export function createDefaultSocialConfig(): SocialAutomationConfig {
  return {
    mode: resolveInitialMode(),
    enabledChannels: {
      instagram_en: true,
      tiktok_en: true,
      x_en: true,
      x_ja: true,
    },
    maxDailyPerChannel: {
      instagram_en: 2,
      tiktok_en: 2,
      x_en: 6,
      x_ja: 6,
    },
    minSpacingMinutes: {
      instagram_en: 180,
      tiktok_en: 240,
      x_en: 45,
      x_ja: 45,
    },
    quietHours: {
      en: {
        startUtcHour: 3,
        endUtcHour: 12,
        resumeUtcHour: 13,
        resumeUtcMinute: 0,
      },
      ja: {
        startUtcHour: 14, // 23:00 JST
        endUtcHour: 22, // 07:00 JST
        resumeUtcHour: 22, // 07:30 JST
        resumeUtcMinute: 30,
      },
    },
    tiktokPublishMode: 'inbox',
    xOmitUrlInTweet: true,
    autoTriggerGitHubRender: true,
    enableWeeklySummary: true,
    enableMonthlySummary: true,
    updatedAt: new Date().toISOString(),
  };
}

function createEmptyStore(): SocialAutomationStoreData {
  return {
    config: createDefaultSocialConfig(),
    jobs: [],
    lastPlannedAt: null,
    lastProcessedAt: null,
    lastRenderDispatchAt: null,
  };
}

async function readStore(options?: { forceCloud?: boolean }): Promise<SocialAutomationStoreData> {
  const raw = await dataStore.get<SocialAutomationStoreData>(SOCIAL_STORE_KEY, {
    defaultValue: null,
    forceCloud: options?.forceCloud ?? false,
  });
  if (!raw || typeof raw !== 'object') {
    return createEmptyStore();
  }
  const def = createDefaultSocialConfig();
  return {
    config: {
      ...def,
      ...(raw.config || {}),
      enableWeeklySummary:
        typeof raw.config?.enableWeeklySummary === 'boolean'
          ? raw.config.enableWeeklySummary
          : def.enableWeeklySummary,
      enableMonthlySummary:
        typeof raw.config?.enableMonthlySummary === 'boolean'
          ? raw.config.enableMonthlySummary
          : def.enableMonthlySummary,
      enabledChannels: { ...def.enabledChannels, ...(raw.config?.enabledChannels || {}) },
      maxDailyPerChannel: { ...def.maxDailyPerChannel, ...(raw.config?.maxDailyPerChannel || {}) },
      minSpacingMinutes: { ...def.minSpacingMinutes, ...(raw.config?.minSpacingMinutes || {}) },
      quietHours: {
        en: { ...def.quietHours.en, ...(raw.config?.quietHours?.en || {}) },
        ja: { ...def.quietHours.ja, ...(raw.config?.quietHours?.ja || {}) },
      },
    },
    jobs: Array.isArray(raw.jobs) ? raw.jobs : [],
    lastPlannedAt: raw.lastPlannedAt || null,
    lastProcessedAt: raw.lastProcessedAt || null,
    lastRenderDispatchAt: raw.lastRenderDispatchAt || null,
  };
}

async function writeStore(store: SocialAutomationStoreData): Promise<void> {
  // Prune oldest completed/skipped jobs if queue exceeds cap
  if (store.jobs.length > MAX_STORED_JOBS) {
    const active = store.jobs.filter((j) =>
      ['queued', 'rendering', 'ready', 'publishing', 'failed'].includes(j.status)
    );
    const archived = store.jobs
      .filter((j) => j.status === 'published' || j.status === 'skipped')
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, Math.max(50, MAX_STORED_JOBS - active.length));
    store.jobs = [...active, ...archived];
  }
  await dataStore.set(SOCIAL_STORE_KEY, store);
}

/**
 * Adjusts a candidate UTC timestamp so it never falls inside a language's Quiet Hours.
 */
export function adjustForQuietHours(
  candidateMs: number,
  lang: SocialLanguage,
  config: SocialAutomationConfig
): number {
  const qh = config.quietHours[lang];
  const d = new Date(candidateMs);
  const hour = d.getUTCHours();

  const inQuiet =
    qh.startUtcHour < qh.endUtcHour
      ? hour >= qh.startUtcHour && hour < qh.endUtcHour
      : hour >= qh.startUtcHour || hour < qh.endUtcHour;

  if (!inQuiet) return candidateMs;

  const adjusted = new Date(candidateMs);
  if (qh.startUtcHour > qh.endUtcHour && hour >= qh.startUtcHour) {
    adjusted.setUTCDate(adjusted.getUTCDate() + 1);
  }
  adjusted.setUTCHours(qh.resumeUtcHour, qh.resumeUtcMinute, 0, 0);
  if (adjusted.getTime() < candidateMs) {
    adjusted.setUTCDate(adjusted.getUTCDate() + 1);
  }
  return adjusted.getTime();
}

/**
 * Picks optimal publish timestamp for a channel + wave, respecting quiet hours,
 * prime-time slots, and channel spacing.
 */
export function computeScheduledTimeMs(
  channel: SocialChannelKey,
  wave: SocialWave,
  eventStartMs: number | null,
  nowMs: number,
  config: SocialAutomationConfig,
  existingChannelJobs: SocialPostJob[]
): number {
  const { lang } = CHANNEL_META[channel];
  let targetMs: number;

  if (wave === 'weekly_summary' || wave === 'monthly_summary') {
    const baseMs = eventStartMs ?? nowMs;
    const d = new Date(baseMs);
    if (lang === 'ja') {
      d.setUTCHours(3, 0, 0, 0); // 12:00 JST
    } else {
      d.setUTCHours(16, 30, 0, 0); // 17:30 CET / 11:30 EST
    }
    const minReadyMs = nowMs + 20 * 60 * 1000;
    targetMs = d.getTime() >= minReadyMs ? d.getTime() : minReadyMs;
  } else if (wave === 'breaking') {
    if (channel === 'x_en' || channel === 'x_ja') {
      // Fast breaking alert: 15 minutes from detection (time for render worker)
      targetMs = nowMs + 15 * 60 * 1000;
    } else {
      // Instagram & TikTok EN: next prime-time window (15:00 or 19:00 UTC)
      const d = new Date(nowMs + 20 * 60 * 1000);
      const h = d.getUTCHours();
      if (h < 15) {
        d.setUTCHours(15, 0, 0, 0);
      } else if (h < 19) {
        d.setUTCHours(19, 0, 0, 0);
      } else {
        d.setUTCDate(d.getUTCDate() + 1);
        d.setUTCHours(15, 0, 0, 0);
      }
      targetMs = d.getTime();
    }
  } else {
    // Wave 2 (pre_event): aim for 24h before event start (min 20 min from now)
    const ideal = eventStartMs ? eventStartMs - 24 * 60 * 60 * 1000 : nowMs + 60 * 60 * 1000;
    const clamped = Math.max(nowMs + 20 * 60 * 1000, ideal);
    const d = new Date(clamped);
    // Align pre-event posts cleanly to target audience prime-time if > 4h away from event
    if (!eventStartMs || eventStartMs - clamped > 6 * 60 * 60 * 1000) {
      if (lang === 'ja') {
        d.setUTCHours(11, 0, 0, 0); // 20:00 JST
      } else {
        d.setUTCHours(16, 30, 0, 0); // US East noon + EU evening
      }
      if (d.getTime() < nowMs + 20 * 60 * 1000) {
        d.setUTCDate(d.getUTCDate() + 1);
      }
      if (eventStartMs && d.getTime() > eventStartMs - 2 * 60 * 60 * 1000) {
        targetMs = Math.max(nowMs + 20 * 60 * 1000, eventStartMs - 3 * 60 * 60 * 1000);
      } else {
        targetMs = d.getTime();
      }
    } else {
      targetMs = clamped;
    }
  }

  targetMs = adjustForQuietHours(targetMs, lang, config);

  // Enforce minimum spacing against already scheduled/published jobs on the same channel
  const spacingMs = Math.max(5, config.minSpacingMinutes[channel] || 60) * 60 * 1000;
  const activeTimes = existingChannelJobs
    .filter((j) => j.status !== 'skipped' && j.status !== 'failed')
    .map((j) => Date.parse(j.scheduledFor))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);

  for (const t of activeTimes) {
    if (Math.abs(targetMs - t) < spacingMs) {
      targetMs = adjustForQuietHours(t + spacingMs, lang, config);
    }
  }

  return targetMs;
}

function getUtcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function countChannelJobsOnDay(jobs: SocialPostJob[], channel: SocialChannelKey, dayKey: string): number {
  return jobs.filter(
    (j) =>
      j.channel === channel &&
      j.status !== 'skipped' &&
      j.status !== 'failed' &&
      j.scheduledFor.slice(0, 10) === dayKey
  ).length;
}

export async function getSocialAutomationStatus() {
  const store = await readStore();
  const credentials = await getChannelCredentialsStatusAsync();
  const counts = {
    total: store.jobs.length,
    queued: 0,
    rendering: 0,
    ready: 0,
    publishing: 0,
    published: 0,
    failed: 0,
    skipped: 0,
  };
  for (const job of store.jobs) {
    counts[job.status] = (counts[job.status] || 0) + 1;
  }
  const sortedJobs = [...store.jobs].sort(
    (a, b) => Date.parse(b.scheduledFor) - Date.parse(a.scheduledFor)
  );
  return {
    config: store.config,
    credentials,
    counts,
    lastPlannedAt: store.lastPlannedAt,
    lastProcessedAt: store.lastProcessedAt,
    lastRenderDispatchAt: store.lastRenderDispatchAt,
    githubDispatchConfigured: Boolean(
      (process.env.GITHUB_DISPATCH_TOKEN || '').trim() &&
        (process.env.GITHUB_REPOSITORY || '').trim()
    ),
    workerSecretConfigured: Boolean((process.env.SOCIAL_WORKER_SECRET || '').trim()),
    jobs: sortedJobs.slice(0, 120),
  };
}

export async function updateSocialAutomationConfig(
  patch: Partial<SocialAutomationConfig>
): Promise<SocialAutomationConfig> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    if (patch.mode && ['dry_run', 'live', 'paused'].includes(patch.mode)) {
      store.config.mode = patch.mode;
    }
    if (patch.enabledChannels && typeof patch.enabledChannels === 'object') {
      for (const ch of ALL_WAVE1_CHANNELS) {
        if (typeof patch.enabledChannels[ch] === 'boolean') {
          store.config.enabledChannels[ch] = patch.enabledChannels[ch];
        }
      }
    }
    if (patch.maxDailyPerChannel && typeof patch.maxDailyPerChannel === 'object') {
      for (const ch of ALL_WAVE1_CHANNELS) {
        const v = Number(patch.maxDailyPerChannel[ch]);
        if (Number.isFinite(v) && v >= 1 && v <= 20) {
          store.config.maxDailyPerChannel[ch] = Math.round(v);
        }
      }
    }
    if (patch.tiktokPublishMode && ['inbox', 'direct'].includes(patch.tiktokPublishMode)) {
      store.config.tiktokPublishMode = patch.tiktokPublishMode;
    }
    if (typeof patch.xOmitUrlInTweet === 'boolean') {
      store.config.xOmitUrlInTweet = patch.xOmitUrlInTweet;
    }
    if (typeof patch.autoTriggerGitHubRender === 'boolean') {
      store.config.autoTriggerGitHubRender = patch.autoTriggerGitHubRender;
    }
    if (typeof patch.enableWeeklySummary === 'boolean') {
      store.config.enableWeeklySummary = patch.enableWeeklySummary;
    }
    if (typeof patch.enableMonthlySummary === 'boolean') {
      store.config.enableMonthlySummary = patch.enableMonthlySummary;
    }
    store.config.updatedAt = new Date().toISOString();
    await writeStore(store);
    return store.config;
  });
}

export async function triggerGitHubRenderWorkflow(jobIds: string[]): Promise<boolean> {
  const token = (process.env.GITHUB_DISPATCH_TOKEN || '').trim();
  const repo = (process.env.GITHUB_REPOSITORY || '').trim();
  if (!token || !repo || jobIds.length === 0) return false;

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        event_type: 'social-render',
        client_payload: { jobIds: jobIds.slice(0, 20) },
      }),
    });
    if (!res.ok) {
      console.warn(`[SocialQueue] GitHub dispatch failed (${res.status})`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[SocialQueue] GitHub dispatch error:', (err as Error).message);
    return false;
  }
}

async function sendSocialNotification(message: string): Promise<void> {
  const webhookUrl = (process.env.SOCIAL_NOTIFY_WEBHOOK_URL || '').trim();
  if (!webhookUrl || !/^https:\/\//i.test(webhookUrl)) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: message, text: message }),
    });
  } catch (err) {
    console.warn('[SocialQueue] Notification webhook failed:', (err as Error).message);
  }
}

export interface PlanSocialResult {
  enqueued: SocialPostJob[];
  skipped: { eventID: string; reason: string }[];
  dispatchedRender: boolean;
}

export interface PlanPeriodicSummaryResult extends PlanSocialResult {
  periodKey?: string;
  referenceDate?: string;
}

export interface ResolvedSummaryPeriod {
  kind: SocialSummaryKind;
  wave: 'weekly_summary' | 'monthly_summary';
  periodKey: string;
  referenceDate: string;
  dedupePeriodPart: string;
  startMs: number;
  endMs: number;
  eventID: string;
}

export function getUtcMondayIso(dateMs: number): string {
  const d = new Date(dateMs);
  const utcDay = d.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMon = utcDay === 0 ? -6 : 1 - utcDay;
  d.setUTCDate(d.getUTCDate() + diffToMon);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

export function getIsoWeekKey(dateMs: number): string {
  const d = new Date(dateMs);
  d.setUTCHours(0, 0, 0, 0);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

export function parseSummaryReferenceDate(referenceDate: string): number | null {
  const trimmed = String(referenceDate || '').trim();
  const ymMatch = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (ymMatch) {
    const year = parseInt(ymMatch[1], 10);
    const month = parseInt(ymMatch[2], 10);
    if (month < 1 || month > 12) return null;
    return Date.UTC(year, month - 1, 1, 0, 0, 0, 0);
  }
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const ms = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    const check = new Date(ms);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return ms;
  }
  return null;
}

export function resolveSummaryPeriod(
  kind: SocialSummaryKind,
  nowMs: number,
  referenceDate?: string
): ResolvedSummaryPeriod | null {
  let baseMs = nowMs;
  if (referenceDate !== undefined && String(referenceDate).trim() !== '') {
    const parsed = parseSummaryReferenceDate(referenceDate);
    if (parsed === null) return null;
    baseMs = parsed;
  }

  if (kind === 'weekly') {
    const mondayIso = getUtcMondayIso(baseMs);
    const startMs = Date.parse(`${mondayIso}T00:00:00.000Z`);
    const endMs = startMs + 7 * 24 * 60 * 60 * 1000 - 1;
    const periodKey = getIsoWeekKey(startMs);
    return {
      kind: 'weekly',
      wave: 'weekly_summary',
      periodKey,
      referenceDate: mondayIso,
      dedupePeriodPart: mondayIso,
      startMs,
      endMs,
      eventID: `weekly-summary-${periodKey}`,
    };
  }

  const d = new Date(baseMs);
  const year = d.getUTCFullYear();
  const monthIdx = d.getUTCMonth();
  const periodKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const refDate = `${periodKey}-01`;
  const startMs = Date.UTC(year, monthIdx, 1, 0, 0, 0, 0);
  const endMs = Date.UTC(year, monthIdx + 1, 0, 23, 59, 59, 999);
  return {
    kind: 'monthly',
    wave: 'monthly_summary',
    periodKey,
    referenceDate: refDate,
    dedupePeriodPart: periodKey,
    startMs,
    endMs,
    eventID: `monthly-summary-${periodKey}`,
  };
}

function getSummaryEventPriority(event: SocialEventInput): number {
  const type = (event.eventType || '').toLowerCase();
  const name = (event.name || '').toLowerCase();
  if (type === 'go-battle-league' || type === 'gbl') return 1;
  if (
    type.includes('go-fest') ||
    type.includes('tour') ||
    type.includes('wild-area') ||
    name.includes('go fest') ||
    name.includes('go tour')
  ) {
    return 100;
  }
  if (type.includes('community-day') || name.includes('community day')) return 90;
  if (type === 'event' || type.includes('festival') || type.includes('holiday')) return 80;
  if (type.includes('raid-day') || type.includes('hatch-day') || type.includes('research-day')) {
    return 75;
  }
  if (type.includes('raid') && !type.includes('raid-hour')) return 65;
  if (type.includes('max-')) return 55;
  if (type.includes('raid-hour')) return 45;
  if (type.includes('spotlight')) return 40;
  return 50;
}

function parseSummaryEventTimestampMs(iso: string | null | undefined): number {
  if (!iso || typeof iso !== 'string') return NaN;
  const trimmed = iso.trim();
  // Floating local-time ISO (no Z or offset): interpret wall-clock date/time in UTC so Mon–Sun matching is TZ-independent
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      return Date.UTC(
        parseInt(m[1], 10),
        parseInt(m[2], 10) - 1,
        parseInt(m[3], 10),
        m[4] ? parseInt(m[4], 10) : 0,
        m[5] ? parseInt(m[5], 10) : 0,
        m[6] ? parseInt(m[6], 10) : 0
      );
    }
  }
  return Date.parse(trimmed);
}

function isExcludedGblEvent(event: SocialEventInput): boolean {
  const type = (event.eventType || '').toLowerCase();
  const nameLower = (event.name || '').toLowerCase();
  return (
    type === 'go-battle-league' ||
    type === 'gbl' ||
    nameLower.includes('ultra league') ||
    nameLower.includes('master league') ||
    nameLower.includes('great league') ||
    nameLower.includes('gbl') ||
    nameLower.includes('fantasy cup')
  );
}

function normalizeWeeklyDedupeKey(rawName: string): string {
  return String(rawName || '')
    .replace(/\b(?:during\s+max\s+monday|max\s+monday|raid\s+hour|raid\s+battles?|in\s+5-star\s+raids?|5-star\s+raids?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function buildPeriodicSummaryContext(
  period: ResolvedSummaryPeriod,
  events: SocialEventInput[],
  detailsMap: Record<string, SocialEventDetailsInput>
): {
  syntheticEvent: SocialEventInput;
  summaryMeta: SocialSummaryMeta;
  overlappingCount: number;
} {
  const overlapping = events.filter((e) => {
    const s = parseSummaryEventTimestampMs(e.start);
    if (Number.isNaN(s)) return false;
    const rawEnd = parseSummaryEventTimestampMs(e.end);
    const en = Number.isNaN(rawEnd) ? s : rawEnd;
    return s <= period.endMs && en >= period.startMs;
  });

  const nonGblOverlapping = overlapping.filter((e) => !isExcludedGblEvent(e));

  let chosen: SocialEventInput[];

  if (period.kind === 'weekly') {
    const startDayIso = new Date(period.startMs).toISOString().slice(0, 10);
    const endDayIso = new Date(period.endMs).toISOString().slice(0, 10);

    // Mirror MonthSummaryInfographic Weekly Summary: prefer non-GBL events STARTING in Mon–Sun
    // (or with a daySummary in that week), sorted chronologically Mon -> Sun with same-day name dedup
    const startingInWeek = nonGblOverlapping.filter((e) => {
      const daySummaries = e.extraData?.summaryPreview?.daySummaries;
      if (Array.isArray(daySummaries) && daySummaries.length >= 2) {
        return daySummaries.some(
          (ds: any) => typeof ds?.date === 'string' && ds.date >= startDayIso && ds.date <= endDayIso
        );
      }
      const s = parseSummaryEventTimestampMs(e.start);
      return !Number.isNaN(s) && s >= period.startMs && s <= period.endMs;
    });

    const pool =
      startingInWeek.length > 0
        ? startingInWeek
        : nonGblOverlapping.length > 0
          ? nonGblOverlapping
          : overlapping;

    const sortedChrono = [...pool].sort((a, b) => {
      const sa = parseSummaryEventTimestampMs(a.start) || 0;
      const sb = parseSummaryEventTimestampMs(b.start) || 0;
      const dayA = new Date(sa).toISOString().slice(0, 10);
      const dayB = new Date(sb).toISOString().slice(0, 10);
      if (dayA !== dayB) return dayA.localeCompare(dayB);
      const prioDiff = getSummaryEventPriority(b) - getSummaryEventPriority(a);
      if (prioDiff !== 0) return prioDiff;
      return sa - sb;
    });

    const seenDayKeys = new Set<string>();
    chosen = [];
    for (const ev of sortedChrono) {
      const s = parseSummaryEventTimestampMs(ev.start);
      const dayKey = Number.isNaN(s) ? '' : new Date(s).toISOString().slice(0, 10);
      const cleanKey = normalizeWeeklyDedupeKey(ev.name || '');
      const dedupeKey = cleanKey ? `${dayKey}:${cleanKey}` : `${dayKey}:${ev.eventID}`;
      if (seenDayKeys.has(dedupeKey)) continue;
      seenDayKeys.add(dedupeKey);
      chosen.push(ev);
    }
  } else {
    chosen = (nonGblOverlapping.length > 0 ? nonGblOverlapping : overlapping).sort((a, b) => {
      const prioDiff = getSummaryEventPriority(b) - getSummaryEventPriority(a);
      if (prioDiff !== 0) return prioDiff;
      return (
        (parseSummaryEventTimestampMs(a.start) || 0) -
        (parseSummaryEventTimestampMs(b.start) || 0)
      );
    });
  }

  const headlineEventsEn = chosen
    .map((e) => (e.localizedName?.en || detailsMap[e.eventID]?.localizedName?.en || e.name || '').trim())
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .slice(0, 8);

  const headlineEventsJa = chosen
    .map(
      (e) =>
        (
          e.localizedName?.ja ||
          detailsMap[e.eventID]?.localizedName?.ja ||
          e.localizedName?.en ||
          e.name ||
          ''
        ).trim()
    )
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .slice(0, 8);

  const featuredPokemon: Array<{ name: string; dexId: number; badge: string }> = [];
  const seenDex = new Set<number>();
  for (const ev of chosen) {
    const sprites = extractFeaturedSprites(ev, detailsMap[ev.eventID]);
    for (const sp of sprites) {
      if (sp.dexId === 25 && chosen.length > 1 && !/pikachu/i.test(ev.name || '')) continue;
      if (seenDex.has(sp.dexId)) continue;
      seenDex.add(sp.dexId);
      featuredPokemon.push({ name: sp.name, dexId: sp.dexId, badge: sp.tag });
      if (featuredPokemon.length >= 8) break;
    }
    if (featuredPokemon.length >= 8) break;
  }

  const startDate = new Date(period.startMs);
  const enMonthTitle = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(startDate);
  const jaMonthTitle = `${startDate.getUTCFullYear()}年${startDate.getUTCMonth() + 1}月`;

  const enName =
    period.kind === 'monthly'
      ? `${enMonthTitle} Monthly Summary`
      : `Weekly Summary (${period.periodKey})`;
  const jaName =
    period.kind === 'monthly'
      ? `${jaMonthTitle} ポケモンGO月間まとめ`
      : `今週のポケモンGOまとめ (${period.periodKey})`;

  const summaryMeta: SocialSummaryMeta = {
    kind: period.kind,
    periodKey: period.periodKey,
    referenceDate: period.referenceDate,
    eventCount: chosen.length,
    headlineEvents: headlineEventsEn,
  };

  const syntheticEvent: SocialEventInput = {
    eventID: period.eventID,
    name: enName,
    eventType: period.wave,
    start: new Date(period.startMs).toISOString(),
    end: new Date(period.endMs).toISOString(),
    localizedName: { en: enName, ja: jaName },
    localizedBonuses: { en: headlineEventsEn, ja: headlineEventsJa },
    extraData: {
      summaryPreview: {
        featuredPokemon,
      },
    },
  };

  return { syntheticEvent, summaryMeta, overlappingCount: overlapping.length };
}

async function planPeriodicSummaryJobsInStore(
  store: SocialAutomationStoreData,
  events: SocialEventInput[],
  detailsMap: Record<string, SocialEventDetailsInput>,
  existingKeys: Set<string>,
  options?: {
    nowMs?: number;
    disableGemini?: boolean;
    channelsOverride?: SocialChannelKey[];
    kind?: SocialSummaryKind;
    referenceDate?: string;
    manual?: boolean;
  }
): Promise<{
  enqueued: SocialPostJob[];
  skipped: { eventID: string; reason: string }[];
  periodKey?: string;
  referenceDate?: string;
}> {
  const nowMs = options?.nowMs ?? Date.now();
  const enqueued: SocialPostJob[] = [];
  const skipped: { eventID: string; reason: string }[] = [];
  const isManual = Boolean(options?.manual);

  if (store.config.mode === 'paused' && !isManual) {
    return { enqueued, skipped };
  }

  const kindsToPlan: SocialSummaryKind[] = [];
  if (options?.kind) {
    if (isManual) {
      kindsToPlan.push(options.kind);
    } else if (options.kind === 'weekly' && store.config.enableWeeklySummary) {
      kindsToPlan.push('weekly');
    } else if (options.kind === 'monthly' && store.config.enableMonthlySummary) {
      kindsToPlan.push('monthly');
    }
  } else {
    const nowDate = new Date(nowMs);
    if (nowDate.getUTCDay() === 1 && store.config.enableWeeklySummary) {
      kindsToPlan.push('weekly');
    }
    if (nowDate.getUTCDate() === 1 && store.config.enableMonthlySummary) {
      kindsToPlan.push('monthly');
    }
  }

  if (kindsToPlan.length === 0) {
    return { enqueued, skipped };
  }

  const activeChannels = (options?.channelsOverride || ALL_WAVE1_CHANNELS).filter(
    (ch) => Boolean(options?.channelsOverride) || store.config.enabledChannels[ch]
  );

  let lastPeriodKey: string | undefined;
  let lastReferenceDate: string | undefined;

  for (const kind of kindsToPlan) {
    const period = resolveSummaryPeriod(kind, nowMs, options?.referenceDate);
    if (!period) {
      skipped.push({
        eventID: `${kind}-summary`,
        reason: `Invalid referenceDate "${options?.referenceDate}"`,
      });
      continue;
    }

    lastPeriodKey = period.periodKey;
    lastReferenceDate = period.referenceDate;

    const { syntheticEvent, summaryMeta, overlappingCount } = buildPeriodicSummaryContext(
      period,
      events,
      detailsMap
    );

    if (overlappingCount === 0 && !isManual) {
      skipped.push({
        eventID: period.eventID,
        reason: `No events found for ${kind} summary period ${period.periodKey}`,
      });
      continue;
    }

    for (const channel of activeChannels) {
      const dedupeKey = `${period.wave}:${period.dedupePeriodPart}:${channel}`;
      if (existingKeys.has(dedupeKey)) {
        if (isManual) {
          skipped.push({
            eventID: period.eventID,
            reason: `Already enqueued for ${channel} (${dedupeKey})`,
          });
        }
        continue;
      }

      const existingChannelJobs = store.jobs.filter((j) => j.channel === channel);
      const scheduledMs = computeScheduledTimeMs(
        channel,
        period.wave,
        period.startMs,
        nowMs,
        store.config,
        existingChannelJobs
      );

      const copyBundle = await generateSocialCopyBundle(
        syntheticEvent,
        undefined,
        channel,
        period.wave,
        {
          disableGemini: options?.disableGemini,
          xOmitUrlInTweet: store.config.xOmitUrlInTweet,
          summaryMeta,
        }
      );
      const meta = CHANNEL_META[channel];
      const nowIso = new Date(nowMs).toISOString();

      const job: SocialPostJob = {
        id: `soc_${crypto.randomBytes(6).toString('hex')}`,
        dedupeKey,
        eventID: period.eventID,
        eventName: syntheticEvent.localizedName?.[meta.lang] || syntheticEvent.name,
        eventType: period.wave,
        eventStart: syntheticEvent.start || null,
        eventEnd: syntheticEvent.end || null,
        channel,
        platform: meta.platform,
        lang: meta.lang,
        wave: period.wave,
        summaryMeta,
        mediaFormat: meta.mediaFormat,
        status: 'queued',
        scheduledFor: new Date(scheduledMs).toISOString(),
        copyText: copyBundle.text,
        hashtags: copyBundle.hashtags,
        targetUrl: copyBundle.targetUrl,
        tiktokTitle: copyBundle.tiktokTitle,
        videoScenes: copyBundle.videoScenes,
        mediaUrls: [],
        videoUrl: null,
        qualityScore: 1,
        qualityReasons: [],
        attempts: 0,
        maxAttempts: 3,
        lastError: null,
        remotePostId: null,
        remotePostUrl: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        publishedAt: null,
      };

      store.jobs.push(job);
      existingKeys.add(dedupeKey);
      enqueued.push(job);
    }
  }

  return {
    enqueued,
    skipped,
    periodKey: lastPeriodKey,
    referenceDate: lastReferenceDate,
  };
}

/**
 * Plans weekly & monthly summary infographic/video jobs.
 * Automatically triggers on Monday (UTC day === 1) for weekly summaries and on the
 * 1st of each month (UTC date === 1) for monthly summaries, or on-demand when `manual: true`.
 */
export async function planPeriodicSummaryJobs(
  events: SocialEventInput[],
  detailsMap: Record<string, SocialEventDetailsInput> = {},
  options?: {
    nowMs?: number;
    disableGemini?: boolean;
    channelsOverride?: SocialChannelKey[];
    kind?: SocialSummaryKind;
    referenceDate?: string;
    manual?: boolean;
  }
): Promise<PlanPeriodicSummaryResult> {
  const nowMs = options?.nowMs ?? Date.now();

  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const existingKeys = new Set(store.jobs.map((j) => j.dedupeKey));
    const result = await planPeriodicSummaryJobsInStore(
      store,
      events,
      detailsMap,
      existingKeys,
      { ...options, nowMs }
    );

    let dispatchedRender = false;
    if (result.enqueued.length > 0) {
      store.lastPlannedAt = new Date(nowMs).toISOString();
      if (store.config.autoTriggerGitHubRender) {
        dispatchedRender = await triggerGitHubRenderWorkflow(result.enqueued.map((j) => j.id));
        if (dispatchedRender) {
          store.lastRenderDispatchAt = new Date(nowMs).toISOString();
        }
      }
      await writeStore(store);
    }

    return {
      enqueued: result.enqueued,
      skipped: result.skipped,
      dispatchedRender,
      periodKey: result.periodKey,
      referenceDate: result.referenceDate,
    };
  });
}

function normalizeRaidBossSignature(event: SocialEventInput): string {
  const bosses = event.extraData?.raidbattles?.bosses;
  if (Array.isArray(bosses) && bosses.length > 0) {
    const names = bosses
      .map((b: any) => (typeof b === 'string' ? b : b?.name || ''))
      .map((n: string) => n.toLowerCase().replace(/\s*\([^)]+\)/g, '').trim())
      .filter(Boolean)
      .sort();
    if (names.length > 0) return names.join('|');
  }
  return String(event.name || '')
    .toLowerCase()
    .replace(/\b(?:raid\s+hour|raid\s+battles?|in\s+5-star\s+raids?|in\s+mega\s+raids?|in\s+shadow\s+raids?|5-star|mega|shadow)\b/gi, '')
    .replace(/\s*\([^)]+\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isRedundantRaidHourEvent(
  event: SocialEventInput,
  allEvents: SocialEventInput[],
  existingJobs: SocialPostJob[]
): boolean {
  const evType = (event.eventType || '').toLowerCase();
  if (evType !== 'raid-hour' && !/raid\s+hour/i.test(event.name || '')) return false;

  const sig = normalizeRaidBossSignature(event);
  if (!sig) return false;
  const startMs = event.start ? Date.parse(event.start) : NaN;
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  // Check if any raid-battles / raid-rotation event covers the exact same boss(es) within ±7 days
  const hasMatchingRotation = allEvents.some((other) => {
    if (!other || other.eventID === event.eventID) return false;
    const oType = (other.eventType || '').toLowerCase();
    if (oType === 'raid-hour' || /raid\s+hour/i.test(other.name || '')) return false;
    if (!oType.includes('raid') && !/raid\s+battles?/i.test(other.name || '')) return false;
    if (normalizeRaidBossSignature(other) !== sig) return false;
    if (!Number.isNaN(startMs) && other.start) {
      const oStart = Date.parse(other.start);
      const oEnd = other.end ? Date.parse(other.end) : oStart;
      if (!Number.isNaN(oStart) && (startMs < oStart - SEVEN_DAYS_MS || startMs > oEnd + SEVEN_DAYS_MS)) {
        return false;
      }
    }
    return true;
  });
  if (hasMatchingRotation) return true;

  // Also check if a raid-rotation job for the same boss(es) already exists in store.jobs
  return existingJobs.some((j) => {
    if (j.status === 'skipped' || j.eventID === event.eventID) return false;
    if (j.eventType === 'raid-hour' || /raid-hour/i.test(j.eventID)) return false;
    if (!j.eventType.includes('raid') && !/raid-rotation/i.test(j.eventID)) return false;
    const jobSig = normalizeRaidBossSignature({ eventID: j.eventID, name: j.eventName });
    return Boolean(jobSig && jobSig === sig);
  });
}

/**
 * Plans Wave 1 (breaking for newEventIDs), Wave 2 (pre_event within next 72h),
 * and periodic weekly/monthly summary jobs across enabled channels.
 */
export async function planSocialJobsForEvents(
  events: SocialEventInput[],
  detailsMap: Record<string, SocialEventDetailsInput> = {},
  newEventIDs: string[] = [],
  options?: {
    nowMs?: number;
    disableGemini?: boolean;
    channelsOverride?: SocialChannelKey[];
    waveOverride?: SocialWave;
    bypassQualityGate?: boolean;
  }
): Promise<PlanSocialResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const newSet = new Set(newEventIDs);

  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore({ forceCloud: true });
    const enqueued: SocialPostJob[] = [];
    const skipped: { eventID: string; reason: string }[] = [];

    if (store.config.mode === 'paused' && !options?.waveOverride) {
      return { enqueued, skipped, dispatchedRender: false };
    }

    const activeChannels = (options?.channelsOverride || ALL_WAVE1_CHANNELS).filter(
      (ch) => Boolean(options?.channelsOverride) || store.config.enabledChannels[ch]
    );
    const existingKeys = new Set(store.jobs.map((j) => j.dedupeKey));

    // Plan periodic weekly (Mon) & monthly (1st) summaries first so they get scheduling priority
    if (!options?.waveOverride) {
      const periodic = await planPeriodicSummaryJobsInStore(
        store,
        events,
        detailsMap,
        existingKeys,
        {
          nowMs,
          disableGemini: options?.disableGemini,
          channelsOverride: options?.channelsOverride,
        }
      );
      enqueued.push(...periodic.enqueued);
      skipped.push(...periodic.skipped);
    }

    for (const event of events) {
      const details = detailsMap[event.eventID];
      const startMs = event.start ? Date.parse(event.start) : NaN;

      // Skip auto-scheduling redundant Raid Hour posts when the Raid Rotation already covers the same boss(es)
      if (!options?.waveOverride && isRedundantRaidHourEvent(event, events, store.jobs)) {
        skipped.push({
          eventID: event.eventID,
          reason: 'Raid Hour already covered by matching Raid Rotation campaign',
        });
        continue;
      }

      // Determine applicable waves for this event
      const waves: SocialWave[] = [];
      if (options?.waveOverride) {
        waves.push(options.waveOverride);
      } else {
        const hoursUntilStart = !Number.isNaN(startMs)
          ? (startMs - nowMs) / (1000 * 60 * 60)
          : NaN;
        const qualifiesPreEvent = !Number.isNaN(hoursUntilStart) && hoursUntilStart >= 2 && hoursUntilStart <= 72;

        // Wave 2 pre-event window: starts between 2h and 72h from now
        if (qualifiesPreEvent) {
          waves.push('pre_event');
        } else if (newSet.has(event.eventID) && (Number.isNaN(startMs) || startMs > nowMs)) {
          // Only enqueue Wave 1 breaking when event is >72h away (prevents double-posting breaking + pre_event back-to-back!)
          waves.push('breaking');
        }
      }

      if (waves.length === 0) continue;

      const quality = evaluateEventSocialQuality(event, details, nowMs);
      if (!quality.passed && !options?.bypassQualityGate) {
        skipped.push({
          eventID: event.eventID,
          reason: `Quality gate (${quality.score}): ${quality.reasons.join('; ')}`,
        });
        continue;
      }

      for (const wave of waves) {
        for (const channel of activeChannels) {
          // For spotlight/raid-hour, skip Wave 1 breaking spam on IG/TikTok; pre_event is higher ROI
          const evType = (event.eventType || '').toLowerCase();
          if (
            !options?.waveOverride &&
            wave === 'breaking' &&
            (channel === 'instagram_en' || channel === 'tiktok_en') &&
            (evType.includes('spotlight') || evType.includes('raid-hour'))
          ) {
            continue;
          }

          const dedupeKey = `${event.eventID}:${channel}:${wave}`;
          if (existingKeys.has(dedupeKey)) continue;

          // Prevent cross-wave double posting of the same event on the same channel within 36h
          if (!options?.waveOverride) {
            const recentSameChannelJob = store.jobs.find((j) => {
              if (j.eventID !== event.eventID || j.channel !== channel) return false;
              if (j.status === 'skipped' || j.status === 'failed') return false;
              if (j.wave === wave) return true;
              const refMs = Date.parse(j.publishedAt || j.scheduledFor || j.createdAt);
              return !Number.isNaN(refMs) && Math.abs(nowMs - refMs) < 36 * 60 * 60 * 1000;
            });
            if (recentSameChannelJob) continue;
          }

          const existingChannelJobs = store.jobs.filter((j) => j.channel === channel);
          const scheduledMs = computeScheduledTimeMs(
            channel,
            wave,
            Number.isNaN(startMs) ? null : startMs,
            nowMs,
            store.config,
            existingChannelJobs
          );
          const dayKey = getUtcDateKey(scheduledMs);
          const dayCount = countChannelJobsOnDay(store.jobs, channel, dayKey);
          const dailyLimit = store.config.maxDailyPerChannel[channel] || 2;
          if (!options?.waveOverride && dayCount >= dailyLimit) {
            skipped.push({
              eventID: event.eventID,
              reason: `Daily cap (${dailyLimit}) reached for ${channel} on ${dayKey}`,
            });
            continue;
          }

          const copyBundle = await generateSocialCopyBundle(event, details, channel, wave, {
            disableGemini: options?.disableGemini,
            xOmitUrlInTweet: store.config.xOmitUrlInTweet,
          });
          const meta = CHANNEL_META[channel];
          const nowIso = new Date(nowMs).toISOString();

          const job: SocialPostJob = {
            id: `soc_${crypto.randomBytes(6).toString('hex')}`,
            dedupeKey,
            eventID: event.eventID,
            eventName: event.localizedName?.[meta.lang] || event.name,
            eventType: event.eventType || 'event',
            eventStart: event.start || null,
            eventEnd: event.end || null,
            channel,
            platform: meta.platform,
            lang: meta.lang,
            wave,
            mediaFormat: meta.mediaFormat,
            status: 'queued',
            scheduledFor: new Date(scheduledMs).toISOString(),
            copyText: copyBundle.text,
            hashtags: copyBundle.hashtags,
            targetUrl: copyBundle.targetUrl,
            tiktokTitle: copyBundle.tiktokTitle,
            videoScenes: copyBundle.videoScenes,
            mediaUrls: [],
            videoUrl: null,
            qualityScore: quality.score,
            qualityReasons: quality.reasons,
            attempts: 0,
            maxAttempts: 3,
            lastError: null,
            remotePostId: null,
            remotePostUrl: null,
            createdAt: nowIso,
            updatedAt: nowIso,
            publishedAt: null,
          };

          store.jobs.push(job);
          existingKeys.add(dedupeKey);
          enqueued.push(job);
        }
      }
    }

    store.lastPlannedAt = new Date(nowMs).toISOString();
    let dispatchedRender = false;
    if (enqueued.length > 0 && store.config.autoTriggerGitHubRender) {
      dispatchedRender = await triggerGitHubRenderWorkflow(enqueued.map((j) => j.id));
      if (dispatchedRender) {
        store.lastRenderDispatchAt = new Date(nowMs).toISOString();
      }
    }

    await writeStore(store);
    return { enqueued, skipped, dispatchedRender };
  });
}

export async function getPendingRenderJobs(): Promise<SocialPostJob[]> {
  const store = await readStore();
  return store.jobs
    .filter((j) => j.status === 'queued' || j.status === 'rendering')
    .sort((a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor));
}

export async function attachRenderedMediaToJob(
  jobId: string,
  payload: {
    mediaUrls?: string[];
    videoUrl?: string | null;
    markReady?: boolean;
  }
): Promise<SocialPostJob | null> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return null;

    if (Array.isArray(payload.mediaUrls) && payload.mediaUrls.length > 0) {
      job.mediaUrls = payload.mediaUrls.filter((u) => /^https:\/\//i.test(u)).slice(0, 10);
    }
    if (typeof payload.videoUrl === 'string' && /^https:\/\//i.test(payload.videoUrl)) {
      job.videoUrl = payload.videoUrl;
    }

    const hasRequiredMedia =
      job.mediaFormat === 'video_format_b'
        ? Boolean(job.videoUrl)
        : job.mediaUrls.length > 0;

    if (payload.markReady !== false && hasRequiredMedia) {
      job.status = 'ready';
      job.lastError = null;
    }
    job.updatedAt = new Date().toISOString();
    await writeStore(store);
    return job;
  });
}

/**
 * Uploads raw binary image/video buffer from the render worker directly into public GCS
 * and attaches the resulting public HTTPS URL to the SocialPostJob.
 */
export async function uploadAndAttachWorkerBinary(
  jobId: string,
  buffer: Buffer,
  contentType: string,
  filename: string,
  options?: { markReady?: boolean }
): Promise<{ job: SocialPostJob | null; publicUrl: string | null }> {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const objectPath = `social-media/${jobId}/${safeName}`;
  const upload = await dataStore.uploadBinary(objectPath, buffer, contentType, {
    cacheControl: 'public, max-age=2592000',
    makePublic: true,
  });

  if (!upload.uploaded || !upload.publicUrl) {
    return { job: null, publicUrl: null };
  }

  // Expose via our own verified domain proxy (/api/social-media/...) so Instagram/TikTok/X never hit GCS UBLA 403
  const publicMediaUrl = `https://pogoevents.app/api/social-media/${encodeURIComponent(jobId)}/${encodeURIComponent(safeName)}`;

  const isVideo = contentType.startsWith('video/') || safeName.endsWith('.mp4');
  const shouldMarkReady = options?.markReady !== false;
  const updated = await withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore({ forceCloud: true });
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return null;
    // Never mutate or re-arm a job that is already publishing or published!
    if (job.status === 'published' || job.status === 'publishing') {
      return job;
    }
    if (isVideo) {
      job.videoUrl = publicMediaUrl;
      if (shouldMarkReady) {
        job.status = 'ready';
      }
    } else {
      if (!job.mediaUrls.includes(publicMediaUrl)) {
        job.mediaUrls.push(publicMediaUrl);
      }
      if (job.mediaFormat === 'infographic_carousel' && shouldMarkReady) {
        job.status = 'ready';
      }
    }
    job.lastError = null;
    job.updatedAt = new Date().toISOString();
    await writeStore(store);
    return job;
  });

  return { job: updated, publicUrl: publicMediaUrl };
}

export async function publishSingleJobNow(
  jobId: string,
  options?: { forceDryRun?: boolean }
): Promise<{ job: SocialPostJob | null; published: boolean; alreadyPublished?: boolean; error?: string }> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore({ forceCloud: true });
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return { job: null, published: false, error: 'Job not found' };

    // Strict idempotency guard: NEVER double-publish a job already publishing or published!
    if (job.status === 'published' || job.status === 'publishing' || Boolean(job.remotePostId)) {
      return {
        job,
        published: false,
        alreadyPublished: true,
        error: `Job "${job.id}" is already ${job.status}${job.remotePostId ? ` (remotePostId=${job.remotePostId})` : ''}`,
      };
    }

    const isDryRun = Boolean(options?.forceDryRun || store.config.mode === 'dry_run');
    const hasRequiredMedia =
      job.mediaFormat === 'video_format_b'
        ? Boolean(job.videoUrl)
        : job.mediaUrls.length > 0;

    if (!isDryRun && !hasRequiredMedia && job.platform !== 'x') {
      return {
        job,
        published: false,
        error: `Job "${job.id}" has no rendered media yet (status=${job.status}). Run render worker first.`,
      };
    }

    job.status = 'publishing';
    job.attempts += 1;
    job.updatedAt = new Date().toISOString();
    await writeStore(store);

    const res = await publishSocialJob(job, store.config, { forceDryRun: isDryRun });
    const nowIso = new Date().toISOString();
    if (res.success) {
      job.status = 'published';
      job.remotePostId = res.remotePostId || null;
      job.remotePostUrl = res.remotePostUrl || null;
      job.dryRunSimulated = Boolean(res.dryRun);
      job.lastError = null;
      job.publishedAt = nowIso;
      job.updatedAt = nowIso;
      await writeStore(store);
      await sendSocialNotification(
        `✅ [${res.dryRun ? 'DRY-RUN' : 'LIVE'}] Published ${job.channel} (${job.wave}): ${job.eventName} → ${job.remotePostUrl || job.targetUrl}`
      );
      return { job, published: true };
    }

    job.lastError = res.error || 'Unknown publish error';
    job.status = job.attempts >= job.maxAttempts ? 'failed' : 'ready';
    // Exponential backoff on retryable failure (15m, 45m)
    if (job.status === 'ready') {
      const backoffMin = job.attempts === 1 ? 15 : 45;
      job.scheduledFor = new Date(Date.now() + backoffMin * 60 * 1000).toISOString();
    }
    job.updatedAt = nowIso;
    await writeStore(store);
    if (job.status === 'failed') {
      await sendSocialNotification(
        `❌ [FAILED] ${job.channel} (${job.wave}) for ${job.eventName}: ${job.lastError}`
      );
    }
    return { job, published: false, error: job.lastError };
  });
}

let processDueInFlight: Promise<{ processed: number; published: number; failed: number }> | null = null;

/**
 * Processes all due jobs (scheduledFor <= now).
 * Serialized via an in-flight singleton + fresh GCS read so overlapping cron ticks
 * can never double-publish the same job.
 */
export async function processDueSocialJobs(options?: {
  nowMs?: number;
}): Promise<{ processed: number; published: number; failed: number }> {
  if (processDueInFlight) {
    return processDueInFlight;
  }
  const run = (async () => {
    const nowMs = options?.nowMs ?? Date.now();
    const store = await readStore({ forceCloud: true });

    if (store.config.mode === 'paused') {
      return { processed: 0, published: 0, failed: 0 };
    }

    const dueIds = store.jobs
      .filter((j) => {
        if (!store.config.enabledChannels[j.channel]) return false;
        if (j.remotePostId) return false;
        const schedMs = Date.parse(j.scheduledFor);
        if (Number.isNaN(schedMs) || schedMs > nowMs) return false;
        if (store.config.mode === 'dry_run') {
          return j.status === 'ready' || j.status === 'queued';
        }
        return j.status === 'ready';
      })
      .sort((a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor))
      .slice(0, 6)
      .map((j) => j.id);

    let published = 0;
    let failed = 0;
    for (const id of dueIds) {
      const r = await publishSingleJobNow(id);
      if (r.alreadyPublished) continue;
      if (r.published) published++;
      else failed++;
    }

    await withResourceLock(SOCIAL_LOCK_KEY, async () => {
      const fresh = await readStore({ forceCloud: true });
      fresh.lastProcessedAt = new Date(nowMs).toISOString();
      await writeStore(fresh);
    });

    return { processed: dueIds.length, published, failed };
  })();

  processDueInFlight = run.finally(() => {
    if (processDueInFlight === run) {
      processDueInFlight = null;
    }
  });
  return processDueInFlight;
}

/**
 * Clears non-published (or all) jobs from the social queue.
 */
export async function clearSocialQueue(options?: {
  includePublished?: boolean;
  eventID?: string;
}): Promise<{ removedCount: number; remainingCount: number }> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore({ forceCloud: true });
    const before = store.jobs.length;
    const includePublished = Boolean(options?.includePublished);
    const filterEventId = options?.eventID?.trim();

    store.jobs = store.jobs.filter((j) => {
      if (filterEventId && j.eventID !== filterEventId) return true;
      if (!includePublished && j.status === 'published') return true;
      return false;
    });

    const removedCount = before - store.jobs.length;
    await writeStore(store);
    return { removedCount, remainingCount: store.jobs.length };
  });
}

export async function retrySocialJob(jobId: string): Promise<SocialPostJob | null> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return null;
    const hasRequiredMedia =
      job.mediaFormat === 'video_format_b'
        ? Boolean(job.videoUrl)
        : job.mediaUrls.length > 0;
    job.attempts = 0;
    job.lastError = null;
    job.status = hasRequiredMedia ? 'ready' : 'queued';
    job.scheduledFor = new Date().toISOString();
    job.updatedAt = new Date().toISOString();
    await writeStore(store);
    return job;
  });
}

export async function deleteSocialJob(jobId: string): Promise<boolean> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const before = store.jobs.length;
    store.jobs = store.jobs.filter((j) => j.id !== jobId);
    if (store.jobs.length === before) return false;
    await writeStore(store);
    return true;
  });
}

export class SocialJobActionError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'SocialJobActionError';
    this.statusCode = statusCode;
  }
}

export interface UpdateSocialJobSceneInput {
  id?: string;
  slideIndex?: number | null;
  durationSec?: number | null;
  badge?: string;
  headline?: string;
  subline?: string;
  voiceover?: string;
  caption?: string;
  accent?: string;
  aiPrompt?: string;
  sprites?: SocialSceneSprite[];
  stats?: SocialSceneStat[];
}

export interface UpdateSocialJobInput {
  copyText?: string;
  text?: string;
  tiktokTitle?: string | null;
  hashtags?: string[];
  scheduledFor?: string;
  videoScenes?: UpdateSocialJobSceneInput[];
  rerender?: boolean;
}

export interface UploadCustomMediaFileInput {
  filename?: string;
  mimeType?: string;
  dataBase64?: string;
}

export interface UploadCustomMediaInput {
  files: UploadCustomMediaFileInput[];
  replace?: boolean;
}

const ALLOWED_CUSTOM_MEDIA_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

const MAX_CUSTOM_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_CUSTOM_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_CUSTOM_IMAGE_COUNT = 10;
const SAFE_JOB_ID_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

function validateStringField(
  value: unknown,
  fieldName: string,
  maxLen: number,
  options?: { allowEmpty?: boolean }
): string {
  if (typeof value !== 'string') {
    throw new SocialJobActionError(400, `Invalid "${fieldName}"; expected string`);
  }
  const trimmed = value.trim();
  if (!options?.allowEmpty && trimmed.length === 0) {
    throw new SocialJobActionError(400, `"${fieldName}" cannot be empty`);
  }
  if (trimmed.length > maxLen) {
    throw new SocialJobActionError(400, `"${fieldName}" exceeds maximum length of ${maxLen} characters`);
  }
  return trimmed;
}

function normalizeHashtagsInput(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new SocialJobActionError(400, 'Invalid "hashtags"; expected an array of strings');
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      throw new SocialJobActionError(400, 'Each hashtag must be a string');
    }
    const compact = item.trim().replace(/\s+/g, '');
    if (!compact) continue;
    const tag = compact.startsWith('#') ? compact : `#${compact}`;
    if (tag.length > 80) {
      throw new SocialJobActionError(400, `Hashtag "${tag.slice(0, 24)}..." exceeds 80 characters`);
    }
    const lower = tag.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(tag);
    }
  }
  if (result.length > 30) {
    throw new SocialJobActionError(400, 'Maximum of 30 hashtags allowed');
  }
  return result;
}

function normalizeVideoScenesInput(
  rawScenes: unknown,
  existingScenes?: SocialVideoSceneSpec[]
): SocialVideoSceneSpec[] {
  if (!Array.isArray(rawScenes) || rawScenes.length === 0 || rawScenes.length > 12) {
    throw new SocialJobActionError(400, 'Invalid "videoScenes"; expected an array of 1 to 12 scenes');
  }

  return rawScenes.map((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new SocialJobActionError(400, `Invalid videoScenes[${idx}]; expected an object`);
    }
    const sc = raw as UpdateSocialJobSceneInput;
    const prev = existingScenes?.[idx];

    const headline =
      sc.headline !== undefined
        ? validateStringField(sc.headline, `videoScenes[${idx}].headline`, 160)
        : prev?.headline || '';
    if (!headline) {
      throw new SocialJobActionError(400, `videoScenes[${idx}].headline is required`);
    }

    const subline =
      sc.subline !== undefined
        ? validateStringField(sc.subline, `videoScenes[${idx}].subline`, 240, { allowEmpty: true })
        : prev?.subline || '';
    const caption =
      sc.caption !== undefined
        ? validateStringField(sc.caption, `videoScenes[${idx}].caption`, 240, { allowEmpty: true })
        : prev?.caption || '';
    const voiceover =
      sc.voiceover !== undefined
        ? validateStringField(sc.voiceover, `videoScenes[${idx}].voiceover`, 600, { allowEmpty: true })
        : prev?.voiceover || '';
    const aiPrompt =
      sc.aiPrompt !== undefined
        ? validateStringField(sc.aiPrompt, `videoScenes[${idx}].aiPrompt`, 600, { allowEmpty: true })
        : prev?.aiPrompt || '';
    const badge =
      sc.badge !== undefined
        ? validateStringField(sc.badge, `videoScenes[${idx}].badge`, 80, { allowEmpty: true })
        : prev?.badge || `SCENE ${idx + 1}`;
    const accent =
      sc.accent !== undefined
        ? validateStringField(sc.accent, `videoScenes[${idx}].accent`, 40, { allowEmpty: true })
        : prev?.accent || '#a855f7';
    const id =
      sc.id !== undefined
        ? validateStringField(sc.id, `videoScenes[${idx}].id`, 64)
        : prev?.id || `scene-${idx + 1}`;

    let slideIndex: number | undefined = prev?.slideIndex;
    if (sc.slideIndex === null) {
      slideIndex = undefined;
    } else if (sc.slideIndex !== undefined) {
      if (
        typeof sc.slideIndex !== 'number' ||
        !Number.isInteger(sc.slideIndex) ||
        sc.slideIndex < 0 ||
        sc.slideIndex > 20
      ) {
        throw new SocialJobActionError(
          400,
          `Invalid videoScenes[${idx}].slideIndex; expected integer between 0 and 20`
        );
      }
      slideIndex = sc.slideIndex;
    }

    let durationSec: number | undefined = prev?.durationSec;
    if (sc.durationSec === null) {
      durationSec = undefined;
    } else if (sc.durationSec !== undefined) {
      if (
        typeof sc.durationSec !== 'number' ||
        !Number.isFinite(sc.durationSec) ||
        sc.durationSec < 1 ||
        sc.durationSec > 60
      ) {
        throw new SocialJobActionError(
          400,
          `Invalid videoScenes[${idx}].durationSec; expected number between 1 and 60`
        );
      }
      durationSec = Math.round(sc.durationSec * 10) / 10;
    }

    let sprites: SocialSceneSprite[] = prev?.sprites || [];
    if (sc.sprites !== undefined) {
      if (!Array.isArray(sc.sprites) || sc.sprites.length > 12) {
        throw new SocialJobActionError(
          400,
          `Invalid videoScenes[${idx}].sprites; expected array of up to 12 items`
        );
      }
      sprites = sc.sprites.map((sp, spIdx) => {
        if (!sp || typeof sp !== 'object') {
          throw new SocialJobActionError(400, `Invalid videoScenes[${idx}].sprites[${spIdx}]`);
        }
        const name = validateStringField(sp.name, `videoScenes[${idx}].sprites[${spIdx}].name`, 80);
        const tag =
          sp.tag !== undefined
            ? validateStringField(sp.tag, `videoScenes[${idx}].sprites[${spIdx}].tag`, 60, {
                allowEmpty: true,
              })
            : '';
        if (typeof sp.dexId !== 'number' || !Number.isInteger(sp.dexId) || sp.dexId < 0 || sp.dexId > 99999) {
          throw new SocialJobActionError(
            400,
            `Invalid videoScenes[${idx}].sprites[${spIdx}].dexId; expected non-negative integer`
          );
        }
        return { name, dexId: sp.dexId, tag };
      });
    }

    let stats: SocialSceneStat[] = prev?.stats || [];
    if (sc.stats !== undefined) {
      if (!Array.isArray(sc.stats) || sc.stats.length > 8) {
        throw new SocialJobActionError(
          400,
          `Invalid videoScenes[${idx}].stats; expected array of up to 8 items`
        );
      }
      stats = sc.stats.map((st, stIdx) => {
        if (!st || typeof st !== 'object') {
          throw new SocialJobActionError(400, `Invalid videoScenes[${idx}].stats[${stIdx}]`);
        }
        return {
          label: validateStringField(st.label, `videoScenes[${idx}].stats[${stIdx}].label`, 60),
          value: validateStringField(st.value, `videoScenes[${idx}].stats[${stIdx}].value`, 120),
        };
      });
    }

    const normalized: SocialVideoSceneSpec = {
      id,
      badge,
      headline,
      subline,
      voiceover,
      caption,
      accent,
      sprites,
      stats,
      aiPrompt,
    };
    if (slideIndex !== undefined) normalized.slideIndex = slideIndex;
    if (durationSec !== undefined) normalized.durationSec = durationSec;
    return normalized;
  });
}

/**
 * Updates editable fields on a non-published SocialPostJob (caption, hashtags, schedule, video scenes)
 * and optionally resets rendered media to trigger a fresh render.
 */
export async function updateSocialJob(
  jobId: string,
  patch: UpdateSocialJobInput
): Promise<{ job: SocialPostJob; dispatchedRender: boolean }> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) {
      throw new SocialJobActionError(404, 'Social job not found');
    }
    if (job.status === 'published') {
      throw new SocialJobActionError(400, 'Cannot edit a published social job');
    }

    const rawText = patch.copyText !== undefined ? patch.copyText : patch.text;
    if (rawText !== undefined) {
      job.copyText = validateStringField(rawText, 'copyText', 4000);
    }

    if (patch.tiktokTitle !== undefined) {
      if (patch.tiktokTitle === null || patch.tiktokTitle === '') {
        job.tiktokTitle = undefined;
      } else {
        job.tiktokTitle = validateStringField(patch.tiktokTitle, 'tiktokTitle', 150);
      }
    }

    if (patch.hashtags !== undefined) {
      job.hashtags = normalizeHashtagsInput(patch.hashtags);
    }

    if (patch.scheduledFor !== undefined) {
      if (typeof patch.scheduledFor !== 'string' || !patch.scheduledFor.trim()) {
        throw new SocialJobActionError(400, 'Invalid "scheduledFor"; expected ISO date string');
      }
      const parsedMs = Date.parse(patch.scheduledFor.trim());
      if (Number.isNaN(parsedMs)) {
        throw new SocialJobActionError(400, 'Invalid "scheduledFor"; expected valid ISO date string');
      }
      job.scheduledFor = new Date(parsedMs).toISOString();
    }

    if (patch.videoScenes !== undefined) {
      job.videoScenes = normalizeVideoScenesInput(patch.videoScenes, job.videoScenes);
    }

    const nowIso = new Date().toISOString();
    let dispatchedRender = false;

    if (patch.rerender === true) {
      job.mediaUrls = [];
      job.videoUrl = null;
      job.lastError = null;
      job.status = 'queued';
      job.attempts = 0;
      if (store.config.autoTriggerGitHubRender) {
        dispatchedRender = await triggerGitHubRenderWorkflow([job.id]);
        if (dispatchedRender) {
          store.lastRenderDispatchAt = nowIso;
        }
      }
    }

    job.updatedAt = nowIso;
    await writeStore(store);
    return { job, dispatchedRender };
  });
}

/**
 * Resets a non-published SocialPostJob back to `queued` (clearing stale rendered media)
 * and dispatches the GitHub render workflow.
 */
export async function rerenderSocialJob(
  jobId: string,
  options?: { dispatch?: boolean }
): Promise<{ job: SocialPostJob; dispatchedRender: boolean }> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) {
      throw new SocialJobActionError(404, 'Social job not found');
    }
    if (job.status === 'published') {
      throw new SocialJobActionError(400, 'Cannot re-render a published social job');
    }

    const nowIso = new Date().toISOString();
    job.mediaUrls = [];
    job.videoUrl = null;
    job.lastError = null;
    job.status = 'queued';
    job.attempts = 0;
    job.updatedAt = nowIso;

    const shouldDispatch =
      options?.dispatch === false
        ? false
        : options?.dispatch === true
          ? true
          : store.config.autoTriggerGitHubRender;

    let dispatchedRender = false;
    if (shouldDispatch) {
      dispatchedRender = await triggerGitHubRenderWorkflow([job.id]);
      if (dispatchedRender) {
        store.lastRenderDispatchAt = nowIso;
      }
    }

    await writeStore(store);
    return { job, dispatchedRender };
  });
}

function decodeBase64Payload(raw: unknown, fileIdx: number): Buffer {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new SocialJobActionError(400, `files[${fileIdx}].dataBase64 is required`);
  }
  const stripped = raw.trim().replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!stripped || stripped.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(stripped)) {
    throw new SocialJobActionError(400, `files[${fileIdx}].dataBase64 is not valid base64`);
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.length === 0) {
    throw new SocialJobActionError(400, `files[${fileIdx}].dataBase64 decoded to empty payload`);
  }
  return buffer;
}

function buildSafeCustomMediaFilename(rawFilename: unknown, ext: string, timestamp: number, idx: number): string {
  const raw = typeof rawFilename === 'string' ? rawFilename.trim() : '';
  const base = raw.split(/[\\/]/).pop() || '';
  const stem = base
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 60);
  const safeStem = stem || `media-${idx + 1}`;
  return `custom-${timestamp}-${idx + 1}-${safeStem}.${ext}`;
}

/**
 * Validates and uploads custom PNG/JPEG/WEBP slide(s) or an MP4 video from the admin UI
 * into GCS under `social-media/<jobId>/custom-...` and marks the job `ready`.
 */
export async function uploadCustomMediaToSocialJob(
  jobId: string,
  input: UploadCustomMediaInput
): Promise<{ job: SocialPostJob; uploadedUrls: string[] }> {
  if (!SAFE_JOB_ID_SEGMENT_RE.test(jobId) || jobId.includes('..')) {
    throw new SocialJobActionError(400, 'Invalid social job ID');
  }

  const rawFiles = input?.files;
  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    throw new SocialJobActionError(400, 'At least one media file is required');
  }

  const replace = input?.replace !== false;
  const prepared: Array<{
    storedFilename: string;
    mimeType: string;
    buffer: Buffer;
    isVideo: boolean;
  }> = [];

  let seenVideo = false;
  let seenImage = false;
  const timestamp = Date.now();

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    if (!file || typeof file !== 'object') {
      throw new SocialJobActionError(400, `Invalid files[${i}] entry`);
    }
    const mimeType = typeof file.mimeType === 'string' ? file.mimeType.trim().toLowerCase() : '';
    const ext = ALLOWED_CUSTOM_MEDIA_MIMES[mimeType];
    if (!ext) {
      throw new SocialJobActionError(
        400,
        `Unsupported MIME type "${mimeType || 'unknown'}". Allowed: image/png, image/jpeg, image/webp, video/mp4`
      );
    }

    const isVideo = mimeType === 'video/mp4';
    if (isVideo) seenVideo = true;
    else seenImage = true;

    if (seenVideo && seenImage) {
      throw new SocialJobActionError(400, 'Cannot mix images and video in a single upload');
    }
    if (seenVideo && rawFiles.length > 1) {
      throw new SocialJobActionError(400, 'Only 1 MP4 video file can be uploaded per job');
    }
    if (seenImage && rawFiles.length > MAX_CUSTOM_IMAGE_COUNT) {
      throw new SocialJobActionError(400, `Maximum of ${MAX_CUSTOM_IMAGE_COUNT} images allowed per job`);
    }

    const buffer = decodeBase64Payload(file.dataBase64, i);
    const maxBytes = isVideo ? MAX_CUSTOM_VIDEO_BYTES : MAX_CUSTOM_IMAGE_BYTES;
    if (buffer.length > maxBytes) {
      throw new SocialJobActionError(
        413,
        isVideo
          ? 'Video file exceeds maximum size of 25 MB'
          : `Image files[${i}] exceeds maximum size of 10 MB`
      );
    }

    prepared.push({
      storedFilename: buildSafeCustomMediaFilename(file.filename, ext, timestamp, i),
      mimeType,
      buffer,
      isVideo,
    });
  }

  // Pre-check job state before uploading to GCS so invalid/published jobs never leave orphan blobs
  const preStore = await readStore();
  const preJob = preStore.jobs.find((j) => j.id === jobId);
  if (!preJob) {
    throw new SocialJobActionError(404, 'Social job not found');
  }
  if (preJob.status === 'published') {
    throw new SocialJobActionError(400, 'Cannot replace media on a published social job');
  }
  if (seenImage && !replace && preJob.mediaUrls.length + prepared.length > MAX_CUSTOM_IMAGE_COUNT) {
    throw new SocialJobActionError(
      400,
      `Carousel cannot exceed ${MAX_CUSTOM_IMAGE_COUNT} images (currently ${preJob.mediaUrls.length})`
    );
  }

  const uploadedUrls: string[] = [];
  for (const item of prepared) {
    const objectPath = `social-media/${jobId}/${item.storedFilename}`;
    const upload = await dataStore.uploadBinary(objectPath, item.buffer, item.mimeType, {
      cacheControl: 'public, max-age=2592000',
      makePublic: true,
    });
    if (!upload.uploaded || !upload.publicUrl) {
      throw new SocialJobActionError(
        503,
        'Media upload failed (ensure GCS storage is enabled)'
      );
    }
    uploadedUrls.push(
      `https://pogoevents.app/api/social-media/${encodeURIComponent(jobId)}/${encodeURIComponent(item.storedFilename)}`
    );
  }

  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) {
      throw new SocialJobActionError(404, 'Social job not found');
    }
    if (job.status === 'published') {
      throw new SocialJobActionError(400, 'Cannot replace media on a published social job');
    }

    if (seenVideo) {
      job.videoUrl = uploadedUrls[0];
      if (replace) {
        job.mediaUrls = [];
      }
    } else {
      if (replace) {
        job.mediaUrls = uploadedUrls;
        job.videoUrl = null;
      } else {
        const combined = [...job.mediaUrls, ...uploadedUrls];
        if (combined.length > MAX_CUSTOM_IMAGE_COUNT) {
          throw new SocialJobActionError(
            400,
            `Carousel cannot exceed ${MAX_CUSTOM_IMAGE_COUNT} images`
          );
        }
        job.mediaUrls = combined;
      }
    }

    job.status = 'ready';
    job.lastError = null;
    job.updatedAt = new Date().toISOString();
    await writeStore(store);
    return { job, uploadedUrls };
  });
}

/**
 * Regenerates copy, videoScenes, and resets rendered media for all non-published
 * social jobs tied to `event.eventID` (used after refreshing/updating an event's details or CP).
 */
export async function refreshQueuedSocialJobsForEvent(
  event: SocialEventInput,
  details?: SocialEventDetailsInput,
  options?: { disableGemini?: boolean; dispatchRender?: boolean }
): Promise<{ updatedJobIds: string[]; dispatchedRender: boolean }> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const targetJobs = store.jobs.filter(
      (j) =>
        j.eventID === event.eventID &&
        j.status !== 'published' &&
        j.status !== 'publishing' &&
        j.status !== 'skipped'
    );

    if (targetJobs.length === 0) {
      return { updatedJobIds: [], dispatchedRender: false };
    }

    const nowIso = new Date().toISOString();
    const updatedJobIds: string[] = [];

    for (const job of targetJobs) {
      const bundle = await generateSocialCopyBundle(event, details, job.channel, job.wave, {
        disableGemini: options?.disableGemini,
        xOmitUrlInTweet: store.config.xOmitUrlInTweet,
        summaryMeta: job.summaryMeta,
      });
      const meta = CHANNEL_META[job.channel];
      job.eventName = event.localizedName?.[meta.lang] || event.name;
      job.eventType = event.eventType || job.eventType;
      job.eventStart = event.start ?? job.eventStart;
      job.eventEnd = event.end ?? job.eventEnd;
      job.copyText = bundle.text;
      job.hashtags = bundle.hashtags;
      job.targetUrl = bundle.targetUrl;
      job.tiktokTitle = bundle.tiktokTitle;
      job.videoScenes = bundle.videoScenes;
      job.mediaUrls = [];
      job.videoUrl = null;
      job.status = 'queued';
      job.attempts = 0;
      job.lastError = null;
      job.updatedAt = nowIso;
      updatedJobIds.push(job.id);
    }

    let dispatchedRender = false;
    const shouldDispatch =
      options?.dispatchRender !== undefined
        ? options.dispatchRender
        : store.config.autoTriggerGitHubRender;
    if (shouldDispatch && updatedJobIds.length > 0) {
      dispatchedRender = await triggerGitHubRenderWorkflow(updatedJobIds);
      if (dispatchedRender) {
        store.lastRenderDispatchAt = nowIso;
      }
    }

    await writeStore(store);
    return { updatedJobIds, dispatchedRender };
  });
}
