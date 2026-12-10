import type { EventData } from '../components/EventCard';

export interface ThematicBackgroundOption {
  id: string;
  name: string;
  url: string;
  category: 'season' | 'tour' | 'community' | 'battle' | 'fest';
}

export const THEMATIC_BACKGROUNDS: ThematicBackgroundOption[] = [
  // Seasons
  { id: 'might-and-mastery-season', name: 'Might & Mastery Season', url: '/backgrounds/might-and-mastery-season.png', category: 'season' },
  { id: 'delightful-days-season', name: 'Delightful Days Season', url: '/backgrounds/delightful-days-season.png', category: 'season' },
  { id: 'dual-destiny-season', name: 'Dual Destiny Season', url: '/backgrounds/dual-destiny-season.png', category: 'season' },
  { id: 'tales-of-transformation', name: 'Tales of Transformation', url: '/backgrounds/tales-of-transformation.png', category: 'season' },

  // Flagship Festivals & Collaborations
  { id: '10th-anniversary-celebration-2026', name: '10th Anniversary 2026', url: '/backgrounds/10th-anniversary-celebration-2026.png', category: 'fest' },
  { id: 'gofest-2026-mewtwo-reactive', name: 'GO Fest 2026 (Mewtwo)', url: '/backgrounds/gofest-2026-mewtwo-reactive.png', category: 'fest' },
  { id: 'copenhagen-gofest-2026', name: 'GO Fest Copenhagen 2026', url: '/backgrounds/copenhagen-gofest-2026.png', category: 'fest' },
  { id: 'paris-gofest-2025', name: 'GO Fest Paris 2025', url: '/backgrounds/paris-gofest-2025.png', category: 'fest' },
  { id: 'osaka-gofest-2025', name: 'GO Fest Osaka 2025', url: '/backgrounds/osaka-gofest-2025.png', category: 'fest' },
  { id: 'jersey-city-gofest-2025', name: 'GO Fest Jersey City 2025', url: '/backgrounds/jersey-city-gofest-2025.png', category: 'fest' },
  { id: 'madrid-gofest-2024', name: 'GO Fest Madrid 2024', url: '/backgrounds/madrid-gofest-2024.png', category: 'fest' },
  { id: 'sendai-gofest-2024', name: 'GO Fest Sendai 2024', url: '/backgrounds/sendai-gofest-2024.png', category: 'fest' },
  { id: 'nyc-gofest-2024', name: 'GO Fest New York 2024', url: '/backgrounds/nyc-gofest-2024.png', category: 'fest' },
  { id: 'london-gofest-2023', name: 'GO Fest London 2023', url: '/backgrounds/london-gofest-2023.png', category: 'fest' },
  { id: 'nyc-gofest-2023', name: 'GO Fest New York 2023', url: '/backgrounds/nyc-gofest-2023.png', category: 'fest' },
  { id: 'osaka-gofest-2023', name: 'GO Fest Osaka 2023', url: '/backgrounds/osaka-gofest-2023.png', category: 'fest' },
  { id: 'pyeongchang-winter-festival-2026', name: 'Winter Festival 2026', url: '/backgrounds/pyeongchang-winter-festival-2026.png', category: 'fest' },
  { id: 'busan-fireworks-festival-2025', name: 'Busan Fireworks Festival', url: '/backgrounds/busan-fireworks-festival-2025.png', category: 'fest' },
  { id: 'dancing-in-the-moonlight-2026', name: 'Dancing in the Moonlight', url: '/backgrounds/dancing-in-the-moonlight-2026.png', category: 'fest' },
  { id: 'lego-collaboration-2026', name: 'LEGO Collaboration 2026', url: '/backgrounds/lego-collaboration-2026.png', category: 'fest' },
  { id: 'pokemon-concierge-celebration', name: 'Pokémon Concierge', url: '/backgrounds/pokemon-concierge-celebration.png', category: 'fest' },
  { id: 'pokemon-horizons-series', name: 'Pokémon Horizons', url: '/backgrounds/pokemon-horizons-series.png', category: 'fest' },
  { id: 'national-trust-uk-heritage', name: 'National Trust UK Heritage', url: '/backgrounds/national-trust-uk-heritage.png', category: 'fest' },
  { id: 'pokemon-center-stores-japan', name: 'Pokémon Center Japan', url: '/backgrounds/pokemon-center-stores-japan.png', category: 'fest' },

  // Tours, Wild Area, City Safari & Air Adventures
  { id: 'road-of-legends-2026', name: 'Road of Legends 2026', url: '/backgrounds/road-of-legends-2026.png', category: 'tour' },
  { id: 'wild-area-global-soundwave', name: 'Wild Area Global', url: '/backgrounds/wild-area-global-soundwave.png', category: 'tour' },
  { id: 'wild-area-global-2025', name: 'Wild Area Global 2025', url: '/backgrounds/wild-area-global-2025.png', category: 'tour' },
  { id: 'fukuoka-wild-area-2024', name: 'Wild Area Fukuoka 2024', url: '/backgrounds/fukuoka-wild-area-2024.png', category: 'tour' },
  { id: 'unova-enigma', name: 'GO Tour Unova Enigma', url: '/backgrounds/unova-enigma.png', category: 'tour' },
  { id: 'black-version-unova', name: 'Unova Black Version', url: '/backgrounds/black-version-unova.png', category: 'tour' },
  { id: 'white-version-unova', name: 'Unova White Version', url: '/backgrounds/white-version-unova.png', category: 'tour' },
  { id: 'los-angeles-unova-tour-2025', name: 'GO Tour Unova LA 2025', url: '/backgrounds/los-angeles-unova-tour-2025.png', category: 'tour' },
  { id: 'new-taipei-unova-tour', name: 'GO Tour Unova New Taipei', url: '/backgrounds/new-taipei-unova-tour.png', category: 'tour' },
  { id: 'los-angeles-sinnoh-tour', name: 'GO Tour Sinnoh LA', url: '/backgrounds/los-angeles-sinnoh-tour.png', category: 'tour' },
  { id: 'las-vegas-hoenn-tour', name: 'GO Tour Hoenn Las Vegas', url: '/backgrounds/las-vegas-hoenn-tour.png', category: 'tour' },
  { id: 'kalos-x-version', name: 'Kalos X Version', url: '/backgrounds/kalos-x-version.png', category: 'tour' },
  { id: 'sword-version-zacian', name: 'Sword Version Zacian', url: '/backgrounds/sword-version-zacian.png', category: 'tour' },
  { id: 'city-safari-milan-2025', name: 'City Safari Milan 2025', url: '/backgrounds/city-safari-milan-2025.png', category: 'tour' },
  { id: 'city-safari-mumbai-2025', name: 'City Safari Mumbai 2025', url: '/backgrounds/city-safari-mumbai-2025.png', category: 'tour' },
  { id: 'city-safari-singapore-2025', name: 'City Safari Singapore 2025', url: '/backgrounds/city-safari-singapore-2025.png', category: 'tour' },
  { id: 'city-safari-incheon-2024', name: 'City Safari Incheon 2024', url: '/backgrounds/city-safari-incheon-2024.png', category: 'tour' },
  { id: 'city-safari-jakarta-2024', name: 'City Safari Jakarta 2024', url: '/backgrounds/city-safari-jakarta-2024.png', category: 'tour' },
  { id: 'city-safari-tainan-2024', name: 'City Safari Tainan 2024', url: '/backgrounds/city-safari-tainan-2024.png', category: 'tour' },
  { id: 'sao-paulo-city-safari-2024', name: 'City Safari São Paulo 2024', url: '/backgrounds/sao-paulo-city-safari-2024.png', category: 'tour' },
  { id: 'city-safari-barcelona-2023', name: 'City Safari Barcelona 2023', url: '/backgrounds/city-safari-barcelona-2023.png', category: 'tour' },
  { id: 'city-safari-mexico-city-2023', name: 'City Safari Mexico City 2023', url: '/backgrounds/city-safari-mexico-city-2023.png', category: 'tour' },
  { id: 'city-safari-seoul-2023', name: 'City Safari Seoul 2023', url: '/backgrounds/city-safari-seoul-2023.png', category: 'tour' },
  { id: 'bali-air-adventures', name: 'Bali Air Adventures', url: '/backgrounds/bali-air-adventures.png', category: 'tour' },
  { id: 'jeju-island-air-adventures', name: 'Jeju Island Air Adventures', url: '/backgrounds/jeju-island-air-adventures.png', category: 'tour' },
  { id: 'surabaya-air-adventures', name: 'Surabaya Air Adventures', url: '/backgrounds/surabaya-air-adventures.png', category: 'tour' },
  { id: 'yogyakarta-air-adventures', name: 'Yogyakarta Air Adventures', url: '/backgrounds/yogyakarta-air-adventures.png', category: 'tour' },

  // Community Days
  { id: 'community-days-2026', name: 'Community Days 2026', url: '/backgrounds/community-days-2026.png', category: 'community' },
  { id: 'december-2024-community-day', name: 'December Community Day', url: '/backgrounds/december-2024-community-day.png', category: 'community' },

  // Battle, Raids, Legendaries, Teams & Championships
  { id: 'mega-evolution-matrix', name: 'Mega Evolution Matrix', url: '/backgrounds/mega-evolution-matrix.png', category: 'battle' },
  { id: 'max-finale-dark-skies', name: 'Max Finale Dark Skies', url: '/backgrounds/max-finale-dark-skies.png', category: 'battle' },
  { id: 'ultra-space-wormhole', name: 'Ultra Space Wormhole', url: '/backgrounds/ultra-space-wormhole.png', category: 'battle' },
  { id: 'kyurem-black-white-fusion', name: 'Kyurem Fusion', url: '/backgrounds/kyurem-black-white-fusion.png', category: 'battle' },
  { id: 'necrozma-solar-lunar-fusion', name: 'Necrozma Fusion', url: '/backgrounds/necrozma-solar-lunar-fusion.png', category: 'battle' },
  { id: 'solgaleo-sunburst', name: 'Solgaleo Sunburst', url: '/backgrounds/solgaleo-sunburst.png', category: 'battle' },
  { id: 'lunala-crescent', name: 'Lunala Crescent', url: '/backgrounds/lunala-crescent.png', category: 'battle' },
  { id: 'ancients-recovered-regis', name: 'Ancients Recovered (Regis)', url: '/backgrounds/ancients-recovered-regis.png', category: 'battle' },
  { id: 'pokemon-world-championships-2026', name: 'World Championships 2026', url: '/backgrounds/pokemon-world-championships-2026.png', category: 'battle' },
  { id: 'wcs-honolulu-2024', name: 'WCS Honolulu 2024', url: '/backgrounds/wcs-honolulu-2024.png', category: 'battle' },
  { id: 'team-valor-candela', name: 'Team Valor (Candela)', url: '/backgrounds/team-valor-candela.png', category: 'battle' },
  { id: 'team-mystic-blanche', name: 'Team Mystic (Blanche)', url: '/backgrounds/team-mystic-blanche.png', category: 'battle' },
  { id: 'team-instinct-spark', name: 'Team Instinct (Spark)', url: '/backgrounds/team-instinct-spark.png', category: 'battle' }
];

const BACKGROUND_BY_ID = new Map<string, string>(
  THEMATIC_BACKGROUNDS.map((bg) => [bg.id, bg.url])
);

function normalizeText(value: unknown): string {
  if (typeof value === 'string') return value.toLowerCase();
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>)
      .filter((v): v is string => typeof v === 'string')
      .join(' ')
      .toLowerCase();
  }
  return '';
}

/**
 * Automatically determine the best thematic background image from public/backgrounds/
 * for multi-pokemon events, seasonal summaries, tours, or festivals.
 * Returns null when no thematic background matches so callers can safely fall back
 * to elemental type gradients or default banners.
 */
export function resolveEventThematicBackground(event?: Partial<EventData>): string | null {
  if (!event) return null;

  const eventId = normalizeText(event.eventID).trim();
  const name = normalizeText(event.name);
  const heading = normalizeText(event.heading);
  const eventType = normalizeText(event.eventType).trim();
  const haystack = `${eventId} ${name} ${heading}`.trim();

  if (!haystack && !eventType) return null;

  // 0. Exact background ID match
  if (eventId && BACKGROUND_BY_ID.has(eventId)) {
    return BACKGROUND_BY_ID.get(eventId)!;
  }

  // 1. Explicit season matches
  if (haystack.includes('might-and-mastery') || haystack.includes('might and mastery') || haystack.includes('might & mastery')) {
    return '/backgrounds/might-and-mastery-season.png';
  }
  if (haystack.includes('delightful-days') || haystack.includes('delightful days')) {
    return '/backgrounds/delightful-days-season.png';
  }
  if (haystack.includes('dual-destiny') || haystack.includes('dual destiny')) {
    return '/backgrounds/dual-destiny-season.png';
  }
  if (haystack.includes('tales-of-transformation') || haystack.includes('tales of transformation')) {
    return '/backgrounds/tales-of-transformation.png';
  }

  // 2. Anniversaries, collaborations & special cultural festivals
  if (haystack.includes('10th-anniversary') || haystack.includes('10th anniversary') || /\banniversary\b/.test(haystack)) {
    return '/backgrounds/10th-anniversary-celebration-2026.png';
  }
  if (/\blego\b/.test(haystack)) {
    return '/backgrounds/lego-collaboration-2026.png';
  }
  if (haystack.includes('concierge')) {
    return '/backgrounds/pokemon-concierge-celebration.png';
  }
  if (haystack.includes('horizons')) {
    return '/backgrounds/pokemon-horizons-series.png';
  }
  if (haystack.includes('national trust') || haystack.includes('national-trust') || haystack.includes('uk heritage')) {
    return '/backgrounds/national-trust-uk-heritage.png';
  }
  if (haystack.includes('pokemon center') || haystack.includes('pokémon center') || haystack.includes('pokemon-center')) {
    return '/backgrounds/pokemon-center-stores-japan.png';
  }
  if (haystack.includes('busan') || haystack.includes('fireworks')) {
    return '/backgrounds/busan-fireworks-festival-2025.png';
  }
  if (
    haystack.includes('dancing in the moonlight') ||
    haystack.includes('dancing-in-the-moonlight') ||
    haystack.includes('moonlight') ||
    haystack.includes('harvest moon') ||
    haystack.includes('lunar new year')
  ) {
    return '/backgrounds/dancing-in-the-moonlight-2026.png';
  }

  // 3. GO Fest (city-specific first, then Global/Reactive fallback)
  if (eventType.includes('go-fest') || eventType.includes('gofest') || /\bgo[\s-]*fest\b/.test(haystack) || haystack.includes('gofest')) {
    if (haystack.includes('copenhagen')) return '/backgrounds/copenhagen-gofest-2026.png';
    if (haystack.includes('jersey city') || haystack.includes('jersey-city')) return '/backgrounds/jersey-city-gofest-2025.png';
    if (haystack.includes('paris')) return '/backgrounds/paris-gofest-2025.png';
    if (haystack.includes('madrid')) return '/backgrounds/madrid-gofest-2024.png';
    if (haystack.includes('sendai')) return '/backgrounds/sendai-gofest-2024.png';
    if (haystack.includes('london')) return '/backgrounds/london-gofest-2023.png';
    if (haystack.includes('osaka')) {
      return haystack.includes('2023') ? '/backgrounds/osaka-gofest-2023.png' : '/backgrounds/osaka-gofest-2025.png';
    }
    if (haystack.includes('new york') || /\bnyc\b/.test(haystack)) {
      return haystack.includes('2023') ? '/backgrounds/nyc-gofest-2023.png' : '/backgrounds/nyc-gofest-2024.png';
    }
    return '/backgrounds/gofest-2026-mewtwo-reactive.png';
  }

  // 4. City Safari (city-specific first, then generic fallback)
  if (eventType.includes('safari') || /\bcity[\s-]*safari\b/.test(haystack) || haystack.includes('safari zone')) {
    if (haystack.includes('barcelona')) return '/backgrounds/city-safari-barcelona-2023.png';
    if (haystack.includes('incheon')) return '/backgrounds/city-safari-incheon-2024.png';
    if (haystack.includes('jakarta')) return '/backgrounds/city-safari-jakarta-2024.png';
    if (haystack.includes('mexico') || haystack.includes('cdmx')) return '/backgrounds/city-safari-mexico-city-2023.png';
    if (haystack.includes('milan') || haystack.includes('milano')) return '/backgrounds/city-safari-milan-2025.png';
    if (haystack.includes('mumbai')) return '/backgrounds/city-safari-mumbai-2025.png';
    if (haystack.includes('seoul')) return '/backgrounds/city-safari-seoul-2023.png';
    if (haystack.includes('singapore')) return '/backgrounds/city-safari-singapore-2025.png';
    if (haystack.includes('tainan')) return '/backgrounds/city-safari-tainan-2024.png';
    if (haystack.includes('sao paulo') || haystack.includes('são paulo') || haystack.includes('sao-paulo')) {
      return '/backgrounds/sao-paulo-city-safari-2024.png';
    }
    return '/backgrounds/city-safari-milan-2025.png';
  }

  // 5. Air Adventures (regional events)
  if (haystack.includes('air adventures') || haystack.includes('air-adventures')) {
    if (haystack.includes('jeju')) return '/backgrounds/jeju-island-air-adventures.png';
    if (haystack.includes('surabaya')) return '/backgrounds/surabaya-air-adventures.png';
    if (haystack.includes('yogyakarta')) return '/backgrounds/yogyakarta-air-adventures.png';
    return '/backgrounds/bali-air-adventures.png';
  }

  // 6. Wild Area
  if (eventType === 'wild-area' || eventType.includes('wild-area') || /\bwild[\s-]*area\b/.test(haystack)) {
    if (haystack.includes('fukuoka')) return '/backgrounds/fukuoka-wild-area-2024.png';
    if (haystack.includes('2025')) return '/backgrounds/wild-area-global-2025.png';
    return '/backgrounds/wild-area-global-soundwave.png';
  }

  // 7. World Championships (WCS)
  if (
    haystack.includes('world championships') ||
    haystack.includes('world-championships') ||
    /\bwcs\b/.test(haystack)
  ) {
    if (haystack.includes('honolulu') || haystack.includes('2024')) {
      return '/backgrounds/wcs-honolulu-2024.png';
    }
    return '/backgrounds/pokemon-world-championships-2026.png';
  }

  // 8. GO Tour, Road of Legends & Version Themes
  if (haystack.includes('road of legends') || haystack.includes('road-of-legends')) {
    return '/backgrounds/road-of-legends-2026.png';
  }
  if (haystack.includes('black version') || haystack.includes('black-version')) {
    return '/backgrounds/black-version-unova.png';
  }
  if (haystack.includes('white version') || haystack.includes('white-version')) {
    return '/backgrounds/white-version-unova.png';
  }
  if (
    haystack.includes('sword version') ||
    haystack.includes('sword-version') ||
    haystack.includes('crowned sword') ||
    /\bzacian\b/.test(haystack)
  ) {
    return '/backgrounds/sword-version-zacian.png';
  }
  if (
    haystack.includes('kalos') ||
    haystack.includes('x version') ||
    haystack.includes('x-version') ||
    /\bxerneas\b/.test(haystack)
  ) {
    return '/backgrounds/kalos-x-version.png';
  }
  if (haystack.includes('sinnoh') && (haystack.includes('tour') || haystack.includes('los angeles') || haystack.includes('road to'))) {
    return '/backgrounds/los-angeles-sinnoh-tour.png';
  }
  if (
    (haystack.includes('hoenn') && (haystack.includes('tour') || haystack.includes('las vegas') || haystack.includes('primal'))) ||
    (haystack.includes('las vegas') && haystack.includes('tour'))
  ) {
    return '/backgrounds/las-vegas-hoenn-tour.png';
  }
  if (haystack.includes('unova')) {
    if (haystack.includes('los angeles') || haystack.includes('los-angeles')) {
      return '/backgrounds/los-angeles-unova-tour-2025.png';
    }
    if (haystack.includes('taipei') || haystack.includes('new-taipei')) {
      return '/backgrounds/new-taipei-unova-tour.png';
    }
    return '/backgrounds/unova-enigma.png';
  }
  if (eventType.includes('go-tour') || /\bgo[\s-]*tour\b/.test(haystack)) {
    return '/backgrounds/road-of-legends-2026.png';
  }

  // 9. Team Leader Themes
  if (haystack.includes('team valor') || haystack.includes('team-valor') || /\bcandela\b/.test(haystack)) {
    return '/backgrounds/team-valor-candela.png';
  }
  if (haystack.includes('team mystic') || haystack.includes('team-mystic') || /\bblanche\b/.test(haystack)) {
    return '/backgrounds/team-mystic-blanche.png';
  }
  if (haystack.includes('team instinct') || haystack.includes('team-instinct') || /\bspark\b/.test(haystack)) {
    return '/backgrounds/team-instinct-spark.png';
  }

  // 10. Legendary Fusions, Regis & Ultra Space
  if (haystack.includes('necrozma') || haystack.includes('dusk mane') || haystack.includes('dawn wings')) {
    return '/backgrounds/necrozma-solar-lunar-fusion.png';
  }
  if (haystack.includes('solgaleo')) {
    return '/backgrounds/solgaleo-sunburst.png';
  }
  if (haystack.includes('lunala')) {
    return '/backgrounds/lunala-crescent.png';
  }
  if (haystack.includes('kyurem')) {
    return '/backgrounds/kyurem-black-white-fusion.png';
  }
  if (
    haystack.includes('ancients recovered') ||
    haystack.includes('ancients-recovered') ||
    /\bregi(rock|ice|steel|gigas|eleki|drago)\b/.test(haystack)
  ) {
    return '/backgrounds/ancients-recovered-regis.png';
  }
  if (
    haystack.includes('ultra unlock') ||
    haystack.includes('ultra-unlock') ||
    haystack.includes('wormhole') ||
    haystack.includes('ultra beast') ||
    haystack.includes('ultra-beast') ||
    haystack.includes('ultra space')
  ) {
    return '/backgrounds/ultra-space-wormhole.png';
  }

  // 11. Community Day
  if (eventType === 'community-day' || haystack.includes('community day') || haystack.includes('community-day')) {
    if (haystack.includes('december')) {
      return '/backgrounds/december-2024-community-day.png';
    }
    return '/backgrounds/community-days-2026.png';
  }

  // 12. Winter / Holiday seasonal events
  if (
    haystack.includes('winter') ||
    haystack.includes('pyeongchang') ||
    haystack.includes('holiday') ||
    haystack.includes('christmas') ||
    haystack.includes('new year')
  ) {
    return '/backgrounds/pyeongchang-winter-festival-2026.png';
  }

  // 13. Mega Evolution
  if (eventType.includes('mega') || /\bmega\b/.test(haystack)) {
    return '/backgrounds/mega-evolution-matrix.png';
  }

  // 14. Max Battles / Dynamax / Gigantamax / Dark Skies
  if (
    eventType.includes('max') ||
    /\b(dynamax|gigantamax|max[\s-]*finale|max[\s-]*battle|max[\s-]*monday|dark[\s-]*skies|eternatus)\b/.test(haystack)
  ) {
    return '/backgrounds/max-finale-dark-skies.png';
  }

  // 15. Team GO Rocket / Shadow Takeover
  if (
    eventType.includes('rocket') ||
    haystack.includes('team go rocket') ||
    haystack.includes('team rocket') ||
    haystack.includes('rocket takeover') ||
    haystack.includes('taken over')
  ) {
    return '/backgrounds/max-finale-dark-skies.png';
  }

  // 16. Generic season fallback
  if (eventType === 'season' || /\bseason\b/.test(haystack)) {
    return '/backgrounds/might-and-mastery-season.png';
  }

  return null;
}
