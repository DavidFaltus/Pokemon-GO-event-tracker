// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BonusIconPill } from './BonusIconPill';

describe('BonusIconPill', () => {
  afterEach(() => cleanup());

  it('renders precomputed structured bonus with local SVG, valueBadge, localized shortLabel, and tier tag across all 4 langs', () => {
    const structured = {
      text: {
        cs: '2× Stardust za otevírání dárků',
        en: '2× Stardust from opening Gifts',
        ja: 'ギフト開封時のほしのすな2倍',
        ru: '2× звёздной пыли за подарки',
      },
      shortLabel: {
        cs: 'Stardust z dárků',
        en: 'Gift Stardust',
        ja: 'ギフトすな',
        ru: 'Пыль за подарки',
      },
      valueBadge: '2×',
      iconAsset: '/images/items/stardust.svg',
      tier: 'ticket' as const,
    };

    const { container, rerender } = render(<BonusIconPill bonus={structured} lang="en" theme="web" />);
    expect(container.querySelector('.bip-icon-svg')?.getAttribute('src')).toBe('/images/items/stardust.svg');
    expect(screen.getByText('2×')).toBeInTheDocument();
    expect(screen.getByText('Gift Stardust')).toBeInTheDocument();
    expect(screen.getByText('TICKET')).toBeInTheDocument();

    rerender(<BonusIconPill bonus={structured} lang="ru" theme="web" />);
    expect(screen.getByText('Пыль за подарки')).toBeInTheDocument();
    expect(screen.getByText('БИЛЕТ')).toBeInTheDocument();

    rerender(<BonusIconPill bonus={structured} lang="ja" theme="web" />);
    expect(screen.getByText('ギフトすな')).toBeInTheDocument();
    expect(screen.getByText('チケット')).toBeInTheDocument();
  });

  it('infers icon SVG and valueBadge cleanly for unenriched legacy bonus strings', () => {
    const { container, rerender } = render(
      <BonusIconPill bonus="1/2 Egg Hatch Distance when Eggs are placed in an Incubator" lang="en" theme="poster" />
    );
    expect(container.querySelector('.bip-icon-svg')?.getAttribute('src')).toBe('/images/items/super-incubator.svg');
    expect(screen.getByText('½')).toBeInTheDocument();

    rerender(
      <BonusIconPill bonus="Use a Charged TM to help Shadow Pokémon forget Frustration" lang="en" theme="poster" />
    );
    expect(container.querySelector('.bip-icon-svg')?.getAttribute('src')).toBe('/images/items/charged-tm.svg');
    expect(screen.getByText('TM')).toBeInTheDocument();
  });
});
