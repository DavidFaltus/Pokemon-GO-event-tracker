import { describe, it, expect } from 'vitest';
import * as cheerio from 'cheerio';
import {
  formatLocalizedPokemonList,
  normalizeMultiPokemonEntries,
  splitMultiPokemonNames
} from './multiPokemonUtils';
import {
  parseMonthlyScheduleTextDeterministic,
  synthesizeRecurringScheduleEvents
} from './scheduleExpander';
import {
  normalizeSpecialEventDetailsQuality,
  syncEventQualityAndMaxBattles
} from './eventDataNormalization';
import { sanitizeEventForPublic } from '../services/rotationManagerService';
import { parseCatchMasteryFromSections } from '../parsers/catchMasteryParser';
import { generateSingleEventMarkdown } from '../agent/markdownGenerator';
import {
  extractFeaturedSprites,
  generateSocialCopyBundle,
  localizePokemonName
} from '../services/socialCopyService';
import type { EventData, SpecialEventDetails } from '../types';

describe('Multi-Pokémon Event Processing (Backend)', () => {
  describe('splitMultiPokemonNames & localization', () => {
    it('splits standard delimiters (and, &, comma, slash, plus, cs/ru/ja conjunctions)', () => {
      expect(splitMultiPokemonNames('Plusle and Minun')).toEqual(['Plusle', 'Minun']);
      expect(splitMultiPokemonNames('Plusle & Minun')).toEqual(['Plusle', 'Minun']);
      expect(splitMultiPokemonNames('Goldeen, Remoraid, Finneon')).toEqual([
        'Goldeen',
        'Remoraid',
        'Finneon'
      ]);
      expect(splitMultiPokemonNames('Volbeat / Illumise')).toEqual(['Volbeat', 'Illumise']);
      expect(splitMultiPokemonNames('Solrock + Lunatone')).toEqual(['Solrock', 'Lunatone']);
      expect(splitMultiPokemonNames('Plusle a Minun')).toEqual(['Plusle', 'Minun']);
    });

    it('inherits shared status prefixes and expands Mega X & Y variants', () => {
      expect(splitMultiPokemonNames('Dynamax Passimian and Oranguru')).toEqual([
        'Dynamax Passimian',
        'Dynamax Oranguru'
      ]);
      expect(splitMultiPokemonNames('Shadow Articuno, Zapdos, and Moltres')).toEqual([
        'Shadow Articuno',
        'Shadow Zapdos',
        'Shadow Moltres'
      ]);
      expect(splitMultiPokemonNames('Mega Charizard X & Y')).toEqual([
        'Mega Charizard X',
        'Mega Charizard Y'
      ]);
      // Does NOT overwrite an explicit different prefix
      expect(splitMultiPokemonNames('Dynamax Machop and Gigantamax Snorlax')).toEqual([
        'Dynamax Machop',
        'Gigantamax Snorlax'
      ]);
    });

    it('protects costume descriptions, parenthesized forms, and multi-word species', () => {
      expect(splitMultiPokemonNames('Pikachu wearing a red and blue scarf')).toEqual([
        'Pikachu wearing a red and blue scarf'
      ]);
      expect(splitMultiPokemonNames('Mr. Mime & Ho-Oh')).toEqual(['Mr. Mime', 'Ho-Oh']);
      expect(
        splitMultiPokemonNames('Tornadus (Therian Forme) & Thundurus (Therian Forme)')
      ).toEqual(['Tornadus (Therian Forme)', 'Thundurus (Therian Forme)']);
      expect(splitMultiPokemonNames('Unannounced')).toEqual([]);
    });

    it('localizes compound Pokémon names cleanly across cs/en/ja/ru', () => {
      expect(formatLocalizedPokemonList('Plusle and Minun', 'cs')).toBe('Plusle a Minun');
      expect(formatLocalizedPokemonList('Plusle and Minun', 'en')).toBe('Plusle & Minun');
      expect(formatLocalizedPokemonList('Plusle and Minun', 'ja')).toBe('プラスル・マイナン');
      expect(formatLocalizedPokemonList('Plusle and Minun', 'ru')).toContain(' и ');
      expect(formatLocalizedPokemonList('Goldeen, Remoraid, Finneon', 'cs')).toBe(
        'Goldeen, Remoraid a Finneon'
      );
      expect(formatLocalizedPokemonList('Goldeen, Remoraid, Finneon', 'ja')).toBe(
        'トサキント・テッポウオ・ケイコウオ'
      );
    });

    it('preserves per-Pokémon canBeShiny in normalizeMultiPokemonEntries', () => {
      const entries = normalizeMultiPokemonEntries([
        { name: 'Plusle', canBeShiny: true },
        { name: 'Minun', canBeShiny: false }
      ]);
      expect(entries).toEqual([
        { name: 'Plusle', canBeShiny: true },
        { name: 'Minun', canBeShiny: false }
      ]);
    });
  });

  describe('scheduleExpander recurring synthesis & parser', () => {
    it('synthesizes dual Spotlight Hour with spotlight.list[], per-Pokémon shiny, 4-lang titles, and clean Czech weekday', () => {
      const events = synthesizeRecurringScheduleEvents({
        spotlightHours: [
          {
            date: '2026-12-31',
            pokemon: 'Plusle and Minun',
            pokemons: [
              { name: 'Plusle', canBeShiny: true },
              { name: 'Minun', canBeShiny: false }
            ],
            bonusEn: '2x Catch Candy',
            canBeShiny: true
          }
        ],
        raidHours: [],
        maxMondays: [
          {
            date: '2027-01-04',
            pokemon: 'Dynamax Passimian and Oranguru',
            canBeShiny: true
          }
        ],
        raidRotations: []
      });

      const spotlight = events.find(e => e.eventType === 'pokemon-spotlight-hour')!;
      expect(spotlight.eventID).toBe('spotlight-2026-12-31-plusle-and-minun');
      expect(spotlight.image).toContain('/311.png');
      expect(spotlight.extraData?.spotlight?.image).toContain('/311.png');
      expect(spotlight.extraData?.spotlight?.list).toHaveLength(2);
      expect(spotlight.extraData?.spotlight?.list?.[0]).toMatchObject({
        name: 'Plusle',
        canBeShiny: true
      });
      expect(spotlight.extraData?.spotlight?.list?.[1]).toMatchObject({
        name: 'Minun',
        canBeShiny: false
      });
      expect(spotlight.extraData?.spotlight?.list?.[1].image).toContain('/312.png');
      expect(spotlight.localizedName?.cs).toBe('Spotlight Hour: Plusle a Minun');
      expect(spotlight.localizedName?.ja).toBe('スポットライトアワー：プラスル・マイナン');
      expect(spotlight.editorialSummary?.cs).not.toContain('[object Object]');
      expect(spotlight.editorialSummary?.cs).toMatch(/^Čtvrteční Pokémon Spotlight Hour/);

      const maxMon = events.find(e => e.eventType === 'max-mondays')!;
      expect(maxMon.extraData?.maxbattles?.bosses).toHaveLength(2);
      expect(maxMon.extraData?.maxbattles?.bosses?.map(b => b.name)).toEqual([
        'Dynamax Passimian',
        'Dynamax Oranguru'
      ]);
    });

    it('parses & separator in deterministic monthly schedule text', () => {
      const parsed = parseMonthlyScheduleTextDeterministic(
        `
        Spotlight Hours
        December 31: Plusle & Minun (2x Catch Candy)
        Raid Hours
        December 30: Tornadus & Thundurus
        Max Mondays
        January 4: Dynamax Passimian & Oranguru
        `,
        2026
      );

      expect(parsed.spotlightHours[0].pokemons?.map(p => (typeof p === 'string' ? p : p.name))).toEqual([
        'Plusle',
        'Minun'
      ]);
      expect(parsed.raidHours[0].bosses).toEqual(['Tornadus', 'Thundurus']);
      expect(parsed.maxMondays[0].pokemons?.map(p => (typeof p === 'string' ? p : p.name))).toEqual([
        'Dynamax Passimian',
        'Dynamax Oranguru'
      ]);
    });
  });

  describe('Backfill normalization & sanitizer (fixes live cached corruption)', () => {
    it('repairs corrupted Minun spotlight.image, [object Object] CS summary, and backfills spotlight.list[]', () => {
      const staleCachedEvent: EventData = {
        eventID: 'spotlight-2026-12-31-plusle-and-minun',
        name: 'Plusle and Minun Spotlight Hour',
        eventType: 'pokemon-spotlight-hour',
        heading: 'Pokémon Spotlight Hour',
        link: 'https://pokemongo.com/en/news',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/311.png',
        start: '2026-12-31T18:00:00.000',
        end: '2026-12-31T19:00:00.000',
        localizedName: {
          cs: 'Spotlight Hour: Plusle and Minun',
          en: 'Plusle and Minun Spotlight Hour',
          ja: 'スポットライトアワー：Plusle and Minun',
          ru: 'Час спавна: Plusle and Minun'
        },
        editorialSummary: {
          cs: '[object Object] Pokémon Spotlight Hour (2026-12-31, 18:00–19:00) výrazně navyšuje výskyt Plusle and Minun.',
          en: 'Thursday Spotlight Hour',
          ja: '木曜日のスポットライトアワー',
          ru: 'Час спавна'
        },
        extraData: {
          spotlight: {
            name: 'Plusle and Minun',
            image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/312.png',
            canBeShiny: true,
            bonus: '2× Catch Candy'
          }
        }
      };

      const sanitized = sanitizeEventForPublic(staleCachedEvent);
      expect(sanitized.extraData?.spotlight?.image).toContain('/311.png');
      expect(sanitized.extraData?.spotlight?.list?.map(x => x.name)).toEqual(['Plusle', 'Minun']);

      const normalized = syncEventQualityAndMaxBattles(sanitized);
      expect(normalized.editorialSummary?.cs).not.toContain('[object Object]');
      expect(normalized.editorialSummary?.cs).toContain('Čtvrteční Pokémon Spotlight Hour');
      expect(normalized.localizedName?.cs).toBe('Spotlight Hour: Plusle a Minun');
      expect(normalized.localizedName?.ja).toBe('スポットライトアワー：プラスル・マイナン');
      expect(normalized.extraData?.summaryPreview?.featuredPokemon.map(p => p.name)).toEqual([
        'Plusle',
        'Minun'
      ]);
    });

    it('expands compound spawns/goPass/catchMastery in normalizeSpecialEventDetailsQuality', () => {
      const details: SpecialEventDetails = {
        eventID: 'test-multi-details',
        spawns: [{ name: 'Volbeat & Illumise', image: '', isShinyAvailable: true, isHighPriority: true }],
        goPass: { featuredEncounter: 'Reshiram & Zekrom', canBeShiny: true },
        catchMastery: { featuredPokemon: 'Archen, Omanyte, and Kabuto', shinyRateBoosted: true }
      };
      const out = normalizeSpecialEventDetailsQuality(details);
      expect(out.spawns?.map(s => s.name)).toEqual(['Volbeat', 'Illumise']);
      expect(out.goPass?.featuredEncounters?.map(e => e.name)).toEqual(['Reshiram', 'Zekrom']);
      expect(out.catchMastery?.featuredPokemonList).toEqual(['Archen', 'Omanyte', 'Kabuto']);
    });
  });

  describe('Catch Mastery parser, Agent Markdown & Social Copy', () => {
    it('parses multi-Pokémon Catch Mastery titles', () => {
      const $ = cheerio.load('<div></div>');
      const res = parseCatchMasteryFromSections([], $, 'Archen & Omanyte Catch Mastery');
      expect(res?.featuredPokemonList).toEqual(['Archen', 'Omanyte']);
    });

    it('includes Spotlight list, Bosses, Debuts, and Featured Attacks in single-event Agent Markdown', () => {
      const ev: EventData = {
        eventID: 'spotlight-2026-12-31-plusle-and-minun',
        name: 'Plusle & Minun Spotlight Hour',
        eventType: 'pokemon-spotlight-hour',
        heading: 'Pokémon Spotlight Hour',
        link: 'https://pokemongo.com/en/news',
        image: '',
        start: '2026-12-31T18:00:00.000',
        end: '2026-12-31T19:00:00.000',
        extraData: {
          spotlight: {
            name: 'Plusle & Minun',
            image: '',
            canBeShiny: true,
            bonus: '2× Catch Candy',
            list: [
              { name: 'Plusle', image: '', canBeShiny: true },
              { name: 'Minun', image: '', canBeShiny: true }
            ]
          }
        }
      };

      const mdJa = generateSingleEventMarkdown(ev, null, 'ja');
      expect(mdJa).toContain('プラスル');
      expect(mdJa).toContain('マイナン');
    });

    it('localizes compound names, extracts multi-sprites, and preserves plural grammar & branched CD moves in socialCopyService', async () => {
      expect(localizePokemonName('Plusle and Minun', 'ja')).toBe('プラスル・マイナン');

      const spotlightEvent: EventData = {
        eventID: 'spotlight-2026-12-31-plusle-and-minun',
        name: 'Plusle & Minun Spotlight Hour',
        eventType: 'pokemon-spotlight-hour',
        heading: 'Pokémon Spotlight Hour',
        link: 'https://pokemongo.com/en/news',
        image: '',
        start: '2026-12-31T18:00:00.000',
        end: '2026-12-31T19:00:00.000',
        extraData: {
          spotlight: {
            name: 'Plusle & Minun',
            image: '',
            canBeShiny: true,
            bonus: '2× Catch Candy',
            list: [
              { name: 'Plusle', image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/311.png', canBeShiny: true },
              { name: 'Minun', image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/312.png', canBeShiny: true }
            ]
          }
        }
      };

      const spritesEn = extractFeaturedSprites(spotlightEvent, undefined, 'en');
      expect(spritesEn.map(s => s.dexId)).toEqual([311, 312]);

      const bundleEn = await generateSocialCopyBundle(
        spotlightEvent,
        undefined,
        'tiktok_en',
        'pre_event',
        { disableGemini: true }
      );
      const scene2 = bundleEn.videoScenes?.find(s => s.id === 'scene2');
      expect(scene2?.voiceover).toContain('are also available');

      // Branched-evolution Community Day (Charcadet -> Armarouge + Ceruledge)
      const cdEvent: EventData = {
        eventID: 'communityday-january-2027-charcadet',
        name: 'Charcadet Community Day',
        eventType: 'community-day',
        heading: 'Community Day',
        link: 'https://pokemongo.com/en/news',
        image: '',
        start: '2027-01-16T14:00:00.000',
        end: '2027-01-16T17:00:00.000'
      };
      const cdBundle = await generateSocialCopyBundle(
        cdEvent,
        {
          spawns: [{ name: 'Charcadet', image: '', isShinyAvailable: true }],
          featuredAttacks: [
            { pokemonName: 'Armarouge', moveName: 'Armor Cannon', isEliteMove: true },
            { pokemonName: 'Ceruledge', moveName: 'Bitter Blade', isEliteMove: true }
          ]
        },
        'tiktok_en',
        'pre_event',
        { disableGemini: true }
      );
      const cdScene2 = cdBundle.videoScenes?.find(s => s.id === 'scene2');
      expect(cdScene2?.voiceover).toContain('Armor Cannon');
      expect(cdScene2?.voiceover).toContain('Bitter Blade');
    });
  });
});
