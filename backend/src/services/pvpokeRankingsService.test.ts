import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import {
  checkAndSyncPvPokeRankings,
  getStoredRankingsCommitSha,
  saveStoredRankingsCommitSha,
  loadStoredLeagueRankings,
  LEAGUE_FILES
} from './pvpokeRankingsService';

vi.mock('axios');

describe('PvPoke Rankings Service', () => {
  const dataDir = path.resolve(__dirname, '../../data');
  const shaFile = path.resolve(dataDir, '.pvpoke_rankings_sha');
  const rankingsDir = path.resolve(dataDir, 'pvpoke_rankings');

  let originalSha: string | null = null;
  const originalFiles = new Map<string, Buffer | null>();

  beforeAll(() => {
    if (fs.existsSync(shaFile)) originalSha = fs.readFileSync(shaFile, 'utf8');
    for (const file of Object.values(LEAGUE_FILES)) {
      const fp = path.resolve(rankingsDir, file);
      originalFiles.set(fp, fs.existsSync(fp) ? fs.readFileSync(fp) : null);
    }
  });

  afterAll(() => {
    if (originalSha !== null) {
      fs.writeFileSync(shaFile, originalSha, 'utf8');
    } else if (fs.existsSync(shaFile)) {
      fs.unlinkSync(shaFile);
    }
    for (const [fp, buf] of originalFiles.entries()) {
      if (buf !== null) {
        fs.writeFileSync(fp, buf);
      } else if (fs.existsSync(fp)) {
        fs.unlinkSync(fp);
      }
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exits with zero bandwidth when SHA matches and all files exist', async () => {
    const testSha = 'rank_sha_1234567890';
    saveStoredRankingsCommitSha(testSha);

    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url.includes('api.github.com')) {
        return { data: [{ sha: testSha }] };
      }
      throw new Error(`Unexpected url: ${url}`);
    });

    fs.mkdirSync(rankingsDir, { recursive: true });
    for (const file of Object.values(LEAGUE_FILES)) {
      fs.writeFileSync(path.resolve(rankingsDir, file), JSON.stringify([{ speciesId: 'test', score: 90, moveset: [] }]));
    }

    const result = await checkAndSyncPvPokeRankings(false);
    expect(result.updated).toBe(false);
    expect(result.sha).toBe(testSha);
  });

  it('loads stored rankings correctly from disk', () => {
    const greatRankings = loadStoredLeagueRankings('great');
    expect(greatRankings).toBeDefined();
    expect(Array.isArray(greatRankings)).toBe(true);
  });
});
