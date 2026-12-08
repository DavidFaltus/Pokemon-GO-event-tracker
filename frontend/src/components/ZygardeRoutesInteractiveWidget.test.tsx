// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  ZygardeRoutesInteractiveWidget,
  ZYGARDE_STORAGE_KEY,
  clampZygardeCells,
  estimateExpectedDailyCells,
  calculateZygardeEta,
} from './ZygardeRoutesInteractiveWidget';
import type { Language } from '../data/translations';

describe('ZygardeRoutesInteractiveWidget', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('increments, decrements, resets, and clamps Zygarde cells within 0–250 with localStorage persistence', () => {
    render(<ZygardeRoutesInteractiveWidget lang="en" />);

    const totalEl = screen.getByTestId('zygarde-cells-total');
    const minusBtn = screen.getByRole('button', { name: '-1' });
    const plus1Btn = screen.getByRole('button', { name: '+1' });
    const plus2Btn = screen.getByRole('button', { name: '+2' });
    const plus3Btn = screen.getByRole('button', { name: /\+3/ });
    const resetBtn = screen.getByRole('button', { name: 'Reset' });
    const numberInput = screen.getByLabelText('Exact cell count') as HTMLInputElement;

    expect(totalEl).toHaveTextContent('0 / 250');
    expect(minusBtn).toBeDisabled();
    expect(resetBtn).toBeDisabled();

    // +1, +2, +3 (daily cap) => 6 cells
    fireEvent.click(plus1Btn);
    expect(totalEl).toHaveTextContent('1 / 250');
    fireEvent.click(plus2Btn);
    expect(totalEl).toHaveTextContent('3 / 250');
    fireEvent.click(plus3Btn);
    expect(totalEl).toHaveTextContent('6 / 250');

    // -1 => 5 cells
    fireEvent.click(minusBtn);
    expect(totalEl).toHaveTextContent('5 / 250');

    // Persisted in localStorage under pogo_zygarde_cells_v1
    const stored = JSON.parse(window.localStorage.getItem(ZYGARDE_STORAGE_KEY) || '{}');
    expect(stored.cells).toBe(5);

    // Clamping above 250 via direct input and +3 button
    fireEvent.change(numberInput, { target: { value: '999' } });
    expect(totalEl).toHaveTextContent('250 / 250');
    expect(plus1Btn).toBeDisabled();
    expect(plus2Btn).toBeDisabled();
    expect(plus3Btn).toBeDisabled();

    // Clamping below 0 via direct input
    fireEvent.change(numberInput, { target: { value: '-42' } });
    expect(totalEl).toHaveTextContent('0 / 250');

    // Set to 120 and verify Reset brings it back to 0
    fireEvent.change(numberInput, { target: { value: '120' } });
    expect(totalEl).toHaveTextContent('120 / 250');
    fireEvent.click(resetBtn);
    expect(totalEl).toHaveTextContent('0 / 250');

    // Pure clamping helper sanity
    expect(clampZygardeCells(-10)).toBe(0);
    expect(clampZygardeCells(300)).toBe(250);
    expect(clampZygardeCells(Number.NaN)).toBe(0);
  });

  it('hydrates saved progress from localStorage and gracefully recovers from malformed storage', () => {
    window.localStorage.setItem(
      ZYGARDE_STORAGE_KEY,
      JSON.stringify({
        cells: 75,
        routesPerDay: 5,
        checklist: { mateo: true, pause70m: false, streak7d: true, buddyEp: false },
      })
    );

    render(<ZygardeRoutesInteractiveWidget lang="en" />);
    expect(screen.getByTestId('zygarde-cells-total')).toHaveTextContent('75 / 250');
    expect(screen.getByTestId('routes-per-day-value')).toHaveTextContent('5 Routes / day');
    expect(screen.getByTestId('checklist-progress')).toHaveTextContent('2 / 4 done');

    cleanup();
    window.localStorage.setItem(ZYGARDE_STORAGE_KEY, '{corrupt-json');
    render(<ZygardeRoutesInteractiveWidget lang="en" />);
    expect(screen.getByTestId('zygarde-cells-total')).toHaveTextContent('0 / 250');
  });

  it('unlocks 50% Form at 50 cells and Complete Forme at 250 cells', () => {
    render(<ZygardeRoutesInteractiveWidget lang="en" />);

    const slider = screen.getByLabelText('Zygarde cell count slider');
    const currentForm = screen.getByTestId('zygarde-current-form');
    const m10 = screen.getByTestId('milestone-form-10');
    const m50 = screen.getByTestId('milestone-form-50');
    const mComplete = screen.getByTestId('milestone-form-complete');

    // Initial: 0 cells -> 10% Form active, 50% and Complete locked
    expect(currentForm).toHaveTextContent('10% Form');
    expect(m10).toHaveAttribute('data-unlocked', 'true');
    expect(m50).toHaveAttribute('data-unlocked', 'false');
    expect(mComplete).toHaveAttribute('data-unlocked', 'false');

    // 49 cells -> still locked for 50% Form
    fireEvent.change(slider, { target: { value: '49' } });
    expect(m50).toHaveAttribute('data-unlocked', 'false');
    expect(currentForm).toHaveTextContent('10% Form');

    // 50 cells -> 50% Form unlocked & active, Complete still locked
    fireEvent.change(slider, { target: { value: '50' } });
    expect(m50).toHaveAttribute('data-unlocked', 'true');
    expect(mComplete).toHaveAttribute('data-unlocked', 'false');
    expect(currentForm).toHaveTextContent('50% Form');
    expect(screen.getByTestId('eta-days-50')).toHaveTextContent('Unlocked!');

    // 250 cells -> Complete Forme unlocked & active
    fireEvent.change(slider, { target: { value: '250' } });
    expect(mComplete).toHaveAttribute('data-unlocked', 'true');
    expect(currentForm).toHaveTextContent('Complete Forme');
    expect(screen.getByTestId('eta-days-complete')).toHaveTextContent('Complete!');
    expect(screen.getByTestId('eta-date')).toHaveTextContent('Complete!');
  });

  it('recalculates ETA days and daily expected cells when Unique Routes/day changes (1 to 6)', () => {
    render(<ZygardeRoutesInteractiveWidget lang="en" />);

    const routesSlider = screen.getByLabelText('Unique Routes Walked / Day:');
    const avgEl = screen.getByTestId('eta-avg-cells');
    const days50El = screen.getByTestId('eta-days-50');
    const daysCompleteEl = screen.getByTestId('eta-days-complete');

    // 1 unique route/day
    fireEvent.change(routesSlider, { target: { value: '1' } });
    const avg1 = estimateExpectedDailyCells(1);
    const eta1 = calculateZygardeEta(0, 1);
    expect(avg1).toBeGreaterThan(0.6);
    expect(avg1).toBeLessThan(1.0);
    expect(avgEl).toHaveTextContent(`~${avg1.toFixed(2)}`);
    expect(days50El).toHaveTextContent(`${eta1.daysTo50}d`);
    expect(daysCompleteEl).toHaveTextContent(`${eta1.daysToComplete}d`);

    // 3 unique routes/day
    fireEvent.change(routesSlider, { target: { value: '3' } });
    const eta3 = calculateZygardeEta(0, 3);
    expect(eta3.avgCellsPerDay).toBeGreaterThan(eta1.avgCellsPerDay);
    expect(eta3.daysToComplete).toBeLessThan(eta1.daysToComplete);
    expect(days50El).toHaveTextContent(`${eta3.daysTo50}d`);
    expect(daysCompleteEl).toHaveTextContent(`${eta3.daysToComplete}d`);

    // 6 unique routes/day -> approaches 3.0 cap without exceeding it
    fireEvent.change(routesSlider, { target: { value: '6' } });
    const eta6 = calculateZygardeEta(0, 6);
    expect(eta6.avgCellsPerDay).toBeLessThanOrEqual(3);
    expect(eta6.avgCellsPerDay).toBeGreaterThan(eta3.avgCellsPerDay);
    expect(eta6.daysToComplete).toBeLessThan(eta3.daysToComplete);
    expect(avgEl).toHaveTextContent(`~${eta6.avgCellsPerDay.toFixed(2)}`);
    expect(daysCompleteEl).toHaveTextContent(`${eta6.daysToComplete}d`);
  });

  it('toggles daily route checklist items and resets them cleanly', () => {
    render(<ZygardeRoutesInteractiveWidget lang="en" />);

    const progress = screen.getByTestId('checklist-progress');
    const mateoBtn = screen.getByTestId('checklist-item-mateo');
    const pauseBtn = screen.getByTestId('checklist-item-pause70m');
    const streakBtn = screen.getByTestId('checklist-item-streak7d');
    const buddyBtn = screen.getByTestId('checklist-item-buddyEp');
    const resetDailyBtn = screen.getByRole('button', { name: 'Reset Daily' });

    expect(progress).toHaveTextContent('0 / 4 done');
    expect(resetDailyBtn).toBeDisabled();

    fireEvent.click(mateoBtn);
    fireEvent.click(buddyBtn);
    expect(mateoBtn).toHaveAttribute('aria-pressed', 'true');
    expect(buddyBtn).toHaveAttribute('aria-pressed', 'true');
    expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');
    expect(progress).toHaveTextContent('2 / 4 done');
    expect(resetDailyBtn).not.toBeDisabled();

    // Toggle one off
    fireEvent.click(mateoBtn);
    expect(mateoBtn).toHaveAttribute('aria-pressed', 'false');
    expect(progress).toHaveTextContent('1 / 4 done');

    // Check remaining and reset all
    fireEvent.click(pauseBtn);
    fireEvent.click(streakBtn);
    expect(progress).toHaveTextContent('3 / 4 done');

    fireEvent.click(resetDailyBtn);
    expect(progress).toHaveTextContent('0 / 4 done');
    expect(mateoBtn).toHaveAttribute('aria-pressed', 'false');
    expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');
    expect(streakBtn).toHaveAttribute('aria-pressed', 'false');
    expect(buddyBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it.each<[Language, string, string]>([
    ['en', 'Zygarde Cell Tracker (0–250) & Daily Route ETA Planner', 'SPEEDRUN STRATEGY:'],
    ['cs', 'Tracker Zygarde Buněk (0–250) & Plánovač Denních Tras', 'SPEEDRUN STRATEGIE:'],
    ['ja', 'ジガルデ・セル進捗（0〜250）＆ルート完了予測プランナー', '最速周回テクニック:'],
    ['ru', 'Трекер Клеток Зигарда (0–250) и Планировщик Маршрутов', 'СТРАТЕГИЯ СПИДРАНА:'],
  ])('renders fully localized UI copy for language "%s"', (lang, expectedHeading, expectedSpeedrun) => {
    render(<ZygardeRoutesInteractiveWidget lang={lang} />);

    expect(screen.getByRole('heading', { level: 2, name: expectedHeading })).toBeInTheDocument();
    expect(screen.getByText(expectedSpeedrun)).toBeInTheDocument();

    // Verify all 3 Zygarde milestone artworks use PokeAPI official artwork URLs
    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(3);
    imgs.forEach((img) => {
      expect(img.getAttribute('src')).toMatch(/official-artwork\/(718|10118|10120)\.png$/);
    });
  });
});
