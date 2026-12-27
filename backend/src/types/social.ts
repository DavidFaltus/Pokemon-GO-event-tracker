export type SocialChannelKey = 'instagram_en' | 'tiktok_en' | 'x_en' | 'x_ja';

export type SocialPlatform = 'instagram' | 'tiktok' | 'x';

export type SocialLanguage = 'en' | 'ja';

export type SocialWave = 'breaking' | 'pre_event' | 'weekly_summary' | 'monthly_summary';

export type SocialSummaryKind = 'weekly' | 'monthly';

export interface SocialSummaryMeta {
  kind: SocialSummaryKind;
  periodKey: string;
  referenceDate: string;
  eventCount: number;
  headlineEvents: string[];
}

export type SocialJobStatus =
  | 'queued'
  | 'rendering'
  | 'ready'
  | 'publishing'
  | 'published'
  | 'skipped'
  | 'failed';

export type SocialAutopostMode = 'dry_run' | 'live' | 'paused';

export type TikTokPublishMode = 'inbox' | 'direct';

export interface SocialSceneSprite {
  name: string;
  dexId: number;
  tag: string;
}

export interface SocialSceneStat {
  label: string;
  value: string;
}

export interface SocialVideoSceneSpec {
  id: string;
  /** Optional 0-indexed infographic slide to display during this scene */
  slideIndex?: number;
  /** Optional scene duration override in seconds */
  durationSec?: number;
  badge: string;
  headline: string;
  subline: string;
  voiceover: string;
  caption: string;
  accent: string;
  sprites: SocialSceneSprite[];
  stats: SocialSceneStat[];
  aiPrompt: string;
}

export interface SocialCopyBundle {
  channel: SocialChannelKey;
  lang: SocialLanguage;
  text: string;
  hashtags: string[];
  targetUrl: string;
  tiktokTitle?: string;
  videoScenes?: SocialVideoSceneSpec[];
  generatedBy: 'gemini' | 'template';
}

export interface SocialQualityReport {
  passed: boolean;
  score: number;
  reasons: string[];
}

export interface SocialPostJob {
  id: string;
  dedupeKey: string;
  eventID: string;
  eventName: string;
  eventType: string;
  eventStart: string | null;
  eventEnd: string | null;
  channel: SocialChannelKey;
  platform: SocialPlatform;
  lang: SocialLanguage;
  wave: SocialWave;
  summaryMeta?: SocialSummaryMeta;
  mediaFormat: 'infographic_carousel' | 'video_format_b';
  status: SocialJobStatus;
  scheduledFor: string;
  copyText: string;
  hashtags: string[];
  targetUrl: string;
  tiktokTitle?: string;
  videoScenes?: SocialVideoSceneSpec[];
  mediaUrls: string[];
  videoUrl: string | null;
  qualityScore: number;
  qualityReasons: string[];
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  remotePostId: string | null;
  remotePostUrl: string | null;
  dryRunSimulated?: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface SocialQuietHoursWindow {
  /** UTC hour (0-23) when quiet hours begin (inclusive) */
  startUtcHour: number;
  /** UTC hour (0-23) when quiet hours end (exclusive) */
  endUtcHour: number;
  /** UTC hour + minute to resume posting after quiet hours */
  resumeUtcHour: number;
  resumeUtcMinute: number;
}

export interface SocialAutomationConfig {
  mode: SocialAutopostMode;
  enabledChannels: Record<SocialChannelKey, boolean>;
  maxDailyPerChannel: Record<SocialChannelKey, number>;
  minSpacingMinutes: Record<SocialChannelKey, number>;
  quietHours: Record<SocialLanguage, SocialQuietHoursWindow>;
  tiktokPublishMode: TikTokPublishMode;
  /** When true, omits https:// URLs from X tweet bodies to avoid X API link surcharge & reach throttling */
  xOmitUrlInTweet: boolean;
  autoTriggerGitHubRender: boolean;
  enableWeeklySummary: boolean;
  enableMonthlySummary: boolean;
  updatedAt: string;
}

export interface SocialChannelCredentialsStatus {
  channel: SocialChannelKey;
  platform: SocialPlatform;
  lang: SocialLanguage;
  configured: boolean;
  missingEnvVars: string[];
}

export interface SocialAutomationStoreData {
  config: SocialAutomationConfig;
  jobs: SocialPostJob[];
  lastPlannedAt: string | null;
  lastProcessedAt: string | null;
  lastRenderDispatchAt: string | null;
}

export const CHANNEL_META: Record<
  SocialChannelKey,
  {
    platform: SocialPlatform;
    lang: SocialLanguage;
    mediaFormat: 'infographic_carousel' | 'video_format_b';
    label: string;
  }
> = {
  instagram_en: {
    platform: 'instagram',
    lang: 'en',
    mediaFormat: 'infographic_carousel',
    label: 'Instagram (EN)',
  },
  tiktok_en: {
    platform: 'tiktok',
    lang: 'en',
    mediaFormat: 'video_format_b',
    label: 'TikTok (EN • Format B Video)',
  },
  x_en: {
    platform: 'x',
    lang: 'en',
    mediaFormat: 'video_format_b',
    label: 'X / Twitter (EN • Format B Video)',
  },
  x_ja: {
    platform: 'x',
    lang: 'ja',
    mediaFormat: 'video_format_b',
    label: 'X / Twitter (JA • 日本語 Format B Video)',
  },
};

export const ALL_WAVE1_CHANNELS: SocialChannelKey[] = [
  'instagram_en',
  'tiktok_en',
  'x_en',
  'x_ja',
];
