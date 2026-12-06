import fs from 'node:fs';
import path from 'node:path';
import { API_BASE_URL, CLOUD_RUN_BACKEND_URL } from '@/config';
import { isSitemapWorthyEvent } from '@/utils/eventIntelligenceHelper';

export const dynamic = 'force-static';
export const revalidate = 3600;

function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

function readLocalFallbackEvents(): any[] {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'fallback', 'events.json'),
    path.resolve(process.cwd(), '..', 'backend', 'data', 'events.json'),
    path.resolve(process.cwd(), '..', 'backend', 'events_list_cache.json'),
    path.resolve(process.cwd(), '..', 'backend', 'custom_events.json'),
  ];
  const merged: any[] = [];
  const seen = new Set<string>();
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const list = Array.isArray(parsed) ? parsed : parsed?.events || parsed?.data || [];
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const id = item?.eventID || item?.id;
        if (id && !seen.has(id)) {
          seen.add(id);
          merged.push(item);
        }
      }
    } catch {
      // ignore missing fallback files
    }
  }
  return merged;
}

export async function GET() {
  const baseUrl = 'https://pogoevents.app';
  let events: any[] = [];

  const sources = Array.from(new Set([`${API_BASE_URL}/api/events`, `${CLOUD_RUN_BACKEND_URL}/api/events`]));
  for (const src of sources) {
    try {
      const res = await fetch(src, { next: { revalidate: 3600 } });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data?.events || [];
        if (list.length > 0) {
          events = list;
          break;
        }
      }
    } catch {
      // try next source
    }
  }

  if (events.length === 0) {
    events = readLocalFallbackEvents();
  }

  const worthyEvents = events.filter(isSitemapWorthyEvent).slice(0, 30);
  const now = new Date().toUTCString();

  const itemsXml = worthyEvents
    .map((event) => {
      const title =
        event.localizedName?.cs ||
        (typeof event.name === 'object' ? (event.name.cs || event.name.en) : event.name) ||
        'Pokémon GO Událost';
      const slug = event.eventID || event.id || '';
      const link = `${baseUrl}/cs/events/${slug}`;
      const pubDate = event.start ? new Date(event.start).toUTCString() : now;
      const startShort = event.start ? String(event.start).slice(0, 10) : '';
      const endShort = event.end ? String(event.end).slice(0, 10) : '';
      const editorialDesc = event.editorialSummary?.cs || event.editorialSummary?.en;
      const fallbackDesc = `Strategický průvodce událostí ${title} v Pokémon GO${startShort ? ` (${startShort}${endShort ? ` – ${endShort}` : ''})` : ''}: aktivní herní bonusy, doporučení counteri, 100% IV tabulky a tipy pro trenéry.`;
      const desc = (editorialDesc ? String(editorialDesc).split('\n')[0] : fallbackDesc).trim();
      const category = event.eventType || 'Event';

      return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <description>${escapeXml(desc)}</description>
      <category>${escapeXml(category)}</category>
      <pubDate>${pubDate}</pubDate>
    </item>`;
    })
    .join('\n');

  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Pokémon GO Event Tracker - Live Události</title>
    <link>${baseUrl}/cs</link>
    <description>Aktuální a nadcházející události, Community Days, Raid Days a redakční strategické průvodce v Pokémon GO.</description>
    <language>cs</language>
    <lastBuildDate>${now}</lastBuildDate>
    <atom:link href="${baseUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${itemsXml}
  </channel>
</rss>`;

  return new Response(rssXml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
