import { describe, it, expect } from 'vitest';
import {
  resolveSpecialEventDetails,
  getWildcardSpecialEventDetails,
  getExactSpecialEventDetails,
  type SpecialEventDetails,
} from './specialEvents';

describe('specialEvents data precedence & fallback safety', () => {
  it('prefers live/SSG event details over GO Pass wildcard fallback', () => {
    const liveDetails: SpecialEventDetails = {
      eventID: 'go-pass-december-2026',
      bonuses: [
        {
          text: { cs: '2× poškození v raidech', en: '2× raid damage', ja: 'レイドダメージ2倍', ru: '2× урон в рейдах' },
          icon: '⚡',
        },
      ],
      spawns: [{ name: 'Kyurem', image: '/images/items/poke-ball.svg', isShinyAvailable: true }],
    };

    const resolved = resolveSpecialEventDetails('go-pass-december-2026', 'GO Pass: December', liveDetails);
    expect(resolved).toBe(liveDetails);
    expect(resolved?.bonuses?.[0].text.en).toBe('2× raid damage');
    expect(resolved?.spawns?.[0].name).toBe('Kyurem');
  });

  it('prefers live/SSG event details over go-fest, rocket, anniversary, and community-day wildcards', () => {
    const cases = [
      { id: 'go-fest-2027-global', name: 'Pokémon GO Fest 2027: Global' },
      { id: 'rocket-takeover-2027', name: 'Team GO Rocket Taken Over' },
      { id: '11th-anniversary-2027', name: '11th Anniversary Event' },
      { id: 'community-day-jan-2027', name: 'Pikachu Community Day' },
    ];

    for (const c of cases) {
      const live: SpecialEventDetails = {
        eventID: c.id,
        bonuses: [{ text: { cs: 'Živý bonus', en: 'Live Backend Bonus' }, icon: '✨' }],
      };
      const resolved = resolveSpecialEventDetails(c.id, c.name, live);
      expect(resolved?.bonuses).toHaveLength(1);
      expect(resolved?.bonuses?.[0].text.en).toBe('Live Backend Bonus');
    }
  });

  it('falls back to wildcard details ONLY when neither live nor exact-ID details exist', () => {
    const wildcard = resolveSpecialEventDetails('go-pass-future-2027', 'GO Pass: Future', null);
    expect(wildcard).not.toBeNull();
    expect(wildcard?.bonuses?.length).toBeGreaterThan(0);

    // Ensure stale "Lugia in June" / "Lugia v červnu" copy is gone
    const serialized = JSON.stringify(wildcard);
    expect(serialized).not.toMatch(/Lugia in June/i);
    expect(serialized).not.toMatch(/Lugia v červnu/i);
  });

  it('merges exact-ID curated entries with live details so live populated arrays win and curated fields fill gaps', () => {
    const exact = getExactSpecialEventDetails('pokemon-go-fest-2026-global');
    expect(exact).not.toBeNull();

    const live: SpecialEventDetails = {
      eventID: 'pokemon-go-fest-2026-global',
      bonuses: [{ text: { cs: 'Aktualizovaný bonus', en: 'Updated Live Bonus' }, icon: '🎁' }],
      spawns: [], // empty -> should preserve curated spawns
    };

    const resolved = resolveSpecialEventDetails('pokemon-go-fest-2026-global', 'GO Fest 2026', live);
    expect(resolved?.bonuses?.[0].text.en).toBe('Updated Live Bonus');
    expect(resolved?.spawns?.length).toBeGreaterThan(0);
    expect(resolved?.eggs?.length).toBeGreaterThan(0);
  });

  it('provides 4-language (cs/en/ja/ru) text on GO Pass wildcard fallback', () => {
    const wp = getWildcardSpecialEventDetails('go-pass-2027', 'GO Pass');
    expect(wp?.bonuses?.[0].text.cs).toBeTruthy();
    expect(wp?.bonuses?.[0].text.en).toBeTruthy();
    expect(wp?.bonuses?.[0].text.ja).toBeTruthy();
    expect(wp?.bonuses?.[0].text.ru).toBeTruthy();
  });
});
