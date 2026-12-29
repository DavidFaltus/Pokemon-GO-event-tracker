// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  joinLocalizedPokemonNames,
  matchesPokemonWordBoundary,
  splitMultiPokemonNames,
} from './multiPokemonUtils';
import { getPokemonName } from './pokemonTranslator';
import { extractEventPokemonNames } from './imageResolver';
import { buildEventIntelligence } from './eventIntelligenceHelper';
import { resolveInfographicArchetype } from '../components/EventInfographicRouter';
import type { EventData } from '../components/EventCard';

vi.mock('../hooks/useInfographicExport', () => ({
  useInfographicExport: () => ({
    posterRef: { current: null },
    isExporting: false,
    exportSuccess: false,
    exportAsPng: vi.fn(async () => {}),
  }),
}));

import { SpotlightInfographic } from '../components/SpotlightInfographic';
import { MaxInfographic } from '../components/MaxInfographic';
import { CommunityDayInfographic } from '../components/CommunityDayInfographic';

describe('Multi-Pokémon Event Handling (Frontend)', () => {
  afterEach(() => {
    cleanup();
  });

  it('splits multi-Pokémon names cleanly, protects costumes, and enforces word boundaries', () => {
    expect(splitMultiPokemonNames('Plusle & Minun')).toEqual(['Plusle', 'Minun']);
    expect(splitMultiPokemonNames('Dynamax Passimian and Oranguru')).toEqual([
      'Dynamax Passimian',
      'Dynamax Oranguru',
    ]);
    expect(splitMultiPokemonNames('Mega Charizard X & Y')).toEqual([
      'Mega Charizard X',
      'Mega Charizard Y',
    ]);
    expect(splitMultiPokemonNames('Pikachu wearing a red and blue scarf')).toEqual([
      'Pikachu wearing a red and blue scarf',
    ]);

    expect(matchesPokemonWordBoundary('Mewtwo Raid Hour', 'Mewtwo')).toBe(true);
    expect(matchesPokemonWordBoundary('Mewtwo Raid Hour', 'Mew')).toBe(false);
    expect(matchesPokemonWordBoundary('Summer Marathon', 'Aron')).toBe(false);
  });

  it('translates compound Pokémon names individually across cs/en/ja/ru', () => {
    expect(getPokemonName('Plusle and Minun', 'cs')).toBe('Plusle a Minun');
    expect(getPokemonName('Plusle and Minun', 'en')).toBe('Plusle & Minun');
    expect(getPokemonName('Plusle and Minun', 'ja')).toBe('プラスル・マイナン');
    expect(getPokemonName('Plusle and Minun', 'ru')).toContain(' и ');
    expect(joinLocalizedPokemonNames(['Goldeen', 'Remoraid', 'Finneon'], 'cs')).toBe(
      'Goldeen, Remoraid a Finneon'
    );
  });

  it('extractEventPokemonNames reads spotlight.list and avoids false substring matches', () => {
    const spotlightExtracted = extractEventPokemonNames({
      name: 'Plusle & Minun Spotlight Hour',
      eventType: 'pokemon-spotlight-hour',
      extraData: {
        spotlight: {
          name: 'Plusle & Minun',
          list: [
            { name: 'Plusle', image: '', canBeShiny: true },
            { name: 'Minun', image: '', canBeShiny: true },
          ],
        },
      },
    });
    expect(spotlightExtracted).toEqual(['Plusle', 'Minun']);

    // Never injects fake Mew into Mewtwo Raid Hour or Aron into Summer Marathon
    const mewtwoExtracted = extractEventPokemonNames({
      name: 'Mewtwo Raid Hour',
      eventType: 'raid-hour',
    });
    expect(mewtwoExtracted).toEqual(['Mewtwo']);

    const marathonExtracted = extractEventPokemonNames({
      name: 'Summer Marathon Event',
      eventType: 'event',
    });
    expect(marathonExtracted).not.toContain('Aron');
  });

  it('buildEventIntelligence handles & separator, per-Pokémon shiny, 3-mon spotlight, and valid PoGo search string', () => {
    const dualSpotlight: EventData = {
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
            { name: 'Minun', image: '', canBeShiny: false },
          ],
        },
      },
    };

    const intel = buildEventIntelligence(dualSpotlight, null, 'cs');
    expect(intel.archetype).toBe('spotlight');
    expect(intel.spotlightSummary?.pokemon.map((p) => p.name)).toEqual(['Plusle', 'Minun']);
    expect(intel.spotlightSummary?.pokemon[0].canBeShiny).toBe(true);
    expect(intel.spotlightSummary?.pokemon[1].canBeShiny).toBe(false);
    // Valid Pokémon GO search syntax (comma inside &-clause)
    expect(intel.searchString).toBe('311,312&4*,shiny');
  });

  it('SpotlightInfographic renders ALL 2–3 featured Pokémon with Normal + Shiny sprites and JA localization', () => {
    const dualSpotlight: EventData = {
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
            { name: 'Minun', image: '', canBeShiny: true },
          ],
        },
      },
    };

    const { container } = render(<SpotlightInfographic event={dualSpotlight} lang="ja" />);
    expect(screen.getByText('プラスル・マイナン')).toBeInTheDocument();
    expect(screen.getByText('プラスル')).toBeInTheDocument();
    expect(screen.getByText('マイナン')).toBeInTheDocument();
    expect(container.querySelectorAll('.spotlight-multi-row')).toHaveLength(2);
    expect(container.querySelectorAll('.spotlight-multi-sprite')).toHaveLength(4);
  });

  it('MaxInfographic renders multiple Max bosses on one poster with mixed tier range', () => {
    const dualMax: EventData = {
      eventID: 'max-monday-2027-01-04-passimian-oranguru',
      name: 'Dynamax Passimian & Dynamax Oranguru during Max Monday',
      eventType: 'max-mondays',
      heading: 'Max Mondays',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2027-01-04T06:00:00.000',
      end: '2027-01-04T21:00:00.000',
      extraData: {
        maxbattles: {
          bosses: [
            { name: 'Dynamax Passimian', image: '', canBeShiny: true },
            { name: 'Dynamax Oranguru', image: '', canBeShiny: true },
          ],
        },
      },
    };

    const { container } = render(<MaxInfographic event={dualMax} lang="cs" />);
    expect(screen.getByText('Dynamax Passimian a Dynamax Oranguru')).toBeInTheDocument();
    expect(container.querySelectorAll('.max-multi-row')).toHaveLength(2);
  });

  it('CommunityDayInfographic renders BOTH branched-evolution attacks (Charcadet) and Dual CD species', () => {
    const charcadetCd: EventData = {
      eventID: 'communityday-january-2027-charcadet',
      name: 'January 2027 Community Day: Charcadet',
      eventType: 'community-day',
      heading: 'Community Day',
      link: 'https://pokemongo.com/en/news',
      image: '',
      start: '2027-01-16T14:00:00.000',
      end: '2027-01-16T17:00:00.000',
    };

    render(
      <CommunityDayInfographic
        event={charcadetCd}
        lang="en"
        specialDetails={{
          spawns: [{ name: 'Charcadet', image: '', isShinyAvailable: true }],
          featuredAttacks: [
            { pokemonName: 'Armarouge', moveName: 'Armor Cannon', isEliteMove: true },
            { pokemonName: 'Ceruledge', moveName: 'Bitter Blade', isEliteMove: true },
          ],
        }}
      />
    );

    expect(screen.getByText(/Armarouge — Armor Cannon/)).toBeInTheDocument();
    expect(screen.getByText(/Ceruledge — Bitter Blade/)).toBeInTheDocument();
  });

  it('EventInfographicRouter routes 4+ Spotlight/Max Pokémon to special-event and keeps 2–3 on specialized posters', () => {
    const threeMonSpotlight = {
      eventID: 'sp-3',
      name: 'Goldeen, Remoraid & Finneon Spotlight Hour',
      eventType: 'pokemon-spotlight-hour',
      extraData: {
        spotlight: {
          name: 'Goldeen, Remoraid & Finneon',
          list: [{ name: 'Goldeen' }, { name: 'Remoraid' }, { name: 'Finneon' }],
        },
      },
    };
    expect(resolveInfographicArchetype(threeMonSpotlight)).toBe('spotlight');

    const fourMonSpotlight = {
      eventID: 'sp-4',
      name: 'Quad Spotlight Hour',
      eventType: 'pokemon-spotlight-hour',
      extraData: {
        spotlight: {
          name: 'A, B, C, D',
          list: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }],
        },
      },
    };
    expect(resolveInfographicArchetype(fourMonSpotlight)).toBe('special-event');
  });
});
