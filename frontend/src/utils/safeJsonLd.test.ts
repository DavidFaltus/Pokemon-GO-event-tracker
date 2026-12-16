import { describe, it, expect } from 'vitest';
import { safeJsonLd } from './safeJsonLd';
import { safeStorage } from './safeStorage';

describe('safeJsonLd', () => {
  it('escapes `<` characters as \\u003c to prevent </script> breakout while preserving valid JSON', () => {
    const payload = {
      '@context': 'https://schema.org',
      name: 'Community Day </script><script>alert(1)</script>',
      nested: ['<img src=x>', 'normal'],
    };

    const serialized = safeJsonLd(payload);
    expect(serialized).not.toContain('<');
    expect(serialized).toContain('\\u003c/script>');
    expect(JSON.parse(serialized)).toEqual(payload);
  });

  it('handles undefined safely without throwing', () => {
    expect(safeJsonLd(undefined)).toBe('');
  });
});

describe('safeStorage (SSR / non-browser safety)', () => {
  it('does not throw when window is undefined', () => {
    expect(safeStorage.getItem('nonexistent_key')).toBeNull();
    expect(() => safeStorage.setItem('nonexistent_key', 'val')).not.toThrow();
    expect(() => safeStorage.removeItem('nonexistent_key')).not.toThrow();
  });
});
