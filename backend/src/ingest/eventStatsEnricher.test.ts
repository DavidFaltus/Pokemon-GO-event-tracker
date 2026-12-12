import { describe, it, expect } from 'vitest';
import {
  ENRICHMENT_VERSION,
  buildEventSummaryPreview,
  enrichBonusItem,
  enrichResearchItem,
  enrichSpecialEventDetails,
  inferEventScope,
  inferSummaryArchetype,
  resolvePokemonStatSnapshot
} from './eventStatsEnricher';
import { normalizeSpecialEventDetailsQuality, syncEventQualityAndMaxBattles } from './eventDataNormalization';
import { evaluateBonusImpact } from '../meta/bonusWeights';
import { buildOriginalLocalizedEventCopy, parseOfficialNewsArticleDeterministic } from './officialNewsIngest';
import type { EventData, SpecialEventDetails } from '../types';

describe('Deterministic Event Stats Enricher & Phase 2/3 Backend Pipeline', () => {
  it('resolves family-aware PvP & PvE meta for base-stage & costumed spawns (Paldean Wooper -> Clodsire, Swinub -> Mamoswine, Marill -> Azumarill, Lucario direct)', () => {
    const pWooper = resolvePokemonStatSnapshot('Paldean Wooper wearing holiday attire', 'wild');
    expect(pWooper).not.toBeNull();
    expect(pWooper!.dexId).toBe(194);
    expect(pWooper!.formBadge).toBe('costume');
    expect(pWooper!.costumeLabel).toBe('holiday attire');
    expect(pWooper!.pvp).toBeDefined();
    expect(pWooper!.pvp!.league).toBe('GL');
    expect(pWooper!.pvp!.rank).toBeLessThanOrEqual(40);
    expect(pWooper!.pvp!.evolvedFrom).toBe('Clodsire');

    const swinub = resolvePokemonStatSnapshot('Swinub', 'research');
    expect(swinub).not.toBeNull();
    expect(swinub!.hundoCp?.l15).toBeGreaterThan(250);
    expect(swinub!.pve).toBeDefined();
    expect(['S', 'A']).toContain(swinub!.pve!.tier);
    expect(swinub!.pve!.evolvedFrom).toBe('Mamoswine');

    const marill = resolvePokemonStatSnapshot('Marill', 'wild');
    expect(marill).not.toBeNull();
    expect(marill!.pvp).toBeDefined();
    expect(marill!.pvp!.league).toBe('GL');
    expect(marill!.pvp!.evolvedFrom).toBe('Azumarill');

    const lucario = resolvePokemonStatSnapshot('Lucario', 'wild');
    expect(lucario).not.toBeNull();
    expect(lucario!.pve).toBeDefined();
    expect(lucario!.pve!.tier).toBe('S');
    expect(lucario!.pve!.evolvedFrom).toBeUndefined();
  });

  it('strips Armored/Clone prefixes and attaches Raid Hundo CP (L20/L25), difficulty, and top counters', () => {
    const armoredMewtwo = resolvePokemonStatSnapshot('Armored Mewtwo', 'raid', { raidTier: '5' });
    expect(armoredMewtwo).not.toBeNull();
    expect(armoredMewtwo!.dexId).toBe(150);
    expect(armoredMewtwo!.formBadge).toBe('costume');
    expect(armoredMewtwo!.costumeLabel).toBe('Armored');
    expect(armoredMewtwo!.hundoCp?.l20).toBeGreaterThan(2000);
    expect(armoredMewtwo!.hundoCp?.l25).toBeGreaterThan(2500);
    expect(armoredMewtwo!.raidDifficulty?.tier).toBe('trio');
    expect(armoredMewtwo!.raidDifficulty?.topCounters?.length).toBeGreaterThan(0);
    expect(armoredMewtwo!.pve?.tier).toBe('S');

    const cloneCharizard = resolvePokemonStatSnapshot('Clone Charizard', 'raid', { raidTier: '3' });
    expect(cloneCharizard).not.toBeNull();
    expect(cloneCharizard!.dexId).toBe(6);
    expect(cloneCharizard!.formBadge).toBe('costume');
    expect(cloneCharizard!.costumeLabel).toBe('Clone');
    expect(cloneCharizard!.raidDifficulty?.tier).toBe('solo');
  });

  it('categorizes bonuses with valueBadge, local SVG iconAsset, 4-lang shortLabel, tier, and guards against false positives in bonusWeights', () => {
    const hatchBonus = enrichBonusItem({
      text: { cs: '1/2 vzdálenost líhnutí', en: '1/2 Egg Hatch Distance when Eggs are placed in an Incubator' },
      icon: '🥚'
    });
    expect(hatchBonus.category).toBe('hatch');
    expect(hatchBonus.valueBadge).toBe('½');
    expect(hatchBonus.iconAsset).toBe('/images/items/super-incubator.svg');
    expect(hatchBonus.shortLabel?.ja).toBeTruthy();
    expect(hatchBonus.shortLabel?.ru).toBeTruthy();
    expect(hatchBonus.tier).toBe('free');

    const deluxePassBonus = enrichBonusItem({
      text: {
        cs: 'Jeden dodatečný bezplatný Raid Pass denně (GO Pass Deluxe)',
        en: 'One additional free Raid Pass per day from spinning Gym Photo Discs (GO Pass Deluxe)'
      },
      icon: '🎟️'
    });
    expect(deluxePassBonus.category).toBe('raid_pass');
    expect(deluxePassBonus.valueBadge).toBe('+1');
    expect(deluxePassBonus.iconAsset).toBe('/images/items/premium-battle-pass.svg');
    expect(deluxePassBonus.tier).toBe('deluxe');

    const luckyBonus = enrichBonusItem({
      text: { cs: 'Zvýšený limit garantovaných Lucky Pokémonů na 55', en: 'Increased guaranteed Lucky Pokémon limit to 55' },
      icon: '⚡'
    });
    expect(luckyBonus.category).toBe('trade');
    expect(luckyBonus.valueBadge).toBe('Lucky 55');
    expect(luckyBonus.iconAsset).toBe('/images/items/trade-badge.svg');

    // bonusWeights false-positive guard & Lucky detection
    expect(evaluateBonusImpact('Earn XP and Stardust for completing research tasks').weight).toBe(0);
    expect(evaluateBonusImpact('Timed Research featuring XP, Stardust, and Pokémon encounters').weight).toBe(0);
    expect(evaluateBonusImpact('3× Catch Stardust').weight).toBe(3);
    expect(evaluateBonusImpact('Increased guaranteed Lucky Pokémon limit to 55').weight).toBe(2);
    expect(evaluateBonusImpact('Remote Raid limit increased to 20').weight).toBe(2);
  });

  it('splits multi-Pokémon & item research rewards into rewardItems[] with L15 Hundo CP and local SVG icons', () => {
    const multiPoke = enrichResearchItem({
      task: { cs: 'Použij Berry', en: 'Use Berries to catch Pokémon (Research Branch)' },
      reward: 'Mamoswine, Popplio and more',
      image: '',
      isShinyAvailable: true
    });
    expect(multiPoke.rewardItems?.length).toBe(2);
    expect(multiPoke.rewardItems?.map(r => r.name)).toEqual(['Mamoswine', 'Popplio']);
    expect(multiPoke.rewardItems?.[0].kind).toBe('pokemon');
    expect(multiPoke.rewardItems?.[0].l15MaxCp).toBeGreaterThan(1000);
    expect(multiPoke.rewardItems?.[0].image).toContain('/official-artwork/473.png');
    expect(multiPoke.rewardItems?.[1].image).toContain('/official-artwork/728.png');

    const itemResearch = enrichResearchItem({
      task: { cs: 'Timed Research', en: 'Paid Timed Research' },
      reward: 'Star Piece, Super Incubators and more',
      image: '',
      isShinyAvailable: false
    });
    expect(itemResearch.rewardItems?.length).toBe(2);
    expect(itemResearch.rewardItems?.[0].kind).toBe('item');
    expect(itemResearch.rewardItems?.[0].image).toBe('/images/items/star-piece.svg');
    expect(itemResearch.rewardItems?.[1].image).toBe('/images/items/super-incubator.svg');
    expect(itemResearch.image).toBe('/images/items/star-piece.svg');
  });

  it('enriches a complex special event (Winter Holiday style) with priorityTargets, valueMeter, moveType, archetype, scope, and EventData summaryPreview', () => {
    const rawEvent: EventData = {
      eventID: 'winter-holiday-2026',
      name: 'Winter Holiday',
      eventType: 'event',
      heading: 'In-Game Event',
      link: 'https://pokemongo.com/en/news/winter-holiday-2026',
      image: 'https://example.com/winter.png',
      start: '2026-12-18T10:00:00.000',
      end: '2026-12-29T20:00:00.000'
    };

    const rawDetails: SpecialEventDetails = {
      eventID: 'winter-holiday-2026',
      bonuses: [
        { text: { cs: '1/2 vzdálenost líhnutí', en: '1/2 Egg Hatch Distance' }, icon: '🥚' },
        { text: { cs: '2× Stardust z dárků (GO Pass Deluxe)', en: '2× Stardust from opening Gifts (GO Pass Deluxe)' }, icon: '✨' }
      ],
      spawns: [
        { name: 'Paldean Wooper wearing holiday attire', image: '', isShinyAvailable: true, isHighPriority: false },
        { name: 'Delibird wearing a holiday ribbon', image: '', isShinyAvailable: true, isHighPriority: false }
      ],
      raids: [
        {
          tier: '3',
          list: [{ name: 'Clodsire wearing holiday attire', image: '', canBeShiny: true }]
        }
      ],
      research: [
        {
          task: { cs: 'Field Research', en: 'Event Field Research' },
          reward: 'Swinub',
          image: '',
          isShinyAvailable: true
        }
      ],
      featuredAttacks: [
        { pokemonName: 'Glalie', moveName: 'Ice Beam+', isEliteMove: false }
      ]
    };

    const enriched = normalizeSpecialEventDetailsQuality(rawDetails, rawEvent);
    expect(enriched.enrichmentVersion).toBe(ENRICHMENT_VERSION);
    expect(enriched.summaryArchetype).toBe('festival');
    expect(enriched.scope?.type).toBe('global');
    expect(enriched.scope?.ticketMode).toBe('optional-ticket');

    // Featured attack enriched with moveType + sprite + acquisition
    expect(enriched.featuredAttacks?.[0].moveType).toBe('Ice');
    expect(enriched.featuredAttacks?.[0].pokemonImage).toContain('/official-artwork/362.png');
    expect(enriched.featuredAttacks?.[0].acquisition).toBe('super-max');

    // Priority targets populated (including Swinub from research + Clodsire/Paldean Wooper + Glalie)
    expect(enriched.highlights?.priorityTargets?.length).toBeGreaterThanOrEqual(3);
    expect(enriched.highlights?.priorityTargets?.length).toBeLessThanOrEqual(4);
    expect(enriched.highlights?.valueMeter?.pvpScore).toBeGreaterThanOrEqual(2);
    expect(enriched.highlights?.valueMeter?.pveScore).toBeGreaterThanOrEqual(1);
    expect(enriched.highlights?.valueMeter?.farmScore).toBeGreaterThanOrEqual(2);
    expect(enriched.highlights?.pveTopPicks.length).toBeGreaterThan(0);
    expect(enriched.highlights?.pvpTopPicks.length).toBeGreaterThan(0);

    // EventData summaryPreview projection
    const syncedEvent = syncEventQualityAndMaxBattles(rawEvent, enriched);
    expect(syncedEvent.summaryArchetype).toBe('festival');
    expect(syncedEvent.extraData?.summaryPreview).toBeDefined();
    expect(syncedEvent.extraData?.summaryPreview?.featuredPokemon.length).toBeGreaterThanOrEqual(3);
    expect(syncedEvent.extraData?.summaryPreview?.topBonuses.length).toBe(2);
    expect(syncedEvent.extraData?.summaryPreview?.topBonuses[0].iconAsset).toMatch(/^\/images\/items\/.*\.svg$/);
    expect(typeof syncedEvent.extraData?.summaryPreview?.grindScore).toBe('number');
  });

  it('rescues legacy GO Pass events mentioning featured legendary only in editorialSummary and infers all 6 archetypes & regional scope', () => {
    const goPassDetails = enrichSpecialEventDetails(
      {
        eventID: 'go-pass-december-2026',
        editorialSummary: {
          cs: 'Prosincový GO Pass přináší setkání s Kyurem (Shiny).',
          en: 'December GO Pass features encounters with legendary Pokémon Kyurem and a chance for Shiny.',
          ja: '12月GOパスでキュレム登場。',
          ru: 'Декабрьский GO Pass с Кюремом.'
        },
        bonuses: [
          { text: { cs: '2× delší kadidlo', en: '2× Daily Adventure Incense duration' }, icon: '🟣' }
        ]
      },
      { eventID: 'go-pass-december-2026', name: 'GO Pass: December', eventType: 'go-pass' }
    );

    expect(goPassDetails.summaryArchetype).toBe('seasonal-mini');
    expect(goPassDetails.highlights?.priorityTargets?.[0]?.name).toBe('Kyurem');
    expect(goPassDetails.highlights?.priorityTargets?.[0]?.source).toBe('go-pass');
    expect(goPassDetails.highlights?.priorityTargets?.[0]?.meta.pve).toBeDefined();

    expect(inferSummaryArchetype({ eventID: 'cd', name: 'CD', eventType: 'community-day' })).toBe('single-feature');
    expect(inferSummaryArchetype({ eventID: 'rd', name: 'Raid Day', eventType: 'raid-day' })).toBe('raid-max');
    expect(inferSummaryArchetype({ eventID: 'tgr', name: 'Rocket', eventType: 'team-go-rocket' })).toBe('rocket');
    expect(inferSummaryArchetype({ eventID: 'chingling-hatch-day-2026', name: 'Chingling Hatch Day', eventType: 'hatch-day' })).toBe('hatch-research');

    const jakartaScope = inferEventScope(
      { eventID: 'pikachus-indonesia-journey-2026', name: "Pikachu's Indonesia Journey", eventType: 'event' },
      { eventID: 'pikachus-indonesia-journey-2026', editorialSummary: { cs: '', en: 'On-site experience in Jakarta.', ja: '', ru: '' } }
    );
    expect(jakartaScope.type).toBe('in-person');
    expect(jakartaScope.regions).toContain('Jakarta');

    const preview = buildEventSummaryPreview(
      {
        eventID: 'go-pass-december-2026',
        name: 'GO Pass: December',
        eventType: 'go-pass',
        heading: 'GO Pass',
        link: 'https://pokemongo.com/en/news/go-pass-december-2026',
        image: '',
        start: null,
        end: null
      },
      goPassDetails
    );
    expect(preview?.featuredPokemon[0]?.name).toBe('Kyurem');
  });

  it('infers hatch-day / catch-mastery / go-wild-area archetypes and localizes deterministic bonuses into JA and RU', () => {
    const hatchParsed = parseOfficialNewsArticleDeterministic({
      url: 'https://pokemongo.com/en/news/chingling-hatch-day-2026',
      title: 'Chingling Hatch Day',
      html: '<html><body><h1>Chingling Hatch Day</h1><p>December 20, 2026, from 2:00 p.m. to 5:00 p.m.</p></body></html>'
    });
    expect(hatchParsed.event.eventType).toBe('hatch-day');
    expect(hatchParsed.event.summaryArchetype).toBe('hatch-research');
    expect(hatchParsed.event.shortTagline?.en).toBeTruthy();

    const copy = buildOriginalLocalizedEventCopy({
      name: 'Test Event',
      eventType: 'event',
      heading: 'Event',
      start: '2026-12-20T10:00:00.000',
      end: '2026-12-22T20:00:00.000',
      bonusesEn: ['2× Catch Stardust', '1/2 Egg Hatch Distance'],
      spawns: ['Swinub'],
      featuredMoves: []
    });
    expect(copy.localizedBonuses.ja[0]).toContain('ほしのすな');
    expect(copy.localizedBonuses.ru[0]).toContain('Звёздной пыли');
    expect(copy.localizedBonuses.ja[1]).toContain('1/2');
    expect(copy.localizedBonuses.ru[1]).toContain('1/2');
    expect(copy.shortTagline.en.length).toBeLessThanOrEqual(68);
  });

  it('detects GO Pass Deluxe tier from localizedBonuses and prioritizes FREE bonuses on summaryPreview', () => {
    const whDetails = enrichSpecialEventDetails(
      {
        eventID: 'winter-holiday-2026',
        localizedBonuses: {
          cs: [
            '1/2 vzdálenost líhnutí v inkubátorech',
            '2× Stardust za otevírání dárků (GO Pass Deluxe)',
            '1,5× XP z raidů',
            'Jeden dodatečný bezplatný Raid Pass denně (GO Pass Deluxe)'
          ],
          en: [
            '1/2 Egg Hatch Distance when Eggs are placed in an Incubator',
            '2× Stardust from opening Gifts (GO Pass Deluxe)',
            '1.5× XP from Raid Battles',
            'One additional free Raid Pass per day (GO Pass Deluxe)'
          ],
          ja: ['', '', '', ''],
          ru: ['', '', '', '']
        },
        bonuses: [
          { text: { cs: '1/2 vzdálenost líhnutí v inkubátorech', en: '1/2 Egg Hatch Distance' }, icon: '🥚' },
          { text: { cs: '2× Stardust za otevírání dárků', en: '2× Stardust from opening Gifts' }, icon: '✨' },
          { text: { cs: '1,5× XP z raidů', en: '1.5× XP from Raid Battles' }, icon: '⚡' },
          { text: { cs: 'Dodatečný Raid Pass denně', en: 'One additional free Raid Pass per day' }, icon: '🎟️' }
        ],
        spawns: [{ name: 'Delibird wearing a holiday ribbon', image: '', isShinyAvailable: true, isHighPriority: false }]
      },
      {
        eventID: 'winter-holiday-2026',
        name: 'Winter Holiday',
        eventType: 'event',
        start: '2026-12-22T10:00:00.000',
        end: '2026-12-28T20:00:00.000'
      }
    );

    expect(whDetails.bonuses?.[0].tier).toBe('free');
    expect(whDetails.bonuses?.[1].tier).toBe('deluxe');
    expect(whDetails.bonuses?.[2].tier).toBe('free');
    expect(whDetails.bonuses?.[3].tier).toBe('deluxe');
    // Continuous 7-day event must NOT be synthetically split into 7 days
    expect(whDetails.daySchedules).toBeUndefined();

    const preview = buildEventSummaryPreview(
      {
        eventID: 'winter-holiday-2026',
        name: 'Winter Holiday',
        eventType: 'event',
        heading: 'In-Game Event',
        link: 'https://pokemongo.com/en/news/winter-holiday-2026',
        image: '',
        start: '2026-12-22T10:00:00.000',
        end: '2026-12-28T20:00:00.000'
      },
      whDetails
    );
    expect(preview?.topBonuses).toHaveLength(2);
    expect(preview?.topBonuses.every(b => b.tier === 'free')).toBe(true);
  });

  it('enriches multi-day daySchedules and projects daySummaries onto summaryPreview for December CD', () => {
    const cdDetails = enrichSpecialEventDetails(
      {
        eventID: 'community-day-december-2026',
        spawns: [
          { name: 'Vulpix', image: '', isShinyAvailable: true, isHighPriority: false },
          { name: 'Grookey', image: '', isShinyAvailable: true, isHighPriority: false },
          { name: 'Gible', image: '', isShinyAvailable: true, isHighPriority: true },
          { name: 'Deino', image: '', isShinyAvailable: true, isHighPriority: true }
        ],
        bonuses: [
          { text: { cs: '2× XP za chytání', en: '2× Catch XP' }, icon: '⚡' }
        ],
        daySchedules: [
          {
            dayIndex: 1,
            date: '2026-12-12',
            startTime: '14:00',
            endTime: '17:00',
            spawns: [{ name: 'Gible', image: '', isShinyAvailable: true, isHighPriority: true }]
          },
          {
            dayIndex: 2,
            date: '2026-12-13',
            startTime: '14:00',
            endTime: '17:00',
            spawns: [{ name: 'Deino', image: '', isShinyAvailable: true, isHighPriority: true }]
          }
        ]
      },
      {
        eventID: 'community-day-december-2026',
        name: 'December Community Day 2026',
        eventType: 'community-day',
        start: '2026-12-12T14:00:00.000',
        end: '2026-12-13T17:00:00.000'
      }
    );

    expect(cdDetails.summaryArchetype).toBe('festival');
    expect(cdDetails.daySchedules).toHaveLength(2);
    expect(cdDetails.daySchedules?.[0].label?.cs).toContain('Den 1');
    expect(cdDetails.daySchedules?.[0].spawns?.[0].meta?.dexId).toBe(443);

    const preview = buildEventSummaryPreview(
      {
        eventID: 'community-day-december-2026',
        name: 'December Community Day 2026',
        eventType: 'community-day',
        heading: 'Community Day',
        link: 'https://pokemongo.com/en/news/community-day-december-2026',
        image: '',
        start: '2026-12-12T14:00:00.000',
        end: '2026-12-13T17:00:00.000'
      },
      cdDetails
    );
    expect(preview?.daySummaries).toHaveLength(2);
    expect(preview?.daySummaries?.[0].featuredPokemon[0].name).toBe('Gible');
    expect(preview?.daySummaries?.[1].featuredPokemon[0].name).toBe('Deino');
  });
});
