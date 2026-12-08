import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { RocketGuide } from '@/components/RocketGuide';
import { SectionEditorialGuide } from '@/components/SectionEditorialGuide';
import type { Language } from '@/data/translations';
import { buildAlternates, getBreadcrumbLabel } from '@/utils/seoHelper';
import { API_BASE_URL } from '@/config';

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
  const canonicalUrl = `https://pogoevents.app/${lang}/rocket`;

  const titles: Record<Language, string> = {
    cs: 'Team GO Rocket Sestavy & Counters (Prosinec 2026) | PoGo',
    en: 'Team GO Rocket Lineups & Counters (December 2026) | PoGo',
    ja: 'GOロケット団 対策・手持ち一覧【2026年12月最新】サカキ＆リーダー',
    ru: 'Команда GO Rocket: Составы и контры (Декабрь 2026) | PoGo',
  };

  const descriptions: Record<Language, string> = {
    cs: 'Aktuální sestavy Team GO Rocket (Prosinec 2026): nejlepší counters na Giovanniho, Cliffa, Sierru, Arla i řadové Grunty, slabosti a Shiny Shadow odměny.',
    en: 'Updated December 2026 Team GO Rocket lineups & best counters for Giovanni, Cliff, Sierra, Arlo & Grunts. Beat shields fast and farm Shiny Shadow Pokémon.',
    ja: '【2026年12月最新】ポケモンGOのGOロケット団ボス（サカキ）、リーダー（クリフ・シエラ・アルロ）、したっぱの手持ちと最強対策パーティ、色違いシャドウ報酬を網羅。',
    ru: 'Актуальные составы Team GO Rocket (Декабрь 2026): лучшие контр-покемоны против Джованни, Клиффа, Сиерры, Арло и пехотинцев, слабости и шайни-награды.',
  };

  return {
    title: titles[lang] || titles.en,
    description: descriptions[lang] || descriptions.en,
    alternates: buildAlternates(lang, '/rocket', 'https://pogoevents.app/api/agent/rocket.md'),
    openGraph: {
      title: titles[lang] || titles.en,
      description: descriptions[lang] || descriptions.en,
      url: canonicalUrl,
      images: [{ url: 'https://pogoevents.app/logo-banner.jpg', width: 1200, height: 630, alt: titles[lang] || titles.en }],
    },
  };
}

function readLocalRocketFallback() {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'fallback', 'rocket.json'),
    path.resolve(process.cwd(), '..', 'backend', 'data', 'rocket.json'),
    path.resolve(process.cwd(), '..', 'backend', 'rocket_cache.json'),
    path.resolve(process.cwd(), 'backend', 'data', 'rocket.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed && parsed.giovanni) return parsed;
    } catch {
      // ignore invalid cache file
    }
  }
  return undefined;
}

async function getInitialRocketData() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/rocket`, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      if (data && data.giovanni) return data;
    }
  } catch {}
  return readLocalRocketFallback();
}

export default async function RocketPage({ params }: PageProps) {
  const unwrappedParams = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrappedParams.lang as Language) ? (unwrappedParams.lang as Language) : 'cs';
  const canonicalUrl = `https://pogoevents.app/${lang}/rocket`;
  const initialRocketData = await getInitialRocketData();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        name: 'Team GO Rocket Lineups & Counters Database (Giovanni, Cliff, Sierra, Arlo, Grunts)',
        description: 'Live Team GO Rocket lineups, Shadow Pokémon encounter rewards, and optimal counter teams in Pokémon GO.',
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
          { '@type': 'ListItem', position: 2, name: getBreadcrumbLabel('rocket', lang), item: canonicalUrl },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <RocketGuide lang={lang} initialRocketData={initialRocketData} />
      <SectionEditorialGuide section="rocket" lang={lang} />
    </>
  );
}
