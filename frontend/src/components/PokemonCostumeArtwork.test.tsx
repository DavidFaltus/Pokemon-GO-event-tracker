// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { PokemonCostumeArtwork } from './PokemonCostumeArtwork';
import { setCustomCostumeOverrides, setPokemonIconOverrides } from '../utils/imageResolver';

describe('PokemonCostumeArtwork — 3-Tier Cascade', () => {
  afterEach(() => {
    cleanup();
    setCustomCostumeOverrides({});
    setPokemonIconOverrides({});
  });

  it('Tier 1 (Option B): renders custom uploaded costume photo directly with NO SVG overlay', () => {
    setCustomCostumeOverrides({
      '185:holiday-attire': {
        key: '185:holiday-attire',
        dexId: 185,
        costumeSlug: 'holiday-attire',
        label: 'Holiday Attire',
        imageUrl: 'https://cdn.pogoevents.app/costumes/185-holiday-attire.webp',
        shinyImageUrl: 'https://cdn.pogoevents.app/costumes/185-holiday-attire-shiny.webp',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    });

    const { container } = render(
      <PokemonCostumeArtwork
        name="Sudowoodo wearing holiday attire"
        dexId={185}
        costumeLabel="holiday attire"
        lang="cs"
      />
    );

    const wrap = container.querySelector('.pca-wrap');
    expect(wrap?.getAttribute('data-costume-tier')).toBe('custom');
    const img = container.querySelector('.pca-img') as HTMLImageElement;
    expect(img.src).toBe('https://cdn.pogoevents.app/costumes/185-holiday-attire.webp');
    expect(container.querySelector('.pca-overlay-badge')).toBeNull();
  });

  it('Tier 2 (Option A): renders PokeAPI mainline World Cap Pikachu directly with NO SVG overlay', () => {
    const { container } = render(
      <PokemonCostumeArtwork
        name="Pikachu wearing a World Cap"
        dexId={25}
        lang="en"
      />
    );

    const wrap = container.querySelector('.pca-wrap');
    expect(wrap?.getAttribute('data-costume-tier')).toBe('pokeapi');
    const img = container.querySelector('.pca-img') as HTMLImageElement;
    expect(img.src).toContain('/official-artwork/10160.png');
    expect(container.querySelector('.pca-overlay-badge')).toBeNull();
  });

  it('Tier 3 (Option C): renders base PokeAPI artwork + clean-room SVG overlay for GO-exclusive Holiday Sudowoodo', () => {
    const { container } = render(
      <PokemonCostumeArtwork
        name="Sudowoodo wearing holiday attire"
        dexId={185}
        costumeLabel="holiday attire"
        lang="cs"
      />
    );

    const wrap = container.querySelector('.pca-wrap');
    expect(wrap?.getAttribute('data-costume-tier')).toBe('overlay');
    const img = container.querySelector('.pca-img') as HTMLImageElement;
    expect(img.src).toContain('/official-artwork/185.png');
    const overlaySvg = container.querySelector('.pca-overlay-svg') as HTMLImageElement;
    expect(overlaySvg).not.toBeNull();
    expect(overlaySvg.getAttribute('src')).toBe('/images/costumes/holiday-hat.svg');
  });

  it('renders plain base artwork with NO overlay for non-costume Pokémon', () => {
    const { container } = render(
      <PokemonCostumeArtwork name="Charizard" dexId={6} lang="en" />
    );

    const wrap = container.querySelector('.pca-wrap');
    expect(wrap?.getAttribute('data-costume-tier')).toBe('base');
    expect(container.querySelector('.pca-overlay-badge')).toBeNull();
  });
});
