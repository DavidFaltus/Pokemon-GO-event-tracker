import { useState, useEffect } from 'react';
import type { SpecialEventDetails } from '../data/specialEvents';
import { apiFetch } from '../config';

const DETAILS_CACHE_VERSION = 3;
const buildCacheKey = (eventID: string) => `pogo_scraped_details_v${DETAILS_CACHE_VERSION}_${eventID}`;

let staticFallbackDetailsPromise: Promise<Record<string, SpecialEventDetails> | null> | null = null;

async function loadStaticFallbackEventDetails(eventID: string): Promise<SpecialEventDetails | null> {
  if (typeof window === 'undefined') return null;
  try {
    if (!staticFallbackDetailsPromise) {
      staticFallbackDetailsPromise = fetch(`/fallback/event-details.json?t=${Math.floor(Date.now() / 60000)}`)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);
    }
    const map = await staticFallbackDetailsPromise;
    if (map && map[eventID]) {
      const entry: any = map[eventID];
      return (entry?.details || entry) as SpecialEventDetails;
    }
  } catch {
    // ignore fallback fetch error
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
        if (typeof window !== 'undefined') {
          localStorage.removeItem(buildCacheKey(eventID));
          localStorage.removeItem(`pogo_scraped_details_${eventID}`);
        }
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

    // 1. Check versioned local storage cache (reject entries below current enrichmentVersion)
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as SpecialEventDetails;
          if ((parsed?.enrichmentVersion || 0) >= DETAILS_CACHE_VERSION) {
            setDetails(parsed);
            return;
          }
          localStorage.removeItem(cacheKey);
        } catch (e) {
          console.error('Failed to parse cached details', e);
          localStorage.removeItem(cacheKey);
        }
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
            if (typeof window !== 'undefined') {
              localStorage.setItem(cacheKey, JSON.stringify(resolved));
            }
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
          if (typeof window !== 'undefined') {
            localStorage.setItem(cacheKey, JSON.stringify(fallbackEntry));
          }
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
