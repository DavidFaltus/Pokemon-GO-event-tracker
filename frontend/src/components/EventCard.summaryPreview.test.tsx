// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { EventCard, type EventData } from './EventCard';

describe('EventCard collapsed summaryPreview visuals', () => {
  afterEach(() => cleanup());

  it('renders 2–3 featured Pokémon miniature cluster, regional scope badge, and compact bonus pills on collapsed special event cards', () => {
    const specialEvent: EventData = {
      eventID: 'pikachus-indonesia-journey-2026',
      name: "Pikachu's Indonesia Journey: 2026",
      eventType: 'event',
      heading: 'Event',
      link: 'https://pokemongo.com/en/news/pikachus-indonesia-journey-2026',
      image: '/images/banners/special-event.svg',
      start: '2026-12-10T10:00:00Z',
      end: '2026-12-12T20:00:00Z',
      extraData: {
        summaryPreview: {
          featuredPokemon: [
            { name: 'Pikachu', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
            { name: 'Eevee', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
          ],
          topBonuses: [
            {
              valueBadge: '3×',
              iconAsset: '/images/items/rare-candy.svg',
              shortLabel: { cs: 'Candy', en: 'Catch Candy', ja: 'アメ', ru: 'Конфеты' },
            },
            {
              valueBadge: '2h',
              iconAsset: '/images/items/lure-module.svg',
              shortLabel: { cs: 'Lure', en: 'Lures', ja: 'ルアー', ru: 'Приманки' },
            },
          ],
          scopeType: 'regional',
          summaryArchetype: 'festival',
        },
      },
    };

    const { container } = render(<EventCard event={specialEvent} lang="en" />);

    expect(container.querySelector('.event-preview-cluster')).not.toBeNull();
    expect(container.querySelectorAll('.event-preview-mon').length).toBe(2);
    expect(screen.getByText(/Regional/i)).toBeInTheDocument();
    expect(screen.getByText('3×')).toBeInTheDocument();
    expect(screen.getByText('Catch Candy')).toBeInTheDocument();
    expect(screen.getByText('2h')).toBeInTheDocument();
  });

  it('renders featuredPokemon preview cluster and per-day window pills on multi-day Community Day cards instead of blank fallback', () => {
    const decemberCd: EventData = {
      eventID: 'community-day-december-2026',
      name: 'December Community Day 2026',
      eventType: 'community-day',
      heading: 'Community Day',
      link: 'https://pokemongo.com/en/news/community-day-december-2026',
      image: '/images/banners/community-day.svg',
      start: '2026-12-12T14:00:00.000',
      end: '2026-12-13T17:00:00.000',
      extraData: {
        summaryPreview: {
          featuredPokemon: [
            { name: 'Tinkatink', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
            { name: 'Gible', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
            { name: 'Deino', image: '/images/items/poke-ball.svg', isShinyAvailable: true },
          ],
          topBonuses: [
            {
              valueBadge: '2×',
              iconAsset: '/images/items/stardust.svg',
              shortLabel: { cs: 'Stardust', en: 'Catch Stardust', ja: 'すな', ru: 'Пыль' },
              tier: 'free',
            },
          ],
          daySummaries: [
            {
              dayIndex: 1,
              date: '2026-12-12',
              startTime: '14:00',
              endTime: '17:00',
              label: { cs: 'Den 1 (So 12. 12.)', en: 'Day 1 (Sat Dec 12)' },
              featuredPokemon: [{ name: 'Tinkatink', image: '/images/items/poke-ball.svg', isShinyAvailable: true }],
            },
            {
              dayIndex: 2,
              date: '2026-12-13',
              startTime: '14:00',
              endTime: '17:00',
              label: { cs: 'Den 2 (Ne 13. 12.)', en: 'Day 2 (Sun Dec 13)' },
              featuredPokemon: [{ name: 'Gible', image: '/images/items/poke-ball.svg', isShinyAvailable: true }],
            },
          ],
          summaryArchetype: 'festival',
        },
      },
    };

    const { container } = render(<EventCard event={decemberCd} lang="cs" />);
    expect(container.querySelector('.event-preview-cluster')).not.toBeNull();
    expect(container.querySelectorAll('.event-preview-mon').length).toBe(3);
    expect(container.querySelectorAll('.event-card-day-pill').length).toBe(2);
    expect(screen.getByText(/Den 1 \(So 12\. 12\.\) 14:00–17:00/)).toBeInTheDocument();
    expect(screen.getByText(/Den 2 \(Ne 13\. 12\.\) 14:00–17:00/)).toBeInTheDocument();
  });
});
