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

export function isLocalBackendTarget(): boolean {
  return API_BASE_URL.includes('localhost') || API_BASE_URL.includes('127.0.0.1');
}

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

export const DEFAULT_API_FETCH_TIMEOUT_MS = 15000;

export interface ApiFetchOptions extends RequestInit {
  /** Per-attempt request timeout in milliseconds (default: 15000). Set <= 0 to disable. */
  timeoutMs?: number;
}

function createTimeoutError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Request timed out', 'TimeoutError');
  }
  const err = new Error('Request timed out');
  err.name = 'TimeoutError';
  return err;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const callerSignal = options?.signal;
  if (timeoutMs <= 0 || !Number.isFinite(timeoutMs)) {
    return fetch(url, options);
  }

  const controller = new AbortController();
  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timerId = setTimeout(() => {
    controller.abort(createTimeoutError());
  }, timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timerId);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

/**
 * Robust API fetch with multi-level automatic fallback and per-attempt AbortController timeout:
 * 1. Primary endpoint (e.g. http://localhost:4000 or NEXT_PUBLIC_BACKEND_URL)
 * 2. Cloud Run production backend (ONLY for safe read-only GET/HEAD public endpoints after primary network error or 5xx)
 * 3. Self-hosted static JSON fallback (/fallback/*.json) for read-only browser calls
 */
export async function apiFetch(pathOrUrl: string, options?: ApiFetchOptions): Promise<Response> {
  const { timeoutMs = DEFAULT_API_FETCH_TIMEOUT_MS, ...fetchOptions } = options ?? {};
  const callerSignal = fetchOptions.signal;

  const isFullUrl = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://');
  const cleanPath = isFullUrl
    ? pathOrUrl.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
    : (pathOrUrl.startsWith('/') ? pathOrUrl.split('?')[0] : `/${pathOrUrl.split('?')[0]}`);

  const queryString = pathOrUrl.includes('?') ? `?${pathOrUrl.split('?')[1]}` : '';
  const primaryUrl = isFullUrl ? pathOrUrl : `${API_BASE_URL}${cleanPath}${queryString}`;

  const isExternalFullUrl =
    isFullUrl &&
    !primaryUrl.startsWith(API_BASE_URL) &&
    !primaryUrl.startsWith(CLOUD_RUN_BACKEND_URL);

  const method = (fetchOptions.method || 'GET').toUpperCase();
  const isReadMethod = method === 'GET' || method === 'HEAD';
  const isAdminPath = cleanPath.startsWith('/api/contests/admin') || cleanPath.startsWith('/api/admin');
  const allowCloudRunFallback =
    !isExternalFullUrl && API_BASE_URL !== CLOUD_RUN_BACKEND_URL && isReadMethod && !isAdminPath;
  const canUseRelativeStaticFallback = typeof window !== 'undefined' || process.env.NODE_ENV === 'test';
  const staticFallbackPath =
    !isExternalFullUrl && canUseRelativeStaticFallback && isReadMethod && !isAdminPath
      ? LOCAL_STATIC_FALLBACKS[cleanPath]
      : undefined;
  const hasStaticFallback = Boolean(staticFallbackPath);

  let lastResponse: Response | null = null;
  let lastError: unknown = null;

  // 1. Try Primary URL
  try {
    const res = await fetchWithTimeout(primaryUrl, fetchOptions, timeoutMs);
    if (res.ok) return res;
    // 4xx responses (400/401/403/404/409/422/429) are real app responses — NEVER fall back
    if (res.status >= 400 && res.status < 500) return res;
    // Never fall back mutating requests or admin routes to production Cloud Run
    if (!allowCloudRunFallback && !hasStaticFallback) return res;
    lastResponse = res;
  } catch (primaryErr) {
    // If the caller explicitly aborted, rethrow immediately without falling back
    if (callerSignal?.aborted || (!allowCloudRunFallback && !hasStaticFallback)) {
      throw primaryErr;
    }
    lastError = primaryErr;
  }

  // 2. Try Cloud Run production backend (ONLY when safe read-only public endpoint on non-Cloud-Run primary)
  if (allowCloudRunFallback && !callerSignal?.aborted) {
    try {
      const fallbackUrl = `${CLOUD_RUN_BACKEND_URL}${cleanPath}${queryString}`;
      const res = await fetchWithTimeout(fallbackUrl, fetchOptions, timeoutMs);
      if (res.ok) return res;
      if (!lastResponse) lastResponse = res;
    } catch (cloudErr) {
      if (callerSignal?.aborted) {
        throw cloudErr;
      }
      if (!lastError) lastError = cloudErr;
    }
  }

  // 3. Try self-hosted local static JSON fallback (browser-only, or unit tests; Node SSR/SSG reads disk directly)
  if (staticFallbackPath && !callerSignal?.aborted) {
    try {
      const fallbackInit: RequestInit = callerSignal ? { signal: callerSignal } : {};
      const res = await fetchWithTimeout(
        `${staticFallbackPath}?t=${Math.floor(Date.now() / 60000)}`,
        fallbackInit,
        timeoutMs
      );
      if (res.ok) return res;
      if (!lastResponse) lastResponse = res;
    } catch (fallbackErr) {
      if (callerSignal?.aborted) {
        throw fallbackErr;
      }
      if (!lastError) lastError = fallbackErr;
    }
  }

  // If any endpoint returned an HTTP response, return it
  if (lastResponse) {
    return lastResponse;
  }

  if (lastError) {
    throw lastError;
  }

  return fetchWithTimeout(primaryUrl, fetchOptions, timeoutMs);
}
