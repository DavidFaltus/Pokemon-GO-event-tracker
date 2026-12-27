// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AdminPanelView } from './AdminPanelView';
import * as config from '../config';
import { safeStorage } from '../utils/safeStorage';

vi.mock('./EventInfographicRouter', () => ({
  EventInfographicRouter: ({ event }: any) => (
    <div data-testid="mock-event-infographic">Infographic: {event?.name}</div>
  ),
}));

vi.mock('./MonthSummaryInfographic', () => ({
  MonthSummaryInfographic: () => <div data-testid="mock-month-summary">Month Summary</div>,
}));

vi.mock('./EventCard', () => ({
  EventCard: ({ event }: any) => <div data-testid="mock-event-card">{event?.name}</div>,
}));

function mockAdminApi() {
  return vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
    const okJson = (payload: any) =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => payload,
      }) as Response;

    if (path === '/api/events') {
      return okJson([
        {
          eventID: 'cd-2027-pikachu',
          name: 'Pikachu Community Day',
          eventType: 'community-day',
          heading: 'Community Day',
          link: 'https://pokemongo.com/en/news/cd-pikachu',
          image: '/images/banners/community-day.svg',
          start: '2027-02-10T14:00:00.000Z',
          end: '2027-02-10T17:00:00.000Z',
          extraData: {
            spawns: [{ name: 'Pikachu', isShinyAvailable: true }],
          },
        },
      ]);
    }
    if (path.startsWith('/api/events/') && path.includes('/details')) {
      return okJson({
        spawns: [{ name: 'Pikachu', isShinyAvailable: true }],
      });
    }
    if (path === '/api/admin/events') return okJson([]);
    if (path === '/api/scraper/status') {
      return okJson({
        lastScrapedAt: '2027-02-01T10:00:00.000Z',
        nextScrapeAt: '2027-02-01T16:00:00.000Z',
        totalEvents: 12,
        isRunning: false,
      });
    }
    if (path === '/api/admin/cache-stats') {
      return okJson({
        cacheFileCount: 18,
        cacheSizeKB: 420,
        gcsStatus: { enabled: true, bucketName: 'pogo-prod-bucket' },
        friendsCount: 5,
        isScraperRunning: false,
      });
    }
    if (path === '/api/admin/raids') {
      return okJson({
        live: [
          { name: 'Rayquaza', tier: '5', canBeShiny: true, cpRange: '2102 - 2191' },
          { name: 'Mega Lucario', tier: 'mega', canBeShiny: true },
        ],
        overrides: [],
        reconciliation: {
          upstreamSource: 'pvpoke',
          upstreamCount: 2,
          added: [],
          removed: [],
          upcoming: [],
        },
      });
    }
    if (path === '/api/admin/rotations/reports') {
      return okJson([
        {
          id: 'rep-1',
          category: 'raids',
          status: 'pending',
          summary: 'New Shadow Registeel spotted',
          trainerName: 'AshCZ',
          createdAt: '2027-02-01T09:00:00.000Z',
        },
      ]);
    }
    if (path === '/api/admin/rotations/monthly-schedule') {
      return okJson({
        schedule: { spotlightHours: [], raidHours: [], maxMondays: [], raidRotations: [] },
      });
    }
    if (path === '/api/admin/guides') return okJson([]);
    if (path === '/api/admin/friends') {
      return okJson({
        listings: [
          {
            id: 'f1',
            trainerName: 'TrainerOne',
            trainerCode: '1234 5678 9012',
            vivillonPattern: 'Continental',
            team: 'Mystic',
          },
        ],
        gcsStatus: { enabled: true, bucketName: 'pogo-prod-bucket' },
      });
    }
    if (path === '/api/admin/pokedle/stats') {
      return okJson({
        stats: {
          updatedAt: '2027-02-01T10:00:00.000Z',
          minSampleThreshold: 20,
          totals: { played: 50, won: 40, gaveUp: 10, winRate: 80, avgAttempts: 3.4 },
          daily: { ready: true, played: 30, won: 25, winRate: 83, avgAttempts: 3.2, attemptBuckets: { '1': 2, '2': 5, '3': 8, '4': 6, '5': 2, '6': 1, '7+': 1 } },
          endless: { ready: true, played: 20, won: 15, winRate: 75, avgAttempts: 3.7, attemptBuckets: { '1': 1, '2': 2, '3': 5, '4': 4, '5': 2, '6': 1, '7+': 0 } },
          byMode: {
            classic: { ready: true, played: 30, won: 25, winRate: 83, avgAttempts: 3.1, attemptBuckets: { '1': 2, '2': 5, '3': 8, '4': 6, '5': 2, '6': 1, '7+': 1 } },
            lore: { ready: true, played: 10, won: 8, winRate: 80, avgAttempts: 3.5, attemptBuckets: { '1': 1, '2': 1, '3': 3, '4': 2, '5': 1, '6': 0, '7+': 0 } },
            silhouette: { ready: true, played: 10, won: 7, winRate: 70, avgAttempts: 4.0, attemptBuckets: { '1': 0, '2': 1, '3': 2, '4': 2, '5': 1, '6': 1, '7+': 0 } },
          },
          recentDays: [],
          hardestPokemon: [],
          easiestPokemon: [],
          topFirstGuesses: [],
        },
      });
    }
    if (path === '/api/admin/social/status') {
      return okJson({
        config: {
          mode: 'dry_run',
          enabledChannels: { instagram_en: true, tiktok_en: true, x_en: true, x_ja: true },
          maxDailyPerChannel: { instagram_en: 2, tiktok_en: 2, x_en: 3, x_ja: 3 },
          tiktokPublishMode: 'inbox',
          xOmitUrlInTweet: true,
          autoTriggerGitHubRender: true,
          updatedAt: '2027-02-01T10:00:00.000Z',
        },
        credentials: [],
        counts: { queued: 0, ready: 0, published: 0, failed: 0 },
        lastPlannedAt: null,
        lastProcessedAt: null,
        lastRenderDispatchAt: null,
        githubDispatchConfigured: true,
        workerSecretConfigured: true,
        jobs: [],
      });
    }
    if (path === '/api/pokemon-icons') return okJson({ overrides: {} });
    if (path === '/api/costumes') return okJson({ costumes: {} });

    return okJson({});
  });
}

describe('AdminPanelView (Redesigned 6-tab Workspace)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    safeStorage.removeItem('pogo_admin_token');
    window.scrollTo = vi.fn();
  });

  it('renders login screen when not authenticated', () => {
    render(<AdminPanelView lang="cs" onBack={() => {}} />);
    expect(screen.getByText('Vstup do Administrace')).toBeInTheDocument();
  });

  it('renders exactly 6 consolidated top-level workspace tabs, KPI strip, and Contest shortcut without .admin-url-hint', async () => {
    safeStorage.setItem('pogo_admin_token', 'test-token');
    mockAdminApi();

    const { container } = render(<AdminPanelView lang="cs" onBack={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Administrace')).toBeInTheDocument();
    });

    // Redundant /admin URL chip removed
    expect(container.querySelector('.admin-url-hint')).toBeNull();

    // Exactly 6 top-level workspace tabs
    const topNav = container.querySelector('.admin-nav-tabs');
    expect(topNav).not.toBeNull();
    const topTabs = topNav!.querySelectorAll('[role="tab"]');
    expect(topTabs).toHaveLength(6);
    expect(Array.from(topTabs).map((el) => el.textContent)).toEqual([
      'Události',
      'Rotace & Raidy1',
      'Články & Návody',
      'Sociální sítě',
      'Komunita & Hry',
      'Systém & Data',
    ]);

    // Contest admin shortcut exists
    const contestLinks = container.querySelectorAll('a[href="/cs/soutez/admin"]');
    expect(contestLinks.length).toBeGreaterThanOrEqual(2);

    // Clicking pending reports KPI jumps directly to Rotations -> Reports
    const kpiStrip = container.querySelector('.admin-kpi-strip')!;
    expect(kpiStrip).toHaveTextContent('Čekající hlášení');
    fireEvent.click(screen.getByText('Čekající hlášení').closest('button')!);

    await waitFor(() => {
      expect(screen.getByText('New Shadow Registeel spotted')).toBeInTheDocument();
    });
  });

  it('merges Live Raids inside Rotations & Raids tab', async () => {
    safeStorage.setItem('pogo_admin_token', 'test-token');
    mockAdminApi();

    render(<AdminPanelView lang="cs" onBack={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Rotace & Raidy')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Rotace & Raidy/i }));

    await waitFor(() => {
      expect(screen.getByText('Rayquaza')).toBeInTheDocument();
      expect(screen.getByText('Mega Lucario')).toBeInTheDocument();
    });
  });

  it('removes legacy Make/Zapier webhook widget in Social tab while preserving captions and Auto-Post Queue', async () => {
    safeStorage.setItem('pogo_admin_token', 'test-token');
    mockAdminApi();

    render(<AdminPanelView lang="cs" onBack={() => {}} />);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Sociální sítě/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Sociální sítě/i }));

    await waitFor(() => {
      expect(screen.getByText('Sociální sítě & Infografiky (IG / TikTok / X)')).toBeInTheDocument();
    });

    // Select an event
    const selects = screen.getAllByRole('combobox');
    const eventSelect = selects[selects.length - 1];
    fireEvent.change(eventSelect, { target: { value: 'cd-2027-pikachu' } });

    await waitFor(() => {
      expect(screen.getByTestId('mock-event-infographic')).toBeInTheDocument();
      expect(screen.getByText('Zkopírovat popisek')).toBeInTheDocument();
    });

    // Legacy webhook URL input is gone
    expect(screen.queryByPlaceholderText(/make\.com/i)).toBeNull();

    // Switch to Auto-Post Queue
    fireEvent.click(screen.getByRole('tab', { name: /Auto-Post Fronta/i }));
    await waitFor(() => {
      expect(screen.getByText(/Režim automatického postování/i)).toBeInTheDocument();
    });
  });

  it('merges Friends + PoGoDle + Contests shortcut inside Community & Games tab', async () => {
    safeStorage.setItem('pogo_admin_token', 'test-token');
    mockAdminApi();

    render(<AdminPanelView lang="cs" onBack={() => {}} />);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Komunita & Hry/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Komunita & Hry/i }));

    await waitFor(() => {
      expect(screen.getByText('TrainerOne')).toBeInTheDocument();
      expect(screen.getByText('Administrace lokálních soutěží')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /PoGoDle Analytika/i }));
    await waitFor(() => {
      expect(screen.getByText(/PoGoDle – Analytika/i)).toBeInTheDocument();
    });
  });

  it('merges Scraper + deduplicated Cache, Import/Export, and Icons inside System & Data and preserves Events icon deep-link', async () => {
    safeStorage.setItem('pogo_admin_token', 'test-token');
    mockAdminApi();

    render(<AdminPanelView lang="cs" onBack={() => {}} />);

    // Deep-link from Events -> StructuredEditor "Změnit ikonu" -> System -> Icons
    await waitFor(() => {
      expect(screen.getByText('Pikachu Community Day')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Pikachu Community Day'));

    await waitFor(() => {
      expect(screen.getByTitle('Změnit ikonu/sprite tohoto Pokémona')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTitle('Změnit ikonu/sprite tohoto Pokémona'));

    await waitFor(() => {
      expect(screen.getByText('Globální správa ikon Pokémonů')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Pikachu')).toBeInTheDocument();
    });

    // Switch to Scraper & System Health sub-tab and confirm deduplicated Cache + Scraper
    fireEvent.click(screen.getByRole('tab', { name: /Scraper & Stav systému/i }));
    await waitFor(() => {
      expect(screen.getByText('Stav Scraperu & Ovládání')).toBeInTheDocument();
      expect(screen.getByText('Cache & Cloud Storage')).toBeInTheDocument();
      expect(screen.getByText('420 KB')).toBeInTheDocument();
      expect(screen.getByText('✅ pogo-prod-bucket')).toBeInTheDocument();
    });

    // Only one "Poslední scrape" label (deduplicated from old cache card)
    expect(screen.getAllByText('Poslední scrape')).toHaveLength(1);
  });
});
