import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { dataStore } from '../dataStore';
import {
  computeContentHash,
  extractEventDatesFromText,
  extractMonthlyInfographicUrls,
  getOfficialNewsCacheStoreKey,
  ingestOfficialPokemonGoNews,
  ingestOfficialSeasonPage,
  ingestSingleOfficialArticle,
  isNonEventNewsArticle,
  isOfficialArticleUrl,
  parseOfficialNewsArticleDeterministic,
  parseOfficialNewsListingHtml,
  parseOfficialSeasonPageHtml
} from './officialNewsIngest';
import { GEMINI_PRIMARY_MODEL } from '../ai/aiFallbackIngest';

describe('Official Pokémon GO News + Gemini 2.5 Hybrid Ingest', () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalGoogleKey = process.env.GOOGLE_AI_KEY;

  beforeEach(async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_AI_KEY;
    await dataStore.delete(getOfficialNewsCacheStoreKey());
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await dataStore.delete(getOfficialNewsCacheStoreKey());
    if (originalGeminiKey !== undefined) process.env.GEMINI_API_KEY = originalGeminiKey;
    else delete process.env.GEMINI_API_KEY;
    if (originalGoogleKey !== undefined) process.env.GOOGLE_AI_KEY = originalGoogleKey;
    else delete process.env.GOOGLE_AI_KEY;
    vi.restoreAllMocks();
  });

  it('parses official pokemongo.com/en/news listing HTML accurately', () => {
    const html = `
      <html><body>
        <main>
          <a href="/en/news/beldum-community-day-2026">
            <h3>December 6, 2026 Community Day: Beldum</h3>
          </a>
          <a href="https://pokemongo.com/en/news/mega-rayquaza-raid-day">
            <h3>Mega Rayquaza Raid Day</h3>
          </a>
        </main>
      </body></html>
    `;

    const items = parseOfficialNewsListingHtml(html);
    expect(items).toHaveLength(2);
    expect(items[0].url).toBe('https://pokemongo.com/en/news/beldum-community-day-2026');
    expect(items[0].slug).toBe('beldum-community-day-2026');
    expect(items[0].title).toBe('Community Day: Beldum');
    expect(items[1].url).toBe('https://pokemongo.com/en/news/mega-rayquaza-raid-day');
  });

  it('extracts dates cleanly and returns null when dates are unannounced', () => {
    const single = extractEventDatesFromText(
      'Sunday, December 6, 2026, from 2:00 p.m. to 5:00 p.m. local time'
    );
    expect(single.start).toBe('2026-12-06T14:00:00.000');
    expect(single.end).toBe('2026-12-06T17:00:00.000');

    const multi = extractEventDatesFromText(
      'December 10, 2026, at 10:00 a.m. to December 15, 2026, at 8:00 p.m. local time'
    );
    expect(multi.start).toBe('2026-12-10T10:00:00.000');
    expect(multi.end).toBe('2026-12-15T20:00:00.000');

    const missing = extractEventDatesFromText('Stay tuned for more details soon!');
    expect(missing.start).toBeNull();
    expect(missing.end).toBeNull();
  });

  it('gracefully falls back to deterministic parser with 4-language editorial fields when GEMINI_API_KEY is unset', () => {
    const html = `
      <article>
        <h1>Community Day: Beldum</h1>
        <p>December 6, 2026, from 2:00 p.m. to 5:00 p.m. local time.</p>
        <div class="bonus-item"><span class="bonus-text">3x Catch Stardust</span></div>
        <h2>Wild Encounters</h2>
        <ul><li>Beldum</li></ul>
        <h2>Featured Attacks</h2>
        <p>Evolve Metang during the event to get a Metagross that knows Meteor Mash.</p>
      </article>
    `;

    const { event, details } = parseOfficialNewsArticleDeterministic({
      url: 'https://pokemongo.com/en/news/beldum-community-day-2026',
      title: 'Community Day: Beldum',
      html
    });

    expect(event.eventID).toBe('beldum-community-day-2026');
    expect(event.start).toBe('2026-12-06T14:00:00.000');
    expect(event.end).toBe('2026-12-06T17:00:00.000');
    expect(event.link).toBe('https://pokemongo.com/en/news/beldum-community-day-2026');
    expect(event.localizedName?.cs).toBeTruthy();
    expect(event.localizedName?.en).toBe('Community Day: Beldum');
    expect(event.localizedName?.ja).toBeTruthy();
    expect(event.localizedName?.ru).toBeTruthy();
    expect(event.editorialSummary?.cs.length).toBeGreaterThan(30);
    expect(event.editorialSummary?.en.length).toBeGreaterThan(30);
    expect(event.editorialSummary?.ja.length).toBeGreaterThan(20);
    expect(event.editorialSummary?.ru.length).toBeGreaterThan(30);
    expect(event.localizedBonuses?.cs[0]).toContain('Stardust');
    expect(details.featuredAttacks?.[0].moveName).toBe('Meteor Mash');
  });

  it('uses Gemini 2.5 Flash once and skips re-calling Gemini on unchanged SHA-256 content hash or HTTP 304', async () => {
    const futureYear = new Date().getUTCFullYear() + 1;
    const articleHtml = `
      <main>
        <h1>December Community Day ${futureYear}</h1>
        <p>December 19, ${futureYear}, from 2:00 p.m. to 5:00 p.m. local time.</p>
        <p>Enjoy 2x Catch Stardust and Beldum spawns.</p>
      </main>
    `;

    const axiosSpy = vi.spyOn(axios, 'get').mockResolvedValueOnce({
      status: 200,
      headers: { etag: '"v1-abc"', 'last-modified': `Sat, 28 Nov ${futureYear} 10:00:00 GMT` },
      data: articleHtml
    } as any);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    name: `December Community Day ${futureYear}`,
                    eventType: 'community-day',
                    heading: 'Community Day',
                    start: `${futureYear}-12-19T14:00:00.000`,
                    end: `${futureYear}-12-19T17:00:00.000`,
                    localizedName: {
                      cs: `Prosinový Community Day ${futureYear}`,
                      en: `December Community Day ${futureYear}`,
                      ja: `${futureYear}年12月コミュニティ・デイ`,
                      ru: `День сообщества — декабрь ${futureYear}`
                    },
                    editorialSummary: {
                      cs: 'Originální české shrnutí události.',
                      en: 'Original English strategic summary.',
                      ja: '独自の日本語戦略サマリー。',
                      ru: 'Оригинальное русское стратегическое резюме.'
                    },
                    localizedBonuses: {
                      cs: ['2× Stardust za chytání'],
                      en: ['2x Catch Stardust'],
                      ja: ['捕獲時のほしのすな2倍'],
                      ru: ['2× Звёздная пыль за поимку']
                    },
                    spawns: [{ name: 'Beldum', image: '', isShinyAvailable: true, isHighPriority: true }]
                  })
                }
              ]
            }
          }
        ]
      })
    } as any);

    const articleUrl = `https://pokemongo.com/en/news/december-community-day-${futureYear}`;
    const articleSlug = `december-community-day-${futureYear}`;

    // 1st call -> calls Gemini 2.5 Flash
    const first = await ingestSingleOfficialArticle(
      articleUrl,
      articleSlug,
      { apiKey: 'test-gemini-key' }
    );
    expect(first?.cacheHit).toBe('gemini');
    expect(first?.event.localizedName?.cs).toBe(`Prosinový Community Day ${futureYear}`);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain(GEMINI_PRIMARY_MODEL);

    // 2nd call with identical HTML -> SHA-256 hash hit, ZERO Gemini calls!
    axiosSpy.mockResolvedValueOnce({
      status: 200,
      headers: { etag: '"v1-abc"' },
      data: articleHtml
    } as any);

    const second = await ingestSingleOfficialArticle(
      articleUrl,
      articleSlug,
      { apiKey: 'test-gemini-key' }
    );
    expect(second?.cacheHit).toBe('hash-hit');
    expect(fetchSpy).toHaveBeenCalledTimes(1); // Still 1!

    // 3rd call returns HTTP 304 Not Modified -> ZERO Gemini calls!
    axiosSpy.mockResolvedValueOnce({
      status: 304,
      headers: {},
      data: ''
    } as any);

    const third = await ingestSingleOfficialArticle(
      articleUrl,
      articleSlug,
      { apiKey: 'test-gemini-key' }
    );
    expect(third?.cacheHit).toBe('not-modified');
    expect(fetchSpy).toHaveBeenCalledTimes(1); // Still 1!
  });

  it('polls official news listing and respects deterministic hashing', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({
        status: 200,
        headers: { etag: '"listing-1"' },
        data: '<main><a href="/en/news/winter-holiday-2026"><h3>Winter Holiday 2026</h3></a></main>'
      } as any)
      .mockResolvedValueOnce({
        status: 200,
        headers: { etag: '"art-1"' },
        data: '<article><h1>Winter Holiday 2026</h1><p>December 18, 2026, at 10:00 a.m. to December 24, 2026, at 8:00 p.m.</p></article>'
      } as any);

    const result = await ingestOfficialPokemonGoNews({ maxArticles: 5 });
    expect(result.events).toHaveLength(1);
    expect(result.events[0].eventID).toBe('winter-holiday-2026');
    expect(result.events[0].contentHash).toBe(
      computeContentHash(
        '# Winter Holiday 2026 December 18, 2026, at 10:00 a.m. to December 24, 2026, at 8:00 p.m.'
      )
    );
    expect(result.stats.deterministicFallbacks).toBe(1);
    expect(result.stats.geminiCalls).toBe(0);
  });

  it('filters out corporate, merch, and non-gameplay promo news articles while keeping real gameplay events', () => {
    expect(isNonEventNewsArticle('paid-gifts-2026', 'Share the joy with paid gifts')).toBe(true);
    expect(isNonEventNewsArticle('pokemon-crocs-2026', 'Avatar items from Crocs Pokémon collection')).toBe(true);
    expect(isNonEventNewsArticle('pokemon-center-bangkok-opens-2026', 'Pokémon Center BANGKOK Opens!')).toBe(true);
    expect(isNonEventNewsArticle('black-friday-2026', 'Black Friday sale')).toBe(true);
    expect(isNonEventNewsArticle('pgo-explorer-gadget-2026-update', 'The Explorer Gadget evolves!')).toBe(true);
    expect(isNonEventNewsArticle('community-meetups-go-wild-area-2026-details-asia-pacific', 'Global Community meetups')).toBe(true);
    expect(isNonEventNewsArticle('gowildarea-mexicocity-friday-update', 'Friday experience update')).toBe(true);
    expect(isNonEventNewsArticle('gowildarea-global-2026-osaka-gameplay-update', 'Notice Regarding Gameplay in Osaka')).toBe(true);

    // Real gameplay & monthly schedule articles must NOT be filtered
    expect(isNonEventNewsArticle('monthly-content-update-dec2026', 'December 2026 Content Update')).toBe(false);
    expect(isNonEventNewsArticle('duolingo-2026', 'Catch a new language with Pokémon GO and Duolingo!')).toBe(false);
    expect(isNonEventNewsArticle('choose-your-path-daydream-destinations-2026', 'Explore freely with Choose Your Path Timed Research')).toBe(false);
    expect(isNonEventNewsArticle('gigantamax-inteleon-max-battle-day-2026', 'Gigantamax Inteleon Max Battle Day')).toBe(false);
    expect(isNonEventNewsArticle('community-day-december-2026', 'December Community Day 2026')).toBe(false);
    expect(isNonEventNewsArticle('go-pass-december-2026', 'GO Pass: December')).toBe(false);
    expect(isNonEventNewsArticle('go-battle-league-daydream-destinations', 'GO Battle League: Daydream Destinations')).toBe(false);
    expect(isNonEventNewsArticle('save-the-date-s25', 'Save the dates for next Season’s Community Days!')).toBe(false);
    expect(isNonEventNewsArticle('gowildarea-2026-timed-research', 'Free Timed Research featuring Gigantamax Machamp')).toBe(false);
  });

  it('extracts end-year-only multi-day dates and two-day Community Day windows accurately', () => {
    const endYearOnly = extractEventDatesFromText(
      'Tuesday, December 1, at 10:00 a.m. to Monday, December 7, 2026, at 8:00 p.m. local time'
    );
    expect(endYearOnly.start).toBe('2026-12-01T10:00:00.000');
    expect(endYearOnly.end).toBe('2026-12-07T20:00:00.000');

    const twoDayCd = extractEventDatesFromText(
      'Saturday, December 12, and Sunday, December 13, 2026, from 2:00 p.m. to 5:00 p.m. local time.'
    );
    expect(twoDayCd.start).toBe('2026-12-12T14:00:00.000');
    expect(twoDayCd.end).toBe('2026-12-13T17:00:00.000');
  });

  it('parses and caches official Seasons page with Season, GO Tour In-Person + Global, and seasonal highlights', async () => {
    const seasonHtml = `
      <html>
        <head>
          <meta property="og:title" content="Welcome to Pokémon GO: Daydream Destinations" />
          <meta property="og:image" content="https://lh3.googleusercontent.com/season-banner" />
        </head>
        <body>
          <main>
            <div><span>Welcome to Pokémon GO:</span><h1>Daydream Destinations</h1><p>December 1, 2026, at 10:00 a.m. to March 1, 2027, at 10:00 a.m. local time</p></div>
            <p>Pokémon GO Tour: Alola Say "Alola!" to GO Tour! Trainers can experience exclusive Pokémon GO in-person events in Los Angeles and Kaohsiung from February 19 to 21, 2027. Then, on February 27 and 28, 2027, Trainers around the world can gear up for Pokémon GO Tour: Alola – Global.</p>
            <p>Community Days December 12–13 December Community Day January 2 January Community Day Classic GO Pass GO Pass, a limited-time progression track, will be available during Daydream Destinations!</p>
          </main>
        </body>
      </html>
    `;

    const parsed = parseOfficialSeasonPageHtml(seasonHtml);
    expect(parsed.some(e => e.eventType === 'season' && e.start === '2026-12-01T10:00:00.000' && e.end === '2027-03-01T10:00:00.000')).toBe(true);
    const tours = parsed.filter(e => e.eventType === 'pokemon-go-tour');
    expect(tours).toHaveLength(2);
    expect(tours.some(t => t.start === '2027-02-19T09:00:00.000' && t.end === '2027-02-21T17:00:00.000')).toBe(true);
    expect(tours.some(t => t.start === '2027-02-27T10:00:00.000' && t.end === '2027-02-28T18:00:00.000')).toBe(true);

    const spy = vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({
        status: 200,
        headers: { etag: '"season-v1"' },
        data: seasonHtml
      } as any)
      .mockResolvedValueOnce({
        status: 304,
        headers: {},
        data: ''
      } as any);

    const first = await ingestOfficialSeasonPage();
    expect(first.cacheHit).toBe('fetched');
    expect(first.events.length).toBeGreaterThanOrEqual(3);

    const second = await ingestOfficialSeasonPage();
    expect(second.cacheHit).toBe('not-modified');
    expect(second.events.length).toBe(first.events.length);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('skips already-scraped articles with 0 HTTP requests and 0 Gemini calls during cooldown or after event end', async () => {
    const futureHtml = `
      <article>
        <h1>Tropical Paradise</h1>
        <p>December 1, 2026, at 10:00 a.m. to December 7, 2026, at 8:00 p.m. local time.</p>
      </article>
    `;
    const endedHtml = `
      <article>
        <h1>November 2025 Community Day</h1>
        <p>November 10, 2025, from 2:00 p.m. to 5:00 p.m. local time.</p>
      </article>
    `;

    const axiosSpy = vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ status: 200, headers: { etag: '"tp-1"' }, data: futureHtml } as any)
      .mockResolvedValueOnce({ status: 200, headers: { etag: '"old-1"' }, data: endedHtml } as any);

    // 1st fetch populates cache
    const firstFuture = await ingestSingleOfficialArticle(
      'https://pokemongo.com/en/news/tropical-paradise-2026',
      'tropical-paradise-2026',
      { skipIfCachedWithinMs: 12 * 60 * 60 * 1000 }
    );
    expect(firstFuture?.cacheHit).toBe('deterministic');
    expect(axiosSpy).toHaveBeenCalledTimes(1);

    // 2nd fetch within cooldown -> ZERO HTTP calls!
    const secondFuture = await ingestSingleOfficialArticle(
      'https://pokemongo.com/en/news/tropical-paradise-2026',
      'tropical-paradise-2026',
      { skipIfCachedWithinMs: 12 * 60 * 60 * 1000 }
    );
    expect(secondFuture?.cacheHit).toBe('cache-skip');
    expect(axiosSpy).toHaveBeenCalledTimes(1);

    // Ended event: 1st fetch caches it, 2nd fetch skips permanently even without cooldown!
    await ingestSingleOfficialArticle(
      'https://pokemongo.com/en/news/november-2025-community-day',
      'november-2025-community-day'
    );
    expect(axiosSpy).toHaveBeenCalledTimes(2);

    const endedAgain = await ingestSingleOfficialArticle(
      'https://pokemongo.com/en/news/november-2025-community-day',
      'november-2025-community-day'
    );
    expect(endedAgain?.cacheHit).toBe('cache-skip');
    expect(axiosSpy).toHaveBeenCalledTimes(2);
  });

  it('validates official article URLs, extracts vertical monthly infographic URLs, and parses narrative dates', () => {
    expect(isOfficialArticleUrl('https://pokemongo.com/en/news/tropical-paradise-2026')).toBe(true);
    expect(isOfficialArticleUrl('https://pokemongo.com/news/monthly-content-update-dec2026')).toBe(true);
    expect(isOfficialArticleUrl('https://pokemongo.com/en/news')).toBe(false);
    expect(isOfficialArticleUrl('https://pokemongo.com/en/seasons')).toBe(false);

    const monthlyHtml = `
      <main>
        <img src="https://lh3.googleusercontent.com/logo" width="75" height="48" alt="Pokémon GO" />
        <img src="https://lh3.googleusercontent.com/banner" width="1024" height="512" alt="" />
        <img src="https://lh3.googleusercontent.com/infographic-1" width="960" height="1200" alt="" />
        <img src="https://lh3.googleusercontent.com/infographic-2" width="960" height="1200" alt="" />
      </main>
    `;
    expect(extractMonthlyInfographicUrls(monthlyHtml)).toEqual([
      'https://lh3.googleusercontent.com/infographic-1',
      'https://lh3.googleusercontent.com/infographic-2'
    ]);

    const duolingoDates = extractEventDatesFromText(
      'Duo’s Pokémon Party starts on November 17 at 10:00 a.m. (JST). Join by December 21. Once joined, you’ll have until December 29, 2026 at 11:59 p.m. local time to claim rewards!'
    );
    expect(duolingoDates.start).toBe('2026-11-17T10:00:00.000');
    expect(duolingoDates.end).toBe('2026-12-29T23:59:00.000');
  });
});
