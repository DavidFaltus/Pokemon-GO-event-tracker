// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';
import { RenderInfographicClient, fitPosterToCanvas } from './RenderInfographicClient';
import * as config from '../config';
import type { EventData } from './EventCard';

vi.mock('./EventInfographicRouter', () => {
  const React = require('react');
  return {
    EventInfographicRouter: ({ event, specialDetails }: any) => {
      const [activeIdx, setActiveIdx] = React.useState(0);
      const isMulti = event?.eventID === 'new-years-2027';
      return (
        <div className="ei-wrapper">
          {isMulti && (
            <div className="ei-parts-nav">
              {['overview', 'raids', 'research'].map((part, idx) => (
                <button
                  key={part}
                  type="button"
                  data-part={part}
                  data-slide-index={idx}
                  className={`ei-part-btn ${activeIdx === idx ? 'active' : ''}`}
                  onClick={() => setActiveIdx(idx)}
                >
                  {part}
                </button>
              ))}
            </div>
          )}
          <div
            className="ei-poster"
            data-slide-count={isMulti ? 3 : 1}
            data-slide-index={isMulti ? activeIdx : 0}
            style={{ width: '480px', height: '600px' }}
          >
            <span>Event Poster: {event?.name}</span>
            {isMulti && <span data-testid="active-slide-label">Slide {activeIdx}</span>}
            {specialDetails?.bonuses?.length ? (
              <span data-testid="details-bonus-count">{specialDetails.bonuses.length}</span>
            ) : null}
            <img src="/images/items/shiny-sparkle.svg" alt="" />
          </div>
        </div>
      );
    },
  };
});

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

  it('keeps regular event infographic rendering working with ?event=... and fetches /api/events/:id/details', async () => {
    const apiSpy = vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
      if (path === '/api/events') {
        return { ok: true, status: 200, json: async () => SAMPLE_EVENTS } as Response;
      }
      if (path.startsWith('/api/events/jan-2027-cd-piplup/details')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            details: {
              bonuses: [{ text: { en: '3× Catch Stardust' } }, { text: { en: '2× Catch Candy' } }],
            },
          }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    });

    window.history.replaceState({}, '', '/render/infographic?event=jan-2027-cd-piplup&lang=en&slide=0');

    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    expect(canvas.getAttribute('data-render-mode')).toBe('event');
    expect(canvas.getAttribute('data-slide-index')).toBe('0');
    expect(container.textContent).toContain('Event Poster: Piplup Community Day');
    expect(container.querySelector('[data-testid="details-bonus-count"]')?.textContent).toBe('2');
    expect(apiSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^\/api\/events\/jan-2027-cd-piplup\/details\?link=/)
    );
  });

  it('paginates dense 12-event weekly summary across multiple slides with max 5 rows/slide and accurate data-slide-count & data-slide-index', async () => {
    const denseWeekEvents: EventData[] = Array.from({ length: 12 }, (_, idx) => {
      const dayOffset = idx % 6; // Mon Dec 28 .. Sat Jan 2
      const d = new Date(2026, 11, 28 + dayOffset);
      const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        eventID: `dense-ev-${idx + 1}`,
        name: `Event Boss ${idx + 1} Showcase`,
        eventType: idx % 3 === 0 ? 'raid-battles' : idx % 3 === 1 ? 'pokemon-spotlight-hour' : 'event',
        heading: 'Event',
        link: `https://pokemongo.com/en/news/dense-${idx + 1}`,
        image: '/images/banners/default.svg',
        start: `${isoDate}T10:00:00.000`,
        end: `${isoDate}T18:00:00.000`,
      };
    });

    vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
      if (path === '/api/events') {
        return { ok: true, status: 200, json: async () => denseWeekEvents } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    window.history.replaceState({}, '', '/render/infographic?mode=weekly&date=2026-12-28&lang=en&slide=1');
    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    // 12 events balanced at max 5/slide -> 3 slides (4 + 4 + 4)
    expect(canvas.getAttribute('data-slide-count')).toBe('3');
    expect(canvas.getAttribute('data-slide-index')).toBe('1');

    const poster = container.querySelector('.month-summary-poster')!;
    expect(poster.getAttribute('data-slide-count')).toBe('3');
    expect(poster.getAttribute('data-slide-index')).toBe('1');
    expect(poster.querySelectorAll('.weekly-day-row').length).toBeLessThanOrEqual(5);
    expect(poster.querySelectorAll('.weekly-day-row').length).toBe(4);
    expect(poster.textContent).toContain('WEEKLY SUMMARY • 2/3');
  });

  it('paginates dense monthly category (>10 events) across 2 slides with +N overflow pill', async () => {
    const denseMonthRaids: EventData[] = Array.from({ length: 12 }, (_, idx) => ({
      eventID: `jan-raid-${idx + 1}`,
      name: `Raid Boss ${idx + 1} in 5-Star Raid Battles`,
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: `https://pokemongo.com/en/news/raid-${idx + 1}`,
      image: '/images/banners/raid-hour.svg',
      start: `2027-01-${String(Math.min(28, idx * 2 + 1)).padStart(2, '0')}T10:00:00.000`,
      end: `2027-01-${String(Math.min(28, idx * 2 + 2)).padStart(2, '0')}T20:00:00.000`,
    }));

    vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
      if (path === '/api/events') {
        return { ok: true, status: 200, json: async () => denseMonthRaids } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    window.history.replaceState({}, '', '/render/infographic?mode=monthly&month=2027-01&lang=en&slide=1');
    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    expect(canvas.getAttribute('data-slide-count')).toBe('2');
    expect(canvas.getAttribute('data-slide-index')).toBe('1');

    const poster = container.querySelector('.month-summary-poster')!;
    expect(poster.querySelectorAll('.monthly-event-card').length).toBe(5);
    expect(poster.querySelector('.monthly-overflow-pill')?.textContent).toContain('+2');
  });

  it('auto-fits and centers oversized poster content (scrollHeight > 600) cleanly inside 1080x1350 with zero clipping', async () => {
    const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    const origScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return this.classList?.contains('ei-poster') ? 720 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get() {
        return this.classList?.contains('ei-poster') ? 480 : 0;
      },
    });

    try {
      window.history.replaceState({}, '', '/render/infographic?event=jan-2027-cd-piplup&lang=en&slide=0');
      const { container } = render(<RenderInfographicClient />);

      await waitFor(() => {
        const canvas = container.querySelector('.render-infographic-canvas');
        expect(canvas?.getAttribute('data-ready')).toBe('true');
      });

      const poster = container.querySelector('.ei-poster') as HTMLElement;
      // scale = min(1080/480, 1350/720) = min(2.25, 1.875) = 1.875
      // scaledW = 480 * 1.875 = 900 -> offsetX = (1080 - 900) / 2 = 90px
      expect(poster.style.transform).toBe('scale(1.875)');
      expect(poster.style.left).toBe('90px');
      expect(poster.style.top).toBe('0px');
      expect(poster.style.height).toBe('720px');
    } finally {
      if (origScrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      else delete (HTMLElement.prototype as any).scrollHeight;
      if (origScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', origScrollWidth);
      else delete (HTMLElement.prototype as any).scrollWidth;
    }
  });

  it('does not count .ei-poster[data-slide-index] as a slide tab button (3 slides stay 3, never 4)', async () => {
    const newYearsEvent: EventData = {
      eventID: 'new-years-2027',
      name: "New Year's 2027",
      eventType: 'event',
      heading: 'Event',
      link: 'https://pokemongo.com/en/news/new-years-2027',
      image: '/images/banners/default.svg',
      start: '2026-12-29T10:00:00.000',
      end: '2027-01-04T20:00:00.000',
    };

    vi.spyOn(config, 'apiFetch').mockImplementation(async (path: string) => {
      if (path === '/api/events') {
        return { ok: true, status: 200, json: async () => [newYearsEvent] } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    window.history.replaceState({}, '', '/render/infographic?event=new-years-2027&lang=en&slide=2');
    const { container } = render(<RenderInfographicClient />);

    await waitFor(() => {
      const canvas = container.querySelector('.render-infographic-canvas');
      expect(canvas?.getAttribute('data-ready')).toBe('true');
    });

    const canvas = container.querySelector('.render-infographic-canvas')!;
    expect(canvas.getAttribute('data-slide-count')).toBe('3');
    expect(canvas.getAttribute('data-slide-index')).toBe('2');
    expect(container.querySelector('[data-testid="active-slide-label"]')?.textContent).toBe('Slide 2');
    const poster = container.querySelector('.ei-poster') as HTMLElement;
    expect(poster.style.transform).toBe('scale(2.25)');
  });

  it('completes scaling and sets data-ready="true" even when requestAnimationFrame never fires (headless virtual-time-budget)', async () => {
    const origRaf = window.requestAnimationFrame;
    // Simulate Chrome --headless=new --virtual-time-budget where rAF callbacks never fire
    window.requestAnimationFrame = (() => 1) as typeof window.requestAnimationFrame;

    try {
      window.history.replaceState({}, '', '/render/infographic?event=jan-2027-cd-piplup&lang=en&slide=0');
      const { container } = render(<RenderInfographicClient />);

      await waitFor(
        () => {
          const canvas = container.querySelector('.render-infographic-canvas');
          expect(canvas?.getAttribute('data-ready')).toBe('true');
        },
        { timeout: 1500 }
      );

      const poster = container.querySelector('.ei-poster') as HTMLElement;
      expect(poster.style.transform).toBe('scale(2.25)');
      expect(poster.style.borderRadius).toBe('0px');
      expect(poster.style.boxShadow).toBe('none');
    } finally {
      window.requestAnimationFrame = origRaf;
    }
  });

  it('resolves promptly without stalling when an image already failed (complete=true, naturalWidth=0)', async () => {
    Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
    Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', { configurable: true, get: () => 0 });

    const started = Date.now();
    window.history.replaceState({}, '', '/render/infographic?event=jan-2027-cd-piplup&lang=en&slide=0');
    const { container } = render(<RenderInfographicClient />);

    await waitFor(
      () => {
        const canvas = container.querySelector('.render-infographic-canvas');
        expect(canvas?.getAttribute('data-ready')).toBe('true');
      },
      { timeout: 1200 }
    );

    expect(Date.now() - started).toBeLessThan(1200);
    const poster = container.querySelector('.ei-poster') as HTMLElement;
    expect(poster.style.transform).toBe('scale(2.25)');
  });

  it('fitPosterToCanvas clears baseline CSS transform before measuring so scale(2.25) is never double-counted into scale(1)', () => {
    const el = document.createElement('div');
    el.className = 'ei-poster';
    // Simulate a poster already scaled 2.25x by CSS baseline before fitPosterToCanvas runs
    el.style.transform = 'scale(2.25)';
    el.getBoundingClientRect = () => {
      const scaled = el.style.transform !== 'none';
      const w = scaled ? 1080 : 480;
      const h = scaled ? 1350 : 600;
      return { width: w, height: h, top: 0, left: 0, right: w, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };

    const scale = fitPosterToCanvas(el);
    expect(scale).toBe(2.25);
    expect(el.style.transform).toBe('scale(2.25)');
    expect(el.style.top).toBe('0px');
    expect(el.style.left).toBe('0px');
  });
});
