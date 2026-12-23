'use client';

import React, { useEffect, useState } from 'react';
import type { Language } from '@/data/translations';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const GLOBAL_ERROR_COPY: Record<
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
    badge: 'Kritická chyba aplikace',
    title: 'Aplikaci se nepodařilo načíst',
    description:
      'Došlo k neočekávané chybě v rozhraní aplikace. Zkuste stránku obnovit nebo se vrátit na úvodní stránku.',
    retry: 'Obnovit stránku',
    home: 'Úvodní stránka',
  },
  en: {
    badge: 'Application Error',
    title: 'Unable to load the application',
    description:
      'A critical error occurred while loading the application. Try reloading the view or return to the homepage.',
    retry: 'Reload Page',
    home: 'Go to Homepage',
  },
  ja: {
    badge: 'アプリケーションエラー',
    title: 'アプリを読み込めませんでした',
    description:
      'アプリケーションの読み込み中に重大なエラーが発生しました。再読み込みするか、トップページへ戻ってください。',
    retry: '再読み込み',
    home: 'ホームへ戻る',
  },
  ru: {
    badge: 'Критическая ошибка',
    title: 'Не удалось загрузить приложение',
    description:
      'Произошла критическая ошибка при загрузке приложения. Попробуйте обновить страницу или вернуться на главную.',
    retry: 'Обновить страницу',
    home: 'На главную',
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

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const [lang, setLang] = useState<Language>(() => detectLanguage());

  useEffect(() => {
    console.error('[GlobalErrorBoundary]', error);
  }, [error]);

  const copy = GLOBAL_ERROR_COPY[lang] || GLOBAL_ERROR_COPY.en;

  return (
    <html lang={lang} data-theme="dark">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          backgroundColor: '#0F1A2B',
          backgroundImage:
            'radial-gradient(circle at 86% 0%, rgba(42, 117, 187, 0.22), transparent 480px), linear-gradient(165deg, #17325A, #0F1A2B 55%, #0B1120)',
          color: '#FFFFFF',
          fontFamily: "'Figtree', 'Outfit', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          boxSizing: 'border-box',
        }}
      >
        <main
          role="alert"
          style={{
            width: '100%',
            maxWidth: '520px',
            background: 'linear-gradient(160deg, #1E3354, #18253D)',
            border: '1px solid #2F456B',
            borderRadius: '20px',
            padding: '32px 28px',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '6px 14px',
              borderRadius: '999px',
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#f87171',
              fontSize: '0.78rem',
              fontWeight: 700,
              marginBottom: '18px',
            }}
          >
            {copy.badge}
          </div>

          <h1
            style={{
              margin: '0 0 12px 0',
              fontSize: '1.55rem',
              fontWeight: 800,
              color: '#f8fafc',
              lineHeight: 1.25,
            }}
          >
            {copy.title}
          </h1>

          <p
            style={{
              margin: '0 0 24px 0',
              fontSize: '0.94rem',
              color: '#cbd5e1',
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
                padding: '11px 22px',
                borderRadius: '12px',
                border: '2px solid #FFCB05',
                background: 'linear-gradient(135deg, #2468AD 0%, #164488 100%)',
                color: '#ffffff',
                fontSize: '0.92rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 8px 20px rgba(42, 117, 187, 0.35)',
              }}
            >
              {copy.retry}
            </button>

            <a
              href={`/${lang}/events`}
              style={{
                padding: '11px 22px',
                borderRadius: '12px',
                border: '1px solid #2F456B',
                background: '#1A2942',
                color: '#FFFFFF',
                fontSize: '0.92rem',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              {copy.home}
            </a>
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
                      ? '1.5px solid #FFCB05'
                      : '1px solid #2F456B',
                  background:
                    lang === code ? 'linear-gradient(135deg, #2468AD 0%, #164488 100%)' : '#1A2942',
                  color: '#FFFFFF',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </main>
      </body>
    </html>
  );
}
