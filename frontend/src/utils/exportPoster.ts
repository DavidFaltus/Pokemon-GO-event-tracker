import type { Language } from '../data/translations';

export type FontScriptProfile = 'latin' | 'cyrillic' | 'japanese';

const cachedFontCssByProfile = new Map<FontScriptProfile, string>();

export function resolveFontScriptProfile(lang?: Language, textSample?: string): FontScriptProfile {
  if (lang === 'ja' || (textSample && /[\u3040-\u30ff\u4e00-\u9faf]/.test(textSample))) {
    return 'japanese';
  }
  if (lang === 'ru' || (textSample && /[\u0400-\u04ff]/.test(textSample))) {
    return 'cyrillic';
  }
  return 'latin';
}

export function getGoogleFontsUrlForProfile(profile: FontScriptProfile): string {
  if (profile === 'japanese') {
    return 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700;800;900&family=Outfit:wght@400;600;700;800;900&family=Noto+Sans+JP:wght@500;700;800;900&display=swap';
  }
  if (profile === 'cyrillic') {
    return 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700;800;900&family=Outfit:wght@400;600;700;800;900&family=Noto+Sans:wght@500;700;800;900&display=swap';
  }
  return 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800;900&family=Outfit:wght@400;500;600;700;800;900&display=swap';
}

export function getExportFontFamilyStack(profile: FontScriptProfile): string {
  if (profile === 'japanese') {
    return "'Figtree', 'Noto Sans JP', 'Outfit', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  }
  if (profile === 'cyrillic') {
    return "'Figtree', 'Noto Sans', 'Outfit', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  }
  return "'Figtree', 'Outfit', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return typeof window !== 'undefined' ? window.btoa(binary) : Buffer.from(binary, 'binary').toString('base64');
}

/**
 * Fetches and caches the Google Fonts @font-face CSS for Outfit & Inter (plus Noto Sans
 * Cyrillic for `ru` or Noto Sans JP for `ja` when needed) with all font binaries inlined as
 * Base64 data URIs so they render cleanly inside SVG foreignObject exports without network errors.
 */
export async function getFontEmbedCSS(options?: { lang?: Language; textSample?: string }): Promise<string> {
  const profile = resolveFontScriptProfile(options?.lang, options?.textSample);
  const cached = cachedFontCssByProfile.get(profile);
  if (cached) return cached;

  try {
    const fontUrl = getGoogleFontsUrlForProfile(profile);
    const res = await fetch(fontUrl, { cache: 'force-cache' });
    if (!res.ok) return '';
    let cssText = await res.text();

    // Find all external font URLs: e.g. url(https://fonts.gstatic.com/s/outfit/v11/...)
    const matches = Array.from(cssText.matchAll(/url\((https:\/\/[^)]+)\)/g));

    if (matches.length > 0) {
      const inlinedReplacements = await Promise.all(
        matches.map(async ([fullMatch, url]) => {
          try {
            const fontRes = await fetch(url, { cache: 'force-cache' });
            if (!fontRes.ok) return { fullMatch, dataUrl: fullMatch };
            const buffer = await fontRes.arrayBuffer();
            const base64 = arrayBufferToBase64(buffer);
            const mime = url.includes('.woff2')
              ? 'font/woff2'
              : url.includes('.woff')
              ? 'font/woff'
              : 'font/truetype';
            return { fullMatch, dataUrl: `url(data:${mime};base64,${base64})` };
          } catch {
            return { fullMatch, dataUrl: fullMatch };
          }
        })
      );

      for (const { fullMatch, dataUrl } of inlinedReplacements) {
        cssText = cssText.split(fullMatch).join(dataUrl);
      }
    }

    cachedFontCssByProfile.set(profile, cssText);
    return cssText;
  } catch (e) {
    console.warn('Could not fetch and inline font CSS for export embedding:', e);
  }
  return '';
}

/**
 * Relaxes tight `overflow: hidden` clipping on single-line text elements whose text
 * ALREADY fits (to avoid 1-2px SVG foreignObject glyph-edge clipping in html-to-image),
 * while preserving `-webkit-line-clamp` and genuine ellipsis truncation so long Pokémon
 * or move names never bleed outside compact grid tiles.
 * Returns a restore function to undo the changes after export.
 */
export function disableTextClipping(node: HTMLElement): () => void {
  const saved: { el: HTMLElement; overflow: string; textOverflow: string }[] = [];
  const textElements = Array.from(
    node.querySelectorAll<HTMLElement>(
      'span, p, h1, h2, h3, h4, h5, h6, strong, em, .editable-text-wrapper, .editable-text-content'
    )
  );
  for (const el of textElements) {
    const cs = getComputedStyle(el);
    // Preserve multi-line clamp rules so titles/taglines/tasks never spill into adjacent sections
    const lineClamp = cs.getPropertyValue('-webkit-line-clamp') || cs.getPropertyValue('line-clamp');
    if (lineClamp && lineClamp !== 'none' && lineClamp !== '0') {
      continue;
    }
    if (cs.textOverflow === 'ellipsis' || cs.overflow === 'hidden') {
      // Only relax when the text actually fits inside its box; if it genuinely overflows,
      // keep truncation intact so it cannot overlap neighboring grid cards.
      const actuallyOverflows = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2;
      if (el.children.length <= 1 && !actuallyOverflows) {
        saved.push({
          el,
          overflow: el.style.overflow,
          textOverflow: el.style.textOverflow,
        });
        el.style.overflow = 'visible';
        el.style.textOverflow = 'unset';
      }
    }
  }
  return () => {
    for (const { el, overflow, textOverflow } of saved) {
      el.style.overflow = overflow;
      el.style.textOverflow = textOverflow;
    }
  };
}
