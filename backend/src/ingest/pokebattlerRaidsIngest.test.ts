import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { dataStore } from '../dataStore';
import {
  POKEBATTLER_RAIDS_URL,
  POKEMON_GO_API_RAIDS_URL,
  fetchLiveCommunityRaids,
  formatPokebattlerPokemonId,
  parsePokebattlerMaxBattleTiers,
  parsePokebattlerRaidsResponse,
  parsePokemonGoApiRaidsResponse
} from './pokebattlerRaidsIngest';

describe('pokebattlerRaidsIngest', () => {
  describe('formatPokebattlerPokemonId', () => {
    it('formats standard, regional, mega, shadow, and special form IDs cleanly', () => {
      expect(formatPokebattlerPokemonId('REGIDRAGO')).toBe('Regidrago');
      expect(formatPokebattlerPokemonId('DIGLETT_ALOLA_FORM')).toBe('Alolan Diglett');
      expect(formatPokebattlerPokemonId('STUNFISK_GALARIAN_FORM')).toBe('Galarian Stunfisk');
      expect(formatPokebattlerPokemonId('SAMUROTT_HISUIAN_FORM')).toBe('Hisuian Samurott');
      expect(formatPokebattlerPokemonId('WOOPER_PALDEA_FORM')).toBe('Paldean Wooper');
      expect(formatPokebattlerPokemonId('SLOWBRO_MEGA')).toBe('Mega Slowbro');
      expect(formatPokebattlerPokemonId('CHARIZARD_MEGA_X')).toBe('Mega Charizard X');
      expect(formatPokebattlerPokemonId('GROUDON_PRIMAL')).toBe('Primal Groudon');
      expect(formatPokebattlerPokemonId('CACNEA_SHADOW_FORM', 'shadow-1')).toBe('Shadow Cacnea');
      expect(formatPokebattlerPokemonId('LAPRAS_SHADOW_FORM', 'shadow-3')).toBe('Shadow Lapras');
      expect(formatPokebattlerPokemonId('DIALGA_SHADOW_FORM', 'shadow-5')).toBe('Shadow Dialga');
      expect(formatPokebattlerPokemonId('MAROWAK_ALOLA_SHADOW_FORM', 'shadow-3')).toBe(
        'Shadow Alolan Marowak'
      );
      expect(formatPokebattlerPokemonId('FRILLISH_FEMALE_FORM')).toBe('Frillish (Female)');
      expect(formatPokebattlerPokemonId('NECROZMA_DUSK_MANE_FORM')).toBe('Necrozma (Dusk Mane)');
      expect(formatPokebattlerPokemonId('DIALGA_ORIGIN_FORM')).toBe('Dialga (Origin Forme)');
      expect(formatPokebattlerPokemonId('HO_OH')).toBe('Ho-Oh');
      expect(formatPokebattlerPokemonId('JANGMO_O')).toBe('Jangmo-o');
      expect(formatPokebattlerPokemonId('FARFETCHD_GALARIAN_FORM')).toBe("Galarian Farfetch'd");
      expect(formatPokebattlerPokemonId('MEWTWO_A_FORM')).toBe('Armored Mewtwo');
    });
  });

  describe('parsePokebattlerRaidsResponse', () => {
    it('extracts active bosses across all tiers including Shadow 1/3/5 and skips upcoming/legacy/max/future', () => {
      const nowMs = Date.parse('2026-12-06T20:00:00.000Z');
      const futureStart = Date.parse('2026-12-08T10:00:00.000Z');
      const pastEnd = Date.parse('2026-12-05T10:00:00.000Z');

      const parsed = parsePokebattlerRaidsResponse(
        {
          tiers: [
            {
              tier: 'RAID_LEVEL_1',
              raids: [
                { pokemon: 'DIGLETT_ALOLA_FORM', shiny: true, verified: true },
                { pokemon: 'FRILLISH', shiny: true, verified: true },
                { pokemon: 'FRILLISH_FEMALE_FORM', shiny: true, verified: true },
                { pokemon: 'SANDYGAST', shiny: true, verified: true },
                { pokemon: 'BAGON', shiny: true, upcoming: true, startDate: futureStart },
                { pokemon: 'EXPIRED_MON', shiny: false, endDate: pastEnd }
              ]
            },
            {
              tier: 'RAID_LEVEL_3',
              raids: [
                { pokemon: 'PYUKUMUKU', shiny: true, verified: true },
                { pokemon: 'GARCHOMP', shiny: true, upcoming: true, startDate: futureStart }
              ]
            },
            {
              tier: 'RAID_LEVEL_1_SHADOW',
              raids: [
                { pokemon: 'CACNEA_SHADOW_FORM', shiny: true },
                { pokemon: 'DRATINI_SHADOW_FORM', shiny: true },
                { pokemon: 'INKAY_SHADOW_FORM', shiny: true }
              ]
            },
            {
              tier: 'RAID_LEVEL_3_SHADOW',
              raids: [
                { pokemon: 'LAPRAS_SHADOW_FORM', shiny: true },
                { pokemon: 'ONIX_SHADOW_FORM', shiny: true },
                { pokemon: 'STANTLER_SHADOW_FORM', shiny: true }
              ]
            },
            {
              tier: 'RAID_LEVEL_5_SHADOW',
              raids: [{ pokemon: 'DIALGA_SHADOW_FORM', shiny: true }]
            },
            {
              tier: 'RAID_LEVEL_MEGA',
              raids: [
                { pokemon: 'SLOWBRO_MEGA', shiny: true },
                { pokemon: 'RAYQUAZA_MEGA', shiny: true }
              ]
            },
            {
              tier: 'RAID_LEVEL_5',
              raids: [{ pokemon: 'REGIDRAGO', shiny: true }]
            },
            // Must be ignored
            {
              tier: 'RAID_LEVEL_1_LEGACY',
              raids: [{ pokemon: 'MACHOP', shiny: true }]
            },
            {
              tier: 'RAID_LEVEL_3_MAX',
              raids: [{ pokemon: 'BELDUM', shiny: true }]
            },
            {
              tier: 'RAID_LEVEL_5_FUTURE',
              raids: [{ pokemon: 'ARCEUS', shiny: false }]
            }
          ]
        },
        { nowMs }
      );

      expect(parsed.map(r => `${r.name} (${r.tier})`)).toEqual([
        'Alolan Diglett (1)',
        'Frillish (1)',
        'Frillish (Female) (1)',
        'Sandygast (1)',
        'Pyukumuku (3)',
        'Shadow Cacnea (shadow-1)',
        'Shadow Dratini (shadow-1)',
        'Shadow Inkay (shadow-1)',
        'Shadow Lapras (shadow-3)',
        'Shadow Onix (shadow-3)',
        'Shadow Stantler (shadow-3)',
        'Shadow Dialga (shadow-5)',
        'Mega Slowbro (mega)',
        'Mega Rayquaza (6)',
        'Regidrago (5)'
      ]);
      // Zero upstream image URLs leak into RawRaidInput
      expect(parsed.every(r => r.image === undefined)).toBe(true);
    });
  });

  describe('parsePokebattlerMaxBattleTiers', () => {
    it('extracts live Max Battle species -> tier mapping (1-6) with active overriding legacy', () => {
      const tierMap = parsePokebattlerMaxBattleTiers({
        tiers: [
          { tier: 'RAID_LEVEL_1_MAX', raids: [{ pokemon: 'MAGIKARP' }, { pokemon: 'ROGGENROLA' }] },
          { tier: 'RAID_LEVEL_2_MAX', raids: [{ pokemon: 'EEVEE' }, { pokemon: 'MACHOP' }] },
          { tier: 'RAID_LEVEL_3_MAX', raids: [{ pokemon: 'DEINO' }, { pokemon: 'BELDUM' }] },
          { tier: 'RAID_LEVEL_4_MAX', raids: [{ pokemon: 'TOXTRICITY' }] },
          { tier: 'RAID_LEVEL_5_MAX_LEGACY', raids: [{ pokemon: 'ARTICUNO' }] },
          { tier: 'RAID_LEVEL_6_MAX', raids: [{ pokemon: 'INTELEON_GIGANTAMAX' }] },
          { tier: 'RAID_LEVEL_1_MAX_LEGACY', raids: [{ pokemon: 'MACHOP' }] }
        ]
      });

      expect(tierMap['magikarp']).toBe('1');
      expect(tierMap['roggenrola']).toBe('1');
      expect(tierMap['eevee']).toBe('2');
      expect(tierMap['machop']).toBe('2'); // active RAID_LEVEL_2_MAX overrides legacy RAID_LEVEL_1_MAX_LEGACY
      expect(tierMap['deino']).toBe('3');
      expect(tierMap['beldum']).toBe('3');
      expect(tierMap['toxtricity']).toBe('4');
      expect(tierMap['articuno']).toBe('5');
      expect(tierMap['gigantamax inteleon']).toBe('6');
    });
  });

  describe('parsePokemonGoApiRaidsResponse', () => {
    it('extracts all active tiers including shadow 1/3/5 and strips third-party asset URLs', () => {
      const parsed = parsePokemonGoApiRaidsResponse({
        currentList: {
          mega: [{ id: 'SLOWBRO', names: { English: 'Mega Slowbro' }, shiny: true }],
          lvl5: [{ id: 'REGIDRAGO', names: { English: 'Regidrago' }, shiny: true }],
          lvl3: [{ id: 'PYUKUMUKU', names: { English: 'Pyukumuku' }, shiny: true }],
          lvl1: [{ id: 'DIGLETT', names: { English: 'Alolan Diglett' }, shiny: true }],
          shadow_lvl5: [{ id: 'DIALGA', names: { English: 'Dialga' }, shiny: true }],
          shadow_lvl3: [{ id: 'ONIX', names: { English: 'Onix' }, shiny: true }],
          shadow_lvl1: [{ id: 'DRATINI', names: { English: 'Dratini' }, shiny: true }]
        }
      });

      expect(parsed.map(r => `${r.name} (${r.tier})`)).toEqual([
        'Mega Slowbro (mega)',
        'Regidrago (5)',
        'Pyukumuku (3)',
        'Alolan Diglett (1)',
        'Shadow Dialga (shadow-5)',
        'Shadow Onix (shadow-3)',
        'Shadow Dratini (shadow-1)'
      ]);
      expect(parsed.every(r => r.image === undefined)).toBe(true);
    });
  });

  describe('fetchLiveCommunityRaids', () => {
    const TEST_PREFIX = 'test_pb_raids_';

    beforeEach(() => {
      process.env.ROTATION_STORE_PREFIX = TEST_PREFIX;
    });

    afterEach(async () => {
      await dataStore.delete(`${TEST_PREFIX}live_community_raids_cache`);
      delete process.env.ROTATION_STORE_PREFIX;
    });

    it('fetches from Pokébattler, caches result, and falls back to pokemon-go-api on failure', async () => {
      const nowMs = Date.parse('2026-12-06T20:00:00.000Z');
      let callCount = 0;

      const primaryResult = await fetchLiveCommunityRaids({
        nowMs,
        httpGet: async url => {
          callCount++;
          expect(url).toBe(POKEBATTLER_RAIDS_URL);
          return {
            tiers: [
              { tier: 'RAID_LEVEL_3', raids: [{ pokemon: 'PYUKUMUKU', shiny: true }] },
              { tier: 'RAID_LEVEL_1_SHADOW', raids: [{ pokemon: 'DRATINI_SHADOW_FORM', shiny: true }] }
            ]
          };
        }
      });

      expect(primaryResult.source).toBe('pokebattler');
      expect(primaryResult.raids).toHaveLength(2);
      expect(callCount).toBe(1);

      // Second call within TTL hits cache without calling httpGet
      const cachedResult = await fetchLiveCommunityRaids({
        nowMs: nowMs + 1000,
        httpGet: async () => {
          callCount++;
          throw new Error('Should not be called while cache is fresh');
        }
      });
      expect(cachedResult.source).toBe('cache');
      expect(cachedResult.raids).toHaveLength(2);
      expect(callCount).toBe(1);

      // Force refresh where Pokébattler fails -> falls back to pokemon-go-api
      const fallbackResult = await fetchLiveCommunityRaids({
        force: true,
        nowMs: nowMs + 2000,
        httpGet: async url => {
          if (url === POKEBATTLER_RAIDS_URL) {
            throw new Error('Pokébattler 503');
          }
          expect(url).toBe(POKEMON_GO_API_RAIDS_URL);
          return {
            currentList: {
              lvl3: [{ id: 'PYUKUMUKU', names: { English: 'Pyukumuku' }, shiny: true }],
              shadow_lvl3: [{ id: 'LAPRAS', names: { English: 'Lapras' }, shiny: true }]
            }
          };
        }
      });
      expect(fallbackResult.source).toBe('pokemon-go-api');
      expect(fallbackResult.raids.map(r => `${r.name} (${r.tier})`)).toEqual([
        'Pyukumuku (3)',
        'Shadow Lapras (shadow-3)'
      ]);
    });
  });
});
