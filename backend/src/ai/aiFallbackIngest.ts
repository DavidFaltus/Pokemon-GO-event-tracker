import * as cheerio from 'cheerio';
import { Language, MonthlyScheduleData, SpecialEventDetails } from '../types';
import { normalizeSpecialEventDetailsQuality } from '../ingest/eventDataNormalization';

export const GEMINI_PRIMARY_MODEL = 'gemini-2.5-flash';
export const GEMINI_LITE_MODEL = 'gemini-2.5-flash-lite';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface ConfidenceEvaluation {
  confidenceScore: number; // 0.0 to 1.0
  triggersFallback: boolean;
  reasons: string[];
}

export interface GeminiEventExtractionResult {
  eventID: string;
  name: string;
  eventType: string;
  heading: string;
  start: string | null;
  end: string | null;
  officialLink: string;
  localizedName: Record<Language, string>;
  editorialSummary: Record<Language, string>;
  localizedBonuses: Record<Language, string[]>;
  details: SpecialEventDetails;
  modelUsed: string;
}

export function evaluateParsingConfidence(
  details: SpecialEventDetails,
  totalSectionsCount: number = 0,
  rawHtml?: string
): ConfidenceEvaluation {
  const reasons: string[] = [];
  let score = 1.0;

  const bonusesCount = details.bonuses?.length || 0;
  const spawnsCount = details.spawns?.length || 0;
  const debutsCount = details.debuts?.length || 0;
  const raidsCount = details.raids?.length || 0;
  const eggsCount = details.eggs?.length || 0;
  const researchCount = details.research?.length || 0;

  const totalItems =
    bonusesCount + spawnsCount + debutsCount + raidsCount + eggsCount + researchCount;

  // 1. Low Extraction Yield on Major Event
  const isMajorEvent =
    (details.eventID || '').includes('fest') ||
    (details.eventID || '').includes('tour') ||
    (details.eventID || '').includes('season');
  if (isMajorEvent && totalItems < 3) {
    score -= 0.4;
    reasons.push('Low extraction yield on major event structure');
  }

  // 2. No items extracted at all
  if (totalItems === 0) {
    score -= 0.6;
    reasons.push('Zero items parsed from document');
  }

  // 3. Novel Game Mechanics Detection
  if (rawHtml) {
    const rawLower = rawHtml.toLowerCase();
    const novelKeywords = [
      'gigantamax max battle',
      'fusion energy',
      'city-wide stamp rally',
      'twitch drops timed research',
      'branching special research',
      'adventure effects'
    ];

    for (const kw of novelKeywords) {
      if (rawLower.includes(kw)) {
        reasons.push(`Detected novel gameplay mechanic: "${kw}"`);
      }
    }
  }

  void totalSectionsCount;
  const confidenceScore = Math.max(0.0, Math.min(1.0, score));
  const triggersFallback = confidenceScore < 0.75;

  return {
    confidenceScore,
    triggersFallback,
    reasons
  };
}

/**
 * Preprocesses raw HTML by stripping ads, scripts, nav, footer, styles,
 * and converting semantic headings/lists/paragraphs into compact Markdown/text.
 * Reduces Gemini input token usage by ~60-75%.
 */
export function cleanHtmlForAiIngest(rawHtml: string): string {
  if (!rawHtml) return '';
  if (!/<[a-z][\s\S]*>/i.test(rawHtml)) {
    return rawHtml.replace(/\s+/g, ' ').trim();
  }

  const $ = cheerio.load(rawHtml);
  $(
    'script, style, nav, footer, header, iframe, noscript, svg, picture, form, button, .ad, .ads, .advertisement, .cookie-banner, .social-share'
  ).remove();

  const root = $('main, article, .event-container, [role="main"]').first();
  const container = root.length ? root : $('body');

  const lines: string[] = [];
  const seen = new Set<string>();

  container.find('h1, h2, h3, h4, p, li, time').each((_, el) => {
    const tag = el.tagName?.toLowerCase() || '';
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!text || text.length < 2) return;
    if (seen.has(text)) return;
    seen.add(text);

    if (tag === 'h1') lines.push(`# ${text}`);
    else if (tag === 'h2') lines.push(`## ${text}`);
    else if (tag === 'h3' || tag === 'h4') lines.push(`### ${text}`);
    else if (tag === 'li') lines.push(`- ${text}`);
    else lines.push(text);
  });

  if (lines.length === 0) {
    return container.text().replace(/\s+/g, ' ').trim();
  }

  return lines.join('\n');
}

function getApiKey(explicitKey?: string): string | null {
  const key = explicitKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_KEY || '';
  const trimmed = key.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function callGeminiJson<T>(
  model: string,
  prompt: string,
  apiKey: string,
  options?: {
    thinkingBudget?: number;
    temperature?: number;
    inlineImages?: Array<{ mimeType: string; data: string }>;
  }
): Promise<T | null> {
  const generationConfig: Record<string, any> = {
    responseMimeType: 'application/json',
    temperature: options?.temperature ?? 0.35
  };

  // Gemini 2.5 Flash supports explicit thinkingConfig (thinkingBudget: 0 disables thinking tokens for cost control)
  if (model === GEMINI_PRIMARY_MODEL && options?.thinkingBudget !== undefined) {
    generationConfig.thinkingConfig = {
      thinkingBudget: Math.max(0, Math.floor(options.thinkingBudget))
    };
  }

  const parts: Array<Record<string, any>> = [{ text: prompt }];
  if (options?.inlineImages && options.inlineImages.length > 0) {
    for (const img of options.inlineImages) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data
        }
      });
    }
  }

  const response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig
    })
  });

  if (!response.ok) {
    let shortMsg = '';
    try {
      const rawBody = await response.text();
      if (rawBody) {
        try {
          const parsedErr = JSON.parse(rawBody);
          shortMsg = String(parsedErr?.error?.message || rawBody);
        } catch {
          shortMsg = rawBody;
        }
        shortMsg = shortMsg.replace(/\s+/g, ' ').trim().slice(0, 220);
      }
    } catch {
      // Ignore error body read failures
    }
    console.warn(
      `[Gemini:${model}] HTTP ${response.status}${shortMsg ? `: ${shortMsg}` : ' response.'}`
    );
    return null;
  }

  const json: any = await response.json();
  const rawText: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const cleanedJson = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleanedJson) as T;
}

/**
 * AI structured event details extraction client (Gemini 2.5 Flash).
 * Gracefully returns null if GEMINI_API_KEY is not configured.
 */
export async function runAiFallbackExtraction(
  rawHtml: string,
  eventID: string,
  apiKey?: string,
  options?: { thinkingBudget?: number }
): Promise<SpecialEventDetails | null> {
  const key = getApiKey(apiKey);
  if (!key) {
    return null;
  }

  try {
    const cleaned = cleanHtmlForAiIngest(rawHtml);
    const prompt = `You are a Pokémon GO factual event data extractor and original strategy editor.
Extract ONLY factual structured data (dates, Pokémon names, bonuses, moves, raids, eggs, research) from the official announcement below.
NEVER copy sentences verbatim. Write original concise descriptions in Czech (cs), English (en), Japanese (ja), and Russian (ru).
Return strictly valid JSON matching this schema:
{
  "eventID": "${eventID}",
  "localizedName": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "editorialSummary": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "localizedBonuses": { "cs": ["..."], "en": ["..."], "ja": ["..."], "ru": ["..."] },
  "bonuses": [{ "text": { "en": "...", "cs": "...", "ja": "...", "ru": "..." }, "icon": "🎁|✨|🍬|🥚|🎟️|⚡" }],
  "debuts": [{ "name": "...", "image": "", "description": { "en": "...", "cs": "...", "ja": "...", "ru": "..." } }],
  "spawns": [{ "name": "...", "image": "", "isShinyAvailable": true, "isHighPriority": false }],
  "eggs": [{ "distance": "7 km", "contents": [{ "name": "...", "image": "", "isShinyAvailable": true }] }],
  "research": [{ "task": { "en": "...", "cs": "...", "ja": "...", "ru": "..." }, "reward": "...", "image": "", "isShinyAvailable": false }],
  "raids": [{ "tier": "6|super-mega|primal|5|shadow-5|4|mega|3|shadow-3|1|shadow-1|gigantamax|dynamax", "list": [{ "name": "...", "image": "", "canBeShiny": true }] }],
  "featuredAttacks": [{ "pokemonName": "...", "moveName": "...", "isEliteMove": true }]
}

Official announcement text:
${cleaned.slice(0, 12000)}`;

    const parsed = await callGeminiJson<SpecialEventDetails>(GEMINI_PRIMARY_MODEL, prompt, key, {
      thinkingBudget: options?.thinkingBudget ?? 0
    });
    if (!parsed) return null;

    parsed.eventID = eventID;
    parsed.sourcesMerged = ['OfficialNews', 'Gemini-2.5-Flash'];
    return normalizeSpecialEventDetailsQuality(parsed);
  } catch (err: any) {
    console.warn(`[runAiFallbackExtraction] Gemini extraction failed: ${err.message}`);
    return null;
  }
}

/**
 * Primary hybrid extractor for Official Pokémon GO News articles.
 * Uses Gemini 2.5 Flash (thinkingBudget: 0 for routine events, 512 for flagship events)
 * to extract factual event schedule & mechanics and write 100% original 4-language editorial summaries.
 */
export async function extractOfficialNewsEventWithGemini(
  article: {
    url: string;
    title: string;
    publishedAt?: string;
    htmlOrText: string;
    eventID: string;
  },
  options?: { apiKey?: string; thinkingBudget?: number }
): Promise<GeminiEventExtractionResult | null> {
  const key = getApiKey(options?.apiKey);
  if (!key) {
    return null;
  }

  const isMajor =
    /go\s*fest|go\s*tour|season|wild\s*area|city\s*safari|anniversary/i.test(article.title) ||
    /fest|tour|season/i.test(article.eventID);
  const thinkingBudget = options?.thinkingBudget ?? (isMajor ? 512 : 0);

  try {
    const cleanText = cleanHtmlForAiIngest(article.htmlOrText);
    const prompt = `You are the lead Pokémon GO strategy editor for pogoevents.app.
Analyze this official Pokémon GO news announcement and extract ONLY factual game data (dates, spawns, raids, eggs, bonuses, featured moves).
Then write 100% ORIGINAL, non-copied editorial summaries in 4 languages (cs, en, ja, ru) — 2 short strategic paragraphs per language explaining why trainers should care (PvE/PvP/Shiny/Stardust/XP value).
If start or end date/time is not clearly specified in the text, set start and/or end to null (NEVER invent dates).
Use ISO 8601 format (e.g. "2026-12-06T14:00:00.000") when dates are present.

Return strictly valid JSON:
{
  "name": "Clean English Event Name",
  "eventType": "community-day|raid-day|raid-hour|pokemon-spotlight-hour|max-mondays|max-battles|go-pass|raid-battles|pokemon-go-tour|go-battle-league|choose-your-path|research|team-go-rocket|season|go-fest|event",
  "heading": "Short Category Label",
  "start": "YYYY-MM-DDTHH:mm:ss.000 or null",
  "end": "YYYY-MM-DDTHH:mm:ss.000 or null",
  "localizedName": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "editorialSummary": { "cs": "2 original paragraphs...", "en": "2 original paragraphs...", "ja": "2 original paragraphs...", "ru": "2 original paragraphs..." },
  "localizedBonuses": { "cs": ["..."], "en": ["..."], "ja": ["..."], "ru": ["..."] },
  "bonuses": [{ "text": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "icon": "🎁|✨|🍬|🥚|🎟️|⚡|🟣|🎈" }],
  "spawns": [{ "name": "Pokemon Name", "image": "", "isShinyAvailable": true, "isHighPriority": false }],
  "raids": [{ "tier": "6|super-mega|primal|5|shadow-5|4|mega|3|shadow-3|1|shadow-1|gigantamax|dynamax", "list": [{ "name": "Boss Name", "image": "", "canBeShiny": true }] }],
  "eggs": [{ "distance": "7 km", "contents": [{ "name": "Pokemon Name", "image": "", "isShinyAvailable": true }] }],
  "research": [{ "task": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "reward": "Pokemon or Item", "image": "", "isShinyAvailable": false }],
  "featuredAttacks": [{ "pokemonName": "Pokemon Name", "moveName": "Move Name", "isEliteMove": true }]
}

Article Title: ${article.title}
Official URL: ${article.url}
${article.publishedAt ? `Published: ${article.publishedAt}\n` : ''}
Announcement Text:
${cleanText.slice(0, 14000)}`;

    const raw = await callGeminiJson<any>(GEMINI_PRIMARY_MODEL, prompt, key, {
      thinkingBudget
    });
    if (!raw || typeof raw !== 'object') return null;

    const ensureLangRecord = (obj: any, fallback: string): Record<Language, string> => ({
      cs: typeof obj?.cs === 'string' && obj.cs.trim() ? obj.cs.trim() : fallback,
      en: typeof obj?.en === 'string' && obj.en.trim() ? obj.en.trim() : fallback,
      ja: typeof obj?.ja === 'string' && obj.ja.trim() ? obj.ja.trim() : fallback,
      ru: typeof obj?.ru === 'string' && obj.ru.trim() ? obj.ru.trim() : fallback
    });

    const ensureLangArray = (obj: any): Record<Language, string[]> => ({
      cs: Array.isArray(obj?.cs) ? obj.cs.filter((x: any) => typeof x === 'string') : [],
      en: Array.isArray(obj?.en) ? obj.en.filter((x: any) => typeof x === 'string') : [],
      ja: Array.isArray(obj?.ja) ? obj.ja.filter((x: any) => typeof x === 'string') : [],
      ru: Array.isArray(obj?.ru) ? obj.ru.filter((x: any) => typeof x === 'string') : []
    });

    const normalizeNullableDate = (val: any): string | null => {
      if (!val || typeof val !== 'string') return null;
      const trimmed = val.trim();
      if (!trimmed || trimmed.toLowerCase() === 'null') return null;
      const parsedMs = Date.parse(trimmed);
      return Number.isNaN(parsedMs) ? null : trimmed;
    };

    const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : article.title;
    const localizedName = ensureLangRecord(raw.localizedName, name);
    const editorialSummary = ensureLangRecord(raw.editorialSummary, '');
    const localizedBonuses = ensureLangArray(raw.localizedBonuses);

    const rawDetails: SpecialEventDetails = {
      eventID: article.eventID,
      officialLink: article.url,
      localizedName,
      editorialSummary,
      localizedBonuses,
      bonuses: Array.isArray(raw.bonuses) ? raw.bonuses : undefined,
      spawns: Array.isArray(raw.spawns) ? raw.spawns : undefined,
      raids: Array.isArray(raw.raids) ? raw.raids : undefined,
      eggs: Array.isArray(raw.eggs) ? raw.eggs : undefined,
      research: Array.isArray(raw.research) ? raw.research : undefined,
      featuredAttacks: Array.isArray(raw.featuredAttacks) ? raw.featuredAttacks : undefined,
      sourcesMerged: ['OfficialNews', GEMINI_PRIMARY_MODEL]
    };
    const resolvedEventType =
      typeof raw.eventType === 'string' && raw.eventType.trim() ? raw.eventType.trim() : 'event';
    const details = normalizeSpecialEventDetailsQuality(rawDetails, {
      eventID: article.eventID,
      name,
      eventType: resolvedEventType
    });

    return {
      eventID: article.eventID,
      name,
      eventType: resolvedEventType,
      heading: typeof raw.heading === 'string' && raw.heading.trim() ? raw.heading.trim() : 'Event',
      start: normalizeNullableDate(raw.start),
      end: normalizeNullableDate(raw.end),
      officialLink: article.url,
      localizedName: details.localizedName || localizedName,
      editorialSummary: details.editorialSummary || editorialSummary,
      localizedBonuses: details.localizedBonuses || localizedBonuses,
      details,
      modelUsed: GEMINI_PRIMARY_MODEL
    };
  } catch (err: any) {
    console.warn(`[extractOfficialNewsEventWithGemini] Failed for ${article.eventID}: ${err.message}`);
    return null;
  }
}

/**
 * Lightweight 4-language short text translator powered by Gemini 2.5 Flash-Lite
 * (optimal cost per #6: $0.10/1M input, $0.40/1M output).
 */
export async function translateShortTextWithGeminiLite(
  text: string,
  apiKey?: string
): Promise<Record<Language, string> | null> {
  const key = getApiKey(apiKey);
  if (!key || !text.trim()) {
    return null;
  }

  try {
    const prompt = `Translate this short Pokémon GO game term or bonus concisely into Czech (cs), English (en), Japanese (ja), and Russian (ru). Keep official Pokémon names accurate. Return strictly JSON: {"cs":"...","en":"...","ja":"...","ru":"..."}.
Text: ${text.trim().slice(0, 400)}`;

    const parsed = await callGeminiJson<Partial<Record<Language, string>>>(
      GEMINI_LITE_MODEL,
      prompt,
      key,
      { temperature: 0.1 }
    );
    if (!parsed) return null;

    return {
      cs: parsed.cs || text,
      en: parsed.en || text,
      ja: parsed.ja || text,
      ru: parsed.ru || text
    };
  } catch (err: any) {
    console.warn(`[translateShortTextWithGeminiLite] Failed: ${err.message}`);
    return null;
  }
}

/**
 * Optional Gemini 2.5 Flash parser for official monthly schedule text/infographic notes.
 * Gracefully returns null if GEMINI_API_KEY is not configured.
 */
export async function parseMonthlyScheduleWithGemini(
  rawText: string,
  apiKey?: string
): Promise<MonthlyScheduleData | null> {
  const key = getApiKey(apiKey);
  if (!key || !rawText.trim()) {
    return null;
  }

  try {
    const prompt = `You are a Pokémon GO monthly schedule structured data extractor.
Extract recurring monthly events from the official text below into strictly valid JSON:
{
  "monthLabel": "e.g. December 2026",
  "spotlightHours": [{ "date": "YYYY-MM-DD", "pokemon": "Name", "bonusEn": "2x Catch Stardust", "canBeShiny": true }],
  "raidHours": [{ "date": "YYYY-MM-DD", "bosses": ["Boss Name"], "canBeShiny": true }],
  "maxMondays": [{ "date": "YYYY-MM-DD", "pokemon": "Dynamax Name", "canBeShiny": true }],
  "raidRotations": [{ "start": "YYYY-MM-DDT10:00:00.000", "end": "YYYY-MM-DDT10:00:00.000", "tier": "5|mega|shadow-5", "bosses": ["Boss Name"], "canBeShiny": true }]
}
Rules:
- Only include entries actually present in the text.
- Use ISO dates (YYYY-MM-DD) for spotlightHours, raidHours, maxMondays.
- Never invent Pokémon or dates.

Schedule text:
${rawText.trim().slice(0, 10000)}`;

    const parsed = await callGeminiJson<Partial<MonthlyScheduleData>>(
      GEMINI_PRIMARY_MODEL,
      prompt,
      key,
      { thinkingBudget: 0, temperature: 0.1 }
    );
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      monthLabel: typeof parsed.monthLabel === 'string' ? parsed.monthLabel.trim() : undefined,
      updatedAt: new Date().toISOString(),
      spotlightHours: Array.isArray(parsed.spotlightHours) ? parsed.spotlightHours : [],
      raidHours: Array.isArray(parsed.raidHours) ? parsed.raidHours : [],
      maxMondays: Array.isArray(parsed.maxMondays) ? parsed.maxMondays : [],
      raidRotations: Array.isArray(parsed.raidRotations) ? parsed.raidRotations : []
    };
  } catch (err: any) {
    console.warn(`[parseMonthlyScheduleWithGemini] Failed: ${err.message}`);
    return null;
  }
}

export interface MonthlyContentUpdateTeaserEvent {
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  eventType?: string; // 'event' | 'community-day' | 'raid-day' | 'max-battles'
}

export interface MonthlyContentUpdateVisionResult {
  schedule: MonthlyScheduleData;
  upcomingEvents: MonthlyContentUpdateTeaserEvent[];
}

/**
 * Extracts the complete official Monthly Content Update schedule (5-Star Raids, Mega Raids,
 * Shadow Raids, Raid Hours, Spotlight Hours, Max Mondays, and upcoming event calendar boxes)
 * from the official pokemongo.com infographic images in a SINGLE Gemini 2.5 Flash Vision call.
 *
 * Caller MUST cache results by imagesHash so each month's infographics are processed only ONCE.
 */
export async function extractMonthlyContentUpdateWithGeminiVision(
  params: {
    url: string;
    title: string;
    imageUrls: string[];
    referenceYear?: number;
    referenceMonth?: string;
  },
  options?: { apiKey?: string }
): Promise<MonthlyContentUpdateVisionResult | null> {
  const key = getApiKey(options?.apiKey);
  if (!key || !Array.isArray(params.imageUrls) || params.imageUrls.length === 0) {
    return null;
  }

  try {
    const inlineImages: Array<{ mimeType: string; data: string }> = [];
    for (const imgUrl of params.imageUrls.slice(0, 6)) {
      try {
        const res = await fetch(imgUrl, {
          headers: { 'User-Agent': 'PoGoEventsBot/2.0 (+https://pogoevents.app)' },
          signal: AbortSignal.timeout(12000)
        });
        if (!res.ok) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 5000 || buf.length > 6 * 1024 * 1024) continue;
        const rawCt = (res.headers.get('content-type') || 'image/png').split(';')[0].trim();
        const mimeType = rawCt.startsWith('image/') ? rawCt : 'image/png';
        inlineImages.push({
          mimeType,
          data: buf.toString('base64')
        });
      } catch (imgErr: any) {
        console.warn(`[extractMonthlyContentUpdateWithGeminiVision] Skipped image ${imgUrl}: ${imgErr.message}`);
      }
    }

    if (inlineImages.length === 0) {
      return null;
    }

    const yearHint = params.referenceYear || new Date().getUTCFullYear();
    const prompt = `You are a high-precision Pokémon GO official monthly infographic OCR & structured data extractor.
Inspect ALL attached official Pokémon GO Monthly Content Update infographics for "${params.title}" (year context: ${yearHint}; note year rollover from December ${yearHint} to January ${yearHint + 1}).
Extract EVERY entry shown in the infographics into strictly valid JSON:
{
  "monthLabel": "e.g. December 2026",
  "spotlightHours": [
    { "date": "YYYY-MM-DD", "pokemon": "Pokemon Name (if two share a date like Plusle & Minun, combine as 'Plusle and Minun')", "bonusEn": "e.g. 2x Transfer Candy", "canBeShiny": true }
  ],
  "raidHours": [
    { "date": "YYYY-MM-DD", "bosses": ["Boss Name (include form like 'Tornadus (Therian Forme)'; use 'Unannounced' if shown as ???)"], "canBeShiny": true }
  ],
  "maxMondays": [
    { "date": "YYYY-MM-DD", "pokemon": "Dynamax Pokemon Name (e.g. 'Dynamax Cryogonal')", "canBeShiny": true }
  ],
  "raidRotations": [
    { "start": "YYYY-MM-DDT06:00:00.000", "end": "YYYY-MM-DDT22:00:00.000", "tier": "5|mega|shadow-5", "bosses": ["Boss Name"], "canBeShiny": true }
  ],
  "upcomingEvents": [
    { "name": "Event Name (skip or label 'Unannounced Event' if shown as ???)", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "eventType": "event|community-day|raid-day|max-battles" }
  ]
}

STRICT RULES:
- Read ONLY what is actually shown on the infographics. NEVER invent Pokémon, dates, or bonuses.
- For Max Battles weekly windows (e.g. "November 30 - December 6"), set maxMondays[].date to the start Monday (YYYY-MM-DD) and prefix Pokémon with "Dynamax " if not already prefixed.
- If two Spotlight Hour Pokémon share the same date (e.g. Plusle and Minun on December 31), merge them into ONE entry with pokemon: "Plusle and Minun".
- For Mega Raids, always include "Mega " prefix (e.g. "Mega Slowbro"). For Shadow Raids, include "Shadow " prefix (e.g. "Shadow Dialga").
- If a shiny sparkle icon (✨) appears next to a Pokémon, set canBeShiny: true; otherwise false.
- Return strictly valid JSON with no markdown or extra text.`;

    const parsed = await callGeminiJson<{
      monthLabel?: string;
      spotlightHours?: MonthlyScheduleData['spotlightHours'];
      raidHours?: MonthlyScheduleData['raidHours'];
      maxMondays?: MonthlyScheduleData['maxMondays'];
      raidRotations?: MonthlyScheduleData['raidRotations'];
      upcomingEvents?: MonthlyContentUpdateTeaserEvent[];
    }>(GEMINI_PRIMARY_MODEL, prompt, key, {
      thinkingBudget: 0,
      temperature: 0.1,
      inlineImages
    });

    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const schedule: MonthlyScheduleData = {
      monthLabel: typeof parsed.monthLabel === 'string' && parsed.monthLabel.trim()
        ? parsed.monthLabel.trim()
        : params.referenceMonth || params.title,
      updatedAt: new Date().toISOString(),
      spotlightHours: Array.isArray(parsed.spotlightHours) ? parsed.spotlightHours : [],
      raidHours: Array.isArray(parsed.raidHours) ? parsed.raidHours : [],
      maxMondays: Array.isArray(parsed.maxMondays) ? parsed.maxMondays : [],
      raidRotations: Array.isArray(parsed.raidRotations) ? parsed.raidRotations : []
    };

    const upcomingEvents: MonthlyContentUpdateTeaserEvent[] = Array.isArray(parsed.upcomingEvents)
      ? parsed.upcomingEvents
          .filter(
            ev =>
              ev &&
              typeof ev.name === 'string' &&
              ev.name.trim().length > 0 &&
              !/^\?+$/.test(ev.name.trim()) &&
              !/^unannounced/i.test(ev.name.trim()) &&
              typeof ev.startDate === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(ev.startDate.trim())
          )
          .map(ev => ({
            name: ev.name.trim(),
            startDate: ev.startDate.trim(),
            endDate:
              typeof ev.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.endDate.trim())
                ? ev.endDate.trim()
                : ev.startDate.trim(),
            eventType: typeof ev.eventType === 'string' ? ev.eventType.trim() : 'event'
          }))
      : [];

    return { schedule, upcomingEvents };
  } catch (err: any) {
    console.warn(`[extractMonthlyContentUpdateWithGeminiVision] Failed for ${params.url}: ${err.message}`);
    return null;
  }
}
