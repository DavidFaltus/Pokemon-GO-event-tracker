import { describe, it, expect, vi, afterEach } from 'vitest';
import axios from 'axios';
import {
  extractPokemonNamesFromText,
  populateSpecialEventDetailsImages,
  resolveCleanPokemonSprite
} from './pokemonStatsEngine';
import { resolvePokeApiId } from '../assets/assetResolver';
import {
  buildSynthesizedEventDetails,
  isClobberedSynthesizedDetails,
  isSynthesizedScheduleEventId,
  mergeEventDetails,
  scrapeEventDetails
} from '../scraper';
import type { EventData, SpecialEventDetails } from '../types';

describe('Form-Aware Pokémon Artwork & Synthesized Event Details', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves form-aware PokeAPI IDs for regional, Mega, Therian, Gigantamax, and costume names', () => {
    expect(resolvePokeApiId('Alolan Exeggutor')).toBe(10114);
    expect(resolvePokeApiId('Alolan Vulpix')).toBe(10103);
    expect(resolvePokeApiId('Alolan Diglett')).toBe(10105);
    expect(resolvePokeApiId('Paldean Wooper wearing holiday attire')).toBe(10253);
    expect(resolvePokeApiId('Mega Slowbro')).toBe(10071);
    expect(resolvePokeApiId('Mega Gengar')).toBe(10038);
    expect(resolvePokeApiId('Tornadus (Therian Forme)')).toBe(10019);
    expect(resolvePokeApiId('Gigantamax Inteleon')).toBe(10211);
    expect(resolvePokeApiId('Mega Clefable')).toBe(10278);
    expect(resolvePokeApiId('Mega Skarmory')).toBe(10284);
    expect(resolvePokeApiId('Mega Falinks')).toBe(10303);

    // Unmapped Legends Z-A Mega safely falls back to base species
    expect(resolvePokeApiId('Mega Dragonite')).toBe(149);

    // Costume & prefix variants resolve cleanly to base species
    expect(resolvePokeApiId('Clone Charizard')).toBe(6);
    expect(resolvePokeApiId('Armored Mewtwo')).toBe(150);
    expect(resolvePokeApiId('Female Frillish')).toBe(592);
    expect(resolvePokeApiId('Male Frillish')).toBe(592);
    expect(resolvePokeApiId('Delibird wearing a holiday ribbon')).toBe(225);
  });

  it('resolves form-aware normal artwork URLs and descriptive research encounter rewards', () => {
    expect(resolveCleanPokemonSprite('Mega Slowbro')).toContain('/official-artwork/10071.png');
    expect(resolveCleanPokemonSprite('Alolan Exeggutor')).toContain('/official-artwork/10114.png');
    expect(resolveCleanPokemonSprite('Gigantamax Inteleon')).toContain('/official-artwork/10211.png');
    expect(resolveCleanPokemonSprite('Premium Battle Pass, Metagross encounter')).toContain(
      '/official-artwork/376.png'
    );
    expect(resolveCleanPokemonSprite('Rare Candy')).toBe('/images/items/rare-candy.svg');
    expect(resolveCleanPokemonSprite('Super Incubator')).toBe('/images/items/super-incubator.svg');
    expect(resolveCleanPokemonSprite('Star Piece')).toBe('/images/items/star-piece.svg');
    expect(resolveCleanPokemonSprite('Premium Battle Pass')).toBe('/images/items/premium-battle-pass.svg');
    expect(resolveCleanPokemonSprite('Candy XL')).toBe('/images/items/candy-xl.svg');
  });

  it('populates images across raids, spawns, debuts, eggs, and research with non-shiny default artwork', async () => {
    const raw: SpecialEventDetails = {
      eventID: 'test-event-2026',
      spawns: [
        { name: 'Alolan Exeggutor', image: '', isShinyAvailable: true, isHighPriority: false }
      ],
      debuts: [
        {
          name: 'Mega Clefable',
          image: '',
          description: { cs: 'Debut', en: 'Debut' }
        }
      ],
      raids: [
        {
          tier: '1',
          list: [
            { name: 'Alolan Diglett', image: '', canBeShiny: true },
            { name: 'Clone Pikachu', image: '', canBeShiny: false }
          ]
        },
        {
          tier: '5',
          list: [{ name: 'Armored Mewtwo', image: '', canBeShiny: false }]
        }
      ],
      eggs: [
        {
          distance: '7 km',
          contents: [{ name: 'Paldean Wooper wearing holiday attire', image: '', isShinyAvailable: true }]
        }
      ],
      research: [
        {
          task: { cs: 'Úkol', en: 'Task' },
          reward: 'Premium Battle Pass, Metagross encounter',
          image: '',
          isShinyAvailable: true
        }
      ]
    };

    const populated = populateSpecialEventDetailsImages(raw);
    expect(populated.spawns?.[0].image).toContain('/official-artwork/10114.png');
    expect(populated.spawns?.[0].image).not.toContain('/shiny/');
    expect(populated.debuts?.[0].image).toContain('/official-artwork/10278.png');
    expect(populated.raids?.[0].list[0].image).toContain('/official-artwork/10105.png');
    expect(populated.raids?.[0].list[1].image).toContain('/official-artwork/25.png');
    expect(populated.raids?.[1].list[0].image).toContain('/official-artwork/150.png');
    expect(populated.eggs?.[0].contents[0].image).toContain('/official-artwork/10253.png');
    expect(populated.eggs?.[0].contents[0].image).not.toContain('/shiny/');
    expect(populated.research?.[0].image).toContain('/official-artwork/376.png');

    // mergeEventDetails must also populate raids[].list[].image
    const merged = await mergeEventDetails('test-event-2026', raw, null);
    expect(merged.raids?.[0].list[0].image).toContain('/official-artwork/10105.png');
    expect(merged.raids?.[1].list[0].image).toContain('/official-artwork/150.png');
  });

  it('synthesizes clean SpecialEventDetails for schedule cards and never fetches parent monthly overview articles', async () => {
    expect(isSynthesizedScheduleEventId('spotlight-2026-12-03-wimpod')).toBe(true);
    expect(isSynthesizedScheduleEventId('raid-rotation-mega-2026-12-02-mega-slowbro')).toBe(true);
    expect(isSynthesizedScheduleEventId('monthly-event-2026-12-11-minior-shower')).toBe(true);
    expect(isSynthesizedScheduleEventId('tropical-paradise-2026')).toBe(false);

    expect(
      isClobberedSynthesizedDetails('spotlight-2026-12-03-wimpod', {
        eventID: 'spotlight-2026-12-03-wimpod',
        localizedName: {
          cs: 'December 2026 Content Update',
          en: 'December 2026 Content Update',
          ja: 'December 2026 Content Update',
          ru: 'December 2026 Content Update'
        }
      })
    ).toBe(true);

    const raidEvent: EventData = {
      eventID: 'raid-rotation-mega-2026-12-02-mega-slowbro',
      name: 'Mega Slowbro in Mega Raids',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news/monthly-content-update-dec2026',
      image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10071.png',
      start: '2026-12-02T06:00:00.000',
      end: '2026-12-08T22:00:00.000',
      localizedName: {
        cs: 'Mega Slowbro v Mega Raidech',
        en: 'Mega Slowbro in Mega Raids',
        ja: 'メガレイド：Mega Slowbro',
        ru: 'Mega Slowbro в Мега-рейдах'
      },
      localizedBonuses: {
        cs: ['Aktivní rotace: Mega Slowbro'],
        en: ['Active rotation: Mega Slowbro'],
        ja: ['登場ボス：Mega Slowbro'],
        ru: ['Активная ротация: Mega Slowbro']
      },
      extraData: {
        raidbattles: {
          bosses: [{ name: 'Mega Slowbro', image: '', canBeShiny: true }]
        }
      }
    };

    const synth = buildSynthesizedEventDetails(raidEvent);
    expect(synth.localizedName?.en).toBe('Mega Slowbro in Mega Raids');
    expect(synth.raids?.[0].tier).toBe('mega');
    expect(synth.raids?.[0].list[0].image).toContain('/official-artwork/10071.png');
    expect(synth.bonuses?.length).toBe(1);

    // Title-extracted Pokémon for monthly teaser event
    const teaserNames = extractPokemonNamesFromText('Minior Shower');
    expect(teaserNames).toContain('Minior');

    // scrapeEventDetails must short-circuit synthesized IDs with zero HTTP calls
    const axiosSpy = vi.spyOn(axios, 'get');
    const scraped = await scrapeEventDetails(
      'spotlight-2026-12-03-wimpod',
      'https://pokemongo.com/en/news/monthly-content-update-dec2026',
      'Wimpod Spotlight Hour',
      true
    );
    expect(axiosSpy).not.toHaveBeenCalled();
    expect(scraped?.localizedName?.en).not.toContain('Content Update');
    expect(scraped?.spawns?.[0]?.name).toBe('Wimpod');
    expect(scraped?.spawns?.[0]?.image).toContain('/official-artwork/767.png');
  });
});
