import { describe, it, expect } from 'vitest';
import {
  enrichRaids,
  enrichEggs,
  enrichResearch,
  enrichRocketLineups,
  getEggDistanceOrderRank,
  getRaidTierRank,
  mapRaidTier,
  sortRaidBossesDescending
} from './enrichmentPipelines';
import {
  RawRaidInput,
  RawEggInput,
  RawResearchInput,
  RawRocketInput
} from '../types';

describe('Domain Enrichment & Normalization Pipelines', () => {
  describe('enrichRaids', () => {
    it('normalizes raid tiers, auto-computes Lv 20/25 CPs & weather boosts, strips prohibited URLs, and calculates counters', () => {
      const mockRawRaids: RawRaidInput[] = [
        {
          name: 'Tatsugiri (Curly)',
          tier: '1-Star Raids',
          canBeShiny: true,
          types: [{ name: 'dragon' }, { name: 'water' }],
          combatPower: {
            normal: { min: 1494, max: 1569 },
            boosted: { min: 1868, max: 1962 }
          },
          boostedWeather: [{ name: 'windy' }, { name: 'rainy' }]
        },
        {
          name: 'Necrozma',
          tier: '5-Star Raids',
          canBeShiny: true
        },
        {
          name: 'Mega Gengar',
          tier: 'Mega Raids',
          canBeShiny: true
        },
        {
          name: 'Shadow Mewtwo',
          tier: 'Shadow 5-Star Raids',
          canBeShiny: true
        }
      ];

      const enriched = enrichRaids(mockRawRaids);

      expect(enriched).toHaveLength(4);

      // 1-Star Raid
      const tatsugiri = enriched.find(r => r.name.includes('Tatsugiri'));
      expect(tatsugiri).toBeDefined();
      expect(tatsugiri?.tier).toBe('1');
      expect(tatsugiri?.cpRange).toBe('1494 - 1569');
      expect(tatsugiri?.boostedCpRange).toBe('1868 - 1962');
      expect(tatsugiri?.types).toEqual(['Dragon', 'Water']);
      expect(tatsugiri?.weatherBoosts).toContain('Windy');
      expect(tatsugiri?.difficultyTier).toBe('solo');
      expect(tatsugiri?.image).not.toContain('leekduck');

      // 5-Star Raid with auto-computed Lv 20 & Lv 25 CP from Gamemaster
      const necrozma = enriched.find(r => r.name === 'Necrozma');
      expect(necrozma?.tier).toBe('5');
      expect(necrozma?.maxCp).toBe(2104);
      expect(necrozma?.maxBoostedCp).toBe(2630);
      expect(necrozma?.types).toEqual(['Psychic']);
      expect(necrozma?.weatherBoosts).toContain('Windy');
      expect(necrozma?.counters).toBeDefined();
      expect(necrozma?.counters?.weaknesses.length).toBeGreaterThan(0);

      // Mega Raid auto-uses base species for catch CP (Gengar) and Mega types for counters
      const megaGengar = enriched.find(r => r.name === 'Mega Gengar');
      expect(megaGengar?.tier).toBe('mega');
      expect(megaGengar?.maxCp).toBeGreaterThan(1500);
      expect(megaGengar?.image).toContain('PokeAPI');

      // Shadow 5-Star Raid
      const shadowMewtwo = enriched.find(r => r.name === 'Shadow Mewtwo');
      expect(shadowMewtwo?.tier).toBe('shadow-5');
      expect(shadowMewtwo?.maxCp).toBe(2387);
      expect(shadowMewtwo?.minCp).toBeLessThan(2294); // Shadow min IV is 6/6/6

      // Verify canonical descending tier sort order: 5 -> shadow-5 -> mega -> 1
      expect(enriched.map(r => `${r.name} (${r.tier})`)).toEqual([
        'Necrozma (5)',
        'Shadow Mewtwo (shadow-5)',
        'Mega Gengar (mega)',
        'Tatsugiri (Curly) (1)'
      ]);
    });

    it('maps all canonical tiers without collapsing 4-star into 1-star and sorts descending (6/super-mega/primal -> 5 -> shadow-5 -> 4/mega -> 3 -> shadow-3 -> 1 -> shadow-1)', () => {
      expect(mapRaidTier('4-Star Raids')).toBe('4');
      expect(mapRaidTier('4')).toBe('4');
      expect(mapRaidTier('Super Mega Raids', 'Mega Clefable')).toBe('super-mega');
      expect(mapRaidTier('Primal Raids', 'Primal Groudon')).toBe('primal');
      expect(mapRaidTier('Mega Raids', 'Mega Rayquaza')).toBe('6');
      expect(mapRaidTier('Mega Raids', 'Mega Slowbro')).toBe('mega');
      expect(mapRaidTier('Shadow 3-Star Raids')).toBe('shadow-3');
      expect(mapRaidTier('Shadow 1-Star Raids')).toBe('shadow-1');

      expect(getRaidTierRank('primal')).toBe(0);
      expect(getRaidTierRank('super-mega')).toBe(0);
      expect(getRaidTierRank('6')).toBe(0);
      expect(getRaidTierRank('5')).toBe(1);
      expect(getRaidTierRank('shadow-5')).toBe(2);
      expect(getRaidTierRank('4')).toBe(3);
      expect(getRaidTierRank('mega')).toBe(3);
      expect(getRaidTierRank('3')).toBe(4);
      expect(getRaidTierRank('shadow-3')).toBe(5);
      expect(getRaidTierRank('1')).toBe(6);
      expect(getRaidTierRank('shadow-1')).toBe(7);

      const unsorted = [
        { name: 'Shadow Machop', tier: 'shadow-1' },
        { name: 'Larvitar', tier: '1' },
        { name: 'Beldum', tier: '1' },
        { name: 'Shadow Scyther', tier: 'shadow-3' },
        { name: 'Tyranitar', tier: '3' },
        { name: 'Machamp', tier: '3' },
        { name: 'Mega Slowbro', tier: 'mega' },
        { name: 'Alolan Marowak', tier: '4' },
        { name: 'Shadow Dialga', tier: 'shadow-5' },
        { name: 'Regidrago', tier: '5' },
        { name: 'Primal Kyogre', tier: 'primal' },
        { name: 'Mega Rayquaza', tier: '6' },
        { name: 'Mega Clefable', tier: 'super-mega' }
      ];

      const sorted = sortRaidBossesDescending(unsorted);
      expect(sorted.map(b => `${b.name} (${b.tier})`)).toEqual([
        'Mega Clefable (super-mega)',
        'Mega Rayquaza (6)',
        'Primal Kyogre (primal)',
        'Regidrago (5)',
        'Shadow Dialga (shadow-5)',
        'Alolan Marowak (4)',
        'Mega Slowbro (mega)',
        'Machamp (3)',
        'Tyranitar (3)',
        'Shadow Scyther (shadow-3)',
        'Beldum (1)',
        'Larvitar (1)',
        'Shadow Machop (shadow-1)'
      ]);
    });
  });

  describe('enrichEggs', () => {
    it('places 1 km eggs first (rank 0), groups by distance, and auto-computes Lv 20 hatch CP', () => {
      expect(getEggDistanceOrderRank('1 km')).toBe(0);
      expect(getEggDistanceOrderRank('2 km')).toBe(1);
      expect(getEggDistanceOrderRank('5 km')).toBe(2);
      expect(getEggDistanceOrderRank('7 km')).toBe(3);
      expect(getEggDistanceOrderRank('10 km')).toBe(4);
      expect(getEggDistanceOrderRank('12 km')).toBe(5);
      expect(getEggDistanceOrderRank('Adventure Sync (10 km)')).toBe(6);

      const mockRawEggs: RawEggInput[] = [
        {
          name: 'Larvitar',
          eggType: '12 km',
          isAdventureSync: false,
          canBeShiny: true,
          rarity: 2
        },
        {
          name: 'Riolu',
          eggType: '10 km',
          isAdventureSync: true,
          canBeShiny: true,
          rarity: 3
        },
        {
          name: 'Bulbasaur',
          eggType: '2 km',
          isAdventureSync: false,
          canBeShiny: true,
          rarity: 1
        },
        {
          name: 'Pichu',
          eggType: '1 km',
          isAdventureSync: false,
          canBeShiny: true,
          rarity: 1
        }
      ];

      const groups = enrichEggs(mockRawEggs);

      expect(groups).toHaveLength(4);
      // 1 km MUST be first!
      expect(groups[0].distance).toBe('1 km');
      expect(groups[1].distance).toBe('2 km');
      expect(groups[2].distance).toBe('12 km');
      expect(groups[3].distance).toBe('Adventure Sync (10 km)');

      const twoKm = groups.find(g => g.distance === '2 km');
      expect(twoKm?.title.cs).toContain('2 km');
      expect(twoKm?.title.en).toContain('2 km');
      const bulbasaur = twoKm?.eggs.find(e => e.name === 'Bulbasaur');
      expect(bulbasaur?.maxCp).toBe(637);
      expect(bulbasaur?.image).toContain('PokeAPI');
    });
  });

  describe('enrichResearch', () => {
    it('strips HTML tags, categorizes tasks, translates to Czech, and auto-computes Lv 15 encounter CP', () => {
      const mockRawResearch: RawResearchInput[] = [
        {
          text: '<span>Catch 10 Water-type Pokémon</span>',
          type: 'catch',
          rewards: [{ name: 'Ducklett', canBeShiny: true }]
        },
        {
          text: '<span>Win 3 Raids</span>',
          type: 'raid',
          rewards: [{ name: 'Rare Candy', canBeShiny: false, amount: 3 }]
        },
        {
          text: '<span>Make 3 Great Throws</span>',
          type: 'throw',
          rewards: [{ name: 'Gastly', canBeShiny: true }]
        }
      ];

      const tasks = enrichResearch(mockRawResearch);

      expect(tasks).toHaveLength(3);
      expect(tasks[0].task.en).toBe('Catch 10 Water-type Pokémon');
      expect(tasks[0].task.cs).toContain('Chyť');
      expect(tasks[0].category).toBe('catch');
      expect(tasks[0].rewards[0].name).toBe('Ducklett');
      expect(tasks[0].rewards[0].canBeShiny).toBe(true);
      expect(tasks[0].rewards[0].maxCp).toBeGreaterThan(300);

      expect(tasks[1].category).toBe('raid');
      expect(tasks[1].task.cs).toContain('Vyhraj 3 Raidy');
      expect(tasks[1].rewards[0].amount).toBe(3);

      expect(tasks[2].category).toBe('throw');
      expect(tasks[2].rewards[0].maxCp).toBeGreaterThan(450);
    });
  });

  describe('enrichRocketLineups', () => {
    it('separates Team GO Rocket Giovanni, leaders, and grunts with ratings and counters', () => {
      const mockRawRocket: RawRocketInput[] = [
        {
          name: 'Giovanni',
          title: 'Team GO Rocket Boss',
          type: '',
          firstPokemon: [{ name: 'Persian', types: ['normal'], isEncounter: false }],
          secondPokemon: [{ name: 'Rhyperior', types: ['ground', 'rock'], isEncounter: false }],
          thirdPokemon: [
            { name: 'Reshiram', types: ['dragon', 'fire'], isEncounter: true, canBeShiny: true }
          ]
        },
        {
          name: 'Cliff',
          title: 'Team GO Rocket Leader',
          type: '',
          firstPokemon: [{ name: 'Axew', types: ['dragon'], isEncounter: true, canBeShiny: true }],
          secondPokemon: [{ name: 'Snorlax', types: ['normal'], isEncounter: false }],
          thirdPokemon: [{ name: 'Tyranitar', types: ['rock', 'dark'], isEncounter: false }]
        },
        {
          name: 'Grunt (Dragon)',
          title: 'Team GO Rocket Grunt',
          type: 'Dragon',
          quote: 'ROAR!... How’d that sound?',
          firstPokemon: [{ name: 'Dratini', types: ['dragon'], isEncounter: true, canBeShiny: true }],
          secondPokemon: [{ name: 'Dragonair', types: ['dragon'], isEncounter: false }],
          thirdPokemon: [{ name: 'Dragonite', types: ['dragon', 'flying'], isEncounter: false }]
        }
      ];

      const result = enrichRocketLineups(mockRawRocket);

      expect(result.giovanni).toBeDefined();
      expect(result.giovanni?.reward.name).toBe('Reshiram');
      expect(result.giovanni?.lineup.slot1[0].name).toBe('Persian');
      expect(result.giovanni?.counters.megaCounters.length).toBeGreaterThan(0);

      expect(result.leaders).toHaveLength(1);
      expect(result.leaders[0].name).toBe('Cliff');

      expect(result.grunts).toHaveLength(1);
      const grunt = result.grunts[0];
      expect(grunt.type).toBe('Dragon');
      expect(grunt.phraseEn).toBe('ROAR!... How’d that sound?');
      expect(grunt.shadowPokemon).toContain('Dratini');
    });
  });
});
