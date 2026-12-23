import rawCatalog from './specialFormsCatalog.json';
import type { Language } from './translations';
import { SPRITES_CDN_BASE, type CustomCostumeEntry } from '../utils/imageResolver';
import { safeStorage } from '../utils/safeStorage';
import { getPokedexEntryById } from './pokedexCatalog';

export type SpecialFormCategory =
  | 'event_costume'
  | 'regional_outfit'
  | 'clone_armored'
  | 'furfrou_trim'
  | 'unown_letter'
  | 'spinda_pattern'
  | 'vivillon_pattern'
  | 'flabebe_color';

export interface SpecialFormEntry {
  id: string;
  dexId: number;
  speciesEn: string;
  costumeSlug: string;
  category: SpecialFormCategory;
  debutYear: number;
  debutEvent: string;
  canBeShiny: boolean;
  canEvolve: boolean;
  label: Record<Language, string>;
  pokeApiSpritePath?: string;
  pokeApiShinyPath?: string;
  /** True when dynamically merged from Admin `/api/costumes` at runtime */
  isRuntimeCustom?: boolean;
}

export interface SpecialFormChecklistRecord {
  normal?: boolean;
  shiny?: boolean;
}

export type SpecialFormChecklistMap = Record<string, SpecialFormChecklistRecord>;

export const SPECIAL_FORMS_CHECKLIST_STORAGE_KEY = 'pogo_special_forms_checklist_v1';

export const SPECIAL_FORMS_CATALOG: SpecialFormEntry[] = rawCatalog as SpecialFormEntry[];

export const SPECIAL_FORM_CATEGORY_LABELS: Record<
  SpecialFormCategory,
  Record<Language, string>
> = {
  event_costume: {
    cs: 'Event kostýmy',
    en: 'Event Costumes',
    ja: 'イベント衣装',
    ru: 'Ивент-костюмы',
  },
  regional_outfit: {
    cs: 'Regionální outfity',
    en: 'Regional Outfits',
    ja: 'ご当地衣装',
    ru: 'Региональные наряды',
  },
  clone_armored: {
    cs: 'Klony & Armored',
    en: 'Clones & Armored',
    ja: 'コピー＆アーマード',
    ru: 'Клоны и Броня',
  },
  furfrou_trim: {
    cs: 'Furfrou střihy',
    en: 'Furfrou Trims',
    ja: 'トリミアンカット',
    ru: 'Стрижки Фурфру',
  },
  unown_letter: {
    cs: 'Unown písmena',
    en: 'Unown Letters',
    ja: 'アンノーン文字',
    ru: 'Буквы Аноуна',
  },
  spinda_pattern: {
    cs: 'Spinda vzory',
    en: 'Spinda Patterns',
    ja: 'パッチール模様',
    ru: 'Узоры Спинды',
  },
  vivillon_pattern: {
    cs: 'Vivillon vzory',
    en: 'Vivillon Patterns',
    ja: 'ビビヨン模様',
    ru: 'Узоры Вивильона',
  },
  flabebe_color: {
    cs: 'Flabébé barvy',
    en: 'Flabébé Colors',
    ja: 'フラベベ花の色',
    ru: 'Цвета Флабебе',
  },
};

const STATIC_BY_DEX_ID = new Map<number, SpecialFormEntry[]>();
for (const entry of SPECIAL_FORMS_CATALOG) {
  const bucket = STATIC_BY_DEX_ID.get(entry.dexId);
  if (bucket) {
    bucket.push(entry);
  } else {
    STATIC_BY_DEX_ID.set(entry.dexId, [entry]);
  }
}

function buildRuntimeEntry(override: CustomCostumeEntry): SpecialFormEntry | null {
  if (!override || !Number.isFinite(override.dexId) || override.dexId <= 0 || !override.costumeSlug) {
    return null;
  }
  const dexEntry = getPokedexEntryById(override.dexId);
  const speciesEn = dexEntry?.names?.en || `#${override.dexId}`;
  const displayLabel = (override.label || override.costumeSlug.replace(/-/g, ' ')).trim();
  const parsedYear = override.updatedAt ? new Date(override.updatedAt).getUTCFullYear() : 2026;
  const debutYear = Number.isFinite(parsedYear) && parsedYear >= 2016 && parsedYear <= 2035 ? parsedYear : 2026;

  return {
    id: `${override.dexId}:${override.costumeSlug}`,
    dexId: override.dexId,
    speciesEn,
    costumeSlug: override.costumeSlug,
    category: 'event_costume',
    debutYear,
    debutEvent: override.debutEvent || 'Custom / New Event',
    canBeShiny: Boolean(override.shinyImageUrl) || true,
    canEvolve: false,
    label: {
      cs: displayLabel,
      en: displayLabel,
      ja: displayLabel,
      ru: displayLabel,
    },
    isRuntimeCustom: true,
  };
}

/**
 * Returns the complete catalog merged with any newly added runtime costumes from `/api/costumes`.
 * Existing static entries keep their localized metadata while picking up custom photos via PokemonCostumeArtwork.
 */
export function getAllSpecialForms(
  runtimeCostumes?: Record<string, CustomCostumeEntry> | null
): SpecialFormEntry[] {
  if (!runtimeCostumes || Object.keys(runtimeCostumes).length === 0) {
    return SPECIAL_FORMS_CATALOG;
  }

  const existingIds = new Set(SPECIAL_FORMS_CATALOG.map((e) => e.id));
  const extras: SpecialFormEntry[] = [];

  for (const override of Object.values(runtimeCostumes)) {
    if (!override) continue;
    const key = `${override.dexId}:${override.costumeSlug}`;
    if (existingIds.has(key)) continue;
    const built = buildRuntimeEntry(override);
    if (built) {
      existingIds.add(key);
      extras.push(built);
    }
  }

  if (extras.length === 0) {
    return SPECIAL_FORMS_CATALOG;
  }

  return [...SPECIAL_FORMS_CATALOG, ...extras].sort(
    (a, b) => a.dexId - b.dexId || a.debutYear - b.debutYear || a.costumeSlug.localeCompare(b.costumeSlug)
  );
}

/**
 * Returns all special & costume forms for a single Pokédex species (including runtime Admin additions).
 */
export function getSpecialFormsByDexId(
  dexId: number,
  runtimeCostumes?: Record<string, CustomCostumeEntry> | null
): SpecialFormEntry[] {
  const staticList = STATIC_BY_DEX_ID.get(dexId) || [];
  if (!runtimeCostumes || Object.keys(runtimeCostumes).length === 0) {
    return staticList;
  }

  const seen = new Set(staticList.map((e) => e.id));
  const extras: SpecialFormEntry[] = [];

  for (const override of Object.values(runtimeCostumes)) {
    if (!override || override.dexId !== dexId) continue;
    const key = `${override.dexId}:${override.costumeSlug}`;
    if (seen.has(key)) continue;
    const built = buildRuntimeEntry(override);
    if (built) {
      seen.add(key);
      extras.push(built);
    }
  }

  return extras.length > 0 ? [...staticList, ...extras] : staticList;
}

export function getSpecialFormsCountByDexId(
  dexId: number,
  runtimeCostumes?: Record<string, CustomCostumeEntry> | null
): number {
  return getSpecialFormsByDexId(dexId, runtimeCostumes).length;
}

export function hasAnySpecialForms(
  dexId: number,
  runtimeCostumes?: Record<string, CustomCostumeEntry> | null
): boolean {
  return getSpecialFormsCountByDexId(dexId, runtimeCostumes) > 0;
}

/**
 * Resolves a verified PokeAPI sprite URL for forms that have authentic artwork on PokeAPI
 * (e.g. Pikachu Cosplay/Caps, Furfrou trims, Unown letters, Vivillon patterns, Flabébé colors).
 * Returns undefined for GO-only costumes so PokemonCostumeArtwork renders Tier 1 (Admin) or Tier 3 (SVG overlay).
 */
export function resolveSpecialFormVerifiedSpriteUrl(
  entry: SpecialFormEntry,
  isShiny = false
): string | undefined {
  const relPath = isShiny && entry.pokeApiShinyPath
    ? entry.pokeApiShinyPath
    : entry.pokeApiSpritePath;
  if (!relPath) return undefined;
  return `${SPRITES_CDN_BASE}/pokemon/${relPath.replace(/^\/+/, '')}`;
}

export function loadSpecialFormsChecklist(): SpecialFormChecklistMap {
  try {
    const raw = safeStorage.getItem(SPECIAL_FORMS_CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SpecialFormChecklistMap) : {};
  } catch {
    return {};
  }
}

export function saveSpecialFormsChecklist(map: SpecialFormChecklistMap): void {
  try {
    safeStorage.setItem(SPECIAL_FORMS_CHECKLIST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function toggleSpecialFormChecklist(
  current: SpecialFormChecklistMap,
  formId: string,
  kind: 'normal' | 'shiny'
): SpecialFormChecklistMap {
  const prev = current[formId] || {};
  const nextVal = !prev[kind];
  const updatedRecord: SpecialFormChecklistRecord = {
    ...prev,
    [kind]: nextVal,
  };
  const nextMap: SpecialFormChecklistMap = { ...current };
  if (!updatedRecord.normal && !updatedRecord.shiny) {
    delete nextMap[formId];
  } else {
    nextMap[formId] = updatedRecord;
  }
  saveSpecialFormsChecklist(nextMap);
  return nextMap;
}
