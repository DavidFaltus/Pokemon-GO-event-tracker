// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';
import { RenderInfographicClient } from './RenderInfographicClient';
import * as config from '../config';
import type { EventData } from './EventCard';

vi.mock('./EventInfographicRouter', () => ({
  EventInfographicRouter: ({ event }: any) => (
    <div className="ei-wrapper">
      <div className="ei-poster" style={{ width: '480px', height: '600px' }}>
        <span>Event Poster: {event?.name}</span>
      </div>
    </div>
  ),
}));

const SAMPLE_EVENTS: EventData[] = [
  {
    eventID: 'max-monday-dec-28',
    name: 'Dynamax Magikarp during Max Monday',
    eventType: 'max-mondays',
    heading: 'Max Monday',
    link: 'https://pokemongo.com/en/news/max-monday',
    image: '/images/banners/max-battle.svg',
    start: '2026-12-28T18:00:00.000',
    end: '2026-12-28T19:00:00.000',
  },
  {
    eventID: 'new-year-2027-spotlight',
    name: 'Pikachu Spotlight Hour',
    eventType: 'pokemon-spotlight-hour',
    heading: 'Spotlight Hour',
    link: 'https://pokemongo.com/en/news/spotlight',
    image: '/images/banners/spotlight.svg',
    start: '2027-01-01T18:00:00.000',
    end: '2027-01-01T19:00:00.000',
  },
  {
    eventID: 'jan-2027-cd-piplup',
    name: 'Piplup Community Day',
    eventType: 'community-day',
    heading: 'Community Day',
    link: 'https://pokemongo.com/en/news/cd-piplup',
    image: '/images/banners/community-day.svg',
    start: '2027-01-10T14:00:00.000',
    end: '2027-01-10T17:00:00.000',
  },
  {
    eventID: 'jan-2027-raid-kyogre',
    name: 'Kyogre in 5-Star Raid Battles',
    eventType: 'raid-battles',
    heading: 'Raid Battles',
    link: 'https://pokemongo.com/en/news/kyogre',
    image: '/images/banners/raid-hour.svg',
    start: '2027-01-14T10:00:00.000',
    end: '2027-01-21T10:00:00.000',
  },
];

describe('RenderInfographicClient (Event + Weekly/Monthly Summary Headless Render)', () => {
  let originalGetBoundingClientRect: typeof HTMLElement.prototype.getBoundingClientRect;
  let originalImgComplete: PropertyDescriptor | undefined;
  let originalImgNaturalWidth: PropertyDescriptor | undefined;

  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    originalImgComplete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete');
    originalImgNaturalWidth = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'naturalWidth');
    Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
    Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', { configurable: true, get: () => 256 });
    HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.classList?.contains('month-summary-poster') || this.classList?.contains('ei-poster')) {
        return {
          width: 480,
          height: 600,
          top: 0,
          left: 0,
          right: 480,
          bottom: 600,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return originalGetBoundingClientRect.call(this);
    };

    vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
      if (path === '/api/events') {
        return {
          ok: true,
          status: 200,
          json: async () => SAMPLE_EVENTS,
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({}),
      } as Response;
    });
  });

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
    if (originalImgComplete) {
      Object.defineProperty(HTMLImageElement.prototype, 'complete', originalImgComplete);
    }
    if (originalImgNaturalWidth) {
      Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', originalImgNaturalWidth);
    }
  });

  it('renders weekly summary in headless mode with cross-month events, hides controls/caption, and exposes data-ready & data-slide-count', async () => {
    window.history.replaceState({}, '', '/render/infographic?mode=weekly&date=2026-12-28&lang=en&slide=0');

    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    expect(canvas.getAttribute('data-render-mode')).toBe('weekly');
    expect(canvas.getAttribute('data-slide-count')).toBe('1');

    // Cross-month week Dec 28, 2026 – Jan 3, 2027 includes BOTH Dec 28 and Jan 1 events
    const poster = container.querySelector('.month-summary-poster')!;
    expect(poster).not.toBeNull();
    expect(poster.getAttribute('data-slide-count')).toBe('1');
    expect(poster.textContent).toContain('Dynamax Magikarp');
    expect(poster.textContent).toContain('Pikachu');
    expect(poster.textContent).toContain('Dec 28, 2026 – Jan 3, 2027');

    // Controls, download button, and caption box must be omitted in renderMode
    expect(container.querySelector('.month-summary-controls-wrapper')).toBeNull();
    expect(container.querySelector('.download-poster-btn')).toBeNull();
    expect(container.querySelector('.summary-caption-box')).toBeNull();

    // Exact 2.25x scale from 480x600 -> 1080x1350
    expect((poster as HTMLElement).style.transform).toBe('scale(2.25)');
  });

  it('renders monthly summary via ?mode=monthly&month=2027-01&slide=1 with accurate data-slide-count', async () => {
    window.history.replaceState({}, '', '/render/infographic?mode=monthly&month=2027-01&lang=en&slide=1');

    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    expect(canvas.getAttribute('data-render-mode')).toBe('monthly');
    // Jan 2027 has 3 non-empty categories: communityDays (Piplup), raids (Kyogre), spotlights (Pikachu)
    expect(canvas.getAttribute('data-slide-count')).toBe('3');

    const poster = container.querySelector('.month-summary-poster')!;
    expect(poster.getAttribute('data-slide-index')).toBe('1');
    // Slide 0 = Community Days (Piplup), Slide 1 = Legendary & Mega Raids (Kyogre)
    expect(poster.textContent).toContain('Kyogre');
    expect(poster.textContent).toContain('JANUARY 2027');
  });

  it('keeps regular event infographic rendering working with ?event=...', async () => {
    window.history.replaceState({}, '', '/render/infographic?event=jan-2027-cd-piplup&lang=en&slide=0');

    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    expect(canvas.getAttribute('data-render-mode')).toBe('event');
    expect(container.textContent).toContain('Event Poster: Piplup Community Day');
  });
});
