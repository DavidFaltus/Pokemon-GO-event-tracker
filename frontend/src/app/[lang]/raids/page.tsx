import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { RaidView } from '@/components/RaidView';
import { SectionEditorialGuide } from '@/components/SectionEditorialGuide';
import type { Language } from '@/data/translations';
import { buildAlternates, getBreadcrumbLabel, safeJsonLd } from '@/utils/seoHelper';
import { sanitizeExternalMediaForSsr } from '@/utils/imageResolver';
import { API_BASE_URL } from '@/config';
import { sortRaidBossesDescending, type MaxBattleBoss } from '@/utils/raidTierUtils';

export const revalidate = 300;

export function generateStaticParams() {
  return [
    { lang: 'cs' },
    { lang: 'en' },
    { lang: 'ja' },
    { lang: 'ru' },
  ];
}

interface PageProps {
  params: Promise<{ lang: Language }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const unwrappedParams = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrappedParams.lang as Language) ? (unwrappedParams.lang as Language) : 'cs';
  const canonicalUrl = `https://pogoevents.app/${lang}/raids`;

  const titles: Record<Language, string> = {
    cs: 'Aktuální Raid Bossi & Přehled Counterů (2026) | Pokémon GO Event Tracker',
    en: 'Current Raid Bosses & Best Counters Guide (2026) | Pokémon GO Event Tracker',
    ja: '現在のレイドボス＆最強対策ポケモン一覧 (2026) | Pokémon GO',
    ru: 'Текущие Рейд-боссы и лучшие контр-покемоны (2026) | Pokémon GO',
  };

  const descriptions: Record<Language, string> = {
    cs: 'Kompletní přehled aktuálních 1-Star, 3-Star, 5-Star, Mega a Shadow Raid Bossů v Pokémon GO včetně 100% IV CP hodnot, slabostí a nejlepších counterů.',
    en: 'Complete guide to active 1-Star, 3-Star, 5-Star, Mega, and Shadow Raid Bosses in Pokémon GO with 100% IV CP charts, weaknesses, and recommended counters.',
    ja: 'Pokémon GOの現在開催中の星1・星3・星5（伝説）・メガ・シャドウレイドボス一覧。弱点タイプ、100% IV CP、おすすめ対策ポケモンをリアルタイム更新。',
    ru: 'Полный список текущих боссов рейдов 1*, 3*, 5*, Мега и Теневых рейдов в Pokémon GO с таблицами 100% IV CP, уязвимостями и лучшими контр-покемонами.',
  };

  return {
    title: titles[lang] || titles.en,
    description: descriptions[lang] || descriptions.en,
    alternates: buildAlternates(lang, '/raids', 'https://pogoevents.app/api/agent/raids.md'),
    openGraph: {
      title: titles[lang] || titles.en,
      description: descriptions[lang] || descriptions.en,
      url: canonicalUrl,
      images: [{ url: 'https://pogoevents.app/logo-banner.jpg', width: 1200, height: 630, alt: titles[lang] || titles.en }],
    },
  };
}

function readLocalRaidFallback() {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'fallback', 'raids.json'),
    path.resolve(process.cwd(), '..', 'backend', 'data', 'raids.json'),
    path.resolve(process.cwd(), '..', 'backend', 'raids_cache.json'),
    path.resolve(process.cwd(), 'backend', 'data', 'raids.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const list = Array.isArray(parsed) ? parsed : parsed?.raids || parsed?.bosses || parsed?.data;
      if (Array.isArray(list) && list.length > 0) {
        return sortRaidBossesDescending(sanitizeExternalMediaForSsr(list));
      }
    } catch {
      // ignore invalid cache file
    }
  }
  return undefined;
}

async function getInitialRaidBosses() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/raids`, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return sortRaidBossesDescending(sanitizeExternalMediaForSsr(data));
      }
    }
  } catch {}
  return readLocalRaidFallback();
}

function readLocalMaxBattlesFallback(): MaxBattleBoss[] {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'fallback', 'max-battles.json'),
    path.resolve(process.cwd(), '..', 'backend', 'data', 'max-battles.json'),
    path.resolve(process.cwd(), 'backend', 'data', 'max-battles.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const list = Array.isArray(parsed) ? parsed : parsed?.maxBattles || parsed?.bosses || parsed?.data;
      if (Array.isArray(list)) {
        return sanitizeExternalMediaForSsr(list) as MaxBattleBoss[];
      }
    } catch {
      // ignore invalid or missing fallback file
    }
  }
  return [];
}

async function getInitialMaxBattles(): Promise<MaxBattleBoss[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/max-battles`, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : data?.maxBattles || data?.bosses || data?.data;
      if (Array.isArray(list)) {
        return sanitizeExternalMediaForSsr(list) as MaxBattleBoss[];
      }
    }
  } catch {}
  return readLocalMaxBattlesFallback();
}

export default async function RaidsPage({ params }: PageProps) {
  const unwrappedParams = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrappedParams.lang as Language) ? (unwrappedParams.lang as Language) : 'cs';
  const canonicalUrl = `https://pogoevents.app/${lang}/raids`;
  const [initialBosses, initialMaxBosses] = await Promise.all([
    getInitialRaidBosses(),
    getInitialMaxBattles(),
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        name: 'Pokémon GO Active Raid Bosses & Counters Database',
        description: 'Live rotation of Tier 1, Tier 3, Tier 5 Legendary, Mega, and Shadow Raid Bosses in Pokémon GO with CP ranges and optimal counter lineups.',
        url: canonicalUrl,
        license: `https://pogoevents.app/${lang}/terms`,
        creator: {
          '@type': 'Organization',
          name: 'PoGo Events Tracker',
          url: 'https://pogoevents.app',
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: getBreadcrumbLabel('home', lang), item: `https://pogoevents.app/${lang}` },
          { '@type': 'ListItem', position: 2, name: getBreadcrumbLabel('raids', lang), item: canonicalUrl },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <RaidView lang={lang} initialBosses={initialBosses} initialMaxBosses={initialMaxBosses} />
      <SectionEditorialGuide section="raids" lang={lang} />
    </>
  );
}
