import type { Metadata } from 'next';
import { PokemonRankingsView } from '@/components/PokemonRankingsView';
import { SectionEditorialGuide } from '@/components/SectionEditorialGuide';
import type { Language } from '@/data/translations';
import { buildAlternates, getBreadcrumbLabel, safeJsonLd } from '@/utils/seoHelper';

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
  const canonicalUrl = `https://pogoevents.app/${lang}/rankings`;

  const titles: Record<Language, string> = {
    cs: 'Pokémon GO PvE Tier List & Nejlepší Útočníci do Raidů (2026)',
    en: 'Pokémon GO PvE Tier List & Best Raid Attackers (2026)',
    ja: 'ポケモンGO 最強ランキング（PvEレイド・PvP・マックスバトル 2026）',
    ru: 'Pokémon GO PvE Тир-лист и лучшие атакующие для рейдов (2026)',
  };

  const descriptions: Record<Language, string> = {
    cs: 'Aktuální 2026 Pokémon GO PvE Tier List nejlepších útočníků do raidů (ER/DPS), Mega, Shadow, Max Battles, PvP žebříčky (Great/Ultra/Master) a 100% IV CP.',
    en: 'Updated 2026 Pokémon GO PvE Tier List & Best Raid Attackers ranked by ER/DPS, plus Mega, Shadow, Max Battles, PvP League rankings & 100% IV CP charts.',
    ja: '【2026最新】ポケモンGO最強ランキング完全版。PvEレイドアタッカー（ER/DPS順）、メガ・シャドウ、マックスバトル、PvP各リーグ最強個体と100%個体値CP表を網羅。',
    ru: 'Актуальный тир-лист Pokémon GO (2026): лучшие PvE атакующие для рейдов по ER/DPS, Мега, Shadow, Max Battles, рейтинги PvP лиг и таблицы 100% IV CP.',
  };

  return {
    title: titles[lang] || titles.en,
    description: descriptions[lang] || descriptions.en,
    alternates: buildAlternates(lang, '/rankings'),
    openGraph: {
      title: titles[lang] || titles.en,
      description: descriptions[lang] || descriptions.en,
      url: canonicalUrl,
      images: [{ url: 'https://pogoevents.app/logo-banner.jpg', width: 1200, height: 630, alt: 'Rankings' }]
    }
  };
}

export default async function RankingsPage({ params }: PageProps) {
  const unwrappedParams = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrappedParams.lang as Language) ? (unwrappedParams.lang as Language) : 'cs';
  const canonicalUrl = `https://pogoevents.app/${lang}/rankings`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        name: 'Pokémon GO PvE & PvP Rankings Database (PoGo Events ER & PvP Stat Product)',
        description: 'Comprehensive tier list and rankings of all Pokémon GO attackers, Mega evolutions, Shadow Pokémon, and PvP leagues.',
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
          { '@type': 'ListItem', position: 2, name: getBreadcrumbLabel('rankings', lang), item: canonicalUrl },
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
      <PokemonRankingsView lang={lang} />
      <SectionEditorialGuide section="rankings" lang={lang} />
    </>
  );
}
