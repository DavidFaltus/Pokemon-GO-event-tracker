import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'PoGo Events – Pokémon GO Event Tracker & Strategy Guides',
  description: 'Select your preferred language for Pokémon GO live events, raid boss counters, Team GO Rocket lineups, and editorial strategy guides.',
  robots: { index: false, follow: true },
  alternates: {
    canonical: 'https://pogoevents.app/en',
    languages: {
      cs: 'https://pogoevents.app/cs',
      en: 'https://pogoevents.app/en',
      ja: 'https://pogoevents.app/ja',
      ru: 'https://pogoevents.app/ru',
      'x-default': 'https://pogoevents.app/en',
    },
  },
};

const LANG_OPTIONS = [
  { code: 'en', label: 'English', subtitle: 'Live Events, Raid Counters & Guides' },
  { code: 'cs', label: 'Čeština', subtitle: 'Živé události, Raidy, Rakeťáci & Průvodce' },
  { code: 'ja', label: '日本語', subtitle: 'イベント・レイド対策・GOロケット団ガイド' },
  { code: 'ru', label: 'Русский', subtitle: 'События, Рейд-боссы, Команда R и Гайды' },
] as const;

export default function RootLanguageRedirectPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        backgroundColor: 'var(--bg-body, #0F1A2B)',
        color: 'var(--text-primary, #FFFFFF)',
      }}
    >
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function() {
              try {
                if (typeof window !== 'undefined' && (window.location.pathname === '/' || window.location.pathname === '')) {
                  var saved = localStorage.getItem('pogo_tracker_lang');
                  var target = (saved === 'cs' || saved === 'en' || saved === 'ja' || saved === 'ru') ? saved : 'en';
                  window.location.replace('/' + target);
                }
              } catch (e) {}
            })();
          `,
        }}
      />
      <div
        className="card"
        style={{
          maxWidth: '540px',
          width: '100%',
          padding: '28px',
          borderRadius: '18px',
          border: '1px solid var(--border-color, #2F456B)',
          background: 'var(--surface-card, linear-gradient(160deg, #1E3354, #18253D))',
          textAlign: 'center',
        }}
      >
        <h1 style={{ fontSize: '1.5rem', fontWeight: 850, margin: '0 0 8px 0' }}>
          PoGo Events Tracker
        </h1>
        <p style={{ margin: '0 0 20px 0', fontSize: '0.9rem', color: 'var(--text-muted, #A9BAD6)' }}>
          Choose your language to open the live Pokémon GO event tracker and strategy hub.
        </p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
            alignItems: 'start',
          }}
        >
          {LANG_OPTIONS.map((item) => (
            <Link
              key={item.code}
              href={`/${item.code}`}
              style={{
                display: 'block',
                padding: '14px 16px',
                borderRadius: '14px',
                border: '1px solid var(--border-color, #2F456B)',
                backgroundColor: 'var(--surface-recessed, #0F1A2B)',
                textDecoration: 'none',
                color: 'inherit',
                textAlign: 'left',
              }}
            >
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary, #FFFFFF)' }}>
                {item.label} →
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #A9BAD6)', marginTop: '4px' }}>
                {item.subtitle}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
