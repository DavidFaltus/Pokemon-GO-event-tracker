import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi } from 'vitest';
import { extractSpaScriptTags, generate404Html, generateBotHtml } from './ssr';
import type { SpecialEventDetails } from './types';

describe('ssr', () => {
  describe('generate404Html', () => {
    it('renders localized Czech and English 404 pages with noindex meta', () => {
      const csHtml = generate404Html('cs');
      expect(csHtml).toContain('<html lang="cs">');
      expect(csHtml).toContain('404 - Stránka nenalezena');
      expect(csHtml).toContain('content="noindex, nofollow"');
      expect(csHtml).toContain('href="/cs"');

      const enHtml = generate404Html('en');
      expect(enHtml).toContain('<html lang="en">');
      expect(enHtml).toContain('404 - Page Not Found');
      expect(enHtml).toContain('Back to Home');
      expect(enHtml).toContain('href="/en"');
    });
  });

  describe('extractSpaScriptTags', () => {
    it('extracts external empty <script src="..."> tags and ignores inline or non-empty scripts', () => {
      const html = `<!doctype html><html><head>
        <script src="/_next/static/chunks/a.js" async=""></script>
        <script>console.log("inline");</script>
        <script src="/_next/static/chunks/b.js" nomodule=""></script>
        <script src="/_next/static/chunks/with-body.js">alert(1)</script>
      </head><body></body></html>`;

      const tags = extractSpaScriptTags(html);
      expect(tags).toEqual([
        '<script src="/_next/static/chunks/a.js" async=""></script>',
        '<script src="/_next/static/chunks/b.js" nomodule=""></script>',
      ]);
    });

    it('extracts all external script tags from backend/app.html matching legacy regex behavior', () => {
      const appHtmlPath = path.resolve(__dirname, '../app.html');
      const spaShell = fs.readFileSync(appHtmlPath, 'utf-8');
      const regexMatches = spaShell.match(/<script[^>]*src="[^"]*"[^>]*><\/script>/gi) || [];
      const cheerioMatches = extractSpaScriptTags(spaShell);

      expect(cheerioMatches.length).toBeGreaterThan(0);
      expect(cheerioMatches.length).toBe(regexMatches.length);
      for (const tag of cheerioMatches) {
        expect(tag).toMatch(/^<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>$/i);
      }
    });
  });

  describe('generateBotHtml', () => {
    const now = Date.now();
    const activeEvent = {
      eventID: 'spring-event-2026',
      name: 'Spring Into Spring 2026',
      eventType: 'event',
      heading: 'Seasonal celebration',
      image: 'https://pogoevents.app/images/spring.jpg',
      start: new Date(now - 3600_000).toISOString(),
      end: new Date(now + 3600_000).toISOString(),
    };
    const upcomingEvent = {
      eventID: 'raid-day-2026',
      name: 'Mega Raid Day',
      eventType: 'raid-day',
      heading: 'Special raid day',
      start: new Date(now + 86_400_000).toISOString(),
      end: new Date(now + 90_000_000).toISOString(),
    };
    const sampleDetails: SpecialEventDetails = {
      eventID: 'spring-event-2026',
      debuts: [{ name: 'Sprigatito', image: '', description: { cs: 'Nový debut', en: 'New debut' } }],
      bonuses: [{ icon: '✨', text: { cs: '2× Stardust', en: '2x Stardust' } }],
      spawns: [{ name: 'Eevee', image: '', isShinyAvailable: true, isHighPriority: false }],
      eggs: [{ distance: '2 km', contents: [{ name: 'Pichu', image: '', isShinyAvailable: true }] }],
      research: [{ task: { cs: 'Chyť 5 Pokémonů', en: 'Catch 5 Pokémon' }, reward: 'Pikachu', image: '', isShinyAvailable: true }],
    };
    const sampleRaids = [
      {
        name: 'Ho-Oh',
        tier: '5',
        image: '',
        canBeShiny: true,
        cpRange: '2118 - 2207',
        boostedCpRange: '2648 - 2759',
        counters: {
          weaknesses: ['Rock', 'Water'],
          megaCounters: ['Mega Diancie'],
          advancedCounters: ['Shadow Rhyperior'],
        },
      },
      {
        name: 'Mega Gengar',
        tier: 'mega',
        image: '',
        canBeShiny: true,
      },
    ];
    const sampleRocket = {
      giovanni: {
        name: 'Giovanni',
        reward: { name: 'Shadow Dialga', worthGrinding: true },
        lineup: {
          slot1: [{ name: 'Persian' }],
          slot2: [{ name: 'Rhyperior' }],
          slot3: [{ name: 'Dialga' }],
        },
      },
      leaders: [
        {
          name: 'Cliff',
          reward: { name: 'Shadow Larvitar' },
          lineup: {
            slot1: [{ name: 'Larvitar' }],
            slot2: [{ name: 'Gallade' }],
            slot3: [{ name: 'Tyranitar' }],
          },
        },
      ],
      grunts: [
        {
          type: 'Fire',
          phraseCs: 'Víš jak horký je ohnivý dech?',
          phraseEn: 'Do you know how hot Pokémon fire breath can get?',
          shadowPokemon: ['Charmander'],
        },
      ],
    };
    const sampleGuides = [
      {
        slug: 'raid-counters-guide',
        title: { cs: 'Průvodce Raidy', en: 'Raid Counters Guide' },
        subtitle: { cs: 'Nejlepší countery', en: 'Best raid counters' },
        category: { cs: 'Raidy', en: 'Raids' },
        author: 'PoGo Team',
        readTime: '6 min',
        updatedAt: '2026-12-01',
        sections: [
          {
            heading: { cs: 'Základy', en: 'Basics' },
            content: { cs: 'První odstavec.\nDruhý odstavec.', en: 'First paragraph.\nSecond paragraph.' },
            tips: { cs: ['Použij Mega evoluci'], en: ['Use Mega Evolutions'] },
            pokemon: ['Rayquaza', 'Groudon'],
          },
        ],
      },
    ];

    it('renders events, raids, rocket, and event details on non-guide routes', async () => {
      const getDetails = vi.fn((id: string) => (id === activeEvent.eventID ? sampleDetails : null));
      const html = await generateBotHtml(
        { type: 'events', lang: 'en', canonicalPath: '/en/events' },
        [upcomingEvent, activeEvent],
        sampleRaids,
        sampleRocket,
        getDetails,
        sampleGuides
      );

      expect(getDetails).toHaveBeenCalledTimes(2);
      expect(html).toContain('<html lang="en">');
      expect(html).toContain('<link rel="canonical" href="https://pogoevents.app/en/events">');
      expect(html).toContain('hreflang="cs" href="https://pogoevents.app/cs/events"');
      expect(html).toContain('Spring Into Spring 2026');
      expect(html).toContain('2x Stardust');
      expect(html).toContain('Eevee ✨');
      expect(html).toContain('5-Star Raids');
      expect(html).toContain('Ho-Oh ✨');
      expect(html).toContain('Mega Diancie');
      expect(html).toContain('Giovanni');
      expect(html).toContain('Shadow Dialga');
      expect(html).toContain('Cliff');
      expect(html).toContain('Do you know how hot Pokémon fire breath can get?');
    });

    it('prioritizes target event and uses its og:image on event-detail route', async () => {
      const getDetails = vi.fn(() => null);
      const html = await generateBotHtml(
        { type: 'event-detail', lang: 'cs', canonicalPath: '/cs/events/spring-event-2026', param: 'spring-event-2026' },
        [upcomingEvent, activeEvent],
        [],
        null,
        getDetails,
        []
      );

      expect(html).toContain('<title>Spring Into Spring 2026 | Pokémon GO Event Tracker</title>');
      expect(html).toContain('<meta property="og:image" content="https://pogoevents.app/images/spring.jpg">');
      expect(html.indexOf('event-spring-event-2026')).toBeLessThan(html.indexOf('event-raid-day-2026'));
    });

    it('renders guides catalog without processing events or calling getDetails', async () => {
      const getDetails = vi.fn(() => sampleDetails);
      const html = await generateBotHtml(
        { type: 'guides', lang: 'cs', canonicalPath: '/cs/guides' },
        [activeEvent],
        sampleRaids,
        sampleRocket,
        getDetails,
        sampleGuides
      );

      expect(getDetails).not.toHaveBeenCalled();
      expect(html).toContain('guides-catalog');
      expect(html).toContain('Průvodce Raidy');
      expect(html).toContain('/cs/guides/raid-counters-guide');
      expect(html).not.toContain('Spring Into Spring 2026');
      expect(html).not.toContain('Shadow Dialga');
    });

    it('renders guide-detail sections, tips, and pokemon chips without calling getDetails', async () => {
      const getDetails = vi.fn(() => sampleDetails);
      const html = await generateBotHtml(
        { type: 'guide-detail', lang: 'en', canonicalPath: '/en/guides/raid-counters-guide', param: 'raid-counters-guide' },
        [activeEvent],
        sampleRaids,
        sampleRocket,
        getDetails,
        sampleGuides
      );

      expect(getDetails).not.toHaveBeenCalled();
      expect(html).toContain('<title>Raid Counters Guide | Pokémon GO Guide</title>');
      expect(html).toContain('guide-article-view');
      expect(html).toContain('<h2>Basics</h2>');
      expect(html).toContain('<p>First paragraph.</p><p>Second paragraph.</p>');
      expect(html).toContain('<li>Use Mega Evolutions</li>');
      expect(html).toContain('✨ Rayquaza');
    });

    it('renders route-specific titles and empty states across supported languages', async () => {
      const getDetails = vi.fn(() => null);
      const htmlJa = await generateBotHtml(
        { type: 'raid-counters', lang: 'ja', canonicalPath: '/ja/raids/mewtwo-counters', param: 'mewtwo-counters' },
        [],
        [],
        null,
        getDetails,
        []
      );
      expect(htmlJa).toContain('<html lang="ja">');
      expect(htmlJa).toContain('<title>MEWTWO Raid Counters &amp; Weaknesses | Pokémon GO</title>');
      expect(htmlJa).toContain('レイドボスの情報はありません。');

      const htmlRu = await generateBotHtml(
        { type: 'types', lang: 'ru', canonicalPath: '/ru/types/dragon', param: 'dragon' },
        [],
        [],
        null,
        getDetails,
        []
      );
      expect(htmlRu).toContain('<html lang="ru">');
      expect(htmlRu).toContain('<title>DRAGON Type - Weakness &amp; Counters Guide | Pokémon GO</title>');
      expect(htmlRu).toContain('Нет активных или предстоящих событий.');
    });

    it('escapes HTML/XSS payloads across event, guide, raid, and rocket fields and blocks prohibited og:image hosts (BE-003, CDN-01)', async () => {
      const xssEvent = {
        eventID: 'xss-test-event',
        name: 'Event "><script>alert(1)</script>',
        eventType: '<img src=x onerror=alert(2)>',
        heading: 'Summary <b>bold</b> & "quotes"',
        image: 'https://cdn.leekduck.com/assets/banner.jpg',
        start: new Date(now - 1000).toISOString(),
        end: new Date(now + 3600_000).toISOString(),
      };
      const html = await generateBotHtml(
        { type: 'event-detail', lang: 'en', canonicalPath: '/en/events/xss-test-event', param: 'xss-test-event' },
        [xssEvent],
        [{ name: 'Boss<script>x()</script>', tier: '5', canBeShiny: false }],
        {
          grunts: [{ type: 'Fire<svg/onload=1>', phraseEn: 'Burn "all" <script>bad()</script>', shadowPokemon: ['<img src=x>'] }],
        },
        () => null,
        []
      );

      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).not.toContain('<img src=x onerror=alert(2)>');
      expect(html).not.toContain('<script>x()</script>');
      expect(html).not.toContain('<svg/onload=1>');
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      // Prohibited leekduck og:image must fall back to default banner
      expect(html).not.toContain('leekduck.com');
      expect(html).toContain('<meta property="og:image" content="https://pogoevents.app/logo-banner.jpg">');
    });
  });
});
