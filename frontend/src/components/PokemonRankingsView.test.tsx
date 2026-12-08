// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { PokemonRankingsView } from './PokemonRankingsView';
import type { Language } from '../data/translations';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={typeof href === 'string' ? href : href?.pathname || ''} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark', toggleTheme: vi.fn() }),
}));

const EXPECTED_CATEGORY_SLUGS = [
  'max-battles',
  'best-mega',
  'best-shadow',
  'great-league',
  'ultra-league',
  'master-league',
  'max-cp',
  'best-gym-defenders',
];

const EXPECTED_ATTACKER_TYPE_SLUGS = [
  'attackers-fire',
  'attackers-water',
  'attackers-grass',
  'attackers-electric',
  'attackers-dragon',
  'attackers-ghost',
  'attackers-dark',
  'attackers-fairy',
  'attackers-steel',
  'attackers-fighting',
  'attackers-ice',
  'attackers-rock',
  'attackers-ground',
  'attackers-flying',
  'attackers-psychic',
  'attackers-poison',
  'attackers-bug',
  'attackers-normal',
];

describe('PokemonRankingsView SEO & Quick-Navigation Hub', () => {
  beforeEach(() => {
    cleanup();
    mockPush.mockReset();
    localStorage.clear();
  });

  it('renders all 8 category hub links and all 18 PvE attacker type links with TypeIcon SVGs below the rankings list', () => {
    const { container } = render(<PokemonRankingsView lang="en" />);

    const hub = container.querySelector('nav.rankings-seo-hub-card');
    expect(hub).not.toBeNull();

    // Ensure hub is placed below .rankings-list
    const rankingsList = container.querySelector('.rankings-list');
    expect(rankingsList).not.toBeNull();
    expect(rankingsList!.compareDocumentPosition(hub!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const hubLinks = Array.from(hub!.querySelectorAll<HTMLAnchorElement>('a[href]'));
    const hrefs = hubLinks.map((a) => a.getAttribute('href'));

    for (const slug of EXPECTED_CATEGORY_SLUGS) {
      expect(hrefs).toContain(`/en/rankings/${slug}`);
    }

    for (const slug of EXPECTED_ATTACKER_TYPE_SLUGS) {
      expect(hrefs).toContain(`/en/rankings/${slug}`);
    }

    // All 18 type pills should contain an inline SVG TypeIcon (no external img hotlinks)
    const typePills = hub!.querySelectorAll('.rankings-hub-type-pill');
    expect(typePills).toHaveLength(18);
    typePills.forEach((pill) => {
      expect(pill.querySelector('svg.rankings-hub-type-icon')).not.toBeNull();
      expect(pill.querySelector('img')).toBeNull();
    });
  });

  it.each<[Language, string]>([
    ['cs', 'Prozkoumat žebříčky podle kategorií a typů'],
    ['en', 'Explore Rankings by Category & Type'],
    ['ja', 'カテゴリ・タイプ別ランキングを探索'],
    ['ru', 'Рейтинги по категориям и типам'],
  ])('localizes hub headings and hrefs for language "%s"', (lang, expectedHeading) => {
    const { container } = render(<PokemonRankingsView lang={lang} />);

    expect(screen.getByRole('heading', { name: expectedHeading })).toBeInTheDocument();

    const hub = container.querySelector('nav.rankings-seo-hub-card')!;
    expect(hub.querySelector(`a[href="/${lang}/rankings/max-battles"]`)).not.toBeNull();
    expect(hub.querySelector(`a[href="/${lang}/rankings/attackers-fire"]`)).not.toBeNull();
  });

  it('supports collapsing and re-expanding the hub and highlights active category/type', () => {
    const { container } = render(
      <PokemonRankingsView lang="en" initialCategory="best-mega" initialSelectedType="Dragon" />
    );

    const hub = container.querySelector('nav.rankings-seo-hub-card')!;
    expect(hub.querySelector('a[href="/en/rankings/best-mega"]')).toHaveClass('active');
    expect(hub.querySelector('a[href="/en/rankings/attackers-dragon"]')).toHaveClass('active');

    const toggleBtn = hub.querySelector<HTMLButtonElement>('.rankings-hub-collapse-btn')!;
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(hub.querySelector('.rankings-seo-hub-body')).toBeNull();

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(hub.querySelector('.rankings-seo-hub-body')).not.toBeNull();
  });
});
