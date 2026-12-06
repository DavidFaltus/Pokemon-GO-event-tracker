import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  getStoredCommitSha,
  saveStoredCommitSha,
  checkAndSyncPvPokeGamemaster
} from './pvpokeGamemasterService';
import axios from 'axios';

vi.mock('axios');

describe('PvPoke Gamemaster Service', () => {
  const dataDir = path.resolve(__dirname, '../../data');
  const shaFile = path.resolve(dataDir, '.gamemaster_sha');
  const cacheFile = path.resolve(dataDir, 'pvpoke_gamemaster_cache.json');

  let originalSha: string | null = null;
  let originalCache: Buffer | null = null;

  beforeAll(() => {
    if (fs.existsSync(shaFile)) originalSha = fs.readFileSync(shaFile, 'utf8');
    if (fs.existsSync(cacheFile)) originalCache = fs.readFileSync(cacheFile);
  });

  afterAll(() => {
    if (originalSha !== null) {
      fs.writeFileSync(shaFile, originalSha, 'utf8');
    } else if (fs.existsSync(shaFile)) {
      fs.unlinkSync(shaFile);
    }
    if (originalCache !== null) {
      fs.writeFileSync(cacheFile, originalCache);
    } else if (fs.existsSync(cacheFile)) {
      fs.unlinkSync(cacheFile);
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('saves and retrieves stored commit SHA', () => {
    const testSha = 'abc1234567890';
    saveStoredCommitSha(testSha);
    expect(getStoredCommitSha()).toBe(testSha);
  });

  it('performs zero-bandwidth exit when commit SHA is unchanged and cache exists', async () => {
    const currentSha = 'test_sha_match';
    saveStoredCommitSha(currentSha);

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(cacheFile, JSON.stringify({ moves: [] }), 'utf8');

    vi.mocked(axios.get).mockResolvedValueOnce({
      data: [{ sha: currentSha }]
    });

    const res = await checkAndSyncPvPokeGamemaster(false);
    expect(res.updated).toBe(false);
    expect(res.sha).toBe(currentSha);
    expect(axios.get).toHaveBeenCalledTimes(1);
  });
});
