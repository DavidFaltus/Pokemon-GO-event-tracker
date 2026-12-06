import type { Language } from './translations';

export type WeatherKey =
  | 'all'
  | 'partly-cloudy'
  | 'rainy'
  | 'snow'
  | 'windy'
  | 'fog'
  | 'cloudy'
  | 'sunny';

export interface StardustPokemonEntry {
  name: string;
  weather: WeatherKey[];
}

export interface StardustTier {
  base: number;
  weatherBoost: number;
  starPiece: number;
  both: number;
  accentClass: string;
  pokemon: StardustPokemonEntry[];
}

export interface ExtraStardustInfo {
  canonicalName: string;
  base: number;
  weatherBoost: number;
  starPiece: number;
  both: number;
  weather: WeatherKey[];
}

/**
 * Authoritative Pokémon GO Extra Catch Stardust tiers (23+ species / 24 form entries).
 * Shared between ExtraStardustInteractiveWidget and pokemonTraitsHelper.
 */
export const STARDUST_TIERS: StardustTier[] = [
  {
    base: 2100,
    weatherBoost: 2625,
    starPiece: 3150,
    both: 3938,
    accentClass: 'tier-2100',
    pokemon: [{ name: 'Audino', weather: ['partly-cloudy'] }],
  },
  {
    base: 1200,
    weatherBoost: 1500,
    starPiece: 1800,
    both: 2250,
    accentClass: 'tier-1200',
    pokemon: [{ name: 'Cloyster', weather: ['rainy', 'snow'] }],
  },
  {
    base: 1000,
    weatherBoost: 1250,
    starPiece: 1500,
    both: 1875,
    accentClass: 'tier-1000',
    pokemon: [
      { name: 'Shellder', weather: ['rainy'] },
      { name: 'Chimecho', weather: ['windy'] },
    ],
  },
  {
    base: 950,
    weatherBoost: 1188,
    starPiece: 1425,
    both: 1781,
    accentClass: 'tier-950',
    pokemon: [
      { name: 'Alolan Persian', weather: ['fog'] },
      { name: 'Starmie', weather: ['rainy', 'windy'] },
      { name: 'Vespiquen', weather: ['rainy', 'windy'] },
      { name: 'Garbodor', weather: ['cloudy'] },
    ],
  },
  {
    base: 750,
    weatherBoost: 938,
    starPiece: 1125,
    both: 1406,
    accentClass: 'tier-750',
    pokemon: [
      { name: 'Alolan Meowth', weather: ['fog'] },
      { name: 'Staryu', weather: ['rainy'] },
      { name: 'Sableye', weather: ['fog'] },
      { name: 'Combee', weather: ['rainy', 'windy'] },
      { name: 'Trubbish', weather: ['cloudy'] },
    ],
  },
  {
    base: 700,
    weatherBoost: 875,
    starPiece: 1050,
    both: 1312,
    accentClass: 'tier-700',
    pokemon: [
      { name: 'Parasect', weather: ['sunny', 'rainy'] },
      { name: 'Persian', weather: ['partly-cloudy'] },
      { name: 'Breloom', weather: ['sunny', 'cloudy'] },
      { name: 'Amoonguss', weather: ['sunny', 'cloudy'] },
      { name: 'Shiinotic', weather: ['sunny', 'cloudy'] },
    ],
  },
  {
    base: 500,
    weatherBoost: 625,
    starPiece: 750,
    both: 938,
    accentClass: 'tier-500',
    pokemon: [
      { name: 'Paras', weather: ['sunny', 'rainy'] },
      { name: 'Meowth', weather: ['partly-cloudy'] },
      { name: 'Delibird', weather: ['snow', 'windy'] },
      { name: 'Shroomish', weather: ['sunny'] },
      { name: 'Foongus', weather: ['sunny', 'cloudy'] },
      { name: 'Morelull', weather: ['sunny', 'cloudy'] },
    ],
  },
];

/**
 * Normalized lowercase species/form lookup map for all Extra Catch Stardust Pokémon.
 */
export const EXTRA_STARDUST_MAP: Record<string, ExtraStardustInfo> = STARDUST_TIERS.reduce(
  (acc, tier) => {
    for (const p of tier.pokemon) {
      const key = p.name.toLowerCase().trim();
      acc[key] = {
        canonicalName: p.name,
        base: tier.base,
        weatherBoost: tier.weatherBoost,
        starPiece: tier.starPiece,
        both: tier.both,
        weather: p.weather,
      };
    }
    return acc;
  },
  {} as Record<string, ExtraStardustInfo>
);

function normalizeForSpecialLookup(rawName: string): string {
  return (rawName || '')
    .toLowerCase()
    .replace(/\b(dynamax|gigantamax|g-?max|shadow|mega|primal|clone|armored)\b/gi, ' ')
    .replace(/\bwearing\b.*$/i, ' ')
    .replace(/\bwith\b.*$/i, ' ')
    .replace(/\((?:holiday|costume|event|party|hat|ribbon|scarf|bow)[^)]*\)/gi, ' ')
    .replace(/[.'’]/g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Looks up whether a Pokémon awards Extra Catch Stardust (500–2,100 base).
 * Handles costume suffixes (e.g. "Delibird wearing holiday ribbon") and Alolan Meowth/Persian accurately.
 */
export function getExtraStardustInfo(rawName: string): ExtraStardustInfo | null {
  if (!rawName) return null;
  const normalized = normalizeForSpecialLookup(rawName);
  if (!normalized) return null;

  // Direct match (handles "alolan meowth" -> 750 vs "meowth" -> 500)
  if (EXTRA_STARDUST_MAP[normalized]) {
    return EXTRA_STARDUST_MAP[normalized];
  }

  // Galarian Meowth does NOT give bonus Stardust; avoid false positive on base Meowth
  if (/\bgalarian\b/i.test(normalized)) {
    return null;
  }

  // Check without regional prefix if not explicitly Galarian/Hisuian/Paldean
  const stripped = normalized.replace(/\b(alolan|galarian|hisuian|paldean)\b/gi, '').trim();
  if (stripped && EXTRA_STARDUST_MAP[stripped]) {
    return EXTRA_STARDUST_MAP[stripped];
  }

  return null;
}

export interface RegionalWidgetPokemon {
  name: string;
  region: 'europe' | 'north-america' | 'latin-america' | 'asia-oceania' | 'africa' | 'hemisphere';
  gen: string;
  area: Record<Language, string>;
  note: Record<Language, string>;
  emoji: string;
  method: Record<Language, string>;
}

/**
 * 27 wild/egg/hemisphere regional Pokémon displayed in RegionalPokemonInteractiveWidget.
 */
export const REGIONAL_POKEMON_WIDGET_DATA: RegionalWidgetPokemon[] = [
  // EUROPE & UK
  {
    name: 'Mr-Mime',
    region: 'europe',
    gen: 'Gen 1',
    area: { cs: 'Celá Evropa', en: 'Entire Europe', ja: 'ヨーロッパ全域', ru: 'Вся Европа' },
    note: {
      cs: 'Běžný ve volné přírodě napříč celou Evropou včetně ČR a Slovenska.',
      en: 'Common wild spawn across entire Europe including UK and Scandinavia.',
      ja: 'イギリスや北欧を含むヨーロッパ全域で出現。',
      ru: 'Обычный дикий спавн по всей Европе.',
    },
    emoji: '🇪🇺',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Mime-Jr',
    region: 'europe',
    gen: 'Gen 4',
    area: { cs: 'Evropa (5km Vejce)', en: 'Europe (5km Eggs)', ja: 'ヨーロッパ（5kmタマゴ）', ru: 'Европа (5 км яйца)' },
    note: {
      cs: 'Líhne se výhradně z 5km vajec získaných z evropských Pokéstopů.',
      en: 'Hatches exclusively from 5km eggs obtained from European PokéStops.',
      ja: 'ヨーロッパのポケストップから入手した5kmタマゴからのみ孵化。',
      ru: 'Вылупляется только из 5 км яиц с европейских покестопов.',
    },
    emoji: '🥚',
    method: { cs: '5km Vejce', en: '5km Eggs', ja: '5kmタマゴ', ru: '5 км яйца' },
  },
  {
    name: 'Klefki',
    region: 'europe',
    gen: 'Gen 6',
    area: { cs: 'Francie & Příhraničí', en: 'France & Border Regions', ja: 'フランスおよび国境周辺', ru: 'Франция и приграничье' },
    note: {
      cs: 'Francie, Monako, jih Anglie, část Belgie, Švýcarska a severního Španělska.',
      en: 'France, Monaco, southern UK coast, parts of Belgium, Switzerland, and northern Spain.',
      ja: 'フランス、モナコ、英国南部沿岸、ベルギー・スイスの一部など。',
      ru: 'Франция, Монако, юг Англии, части Бельгии и Швейцарии.',
    },
    emoji: '🇫🇷',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Stonjourner',
    region: 'europe',
    gen: 'Gen 8',
    area: { cs: 'Velká Británie & Irsko', en: 'United Kingdom & Ireland', ja: 'イギリス・アイルランド', ru: 'Великобритания и Ирландия' },
    note: {
      cs: 'Exkluzivně na Britských ostrovech (Anglie, Skotsko, Wales, Severní Irsko, Irsko).',
      en: 'Exclusively found on the British Isles (England, Scotland, Wales, Ireland).',
      ja: 'ブリテン諸島（イングランド、スコットランド、ウェールズ、アイルランド）限定。',
      ru: 'Эксклюзив Британских островов (Англия, Шотландия, Уэльс, Ирландия).',
    },
    emoji: '🇬🇧',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },

  // NORTH AMERICA
  {
    name: 'Tauros',
    region: 'north-america',
    gen: 'Gen 1',
    area: { cs: 'USA & Jižní Kanada', en: 'USA & Southern Canada', ja: 'アメリカ・カナダ南部', ru: 'США и Южная Канада' },
    note: {
      cs: 'Běžný divoký spawn v kontinentálních USA a jižní Kanadě.',
      en: 'Common wild spawn across continental USA and southern Canada.',
      ja: 'アメリカ本土およびカナダ南部で野生出現。',
      ru: 'Обычный дикий спавн в США и на юге Канады.',
    },
    emoji: '🇺🇸',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Bouffalant',
    region: 'north-america',
    gen: 'Gen 5',
    area: { cs: 'Oblast New York City', en: 'New York City Tri-State', ja: 'ニューヨーク都市圏周辺', ru: 'Окрестности Нью-Йорка' },
    note: {
      cs: 'New York, New Jersey, Connecticut, východní Pennsylvania, Maryland, DC.',
      en: 'New York, New Jersey, Connecticut, Eastern PA, Maryland, Delaware, DC.',
      ja: 'ニューヨーク、ニュージャージー、コネチカットなど東海岸中部に限定。',
      ru: 'Нью-Йорк, Нью-Джерси, Коннектикут, Мэриленд, Вашингтон.',
    },
    emoji: '🗽',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Carnivine',
    region: 'north-america',
    gen: 'Gen 4',
    area: { cs: 'Jihovýchod USA', en: 'US Southeast', ja: 'アメリカ南東部', ru: 'Юго-восток США' },
    note: {
      cs: 'Florida, Georgia, Severní a Jižní Karolína, Alabama.',
      en: 'Florida, Georgia, North/South Carolina, Alabama.',
      ja: 'フロリダ州、ジョージア州、カロライナ州、アラバマ州など。',
      ru: 'Флорида, Джорджия, Каролина, Алабама.',
    },
    emoji: '🌴',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Pachirisu',
    region: 'north-america',
    gen: 'Gen 4',
    area: { cs: 'Aljaška, Severní Kanada & Sibiř', en: 'Alaska, North Canada & Siberia', ja: 'アラスカ・カナダ北部・シベリア', ru: 'Аляска, Северная Канада и Сибирь' },
    note: {
      cs: 'Vysoké severní zeměpisné šířky (nad ~52° s.š.).',
      en: 'High northern latitudes above ~52°N.',
      ja: '北緯52度以上の高緯度地域に出現。',
      ru: 'Северные широты выше 52° с.ш.',
    },
    emoji: '❄️',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Comfey',
    region: 'north-america',
    gen: 'Gen 7',
    area: { cs: 'Havajské ostrovy', en: 'Hawaiian Islands', ja: 'ハワイ諸島', ru: 'Гавайские острова' },
    note: {
      cs: 'Exkluzivně na Havaji (Oahu, Maui, Big Island, Kauai).',
      en: 'Exclusive to the state of Hawaii.',
      ja: 'ハワイ諸島限定で出現。',
      ru: 'Эксклюзивно на Гавайских островах.',
    },
    emoji: '🌺',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Hawlucha',
    region: 'north-america',
    gen: 'Gen 6',
    area: { cs: 'Mexiko & Jihovýchod USA', en: 'Mexico & US Border', ja: 'メキシコおよび国境地帯', ru: 'Мексика и приграничье США' },
    note: {
      cs: 'Celé Mexiko s mírným přesahem do jižního Texasu a Kalifornie.',
      en: 'Throughout Mexico with slight bleed into southern Texas and SoCal.',
      ja: 'メキシコ全域およびテキサス・南カリフォルニアの境界部。',
      ru: 'Вся Мексика и юг Техаса/Калифорнии.',
    },
    emoji: '🇲🇽',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },

  // LATIN AMERICA & CARIBBEAN
  {
    name: 'Heracross',
    region: 'latin-america',
    gen: 'Gen 2',
    area: { cs: 'Střední & Jižní Amerika', en: 'Central & South America', ja: '中南米全域', ru: 'Центральная и Южная Америка' },
    note: {
      cs: 'Jižní Florida (pod 29° s.š.), jižní Texas, Mexiko a celá Jižní Amerika.',
      en: 'South Florida (below 29°N), South Texas, Mexico, and South America.',
      ja: '南フロリダ、南テキサス、メキシコ、中南米全域に出現。',
      ru: 'Южная Флорида, Южный Техас, Мексика и вся Южная Америка.',
    },
    emoji: '🇧🇷',
    method: { cs: 'Divočina & Mega Raidy', en: 'Wild & Mega Raids', ja: '野生＆メガレイド', ru: 'Дикий спавн и Мега-рейды' },
  },
  {
    name: 'Corsola',
    region: 'latin-america',
    gen: 'Gen 2',
    area: { cs: 'Tropické pobřeží & Karibik', en: 'Tropical Coasts & Caribbean', ja: '熱帯沿岸部・カリブ海', ru: 'Тропические побережья и Карибы' },
    note: {
      cs: 'Pobřežní oblasti mezi 31° s.š. a 26° j.š. (Florida, Karibik, Bali atd.).',
      en: 'Coasts between 31°N and 26°S latitudes.',
      ja: '北緯31度〜南緯26度の熱帯沿岸地域。',
      ru: 'Прибрежные зоны между 31° с.ш. и 26° ю.ш.',
    },
    emoji: '🏖️',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Maractus',
    region: 'latin-america',
    gen: 'Gen 5',
    area: { cs: 'Střední Amerika & Karibik', en: 'Central America & Caribbean', ja: '中米・カリブ海・南米北部', ru: 'Центральная Америка и Карибы' },
    note: {
      cs: 'Mexiko, Karibské ostrovy, Střední Amerika a sever Jižní Ameriky.',
      en: 'Mexico, Caribbean, Central America, and northern South America.',
      ja: 'メキシコ、中米、カリブ海諸島、南米北部。',
      ru: 'Мексика, Карибы, Центральная Америка.',
    },
    emoji: '🌵',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Flamigo',
    region: 'latin-america',
    gen: 'Gen 9',
    area: { cs: 'Karibik, Latinská Amerika & Florida', en: 'Caribbean, Latin America & Florida', ja: 'カリブ海・中南米・フロリダ', ru: 'Карибы, Латинская Америка и Флорида' },
    note: {
      cs: 'Karibik, jižní Florida a tropické zóny Jižní Ameriky.',
      en: 'Caribbean, South Florida, and tropical South America.',
      ja: 'カリブ海、南フロリダ、南米の熱帯エリア。',
      ru: 'Карибы, Южная Флорида и тропики Южной Америки.',
    },
    emoji: '🦩',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },

  // ASIA & OCEANIA
  {
    name: 'Farfetchd',
    region: 'asia-oceania',
    gen: 'Gen 1',
    area: { cs: 'Východní Asie', en: 'East Asia', ja: '東アジア', ru: 'Восточная Азия' },
    note: {
      cs: 'Japonsko, Jižní Korea, Tchaj-wan a Hongkong.',
      en: 'Japan, South Korea, Taiwan, and Hong Kong.',
      ja: '日本、韓国、台湾、香港で野生出現。',
      ru: 'Япония, Южная Корея, Тайвань и Гонконг.',
    },
    emoji: '🇯🇵',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Kangaskhan',
    region: 'asia-oceania',
    gen: 'Gen 1',
    area: { cs: 'Austrálie', en: 'Australia', ja: 'オーストラリア', ru: 'Австралия' },
    note: {
      cs: 'Běžný ve městech a parcích napříč Austrálií.',
      en: 'Common in parks and cities across Australia.',
      ja: 'オーストラリア全土の都市部や公園で出現。',
      ru: 'Обычен в городах и парках Австралии.',
    },
    emoji: '🇦🇺',
    method: { cs: 'Divočina & Mega Raidy', en: 'Wild & Mega Raids', ja: '野生＆メガレイド', ru: 'Дикий спавн и Мега-рейды' },
  },
  {
    name: 'Torkoal',
    region: 'asia-oceania',
    gen: 'Gen 3',
    area: { cs: 'Indie & Jihovýchodní Asie', en: 'India & Southeast Asia', ja: 'インド・東南アジア', ru: 'Индия и Юго-Восточная Азия' },
    note: {
      cs: 'Indie, Pákistán, Thajsko, Vietnam, Malajsie a SAE/Omán.',
      en: 'India, Pakistan, Thailand, Vietnam, Malaysia, UAE, Oman.',
      ja: 'インド、パキスタン、タイ、ベトナム、マレーシア、UAEなど。',
      ru: 'Индия, Пакистан, Таиланд, Вьетнам, Малайзия, ОАЭ.',
    },
    emoji: '🇮🇳',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Relicanth',
    region: 'asia-oceania',
    gen: 'Gen 3',
    area: { cs: 'Nový Zéland & Pacifické ostrovy', en: 'New Zealand & Pacific Islands', ja: 'ニュージーランド・太平洋諸島', ru: 'Новая Зеландия и острова' },
    note: {
      cs: 'Nový Zéland, Fidži, Samoa, Vanuatu a Cookovy ostrovy.',
      en: 'New Zealand, Fiji, Samoa, Vanuatu, and Cook Islands.',
      ja: 'ニュージーランド、フィジー、サモア、バヌアツなど。',
      ru: 'Новая Зеландия, Фиджи, Самоа, Вануату.',
    },
    emoji: '🇳🇿',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Chatot',
    region: 'asia-oceania',
    gen: 'Gen 4',
    area: { cs: 'Jižní polokoule', en: 'Southern Hemisphere', ja: '南半球全域', ru: 'Южное полушарие' },
    note: {
      cs: 'Všude pod rovníkem (Austrálie, Nový Zéland, jižní Afrika, Jižní Amerika).',
      en: 'Anywhere below the equator (Australia, NZ, South Africa, South America).',
      ja: '赤道以南の地域（豪州、NZ、南アフリカ、南米など）。',
      ru: 'Ниже экватора (Австралия, Южная Африка, Южная Америка).',
    },
    emoji: '🦜',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },

  // AFRICA & MEDITERRANEAN
  {
    name: 'Tropius',
    region: 'africa',
    gen: 'Gen 3',
    area: { cs: 'Afrika & Středomoří', en: 'Africa & Mediterranean', ja: 'アフリカ・地中海沿岸', ru: 'Африка и Средиземноморье' },
    note: {
      cs: 'Afrika, Blízký Východ, jih Španělska (Malaga, Gibraltar), Kréta a Kypr.',
      en: 'Africa, Middle East, southern Spain (Malaga/Gibraltar), Crete, Cyprus.',
      ja: 'アフリカ、中東、南スペイン（マラガ・ジブラルタル）、キプロスなど。',
      ru: 'Африка, Ближний Восток, юг Испании (Малага), Кипр.',
    },
    emoji: '🌍',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Sigilyph',
    region: 'africa',
    gen: 'Gen 5',
    area: { cs: 'Egypt, Řecko & Izrael', en: 'Egypt, Greece & Israel', ja: 'エジプト・ギリシャ・イスラエル', ru: 'Египет, Греция и Израиль' },
    note: {
      cs: 'Východní Středomoří: Egypt, Řecko, Kypr, Izrael a Jordánsko.',
      en: 'Eastern Mediterranean: Egypt, Greece, Cyprus, Israel, Jordan.',
      ja: '東地中海地域（エジプト、ギリシャ、キプロス、イスラエルなど）。',
      ru: 'Восточное Средиземноморье: Египет, Греция, Кипр, Израиль.',
    },
    emoji: '🏛️',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },

  // HEMISPHERE & PAIRS
  {
    name: 'Zangoose',
    region: 'hemisphere',
    gen: 'Gen 3',
    area: { cs: 'Evropa, Asie & Austrálie', en: 'Europe, Asia & Australia', ja: '欧州・アジア・豪州', ru: 'Европа, Азия и Австралия' },
    note: {
      cs: 'Východní polokoule. Rotuje v páru se Seviperem během eventů.',
      en: 'Eastern Hemisphere. Swaps with Seviper during special events.',
      ja: '東半球限定。イベント時にハブネークと入れ替わりあり。',
      ru: 'Восточное полушарие. Ротируется с Севипером.',
    },
    emoji: '⚔️',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Seviper',
    region: 'hemisphere',
    gen: 'Gen 3',
    area: { cs: 'Severní & Jižní Amerika, Afrika', en: 'Americas & Africa', ja: '南北アメリカ・アフリカ', ru: 'Америка и Африка' },
    note: {
      cs: 'Západní polokoule. Rotuje v páru se Zangoosem.',
      en: 'Western Hemisphere. Swaps with Zangoose.',
      ja: '西半球限定。ザングースと対になる存在。',
      ru: 'Западное полушарие. Ротируется с Зангусом.',
    },
    emoji: '🐍',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Heatmor',
    region: 'hemisphere',
    gen: 'Gen 5',
    area: { cs: 'Severní & Jižní Amerika', en: 'Western Hemisphere', ja: '西半球（南北アメリカ）', ru: 'Западное полушарие' },
    note: {
      cs: 'Americký kontinent. V páru s Durantem (Evropa/Asie/Austrálie).',
      en: 'Western Hemisphere. Paired with Durant (Eastern Hemisphere).',
      ja: '西半球限定。アイアントと対になる。',
      ru: 'Западное полушарие. В паре с Дюрантом.',
    },
    emoji: '🔥',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Durant',
    region: 'hemisphere',
    gen: 'Gen 5',
    area: { cs: 'Evropa, Asie & Austrálie', en: 'Eastern Hemisphere', ja: '東半球（欧州・アジア・豪州）', ru: 'Восточное полушарие' },
    note: {
      cs: 'Východní polokoule včetně ČR. V páru s Heatmorem.',
      en: 'Eastern Hemisphere including Europe. Paired with Heatmor.',
      ja: '東半球限定。ヨーロッパ・アジア・豪州で出現。',
      ru: 'Восточное полушарие включая Европу.',
    },
    emoji: '🐜',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Sawk',
    region: 'hemisphere',
    gen: 'Gen 5',
    area: { cs: 'Evropa, Asie & Austrálie', en: 'Europe, Asia & Australia', ja: '欧州・アジア・豪州', ru: 'Европа, Азия и Австралия' },
    note: {
      cs: 'Východní polokoule. V páru s Throhem (Ameriky/Afrika).',
      en: 'Eastern Hemisphere. Paired with Throh (Americas/Africa).',
      ja: '東半球限定。ナゲキと対になる。',
      ru: 'Восточное полушарие. В паре с Троу.',
    },
    emoji: '🥋',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
  {
    name: 'Throh',
    region: 'hemisphere',
    gen: 'Gen 5',
    area: { cs: 'Severní & Jižní Amerika, Afrika', en: 'Americas & Africa', ja: '南北アメリカ・アフリカ', ru: 'Америка и Африка' },
    note: {
      cs: 'Západní polokoule. V páru se Sawkem.',
      en: 'Western Hemisphere. Paired with Sawk.',
      ja: '西半球限定。ダゲキと対になる。',
      ru: 'Западное полушарие. В паре с Соуком.',
    },
    emoji: '🥋',
    method: { cs: 'Divočina', en: 'Wild Spawn', ja: '野生', ru: 'В дикой природе' },
  },
];

export interface RegionalTraitInfo {
  canonicalName: string;
  emoji: string;
  area: Record<Language, string>;
  region: string;
}

const RAID_REGIONAL_ENTRIES: RegionalTraitInfo[] = [
  {
    canonicalName: 'Uxie',
    emoji: '🌏',
    area: { cs: 'Asie & Pacifik', en: 'Asia-Pacific', ja: 'アジア太平洋', ru: 'Азия и Тихий океан' },
    region: 'asia-oceania',
  },
  {
    canonicalName: 'Mesprit',
    emoji: '🇪🇺',
    area: { cs: 'Evropa, Blízký východ, Afrika & Indie', en: 'Europe, Middle East, Africa & India', ja: '欧州・中東・アフリカ・インド', ru: 'Европа, Ближний Восток, Африка и Индия' },
    region: 'europe',
  },
  {
    canonicalName: 'Azelf',
    emoji: '🌎',
    area: { cs: 'Amerika & Grónsko', en: 'Americas & Greenland', ja: '南北アメリカ・グリーンランド', ru: 'Америка и Гренландия' },
    region: 'north-america',
  },
  {
    canonicalName: 'Kartana',
    emoji: '🧭',
    area: { cs: 'Severní polokoule', en: 'Northern Hemisphere', ja: '北半球', ru: 'Северное полушарие' },
    region: 'hemisphere',
  },
  {
    canonicalName: 'Celesteela',
    emoji: '🧭',
    area: { cs: 'Jižní polokoule', en: 'Southern Hemisphere', ja: '南半球', ru: 'Южное полушарие' },
    region: 'hemisphere',
  },
];

/**
 * Complete 32-species Regional Pokémon database (27 wild/egg/hemisphere + 5 raid regionals).
 */
export const REGIONAL_POKEMON_DB: Record<string, RegionalTraitInfo> = (() => {
  const db: Record<string, RegionalTraitInfo> = {};
  for (const item of REGIONAL_POKEMON_WIDGET_DATA) {
    const key = normalizeForSpecialLookup(item.name);
    db[key] = {
      canonicalName: item.name.replace(/-/g, ' '),
      emoji: item.emoji,
      area: item.area,
      region: item.region,
    };
  }
  for (const item of RAID_REGIONAL_ENTRIES) {
    const key = normalizeForSpecialLookup(item.canonicalName);
    db[key] = item;
  }
  return db;
})();

const NON_REGIONAL_GALARIAN_SPECIES = new Set(['mr mime', 'corsola', 'farfetchd']);

/**
 * Checks whether a Pokémon is a regional-exclusive species (32 species).
 * Excludes Galarian Mr. Mime, Galarian Corsola, and Galarian Farfetch'd (not geographically locked).
 */
export function getRegionalTraitInfo(rawName: string): RegionalTraitInfo | null {
  if (!rawName) return null;
  const normalized = normalizeForSpecialLookup(rawName);
  if (!normalized) return null;

  const isGalarian = /\bgalarian\b/i.test(normalized);
  const stripped = normalized
    .replace(/\b(alolan|galarian|hisuian|paldean)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (isGalarian && NON_REGIONAL_GALARIAN_SPECIES.has(stripped)) {
    return null;
  }

  return REGIONAL_POKEMON_DB[normalized] || REGIONAL_POKEMON_DB[stripped] || null;
}

/**
 * True Pokémon GO 400-Candy evolution costs keyed by base National Dex ID.
 * Supplements pokedexCatalog.json where evolution candy defaults to 25/100.
 */
export const HIGH_CANDY_EVOLUTION_COST: Record<number, number> = {
  129: 400, // Magikarp -> Gyarados
  320: 400, // Wailmer -> Wailord
  333: 400, // Swablu -> Altaria
  636: 400, // Larvesta -> Volcarona
  714: 400, // Noibat -> Noivern
  759: 400, // Stufful -> Bewear
  767: 400, // Wimpod -> Golisopod
  808: 400, // Meltan -> Melmetal
  848: 400, // Toxel -> Toxtricity
};
