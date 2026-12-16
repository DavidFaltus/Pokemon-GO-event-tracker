import { describe, it, expect } from 'vitest';
import { sanitizeHref, sanitizeExternalUrl, sanitizeOgImageUrl } from './safeUrl';
import { isProhibitedMediaUrl, resolveImage, sanitizeExternalMediaForSsr } from './imageResolver';

describe('sanitizeHref', () => {
  it('allows valid https and http URLs', () => {
    expect(sanitizeHref('https://pogoevents.app/en/raids')).toBe('https://pogoevents.app/en/raids');
    expect(sanitizeHref('http://pokemongolive.com/post/test')).toBe('http://pokemongolive.com/post/test');
    expect(sanitizeHref('  https://example.com/a?b=1#c  ')).toBe('https://example.com/a?b=1#c');
  });

  it('allows safe relative paths and hash anchors by default', () => {
    expect(sanitizeHref('/en/raids')).toBe('/en/raids');
    expect(sanitizeHref('/guides/ditto-disguises-guide')).toBe('/guides/ditto-disguises-guide');
    expect(sanitizeHref('#section-1')).toBe('#section-1');
  });

  it('rejects relative paths when allowRelative is false', () => {
    expect(sanitizeHref('/en/raids', { allowRelative: false })).toBeNull();
    expect(sanitizeHref('#section-1', { allowRelative: false })).toBeNull();
    expect(sanitizeExternalUrl('/en/raids')).toBeNull();
    expect(sanitizeExternalUrl('https://pogoevents.app')).toBe('https://pogoevents.app/');
  });

  it('rejects javascript:, data:, vbscript:, file:, and blob: schemes', () => {
    expect(sanitizeHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeHref('JAVASCRIPT:alert(document.cookie)')).toBeNull();
    expect(sanitizeHref('  JaVaScRiPt:void(0)')).toBeNull();
    expect(sanitizeHref('java\nscript:alert(1)')).toBeNull();
    expect(sanitizeHref('java\tscript:alert(1)')).toBeNull();
    expect(sanitizeHref('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeHref('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeHref('file:///etc/passwd')).toBeNull();
    expect(sanitizeHref('blob:https://pogoevents.app/1234')).toBeNull();
  });

  it('rejects protocol-relative URLs, empty inputs, and control characters', () => {
    expect(sanitizeHref('//evil.com/phish')).toBeNull();
    expect(sanitizeHref('/\\evil.com')).toBeNull();
    expect(sanitizeHref('\\evil.com')).toBeNull();
    expect(sanitizeHref('')).toBeNull();
    expect(sanitizeHref('   ')).toBeNull();
    expect(sanitizeHref(null)).toBeNull();
    expect(sanitizeHref(undefined)).toBeNull();
    expect(sanitizeHref('https://example.com/\u0000bad')).toBeNull();
  });
});

describe('sanitizeOgImageUrl', () => {
  it('allows pogoevents.app, PokeAPI sprites, and safe relative paths', () => {
    expect(sanitizeOgImageUrl('https://pogoevents.app/logo-banner.jpg')).toBe(
      'https://pogoevents.app/logo-banner.jpg'
    );
    expect(sanitizeOgImageUrl('https://www.pogoevents.app/images/banners/raid.svg')).toBe(
      'https://www.pogoevents.app/images/banners/raid.svg'
    );
    expect(
      sanitizeOgImageUrl(
        'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png'
      )
    ).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png'
    );
    expect(sanitizeOgImageUrl('/images/banners/raid.svg')).toBe(
      'https://pogoevents.app/images/banners/raid.svg'
    );
  });

  it('blocks SSRF targets, non-HTTPS URLs, arbitrary hosts, and prohibited GitHub repos', () => {
    expect(sanitizeOgImageUrl('http://169.254.169.254/latest/meta-data/')).toBeNull();
    expect(sanitizeOgImageUrl('https://169.254.169.254/computeMetadata/v1/')).toBeNull();
    expect(sanitizeOgImageUrl('http://127.0.0.1:8080/internal')).toBeNull();
    expect(sanitizeOgImageUrl('http://localhost:4000/api/health')).toBeNull();
    expect(sanitizeOgImageUrl('http://pogoevents.app/logo-banner.jpg')).toBeNull();
    expect(sanitizeOgImageUrl('https://pogoevents.app:8443/logo.png')).toBeNull();
    expect(sanitizeOgImageUrl('https://user:pass@pogoevents.app/logo.png')).toBeNull();
    expect(sanitizeOgImageUrl('https://evil.example.com/ssrf.png')).toBeNull();
    expect(
      sanitizeOgImageUrl('https://raw.githubusercontent.com/ZeChrales/PogoAssets/master/icon.png')
    ).toBeNull();
    expect(
      sanitizeOgImageUrl('https://raw.githubusercontent.com/PokeAPI/sprites/../../evil/a.png')
    ).toBeNull();
    expect(sanitizeOgImageUrl('//evil.com/image.png')).toBeNull();
    expect(sanitizeOgImageUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeOgImageUrl(null)).toBeNull();
  });
});

describe('CDN-01 prohibited media host parity', () => {
  it('flags duiker101 and pokemongohub.net as prohibited media hosts', () => {
    expect(
      isProhibitedMediaUrl('https://raw.githubusercontent.com/duiker101/pokemon-type-svg-icons/master/icons/fire.svg')
    ).toBe(true);
    expect(isProhibitedMediaUrl('https://db.pokemongohub.net/images/ingame/normal/pokemon_icon_025_00.png')).toBe(true);
    expect(isProhibitedMediaUrl('https://cdn.leekduck.com/assets/img/events/test.jpg')).toBe(true);
    expect(
      isProhibitedMediaUrl(
        'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png'
      )
    ).toBe(false);
  });

  it('rewrites pokemongohub.net and duiker101 URLs in resolveImage and sanitizeExternalMediaForSsr', () => {
    const resolvedHub = resolveImage('https://db.pokemongohub.net/images/ingame/normal/pokemon_icon_025_00.png');
    expect(resolvedHub).not.toContain('pokemongohub.net');

    const resolvedDuiker = resolveImage(
      'https://raw.githubusercontent.com/duiker101/pokemon-type-svg-icons/master/icons/fire.svg'
    );
    expect(resolvedDuiker).not.toContain('duiker101');

    const sanitized = sanitizeExternalMediaForSsr({
      name: 'Test Event',
      eventType: 'raid-day',
      image: 'https://db.pokemongohub.net/images/banner.png',
      nested: {
        icon: 'https://raw.githubusercontent.com/duiker101/pokemon-type-svg-icons/master/icons/water.svg',
      },
    });
    expect(sanitized.image).not.toContain('pokemongohub.net');
    expect(sanitized.nested.icon).not.toContain('duiker101');
  });
});
