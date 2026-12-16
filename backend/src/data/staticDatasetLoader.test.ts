import fs from 'fs';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  clearStaticDatasetCacheForTests,
  getPokedexMetaIndex,
  getPvPokeGamemasterCache,
} from './staticDatasetLoader';

describe('staticDatasetLoader', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearStaticDatasetCacheForTests();
  });

  it('reads and parses pokedexMetaIndex.json only once across repeated calls', () => {
    clearStaticDatasetCacheForTests();
    const readSpy = vi.spyOn(fs, 'readFileSync');

    const first = getPokedexMetaIndex();
    const second = getPokedexMetaIndex();
    const third = getPokedexMetaIndex();

    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(Object.keys(first!).length).toBeGreaterThan(100);
  });

  it('reads and parses pvpoke_gamemaster_cache.json only once across repeated calls', () => {
    clearStaticDatasetCacheForTests();
    const readSpy = vi.spyOn(fs, 'readFileSync');

    const first = getPvPokeGamemasterCache();
    const second = getPvPokeGamemasterCache();

    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(Array.isArray(first?.pokemon)).toBe(true);
    expect((first?.pokemon || []).length).toBeGreaterThan(100);
  });
});
