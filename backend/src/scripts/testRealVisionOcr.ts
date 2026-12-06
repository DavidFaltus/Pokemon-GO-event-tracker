import '../loadEnv';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import axios from 'axios';
import {
  InventoryComboConfig,
  OcrWordBox,
  detectAge0Filter,
  evaluateInventoryComboFromOcr,
  extractPokemonNamesFromLines,
} from '../services/contestOcrService';

const FIXTURES_DIR = path.resolve(__dirname, '../services/__fixtures__');
const CONTESTS_STORE_PATH = path.resolve(__dirname, '../../.cache/contests_store.json');
const DEFAULT_QUOTA_PROJECT = 'pokego-event-tracker-2026';

interface VisionAuth {
  mode: 'api_key' | 'gcloud_adc' | 'gcloud_user';
  endpoint: string;
  headers: Record<string, string>;
  quotaProject?: string;
}

function tryGcloudToken(args: string[]): string | null {
  try {
    const out =
      process.platform === 'win32'
        ? execFileSync('cmd.exe', ['/d', '/s', '/c', 'gcloud.cmd', ...args], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 15000,
          }).trim()
        : execFileSync('gcloud', args, {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 15000,
          }).trim();
    return out.length > 0 ? out : null;
  } catch {
    return null;
  }
}

function resolveVisionAuth(): VisionAuth {
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();
  if (apiKey) {
    return {
      mode: 'api_key',
      endpoint: `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`,
      headers: { 'Content-Type': 'application/json' },
    };
  }

  const quotaProject =
    process.env.GOOGLE_CLOUD_VISION_QUOTA_PROJECT?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    DEFAULT_QUOTA_PROJECT;

  const adcToken = tryGcloudToken(['auth', 'application-default', 'print-access-token']);
  if (adcToken) {
    return {
      mode: 'gcloud_adc',
      endpoint: 'https://vision.googleapis.com/v1/images:annotate',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adcToken}`,
        'x-goog-user-project': quotaProject,
      },
      quotaProject,
    };
  }

  const userToken = tryGcloudToken(['auth', 'print-access-token']);
  if (userToken) {
    return {
      mode: 'gcloud_user',
      endpoint: 'https://vision.googleapis.com/v1/images:annotate',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
        'x-goog-user-project': quotaProject,
      },
      quotaProject,
    };
  }

  throw new Error(
    'No Google Cloud Vision credentials available. Set GOOGLE_CLOUD_VISION_API_KEY in backend/.env or sign in via gcloud auth application-default login.'
  );
}

// Mirrors sortWordsInGridOrder in contestOcrService.ts exactly
function sortWordsInGridOrder(words: OcrWordBox[]): string[] {
  if (words.length === 0) return [];
  const heights = words
    .map((w) => w.height)
    .filter((h) => h > 0)
    .sort((a, b) => a - b);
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

function loadLiveContestConfig(): { title: string; config: InventoryComboConfig } {
  const fallback: { title: string; config: InventoryComboConfig } = {
    title: 'Inventářová štafeta - Cryogonal (fallback)',
    config: {
      ruleMode: 'specific_pokemon',
      comboLength: 3,
      targetWord: 'POG',
      requiredPokemon: ['Cryogonal'],
      requireAge0: true,
    },
  };

  if (!fs.existsSync(CONTESTS_STORE_PATH)) return fallback;
  try {
    const store = JSON.parse(fs.readFileSync(CONTESTS_STORE_PATH, 'utf8'));
    const contests: any[] = Array.isArray(store?.contests) ? store.contests : [];
    const target =
      contests.find((c) => c?.slug === 'inventarova-stafeta-cryogonal') ||
      contests.find((c) => c?.status === 'active' && c?.contestType === 'inventory_combo');
    if (target?.inventoryComboConfig) {
      return {
        title: String(target.title || target.slug),
        config: target.inventoryComboConfig as InventoryComboConfig,
      };
    }
  } catch {
    // Fall through to fallback
  }
  return fallback;
}

function parseArg(prefix: string): string | undefined {
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

async function callRealVisionApi(
  auth: VisionAuth,
  imagePath: string,
  featureType: string
): Promise<{ rawText: string; words: OcrWordBox[]; orderedLines: string[]; textAnnotations: any[] }> {
  const buf = fs.readFileSync(imagePath);
  const base64Content = buf.toString('base64');

  const response = await axios.post(
    auth.endpoint,
    {
      requests: [
        {
          image: { content: base64Content },
          features: [{ type: featureType }],
        },
      ],
    },
    { headers: auth.headers, timeout: 20000 }
  );

  const first = response.data?.responses?.[0];
  if (first?.error) {
    throw new Error(
      `Google Cloud Vision API error (code ${first.error.code}): ${first.error.message || 'Unknown error'}`
    );
  }

  const textAnnotations: any[] = first?.textAnnotations || [];
  if (textAnnotations.length === 0) {
    return { rawText: '', words: [], orderedLines: [], textAnnotations: [] };
  }

  const rawText: string = textAnnotations[0]?.description || '';
  const words: OcrWordBox[] = textAnnotations.slice(1).map((ann: any) => {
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
  return { rawText, words, orderedLines, textAnnotations };
}

async function main() {
  const featureType = parseArg('--feature=') || 'TEXT_DETECTION';
  const dumpJsonPath = parseArg('--dump-json=');
  const onlyFile = parseArg('--file=');

  const auth = resolveVisionAuth();
  console.log(
    `[test:vision] Auth mode: ${auth.mode}${auth.quotaProject ? ` (quota project: ${auth.quotaProject})` : ''}`
  );
  console.log(`[test:vision] Feature type: ${featureType}`);

  const liveContest = loadLiveContestConfig();
  console.log(
    `[test:vision] Live contest: "${liveContest.title}" -> ${JSON.stringify(liveContest.config)}`
  );

  const files = onlyFile ? [onlyFile] : ['true.jpg', 'false.jpg'];
  const dumpPayload: Record<string, any> = {};
  let callsUsed = 0;

  for (const filename of files) {
    const imagePath = path.join(FIXTURES_DIR, filename);
    if (!fs.existsSync(imagePath)) {
      throw new Error(`Fixture image not found: ${imagePath}`);
    }

    console.log('\n====================================================================');
    console.log(`[test:vision] Testing ${filename} (${fs.statSync(imagePath).size} bytes)`);
    console.log('====================================================================');

    callsUsed += 1;
    const vision = await callRealVisionApi(auth, imagePath, featureType);

    if (dumpJsonPath) {
      dumpPayload[filename] = {
        featureType,
        rawText: vision.rawText,
        orderedLines: vision.orderedLines,
        words: vision.words,
        textAnnotations: vision.textAnnotations,
      };
    }

    console.log('\n--- 1. Raw annotations[0].description ---');
    console.log(vision.rawText);
    console.log('\n--- 1b. Raw annotations[0].description (JSON) ---');
    console.log(JSON.stringify(vision.rawText));

    console.log('\n--- 2. Top search-bar words (y < 500) ---');
    const topWords = vision.words.filter((w) => w.y < 500).sort((a, b) => a.y - b.y || a.x - b.x);
    for (const w of topWords) {
      console.log(`  y=${w.y} x=${w.x} (${w.width}x${w.height}): ${JSON.stringify(w.text)}`);
    }

    console.log('\n--- 3. orderedLines (sortWordsInGridOrder) ---');
    vision.orderedLines.forEach((line, idx) => {
      console.log(`  [${idx}] ${JSON.stringify(line)}`);
    });

    const age0 = detectAge0Filter(vision.rawText, vision.orderedLines);
    const pokemon = extractPokemonNamesFromLines(vision.orderedLines);
    console.log(`\n--- 4. detectAge0Filter: ${age0} ---`);
    console.log(`--- 5. extractPokemonNamesFromLines (${pokemon.length}): ${JSON.stringify(pokemon)} ---`);

    const ocrInput = {
      provider: 'google_vision' as const,
      rawText: vision.rawText,
      orderedLines: vision.orderedLines,
    };

    const configs: Array<{ label: string; config: InventoryComboConfig }> = [
      { label: `Live contest (${liveContest.title})`, config: liveContest.config },
      {
        label: 'Alphabetical 3-combo (requireAge0=true)',
        config: { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true },
      },
      {
        label: 'Alphabetical 4-combo (requireAge0=true)',
        config: { ruleMode: 'alphabetical', comboLength: 4, requireAge0: true },
      },
      {
        label: 'Alphabetical 5-combo (requireAge0=true)',
        config: { ruleMode: 'alphabetical', comboLength: 5, requireAge0: true },
      },
    ];

    console.log('\n--- 6. evaluateInventoryComboFromOcr results ---');
    for (const item of configs) {
      const ev = evaluateInventoryComboFromOcr(ocrInput, item.config);
      console.log(
        `  * ${item.label}: status=${ev.status} | age0=${ev.age0Detected} | dir=${ev.matchedDirection ?? '-'} | match=${JSON.stringify(ev.matchedSequence ?? null)} | reason="${ev.reason}"`
      );
    }
  }

  if (dumpJsonPath) {
    fs.mkdirSync(path.dirname(dumpJsonPath), { recursive: true });
    fs.writeFileSync(dumpJsonPath, JSON.stringify(dumpPayload, null, 2), 'utf8');
    console.log(`\n[test:vision] Dumped raw Vision responses to ${dumpJsonPath}`);
  }

  console.log(`\n[test:vision] Finished. Total real Google Cloud Vision API calls used: ${callsUsed}`);
}

main().catch((err: any) => {
  const apiErr = err?.response?.data?.error;
  if (apiErr) {
    console.error(
      `[test:vision] Vision HTTP ${err.response.status}: ${apiErr.status || ''} - ${apiErr.message || JSON.stringify(apiErr)}`
    );
  } else {
    console.error(`[test:vision] Error: ${err?.message || err}`);
  }
  process.exit(1);
});
