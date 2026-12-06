'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const ADSENSE_CLIENT_ID = 'ca-pub-8800056915088711';
const ADSENSE_SCRIPT_ID = 'google-adsense-head-script';

/**
 * Strict editorial whitelist for Google AdSense.
 * Explicitly excludes root apex redirect (`/`), thin utility/game pages (`/pokedle`, `/filter`, `/friends`),
 * noindex Pokédex/Type templates (`/pokedex/[slug]`, `/types/[type]`, `/rankings/attackers-*`),
 * legal/admin/settings/download pages, and micro/canceled event stubs.
 */
const ALLOWED_ADSENSE_PATTERNS: RegExp[] = [
  // Language homepages with editorial hub
  /^\/(cs|en|ja|ru)\/?$/,
  // Original editorial guides hub & individual articles
  /^\/(cs|en|ja|ru)\/guides(\/[^/]+)?\/?$/,
  // Curated event strategy guides (further filtered by EXCLUDED_EVENT_SLUG_PATTERNS below)
  /^\/(cs|en|ja|ru)\/events\/[^/]+\/?$/,
  // Raid hub & raid boss counter guides
  /^\/(cs|en|ja|ru)\/raids(\/[^/]+)?\/?$/,
  // Team GO Rocket hub & leader guides
  /^\/(cs|en|ja|ru)\/rocket(\/[^/]+)?\/?$/,
  // Rankings hub & indexable category guides (excludes noindex attackers-* routes)
  /^\/(cs|en|ja|ru)\/rankings(\/(?!attackers-)[^/]+)?\/?$/,
];

const EXCLUDED_EVENT_SLUG_PATTERNS: RegExp[] = [
  /cancell?ed/i,
  /\/events\/default-event\/?$/i,
  /\/events\/gbl-/i,
  /\/events\/max-mondays-/i,
  /\/events\/raid-hour-/i,
  /\/events\/.*raidhour/i,
  /\/events\/pokemon-?spotlight-?hour/i,
  /\/events\/.*spotlight/i,
  /\/events\/.*(adidas|duolingo|amazon|prime-gaming|verizon|starbucks|mcdonalds)/i,
  /\/events\/(january|february|march|april|may|june|july|august|september|october|november|december)-communityday202[6789]/i,
  /\/events\/(super-mega-)?raid-day-(january|february|march|april|may|june|july|august|september|october|november|december)/i,
  /\/events\/(max-battle|hatch)-day-(january|february|march|april|may|june|july|august|september|october|november|december)/i,
  /\/events\/minior-showers-.*-202[789]/i,
];

/**
 * Route-aware Google AdSense eligibility check using a strict editorial whitelist.
 */
export function isAdSenseEligiblePath(pathname: string | null): boolean {
  if (!pathname) return false;
  const clean = pathname.split('?')[0].split('#')[0].toLowerCase();

  const matchesWhitelist = ALLOWED_ADSENSE_PATTERNS.some((pattern) => pattern.test(clean));
  if (!matchesWhitelist) return false;

  if (EXCLUDED_EVENT_SLUG_PATTERNS.some((pattern) => pattern.test(clean))) {
    return false;
  }

  return true;
}

export const AdSenseScript: React.FC = () => {
  const pathname = usePathname();
  const eligible = isAdSenseEligiblePath(pathname);

  useEffect(() => {
    if (!eligible || typeof document === 'undefined') return;
    if (document.getElementById(ADSENSE_SCRIPT_ID)) return;

    const script = document.createElement('script');
    script.id = ADSENSE_SCRIPT_ID;
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`;
    script.crossOrigin = 'anonymous';
    document.head.appendChild(script);
  }, [eligible]);

  return null;
};
