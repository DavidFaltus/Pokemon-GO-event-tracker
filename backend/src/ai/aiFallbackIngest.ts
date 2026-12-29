import * as cheerio from 'cheerio';
import { EventScope, Language, MonthlyScheduleData, SpecialEventBonus, SpecialEventDetails, SpecialEventResearch } from '../types';
import { normalizeSpecialEventDetailsQuality } from '../ingest/eventDataNormalization';
import { normalizeMultiPokemonEntries, splitMultiPokemonNames } from '../ingest/multiPokemonUtils';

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
  shortTagline?: Record<Language, string>;
  editorialSummary: Record<Language, string>;
  localizedBonuses: Record<Language, string[]>;
  scope?: EventScope;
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

  const GEMINI_FETCH_TIMEOUT_MS = 45_000;
  const MAX_RETRY_ATTEMPTS = 3; // 1 initial + 2 retries on 429/503
  let response: Response | null = null;

  for (let attempt = 0; attempt < MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(GEMINI_FETCH_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig
        })
      });
    } catch (err: any) {
      const isLast = attempt >= MAX_RETRY_ATTEMPTS - 1;
      console.warn(
        `[Gemini:${model}] Fetch error (attempt ${attempt + 1}/${MAX_RETRY_ATTEMPTS}): ${err?.message || err}`
      );
      if (isLast) return null;
      const delayMs = 1000 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      await new Promise(resolve => setTimeout(resolve, delayMs));
      continue;
    }

    if ((response.status === 429 || response.status === 503) && attempt < MAX_RETRY_ATTEMPTS - 1) {
      const retryAfterSec = Number(response.headers?.get?.('retry-after'));
      const baseDelayMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 10
          ? retryAfterSec * 1000
          : 1000 * Math.pow(2, attempt);
      const delayMs = baseDelayMs + Math.floor(Math.random() * 250);
      console.warn(
        `[Gemini:${model}] HTTP ${response.status} — retrying in ${delayMs}ms (attempt ${attempt + 1}/${MAX_RETRY_ATTEMPTS})`
      );
      await new Promise(resolve => setTimeout(resolve, delayMs));
      continue;
    }

    break;
  }

  if (!response) return null;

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
    const prompt = `You are a Pokémon GO factual event data extractor.
Extract ONLY factual structured data (dates, Pokémon names, debuts, bonuses, moves, raids, eggs, research, GO Pass, paid ticket, scope) from the official announcement below.
NEVER copy sentences verbatim. Keep copy ultra-concise in Czech (cs), English (en), Japanese (ja), and Russian (ru):
- "shortTagline": max 60 chars EN, 1 punchy factual hook (no fluff).
- "editorialSummary": 2-3 factual sentences (max 260 chars per language).
- "bonuses": include compact "valueBadge" (e.g. "2×", "½", "+5", "3h", "TM") and "shortLabel" (max 22 chars).
- "research": use "rewards" as a clean array of individual Pokémon or item names (never "X, Y and more").
Return strictly valid JSON matching this schema:
{
  "eventID": "${eventID}",
  "localizedName": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "shortTagline": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "editorialSummary": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "scope": { "type": "global|regional|in-person", "regions": [], "ticketMode": "free|optional-ticket|ticket-only" },
  "bonuses": [{ "valueBadge": "2×", "category": "stardust|xp|candy|xl_candy|hatch|raid_pass|lure|incense|shiny|trade|rocket|move|ticket|general", "tier": "free|ticket|deluxe", "shortLabel": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "text": { "en": "...", "cs": "...", "ja": "...", "ru": "..." }, "icon": "🎁|✨|🍬|🥚|🎟️|⚡" }],
  "debuts": [{ "name": "...", "debutKind": "species|shiny|costume|mega|shadow|dynamax|gigantamax", "image": "", "description": { "en": "...", "cs": "...", "ja": "...", "ru": "..." } }],
  "spawns": [{ "name": "...", "image": "", "isShinyAvailable": true, "isHighPriority": false }],
  "eggs": [{ "distance": "7 km", "contents": [{ "name": "...", "image": "", "isShinyAvailable": true }] }],
  "research": [{ "task": { "en": "...", "cs": "...", "ja": "...", "ru": "..." }, "rewards": ["Pokemon or Item"], "isShinyAvailable": false }],
  "raids": [{ "tier": "6|super-mega|primal|5|shadow-5|4|mega|3|shadow-3|1|shadow-1|gigantamax|dynamax", "list": [{ "name": "...", "image": "", "canBeShiny": true }] }],
  "featuredAttacks": [{ "pokemonName": "...", "moveName": "...", "isEliteMove": true }],
  "goPass": { "featuredEncounter": "Pokemon Name", "featuredEncounters": [{ "name": "Pokemon Name", "canBeShiny": true }], "canBeShiny": true, "deluxeHighlight": { "cs": "...", "en": "...", "ja": "...", "ru": "..." } },
  "catchMastery": { "featuredPokemon": "Pokemon Name", "featuredPokemonList": ["Pokemon 1", "Pokemon 2"], "shinyRateBoosted": true },
  "paidTicket": { "price": "$4.99", "bonuses": [] }
}

Official announcement text:
${cleaned.slice(0, 12000)}`;

    const parsed = await callGeminiJson<any>(GEMINI_PRIMARY_MODEL, prompt, key, {
      thinkingBudget: options?.thinkingBudget ?? 0
    });
    if (!parsed) return null;

    const normalizedBonuses = normalizeExtractedBonuses(parsed.bonuses);
    const normalizedResearch = normalizeExtractedResearch(parsed.research);
    const derivedLocalizedBonuses = deriveLocalizedBonusesFromBonuses(normalizedBonuses, parsed.localizedBonuses);

    const details: SpecialEventDetails = {
      ...parsed,
      eventID,
      bonuses: normalizedBonuses,
      localizedBonuses: derivedLocalizedBonuses,
      research: normalizedResearch,
      sourcesMerged: ['OfficialNews', 'Gemini-2.5-Flash']
    };
    return normalizeSpecialEventDetailsQuality(details);
  } catch (err: any) {
    console.warn(`[runAiFallbackExtraction] Gemini extraction failed: ${err.message}`);
    return null;
  }
}

function normalizeExtractedBonuses(rawBonuses: any): SpecialEventBonus[] | undefined {
  if (!Array.isArray(rawBonuses) || rawBonuses.length === 0) return undefined;
  const cleaned: SpecialEventBonus[] = [];
  for (const b of rawBonuses) {
    if (!b || typeof b !== 'object') continue;
    const en = typeof b.text?.en === 'string' ? b.text.en.trim() : '';
    const cs = typeof b.text?.cs === 'string' && b.text.cs.trim() ? b.text.cs.trim() : en;
    if (!en && !cs) continue;
    cleaned.push({
      text: {
        cs,
        en: en || cs,
        ja: typeof b.text?.ja === 'string' && b.text.ja.trim() ? b.text.ja.trim() : en || cs,
        ru: typeof b.text?.ru === 'string' && b.text.ru.trim() ? b.text.ru.trim() : en || cs
      },
      icon: typeof b.icon === 'string' && b.icon.trim() ? b.icon.trim() : '🎁',
      ...(typeof b.valueBadge === 'string' && b.valueBadge.trim() ? { valueBadge: b.valueBadge.trim().slice(0, 16) } : {}),
      ...(typeof b.category === 'string' && b.category.trim() ? { category: b.category.trim() as any } : {}),
      ...(b.tier === 'free' || b.tier === 'ticket' || b.tier === 'deluxe' ? { tier: b.tier } : {}),
      ...(b.shortLabel && typeof b.shortLabel === 'object' && b.shortLabel.en
        ? {
            shortLabel: {
              cs: String(b.shortLabel.cs || b.shortLabel.en).trim().slice(0, 28),
              en: String(b.shortLabel.en).trim().slice(0, 28),
              ja: String(b.shortLabel.ja || b.shortLabel.en).trim().slice(0, 28),
              ru: String(b.shortLabel.ru || b.shortLabel.en).trim().slice(0, 28)
            }
          }
        : {})
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function deriveLocalizedBonusesFromBonuses(
  bonuses?: SpecialEventBonus[],
  fallbackObj?: any
): Record<Language, string[]> {
  if (bonuses && bonuses.length > 0) {
    return {
      cs: bonuses.map(b => b.text.cs || b.text.en),
      en: bonuses.map(b => b.text.en || b.text.cs),
      ja: bonuses.map(b => b.text.ja || b.text.en),
      ru: bonuses.map(b => b.text.ru || b.text.en)
    };
  }
  return {
    cs: Array.isArray(fallbackObj?.cs) ? fallbackObj.cs.filter((x: any) => typeof x === 'string') : [],
    en: Array.isArray(fallbackObj?.en) ? fallbackObj.en.filter((x: any) => typeof x === 'string') : [],
    ja: Array.isArray(fallbackObj?.ja) ? fallbackObj.ja.filter((x: any) => typeof x === 'string') : [],
    ru: Array.isArray(fallbackObj?.ru) ? fallbackObj.ru.filter((x: any) => typeof x === 'string') : []
  };
}

function normalizeExtractedResearch(rawResearch: any): SpecialEventResearch[] | undefined {
  if (!Array.isArray(rawResearch) || rawResearch.length === 0) return undefined;
  const result: SpecialEventResearch[] = [];
  for (const r of rawResearch) {
    if (!r || typeof r !== 'object') continue;
    const rewardsArr: string[] = Array.isArray(r.rewards)
      ? r.rewards.filter((x: any) => typeof x === 'string' && x.trim()).map((x: string) => x.trim())
      : [];
    const rewardStr =
      typeof r.reward === 'string' && r.reward.trim()
        ? r.reward.trim()
        : rewardsArr.join(', ');
    if (!rewardStr) continue;

    const enTask = typeof r.task?.en === 'string' ? r.task.en.trim() : 'Event Field Research';
    const csTask = typeof r.task?.cs === 'string' && r.task.cs.trim() ? r.task.cs.trim() : enTask;
    result.push({
      task: {
        cs: csTask,
        en: enTask,
        ja: typeof r.task?.ja === 'string' && r.task.ja.trim() ? r.task.ja.trim() : enTask,
        ru: typeof r.task?.ru === 'string' && r.task.ru.trim() ? r.task.ru.trim() : enTask
      },
      reward: rewardStr,
      image: typeof r.image === 'string' ? r.image : '',
      isShinyAvailable: Boolean(r.isShinyAvailable),
      ...(rewardsArr.length > 0
        ? {
            rewardItems: rewardsArr.map(name => ({
              name,
              kind: 'pokemon' as const,
              image: '',
              isShinyAvailable: Boolean(r.isShinyAvailable)
            }))
          }
        : {})
    });
  }
  return result.length > 0 ? result : undefined;
}

/**
 * Primary hybrid extractor for Official Pokémon GO News articles (Prompt v2).
 * Uses Gemini 2.5 Flash (thinkingBudget: 0 for routine events, 512 for flagship events)
 * to extract compact structured facts (debuts, spawns, raids, eggs, research arrays, GO Pass,
 * paid ticket, scope, structured bonus chips) plus concise 4-language tagline & overview.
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
    /fest|tour|season|wild-area/i.test(article.eventID);
  const thinkingBudget = options?.thinkingBudget ?? (isMajor ? 512 : 0);

  try {
    const cleanText = cleanHtmlForAiIngest(article.htmlOrText);
    const prompt = `You are the lead Pokémon GO data & strategy editor for pogoevents.app.
Analyze this official Pokémon GO news announcement and extract ONLY factual game data into concise, structured JSON.
STRICT WRITING RULES:
- ZERO marketing fluff ("Get into the spirit...", "Prepare for an exciting..."). Never copy Niantic sentences verbatim.
- "shortTagline": 1 punchy factual hook (MAX 60 characters in English) in cs, en, ja, ru.
- "editorialSummary": 2-3 factual sentences (MAX 260 characters per language) summarizing key Pokémon, moves, and bonuses in cs, en, ja, ru.
- "bonuses": extract EVERY free, ticket, and GO Pass Deluxe bonus with compact "valueBadge" (e.g. "2×", "½", "+5", "3h", "Lucky 55", "TM"), "shortLabel" (MAX 22 chars in cs/en/ja/ru), "category", and "tier".
- "debuts": explicitly list EVERY new species, new Shiny, new costume, new Mega/Shadow/Dynamax/Gigantamax debut.
- "research": ALWAYS list individual rewards in "rewards": ["Pokemon or Item"] (never "Mamoswine, Popplio and more").
- "goPass": if a GO Pass is featured, extract "featuredEncounter" AND "featuredEncounters" (array of { "name", "canBeShiny" } if 1+ headline encounters exist), "canBeShiny", "deluxeHighlight", and "milestones".
- "catchMastery": if this is a Catch Mastery event, list ALL featured species in "featuredPokemonList": ["Pokemon 1", "Pokemon 2"] as well as "featuredPokemon".
- "featuredAttacks": list EVERY Pokémon + exclusive move as separate array items (including branched evolutions like Armarouge AND Ceruledge, or dual Community Day species).
- "daySchedules": ONLY for multi-day events with distinct per-day programs OR repeated daily time windows (e.g. December Community Day Saturday vs Sunday 14:00-17:00, GO Fest Day 1 vs Day 2, GO Tour Day 1 vs Day 2, Wild Area, or multi-part Part 1 / Part 2 events). Omit or return [] for single-day events, continuous weekly events, or raid/GBL rotations without distinct per-day programs. Keep the top-level spawns/raids/bonuses/featuredAttacks as the FULL overall summary as well.
- If start or end date/time is not clearly specified, set start/end to null (NEVER invent dates). Use ISO 8601 ("2026-12-06T14:00:00.000").

Return strictly valid JSON:
{
  "name": "Clean English Event Name",
  "eventType": "community-day|raid-day|raid-hour|pokemon-spotlight-hour|max-mondays|max-battles|hatch-day|catch-mastery|research-day|go-pass|raid-battles|pokemon-go-tour|go-wild-area|go-battle-league|choose-your-path|research|team-go-rocket|season|go-fest|event",
  "heading": "Short Category Label",
  "start": "YYYY-MM-DDTHH:mm:ss.000 or null",
  "end": "YYYY-MM-DDTHH:mm:ss.000 or null",
  "scope": { "type": "global|regional|in-person", "regions": [], "ticketMode": "free|optional-ticket|ticket-only" },
  "localizedName": { "cs": "...", "en": "...", "ja": "...", "ru": "..." },
  "shortTagline": { "cs": "Max 60 chars...", "en": "Max 60 chars...", "ja": "...", "ru": "..." },
  "editorialSummary": { "cs": "2-3 factual sentences (max 260 chars)...", "en": "...", "ja": "...", "ru": "..." },
  "bonuses": [{ "valueBadge": "2×", "category": "stardust|xp|candy|xl_candy|hatch|raid_pass|lure|incense|shiny|trade|rocket|move|ticket|general", "tier": "free|ticket|deluxe", "shortLabel": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "text": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "icon": "🎁|✨|🍬|🥚|🎟️|⚡|🟣|🎈" }],
  "debuts": [{ "name": "Pokemon Name", "debutKind": "species|shiny|costume|mega|shadow|dynamax|gigantamax", "image": "", "description": { "cs": "...", "en": "...", "ja": "...", "ru": "..." } }],
  "spawns": [{ "name": "Pokemon Name", "image": "", "isShinyAvailable": true, "isHighPriority": false }],
  "raids": [{ "tier": "6|super-mega|primal|5|shadow-5|4|mega|3|shadow-3|1|shadow-1|gigantamax|dynamax", "list": [{ "name": "Boss Name", "image": "", "canBeShiny": true }] }],
  "eggs": [{ "distance": "7 km", "contents": [{ "name": "Pokemon Name", "image": "", "isShinyAvailable": true }] }],
  "research": [{ "task": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "rewards": ["Pokemon or Item"], "isShinyAvailable": false }],
  "featuredAttacks": [{ "pokemonName": "Pokemon Name", "moveName": "Move Name", "isEliteMove": true }],
  "goPass": { "featuredEncounter": "Pokemon Name", "featuredEncounters": [{ "name": "Pokemon Name", "canBeShiny": true }], "canBeShiny": true, "deluxeHighlight": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "milestones": [] },
  "catchMastery": { "featuredPokemon": "Pokemon Name", "featuredPokemonList": ["Pokemon 1"], "shinyRateBoosted": true },
  "paidTicket": { "name": { "cs": "...", "en": "...", "ja": "...", "ru": "..." }, "price": "$4.99", "bonuses": [] },
  "daySchedules": [{ "dayIndex": 1, "date": "YYYY-MM-DD", "startTime": "14:00", "endTime": "17:00", "label": { "cs": "Den 1 (Sobota)", "en": "Day 1 (Saturday)", "ja": "1日目（土）", "ru": "День 1 (Суббота)" }, "spawns": [{ "name": "Pokemon Name", "image": "", "isShinyAvailable": true, "isHighPriority": false }], "raids": [], "eggs": [], "bonuses": [], "featuredAttacks": [] }]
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

    const normalizeNullableDate = (val: any): string | null => {
      if (!val || typeof val !== 'string') return null;
      const trimmed = val.trim();
      if (!trimmed || trimmed.toLowerCase() === 'null') return null;
      const parsedMs = Date.parse(trimmed);
      return Number.isNaN(parsedMs) ? null : trimmed;
    };

    const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : article.title;
    const localizedName = ensureLangRecord(raw.localizedName, name);
    const shortTagline = raw.shortTagline && typeof raw.shortTagline === 'object'
      ? ensureLangRecord(raw.shortTagline, '')
      : undefined;
    const editorialSummary = ensureLangRecord(raw.editorialSummary, '');

    const bonuses = normalizeExtractedBonuses(raw.bonuses);
    const localizedBonuses = deriveLocalizedBonusesFromBonuses(bonuses, raw.localizedBonuses);
    const research = normalizeExtractedResearch(raw.research);

    const debuts = Array.isArray(raw.debuts) && raw.debuts.length > 0
      ? raw.debuts
          .filter((d: any) => d && typeof d.name === 'string' && d.name.trim())
          .map((d: any) => ({
            name: d.name.trim(),
            image: typeof d.image === 'string' ? d.image : '',
            ...(typeof d.debutKind === 'string' ? { debutKind: d.debutKind.trim() } : {}),
            description: ensureLangRecord(d.description, `${d.name.trim()} debut`)
          }))
      : undefined;

    const scope: EventScope | undefined =
      raw.scope && typeof raw.scope === 'object' && ['global', 'regional', 'in-person'].includes(raw.scope.type)
        ? {
            type: raw.scope.type,
            ...(Array.isArray(raw.scope.regions) && raw.scope.regions.length > 0
              ? { regions: raw.scope.regions.filter((r: any) => typeof r === 'string' && r.trim()) }
              : {}),
            ...(raw.scope.ticketMode && ['free', 'optional-ticket', 'ticket-only'].includes(raw.scope.ticketMode)
              ? { ticketMode: raw.scope.ticketMode }
              : {})
          }
        : undefined;

    const goPass =
      raw.goPass && typeof raw.goPass === 'object' && (raw.goPass.featuredEncounter || (Array.isArray(raw.goPass.featuredEncounters) && raw.goPass.featuredEncounters.length > 0) || raw.goPass.deluxeHighlight || Array.isArray(raw.goPass.milestones) || Array.isArray(raw.goPass.ranks))
        ? (() => {
            const rawEncounters = Array.isArray(raw.goPass.featuredEncounters) && raw.goPass.featuredEncounters.length > 0
              ? normalizeMultiPokemonEntries(raw.goPass.featuredEncounters, Boolean(raw.goPass.canBeShiny ?? true))
              : typeof raw.goPass.featuredEncounter === 'string' && raw.goPass.featuredEncounter.trim()
                ? normalizeMultiPokemonEntries(raw.goPass.featuredEncounter, Boolean(raw.goPass.canBeShiny ?? true))
                : [];
            const primaryEnc =
              typeof raw.goPass.featuredEncounter === 'string' && raw.goPass.featuredEncounter.trim()
                ? raw.goPass.featuredEncounter.trim()
                : rawEncounters.map(e => e.name).join(' & ');
            return {
              ...(primaryEnc ? { featuredEncounter: primaryEnc } : {}),
              ...(rawEncounters.length > 0 ? { featuredEncounters: rawEncounters } : {}),
              ...(typeof raw.goPass.canBeShiny === 'boolean'
                ? { canBeShiny: raw.goPass.canBeShiny }
                : rawEncounters.length > 0
                  ? { canBeShiny: rawEncounters.some(e => e.canBeShiny) }
                  : {}),
              ...(raw.goPass.deluxeHighlight && typeof raw.goPass.deluxeHighlight === 'object'
                ? { deluxeHighlight: raw.goPass.deluxeHighlight }
                : {}),
              ...(Array.isArray(raw.goPass.ranks) && raw.goPass.ranks.length > 0 ? { ranks: raw.goPass.ranks } : {}),
              ...(normalizeExtractedBonuses(raw.goPass.milestones)
                ? { milestones: normalizeExtractedBonuses(raw.goPass.milestones) }
                : {})
            };
          })()
        : undefined;

    const catchMastery =
      raw.catchMastery && typeof raw.catchMastery === 'object' && (raw.catchMastery.featuredPokemon || (Array.isArray(raw.catchMastery.featuredPokemonList) && raw.catchMastery.featuredPokemonList.length > 0) || raw.catchMastery.shinyRateBoosted)
        ? (() => {
            const list = Array.isArray(raw.catchMastery.featuredPokemonList) && raw.catchMastery.featuredPokemonList.length > 0
              ? raw.catchMastery.featuredPokemonList.flatMap((x: any) => (typeof x === 'string' ? splitMultiPokemonNames(x) : []))
              : typeof raw.catchMastery.featuredPokemon === 'string'
                ? splitMultiPokemonNames(raw.catchMastery.featuredPokemon)
                : [];
            const dedupList = Array.from(new Set(list));
            return {
              ...(dedupList.length > 0
                ? { featuredPokemon: dedupList.join(' & '), featuredPokemonList: dedupList }
                : typeof raw.catchMastery.featuredPokemon === 'string' && raw.catchMastery.featuredPokemon.trim()
                  ? { featuredPokemon: raw.catchMastery.featuredPokemon.trim() }
                  : {}),
              ...(typeof raw.catchMastery.shinyRateBoosted === 'boolean' ? { shinyRateBoosted: raw.catchMastery.shinyRateBoosted } : {}),
              ...(typeof raw.catchMastery.estimatedShinyRate === 'string' ? { estimatedShinyRate: raw.catchMastery.estimatedShinyRate } : {})
            };
          })()
        : undefined;

    const paidTicket =
      raw.paidTicket && typeof raw.paidTicket === 'object' && (raw.paidTicket.price || raw.paidTicket.name || Array.isArray(raw.paidTicket.bonuses))
        ? {
            ...(raw.paidTicket.name && typeof raw.paidTicket.name === 'object'
              ? { name: ensureLangRecord(raw.paidTicket.name, 'Paid Ticket') }
              : {}),
            ...(typeof raw.paidTicket.price === 'string' && raw.paidTicket.price.trim()
              ? { price: raw.paidTicket.price.trim() }
              : {}),
            ...(normalizeExtractedBonuses(raw.paidTicket.bonuses)
              ? { bonuses: normalizeExtractedBonuses(raw.paidTicket.bonuses) }
              : {})
          }
        : undefined;

    const daySchedules =
      Array.isArray(raw.daySchedules) && raw.daySchedules.length >= 2
        ? raw.daySchedules
            .filter((d: any) => d && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d.date.trim()))
            .map((d: any, idx: number) => ({
              dayIndex: typeof d.dayIndex === 'number' && d.dayIndex >= 1 ? Math.round(d.dayIndex) : idx + 1,
              date: d.date.trim().slice(0, 10),
              ...(typeof d.startTime === 'string' && /^\d{1,2}:\d{2}/.test(d.startTime.trim())
                ? { startTime: d.startTime.trim().slice(0, 5) }
                : {}),
              ...(typeof d.endTime === 'string' && /^\d{1,2}:\d{2}/.test(d.endTime.trim())
                ? { endTime: d.endTime.trim().slice(0, 5) }
                : {}),
              ...(d.label && typeof d.label === 'object'
                ? { label: ensureLangRecord(d.label, `Day ${idx + 1}`) }
                : {}),
              ...(d.subtitle && typeof d.subtitle === 'object'
                ? { subtitle: ensureLangRecord(d.subtitle, '') }
                : {}),
              ...(Array.isArray(d.spawns) && d.spawns.length > 0 ? { spawns: d.spawns } : {}),
              ...(Array.isArray(d.raids) && d.raids.length > 0 ? { raids: d.raids } : {}),
              ...(Array.isArray(d.eggs) && d.eggs.length > 0 ? { eggs: d.eggs } : {}),
              ...(normalizeExtractedBonuses(d.bonuses) ? { bonuses: normalizeExtractedBonuses(d.bonuses) } : {}),
              ...(Array.isArray(d.featuredAttacks) && d.featuredAttacks.length > 0
                ? { featuredAttacks: d.featuredAttacks }
                : {})
            }))
        : undefined;

    const rawDetails: SpecialEventDetails = {
      eventID: article.eventID,
      officialLink: article.url,
      localizedName,
      ...(shortTagline && shortTagline.en ? { shortTagline } : {}),
      editorialSummary,
      localizedBonuses,
      ...(scope ? { scope } : {}),
      bonuses,
      debuts,
      spawns: Array.isArray(raw.spawns) ? raw.spawns : undefined,
      raids: Array.isArray(raw.raids) ? raw.raids : undefined,
      eggs: Array.isArray(raw.eggs) ? raw.eggs : undefined,
      research,
      featuredAttacks: Array.isArray(raw.featuredAttacks) ? raw.featuredAttacks : undefined,
      ...(goPass ? { goPass } : {}),
      ...(catchMastery ? { catchMastery } : {}),
      ...(paidTicket ? { paidTicket } : {}),
      ...(daySchedules && daySchedules.length >= 2 ? { daySchedules } : {}),
      sourcesMerged: ['OfficialNews', GEMINI_PRIMARY_MODEL]
    };
    const resolvedEventType =
      typeof raw.eventType === 'string' && raw.eventType.trim() ? raw.eventType.trim() : 'event';
    const resolvedStart = normalizeNullableDate(raw.start);
    const resolvedEnd = normalizeNullableDate(raw.end);
    const details = normalizeSpecialEventDetailsQuality(rawDetails, {
      eventID: article.eventID,
      name,
      eventType: resolvedEventType,
      start: resolvedStart,
      end: resolvedEnd
    });

    return {
      eventID: article.eventID,
      name,
      eventType: resolvedEventType,
      heading: typeof raw.heading === 'string' && raw.heading.trim() ? raw.heading.trim() : 'Event',
      start: resolvedStart,
      end: resolvedEnd,
      officialLink: article.url,
      localizedName: details.localizedName || localizedName,
      ...(details.shortTagline ? { shortTagline: details.shortTagline } : {}),
      editorialSummary: details.editorialSummary || editorialSummary,
      localizedBonuses: details.localizedBonuses || localizedBonuses,
      ...(details.scope ? { scope: details.scope } : {}),
      details,
      modelUsed: GEMINI_PRIMARY_MODEL
    };
  } catch (err: any) {
    console.warn(`[extractOfficialNewsEventWithGemini] Failed for ${article.eventID}: ${err.message}`);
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
  "spotlightHours": [{ "date": "YYYY-MM-DD", "pokemon": "Name or 'Plusle & Minun'", "pokemons": [{ "name": "Pokemon Name", "canBeShiny": true }], "bonusEn": "2x Catch Stardust", "canBeShiny": true }],
  "raidHours": [{ "date": "YYYY-MM-DD", "bosses": ["Boss Name"], "bossDetails": [{ "name": "Boss Name", "canBeShiny": true }], "canBeShiny": true }],
  "maxMondays": [{ "date": "YYYY-MM-DD", "pokemon": "Dynamax Name", "pokemons": [{ "name": "Dynamax Name", "canBeShiny": true }], "canBeShiny": true }],
  "raidRotations": [{ "start": "YYYY-MM-DDT10:00:00.000", "end": "YYYY-MM-DDT10:00:00.000", "tier": "5|mega|shadow-5", "bosses": ["Boss Name"], "bossDetails": [{ "name": "Boss Name", "canBeShiny": true }], "canBeShiny": true }]
}
Rules:
- Only include entries actually present in the text.
- Use ISO dates (YYYY-MM-DD) for spotlightHours, raidHours, maxMondays.
- Whenever a Spotlight Hour or Max Monday features 2+ Pokémon on the same date (e.g. Plusle & Minun, Goldeen / Remoraid / Finneon), list EVERY individual Pokémon separately inside "pokemons": [{ "name": "...", "canBeShiny": true|false }] AND set "pokemon" to their joined names.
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

    const normalizeMonthlyItems = <T extends { pokemon?: string; pokemons?: any[]; canBeShiny?: boolean }>(
      arr: any
    ): T[] => {
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((x: any) => x && typeof x === 'object')
        .map((x: any) => {
          const entries = normalizeMultiPokemonEntries(
            Array.isArray(x.pokemons) && x.pokemons.length > 0 ? x.pokemons : x.pokemon,
            x.canBeShiny ?? true
          );
          const joined =
            typeof x.pokemon === 'string' && x.pokemon.trim()
              ? x.pokemon.trim()
              : entries.map(e => e.name).join(' & ');
          return {
            ...x,
            pokemon: joined,
            ...(entries.length > 0 ? { pokemons: entries } : {}),
            canBeShiny: entries.length > 0 ? entries.some(e => e.canBeShiny) : (x.canBeShiny ?? true)
          };
        })
        .filter((x: any) => x.pokemon && x.pokemon.length > 0);
    };

    return {
      monthLabel: typeof parsed.monthLabel === 'string' ? parsed.monthLabel.trim() : undefined,
      updatedAt: new Date().toISOString(),
      spotlightHours: normalizeMonthlyItems(parsed.spotlightHours),
      raidHours: Array.isArray(parsed.raidHours) ? parsed.raidHours : [],
      maxMondays: normalizeMonthlyItems(parsed.maxMondays),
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
    {
      "date": "YYYY-MM-DD",
      "pokemon": "Pokemon Name (or 'Plusle & Minun' if multiple share a date)",
      "pokemons": [{ "name": "Individual Pokemon Name", "canBeShiny": true }],
      "bonusEn": "e.g. 2x Transfer Candy",
      "canBeShiny": true
    }
  ],
  "raidHours": [
    {
      "date": "YYYY-MM-DD",
      "bosses": ["Boss Name (include form like 'Tornadus (Therian Forme)'; use 'Unannounced' if shown as ???)"],
      "bossDetails": [{ "name": "Boss Name", "canBeShiny": true }],
      "canBeShiny": true
    }
  ],
  "maxMondays": [
    {
      "date": "YYYY-MM-DD",
      "pokemon": "Dynamax Pokemon Name (e.g. 'Dynamax Cryogonal')",
      "pokemons": [{ "name": "Dynamax Pokemon Name", "canBeShiny": true }],
      "canBeShiny": true
    }
  ],
  "raidRotations": [
    {
      "start": "YYYY-MM-DDT06:00:00.000",
      "end": "YYYY-MM-DDT22:00:00.000",
      "tier": "5|mega|shadow-5",
      "bosses": ["Boss Name"],
      "bossDetails": [{ "name": "Boss Name", "canBeShiny": true }],
      "canBeShiny": true
    }
  ],
  "upcomingEvents": [
    { "name": "Event Name (skip or label 'Unannounced Event' if shown as ???)", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "eventType": "event|community-day|raid-day|max-battles" }
  ]
}

STRICT RULES:
- Read ONLY what is actually shown on the infographics. NEVER invent Pokémon, dates, or bonuses.
- For Max Battles weekly windows (e.g. "November 30 - December 6"), set maxMondays[].date to the start Monday (YYYY-MM-DD) and prefix EVERY Pokémon in "pokemons" with "Dynamax " if not already prefixed.
- If 2+ Spotlight Hour or Max Monday Pokémon share the same date (e.g. Plusle & Minun, or Goldeen, Remoraid & Finneon), emit ONE entry for that date with EVERY individual Pokémon inside "pokemons": [{ "name": "Plusle", "canBeShiny": true }, { "name": "Minun", "canBeShiny": true }] (check the shiny ✨ icon on EACH Pokémon individually!) AND set "pokemon" to their combined label.
- For Mega Raids, always include "Mega " prefix (e.g. "Mega Slowbro"). For Shadow Raids, include "Shadow " prefix (e.g. "Shadow Dialga").
- If a shiny sparkle icon (✨) appears next to a specific Pokémon, set its individual canBeShiny: true; otherwise false.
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

    const normalizeVisionSpotlightOrMax = (arr: any) =>
      Array.isArray(arr)
        ? arr
            .filter((x: any) => x && typeof x === 'object')
            .map((x: any) => {
              const entries = normalizeMultiPokemonEntries(
                Array.isArray(x.pokemons) && x.pokemons.length > 0 ? x.pokemons : x.pokemon,
                x.canBeShiny ?? true
              );
              const joined =
                typeof x.pokemon === 'string' && x.pokemon.trim()
                  ? x.pokemon.trim()
                  : entries.map(e => e.name).join(' & ');
              return {
                ...x,
                pokemon: joined,
                ...(entries.length > 0 ? { pokemons: entries } : {}),
                canBeShiny: entries.length > 0 ? entries.some(e => e.canBeShiny) : (x.canBeShiny ?? true)
              };
            })
            .filter((x: any) => x.pokemon && x.pokemon.length > 0)
        : [];

    const schedule: MonthlyScheduleData = {
      monthLabel: typeof parsed.monthLabel === 'string' && parsed.monthLabel.trim()
        ? parsed.monthLabel.trim()
        : params.referenceMonth || params.title,
      updatedAt: new Date().toISOString(),
      spotlightHours: normalizeVisionSpotlightOrMax(parsed.spotlightHours),
      raidHours: Array.isArray(parsed.raidHours) ? parsed.raidHours : [],
      maxMondays: normalizeVisionSpotlightOrMax(parsed.maxMondays),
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
