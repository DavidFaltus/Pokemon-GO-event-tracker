import { describe, it, expect, afterEach } from 'vitest';
import {
  getPokemonIconUrl,
  setPokemonIconOverrides,
  setCustomCostumeOverrides,
  hasVerifiedCostumeArtwork,
} from './imageResolver';

describe('imageResolver — Option A Mainline Costumes & Option B Override Precedence', () => {
  afterEach(() => {
    setPokemonIconOverrides({});
    setCustomCostumeOverrides({});
  });

  it('maps all 14 verified PokeAPI Pikachu Cosplay & Cap forms BEFORE stripping wearing/costume modifiers', () => {
    const cases: Array<[string, number]> = [
      ['Pikachu Rock Star', 10080],
      ['Pikachu Belle', 10081],
      ['Pikachu Pop Star', 10082],
      ['Pikachu Ph.D.', 10083],
      ['Pikachu Libre', 10084],
      ['Cosplay Pikachu', 10085],
      ['Pikachu wearing an Original Cap', 10094],
      ['Pikachu wearing a Hoenn Cap', 10095],
      ['Pikachu wearing a Sinnoh Cap', 10096],
      ['Pikachu wearing a Unova Cap', 10097],
      ['Pikachu wearing a Kalos Cap', 10098],
      ['Pikachu wearing an Alola Cap', 10099],
      ['Pikachu wearing a Partner Cap', 10148],
      ['Pikachu wearing a World Cap', 10160],
    ];

    for (const [name, expectedId] of cases) {
      expect(getPokemonIconUrl(name, false)).toContain(`/official-artwork/${expectedId}.png`);
      expect(getPokemonIconUrl(name, true)).toContain(`/official-artwork/shiny/${expectedId}.png`);
      expect(hasVerifiedCostumeArtwork(name)).toBe(true);
    }
  });

  it('maps Ash-Greninja, Starter Pikachu/Eevee, Spiky-eared Pichu, and all 9 Furfrou trims', () => {
    expect(getPokemonIconUrl('Ash-Greninja')).toContain('/official-artwork/10117.png');
    expect(getPokemonIconUrl('Starter Pikachu')).toContain('/official-artwork/10158.png');
    expect(getPokemonIconUrl('Starter Eevee')).toContain('/official-artwork/10159.png');
    expect(getPokemonIconUrl('Spiky-eared Pichu')).toContain('/official-artwork/172-spiky-eared.png');

    const trims = [
      'heart',
      'star',
      'diamond',
      'debutante',
      'matron',
      'dandy',
      'la-reine',
      'kabuki',
      'pharaoh',
    ];
    for (const trim of trims) {
      expect(getPokemonIconUrl(`furfrou-${trim}`)).toContain(`/official-artwork/676-${trim}.png`);
      expect(hasVerifiedCostumeArtwork(`furfrou-${trim}`)).toBe(true);
    }
  });

  it('prioritizes directKey costume override BEFORE cleanKey base species override', () => {
    setPokemonIconOverrides({
      sudowoodo: 'https://cdn.pogoevents.app/custom/sudowoodo-base.webp',
      'sudowoodo wearing holiday attire': 'https://cdn.pogoevents.app/custom/sudowoodo-holiday.webp',
    });

    expect(getPokemonIconUrl('Sudowoodo wearing holiday attire')).toBe(
      'https://cdn.pogoevents.app/custom/sudowoodo-holiday.webp'
    );
    expect(getPokemonIconUrl('Sudowoodo')).toBe(
      'https://cdn.pogoevents.app/custom/sudowoodo-base.webp'
    );
  });

  it('prioritizes Option B /api/costumes registry above PokeAPI fallback and marks verified artwork true', () => {
    expect(hasVerifiedCostumeArtwork('Charjabug wearing holiday attire', 737, 'holiday-attire')).toBe(false);

    setCustomCostumeOverrides({
      '737:holiday-attire': {
        key: '737:holiday-attire',
        dexId: 737,
        costumeSlug: 'holiday-attire',
        imageUrl: 'https://cdn.pogoevents.app/costumes/737-holiday-attire.webp',
        shinyImageUrl: 'https://cdn.pogoevents.app/costumes/737-holiday-attire-shiny.webp',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    });

    expect(hasVerifiedCostumeArtwork('Charjabug wearing holiday attire', 737, 'holiday-attire')).toBe(true);
    expect(getPokemonIconUrl('Charjabug wearing holiday attire', false)).toBe(
      'https://cdn.pogoevents.app/costumes/737-holiday-attire.webp'
    );
    expect(getPokemonIconUrl('Charjabug wearing holiday attire', true)).toBe(
      'https://cdn.pogoevents.app/costumes/737-holiday-attire-shiny.webp'
    );
  });
});
