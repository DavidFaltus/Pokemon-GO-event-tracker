import * as cheerio from 'cheerio';
import { describe, it, expect } from 'vitest';
import { classifyDocumentSections } from './semanticClassifier';
import { isMetaRelevantPokemon, parseSpawnsFromSections, translateHabitatName } from './habitatParser';
import { parseFeaturedAttacksFromSections } from './moveParser';
import { parseRocketMechanicsFromSections } from './rocketParser';
import { parseGoPassFromSections } from './goPassParser';
import { parseCatchMasteryFromSections } from './catchMasteryParser';
import { parseMechanicsFromSections } from './mechanicsParser';

describe('parsers suite', () => {
  describe('semanticClassifier', () => {
    it('classifies structural headings and extracts habitat, egg distance, and raid tier metadata', () => {
      const $ = cheerio.load(`
        <div>
          <h2>Habitat: Meadow</h2><p>Meadow spawns</p>
          <h2>5-Star Raid Battles</h2><p>Legendary</p>
          <h3 id="mega-raids">Mega Raids</h3><p>Mega bosses</p>
          <h2>7 km Eggs</h2><p>Egg pool</p>
          <h2>Featured Attack</h2><p>Exclusive move info</p>
          <h2>GO Pass: December</h2><p>Pass rewards</p>
          <h2>Field Research</h2><p>Tasks</p>
          <h2>Timed Research</h2><p>Timed tasks</p>
          <h2>Event Bonuses</h2><p>2x XP</p>
          <h2>Wild Encounters</h2><p>Spawns</p>
          <h2>PokéStop Showcases</h2><p>Showcases</p>
          <h2>Paid Ticket</h2><p>Ticket bonuses</p>
          <h2>Pokémon Debuts</h2><p>New species</p>
        </div>
      `);

      const sections = classifyDocumentSections($);
      const byType = new Map(sections.map(s => [s.type, s]));

      expect(byType.get('SPAWNS_HABITAT')?.metadata?.habitatName).toBe('meadow');
      expect(byType.get('RAIDS')?.metadata?.tier).toBe('mega');
      expect(sections.find(s => s.headingText.includes('5-star'))?.metadata?.tier).toBe('5');
      expect(byType.get('EGGS')?.metadata?.eggDistance).toBe('7 km');
      expect(byType.has('FEATURED_ATTACKS')).toBe(true);
      expect(byType.has('GO_PASS')).toBe(true);
      expect(byType.has('RESEARCH_FIELD')).toBe(true);
      expect(byType.has('RESEARCH_TIMED')).toBe(true);
      expect(byType.has('BONUSES')).toBe(true);
      expect(byType.has('SPAWNS_WILD')).toBe(true);
      expect(byType.has('SHOWCASES')).toBe(true);
      expect(byType.has('PAID_TICKET')).toBe(true);
      expect(byType.has('DEBUTS')).toBe(true);
    });
  });

  describe('habitatParser', () => {
    it('identifies meta-relevant species and translates known habitats', () => {
      expect(isMetaRelevantPokemon('Beldum ✨')).toBe(true);
      expect(isMetaRelevantPokemon('Metagross')).toBe(true);
      expect(isMetaRelevantPokemon('Caterpie')).toBe(false);
      expect(isMetaRelevantPokemon('')).toBe(false);

      expect(translateHabitatName('meadow')).toEqual({ cs: 'Louka (Meadow)', en: 'Meadow' });
      expect(translateHabitatName('ocean')).toEqual({ cs: 'Voda / Pláž (Water/Beach)', en: 'Ocean' });
      expect(translateHabitatName('custom biome')).toEqual({ cs: 'custom biome', en: 'Custom biome' });
    });

    it('extracts deduplicated spawns with shiny and habitat metadata', () => {
      const $ = cheerio.load(`
        <div>
          <h2>Habitat: Forest</h2>
          <ul class="pkmn-list-flex">
            <li class="pkmn-list-item">
              <span class="pkmn-list-img"><img src="https://example.com/beldum.png" /></span>
              <span class="pkmn-name">Beldum</span>
              <span class="shiny-icon"></span>
            </li>
            <li class="pkmn-list-item">
              <span class="pkmn-name">Beldum ✨</span>
            </li>
            <li class="pkmn-list-item">
              <span class="pkmn-name">Wild Pokémon Habitats</span>
            </li>
          </ul>
          <h2>Wild Encounters</h2>
          <ul>
            <li>Caterpie ✨</li>
          </ul>
        </div>
      `);

      const sections = classifyDocumentSections($);
      const spawns = parseSpawnsFromSections(sections, $);

      expect(spawns).toHaveLength(2);
      expect(spawns[0]).toEqual({
        name: 'Beldum',
        image: 'https://example.com/beldum.png',
        isShinyAvailable: true,
        isHighPriority: true,
        habitat: { cs: 'Les (Forest)', en: 'Forest' },
      });
      expect(spawns[1]).toEqual({
        name: 'Caterpie',
        image: '',
        isShinyAvailable: true,
        isHighPriority: false,
        habitat: undefined,
      });
    });
  });

  describe('moveParser', () => {
    it('extracts evolve and knows featured attacks with deduplication', () => {
      const $ = cheerio.load(`
        <div>
          <h2>Featured Attacks</h2>
          <p>Evolve Metang during the event to get a Metagross that knows the Charged Attack Meteor Mash.</p>
          <p>Evolve Metang during the event to get a Metagross that knows the Charged Attack Meteor Mash.</p>
          <p>Rayquaza caught during the event will know the Featured Attack Breaking Swipe.</p>
        </div>
      `);

      const sections = classifyDocumentSections($);
      const attacks = parseFeaturedAttacksFromSections(sections, $, text => `CS:${text}`);

      expect(attacks).toHaveLength(2);
      expect(attacks[0]).toMatchObject({
        pokemonName: 'Metagross',
        moveName: 'Meteor Mash',
        isEliteMove: true,
      });
      expect(attacks[0].description?.cs).toContain('CS:Evolve Metang');
      expect(attacks[1]).toMatchObject({
        pokemonName: 'Rayquaza',
        moveName: 'Breaking Swipe',
        isEliteMove: true,
      });
    });
  });

  describe('rocketParser', () => {
    it('extracts Frustration TM removal, balloon frequency, and Shadow debuts', () => {
      const $ = cheerio.load(`
        <div>
          <h2>Event Bonuses</h2>
          <ul>
            <li>You can use a Charged TM to help a Shadow Pokémon forget the Charged Attack Frustration.</li>
            <li>Team GO Rocket balloons will appear every 2 hours.</li>
            <li>Save Shadow Dialga from Giovanni during this Takeover debut!</li>
          </ul>
        </div>
      `);

      const sections = classifyDocumentSections($);
      const result = parseRocketMechanicsFromSections(sections, $, t => `CS:${t}`);

      expect(result.bonuses).toHaveLength(2);
      expect(result.bonuses[0].icon).toBe('🟣');
      expect(result.bonuses[1].icon).toBe('🎈');
      expect(result.shadowDebuts).toHaveLength(1);
      expect(result.shadowDebuts[0].name).toBe('Shadow Dialga');
    });
  });

  describe('goPassParser', () => {
    it('extracts GO Pass milestones and rank tracks and returns undefined when absent', () => {
      const $empty = cheerio.load('<div><h2>Event Bonuses</h2><p>2x XP</p></div>');
      expect(parseGoPassFromSections(classifyDocumentSections($empty), $empty)).toBeUndefined();

      const $ = cheerio.load(`
        <div>
          <h2>GO Pass: December</h2>
          <ul>
            <li>GO Pass Deluxe unlocks extra rewards</li>
            <li>Rank 10 grants a Super Incubator</li>
          </ul>
          <table>
            <tr class="rank-row">
              <td class="rank-num">Rank 1</td>
              <td class="points">100 pts</td>
              <td class="free-reward"><span class="reward-name">1000 Stardust</span><img src="/dust.png" /></td>
              <td class="deluxe-reward"><span class="reward-name">Premium Pass</span><img src="/pass.png" /></td>
            </tr>
          </table>
        </div>
      `);

      const pass = parseGoPassFromSections(classifyDocumentSections($), $, t => `CS:${t}`);
      expect(pass?.milestones).toHaveLength(2);
      expect(pass?.milestones?.[0].icon).toBe('🎁');
      expect(pass?.milestones?.[1].icon).toBe('🥚');
      expect(pass?.ranks).toEqual([
        {
          rank: 1,
          pointsRequired: 100,
          freeReward: { name: '1000 Stardust', image: '/dust.png' },
          deluxeReward: { name: 'Premium Pass', image: '/pass.png' },
        },
      ]);
    });
  });

  describe('catchMasteryParser', () => {
    it('extracts featured Pokémon and throw bonuses for Catch Mastery events only', () => {
      const $ = cheerio.load('<div><h2>Event Bonuses</h2><p>Standard</p></div>');
      const sections = classifyDocumentSections($);

      expect(parseCatchMasteryFromSections(sections, $, 'Spring Event')).toBeUndefined();

      const mastery = parseCatchMasteryFromSections(sections, $, 'Phantump Catch Mastery');
      expect(mastery).toBeDefined();
      expect(mastery?.featuredPokemon).toBe('Phantump');
      expect(mastery?.shinyRateBoosted).toBe(true);
      expect(mastery?.throwBonuses).toHaveLength(3);
    });
  });

  describe('mechanicsParser', () => {
    it('extracts Mossy Lure and Pumpkaboo size variants for Harvest/Lure events only', () => {
      const $plain = cheerio.load('<div><h2>Event Bonuses</h2><p>2x XP</p></div>');
      expect(parseMechanicsFromSections(classifyDocumentSections($plain), $plain, 'Water Festival')).toBeUndefined();

      const $harvest = cheerio.load('<div><h2>Mossy Lure Modules</h2><p>Attract Applin</p></div>');
      const mechanics = parseMechanicsFromSections(classifyDocumentSections($harvest), $harvest, 'Harvest Festival');
      expect(mechanics?.lureMechanics?.lureType).toBe('mossy');
      expect(mechanics?.lureMechanics?.attractedPokemon).toContain('Applin');
      expect(mechanics?.sizeVariants?.find(v => v.isBestForShowcase)?.sizeCategory).toBe('Super Size');
    });
  });
});
