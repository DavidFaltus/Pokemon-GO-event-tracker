import fs from 'fs';
import path from 'path';
import {
  buildCostumeKey,
  CustomCostumeEntry,
  DEFAULT_SPRITES_CDN_BASE,
  isProhibitedAssetUrl,
  isSafeCustomAssetUrl,
  normalizeCostumeSlug,
  setCustomCostumeOverrides,
} from './assetResolver';
import type { DataStore } from '../dataStore';

export interface UpsertCostumePayload {
  dexId: number | string;
  costumeSlug: string;
  label?: string;
  debutEvent?: string;
  imageUrl?: string;
  shinyImageUrl?: string;
  imageBase64?: string;
  shinyImageBase64?: string;
}

export interface ParsedImageDataUri {
  buffer: Buffer;
  contentType: 'image/png' | 'image/webp' | 'image/svg+xml' | 'image/jpeg';
  ext: 'png' | 'webp' | 'svg' | 'jpg';
}

const MAX_COSTUME_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB decoded limit
const ALLOWED_MIME_TO_EXT: Record<string, { contentType: ParsedImageDataUri['contentType']; ext: ParsedImageDataUri['ext'] }> = {
  'image/png': { contentType: 'image/png', ext: 'png' },
  'image/webp': { contentType: 'image/webp', ext: 'webp' },
  'image/svg+xml': { contentType: 'image/svg+xml', ext: 'svg' },
  'image/jpeg': { contentType: 'image/jpeg', ext: 'jpg' },
  'image/jpg': { contentType: 'image/jpeg', ext: 'jpg' },
};

export const SAFE_COSTUME_ASSET_FILENAME_RE = /^[0-9]+-[a-z0-9-]+(?:-shiny)?\.(?:png|webp|svg|jpg)$/;

function decodeXmlEntitiesForInspection(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;|&newline;/gi, '');
}

function hasValidRasterMagicBytes(buffer: Buffer, ext: 'png' | 'webp' | 'jpg'): boolean {
  if (ext === 'png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (ext === 'jpg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

const UNSAFE_SVG_PATTERN =
  /<\s*(?:script|foreignObject|iframe|object|embed|applet|animate|animateTransform|animateMotion|set|handler|use)\b|<!\s*(?:ENTITY|DOCTYPE)\b|(?:javascript|vbscript)\s*:|\b(?:xlink:)?href\s*=\s*["']?\s*(?:javascript|vbscript|data)\s*:|\bon[a-z]+\s*=/i;

export function isSafeSvgMarkup(svgText: string): boolean {
  if (!svgText || !/<\s*svg\b/i.test(svgText)) return false;
  const decoded = decodeXmlEntitiesForInspection(svgText);
  if (UNSAFE_SVG_PATTERN.test(svgText) || UNSAFE_SVG_PATTERN.test(decoded)) {
    return false;
  }
  // Also reject any raw `data:` URI inside attribute values or CSS url(...)
  if (/\b(?:src|href|xlink:href)\s*=\s*["']?\s*data\s*:/i.test(decoded) || /url\s*\(\s*["']?\s*(?:javascript|data)\s*:/i.test(decoded)) {
    return false;
  }
  return true;
}

export function parseImageDataUri(dataUri: string): { valid: true; data: ParsedImageDataUri } | { valid: false; error: string } {
  if (!dataUri || typeof dataUri !== 'string') {
    return { valid: false, error: 'Invalid imageBase64 payload' };
  }
  const match = dataUri.trim().match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return { valid: false, error: 'imageBase64 must be a valid base64 data URI (PNG, WebP, SVG, or JPEG)' };
  }
  const mime = match[1].toLowerCase();
  const mapping = ALLOWED_MIME_TO_EXT[mime];
  if (!mapping) {
    return { valid: false, error: `Unsupported image MIME type: ${mime}. Allowed: PNG, WebP, SVG, JPEG` };
  }
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0) {
    return { valid: false, error: 'Decoded image payload is empty' };
  }
  if (buffer.length > MAX_COSTUME_IMAGE_BYTES) {
    return { valid: false, error: `Image exceeds maximum allowed size (${MAX_COSTUME_IMAGE_BYTES / (1024 * 1024)} MB)` };
  }
  if (mapping.ext === 'svg') {
    const svgText = buffer.toString('utf8');
    if (!isSafeSvgMarkup(svgText)) {
      return { valid: false, error: 'SVG upload must be safe markup without scripts, foreignObject, animations, use tags, external/data URIs, or inline event handlers' };
    }
  } else if (!hasValidRasterMagicBytes(buffer, mapping.ext)) {
    return { valid: false, error: `Uploaded ${mapping.ext.toUpperCase()} image failed magic-byte validation` };
  }
  return {
    valid: true,
    data: {
      buffer,
      contentType: mapping.contentType,
      ext: mapping.ext,
    },
  };
}

export async function persistUploadedCostumeImage(params: {
  dexId: number;
  costumeSlug: string;
  isShiny?: boolean;
  dataUri: string;
  store: Pick<DataStore, 'uploadBinary'>;
  localAssetsDir: string;
}): Promise<{ ok: true; url: string; uploadedToGcs: boolean } | { ok: false; error: string }> {
  const parsed = parseImageDataUri(params.dataUri);
  if (!parsed.valid) {
    return { ok: false, error: parsed.error };
  }

  const normalizedSlug = normalizeCostumeSlug(params.costumeSlug);
  const fileName = `${params.dexId}-${normalizedSlug}${params.isShiny ? '-shiny' : ''}.${parsed.data.ext}`;
  const objectPath = `costumes/${fileName}`;

  const uploadRes = await params.store.uploadBinary(objectPath, parsed.data.buffer, parsed.data.contentType, {
    cacheControl: 'public, max-age=31536000, immutable',
    makePublic: true,
  });

  if (uploadRes.uploaded) {
    const explicitCdn = (process.env.SPRITES_CDN_BASE || process.env.NEXT_PUBLIC_SPRITES_CDN_BASE || '').replace(/\/+$/, '');
    if (explicitCdn && explicitCdn !== DEFAULT_SPRITES_CDN_BASE && !isProhibitedAssetUrl(explicitCdn)) {
      return { ok: true, url: `${explicitCdn}/costumes/${fileName}`, uploadedToGcs: true };
    }
    if (uploadRes.publicUrl) {
      return { ok: true, url: uploadRes.publicUrl, uploadedToGcs: true };
    }
  }

  // Local disk fallback when GCS is not configured (local dev / self-hosted single-node)
  try {
    if (!fs.existsSync(params.localAssetsDir)) {
      fs.mkdirSync(params.localAssetsDir, { recursive: true });
    }
    const targetPath = path.join(params.localAssetsDir, fileName);
    fs.writeFileSync(targetPath, parsed.data.buffer);
    return { ok: true, url: `/api/costumes/assets/${fileName}`, uploadedToGcs: false };
  } catch (err: any) {
    return { ok: false, error: `Failed to persist costume image: ${err?.message || 'disk write error'}` };
  }
}

export interface CostumeRegistryDeps {
  loadCostumes: () => Promise<Record<string, CustomCostumeEntry>>;
  saveCostumes: (costumes: Record<string, CustomCostumeEntry>) => Promise<boolean>;
  store: Pick<DataStore, 'uploadBinary'>;
  localAssetsDir: string;
}

export async function upsertCustomCostumeEntry(
  payload: UpsertCostumePayload,
  deps: CostumeRegistryDeps
): Promise<
  | { ok: true; status: 200; entry: CustomCostumeEntry; costumes: Record<string, CustomCostumeEntry> }
  | { ok: false; status: 400 | 500; error: string }
> {
  const dexId = Number(payload?.dexId);
  if (!Number.isInteger(dexId) || dexId < 1 || dexId > 102500) {
    return { ok: false, status: 400, error: 'Valid positive integer dexId is required' };
  }

  const normalizedSlug = normalizeCostumeSlug(payload?.costumeSlug || '');
  if (!normalizedSlug || normalizedSlug.length > 80) {
    return { ok: false, status: 400, error: 'Valid costumeSlug is required (alphanumeric/hyphens, max 80 chars)' };
  }

  // Validate explicit image URLs against PROHIBITED_ASSET_HOST_RE
  if (payload.imageUrl !== undefined && payload.imageUrl !== '') {
    if (isProhibitedAssetUrl(payload.imageUrl)) {
      return { ok: false, status: 400, error: 'Prohibited third-party asset CDN host is not allowed for imageUrl' };
    }
    if (!isSafeCustomAssetUrl(payload.imageUrl)) {
      return { ok: false, status: 400, error: 'imageUrl must be a valid http(s) URL or local / path' };
    }
  }

  if (payload.shinyImageUrl !== undefined && payload.shinyImageUrl !== '') {
    if (isProhibitedAssetUrl(payload.shinyImageUrl)) {
      return { ok: false, status: 400, error: 'Prohibited third-party asset CDN host is not allowed for shinyImageUrl' };
    }
    if (!isSafeCustomAssetUrl(payload.shinyImageUrl)) {
      return { ok: false, status: 400, error: 'shinyImageUrl must be a valid http(s) URL or local / path' };
    }
  }

  const current = await deps.loadCostumes();
  const key = buildCostumeKey(dexId, normalizedSlug);
  const existing = current[key];

  let resolvedImageUrl = (payload.imageUrl || '').trim();
  let resolvedShinyImageUrl = (payload.shinyImageUrl || '').trim();

  if (payload.imageBase64) {
    const uploaded = await persistUploadedCostumeImage({
      dexId,
      costumeSlug: normalizedSlug,
      isShiny: false,
      dataUri: payload.imageBase64,
      store: deps.store,
      localAssetsDir: deps.localAssetsDir,
    });
    if (!uploaded.ok) {
      return { ok: false, status: 400, error: uploaded.error };
    }
    resolvedImageUrl = uploaded.url;
  }

  if (payload.shinyImageBase64) {
    const uploadedShiny = await persistUploadedCostumeImage({
      dexId,
      costumeSlug: normalizedSlug,
      isShiny: true,
      dataUri: payload.shinyImageBase64,
      store: deps.store,
      localAssetsDir: deps.localAssetsDir,
    });
    if (!uploadedShiny.ok) {
      return { ok: false, status: 400, error: uploadedShiny.error };
    }
    resolvedShinyImageUrl = uploadedShiny.url;
  }

  if (!resolvedImageUrl && existing?.imageUrl) {
    resolvedImageUrl = existing.imageUrl;
  }
  if (!resolvedShinyImageUrl && payload.shinyImageUrl === undefined && !payload.shinyImageBase64 && existing?.shinyImageUrl) {
    resolvedShinyImageUrl = existing.shinyImageUrl;
  }

  if (!resolvedImageUrl) {
    return { ok: false, status: 400, error: 'Either imageUrl or imageBase64 is required' };
  }

  const label = typeof payload.label === 'string' && payload.label.trim()
    ? payload.label.trim().slice(0, 120)
    : existing?.label;
  const debutEvent = typeof payload.debutEvent === 'string' && payload.debutEvent.trim()
    ? payload.debutEvent.trim().slice(0, 160)
    : existing?.debutEvent;

  const entry: CustomCostumeEntry = {
    key,
    dexId,
    costumeSlug: normalizedSlug,
    ...(label ? { label } : {}),
    imageUrl: resolvedImageUrl,
    ...(resolvedShinyImageUrl ? { shinyImageUrl: resolvedShinyImageUrl } : {}),
    ...(debutEvent ? { debutEvent } : {}),
    updatedAt: new Date().toISOString(),
  };

  const nextMap: Record<string, CustomCostumeEntry> = {
    ...current,
    [key]: entry,
  };

  const saved = await deps.saveCostumes(nextMap);
  if (!saved) {
    return { ok: false, status: 500, error: 'Failed to persist custom costume registry' };
  }

  setCustomCostumeOverrides(nextMap);
  return { ok: true, status: 200, entry, costumes: nextMap };
}

export async function deleteCustomCostumeEntry(
  rawKey: string,
  deps: Pick<CostumeRegistryDeps, 'loadCostumes' | 'saveCostumes'>
): Promise<
  | { ok: true; status: 200; deletedKey: string; costumes: Record<string, CustomCostumeEntry> }
  | { ok: false; status: 400 | 404 | 500; error: string }
> {
  let key = '';
  try {
    key = decodeURIComponent(rawKey || '').trim().toLowerCase();
  } catch {
    return { ok: false, status: 400, error: 'Invalid URL-encoded costume key' };
  }
  const current = await deps.loadCostumes();
  if (!key || !current[key]) {
    return { ok: false, status: 404, error: `Costume override "${key}" not found` };
  }

  const nextMap = { ...current };
  delete nextMap[key];

  const saved = await deps.saveCostumes(nextMap);
  if (!saved) {
    return { ok: false, status: 500, error: 'Failed to persist custom costume deletion' };
  }

  setCustomCostumeOverrides(nextMap);
  return { ok: true, status: 200, deletedKey: key, costumes: nextMap };
}
