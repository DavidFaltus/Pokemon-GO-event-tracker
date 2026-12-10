import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { resolveEventThematicBackground, THEMATIC_BACKGROUNDS } from './thematicBackgroundResolver';

describe('thematicBackgroundResolver', () => {
  it('returns null when event is undefined or empty', () => {
    expect(resolveEventThematicBackground(undefined)).toBeNull();
    expect(resolveEventThematicBackground({})).toBeNull();
  });

  it('keeps THEMATIC_BACKGROUNDS in 100% sync with public/backgrounds/*.png', () => {
    const bgDir = path.resolve(process.cwd(), 'public', 'backgrounds');
    const diskFiles = fs
      .readdirSync(bgDir)
      .filter((f) => f.endsWith('.png'))
      .sort();

    const mappedFiles = THEMATIC_BACKGROUNDS.map((b) => path.basename(b.url)).sort();
    const uniqueIds = new Set(THEMATIC_BACKGROUNDS.map((b) => b.id));

    expect(uniqueIds.size).toBe(THEMATIC_BACKGROUNDS.length);
    expect(mappedFiles).toEqual(diskFiles);
    expect(THEMATIC_BACKGROUNDS.length).toBe(diskFiles.length);
  });

  it('resolves exact background IDs directly', () => {
    for (const bg of THEMATIC_BACKGROUNDS) {
      expect(resolveEventThematicBackground({ eventID: bg.id })).toBe(bg.url);
    }
  });

  describe('seasons', () => {
    it('detects Might and Mastery season background from event name', () => {
      const bg = resolveEventThematicBackground({
        name: 'Season of Might & Mastery',
        eventID: 'might-and-mastery-season',
        eventType: 'season'
      });
      expect(bg).toBe('/backgrounds/might-and-mastery-season.png');
    });

    it('detects Delightful Days season background from eventID', () => {
      const bg = resolveEventThematicBackground({
        name: 'Delightful Days',
        eventID: 'delightful-days-season-2026',
        eventType: 'season'
      });
      expect(bg).toBe('/backgrounds/delightful-days-season.png');
    });

    it('detects Dual Destiny and Tales of Transformation seasons', () => {
      expect(resolveEventThematicBackground({ name: 'Dual Destiny', eventType: 'season' })).toBe(
        '/backgrounds/dual-destiny-season.png'
      );
      expect(resolveEventThematicBackground({ name: 'Tales of Transformation', eventType: 'season' })).toBe(
        '/backgrounds/tales-of-transformation.png'
      );
    });

    it('falls back to current season background for generic season events', () => {
      expect(resolveEventThematicBackground({ name: 'New Season Update', eventType: 'season' })).toBe(
        '/backgrounds/might-and-mastery-season.png'
      );
    });
  });

  describe('festivals, 10th anniversary, and collaborations', () => {
    it('detects 10th Anniversary celebration', () => {
      expect(
        resolveEventThematicBackground({
          name: 'Pokémon GO 10th Anniversary Celebration',
          eventID: 'pogo-10th-anniversary-event'
        })
      ).toBe('/backgrounds/10th-anniversary-celebration-2026.png');
    });

    it('detects collaboration and cultural event themes', () => {
      expect(resolveEventThematicBackground({ name: 'LEGO Pokémon Collaboration' })).toBe(
        '/backgrounds/lego-collaboration-2026.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon Concierge Celebration Event' })).toBe(
        '/backgrounds/pokemon-concierge-celebration.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon Horizons: The Series Event' })).toBe(
        '/backgrounds/pokemon-horizons-series.png'
      );
      expect(resolveEventThematicBackground({ name: 'National Trust Heritage Weekend' })).toBe(
        '/backgrounds/national-trust-uk-heritage.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon Center Japan Stamp Rally' })).toBe(
        '/backgrounds/pokemon-center-stores-japan.png'
      );
      expect(resolveEventThematicBackground({ name: 'Busan Fireworks Festival' })).toBe(
        '/backgrounds/busan-fireworks-festival-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'Dancing in the Moonlight Event' })).toBe(
        '/backgrounds/dancing-in-the-moonlight-2026.png'
      );
    });
  });

  describe('GO Fest', () => {
    it('detects city-specific GO Fest backgrounds', () => {
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2026: Copenhagen' })).toBe(
        '/backgrounds/copenhagen-gofest-2026.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2025: Jersey City' })).toBe(
        '/backgrounds/jersey-city-gofest-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2025: Paris' })).toBe(
        '/backgrounds/paris-gofest-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2024: Madrid' })).toBe(
        '/backgrounds/madrid-gofest-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2024: Sendai' })).toBe(
        '/backgrounds/sendai-gofest-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2023: London' })).toBe(
        '/backgrounds/london-gofest-2023.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2025: Osaka' })).toBe(
        '/backgrounds/osaka-gofest-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2023: Osaka' })).toBe(
        '/backgrounds/osaka-gofest-2023.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2024: New York City' })).toBe(
        '/backgrounds/nyc-gofest-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Fest 2023: NYC' })).toBe(
        '/backgrounds/nyc-gofest-2023.png'
      );
    });

    it('falls back to reactive GO Fest 2026 background for Global GO Fest', () => {
      expect(
        resolveEventThematicBackground({
          name: 'Pokémon GO Fest 2026: Global',
          eventType: 'go-fest'
        })
      ).toBe('/backgrounds/gofest-2026-mewtwo-reactive.png');
    });
  });

  describe('City Safari & Air Adventures', () => {
    it('detects all City Safari cities and fallback', () => {
      expect(resolveEventThematicBackground({ name: 'Pokémon GO City Safari: Barcelona' })).toBe(
        '/backgrounds/city-safari-barcelona-2023.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Incheon' })).toBe(
        '/backgrounds/city-safari-incheon-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Jakarta' })).toBe(
        '/backgrounds/city-safari-jakarta-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Mexico City' })).toBe(
        '/backgrounds/city-safari-mexico-city-2023.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Milan' })).toBe(
        '/backgrounds/city-safari-milan-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Mumbai' })).toBe(
        '/backgrounds/city-safari-mumbai-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Seoul' })).toBe(
        '/backgrounds/city-safari-seoul-2023.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Singapore' })).toBe(
        '/backgrounds/city-safari-singapore-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari Tainan' })).toBe(
        '/backgrounds/city-safari-tainan-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'City Safari São Paulo' })).toBe(
        '/backgrounds/sao-paulo-city-safari-2024.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO City Safari 2026' })).toBe(
        '/backgrounds/city-safari-milan-2025.png'
      );
    });

    it('detects Air Adventures cities', () => {
      expect(resolveEventThematicBackground({ name: 'Pikachu Air Adventures: Bali' })).toBe(
        '/backgrounds/bali-air-adventures.png'
      );
      expect(resolveEventThematicBackground({ name: 'Air Adventures Jeju Island' })).toBe(
        '/backgrounds/jeju-island-air-adventures.png'
      );
      expect(resolveEventThematicBackground({ name: 'Air Adventures Surabaya' })).toBe(
        '/backgrounds/surabaya-air-adventures.png'
      );
      expect(resolveEventThematicBackground({ name: 'Air Adventures Yogyakarta' })).toBe(
        '/backgrounds/yogyakarta-air-adventures.png'
      );
    });
  });

  describe('Wild Area, GO Tour, and World Championships', () => {
    it('detects Wild Area global and city backgrounds', () => {
      expect(
        resolveEventThematicBackground({
          name: 'Wild Area Global 2026',
          eventID: 'wild-area-global',
          eventType: 'wild-area'
        })
      ).toBe('/backgrounds/wild-area-global-soundwave.png');

      expect(resolveEventThematicBackground({ name: 'Pokémon GO Wild Area: Global 2025' })).toBe(
        '/backgrounds/wild-area-global-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Wild Area: Fukuoka' })).toBe(
        '/backgrounds/fukuoka-wild-area-2024.png'
      );
    });

    it('detects GO Tour regional and version themes', () => {
      expect(resolveEventThematicBackground({ name: 'GO Tour: Unova – Los Angeles' })).toBe(
        '/backgrounds/los-angeles-unova-tour-2025.png'
      );
      expect(resolveEventThematicBackground({ name: 'GO Tour: Unova – New Taipei City' })).toBe(
        '/backgrounds/new-taipei-unova-tour.png'
      );
      expect(resolveEventThematicBackground({ name: 'Road to Unova: Global' })).toBe(
        '/backgrounds/unova-enigma.png'
      );
      expect(resolveEventThematicBackground({ name: 'GO Tour: Unova Black Version' })).toBe(
        '/backgrounds/black-version-unova.png'
      );
      expect(resolveEventThematicBackground({ name: 'GO Tour: Unova White Version' })).toBe(
        '/backgrounds/white-version-unova.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Tour: Sinnoh – Los Angeles' })).toBe(
        '/backgrounds/los-angeles-sinnoh-tour.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Tour: Hoenn – Las Vegas' })).toBe(
        '/backgrounds/las-vegas-hoenn-tour.png'
      );
      expect(resolveEventThematicBackground({ name: 'Pokémon GO Tour: Kalos' })).toBe(
        '/backgrounds/kalos-x-version.png'
      );
      expect(resolveEventThematicBackground({ name: 'Crowned Sword Zacian Raid Day' })).toBe(
        '/backgrounds/sword-version-zacian.png'
      );
      expect(resolveEventThematicBackground({ name: 'Road of Legends 2026' })).toBe(
        '/backgrounds/road-of-legends-2026.png'
      );
    });

    it('detects Pokémon World Championships backgrounds', () => {
      expect(resolveEventThematicBackground({ name: 'Pokémon World Championships 2026 Celebration' })).toBe(
        '/backgrounds/pokemon-world-championships-2026.png'
      );
      expect(resolveEventThematicBackground({ name: '2024 Pokémon World Championships Honolulu' })).toBe(
        '/backgrounds/wcs-honolulu-2024.png'
      );
    });
  });

  describe('battle, teams, legendaries, community days, and rocket', () => {
    it('detects Team Valor, Mystic, and Instinct themes without false positives', () => {
      expect(resolveEventThematicBackground({ name: 'Team Valor Celebration with Candela' })).toBe(
        '/backgrounds/team-valor-candela.png'
      );
      expect(resolveEventThematicBackground({ name: 'Team Mystic Blanche Research' })).toBe(
        '/backgrounds/team-mystic-blanche.png'
      );
      expect(resolveEventThematicBackground({ name: 'An Instinctive Hero: Spark' })).toBe(
        '/backgrounds/team-instinct-spark.png'
      );
      expect(resolveEventThematicBackground({ name: 'Sparkling Sands Spotlight Hour' })).toBeNull();
    });

    it('detects Necrozma, Solgaleo, Lunala, Kyurem, Regis, and Ultra Space', () => {
      expect(resolveEventThematicBackground({ name: 'Dusk Mane Necrozma Raid Day' })).toBe(
        '/backgrounds/necrozma-solar-lunar-fusion.png'
      );
      expect(resolveEventThematicBackground({ name: 'Solgaleo Raid Hour' })).toBe(
        '/backgrounds/solgaleo-sunburst.png'
      );
      expect(resolveEventThematicBackground({ name: 'Lunala Raid Hour' })).toBe(
        '/backgrounds/lunala-crescent.png'
      );
      expect(resolveEventThematicBackground({ name: 'Black Kyurem Raid Day' })).toBe(
        '/backgrounds/kyurem-black-white-fusion.png'
      );
      expect(resolveEventThematicBackground({ name: 'Ancients Recovered: Regieleki & Regidrago' })).toBe(
        '/backgrounds/ancients-recovered-regis.png'
      );
      expect(resolveEventThematicBackground({ name: 'Ultra Unlock: Better Together' })).toBe(
        '/backgrounds/ultra-space-wormhole.png'
      );
    });

    it('detects Community Day and December Community Day backgrounds', () => {
      expect(
        resolveEventThematicBackground({
          name: 'Tepig Community Day Classic',
          eventID: 'tepig-community-day',
          eventType: 'community-day'
        })
      ).toBe('/backgrounds/community-days-2026.png');

      expect(
        resolveEventThematicBackground({
          name: 'December Community Day 2025',
          eventType: 'community-day'
        })
      ).toBe('/backgrounds/december-2024-community-day.png');
    });

    it('detects Winter/Holiday, Mega, Max Battles, and Team GO Rocket', () => {
      expect(resolveEventThematicBackground({ name: 'Winter Holiday Part 1' })).toBe(
        '/backgrounds/pyeongchang-winter-festival-2026.png'
      );
      expect(resolveEventThematicBackground({ name: 'Mega Rayquaza Raid Day' })).toBe(
        '/backgrounds/mega-evolution-matrix.png'
      );
      expect(resolveEventThematicBackground({ name: 'Gigantamax Lapras Max Battle Day' })).toBe(
        '/backgrounds/max-finale-dark-skies.png'
      );
      expect(
        resolveEventThematicBackground({
          name: 'Team GO Rocket Takeover',
          eventType: 'team-go-rocket'
        })
      ).toBe('/backgrounds/max-finale-dark-skies.png');
    });

    it('returns null safely for non-thematic events and avoids substring false positives', () => {
      expect(
        resolveEventThematicBackground({
          name: 'Yanmega Spotlight Hour',
          eventID: 'yanmega-spotlight-hour',
          eventType: 'pokemon-spotlight-hour'
        })
      ).toBeNull();
      expect(
        resolveEventThematicBackground({
          name: 'Meganium Raid Hour',
          eventID: 'meganium-raid-hour',
          eventType: 'raid-hour'
        })
      ).toBeNull();
      expect(
        resolveEventThematicBackground({
          name: 'Heatran Five-Star Raids',
          eventID: 'heatran-raids',
          eventType: 'raid-battles'
        })
      ).toBeNull();
    });
  });

  it('provides a rich list of thematic backgrounds for UI picker', () => {
    expect(THEMATIC_BACKGROUNDS.length).toBeGreaterThan(50);
    expect(THEMATIC_BACKGROUNDS.some((b) => b.id === 'might-and-mastery-season')).toBe(true);
    expect(THEMATIC_BACKGROUNDS.some((b) => b.id === '10th-anniversary-celebration-2026')).toBe(true);
  });
});
