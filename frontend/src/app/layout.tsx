import React from 'react';
import Script from 'next/script';
import { Outfit, Figtree } from 'next/font/google';
import { NavigatorProvider } from '@/hooks/useAppNavigate';
import { ThemeProvider } from '@/context/ThemeContext';
import { AdSenseScript } from '@/components/AdSenseScript';
import '../index.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';

const outfit = Outfit({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-outfit',
});

const figtree = Figtree({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '600', '700', '800'],
  display: 'swap',
  variable: '--font-figtree',
});

export const metadata: Metadata = {
  title: 'Pokémon GO Event Tracker - Live Events, Raid Bosses & Team GO Rocket',
  description: 'Track live and upcoming Pokémon GO events, raid bosses, Team GO Rocket lineups, egg hatches, and active bonuses in real time.',
  keywords: ['Pokémon GO', 'events', 'raid boss', 'Team GO Rocket', 'pogo guides', 'pogo tracker', 'pokemongo'],
  authors: [{ name: 'David Faltus', url: 'https://pogoevents.app/cs/about' }],
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico' }
    ],
    apple: '/favicon.svg',
  },
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0F1A2B',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="dark" className={`${outfit.variable} ${figtree.variable}`} suppressHydrationWarning>
      <head suppressHydrationWarning>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <meta name="google-adsense-account" content="ca-pub-8800056915088711" />
        <link rel="describedby" href="/llms.txt" type="text/plain" title="LLM Context & Agent API" />
        {/* Google Consent Mode v2 defaults for EEA/UK/CH prior to Google tags and IAB TCF v2.2 CMP */}
        <Script
          id="google-consent-mode-v2"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('consent', 'default', {
                ad_storage: 'denied',
                ad_user_data: 'denied',
                ad_personalization: 'denied',
                analytics_storage: 'denied',
                region: ['AT','BE','BG','CH','CY','CZ','DE','DK','EE','ES','FI','FR','GB','GR','HR','HU','IE','IS','IT','LI','LT','LU','LV','MT','NL','NO','PL','PT','RO','SE','SI','SK'],
                wait_for_update: 1500
              });
              gtag('set', 'ads_data_redaction', true);
            `,
          }}
        />
        {/* Sync <html lang> and theme cleanly before hydration to avoid locale mismatch on /cs, /ja, /ru */}
        <Script
          id="theme-and-lang-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var seg = (window.location.pathname || '').split('/')[1];
                  if (seg === 'cs' || seg === 'en' || seg === 'ja' || seg === 'ru') {
                    document.documentElement.setAttribute('lang', seg);
                  }
                  var saved = localStorage.getItem('pogo_tracker_theme');
                  if (saved === 'light') {
                    document.documentElement.setAttribute('data-theme', 'light');
                    document.documentElement.classList.add('light-mode');
                    var applyBodyLight = function() {
                      if (document.body) {
                        document.body.classList.add('light-mode');
                        return true;
                      }
                      return false;
                    };
                    if (!applyBodyLight()) {
                      if (typeof MutationObserver !== 'undefined') {
                        var obs = new MutationObserver(function() {
                          if (applyBodyLight()) obs.disconnect();
                        });
                        obs.observe(document.documentElement, { childList: true });
                      }
                      document.addEventListener('DOMContentLoaded', applyBodyLight, { once: true });
                    }
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className={figtree.className} suppressHydrationWarning>
        {/* Google Tag (gtag.js) - loads G-MKGYZSS7GK only for non-admin, non-localhost, non-excluded browsers */}
        <Script id="google-analytics" strategy="lazyOnload">
          {`
            (function() {
              try {
                var GA_ID = 'G-MKGYZSS7GK';
                var path = (window.location.pathname || '').toLowerCase();
                var host = (window.location.hostname || '').toLowerCase();
                var isAdminPath = /(^|\\/)admin(\\/|$)/.test(path);
                var isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
                var isAllowedProdHost = host === 'pogoevents.app' || host === 'www.pogoevents.app';
                var ua = (navigator.userAgent || '').toLowerCase();
                var isAutomatedBrowser =
                  Boolean(navigator.webdriver) ||
                  /headlesschrome|phantomjs|playwright|puppeteer|selenium|webdriver|bytespider|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|diffbot|ccbot|meta-externalagent/.test(ua) ||
                  (window.outerWidth === 0 && window.outerHeight === 0);
                var isBrowserExcluded = false;
                try {
                  isBrowserExcluded =
                    localStorage.getItem('pogo_ga_exclude') === '1' ||
                    Boolean(localStorage.getItem('pogo_admin_token'));
                } catch (e) {}

                if (isAdminPath || isLocalHost || !isAllowedProdHost || isAutomatedBrowser || isBrowserExcluded) {
                  window['ga-disable-' + GA_ID] = true;
                  return;
                }

                window.dataLayer = window.dataLayer || [];
                function gtag(){window.dataLayer.push(arguments);}
                window.gtag = window.gtag || gtag;
                window.gtag('js', new Date());
                window.gtag('config', GA_ID);

                var ga = document.createElement('script');
                ga.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
                ga.async = true;
                document.head.appendChild(ga);
              } catch (e) {}
            })();
          `}
        </Script>

        <div id="root">
          <NavigatorProvider>
            <ThemeProvider>
              <AdSenseScript />
              {children}
            </ThemeProvider>
          </NavigatorProvider>
        </div>
      </body>
    </html>
  );
}
