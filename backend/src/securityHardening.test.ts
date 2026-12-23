import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import axios from 'axios';
import {
  app,
  isValidAdminToken,
  isAuthorizedCronRequest,
  validateProxyImageUrl,
  rateLimit,
  resetRateLimitStore,
  resolveClientIp,
} from './index';
import { extractOfficialNewsEventWithGemini } from './ai/aiFallbackIngest';
import {
  verifyContestCredentials,
  issueContestAdminToken,
  isValidContestAdminToken,
  revokeContestAdminToken,
} from './services/contestService';
import {
  addFriendListing,
  deleteFriendListing,
  FriendListingOwnershipError,
  loadFriendListings,
} from './storage';
import { createDataStore, dataStore, isValidDataStoreKey, isValidBinaryObjectPath } from './dataStore';
import { parseImageDataUri, isSafeSvgMarkup } from './assets/costumeRegistry';
import { isOfficialPokemonGoUrl } from './ingest/officialNewsIngest';
import { isProhibitedImageUrl } from './ingest/pokemonStatsEngine';
import { sanitizeSsrImageUrl } from './ssr';
import { validateOcrImageBuffer } from './services/contestOcrService';
import { writeFallbackSnapshots } from './services/rotationManagerService';

async function withTestServer<T>(fn: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

describe('Bucket B1 Security & B2 Cloud Run Stability Hardening', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    resetRateLimitStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const key of [
      'NODE_ENV',
      'K_SERVICE',
      'ADMIN_PASSWORD',
      'ADMIN_TOKEN_SECRET',
      'CRON_SECRET',
      'CONTEST_ADMIN_USERS',
      'CONTEST_ADMIN_PASSWORD',
      'CONTEST_ADMIN_USERNAME',
      'CONTEST_TOKEN_SECRET',
      'CF_ORIGIN_SECRET',
      'TRUST_CLOUDFLARE_PROXY',
    ]) {
      if (origEnv[key] !== undefined) {
        process.env[key] = origEnv[key];
      } else {
        delete process.env[key];
      }
    }
  });

  describe('BE-001: Admin Auth fails closed & rejects future iat skew', () => {
    it('fails closed when ADMIN_PASSWORD is unset and has no default hash backdoor', () => {
      delete process.env.ADMIN_PASSWORD;
      delete process.env.ADMIN_TOKEN_SECRET;
      process.env.NODE_ENV = 'production';

      expect(isValidAdminToken('pogo2026')).toBe(false);
      expect(isValidAdminToken('admin')).toBe(false);
      expect(isValidAdminToken('admin123')).toBe(false);
    });

    it('derives HMAC tokens from ADMIN_TOKEN_SECRET or ADMIN_PASSWORD and rejects >60s future timestamps', () => {
      process.env.ADMIN_PASSWORD = 'StrongProdPassword!99';
      process.env.ADMIN_TOKEN_SECRET = 'DedicatedHmacSecret!42';

      const hmacKey = crypto
        .createHash('sha256')
        .update(`admin-token-v2:${process.env.ADMIN_TOKEN_SECRET}`, 'utf8')
        .digest('hex');

      const validTs = Date.now().toString();
      const validSig = crypto.createHmac('sha256', hmacKey).update(validTs).digest('hex');
      expect(isValidAdminToken(`${validTs}.${validSig}`)).toBe(true);

      // Future timestamp beyond 60s skew must be rejected
      const futureTs = (Date.now() + 120_000).toString();
      const futureSig = crypto.createHmac('sha256', hmacKey).update(futureTs).digest('hex');
      expect(isValidAdminToken(`${futureTs}.${futureSig}`)).toBe(false);

      // Expired (>30d) must be rejected
      const expiredTs = (Date.now() - 31 * 24 * 60 * 60 * 1000).toString();
      const expiredSig = crypto.createHmac('sha256', hmacKey).update(expiredTs).digest('hex');
      expect(isValidAdminToken(`${expiredTs}.${expiredSig}`)).toBe(false);
    });
  });

  describe('BE-002 & BE-007: Contest Admin Prod Fail-Closed & Logout Revocation', () => {
    it('fails closed in production when CONTEST_ADMIN_USERS and CONTEST_ADMIN_PASSWORD are unset', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.CONTEST_ADMIN_USERS;
      delete process.env.CONTEST_ADMIN_PASSWORD;

      expect(verifyContestCredentials('admin', 'admin123')).toBe(false);
    });

    it('enforces logout revocation in isValidContestAdminToken()', () => {
      process.env.CONTEST_ADMIN_USERS = 'mod1:SuperSecret1!';
      const token = issueContestAdminToken('mod1');
      expect(isValidContestAdminToken(token)).toBe(true);

      revokeContestAdminToken(token);
      expect(isValidContestAdminToken(token)).toBe(false);
    });
  });

  describe('BE-006: Multi-byte UTF-8 timingSafeEqual safety (no 500 RangeError)', () => {
    it('handles multi-byte UTF-8 inputs safely across admin, cron, and contest auth', () => {
      process.env.ADMIN_PASSWORD = 'SecretPassword1234';
      process.env.CRON_SECRET = 'cron-secret-1234';
      process.env.CONTEST_ADMIN_USERS = 'alice:Pass1234!';

      // Multi-byte UTF-8 strings matching UTF-16 `.length` of hex signatures/secrets
      const euro16 = '€'.repeat(16);
      const euro64 = '€'.repeat(64);
      const ts = Date.now().toString();

      expect(() => isValidAdminToken(`${ts}.${euro64}`)).not.toThrow();
      expect(isValidAdminToken(`${ts}.${euro64}`)).toBe(false);

      expect(() => isValidContestAdminToken(`contest.${ts}.${euro16}.${euro64}`)).not.toThrow();
      expect(isValidContestAdminToken(`contest.${ts}.${euro16}.${euro64}`)).toBe(false);

      const mockReq = {
        headers: { 'x-cron-secret': euro16 },
      } as any;
      expect(() => isAuthorizedCronRequest(mockReq)).not.toThrow();
      expect(isAuthorizedCronRequest(mockReq)).toBe(false);
    });
  });

  describe('BE-004: Friend Listing takeover & ownerToken exfiltration prevention', () => {
    const testCode = '1111 2222 3333';

    afterEach(async () => {
      await dataStore.delete('friends_listings');
    });

    it('rejects overwriting an existing listing without matching ownerToken and denies unauthenticated delete', async () => {
      const created = await addFriendListing({
        trainerCode: testCode,
        trainerName: 'OriginalOwner',
        vivillonPattern: 'continental',
        team: 'mystic',
        purpose: 'raids',
        ownerToken: 'owner-secret-token-1234',
      });
      expect(created?.ownerToken).toBe('owner-secret-token-1234');

      // Attacker attempting overwrite with no or wrong token must fail with FriendListingOwnershipError
      await expect(
        addFriendListing({
          trainerCode: testCode,
          trainerName: 'Hijacker',
          vivillonPattern: 'sandstorm',
          team: 'valor',
          purpose: 'xp',
        })
      ).rejects.toBeInstanceOf(FriendListingOwnershipError);

      await expect(
        addFriendListing({
          trainerCode: testCode,
          trainerName: 'Hijacker',
          vivillonPattern: 'sandstorm',
          team: 'valor',
          purpose: 'xp',
          ownerToken: 'wrong-token-value',
        })
      ).rejects.toBeInstanceOf(FriendListingOwnershipError);

      // Legitimate owner with matching token can update
      const updated = await addFriendListing({
        trainerCode: testCode,
        trainerName: 'OriginalOwnerUpdated',
        vivillonPattern: 'elegant',
        team: 'mystic',
        purpose: 'raids',
        ownerToken: 'owner-secret-token-1234',
      });
      expect(updated?.trainerName).toBe('OriginalOwnerUpdated');

      // Listing without ownerToken cannot be deleted by non-admin
      await dataStore.set('friends_listings', [
        {
          id: 'legacy-1',
          trainerCode: '4444 5555 6666',
          trainerName: 'LegacyNoToken',
          vivillonPattern: 'continental',
          team: 'any',
          purpose: 'all',
          createdAt: Date.now(),
          expiresAt: 0,
        },
      ]);
      expect(await deleteFriendListing('444455556666', { ownerToken: 'anything', isAdmin: false })).toBe(false);
      expect(await deleteFriendListing('444455556666', { isAdmin: true })).toBe(true);
      expect(await loadFriendListings()).toEqual([]);
    });

    it('POST /api/friends returns 403 without leaking ownerToken; DELETE ignores query string token', async () => {
      await withTestServer(async baseUrl => {
        const res1 = await fetch(`${baseUrl}/api/friends`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trainerCode: testCode,
            trainerName: 'OwnerA',
            ownerToken: 'my-secret-token-9876',
          }),
        });
        expect(res1.status).toBe(201);

        // Unauthorized overwrite returns 403 and NEVER leaks ownerToken
        const res2 = await fetch(`${baseUrl}/api/friends`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trainerCode: testCode,
            trainerName: 'Attacker',
          }),
        });
        expect(res2.status).toBe(403);
        const body2 = await res2.json();
        expect(body2.ownerToken).toBeUndefined();

        // Query-string ownerToken must NOT authorize delete
        const resDelQuery = await fetch(
          `${baseUrl}/api/friends/111122223333?ownerToken=my-secret-token-9876`,
          { method: 'DELETE' }
        );
        expect(resDelQuery.status).toBe(403);

        // x-owner-token header succeeds
        const resDelHeader = await fetch(`${baseUrl}/api/friends/111122223333`, {
          method: 'DELETE',
          headers: { 'x-owner-token': 'my-secret-token-9876' },
        });
        expect(resDelHeader.status).toBe(200);
      });
    });
  });

  describe('BE-003, BE-008, BE-012, BE-013, GCP-12: HTTP Security Headers, SSR Validation, Error Handler & Events Details', () => {
    it('returns clean JSON 400 on malformed JSON body, blocks invalid SSR slugs with 404, and sets security headers + X-Robots-Tag on *.run.app', async () => {
      process.env.NODE_ENV = 'production';
      // Keep test 100% offline: prevent live external scraping during unknown-event lookup
      vi.spyOn(axios, 'get').mockRejectedValue(new Error('offline-test'));
      await withTestServer(async baseUrl => {
        // Malformed JSON -> clean JSON 400 (not HTML stack trace)
        const badJsonRes = await fetch(`${baseUrl}/api/friends`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"broken": ',
        });
        expect(badJsonRes.status).toBe(400);
        expect(badJsonRes.headers.get('content-type')).toContain('application/json');
        const badJsonBody = await badJsonRes.json();
        expect(badJsonBody.error).toBe('Invalid JSON request body');

        // Security headers + X-Robots-Tag on direct *.run.app Host (using http.request so Host header is preserved)
        const rawHealth = await new Promise<{ status: number; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
          const parsed = new URL(`${baseUrl}/api/health`);
          const req = http.request(
            {
              hostname: parsed.hostname,
              port: parsed.port,
              path: parsed.pathname,
              method: 'GET',
              headers: {
                Host: 'pogo-tracker-backend-123.europe-west3.run.app',
                Origin: 'http://localhost:3000',
              },
            },
            res => {
              res.resume();
              res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers }));
            }
          );
          req.on('error', reject);
          req.end();
        });
        expect(rawHealth.status).toBe(200);
        expect(String(rawHealth.headers['permissions-policy'])).toContain('geolocation=()');
        expect(String(rawHealth.headers['strict-transport-security'])).toContain('max-age=31536000');
        expect(rawHealth.headers['x-robots-tag']).toBe('noindex, nofollow');
        // Production CORS must NOT reflect localhost origin
        expect(rawHealth.headers['access-control-allow-origin']).toBeUndefined();

        // Invalid /rankings/:cat and /raids/:raidSlug -> strict 404
        const badRankRes = await fetch(`${baseUrl}/en/rankings/not-a-valid-category`);
        expect(badRankRes.status).toBe(404);
        const badRaidRes = await fetch(`${baseUrl}/en/raids/bad%22onload%3D1`);
        expect(badRaidRes.status).toBe(404);

        // Unknown event ID on /api/events/:id/details returns 404 without poisoning cache
        const unknownEvtRes = await fetch(
          `${baseUrl}/api/events/nonexistent-attacker-event-999/details?link=https://pokemongo.com/en/news/fake&name=Injected`
        );
        expect(unknownEvtRes.status).toBe(404);
      });
    });

    it('validates isOfficialPokemonGoUrl strictly for https/http official hosts only', () => {
      expect(isOfficialPokemonGoUrl('https://pokemongo.com/en/news/test-event')).toBe(true);
      expect(isOfficialPokemonGoUrl('https://www.pokemongolive.com/post/test')).toBe(true);
      expect(isOfficialPokemonGoUrl('javascript://pokemongo.com/%0aalert(1)')).toBe(false);
      expect(isOfficialPokemonGoUrl('ftp://pokemongo.com/news')).toBe(false);
      expect(isOfficialPokemonGoUrl('https://evil-pokemongo.com/en/news/x')).toBe(false);
      expect(isOfficialPokemonGoUrl('https://user:pass@pokemongo.com/en/news/x')).toBe(false);
    });
  });

  describe('BE-014 & BE-029: DataStore path traversal, concurrent writes & explicit GCS bucket', () => {
    it('blocks path traversal keys and object paths and serializes concurrent writes safely', async () => {
      expect(isValidDataStoreKey('valid_key-1.json')).toBe(true);
      expect(isValidDataStoreKey('../etc/passwd')).toBe(false);
      expect(isValidDataStoreKey('sub/dir')).toBe(false);
      expect(isValidDataStoreKey('..')).toBe(false);
      expect(isValidBinaryObjectPath('costumes/25-party.png')).toBe(true);
      expect(isValidBinaryObjectPath('costumes/../../evil.png')).toBe(false);

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-ds-test-'));
      try {
        const store = createDataStore({ cacheDir: tmpDir });
        await expect(store.get('../secret')).rejects.toThrow('Invalid DataStore key');
        await expect(store.set('../secret', { a: 1 })).rejects.toThrow('Invalid DataStore key');

        // Concurrent atomic writes to the same key must not fail with ENOENT on shared .tmp
        const writes = Array.from({ length: 12 }, (_, i) => store.set('concurrent_key', { seq: i }));
        const results = await Promise.all(writes);
        expect(results.every(Boolean)).toBe(true);
        const finalVal = await store.get<{ seq: number }>('concurrent_key');
        expect(finalVal).toEqual({ seq: 11 });
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('honors explicit GCS_BUCKET and never falls back to getBuckets()[0]', async () => {
      const getBucketsSpy = vi.fn().mockResolvedValue([[{ name: 'run-sources-wrong-bucket' }]]);
      const mockGcs = {
        bucket: vi.fn().mockReturnValue({
          exists: vi.fn().mockResolvedValue([false]),
        }),
        getBuckets: getBucketsSpy,
        createBucket: vi.fn(),
      } as any;

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-ds-gcs-'));
      try {
        const store = createDataStore({
          cacheDir: tmpDir,
          gcs: mockGcs,
          bucketName: 'my-explicit-bucket',
          explicitBucket: true,
        });
        await store.set('k1', { ok: true });
        expect(getBucketsSpy).not.toHaveBeenCalled();
        expect(store.gcsStatus().bucketName).toBe('my-explicit-bucket');
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe('BE-009, BE-015 & CDN-01: SVG Sanitizer, OCR Magic Bytes, Proxy Image & Forbidden CDNs', () => {
    it('rejects XSS bypass vectors in SVG uploads and fake raster magic bytes', () => {
      const safeSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
      expect(isSafeSvgMarkup(safeSvg)).toBe(true);

      const unsafeVectors = [
        '<svg><foreignObject><body onload="alert(1)"/></foreignObject></svg>',
        '<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>',
        '<svg><use href="data:image/svg+xml;base64,abc"/></svg>',
        '<svg><a href="jav&#x61;script:alert(1)">x</a></svg>',
        '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>',
      ];
      for (const vec of unsafeVectors) {
        expect(isSafeSvgMarkup(vec)).toBe(false);
        const uri = `data:image/svg+xml;base64,${Buffer.from(vec).toString('base64')}`;
        expect(parseImageDataUri(uri).valid).toBe(false);
      }

      // Fake PNG header (plain text disguised as image/png) must fail magic-byte validation
      const fakePng = `data:image/png;base64,${Buffer.from('not-a-real-png-file').toString('base64')}`;
      expect(parseImageDataUri(fakePng).valid).toBe(false);

      // OCR buffer validator rejects fake images & PNG dimension bombs
      expect(validateOcrImageBuffer(Buffer.from('<html>not image</html>'), 'png').valid).toBe(false);
      const bombPng = Buffer.alloc(32);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bombPng, 0);
      bombPng.write('IHDR', 12, 'ascii');
      bombPng.writeUInt32BE(20000, 16);
      bombPng.writeUInt32BE(20000, 20);
      expect(validateOcrImageBuffer(bombPng, 'png').valid).toBe(false);
    });

    it('narrows /api/proxy-image raw.githubusercontent.com to /PokeAPI/sprites/ and blocks all forbidden CDN hosts', () => {
      expect(
        validateProxyImageUrl(
          'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png'
        )
      ).not.toBeNull();
      expect(
        validateProxyImageUrl('https://raw.githubusercontent.com/attacker/repo/main/evil.png')
      ).toBeNull();
      expect(
        validateProxyImageUrl('https://raw.githubusercontent.com/ZeChrales/PogoAssets/master/a.png')
      ).toBeNull();

      // Prohibited hosts blocked across pokemonStatsEngine & ssr
      for (const badUrl of [
        'https://cdn.leekduck.com/assets/foo.png',
        'https://db.pokemongohub.net/images/1.png',
        'https://duiker101.github.io/pokemon-type-svg-icons/fire.svg',
        'https://static.wikia.nocookie.net/pokemongo/foo.png',
      ]) {
        expect(isProhibitedImageUrl(badUrl)).toBe(true);
        expect(sanitizeSsrImageUrl(badUrl)).toBe('https://pogoevents.app/logo-banner.jpg');
      }
    });
  });

  describe('BE-005: Rate limiter uses req.ip & isolates distinct scopes', () => {
    it('blocks spoofed X-Forwarded-For bypass and prevents cross-route bucket collision', () => {
      const limiterA = rateLimit(60_000, 2, 'test:scope-a');
      const limiterB = rateLimit(60_000, 2, 'test:scope-b');

      const invoke = (mw: ReturnType<typeof rateLimit>, xff: string): number => {
        let status = 200;
        const req = {
          ip: '198.51.100.10',
          baseUrl: '/api',
          path: '/shared',
          headers: { 'x-forwarded-for': xff },
          socket: { remoteAddress: '198.51.100.10' },
        } as any;
        const res = {
          status(code: number) {
            status = code;
            return { json: () => {} };
          },
        } as any;
        mw(req, res, () => {});
        return status;
      };

      // Varying spoofed leftmost XFF must NOT bypass limit for same req.ip
      expect(invoke(limiterA, '1.1.1.1, 198.51.100.10')).toBe(200);
      expect(invoke(limiterA, '2.2.2.2, 198.51.100.10')).toBe(200);
      expect(invoke(limiterA, '3.3.3.3, 198.51.100.10')).toBe(429);

      // Distinct scope B with same baseUrl & req.ip must NOT collide with exhausted scope A
      expect(invoke(limiterB, '3.3.3.3, 198.51.100.10')).toBe(200);
    });

    it('resolves CF-Connecting-IP only when verified via CF_ORIGIN_SECRET or TRUST_CLOUDFLARE_PROXY', () => {
      delete process.env.CF_ORIGIN_SECRET;
      delete process.env.TRUST_CLOUDFLARE_PROXY;

      const makeReq = (headers: Record<string, string>) => ({
        ip: '198.51.100.10',
        headers,
        socket: { remoteAddress: '198.51.100.10' },
      }) as any;

      // Default: spoofed cf-connecting-ip is ignored
      expect(resolveClientIp(makeReq({ 'cf-connecting-ip': '203.0.113.7', 'cf-ray': 'abc123-SIN' }))).toBe('198.51.100.10');

      // With CF_ORIGIN_SECRET: only matching secret trusts cf-connecting-ip
      process.env.CF_ORIGIN_SECRET = 'super-secret-cf-header-value';
      expect(resolveClientIp(makeReq({ 'cf-connecting-ip': '203.0.113.7', 'x-cf-origin-secret': 'wrong' }))).toBe('198.51.100.10');
      expect(resolveClientIp(makeReq({ 'cf-connecting-ip': '203.0.113.7', 'x-cf-origin-secret': 'super-secret-cf-header-value' }))).toBe('203.0.113.7');
      // Invalid IP string is rejected even with valid secret
      expect(resolveClientIp(makeReq({ 'cf-connecting-ip': 'not-an-ip', 'x-cf-origin-secret': 'super-secret-cf-header-value' }))).toBe('198.51.100.10');

      // With TRUST_CLOUDFLARE_PROXY=true and no CF_ORIGIN_SECRET: requires cf-ray + valid IP
      delete process.env.CF_ORIGIN_SECRET;
      process.env.TRUST_CLOUDFLARE_PROXY = 'true';
      expect(resolveClientIp(makeReq({ 'cf-connecting-ip': '203.0.113.8' }))).toBe('198.51.100.10');
      expect(resolveClientIp(makeReq({ 'cf-connecting-ip': '203.0.113.8', 'cf-ray': '9f12a34-PRG' }))).toBe('203.0.113.8');
    });
  });

  describe('BE-011: Gemini fetch adds AbortSignal timeout & retries 429/503', () => {
    it('retries transient HTTP 503 with AbortSignal and succeeds on retry', async () => {
      let calls = 0;
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        calls++;
        expect(init?.signal).toBeDefined();
        if (calls === 1) {
          return new Response('overloaded', { status: 503, headers: { 'retry-after': '1' } });
        }
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        name: 'Test Event',
                        eventType: 'event',
                        heading: 'Event',
                        start: '2026-12-20T10:00:00',
                        end: '2026-12-22T20:00:00',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const res = await extractOfficialNewsEventWithGemini(
        {
          url: 'https://pokemongo.com/en/news/test-event',
          title: 'Test Event',
          htmlOrText: 'Event text',
          eventID: 'test-event',
        },
        { apiKey: 'fake-gemini-key' }
      );
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(res?.name).toBe('Test Event');
    });
  });

  describe('BE-021: writeFallbackSnapshots skips cleanly on Cloud Run (K_SERVICE)', () => {
    it('returns empty written list without touching filesystem when K_SERVICE is set', async () => {
      process.env.K_SERVICE = 'pogo-tracker-backend';
      const res = await writeFallbackSnapshots({ events: [] });
      expect(res.written).toEqual([]);
    });
  });
});
