import type { Language } from '../data/translations';

export interface CostumeVisualInfo {
  costumeSlug: string;
  overlayIcon: string;
  localizedLabel: Record<Language, string>;
  shortBadge: Record<Language, string>;
  rawLabel: string;
}

export const COSTUME_ICON_BASE = '/images/costumes';

interface CostumeRule {
  pattern: RegExp;
  defaultSlug: string;
  overlayIcon: string;
  localizedLabel: Record<Language, string>;
  shortBadge: Record<Language, string>;
}

const COSTUME_RULES: CostumeRule[] = [
  // Holiday / Winter / Santa / Festive
  {
    pattern: /\b(holiday|christmas|santa|festive|winter|reindeer|bell|snowman|stantler|xmas)\b/i,
    defaultSlug: 'holiday-attire',
    overlayIcon: `${COSTUME_ICON_BASE}/holiday-hat.svg`,
    localizedLabel: {
      cs: 'Vánoční kostým',
      en: 'Holiday Attire',
      ja: 'ホリデー衣装',
      ru: 'Праздничный костюм',
    },
    shortBadge: {
      cs: 'Vánoční',
      en: 'Holiday',
      ja: 'ホリデー',
      ru: 'Праздник',
    },
  },
  // Party Hat / Top Hat / Birthday / New Year / Anniversary / Cake
  {
    pattern: /\b(party|top\s*hat|birthday|new\s*year|anniversary|cake|celebration|confetti)\b/i,
    defaultSlug: 'party-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/party-hat.svg`,
    localizedLabel: {
      cs: 'Párty klobouk',
      en: 'Party Hat',
      ja: 'パーティーハット',
      ru: 'Праздничный колпак',
    },
    shortBadge: {
      cs: 'Párty',
      en: 'Party',
      ja: 'パーティー',
      ru: 'Вечеринка',
    },
  },
  // Flower Crown / Cherry Blossom / Floral / Spring
  {
    pattern: /\b(flower|floral|blossom|cherry|petal|spring|sakura|bouquet|wreath|lei)\b/i,
    defaultSlug: 'flower-crown',
    overlayIcon: `${COSTUME_ICON_BASE}/flower-crown.svg`,
    localizedLabel: {
      cs: 'Květinový věnec',
      en: 'Flower Crown',
      ja: '花飾り',
      ru: 'Цветочный венок',
    },
    shortBadge: {
      cs: 'Květiny',
      en: 'Floral',
      ja: '花飾り',
      ru: 'Цветы',
    },
  },
  // Witch / Halloween / Spooky / Pumpkin / Mischief / Ghost
  {
    pattern: /\b(witch|halloween|spooky|pumpkin|mischief|wizard|vampire|gengar\s*costume|mimikyu|harvester)\b/i,
    defaultSlug: 'witch-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/witch-hat.svg`,
    localizedLabel: {
      cs: 'Čarodějnický kostým',
      en: 'Halloween Costume',
      ja: 'ハロウィン衣装',
      ru: 'Хэллоуин костюм',
    },
    shortBadge: {
      cs: 'Halloween',
      en: 'Spooky',
      ja: 'ハロウィン',
      ru: 'Хэллоуин',
    },
  },
  // Sunglasses / Shades / Visor / Glasses / Fashion
  {
    pattern: /\b(sunglass(?:es)?|shades|glasses|goggles|visor|monocle|fashion)\b/i,
    defaultSlug: 'sunglasses',
    overlayIcon: `${COSTUME_ICON_BASE}/sunglasses.svg`,
    localizedLabel: {
      cs: 'Sluneční brýle',
      en: 'Sunglasses',
      ja: 'サングラス',
      ru: 'Солнцезащитные очки',
    },
    shortBadge: {
      cs: 'Brýle',
      en: 'Shades',
      ja: 'サングラス',
      ru: 'Очки',
    },
  },
  // Scarf / Ribbon / Bow / Bowtie / Necktie / Collar
  {
    pattern: /\b(scarf|ribbon|bow\b|bowtie|bow\s*tie|necktie|collar|shawl|muffler)\b/i,
    defaultSlug: 'scarf-ribbon',
    overlayIcon: `${COSTUME_ICON_BASE}/scarf-ribbon.svg`,
    localizedLabel: {
      cs: 'Šála / Mašle',
      en: 'Scarf & Ribbon',
      ja: 'マフラー・リボン',
      ru: 'Шарф / Бант',
    },
    shortBadge: {
      cs: 'Šála',
      en: 'Scarf',
      ja: 'リボン',
      ru: 'Шарф',
    },
  },
  // Crown / Tiara / Sun Crown / Moon Crown / Royal / Jeweled
  {
    pattern: /\b(crown|tiara|royal|diadem|jeweled|sun\s*crown|moon\s*crown|amethyst|aquamarine|quartz|malachite|pyrite)\b/i,
    defaultSlug: 'crown',
    overlayIcon: `${COSTUME_ICON_BASE}/crown.svg`,
    localizedLabel: {
      cs: 'Korunka',
      en: 'Crown',
      ja: 'クラウン',
      ru: 'Корона',
    },
    shortBadge: {
      cs: 'Korunka',
      en: 'Crown',
      ja: '王冠',
      ru: 'Корона',
    },
  },
  // Explorer / Safari / Cowboy / Detective / Hat / Cap / Beret / Straw / Beanie / Sun Hat
  {
    pattern: /\b(explorer|safari|cowboy|detective|fedora|beret|straw\s*hat|sun\s*hat|beanie|cap\b|hat\b|captain|horizons|brendan|may|lucas|dawn|hilbert|hilda|red\s*hat|ash\s*hat|rayquaza\s*hat|lucario\s*hat|charizard\s*hat|umbreon\s*hat|mimikyu\s*hat|baseball)\b/i,
    defaultSlug: 'explorer-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/explorer-hat.svg`,
    localizedLabel: {
      cs: 'Speciální klobouk',
      en: 'Special Hat',
      ja: '特別な帽子',
      ru: 'Особая шляпа',
    },
    shortBadge: {
      cs: 'Klobouk',
      en: 'Hat',
      ja: '帽子',
      ru: 'Шляпа',
    },
  },
  // Balloons / Flying
  {
    pattern: /\b(balloon|balloons|flying)\b/i,
    defaultSlug: 'balloons',
    overlayIcon: `${COSTUME_ICON_BASE}/balloons.svg`,
    localizedLabel: {
      cs: 'Balónkový kostým',
      en: 'Balloons',
      ja: 'そらをとぶ風船',
      ru: 'С шариками',
    },
    shortBadge: {
      cs: 'Balónky',
      en: 'Balloons',
      ja: '風船',
      ru: 'Шарики',
    },
  },
  // Shirt / Cape / Jacket / Kurta / Saree / Batik / Kariyushi / Jersey / Sweater / Studded / Coat / Suit / Vest / Tee
  {
    pattern: /\b(shirt|cape|jacket|kurta|saree|batik|kariyushi|jersey|sweater|coat|suit|vest|tee|t-shirt|hoodie|kimono|yukata|poncho|cloak|studded|scuba|libre|pop\s*star|rock\s*star|belle|phd|ph\.d\.|cosplay)\b/i,
    defaultSlug: 'shirt-cape',
    overlayIcon: `${COSTUME_ICON_BASE}/shirt-cape.svg`,
    localizedLabel: {
      cs: 'Speciální outfit',
      en: 'Special Outfit',
      ja: '特別コーデ',
      ru: 'Особый наряд',
    },
    shortBadge: {
      cs: 'Outfit',
      en: 'Outfit',
      ja: 'コーデ',
      ru: 'Наряд',
    },
  },
  // Armored / Clone
  {
    pattern: /\b(armored|armoured|clone)\b/i,
    defaultSlug: 'armor-clone',
    overlayIcon: `${COSTUME_ICON_BASE}/armor-clone.svg`,
    localizedLabel: {
      cs: 'Brnění / Klon',
      en: 'Armored / Clone',
      ja: 'アーマード・コピー',
      ru: 'Броня / Клон',
    },
    shortBadge: {
      cs: 'Speciální',
      en: 'Armored',
      ja: '特別',
      ru: 'Броня',
    },
  },
];

const FALLBACK_COSTUME_VISUAL: Omit<CostumeVisualInfo, 'costumeSlug' | 'rawLabel'> = {
  overlayIcon: `${COSTUME_ICON_BASE}/costume-star.svg`,
  localizedLabel: {
    cs: 'Kostým',
    en: 'Costume',
    ja: 'コスチューム',
    ru: 'Костюм',
  },
  shortBadge: {
    cs: 'KOSTÝM',
    en: 'COSTUME',
    ja: '衣装',
    ru: 'КОСТЮМ',
  },
};

/**
 * Normalizes a costume phrase (e.g. "a party top hat", "holiday attire") into a canonical slug
 * matching the backend `/api/costumes` key format (`${dexId}:${costumeSlug}`).
 */
export function normalizeCostumeSlug(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .toLowerCase()
    .trim()
    .replace(/^(?:wearing|with|in)\s+/i, '')
    .replace(/^(?:a|an|the)\s+/i, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Extracts the raw costume phrase from a full Pokémon display name if present.
 * Returns null if the name does not look like a costume Pokémon.
 */
export function extractCostumePhraseFromName(pokemonName?: string): string | null {
  if (!pokemonName || typeof pokemonName !== 'string') return null;
  const trimmed = pokemonName.trim();
  if (!trimmed) return null;

  // "Sudowoodo wearing holiday attire", "Pikachu wearing a party top hat"
  const wearingMatch = trimmed.match(/\bwearing\s+(.+)$/i);
  if (wearingMatch && wearingMatch[1]) {
    return wearingMatch[1].replace(/\s*\(.*?\)\s*$/, '').trim();
  }

  // "Pikachu with balloons", "Eevee with flower crown"
  const withMatch = trimmed.match(/\bwith\s+(.+)$/i);
  if (withMatch && withMatch[1]) {
    const phrase = withMatch[1].replace(/\s*\(.*?\)\s*$/, '').trim();
    if (COSTUME_RULES.some((r) => r.pattern.test(phrase)) || /\bcostume\b/i.test(phrase)) {
      return phrase;
    }
  }

  // "Pikachu in a festive hat" / "Charjabug in holiday attire"
  const inMatch = trimmed.match(/\bin\s+(?:a\s+)?((?:holiday|winter|summer|party|festive|halloween|spooky|spring|floral|costume).+)$/i);
  if (inMatch && inMatch[1]) {
    return inMatch[1].replace(/\s*\(.*?\)\s*$/, '').trim();
  }

  // Prefix costumes: "Armored Mewtwo", "Clone Venusaur", "Flying Pikachu", "Sun Crown Pikachu", "Moon Crown Eevee"
  const prefixMatch = trimmed.match(/^(armored|armoured|clone|flying|sun\s+crown|moon\s+crown|detective|captain|party\s+hat|holiday|festive|flower\s+crown|witch\s+hat)\s+/i);
  if (prefixMatch && prefixMatch[1]) {
    return prefixMatch[1].trim();
  }

  // Parenthesized costume labels: "Pikachu (Holiday Attire)", "Pikachu (World Cap)", "Mewtwo (Armored)"
  const parenMatch = trimmed.match(/\(([^)]+)\)/);
  if (parenMatch && parenMatch[1]) {
    const inside = parenMatch[1].trim();
    if (COSTUME_RULES.some((r) => r.pattern.test(inside)) || /\bcostume\b/i.test(inside)) {
      return inside;
    }
  }

  // Named cosplay / cap Pikachu forms without parens: "Pikachu Libre", "Pikachu Pop Star", "Pikachu Rock Star", "Pikachu Belle", "Pikachu Ph.D.", "World Cap Pikachu"
  if (/\bpikachu\b/i.test(trimmed)) {
    const pikaCosplay = trimmed.match(
      /\b(libre|pop\s*star|rock\s*star|belle|ph\.?d\.?|cosplay|original\s*cap|hoenn\s*cap|sinnoh\s*cap|unova\s*cap|kalos\s*cap|alola\s*cap|partner\s*cap|world\s*cap|horizons|kariyushi|5th\s*anniversary|shaymin)\b/i
    );
    if (pikaCosplay && pikaCosplay[1]) {
      return pikaCosplay[1].trim();
    }
  }

  // Trailing "costume" keyword: "Gengar Costume" / "Halloween Costume Gengar"
  if (/\bcostume\b/i.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Deterministically resolves visual costume metadata (slug, clean-room SVG overlay icon,
 * and 4-language localized labels) from a costumeLabel, full Pokémon name, or explicit costumeSlug.
 *
 * Returns `null` if no costume signal is detected and `forceCostume` is not set.
 */
export function resolveCostumeVisual(options: {
  pokemonName?: string;
  costumeLabel?: string;
  costumeSlug?: string;
  forceCostume?: boolean;
}): CostumeVisualInfo | null {
  const { pokemonName, costumeLabel, costumeSlug, forceCostume } = options;

  const extractedPhrase = extractCostumePhraseFromName(pokemonName);
  const rawLabel = (costumeLabel || extractedPhrase || costumeSlug || '').trim();

  if (!rawLabel && !forceCostume) {
    return null;
  }

  const probe = `${costumeSlug || ''} ${costumeLabel || ''} ${extractedPhrase || ''}`.trim();
  const normalizedSlug =
    normalizeCostumeSlug(costumeSlug || '') ||
    normalizeCostumeSlug(costumeLabel || '') ||
    normalizeCostumeSlug(extractedPhrase || '');

  for (const rule of COSTUME_RULES) {
    if (rule.pattern.test(probe)) {
      return {
        costumeSlug: normalizedSlug || rule.defaultSlug,
        overlayIcon: rule.overlayIcon,
        localizedLabel: rule.localizedLabel,
        shortBadge: rule.shortBadge,
        rawLabel: rawLabel || rule.localizedLabel.en,
      };
    }
  }

  if (rawLabel || forceCostume) {
    return {
      costumeSlug: normalizedSlug || 'costume',
      overlayIcon: FALLBACK_COSTUME_VISUAL.overlayIcon,
      localizedLabel: FALLBACK_COSTUME_VISUAL.localizedLabel,
      shortBadge: FALLBACK_COSTUME_VISUAL.shortBadge,
      rawLabel: rawLabel || 'Costume',
    };
  }

  return null;
}

/**
 * Convenience helper for localized costume badge text (specific label when recognized,
 * or fallback to generic KOSTÝM/COSTUME if only `forceCostume` was set without details).
 */
export function getLocalizedCostumeBadge(
  info: CostumeVisualInfo | null,
  lang: Language,
  mode: 'short' | 'full' = 'short'
): string | null {
  if (!info) return null;
  return mode === 'full'
    ? info.localizedLabel[lang] || info.localizedLabel.en
    : info.shortBadge[lang] || info.shortBadge.en;
}
