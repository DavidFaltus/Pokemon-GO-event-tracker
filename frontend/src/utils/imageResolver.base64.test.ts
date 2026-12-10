// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchImageAsBase64, isCorsFriendlyImageOrigin } from './imageResolver';
import {
  resolveFontScriptProfile,
  getGoogleFontsUrlForProfile,
  getExportFontFamilyStack,
} from './exportPoster';

describe('imageResolver — fetchImageAsBase64 CORS-first order', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('recognizes raw.githubusercontent.com as a CORS-friendly origin', () => {
    expect(
      isCorsFriendlyImageOrigin('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png')
    ).toBe(true);
    expect(isCorsFriendlyImageOrigin('https://example.com/sprite.png')).toBe(false);
    expect(isCorsFriendlyImageOrigin('/images/items/stardust.svg')).toBe(false);
  });

  it('attempts direct CORS fetch BEFORE /api/proxy-image for raw.githubusercontent.com sprites', async () => {
    const calledUrls: string[] = [];
    const pngBlob = new window.Blob(['fake-png-bytes'], { type: 'image/png' });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.startsWith('https://raw.githubusercontent.com/') && init?.mode === 'cors') {
        return { ok: true, status: 200, blob: async () => pngBlob } as Response;
      }
      return { ok: false, status: 500, blob: async () => new window.Blob([]) } as Response;
    }) as unknown as typeof fetch;

    const targetUrl = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png';
    const dataUrl = await fetchImageAsBase64(targetUrl);

    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(calledUrls).toHaveLength(1);
    expect(calledUrls[0]).toBe(targetUrl);
  });

  it('falls back to /api/proxy-image if direct CORS fetch fails for raw.githubusercontent.com', async () => {
    const calledUrls: string[] = [];
    const pngBlob = new window.Blob(['proxy-png-bytes'], { type: 'image/png' });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.startsWith('https://raw.githubusercontent.com/')) {
        throw new Error('CORS blocked');
      }
      if (url.includes('/api/proxy-image?url=')) {
        return { ok: true, status: 200, blob: async () => pngBlob } as Response;
      }
      return { ok: false, status: 500, blob: async () => new window.Blob([]) } as Response;
    }) as unknown as typeof fetch;

    const targetUrl = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/4.png';
    const dataUrl = await fetchImageAsBase64(targetUrl);

    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(calledUrls.length).toBeGreaterThanOrEqual(2);
    expect(calledUrls[0]).toBe(targetUrl);
    expect(calledUrls[1]).toContain('/api/proxy-image?url=');
  });
});

describe('exportPoster — script-aware font embedding', () => {
  it('selects lightweight latin fonts for cs/en and embeds Cyrillic/JP fonts for ru/ja', () => {
    expect(resolveFontScriptProfile('en', 'Winter Holiday')).toBe('latin');
    expect(resolveFontScriptProfile('cs', 'Zimní svátky')).toBe('latin');
    expect(resolveFontScriptProfile('ru', 'Зимние праздники')).toBe('cyrillic');
    expect(resolveFontScriptProfile('ja', 'ウィンターホリデー')).toBe('japanese');

    // Auto-detection from textSample even when lang is omitted
    expect(resolveFontScriptProfile(undefined, 'Активные бонусы')).toBe('cyrillic');
    expect(resolveFontScriptProfile(undefined, 'イベントボーナス')).toBe('japanese');

    expect(getGoogleFontsUrlForProfile('latin')).not.toContain('Noto+Sans');
    expect(getGoogleFontsUrlForProfile('cyrillic')).toContain('Noto+Sans:');
    expect(getGoogleFontsUrlForProfile('japanese')).toContain('Noto+Sans+JP');

    expect(getExportFontFamilyStack('japanese')).toContain('Noto Sans JP');
    expect(getExportFontFamilyStack('cyrillic')).toContain('Noto Sans');
  });
});
