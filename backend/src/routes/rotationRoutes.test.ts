import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import http from 'http';
import { createRotationRouter } from './rotationRoutes';
import { dataStore } from '../dataStore';

function buildTestServer() {
  const app = express();
  app.use(express.json());

  const requireAuth: express.RequestHandler = (req, res, next) => {
    if (req.headers.authorization === 'Bearer test-admin-token') {
      return next();
    }
    return res.status(401).json({ error: 'Unauthorized' });
  };

  const counts = new Map<string, number>();
  const rateLimit = (_windowMs: number, maxRequests: number): express.RequestHandler => {
    return (req, res, next) => {
      const key = `${req.path}:${maxRequests}`;
      const current = (counts.get(key) || 0) + 1;
      counts.set(key, current);
      if (current > maxRequests) {
        return res.status(429).json({ error: 'Too many requests' });
      }
      next();
    };
  };

  app.use('/api', createRotationRouter({ requireAuth, rateLimit }));
  return app;
}

async function requestJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  options?: { body?: any; headers?: Record<string, string> }
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {})
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Rotation Manager & Crowdsourcing API Routes', () => {
  const TEST_PREFIX = 'test_routes_';
  const cleanupKeys = async () => {
    for (const k of [
      'rotation_raids',
      'rotation_rocket',
      'rotation_eggs',
      'rotation_research',
      'rotation_reports',
      'rotation_monthly_schedule'
    ]) {
      await dataStore.delete(`${TEST_PREFIX}${k}`);
    }
  };
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    process.env.ROTATION_STORE_PREFIX = TEST_PREFIX;
    await cleanupKeys();

    const app = buildTestServer();
    await new Promise<void>(resolve => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await cleanupKeys();
    delete process.env.ROTATION_STORE_PREFIX;
  });

  it('rejects unauthenticated requests to admin rotation endpoints', async () => {
    const res = await requestJson(baseUrl, 'GET', '/api/admin/rotations/raids');
    expect(res.status).toBe(401);
  });

  it('supports Admin GET/PUT for raids, eggs, research, and rocket with auto-enrichment', async () => {
    const authHeaders = { Authorization: 'Bearer test-admin-token' };

    const putRaids = await requestJson(baseUrl, 'PUT', '/api/admin/rotations/raids', {
      headers: authHeaders,
      body: { raids: [{ name: 'Necrozma', tier: '5', canBeShiny: true }] }
    });
    expect(putRaids.status).toBe(200);
    expect(putRaids.data.raids[0].maxCp).toBe(2104);

    const getRaids = await requestJson(baseUrl, 'GET', '/api/admin/rotations/raids', {
      headers: authHeaders
    });
    expect(getRaids.status).toBe(200);
    expect(getRaids.data.total).toBe(1);

    const putEggs = await requestJson(baseUrl, 'PUT', '/api/admin/rotations/eggs', {
      headers: authHeaders,
      body: {
        eggs: [
          { name: 'Larvitar', eggType: '12 km', canBeShiny: true },
          { name: 'Pichu', eggType: '1 km', canBeShiny: true }
        ]
      }
    });
    expect(putEggs.status).toBe(200);
    expect(putEggs.data.eggs[0].distance).toBe('1 km');

    const putResearch = await requestJson(baseUrl, 'PUT', '/api/admin/rotations/research', {
      headers: authHeaders,
      body: {
        research: [{ text: 'Win 3 Raids', rewards: [{ name: 'Beldum', canBeShiny: true }] }]
      }
    });
    expect(putResearch.status).toBe(200);
    expect(putResearch.data.research[0].task.cs).toContain('Vyhraj 3 Raidy');

    const getRocket = await requestJson(baseUrl, 'GET', '/api/admin/rotations/rocket', {
      headers: authHeaders
    });
    expect(getRocket.status).toBe(200);
    expect(getRocket.data.rocket.giovanni.name).toBe('Giovanni');
  });

  it('allows public crowdsourced reports with validation + rate limit and admin approve/reject', async () => {
    const authHeaders = { Authorization: 'Bearer test-admin-token' };

    // Invalid report rejected
    const bad = await requestJson(baseUrl, 'POST', '/api/rotations/report', {
      body: { category: 'unknown', summary: 'x' }
    });
    expect(bad.status).toBe(400);

    // Valid report submitted
    const created = await requestJson(baseUrl, 'POST', '/api/rotations/report', {
      body: {
        category: 'rocket',
        summary: 'Cliff now leads with Shadow Gible',
        trainerName: 'TrainerCZ'
      }
    });
    expect(created.status).toBe(201);
    const reportId = created.data.report.id;

    // Admin lists reports
    const listed = await requestJson(baseUrl, 'GET', '/api/admin/rotations/reports', {
      headers: authHeaders
    });
    expect(listed.status).toBe(200);
    expect(listed.data.reports.some((r: any) => r.id === reportId)).toBe(true);

    // Admin approves report
    const approved = await requestJson(
      baseUrl,
      'POST',
      `/api/admin/rotations/reports/${reportId}/approve`,
      { headers: authHeaders, body: { reviewNote: 'Confirmed!' } }
    );
    expect(approved.status).toBe(200);
    expect(approved.data.report.status).toBe('approved');

    // Admin rejects report
    const rejected = await requestJson(
      baseUrl,
      'POST',
      `/api/admin/rotations/reports/${reportId}/reject`,
      { headers: authHeaders, body: { reviewNote: 'Superseded' } }
    );
    expect(rejected.status).toBe(200);
    expect(rejected.data.report.status).toBe('rejected');

    // Rate limit enforcement (10 req / 15 min)
    for (let i = 0; i < 8; i++) {
      await requestJson(baseUrl, 'POST', '/api/rotations/report', {
        body: { category: 'eggs', summary: `Test egg report #${i}` }
      });
    }
    const throttled = await requestJson(baseUrl, 'POST', '/api/rotations/report', {
      body: { category: 'eggs', summary: 'Should be rate limited' }
    });
    expect(throttled.status).toBe(429);
  });

  it('supports Admin GET/PUT/POST-parse for monthly-schedule with auth and validation', async () => {
    const authHeaders = { Authorization: 'Bearer test-admin-token' };

    const unauth = await requestJson(baseUrl, 'GET', '/api/admin/rotations/monthly-schedule');
    expect(unauth.status).toBe(401);

    const initial = await requestJson(baseUrl, 'GET', '/api/admin/rotations/monthly-schedule', {
      headers: authHeaders
    });
    expect(initial.status).toBe(200);
    expect(initial.data.success).toBe(true);
    expect(Array.isArray(initial.data.schedule.spotlightHours)).toBe(true);

    const parsed = await requestJson(baseUrl, 'POST', '/api/admin/rotations/monthly-schedule/parse', {
      headers: authHeaders,
      body: {
        text: `December 2026\nSpotlight Hours\n- Dec 1: Swinub (2x Catch Stardust)\nRaid Hours\n- Dec 2: Necrozma\nMax Mondays\n- Dec 7: Dynamax Corphish\n5-Star Raids\n- Dec 1 - Dec 8: Necrozma`
      }
    });
    expect(parsed.status).toBe(200);
    expect(parsed.data.success).toBe(true);
    expect(parsed.data.schedule.spotlightHours[0].pokemon).toBe('Swinub');

    const saved = await requestJson(baseUrl, 'PUT', '/api/admin/rotations/monthly-schedule', {
      headers: authHeaders,
      body: { schedule: parsed.data.schedule }
    });
    expect(saved.status).toBe(200);
    expect(saved.data.success).toBe(true);
    expect(saved.data.synthesizedCount).toBe(4);

    const badPut = await requestJson(baseUrl, 'PUT', '/api/admin/rotations/monthly-schedule', {
      headers: authHeaders,
      body: { invalid: true }
    });
    expect(badPut.status).toBe(400);

    const badParse = await requestJson(baseUrl, 'POST', '/api/admin/rotations/monthly-schedule/parse', {
      headers: authHeaders,
      body: { text: '' }
    });
    expect(badParse.status).toBe(400);
  });
});
