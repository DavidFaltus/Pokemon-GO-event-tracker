'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  Upload,
  Save,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Film,
  Image as ImageIcon,
  Calendar,
  Hash,
  Clock,
  FileText,
  Palette,
  Plus,
} from 'lucide-react';
import { apiFetch } from '../../config';
import type { Language } from '../../data/translations';
import './AdminSocialJobPreviewModal.css';

export type SocialChannelKey = 'instagram_en' | 'tiktok_en' | 'x_en' | 'x_ja';
export type SocialWaveKey = 'breaking' | 'pre_event' | 'weekly_summary' | 'monthly_summary';

export interface SocialSummaryMeta {
  kind: 'weekly' | 'monthly';
  periodKey: string;
  referenceDate: string;
  eventCount: number;
  headlineEvents: string[];
}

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
  slideIndex?: number;
  badge: string;
  headline: string;
  subline: string;
  voiceover: string;
  caption: string;
  accent: string;
  sprites: SocialSceneSprite[];
  stats: SocialSceneStat[];
  aiPrompt: string;
  durationSec?: number;
}

export interface SocialPostJob {
  id: string;
  eventID: string;
  eventName: string;
  eventType?: string;
  eventStart?: string | null;
  eventEnd?: string | null;
  channel: SocialChannelKey;
  platform?: 'instagram' | 'tiktok' | 'x';
  lang: string;
  wave: SocialWaveKey | string;
  mediaFormat: string;
  status: string;
  scheduledFor: string;
  createdAt?: string;
  updatedAt?: string;
  copyText: string;
  hashtags?: string[];
  targetUrl: string;
  tiktokTitle?: string;
  videoScenes?: SocialVideoSceneSpec[];
  mediaUrls: string[];
  videoUrl: string | null;
  qualityScore: number;
  attempts: number;
  lastError: string | null;
  remotePostId: string | null;
  remotePostUrl: string | null;
  dryRunSimulated?: boolean;
  summaryMeta?: SocialSummaryMeta;
  publishedAt: string | null;
}

export interface AdminSocialJobPreviewModalProps {
  job: SocialPostJob;
  token: string;
  lang: Language;
  channelLabel: string;
  waveLabel: string;
  onClose: () => void;
  onJobUpdated: (updatedJob: SocialPostJob, feedbackText?: string) => void;
  onOpenInInfographicEditor?: (job: SocialPostJob) => void;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_COUNT = 10;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function isSafeMediaUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return false;
}

export function isMp4Url(url: string): boolean {
  return /\.mp4(\?|#|$)/i.test(url.trim());
}

export function isVideoChannelJob(job: Pick<SocialPostJob, 'mediaFormat' | 'channel'>): boolean {
  return (
    job.mediaFormat === 'video_format_b' ||
    job.channel === 'tiktok_en' ||
    job.channel === 'x_en' ||
    job.channel === 'x_ja'
  );
}

export function getJobMediaPreviewInfo(job: SocialPostJob): {
  isVideoChannel: boolean;
  videoUrl: string | null;
  imageUrls: string[];
} {
  const isVideoChannel = isVideoChannelJob(job);
  const safeUrls = (job.mediaUrls || []).filter(isSafeMediaUrl);
  const explicitVideo = isSafeMediaUrl(job.videoUrl) ? job.videoUrl.trim() : null;
  const mp4FromMediaUrls = safeUrls.find((u) => isMp4Url(u)) || null;
  const fallbackVideoFromChannel =
    !explicitVideo && !mp4FromMediaUrls && isVideoChannel && safeUrls.length > 0
      ? safeUrls[0]
      : null;
  const videoUrl = explicitVideo || mp4FromMediaUrls || fallbackVideoFromChannel;
  const imageUrls = safeUrls.filter((u) => u !== videoUrl && !isMp4Url(u));
  return { isVideoChannel, videoUrl, imageUrls };
}

export function buildLiveInfographicPreviewUrl(job: SocialPostJob, slideIndex: number): string {
  const validLangs = new Set(['en', 'ja', 'cs', 'ru']);
  const safeLang = validLangs.has(job.lang) ? job.lang : 'en';
  const safeSlide = Math.max(0, Math.floor(Number.isFinite(slideIndex) ? slideIndex : 0));
  const params = new URLSearchParams();

  const isSummary =
    job.wave === 'weekly_summary' ||
    job.wave === 'monthly_summary' ||
    Boolean(job.summaryMeta);

  if (isSummary) {
    const mode =
      job.summaryMeta?.kind ||
      (job.wave === 'monthly_summary' ? 'monthly' : 'weekly');
    const rawDate = (job.summaryMeta?.referenceDate || '').trim();
    const safeDate = /^\d{4}-\d{2}(-\d{2})?$/.test(rawDate)
      ? rawDate
      : (() => {
          const d = new Date(job.scheduledFor);
          if (Number.isNaN(d.getTime())) {
            return new Date().toISOString().slice(0, 10);
          }
          return d.toISOString().slice(0, 10);
        })();
    params.set('mode', mode);
    params.set('date', safeDate);
    params.set('lang', safeLang);
    params.set('slide', String(safeSlide));
  } else {
    params.set('event', job.eventID);
    params.set('lang', safeLang);
    params.set('slide', String(safeSlide));
  }

  return `/render/infographic?${params.toString()}`;
}

export function isoToDateTimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function dateTimeLocalToIso(localVal: string): string | null {
  if (!localVal || !localVal.trim()) return null;
  const d = new Date(localVal);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function parseHashtagsInput(raw: string): string[] {
  const parts = raw
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const normalized = part.startsWith('#') ? part : `#${part}`;
    const key = normalized.toLowerCase();
    if (!seen.has(key) && normalized.length > 1) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

const MODAL_I18N: Record<
  Language,
  {
    closeModal: string;
    videoReadyBadge: string;
    carouselReadyBadge: (n: number) => string;
    livePreviewBadge: string;
    openVideo: string;
    openImage: string;
    openLivePreview: string;
    prevSlide: string;
    nextSlide: string;
    slideLabel: (n: number) => string;
    rerenderBtn: string;
    rerenderingBtn: string;
    uploadCustomBtn: string;
    uploadingBtn: string;
    uploadHintVideo: string;
    uploadHintImage: string;
    openInEditorBtn: string;
    publishedReadOnly: string;
    captionLabel: string;
    charsCount: (n: number) => string;
    xLimitWarn: (n: number) => string;
    hashtagsLabel: string;
    hashtagsPlaceholder: string;
    scheduledLabel: string;
    scenesTitle: (n: number) => string;
    addSceneBtn: string;
    sceneLabel: (n: number) => string;
    slideIndexLabel: string;
    headlineLabel: string;
    sublineLabel: string;
    sceneCaptionLabel: string;
    voiceoverLabel: string;
    saveChangesBtn: string;
    saveAndRerenderBtn: string;
    savingBtn: string;
    savedOk: string;
    savedAndRerenderOk: (dispatched: boolean) => string;
    rerenderOk: (dispatched: boolean) => string;
    uploadOk: string;
    invalidScheduleErr: string;
    invalidFileTypeErr: string;
    fileTooLargeErr: (maxMb: number) => string;
    tooManyFilesErr: (maxCount: number) => string;
    saveErrorFallback: string;
    rerenderErrorFallback: string;
    uploadErrorFallback: string;
    noScenesYet: string;
  }
> = {
  cs: {
    closeModal: 'Zavřít náhled',
    videoReadyBadge: 'MP4 video připraveno',
    carouselReadyBadge: (n) => `${n} slidy PNG připraveno`,
    livePreviewBadge: 'Živý náhled před renderem',
    openVideo: 'Otevřít video',
    openImage: 'Otevřít obrázek',
    openLivePreview: 'Otevřít živý náhled',
    prevSlide: 'Předchozí slide',
    nextSlide: 'Další slide',
    slideLabel: (n) => `Slide ${n}`,
    rerenderBtn: 'Znovu vyrenderovat',
    rerenderingBtn: 'Spouštím render...',
    uploadCustomBtn: 'Nahrát vlastní PNG/MP4',
    uploadingBtn: 'Nahrávám média...',
    uploadHintVideo: 'Podporuje MP4 video (max 25 MB). Okamžitě nahradí vyrenderované video.',
    uploadHintImage: 'Podporuje 1–10 obrázků PNG/JPG/WEBP (max 10 MB/soubor) pro carousel.',
    openInEditorBtn: 'Otevřít v editoru infografik',
    publishedReadOnly: 'Tento příspěvek již byl publikován — náhled je jen pro čtení a úpravy jsou zamčené.',
    captionLabel: 'Popisek / Text příspěvku',
    charsCount: (n) => `${n} znaků`,
    xLimitWarn: (n) => `${n} / 280 — překročen limit X!`,
    hashtagsLabel: 'Hashtagy (oddělené mezerou nebo čárkou)',
    hashtagsPlaceholder: '#PokemonGO #PogoEvents #RaidHour',
    scheduledLabel: 'Naplánovaný čas publikace',
    scenesTitle: (n) => `Scény videa (${n})`,
    addSceneBtn: '+ Přidat scénu',
    sceneLabel: (n) => `Scéna ${n}`,
    slideIndexLabel: 'Slide #',
    headlineLabel: 'Nadpis (headline)',
    sublineLabel: 'Podnadpis (subline)',
    sceneCaptionLabel: 'Titulky na obrazovce (caption)',
    voiceoverLabel: 'Hlasový komentář / TTS (voiceover)',
    saveChangesBtn: 'Uložit změny',
    saveAndRerenderBtn: 'Uložit & Znovu vyrenderovat',
    savingBtn: 'Ukládám...',
    savedOk: 'Změny uloženy bez ztráty vyrenderovaných médií.',
    savedAndRerenderOk: (dispatched) =>
      `Změny uloženy a zařazeno k novému renderu (GH dispatch: ${dispatched ? 'ANO' : 'NE'}).`,
    rerenderOk: (dispatched) =>
      `Job vrácen do fronty k přerenderování (GH dispatch: ${dispatched ? 'ANO' : 'NE'}).`,
    uploadOk: 'Vlastní média úspěšně nahrána a nastavena jako Ready.',
    invalidScheduleErr: 'Neplatný datum/čas publikace.',
    invalidFileTypeErr: 'Nepodporovaný typ souboru. Použij PNG/JPG/WEBP pro IG nebo MP4 pro video kanály.',
    fileTooLargeErr: (maxMb) => `Soubor je příliš velký (maximum je ${maxMb} MB).`,
    tooManyFilesErr: (maxCount) => `Lze nahrát maximálně ${maxCount} souborů najednou.`,
    saveErrorFallback: 'Nepodařilo se uložit změny příspěvku.',
    rerenderErrorFallback: 'Nepodařilo se spustit přerenderování.',
    uploadErrorFallback: 'Nahrání vlastních médií selhalo.',
    noScenesYet: 'Zatím bez definovaných scén. Klikni na „+ Přidat scénu“ nebo spusť přerenderování.',
  },
  en: {
    closeModal: 'Close preview',
    videoReadyBadge: 'MP4 Video Ready',
    carouselReadyBadge: (n) => `${n} PNG slides ready`,
    livePreviewBadge: 'Live Pre-Render Preview',
    openVideo: 'Open Video',
    openImage: 'Open Image',
    openLivePreview: 'Open Live Preview',
    prevSlide: 'Previous slide',
    nextSlide: 'Next slide',
    slideLabel: (n) => `Slide ${n}`,
    rerenderBtn: 'Re-render',
    rerenderingBtn: 'Triggering render...',
    uploadCustomBtn: 'Upload Custom PNG/MP4',
    uploadingBtn: 'Uploading media...',
    uploadHintVideo: 'Supports MP4 video (max 25 MB). Replaces the rendered video immediately.',
    uploadHintImage: 'Supports 1–10 PNG/JPG/WEBP images (max 10 MB each) for carousel.',
    openInEditorBtn: 'Open in Infographic Editor',
    publishedReadOnly: 'This post has already been published — editing is locked (read-only).',
    captionLabel: 'Caption / Post Text',
    charsCount: (n) => `${n} chars`,
    xLimitWarn: (n) => `${n} / 280 — exceeds X limit!`,
    hashtagsLabel: 'Hashtags (space or comma separated)',
    hashtagsPlaceholder: '#PokemonGO #PogoEvents #RaidHour',
    scheduledLabel: 'Scheduled Publish Time',
    scenesTitle: (n) => `Video Scenes (${n})`,
    addSceneBtn: '+ Add Scene',
    sceneLabel: (n) => `Scene ${n}`,
    slideIndexLabel: 'Slide #',
    headlineLabel: 'Headline',
    sublineLabel: 'Subline',
    sceneCaptionLabel: 'On-screen Caption',
    voiceoverLabel: 'Voiceover / TTS Script',
    saveChangesBtn: 'Save Changes',
    saveAndRerenderBtn: 'Save & Re-render',
    savingBtn: 'Saving...',
    savedOk: 'Changes saved without discarding rendered media.',
    savedAndRerenderOk: (dispatched) =>
      `Changes saved & queued for fresh render (GH dispatch: ${dispatched ? 'YES' : 'NO'}).`,
    rerenderOk: (dispatched) =>
      `Job re-queued for rendering (GH dispatch: ${dispatched ? 'YES' : 'NO'}).`,
    uploadOk: 'Custom media uploaded and marked Ready.',
    invalidScheduleErr: 'Invalid scheduled publish date/time.',
    invalidFileTypeErr: 'Unsupported file type. Use PNG/JPG/WEBP for IG or MP4 for video channels.',
    fileTooLargeErr: (maxMb) => `File exceeds the ${maxMb} MB limit.`,
    tooManyFilesErr: (maxCount) => `You can upload at most ${maxCount} files at once.`,
    saveErrorFallback: 'Failed to save job changes.',
    rerenderErrorFallback: 'Failed to trigger re-render.',
    uploadErrorFallback: 'Failed to upload custom media.',
    noScenesYet: 'No video scenes defined yet. Click "+ Add Scene" or re-render.',
  },
  ja: {
    closeModal: 'プレビューを閉じる',
    videoReadyBadge: 'MP4動画準備完了',
    carouselReadyBadge: (n) => `PNG ${n}枚 準備完了`,
    livePreviewBadge: 'レンダー前ライブプレビュー',
    openVideo: '動画を開く',
    openImage: '画像を開く',
    openLivePreview: 'ライブプレビューを開く',
    prevSlide: '前のスライド',
    nextSlide: '次のスライド',
    slideLabel: (n) => `スライド ${n}`,
    rerenderBtn: '再レンダリング',
    rerenderingBtn: 'レンダリング起動中...',
    uploadCustomBtn: 'カスタムPNG/MP4をアップロード',
    uploadingBtn: 'アップロード中...',
    uploadHintVideo: 'MP4動画対応（最大25MB）。動画を即時差し替えます。',
    uploadHintImage: 'PNG/JPG/WEBP（最大10枚・各10MBまで）対応。',
    openInEditorBtn: 'インフォグラフィック編集で開く',
    publishedReadOnly: 'この投稿は公開済みのため編集はロックされています（閲覧専用）。',
    captionLabel: 'キャプション / 投稿本文',
    charsCount: (n) => `${n}文字`,
    xLimitWarn: (n) => `${n} / 280 — Xの文字数制限超過！`,
    hashtagsLabel: 'ハッシュタグ（スペースまたはカンマ区切り）',
    hashtagsPlaceholder: '#ポケモンGO #PokemonGO',
    scheduledLabel: '公開予定日時',
    scenesTitle: (n) => `動画シーン (${n})`,
    addSceneBtn: '+ シーンを追加',
    sceneLabel: (n) => `シーン ${n}`,
    slideIndexLabel: 'スライド #',
    headlineLabel: '見出し (headline)',
    sublineLabel: 'サブ見出し (subline)',
    sceneCaptionLabel: '画面字幕 (caption)',
    voiceoverLabel: 'ナレーション / TTS (voiceover)',
    saveChangesBtn: '変更を保存',
    saveAndRerenderBtn: '保存して再レンダリング',
    savingBtn: '保存中...',
    savedOk: 'メディアを維持したまま変更を保存しました。',
    savedAndRerenderOk: (dispatched) =>
      `保存して再レンダリングを予約しました (GH起動: ${dispatched ? 'YES' : 'NO'})。`,
    rerenderOk: (dispatched) =>
      `再レンダリングをキューに戻しました (GH起動: ${dispatched ? 'YES' : 'NO'})。`,
    uploadOk: 'カスタムメディアをアップロードしてReadyに更新しました。',
    invalidScheduleErr: '公開予定日時が無効です。',
    invalidFileTypeErr: '未対応のファイル形式です（IGはPNG/JPG/WEBP、動画チャンネルはMP4）。',
    fileTooLargeErr: (maxMb) => `ファイルサイズが上限（${maxMb} MB）を超えています。`,
    tooManyFilesErr: (maxCount) => `一度にアップロードできるのは最大${maxCount}ファイルです。`,
    saveErrorFallback: '変更の保存に失敗しました。',
    rerenderErrorFallback: '再レンダリングの開始に失敗しました。',
    uploadErrorFallback: 'メディアのアップロードに失敗しました。',
    noScenesYet: 'シーンがまだ設定されていません。',
  },
  ru: {
    closeModal: 'Закрыть предпросмотр',
    videoReadyBadge: 'MP4 видео готово',
    carouselReadyBadge: (n) => `Готово ${n} слайдов PNG`,
    livePreviewBadge: 'Живой предпросмотр до рендера',
    openVideo: 'Открыть видео',
    openImage: 'Открыть изображение',
    openLivePreview: 'Открыть живой предпросмотр',
    prevSlide: 'Предыдущий слайд',
    nextSlide: 'Следующий слайд',
    slideLabel: (n) => `Слайд ${n}`,
    rerenderBtn: 'Перерендерить',
    rerenderingBtn: 'Запуск рендера...',
    uploadCustomBtn: 'Загрузить свой PNG/MP4',
    uploadingBtn: 'Загрузка медиа...',
    uploadHintVideo: 'Поддерживается MP4 (до 25 МБ). Сразу заменяет видео.',
    uploadHintImage: 'Поддерживается 1–10 PNG/JPG/WEBP (до 10 МБ каждый) для карусели.',
    openInEditorBtn: 'Открыть в редакторе инфографики',
    publishedReadOnly: 'Пост уже опубликован — редактирование заблокировано (только просмотр).',
    captionLabel: 'Подпись / Текст публикации',
    charsCount: (n) => `${n} симв.`,
    xLimitWarn: (n) => `${n} / 280 — превышен лимит X!`,
    hashtagsLabel: 'Хештеги (через пробел или запятую)',
    hashtagsPlaceholder: '#PokemonGO #PogoEvents',
    scheduledLabel: 'Запланированное время публикации',
    scenesTitle: (n) => `Сцены видео (${n})`,
    addSceneBtn: '+ Добавить сцену',
    sceneLabel: (n) => `Сцена ${n}`,
    slideIndexLabel: 'Слайд #',
    headlineLabel: 'Заголовок (headline)',
    sublineLabel: 'Подзаголовок (subline)',
    sceneCaptionLabel: 'Субтитры на экране (caption)',
    voiceoverLabel: 'Озвучка / TTS (voiceover)',
    saveChangesBtn: 'Сохранить изменения',
    saveAndRerenderBtn: 'Сохранить и перерендерить',
    savingBtn: 'Сохранение...',
    savedOk: 'Изменения сохранены без сброса готовых медиа.',
    savedAndRerenderOk: (dispatched) =>
      `Изменения сохранены, запущен новый рендер (GH dispatch: ${dispatched ? 'ДА' : 'НЕТ'}).`,
    rerenderOk: (dispatched) =>
      `Задача возвращена в очередь рендера (GH dispatch: ${dispatched ? 'ДА' : 'НЕТ'}).`,
    uploadOk: 'Пользовательские медиа загружены, статус Ready.',
    invalidScheduleErr: 'Некорректная дата/время публикации.',
    invalidFileTypeErr: 'Неподдерживаемый формат файла. Используйте PNG/JPG/WEBP или MP4.',
    fileTooLargeErr: (maxMb) => `Файл превышает лимит ${maxMb} МБ.`,
    tooManyFilesErr: (maxCount) => `Можно загрузить максимум ${maxCount} файлов за раз.`,
    saveErrorFallback: 'Не удалось сохранить изменения.',
    rerenderErrorFallback: 'Не удалось запустить рендер.',
    uploadErrorFallback: 'Ошибка загрузки медиа.',
    noScenesYet: 'Сцены видео пока не заданы.',
  },
};

export const AdminSocialJobPreviewModal: React.FC<AdminSocialJobPreviewModalProps> = ({
  job: initialJob,
  token,
  lang,
  channelLabel,
  waveLabel,
  onClose,
  onJobUpdated,
  onOpenInInfographicEditor,
}) => {
  const t = MODAL_I18N[lang] || MODAL_I18N.en;

  const [job, setJob] = useState<SocialPostJob>(initialJob);
  const [copyText, setCopyText] = useState<string>(initialJob.copyText || '');
  const [hashtagsRaw, setHashtagsRaw] = useState<string>((initialJob.hashtags || []).join(' '));
  const [scheduledLocal, setScheduledLocal] = useState<string>(isoToDateTimeLocal(initialJob.scheduledFor));
  const [videoScenes, setVideoScenes] = useState<SocialVideoSceneSpec[]>(
    Array.isArray(initialJob.videoScenes) ? initialJob.videoScenes.map((s) => ({ ...s })) : []
  );
  const [expandedScenes, setExpandedScenes] = useState<Record<number, boolean>>({ 0: true });

  const [activeImageSlide, setActiveImageSlide] = useState<number>(0);
  const [liveIframeSlide, setLiveIframeSlide] = useState<number>(0);
  const [iframeScale, setIframeScale] = useState<number>(360 / 1080);

  const [busyMode, setBusyMode] = useState<'save' | 'save_rerender' | 'rerender' | 'upload' | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const iframeWrapRef = useRef<HTMLDivElement | null>(null);

  // Sync if a different job is opened
  useEffect(() => {
    setJob(initialJob);
    setCopyText(initialJob.copyText || '');
    setHashtagsRaw((initialJob.hashtags || []).join(' '));
    setScheduledLocal(isoToDateTimeLocal(initialJob.scheduledFor));
    setVideoScenes(
      Array.isArray(initialJob.videoScenes) ? initialJob.videoScenes.map((s) => ({ ...s })) : []
    );
    setExpandedScenes({ 0: true });
    setActiveImageSlide(0);
    setLiveIframeSlide(0);
    setFeedback(null);
  }, [initialJob.id]);

  // Escape key close handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const mediaInfo = useMemo(() => getJobMediaPreviewInfo(job), [job]);
  const isPublished = job.status === 'published';
  const isXChannel = job.channel === 'x_en' || job.channel === 'x_ja';
  const showScenesEditor = videoScenes.length > 0 || mediaInfo.isVideoChannel;

  // Keep activeImageSlide within bounds when media updates
  useEffect(() => {
    if (activeImageSlide >= mediaInfo.imageUrls.length && mediaInfo.imageUrls.length > 0) {
      setActiveImageSlide(0);
    }
  }, [mediaInfo.imageUrls.length, activeImageSlide]);

  // Dynamically scale 1080x1350 iframe to fit preview container cleanly
  useEffect(() => {
    const el = iframeWrapRef.current;
    if (!el) return;
    const updateScale = () => {
      const width = el.clientWidth || 360;
      if (width > 50) {
        setIframeScale(width / 1080);
      }
    };
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [mediaInfo.videoUrl, mediaInfo.imageUrls.length]);

  const parsedHashtags = useMemo(() => parseHashtagsInput(hashtagsRaw), [hashtagsRaw]);
  const livePreviewUrl = useMemo(
    () => buildLiveInfographicPreviewUrl(job, liveIframeSlide),
    [job, liveIframeSlide]
  );

  const authHeaders = () => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  });

  const handleSave = async (rerender: boolean) => {
    if (isPublished || busyMode !== null) return;
    const isoScheduled = dateTimeLocalToIso(scheduledLocal);
    if (!isoScheduled) {
      setFeedback({ tone: 'err', text: t.invalidScheduleErr });
      return;
    }

    setBusyMode(rerender ? 'save_rerender' : 'save');
    setFeedback(null);

    try {
      const payload: Record<string, any> = {
        text: copyText,
        copyText,
        hashtags: parsedHashtags,
        scheduledFor: isoScheduled,
        rerender,
      };
      if (showScenesEditor && videoScenes.length > 0) {
        payload.videoScenes = videoScenes;
      }

      const res = await apiFetch(`/api/admin/social/jobs/${encodeURIComponent(job.id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t.saveErrorFallback);
      }

      const updated: SocialPostJob = data.job || {
        ...job,
        copyText,
        hashtags: parsedHashtags,
        scheduledFor: isoScheduled,
        ...(showScenesEditor ? { videoScenes } : {}),
        ...(rerender ? { status: 'queued', mediaUrls: [], videoUrl: null, lastError: null } : {}),
      };
      setJob(updated);
      const msg = rerender
        ? t.savedAndRerenderOk(Boolean(data.dispatchedRender))
        : t.savedOk;
      setFeedback({ tone: 'ok', text: msg });
      onJobUpdated(updated, msg);
    } catch (err: any) {
      setFeedback({ tone: 'err', text: err?.message || t.saveErrorFallback });
    } finally {
      setBusyMode(null);
    }
  };

  const handleRerender = async () => {
    if (isPublished || busyMode !== null) return;
    setBusyMode('rerender');
    setFeedback(null);

    try {
      const res = await apiFetch(
        `/api/admin/social/jobs/${encodeURIComponent(job.id)}/rerender`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ dispatch: true }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t.rerenderErrorFallback);
      }

      const updated: SocialPostJob = data.job || {
        ...job,
        status: 'queued',
        mediaUrls: [],
        videoUrl: null,
        lastError: null,
      };
      setJob(updated);
      setActiveImageSlide(0);
      const msg = t.rerenderOk(Boolean(data.dispatchedRender));
      setFeedback({ tone: 'ok', text: msg });
      onJobUpdated(updated, msg);
    } catch (err: any) {
      setFeedback({ tone: 'err', text: err?.message || t.rerenderErrorFallback });
    } finally {
      setBusyMode(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || isPublished || busyMode !== null) return;

    const files = Array.from(fileList);
    e.target.value = '';

    const expectVideo = mediaInfo.isVideoChannel;
    if (expectVideo && files.length > 1) {
      setFeedback({ tone: 'err', text: t.tooManyFilesErr(1) });
      return;
    }
    if (!expectVideo && files.length > MAX_IMAGE_COUNT) {
      setFeedback({ tone: 'err', text: t.tooManyFilesErr(MAX_IMAGE_COUNT) });
      return;
    }

    for (const file of files) {
      const mime = (file.type || '').toLowerCase();
      const lowerName = file.name.toLowerCase();
      if (expectVideo) {
        const isMp4 = mime === 'video/mp4' || lowerName.endsWith('.mp4');
        if (!isMp4) {
          setFeedback({ tone: 'err', text: t.invalidFileTypeErr });
          return;
        }
        if (file.size > MAX_VIDEO_BYTES) {
          setFeedback({ tone: 'err', text: t.fileTooLargeErr(25) });
          return;
        }
      } else {
        const isImg =
          ALLOWED_IMAGE_MIMES.has(mime) ||
          /\.(png|jpe?g|webp)$/i.test(lowerName);
        if (!isImg) {
          setFeedback({ tone: 'err', text: t.invalidFileTypeErr });
          return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
          setFeedback({ tone: 'err', text: t.fileTooLargeErr(10) });
          return;
        }
      }
    }

    setBusyMode('upload');
    setFeedback(null);

    try {
      const encodedFiles = await Promise.all(
        files.map(async (file) => {
          const mime =
            file.type ||
            (file.name.toLowerCase().endsWith('.mp4')
              ? 'video/mp4'
              : file.name.toLowerCase().endsWith('.webp')
                ? 'image/webp'
                : file.name.toLowerCase().endsWith('.jpg') || file.name.toLowerCase().endsWith('.jpeg')
                  ? 'image/jpeg'
                  : 'image/png');
          const dataBase64 = await readFileAsBase64(file);
          return {
            filename: file.name,
            mimeType: mime,
            dataBase64,
          };
        })
      );

      const res = await apiFetch(
        `/api/admin/social/jobs/${encodeURIComponent(job.id)}/upload-media`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ files: encodedFiles, replace: true }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t.uploadErrorFallback);
      }

      if (data.job) {
        setJob(data.job);
        setActiveImageSlide(0);
        onJobUpdated(data.job, t.uploadOk);
      }
      setFeedback({ tone: 'ok', text: t.uploadOk });
    } catch (err: any) {
      setFeedback({ tone: 'err', text: err?.message || t.uploadErrorFallback });
    } finally {
      setBusyMode(null);
    }
  };

  const updateSceneField = <K extends keyof SocialVideoSceneSpec>(
    index: number,
    field: K,
    value: SocialVideoSceneSpec[K]
  ) => {
    setVideoScenes((prev) =>
      prev.map((scene, i) => (i === index ? { ...scene, [field]: value } : scene))
    );
  };

  const addEmptyScene = () => {
    const nextIdx = videoScenes.length;
    setVideoScenes((prev) => [
      ...prev,
      {
        id: `scene-${nextIdx + 1}`,
        slideIndex: nextIdx,
        badge: `SCENE ${nextIdx + 1}`,
        headline: job.eventName || '',
        subline: '',
        voiceover: '',
        caption: '',
        accent: '#a855f7',
        sprites: [],
        stats: [],
        aiPrompt: '',
      },
    ]);
    setExpandedScenes((prev) => ({ ...prev, [nextIdx]: true }));
  };

  const toggleScene = (idx: number) => {
    setExpandedScenes((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const hasVideo = Boolean(mediaInfo.videoUrl);
  const hasImages = !hasVideo && mediaInfo.imageUrls.length > 0;
  const activeImageUrl = hasImages
    ? mediaInfo.imageUrls[Math.min(activeImageSlide, mediaInfo.imageUrls.length - 1)]
    : null;

  return (
    <div
      className="social-job-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="social-job-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="social-job-modal-title"
      >
        {/* Header */}
        <div className="social-job-modal-header">
          <div className="social-job-modal-header-main">
            <div className="social-job-modal-badges">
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
              <span className={`admin-wave-badge ${job.wave === 'weekly_summary' ? 'weekly' : job.wave === 'monthly_summary' ? 'monthly' : job.wave === 'breaking' ? 'breaking' : 'pre_event'}`}>
                {waveLabel}
              </span>
              {job.summaryMeta?.periodKey && (
                <span className="admin-summary-meta-pill">
                  <Calendar size={11} />
                  <span>{job.summaryMeta.periodKey}</span>
                </span>
              )}
            </div>
            <h3 id="social-job-modal-title" className="social-job-modal-title">
              {job.eventName}
            </h3>
            <div className="social-job-modal-subtitle">
              <span>{channelLabel}</span>
              <span>•</span>
              <span>ID: {job.eventID}</span>
            </div>
          </div>

          <button
            type="button"
            className="social-job-modal-close-btn"
            onClick={onClose}
            aria-label={t.closeModal}
            title={t.closeModal}
          >
            <X size={18} />
          </button>
        </div>

        {/* 2-Column Responsive Body */}
        <div className="social-job-modal-body">
          {/* LEFT COLUMN: Visual Media Preview */}
          <div className="social-job-preview-col">
            {hasVideo && mediaInfo.videoUrl ? (
              <>
                <div className="social-job-preview-stage aspect-video">
                  <span className="social-preview-overlay-badge">
                    <Film size={12} />
                    <span>{t.videoReadyBadge}</span>
                  </span>
                  <video
                    key={mediaInfo.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    src={mediaInfo.videoUrl}
                    className="social-preview-video"
                  />
                </div>
                <div className="social-preview-nav-bar">
                  <span className="social-preview-slide-counter">MP4</span>
                  <a
                    href={mediaInfo.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="social-preview-direct-link"
                  >
                    <span>{t.openVideo}</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              </>
            ) : hasImages && activeImageUrl ? (
              <>
                <div className="social-job-preview-stage aspect-4-5">
                  <span className="social-preview-overlay-badge">
                    <ImageIcon size={12} />
                    <span>{t.carouselReadyBadge(mediaInfo.imageUrls.length)}</span>
                  </span>
                  <img
                    src={activeImageUrl}
                    alt={`${job.eventName} — ${activeImageSlide + 1}/${mediaInfo.imageUrls.length}`}
                    className="social-preview-image"
                  />
                </div>

                <div className="social-preview-nav-bar">
                  <div className="social-preview-nav-controls">
                    <button
                      type="button"
                      className="social-preview-nav-btn"
                      onClick={() =>
                        setActiveImageSlide((prev) =>
                          prev <= 0 ? mediaInfo.imageUrls.length - 1 : prev - 1
                        )
                      }
                      disabled={mediaInfo.imageUrls.length <= 1}
                      aria-label={t.prevSlide}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="social-preview-slide-counter">
                      {activeImageSlide + 1} / {mediaInfo.imageUrls.length}
                    </span>
                    <button
                      type="button"
                      className="social-preview-nav-btn"
                      onClick={() =>
                        setActiveImageSlide((prev) =>
                          prev >= mediaInfo.imageUrls.length - 1 ? 0 : prev + 1
                        )
                      }
                      disabled={mediaInfo.imageUrls.length <= 1}
                      aria-label={t.nextSlide}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <a
                    href={activeImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="social-preview-direct-link"
                  >
                    <span>{t.openImage}</span>
                    <ExternalLink size={13} />
                  </a>
                </div>

                {mediaInfo.imageUrls.length > 1 && (
                  <div className="social-preview-thumbs">
                    {mediaInfo.imageUrls.map((url, idx) => (
                      <button
                        key={`${url}-${idx}`}
                        type="button"
                        className={`social-preview-thumb-btn ${idx === activeImageSlide ? 'active' : ''}`}
                        onClick={() => setActiveImageSlide(idx)}
                        aria-label={`${t.slideLabel(idx + 1)}`}
                      >
                        <img src={url} alt={`${t.slideLabel(idx + 1)}`} />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="social-job-preview-stage aspect-4-5">
                  <span className="social-preview-overlay-badge">
                    <Sparkles size={12} />
                    <span>{t.livePreviewBadge}</span>
                  </span>
                  <div className="social-preview-iframe-wrap" ref={iframeWrapRef}>
                    <iframe
                      key={livePreviewUrl}
                      src={livePreviewUrl}
                      title={`${job.eventName} — ${t.livePreviewBadge}`}
                      className="social-preview-iframe"
                      style={{ transform: `scale(${iframeScale})` }}
                    />
                  </div>
                </div>

                <div className="social-preview-nav-bar">
                  <div className="social-preview-nav-controls">
                    <button
                      type="button"
                      className="social-preview-nav-btn"
                      onClick={() => setLiveIframeSlide((prev) => Math.max(0, prev - 1))}
                      disabled={liveIframeSlide <= 0}
                      aria-label={t.prevSlide}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="social-preview-slide-counter">
                      {t.slideLabel(liveIframeSlide + 1)}
                    </span>
                    <button
                      type="button"
                      className="social-preview-nav-btn"
                      onClick={() => setLiveIframeSlide((prev) => Math.min(9, prev + 1))}
                      disabled={liveIframeSlide >= 9}
                      aria-label={t.nextSlide}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <a
                    href={livePreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="social-preview-direct-link"
                  >
                    <span>{t.openLivePreview}</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              </>
            )}

            {/* Media Action Bar */}
            <div className="social-preview-action-bar">
              <div className="social-preview-action-row">
                <button
                  type="button"
                  className="admin-btn btn-secondary admin-btn-compact"
                  disabled={isPublished || busyMode !== null}
                  onClick={handleRerender}
                >
                  <RefreshCw size={14} className={busyMode === 'rerender' ? 'spin-icon' : ''} />
                  <span>{busyMode === 'rerender' ? t.rerenderingBtn : t.rerenderBtn}</span>
                </button>

                <button
                  type="button"
                  className="admin-btn btn-secondary admin-btn-compact"
                  disabled={isPublished || busyMode !== null}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>{busyMode === 'upload' ? t.uploadingBtn : t.uploadCustomBtn}</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  data-testid="social-job-media-file-input"
                  accept={
                    mediaInfo.isVideoChannel
                      ? '.mp4,video/mp4'
                      : '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp'
                  }
                  multiple={!mediaInfo.isVideoChannel}
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </div>

              {onOpenInInfographicEditor && (
                <button
                  type="button"
                  className="admin-btn btn-primary admin-btn-compact"
                  onClick={() => {
                    onOpenInInfographicEditor(job);
                    onClose();
                  }}
                >
                  <Palette size={14} />
                  <span>{t.openInEditorBtn}</span>
                </button>
              )}

              <p className="social-preview-upload-hint">
                {mediaInfo.isVideoChannel ? t.uploadHintVideo : t.uploadHintImage}
              </p>
            </div>
          </div>

          {/* RIGHT COLUMN: Edit Content & Schedule */}
          <div className="social-job-edit-col">
            {isPublished && (
              <div className="social-job-published-banner" role="status">
                <Lock size={15} />
                <span>{t.publishedReadOnly}</span>
              </div>
            )}

            {feedback && (
              <div className={`social-job-notice ${feedback.tone}`} role="status">
                {feedback.tone === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Caption / Text */}
            <div className="social-job-field">
              <div className="social-job-field-header">
                <label htmlFor="social-job-caption-input" className="social-job-field-label">
                  <FileText size={14} />
                  <span>{t.captionLabel}</span>
                </label>
                <span
                  className={`social-job-char-count ${isXChannel && copyText.length > 280 ? 'warn' : ''}`}
                >
                  {isXChannel && copyText.length > 280
                    ? t.xLimitWarn(copyText.length)
                    : isXChannel
                      ? `${copyText.length} / 280`
                      : t.charsCount(copyText.length)}
                </span>
              </div>
              <textarea
                id="social-job-caption-input"
                className="social-job-textarea"
                value={copyText}
                onChange={(e) => setCopyText(e.target.value)}
                disabled={isPublished || busyMode !== null}
                rows={5}
              />
            </div>

            {/* Hashtags & Scheduled Time */}
            <div className="social-job-two-col">
              <div className="social-job-field">
                <label htmlFor="social-job-hashtags-input" className="social-job-field-label">
                  <Hash size={14} />
                  <span>{t.hashtagsLabel}</span>
                </label>
                <input
                  id="social-job-hashtags-input"
                  type="text"
                  className="social-job-input"
                  value={hashtagsRaw}
                  onChange={(e) => setHashtagsRaw(e.target.value)}
                  placeholder={t.hashtagsPlaceholder}
                  disabled={isPublished || busyMode !== null}
                />
                {parsedHashtags.length > 0 && (
                  <div className="social-job-hashtag-chips">
                    {parsedHashtags.map((tag) => (
                      <span key={tag} className="social-job-hashtag-chip">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="social-job-field">
                <label htmlFor="social-job-scheduled-input" className="social-job-field-label">
                  <Clock size={14} />
                  <span>{t.scheduledLabel}</span>
                </label>
                <input
                  id="social-job-scheduled-input"
                  type="datetime-local"
                  className="social-job-input"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                  disabled={isPublished || busyMode !== null}
                />
              </div>
            </div>

            {/* Video Scenes Editor */}
            {showScenesEditor && (
              <div className="social-scenes-section">
                <div className="social-scenes-header">
                  <h4 className="social-scenes-title">
                    <Film size={15} />
                    <span>{t.scenesTitle(videoScenes.length)}</span>
                  </h4>
                  {!isPublished && (
                    <button
                      type="button"
                      className="admin-btn btn-secondary admin-btn-compact"
                      style={{ flex: 'none' }}
                      disabled={busyMode !== null}
                      onClick={addEmptyScene}
                    >
                      <Plus size={13} />
                      <span>{t.addSceneBtn}</span>
                    </button>
                  )}
                </div>

                {videoScenes.length === 0 ? (
                  <p className="social-preview-upload-hint">{t.noScenesYet}</p>
                ) : (
                  <div className="social-scenes-list">
                    {videoScenes.map((scene, idx) => {
                      const isOpen = Boolean(expandedScenes[idx]);
                      return (
                        <div key={scene.id || `scene-${idx}`} className="social-scene-card">
                          <button
                            type="button"
                            className="social-scene-card-toggle"
                            onClick={() => toggleScene(idx)}
                            aria-expanded={isOpen}
                          >
                            <span className="social-scene-card-summary">
                              <span className="social-scene-index-pill">
                                {t.sceneLabel(idx + 1)}
                              </span>
                              <span>{scene.headline || scene.badge || `#${idx + 1}`}</span>
                            </span>
                            {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </button>

                          {isOpen && (
                            <div className="social-scene-card-body">
                              <div className="social-scene-grid-top">
                                <div>
                                  <label
                                    htmlFor={`scene-slide-${idx}`}
                                    className="social-scene-mini-label"
                                  >
                                    {t.slideIndexLabel}
                                  </label>
                                  <input
                                    id={`scene-slide-${idx}`}
                                    type="number"
                                    min={0}
                                    max={20}
                                    className="social-job-input"
                                    value={scene.slideIndex ?? ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateSceneField(
                                        idx,
                                        'slideIndex',
                                        val === '' ? undefined : Math.max(0, parseInt(val, 10) || 0)
                                      );
                                    }}
                                    disabled={isPublished || busyMode !== null}
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor={`scene-headline-${idx}`}
                                    className="social-scene-mini-label"
                                  >
                                    {t.headlineLabel}
                                  </label>
                                  <input
                                    id={`scene-headline-${idx}`}
                                    type="text"
                                    className="social-job-input"
                                    value={scene.headline || ''}
                                    onChange={(e) =>
                                      updateSceneField(idx, 'headline', e.target.value)
                                    }
                                    disabled={isPublished || busyMode !== null}
                                  />
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor={`scene-subline-${idx}`}
                                  className="social-scene-mini-label"
                                >
                                  {t.sublineLabel}
                                </label>
                                <input
                                  id={`scene-subline-${idx}`}
                                  type="text"
                                  className="social-job-input"
                                  value={scene.subline || ''}
                                  onChange={(e) => updateSceneField(idx, 'subline', e.target.value)}
                                  disabled={isPublished || busyMode !== null}
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`scene-caption-${idx}`}
                                  className="social-scene-mini-label"
                                >
                                  {t.sceneCaptionLabel}
                                </label>
                                <input
                                  id={`scene-caption-${idx}`}
                                  type="text"
                                  className="social-job-input"
                                  value={scene.caption || ''}
                                  onChange={(e) => updateSceneField(idx, 'caption', e.target.value)}
                                  disabled={isPublished || busyMode !== null}
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`scene-voiceover-${idx}`}
                                  className="social-scene-mini-label"
                                >
                                  {t.voiceoverLabel}
                                </label>
                                <textarea
                                  id={`scene-voiceover-${idx}`}
                                  className="social-job-textarea"
                                  style={{ minHeight: '64px' }}
                                  rows={2}
                                  value={scene.voiceover || ''}
                                  onChange={(e) =>
                                    updateSceneField(idx, 'voiceover', e.target.value)
                                  }
                                  disabled={isPublished || busyMode !== null}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Save Buttons */}
            {!isPublished && (
              <div className="social-job-modal-footer">
                <button
                  type="button"
                  className="admin-btn btn-secondary"
                  style={{ flex: '0 1 auto' }}
                  disabled={busyMode !== null}
                  onClick={() => handleSave(false)}
                >
                  <Save size={15} />
                  <span>{busyMode === 'save' ? t.savingBtn : t.saveChangesBtn}</span>
                </button>
                <button
                  type="button"
                  className="admin-btn btn-primary"
                  style={{ flex: '0 1 auto' }}
                  disabled={busyMode !== null}
                  onClick={() => handleSave(true)}
                >
                  <RefreshCw
                    size={15}
                    className={busyMode === 'save_rerender' ? 'spin-icon' : ''}
                  />
                  <span>
                    {busyMode === 'save_rerender' ? t.savingBtn : t.saveAndRerenderBtn}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
