// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  CandyXlInteractiveWidget,
  DISTANCE_TRADE_SEARCH_STRING,
  calculatePowerUpCost,
  calculateFarmingEstimate,
} from './CandyXlInteractiveWidget';
import type { Language } from '../data/translations';

describe('CandyXlInteractiveWidget', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Official Level 40 -> 50 cost tables', () => {
    it('computes exact Lv 40 -> 50 totals for Normal, Lucky, Purified, and Shadow variants', () => {
      const normal = calculatePowerUpCost(40, 50, 'normal', 0);
      expect(normal.totalXl).toBe(296);
      expect(normal.remainingXl).toBe(296);
      expect(normal.totalStardust).toBe(250000);
      expect(normal.regularCandyEquivalent).toBe(29600);
      expect(normal.powerUpSteps).toBe(20);

      const lucky = calculatePowerUpCost(40, 50, 'lucky', 0);
      expect(lucky.totalXl).toBe(296);
      expect(lucky.totalStardust).toBe(125000);

      const purified = calculatePowerUpCost(40, 50, 'purified', 0);
      expect(purified.totalXl).toBe(272);
      expect(purified.totalStardust).toBe(225000);

      const shadow = calculatePowerUpCost(40, 50, 'shadow', 0);
      expect(shadow.totalXl).toBe(360);
      expect(shadow.totalStardust).toBe(300000);
    });

    it('renders and switches between Normal, Lucky, Purified, and Shadow totals in UI', () => {
      render(<CandyXlInteractiveWidget lang="en" />);

      // Default: Normal Lv 40 -> 50
      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('296 XL');
      expect(screen.getByTestId('stardust-value')).toHaveTextContent('250,000');
      expect(screen.getByTestId('candy-conversion-value')).toHaveTextContent('29,600');

      // Lucky
      fireEvent.click(screen.getByTestId('variant-btn-lucky'));
      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('296 XL');
      expect(screen.getByTestId('stardust-value')).toHaveTextContent('125,000');

      // Purified
      fireEvent.click(screen.getByTestId('variant-btn-purified'));
      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('272 XL');
      expect(screen.getByTestId('stardust-value')).toHaveTextContent('225,000');
      expect(screen.getByTestId('candy-conversion-value')).toHaveTextContent('27,200');

      // Shadow
      fireEvent.click(screen.getByTestId('variant-btn-shadow'));
      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('360 XL');
      expect(screen.getByTestId('stardust-value')).toHaveTextContent('300,000');
      expect(screen.getByTestId('candy-conversion-value')).toHaveTextContent('36,000');
    });
  });

  describe('Owned XL subtraction and level sliders', () => {
    it('subtracts owned Candy XL and updates regular candy conversion equivalent', () => {
      render(<CandyXlInteractiveWidget lang="en" />);

      const ownedInput = screen.getByTestId('owned-xl-input');
      fireEvent.change(ownedInput, { target: { value: '96' } });

      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('200 XL');
      expect(screen.getByTestId('candy-conversion-value')).toHaveTextContent('20,000');

      // Reaching or exceeding total XL shows 0 XL and ready banner
      fireEvent.change(ownedInput, { target: { value: '300' } });
      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('0 XL');
      expect(screen.getByTestId('farming-ready-banner')).toBeInTheDocument();
    });

    it('updates costs when Start/Target sliders change and keeps target > start', () => {
      render(<CandyXlInteractiveWidget lang="en" />);

      // Lv 48 -> 50 = 4 half-levels * 20 XL = 80 XL; Stardust = 2*14k + 2*15k = 58,000
      fireEvent.change(screen.getByTestId('start-level-slider'), { target: { value: '48' } });
      expect(screen.getByTestId('start-level-value')).toHaveTextContent('Lv 48');
      expect(screen.getByTestId('remaining-xl-value')).toHaveTextContent('80 XL');
      expect(screen.getByTestId('stardust-value')).toHaveTextContent('58,000');

      // Moving target slider down to 48 should push start level down to 47
      fireEvent.change(screen.getByTestId('target-level-slider'), { target: { value: '48' } });
      expect(screen.getByTestId('target-level-value')).toHaveTextContent('Lv 48');
      expect(screen.getByTestId('start-level-value')).toHaveTextContent('Lv 47');
    });
  });

  describe('Mega Level & Farming Effort Simulator', () => {
    it('updates Wild Catch simulation sharply between None (0.45) and Max Mega Lv3 (1.15)', () => {
      render(<CandyXlInteractiveWidget lang="en" />);

      fireEvent.click(screen.getByTestId('source-btn-wild_catch'));

      // Default Mega is Max (Lv3): ceil(296 / 1.15) = 258
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('258');

      // Switch Mega to None: ceil(296 / 0.45) = 658
      fireEvent.click(screen.getByTestId('mega-btn-none'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('658');

      // Switch Mega to High (Lv2): ceil(296 / 0.75) = 395
      fireEvent.click(screen.getByTestId('mega-btn-high'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('395');

      // Switch back to Max (Lv3)
      fireEvent.click(screen.getByTestId('mega-btn-max'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('258');
    });

    it('calculates In-Person Raids, Remote Raids, 100+ km Trades, and Buddy Walking accurately', () => {
      render(<CandyXlInteractiveWidget lang="en" />);

      // Default: In-Person 5★ Raids at Mega Lv3 (6.0 XL/raid) -> ceil(296 / 6.0) = 50
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('50');

      // Remote 5★ Raids at High Mega (3.8 XL/raid) -> ceil(296 / 3.8) = 78
      fireEvent.click(screen.getByTestId('source-btn-remote_raid'));
      fireEvent.click(screen.getByTestId('mega-btn-high'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('78');

      // 100+ km Distance Trades -> 1.0 XL/trade = 296 trades
      fireEvent.click(screen.getByTestId('source-btn-distance_trade'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('296');

      // Buddy Walking (Lv 31+, 75% drop rate)
      fireEvent.click(screen.getByTestId('source-btn-buddy_walk'));
      // Default 5 km: ceil(296 / 0.75) = 395 drops * 5 km = 1,975 km
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('1,975');

      // Switch to 20 km Legendary buddy: 395 * 20 = 7,900 km
      fireEvent.click(screen.getByTestId('buddy-km-20'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('7,900');

      // Toggle Excited / Poffin (half distance): 395 * 10 = 3,950 km
      fireEvent.click(screen.getByTestId('buddy-excited-toggle'));
      expect(screen.getByTestId('farming-estimate-value')).toHaveTextContent('3,950');

      // Pure helper sanity check for 1 km buddy
      const est1km = calculateFarmingEstimate(75, 'buddy_walk', 'none', 1, false);
      expect(est1km.unitsNeeded).toBe(100);
    });
  });

  describe('Multi-language rendering & 1-click search string copy', () => {
    it.each<[Language, string, string]>([
      ['en', 'Candy XL & Stardust Calculator + Farming Simulator', 'Copy String'],
      ['cs', 'Kalkulačka Candy XL & Stardustu + Simulátor Farmy', 'Kopírovat'],
      ['ja', 'アメXL・ほしのすな計算機＆ファーム効率シミュレーター', 'コピー'],
      ['ru', 'Калькулятор Candy XL и Пыли + Симулятор Фарма', 'Копировать'],
    ])('renders localized heading and copy button for language "%s"', (lang, heading, copyLabel) => {
      render(<CandyXlInteractiveWidget lang={lang} />);

      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
      expect(screen.getByTestId('copy-search-btn')).toHaveTextContent(copyLabel);
    });

    it('copies the distance100-&!favorite&!4* trade search string on click and shows feedback', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      render(<CandyXlInteractiveWidget lang="en" />);

      expect(screen.getByTestId('distance-search-string')).toHaveTextContent(
        DISTANCE_TRADE_SEARCH_STRING
      );

      fireEvent.click(screen.getByTestId('copy-search-btn'));

      expect(writeTextMock).toHaveBeenCalledWith('distance100-&!favorite&!4*');
      await waitFor(() => {
        expect(screen.getByTestId('copy-search-btn')).toHaveTextContent('Copied!');
      });
    });

    it('uses only local SVG icons and zero unauthorized third-party image URLs', () => {
      const { container } = render(<CandyXlInteractiveWidget lang="en" />);
      const imgs = Array.from(container.querySelectorAll('img'));
      expect(imgs.length).toBeGreaterThanOrEqual(3);
      for (const img of imgs) {
        const src = img.getAttribute('src') || '';
        expect(src.startsWith('/images/items/')).toBe(true);
      }
    });
  });
});
