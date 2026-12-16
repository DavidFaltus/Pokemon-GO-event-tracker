import { describe, it, expect } from 'vitest';
import { getPokedexEntryBySlug } from '../data/pokedexCatalog';
import { buildPokedexDetailServerData } from './pokedexServerData';

describe('pokedexServerData', () => {
  it('computes compact server-side nav neighbors, evolution family, meta badges, PvP, counters, and editorial analysis', () => {
    const entry = getPokedexEntryBySlug('dragonite');
    expect(entry).toBeDefined();

    const data = buildPokedexDetailServerData(entry!, 'en');

    // Neighbors (#148 Dragonair -> #149 Dragonite -> #150 Mewtwo)
    expect(data.prevEntry?.dexId).toBe(148);
    expect(data.prevEntry?.slug).toBe('dragonair');
    expect(data.nextEntry?.dexId).toBe(150);
    expect(data.nextEntry?.slug).toBe('mewtwo');

    // Compact nav summaries omit heavy fields like moves/variants
    expect((data.prevEntry as any)?.variants).toBeUndefined();
    expect((data.nextEntry as any)?.quickMoves).toBeUndefined();

    // Evolution family includes Dratini -> Dragonair -> Dragonite
    expect(data.familyNodes.map((n) => n.dexId)).toContain(147);
    expect(data.familyNodes.map((n) => n.dexId)).toContain(148);
    expect(data.familyNodes.map((n) => n.dexId)).toContain(149);

    // Meta entry & PvP analysis & top raid counters populated
    expect(data.metaEntry?.slug).toBe('dragonite');
    expect(data.pvpGreatLeague).not.toBeNull();
    expect(data.pvpUltraLeague).not.toBeNull();
    expect(data.topCounters.length).toBeGreaterThan(0);
    expect(data.topCounters.length).toBeLessThanOrEqual(6);
    expect(data.topCounters[0].slug.length).toBeGreaterThan(0);
    expect(data.topCounters[0].bestChargedMoveName.length).toBeGreaterThan(0);

    // Editorial analysis populated for requested language
    expect(data.editorialReport.paragraphs.length).toBeGreaterThan(0);
    expect(data.editorialReport.faqs.length).toBeGreaterThan(0);
  });

  it('handles boundary dex entries without prevEntry', () => {
    const bulbasaur = getPokedexEntryBySlug('bulbasaur');
    expect(bulbasaur).toBeDefined();

    const data = buildPokedexDetailServerData(bulbasaur!, 'cs');
    expect(data.prevEntry).toBeNull();
    expect(data.nextEntry?.dexId).toBe(2);
  });
});
