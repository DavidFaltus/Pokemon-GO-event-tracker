import { describe, it, expect } from 'vitest';
import { resolveInfographicArchetype } from './EventInfographicRouter';
import { getLocalizedText } from './EventCard';

describe('EventInfographicRouter — resolveInfographicArchetype', () => {
  it('routes standard single-archetype events to their dedicated infographics', () => {
    expect(resolveInfographicArchetype({ eventID: 'sh-1', eventType: 'pokemon-spotlight-hour', name: 'Starly Spotlight Hour' })).toBe('spotlight');
    expect(resolveInfographicArchetype({ eventID: 'cd-single', eventType: 'community-day', name: 'Frigibax Community Day' })).toBe('community-day');
    expect(resolveInfographicArchetype({ eventID: 'cd-dec', eventType: 'community-day', name: 'December Community Day 2026' })).toBe('special-event');
    expect(
      resolveInfographicArchetype(
        { eventID: 'cd-multi', eventType: 'community-day', name: 'Community Day Recap', start: '2026-12-12T14:00:00.000', end: '2026-12-13T17:00:00.000' }
      )
    ).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'r-1', eventType: 'raid-battles', name: 'Shadow Dialga in 5-Star Raids' })).toBe('raid');
    expect(resolveInfographicArchetype({ eventID: 'rh-1', eventType: 'raid-hour', name: 'Latios Raid Hour' })).toBe('raid');
    expect(resolveInfographicArchetype({ eventID: 'rd-1', eventType: 'raid-day', name: 'Clone Special Raid Day' })).toBe('raid');
    expect(resolveInfographicArchetype({ eventID: 'rk-1', eventType: 'rocket-takeover', name: 'Team GO Rocket Takeover' })).toBe('rocket');
    expect(resolveInfographicArchetype({ eventID: 'rk-2', eventType: 'event', name: 'Flying Taxi: Taken Over' })).toBe('rocket');
    expect(resolveInfographicArchetype({ eventID: 'mm-1', eventType: 'max-mondays', name: 'Beldum during Max Monday' })).toBe('max');
    expect(resolveInfographicArchetype({ eventID: 'mb-1', eventType: 'max-battles', name: 'Gigantamax Snorlax Max Battle Day' })).toBe('max');
  });

  it('routes season, go-pass, and ticket-event to season-gopass', () => {
    expect(resolveInfographicArchetype({ eventID: 's-1', eventType: 'season', name: 'Season: Daydream Destinations' })).toBe('season-gopass');
    expect(resolveInfographicArchetype({ eventID: 'gp-1', eventType: 'go-pass', name: 'GO Pass: December' })).toBe('season-gopass');
    expect(resolveInfographicArchetype({ eventID: 'tk-1', eventType: 'ticket-event', name: 'Monthly Bonus Ticket' })).toBe('season-gopass');
  });

  it('NEVER routes hatch-day or research-day to community-day, and keeps special/festival events on special-event', () => {
    expect(resolveInfographicArchetype({ eventID: 'hd-1', eventType: 'hatch-day', name: 'Chingling Hatch Day' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'rd-2', eventType: 'research-day', name: 'Beldum Research Day' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'res-1', eventType: 'research', name: 'Chingling Hatch Day' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'ev-1', eventType: 'event', name: 'Winter Holiday' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'tour-1', eventType: 'pokemon-go-tour', name: 'Pokémon GO Tour: Alola – Global' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'fest-1', eventType: 'go-fest', name: 'Pokémon GO Fest 2026: Global' })).toBe('special-event');
    // Ensure bare "max" inside unrelated title does not false-match max battles
    expect(resolveInfographicArchetype({ eventID: 'ev-max', eventType: 'event', name: 'Maximize Your Stardust Weekend' })).toBe('special-event');
    // Explicit festival/special types never get hijacked by "Raid", "Max", "Rocket", or "Season" in title
    expect(resolveInfographicArchetype({ eventID: 'fest-raid', eventType: 'go-fest', name: 'Pokémon GO Fest 2026: Raid Finale' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'wa-max', eventType: 'wild-area', name: 'Wild Area: Max Battle Finale' })).toBe('special-event');
    expect(resolveInfographicArchetype({ eventID: 'hd-max', eventType: 'hatch-day', name: 'Dynamax Hatch Day' })).toBe('special-event');
    // Incidental "Season" in a regular event title does not false-match season-gopass
    expect(resolveInfographicArchetype({ eventID: 'ev-season', eventType: 'event', name: 'Holiday Season Celebration' })).toBe('special-event');
    // Multi-day Community Day via extraData.daySchedules routes to special-event
    expect(
      resolveInfographicArchetype({
        eventID: 'cd-extra-days',
        eventType: 'community-day',
        name: 'Community Day Weekend',
        extraData: { daySchedules: [{ dayIndex: 1 }, { dayIndex: 2 }] },
      })
    ).toBe('special-event');
  });
});

describe('EventCard — getLocalizedText 4-language support', () => {
  it('resolves cs, en, ja, and ru strings properly', () => {
    const val = {
      cs: 'Český text',
      en: 'English text',
      ja: '日本語テキスト',
      ru: 'Русский текст',
    };
    expect(getLocalizedText(val, 'cs')).toBe('Český text');
    expect(getLocalizedText(val, 'en')).toBe('English text');
    expect(getLocalizedText(val, 'ja')).toBe('日本語テキスト');
    expect(getLocalizedText(val, 'ru')).toBe('Русский текст');
  });

  it('falls back cleanly when target language is missing', () => {
    expect(getLocalizedText({ en: 'Fallback EN', cs: 'Fallback CS' }, 'ru')).toBe('Fallback EN');
    expect(getLocalizedText('Plain string', 'ru')).toBe('Plain string');
    expect(getLocalizedText(null, 'ru')).toBe('');
  });
});
