import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  const disallowed = [
    '/admin',
    '/*/admin',
    '/render',
    '/render/',
    '/api/private/',
    '/*/soutez',
    '/*/soutez/',
    '/cs/soutez',
    '/cs/soutez/',
  ];

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: disallowed,
      },
      {
        userAgent: [
          'OAI-SearchBot',
          'ChatGPT-User',
          'GPTBot',
          'Claude-SearchBot',
          'Claude-User',
          'ClaudeBot',
          'Claude-Web',
          'PerplexityBot',
          'Perplexity-User',
          'Google-Extended',
          'Applebot-Extended',
          'Amazonbot',
          'Mediapartners-Google',
        ],
        allow: ['/', '/api/agent/', '/llms.txt', '/llms-full.txt'],
        disallow: disallowed,
      },
      {
        userAgent: [
          'Bytespider',
          'CCBot',
          'Meta-ExternalAgent',
          'PetalBot',
          'AhrefsBot',
          'SemrushBot',
          'MJ12bot',
          'DotBot',
          'BLEXBot',
          'DataForSeoBot',
          'Diffbot',
        ],
        disallow: '/',
      },
    ],
    sitemap: [
      'https://pogoevents.app/sitemap.xml',
      'https://pogoevents.app/sitemap-core.xml',
      'https://pogoevents.app/sitemap-pokedex.xml',
      'https://pogoevents.app/sitemap-guides.xml',
      'https://pogoevents.app/sitemap-events.xml',
      'https://pogoevents.app/sitemap-raids-rocket.xml',
    ],
  };
}
