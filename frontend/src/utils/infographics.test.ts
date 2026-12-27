import { describe, it, expect } from 'vitest';
import type { EventData } from '../components/EventCard';
import {
  filterEventsForMonth,
  categorizeMonthlyEvents,
  generateWeeklyTimeline,
  cleanEventName,
  getSpotlightBonus,
  getWeekMondayToSundayRange
} from './infographics';
import { inferBonusVisual } from './infographicLabels';

// Mock data helper
const createMockEvent = (id: string, name: string, type: string, start: string, end: string, extraData?: any): EventData => ({
  eventID: id,
  name,
  eventType: type,
  heading: name,
  link: 'https://pogoevents.app',
  start,
  end,
  image: 'https://example.com/image.png',
  extraData
});

describe('Infographics Utilities', () => {
  describe('cleanEventName', () => {
    it('removes redundant suffix texts from event names based on type', () => {
      expect(cleanEventName('Xerneas in 5-Star Raid Battles')).toBe('Xerneas');
      expect(cleanEventName('Mega Gyarados in Mega Raids')).toBe('Mega Gyarados');
      expect(cleanEventName('Shadow Mewtwo in Shadow Raids')).toBe('Shadow Mewtwo');
      expect(cleanEventName('Beldum during Max Monday')).toBe('Beldum');
      expect(cleanEventName('Bulbasaur Spotlight Hour')).toBe('Bulbasaur');
      expect(cleanEventName('Necrozma Raid Hour')).toBe('Necrozma');
    });
  });

  describe('getSpotlightBonus', () => {
    it('extracts bonus text from extraData or event properties', () => {
      const eventWithExtra = createMockEvent('1', 'Bulbasaur Spotlight Hour', 'pokemon-spotlight-hour', '2026-08-11T18:00:00Z', '2026-08-11T19:00:00Z', {
        spotlight: { bonus: '2× Catch XP' }
      });
      expect(getSpotlightBonus(eventWithExtra)).toBe('2× Catch XP');

      const eventInTitle = createMockEvent('2', 'Pikachu Spotlight Hour (2x Catch Stardust)', 'pokemon-spotlight-hour', '2026-08-18T18:00:00Z', '2026-08-18T19:00:00Z');
      expect(getSpotlightBonus(eventInTitle)).toBe('2× Catch Stardust');
    });
  });

  describe('getWeekMondayToSundayRange', () => {
    it('calculates full Monday to Sunday calendar week range for given week number', () => {
      // August 2026: Aug 1 is Saturday, Aug 3 is Monday (Week 1 Monday = Aug 3, or Monday of Week 1)
      const rangeWeek2 = getWeekMondayToSundayRange(2, 7, 2026); // August (monthIndex = 7)
      expect(rangeWeek2.monday.getDay()).toBe(1); // Monday
      expect(rangeWeek2.sunday.getDay()).toBe(0); // Sunday
    });
  });

  describe('filterEventsForMonth', () => {
    it('filters events falling within the given month and excludes Ultra League', () => {
      const events = [
        createMockEvent('1', 'Spotlight Hour', 'pokemon-spotlight-hour', '2026-08-05T18:00:00Z', '2026-08-05T19:00:00Z'),
        createMockEvent('2', 'September Event', 'pokemon-spotlight-hour', '2026-09-01T18:00:00Z', '2026-09-01T19:00:00Z'),
        createMockEvent('3', 'Ultra League PvP', 'raid-battles', '2026-08-10T10:00:00Z', '2026-08-17T10:00:00Z', { isPvP: true }),
        createMockEvent('4', 'August Showdown', 'pokemon-spotlight-hour', '2026-08-10T10:00:00Z', '2026-08-17T10:00:00Z')
      ];

      events[2].name = 'Ultra League Fantasy Cup';
      
      const result = filterEventsForMonth(events, 7, 2026);
      
      expect(result.map(e => e.eventID)).toContain('1');
      expect(result.map(e => e.eventID)).toContain('4');
      expect(result.map(e => e.eventID)).not.toContain('2');
      expect(result.map(e => e.eventID)).not.toContain('3');
    });
  });

  describe('categorizeMonthlyEvents', () => {
    it('correctly categorizes events and splits spotlight and raid hours', () => {
      const events = [
        createMockEvent('1', 'Beldum Community Day', 'community-day', '2026-08-10T14:00:00Z', '2026-08-10T17:00:00Z'),
        createMockEvent('2', 'Xerneas Raids', 'raid-battles', '2026-08-11T10:00:00Z', '2026-08-21T10:00:00Z'),
        createMockEvent('3', 'Bulbasaur Spotlight Hour', 'pokemon-spotlight-hour', '2026-08-12T18:00:00Z', '2026-08-12T19:00:00Z'),
        createMockEvent('4', 'Max Monday', 'max-mondays', '2026-08-17T18:00:00Z', '2026-08-17T19:00:00Z'),
        createMockEvent('5', 'Daily PokeCoin Bounty Part 1 (Ticket)', 'ticket-event', '2026-08-01T10:00:00Z', '2026-08-31T20:00:00Z'),
        createMockEvent('6', 'Necrozma Raid Hour', 'raid-hour', '2026-08-19T18:00:00Z', '2026-08-19T19:00:00Z')
      ];

      const categories = categorizeMonthlyEvents(events);

      expect(categories.communityDays.events.map(e => e.eventID)).toContain('1');
      expect(categories.raids.events.map(e => e.eventID)).toContain('2');
      expect(categories.spotlights.events.map(e => e.eventID)).toContain('3');
      expect(categories.raidHours.events.map(e => e.eventID)).toContain('6');
      expect(categories.dynamax.events.map(e => e.eventID)).toContain('4');
      expect(categories.goPass.events.map(e => e.eventID)).toContain('5');

      expect(categories.spotlights.colorTheme).toBe('orange');
      expect(categories.raidHours.colorTheme).toBe('blue');
    });
  });

  describe('generateWeeklyTimeline', () => {
    it('only shows long-term events on their start date and skips days with no events', () => {
      const events = [
        createMockEvent('1', 'Xerneas Raids Rotation', 'raid-battles', '2026-08-11T10:00:00Z', '2026-08-18T10:00:00Z'),
        createMockEvent('2', 'Bulbasaur Spotlight Hour', 'pokemon-spotlight-hour', '2026-08-12T18:00:00Z', '2026-08-12T19:00:00Z'),
      ];

      const timeline = generateWeeklyTimeline(events, 2, 7, 2026);

      const tuesday = timeline.find(day => day.date.getDate() === 11);
      expect(tuesday?.event?.eventID).toBe('1');

      const wednesday = timeline.find(day => day.date.getDate() === 12);
      expect(wednesday?.event?.eventID).toBe('2');

      const thursday = timeline.find(day => day.date.getDate() === 13);
      expect(thursday).toBeUndefined();
    });

    it('categorizes general thematic events (Winter Holiday) into specialEvents and expands multi-day daySummaries with secondary events', () => {
      const winterHoliday = createMockEvent(
        'winter-holiday-2026',
        'Winter Holiday',
        'event',
        '2026-12-22T10:00:00.000',
        '2026-12-28T20:00:00.000'
      );
      const decCd = createMockEvent(
        'community-day-december-2026',
        'December Community Day 2026',
        'community-day',
        '2026-12-12T14:00:00.000',
        '2026-12-13T17:00:00.000',
        {
          summaryPreview: {
            featuredPokemon: [{ name: 'Gible', image: '' }],
            topBonuses: [],
            daySummaries: [
              {
                dayIndex: 1,
                date: '2026-12-12',
                startTime: '14:00',
                endTime: '17:00',
                label: { cs: 'Den 1', en: 'Day 1' },
                featuredPokemon: [{ name: 'Tinkatink', image: '' }]
              },
              {
                dayIndex: 2,
                date: '2026-12-13',
                startTime: '14:00',
                endTime: '17:00',
                label: { cs: 'Den 2', en: 'Day 2' },
                featuredPokemon: [{ name: 'Gible', image: '' }]
              }
            ]
          }
        }
      );
      const satRaidDay = createMockEvent(
        'extra-raid-day',
        'Bonus Raid Day',
        'raid-day',
        '2026-12-12T11:00:00.000',
        '2026-12-12T14:00:00.000'
      );

      const categories = categorizeMonthlyEvents([winterHoliday, decCd]);
      expect(categories.specialEvents.events.map(e => e.eventID)).toContain('winter-holiday-2026');
      expect(categories.communityDays.events.map(e => e.eventID)).toContain('community-day-december-2026');

      // December 2026: Week 1 Monday is Dec 7 -> Dec 12 is Saturday, Dec 13 is Sunday
      const week1 = generateWeeklyTimeline([decCd, satRaidDay], 1, 11, 2026);
      const sat = week1.find(d => d.date.getDate() === 12);
      const sun = week1.find(d => d.date.getDate() === 13);

      expect(sat?.event?.eventID).toBe('community-day-december-2026');
      expect(sat?.daySummary?.dayIndex).toBe(1);
      expect(sat?.daySummary?.startTime).toBe('14:00');
      expect(sat?.secondaryEvent?.eventID).toBe('extra-raid-day');

      expect(sun?.event?.eventID).toBe('community-day-december-2026');
      expect(sun?.daySummary?.dayIndex).toBe(2);
    });

    it('does not misclassify Nosepass Spotlight Hour into goPass and handles missing end dates', () => {
      const nosepass = createMockEvent(
        'sh-nosepass',
        'Nosepass Spotlight Hour',
        'pokemon-spotlight-hour',
        '2026-08-11T18:00:00Z',
        ''
      );
      const cats = categorizeMonthlyEvents([nosepass]);
      expect(cats.spotlights.events.map((e) => e.eventID)).toContain('sh-nosepass');
      expect(cats.goPass.events.map((e) => e.eventID)).not.toContain('sh-nosepass');

      const filtered = filterEventsForMonth([nosepass], 7, 2026);
      expect(filtered.map((e) => e.eventID)).toContain('sh-nosepass');
    });
  });

  describe('inferBonusVisual', () => {
    it('does not parse XP amounts like "500 XP" as a multiplier badge and strips leading ASCII 2x cleanly', () => {
      const xpFlat = inferBonusVisual('500 XP per PokéStop spin', 'en');
      expect(xpFlat.valueBadge).toBeUndefined();
      expect(xpFlat.iconAsset).toBe('/images/items/xp-badge.svg');

      const doubled = inferBonusVisual('2x Catch Candy', 'en');
      expect(doubled.valueBadge).toBe('2×');
      expect(doubled.shortLabel).toBe('Catch Candy');

      const halfHatch = inferBonusVisual('1/2 Hatch Distance', 'en');
      expect(halfHatch.valueBadge).toBe('½');
      expect(halfHatch.shortLabel).toBe('Hatch Distance');
    });
  });
});
