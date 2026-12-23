import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPokedexEntryById, getPokedexEntryBySlug } from '@/data/pokedexCatalog';
import type { Language } from '@/data/translations';

export const revalidate = 3600;

export async function generateStaticParams() {
  const languages: Language[] = ['cs', 'en', 'ja', 'ru'];
  return languages.map((lang) => ({ lang, id: '1' }));
}

interface PokemonLegacyPageProps {
  params: Promise<{
    lang: Language;
    id: string;
  }>;
}

const REDIRECT_LABELS: Record<Language, { heading: string; bodyBefore: string; bodyAfter: string; cta: string }> = {
  cs: {
    heading: 'Přesměrovávám do Pokédexu...',
    bodyBefore: 'Profil Pokémona ',
    bodyAfter: ' se nyní nachází v našem kompletním Pokédexu.',
    cta: 'Přejít do Pokédexu →',
  },
  en: {
    heading: 'Redirecting to Pokédex...',
    bodyBefore: 'The Pokémon profile for ',
    bodyAfter: ' has moved to our complete Pokédex.',
    cta: 'Open Pokédex Profile →',
  },
  ja: {
    heading: 'ポケモン図鑑へリダイレクトしています...',
    bodyBefore: '',
    bodyAfter: ' の詳細プロフィールは完全図鑑ページへ移動しました。',
    cta: '図鑑ページを開く →',
  },
  ru: {
    heading: 'Перенаправление в Покедекс...',
    bodyBefore: 'Профиль покемона ',
    bodyAfter: ' теперь находится в нашем полном Покедексе.',
    cta: 'Открыть в Покедексе →',
  },
};

export async function generateMetadata({ params }: PokemonLegacyPageProps): Promise<Metadata> {
  const { lang, id } = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const validLang: Language = validLanguages.includes(lang as Language) ? (lang as Language) : 'en';
  const entry = getPokedexEntryById(id) || getPokedexEntryBySlug(id);

  if (!entry) {
    return {
      title: 'Pokémon Not Found | Pokémon GO Event Tracker',
      robots: { index: false, follow: false },
    };
  }

  const targetPath = `/${validLang}/pokedex/${entry.slug}`;
  const targetUrl = `https://pogoevents.app${targetPath}`;

  return {
    title: `${entry.names[validLang] || entry.names.en} – Pokédex`,
    robots: { index: false, follow: true },
    alternates: {
      canonical: targetUrl,
    },
    other: {
      refresh: `0; url=${targetPath}`,
    },
  };
}

export default async function LegacyPokemonRedirectPage({ params }: PokemonLegacyPageProps) {
  const { lang, id } = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const validLang: Language = validLanguages.includes(lang as Language) ? (lang as Language) : 'en';

  const entry = getPokedexEntryById(id) || getPokedexEntryBySlug(id);
  if (!entry) {
    notFound();
  }

  const targetPath = `/${validLang}/pokedex/${entry.slug}`;
  const labels = REDIRECT_LABELS[validLang] || REDIRECT_LABELS.en;
  const displayName = entry.names[validLang] || entry.names.en;

  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: `if (typeof window !== 'undefined') { window.location.replace(${JSON.stringify(targetPath)}); }`,
        }}
      />
      <div
        style={{
          minHeight: '60vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div
          style={{
            background: 'var(--surface-card, var(--bg-card))',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '32px',
            maxWidth: '460px',
            textAlign: 'center',
            boxShadow: 'var(--surface-shadow)',
          }}
        >
          <h2 style={{ fontSize: '1.25rem', marginBottom: '12px', color: 'var(--text-primary)' }}>
            {labels.heading}
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '20px' }}>
            {labels.bodyBefore}
            <strong>{displayName}</strong>
            {labels.bodyAfter}
          </p>
          <Link
            href={targetPath}
            style={{
              display: 'inline-block',
              background: 'var(--pkm-active-gradient, var(--accent-gradient))',
              border: '2px solid var(--pkm-yellow, #FFCB05)',
              color: '#FFFFFF',
              padding: '10px 22px',
              borderRadius: '24px',
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 4px 14px rgba(42, 117, 187, 0.34)',
            }}
          >
            {labels.cta}
          </Link>
        </div>
      </div>
    </>
  );
}
