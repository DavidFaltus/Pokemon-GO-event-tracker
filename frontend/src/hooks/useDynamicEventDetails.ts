import { useState, useEffect } from 'react';
import type { SpecialEventDetails } from '../data/specialEvents';
import { apiFetch } from '../config';
import { safeStorage } from '../utils/safeStorage';

const DETAILS_CACHE_VERSION = 3;
const DETAILS_CACHE_TTL_MS = 20 * 60 * 1000; // 20 min TTL so updated boss CP / bonuses propagate promptly
const buildCacheKey = (eventID: string) => `pogo_scraped_details_v${DETAILS_CACHE_VERSION}_${eventID}`;

interface CachedDetailsEnvelope {
  details: SpecialEventDetails;
  cachedAt: number;
}

let staticFallbackDetailsPromise: Promise<Record<string, SpecialEventDetails> | null> | null = null;

async function loadStaticFallbackEventDetails(eventID: string): Promise<SpecialEventDetails | null> {
  if (typeof window === 'undefined') return null;
  try {
    if (!staticFallbackDetailsPromise) {
      staticFallbackDetailsPromise = fetch(`/fallback/event-details.json?t=${Math.floor(Date.now() / 60000)}`)
        .then((res) => {
          if (!res.ok) {
            staticFallbackDetailsPromise = null;
            return null;
          }
          return res.json();
        })
        .catch(() => {
          staticFallbackDetailsPromise = null;
          return null;
        });
    }
    const map = await staticFallbackDetailsPromise;
    if (map && map[eventID]) {
      const entry: any = map[eventID];
      return (entry?.details || entry) as SpecialEventDetails;
    }
  } catch {
    staticFallbackDetailsPromise = null;
  }
  return null;
}

export function useDynamicEventDetails(eventID: string, link: string, isExpanded: boolean, name?: string) {
  const [details, setDetails] = useState<SpecialEventDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [updateTick, setUpdateTick] = useState<number>(0);

  useEffect(() => {
    const handleEventsUpdated = (e: Event) => {
      const customEvent = e as CustomEvent;
      const targetId = customEvent.detail?.eventID;
      if (!targetId || targetId === eventID) {
        safeStorage.removeItem(buildCacheKey(eventID));
        safeStorage.removeItem(`pogo_scraped_details_${eventID}`);
        staticFallbackDetailsPromise = null;
        setUpdateTick((prev) => prev + 1);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pogo_events_updated', handleEventsUpdated);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pogo_events_updated', handleEventsUpdated);
      }
    };
  }, [eventID]);

  useEffect(() => {
    if (!isExpanded || !eventID) return;

    let cancelled = false;
    const cacheKey = buildCacheKey(eventID);

    // 1. Check versioned local storage cache with 20-min TTL (reject stale or legacy entries)
    const cached = safeStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as CachedDetailsEnvelope | SpecialEventDetails;
        const isEnvelope =
          parsed &&
          typeof parsed === 'object' &&
          'cachedAt' in parsed &&
          'details' in parsed &&
          typeof (parsed as CachedDetailsEnvelope).cachedAt === 'number';
        const ageMs = isEnvelope ? Date.now() - (parsed as CachedDetailsEnvelope).cachedAt : Number.MAX_SAFE_INTEGER;
        const payload = isEnvelope ? (parsed as CachedDetailsEnvelope).details : (parsed as SpecialEventDetails);

        if (
          isEnvelope &&
          ageMs >= 0 &&
          ageMs < DETAILS_CACHE_TTL_MS &&
          (payload?.enrichmentVersion || 0) >= DETAILS_CACHE_VERSION
        ) {
          setDetails(payload);
          return;
        }
        safeStorage.removeItem(cacheKey);
      } catch (e) {
        console.error('Failed to parse cached details', e);
        safeStorage.removeItem(cacheKey);
      }
    }

    // 2. Fetch from Backend API via apiFetch, falling back to /fallback/event-details.json
    const fetchDetails = async () => {
      setLoading(true);
      setError(null);

      try {
        let apiPath = `/api/events/${encodeURIComponent(eventID)}/details?link=${encodeURIComponent(link || '')}`;
        if (name) {
          apiPath += `&name=${encodeURIComponent(name)}`;
        }
        const res = await apiFetch(apiPath);
        if (res.ok) {
          const data = await res.json();
          const resolved = data?.details || data;
          if (!cancelled && resolved) {
            const envelope: CachedDetailsEnvelope = { details: resolved, cachedAt: Date.now() };
            safeStorage.setItem(cacheKey, JSON.stringify(envelope));
            setDetails(resolved);
            return;
          }
        }
      } catch {
        // Proceed to static fallback snapshot
      }

      const fallbackEntry = await loadStaticFallbackEventDetails(eventID);
      if (!cancelled) {
        if (fallbackEntry) {
          const envelope: CachedDetailsEnvelope = { details: fallbackEntry, cachedAt: Date.now() };
          safeStorage.setItem(cacheKey, JSON.stringify(envelope));
          setDetails(fallbackEntry);
        } else {
          setError('Failed to fetch event details');
          setDetails(null);
        }
      }
    };

    fetchDetails().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [eventID, link, isExpanded, name, updateTick]);

  return { details, loading, error };
}
