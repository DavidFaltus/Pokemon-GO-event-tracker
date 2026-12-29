'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { splitMultiPokemonNames } from '../utils/multiPokemonUtils';

const SpotlightInfographic = dynamic(
  () => import('./SpotlightInfographic').then((m) => ({ default: m.SpotlightInfographic })),
  { ssr: false }
);
const CommunityDayInfographic = dynamic(
  () => import('./CommunityDayInfographic').then((m) => ({ default: m.CommunityDayInfographic })),
  { ssr: false }
);
const RaidInfographic = dynamic(
  () => import('./RaidInfographic').then((m) => ({ default: m.RaidInfographic })),
  { ssr: false }
);
const RocketInfographic = dynamic(
  () => import('./RocketInfographic').then((m) => ({ default: m.RocketInfographic })),
  { ssr: false }
);
const MaxInfographic = dynamic(
  () => import('./MaxInfographic').then((m) => ({ default: m.MaxInfographic })),
  { ssr: false }
);
const SeasonSummaryInfographic = dynamic(
  () => import('./SeasonSummaryInfographic').then((m) => ({ default: m.SeasonSummaryInfographic })),
  { ssr: false }
);
const EventInfographic = dynamic(
  () => import('./EventInfographic').then((m) => ({ default: m.EventInfographic })),
  { ssr: false }
);

export type InfographicArchetype =
  | 'spotlight'
  | 'community-day'
  | 'raid'
  | 'rocket'
  | 'max'
  | 'season-gopass'
  | 'special-event';

/**
 * Pure, canonical archetype classifier shared across EventCard, EventInfographicDrawer,
 * and AdminPanelView. Explicitly keeps `hatch-day`, `research-day`, `catch-mastery`,
 * `pokemon-go-tour`, `go-fest`, and general events on `special-event` (`EventInfographic`).
 */
export function isMultiFeatureCommunityDay(
  event: Pick<EventData, 'eventType' | 'name' | 'eventID'> & {
    start?: string;
    end?: string;
    summaryArchetype?: string;
    extraData?: any;
  },
  specialDetails?: any
): boolean {
  const rawName = typeof event.name === 'string' ? event.name : '';
  const name = rawName.toLowerCase();
  const id = (event.eventID || '').toLowerCase();

  if (
    specialDetails?.daySchedules?.length >= 2 ||
    event.extraData?.daySchedules?.length >= 2 ||
    event.extraData?.summaryPreview?.daySummaries?.length >= 2 ||
    specialDetails?.spawns?.length >= 4 ||
    specialDetails?.featuredAttacks?.length >= 4 ||
    specialDetails?.summaryArchetype === 'festival' ||
    event.summaryArchetype === 'festival' ||
    event.extraData?.summaryPreview?.summaryArchetype === 'festival'
  ) {
    return true;
  }

  // Multi-day Community Day (e.g. December Community Day weekend)
  if (event.start && event.end) {
    const startMs = Date.parse(event.start);
    const endMs = Date.parse(event.end);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs - startMs >= 20 * 60 * 60 * 1000) {
      return true;
    }
  }

  // Recap / month-only title without a single featured species (e.g. "December Community Day 2026")
  if (/\bdecember\b/.test(name) || id.includes('december')) {
    return true;
  }

  return false;
}

export function resolveInfographicArchetype(
  event: Pick<EventData, 'eventType' | 'name' | 'eventID'> & {
    start?: string;
    end?: string;
    summaryArchetype?: string;
    extraData?: any;
  },
  specialDetails?: any
): InfographicArchetype {
  const type = (event.eventType || '').toLowerCase().trim();
  const rawName = typeof event.name === 'string' ? event.name : '';
  const name = rawName.toLowerCase();

  if (type === 'pokemon-spotlight-hour' || type === 'spotlight-hour' || name.includes('spotlight')) {
    const spCount =
      (Array.isArray(event.extraData?.spotlight?.list) ? event.extraData.spotlight.list.length : 0) ||
      (Array.isArray(specialDetails?.spawns) ? specialDetails.spawns.length : 0) ||
      splitMultiPokemonNames(event.extraData?.spotlight?.name || '').length;
    return spCount >= 4 ? 'special-event' : 'spotlight';
  }

  // Strictly single-Pokémon Community Day -> community-day; multi-day/recap CD -> special-event (EventInfographic)
  if (type === 'community-day' || name.includes('community day')) {
    return isMultiFeatureCommunityDay(event, specialDetails) ? 'special-event' : 'community-day';
  }

  // Explicit multi-feature festival / special-event types always route to EventInfographic
  // even if their title mentions "raid", "max", "rocket", or "season" (e.g. "GO Fest: Raid Finale")
  if (
    type === 'go-fest' ||
    type === 'pokemon-go-tour' ||
    type === 'wild-area' ||
    type === 'go-wild-area' ||
    type === 'safari-zone' ||
    type === 'city-safari' ||
    type === 'hatch-day' ||
    type === 'research-day' ||
    type === 'limited-research' ||
    type === 'catch-mastery' ||
    type === 'showcase' ||
    type === 'pokestop-showcase'
  ) {
    return 'special-event';
  }

  // Team GO Rocket Takeover / Rocket events (before generic raid check so "Taken Over" routes properly)
  if (
    type.includes('rocket') ||
    type === 'team-go-rocket' ||
    name.includes('rocket') ||
    name.includes('taken over')
  ) {
    return 'rocket';
  }

  // Max Mondays / Dynamax / Gigantamax Battles (avoid false-matching bare "max" in unrelated event titles)
  if (
    type === 'max-mondays' ||
    type === 'max-monday' ||
    type === 'max-battles' ||
    type.startsWith('max-') ||
    type.includes('dynamax') ||
    type.includes('gigantamax') ||
    name.includes('max monday') ||
    name.includes('max battle') ||
    name.includes('dynamax') ||
    name.includes('gigantamax')
  ) {
    const maxCount =
      (Array.isArray(event.extraData?.maxbattles?.bosses) ? event.extraData.maxbattles.bosses.length : 0) ||
      (Array.isArray(specialDetails?.raids)
        ? specialDetails.raids.reduce((acc: number, g: any) => acc + (Array.isArray(g?.list) ? g.list.length : 1), 0)
        : 0);
    return maxCount >= 4 ? 'special-event' : 'max';
  }

  // Raids (Raid Battles, Raid Hour, Raid Day, Mega Raid, Shadow Raid)
  if (
    type === 'raid-battles' ||
    type === 'raid-hour' ||
    type === 'raid-day' ||
    type === 'raid-weekend' ||
    type === 'shadow-raid' ||
    type === 'mega-raid' ||
    type.includes('raid') ||
    name.includes('raid hour') ||
    name.includes('raid day') ||
    name.includes('raid battles') ||
    name.includes('raid rotation') ||
    name.includes('mega raid') ||
    name.includes('shadow raid')
  ) {
    return 'raid';
  }

  // Season / GO Pass / Ticket events
  // Avoid matching incidental "season" in unrelated titles like "Holiday Season Celebration"
  if (
    type === 'season' ||
    type === 'go-pass' ||
    type === 'ticket-event' ||
    name.includes('go pass') ||
    name.includes('battle pass') ||
    name.startsWith('season:') ||
    /^season\s+(?:of\s+|\d+)/i.test(name)
  ) {
    return 'season-gopass';
  }

  // All multi-feature, hatch-day, research-day, tour, fest, wild-area, and thematic events
  return 'special-event';
}

export interface EventInfographicRouterProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  specialDetails?: any;
  events?: EventData[];
  showRaidTabs?: boolean;
  isAdmin?: boolean;
  initialDayIndex?: number | null;
  renderMode?: boolean;
  initialSlideIndex?: number;
  initialBossIndex?: number | null;
}

export const EventInfographicRouter: React.FC<EventInfographicRouterProps> = ({
  event,
  lang,
  timezone,
  specialDetails,
  events,
  showRaidTabs = false,
  isAdmin = false,
  initialDayIndex = null,
  renderMode = false,
  initialSlideIndex,
  initialBossIndex = null,
}) => {
  const archetype = resolveInfographicArchetype(event, specialDetails);

  switch (archetype) {
    case 'spotlight':
      return (
        <SpotlightInfographic
          event={event}
          lang={lang}
          timezone={timezone}
          specialDetails={specialDetails}
          isAdmin={isAdmin}
        />
      );
    case 'community-day':
      return (
        <CommunityDayInfographic
          event={event}
          lang={lang}
          timezone={timezone}
          specialDetails={specialDetails}
          isAdmin={isAdmin}
        />
      );
    case 'raid':
      return (
        <RaidInfographic
          event={event}
          lang={lang}
          timezone={timezone}
          showTabs={showRaidTabs}
          isAdmin={isAdmin}
          renderMode={renderMode}
          initialSlideIndex={initialSlideIndex}
          initialBossIndex={initialBossIndex}
          specialDetails={specialDetails}
        />
      );
    case 'rocket':
      return <RocketInfographic event={event} lang={lang} timezone={timezone} isAdmin={isAdmin} />;
    case 'max':
      return (
        <MaxInfographic
          event={event}
          lang={lang}
          timezone={timezone}
          specialDetails={specialDetails}
          isAdmin={isAdmin}
        />
      );
    case 'season-gopass':
      return (
        <SeasonSummaryInfographic
          event={event}
          events={events && events.length > 0 ? events : [event]}
          specialDetails={specialDetails}
          lang={lang}
          isAdmin={isAdmin}
        />
      );
    case 'special-event':
    default:
      return (
        <EventInfographic
          event={event}
          lang={lang}
          timezone={timezone}
          specialDetails={specialDetails}
          isAdmin={isAdmin}
          initialDayIndex={initialDayIndex}
        />
      );
  }
};
