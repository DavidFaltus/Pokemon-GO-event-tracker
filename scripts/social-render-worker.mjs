#!/usr/bin/env node
/**
 * PoGo Events Tracker — Automated Social Media Render Worker
 *
 * Polls pending social jobs from the backend, renders:
 *   1) 1080x1350 Infographic Carousels (Instagram EN, X EN, X JA) from /render/infographic
 *   2) 1080x1920 Format B AI Cinematic Videos (TikTok EN) using:
 *        - gemini-2.5-flash-image (cinematic 9:16 scene backgrounds)
 *        - gemini-2.5-flash-preview-tts (energetic AI voiceover per scene)
 *        - lyria-3-clip-preview (30s royalty-free instrumental BGM)
 *        - FFmpeg (Ken Burns motion + xfade transitions + sidechain voice ducking)
 * and uploads finished assets to backend -> public GCS bucket.
 *
 * Required env vars:
 *   BACKEND_URL          e.g. https://pogo-tracker-backend-xxx.a.run.app
 *   SOCIAL_WORKER_SECRET shared secret matching backend SOCIAL_WORKER_SECRET / CRON_SECRET
 *   GEMINI_API_KEY       required for Format B video jobs (TTS + AI scenes + Lyria music)
 * Optional:
 *   SITE_URL             defaults to https://pogoevents.app
 *   CHROME_PATH          auto-detected (Chrome / Chromium / Edge)
 *   FFMPEG_PATH          defaults to `ffmpeg`
 *   MAX_JOBS_PER_RUN     defaults to 6
 */

import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

const BACKEND_URL = (process.env.BACKEND_URL || '').replace(/\/+$/, '');
const SITE_URL = (process.env.SITE_URL || 'https://pogoevents.app').replace(/\/+$/, '');
const WORKER_SECRET = (process.env.SOCIAL_WORKER_SECRET || process.env.CRON_SECRET || '').trim();
const CRON_SECRET = (process.env.CRON_SECRET || WORKER_SECRET).trim();
const GEMINI_KEY = (process.env.GEMINI_API_KEY || '').trim();
const FFMPEG_BIN = (process.env.FFMPEG_PATH || 'ffmpeg').trim();
const MAX_JOBS_PER_RUN = Math.max(1, parseInt(process.env.MAX_JOBS_PER_RUN || '6', 10) || 6);
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function resolveChromeBinary() {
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

function pcmToWav(pcmBuffer, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function getWavDurationSec(wavPath) {
  const buf = fs.readFileSync(wavPath);
  const byteRate = buf.readUInt32LE(28);
  const dataSize = buf.readUInt32LE(40);
  return dataSize / byteRate;
}

async function callGemini(model, body) {
  if (!GEMINI_KEY) throw new Error('GEMINI_API_KEY is required for Format B video rendering');
  const res = await fetch(`${GEMINI_BASE}/${model}:generateContent?key=${encodeURIComponent(GEMINI_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Gemini ${model} error (${res.status}): ${JSON.stringify(json).slice(0, 400)}`);
  }
  return json;
}

async function generateSceneVoiceover(scene, outDir, lang = 'en') {
  const wavPath = path.join(outDir, `${scene.id}-${lang}.wav`);
  const promptPrefix =
    lang === 'ja'
      ? '明るくテンポの良い日本の人気ゲーム攻略ショート動画クリエイターのように、ハキハキと自然な日本語で読み上げてください: '
      : 'Speak energetically, clearly, and fast-paced like a top gaming short-video creator: ';
  const voiceName = lang === 'ja' ? 'Aoede' : 'Puck';

  const resp = await callGemini('gemini-2.5-flash-preview-tts', {
    contents: [
      {
        parts: [
          {
            text: `${promptPrefix}${scene.voiceover}`,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName } },
      },
    },
  });
  const part = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) throw new Error(`Gemini TTS returned no audio for ${scene.id}`);
  const mime = part.inlineData.mimeType || '';
  const raw = Buffer.from(part.inlineData.data, 'base64');
  const wavBuf = mime.includes('wav')
    ? raw
    : pcmToWav(raw, parseInt((mime.match(/rate=(\d+)/) || [])[1] || '24000', 10), 1, 16);
  fs.writeFileSync(wavPath, wavBuf);
  return wavPath;
}

async function generateAiSceneBackground(scene, outDir) {
  const bgPath = path.join(outDir, `${scene.id}-bg.png`);
  const resp = await callGemini('gemini-2.5-flash-image', {
    contents: [{ parts: [{ text: scene.aiPrompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: '9:16' },
    },
  });
  const part = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) throw new Error(`Gemini Image returned no image for ${scene.id}`);
  fs.writeFileSync(bgPath, Buffer.from(part.inlineData.data, 'base64'));
  return bgPath;
}

async function generateLyriaBgm(outDir) {
  const prompt =
    'Instrumental only, no vocals, no singing, no lyrics. Upbeat modern futuristic gaming electronic pop background music for a 30-second mobile game event showcase, 124 BPM, sparkling synth arpeggios, crisp light electronic beat, warm sub bass, clean mix suitable under a voiceover.';
  const resp = await callGemini('lyria-3-clip-preview', {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['AUDIO'] },
  });
  const part = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) return null;
  const mime = part.inlineData.mimeType || '';
  const raw = Buffer.from(part.inlineData.data, 'base64');
  const isPcm = mime.includes('pcm') || mime.includes('L16');
  const ext = isPcm || mime.includes('wav') ? '.wav' : '.mp3';
  const outBuf = isPcm
    ? pcmToWav(raw, parseInt((mime.match(/rate=(\d+)/) || [])[1] || '48000', 10), 2, 16)
    : raw;
  const bgmPath = path.join(outDir, `bgm-lyria${ext}`);
  fs.writeFileSync(bgmPath, outBuf);
  return bgmPath;
}

async function fetchSpriteDataUri(dexId, outDir) {
  const cachePath = path.join(outDir, `sprite-${dexId}.png`);
  if (!fs.existsSync(cachePath)) {
    const url = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dexId}.png`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Failed sprite #${dexId}: ${r.status}`);
    fs.writeFileSync(cachePath, Buffer.from(await r.arrayBuffer()));
  }
  return `data:image/png;base64,${fs.readFileSync(cachePath).toString('base64')}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildFormatBSlideHtml(scene, spriteMap, aiBgDataUri, slideIdx, totalSlides, lang = 'en') {
  const spriteCards = (scene.sprites || [])
    .slice(0, 3)
    .map(
      (s) => `
      <div class="sprite-card">
        <div class="shiny-dot">✨</div>
        <img src="${spriteMap[s.dexId] || ''}" alt="${escapeHtml(s.name)}" />
        <div class="sprite-name">${escapeHtml(s.name)}</div>
        <div class="sprite-tag">${escapeHtml(s.tag)}</div>
      </div>`
    )
    .join('');

  const statPills = (scene.stats || [])
    .slice(0, 2)
    .map(
      (st) => `
      <div class="stat-box">
        <div class="stat-label">${escapeHtml(st.label)}</div>
        <div class="stat-val">${escapeHtml(st.value)}</div>
      </div>`
    )
    .join('');

  const progressDots = Array.from({ length: totalSlides }, (_, i) =>
    `<div class="pbar ${i === slideIdx ? 'active' : i < slideIdx ? 'done' : ''}"></div>`
  ).join('');

  const accent = /^#[0-9a-fA-F]{6}$/.test(scene.accent || '') ? scene.accent : '#38bdf8';
  const fontLink =
    lang === 'ja'
      ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@700;900&display=swap" />'
      : '';
  const fontStack =
    lang === 'ja'
      ? "'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', 'Meiryo', system-ui, sans-serif"
      : "'Segoe UI', system-ui, -apple-system, sans-serif";

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}"><head><meta charset="utf-8" />${fontLink}<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 1080px; height: 1920px; overflow: hidden; font-family: ${fontStack}; background: #060709; color: #f8fafc; position: relative; }
  .bg-layer { position: absolute; inset: 0; background: url("${aiBgDataUri}") center/cover no-repeat; }
  .bg-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(6,7,12,0.72) 0%, rgba(6,7,12,0.28) 38%, rgba(6,7,12,0.82) 76%, rgba(6,7,12,0.95) 100%); }
  .frame { position: relative; z-index: 2; width: 100%; height: 100%; padding: 96px 64px 168px 64px; display: flex; flex-direction: column; justify-content: space-between; }
  .top-meta { display: flex; flex-direction: column; gap: 24px; }
  .progress-row { display: flex; gap: 12px; }
  .pbar { flex: 1; height: 8px; border-radius: 99px; background: rgba(255,255,255,0.2); }
  .pbar.done { background: rgba(255,255,255,0.65); }
  .pbar.active { background: ${accent}; box-shadow: 0 0 18px ${accent}; }
  .brand-row { display: flex; justify-content: space-between; align-items: center; }
  .brand-pill { display: inline-flex; align-items: center; gap: 12px; padding: 12px 26px; border-radius: 999px; background: rgba(15, 18, 30, 0.85); border: 2px solid rgba(168, 85, 247, 0.6); font-size: 28px; font-weight: 800; letter-spacing: 0.04em; color: #e9d5ff; }
  .hero-block { text-align: center; padding: 28px 32px; border-radius: 36px; background: rgba(10, 12, 22, 0.56); border: 2px solid rgba(255,255,255,0.22); box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
  .event-badge { display: inline-block; padding: 10px 24px; border-radius: 999px; background: ${accent}; color: #060709; font-size: 26px; font-weight: 900; letter-spacing: 0.08em; margin-bottom: 24px; }
  h1 { font-size: 72px; line-height: 1.05; font-weight: 950; letter-spacing: -0.02em; color: #ffffff; text-shadow: 0 6px 24px rgba(0,0,0,0.65); margin-bottom: 18px; }
  .subline { font-size: 36px; font-weight: 700; color: #e2e8f0; }
  .sprites-row { display: flex; justify-content: center; gap: 28px; }
  .sprite-card { position: relative; flex: 1; max-width: 310px; padding: 26px 20px 24px; border-radius: 32px; background: rgba(12, 15, 28, 0.78); border: 2px solid rgba(255,255,255,0.16); text-align: center; box-shadow: 0 18px 40px rgba(0,0,0,0.45); }
  .shiny-dot { position: absolute; top: 16px; right: 18px; font-size: 34px; }
  .sprite-card img { width: 215px; height: 215px; object-fit: contain; filter: drop-shadow(0 12px 22px rgba(0,0,0,0.55)); }
  .sprite-name { margin-top: 10px; font-size: 34px; font-weight: 900; color: #ffffff; }
  .sprite-tag { margin-top: 8px; display: inline-block; padding: 6px 16px; border-radius: 999px; background: ${accent}28; border: 1.5px solid ${accent}88; color: #ffffff; font-size: 22px; font-weight: 800; }
  .stats-row { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  .stat-box { padding: 28px 24px; border-radius: 28px; background: rgba(12, 15, 28, 0.82); border: 2px solid ${accent}55; text-align: center; }
  .stat-label { font-size: 22px; font-weight: 800; letter-spacing: 0.1em; color: #94a3b8; margin-bottom: 10px; }
  .stat-val { font-size: 44px; font-weight: 950; color: ${accent}; }
  .tiktok-caption { padding: 26px 34px; border-radius: 26px; background: rgba(6, 7, 12, 0.92); border: 3px solid ${accent}; text-align: center; font-size: 38px; font-weight: 900; line-height: 1.25; color: #ffffff; box-shadow: 0 12px 32px rgba(0,0,0,0.65); }
</style></head>
<body>
  <div class="bg-layer"></div><div class="bg-scrim"></div>
  <div class="frame">
    <div class="top-meta">
      <div class="progress-row">${progressDots}</div>
      <div class="brand-row"><div class="brand-pill">⚡ POGOEVENTS.APP</div></div>
    </div>
    <div class="hero-block">
      <div class="event-badge">${escapeHtml(scene.badge)}</div>
      <h1>${escapeHtml(scene.headline)}</h1>
      <div class="subline">${escapeHtml(scene.subline)}</div>
    </div>
    <div class="sprites-row">${spriteCards}</div>
    <div class="stats-row">${statPills}</div>
    <div class="tiktok-caption">${escapeHtml(scene.caption)}</div>
  </div>
</body></html>`;
}

function getSummaryJobKind(job) {
  const waveOrTrigger = String(job?.wave || job?.trigger || '').trim().toLowerCase();
  if (waveOrTrigger === 'weekly_summary' || job?.summaryMeta?.kind === 'weekly') return 'weekly';
  if (waveOrTrigger === 'monthly_summary' || job?.summaryMeta?.kind === 'monthly') return 'monthly';
  return null;
}

function resolveSummaryReferenceDate(job) {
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

function buildInfographicRenderUrl(job, slide = 0) {
  const summaryKind = getSummaryJobKind(job);
  if (summaryKind) {
    const refDate = resolveSummaryReferenceDate(job);
    return `${SITE_URL}/render/infographic?mode=${encodeURIComponent(summaryKind)}&date=${encodeURIComponent(refDate)}&lang=${encodeURIComponent(job.lang)}&slide=${slide}`;
  }
  return `${SITE_URL}/render/infographic?event=${encodeURIComponent(job.eventID)}&lang=${encodeURIComponent(job.lang)}&slide=${slide}`;
}

function resolveSafeAssetSlug(job) {
  const summaryKind = getSummaryJobKind(job);
  const raw =
    job?.eventID ||
    (summaryKind
      ? `${summaryKind}-summary-${job?.summaryMeta?.periodKey || resolveSummaryReferenceDate(job)}`
      : job?.id || 'social-asset');
  return String(raw).replace(/[^a-zA-Z0-9._-]+/g, '-');
}

function detectSlideCountWithChrome(url, waitMs = 7000) {
  try {
    const dom = execFileSync(
      CHROME_BIN,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--window-size=1080,1350',
        `--virtual-time-budget=${waitMs}`,
        '--dump-dom',
        url,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000, maxBuffer: 15 * 1024 * 1024 }
    ).toString('utf8');
    const match = dom.match(/data-slide-count=["'](\d+)["']/i);
    if (match) {
      const count = parseInt(match[1], 10);
      if (Number.isFinite(count) && count >= 1) {
        return count;
      }
    }
  } catch (err) {
    console.warn(`[Render][Infographic] Could not inspect data-slide-count via --dump-dom:`, err.message);
  }
  return null;
}

function screenshotUrlWithChrome(url, outPngPath, width, height, waitMs = 4500) {
  execFileSync(
    CHROME_BIN,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      `--window-size=${width},${height}`,
      '--force-device-scale-factor=1',
      `--virtual-time-budget=${waitMs}`,
      `--screenshot=${outPngPath}`,
      url,
    ],
    { stdio: 'pipe', timeout: 60_000 }
  );
}

async function uploadBinaryToBackend(jobId, filePath, contentType, filename) {
  const buf = fs.readFileSync(filePath);
  const res = await fetch(
    `${BACKEND_URL}/api/admin/social/jobs/${encodeURIComponent(jobId)}/upload-binary?filename=${encodeURIComponent(filename)}`,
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

async function renderInfographicJob(job, workDir) {
  const summaryKind = getSummaryJobKind(job);
  let maxSlides = job.channel === 'instagram_en' ? 3 : 1;

  if (summaryKind === 'weekly') {
    maxSlides = 1;
  } else if (summaryKind === 'monthly') {
    if (job.channel === 'instagram_en') {
      const probeUrl = buildInfographicRenderUrl(job, 0);
      const detected = detectSlideCountWithChrome(probeUrl, 7000);
      maxSlides = Math.max(1, Math.min(10, detected || 4));
      console.log(`[Render][Infographic] Monthly summary slide count=${maxSlides} (detected=${detected ?? 'fallback'})`);
    } else {
      maxSlides = 1;
    }
  }

  const safeSlug = resolveSafeAssetSlug(job);
  const uploadedUrls = [];
  const seenHashes = new Set();

  for (let slide = 0; slide < maxSlides; slide++) {
    const targetUrl = buildInfographicRenderUrl(job, slide);
    const pngPath = path.join(workDir, `${job.id}-slide-${slide + 1}.png`);
    console.log(`[Render][Infographic] Capturing ${targetUrl}`);
    screenshotUrlWithChrome(targetUrl, pngPath, 1080, 1350, 7000);
    const buf = fs.readFileSync(pngPath);
    if (buf.length < 15_000) {
      throw new Error(`Captured infographic slide ${slide} looks empty (${buf.length} bytes)`);
    }
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (slide > 0 && seenHashes.has(sha)) {
      console.log(`[Render][Infographic] Skipping duplicate slide ${slide + 1} for job ${job.id}`);
      continue;
    }
    seenHashes.add(sha);

    const publicUrl = await uploadBinaryToBackend(
      job.id,
      pngPath,
      'image/png',
      `${safeSlug}-${job.lang}-slide-${uploadedUrls.length + 1}.png`
    );
    uploadedUrls.push(publicUrl);
  }
  console.log(`[Render][Infographic] Uploaded ${uploadedUrls.length} slides for job ${job.id}`);
}

async function renderFormatBVideoJob(job, workDir, sharedVideoCache) {
  const summaryKind = getSummaryJobKind(job);
  const cacheKey =
    summaryKind && job.summaryMeta?.periodKey
      ? `${summaryKind}:${job.summaryMeta.periodKey}:${job.lang}`
      : `${job.eventID}:${job.lang}`;
  if (sharedVideoCache.has(cacheKey)) {
    const existingPublicUrl = sharedVideoCache.get(cacheKey);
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

  const scenes = Array.isArray(job.videoScenes) && job.videoScenes.length > 0 ? job.videoScenes : [];
  if (scenes.length === 0) {
    throw new Error(`Job ${job.id} has no videoScenes configured`);
  }

  const lang = job.lang === 'ja' ? 'ja' : 'en';
  const uniqueDex = [...new Set(scenes.flatMap((s) => (s.sprites || []).map((sp) => sp.dexId)).filter(Boolean))];
  const spriteMap = {};
  for (const dex of uniqueDex) {
    spriteMap[dex] = await fetchSpriteDataUri(dex, workDir);
  }

  const clipInfos = [];
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const wavPath = await generateSceneVoiceover(s, workDir, lang);
    const bgPath = await generateAiSceneBackground(s, workDir);
    const bgUri = `data:image/png;base64,${fs.readFileSync(bgPath).toString('base64')}`;
    const htmlPath = path.join(workDir, `${job.id}-${s.id}.html`);
    const pngPath = path.join(workDir, `${job.id}-${s.id}.png`);
    fs.writeFileSync(htmlPath, buildFormatBSlideHtml(s, spriteMap, bgUri, i, scenes.length, lang), 'utf8');
    screenshotUrlWithChrome('file:///' + htmlPath.replace(/\\/g, '/'), pngPath, 1080, 1920, lang === 'ja' ? 3500 : 2000);
    clipInfos.push({ pngPath, wavPath, durationSec: getWavDurationSec(wavPath) });
  }

  // Encode individual animated clips
  const fps = 30;
  const encodedClips = [];
  for (let i = 0; i < clipInfos.length; i++) {
    const { pngPath, wavPath, durationSec } = clipInfos[i];
    const clipDur = Math.max(3.5, durationSec + 0.45);
    const totalFrames = Math.round(clipDur * fps);
    const clipPath = path.join(workDir, `clip-${i}.mp4`);
    const zoomExpr = i % 2 === 0 ? `1.00+0.07*on/${totalFrames}` : `1.07-0.07*on/${totalFrames}`;
    const vf = [
      'scale=1296:2304:flags=lanczos',
      `zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`,
      'format=yuv420p',
    ].join(',');

    execFileSync(
      FFMPEG_BIN,
      [
        '-y', '-loop', '1', '-i', pngPath, '-i', wavPath,
        '-vf', vf,
        '-af', `apad=pad_dur=0.45,atrim=0:${clipDur.toFixed(3)},loudnorm=I=-15:TP=-1.5:LRA=11`,
        '-t', clipDur.toFixed(3),
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
        clipPath,
      ],
      { stdio: 'pipe' }
    );
    encodedClips.push({ clipPath, clipDur });
  }

  // Concatenate with xfade + acrossfade (or copy directly for single-scene video)
  const stitchedPath = path.join(workDir, `${job.id}-stitched.mp4`);
  let accDur = encodedClips[0].clipDur;

  if (encodedClips.length === 1) {
    fs.copyFileSync(encodedClips[0].clipPath, stitchedPath);
  } else {
    const fadeDur = 0.35;
    const inputs = [];
    encodedClips.forEach((c) => inputs.push('-i', c.clipPath));
    const filterParts = [];
    let currentV = '[0:v]';
    let currentA = '[0:a]';

    for (let i = 1; i < encodedClips.length; i++) {
      const offset = Math.max(0.1, accDur - fadeDur);
      const nextV = `[v${i}]`;
      const nextA = `[a${i}]`;
      const transition = i === 1 ? 'slideleft' : i === 2 ? 'fade' : 'slideup';
      filterParts.push(`${currentV}[${i}:v]xfade=transition=${transition}:duration=${fadeDur}:offset=${offset.toFixed(3)}${nextV}`);
      filterParts.push(`${currentA}[${i}:a]acrossfade=d=${fadeDur}:c1=tri:c2=tri${nextA}`);
      currentV = nextV;
      currentA = nextA;
      accDur = offset + encodedClips[i].clipDur;
    }

    execFileSync(
      FFMPEG_BIN,
      [
        '-y', ...inputs,
        '-filter_complex', filterParts.join(';'),
        '-map', currentV, '-map', currentA,
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
        stitchedPath,
      ],
      { stdio: 'pipe' }
    );
  }

  // Mix royalty-free Lyria 3 background music with sidechain ducking
  let finalPath = stitchedPath;
  try {
    const bgmPath = await generateLyriaBgm(workDir);
    if (bgmPath) {
      const mixedPath = path.join(workDir, `${job.id}-final.mp4`);
      const fadeOutStart = Math.max(1, accDur - 1.9).toFixed(2);
      const mixFilter = [
        '[0:a]asplit=2[vo_main][vo_sc]',
        `[1:a]aloop=loop=-1:size=2e+09,atrim=0:${accDur.toFixed(2)},asetpts=PTS-STARTPTS,` +
          `equalizer=f=2400:width_type=o:width=1.5:g=-4,volume=0.24,` +
          `afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOutStart}:d=1.9[bgm_prep]`,
        '[bgm_prep][vo_sc]sidechaincompress=threshold=0.03:ratio=4:attack=25:release=320:makeup=1[bgm_duck]',
        '[vo_main][bgm_duck]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,' +
          'alimiter=limit=0.95:attack=5:release=50[aout]',
      ].join(';');
      execFileSync(
        FFMPEG_BIN,
        [
          '-y', '-i', stitchedPath, '-i', bgmPath,
          '-filter_complex', mixFilter,
          '-map', '0:v:0', '-map', '[aout]',
          '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart',
          mixedPath,
        ],
        { stdio: 'pipe' }
      );
      finalPath = mixedPath;
    }
  } catch (bgmErr) {
    console.warn(`[Render][Video] Lyria BGM skipped (continuing with voiceover):`, bgmErr.message);
  }

  const safeSlug = resolveSafeAssetSlug(job);
  const publicUrl = await uploadBinaryToBackend(
    job.id,
    finalPath,
    'video/mp4',
    `${safeSlug}-${job.lang}-formatB.mp4`
  );
  sharedVideoCache.set(cacheKey, publicUrl);
  console.log(`[Render][Video] Uploaded Format B MP4 (${job.lang}) for job ${job.id} -> ${publicUrl}`);
}

async function main() {
  if (!BACKEND_URL || !WORKER_SECRET) {
    console.error('Missing BACKEND_URL or SOCIAL_WORKER_SECRET environment variables.');
    process.exit(1);
  }

  console.log(`[SocialWorker] Polling ${BACKEND_URL}/api/admin/social/pending-renders ...`);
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
  const sharedVideoCache = new Map();
  let ok = 0;
  let failed = 0;

  for (const job of jobs) {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `pogo-social-${job.id}-`));
    try {
      if (job.mediaFormat === 'video_format_b') {
        await renderFormatBVideoJob(job, workDir, sharedVideoCache);
      } else {
        await renderInfographicJob(job, workDir);
      }
      ok++;
    } catch (err) {
      failed++;
      console.error(`[SocialWorker] Job ${job.id} (${job.channel}) failed:`, err.message);
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }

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

main().catch((err) => {
  console.error('[SocialWorker] Fatal:', err);
  process.exit(1);
});
