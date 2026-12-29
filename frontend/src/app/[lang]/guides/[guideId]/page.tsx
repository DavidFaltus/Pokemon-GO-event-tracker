import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuidesView } from '@/components/GuidesView';
import type { Language } from '@/data/translations';
import { GUIDES_DATA, type GuideArticle } from '@/data/guidesData';
import { buildAlternates, getBreadcrumbLabel, safeJsonLd } from '@/utils/seoHelper';
import { API_BASE_URL } from '@/config';

export const revalidate = 3600;

const isProductionBuild = process.env.NEXT_PHASE === 'phase-production-build';
const buildGuideCache = new Map<string, Promise<GuideArticle | undefined>>();

const getGuide = cache(async function getGuide(guideId: string): Promise<GuideArticle | undefined> {
  if (isProductionBuild) {
    const cached = buildGuideCache.get(guideId);
    if (cached) return cached;
  }

  const run = (async (): Promise<GuideArticle | undefined> => {
    const localMatch = GUIDES_DATA.find((g) => g.slug === guideId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/guides/${guideId}`, { next: { revalidate: 300 } });
      if (res.ok) {
        const remote = await res.json();
        if (remote && remote.slug) {
          return localMatch ? { ...localMatch, ...remote } : remote;
        }
      }
    } catch {
      // fallback to local
    }
    return localMatch;
  })();

  if (isProductionBuild) {
    buildGuideCache.set(guideId, run);
  }

  return run;
});

export async function generateStaticParams() {
  const languages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const mergedMap = new Map<string, GuideArticle>();
  GUIDES_DATA.forEach((g) => mergedMap.set(g.slug, g));

  try {
    const res = await fetch(`${API_BASE_URL}/api/guides`, { next: { revalidate: 3600 } });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        data.forEach((g: GuideArticle) => {
          if (g && g.slug) {
            const local = mergedMap.get(g.slug);
            mergedMap.set(g.slug, local ? { ...local, ...g } : g);
          }
        });
      }
    }
  } catch {
    // Offline build fallback
  }

  const allGuides = Array.from(mergedMap.values());
  const params: { lang: Language; guideId: string }[] = [];
  languages.forEach((lang) => {
    allGuides.forEach((guide) => {
      params.push({ lang, guideId: guide.slug });
    });
  });

  return params;
}

interface PageProps {
  params: Promise<{ lang: Language; guideId: string }>;
}

function getGuideMarkdownEndpoint(slug: string): string | undefined {
  if (slug === 'egg-hatching-guide') return 'https://pogoevents.app/api/agent/eggs.md';
  if (slug === 'field-research-tasks-guide') return 'https://pogoevents.app/api/agent/research.md';
  if (slug === 'rocket-leaders-giovanni-guide') return 'https://pogoevents.app/api/agent/rocket.md';
  if (slug === 'raid-battles-counter-guide') return 'https://pogoevents.app/api/agent/raids.md';
  return undefined;
}

function buildGuideMetaTitle(rawTitle: string, lang: Language): string {
  const trimmed = rawTitle.trim();
  if (/pogo events/i.test(trimmed)) return trimmed;
  // Keep titles crisp so Google never truncates mid-hook (~50-62 chars Latin/Cyrillic, ~30-36 chars JA)
  if (lang === 'ja') {
    return trimmed.length <= 24 ? `${trimmed} | PoGo Events` : trimmed;
  }
  return trimmed.length <= 48 ? `${trimmed} | PoGo Events` : trimmed;
}

function toPlainFaqText(input: string): string {
  return input
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[•👉🇯🇵⚡🔥❄️✨🏆]/g, ' ')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateAtSentence(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen);
  const lastSentence = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('。'),
  );
  if (lastSentence >= Math.floor(maxLen * 0.55)) {
    return slice.slice(0, lastSentence + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice).trim();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const unwrappedParams = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrappedParams.lang as Language) ? (unwrappedParams.lang as Language) : 'cs';
  const guideId = unwrappedParams.guideId;

  const guide = await getGuide(guideId);
  if (!guide) {
    return {
      title: 'Guide Not Found | PoGo Events',
      description: 'Guide not found.',
      robots: { index: false, follow: false },
    };
  }

  const title = guide.title[lang] || guide.title.en;
  const metaTitle = buildGuideMetaTitle(title, lang);
  const subtitle = guide.subtitle[lang] || guide.subtitle.en;
  const canonicalUrl = `https://pogoevents.app/${lang}/guides/${guide.slug}`;

  const ogImageUrl = guide.imageUrl
    ? (guide.imageUrl.startsWith('http') ? guide.imageUrl : `https://pogoevents.app${guide.imageUrl}`)
    : 'https://pogoevents.app/logo-banner.jpg';

  return {
    title: metaTitle,
    description: subtitle,
    alternates: buildAlternates(lang, `/guides/${guide.slug}`, getGuideMarkdownEndpoint(guide.slug)),
    openGraph: {
      title: metaTitle,
      description: subtitle,
      url: canonicalUrl,
      type: 'article',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
  };
}

export default async function IndividualGuidePage({ params }: PageProps) {
  const unwrappedParams = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrappedParams.lang as Language) ? (unwrappedParams.lang as Language) : 'cs';
  const guideId = unwrappedParams.guideId;

  const guide = await getGuide(guideId);
  if (!guide) {
    notFound();
  }

  const title = guide.title[lang] || guide.title.en;
  const subtitle = guide.subtitle[lang] || guide.subtitle.en;
  const canonicalUrl = `https://pogoevents.app/${lang}/guides/${guide.slug}`;

  const tipPrefix: Record<Language, string> = {
    cs: 'Tip:',
    en: 'Tip:',
    ja: 'ポイント：',
    ru: 'Совет:',
  };

  const faqItems = (guide.sections || [])
    .filter((sec) => (sec.heading?.[lang] || sec.heading?.en) && (sec.content?.[lang] || sec.content?.en))
    .slice(0, 4)
    .map((sec) => {
      const rawHeading = (sec.heading[lang] || sec.heading.en).replace(/^\d+\.\s*/, '').trim();
      const bodyPlain = toPlainFaqText(sec.content[lang] || sec.content.en);
      const tipsArr = sec.tips?.[lang] || sec.tips?.en;
      const firstTip = tipsArr && tipsArr.length > 0 ? toPlainFaqText(tipsArr[0]) : '';
      const combined = firstTip && bodyPlain.length < 240
        ? `${bodyPlain} ${tipPrefix[lang]} ${firstTip}`
        : bodyPlain;

      return {
        '@type': 'Question',
        name: rawHeading,
        acceptedAnswer: {
          '@type': 'Answer',
          text: truncateAtSentence(combined, 380),
        },
      };
    });

  const ogImageUrl = guide.imageUrl
    ? (guide.imageUrl.startsWith('http') ? guide.imageUrl : `https://pogoevents.app${guide.imageUrl}`)
    : 'https://pogoevents.app/logo-banner.jpg';

  const isoDate = guide.updatedAt ? `${guide.updatedAt}T12:00:00Z` : '2026-12-08T12:00:00Z';

  const graphNodes: Record<string, unknown>[] = [
    {
      '@type': 'Article',
      headline: title,
      description: subtitle,
      image: ogImageUrl,
      url: canonicalUrl,
      datePublished: isoDate,
      dateModified: isoDate,
      inLanguage: lang,
      author: {
        '@type': 'Person',
        name: guide.author || 'David Faltus',
        url: `https://pogoevents.app/${lang}/about`,
      },
      publisher: {
        '@type': 'Organization',
        name: 'Pokémon GO Event Tracker',
        url: 'https://pogoevents.app',
        logo: {
          '@type': 'ImageObject',
          url: 'https://pogoevents.app/logo-icon-1080.png',
        },
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: getBreadcrumbLabel('home', lang),
          item: `https://pogoevents.app/${lang}`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: getBreadcrumbLabel('guides', lang),
          item: `https://pogoevents.app/${lang}/guides`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: title,
          item: canonicalUrl,
        },
      ],
    },
  ];

  if (faqItems.length > 0) {
    graphNodes.push({
      '@type': 'FAQPage',
      inLanguage: lang,
      mainEntity: faqItems,
    });
  }

  const jsonLdGraph = {
    '@context': 'https://schema.org',
    '@graph': graphNodes,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLdGraph) }}
      />
      <GuidesView lang={lang} initialArticleSlug={guideId} />
    </>
  );
}
