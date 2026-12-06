import fs from 'fs';
import path from 'path';
import type { EventData, MaxBattleBoss, ScrapedRaidBoss, SpecialEventDetails } from '../types';
import { sortRaidBossesDescending } from '../ingest/enrichmentPipelines';
import {
  extractScheduledMaxBattles,
  isNonEvolvingOrDirectAttackSpecies,
  normalizeSpecialEventDetailsQuality,
  syncEventQualityAndMaxBattles
} from '../ingest/eventDataNormalization';
import {
  buildSynthesizedEventDetails,
  isClobberedSynthesizedDetails,
  isParentScheduleContainerUrl,
  isSynthesizedScheduleEventId
} from '../scraper';
import {
  sanitizeEventForPublic,
  writeFallbackSnapshots
} from '../services/rotationManagerService';

const CYRILLIC_RE = /[\u0400-\u04FF]/;

function readJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, payload: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export async function repairLocalEventCaches(): Promise<{
  eventsCount: number;
  detailsFilesRepaired: number;
  snapshotDetailsCount: number;
  raidsCount: number;
  raidsOrder: string[];
  maxBattlesCount: number;
  emptyImageCount: number;
  clobberedCount: number;
  cyrillicInCzechCount: number;
  badEvolutionClaimCount: number;
}> {
  const cacheDir = path.resolve(__dirname, '../../.cache');
  const eventsListPath = path.join(cacheDir, 'events_list.json');
  const eventsListCachePath = path.join(cacheDir, 'events_list_cache.json');
  const eventDetailsCachePath = path.join(cacheDir, 'event_details_cache.json');
  const httpCachePath = path.join(cacheDir, 'official_news_http_cache.json');
  const raidBossesPath = path.join(cacheDir, 'raid_bosses.json');
  const raidsCachePath = path.join(cacheDir, 'raids_cache.json');
  const rotationRaidsPath = path.join(cacheDir, 'rotation_raids.json');
  const maxBattlesCachePath = path.join(cacheDir, 'max_battles.json');

  const rawEvents =
    readJson<EventData[]>(eventsListPath) ||
    readJson<EventData[]>(eventsListCachePath) ||
    [];

  const sanitizedEvents = rawEvents.map(sanitizeEventForPublic);
  const eventsById = new Map<string, EventData>();
  for (const ev of sanitizedEvents) {
    if (ev.eventID) eventsById.set(ev.eventID, ev);
  }

  // 1. Repair official_news_http_cache.json in-place (zero network/Gemini calls)
  const httpCache = readJson<any>(httpCachePath);
  const httpDetailsByEventId = new Map<string, SpecialEventDetails>();
  if (httpCache && typeof httpCache === 'object' && httpCache.articlesByUrl) {
    for (const entry of Object.values<any>(httpCache.articlesByUrl)) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.event) {
        entry.event = sanitizeEventForPublic(entry.event);
      }
      if (entry.details) {
        entry.details = normalizeSpecialEventDetailsQuality(entry.details, entry.event);
        if (entry.event) {
          entry.event = syncEventQualityAndMaxBattles(entry.event, entry.details);
        }
        if (entry.event?.eventID && !isSynthesizedScheduleEventId(entry.event.eventID)) {
          httpDetailsByEventId.set(entry.event.eventID, entry.details);
        }
      }
      if (Array.isArray(entry.expandedEvents)) {
        entry.expandedEvents = entry.expandedEvents.map(sanitizeEventForPublic);
      }
    }
    if (Array.isArray(httpCache.seasonPage?.events)) {
      httpCache.seasonPage.events = httpCache.seasonPage.events.map(sanitizeEventForPublic);
    }
    writeJsonAtomic(httpCachePath, httpCache);
  }

  // 2. Collect all existing detail files & aggregate cache entries
  const existingAggregate =
    readJson<Record<string, { details: SpecialEventDetails; updatedAt: number }>>(
      eventDetailsCachePath
    ) || {};

  const existingDetailFiles = fs.existsSync(cacheDir)
    ? fs.readdirSync(cacheDir).filter(f => f.startsWith('details_') && f.endsWith('.json'))
    : [];

  const allTargetIds = new Set<string>(eventsById.keys());
  for (const f of existingDetailFiles) {
    allTargetIds.add(f.replace(/^details_/, '').replace(/\.json$/, ''));
  }
  for (const id of Object.keys(existingAggregate)) {
    allTargetIds.add(id);
  }

  const repairedAggregate: Record<string, { details: SpecialEventDetails; updatedAt: number }> = {};
  const detailsSnapshotForEvents: Record<string, SpecialEventDetails> = {};
  const now = Date.now();
  let detailsFilesRepaired = 0;

  for (const id of allTargetIds) {
    const ev = eventsById.get(id);
    const perFilePath = path.join(cacheDir, `details_${id}.json`);
    const rawPerFile = readJson<any>(perFilePath);
    const perFileDetails: SpecialEventDetails | null =
      rawPerFile?.details || (rawPerFile?.eventID ? rawPerFile : null);
    const aggDetails: SpecialEventDetails | null = existingAggregate[id]?.details || null;
    const httpDetails: SpecialEventDetails | null = httpDetailsByEventId.get(id) || null;

    const isSynthesized =
      isSynthesizedScheduleEventId(id) ||
      (ev ? isParentScheduleContainerUrl(ev.link, id) : false);

    let cleanDetails: SpecialEventDetails | null = null;

    if (isSynthesized) {
      if (ev) {
        cleanDetails = buildSynthesizedEventDetails(ev);
      } else {
        // Synthesized event that is no longer in active events_list.json — remove clobbered file if stale
        if (perFileDetails && isClobberedSynthesizedDetails(id, perFileDetails)) {
          if (fs.existsSync(perFilePath)) fs.unlinkSync(perFilePath);
        }
        continue;
      }
    } else {
      const candidate =
        (perFileDetails && !isClobberedSynthesizedDetails(id, perFileDetails) ? perFileDetails : null) ||
        (aggDetails && !isClobberedSynthesizedDetails(id, aggDetails) ? aggDetails : null) ||
        httpDetails ||
        (ev ? buildSynthesizedEventDetails(ev) : null);

      if (candidate) {
        cleanDetails = normalizeSpecialEventDetailsQuality(
          {
            ...candidate,
            eventID: id,
            officialLink: candidate.officialLink || ev?.link
          },
          ev
        );
      }
    }

    if (!cleanDetails) continue;

    writeJsonAtomic(perFilePath, cleanDetails);
    repairedAggregate[id] = {
      details: cleanDetails,
      updatedAt: now
    };
    detailsFilesRepaired++;

    if (ev) {
      detailsSnapshotForEvents[id] = cleanDetails;
    }
  }

  // 3. Sync extraData.maxbattles & Cyrillic cleanup onto events_list.json & events_list_cache.json
  const syncedEvents = sanitizedEvents.map(ev =>
    syncEventQualityAndMaxBattles(ev, detailsSnapshotForEvents[ev.eventID])
  );
  writeJsonAtomic(eventsListPath, syncedEvents);
  writeJsonAtomic(eventsListCachePath, syncedEvents);

  // 4. Write repaired aggregate event_details_cache.json
  writeJsonAtomic(eventDetailsCachePath, repairedAggregate);

  // 5. Sort & persist raid_bosses.json (plus raids_cache.json & rotation_raids.json if present)
  const rawRaidBosses =
    readJson<ScrapedRaidBoss[]>(raidBossesPath) ||
    readJson<ScrapedRaidBoss[]>(raidsCachePath) ||
    [];
  const sortedRaids = sortRaidBossesDescending(rawRaidBosses);
  if (sortedRaids.length > 0) {
    writeJsonAtomic(raidBossesPath, sortedRaids);
    writeJsonAtomic(raidsCachePath, sortedRaids);
  }

  const rawRotationRaids = readJson<ScrapedRaidBoss[]>(rotationRaidsPath);
  if (Array.isArray(rawRotationRaids) && rawRotationRaids.length > 0) {
    writeJsonAtomic(rotationRaidsPath, sortRaidBossesDescending(rawRotationRaids));
  }

  // 6. Extract scheduled Dynamax / Gigantamax Max Battles & persist cache
  const maxBattles: MaxBattleBoss[] = extractScheduledMaxBattles(
    syncedEvents,
    detailsSnapshotForEvents
  );
  writeJsonAtomic(maxBattlesCachePath, maxBattles);

  // 7. Emit frontend/public/fallback/{events,event-details,raids,max-battles}.json
  await writeFallbackSnapshots({
    events: syncedEvents,
    eventDetails: detailsSnapshotForEvents,
    raids: sortedRaids.length > 0 ? sortedRaids : undefined,
    maxBattles
  });

  // 8. Audit repaired output for zero empty images, zero clobbered entries, zero Cyrillic leaks, zero bad evo claims
  let emptyImageCount = 0;
  let clobberedCount = 0;
  let cyrillicInCzechCount = 0;
  let badEvolutionClaimCount = 0;

  for (const ev of syncedEvents) {
    for (const s of ev.localizedBonuses?.cs || []) {
      if (CYRILLIC_RE.test(s)) cyrillicInCzechCount++;
    }
    if (ev.localizedName?.cs && CYRILLIC_RE.test(ev.localizedName.cs)) cyrillicInCzechCount++;
    if (ev.editorialSummary?.cs && CYRILLIC_RE.test(ev.editorialSummary.cs)) cyrillicInCzechCount++;
  }

  for (const [id, d] of Object.entries(detailsSnapshotForEvents)) {
    if (isClobberedSynthesizedDetails(id, d)) clobberedCount++;
    for (const s of d.spawns || []) if (!s.image) emptyImageCount++;
    for (const deb of d.debuts || []) if (!deb.image) emptyImageCount++;
    for (const rg of d.raids || []) for (const b of rg.list || []) if (!b.image) emptyImageCount++;
    for (const eg of d.eggs || []) for (const c of eg.contents || []) if (!c.image) emptyImageCount++;
    for (const r of d.research || []) if (!r.image) emptyImageCount++;

    for (const s of d.localizedBonuses?.cs || []) {
      if (CYRILLIC_RE.test(s)) cyrillicInCzechCount++;
    }
    for (const b of d.bonuses || []) {
      if (b?.text?.cs && CYRILLIC_RE.test(b.text.cs)) cyrillicInCzechCount++;
    }
    for (const m of d.highlights?.mustDoBonuses || []) {
      if (CYRILLIC_RE.test(m)) cyrillicInCzechCount++;
      const evoMatch = m.match(/Speciální útok:\s*(.+?)\s+získá útok\s+(.+?)\s+při evoluci/i);
      if (evoMatch && isNonEvolvingOrDirectAttackSpecies(evoMatch[1], evoMatch[2])) {
        badEvolutionClaimCount++;
      }
    }
  }

  return {
    eventsCount: syncedEvents.length,
    detailsFilesRepaired,
    snapshotDetailsCount: Object.keys(detailsSnapshotForEvents).length,
    raidsCount: sortedRaids.length,
    raidsOrder: sortedRaids.map(r => `${r.name} (${r.tier})`),
    maxBattlesCount: maxBattles.length,
    emptyImageCount,
    clobberedCount,
    cyrillicInCzechCount,
    badEvolutionClaimCount
  };
}

if (require.main === module) {
  repairLocalEventCaches()
    .then(summary => {
      console.log('[repairEventCaches] Completed successfully:', JSON.stringify(summary, null, 2));
      if (
        summary.emptyImageCount > 0 ||
        summary.clobberedCount > 0 ||
        summary.cyrillicInCzechCount > 0 ||
        summary.badEvolutionClaimCount > 0
      ) {
        process.exitCode = 1;
      }
    })
    .catch(err => {
      console.error('[repairEventCaches] Failed:', err);
      process.exitCode = 1;
    });
}
