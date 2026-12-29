import http from 'http';
import express from 'express';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { dataStore } from '../dataStore';
import { createSocialRouter } from '../routes/socialRoutes';
import {
  buildDefaultVideoScenes,
  buildTemplateCopy,
  evaluateEventSocialQuality,
  extractFeaturedSprites,
  formatEventDateRange,
  formatSpokenClause,
  generateSocialCopyBundle,
  localizePokemonName,
  localizeSpriteTag,
  resolveSocialInfographicArchetype,
  truncateAtBoundary,
} from './socialCopyService';
import {
  buildOAuth1Header,
  getChannelCredentialsStatus,
  uploadVideoToX,
} from './socialPublisherService';
import {
  adjustForQuietHours,
  clearSocialQueue,
  createDefaultSocialConfig,
  getIsoWeekKey,
  getSocialAutomationStatus,
  getUtcMondayIso,
  planPeriodicSummaryJobs,
  planSocialJobsForEvents,
  processDueSocialJobs,
  publishSingleJobNow,
  refreshQueuedSocialJobsForEvent,
  updateSocialAutomationConfig,
  uploadAndAttachWorkerBinary,
} from './socialQueueService';

const SAMPLE_EVENT = {
  eventID: 'new-years-2027-test',
  name: 'New Year’s 2027',
  eventType: 'event',
  start: '2026-12-29T10:00:00.000Z',
  end: '2027-01-04T20:00:00.000Z',
  localizedName: {
    en: 'New Year’s 2027',
    ja: 'ニューイヤー 2027',
  },
  localizedBonuses: {
    en: ['Guaranteed Lucky Trade limit increased to 55', '2,027 Stardust from Field Research'],
    ja: ['確定キラポケモンの上限数が55匹に増加', 'フィールドリサーチでほしのすな2,027個'],
  },
  extraData: {
    summaryPreview: {
      featuredPokemon: [
        {
          name: 'Pikachu',
          image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
          isShinyAvailable: true,
        },
        {
          name: 'Popplio',
          image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/728.png',
          isShinyAvailable: true,
        },
      ],
    },
  },
};

describe('Social Media Automation (Wave 1: IG EN, TikTok EN, X EN/JA)', () => {
  beforeEach(async () => {
    await dataStore.delete('social_automation_store');
  });

  it('passes Data Quality Gate for rich upcoming events and rejects expired or GBL events', () => {
    const nowMs = Date.parse('2026-12-27T12:00:00.000Z');
    const ok = evaluateEventSocialQuality(SAMPLE_EVENT, undefined, nowMs);
    expect(ok.passed).toBe(true);
    expect(ok.score).toBe(1);

    const expired = evaluateEventSocialQuality(
      { ...SAMPLE_EVENT, end: '2026-12-26T00:00:00.000Z' },
      undefined,
      nowMs
    );
    expect(expired.passed).toBe(false);

    const gbl = evaluateEventSocialQuality(
      { ...SAMPLE_EVENT, eventType: 'go-battle-league' },
      undefined,
      nowMs
    );
    expect(gbl.passed).toBe(false);
  });

  it('generates localized copy bundles across IG EN, TikTok EN (Format B scenes), X EN, and X JA', () => {
    const sprites = extractFeaturedSprites(SAMPLE_EVENT);
    expect(sprites.map((s) => s.dexId)).toEqual([25, 728]);

    const ig = buildTemplateCopy(SAMPLE_EVENT, undefined, 'instagram_en', 'pre_event');
    expect(ig.text).toContain('pogoevents.app/en/links');
    expect(ig.hashtags).toContain('#PokemonGO');

    const tt = buildTemplateCopy(SAMPLE_EVENT, undefined, 'tiktok_en', 'pre_event');
    expect(tt.videoScenes).toHaveLength(4);
    expect(tt.videoScenes?.[0].sprites.length).toBeGreaterThan(0);

    const xEn = buildTemplateCopy(SAMPLE_EVENT, undefined, 'x_en', 'breaking');
    expect(xEn.text).toContain('utm_source=x_en');
    expect(xEn.text.length).toBeLessThanOrEqual(280);
    expect(xEn.videoScenes).toHaveLength(4);

    const xJa = buildTemplateCopy(SAMPLE_EVENT, undefined, 'x_ja', 'breaking');
    expect(xJa.text).toContain('ニューイヤー 2027');
    expect(xJa.text).toContain('#ポケモンGO');
    expect(xJa.text).toContain('/ja/events/new-years-2027-test');
    expect(xJa.videoScenes).toHaveLength(4);
    expect(xJa.videoScenes?.[0].voiceover).toContain('ポケモンGO');
    expect(xJa.videoScenes?.[3].headline).toBe('POGOEVENTS.APP');

    // When xOmitUrlInTweet is enabled, X tweets omit https:// URLs to avoid X API link surcharge
    const xEnNoUrl = buildTemplateCopy(SAMPLE_EVENT, undefined, 'x_en', 'breaking', {
      xOmitUrlInTweet: true,
    });
    expect(xEnNoUrl.text).not.toMatch(/https?:\/\//i);
    expect(xEnNoUrl.text).toContain('link in bio');

    const xJaNoUrl = buildTemplateCopy(SAMPLE_EVENT, undefined, 'x_ja', 'breaking', {
      xOmitUrlInTweet: true,
    });
    expect(xJaNoUrl.text).not.toMatch(/https?:\/\//i);
    expect(xJaNoUrl.text).toContain('プロフのリンク');
  });

  it('shifts scheduled timestamps out of EN and JA quiet hours', () => {
    const cfg = createDefaultSocialConfig();

    // 06:00 UTC is inside EN quiet hours (03:00–12:00 UTC) -> should move to 13:00 UTC
    const enNight = Date.parse('2026-12-28T06:00:00.000Z');
    const enShifted = new Date(adjustForQuietHours(enNight, 'en', cfg));
    expect(enShifted.getUTCHours()).toBe(13);
    expect(enShifted.getUTCMinutes()).toBe(0);

    // 17:00 UTC (02:00 JST) is inside JA quiet hours (14:00–22:00 UTC) -> should move to 22:30 UTC (07:30 JST)
    const jaNight = Date.parse('2026-12-28T17:00:00.000Z');
    const jaShifted = new Date(adjustForQuietHours(jaNight, 'ja', cfg));
    expect(jaShifted.getUTCHours()).toBe(22);
    expect(jaShifted.getUTCMinutes()).toBe(30);
  });

  it('builds deterministic RFC 5849 OAuth 1.0a headers and reports credential readiness without leaking secrets', () => {
    const header = buildOAuth1Header(
      'POST',
      'https://api.twitter.com/2/tweets',
      {
        oauth2Token: '',
        apiKey: 'key',
        apiSecret: 'secret',
        accessToken: 'token',
        accessSecret: 'tokenSecret',
      },
      {},
      'fixednonce',
      '1700000000'
    );
    expect(header).toMatch(/^OAuth /);
    expect(header).toContain('oauth_signature_method="HMAC-SHA1"');
    expect(header).toContain('oauth_signature="');

    const creds = getChannelCredentialsStatus();
    expect(creds.map((c) => c.channel)).toEqual(['instagram_en', 'tiktok_en', 'x_en', 'x_ja']);
  });

  it('uploads MP4 video to X using v2 chunked initialize -> append -> finalize -> STATUS flow', async () => {
    const fakeVideoBytes = Buffer.alloc(10, 0x41);
    const stepsSeen: string[] = [];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === 'https://storage.googleapis.com/test/video.mp4') {
        return new Response(fakeVideoBytes, { status: 200 });
      }
      if (url === 'https://api.x.com/2/media/upload/initialize') {
        stepsSeen.push('INIT');
        return new Response(JSON.stringify({ data: { id: 'media-999' } }), { status: 200 });
      }
      if (url === 'https://api.x.com/2/media/upload/media-999/append') {
        stepsSeen.push('APPEND');
        return new Response(null, { status: 204 });
      }
      if (url === 'https://api.x.com/2/media/upload/media-999/finalize') {
        stepsSeen.push('FINALIZE');
        return new Response(
          JSON.stringify({
            data: { id: 'media-999', processing_info: { state: 'pending', check_after_secs: 1 } },
          }),
          { status: 200 }
        );
      }
      if (url.startsWith('https://api.x.com/2/media/upload?command=STATUS')) {
        stepsSeen.push('STATUS');
        return new Response(
          JSON.stringify({ data: { id: 'media-999', processing_info: { state: 'succeeded' } } }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    try {
      const mediaId = await uploadVideoToX(
        'https://storage.googleapis.com/test/video.mp4',
        { oauth2Token: 'oauth2-user-token', apiKey: '', apiSecret: '', accessToken: '', accessSecret: '' },
        { chunkSizeBytes: 4, pollDelayMs: 1 }
      );
      expect(mediaId).toBe('media-999');
      // 10 bytes with 4-byte chunks -> 3 APPEND calls
      expect(stepsSeen).toEqual(['INIT', 'APPEND', 'APPEND', 'APPEND', 'FINALIZE', 'STATUS']);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('enqueues Wave 1 + Wave 2 jobs with hard deduplication and publishes cleanly in dry_run mode', async () => {
    const nowMs = Date.parse('2026-12-27T14:00:00.000Z'); // ~44h before event start

    const first = await planSocialJobsForEvents(
      [SAMPLE_EVENT],
      {},
      [SAMPLE_EVENT.eventID],
      { nowMs, disableGemini: true }
    );
    // 4 channels * 2 waves (breaking + pre_event) = 8 jobs (subject to daily caps: IG/TT cap 2/day, X cap 6/day)
    expect(first.enqueued.length).toBeGreaterThanOrEqual(4);
    expect(first.enqueued.some((j) => j.channel === 'instagram_en')).toBe(true);
    expect(first.enqueued.some((j) => j.channel === 'tiktok_en')).toBe(true);
    expect(first.enqueued.some((j) => j.channel === 'x_en')).toBe(true);
    expect(first.enqueued.some((j) => j.channel === 'x_ja')).toBe(true);

    // Re-running planner must deduplicate 100%
    const second = await planSocialJobsForEvents(
      [SAMPLE_EVENT],
      {},
      [SAMPLE_EVENT.eventID],
      { nowMs, disableGemini: true }
    );
    expect(second.enqueued).toHaveLength(0);

    // Publish one job in dry-run mode
    const targetJob = first.enqueued[0];
    const pub = await publishSingleJobNow(targetJob.id, { forceDryRun: true });
    expect(pub.published).toBe(true);
    expect(pub.job?.status).toBe('published');
    expect(pub.job?.dryRunSimulated).toBe(true);

    // Process remaining due jobs at future timestamp
    const processed = await processDueSocialJobs({ nowMs: Date.parse('2026-12-30T00:00:00.000Z') });
    expect(processed.processed).toBeGreaterThan(0);
    expect(processed.published).toBe(processed.processed);

    const status = await getSocialAutomationStatus();
    expect(status.counts.published).toBeGreaterThanOrEqual(2);
  });

  describe('Periodic Weekly & Monthly Summaries', () => {
    const WEEKLY_EVENTS = [
      SAMPLE_EVENT,
      {
        eventID: 'mega-falinks-raids',
        name: 'Mega Falinks Raid Battles',
        eventType: 'raid-battles',
        start: '2026-12-29T10:00:00.000Z',
        end: '2027-01-05T10:00:00.000Z',
        localizedName: {
          en: 'Mega Falinks Raid Battles',
          ja: 'メガタイレーツ メガレイド',
        },
        extraData: {
          summaryPreview: {
            featuredPokemon: [
              {
                name: 'Falinks',
                image:
                  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/870.png',
                isShinyAvailable: true,
              },
            ],
          },
        },
      },
      {
        eventID: 'jan-community-day-2027',
        name: 'January 2027 Community Day',
        eventType: 'community-day',
        start: '2027-01-17T14:00:00.000Z',
        end: '2027-01-17T17:00:00.000Z',
        localizedName: {
          en: 'January 2027 Community Day',
          ja: '2027年1月コミュニティ・デイ',
        },
        extraData: {
          summaryPreview: {
            featuredPokemon: [
              {
                name: 'Sprigatito',
                image:
                  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/906.png',
                isShinyAvailable: true,
              },
            ],
          },
        },
      },
      {
        eventID: 'gbl-holiday-cup',
        name: 'GO Battle League: Holiday Cup',
        eventType: 'go-battle-league',
        start: '2026-12-28T21:00:00.000Z',
        end: '2027-01-04T21:00:00.000Z',
      },
    ];

    it('defaults enableWeeklySummary and enableMonthlySummary to true, including legacy persisted configs', async () => {
      const def = createDefaultSocialConfig();
      expect(def.enableWeeklySummary).toBe(true);
      expect(def.enableMonthlySummary).toBe(true);

      // Simulate legacy persisted store missing the two new flags
      const legacyConfig: any = { ...def };
      delete legacyConfig.enableWeeklySummary;
      delete legacyConfig.enableMonthlySummary;
      await dataStore.set('social_automation_store', {
        config: legacyConfig,
        jobs: [],
        lastPlannedAt: null,
        lastProcessedAt: null,
        lastRenderDispatchAt: null,
      });

      const status = await getSocialAutomationStatus();
      expect(status.config.enableWeeklySummary).toBe(true);
      expect(status.config.enableMonthlySummary).toBe(true);

      const updated = await updateSocialAutomationConfig({
        enableWeeklySummary: false,
        enableMonthlySummary: false,
      });
      expect(updated.enableWeeklySummary).toBe(false);
      expect(updated.enableMonthlySummary).toBe(false);
    });

    it('auto-plans weekly summary on Monday with prime slots, ISO week metadata, and hard dedup', async () => {
      expect(getUtcMondayIso(Date.parse('2026-12-30T12:00:00.000Z'))).toBe('2026-12-28');
      expect(getIsoWeekKey(Date.parse('2026-12-28T00:00:00.000Z'))).toBe('2026-W53');

      // Tuesday: should NOT auto-trigger weekly summary
      const tuesdayRes = await planPeriodicSummaryJobs(WEEKLY_EVENTS, {}, {
        nowMs: Date.parse('2026-12-29T01:00:00.000Z'),
        disableGemini: true,
      });
      expect(tuesdayRes.enqueued).toHaveLength(0);

      // Monday 01:00 UTC (10:00 JST): triggers weekly summary across all 4 channels
      const mondayEarlyMs = Date.parse('2026-12-28T01:00:00.000Z');
      const mondayRes = await planSocialJobsForEvents(WEEKLY_EVENTS, {}, [], {
        nowMs: mondayEarlyMs,
        disableGemini: true,
      });

      const weeklyJobs = mondayRes.enqueued.filter((j) => j.wave === 'weekly_summary');
      expect(weeklyJobs).toHaveLength(4);

      const xJa = weeklyJobs.find((j) => j.channel === 'x_ja')!;
      const igEn = weeklyJobs.find((j) => j.channel === 'instagram_en')!;
      const ttEn = weeklyJobs.find((j) => j.channel === 'tiktok_en')!;
      const xEn = weeklyJobs.find((j) => j.channel === 'x_en')!;

      expect(xJa.dedupeKey).toBe('weekly_summary:2026-12-28:x_ja');
      expect(igEn.dedupeKey).toBe('weekly_summary:2026-12-28:instagram_en');
      expect(xJa.eventID).toBe('weekly-summary-2026-W53');
      expect(xJa.scheduledFor).toBe('2026-12-28T03:00:00.000Z'); // 12:00 JST
      expect(igEn.scheduledFor).toBe('2026-12-28T16:30:00.000Z'); // 17:30 CET
      expect(ttEn.scheduledFor).toBe('2026-12-28T16:30:00.000Z');
      expect(xEn.scheduledFor).toBe('2026-12-28T16:30:00.000Z');

      expect(igEn.summaryMeta).toEqual({
        kind: 'weekly',
        periodKey: '2026-W53',
        referenceDate: '2026-12-28',
        eventCount: 2,
        headlineEvents: ['New Year’s 2027', 'Mega Falinks Raid Battles'],
      });
      expect(ttEn.videoScenes).toHaveLength(4);
      expect(xJa.videoScenes).toHaveLength(4);

      // Re-running on Monday deduplicates 100%
      const rerun = await planPeriodicSummaryJobs(WEEKLY_EVENTS, {}, {
        nowMs: Date.parse('2026-12-28T09:00:00.000Z'),
        disableGemini: true,
      });
      expect(rerun.enqueued).toHaveLength(0);
    });

    it('schedules past-slot weekly summaries into next valid non-quiet slot and bypasses GBL/daily cap starvation', async () => {
      // Pre-fill Monday daily cap for instagram_en (cap = 2) with regular pre_event jobs
      const mondayLateMs = Date.parse('2026-12-28T17:00:00.000Z'); // past both 03:00 UTC and 16:30 UTC; inside JA quiet hours (14-22 UTC)
      await updateSocialAutomationConfig({
        maxDailyPerChannel: { instagram_en: 1, tiktok_en: 1, x_en: 1, x_ja: 1 },
      });

      // Only GBL event in range — periodic summary should still NOT be rejected by GBL filter
      const gblOnly = [
        {
          eventID: 'gbl-only-week',
          name: 'GO Battle League: Master League',
          eventType: 'go-battle-league',
          start: '2026-12-28T10:00:00.000Z',
          end: '2027-01-03T10:00:00.000Z',
        },
      ];

      const res = await planPeriodicSummaryJobs(gblOnly, {}, {
        nowMs: mondayLateMs,
        disableGemini: true,
      });
      expect(res.enqueued).toHaveLength(4);

      const xJa = res.enqueued.find((j) => j.channel === 'x_ja')!;
      const igEn = res.enqueued.find((j) => j.channel === 'instagram_en')!;
      // 17:20 UTC is in JA quiet hours (14-22 UTC) -> shifted to 22:30 UTC (07:30 JST)
      expect(xJa.scheduledFor).toBe('2026-12-28T22:30:00.000Z');
      // 17:20 UTC is outside EN quiet hours -> schedules at 17:20 UTC
      expect(igEn.scheduledFor).toBe('2026-12-28T17:20:00.000Z');
    });

    it('auto-plans monthly summary on the 1st of the month and respects enableMonthlySummary flag', async () => {
      // Jan 2: should NOT trigger
      const jan2 = await planPeriodicSummaryJobs(WEEKLY_EVENTS, {}, {
        nowMs: Date.parse('2027-01-02T01:00:00.000Z'),
        disableGemini: true,
      });
      expect(jan2.enqueued).toHaveLength(0);

      // Disabled via config -> Jan 1 should NOT trigger
      await updateSocialAutomationConfig({ enableMonthlySummary: false });
      const disabledRes = await planPeriodicSummaryJobs(WEEKLY_EVENTS, {}, {
        nowMs: Date.parse('2027-01-01T01:00:00.000Z'),
        disableGemini: true,
      });
      expect(disabledRes.enqueued).toHaveLength(0);

      // Re-enable -> Jan 1 triggers monthly summary for 2027-01
      await updateSocialAutomationConfig({ enableMonthlySummary: true });
      const jan1 = await planSocialJobsForEvents(WEEKLY_EVENTS, {}, [], {
        nowMs: Date.parse('2027-01-01T01:00:00.000Z'),
        disableGemini: true,
      });
      const monthlyJobs = jan1.enqueued.filter((j) => j.wave === 'monthly_summary');
      expect(monthlyJobs).toHaveLength(4);

      const ig = monthlyJobs.find((j) => j.channel === 'instagram_en')!;
      const xJa = monthlyJobs.find((j) => j.channel === 'x_ja')!;
      expect(ig.dedupeKey).toBe('monthly_summary:2027-01:instagram_en');
      expect(xJa.dedupeKey).toBe('monthly_summary:2027-01:x_ja');
      expect(ig.eventID).toBe('monthly-summary-2027-01');
      expect(ig.summaryMeta).toEqual({
        kind: 'monthly',
        periodKey: '2027-01',
        referenceDate: '2027-01-01',
        eventCount: 3,
        headlineEvents: [
          'January 2027 Community Day',
          'New Year’s 2027',
          'Mega Falinks Raid Battles',
        ],
      });

      // Deduplicates on re-run
      const rerun = await planPeriodicSummaryJobs(WEEKLY_EVENTS, {}, {
        nowMs: Date.parse('2027-01-01T06:00:00.000Z'),
        disableGemini: true,
      });
      expect(rerun.enqueued).toHaveLength(0);
    });

    it('generates EN and JA captions and 4-scene video voiceover scripts for weekly & monthly summaries', () => {
      const summaryEvent = {
        eventID: 'monthly-summary-2027-01',
        name: 'January 2027 Monthly Summary',
        eventType: 'monthly_summary',
        start: '2027-01-01T00:00:00.000Z',
        end: '2027-01-31T23:59:59.999Z',
        localizedName: {
          en: 'January 2027 Monthly Summary',
          ja: '2027年1月 ポケモンGO月間まとめ',
        },
        localizedBonuses: {
          en: ['January 2027 Community Day', 'New Year’s 2027', 'Mega Falinks Raid Battles'],
          ja: ['2027年1月コミュニティ・デイ', 'ニューイヤー 2027', 'メガタイレーツ メガレイド'],
        },
      };
      const summaryMeta = {
        kind: 'monthly' as const,
        periodKey: '2027-01',
        referenceDate: '2027-01-01',
        eventCount: 3,
        headlineEvents: ['January 2027 Community Day', 'New Year’s 2027', 'Mega Falinks Raid Battles'],
      };

      const igMonthly = buildTemplateCopy(summaryEvent, undefined, 'instagram_en', 'monthly_summary', {
        summaryMeta,
      });
      expect(igMonthly.text).toContain('January 2027');
      expect(igMonthly.text).toContain('January 2027 Community Day');
      expect(igMonthly.targetUrl).toContain('/en/links');

      const ttWeekly = buildTemplateCopy(
        { ...summaryEvent, eventID: 'weekly-summary-2026-W53', start: '2026-12-28T00:00:00.000Z', end: '2027-01-03T23:59:59.999Z' },
        undefined,
        'tiktok_en',
        'weekly_summary',
        {
          summaryMeta: {
            kind: 'weekly',
            periodKey: '2026-W53',
            referenceDate: '2026-12-28',
            eventCount: 2,
            headlineEvents: ['New Year’s 2027', 'Mega Falinks Raid Battles'],
          },
        }
      );
      expect(ttWeekly.videoScenes).toHaveLength(4);
      expect(ttWeekly.videoScenes?.[0].voiceover).toContain('New Year’s 2027');
      expect(ttWeekly.tiktokTitle).toContain('This Week in Pokémon GO');

      const xEnMonthly = buildTemplateCopy(summaryEvent, undefined, 'x_en', 'monthly_summary', {
        summaryMeta,
        xOmitUrlInTweet: false,
      });
      expect(xEnMonthly.targetUrl).toContain('/en/events?utm_source=x_en');
      expect(xEnMonthly.text).toContain('JANUARY 2027 POKÉMON GO SCHEDULE');
      expect(xEnMonthly.text.length).toBeLessThanOrEqual(280);

      const xJaMonthly = buildTemplateCopy(summaryEvent, undefined, 'x_ja', 'monthly_summary', {
        summaryMeta,
        xOmitUrlInTweet: true,
      });
      expect(xJaMonthly.text).toContain('2027年1月のポケモンGO');
      expect(xJaMonthly.text).toContain('2027年1月コミュニティ・デイ');
      expect(xJaMonthly.text).not.toMatch(/https?:\/\//i);
      expect(xJaMonthly.videoScenes).toHaveLength(4);
      expect(xJaMonthly.videoScenes?.[0].voiceover).toContain('2027年1月');
      expect(xJaMonthly.videoScenes?.[1].voiceover).toContain('2027年1月コミュニティ・デイ');

      // Regression: JA weekly summary uses UTC calendar Mon–Sun (12月28日〜1月3日), NOT shifted to 1月4日 by UTC+9
      const xJaWeekly = buildTemplateCopy(
        {
          ...summaryEvent,
          eventID: 'weekly-summary-2026-W53',
          start: '2026-12-28T00:00:00.000Z',
          end: '2027-01-03T23:59:59.999Z',
        },
        undefined,
        'x_ja',
        'weekly_summary',
        {
          summaryMeta: {
            kind: 'weekly',
            periodKey: '2026-W53',
            referenceDate: '2026-12-28',
            eventCount: 2,
            headlineEvents: ['New Year’s 2027', 'Mega Falinks Raid Battles'],
          },
          xOmitUrlInTweet: true,
        }
      );
      expect(xJaWeekly.text).toContain('12月28日〜1月3日');
      expect(xJaWeekly.text).not.toContain('1月4日');
      expect(xJaWeekly.videoScenes?.[0].badge).toContain('12月28日〜1月3日');
      expect(xJaWeekly.videoScenes?.[0].voiceover).toContain('12月28日〜1月3日');
      expect(xJaWeekly.videoScenes?.[0].caption).toContain('12月28日〜1月3日');
      expect(xJaWeekly.videoScenes?.[0].voiceover).not.toContain('1月4日');
    });

    it('exposes POST /api/admin/social/enqueue-summary and PUT /api/admin/social/config via socialRoutes', async () => {
      const prevGemini = process.env.GEMINI_API_KEY;
      const prevGhToken = process.env.GITHUB_DISPATCH_TOKEN;
      const prevGhRepo = process.env.GITHUB_REPOSITORY;
      delete process.env.GEMINI_API_KEY;
      process.env.GITHUB_DISPATCH_TOKEN = 'test-gh-token';
      process.env.GITHUB_REPOSITORY = 'owner/repo';

      const dispatchCalls: string[] = [];
      const originalFetch = globalThis.fetch;
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url === 'https://api.github.com/repos/owner/repo/dispatches') {
          dispatchCalls.push(String(init?.body || ''));
          return new Response(null, { status: 204 });
        }
        return originalFetch(input, init);
      });

      const app = express();
      app.use(express.json());
      app.use(
        '/api/admin/social',
        createSocialRouter({
          requireAuth: (req, res, next) => {
            if (req.headers.authorization === 'Bearer admin-ok') return next();
            return res.status(401).json({ error: 'Unauthorized' });
          },
          isAdminRequest: (req) => req.headers.authorization === 'Bearer admin-ok',
          getEventsAndDetails: async () => ({ events: WEEKLY_EVENTS, detailsMap: {} }),
        })
      );

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      try {
        // 1. Unauthorized rejected
        const unauth = await fetch(`${baseUrl}/api/admin/social/enqueue-summary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'weekly' }),
        });
        expect(unauth.status).toBe(401);

        // 2. Invalid kind & invalid referenceDate rejected
        const badKind = await fetch(`${baseUrl}/api/admin/social/enqueue-summary`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'yearly' }),
        });
        expect(badKind.status).toBe(400);

        const badDate = await fetch(`${baseUrl}/api/admin/social/enqueue-summary`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'weekly', referenceDate: '2027-02-31' }),
        });
        expect(badDate.status).toBe(400);

        // 3. Valid weekly summary enqueue normalizes Wed 2026-12-30 -> Mon 2026-12-28 & dispatches render
        const weeklyRes = await fetch(`${baseUrl}/api/admin/social/enqueue-summary`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'weekly', referenceDate: '2026-12-30' }),
        });
        expect(weeklyRes.status).toBe(200);
        const weeklyJson: any = await weeklyRes.json();
        expect(weeklyJson.success).toBe(true);
        expect(weeklyJson.kind).toBe('weekly');
        expect(weeklyJson.periodKey).toBe('2026-W53');
        expect(weeklyJson.referenceDate).toBe('2026-12-28');
        expect(weeklyJson.enqueuedCount).toBe(4);
        expect(weeklyJson.dispatchedRender).toBe(true);
        expect(dispatchCalls).toHaveLength(1);

        // 4. Valid monthly summary enqueue with YYYY-MM
        const monthlyRes = await fetch(`${baseUrl}/api/admin/social/enqueue-summary`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'monthly', referenceDate: '2027-01' }),
        });
        expect(monthlyRes.status).toBe(200);
        const monthlyJson: any = await monthlyRes.json();
        expect(monthlyJson.kind).toBe('monthly');
        expect(monthlyJson.periodKey).toBe('2027-01');
        expect(monthlyJson.referenceDate).toBe('2027-01-01');
        expect(monthlyJson.enqueuedCount).toBe(4);

        // 5. PUT /api/admin/social/config updates enableWeeklySummary & enableMonthlySummary
        const cfgRes = await fetch(`${baseUrl}/api/admin/social/config`, {
          method: 'PUT',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ enableWeeklySummary: false, enableMonthlySummary: true }),
        });
        expect(cfgRes.status).toBe(200);
        const cfgJson: any = await cfgRes.json();
        expect(cfgJson.config.enableWeeklySummary).toBe(false);
        expect(cfgJson.config.enableMonthlySummary).toBe(true);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        fetchSpy.mockRestore();
        if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
        if (prevGhToken !== undefined) process.env.GITHUB_DISPATCH_TOKEN = prevGhToken;
        else delete process.env.GITHUB_DISPATCH_TOKEN;
        if (prevGhRepo !== undefined) process.env.GITHUB_REPOSITORY = prevGhRepo;
        else delete process.env.GITHUB_REPOSITORY;
      }
    });
  });

  describe('Infographic-Synced Voiceover, Smart Truncation & JA Localization', () => {
    it('truncates EN and JA strings cleanly at word/phrase boundaries without mid-word cuts', () => {
      const enCut = truncateAtBoundary(
        'Guaranteed Lucky Trade limit increased to 55 during New Year celebration',
        32,
        'en'
      );
      expect(enCut.length).toBeLessThanOrEqual(32);
      expect(enCut.endsWith('…')).toBe(true);
      // Must not chop "increased" mid-word into "incr…" or leave dangling "to…"
      expect(enCut).toBe('Guaranteed Lucky Trade limit…');

      const enDangling = truncateAtBoundary(
        'Boosted Stardust and Candy for catching Magikarp everywhere',
        31,
        'en'
      );
      expect(enDangling.length).toBeLessThanOrEqual(31);
      expect(enDangling).not.toMatch(/\b(?:for|and|to|of|the)…$/i);

      // JA: never cut inside a formatted number like 2,027
      const jaNum = truncateAtBoundary('フィールドリサーチでほしのすな2,027個を獲得できます', 18, 'ja');
      expect(jaNum.length).toBeLessThanOrEqual(18);
      expect(jaNum.endsWith('…')).toBe(true);
      expect(jaNum).not.toMatch(/2,?…$/);

      // JA: never cut mid-katakana word like "マックスマンデー" -> "マック…"
      const jaKata = truncateAtBoundary('ダイマックスコイキングのマックスマンデーが登場します', 17, 'ja');
      expect(jaKata.length).toBeLessThanOrEqual(17);
      expect(jaKata.endsWith('…')).toBe(true);
      expect(jaKata).not.toContain('マック…');
    });

    it('localizes Pokémon names (including forms/costumes) and sprite tags cleanly for JA', () => {
      expect(localizePokemonName('Magikarp', 'ja')).toBe('コイキング');
      expect(localizePokemonName('Dynamax Magikarp', 'ja')).toBe('ダイマックス コイキング');
      expect(localizePokemonName('Mega Falinks', 'ja')).toBe('メガタイレーツ');
      expect(localizePokemonName('Shadow Mewtwo', 'ja')).toBe('シャドウミュウツー');
      expect(localizePokemonName('Pikachu wearing party hat', 'ja')).toBe('ピカチュウ');

      expect(localizeSpriteTag('Shiny ✨', 'ja')).toBe('色違い ✨');
      expect(localizeSpriteTag('Featured', 'ja')).toBe('ピックアップ');
      expect(localizeSpriteTag('7km Egg ✨', 'ja')).toBe('7kmタマゴ ✨');
      expect(localizeSpriteTag('Research ✨', 'ja')).toBe('リサーチ ✨');

      const jaSprites = extractFeaturedSprites(SAMPLE_EVENT, undefined, 'ja');
      expect(jaSprites.map((s) => s.name)).toEqual(['ピカチュウ', 'アシマリ']);
      expect(jaSprites.every((s) => s.tag === '色違い ✨')).toBe(true);
    });

    it('syncs specialized single-slide posters (Max Monday, Spotlight, Community Day, Rocket) to slideIndex 0', () => {
      const maxMagikarp = {
        eventID: 'max-monday-magikarp-2026',
        name: 'Dynamax Magikarp during Max Monday',
        eventType: 'max-mondays',
        start: '2026-12-28T18:00:00.000Z',
        end: '2026-12-28T19:00:00.000Z',
        extraData: {
          summaryPreview: {
            featuredPokemon: [
              {
                name: 'Magikarp',
                dexId: 129,
                isShinyAvailable: true,
              },
            ],
          },
        },
      };

      expect(resolveSocialInfographicArchetype(maxMagikarp)).toBe('max');

      const enScenes = buildDefaultVideoScenes(maxMagikarp, undefined, 'en');
      expect(enScenes).toHaveLength(3);
      expect(enScenes.every((s) => s.slideIndex === 0)).toBe(true);
      expect(enScenes[0].voiceover).toContain('Dynamax Magikarp');
      expect(enScenes[1].voiceover).toContain('400 MP');
      expect(enScenes[1].voiceover).toContain('7,500 XP');
      expect(enScenes[2].voiceover).toContain('Pogo Events dot app');

      const jaScenes = buildDefaultVideoScenes(maxMagikarp, undefined, 'ja');
      expect(jaScenes).toHaveLength(3);
      expect(jaScenes.every((s) => s.slideIndex === 0)).toBe(true);
      expect(jaScenes[0].voiceover).toContain('ダイマックス コイキング');
      expect(jaScenes[1].voiceover).toContain('400 MP');
      expect(jaScenes[1].voiceover).toContain('色違い');
      expect(jaScenes[0].sprites[0].name).toBe('コイキング');
      expect(jaScenes[0].sprites[0].tag).toBe('色違い ✨');

      const spotlightEvent = {
        eventID: 'spotlight-pikachu',
        name: 'Pikachu Spotlight Hour',
        eventType: 'pokemon-spotlight-hour',
        start: '2026-12-29T18:00:00.000Z',
        end: '2026-12-29T19:00:00.000Z',
        extraData: {
          spotlight: { name: 'Pikachu', canBeShiny: true, bonus: '2× Catch Stardust' },
        },
      };
      const spotlightScenes = buildDefaultVideoScenes(spotlightEvent, undefined, 'en');
      expect(spotlightScenes).toHaveLength(3);
      expect(spotlightScenes.every((s) => s.slideIndex === 0)).toBe(true);
      expect(spotlightScenes[1].voiceover).toContain('2× Catch Stardust');

      const cdEvent = {
        eventID: 'cd-sprigatito',
        name: 'Sprigatito Community Day',
        eventType: 'community-day',
        start: '2027-01-17T14:00:00.000Z',
        end: '2027-01-17T17:00:00.000Z',
      };
      const cdScenes = buildDefaultVideoScenes(
        cdEvent,
        { featuredAttacks: [{ pokemon: 'Meowscarada', move: 'Frenzy Plant' }] },
        'en'
      );
      expect(cdScenes).toHaveLength(3);
      expect(cdScenes.every((s) => s.slideIndex === 0)).toBe(true);
      expect(cdScenes[1].voiceover).toContain('Frenzy Plant');

      const rocketEvent = {
        eventID: 'rocket-takeover-jan',
        name: 'Team GO Rocket Takeover: Shadow Mewtwo',
        eventType: 'team-go-rocket',
        start: '2027-01-15T10:00:00.000Z',
        end: '2027-01-19T20:00:00.000Z',
      };
      const rocketScenes = buildDefaultVideoScenes(rocketEvent, undefined, 'en');
      expect(rocketScenes).toHaveLength(3);
      expect(rocketScenes.every((s) => s.slideIndex === 0)).toBe(true);
      expect(rocketScenes[1].voiceover).toContain('Frustration');
    });

    it('maps multi-slide RaidInfographic (0,1,2) and EventInfographic (overview->spawns->raids->research) 1-to-1', () => {
      const raidEvent = {
        eventID: 'mega-falinks-raid',
        name: 'Mega Falinks Raid Battles',
        eventType: 'raid-battles',
        start: '2026-12-29T10:00:00.000Z',
        end: '2027-01-05T10:00:00.000Z',
      };
      const raidScenes = buildDefaultVideoScenes(raidEvent, undefined, 'en');
      expect(raidScenes).toHaveLength(3);
      expect(raidScenes.map((s) => s.slideIndex)).toEqual([0, 1, 2]);
      expect(raidScenes[0].voiceover).toContain('Mega Falinks');
      expect(raidScenes[2].voiceover).toContain('counters');

      const richEventDetails = {
        debuts: [{ name: 'Pikachu', dexId: 25, isShinyAvailable: true }],
        spawns: [{ name: 'Popplio', dexId: 728, isShinyAvailable: true }],
        raids: [{ name: 'Kyurem', dexId: 646, isShinyAvailable: true }],
        eggs: [{ distance: '7km', contents: [{ name: 'Pichu', dexId: 172 }] }],
      };
      const multiSlideEn = buildDefaultVideoScenes(SAMPLE_EVENT, richEventDetails, 'en');
      expect(multiSlideEn).toHaveLength(4);
      expect(multiSlideEn.map((s) => s.slideIndex)).toEqual([0, 1, 2, 3]);
      expect(multiSlideEn[1].voiceover).toContain('Pikachu');
      expect(multiSlideEn[2].voiceover).toContain('Kyurem');

      const multiSlideJa = buildDefaultVideoScenes(SAMPLE_EVENT, richEventDetails, 'ja');
      expect(multiSlideJa.map((s) => s.slideIndex)).toEqual([0, 1, 2, 3]);
      expect(multiSlideJa[1].voiceover).toContain('ピカチュウ');
      expect(multiSlideJa[2].voiceover).toContain('キュレム');
    });

    it('maps weekly/monthly summary slideIndex to pagination density and keeps EN voiceover punchy (45-68 words)', () => {
      const denseWeekMeta = {
        kind: 'weekly' as const,
        periodKey: '2026-W53',
        referenceDate: '2026-12-28',
        eventCount: 16,
        headlineEvents: [
          'New Year’s 2027',
          'Dynamax Magikarp during Max Monday',
          'Mega Falinks Raid Battles',
          'Pikachu Spotlight Hour',
        ],
      };
      const summaryEvent = {
        eventID: 'weekly-summary-2026-W53',
        name: 'Weekly Summary 2026-W53',
        eventType: 'weekly_summary',
        start: '2026-12-28T00:00:00.000Z',
        end: '2027-01-03T23:59:59.999Z',
      };

      const denseEn = buildDefaultVideoScenes(summaryEvent, undefined, 'en', 'weekly_summary', denseWeekMeta);
      expect(denseEn.map((s) => s.slideIndex)).toEqual([0, 1, 2, 3]);
      const totalWords = denseEn
        .map((s) => s.voiceover)
        .join(' ')
        .trim()
        .split(/\s+/).length;
      expect(totalWords).toBeGreaterThanOrEqual(42);
      expect(totalWords).toBeLessThanOrEqual(66);

      // 8-event week -> 2 balanced slides [0, 0, 1, 1]; 3-event week -> 1 slide [0, 0, 0, 0]
      const midEn = buildDefaultVideoScenes(summaryEvent, undefined, 'en', 'weekly_summary', {
        ...denseWeekMeta,
        eventCount: 8,
      });
      expect(midEn.map((s) => s.slideIndex)).toEqual([0, 0, 1, 1]);

      const lightEn = buildDefaultVideoScenes(summaryEvent, undefined, 'en', 'weekly_summary', {
        ...denseWeekMeta,
        eventCount: 3,
      });
      expect(lightEn.map((s) => s.slideIndex)).toEqual([0, 0, 0, 0]);

      // JA weekly summary auto-translates English fallback headline event titles
      const denseJa = buildDefaultVideoScenes(summaryEvent, undefined, 'ja', 'weekly_summary', denseWeekMeta);
      expect(denseJa[1].voiceover).toContain('ダイマックス コイキング');
      expect(denseJa[2].voiceover).toContain('メガタイレーツ');
    });

    it('preserves slideIndex and applies boundary-aware truncation when merging Gemini responses', async () => {
      const prevKey = process.env.GEMINI_API_KEY;
      process.env.GEMINI_API_KEY = 'test-gemini-key';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        tiktokTitle:
                          'New Year 2027 Pokémon GO Event Breakdown With Incredible Guaranteed Lucky Trade Bonuses And Exclusive Shiny Encounters All Week Long #PokemonGO #PoGo #Events',
                        hashtags: ['#PokemonGO', '#PoGoEvents'],
                        scenes: [
                          {
                            headline: 'NEW YEAR CELEBRATION WITH MASSIVE BONUS MULTIPLIERS',
                            subline: 'Guaranteed Lucky Trade limit increased to 55 plus exclusive stardust rewards',
                            voiceover: 'New Year 2027 is live right now with 55 guaranteed Lucky Trades!',
                            caption: 'Guaranteed Lucky Trade limit increased to 55 during this celebration week',
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

      try {
        const bundle = await generateSocialCopyBundle(
          SAMPLE_EVENT,
          { spawns: [{ name: 'Popplio', dexId: 728 }] },
          'tiktok_en',
          'pre_event'
        );
        expect(bundle.generatedBy).toBe('gemini');
        expect(bundle.videoScenes).toHaveLength(4);
        expect(bundle.videoScenes?.[0].slideIndex).toBe(0);
        expect(bundle.videoScenes?.[1].slideIndex).toBe(1);
        expect((bundle.tiktokTitle || '').length).toBeLessThanOrEqual(150);
        expect(bundle.videoScenes?.[0].headline.endsWith('…')).toBe(true);
        // Should not chop "MULTIPLIERS" into a broken fragment
        expect(bundle.videoScenes?.[0].headline).not.toMatch(/[A-Z]{2}MULTI…$/);
        expect((bundle.videoScenes?.[0].caption || '').length).toBeLessThanOrEqual(68);
        expect(bundle.videoScenes?.[0].caption).not.toMatch(/\bcelebrat…$/);
      } finally {
        fetchSpy.mockRestore();
        if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
        else delete process.env.GEMINI_API_KEY;
      }
    });

    it('avoids ellipsis cut-offs, double punctuation, nested JA quotes & duplicate bonuses in spoken voiceover', () => {
      const verboseEvent = {
        eventID: 'new-years-2027-verbose',
        name: 'New Year’s 2027',
        eventType: 'event',
        start: '2026-12-29T10:00:00.000',
        end: '2027-01-04T20:00:00.000',
        localizedName: {
          en: 'New Year’s 2027',
          ja: 'ニューイヤー 2027',
        },
        localizedBonuses: {
          en: [
            'Increased chance to encounter Shiny Abra, Shiny Aipom, Shiny Popplio, and many costumed friends during Field Research and Timed Research across the entire celebration.',
            'The number of guaranteed Lucky Pokémon received in a trade has been permanently increased from 45 to 55 during this celebration.',
          ],
          ja: [
            'フィールドリサーチやタイムチャレンジで「ケーシィ」「エイパム」「アシマリ」の色違いに出会いやすくなる特別ボーナスが実施されます。',
            'ポケモン交換で「確定キラポケモン」になる上限数が45匹から55匹に引き上げられます。',
          ],
        },
      };

      const conciseDetails = {
        bonuses: [
          {
            text: {
              en: 'Increased guaranteed Lucky Pokémon limit to 55',
              ja: '確定キラポケモンの上限数が55匹に増加',
            },
          },
          {
            text: {
              en: '2,027 Stardust from event Field Research',
              ja: 'イベント限定リサーチでほしのすな2,027個',
            },
          },
        ],
        spawns: [
          { name: 'Pikachu', dexId: 25, isShinyAvailable: true },
          { name: 'Popplio', dexId: 728, isShinyAvailable: true },
        ],
      };

      // 1. With concise structured details: prefers details.bonuses & never emits … or ….
      const enWithDetails = buildDefaultVideoScenes(verboseEvent, conciseDetails, 'en');
      for (const sc of enWithDetails) {
        expect(sc.voiceover).not.toContain('…');
        expect(sc.voiceover).not.toMatch(/…[.!?]/);
      }
      expect(enWithDetails[0].voiceover).toContain('55');
      // Scene 1 must not repeat Scene 0's bonus1
      expect(enWithDetails[1].voiceover).not.toContain('limit to 55');
      expect(enWithDetails[1].voiceover).toContain('Pikachu');

      // 2. Even without details (long raw event.localizedBonuses), spoken VO never emits `…`, nested `「`, or `も開催！`
      const enVerbose = buildDefaultVideoScenes(verboseEvent, undefined, 'en');
      for (const sc of enVerbose) {
        expect(sc.voiceover).not.toContain('…');
        expect(sc.voiceover).not.toMatch(/\.\./);
      }

      const jaVerbose = buildDefaultVideoScenes(verboseEvent, undefined, 'ja');
      for (const sc of jaVerbose) {
        expect(sc.voiceover).not.toContain('…');
        expect(sc.voiceover).not.toContain('も開催！');
        // No nested Japanese corner quotes like 「...「...」...」
        expect(sc.voiceover).not.toMatch(/「[^」]*「/);
      }

      // Direct unit check on formatSpokenClause
      expect(formatSpokenClause('Increased chance to encounter Shiny Abra, Shiny Aipom.', 60, 'en')).toBe(
        'Increased chance to encounter Shiny Abra, Shiny Aipom'
      );
      expect(formatSpokenClause('「ケーシィ」「エイパム」が出現。', 40, 'ja', { stripJaQuotes: true })).toBe(
        'ケーシィエイパムが出現'
      );
    });

    it('preserves floating local-time ISO calendar dates for JA/EN without +1 day JST drift', () => {
      // Floating local ISO (no Z/offset) like live new-years-2027
      expect(formatEventDateRange('2026-12-29T10:00:00.000', '2027-01-04T20:00:00.000', 'ja')).toBe(
        '12月29日〜1月4日'
      );
      expect(formatEventDateRange('2026-12-29T10:00:00.000', '2027-01-04T20:00:00.000', 'en')).toBe(
        'Dec 29 – Jan 4'
      );

      // Single-day floating local Max Monday event (18:00-19:00 local)
      const localMax = {
        eventID: 'max-monday-local',
        name: 'Dynamax Magikarp during Max Monday',
        eventType: 'max-mondays',
        start: '2026-12-28T18:00:00.000',
        end: '2026-12-28T19:00:00.000',
      };
      const jaLocalScenes = buildDefaultVideoScenes(localMax, undefined, 'ja');
      expect(jaLocalScenes[0].voiceover).toContain('12月28日');
      expect(jaLocalScenes[0].voiceover).toContain('18:00–19:00');
      expect(jaLocalScenes[0].voiceover).not.toContain('12月29日');
    });

    it('syncs weekly summary context chronologically with events starting Mon-Sun and pairs 2-slide VO 1-to-1', async () => {
      const liveLikeWeekEvents = [
        // Long-running multi-week events that started BEFORE Monday Dec 28 — must NOT pollute Weekly Summary!
        {
          eventID: 'summer-splash-carryover',
          name: 'Summer Splash 2026',
          eventType: 'season',
          start: '2026-12-01T10:00:00.000',
          end: '2027-03-01T10:00:00.000',
        },
        {
          eventID: 'winter-holiday-carryover',
          name: 'Winter Holiday Part 2',
          eventType: 'event',
          start: '2026-12-22T10:00:00.000',
          end: '2026-12-29T20:00:00.000',
        },
        // 6 real events starting during 2026-W53 (Mon Dec 28 -> Sun Jan 3)
        {
          eventID: 'max-magikarp',
          name: 'Dynamax Magikarp during Max Monday',
          eventType: 'max-mondays',
          start: '2026-12-28T18:00:00.000',
          end: '2026-12-28T19:00:00.000',
        },
        {
          eventID: 'new-years-2027',
          name: 'New Year’s 2027',
          eventType: 'event',
          start: '2026-12-29T10:00:00.000',
          end: '2027-01-04T20:00:00.000',
        },
        {
          eventID: 'forces-raid-hour',
          name: 'Tornadus, Thundurus, and Landorus Raid Hour',
          eventType: 'raid-hour',
          start: '2026-12-30T18:00:00.000',
          end: '2026-12-30T19:00:00.000',
        },
        // Same-day duplicate boss name (5-Star Raids vs Raid Hour) -> should deduplicate cleanly!
        {
          eventID: 'forces-5star',
          name: 'Tornadus, Thundurus, and Landorus in 5-Star Raids',
          eventType: 'raid-battles',
          start: '2026-12-30T10:00:00.000',
          end: '2027-01-05T10:00:00.000',
        },
        {
          eventID: 'mega-falinks',
          name: 'Mega Falinks Raid Battles',
          eventType: 'raid-battles',
          start: '2026-12-30T10:00:00.000',
          end: '2027-01-05T10:00:00.000',
        },
        {
          eventID: 'plusle-minun-spotlight',
          name: 'Plusle and Minun Spotlight Hour',
          eventType: 'pokemon-spotlight-hour',
          start: '2026-12-31T18:00:00.000',
          end: '2026-12-31T19:00:00.000',
        },
        {
          eventID: 'treecko-cd-classic',
          name: 'Treecko Community Day Classic',
          eventType: 'community-day',
          start: '2027-01-02T14:00:00.000',
          end: '2027-01-02T17:00:00.000',
        },
      ];

      const res = await planPeriodicSummaryJobs(liveLikeWeekEvents, {}, {
        nowMs: Date.parse('2026-12-28T01:00:00.000Z'),
        kind: 'weekly',
        referenceDate: '2026-12-28',
        manual: true,
        disableGemini: true,
      });

      const ttJob = res.enqueued.find((j) => j.channel === 'tiktok_en')!;
      expect(ttJob.summaryMeta?.eventCount).toBe(6);
      expect(ttJob.summaryMeta?.headlineEvents).not.toContain('Summer Splash 2026');
      expect(ttJob.summaryMeta?.headlineEvents).not.toContain('Winter Holiday Part 2');
      // Chronological Mon -> Sat order matching MonthSummaryInfographic!
      expect(ttJob.summaryMeta?.headlineEvents[0]).toBe('Dynamax Magikarp during Max Monday');
      expect(ttJob.summaryMeta?.headlineEvents[1]).toBe('New Year’s 2027');
      expect(ttJob.summaryMeta?.headlineEvents[5]).toBe('Treecko Community Day Classic');

      // 6 events -> 2 balanced slides: Scene 0 & 1 on Slide 0 (early week), Scene 2 & 3 on Slide 1 (late week)
      expect(ttJob.videoScenes?.map((s) => s.slideIndex)).toEqual([0, 0, 1, 1]);
      expect(ttJob.videoScenes?.[0].voiceover).toContain('Dynamax Magikarp');
      expect(ttJob.videoScenes?.[1].voiceover).toContain('New Year’s 2027');
      // Slide 2/2 (rows 3..5) starts at index 3 (Plusle/Minun or Mega Falinks) — NOT repeating early-week rows
      expect(ttJob.videoScenes?.[2].voiceover).toMatch(/Mega Falinks|Plusle and Minun|Treecko/);
    });

    it('never auto-enqueues Wave 1 breaking or Wave 2 pre_event for already-ongoing events', async () => {
      const nowMs = Date.parse('2026-12-27T21:30:00.000Z');
      const ongoingEvent = {
        ...SAMPLE_EVENT,
        eventID: 'ongoing-duolingo-2026',
        name: 'Pokémon GO and Duolingo Collaboration',
        start: '2026-11-17T10:00:00.000Z',
        end: '2026-12-31T23:59:00.000Z',
      };
      const futureEvent = {
        ...SAMPLE_EVENT,
        eventID: 'future-new-years-2027',
        start: '2026-12-29T10:00:00.000Z',
        end: '2027-01-04T20:00:00.000Z',
      };

      const res = await planSocialJobsForEvents(
        [ongoingEvent, futureEvent],
        {},
        [ongoingEvent.eventID, futureEvent.eventID],
        { nowMs, disableGemini: true }
      );

      expect(res.enqueued.some((j) => j.eventID === ongoingEvent.eventID)).toBe(false);
      expect(res.enqueued.some((j) => j.eventID === futureEvent.eventID)).toBe(true);
    });
  });

  describe('Job Preview, Edit, Re-render & Custom Media Upload API', () => {
    function createTestServer() {
      const app = express();
      app.use((req, res, next) => {
        if (/^\/api\/admin\/social\/jobs\/[^/]+\/upload-media$/.test(req.path)) {
          return next();
        }
        return express.json({ limit: '1mb' })(req, res, next);
      });
      app.use(
        '/api/admin/social',
        createSocialRouter({
          requireAuth: (req, res, next) => {
            if (req.headers.authorization === 'Bearer admin-ok') return next();
            return res.status(401).json({ error: 'Unauthorized' });
          },
          isAdminRequest: (req) => req.headers.authorization === 'Bearer admin-ok',
          getEventsAndDetails: async () => ({ events: [SAMPLE_EVENT], detailsMap: {} }),
        })
      );
      return http.createServer(app);
    }

    it('supports PATCH /jobs/:id (edit copy/hashtags/schedule/scenes, reject published, rerender: true)', async () => {
      const prevGhToken = process.env.GITHUB_DISPATCH_TOKEN;
      const prevGhRepo = process.env.GITHUB_REPOSITORY;
      process.env.GITHUB_DISPATCH_TOKEN = 'test-gh-token';
      process.env.GITHUB_REPOSITORY = 'owner/repo';

      const dispatchBodies: string[] = [];
      const originalFetch = globalThis.fetch;
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url === 'https://api.github.com/repos/owner/repo/dispatches') {
          dispatchBodies.push(String(init?.body || ''));
          return new Response(null, { status: 204 });
        }
        return originalFetch(input, init);
      });

      const server = createTestServer();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      try {
        const planned = await planSocialJobsForEvents([SAMPLE_EVENT], {}, [SAMPLE_EVENT.eventID], {
          nowMs: Date.parse('2026-12-27T14:00:00.000Z'),
          disableGemini: true,
        });
        const ttJob = planned.enqueued.find((j) => j.channel === 'tiktok_en')!;
        const igJob = planned.enqueued.find((j) => j.channel === 'instagram_en')!;
        dispatchBodies.length = 0;

        // Pre-attach rendered media so we verify normal PATCH preserves media while rerender: true clears it
        const attachRes = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}/media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoUrl: `https://pogoevents.app/api/social-media/${ttJob.id}/render.mp4`,
            markReady: true,
          }),
        });
        expect(attachRes.status).toBe(200);

        // 1. Unauthorized rejected
        const unauth = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Nope' }),
        });
        expect(unauth.status).toBe(401);

        // 2. Missing job -> 404
        const missing = await fetch(`${baseUrl}/api/admin/social/jobs/soc_nonexistent`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Missing' }),
        });
        expect(missing.status).toBe(404);

        // 3. Invalid scheduledFor / videoScenes rejected with 400
        const badSchedule = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ scheduledFor: 'not-a-date' }),
        });
        expect(badSchedule.status).toBe(400);

        const badScene = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoScenes: [{ headline: 'Bad', slideIndex: -1 }],
          }),
        });
        expect(badScene.status).toBe(400);

        // 4. Happy path edit (keeps rendered videoUrl & status='ready' when rerender is false)
        const originalSprites = ttJob.videoScenes?.[0]?.sprites || [];
        const editRes = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: 'Updated caption for New Year 2027!',
            hashtags: ['PokemonGO', '#PoGoEvents', '#pokemongo'],
            scheduledFor: '2026-12-28T18:30:00Z',
            videoScenes: [
              {
                slideIndex: 0,
                headline: 'CUSTOM HOOK HEADLINE',
                subline: 'Custom subline',
                caption: 'Custom bottom caption',
                voiceover: 'Custom voiceover script!',
                durationSec: 4.5,
              },
            ],
            rerender: false,
          }),
        });
        expect(editRes.status).toBe(200);
        const editJson: any = await editRes.json();
        expect(editJson.success).toBe(true);
        expect(editJson.dispatchedRender).toBe(false);
        expect(editJson.job.copyText).toBe('Updated caption for New Year 2027!');
        expect(editJson.job.hashtags).toEqual(['#PokemonGO', '#PoGoEvents']);
        expect(editJson.job.scheduledFor).toBe('2026-12-28T18:30:00.000Z');
        expect(editJson.job.status).toBe('ready');
        expect(editJson.job.videoUrl).toBe(
          `https://pogoevents.app/api/social-media/${ttJob.id}/render.mp4`
        );
        expect(editJson.job.videoScenes).toHaveLength(1);
        expect(editJson.job.videoScenes[0].headline).toBe('CUSTOM HOOK HEADLINE');
        expect(editJson.job.videoScenes[0].durationSec).toBe(4.5);
        expect(editJson.job.videoScenes[0].sprites).toEqual(originalSprites);
        expect(dispatchBodies).toHaveLength(0);

        // 5. PATCH with rerender: true clears stale media, resets queued & attempts=0, dispatches GitHub render
        const rerenderPatchRes = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            copyText: 'Edited & queued for fresh video!',
            rerender: true,
          }),
        });
        expect(rerenderPatchRes.status).toBe(200);
        const rerenderPatchJson: any = await rerenderPatchRes.json();
        expect(rerenderPatchJson.success).toBe(true);
        expect(rerenderPatchJson.dispatchedRender).toBe(true);
        expect(rerenderPatchJson.job.status).toBe('queued');
        expect(rerenderPatchJson.job.attempts).toBe(0);
        expect(rerenderPatchJson.job.videoUrl).toBeNull();
        expect(rerenderPatchJson.job.mediaUrls).toEqual([]);
        expect(rerenderPatchJson.job.lastError).toBeNull();
        expect(dispatchBodies).toHaveLength(1);

        // 6. Reject editing published jobs
        await publishSingleJobNow(igJob.id, { forceDryRun: true });
        const pubEditRes = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ copyText: 'Should fail' }),
        });
        expect(pubEditRes.status).toBe(400);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        fetchSpy.mockRestore();
        if (prevGhToken !== undefined) process.env.GITHUB_DISPATCH_TOKEN = prevGhToken;
        else delete process.env.GITHUB_DISPATCH_TOKEN;
        if (prevGhRepo !== undefined) process.env.GITHUB_REPOSITORY = prevGhRepo;
        else delete process.env.GITHUB_REPOSITORY;
      }
    });

    it('supports POST /jobs/:id/rerender with dispatch control and published-job guard', async () => {
      const prevGhToken = process.env.GITHUB_DISPATCH_TOKEN;
      const prevGhRepo = process.env.GITHUB_REPOSITORY;
      process.env.GITHUB_DISPATCH_TOKEN = 'test-gh-token';
      process.env.GITHUB_REPOSITORY = 'owner/repo';

      const dispatchBodies: string[] = [];
      const originalFetch = globalThis.fetch;
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url === 'https://api.github.com/repos/owner/repo/dispatches') {
          dispatchBodies.push(String(init?.body || ''));
          return new Response(null, { status: 204 });
        }
        return originalFetch(input, init);
      });

      const server = createTestServer();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      try {
        const planned = await planSocialJobsForEvents([SAMPLE_EVENT], {}, [SAMPLE_EVENT.eventID], {
          nowMs: Date.parse('2026-12-27T14:00:00.000Z'),
          disableGemini: true,
        });
        const igJob = planned.enqueued.find((j) => j.channel === 'instagram_en')!;
        const xJob = planned.enqueued.find((j) => j.channel === 'x_en')!;
        dispatchBodies.length = 0;

        await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mediaUrls: [`https://pogoevents.app/api/social-media/${igJob.id}/slide-1.png`],
            markReady: true,
          }),
        });

        // Rerender with dispatch: false clears media without calling GitHub
        const noDispatchRes = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/rerender`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({ dispatch: false }),
        });
        expect(noDispatchRes.status).toBe(200);
        const noDispatchJson: any = await noDispatchRes.json();
        expect(noDispatchJson.dispatchedRender).toBe(false);
        expect(noDispatchJson.job.status).toBe('queued');
        expect(noDispatchJson.job.mediaUrls).toEqual([]);
        expect(noDispatchJson.job.attempts).toBe(0);
        expect(dispatchBodies).toHaveLength(0);

        // Rerender with default dispatch triggers GitHub workflow
        const dispatchRes = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/rerender`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        expect(dispatchRes.status).toBe(200);
        const dispatchJson: any = await dispatchRes.json();
        expect(dispatchJson.dispatchedRender).toBe(true);
        expect(dispatchBodies).toHaveLength(1);
        expect(dispatchBodies[0]).toContain(igJob.id);

        // Published job cannot be re-rendered
        await publishSingleJobNow(xJob.id, { forceDryRun: true });
        const pubRes = await fetch(`${baseUrl}/api/admin/social/jobs/${xJob.id}/rerender`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        expect(pubRes.status).toBe(400);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        fetchSpy.mockRestore();
        if (prevGhToken !== undefined) process.env.GITHUB_DISPATCH_TOKEN = prevGhToken;
        else delete process.env.GITHUB_DISPATCH_TOKEN;
        if (prevGhRepo !== undefined) process.env.GITHUB_REPOSITORY = prevGhRepo;
        else delete process.env.GITHUB_REPOSITORY;
      }
    });

    it('supports POST /jobs/:id/upload-media with strict MIME/size/count validation and GCS upload', async () => {
      const uploadedPaths: Array<{ path: string; contentType: string; bytes: number }> = [];
      const uploadSpy = vi
        .spyOn(dataStore, 'uploadBinary')
        .mockImplementation(async (objectPath, buffer, contentType) => {
          uploadedPaths.push({ path: objectPath, contentType, bytes: buffer.length });
          return {
            uploaded: true,
            bucketName: 'test-bucket',
            objectPath,
            publicUrl: `https://storage.googleapis.com/test-bucket/${objectPath}`,
          };
        });

      const server = createTestServer();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      try {
        const planned = await planSocialJobsForEvents([SAMPLE_EVENT], {}, [SAMPLE_EVENT.eventID], {
          nowMs: Date.parse('2026-12-27T14:00:00.000Z'),
          disableGemini: true,
        });
        const igJob = planned.enqueued.find((j) => j.channel === 'instagram_en')!;
        const ttJob = planned.enqueued.find((j) => j.channel === 'tiktok_en')!;
        const xJob = planned.enqueued.find((j) => j.channel === 'x_en')!;

        const smallPngB64 = Buffer.from('fake-png-content').toString('base64');
        const smallMp4B64 = Buffer.from('fake-mp4-content').toString('base64');

        // 1. Unauthorized rejected
        const unauth = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [{ filename: 's1.png', mimeType: 'image/png', dataBase64: smallPngB64 }],
          }),
        });
        expect(unauth.status).toBe(401);

        // 2. Disallowed MIME type rejected
        const badMime = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [{ filename: 'xss.svg', mimeType: 'image/svg+xml', dataBase64: smallPngB64 }],
          }),
        });
        expect(badMime.status).toBe(400);

        // 3. Mixing image + video rejected
        const mixed = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [
              { filename: 's1.png', mimeType: 'image/png', dataBase64: smallPngB64 },
              { filename: 'v1.mp4', mimeType: 'video/mp4', dataBase64: smallMp4B64 },
            ],
          }),
        });
        expect(mixed.status).toBe(400);

        // 4. Too many images (> 10) rejected
        const tooMany = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: Array.from({ length: 11 }, (_, i) => ({
              filename: `s${i}.png`,
              mimeType: 'image/png',
              dataBase64: smallPngB64,
            })),
          }),
        });
        expect(tooMany.status).toBe(400);

        // 5. Image exceeding 10 MB decoded size cap rejected with 413
        const oversizedImageB64 = Buffer.alloc(10 * 1024 * 1024 + 64, 0x42).toString('base64');
        const tooBigImg = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [{ filename: 'huge.png', mimeType: 'image/png', dataBase64: oversizedImageB64 }],
          }),
        });
        expect(tooBigImg.status).toBe(413);
        expect(uploadedPaths).toHaveLength(0);

        // 6. Happy path: upload 2 PNG/WEBP carousel slides (supports data URI prefix)
        const imgRes = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [
              {
                filename: '../slide 1.png',
                mimeType: 'image/png',
                dataBase64: `data:image/png;base64,${smallPngB64}`,
              },
              {
                filename: 'slide-2.webp',
                mimeType: 'image/webp',
                dataBase64: smallPngB64,
              },
            ],
            replace: true,
          }),
        });
        expect(imgRes.status).toBe(200);
        const imgJson: any = await imgRes.json();
        expect(imgJson.success).toBe(true);
        expect(imgJson.job.status).toBe('ready');
        expect(imgJson.job.lastError).toBeNull();
        expect(imgJson.job.videoUrl).toBeNull();
        expect(imgJson.job.mediaUrls).toHaveLength(2);
        expect(imgJson.job.mediaUrls[0]).toMatch(
          new RegExp(`^https://pogoevents\\.app/api/social-media/${igJob.id}/custom-\\d+-1-slide_1\\.png$`)
        );
        expect(uploadedPaths[0].path).toMatch(
          new RegExp(`^social-media/${igJob.id}/custom-\\d+-1-slide_1\\.png$`)
        );

        // 7. Append another slide with replace: false
        const appendRes = await fetch(`${baseUrl}/api/admin/social/jobs/${igJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [{ filename: 'slide-3.jpg', mimeType: 'image/jpeg', dataBase64: smallPngB64 }],
            replace: false,
          }),
        });
        expect(appendRes.status).toBe(200);
        const appendJson: any = await appendRes.json();
        expect(appendJson.job.mediaUrls).toHaveLength(3);

        // 8. Happy path: upload MP4 video to TikTok job
        const vidRes = await fetch(`${baseUrl}/api/admin/social/jobs/${ttJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [{ filename: 'promo.mp4', mimeType: 'video/mp4', dataBase64: smallMp4B64 }],
          }),
        });
        expect(vidRes.status).toBe(200);
        const vidJson: any = await vidRes.json();
        expect(vidJson.success).toBe(true);
        expect(vidJson.job.status).toBe('ready');
        expect(vidJson.job.mediaUrls).toEqual([]);
        expect(vidJson.job.videoUrl).toMatch(
          new RegExp(`^https://pogoevents\\.app/api/social-media/${ttJob.id}/custom-\\d+-1-promo\\.mp4$`)
        );

        // 9. Reject upload on published job
        await publishSingleJobNow(xJob.id, { forceDryRun: true });
        const pubUpload = await fetch(`${baseUrl}/api/admin/social/jobs/${xJob.id}/upload-media`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-ok', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: [{ filename: 'v.mp4', mimeType: 'video/mp4', dataBase64: smallMp4B64 }],
          }),
        });
        expect(pubUpload.status).toBe(400);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        uploadSpy.mockRestore();
      }
    });
  });

  describe('Multi-Boss Distinct-Type Raid Video Scenes (Variant A) & Job Refresh', () => {
    const FORCES_OF_NATURE_EVENT = {
      eventID: 'raid-day-forces-of-nature-2026',
      name: 'Tornadus (Therian Forme), Thundurus (Therian Forme), Landorus (Therian Forme) Raid Day',
      eventType: 'raid-day',
      start: '2026-12-30T14:00:00.000',
      end: '2026-12-30T17:00:00.000',
      localizedName: {
        en: 'Tornadus, Thundurus & Landorus Raid Day',
        ja: 'トルネロス・ボルトロス・ランドロス レイド・デイ',
      },
      extraData: {
        raidbattles: {
          bosses: [
            {
              name: 'Tornadus (Therian Forme)',
              image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10019.png',
              canBeShiny: true,
              types: ['Flying'],
              minCp: 1760,
              maxCp: 1837,
              minBoostedCp: 2200,
              maxBoostedCp: 2296,
            },
            {
              name: 'Thundurus (Therian Forme)',
              image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10020.png',
              canBeShiny: true,
              types: ['Electric', 'Flying'],
              minCp: 2009,
              maxCp: 2091,
              minBoostedCp: 2512,
              maxBoostedCp: 2614,
            },
            {
              name: 'Landorus (Therian Forme)',
              image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10021.png',
              canBeShiny: true,
              types: ['Ground', 'Flying'],
              minCp: 2151,
              maxCp: 2241,
              minBoostedCp: 2689,
              maxBoostedCp: 2801,
            },
          ],
        },
      },
    };

    it('generates 4 Variant A video scenes covering ALL 3 bosses with flattened slideIndices [0, 2, 4, 5], exact 100% CP, and Raid Day copy in EN & JA', () => {
      const enScenes = buildDefaultVideoScenes(FORCES_OF_NATURE_EVENT, undefined, 'en');
      expect(enScenes).toHaveLength(4);
      expect(enScenes.map((s) => s.slideIndex)).toEqual([0, 2, 4, 5]);

      const fullEnVo = enScenes.map((s) => s.voiceover).join(' ');
      expect(fullEnVo).toContain('Tornadus');
      expect(fullEnVo).toContain('Thundurus');
      expect(fullEnVo).toContain('Landorus');
      expect(fullEnVo).toContain('1837');
      expect(fullEnVo).toContain('2091');
      expect(fullEnVo).toContain('2241');
      // Must NOT falsely say "Wednesday 6–7 PM Raid Hour" for a Raid Day!
      expect(fullEnVo.toLowerCase()).not.toContain('raid hour');

      const jaScenes = buildDefaultVideoScenes(FORCES_OF_NATURE_EVENT, undefined, 'ja');
      expect(jaScenes).toHaveLength(4);
      expect(jaScenes.map((s) => s.slideIndex)).toEqual([0, 2, 4, 5]);
      const fullJaVo = jaScenes.map((s) => s.voiceover).join(' ');
      expect(fullJaVo).toContain('トルネロス');
      expect(fullJaVo).toContain('ボルトロス');
      expect(fullJaVo).toContain('ランドロス');
      expect(fullJaVo).toContain('1837');
      expect(fullJaVo).toContain('2091');
      expect(fullJaVo).toContain('2241');
    });

    it('refreshQueuedSocialJobsForEvent regenerates queued job scenes with updated CP while skipping published jobs', async () => {
      const initialEvent = {
        ...FORCES_OF_NATURE_EVENT,
        extraData: {
          raidbattles: {
            bosses: [
              { name: 'Tornadus (Therian Forme)', canBeShiny: true, types: ['Flying'] },
              { name: 'Thundurus (Therian Forme)', canBeShiny: true, types: ['Electric', 'Flying'] },
              { name: 'Landorus (Therian Forme)', canBeShiny: true, types: ['Ground', 'Flying'] },
            ],
          },
        },
      };

      const planned = await planSocialJobsForEvents([initialEvent], {}, [], {
        waveOverride: 'pre_event',
        channelsOverride: ['tiktok_en', 'x_en'],
        disableGemini: true,
        bypassQualityGate: true,
        nowMs: Date.parse('2026-12-29T12:00:00.000Z'),
      });
      expect(planned.enqueued).toHaveLength(2);

      // Publish x_en job so only tiktok_en remains queued
      const xJob = planned.enqueued.find((j) => j.channel === 'x_en')!;
      await publishSingleJobNow(xJob.id, { forceDryRun: true });

      // Now refresh with full CP ranges populated
      const refreshed = await refreshQueuedSocialJobsForEvent(FORCES_OF_NATURE_EVENT, undefined, {
        disableGemini: true,
        dispatchRender: false,
      });
      expect(refreshed.updatedJobIds).toHaveLength(1);

      const status = await getSocialAutomationStatus();
      const ttJob = status.jobs.find((j) => j.channel === 'tiktok_en')!;
      const pubXJob = status.jobs.find((j) => j.id === xJob.id)!;

      expect(ttJob.status).toBe('queued');
      expect(ttJob.videoScenes?.map((s) => s.voiceover).join(' ')).toContain('2091');
      expect(pubXJob.status).toBe('published');
    });
  });

  describe('Anti-Duplicate Safeguards & Queue Clear', () => {
    it('prevents double-publishing the same job even when publishSingleJobNow is called concurrently or repeatedly', async () => {
      const nowMs = Date.parse('2026-12-27T14:00:00.000Z');
      const planned = await planSocialJobsForEvents([SAMPLE_EVENT], {}, [], {
        waveOverride: 'pre_event',
        channelsOverride: ['x_en'],
        disableGemini: true,
        nowMs,
      });
      expect(planned.enqueued).toHaveLength(1);
      const jobId = planned.enqueued[0].id;

      // Simulate two concurrent ticks (e.g. Cloud Scheduler + in-process cron) publishing the exact same job
      const [first, second] = await Promise.all([
        publishSingleJobNow(jobId, { forceDryRun: true }),
        publishSingleJobNow(jobId, { forceDryRun: true }),
      ]);

      const publishedCount = [first, second].filter((r) => r.published).length;
      const alreadyCount = [first, second].filter((r) => r.alreadyPublished).length;
      expect(publishedCount).toBe(1);
      expect(alreadyCount).toBe(1);

      // A third sequential call must also refuse to re-publish and must NOT increment attempts
      const third = await publishSingleJobNow(jobId, { forceDryRun: true });
      expect(third.published).toBe(false);
      expect(third.alreadyPublished).toBe(true);

      const status = await getSocialAutomationStatus();
      const job = status.jobs.find((j) => j.id === jobId)!;
      expect(job.status).toBe('published');
      expect(job.attempts).toBe(1);
    });

    it('skips redundant raid-hour events when a matching raid-battles rotation covers the same bosses', async () => {
      const nowMs = Date.parse('2026-12-29T10:00:00.000Z');
      const raidRotation = {
        eventID: 'raid-rotation-5-2026-12-30-tornadus-therian-forme',
        name: '5-Star Raid Battles: Tornadus, Thundurus, Landorus',
        eventType: 'raid-battles',
        start: '2026-12-30T10:00:00.000Z',
        end: '2027-01-05T10:00:00.000Z',
        localizedName: {
          en: '5-Star Raid Battles: Tornadus, Thundurus & Landorus',
          ja: '伝説レイド：トルネロス・ボルトロス・ランドロス',
        },
        extraData: {
          raidbattles: {
            bosses: [
              {
                name: 'Tornadus (Therian Forme)',
                image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10019.png',
                canBeShiny: true,
              },
              {
                name: 'Thundurus (Therian Forme)',
                image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10020.png',
                canBeShiny: true,
              },
              {
                name: 'Landorus (Therian Forme)',
                image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10021.png',
                canBeShiny: true,
              },
            ],
          },
        },
      };
      const raidHour = {
        eventID: 'raid-hour-2026-12-30-tornadus-therian-forme',
        name: 'Raid Hour: Tornadus, Thundurus, Landorus',
        eventType: 'raid-hour',
        start: '2026-12-30T18:00:00.000Z',
        end: '2026-12-30T19:00:00.000Z',
        extraData: {
          raidbattles: {
            bosses: [
              {
                name: 'Tornadus (Therian Forme)',
                image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10019.png',
                canBeShiny: true,
              },
              {
                name: 'Thundurus (Therian Forme)',
                image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10020.png',
                canBeShiny: true,
              },
              {
                name: 'Landorus (Therian Forme)',
                image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10021.png',
                canBeShiny: true,
              },
            ],
          },
        },
      };

      const planned = await planSocialJobsForEvents(
        [raidRotation, raidHour],
        {},
        [raidRotation.eventID, raidHour.eventID],
        { nowMs, disableGemini: true }
      );

      // Only raid-rotation-5 should be enqueued (4 channels, single pre_event wave — NOT breaking + pre_event, NOT raid-hour)
      expect(planned.enqueued).toHaveLength(4);
      expect(planned.enqueued.every((j) => j.eventID === raidRotation.eventID)).toBe(true);
      expect(planned.enqueued.every((j) => j.wave === 'pre_event')).toBe(true);
      expect(
        planned.skipped.some(
          (s) => s.eventID === raidHour.eventID && s.reason.includes('Raid Hour already covered')
        )
      ).toBe(true);
    });

    it('keeps multi-slide jobs queued until final slide (markReady: true) and never overwrites published jobs', async () => {
      const uploadSpy = vi
        .spyOn(dataStore, 'uploadBinary')
        .mockImplementation(async (destPath: string) => ({
          uploaded: true,
          publicUrl: `https://storage.googleapis.com/test-bucket/${destPath}`,
        }));

      try {
        const nowMs = Date.parse('2026-12-27T14:00:00.000Z');
        const planned = await planSocialJobsForEvents([SAMPLE_EVENT], {}, [], {
          waveOverride: 'pre_event',
          channelsOverride: ['instagram_en'],
          disableGemini: true,
          nowMs,
        });
        const jobId = planned.enqueued[0].id;
        const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

        // Slide 1 uploaded with markReady: false -> stays queued
        const slide1 = await uploadAndAttachWorkerBinary(jobId, fakePng, 'image/png', 'slide-1.png', {
          markReady: false,
        });
        expect(slide1.job?.status).toBe('queued');
        expect(slide1.job?.mediaUrls).toHaveLength(1);

        // Final slide uploaded with markReady: true -> transitions to ready
        const slide2 = await uploadAndAttachWorkerBinary(jobId, fakePng, 'image/png', 'slide-2.png', {
          markReady: true,
        });
        expect(slide2.job?.status).toBe('ready');
        expect(slide2.job?.mediaUrls).toHaveLength(2);

        // Once published, a late worker upload must NOT revert status back to ready
        await publishSingleJobNow(jobId, { forceDryRun: true });
        const lateSlide = await uploadAndAttachWorkerBinary(jobId, fakePng, 'image/png', 'slide-3.png', {
          markReady: true,
        });
        expect(lateSlide.job?.status).toBe('published');
        expect(lateSlide.job?.mediaUrls).toHaveLength(2);
      } finally {
        uploadSpy.mockRestore();
      }
    });

    it('clearSocialQueue clears pending jobs while preserving published jobs by default, and clears all when includePublished=true', async () => {
      const nowMs = Date.parse('2026-12-27T14:00:00.000Z');
      const planned = await planSocialJobsForEvents([SAMPLE_EVENT], {}, [], {
        waveOverride: 'pre_event',
        channelsOverride: ['instagram_en', 'tiktok_en', 'x_en'],
        disableGemini: true,
        nowMs,
      });
      expect(planned.enqueued).toHaveLength(3);

      // Publish 1 job, leave 2 queued
      await publishSingleJobNow(planned.enqueued[0].id, { forceDryRun: true });

      const pendingCleared = await clearSocialQueue();
      expect(pendingCleared.removedCount).toBe(2);
      expect(pendingCleared.remainingCount).toBe(1);

      const allCleared = await clearSocialQueue({ includePublished: true });
      expect(allCleared.removedCount).toBe(1);
      expect(allCleared.remainingCount).toBe(0);
    });
  });
});
