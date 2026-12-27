// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { ContestHubView } from './ContestHubView';
import { ContestAdminView } from './ContestAdminView';
import * as config from '../config';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,abc'),
    toString: vi.fn().mockResolvedValue('<svg></svg>'),
  },
}));

describe('Local Community Contests (/cs/soutez & /cs/soutez/admin)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders both template contests (Inventory Combo + Stats Delta) without any admin links or screenshot upload on Stats Delta', async () => {
    const now = new Date().toISOString();
    const later = new Date(Date.now() + 86400_000).toISOString();

    vi.spyOn(config, 'apiFetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        settings: {
          groupName: 'PoGo Lokální Skupina',
          hubTitle: 'Městské soutěže',
          hubSubtitle: 'Jen přes QR kód',
        },
        contests: [
          {
            id: 'c-inv',
            slug: 'inventarova-stafeta',
            title: 'Inventářová štafeta',
            description: 'Chyť 3 Pokémony v abecedním pořadí.',
            rules: ['Filtr age0'],
            prizes: ['500 PokéCoins'],
            status: 'active',
            contestType: 'inventory_combo',
            registrationEnabled: true,
            motif: { mode: 'pokemon', pokemonDexId: 133, pokemonName: 'Eevee', shiny: true },
            inventoryComboConfig: {
              ruleMode: 'alphabetical',
              comboLength: 3,
              requireAge0: true,
            },
            winners: [],
            createdAt: now,
            updatedAt: now,
            entryCount: 2,
            qualifiedCount: 1,
          },
          {
            id: 'c-stats',
            slug: 'statistiky-trenera',
            title: 'Výzva statistik trenéra',
            description: 'Splň cílový rozdíl statistik.',
            rules: ['Stejné jméno'],
            prizes: ['Inkubátor'],
            status: 'active',
            contestType: 'stats_delta',
            registrationEnabled: true,
            motif: { mode: 'pokemon', pokemonDexId: 448, pokemonName: 'Lucario', shiny: false },
            statsDeltaConfig: {
              baselineDeadline: later,
              finalOpenAt: now,
              matchMode: 'min_count',
              minMetricsRequired: 2,
              metrics: [
                { id: 'distance_walked', label: 'Distance walked', unit: 'km', enabled: true, threshold: 3, allowDecimal: true },
                { id: 'pokemon_caught', label: 'Pokémon caught', unit: 'ks', enabled: true, threshold: 30 },
              ],
            },
            winners: [],
            createdAt: now,
            updatedAt: now,
            entryCount: 1,
            qualifiedCount: 1,
          },
        ],
      }),
    } as Response);

    const { container } = render(<ContestHubView />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Inventářová štafeta' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Výzva statistik trenéra' })).toBeInTheDocument();
    });

    // Official Hradec Králové Poké Lid logo rendered in the hero header
    const officialLogo = screen.getByRole('img', {
      name: /Oficiální logo Pokémon GO Hradec Králové/i,
    });
    expect(officialLogo).toHaveAttribute('src', '/images/soutez-hk-poklop-logo.webp');

    // Open Stats Delta form and verify NO file upload input exists in Stats Delta
    fireEvent.click(screen.getByRole('button', { name: /Zadat statistiky/i }));
    await waitFor(() => {
      expect(screen.getByText('1. Startovní stav')).toBeInTheDocument();
      expect(screen.getByText('2. Finální stav')).toBeInTheDocument();
    });
    expect(container.querySelector('input[type="file"]')).toBeNull();

    // Public hub must NEVER expose links to /cs/soutez/admin
    expect(container.innerHTML).not.toContain('/soutez/admin');
  });

  it('requires both username and password on /cs/soutez/admin login screen', async () => {
    render(<ContestAdminView />);

    await waitFor(() => {
      expect(screen.getByLabelText('Uživatelské jméno')).toBeInTheDocument();
      expect(screen.getByLabelText('Heslo')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Přihlásit se/i })).toBeInTheDocument();
    });
  });

  it('renders interactive Bingo grid, locks FREE center, detects diagonal/row BINGO, persists to localStorage, and submits to POST /api/contests/:id/bingo', async () => {
    const now = new Date().toISOString();
    const tiles = [
      { id: 't1', label: 'Chyť Shiny' },
      { id: 't2', label: 'Hoď Excellent' },
      { id: 't3', label: 'Vyhraj Raid' },
      { id: 't4', label: 'Vylíhni vejce' },
      { id: 't5', label: 'Středový úkol' },
      { id: 't6', label: 'Udělej Trade' },
      { id: 't7', label: 'Poraz Rocketa' },
      { id: 't8', label: 'Vytoč 10 Stopů' },
      { id: 't9', label: 'Pošli 5 dárků' },
    ];

    const bingoContest = {
      id: 'c-bingo',
      slug: 'komunitni-bingo',
      title: 'Komunitní PoGo Bingo',
      description: 'Odškrtávej splněné úkoly a získej BINGO!',
      rules: ['Hrajeme na čestné slovo'],
      prizes: ['Ticket na GO Fest'],
      status: 'active',
      contestType: 'bingo',
      registrationEnabled: true,
      motif: { mode: 'pokemon', pokemonDexId: 25, pokemonName: 'Pikachu', shiny: false },
      bingoConfig: {
        gridSize: 3,
        freeCenter: true,
        winMode: 'lines',
        requiredLines: 1,
        shufflePerTrainer: false,
        tiles,
      },
      winners: [],
      createdAt: now,
      updatedAt: now,
      entryCount: 0,
      qualifiedCount: 0,
    };

    const apiSpy = vi.spyOn(config, 'apiFetch').mockImplementation(async (input: string) => {
      if (input === '/api/contests') {
        return {
          ok: true,
          json: async () => ({
            settings: {
              groupName: 'PoGo Lokální Skupina',
              hubTitle: 'Městské soutěže',
              hubSubtitle: 'Jen přes QR kód',
            },
            contests: [bingoContest],
          }),
        } as Response;
      }

      if (input === '/api/contests/c-bingo/bingo') {
        return {
          ok: true,
          json: async () => ({
            entry: {
              id: 'entry-bingo-1',
              contestId: 'c-bingo',
              trainerName: 'MistyCZ',
              status: 'approved',
              statusReason: 'Bingo splněno! 1 dokončená řada.',
              bingoSubmission: {
                tileOrder: tiles.map((t) => t.id),
                checkedIndices: [0, 1, 2, 4],
                completedLines: 1,
                completedLineTypes: ['row-1'],
                checkedLabels: ['Chyť Shiny', 'Hoď Excellent', 'Vyhraj Raid', 'Středový úkol'],
                totalChecked: 4,
                totalTiles: 9,
              },
            },
          }),
        } as Response;
      }

      throw new Error(`Unexpected apiFetch call: ${input}`);
    });

    const { container } = render(<ContestHubView />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Komunitní PoGo Bingo' })).toBeInTheDocument();
    });

    // Spec strip pills & no classic registration button
    expect(screen.getByText('Mřížka 3×3')).toBeInTheDocument();
    expect(screen.getByText('1 řada / sloupec / diagonála')).toBeInTheDocument();
    expect(screen.getByText('Střed zdarma (FREE)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Zapojit se do soutěže/i })).not.toBeInTheDocument();

    // Verify 9 cells rendered and center cell (index 4) is pre-checked & locked as FREE ★
    const cells = container.querySelectorAll<HTMLButtonElement>('.contest-bingo-cell');
    expect(cells).toHaveLength(9);
    const centerCell = cells[4];
    expect(centerCell).toHaveTextContent('FREE ★');
    expect(centerCell).toBeDisabled();
    expect(centerCell).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(centerCell);
    expect(centerCell).toHaveAttribute('aria-pressed', 'true');

    // Submit CTA starts disabled before winning line
    const submitBtn = screen.getByRole('button', { name: /Odeslat Bingo/i });
    expect(submitBtn).toBeDisabled();

    // Click main diagonal (0 and 8, with FREE center 4) -> triggers BINGO!
    fireEvent.click(cells[0]);
    fireEvent.click(cells[8]);

    await waitFor(() => {
      expect(screen.getByText(/🎉 BINGO! Můžeš odeslat přihlášku!/i)).toBeInTheDocument();
    });
    expect(cells[0]).toHaveAttribute('data-bingo-winning', 'true');
    expect(cells[4]).toHaveAttribute('data-bingo-winning', 'true');
    expect(cells[8]).toHaveAttribute('data-bingo-winning', 'true');
    expect(submitBtn).not.toBeDisabled();

    // Verify localStorage persistence
    const storedRaw = localStorage.getItem('pogo_contest_bingo_progress_v1_c-bingo');
    expect(storedRaw).not.toBeNull();
    const stored = JSON.parse(storedRaw!);
    expect(stored.tileOrder).toEqual(tiles.map((t) => t.id));
    expect(stored.checkedIndices).toEqual([0, 4, 8]);

    // Reset non-FREE cells and verify center remains checked
    fireEvent.click(screen.getByRole('button', { name: /Resetovat odškrtnutí/i }));
    expect(cells[0]).toHaveAttribute('aria-pressed', 'false');
    expect(cells[8]).toHaveAttribute('aria-pressed', 'false');
    expect(cells[4]).toHaveAttribute('aria-pressed', 'true');
    expect(submitBtn).toBeDisabled();

    // Complete top row (0, 1, 2)
    fireEvent.click(cells[0]);
    fireEvent.click(cells[1]);
    fireEvent.click(cells[2]);

    await waitFor(() => {
      expect(submitBtn).not.toBeDisabled();
    });

    // Fill trainer details and submit
    fireEvent.change(screen.getByLabelText(/Trenérské jméno v Pokémon GO/i), {
      target: { value: 'MistyCZ' },
    });
    fireEvent.change(screen.getByLabelText(/Kód trenéra/i), {
      target: { value: '1111 2222 3333' },
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/MistyCZ – Splněno! Jsi ve slosování\./i)).toBeInTheDocument();
      expect(screen.getByText(/Splněno políček: 4\/9/i)).toBeInTheDocument();
      expect(screen.getByText(/Dokončené řady: 1/i)).toBeInTheDocument();
    });

    // Verify POST payload to /api/contests/c-bingo/bingo
    const postCall = apiSpy.mock.calls.find(([url]) => url === '/api/contests/c-bingo/bingo');
    expect(postCall).toBeDefined();
    const postInit = postCall![1] as RequestInit;
    expect(postInit.method).toBe('POST');
    expect(JSON.parse(String(postInit.body))).toEqual({
      trainerName: 'MistyCZ',
      trainerCode: '1111 2222 3333',
      tileOrder: tiles.map((t) => t.id),
      checkedIndices: [0, 1, 2, 4],
    });

    // Board should now be locked (read-only)
    const lockedCells = container.querySelectorAll<HTMLButtonElement>('.contest-bingo-cell');
    lockedCells.forEach((cell) => {
      expect(cell).toBeDisabled();
    });
  });

  it('persists shuffled Bingo tileOrder & checked state across reloads with FREE center pinned', async () => {
    const now = new Date().toISOString();
    const tiles = Array.from({ length: 9 }, (_, i) => ({
      id: `shuffle-t${i + 1}`,
      label: `Úkol ${i + 1}`,
    }));

    const shuffledContest = {
      id: 'c-bingo-shuffle',
      slug: 'shuffle-bingo',
      title: 'Shuffle Bingo',
      description: 'Každý má jinou kartu.',
      rules: [],
      prizes: [],
      status: 'active',
      contestType: 'bingo',
      registrationEnabled: true,
      motif: { mode: 'pokemon', pokemonDexId: 133, pokemonName: 'Eevee', shiny: false },
      bingoConfig: {
        gridSize: 3,
        freeCenter: true,
        winMode: 'lines',
        requiredLines: 1,
        shufflePerTrainer: true,
        tiles,
      },
      winners: [],
      createdAt: now,
      updatedAt: now,
    };

    vi.spyOn(config, 'apiFetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        settings: {
          groupName: 'PoGo Skupina',
          hubTitle: 'Soutěže',
          hubSubtitle: '',
        },
        contests: [shuffledContest],
      }),
    } as Response);

    const firstRender = render(<ContestHubView />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Shuffle Bingo' })).toBeInTheDocument();
    });
    expect(screen.getByText('Unikátní karta pro každého')).toBeInTheDocument();

    const firstCells = firstRender.container.querySelectorAll<HTMLButtonElement>('.contest-bingo-cell');
    fireEvent.click(firstCells[0]);

    const savedAfterFirst = JSON.parse(
      localStorage.getItem('pogo_contest_bingo_progress_v1_c-bingo-shuffle')!
    );
    expect(savedAfterFirst.tileOrder).toHaveLength(9);
    // Center tile ID stays pinned at index 4
    expect(savedAfterFirst.tileOrder[4]).toBe('shuffle-t5');
    expect(savedAfterFirst.checkedIndices).toEqual([0, 4]);

    // Unmount & re-render to simulate browser reload
    firstRender.unmount();

    const secondRender = render(<ContestHubView />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Shuffle Bingo' })).toBeInTheDocument();
    });

    const reloadedCells =
      secondRender.container.querySelectorAll<HTMLButtonElement>('.contest-bingo-cell');
    expect(reloadedCells[0]).toHaveAttribute('aria-pressed', 'true');
    expect(reloadedCells[4]).toHaveAttribute('aria-pressed', 'true');
    const savedAfterReload = JSON.parse(
      localStorage.getItem('pogo_contest_bingo_progress_v1_c-bingo-shuffle')!
    );
    expect(savedAfterReload.tileOrder).toEqual(savedAfterFirst.tileOrder);
  });
});
