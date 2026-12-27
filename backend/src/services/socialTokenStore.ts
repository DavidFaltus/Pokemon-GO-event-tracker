import crypto from 'crypto';
import { dataStore, withResourceLock } from '../dataStore';
import type { SocialChannelKey } from '../types/social';

const TOKEN_STORE_KEY = 'social_oauth_tokens';
const TOKEN_LOCK_KEY = 'social_oauth_tokens';
const META_GRAPH_BASE = 'https://graph.facebook.com/v21.0';

export interface StoredChannelToken {
  channel: SocialChannelKey;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string | null;
  accountId?: string | null;
  username?: string | null;
  scopes?: string[];
  updatedAt: string;
}

interface SignedOAuthStatePayload {
  ch: SocialChannelKey;
  cv?: string;
  exp: number;
}

function readEnv(name: string): string {
  return (process.env[name] || '').trim();
}

function getOAuthStateSecret(): string {
  return (
    readEnv('SOCIAL_WORKER_SECRET') ||
    readEnv('CRON_SECRET') ||
    readEnv('ADMIN_PASSWORD') ||
    'pogo-social-oauth-fallback-key'
  );
}

/**
 * Stateless HMAC-SHA256 signed OAuth state token so Cloud Run multi-instance
 * routing or cold starts NEVER drop OAuth PKCE code_verifiers.
 */
export function signOAuthState(payload: SignedOAuthStatePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(token: string): SignedOAuthStatePayload | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedOAuthStatePayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function loadAllStoredTokens(): Promise<Partial<Record<SocialChannelKey, StoredChannelToken>>> {
  const raw = await dataStore.get<Partial<Record<SocialChannelKey, StoredChannelToken>>>(
    TOKEN_STORE_KEY,
    { defaultValue: {} }
  );
  return raw && typeof raw === 'object' ? raw : {};
}

export async function saveStoredChannelToken(token: StoredChannelToken): Promise<void> {
  await withResourceLock(TOKEN_LOCK_KEY, async () => {
    const all = await loadAllStoredTokens();
    all[token.channel] = token;
    await dataStore.set(TOKEN_STORE_KEY, all);
  });
}

export async function getStoredChannelToken(
  channel: SocialChannelKey
): Promise<StoredChannelToken | null> {
  const all = await loadAllStoredTokens();
  return all[channel] || null;
}

/**
 * Resolves X OAuth 2.0 Client ID + Secret from env (supports X_EN_ID / X_EN_CLIENT_ID and X_EN_KEY / X_EN_CLIENT_SECRET).
 */
export function getXClientAppConfig(channel: 'x_en' | 'x_ja'): {
  clientId: string;
  clientSecret: string;
} {
  const prefix = channel === 'x_ja' ? 'X_JA' : 'X_EN';
  return {
    clientId: readEnv(`${prefix}_CLIENT_ID`) || readEnv(`${prefix}_ID`),
    clientSecret: readEnv(`${prefix}_CLIENT_SECRET`) || readEnv(`${prefix}_KEY`),
  };
}

export function getMetaAppConfig(): { appId: string; appSecret: string } {
  return {
    appId: readEnv('META_APP_ID') || readEnv('INSTAGRAM_ID'),
    appSecret: readEnv('META_APP_SECRET') || readEnv('INSTAGRAM_KEY'),
  };
}

export function getTikTokAppConfig(): { clientKey: string; clientSecret: string } {
  return {
    clientKey: readEnv('TIKTOK_CLIENT_KEY') || readEnv('TIKTOK_KEY') || readEnv('TIKTOK_ID'),
    clientSecret: readEnv('TIKTOK_CLIENT_SECRET') || readEnv('TIKTOK_SECRET'),
  };
}

/**
 * Reads the best available X OAuth 2.0 access token + refresh token for a channel
 * (stored GCS token takes precedence over static env vars so rotated tokens are preserved).
 */
export async function resolveXTokens(channel: 'x_en' | 'x_ja'): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number | null;
}> {
  const stored = await getStoredChannelToken(channel);
  const prefix = channel === 'x_ja' ? 'X_JA' : 'X_EN';

  const envAccess =
    readEnv(`${prefix}_OAUTH2_TOKEN`) ||
    readEnv(`${prefix}_ACCESS_TOKEN`) ||
    readEnv(`${prefix}_ACCES_TOKEN`);
  const envRefresh = readEnv(`${prefix}_REFRESH_TOKEN`);

  const accessToken = stored?.accessToken || envAccess;
  const refreshToken = stored?.refreshToken || envRefresh;
  const expiresAtMs = stored?.expiresAt ? Date.parse(stored.expiresAt) : null;

  return {
    accessToken,
    refreshToken,
    expiresAtMs: expiresAtMs && !Number.isNaN(expiresAtMs) ? expiresAtMs : null,
  };
}

/**
 * Refreshes an X OAuth 2.0 token using `refresh_token` and atomically persists
 * the newly rotated `access_token` + `refresh_token` into GCS `dataStore`.
 */
export async function refreshXOAuth2Token(
  channel: 'x_en' | 'x_ja'
): Promise<{ accessToken: string; username?: string | null } | null> {
  return withResourceLock(`${TOKEN_LOCK_KEY}:${channel}`, async () => {
    const { clientId, clientSecret } = getXClientAppConfig(channel);
    const { refreshToken } = await resolveXTokens(channel);

    if (!clientId || !refreshToken) {
      return null;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    });
    if (clientSecret) {
      headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
    }

    const res = await fetch('https://api.x.com/2/oauth2/token', {
      method: 'POST',
      headers,
      body: params.toString(),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.access_token) {
      console.warn(
        `[SocialToken] X OAuth2 refresh failed for ${channel} (${res.status}):`,
        data?.error_description || data?.error || 'unknown'
      );
      return null;
    }

    const expiresInSec = Number(data.expires_in) || 7200;
    const expiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();

    // Fetch @username for admin clarity
    let accountId: string | null = null;
    let username: string | null = null;
    try {
      const meRes = await fetch('https://api.x.com/2/users/me', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      const meData: any = await meRes.json().catch(() => ({}));
      if (meRes.ok && meData?.data) {
        accountId = String(meData.data.id || '');
        username = String(meData.data.username || '');
      }
    } catch {}

    await saveStoredChannelToken({
      channel,
      accessToken: String(data.access_token),
      refreshToken: String(data.refresh_token || refreshToken),
      expiresAt,
      accountId,
      username,
      scopes: typeof data.scope === 'string' ? data.scope.split(/\s+/) : undefined,
      updatedAt: new Date().toISOString(),
    });

    console.log(
      `[SocialToken] Refreshed X OAuth2 token for ${channel} (@${username || 'unknown'}, expires=${expiresAt})`
    );
    return { accessToken: String(data.access_token), username };
  });
}

/**
 * Returns a fresh, valid X OAuth 2.0 access token, auto-refreshing if near expiry.
 */
export async function getValidXOAuth2AccessToken(
  channel: 'x_en' | 'x_ja',
  forceRefresh = false
): Promise<string> {
  const { accessToken, refreshToken, expiresAtMs } = await resolveXTokens(channel);
  const nearExpiry = expiresAtMs !== null && expiresAtMs - Date.now() < 5 * 60 * 1000;

  if ((forceRefresh || !accessToken || nearExpiry) && refreshToken) {
    const refreshed = await refreshXOAuth2Token(channel);
    if (refreshed?.accessToken) {
      return refreshed.accessToken;
    }
  }
  return accessToken;
}

/**
 * Exchanges a short-lived Meta User Access Token for a 60-day Long-Lived Token,
 * auto-discovers `instagram_business_account.id`, and persists both in GCS `dataStore`.
 */
export async function exchangeAndStoreMetaToken(
  rawToken: string
): Promise<{
  success: boolean;
  igUserId?: string;
  username?: string;
  expiresAt?: string | null;
  error?: string;
}> {
  const token = rawToken.trim();
  if (!token) return { success: false, error: 'Missing Meta access token' };

  const { appId, appSecret } = getMetaAppConfig();
  let finalToken = token;
  let expiresAt: string | null = null;

  // Support Instagram Login tokens (IGAA...) directly via graph.instagram.com
  if (token.startsWith('IGAA') || token.startsWith('IGQ')) {
    const igMeRes = await fetch(
      `https://graph.instagram.com/v21.0/me?fields=id,user_id,username,account_type&access_token=${encodeURIComponent(token)}`
    );
    const igMe: any = await igMeRes.json().catch(() => ({}));
    if (!igMeRes.ok || !(igMe?.user_id || igMe?.id)) {
      return {
        success: false,
        error: `Instagram Login token validation failed: ${igMe?.error?.message || igMeRes.status}`,
      };
    }
    const igUserId = String(igMe.user_id || igMe.id);
    const username = igMe.username ? String(igMe.username) : undefined;
    await saveStoredChannelToken({
      channel: 'instagram_en',
      accessToken: token,
      expiresAt: null,
      accountId: igUserId,
      username: username || null,
      updatedAt: new Date().toISOString(),
    });
    return { success: true, igUserId, username, expiresAt: null };
  }

  // Attempt exchange for 60-day long-lived token if App ID + Secret are available
  if (appId && appSecret) {
    try {
      const exUrl =
        `${META_GRAPH_BASE}/oauth/access_token?grant_type=fb_exchange_token` +
        `&client_id=${encodeURIComponent(appId)}` +
        `&client_secret=${encodeURIComponent(appSecret)}` +
        `&fb_exchange_token=${encodeURIComponent(token)}`;
      const exRes = await fetch(exUrl);
      const exData: any = await exRes.json().catch(() => ({}));
      if (exRes.ok && exData?.access_token) {
        finalToken = String(exData.access_token);
        if (exData.expires_in) {
          expiresAt = new Date(Date.now() + Number(exData.expires_in) * 1000).toISOString();
        }
      }
    } catch {}
  }

  // Discover connected Instagram Business/Creator Account ID via /me/accounts (and /me/businesses fallback)
  let igUserId = readEnv('META_IG_USER_ID');
  let username: string | undefined;

  const accRes = await fetch(
    `${META_GRAPH_BASE}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username},connected_instagram_account{id,username}&access_token=${encodeURIComponent(finalToken)}`
  );
  const accData: any = await accRes.json().catch(() => ({}));
  if (!accRes.ok) {
    return {
      success: false,
      error: `Meta token validation failed: ${accData?.error?.message || accRes.status}`,
    };
  }

  const pages = Array.isArray(accData?.data) ? accData.data : [];
  for (const page of pages) {
    const igAcc = page?.instagram_business_account || page?.connected_instagram_account;
    if (igAcc?.id) {
      igUserId = String(igAcc.id);
      username = igAcc.username ? String(igAcc.username) : undefined;
      break;
    }
  }

  // Fallback for Business Portfolio-owned Pages (requires `business_management` scope)
  if (!igUserId) {
    try {
      const bizRes = await fetch(
        `${META_GRAPH_BASE}/me/businesses?fields=id,name,owned_pages{id,name,instagram_business_account{id,username},connected_instagram_account{id,username}},client_pages{id,name,instagram_business_account{id,username},connected_instagram_account{id,username}}&access_token=${encodeURIComponent(finalToken)}`
      );
      const bizData: any = await bizRes.json().catch(() => ({}));
      const businesses = Array.isArray(bizData?.data) ? bizData.data : [];
      for (const biz of businesses) {
        const bizPages = [
          ...(Array.isArray(biz?.owned_pages?.data) ? biz.owned_pages.data : []),
          ...(Array.isArray(biz?.client_pages?.data) ? biz.client_pages.data : []),
        ];
        for (const page of bizPages) {
          const igAcc = page?.instagram_business_account || page?.connected_instagram_account;
          if (igAcc?.id) {
            igUserId = String(igAcc.id);
            username = igAcc.username ? String(igAcc.username) : undefined;
            break;
          }
        }
        if (igUserId) break;
      }
    } catch {}
  }

  // Fallback 2: extract target IG Business Account ID directly from Meta debug_token granular_scopes
  if (!igUserId && appId && appSecret) {
    try {
      const dbgRes = await fetch(
        `${META_GRAPH_BASE}/debug_token?input_token=${encodeURIComponent(finalToken)}&access_token=${encodeURIComponent(`${appId}|${appSecret}`)}`
      );
      const dbgData: any = await dbgRes.json().catch(() => ({}));
      const granular = Array.isArray(dbgData?.data?.granular_scopes)
        ? dbgData.data.granular_scopes
        : [];
      const igScope = granular.find(
        (s: any) =>
          (s?.scope === 'instagram_content_publish' || s?.scope === 'instagram_basic') &&
          Array.isArray(s?.target_ids) &&
          s.target_ids.length > 0
      );
      if (igScope?.target_ids?.[0]) {
        const candidateId = String(igScope.target_ids[0]);
        const igRes = await fetch(
          `${META_GRAPH_BASE}/${encodeURIComponent(candidateId)}?fields=id,username,name&access_token=${encodeURIComponent(finalToken)}`
        );
        const igData: any = await igRes.json().catch(() => ({}));
        if (igRes.ok && igData?.id) {
          igUserId = String(igData.id);
          username = igData.username ? String(igData.username) : undefined;
        }
      }
    } catch {}
  }

  if (!igUserId) {
    const pageSummary =
      pages.length > 0
        ? `Found ${pages.length} Facebook Page(s) (${pages.map((p: any) => p.name).join(', ')}), none had a linked IG Business/Creator account.`
        : 'Meta returned 0 Facebook Pages for this token. Add the "business_management" permission in Graph API Explorer and select your Page + IG account in the consent dialog.';
    return {
      success: false,
      error: `Token is valid, but no linked Instagram Business/Creator account was found. ${pageSummary}`,
    };
  }

  await saveStoredChannelToken({
    channel: 'instagram_en',
    accessToken: finalToken,
    expiresAt,
    accountId: igUserId,
    username: username || null,
    updatedAt: new Date().toISOString(),
  });

  return { success: true, igUserId, username, expiresAt };
}

export async function resolveInstagramCredentials(): Promise<{
  accessToken: string;
  igUserId: string;
  username?: string | null;
}> {
  const stored = await getStoredChannelToken('instagram_en');
  return {
    accessToken: stored?.accessToken || readEnv('META_IG_ACCESS_TOKEN'),
    igUserId: stored?.accountId || readEnv('META_IG_USER_ID'),
    username: stored?.username || null,
  };
}

export async function resolveTikTokAccessToken(): Promise<string> {
  const stored = await getStoredChannelToken('tiktok_en');
  const { clientKey, clientSecret } = getTikTokAppConfig();
  const nearExpiry =
    stored?.expiresAt && Date.parse(stored.expiresAt) - Date.now() < 10 * 60 * 1000;

  if (nearExpiry && stored?.refreshToken && clientKey && clientSecret) {
    try {
      const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
          refresh_token: stored.refreshToken,
        }).toString(),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        await saveStoredChannelToken({
          channel: 'tiktok_en',
          accessToken: String(data.access_token),
          refreshToken: String(data.refresh_token || stored.refreshToken),
          expiresAt: data.expires_in
            ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
            : null,
          accountId: data.open_id || stored.accountId || null,
          username: stored.username || null,
          updatedAt: new Date().toISOString(),
        });
        return String(data.access_token);
      }
    } catch {}
  }

  return stored?.accessToken || readEnv('TIKTOK_EN_ACCESS_TOKEN');
}

/**
 * Generates an official OAuth 2.0 authorization URL for 1-click connection from /admin.
 * Uses stateless HMAC-signed state so Cloud Run scaling never breaks callbacks.
 */
export function buildOAuthStartUrl(
  channel: SocialChannelKey,
  callbackBaseUrl: string
): { url: string; callbackUrl: string } | { error: string } {
  const cleanBase = callbackBaseUrl.replace(/\/+$/, '');
  const callbackUrl = `${cleanBase}/api/admin/social/oauth/${channel}/callback`;
  const exp = Date.now() + 20 * 60 * 1000; // 20 min window

  if (channel === 'instagram_en') {
    const { appId } = getMetaAppConfig();
    if (!appId) return { error: 'Missing INSTAGRAM_ID / META_APP_ID on backend' };
    const state = signOAuthState({ ch: channel, exp });
    const scopes = [
      'pages_show_list',
      'pages_read_engagement',
      'business_management',
      'instagram_basic',
      'instagram_content_publish',
    ].join(',');
    const url =
      `https://www.facebook.com/v21.0/dialog/oauth?client_id=${encodeURIComponent(appId)}` +
      `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&response_type=code&state=${encodeURIComponent(state)}`;
    return { url, callbackUrl };
  }

  if (channel === 'x_en' || channel === 'x_ja') {
    const { clientId } = getXClientAppConfig(channel);
    if (!clientId) return { error: `Missing ${channel === 'x_ja' ? 'X_JA_ID' : 'X_EN_ID'} on backend` };
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const state = signOAuthState({ ch: channel, cv: codeVerifier, exp });
    const scopes = 'tweet.read tweet.write users.read media.write offline.access';
    const url =
      `https://x.com/i/oauth2/authorize?response_type=code` +
      `&client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&state=${encodeURIComponent(state)}` +
      `&code_challenge=${encodeURIComponent(codeChallenge)}` +
      `&code_challenge_method=S256`;
    return { url, callbackUrl };
  }

  // tiktok_en — request user.info.basic + video.upload (works without Direct Post audit; add video.publish only if enabled)
  const { clientKey } = getTikTokAppConfig();
  if (!clientKey) return { error: 'Missing TIKTOK_KEY / TIKTOK_CLIENT_KEY on backend' };
  const state = signOAuthState({ ch: channel, exp });
  const ttScopes =
    readEnv('TIKTOK_ENABLE_PUBLISH_SCOPE') === 'true'
      ? 'user.info.basic,video.upload,video.publish'
      : 'user.info.basic,video.upload';
  const url =
    `https://www.tiktok.com/v2/auth/authorize/?client_key=${encodeURIComponent(clientKey)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent(ttScopes)}` +
    `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
    `&state=${encodeURIComponent(state)}`;
  return { url, callbackUrl };
}

/**
 * Handles OAuth callback code exchange and stores the long-lived / refreshable token.
 */
export async function completeOAuthCallback(
  channel: SocialChannelKey,
  code: string,
  state: string,
  callbackBaseUrl: string
): Promise<{ success: boolean; username?: string; accountId?: string; error?: string }> {
  const pending = verifyOAuthState(state);
  if (!pending || pending.ch !== channel) {
    return { success: false, error: 'Invalid or expired OAuth state parameter. Please start again from /admin.' };
  }

  const cleanBase = callbackBaseUrl.replace(/\/+$/, '');
  const callbackUrl = `${cleanBase}/api/admin/social/oauth/${channel}/callback`;

  if (channel === 'instagram_en') {
    const { appId, appSecret } = getMetaAppConfig();
    if (!appId || !appSecret) return { success: false, error: 'Missing Meta App ID or App Secret' };
    const tokUrl =
      `${META_GRAPH_BASE}/oauth/access_token?client_id=${encodeURIComponent(appId)}` +
      `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
      `&client_secret=${encodeURIComponent(appSecret)}` +
      `&code=${encodeURIComponent(code)}`;
    const tokRes = await fetch(tokUrl);
    const tokData: any = await tokRes.json().catch(() => ({}));
    if (!tokRes.ok || !tokData?.access_token) {
      return { success: false, error: tokData?.error?.message || 'Meta OAuth code exchange failed' };
    }
    const stored = await exchangeAndStoreMetaToken(String(tokData.access_token));
    return {
      success: stored.success,
      username: stored.username,
      accountId: stored.igUserId,
      error: stored.error,
    };
  }

  if (channel === 'x_en' || channel === 'x_ja') {
    const { clientId, clientSecret } = getXClientAppConfig(channel);
    if (!clientId) return { success: false, error: 'Missing X Client ID' };
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (clientSecret) {
      headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
    }
    const res = await fetch('https://api.x.com/2/oauth2/token', {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: callbackUrl,
        code_verifier: pending.cv || '',
      }).toString(),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.access_token) {
      return { success: false, error: data?.error_description || data?.error || 'X OAuth exchange failed' };
    }

    let username = '';
    let accountId = '';
    const meRes = await fetch('https://api.x.com/2/users/me', {
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    const meData: any = await meRes.json().catch(() => ({}));
    if (meRes.ok && meData?.data) {
      username = String(meData.data.username || '');
      accountId = String(meData.data.id || '');
    }

    await saveStoredChannelToken({
      channel,
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
      expiresAt: data.expires_in
        ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
        : null,
      accountId,
      username,
      scopes: typeof data.scope === 'string' ? data.scope.split(/\s+/) : undefined,
      updatedAt: new Date().toISOString(),
    });
    return { success: true, username, accountId };
  }

  // tiktok_en
  const { clientKey, clientSecret } = getTikTokAppConfig();
  if (!clientKey || !clientSecret) return { success: false, error: 'Missing TikTok Client Key/Secret' };
  const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: callbackUrl,
    }).toString(),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    return { success: false, error: data?.error_description || data?.error || 'TikTok OAuth exchange failed' };
  }

  // Fetch creator display_name via user.info.basic so /admin shows the connected TikTok creator clearly
  let username: string | null = null;
  try {
    const infoRes = await fetch(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url',
      {
        headers: { Authorization: `Bearer ${data.access_token}` },
      }
    );
    const infoData: any = await infoRes.json().catch(() => ({}));
    const userObj = infoData?.data?.user;
    if (infoRes.ok && userObj?.display_name) {
      username = String(userObj.display_name);
    }
  } catch {}

  await saveStoredChannelToken({
    channel: 'tiktok_en',
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
    expiresAt: data.expires_in
      ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
      : null,
    accountId: data.open_id ? String(data.open_id) : null,
    username,
    updatedAt: new Date().toISOString(),
  });
  return { success: true, username: username || undefined, accountId: data.open_id };
}
