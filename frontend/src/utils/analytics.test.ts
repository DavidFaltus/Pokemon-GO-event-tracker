// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://pogoevents.app/cs/events" }
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  GA_MEASUREMENT_ID,
  GA_EXCLUDE_STORAGE_KEY,
  isAnalyticsExcluded,
  markBrowserAsAdminExcluded,
  trackEvent,
  trackGAEvent,
  trackCopyFilterString,
  trackPokedleComplete,
  trackCopyCode,
  trackFriendCodePublish,
  trackExportPoster,
  trackCrowdsourceSubmit,
  trackAppDownloadClick,
  trackOpenEventDetail,
  trackAddToCalendar,
  inferPosterType,
} from './analytics';

describe('analytics utility', () => {
  const gtagMock = vi.fn();

  beforeEach(() => {
    gtagMock.mockReset();
    (window as any).gtag = gtagMock;
    delete (window as any)[`ga-disable-${GA_MEASUREMENT_ID}`];
    window.localStorage.clear();
    window.history.replaceState({}, '', '/cs/events');
  });

  afterEach(() => {
    delete (window as any).gtag;
    delete (window as any)[`ga-disable-${GA_MEASUREMENT_ID}`];
    window.localStorage.clear();
  });

  it('dispatches GA4 events and strips undefined/empty parameters', () => {
    expect(isAnalyticsExcluded()).toBe(false);
    trackEvent('test_event', {
      foo: 'bar',
      count: 3,
      empty: '',
      missing: undefined,
    });

    expect(gtagMock).toHaveBeenCalledTimes(1);
    expect(gtagMock).toHaveBeenCalledWith('event', 'test_event', {
      foo: 'bar',
      count: 3,
    });
  });

  it('suppresses GA4 events on /admin routes and for excluded owner browsers', () => {
    window.history.replaceState({}, '', '/admin');
    expect(isAnalyticsExcluded()).toBe(true);
    trackEvent('should_not_fire', { a: 1 });
    expect(gtagMock).not.toHaveBeenCalled();

    window.history.replaceState({}, '', '/cs/admin/contests');
    expect(isAnalyticsExcluded()).toBe(true);
    trackEvent('should_not_fire_localized', { a: 1 });
    expect(gtagMock).not.toHaveBeenCalled();

    window.history.replaceState({}, '', '/cs/soutez/admin');
    expect(isAnalyticsExcluded()).toBe(true);
    trackEvent('should_not_fire_contest_admin', { a: 1 });
    expect(gtagMock).not.toHaveBeenCalled();

    window.history.replaceState({}, '', '/cs/events');
    expect(isAnalyticsExcluded()).toBe(false);

    markBrowserAsAdminExcluded();
    expect(window.localStorage.getItem(GA_EXCLUDE_STORAGE_KEY)).toBe('1');
    expect((window as any)[`ga-disable-${GA_MEASUREMENT_ID}`]).toBe(true);
    expect(isAnalyticsExcluded()).toBe(true);
    trackEvent('should_not_fire_owner', { a: 1 });
    expect(gtagMock).not.toHaveBeenCalled();
  });

  it('suppresses GA4 events when pogo_admin_token is present in localStorage', () => {
    window.localStorage.setItem('pogo_admin_token', 'fake-session-token');
    expect(isAnalyticsExcluded()).toBe(true);
    trackEvent('should_not_fire_token', { a: 1 });
    expect(gtagMock).not.toHaveBeenCalled();
  });

  it('does not throw when window.gtag is missing or throws', () => {
    delete (window as any).gtag;
    expect(() => trackEvent('no_gtag', { a: 1 })).not.toThrow();

    (window as any).gtag = () => {
      throw new Error('blocked');
    };
    expect(() => trackEvent('blocked_gtag', { a: 1 })).not.toThrow();
  });

  it('preserves legacy trackGAEvent signature', () => {
    trackGAEvent('switch_tab', 'Navigation', 'raids');
    expect(gtagMock).toHaveBeenCalledWith('event', 'switch_tab', {
      event_category: 'Navigation',
      event_label: 'raids',
    });
  });

  it('tracks filter copies with structured GA4 parameters', () => {
    trackCopyFilterString({
      source: 'filter_generator',
      filterType: 'raid_counters',
      target: 'Rayquaza',
      filterLength: 128,
    });

    expect(gtagMock).toHaveBeenCalledWith('event', 'copy_filter_string', {
      source: 'filter_generator',
      filter_type: 'raid_counters',
      target: 'Rayquaza',
      filter_length: 128,
    });
  });

  it('tracks Pokedle completion with win/give_up result', () => {
    trackPokedleComplete({
      mode: 'silhouette',
      playType: 'daily',
      won: true,
      attempts: 3,
    });

    expect(gtagMock).toHaveBeenCalledWith('event', 'pokedle_game_complete', {
      pokedle_mode: 'silhouette',
      play_type: 'daily',
      result: 'win',
      attempts: 3,
    });

    trackPokedleComplete({
      mode: 'lore',
      playType: 'endless',
      won: false,
      attempts: 6,
    });

    expect(gtagMock).toHaveBeenLastCalledWith('event', 'pokedle_game_complete', {
      pokedle_mode: 'lore',
      play_type: 'endless',
      result: 'give_up',
      attempts: 6,
    });
  });

  it('tracks code copies, friend publishes, crowdsource reports, downloads, and calendar/detail actions', () => {
    trackCopyCode({ codeType: 'referral', source: 'referral_widget' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'copy_code', {
      code_type: 'referral',
      source: 'referral_widget',
    });

    trackFriendCodePublish({ purpose: 'gifts', vivillonPattern: 'Continental', team: 'Mystic' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'friend_code_publish', {
      purpose: 'gifts',
      vivillon_pattern: 'Continental',
      team: 'Mystic',
    });

    trackCrowdsourceSubmit({ category: 'raids' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'crowdsource_submit', {
      report_category: 'raids',
    });

    trackAppDownloadClick({ target: 'pwa_install', outcome: 'accepted' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'app_download_click', {
      download_target: 'pwa_install',
      install_outcome: 'accepted',
    });

    trackOpenEventDetail({ eventId: 'community-day-dec', eventType: 'Community-Day' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'open_event_detail', {
      event_id: 'community-day-dec',
      event_type: 'community-day',
    });

    trackAddToCalendar({ eventId: 'raid-hour-1', eventType: 'raid-hour' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'add_to_calendar', {
      event_id: 'raid-hour-1',
      event_type: 'raid-hour',
    });
  });

  it('infers poster type cleanly and tracks export_poster', () => {
    expect(inferPosterType('raid-hour-mewtwo.png')).toBe('raid');
    expect(inferPosterType('community-day-2026.png')).toBe('community_day');
    expect(inferPosterType('spotlight-pikachu.png')).toBe('spotlight');
    expect(inferPosterType('rocket-takeover.png')).toBe('rocket');
    expect(inferPosterType('dynamax-monday.png')).toBe('max_battle');
    expect(inferPosterType('season-summary.png')).toBe('season_summary');
    expect(inferPosterType('month-overview.png')).toBe('month_summary');
    expect(inferPosterType('generic-banner.png')).toBe('event');

    trackExportPoster({ fileName: 'raid-hour-mewtwo.png', lang: 'cs' });
    expect(gtagMock).toHaveBeenLastCalledWith('event', 'export_poster', {
      poster_type: 'raid',
      file_name: 'raid-hour-mewtwo.png',
      content_lang: 'cs',
    });
  });
});
