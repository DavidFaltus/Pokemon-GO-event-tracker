'use client';

import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../config';
import type { Language } from '../data/translations';
import type { EventData } from './EventCard';
import { EventInfographicRouter } from './EventInfographicRouter';
import { MonthSummaryInfographic } from './MonthSummaryInfographic';
import { resolveSpecialEventDetails } from '../data/specialEvents';
import './RenderInfographicClient.css';

const VALID_LANGS: Language[] = ['en', 'ja', 'cs', 'ru'];

type RenderSummaryMode = 'weekly' | 'monthly' | null;

const POSTER_ROOT_SELECTOR = [
  '.ei-poster',
  '.cd-poster-container',
  '.spotlight-poster-container',
  '.raid-poster-container-4x5',
  '.max-poster-container',
  '.rocket-poster-container',
  '.ssi-poster',
  '.month-summary-poster',
  '.infographic-poster',
].join(', ');

const SLIDE_TAB_SELECTOR = [
  '.ei-part-btn[data-slide-index]',
  '.slide-tab-btn',
  '.ssi-tab-btn',
  '.carousel-slide-btn',
  '.infographic-slide-tab',
  'button[data-slide-index]',
].join(', ');

const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1350;

function waitWithTimeout(promise: Promise<unknown>, timeoutMs: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    promise.then(done, done);
  });
}

/**
 * Wait one paint tick with a strict timer fallback.
 * Under Chrome `--headless=new --virtual-time-budget`, `requestAnimationFrame`
 * often NEVER fires during virtual-time advancement, so awaiting bare rAF hangs
 * `finalize()` before poster scaling runs.
 */
function waitForLayoutSettle(fallbackMs = 40): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, fallbackMs);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(done);
    }
  });
}

/**
 * Measure the unscaled poster geometry and fit + center it cleanly into 1080x1350.
 * Always clears `transform` before measuring so CSS baseline `scale(2.25)` is NEVER double-counted.
 */
export function fitPosterToCanvas(poster: HTMLElement): number | null {
  poster.classList.add('is-exporting');
  // Clear transform & inline size overrides so measurement always reflects true unscaled layout
  poster.style.transform = 'none';
  poster.style.margin = '0';
  poster.style.width = '';
  poster.style.minWidth = '';
  poster.style.maxWidth = '';
  poster.style.height = '';
  poster.style.minHeight = '';
  poster.style.maxHeight = '';

  const rect = poster.getBoundingClientRect();
  const baseW = poster.offsetWidth || rect.width || 0;
  const baseH = poster.offsetHeight || rect.height || 0;
  if (baseW <= 100) {
    return null;
  }

  // scrollWidth/scrollHeight exclude CSS borders while offsetWidth/offsetHeight include them.
  // Compare scroll bounds against inner box (clientWidth/clientHeight) when live layout is present,
  // falling back to baseW/baseH in jsdom where clientWidth/clientHeight are 0.
  const innerW = poster.clientWidth || baseW;
  const innerH = poster.clientHeight || baseH;
  const overflowW = Math.max(0, (poster.scrollWidth || 0) - innerW);
  const overflowH = Math.max(0, (poster.scrollHeight || 0) - innerH);
  const actualW = overflowW > 2 ? Math.round(baseW + overflowW) : baseW;
  const actualH = overflowH > 2 ? Math.round(baseH + overflowH) : baseH;

  if (actualW > baseW + 1) {
    poster.style.width = `${actualW}px`;
    poster.style.minWidth = `${actualW}px`;
    poster.style.maxWidth = `${actualW}px`;
  }
  if (actualH > baseH + 1) {
    poster.style.height = `${actualH}px`;
    poster.style.minHeight = `${actualH}px`;
    poster.style.maxHeight = `${actualH}px`;
  }

  const scaleX = CANVAS_WIDTH / actualW;
  const scaleY = actualH > 100 ? CANVAS_HEIGHT / actualH : scaleX;
  const scale = Math.min(scaleX, scaleY);
  const scaledW = actualW * scale;
  const scaledH = actualH * scale;
  const offsetX = Math.max(0, Math.round((CANVAS_WIDTH - scaledW) / 2));
  const offsetY = Math.max(0, Math.round((CANVAS_HEIGHT - scaledH) / 2));

  poster.style.position = 'fixed';
  poster.style.top = `${offsetY}px`;
  poster.style.left = `${offsetX}px`;
  poster.style.borderRadius = '0';
  poster.style.boxShadow = 'none';
  poster.style.transformOrigin = 'top left';
  poster.style.transform = `scale(${scale})`;

  return scale;
}

function formatTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hasEventDetailFields(obj: any): boolean {
  if (!obj || typeof obj !== 'object') return false;
  return Boolean(
    (Array.isArray(obj.bonuses) && obj.bonuses.length > 0) ||
    (Array.isArray(obj.spawns) && obj.spawns.length > 0) ||
    (Array.isArray(obj.raids) && obj.raids.length > 0) ||
    (Array.isArray(obj.eggs) && obj.eggs.length > 0) ||
    (Array.isArray(obj.research) && obj.research.length > 0) ||
    (Array.isArray(obj.debuts) && obj.debuts.length > 0) ||
    (Array.isArray(obj.featuredAttacks) && obj.featuredAttacks.length > 0) ||
    (Array.isArray(obj.daySchedules) && obj.daySchedules.length > 0) ||
    obj.highlights ||
    obj.goPass ||
    obj.paidTicket ||
    obj.shortTagline
  );
}

async function waitForPosterElement(root: HTMLElement, timeoutMs = 6000): Promise<HTMLElement | null> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = root.querySelector<HTMLElement>(POSTER_ROOT_SELECTOR);
    if (found && (found.offsetWidth > 100 || found.getBoundingClientRect().width > 100)) {
      return found;
    }
    await new Promise((r) => setTimeout(r, 60));
  }
  return root.querySelector<HTMLElement>(POSTER_ROOT_SELECTOR);
}

export const RenderInfographicClient: React.FC = () => {
  const [event, setEvent] = useState<EventData | null>(null);
  const [allEvents, setAllEvents] = useState<EventData[]>([]);
  const [specialDetails, setSpecialDetails] = useState<any>(null);
  const [summaryMode, setSummaryMode] = useState<RenderSummaryMode>(null);
  const [summaryRefDate, setSummaryRefDate] = useState<string | null>(null);
  const [summaryWeekNum, setSummaryWeekNum] = useState<number | undefined>(undefined);
  const [summaryDataLoaded, setSummaryDataLoaded] = useState<boolean>(false);
  const [lang, setLang] = useState<Language>('en');
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [resolvedSlideIndex, setResolvedSlideIndex] = useState<number>(0);
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [bossIndex, setBossIndex] = useState<number | null>(null);
  const [slideCount, setSlideCount] = useState<number>(1);
  const [renderScale, setRenderScale] = useState<number>(2.25);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const rawMode = (params.get('mode') || '').trim().toLowerCase();
    const resolvedSummaryMode: RenderSummaryMode =
      rawMode === 'weekly' || rawMode === 'monthly' ? rawMode : null;
    const rawDate = (params.get('date') || params.get('month') || '').trim();
    const rawWeek = params.get('week');
    const parsedWeek = rawWeek ? parseInt(rawWeek, 10) : NaN;
    const eventSlug = (params.get('event') || '').trim();
    const rawLang = (params.get('lang') || 'en').trim().toLowerCase() as Language;
    const resolvedLang: Language = VALID_LANGS.includes(rawLang) ? rawLang : 'en';
    const rawSlide = parseInt(params.get('slide') || '0', 10);
    const rawDay = params.get('day');
    const parsedDay = rawDay ? parseInt(rawDay, 10) : NaN;
    const rawBoss = params.get('boss');
    const parsedBoss = rawBoss !== null && rawBoss !== '' ? parseInt(rawBoss, 10) : NaN;

    setSummaryMode(resolvedSummaryMode);
    setSummaryRefDate(rawDate || formatTodayIso());
    setSummaryWeekNum(Number.isFinite(parsedWeek) && parsedWeek >= 1 && parsedWeek <= 5 ? parsedWeek : undefined);
    setLang(resolvedLang);
    setSlideIndex(Number.isFinite(rawSlide) && rawSlide >= 0 ? rawSlide : 0);
    setDayIndex(Number.isFinite(parsedDay) && parsedDay >= 1 ? parsedDay : null);
    setBossIndex(Number.isFinite(parsedBoss) && parsedBoss >= 0 ? parsedBoss : null);
    setIsReady(false);
    document.documentElement.lang = resolvedLang;
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.classList.remove('light-mode');

    // Ensure Japanese font stylesheet is loaded when rendering lang=ja infographics (prevents CJK tofu boxes in headless Linux Chrome)
    if (resolvedLang === 'ja' && !document.getElementById('pogo-noto-sans-jp')) {
      const link = document.createElement('link');
      link.id = 'pogo-noto-sans-jp';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@500;700;900&display=block';
      document.head.appendChild(link);
    }

    const loadData = async () => {
      try {
        let eventsList: EventData[] = [];
        try {
          const res = await apiFetch('/api/events');
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) eventsList = data;
          }
        } catch {}

        if (eventsList.length === 0) {
          const fbRes = await fetch('/fallback/events.json');
          if (fbRes.ok) {
            const fbData = await fbRes.json();
            if (Array.isArray(fbData)) eventsList = fbData;
          }
        }

        if (resolvedSummaryMode) {
          if (!active) return;
          setAllEvents(eventsList);
          setSummaryDataLoaded(true);
          return;
        }

        const matched = eventSlug
          ? eventsList.find((e) => e.eventID === eventSlug)
          : eventsList[0];

        if (!matched) {
          if (active) setError(`Event "${eventSlug || 'default'}" not found`);
          return;
        }

        let details: any = resolveSpecialEventDetails(matched.eventID, matched.name) || null;
        try {
          let detailsApiPath = `/api/events/${encodeURIComponent(matched.eventID)}/details?link=${encodeURIComponent(matched.link || '')}`;
          if (matched.name) {
            detailsApiPath += `&name=${encodeURIComponent(matched.name)}`;
          }
          const detRes = await apiFetch(detailsApiPath);
          if (detRes.ok) {
            const detData = await detRes.json();
            const resolvedDetails = detData?.details || detData;
            if (hasEventDetailFields(resolvedDetails)) {
              details = resolvedDetails;
            }
          }
        } catch {}

        if (!details) {
          try {
            const fbDetRes = await fetch('/fallback/event-details.json');
            if (fbDetRes.ok) {
              const fbDet = await fbDetRes.json();
              const fbEntry = fbDet && fbDet[matched.eventID];
              const resolvedFb = fbEntry?.details || fbEntry;
              if (hasEventDetailFields(resolvedFb)) {
                details = resolvedFb;
              }
            }
          } catch {}
        }

        if (!active) return;
        setAllEvents(eventsList);
        setEvent(matched);
        setSpecialDetails(details);
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed loading infographic data');
      }
    };

    void loadData();
    return () => {
      active = false;
    };
  }, []);

  const canFinalize = summaryMode ? summaryDataLoaded : Boolean(event);

  // Once rendered, wait for dynamic chunk mount, switch to requested slide, eagerly load images,
  // scale the poster cleanly to fill 1080x1350 from (0,0), and signal readiness
  useEffect(() => {
    if (!canFinalize) return;
    let cancelled = false;
    setIsReady(false);
    (window as any).__POGO_INFOGRAPHIC_READY__ = false;

    const finalize = async () => {
      if (!stageRef.current) return;
      const mountedPoster = await waitForPosterElement(stageRef.current);
      if (cancelled || !stageRef.current || !mountedPoster) {
        if (!cancelled) {
          setIsReady(true);
          (window as any).__POGO_INFOGRAPHIC_READY__ = true;
        }
        return;
      }

      let detectedSlideCount = 1;
      let activeSlideIdx = 0;
      const isSelfPaginatedPoster =
        Boolean(summaryMode) ||
        (mountedPoster.classList.contains('raid-poster-container-4x5') &&
          mountedPoster.hasAttribute('data-slide-count'));

      if (isSelfPaginatedPoster) {
        const attrCount = parseInt(mountedPoster.getAttribute('data-slide-count') || '1', 10);
        detectedSlideCount = Number.isFinite(attrCount) && attrCount >= 1 ? attrCount : 1;
        const attrIndex = parseInt(mountedPoster.getAttribute('data-slide-index') || '', 10);
        activeSlideIdx =
          Number.isFinite(attrIndex) && attrIndex >= 0
            ? Math.min(attrIndex, detectedSlideCount - 1)
            : Math.min(slideIndex, detectedSlideCount - 1);
      } else {
        // Switch to requested slide tab if multi-slide infographic renders interactive slide buttons.
        // Exclude poster root elements (e.g. .ei-poster / .ssi-poster) which also carry data-slide-index.
        const slideBtns = Array.from(
          stageRef.current.querySelectorAll<HTMLButtonElement>(SLIDE_TAB_SELECTOR)
        ).filter((el) => !el.matches(POSTER_ROOT_SELECTOR));
        if (slideBtns.length > 0) {
          detectedSlideCount = slideBtns.length;
        } else {
          const attrCount = parseInt(mountedPoster.getAttribute('data-slide-count') || '1', 10);
          detectedSlideCount = Number.isFinite(attrCount) && attrCount >= 1 ? attrCount : 1;
        }
        activeSlideIdx = Math.max(0, Math.min(slideIndex, detectedSlideCount - 1));
        if (slideBtns.length > activeSlideIdx && !slideBtns[activeSlideIdx].classList.contains('active')) {
          slideBtns[activeSlideIdx].click();
          await new Promise((r) => setTimeout(r, 150));
        }
      }

      if (cancelled || !stageRef.current) return;
      setSlideCount(detectedSlideCount);
      setResolvedSlideIndex(activeSlideIdx);
      (window as any).__POGO_INFOGRAPHIC_SLIDE_COUNT__ = detectedSlideCount;
      (window as any).__POGO_INFOGRAPHIC_SLIDE_INDEX__ = activeSlideIdx;

      // Apply immediate auto-fit right after slide mount/switch so the poster is full-bleed
      // even before external images finish decoding.
      const initialPoster = stageRef.current.querySelector<HTMLElement>(POSTER_ROOT_SELECTOR);
      if (initialPoster) {
        const initialScale = fitPosterToCanvas(initialPoster);
        if (initialScale !== null) setRenderScale(initialScale);
      }

      // Wait for fonts & force eager image loading (PokemonCostumeArtwork defaults to loading="lazy")
      if ((document as any).fonts?.ready) {
        try {
          await waitWithTimeout(Promise.resolve((document as any).fonts.ready), lang === 'ja' ? 3000 : 1500);
        } catch {}
      }

      if (cancelled || !stageRef.current) return;

      const imgs = Array.from(stageRef.current.querySelectorAll('img'));
      imgs.forEach((img) => {
        img.loading = 'eager';
        img.decoding = 'sync';
      });
      await waitWithTimeout(
        Promise.all(
          imgs.map((img) => {
            if (img.complete) {
              if (img.naturalWidth > 0 && typeof img.decode === 'function') {
                return waitWithTimeout(img.decode().catch(() => {}), 500);
              }
              // Already finished (loaded or broken with naturalWidth === 0): never stall waiting for dead events
              return Promise.resolve();
            }
            return new Promise<void>((resolve) => {
              const timer = setTimeout(resolve, 2200);
              const done = () => {
                clearTimeout(timer);
                resolve();
              };
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            });
          })
        ),
        3000
      );

      if (cancelled || !stageRef.current) return;

      // Allow layout to settle after fonts & images decode (timer-bounded so headless virtual-time never hangs on rAF)
      await waitForLayoutSettle(40);

      if (cancelled || !stageRef.current) return;

      const poster = stageRef.current.querySelector<HTMLElement>(POSTER_ROOT_SELECTOR);
      if (poster) {
        const finalScale = fitPosterToCanvas(poster);
        if (finalScale !== null) setRenderScale(finalScale);
      }

      setIsReady(true);
      (window as any).__POGO_INFOGRAPHIC_READY__ = true;
    };

    void finalize();
    return () => {
      cancelled = true;
    };
  }, [canFinalize, event, summaryMode, summaryRefDate, slideIndex, dayIndex]);

  if (error) {
    return (
      <div className="render-infographic-error" data-ready="true" data-error="true">
        <h1>Render Error</h1>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div
      className="render-infographic-canvas"
      ref={stageRef}
      data-ready={isReady ? 'true' : 'false'}
      data-slide-count={slideCount}
      data-slide-index={resolvedSlideIndex}
      data-render-mode={summaryMode || 'event'}
      data-render-scale={renderScale}
    >
      {summaryMode && summaryDataLoaded ? (
        <MonthSummaryInfographic
          events={allEvents}
          lang={lang}
          initialMode={summaryMode}
          referenceDate={summaryRefDate || undefined}
          initialWeekNum={summaryWeekNum}
          initialSlideIndex={slideIndex}
          renderMode={true}
          showCaption={false}
          isAdmin={false}
        />
      ) : (
        event && (
          <EventInfographicRouter
            event={event}
            lang={lang}
            specialDetails={specialDetails}
            events={allEvents}
            showRaidTabs={true}
            renderMode={true}
            initialSlideIndex={slideIndex}
            initialBossIndex={bossIndex}
            initialDayIndex={dayIndex}
            isAdmin={false}
          />
        )
      )}
    </div>
  );
};
