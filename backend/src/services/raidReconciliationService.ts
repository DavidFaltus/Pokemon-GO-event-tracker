import {
  EventData,
  MonthlyScheduleData,
  RaidReconciliationDiffItem,
  RaidReconciliationReport,
  RaidTier,
  RawRaidInput,
  ScheduledRaidWindow,
  ScrapedRaidBoss,
  SpecialEventDetails
} from '../types';
import {
  CANONICAL_RAID_TIER_ORDER,
  enrichRaids,
  mapRaidTier,
  sortRaidBossesDescending
} from '../ingest/enrichmentPipelines';
import { dataStore } from '../dataStore';

const RECONCILIATION_REPORT_KEY = 'raid_reconciliation_last_report';
const UPPER_TIERS = new Set<RaidTier>(['6', 'super-mega', 'primal', '5', 'shadow-5', '4', 'mega']);
const MAX_TIMEZONE_LEAD_MS = 18 * 60 * 60 * 1000; // 18h lead window for global NZ (UTC+14) rollouts

let lastReportInMemory: RaidReconciliationReport | null = null;

function getReportStoreKey(): string {
  const prefix = process.env.ROTATION_STORE_PREFIX || '';
  return `${prefix}${RECONCILIATION_REPORT_KEY}`;
}

export function normalizeBossComparableName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getRaidBossKey(name: string, tier: RaidTier | string): string {
  const normTier = mapRaidTier(String(tier || '5'), name);
  let normName = normalizeBossComparableName(name);
  if (normTier.startsWith('shadow-') && !normName.startsWith('shadow ')) {
    normName = `shadow ${normName}`;
  }
  return `${normName}|${normTier}`;
}

export function isUnannouncedBossPlaceholder(name: string): boolean {
  const clean = (name || '').trim();
  if (!clean) return true;
  return /^(?:\?+|unannounced|tbd|to be announced|mystery(?:\s+pok[eé]mon)?|unknown)$/i.test(clean);
}

/**
 * Excludes localized city/country-only in-person events (e.g. Pikachu's Indonesia Journey,
 * City Safari, Safari Zone, regional in-person GO Fest / GO Tour) from polluting the global raid pool.
 */
export function isLocalInPersonOnlyEvent(event: Pick<EventData, 'eventID' | 'name' | 'heading'>): boolean {
  const haystack = `${event.eventID || ''} ${event.name || ''} ${event.heading || ''}`.toLowerCase();
  if (/\bglobal\b/.test(haystack)) return false;

  const localPatterns: RegExp[] = [
    /\bindonesia[\s-]+journey\b/,
    /\bcity[\s-]+safari\b/,
    /\bsafari[\s-]+zone\b/,
    /\bstamp[\s-]+rally\b/,
    /\bwild[\s-]+area[\s-]+(?:fukuoka|nagasaki)\b/,
    /\bgo[\s-]+fest[\s-]+(?:osaka|madrid|sendai|new[\s-]+york|jersey[\s-]+city|paris|london|berlin|seattle|chicago|sapporo)\b/,
    /\bgo[\s-]+tour[\s-]+(?:las[\s-]+vegas|los[\s-]+angeles|new[\s-]+taipei|tainan|kalos[\s-]+tainan|unova[\s-]+los[\s-]+angeles)\b/,
    /\bin[\s-]+person\b/
  ];

  return localPatterns.some(re => re.test(haystack));
}

interface HeadlineToken {
  lower: string;
  start: number;
}

const RAID_HEADLINE_SUFFIX_RULES: ReadonlyArray<{
  suffixWords: readonly string[];
  resolveTier: (rawBossPart: string) => RaidTier;
}> = [
  { suffixWords: ['in', 'super', 'mega', 'raids'], resolveTier: () => 'super-mega' },
  { suffixWords: ['in', 'primal', 'raids'], resolveTier: () => 'primal' },
  { suffixWords: ['in', '6-star', 'raid', 'battles'], resolveTier: () => '6' },
  { suffixWords: ['in', '5-star', 'raid', 'battles'], resolveTier: () => '5' },
  { suffixWords: ['in', 'elite', 'raid', 'battles'], resolveTier: () => '5' },
  { suffixWords: ['in', 'shadow', 'raids'], resolveTier: () => 'shadow-5' },
  { suffixWords: ['in', '4-star', 'raid', 'battles'], resolveTier: () => '4' },
  { suffixWords: ['in', 'mega', 'raids'], resolveTier: rawBossPart => mapRaidTier('mega', rawBossPart) },
  { suffixWords: ['in', '3-star', 'raid', 'battles'], resolveTier: () => '3' },
  { suffixWords: ['in', '1-star', 'raid', 'battles'], resolveTier: () => '1' }
];

function tokenizeHeadline(input: string): HeadlineToken[] {
  const tokens: HeadlineToken[] = [];
  const len = input.length;
  let i = 0;
  while (i < len) {
    while (i < len && input[i].trim().length === 0) i++;
    if (i >= len) break;
    const start = i;
    while (i < len && input[i].trim().length > 0) i++;
    tokens.push({ lower: input.slice(start, i).toLowerCase(), start });
  }
  return tokens;
}

function findBossBeforeRaidSuffix(
  name: string,
  tokens: HeadlineToken[],
  suffixWords: readonly string[]
): string | null {
  const suffixLen = suffixWords.length;
  const lastIdx = suffixLen - 1;
  for (let i = 1; i <= tokens.length - suffixLen; i++) {
    let matched = true;
    for (let j = 0; j < lastIdx; j++) {
      if (tokens[i + j].lower !== suffixWords[j]) {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    if (!tokens[i + lastIdx].lower.startsWith(suffixWords[lastIdx])) continue;

    const trimmedPrefix = name.slice(0, tokens[i].start).trim();
    if (!trimmedPrefix) continue;
    if (
      trimmedPrefix.includes('\n') ||
      trimmedPrefix.includes('\r') ||
      trimmedPrefix.includes('\u2028') ||
      trimmedPrefix.includes('\u2029')
    ) {
      continue;
    }
    return trimmedPrefix;
  }
  return null;
}

export function parseRaidEventHeadline(eventName: string): {
  bossNames: string[];
  tier: RaidTier | null;
  isUnannounced: boolean;
} {
  const name = (eventName || '').trim();
  let rawBossPart = '';
  let tier: RaidTier | null = null;

  const tokens = tokenizeHeadline(name);
  for (const rule of RAID_HEADLINE_SUFFIX_RULES) {
    const matchedBoss = findBossBeforeRaidSuffix(name, tokens, rule.suffixWords);
    if (matchedBoss) {
      rawBossPart = matchedBoss;
      tier = rule.resolveTier(rawBossPart);
      break;
    }
  }

  if (!rawBossPart || !tier) {
    return { bossNames: [], tier: null, isUnannounced: false };
  }

  if (isUnannouncedBossPlaceholder(rawBossPart)) {
    return { bossNames: [], tier, isUnannounced: true };
  }

  const bossNames = rawBossPart
    .split(/,|\sand\s|&/i)
    .map(s => s.trim())
    .filter(s => s.length > 0 && !isUnannouncedBossPlaceholder(s));

  return {
    bossNames,
    tier,
    isUnannounced: bossNames.length === 0
  };
}

function parseTimestampMs(iso?: string | null): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function toScheduleLocalIso(dateStr: string, defaultHour: number): string {
  const clean = dateStr.trim();
  if (/T\d{2}:\d{2}/.test(clean)) return clean;
  const hh = String(defaultHour).padStart(2, '0');
  return `${clean}T${hh}:00:00.000`;
}

export interface ExtractedScheduleResult {
  windows: ScheduledRaidWindow[];
  /** Active/scheduled unannounced placeholder windows per tier (e.g. `??? in 5-Star Raid Battles`) */
  unannouncedTierWindows: Array<{ tier: RaidTier; startTime: string; endTime: string; eventID: string; eventName: string }>;
}

/**
 * Extracts all known scheduled raid windows (past, active, and upcoming) from:
 * 1. Official raid rotation events (`raid-battles`, `raid-day`, etc.)
 * 2. Global event details (`details.raids` for Celebration Events, Raid Days, Holidays, etc.)
 * 3. Monthly schedule (`monthlySchedule.raidRotations`)
 * 4. Pokébattler upcoming bosses with explicit `startTime`
 */
export function extractScheduledRaidWindows(params: {
  events?: EventData[];
  eventDetails?: Record<string, SpecialEventDetails>;
  monthlySchedule?: MonthlyScheduleData | null;
  liveUpcoming?: RawRaidInput[];
}): ExtractedScheduleResult {
  const rawWindows: ScheduledRaidWindow[] = [];
  const unannouncedTierWindows: ExtractedScheduleResult['unannouncedTierWindows'] = [];
  const events = Array.isArray(params.events) ? params.events : [];
  const eventDetails = params.eventDetails || {};

  for (const ev of events) {
    if (!ev || !ev.start || !ev.end) continue;
    const startMs = parseTimestampMs(ev.start);
    const endMs = parseTimestampMs(ev.end);
    if (startMs === null || endMs === null || endMs <= startMs) continue;
    if (isLocalInPersonOnlyEvent(ev)) continue;

    const eventTypeLower = String(ev.eventType || '').toLowerCase();
    // Skip 1-hour Raid Hour events so they don't fragment week-long rotations
    if (eventTypeLower === 'raid-hour' || /^raid-hour-/i.test(ev.eventID || '')) continue;

    const addedFromEvent = new Set<string>();

    // 1. Parse official raid headline ("Mega Gengar in Mega Raids", "Ho-Oh in 5-Star Raid Battles", etc.)
    if (eventTypeLower.includes('raid')) {
      const parsed = parseRaidEventHeadline(ev.name || '');
      if (parsed.isUnannounced && parsed.tier) {
        unannouncedTierWindows.push({
          tier: parsed.tier,
          startTime: ev.start,
          endTime: ev.end,
          eventID: ev.eventID,
          eventName: ev.name
        });
      }
      if (parsed.tier && parsed.bossNames.length > 0) {
        const evShiny = ev.extraData?.raidbattles?.bosses?.[0]?.canBeShiny ?? true;
        for (const bossName of parsed.bossNames) {
          const resolvedTier = mapRaidTier(parsed.tier, bossName);
          const cleanName =
            resolvedTier.startsWith('shadow-') && !/^shadow\s+/i.test(bossName)
              ? `Shadow ${bossName}`
              : bossName;
          const k = getRaidBossKey(cleanName, resolvedTier);
          if (addedFromEvent.has(k)) continue;
          addedFromEvent.add(k);
          rawWindows.push({
            name: cleanName,
            tier: resolvedTier,
            canBeShiny: evShiny,
            startTime: ev.start,
            endTime: ev.end,
            eventID: ev.eventID,
            eventName: ev.name,
            source: 'official-event'
          });
        }
      }
    }

    // 2. Parse structured `details.raids` from global event details (e.g. Celebration Events, Raid Days, Holidays)
    const details = eventDetails[ev.eventID];
    if (details && Array.isArray(details.raids) && details.raids.length > 0) {
      for (const tierGroup of details.raids) {
        if (!tierGroup || !Array.isArray(tierGroup.list)) continue;
        const rawTierStr = String(tierGroup.tier || '').toLowerCase().trim();
        // Skip Max Battles (handled separately by MaxBattleBoss)
        if (rawTierStr === 'max' || rawTierStr.includes('dynamax') || rawTierStr.includes('gigantamax')) {
          continue;
        }
        for (const item of tierGroup.list) {
          if (!item || !item.name || isUnannouncedBossPlaceholder(item.name)) continue;
          const rawName = item.name.trim();
          if (/^(?:dynamax|gigantamax)\s+/i.test(rawName)) continue;
          const resolvedTier = mapRaidTier(rawTierStr || '5', rawName);
          const cleanName =
            resolvedTier.startsWith('shadow-') && !/^shadow\s+/i.test(rawName)
              ? `Shadow ${rawName}`
              : rawName;
          const k = getRaidBossKey(cleanName, resolvedTier);
          if (addedFromEvent.has(k)) continue;
          addedFromEvent.add(k);
          rawWindows.push({
            name: cleanName,
            tier: resolvedTier,
            canBeShiny: item.canBeShiny ?? true,
            startTime: ev.start,
            endTime: ev.end,
            eventID: ev.eventID,
            eventName: ev.name,
            source: 'official-event'
          });
        }
      }
    }
  }

  // 3. Monthly schedule raid rotations (covers schedule entries even before events are re-synthesized)
  if (params.monthlySchedule && Array.isArray(params.monthlySchedule.raidRotations)) {
    for (const rot of params.monthlySchedule.raidRotations) {
      if (!rot || !rot.start || !rot.end || !Array.isArray(rot.bosses)) continue;
      const startTime = toScheduleLocalIso(rot.start, 6);
      const endTime = toScheduleLocalIso(rot.end, 22);
      const startMs = parseTimestampMs(startTime);
      const endMs = parseTimestampMs(endTime);
      if (startMs === null || endMs === null || endMs <= startMs) continue;

      for (const rawBoss of rot.bosses) {
        const bossName = String(rawBoss || '').trim();
        if (!bossName || isUnannouncedBossPlaceholder(bossName)) continue;
        const resolvedTier = mapRaidTier(rot.tier, bossName);
        const cleanName =
          resolvedTier.startsWith('shadow-') && !/^shadow\s+/i.test(bossName)
            ? `Shadow ${bossName}`
            : bossName;
        rawWindows.push({
          name: cleanName,
          tier: resolvedTier,
          canBeShiny: rot.canBeShiny ?? true,
          startTime,
          endTime,
          source: 'monthly-schedule'
        });
      }
    }
  }

  // 4. Upcoming Pokébattler entries with explicit startTime
  for (const up of params.liveUpcoming || []) {
    if (!up || !up.name || !up.startTime || isUnannouncedBossPlaceholder(up.name)) continue;
    const startMs = parseTimestampMs(up.startTime);
    if (startMs === null) continue;
    const resolvedTier = mapRaidTier(up.tier, up.name);
    rawWindows.push({
      name: up.name.trim(),
      tier: resolvedTier,
      canBeShiny: up.canBeShiny ?? true,
      startTime: up.startTime,
      ...(up.endTime ? { endTime: up.endTime } : {}),
      source: 'pokebattler-upcoming'
    });
  }

  // Merge overlapping windows for the same (name, tier) keeping earliest start & latest end
  const mergedByKey = new Map<string, ScheduledRaidWindow[]>();
  for (const win of rawWindows) {
    const key = getRaidBossKey(win.name, win.tier);
    const list = mergedByKey.get(key) || [];
    const winStart = parseTimestampMs(win.startTime)!;
    const winEnd = parseTimestampMs(win.endTime) ?? winStart + 7 * 24 * 60 * 60 * 1000;

    const overlapping = list.find(existing => {
      const exStart = parseTimestampMs(existing.startTime)!;
      const exEnd = parseTimestampMs(existing.endTime) ?? exStart + 7 * 24 * 60 * 60 * 1000;
      // Treat windows within 24h of each other as the same rotation slot (handles UTC vs local offset)
      const toleranceMs = 24 * 60 * 60 * 1000;
      return winStart <= exEnd + toleranceMs && exStart <= winEnd + toleranceMs;
    });

    if (overlapping) {
      const exStart = parseTimestampMs(overlapping.startTime)!;
      const exEnd = parseTimestampMs(overlapping.endTime);
      // Prefer official-event metadata over monthly-schedule or pokebattler-upcoming
      if (win.source === 'official-event' && overlapping.source !== 'official-event') {
        overlapping.startTime = win.startTime;
        if (win.endTime) overlapping.endTime = win.endTime;
        overlapping.eventID = win.eventID || overlapping.eventID;
        overlapping.eventName = win.eventName || overlapping.eventName;
        overlapping.source = 'official-event';
      } else {
        if (winStart < exStart) overlapping.startTime = win.startTime;
        const winEndExact = parseTimestampMs(win.endTime);
        if (winEndExact !== null && (exEnd === null || winEndExact > exEnd)) {
          overlapping.endTime = win.endTime;
        }
        if (!overlapping.eventID && win.eventID) overlapping.eventID = win.eventID;
        if (!overlapping.eventName && win.eventName) overlapping.eventName = win.eventName;
      }
      overlapping.canBeShiny = Boolean(overlapping.canBeShiny || win.canBeShiny);
    } else {
      list.push({ ...win });
      mergedByKey.set(key, list);
    }
  }

  const windows: ScheduledRaidWindow[] = [];
  for (const list of mergedByKey.values()) {
    windows.push(...list);
  }
  windows.sort((a, b) => (parseTimestampMs(a.startTime) || 0) - (parseTimestampMs(b.startTime) || 0));

  return { windows, unannouncedTierWindows };
}

export interface ReconcileRaidRotationInput {
  nowMs?: number;
  previousBosses?: ScrapedRaidBoss[];
  liveUpstream: {
    source: 'pokebattler' | 'pokemon-go-api' | 'cache' | 'override' | 'none';
    provider?: 'pokebattler' | 'pokemon-go-api' | 'override' | 'none';
    raids: RawRaidInput[];
    upcomingRaids?: RawRaidInput[];
  };
  events?: EventData[];
  eventDetails?: Record<string, SpecialEventDetails>;
  monthlySchedule?: MonthlyScheduleData | null;
}

export interface ReconcileRaidRotationOutput {
  bosses: ScrapedRaidBoss[];
  report: RaidReconciliationReport;
}

/**
 * Pure, deterministic Raid Rotation Reconciliation Engine:
 * 1. Activates strictly currently-running scheduled event raid windows (`start <= now < end`).
 *    NEVER prematurely promotes future events (e.g. next week's 5★ boss) into active raids.
 * 2. Compares live upstream JSON (Pokébattler / pokemon-go-api) against the active set:
 *    - Merges metadata (event endTime/eventID + live shiny flag) for matched bosses.
 *    - Auto-adds missing active bosses from live JSON (covering unannounced `???` rotations,
 *      1★/3★/Shadow tiers, and surprise event raids).
 *    - Rejects stale upstream entries that are already known to have expired in official schedules.
 * 3. Automatically prunes expired bosses from previous state (no more stuck Mega Slowbro!).
 * 4. Calculates the exact `nextTransitionAt` timestamp so backend & frontend timers fire on time.
 */
export function reconcileRaidRotation(
  input: ReconcileRaidRotationInput
): ReconcileRaidRotationOutput {
  const nowMs = input.nowMs ?? Date.now();
  const previousBosses = Array.isArray(input.previousBosses) ? input.previousBosses : [];
  const liveRaids = Array.isArray(input.liveUpstream?.raids) ? input.liveUpstream.raids : [];
  const liveUpcoming = Array.isArray(input.liveUpstream?.upcomingRaids)
    ? input.liveUpstream.upcomingRaids
    : [];
  const effectiveProvider =
    input.liveUpstream?.provider ||
    (input.liveUpstream?.source === 'pokebattler' ||
    input.liveUpstream?.source === 'pokemon-go-api' ||
    input.liveUpstream?.source === 'override'
      ? input.liveUpstream.source
      : 'none');

  const { windows, unannouncedTierWindows } = extractScheduledRaidWindows({
    events: input.events,
    eventDetails: input.eventDetails,
    monthlySchedule: input.monthlySchedule,
    liveUpcoming
  });

  // Partition scheduled windows into expired, active, and upcoming
  const activeScheduled: ScheduledRaidWindow[] = [];
  const expiredScheduled: ScheduledRaidWindow[] = [];
  const upcomingScheduled: ScheduledRaidWindow[] = [];

  for (const win of windows) {
    const startMs = parseTimestampMs(win.startTime);
    const endMs = parseTimestampMs(win.endTime);
    if (startMs === null) continue;

    if (endMs !== null && endMs <= nowMs) {
      expiredScheduled.push(win);
    } else if (startMs <= nowMs && (endMs === null || nowMs < endMs)) {
      activeScheduled.push(win);
    } else if (startMs > nowMs) {
      upcomingScheduled.push(win);
    }
  }

  const activeScheduledKeys = new Set(activeScheduled.map(w => getRaidBossKey(w.name, w.tier)));
  const activeScheduledUpperTiers = new Set<RaidTier>(
    activeScheduled.map(w => w.tier).filter(t => UPPER_TIERS.has(t))
  );

  // Bosses explicitly known to have ended (with no current active window)
  const expiredKeys = new Set(
    expiredScheduled
      .map(w => getRaidBossKey(w.name, w.tier))
      .filter(k => !activeScheduledKeys.has(k))
  );

  // Bosses only scheduled far in the future (>18h ahead) with no active window
  const farFutureOnlyKeys = new Set(
    upcomingScheduled
      .filter(w => {
        const sMs = parseTimestampMs(w.startTime);
        return sMs !== null && sMs - nowMs > MAX_TIMEZONE_LEAD_MS;
      })
      .map(w => getRaidBossKey(w.name, w.tier))
      .filter(k => !activeScheduledKeys.has(k))
  );

  // Active unannounced placeholder window per tier (for endTime attribution of auto-filled live bosses)
  const activeUnannouncedByTier = new Map<
    RaidTier,
    { startTime: string; endTime: string; eventID: string; eventName: string }
  >();
  for (const uw of unannouncedTierWindows) {
    const sMs = parseTimestampMs(uw.startTime);
    const eMs = parseTimestampMs(uw.endTime);
    if (sMs !== null && eMs !== null && sMs <= nowMs && nowMs < eMs) {
      activeUnannouncedByTier.set(uw.tier, uw);
    }
  }

  // Reconciled raw inputs keyed by canonical bossKey
  const reconciledMap = new Map<string, RawRaidInput>();
  const addedReasons = new Map<string, 'upstream-missing' | 'scheduled-active'>();
  let matchedCount = 0;

  // Step A: Populate strictly active scheduled event raids
  for (const win of activeScheduled) {
    const key = getRaidBossKey(win.name, win.tier);
    const existing = reconciledMap.get(key);
    if (existing) {
      existing.canBeShiny = Boolean(existing.canBeShiny || win.canBeShiny);
      const exEnd = parseTimestampMs(existing.endTime);
      const winEnd = parseTimestampMs(win.endTime);
      if (winEnd !== null && (exEnd === null || winEnd > exEnd)) {
        existing.endTime = win.endTime;
      }
      continue;
    }
    reconciledMap.set(key, {
      name: win.name,
      tier: win.tier,
      canBeShiny: win.canBeShiny,
      startTime: win.startTime,
      ...(win.endTime ? { endTime: win.endTime } : {}),
      ...(win.eventID ? { eventID: win.eventID } : {}),
      ...(win.eventName ? { eventName: win.eventName } : {}),
      rotationSource: win.source === 'monthly-schedule' ? 'monthly-schedule' : 'official-event'
    });
    addedReasons.set(key, 'scheduled-active');
  }

  // Step B: Compare & merge live upstream JSON against our active list
  for (const rawItem of liveRaids) {
    if (!rawItem || !rawItem.name || isUnannouncedBossPlaceholder(rawItem.name)) continue;

    // Respect explicit upstream timestamps if present
    const upStartMs = parseTimestampMs(rawItem.startTime);
    const upEndMs = parseTimestampMs(rawItem.endTime);
    if (upStartMs !== null && upStartMs > nowMs) continue;
    if (upEndMs !== null && upEndMs <= nowMs) continue;

    const resolvedTier = mapRaidTier(rawItem.tier, rawItem.name);
    const cleanName =
      resolvedTier.startsWith('shadow-') && !/^shadow\s+/i.test(rawItem.name.trim())
        ? `Shadow ${rawItem.name.trim()}`
        : rawItem.name.trim();
    const key = getRaidBossKey(cleanName, resolvedTier);

    const existing = reconciledMap.get(key);
    if (existing) {
      // Matched! Merge shiny flag & missing timestamps
      existing.canBeShiny = Boolean(existing.canBeShiny || rawItem.canBeShiny);
      if (!existing.startTime && rawItem.startTime) existing.startTime = rawItem.startTime;
      if (!existing.endTime && rawItem.endTime) existing.endTime = rawItem.endTime;
      existing.rotationSource = 'both';
      matchedCount++;
      continue;
    }

    // Reject upstream bosses explicitly known to have already ended
    if (expiredKeys.has(key)) {
      continue;
    }

    // Reject far-future-only bosses accidentally leaked into upstream active list
    if (farFutureOnlyKeys.has(key)) {
      continue;
    }

    // If using slower static pokemon-go-api fallback, don't let stale upper-tier entries
    // override or duplicate a tier that already has an active official scheduled boss
    if (
      effectiveProvider === 'pokemon-go-api' &&
      UPPER_TIERS.has(resolvedTier) &&
      activeScheduledUpperTiers.has(resolvedTier)
    ) {
      continue;
    }

    // Missing from our scheduled list -> AUTO-ADD from live JSON!
    const fallbackUnannouncedWindow = activeUnannouncedByTier.get(resolvedTier);
    reconciledMap.set(key, {
      name: cleanName,
      tier: resolvedTier,
      canBeShiny: rawItem.canBeShiny ?? true,
      startTime: rawItem.startTime || fallbackUnannouncedWindow?.startTime,
      endTime: rawItem.endTime || fallbackUnannouncedWindow?.endTime,
      eventID: rawItem.eventID || fallbackUnannouncedWindow?.eventID,
      eventName: rawItem.eventName || fallbackUnannouncedWindow?.eventName,
      rotationSource: 'live-json'
    });
    addedReasons.set(key, 'upstream-missing');
  }

  // Step C: Enrich reconciled list OR fall back to non-expired previousBosses if both live & schedule were empty
  let finalBosses: ScrapedRaidBoss[] = [];
  if (reconciledMap.size > 0) {
    finalBosses = enrichRaids(Array.from(reconciledMap.values()));
  } else if (previousBosses.length > 0) {
    // Offline emergency fallback: still strictly prune expired bosses!
    const nonExpiredPrevious = previousBosses.filter(b => {
      const k = getRaidBossKey(b.name, b.tier);
      if (expiredKeys.has(k)) return false;
      const endMs = parseTimestampMs(b.endTime);
      if (endMs !== null && endMs <= nowMs) return false;
      return true;
    });
    finalBosses = sortRaidBossesDescending(
      nonExpiredPrevious.map(b => ({ ...b, rotationSource: b.rotationSource || 'fallback' }))
    );
  }

  // Deduplicate by canonical key and enforce descending tier order
  const deduped: ScrapedRaidBoss[] = [];
  const seenFinal = new Set<string>();
  for (const boss of finalBosses) {
    const key = getRaidBossKey(boss.name, boss.tier);
    if (seenFinal.has(key)) continue;
    seenFinal.add(key);
    deduped.push(boss);
  }
  const sortedFinal = sortRaidBossesDescending(deduped);

  // Step D: Build reconciliation diff report (previous site bosses vs new reconciled bosses)
  const prevMap = new Map<string, ScrapedRaidBoss>();
  for (const prev of previousBosses) {
    prevMap.set(getRaidBossKey(prev.name, prev.tier), prev);
  }
  const nextMap = new Map<string, ScrapedRaidBoss>();
  for (const next of sortedFinal) {
    nextMap.set(getRaidBossKey(next.name, next.tier), next);
  }

  const added: RaidReconciliationDiffItem[] = [];
  for (const [key, boss] of nextMap.entries()) {
    if (!prevMap.has(key)) {
      added.push({
        name: boss.name,
        tier: boss.tier,
        reason: addedReasons.get(key) || 'upstream-missing',
        startTime: boss.startTime,
        endTime: boss.endTime,
        eventID: boss.eventID
      });
    }
  }

  const removed: RaidReconciliationDiffItem[] = [];
  for (const [key, boss] of prevMap.entries()) {
    if (!nextMap.has(key)) {
      const endMs = parseTimestampMs(boss.endTime);
      const wasExpired = expiredKeys.has(key) || (endMs !== null && endMs <= nowMs);
      removed.push({
        name: boss.name,
        tier: boss.tier,
        reason: wasExpired ? 'expired' : 'left-rotation',
        startTime: boss.startTime,
        endTime: boss.endTime,
        eventID: boss.eventID
      });
    }
  }

  // Step E: Compute exact next scheduled transition timestamp (earliest upcoming start or active end > nowMs)
  let nextTransitionMs: number | null = null;
  let nextTransitionReason: string | null = null;

  const considerTransition = (tsMs: number | null, reason: string) => {
    if (tsMs === null || tsMs <= nowMs) return;
    if (nextTransitionMs === null || tsMs < nextTransitionMs) {
      nextTransitionMs = tsMs;
      nextTransitionReason = reason;
    }
  };

  for (const boss of sortedFinal) {
    const endMs = parseTimestampMs(boss.endTime);
    considerTransition(endMs, `End: ${boss.name} (${boss.tier})`);
  }
  for (const up of upcomingScheduled) {
    const startMs = parseTimestampMs(up.startTime);
    considerTransition(startMs, `Start: ${up.name} (${up.tier})`);
  }

  const report: RaidReconciliationReport = {
    checkedAt: new Date(nowMs).toISOString(),
    upstreamSource: input.liveUpstream?.source || 'none',
    upstreamCount: liveRaids.length,
    previousCount: previousBosses.length,
    activeCount: sortedFinal.length,
    matchedCount,
    added,
    removed,
    upcoming: upcomingScheduled.slice(0, 30),
    nextTransitionAt: nextTransitionMs !== null ? new Date(nextTransitionMs).toISOString() : null,
    nextTransitionReason
  };

  return { bosses: sortedFinal, report };
}

/**
 * Checks whether a cached raid list or reconciliation report has crossed a scheduled
 * start/end boundary and must be invalidated immediately.
 */
export function hasRaidRotationCrossedBoundary(params: {
  cachedBosses?: ScrapedRaidBoss[] | null;
  lastReport?: RaidReconciliationReport | null;
  nowMs?: number;
}): boolean {
  const nowMs = params.nowMs ?? Date.now();
  const cachedBosses = params.cachedBosses || [];
  const report = params.lastReport ?? lastReportInMemory;

  for (const boss of cachedBosses) {
    const endMs = parseTimestampMs(boss?.endTime);
    if (endMs !== null && endMs <= nowMs) {
      return true;
    }
  }

  if (report?.nextTransitionAt) {
    const transMs = parseTimestampMs(report.nextTransitionAt);
    if (transMs !== null && transMs <= nowMs) {
      return true;
    }
  }

  return false;
}

export async function saveLastRaidReconciliationReport(
  report: RaidReconciliationReport
): Promise<void> {
  lastReportInMemory = report;
  await dataStore.set(getReportStoreKey(), report).catch(() => {});
}

export async function getLastRaidReconciliationReport(): Promise<RaidReconciliationReport | null> {
  if (lastReportInMemory) return lastReportInMemory;
  const stored = await dataStore
    .get<RaidReconciliationReport | null>(getReportStoreKey(), { defaultValue: null })
    .catch(() => null);
  if (stored) lastReportInMemory = stored;
  return stored;
}

export function clearInMemoryReconciliationReport(): void {
  lastReportInMemory = null;
}

export { CANONICAL_RAID_TIER_ORDER };
