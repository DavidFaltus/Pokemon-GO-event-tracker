import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { dataStore, withResourceLock } from '../dataStore';
import { getPokedexMetaIndex } from '../data/staticDatasetLoader';

export type InventoryComboRuleMode = 'alphabetical' | 'word_cipher' | 'specific_pokemon';

export interface InventoryComboConfig {
  ruleMode: InventoryComboRuleMode;
  comboLength: number;
  targetWord?: string;
  requiredPokemon?: string[];
  requireAge0: boolean;
}

export interface OcrWordBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrExtractionResult {
  provider: 'google_vision' | 'tesseract' | 'none';
  rawText: string;
  orderedLines: string[];
  words?: OcrWordBox[];
  error?: string;
  visionCallsThisMonth: number;
  visionMonthlyLimit: number;
}

export interface InventoryComboEvaluation {
  status: 'approved' | 'pending_review' | 'rejected';
  reason: string;
  provider: 'google_vision' | 'tesseract' | 'none';
  detectedPokemon: string[];
  matchedSequence?: string[];
  matchedDirection?: 'forward' | 'reverse';
  age0Detected: boolean;
  rawTextSnippet?: string;
  checkedAt: string;
}

export interface OcrMonthlyUsage {
  month: string;
  visionCalls: number;
  visionLimit: number;
}

export const VISION_MONTHLY_FREE_CAP = 950;
const MAX_OCR_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB decoded cap
const MAX_OCR_IMAGE_DIMENSION = 8192;
const MAX_OCR_IMAGE_PIXELS = 25_000_000;
const MAX_CONCURRENT_TESSERACT_WORKERS = 2;
const MAX_TESSERACT_WAITERS = 8;

let activeTesseractWorkers = 0;
const tesseractWaitQueue: Array<() => void> = [];

async function withTesseractSlot<R>(fn: () => Promise<R>): Promise<R> {
  if (activeTesseractWorkers >= MAX_CONCURRENT_TESSERACT_WORKERS) {
    if (tesseractWaitQueue.length >= MAX_TESSERACT_WAITERS) {
      throw new Error('OCR server is currently busy, please try again shortly.');
    }
    await new Promise<void>(resolve => {
      tesseractWaitQueue.push(resolve);
    });
  }
  activeTesseractWorkers++;
  try {
    return await fn();
  } finally {
    activeTesseractWorkers = Math.max(0, activeTesseractWorkers - 1);
    const next = tesseractWaitQueue.shift();
    if (next) next();
  }
}

export function validateOcrImageBuffer(
  buffer: Buffer,
  declaredMime?: string
): { valid: true; format: 'png' | 'jpeg' | 'webp' } | { valid: false; error: string } {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { valid: false, error: 'Neplatný nebo poškozený obrázek.' };
  }
  if (buffer.length > MAX_OCR_IMAGE_BYTES) {
    return { valid: false, error: 'Obrázek překračuje maximální povolenou velikost.' };
  }

  let detected: 'png' | 'jpeg' | 'webp' | null = null;
  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detected = 'png';
    // Guard against PNG decompression bombs by checking IHDR width & height
    if (buffer.length >= 24 && buffer.toString('ascii', 12, 16) === 'IHDR') {
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      if (
        width === 0 ||
        height === 0 ||
        width > MAX_OCR_IMAGE_DIMENSION ||
        height > MAX_OCR_IMAGE_DIMENSION ||
        width * height > MAX_OCR_IMAGE_PIXELS
      ) {
        return { valid: false, error: 'Rozlišení PNG obrázku je neplatné nebo příliš velké.' };
      }
    }
  } else if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detected = 'jpeg';
  } else if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    detected = 'webp';
  }

  if (!detected) {
    return { valid: false, error: 'Nepodporovaný formát obrázku (vyžadováno PNG, JPEG nebo WebP).' };
  }

  if (declaredMime) {
    const norm = declaredMime.toLowerCase();
    const expected = norm === 'jpg' ? 'jpeg' : norm;
    if (expected !== detected) {
      return { valid: false, error: 'Hlavička obrázku neodpovídá deklarovanému formátu.' };
    }
  }

  return { valid: true, format: detected };
}

// Cached Pokédex dictionary (normalized key -> display name)
let pokedexMapCache: Map<string, string> | null = null;
let pokedexEntriesCache: Array<{ key: string; display: string }> | null = null;

function normalizeAlpha(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function formatSlugToDisplayName(slug: string): string {
  const special: Record<string, string> = {
    'mr-mime': 'Mr. Mime',
    'mime-jr': 'Mime Jr.',
    'mr-rime': 'Mr. Rime',
    'ho-oh': 'Ho-Oh',
    'porygon-z': 'Porygon-Z',
    'porygon2': 'Porygon2',
    'type-null': 'Type: Null',
    'jangmo-o': 'Jangmo-o',
    'hakamo-o': 'Hakamo-o',
    'kommo-o': 'Kommo-o',
    'farfetchd': "Farfetch'd",
    'sirfetchd': "Sirfetch'd",
    'flabebe': 'Flabébé',
  };
  if (special[slug]) return special[slug];
  return slug
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export function loadPokedexDictionary(): {
  map: Map<string, string>;
  entries: Array<{ key: string; display: string }>;
} {
  if (pokedexMapCache && pokedexEntriesCache) {
    return { map: pokedexMapCache, entries: pokedexEntriesCache };
  }

  const map = new Map<string, string>();
  const rawMeta = getPokedexMetaIndex();
  if (rawMeta && typeof rawMeta === 'object') {
    for (const key of Object.keys(rawMeta)) {
      const display = formatSlugToDisplayName(key);
      const norm = normalizeAlpha(key);
      if (norm.length >= 3) {
        map.set(norm, display);
      }
    }
  }

  if (map.size <= 100) {
    const fallbackCatalogPath = path.resolve(__dirname, '../../../frontend/src/data/pokedexCatalog.json');
    if (fs.existsSync(fallbackCatalogPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(fallbackCatalogPath, 'utf8'));
        if (Array.isArray(raw)) {
          for (const item of raw) {
            const en = item?.names?.en || item?.slug;
            const cs = item?.names?.cs;
            if (en) map.set(normalizeAlpha(en), en);
            if (cs) map.set(normalizeAlpha(cs), cs);
          }
        }
      } catch {
        // Fallback catalog unavailable
      }
    }
  }

  // Always include Nidoran variants, accented Flabébé & popular staples as safety net
  const extras = [
    'Nidoran',
    'Flabébé',
    'Pikachu',
    'Bulbasaur',
    'Charmander',
    'Squirtle',
    'Caterpie',
    'Eevee',
    'Pidgey',
    'Oddish',
    'Gengar',
  ];
  for (const name of extras) {
    const k = normalizeAlpha(name);
    if (!map.has(k)) map.set(k, name);
  }

  pokedexMapCache = map;
  pokedexEntriesCache = Array.from(map.entries()).map(([key, display]) => ({ key, display }));
  return { map, entries: pokedexEntriesCache };
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[b.length];
}

const UI_NOISE_WORDS = new Set([
  'pokemon',
  'egg',
  'eggs',
  'tag',
  'tags',
  'search',
  'recent',
  'favorite',
  'favorites',
  'number',
  'combat',
  'power',
  'name',
  'age0',
  'age',
  'party',
  'battle',
  'cp',
  'hp',
  'new',
  'all',
  'shiny',
  'shadow',
  'lucky',
  'purified',
  'evolve',
  'evolutionary',
  'line',
  'can',
  'see',
  'more',
  'show',
  'less',
  'dynamax',
  'gigantamax',
  'mega',
  'costume',
  'hatched',
  'traded',
  'buddy',
  'defender',
  'candy',
  'stardust',
  // Common Pokémon GO Item Bag / Shop / Profile / Type / OS notification words that could fuzzy-match Pokédex names
  'golden',
  'silver',
  'steel',
  'minut',
  'minute',
  'minutes',
  'berry',
  'berries',
  'potion',
  'revive',
  'incubator',
  'incubators',
  'pokecoins',
  'coins',
  'trainer',
  'profile',
  'medals',
  'storage',
  'upgrade',
  'remote',
  'premium',
  'raid',
  'pass',
  'item',
  'items',
  'shop',
  'journal',
]);

function matchTokenToPokedex(token: string): string | null {
  const norm = normalizeAlpha(token)
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/5/g, 's');
  const rawNorm = normalizeAlpha(token);

  if (rawNorm.length < 3 || /^\d+$/.test(rawNorm)) return null;
  if (UI_NOISE_WORDS.has(rawNorm)) return null;

  const { map, entries } = loadPokedexDictionary();
  const exact = map.get(rawNorm) || map.get(norm);
  if (exact) return exact;

  // Allow 1-character OCR typo tolerance ONLY for names >= 5 chars
  if (rawNorm.length >= 5) {
    let best: string | null = null;
    let bestDist = 2;
    for (const entry of entries) {
      if (Math.abs(entry.key.length - rawNorm.length) > 1) continue;
      // First letter must match for reliability in alphabetical/cipher contests
      if (entry.key[0] !== rawNorm[0] && entry.key[0] !== norm[0]) continue;
      const dist = Math.min(levenshtein(rawNorm, entry.key), levenshtein(norm, entry.key));
      if (dist < bestDist) {
        bestDist = dist;
        best = entry.display;
        if (dist === 1) break;
      }
    }
    return best;
  }

  return null;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function getOcrMonthlyUsage(options?: { forceCloud?: boolean }): Promise<OcrMonthlyUsage> {
  const month = getCurrentMonthKey();
  const key = `contest_ocr_usage_${month}`;
  const stored = await dataStore.get<{ count: number }>(key, {
    defaultValue: { count: 0 },
    forceCloud: options?.forceCloud ?? false,
  });
  return {
    month,
    visionCalls: stored?.count || 0,
    visionLimit: VISION_MONTHLY_FREE_CAP,
  };
}

async function incrementVisionUsage(): Promise<number> {
  const month = getCurrentMonthKey();
  const key = `contest_ocr_usage_${month}`;
  const stored = await dataStore.get<{ count: number }>(key, {
    defaultValue: { count: 0 },
    forceCloud: true,
  });
  const nextCount = (stored?.count || 0) + 1;
  await dataStore.set(key, { count: nextCount, updatedAt: new Date().toISOString() });
  return nextCount;
}

const DEFAULT_GCP_QUOTA_PROJECT = 'pokego-event-tracker-2026';
const LOCAL_ADC_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedLocalAdcToken: { token: string; expiresAt: number } | null = null;

async function getGcpMetadataAccessToken(): Promise<string | null> {
  // Only query GCP metadata server when running on Google Cloud Run / GCE
  if (!process.env.K_SERVICE && !process.env.GOOGLE_CLOUD_PROJECT) {
    return null;
  }
  try {
    const res = await axios.get(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        timeout: 2000,
      }
    );
    return res.data?.access_token || null;
  } catch {
    return null;
  }
}

async function getLocalAdcAccessToken(): Promise<string | null> {
  // Skip local GCP ADC during unit tests so tests stay 100% offline and deterministic
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return null;
  }

  const now = Date.now();
  if (cachedLocalAdcToken && cachedLocalAdcToken.expiresAt > now) {
    return cachedLocalAdcToken.token;
  }

  try {
    const { GoogleAuth } = await import('google-auth-library');
    const auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-vision'],
    });
    const client = await auth.getClient();
    const tokenRes = await client.getAccessToken();
    const token = typeof tokenRes === 'string' ? tokenRes : tokenRes?.token || null;
    if (token) {
      cachedLocalAdcToken = { token, expiresAt: now + LOCAL_ADC_TOKEN_TTL_MS };
      return token;
    }
  } catch {
    // Fall through to gcloud CLI fallback
  }

  try {
    const { execFile } = await import('child_process');
    const { promisify } = await import('util');
    const execFileAsync = promisify(execFile);
    const args = ['auth', 'application-default', 'print-access-token'];
    const { stdout } =
      process.platform === 'win32'
        ? await execFileAsync('cmd.exe', ['/d', '/s', '/c', 'gcloud.cmd', ...args], {
            encoding: 'utf8',
            timeout: 10000,
          })
        : await execFileAsync('gcloud', args, {
            encoding: 'utf8',
            timeout: 10000,
          });
    const out = stdout.trim();
    if (out) {
      cachedLocalAdcToken = { token: out, expiresAt: now + LOCAL_ADC_TOKEN_TTL_MS };
      return out;
    }
  } catch {
    // Local ADC unavailable; caller falls back to Tesseract.js
  }

  return null;
}

function sortWordsInGridOrder(words: OcrWordBox[]): string[] {
  if (words.length === 0) return [];
  const heights = words.map((w) => w.height).filter((h) => h > 0).sort((a, b) => a - b);
  const medianHeight = heights.length > 0 ? heights[Math.floor(heights.length / 2)] : 24;
  const rowTolerance = Math.max(14, medianHeight * 0.85);

  const sortedByY = [...words].sort((a, b) => a.y - b.y);
  const rows: OcrWordBox[][] = [];

  for (const w of sortedByY) {
    const lastRow = rows[rows.length - 1];
    if (!lastRow) {
      rows.push([w]);
      continue;
    }
    const avgY = lastRow.reduce((sum, item) => sum + item.y, 0) / lastRow.length;
    if (Math.abs(w.y - avgY) <= rowTolerance) {
      lastRow.push(w);
    } else {
      rows.push([w]);
    }
  }

  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((w) => w.text)
      .join(' ')
  );
}

async function runGoogleCloudVisionOcr(
  base64Content: string
): Promise<{ rawText: string; orderedLines: string[]; words: OcrWordBox[] } | null> {
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();
  let accessToken: string | null = null;
  let usedLocalAdc = false;

  if (!apiKey) {
    accessToken = await getGcpMetadataAccessToken();
    if (!accessToken) {
      accessToken = await getLocalAdcAccessToken();
      usedLocalAdc = Boolean(accessToken);
    }
  }

  if (!apiKey && !accessToken) {
    return null;
  }

  const endpoint = apiKey
    ? `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`
    : 'https://vision.googleapis.com/v1/images:annotate';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  if (usedLocalAdc) {
    headers['x-goog-user-project'] =
      process.env.GOOGLE_CLOUD_VISION_QUOTA_PROJECT?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
      process.env.GCS_PROJECT_ID?.trim() ||
      DEFAULT_GCP_QUOTA_PROJECT;
  }

  let response;
  try {
    response = await axios.post(
      endpoint,
      {
        requests: [
          {
            image: { content: base64Content },
            features: [{ type: 'TEXT_DETECTION' }],
          },
        ],
      },
      { headers, timeout: 12000 }
    );
  } catch (err) {
    if (usedLocalAdc) {
      cachedLocalAdcToken = null;
    }
    throw err;
  }

  const first = response.data?.responses?.[0];
  if (first?.error) {
    throw new Error(first.error.message || 'Google Cloud Vision API error');
  }

  const annotations: any[] = first?.textAnnotations || [];
  if (annotations.length === 0) {
    return { rawText: '', orderedLines: [], words: [] };
  }

  const rawText: string = annotations[0]?.description || '';
  const words: OcrWordBox[] = annotations.slice(1).map((ann: any) => {
    const verts: Array<{ x?: number; y?: number }> = ann.boundingPoly?.vertices || [];
    const xs = verts.map((v) => v.x ?? 0);
    const ys = verts.map((v) => v.y ?? 0);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      text: String(ann.description || '').trim(),
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  });

  const orderedLines = sortWordsInGridOrder(words);
  return { rawText, orderedLines, words };
}

function extractTesseractWordBoxes(data: any): OcrWordBox[] {
  const words: OcrWordBox[] = [];
  for (const block of data?.blocks || []) {
    for (const para of block?.paragraphs || []) {
      for (const line of para?.lines || []) {
        for (const w of line?.words || []) {
          const text = String(w?.text || '').trim();
          const bbox = w?.bbox;
          if (!text || !bbox) continue;
          words.push({
            text,
            x: bbox.x0 ?? 0,
            y: bbox.y0 ?? 0,
            width: Math.max(1, (bbox.x1 ?? 0) - (bbox.x0 ?? 0)),
            height: Math.max(1, (bbox.y1 ?? 0) - (bbox.y0 ?? 0)),
          });
        }
      }
    }
  }
  return words;
}

async function runTesseractFallbackOcr(
  imageBuffer: Buffer
): Promise<{ rawText: string; orderedLines: string[]; words?: OcrWordBox[] }> {
  const tesseract = await import('tesseract.js');

  if (typeof tesseract.createWorker === 'function') {
    const worker = await tesseract.createWorker('eng');
    try {
      // PSM 11 (SPARSE_TEXT) dramatically improves reading PoGo UI grids & search bar pills (e.g. age0)
      await worker.setParameters({ tessedit_pageseg_mode: '11' as any });
      const res1 = await worker.recognize(imageBuffer, {}, { blocks: true });
      let rawText = res1?.data?.text || '';
      const words = extractTesseractWordBoxes(res1?.data);
      let orderedLines =
        words.length > 0
          ? sortWordsInGridOrder(words)
          : rawText
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean);

      // If sparse-text pass didn't spot age0, run a quick PSM 6 pass on the same worker to catch search-bar edge cases
      if (!detectAge0Filter(rawText, orderedLines)) {
        await worker.setParameters({ tessedit_pageseg_mode: '6' as any });
        const res2 = await worker.recognize(imageBuffer);
        const pass2Text = res2?.data?.text || '';
        const pass2Lines = pass2Text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (detectAge0Filter(pass2Text, pass2Lines)) {
          const matchingLine = pass2Lines.find((l) => detectAge0Filter(l, [l]));
          if (matchingLine) {
            orderedLines = [matchingLine, ...orderedLines];
          }
          rawText = `${pass2Text}\n${rawText}`;
        }
      }

      return { rawText, orderedLines, words: words.length > 0 ? words : undefined };
    } finally {
      await worker.terminate();
    }
  }

  const result = await tesseract.recognize(imageBuffer, 'eng');
  const rawText = result?.data?.text || '';
  const orderedLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return { rawText, orderedLines };
}

export async function extractTextFromScreenshot(dataUrl: string): Promise<OcrExtractionResult> {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    const usage = await getOcrMonthlyUsage();
    return {
      provider: 'none',
      rawText: '',
      orderedLines: [],
      error: 'Neplatný formát obrázku.',
      visionCallsThisMonth: usage.visionCalls,
      visionMonthlyLimit: usage.visionLimit,
    };
  }

  const declaredMime = match[1].toLowerCase();
  const base64Content = match[2];
  const buffer = Buffer.from(base64Content, 'base64');
  const validation = validateOcrImageBuffer(buffer, declaredMime);
  if (!validation.valid) {
    const usage = await getOcrMonthlyUsage();
    return {
      provider: 'none',
      rawText: '',
      orderedLines: [],
      error: validation.error,
      visionCallsThisMonth: usage.visionCalls,
      visionMonthlyLimit: usage.visionLimit,
    };
  }

  // 1. Primary: Google Cloud Vision API (serialized with mutex + fresh cloud usage read to prevent racing past 950/month cap)
  const visionOutcome = await withResourceLock('contest_ocr_vision_quota', async () => {
    const usage = await getOcrMonthlyUsage({ forceCloud: true });
    if (usage.visionCalls >= VISION_MONTHLY_FREE_CAP) {
      return { result: null as OcrExtractionResult | null, usage };
    }
    try {
      const visionRes = await runGoogleCloudVisionOcr(base64Content);
      if (visionRes) {
        const updatedCalls = await incrementVisionUsage();
        return {
          result: {
            provider: 'google_vision' as const,
            rawText: visionRes.rawText,
            orderedLines: visionRes.orderedLines,
            words: visionRes.words,
            visionCallsThisMonth: updatedCalls,
            visionMonthlyLimit: VISION_MONTHLY_FREE_CAP,
          },
          usage: { ...usage, visionCalls: updatedCalls },
        };
      }
    } catch (err: any) {
      console.warn(
        `[ContestOCR] Google Cloud Vision unavailable/failed (${err?.message || err}), falling back to Tesseract.js`
      );
    }
    return { result: null as OcrExtractionResult | null, usage };
  });

  if (visionOutcome.result) {
    return visionOutcome.result;
  }
  const usage = visionOutcome.usage;

  // 2. Fallback: Tesseract.js local OCR (capped via concurrency semaphore)
  try {
    const tessRes = await withTesseractSlot(() => runTesseractFallbackOcr(buffer));
    return {
      provider: 'tesseract',
      rawText: tessRes.rawText,
      orderedLines: tessRes.orderedLines,
      words: tessRes.words,
      visionCallsThisMonth: usage.visionCalls,
      visionMonthlyLimit: VISION_MONTHLY_FREE_CAP,
    };
  } catch (err: any) {
    console.error('[ContestOCR] Tesseract fallback failed:', err?.message || err);
    return {
      provider: 'none',
      rawText: '',
      orderedLines: [],
      error: err?.message || 'OCR se nepodařilo spustit.',
      visionCallsThisMonth: usage.visionCalls,
      visionMonthlyLimit: VISION_MONTHLY_FREE_CAP,
    };
  }
}

/**
 * Matches realistic OCR renderings of Pokémon GO's `age0` search filter while
 * strictly rejecting false positives like `age1`, `age10`, `age01`, `stage0`, `page0`, or bare `age`.
 */
const AGE0_FILTER_REGEX =
  /(?:^|[^a-zA-Z0-9])(?:[qQoO09])?(?:[aAáÁàÀâÂäÄãÃåÅ][gGqQ96][eEéÉèÈêÊëË]|[aAáÁàÀâÂäÄãÃåÅ][gG]3)[ \t]*(?:[0oODQØø°\u041E\u043E\u25CB]|\(\)|\[\])(?:[ \t]*-[ \t]*\d+)?(?=$|[^a-zA-Z0-9]|[xX](?=$|[^a-zA-Z0-9]))/;

export function detectAge0Filter(rawText: string, orderedLines: string[]): boolean {
  const linesText = (orderedLines || []).join('\n');
  const combined = `${linesText}\n${rawText || ''}`.normalize('NFC');
  return AGE0_FILTER_REGEX.test(combined);
}

/**
 * Extracts valid Pokédex Pokémon names from ordered OCR lines in visual grid order.
 */
export function extractPokemonNamesFromLines(orderedLines: string[]): string[] {
  const detected: string[] = [];

  for (const line of orderedLines) {
    // Skip the search-bar line containing `age0` so compound search queries like `age0,cryogonal`
    // cannot spoof or duplicate a Pokémon that isn't actually present in the inventory grid.
    if (AGE0_FILTER_REGEX.test(line.normalize('NFC'))) {
      continue;
    }

    // Strip CP labels like "CP 1234" or "CP1234" or standalone numbers
    const cleanedLine = line.replace(/\bCP\s*\d+\b/gi, ' ').replace(/\b\d+\b/g, ' ');
    const rawTokens = cleanedLine
      .split(/[\s|,;/\\•·]+/)
      .map((t) => t.replace(/^[^a-zA-ZÀ-ž0-9]+|[^a-zA-ZÀ-ž0-9'.:-]+$/g, '').trim())
      .filter(Boolean);

    let i = 0;
    while (i < rawTokens.length) {
      // Check two-word Pokémon names first (e.g. "Mr. Mime", "Tapu Koko", "Ho-Oh")
      if (i + 1 < rawTokens.length) {
        const pair = `${rawTokens[i]} ${rawTokens[i + 1]}`;
        const pairMatch = matchTokenToPokedex(pair);
        if (pairMatch) {
          detected.push(pairMatch);
          i += 2;
          continue;
        }
      }
      const singleMatch = matchTokenToPokedex(rawTokens[i]);
      if (singleMatch) {
        detected.push(singleMatch);
      }
      i += 1;
    }
  }

  return detected;
}

function getInitialLetter(pokemonName: string): string {
  const norm = normalizeAlpha(pokemonName);
  return norm ? norm[0].toUpperCase() : '';
}

function findAlphabeticalSubsequence(
  names: string[],
  length: number
): string[] | null {
  if (names.length < length || length < 2) return null;
  for (let start = 0; start <= names.length - length; start++) {
    const slice = names.slice(start, start + length);
    let ascending = true;
    for (let j = 1; j < slice.length; j++) {
      const prevL = getInitialLetter(slice[j - 1]);
      const currL = getInitialLetter(slice[j]);
      if (!prevL || !currL || currL <= prevL) {
        ascending = false;
        break;
      }
    }
    if (ascending) return slice;
  }
  return null;
}

function findWordCipherSubsequence(
  names: string[],
  targetWord: string
): string[] | null {
  const letters = normalizeAlpha(targetWord).toUpperCase().replace(/[^A-Z]/g, '');
  if (!letters || names.length < letters.length) return null;

  for (let start = 0; start <= names.length - letters.length; start++) {
    const slice = names.slice(start, start + letters.length);
    let matches = true;
    for (let j = 0; j < letters.length; j++) {
      if (getInitialLetter(slice[j]) !== letters[j]) {
        matches = false;
        break;
      }
    }
    if (matches) return slice;
  }
  return null;
}

/**
 * Pure evaluator (easily unit-tested without calling external OCR).
 */
export function evaluateInventoryComboFromOcr(
  ocr: Pick<OcrExtractionResult, 'provider' | 'rawText' | 'orderedLines' | 'error'>,
  config: InventoryComboConfig
): InventoryComboEvaluation {
  const checkedAt = new Date().toISOString();
  const rawTextSnippet = (ocr.rawText || '').trim().slice(0, 500) || undefined;
  const age0Detected = detectAge0Filter(ocr.rawText || '', ocr.orderedLines || []);
  const detectedPokemon = extractPokemonNamesFromLines(
    ocr.orderedLines && ocr.orderedLines.length > 0
      ? ocr.orderedLines
      : (ocr.rawText || '').split(/\r?\n/)
  );

  // If OCR failed completely or couldn't read enough Pokémon -> send to manual admin review
  const minRequiredCount =
    config.ruleMode === 'word_cipher'
      ? Math.max(2, normalizeAlpha(config.targetWord || '').length || 3)
      : config.ruleMode === 'specific_pokemon'
        ? Math.max(1, (config.requiredPokemon || []).filter(Boolean).length)
        : Math.max(2, config.comboLength || 3);

  if (ocr.provider === 'none' || detectedPokemon.length < minRequiredCount) {
    return {
      status: 'pending_review',
      reason:
        ocr.provider === 'none'
          ? 'OCR nebylo dostupné – screenshot čeká na ruční kontrolu adminem.'
          : `OCR rozpoznalo jen ${detectedPokemon.length} Pokémonů z požadovaných ${minRequiredCount} – odesláno k ruční kontrole adminem.`,
      provider: ocr.provider,
      detectedPokemon,
      age0Detected,
      rawTextSnippet,
      checkedAt,
    };
  }

  // Evaluate sequence / Pokémon combo rule FIRST in BOTH directions (forward L->R and reverse chronological R->L).
  // If the Pokémon combo matches but required `age0` was not recognized by OCR, send to `pending_review`
  // instead of auto-rejecting, so an admin can inspect the search bar manually.
  const reversed = [...detectedPokemon].reverse();

  if (config.ruleMode === 'alphabetical') {
    const len = Math.max(2, Math.min(8, Number(config.comboLength) || 3));
    const fwd = findAlphabeticalSubsequence(detectedPokemon, len);
    const rev = fwd ? null : findAlphabeticalSubsequence(reversed, len);
    const matched = fwd || rev;
    if (matched) {
      const matchedDirection: 'forward' | 'reverse' = fwd ? 'forward' : 'reverse';
      if (config.requireAge0 && !age0Detected) {
        return {
          status: 'pending_review',
          reason: `Abecední postupka (${matched.join(' → ')}) splněna, ale OCR nerozpoznalo požadovaný filtr „age0“ – odesláno k ruční kontrole adminem.`,
          provider: ocr.provider,
          detectedPokemon,
          matchedSequence: matched,
          matchedDirection,
          age0Detected: false,
          rawTextSnippet,
          checkedAt,
        };
      }
      return {
        status: 'approved',
        reason: `Splněno! Nalezena abecední postupka: ${matched.join(' → ')}.`,
        provider: ocr.provider,
        detectedPokemon,
        matchedSequence: matched,
        matchedDirection,
        age0Detected,
        rawTextSnippet,
        checkedAt,
      };
    }
    return {
      status: 'rejected',
      reason:
        config.requireAge0 && !age0Detected
          ? `V rozpoznaných Pokémonech nebyla nalezena souvislá abecední postupka délky ${len} a nebyl rozpoznán ani požadovaný filtr „age0“. Rozpoznáno: ${detectedPokemon.slice(0, 9).join(', ')}.`
          : `V rozpoznaných Pokémonech nebyla nalezena souvislá abecední postupka délky ${len}. Rozpoznáno: ${detectedPokemon.slice(0, 9).join(', ')}.`,
      provider: ocr.provider,
      detectedPokemon,
      age0Detected,
      rawTextSnippet,
      checkedAt,
    };
  }

  if (config.ruleMode === 'word_cipher') {
    const word = normalizeAlpha(config.targetWord || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!word) {
      return {
        status: 'pending_review',
        reason: 'V soutěži není nastaveno cílové slovo šifry – čeká na kontrolu adminem.',
        provider: ocr.provider,
        detectedPokemon,
        age0Detected,
        rawTextSnippet,
        checkedAt,
      };
    }
    const fwd = findWordCipherSubsequence(detectedPokemon, word);
    const rev = fwd ? null : findWordCipherSubsequence(reversed, word);
    const matched = fwd || rev;
    if (matched) {
      const matchedDirection: 'forward' | 'reverse' = fwd ? 'forward' : 'reverse';
      if (config.requireAge0 && !age0Detected) {
        return {
          status: 'pending_review',
          reason: `Šifra „${word}“ (${matched.join(' → ')}) splněna, ale OCR nerozpoznalo požadovaný filtr „age0“ – odesláno k ruční kontrole adminem.`,
          provider: ocr.provider,
          detectedPokemon,
          matchedSequence: matched,
          matchedDirection,
          age0Detected: false,
          rawTextSnippet,
          checkedAt,
        };
      }
      return {
        status: 'approved',
        reason: `Splněno! Šifra „${word}“ ověřena: ${matched.join(' → ')}.`,
        provider: ocr.provider,
        detectedPokemon,
        matchedSequence: matched,
        matchedDirection,
        age0Detected,
        rawTextSnippet,
        checkedAt,
      };
    }
    return {
      status: 'rejected',
      reason:
        config.requireAge0 && !age0Detected
          ? `V rozpoznaných Pokémonech nebyla nalezena souvislá řada tvořící slovo „${word}“ a nebyl rozpoznán ani požadovaný filtr „age0“. Rozpoznáno: ${detectedPokemon.slice(0, 9).join(', ')}.`
          : `V rozpoznaných Pokémonech nebyla nalezena souvislá řada tvořící slovo „${word}“. Rozpoznáno: ${detectedPokemon.slice(0, 9).join(', ')}.`,
      provider: ocr.provider,
      detectedPokemon,
      age0Detected,
      rawTextSnippet,
      checkedAt,
    };
  }

  // Mode: specific_pokemon
  const required = (config.requiredPokemon || []).map((p) => p.trim()).filter(Boolean);
  if (required.length === 0) {
    return {
      status: 'pending_review',
      reason: 'V soutěži nejsou nastaveni požadovaní Pokémoni – čeká na kontrolu adminem.',
      provider: ocr.provider,
      detectedPokemon,
      age0Detected,
      rawTextSnippet,
      checkedAt,
    };
  }
  const detectedNormSet = new Set(detectedPokemon.map((p) => normalizeAlpha(p)));
  const matchedList: string[] = [];
  const missingList: string[] = [];

  for (const reqName of required) {
    const reqNorm = normalizeAlpha(reqName);
    if (detectedNormSet.has(reqNorm)) {
      matchedList.push(reqName);
    } else {
      missingList.push(reqName);
    }
  }

  if (missingList.length === 0) {
    if (config.requireAge0 && !age0Detected) {
      return {
        status: 'pending_review',
        reason: `Všichni požadovaní Pokémoni nalezeni (${matchedList.join(', ')}), ale OCR nerozpoznalo požadovaný filtr „age0“ – odesláno k ruční kontrole adminem.`,
        provider: ocr.provider,
        detectedPokemon,
        matchedSequence: matchedList,
        age0Detected: false,
        rawTextSnippet,
        checkedAt,
      };
    }
    return {
      status: 'approved',
      reason: `Splněno! Všichni požadovaní Pokémoni nalezeni: ${matchedList.join(', ')}.`,
      provider: ocr.provider,
      detectedPokemon,
      matchedSequence: matchedList,
      age0Detected,
      rawTextSnippet,
      checkedAt,
    };
  }

  return {
    status: 'rejected',
    reason:
      config.requireAge0 && !age0Detected
        ? `Na screenshotu chybí požadovaní Pokémoni: ${missingList.join(', ')} a nebyl rozpoznán ani požadovaný filtr „age0“.`
        : `Na screenshotu chybí požadovaní Pokémoni: ${missingList.join(', ')}.`,
    provider: ocr.provider,
    detectedPokemon,
    age0Detected,
    rawTextSnippet,
    checkedAt,
  };
}

export async function runInventoryComboVerification(
  screenshotDataUrl: string,
  config: InventoryComboConfig
): Promise<InventoryComboEvaluation> {
  const ocr = await extractTextFromScreenshot(screenshotDataUrl);
  return evaluateInventoryComboFromOcr(ocr, config);
}
