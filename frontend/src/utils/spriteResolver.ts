import {
  getPokedexIdByName,
  SPECIAL_FORM_ARTWORK_MAP,
  getOfficialArtworkUrl,
  getHomeSpriteUrl,
  getDefaultSpriteUrl,
  LOCAL_POKEBALL_FALLBACK,
} from './imageResolver';

export interface SpriteOptions {
  /** Pokemon form variant (e.g., 'alolan', 'hisuian', 'galarian', 'mega', 'shadow') */
  form?: string;
  /** Whether to return shiny variant */
  shiny?: boolean;
  /** Preferred sprite size: 'icon' (96px), 'medium' (256px), 'large' (512px) */
  size?: 'icon' | 'medium' | 'large';
}

export interface SpriteDescriptor {
  /** Primary URL to use */
  primaryUrl: string;
  /** Ordered fallback URLs if primary fails */
  fallbackUrls: string[];
  /** The canonical/cleaned Pokemon name */
  canonicalName: string;
  /** Detected form, if any */
  detectedForm: string | null;
  /** Whether shiny variant was requested */
  isShiny: boolean;
}

/**
 * Normalize a Pokemon name: strip forms, shadows, shinies, clean whitespace.
 * Shared between frontend and backend.
 */
export function normalizePokemonName(name: string): { baseName: string; form: string | null; isShadow: boolean; isShiny: boolean } {
  if (!name) return { baseName: '', form: null, isShadow: false, isShiny: false };

  let isShadow = false;
  let isShiny = false;
  let form: string | null = null;
  let cleanName = name;

  if (/\bshiny\b/i.test(cleanName) || cleanName.includes('✨')) {
    isShiny = true;
    cleanName = cleanName.replace(/\bshiny\b/i, '').replace(/✨/g, '').trim();
  }

  if (/\bshadow\b/i.test(cleanName)) {
    isShadow = true;
    cleanName = cleanName.replace(/\bshadow\b/i, '').trim();
  }

  // Megas
  if (/\bmega\b/i.test(cleanName)) {
    cleanName = cleanName.replace(/\bmega\b/i, '').trim();
    form = 'mega';
    if (/\bx\b$/i.test(cleanName)) {
      form = 'mega-x';
      cleanName = cleanName.replace(/\bx\b$/i, '').trim();
    } else if (/\by\b$/i.test(cleanName)) {
      form = 'mega-y';
      cleanName = cleanName.replace(/\by\b$/i, '').trim();
    }
  } else if (/\bprimal\b/i.test(cleanName)) {
    form = 'primal';
    cleanName = cleanName.replace(/\bprimal\b/i, '').trim();
  } else if (/\bdynamax\b/i.test(cleanName)) {
    form = 'dynamax';
    cleanName = cleanName.replace(/\bdynamax\b/i, '').trim();
  } else if (/\bgigantamax\b/i.test(cleanName) || /\bg-max\b/i.test(cleanName)) {
    form = 'gigantamax';
    cleanName = cleanName.replace(/\bgigantamax\b/i, '').replace(/\bg-max\b/i, '').trim();
  }

  // Regionals
  const regionalMatch = cleanName.match(/\b(alolan|alola|hisuian|hisui|galarian|galar|paldean|paldea)\b/i);
  if (regionalMatch) {
    let r = regionalMatch[1].toLowerCase();
    if (r === 'alola') r = 'alolan';
    if (r === 'hisui') r = 'hisuian';
    if (r === 'galar') r = 'galarian';
    if (r === 'paldea') r = 'paldean';
    form = form || r;
    cleanName = cleanName.replace(regionalMatch[0], '').trim();
  }

  // Cleanup parenthesis and extra spaces
  cleanName = cleanName.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

  return {
    baseName: cleanName,
    form,
    isShadow,
    isShiny,
  };
}

/**
 * Deterministic sprite resolution using unified PokeAPI/sprites (or NEXT_PUBLIC_SPRITES_CDN_BASE).
 * Zero unauthorized hotlinks (no PokeMiners, img.pokemondb.net, ZeChrales, or LeekDuck).
 */
export function resolvePokemonSprite(name: string, options?: SpriteOptions): SpriteDescriptor {
  const norm = normalizePokemonName(name);

  const isShiny = options?.shiny !== undefined ? options.shiny : norm.isShiny;
  const form = options?.form || norm.form;
  const directKey = name.toLowerCase().trim();
  const baseKey = norm.baseName.toLowerCase().trim();
  const formCombinedKey = form ? `${form} ${baseKey}`.replace('mega-x', 'mega').replace('mega-y', 'mega') : '';
  const specialForm =
    SPECIAL_FORM_ARTWORK_MAP[directKey] ||
    SPECIAL_FORM_ARTWORK_MAP[baseKey] ||
    (formCombinedKey ? SPECIAL_FORM_ARTWORK_MAP[formCombinedKey] : undefined);

  const urls: string[] = [];
  const resolvedId = specialForm?.pokeApiId || getPokedexIdByName(name) || getPokedexIdByName(norm.baseName);

  if (resolvedId) {
    urls.push(getOfficialArtworkUrl(resolvedId, isShiny));
    urls.push(getHomeSpriteUrl(resolvedId, isShiny));
    if (isShiny) {
      urls.push(getOfficialArtworkUrl(resolvedId, false));
    }
    urls.push(getDefaultSpriteUrl(resolvedId, isShiny));
  }

  urls.push(LOCAL_POKEBALL_FALLBACK);

  return {
    primaryUrl: urls[0],
    fallbackUrls: urls.slice(1),
    canonicalName: norm.baseName,
    detectedForm: form,
    isShiny,
  };
}

/**
 * Generate srcSet string for responsive images.
 */
export function getSpriteSrcSet(name: string, options?: SpriteOptions): string {
  const descriptor = resolvePokemonSprite(name, options);
  return `${descriptor.primaryUrl} 1x, ${descriptor.primaryUrl} 2x`;
}
