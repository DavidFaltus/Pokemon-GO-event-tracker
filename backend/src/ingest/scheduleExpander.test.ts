import { describe, it, expect } from 'vitest';
import {
  deduplicateSaveTheDateAgainstFullEvents,
  expandChooseYourPathEvents,
  expandGblScheduleEvents,
  expandSaveTheDateEvents,
  filterActiveAndUpcomingEvents,
  getDefaultMonthlySchedule,
  mergeAndDeduplicateOfficialEvents,
  parseMonthlyScheduleText,
  parseMonthlyScheduleTextDeterministic,
  synthesizeMonthlyTeaserEvents,
  synthesizeRecurringScheduleEvents
} from './scheduleExpander';
import { EventData } from '../types';

describe('Multi-Event Schedule Expander', () => {
  describe('expandGblScheduleEvents', () => {
    it('parses official pokemongo.com structured GblScheduleBlockItem HTML with exact UTC timestamps and 4x Stardust flag', () => {
      const html = `
        <html>
          <head>
            <meta property="og:image" content="https://lh3.googleusercontent.com/gbl-banner-test" />
          </head>
          <body>
            <pg-gbl-schedule>
              <div data-slot="GblScheduleBlockItem" data-start-date="2026-12-01T21:00:00.000Z" data-end-date="2026-12-08T21:00:00.000Z">
                <button><span data-slot="GblScheduleBlockDates">December 1 - December 8</span></button>
                <div class="_gblScheduleBlockScheduleItemLeague_abc"><div>Great League: Mega Edition</div></div>
                <div class="_gblScheduleBlockScheduleItemLeague_abc"><div>Master League: Mega Edition</div></div>
                <div class="_gblScheduleBlockScheduleItemFooter_abc">*4× Stardust from win rewards</div>
              </div>
              <div data-slot="GblScheduleBlockItem" data-start-date="2026-12-08T21:00:00.000Z" data-end-date="2026-12-15T21:00:00.000Z">
                <button><span data-slot="GblScheduleBlockDates">December 8 - December 15</span></button>
                <div class="_gblScheduleBlockScheduleItemLeague_abc"><div>Great League: Mega Edition</div></div>
                <div class="_gblScheduleBlockScheduleItemLeague_abc"><div>Mountain Cup: Great League Edition</div></div>
              </div>
            </pg-gbl-schedule>
          </body>
        </html>
      `;

      const events = expandGblScheduleEvents(
        html,
        'https://pokemongo.com/en/news/go-battle-league-daydream-destinations'
      );

      expect(events).toHaveLength(2);
      expect(events[0].eventType).toBe('go-battle-league');
      expect(events[0].start).toBe('2026-12-01T21:00:00.000Z');
      expect(events[0].end).toBe('2026-12-08T21:00:00.000Z');
      expect(events[0].extraData?.gbl?.stardustBonus4x).toBe(true);
      expect(events[0].extraData?.gbl?.leagues).toEqual([
        'Great League: Mega Edition',
        'Master League: Mega Edition'
      ]);
      expect(events[0].localizedName?.cs).toContain('GO Battle League');
      expect(events[0].localizedName?.ja).toContain('GOバトルリーグ');
      expect(events[0].localizedName?.ru).toContain('Лига Боевых Тренеров');
      expect(events[0].localizedBonuses?.cs[0]).toContain('4× Stardust');

      expect(events[1].start).toBe('2026-12-08T21:00:00.000Z');
      expect(events[1].end).toBe('2026-12-15T21:00:00.000Z');
      expect(events[1].extraData?.gbl?.stardustBonus4x).toBe(false);
    });

    it('falls back to text/heading GBL parsing with PST (21:00Z) and PDT (20:00Z) conversion and year rollover', () => {
      const pdtHtml = `
        <article>
          <p>GO Battle League begins December 1, 2026, at 1:00 p.m. PDT (GMT −7).</p>
          <h3>December 29 – January 5</h3>
          <ul>
            <li>Great League</li>
            <li>Master League*</li>
          </ul>
          <h3>January 5 – January 12</h3>
          <ul>
            <li>Ultra League</li>
            <li>Jungle Cup</li>
          </ul>
        </article>
      `;

      const events = expandGblScheduleEvents(
        pdtHtml,
        'https://pokemongo.com/en/news/go-battle-league-test'
      );

      expect(events).toHaveLength(2);
      expect(events[0].start).toBe('2026-12-29T20:00:00.000Z');
      expect(events[0].end).toBe('2027-01-05T20:00:00.000Z');
      expect(events[0].extraData?.gbl?.stardustBonus4x).toBe(true);
      expect(events[1].start).toBe('2027-01-05T20:00:00.000Z');
      expect(events[1].end).toBe('2027-01-12T20:00:00.000Z');
      expect(events[1].extraData?.gbl?.stardustBonus4x).toBe(false);
    });
  });

  describe('expandSaveTheDateEvents & Deduplication', () => {
    const sampleSaveTheDateHtml = `
      <main>
        <p>We’re excited to share the dates for next Season’s Community Days!</p>
        <ul>
          <li><p>Saturday and Sunday, December 12–13, 2026</p></li>
          <li><p>Saturday, January 2, 2027 (Community Day Classic)</p></li>
          <li><p>Saturday, January 16, 2027</p></li>
        </ul>
        <p>Community Days aren’t the only events on the horizon—there are other fun in-game events on the way:</p>
        <ul>
          <li><p>Saturday, December 5, 2026 (Max Battle Day)</p></li>
          <li><p>Saturday, December 19, 2026 (Raid Day)</p></li>
          <li><p>Saturday, December 26, 2026 (Hatch Day)</p></li>
          <li><p>Saturday, January 9, 2027 (Super Mega Raid Day)</p></li>
        </ul>
      </main>
    `;

    it('expands all Save-the-Date Community Days, Max Battle Days, Raid Days, and Hatch Days with exact times', () => {
      const events = expandSaveTheDateEvents(
        sampleSaveTheDateHtml,
        'https://pokemongo.com/en/news/save-the-date-s25'
      );

      expect(events).toHaveLength(7);

      const decCd = events.find(e => e.start === '2026-12-12T14:00:00.000');
      expect(decCd?.eventType).toBe('community-day');
      expect(decCd?.end).toBe('2026-12-13T17:00:00.000');

      const janClassic = events.find(e => e.start === '2027-01-02T14:00:00.000');
      expect(janClassic?.eventType).toBe('community-day');
      expect(janClassic?.heading).toBe('Community Day Classic');

      const maxDay = events.find(e => e.start === '2026-12-05T14:00:00.000');
      expect(maxDay?.eventType).toBe('max-battles');
      expect(maxDay?.end).toBe('2026-12-05T17:00:00.000');

      const raidDay = events.find(e => e.start === '2026-12-19T14:00:00.000');
      expect(raidDay?.eventType).toBe('raid-day');

      const superMega = events.find(e => e.start === '2027-01-09T14:00:00.000');
      expect(superMega?.eventType).toBe('raid-day');
      expect(superMega?.name).toContain('Super Mega Raid Day');

      const hatchDay = events.find(e => e.start === '2026-12-26T14:00:00.000');
      expect(hatchDay?.eventType).toBe('event');
      expect(hatchDay?.heading).toBe('Hatch Day');
    });

    it('automatically deduplicates Save-the-Date entries superseded by dedicated full articles', () => {
      const dedicatedFullArticles: EventData[] = [
        {
          eventID: 'community-day-december-2026',
          name: 'December Community Day 2026',
          eventType: 'community-day',
          heading: 'Community Day',
          link: 'https://pokemongo.com/en/news/community-day-december-2026',
          image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
          start: '2026-12-12T14:00:00.000',
          end: '2026-12-13T17:00:00.000'
        },
        {
          eventID: 'gigantamax-inteleon-max-battle-day-2026',
          name: 'Gigantamax Inteleon Max Battle Day',
          eventType: 'max-battles',
          heading: 'Max Battles',
          link: 'https://pokemongo.com/en/news/gigantamax-inteleon-max-battle-day-2026',
          image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/818.png',
          start: '2026-12-05T14:00:00.000',
          end: '2026-12-05T17:00:00.000'
        }
      ];

      const expanded = expandSaveTheDateEvents(
        sampleSaveTheDateHtml,
        'https://pokemongo.com/en/news/save-the-date-s25',
        dedicatedFullArticles
      );

      expect(expanded).toHaveLength(5);
      expect(expanded.some(e => e.start?.startsWith('2026-12-12'))).toBe(false);
      expect(expanded.some(e => e.start?.startsWith('2026-12-05'))).toBe(false);

      // Direct helper also removes superseded placeholders
      const allPlaceholders = expandSaveTheDateEvents(
        sampleSaveTheDateHtml,
        'https://pokemongo.com/en/news/save-the-date-s25'
      );
      const deduped = deduplicateSaveTheDateAgainstFullEvents(allPlaceholders, dedicatedFullArticles);
      expect(deduped).toHaveLength(5);
    });
  });

  describe('MonthlyScheduleData Synthesis & Text Parser', () => {
    it('generates default recurring schedule synced with active raids and synthesizes all 4 recurring categories', () => {
      const refDate = new Date('2026-11-29T12:00:00.000Z');
      const schedule = getDefaultMonthlySchedule(
        [
          {
            name: 'Necrozma',
            tier: '5',
            image: '',
            canBeShiny: true
          },
          {
            name: 'Mega Lucario',
            tier: 'mega',
            image: '',
            canBeShiny: true
          },
          {
            name: 'Shadow Mewtwo',
            tier: 'shadow-5',
            image: '',
            canBeShiny: true
          }
        ],
        refDate
      );

      expect(schedule.spotlightHours).toHaveLength(5);
      expect(schedule.raidHours).toHaveLength(5);
      expect(schedule.maxMondays).toHaveLength(5);
      expect(schedule.raidRotations.length).toBeGreaterThanOrEqual(5);

      const events = synthesizeRecurringScheduleEvents(schedule);
      const types = new Set(events.map(e => e.eventType));
      expect(types.has('pokemon-spotlight-hour')).toBe(true);
      expect(types.has('raid-hour')).toBe(true);
      expect(types.has('max-mondays')).toBe(true);
      expect(types.has('raid-battles')).toBe(true);

      const spot = events.find(e => e.eventType === 'pokemon-spotlight-hour')!;
      expect(spot.start).toMatch(/T18:00:00\.000$/);
      expect(spot.end).toMatch(/T19:00:00\.000$/);
      expect(spot.extraData?.spotlight?.name).toBeTruthy();
      expect(spot.extraData?.spotlight?.image).toContain('PokeAPI');

      const raidHour = events.find(e => e.eventType === 'raid-hour')!;
      expect(raidHour.extraData?.raidbattles?.bosses?.[0]?.name).toBe('Necrozma');

      expect(JSON.stringify(events)).not.toContain('leekduck');
    });

    it('parses pasted monthly schedule text deterministically into structured MonthlyScheduleData', async () => {
      const sampleText = `
        December 2026 Schedule

        Spotlight Hours
        - Dec 1: Swinub (2x Catch Stardust)
        - Dec 8: Spheal (2x Catch XP)

        Raid Hours
        - Dec 2: Necrozma
        - Dec 9: Dialga, Palkia

        Max Mondays
        - Dec 7: Dynamax Alolan Sandshrew
        - Dec 14: Dynamax Slowpoke

        5-Star Raids
        - Dec 1 - Dec 8: Necrozma
        - Dec 8 - Dec 15: Dialga, Palkia

        Mega Raids
        - Dec 1 - Dec 8: Mega Lucario

        Shadow Raids
        - Dec 5 - Dec 6: Shadow Mewtwo
      `;

      const det = parseMonthlyScheduleTextDeterministic(sampleText, 2026);
      expect(det.monthLabel).toBe('December 2026');
      expect(det.spotlightHours).toHaveLength(2);
      expect(det.spotlightHours[0]).toMatchObject({
        date: '2026-12-01',
        pokemon: 'Swinub',
        bonusEn: '2x Catch Stardust'
      });
      expect(det.raidHours).toHaveLength(2);
      expect(det.raidHours[1].bosses).toEqual(['Dialga', 'Palkia']);
      expect(det.maxMondays).toHaveLength(2);
      expect(det.maxMondays[0].pokemon).toBe('Dynamax Alolan Sandshrew');
      expect(det.raidRotations).toHaveLength(4);
      expect(det.raidRotations.find(r => r.tier === 'mega')?.bosses).toEqual(['Mega Lucario']);
      expect(det.raidRotations.find(r => r.tier === 'shadow-5')?.bosses).toEqual(['Shadow Mewtwo']);

      const asyncParsed = await parseMonthlyScheduleText(sampleText, { useGemini: false });
      expect(asyncParsed.spotlightHours).toHaveLength(2);
    });
  });

  describe('mergeAndDeduplicateOfficialEvents', () => {
    it('merges news, season, and recurring streams cleanly while prioritizing dedicated articles over placeholders', () => {
      const merged = mergeAndDeduplicateOfficialEvents({
        newsEvents: [
          {
            eventID: 'community-day-december-2026',
            name: 'December Community Day 2026',
            eventType: 'community-day',
            heading: 'Community Day',
            link: 'https://pokemongo.com/en/news/community-day-december-2026',
            image: '',
            start: '2026-12-12T14:00:00.000',
            end: '2026-12-13T17:00:00.000'
          },
          {
            eventID: 'save-the-date-2026-12-12-community-day',
            name: 'December Community Day',
            eventType: 'community-day',
            heading: 'Community Day',
            link: 'https://pokemongo.com/en/news/save-the-date-s25',
            image: '',
            start: '2026-12-12T14:00:00.000',
            end: '2026-12-13T17:00:00.000',
            extraData: { isSaveTheDate: true }
          },
          {
            eventID: 'save-the-date-2027-01-16-community-day',
            name: 'January Community Day',
            eventType: 'community-day',
            heading: 'Community Day',
            link: 'https://pokemongo.com/en/news/save-the-date-s25',
            image: '',
            start: '2027-01-16T14:00:00.000',
            end: '2027-01-16T17:00:00.000',
            extraData: { isSaveTheDate: true }
          }
        ],
        seasonEvents: [
          {
            eventID: 'season-cd-2027-01-16',
            name: 'January Community Day (2027)',
            eventType: 'community-day',
            heading: 'Community Day',
            link: 'https://pokemongo.com/en/seasons',
            image: '',
            start: '2027-01-16T14:00:00.000',
            end: '2027-01-16T17:00:00.000',
            extraData: { isSeasonOverview: true }
          }
        ],
        recurringEvents: []
      });

      expect(merged.map(e => e.eventID)).toEqual([
        'community-day-december-2026',
        'save-the-date-2027-01-16-community-day'
      ]);
    });

    it('expands Choose Your Path multi-week articles with year rollover and deduplicates monthly teasers & expired events', () => {
      const cypHtml = `
        <main>
          <h1>Explore freely with Choose Your Path Timed Research during Daydream Destinations!</h1>
          <p>Tuesday, December 15, at 10:00 a.m. to Monday, December 21, at 8:00 p.m. local time</p>
          <p>Tuesday, January 12, at 10:00 a.m. to Monday, January 18, at 8:00 p.m. local time</p>
          <p>Tuesday, January 26, at 10:00 a.m. to Monday, February 1, at 8:00 p.m. local time</p>
          <p>Tuesday, February 16 at 10:00 a.m. to Sunday, February 21, at 8:00 p.m. local time</p>
        </main>
      `;

      const cypEvents = expandChooseYourPathEvents(
        cypHtml,
        'https://pokemongo.com/en/news/choose-your-path-daydream-destinations-2026'
      );
      expect(cypEvents).toHaveLength(4);
      expect(cypEvents[0].start).toBe('2026-12-15T10:00:00.000');
      expect(cypEvents[0].end).toBe('2026-12-21T20:00:00.000');
      expect(cypEvents[1].start).toBe('2027-01-12T10:00:00.000');
      expect(cypEvents[2].end).toBe('2027-02-01T20:00:00.000');
      expect(cypEvents[3].start).toBe('2027-02-16T10:00:00.000');

      const teasers = synthesizeMonthlyTeaserEvents(
        [
          { name: 'Tropical Paradise', startDate: '2026-12-01', endDate: '2026-12-07' },
          { name: 'Winter Holiday', startDate: '2026-12-22', endDate: '2026-12-28' }
        ],
        'https://pokemongo.com/en/news/monthly-content-update-dec2026'
      );
      expect(teasers).toHaveLength(2);

      const merged = mergeAndDeduplicateOfficialEvents({
        newsEvents: [
          {
            eventID: 'tropical-paradise-2026',
            name: 'Tropical Paradise',
            eventType: 'event',
            heading: 'Event',
            link: 'https://pokemongo.com/en/news/tropical-paradise-2026',
            image: '',
            start: '2026-12-01T10:00:00.000',
            end: '2026-12-07T20:00:00.000'
          },
          {
            eventID: 'old-event-nov-6',
            name: 'Old November Event',
            eventType: 'event',
            heading: 'Event',
            link: 'https://pokemongo.com/en/news/old-event',
            image: '',
            start: '2026-11-06T10:00:00.000',
            end: '2026-11-08T20:00:00.000'
          }
        ],
        monthlyTeaserEvents: teasers,
        filterExpired: true,
        nowMs: Date.parse('2026-11-29T09:00:00.000Z')
      });

      // Tropical Paradise teaser deduplicated against full article; old Nov 6 event filtered out; Winter Holiday teaser kept!
      expect(merged.map(e => e.eventID)).toEqual([
        'tropical-paradise-2026',
        'monthly-event-2026-12-22-winter-holiday'
      ]);

      const activeOnly = filterActiveAndUpcomingEvents(merged, {
        nowMs: Date.parse('2026-12-10T00:00:00.000Z')
      });
      expect(activeOnly.map(e => e.eventID)).toEqual(['monthly-event-2026-12-22-winter-holiday']);
    });
  });
});
