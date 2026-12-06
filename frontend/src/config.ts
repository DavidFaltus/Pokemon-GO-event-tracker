import { Capacitor } from '@capacitor/core';

export const CLOUD_RUN_BACKEND_URL = 'https://pogo-tracker-backend-1084389140873.europe-west3.run.app';

const isCapacitor = typeof window !== 'undefined' && Capacitor.isNativePlatform();
const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const isServerDev = typeof window === 'undefined' && process.env.NODE_ENV === 'development';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  ((!isCapacitor && isLocalhost) || isServerDev
    ? 'http://localhost:4000'
    : CLOUD_RUN_BACKEND_URL);

/**
 * Self-hosted static JSON fallbacks served from frontend/public/fallback/*.json.
 */
const LOCAL_STATIC_FALLBACKS: Record<string, string> = {
  '/api/raids': '/fallback/raids.json',
  '/api/max-battles': '/fallback/max-battles.json',
  '/api/rocket': '/fallback/rocket.json',
  '/api/eggs': '/fallback/eggs.json',
  '/api/research': '/fallback/research.json',
  '/api/events': '/fallback/events.json',
};

/**
 * Robust API fetch with multi-level automatic fallback:
 * 1. Primary endpoint (e.g. http://localhost:4000 or NEXT_PUBLIC_BACKEND_URL)
 * 2. Cloud Run production backend (if primary failed)
 * 3. Self-hosted static JSON fallback (/fallback/*.json) for read-only browser calls
 */
export async function apiFetch(pathOrUrl: string, options?: RequestInit): Promise<Response> {
  const isFullUrl = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://');
  const cleanPath = isFullUrl
    ? pathOrUrl.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
    : (pathOrUrl.startsWith('/') ? pathOrUrl.split('?')[0] : `/${pathOrUrl.split('?')[0]}`);

  const queryString = pathOrUrl.includes('?') ? `?${pathOrUrl.split('?')[1]}` : '';
  const primaryUrl = isFullUrl ? pathOrUrl : `${API_BASE_URL}${cleanPath}${queryString}`;

  let lastResponse: Response | null = null;
  let lastError: unknown = null;

  // 1. Try Primary URL
  try {
    const res = await fetch(primaryUrl, options);
    if (res.ok) return res;
    lastResponse = res;
  } catch (primaryErr) {
    lastError = primaryErr;
  }

  // 2. Try Cloud Run production backend (if different from primary)
  if (API_BASE_URL !== CLOUD_RUN_BACKEND_URL) {
    try {
      const fallbackUrl = `${CLOUD_RUN_BACKEND_URL}${cleanPath}${queryString}`;
      const res = await fetch(fallbackUrl, options);
      if (res.ok) return res;
      if (!lastResponse) lastResponse = res;
    } catch (cloudErr) {
      if (!lastError) lastError = cloudErr;
    }
  }

  // 3. Try self-hosted local static JSON fallback (browser-only, or unit tests; Node SSR/SSG reads disk directly)
  const canUseRelativeStaticFallback = typeof window !== 'undefined' || process.env.NODE_ENV === 'test';
  const isReadMethod = !options?.method || options.method.toUpperCase() === 'GET';
  const staticFallbackPath = canUseRelativeStaticFallback && isReadMethod ? LOCAL_STATIC_FALLBACKS[cleanPath] : undefined;
  if (staticFallbackPath) {
    try {
      const res = await fetch(`${staticFallbackPath}?t=${Math.floor(Date.now() / 60000)}`);
      if (res.ok) return res;
      if (!lastResponse) lastResponse = res;
    } catch (fallbackErr) {
      if (!lastError) lastError = fallbackErr;
    }
  }

  if (lastResponse) {
    return lastResponse;
  }

  if (lastError) {
    throw lastError;
  }

  return fetch(primaryUrl, options);
}
