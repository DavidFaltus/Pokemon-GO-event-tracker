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
  '[data-slide-index]',
].join(', ');

function formatTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function waitForPosterElement(root: HTMLElement, timeoutMs = 6000): Promise<HTMLElement | null> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = root.querySelector<HTMLElement>(POSTER_ROOT_SELECTOR);
    if (found && found.getBoundingClientRect().width > 100) {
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
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [slideCount, setSlideCount] = useState<number>(1);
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

    setSummaryMode(resolvedSummaryMode);
    setSummaryRefDate(rawDate || formatTodayIso());
    setSummaryWeekNum(Number.isFinite(parsedWeek) && parsedWeek >= 1 && parsedWeek <= 5 ? parsedWeek : undefined);
    setLang(resolvedLang);
    setSlideIndex(Number.isFinite(rawSlide) && rawSlide >= 0 ? rawSlide : 0);
    setDayIndex(Number.isFinite(parsedDay) && parsedDay >= 1 ? parsedDay : null);
    setIsReady(false);
    document.documentElement.lang = resolvedLang;
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.classList.remove('light-mode');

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
          const detRes = await apiFetch(`/api/events/${encodeURIComponent(matched.eventID)}`);
          if (detRes.ok) {
            const detData = await detRes.json();
            if (detData && typeof detData === 'object') {
              details = detData;
            }
          }
        } catch {}

        if (!details) {
          try {
            const fbDetRes = await fetch('/fallback/event-details.json');
            if (fbDetRes.ok) {
              const fbDet = await fbDetRes.json();
              if (fbDet && fbDet[matched.eventID]) {
                details = fbDet[matched.eventID];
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
      if (summaryMode) {
        const attrCount = parseInt(mountedPoster.getAttribute('data-slide-count') || '1', 10);
        detectedSlideCount = Number.isFinite(attrCount) && attrCount >= 1 ? attrCount : 1;
      } else {
        // Switch to requested slide tab if multi-slide infographic renders slide buttons
        const slideBtns = stageRef.current.querySelectorAll<HTMLButtonElement>(SLIDE_TAB_SELECTOR);
        if (slideBtns.length > 0) {
          detectedSlideCount = slideBtns.length;
        }
        if (slideIndex > 0 && slideBtns.length > slideIndex) {
          slideBtns[slideIndex].click();
          await new Promise((r) => setTimeout(r, 250));
        }
      }

      if (cancelled || !stageRef.current) return;
      setSlideCount(detectedSlideCount);
      (window as any).__POGO_INFOGRAPHIC_SLIDE_COUNT__ = detectedSlideCount;

      // Wait for fonts & force eager image loading (PokemonCostumeArtwork defaults to loading="lazy")
      if ((document as any).fonts?.ready) {
        try {
          await (document as any).fonts.ready;
        } catch {}
      }

      const imgs = Array.from(stageRef.current.querySelectorAll('img'));
      imgs.forEach((img) => {
        img.loading = 'eager';
        img.decoding = 'sync';
      });
      await Promise.all(
        imgs.map((img) =>
          img.complete && img.naturalWidth > 0
            ? typeof img.decode === 'function'
              ? img.decode().catch(() => {})
              : Promise.resolve()
            : new Promise<void>((resolve) => {
                const timer = setTimeout(resolve, 3500);
                img.addEventListener(
                  'load',
                  () => {
                    clearTimeout(timer);
                    resolve();
                  },
                  { once: true }
                );
                img.addEventListener(
                  'error',
                  () => {
                    clearTimeout(timer);
                    resolve();
                  },
                  { once: true }
                );
              })
        )
      );

      if (cancelled || !stageRef.current) return;

      const poster = stageRef.current.querySelector<HTMLElement>(POSTER_ROOT_SELECTOR);
      if (poster) {
        poster.classList.add('is-exporting');
        // Measure unscaled dimensions before applying exact 1080x1350 scale from (0,0)
        poster.style.transform = 'none';
        poster.style.margin = '0';
        const rect = poster.getBoundingClientRect();
        if (rect.width > 100) {
          const scaleX = 1080 / rect.width;
          const scaleY = rect.height > 100 ? 1350 / rect.height : scaleX;
          const scale = Math.min(scaleX, scaleY);
          poster.style.position = 'fixed';
          poster.style.top = '0';
          poster.style.left = '0';
          poster.style.borderRadius = '0';
          poster.style.boxShadow = 'none';
          poster.style.transformOrigin = 'top left';
          poster.style.transform = `scale(${scale})`;
        }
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
      data-render-mode={summaryMode || 'event'}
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
            initialDayIndex={dayIndex}
            isAdmin={false}
          />
        )
      )}
    </div>
  );
};
