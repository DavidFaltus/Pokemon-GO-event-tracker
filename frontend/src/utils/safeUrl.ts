/**
 * URL sanitization helpers to prevent XSS (`javascript:`, `data:`, `vbscript:`)
 * and SSRF (restricting server-side image fetches to explicitly allowlisted hosts).
 */

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export interface SanitizeHrefOptions {
  /** Allow safe relative URLs such as `/en/raids` or `#section` (default: true). */
  allowRelative?: boolean;
}

/**
 * Validates a URL for safe use in `<a href>` or `window.open()`.
 * Allows only `https:`, `http:`, or (optionally) safe relative `/...` / `#...` paths.
 * Rejects `javascript:`, `data:`, `vbscript:`, protocol-relative `//...`, and control characters.
 */
export function sanitizeHref(
  rawUrl: string | null | undefined,
  options: SanitizeHrefOptions = {}
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || hasControlChars(trimmed)) return null;

  const allowRelative = options.allowRelative !== false;

  // Reject protocol-relative URLs (e.g. //evil.com or /\evil.com)
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('\\')) {
    return null;
  }

  // Safe relative path or same-page fragment
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return allowRelative ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates an external URL strictly requiring `https:` or `http:` (no relative paths).
 */
export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null {
  return sanitizeHref(rawUrl, { allowRelative: false });
}

const ALLOWED_OG_IMAGE_HOSTS = new Set(['pogoevents.app', 'www.pogoevents.app']);
const ALLOWED_POKEAPI_HOST = 'raw.githubusercontent.com';
const ALLOWED_POKEAPI_PATH_PREFIX = '/PokeAPI/sprites/';

/**
 * Strictly validates an `image` query parameter for `/api/og` against an allowlist
 * of trusted HTTPS origins (`pogoevents.app`, `raw.githubusercontent.com/PokeAPI/sprites/`)
 * or local relative paths, blocking SSRF to internal IPs or arbitrary third-party hosts.
 */
export function sanitizeOgImageUrl(rawImage: string | null | undefined): string | null {
  if (typeof rawImage !== 'string') return null;
  const trimmed = rawImage.trim();
  if (!trimmed || hasControlChars(trimmed)) return null;

  // Reject protocol-relative or backslash-prefixed paths
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('\\')) {
    return null;
  }

  // Allow safe local relative paths, resolved against canonical origin
  if (trimmed.startsWith('/')) {
    try {
      const resolved = new URL(trimmed, 'https://pogoevents.app');
      if (resolved.origin !== 'https://pogoevents.app') return null;
      return resolved.href;
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.port) return null;

    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_OG_IMAGE_HOSTS.has(host)) {
      return parsed.href;
    }

    if (host === ALLOWED_POKEAPI_HOST && parsed.pathname.startsWith(ALLOWED_POKEAPI_PATH_PREFIX)) {
      // Prevent path traversal out of /PokeAPI/sprites/
      if (parsed.pathname.includes('..') || decodeURIComponent(parsed.pathname).includes('..')) {
        return null;
      }
      return parsed.href;
    }

    return null;
  } catch {
    return null;
  }
}
