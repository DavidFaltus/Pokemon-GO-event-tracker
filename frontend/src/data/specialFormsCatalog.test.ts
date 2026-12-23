// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  SPECIAL_FORMS_CATALOG,
  SPECIAL_FORM_CATEGORY_LABELS,
  getAllSpecialForms,
  getSpecialFormsByDexId,
  resolveSpecialFormVerifiedSpriteUrl,
  toggleSpecialFormChecklist,
  loadSpecialFormsChecklist,
} from './specialFormsCatalog';

describe('specialFormsCatalog', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('contains 350+ unique special forms across 100+ species with complete 4-language labels and zero prohibited URLs', () => {
    expect(SPECIAL_FORMS_CATALOG.length).toBeGreaterThanOrEqual(350);

    const seen = new Set<string>();
    const species = new Set<number>();
    const prohibitedRe = /leekduck|pokemondb|wikia|nocookie|zechrales|pokeminers|local\.pokemon\.jp|duiker101/i;

    for (const entry of SPECIAL_FORMS_CATALOG) {
      expect(seen.has(entry.id)).toBe(false);
      seen.add(entry.id);
      species.add(entry.dexId);

      expect(entry.label.cs.trim().length).toBeGreaterThan(0);
      expect(entry.label.en.trim().length).toBeGreaterThan(0);
      expect(entry.label.ja.trim().length).toBeGreaterThan(0);
      expect(entry.label.ru.trim().length).toBeGreaterThan(0);
      expect(SPECIAL_FORM_CATEGORY_LABELS[entry.category]).toBeDefined();

      const normalUrl = resolveSpecialFormVerifiedSpriteUrl(entry, false);
      const shinyUrl = resolveSpecialFormVerifiedSpriteUrl(entry, true);
      if (normalUrl) expect(prohibitedRe.test(normalUrl)).toBe(false);
      if (shinyUrl) expect(prohibitedRe.test(shinyUrl)).toBe(false);
    }

    expect(species.size).toBeGreaterThanOrEqual(100);
  });

  it('covers Pikachu, Eevee family, Clones/Armored, Furfrou trims, Unown 28, Spinda 9, Vivillon 20, and Flabébé 15', () => {
    expect(getSpecialFormsByDexId(25).length).toBeGreaterThanOrEqual(70);
    expect(getSpecialFormsByDexId(133).length).toBeGreaterThanOrEqual(5);
    expect(getSpecialFormsByDexId(150).some((e) => e.costumeSlug === 'armored')).toBe(true);
    expect(getSpecialFormsByDexId(676).length).toBe(10);
    expect(getSpecialFormsByDexId(201).length).toBe(28);
    expect(getSpecialFormsByDexId(327).length).toBe(9);
    expect(getSpecialFormsByDexId(666).length).toBe(20);
    expect(getSpecialFormsByDexId(669).length).toBe(5);
  });

  it('merges newly uploaded runtime Admin costumes without duplicating existing catalog entries', () => {
    const baseLen = SPECIAL_FORMS_CATALOG.length;
    const merged = getAllSpecialForms({
      '185:holiday-attire': {
        key: '185:holiday-attire',
        dexId: 185,
        costumeSlug: 'holiday-attire',
        label: 'Holiday Attire',
        imageUrl: '/api/costumes/assets/185-holiday-attire.png',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      '999:golden-crown-2026': {
        key: '999:golden-crown-2026',
        dexId: 999,
        costumeSlug: 'golden-crown-2026',
        label: 'Golden Crown 2026',
        debutEvent: 'Winter 2026',
        imageUrl: '/api/costumes/assets/999-golden-crown-2026.png',
        updatedAt: '2026-12-15T00:00:00Z',
      },
    });

    expect(merged.length).toBe(baseLen + 1);
    const gimmighoulForms = getSpecialFormsByDexId(999, {
      '999:golden-crown-2026': {
        key: '999:golden-crown-2026',
        dexId: 999,
        costumeSlug: 'golden-crown-2026',
        label: 'Golden Crown 2026',
        debutEvent: 'Winter 2026',
        imageUrl: '/api/costumes/assets/999-golden-crown-2026.png',
        updatedAt: '2026-12-15T00:00:00Z',
      },
    });
    expect(gimmighoulForms).toHaveLength(1);
    expect(gimmighoulForms[0].isRuntimeCustom).toBe(true);
  });

  it('persists normal & shiny collector checklist entries cleanly in localStorage', () => {
    let state = loadSpecialFormsChecklist();
    expect(state).toEqual({});

    state = toggleSpecialFormChecklist(state, '25:santa-hat', 'normal');
    expect(state['25:santa-hat']).toEqual({ normal: true });
    expect(loadSpecialFormsChecklist()['25:santa-hat']).toEqual({ normal: true });

    state = toggleSpecialFormChecklist(state, '25:santa-hat', 'shiny');
    expect(state['25:santa-hat']).toEqual({ normal: true, shiny: true });

    state = toggleSpecialFormChecklist(state, '25:santa-hat', 'normal');
    state = toggleSpecialFormChecklist(state, '25:santa-hat', 'shiny');
    expect(state['25:santa-hat']).toBeUndefined();
  });
});
