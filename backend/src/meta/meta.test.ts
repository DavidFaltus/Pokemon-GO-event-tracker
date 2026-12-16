import { describe, it, expect } from 'vitest';
import { evaluateBonusImpact } from './bonusWeights';
import { evaluateEventMetaAndHighlights, type PokemonMetaInfo } from './metaEvaluator';
import type { SpecialEventDetails } from '../types';

describe('meta evaluators', () => {
  describe('evaluateBonusImpact', () => {
    it('assigns weight 0 to generic non-multiplier research blurbs', () => {
      const res = evaluateBonusImpact('Earn XP and Stardust for completing research tasks');
      expect(res.weight).toBe(0);
      expect(res.category).toBe('general');
    });

    it('scores Stardust multipliers (2x vs 3x) while routing Trade Stardust to trade category', () => {
      expect(evaluateBonusImpact('2x Catch Stardust')).toMatchObject({ weight: 2, category: 'stardust' });
      expect(evaluateBonusImpact('3x Catch Stardust')).toMatchObject({ weight: 3, category: 'stardust' });
      expect(evaluateBonusImpact('50% less Trade Stardust')).toMatchObject({ weight: 1, category: 'trade' });
    });

    it('scores high-value raid passes, XL candy, Frustration, featured attacks, lucky trades, and shiny boosts', () => {
      expect(evaluateBonusImpact('Up to 5 free Raid Passes')).toMatchObject({ weight: 2, category: 'raid_pass' });
      expect(evaluateBonusImpact('Guaranteed Candy XL when trading')).toMatchObject({ weight: 2, category: 'xl_candy' });
      expect(evaluateBonusImpact('Use a Charged TM to forget Frustration')).toMatchObject({ weight: 2, category: 'rocket' });
      expect(evaluateBonusImpact('Featured Attack Meteor Mash')).toMatchObject({ weight: 2, category: 'elite_move' });
      expect(evaluateBonusImpact('Guaranteed Lucky Pokémon trade')).toMatchObject({ weight: 2, category: 'trade' });
      expect(evaluateBonusImpact('Increased Shiny odds in Raids')).toMatchObject({ weight: 2, category: 'shiny' });
    });

    it('scores Candy, Hatch, XP, and unknown general bonuses accurately', () => {
      expect(evaluateBonusImpact('2x Catch Candy')).toMatchObject({ weight: 1, category: 'candy' });
      expect(evaluateBonusImpact('3x Catch Candy')).toMatchObject({ weight: 2, category: 'candy' });
      expect(evaluateBonusImpact('1/2 Hatch Distance with Incubators')).toMatchObject({ weight: 1, category: 'hatch' });
      expect(evaluateBonusImpact('2x Catch XP')).toMatchObject({ weight: 1, category: 'xp' });
      expect(evaluateBonusImpact('Special event stickers from PokéStops')).toMatchObject({ weight: 0, category: 'general' });
    });
  });

  describe('evaluateEventMetaAndHighlights', () => {
    const metaDb: Record<string, PokemonMetaInfo> = {
      beldum: {
        name: 'Beldum',
        evolution: 'Metagross',
        pveRating: 'S',
        pvpRating: 'A',
        pveRankText: '#1 Steel Attacker',
        pvpRankText: 'Master League Top 20',
        bestFastMove: 'Bullet Punch',
        bestChargedMove: 'Meteor Mash',
        notes: '',
      },
      swinub: {
        name: 'Swinub',
        evolution: 'Mamoswine',
        pveRating: 'A',
        pvpRating: 'S',
        pveRankText: '#2 Ice Attacker',
        pvpRankText: 'Master League Top 10',
        bestFastMove: 'Powder Snow',
        bestChargedMove: 'Avalanche',
        notes: '',
      },
    };

    it('extracts deduplicated PvE/PvP picks across prefixes, featured attacks, and S-tier grindScore', () => {
      const details: SpecialEventDetails = {
        eventID: 'steel-ice-festival',
        spawns: [
          { name: 'Beldum', image: '', isShinyAvailable: true, isHighPriority: true },
          { name: 'Shadow Beldum', image: '', isShinyAvailable: false, isHighPriority: true },
        ],
        raids: [
          {
            tier: '3',
            list: [{ name: 'Mega Swinub (Event)', image: '', canBeShiny: true }],
          },
        ],
        featuredAttacks: [{ pokemonName: 'Metagross', moveName: 'Meteor Mash', isEliteMove: true }],
        bonuses: [
          { icon: '✨', text: { en: '3x Catch Stardust', cs: '3× Stardust za chycení' } },
          { icon: '✨', text: { en: '3x Catch Stardust', cs: '3× Stardust za chycení' } },
        ],
      };

      const highlights = evaluateEventMetaAndHighlights(details, metaDb, 'Steel & Ice Festival');

      expect(highlights.pveTopPicks).toEqual([
        'Beldum (Metagross - #1 Steel Attacker)',
        'Mega Swinub (Event) (#2 Ice Attacker)',
      ]);
      expect(highlights.pvpTopPicks).toEqual([
        'Beldum (Master League Top 20)',
        'Mega Swinub (Event) (Master League Top 10)',
      ]);
      expect(highlights.mustDoBonuses.length).toBe(2);
      expect(highlights.grindScore).toBe('S');
    });

    it('computes C, B, and A grindScores cleanly based on score thresholds', () => {
      expect(evaluateEventMetaAndHighlights({ eventID: 'empty' }, metaDb).grindScore).toBe('C');
      expect(
        evaluateEventMetaAndHighlights(
          { eventID: 'b-tier', bonuses: [{ icon: '⚡', text: { en: '2x Catch XP', cs: '2× XP' } }] },
          metaDb
        ).grindScore
      ).toBe('B');
      expect(
        evaluateEventMetaAndHighlights(
          { eventID: 'a-tier', bonuses: [{ icon: '✨', text: { en: '3x Catch Stardust', cs: '3× Stardust' } }] },
          metaDb
        ).grindScore
      ).toBe('A');
    });
  });
});
