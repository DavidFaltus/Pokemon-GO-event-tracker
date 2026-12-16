import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchSharedScraperStatus, resetScraperStatusCache } from './scraperStatusStore';
import * as configMod from '../config';

describe('scraperStatusStore', () => {
  beforeEach(() => {
    resetScraperStatusCache();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent in-flight and short-TTL /api/scraper/status calls', async () => {
    const mockPayload = {
      lastScrapedAt: '2026-12-16T10:00:00.000Z',
      nextScrapeAt: '2026-12-16T12:00:00.000Z',
      isRunning: false,
      totalEvents: 55,
    };

    const apiFetchSpy = vi.spyOn(configMod, 'apiFetch').mockResolvedValue({
      ok: true,
      json: async () => mockPayload,
    } as Response);

    // Fire 3 concurrent calls (simulating AppShell + App poll + App cache check)
    const [r1, r2, r3] = await Promise.all([
      fetchSharedScraperStatus(),
      fetchSharedScraperStatus(),
      fetchSharedScraperStatus(),
    ]);

    expect(apiFetchSpy).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(mockPayload);
    expect(r2).toEqual(mockPayload);
    expect(r3).toEqual(mockPayload);

    // Subsequent call within TTL reuses cached value
    const r4 = await fetchSharedScraperStatus();
    expect(apiFetchSpy).toHaveBeenCalledTimes(1);
    expect(r4).toEqual(mockPayload);

    // Force refresh triggers a new request
    await fetchSharedScraperStatus({ force: true });
    expect(apiFetchSpy).toHaveBeenCalledTimes(2);
  });
});
