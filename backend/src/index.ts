import './loadEnv';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import net from 'net';
import path from 'path';
import cron from 'node-cron';
import axios from 'axios';
import crypto from 'crypto';
import {
  buildSynthesizedEventDetails,
  flushEventDetailsCache,
  isClobberedSynthesizedDetails,
  isParentScheduleContainerUrl,
  isSynthesizedScheduleEventId,
  scrapeEvents,
  scrapeEventDetails,
} from './scraper';
import { 
  loadCustomEvents, 
  saveCustomEvents, 
  CustomEvent, 
  loadPokemonIconOverrides, 
  savePokemonIconOverrides, 
  loadCustomCostumes,
  saveCustomCostumes,
  loadCustomRaidBosses, 
  saveCustomRaidBosses, 
  CustomRaidBoss,
  loadEventsListCache,
  saveEventsListCache,
  loadRocketLineupsCache,
  saveRocketLineupsCache,
  loadEggPoolCache,
  saveEggPoolCache,
  loadResearchCache,
  saveResearchCache,
  loadEventDetailsCache,
  saveEventDetailsCache,
  loadFriendListings,
  addFriendListing,
  deleteFriendListing,
  importFriendListings,
  FriendListing,
  FriendListingOwnershipError,
  loadCustomGuides,
  saveCustomGuides,
  getEnrichedGuidesList,
  CustomGuideArticle
} from './storage';
import { dataStore } from './dataStore';
import {
  validateRecordInput,
  recordPokedleRound,
  getPublicPokedleStats,
  getAdminPokedleStats,
  resetPokedleStats,
} from './services/pokedleStatsService';
import { generateBotHtml, generate404Html, extractSpaScriptTags, RouteTarget, Language } from './ssr';
import {
  generateEventsMarkdown,
  generateSingleEventMarkdown,
  generateRaidsMarkdown,
  generateResearchMarkdown,
  generateEggsMarkdown,
  generateRocketMarkdown,
  generateSummaryMarkdown,
  AgentLanguage
} from './agent/markdownGenerator';
import { checkAndSyncPvPokeGamemaster } from './services/pvpokeGamemasterService';
import { generateRankings } from './scripts/generateRankings';
import { createContestRouter } from './routes/contestRoutes';
import { createRotationRouter } from './routes/rotationRoutes';
import { createSocialRouter } from './routes/socialRoutes';
import {
  planSocialJobsForEvents,
  processDueSocialJobs,
  refreshQueuedSocialJobsForEvent,
} from './services/socialQueueService';
import {
  computeEncounterStats,
  populateSpecialEventDetailsImages,
  resolveCleanPokemonSprite,
} from './ingest/pokemonStatsEngine';
import { isProhibitedAssetUrl, setCustomCostumeOverrides } from './assets/assetResolver';
import {
  deleteCustomCostumeEntry,
  SAFE_COSTUME_ASSET_FILENAME_RE,
  upsertCustomCostumeEntry,
} from './assets/costumeRegistry';
import { sortRaidBossesDescending } from './ingest/enrichmentPipelines';
import {
  ingestSingleOfficialArticle,
  isOfficialArticleUrl,
  isOfficialPokemonGoUrl,
  OFFICIAL_NEWS_LISTING_URL,
} from './ingest/officialNewsIngest';
import {
  buildEventDetailsSnapshotMap,
  extractScheduledMaxBattles,
  normalizeSpecialEventDetailsQuality,
  sanitizeEventForPublic,
  syncEventQualityAndMaxBattles,
  writeFallbackSnapshots
} from './services/rotationManagerService';
import {
  getLastRaidReconciliationReport,
  hasRaidRotationCrossedBoundary
} from './services/raidReconciliationService';
import type { MaxBattleBoss, RaidReconciliationReport } from './types';

// Simple in-memory rate limiter with explicit scope isolation & bounded memory
const MAX_RATE_LIMIT_ENTRIES = 20_000;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
let autoLimiterScopeSeq = 0;

function pruneRateLimitMap(now: number): void {
  for (const [key, entry] of rateLimitMap) {
    if (now > entry.resetAt) rateLimitMap.delete(key);
  }
  while (rateLimitMap.size >= MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = rateLimitMap.keys().next().value;
    if (oldestKey === undefined) break;
    rateLimitMap.delete(oldestKey);
  }
}

export function resetRateLimitStore(): void {
  rateLimitMap.clear();
}

function timingSafeHeaderMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Safely resolves the client IP for rate limiting across:
 *   1. Direct / Firebase Hosting -> Cloud Run (default: Express req.ip with trust proxy = 1)
 *   2. Cloudflare Orange Cloud -> Firebase Hosting -> Cloud Run:
 *      - Preferred (cryptographically unspoofable): set CF_ORIGIN_SECRET in Cloud Run and
 *        inject matching `X-CF-Origin-Secret` via a Cloudflare Transform Rule.
 *      - Fallback opt-in: set TRUST_CLOUDFLARE_PROXY=true (requires valid `cf-connecting-ip` + `cf-ray`).
 * Never trusts spoofable leftmost X-Forwarded-For or unverified cf-connecting-ip headers.
 */
export function resolveClientIp(req: express.Request): string {
  const rawCfIp = typeof req.headers?.['cf-connecting-ip'] === 'string'
    ? req.headers['cf-connecting-ip'].trim()
    : '';
  const validCfIp = rawCfIp && net.isIP(rawCfIp) !== 0 ? rawCfIp : '';

  if (validCfIp) {
    const originSecret = (process.env.CF_ORIGIN_SECRET || '').trim();
    if (originSecret) {
      const providedSecret = typeof req.headers?.['x-cf-origin-secret'] === 'string'
        ? req.headers['x-cf-origin-secret'].trim()
        : '';
      if (timingSafeHeaderMatch(providedSecret, originSecret)) {
        return validCfIp;
      }
    } else if (
      process.env.TRUST_CLOUDFLARE_PROXY === 'true' &&
      typeof req.headers?.['cf-ray'] === 'string' &&
      req.headers['cf-ray'].trim().length > 0
    ) {
      return validCfIp;
    }
  }

  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function rateLimit(windowMs: number, maxRequests: number, scope?: string) {
  const scopePrefix = scope || `rl_${++autoLimiterScopeSeq}`;
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const clientIp = resolveClientIp(req);
    const key = `${scopePrefix}:${clientIp}`;
    const now = Date.now();
    const entry = rateLimitMap.get(key);
    if (!entry || now > entry.resetAt) {
      if (rateLimitMap.size >= MAX_RATE_LIMIT_ENTRIES) {
        pruneRateLimitMap(now);
      }
      rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests, please try again later' });
    }
    next();
  };
}
// Clean up old rate limit entries every 5 minutes
const rateLimitCleanupTimer = setInterval(() => {
  pruneRateLimitMap(Date.now());
}, 5 * 60 * 1000);
rateLimitCleanupTimer.unref();

function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
}

function safeServerErrorMessage(err: unknown, fallback: string, context?: string): string {
  if (context) {
    console.error(`[${context}]`, err);
  } else {
    console.error(err);
  }
  if (isProductionEnv()) {
    return fallback;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  const isHttps =
    isProductionEnv() ||
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // Prevent search engines from indexing direct Cloud Run *.run.app origin hostnames (GCP-12)
  const hostHeader = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (hostHeader.endsWith('.run.app')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});
const PORT = Number(process.env.PORT) || 8080;
const MAX_ACTIVE_ADMIN_TOKENS = 1000;
const ADMIN_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const activeAdminTokens = new Map<string, number>();

const PROD_ALLOWED_ORIGINS = [
  'https://pogoevents.app',
  'https://pokemon-go-event-tracker.web.app',
];
const DEV_ALLOWED_ORIGINS = [
  ...PROD_ALLOWED_ORIGINS,
  'http://localhost:3000',
  'http://localhost:4000',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:4000',
];

// Enable CORS so the frontend app can call the API (localhost strictly disabled in production)
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    if (isProductionEnv()) {
      return callback(null, PROD_ALLOWED_ORIGINS.includes(origin));
    }
    if (
      DEV_ALLOWED_ORIGINS.includes(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true
}));

// Tighten global JSON payload limit to 1mb; keep 6mb only on routes that require bulk/image uploads
const largeJsonParser = express.json({ limit: '6mb' });
app.use((req, res, next) => {
  // Route-level parser handles custom social media uploads after requireAuth (up to 35mb)
  if (/^\/api\/admin\/social\/jobs\/[^/]+\/upload-media$/.test(req.path)) {
    return next();
  }
  const isLargeUploadRoute =
    req.path === '/api/admin/import' ||
    req.path === '/api/admin/costumes' ||
    req.path === '/api/admin/guides/import' ||
    req.path === '/api/admin/friends/import' ||
    /^\/api\/contests\/[^/]+\/inventory-combo$/.test(req.path) ||
    /^\/api\/contests\/admin\/contests(?:\/[^/]+)?$/.test(req.path);
  if (isLargeUploadRoute) {
    return largeJsonParser(req, res, next);
  }
  return express.json({ limit: '1mb' })(req, res, next);
});

// Apply rate limiting with isolated per-limiter scopes:
// 1) Login route (prevent brute-force): max 30 requests / min
app.use('/api/admin/login', rateLimit(60 * 1000, 30, 'admin:login'));
// 2) Authenticated admin routes: max 600 requests / min
app.use('/api/admin', rateLimit(60 * 1000, 600, 'admin:all'));
// 3) General public API routes: max 300 requests / min (skip /admin which has its own 600/min bucket)
const publicApiRateLimiter = rateLimit(60 * 1000, 300, 'api:public');
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/admin')) return next();
  return publicApiRateLimiter(req, res, next);
});

// Dedicated local community contests API (/api/contests/*)
app.use('/api/contests', createContestRouter(rateLimit));

// Automated social media distribution API (/api/admin/social/*)
app.use(
  '/api/admin/social',
  createSocialRouter({
    requireAuth,
    isAdminRequest,
    getEventsAndDetails: async () => {
      const events = (await loadEventsListCache()) || [];
      const detailsMap = await buildEventDetailsSnapshotMap(events).catch(() => ({}));
      return { events, detailsMap };
    },
  })
);

// Rotation Manager Admin CRUD & Phase 5 Crowdsourcing API (/api/admin/rotations/* & /api/rotations/report)
app.use(
  '/api',
  createRotationRouter({
    requireAuth,
    rateLimit,
    onRotationChanged: category => {
      if (category === 'raids') {
        deleteFromCache('raid_bosses');
        deleteFromCache('events_list');
      } else if (category === 'rocket') deleteFromCache('rocket_lineups');
      else if (category === 'eggs') deleteFromCache('egg_pool');
      else if (category === 'research') deleteFromCache('field_research');
      else if (category === 'monthly-schedule') {
        deleteFromCache('events_list');
        deleteFromCache('max_battles');
      }
    }
  })
);

// Public read-only proxy for rendered social media assets (PNG/MP4) stored in GCS
// Avoids 403 on Uniform Bucket-Level Access GCS buckets and serves under verified pogoevents.app domain
const SAFE_SOCIAL_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;
app.get('/api/social-media/:jobId/:filename', async (req, res) => {
  const { jobId, filename } = req.params;
  if (
    !SAFE_SOCIAL_SEGMENT_RE.test(jobId) ||
    !SAFE_SOCIAL_SEGMENT_RE.test(filename) ||
    jobId.includes('..') ||
    filename.includes('..')
  ) {
    return res.status(400).json({ error: 'Invalid media path' });
  }
  try {
    const downloaded = await dataStore.downloadBinary(`social-media/${jobId}/${filename}`);
    if (!downloaded) {
      return res.status(404).json({ error: 'Media asset not found' });
    }
    res.setHeader('Content-Type', downloaded.contentType);
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    res.setHeader('Accept-Ranges', 'bytes');

    const totalLength = downloaded.buffer.length;
    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    if (rangeHeader) {
      const rangeMatch = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
      if (!rangeMatch || (!rangeMatch[1] && !rangeMatch[2])) {
        res.setHeader('Content-Range', `bytes */${totalLength}`);
        return res.status(416).end();
      }
      const start = rangeMatch[1] ? parseInt(rangeMatch[1], 10) : Math.max(0, totalLength - parseInt(rangeMatch[2], 10));
      const end = rangeMatch[2] && rangeMatch[1] ? Math.min(totalLength - 1, parseInt(rangeMatch[2], 10)) : totalLength - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || start >= totalLength) {
        res.setHeader('Content-Range', `bytes */${totalLength}`);
        return res.status(416).end();
      }
      const slice = downloaded.buffer.subarray(start, end + 1);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLength}`);
      res.setHeader('Content-Length', String(slice.length));
      return res.status(206).send(slice);
    }

    res.setHeader('Content-Length', String(totalLength));
    return res.status(200).send(downloaded.buffer);
  } catch (err: any) {
    return res.status(500).json({ error: safeServerErrorMessage(err, 'Failed serving social media asset', 'GET /api/social-media') });
  }
});

// TikTok Developers URL Prefix verification file (serves exact verification token on root & /api/* prefixes)
app.get(
  [
    '/tiktokiadDPhwnM0Cgpz7yB1XJzMO1dTQkqnDY.txt',
    '/api/tiktokiadDPhwnM0Cgpz7yB1XJzMO1dTQkqnDY.txt',
    '/api/admin/social/oauth/tiktok_en/tiktokiadDPhwnM0Cgpz7yB1XJzMO1dTQkqnDY.txt',
  ],
  (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send('tiktok-developers-site-verification=iadDPhwnM0Cgpz7yB1XJzMO1dTQkqnDY');
  }
);

// Serve sitemaps (index and sub-sitemaps) directly with fast streaming
const SAFE_SITEMAP_SUB_RE = /^[a-z0-9-]+$/i;
app.get(['/sitemap.xml', '/sitemap-:sub.xml'], (req, res) => {
  const rawSub = req.params.sub;
  if (rawSub !== undefined && !SAFE_SITEMAP_SUB_RE.test(rawSub)) {
    return res.status(400).send('Invalid sitemap name');
  }
  const filename = rawSub ? `sitemap-${rawSub}.xml` : 'sitemap.xml';
  const baseDirs = [
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '..', 'dist'),
    path.resolve(__dirname, '..', '..', 'frontend', 'out'),
    path.resolve(__dirname, '..', '..', 'frontend', 'dist'),
  ];
  for (const baseDir of baseDirs) {
    const resolved = path.resolve(baseDir, filename);
    if (!resolved.startsWith(baseDir + path.sep)) continue;
    if (fs.existsSync(resolved)) {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
      return res.sendFile(resolved);
    }
  }
  return res.status(404).send('Sitemap not found');
});

// Serve robots.txt directly
app.get('/robots.txt', (req, res) => {
  const possiblePaths = [
    path.join(__dirname, '..', 'robots.txt'),
    path.join(__dirname, '..', 'dist', 'robots.txt'),
    path.join(__dirname, '..', '..', 'frontend', 'out', 'robots.txt'),
    path.join(__dirname, '..', '..', 'frontend', 'dist', 'robots.txt'),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.sendFile(path.resolve(p));
    }
  }
  return res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /cs/soutez\nSitemap: https://pogoevents.app/sitemap.xml\n');
});

// Serve BingSiteAuth.xml directly for Bing Webmaster Tools verification
app.get('/BingSiteAuth.xml', (req, res) => {
  const possiblePaths = [
    path.join(__dirname, '..', 'BingSiteAuth.xml'),
    path.join(__dirname, '..', 'dist', 'BingSiteAuth.xml'),
    path.join(__dirname, '..', '..', 'BingSiteAuth.xml'),
    path.join(__dirname, '..', '..', 'frontend', 'public', 'BingSiteAuth.xml'),
    path.join(__dirname, '..', '..', 'frontend', 'dist', 'BingSiteAuth.xml'),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.sendFile(path.resolve(p));
    }
  }
  return res.type('application/xml').send('<?xml version="1.0"?>\n<users>\n\t<user>0746ACFAD4C7CE3636499CBA0A9D3342</user>\n</users>');
});

// ==========================================
// Hybrid Cache (In-Memory + Persistent Disk)
// ==========================================

interface CacheEntry<T> {
  data: T;
  expiry: number;
}

const MAX_MEMORY_CACHE_ENTRIES = 500;
const cache = new Map<string, CacheEntry<any>>();
const CACHE_DIR = path.resolve(__dirname, '..', '.cache');
const SAFE_EVENT_ID_RE = /^[a-z0-9][a-z0-9._-]{0,160}$/i;

function pruneMemoryCache(now: number): void {
  for (const [k, entry] of cache) {
    if (now > entry.expiry) cache.delete(k);
  }
  while (cache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function resolveSafeCachePath(key: string): string | null {
  const safeKey = String(key || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!safeKey || safeKey === '.' || safeKey === '..' || safeKey.includes('..')) {
    return null;
  }
  const resolved = path.resolve(CACHE_DIR, `${safeKey}.json`);
  if (!resolved.startsWith(CACHE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

/**
 * Returns fresh cached data if age < ttlMs.
 */
function getFromCache<T>(key: string, ttlMs: number): T | null {
  const entry = cache.get(key);
  if (entry && Date.now() <= entry.expiry) {
    return entry.data;
  }

  try {
    const cacheFilePath = resolveSafeCachePath(key);
    if (cacheFilePath && fs.existsSync(cacheFilePath)) {
      const stats = fs.statSync(cacheFilePath);
      const ageMs = Date.now() - stats.mtimeMs;
      if (ageMs < ttlMs) {
        const content = fs.readFileSync(cacheFilePath, 'utf-8');
        const data = JSON.parse(content);
        cache.set(key, { data, expiry: stats.mtimeMs + ttlMs });
        return data;
      }
    }
  } catch (err) {
    console.error('Failed to read persistent cache for %s:', key, err);
  }
  return null;
}

/**
 * Fallback to return last known cached data regardless of expiration age (Stale-While-Revalidate).
 * Prevents empty UI and fatal errors if remote sources are unreachable or rate-limited.
 */
function getStaleCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (entry && entry.data) {
    return entry.data;
  }

  try {
    const cacheFilePath = resolveSafeCachePath(key);
    if (cacheFilePath && fs.existsSync(cacheFilePath)) {
      const content = fs.readFileSync(cacheFilePath, 'utf-8');
      const data = JSON.parse(content);
      if (data) {
        cache.set(key, { data, expiry: Date.now() + 60 * 60 * 1000 });
        return data;
      }
    }
  } catch (err) {
    console.error('Failed to read stale cache for %s:', key, err);
  }
  return null;
}

function setToCache<T>(key: string, data: T, ttlMs: number) {
  if (data === null || data === undefined) return;
  // If array and empty, don't overwrite existing good non-empty cache
  if (Array.isArray(data) && data.length === 0) {
    const existing = cache.get(key);
    if (existing && Array.isArray(existing.data) && existing.data.length > 0) {
      return;
    }
  }

  const now = Date.now();
  if (cache.size >= MAX_MEMORY_CACHE_ENTRIES && !cache.has(key)) {
    pruneMemoryCache(now);
  }
  cache.set(key, { data, expiry: now + ttlMs });
  try {
    const cacheFilePath = resolveSafeCachePath(key);
    if (!cacheFilePath) return;
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    const tmpPath = `${cacheFilePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf-8');
    fs.renameSync(tmpPath, cacheFilePath);
  } catch (err) {
    console.error('Failed to write persistent cache for %s:', key, err);
  }
}

function deleteFromCache(key: string) {
  cache.delete(key);
  try {
    const cacheFilePath = resolveSafeCachePath(key);
    if (cacheFilePath && fs.existsSync(cacheFilePath)) fs.unlinkSync(cacheFilePath);
  } catch (err) {
    console.error('Failed to delete cache file for %s:', key, err);
  }
}

// ==========================================
// Scraper Metadata (persistent JSON)
// ==========================================

interface ScraperMeta {
  lastScrapedAt: string | null;
  nextScrapeAt: string | null;
  previousEventIDs: string[];
  newEventIDs: string[];
  totalEvents: number;
}

const SCRAPER_META_PATH = path.join(CACHE_DIR, '_scraper_meta.json');

function loadScraperMeta(): ScraperMeta {
  try {
    if (fs.existsSync(SCRAPER_META_PATH)) {
      return JSON.parse(fs.readFileSync(SCRAPER_META_PATH, 'utf-8'));
    }
  } catch { /* ignore */ }
  return { lastScrapedAt: null, nextScrapeAt: null, previousEventIDs: [], newEventIDs: [], totalEvents: 0 };
}

function saveScraperMeta(meta: ScraperMeta) {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(SCRAPER_META_PATH, JSON.stringify(meta, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save scraper meta:', err);
  }
}

const SCRAPE_INTERVAL_HOURS = Math.max(1, Math.min(24, Number(process.env.SCRAPE_INTERVAL_HOURS) || 12));
const SCRAPE_INTERVAL_MS = SCRAPE_INTERVAL_HOURS * 60 * 60 * 1000;

// ==========================================
// Scheduled Scraper
// ==========================================

let scraperRunning = false;
let activeScraperRunId: number | null = null;
let scraperStartedAtMs = 0;
let nextScraperRunId = 0;
const SCRAPER_STALE_LOCK_MS = 15 * 60 * 1000; // Only allow force override if an old run is stuck >15 min

function isScraperActivelyLocked(): boolean {
  return scraperRunning && activeScraperRunId !== null && Date.now() - scraperStartedAtMs < SCRAPER_STALE_LOCK_MS;
}

/**
 * Main scheduled official news & rotation ingest job.
 * Runs every 3 hours automatically, or on demand via admin endpoint.
 *
 * Strategy:
 *  1. Poll Official Pokémon GO News (`pokemongo.com/en/news`) with ETag + SHA-256 deduplication
 *  2. Detect new events by comparing with previous run
 *  3. Refresh active/upcoming event details when new or stale
 *  4. Refresh rotation caches & emit static fallback snapshots
 */
async function runScheduledScraper(triggeredBy: 'cron' | 'startup' | 'admin' = 'cron', allowStaleOverride = false) {
  if (scraperRunning && activeScraperRunId !== null) {
    const lockAgeMs = Date.now() - scraperStartedAtMs;
    if (!allowStaleOverride || lockAgeMs < SCRAPER_STALE_LOCK_MS) {
      console.log(`[Scheduler] Already running (run #${activeScraperRunId}) — skipping trigger: ${triggeredBy}`);
      return;
    }
    console.warn(`[Scheduler] Reclaiming stale scraper lock from run #${activeScraperRunId} (age ${Math.round(lockAgeMs / 1000)}s)`);
  }

  const myRunId = ++nextScraperRunId;
  activeScraperRunId = myRunId;
  scraperRunning = true;
  scraperStartedAtMs = Date.now();
  console.log(`\n[Scheduler] ▶ Starting scrape run #${myRunId} (trigger: ${triggeredBy}) at ${new Date().toISOString()}`);

  try {
    // ── 1. Fetch event list ─────────────────────────────────────────
    const events = await scrapeEvents();
    setToCache('events_list', events, 12 * 60 * 60 * 1000);

    const currentIDs = events.map((e: any) => e.eventID);

    // ── 2. Detect new events ────────────────────────────────────────
    const meta = loadScraperMeta();
    const previousSet = new Set(meta.previousEventIDs);
    const newEventIDs = currentIDs.filter((id: string) => !previousSet.has(id));

    if (newEventIDs.length > 0) {
      console.log(`[Scheduler] 🆕 New events detected: ${newEventIDs.join(', ')}`);
    } else {
      console.log(`[Scheduler] No new events since last scrape`);
    }

    // ── 3. Determine which events need detail scraping ──────────────
    const now = Date.now();
    const DETAIL_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours (backed by ETag + SHA-256 cache)
    const SKIP_IF_ENDED_BEFORE = now - 24 * 60 * 60 * 1000; // skip if ended >24h ago
    const SYNTHESIZED_ID_RE =
      /^(spotlight-|raid-hour-|max-monday-|raid-rotation-|gbl-|save-the-date-|season-|monthly-event-|choose-your-path-)/;

    const eventsToScrape = events.filter((event: any) => {
      // Never re-scrape expanded/synthesized schedule cards (no dedicated individual article)
      if (!event?.eventID || SYNTHESIZED_ID_RE.test(event.eventID)) return false;
      if (!isOfficialArticleUrl(event.link)) return false;

      // Skip events that already ended >24h ago (null-safe)
      if (event.end) {
        const endMs = Date.parse(event.end);
        if (!Number.isNaN(endMs) && endMs < SKIP_IF_ENDED_BEFORE) return false;
      }
      // Always scrape newly detected events
      if (newEventIDs.includes(event.eventID)) return true;
      // Re-scrape only if detail cache is missing or expired (>24h)
      const cached = getFromCache(`details_${event.eventID}`, DETAIL_CACHE_TTL);
      return cached === null;
    });

    console.log(`[Scheduler] Scraping details: ${eventsToScrape.length} / ${events.length} events (skipped ${events.length - eventsToScrape.length} cached/synthesized)`);

    // ── 4. Scrape details sequentially ─────────────────────────────
    let successCount = 0;
    let failCount = 0;

    for (const event of eventsToScrape) {
      try {
        // Never force-bypass SHA-256 / ETag cache even on admin trigger (saves Gemini quota on unchanged articles)
        const details = await scrapeEventDetails(event.eventID, event.link, event.name, false, { knownEvent: event });
        if (details) {
          setToCache(`details_${event.eventID}`, details, DETAIL_CACHE_TTL);
          successCount++;
          console.log(`[Scheduler] ✅ ${event.eventID}`);
        } else {
          console.log(`[Scheduler] ⚠️  No data returned for ${event.eventID}`);
        }
      } catch (err: any) {
        failCount++;
        console.error(`[Scheduler] ❌ Failed: ${event.eventID} — ${err.message}`);
      }

      // Polite delay between official news requests
      if (eventsToScrape.indexOf(event) < eventsToScrape.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }

    // ── 5. Refresh raid bosses, egg pools, research, rocket lineups, and max battles ──
    const [raids, eggs, research, rocket, maxBattles] = await Promise.all([
      getRaidBossesList(true).catch(err => { console.error('[Scheduler] Error updating raid bosses:', err); return undefined; }),
      getEggPoolList(true).catch(err => { console.error('[Scheduler] Error updating egg pool:', err); return undefined; }),
      getFieldResearchList(true).catch(err => { console.error('[Scheduler] Error updating field research:', err); return undefined; }),
      getRocketLineupsList(true).catch(err => { console.error('[Scheduler] Error updating rocket lineups:', err); return undefined; }),
      getMaxBattlesList(true).catch(err => { console.error('[Scheduler] Error updating max battles:', err); return undefined; })
    ]);

    // Emit updated static fallback JSON snapshots
    await writeFallbackSnapshots({
      events: events.length > 0 ? events : undefined,
      raids: raids && raids.length > 0 ? raids : undefined,
      maxBattles: maxBattles && maxBattles.length > 0 ? maxBattles : undefined,
      eggs: eggs && eggs.length > 0 ? eggs : undefined,
      research: research && research.length > 0 ? research : undefined,
      rocket: rocket || undefined
    }).catch(err => console.warn('[Scheduler] Fallback snapshot write skipped:', err.message));

    // ── 6. Save updated metadata ────────────────────────────────────
    const nextScrapeAt = new Date(Date.now() + SCRAPE_INTERVAL_MS).toISOString();
    saveScraperMeta({
      lastScrapedAt: new Date().toISOString(),
      nextScrapeAt,
      previousEventIDs: currentIDs,
      newEventIDs,
      totalEvents: events.length
    });

    console.log(
      `[Scheduler] ✅ Done — total: ${events.length}, scraped: ${eventsToScrape.length}, ` +
      `ok: ${successCount}, failed: ${failCount}, next: ${nextScrapeAt}\n`
    );

    // ── 7. Non-blocking social automation planning (Wave 1 breaking + Wave 2 pre-event) ──
    try {
      const detailsMap = await buildEventDetailsSnapshotMap(events).catch(() => ({}));
      // Skip Wave 1 breaking burst on cold start (no prior baseline in ephemeral container meta)
      const breakingEventIDs = previousSet.size > 0 ? newEventIDs : [];
      const socialPlan = await planSocialJobsForEvents(events, detailsMap, breakingEventIDs);
      if (socialPlan.enqueued.length > 0) {
        console.log(
          `[SocialAuto] Queued ${socialPlan.enqueued.length} social post jobs ` +
          `(renderDispatched=${socialPlan.dispatchedRender})`
        );
      }
    } catch (socialErr: any) {
      console.warn('[SocialAuto] Post-scrape social planning failed:', socialErr?.message || socialErr);
    }

  } catch (err: any) {
    console.error('[Scheduler] ❌ Scrape error:', err.message);
    const nextScrapeAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const meta = loadScraperMeta();
    saveScraperMeta({
      ...meta,
      lastScrapedAt: new Date().toISOString(),
      nextScrapeAt
    });
  } finally {
    await flushEventDetailsCache().catch(() => {});
    if (activeScraperRunId === myRunId) {
      activeScraperRunId = null;
      scraperRunning = false;
    }
  }
}

// ==========================================
// Authentication Middleware
// ==========================================

function timingSafeStringEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bHash = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function getEffectiveAdminPassword(): string | null {
  const pwd = (process.env.ADMIN_PASSWORD || '').trim();
  return pwd || null;
}

function getAdminHmacSigningKey(): string | null {
  const tokenSecret = (process.env.ADMIN_TOKEN_SECRET || '').trim();
  if (tokenSecret) {
    return crypto.createHash('sha256').update(`admin-token-v2:${tokenSecret}`, 'utf8').digest('hex');
  }
  const effectivePassword = getEffectiveAdminPassword();
  if (effectivePassword) {
    return crypto.createHash('sha256').update(`admin-token-v2:${effectivePassword}`, 'utf8').digest('hex');
  }
  return null;
}

function pruneActiveAdminTokens(now = Date.now()): void {
  for (const [tok, exp] of activeAdminTokens) {
    if (exp <= now) activeAdminTokens.delete(tok);
  }
  while (activeAdminTokens.size > MAX_ACTIVE_ADMIN_TOKENS) {
    const oldest = activeAdminTokens.keys().next().value;
    if (oldest === undefined) break;
    activeAdminTokens.delete(oldest);
  }
}

export function isValidAdminToken(token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const effectivePassword = getEffectiveAdminPassword();
  const hmacKey = getAdminHmacSigningKey();

  // Fail closed when ADMIN_PASSWORD is not configured (no hardcoded default password/hash backdoor)
  if (!effectivePassword || !hmacKey) return false;

  // 1. Constant-time configured ADMIN_PASSWORD check (for existing admin automation/Bearer password)
  if (timingSafeStringEqual(token, effectivePassword)) return true;

  const now = Date.now();
  // 2. Bounded in-memory active session token check
  const activeExpiry = activeAdminTokens.get(token);
  if (activeExpiry !== undefined) {
    if (activeExpiry > now) return true;
    activeAdminTokens.delete(token);
  }

  // 3. Stateless HMAC verification (Format: <timestamp>.<signature>)
  const parts = token.split('.');
  if (parts.length === 2) {
    const [timestampStr, hash] = parts;
    if (!/^\d{10,16}$/.test(timestampStr)) return false;
    const timestamp = parseInt(timestampStr, 10);
    if (!isNaN(timestamp)) {
      const ageMs = now - timestamp;
      // Reject future timestamps (>60s clock skew) and expired tokens (>30 days)
      if (ageMs >= -60_000 && ageMs < ADMIN_TOKEN_TTL_MS) {
        const expectedHash = crypto.createHmac('sha256', hmacKey).update(timestampStr).digest('hex');
        if (timingSafeStringEqual(hash, expectedHash)) {
          return true;
        }
      }
    }
  }

  return false;
}

function isAdminRequest(req: express.Request): boolean {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const token = authHeader.slice(7).trim();
  return isValidAdminToken(token);
}

function canBypassCache(req: express.Request): boolean {
  return req.query.nocache === 'true' && isAdminRequest(req);
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }
  const token = authHeader.split(' ')[1];
  if (!isValidAdminToken(token)) {
    return res.status(403).json({ error: 'Forbidden: Invalid token' });
  }
  next();
}

// ==========================================
// API Endpoints
// ==========================================

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const ALLOWED_PROXY_IMAGE_HOSTS = new Set<string>([
  'raw.githubusercontent.com',
  'storage.googleapis.com',
  'pogoevents.app',
  'pokemon-go-event-tracker.web.app',
  'pokemongo.com',
  'www.pokemongo.com',
  'pokemongolive.com',
  'www.pokemongolive.com',
  'lh3.googleusercontent.com',
  'lh3.ggpht.com',
  'assets.pokemon.com',
  'cdn.nianticlabs.com',
]);

const ALLOWED_PROXY_IMAGE_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export function validateProxyImageUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isProhibitedAssetUrl(parsed.toString())) return null;
    const host = parsed.hostname.toLowerCase();

    // Narrow raw.githubusercontent.com strictly to official PokeAPI/sprites path (BE-015 / CDN-01)
    if (host === 'raw.githubusercontent.com') {
      if (!parsed.pathname.startsWith('/PokeAPI/sprites/') || parsed.pathname.includes('..')) {
        return null;
      }
      return parsed;
    }

    const extraCdnBase = process.env.SPRITES_CDN_BASE;
    let extraCdnHost: string | null = null;
    if (extraCdnBase) {
      try {
        extraCdnHost = new URL(extraCdnBase).hostname.toLowerCase();
      } catch { /* ignore malformed env */ }
    }

    const isAllowed =
      ALLOWED_PROXY_IMAGE_HOSTS.has(host) ||
      host.endsWith('.pokemongo.com') ||
      host.endsWith('.pokemongolive.com') ||
      (extraCdnHost !== null && host === extraCdnHost);

    return isAllowed ? parsed : null;
  } catch {
    return null;
  }
}

// Proxy Image Endpoint (bypasses browser CORS restrictions for infographic export)
app.get('/api/proxy-image', rateLimit(60 * 1000, 120, 'api:proxy-image'), async (req, res) => {
  const targetUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!targetUrl) {
    return res.status(400).send('Missing url parameter');
  }
  const validatedUrl = validateProxyImageUrl(targetUrl);
  if (!validatedUrl) {
    return res.status(400).send('Unsupported or disallowed image URL');
  }
  try {
    const response = await axios.get(validatedUrl.toString(), {
      responseType: 'arraybuffer',
      timeout: 10000,
      maxRedirects: 0,
      maxContentLength: 5 * 1024 * 1024,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    const rawContentType = typeof response.headers['content-type'] === 'string'
      ? response.headers['content-type'].split(';')[0].trim().toLowerCase()
      : '';
    if (!ALLOWED_PROXY_IMAGE_TYPES.has(rawContentType)) {
      return res.status(415).send('Unsupported image content type');
    }
    res.setHeader('Content-Type', rawContentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    return res.send(Buffer.from(response.data));
  } catch {
    return res.status(502).send('Failed to proxy image');
  }
});

// Scraper Status (public — frontend uses this to detect new events)
app.get('/api/scraper/status', (req, res) => {
  const meta = loadScraperMeta();
  res.json({
    lastScrapedAt: meta.lastScrapedAt,
    nextScrapeAt: meta.nextScrapeAt,
    isRunning: scraperRunning,
    newEventIDs: meta.newEventIDs || [],
    totalEvents: meta.totalEvents || 0
  });
});

// Helper to fetch merged official and custom events (with verified official links & null-safe sorting)
async function getEnrichedEventsList(forceNoCache: boolean = false): Promise<any[]> {
  const cacheKey = 'events_list';
  let scrapedData = forceNoCache ? null : getFromCache<any[]>(cacheKey, 12 * 60 * 60 * 1000);

  if (!scrapedData || scrapedData.length === 0) {
    try {
      scrapedData = await scrapeEvents();
      if (scrapedData && scrapedData.length > 0) {
        setToCache(cacheKey, scrapedData, 12 * 60 * 60 * 1000);
      }
    } catch (error: any) {
      console.error('[getEnrichedEventsList] Fetching events error:', error.message);
    }
  }

  // Resilient fallback: If live fetch failed, use stale cache from memory or disk
  if (!scrapedData || scrapedData.length === 0) {
    const staleData = getStaleCache<any[]>(cacheKey);
    if (staleData && staleData.length > 0) {
      scrapedData = staleData;
      console.log(`[getEnrichedEventsList] Using last known good events cache (${scrapedData.length} events).`);
    } else {
      const diskData = await loadEventsListCache().catch(() => []);
      if (diskData && diskData.length > 0) {
        scrapedData = diskData;
        setToCache(cacheKey, scrapedData, 12 * 60 * 60 * 1000);
        console.log(`[getEnrichedEventsList] Restored ${scrapedData.length} events from persistent disk storage.`);
      } else {
        scrapedData = [];
      }
    }
  }

  const customEvents = await loadCustomEvents().catch(() => []);
  const customMap = new Map<string, CustomEvent>();
  customEvents.forEach(item => customMap.set(item.eventID, item));

  const mergedEvents: any[] = [];

  scrapedData.forEach((event: any) => {
    const override = customMap.get(event.eventID);
    if (override) {
      if (override.isDeleted) return;
      mergedEvents.push({ ...event, ...override, isCustom: false });
    } else {
      mergedEvents.push(event);
    }
  });

  customEvents.forEach((event) => {
    if (!event.isDeleted) {
      const existsInMerged = mergedEvents.some((e: any) => e.eventID === event.eventID);
      if (!existsInMerged) mergedEvents.push(event);
    }
  });

  const enrichedEvents = mergedEvents.map((event: any) => {
    const detailsCache = getFromCache<any>(`details_${event.eventID}`, 24 * 60 * 60 * 1000) || getStaleCache<any>(`details_${event.eventID}`);
    let finalLink = event.link;
    if (detailsCache && isOfficialPokemonGoUrl(detailsCache.officialLink)) {
      finalLink = detailsCache.officialLink;
    } else if (!isOfficialPokemonGoUrl(finalLink)) {
      finalLink = OFFICIAL_NEWS_LISTING_URL;
    }
    return syncEventQualityAndMaxBattles(
      sanitizeEventForPublic({
        ...event,
        link: finalLink
      }),
      detailsCache
    );
  });

  // Null-safe chronological sort (events with null/unannounced start dates placed at the end)
  enrichedEvents.sort((a: any, b: any) => {
    const aMs = a.start ? Date.parse(a.start) : Number.MAX_SAFE_INTEGER;
    const bMs = b.start ? Date.parse(b.start) : Number.MAX_SAFE_INTEGER;
    const safeA = Number.isNaN(aMs) ? Number.MAX_SAFE_INTEGER : aMs;
    const safeB = Number.isNaN(bMs) ? Number.MAX_SAFE_INTEGER : bMs;
    return safeA - safeB;
  });
  return enrichedEvents;
}

// Helper to fetch raid bosses (30-min TTL + precision event-boundary invalidation & timers)
const RAIDS_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_RAID_TIMER_DELAY_MS = 6 * 60 * 60 * 1000; // Re-arm cap (6h) to stay well within 32-bit timer bounds
let raidTransitionTimer: ReturnType<typeof setTimeout> | null = null;
let raidTransitionScheduledForIso: string | null = null;

function armNextRaidTransitionTimer(report: RaidReconciliationReport | null) {
  if (raidTransitionTimer) {
    clearTimeout(raidTransitionTimer);
    raidTransitionTimer = null;
    raidTransitionScheduledForIso = null;
  }
  if (!report?.nextTransitionAt) return;
  const targetMs = Date.parse(report.nextTransitionAt);
  if (!Number.isFinite(targetMs)) return;

  const rawDelayMs = targetMs - Date.now() + 2000; // +2s buffer past exact boundary
  const delayMs = Math.max(5_000, Math.min(rawDelayMs, MAX_RAID_TIMER_DELAY_MS));
  raidTransitionScheduledForIso = report.nextTransitionAt;

  raidTransitionTimer = setTimeout(async () => {
    raidTransitionTimer = null;
    raidTransitionScheduledForIso = null;
    console.log(
      `[RaidTimer] ⏰ Transition checkpoint reached (${report.nextTransitionReason || report.nextTransitionAt}) — reconciling raids...`
    );
    try {
      deleteFromCache('raid_bosses');
      const updated = await getRaidBossesList(true);
      if (updated.length > 0) {
        await writeFallbackSnapshots({ raids: updated }).catch(() => {});
      }
    } catch (err: any) {
      console.error('[RaidTimer] Failed scheduled raid transition refresh:', err?.message || err);
    }
  }, delayMs);

  // Prevent timer from keeping test runners / short-lived CLI processes alive
  if (typeof (raidTransitionTimer as any).unref === 'function') {
    (raidTransitionTimer as any).unref();
  }
}

async function getRaidBossesList(forceNoCache: boolean = false): Promise<any[]> {
  const cacheKey = 'raid_bosses';
  const cachedData = forceNoCache ? null : getFromCache<any[]>(cacheKey, RAIDS_CACHE_TTL_MS);
  const lastReport = await getLastRaidReconciliationReport().catch(() => null);
  const crossedBoundary = cachedData
    ? hasRaidRotationCrossedBoundary({ cachedBosses: cachedData, lastReport })
    : false;

  if (cachedData && cachedData.length > 0 && !crossedBoundary) {
    if (!raidTransitionTimer && lastReport?.nextTransitionAt) {
      armNextRaidTransitionTimer(lastReport);
    }
    return sortRaidBossesDescending(cachedData);
  }

  if (crossedBoundary) {
    console.log('[getRaidBossesList] ⏰ Cached raid rotation crossed a scheduled boundary — refreshing now');
    deleteFromCache(cacheKey);
  }

  let data: any[] = [];
  try {
    const events = await getEnrichedEventsList(false).catch(() => []);
    const { scrapeRaidBosses } = await import('./scraper');
    data = await scrapeRaidBosses(events, { forceRefreshExternal: forceNoCache || crossedBoundary });
  } catch (err: any) {
    console.warn(`[getRaidBossesList] Scraping failed: ${err.message}. Using last known cache.`);
  }

  // Resilient fallback: If live scraping failed, use stale cache (pruning expired entries)
  if (!data || data.length === 0) {
    const nowMs = Date.now();
    const stale = getStaleCache<any[]>(cacheKey) || [];
    const nonExpiredStale = stale.filter(
      b => !b?.endTime || Number.isNaN(Date.parse(b.endTime)) || Date.parse(b.endTime) > nowMs
    );
    data = nonExpiredStale.length > 0 ? nonExpiredStale : stale;
    if (data.length > 0) {
      console.log(`[getRaidBossesList] Served ${data.length} raid bosses from last known good cache.`);
    }
  }

  // Apply custom raid overrides & blacklists from storage
  const customRaids = await loadCustomRaidBosses().catch(() => []);
  if (customRaids.length > 0) {
    const deletedKeys = new Set(
      customRaids
        .filter(c => c.isDeleted)
        .map(c => `${c.name.toLowerCase()}-${c.tier}`)
    );

    // Filter out blacklisted/deleted bosses
    data = data.filter(b => !deletedKeys.has(`${b.name.toLowerCase()}-${b.tier}`));

    // Add custom added bosses
    for (const custom of customRaids.filter(c => c.isCustom && !c.isDeleted)) {
      const exists = data.some(b => b.tier === custom.tier && b.name.toLowerCase() === custom.name.toLowerCase());
      if (!exists) {
        data.push({
          name: custom.name,
          tier: custom.tier,
          image: resolveCleanPokemonSprite(custom.name, { providedUrl: custom.image }),
          canBeShiny: custom.canBeShiny ?? true,
          cpRange: custom.cpRange,
          boostedCpRange: custom.boostedCpRange,
          weatherBoosts: custom.weatherBoosts,
          types: custom.types,
          counters: undefined,
          rotationSource: 'custom'
        } as any);
      }
    }
  }

  data = sortRaidBossesDescending(data);

  if (data && data.length > 0) {
    setToCache(cacheKey, data, RAIDS_CACHE_TTL_MS);
  }

  // Arm precision transition timer for the next scheduled boss start/end
  const freshReport = await getLastRaidReconciliationReport().catch(() => null);
  armNextRaidTransitionTimer(freshReport);

  return data;
}

// Helper to extract scheduled Dynamax & Gigantamax Max Battles
async function getMaxBattlesList(forceNoCache: boolean = false): Promise<MaxBattleBoss[]> {
  const cacheKey = 'max_battles';
  const cachedData = forceNoCache ? null : getFromCache<MaxBattleBoss[]>(cacheKey, 1 * 60 * 60 * 1000);
  if (cachedData && Array.isArray(cachedData) && cachedData.length > 0) return cachedData;

  try {
    const events = await getEnrichedEventsList(false).catch(() => []);
    const detailsMap = await buildEventDetailsSnapshotMap(events).catch(() => ({}));
    const { getLiveMaxBattleTierMap } = await import('./ingest/pokebattlerRaidsIngest');
    const liveTierMap = await getLiveMaxBattleTierMap({ force: forceNoCache }).catch(() => ({}));
    const maxBattles = extractScheduledMaxBattles(events, detailsMap, liveTierMap);
    if (maxBattles.length > 0) {
      setToCache(cacheKey, maxBattles, 1 * 60 * 60 * 1000);
    }
    return maxBattles;
  } catch (err: any) {
    console.warn(`[getMaxBattlesList] Failed: ${err.message}. Using last known cache.`);
    return getStaleCache<MaxBattleBoss[]>(cacheKey) || [];
  }
}

// Helper to fetch rocket lineups
async function getRocketLineupsList(forceNoCache: boolean = false): Promise<any> {
  const cacheKey = 'rocket_lineups';
  const cachedData = forceNoCache ? null : getFromCache<any>(cacheKey, 24 * 60 * 60 * 1000);
  if (cachedData && cachedData.giovanni) return cachedData;

  let data: any = null;
  try {
    const { scrapeRocketLineups } = await import('./scraper');
    data = await scrapeRocketLineups({ forceRefreshExternal: forceNoCache });
  } catch (err: any) {
    console.warn(`[getRocketLineupsList] Scraping failed: ${err.message}. Using last known cache.`);
  }

  // Resilient fallback: If live scraping failed, use stale cache
  if (!data || !data.giovanni) {
    data = getStaleCache<any>(cacheKey) || (await loadRocketLineupsCache().catch(() => null));
    if (data && data.giovanni) {
      console.log('[getRocketLineupsList] Served rocket lineups from last known good cache.');
    }
  }

  if (data) {
    setToCache(cacheKey, data, 24 * 60 * 60 * 1000);
    return data;
  }

  throw new Error('No rocket lineups data available.');
}

// Helper to fetch egg pool
async function getEggPoolList(forceNoCache: boolean = false): Promise<any[]> {
  const cacheKey = 'egg_pool';
  const cachedData = forceNoCache ? null : getFromCache<any>(cacheKey, 6 * 60 * 60 * 1000);
  if (cachedData && Array.isArray(cachedData) && cachedData.length > 0) return cachedData;

  let data: any[] = [];
  try {
    const { scrapeEggPool } = await import('./scraper');
    data = await scrapeEggPool();
  } catch (err: any) {
    console.warn(`[getEggPoolList] Failed: ${err.message}. Using last known cache.`);
  }

  if (!data || data.length === 0) {
    data = getStaleCache<any[]>(cacheKey) || (await loadEggPoolCache().catch(() => []));
  }

  if (data && data.length > 0) {
    setToCache(cacheKey, data, 6 * 60 * 60 * 1000);
  }
  return data || [];
}

// Helper to fetch field research tasks
async function getFieldResearchList(forceNoCache: boolean = false): Promise<any[]> {
  const cacheKey = 'field_research';
  const cachedData = forceNoCache ? null : getFromCache<any>(cacheKey, 6 * 60 * 60 * 1000);
  if (cachedData && Array.isArray(cachedData) && cachedData.length > 0) return cachedData;

  let data: any[] = [];
  try {
    const { scrapeFieldResearch } = await import('./scraper');
    data = await scrapeFieldResearch();
  } catch (err: any) {
    console.warn(`[getFieldResearchList] Failed: ${err.message}. Using last known cache.`);
  }

  if (!data || data.length === 0) {
    data = getStaleCache<any[]>(cacheKey) || (await loadResearchCache().catch(() => []));
  }

  if (data && data.length > 0) {
    setToCache(cacheKey, data, 6 * 60 * 60 * 1000);
  }
  return data || [];
}

// Helper to look up cached event details for Markdown generation
function getCachedEventDetailsSync(eventId: string) {
  return getFromCache<any>(`details_${eventId}`, 24 * 60 * 60 * 1000) || getStaleCache<any>(`details_${eventId}`);
}

function parseAgentLanguage(langQuery: any): AgentLanguage {
  const l = String(langQuery || '').toLowerCase().trim();
  if (l === 'en' || l === 'ja' || l === 'ru') return l;
  return 'cs';
}

// Get Events (Merged Official + Custom) — nocache=true strictly gated behind admin token
app.get('/api/events', async (req, res) => {
  try {
    const forceNoCache = canBypassCache(req);
    const data = await getEnrichedEventsList(forceNoCache);
    if (req.headers.accept?.includes('text/markdown') || req.query.format === 'md') {
      const lang = parseAgentLanguage(req.query.lang);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.send(generateEventsMarkdown(data, lang, getCachedEventDetailsSync));
    }
    res.json(data);
  } catch (error: any) {
    console.error('Error fetching events:', error.message);
    const stale = getStaleCache<any[]>('events_list') || (await loadEventsListCache().catch(() => [])) || [];
    res.json(stale);
  }
});

// Get Single Event by ID
app.get('/api/events/:id', async (req, res) => {
  try {
    const data = await getEnrichedEventsList(false);
    const event = data.find((e: any) => e.eventID === req.params.id);
    if (event) {
      if (req.headers.accept?.includes('text/markdown') || req.query.format === 'md') {
        const lang = parseAgentLanguage(req.query.lang);
        const details = getCachedEventDetailsSync(event.eventID);
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        return res.send(generateSingleEventMarkdown(event, details, lang));
      }
      return res.json(event);
    }
    return res.status(404).json({ error: 'Event not found' });
  } catch (error: any) {
    console.error('Error fetching event by ID:', error.message);
    res.status(500).json({ error: 'Failed to fetch event' });
  }
});

// Get Event Details — nocache=true strictly gated behind admin token; never trusts public link/name overrides
app.get('/api/events/:id/details', async (req, res) => {
  const eventId = req.params.id;
  if (!SAFE_EVENT_ID_RE.test(eventId)) {
    return res.status(400).json({ error: 'Invalid event ID' });
  }

  // 1. Check custom overrides first (deep-merge with cached/enriched base so partial overrides never wipe CP/meta!)
  const cacheKey = `details_${eventId}`;
  const forceNoCache = canBypassCache(req);
  let matchedCustomEvent: CustomEvent | undefined;
  try {
    const customEvents = await loadCustomEvents();
    matchedCustomEvent = customEvents.find(e => e.eventID === eventId);
    if (matchedCustomEvent && matchedCustomEvent.extraData) {
      const rawBase = getFromCache<any>(cacheKey, 24 * 60 * 60 * 1000) || getStaleCache<any>(cacheKey);
      const validBase =
        rawBase && !isClobberedSynthesizedDetails(eventId, rawBase) ? rawBase : {};
      const mergedDetails = {
        ...validBase,
        ...matchedCustomEvent.extraData,
        eventID: eventId,
      };
      return res.json(normalizeSpecialEventDetailsQuality(mergedDetails, matchedCustomEvent as any));
    }
  } catch (err: any) {
    console.error('Error checking custom event details:', err.message);
  }

  const rawCached = forceNoCache ? null : getFromCache<any>(cacheKey, 24 * 60 * 60 * 1000);
  const cachedData = rawCached && !isClobberedSynthesizedDetails(eventId, rawCached) ? rawCached : null;

  if (cachedData) {
    return res.json(normalizeSpecialEventDetailsQuality(cachedData));
  }

  // 2. Resolve event strictly from server-side known events list (never trust attacker query params link/name)
  const knownEvents = await getEnrichedEventsList(false).catch(() => []);
  const knownEvent =
    knownEvents.find((e: any) => e && e.eventID === eventId) ||
    (matchedCustomEvent && !matchedCustomEvent.isDeleted ? matchedCustomEvent : undefined);

  // If unknown event ID, check existing persistent details cache only (never scrape or poison cache!)
  if (!knownEvent) {
    try {
      const allDetails = await loadEventDetailsCache();
      const diskEntry = allDetails?.[eventId]?.details;
      if (diskEntry && !isClobberedSynthesizedDetails(eventId, diskEntry)) {
        return res.json(normalizeSpecialEventDetailsQuality(diskEntry));
      }
    } catch {
      // Ignore disk cache read error
    }
    return res.status(404).json({ error: 'Details not found' });
  }

  // Cache miss or expired for a verified known event — scrape using ONLY server-side link & name
  try {
    const serverLink = typeof knownEvent.link === 'string' && isOfficialPokemonGoUrl(knownEvent.link)
      ? knownEvent.link
      : '';
    const serverName = typeof knownEvent.name === 'string' ? knownEvent.name : undefined;
    const data = await scrapeEventDetails(eventId, serverLink, serverName, forceNoCache, {
      knownEvent,
    });
    if (data) {
      const populated = normalizeSpecialEventDetailsQuality(data);
      setToCache(cacheKey, populated, 24 * 60 * 60 * 1000);
      return res.json(populated);
    }
  } catch (error: any) {
    console.warn('[details] Error fetching details for %s:', eventId, error.message);
  }

  // Resilient Fallback: Return stale cache if available
  const rawStale = getStaleCache<any>(cacheKey);
  const staleData = rawStale && !isClobberedSynthesizedDetails(eventId, rawStale) ? rawStale : null;
  if (staleData) {
    console.log(`[details] Serving stale cached details for ${eventId} due to remote refusal/error`);
    return res.json(normalizeSpecialEventDetailsQuality(staleData));
  }

  // Check persistent disk cache storage
  try {
    const allDetails = await loadEventDetailsCache();
    const diskEntry = allDetails?.[eventId]?.details;
    if (diskEntry && !isClobberedSynthesizedDetails(eventId, diskEntry)) {
      return res.json(normalizeSpecialEventDetailsQuality(diskEntry));
    }
  } catch {
    // Ignore disk cache read error
  }

  return res.status(404).json({ error: 'Details not found' });
});

// Get Raid Bosses — nocache=true strictly gated behind admin token
app.get('/api/raids', async (req, res) => {
  try {
    const forceNoCache = canBypassCache(req);
    const data = await getRaidBossesList(forceNoCache);
    if (req.headers.accept?.includes('text/markdown') || req.query.format === 'md') {
      const lang = parseAgentLanguage(req.query.lang);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.send(generateRaidsMarkdown(data, lang));
    }
    res.json(data);
  } catch (error: any) {
    console.error('Error fetching raid bosses:', error.message);
    const stale = sortRaidBossesDescending(getStaleCache<any[]>('raid_bosses') || []);
    res.json(stale);
  }
});

// Public upcoming raid transition schedule & next timer checkpoint
app.get('/api/raids/schedule', async (_req, res) => {
  try {
    await getRaidBossesList(false).catch(() => []);
    const report = await getLastRaidReconciliationReport();
    res.json({
      checkedAt: report?.checkedAt || null,
      upstreamSource: report?.upstreamSource || 'none',
      activeCount: report?.activeCount || 0,
      nextTransitionAt: report?.nextTransitionAt || null,
      nextTransitionReason: report?.nextTransitionReason || null,
      timerArmedFor: raidTransitionScheduledForIso,
      upcoming: report?.upcoming || []
    });
  } catch (error: any) {
    res.status(500).json({ error: safeServerErrorMessage(error, 'Failed to load raid schedule', 'GET /api/raids/schedule') });
  }
});

// Get Scheduled Dynamax & Gigantamax Max Battles — nocache=true strictly gated behind admin token
app.get('/api/max-battles', async (req, res) => {
  try {
    const forceNoCache = canBypassCache(req);
    const data = await getMaxBattlesList(forceNoCache);
    res.json(data);
  } catch (error: any) {
    console.error('Error fetching max battles:', error.message);
    const stale = getStaleCache<MaxBattleBoss[]>('max_battles') || [];
    res.json(stale);
  }
});

// Get Rocket Lineups — nocache=true strictly gated behind admin token
app.get('/api/rocket', async (req, res) => {
  try {
    const forceNoCache = canBypassCache(req);
    const data = await getRocketLineupsList(forceNoCache);
    if (req.headers.accept?.includes('text/markdown') || req.query.format === 'md') {
      const lang = parseAgentLanguage(req.query.lang);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.send(generateRocketMarkdown(data, lang));
    }
    res.json(data);
  } catch (error: any) {
    console.error('Error fetching rocket lineups:', error.message);
    const stale = getStaleCache<any>('rocket_lineups') || (await loadRocketLineupsCache().catch(() => null));
    if (stale) {
      return res.json(stale);
    }
    res.status(500).json({ error: 'Failed to fetch rocket lineups' });
  }
});

// Get Egg Pools — nocache=true strictly gated behind admin token
app.get('/api/eggs', async (req, res) => {
  try {
    const forceNoCache = canBypassCache(req);
    const data = await getEggPoolList(forceNoCache);
    if (req.headers.accept?.includes('text/markdown') || req.query.format === 'md') {
      const lang = parseAgentLanguage(req.query.lang);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.send(generateEggsMarkdown(data, lang));
    }
    res.json(data);
  } catch (error: any) {
    console.error('Error fetching egg pools:', error.message);
    const stale = getStaleCache<any[]>('egg_pool') || (await loadEggPoolCache().catch(() => []));
    res.json(stale);
  }
});

// Get Field Research Tasks — nocache=true strictly gated behind admin token
app.get('/api/research', async (req, res) => {
  try {
    const forceNoCache = canBypassCache(req);
    const data = await getFieldResearchList(forceNoCache);
    if (req.headers.accept?.includes('text/markdown') || req.query.format === 'md') {
      const lang = parseAgentLanguage(req.query.lang);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.send(generateResearchMarkdown(data, lang));
    }
    res.json(data);
  } catch (error: any) {
    console.error('Error fetching field research:', error.message);
    const stale = getStaleCache<any[]>('field_research') || (await loadResearchCache().catch(() => []));
    res.json(stale);
  }
});

// ==========================================
// AI Agent & LLM Crawling Markdown Endpoints
// ==========================================

// GET /api/agent/events.md - Live Events in Token-Efficient Markdown
app.get('/api/agent/events.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const events = await getEnrichedEventsList(false).catch(() => []);
    const md = generateEventsMarkdown(events, lang, getCachedEventDetailsSync);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate events markdown', 'GET /api/agent/events.md')}`);
  }
});

// GET /api/agent/events/:id.md - Single Event Details in Markdown
app.get('/api/agent/events/:id.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const eventId = req.params.id;
    if (!SAFE_EVENT_ID_RE.test(eventId)) {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.status(400).send('# Invalid Event ID\n');
    }
    const events = await getEnrichedEventsList(false).catch(() => []);
    const event = events.find((e: any) => e.eventID === eventId);
    if (!event) {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      return res.status(404).send(`# Event Not Found: ${eventId}\n`);
    }
    const details = getCachedEventDetailsSync(eventId);
    const md = generateSingleEventMarkdown(event, details, lang);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate event detail markdown', 'GET /api/agent/events/:id.md')}`);
  }
});

// GET /api/agent/raids.md - Live Raids & Battle Counters in Markdown
app.get('/api/agent/raids.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const raids = await getRaidBossesList(false).catch(() => []);
    const md = generateRaidsMarkdown(raids, lang);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate raids markdown', 'GET /api/agent/raids.md')}`);
  }
});

// GET /api/agent/research.md - Field Research in Markdown
app.get('/api/agent/research.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const tasks = await getFieldResearchList(false).catch(() => []);
    const md = generateResearchMarkdown(tasks, lang);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate research markdown', 'GET /api/agent/research.md')}`);
  }
});

// GET /api/agent/eggs.md - Egg Hatch Pools in Markdown
app.get('/api/agent/eggs.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const eggs = await getEggPoolList(false).catch(() => []);
    const md = generateEggsMarkdown(eggs, lang);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate eggs markdown', 'GET /api/agent/eggs.md')}`);
  }
});

// GET /api/agent/rocket.md - Team GO Rocket Lineups in Markdown
app.get('/api/agent/rocket.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const rocket = await getRocketLineupsList(false).catch(() => null);
    const md = generateRocketMarkdown(rocket, lang);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate rocket markdown', 'GET /api/agent/rocket.md')}`);
  }
});

// GET /api/agent/summary.md - Full Executive Live Summary in Markdown
app.get('/api/agent/summary.md', async (req, res) => {
  try {
    const lang = parseAgentLanguage(req.query.lang);
    const [events, raids, rocket, eggs, research] = await Promise.all([
      getEnrichedEventsList(false).catch(() => []),
      getRaidBossesList(false).catch(() => []),
      getRocketLineupsList(false).catch(() => null),
      getEggPoolList(false).catch(() => []),
      getFieldResearchList(false).catch(() => [])
    ]);
    const md = generateSummaryMarkdown(events, raids, rocket, eggs, research, lang);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
    res.send(md);
  } catch (err: any) {
    res.status(500).send(`# Error: ${safeServerErrorMessage(err, 'Failed to generate summary markdown', 'GET /api/agent/summary.md')}`);
  }
});

// ==========================================
// Friend Codes & Matchmaker API
// ==========================================

// GET /api/friends - List and filter friend codes
app.get('/api/friends', async (req, res) => {
  try {
    const { pattern, purpose, team, search, limit, sync } = req.query;
    const allListings = await loadFriendListings({
      forceCloud: sync === 'true' && isAdminRequest(req)
    });

    let filtered = allListings;

    if (pattern && typeof pattern === 'string' && pattern !== 'all') {
      filtered = filtered.filter(f => f.vivillonPattern.toLowerCase() === pattern.toLowerCase());
    }

    if (purpose && typeof purpose === 'string' && purpose !== 'all') {
      filtered = filtered.filter(f => f.purpose === purpose || f.purpose === 'all');
    }

    if (team && typeof team === 'string' && team !== 'all') {
      filtered = filtered.filter(f => f.team === team || f.team === 'any');
    }

    if (search && typeof search === 'string') {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(f => 
        f.trainerName.toLowerCase().includes(q) ||
        f.trainerCode.replace(/\s/g, '').includes(q.replace(/\s/g, '')) ||
        (f.country && f.country.toLowerCase().includes(q)) ||
        (f.note && f.note.toLowerCase().includes(q)) ||
        f.vivillonPattern.toLowerCase().includes(q)
      );
    }

    const maxCount = limit ? Math.min(parseInt(limit as string, 10) || 500, 1000) : 1000;
    res.json({
      success: true,
      total: filtered.length,
      listings: filtered.slice(0, maxCount)
    });
  } catch (error: any) {
    console.error('Error in GET /api/friends:', error.message);
    res.status(500).json({ success: false, error: 'Failed to retrieve friend codes' });
  }
});

// POST /api/friends - Submit or update a friend code
app.post('/api/friends', rateLimit(10 * 60 * 1000, 20, 'friends:create'), async (req, res) => {
  try {
    const { trainerCode, trainerName, vivillonPattern, team, purpose, country, note, ownerToken } = req.body || {};

    if (!trainerCode || typeof trainerCode !== 'string') {
      return res.status(400).json({ success: false, error: 'Trainer code is required.' });
    }

    const cleanCode = trainerCode.replace(/\D/g, '');
    if (cleanCode.length !== 12) {
      return res.status(400).json({ success: false, error: 'Trainer code must be exactly 12 digits.' });
    }

    const headerOwnerToken =
      typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'].trim() : undefined;
    const providedOwnerToken =
      headerOwnerToken || (typeof ownerToken === 'string' ? ownerToken.trim() : undefined);

    const newListing = await addFriendListing({
      trainerCode,
      trainerName: trainerName || 'Trainer',
      vivillonPattern: vivillonPattern || 'continental',
      team: team || 'any',
      purpose: purpose || 'all',
      country: country || '',
      note: note || '',
      ownerToken: providedOwnerToken
    });

    if (!newListing) {
      return res.status(400).json({ success: false, error: 'Failed to create friend listing. Invalid data.' });
    }

    const { ownerToken: resolvedOwnerToken, ...publicListing } = newListing;
    res.status(201).json({
      success: true,
      listing: publicListing,
      ownerToken: resolvedOwnerToken
    });
  } catch (error: any) {
    if (error instanceof FriendListingOwnershipError) {
      return res.status(403).json({ success: false, error: error.message });
    }
    console.error('Error in POST /api/friends:', error.message);
    res.status(500).json({ success: false, error: 'Internal server error submitting friend code' });
  }
});

// DELETE /api/friends/:code - Delete a friend code listing (owner via x-owner-token header/body or admin)
app.delete('/api/friends/:code', rateLimit(10 * 60 * 1000, 15, 'friends:delete'), async (req, res) => {
  try {
    const { code } = req.params;
    if (!code) {
      return res.status(400).json({ success: false, error: 'Trainer code is required.' });
    }

    const clean = code.replace(/\D/g, '');
    if (clean.length !== 12) {
      return res.status(400).json({ success: false, error: 'Invalid trainer code format.' });
    }

    const isAdmin = isAdminRequest(req);
    const headerToken = typeof req.headers['x-owner-token'] === 'string' ? req.headers['x-owner-token'].trim() : '';
    const bodyToken = req.body && typeof req.body.ownerToken === 'string' ? req.body.ownerToken.trim() : '';
    const ownerToken = headerToken || bodyToken || undefined;

    const deleted = await deleteFriendListing(clean, { ownerToken, isAdmin });
    if (!deleted) {
      return res.status(403).json({
        success: false,
        error: 'Trainer code not found or unauthorized to delete.'
      });
    }

    res.json({ success: true, message: 'Trainer code deleted successfully.' });
  } catch (error: any) {
    console.error('Error in DELETE /api/friends:', error.message);
    res.status(500).json({ success: false, error: 'Internal server error deleting friend code.' });
  }
});

// ==========================================
// Admin Panel Endpoints
// ==========================================

// Cache Stats (admin only)
app.get('/api/admin/cache-stats', requireAuth, async (req, res) => {
  try {
    const meta = loadScraperMeta();
    const cacheFiles: string[] = [];
    let totalSizeBytes = 0;
    
    if (fs.existsSync(CACHE_DIR)) {
      const files = fs.readdirSync(CACHE_DIR);
      files.forEach(f => {
        const fp = path.join(CACHE_DIR, f);
        try {
          const stat = fs.statSync(fp);
          if (stat.isFile()) {
            cacheFiles.push(f);
            totalSizeBytes += stat.size;
          }
        } catch {}
      });
    }

    const friendsList = await loadFriendListings().catch(() => []);
    const gcsStatus = dataStore.gcsStatus();

    res.json({
      scraperMeta: meta,
      isScraperRunning: scraperRunning,
      cacheFileCount: cacheFiles.length,
      cacheSizeKB: Math.round(totalSizeBytes / 1024),
      gcsStatus,
      friendsCount: friendsList.length
    });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load cache stats', 'GET /api/admin/cache-stats') });
  }
});

// Get all friend listings for Admin moderation & backup (admin only)
app.get('/api/admin/friends', requireAuth, async (req, res) => {
  try {
    const listings = await loadFriendListings({ forceCloud: true });
    res.json({
      success: true,
      total: listings.length,
      listings,
      gcsStatus: dataStore.gcsStatus()
    });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load friend listings', 'GET /api/admin/friends') });
  }
});

// Bulk import / restore friend listings from JSON backup (admin only)
app.post('/api/admin/friends/import', requireAuth, async (req, res) => {
  try {
    const { listings, mode } = req.body;
    if (!Array.isArray(listings)) {
      return res.status(400).json({ error: 'Invalid listings array' });
    }
    const importMode = mode === 'replace' ? 'replace' : 'merge';
    const result = await importFriendListings(listings, importMode);
    const updatedListings = await loadFriendListings();
    res.json({
      success: true,
      total: result.total,
      added: result.added,
      listings: updatedListings,
      gcsStatus: dataStore.gcsStatus()
    });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to import friend listings', 'POST /api/admin/friends/import') });
  }
});

// Delete any friend listing as Admin (admin only)
app.delete('/api/admin/friends/:code', requireAuth, async (req, res) => {
  try {
    const { code } = req.params;
    const deleted = await deleteFriendListing(code, { isAdmin: true });
    if (!deleted) {
      return res.status(404).json({ error: 'Trainer code not found' });
    }
    const updatedListings = await loadFriendListings();
    res.json({
      success: true,
      total: updatedListings.length,
      listings: updatedListings
    });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to delete friend listing', 'DELETE /api/admin/friends/:code') });
  }
});

// Clear cache for a specific event (admin only)
app.delete('/api/admin/cache/:id', requireAuth, (req, res) => {
  const eventId = req.params.id;
  if (!SAFE_EVENT_ID_RE.test(eventId)) {
    return res.status(400).json({ error: 'Invalid cache ID' });
  }
  try {
    deleteFromCache(`details_${eventId}`);
    res.json({ success: true, message: `Cache cleared for ${eventId}` });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to clear cache', 'DELETE /api/admin/cache/:id') });
  }
});

// Bulk import scraped data from uploaded JSON (admin only)
app.post('/api/admin/import', requireAuth, async (req, res) => {
  const { events: importedEvents, mode } = req.body;
  // mode: 'merge' (default) | 'replace'

  if (!Array.isArray(importedEvents) || importedEvents.length === 0) {
    return res.status(400).json({ error: 'No events provided in import payload' });
  }

  try {
    const existingCustom = await loadCustomEvents();
    const existingMap = new Map<string, any>(existingCustom.map(e => [e.eventID, e]));

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const ev of importedEvents) {
      if (!ev.eventID || !ev.name || !SAFE_EVENT_ID_RE.test(String(ev.eventID))) {
        skippedCount++;
        continue;
      }

      const existing = existingMap.get(ev.eventID);
      if (existing) {
        // Merge: update only if mode is replace or event is custom
        if (mode === 'replace' || existing.isCustom) {
          existingMap.set(ev.eventID, { ...existing, ...ev });
          updatedCount++;
        } else {
          skippedCount++;
        }
      } else {
        existingMap.set(ev.eventID, {
          ...ev,
          isCustom: true,
          isDeleted: false,
        });
        addedCount++;
      }

      // Also store detail cache if extraData present
      if (ev.extraData) {
        setToCache(`details_${ev.eventID}`, ev.extraData, 12 * 60 * 60 * 1000);
      }
    }

    const mergedList = Array.from(existingMap.values());
    await saveCustomEvents(mergedList);
    deleteFromCache('events_list');

    res.json({
      success: true,
      added: addedCount,
      updated: updatedCount,
      skipped: skippedCount,
      total: mergedList.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to import events', 'POST /api/admin/import') });
  }
});

// Login (fail closed when ADMIN_PASSWORD is not configured)
app.post('/api/admin/login', (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) return res.status(400).json({ error: 'Missing password' });
  const effectivePassword = getEffectiveAdminPassword();
  const hmacKey = getAdminHmacSigningKey();

  if (!effectivePassword || !hmacKey) {
    return res.status(503).json({ error: 'Admin authentication is not configured' });
  }

  if (timingSafeStringEqual(password, effectivePassword)) {
    const now = Date.now();
    const timestampStr = now.toString();
    const signature = crypto.createHmac('sha256', hmacKey).update(timestampStr).digest('hex');
    const sessionToken = `${timestampStr}.${signature}`;
    activeAdminTokens.set(sessionToken, now + ADMIN_TOKEN_TTL_MS);
    pruneActiveAdminTokens(now);
    res.json({ success: true, token: sessionToken });
  } else {
    res.status(401).json({ error: 'Invalid password' });
  }
});

// Manually trigger scraper (admin only)
app.post('/api/admin/scrape', requireAuth, (req, res) => {
  const forceRequested = req.query.force === 'true';
  if (isScraperActivelyLocked()) {
    return res.status(forceRequested ? 409 : 200).json({ 
      success: false, 
      message: 'Scraper na pozadí již právě běží. Vyčkejte prosím na dokončení aktuálního běhu.' 
    });
  }
  // Fire and forget — runs in background (reclaims lock only if stale >15 min)
  runScheduledScraper('admin', forceRequested).catch(err => console.error('[Admin scrape] Error:', err));
  res.json({ success: true, message: 'Scraper byl úspěšně spuštěn na pozadí' });
});

// Cloud Scheduler trigger endpoint (awaits completion so Cloud Run keeps CPU allocated)
export function isAuthorizedCronRequest(req: express.Request): boolean {
  if (isAdminRequest(req)) return true;
  const expectedSecret = (process.env.CRON_SECRET || '').trim();
  if (!expectedSecret) return false;
  const headerSecret = String(req.headers['x-cron-secret'] || '').trim();
  const authHeader = String(req.headers.authorization || '').trim();
  const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const provided = headerSecret || bearerSecret;
  if (!provided) return false;
  return timingSafeStringEqual(provided, expectedSecret);
}

app.post('/api/cron/scrape', async (req, res) => {
  if (!isAuthorizedCronRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized cron trigger' });
  }
  const forceRequested = req.query.force === 'true';
  if (isScraperActivelyLocked()) {
    return res.json({
      success: true,
      skipped: true,
      message: 'Scraper already running'
    });
  }
  try {
    await runScheduledScraper('cron', forceRequested);
    return res.json({
      success: true,
      skipped: false,
      meta: loadScraperMeta()
    });
  } catch (err: any) {
    return res.status(500).json({ error: safeServerErrorMessage(err, 'Scheduled scrape failed', 'POST /api/cron/scrape') });
  }
});

// Cloud Scheduler endpoint for automated social media planning + publishing (recommended: `*/15 * * * *`)
app.post('/api/cron/social-tick', async (req, res) => {
  if (!isAuthorizedCronRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized social cron trigger' });
  }
  try {
    const events = (await loadEventsListCache()) || [];
    const detailsMap = await buildEventDetailsSnapshotMap(events).catch(() => ({}));
    const planned = await planSocialJobsForEvents(events, detailsMap, []);
    const processed = await processDueSocialJobs();
    return res.json({
      success: true,
      enqueuedCount: planned.enqueued.length,
      dispatchedRender: planned.dispatchedRender,
      ...processed,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: safeServerErrorMessage(err, 'Scheduled social tick failed', 'POST /api/cron/social-tick'),
    });
  }
});

// Lightweight Cloud Scheduler endpoint dedicated to raid lineup refresh (recommended every 2h: `50 */2 * * *` UTC)
let raidsCronRunning = false;
let lastRaidsCronAtMs = 0;
const RAIDS_CRON_MIN_COOLDOWN_MS = 5 * 60 * 1000; // 5 min burst guard unless ?force=true

app.post('/api/cron/raids', async (req, res) => {
  if (!isAuthorizedCronRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized cron trigger' });
  }
  const force = req.query.force === 'true';
  if (raidsCronRunning && !force) {
    return res.json({
      success: true,
      skipped: true,
      message: 'Raids refresh already running'
    });
  }
  if (!force && lastRaidsCronAtMs > 0 && Date.now() - lastRaidsCronAtMs < RAIDS_CRON_MIN_COOLDOWN_MS) {
    return res.json({
      success: true,
      skipped: true,
      message: 'Raids refreshed recently (within 5m cooldown)'
    });
  }

  raidsCronRunning = true;
  try {
    const raids = await getRaidBossesList(true);
    lastRaidsCronAtMs = Date.now();
    if (raids.length > 0) {
      await writeFallbackSnapshots({ raids }).catch(() => {});
    }
    const byTier: Record<string, number> = {};
    for (const boss of raids) {
      const t = String(boss?.tier || 'unknown');
      byTier[t] = (byTier[t] || 0) + 1;
    }
    return res.json({
      success: true,
      skipped: false,
      total: raids.length,
      byTier,
      updatedAt: new Date(lastRaidsCronAtMs).toISOString()
    });
  } catch (err: any) {
    return res.status(500).json({ error: safeServerErrorMessage(err, 'Scheduled raids refresh failed', 'POST /api/cron/raids') });
  } finally {
    raidsCronRunning = false;
  }
});

// Get rankings data with ETag and SWR caching (public)
app.get(['/api/rankings', '/api/rankings.json'], (_req, res) => {
  try {
    const rankingsPath = path.resolve(__dirname, '../data/pokemonRankings.json');
    if (!fs.existsSync(rankingsPath)) {
      return res.status(404).json({ error: 'Rankings data not available yet' });
    }
    const stat = fs.statSync(rankingsPath);
    const etag = `W/"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
    res.setHeader('ETag', etag);

    if (_req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }

    res.sendFile(rankingsPath);
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Internal server error', 'GET /api/rankings') });
  }
});

// Admin endpoint to force rankings regeneration
app.post('/api/admin/sync-rankings', requireAuth, async (_req, res) => {
  try {
    const syncRes = await checkAndSyncPvPokeGamemaster(true);
    await generateRankings();
    res.json({ success: true, message: 'Rankings successfully regenerated', sha: syncRes.sha });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to sync rankings', 'POST /api/admin/sync-rankings') });
  }
});

// Get all pokemon icon overrides (public)
app.get('/api/pokemon-icons', async (_req, res) => {
  try {
    const overrides = await loadPokemonIconOverrides();
    res.json({ success: true, overrides });
  } catch (err: any) {
    res.json({ success: true, overrides: {} });
  }
});

// ─── Custom Costume Pokémon Registry API (Option B) ───────────────────────────

const COSTUME_ASSETS_LOCAL_DIR = path.join(CACHE_DIR, 'costumes');

// Get all registered custom costume overrides (public)
app.get('/api/costumes', async (_req, res) => {
  try {
    const costumes = await loadCustomCostumes();
    setCustomCostumeOverrides(costumes);
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    res.json({ success: true, costumes });
  } catch {
    res.json({ success: true, costumes: {} });
  }
});

// Serve locally persisted costume asset fallback (used in local dev when GCS is disabled)
app.get('/api/costumes/assets/:filename', (req, res) => {
  const filename = String(req.params.filename || '').trim();
  if (!SAFE_COSTUME_ASSET_FILENAME_RE.test(filename)) {
    return res.status(400).json({ error: 'Invalid costume asset filename' });
  }
  const resolvedBase = path.resolve(COSTUME_ASSETS_LOCAL_DIR);
  const filePath = path.resolve(resolvedBase, filename);
  if (!filePath.startsWith(resolvedBase + path.sep)) {
    return res.status(400).json({ error: 'Invalid costume asset path' });
  }
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Costume asset not found' });
  }
  // Enforce sandboxed CSP + nosniff so uploaded SVGs can never execute scripts on origin (BE-015)
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.sendFile(filePath);
});

// Create or update a custom costume override (admin only)
app.post('/api/admin/costumes', requireAuth, async (req, res) => {
  try {
    const result = await upsertCustomCostumeEntry(req.body || {}, {
      loadCostumes: loadCustomCostumes,
      saveCostumes: saveCustomCostumes,
      store: dataStore,
      localAssetsDir: COSTUME_ASSETS_LOCAL_DIR,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    deleteFromCache('events_list');
    return res.json({ success: true, entry: result.entry, costumes: result.costumes });
  } catch (err: any) {
    return res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to save custom costume override', 'POST /api/admin/costumes') });
  }
});

// Delete a custom costume override by key (admin only)
app.delete('/api/admin/costumes/:key', requireAuth, async (req, res) => {
  try {
    const result = await deleteCustomCostumeEntry(req.params.key, {
      loadCostumes: loadCustomCostumes,
      saveCostumes: saveCustomCostumes,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    deleteFromCache('events_list');
    return res.json({ success: true, deletedKey: result.deletedKey, costumes: result.costumes });
  } catch (err: any) {
    return res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to delete custom costume override', 'DELETE /api/admin/costumes/:key') });
  }
});

// ─── PoGoDle Community & Admin Analytics API ──────────────────────────────────

app.get('/api/pokedle/stats', async (req, res) => {
  try {
    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const now = new Date();
    const fallbackDate = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDate;
    const stats = await getPublicPokedleStats(dateKey);
    res.setHeader('Cache-Control', 'no-cache');
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load PoGoDle stats', 'GET /api/pokedle/stats') });
  }
});

app.post('/api/pokedle/record', rateLimit(60 * 1000, 30, 'pokedle:record'), async (req, res) => {
  try {
    const validated = validateRecordInput(req.body);
    if (!validated.valid) {
      return res.status(400).json({ error: validated.error });
    }
    const updated = await recordPokedleRound(validated.data);
    res.json({ success: true, stats: updated });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to record PoGoDle round', 'POST /api/pokedle/record') });
  }
});

app.get('/api/admin/pokedle/stats', requireAuth, async (_req, res) => {
  try {
    const stats = await getAdminPokedleStats();
    res.json({ success: true, stats });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load admin PoGoDle stats', 'GET /api/admin/pokedle/stats') });
  }
});

app.delete('/api/admin/pokedle/stats', requireAuth, async (_req, res) => {
  try {
    await resetPokedleStats();
    const stats = await getAdminPokedleStats();
    res.json({ success: true, stats });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to reset PoGoDle stats', 'DELETE /api/admin/pokedle/stats') });
  }
});

// Update pokemon icon overrides (admin only)
app.post('/api/admin/pokemon-icons', requireAuth, async (req, res) => {
  try {
    const { overrides } = req.body;
    if (typeof overrides !== 'object' || overrides === null) {
      return res.status(400).json({ error: 'Invalid overrides object' });
    }
    const ok = await savePokemonIconOverrides(overrides);
    if (ok) {
      deleteFromCache('events_list');
      res.json({ success: true, overrides });
    } else {
      res.status(500).json({ error: 'Failed to save icon overrides' });
    }
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to save icon overrides', 'POST /api/admin/pokemon-icons') });
  }
});

// Get all raid bosses, custom overrides & live JSON reconciliation report (admin only)
app.get('/api/admin/raids', requireAuth, async (req, res) => {
  try {
    const live = await getRaidBossesList(false);
    const overrides = await loadCustomRaidBosses();
    const reconciliation = await getLastRaidReconciliationReport();
    res.json({ live, overrides, reconciliation, timerArmedFor: raidTransitionScheduledForIso });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load admin raids', 'GET /api/admin/raids') });
  }
});

// Create or update raid boss override / blacklist (admin only)
app.post('/api/admin/raids/override', requireAuth, async (req, res) => {
  try {
    const { name, tier, image, canBeShiny, cpRange, boostedCpRange, weatherBoosts, types, isDeleted, isCustom } = req.body;
    if (!name || !tier) {
      return res.status(400).json({ error: 'Name and Tier are required' });
    }

    const current = await loadCustomRaidBosses();
    const existingIdx = current.findIndex(c => c.name.toLowerCase() === name.toLowerCase() && c.tier === tier);

    const newBoss: CustomRaidBoss = {
      id: existingIdx >= 0 ? current[existingIdx].id : `custom-raid-${Date.now()}`,
      name: name.trim(),
      tier,
      image,
      canBeShiny,
      cpRange,
      boostedCpRange,
      weatherBoosts,
      types,
      isDeleted: Boolean(isDeleted),
      isCustom: isCustom !== undefined ? Boolean(isCustom) : true
    };

    if (existingIdx >= 0) {
      current[existingIdx] = newBoss;
    } else {
      current.push(newBoss);
    }

    await saveCustomRaidBosses(current);
    deleteFromCache('raid_bosses');
    const updatedLive = await getRaidBossesList(true);

    res.json({ success: true, live: updatedLive, overrides: current });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to save raid override', 'POST /api/admin/raids/override') });
  }
});

// Remove custom raid override or un-blacklist (admin only)
app.delete('/api/admin/raids/override/:name/:tier', requireAuth, async (req, res) => {
  try {
    const { name, tier } = req.params;
    let current = await loadCustomRaidBosses();
    current = current.filter(c => !(c.name.toLowerCase() === name.toLowerCase() && c.tier === tier));
    await saveCustomRaidBosses(current);
    deleteFromCache('raid_bosses');
    const updatedLive = await getRaidBossesList(true);
    res.json({ success: true, live: updatedLive, overrides: current });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to remove raid override', 'DELETE /api/admin/raids/override') });
  }
});

// Force refresh & reconcile raid bosses against live upstream JSON + scheduled events (admin only)
app.post(['/api/admin/raids/refresh', '/api/admin/raids/reconcile'], requireAuth, async (req, res) => {
  try {
    deleteFromCache('raid_bosses');
    const updatedLive = await getRaidBossesList(true);
    const overrides = await loadCustomRaidBosses();
    const reconciliation = await getLastRaidReconciliationReport();
    if (updatedLive.length > 0) {
      await writeFallbackSnapshots({ raids: updatedLive }).catch(() => {});
    }
    res.json({
      success: true,
      message: 'Raid bosses reconciled and refreshed successfully',
      live: updatedLive,
      overrides,
      reconciliation,
      timerArmedFor: raidTransitionScheduledForIso
    });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to reconcile raid bosses', 'POST /api/admin/raids/reconcile') });
  }
});

// Get all custom events / overrides
app.get('/api/admin/events', requireAuth, async (req, res) => {
  try {
    const events = await loadCustomEvents();
    res.json(events);
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load custom events', 'GET /api/admin/events') });
  }
});

// Enrich raid boss entries with auto-computed Lv 20 / Lv 25 CP ranges when not explicitly overridden
function enrichEventRaidBossCp(eventObj: any): any {
  const bosses = eventObj?.extraData?.raidbattles?.bosses;
  if (!Array.isArray(bosses) || bosses.length === 0) return eventObj;
  const enrichedBosses = bosses.map((raw: any) => {
    const b = typeof raw === 'string' ? { name: raw } : { ...(raw || {}) };
    if (!b.name) return b;
    const stats = computeEncounterStats(String(b.name));
    if (!stats) return b;
    return {
      ...b,
      dexId: b.dexId ?? stats.dex,
      types: Array.isArray(b.types) && b.types.length > 0 ? b.types : stats.types,
      minCp: b.minCp ?? stats.lv20MinCp,
      maxCp: b.maxCp ?? stats.lv20MaxCp,
      minBoostedCp: b.minBoostedCp ?? stats.lv25MinCp,
      maxBoostedCp: b.maxBoostedCp ?? stats.lv25MaxCp,
      weatherBoosts:
        Array.isArray(b.weatherBoosts) && b.weatherBoosts.length > 0
          ? b.weatherBoosts
          : stats.weatherBoosts,
    };
  });
  return {
    ...eventObj,
    extraData: {
      ...(eventObj.extraData || {}),
      raidbattles: {
        ...(eventObj.extraData?.raidbattles || {}),
        bosses: enrichedBosses,
      },
    },
  };
}

// Create or update custom event / override (deep-merges extraData & auto-fills missing boss CP)
app.post('/api/admin/events', requireAuth, async (req, res) => {
  const newEvent: CustomEvent = enrichEventRaidBossCp(req.body);
  if (!newEvent?.eventID || !SAFE_EVENT_ID_RE.test(String(newEvent.eventID))) {
    return res.status(400).json({ error: 'Missing or invalid eventID' });
  }

  try {
    const events = await loadCustomEvents();
    const index = events.findIndex(e => e.eventID === newEvent.eventID);
    if (index !== -1) {
      const prev = events[index];
      events[index] = {
        ...prev,
        ...newEvent,
        extraData:
          prev.extraData || newEvent.extraData
            ? { ...(prev.extraData || {}), ...(newEvent.extraData || {}) }
            : undefined,
      };
    } else {
      events.push(newEvent);
    }

    await saveCustomEvents(events);
    deleteFromCache('events_list');
    deleteFromCache(`details_${newEvent.eventID}`);
    res.json({ success: true, event: events[index !== -1 ? index : events.length - 1] });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to save custom event', 'POST /api/admin/events') });
  }
});

// Single-event live refresh & re-enrichment (re-parses official article OR re-computes CP/stats from Gamemaster)
app.post('/api/admin/events/:id/refresh', requireAuth, async (req, res) => {
  const eventId = req.params.id;
  if (!SAFE_EVENT_ID_RE.test(eventId)) {
    return res.status(400).json({ error: 'Invalid event ID' });
  }
  const { forceAi = false, refreshSocialJobs = false, url } = req.body || {};

  try {
    const allEvents = await getEnrichedEventsList(false).catch(() => []);
    const targetEvent = allEvents.find((e: any) => e && e.eventID === eventId);
    if (!targetEvent) {
      return res.status(404).json({ error: `Event "${eventId}" not found` });
    }

    const candidateUrl =
      typeof url === 'string' && url.trim() && isOfficialArticleUrl(url.trim())
        ? url.trim()
        : typeof targetEvent.link === 'string' && isOfficialArticleUrl(targetEvent.link)
          ? targetEvent.link
          : '';

    const isSynthesized =
      isSynthesizedScheduleEventId(eventId) ||
      isParentScheduleContainerUrl(candidateUrl || targetEvent.link, eventId);

    let updatedEvent: any = enrichEventRaidBossCp(targetEvent);
    let updatedDetails: any = null;
    let source: 'official_article' | 'gamemaster_reenrich' = 'gamemaster_reenrich';

    if (!isSynthesized && candidateUrl) {
      const ingested = await ingestSingleOfficialArticle(candidateUrl, eventId, {
        force: true,
        forceAi: Boolean(forceAi),
        title: typeof targetEvent.name === 'string' ? targetEvent.name : undefined,
      });
      if (ingested?.details) {
        updatedDetails = normalizeSpecialEventDetailsQuality(ingested.details, ingested.event || updatedEvent);
        updatedEvent = enrichEventRaidBossCp(
          syncEventQualityAndMaxBattles(
            { ...updatedEvent, ...(ingested.event || {}), eventID: eventId },
            updatedDetails
          )
        );
        source = 'official_article';
      }
    }

    if (!updatedDetails) {
      const baseDetails = isSynthesized
        ? buildSynthesizedEventDetails(updatedEvent)
        : getFromCache<any>(`details_${eventId}`, 24 * 60 * 60 * 1000) ||
          getStaleCache<any>(`details_${eventId}`) ||
          buildSynthesizedEventDetails(updatedEvent);
      updatedDetails = normalizeSpecialEventDetailsQuality(
        { ...(baseDetails || {}), eventID: eventId, officialLink: updatedEvent.link },
        updatedEvent
      );
      updatedEvent = enrichEventRaidBossCp(syncEventQualityAndMaxBattles(updatedEvent, updatedDetails));
    }

    // Persist refreshed details & updated event into caches
    const DETAIL_CACHE_TTL = 24 * 60 * 60 * 1000;
    setToCache(`details_${eventId}`, updatedDetails, DETAIL_CACHE_TTL);

    const existingList = (await loadEventsListCache().catch(() => [])) || [];
    if (Array.isArray(existingList) && existingList.length > 0) {
      const nextList = existingList.map((ev: any) => (ev?.eventID === eventId ? updatedEvent : ev));
      await saveEventsListCache(nextList).catch(() => {});
      setToCache('events_list', nextList, 12 * 60 * 60 * 1000);
    } else {
      deleteFromCache('events_list');
    }

    const existingDetailsCache: Record<string, any> =
      (await loadEventDetailsCache().catch(() => ({}))) || {};
    existingDetailsCache[eventId] = { details: updatedDetails, updatedAt: Date.now() };
    await saveEventDetailsCache(existingDetailsCache).catch(() => {});

    let socialRefresh: { updatedJobIds: string[]; dispatchedRender: boolean } | undefined;
    if (refreshSocialJobs) {
      socialRefresh = await refreshQueuedSocialJobsForEvent(updatedEvent, updatedDetails);
    }

    return res.json({
      success: true,
      source,
      event: updatedEvent,
      details: updatedDetails,
      ...(socialRefresh ? { socialRefresh } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({
      error: safeServerErrorMessage(err, 'Failed to refresh event', 'POST /api/admin/events/:id/refresh'),
    });
  }
});

// Re-scrape a specific event from a new URL (admin only)
app.post('/api/admin/events/:id/rescrape', requireAuth, async (req, res) => {
  const eventId = req.params.id;
  if (!SAFE_EVENT_ID_RE.test(eventId)) {
    return res.status(400).json({ error: 'Invalid event ID' });
  }
  const { url } = req.body || {};

  if (!url || typeof url !== 'string' || !isOfficialPokemonGoUrl(url)) {
    return res.status(400).json({ error: 'Missing or invalid official Pokémon GO URL.' });
  }

  try {
    // Clear existing detail cache for this event
    deleteFromCache(`details_${eventId}`);
    console.log(`[Admin Rescrape] Cache cleared for ${eventId}, scraping from: ${url}`);

    // Find event name from scraped or custom events for better scraping context
    let eventName: string | undefined;
    try {
      const customEvents = await loadCustomEvents();
      const customMatch = customEvents.find(e => e.eventID === eventId);
      if (customMatch && customMatch.name) {
        eventName = typeof customMatch.name === 'string' ? customMatch.name : (customMatch.name as any).en || (customMatch.name as any).cs;
      }
    } catch { /* ignore */ }

    // Run scraper with the new URL (forceRescrape = true, allowUnlisted = true for explicit admin action)
    const details = await scrapeEventDetails(eventId, url, eventName, true, { allowUnlisted: true });

    if (!details) {
      return res.status(404).json({ error: 'Scraper returned no data for the provided URL' });
    }

    // Save to cache
    const DETAIL_CACHE_TTL = 24 * 60 * 60 * 1000;
    setToCache(`details_${eventId}`, details, DETAIL_CACHE_TTL);
    console.log(`[Admin Rescrape] ✅ Successfully scraped ${eventId} from ${url}`);

    res.json({ success: true, details });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Scraping failed', 'POST /api/admin/events/:id/rescrape') });
  }
});

// Delete custom event or hide scraped event
app.delete('/api/admin/events/:id', requireAuth, async (req, res) => {
  const eventId = req.params.id;
  if (!SAFE_EVENT_ID_RE.test(eventId)) {
    return res.status(400).json({ error: 'Invalid event ID' });
  }
  try {
    const events = await loadCustomEvents();
    const index = events.findIndex(e => e.eventID === eventId);
    if (index !== -1) {
      if (events[index].isCustom) {
        events.splice(index, 1);
      } else {
        events[index].isDeleted = true;
      }
    } else {
      events.push({ eventID: eventId, name: '', eventType: '', heading: '', link: '', image: '', start: '', end: '', isDeleted: true, isCustom: false });
    }

    await saveCustomEvents(events);
    deleteFromCache('events_list');
    deleteFromCache(`details_${eventId}`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to delete event', 'DELETE /api/admin/events/:id') });
  }
});

// ==========================================
// Guides Endpoints (Public & Admin)
// ==========================================

// Get all published guides (public)
app.get('/api/guides', async (req, res) => {
  try {
    const cached = getFromCache<any[]>('guides_list', 5 * 60 * 1000);
    if (cached) {
      return res.json(cached);
    }
    const guides = await getEnrichedGuidesList(false);
    setToCache('guides_list', guides, 5 * 60 * 1000);
    res.json(guides);
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load guides', 'GET /api/guides') });
  }
});

// Get a single guide by slug (public)
app.get('/api/guides/:slug', async (req, res) => {
  try {
    const slug = req.params.slug;
    const guides = await getEnrichedGuidesList(false);
    const guide = guides.find(g => g.slug === slug);
    if (!guide) {
      return res.status(404).json({ error: 'Guide not found' });
    }
    res.json(guide);
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load guide', 'GET /api/guides/:slug') });
  }
});

// Get all guides including overrides & hidden (admin only)
app.get('/api/admin/guides', requireAuth, async (req, res) => {
  try {
    const guides = await getEnrichedGuidesList(true);
    res.json({ success: true, guides });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to load admin guides', 'GET /api/admin/guides') });
  }
});

// Create or update guide (admin only)
app.post('/api/admin/guides', requireAuth, async (req, res) => {
  try {
    const guideData: CustomGuideArticle = (req.body && req.body.guide) ? req.body.guide : req.body;
    if (!guideData || !guideData.slug || !guideData.title) {
      return res.status(400).json({ error: 'Missing required guide fields (slug, title)' });
    }

    const cleanSlug = guideData.slug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!cleanSlug) {
      return res.status(400).json({ error: 'Invalid guide slug' });
    }
    guideData.slug = cleanSlug;
    if (!guideData.id) {
      guideData.id = cleanSlug;
    }

    const customGuides = await loadCustomGuides();
    const existingIdx = customGuides.findIndex(g => g.slug === cleanSlug);

    if (existingIdx !== -1) {
      customGuides[existingIdx] = {
        ...customGuides[existingIdx],
        ...guideData,
        updatedAt: guideData.updatedAt || new Date().toISOString().split('T')[0],
      };
    } else {
      customGuides.push({
        ...guideData,
        updatedAt: guideData.updatedAt || new Date().toISOString().split('T')[0],
      });
    }

    await saveCustomGuides(customGuides);
    deleteFromCache('guides_list');
    const updatedList = await getEnrichedGuidesList(true);
    const updatedGuide = updatedList.find(g => g.slug === cleanSlug);
    res.json({ success: true, guide: updatedGuide, guides: updatedList });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to save guide', 'POST /api/admin/guides') });
  }
});

// Delete custom guide or hide default guide (admin only)
app.delete('/api/admin/guides/:slug', requireAuth, async (req, res) => {
  try {
    const slug = req.params.slug;
    const customGuides = await loadCustomGuides();
    const enriched = await getEnrichedGuidesList(true);
    const target = enriched.find(g => g.slug === slug);

    if (!target) {
      return res.status(404).json({ error: 'Guide not found' });
    }

    if (target.isCustom) {
      // Remove custom article completely
      const filtered = customGuides.filter(g => g.slug !== slug);
      await saveCustomGuides(filtered);
    } else {
      // Default article: mark as hidden
      const existingIdx = customGuides.findIndex(g => g.slug === slug);
      if (existingIdx !== -1) {
        customGuides[existingIdx].isDeleted = true;
      } else {
        customGuides.push({
          ...target,
          isDeleted: true
        });
      }
      await saveCustomGuides(customGuides);
    }

    deleteFromCache('guides_list');
    const updatedList = await getEnrichedGuidesList(true);
    res.json({ success: true, guides: updatedList });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to delete guide', 'DELETE /api/admin/guides/:slug') });
  }
});

// Restore default guide back to stock (admin only)
app.post('/api/admin/guides/reset/:slug', requireAuth, async (req, res) => {
  try {
    const slug = req.params.slug;
    const customGuides = await loadCustomGuides();
    const filtered = customGuides.filter(g => g.slug !== slug);
    await saveCustomGuides(filtered);

    deleteFromCache('guides_list');
    const updatedList = await getEnrichedGuidesList(true);
    res.json({ success: true, guides: updatedList });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to reset guide', 'POST /api/admin/guides/reset/:slug') });
  }
});

// Import guides JSON (admin only)
app.post('/api/admin/guides/import', requireAuth, async (req, res) => {
  try {
    const { guides: incoming, mode } = req.body;
    if (!Array.isArray(incoming)) {
      return res.status(400).json({ error: 'Invalid guides payload. Expected array.' });
    }

    let customGuides = mode === 'replace' ? [] : await loadCustomGuides();
    const map = new Map<string, CustomGuideArticle>(customGuides.map(g => [g.slug, g]));

    let added = 0;
    let updated = 0;

    for (const g of incoming) {
      if (!g || !g.slug) continue;
      if (map.has(g.slug)) {
        map.set(g.slug, { ...map.get(g.slug)!, ...g });
        updated++;
      } else {
        map.set(g.slug, g);
        added++;
      }
    }

    const merged = Array.from(map.values());
    await saveCustomGuides(merged);
    deleteFromCache('guides_list');

    const updatedList = await getEnrichedGuidesList(true);
    res.json({ success: true, added, updated, total: updatedList.length, guides: updatedList });
  } catch (err: any) {
    res.status(500).json({ error: safeServerErrorMessage(err, 'Failed to import guides', 'POST /api/admin/guides/import') });
  }
});

// ==========================================
// Wildcard SPA / Bot pre-rendering handler
// ==========================================

let spaShellCache = '';
async function getSpaShell(): Promise<string> {
  if (spaShellCache) return spaShellCache;
  try {
    const candidatePaths = [
      path.join(__dirname, 'app.html'),
      path.join(__dirname, '..', 'app.html'),
      path.join(process.cwd(), 'app.html'),
      path.join(process.cwd(), 'dist', 'app.html'),
      path.join(__dirname, '..', '..', 'frontend', 'dist', 'app.html')
    ];

    const localPath = candidatePaths.find(p => fs.existsSync(p));

    if (localPath) {
      spaShellCache = fs.readFileSync(localPath, 'utf-8');
      console.log(`[SPA Shell] Loaded from local path: ${localPath}`);
      return spaShellCache;
    }

    // Production fallback: fetch from the Firebase Hosting CDN
    console.log('[SPA Shell] Local file not found. Fetching from live CDN...');
    const response = await axios.get('https://pogoevents.app/cs.html', { timeout: 5000 });
    if (response.data && response.data.length > 5000) {
      spaShellCache = response.data;
      console.log('[SPA Shell] Loaded successfully from live CDN');
      return spaShellCache;
    }
  } catch (err: any) {
    console.error('[SPA Shell] Failed to load SPA shell:', err.message);
  }
    // Return standard fallback
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Pokémon GO Event Tracker</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body>
  <div id="root"></div>
</body>
</html>`;
}

const VALID_RANKING_CATEGORIES = new Set<string>([
  'great-league',
  'ultra-league',
  'master-league',
  'little-cup',
  'max-battles',
  'best-mega',
  'best-shadow',
  'max-cp',
  'best-gym-defenders',
  'best-overall',
  'overall',
  'pve',
  'pvp',
  'attackers-fire',
  'attackers-water',
  'attackers-grass',
  'attackers-electric',
  'attackers-dragon',
  'attackers-ghost',
  'attackers-dark',
  'attackers-fairy',
  'attackers-steel',
  'attackers-fighting',
  'attackers-ice',
  'attackers-rock',
  'attackers-ground',
  'attackers-flying',
  'attackers-psychic',
  'attackers-poison',
  'attackers-bug',
  'attackers-normal',
]);
const SAFE_SSR_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

app.get('*', async (req, res, next) => {
  // Skip API routes and static files with extensions
  if (req.path.startsWith('/api/') || (req.path.includes('.') && !req.path.endsWith('.html'))) {
    return next();
  }

  // 1. Determine language
  let lang: Language = 'cs';
  let cleanPath = req.path;
  const langMatch = req.path.match(/^\/(cs|en|ja|ru)(\/.*)?$/i);
  if (langMatch) {
    lang = langMatch[1].toLowerCase() as Language;
    cleanPath = langMatch[2] || '';
  }

  // Normalize cleanPath
  cleanPath = cleanPath.replace(/\/+$/, '');
  if (!cleanPath) cleanPath = '/';

  // 2. Disallow invalid/broken characters (e.g. /$, /undefined, /null)
  if (cleanPath === '/$' || cleanPath.includes('undefined') || cleanPath.includes('null')) {
    return res.status(404).send(generate404Html(lang));
  }

  // 3. Resolve Target Route (strict slug/allowlist validation prevents reflected XSS & CDN cache poisoning)
  let target: RouteTarget | null = null;

  if (cleanPath === '/' || cleanPath === '/events') {
    target = { type: 'events', lang, canonicalPath: `/${lang}/events` };
  } else if (cleanPath.startsWith('/events/')) {
    const eventSlug = cleanPath.replace('/events/', '').trim();
    if (SAFE_EVENT_ID_RE.test(eventSlug) && !eventSlug.includes('/')) {
      target = { type: 'event-detail', lang, canonicalPath: `/${lang}/events/${eventSlug}`, param: eventSlug };
    }
  } else if (cleanPath === '/pokemon' || cleanPath === '/rankings') {
    target = { type: 'rankings', lang, canonicalPath: `/${lang}/rankings` };
  } else if (cleanPath.startsWith('/pokemon/')) {
    const pokeId = cleanPath.replace('/pokemon/', '').trim();
    const num = parseInt(pokeId, 10);
    // Valid Pokédex ID is 1 to 1025
    if (/^\d+$/.test(pokeId) && !isNaN(num) && num >= 1 && num <= 1025) {
      target = { type: 'pokemon-detail', lang, canonicalPath: `/${lang}/pokemon/${num}`, param: num.toString() };
    } else if (/^[a-z0-9][a-z0-9-]{0,80}$/i.test(pokeId)) {
      target = { type: 'pokemon-detail', lang, canonicalPath: `/${lang}/pokemon/${pokeId.toLowerCase()}`, param: pokeId.toLowerCase() };
    }
  } else if (cleanPath.startsWith('/rankings/')) {
    const cat = cleanPath.replace('/rankings/', '').trim().toLowerCase();
    if (VALID_RANKING_CATEGORIES.has(cat)) {
      target = { type: 'ranking-category', lang, canonicalPath: `/${lang}/rankings/${cat}`, param: cat };
    }
  } else if (cleanPath.startsWith('/types/')) {
    const typeSlug = cleanPath.replace('/types/', '').trim().toLowerCase();
    const validTypes = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'steel', 'dark', 'fairy'];
    if (validTypes.includes(typeSlug)) {
      target = { type: 'types', lang, canonicalPath: `/${lang}/types/${typeSlug}`, param: typeSlug };
    }
  } else if (cleanPath === '/raids') {
    target = { type: 'raids', lang, canonicalPath: `/${lang}/raids` };
  } else if (cleanPath.startsWith('/raids/')) {
    const raidSlug = cleanPath.replace('/raids/', '').trim().toLowerCase();
    if (SAFE_SSR_SLUG_RE.test(raidSlug)) {
      target = { type: 'raid-counters', lang, canonicalPath: `/${lang}/raids/${raidSlug}`, param: raidSlug };
    }
  } else if (cleanPath === '/rocket') {
    target = { type: 'rocket', lang, canonicalPath: `/${lang}/rocket` };
  } else if (cleanPath.startsWith('/rocket/')) {
    const leader = cleanPath.replace('/rocket/', '').trim().toLowerCase();
    if (['giovanni', 'cliff', 'sierra', 'arlo', 'grunts'].includes(leader)) {
      target = { type: 'rocket-leader', lang, canonicalPath: `/${lang}/rocket/${leader}`, param: leader };
    }
  } else if (cleanPath === '/guides') {
    target = { type: 'guides', lang, canonicalPath: `/${lang}/guides` };
  } else if (cleanPath.startsWith('/guides/')) {
    const guideSlug = cleanPath.replace('/guides/', '').trim().toLowerCase();
    if (SAFE_SSR_SLUG_RE.test(guideSlug)) {
      target = { type: 'guide-detail', lang, canonicalPath: `/${lang}/guides/${guideSlug}`, param: guideSlug };
    }
  } else if (cleanPath === '/friends') {
    target = { type: 'friends', lang, canonicalPath: `/${lang}/friends` };
  } else if (cleanPath === '/ditto') {
    target = { type: 'ditto', lang, canonicalPath: `/${lang}/ditto` };
  } else if (cleanPath === '/eggs') {
    target = { type: 'eggs', lang, canonicalPath: `/${lang}/eggs` };
  } else if (cleanPath === '/filter') {
    target = { type: 'filter', lang, canonicalPath: `/${lang}/filter` };
  } else if (cleanPath === '/download' || cleanPath === '/app' || cleanPath === '/apk') {
    target = { type: 'download', lang, canonicalPath: `/${lang}/download` };
  }

  // 4. If route is completely unknown / invalid -> Return strict 404!
  if (!target) {
    console.warn(`[Route 404] Unknown route requested: ${req.path}`);
    return res.status(404).send(generate404Html(lang));
  }

  try {
    // Fetch only the dynamic datasets required for this route type
    const isGuideRoute = target.type === 'guides' || (target.type === 'guide-detail' && Boolean(target.param));
    const [events, raids, rocket, guides] = await Promise.all([
      isGuideRoute ? Promise.resolve([]) : getEnrichedEventsList(false).catch(() => []),
      isGuideRoute ? Promise.resolve([]) : getRaidBossesList(false).catch(() => []),
      isGuideRoute ? Promise.resolve([]) : getRocketLineupsList(false).catch(() => []),
      isGuideRoute ? getEnrichedGuidesList(false).catch(() => []) : Promise.resolve([])
    ]);

    // If event detail requested but event does not exist -> 404
    if (target.type === 'event-detail' && target.param) {
      const exists = events.some(e => e.eventID === target?.param);
      if (!exists) {
        console.warn(`[Event 404] Event not found: ${target.param}`);
        return res.status(404).send(generate404Html(lang));
      }
    }

    // If guide detail requested but guide does not exist -> 404
    if (target.type === 'guide-detail' && target.param) {
      const exists = guides.some(g => g.slug === target?.param);
      if (!exists) {
        console.warn(`[Guide 404] Guide not found: ${target.param}`);
        return res.status(404).send(generate404Html(lang));
      }
    }

    // Helper to fetch details from cache (fresh or stale)
    const getDetails = (eventId: string) => {
      return getFromCache<any>(`details_${eventId}`, 24 * 60 * 60 * 1000) || getStaleCache<any>(`details_${eventId}`);
    };

    // Generate pre-rendered HTML with exact canonical and matching hreflangs
    let html = await generateBotHtml(target, events, raids, rocket, getDetails, guides);

    // If client is a standard browser, attempt to inject the client JS bundle from SPA shell
    try {
      const spaShell = await getSpaShell();
      const scriptMatches = extractSpaScriptTags(spaShell);
      if (scriptMatches.length > 0) {
        const scriptsHtml = scriptMatches.join('\n');
        html = html.replace('</body>', `<div id="root"></div>\n${scriptsHtml}\n</body>`);
      }
    } catch { /* ignore script injection if shell missing */ }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=300, stale-while-revalidate=86400');
    return res.status(200).send(html);
  } catch (err: any) {
    console.error('[SSR Route Error] Failed to generate pre-rendered HTML:', err.message);
    return res.status(404).send(generate404Html(lang));
  }
});

// ==========================================
// Global 4-arg Express JSON Error Handler (BE-012)
// ==========================================

app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    return next(err);
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && (err as { status?: number }).status === 400 && 'body' in err)) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: 'Request payload too large' });
  }
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error('[Express Error]', err);
  const message =
    status >= 500
      ? isProductionEnv()
        ? 'Internal server error'
        : err?.message || 'Internal server error'
      : err?.message || 'Request failed';
  return res.status(status).json({ error: message });
});

// ==========================================
// Start Server + Schedule + Graceful Shutdown (BE-022, BE-031)
// ==========================================

const scheduledCronTasks: Array<{ stop: () => void }> = [];

if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Server running on port ${PORT} (0.0.0.0:${PORT})`);

    // Hydrate persisted custom costume overrides into in-memory asset resolver on startup
    loadCustomCostumes()
      .then(costumes => {
        setCustomCostumeOverrides(costumes);
        console.log(`[Startup] Hydrated ${Object.keys(costumes).length} custom costume override(s)`);
      })
      .catch(err => console.warn('[Startup] Failed to hydrate custom costumes:', err?.message || err));

    // On Cloud Run (K_SERVICE), default to disabling in-process node-cron so Cloud Scheduler never double-fires social-tick at the exact same second
    const disableInProcessCron =
      process.env.DISABLE_IN_PROCESS_CRON === 'true' ||
      (Boolean(process.env.K_SERVICE) && process.env.DISABLE_IN_PROCESS_CRON !== 'false');
    if (disableInProcessCron) {
      console.log('[Cron] In-process node-cron disabled via DISABLE_IN_PROCESS_CRON=true (Cloud Scheduler mode)');
    } else {
      // Schedule fallback scraper every SCRAPE_INTERVAL_HOURS (default 12h; Cloud Scheduler is primary on Cloud Run)
      const cronExpr = SCRAPE_INTERVAL_HOURS >= 24 ? '0 0 * * *' : `0 */${SCRAPE_INTERVAL_HOURS} * * *`;
      scheduledCronTasks.push(
        cron.schedule(cronExpr, () => {
          console.log('[Cron] ⏰ Triggered scheduled scrape');
          runScheduledScraper('cron').catch(err => console.error('[Cron] Error:', err));
        })
      );
      console.log(`[Cron] Scheduled: every ${SCRAPE_INTERVAL_HOURS} hours (${cronExpr})`);

      // Lightweight live JSON reconciliation & rotation check every 30 minutes
      scheduledCronTasks.push(
        cron.schedule('*/30 * * * *', () => {
          console.log('[Cron] ⏰ Triggered 30-min live raids JSON reconciliation');
          getRaidBossesList(true)
            .then(raids => {
              if (raids.length > 0) {
                return writeFallbackSnapshots({ raids }).catch(() => {});
              }
            })
            .catch(err => console.error('[Cron] Raids refresh error:', err));
        })
      );
      console.log('[Cron] Scheduled: live raids JSON reconciliation every 30 minutes (*/30 * * * *)');

      // Schedule PvPoke Gamemaster check once daily at 04:00 AM
      scheduledCronTasks.push(
        cron.schedule('0 4 * * *', async () => {
          console.log('[Cron] ⏰ Checking PvPoke Gamemaster commit SHA for ranking updates...');
          try {
            const syncRes = await checkAndSyncPvPokeGamemaster();
            if (syncRes.updated) {
              console.log('[Cron] PvPoke Gamemaster updated, regenerating rankings...');
              await generateRankings();
            }
          } catch (err) {
            console.error('[Cron] Rankings sync error:', err);
          }
        })
      );
      console.log('[Cron] Scheduled: PvPoke rankings check daily at 04:00');

      // Social automation planner (Wave 2) + due publisher tick every 15 minutes
      scheduledCronTasks.push(
        cron.schedule('*/15 * * * *', async () => {
          try {
            const events = (await loadEventsListCache()) || [];
            const detailsMap = await buildEventDetailsSnapshotMap(events).catch(() => ({}));
            await planSocialJobsForEvents(events, detailsMap, []);
            const processed = await processDueSocialJobs();
            if (processed.processed > 0) {
              console.log(
                `[Cron][Social] Processed ${processed.processed} due jobs ` +
                `(published=${processed.published}, failed=${processed.failed})`
              );
            }
          } catch (err) {
            console.error('[Cron] Social automation tick error:', err);
          }
        })
      );
      console.log('[Cron] Scheduled: social automation tick every 15 minutes (*/15 * * * *)');
    }

    // Run initial scrape on startup if cache is stale (older than SCRAPE_INTERVAL_HOURS) or missing
    const meta = loadScraperMeta();
    const lastScrapedMs = meta.lastScrapedAt ? Date.parse(meta.lastScrapedAt) : 0;
    const cacheAgeMs = Date.now() - lastScrapedMs;

    if (!disableInProcessCron && cacheAgeMs > SCRAPE_INTERVAL_MS) {
      console.log(`[Startup] Cache is ${Math.round(cacheAgeMs / 60000)}min old — running initial scrape...`);
      runScheduledScraper('startup').catch(err => console.error('[Startup] Scrape error:', err));
    } else {
      const minsUntilNext = Math.max(0, Math.round((SCRAPE_INTERVAL_MS - cacheAgeMs) / 60000));
      console.log(`[Startup] Cache is fresh (${Math.round(cacheAgeMs / 60000)}min old). Next scrape in ~${minsUntilNext}min`);
      // Ensure raid reconciliation & precision transition timer are armed right at boot
      getRaidBossesList(false).catch(err => console.error('[Startup] Raid timer init error:', err));
    }
  });

  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Shutdown] Received ${signal} — stopping cron tasks and draining HTTP server...`);

    for (const task of scheduledCronTasks) {
      try {
        task.stop();
      } catch {
        // Ignore task stop errors
      }
    }
    clearInterval(rateLimitCleanupTimer);
    if (raidTransitionTimer) {
      clearTimeout(raidTransitionTimer);
      raidTransitionTimer = null;
    }

    const forceExitTimer = setTimeout(() => {
      console.warn('[Shutdown] Graceful drain timed out after 10s — exiting.');
      process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    Promise.resolve()
      .then(() => flushEventDetailsCache())
      .catch(() => {})
      .finally(() => {
        server.close(err => {
          clearTimeout(forceExitTimer);
          if (err) {
            console.error('[Shutdown] Error closing HTTP server:', err);
            process.exit(1);
          }
          console.log('[Shutdown] Clean shutdown complete.');
          process.exit(0);
        });
      });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('unhandledRejection', reason => {
    console.error('[Process] Unhandled Promise Rejection:', reason);
  });
  process.on('uncaughtException', err => {
    console.error('[Process] Uncaught Exception:', err);
    gracefulShutdown('uncaughtException');
  });
}
