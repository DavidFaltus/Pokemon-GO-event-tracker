import { describe, it, expect } from 'vitest';
import {
  normalizeRaidTier,
  getRaidTierRank,
  sortRaidBossesDescending,
  getRaidFilterBucket,
  filterActiveMaxBattles,
  filterActiveRaidBosses,
  getNextRaidBoundaryMs,
  formatMaxCpRange,
  inferMaxBattleMeta,
  type MaxBattleBoss,
} from './raidTierUtils';

describe('raidTierUtils', () => {
  describe('normalizeRaidTier', () => {
    it('supports all canonical tiers and stops collapsing 4★ into 1★', () => {
      expect(normalizeRaidTier('6', 'Mega Rayquaza')).toBe('6');
      expect(normalizeRaidTier('super-mega', 'Super Mega Rayquaza')).toBe('super-mega');
      expect(normalizeRaidTier('primal', 'Primal Groudon')).toBe('primal');
      expect(normalizeRaidTier('5', 'Regidrago')).toBe('5');
      expect(normalizeRaidTier('shadow-5', 'Shadow Dialga')).toBe('shadow-5');
      expect(normalizeRaidTier('4', 'Zweilous')).toBe('4');
      expect(normalizeRaidTier('4-star', 'Zweilous')).toBe('4');
      expect(normalizeRaidTier('mega', 'Mega Slowbro')).toBe('mega');
      expect(normalizeRaidTier('3', 'Machamp')).toBe('3');
      expect(normalizeRaidTier('shadow-3', 'Shadow Scyther')).toBe('shadow-3');
      expect(normalizeRaidTier('1', 'Beldum')).toBe('1');
      expect(normalizeRaidTier('shadow-1', 'Shadow Larvitar')).toBe('shadow-1');
    });

    it('detects Primal, Super Mega, and Mega Legendary at 6★ while keeping regular Mega at mega (4★)', () => {
      expect(normalizeRaidTier('mega', 'Primal Kyogre')).toBe('primal');
      expect(normalizeRaidTier('mega', 'Mega Rayquaza')).toBe('6');
      expect(normalizeRaidTier('mega', 'Mega Latios')).toBe('6');
      expect(normalizeRaidTier('mega', 'Mega Latias')).toBe('6');
      expect(normalizeRaidTier('mega', 'Mega Mewtwo Y')).toBe('6');
      expect(normalizeRaidTier('mega', 'Mega Charizard Y')).toBe('mega');
      expect(normalizeRaidTier('mega', 'Mega Slowbro')).toBe('mega');
    });
  });

  describe('getRaidTierRank & sortRaidBossesDescending', () => {
    it('sorts all raid tiers in exact descending in-game star order without mutating input', () => {
      const scrambled = [
        { name: 'Shadow Larvitar', tier: 'shadow-1' },
        { name: 'Beldum', tier: '1' },
        { name: 'Shadow Scyther', tier: 'shadow-3' },
        { name: 'Machamp', tier: '3' },
        { name: 'Mega Slowbro', tier: 'mega' },
        { name: 'Zweilous', tier: '4' },
        { name: 'Shadow Dialga', tier: 'shadow-5' },
        { name: 'Regidrago', tier: '5' },
        { name: 'Mega Rayquaza', tier: 'mega' },
        { name: 'Primal Groudon', tier: 'primal' },
        { name: 'Super Mega Mewtwo', tier: 'super-mega' },
      ];

      const originalOrder = scrambled.map((b) => b.name);
      const sorted = sortRaidBossesDescending(scrambled);

      // Does not mutate input
      expect(scrambled.map((b) => b.name)).toEqual(originalOrder);

      // Exact descending order: 6★ (Super Mega / Primal / Mega Legendary) -> 5★ -> Shadow 5★ -> 4★ -> Mega -> 3★ -> Shadow 3★ -> 1★ -> Shadow 1★
      expect(sorted.map((b) => b.name)).toEqual([
        'Super Mega Mewtwo',
        'Primal Groudon',
        'Mega Rayquaza',
        'Regidrago',
        'Shadow Dialga',
        'Zweilous',
        'Mega Slowbro',
        'Machamp',
        'Shadow Scyther',
        'Beldum',
        'Shadow Larvitar',
      ]);

      // Strictly decreasing rank pairs across tier boundaries
      expect(getRaidTierRank('6', 'Mega Rayquaza')).toBeGreaterThan(getRaidTierRank('5', 'Regidrago'));
      expect(getRaidTierRank('5', 'Regidrago')).toBeGreaterThan(getRaidTierRank('shadow-5', 'Shadow Dialga'));
      expect(getRaidTierRank('shadow-5', 'Shadow Dialga')).toBeGreaterThan(getRaidTierRank('4', 'Zweilous'));
      expect(getRaidTierRank('4', 'Zweilous')).toBeGreaterThan(getRaidTierRank('mega', 'Mega Slowbro'));
      expect(getRaidTierRank('mega', 'Mega Slowbro')).toBeGreaterThan(getRaidTierRank('3', 'Machamp'));
      expect(getRaidTierRank('3', 'Machamp')).toBeGreaterThan(getRaidTierRank('shadow-3', 'Shadow Scyther'));
      expect(getRaidTierRank('shadow-3', 'Shadow Scyther')).toBeGreaterThan(getRaidTierRank('1', 'Beldum'));
      expect(getRaidTierRank('1', 'Beldum')).toBeGreaterThan(getRaidTierRank('shadow-1', 'Shadow Larvitar'));
    });

    it('reorders current live snapshot bosses from broken order to canonical descending order', () => {
      const snapshot = [
        { name: 'Machamp', tier: '3' },
        { name: 'Tyranitar', tier: '3' },
        { name: 'Beldum', tier: '1' },
        { name: 'Larvitar', tier: '1' },
        { name: 'Regidrago', tier: '5' },
        { name: 'Mega Slowbro', tier: 'mega' },
        { name: 'Shadow Dialga', tier: 'shadow-5' },
      ];

      const sorted = sortRaidBossesDescending(snapshot);
      expect(sorted.map((b) => b.name)).toEqual([
        'Regidrago',
        'Shadow Dialga',
        'Mega Slowbro',
        'Machamp',
        'Tyranitar',
        'Beldum',
        'Larvitar',
      ]);
    });
  });

  describe('getRaidFilterBucket', () => {
    it('maps every tier into the expected descending filter pill bucket', () => {
      expect(getRaidFilterBucket({ tier: '6', name: 'Mega Rayquaza' })).toBe('6');
      expect(getRaidFilterBucket({ tier: 'primal', name: 'Primal Kyogre' })).toBe('6');
      expect(getRaidFilterBucket({ tier: 'super-mega', name: 'Super Mega' })).toBe('6');
      expect(getRaidFilterBucket({ tier: 'mega', name: 'Mega Latios' })).toBe('6');
      expect(getRaidFilterBucket({ tier: '5', name: 'Regidrago' })).toBe('5');
      expect(getRaidFilterBucket({ tier: 'shadow-5', name: 'Shadow Dialga' })).toBe('5');
      expect(getRaidFilterBucket({ tier: '4', name: 'Zweilous' })).toBe('4-mega');
      expect(getRaidFilterBucket({ tier: 'mega', name: 'Mega Slowbro' })).toBe('4-mega');
      expect(getRaidFilterBucket({ tier: '3', name: 'Machamp' })).toBe('3');
      expect(getRaidFilterBucket({ tier: 'shadow-3', name: 'Shadow Machamp' })).toBe('3');
      expect(getRaidFilterBucket({ tier: '1', name: 'Beldum' })).toBe('1');
      expect(getRaidFilterBucket({ tier: 'shadow-1', name: 'Shadow Beldum' })).toBe('1');
    });
  });

  describe('filterActiveMaxBattles', () => {
    const sampleMaxBosses: MaxBattleBoss[] = [
      {
        id: 'gmax-inteleon',
        name: 'Gigantamax Inteleon',
        maxType: 'gigantamax',
        tier: '6',
        mpCost: 800,
        canBeShiny: true,
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10211.png',
        types: ['water'],
        start: '2026-12-05T14:00:00.000Z',
        end: '2026-12-05T17:00:00.000Z',
        eventID: 'gigantamax-inteleon-max-battle-day-2026',
        eventName: 'Gigantamax Inteleon Max Battle Day',
        eventType: 'max-battles',
      },
      {
        id: 'dmax-deino',
        name: 'Dynamax Deino',
        maxType: 'dynamax',
        tier: '1',
        mpCost: 250,
        canBeShiny: true,
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/633.png',
        types: ['dark', 'dragon'],
        start: '2026-12-05T14:00:00.000Z',
        end: '2026-12-05T21:00:00.000Z',
        eventID: 'max-monday-2026-12-07-dynamax-deino',
        eventName: 'Max Monday: Dynamax Deino',
        eventType: 'max-mondays',
      },
    ];

    it('hides bosses strictly before start window', () => {
      const beforeStart = Date.parse('2026-12-05T13:59:59.000Z');
      expect(filterActiveMaxBattles(sampleMaxBosses, beforeStart)).toEqual([]);
    });

    it('shows bosses at exact start boundary, during window, and at exact end boundary (sorted descending by tier)', () => {
      const exactStart = Date.parse('2026-12-05T14:00:00.000Z');
      const midWindow = Date.parse('2026-12-05T15:30:00.000Z');
      const exactEnd = Date.parse('2026-12-05T17:00:00.000Z');

      const activeStart = filterActiveMaxBattles([sampleMaxBosses[1], sampleMaxBosses[0]], exactStart);
      expect(activeStart.map((b) => b.id)).toEqual(['gmax-inteleon', 'dmax-deino']);

      const activeMid = filterActiveMaxBattles(sampleMaxBosses, midWindow);
      expect(activeMid.map((b) => b.id)).toEqual(['gmax-inteleon', 'dmax-deino']);

      const activeExactEnd = filterActiveMaxBattles(sampleMaxBosses, exactEnd);
      expect(activeExactEnd.map((b) => b.id)).toEqual(['gmax-inteleon', 'dmax-deino']);
    });

    it('hides bosses strictly after end window', () => {
      const afterGmaxEnd = Date.parse('2026-12-05T17:00:01.000Z');
      expect(filterActiveMaxBattles(sampleMaxBosses, afterGmaxEnd).map((b) => b.id)).toEqual(['dmax-deino']);

      const afterAllEnd = Date.parse('2026-12-05T21:00:01.000Z');
      expect(filterActiveMaxBattles(sampleMaxBosses, afterAllEnd)).toEqual([]);
    });

    it('ignores malformed date entries safely', () => {
      const invalidBoss: MaxBattleBoss = {
        ...sampleMaxBosses[0],
        id: 'invalid-dates',
        start: 'not-a-date',
        end: 'also-invalid',
      };
      expect(filterActiveMaxBattles([invalidBoss], Date.parse('2026-12-05T15:00:00.000Z'))).toEqual([]);
    });
  });

  describe('formatMaxCpRange', () => {
    it('formats backend { min, max } object shape from max-battles.json safely', () => {
      expect(formatMaxCpRange({ min: 1614, max: 1693 })).toBe('1614 – 1693');
      expect(formatMaxCpRange({ min: 560, max: 606 })).toBe('560 – 606');
      expect(formatMaxCpRange({ min: 1693, max: 1693 })).toBe('1693');
    });

    it('supports legacy string cpRange and safely rejects invalid values', () => {
      expect(formatMaxCpRange('1614 - 1693')).toBe('1614 - 1693');
      expect(formatMaxCpRange('  612  ')).toBe('612');
      expect(formatMaxCpRange(undefined)).toBe('');
      expect(formatMaxCpRange({ min: Number.NaN, max: Number.NaN })).toBe('');
      expect(formatMaxCpRange({})).toBe('');
    });
  });

  describe('filterActiveRaidBosses & getNextRaidBoundaryMs', () => {
    const sampleRaids = [
      {
        name: 'Mega Slowbro',
        tier: 'mega',
        startTime: '2026-12-02T06:00:00.000Z',
        endTime: '2026-12-08T22:00:00.000Z',
      },
      {
        name: 'Mega Gengar',
        tier: 'mega',
        startTime: '2026-12-09T06:00:00.000Z',
        endTime: '2026-12-15T22:00:00.000Z',
      },
      {
        name: 'Ho-Oh',
        tier: '5',
        startTime: '2026-12-16T06:00:00.000Z',
        endTime: '2026-12-22T22:00:00.000Z',
      },
      {
        name: 'Shadow Lapras',
        tier: 'shadow-3',
      },
    ];

    it('removes expired bosses, hides future bosses, and keeps active and timeless bosses', () => {
      const nowMs = Date.parse('2026-12-10T09:00:00.000Z');
      const active = filterActiveRaidBosses(sampleRaids, nowMs);
      expect(active.map((b) => b.name)).toEqual(['Mega Gengar', 'Shadow Lapras']);
    });

    it('preserves a deep-linked SEO boss even if outside its rotation window', () => {
      const nowMs = Date.parse('2026-12-10T09:00:00.000Z');
      const active = filterActiveRaidBosses(sampleRaids, nowMs, 'Mega Slowbro');
      expect(active.map((b) => b.name)).toEqual(['Mega Slowbro', 'Mega Gengar', 'Shadow Lapras']);
    });

    it('finds the earliest future start/end transition timestamp', () => {
      const nowMs = Date.parse('2026-12-10T09:00:00.000Z');
      expect(getNextRaidBoundaryMs(sampleRaids, nowMs)).toBe(Date.parse('2026-12-15T22:00:00.000Z'));
    });
  });

  describe('inferMaxBattleMeta', () => {
    it('resolves authoritative MP costs, XP rewards, and Stardust across Tiers 1-6', () => {
      expect(inferMaxBattleMeta('Dynamax Magikarp during Max Monday', { bossName: 'Dynamax Magikarp' })).toEqual({
        maxType: 'dynamax',
        tier: '1',
        mpCost: 250,
        xpReward: 5000,
      });

      expect(inferMaxBattleMeta('Dynamax Eevee during Max Monday', { bossName: 'Dynamax Eevee' })).toEqual({
        maxType: 'dynamax',
        tier: '2',
        mpCost: 400,
        xpReward: 6000,
      });

      expect(inferMaxBattleMeta('Dynamax Deino during Max Monday', { bossName: 'Dynamax Deino' })).toEqual({
        maxType: 'dynamax',
        tier: '3',
        mpCost: 400,
        xpReward: 7500,
      });

      expect(inferMaxBattleMeta('Dynamax Toxtricity Max Battles', { bossName: 'Dynamax Toxtricity' })).toEqual({
        maxType: 'dynamax',
        tier: '4',
        mpCost: 800,
        xpReward: 10000,
      });

      expect(inferMaxBattleMeta('Dynamax Uxie Max Battle Day', { bossName: 'Dynamax Uxie' })).toEqual({
        maxType: 'dynamax',
        tier: '5',
        mpCost: 800,
        xpReward: 15000,
        stardustReward: 15000,
      });

      expect(inferMaxBattleMeta('Gigantamax Inteleon Max Battle Day', { isGigantamax: true, bossName: 'Inteleon' })).toEqual({
        maxType: 'gigantamax',
        tier: '6',
        mpCost: 800,
        xpReward: 25000,
        stardustReward: 25000,
      });

      expect(inferMaxBattleMeta('Eternamax Eternatus Max Battles', { bossName: 'Eternatus' })).toEqual({
        maxType: 'gigantamax',
        tier: '6',
        mpCost: 800,
        xpReward: 50000,
        stardustReward: 25000,
      });
    });
  });
});
