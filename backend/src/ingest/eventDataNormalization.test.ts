import { describe, it, expect } from 'vitest';
import {
  extractScheduledMaxBattles,
  formatFeaturedAttackHighlightCs,
  isNonEvolvingOrDirectAttackSpecies,
  normalizeSpecialEventDetailsQuality,
  sanitizeCzechTextFromCyrillic,
  syncEventQualityAndMaxBattles
} from './eventDataNormalization';
import type { EventData, SpecialEventDetails } from '../types';

describe('Event Data Quality Normalization & Max Battles Extractor', () => {
  it('cleans leaked Cyrillic characters from Czech bonus strings', () => {
    const leaked =
      '5× Mega energie při исследовании s Slowpoke, Slowbro nebo Slowking jako vaším бадди (после хотя бы одной мега-эволюции Slowbro, от 20. уровня GO Passu)';
    const cleaned = sanitizeCzechTextFromCyrillic(
      leaked,
      '5× Mega Energy when exploring with Slowpoke, Slowbro, or Slowking as your buddy'
    );
    expect(cleaned).not.toMatch(/[\u0400-\u04FF]/);
    expect(cleaned).toContain('průzkumu');
    expect(cleaned).toContain('parťákem');
    expect(cleaned).toContain('Mega evoluci');
    expect(cleaned).toContain('od 20. úrovně');
  });

  it('prevents false "při evoluci" claims for non-evolving and Mega/Armored species while keeping real evolutions', () => {
    expect(isNonEvolvingOrDirectAttackSpecies('Pyukumuku', 'Soak')).toBe(true);
    expect(isNonEvolvingOrDirectAttackSpecies('Armored Mewtwo', 'Psystrike')).toBe(true);
    expect(isNonEvolvingOrDirectAttackSpecies('Mega Slowbro', 'Chilling Water+')).toBe(true);
    expect(isNonEvolvingOrDirectAttackSpecies('Mega Glalie', 'Ice Beam+')).toBe(true);
    expect(isNonEvolvingOrDirectAttackSpecies('Mega Clefable', 'Moonblast+')).toBe(true);

    expect(isNonEvolvingOrDirectAttackSpecies('Garchomp', 'Earth Power')).toBe(false);
    expect(isNonEvolvingOrDirectAttackSpecies('Hydreigon', 'Brutal Swing')).toBe(false);

    expect(formatFeaturedAttackHighlightCs('Pyukumuku', 'Soak')).not.toContain('při evoluci');
    expect(formatFeaturedAttackHighlightCs('Armored Mewtwo', 'Psystrike')).not.toContain('při evoluci');
    expect(formatFeaturedAttackHighlightCs('Mega Slowbro', 'Chilling Water+')).not.toContain('při evoluci');
    expect(formatFeaturedAttackHighlightCs('Garchomp', 'Earth Power')).toContain('při evoluci');
  });

  it('upgrades Gigantamax detail raid tier from "5" to "gigantamax" and populates event.extraData.maxbattles', () => {
    const rawEvent: EventData = {
      eventID: 'gigantamax-inteleon-max-battle-day-2026',
      name: 'Gigantamax Inteleon Max Battle Day',
      eventType: 'max-battles',
      heading: 'Max Battles',
      link: 'https://pokemongo.com/en/news/gigantamax-inteleon-max-battle-day-2026',
      image: '',
      start: '2026-12-05T14:00:00.000',
      end: '2026-12-05T17:00:00.000'
    };

    const rawDetails: SpecialEventDetails = {
      eventID: rawEvent.eventID,
      raids: [
        {
          tier: '5',
          list: [
            {
              name: 'Gigantamax Inteleon',
              image: '',
              canBeShiny: true
            }
          ]
        }
      ],
      highlights: {
        pveTopPicks: [],
        pvpTopPicks: [],
        mustDoBonuses: [
          '⚔️ Speciální útok: Pyukumuku získá útok Soak při evoluci',
          '⚡ 5× Mega energie při исследовании s бадди'
        ],
        grindScore: 'S'
      }
    };

    const cleanDetails = normalizeSpecialEventDetailsQuality(rawDetails, rawEvent);
    expect(cleanDetails.raids?.[0].tier).toBe('gigantamax');
    expect(cleanDetails.raids?.[0].list[0].image).toContain('10211.png');
    expect(cleanDetails.highlights?.mustDoBonuses[0]).not.toContain('při evoluci');
    expect(cleanDetails.highlights?.mustDoBonuses[1]).not.toMatch(/[\u0400-\u04FF]/);

    const syncedEvent = syncEventQualityAndMaxBattles(rawEvent, cleanDetails);
    expect(syncedEvent.extraData?.maxbattles?.bosses).toHaveLength(1);
    expect(syncedEvent.extraData?.maxbattles?.bosses[0].name).toBe('Gigantamax Inteleon');
    expect(syncedEvent.extraData?.maxbattles?.bosses[0].canBeShiny).toBe(true);
  });

  it('extracts scheduled Dynamax & Gigantamax bosses sorted by tier desc then start asc, skipping Save-the-Date stubs', () => {
    const events: EventData[] = [
      {
        eventID: 'max-monday-2026-12-28-dynamax-magikarp',
        name: 'Dynamax Magikarp during Max Monday',
        eventType: 'max-mondays',
        heading: 'Max Mondays',
        link: 'https://pokemongo.com/en/news/monthly',
        image: '',
        start: '2026-12-28T06:00:00.000',
        end: '2026-12-28T21:00:00.000',
        extraData: {
          maxbattles: {
            bosses: [{ name: 'Dynamax Magikarp', image: '', canBeShiny: true }]
          }
        }
      },
      {
        eventID: 'max-monday-2026-12-14-dynamax-eevee',
        name: 'Dynamax Eevee during Max Monday',
        eventType: 'max-mondays',
        heading: 'Max Mondays',
        link: 'https://pokemongo.com/en/news/monthly',
        image: '',
        start: '2026-12-14T06:00:00.000',
        end: '2026-12-14T21:00:00.000',
        extraData: {
          maxbattles: {
            bosses: [{ name: 'Dynamax Eevee', image: '', canBeShiny: true }]
          }
        }
      },
      {
        eventID: 'max-monday-2026-12-07-dynamax-deino',
        name: 'Dynamax Deino during Max Monday',
        eventType: 'max-mondays',
        heading: 'Max Mondays',
        link: 'https://pokemongo.com/en/news/monthly',
        image: '',
        start: '2026-12-07T06:00:00.000',
        end: '2026-12-07T21:00:00.000',
        extraData: {
          maxbattles: {
            bosses: [{ name: 'Dynamax Deino', image: '', canBeShiny: true }]
          }
        }
      },
      {
        eventID: 'dynamax-articuno-max-battle-weekend',
        name: 'Dynamax Articuno Max Battle Weekend',
        eventType: 'max-battles',
        heading: 'Max Battles',
        link: 'https://pokemongo.com/en/news/dynamax-articuno',
        image: '',
        start: '2026-12-19T06:00:00.000',
        end: '2026-12-20T21:00:00.000',
        extraData: {
          maxbattles: {
            bosses: [{ name: 'Dynamax Articuno', image: '', canBeShiny: true }]
          }
        }
      },
      {
        eventID: 'max-monday-2026-12-21-dynamax-beldum',
        name: 'Dynamax Beldum during Max Monday',
        eventType: 'max-mondays',
        heading: 'Max Mondays',
        link: 'https://pokemongo.com/en/news/monthly',
        image: '',
        start: '2026-12-21T06:00:00.000',
        end: '2026-12-21T21:00:00.000',
        extraData: {
          maxbattles: {
            bosses: [{ name: 'Dynamax Beldum', image: '', canBeShiny: true }]
          }
        }
      },
      {
        eventID: 'gigantamax-inteleon-max-battle-day-2026',
        name: 'Gigantamax Inteleon Max Battle Day',
        eventType: 'max-battles',
        heading: 'Max Battles',
        link: 'https://pokemongo.com/en/news/gigantamax-inteleon-max-battle-day-2026',
        image: '',
        start: '2026-12-05T14:00:00.000',
        end: '2026-12-05T17:00:00.000'
      },
      {
        eventID: 'save-the-date-2027-01-23-max-battle-day',
        name: 'January Max Battle Day',
        eventType: 'max-battles',
        heading: 'Max Battles',
        link: 'https://pokemongo.com/en/news/save-the-date',
        image: '',
        start: '2027-01-23T14:00:00.000',
        end: '2027-01-23T17:00:00.000',
        extraData: { isSaveTheDate: true }
      }
    ];

    const detailsMap: Record<string, SpecialEventDetails> = {
      'gigantamax-inteleon-max-battle-day-2026': {
        eventID: 'gigantamax-inteleon-max-battle-day-2026',
        raids: [
          {
            tier: '5',
            list: [{ name: 'Gigantamax Inteleon', image: '', canBeShiny: true }]
          }
        ]
      }
    };

    const result = extractScheduledMaxBattles(events, detailsMap);

    // Save-the-Date stub with no boss must be skipped -> 6 bosses total
    expect(result).toHaveLength(6);

    // Order: tier descending (6 -> 5 -> 3 -> 2 -> 1), then start ascending within tier
    expect(result.map(b => `${b.name} (${b.maxType}/${b.tier}/${b.mpCost}MP/${b.xpReward}XP)`)).toEqual([
      'Gigantamax Inteleon (gigantamax/6/800MP/25000XP)',
      'Dynamax Articuno (dynamax/5/800MP/15000XP)',
      'Dynamax Deino (dynamax/3/400MP/7500XP)',
      'Dynamax Beldum (dynamax/3/400MP/7500XP)',
      'Dynamax Eevee (dynamax/2/400MP/6000XP)',
      'Dynamax Magikarp (dynamax/1/250MP/5000XP)'
    ]);

    const gmax = result[0];
    expect(gmax.stardustReward).toBe(25000);
    expect(result[1].stardustReward).toBe(15000);
    expect(result[5].stardustReward).toBeUndefined();
    expect(gmax.eventID).toBe('gigantamax-inteleon-max-battle-day-2026');
    expect(gmax.eventType).toBe('max-battles');
    expect(gmax.types).toEqual(['Water']);
    expect(gmax.cpRange).toEqual({ min: 1614, max: 1693 });
    expect(gmax.image).toContain('10211.png');
    expect(gmax.localizedName?.ru).toContain('Гигантамакс');
  });
});
