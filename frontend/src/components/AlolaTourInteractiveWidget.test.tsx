// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  AlolaTourInteractiveWidget,
  ALOLA_TOUR_STORAGE_KEY,
  ALOLA_CHECKLIST_KEYS,
  calculateAlolaWeekendResources,
  clampNumber,
} from './AlolaTourInteractiveWidget';
import type { Language } from '../data/translations';

const BANNED_CDN_PATTERNS = [
  'cdn.leekduck.com',
  'img.pokemondb.net',
  'local.pokemon.jp',
  'static.wikia.nocookie.net',
  'ZeChrales',
  'PokeMiners',
  'pokemon-go-api/assets',
  'duiker101',
  'images.unsplash.com',
];

describe('AlolaTourInteractiveWidget', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('switches between Sun (Solgaleo) and Moon (Lunala) version paths and persists selection', () => {
    render(<AlolaTourInteractiveWidget lang="en" />);

    const sunCard = screen.getByTestId('version-card-sun');
    const moonCard = screen.getByTestId('version-card-moon');
    const kpiPath = screen.getByTestId('alola-kpi-path');

    expect(sunCard).toHaveAttribute('data-selected', 'true');
    expect(moonCard).toHaveAttribute('data-selected', 'false');
    expect(kpiPath).toHaveTextContent('Sun (Solgaleo)');

    fireEvent.click(screen.getByTestId('select-moon-btn'));
    expect(sunCard).toHaveAttribute('data-selected', 'false');
    expect(moonCard).toHaveAttribute('data-selected', 'true');
    expect(kpiPath).toHaveTextContent('Moon (Lunala)');

    const stored = JSON.parse(window.localStorage.getItem(ALOLA_TOUR_STORAGE_KEY) || '{}');
    expect(stored.version).toBe('moon');

    fireEvent.click(screen.getByTestId('select-sun-btn'));
    expect(sunCard).toHaveAttribute('data-selected', 'true');
    expect(kpiPath).toHaveTextContent('Sun (Solgaleo)');
  });

  it('switches across all 4 Alola island habitats, marks priority shiny targets, filters marked targets, and persists to localStorage', () => {
    render(<AlolaTourInteractiveWidget lang="en" />);

    // Default island: Melemele (contains Type: Null and Oricorio Pom-Pom)
    expect(screen.getByTestId('island-panel-melemele')).toBeInTheDocument();
    const typeNullChip = screen.getByTestId('shiny-chip-type-null');
    const pomPomChip = screen.getByTestId('shiny-chip-oricorio-pom-pom');
    expect(typeNullChip).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(typeNullChip);
    fireEvent.click(pomPomChip);
    expect(typeNullChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('alola-kpi-shinies')).toHaveTextContent('2');

    // Switch to Akala -> verify Comfey 10 km Shiny debut chip & mark it
    fireEvent.click(screen.getByTestId('island-tab-akala'));
    expect(screen.getByTestId('island-panel-akala')).toBeInTheDocument();
    const comfeyChip = screen.getByTestId('shiny-chip-comfey');
    fireEvent.click(comfeyChip);
    expect(comfeyChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('alola-kpi-shinies')).toHaveTextContent('3');

    // Switch to Ula'ula -> verify Mimikyu & Oricorio Baile
    fireEvent.click(screen.getByTestId('island-tab-ulaula'));
    expect(screen.getByTestId('island-panel-ulaula')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-mimikyu')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-oricorio-baile')).toBeInTheDocument();

    // Switch to Poni -> verify Poipole Masterwork & Oricorio Sensu
    fireEvent.click(screen.getByTestId('island-tab-poni'));
    expect(screen.getByTestId('island-panel-poni')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-poipole')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-oricorio-sensu')).toBeInTheDocument();

    // Toggle "My Shiny List" filter -> shows all 3 starred targets across islands
    fireEvent.click(screen.getByTestId('toggle-marked-filter'));
    expect(screen.getByTestId('marked-shinies-view')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-type-null')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-oricorio-pom-pom')).toBeInTheDocument();
    expect(screen.getByTestId('shiny-chip-comfey')).toBeInTheDocument();

    // Verify localStorage persistence
    const stored = JSON.parse(window.localStorage.getItem(ALOLA_TOUR_STORAGE_KEY) || '{}');
    expect(stored.markedShinies).toEqual(['type-null', 'oricorio-pom-pom', 'comfey']);

    // Clear all marked shinies
    fireEvent.click(screen.getByTestId('clear-shinies-btn'));
    expect(screen.getByTestId('alola-kpi-shinies')).toHaveTextContent('0');
  });

  it('recalculates weekend resources accurately when toggling Global Ticket mode and adjusting sliders', () => {
    render(<AlolaTourInteractiveWidget lang="en" />);

    const raidsSlider = screen.getByLabelText('Planned Weekend Raids');
    const eggsSlider = screen.getByLabelText('Planned Egg Hatches');
    const hoursSlider = screen.getByLabelText('Active Play Hours (Sat + Sun)');

    // Default: Global Ticket ON, 20 raids (18 free -> 2 premium), 18 eggs (14 paid -> 5 super incubators), 12 hrs (6 incense, 780 balls)
    expect(screen.getByTestId('calc-premium-passes')).toHaveTextContent('2');
    expect(screen.getByTestId('calc-super-incubators')).toHaveTextContent('5');
    expect(screen.getByTestId('calc-incense')).toHaveTextContent('6');
    expect(screen.getByTestId('calc-balls')).toHaveTextContent('780');
    expect(screen.getByTestId('calc-adventure-dust')).toHaveTextContent('9,000');
    expect(screen.getByTestId('calc-fusion-energy')).toHaveTextContent('2,000');

    // Switch to Free Global -> only 2 free passes (20 - 2 = 18 premium), 1h incense (12 needed), 18,000 Dust/hr
    fireEvent.click(screen.getByTestId('ticket-mode-free'));
    expect(screen.getByTestId('calc-premium-passes')).toHaveTextContent('18');
    expect(screen.getByTestId('calc-incense')).toHaveTextContent('12');
    expect(screen.getByTestId('calc-adventure-dust')).toHaveTextContent('18,000');

    // Switch back to Global Ticket & adjust sliders
    fireEvent.click(screen.getByTestId('ticket-mode-paid'));
    fireEvent.change(raidsSlider, { target: { value: '30' } });
    fireEvent.change(eggsSlider, { target: { value: '25' } });
    fireEvent.change(hoursSlider, { target: { value: '16' } });

    expect(screen.getByTestId('calc-premium-passes')).toHaveTextContent('12'); // 30 - 18
    expect(screen.getByTestId('calc-super-incubators')).toHaveTextContent('7'); // ceil((25 - 4) / 3)
    expect(screen.getByTestId('calc-incense')).toHaveTextContent('8'); // ceil(16 / 2)
    expect(screen.getByTestId('calc-balls')).toHaveTextContent('1,040'); // 16 * 65
    expect(screen.getByTestId('calc-fusion-energy')).toHaveTextContent('3,000');

    // Pure calculation & clamping helper checks
    const edgeRes = calculateAlolaWeekendResources({
      plannedRaids: 5,
      plannedEggs: 3,
      playHours: 4,
      hasGlobalTicket: true,
      selectedVersion: 'sun',
    });
    expect(edgeRes.premiumPassesNeeded).toBe(0);
    expect(edgeRes.superIncubatorsNeeded).toBe(0);
    expect(edgeRes.incenseNeeded).toBe(2);
    expect(clampNumber(Number.NaN, 0, 60)).toBe(0);
    expect(clampNumber(999, 0, 60)).toBe(60);
    expect(clampNumber(-5, 0, 60)).toBe(0);
  });

  it('toggles pre-event checklist items, updates live completion %, and resets cleanly', () => {
    render(<AlolaTourInteractiveWidget lang="en" />);

    const progressBadge = screen.getByTestId('alola-checklist-progress');
    const progressBar = screen.getByTestId('alola-checklist-bar');
    const kpiPrep = screen.getByTestId('alola-kpi-prep');
    const resetBtn = screen.getByTestId('reset-checklist-btn');

    expect(progressBadge).toHaveTextContent('0 / 8 (0%)');
    expect(progressBar).toHaveStyle({ width: '0%' });
    expect(kpiPrep).toHaveTextContent('0%');
    expect(resetBtn).toBeDisabled();

    // Check 4 of 8 items -> 50%
    for (const key of ALOLA_CHECKLIST_KEYS.slice(0, 4)) {
      fireEvent.click(screen.getByTestId(`alola-check-${key}`));
    }
    expect(progressBadge).toHaveTextContent('4 / 8 (50%)');
    expect(progressBar).toHaveStyle({ width: '50%' });
    expect(kpiPrep).toHaveTextContent('50%');
    expect(resetBtn).not.toBeDisabled();

    // Check remaining 4 -> 100%
    for (const key of ALOLA_CHECKLIST_KEYS.slice(4)) {
      fireEvent.click(screen.getByTestId(`alola-check-${key}`));
    }
    expect(progressBadge).toHaveTextContent('8 / 8 (100%)');
    expect(progressBar).toHaveStyle({ width: '100%' });
    expect(kpiPrep).toHaveTextContent('100%');

    // Reset checklist
    fireEvent.click(resetBtn);
    expect(progressBadge).toHaveTextContent('0 / 8 (0%)');
    expect(progressBar).toHaveStyle({ width: '0%' });
    expect(resetBtn).toBeDisabled();
  });

  it('hydrates persisted localStorage state and recovers gracefully from malformed JSON', () => {
    window.localStorage.setItem(
      ALOLA_TOUR_STORAGE_KEY,
      JSON.stringify({
        version: 'moon',
        activeIsland: 'akala',
        markedShinies: ['comfey', 'rockruff'],
        plannedRaids: 28,
        plannedEggs: 10,
        playHours: 10,
        hasGlobalTicket: true,
        checklist: {
          storage: true,
          ballsBerries: true,
          raidCounters: false,
          typeNullHearts: false,
          eggSlots: false,
          versionChoice: false,
          adventureFuel: false,
          megaLevel3: false,
        },
      })
    );

    render(<AlolaTourInteractiveWidget lang="en" />);
    expect(screen.getByTestId('alola-kpi-path')).toHaveTextContent('Moon (Lunala)');
    expect(screen.getByTestId('island-panel-akala')).toBeInTheDocument();
    expect(screen.getByTestId('alola-kpi-shinies')).toHaveTextContent('2');
    expect(screen.getByTestId('alola-kpi-prep')).toHaveTextContent('25%');
    expect(screen.getByTestId('calc-premium-passes')).toHaveTextContent('10');

    cleanup();
    window.localStorage.setItem(ALOLA_TOUR_STORAGE_KEY, '{broken-json');
    render(<AlolaTourInteractiveWidget lang="en" />);
    expect(screen.getByTestId('alola-kpi-path')).toHaveTextContent('Sun (Solgaleo)');
    expect(screen.getByTestId('alola-kpi-shinies')).toHaveTextContent('0');
  });

  it.each<[Language, string, string]>([
    ['cs', 'Plánovač GO Tour: Alola — Sun vs. Moon, 4 Ostrovy & Příprava', 'ALOLA TOUR STRATEGIE:'],
    ['en', 'GO Tour: Alola Planner — Sun vs. Moon, 4 Islands & Prep', 'ALOLA TOUR STRATEGY:'],
    ['ja', 'GO Tour アローラ計画ツール — サン vs ムーン・4島ハビタット＆準備', 'アローラツアー攻略のコツ:'],
    ['ru', 'Планировщик GO Tour: Alola — Солнце vs Луна, 4 Острова и Подготовка', 'СТРАТЕГИЯ ALOLA TOUR:'],
  ])(
    'renders fully localized UI copy and compliant asset URLs for language "%s"',
    (lang, expectedHeading, expectedSpeedrunLabel) => {
      const { container } = render(<AlolaTourInteractiveWidget lang={lang} />);

      expect(
        screen.getByRole('heading', { level: 2, name: expectedHeading })
      ).toBeInTheDocument();
      expect(screen.getByText(expectedSpeedrunLabel)).toBeInTheDocument();

      // Verify every rendered <img> uses ONLY PokeAPI sprites or local /images/items/*.svg assets
      const imgs = Array.from(container.querySelectorAll('img'));
      expect(imgs.length).toBeGreaterThan(10);
      for (const img of imgs) {
        const src = img.getAttribute('src') || '';
        for (const banned of BANNED_CDN_PATTERNS) {
          expect(src).not.toContain(banned);
        }
        const isAllowed =
          src.startsWith('/images/items/') ||
          src.includes('PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/');
        expect(isAllowed).toBe(true);
      }
    }
  );
});
