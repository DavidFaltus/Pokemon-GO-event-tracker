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
});
