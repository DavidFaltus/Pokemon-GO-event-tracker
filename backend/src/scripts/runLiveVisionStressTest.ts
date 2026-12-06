import fs from 'fs';
import path from 'path';
import axios from 'axios';

const BACKEND_DIR = path.resolve(__dirname, '../..');
const SCREENSHOTS_DIR = path.join(BACKEND_DIR, '.cache', 'ocr_stress_screenshots');
const MANIFEST_PATH = path.join(SCREENSHOTS_DIR, 'manifest.json');
const DEFAULT_BASE_URL = 'http://localhost:4000';

interface ManifestItem {
  scenarioId: string;
  scenarioName: string;
  variation: number;
  trainerName: string;
  expectedStatus: 'approved' | 'pending_review' | 'rejected';
  description: string;
  filename: string;
  filePath: string;
  sizeBytes: number;
}

export interface StressTestResultRow {
  scenarioId: string;
  scenarioName: string;
  variation: number;
  trainerName: string;
  description: string;
  sizeBytes: number;
  expectedStatus: 'approved' | 'pending_review' | 'rejected';
  actualStatus: 'approved' | 'pending_review' | 'rejected' | 'error';
  match: boolean;
  httpStatus: number;
  provider: string;
  age0Detected: boolean;
  detectedPokemon: string[];
  matchedSequence?: string[];
  reason: string;
  rawTextSnippet?: string;
  latencyMs: number;
  error?: string;
}

function parseArg(prefix: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

async function resolveTargetContest(
  baseUrl: string,
  explicitId?: string
): Promise<{ id: string; title: string; endDate?: string; requiredPokemon?: string[] }> {
  const res = await axios.get(`${baseUrl}/api/contests`, { timeout: 10000 });
  const contests: any[] = Array.isArray(res.data?.contests) ? res.data.contests : [];

  if (explicitId) {
    const found = contests.find((c) => c.id === explicitId);
    if (!found) {
      throw new Error(`Explicit contestId "${explicitId}" not found on ${baseUrl}/api/contests`);
    }
    return {
      id: found.id,
      title: found.title,
      endDate: found.endDate,
      requiredPokemon: found.inventoryComboConfig?.requiredPokemon,
    };
  }

  const target =
    contests.find((c) => c.id === 'contest-1796052205523-038eb9' && c.status === 'active') ||
    contests.find(
      (c) =>
        c.status === 'active' &&
        c.contestType === 'inventory_combo' &&
        Array.isArray(c.inventoryComboConfig?.requiredPokemon) &&
        c.inventoryComboConfig.requiredPokemon.some(
          (p: string) => String(p).toLowerCase() === 'cryogonal'
        )
    ) ||
    contests.find((c) => c.status === 'active' && c.contestType === 'inventory_combo');

  if (!target) {
    throw new Error(`No active inventory_combo contest found on ${baseUrl}/api/contests`);
  }

  return {
    id: target.id,
    title: target.title,
    endDate: target.endDate,
    requiredPokemon: target.inventoryComboConfig?.requiredPokemon,
  };
}

async function main() {
  const baseUrl = (parseArg('--base-url=') || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const explicitContestId = parseArg('--contest-id=');
  const onlyRaw = parseArg('--only=');
  const onlySet = onlyRaw
    ? new Set(
        onlyRaw
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      )
    : null;
  const onlyTrainersRaw = parseArg('--trainers=');
  const onlyTrainers = onlyTrainersRaw
    ? new Set(
        onlyTrainersRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : null;
  const suffix = parseArg('--suffix=') || '';
  const outName = parseArg('--out=') || (suffix ? `results${suffix}.json` : 'results.json');
  const outPath = path.join(SCREENSHOTS_DIR, outName);

  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(
      `Manifest not found at ${MANIFEST_PATH}. Run generate_ocr_stress_screenshots.py first.`
    );
  }

  const allItems: ManifestItem[] = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const items = allItems.filter((item) => {
    if (onlySet && !onlySet.has(item.scenarioId.toUpperCase())) return false;
    if (onlyTrainers && !onlyTrainers.has(item.trainerName)) return false;
    return true;
  });

  if (items.length === 0) {
    throw new Error('No test cases matched filters.');
  }

  const contest = await resolveTargetContest(baseUrl, explicitContestId);
  console.log(
    `[StressTest] Target contest: ${contest.id} ("${contest.title}") | endDate=${contest.endDate} | required=${JSON.stringify(contest.requiredPokemon)}`
  );
  console.log(
    `[StressTest] Running ${items.length} live screenshots sequentially against ${baseUrl}/api/contests/${contest.id}/inventory-combo`
  );

  const results: StressTestResultRow[] = [];
  const startedAt = new Date().toISOString();
  const runT0 = Date.now();

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const trainerName = `${item.trainerName}${suffix}`;
    const imgBuf = fs.readFileSync(item.filePath);
    const dataUrl = `data:image/jpeg;base64,${imgBuf.toString('base64')}`;

    const t0 = Date.now();
    try {
      const resp = await axios.post(
        `${baseUrl}/api/contests/${encodeURIComponent(contest.id)}/inventory-combo`,
        {
          trainerName,
          screenshotDataUrl: dataUrl,
        },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 30000,
          validateStatus: () => true,
        }
      );

      const latencyMs = Date.now() - t0;

      if (resp.status !== 201 || !resp.data?.entry) {
        const errMsg = resp.data?.error || `HTTP ${resp.status}`;
        console.error(
          `[${idx + 1}/${items.length}] ${item.scenarioId}_${item.variation} ${trainerName} -> HTTP ${resp.status} ERROR: ${errMsg}`
        );
        results.push({
          scenarioId: item.scenarioId,
          scenarioName: item.scenarioName,
          variation: item.variation,
          trainerName,
          description: item.description,
          sizeBytes: item.sizeBytes,
          expectedStatus: item.expectedStatus,
          actualStatus: 'error',
          match: false,
          httpStatus: resp.status,
          provider: 'error',
          age0Detected: false,
          detectedPokemon: [],
          reason: errMsg,
          latencyMs,
          error: errMsg,
        });
        // Fail fast on first call if submission fails
        if (idx === 0) {
          throw new Error(`First call failed (HTTP ${resp.status}): ${errMsg}`);
        }
        continue;
      }

      const entry = resp.data.entry;
      const ocr = entry.ocrResult || {};
      const provider = String(ocr.provider || 'unknown');

      if (provider !== 'google_vision') {
        throw new Error(
          `ABORTING: Expected provider="google_vision" on ${trainerName}, but got provider="${provider}"! Fix local GCP ADC in contestOcrService.ts before continuing.`
        );
      }

      const actualStatus = entry.status as 'approved' | 'pending_review' | 'rejected';
      const match = actualStatus === item.expectedStatus;
      const row: StressTestResultRow = {
        scenarioId: item.scenarioId,
        scenarioName: item.scenarioName,
        variation: item.variation,
        trainerName,
        description: item.description,
        sizeBytes: item.sizeBytes,
        expectedStatus: item.expectedStatus,
        actualStatus,
        match,
        httpStatus: resp.status,
        provider,
        age0Detected: Boolean(ocr.age0Detected),
        detectedPokemon: Array.isArray(ocr.detectedPokemon) ? ocr.detectedPokemon : [],
        matchedSequence: Array.isArray(ocr.matchedSequence) ? ocr.matchedSequence : undefined,
        reason: String(entry.statusReason || ''),
        rawTextSnippet: ocr.rawTextSnippet ? String(ocr.rawTextSnippet) : undefined,
        latencyMs,
      };
      results.push(row);

      const tag = match ? 'PASS' : 'MISMATCH';
      console.log(
        `[${String(idx + 1).padStart(3, ' ')}/${items.length}] ${tag.padEnd(8)} ${item.scenarioId}_${item.variation} ${trainerName.padEnd(28)} exp=${item.expectedStatus.padEnd(14)} act=${actualStatus.padEnd(14)} age0=${String(row.age0Detected).padEnd(5)} poke=${String(row.detectedPokemon.length).padStart(2)} ${latencyMs}ms`
      );
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.error(`[StressTest] Fatal error on #${idx + 1} (${trainerName}): ${msg}`);
      fs.writeFileSync(
        outPath,
        JSON.stringify(
          {
            startedAt,
            finishedAt: new Date().toISOString(),
            aborted: true,
            abortReason: msg,
            contest,
            results,
          },
          null,
          2
        ),
        'utf8'
      );
      process.exit(1);
    }
  }

  const totalMs = Date.now() - runT0;
  const passed = results.filter((r) => r.match).length;
  const mismatches = results.filter((r) => !r.match);
  const visionCount = results.filter((r) => r.provider === 'google_vision').length;

  const summaryPayload = {
    startedAt,
    finishedAt: new Date().toISOString(),
    totalDurationMs: totalMs,
    avgLatencyMs: Math.round(
      results.reduce((acc, r) => acc + r.latencyMs, 0) / Math.max(1, results.length)
    ),
    contest,
    totalCount: results.length,
    passedCount: passed,
    mismatchCount: mismatches.length,
    passRatePct: Number(((passed / Math.max(1, results.length)) * 100).toFixed(2)),
    googleVisionCount: visionCount,
    results,
  };

  fs.writeFileSync(outPath, JSON.stringify(summaryPayload, null, 2), 'utf8');

  console.log('\n==================== SUMMARY ====================');
  console.log(`Contest:       ${contest.id} (${contest.title})`);
  console.log(`Total runs:    ${results.length}`);
  console.log(`Vision calls:  ${visionCount}/${results.length} (google_vision)`);
  console.log(`Passed:        ${passed}/${results.length} (${summaryPayload.passRatePct}%)`);
  console.log(`Mismatches:    ${mismatches.length}`);
  console.log(`Avg latency:   ${summaryPayload.avgLatencyMs}ms (total ${(totalMs / 1000).toFixed(1)}s)`);
  console.log(`Results saved: ${outPath}`);

  if (mismatches.length > 0) {
    console.log('\n--- MISMATCHES ---');
    for (const m of mismatches) {
      console.log(
        `  * ${m.scenarioId}_${m.variation} (${m.trainerName}): expected=${m.expectedStatus}, actual=${m.actualStatus}, age0=${m.age0Detected}, pokemon=[${m.detectedPokemon.join(', ')}]`
      );
      console.log(`    desc: ${m.description}`);
      console.log(`    reason: ${m.reason}`);
      console.log(`    rawSnippet: ${JSON.stringify((m.rawTextSnippet || '').slice(0, 220))}`);
    }
  }
}

main().catch((err) => {
  console.error('[StressTest] Unhandled error:', err?.message || err);
  process.exit(1);
});
