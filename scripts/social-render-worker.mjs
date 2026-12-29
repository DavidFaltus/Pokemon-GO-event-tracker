#!/usr/bin/env node
/**
 * PoGo Events Tracker — Automated Social Media Render Worker
 *
 * Polls pending social jobs from the backend, renders:
 *   1) 1080x1350 Infographic Carousels (Instagram EN, X EN, X JA) from /render/infographic
 *   2) 1080x1920 Format B Real-Infographic Videos (TikTok EN / X EN / X JA) using:
 *        - Real 1080x1350 captured event & summary infographics from /render/infographic
 *          (cached in-run & reused seamlessly between IG carousels and Format B videos,
 *           with blurred dark-tinted poster backdrops — 0 Gemini image API calls)
 *        - Scene-to-slide synchronization (`scene.slideIndex` clamped or distributed across slides)
 *        - Consolidated 1-call-per-video TTS across multi-model Gemini cascade
 *          (gemini-3.8-flash-lite-tts -> gemini-3.8-flash-tts ->
 *           gemini-3.1-flash-tts-preview -> gemini-2.5-flash-preview-tts ->
 *           gemini-2.5-pro-preview-tts) with RPM pacing, 429 failover,
 *          zero-quota edge-tts fallback, and graceful BGM-only caption fallback
 *        - Lyria instrumental BGM (cached once per worker run + sidechain ducking)
 *        - FFmpeg (gentle 1.00 -> 1.035 Ken Burns motion + silence-aligned xfade transitions)
 * and uploads finished assets to backend -> public GCS bucket.
 *
 * Required env vars:
 *   BACKEND_URL             e.g. https://pogo-tracker-backend-xxx.a.run.app
 *   SOCIAL_WORKER_SECRET    shared secret matching backend SOCIAL_WORKER_SECRET / CRON_SECRET
 * Optional:
 *   GEMINI_API_KEY          recommended for Gemini TTS & Lyria BGM
 *   GEMINI_TTS_MODELS       comma-separated TTS model priority override
 *   GEMINI_TTS_RPM_SPACING_MS per-model minimum spacing in ms (default: 21000)
 *   GEMINI_BGM_MODELS       comma-separated Lyria BGM model priority override
 *   EDGE_TTS_BIN            optional path to edge-tts CLI binary
 *   SITE_URL                defaults to https://pogoevents.app
 *   CHROME_PATH             auto-detected (Chrome / Chromium / Edge)
 *   FFMPEG_PATH             defaults to `ffmpeg`
 *   MAX_JOBS_PER_RUN        defaults to 6
 */

import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { pathToFileURL } from 'url';
import {
  DEFAULT_GEMINI_BGM_MODELS,
  DEFAULT_GEMINI_TTS_MODELS,
  DEFAULT_TTS_RPM_SPACING_MS,
  EDGE_TTS_VOICES,
  GEMINI_V1BETA_BASE,
  classifyGeminiError,
  computeSceneDurations,
  computeXfadeClipDurations,
  createGeminiTtsManager,
  getWavDurationSec,
  parseModelList,
  parseSilenceMidpointsFromFfmpegOutput,
  pcmToWav,
} from './social-tts-utils.mjs';

const BACKEND_URL = (process.env.BACKEND_URL || '').replace(/\/+$/, '');
const SITE_URL = (process.env.SITE_URL || 'https://pogoevents.app').replace(/\/+$/, '');
const WORKER_SECRET = (process.env.SOCIAL_WORKER_SECRET || process.env.CRON_SECRET || '').trim();
const CRON_SECRET = (process.env.CRON_SECRET || WORKER_SECRET).trim();
const GEMINI_KEY = (process.env.GEMINI_API_KEY || '').trim();
const FFMPEG_BIN = (process.env.FFMPEG_PATH || 'ffmpeg').trim();
const EDGE_TTS_BIN = (process.env.EDGE_TTS_BIN || '').trim();
const MAX_JOBS_PER_RUN = Math.max(1, parseInt(process.env.MAX_JOBS_PER_RUN || '6', 10) || 6);
const GEMINI_BASE = `${GEMINI_V1BETA_BASE}/models`;

const GEMINI_TTS_MODELS = parseModelList(process.env.GEMINI_TTS_MODELS, DEFAULT_GEMINI_TTS_MODELS);
const GEMINI_BGM_MODELS = parseModelList(process.env.GEMINI_BGM_MODELS, DEFAULT_GEMINI_BGM_MODELS);
const parsedRpmSpacing = Number.parseInt(process.env.GEMINI_TTS_RPM_SPACING_MS ?? '', 10);
const TTS_RPM_SPACING_MS =
  Number.isFinite(parsedRpmSpacing) && parsedRpmSpacing >= 0
    ? parsedRpmSpacing
    : DEFAULT_TTS_RPM_SPACING_MS;

export function resolveChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'google-chrome';
}

const CHROME_BIN = resolveChromeBinary();

async function callGeminiGenerateContent(model, body, apiKey = GEMINI_KEY) {
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured');
    err.status = 403;
    err.classified = { kind: 'model_unavailable', retryDelayMs: 0, message: err.message };
    throw err;
  }
  const res = await fetch(`${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = text;
  }
  if (!res.ok) {
    const err = new Error(`Gemini ${model} error (${res.status}): ${String(text).slice(0, 400)}`);
    err.status = res.status;
    err.payload = json;
    err.classified = classifyGeminiError(res.status, json);
    throw err;
  }
  return json;
}

/**
 * Free zero-quota neural TTS fallback via Python `edge-tts` CLI.
 * Produces a 24kHz mono 16-bit PCM WAV so downstream silence-detection and
 * FFmpeg mixing work identically to Gemini TTS.
 */
export async function synthesizeWithEdgeTts(script, lang = 'en', outWavPath, ffmpegBin = FFMPEG_BIN) {
  const voices = EDGE_TTS_VOICES[lang === 'ja' ? 'ja' : 'en'] || EDGE_TTS_VOICES.en;
  const cmdCandidates = [];
  if (EDGE_TTS_BIN) {
    cmdCandidates.push({ bin: EDGE_TTS_BIN, prefixArgs: [] });
  } else {
    cmdCandidates.push({ bin: 'edge-tts', prefixArgs: [] });
    cmdCandidates.push({ bin: 'python3', prefixArgs: ['-m', 'edge_tts'] });
    cmdCandidates.push({ bin: 'python', prefixArgs: ['-m', 'edge_tts'] });
  }

  const tmpDir = path.dirname(outWavPath);
  const txtPath = path.join(tmpDir, `edge-tts-${crypto.randomBytes(4).toString('hex')}.txt`);
  const mp3Path = path.join(tmpDir, `edge-tts-${crypto.randomBytes(4).toString('hex')}.mp3`);
  fs.writeFileSync(txtPath, script, 'utf8');

  let lastErr = 'edge-tts binary not available';
  try {
    for (const candidate of cmdCandidates) {
      let binaryMissing = false;
      for (const voice of voices) {
        const res = spawnSync(
          candidate.bin,
          [
            ...candidate.prefixArgs,
            '--voice',
            voice,
            '--rate=+8%',
            '--file',
            txtPath,
            '--write-media',
            mp3Path,
          ],
          { stdio: 'pipe', timeout: 45_000 }
        );

        if (res.error && res.error.code === 'ENOENT') {
          binaryMissing = true;
          lastErr = `${candidate.bin} not found`;
          break;
        }
        if (res.status === 0 && fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 500) {
          execFileSync(
            ffmpegBin,
            ['-y', '-i', mp3Path, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', outWavPath],
            { stdio: 'pipe', timeout: 30_000 }
          );
          const wavBuffer = fs.readFileSync(outWavPath);
          return { wavPath: outWavPath, wavBuffer, voice };
        }
        const stderr = (res.stderr || '').toString('utf8').trim();
        lastErr = `${candidate.bin} (${voice}) exited ${res.status}: ${stderr.slice(0, 180)}`;
        if (/No module named edge_tts/i.test(stderr)) {
          binaryMissing = true;
          break;
        }
      }
      if (!binaryMissing) {
        // Binary existed and ran, but all voices failed (e.g. network blocked)
        break;
      }
    }
    throw new Error(lastErr);
  } finally {
    try { fs.rmSync(txtPath, { force: true }); } catch {}
    try { fs.rmSync(mp3Path, { force: true }); } catch {}
  }
}

export function detectSilenceMidpoints(wavPath, ffmpegBin = FFMPEG_BIN) {
  try {
    const res = spawnSync(
      ffmpegBin,
      ['-i', wavPath, '-af', 'silencedetect=noise=-32dB:d=0.18', '-f', 'null', '-'],
      { stdio: ['ignore', 'ignore', 'pipe'], timeout: 20_000 }
    );
    const stderr = (res.stderr || '').toString('utf8');
    return parseSilenceMidpointsFromFfmpegOutput(stderr);
  } catch {
    return [];
  }
}

export async function generateLyriaBgm(runState, { apiKey = GEMINI_KEY, bgmModels = GEMINI_BGM_MODELS } = {}) {
  if (runState.sharedBgmPath && fs.existsSync(runState.sharedBgmPath)) {
    return runState.sharedBgmPath;
  }
  if (runState.bgmAttempted || !apiKey) {
    return null;
  }
  runState.bgmAttempted = true;

  const prompt =
    'Instrumental only, no vocals, no singing, no lyrics. Upbeat modern futuristic gaming electronic pop background music for a 30-second mobile game event showcase, 124 BPM, sparkling synth arpeggios, crisp light electronic beat, warm sub bass, clean mix suitable under a voiceover.';

  for (const model of bgmModels) {
    if (runState.exhaustedBgmModels.has(model)) continue;
    try {
      const resp = await callGeminiGenerateContent(
        model,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'] },
        },
        apiKey
      );
      const part = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part) continue;
      const mime = part.inlineData.mimeType || '';
      const raw = Buffer.from(part.inlineData.data, 'base64');
      const isPcm = mime.includes('pcm') || mime.includes('L16');
      const ext = isPcm || mime.includes('wav') ? '.wav' : '.mp3';
      const outBuf = isPcm
        ? pcmToWav(raw, parseInt((mime.match(/rate=(\d+)/) || [])[1] || '48000', 10), 2, 16)
        : raw;
      const bgmPath = path.join(runState.runTempDir, `bgm-${model}${ext}`);
      fs.writeFileSync(bgmPath, outBuf);
      runState.sharedBgmPath = bgmPath;
      console.log(`[Render][BGM] Generated shared run BGM via ${model} (reused across all video jobs)`);
      return bgmPath;
    } catch (err) {
      const kind = err?.classified?.kind || 'transient';
      if (kind === 'quota_daily' || kind === 'model_unavailable') {
        runState.exhaustedBgmModels.add(model);
      }
      console.warn(`[Render][BGM] ${model} failed (${kind}): ${err.message.slice(0, 180)}`);
    }
  }

  return null;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getSummaryJobKind(job) {
  const waveOrTrigger = String(job?.wave || job?.trigger || '').trim().toLowerCase();
  if (waveOrTrigger === 'weekly_summary' || job?.summaryMeta?.kind === 'weekly') return 'weekly';
  if (waveOrTrigger === 'monthly_summary' || job?.summaryMeta?.kind === 'monthly') return 'monthly';
  return null;
}

export function resolveSummaryReferenceDate(job) {
  const ref = job?.summaryMeta?.referenceDate;
  if (typeof ref === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(ref.trim())) {
    return ref.trim();
  }
  const fallbackDate = job?.scheduledFor ? new Date(job.scheduledFor) : new Date();
  if (!Number.isNaN(fallbackDate.getTime())) {
    return fallbackDate.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export function buildInfographicRenderUrl(job, slide = 0, siteUrl = SITE_URL) {
  const cleanSiteUrl = String(siteUrl || SITE_URL).replace(/\/+$/, '');
  const lang = job?.lang === 'ja' ? 'ja' : 'en';
  const summaryKind = getSummaryJobKind(job);
  if (summaryKind) {
    const refDate = resolveSummaryReferenceDate(job);
    return `${cleanSiteUrl}/render/infographic?mode=${encodeURIComponent(summaryKind)}&date=${encodeURIComponent(refDate)}&lang=${encodeURIComponent(lang)}&slide=${slide}`;
  }
  return `${cleanSiteUrl}/render/infographic?event=${encodeURIComponent(job.eventID)}&lang=${encodeURIComponent(lang)}&slide=${slide}`;
}

export function resolveSafeAssetSlug(job) {
  const summaryKind = getSummaryJobKind(job);
  const raw =
    job?.eventID ||
    (summaryKind
      ? `${summaryKind}-summary-${job?.summaryMeta?.periodKey || resolveSummaryReferenceDate(job)}`
      : job?.id || 'social-asset');
  return String(raw).replace(/[^a-zA-Z0-9._-]+/g, '-');
}

export function getInfographicCacheKey(job) {
  const summaryKind = getSummaryJobKind(job);
  const lang = job?.lang === 'ja' ? 'ja' : 'en';
  if (summaryKind) {
    const period = job?.summaryMeta?.periodKey || resolveSummaryReferenceDate(job);
    return `${summaryKind}:${period}:${lang}`;
  }
  return `event:${job?.eventID || job?.id || 'unknown'}:${lang}`;
}

/**
 * Extract the real infographic slide count from a dumped DOM snapshot of /render/infographic.
 * Checks all `data-slide-count="<N>"` attributes (canvas + poster) and returns the highest valid integer.
 */
export function parseSlideCountFromHtml(html) {
  const text = String(html || '');
  const matches = [...text.matchAll(/data-slide-count=["'](\d+)["']/gi)];
  if (matches.length === 0) return null;
  let maxCount = 0;
  for (const m of matches) {
    const count = parseInt(m[1], 10);
    if (Number.isFinite(count) && count >= 1 && count > maxCount) {
      maxCount = count;
    }
  }
  return maxCount >= 1 ? maxCount : null;
}

/**
 * Map a single video scene to its matching real infographic slide index (`0 .. totalSlides - 1`).
 * - Always returns `0` when only 1 slide is available.
 * - Uses explicit non-negative integer `scene.slideIndex` clamped to `0 .. totalSlides - 1`.
 * - Otherwise distributes scenes cleanly and monotonically across `0 .. totalSlides - 1`.
 */
export function resolveSceneSlideIndex(scene, sceneIdx, totalScenes, totalSlides) {
  const safeSlides = Math.max(1, Number.isFinite(totalSlides) ? Math.floor(totalSlides) : 1);
  if (safeSlides <= 1) return 0;

  const rawExplicit = scene?.slideIndex;
  if (typeof rawExplicit === 'number' && Number.isInteger(rawExplicit) && rawExplicit >= 0) {
    return Math.min(safeSlides - 1, rawExplicit);
  }

  const safeTotalScenes = Math.max(1, Number.isFinite(totalScenes) ? Math.floor(totalScenes) : 1);
  const safeSceneIdx = Math.max(
    0,
    Math.min(safeTotalScenes - 1, Number.isFinite(sceneIdx) ? Math.floor(sceneIdx) : 0)
  );
  return Math.min(safeSlides - 1, Math.floor((safeSceneIdx * safeSlides) / safeTotalScenes));
}

export function resolveSceneSlideIndices(scenes, totalSlides) {
  const list = Array.isArray(scenes) ? scenes : [];
  return list.map((scene, idx) => resolveSceneSlideIndex(scene, idx, list.length, totalSlides));
}

export function resolveFormatBTopBadge(job, lang = 'en') {
  const summaryKind = getSummaryJobKind(job);
  const isJa = lang === 'ja';
  if (summaryKind === 'weekly') {
    return isJa ? '週間まとめ' : 'WEEKLY SUMMARY';
  }
  if (summaryKind === 'monthly') {
    return isJa ? '月間まとめ' : 'MONTHLY SUMMARY';
  }
  return isJa ? 'イベントガイド' : 'EVENT GUIDE';
}

/**
 * Build the 1080x1920 Format B scene HTML wrapping the REAL captured 1080x1350
 * infographic poster inside a sleek dark glassmorphic 9:16 layout:
 *  - Full-bleed blurred dark-tinted backdrop derived from the actual infographic itself (0 image API calls)
 *  - Top strip (~155px TikTok/Reels safe zone): progress bar + localized category badge + brand pill
 *  - Center hero (1000x1250px, exact 4:5 aspect ratio): crisp real infographic PNG with neon glow & 0 clipping
 *  - Bottom subtitle strip (~256px above TikTok/Reels bottom safe zone): high-contrast synced caption
 */
export function buildFormatBSlideHtml(
  scene,
  {
    infographicDataUri = '',
    sceneIndex = 0,
    totalScenes = 1,
    slideIndex = 0,
    totalSlides = 1,
    topBadge = '',
    lang = 'en',
  } = {}
) {
  const isJa = lang === 'ja';
  const safeTotalScenes = Math.max(1, totalScenes);
  const safeTotalSlides = Math.max(1, totalSlides);
  const accent = /^#[0-9a-fA-F]{6}$/.test(scene?.accent || '') ? scene.accent : '#a855f7';

  const progressDots = Array.from({ length: safeTotalScenes }, (_, i) =>
    `<div class="pbar ${i === sceneIndex ? 'active' : i < sceneIndex ? 'done' : ''}"></div>`
  ).join('');

  const resolvedTopBadge = String(topBadge || (isJa ? 'イベントガイド' : 'EVENT GUIDE')).trim();
  const slidePillHtml =
    safeTotalSlides > 1
      ? `<div class="slide-pill">${isJa ? `スライド ${slideIndex + 1}/${safeTotalSlides}` : `SLIDE ${slideIndex + 1}/${safeTotalSlides}`}</div>`
      : '';

  const captionText = String(scene?.caption || scene?.headline || scene?.voiceover || '').trim();
  const rawSceneBadge = String(scene?.badge || '').trim();
  const showKicker =
    rawSceneBadge.length > 0 &&
    rawSceneBadge.toLowerCase() !== resolvedTopBadge.toLowerCase();

  const bgLayerHtml = infographicDataUri
    ? `<div class="bg-poster-blur"></div>`
    : `<div class="bg-fallback"></div>`;

  const fontLink = isJa
    ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@500;700;900&display=block" />'
    : '';
  const fontStack = isJa
    ? "'Noto Sans CJK JP', 'Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Meiryo', 'Noto Color Emoji', system-ui, sans-serif"
    : "'Outfit', 'Inter', 'Segoe UI', 'Noto Color Emoji', system-ui, -apple-system, sans-serif";

  const posterHtml = infographicDataUri
    ? `<img class="poster-img" src="${infographicDataUri}" alt="${escapeHtml(scene?.headline || resolvedTopBadge)}" />`
    : `<div class="poster-placeholder">${escapeHtml(scene?.headline || resolvedTopBadge)}</div>`;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}"><head><meta charset="utf-8" />${fontLink}<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    font-family: ${fontStack};
    background: #060709;
    color: #f8fafc;
    position: relative;
  }
  .bg-poster-blur {
    position: absolute;
    inset: -64px;
    background-image: url("${infographicDataUri}");
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
    filter: blur(44px) saturate(1.25) brightness(0.38);
    transform: scale(1.12);
  }
  .bg-fallback {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(circle at 22% 18%, ${accent}48 0%, transparent 50%),
      radial-gradient(circle at 80% 74%, rgba(168, 85, 247, 0.36) 0%, transparent 52%),
      linear-gradient(160deg, #0b1022 0%, #060709 55%, #120924 100%);
  }
  .bg-scrim {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(circle at 50% 44%, ${accent}22 0%, transparent 56%),
      linear-gradient(180deg, rgba(6, 7, 12, 0.80) 0%, rgba(6, 7, 12, 0.34) 20%, rgba(6, 7, 12, 0.32) 74%, rgba(6, 7, 12, 0.90) 100%);
  }
  .frame {
    position: relative;
    z-index: 2;
    width: 1080px;
    height: 1920px;
    padding: 84px 40px 256px 40px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .top-strip {
    width: 1000px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .progress-row {
    display: flex;
    gap: 10px;
    width: 100%;
  }
  .pbar {
    flex: 1;
    height: 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.22);
  }
  .pbar.done {
    background: rgba(255, 255, 255, 0.72);
  }
  .pbar.active {
    background: ${accent};
    box-shadow: 0 0 16px ${accent};
  }
  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    height: 50px;
  }
  .header-left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .category-badge {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 22px;
    border-radius: 999px;
    background: rgba(15, 18, 32, 0.86);
    border: 2px solid ${accent}aa;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), 0 0 18px ${accent}33;
    font-size: 23px;
    font-weight: 900;
    letter-spacing: 0.06em;
    color: #ffffff;
    white-space: nowrap;
  }
  .badge-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: ${accent};
    box-shadow: 0 0 12px ${accent};
    flex-shrink: 0;
  }
  .slide-pill {
    display: inline-flex;
    align-items: center;
    padding: 9px 18px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    border: 1.5px solid rgba(255, 255, 255, 0.24);
    font-size: 21px;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: #e2e8f0;
    white-space: nowrap;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 10px 22px;
    border-radius: 999px;
    background: rgba(15, 18, 32, 0.86);
    border: 2px solid rgba(168, 85, 247, 0.62);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    font-size: 23px;
    font-weight: 850;
    letter-spacing: 0.05em;
    color: #e9d5ff;
    white-space: nowrap;
  }
  .poster-stage {
    margin-top: 22px;
    flex-shrink: 0;
    width: 1000px;
    height: 1250px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .poster-card {
    width: 1000px;
    height: 1250px;
    border-radius: 28px;
    overflow: hidden;
    background: #0a0c14;
    border: 2px solid rgba(255, 255, 255, 0.18);
    box-shadow:
      0 28px 72px rgba(0, 0, 0, 0.82),
      0 0 0 1px rgba(168, 85, 247, 0.28),
      0 0 42px ${accent}38;
    position: relative;
  }
  .poster-img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    background: #0a0c14;
  }
  .poster-placeholder {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 48px;
    text-align: center;
    font-size: 56px;
    font-weight: 900;
    color: #f8fafc;
  }
  .caption-dock {
    width: 1000px;
    flex: 1;
    margin-top: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
  }
  .caption-card {
    width: 100%;
    padding: 20px 30px;
    border-radius: 26px;
    background: rgba(7, 9, 18, 0.92);
    border: 2.5px solid ${accent};
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.76), 0 0 24px ${accent}36;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .caption-kicker {
    display: inline-block;
    padding: 4px 14px;
    border-radius: 999px;
    background: ${accent}28;
    border: 1px solid ${accent}88;
    font-size: 19px;
    font-weight: 900;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #f8fafc;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .caption-text {
    font-size: ${isJa ? '33px' : '36px'};
    font-weight: 900;
    line-height: ${isJa ? '1.34' : '1.25'};
    color: #ffffff;
    text-shadow: 0 3px 12px rgba(0, 0, 0, 0.65);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    word-break: ${isJa ? 'auto-phrase' : 'normal'};
    overflow-wrap: anywhere;
  }
</style></head>
<body>
  ${bgLayerHtml}
  <div class="bg-scrim"></div>
  <div class="frame">
    <div class="top-strip">
      <div class="progress-row">${progressDots}</div>
      <div class="header-row">
        <div class="header-left">
          <div class="category-badge"><span class="badge-dot"></span>${escapeHtml(resolvedTopBadge)}</div>
          ${slidePillHtml}
        </div>
        <div class="brand-pill">⚡ POGOEVENTS.APP</div>
      </div>
    </div>
    <div class="poster-stage">
      <div class="poster-card">${posterHtml}</div>
    </div>
    <div class="caption-dock">
      <div class="caption-card">
        ${showKicker ? `<div class="caption-kicker">${escapeHtml(rawSceneBadge)}</div>` : ''}
        <div class="caption-text">${escapeHtml(captionText)}</div>
      </div>
    </div>
  </div>
</body></html>`;
}

export function detectSlideCountWithChrome(url, waitMs = 9000, chromeBin = CHROME_BIN, lang = 'en') {
  try {
    const args = [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--window-size=1080,1350',
      ...(lang === 'ja' ? ['--lang=ja-JP'] : []),
      `--virtual-time-budget=${waitMs}`,
      '--dump-dom',
      url,
    ];
    const dom = execFileSync(chromeBin, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000,
      maxBuffer: 15 * 1024 * 1024,
    }).toString('utf8');
    if (/data-error=["']true["']/i.test(dom)) {
      console.warn(`[Render][Infographic] Render page reported data-error="true" for ${url}`);
    }
    if (/data-ready=["']false["']/i.test(dom)) {
      console.warn(`[Render][Infographic] Render page still had data-ready="false" during slide probe for ${url}`);
    }
    return parseSlideCountFromHtml(dom);
  } catch (err) {
    console.warn(`[Render][Infographic] Could not inspect data-slide-count via --dump-dom:`, err.message);
  }
  return null;
}

export function screenshotUrlWithChrome(
  url,
  outPngPath,
  width,
  height,
  waitMs = 4500,
  chromeBin = CHROME_BIN,
  lang = 'en'
) {
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    '--force-device-scale-factor=1',
    ...(lang === 'ja' ? ['--lang=ja-JP'] : []),
    `--virtual-time-budget=${waitMs}`,
    `--screenshot=${outPngPath}`,
    url,
  ];
  execFileSync(chromeBin, args, { stdio: 'pipe', timeout: 60_000 });
}

/**
 * Capture ALL unique 1080x1350 infographic slides for an event, weekly summary, or monthly summary
 * from /render/infographic and cache them in `runState.sharedInfographicSlides` so both
 * Instagram carousels AND Format B 9:16 videos reuse the exact same real infographic PNGs.
 */
export async function captureInfographicSlides(
  job,
  runState,
  {
    siteUrl = SITE_URL,
    chromeBin = CHROME_BIN,
    waitMs = 9000,
    maxSlidesCap = 10,
    minPngBytes = 15_000,
    outDir = null,
    detectSlideCountFn = detectSlideCountWithChrome,
    screenshotFn = screenshotUrlWithChrome,
    logger = console,
  } = {}
) {
  const cacheKey = getInfographicCacheKey(job);
  const cached = runState?.sharedInfographicSlides?.get(cacheKey);
  if (Array.isArray(cached) && cached.length > 0 && cached.every((p) => fs.existsSync(p))) {
    logger.log?.(`[Render][Infographic] Reused ${cached.length} cached slide(s) for ${cacheKey}`);
    return cached;
  }

  const summaryKind = getSummaryJobKind(job);
  const lang = job?.lang === 'ja' ? 'ja' : 'en';
  const probeUrl = buildInfographicRenderUrl(job, 0, siteUrl);
  const detected = detectSlideCountFn(probeUrl, waitMs, chromeBin, lang);
  const fallbackMax = summaryKind === 'monthly' ? 4 : summaryKind === 'weekly' ? 4 : 3;
  const targetSlides = Math.max(1, Math.min(maxSlidesCap, detected || fallbackMax));

  logger.log?.(
    `[Render][Infographic] Slide probe for ${cacheKey}: target=${targetSlides} (detected=${detected ?? 'fallback'})`
  );

  const storageDir = outDir || runState?.runTempDir || os.tmpdir();
  fs.mkdirSync(storageDir, { recursive: true });
  const safeSlug = resolveSafeAssetSlug(job);
  const capturedPaths = [];
  const seenHashes = new Set();

  for (let slide = 0; slide < targetSlides; slide++) {
    const targetUrl = buildInfographicRenderUrl(job, slide, siteUrl);
    const pngPath = path.join(storageDir, `infographic-${safeSlug}-${lang}-slide-${slide + 1}.png`);
    logger.log?.(`[Render][Infographic] Capturing ${targetUrl}`);
    screenshotFn(targetUrl, pngPath, 1080, 1350, waitMs, chromeBin, lang);

    if (!fs.existsSync(pngPath)) {
      if (slide === 0) {
        throw new Error(`Failed to capture infographic slide 0 at ${targetUrl}`);
      }
      break;
    }

    const buf = fs.readFileSync(pngPath);
    if (buf.length < minPngBytes) {
      if (slide === 0) {
        throw new Error(`Captured infographic slide 0 looks empty (${buf.length} bytes)`);
      }
      logger.warn?.(`[Render][Infographic] Stopping at empty slide ${slide + 1} (${buf.length} bytes)`);
      break;
    }

    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (slide > 0 && seenHashes.has(sha)) {
      logger.log?.(`[Render][Infographic] Skipping duplicate slide ${slide + 1} for ${cacheKey}`);
      // In fallback mode (no explicit data-slide-count), duplicate slide means we reached the end
      if (detected == null) break;
      continue;
    }
    seenHashes.add(sha);
    capturedPaths.push(pngPath);
  }

  if (capturedPaths.length === 0) {
    throw new Error(`No infographic slides captured for ${cacheKey}`);
  }

  if (runState?.sharedInfographicSlides) {
    runState.sharedInfographicSlides.set(cacheKey, capturedPaths);
  }
  return capturedPaths;
}

export function createWorkerRunState(runTempDir, { ttsManager = null } = {}) {
  return {
    runTempDir,
    ttsManager,
    sharedInfographicSlides: new Map(),
    sharedVideoCache: new Map(),
    sharedBgmPath: null,
    bgmAttempted: false,
    exhaustedBgmModels: new Set(),
  };
}

async function uploadBinaryToBackend(jobId, filePath, contentType, filename, { markReady = true } = {}) {
  const buf = fs.readFileSync(filePath);
  const res = await fetch(
    `${BACKEND_URL}/api/admin/social/jobs/${encodeURIComponent(jobId)}/upload-binary?filename=${encodeURIComponent(filename)}&markReady=${markReady ? 'true' : 'false'}`,
    {
      method: 'POST',
      headers: {
        'x-social-worker-secret': WORKER_SECRET,
        'Content-Type': contentType,
      },
      body: buf,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.publicUrl) {
    throw new Error(`Upload failed (${res.status}): ${JSON.stringify(data).slice(0, 300)}`);
  }
  return data.publicUrl;
}

async function renderInfographicJob(job, _workDir, runState) {
  const capturedSlides = await captureInfographicSlides(job, runState, {
    siteUrl: SITE_URL,
    chromeBin: CHROME_BIN,
    maxSlidesCap: 10,
  });

  // Instagram supports multi-slide carousels (up to 10 slides for events, weekly & monthly summaries)
  const slidesToUpload = job.channel === 'instagram_en' ? capturedSlides.slice(0, 10) : capturedSlides.slice(0, 1);
  const safeSlug = resolveSafeAssetSlug(job);
  const uploadedUrls = [];

  for (let i = 0; i < slidesToUpload.length; i++) {
    const isLastSlide = i === slidesToUpload.length - 1;
    const publicUrl = await uploadBinaryToBackend(
      job.id,
      slidesToUpload[i],
      'image/png',
      `${safeSlug}-${job.lang}-slide-${i + 1}.png`,
      { markReady: isLastSlide }
    );
    uploadedUrls.push(publicUrl);
  }
  console.log(`[Render][Infographic] Uploaded ${uploadedUrls.length} slide(s) for job ${job.id}`);
}

/**
 * Render a complete 1080x1920 Format B video to a local MP4 file showcasing the REAL
 * captured event/summary infographics from /render/infographic, synchronized with
 * 1-call TTS narration, gentle 1.00 -> 1.035 Ken Burns zoom, and ducked Lyria BGM.
 */
export async function renderFormatBVideoToFile(
  job,
  outMp4Path,
  {
    workDir,
    runState,
    siteUrl = SITE_URL,
    chromeBin = CHROME_BIN,
    ffmpegBin = FFMPEG_BIN,
    apiKey = GEMINI_KEY,
    bgmModels = GEMINI_BGM_MODELS,
    infographicWaitMs = 9000,
    preCapturedSlides = null,
    logger = console,
  } = {}
) {
  const scenes = Array.isArray(job?.videoScenes) && job.videoScenes.length > 0 ? job.videoScenes : [];
  if (scenes.length === 0) {
    throw new Error(`Job ${job?.id || 'unknown'} has no videoScenes configured`);
  }

  const effectiveWorkDir = workDir || path.dirname(outMp4Path);
  fs.mkdirSync(effectiveWorkDir, { recursive: true });
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });

  const lang = job.lang === 'ja' ? 'ja' : 'en';

  // 1. Capture (or reuse cached) REAL 1080x1350 infographic slide PNGs from /render/infographic
  const slidePaths =
    Array.isArray(preCapturedSlides) && preCapturedSlides.length > 0
      ? preCapturedSlides
      : await captureInfographicSlides(job, runState, {
          siteUrl,
          chromeBin,
          waitMs: infographicWaitMs,
          logger,
        });

  const slideDataUris = slidePaths.map(
    (p) => `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`
  );
  const sceneSlideIndices = resolveSceneSlideIndices(scenes, slidePaths.length);
  const topBadge = resolveFormatBTopBadge(job, lang);

  // 2. 1 single TTS call for the entire video (75% quota savings vs per-scene calls)
  const masterWavPath = path.join(effectiveWorkDir, `${job.id || 'video'}-narration-${lang}.wav`);
  const ttsResult = await runState.ttsManager.synthesizeVideoNarration(scenes, lang, masterWavPath);
  const hasVoiceover =
    ttsResult.mode === 'tts' && Boolean(ttsResult.wavPath) && fs.existsSync(ttsResult.wavPath);

  const totalAudioSec = hasVoiceover ? getWavDurationSec(masterWavPath) : 0;
  const silenceMidpoints = hasVoiceover ? detectSilenceMidpoints(masterWavPath, ffmpegBin) : [];
  const fadeDur = 0.35;
  const segDurations = computeSceneDurations(scenes, totalAudioSec, lang, silenceMidpoints);
  const clipDurations = computeXfadeClipDurations(segDurations, fadeDur);
  const totalVideoDur = Number(segDurations.reduce((a, b) => a + b, 0).toFixed(3));

  logger.log?.(
    `[Render][Video] Job ${job.id || 'local'} (${lang}): slides=${slidePaths.length}, ` +
      `slideMap=[${sceneSlideIndices.join(',')}], ` +
      `audio=${ttsResult.provider}${ttsResult.model ? `:${ttsResult.model}` : ''} ` +
      `(${hasVoiceover ? `${totalAudioSec.toFixed(2)}s` : 'BGM-only'}), ` +
      `scenes=[${segDurations.map((d) => `${d.toFixed(2)}s`).join(', ')}], total=${totalVideoDur.toFixed(2)}s`
  );

  // 3. Composite each 1080x1920 scene frame featuring the real infographic + blurred poster backdrop
  const sceneFramePngs = [];
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const mappedSlideIdx = sceneSlideIndices[i];
    const infographicUri = slideDataUris[mappedSlideIdx] || slideDataUris[0] || '';
    const htmlPath = path.join(effectiveWorkDir, `${job.id || 'video'}-${s.id || `scene${i + 1}`}.html`);
    const pngPath = path.join(effectiveWorkDir, `${job.id || 'video'}-${s.id || `scene${i + 1}`}.png`);
    const html = buildFormatBSlideHtml(s, {
      infographicDataUri: infographicUri,
      sceneIndex: i,
      totalScenes: scenes.length,
      slideIndex: mappedSlideIdx,
      totalSlides: slidePaths.length,
      topBadge,
      lang,
    });
    fs.writeFileSync(htmlPath, html, 'utf8');
    screenshotUrlWithChrome(
      'file:///' + htmlPath.replace(/\\/g, '/'),
      pngPath,
      1080,
      1920,
      lang === 'ja' ? 3500 : 1800,
      chromeBin,
      lang
    );
    sceneFramePngs.push(pngPath);
  }

  // 4. Encode individual animated silent clips with gentle Ken Burns zoom (1.00 -> 1.035)
  const fps = 30;
  const encodedClips = [];
  for (let i = 0; i < sceneFramePngs.length; i++) {
    const clipDur = clipDurations[i];
    const totalFrames = Math.max(1, Math.round(clipDur * fps));
    const clipPath = path.join(effectiveWorkDir, `clip-${i}.mp4`);
    const zoomExpr =
      i % 2 === 0 ? `1.000+0.035*on/${totalFrames}` : `1.035-0.035*on/${totalFrames}`;
    const vf = [
      'scale=1296:2304:flags=lanczos',
      `zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`,
      'format=yuv420p',
    ].join(',');

    execFileSync(
      ffmpegBin,
      [
        '-y', '-loop', '1', '-i', sceneFramePngs[i],
        '-vf', vf,
        '-t', clipDur.toFixed(3),
        '-an',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        clipPath,
      ],
      { stdio: 'pipe' }
    );
    encodedClips.push({ clipPath, clipDur });
  }

  // 5. Concatenate visual clips with xfade (slideleft when advancing infographic slide, smooth fade on same slide)
  const stitchedVideoPath = path.join(effectiveWorkDir, `${job.id || 'video'}-video-only.mp4`);
  if (encodedClips.length === 1) {
    fs.copyFileSync(encodedClips[0].clipPath, stitchedVideoPath);
  } else {
    const inputs = [];
    encodedClips.forEach((c) => inputs.push('-i', c.clipPath));
    const filterParts = [];
    let currentV = '[0:v]';
    let accDur = encodedClips[0].clipDur;

    for (let i = 1; i < encodedClips.length; i++) {
      const offset = Math.max(0.1, accDur - fadeDur);
      const nextV = `[v${i}]`;
      const slideChanged = sceneSlideIndices[i] !== sceneSlideIndices[i - 1];
      const transition = slideChanged ? 'slideleft' : 'fade';
      filterParts.push(
        `${currentV}[${i}:v]xfade=transition=${transition}:duration=${fadeDur}:offset=${offset.toFixed(3)}${nextV}`
      );
      currentV = nextV;
      accDur = offset + encodedClips[i].clipDur;
    }

    execFileSync(
      ffmpegBin,
      [
        '-y', ...inputs,
        '-filter_complex', filterParts.join(';'),
        '-map', currentV,
        '-an',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        stitchedVideoPath,
      ],
      { stdio: 'pipe' }
    );
  }

  // 6. Mux continuous voiceover and/or Lyria BGM onto the stitched video
  const bgmPath = await generateLyriaBgm(runState, { apiKey, bgmModels }).catch((bgmErr) => {
    logger.warn?.(`[Render][Video] Lyria BGM skipped:`, bgmErr.message);
    return null;
  });

  const fadeOutStart = Math.max(1, totalVideoDur - 1.9).toFixed(2);

  if (hasVoiceover && bgmPath) {
    const mixFilter = [
      `[1:a]apad,atrim=0:${totalVideoDur.toFixed(3)},asetpts=PTS-STARTPTS,` +
        'loudnorm=I=-15:TP=-1.5:LRA=11,aformat=sample_rates=44100:channel_layouts=stereo,' +
        'asplit=2[vo_main][vo_sc]',
      `[2:a]aloop=loop=-1:size=2e+09,atrim=0:${totalVideoDur.toFixed(3)},asetpts=PTS-STARTPTS,` +
        'aformat=sample_rates=44100:channel_layouts=stereo,' +
        `equalizer=f=2400:width_type=o:width=1.5:g=-4,volume=0.24,` +
        `afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOutStart}:d=1.9[bgm_prep]`,
      '[bgm_prep][vo_sc]sidechaincompress=threshold=0.03:ratio=4:attack=25:release=320:makeup=1[bgm_duck]',
      '[vo_main][bgm_duck]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,' +
        'alimiter=limit=0.95:attack=5:release=50[aout]',
    ].join(';');

    execFileSync(
      ffmpegBin,
      [
        '-y', '-i', stitchedVideoPath, '-i', masterWavPath, '-i', bgmPath,
        '-filter_complex', mixFilter,
        '-map', '0:v:0', '-map', '[aout]',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart',
        outMp4Path,
      ],
      { stdio: 'pipe' }
    );
  } else if (hasVoiceover) {
    execFileSync(
      ffmpegBin,
      [
        '-y', '-i', stitchedVideoPath, '-i', masterWavPath,
        '-map', '0:v:0', '-map', '1:a:0',
        '-af', `apad,atrim=0:${totalVideoDur.toFixed(3)},asetpts=PTS-STARTPTS,loudnorm=I=-15:TP=-1.5:LRA=11`,
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart',
        outMp4Path,
      ],
      { stdio: 'pipe' }
    );
  } else if (bgmPath) {
    logger.log?.(`[Render][Video] Muxing BGM-only audio with kinetic captions for job ${job.id || 'local'}`);
    execFileSync(
      ffmpegBin,
      [
        '-y', '-i', stitchedVideoPath, '-i', bgmPath,
        '-map', '0:v:0', '-map', '1:a:0',
        '-af',
        `aloop=loop=-1:size=2e+09,atrim=0:${totalVideoDur.toFixed(3)},asetpts=PTS-STARTPTS,` +
          `volume=0.52,afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOutStart}:d=1.9,alimiter=limit=0.95:attack=5:release=50`,
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart',
        outMp4Path,
      ],
      { stdio: 'pipe' }
    );
  } else {
    logger.warn?.(
      `[Render][Video] Neither TTS nor BGM available for job ${job.id || 'local'}; muxing silent AAC track for kinetic-caption MP4.`
    );
    execFileSync(
      ffmpegBin,
      [
        '-y', '-i', stitchedVideoPath,
        '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
        '-t', totalVideoDur.toFixed(3),
        '-map', '0:v:0', '-map', '1:a:0',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart',
        outMp4Path,
      ],
      { stdio: 'pipe' }
    );
  }

  return {
    outMp4Path,
    lang,
    slidePaths,
    sceneSlideIndices,
    segDurations,
    totalVideoDur,
    ttsResult,
    hasVoiceover,
    bgmPath,
    sceneFramePngs,
  };
}

async function renderFormatBVideoJob(job, workDir, runState) {
  const summaryKind = getSummaryJobKind(job);
  const cacheKey =
    summaryKind && job.summaryMeta?.periodKey
      ? `${summaryKind}:${job.summaryMeta.periodKey}:${job.lang}`
      : `${job.eventID}:${job.lang}`;

  if (runState.sharedVideoCache.has(cacheKey)) {
    const existingPublicUrl = runState.sharedVideoCache.get(cacheKey);
    const attachRes = await fetch(
      `${BACKEND_URL}/api/admin/social/jobs/${encodeURIComponent(job.id)}/media`,
      {
        method: 'POST',
        headers: {
          'x-social-worker-secret': WORKER_SECRET,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ videoUrl: existingPublicUrl, markReady: true }),
      }
    );
    if (attachRes.ok) {
      console.log(`[Render][Video] Reused ${cacheKey} Format B MP4 for job ${job.id} (${job.channel})`);
      return;
    }
  }

  const finalPath = path.join(workDir, `${job.id}-final.mp4`);
  await renderFormatBVideoToFile(job, finalPath, {
    workDir,
    runState,
    siteUrl: SITE_URL,
    chromeBin: CHROME_BIN,
    ffmpegBin: FFMPEG_BIN,
    apiKey: GEMINI_KEY,
    bgmModels: GEMINI_BGM_MODELS,
  });

  const safeSlug = resolveSafeAssetSlug(job);
  const publicUrl = await uploadBinaryToBackend(
    job.id,
    finalPath,
    'video/mp4',
    `${safeSlug}-${job.lang}-formatB.mp4`
  );
  runState.sharedVideoCache.set(cacheKey, publicUrl);
  console.log(`[Render][Video] Uploaded Format B MP4 (${job.lang}) for job ${job.id} -> ${publicUrl}`);
}

async function main() {
  if (!BACKEND_URL || !WORKER_SECRET) {
    console.error('Missing BACKEND_URL or SOCIAL_WORKER_SECRET environment variables.');
    process.exit(1);
  }

  console.log(`[SocialWorker] Polling ${BACKEND_URL}/api/admin/social/pending-renders ...`);
  console.log(`[SocialWorker] Gemini TTS cascade: ${GEMINI_TTS_MODELS.join(' -> ')} (RPM spacing: ${TTS_RPM_SPACING_MS}ms)`);
  const listRes = await fetch(`${BACKEND_URL}/api/admin/social/pending-renders`, {
    headers: { 'x-social-worker-secret': WORKER_SECRET },
  });
  const listData = await listRes.json().catch(() => ({}));
  if (!listRes.ok || !Array.isArray(listData.jobs)) {
    throw new Error(`Failed polling pending jobs (${listRes.status}): ${JSON.stringify(listData).slice(0, 300)}`);
  }

  const jobs = listData.jobs.slice(0, MAX_JOBS_PER_RUN);
  if (jobs.length === 0) {
    console.log('[SocialWorker] No pending render jobs.');
    return;
  }

  console.log(`[SocialWorker] Found ${jobs.length} pending jobs to render.`);
  const runTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-social-run-'));
  const ttsManager = createGeminiTtsManager({
    models: GEMINI_TTS_MODELS,
    apiKey: GEMINI_KEY,
    minSpacingMs: TTS_RPM_SPACING_MS,
    edgeTtsFn: synthesizeWithEdgeTts,
    logger: console,
  });

  const runState = createWorkerRunState(runTempDir, { ttsManager });

  let ok = 0;
  let failed = 0;

  try {
    for (const job of jobs) {
      const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `pogo-social-${job.id}-`));
      try {
        if (job.mediaFormat === 'video_format_b') {
          await renderFormatBVideoJob(job, workDir, runState);
        } else {
          await renderInfographicJob(job, workDir, runState);
        }
        ok++;
      } catch (err) {
        failed++;
        console.error(`[SocialWorker] Job ${job.id} (${job.channel}) failed:`, err.message);
      } finally {
        fs.rmSync(workDir, { recursive: true, force: true });
      }
    }
  } finally {
    fs.rmSync(runTempDir, { recursive: true, force: true });
  }

  console.log(
    `[SocialWorker] TTS summary: geminiCalls=${ttsManager.stats.geminiCalls}, ` +
      `byModel=${JSON.stringify(ttsManager.stats.geminiSuccessByModel)}, ` +
      `cacheHits=${ttsManager.stats.cacheHits}, ` +
      `edgeTtsFallbacks=${ttsManager.stats.edgeTtsFallbacks}, ` +
      `bgmOnlyFallbacks=${ttsManager.stats.bgmOnlyFallbacks}, ` +
      `exhausted=[${[...ttsManager.exhaustedModels].join(', ')}]`
  );

  // Trigger social tick so any newly ready due jobs publish promptly
  if (ok > 0 && CRON_SECRET) {
    try {
      const tickRes = await fetch(`${BACKEND_URL}/api/cron/social-tick`, {
        method: 'POST',
        headers: { 'x-cron-secret': CRON_SECRET },
      });
      if (!tickRes.ok) {
        console.warn(`[SocialWorker] Post-render social-tick returned HTTP ${tickRes.status}`);
      } else {
        console.log('[SocialWorker] Triggered post-render social-tick successfully.');
      }
    } catch (tickErr) {
      console.warn('[SocialWorker] Post-render social-tick call failed:', tickErr.message);
    }
  }

  console.log(`[SocialWorker] Finished: ok=${ok}, failed=${failed}`);
  if (ok === 0 && failed > 0) {
    process.exit(1);
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    const realEntry = fs.realpathSync(process.argv[1]);
    return import.meta.url === pathToFileURL(realEntry).href;
  } catch {
    return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  }
}

if (isDirectExecution()) {
  main().catch((err) => {
    console.error('[SocialWorker] Fatal:', err);
    process.exit(1);
  });
}
