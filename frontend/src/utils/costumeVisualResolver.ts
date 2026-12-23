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
  // 1. Sleep / Nightcap (Pokémon Sleep Snorlax, etc.)
  {
    pattern: /\b(nightcap|sleep|sleeping|pajama|pyjama)\b/i,
    defaultSlug: 'nightcap',
    overlayIcon: `${COSTUME_ICON_BASE}/sleep-cap.svg`,
    localizedLabel: {
      cs: 'Spací čepice',
      en: 'Nightcap',
      ja: 'ナイトキャップ',
      ru: 'Ночной колпак',
    },
    shortBadge: {
      cs: 'Spací',
      en: 'Nightcap',
      ja: 'ナイト',
      ru: 'Сон',
    },
  },
  // 2. Scuba / Diving / Beach / Swim
  {
    pattern: /\b(scuba|snorkel|diving|swimmer|beach|surf|surfing)\b/i,
    defaultSlug: 'scuba',
    overlayIcon: `${COSTUME_ICON_BASE}/scuba-snorkel.svg`,
    localizedLabel: {
      cs: 'Potápěčský kostým',
      en: 'Scuba Attire',
      ja: 'スキューバ衣装',
      ru: 'Костюм дайвера',
    },
    shortBadge: {
      cs: 'Potápěč',
      en: 'Scuba',
      ja: 'ダイバー',
      ru: 'Дайвер',
    },
  },
  // 3. Detective Hat
  {
    pattern: /\b(detective|deerstalker|sherlock)\b/i,
    defaultSlug: 'detective-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/detective-hat.svg`,
    localizedLabel: {
      cs: 'Detektivní čepice',
      en: 'Detective Hat',
      ja: '探偵帽',
      ru: 'Шляпа детектива',
    },
    shortBadge: {
      cs: 'Detektiv',
      en: 'Detective',
      ja: '探偵',
      ru: 'Детектив',
    },
  },
  // 4. Cowboy Hat
  {
    pattern: /\b(cowboy|western|stetson)\b/i,
    defaultSlug: 'cowboy-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/cowboy-hat.svg`,
    localizedLabel: {
      cs: 'Kovbojský klobouk',
      en: 'Cowboy Hat',
      ja: 'カウボーイハット',
      ru: 'Ковбойская шляпа',
    },
    shortBadge: {
      cs: 'Kovboj',
      en: 'Cowboy',
      ja: 'カウボーイ',
      ru: 'Ковбой',
    },
  },
  // 5. Winter Beanie / Knit Cap
  {
    pattern: /\b(beanie|knit\s*cap|pom-?pom|winter\s*hat|bobble\s*hat)\b/i,
    defaultSlug: 'winter-beanie',
    overlayIcon: `${COSTUME_ICON_BASE}/beanie-winter.svg`,
    localizedLabel: {
      cs: 'Zimní kulich',
      en: 'Winter Beanie',
      ja: 'ニット帽',
      ru: 'Зимняя шапка',
    },
    shortBadge: {
      cs: 'Kulich',
      en: 'Beanie',
      ja: 'ニット帽',
      ru: 'Шапка',
    },
  },
  // 6. Holiday / Winter / Santa / Festive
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
  // 7. Anniversary Cake Hat
  {
    pattern: /\b(cake\s*hat|birthday\s*cake|anniversary\s*cake|cake)\b/i,
    defaultSlug: 'cake-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/cake-anniversary.svg`,
    localizedLabel: {
      cs: 'Narozeninový dort',
      en: 'Cake Hat',
      ja: 'ケーキハット',
      ru: 'Шляпа-торт',
    },
    shortBadge: {
      cs: 'Dort',
      en: 'Cake',
      ja: 'ケーキ',
      ru: 'Торт',
    },
  },
  // 8. Party Hat / Birthday / New Year / Anniversary
  {
    pattern: /\b(party|birthday|new\s*year|anniversary|celebration|confetti)\b/i,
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
  // 9. Fashion Top Hat / Bowler / Silk Hat
  {
    pattern: /\b(top\s*hat|bowler|silk\s*hat|fedora|fashionable\s*hat|dapper)\b/i,
    defaultSlug: 'top-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/top-hat.svg`,
    localizedLabel: {
      cs: 'Cylindr / Módní klobouk',
      en: 'Top Hat',
      ja: 'シルクハット',
      ru: 'Цилиндр',
    },
    shortBadge: {
      cs: 'Cylindr',
      en: 'Top Hat',
      ja: 'シルク帽',
      ru: 'Цилиндр',
    },
  },
  // 10. Straw / Summer Sun Hat
  {
    pattern: /\b(straw\s*hat|sun\s*hat|summer\s*style|boater|beach\s*hat)\b/i,
    defaultSlug: 'straw-hat',
    overlayIcon: `${COSTUME_ICON_BASE}/straw-sun-hat.svg`,
    localizedLabel: {
      cs: 'Slaměný klobouk',
      en: 'Straw / Sun Hat',
      ja: '麦わら帽子',
      ru: 'Соломенная шляпа',
    },
    shortBadge: {
      cs: 'Slamák',
      en: 'Sun Hat',
      ja: '麦わら',
      ru: 'Летняя',
    },
  },
  // 11. Flower Crown / Cherry Blossom / Floral / Spring
  {
    pattern: /\b(flower|floral|blossom|cherry|petal|spring|sakura|bouquet|wreath|lei|gracidea|shaymin)\b/i,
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
  // 12. Pumpkin / Harvest Spooky Costume
  {
    pattern: /\b(pumpkin|jack-?o-?lantern|harvester|harvest\s*festival|trick\s*or\s*treat)\b/i,
    defaultSlug: 'pumpkin-costume',
    overlayIcon: `${COSTUME_ICON_BASE}/pumpkin-spooky.svg`,
    localizedLabel: {
      cs: 'Dýňový kostým',
      en: 'Pumpkin Costume',
      ja: 'パンプキン衣装',
      ru: 'Тыквенный костюм',
    },
    shortBadge: {
      cs: 'Dýně',
      en: 'Pumpkin',
      ja: 'かぼちゃ',
      ru: 'Тыква',
    },
  },
  // 13. Witch / Halloween / Spooky / Mischief / Ghost
  {
    pattern: /\b(witch|halloween|spooky|mischief|wizard|vampire|gengar\s*costume|mimikyu|banette|litwick|shedinja|cubone\s*costume|yamask)\b/i,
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
  // 14. Sun Crown / Moon Crown (GO Fest)
  {
    pattern: /\b(sun\s*crown|moon\s*crown|starry\s*tiara|solgaleo\s*crown|lunala\s*crown)\b/i,
    defaultSlug: 'sun-moon-crown',
    overlayIcon: `${COSTUME_ICON_BASE}/sun-moon-crown.svg`,
    localizedLabel: {
      cs: 'Sluneční / Měsíční koruna',
      en: 'Sun / Moon Crown',
      ja: '太陽・月の冠',
      ru: 'Корона Солнца / Луны',
    },
    shortBadge: {
      cs: 'Koruna',
      en: 'Sun/Moon',
      ja: '太陽・月',
      ru: 'Корона',
    },
  },
  // 15. Crown / Tiara / Royal / Jeweled
  {
    pattern: /\b(crown|tiara|royal|diadem|jeweled|amethyst|aquamarine|quartz|malachite|pyrite)\b/i,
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
  // 16. Lunar / Lantern Festival
  {
    pattern: /\b(lunar|lantern|chinese\s*new\s*year|red\s*envelope|festival\s*of\s*lights|diwali)\b/i,
    defaultSlug: 'lunar-festival',
    overlayIcon: `${COSTUME_ICON_BASE}/lantern-lunar.svg`,
    localizedLabel: {
      cs: 'Festivalový lampion',
      en: 'Festival Attire',
      ja: 'フェスティバル衣装',
      ru: 'Фестивальный наряд',
    },
    shortBadge: {
      cs: 'Festival',
      en: 'Festival',
      ja: '祭典',
      ru: 'Фест',
    },
  },
  // 17. Sunglasses / Shades / Visor / Glasses / Fashion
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
  // 18. Scarf / Ribbon / Bow / Bowtie / Necktie / Collar
  {
    pattern: /\b(scarf|ribbon|bow\b|bowtie|bow\s*tie|necktie|collar|shawl|muffler|ruff)\b/i,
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
  // 19. Music / Pop Star / Rock Star / Punk / DJ / Studded Jacket
  {
    pattern: /\b(pop\s*star|rock\s*star|studded|punk|concert|idol|music|meloetta|belle)\b/i,
    defaultSlug: 'music-star',
    overlayIcon: `${COSTUME_ICON_BASE}/music-pop.svg`,
    localizedLabel: {
      cs: 'Hudební / Koncertní',
      en: 'Pop / Rock Star',
      ja: 'ライブ衣装',
      ru: 'Музыкальный стиль',
    },
    shortBadge: {
      cs: 'Hudba',
      en: 'Star',
      ja: 'ライブ',
      ru: 'Музыка',
    },
  },
  // 20. Sports Jersey / Varsity / Baseball / Libre / Worlds
  {
    pattern: /\b(jersey|varsity|baseball|football|soccer|libre|wrestling|worlds|championship|letterman|tracksuit)\b/i,
    defaultSlug: 'sports-jersey',
    overlayIcon: `${COSTUME_ICON_BASE}/sports-jersey.svg`,
    localizedLabel: {
      cs: 'Sportovní dres',
      en: 'Sports / Championship',
      ja: 'スポーツ衣装',
      ru: 'Спортивная форма',
    },
    shortBadge: {
      cs: 'Sport',
      en: 'Sports',
      ja: 'スポーツ',
      ru: 'Спорт',
    },
  },
  // 21. Regional Cultural Shirts (Kariyushi, Batik, Kurta, Saree, Citrus, Okinawa, Bali, India)
  {
    pattern: /\b(kariyushi|batik|kurta|saree|citrus\s*shirt|okinawa|bali|surabaya|yogyakarta|jakarta|singapore\s*shirt|jeju|taipei|kimono|yukata)\b/i,
    defaultSlug: 'regional-shirt',
    overlayIcon: `${COSTUME_ICON_BASE}/tropical-shirt.svg`,
    localizedLabel: {
      cs: 'Regionální outfit',
      en: 'Regional Cultural Outfit',
      ja: 'ご当地衣装',
      ru: 'Региональный наряд',
    },
    shortBadge: {
      cs: 'Region',
      en: 'Regional',
      ja: 'ご当地',
      ru: 'Регион',
    },
  },
  // 22. Trainer / Protagonist Caps & Horizons Captain Cap
  {
    pattern: /\b(captain|horizons|brendan|may\s*bow|lucas|dawn|hilbert|hilda|calem|serena|red\s*hat|ash\s*hat|original\s*cap|hoenn\s*cap|sinnoh\s*cap|unova\s*cap|kalos\s*cap|alola\s*cap|partner\s*cap|world\s*cap|fragment)\b/i,
    defaultSlug: 'trainer-cap',
    overlayIcon: `${COSTUME_ICON_BASE}/safari-cap.svg`,
    localizedLabel: {
      cs: 'Trenérská kšiltovka',
      en: 'Trainer Cap',
      ja: 'トレーナー帽子',
      ru: 'Кепка тренера',
    },
    shortBadge: {
      cs: 'Kšiltovka',
      en: 'Cap',
      ja: 'キャップ',
      ru: 'Кепка',
    },
  },
  // 23. Explorer / Safari / Beret / General Hat & Pokémon-themed Hats
  {
    pattern: /\b(explorer|safari|beret|cap\b|hat\b|rayquaza\s*hat|lucario\s*hat|charizard\s*hat|umbreon\s*hat|mimikyu\s*hat|eevee\s*hat|pikachu\s*hat|snorlax\s*hat)\b/i,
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
  // 24. Balloons / Flying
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
  // 25. Shirt / Cape / Jacket / Coat / Suit / Vest / Ph.D. / Cosplay
  {
    pattern: /\b(shirt|cape|jacket|sweater|coat|suit|vest|tee|t-shirt|hoodie|poncho|cloak|phd|ph\.d\.|cosplay|train\s*conductor|conductor|steward|pilot|tcg)\b/i,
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
  // 26. Armored / Clone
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
  // 27. Collectible Patterns & Trims (Spinda, Unown, Vivillon, Furfrou, Flabébé)
  {
    pattern: /\b(spinda|pattern\s*#?\d|unown|vivillon|furfrou|trim\b|flab[eé]b[eé]|flower\s*color)\b/i,
    defaultSlug: 'collector-form',
    overlayIcon: `${COSTUME_ICON_BASE}/collector-form.svg`,
    localizedLabel: {
      cs: 'Sběratelská forma',
      en: 'Collectible Form',
      ja: 'コレクターフォルム',
      ru: 'Коллекционная форма',
    },
    shortBadge: {
      cs: 'Forma',
      en: 'Form',
      ja: 'フォルム',
      ru: 'Форма',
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
