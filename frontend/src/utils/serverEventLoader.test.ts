import { describe, it, expect } from 'vitest';
import {
  getLocalCachedEvents,
  getLocalCachedEventDetails,
  mergeEventRecords,
} from './serverEventLoader';

describe('serverEventLoader', () => {
  it('loads all AI-scraped NO_PROBLEM_TEST events from local caches and fallback snapshots', () => {
    const events = getLocalCachedEvents();
    expect(events.length).toBeGreaterThanOrEqual(65);

    const ids = new Set(events.map((e) => e.eventID));
    expect(ids.has('tropical-paradise-2026')).toBe(true);
    expect(ids.has('duolingo-2026')).toBe(true);
    expect(ids.has('community-day-december-2026')).toBe(true);
    expect(ids.has('raid-rotation-5-2026-12-02-regidrago')).toBe(true);
    expect(ids.has('spotlight-2026-12-10-starly')).toBe(true);
  });

  it('loads cached event details for scraped and synthesized slugs from caches and fallback/event-details.json', () => {
    const details = getLocalCachedEventDetails('tropical-paradise-2026');
    expect(details).not.toBeNull();
    expect(Array.isArray(details?.spawns)).toBe(true);
    expect(details.spawns.length).toBeGreaterThan(0);

    const spotlightDetails = getLocalCachedEventDetails('spotlight-2026-12-10-starly');
    expect(spotlightDetails).not.toBeNull();
    expect(spotlightDetails?.localizedName?.en).not.toBe('December 2026 Content Update');
  });

  it('preserves rich local official event metadata when merging with stale remote entries', () => {
    const local: any = {
      eventID: 'tropical-paradise-2026',
      name: 'Tropical Paradise',
      source: 'pokemongo.com',
      localizedName: { cs: 'Tropický ráj', en: 'Tropical Paradise', ja: 'トロピカルパラダイス', ru: 'Тропический рай' },
      editorialSummary: { cs: 'Český rozbor', en: 'English analysis', ja: '日本語', ru: 'Русский' },
      eventType: 'event',
      heading: 'Event',
      link: 'https://pokemongo.com/en/news/tropical-paradise-2026',
      image: 'https://lh3.googleusercontent.com/banner=s0-e365',
      start: '2026-12-01T10:00:00.000',
      end: '2026-12-07T20:00:00.000',
    };
    const remote: any = {
      eventID: 'tropical-paradise-2026',
      name: 'Tropical Paradise (Legacy)',
      eventType: 'event',
      heading: 'Event',
      link: '',
      image: '/images/banners/default.svg',
      start: '2026-12-01T10:00:00.000',
      end: '2026-12-07T20:00:00.000',
    };

    const merged = mergeEventRecords(local, remote);
    expect(merged.localizedName?.cs).toBe('Tropický ráj');
    expect(merged.image).toBe('https://lh3.googleusercontent.com/banner=s0-e365');
  });
});
