import { describe, it, expect } from 'vitest';
import {
  extractScheduledRaidWindows,
  hasRaidRotationCrossedBoundary,
  isLocalInPersonOnlyEvent,
  parseRaidEventHeadline,
  reconcileRaidRotation
} from './raidReconciliationService';
import type { EventData, ScrapedRaidBoss, SpecialEventDetails } from '../types';

describe('raidReconciliationService', () => {
  const sampleEvents: EventData[] = [
    {
      eventID: 'raid-rotation-mega-2026-12-02-mega-slowbro',
      name: 'Mega Slowbro in Mega Raids',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-02T06:00:00.000Z',
      end: '2026-12-08T22:00:00.000Z'
    },
    {
      eventID: 'raid-rotation-shadow-5-2026-12-02-shadow-dialga',
      name: 'Shadow Dialga in Shadow Raids',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-02T06:00:00.000Z',
      end: '2027-01-05T22:00:00.000Z'
    },
    {
      eventID: 'pokemon-champions-celebration-event-2026',
      name: 'Pokémon Champions Celebration Event',
      eventType: 'event',
      heading: 'Celebration Event',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-08T10:00:00.000Z',
      end: '2026-12-15T20:00:00.000Z'
    },
    {
      eventID: 'raid-rotation-5-2026-12-09-',
      name: '??? in 5-Star Raid Battles',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-09T06:00:00.000Z',
      end: '2026-12-15T22:00:00.000Z'
    },
    {
      eventID: 'raid-rotation-mega-2026-12-09-mega-gengar',
      name: 'Mega Gengar in Mega Raids',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-09T06:00:00.000Z',
      end: '2026-12-15T22:00:00.000Z'
    },
    {
      eventID: 'pikachus-indonesia-journey-2026',
      name: "Pikachu's Indonesia Journey: 2026",
      eventType: 'event',
      heading: 'Special Event',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-10T01:00:00.000Z',
      end: '2026-12-13T20:00:00.000Z'
    },
    {
      eventID: 'raid-rotation-5-2026-12-16-ho-oh',
      name: 'Ho-Oh in 5-Star Raid Battles',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-16T06:00:00.000Z',
      end: '2026-12-22T22:00:00.000Z'
    },
    {
      eventID: 'raid-rotation-mega-2026-12-16-mega-skarmory',
      name: 'Mega Skarmory in Mega Raids',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-16T06:00:00.000Z',
      end: '2026-12-22T22:00:00.000Z'
    },
    {
      eventID: 'clone-special-raid-day-2026',
      name: 'Clone Special Raid Day',
      eventType: 'raid-day',
      heading: 'Raid Day',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2026-12-19T06:00:00.000Z',
      end: '2026-12-19T21:00:00.000Z'
    }
  ];

  const sampleDetails: Record<string, SpecialEventDetails> = {
    'pokemon-champions-celebration-event-2026': {
      eventID: 'pokemon-champions-celebration-event-2026',
      raids: [
        {
          tier: '5',
          list: [
            { name: 'Latias', image: '', canBeShiny: true },
            { name: 'Latios', image: '', canBeShiny: true },
            { name: 'Heatran', image: '', canBeShiny: true },
            { name: 'Cobalion', image: '', canBeShiny: true },
            { name: 'Terrakion', image: '', canBeShiny: true },
            { name: 'Virizion', image: '', canBeShiny: true },
            { name: 'Regieleki', image: '', canBeShiny: true },
            { name: 'Regidrago', image: '', canBeShiny: true }
          ]
        },
        {
          tier: '3',
          list: [
            { name: 'Raichu', image: '', canBeShiny: true },
            { name: 'Garchomp', image: '', canBeShiny: true },
            { name: 'Rillaboom', image: '', canBeShiny: true }
          ]
        },
        {
          tier: '1',
          list: [
            { name: 'Bagon', image: '', canBeShiny: true },
            { name: 'Litten', image: '', canBeShiny: true },
            { name: 'Frigibax', image: '', canBeShiny: true }
          ]
        }
      ]
    },
    'pikachus-indonesia-journey-2026': {
      eventID: 'pikachus-indonesia-journey-2026',
      raids: [
        {
          tier: '3',
          list: [{ name: 'Pikachu wearing a batik shirt', image: '', canBeShiny: true }]
        }
      ]
    },
    'clone-special-raid-day-2026': {
      eventID: 'clone-special-raid-day-2026',
      raids: [
        { tier: '5', list: [{ name: 'Armored Mewtwo', image: '', canBeShiny: false }] },
        { tier: '3', list: [{ name: 'Clone Charizard', image: '', canBeShiny: false }] }
      ]
    }
  };

  it('identifies localized in-person events so they do not pollute global raids', () => {
    expect(
      isLocalInPersonOnlyEvent({
        eventID: 'pikachus-indonesia-journey-2026',
        name: "Pikachu's Indonesia Journey: 2026",
        heading: 'Special Event'
      })
    ).toBe(true);
    expect(
      isLocalInPersonOnlyEvent({
        eventID: 'pokemon-go-fest-2026-global',
        name: 'Pokémon GO Fest 2026: Global',
        heading: 'GO Fest'
      })
    ).toBe(false);
  });

  it('removes expired Mega Slowbro, blocks premature Ho-Oh, and auto-adds all 8 active 5★ & shadow bosses', () => {
    const nowMs = Date.parse('2026-12-10T09:00:00.000Z');
    const previousStaleProdBosses: ScrapedRaidBoss[] = [
      { name: 'Mega Slowbro', tier: 'mega', image: '', canBeShiny: true },
      { name: 'Mega Gengar', tier: 'mega', image: '', canBeShiny: true },
      { name: 'Ho-Oh', tier: '5', image: '', canBeShiny: true },
      { name: 'Regidrago', tier: '5', image: '', canBeShiny: true },
      { name: 'Pyukumuku', tier: '3', image: '', canBeShiny: true },
      { name: 'Alolan Diglett', tier: '1', image: '', canBeShiny: true }
    ];

    const { bosses, report } = reconcileRaidRotation({
      nowMs,
      previousBosses: previousStaleProdBosses,
      events: sampleEvents,
      eventDetails: sampleDetails,
      liveUpstream: {
        source: 'pokebattler',
        provider: 'pokebattler',
        raids: [
          { name: 'Cobalion', tier: '5', canBeShiny: true },
          { name: 'Heatran', tier: '5', canBeShiny: true },
          { name: 'Latias', tier: '5', canBeShiny: true },
          { name: 'Latios', tier: '5', canBeShiny: true },
          { name: 'Regidrago', tier: '5', canBeShiny: true },
          { name: 'Regieleki', tier: '5', canBeShiny: true },
          { name: 'Terrakion', tier: '5', canBeShiny: true },
          { name: 'Virizion', tier: '5', canBeShiny: true },
          { name: 'Shadow Dialga', tier: 'shadow-5', canBeShiny: true },
          { name: 'Mega Gengar', tier: 'mega', canBeShiny: true },
          { name: 'Garchomp', tier: '3', canBeShiny: true },
          { name: 'Raichu', tier: '3', canBeShiny: true },
          { name: 'Rillaboom', tier: '3', canBeShiny: true },
          { name: 'Shadow Lapras', tier: 'shadow-3', canBeShiny: true },
          { name: 'Bagon', tier: '1', canBeShiny: true },
          { name: 'Frigibax', tier: '1', canBeShiny: true },
          { name: 'Litten', tier: '1', canBeShiny: true },
          { name: 'Shadow Dratini', tier: 'shadow-1', canBeShiny: true }
        ],
        upcomingRaids: [
          { name: 'Ho-Oh', tier: '5', canBeShiny: true, startTime: '2026-12-16T14:00:00.000Z' },
          { name: 'Mega Skarmory', tier: 'mega', canBeShiny: true, startTime: '2026-12-16T14:00:00.000Z' }
        ]
      }
    });

    const names = bosses.map(b => b.name);

    // Expired / stale bosses MUST be gone
    expect(names).not.toContain('Mega Slowbro');
    expect(names).not.toContain('Pyukumuku');
    expect(names).not.toContain('Alolan Diglett');

    // Future bosses (Dec 16 / Dec 19) MUST NOT appear early
    expect(names).not.toContain('Ho-Oh');
    expect(names).not.toContain('Mega Skarmory');
    expect(names).not.toContain('Armored Mewtwo');

    // Localized Indonesia Journey boss MUST NOT pollute global raids
    expect(names).not.toContain('Pikachu wearing a batik shirt');

    // All 8 active 5★ bosses + Mega Gengar + Shadow Dialga + 3★ + 1★ + Shadow 3★/1★ MUST be present
    for (const expected of [
      'Cobalion',
      'Heatran',
      'Latias',
      'Latios',
      'Regidrago',
      'Regieleki',
      'Terrakion',
      'Virizion',
      'Shadow Dialga',
      'Mega Gengar',
      'Garchomp',
      'Raichu',
      'Rillaboom',
      'Shadow Lapras',
      'Bagon',
      'Frigibax',
      'Litten',
      'Shadow Dratini'
    ]) {
      expect(names).toContain(expected);
    }

    // Active scheduled bosses carry exact endTime for frontend/backend timers
    const megaGengar = bosses.find(b => b.name === 'Mega Gengar');
    expect(megaGengar?.endTime).toBe('2026-12-15T22:00:00.000Z');
    const cobalion = bosses.find(b => b.name === 'Cobalion');
    expect(cobalion?.endTime).toBe('2026-12-15T20:00:00.000Z');

    // Diff report accurately tracks removed Mega Slowbro (expired) and added missing bosses
    expect(report.removed.find(r => r.name === 'Mega Slowbro')?.reason).toBe('expired');
    expect(report.added.some(a => a.name === 'Cobalion')).toBe(true);
    expect(report.added.some(a => a.name === 'Shadow Lapras' && a.reason === 'upstream-missing')).toBe(true);

    // Next transition timer points precisely to Dec 15 20:00 UTC (earliest active endTime)
    expect(report.nextTransitionAt).toBe('2026-12-15T20:00:00.000Z');
    expect(report.upcoming.some(u => u.name === 'Ho-Oh')).toBe(true);
    expect(report.upcoming.some(u => u.name === 'Armored Mewtwo')).toBe(true);
  });

  it('rejects stale Mega Slowbro even if pokemon-go-api fallback still returns it', () => {
    const nowMs = Date.parse('2026-12-10T09:00:00.000Z');

    const { bosses } = reconcileRaidRotation({
      nowMs,
      events: sampleEvents,
      eventDetails: sampleDetails,
      liveUpstream: {
        source: 'pokemon-go-api',
        provider: 'pokemon-go-api',
        raids: [
          { name: 'Mega Slowbro', tier: 'mega', canBeShiny: true },
          { name: 'Regidrago', tier: '5', canBeShiny: true },
          { name: 'Shadow Lapras', tier: 'shadow-3', canBeShiny: true }
        ]
      }
    });

    const names = bosses.map(b => b.name);
    expect(names).not.toContain('Mega Slowbro');
    expect(names).toContain('Mega Gengar');
    expect(names).toContain('Shadow Lapras');
  });

  it('automatically transitions bosses right at scheduled event start and end boundaries', () => {
    // 1. Just before Dec 16 06:00 -> Ho-Oh & Mega Skarmory NOT active yet, Mega Gengar already ended at Dec 15 22:00
    const beforeRotation = reconcileRaidRotation({
      nowMs: Date.parse('2026-12-16T05:59:00.000Z'),
      events: sampleEvents,
      eventDetails: sampleDetails,
      liveUpstream: { source: 'none', raids: [] }
    });
    expect(beforeRotation.bosses.map(b => b.name)).not.toContain('Mega Gengar');
    expect(beforeRotation.bosses.map(b => b.name)).not.toContain('Ho-Oh');
    expect(beforeRotation.report.nextTransitionAt).toBe('2026-12-16T06:00:00.000Z');

    // 2. Right at Dec 16 06:00 -> Ho-Oh & Mega Skarmory activate automatically
    const atRotation = reconcileRaidRotation({
      nowMs: Date.parse('2026-12-16T06:00:00.000Z'),
      events: sampleEvents,
      eventDetails: sampleDetails,
      liveUpstream: { source: 'none', raids: [] }
    });
    expect(atRotation.bosses.map(b => b.name)).toContain('Ho-Oh');
    expect(atRotation.bosses.map(b => b.name)).toContain('Mega Skarmory');
    expect(atRotation.bosses.map(b => b.name)).not.toContain('Mega Gengar');

    // 3. During Clone Special Raid Day (Dec 19 10:00) -> Armored Mewtwo & Clone Charizard activate
    const duringRaidDay = reconcileRaidRotation({
      nowMs: Date.parse('2026-12-19T10:00:00.000Z'),
      events: sampleEvents,
      eventDetails: sampleDetails,
      liveUpstream: { source: 'none', raids: [] }
    });
    expect(duringRaidDay.bosses.map(b => b.name)).toContain('Armored Mewtwo');
    expect(duringRaidDay.bosses.map(b => b.name)).toContain('Clone Charizard');
    expect(duringRaidDay.report.nextTransitionAt).toBe('2026-12-19T21:00:00.000Z');

    // 4. Right after Clone Special Raid Day ends (Dec 19 21:00) -> Armored Mewtwo & Clone Charizard removed
    const afterRaidDay = reconcileRaidRotation({
      nowMs: Date.parse('2026-12-19T21:00:00.000Z'),
      events: sampleEvents,
      eventDetails: sampleDetails,
      liveUpstream: { source: 'none', raids: [] }
    });
    expect(afterRaidDay.bosses.map(b => b.name)).not.toContain('Armored Mewtwo');
    expect(afterRaidDay.bosses.map(b => b.name)).not.toContain('Clone Charizard');
    expect(afterRaidDay.bosses.map(b => b.name)).toContain('Ho-Oh');
  });

  it('auto-adds a surprise boss from live JSON that is missing from our events and attaches unannounced tier endTime', () => {
    const nowMs = Date.parse('2026-12-10T09:00:00.000Z');
    const { bosses, report } = reconcileRaidRotation({
      nowMs,
      events: [
        {
          eventID: 'raid-rotation-5-2026-12-09-',
          name: '??? in 5-Star Raid Battles',
          eventType: 'raid-battles',
          heading: 'Raid Battles',
          link: 'https://pokemongo.com/en/news',
          image: '',
          start: '2026-12-09T06:00:00.000Z',
          end: '2026-12-15T22:00:00.000Z'
        }
      ],
      liveUpstream: {
        source: 'pokebattler',
        provider: 'pokebattler',
        raids: [{ name: 'Darkrai', tier: '5', canBeShiny: true }]
      }
    });

    const darkrai = bosses.find(b => b.name === 'Darkrai');
    expect(darkrai).toBeDefined();
    expect(darkrai?.endTime).toBe('2026-12-15T22:00:00.000Z');
    expect(darkrai?.rotationSource).toBe('live-json');
    expect(report.added).toContainEqual(
      expect.objectContaining({ name: 'Darkrai', tier: '5', reason: 'upstream-missing' })
    );
  });

  it('detects cache boundary crossing when an active boss endTime or nextTransitionAt has passed', () => {
    const cached: ScrapedRaidBoss[] = [
      {
        name: 'Mega Gengar',
        tier: 'mega',
        image: '',
        canBeShiny: true,
        endTime: '2026-12-15T22:00:00.000Z'
      }
    ];

    expect(
      hasRaidRotationCrossedBoundary({
        cachedBosses: cached,
        lastReport: null,
        nowMs: Date.parse('2026-12-15T21:59:59.000Z')
      })
    ).toBe(false);

    expect(
      hasRaidRotationCrossedBoundary({
        cachedBosses: cached,
        lastReport: null,
        nowMs: Date.parse('2026-12-15T22:00:00.000Z')
      })
    ).toBe(true);

    expect(
      hasRaidRotationCrossedBoundary({
        cachedBosses: [],
        lastReport: {
          checkedAt: '2026-12-15T20:00:00.000Z',
          upstreamSource: 'pokebattler',
          upstreamCount: 10,
          previousCount: 10,
          activeCount: 10,
          matchedCount: 10,
          added: [],
          removed: [],
          upcoming: [],
          nextTransitionAt: '2026-12-16T06:00:00.000Z',
          nextTransitionReason: 'Start: Ho-Oh (5)'
        },
        nowMs: Date.parse('2026-12-16T06:00:01.000Z')
      })
    ).toBe(true);
  });

  it('extracts monthlySchedule raidRotations cleanly', () => {
    const { windows } = extractScheduledRaidWindows({
      monthlySchedule: {
        spotlightHours: [],
        raidHours: [],
        maxMondays: [],
        raidRotations: [
          {
            start: '2026-12-16',
            end: '2026-12-22',
            tier: '5',
            bosses: ['Ho-Oh'],
            canBeShiny: true
          }
        ]
      }
    });
    expect(windows).toHaveLength(1);
    expect(windows[0].name).toBe('Ho-Oh');
    expect(windows[0].startTime).toBe('2026-12-16T06:00:00.000');
    expect(windows[0].endTime).toBe('2026-12-22T22:00:00.000');
  });

  describe('parseRaidEventHeadline (linear non-backtracking suffix matching)', () => {
    it('parses all 10 raid headline patterns and multi-boss separators accurately', () => {
      expect(parseRaidEventHeadline('Mega Rayquaza in Super Mega Raids')).toEqual({
        bossNames: ['Mega Rayquaza'],
        tier: 'super-mega',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Primal Groudon & Primal Kyogre in Primal Raids')).toEqual({
        bossNames: ['Primal Groudon', 'Primal Kyogre'],
        tier: 'primal',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Mega Latias, Mega Latios in 6-Star Raid Battles')).toEqual({
        bossNames: ['Mega Latias', 'Mega Latios'],
        tier: '6',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Ho-Oh and Lugia in 5-Star Raid Battles!')).toEqual({
        bossNames: ['Ho-Oh', 'Lugia'],
        tier: '5',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Enamorus in Elite Raid Battles')).toEqual({
        bossNames: ['Enamorus'],
        tier: '5',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Shadow Dialga in Shadow Raids')).toEqual({
        bossNames: ['Shadow Dialga'],
        tier: 'shadow-5',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Zweilous in 4-Star Raid Battles')).toEqual({
        bossNames: ['Zweilous'],
        tier: '4',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Mega Gengar in Mega Raids')).toEqual({
        bossNames: ['Mega Gengar'],
        tier: 'mega',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Raichu in 3-Star Raid Battles')).toEqual({
        bossNames: ['Raichu'],
        tier: '3',
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Frigibax in 1-Star Raid Battles')).toEqual({
        bossNames: ['Frigibax'],
        tier: '1',
        isUnannounced: false,
      });
    });

    it('handles unannounced placeholders, missing boss prefix, and adversarial long whitespace in linear time', () => {
      expect(parseRaidEventHeadline('??? in 5-Star Raid Battles')).toEqual({
        bossNames: [],
        tier: '5',
        isUnannounced: true,
      });
      expect(parseRaidEventHeadline('in 5-Star Raid Battles')).toEqual({
        bossNames: [],
        tier: null,
        isUnannounced: false,
      });
      expect(parseRaidEventHeadline('Community Day Classic: Beldum')).toEqual({
        bossNames: [],
        tier: null,
        isUnannounced: false,
      });

      const adversarial = 'A' + ' in '.repeat(12000) + 'Raid';
      const start = Date.now();
      const res = parseRaidEventHeadline(adversarial);
      const elapsedMs = Date.now() - start;

      expect(res).toEqual({ bossNames: [], tier: null, isUnannounced: false });
      expect(elapsedMs).toBeLessThan(250);
    });
  });
});
