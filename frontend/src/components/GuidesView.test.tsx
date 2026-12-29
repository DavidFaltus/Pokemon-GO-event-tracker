// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { GuidesView } from './GuidesView';
import * as config from '../config';
import type { Language } from '../data/translations';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={typeof href === 'string' ? href : href?.pathname || ''} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => null,
}));

describe('GuidesView Contextual Related Live Tools & Trackers Strip', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.spyOn(config, 'apiFetch').mockRejectedValue(new Error('offline test'));
  });

  it('links Buddy / Lucky / Vivillon / Referral guides to /friends, /filter, and /rankings', () => {
    const { container } = render(
      <GuidesView lang="en" initialArticleSlug="vivillon-patterns-postcard-guide" />
    );

    const strip = container.querySelector('section.guide-related-tools-section');
    expect(strip).not.toBeNull();

    const hrefs = Array.from(strip!.querySelectorAll<HTMLAnchorElement>('a[href]')).map((a) =>
      a.getAttribute('href')
    );
    expect(hrefs).toContain('/en/friends');
    expect(hrefs).toContain('/en/filter');
    expect(hrefs).toContain('/en/rankings');
  });

  it('links Raid / Max Battles / Shadow / Breakpoints / Adventure Effects guides to /rankings, /rankings/max-battles, /raids, and /filter', () => {
    const { container } = render(
      <GuidesView lang="en" initialArticleSlug="pokemon-go-max-battles-dynamax-gigantamax-strategy-guide" />
    );

    const strip = container.querySelector('section.guide-related-tools-section');
    expect(strip).not.toBeNull();

    const hrefs = Array.from(strip!.querySelectorAll<HTMLAnchorElement>('a[href]')).map((a) =>
      a.getAttribute('href')
    );
    expect(hrefs).toEqual([
      '/en/rankings',
      '/en/rankings/max-battles',
      '/en/raids',
      '/en/filter',
    ]);
  });

  it('links Rocket / Ditto / Showcase / Backgrounds guides to /rocket, /rankings, /friends, and /filter', () => {
    const { container } = render(
      <GuidesView lang="en" initialArticleSlug="rocket-leaders-giovanni-guide" />
    );

    const strip = container.querySelector('section.guide-related-tools-section');
    expect(strip).not.toBeNull();

    const hrefs = Array.from(strip!.querySelectorAll<HTMLAnchorElement>('a[href]')).map((a) =>
      a.getAttribute('href')
    );
    expect(hrefs).toEqual([
      '/en/rocket',
      '/en/rankings',
      '/en/friends',
      '/en/filter',
    ]);
  });

  it.each<[Language, string]>([
    ['cs', 'Související živé nástroje a trackery'],
    ['en', 'Related Live Tools & Trackers'],
    ['ja', '関連ライブツール＆トラッカー'],
    ['ru', 'Связанные инструменты и трекеры'],
  ])('renders localized tool strip heading and links for language "%s"', (lang, expectedHeading) => {
    const { container } = render(
      <GuidesView lang={lang} initialArticleSlug="raid-battles-counter-guide" />
    );

    expect(screen.getByRole('heading', { name: expectedHeading })).toBeInTheDocument();

    const strip = container.querySelector('section.guide-related-tools-section')!;
    expect(strip.querySelector(`a[href="/${lang}/rankings/max-battles"]`)).not.toBeNull();
    expect(strip.querySelector(`a[href="/${lang}/raids"]`)).not.toBeNull();
  });

  it('applies live backend /api/guides updates over built-in GUIDES_DATA articles', async () => {
    vi.spyOn(config, 'apiFetch').mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => [
        {
          id: 'raid-battles-counter-guide',
          slug: 'raid-battles-counter-guide',
          title: {
            cs: 'AKTUALIZOVANÝ Průvodce Raidy 2027',
            en: 'UPDATED Raid Guide 2027',
            ja: '更新版レイドガイド2027',
            ru: 'ОБНОВЛЁННЫЙ гайд по рейдам 2027',
          },
        },
      ],
    } as Response);

    render(<GuidesView lang="cs" initialArticleSlug="raid-battles-counter-guide" />);

    expect(await screen.findByText('AKTUALIZOVANÝ Průvodce Raidy 2027')).toBeInTheDocument();
  });
});
