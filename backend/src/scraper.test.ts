import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { dataStore } from './dataStore';
import {
  parseComplexEventHtml,
  generateEventHighlights,
  translateTextToCs,
  resolvePokemonAsset,
  parseNianticNewsHtml,
  matchEventToArticle,
  matchSlugToTitle,
  scrapeEggPool,
  scrapeFieldResearch,
  scrapeRaidBosses,
  scrapeRocketLineups
} from './scraper';

const OFFICIAL_ARTWORK_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

describe('Backend Scraper Utilities & Clean Rotation Parsers', () => {
  describe('parseComplexEventHtml', () => {
    it('extracts official links, bonuses with correct icons, and pokemon lists from HTML', () => {
      const mockHtml = `
        <html>
          <body>
            <div class="event-info">
              <a href="https://pokemongo.com/en/news/beldum-community-day-2026">Official Niantic Post</a>
              <div class="bonus-item">
                <img src="/assets/img/bonus/stardust.png" alt="2x Stardust" />
                <span class="bonus-text">2x Catch Stardust</span>
              </div>
              <div class="bonus-item">
                <img src="/assets/img/bonus/xp.png" alt="3x XP" />
                <span class="bonus-text">3x Catch XP</span>
              </div>
            </div>
            <h2>Wild Spawns</h2>
            <ul class="pkmn-list-flex">
              <li class="pkmn-list-item">
                <span class="pkmn-name">Beldum</span>
              </li>
            </ul>
          </body>
        </html>
      `;

      const result = parseComplexEventHtml(mockHtml, 'beldum-community-day-2026');

      expect(result.officialLink).toBe('https://pokemongo.com/en/news/beldum-community-day-2026');
      expect(result.bonuses).toHaveLength(2);
      expect(result.bonuses?.[0].icon).toBe('✨');
      expect(result.bonuses?.[1].icon).toBe('⚡');
      expect(result.spawns?.map(s => s.name)).toContain('Beldum');
    });

    it('parses complex event sections including featured attacks, habitats, showcases, and paid ticket bonuses', () => {
      const complexHtml = `
        <html>
          <body>
            <h2>Featured Attacks</h2>
            <p>Evolve Metang during the event to get a Metagross that knows the Charged Attack Meteor Mash.</p>
            <p>Evolve Shelgon to get a Salamence that knows Outrage.</p>

            <h2>Habitat: Meadow</h2>
            <ul class="pkmn-list-flex">
              <li class="pkmn-list-item">
                <span class="pkmn-name">Ralts</span>
              </li>
            </ul>

            <h2>Habitat: Mountain</h2>
            <ul class="pkmn-list-flex">
              <li class="pkmn-list-item">
                <span class="pkmn-name">Larvitar</span>
              </li>
            </ul>

            <h2>PokéStop Showcases</h2>
            <ul class="pkmn-list-flex">
              <li class="pkmn-list-item">
                <span class="pkmn-name">Beldum</span>
              </li>
            </ul>

            <div class="ticket-details">
              <h3>Event Ticket Exclusive Bonuses</h3>
              <div class="bonus-item">
                <span class="bonus-text">1/2 Hatch Distance with Incubators</span>
              </div>
            </div>
          </body>
        </html>
      `;

      const result = parseComplexEventHtml(complexHtml, 'test-complex-event');

      expect(result.featuredAttacks).toBeDefined();
      expect(result.featuredAttacks?.length).toBe(2);
      expect(result.featuredAttacks?.[0].pokemonName).toBe('Metagross');
      expect(result.featuredAttacks?.[0].moveName).toBe('Meteor Mash');
      expect(result.featuredAttacks?.[1].pokemonName).toBe('Salamence');
      expect(result.featuredAttacks?.[1].moveName).toBe('Outrage');

      expect(result.spawns).toBeDefined();
      const ralts = result.spawns?.find(s => s.name === 'Ralts');
      const larvitar = result.spawns?.find(s => s.name === 'Larvitar');
      expect(ralts?.habitat?.en).toBe('Meadow');
      expect(larvitar?.habitat?.en).toBe('Mountain');

      expect(result.showcases).toBeDefined();
      expect(result.showcases?.some(s => s.pokemonName === 'Beldum')).toBe(true);

      expect(result.paidTicket).toBeDefined();
      expect(result.paidTicket?.bonuses?.length).toBeGreaterThan(0);
      expect(result.paidTicket?.bonuses?.[0].icon).toBe('🥚');
    });
  });

  describe('parseNianticNewsHtml', () => {
    it('parses news articles from both pokemongolive.com and pokemongo.com news listings', () => {
      const mockHtml = `
        <html>
          <body>
            <div class="news-list">
              <a href="/en/news/august-2026-content-update/">
                <h3>August 2026 Content Update</h3>
              </a>
              <a href="https://pokemongo.com/en/news/beldum-community-day/">
                <h3>Community Day: Beldum</h3>
              </a>
            </div>
          </body>
        </html>
      `;

      const articles = parseNianticNewsHtml(mockHtml);

      expect(articles).toHaveLength(2);
      expect(articles[0].href).toBe('https://pokemongolive.com/en/news/august-2026-content-update/');
      expect(articles[0].title).toBe('August 2026 Content Update');
      expect(articles[1].href).toBe('https://pokemongo.com/en/news/beldum-community-day/');
      expect(articles[1].title).toBe('Community Day: Beldum');
    });
  });

  describe('matchEventToArticle & matchSlugToTitle', () => {
    it('matches event names to official news article titles accurately', () => {
      expect(matchEventToArticle('Beldum Community Day', 'Community Day: Beldum')).toBe(true);
      expect(matchEventToArticle('Xerneas Raid Hour', 'Raid Hour featuring Xerneas')).toBe(true);
      expect(matchEventToArticle('Unrelated Event', 'Max Monday: Dynamax Squirtle')).toBe(false);
      expect(matchSlugToTitle('beldum-community-day-2026', 'Community Day: Beldum', 'https://pokemongo.com/en/news/beldum-community-day')).toBe(true);
    });
  });

  describe('generateEventHighlights', () => {
    it('analyzes event meta relevancy, bonuses and generates digest with top picks and grind score', () => {
      const mockDetails = {
        eventID: 'beldum-community-day',
        bonuses: [
          { text: { cs: '3x Hvězdný prach za chytání', en: '3x Catch Stardust' }, icon: '✨' },
          { text: { cs: 'Až 2 bezplatné Raid Passy denně', en: 'Up to 2 free Raid Passes daily' }, icon: '🎟️' }
        ],
        spawns: [
          { name: 'Beldum', image: 'url', isShinyAvailable: true, isHighPriority: true },
          { name: 'Pidgey', image: 'url', isShinyAvailable: true, isHighPriority: false }
        ],
        featuredAttacks: [
          {
            pokemonName: 'Metagross',
            moveName: 'Meteor Mash',
            isEliteMove: true
          }
        ]
      };

      const highlights = generateEventHighlights(mockDetails, 'Beldum Community Day');

      expect(highlights).toBeDefined();
      expect(highlights.pveTopPicks.length).toBeGreaterThan(0);
      expect(highlights.pveTopPicks.some(p => p.includes('Beldum') || p.includes('Metagross'))).toBe(true);
      expect(highlights.mustDoBonuses.length).toBeGreaterThan(0);
      expect(highlights.mustDoBonuses.some(b => b.includes('Stardust') || b.includes('prach'))).toBe(true);
      expect(highlights.grindScore).toBe('S');
    });
  });

  describe('translateTextToCs', () => {
    it('accurately translates complex Pokémon GO game mechanics, research tasks, and habitats to Czech', () => {
      expect(translateTextToCs('Spin 10 PokéStops')).toBe('Protoč 10 Pokéstopů');
      expect(translateTextToCs('Win 3 Raids')).toBe('Vyhraj 3 Raidy');
      expect(translateTextToCs('Catch 15 Pokémon')).toBe('Chyť 15 Pokémonů');
      expect(translateTextToCs('Meadow')).toContain('Louka');
      expect(translateTextToCs('PokéStop Showcases')).toContain('PokéStop');
    });
  });

  describe('resolvePokemonAsset', () => {
    it('generates clean PokeAPI official-artwork URLs for standard, shiny, regional, mega, and shadow forms', () => {
      expect(resolvePokemonAsset('Beldum')).toBe(`${OFFICIAL_ARTWORK_BASE}/374.png`);
      expect(resolvePokemonAsset('Beldum', true)).toBe(`${OFFICIAL_ARTWORK_BASE}/shiny/374.png`);
      expect(resolvePokemonAsset('Alolan Raichu')).toBe(`${OFFICIAL_ARTWORK_BASE}/10100.png`);
      expect(resolvePokemonAsset('Hisuian Growlithe')).toBe(`${OFFICIAL_ARTWORK_BASE}/10229.png`);
      expect(resolvePokemonAsset('Mega Gengar')).toBe(`${OFFICIAL_ARTWORK_BASE}/10038.png`);
      expect(resolvePokemonAsset('Shadow Metagross')).toBe(`${OFFICIAL_ARTWORK_BASE}/376.png`);
    });
  });

  describe('Modular Sub-Parsers & Classifiers', () => {
    it('parses GO Pass battle pass container with ranks and point pills', () => {
      const goPassHtml = `
        <div class="battle-pass-container">
          <h2 id="go-pass">GO Pass: Flying Taxi</h2>
          <div class="rank-item">
            <span class="rank-num">Rank 1</span>
            <span class="bp-points-pill">100 PTS</span>
            <div class="basic-track"><span class="reward-name">Poké Ball x20</span></div>
            <div class="deluxe-track"><span class="reward-name">Super Incubator</span></div>
          </div>
          <div class="rank-item">
            <span class="rank-num">Rank 100</span>
            <span class="bp-points-pill">10000 PTS</span>
            <div class="basic-track"><span class="reward-name">Lugia Encounter</span></div>
            <div class="deluxe-track"><span class="reward-name">Shiny Lugia Encounter</span></div>
          </div>
          <p>Deluxe Pass includes a Timed Incubator with unlimited uses</p>
        </div>
      `;

      const parsed = parseComplexEventHtml(goPassHtml, 'go-pass-test');
      expect(parsed.goPass).toBeDefined();
      expect(parsed.goPass?.ranks).toHaveLength(2);
      expect(parsed.goPass?.ranks?.[0].rank).toBe(1);
      expect(parsed.goPass?.ranks?.[0].pointsRequired).toBe(100);
      expect(parsed.goPass?.ranks?.[0].freeReward?.name).toBe('Poké Ball x20');
      expect(parsed.goPass?.ranks?.[1].rank).toBe(100);
      expect(parsed.goPass?.milestones?.some(m => m.text.en.includes('Timed Incubator'))).toBe(true);
    });

    it('parses Team GO Rocket mechanics such as Frustration removal and balloon schedules', () => {
      const rocketHtml = `
        <h2>Team GO Rocket Takeover</h2>
        <p>You can use a Charged TM to help a Shadow Pokémon forget the Charged Attack Frustration.</p>
        <p>Team GO Rocket balloons will appear every 2 hours.</p>
        <p>Defeat Giovanni to rescue Shadow Reshiram!</p>
      `;

      const parsed = parseComplexEventHtml(rocketHtml, 'rocket-takeover-test');
      expect(parsed.bonuses).toBeDefined();
      expect(parsed.bonuses?.some(b => b.icon === '🟣')).toBe(true);
      expect(parsed.bonuses?.some(b => b.icon === '🎈')).toBe(true);
      expect(parsed.debuts?.some(d => d.name === 'Shadow Reshiram')).toBe(true);
    });

    it('parseComplexEventHtml extracts Catch Mastery throw bonuses and shiny boost', () => {
      const masteryHtml = `
        <h2 id="throw-bonuses">Catch Mastery Throw Bonuses</h2>
        <p>2x Catch XP for Nice, Great, and Excellent Throws.</p>
        <h2>Wild Encounters</h2>
        <ul class="pkmn-list-flex"><li class="pkmn-list-item"><span class="pkmn-name">Phantump</span></li></ul>
      `;

      const result = parseComplexEventHtml(masteryHtml, 'phantump-catch-mastery');
      expect(result.catchMastery).toBeDefined();
      expect(result.catchMastery?.shinyRateBoosted).toBe(true);
      expect(result.catchMastery?.estimatedShinyRate).toBe('~1/128');
      expect(result.catchMastery?.throwBonuses).toHaveLength(3);
      expect(result.catchMastery?.timedResearchStagesCount).toBe(10);
    });

    it('parseComplexEventHtml extracts Harvest Festival mossy lure and size variants', () => {
      const harvestHtml = `
        <h2 id="mossy-lure-attraction">Mossy Lure Modules</h2>
        <p>Mossy Lure Modules will attract Applin and drop Sweet and Tart Apples.</p>
        <h2 id="pumpkaboo-sizes">Pumpkaboo Size Variants</h2>
        <p>Encounter Small, Average, Large, and Super Size Pumpkaboo.</p>
      `;

      const result = parseComplexEventHtml(harvestHtml, 'harvest-festival-2026');
      expect(result.mechanics).toBeDefined();
      expect(result.mechanics?.lureMechanics?.lureType).toBe('mossy');
      expect(result.mechanics?.sizeVariants).toBeDefined();
      expect(result.mechanics?.sizeVariants?.some(s => s.sizeCategory === 'Super Size' && s.isBestForShowcase)).toBe(true);
    });
  });

  describe('Clean Rotation Manager Data Pipeline', () => {
    const TEST_PREFIX = 'test_scraper_';
    beforeEach(() => {
      process.env.ROTATION_STORE_PREFIX = TEST_PREFIX;
    });
    afterEach(async () => {
      for (const k of ['rotation_raids', 'rotation_rocket', 'rotation_eggs', 'rotation_research']) {
        await dataStore.delete(`${TEST_PREFIX}${k}`);
      }
      delete process.env.ROTATION_STORE_PREFIX;
    });

    it('scrapeEggPool returns clean enriched egg pools with zero prohibited URLs', async () => {
      const eggs = await scrapeEggPool();
      expect(eggs.length).toBeGreaterThan(0);
      expect(JSON.stringify(eggs)).not.toContain('leekduck');
    });

    it('scrapeFieldResearch returns clean enriched research tasks with Czech translations', async () => {
      const tasks = await scrapeFieldResearch();
      expect(tasks.length).toBeGreaterThan(0);
      expect(tasks[0].task.cs).toBeTruthy();
      expect(JSON.stringify(tasks)).not.toContain('leekduck');
    });

    it('scrapeRaidBosses returns clean raid bosses with counters and CP ranges', async () => {
      const bosses = await scrapeRaidBosses();
      expect(bosses.length).toBeGreaterThan(0);
      expect(bosses.some(b => b.counters && b.counters.weaknesses.length > 0)).toBe(true);
      expect(JSON.stringify(bosses)).not.toContain('leekduck');
    });

    it('scrapeRaidBosses merges official upper tiers with live Pokébattler lower and shadow tiers, replacing legacy defaults', async () => {
      const now = Date.now();
      const activeOfficialEvents: any[] = [
        {
          eventID: 'raid-rotation-5-regidrago',
          name: 'Regidrago in 5-star Raid Battles',
          eventType: 'raid-battles',
          heading: 'Raid Battles',
          link: 'https://pokemongo.com/en/news',
          image: '',
          start: new Date(now - 3600_000).toISOString(),
          end: new Date(now + 3600_000).toISOString(),
          extraData: { raidbattles: { bosses: [{ name: 'Regidrago', canBeShiny: true }] } }
        },
        {
          eventID: 'raid-rotation-mega-slowbro',
          name: 'Mega Slowbro in Mega Raids',
          eventType: 'raid-battles',
          heading: 'Raid Battles',
          link: 'https://pokemongo.com/en/news',
          image: '',
          start: new Date(now - 3600_000).toISOString(),
          end: new Date(now + 3600_000).toISOString(),
          extraData: { raidbattles: { bosses: [{ name: 'Mega Slowbro', canBeShiny: true }] } }
        }
      ];

      const bosses = await scrapeRaidBosses(activeOfficialEvents, {
        liveCommunityRaidsOverride: [
          { name: 'Regidrago', tier: '5', canBeShiny: true },
          { name: 'Shadow Dialga', tier: 'shadow-5', canBeShiny: true },
          { name: 'Pyukumuku', tier: '3', canBeShiny: true },
          { name: 'Shadow Lapras', tier: 'shadow-3', canBeShiny: true },
          { name: 'Alolan Diglett', tier: '1', canBeShiny: true },
          { name: 'Shadow Dratini', tier: 'shadow-1', canBeShiny: true }
        ]
      });

      const summary = bosses.map(b => `${b.name} (${b.tier})`);
      expect(summary).toEqual([
        'Regidrago (5)',
        'Shadow Dialga (shadow-5)',
        'Mega Slowbro (mega)',
        'Pyukumuku (3)',
        'Shadow Lapras (shadow-3)',
        'Alolan Diglett (1)',
        'Shadow Dratini (shadow-1)'
      ]);
      // Legacy default placeholders must be completely gone
      expect(bosses.some(b => ['Machamp', 'Tyranitar', 'Beldum', 'Larvitar'].includes(b.name))).toBe(false);
      // Every boss must have valid PokeAPI/CDN artwork and CP stats
      expect(bosses.every(b => b.image.startsWith('http') && !b.image.includes('leekduck'))).toBe(true);
      expect(bosses.every(b => typeof b.minCp === 'number' && typeof b.maxCp === 'number')).toBe(true);
    });

    it('scrapeRocketLineups returns clean Giovanni, leaders, and grunts', async () => {
      const rocket = await scrapeRocketLineups();
      expect(rocket.giovanni.name).toBe('Giovanni');
      expect(rocket.leaders.length).toBeGreaterThan(0);
      expect(rocket.grunts.length).toBeGreaterThan(0);
      expect(JSON.stringify(rocket)).not.toContain('leekduck');
    });
  });
});
