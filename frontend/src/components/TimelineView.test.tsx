// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { TimelineView } from './TimelineView';
import type { EventData } from './EventCard';

const pad2 = (n: number) => String(n).padStart(2, '0');

function buildLocalIso(date: Date, hour: number, minute: number = 0): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(hour)}:${pad2(minute)}:00.000`;
}

describe('TimelineView M2/L2 calendar structure & localization', () => {
  afterEach(() => cleanup());

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const multiEndDay = Math.min(daysInMonth, Math.max(3, now.getDate() + 2));
  const multiStartDay = Math.max(1, multiEndDay - 2);
  const multiStart = new Date(now.getFullYear(), now.getMonth(), multiStartDay);
  const multiEnd = new Date(now.getFullYear(), now.getMonth(), multiEndDay);

  const sampleEvents: EventData[] = [
    {
      eventID: 'lugia-raid-hour-test',
      name: 'Raid Hour: Lugia',
      eventType: 'raid-hour',
      heading: 'Raid Hour',
      link: 'https://pokemongo.com/en/news',
      image: '/images/banners/raid-hour.svg',
      start: buildLocalIso(now, 17, 0),
      end: buildLocalIso(now, 18, 0),
    },
    {
      eventID: 'shadow-dialga-raids-test',
      name: 'Shadow Dialga in Shadow Raids',
      eventType: 'raid-battles',
      heading: 'Raid Battles',
      link: 'https://pokemongo.com/en/news',
      image: '/images/banners/rocket.svg',
      start: buildLocalIso(multiStart, 10, 0),
      end: buildLocalIso(multiEnd, 20, 0),
    },
  ];

  it.each([
    ['cs', 'dnes'],
    ['en', 'today'],
    ['ja', '今日'],
    ['ru', 'сегодня'],
  ] as const)('renders today cell with localized "%s" marker and 5 legend swatches', (lang, expectedTodayWord) => {
    const { container } = render(<TimelineView events={sampleEvents} lang={lang} />);

    const todayCell = container.querySelector('.calendar-day-cell.today');
    expect(todayCell).not.toBeNull();
    expect(todayCell?.textContent).toContain(`${now.getDate()} · ${expectedTodayWord}`);

    expect(container.querySelectorAll('.calendar-legend-swatch').length).toBe(5);
    expect(container.querySelector('.calendar-multi-bar.shadow-raid')).not.toBeNull();
    expect(container.querySelector('.calendar-short-event.raid-hour')).not.toBeNull();
  });

  it('opens and closes event details modal when clicking a short event tile', () => {
    const { container } = render(<TimelineView events={sampleEvents} lang="cs" />);
    const tile = container.querySelector('.calendar-short-event.raid-hour') as HTMLElement;
    expect(tile).not.toBeNull();

    fireEvent.click(tile);
    expect(container.querySelector('.calendar-modal-overlay')).not.toBeNull();

    const closeBtn = screen.getByLabelText('Zavřít');
    fireEvent.click(closeBtn);
    expect(container.querySelector('.calendar-modal-overlay')).toBeNull();
  });
});
