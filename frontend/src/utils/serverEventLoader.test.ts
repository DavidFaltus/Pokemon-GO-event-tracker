import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getLocalCachedEvents,
  getLocalCachedEventDetails,
  mergeEventRecords,
  clearServerEventLoaderCache,
} from './serverEventLoader';

function readTrackedFallbackJson(filename: string): any {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'fallback', filename),
    path.resolve(process.cwd(), 'frontend', 'public', 'fallback', filename),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  }
  throw new Error(`Tracked fallback file not found: ${filename}`);
}

describe('serverEventLoader', () => {
  beforeEach(() => {
    clearServerEventLoaderCache();
  });

  it('loads and deduplicates events from tracked fallback snapshots and local caches', () => {
    const fallbackRaw = readTrackedFallbackJson('events.json');
    const fallbackEvents: any[] = Array.isArray(fallbackRaw)
      ? fallbackRaw
      : fallbackRaw?.events || fallbackRaw?.data || [];

    const events = getLocalCachedEvents();
    expect(events.length).toBeGreaterThanOrEqual(fallbackEvents.length);
    expect(events.length).toBeGreaterThanOrEqual(20);

    const ids = events.map((e) => e.eventID);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(events.length);

    // Every tracked fallback event must be represented with valid structural fields
    for (const fallbackEvent of fallbackEvents) {
      const id = fallbackEvent?.eventID || fallbackEvent?.id;
      if (id) {
        expect(uniqueIds.has(id)).toBe(true);
      }
    }

    const sample = events[0];
    expect(typeof sample.eventID).toBe('string');
    expect(sample.eventID.length).toBeGreaterThan(0);
    expect(typeof sample.name).toBe('string');
    expect(sample.name.length).toBeGreaterThan(0);
  });

  it('memoizes getLocalCachedEvents in memory until clearServerEventLoaderCache is called', () => {
    const first = getLocalCachedEvents();
    const second = getLocalCachedEvents();
    expect(second).toBe(first);

    clearServerEventLoaderCache();
    const third = getLocalCachedEvents();
    expect(third).not.toBe(first);
    expect(third.length).toBe(first.length);
  });

  it('loads cached event details for tracked slugs from caches and fallback/event-details.json', () => {
    const fallbackDetails = readTrackedFallbackJson('event-details.json') as Record<string, any>;
    const slugs = Object.keys(fallbackDetails);
    expect(slugs.length).toBeGreaterThan(0);

    const slugWithSpawns = slugs.find((slug) => {
      const entry = fallbackDetails[slug]?.details || fallbackDetails[slug];
      return Array.isArray(entry?.spawns) && entry.spawns.length > 0;
    });
    expect(slugWithSpawns).toBeDefined();

    const details = getLocalCachedEventDetails(slugWithSpawns!);
    expect(details).not.toBeNull();
    expect(Array.isArray(details?.spawns)).toBe(true);
    expect(details.spawns.length).toBeGreaterThan(0);

    const spotlightSlug = slugs.find((slug) => slug.startsWith('spotlight-'));
    if (spotlightSlug) {
      const spotlightDetails = getLocalCachedEventDetails(spotlightSlug);
      expect(spotlightDetails).not.toBeNull();
      expect(spotlightDetails?.localizedName?.en).not.toBe('December 2026 Content Update');
    }

    expect(getLocalCachedEventDetails('non-existent-event-slug-xyz-999')).toBeNull();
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
