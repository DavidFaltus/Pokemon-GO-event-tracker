// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  LuckyFriendsInteractiveWidget,
  calculateLuckyOdds,
  calculateTradeStardustCost,
} from './LuckyFriendsInteractiveWidget';
import type { Language } from '../data/translations';

describe('LuckyFriendsInteractiveWidget', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Lucky Trade Odds & Guaranteed Lucky Calculator', () => {
    it('calculates regular age-based odds accurately (5%, 10%, 15%, 20% cap)', () => {
      render(<LuckyFriendsInteractiveWidget lang="en" />);

      // Default: 2026 + 2026 = 0 combined years => 5%
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('5%');

      // 2025 + 2026 = 1 combined full year => 10%
      fireEvent.click(screen.getByTestId('year-a-2025'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('10%');

      // 2025 + 2025 = 2 combined full years => 15%
      fireEvent.click(screen.getByTestId('year-b-2025'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('15%');

      // 2023 + 2025 = 4 combined full years => capped at 20%
      fireEvent.click(screen.getByTestId('year-a-2023'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('20%');

      // 2021 + 2021 = 10 combined full years => still capped at 20%
      fireEvent.click(screen.getByTestId('year-a-2021'));
      fireEvent.click(screen.getByTestId('year-b-2021'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('20%');
    });

    it('shows 100% GUARANTEED for 2016-2020 under 35 cap and drops back to 20% at 35/35', () => {
      render(<LuckyFriendsInteractiveWidget lang="en" />);

      // Select 2016-2020 for Pokémon A with 0/35 guaranteed trades used
      fireEvent.click(screen.getByTestId('year-a-2016-2020'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('100%');
      expect(screen.getByTestId('lucky-odds-badge')).toHaveTextContent('100% GUARANTEED');

      // Move slider to 34/35 -> still 100% guaranteed
      const slider = screen.getByTestId('guaranteed-slider');
      fireEvent.change(slider, { target: { value: '34' } });
      expect(screen.getByTestId('guaranteed-used-value')).toHaveTextContent('34 / 35');
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('100%');

      // Move slider to 35/35 -> cap exhausted, drops back to 20% regular age cap
      fireEvent.change(slider, { target: { value: '35' } });
      expect(screen.getByTestId('guaranteed-used-value')).toHaveTextContent('35 / 35');
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('20%');
      expect(screen.getByTestId('lucky-odds-badge')).toHaveTextContent('35/35 CAP REACHED');
    });

    it('handles Lucky Friend Active (100% even at 35/35) and Lunar New Year Event Boost (+4% / 9% base)', () => {
      render(<LuckyFriendsInteractiveWidget lang="en" />);

      // Toggle Lunar New Year Event Boost on 2026 + 2026 => 9% base
      fireEvent.click(screen.getByTestId('toggle-event-boost'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('9%');

      // With 2021 + 2026 => 24% boosted cap
      fireEvent.click(screen.getByTestId('year-a-2021'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('24%');

      // Set cap to 35/35 and enable Lucky Friend Active => always 100% guaranteed
      fireEvent.change(screen.getByTestId('guaranteed-slider'), { target: { value: '35' } });
      fireEvent.click(screen.getByTestId('toggle-lucky-friend'));
      expect(screen.getByTestId('lucky-odds-value')).toHaveTextContent('100%');
      expect(screen.getByTestId('lucky-odds-badge')).toHaveTextContent('100% GUARANTEED');
    });

    it('displays Lucky IV floor (12/12/12), Hundo probability (1 in 64 / 1.56%), and Stardust savings (-50%)', () => {
      render(<LuckyFriendsInteractiveWidget lang="en" />);

      expect(screen.getByText('12/12/12')).toBeInTheDocument();
      expect(screen.getByText('1 in 64')).toBeInTheDocument();
      expect(screen.getByText('1.56%')).toBeInTheDocument();
      expect(screen.getByText('-50%')).toBeInTheDocument();
    });
  });

  describe('Interactive Stardust Trade Cost Matrix', () => {
    it('computes exact official Stardust costs across all categories, tiers, and -50% discount', () => {
      render(<LuckyFriendsInteractiveWidget lang="en" />);

      // Default: Unregistered Shiny / Legendary + Best Friend => 40,000
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('40,000');
      expect(screen.getByTestId('stardust-savings-pill')).toHaveTextContent('960,000');

      // Toggle Event Half-Stardust Discount (-50%) => 20,000
      fireEvent.click(screen.getByTestId('toggle-half-stardust'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('20,000');

      // Turn off discount and verify Good / Great / Ultra for Unregistered
      fireEvent.click(screen.getByTestId('toggle-half-stardust'));
      fireEvent.click(screen.getByTestId('tier-good'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('1,000,000');

      fireEvent.click(screen.getByTestId('tier-great'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('800,000');

      fireEvent.click(screen.getByTestId('tier-ultra'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('80,000');

      // Registered Shiny / Legendary across tiers
      fireEvent.click(screen.getByTestId('category-registered_special'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('1,600');

      fireEvent.click(screen.getByTestId('tier-best'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('800');

      fireEvent.click(screen.getByTestId('tier-good'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('20,000');

      fireEvent.click(screen.getByTestId('tier-great'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('16,000');

      // Standard Pokémon => 100 across tiers, 50 with discount
      fireEvent.click(screen.getByTestId('category-standard'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('100');

      fireEvent.click(screen.getByTestId('toggle-half-stardust'));
      expect(screen.getByTestId('stardust-cost-value')).toHaveTextContent('50');
    });

    it('pure helper matches exact Stardust table values', () => {
      expect(calculateTradeStardustCost('standard', 'good', false)).toBe(100);
      expect(calculateTradeStardustCost('standard', 'best', true)).toBe(50);
      expect(calculateTradeStardustCost('registered_special', 'good', false)).toBe(20000);
      expect(calculateTradeStardustCost('registered_special', 'great', false)).toBe(16000);
      expect(calculateTradeStardustCost('registered_special', 'ultra', false)).toBe(1600);
      expect(calculateTradeStardustCost('registered_special', 'best', false)).toBe(800);
      expect(calculateTradeStardustCost('unregistered_special', 'good', false)).toBe(1000000);
      expect(calculateTradeStardustCost('unregistered_special', 'great', false)).toBe(800000);
      expect(calculateTradeStardustCost('unregistered_special', 'ultra', false)).toBe(80000);
      expect(calculateTradeStardustCost('unregistered_special', 'best', false)).toBe(40000);
      expect(calculateTradeStardustCost('unregistered_special', 'best', true)).toBe(20000);
    });
  });

  describe('1-Click Copyable Trade Filter Strings & Local Assets', () => {
    it('copies Guaranteed Lucky and 20% Age trade filter strings to clipboard with instant feedback', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      render(<LuckyFriendsInteractiveWidget lang="en" />);

      const guaranteedBtn = screen.getByTestId('copy-guaranteed-filter');
      fireEvent.click(guaranteedBtn);

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith('year2016-2020&!favorite&!mythical&!shadow');
        expect(guaranteedBtn).toHaveTextContent('Copied!');
      });

      const ageBtn = screen.getByTestId('copy-age-filter');
      fireEvent.click(ageBtn);

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith('age365-&!favorite&!4*&!mythical');
        expect(ageBtn).toHaveTextContent('Copied!');
      });
    });

    it('uses only local SVG icons for Stardust and Poké Ball', () => {
      const { container } = render(<LuckyFriendsInteractiveWidget lang="en" />);
      const imgs = Array.from(container.querySelectorAll('img'));
      const srcs = imgs.map((img) => img.getAttribute('src'));

      expect(srcs).toContain('/images/items/stardust.svg');
      expect(srcs).toContain('/images/items/poke-ball.svg');
      expect(srcs.every((s) => s?.startsWith('/images/'))).toBe(true);
    });
  });

  describe('Multi-language localization (en, cs, ja, ru)', () => {
    it.each<[Language, string, string]>([
      [
        'en',
        'Lucky Trade Odds, Guaranteed Lucky (2016–2020) & Stardust Cost Calculator',
        'SPEEDRUN STRATEGY',
      ],
      [
        'cs',
        'Kalkulačka Lucky šancí, garantovaných výměn (2016–2020) a cen Stardustu',
        'SPEEDRUN STRATEGIE',
      ],
      [
        'ja',
        'キラ交換確率・確定キラ枠（2016〜2020年産）＆ほしのすなコスト計算機',
        '最速攻略プロ戦略',
      ],
      [
        'ru',
        'Калькулятор шанса Lucky-обмена, гаранта (2016–2020) и стоимости пыли',
        'СПИДРАН-СТРАТЕГИЯ',
      ],
    ])('renders localized headings and speedrun strategy strip for "%s"', (lang, expectedHeading, expectedStripLabel) => {
      render(<LuckyFriendsInteractiveWidget lang={lang} />);

      expect(screen.getByRole('heading', { name: expectedHeading })).toBeInTheDocument();
      expect(screen.getByText(new RegExp(expectedStripLabel))).toBeInTheDocument();
    });
  });

  describe('calculateLuckyOdds pure edge cases', () => {
    it('clamps guaranteedUsed and verifies vintage Pokémon on slot B as well', () => {
      const resB = calculateLuckyOdds({
        yearA: '2026',
        yearB: '2016-2020',
        guaranteedUsed: 12,
        luckyFriendActive: false,
        eventBoostActive: false,
      });
      expect(resB.isGuaranteed).toBe(true);
      expect(resB.oddsPercent).toBe(100);
      expect(resB.guaranteedRemaining).toBe(23);

      const resCapped = calculateLuckyOdds({
        yearA: '2026',
        yearB: '2016-2020',
        guaranteedUsed: 35,
        luckyFriendActive: false,
        eventBoostActive: false,
      });
      expect(resCapped.isGuaranteed).toBe(false);
      expect(resCapped.oddsPercent).toBe(20);
      expect(resCapped.reason).toBe('cap_exhausted');
    });
  });
});
