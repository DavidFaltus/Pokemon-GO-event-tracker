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
});
