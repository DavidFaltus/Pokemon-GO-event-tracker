import { describe, it, expect } from 'vitest';
import { formatEventDateRange } from './infographicFormatters';

describe('formatEventDateRange (4-language support)', () => {
  // Local-time Date constructors avoid timezone drift in CI/local runs
  const singleStart = new Date(2026, 11, 10, 18, 0); // Thu, 10 Dec 2026 18:00
  const singleEnd = new Date(2026, 11, 10, 19, 0);   // Thu, 10 Dec 2026 19:00

  const multiSameMonthStart = new Date(2026, 11, 10, 10, 0);
  const multiSameMonthEnd = new Date(2026, 11, 15, 20, 0);

  const multiCrossMonthStart = new Date(2026, 10, 28, 10, 0); // Nov 28
  const multiCrossMonthEnd = new Date(2026, 11, 3, 20, 0);    // Dec 3

  it('formats Czech (cs) with Czech month/weekday and 24h time', () => {
    const single = formatEventDateRange(singleStart, singleEnd, 'cs');
    expect(single.isMultiDay).toBe(false);
    expect(single.dateStr).toBe('Čt, 10 pro 2026');
    expect(single.timeStr).toBe('18:00 – 19:00');

    const multi = formatEventDateRange(multiSameMonthStart, multiSameMonthEnd, 'cs');
    expect(multi.isMultiDay).toBe(true);
    expect(multi.dateStr).toBe('10 – 15 pro 2026');
  });

  it('formats English (en) with English month/weekday and 12h AM/PM time', () => {
    const single = formatEventDateRange(singleStart, singleEnd, 'en');
    expect(single.isMultiDay).toBe(false);
    expect(single.dateStr).toBe('Thu, 10 Dec 2026');
    expect(single.timeStr).toBe('6:00 PM – 7:00 PM');

    const cross = formatEventDateRange(multiCrossMonthStart, multiCrossMonthEnd, 'en');
    expect(cross.dateStr).toBe('28 Nov – 3 Dec 2026');
  });

  it('formats Japanese (ja) with Japanese date notation and 24h time', () => {
    const single = formatEventDateRange(singleStart, singleEnd, 'ja');
    expect(single.isMultiDay).toBe(false);
    expect(single.dateStr).toBe('2026年12月10日 (木)');
    expect(single.timeStr).toBe('18:00 – 19:00');

    const multi = formatEventDateRange(multiSameMonthStart, multiSameMonthEnd, 'ja');
    expect(multi.dateStr).toBe('2026年12月10日 – 15日');

    const cross = formatEventDateRange(multiCrossMonthStart, multiCrossMonthEnd, 'ja');
    expect(cross.dateStr).toBe('2026年11月28日 – 12月3日');
  });

  it('formats Russian (ru) with Russian month/weekday and 24h time', () => {
    const single = formatEventDateRange(singleStart, singleEnd, 'ru');
    expect(single.isMultiDay).toBe(false);
    expect(single.dateStr).toBe('Чт, 10 дек 2026');
    expect(single.timeStr).toBe('18:00 – 19:00');

    const multi = formatEventDateRange(multiSameMonthStart, multiSameMonthEnd, 'ru');
    expect(multi.dateStr).toBe('10 – 15 дек 2026');

    const cross = formatEventDateRange(multiCrossMonthStart, multiCrossMonthEnd, 'ru');
    expect(cross.dateStr).toBe('28 ноя – 3 дек 2026');
  });

  it('handles invalid or missing dates gracefully without producing NaN or undefined', () => {
    const invalidBoth = formatEventDateRange('not-a-date', 'also-bad', 'en');
    expect(invalidBoth.dateStr).toBe('');
    expect(invalidBoth.timeStr).toBe('');
    expect(invalidBoth.isMultiDay).toBe(false);

    const missingEnd = formatEventDateRange(singleStart, '', 'cs');
    expect(missingEnd.isMultiDay).toBe(false);
    expect(missingEnd.dateStr).toBe('Čt, 10 pro 2026');
    expect(missingEnd.timeStr).toBe('18:00 – 18:00');
  });
});
