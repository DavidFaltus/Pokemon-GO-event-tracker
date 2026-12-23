'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import type { Language } from '@/data/translations';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const ERROR_COPY: Record<
  Language,
  {
    badge: string;
    title: string;
    description: string;
    retry: string;
    home: string;
  }
> = {
  cs: {
    badge: 'Neočekávaná chyba',
    title: 'Něco se pokazilo',
    description:
      'Při načítání této stránky došlo k neočekávané chybě. Můžete akci zkusit znovu nebo se vrátit na přehled událostí.',
    retry: 'Zkusit znovu',
    home: 'Zpět na události',
  },
  en: {
    badge: 'Unexpected Error',
    title: 'Something went wrong',
    description:
      'An unexpected error occurred while rendering this view. You can try again or return to the live events overview.',
    retry: 'Try Again',
    home: 'Back to Events',
  },
  ja: {
    badge: '予期しないエラー',
    title: '問題が発生しました',
    description:
      'このページの表示中に予期しないエラーが発生しました。再試行するか、イベント一覧に戻ってください。',
    retry: '再試行',
    home: 'イベント一覧へ戻る',
  },
  ru: {
    badge: 'Непредвиденная ошибка',
    title: 'Что-то пошло не так',
    description:
      'При загрузке этой страницы произошла непредвиденная ошибка. Попробуйте повторить действие или вернитесь к списку событий.',
    retry: 'Повторить',
    home: 'К событиям',
  },
};

function detectLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  const seg = (window.location.pathname || '').split('/')[1]?.toLowerCase();
  if (seg === 'cs' || seg === 'en' || seg === 'ja' || seg === 'ru') {
    return seg;
  }
  return 'cs';
}

export default function AppError({ error, reset }: ErrorPageProps) {
  const [lang, setLang] = useState<Language>(() => detectLanguage());

  useEffect(() => {
    console.error('[AppErrorBoundary]', error);
  }, [error]);

  const copy = ERROR_COPY[lang] || ERROR_COPY.en;

  return (
    <main
      role="alert"
      style={{
        minHeight: '70vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
      }}
    >
      <section
        style={{
          width: '100%',
          maxWidth: '540px',
          background: 'var(--surface-card, linear-gradient(160deg, #1E3354, #18253D))',
          border: '1px solid var(--border-color, #2F456B)',
          borderRadius: '20px',
          padding: '32px 28px',
          boxShadow: 'var(--surface-shadow, 0 12px 32px rgba(0, 0, 0, 0.28))',
          backdropFilter: 'blur(14px)',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            borderRadius: '999px',
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#f87171',
            fontSize: '0.78rem',
            fontWeight: 700,
            marginBottom: '18px',
          }}
        >
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{copy.badge}</span>
        </div>

        <h1
          style={{
            margin: '0 0 12px 0',
            fontSize: '1.55rem',
            fontWeight: 800,
            color: 'var(--text-primary, #f8fafc)',
            lineHeight: 1.25,
          }}
        >
          {copy.title}
        </h1>

        <p
          style={{
            margin: '0 0 24px 0',
            fontSize: '0.94rem',
            color: 'var(--text-muted, #cbd5e1)',
            lineHeight: 1.6,
          }}
        >
          {copy.description}
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '12px',
          }}
        >
          <button
            type="button"
            onClick={() => reset()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 20px',
              borderRadius: '12px',
              border: '2px solid var(--pkm-yellow, #FFCB05)',
              background: 'var(--pkm-active-gradient, linear-gradient(135deg, #2468AD 0%, #164488 100%))',
              color: '#ffffff',
              fontSize: '0.92rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 8px 20px rgba(42, 117, 187, 0.34)',
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>{copy.retry}</span>
          </button>

          <Link
            href={`/${lang}/events`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 20px',
              borderRadius: '12px',
              border: '1px solid var(--border-color, #2F456B)',
              background: 'var(--surface-control, #1A2942)',
              color: 'var(--text-primary, #FFFFFF)',
              fontSize: '0.92rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <Home size={16} aria-hidden="true" />
            <span>{copy.home}</span>
          </Link>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '6px',
            marginTop: '22px',
          }}
          aria-label="Language"
        >
          {(['cs', 'en', 'ja', 'ru'] as Language[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              style={{
                padding: '4px 10px',
                borderRadius: '8px',
                border:
                  lang === code
                    ? '1.5px solid var(--pkm-yellow, #FFCB05)'
                    : '1px solid var(--border-color, #2F456B)',
                background:
                  lang === code
                    ? 'var(--pkm-active-gradient, linear-gradient(135deg, #2468AD 0%, #164488 100%))'
                    : 'var(--surface-control, #1A2942)',
                color: lang === code ? '#FFFFFF' : 'var(--text-secondary, #F4F6FB)',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
