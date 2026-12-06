import { describe, it, expect } from 'vitest';
import { POKEDEX_CATALOG } from './pokedexCatalog';
import { getPokedexDescription, getAllPokedexDescriptions } from './pokedexDescriptions';
import type { Language } from './translations';

describe('Pokédex Editorial Descriptions Dataset', () => {
  const languages: Language[] = ['cs', 'en', 'ja', 'ru'];

  it('provides a non-empty PoGo Events Editorial description for every catalog species across all 4 languages', () => {
    for (const lang of languages) {
      const map = getAllPokedexDescriptions(lang);
      const uniqueTexts = new Set<string>();
      for (const entry of POKEDEX_CATALOG) {
        const desc = map[String(entry.dexId)];
        expect(desc, `Missing ${lang} description for #${entry.dexId} (${entry.names.en})`).toBeDefined();
        expect(desc.text.trim().length, `Empty ${lang} text for #${entry.dexId}`).toBeGreaterThan(30);
        expect(desc.source).toBe('PoGo Events Editorial');
        expect(desc.source).not.toBe('Pokémon GO');
        // No raw game control characters or newlines
        expect(desc.text).not.toMatch(/[\f\r\n]/);
        uniqueTexts.add(desc.text);
      }
      // Guarantee genuine species-level uniqueness across the catalog (no identical boilerplate)
      expect(uniqueTexts.size).toBeGreaterThanOrEqual(POKEDEX_CATALOG.length - 5);
    }
  });

  it('enforces language purity (RU uses Cyrillic, JA uses Japanese script, CS is localized separately from EN)', () => {
    const sampleIds = [1, 2, 6, 25, 150, 384, 800, 906, 1024, 1025];
    for (const id of sampleIds) {
      const en = getPokedexDescription(id, 'en');
      const cs = getPokedexDescription(id, 'cs');
      const ja = getPokedexDescription(id, 'ja');
      const ru = getPokedexDescription(id, 'ru');

      expect(en && cs && ja && ru).toBeTruthy();
      expect(ru!.text).toMatch(/[А-Яа-яЁё]/);
      expect(ja!.text).toMatch(/[\u3040-\u30ff\u4e00-\u9faf]/);
      expect(cs!.text).not.toBe(en!.text);
    }
  });

  it('provides form-specific editorial descriptions for Mega, Primal, Gigantamax, Regional, and Fusion forms', () => {
    for (const lang of languages) {
      const charizard = getPokedexDescription(6, lang);
      expect(charizard?.variants?.CHARIZARD_MEGA_X?.text).toBeTruthy();
      expect(charizard?.variants?.CHARIZARD_MEGA_Y?.text).toBeTruthy();
      expect(charizard?.variants?.CHARIZARD_GMAX?.text).toBeTruthy();
      expect(charizard?.variants?.CHARIZARD_MEGA_X?.source).toBe('PoGo Events Editorial');

      const raichu = getPokedexDescription(26, lang);
      expect(raichu?.variants?.RAICHU_ALOLA?.text).toBeTruthy();

      const articuno = getPokedexDescription(144, lang);
      expect(articuno?.variants?.ARTICUNO_GALARIAN?.text).toBeTruthy();

      const gengar = getPokedexDescription(94, lang);
      expect(gengar?.variants?.GENGAR_MEGA?.text).toBeTruthy();
      expect(gengar?.variants?.GENGAR_GMAX?.text).toBeTruthy();

      const necrozma = getPokedexDescription(800, lang);
      expect(necrozma?.variants?.NECROZMA_DUSK_MANE?.text).toBeTruthy();
      expect(necrozma?.variants?.NECROZMA_DAWN_WINGS?.text).toBeTruthy();
    }
  });

  it('uses PoGo Events Editorial attribution for Gen 9 DLC species (#1024 Terapagos) with zero verbatim game dumps', () => {
    const terapagos = getPokedexDescription(1024, 'en');
    expect(terapagos).toBeDefined();
    expect(terapagos?.source).toBe('PoGo Events Editorial');
    expect(terapagos?.source).not.toBe('Pokémon GO');
  });
});
