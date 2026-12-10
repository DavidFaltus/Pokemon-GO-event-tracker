import { describe, it, expect } from 'vitest';
import {
  generateEventsMarkdown,
  generateSingleEventMarkdown,
  generateRaidsMarkdown,
  generateResearchMarkdown,
  generateEggsMarkdown,
  generateRocketMarkdown,
  generateSummaryMarkdown
} from './markdownGenerator';
import { EventData, ScrapedRaidBoss, EnrichedResearchTask, EnrichedEggGroup, SpecialEventDetails } from '../types';

describe('AI Agent Markdown Generator', () => {
  it('formats active and upcoming events into structured markdown', () => {
    const mockEvents: EventData[] = [
      {
        eventID: 'community-day-test',
        name: 'Testovací Community Day',
        eventType: 'Community Day',
        heading: 'Catch many Pokémon',
        start: '2020-01-01T14:00:00.000Z',
        end: '2030-01-01T17:00:00.000Z',
        image: 'https://example.com/banner.png',
        link: 'https://example.com'
      }
    ];

    const mockDetails: Record<string, SpecialEventDetails> = {
      'community-day-test': {
        eventID: 'community-day-test',
        bonuses: [{ text: { cs: '3× Stardust za chycení', en: '3× Catch Stardust' }, icon: '' }]
      }
    };

    const mdCs = generateEventsMarkdown(mockEvents, 'cs', (id) => mockDetails[id] || null);
    expect(mdCs).toContain('# Pokémon GO — Přehled Událostí');
    expect(mdCs).toContain('Testovací Community Day');
    expect(mdCs).toContain('3× Stardust za chycení');
    expect(mdCs).toContain('https://pogoevents.app/cs/events/community-day-test');

    const mdEn = generateEventsMarkdown(mockEvents, 'en', (id) => mockDetails[id] || null);
    expect(mdEn).toContain('# Pokémon GO — Events Overview');
    expect(mdEn).toContain('Testovací Community Day');
    expect(mdEn).toContain('3× Catch Stardust');

    const singleMd = generateSingleEventMarkdown(mockEvents[0], mockDetails['community-day-test'], 'en');
    expect(singleMd).toContain('# Testovací Community Day — Pokémon GO Event');
    expect(singleMd).toContain('3× Catch Stardust');
  });

  it('prefers shortTagline, priorityTargets, and structured bonus tokens when enriched details are present', () => {
    const ev: EventData = {
      eventID: 'winter-holiday-2026',
      name: 'Winter Holiday',
      eventType: 'event',
      heading: 'Event',
      start: '2020-01-01T10:00:00.000Z',
      end: '2030-01-01T20:00:00.000Z',
      image: '',
      link: 'https://pokemongo.com/en/news/winter-holiday-2026',
      shortTagline: {
        cs: 'Holiday Clodsire, Shiny Rolycoly & ½ líhnutí',
        en: 'Holiday Clodsire, Shiny Rolycoly & ½ Hatch',
        ja: 'ホリデードオー＆色違いタンドン初登場',
        ru: 'Праздничный Клодсайр и ½ инкубации'
      }
    };
    const det: SpecialEventDetails = {
      eventID: 'winter-holiday-2026',
      shortTagline: ev.shortTagline,
      bonuses: [
        {
          text: { cs: '1/2 vzdálenost líhnutí', en: '1/2 Egg Hatch Distance' },
          shortLabel: { cs: 'Líhnutí vajec', en: 'Hatch Dist.', ja: 'タマゴふか', ru: 'Инкубаторы' },
          valueBadge: '½',
          icon: '🥚',
          tier: 'free'
        }
      ],
      highlights: {
        pveTopPicks: [],
        pvpTopPicks: [],
        mustDoBonuses: [],
        grindScore: 'S',
        priorityTargets: [
          {
            name: 'Clodsire',
            image: '',
            isShinyAvailable: true,
            source: 'raid',
            reasonTag: 'pvp-top',
            meta: {
              dexId: 980,
              types: ['Poison', 'Ground'],
              hundoCp: { l20: 1117 },
              pvp: { league: 'GL', rank: 16, score: 90.6 }
            }
          }
        ]
      }
    };

    const md = generateEventsMarkdown([ev], 'en', () => det);
    expect(md).toContain('Holiday Clodsire, Shiny Rolycoly & ½ Hatch');
    expect(md).toContain('**Top Targets**: Clodsire ✨ (GL #16, L20 1117)');
    expect(md).toContain('[½ Hatch Dist.] 1/2 Egg Hatch Distance');

    const single = generateSingleEventMarkdown(ev, det, 'en');
    expect(single).toContain('**Top Targets**: Clodsire ✨ (GL #16, L20 1117)');
    expect(single).toContain('[½ Hatch Dist.] 1/2 Egg Hatch Distance');
  });

  it('formats raid bosses and battle counters with tier groupings', () => {
    const mockRaids: ScrapedRaidBoss[] = [
      {
        name: 'Mewtwo',
        tier: '5',
        image: 'https://example.com/mewtwo.png',
        types: ['Psychic'],
        canBeShiny: true,
        cpRange: '2311 - 2387',
        boostedCpRange: '2889 - 2984',
        weatherBoosts: ['Windy'],
        playersRecommended: '3-4',
        difficultyTier: 'trio',
        counters: {
          bossName: 'Mewtwo',
          weaknesses: ['Dark', 'Ghost', 'Bug'],
          megaCounters: ['Mega Tyranitar'],
          advancedCounters: ['Tyranitar', 'Hydreigon'],
          budgetCounters: ['Gengar'],
          minCp: 2311,
          maxCp: 2387,
          minBoostedCp: 2889,
          maxBoostedCp: 2984,
          weatherBoosts: ['Windy']
        }
      }
    ];

    const md = generateRaidsMarkdown(mockRaids, 'cs');
    expect(md).toContain('Tier 5 (Legendary Raids)');
    expect(md).toContain('Mewtwo ✨ (Shiny Available)');
    expect(md).toContain('2311 - 2387 CP');
    expect(md).toContain('**Tyranitar**');
  });

  it('orders raid markdown tiers in canonical descending order (6/primal -> 5 -> shadow-5 -> 4/mega -> 3 -> 1)', () => {
    const unordered: ScrapedRaidBoss[] = [
      { name: 'Beldum', tier: '1', image: '', canBeShiny: true },
      { name: 'Mega Slowbro', tier: 'mega', image: '', canBeShiny: true },
      { name: 'Shadow Dialga', tier: 'shadow-5', image: '', canBeShiny: true },
      { name: 'Regidrago', tier: '5', image: '', canBeShiny: false },
      { name: 'Primal Kyogre', tier: 'primal', image: '', canBeShiny: true }
    ];

    const md = generateRaidsMarkdown(unordered, 'en');
    const idxPrimal = md.indexOf('Primal Kyogre');
    const idx5 = md.indexOf('Regidrago');
    const idxShadow5 = md.indexOf('Shadow Dialga');
    const idxMega = md.indexOf('Mega Slowbro');
    const idx1 = md.indexOf('Beldum');

    expect(idxPrimal).toBeGreaterThan(-1);
    expect(idxPrimal).toBeLessThan(idx5);
    expect(idx5).toBeLessThan(idxShadow5);
    expect(idxShadow5).toBeLessThan(idxMega);
    expect(idxMega).toBeLessThan(idx1);
  });

  it('formats field research tasks by categories with rewards', () => {
    const mockTasks: EnrichedResearchTask[] = [
      {
        task: { cs: 'Chyť 5 Pokémonů', en: 'Catch 5 Pokémon' },
        category: 'catch',
        rewards: [
          { name: 'Bulbasaur', image: 'https://example.com/bulba.png', canBeShiny: true, minCp: 432, maxCp: 477 }
        ]
      }
    ];

    const md = generateResearchMarkdown(mockTasks, 'cs');
    expect(md).toContain('# Pokémon GO — Polní Výzkumy & Odměny');
    expect(md).toContain('Chytání Pokémonů');
    expect(md).toContain('Chyť 5 Pokémonů');
    expect(md).toContain('Bulbasaur ✨ (432-477 CP)');
  });

  it('formats egg pools and Team GO Rocket lineups into markdown', () => {
    const mockEggs: EnrichedEggGroup[] = [
      {
        distance: '2 km',
        title: { cs: '2 km Vejce', en: '2 km Eggs' },
        eggs: [{ name: 'Pichu', image: '', canBeShiny: true, rarity: 1, minCp: 240, maxCp: 270 }]
      }
    ];

    const eggsMd = generateEggsMarkdown(mockEggs, 'en');
    expect(eggsMd).toContain('## 🥚 2 km');
    expect(eggsMd).toContain('**Pichu** ✨ (CP: 240–270) [Tier 1]');

    const mockRocket = {
      giovanni: {
        name: 'Giovanni',
        title: 'Team GO Rocket Boss',
        reward: { name: 'Shadow Heatran', canBeShiny: false },
        lineup: {
          slot1: [{ name: 'Persian', counters: ['Lucario'] }],
          slot2: [{ name: 'Rhyperior' }],
          slot3: [{ name: 'Heatran' }]
        }
      },
      leaders: [],
      grunts: [{ phraseEn: 'Coiled and ready to strike!', phraseCs: 'Připraven k útoku!', type: 'Poison', shadowPokemon: ['Zubat'] }]
    };

    const rocketMd = generateRocketMarkdown(mockRocket, 'en');
    expect(rocketMd).toContain('## 👑 Boss Giovanni');
    expect(rocketMd).toContain('Shadow Heatran');
    expect(rocketMd).toContain('Coiled and ready to strike!');
  });

  it('generates a full live summary of the game state for LLMs', () => {
    const mockEvents: EventData[] = [
      {
        eventID: 'test-event',
        name: 'Aktivní Event',
        eventType: 'Event',
        heading: 'Double XP',
        start: '2020-01-01T00:00:00Z',
        end: '2030-01-01T00:00:00Z',
        image: '',
        link: ''
      }
    ];

    const mockRaids: ScrapedRaidBoss[] = [
      { name: 'Rayquaza', tier: '5', image: '', types: ['Dragon', 'Flying'], canBeShiny: true, cpRange: '2191' }
    ];

    const mockRocket = {
      giovanni: {
        reward: { name: 'Shadow Groudon' }
      }
    };

    const mockEggs: EnrichedEggGroup[] = [
      {
        distance: '2 km',
        title: { cs: '2 km Vejce', en: '2 km Eggs' },
        eggs: [{ name: 'Pichu', image: '', canBeShiny: true, rarity: 1 }]
      }
    ];

    const md = generateSummaryMarkdown(mockEvents, mockRaids, mockRocket, mockEggs, [], 'cs');
    expect(md).toContain('Pokémon GO — Aktuální Stav & Souhrn');
    expect(md).toContain('Aktivní Event');
    expect(md).toContain('**Rayquaza** [Tier 5] ✨');
    expect(md).toContain('Shadow Groudon');
    expect(md).toContain('2 km');
  });
});
