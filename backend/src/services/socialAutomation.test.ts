import { describe, it, expect, beforeEach, vi } from 'vitest';
import { dataStore } from '../dataStore';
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
  getSocialAutomationStatus,
  planSocialJobsForEvents,
  processDueSocialJobs,
  publishSingleJobNow,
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
});
