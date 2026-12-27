import http from 'http';
import express from 'express';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { dataStore } from '../dataStore';
import { createSocialRouter } from '../routes/socialRoutes';
import {
  buildTemplateCopy,
  evaluateEventSocialQuality,
  extractFeaturedSprites,
} from './socialCopyService';
import {
  buildOAuth1Header,
  getChannelCredentialsStatus,
  uploadVideoToX,
} from './socialPublisherService';
import {
  adjustForQuietHours,
  createDefaultSocialConfig,
  getIsoWeekKey,
  getSocialAutomationStatus,
  getUtcMondayIso,
  planPeriodicSummaryJobs,
  planSocialJobsForEvents,
  processDueSocialJobs,
  publishSingleJobNow,
  updateSocialAutomationConfig,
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
});
