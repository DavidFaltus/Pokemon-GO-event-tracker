// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { EventData } from './EventCard';

const mockExportAsPng = vi.fn(async () => {});

vi.mock('../hooks/useInfographicExport', () => ({
  useInfographicExport: () => ({
    posterRef: { current: null },
    isExporting: false,
    exportSuccess: false,
    exportAsPng: mockExportAsPng,
  }),
}));

import { CommunityDayInfographic } from './CommunityDayInfographic';
import { RaidInfographic } from './RaidInfographic';
import { SpotlightInfographic } from './SpotlightInfographic';
import { MaxInfographic } from './MaxInfographic';
import { RocketInfographic } from './RocketInfographic';
import { MonthSummaryInfographic } from './MonthSummaryInfographic';

const BANNED_HOST_RE =
  /cdn\.leekduck\.com|img\.pokemondb\.net|local\.pokemon\.jp|static\.wikia\.nocookie\.net|images\.unsplash\.com/i;

function assertNoBannedImageUrls(container: HTMLElement) {
  const imgs = Array.from(container.querySelectorAll('img'));
  imgs.forEach((img) => {
    const src = img.getAttribute('src') || '';
    expect(src).not.toMatch(BANNED_HOST_RE);
  });
}

describe('Specialized Infographic Templates', () => {
  beforeEach(() => {
    mockExportAsPng.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('CommunityDayInfographic localizes JA/RU, uses shiny family sprites, and passes lang on export', () => {
    const cdEvent: EventData = {
      eventID: 'cd-bulbasaur-2026',
      name: 'Bulbasaur Community Day',
      localizedName: {
        cs: 'Bulbasaur Community Day',
        en: 'Bulbasaur Community Day',
        ja: 'フシギダネ コミュニティ・デイ',
        ru: 'День сообщества Бульбазавра',
      },
      eventType: 'community-day',
      heading: 'Community Day',
      link: 'https://pokemongo.com/en/news/cd-bulbasaur',
      image: '/images/banners/community-day.svg',
      start: '2026-05-16T14:00:00Z',
      end: '2026-05-16T17:00:00Z',
      extraData: {
        communityday: {
          spawns: [{ name: 'Bulbasaur', image: '' }],
          shinies: [
            { name: 'Bulbasaur', image: '' },
            { name: 'Ivysaur', image: '' },
            { name: 'Venusaur', image: '' },
          ],
          bonuses: [],
        },
      },
    };

    const { container, rerender } = render(
      <CommunityDayInfographic event={cdEvent} lang="ja" isAdmin={false} />
    );

    expect(screen.getByText('ピックアップポケモン')).toBeInTheDocument();
    expect(screen.getByText('イベントボーナス')).toBeInTheDocument();
    expect(screen.getByText('捕獲ほしのすな3倍')).toBeInTheDocument();
    expect(screen.getByText('Pokémon GO Event Tracker')).toBeInTheDocument();
    expect(container.querySelector('.edit-toolbar')).toBeNull();
    assertNoBannedImageUrls(container);

    // Shiny evolutionary family should request shiny sprites
    const familyImgs = Array.from(container.querySelectorAll('.cd-shiny-sprite-container img:not(.cd-shiny-sparkle-svg)'));
    expect(familyImgs.length).toBe(3);
    familyImgs.forEach((img) => {
      expect(img.getAttribute('src')).toContain('/shiny/');
    });

    fireEvent.click(screen.getByRole('button', { name: /インフォグラフィック保存/ }));
    expect(mockExportAsPng).toHaveBeenCalledWith('pogo_cd_bulbasaur_4x5', { lang: 'ja' });

    // Russian localization check
    rerender(<CommunityDayInfographic event={cdEvent} lang="ru" isAdmin={false} />);
    expect(screen.getByText('ГЛАВНЫЙ ПОКЕМОН')).toBeInTheDocument();
    expect(screen.getByText('БОНУСЫ СОБЫТИЯ')).toBeInTheDocument();
    expect(screen.getByText('3× Звёздная пыль')).toBeInTheDocument();
  });

  it('RaidInfographic avoids fake CP fallback for unknown bosses, respects shiny lock, and localizes JA/RU', () => {
    const unknownBossRaid: EventData = {
      eventID: 'raid-mystery-2026',
      name: 'Mega Mysterymon Raid Battles',
      eventType: 'mega-raid',
      heading: 'Mega Raids',
      link: 'https://pokemongo.com/en/news/mega-mysterymon',
      image: '/images/banners/mega.svg',
      start: '2026-06-01T10:00:00Z',
      end: '2026-06-08T10:00:00Z',
      extraData: {
        raidbattles: {
          bosses: [
            { name: 'Mega Mysterymon', image: '', canBeShiny: false },
          ],
        },
      },
    };

    const { container } = render(
      <RaidInfographic event={unknownBossRaid} lang="ru" showTabs={true} isAdmin={false} />
    );

    expect(screen.getByText('РОТАЦИЯ РЕЙДОВ')).toBeInTheDocument();
    expect(screen.getByText('РЕКОМ. ГРУППА')).toBeInTheDocument();
    // Mega badge SVG icon rendered
    expect(container.querySelector('img[src="/images/items/mega-badge.svg"]')).not.toBeNull();
    assertNoBannedImageUrls(container);

    // Switch to Slide 2 (Raid Hour)
    fireEvent.click(screen.getByRole('button', { name: /2\. Час рейдов/ }));
    // Must NOT display fake Azelf/Tornadus CP numbers 1669/1747
    expect(container.textContent).not.toContain('1,669');
    expect(container.textContent).not.toContain('1669');
    expect(screen.getByText(/Диапазон CP будет добавлен позже/)).toBeInTheDocument();
    // Must respect canBeShiny: false
    expect(screen.getByText(/Недоступен/)).toBeInTheDocument();
  });

  it('SpotlightInfographic localizes JA/RU bonuses with compliant local SVGs and passes lang on export', () => {
    const spotlightEvent: EventData = {
      eventID: 'spotlight-pikachu-2026',
      name: 'Pikachu Spotlight Hour',
      eventType: 'pokemon-spotlight-hour',
      heading: 'Spotlight Hour',
      link: 'https://pokemongo.com/en/news/spotlight-pikachu',
      image: '/images/banners/spotlight.svg',
      start: '2026-05-12T18:00:00Z',
      end: '2026-05-12T19:00:00Z',
      extraData: {
        spotlight: {
          name: 'Pikachu',
          image: '',
          canBeShiny: true,
          bonus: '2× Transfer Candy',
        },
      },
    };

    const { container } = render(
      <SpotlightInfographic event={spotlightEvent} lang="ja" isAdmin={false} />
    );

    expect(screen.getByText('開催1時間限定ボーナス')).toBeInTheDocument();
    expect(screen.getByText('博士に送るアメ2倍')).toBeInTheDocument();
    expect(container.querySelector('img[src="/images/items/rare-candy.svg"]')).not.toBeNull();
    assertNoBannedImageUrls(container);

    fireEvent.click(screen.getByRole('button', { name: /インフォグラフィック保存/ }));
    expect(mockExportAsPng).toHaveBeenCalledWith('pogo_spotlight_pikachu_4x5', { lang: 'ja' });
  });

  it('MaxInfographic respects canBeShiny: false, shows G-MAX badge, and localizes JA/RU', () => {
    const gmaxEvent: EventData = {
      eventID: 'gmax-charizard-2026',
      name: 'Gigantamax Charizard Max Battle',
      eventType: 'max-battles',
      heading: 'Max Battles',
      link: 'https://pokemongo.com/en/news/gmax-charizard',
      image: '/images/banners/max-battle.svg',
      start: '2026-05-24T14:00:00Z',
      end: '2026-05-24T17:00:00Z',
      extraData: {
        raidbattles: {
          bosses: [{ name: 'Charizard', image: '', canBeShiny: false }],
        },
      },
    };

    const { container } = render(
      <MaxInfographic event={gmaxEvent} lang="ja" isAdmin={false} />
    );

    expect(screen.getByText('キョダイ')).toBeInTheDocument();
    expect(screen.getByText('800 MP')).toBeInTheDocument();
    expect(screen.getByText('25,000 XP')).toBeInTheDocument();
    expect(screen.getByText(/\+ 25,000 Stardust/)).toBeInTheDocument();
    expect(screen.getByText(/色違い：未実装/)).toBeInTheDocument();
    assertNoBannedImageUrls(container);
  });

  it('MaxInfographic resolves Tier 1 Dynamax Magikarp to 250 MP and 5,000 XP from extraData.maxbattles', () => {
    const magikarpMaxMonday: EventData = {
      eventID: 'max-monday-2026-12-28-dynamax-magikarp',
      name: 'Dynamax Magikarp during Max Monday',
      eventType: 'max-mondays',
      heading: 'Max Mondays',
      link: 'https://pokemongo.com/en/news/monthly-content-update-dec2026',
      image: '/images/banners/max-battle.svg',
      start: '2026-12-28T06:00:00.000',
      end: '2026-12-28T21:00:00.000',
      extraData: {
        maxbattles: {
          bosses: [{ name: 'Dynamax Magikarp', image: '', canBeShiny: true }],
        },
      },
    };

    const { container } = render(
      <MaxInfographic event={magikarpMaxMonday} lang="cs" isAdmin={false} />
    );

    expect(screen.getByText('250 MP')).toBeInTheDocument();
    expect(screen.getByText('5,000 XP')).toBeInTheDocument();
    expect(screen.queryByText('400 MP')).toBeNull();
    expect(screen.queryByText('7,500 XP')).toBeNull();
    assertNoBannedImageUrls(container);
  });

  it('RocketInfographic renders local shadow & Charged TM SVGs and localizes all 4 languages', () => {
    const rocketEvent: EventData = {
      eventID: 'rocket-takeover-2026',
      name: 'Team GO Rocket Takeover: Shadow Mewtwo',
      localizedName: {
        cs: 'Team GO Rocket: Shadow Mewtwo',
        en: 'Team GO Rocket Takeover: Shadow Mewtwo',
        ja: 'GOロケット団占拠：シャドウミュウツー',
        ru: 'Захват Team GO Rocket: Теневой Мьюту',
      },
      eventType: 'rocket-takeover',
      heading: 'Team GO Rocket',
      link: 'https://pokemongo.com/en/news/rocket-takeover',
      image: '/images/banners/rocket.svg',
      start: '2026-05-20T00:00:00Z',
      end: '2026-05-24T20:00:00Z',
    };

    const { container } = render(
      <RocketInfographic event={rocketEvent} lang="ja" isAdmin={false} />
    );

    expect(screen.getByText('GOロケット団占拠')).toBeInTheDocument();
    expect(screen.getByText('「やつあたり」を消去可能！')).toBeInTheDocument();
    expect(container.querySelector('img[src="/images/items/shadow-badge.svg"]')).not.toBeNull();
    expect(container.querySelector('img[src="/images/items/charged-tm.svg"]')).not.toBeNull();
    assertNoBannedImageUrls(container);

    fireEvent.click(screen.getByRole('button', { name: /インフォグラフィック保存/ }));
    expect(mockExportAsPng).toHaveBeenCalledWith('pogo_rocket_mewtwo_4x5', { lang: 'ja' });
  });

  it('MonthSummaryInfographic renders a single caption box, handles empty weeks, and localizes CS/JA/RU', () => {
    const targetDate = new Date(2026, 4, 1); // May 2026
    const { container } = render(
      <MonthSummaryInfographic
        events={[]}
        lang="cs"
        targetDate={targetDate}
        initialOffset={0}
        showCaption={true}
      />
    );

    // Regression check: must render exactly ONE caption box (not duplicated)
    expect(container.querySelectorAll('.summary-caption-box').length).toBe(1);
    // Localized empty weekly state
    expect(screen.getByText('TÝDENNÍ PŘEHLED')).toBeInTheDocument();
    expect(screen.getByText(/Pro tento týden zatím nejsou potvrzeny žádné speciální události/)).toBeInTheDocument();

    // Switch to Monthly Slides -> localized empty monthly state
    fireEvent.click(screen.getByRole('button', { name: /Měsíční Slidy/ }));
    expect(screen.getByText(/V této kategorii zatím nejsou potvrzeny žádné události/)).toBeInTheDocument();
  });

  it('RaidInfographic flattens distinct multi-boss raids (Tornadus, Thundurus, Landorus) across 6 slides in renderMode with exact auto-computed CP and accurate counters', () => {
    const forcesOfNatureRaid: EventData = {
      eventID: 'raid-day-forces-of-nature-2026',
      name: 'Tornadus (Therian Forme), Thundurus (Therian Forme), Landorus (Therian Forme) Raid Day',
      eventType: 'raid-day',
      heading: 'Raid Day',
      link: 'https://pokemongo.com/en/news/forces-of-nature-raid-day',
      image: '/images/banners/raid-hour.svg',
      start: '2026-12-30T14:00:00.000',
      end: '2026-12-30T17:00:00.000',
      extraData: {
        raidbattles: {
          bosses: [
            { name: 'Tornadus (Therian Forme)', image: '', canBeShiny: true },
            { name: 'Thundurus (Therian Forme)', image: '', canBeShiny: true },
            { name: 'Landorus (Therian Forme)', image: '', canBeShiny: true },
          ],
        },
      },
    };

    // Slide 0: Tornadus CP & Raid Day Info (1/3)
    const { container, rerender } = render(
      <RaidInfographic event={forcesOfNatureRaid} lang="en" renderMode={true} initialSlideIndex={0} />
    );
    const poster0 = container.querySelector('.raid-poster-container-4x5')!;
    expect(poster0.getAttribute('data-slide-count')).toBe('6');
    expect(poster0.getAttribute('data-slide-index')).toBe('0');
    expect(poster0.textContent).toContain('RAID DAY • 1/3');
    expect(poster0.textContent).toContain('Tornadus');
    expect(poster0.textContent).toMatch(/1[,\s\u00A0]837/);
    expect(poster0.textContent).toMatch(/2[,\s\u00A0]296/);

    // Slide 2: Thundurus CP & Raid Day Info (2/3)
    rerender(
      <RaidInfographic event={forcesOfNatureRaid} lang="en" renderMode={true} initialSlideIndex={2} />
    );
    const poster2 = container.querySelector('.raid-poster-container-4x5')!;
    expect(poster2.getAttribute('data-boss-index')).toBe('1');
    expect(poster2.textContent).toContain('RAID DAY • 2/3');
    expect(poster2.textContent).toContain('Thundurus');
    expect(poster2.textContent).toMatch(/2[,\s\u00A0]091/);
    expect(poster2.textContent).toMatch(/2[,\s\u00A0]614/);

    // Slide 3: Thundurus Top Counters (NO Regieleki, NO Primal Groudon!)
    rerender(
      <RaidInfographic event={forcesOfNatureRaid} lang="en" renderMode={true} initialSlideIndex={3} />
    );
    const poster3 = container.querySelector('.raid-poster-container-4x5')!;
    expect(poster3.textContent).toContain('TOP COUNTERS • 2/3');
    expect(poster3.textContent?.toLowerCase()).not.toContain('regieleki');
    expect(poster3.textContent?.toLowerCase()).not.toContain('groudon');

    // Slide 4: Landorus CP & Raid Day Info (3/3)
    rerender(
      <RaidInfographic event={forcesOfNatureRaid} lang="en" renderMode={true} initialSlideIndex={4} />
    );
    const poster4 = container.querySelector('.raid-poster-container-4x5')!;
    expect(poster4.getAttribute('data-boss-index')).toBe('2');
    expect(poster4.textContent).toContain('RAID DAY • 3/3');
    expect(poster4.textContent).toContain('Landorus');
    expect(poster4.textContent).toMatch(/2[,\s\u00A0]241/);
    expect(poster4.textContent).toMatch(/2[,\s\u00A0]801/);
  });
});
