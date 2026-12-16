import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { EventData } from '@/components/EventCard';
import { EventInfographicDrawer } from '@/components/EventInfographicDrawer';
import { PokemonArtworkImg, EventHeroBannerImg } from '@/components/PokemonArtworkImg';
import { BonusIconPill } from '@/components/BonusIconPill';
import { TypeIcon } from '@/components/icons/TypeIcons';
import type { SpecialEventResearchRewardItem } from '@/types';
import {
  EVENT_BANNER_MAP,
  getPokemonArtworkWithFallback,
  resolveImage,
  sanitizeExternalMediaForSsr,
} from '@/utils/imageResolver';
import { getPokemonName } from '@/utils/pokemonTranslator';
import { POKEDEX_MAP } from '@/data/pokedexCatalog';
import type { Language } from '@/data/translations';
import { resolveSpecialEventDetails } from '@/data/specialEvents';
import { buildAlternates, getBreadcrumbLabel, safeJsonLd } from '@/utils/seoHelper';
import {
  buildEventIntelligence,
  getLocalizedEventHeading,
  isSitemapWorthyEvent,
  localizeEventBonus,
} from '@/utils/eventIntelligenceHelper';
import {
  getLocalCachedEvents,
  getLocalCachedEventDetails,
  mergeEventRecords,
} from '@/utils/serverEventLoader';
import { apiFetch } from '@/config';
import './StandaloneEventPage.css';

function extractLocalizedText(value: any, lang: Language): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    if (lang === 'ja' && value.ja) return value.ja;
    if (lang === 'cs' && value.cs) return value.cs;
    if (lang === 'ru' && value.ru) return value.ru;
    return value.en || value.cs || value.ja || '';
  }
  return String(value);
}

function isUsableHeroBanner(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  if (lower.includes('poke-ball')) return false;
  if (lower.includes('raw.githubusercontent.com/pokeapi/sprites/')) return false;
  if (lower.includes('leekduck.com')) return false;
  return lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('/images/banners/');
}

function getFallbackBannerForType(eventType?: string): string {
  const t = (eventType || '').toLowerCase();
  if (t.includes('rocket')) return EVENT_BANNER_MAP.rocket;
  if (t.includes('raid')) return EVENT_BANNER_MAP.raidHour;
  if (t.includes('spotlight')) return EVENT_BANNER_MAP.spotlight;
  if (t.includes('community')) return EVENT_BANNER_MAP.communityDay;
  if (t.includes('max') || t.includes('dynamax')) return EVENT_BANNER_MAP.maxBattle;
  if (t === 'go-fest' || t === 'pokemon-go-tour' || t === 'wild-area' || t === 'event') {
    return EVENT_BANNER_MAP.specialEvent;
  }
  return EVENT_BANNER_MAP.default;
}

const UI_COPY: Record<
  Language,
  {
    backToCalendar: string;
    activeRaids: string;
    strategyGuides: string;
    endedPrefix: string;
    endedSuffix: string;
    viewActiveEvents: string;
    bonusesTitle: string;
    researchTitle: string;
    attacksTitle: string;
    bossBreakdownTitle: string;
    maxBossBreakdownTitle: string;
    compactBossTitle: string;
    compactMaxTitle: string;
    highlightsTitle: string;
    wildSpawnsTitle: string;
    spotlightTitle: string;
    gblTitle: string;
    relatedTitle: string;
    viewFullCalendar: string;
    pokedexLink: string;
    tierLabel: string;
    typeLabel: string;
    weatherLabel: string;
    hundoLv20: string;
    hundoLv25: string;
    mpCostLabel: string;
    lobbyLabel: string;
    weaknessesLabel: string;
    counterCol: string;
    fastMoveCol: string;
    chargedMoveCol: string;
    megaCandyLabel: string;
    shinyAvailable: string;
    shinyUnavailable: string;
    spotlightTierCVerdict: string;
    stardust4xLabel: string;
    eliteMoveTag: string;
    hundoLabel: string;
    dayScheduleTitle: string;
  }
> = {
  cs: {
    backToCalendar: 'Zpět na kalendář událostí',
    activeRaids: 'Aktuální Raid Bossi',
    strategyGuides: 'Strategické návody',
    endedPrefix: 'Tato událost již skončila',
    endedSuffix: 'Níže najdete archivovaný přehled faktů a statistik.',
    viewActiveEvents: 'Probíhající události →',
    bonusesTitle: 'Potvrzené bonusy',
    researchTitle: 'Field Research úkoly',
    attacksTitle: 'Exkluzivní útoky',
    bossBreakdownTitle: 'Rozbor 4★+ Raid Bossů & Top Counters',
    maxBossBreakdownTitle: 'Rozbor Gigantamax / 5★ Max Bosse & Counters',
    compactBossTitle: '1★ a 3★ Raid Bossové',
    compactMaxTitle: 'Dynamax Max Battle Bossové',
    highlightsTitle: 'Klíčoví Pokémoni události (Meta & Unikátní bonusy)',
    wildSpawnsTitle: 'Kompletní seznam divokých spawnů',
    spotlightTitle: 'Spotlight Hour – Přehled 1hodinové události',
    gblTitle: 'Aktivní GO Battle League rotace & TOP Meta',
    relatedTitle: 'Další události v Pokémon GO',
    viewFullCalendar: 'Kompletní kalendář →',
    pokedexLink: 'Pokédex →',
    tierLabel: 'Tier',
    typeLabel: 'Typ',
    weatherLabel: 'Počasí',
    hundoLv20: '100% IV (Lv 20)',
    hundoLv25: 'Weather Boost (Lv 25)',
    mpCostLabel: 'Cena vstupu',
    lobbyLabel: 'Tým',
    weaknessesLabel: 'Slabosti bosse:',
    counterCol: 'Top Counter',
    fastMoveCol: 'Fast útok',
    chargedMoveCol: 'Charged útok',
    megaCandyLabel: 'Mega pro extra Candy:',
    shinyAvailable: 'Shiny dostupný ✨',
    shinyUnavailable: 'Bez Shiny',
    spotlightTierCVerdict: 'Pouze Shiny & 1h bonus – bez využití v PvE/PvP metě.',
    stardust4xLabel: '4× Stardust za výhry',
    eliteMoveTag: 'Elite TM',
    hundoLabel: '100% IV:',
    dayScheduleTitle: 'Rozpis programu po dnech',
  },
  en: {
    backToCalendar: 'Back to Event Calendar',
    activeRaids: 'Active Raid Bosses',
    strategyGuides: 'Strategy Guides',
    endedPrefix: 'This event has ended',
    endedSuffix: 'Below is the archived factual summary.',
    viewActiveEvents: 'Active events →',
    bonusesTitle: 'Confirmed Bonuses',
    researchTitle: 'Field Research Tasks',
    attacksTitle: 'Featured Attacks',
    bossBreakdownTitle: '4★+ Raid Boss Breakdown & Top Counters',
    maxBossBreakdownTitle: 'Gigantamax / 5★ Max Boss Breakdown & Counters',
    compactBossTitle: '1★ & 3★ Raid Bosses',
    compactMaxTitle: 'Dynamax Max Battle Bosses',
    highlightsTitle: 'Highlighted Pokémon (High-Meta & Unique Value)',
    wildSpawnsTitle: 'Full Wild Spawn Roster',
    spotlightTitle: 'Spotlight Hour – Quick Summary',
    gblTitle: 'Active GO Battle League Rotation & Top Meta',
    relatedTitle: 'More Live & Upcoming Events',
    viewFullCalendar: 'Full Calendar →',
    pokedexLink: 'Pokédex →',
    tierLabel: 'Tier',
    typeLabel: 'Type',
    weatherLabel: 'Weather',
    hundoLv20: '100% IV (Lv 20)',
    hundoLv25: 'Weather Boost (Lv 25)',
    mpCostLabel: 'Entry Cost',
    lobbyLabel: 'Lobby Size',
    weaknessesLabel: 'Weaknesses:',
    counterCol: 'Top Counter',
    fastMoveCol: 'Fast Move',
    chargedMoveCol: 'Charged Move',
    megaCandyLabel: 'Mega for Bonus Candy:',
    shinyAvailable: 'Shiny Available ✨',
    shinyUnavailable: 'No Shiny',
    spotlightTierCVerdict: 'Shiny & 1-hour bonus only — no PvE/PvP meta value.',
    stardust4xLabel: '4× Win Stardust',
    eliteMoveTag: 'Elite TM',
    hundoLabel: '100% IV:',
    dayScheduleTitle: 'Day-by-Day Event Schedule',
  },
  ja: {
    backToCalendar: 'イベントカレンダーへ戻る',
    activeRaids: '現在のレイドボス',
    strategyGuides: '攻略ガイド一覧',
    endedPrefix: 'このイベントは終了しました',
    endedSuffix: '以下はアーカイブされたイベント情報です。',
    viewActiveEvents: '開催中のイベント →',
    bonusesTitle: '確認済みボーナス',
    researchTitle: 'フィールドリサーチ',
    attacksTitle: '特別なわざ',
    bossBreakdownTitle: '★4以上レイドボス攻略＆対策カウンター',
    maxBossBreakdownTitle: 'キョダイマックス・★5マックスボス対策',
    compactBossTitle: '★1・★3 レイドボス',
    compactMaxTitle: 'ダイマックス・マックスバトルボス',
    highlightsTitle: '注目ポケモン（環境トップ＆特殊ボーナス）',
    wildSpawnsTitle: '野生出現ポケモン一覧',
    spotlightTitle: 'スポットライトアワー概要',
    gblTitle: '開催中のGOバトルリーグ＆環境トップ',
    relatedTitle: 'その他の開催中・今後のイベント',
    viewFullCalendar: 'カレンダー一覧 →',
    pokedexLink: '図鑑 →',
    tierLabel: 'ティア',
    typeLabel: 'タイプ',
    weatherLabel: '天候ブースト',
    hundoLv20: '100% IV (PL20)',
    hundoLv25: '天候ブースト (PL25)',
    mpCostLabel: '必要粒子',
    lobbyLabel: '推奨人数',
    weaknessesLabel: '弱点タイプ:',
    counterCol: '対策ポケモン',
    fastMoveCol: '通常技',
    chargedMoveCol: 'ゲージ技',
    megaCandyLabel: 'アメ増加メガシンカ:',
    shinyAvailable: '色違い実装 ✨',
    shinyUnavailable: '色違い未実装',
    spotlightTierCVerdict: '色違い＆1時間ボーナス狙い専用（PvE/PvP環境外）。',
    stardust4xLabel: '勝利リワードすな4倍',
    eliteMoveTag: 'すごいわざマシン',
    hundoLabel: '100% IV:',
    dayScheduleTitle: '日程別スケジュール',
  },
  ru: {
    backToCalendar: 'Назад к календарю',
    activeRaids: 'Текущие Рейды',
    strategyGuides: 'Стратегические гайды',
    endedPrefix: 'Событие завершилось',
    endedSuffix: 'Ниже представлена архивная сводка фактов.',
    viewActiveEvents: 'Активные события →',
    bonusesTitle: 'Подтверждённые бонусы',
    researchTitle: 'Полевые исследования',
    attacksTitle: 'Особые атаки',
    bossBreakdownTitle: 'Разбор 4★+ боссов и лучшие контры',
    maxBossBreakdownTitle: 'Разбор Гигантамакс / 5★ Макс-босса',
    compactBossTitle: '1★ и 3★ Рейд-боссы',
    compactMaxTitle: 'Динамакс Макс-боссы',
    highlightsTitle: 'Ключевые покемоны (Мета и уникальные бонусы)',
    wildSpawnsTitle: 'Полный список диких спавнов',
    spotlightTitle: 'Час спавна — краткая сводка',
    gblTitle: 'Активная ротация GO Battle League и топ меты',
    relatedTitle: 'Другие события Pokémon GO',
    viewFullCalendar: 'Весь календарь →',
    pokedexLink: 'Покедекс →',
    tierLabel: 'Тир',
    typeLabel: 'Тип',
    weatherLabel: 'Погода',
    hundoLv20: '100% IV (Ур. 20)',
    hundoLv25: 'Погода (Ур. 25)',
    mpCostLabel: 'Стоимость',
    lobbyLabel: 'Тренеров',
    weaknessesLabel: 'Уязвимости:',
    counterCol: 'Топ контр',
    fastMoveCol: 'Быстрая атака',
    chargedMoveCol: 'Заряженная атака',
    megaCandyLabel: 'Мега для конфет:',
    shinyAvailable: 'Доступен Shiny ✨',
    shinyUnavailable: 'Без Shiny',
    spotlightTierCVerdict: 'Только Shiny и часовой бонус — вне PvE/PvP меты.',
    stardust4xLabel: '4× Пыли за победы',
    eliteMoveTag: 'Elite TM',
    hundoLabel: '100% IV:',
    dayScheduleTitle: 'Расписание по дням',
  },
};

export const revalidate = 300;

export async function generateStaticParams() {
  const languages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const slugSet = new Set<string>();

  const localEvents = getLocalCachedEvents();
  localEvents.forEach((e) => {
    if (e.eventID) slugSet.add(e.eventID);
  });

  try {
    const res = await apiFetch('/api/events', { next: { revalidate: 3600 } });
    if (res.ok) {
      const data = await res.json();
      const events: EventData[] = Array.isArray(data) ? data : data.events || [];
      events.forEach((e) => {
        const id = e.eventID || (e as any).id;
        if (id) slugSet.add(id);
      });
    }
  } catch (e) {
    console.warn('generateStaticParams event fetch skipped:', e);
  }

  if (slugSet.size === 0) {
    slugSet.add('default-event');
  }

  const params: { lang: Language; slug: string }[] = [];
  languages.forEach((lang) => {
    slugSet.forEach((slug) => {
      params.push({ lang, slug });
    });
  });

  return params;
}

interface EventPageProps {
  params: Promise<{
    lang: Language;
    slug: string;
  }>;
}

const isProductionBuild = process.env.NEXT_PHASE === 'phase-production-build';
let buildAllEventsPromise: Promise<EventData[]> | null = null;
const buildSlugDetailCache = new Map<
  string,
  Promise<{ event: EventData | null; rawDetails: any; allEvents: EventData[] }>
>();

async function fetchRemoteEventsList(): Promise<EventData[]> {
  const load = async (): Promise<EventData[]> => {
    try {
      const resAll = await apiFetch('/api/events', { next: { revalidate: 300 } });
      if (resAll.ok) {
        const data = await resAll.json();
        return Array.isArray(data) ? data : data.events || [];
      }
    } catch {}
    return [];
  };

  if (isProductionBuild) {
    if (!buildAllEventsPromise) {
      buildAllEventsPromise = load();
    }
    return buildAllEventsPromise;
  }

  return load();
}

const fetchEventsAndDetail = cache(async function fetchEventsAndDetail(
  slug: string
): Promise<{ event: EventData | null; rawDetails: any; allEvents: EventData[] }> {
  if (isProductionBuild) {
    const cached = buildSlugDetailCache.get(slug);
    if (cached) return cached;
  }

  const run = (async () => {
    const localEvents = getLocalCachedEvents();
    const mergedMap = new Map<string, EventData>();
    localEvents.forEach((e) => {
      if (e.eventID) mergedMap.set(e.eventID, e);
    });

    let detail: EventData | null = mergedMap.get(slug) || null;
    let rawDetails: any = getLocalCachedEventDetails(slug);

    const fetchedList = await fetchRemoteEventsList();
    if (fetchedList.length > 0) {
      fetchedList.forEach((e) => {
        const id = e.eventID || (e as any).id;
        if (id) {
          mergedMap.set(id, mergeEventRecords(mergedMap.get(id), { ...e, eventID: id }));
        }
      });
      detail = mergedMap.get(slug) || detail;
    }

    if (!detail) {
      try {
        const res = await apiFetch(`/api/events/${encodeURIComponent(slug)}`, { next: { revalidate: 300 } });
        if (res.ok) {
          const data = await res.json();
          const fetchedDetail = data.event || data;
          if (fetchedDetail && (fetchedDetail.eventID || fetchedDetail.id)) {
            detail = { ...fetchedDetail, eventID: fetchedDetail.eventID || fetchedDetail.id };
          }
        }
      } catch {}
    }

    if (!rawDetails) {
      try {
        const resDetails = await apiFetch(`/api/events/${encodeURIComponent(slug)}/details`, { next: { revalidate: 3600 } });
        if (resDetails.ok) {
          const dJson = await resDetails.json();
          rawDetails = dJson.details || dJson;
        }
      } catch {}
    }

    return { event: detail, rawDetails, allEvents: Array.from(mergedMap.values()) };
  })();

  if (isProductionBuild) {
    buildSlugDetailCache.set(slug, run);
  }

  return run;
});

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { lang, slug } = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const validLang: Language = validLanguages.includes(lang as Language) ? (lang as Language) : 'cs';
  const { event } = await fetchEventsAndDetail(slug);

  if (!event) {
    return {
      title: 'Event Not Found | Pokémon GO Event Tracker',
      description: 'Event not found.',
      robots: { index: false, follow: false },
    };
  }

  const title = event.localizedName?.[validLang]?.trim() || event.name;
  const canonicalUrl = `https://pogoevents.app/${validLang}/events/${slug}`;
  const bannerImage = resolveImage(event.image, event.eventType, event.name);

  const titleByLang: Record<Language, string> = {
    cs: `${title} – Přehled, Bonusy & Counters | Pokémon GO`,
    en: `${title} – Event Guide, Bonuses & Counters | Pokémon GO`,
    ja: `${title} – イベント攻略・ボーナス・対策 | Pokémon GO`,
    ru: `${title} – Событие, бонусы и контры | Pokémon GO`,
  };

  const descByLang: Record<Language, string> = {
    cs: `Přehled události ${title} v Pokémon GO (${event.start?.slice(0, 10) || ''} – ${event.end?.slice(0, 10) || ''}). Potvrzené bonusy, spawny, raid counters a 100% IV CP.`,
    en: `Factual guide for ${title} in Pokémon GO (${event.start?.slice(0, 10) || ''} – ${event.end?.slice(0, 10) || ''}). Schedule, bonuses, raid counters, 100% IV CP, and spawns.`,
    ja: `Pokémon GO「${title}」（${event.start?.slice(0, 10) || ''}〜${event.end?.slice(0, 10) || ''}）の攻略まとめ。ボーナス、出現ポケモン、レイド対策、100% IV CP。`,
    ru: `Сводка события ${title} в Pokémon GO (${event.start?.slice(0, 10) || ''} – ${event.end?.slice(0, 10) || ''}). Расписание, бонусы, контр-покемоны и 100% IV CP.`,
  };

  const shouldIndex = isSitemapWorthyEvent(event);

  return {
    title: titleByLang[validLang] || titleByLang.en,
    description: descByLang[validLang] || descByLang.en,
    robots: shouldIndex ? { index: true, follow: true } : { index: false, follow: true },
    alternates: buildAlternates(validLang, `/events/${slug}`, `https://pogoevents.app/api/agent/events/${slug}.md`),
    openGraph: {
      title: `${title} | Pokémon GO Event Tracker`,
      description: descByLang[validLang] || descByLang.en,
      url: canonicalUrl,
      images: [
        {
          url: bannerImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
  };
}

export default async function EventPage({ params }: EventPageProps) {
  const { lang, slug } = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const validLang: Language = validLanguages.includes(lang as Language) ? (lang as Language) : 'en';
  const ui = UI_COPY[validLang] || UI_COPY.en;

  const { event, rawDetails, allEvents } = await fetchEventsAndDetail(slug);

  if (!event) {
    notFound();
  }

  const title = event.localizedName?.[validLang]?.trim() || event.name;
  const localizedHeading = getLocalizedEventHeading(event, validLang);
  const canonicalUrl = `https://pogoevents.app/${validLang}/events/${slug}`;
  const bannerImage = resolveImage(event.image, event.eventType, event.name);
  const hasRealBanner = isUsableHeroBanner(event.image);
  const heroBannerSrc = hasRealBanner ? event.image : getFallbackBannerForType(event.eventType);
  const mergedDetails: any = resolveSpecialEventDetails(event.eventID, event.name, rawDetails) || {};

  // Clean bonuses: filter out corrupted Cyrillic leaks on Czech pages
  const preLocalizedBonuses = Array.isArray(event.localizedBonuses?.[validLang])
    ? event.localizedBonuses![validLang].filter(
        (b) => Boolean(b) && !(validLang === 'cs' && /[\u0400-\u04ff]/.test(b))
      )
    : [];

  const rawBonuses: any[] =
    (event as any).bonuses ||
    (event as any).extraData?.bonuses ||
    (event as any).extraData?.communityday?.bonuses ||
    mergedDetails?.bonuses ||
    [];

  const bonuses: string[] =
    preLocalizedBonuses.length > 0
      ? Array.from(new Set(preLocalizedBonuses))
      : Array.from(
          new Set(
            rawBonuses
              .map((b) => {
                const raw = typeof b === 'string' ? b : extractLocalizedText(b?.text || b, validLang);
                return localizeEventBonus(raw, validLang);
              })
              .filter((b): b is string => Boolean(b))
          )
        );

  const rawSpawns: any[] =
    (event as any).spawns ||
    (event as any).extraData?.spawns ||
    (event as any).extraData?.communityday?.spawns ||
    mergedDetails?.spawns ||
    [];
  const spawns = rawSpawns
    .map((s) => {
      const enName = typeof s === 'string' ? s : extractLocalizedText(s?.name || s, 'en');
      const displayName =
        getPokemonName(enName, validLang) ||
        (typeof s === 'string' ? s : extractLocalizedText(s?.name || s, validLang));
      const art = getPokemonArtworkWithFallback(enName, false);
      const catalogSlug = art.dexId && POKEDEX_MAP[art.dexId] ? POKEDEX_MAP[art.dexId].slug : null;
      return {
        rawName: enName,
        name: displayName,
        canBeShiny: Boolean(typeof s === 'object' && (s?.canBeShiny || s?.isShinyAvailable)),
        imageUrl: art.imageUrl,
        fallbackUrl: art.fallbackUrl,
        slug: catalogSlug,
      };
    })
    .filter((s) => Boolean(s.name));

  const rawResearch: any[] = mergedDetails?.research || [];
  const researchTasks: {
    task: string;
    reward: string;
    image?: string;
    isShinyAvailable?: boolean;
    rewardItems?: SpecialEventResearchRewardItem[];
  }[] = rawResearch
    .map((r) => ({
      task: extractLocalizedText(r?.task, validLang),
      reward: extractLocalizedText(r?.reward, validLang),
      image: typeof r?.image === 'string' ? r.image : undefined,
      isShinyAvailable: Boolean(r?.isShinyAvailable),
      rewardItems: Array.isArray(r?.rewardItems) ? r.rewardItems : undefined,
    }))
    .filter((r) => Boolean(r.task));

  const structuredBonusItems: any[] =
    rawBonuses.length > 0 && rawBonuses.some((b) => typeof b === 'object' && b !== null && (b.iconAsset || b.valueBadge || b.shortLabel || b.text))
      ? rawBonuses
      : bonuses;

  const intel = buildEventIntelligence(event, mergedDetails, validLang);
  const heroSpotlightPokemon =
    intel.archetype === 'gbl' || intel.archetype === 'announcement'
      ? []
      : intel.featuredPokemon.slice(0, 5);
  const isExpired = event.end ? new Date(event.end).getTime() < Date.now() : false;

  const relatedEvents = allEvents
    .filter((e) => e.eventID && e.eventID !== slug && isSitemapWorthyEvent(e))
    .slice(0, 6);

  const sanitizedEventForCard = sanitizeExternalMediaForSsr(event);
  const sanitizedDetailsForCard = sanitizeExternalMediaForSsr(mergedDetails);

  const dateRangeDisplay = event.end
    ? `${event.start?.replace('T', ' ').slice(0, 16)} – ${event.end?.replace('T', ' ').slice(0, 16)}`
    : event.start?.replace('T', ' ').slice(0, 16) || '';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Event',
        name: title,
        startDate: event.start,
        endDate: event.end,
        eventStatus: isExpired ? 'https://schema.org/EventCompleted' : 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
        location: { '@type': 'VirtualLocation', url: canonicalUrl },
        image: [bannerImage],
        description: intel.leadSummary || title,
        organizer: { '@type': 'Organization', name: 'Niantic / Scopely', url: 'https://pokemongolive.com' },
      },
      {
        '@type': 'Article',
        headline: `${title} | Pokémon GO`,
        description: intel.leadSummary || title,
        url: canonicalUrl,
        dateModified: '2026-12-02T12:00:00Z',
        author: { '@type': 'Person', name: 'David Faltus', url: `https://pogoevents.app/${validLang}/about` },
        publisher: {
          '@type': 'Organization',
          name: 'PoGo Events Tracker',
          logo: { '@type': 'ImageObject', url: 'https://pogoevents.app/logo-icon-1080.png' },
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: intel.faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: getBreadcrumbLabel('home', validLang), item: `https://pogoevents.app/${validLang}` },
          { '@type': 'ListItem', position: 2, name: title, item: canonicalUrl },
        ],
      },
    ],
  };

  return (
    <div className={`standalone-event-hub archetype-${intel.archetype}`}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />

      {/* Top Breadcrumb & Quick Links */}
      <nav aria-label="Breadcrumb" className="event-top-nav">
        <Link href={`/${validLang}`} className="event-nav-pill">
          ← {ui.backToCalendar}
        </Link>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link href={`/${validLang}/raids`} className="event-nav-pill cyan">
            ⚔️ {ui.activeRaids}
          </Link>
          <Link href={`/${validLang}/guides`} className="event-nav-pill accent">
            📚 {ui.strategyGuides}
          </Link>
        </div>
      </nav>

      {/* Hero Visual Header + Concise Factual Lead + Compact Action Bar */}
      <article className="seo-entity-summary event-hero-card">
        <div className="event-hero-visual">
          <EventHeroBannerImg
            src={heroBannerSrc}
            alt={title}
            fallbackBanner={getFallbackBannerForType(event.eventType)}
            className="event-hero-banner-img"
          />
          <div className="event-hero-scrim" />

          <div className="event-hero-inner">
            <div className="event-hero-meta">
              <div className="event-hero-badges-row">
                <span className="event-type-pill">{localizedHeading}</span>
                {dateRangeDisplay && <span className="event-hero-date-pill">📅 {dateRangeDisplay}</span>}
              </div>
              <h1 className="event-hero-title">{title}</h1>
            </div>

            {heroSpotlightPokemon.length > 0 && (
              <div className="event-hero-spotlight-strip" aria-label="Featured Pokémon">
                {heroSpotlightPokemon.map((fp) => {
                  const entry = POKEDEX_MAP[fp.dexId];
                  const monTypes = entry?.types?.slice(0, 2) || [];
                  const topMetaBadge =
                    fp.traits?.pve?.typeRank && fp.traits.pve.typeRank <= 15
                      ? `#${fp.traits.pve.typeRank} ${fp.traits.pve.attackType}`
                      : fp.traits?.pvp?.bestLeague && fp.traits.pvp.bestRank && fp.traits.pvp.bestRank <= 50
                        ? `${fp.traits.pvp.bestLeague === 'great' ? 'GL' : fp.traits.pvp.bestLeague === 'ultra' ? 'UL' : 'ML'} #${fp.traits.pvp.bestRank}`
                        : null;
                  const hundoCp =
                    fp.role === 'boss'
                      ? fp.traits?.cp?.lv20 || entry?.maxCp?.lv20
                      : fp.role === 'research'
                        ? fp.traits?.cp?.lv15 || entry?.maxCp?.lv15
                        : null;

                  return (
                    <Link
                      key={fp.key}
                      href={`/${validLang}/pokedex/${fp.slug}`}
                      className="event-hero-mon-pedestal"
                      title={fp.localizedName}
                    >
                      <PokemonArtworkImg
                        src={fp.imageUrl}
                        fallbackSrc={fp.fallbackUrl}
                        pokemonName={fp.name}
                        alt={fp.localizedName}
                        width={60}
                        height={60}
                        priority={true}
                        className="event-hero-mon-img"
                      />
                      <span className="event-hero-mon-name">
                        {fp.localizedName}
                        {fp.canBeShiny ? ' ✨' : ''}
                      </span>
                      {monTypes.length > 0 && (
                        <span className="event-hero-mon-types">
                          {monTypes.map((tp) => (
                            <TypeIcon key={tp} type={tp} size={12} />
                          ))}
                        </span>
                      )}
                      {(topMetaBadge || hundoCp) && (
                        <span className="event-hero-mon-stat">
                          {topMetaBadge || (
                            <span className="gold-hundo-text">
                              {fp.role === 'research' ? 'L15' : 'L20'} {hundoCp}
                            </span>
                          )}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="event-hero-body">
          {isExpired && (
            <div className="event-expired-banner">
              <span>
                ⏱️ {ui.endedPrefix} ({event.end?.slice(0, 10)}). {ui.endedSuffix}
              </span>
              <Link href={`/${validLang}`} className="event-expired-link">
                {ui.viewActiveEvents}
              </Link>
            </div>
          )}

          <p className="event-lead-summary">{intel.leadSummary}</p>

          {/* Compact Action Bar + Lazy Infographic PNG Export Drawer (replaces heavy embedded EventCard) */}
          <EventInfographicDrawer
            event={sanitizedEventForCard}
            lang={validLang}
            specialDetails={sanitizedDetailsForCard}
            searchString={intel.searchString}
          />
        </div>
      </article>

      {/* ── ARCHETYPE: SPOTLIGHT HOUR (Single-Screen Compact Card) ──────── */}
      {intel.archetype === 'spotlight' && intel.spotlightSummary && (
        <section className="standalone-event-card event-spotlight-card">
          <h2 className="event-section-heading">🔦 {ui.spotlightTitle}</h2>

          {intel.spotlightSummary.bonusLabel && (
            <div className="event-spotlight-bonus-pill">
              🎁 {intel.spotlightSummary.bonusLabel}
            </div>
          )}

          <div className="event-spotlight-mons-grid">
            {intel.spotlightSummary.pokemon.map((mon) => (
              <div
                key={`${mon.dexId}-${mon.name}`}
                className={`event-highlight-card ${mon.traits.tier === 'high-meta' ? 'tier-a' : ''}`}
              >
                <div className="event-highlight-head">
                  <PokemonArtworkImg
                    src={mon.imageUrl}
                    fallbackSrc={mon.fallbackUrl}
                    pokemonName={mon.name}
                    alt={mon.localizedName}
                    width={62}
                    height={62}
                  />
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 3px 0' }}>
                      <Link
                        href={`/${validLang}/pokedex/${mon.slug}`}
                        style={{ color: 'var(--text-primary)', textDecoration: 'none' }}
                      >
                        {mon.localizedName} (#{mon.dexId})
                      </Link>
                    </h3>
                    <div className="event-badges-row">
                      <span className={`event-trait-badge ${mon.canBeShiny ? 'extra-stardust' : 'costume'}`}>
                        {mon.canBeShiny ? ui.shinyAvailable : ui.shinyUnavailable}
                      </span>
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {mon.localizedTypes.join(' / ')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Smart 3-Tier Verdict */}
                {mon.traits.tier === 'none' ? (
                  <div className="event-spotlight-verdict-none">{ui.spotlightTierCVerdict}</div>
                ) : (
                  <div className="event-badges-row">
                    {mon.traits.highMetaReasons[validLang].map((reason, idx) => (
                      <span key={`hm-${idx}`} className="event-trait-badge meta">
                        ⚡ {reason}
                      </span>
                    ))}
                    {mon.traits.badges.map((b, idx) => (
                      <span key={`ub-${idx}`} className={`event-trait-badge ${b.type}`}>
                        {b.label[validLang] || b.label.en}
                      </span>
                    ))}
                  </div>
                )}

                <div className="event-highlight-meta">
                  <div>
                    <strong>{ui.megaCandyLabel}</strong>{' '}
                    <span style={{ color: 'var(--accent-color)', fontWeight: 700 }}>
                      {mon.recommendedMegas.join(', ')}
                    </span>
                  </div>
                  {mon.traits.tier !== 'none' && (
                    <div>
                      <strong>{ui.hundoLabel}</strong> Lv 20{' '}
                      <span className="gold-hundo-text">{mon.cpLv20} CP</span> • Lv 50{' '}
                      <strong>{mon.cpLv50} CP</strong>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── ARCHETYPE: GBL ROTATION ─────────────────────────────────────── */}
      {intel.archetype === 'gbl' && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">🏆 {ui.gblTitle}</h2>

          {intel.gblInfo && (
            <div className="event-gbl-leagues-bar">
              {intel.gblInfo.leagues.map((lgName, idx) => (
                <span key={idx} className="event-gbl-league-pill">
                  ⚔️ {lgName}
                </span>
              ))}
              {intel.gblInfo.stardustBonus4x && (
                <span className="event-gbl-dust-pill">✨ {ui.stardust4xLabel}</span>
              )}
            </div>
          )}

          {intel.gblBreakdowns.length > 0 && (
            <div className="event-gbl-grid">
              {intel.gblBreakdowns.map((lg) => (
                <div key={lg.leagueKey} className="event-fact-box">
                  <h3 className="event-fact-box-title cyan">{lg.leagueTitle}</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {lg.topPicks.map((p) => (
                      <div key={p.dexId} className="event-gbl-pick-row">
                        <div className="event-gbl-pick-left">
                          <PokemonArtworkImg
                            src={p.imageUrl}
                            fallbackSrc={p.fallbackUrl}
                            pokemonName={p.name}
                            alt={p.localizedName}
                            width={34}
                            height={34}
                          />
                          <div>
                            <strong>#{p.rank}</strong>{' '}
                            <Link
                              href={`/${validLang}/pokedex/${p.slug}`}
                              style={{ color: 'var(--text-primary)', fontWeight: 700, textDecoration: 'none' }}
                            >
                              {p.localizedName}
                            </Link>
                            {p.moveset && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.moveset}</div>
                            )}
                          </div>
                        </div>
                        <span style={{ fontWeight: 800, color: '#4ade80', whiteSpace: 'nowrap' }}>
                          {p.score} pt
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── CONFIRMED BONUSES & RESEARCH (Visual BonusIconPill Grid + Reward Thumbnails) ── */}
      {intel.archetype !== 'spotlight' &&
        (structuredBonusItems.length > 0 || researchTasks.length > 0) && (
          <section className="standalone-event-card">
            <div className="event-facts-grid">
              {structuredBonusItems.length > 0 && (
                <div className="event-fact-box">
                  <h2 className="event-fact-box-title green">🎁 {ui.bonusesTitle}</h2>
                  <div className="event-bonus-pills-web-grid">
                    {structuredBonusItems.map((b, i) => (
                      <BonusIconPill key={i} bonus={b} lang={validLang} theme="web" />
                    ))}
                  </div>
                </div>
              )}

              {researchTasks.length > 0 && (
                <div className="event-fact-box">
                  <h2 className="event-fact-box-title gold">📋 {ui.researchTitle}</h2>
                  <ul className="event-research-visual-list">
                    {researchTasks.slice(0, 8).map((r, i) => (
                      <li key={i} className="event-research-visual-row">
                        <span className="event-research-visual-task">{r.task}</span>
                        {r.rewardItems && r.rewardItems.length > 0 ? (
                          <div className="event-research-reward-chips">
                            {r.rewardItems.slice(0, 4).map((item, ri) => (
                              <span key={ri} className="event-research-reward-pill">
                                <PokemonArtworkImg
                                  src={
                                    item.kind === 'item'
                                      ? item.image
                                      : getPokemonArtworkWithFallback(item.name, false).imageUrl
                                  }
                                  fallbackSrc={item.image}
                                  pokemonName={item.name}
                                  alt={item.name}
                                  width={24}
                                  height={24}
                                />
                                <span>
                                  {item.kind === 'pokemon'
                                    ? getPokemonName(item.name, validLang)
                                    : item.name}
                                  {item.isShinyAvailable ? ' ✨' : ''}
                                </span>
                                {item.l15MaxCp && (
                                  <strong className="gold-hundo-text event-research-l15">
                                    L15 {item.l15MaxCp}
                                  </strong>
                                )}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="event-research-reward-pill">
                            {r.image && (
                              <img src={r.image} alt="" width={20} height={20} style={{ objectFit: 'contain' }} />
                            )}
                            <span>
                              {r.reward}
                              {r.isShinyAvailable ? ' ✨' : ''}
                            </span>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

      {/* ── 4★+ RAID & GIGANTAMAX / 5★ MAX BOSS BREAKDOWNS (Strict 4★+ Gate) ── */}
      {intel.bossBreakdowns.length > 0 && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">
            ⚔️ {intel.archetype === 'max' ? ui.maxBossBreakdownTitle : ui.bossBreakdownTitle}
          </h2>
          <div className="event-boss-stack">
            {intel.bossBreakdowns.map((boss) => (
              <div key={`${boss.dexId}-${boss.name}`} className="event-boss-card">
                <div className="event-boss-header">
                  <div className="event-boss-identity">
                    <PokemonArtworkImg
                      src={boss.imageUrl}
                      fallbackSrc={boss.fallbackUrl}
                      pokemonName={boss.name}
                      alt={boss.localizedName}
                      width={62}
                      height={62}
                    />
                    <div>
                      <h3 className="event-boss-title">
                        <span className={`event-trait-badge ${boss.isMaxBattle ? 'tier-max' : 'tier-boss'}`}>
                          {boss.tierLabel}
                        </span>
                        <Link href={`/${validLang}/pokedex/${boss.slug}`}>
                          {boss.localizedName} (#{boss.dexId}) {boss.canBeShiny ? '✨' : ''}
                        </Link>
                      </h3>

                      {/* Variant-Accurate Meta Verdict & Uniqueness Badges */}
                      <div className="event-badges-row">
                        {boss.traits.highMetaReasons[validLang].map((r, idx) => (
                          <span key={`r-${idx}`} className="event-trait-badge meta">
                            ⚡ {r}
                          </span>
                        ))}
                        {boss.traits.badges
                          .filter((b) => b.type !== 'special-form')
                          .map((b, idx) => (
                            <span key={`b-${idx}`} className={`event-trait-badge ${b.type}`}>
                              {b.label[validLang] || b.label.en}
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/${validLang}/pokedex/${boss.slug}`}
                    style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--cyan-accent)', textDecoration: 'none' }}
                  >
                    {ui.pokedexLink}
                  </Link>
                </div>

                {/* Boss KPI Strip */}
                <div className="event-kpi-strip">
                  <div className="event-kpi-cell">
                    <span className="event-kpi-label">{ui.typeLabel}</span>
                    <span className="event-kpi-value">{boss.localizedTypes.join(' / ')}</span>
                  </div>
                  <div className="event-kpi-cell">
                    <span className="event-kpi-label">{ui.hundoLv20}</span>
                    <span className="event-kpi-value gold-hundo-text">{boss.cpLv20} CP</span>
                  </div>
                  {boss.isMaxBattle && boss.mpCost ? (
                    <div className="event-kpi-cell">
                      <span className="event-kpi-label">{ui.mpCostLabel}</span>
                      <span className="event-kpi-value">{boss.mpCost} MP</span>
                    </div>
                  ) : (
                    <div className="event-kpi-cell">
                      <span className="event-kpi-label">{ui.hundoLv25}</span>
                      <span className="event-kpi-value gold-hundo-text">{boss.cpLv25} CP</span>
                    </div>
                  )}
                  {boss.weatherBoosts.length > 0 && !boss.isMaxBattle && (
                    <div className="event-kpi-cell">
                      <span className="event-kpi-label">{ui.weatherLabel}</span>
                      <span className="event-kpi-value">{boss.weatherBoosts.join(' • ')}</span>
                    </div>
                  )}
                  <div className="event-kpi-cell">
                    <span className="event-kpi-label">{ui.lobbyLabel}</span>
                    <span className="event-kpi-value">{boss.recommendedTrainers}</span>
                  </div>
                </div>

                <p className="event-weakness-row">
                  <strong>{ui.weaknessesLabel}</strong> {boss.weaknesses.join(', ')}
                  {boss.pveSummary && (
                    <>
                      {' '}
                      • <strong>PvE:</strong> {boss.pveSummary}
                    </>
                  )}
                  {boss.maxSummary && (
                    <>
                      {' '}
                      • <strong>Max:</strong> {boss.maxSummary}
                    </>
                  )}
                </p>

                {boss.counters.length > 0 && (
                  <div className="event-counter-table-wrap">
                    <table className="event-counter-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>{ui.counterCol}</th>
                          <th>{ui.fastMoveCol}</th>
                          <th>{ui.chargedMoveCol}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {boss.counters.map((c, idx) => (
                          <tr key={idx}>
                            <td style={{ fontWeight: 700 }}>{idx + 1}</td>
                            <td>
                              <Link href={`/${validLang}/pokedex/${c.slug}`} className="event-counter-poke-cell">
                                <PokemonArtworkImg
                                  src={c.imageUrl}
                                  fallbackSrc={c.fallbackUrl}
                                  pokemonName={c.name}
                                  alt={c.localizedName}
                                  width={28}
                                  height={28}
                                />
                                <span>{c.localizedName}</span>
                              </Link>
                            </td>
                            <td>{c.fastMove}</td>
                            <td>{c.chargedMove}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 1★ / 3★ RAID & 1★–3★ DYNAMAX COMPACT ROWS (No counter tables, no lobby bloat) ── */}
      {intel.compactBosses.length > 0 && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">
            {intel.archetype === 'max' ? `⚡ ${ui.compactMaxTitle}` : `🛡️ ${ui.compactBossTitle}`}
          </h2>
          <div className="event-compact-boss-list">
            {intel.compactBosses.map((b) => (
              <Link
                key={`${b.dexId}-${b.name}`}
                href={`/${validLang}/pokedex/${b.slug}`}
                className="event-compact-boss-row"
              >
                <PokemonArtworkImg
                  src={b.imageUrl}
                  fallbackSrc={b.fallbackUrl}
                  pokemonName={b.name}
                  alt={b.localizedName}
                  width={50}
                  height={50}
                />
                <div className="event-compact-boss-info">
                  <div className="event-compact-boss-top">
                    <span className={`event-trait-badge ${b.isMaxBattle ? 'tier-max' : 'tier-boss'}`}>
                      {b.tierLabel}
                    </span>
                    <span className="event-compact-boss-name">
                      {b.localizedName} {b.canBeShiny ? '✨' : ''}
                    </span>
                  </div>
                  <div className="event-compact-boss-stats">
                    100% IV: <strong className="gold-hundo-text">{b.cpLv20} CP</strong>
                    {b.isMaxBattle && b.mpCost
                      ? ` • ${b.mpCost} MP`
                      : ` / ${b.cpLv25} CP (WB)`}
                  </div>
                  {b.traits.badges.length > 0 && (
                    <div className="event-badges-row">
                      {b.traits.badges
                        .filter((badge) => !(b.isMaxBattle && badge.type === 'special-form'))
                        .map((badge, idx) => (
                          <span key={idx} className={`event-trait-badge ${badge.type}`}>
                            {badge.label[validLang] || badge.label.en}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── MULTI-DAY SCHEDULE BREAKDOWN (Day 1 / Day 2 — only when daySchedules[] exists) ── */}
      {Array.isArray(mergedDetails?.daySchedules) && mergedDetails.daySchedules.length >= 2 && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">📅 {ui.dayScheduleTitle}</h2>
          <div className="event-day-schedules-grid">
            {mergedDetails.daySchedules.map((day: any) => {
              const dayLabel = extractLocalizedText(day.label, validLang) || `Day ${day.dayIndex}`;
              const daySubtitle = extractLocalizedText(day.subtitle, validLang);
              const hrs = day.startTime && day.endTime ? `${day.startTime}–${day.endTime}` : day.startTime || '';
              return (
                <div key={day.dayIndex} className="event-fact-box event-day-schedule-card">
                  <div className="event-day-schedule-head">
                    <h3 className="event-fact-box-title cyan" style={{ margin: 0 }}>
                      {dayLabel}
                    </h3>
                    {hrs && <span className="event-day-time-pill">🕒 {hrs}</span>}
                  </div>
                  {daySubtitle && <p className="event-day-schedule-sub">{daySubtitle}</p>}
                  {Array.isArray(day.spawns) && day.spawns.length > 0 && (
                    <div className="event-spawn-chips-grid">
                      {day.spawns.map((sp: any, sIdx: number) => {
                        const enName = typeof sp === 'string' ? sp : extractLocalizedText(sp?.name || sp, 'en');
                        const displayName = getPokemonName(enName, validLang) || enName;
                        const art = getPokemonArtworkWithFallback(enName, false);
                        const catalogSlug = art.dexId && POKEDEX_MAP[art.dexId] ? POKEDEX_MAP[art.dexId].slug : null;
                        const chip = (
                          <>
                            <PokemonArtworkImg
                              src={art.imageUrl}
                              fallbackSrc={art.fallbackUrl}
                              pokemonName={enName}
                              alt={displayName}
                              width={28}
                              height={28}
                            />
                            <span>
                              {displayName}
                              {sp?.isShinyAvailable !== false ? ' ✨' : ''}
                            </span>
                          </>
                        );
                        return catalogSlug ? (
                          <Link key={`${enName}-${sIdx}`} href={`/${validLang}/pokedex/${catalogSlug}`} className="event-spawn-chip">
                            {chip}
                          </Link>
                        ) : (
                          <span key={`${enName}-${sIdx}`} className="event-spawn-chip">
                            {chip}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── FEATURED ATTACKS (Factual Move Strip) ───────────────────────── */}
      {intel.featuredAttacks.length > 0 && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">⚡ {ui.attacksTitle}</h2>
          <div className="event-attacks-grid">
            {intel.featuredAttacks.map((fa, idx) => {
              const inner = (
                <>
                  <PokemonArtworkImg
                    src={fa.imageUrl}
                    fallbackSrc={fa.fallbackUrl}
                    pokemonName={fa.pokemonName}
                    alt={fa.localizedName}
                    width={42}
                    height={42}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {fa.localizedName}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--cyan-accent)', fontWeight: 700 }}>
                      {fa.moveName}
                      {fa.isEliteMove ? ` (${ui.eliteMoveTag})` : ''}
                    </div>
                  </div>
                </>
              );
              return fa.slug ? (
                <Link key={`${fa.pokemonName}-${idx}`} href={`/${validLang}/pokedex/${fa.slug}`} className="event-attack-chip">
                  {inner}
                </Link>
              ) : (
                <div key={`${fa.pokemonName}-${idx}`} className="event-attack-chip">
                  {inner}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── TIER A (HIGH-META) & TIER B (UNIQUE) HIGHLIGHT CARDS (Tier C Omitted!) ── */}
      {intel.spawnBreakdowns.length > 0 && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">🎯 {ui.highlightsTitle}</h2>
          <div className="event-highlights-grid">
            {intel.spawnBreakdowns.map((sp) => (
              <div
                key={`${sp.dexId}-${sp.name}`}
                className={`event-highlight-card ${sp.tier === 'high-meta' ? 'tier-a' : ''}`}
              >
                <div className="event-highlight-head">
                  <PokemonArtworkImg
                    src={sp.imageUrl}
                    fallbackSrc={sp.fallbackUrl}
                    pokemonName={sp.name}
                    alt={sp.localizedName}
                    width={52}
                    height={52}
                  />
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: '0.98rem', fontWeight: 800, margin: '0 0 2px 0' }}>
                      <Link
                        href={`/${validLang}/pokedex/${sp.slug}`}
                        style={{ color: 'var(--text-primary)', textDecoration: 'none' }}
                      >
                        {sp.localizedName} {sp.canBeShiny ? '✨' : ''}
                      </Link>
                    </h3>
                    <div style={{ fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                      {sp.localizedTypes.join(' / ')} • Lv 50: <strong>{sp.cpLv50} CP</strong>
                    </div>
                  </div>
                </div>

                <div className="event-badges-row">
                  {sp.traits.highMetaReasons[validLang].map((reason, idx) => (
                    <span key={`r-${idx}`} className="event-trait-badge meta">
                      ⚡ {reason}
                    </span>
                  ))}
                  {sp.badges.map((badge, idx) => (
                    <span key={`b-${idx}`} className={`event-trait-badge ${badge.type}`}>
                      {badge.label[validLang] || badge.label.en}
                    </span>
                  ))}
                </div>

                {sp.tier === 'high-meta' && (
                  <div className="event-highlight-meta">
                    {sp.pveSummary && (
                      <div>
                        <strong>PvE:</strong> {sp.pveSummary}
                      </div>
                    )}
                    {sp.pvpSummary && (
                      <div>
                        <strong>PvP:</strong> {sp.pvpSummary}
                      </div>
                    )}
                    {sp.maxSummary && (
                      <div>
                        <strong>Max:</strong> {sp.maxSummary}
                      </div>
                    )}
                    <div>
                      <strong>{ui.hundoLabel}</strong> Lv 15 <strong>{sp.cpLv15}</strong> • Lv 20{' '}
                      <strong className="gold-hundo-text">{sp.cpLv20}</strong>
                    </div>
                    <div className="event-filter-chip">{sp.hundoFilterString}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── COMPACT WILD SPAWN ROSTER CHIPS (Includes Tier C mons cleanly without card bloat) ── */}
      {intel.archetype === 'full-event' && spawns.length > 0 && (
        <section className="standalone-event-card">
          <h2 className="event-section-heading">🌿 {ui.wildSpawnsTitle}</h2>
          <div className="event-spawn-chips-grid">
            {spawns.map((s, idx) => {
              const chipBody = (
                <>
                  <PokemonArtworkImg
                    src={s.imageUrl}
                    fallbackSrc={s.fallbackUrl}
                    pokemonName={s.rawName}
                    alt={s.name}
                    width={32}
                    height={32}
                  />
                  <span>
                    {s.name}
                    {s.canBeShiny ? ' ✨' : ''}
                  </span>
                </>
              );
              return s.slug ? (
                <Link
                  key={`${s.rawName}-${idx}`}
                  href={`/${validLang}/pokedex/${s.slug}`}
                  className="event-spawn-chip"
                >
                  {chipBody}
                </Link>
              ) : (
                <span key={`${s.rawName}-${idx}`} className="event-spawn-chip">
                  {chipBody}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* Related Events Internal Navigation */}
      {relatedEvents.length > 0 && (
        <section className="standalone-event-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <h2 className="event-section-heading" style={{ margin: 0 }}>
              🗓️ {ui.relatedTitle}
            </h2>
            <Link
              href={`/${validLang}`}
              style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-color)', textDecoration: 'none' }}
            >
              {ui.viewFullCalendar}
            </Link>
          </div>
          <div className="event-related-grid">
            {relatedEvents.map((rel) => (
              <Link
                key={rel.eventID}
                href={`/${validLang}/events/${rel.eventID}`}
                className="event-related-card"
              >
                <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--cyan-accent)', marginBottom: '4px' }}>
                  {getLocalizedEventHeading(rel, validLang)} • {rel.start?.slice(0, 10)}
                </div>
                <div style={{ fontSize: '0.9rem', fontWeight: 750, color: 'var(--text-primary)' }}>
                  {rel.localizedName?.[validLang] || rel.name}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
