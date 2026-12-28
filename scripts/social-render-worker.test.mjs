import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  DEFAULT_GEMINI_TTS_MODELS,
  buildConsolidatedNarration,
  buildGeminiTtsRequest,
  classifyGeminiError,
  computeSceneDurations,
  computeXfadeClipDurations,
  createGeminiTtsManager,
  extractAudioFromGeminiResponse,
  getWavDurationFromBuffer,
  isRiffWavBuffer,
  parseModelList,
  parseSilenceMidpointsFromFfmpegOutput,
  pcmToWav,
} from './social-tts-utils.mjs';

import {
  buildFormatBSlideHtml,
  buildInfographicRenderUrl,
  captureInfographicSlides,
  createWorkerRunState,
  getInfographicCacheKey,
  parseSlideCountFromHtml,
  resolveFormatBTopBadge,
  resolveSceneSlideIndex,
  resolveSceneSlideIndices,
} from './social-render-worker.mjs';

const SAMPLE_SCENES_EN = [
  {
    id: 'scene1',
    headline: 'Tour Kickoff',
    voiceover: 'Pokemon GO Tour starts this weekend with boosted shiny odds!',
    caption: 'Tour starts this weekend',
  },
  {
    id: 'scene2',
    headline: 'Top Bonuses',
    voiceover: 'Grab double catch stardust and half hatch distance all event long',
    caption: '2x Stardust & 1/2 Hatch Distance',
  },
  {
    id: 'scene3',
    headline: 'Raid Bosses',
    voiceover: 'Five-star raids bring back legendary shiny hunters.',
    caption: 'Legendary Raids Return',
  },
  {
    id: 'scene4',
    headline: 'POGOEVENTS.APP',
    voiceover: 'Copy your search strings now on Pogo Events dot app!',
    caption: 'Full guide -> pogoevents.app',
  },
];

const SAMPLE_SCENES_JA = [
  {
    id: 'scene1',
    voiceover: 'ポケモンGOの注目イベントが今週末に開催されます',
    caption: '今週末開催',
  },
  {
    id: 'scene2',
    voiceover: 'ほしのすな2倍ボーナスを見逃すな！',
    caption: 'ほしのすな2倍',
  },
];

function makeFakePcm(durationSec = 10, sampleRate = 24000) {
  return Buffer.alloc(Math.round(durationSec * sampleRate * 2), 0x01);
}

function makeFakeWav(durationSec = 10, sampleRate = 24000) {
  return pcmToWav(makeFakePcm(durationSec, sampleRate), sampleRate, 1, 16);
}

function makeJsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return typeof body === 'string' ? body : JSON.stringify(body);
    },
  };
}

const silentLogger = { log() {}, warn() {}, error() {} };

describe('social-tts-utils: model list & single-call consolidation', () => {
  it('defaults to verified Gemini TTS cascade and supports GEMINI_TTS_MODELS override', () => {
    assert.deepEqual(parseModelList(undefined), DEFAULT_GEMINI_TTS_MODELS);
    assert.deepEqual(parseModelList('   '), DEFAULT_GEMINI_TTS_MODELS);
    assert.deepEqual(
      parseModelList(' gemini-3.8-flash-tts , gemini-2.5-flash-preview-tts, gemini-3.8-flash-tts '),
      ['gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts']
    );
  });

  it('consolidates 4 scenes into 1 smooth narration script (3.8 pause tags vs legacy newlines)', () => {
    const legacy = buildConsolidatedNarration(SAMPLE_SCENES_EN, 'en', { useInlinePauseTags: false });
    assert.equal(legacy.segments.length, 4);
    assert.ok(legacy.script.includes('\n\n'));
    assert.ok(!legacy.script.includes('<short pause>'));
    // Missing terminal period on scene 2 is auto-normalized
    assert.ok(legacy.segments[1].endsWith('.'));

    const g38 = buildConsolidatedNarration(SAMPLE_SCENES_EN, 'en', { useInlinePauseTags: true });
    assert.equal((g38.script.match(/<short pause>/g) || []).length, 3);
    assert.equal(g38.scriptHash, legacy.scriptHash);

    const ja = buildConsolidatedNarration(SAMPLE_SCENES_JA, 'ja', { useInlinePauseTags: false });
    assert.ok(ja.segments[0].endsWith('。'));
    assert.ok(ja.segments[1].endsWith('！'));
  });

  it('builds Interactions API request for Gemini 3.8 TTS (verbatim text + speech_metadata) and generateContent for 2.5/3.1', () => {
    const r38 = buildGeminiTtsRequest('gemini-3.8-flash-lite-tts', 'Hello trainers!', 'en', 'KEY123');
    assert.equal(r38.endpointKind, 'interactions');
    assert.ok(r38.url.endsWith('/v1beta/interactions'));
    assert.equal(r38.headers['x-goog-api-key'], 'KEY123');
    assert.equal(r38.body.model, 'gemini-3.8-flash-lite-tts');
    // Text MUST stay verbatim without legacy prompt prefix
    assert.equal(r38.body.input[0].content[0].text, 'Hello trainers!');
    assert.equal(r38.body.input[0].content[0].annotations[0].type, 'speech_metadata');
    assert.ok(r38.body.input[0].content[0].annotations[0].style.length > 5);

    const r25 = buildGeminiTtsRequest('gemini-2.5-flash-preview-tts', 'Hello trainers!', 'en', 'KEY123');
    assert.equal(r25.endpointKind, 'generateContent');
    assert.ok(r25.url.includes('/models/gemini-2.5-flash-preview-tts:generateContent'));
    assert.ok(r25.body.contents[0].parts[0].text.includes('Hello trainers!'));
    assert.equal(r25.body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Puck');
  });

  it('extracts WAV cleanly from Interactions API without double-wrapping and wraps raw PCM from generateContent', () => {
    const wav = makeFakeWav(4.5);
    const interResp = {
      steps: [
        {
          type: 'model_output',
          content: [{ type: 'audio', mime_type: 'audio/wav', data: wav.toString('base64') }],
        },
      ],
    };
    const out1 = extractAudioFromGeminiResponse(interResp, 'interactions');
    assert.ok(out1);
    assert.equal(isRiffWavBuffer(out1.wavBuffer), true);
    assert.equal(out1.wavBuffer.length, wav.length); // not double-wrapped
    assert.ok(Math.abs(getWavDurationFromBuffer(out1.wavBuffer) - 4.5) < 0.01);

    const pcm = makeFakePcm(3.0, 24000);
    const gcResp = {
      candidates: [
        {
          content: {
            parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm.toString('base64') } }],
          },
        },
      ],
    };
    const out2 = extractAudioFromGeminiResponse(gcResp, 'generateContent');
    assert.ok(out2);
    assert.equal(isRiffWavBuffer(out2.wavBuffer), true);
    assert.ok(Math.abs(getWavDurationFromBuffer(out2.wavBuffer) - 3.0) < 0.01);
  });

  it('parses WAV duration robustly even when a LIST chunk precedes the data chunk', () => {
    const pcm = makeFakePcm(2.5, 24000);
    const listBody = Buffer.from('INFOISFT\x04\x00\x00\x00Lavf');
    const listChunk = Buffer.alloc(8 + listBody.length);
    listChunk.write('LIST', 0);
    listChunk.writeUInt32LE(listBody.length, 4);
    listBody.copy(listChunk, 8);

    const canonical = pcmToWav(pcm, 24000, 1, 16);
    const headerFmt = canonical.subarray(0, 36);
    const dataChunk = canonical.subarray(36);
    const withList = Buffer.concat([headerFmt, listChunk, dataChunk]);
    withList.writeUInt32LE(withList.length - 8, 4);

    assert.ok(Math.abs(getWavDurationFromBuffer(withList) - 2.5) < 0.01);
  });
});

describe('social-tts-utils: error classification & multi-model failover', () => {
  it('classifies daily RPD 429, zero-limit 429, RPM 429, and 404/403 accurately', () => {
    const rpd = classifyGeminiError(429, {
      error: {
        code: 429,
        message: 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 10. Please retry in 54s.',
        status: 'RESOURCE_EXHAUSTED',
        details: [
          {
            violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '10' }],
          },
          { retryDelay: '54s' },
        ],
      },
    });
    assert.equal(rpd.kind, 'quota_daily');

    const zeroTier = classifyGeminiError(429, {
      error: {
        message: 'Quota exceeded, limit: 0 for model gemini-2.5-pro-preview-tts',
        status: 'RESOURCE_EXHAUSTED',
      },
    });
    assert.equal(zeroTier.kind, 'quota_daily');

    const rpm = classifyGeminiError(429, {
      error: {
        message: 'Quota exceeded for GenerateRequestsPerMinute. Please retry in 14.2s.',
        status: 'RESOURCE_EXHAUSTED',
        details: [{ retryDelay: '15s' }],
      },
    });
    assert.equal(rpm.kind, 'rate_limit_minute');
    assert.equal(rpm.retryDelayMs, 15_000);

    assert.equal(classifyGeminiError(404, { error: { message: 'Model not found' } }).kind, 'model_unavailable');
    assert.equal(classifyGeminiError(403, { error: { message: 'Permission denied' } }).kind, 'model_unavailable');
  });

  it('marks RPD-exhausted and 404 models exhausted for the rest of the run and fails over immediately', async () => {
    const calls = [];
    const wav = makeFakeWav(8);
    const fetchMock = async (url, init) => {
      const body = JSON.parse(init.body);
      const model = body.model || url.match(/models\/([^:]+):/)?.[1];
      calls.push(model);

      if (model === 'gemini-3.8-flash-lite-tts') {
        return makeJsonResponse(429, {
          error: {
            message: 'Quota exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier',
            status: 'RESOURCE_EXHAUSTED',
          },
        });
      }
      if (model === 'gemini-3.8-flash-tts') {
        return makeJsonResponse(404, { error: { message: 'Model not found' } });
      }
      return makeJsonResponse(200, {
        candidates: [
          {
            content: {
              parts: [{ inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } }],
            },
          },
        ],
      });
    };

    const mgr = createGeminiTtsManager({
      models: ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'],
      apiKey: 'test-key',
      minSpacingMs: 0,
      fetchImpl: fetchMock,
      logger: silentLogger,
    });

    // Job 1: tries model 1 (RPD 429), model 2 (404), succeeds on model 3 -> 1 single narration call per model!
    const res1 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en');
    assert.equal(res1.mode, 'tts');
    assert.equal(res1.provider, 'gemini');
    assert.equal(res1.model, 'gemini-3.1-flash-tts-preview');
    assert.ok(mgr.exhaustedModels.has('gemini-3.8-flash-lite-tts'));
    assert.ok(mgr.exhaustedModels.has('gemini-3.8-flash-tts'));
    assert.deepEqual(calls, [
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-tts-preview',
    ]);

    // Job 2 (different script): skips both exhausted models and goes straight to model 3!
    const res2 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_JA, 'ja');
    assert.equal(res2.model, 'gemini-3.1-flash-tts-preview');
    assert.deepEqual(calls, [
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-tts-preview',
      'gemini-3.1-flash-tts-preview',
    ]);
  });

  it('handles RPM 429 with cooldown failover and retries on single-model RPM throttling', async () => {
    let now = 100_000;
    const sleeps = [];
    const sleepMock = async (ms) => {
      sleeps.push(ms);
      now += ms;
    };

    let attemptCount = 0;
    const wav = makeFakeWav(6);
    const fetchMock = async () => {
      attemptCount += 1;
      if (attemptCount === 1) {
        return makeJsonResponse(429, {
          error: {
            message: 'Rate limit exceeded: RequestsPerMinute. Retry in 5s.',
            details: [{ retryDelay: '5s' }],
          },
        });
      }
      return makeJsonResponse(200, {
        candidates: [
          {
            content: {
              parts: [{ inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } }],
            },
          },
        ],
      });
    };

    const mgr = createGeminiTtsManager({
      models: ['gemini-2.5-flash-preview-tts'],
      apiKey: 'test-key',
      minSpacingMs: 21_000,
      fetchImpl: fetchMock,
      nowFn: () => now,
      sleepFn: sleepMock,
      logger: silentLogger,
    });

    const res = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en');
    assert.equal(res.mode, 'tts');
    assert.equal(res.model, 'gemini-2.5-flash-preview-tts');
    assert.equal(attemptCount, 2);
    assert.deepEqual(sleeps, [5000]);
    // Must NOT be permanently exhausted after a transient RPM 429
    assert.equal(mgr.exhaustedModels.has('gemini-2.5-flash-preview-tts'), false);
  });

  it('fails over immediately (0ms sleep) to next model on RPM 429 without permanently exhausting the throttled model', async () => {
    let now = 500_000;
    const sleeps = [];
    const calls = [];
    const wav = makeFakeWav(6);

    const mgr = createGeminiTtsManager({
      models: ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'],
      apiKey: 'test-key',
      minSpacingMs: 0,
      nowFn: () => now,
      sleepFn: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(init.body);
        calls.push(body.model);
        if (body.model === 'gemini-3.8-flash-lite-tts' && calls.length === 1) {
          return makeJsonResponse(429, {
            error: { message: 'GenerateRequestsPerMinute exceeded', details: [{ retryDelay: '12s' }] },
          });
        }
        return makeJsonResponse(200, {
          output_audio: { mime_type: 'audio/wav', data: wav.toString('base64') },
        });
      },
      logger: silentLogger,
    });

    const r1 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en');
    assert.equal(r1.model, 'gemini-3.8-flash-tts');
    assert.deepEqual(sleeps, []); // instant failover, no waiting
    assert.equal(mgr.exhaustedModels.has('gemini-3.8-flash-lite-tts'), false);

    // After 15s cooldown passes, primary model is eligible and succeeds again
    now += 15_000;
    const r2 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_JA, 'ja');
    assert.equal(r2.model, 'gemini-3.8-flash-lite-tts');
    assert.deepEqual(calls, ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
  });

  it('enforces per-model RPM pacing and deduplicates identical narrations via cache', async () => {
    let now = 1_000_000;
    const sleeps = [];
    const wav = makeFakeWav(5);
    let fetchCalls = 0;

    const mgr = createGeminiTtsManager({
      models: ['gemini-3.8-flash-lite-tts'],
      apiKey: 'test-key',
      minSpacingMs: 21_000,
      nowFn: () => now,
      sleepFn: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
      fetchImpl: async () => {
        fetchCalls += 1;
        return makeJsonResponse(200, {
          output_audio: { mime_type: 'audio/wav', data: wav.toString('base64') },
        });
      },
      logger: silentLogger,
    });

    // Call 1: 0ms wait
    const r1 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en');
    assert.equal(r1.fromCache, false);
    assert.deepEqual(sleeps, []);
    assert.equal(fetchCalls, 1);

    // Call 2 with identical narration: served from cache with 0 API calls & 0ms wait
    const r2 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en');
    assert.equal(r2.fromCache, true);
    assert.equal(fetchCalls, 1);
    assert.deepEqual(sleeps, []);

    // Call 3 with new narration 5s later: paces the remaining 16s to stay under 3 RPM
    now += 5000;
    const r3 = await mgr.synthesizeVideoNarration(SAMPLE_SCENES_JA, 'ja');
    assert.equal(r3.fromCache, false);
    assert.equal(fetchCalls, 2);
    assert.deepEqual(sleeps, [16_000]);
  });

  it('falls back to zero-quota edge-tts when all Gemini models are exhausted, and to BGM-only if edge-tts also fails', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-tts-test-'));
    try {
      const allDailyExhaustedFetch = async () =>
        makeJsonResponse(429, {
          error: { message: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier exceeded' },
        });

      const fakeEdgeWav = makeFakeWav(7);
      const outPath = path.join(tmpDir, 'out.wav');

      const mgrWithEdge = createGeminiTtsManager({
        models: ['gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'],
        apiKey: 'test-key',
        minSpacingMs: 0,
        fetchImpl: allDailyExhaustedFetch,
        edgeTtsFn: async (_script, lang, targetPath) => {
          fs.writeFileSync(targetPath, fakeEdgeWav);
          return { wavPath: targetPath, wavBuffer: fakeEdgeWav, voice: lang === 'ja' ? 'ja-JP-KeitaNeural' : 'en-US-AndrewMultilingualNeural' };
        },
        logger: silentLogger,
      });

      const resEdge = await mgrWithEdge.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en', outPath);
      assert.equal(resEdge.mode, 'tts');
      assert.equal(resEdge.provider, 'edge-tts');
      assert.equal(resEdge.model, 'en-US-AndrewMultilingualNeural');
      assert.equal(fs.existsSync(outPath), true);
      assert.equal(mgrWithEdge.stats.edgeTtsFallbacks, 1);

      // Now test ultimate safety net when edge-tts also fails -> must NOT throw, returns bgm_only
      const mgrBgmOnly = createGeminiTtsManager({
        models: ['gemini-2.5-flash-preview-tts'],
        apiKey: 'test-key',
        minSpacingMs: 0,
        fetchImpl: allDailyExhaustedFetch,
        edgeTtsFn: async () => {
          throw new Error('edge-tts not installed');
        },
        logger: silentLogger,
      });

      const resBgm = await mgrBgmOnly.synthesizeVideoNarration(SAMPLE_SCENES_EN, 'en');
      assert.equal(resBgm.mode, 'bgm_only');
      assert.equal(resBgm.provider, 'none');
      assert.equal(resBgm.wavPath, null);
      assert.equal(mgrBgmOnly.stats.bgmOnlyFallbacks, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('social-tts-utils: silence-snapped timing & xfade duration math', () => {
  it('parses FFmpeg silencedetect stderr and snaps scene transitions to natural pauses', () => {
    const ffmpegLog = [
      '[silencedetect @ 0x1] silence_start: 5.90',
      '[silencedetect @ 0x1] silence_end: 6.30 | silence_duration: 0.40',
      '[silencedetect @ 0x1] silence_start: 12.80',
      '[silencedetect @ 0x1] silence_end: 13.20 | silence_duration: 0.40',
      '[silencedetect @ 0x1] silence_start: 18.60',
      '[silencedetect @ 0x1] silence_end: 19.00 | silence_duration: 0.40',
    ].join('\n');

    const mids = parseSilenceMidpointsFromFfmpegOutput(ffmpegLog);
    assert.deepEqual(mids, [6.1, 13.0, 18.8]);

    const segs = computeSceneDurations(SAMPLE_SCENES_EN, 24.0, 'en', mids);
    assert.equal(segs.length, 4);
    const total = segs.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 24.6) < 0.01); // 24.0s audio + 0.6s tail pad

    // First boundary should snap cleanly to silence midpoint ~6.1s
    assert.ok(Math.abs(segs[0] - 6.1) < 0.01);

    // Xfade clip durations should reconstruct exact cumulative offsets & total duration
    const fadeDur = 0.35;
    const clips = computeXfadeClipDurations(segs, fadeDur);
    let acc = clips[0];
    for (let i = 1; i < clips.length; i++) {
      const offset = acc - fadeDur;
      acc = offset + clips[i];
    }
    assert.ok(Math.abs(acc - total) < 0.01);
  });

  it('computes comfortable readable scene durations in BGM-only mode (totalAudioSec = 0)', () => {
    const segs = computeSceneDurations(SAMPLE_SCENES_EN, 0, 'en');
    assert.equal(segs.length, 4);
    for (const d of segs) {
      assert.ok(d >= 3.8 && d <= 6.0, `Expected readable duration 3.8-6.0s, got ${d}`);
    }
  });
});

describe('social-render-worker: real-infographic slide-to-scene mapping & summaries', () => {
  it('always maps to slide 0 when only a single real infographic slide exists', () => {
    const scenesWithExplicit = [
      { id: 's1', slideIndex: 0 },
      { id: 's2', slideIndex: 1 },
      { id: 's3', slideIndex: 2 },
      { id: 's4' },
    ];
    assert.deepEqual(resolveSceneSlideIndices(scenesWithExplicit, 1), [0, 0, 0, 0]);
    assert.equal(resolveSceneSlideIndex({ slideIndex: 5 }, 2, 4, 1), 0);
    assert.equal(resolveSceneSlideIndex({ slideIndex: 2 }, 1, 3, 0), 0);
  });

  it('respects explicit scene.slideIndex clamped to available slides', () => {
    const eventScenes = [
      { id: 's1', slideIndex: 0 },
      { id: 's2', slideIndex: 1 },
      { id: 's3', slideIndex: 2 },
      { id: 's4', slideIndex: 0 },
    ];
    assert.deepEqual(resolveSceneSlideIndices(eventScenes, 3), [0, 1, 2, 0]);

    // 4 scenes with slideIndex [0, 1, 2, 3] clamped cleanly onto a 2-slide weekly summary
    const weeklyScenes = [
      { id: 's1', slideIndex: 0 },
      { id: 's2', slideIndex: 1 },
      { id: 's3', slideIndex: 2 },
      { id: 's4', slideIndex: 3 },
    ];
    assert.deepEqual(resolveSceneSlideIndices(weeklyScenes, 2), [0, 1, 1, 1]);
    assert.deepEqual(resolveSceneSlideIndices(weeklyScenes, 3), [0, 1, 2, 2]);
    assert.deepEqual(resolveSceneSlideIndices(weeklyScenes, 4), [0, 1, 2, 3]);
  });

  it('distributes scenes cleanly across multi-slide summaries when slideIndex is omitted or invalid', () => {
    const legacy4 = [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }];
    assert.deepEqual(resolveSceneSlideIndices(legacy4, 1), [0, 0, 0, 0]);
    assert.deepEqual(resolveSceneSlideIndices(legacy4, 2), [0, 0, 1, 1]);
    assert.deepEqual(resolveSceneSlideIndices(legacy4, 3), [0, 0, 1, 2]);
    assert.deepEqual(resolveSceneSlideIndices(legacy4, 4), [0, 1, 2, 3]);

    const mixedInvalid = [
      { id: 's1', slideIndex: -1 },
      { id: 's2', slideIndex: 1.5 },
      { id: 's3', slideIndex: '2' },
      { id: 's4', slideIndex: null },
    ];
    assert.deepEqual(resolveSceneSlideIndices(mixedInvalid, 4), [0, 1, 2, 3]);
  });

  it('extracts data-slide-count robustly from /render/infographic DOM snapshots', () => {
    assert.equal(
      parseSlideCountFromHtml('<div class="render-infographic-canvas" data-ready="true" data-slide-count="3"></div>'),
      3
    );
    // When canvas and poster both carry data-slide-count, takes the highest valid integer
    assert.equal(
      parseSlideCountFromHtml(
        '<div class="render-infographic-canvas" data-slide-count="1"><div class="month-summary-poster" data-slide-count="4"></div></div>'
      ),
      4
    );
    assert.equal(parseSlideCountFromHtml('<div>no slide attr</div>'), null);
    assert.equal(parseSlideCountFromHtml('<div data-slide-count="0"></div>'), null);
  });

  it('builds render URLs, cache keys, and localized top badges for events and weekly/monthly summaries', () => {
    const eventJob = { eventID: 'max-monday-magikarp', lang: 'en', wave: 'pre_event' };
    assert.equal(
      buildInfographicRenderUrl(eventJob, 0, 'https://pogoevents.app'),
      'https://pogoevents.app/render/infographic?event=max-monday-magikarp&lang=en&slide=0'
    );
    assert.equal(getInfographicCacheKey(eventJob), 'event:max-monday-magikarp:en');
    assert.equal(resolveFormatBTopBadge(eventJob, 'en'), 'EVENT GUIDE');
    assert.equal(resolveFormatBTopBadge(eventJob, 'ja'), 'イベントガイド');

    const weeklyJob = {
      wave: 'weekly_summary',
      lang: 'en',
      summaryMeta: { kind: 'weekly', periodKey: '2026-W53', referenceDate: '2026-12-28' },
    };
    assert.equal(
      buildInfographicRenderUrl(weeklyJob, 2, 'https://pogoevents.app'),
      'https://pogoevents.app/render/infographic?mode=weekly&date=2026-12-28&lang=en&slide=2'
    );
    assert.equal(getInfographicCacheKey(weeklyJob), 'weekly:2026-W53:en');
    assert.equal(resolveFormatBTopBadge(weeklyJob, 'en'), 'WEEKLY SUMMARY');
    assert.equal(resolveFormatBTopBadge(weeklyJob, 'ja'), '週間まとめ');

    const monthlyJob = {
      wave: 'monthly_summary',
      lang: 'ja',
      summaryMeta: { kind: 'monthly', periodKey: '2027-01', referenceDate: '2027-01-01' },
    };
    assert.equal(
      buildInfographicRenderUrl(monthlyJob, 1, 'https://pogoevents.app'),
      'https://pogoevents.app/render/infographic?mode=monthly&date=2027-01-01&lang=ja&slide=1'
    );
    assert.equal(getInfographicCacheKey(monthlyJob), 'monthly:2027-01:ja');
    assert.equal(resolveFormatBTopBadge(monthlyJob, 'en'), 'MONTHLY SUMMARY');
    assert.equal(resolveFormatBTopBadge(monthlyJob, 'ja'), '月間まとめ');
  });

  it('builds 1080x1920 Format B HTML showcasing the real infographic PNG with blurred poster backdrop and synced caption', () => {
    const fakeUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
    const htmlEn = buildFormatBSlideHtml(
      {
        id: 'scene2',
        badge: 'WEEK HIGHLIGHTS',
        headline: 'Dense Week Ahead',
        caption: 'Monday Dynamax Magikarp kicks off 16 stacked events!',
        accent: '#38bdf8',
      },
      {
        infographicDataUri: fakeUri,
        sceneIndex: 1,
        totalScenes: 4,
        slideIndex: 1,
        totalSlides: 3,
        topBadge: 'WEEKLY SUMMARY',
        lang: 'en',
      }
    );

    assert.ok(htmlEn.includes('class="bg-poster-blur"'));
    assert.ok(htmlEn.includes(`src="${fakeUri}"`));
    assert.ok(htmlEn.includes('width: 1000px;'));
    assert.ok(htmlEn.includes('height: 1250px;'));
    assert.ok(htmlEn.includes('WEEKLY SUMMARY'));
    assert.ok(htmlEn.includes('SLIDE 2/3'));
    assert.ok(htmlEn.includes('WEEK HIGHLIGHTS'));
    assert.ok(htmlEn.includes('Monday Dynamax Magikarp kicks off 16 stacked events!'));
    // Must not render legacy synthetic sprite cards
    assert.ok(!htmlEn.includes('sprite-card'));

    // Single-slide JA poster hides slide pill and renders JA badge + Noto Sans JP
    const htmlJa = buildFormatBSlideHtml(
      {
        id: 'scene1',
        badge: 'イベントガイド',
        caption: 'ダイマックスコイキングが月曜18時に登場！',
        accent: '#a855f7',
      },
      {
        infographicDataUri: fakeUri,
        sceneIndex: 0,
        totalScenes: 3,
        slideIndex: 0,
        totalSlides: 1,
        topBadge: 'イベントガイド',
        lang: 'ja',
      }
    );
    assert.ok(htmlJa.includes('Noto+Sans+JP'));
    assert.ok(htmlJa.includes('display=block'));
    assert.ok(htmlJa.includes('Noto Sans CJK JP'));
    assert.ok(htmlJa.includes('Noto Color Emoji'));
    assert.ok(htmlJa.includes('イベントガイド'));
    assert.ok(!htmlJa.includes('class="slide-pill"'));
    // Kicker hidden when scene.badge duplicates topBadge
    assert.ok(!htmlJa.includes('class="caption-kicker"'));
  });

  it('captures multi-slide weekly summary once, deduplicates identical slides, and reuses cached PNGs across IG and Format B', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-slides-test-'));
    try {
      const runState = createWorkerRunState(tmpDir);
      const weeklyJob = {
        id: 'job-weekly-ig',
        wave: 'weekly_summary',
        lang: 'en',
        summaryMeta: { kind: 'weekly', periodKey: '2026-W53', referenceDate: '2026-12-28' },
      };

      const capturedUrls = [];
      let probeCalls = 0;

      const fakeDetect = () => {
        probeCalls += 1;
        return 3;
      };
      const fakeScreenshot = (url, outPath) => {
        capturedUrls.push(url);
        const slideMatch = url.match(/slide=(\d+)/);
        const slideIdx = slideMatch ? Number(slideMatch[1]) : 0;
        // Distinct payload per slide (>= 15KB threshold bypassed via minPngBytes=16)
        fs.writeFileSync(outPath, Buffer.from(`REAL-INFOGRAPHIC-SLIDE-${slideIdx}-${'X'.repeat(64)}`));
      };

      // First capture (e.g. IG carousel job)
      const slides1 = await captureInfographicSlides(weeklyJob, runState, {
        siteUrl: 'http://127.0.0.1:3099',
        minPngBytes: 16,
        detectSlideCountFn: fakeDetect,
        screenshotFn: fakeScreenshot,
        logger: silentLogger,
      });

      assert.equal(probeCalls, 1);
      assert.equal(slides1.length, 3);
      assert.equal(capturedUrls.length, 3);
      assert.ok(capturedUrls[0].endsWith('mode=weekly&date=2026-12-28&lang=en&slide=0'));
      assert.ok(capturedUrls[1].endsWith('mode=weekly&date=2026-12-28&lang=en&slide=1'));
      assert.ok(capturedUrls[2].endsWith('mode=weekly&date=2026-12-28&lang=en&slide=2'));

      // Second capture for Format B video job of the same weekly summary -> 100% cache hit!
      const videoJob = {
        ...weeklyJob,
        id: 'job-weekly-tiktok',
        channel: 'tiktok_en',
        mediaFormat: 'video_format_b',
      };
      const slides2 = await captureInfographicSlides(videoJob, runState, {
        siteUrl: 'http://127.0.0.1:3099',
        minPngBytes: 16,
        detectSlideCountFn: fakeDetect,
        screenshotFn: fakeScreenshot,
        logger: silentLogger,
      });

      assert.deepEqual(slides2, slides1);
      assert.equal(probeCalls, 1);
      assert.equal(capturedUrls.length, 3); // Zero additional Chrome captures!

      // Fallback probe failure deduplicates identical trailing slides cleanly
      const singleSlideEvent = { id: 'job-max', eventID: 'max-magikarp', lang: 'en' };
      const singleUrls = [];
      const singleSlides = await captureInfographicSlides(singleSlideEvent, runState, {
        siteUrl: 'http://127.0.0.1:3099',
        minPngBytes: 16,
        detectSlideCountFn: () => null,
        screenshotFn: (url, outPath) => {
          singleUrls.push(url);
          // Every slide returns identical bytes -> single-slide poster
          fs.writeFileSync(outPath, Buffer.from(`IDENTICAL-SINGLE-SLIDE-${'Y'.repeat(64)}`));
        },
        logger: silentLogger,
      });

      assert.equal(singleSlides.length, 1);
      // Stops immediately after seeing slide 1 duplicate slide 0 (2 screenshots instead of 3)
      assert.equal(singleUrls.length, 2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
