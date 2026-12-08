// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  ShowcaseXxlInteractiveWidget,
  calculateShowcaseScore,
  inferShowcaseSizeTag,
  SHOWCASE_ALL_POKEMON,
  SHOWCASE_WINS_STORAGE_KEY,
  SHOWCASE_XXL_FLAT_BONUS,
} from './ShowcaseXxlInteractiveWidget';
import type { Language } from '../data/translations';

describe('ShowcaseXxlInteractiveWidget', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('computes exact deterministic Showcase scores across height, weight, IV, XXL bonus, and tiers', () => {
    // Height checkpoints: 1.00x = 500, 1.50x = 750, 1.75x = 800, 2.00x = 850
    const avgNormal = calculateShowcaseScore({
      heightRatio: 1.0,
      weightRatio: 1.0,
      atk: 0,
      def: 0,
      hp: 0,
      sizeTag: 'Normal',
    });
    expect(avgNormal).toEqual({
      heightPoints: 500,
      weightPoints: 75,
      ivPoints: 0,
      xxlBonus: 0,
      totalPoints: 575,
      tier: 'casual',
    });

    const contenderXl = calculateShowcaseScore({
      heightRatio: 1.5,
      weightRatio: 1.5,
      atk: 10,
      def: 10,
      hp: 10,
      sizeTag: 'XL',
    });
    expect(contenderXl.heightPoints).toBe(750);
    expect(contenderXl.weightPoints).toBe(113);
    expect(contenderXl.ivPoints).toBe(33);
    expect(contenderXl.xxlBonus).toBe(0);
    expect(contenderXl.totalPoints).toBe(896);
    expect(contenderXl.tier).toBe('contender');

    const strongFavoriteXxl = calculateShowcaseScore({
      heightRatio: 1.4,
      weightRatio: 1.2,
      atk: 9,
      def: 9,
      hp: 9,
      sizeTag: 'XXL',
    });
    expect(strongFavoriteXxl.xxlBonus).toBe(SHOWCASE_XXL_FLAT_BONUS);
    expect(strongFavoriteXxl.totalPoints).toBe(700 + 90 + 30 + 178);
    expect(strongFavoriteXxl.tier).toBe('favorite');

    const dominantXxl = calculateShowcaseScore({
      heightRatio: 2.0,
      weightRatio: 2.0,
      atk: 15,
      def: 15,
      hp: 15,
      sizeTag: 'XXL',
    });
    expect(dominantXxl.heightPoints).toBe(850);
    expect(dominantXxl.weightPoints).toBe(150);
    expect(dominantXxl.ivPoints).toBe(50);
    expect(dominantXxl.xxlBonus).toBe(178);
    expect(dominantXxl.totalPoints).toBe(1228);
    expect(dominantXxl.tier).toBe('dominant');

    const height175 = calculateShowcaseScore({
      heightRatio: 1.75,
      weightRatio: 1.0,
      atk: 0,
      def: 0,
      hp: 0,
      sizeTag: 'Normal',
    });
    expect(height175.heightPoints).toBe(800);
  });

  it('toggles the flat +178 XXL bonus in the live calculator UI', () => {
    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    // Default state: height 1.60x (770) + weight 1.70x (128) + IV 12/12/12 (40) + XXL (178) = 1,116
    expect(screen.getByTestId('total-score')).toHaveTextContent('1,116');
    expect(screen.getByTestId('xxl-bonus-points')).toHaveTextContent('+178');
    expect(screen.getByTestId('tier-badge')).toHaveTextContent('Dominant Winner (1,050+)');

    // Switch to XL -> loses exactly 178 pts (1,116 - 178 = 938, Contender)
    fireEvent.click(screen.getByRole('button', { name: 'XL' }));
    expect(screen.getByTestId('total-score')).toHaveTextContent('938');
    expect(screen.getByTestId('xxl-bonus-points')).toHaveTextContent('0');
    expect(screen.getByTestId('tier-badge')).toHaveTextContent('Contender (800–949)');

    // Switch to Normal -> stays 938 without XXL bonus
    fireEvent.click(screen.getByRole('button', { name: 'Normal' }));
    expect(screen.getByTestId('total-score')).toHaveTextContent('938');
    expect(screen.getByTestId('xxl-bonus-points')).toHaveTextContent('0');

    // Switch back to XXL -> regains +178 pts
    fireEvent.click(screen.getByRole('button', { name: 'XXL (+178)' }));
    expect(screen.getByTestId('total-score')).toHaveTextContent('1,116');
    expect(screen.getByTestId('xxl-bonus-points')).toHaveTextContent('+178');
  });

  it('computes exact IV contribution: 0/0/0 = 0 pts vs 15/15/15 = 50 pts', () => {
    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    fireEvent.click(screen.getByRole('button', { name: '0/0/0 (0 pts)' }));
    expect(screen.getByTestId('iv-points')).toHaveTextContent('0 pts');
    // 770 + 128 + 0 + 178 = 1,076
    expect(screen.getByTestId('total-score')).toHaveTextContent('1,076');

    fireEvent.click(screen.getByRole('button', { name: '15/15/15 (50 pts)' }));
    expect(screen.getByTestId('iv-points')).toHaveTextContent('50 pts');
    // 770 + 128 + 50 + 178 = 1,126 (+50 pts over 0/0/0)
    expect(screen.getByTestId('total-score')).toHaveTextContent('1,126');

    // Fine-tuning via individual ATK slider (15 -> 0 lowers IV to 30/45 = 33 pts)
    const atkSlider = screen.getByLabelText('Attack (ATK)');
    fireEvent.change(atkSlider, { target: { value: '0' } });
    expect(screen.getByTestId('iv-points')).toHaveTextContent('33 pts');
  });

  it('switches species presets and syncs baseline height/weight and real meter inputs', () => {
    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    const wailordBtn = screen.getByRole('button', { name: /Wailord/i });
    fireEvent.click(wailordBtn);
    expect(wailordBtn).toHaveAttribute('aria-pressed', 'true');
    // Wailord avg height = 14.5m; at default 1.60x ratio -> 23.2m
    const metersInput = screen.getByLabelText('Meters (m)') as HTMLInputElement;
    expect(Number(metersInput.value)).toBeCloseTo(23.2, 1);

    // Entering Wailord's exact average height (14.5m) resets height ratio to 1.00x (500 pts)
    fireEvent.change(metersInput, { target: { value: '14.5' } });
    expect(screen.getByTestId('height-points')).toHaveTextContent('500 pts');

    // Select Alolan Exeggutor preset (avg 10.9m)
    const exeggutorBtn = screen.getByRole('button', { name: /Alolan Exeggutor/i });
    fireEvent.click(exeggutorBtn);
    expect(exeggutorBtn).toHaveAttribute('aria-pressed', 'true');
    expect(Number((screen.getByLabelText('Meters (m)') as HTMLInputElement).value)).toBeCloseTo(
      10.9,
      1
    );
  });

  it('tracks Pikachu Ph.D. medal progress in localStorage and unlocks Platinum at 100 wins', async () => {
    window.localStorage.setItem(SHOWCASE_WINS_STORAGE_KEY, '97');

    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    await waitFor(() => {
      expect(screen.getByTestId('showcase-wins-count')).toHaveTextContent('97');
    });
    expect(screen.queryByTestId('pikachu-phd-unlocked')).not.toBeInTheDocument();
    expect(screen.getByText(/3 wins remaining to Platinum & Pikachu Ph\.D\./i)).toBeInTheDocument();

    // Decrement by 1 -> 96
    fireEvent.click(screen.getByRole('button', { name: '-1' }));
    expect(screen.getByTestId('showcase-wins-count')).toHaveTextContent('96');
    expect(window.localStorage.getItem(SHOWCASE_WINS_STORAGE_KEY)).toBe('96');

    // Increment by 1 -> 97
    fireEvent.click(screen.getByRole('button', { name: '+1' }));
    expect(screen.getByTestId('showcase-wins-count')).toHaveTextContent('97');

    // +3 Weekend Sweep -> 100 wins unlocks Platinum & Pikachu Ph.D.!
    fireEvent.click(screen.getByRole('button', { name: /\+3 Weekend Sweep/i }));
    expect(screen.getByTestId('showcase-wins-count')).toHaveTextContent('100');
    expect(window.localStorage.getItem(SHOWCASE_WINS_STORAGE_KEY)).toBe('100');
    expect(screen.getByTestId('pikachu-phd-unlocked')).toBeInTheDocument();
    expect(screen.getByText(/Platinum Unlocked — Pikachu Ph\.D\. Ready!/i)).toBeInTheDocument();
  });

  it.each<[Language, string, string]>([
    [
      'en',
      'PokéStop Showcase Point Calculator & Pikachu Ph.D. Tracker',
      '1-Click XXL/XL Storage Search Strings',
    ],
    [
      'cs',
      'Kalkulačka bodů PokéStop Showcases & Pikachu Ph.D. Tracker',
      '1-Click vyhledávací řetězce pro úložiště XXL/XL',
    ],
    [
      'ja',
      'おひろめ点数シミュレーター＆博士ピカチュウ進捗トラッカー',
      'ワンタップコピー：XXL/XLボックス検索文字列',
    ],
    [
      'ru',
      'Калькулятор очков Showcases и трекер Pikachu Ph.D.',
      'Поисковые строки XXL/XL в 1 клик',
    ],
  ])('renders full localized UI for language "%s"', (lang, expectedHeroTitle, expectedSearchHeading) => {
    render(<ShowcaseXxlInteractiveWidget lang={lang} />);

    expect(screen.getByRole('heading', { name: expectedHeroTitle })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: expectedSearchHeading })).toBeInTheDocument();
    expect(screen.getByText('xxl')).toBeInTheDocument();
    expect(screen.getByText('xxl,xl&!favorite')).toBeInTheDocument();
  });

  it('copies XXL/XL search strings to clipboard and displays instant confirmation', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    const xxlCopyBtn = screen.getByTestId('copy-btn-xxl');
    fireEvent.click(xxlCopyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('xxl');
      expect(xxlCopyBtn).toHaveTextContent('Copied!');
    });

    const cleanupCopyBtn = screen.getByTestId('copy-btn-xxl-xl-cleanup');
    fireEvent.click(cleanupCopyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('xxl,xl&!favorite');
      expect(cleanupCopyBtn).toHaveTextContent('Copied!');
    });
  });

  it('searches and selects any of the 1,078+ Pokémon by name, Japanese name, or #dexId', () => {
    expect(SHOWCASE_ALL_POKEMON.length).toBeGreaterThanOrEqual(1025);

    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    const searchInput = screen.getByTestId('showcase-species-search');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Rayquaza' } });

    const dropdown = screen.getByTestId('showcase-species-dropdown');
    expect(dropdown).toHaveTextContent('Rayquaza');

    fireEvent.click(screen.getByRole('option', { name: /Rayquaza/i }));
    expect(screen.getByTestId('selected-species-card')).toHaveTextContent('#384 Rayquaza');
    expect(screen.getByTestId('selected-species-card')).toHaveTextContent('7.00m / 206.5kg');

    // Search by dex ID (#133 = Eevee)
    fireEvent.change(searchInput, { target: { value: '#133' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect(screen.getByTestId('selected-species-card')).toHaveTextContent('#133 Eevee');
  });

  it('auto-infers Normal/XL/XXL size tag from height changes while allowing manual override', () => {
    expect(inferShowcaseSizeTag(1.0)).toBe('Normal');
    expect(inferShowcaseSizeTag(1.3)).toBe('XL');
    expect(inferShowcaseSizeTag(1.5)).toBe('XXL');

    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    const metersInput = screen.getByLabelText('Meters (m)') as HTMLInputElement;
    // Pikachu avg = 0.40m -> entering 0.40m (1.00x) auto-switches tag to Normal (loses +178)
    fireEvent.change(metersInput, { target: { value: '0.40' } });
    expect(screen.getByTestId('xxl-bonus-points')).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'true');

    // Entering 0.54m (1.35x) auto-switches tag to XL
    fireEvent.change(metersInput, { target: { value: '0.54' } });
    expect(screen.getByRole('button', { name: 'XL' })).toHaveAttribute('aria-pressed', 'true');

    // Manual override to XXL restores +178 bonus immediately
    fireEvent.click(screen.getByRole('button', { name: 'XXL (+178)' }));
    expect(screen.getByTestId('xxl-bonus-points')).toHaveTextContent('+178');
  });

  it('adds up to 5 candidates to Compare list, ranks them descending, and supports removal', () => {
    render(<ShowcaseXxlInteractiveWidget lang="en" />);

    // Candidate 1: default Pikachu XXL (1,116 pts)
    fireEvent.click(screen.getByTestId('add-compare-btn'));
    expect(screen.getByTestId('showcase-compare-panel')).toBeInTheDocument();
    expect(screen.getByTestId('compare-row-0')).toHaveTextContent('Pikachu');
    expect(screen.getByTestId('compare-row-0')).toHaveTextContent('1,116');

    // Candidate 2: Maxed Rayquaza (higher score -> should jump to #1!)
    const searchInput = screen.getByTestId('showcase-species-search');
    fireEvent.change(searchInput, { target: { value: 'Rayquaza' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: '15/15/15 (50 pts)' }));
    const heightSlider = screen.getByLabelText('Height');
    fireEvent.change(heightSlider, { target: { value: '1.90' } });
    fireEvent.click(screen.getByTestId('add-compare-btn'));

    // Rayquaza should now be #1, Pikachu #2
    expect(screen.getByTestId('compare-row-0')).toHaveTextContent('Rayquaza');
    expect(screen.getByTestId('compare-row-1')).toHaveTextContent('Pikachu');

    // Remove Rayquaza -> Pikachu returns to #1
    fireEvent.click(screen.getByRole('button', { name: /Remove candidate Rayquaza/i }));
    expect(screen.getByTestId('compare-row-0')).toHaveTextContent('Pikachu');
    expect(screen.queryByTestId('compare-row-1')).not.toBeInTheDocument();
  });
});
