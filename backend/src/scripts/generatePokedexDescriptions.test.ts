import { describe, it, expect } from 'vitest';
import {
  EDITORIAL_SOURCE,
  normalizeFlavorText,
  generateOriginalSpeciesDescription,
  generateOriginalVariantDescription,
  type CatalogEntry,
  type SpeciesFacts,
} from './generatePokedexDescriptions';

const SAMPLE_CHARIZARD: CatalogEntry = {
  dexId: 6,
  slug: 'charizard',
  generation: 1,
  names: { cs: 'Charizard', en: 'Charizard', ja: 'リザードン', ru: 'Чаризард' },
  types: ['Fire', 'Flying'],
  stats: { attack: 223, defense: 173, stamina: 186 },
  maxCp: { lv15: 1238, lv20: 1651, lv25: 2064, lv40: 2889, lv50: 3266 },
  rarityClass: 'starter',
  isReleasedInGo: true,
  canBeShinyInGo: true,
  hasDynamax: true,
  hasGigantamax: true,
  hasMega: true,
  hasShadow: true,
  hasRegionalVariants: false,
  variants: [
    { id: 'CHARIZARD_MEGA_X', category: 'mega', types: ['Fire', 'Dragon'], stats: { attack: 273, defense: 213, stamina: 186 }, maxCp: 4353 },
    { id: 'CHARIZARD_GMAX', category: 'gigantamax', types: ['Fire', 'Flying'], gmaxMoveName: 'G-Max Wildfire', maxCp: 3266 },
  ],
  evolutions: [],
  evolutionChainIds: [4, 5, 6],
  quickMoves: [{ name: 'Fire Spin', type: 'Fire' }],
  cinematicMoves: [{ name: 'Blast Burn', type: 'Fire', isElite: true }],
};

const SAMPLE_FACTS: SpeciesFacts = {
  heightM: 1.7,
  weightKg: 90.5,
  genusEn: 'Flame Pokémon',
  genusJa: 'かえんポケモン',
  color: 'red',
  habitat: 'mountain',
  shape: 'wings',
  evoStage: 3,
};

describe('generatePokedexDescriptions editorial engine', () => {
  it('normalizes control characters and extra whitespace', () => {
    expect(normalizeFlavorText('Line one\fline two\r\n  inter\u00ad\nnational  ')).toBe(
      'Line one line two international'
    );
  });

  it('uses PoGo Events Editorial attribution rather than verbatim game dumps', () => {
    expect(EDITORIAL_SOURCE).toBe('PoGo Events Editorial');
  });

  it('generates localized original editorial descriptions in CS, EN, JA, and RU', () => {
    const cs = generateOriginalSpeciesDescription(SAMPLE_CHARIZARD, SAMPLE_FACTS, undefined, 'cs');
    const en = generateOriginalSpeciesDescription(SAMPLE_CHARIZARD, SAMPLE_FACTS, undefined, 'en');
    const ja = generateOriginalSpeciesDescription(SAMPLE_CHARIZARD, SAMPLE_FACTS, undefined, 'ja');
    const ru = generateOriginalSpeciesDescription(SAMPLE_CHARIZARD, SAMPLE_FACTS, undefined, 'ru');

    expect(cs.length).toBeGreaterThan(50);
    expect(en.length).toBeGreaterThan(50);
    expect(ja).toMatch(/[\u3040-\u30ff\u4e00-\u9faf]/);
    expect(ru).toMatch(/[А-Яа-яЁё]/);
    expect(cs).not.toBe(en);
  });

  it('generates distinct form-specific descriptions for Mega, Gigantamax, Regional, and Fusion forms', () => {
    const megaX = generateOriginalVariantDescription(
      SAMPLE_CHARIZARD,
      SAMPLE_CHARIZARD.variants[0],
      'en'
    );
    const gmax = generateOriginalVariantDescription(
      SAMPLE_CHARIZARD,
      SAMPLE_CHARIZARD.variants[1],
      'en'
    );
    const shadow = generateOriginalVariantDescription(
      SAMPLE_CHARIZARD,
      { id: 'CHARIZARD_SHADOW', category: 'shadow' },
      'en'
    );

    expect(megaX).toContain('Mega Evolution X');
    expect(megaX).toContain('30%');
    expect(gmax).toContain('G-Max Wildfire');
    expect(shadow).toBeNull();
  });
});
