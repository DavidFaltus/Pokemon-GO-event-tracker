import { useEffect, useState } from 'react';
import { apiFetch } from '../config';
import {
  setCustomCostumeOverrides,
  setPokemonIconOverrides,
  subscribeToArtworkOverrides,
  type CustomCostumeEntry,
} from './imageResolver';

let hydrationPromise: Promise<void> | null = null;
let hasHydrated = false;

/**
 * Non-blocking, one-shot client hydrator for `/api/costumes` and `/api/pokemon-icons`.
 * Silently no-ops during SSR/SSG or when offline / backend unreachable.
 */
export function hydrateArtworkOverrides(force = false): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.resolve();
  }
  if (hasHydrated && !force) {
    return Promise.resolve();
  }
  if (hydrationPromise && !force) {
    return hydrationPromise;
  }

  hydrationPromise = (async () => {
    try {
      const [costumesRes, iconsRes] = await Promise.allSettled([
        apiFetch('/api/costumes'),
        apiFetch('/api/pokemon-icons'),
      ]);

      if (costumesRes.status === 'fulfilled' && costumesRes.value.ok) {
        const data = await costumesRes.value.json().catch(() => null);
        const map: Record<string, CustomCostumeEntry> | null =
          data && typeof data === 'object'
            ? (data.costumes && typeof data.costumes === 'object' ? data.costumes : null)
            : null;
        if (map) {
          setCustomCostumeOverrides(map);
        }
      }

      if (iconsRes.status === 'fulfilled' && iconsRes.value.ok) {
        const data = await iconsRes.value.json().catch(() => null);
        if (data && data.overrides && typeof data.overrides === 'object') {
          setPokemonIconOverrides(data.overrides);
        }
      }
    } catch {
      // Silently no-op when offline or in static export preview
    } finally {
      hasHydrated = true;
    }
  })();

  return hydrationPromise;
}

/**
 * Lightweight React hook that triggers a re-render whenever `/api/costumes` or `/api/pokemon-icons`
 * overrides hydrate or change (e.g. after Admin upload).
 */
export function useArtworkOverridesVersion(): number {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    return subscribeToArtworkOverrides(() => {
      setVersion((v) => v + 1);
    });
  }, []);

  return version;
}
