// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

let mockPathname = '/cs';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('../utils/scraperStatusStore', () => ({
  fetchSharedScraperStatus: () => Promise.resolve(null),
}));

vi.mock('../utils/costumeOverridesLoader', () => ({
  hydrateArtworkOverrides: () => Promise.resolve(),
}));

import { AppShell } from './AppShell';

describe('AppShell global M2/L2 theme & holographic shimmer', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it.each(['/cs', '/cs/raids', '/en/rankings', '/cs/guides', '/ja/pokedex', '/cs/about'])(
    'applies global M2/L2 theme class and pointer-reactive holo shimmer on route %s',
    (route) => {
      mockPathname = route;
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
        cb(0);
        return 1;
      });

      const { container } = render(
        <AppShell lang="cs">
          <div>Page content</div>
        </AppShell>
      );

      const layout = container.querySelector('.web-app-layout') as HTMLElement;
      expect(layout).toHaveClass('events-page-theme');
      expect(container.querySelector('.events-holo-shimmer')).not.toBeNull();

      Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: 500, configurable: true });

      fireEvent.mouseMove(window, { clientX: 750, clientY: 250 });
      expect(layout.style.getPropertyValue('--holo-x')).toBe('75.00%');
      expect(layout.style.getPropertyValue('--holo-y')).toBe('50.00%');
      expect(layout.style.getPropertyValue('--holo-active')).toBe('1');
      expect(layout.style.getPropertyValue('--holo-angle')).toMatch(/deg$/);

      document.documentElement.dispatchEvent(new MouseEvent('mouseleave'));
      expect(layout.style.getPropertyValue('--holo-active')).toBe('0');

      fireEvent.mouseMove(window, { clientX: 250, clientY: 100 });
      expect(layout.style.getPropertyValue('--holo-active')).toBe('1');
      window.dispatchEvent(new Event('blur'));
      expect(layout.style.getPropertyValue('--holo-active')).toBe('0');
    }
  );
});
