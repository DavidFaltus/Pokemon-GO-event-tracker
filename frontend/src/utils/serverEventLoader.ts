import fs from 'node:fs';
import path from 'node:path';
import type { EventData } from '@/components/EventCard';

let cachedLocalEvents: EventData[] | null = null;
let cachedFallbackDetailsMap: Record<string, any> | null | undefined;
let cachedBackendDetailsMap: Record<string, any> | null | undefined;
const cachedPerEventDetailsMap = new Map<string, any | null>();

/**
 * Clears all module-level in-memory caches (useful in unit tests or forced reloads).
 */
export function clearServerEventLoaderCache(): void {
  cachedLocalEvents = null;
  cachedFallbackDetailsMap = undefined;
  cachedBackendDetailsMap = undefined;
  cachedPerEventDetailsMap.clear();
}

function readJsonFromCandidates(candidates: string[]): any {
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
      }
    } catch {
      // ignore invalid or unreadable local cache files
    }
  }
  return null;
}

function backendFileCandidates(relPath: string): string[] {
  return [
    path.resolve(process.cwd(), '..', 'backend', relPath),
    path.resolve(process.cwd(), 'backend', relPath),
  ];
}

function frontendPublicCandidates(relPath: string): string[] {
  return [
    path.resolve(process.cwd(), 'public', relPath),
    path.resolve(process.cwd(), 'frontend', 'public', relPath),
  ];
}

/**
 * Reads all locally cached/snapshot events in priority order:
 * 1. backend/.cache/events_list.json (fresh AI-ingested NO_PROBLEM_TEST events)
 * 2. backend/.cache/events_list_cache.json
 * 3. frontend/public/fallback/events.json (static snapshot for CI / Firebase builds)
 * 4. backend/events_list_cache.json (legacy root path)
 * 5. backend/custom_events.json (custom/archived overrides)
 *
 * Deduplicates by eventID while preserving fresher entries first.
 */
export function getLocalCachedEvents(): EventData[] {
  if (cachedLocalEvents !== null) {
    return cachedLocalEvents;
  }

  const sources = [
    readJsonFromCandidates(backendFileCandidates(path.join('.cache', 'events_list.json'))),
    readJsonFromCandidates(backendFileCandidates(path.join('.cache', 'events_list_cache.json'))),
    readJsonFromCandidates(frontendPublicCandidates(path.join('fallback', 'events.json'))),
    readJsonFromCandidates(backendFileCandidates('events_list_cache.json')),
    readJsonFromCandidates(backendFileCandidates('custom_events.json')),
  ];

  const combined: EventData[] = [];
  const seen = new Set<string>();

  for (const raw of sources) {
    const arr = Array.isArray(raw) ? raw : raw?.events || raw?.data;
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      const id = item?.eventID || item?.id;
      if (id && !seen.has(id)) {
        seen.add(id);
        combined.push({ ...item, eventID: id });
      }
    }
  }

  cachedLocalEvents = combined;
  return combined;
}

/**
 * Reads cached SpecialEventDetails for a specific slug from:
 * 1. backend/.cache/details_<slug>.json
 * 2. frontend/public/fallback/event-details.json[slug]
 * 3. backend/.cache/event_details_cache.json[slug]
 * 4. backend/event_details_cache.json[slug] (legacy)
 */
export function getLocalCachedEventDetails(slug: string): any | null {
  if (!slug) return null;

  if (cachedPerEventDetailsMap.has(slug)) {
    return cachedPerEventDetailsMap.get(slug) ?? null;
  }

  // 1. Per-event detail cache file
  const perFile = readJsonFromCandidates(
    backendFileCandidates(path.join('.cache', `details_${slug}.json`))
  );
  if (perFile) {
    const resolved = perFile.details || perFile;
    cachedPerEventDetailsMap.set(slug, resolved);
    return resolved;
  }

  // 2. Static fallback event-details.json snapshot (Record<string, SpecialEventDetails>)
  if (cachedFallbackDetailsMap === undefined) {
    cachedFallbackDetailsMap = readJsonFromCandidates(
      frontendPublicCandidates(path.join('fallback', 'event-details.json'))
    );
  }
  if (cachedFallbackDetailsMap && cachedFallbackDetailsMap[slug]) {
    const entry = cachedFallbackDetailsMap[slug];
    const resolved = entry.details || entry;
    cachedPerEventDetailsMap.set(slug, resolved);
    return resolved;
  }

  // 3. Combined backend event_details_cache.json (.cache/ first, then legacy root)
  if (cachedBackendDetailsMap === undefined) {
    cachedBackendDetailsMap =
      readJsonFromCandidates(backendFileCandidates(path.join('.cache', 'event_details_cache.json'))) ||
      readJsonFromCandidates(backendFileCandidates('event_details_cache.json'));
  }
  if (cachedBackendDetailsMap && cachedBackendDetailsMap[slug]) {
    const entry = cachedBackendDetailsMap[slug];
    const resolved = entry.details || entry;
    cachedPerEventDetailsMap.set(slug, resolved);
    return resolved;
  }

  cachedPerEventDetailsMap.set(slug, null);
  return null;
}

/**
 * Merges a locally cached event (fresh NO_PROBLEM_TEST data) with an incoming API event
 * without allowing stale remote data to overwrite localized editorial fields.
 */
export function mergeEventRecords(local: EventData | undefined, remote: EventData): EventData {
  if (!local) return remote;
  const localIsFreshOfficial =
    (local as any).source === 'pokemongo.com' ||
    Boolean(local.localizedName?.en || local.editorialSummary?.en);
  if (localIsFreshOfficial) {
    return {
      ...remote,
      ...local,
      extraData: {
        ...(remote.extraData || {}),
        ...(local.extraData || {}),
      },
    };
  }
  return {
    ...local,
    ...remote,
    localizedName: remote.localizedName || local.localizedName,
    editorialSummary: remote.editorialSummary || local.editorialSummary,
    localizedBonuses: remote.localizedBonuses || local.localizedBonuses,
  };
}
