import crypto from 'crypto';
import { dataStore } from '../dataStore';
import {
  ALL_WAVE1_CHANNELS,
  CHANNEL_META,
  SocialAutomationConfig,
  SocialChannelCredentialsStatus,
  SocialChannelKey,
  SocialPostJob,
} from '../types/social';
import {
  getValidXOAuth2AccessToken,
  loadAllStoredTokens,
  resolveInstagramCredentials,
  resolveTikTokAccessToken,
} from './socialTokenStore';

export interface SocialPublishResult {
  success: boolean;
  dryRun?: boolean;
  remotePostId?: string;
  remotePostUrl?: string;
  error?: string;
}

const META_GRAPH_VERSION = 'v21.0';
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

interface XCredentials {
  oauth2Token: string;
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessSecret: string;
}

function readEnv(name: string): string {
  return (process.env[name] || '').trim();
}

function getXCredentials(channel: 'x_en' | 'x_ja', oauth2Override?: string): XCredentials {
  const prefix = channel === 'x_ja' ? 'X_JA' : 'X_EN';
  const envOauth2 =
    readEnv(`${prefix}_OAUTH2_TOKEN`) ||
    readEnv(`${prefix}_ACCESS_TOKEN`) ||
    readEnv(`${prefix}_ACCES_TOKEN`);
  return {
    oauth2Token: oauth2Override || envOauth2,
    apiKey: readEnv(`${prefix}_API_KEY`),
    apiSecret: readEnv(`${prefix}_API_SECRET`),
    accessToken: readEnv(`${prefix}_API_KEY`) ? readEnv(`${prefix}_ACCESS_TOKEN`) : '',
    accessSecret: readEnv(`${prefix}_ACCESS_SECRET`),
  };
}

function hasValidXCredentials(creds: XCredentials): boolean {
  return Boolean(
    creds.oauth2Token ||
      (creds.apiKey && creds.apiSecret && creds.accessToken && creds.accessSecret)
  );
}

export function getChannelCredentialsStatus(
  storedTokens: Partial<Record<SocialChannelKey, { accessToken?: string; accountId?: string | null; username?: string | null }>> = {}
): SocialChannelCredentialsStatus[] {
  return ALL_WAVE1_CHANNELS.map((channel) => {
    const meta = CHANNEL_META[channel];
    const missingEnvVars: string[] = [];
    const stored = storedTokens[channel];

    if (channel === 'instagram_en') {
      if (!(stored?.accessToken || readEnv('META_IG_ACCESS_TOKEN'))) missingEnvVars.push('META_IG_ACCESS_TOKEN');
      if (!(stored?.accountId || readEnv('META_IG_USER_ID'))) missingEnvVars.push('META_IG_USER_ID');
    } else if (channel === 'tiktok_en') {
      if (!(stored?.accessToken || readEnv('TIKTOK_EN_ACCESS_TOKEN'))) missingEnvVars.push('TIKTOK_EN_ACCESS_TOKEN');
    } else if (channel === 'x_en' || channel === 'x_ja') {
      const creds = getXCredentials(channel, stored?.accessToken);
      if (!hasValidXCredentials(creds)) {
        const prefix = channel === 'x_ja' ? 'X_JA' : 'X_EN';
        missingEnvVars.push(`${prefix}_OAUTH2_TOKEN / ${prefix}_ACCES_TOKEN`);
      }
    }

    return {
      channel,
      platform: meta.platform,
      lang: meta.lang,
      configured: missingEnvVars.length === 0,
      missingEnvVars,
    };
  });
}

export async function getChannelCredentialsStatusAsync(): Promise<
  Array<SocialChannelCredentialsStatus & { connectedUsername?: string | null; accountId?: string | null }>
> {
  const stored = await loadAllStoredTokens();
  return getChannelCredentialsStatus(stored).map((item) => ({
    ...item,
    connectedUsername: stored[item.channel]?.username || null,
    accountId: stored[item.channel]?.accountId || null,
  }));
}

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Generates an RFC 5849 OAuth 1.0a HMAC-SHA1 Authorization header for X API requests.
 */
export function buildOAuth1Header(
  method: string,
  url: string,
  creds: XCredentials,
  extraParams: Record<string, string> = {},
  nonceOverride?: string,
  timestampOverride?: string
): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: nonceOverride || crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: timestampOverride || String(Math.floor(Date.now() / 1000)),
    oauth_token: creds.accessToken,
    oauth_version: '1.0',
  };

  const parsed = new URL(url);
  const baseUrl = `${parsed.origin}${parsed.pathname}`;
  const allParams: [string, string][] = [];

  parsed.searchParams.forEach((v, k) => allParams.push([k, v]));
  for (const [k, v] of Object.entries(extraParams)) {
    allParams.push([k, v]);
  }
  for (const [k, v] of Object.entries(oauthParams)) {
    allParams.push([k, v]);
  }

  allParams.sort((a, b) => {
    const ka = rfc3986Encode(a[0]);
    const kb = rfc3986Encode(b[0]);
    if (ka !== kb) return ka < kb ? -1 : 1;
    const va = rfc3986Encode(a[1]);
    const vb = rfc3986Encode(b[1]);
    return va < vb ? -1 : va > vb ? 1 : 0;
  });

  const paramString = allParams
    .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(v)}`)
    .join('&');

  const signatureBase = [
    method.toUpperCase(),
    rfc3986Encode(baseUrl),
    rfc3986Encode(paramString),
  ].join('&');

  const signingKey = `${rfc3986Encode(creds.apiSecret)}&${rfc3986Encode(creds.accessSecret)}`;
  const signature = crypto
    .createHmac('sha1', signingKey)
    .update(signatureBase)
    .digest('base64');

  oauthParams.oauth_signature = signature;

  const headerParts = Object.keys(oauthParams)
    .sort()
    .map((k) => `${rfc3986Encode(k)}="${rfc3986Encode(oauthParams[k])}"`)
    .join(', ');

  return `OAuth ${headerParts}`;
}

async function waitForMetaContainerReady(
  creationId: string,
  accessToken: string,
  graphBase: string = META_GRAPH_BASE,
  maxWaitMs = 45_000
): Promise<void> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const url = `${graphBase}/${encodeURIComponent(creationId)}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url);
    const data: any = await res.json().catch(() => ({}));
    const code = String(data?.status_code || '').toUpperCase();
    if (code === 'FINISHED' || code === 'PUBLISHED') return;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new Error(`Meta container ${creationId} failed with status ${code}: ${data?.status || 'unknown'}`);
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
}

async function publishToInstagram(job: SocialPostJob): Promise<SocialPublishResult> {
  const { accessToken, igUserId } = await resolveInstagramCredentials();
  if (!accessToken || !igUserId) {
    return { success: false, error: 'Missing META_IG_ACCESS_TOKEN or META_IG_USER_ID' };
  }

  const graphBase =
    accessToken.startsWith('IGAA') || accessToken.startsWith('IGQ')
      ? `https://graph.instagram.com/${META_GRAPH_VERSION}`
      : META_GRAPH_BASE;

  const images = job.mediaUrls.filter((u) => /^https:\/\//i.test(u)).slice(0, 10);
  const videoUrl = job.videoUrl && /^https:\/\//i.test(job.videoUrl) ? job.videoUrl : null;

  if (images.length === 0 && !videoUrl) {
    return { success: false, error: 'Instagram job requires at least one public HTTPS mediaUrl or videoUrl' };
  }

  let containerId: string;

  if (images.length >= 2) {
    // Multi-slide Carousel
    const childIds: string[] = [];
    for (const imgUrl of images) {
      const childParams = new URLSearchParams({
        image_url: imgUrl,
        is_carousel_item: 'true',
        access_token: accessToken,
      });
      const childRes = await fetch(`${graphBase}/${encodeURIComponent(igUserId)}/media`, {
        method: 'POST',
        body: childParams,
      });
      const childData: any = await childRes.json().catch(() => ({}));
      if (!childRes.ok || !childData?.id) {
        return {
          success: false,
          error: `Instagram carousel child creation failed: ${childData?.error?.message || childRes.status}`,
        };
      }
      childIds.push(String(childData.id));
    }

    const parentParams = new URLSearchParams({
      media_type: 'CAROUSEL',
      children: childIds.join(','),
      caption: job.copyText,
      access_token: accessToken,
    });
    const parentRes = await fetch(`${graphBase}/${encodeURIComponent(igUserId)}/media`, {
      method: 'POST',
      body: parentParams,
    });
    const parentData: any = await parentRes.json().catch(() => ({}));
    if (!parentRes.ok || !parentData?.id) {
      return {
        success: false,
        error: `Instagram carousel parent creation failed: ${parentData?.error?.message || parentRes.status}`,
      };
    }
    containerId = String(parentData.id);
  } else if (images.length === 1) {
    const singleParams = new URLSearchParams({
      image_url: images[0],
      caption: job.copyText,
      access_token: accessToken,
    });
    const singleRes = await fetch(`${graphBase}/${encodeURIComponent(igUserId)}/media`, {
      method: 'POST',
      body: singleParams,
    });
    const singleData: any = await singleRes.json().catch(() => ({}));
    if (!singleRes.ok || !singleData?.id) {
      return {
        success: false,
        error: `Instagram media creation failed: ${singleData?.error?.message || singleRes.status}`,
      };
    }
    containerId = String(singleData.id);
  } else {
    // Reel publish
    const reelParams = new URLSearchParams({
      media_type: 'REELS',
      video_url: videoUrl!,
      caption: job.copyText,
      share_to_feed: 'true',
      access_token: accessToken,
    });
    const reelRes = await fetch(`${graphBase}/${encodeURIComponent(igUserId)}/media`, {
      method: 'POST',
      body: reelParams,
    });
    const reelData: any = await reelRes.json().catch(() => ({}));
    if (!reelRes.ok || !reelData?.id) {
      return {
        success: false,
        error: `Instagram Reel creation failed: ${reelData?.error?.message || reelRes.status}`,
      };
    }
    containerId = String(reelData.id);
  }

  await waitForMetaContainerReady(containerId, accessToken, graphBase);

  const pubParams = new URLSearchParams({
    creation_id: containerId,
    access_token: accessToken,
  });
  const pubRes = await fetch(`${graphBase}/${encodeURIComponent(igUserId)}/media_publish`, {
    method: 'POST',
    body: pubParams,
  });
  const pubData: any = await pubRes.json().catch(() => ({}));
  if (!pubRes.ok || !pubData?.id) {
    return {
      success: false,
      error: `Instagram media_publish failed: ${pubData?.error?.message || pubRes.status}`,
    };
  }

  return {
    success: true,
    remotePostId: String(pubData.id),
    remotePostUrl: `https://www.instagram.com/`,
  };
}

/**
 * Loads binary media bytes for TikTok/X upload.
 * If the URL points to our own `social-media/<jobId>/<filename>` GCS object (whether via
 * storage.googleapis.com or pogoevents.app/api/social-media), reads directly via authenticated
 * GCS SDK first to avoid 403 errors on Uniform Bucket-Level Access buckets.
 */
async function loadMediaBuffer(url: string): Promise<Buffer> {
  const internalMatch = url.match(/\/(?:pogo-appdata\/|api\/)?(social-media\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+)(?:\?|$)/);
  if (internalMatch && internalMatch[1]) {
    const gcsResult = await dataStore.downloadBinary(internalMatch[1]);
    if (gcsResult?.buffer && gcsResult.buffer.length > 0) {
      return gcsResult.buffer;
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed downloading media (${res.status}): ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0) {
    throw new Error(`Downloaded media is empty: ${url}`);
  }
  return buf;
}

async function publishToTikTok(
  job: SocialPostJob,
  config: SocialAutomationConfig
): Promise<SocialPublishResult> {
  const accessToken = await resolveTikTokAccessToken();
  if (!accessToken) {
    return { success: false, error: 'Missing TIKTOK_EN_ACCESS_TOKEN' };
  }
  if (!job.videoUrl || !/^https:\/\//i.test(job.videoUrl)) {
    return { success: false, error: 'TikTok job requires a public HTTPS videoUrl' };
  }

  // Load MP4 bytes directly from authenticated GCS (or HTTPS fallback) and upload via TikTok FILE_UPLOAD
  let videoBuf: Buffer;
  try {
    videoBuf = await loadMediaBuffer(job.videoUrl);
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const isDirect = config.tiktokPublishMode === 'direct';
  const endpoint = isDirect
    ? 'https://open.tiktokapis.com/v2/post/publish/video/init/'
    : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';

  // Single-chunk upload for MP4 files <= 64 MB; multi-chunk (10 MB) for larger files
  const maxSingleChunk = 64 * 1024 * 1024;
  const chunkSize = videoBuf.length <= maxSingleChunk ? videoBuf.length : 10 * 1024 * 1024;
  const totalChunkCount = Math.floor(videoBuf.length / chunkSize);

  const sourceInfo = {
    source: 'FILE_UPLOAD',
    video_size: videoBuf.length,
    chunk_size: chunkSize,
    total_chunk_count: Math.max(1, totalChunkCount),
  };

  const payload = isDirect
    ? {
        post_info: {
          title: (job.tiktokTitle || job.copyText).slice(0, 150),
          privacy_level: 'SELF_ONLY',
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
          is_aigc: true,
        },
        source_info: sourceInfo,
      }
    : {
        source_info: sourceInfo,
      };

  const initRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(payload),
  });

  const initData: any = await initRes.json().catch(() => ({}));
  const errCode = initData?.error?.code;
  if (!initRes.ok || (errCode && errCode !== 'ok')) {
    return {
      success: false,
      error: `TikTok API init error (${errCode || initRes.status}): ${initData?.error?.message || 'Unknown error'}`,
    };
  }

  const uploadUrl = initData?.data?.upload_url;
  const publishId = initData?.data?.publish_id || `tt-${Date.now()}`;
  if (!uploadUrl) {
    return { success: false, error: 'TikTok init did not return upload_url' };
  }

  // Upload binary chunks to TikTok upload_url
  const numChunks = Math.max(1, totalChunkCount);
  for (let i = 0; i < numChunks; i++) {
    const start = i * chunkSize;
    const end = i === numChunks - 1 ? videoBuf.length : Math.min(videoBuf.length, start + chunkSize);
    const slice = videoBuf.subarray(start, end);

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(slice.length),
        'Content-Range': `bytes ${start}-${end - 1}/${videoBuf.length}`,
      },
      body: new Uint8Array(slice),
    });
    if (!putRes.ok) {
      const txt = await putRes.text().catch(() => '');
      return {
        success: false,
        error: `TikTok binary PUT chunk ${i} failed (${putRes.status}): ${txt.slice(0, 200)}`,
      };
    }
  }

  return {
    success: true,
    remotePostId: String(publishId),
    remotePostUrl: 'https://www.tiktok.com/',
  };
}

function buildXAuthHeader(
  method: string,
  url: string,
  creds: XCredentials,
  formParams: Record<string, string> = {}
): string {
  if (creds.oauth2Token) {
    return `Bearer ${creds.oauth2Token}`;
  }
  return buildOAuth1Header(method, url, creds, formParams);
}

function getXMediaUploadBaseUrl(creds: XCredentials): string {
  // X v2 media upload endpoint uses OAuth 2.0 user context (media.write); OAuth 1.0a falls back to v1.1
  return creds.oauth2Token
    ? 'https://api.x.com/2/media/upload'
    : 'https://upload.twitter.com/1.1/media/upload.json';
}

function extractMediaId(data: any): string | null {
  const id = data?.data?.id || data?.media_id_string || data?.media_id;
  return id ? String(id) : null;
}

async function uploadImageToX(imageUrl: string, creds: XCredentials): Promise<string> {
  const buf = await loadMediaBuffer(imageUrl);
  const base64 = buf.toString('base64');

  const uploadUrl = getXMediaUploadBaseUrl(creds);
  const bodyParams = { media_data: base64 };
  const authHeader = buildXAuthHeader('POST', uploadUrl, creds, creds.oauth2Token ? {} : bodyParams);

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(bodyParams).toString(),
  });
  const data: any = await res.json().catch(() => ({}));
  const mediaId = extractMediaId(data);
  if (!res.ok || !mediaId) {
    throw new Error(`X media upload failed (${res.status}): ${JSON.stringify(data).slice(0, 200)}`);
  }
  return mediaId;
}

/**
 * Chunked MP4 video upload for X:
 * - OAuth 2.0 (`media.write`): Official X API v2 (`/2/media/upload/initialize` -> `/{id}/append` -> `/{id}/finalize` -> `STATUS`).
 * - OAuth 1.0a fallback: v1.1 `upload.twitter.com/1.1/media/upload.json` (`INIT` -> `APPEND` -> `FINALIZE` -> `STATUS`).
 */
export async function uploadVideoToX(
  videoUrl: string,
  creds: XCredentials,
  options?: { chunkSizeBytes?: number; pollDelayMs?: number }
): Promise<string> {
  const buf = await loadMediaBuffer(videoUrl);

  const chunkSize = options?.chunkSizeBytes || 4 * 1024 * 1024;
  const isV2 = Boolean(creds.oauth2Token);

  if (isV2) {
    // Official X API v2 Chunked Media Upload
    const initRes = await fetch('https://api.x.com/2/media/upload/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.oauth2Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        media_type: 'video/mp4',
        total_bytes: buf.length,
        media_category: 'tweet_video',
      }),
    });
    const initData: any = await initRes.json().catch(() => ({}));
    const mediaId = extractMediaId(initData);
    if (!initRes.ok || !mediaId) {
      throw new Error(
        `X v2 video initialize failed (${initRes.status}): ${JSON.stringify(initData).slice(0, 240)}`
      );
    }

    let segmentIndex = 0;
    for (let offset = 0; offset < buf.length; offset += chunkSize) {
      const chunk = buf.subarray(offset, Math.min(offset + chunkSize, buf.length));
      const form = new FormData();
      form.append('segment_index', String(segmentIndex));
      form.append('media', new Blob([new Uint8Array(chunk)], { type: 'video/mp4' }), 'chunk.mp4');
      const appendRes = await fetch(
        `https://api.x.com/2/media/upload/${encodeURIComponent(mediaId)}/append`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${creds.oauth2Token}` },
          body: form,
        }
      );
      if (!appendRes.ok) {
        const errTxt = await appendRes.text().catch(() => '');
        throw new Error(
          `X v2 video append chunk ${segmentIndex} failed (${appendRes.status}): ${errTxt.slice(0, 200)}`
        );
      }
      segmentIndex++;
    }

    const finRes = await fetch(
      `https://api.x.com/2/media/upload/${encodeURIComponent(mediaId)}/finalize`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${creds.oauth2Token}` },
      }
    );
    const finData: any = await finRes.json().catch(() => ({}));
    if (!finRes.ok) {
      throw new Error(
        `X v2 video finalize failed (${finRes.status}): ${JSON.stringify(finData).slice(0, 200)}`
      );
    }

    let procInfo = finData?.data?.processing_info || finData?.processing_info;
    let polls = 0;
    while (procInfo && (procInfo.state === 'pending' || procInfo.state === 'in_progress') && polls < 20) {
      const waitMs =
        options?.pollDelayMs !== undefined
          ? options.pollDelayMs
          : Math.min(10_000, Math.max(1500, (Number(procInfo.check_after_secs) || 2) * 1000));
      await new Promise((r) => setTimeout(r, waitMs));
      polls++;
      const statusRes = await fetch(
        `https://api.x.com/2/media/upload?command=STATUS&media_id=${encodeURIComponent(mediaId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${creds.oauth2Token}` },
        }
      );
      const statusData: any = await statusRes.json().catch(() => ({}));
      if (!statusRes.ok) {
        throw new Error(
          `X v2 video STATUS failed (${statusRes.status}): ${JSON.stringify(statusData).slice(0, 200)}`
        );
      }
      procInfo = statusData?.data?.processing_info || statusData?.processing_info;
    }

    if (procInfo && procInfo.state === 'failed') {
      throw new Error(`X video transcoding failed: ${procInfo?.error?.message || 'unknown error'}`);
    }
    return mediaId;
  }

  // OAuth 1.0a v1.1 chunked upload fallback
  const uploadUrl = getXMediaUploadBaseUrl(creds);
  const initParams: Record<string, string> = {
    command: 'INIT',
    total_bytes: String(buf.length),
    media_type: 'video/mp4',
    media_category: 'tweet_video',
  };
  const initRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: buildXAuthHeader('POST', uploadUrl, creds, initParams),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(initParams).toString(),
  });
  const initData: any = await initRes.json().catch(() => ({}));
  const mediaId = extractMediaId(initData);
  if (!initRes.ok || !mediaId) {
    throw new Error(`X video INIT failed (${initRes.status}): ${JSON.stringify(initData).slice(0, 240)}`);
  }

  let segmentIndex = 0;
  for (let offset = 0; offset < buf.length; offset += chunkSize) {
    const chunk = buf.subarray(offset, Math.min(offset + chunkSize, buf.length));
    const appendParams: Record<string, string> = {
      command: 'APPEND',
      media_id: mediaId,
      segment_index: String(segmentIndex),
      media_data: chunk.toString('base64'),
    };
    const appendRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: buildXAuthHeader('POST', uploadUrl, creds, appendParams),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(appendParams).toString(),
    });
    if (!appendRes.ok) {
      const errTxt = await appendRes.text().catch(() => '');
      throw new Error(`X video APPEND chunk ${segmentIndex} failed (${appendRes.status}): ${errTxt.slice(0, 200)}`);
    }
    segmentIndex++;
  }

  const finalizeParams: Record<string, string> = {
    command: 'FINALIZE',
    media_id: mediaId,
  };
  const finRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: buildXAuthHeader('POST', uploadUrl, creds, finalizeParams),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(finalizeParams).toString(),
  });
  const finData: any = await finRes.json().catch(() => ({}));
  if (!finRes.ok) {
    throw new Error(`X video FINALIZE failed (${finRes.status}): ${JSON.stringify(finData).slice(0, 200)}`);
  }

  let procInfo = finData?.data?.processing_info || finData?.processing_info;
  let polls = 0;
  while (procInfo && (procInfo.state === 'pending' || procInfo.state === 'in_progress') && polls < 20) {
    const waitMs =
      options?.pollDelayMs !== undefined
        ? options.pollDelayMs
        : Math.min(10_000, Math.max(1500, (Number(procInfo.check_after_secs) || 2) * 1000));
    await new Promise((r) => setTimeout(r, waitMs));
    polls++;

    const statusUrl = `${uploadUrl}?command=STATUS&media_id=${encodeURIComponent(mediaId)}`;
    const statusRes = await fetch(statusUrl, {
      method: 'GET',
      headers: {
        Authorization: buildXAuthHeader('GET', statusUrl, creds),
      },
    });
    const statusData: any = await statusRes.json().catch(() => ({}));
    if (!statusRes.ok) {
      throw new Error(`X video STATUS failed (${statusRes.status}): ${JSON.stringify(statusData).slice(0, 200)}`);
    }
    procInfo = statusData?.data?.processing_info || statusData?.processing_info;
  }

  if (procInfo && procInfo.state === 'failed') {
    throw new Error(`X video transcoding failed: ${procInfo?.error?.message || 'unknown error'}`);
  }

  return mediaId;
}

async function publishToXOnce(
  job: SocialPostJob,
  creds: XCredentials
): Promise<{ result: SocialPublishResult; unauthorized?: boolean }> {
  const mediaIds: string[] = [];
  const videoUrl = job.videoUrl && /^https:\/\//i.test(job.videoUrl) ? job.videoUrl : null;

  if (videoUrl) {
    try {
      const vidMediaId = await uploadVideoToX(videoUrl, creds);
      mediaIds.push(vidMediaId);
    } catch (err) {
      const msg = (err as Error).message;
      return { result: { success: false, error: msg }, unauthorized: /\(401\)/.test(msg) };
    }
  } else {
    const images = job.mediaUrls.filter((u) => /^https:\/\//i.test(u)).slice(0, 4);
    for (const imgUrl of images) {
      try {
        const id = await uploadImageToX(imgUrl, creds);
        mediaIds.push(id);
      } catch (err) {
        const msg = (err as Error).message;
        return { result: { success: false, error: msg }, unauthorized: /\(401\)/.test(msg) };
      }
    }
  }

  const tweetUrl = creds.oauth2Token
    ? 'https://api.x.com/2/tweets'
    : 'https://api.twitter.com/2/tweets';
  const authHeader = buildXAuthHeader('POST', tweetUrl, creds);
  const body: any = { text: job.copyText };
  if (mediaIds.length > 0) {
    body.media = { media_ids: mediaIds };
  }

  const res = await fetch(tweetUrl, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => ({}));
  const tweetId = data?.data?.id;
  if (!res.ok || !tweetId) {
    return {
      result: {
        success: false,
        error: `X tweet creation failed (${res.status}): ${data?.detail || data?.title || JSON.stringify(data).slice(0, 200)}`,
      },
      unauthorized: res.status === 401,
    };
  }

  return {
    result: {
      success: true,
      remotePostId: String(tweetId),
      remotePostUrl: `https://x.com/i/web/status/${tweetId}`,
    },
  };
}

async function publishToX(job: SocialPostJob, channel: 'x_en' | 'x_ja'): Promise<SocialPublishResult> {
  const oauth2 = await getValidXOAuth2AccessToken(channel, false);
  let creds = getXCredentials(channel, oauth2);
  if (!hasValidXCredentials(creds)) {
    const prefix = channel === 'x_ja' ? 'X_JA' : 'X_EN';
    return {
      success: false,
      error: `Missing ${prefix}_OAUTH2_TOKEN / ${prefix}_ACCES_TOKEN`,
    };
  }

  const first = await publishToXOnce(job, creds);
  if (first.result.success || !first.unauthorized) {
    return first.result;
  }

  // On HTTP 401, automatically refresh OAuth 2.0 token via refresh_token and retry once
  const refreshed = await getValidXOAuth2AccessToken(channel, true);
  if (refreshed && refreshed !== creds.oauth2Token) {
    creds = getXCredentials(channel, refreshed);
    const second = await publishToXOnce(job, creds);
    return second.result;
  }
  return first.result;
}

/**
 * Publishes a SocialPostJob to its target platform adapter (or simulates cleanly in dry_run mode).
 */
export async function publishSocialJob(
  job: SocialPostJob,
  config: SocialAutomationConfig,
  options?: { forceDryRun?: boolean }
): Promise<SocialPublishResult> {
  if (options?.forceDryRun || config.mode === 'dry_run') {
    const simId = `dry-run-${job.channel}-${Date.now()}`;
    console.log(
      `[SocialPublisher][DRY-RUN] Would publish ${job.channel} (${job.wave}) for "${job.eventName}" ` +
        `[images=${job.mediaUrls.length}, video=${Boolean(job.videoUrl)}]`
    );
    return {
      success: true,
      dryRun: true,
      remotePostId: simId,
      remotePostUrl: job.targetUrl,
    };
  }

  if (job.channel === 'instagram_en') {
    return publishToInstagram(job);
  }
  if (job.channel === 'tiktok_en') {
    return publishToTikTok(job, config);
  }
  if (job.channel === 'x_en' || job.channel === 'x_ja') {
    return publishToX(job, job.channel);
  }

  return { success: false, error: `Unsupported channel: ${job.channel}` };
}
