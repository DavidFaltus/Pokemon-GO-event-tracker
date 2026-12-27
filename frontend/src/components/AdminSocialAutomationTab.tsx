'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  FlaskConical,
  RefreshCw,
  Send,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Clock,
  Film,
  Image as ImageIcon,
  ExternalLink,
  Zap,
  Calendar,
  CalendarRange,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  X,
  Eye,
} from 'lucide-react';
import { apiFetch } from '../config';
import type { Language } from '../data/translations';
import type { EventData } from './EventCard';
import {
  AdminSocialJobPreviewModal,
  getJobMediaPreviewInfo,
  isSafeMediaUrl,
  type SocialChannelKey,
  type SocialPostJob,
  type SocialWaveKey,
} from './admin/AdminSocialJobPreviewModal';
import './AdminSocialAutomationTab.css';

type SocialAutopostMode = 'dry_run' | 'live' | 'paused';
type QueueSortKey = 'scheduled_asc' | 'scheduled_desc' | 'created_desc' | 'event_asc';
type QueueTimeWindow = 'all' | 'today' | 'next_48h' | 'upcoming' | 'past_due';

interface SocialAutomationConfig {
  mode: SocialAutopostMode;
  enabledChannels: Record<SocialChannelKey, boolean>;
  maxDailyPerChannel: Record<SocialChannelKey, number>;
  tiktokPublishMode: 'inbox' | 'direct';
  xOmitUrlInTweet: boolean;
  autoTriggerGitHubRender: boolean;
  enableWeeklySummary?: boolean;
  enableMonthlySummary?: boolean;
  updatedAt: string;
}

interface ChannelCredStatus {
  channel: SocialChannelKey;
  platform: string;
  lang: string;
  configured: boolean;
  missingEnvVars: string[];
  connectedUsername?: string | null;
  accountId?: string | null;
}

interface SocialStatusPayload {
  config: SocialAutomationConfig;
  credentials: ChannelCredStatus[];
  counts: Record<string, number>;
  lastPlannedAt: string | null;
  lastProcessedAt: string | null;
  lastRenderDispatchAt: string | null;
  githubDispatchConfigured: boolean;
  workerSecretConfigured: boolean;
  jobs: SocialPostJob[];
}

interface AdminSocialAutomationTabProps {
  token: string;
  lang: Language;
  events: EventData[];
  onOpenInInfographicEditor?: (job: SocialPostJob) => void;
}

const CHANNEL_LABELS: Record<SocialChannelKey, string> = {
  instagram_en: 'Instagram (EN • 4:5 Carousel)',
  tiktok_en: 'TikTok (EN • Format B Video)',
  x_en: 'X / Twitter (EN • Format B Video)',
  x_ja: 'X / Twitter (JA • 日本語 Format B Video)',
};

const SOCIAL_UI_COPY: Record<
  Language,
  {
    periodicTitle: string;
    periodicSubtitle: string;
    weeklyTitle: string;
    weeklyDesc: string;
    monthlyTitle: string;
    monthlyDesc: string;
    enqueueWeeklyBtn: string;
    enqueueMonthlyBtn: string;
    waveLabels: Record<SocialWaveKey, string>;
    searchPlaceholder: string;
    sortLabel: string;
    sortOptions: Record<QueueSortKey, string>;
    filterStatus: string;
    filterChannel: string;
    filterWave: string;
    filterTime: string;
    allOption: string;
    statusOptions: Record<string, string>;
    timeOptions: Record<QueueTimeWindow, string>;
    resetFilters: string;
    showingCount: (shown: number, total: number) => string;
    activeFiltersCount: (n: number) => string;
    noFilteredJobs: string;
    eventsCountLabel: (n: number) => string;
    summaryEnqueuedFeedback: (kind: 'weekly' | 'monthly', periodKey: string, count: number, dispatched: boolean) => string;
    previewEditBtn: string;
    mediaMp4Ready: string;
    mediaSlidesReady: (n: number) => string;
    mediaAwaitingRender: string;
    openPreviewTooltip: string;
  }
> = {
  cs: {
    periodicTitle: 'Automatické periodické souhrny (Týdenní & Měsíční)',
    periodicSubtitle: 'Automaticky generuje infografiky a videa na začátku každého týdne (pondělí) a 1. dne v měsíci.',
    weeklyTitle: 'Týdenní souhrn (Pondělí)',
    weeklyDesc: '7denní přehled Po–Ne (IG 4:5 poster + TikTok/X Format B video)',
    monthlyTitle: 'Měsíční souhrn (1. v měsíci)',
    monthlyDesc: 'Víceslidový přehled měsíce (IG carousel + TikTok/X Format B video)',
    enqueueWeeklyBtn: 'Naplánovat týdenní souhrn',
    enqueueMonthlyBtn: 'Naplánovat měsíční souhrn',
    waveLabels: {
      breaking: 'Breaking',
      pre_event: 'Pre-Event',
      weekly_summary: 'Týdenní souhrn',
      monthly_summary: 'Měsíční souhrn',
    },
    searchPlaceholder: 'Hledat podle názvu eventu, ID nebo popisku...',
    sortLabel: 'Řazení:',
    sortOptions: {
      scheduled_asc: 'Nejbližší publikace',
      scheduled_desc: 'Nejpozdější publikace',
      created_desc: 'Nejnověji přidané',
      event_asc: 'Název eventu A–Z',
    },
    filterStatus: 'Stav',
    filterChannel: 'Kanál',
    filterWave: 'Typ / Vlna',
    filterTime: 'Časové okno',
    allOption: 'Vše',
    statusOptions: {
      queued: 'Queued',
      rendering: 'Rendering',
      ready: 'Ready',
      published: 'Published',
      failed: 'Failed',
    },
    timeOptions: {
      all: 'Vše',
      today: 'Dnes',
      next_48h: 'Příštích 48 h',
      upcoming: 'Nadcházející',
      past_due: 'Po termínu',
    },
    resetFilters: 'Resetovat filtry',
    showingCount: (shown, total) => `Zobrazeno ${shown} z ${total} příspěvků`,
    activeFiltersCount: (n) => `${n} aktivní filtr${n === 1 ? '' : n < 5 ? 'y' : 'ů'}`,
    noFilteredJobs: 'Zvoleným filtrům neodpovídá žádný příspěvek.',
    eventsCountLabel: (n) => `${n} eventů`,
    summaryEnqueuedFeedback: (kind, periodKey, count, dispatched) =>
      `${kind === 'weekly' ? 'Týdenní' : 'Měsíční'} souhrn (${periodKey}): naplánováno ${count} jobů (render dispatch: ${dispatched ? 'ANO' : 'NE'}).`,
    previewEditBtn: 'Náhled & Upravit',
    mediaMp4Ready: 'MP4 připraveno',
    mediaSlidesReady: (n) => (n === 1 ? '1 slide PNG' : n < 5 ? `${n} slidy PNG` : `${n} slidů PNG`),
    mediaAwaitingRender: 'Čeká na render',
    openPreviewTooltip: 'Otevřít náhled a upravit příspěvek',
  },
  en: {
    periodicTitle: 'Automated Periodic Summaries (Weekly & Monthly)',
    periodicSubtitle: 'Automatically queues infographics & videos at the start of each week (Monday) and 1st of each month.',
    weeklyTitle: 'Weekly Summary (Monday)',
    weeklyDesc: '7-day Mon–Sun overview (IG 4:5 poster + TikTok/X Format B video)',
    monthlyTitle: 'Monthly Summary (1st of Month)',
    monthlyDesc: 'Multi-slide monthly overview (IG carousel + TikTok/X Format B video)',
    enqueueWeeklyBtn: 'Schedule Weekly Summary',
    enqueueMonthlyBtn: 'Schedule Monthly Summary',
    waveLabels: {
      breaking: 'Breaking',
      pre_event: 'Pre-Event',
      weekly_summary: 'Weekly Summary',
      monthly_summary: 'Monthly Summary',
    },
    searchPlaceholder: 'Search by event name, eventID, or caption...',
    sortLabel: 'Sort:',
    sortOptions: {
      scheduled_asc: 'Soonest first',
      scheduled_desc: 'Latest first',
      created_desc: 'Newly added',
      event_asc: 'Event name A–Z',
    },
    filterStatus: 'Status',
    filterChannel: 'Channel',
    filterWave: 'Wave / Type',
    filterTime: 'Time Window',
    allOption: 'All',
    statusOptions: {
      queued: 'Queued',
      rendering: 'Rendering',
      ready: 'Ready',
      published: 'Published',
      failed: 'Failed',
    },
    timeOptions: {
      all: 'All',
      today: 'Today',
      next_48h: 'Next 48h',
      upcoming: 'Upcoming',
      past_due: 'Past-due',
    },
    resetFilters: 'Reset filters',
    showingCount: (shown, total) => `Showing ${shown} of ${total} posts`,
    activeFiltersCount: (n) => `${n} active filter${n === 1 ? '' : 's'}`,
    noFilteredJobs: 'No queued posts match the current filters.',
    eventsCountLabel: (n) => `${n} events`,
    summaryEnqueuedFeedback: (kind, periodKey, count, dispatched) =>
      `${kind === 'weekly' ? 'Weekly' : 'Monthly'} summary (${periodKey}): enqueued ${count} jobs (render dispatch: ${dispatched ? 'YES' : 'NO'}).`,
    previewEditBtn: 'Preview & Edit',
    mediaMp4Ready: 'MP4 Ready',
    mediaSlidesReady: (n) => `${n} PNG slide${n === 1 ? '' : 's'}`,
    mediaAwaitingRender: 'Awaiting Render',
    openPreviewTooltip: 'Open preview & edit post',
  },
  ja: {
    periodicTitle: '定期まとめ自動投稿（週間・月間）',
    periodicSubtitle: '毎週月曜日と毎月1日にインフォグラフィックとショート動画を自動で予約します。',
    weeklyTitle: '週間まとめ（毎週月曜）',
    weeklyDesc: '月〜日の7日間まとめ（IG 4:5 + TikTok/X Format B動画）',
    monthlyTitle: '月間まとめ（毎月1日）',
    monthlyDesc: 'カテゴリ別スライドまとめ（IGカルーセル + TikTok/X動画）',
    enqueueWeeklyBtn: '週間まとめを予約',
    enqueueMonthlyBtn: '月間まとめを予約',
    waveLabels: {
      breaking: '速報',
      pre_event: '開催前',
      weekly_summary: '週間まとめ',
      monthly_summary: '月間まとめ',
    },
    searchPlaceholder: 'イベント名・ID・キャプションで検索...',
    sortLabel: '並び替え:',
    sortOptions: {
      scheduled_asc: '公開が近い順',
      scheduled_desc: '公開が遅い順',
      created_desc: '新着順',
      event_asc: 'イベント名 A–Z',
    },
    filterStatus: 'ステータス',
    filterChannel: 'チャンネル',
    filterWave: '種類 / ウェーブ',
    filterTime: '期間',
    allOption: 'すべて',
    statusOptions: {
      queued: 'Queued',
      rendering: 'Rendering',
      ready: 'Ready',
      published: 'Published',
      failed: 'Failed',
    },
    timeOptions: {
      all: 'すべて',
      today: '今日',
      next_48h: '48時間以内',
      upcoming: '今後',
      past_due: '期限超過',
    },
    resetFilters: 'フィルターをリセット',
    showingCount: (shown, total) => `${total}件中 ${shown}件を表示`,
    activeFiltersCount: (n) => `適用中フィルター: ${n}`,
    noFilteredJobs: '条件に一致する投稿がありません。',
    eventsCountLabel: (n) => `${n}件`,
    summaryEnqueuedFeedback: (kind, periodKey, count, dispatched) =>
      `${kind === 'weekly' ? '週間' : '月間'}まとめ (${periodKey}): ${count}件を予約しました (レンダー起動: ${dispatched ? 'YES' : 'NO'})。`,
    previewEditBtn: 'プレビュー・編集',
    mediaMp4Ready: 'MP4準備完了',
    mediaSlidesReady: (n) => `PNG ${n}枚`,
    mediaAwaitingRender: 'レンダー待ち',
    openPreviewTooltip: 'プレビューと編集を開く',
  },
  ru: {
    periodicTitle: 'Автоматические сводки (Неделя и Месяц)',
    periodicSubtitle: 'Автоматически ставит в очередь инфографику и видео в понедельник и 1-го числа месяца.',
    weeklyTitle: 'Недельная сводка (Понедельник)',
    weeklyDesc: 'Обзор Пн–Вс (IG 4:5 постер + TikTok/X Format B видео)',
    monthlyTitle: 'Месячная сводка (1-е число)',
    monthlyDesc: 'Слайды по категориям (IG карусель + TikTok/X видео)',
    enqueueWeeklyBtn: 'Запланировать сводку недели',
    enqueueMonthlyBtn: 'Запланировать сводку месяца',
    waveLabels: {
      breaking: 'Срочно',
      pre_event: 'До события',
      weekly_summary: 'Недельная сводка',
      monthly_summary: 'Месячная сводка',
    },
    searchPlaceholder: 'Поиск по названию, eventID или тексту...',
    sortLabel: 'Сортировка:',
    sortOptions: {
      scheduled_asc: 'Ближайшие сначала',
      scheduled_desc: 'Поздние сначала',
      created_desc: 'Недавно добавленные',
      event_asc: 'Название A–Z',
    },
    filterStatus: 'Статус',
    filterChannel: 'Канал',
    filterWave: 'Тип / Волна',
    filterTime: 'Период',
    allOption: 'Все',
    statusOptions: {
      queued: 'Queued',
      rendering: 'Rendering',
      ready: 'Ready',
      published: 'Published',
      failed: 'Failed',
    },
    timeOptions: {
      all: 'Все',
      today: 'Сегодня',
      next_48h: 'Ближайшие 48ч',
      upcoming: 'Предстоящие',
      past_due: 'Просроченные',
    },
    resetFilters: 'Сбросить фильтры',
    showingCount: (shown, total) => `Показано ${shown} из ${total}`,
    activeFiltersCount: (n) => `Активных фильтров: ${n}`,
    noFilteredJobs: 'Нет записей, соответствующих фильтрам.',
    eventsCountLabel: (n) => `${n} соб.`,
    summaryEnqueuedFeedback: (kind, periodKey, count, dispatched) =>
      `${kind === 'weekly' ? 'Недельная' : 'Месячная'} сводка (${periodKey}): добавлено ${count} задач (рендер: ${dispatched ? 'ДА' : 'НЕТ'}).`,
    previewEditBtn: 'Просмотр и правка',
    mediaMp4Ready: 'MP4 готово',
    mediaSlidesReady: (n) => `${n} слайд. PNG`,
    mediaAwaitingRender: 'Ожидает рендера',
    openPreviewTooltip: 'Открыть предпросмотр и редактирование',
  },
};

function getWaveBadgeClass(wave: string): string {
  if (wave === 'weekly_summary') return 'weekly';
  if (wave === 'monthly_summary') return 'monthly';
  if (wave === 'breaking') return 'breaking';
  return 'pre_event';
}

function getWaveLabel(wave: string, ui: (typeof SOCIAL_UI_COPY)[Language]): string {
  if (wave === 'weekly_summary') return ui.waveLabels.weekly_summary;
  if (wave === 'monthly_summary') return ui.waveLabels.monthly_summary;
  if (wave === 'breaking') return ui.waveLabels.breaking;
  if (wave === 'pre_event') return ui.waveLabels.pre_event;
  return wave;
}

export const AdminSocialAutomationTab: React.FC<AdminSocialAutomationTabProps> = ({
  token,
  lang,
  events,
  onOpenInInfographicEditor,
}) => {
  const ui = SOCIAL_UI_COPY[lang] || SOCIAL_UI_COPY.en;

  const [status, setStatus] = useState<SocialStatusPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [selectedWave, setSelectedWave] = useState<'breaking' | 'pre_event'>('pre_event');
  const [igManualToken, setIgManualToken] = useState<string>('');
  const [previewJob, setPreviewJob] = useState<SocialPostJob | null>(null);

  // Queue search, sort & filter state (default: soonest scheduled first)
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<QueueSortKey>('scheduled_asc');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [waveFilter, setWaveFilter] = useState<string>('all');
  const [timeWindowFilter, setTimeWindowFilter] = useState<QueueTimeWindow>('all');

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/social/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load social status');
      setStatus(data);
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Error loading social automation status' });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0].eventID);
    }
  }, [events, selectedEventId]);

  const updateConfig = async (patch: Partial<SocialAutomationConfig>) => {
    setBusyAction('config');
    setNotice(null);
    try {
      const res = await apiFetch('/api/admin/social/config', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Config update failed');
      setNotice({ tone: 'ok', text: lang === 'cs' ? 'Konfigurace uložena.' : 'Configuration saved.' });
      await loadStatus();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Config update error' });
    } finally {
      setBusyAction(null);
    }
  };

  const runAction = async (
    actionKey: string,
    url: string,
    body?: any,
    method: 'POST' | 'DELETE' = 'POST'
  ) => {
    setBusyAction(actionKey);
    setNotice(null);
    try {
      const res = await apiFetch(url, {
        method,
        headers: authHeaders(),
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Action failed');
      setNotice({
        tone: 'ok',
        text:
          data.kind && data.periodKey !== undefined
            ? ui.summaryEnqueuedFeedback(
                data.kind,
                data.periodKey,
                Number(data.enqueuedCount || 0),
                Boolean(data.dispatchedRender)
              )
            : data.enqueuedCount !== undefined
              ? `Naplánováno ${data.enqueuedCount} jobů (render dispatch: ${data.dispatchedRender ? 'ANO' : 'NE'}).`
              : data.processed !== undefined
                ? `Zpracováno ${data.processed} jobů (publikováno: ${data.published}, chyby: ${data.failed}).`
                : lang === 'cs'
                  ? 'Akce úspěšně dokončena.'
                  : 'Action completed.',
      });
      await loadStatus();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Request failed' });
    } finally {
      setBusyAction(null);
    }
  };

  const startOAuthConnect = async (channel: SocialChannelKey) => {
    setBusyAction(`oauth-${channel}`);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/admin/social/oauth/${channel}/start`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Nepodařilo se zahájit OAuth připojení.');
      }
      window.open(data.url, '_blank', 'noopener,noreferrer');
      setNotice({
        tone: 'ok',
        text: `Otevřeno přihlášení pro ${CHANNEL_LABELS[channel]} (Callback URL: ${data.callbackUrl}). Po potvrzení klikni na Obnovit.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Chyba OAuth startu.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleJobUpdated = useCallback((updatedJob: SocialPostJob, feedbackText?: string) => {
    setPreviewJob((prev) => (prev && prev.id === updatedJob.id ? updatedJob : prev));
    setStatus((prev) => {
      if (!prev) return prev;
      const nextJobs = prev.jobs.map((j) => (j.id === updatedJob.id ? updatedJob : j));
      const counts: Record<string, number> = {};
      for (const j of nextJobs) {
        counts[j.status] = (counts[j.status] || 0) + 1;
      }
      return { ...prev, jobs: nextJobs, counts };
    });
    if (feedbackText) {
      setNotice({ tone: 'ok', text: feedbackText });
    }
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count++;
    if (statusFilter !== 'all') count++;
    if (channelFilter !== 'all') count++;
    if (waveFilter !== 'all') count++;
    if (timeWindowFilter !== 'all') count++;
    return count;
  }, [searchQuery, statusFilter, channelFilter, waveFilter, timeWindowFilter]);

  const resetQueueFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setChannelFilter('all');
    setWaveFilter('all');
    setTimeWindowFilter('all');
    setSortBy('scheduled_asc');
  };

  const filteredAndSortedJobs = useMemo(() => {
    const rawJobs = status?.jobs || [];
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const nowMs = now.getTime();
    const next48hMs = nowMs + 48 * 60 * 60 * 1000;

    const filtered = rawJobs.filter((job) => {
      if (statusFilter !== 'all' && job.status !== statusFilter) return false;
      if (channelFilter !== 'all' && job.channel !== channelFilter) return false;
      if (waveFilter !== 'all' && job.wave !== waveFilter) return false;

      if (q) {
        const haystack = [
          job.eventName,
          job.eventID,
          job.copyText,
          job.summaryMeta?.periodKey || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (timeWindowFilter !== 'all') {
        const scheduledDate = new Date(job.scheduledFor);
        const schedMs = scheduledDate.getTime();
        if (Number.isNaN(schedMs)) return false;

        if (timeWindowFilter === 'today') {
          const isSameDay =
            scheduledDate.getFullYear() === now.getFullYear() &&
            scheduledDate.getMonth() === now.getMonth() &&
            scheduledDate.getDate() === now.getDate();
          if (!isSameDay) return false;
        } else if (timeWindowFilter === 'next_48h') {
          if (schedMs < nowMs || schedMs > next48hMs) return false;
        } else if (timeWindowFilter === 'upcoming') {
          if (schedMs < nowMs) return false;
        } else if (timeWindowFilter === 'past_due') {
          if (schedMs >= nowMs || job.status === 'published' || job.status === 'skipped') return false;
        }
      }

      return true;
    });

    const getTimeMs = (val?: string | null) => {
      if (!val) return 0;
      const ms = new Date(val).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };

    return [...filtered].sort((a, b) => {
      if (sortBy === 'scheduled_asc') {
        return getTimeMs(a.scheduledFor) - getTimeMs(b.scheduledFor);
      }
      if (sortBy === 'scheduled_desc') {
        return getTimeMs(b.scheduledFor) - getTimeMs(a.scheduledFor);
      }
      if (sortBy === 'created_desc') {
        const createdDiff =
          getTimeMs(b.createdAt || b.scheduledFor) - getTimeMs(a.createdAt || a.scheduledFor);
        if (createdDiff !== 0) return createdDiff;
        return b.id.localeCompare(a.id);
      }
      return (a.eventName || '').localeCompare(b.eventName || '', lang === 'cs' ? 'cs' : 'en');
    });
  }, [status?.jobs, searchQuery, statusFilter, channelFilter, waveFilter, timeWindowFilter, sortBy, lang]);

  if (loading && !status) {
    return (
      <div className="admin-empty-box">
        {lang === 'cs' ? 'Načítám stav automatizace sociálních sítí...' : 'Loading social automation status...'}
      </div>
    );
  }

  const cfg = status?.config;
  const weeklyEnabled = cfg?.enableWeeklySummary ?? true;
  const monthlyEnabled = cfg?.enableMonthlySummary ?? true;
  const totalJobs = status?.jobs.length || 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <div className={`admin-status-banner ${notice.tone === 'ok' ? 'success' : 'error'}`}>
          {notice.text}
        </div>
      )}

      {/* Mode Switcher & Quick Controls */}
      {cfg && (
        <div
          className="admin-subcard"
          style={{
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {lang === 'cs' ? 'Režim automatického postování (Kill-Switch)' : 'Auto-Post Mode (Kill-Switch)'}
              </h4>
              <p className="admin-panel-subtitle" style={{ margin: '4px 0 0' }}>
                {lang === 'cs'
                  ? 'Dry Run simuluje publikaci bezpečně bez odesílání ven. Live publikuje automaticky přes API.'
                  : 'Dry Run simulates publishing without calling external APIs. Live publishes automatically.'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'dry_run', label: 'Dry Run', icon: FlaskConical, color: '#0ea5e9' },
                  { id: 'live', label: 'LIVE Auto-Post', icon: Play, color: '#16a34a' },
                  { id: 'paused', label: 'Paused', icon: Pause, color: '#dc2626' },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = cfg.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => updateConfig({ mode: m.id })}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${active ? m.color : 'var(--border-color)'}`,
                      background: active ? m.color : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size={14} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Channel Toggles & Credential Status */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', alignItems: 'start' }}>
            {(status?.credentials || []).map((cred) => {
              const enabled = cfg.enabledChannels[cred.channel];
              return (
                <div
                  key={cred.channel}
                  className="admin-social-channel-card"
                  style={{
                    borderColor: enabled ? 'rgba(168, 85, 247, 0.45)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{CHANNEL_LABELS[cred.channel]}</strong>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        updateConfig({
                          enabledChannels: {
                            ...cfg.enabledChannels,
                            [cred.channel]: !enabled,
                          },
                        })
                      }
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: enabled ? '#22c55e' : 'var(--border-color)',
                        color: enabled ? '#052e16' : 'var(--text-secondary)',
                      }}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: cred.configured ? '#16a34a' : '#d97706' }}>
                    {cred.configured ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    <span>
                      {cred.configured
                        ? cred.connectedUsername
                          ? `Připojeno (@${cred.connectedUsername})`
                          : 'API klíče nastaveny'
                        : `Chybí: ${cred.missingEnvVars.join(', ')}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => startOAuthConnect(cred.channel)}
                    className="admin-btn btn-secondary admin-btn-compact"
                    style={{ width: '100%' }}
                  >
                    {cred.configured ? '🔄 Připojit jiný účet / Obnovit OAuth' : '🔗 Připojit na 1 klik (OAuth)'}
                  </button>
                  {cred.channel === 'instagram_en' && (
                    <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                      <input
                        type="password"
                        value={igManualToken}
                        onChange={(e) => setIgManualToken(e.target.value)}
                        placeholder="Nebo vlož Meta token..."
                        className="admin-input"
                        style={{ flex: 1, fontSize: '0.72rem', padding: '4px 8px', minWidth: 0 }}
                      />
                      <button
                        type="button"
                        disabled={!igManualToken.trim() || busyAction !== null}
                        onClick={async () => {
                          await runAction('ig-token', '/api/admin/social/tokens/instagram', {
                            accessToken: igManualToken.trim(),
                          });
                          setIgManualToken('');
                        }}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '8px',
                          border: '1px solid rgba(74, 222, 128, 0.4)',
                          background: 'rgba(34, 197, 94, 0.16)',
                          color: '#86efac',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Uložit
                      </button>
                    </div>
                  )}
                  {cred.channel === 'tiktok_en' && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      {(['inbox', 'direct'] as const).map((ttMode) => (
                        <button
                          key={ttMode}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => updateConfig({ tiktokPublishMode: ttMode })}
                          style={{
                            flex: 1,
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: '1px solid rgba(255,255,255,0.12)',
                            background: cfg.tiktokPublishMode === ttMode ? 'rgba(56, 189, 248, 0.25)' : 'transparent',
                            color: cfg.tiktokPublishMode === ttMode ? '#7dd3fc' : '#94a3b8',
                          }}
                        >
                          {ttMode === 'inbox' ? 'Inbox Drafts' : 'Direct Post'}
                        </button>
                      ))}
                    </div>
                  )}
                  {(cred.channel === 'x_en' || cred.channel === 'x_ja') && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => updateConfig({ xOmitUrlInTweet: !cfg.xOmitUrlInTweet })}
                        style={{
                          flex: 1,
                          padding: '4px 8px',
                          borderRadius: '8px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: '1px solid rgba(255,255,255,0.12)',
                          background: cfg.xOmitUrlInTweet ? 'rgba(34, 197, 94, 0.2)' : 'rgba(250, 204, 21, 0.16)',
                          color: cfg.xOmitUrlInTweet ? '#86efac' : '#fde047',
                        }}
                      >
                        {cfg.xOmitUrlInTweet
                          ? 'Bez URL (~$0.015 • vyšší dosah)'
                          : 'S URL odkazem (~$0.20)'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Periodic Summaries (Weekly & Monthly) Automation & 1-Click Enqueue */}
          <div className="admin-social-summary-panel">
            <div className="admin-social-summary-header">
              <div>
                <h5 className="admin-social-summary-title">
                  <CalendarRange size={16} />
                  <span>{ui.periodicTitle}</span>
                </h5>
                <p className="admin-panel-subtitle" style={{ margin: '3px 0 0' }}>
                  {ui.periodicSubtitle}
                </p>
              </div>
            </div>

            <div className="admin-social-summary-grid">
              <div className={`admin-social-summary-card ${weeklyEnabled ? 'enabled' : ''}`}>
                <div className="admin-social-summary-card-top">
                  <div>
                    <span className="admin-social-summary-card-title">{ui.weeklyTitle}</span>
                    <span className="admin-social-summary-card-desc">{ui.weeklyDesc}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={ui.weeklyTitle}
                    aria-pressed={weeklyEnabled}
                    disabled={busyAction !== null}
                    onClick={() => updateConfig({ enableWeeklySummary: !weeklyEnabled })}
                    className={`admin-social-toggle-pill ${weeklyEnabled ? 'on' : ''}`}
                  >
                    {weeklyEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    runAction('enqueue-weekly', '/api/admin/social/enqueue-summary', { kind: 'weekly' })
                  }
                  className="admin-btn btn-primary admin-btn-compact"
                  style={{ width: '100%' }}
                >
                  <Calendar size={14} />
                  <span>{ui.enqueueWeeklyBtn}</span>
                </button>
              </div>

              <div className={`admin-social-summary-card ${monthlyEnabled ? 'enabled' : ''}`}>
                <div className="admin-social-summary-card-top">
                  <div>
                    <span className="admin-social-summary-card-title">{ui.monthlyTitle}</span>
                    <span className="admin-social-summary-card-desc">{ui.monthlyDesc}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={ui.monthlyTitle}
                    aria-pressed={monthlyEnabled}
                    disabled={busyAction !== null}
                    onClick={() => updateConfig({ enableMonthlySummary: !monthlyEnabled })}
                    className={`admin-social-toggle-pill ${monthlyEnabled ? 'on' : ''}`}
                  >
                    {monthlyEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    runAction('enqueue-monthly', '/api/admin/social/enqueue-summary', { kind: 'monthly' })
                  }
                  className="admin-btn btn-primary admin-btn-compact"
                  style={{ width: '100%' }}
                >
                  <CalendarRange size={14} />
                  <span>{ui.enqueueMonthlyBtn}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('plan', '/api/admin/social/plan', {})}
              className="admin-btn btn-primary admin-btn-compact"
            >
              <Sparkles size={14} />
              <span>{lang === 'cs' ? 'Naskenovat & Naplánovat eventy' : 'Scan & Plan Upcoming Events'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('process', '/api/admin/social/process', {})}
              className="admin-btn btn-success admin-btn-compact"
            >
              <Send size={14} />
              <span>{lang === 'cs' ? 'Zpracovat frontu teď' : 'Process Due Queue Now'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('dispatch', '/api/admin/social/dispatch-render', {})}
              className="admin-btn btn-secondary admin-btn-compact"
            >
              <Zap size={14} />
              <span>{lang === 'cs' ? 'Spustit GH Render Worker' : 'Trigger GH Render Worker'}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={loadStatus}
              className="admin-btn btn-secondary admin-btn-compact"
              style={{ marginLeft: 'auto' }}
            >
              <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
              <span>{lang === 'cs' ? 'Obnovit' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Manual Enqueue Specific Event */}
      <div
        className="admin-subcard"
        style={{
          padding: '16px',
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="admin-select"
          style={{ flex: '1 1 260px', minWidth: '220px' }}
        >
          {events.map((ev) => (
            <option key={ev.eventID} value={ev.eventID}>
              {ev.name} ({ev.eventID})
            </option>
          ))}
        </select>
        <select
          value={selectedWave}
          onChange={(e) => setSelectedWave(e.target.value as 'breaking' | 'pre_event')}
          className="admin-select"
          style={{ width: '175px' }}
        >
          <option value="pre_event">Wave 2 (Pre-Event)</option>
          <option value="breaking">Wave 1 (Breaking)</option>
        </select>
        <button
          type="button"
          disabled={!selectedEventId || busyAction !== null}
          onClick={() =>
            runAction('enqueue', '/api/admin/social/enqueue', {
              eventID: selectedEventId,
              wave: selectedWave,
              bypassQualityGate: true,
            })
          }
          className="admin-btn btn-primary admin-btn-compact"
        >
          {lang === 'cs' ? '+ Zařadit event do fronty (IG + TikTok + X EN/JA)' : '+ Enqueue Event (All Wave 1 Channels)'}
        </button>
      </div>

      {/* Queue List */}
      <div
        className="admin-subcard"
        style={{
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {lang === 'cs' ? `Fronta příspěvků (${totalJobs})` : `Scheduled & Recent Posts (${totalJobs})`}
          </h4>
          {status?.counts && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <span>Queued: <strong style={{ color: 'var(--text-primary)' }}>{status.counts.queued || 0}</strong></span>
              <span>Ready: <strong style={{ color: 'var(--text-primary)' }}>{status.counts.ready || 0}</strong></span>
              <span>Published: <strong style={{ color: '#16a34a' }}>{status.counts.published || 0}</strong></span>
              <span>Failed: <strong style={{ color: '#dc2626' }}>{status.counts.failed || 0}</strong></span>
            </div>
          )}
        </div>

        {/* Search, Sort & Filter Controls */}
        <div className="admin-queue-controls">
          <div className="admin-queue-controls-top">
            <div className="admin-queue-search-wrap">
              <Search size={14} className="admin-queue-search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={ui.searchPlaceholder}
                aria-label={ui.searchPlaceholder}
                className="admin-queue-search-input"
              />
            </div>

            <label className="admin-queue-sort-wrap">
              <ArrowUpDown size={14} />
              <span>{ui.sortLabel}</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as QueueSortKey)}
                aria-label={ui.sortLabel}
                className="admin-select"
                style={{ minWidth: '175px' }}
              >
                <option value="scheduled_asc">{ui.sortOptions.scheduled_asc}</option>
                <option value="scheduled_desc">{ui.sortOptions.scheduled_desc}</option>
                <option value="created_desc">{ui.sortOptions.created_desc}</option>
                <option value="event_asc">{ui.sortOptions.event_asc}</option>
              </select>
            </label>
          </div>

          <div className="admin-queue-filter-grid">
            <label className="admin-queue-filter-group">
              <span className="admin-queue-filter-label">{ui.filterStatus}</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label={ui.filterStatus}
                className="admin-select"
              >
                <option value="all">{ui.allOption}</option>
                {(['queued', 'rendering', 'ready', 'published', 'failed'] as const).map((st) => (
                  <option key={st} value={st}>
                    {ui.statusOptions[st]}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-queue-filter-group">
              <span className="admin-queue-filter-label">{ui.filterChannel}</span>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                aria-label={ui.filterChannel}
                className="admin-select"
              >
                <option value="all">{ui.allOption}</option>
                {(Object.keys(CHANNEL_LABELS) as SocialChannelKey[]).map((ch) => (
                  <option key={ch} value={ch}>
                    {CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-queue-filter-group">
              <span className="admin-queue-filter-label">{ui.filterWave}</span>
              <select
                value={waveFilter}
                onChange={(e) => setWaveFilter(e.target.value)}
                aria-label={ui.filterWave}
                className="admin-select"
              >
                <option value="all">{ui.allOption}</option>
                {(['breaking', 'pre_event', 'weekly_summary', 'monthly_summary'] as const).map((w) => (
                  <option key={w} value={w}>
                    {ui.waveLabels[w]}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-queue-filter-group">
              <span className="admin-queue-filter-label">{ui.filterTime}</span>
              <select
                value={timeWindowFilter}
                onChange={(e) => setTimeWindowFilter(e.target.value as QueueTimeWindow)}
                aria-label={ui.filterTime}
                className="admin-select"
              >
                {(['all', 'today', 'next_48h', 'upcoming', 'past_due'] as const).map((tw) => (
                  <option key={tw} value={tw}>
                    {ui.timeOptions[tw]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="admin-queue-filter-footer">
            <div className="admin-queue-result-count">
              <SlidersHorizontal size={13} />
              <span>{ui.showingCount(filteredAndSortedJobs.length, totalJobs)}</span>
              {activeFilterCount > 0 && (
                <span className="admin-queue-active-filters-pill">
                  {ui.activeFiltersCount(activeFilterCount)}
                </span>
              )}
            </div>

            {(activeFilterCount > 0 || sortBy !== 'scheduled_asc') && (
              <button
                type="button"
                onClick={resetQueueFilters}
                className="admin-queue-reset-btn"
              >
                <X size={13} />
                <span>{ui.resetFilters}</span>
              </button>
            )}
          </div>
        </div>

        {totalJobs === 0 ? (
          <p className="admin-muted-text" style={{ margin: '8px 0' }}>
            {lang === 'cs'
              ? 'Fronta je zatím prázdná. Klikni na „Naskenovat & Naplánovat eventy“ nebo zařaď konkrétní event výše.'
              : 'No jobs queued yet. Click "Scan & Plan Upcoming Events" or enqueue an event above.'}
          </p>
        ) : filteredAndSortedJobs.length === 0 ? (
          <div className="admin-empty-box">
            <span>{ui.noFilteredJobs}</span>
            <button type="button" onClick={resetQueueFilters} className="admin-queue-reset-btn">
              <X size={13} />
              <span>{ui.resetFilters}</span>
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {filteredAndSortedJobs.map((job) => {
              const mediaInfo = getJobMediaPreviewInfo(job);
              const firstThumb = mediaInfo.imageUrls[0] || null;
              return (
                <div
                  key={job.id}
                  className="admin-social-channel-card"
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        className={`admin-pill-badge ${
                          job.status === 'published'
                            ? 'success'
                            : job.status === 'failed'
                              ? 'danger'
                              : job.status === 'ready'
                                ? 'info'
                                : 'warning'
                        }`}
                      >
                        {job.status.toUpperCase()}
                        {job.dryRunSimulated ? ' (DRY)' : ''}
                      </span>
                      <span className={`admin-wave-badge ${getWaveBadgeClass(job.wave)}`}>
                        {(job.wave === 'weekly_summary' || job.wave === 'monthly_summary') && <Calendar size={11} />}
                        <span>{getWaveLabel(job.wave, ui)}</span>
                      </span>
                      {job.summaryMeta?.periodKey && (
                        <span className="admin-summary-meta-pill">
                          {job.summaryMeta.periodKey} • {ui.eventsCountLabel(job.summaryMeta.eventCount)}
                        </span>
                      )}
                      <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{job.eventName}</strong>
                      <span className="admin-muted-text">
                        {CHANNEL_LABELS[job.channel]}
                      </span>
                    </div>

                    <div className="admin-muted-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={13} />
                      <span>{new Date(job.scheduledFor).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US')}</span>
                    </div>
                  </div>

                  <div className="admin-queue-card-body-row">
                    {firstThumb && (
                      <button
                        type="button"
                        className="admin-queue-media-thumb"
                        onClick={() => setPreviewJob(job)}
                        title={ui.openPreviewTooltip}
                        aria-label={`${ui.previewEditBtn}: ${job.eventName}`}
                      >
                        <img src={firstThumb} alt={job.eventName} />
                      </button>
                    )}
                    <p className="admin-social-copy-box" style={{ flex: 1, margin: 0 }}>
                      {job.copyText}
                    </p>
                  </div>

                  {job.lastError && (
                    <div style={{ fontSize: '0.76rem', color: '#dc2626', fontWeight: 600 }}>
                      Chyba: {job.lastError}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div className="admin-muted-text" style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {mediaInfo.videoUrl ? (
                        <span className="admin-media-status-badge ready-video">
                          <Film size={12} />
                          <span>{ui.mediaMp4Ready}</span>
                        </span>
                      ) : mediaInfo.imageUrls.length > 0 ? (
                        <span className="admin-media-status-badge ready-image">
                          <ImageIcon size={12} />
                          <span>{ui.mediaSlidesReady(mediaInfo.imageUrls.length)}</span>
                        </span>
                      ) : (
                        <span className="admin-media-status-badge pending">
                          {mediaInfo.isVideoChannel ? <Film size={12} /> : <ImageIcon size={12} />}
                          <span>{ui.mediaAwaitingRender}</span>
                        </span>
                      )}
                      {isSafeMediaUrl(job.remotePostUrl) && (
                        <a
                          href={job.remotePostUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                        >
                          <span>Otevřít post</span>
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="admin-queue-preview-btn"
                        onClick={() => setPreviewJob(job)}
                        title={ui.openPreviewTooltip}
                      >
                        <Eye size={13} />
                        <span>{ui.previewEditBtn}</span>
                      </button>
                      {job.status !== 'published' && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runAction(`pub-${job.id}`, `/api/admin/social/jobs/${job.id}/publish-now`, {})}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: '1px solid rgba(74, 222, 128, 0.4)',
                            background: 'rgba(34, 197, 94, 0.14)',
                            color: '#16a34a',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Send size={12} />
                          <span>{cfg?.mode === 'dry_run' ? 'Simulovat teď' : 'Publikovat teď'}</span>
                        </button>
                      )}
                      {job.status === 'failed' && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => runAction(`retry-${job.id}`, `/api/admin/social/jobs/${job.id}/retry`, {})}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: '1px solid rgba(56, 189, 248, 0.4)',
                            background: 'rgba(56, 189, 248, 0.14)',
                            color: '#0284c7',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <RotateCcw size={12} />
                          <span>Znovu</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runAction(`del-${job.id}`, `/api/admin/social/jobs/${job.id}`, undefined, 'DELETE')}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '8px',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#dc2626',
                          fontSize: '0.74rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                        title="Smazat z fronty"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewJob && (
        <AdminSocialJobPreviewModal
          job={previewJob}
          token={token}
          lang={lang}
          channelLabel={CHANNEL_LABELS[previewJob.channel] || previewJob.channel}
          waveLabel={getWaveLabel(previewJob.wave, ui)}
          onClose={() => setPreviewJob(null)}
          onJobUpdated={handleJobUpdated}
          onOpenInInfographicEditor={onOpenInInfographicEditor}
        />
      )}
    </div>
  );
};
