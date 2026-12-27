import type { Metadata } from 'next';
import type { Language } from '@/data/translations';
import { SocialLinksHubView } from '@/components/SocialLinksHubView';
import { buildAlternates } from '@/utils/seoHelper';

const VALID_LANGS: Language[] = ['cs', 'en', 'ja', 'ru'];

export function generateStaticParams() {
  return VALID_LANGS.map((lang) => ({ lang }));
}

const META_COPY: Record<Language, { title: string; description: string }> = {
  en: {
    title: 'Quick Links & Live Events | PoGo Events Tracker',
    description:
      'Jump straight to live Pokémon GO events, 100% IV raid counters, copy-paste search strings, and daily Pokédle.',
  },
  ja: {
    title: '公式リンク・開催中イベントまとめ | PoGo Events Tracker',
    description:
      'ポケモンGOの開催中イベント、レイド対策ランキング、検索フィルター生成、毎日遊べるPokédleへワンタップでアクセス。',
  },
  cs: {
    title: 'Rychlé odkazy & Aktivní eventy | PoGo Events Tracker',
    description:
      'Rychlý rozcestník na aktuální Pokémon GO eventy, raid countery, generátor filtrů a denní Pokédle.',
  },
  ru: {
    title: 'Быстрые ссылки и активные ивенты | PoGo Events Tracker',
    description:
      'Быстрый переход к текущим ивентам Pokémon GO, контр-пикам рейдов, генератору фильтров и ежедневному Pokédle.',
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang: raw } = await params;
  const lang: Language = VALID_LANGS.includes(raw as Language) ? (raw as Language) : 'en';
  const copy = META_COPY[lang];
  return {
    title: copy.title,
    description: copy.description,
    alternates: buildAlternates(lang, '/links'),
  };
}

export default async function SocialLinksPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang: raw } = await params;
  const lang: Language = VALID_LANGS.includes(raw as Language) ? (raw as Language) : 'en';
  return <SocialLinksHubView lang={lang} />;
}
