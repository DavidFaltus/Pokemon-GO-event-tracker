/**
 * Gemini TTS, Multi-Model Quota Failover & Narration Timing Utilities
 * for PoGo Events Tracker Social Render Worker.
 *
 * Verified official Gemini Developer API TTS models (ai.google.dev, v1beta):
 *   - gemini-3.8-flash-lite-tts    (GA high-throughput workhorse, Interactions API)
 *   - gemini-3.8-flash-tts         (GA flagship creative TTS, Interactions API)
 *   - gemini-3.1-flash-tts-preview (Preview Flash TTS, generateContent)
 *   - gemini-2.5-flash-preview-tts (Legacy Flash TTS, generateContent)
 *   - gemini-2.5-pro-preview-tts   (Legacy Pro TTS, generateContent)
 */

import crypto from 'crypto';
import fs from 'fs';

export const GEMINI_V1BETA_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const DEFAULT_GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts',
];

export const DEFAULT_GEMINI_IMAGE_MODELS = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image',
];

export const DEFAULT_GEMINI_BGM_MODELS = [
  'lyria-3-clip-preview',
  'lyria-3.5',
];

export const DEFAULT_TTS_RPM_SPACING_MS = 21_000;
export const DEFAULT_MAX_RPM_WAIT_MS = 65_000;

export const EDGE_TTS_VOICES = {
  en: ['en-US-AndrewMultilingualNeural', 'en-US-GuyNeural'],
  ja: ['ja-JP-KeitaNeural', 'ja-JP-NanamiNeural'],
};

export function parseModelList(envValue, defaults = DEFAULT_GEMINI_TTS_MODELS) {
  if (typeof envValue !== 'string' || !envValue.trim()) {
    return [...defaults];
  }
  const seen = new Set();
  const parsed = [];
  for (const raw of envValue.split(',')) {
    const m = raw.trim();
    if (!m || seen.has(m)) continue;
    seen.add(m);
    parsed.push(m);
  }
  return parsed.length > 0 ? parsed : [...defaults];
}

export function isGemini38TtsModel(model) {
  return /^gemini-3\.8-/i.test(String(model || '').trim());
}

export function pcmToWav(pcmBuffer, sampleRate = 24000, channels = 1, bitDepth = 16) {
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

export function isRiffWavBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  );
}

/**
 * Robustly parse WAV duration by walking RIFF chunks (handles FFmpeg LIST/INFO
 * or JUNK chunks before the `data` chunk).
 */
export function getWavDurationFromBuffer(buf) {
  if (!isRiffWavBuffer(buf) || buf.length < 44) {
    throw new Error('Invalid WAV buffer');
  }
  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;

    if (chunkId === 'fmt ' && dataOffset + 12 <= buf.length) {
      byteRate = buf.readUInt32LE(dataOffset + 8);
    } else if (chunkId === 'data') {
      dataSize = Math.min(chunkSize, Math.max(0, buf.length - dataOffset));
      break;
    }

    // RIFF chunks are word-aligned (padded to even byte boundary)
    offset = dataOffset + chunkSize + (chunkSize % 2);
  }

  if (!byteRate || !dataSize) {
    // Fallback to classic 44-byte canonical header
    byteRate = buf.readUInt32LE(28);
    dataSize = buf.readUInt32LE(40);
  }
  if (!byteRate || byteRate <= 0) {
    throw new Error('WAV header missing valid byteRate');
  }
  return dataSize / byteRate;
}

export function getWavDurationSec(wavPath) {
  return getWavDurationFromBuffer(fs.readFileSync(wavPath));
}

export function normalizeSceneVoiceover(text, lang = 'en') {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (lang === 'ja') {
    return /[。！？!?]$/.test(cleaned) ? cleaned : `${cleaned}。`;
  }
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

export function estimateSceneSpeechWeight(scene, lang = 'en') {
  const raw = String(scene?.voiceover || scene?.caption || scene?.headline || '').trim();
  if (!raw) return 1;
  if (lang === 'ja') {
    const chars = raw.replace(/[\s、。！？,.!?「」『』（）()・]/g, '').length;
    const pauses = (raw.match(/[、。！？!?]/g) || []).length;
    return Math.max(1, chars + pauses * 2.5);
  }
  const chars = raw.replace(/\s+/g, '').length;
  const pauses = (raw.match(/[,.;:!?]/g) || []).length;
  return Math.max(1, chars + pauses * 4);
}

/**
 * Consolidate all scene voiceovers into 1 single continuous script
 * so a 4-scene video uses 1 TTS call instead of 4 (75% quota savings).
 */
export function buildConsolidatedNarration(scenes, lang = 'en', { useInlinePauseTags = false } = {}) {
  const list = Array.isArray(scenes) ? scenes : [];
  const normalizedSegments = list.map((s) => normalizeSceneVoiceover(s?.voiceover, lang));
  const nonEmpty = normalizedSegments.filter(Boolean);
  const weights = list.map((s) => estimateSceneSpeechWeight(s, lang));

  if (nonEmpty.length === 0) {
    return {
      script: '',
      segments: normalizedSegments,
      weights,
      scriptHash: '',
    };
  }

  const separator = useInlinePauseTags ? ' <short pause> ' : '\n\n';
  const script = nonEmpty.join(separator);
  const canonicalKey = nonEmpty.join('\n');
  const scriptHash = crypto.createHash('sha256').update(`${lang}:${canonicalKey}`).digest('hex').slice(0, 16);

  return {
    script,
    segments: normalizedSegments,
    weights,
    scriptHash,
  };
}

export function buildGeminiTtsRequest(model, script, lang = 'en', apiKey = '') {
  const voiceName = lang === 'ja' ? 'Aoede' : 'Puck';

  if (isGemini38TtsModel(model)) {
    // Gemini 3.8 TTS treats `text` strictly as verbatim transcript;
    // delivery style MUST go in `annotations[].style` (speech_metadata).
    const style =
      lang === 'ja'
        ? 'energetic, clear, upbeat and fast-paced Japanese gaming short-video narrator'
        : 'energetic, clear, upbeat and fast-paced gaming short-video creator';

    return {
      endpointKind: 'interactions',
      url: `${GEMINI_V1BETA_BASE}/interactions`,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: {
        model,
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: script,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style,
                  },
                ],
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice: voiceName }],
        },
      },
    };
  }

  // Legacy Gemini 3.1 / 2.5 preview TTS models use :generateContent
  const promptPrefix =
    lang === 'ja'
      ? '明るくテンポの良い日本の人気ゲーム攻略ショート動画クリエイターのように、ハキハキと自然な日本語で読み上げてください: '
      : 'Speak energetically, clearly, and fast-paced like a top gaming short-video creator: ';

  return {
    endpointKind: 'generateContent',
    url: `${GEMINI_V1BETA_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    headers: {
      'Content-Type': 'application/json',
    },
    body: {
      contents: [
        {
          parts: [
            {
              text: `${promptPrefix}${script}`,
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
    },
  };
}

export function extractAudioFromGeminiResponse(json, endpointKind = 'generateContent') {
  let base64Data = null;
  let mimeType = '';

  if (endpointKind === 'interactions' || json?.steps || json?.outputs || json?.output_audio) {
    if (json?.output_audio?.data) {
      base64Data = json.output_audio.data;
      mimeType = json.output_audio.mime_type || json.output_audio.mimeType || 'audio/wav';
    }
    if (!base64Data && Array.isArray(json?.steps)) {
      for (let i = json.steps.length - 1; i >= 0; i--) {
        const step = json.steps[i];
        if (!Array.isArray(step?.content)) continue;
        const audioBlock = [...step.content].reverse().find((c) => c?.type === 'audio' && c?.data);
        if (audioBlock) {
          base64Data = audioBlock.data;
          mimeType = audioBlock.mime_type || audioBlock.mimeType || 'audio/wav';
          break;
        }
      }
    }
    if (!base64Data && Array.isArray(json?.outputs)) {
      const audioBlock = [...json.outputs].reverse().find((o) => o?.type === 'audio' && o?.data);
      if (audioBlock) {
        base64Data = audioBlock.data;
        mimeType = audioBlock.mime_type || audioBlock.mimeType || 'audio/wav';
      }
    }
  }

  if (!base64Data) {
    const part = json?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
    if (part?.inlineData?.data) {
      base64Data = part.inlineData.data;
      mimeType = part.inlineData.mimeType || '';
    }
  }

  if (!base64Data) {
    return null;
  }

  const raw = Buffer.from(base64Data, 'base64');
  if (raw.length === 0) return null;

  // Never double-wrap if bytes already contain a valid RIFF/WAVE header
  if (isRiffWavBuffer(raw) || /audio\/wav/i.test(mimeType)) {
    return {
      wavBuffer: isRiffWavBuffer(raw) ? raw : pcmToWav(raw, 24000, 1, 16),
      mimeType: 'audio/wav',
    };
  }

  const sampleRate = parseInt((mimeType.match(/rate=(\d+)/i) || [])[1] || '24000', 10) || 24000;
  return {
    wavBuffer: pcmToWav(raw, sampleRate, 1, 16),
    mimeType: 'audio/wav',
  };
}

export function parseRetryDelayMs(payload) {
  const details = payload?.error?.details;
  if (Array.isArray(details)) {
    for (const d of details) {
      if (typeof d?.retryDelay === 'string') {
        const match = d.retryDelay.match(/(\d+(?:\.\d+)?)\s*s/i);
        if (match) return Math.ceil(parseFloat(match[1]) * 1000);
      }
    }
  }
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  const textMatch = text.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*s/i);
  if (textMatch) {
    return Math.ceil(parseFloat(textMatch[1]) * 1000);
  }
  return 0;
}

export function classifyGeminiError(status, payload) {
  const rawText = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  const errMsg = payload?.error?.message || rawText.slice(0, 350);
  const retryDelayMs = parseRetryDelayMs(payload);

  if (status === 404 || status === 403) {
    return { kind: 'model_unavailable', retryDelayMs: 0, message: errMsg };
  }

  if (status === 400) {
    if (/not found|not supported|only available|invalid.*model|speech_config|speech_metadata|interactions/i.test(rawText)) {
      return { kind: 'model_unavailable', retryDelayMs: 0, message: errMsg };
    }
    return { kind: 'fatal', retryDelayMs: 0, message: errMsg };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawText)) {
    const hasZeroLimit =
      /\blimit:\s*0\b/i.test(rawText) ||
      /"quotaValue"\s*:\s*"0"/i.test(rawText) ||
      /quotaLimitValue["']?\s*:\s*["']?0\b/i.test(rawText);

    const hasDailyIndicator =
      /PerDay|RequestsPerDay|GenerateRequestsPerDay|daily|per\s+day|RPD/i.test(rawText);

    const hasMinuteIndicator =
      /PerMinute|RequestsPerMinute|TokensPerMinute|per\s+minute|\bRPM\b|\bTPM\b/i.test(rawText);

    // Zero tier quota or explicit daily exhaustion -> permanently exhausted for this run
    if (hasZeroLimit || (hasDailyIndicator && !hasMinuteIndicator)) {
      return { kind: 'quota_daily', retryDelayMs, message: errMsg };
    }

    // If both daily and minute appear in violations, check if any violation is specifically PerDay
    if (hasDailyIndicator && Array.isArray(payload?.error?.details)) {
      const violations = payload.error.details.flatMap((d) => d?.violations || []);
      const dailyViolation = violations.some((v) => /PerDay|Daily/i.test(String(v?.quotaId || v?.quotaMetric || '')));
      if (dailyViolation) {
        return { kind: 'quota_daily', retryDelayMs, message: errMsg };
      }
    }

    return {
      kind: 'rate_limit_minute',
      retryDelayMs: retryDelayMs > 0 ? retryDelayMs : DEFAULT_TTS_RPM_SPACING_MS,
      message: errMsg,
    };
  }

  if (status >= 500 || status === 0) {
    return { kind: 'transient', retryDelayMs: Math.max(retryDelayMs, 2000), message: errMsg };
  }

  return { kind: 'fatal', retryDelayMs: 0, message: errMsg };
}

/**
 * Parse FFmpeg silencedetect stderr lines into sorted silence midpoints (seconds).
 */
export function parseSilenceMidpointsFromFfmpegOutput(stderrText) {
  const text = String(stderrText || '');
  const midpoints = [];
  let pendingStart = null;

  for (const line of text.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch) {
      pendingStart = parseFloat(startMatch[1]);
      continue;
    }
    const endMatch = line.match(/silence_end:\s*([0-9.]+)/);
    if (endMatch) {
      const end = parseFloat(endMatch[1]);
      if (pendingStart !== null && Number.isFinite(pendingStart) && Number.isFinite(end) && end >= pendingStart) {
        midpoints.push((pendingStart + end) / 2);
      }
      pendingStart = null;
    }
  }
  return midpoints.sort((a, b) => a - b);
}

/**
 * Compute per-scene display durations aligned to a single continuous voiceover track
 * (with optional silence-midpoint snapping so slide transitions happen between sentences),
 * or readable caption durations when rendering BGM-only videos.
 */
export function computeSceneDurations(
  scenes,
  totalAudioSec,
  lang = 'en',
  silenceMidpoints = [],
  { minSceneSec = 2.2, tailPadSec = 0.6, maxSnapSec = 1.25 } = {}
) {
  const list = Array.isArray(scenes) ? scenes : [];
  if (list.length === 0) return [];

  // BGM-only mode (no voiceover): allocate readable kinetic-caption durations per scene
  if (!Number.isFinite(totalAudioSec) || totalAudioSec <= 0) {
    return list.map((scene) => {
      const text = String(scene?.caption || scene?.voiceover || scene?.headline || '').trim();
      const chars = text.replace(/\s+/g, '').length;
      const base = lang === 'ja' ? 3.2 + chars * 0.065 : 3.2 + chars * 0.032;
      return Number(Math.max(3.8, Math.min(6.0, base)).toFixed(3));
    });
  }

  const totalVideoDur = Math.max(totalAudioSec + tailPadSec, list.length * minSceneSec);
  if (list.length === 1) {
    return [Number(totalVideoDur.toFixed(3))];
  }

  const weights = list.map((s) => estimateSceneSpeechWeight(s, lang));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || list.length;

  // Target proportional boundaries over the spoken audio duration
  const boundaries = [0];
  let accWeight = 0;
  for (let i = 0; i < list.length - 1; i++) {
    accWeight += weights[i];
    boundaries.push((accWeight / totalWeight) * totalAudioSec);
  }
  boundaries.push(totalVideoDur);

  // Snap internal boundaries to nearest detected silence midpoint within maxSnapSec
  const validSilences = (Array.isArray(silenceMidpoints) ? silenceMidpoints : []).filter(
    (t) => Number.isFinite(t) && t > 0.5 && t < totalAudioSec - 0.5
  );

  const effectiveMin = Math.min(minSceneSec, totalVideoDur / list.length);
  for (let i = 1; i < boundaries.length - 1; i++) {
    const target = boundaries[i];
    const minAllowed = boundaries[i - 1] + effectiveMin;
    const maxAllowed = totalVideoDur - (boundaries.length - 1 - i) * effectiveMin;

    let best = Math.max(minAllowed, Math.min(maxAllowed, target));
    let bestDist = maxSnapSec + 0.001;

    for (const sMid of validSilences) {
      if (sMid < minAllowed || sMid > maxAllowed) continue;
      const dist = Math.abs(sMid - target);
      if (dist < bestDist) {
        bestDist = dist;
        best = sMid;
      }
    }
    boundaries[i] = best;
  }

  const durations = [];
  for (let i = 0; i < list.length; i++) {
    durations.push(Number((boundaries[i + 1] - boundaries[i]).toFixed(3)));
  }
  return durations;
}

/**
 * Given desired visible scene segment durations [seg_0, ..., seg_{N-1}] and xfade duration,
 * returns exact per-clip encode durations so that:
 *   - transition `i` starts at exact cumulative boundary `t_i = sum(seg_0..seg_{i-1})`
 *   - total stitched video duration equals `sum(seg_0..seg_{N-1})`.
 */
export function computeXfadeClipDurations(segDurations, fadeDur = 0.35) {
  if (!Array.isArray(segDurations) || segDurations.length === 0) return [];
  if (segDurations.length === 1) return [Number(segDurations[0].toFixed(3))];
  return segDurations.map((d, idx) =>
    Number((idx < segDurations.length - 1 ? d + fadeDur : d).toFixed(3))
  );
}

/**
 * Multi-model Gemini TTS manager with:
 *   - Single-call narration consolidation
 *   - Per-model RPM pacing
 *   - Daily/404/403 exhaustion tracking + immediate failover
 *   - RPM 429 cooldown + failover/retry
 *   - In-run narration deduplication cache
 *   - Free zero-quota neural TTS fallback (edge-tts)
 *   - Ultimate graceful BGM-only fallback
 */
export function createGeminiTtsManager({
  models = DEFAULT_GEMINI_TTS_MODELS,
  apiKey = '',
  minSpacingMs = DEFAULT_TTS_RPM_SPACING_MS,
  maxRpmWaitMs = DEFAULT_MAX_RPM_WAIT_MS,
  fetchImpl = globalThis.fetch,
  nowFn = () => Date.now(),
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  edgeTtsFn = null,
  logger = console,
} = {}) {
  const modelOrder = Array.isArray(models) && models.length > 0 ? [...models] : [...DEFAULT_GEMINI_TTS_MODELS];
  const exhaustedModels = new Set();
  const cooldownUntil = new Map();
  const lastCallAt = new Map();
  const narrationCache = new Map(); // cacheKey -> Buffer (WAV)
  const stats = {
    geminiCalls: 0,
    geminiSuccessByModel: {},
    cacheHits: 0,
    edgeTtsFallbacks: 0,
    bgmOnlyFallbacks: 0,
  };

  async function paceForModel(model) {
    if (minSpacingMs <= 0) return;
    const prev = lastCallAt.get(model);
    if (prev == null) return;
    const elapsed = nowFn() - prev;
    if (elapsed < minSpacingMs) {
      const waitMs = minSpacingMs - elapsed;
      logger.log?.(`[TTS] RPM pacing: waiting ${(waitMs / 1000).toFixed(1)}s before reusing ${model}`);
      await sleepFn(waitMs);
    }
  }

  async function attemptGeminiModel(model, scenes, lang, { skipPacing = false } = {}) {
    const { script } = buildConsolidatedNarration(scenes, lang, {
      useInlinePauseTags: isGemini38TtsModel(model),
    });

    if (!skipPacing) {
      await paceForModel(model);
    }
    const req = buildGeminiTtsRequest(model, script, lang, apiKey);
    lastCallAt.set(model, nowFn());
    stats.geminiCalls += 1;

    let res;
    let payload;
    try {
      res = await fetchImpl(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body),
      });
      const text = await res.text();
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {
        payload = text;
      }
    } catch (netErr) {
      return {
        ok: false,
        error: { kind: 'transient', retryDelayMs: 2000, message: netErr?.message || String(netErr) },
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: classifyGeminiError(res.status, payload),
      };
    }

    const extracted = extractAudioFromGeminiResponse(payload, req.endpointKind);
    if (!extracted || !extracted.wavBuffer || extracted.wavBuffer.length < 100) {
      return {
        ok: false,
        status: res.status,
        error: { kind: 'transient', retryDelayMs: 1000, message: `Gemini ${model} returned empty audio payload` },
      };
    }

    return { ok: true, wavBuffer: extracted.wavBuffer };
  }

  async function synthesizeVideoNarration(scenes, lang = 'en', outWavPath = null) {
    const baseNarration = buildConsolidatedNarration(scenes, lang, { useInlinePauseTags: false });
    if (!baseNarration.script) {
      stats.bgmOnlyFallbacks += 1;
      return { mode: 'bgm_only', provider: 'none', model: null, wavPath: null, wavBuffer: null, reason: 'empty_script' };
    }

    // In-run deduplication: identical (lang, script) never consumes a second TTS call
    const cached = narrationCache.get(baseNarration.scriptHash);
    if (cached) {
      stats.cacheHits += 1;
      if (outWavPath) fs.writeFileSync(outWavPath, cached.wavBuffer);
      logger.log?.(`[TTS] Reused cached narration (${cached.provider}:${cached.model}) for hash ${baseNarration.scriptHash}`);
      return {
        mode: 'tts',
        provider: cached.provider,
        model: cached.model,
        wavPath: outWavPath,
        wavBuffer: cached.wavBuffer,
        fromCache: true,
      };
    }

    const failureReasons = [];

    // Tier 1: Multi-model Gemini TTS cascade
    if (apiKey) {
      const rpmDeferred = [];

      // Pass 1: try all non-exhausted models not currently on RPM cooldown
      for (const model of modelOrder) {
        if (exhaustedModels.has(model)) continue;

        const cd = cooldownUntil.get(model) || 0;
        if (cd > nowFn()) {
          rpmDeferred.push({ model, readyAt: cd });
          continue;
        }

        const attempt = await attemptGeminiModel(model, scenes, lang);
        if (attempt.ok) {
          stats.geminiSuccessByModel[model] = (stats.geminiSuccessByModel[model] || 0) + 1;
          narrationCache.set(baseNarration.scriptHash, {
            provider: 'gemini',
            model,
            wavBuffer: attempt.wavBuffer,
          });
          if (outWavPath) fs.writeFileSync(outWavPath, attempt.wavBuffer);
          logger.log?.(`[TTS] Synthesized full-video narration in 1 call via Gemini (${model})`);
          return {
            mode: 'tts',
            provider: 'gemini',
            model,
            wavPath: outWavPath,
            wavBuffer: attempt.wavBuffer,
            fromCache: false,
          };
        }

        const { kind, retryDelayMs, message } = attempt.error;
        failureReasons.push(`${model}:${kind}`);

        if (kind === 'quota_daily' || kind === 'model_unavailable') {
          exhaustedModels.add(model);
          logger.warn?.(
            `[TTS] Marking ${model} unavailable for rest of run (${kind}): ${String(message).slice(0, 180)}`
          );
        } else if (kind === 'rate_limit_minute') {
          const waitMs = Math.max(1000, Math.min(retryDelayMs || DEFAULT_TTS_RPM_SPACING_MS, maxRpmWaitMs));
          const readyAt = nowFn() + waitMs;
          cooldownUntil.set(model, readyAt);
          rpmDeferred.push({ model, readyAt });
          logger.warn?.(
            `[TTS] ${model} hit RPM limit; cooling down ${(waitMs / 1000).toFixed(1)}s and failing over to next model`
          );
        } else {
          logger.warn?.(`[TTS] ${model} failed (${kind}): ${String(message).slice(0, 180)}`);
        }
      }

      // Pass 2: if all immediate models failed and at least one non-exhausted model had an RPM cooldown,
      // wait for the earliest cooldown (capped at maxRpmWaitMs) and retry once.
      const retryable = rpmDeferred
        .filter((d) => !exhaustedModels.has(d.model))
        .sort((a, b) => a.readyAt - b.readyAt);

      if (retryable.length > 0) {
        const candidate = retryable[0];
        const waitMs = Math.max(0, candidate.readyAt - nowFn());
        if (waitMs <= maxRpmWaitMs) {
          if (waitMs > 0) {
            logger.log?.(`[TTS] All ready Gemini models busy; waiting ${(waitMs / 1000).toFixed(1)}s to retry ${candidate.model}`);
            await sleepFn(waitMs);
          }
          const retry = await attemptGeminiModel(candidate.model, scenes, lang, { skipPacing: true });
          if (retry.ok) {
            stats.geminiSuccessByModel[candidate.model] = (stats.geminiSuccessByModel[candidate.model] || 0) + 1;
            narrationCache.set(baseNarration.scriptHash, {
              provider: 'gemini',
              model: candidate.model,
              wavBuffer: retry.wavBuffer,
            });
            if (outWavPath) fs.writeFileSync(outWavPath, retry.wavBuffer);
            logger.log?.(`[TTS] Retry succeeded via Gemini (${candidate.model})`);
            return {
              mode: 'tts',
              provider: 'gemini',
              model: candidate.model,
              wavPath: outWavPath,
              wavBuffer: retry.wavBuffer,
              fromCache: false,
            };
          }
          if (retry.error.kind === 'quota_daily' || retry.error.kind === 'model_unavailable') {
            exhaustedModels.add(candidate.model);
          }
          failureReasons.push(`${candidate.model}:retry_${retry.error.kind}`);
        }
      }
    } else {
      failureReasons.push('no_gemini_api_key');
    }

    // Tier 2: Free zero-quota neural TTS fallback (edge-tts)
    if (typeof edgeTtsFn === 'function') {
      try {
        const edgeRes = await edgeTtsFn(baseNarration.script, lang, outWavPath);
        if (edgeRes && (edgeRes.wavBuffer || (outWavPath && fs.existsSync(outWavPath)))) {
          const wavBuffer = edgeRes.wavBuffer || fs.readFileSync(outWavPath);
          if (wavBuffer.length >= 100) {
            stats.edgeTtsFallbacks += 1;
            const voice = edgeRes.voice || EDGE_TTS_VOICES[lang]?.[0] || 'edge-tts';
            narrationCache.set(baseNarration.scriptHash, {
              provider: 'edge-tts',
              model: voice,
              wavBuffer,
            });
            if (outWavPath && !fs.existsSync(outWavPath)) {
              fs.writeFileSync(outWavPath, wavBuffer);
            }
            logger.warn?.(`[TTS] All Gemini TTS models exhausted; synthesized voiceover via zero-quota edge-tts (${voice})`);
            return {
              mode: 'tts',
              provider: 'edge-tts',
              model: voice,
              wavPath: outWavPath,
              wavBuffer,
              fromCache: false,
            };
          }
        }
      } catch (edgeErr) {
        failureReasons.push(`edge_tts:${edgeErr?.message || 'failed'}`);
        logger.warn?.(`[TTS] Zero-quota edge-tts fallback failed: ${edgeErr?.message || edgeErr}`);
      }
    }

    // Tier 3: Ultimate graceful safety net — BGM-only video with kinetic captions
    stats.bgmOnlyFallbacks += 1;
    logger.warn?.(
      `[TTS] All TTS providers exhausted/unavailable (${failureReasons.join(', ')}); falling back to BGM-only video with kinetic captions.`
    );
    return {
      mode: 'bgm_only',
      provider: 'none',
      model: null,
      wavPath: null,
      wavBuffer: null,
      reason: failureReasons.join(', ') || 'all_providers_exhausted',
    };
  }

  return {
    modelOrder,
    exhaustedModels,
    cooldownUntil,
    stats,
    synthesizeVideoNarration,
  };
}
