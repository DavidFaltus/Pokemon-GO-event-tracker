// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { EventData } from './EventCard';

const exportAsPngMock = vi.fn(async () => {});

vi.mock('../hooks/useInfographicExport', () => ({
  useInfographicExport: () => ({
    posterRef: { current: null },
    isExporting: false,
    exportSuccess: false,
    exportAsPng: exportAsPngMock,
  }),
}));

import { EventInfographic } from './EventInfographic';

const sampleSpecialEvent: EventData = {
  eventID: 'pokemon-go-fest-test-2026',
  name: 'Pokémon GO Fest Test',
  eventType: 'event',
  heading: 'Event',
  link: 'https://pokemongo.com/en/news/test',
  image: '/images/banners/default.svg',
  start: '2026-07-10T10:00:00Z',
  end: '2026-07-12T18:00:00Z',
  editorialSummary: {
    cs: 'Dlouhý odstavcový text který nikdy nepatří na infografiku.',
    en: 'Long marketing prose paragraph that must NEVER appear on the 4:5 poster summary.',
    ja: '長文マーケティングテキスト',
    ru: 'Длинный абзац текста',
  },
};

const sampleSpecialDetails = {
  shortTagline: {
    cs: 'Globální festival s Mega Rayquazou a 2× Candy',
    en: 'Global festival with Mega Rayquaza & 2× Candy',
    ja: 'メガレックウザ＆アメ2倍のグローバルイベント',
    ru: 'Глобальный фестиваль с Мега Рейквазой и 2× конфет',
  },
  scope: {
    type: 'global' as const,
    ticketMode: 'optional-ticket' as const,
  },
  highlights: {
    pveTopPicks: ['Mega Rayquaza (Czech legacy prose wall that must NOT be rendered)'],
    pvpTopPicks: ['Clodsire (Czech legacy prose wall that must NOT be rendered)'],
    mustDoBonuses: ['2× Catch Candy'],
    grindScore: 'S' as const,
    valueMeter: {
      shinyScore: 3 as const,
      pvpScore: 2 as const,
      pveScore: 3 as const,
      farmScore: 3 as const,
      shinyCount: 8,
      debutCount: 2,
    },
    priorityTargets: [
      {
        name: 'Mega Rayquaza',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10079.png',
        isShinyAvailable: true,
        source: 'raid' as const,
        reasonTag: 'pve-top' as const,
        meta: {
          dexId: 384,
          types: ['Dragon', 'Flying'],
          formBadge: 'mega' as const,
          hundoCp: { l20: 2191, l25: 2739 },
          pve: { tier: 'S' as const, type: 'Flying', typeRank: 1 },
        },
      },
      {
        name: 'Paldean Wooper',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10253.png',
        isShinyAvailable: true,
        source: 'wild' as const,
        reasonTag: 'shiny-debut' as const,
        meta: {
          dexId: 194,
          types: ['Poison', 'Ground'],
          isShinyDebut: true,
          pvp: { league: 'GL' as const, rank: 16, score: 92, evolvedFrom: 'Clodsire' },
        },
      },
    ],
  },
  bonuses: [
    {
      text: { cs: '2× Candy za chytání', en: '2× Catch Candy', ja: '捕獲時のアメ2倍', ru: '2× конфет за поимку' },
      shortLabel: { cs: 'Candy za chytání', en: 'Catch Candy', ja: '捕獲アメ', ru: 'Конфеты' },
      valueBadge: '2×',
      iconAsset: '/images/items/rare-candy.svg',
      tier: 'free' as const,
      icon: '🍬',
    },
  ],
  spawns: [
    {
      name: 'Pikachu',
      image: '/images/items/poke-ball.svg',
      isShinyAvailable: true,
      habitat: { cs: 'Louka', en: 'Meadow', ja: '草原', ru: 'Луг' },
      meta: { dexId: 25, types: ['Electric'] },
    },
    {
      name: 'Beldum',
      image: '/images/items/poke-ball.svg',
      isShinyAvailable: true,
      habitat: { cs: 'Les', en: 'Forest', ja: '森', ru: 'Лес' },
      meta: { dexId: 374, types: ['Steel', 'Psychic'], pve: { tier: 'A' as const, type: 'Steel', typeRank: 5 } },
    },
  ],
  raids: [
    {
      tier: 'mega',
      list: [
        {
          name: 'Mega Rayquaza',
          canBeShiny: true,
          meta: {
            dexId: 384,
            types: ['Dragon', 'Flying'],
            hundoCp: { l20: 2191, l25: 2739 },
            raidDifficulty: { tier: 'hard-group', players: '5+ Players', topCounters: ['Mamoswine', 'Baxcalibur'] },
          },
        },
      ],
    },
  ],
  featuredAttacks: [
    {
      pokemonName: 'Metagross',
      moveName: 'Meteor Mash',
      moveType: 'Steel',
      acquisition: 'evolve' as const,
      isEliteMove: true,
    },
  ],
  eggs: [
    {
      distance: '7km',
      contents: [{ name: 'Larvesta', image: '/images/items/poke-ball.svg', isShinyAvailable: true, meta: { dexId: 636, types: ['Bug', 'Fire'], hundoCp: { l20: 848 } } }],
    },
  ],
  research: [
    {
      task: { cs: 'Protoč 5 PokéStopů', en: 'Spin 5 PokéStops', ja: 'ポケストップ5回', ru: 'Покрути 5 покестопов' },
      reward: 'Beldum',
      rewardItems: [
        { name: 'Beldum', kind: 'pokemon' as const, image: '/images/items/poke-ball.svg', isShinyAvailable: true, l15MaxCp: 418 },
      ],
    },
  ],
};

describe('EventInfographic Phase 2 visual-first redesign', () => {
  beforeEach(() => {
    exportAsPngMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('defaults to Overview Summary Cut with ValueMeter, Top Priority Tiles, BonusIconPills, and ZERO prose walls', () => {
    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={sampleSpecialDetails} />
    );

    expect(screen.getByRole('button', { name: /1\. Overview & Bonuses/i }).className).toContain('active');
    // Tagline shown, editorial prose wall NOT shown, old Czech bullet wall NOT shown
    expect(screen.getByText('Global festival with Mega Rayquaza & 2× Candy')).toBeInTheDocument();
    expect(screen.queryByText(/Long marketing prose/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Czech legacy prose wall/i)).not.toBeInTheDocument();

    // Value Meter & Priority Targets rendered
    expect(container.querySelector('.ei-value-meter-bar')).not.toBeNull();
    expect(screen.getByText('TOP TARGETS TO HUNT')).toBeInTheDocument();
    expect(screen.getByText('Mega Rayquaza')).toBeInTheDocument();
    expect(screen.getByText('#1 Flying')).toBeInTheDocument();
    expect(screen.getByText('GL #16')).toBeInTheDocument();
    expect(screen.getByText('2×')).toBeInTheDocument();
    expect(screen.getByText('Catch Candy')).toBeInTheDocument();
  });

  it('renders localized habitat counts, Mega Raid types + Hundo CP + counters, and visual Research/Attacks with zero Czech leaks', () => {
    const { container, rerender } = render(
      <EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={sampleSpecialDetails} />
    );

    fireEvent.click(screen.getByRole('button', { name: /2\. Spawns & Habitats/i }));
    expect(screen.queryByText(/Pokémonů/i)).not.toBeInTheDocument();
    expect(screen.getAllByText('1 Pokémon').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /3\. Mega Raids & Bosses/i }));
    const typesRow = container.querySelector('.ei-mega-types');
    expect(typesRow?.textContent).toContain('Dragon');
    expect(typesRow?.textContent).toContain('Flying');
    expect(screen.getByText(/L20 2191/)).toBeInTheDocument();
    expect(container.querySelectorAll('.ei-counter-mini-img').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: /4\. Research & Moves/i }));
    expect(screen.queryByText(/získá útok/i)).not.toBeInTheDocument();
    expect(screen.getByText('Meteor Mash')).toBeInTheDocument();
    expect(screen.getByText('Evolve')).toBeInTheDocument();
    expect(screen.getByText('L15 418')).toBeInTheDocument();

    rerender(<EventInfographic event={sampleSpecialEvent} lang="ru" specialDetails={sampleSpecialDetails} />);
    fireEvent.click(screen.getByRole('button', { name: /2\. Спавны и биомы/i }));
    expect(screen.getAllByText('1 покемонов').length).toBeGreaterThan(0);
  });

  it('exports all 4 slides sequentially when clicking Download All Parts', async () => {
    render(<EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={sampleSpecialDetails} />);

    fireEvent.click(screen.getByRole('button', { name: /Download All Parts/i }));

    await waitFor(() => expect(exportAsPngMock).toHaveBeenCalledTimes(4), { timeout: 3000 });
    const exportedNames = exportAsPngMock.mock.calls.map((c: any) => c[0]);
    expect(exportedNames[0]).toContain('_overview_4x5');
    expect(exportedNames[1]).toContain('_spawns_4x5');
    expect(exportedNames[2]).toContain('_raids_4x5');
    expect(exportedNames[3]).toContain('_research_4x5');
  });

  it('applies ei-density-sparse, hero spotlight tiles, and expanded 12-16 preview pool on sparse overview events', () => {
    const sparseDetails = {
      highlights: {
        priorityTargets: [sampleSpecialDetails.highlights.priorityTargets[0]],
        valueMeter: { shinyScore: 2 as const, pveScore: 3 as const, pvpScore: 0 as const, farmScore: 1 as const },
      },
      bonuses: [],
      spawns: Array.from({ length: 12 }, (_, idx) => ({
        name: `SpawnMon${idx + 1}`,
        image: '/images/items/poke-ball.svg',
        isShinyAvailable: idx % 2 === 0,
      })),
      eggs: [
        {
          distance: '7km',
          contents: [
            { name: 'EggMon1', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
            { name: 'EggMon2', image: '/images/items/poke-ball.svg', isShinyAvailable: false },
          ],
        },
      ],
      research: [
        {
          task: { en: 'Catch 5 Pokémon' },
          rewardItems: [
            { name: 'ResearchMon1', kind: 'pokemon' as const, image: '/images/items/poke-ball.svg', isShinyAvailable: true },
          ],
        },
      ],
      featuredAttacks: [
        { pokemonName: 'AttackMon1', moveName: 'Blast Burn', moveType: 'Fire', acquisition: 'evolve' as const },
      ],
    };

    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={sparseDetails} />
    );

    const body = container.querySelector('.ei-body');
    expect(body).toHaveClass('ei-density-sparse');
    expect(body?.getAttribute('data-density')).toBe('sparse');

    // Solo priority target scales up to hero variant
    expect(container.querySelectorAll('.ei-priority-grid .pst-hero').length).toBe(1);

    // Zero bonuses -> expanded 16-slot preview pool pulling spawns, eggs, research rewardItems & featuredAttacks
    const previewGrid = container.querySelector('.ei-mini-preview-grid');
    expect(previewGrid?.getAttribute('data-capacity')).toBe('16');
    expect(container.querySelectorAll('.ei-mini-avatar').length).toBe(16);
  });

  it('applies ei-density-dense and keeps overview compact and clip-free on dense events', () => {
    const denseDetails = {
      highlights: {
        valueMeter: { shinyScore: 3 as const, pveScore: 3 as const, pvpScore: 3 as const, farmScore: 3 as const },
        priorityTargets: [
          { name: 'Rayquaza', isShinyAvailable: true, source: 'raid' as const, reasonTag: 'pve-top' as const, meta: { dexId: 384, types: ['Dragon'] } },
          { name: 'Groudon', isShinyAvailable: true, source: 'raid' as const, reasonTag: 'pve-top' as const, meta: { dexId: 383, types: ['Ground'] } },
          { name: 'Kyogre', isShinyAvailable: true, source: 'raid' as const, reasonTag: 'pve-top' as const, meta: { dexId: 382, types: ['Water'] } },
          { name: 'Mewtwo', isShinyAvailable: true, source: 'raid' as const, reasonTag: 'pve-top' as const, meta: { dexId: 150, types: ['Psychic'] } },
        ],
      },
      bonuses: Array.from({ length: 6 }, (_, i) => ({
        text: { en: `2× Bonus ${i + 1}` },
        shortLabel: { en: `Bonus ${i + 1}` },
        valueBadge: '2×',
        iconAsset: '/images/items/stardust.svg',
      })),
      spawns: Array.from({ length: 15 }, (_, idx) => ({
        name: `DenseSpawn${idx + 1}`,
        image: '/images/items/poke-ball.svg',
        isShinyAvailable: true,
      })),
    };

    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={denseDetails} />
    );

    const body = container.querySelector('.ei-body');
    expect(body).toHaveClass('ei-density-dense');
    expect(body?.getAttribute('data-density')).toBe('dense');
    expect(container.querySelectorAll('.ei-priority-grid .pst-spotlight').length).toBe(4);

    // Dense overview caps preview pool to 6 slots (5 avatars + 1 "+N more" pill)
    const previewGrid = container.querySelector('.ei-mini-preview-grid');
    expect(previewGrid?.getAttribute('data-capacity')).toBe('6');
    expect(container.querySelectorAll('.ei-mini-avatar').length).toBe(5);
    expect(container.querySelector('.ei-mini-more-pill')).not.toBeNull();

    // Switch to Spawns slide (15 spawns -> dense 4-col compact grid)
    fireEvent.click(screen.getByRole('button', { name: /2\. Spawns & Habitats/i }));
    expect(container.querySelector('.ei-body')).toHaveClass('ei-density-dense');
    expect(container.querySelector('.ei-compact-tiles-grid.cols-4')).not.toBeNull();
  });

  it('scales detail slides adaptively for sparse raids (1 Mega boss) and sparse spawns (2 spawns)', () => {
    const sparseDetailSlides = {
      highlights: { priorityTargets: [sampleSpecialDetails.highlights.priorityTargets[0]] },
      bonuses: sampleSpecialDetails.bonuses,
      spawns: [
        { name: 'Pikachu', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
        { name: 'Eevee', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
      ],
      raids: sampleSpecialDetails.raids,
    };

    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={sparseDetailSlides} />
    );

    fireEvent.click(screen.getByRole('button', { name: /2\. Spawns & Habitats/i }));
    expect(container.querySelector('.ei-body')).toHaveClass('ei-density-sparse');
    expect(container.querySelector('.ei-compact-tiles-grid.cols-2')).not.toBeNull();
    expect(container.querySelectorAll('.ei-section-spawns .pst-hero').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: /3\. Mega Raids & Bosses/i }));
    expect(container.querySelector('.ei-body')).toHaveClass('ei-density-sparse');
    expect(container.querySelector('.ei-mega-grid.count-1.mega-only')).not.toBeNull();
  });

  it('renders Full Summary + Day 1 / Day 2 scope switcher for multi-day events and switches poster cleanly', () => {
    const decCdEvent: EventData = {
      ...sampleSpecialEvent,
      eventID: 'community-day-december-2026',
      name: 'December Community Day 2026',
      localizedName: {
        cs: 'Prosincový Community Day 2026',
        en: 'December Community Day 2026',
        ja: '12月コミュニティ・デイ2026',
        ru: 'Декабрьский День сообщества 2026',
      },
      eventType: 'community-day',
      start: '2026-12-12T14:00:00.000',
      end: '2026-12-13T17:00:00.000',
    };

    const decCdDetails = {
      ...sampleSpecialDetails,
      daySchedules: [
        {
          dayIndex: 1,
          date: '2026-12-12',
          startTime: '14:00',
          endTime: '17:00',
          label: { cs: 'Den 1 (So 12. 12.)', en: 'Day 1 (Sat Dec 12)' },
          spawns: [{ name: 'Tinkatink', image: '/images/items/poke-ball.svg', isShinyAvailable: true }],
          featuredAttacks: [{ pokemonName: 'Tinkaton', moveName: 'Gigaton Hammer', isEliteMove: true }],
        },
        {
          dayIndex: 2,
          date: '2026-12-13',
          startTime: '14:00',
          endTime: '17:00',
          label: { cs: 'Den 2 (Ne 13. 12.)', en: 'Day 2 (Sun Dec 13)' },
          spawns: [{ name: 'Gible', image: '/images/items/poke-ball.svg', isShinyAvailable: true }],
          featuredAttacks: [{ pokemonName: 'Garchomp', moveName: 'Earth Power', isEliteMove: true }],
        },
      ],
    };

    render(<EventInfographic event={decCdEvent} lang="cs" specialDetails={decCdDetails} />);

    // Default keeps Full Summary slides intact
    expect(screen.getByRole('tab', { name: /Celý souhrn/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: /1\. Přehled & Bonusy/i })).toBeInTheDocument();

    // Switch to Day 1
    fireEvent.click(screen.getByRole('tab', { name: /Den 1 \(So 12\. 12\.\)/i }));
    expect(screen.getByText('Tinkatink')).toBeInTheDocument();
    expect(screen.getByText('Gigaton Hammer')).toBeInTheDocument();
    expect(screen.getByText('14:00 – 17:00')).toBeInTheDocument();

    // Switch to Day 2
    fireEvent.click(screen.getByRole('tab', { name: /Den 2 \(Ne 13\. 12\.\)/i }));
    expect(screen.getByText('Gible')).toBeInTheDocument();
    expect(screen.getByText('Earth Power')).toBeInTheDocument();
  });

  it('localizes download button part names, badge labels, and exposes data-slide-index on slide tabs only', () => {
    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="cs" specialDetails={sampleSpecialDetails} />
    );

    // Overview download button uses Czech label ("Přehled"), never raw "overview"
    expect(screen.getByRole('button', { name: /Stáhnout tuto část \(Přehled\)/i })).toBeInTheDocument();

    // Switch to spawns tab -> Czech label ("Spawny"), never raw "spawns"
    fireEvent.click(screen.getByRole('button', { name: /2\. Spawny & Habitaty/i }));
    expect(screen.getByRole('button', { name: /Stáhnout tuto část \(Spawny\)/i })).toBeInTheDocument();

    // Only actual slides carry data-slide-index (0..3), NOT the "all" tab
    const slideBtns = container.querySelectorAll('.ei-part-btn[data-slide-index]');
    expect(slideBtns.length).toBe(4);
    expect(container.querySelector('.ei-part-btn[data-part="all"]')?.hasAttribute('data-slide-index')).toBe(false);
  });

  it('renders localized Catch Mastery & Harvest widgets without English leaks in ja/cs/ru', () => {
    const catchEvent: EventData = {
      ...sampleSpecialEvent,
      eventID: 'catch-mastery-test',
      name: 'Catch Mastery: Ice',
      eventType: 'catch-mastery',
    };
    const { rerender } = render(
      <EventInfographic event={catchEvent} lang="ja" specialDetails={{ bonuses: sampleSpecialDetails.bonuses }} />
    );
    expect(screen.getByText('キャッチマスター')).toBeInTheDocument();
    expect(screen.getByText('ナイス')).toBeInTheDocument();
    expect(screen.getByText('エクセレント')).toBeInTheDocument();
    expect(screen.getByText('アメ+3 • 確定XL')).toBeInTheDocument();

    const harvestEvent: EventData = {
      ...sampleSpecialEvent,
      eventID: 'harvest-test',
      name: 'Harvest Festival',
      eventType: 'harvest-festival',
    };
    rerender(
      <EventInfographic event={harvestEvent} lang="cs" specialDetails={{ bonuses: sampleSpecialDetails.bonuses }} />
    );
    expect(screen.getByText('DOŽÍNKOVÝ FESTIVAL')).toBeInTheDocument();
    expect(screen.getByText('Malá')).toBeInTheDocument();
    expect(screen.getByText('Střední')).toBeInTheDocument();
    expect(screen.getByText('Velká')).toBeInTheDocument();
  });

  it('renders a graceful visual fallback card when an event has zero structured details, and renders GO Pass summary when present', () => {
    const emptyEvent: EventData = {
      eventID: 'brand-new-event-2026',
      name: 'Mystery Event 2026',
      eventType: 'event',
      heading: 'Event',
      link: 'https://pokemongo.com/en/news/mystery',
      image: '/images/banners/default.svg',
      start: '2026-09-01T10:00:00Z',
      end: '2026-09-05T20:00:00Z',
    };
    const { container, rerender } = render(<EventInfographic event={emptyEvent} lang="cs" />);
    expect(container.querySelector('.ei-no-data')).not.toBeNull();
    expect(screen.getByText('Podrobnosti události se připravují')).toBeInTheDocument();

    rerender(
      <EventInfographic
        event={emptyEvent}
        lang="en"
        specialDetails={{
          goPass: {
            featuredEncounter: 'Victini',
            ranks: [{ rank: 100, deluxeReward: { name: 'Victini' } }],
          },
        }}
      />
    );
    expect(container.querySelector('.ei-gopass-box')).not.toBeNull();
    expect(screen.getByText('Rank 100')).toBeInTheDocument();
  });

  it('bounds dense overview bonuses with +N pill when a special widget is present and caps crowded Research slides cleanly', () => {
    const catchEvent: EventData = {
      ...sampleSpecialEvent,
      eventID: 'dense-catch-mastery-2027',
      name: 'Catch Mastery: Dragon',
      eventType: 'catch-mastery',
    };
    const crowdedDetails = {
      bonuses: Array.from({ length: 7 }, (_, i) => ({
        text: { en: `2× Special Bonus ${i + 1}` },
        shortLabel: { en: `Bonus ${i + 1}` },
        valueBadge: '2×',
        iconAsset: '/images/items/stardust.svg',
      })),
      featuredAttacks: Array.from({ length: 4 }, (_, i) => ({
        pokemonName: `DragonMon${i + 1}`,
        moveName: `Move ${i + 1}`,
        moveType: 'Dragon',
        acquisition: 'evolve' as const,
      })),
      eggs: [
        { distance: '2km', contents: [{ name: 'Dratini' }] },
        { distance: '7km', contents: [{ name: 'Bagon' }] },
      ],
      research: Array.from({ length: 5 }, (_, i) => ({
        task: { en: `Catch ${i + 1} Dragon Pokémon` },
        reward: `Dratini ${i + 1}`,
      })),
    };

    const { container } = render(
      <EventInfographic event={catchEvent} lang="en" specialDetails={crowdedDetails} />
    );

    // Overview with Catch Mastery widget caps bonuses to 4 + "+3" pill
    expect(container.querySelectorAll('.ei-bonus-pills-grid .bip-pill').length).toBe(4);
    expect(container.querySelector('.ei-section-bonuses .ei-section-more-pill')?.textContent).toBe('+3');

    // Switch to Research slide (3 sections active -> attacks capped at 2, eggs at 1, research at 2, all with +N pills)
    fireEvent.click(screen.getByRole('button', { name: /4\. Research & Moves/i }));
    expect(container.querySelectorAll('.ei-attack-card').length).toBe(2);
    expect(container.querySelector('.ei-section-attacks .ei-section-more-pill')?.textContent).toBe('+2');
    expect(container.querySelectorAll('.ei-egg-group').length).toBe(1);
    expect(container.querySelector('.ei-section-eggs .ei-section-more-pill')?.textContent).toBe('+1');
    expect(container.querySelectorAll('.ei-research-row').length).toBe(2);
    expect(container.querySelector('.ei-section-research .ei-section-more-pill')?.textContent).toBe('+3');
  });

  it('localizes costume target base species cleanly in JA while preserving localized costume badges', () => {
    const nyDetails = {
      highlights: {
        priorityTargets: [
          {
            name: 'Pikachu wearing a party hat',
            image: '/images/items/poke-ball.svg',
            isShinyAvailable: true,
            source: 'wild' as const,
            reasonTag: 'shiny-debut' as const,
            meta: { dexId: 25, types: ['Electric'] },
          },
          {
            name: 'Jigglypuff wearing a ribbon',
            image: '/images/items/poke-ball.svg',
            isShinyAvailable: true,
            source: 'wild' as const,
            reasonTag: 'pvp-top' as const,
            meta: { dexId: 39, types: ['Normal', 'Fairy'] },
          },
          {
            name: "Hoothoot wearing a New Year's outfit",
            image: '/images/items/poke-ball.svg',
            isShinyAvailable: true,
            source: 'wild' as const,
            reasonTag: 'pvp-top' as const,
            meta: { dexId: 163, types: ['Normal', 'Flying'] },
          },
        ],
      },
      bonuses: sampleSpecialDetails.bonuses,
    };

    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="ja" specialDetails={nyDetails} />
    );

    const names = Array.from(container.querySelectorAll('.ei-priority-grid .pst-name')).map(
      (el) => el.textContent
    );
    expect(names).toEqual(['ピカチュウ', 'プリン', 'ホーホー']);
    // Costume chips still rendered alongside localized species names
    expect(container.querySelectorAll('.ei-priority-grid .pst-form-chip.form-costume').length).toBe(3);
  });

  it('uses compact dense layout and single-row 6-slot pool preview when Overview has all 3 sections (4 targets + 3 bonuses + pool)', () => {
    const nyThreeSectionDetails = {
      highlights: {
        valueMeter: { shinyScore: 3 as const, pveScore: 1 as const, pvpScore: 2 as const, farmScore: 2 as const },
        priorityTargets: [
          { name: 'Pikachu wearing a party hat', isShinyAvailable: true, source: 'wild' as const, reasonTag: 'shiny-debut' as const, meta: { dexId: 25, types: ['Electric'] } },
          { name: 'Jigglypuff wearing a ribbon', isShinyAvailable: true, source: 'wild' as const, reasonTag: 'pvp-top' as const, meta: { dexId: 39, types: ['Normal', 'Fairy'] } },
          { name: "Hoothoot wearing a New Year's outfit", isShinyAvailable: true, source: 'wild' as const, reasonTag: 'pvp-top' as const, meta: { dexId: 163, types: ['Normal', 'Flying'] } },
          { name: 'Pichu', isShinyAvailable: true, source: 'egg' as const, reasonTag: 'shiny-debut' as const, meta: { dexId: 172, types: ['Electric'] } },
        ],
      },
      bonuses: [
        { text: { en: 'Increased Shiny odds' }, shortLabel: { en: 'Shiny Odds' }, valueBadge: '✨+', iconAsset: '/images/items/shiny-sparkle.svg' },
        { text: { en: 'Guaranteed Lucky limit to 55' }, shortLabel: { en: 'Lucky Trades' }, valueBadge: '55', iconAsset: '/images/items/stardust.svg' },
        { text: { en: 'Increased Lucky Friend chance' }, shortLabel: { en: 'Lucky Friends' }, valueBadge: '↑', iconAsset: '/images/items/lucky-egg.svg' },
      ],
      spawns: Array.from({ length: 8 }, (_, idx) => ({
        name: `PoolMon${idx + 1}`,
        image: '/images/items/poke-ball.svg',
        isShinyAvailable: true,
      })),
    };

    const { container } = render(
      <EventInfographic event={sampleSpecialEvent} lang="en" specialDetails={nyThreeSectionDetails} />
    );

    const body = container.querySelector('.ei-body')!;
    expect(body).toHaveClass('ei-density-dense');
    expect(body).toHaveClass('ei-overview-three-sections');
    // Pool preview stays a single compact 6-column row (5 avatars + "+3 more" pill) instead of wrapping 2x6
    const previewGrid = container.querySelector('.ei-mini-preview-grid')!;
    expect(previewGrid.getAttribute('data-capacity')).toBe('6');
    expect(previewGrid).toHaveClass('cols-6');
    expect(container.querySelectorAll('.ei-mini-avatar').length).toBe(5);
    expect(container.querySelector('.ei-mini-more-pill')).not.toBeNull();
  });
});
