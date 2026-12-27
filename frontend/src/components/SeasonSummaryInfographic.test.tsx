// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { EventData } from './EventCard';

vi.mock('../hooks/useInfographicExport', () => ({
  useInfographicExport: () => ({
    posterRef: { current: null },
    isExporting: false,
    exportSuccess: false,
    exportAsPng: vi.fn(async () => {}),
  }),
}));

import { SeasonSummaryInfographic } from './SeasonSummaryInfographic';

const goPassEvent: EventData = {
  eventID: 'go-pass-december-2026',
  name: 'GO Pass: December',
  eventType: 'go-pass',
  heading: 'GO Pass',
  link: 'https://pokemongo.com/en/news/go-pass-december-2026',
  image: '/images/banners/default.svg',
  start: '2026-12-01T10:00:00Z',
  end: '2026-12-31T20:00:00Z',
};

const goPassDetails = {
  shortTagline: {
    cs: 'Odemkněte Kyurema na 100. úrovni',
    en: 'Unlock Kyurem at Rank 100',
    ja: 'ランク100でキュレム登場',
    ru: 'Откройте Кюрема на 100 ранге',
  },
  bonuses: [
    {
      text: { cs: '2× poškození v raidech', en: '2× Raid Damage', ja: 'レイドダメージ2倍', ru: '2× урон в рейдах' },
      shortLabel: { cs: 'Poškození v raidech', en: 'Raid Damage', ja: 'レイド火力', ru: 'Урон в рейдах' },
      valueBadge: '2×',
      iconAsset: '/images/items/premium-battle-pass.svg',
      tier: 'free' as const,
      icon: '⚔️',
    },
    {
      text: { cs: 'Extra časový inkubátor', en: 'Extra Timed Incubator', ja: '追加ふかそうち', ru: 'Доп. инкубатор' },
      shortLabel: { cs: 'Časový inkubátor', en: 'Timed Incubator', ja: '追加ふかそうち', ru: 'Инкубатор' },
      valueBadge: '+1',
      iconAsset: '/images/items/super-incubator.svg',
      tier: 'deluxe' as const,
      icon: '🥚',
    },
  ],
  goPass: {
    featuredEncounter: 'Kyurem',
    canBeShiny: true,
    deluxeHighlight: { en: 'Unlimited Timed Incubator', cs: 'Neomezený inkubátor' },
    ranks: [
      { rank: 25, freeReward: { name: 'Rare Candy' }, deluxeReward: { name: 'Super Incubator' } },
      { rank: 100, freeReward: { name: 'Kyurem' }, deluxeReward: { name: 'Kyurem' } },
    ],
  },
  highlights: {
    pveTopPicks: [],
    pvpTopPicks: [],
    mustDoBonuses: [],
    grindScore: 'A' as const,
    priorityTargets: [
      {
        name: 'Kyurem',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/646.png',
        isShinyAvailable: true,
        source: 'go-pass' as const,
        reasonTag: 'pve-top' as const,
        meta: { dexId: 646, types: ['Dragon', 'Ice'], pve: { tier: 'S' as const, type: 'Ice', typeRank: 2 } },
      },
    ],
  },
};

describe('SeasonSummaryInfographic visual upgrade', () => {
  afterEach(() => cleanup());

  it('renders sprite PokemonSummaryTile for Rank 100 reward and distinct Free vs Deluxe GO Pass tracks on Slide 2', () => {
    const { container } = render(
      <SeasonSummaryInfographic event={goPassEvent} specialDetails={goPassDetails} lang="en" />
    );

    // GO Pass defaults to Slide 2
    expect(container.querySelectorAll('.pst-art-img').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kyurem').length).toBeGreaterThan(0);
    expect(screen.getByText('#2 Ice')).toBeInTheDocument();
    expect(screen.getByText('FREE TRACK')).toBeInTheDocument();
    expect(screen.getByText(/DELUXE TRACK/i)).toBeInTheDocument();
    expect(screen.getByText('Timed Incubator')).toBeInTheDocument();

    // Switch to Slide 1 -> shows Free Overview BonusIconPill instead of Deluxe
    fireEvent.click(screen.getByRole('button', { name: /1\. Overview & Bonuses/i }));
    expect(screen.getByText('Raid Damage')).toBeInTheDocument();
  });

  it('applies adaptive ssi-density-sparse with hero spotlight on sparse Slide 1 and ssi-density-dense on crowded Slide 1', () => {
    const { container, rerender } = render(
      <SeasonSummaryInfographic event={goPassEvent} specialDetails={goPassDetails} lang="en" />
    );

    // Slide 2 has 1 featured target + tracks + 2 perks -> balanced density
    expect(container.querySelector('.ssi-body')?.getAttribute('data-density')).toBe('balanced');

    // Switch to Slide 1 (1 target + 1 free bonus -> sparse density + hero tile)
    fireEvent.click(screen.getByRole('button', { name: /1\. Overview & Bonuses/i }));
    const sparseBody = container.querySelector('.ssi-body');
    expect(sparseBody).toHaveClass('ssi-density-sparse');
    expect(sparseBody?.getAttribute('data-density')).toBe('sparse');
    expect(container.querySelectorAll('.ssi-targets-grid .pst-hero').length).toBe(1);

    // Re-render with dense seasonal data (3 targets + 6 free bonuses -> dense density + spotlight tiles)
    const denseSeasonDetails = {
      bonuses: Array.from({ length: 6 }, (_, i) => ({
        text: { en: `2× Seasonal Bonus ${i + 1}` },
        shortLabel: { en: `Seasonal ${i + 1}` },
        valueBadge: '2×',
        iconAsset: '/images/items/stardust.svg',
        tier: 'free' as const,
      })),
      highlights: {
        priorityTargets: [
          { name: 'Kyurem', isShinyAvailable: true, source: 'go-pass' as const, reasonTag: 'pve-top' as const, meta: { dexId: 646, types: ['Dragon', 'Ice'] } },
          { name: 'Zekrom', isShinyAvailable: true, source: 'raid' as const, reasonTag: 'pve-top' as const, meta: { dexId: 644, types: ['Dragon', 'Electric'] } },
          { name: 'Reshiram', isShinyAvailable: true, source: 'raid' as const, reasonTag: 'pve-top' as const, meta: { dexId: 643, types: ['Dragon', 'Fire'] } },
        ],
      },
    };

    rerender(
      <SeasonSummaryInfographic
        event={{ ...goPassEvent, eventType: 'season', name: 'Season of Legends' }}
        specialDetails={denseSeasonDetails}
        lang="en"
      />
    );

    const denseBody = container.querySelector('.ssi-body');
    expect(denseBody).toHaveClass('ssi-density-dense');
    expect(denseBody?.getAttribute('data-density')).toBe('dense');
    expect(container.querySelectorAll('.ssi-targets-grid .pst-spotlight').length).toBe(3);
  });

  it('localizes GO Pass rank range and empty perks fallback cleanly across JA and RU', () => {
    const { rerender } = render(
      <SeasonSummaryInfographic
        event={goPassEvent}
        specialDetails={{
          goPass: {
            ranks: [{ rank: 100, freeReward: { name: 'Kyurem' }, deluxeReward: { name: 'Kyurem' } }],
          },
        }}
        lang="ja"
      />
    );

    expect(screen.getByText('ランク 1 – 100')).toBeInTheDocument();
    expect(screen.getByText(/GOパスの特典・リワードは公式発表後/)).toBeInTheDocument();

    rerender(
      <SeasonSummaryInfographic
        event={goPassEvent}
        specialDetails={{
          goPass: {
            ranks: [{ rank: 100, freeReward: { name: 'Kyurem' }, deluxeReward: { name: 'Kyurem' } }],
          },
        }}
        lang="ru"
      />
    );

    expect(screen.getByText('Ранг 1 – 100')).toBeInTheDocument();
    expect(screen.getByText(/Перки и награды GO Pass обновляются/)).toBeInTheDocument();
  });

  it('caps dense GO Pass bonuses cleanly with +N overflow pills and exposes slide count attributes', () => {
    const nineBonuses = Array.from({ length: 9 }, (_, i) => ({
      text: { en: `Seasonal Perk ${i + 1}` },
      shortLabel: { en: `Perk ${i + 1}` },
      valueBadge: '+1',
      iconAsset: '/images/items/stardust.svg',
      tier: i < 5 ? ('free' as const) : ('deluxe' as const),
    }));
    const { container } = render(
      <SeasonSummaryInfographic
        event={goPassEvent}
        specialDetails={{
          ...goPassDetails,
          bonuses: [...nineBonuses, ...nineBonuses.slice(0, 3).map((b, i) => ({ ...b, shortLabel: { en: `Extra ${i + 1}` }, tier: 'free' as const }))],
        }}
        lang="en"
      />
    );

    const poster = container.querySelector('.ssi-poster')!;
    expect(poster.getAttribute('data-slide-count')).toBe('2');
    expect(poster.getAttribute('data-slide-index')).toBe('1');
    // Slide 2 has tracks + target + deluxeHighlight -> caps perks grid to 2 + overflow badge
    expect(container.querySelectorAll('.ssi-bonuses-grid .bip-pill').length).toBe(2);
    expect(container.querySelector('.ssi-section-perks .ssi-overflow-pill')?.textContent).toBe('+2');

    // Switch to Slide 1 -> caps 8 free bonuses to 6 + "+2" overflow pill
    fireEvent.click(screen.getByRole('button', { name: /1\. Overview & Bonuses/i }));
    expect(poster.getAttribute('data-slide-index')).toBe('0');
    expect(container.querySelectorAll('.ssi-bonuses-grid .bip-pill').length).toBe(6);
    expect(container.querySelector('.ssi-section-bonuses .ssi-overflow-pill')?.textContent).toBe('+2');
  });
});
