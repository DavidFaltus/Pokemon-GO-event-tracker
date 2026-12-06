import { describe, it, expect } from 'vitest';
import {
  buildEventIntelligence,
  classifyEventArchetype,
  extractEventFeaturedPokemon,
  getLocalizedEventHeading,
  isCanceledEvent,
  isSitemapWorthyEvent,
  localizeEventBonus,
  localizeTypeName,
  matchFeaturedPokemonForEvent,
} from './eventIntelligenceHelper';
import { isAdSenseEligiblePath } from '../components/AdSenseScript';

describe('eventIntelligenceHelper & AdSense route guard', () => {
  it('localizes elemental type names and event headings across cs, en, ja, and ru without leaking English', () => {
    expect(localizeTypeName('Fighting', 'cs')).toBe('Bojový');
    expect(localizeTypeName('Fighting', 'ja')).toBe('かくとう');
    expect(localizeTypeName('Fighting', 'ru')).toBe('Боевой');
    expect(localizeTypeName('Fighting', 'en')).toBe('Fighting');

    expect(getLocalizedEventHeading({ eventType: 'raid-battles', heading: 'Raid Battles' }, 'cs')).toBe('Raidové bitvy');
    expect(getLocalizedEventHeading({ eventType: 'raid-battles', heading: 'Raid Battles' }, 'ja')).toBe('レイドバトル');
    expect(getLocalizedEventHeading({ eventType: 'raid-battles', heading: 'Raid Battles' }, 'ru')).toBe('Рейдовые битвы');
  });

  it('classifies events accurately into all 6 factual archetypes', () => {
    expect(
      classifyEventArchetype({
        eventID: 'raid-hour-mewtwo',
        name: 'Mewtwo Raid Hour',
        eventType: 'raid-hour',
        heading: 'Raid Hour',
        link: '',
        image: '',
        start: '',
        end: '',
        extraData: { raidbattles: { bosses: [{ name: 'Mewtwo', image: '', canBeShiny: true }] } },
      })
    ).toBe('raid');

    expect(
      classifyEventArchetype({
        eventID: 'max-monday-deino',
        name: 'Dynamax Deino Max Monday',
        eventType: 'max-mondays',
        heading: 'Max Mondays',
        link: '',
        image: '',
        start: '',
        end: '',
        extraData: { maxbattles: { bosses: [{ name: 'Dynamax Deino', image: '', canBeShiny: true }] } } as any,
      })
    ).toBe('max');

    expect(
      classifyEventArchetype({
        eventID: 'spotlight-delibird',
        name: 'Delibird Spotlight Hour',
        eventType: 'pokemon-spotlight-hour',
        heading: 'Spotlight Hour',
        link: '',
        image: '',
        start: '',
        end: '',
        extraData: { spotlight: { name: 'Delibird', image: '', canBeShiny: true, bonus: '2× Catch Stardust' } },
      })
    ).toBe('spotlight');

    expect(
      classifyEventArchetype(
        {
          eventID: 'tropical-paradise-2026',
          name: 'Tropical Paradise',
          eventType: 'event',
          heading: 'Event',
          link: '',
          image: '',
          start: '',
          end: '',
        },
        { spawns: [{ name: 'Slowpoke' }] }
      )
    ).toBe('full-event');

    expect(
      classifyEventArchetype({
        eventID: 'gbl-2026-12-08',
        name: 'GO Battle League: Great League & Mountain Cup',
        eventType: 'go-battle-league',
        heading: 'GO Battle League',
        link: '',
        image: '',
        start: '',
        end: '',
        extraData: { gbl: { leagues: ['Great League'], stardustBonus4x: true } } as any,
      })
    ).toBe('gbl');

    expect(
      classifyEventArchetype({
        eventID: 'save-the-date-2027-01-16-community-day',
        name: 'January Community Day',
        eventType: 'community-day',
        heading: 'Community Day',
        link: '',
        image: '',
        start: '',
        end: '',
        extraData: { isSaveTheDate: true } as any,
      })
    ).toBe('announcement');

    expect(
      classifyEventArchetype({
        eventID: 'choose-your-path-2026',
        name: 'Choose Your Path',
        eventType: 'choose-your-path',
        heading: 'Event',
        link: '',
        image: '',
        start: '',
        end: '',
      })
    ).toBe('announcement');

    expect(
      classifyEventArchetype({
        eventID: 'raid-rotation-unannounced',
        name: 'Unannounced Raid Rotation',
        eventType: 'raid-battles',
        heading: 'Raid Battles',
        link: '',
        image: '',
        start: '',
        end: '',
        extraData: { raidbattles: { bosses: [{ name: 'Unannounced', image: '', canBeShiny: false }] } },
      })
    ).toBe('announcement');
  });

  it('synthesizes 4★+ raid boss counters without tactical checklist bloat or fake fallbacks', () => {
    const sampleEvent = {
      eventID: 'raid-hour-mewtwo-test',
      name: 'Mewtwo Raid Hour',
      eventType: 'raid-hour',
      heading: 'Raid Hour',
      link: 'https://pokemongo.com/en/news',
      image: '/images/banners/raid-hour.svg',
      start: '2026-05-01T18:00:00.000',
      end: '2026-05-01T19:00:00.000',
      extraData: {
        raidbattles: {
          bosses: [{ name: 'Mewtwo', image: '', canBeShiny: true }],
        },
      },
    };

    const intel = buildEventIntelligence(sampleEvent, sampleEvent.extraData, 'cs');
    expect(intel.archetype).toBe('raid');
    expect(intel.bossBreakdowns.length).toBe(1);
    expect(intel.bossBreakdowns[0].counters.length).toBeGreaterThan(0);
    expect(intel.bossBreakdowns[0].counters.every((c) => c.fastMove !== 'Optimal Fast')).toBe(true);
    expect(intel.bossBreakdowns[0].weatherBoosts.length).toBeGreaterThan(0);
    // Tactical checklist (editorialSections[1]) must be deleted completely
    expect(intel.editorialSections.length).toBe(1);
    expect(intel.faqs.length).toBeGreaterThanOrEqual(2);
    // Mewtwo already shown in bossBreakdowns must NOT be duplicated in spawnBreakdowns
    expect(intel.spawnBreakdowns.some((s) => s.slug === 'mewtwo')).toBe(false);
  });

  it('gates 1★/3★ Raid & 1★ Dynamax bosses to compactBosses and omits Tier C spawns from spawnBreakdowns', () => {
    const tropicalEvent = {
      eventID: 'tropical-paradise-2026',
      name: 'Tropical Paradise',
      eventType: 'event',
      heading: 'Event',
      link: 'https://pokemongo.com/en/news',
      image: '/images/banners/default.svg',
      start: '2026-12-02T10:00:00.000',
      end: '2026-12-07T20:00:00.000',
    };

    const rawDetails = {
      raids: [
        { tier: '1', list: [{ name: 'Alolan Diglett', canBeShiny: true }, { name: 'Sandygast', canBeShiny: false }] },
        { tier: '3', list: [{ name: 'Pyukumuku', canBeShiny: true }] },
      ],
      spawns: [
        { name: 'Slowpoke', isShinyAvailable: true },
        { name: 'Wingull', isShinyAvailable: true },
        { name: 'Shellder', isShinyAvailable: true },
        { name: 'Shroomish', isShinyAvailable: true },
      ],
      featuredAttacks: [{ pokemonName: 'Pyukumuku', moveName: 'Soak', isEliteMove: false }],
    };

    const intel = buildEventIntelligence(tropicalEvent, rawDetails, 'cs');
    expect(intel.archetype).toBe('full-event');
    // Zero 4★+ bosses -> zero counter tables!
    expect(intel.bossBreakdowns).toHaveLength(0);
    // 1★ & 3★ bosses appear ONLY in compactBosses
    expect(intel.compactBosses.length).toBe(3);
    expect(intel.compactBosses.some((b) => b.name === 'Pyukumuku' && b.tierLabel === '3★')).toBe(true);
    // Tier C filler (Slowpoke, Wingull) MUST be omitted from spawnBreakdowns
    expect(intel.spawnBreakdowns.some((s) => s.slug === 'slowpoke')).toBe(false);
    expect(intel.spawnBreakdowns.some((s) => s.slug === 'wingull')).toBe(false);
    // Tier B unique spawns (Shellder 1000 Dust, Shroomish 500 Dust + Candy -> Breloom) MUST appear
    expect(intel.spawnBreakdowns.some((s) => s.slug === 'shellder' && s.tier === 'unique')).toBe(true);
    expect(intel.spawnBreakdowns.some((s) => s.slug === 'shroomish' && s.tier === 'unique')).toBe(true);
  });

  it('builds single-screen Spotlight Hour summary without fake meta cards for Tier C mons (Plusle & Minun)', () => {
    const spotlightEvent = {
      eventID: 'spotlight-plusle-minun',
      name: 'Plusle & Minun Spotlight Hour',
      eventType: 'pokemon-spotlight-hour',
      heading: 'Spotlight Hour',
      link: '',
      image: '',
      start: '2026-12-24T18:00:00.000',
      end: '2026-12-24T19:00:00.000',
      localizedBonuses: {
        cs: ['2× Candy za chytání'],
        en: ['2× Catch Candy'],
        ja: ['捕獲時のアメ2倍'],
        ru: ['2× конфет за поимку'],
      },
      extraData: {
        spotlight: {
          name: 'Plusle and Minun',
          canBeShiny: true,
          image: '',
          bonus: '2× Catch Candy',
        },
      },
    };

    const intel = buildEventIntelligence(spotlightEvent, {}, 'cs');
    expect(intel.archetype).toBe('spotlight');
    expect(intel.spotlightSummary).not.toBeNull();
    expect(intel.spotlightSummary!.pokemon.length).toBe(2);
    expect(intel.spotlightSummary!.pokemon.every((p) => p.traits.tier === 'none')).toBe(true);
    expect(intel.bossBreakdowns).toHaveLength(0);
    expect(intel.spawnBreakdowns).toHaveLength(0);
  });

  it('prioritizes backend localizedName and trims editorialSummary to a concise factual lead', () => {
    const sampleEvent = {
      eventID: 'community-day-charmander-test',
      name: 'Charmander Community Day Classic',
      localizedName: {
        cs: 'Charmander Community Day Classic (CZ)',
        en: 'Charmander Community Day Classic',
        ja: 'ヒトカゲ コミュニティ・デイ（復刻）',
        ru: 'День сообщества Чармандера (Классика)',
      },
      editorialSummary: {
        cs: 'Unikátní český redakční rozbor pro Charmandera.\n\nDruhý dlouhý odstavec zaměřený na Blast Burn a Mega Charizarda Y.',
        en: 'Original English editorial analysis for Charmander.\n\nSecond paragraph focused on Blast Burn and Mega Charizard Y.',
        ja: 'ヒトカゲの復刻コミュニティ・デイ独自攻略まとめ。',
        ru: 'Оригинальный разбор Дня сообщества Чармандера на русском языке.',
      },
      localizedBonuses: {
        cs: ['3× Stardust za chytání Pokémonů'],
        en: ['3x Catch Stardust'],
        ja: ['捕獲時ほしのすな3倍'],
        ru: ['3× звёздной пыли за поимку'],
      },
      eventType: 'community-day',
      heading: 'Community Day',
      link: 'https://pokemongo.com/en/news',
      image: '/images/banners/community-day.svg',
      start: '2026-05-10T14:00:00.000',
      end: '2026-05-10T17:00:00.000',
      extraData: {
        generic: {
          hasSpawns: true,
          hasFieldResearchTasks: false,
        },
      },
    };

    const rawDetails = {
      spawns: ['Charmander', 'Charizard'],
      bonuses: ['3x Catch Stardust'],
      featuredAttacks: [{ pokemonName: 'Charizard', moveName: 'Blast Burn', isEliteMove: true }],
    };

    const matched = matchFeaturedPokemonForEvent(sampleEvent, rawDetails);
    expect(matched.some((p) => p.slug === 'charmander')).toBe(true);

    const intelCs = buildEventIntelligence(sampleEvent, rawDetails, 'cs');
    expect(intelCs.archetype).toBe('full-event');
    expect(intelCs.editorialSections).toHaveLength(1);
    expect(intelCs.leadSummary).toContain('Unikátní český redakční rozbor');
    expect(intelCs.leadSummary).not.toContain('Druhý dlouhý odstavec');

    const intelEn = buildEventIntelligence(sampleEvent, rawDetails, 'en');
    expect(intelEn.spawnBreakdowns.length).toBeGreaterThan(0);
    expect(intelEn.spawnBreakdowns[0].recommendedMegas.length).toBeGreaterThan(0);
    expect(intelEn.spawnBreakdowns[0].hundoFilterString).toContain('&4*');
  });

  it('filters canceled, spotlight, promo, and empty 2027 placeholder events from sitemap while localizing and paraphrasing event bonuses', () => {
    expect(isCanceledEvent({ name: '[Canceled] Max Monday', eventID: 'max-mondays-2026-11-16' })).toBe(true);
    expect(isSitemapWorthyEvent({ name: '[Canceled] Max Monday', eventID: 'max-mondays-2026-11-16' })).toBe(false);
    expect(isSitemapWorthyEvent({ name: 'GBL Great League', eventID: 'gbl-twilight-trails_great-league' })).toBe(false);
    expect(isSitemapWorthyEvent({ name: 'Spotlight Hour', eventID: 'pokemonspotlighthour2026-11-19', eventType: 'pokemon-spotlight-hour' })).toBe(false);
    expect(isSitemapWorthyEvent({ name: 'Pokémon x Adidas', eventID: 'pokemon-x-adidas-2026' })).toBe(false);
    expect(isSitemapWorthyEvent({ name: 'Super Mega Raid Day', eventID: 'super-mega-raid-day-january-2027' })).toBe(false);
    expect(isSitemapWorthyEvent({ name: 'Minior Showers', eventID: 'minior-showers-perseids-2027' })).toBe(false);
    expect(isSitemapWorthyEvent({ name: 'Twilight Trails Season', eventID: 'season-24-twilight-trails' })).toBe(true);

    const rawBonus = 'One guaranteed Candy XL when trading Pokémon for Trainers level 31 and above';
    expect(localizeEventBonus(rawBonus, 'cs')).toContain('Garantovaný');
    expect(localizeEventBonus(rawBonus, 'ja')).toContain('アメXL');
    expect(localizeEventBonus(rawBonus, 'ru')).toContain('Гарантированная');
    expect(localizeEventBonus(rawBonus, 'en')).not.toBe(rawBonus);

    expect(localizeEventBonus('Some completely arbitrary unrecognized English promo sentence', 'ja')).toBeNull();
    expect(localizeEventBonus('Some completely arbitrary unrecognized English promo sentence', 'ru')).toBeNull();
    expect(localizeEventBonus('Some completely arbitrary unrecognized English promo sentence', 'cs')).toBeNull();
  });

  it('uses strict editorial whitelist for AdSense script excluding root redirect / and blocking game/utility/noindex/micro-event routes', () => {
    expect(isAdSenseEligiblePath('/')).toBe(false);
    expect(isAdSenseEligiblePath('/cs')).toBe(true);
    expect(isAdSenseEligiblePath('/en/guides')).toBe(true);
    expect(isAdSenseEligiblePath('/cs/guides/galarian-birds-encounter-catch-guide')).toBe(true);
    expect(isAdSenseEligiblePath('/en/events/tinkatink-community-day')).toBe(true);
    expect(isAdSenseEligiblePath('/cs/raids/mewtwo-counters')).toBe(true);
    expect(isAdSenseEligiblePath('/en/rocket/giovanni')).toBe(true);
    expect(isAdSenseEligiblePath('/cs/rankings/great-league')).toBe(true);

    expect(isAdSenseEligiblePath('/cs/pokedle')).toBe(false);
    expect(isAdSenseEligiblePath('/en/filter')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/friends')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/pokedex/mewtwo')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/types/fire')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/rankings/attackers-fire')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/events/max-mondays-2026-11-16')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/events/pokemonspotlighthour2026-11-19')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/events/raidhour20261125')).toBe(false);
    expect(isAdSenseEligiblePath('/en/events/pokemon-x-adidas-2026')).toBe(false);
    expect(isAdSenseEligiblePath('/en/events/duolingo-promo')).toBe(false);
    expect(isAdSenseEligiblePath('/en/events/default-event')).toBe(false);
    expect(isAdSenseEligiblePath('/en/events/gbl-twilight-trails')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/privacy')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/settings')).toBe(false);
    expect(isAdSenseEligiblePath('/en/admin')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/download')).toBe(false);
    expect(isAdSenseEligiblePath('/cs/pokemon/1')).toBe(false);
  });

  it('extracts form-aware featured Pokémon across nested raids, eggs, max battles, costumes, and separates 4★+ vs 1★/3★ bosses', () => {
    const complexEvent = {
      eventID: 'clone-and-holiday-test-2026',
      name: 'Clone Special & Winter Test',
      eventType: 'raid-day',
      heading: 'Raid Day',
      link: 'https://pokemongo.com/en/news/clone-and-holiday-test-2026',
      image: 'https://lh3.googleusercontent.com/sample-banner=s0-e365',
      start: '2026-12-10T10:00:00.000',
      end: '2026-12-10T20:00:00.000',
      extraData: {
        maxbattles: {
          bosses: [{ name: 'Dynamax Alolan Sandshrew', canBeShiny: true }],
        },
        spotlight: {
          name: 'Plusle and Minun',
          canBeShiny: true,
          image: '',
          bonus: '2x Catch Stardust',
        },
      },
    };

    const nestedDetails = {
      raids: [
        {
          tier: 'Mega',
          list: [
            { name: 'Mega Slowbro', image: '', canBeShiny: true },
            { name: 'Mega Clefable', image: '', canBeShiny: true },
          ],
        },
        {
          tier: '4★',
          list: [
            { name: 'Clone Charizard', image: '', canBeShiny: false },
            { name: 'Armored Mewtwo', image: '', canBeShiny: false },
            { name: 'Gigantamax Inteleon', image: '', canBeShiny: false },
          ],
        },
      ],
      spawns: [
        { name: 'Alolan Exeggutor', isShinyAvailable: true },
        { name: 'Paldean Wooper wearing holiday attire', isShinyAvailable: true },
      ],
      eggs: [
        {
          distance: '7 km',
          contents: [{ name: 'Alolan Vulpix', canBeShiny: true }],
        },
      ],
      featuredAttacks: [{ pokemonName: 'Pyukumuku', attack: 'Soak' }],
    };

    const featured = extractEventFeaturedPokemon(complexEvent, nestedDetails, 'cs');
    const byKey = new Map(featured.map((f) => [f.key, f]));

    expect(byKey.get('mega slowbro')?.imageUrl).toContain('official-artwork/10071.png');
    expect(byKey.get('mega slowbro')?.fallbackUrl).toContain('official-artwork/80.png');
    expect(byKey.get('mega clefable')?.imageUrl).toContain('official-artwork/10278.png');
    expect(byKey.get('mega clefable')?.fallbackUrl).toContain('official-artwork/36.png');
    expect(byKey.get('charizard')?.imageUrl).toContain('official-artwork/6.png');
    expect(byKey.get('mewtwo')?.imageUrl).toContain('official-artwork/150.png');
    expect(byKey.get('gigantamax inteleon')?.imageUrl).toContain('official-artwork/10211.png');
    expect(byKey.get('gigantamax inteleon')?.fallbackUrl).toContain('official-artwork/818.png');
    expect(byKey.get('alolan sandshrew')?.imageUrl).toContain('official-artwork/10101.png');
    expect(byKey.get('alolan exeggutor')?.imageUrl).toContain('official-artwork/10114.png');
    expect(byKey.get('paldean wooper')?.imageUrl).toContain('official-artwork/10253.png');
    expect(byKey.get('alolan vulpix')?.imageUrl).toContain('official-artwork/10103.png');
    expect(byKey.has('plusle')).toBe(true);
    expect(byKey.has('minun')).toBe(true);
    expect(byKey.has('pyukumuku')).toBe(true);
  });

  it('falls back to editorialSummary when structured arrays are empty', () => {
    const summaryOnlyEvent = {
      eventID: 'summary-only-test-2026',
      name: 'Mystery Event',
      eventType: 'event',
      heading: 'Event',
      link: 'https://pokemongo.com/en/news/mystery',
      image: '/images/banners/default.svg',
      start: '2026-12-15T10:00:00.000',
      end: '2026-12-20T20:00:00.000',
      editorialSummary: {
        cs: 'Událost s Minior a Kyurem.',
        en: 'This special event highlights Minior and Kyurem for collectors and Master League trainers.',
        ja: 'メテノとキュレムが登場します。',
        ru: 'Событие с Миниором и Кюремом.',
      },
    };

    const featured = extractEventFeaturedPokemon(summaryOnlyEvent, {}, 'en');
    expect(featured.some((f) => f.slug === 'minior')).toBe(true);
    expect(featured.some((f) => f.slug === 'kyurem')).toBe(true);
  });
});
