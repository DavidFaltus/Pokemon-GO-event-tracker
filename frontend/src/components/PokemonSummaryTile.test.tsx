// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { PokemonSummaryTile } from './PokemonSummaryTile';

describe('PokemonSummaryTile', () => {
  afterEach(() => cleanup());

  it('renders spotlight variant with artwork, shiny SVG, NEW debut pill, form SVG, types, PvE/PvP badges, Hundo CP, and evo hint', () => {
    const { container } = render(
      <PokemonSummaryTile
        name="Paldean Wooper"
        image="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10253.png"
        isShinyAvailable={true}
        reasonTag="shiny-debut"
        source="wild"
        variant="spotlight"
        theme="poster"
        lang="en"
        meta={{
          dexId: 194,
          types: ['Poison', 'Ground'],
          formBadge: 'costume',
          isDebut: true,
          isShinyDebut: true,
          hundoCp: { l15: 275, l20: 367, l50: 725 },
          pvp: { league: 'GL', rank: 16, score: 92, evolvedFrom: 'Clodsire' },
        }}
      />
    );

    expect(screen.getByText('Paldean Wooper')).toBeInTheDocument();
    expect(screen.getByText('NEW')).toBeInTheDocument();
    expect(screen.getByText('COSTUME')).toBeInTheDocument();
    expect(screen.getByText('GL #16')).toBeInTheDocument();
    expect(screen.getByText('Shiny Debut')).toBeInTheDocument();
    expect(screen.getByText('→ Clodsire')).toBeInTheDocument();
    expect(container.querySelector('.pst-shiny-svg')?.getAttribute('src')).toBe('/images/items/shiny-sparkle.svg');
    expect(container.querySelectorAll('.pst-types svg').length).toBe(2);
  });

  it('renders shadow SVG form badge and Raid L20/L25 Hundo CP in compact web theme', () => {
    const { container } = render(
      <PokemonSummaryTile
        name="Shadow Dialga"
        isShinyAvailable={true}
        source="raid"
        cpContext="raid"
        variant="compact"
        theme="web"
        lang="cs"
        meta={{
          dexId: 483,
          types: ['Steel', 'Dragon'],
          formBadge: 'shadow',
          hundoCp: { l20: 2307, l25: 2884 },
          pve: { tier: 'S', type: 'Dragon', typeRank: 3 },
        }}
      />
    );

    expect(container.querySelector('.pst-theme-web')).not.toBeNull();
    expect(container.querySelector('.pst-form-svg')?.getAttribute('src')).toBe('/images/items/shadow-badge.svg');
    expect(screen.getByText('#3 Dragon')).toBeInTheDocument();
    expect(screen.getByText('2307/2884')).toBeInTheDocument();
  });

  it('renders specific localized costume label and clean-room SVG overlay for Holiday Sudowoodo', () => {
    const { container } = render(
      <PokemonSummaryTile
        name="Sudowoodo wearing holiday attire"
        isShinyAvailable={true}
        source="wild"
        variant="spotlight"
        theme="poster"
        lang="cs"
        meta={{
          dexId: 185,
          types: ['Rock'],
          formBadge: 'costume',
          costumeLabel: 'holiday attire',
        }}
      />
    );

    expect(screen.getByText('Vánoční')).toBeInTheDocument();
    expect(container.querySelector('.pca-overlay-svg')?.getAttribute('src')).toBe('/images/costumes/holiday-hat.svg');
  });
});
