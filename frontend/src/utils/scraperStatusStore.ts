import { apiFetch } from '../config';

export interface ScraperStatus {
  lastScrapedAt: string | null;
  nextScrapeAt: string | null;
  isRunning: boolean;
  totalEvents: number;
}

const DEFAULT_TTL_MS = 30_000;

let cachedStatus: ScraperStatus | null = null;
let cachedAt = 0;
let inflightPromise: Promise<ScraperStatus | null> | null = null;

/**
 * Shared in-flight & short-TTL deduplicator for `/api/scraper/status`.
 * Eliminates 3x duplicate requests on homepage mount across AppShell and App.
 */
export function fetchSharedScraperStatus(options?: {
  force?: boolean;
  ttlMs?: number;
}): Promise<ScraperStatus | null> {
  const force = Boolean(options?.force);
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  const now = Date.now();

  if (!force && cachedStatus && now - cachedAt < ttlMs) {
    return Promise.resolve(cachedStatus);
  }
  if (!force && inflightPromise) {
    return inflightPromise;
  }

  const promise = (async (): Promise<ScraperStatus | null> => {
    try {
      const res = await apiFetch('/api/scraper/status');
      if (!res.ok) return cachedStatus;
      const data = (await res.json()) as ScraperStatus;
      if (data && typeof data === 'object') {
        cachedStatus = data;
        cachedAt = Date.now();
        return data;
      }
      return cachedStatus;
    } catch {
      return cachedStatus;
    } finally {
      if (inflightPromise === promise) {
        inflightPromise = null;
      }
    }
  })();

  inflightPromise = promise;
  return promise;
}

export function resetScraperStatusCache(): void {
  cachedStatus = null;
  cachedAt = 0;
  inflightPromise = null;
}
