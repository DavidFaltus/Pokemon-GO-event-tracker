// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { SocialLinksHubView } from './SocialLinksHubView';
import * as config from '../config';

describe('SocialLinksHubView (/[lang]/links)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders live/upcoming events and core trainer tool links in English', async () => {
    const now = Date.now();
    vi.spyOn(config, 'apiFetch').mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          eventID: 'new-years-2027',
          name: 'New Year’s 2027',
          eventType: 'event',
          start: new Date(now - 3600_000).toISOString(),
          end: new Date(now + 86400_000).toISOString(),
          localizedName: {
            en: 'New Year’s 2027',
            ja: 'ニューイヤー 2027',
          },
        },
      ],
    } as Response);

    render(<SocialLinksHubView lang="en" />);

    expect(screen.getByText('OFFICIAL SOCIAL HUB')).toBeInTheDocument();
    expect(screen.getByText('Live Raid Bosses & Counters')).toBeInTheDocument();
    expect(screen.getByText('Search String Generator')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('New Year’s 2027')).toBeInTheDocument();
      expect(screen.getByText('LIVE NOW')).toBeInTheDocument();
    });
  });

  it('localizes headings, badges, and event names cleanly in Japanese', async () => {
    const now = Date.now();
    vi.spyOn(config, 'apiFetch').mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          eventID: 'new-years-2027',
          name: 'New Year’s 2027',
          eventType: 'event',
          start: new Date(now + 3600_000).toISOString(),
          end: new Date(now + 86400_000).toISOString(),
          localizedName: {
            en: 'New Year’s 2027',
            ja: 'ニューイヤー 2027',
          },
        },
      ],
    } as Response);

    render(<SocialLinksHubView lang="ja" />);

    expect(screen.getByText('公式リンクまとめ')).toBeInTheDocument();
    expect(screen.getByText('レイドボス＆最強対策ポケモン')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('ニューイヤー 2027')).toBeInTheDocument();
      expect(screen.getByText('まもなく')).toBeInTheDocument();
    });
  });
});
