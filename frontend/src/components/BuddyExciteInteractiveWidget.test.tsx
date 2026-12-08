// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import {
  BuddyExciteInteractiveWidget,
  BUDDY_HEART_THRESHOLDS,
  calculateDaysToThreshold,
  getMoodStage,
} from './BuddyExciteInteractiveWidget';
import type { Language } from '../data/translations';

describe('BuddyExciteInteractiveWidget', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<[Language, string, string]>([
    [
      'en',
      '32-EP Free Excited Buddy Tracker & Best Buddy Calculator',
      'Interact within 25 min to prevent -1 EP decay every 10 min.',
    ],
    [
      'cs',
      '32-EP Tracker pro Excited bez Poffinu & Kalkulačka Best Buddy',
      'Proveďte interakci do 25 min, abyste zabránili poklesu -1 EP každých 10 min.',
    ],
    [
      'ja',
      'ポフィン不要32EP大喜びトラッカー＆最高の相棒日数計算機',
      '25分以内にアクションしないと10分ごとに-1 EP減少します。',
    ],
    [
      'ru',
      'Трекер 32 EP для Excited без Poffin и калькулятор Best Buddy',
      'Взаимодействуйте в течение 25 мин, чтобы избежать спада -1 EP каждые 10 мин.',
    ],
  ])('renders fully localized UI for language "%s"', (lang, expectedHeading, expectedDecay) => {
    render(<BuddyExciteInteractiveWidget lang={lang} />);

    expect(screen.getByRole('heading', { name: expectedHeading })).toBeInTheDocument();
    expect(screen.getByText(expectedDecay)).toBeInTheDocument();
    expect(screen.getByText('buddy1-4')).toBeInTheDocument();
    expect(screen.getByText('buddy5')).toBeInTheDocument();
  });

  it('adds EP from individual actions and transitions through Normal -> Good -> Great -> EXCITED at 32 EP', () => {
    render(<BuddyExciteInteractiveWidget lang="en" />);

    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('0 / 32 EP');
    expect(screen.getByTestId('buddy-mood-stage')).toHaveTextContent('Normal (0–7 EP)');
    expect(screen.queryByTestId('buddy-excited-banner')).not.toBeInTheDocument();

    // +2 EP (Feed) + +2 EP (Walk 2 km) + +4 EP (Route) = 8 EP -> Good
    fireEvent.click(screen.getByTestId('ep-action-feed'));
    fireEvent.click(screen.getByTestId('ep-action-walk-2km'));
    fireEvent.click(screen.getByTestId('ep-action-route'));

    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('8 / 32 EP');
    expect(screen.getByTestId('buddy-mood-stage')).toHaveTextContent('Good (8–15 EP)');

    // +4 EP (Gift) x 2 = 16 EP -> Great
    fireEvent.click(screen.getByTestId('ep-action-gift-souvenir'));
    fireEvent.click(screen.getByTestId('ep-action-gift-souvenir'));

    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('16 / 32 EP');
    expect(screen.getByTestId('buddy-mood-stage')).toHaveTextContent('Great (16–31 EP)');

    // +4 EP (Route) x 4 = 32 EP -> EXCITED!
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByTestId('ep-action-route'));
    }

    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('32 / 32 EP');
    expect(screen.getByTestId('buddy-mood-stage')).toHaveTextContent('EXCITED! 2× Hearts & ½ Walk Distance');
    expect(screen.getByTestId('buddy-excited-banner')).toBeInTheDocument();

    // Reset returns to 0 EP Normal
    fireEvent.click(screen.getByTestId('ep-reset-btn'));
    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('0 / 32 EP');
    expect(screen.getByTestId('buddy-mood-stage')).toHaveTextContent('Normal (0–7 EP)');
  });

  it('logs 30-Min F2P Cycle (+8 EP) and reaches 32 EP Excited after 4 cycles', () => {
    render(<BuddyExciteInteractiveWidget lang="en" />);

    const cycleBtn = screen.getByTestId('log-f2p-cycle-btn');
    fireEvent.click(cycleBtn);

    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('8 / 32 EP');
    expect(screen.getByTestId('ep-action-feed')).toHaveTextContent('×1');
    expect(screen.getByTestId('ep-action-play')).toHaveTextContent('×1');
    expect(screen.getByTestId('ep-action-snapshot')).toHaveTextContent('×1');
    expect(screen.getByTestId('ep-action-battle-leader')).toHaveTextContent('×1');

    fireEvent.click(cycleBtn);
    fireEvent.click(cycleBtn);
    fireEvent.click(cycleBtn);

    expect(screen.getByTestId('buddy-ep-value')).toHaveTextContent('32 / 32 EP');
    expect(screen.getByTestId('buddy-excited-banner')).toBeInTheDocument();
  });

  it('operates the 30:00 Cooldown Countdown Timer (Start, Pause, Reset)', () => {
    vi.useFakeTimers();
    render(<BuddyExciteInteractiveWidget lang="en" />);

    expect(screen.getByTestId('buddy-timer-clock')).toHaveTextContent('30:00');

    // Start timer
    fireEvent.click(screen.getByTestId('timer-toggle-btn'));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('buddy-timer-clock')).toHaveTextContent('29:55');

    // Pause timer
    fireEvent.click(screen.getByTestId('timer-toggle-btn'));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('buddy-timer-clock')).toHaveTextContent('29:55');

    // Reset timer back to 30:00
    fireEvent.click(screen.getByTestId('timer-reset-btn'));
    expect(screen.getByTestId('buddy-timer-clock')).toHaveTextContent('30:00');
  });

  it('calculates exact Best Buddy timeline days across official thresholds (1 / 70 / 150 / 300) and pace modes', () => {
    expect(BUDDY_HEART_THRESHOLDS).toEqual({ good: 1, great: 70, ultra: 150, best: 300 });
    expect(getMoodStage(7)).toBe('normal');
    expect(getMoodStage(8)).toBe('good');
    expect(getMoodStage(31)).toBe('great');
    expect(getMoodStage(32)).toBe('excited');
    expect(calculateDaysToThreshold(0, 300, 12)).toBe(25);

    render(<BuddyExciteInteractiveWidget lang="en" />);

    // Default pace: F2P Excited (24 hearts/day) at 0 hearts
    expect(screen.getByTestId('days-great')).toHaveTextContent('3days');
    expect(screen.getByTestId('days-ultra')).toHaveTextContent('7days');
    expect(screen.getByTestId('days-best')).toHaveTextContent('13days');

    // Switch to Normal Play (12 hearts/day)
    fireEvent.click(screen.getByTestId('pace-btn-normal'));
    expect(screen.getByTestId('days-great')).toHaveTextContent('6days');
    expect(screen.getByTestId('days-ultra')).toHaveTextContent('13days');
    expect(screen.getByTestId('days-best')).toHaveTextContent('25days');

    // Switch to Poffin Max (27 hearts/day)
    fireEvent.click(screen.getByTestId('pace-btn-poffinMax'));
    expect(screen.getByTestId('days-great')).toHaveTextContent('3days');
    expect(screen.getByTestId('days-ultra')).toHaveTextContent('6days');
    expect(screen.getByTestId('days-best')).toHaveTextContent('12days');

    // Update current hearts to 150 (Ultra Buddy reached)
    const input = screen.getByTestId('buddy-hearts-input');
    fireEvent.change(input, { target: { value: '150' } });

    expect(screen.getByTestId('days-great')).toHaveTextContent('Unlocked!');
    expect(screen.getByTestId('days-ultra')).toHaveTextContent('Unlocked!');
    expect(screen.getByTestId('days-best')).toHaveTextContent('6days'); // ceil(150 / 27) = 6

    // Switch to F2P Excited at 150 hearts -> ceil(150 / 24) = 7 days
    fireEvent.click(screen.getByTestId('pace-btn-f2pExcited'));
    expect(screen.getByTestId('days-best')).toHaveTextContent('7days');

    // Values over 300 clamp to 300 and mark Best Buddy unlocked
    fireEvent.change(input, { target: { value: '350' } });
    expect((input as HTMLInputElement).value).toBe('300');
    expect(screen.getByTestId('days-best')).toHaveTextContent('Unlocked!');
  });

  it('copies buddy1-4 and buddy5 search strings with confirmation state', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<BuddyExciteInteractiveWidget lang="en" />);

    const buddy14Btn = screen.getByTestId('copy-btn-buddy1-4');
    await act(async () => {
      fireEvent.click(buddy14Btn);
    });

    expect(writeText).toHaveBeenCalledWith('buddy1-4');
    expect(buddy14Btn).toHaveTextContent('Copied!');

    const buddy5Btn = screen.getByTestId('copy-btn-buddy5');
    await act(async () => {
      fireEvent.click(buddy5Btn);
    });

    expect(writeText).toHaveBeenCalledWith('buddy5');
    expect(buddy5Btn).toHaveTextContent('Copied!');
  });
});
