import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { apiFetch, CLOUD_RUN_BACKEND_URL } from './config';

describe('apiFetch (default module config)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns response when primary endpoint succeeds', async () => {
    const mockSuccessResponse = new Response(JSON.stringify([{ name: 'Rayquaza' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

    global.fetch = vi.fn().mockResolvedValue(mockSuccessResponse);

    const res = await apiFetch('/api/raids');
    expect(res.ok).toBe(true);
    const data = await res.json();
    expect(data[0].name).toBe('Rayquaza');
  });

  it('falls back to Cloud Run when primary endpoint throws network error', async () => {
    const mockCloudRunResponse = new Response(JSON.stringify([{ name: 'Mewtwo' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('localhost:4000')) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      if (url.includes(CLOUD_RUN_BACKEND_URL)) {
        return Promise.resolve(mockCloudRunResponse);
      }
      return Promise.reject(new Error('Unknown url'));
    });

    const res = await apiFetch('/api/raids');
    expect(res.ok).toBe(true);
    const data = await res.json();
    expect(data[0].name).toBe('Mewtwo');
  });

  it('falls back to self-hosted /fallback/*.json (never ScrapedDuck CDN) when primary and Cloud Run fail', async () => {
    const mockFallbackResponse = new Response(JSON.stringify([{ name: 'Groudon' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

    const calledUrls: string[] = [];
    global.fetch = vi.fn().mockImplementation((url: string) => {
      calledUrls.push(String(url));
      if (String(url).startsWith('/fallback/raids.json')) {
        return Promise.resolve(mockFallbackResponse);
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    });

    const res = await apiFetch('/api/raids');
    expect(res.ok).toBe(true);
    const data = await res.json();
    expect(data[0].name).toBe('Groudon');
    expect(calledUrls.some((u) => /jsdelivr|scrapedduck/i.test(u))).toBe(false);
  });

  it('throws network error when all endpoints fail', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiFetch('/api/raids')).rejects.toThrow('Failed to fetch');
  });
});

describe('isLocalBackendTarget', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('returns true for localhost backend URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'http://localhost:4000');
    vi.resetModules();
    const mod = await import('./config');
    expect(mod.isLocalBackendTarget()).toBe(true);
  });

  it('returns true for 127.0.0.1 backend URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'http://127.0.0.1:4000');
    vi.resetModules();
    const mod = await import('./config');
    expect(mod.isLocalBackendTarget()).toBe(true);
  });

  it('returns false for Cloud Run production backend URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', CLOUD_RUN_BACKEND_URL);
    vi.resetModules();
    const mod = await import('./config');
    expect(mod.isLocalBackendTarget()).toBe(false);
  });
});

describe('apiFetch localhost fallback safety', () => {
  const originalFetch = global.fetch;

  async function loadLocalhostConfig() {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'http://localhost:4000');
    vi.resetModules();
    return import('./config');
  }

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([400, 401, 403])(
    'returns %i from localhost primary immediately without calling Cloud Run',
    async (status) => {
      const { apiFetch: localApiFetch } = await loadLocalhostConfig();
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: `HTTP ${status}` }), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      global.fetch = fetchMock;

      const res = await localApiFetch('/api/contests/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username: 'admin', password: 'wrong' }),
      });

      expect(res.status).toBe(status);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests/admin/login');
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes(CLOUD_RUN_BACKEND_URL))).toBe(false);
    }
  );

  it.each(['POST', 'PUT', 'DELETE'] as const)(
    '%s network failure on localhost NEVER calls Cloud Run and rethrows',
    async (method) => {
      const { apiFetch: localApiFetch } = await loadLocalhostConfig();
      const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
      global.fetch = fetchMock;

      await expect(
        localApiFetch('/api/contests/entries', {
          method,
          body: JSON.stringify({ trainerName: 'Ash' }),
        })
      ).rejects.toThrow('Failed to fetch');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests/entries');
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes(CLOUD_RUN_BACKEND_URL))).toBe(false);
    }
  );

  it.each(['POST', 'PUT', 'DELETE'] as const)(
    '%s 500 error on localhost NEVER calls Cloud Run and returns 500',
    async (method) => {
      const { apiFetch: localApiFetch } = await loadLocalhostConfig();
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Internal Server Error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      global.fetch = fetchMock;

      const res = await localApiFetch('/api/contests/entries', {
        method,
        body: JSON.stringify({ trainerName: 'Ash' }),
      });

      expect(res.status).toBe(500);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests/entries');
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes(CLOUD_RUN_BACKEND_URL))).toBe(false);
    }
  );

  it('GET /api/contests/admin/state network failure on localhost NEVER calls Cloud Run', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Connection refused'));
    global.fetch = fetchMock;

    await expect(
      localApiFetch('/api/contests/admin/state', {
        headers: { Authorization: 'Bearer tok' },
      })
    ).rejects.toThrow('Connection refused');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests/admin/state');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(CLOUD_RUN_BACKEND_URL))).toBe(false);
  });

  it('GET /api/contests/admin/state 500 on localhost NEVER calls Cloud Run', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Server error' }), { status: 500 })
    );
    global.fetch = fetchMock;

    const res = await localApiFetch('/api/contests/admin/state', {
      headers: { Authorization: 'Bearer tok' },
    });

    expect(res.status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests/admin/state');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(CLOUD_RUN_BACKEND_URL))).toBe(false);
  });

  it('GET /api/contests on localhost 503 DOES fall back to Cloud Run', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('http://localhost:4000')) {
        return Promise.resolve(new Response('Service Unavailable', { status: 503 }));
      }
      if (url.startsWith(CLOUD_RUN_BACKEND_URL)) {
        return Promise.resolve(
          new Response(JSON.stringify({ contests: [{ id: 'prod-1' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    global.fetch = fetchMock;

    const res = await localApiFetch('/api/contests');
    expect(res.ok).toBe(true);
    const data = await res.json();
    expect(data.contests[0].id).toBe('prod-1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests');
    expect(String(fetchMock.mock.calls[1][0])).toBe(`${CLOUD_RUN_BACKEND_URL}/api/contests`);
  });

  it('GET /api/contests on localhost network error DOES fall back to Cloud Run', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('http://localhost:4000')) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      if (url.startsWith(CLOUD_RUN_BACKEND_URL)) {
        return Promise.resolve(
          new Response(JSON.stringify({ contests: [{ id: 'prod-2' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    global.fetch = fetchMock;

    const res = await localApiFetch('/api/contests');
    expect(res.ok).toBe(true);
    const data = await res.json();
    expect(data.contests[0].id).toBe('prod-2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests');
    expect(String(fetchMock.mock.calls[1][0])).toBe(`${CLOUD_RUN_BACKEND_URL}/api/contests`);
  });

  it('GET /api/contests 404 on localhost does NOT fall back to Cloud Run', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 })
    );
    global.fetch = fetchMock;

    const res = await localApiFetch('/api/contests');
    expect(res.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://localhost:4000/api/contests');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(CLOUD_RUN_BACKEND_URL))).toBe(false);
  });

  it('aborts a stalled primary request after timeoutMs and falls back to Cloud Run', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith('http://localhost:4000')) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason || new Error('Aborted'));
          });
        });
      }
      if (url.startsWith(CLOUD_RUN_BACKEND_URL)) {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    global.fetch = fetchMock;

    const res = await localApiFetch('/api/contests', { timeoutMs: 25 });
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toBe(`${CLOUD_RUN_BACKEND_URL}/api/contests`);
  });

  it('respects caller AbortController signal and does NOT fall back when caller aborts', async () => {
    const { apiFetch: localApiFetch } = await loadLocalhostConfig();
    const callerController = new AbortController();
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        if (init?.signal?.aborted) {
          reject(new Error('Caller aborted'));
          return;
        }
        init?.signal?.addEventListener('abort', () => {
          reject(new Error('Caller aborted'));
        });
      });
    });
    global.fetch = fetchMock;

    const promise = localApiFetch('/api/contests', {
      signal: callerController.signal,
      timeoutMs: 5000,
    });
    callerController.abort();

    await expect(promise).rejects.toThrow('Caller aborted');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
