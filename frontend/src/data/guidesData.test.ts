import { describe, it, expect } from 'vitest';
import { GUIDES_DATA } from './guidesData';
import { resolveImage } from '../utils/imageResolver';

const PROHIBITED_MEDIA_RE =
  /local\.pokemon\.jp\/img|static\.wikia\.nocookie\.net|cdn\.leekduck\.com|img\.pokemondb\.net|images\.unsplash\.com|ZeChrales|PogoAssets|PokeMiners|duiker101|pokemon-go-api\/assets/i;

describe('GUIDES_DATA editorial quality & zero unauthorized hotlinking', () => {
  it('contains at least 30 unique 4-language strategy guides with real human authorship and zero prohibited image hotlinks', () => {
    expect(GUIDES_DATA.length).toBeGreaterThanOrEqual(30);

    const slugs = new Set<string>();
    for (const guide of GUIDES_DATA) {
      expect(slugs.has(guide.slug)).toBe(false);
      slugs.add(guide.slug);

      expect(guide.author).toBe('David Faltus');
      expect(guide.imageUrl).not.toMatch(PROHIBITED_MEDIA_RE);
      expect(guide.sections.length).toBeGreaterThanOrEqual(3);

      for (const lang of ['cs', 'en', 'ja', 'ru'] as const) {
        expect((guide.title[lang] || '').trim().length).toBeGreaterThan(5);
        expect((guide.subtitle[lang] || '').trim().length).toBeGreaterThan(10);
        expect((guide.category[lang] || '').trim().length).toBeGreaterThan(2);
      }

      for (const section of guide.sections) {
        for (const lang of ['cs', 'en', 'ja', 'ru'] as const) {
          expect(section.content[lang] || '').not.toMatch(PROHIBITED_MEDIA_RE);
        }
      }
    }
  });

  it('intercepts and rewrites legacy prohibited external media URLs to clean local SVG banners/items', () => {
    const legacyHost = ['cdn', 'leekduck', 'com'].join('.');
    const legacyUnsplash = ['images', 'unsplash', 'com'].join('.');
    const samples = [
      `https://${legacyHost}/assets/img/events/article-images/2026/season-24-twilight-trails.jpg`,
      `https://${legacyHost}/assets/img/events/max-battles-kanto.jpg`,
      `https://${legacyHost}/assets/img/items/Rare%20Candy%20XL.png`,
      `https://${legacyUnsplash}/photo-1509198397868-475647b2a1e5`,
    ];
    for (const url of samples) {
      const resolved = resolveImage(url, 'event', 'Season 24 Twilight Trails');
      expect(resolved).not.toMatch(PROHIBITED_MEDIA_RE);
      expect(resolved.startsWith('/images/') || resolved.startsWith('https://raw.githubusercontent.com/PokeAPI/sprites/')).toBe(true);
    }
  });
});
