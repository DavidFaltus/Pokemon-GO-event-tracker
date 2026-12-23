// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SpecialFormsCatalogInteractiveWidget } from './SpecialFormsCatalogInteractiveWidget';

describe('SpecialFormsCatalogInteractiveWidget', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders localized Czech catalog, filters by Furfrou, and toggles checklist progress', () => {
    render(<SpecialFormsCatalogInteractiveWidget lang="cs" />);

    expect(screen.getByText(/Kompletní Form & Kostým Dex/i)).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Hledat Pokémona/i);
    fireEvent.change(searchInput, { target: { value: 'Pharaoh' } });

    expect(screen.getByText('Faraonský střih')).toBeInTheDocument();

    const haveBtn = screen.getAllByRole('button', { name: /Mám/i }).find((btn) =>
      btn.className.includes('sfc-check-btn')
    );
    expect(haveBtn).toBeDefined();
    fireEvent.click(haveBtn!);
    expect(haveBtn!.getAttribute('aria-pressed')).toBe('true');
  });

  it('renders localized English, Japanese, and Russian headings cleanly', () => {
    const { rerender } = render(<SpecialFormsCatalogInteractiveWidget lang="en" />);
    expect(screen.getByText(/Complete Event Costume & Special Forms Dex/i)).toBeInTheDocument();

    rerender(<SpecialFormsCatalogInteractiveWidget lang="ja" />);
    expect(screen.getByText(/イベント衣装＆特別フォルム完全カタログ/i)).toBeInTheDocument();

    rerender(<SpecialFormsCatalogInteractiveWidget lang="ru" />);
    expect(screen.getByText(/Полный каталог костюмов и особых форм/i)).toBeInTheDocument();
  });
});
