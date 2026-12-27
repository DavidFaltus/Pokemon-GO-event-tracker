// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AdminSocialAutomationTab } from './AdminSocialAutomationTab';
import * as config from '../config';

const nowMs = Date.now();
const isoOffsetHours = (hours: number) => new Date(nowMs + hours * 3600 * 1000).toISOString();

const MOCK_STATUS = {
  config: {
    mode: 'live',
    enabledChannels: { instagram_en: true, tiktok_en: true, x_en: true, x_ja: true },
    maxDailyPerChannel: { instagram_en: 2, tiktok_en: 2, x_en: 3, x_ja: 3 },
    tiktokPublishMode: 'direct',
    xOmitUrlInTweet: true,
    autoTriggerGitHubRender: true,
    enableWeeklySummary: true,
    enableMonthlySummary: false,
    updatedAt: isoOffsetHours(-2),
  },
  credentials: [
    { channel: 'instagram_en', platform: 'instagram', lang: 'en', configured: true, missingEnvVars: [], connectedUsername: 'pogoevents' },
    { channel: 'tiktok_en', platform: 'tiktok', lang: 'en', configured: true, missingEnvVars: [], connectedUsername: 'pogoevents' },
    { channel: 'x_en', platform: 'x', lang: 'en', configured: true, missingEnvVars: [], connectedUsername: 'pogoevents_en' },
    { channel: 'x_ja', platform: 'x', lang: 'ja', configured: true, missingEnvVars: [], connectedUsername: 'pogoevents_ja' },
  ],
  counts: { queued: 2, ready: 1, published: 1, failed: 1 },
  lastPlannedAt: isoOffsetHours(-1),
  lastProcessedAt: isoOffsetHours(-1),
  lastRenderDispatchAt: isoOffsetHours(-1),
  githubDispatchConfigured: true,
  workerSecretConfigured: true,
  jobs: [
    {
      id: 'job-far-future',
      eventID: 'monthly-summary-2027-01',
      eventName: 'January 2027 Monthly Summary',
      channel: 'instagram_en',
      lang: 'en',
      wave: 'monthly_summary',
      mediaFormat: 'infographic_carousel',
      status: 'queued',
      scheduledFor: isoOffsetHours(96),
      createdAt: isoOffsetHours(-1),
      copyText: 'Monthly highlights for January 2027!',
      targetUrl: 'https://pogoevents.app/en',
      mediaUrls: [],
      videoUrl: null,
      qualityScore: 95,
      attempts: 0,
      lastError: null,
      remotePostId: null,
      remotePostUrl: null,
      summaryMeta: {
        kind: 'monthly',
        periodKey: '2027-01',
        referenceDate: '2027-01-01',
        eventCount: 14,
        headlineEvents: ['Piplup Community Day'],
      },
      publishedAt: null,
    },
    {
      id: 'job-soonest',
      eventID: 'dynamax-magikarp-max-monday',
      eventName: 'Dynamax Magikarp Max Monday',
      channel: 'x_en',
      lang: 'en',
      wave: 'pre_event',
      mediaFormat: 'video_format_b',
      status: 'ready',
      scheduledFor: isoOffsetHours(1),
      createdAt: isoOffsetHours(-4),
      copyText: 'Dynamax Magikarp starts soon!',
      targetUrl: 'https://pogoevents.app/en/events/dynamax-magikarp',
      mediaUrls: [],
      videoUrl: 'https://storage.googleapis.com/pogo/magikarp.mp4',
      qualityScore: 90,
      attempts: 0,
      lastError: null,
      remotePostId: null,
      remotePostUrl: null,
      publishedAt: null,
    },
    {
      id: 'job-weekly',
      eventID: 'weekly-summary-2026-W53',
      eventName: 'Weekly Summary 2026-W53',
      channel: 'tiktok_en',
      lang: 'en',
      wave: 'weekly_summary',
      mediaFormat: 'video_format_b',
      status: 'queued',
      scheduledFor: isoOffsetHours(12),
      createdAt: isoOffsetHours(-0.5),
      copyText: 'This week in Pokemon GO: Magikarp & New Year!',
      targetUrl: 'https://pogoevents.app/en',
      mediaUrls: [],
      videoUrl: null,
      qualityScore: 92,
      attempts: 0,
      lastError: null,
      remotePostId: null,
      remotePostUrl: null,
      summaryMeta: {
        kind: 'weekly',
        periodKey: '2026-W53',
        referenceDate: '2026-12-28',
        eventCount: 6,
        headlineEvents: ['Dynamax Magikarp'],
      },
      publishedAt: null,
    },
    {
      id: 'job-past-failed',
      eventID: 'breaking-raid-mewtwo',
      eventName: 'Alpha Raid Mewtwo',
      channel: 'x_ja',
      lang: 'ja',
      wave: 'breaking',
      mediaFormat: 'video_format_b',
      status: 'failed',
      scheduledFor: isoOffsetHours(-3),
      createdAt: isoOffsetHours(-6),
      copyText: 'ミュウツー速報！',
      targetUrl: 'https://pogoevents.app/ja/events/mewtwo',
      mediaUrls: [],
      videoUrl: null,
      qualityScore: 88,
      attempts: 2,
      lastError: 'Rate limit',
      remotePostId: null,
      remotePostUrl: null,
      publishedAt: null,
    },
  ],
};

describe('AdminSocialAutomationTab (Periodic Summaries + Queue Filtering & Sorting)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders periodic summary toggles, 1-click enqueue buttons, and localized wave badges', async () => {
    const apiSpy = vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/admin/social/status') {
        return { ok: true, status: 200, json: async () => MOCK_STATUS } as Response;
      }
      if (path === '/api/admin/social/config' && init?.method === 'PUT') {
        return { ok: true, status: 200, json: async () => ({ success: true }) } as Response;
      }
      if (path === '/api/admin/social/enqueue-summary' && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body || '{}'));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            kind: parsed.kind,
            periodKey: parsed.kind === 'weekly' ? '2026-W53' : '2027-01',
            enqueuedCount: 4,
            dispatchedRender: true,
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    render(<AdminSocialAutomationTab token="adm-token" lang="cs" events={[]} />);

    await waitFor(() => {
      expect(screen.getByText('Naplánovat týdenní souhrn')).toBeInTheDocument();
      expect(screen.getByText('Naplánovat měsíční souhrn')).toBeInTheDocument();
    });

    // Summary badges and period meta pills appear in queue
    expect(screen.getByText('2026-W53 • 6 eventů')).toBeInTheDocument();
    expect(screen.getByText('2027-01 • 14 eventů')).toBeInTheDocument();

    // Toggle weekly summary OFF
    const weeklyToggle = screen.getByRole('button', { name: 'Týdenní souhrn (Pondělí)' });
    expect(weeklyToggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(weeklyToggle);

    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        '/api/admin/social/config',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ enableWeeklySummary: false }),
        })
      );
    });

    // Toggle monthly summary ON
    const monthlyToggle = screen.getByRole('button', { name: 'Měsíční souhrn (1. v měsíci)' });
    expect(monthlyToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(monthlyToggle);

    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        '/api/admin/social/config',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ enableMonthlySummary: true }),
        })
      );
    });

    // 1-click enqueue weekly summary
    fireEvent.click(screen.getByText('Naplánovat týdenní souhrn'));
    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        '/api/admin/social/enqueue-summary',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ kind: 'weekly' }),
        })
      );
      expect(screen.getByText(/Týdenní souhrn \(2026-W53\): naplánováno 4 jobů/)).toBeInTheDocument();
    });

    // 1-click enqueue monthly summary
    fireEvent.click(screen.getByText('Naplánovat měsíční souhrn'));
    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        '/api/admin/social/enqueue-summary',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ kind: 'monthly' }),
        })
      );
      expect(screen.getByText(/Měsíční souhrn \(2027-01\): naplánováno 4 jobů/)).toBeInTheDocument();
    });
  });

  it('defaults to soonest-first sorting and supports search, sort modes, filters, and 1-click reset', async () => {
    vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
      if (path === '/api/admin/social/status') {
        return { ok: true, status: 200, json: async () => MOCK_STATUS } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    const { container } = render(<AdminSocialAutomationTab token="adm-token" lang="cs" events={[]} />);

    await waitFor(() => {
      expect(screen.getByText('Dynamax Magikarp Max Monday')).toBeInTheDocument();
    });

    const getRenderedJobNames = () =>
      Array.from(container.querySelectorAll('.admin-social-copy-box')).map((el) => el.textContent || '');

    // Default sort = scheduled_asc: past-due (-3h), +1h (Magikarp), +12h (Weekly), +96h (Monthly)
    expect(getRenderedJobNames()).toEqual([
      'ミュウツー速報！',
      'Dynamax Magikarp starts soon!',
      'This week in Pokemon GO: Magikarp & New Year!',
      'Monthly highlights for January 2027!',
    ]);

    // Filter time window = upcoming -> Dynamax Magikarp (+1h) is right at the top!
    fireEvent.change(screen.getByLabelText('Časové okno'), { target: { value: 'upcoming' } });
    expect(getRenderedJobNames()).toEqual([
      'Dynamax Magikarp starts soon!',
      'This week in Pokemon GO: Magikarp & New Year!',
      'Monthly highlights for January 2027!',
    ]);

    // Filter wave = weekly_summary
    fireEvent.change(screen.getByLabelText('Typ / Vlna'), { target: { value: 'weekly_summary' } });
    expect(getRenderedJobNames()).toEqual(['This week in Pokemon GO: Magikarp & New Year!']);
    expect(screen.getByText('2 aktivní filtry')).toBeInTheDocument();

    // Reset filters
    fireEvent.click(screen.getByText('Resetovat filtry'));
    expect(getRenderedJobNames()).toHaveLength(4);

    // Search by caption / eventID
    fireEvent.change(screen.getByLabelText(/Hledat podle názvu eventu/), {
      target: { value: 'monthly-summary-2027-01' },
    });
    expect(getRenderedJobNames()).toEqual(['Monthly highlights for January 2027!']);
    fireEvent.click(screen.getByText('Resetovat filtry'));

    // Filter past_due
    fireEvent.change(screen.getByLabelText('Časové okno'), { target: { value: 'past_due' } });
    expect(getRenderedJobNames()).toEqual(['ミュウツー速報！']);
    fireEvent.click(screen.getByText('Resetovat filtry'));

    // Sort by event_asc
    fireEvent.change(screen.getByLabelText('Řazení:'), { target: { value: 'event_asc' } });
    expect(getRenderedJobNames()[0]).toBe('ミュウツー速報！'); // Alpha Raid Mewtwo

    // Sort by scheduled_desc
    fireEvent.change(screen.getByLabelText('Řazení:'), { target: { value: 'scheduled_desc' } });
    expect(getRenderedJobNames()[0]).toBe('Monthly highlights for January 2027!');
  });

  it('opens Preview & Edit modal for video job, edits caption/hashtags/schedule/scenes, saves PATCH (rerender false & true), and triggers POST /rerender', async () => {
    const statusWithScenes = {
      ...MOCK_STATUS,
      jobs: MOCK_STATUS.jobs.map((j) =>
        j.id === 'job-soonest'
          ? {
              ...j,
              hashtags: ['#PokemonGO', '#MaxMonday'],
              videoScenes: [
                {
                  id: 'scene-1',
                  slideIndex: 0,
                  badge: 'INTRO',
                  headline: 'Dynamax Magikarp',
                  subline: 'Max Monday Preview',
                  caption: 'Magikarp arrives in Max Battles',
                  voiceover: 'Get ready for Dynamax Magikarp!',
                  accent: '#38bdf8',
                  sprites: [],
                  stats: [],
                  aiPrompt: '',
                },
              ],
            }
          : j
      ),
    };

    const apiSpy = vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/admin/social/status') {
        return { ok: true, status: 200, json: async () => statusWithScenes } as Response;
      }
      if (path === '/api/admin/social/jobs/job-soonest' && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}'));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            dispatchedRender: Boolean(body.rerender),
            job: {
              ...statusWithScenes.jobs[1],
              copyText: body.copyText ?? body.text,
              hashtags: body.hashtags,
              scheduledFor: body.scheduledFor,
              videoScenes: body.videoScenes,
              ...(body.rerender ? { status: 'queued', videoUrl: null, mediaUrls: [] } : {}),
            },
          }),
        } as Response;
      }
      if (path === '/api/admin/social/jobs/job-soonest/rerender' && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            dispatchedRender: true,
            job: {
              ...statusWithScenes.jobs[1],
              status: 'queued',
              videoUrl: null,
              mediaUrls: [],
            },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    const { container } = render(<AdminSocialAutomationTab token="adm-token" lang="cs" events={[]} />);

    await waitFor(() => {
      expect(screen.getByText('Dynamax Magikarp Max Monday')).toBeInTheDocument();
    });

    // Queue card shows MP4 ready badge
    expect(screen.getByText('MP4 připraveno')).toBeInTheDocument();

    // Open Preview & Edit modal on Dynamax Magikarp (2nd card in scheduled_asc order)
    const previewButtons = screen.getAllByRole('button', { name: /Náhled & Upravit/i });
    fireEvent.click(previewButtons[1]);

    // Video player & direct link appear
    const dialog = screen.getByRole('dialog');
    const videoEl = dialog.querySelector('video');
    expect(videoEl).not.toBeNull();
    expect(videoEl).toHaveAttribute('src', 'https://storage.googleapis.com/pogo/magikarp.mp4');
    expect(screen.getByRole('link', { name: /Otevřít video/i })).toHaveAttribute(
      'href',
      'https://storage.googleapis.com/pogo/magikarp.mp4'
    );

    // X 280-char warning activates on long caption
    const captionInput = screen.getByLabelText(/Popisek \/ Text příspěvku/i);
    fireEvent.change(captionInput, { target: { value: 'A'.repeat(290) } });
    expect(screen.getByText(/290 \/ 280 — překročen limit X!/i)).toBeInTheDocument();

    // Update caption, hashtags, schedule, and scene fields
    fireEvent.change(captionInput, { target: { value: 'Updated Magikarp X post!' } });
    fireEvent.change(screen.getByLabelText(/Hashtagy/i), {
      target: { value: 'PokemonGO, #MaxBattles, #ShinyMagikarp' },
    });
    fireEvent.change(screen.getByLabelText(/Naplánovaný čas publikace/i), {
      target: { value: '2027-02-15T18:30' },
    });
    fireEvent.change(screen.getByLabelText(/Nadpis \(headline\)/i), {
      target: { value: 'Shiny Dynamax Magikarp' },
    });
    fireEvent.change(screen.getByLabelText(/Hlasový komentář/i), {
      target: { value: 'Updated TTS voiceover script.' },
    });

    // Click "Uložit změny" -> PATCH with rerender: false
    fireEvent.click(screen.getByRole('button', { name: /^Uložit změny$/i }));

    await waitFor(() => {
      const patchCall = apiSpy.mock.calls.find(
        ([p, i]) => p === '/api/admin/social/jobs/job-soonest' && i?.method === 'PATCH'
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(String(patchCall![1]!.body));
      expect(body.copyText).toBe('Updated Magikarp X post!');
      expect(body.text).toBe('Updated Magikarp X post!');
      expect(body.hashtags).toEqual(['#PokemonGO', '#MaxBattles', '#ShinyMagikarp']);
      expect(body.rerender).toBe(false);
      expect(body.scheduledFor).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
      expect(body.videoScenes[0].headline).toBe('Shiny Dynamax Magikarp');
      expect(body.videoScenes[0].voiceover).toBe('Updated TTS voiceover script.');
    });

    // Click "Znovu vyrenderovat" -> POST /rerender
    fireEvent.click(screen.getByRole('button', { name: /^Znovu vyrenderovat$/i }));
    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        '/api/admin/social/jobs/job-soonest/rerender',
        expect.objectContaining({ method: 'POST' })
      );
    });

    // After rerender clears videoUrl, live iframe preview appears automatically
    await waitFor(() => {
      const iframe = container.querySelector('iframe.social-preview-iframe');
      expect(iframe).not.toBeNull();
      expect(iframe!.getAttribute('src')).toBe(
        '/render/infographic?event=dynamax-magikarp-max-monday&lang=en&slide=0'
      );
    });

    // Click "Uložit & Znovu vyrenderovat" -> PATCH with rerender: true
    fireEvent.click(screen.getByRole('button', { name: /Uložit & Znovu vyrenderovat/i }));
    await waitFor(() => {
      const patchCalls = apiSpy.mock.calls.filter(
        ([p, i]) => p === '/api/admin/social/jobs/job-soonest' && i?.method === 'PATCH'
      );
      expect(patchCalls.length).toBeGreaterThanOrEqual(2);
      const lastBody = JSON.parse(String(patchCalls[patchCalls.length - 1][1]!.body));
      expect(lastBody.rerender).toBe(true);
    });

    // Escape closes modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('supports IG carousel slide navigation, live summary iframe preview, custom media upload, published lock, and editor jump callback', async () => {
    const carouselJob = {
      id: 'job-ig-carousel',
      eventID: 'cd-piplup-2027',
      eventName: 'Piplup Community Day',
      channel: 'instagram_en',
      lang: 'en',
      wave: 'pre_event',
      mediaFormat: 'infographic_carousel',
      status: 'ready',
      scheduledFor: isoOffsetHours(2),
      createdAt: isoOffsetHours(-2),
      copyText: 'Piplup CD carousel!',
      hashtags: ['#Piplup'],
      targetUrl: 'https://pogoevents.app/en/events/cd-piplup-2027',
      mediaUrls: [
        'https://pogoevents.app/api/social-media/job-ig-carousel/slide-1.png',
        'https://pogoevents.app/api/social-media/job-ig-carousel/slide-2.png',
      ],
      videoUrl: null,
      qualityScore: 94,
      attempts: 0,
      lastError: null,
      remotePostId: null,
      remotePostUrl: null,
      publishedAt: null,
    };

    const publishedJob = {
      ...MOCK_STATUS.jobs[0],
      id: 'job-published',
      status: 'published',
      publishedAt: isoOffsetHours(-1),
    };

    const customStatus = {
      ...MOCK_STATUS,
      jobs: [carouselJob, MOCK_STATUS.jobs[0], publishedJob],
    };

    const apiSpy = vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/api/admin/social/status') {
        return { ok: true, status: 200, json: async () => customStatus } as Response;
      }
      if (path === '/api/admin/social/jobs/job-ig-carousel/upload-media' && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            uploadedUrls: ['https://pogoevents.app/api/social-media/job-ig-carousel/custom-1.png'],
            job: {
              ...carouselJob,
              status: 'ready',
              mediaUrls: ['https://pogoevents.app/api/social-media/job-ig-carousel/custom-1.png'],
            },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    const onOpenEditor = vi.fn();
    render(
      <AdminSocialAutomationTab
        token="adm-token"
        lang="cs"
        events={[]}
        onOpenInInfographicEditor={onOpenEditor}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Piplup Community Day')).toBeInTheDocument();
    });

    // Queue card shows slide badge & clickable thumbnail
    expect(screen.getByText('2 slidy PNG')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Náhled & Upravit: Piplup Community Day/i }));

    // Carousel viewer shows 1 / 2 and switches to 2 / 2 on next arrow click
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Další slide' }));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    // Custom PNG upload triggers POST /upload-media with base64 payload & updates preview immediately
    const fileInput = screen.getByTestId('social-job-media-file-input');
    const mockFile = new File(['fake-png-bytes'], 'custom-poster.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      const uploadCall = apiSpy.mock.calls.find(
        ([p, i]) => p === '/api/admin/social/jobs/job-ig-carousel/upload-media' && i?.method === 'POST'
      );
      expect(uploadCall).toBeDefined();
      const body = JSON.parse(String(uploadCall![1]!.body));
      expect(body.replace).toBe(true);
      expect(body.files).toHaveLength(1);
      expect(body.files[0].filename).toBe('custom-poster.png');
      expect(body.files[0].mimeType).toBe('image/png');
      expect(body.files[0].dataBase64.length).toBeGreaterThan(0);
      expect(screen.getByText('1 / 1')).toBeInTheDocument();
    });

    // Jump to Infographic Editor callback fires and closes modal
    fireEvent.click(screen.getByRole('button', { name: /Otevřít v editoru infografik/i }));
    expect(onOpenEditor).toHaveBeenCalledTimes(1);
    expect(onOpenEditor.mock.calls[0][0].id).toBe('job-ig-carousel');
    expect(screen.queryByRole('dialog')).toBeNull();

    // Open queued monthly summary job -> live scaled iframe points to ?mode=monthly&date=2027-01-01
    const previewBtns = screen.getAllByRole('button', { name: /^Náhled & Upravit$/i });
    fireEvent.click(previewBtns[1]);
    const summaryIframe = document.querySelector('iframe.social-preview-iframe');
    expect(summaryIframe).not.toBeNull();
    expect(summaryIframe!.getAttribute('src')).toBe(
      '/render/infographic?mode=monthly&date=2027-01-01&lang=en&slide=0'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Další slide' }));
    expect(document.querySelector('iframe.social-preview-iframe')!.getAttribute('src')).toBe(
      '/render/infographic?mode=monthly&date=2027-01-01&lang=en&slide=1'
    );
    fireEvent.keyDown(window, { key: 'Escape' });

    // Open published job -> read-only banner shown and inputs disabled
    fireEvent.click(previewBtns[2]);
    expect(screen.getByText(/Tento příspěvek již byl publikován/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Popisek \/ Text příspěvku/i)).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Uložit změny$/i })).toBeNull();
  });
});
