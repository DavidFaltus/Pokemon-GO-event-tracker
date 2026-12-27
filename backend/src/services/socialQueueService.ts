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
  SocialWave,
} from '../types/social';
import {
  evaluateEventSocialQuality,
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

async function readStore(): Promise<SocialAutomationStoreData> {
  const raw = await dataStore.get<SocialAutomationStoreData>(SOCIAL_STORE_KEY, {
    defaultValue: null,
  });
  if (!raw || typeof raw !== 'object') {
    return createEmptyStore();
  }
  const def = createDefaultSocialConfig();
  return {
    config: {
      ...def,
      ...(raw.config || {}),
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

  if (wave === 'breaking') {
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

/**
 * Plans Wave 1 (breaking for newEventIDs) and Wave 2 (pre_event within next 72h)
 * jobs across enabled Wave 1 channels (Instagram EN, TikTok EN, X EN, X JA).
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
    const store = await readStore();
    const enqueued: SocialPostJob[] = [];
    const skipped: { eventID: string; reason: string }[] = [];

    if (store.config.mode === 'paused' && !options?.waveOverride) {
      return { enqueued, skipped, dispatchedRender: false };
    }

    const activeChannels = (options?.channelsOverride || ALL_WAVE1_CHANNELS).filter(
      (ch) => Boolean(options?.channelsOverride) || store.config.enabledChannels[ch]
    );
    const existingKeys = new Set(store.jobs.map((j) => j.dedupeKey));

    for (const event of events) {
      const details = detailsMap[event.eventID];
      const startMs = event.start ? Date.parse(event.start) : NaN;

      // Determine applicable waves for this event
      const waves: SocialWave[] = [];
      if (options?.waveOverride) {
        waves.push(options.waveOverride);
      } else {
        if (newSet.has(event.eventID)) {
          waves.push('breaking');
        }
        // Wave 2 pre-event window: starts between 2h and 72h from now
        if (!Number.isNaN(startMs)) {
          const hoursUntilStart = (startMs - nowMs) / (1000 * 60 * 60);
          if (hoursUntilStart >= 2 && hoursUntilStart <= 72) {
            waves.push('pre_event');
          }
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
  filename: string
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
  const updated = await withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return null;
    if (isVideo) {
      job.videoUrl = publicMediaUrl;
      job.status = 'ready';
    } else {
      if (!job.mediaUrls.includes(publicMediaUrl)) {
        job.mediaUrls.push(publicMediaUrl);
      }
      if (job.mediaFormat === 'infographic_carousel') {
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
): Promise<{ job: SocialPostJob | null; published: boolean; error?: string }> {
  return withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return { job: null, published: false, error: 'Job not found' };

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

/**
 * Processes all due jobs (scheduledFor <= now).
 * In `dry_run` mode, also simulates `queued` jobs so the full pipeline can be validated end-to-end.
 */
export async function processDueSocialJobs(options?: {
  nowMs?: number;
}): Promise<{ processed: number; published: number; failed: number }> {
  const nowMs = options?.nowMs ?? Date.now();
  const store = await readStore();

  if (store.config.mode === 'paused') {
    return { processed: 0, published: 0, failed: 0 };
  }

  const dueIds = store.jobs
    .filter((j) => {
      if (!store.config.enabledChannels[j.channel]) return false;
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
    if (r.published) published++;
    else failed++;
  }

  await withResourceLock(SOCIAL_LOCK_KEY, async () => {
    const fresh = await readStore();
    fresh.lastProcessedAt = new Date(nowMs).toISOString();
    await writeStore(fresh);
  });

  return { processed: dueIds.length, published, failed };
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
