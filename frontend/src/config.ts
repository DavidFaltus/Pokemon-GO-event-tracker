import { Capacitor } from '@capacitor/core';

export const CLOUD_RUN_BACKEND_URL = 'https://pogo-tracker-backend-1084389140873.europe-west3.run.app';

const isCapacitor = typeof window !== 'undefined' && Capacitor.isNativePlatform();
const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || (!isCapacitor && isLocalhost
  ? 'http://localhost:4000'
  : CLOUD_RUN_BACKEND_URL);

export function isLocalBackendTarget(): boolean {
  return API_BASE_URL.includes('localhost') || API_BASE_URL.includes('127.0.0.1');
}

const SCRAPED_DUCK_FALLBACKS: Record<string, string[]> = {
  '/api/raids': [
    'https://cdn.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/raids.min.json',
    'https://fastly.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/raids.min.json',
    'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/raids.min.json'
  ],
  '/api/rocket': [
    'https://cdn.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/rocketLineups.min.json',
    'https://fastly.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/rocketLineups.min.json',
    'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/rocketLineups.min.json'
  ],
  '/api/eggs': [
    'https://cdn.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/eggs.min.json',
    'https://fastly.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/eggs.min.json',
    'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/eggs.min.json'
  ],
  '/api/research': [
    'https://cdn.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/research.min.json',
    'https://fastly.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/research.min.json',
    'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/research.min.json'
  ],
  '/api/events': [
    'https://cdn.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/events.min.json',
    'https://fastly.jsdelivr.net/gh/bigfoott/ScrapedDuck@data/events.min.json',
    'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.min.json'
  ],
};

/**
 * Robust API fetch with multi-level automatic fallback:
 * 1. Primary endpoint (e.g. http://localhost:4000 or process.env)
 * 2. Cloud Run production backend (ONLY for safe read-only GET/HEAD public endpoints after primary network error or 5xx)
 * 3. ScrapedDuck CDN mirrors (for read-only ScrapedDuck paths when backend is unreachable)
 */
export async function apiFetch(pathOrUrl: string, options?: RequestInit): Promise<Response> {
  const isFullUrl = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://');
  const cleanPath = isFullUrl
    ? pathOrUrl.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
    : (pathOrUrl.startsWith('/') ? pathOrUrl.split('?')[0] : `/${pathOrUrl.split('?')[0]}`);

  const queryString = pathOrUrl.includes('?') ? `?${pathOrUrl.split('?')[1]}` : '';
  const primaryUrl = isFullUrl ? pathOrUrl : `${API_BASE_URL}${cleanPath}${queryString}`;

  const method = (options?.method || 'GET').toUpperCase();
  const isReadMethod = method === 'GET' || method === 'HEAD';
  const isAdminPath = cleanPath.startsWith('/api/contests/admin') || cleanPath.startsWith('/api/admin');
  const allowCloudRunFallback = API_BASE_URL !== CLOUD_RUN_BACKEND_URL && isReadMethod && !isAdminPath;
  const cdnMirrors = isReadMethod && !isAdminPath ? SCRAPED_DUCK_FALLBACKS[cleanPath] : undefined;
  const hasCdnFallback = Boolean(cdnMirrors && cdnMirrors.length > 0);

  let lastResponse: Response | null = null;
  let lastError: unknown = null;

  // 1. Try Primary URL
  try {
    const res = await fetch(primaryUrl, options);
    if (res.ok) return res;
    // 4xx responses (400/401/403/404/409/422/429) are real app responses — NEVER fall back
    if (res.status >= 400 && res.status < 500) return res;
    // Never fall back mutating requests or admin routes to production Cloud Run
    if (!allowCloudRunFallback && !hasCdnFallback) return res;
    lastResponse = res;
  } catch (primaryErr) {
    if (!allowCloudRunFallback && !hasCdnFallback) {
      throw primaryErr;
    }
    lastError = primaryErr;
  }

  // 2. Try Cloud Run production backend (ONLY when safe read-only public endpoint on non-Cloud-Run primary)
  if (allowCloudRunFallback) {
    try {
      const fallbackUrl = `${CLOUD_RUN_BACKEND_URL}${cleanPath}${queryString}`;
      const res = await fetch(fallbackUrl, options);
      if (res.ok) return res;
      if (!lastResponse) lastResponse = res;
    } catch (cloudErr) {
      if (!lastError) lastError = cloudErr;
    }
  }

  // 3. Try ScrapedDuck CDN mirrors (for read-only ScrapedDuck endpoints)
  if (cdnMirrors && cdnMirrors.length > 0) {
    for (const cdnUrl of cdnMirrors) {
      try {
        const res = await fetch(`${cdnUrl}?t=${Math.floor(Date.now() / 60000)}`);
        if (res.ok) return res;
        if (!lastResponse) lastResponse = res;
      } catch (cdnErr) {
        if (!lastError) lastError = cdnErr;
      }
    }
  }

  // If any endpoint returned an HTTP response, return it
  if (lastResponse) {
    return lastResponse;
  }

  // If all attempts failed with network errors, throw the captured error
  if (lastError) {
    throw lastError;
  }

  return fetch(primaryUrl, options);
}
