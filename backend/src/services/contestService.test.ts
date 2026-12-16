import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { dataStore } from '../dataStore';
import {
  CONTESTS_STORE_KEY,
  DEFAULT_PROD_CONTESTS_BASE_URL,
  type ContestStoreState,
  verifyContestCredentials,
  issueContestAdminToken,
  isValidContestAdminToken,
  loadContestStore,
  saveContestStore,
  upsertContest,
  deleteContest,
  getPublicContestsData,
  addContestEntry,
  deleteContestEntry,
  drawContestWinners,
  updateContestHubSettings,
  submitInventoryComboEntry,
  submitStatsDeltaBaseline,
  submitStatsDeltaFinal,
  submitBingoContestEntry,
  sanitizeBingoConfig,
  evaluateBingoBoard,
  getPublicTrainerEntryStatus,
  updateContestEntryStatus,
  syncContestsFromProduction,
} from './contestService';

describe('Contest Service', () => {
  const originalUser = process.env.CONTEST_ADMIN_USERNAME;
  const originalPass = process.env.CONTEST_ADMIN_PASSWORD;
  const originalUsers = process.env.CONTEST_ADMIN_USERS;
  let initialLocalStore: ContestStoreState | null = null;

  beforeAll(async () => {
    initialLocalStore = await dataStore.get<ContestStoreState>(CONTESTS_STORE_KEY);
  });

  afterAll(async () => {
    if (initialLocalStore !== null) {
      await dataStore.set(CONTESTS_STORE_KEY, initialLocalStore);
    } else {
      await dataStore.delete(CONTESTS_STORE_KEY);
    }
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await dataStore.delete(CONTESTS_STORE_KEY);
    delete process.env.CONTEST_ADMIN_USERNAME;
    delete process.env.CONTEST_ADMIN_PASSWORD;
    delete process.env.CONTEST_ADMIN_USERS;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await dataStore.delete(CONTESTS_STORE_KEY);
    if (originalUser !== undefined) process.env.CONTEST_ADMIN_USERNAME = originalUser;
    else delete process.env.CONTEST_ADMIN_USERNAME;
    if (originalPass !== undefined) process.env.CONTEST_ADMIN_PASSWORD = originalPass;
    else delete process.env.CONTEST_ADMIN_PASSWORD;
    if (originalUsers !== undefined) process.env.CONTEST_ADMIN_USERS = originalUsers;
    else delete process.env.CONTEST_ADMIN_USERS;
  });

  describe('Dedicated username/password authentication', () => {
    it('verifies default fallback credentials and rejects wrong username or password', () => {
      expect(verifyContestCredentials('admin', 'admin123')).toBe(true);
      expect(verifyContestCredentials('ADMIN', 'admin123')).toBe(true);
      expect(verifyContestCredentials('admin', 'wrong-pass')).toBe(false);
      expect(verifyContestCredentials('wrong-user', 'admin123')).toBe(false);
    });

    it('honors CONTEST_ADMIN_USERNAME and CONTEST_ADMIN_PASSWORD env overrides', () => {
      process.env.CONTEST_ADMIN_USERNAME = 'brno-leader';
      process.env.CONTEST_ADMIN_PASSWORD = 'SecretPassword#42';

      expect(verifyContestCredentials('brno-leader', 'SecretPassword#42')).toBe(true);
      expect(verifyContestCredentials('admin', 'admin123')).toBe(false);

      const token = issueContestAdminToken('brno-leader');
      expect(isValidContestAdminToken(token)).toBe(true);
      expect(isValidContestAdminToken(`${token}x`)).toBe(false);
      expect(isValidContestAdminToken('invalid.token')).toBe(false);
    });

    it('supports multiple accounts via CONTEST_ADMIN_USERS (pair list and JSON) and revokes removed users', () => {
      process.env.CONTEST_ADMIN_USERS = 'david:HesloDavid1!,petr:HesloPetr2!';

      expect(verifyContestCredentials('david', 'HesloDavid1!')).toBe(true);
      expect(verifyContestCredentials('petr', 'HesloPetr2!')).toBe(true);
      expect(verifyContestCredentials('david', 'HesloPetr2!')).toBe(false);
      expect(verifyContestCredentials('admin', 'admin123')).toBe(false);

      const davidToken = issueContestAdminToken('david');
      const petrToken = issueContestAdminToken('petr');
      expect(isValidContestAdminToken(davidToken)).toBe(true);
      expect(isValidContestAdminToken(petrToken)).toBe(true);

      // Removing petr immediately invalidates petr's token while david stays valid
      process.env.CONTEST_ADMIN_USERS = JSON.stringify({ david: 'HesloDavid1!', jana: 'Tajne3#' });
      expect(isValidContestAdminToken(davidToken)).toBe(true);
      expect(isValidContestAdminToken(petrToken)).toBe(false);
      expect(verifyContestCredentials('jana', 'Tajne3#')).toBe(true);
    });
  });

  describe('Contest CRUD, entries & raffle draw', () => {
    it('creates, updates, filters drafts from public endpoint, and deletes contests', async () => {
      await updateContestHubSettings({
        groupName: 'PoGo Praha',
        hubTitle: 'Pražské soutěže',
        hubSubtitle: 'Testovací podtitul',
      });

      const { contest: draft } = await upsertContest({
        title: 'Skrytý koncept',
        description: 'Jen pro adminy',
        status: 'draft',
      });

      const { contest: active } = await upsertContest({
        title: 'Community Day Shiny Lov',
        description: 'Chyť nejvíce shiny Pokémonů!',
        rules: ['Screenshot v chatu', 'Platí jen dnešní chycení'],
        prizes: ['1. místo: 500 PokéCoins', '2. místo: Kód na Inkubátor'],
        status: 'active',
        registrationEnabled: true,
        motif: { mode: 'pokemon', pokemonDexId: 384, pokemonName: 'Rayquaza', shiny: true },
      });

      const pub = await getPublicContestsData();
      expect(pub.settings.groupName).toBe('PoGo Praha');
      expect(pub.contests).toHaveLength(1);
      expect(pub.contests[0].id).toBe(active.id);
      expect(pub.contests[0].motif.pokemonDexId).toBe(384);
      expect(pub.contests[0].motif.shiny).toBe(true);

      const deleted = await deleteContest(draft.id);
      expect(deleted).toBe(true);
    });

    it('handles participant registration, duplicate prevention, and fair winner draw', async () => {
      const { contest } = await upsertContest({
        title: 'Raid Hodina Tipovačka',
        description: 'Přihlas se do slosování.',
        prizes: ['Hlavní výhra: Lure Module', 'Cena útěchy: Samolepky'],
        status: 'active',
        registrationEnabled: true,
        requireAnswer: true,
        answerPrompt: 'Jaký je tvůj oblíbený Pokémon?',
      });

      await expect(
        addContestEntry(contest.id, { trainerName: 'Ash' })
      ).rejects.toThrow('odpověď');

      const e1 = await addContestEntry(contest.id, {
        trainerName: 'AshKetchum',
        trainerCode: '123456789012',
        answer: 'Pikachu',
      });
      expect(e1.trainerCode).toBe('1234 5678 9012');

      // Duplicate trainer name (case-insensitive) should be rejected
      await expect(
        addContestEntry(contest.id, { trainerName: 'ashketchum', answer: 'Charizard' })
      ).rejects.toThrow('již přihlášen');

      await addContestEntry(contest.id, { trainerName: 'Misty', answer: 'Starmie' });
      await addContestEntry(contest.id, { trainerName: 'Brock', answer: 'Onix' });

      const draw1 = await drawContestWinners(contest.id, {
        count: 2,
        excludeExistingWinners: true,
        saveToWinners: true,
      });

      expect(draw1.totalEligible).toBe(3);
      expect(draw1.drawn).toHaveLength(2);
      expect(draw1.drawn[0].place).toBe(1);
      expect(draw1.drawn[0].prize).toBe('Hlavní výhra: Lure Module');
      expect(draw1.drawn[1].place).toBe(2);
      expect(draw1.contest.winners).toHaveLength(2);

      // Next draw with excludeExistingWinners should only have 1 eligible left
      const draw2 = await drawContestWinners(contest.id, {
        count: 5,
        excludeExistingWinners: true,
        saveToWinners: true,
      });
      expect(draw2.totalEligible).toBe(1);
      expect(draw2.drawn).toHaveLength(1);
      expect(draw2.contest.winners).toHaveLength(3);

      // Delete an entry
      const removed = await deleteContestEntry(contest.id, e1.id);
      expect(removed).toBe(true);
    });

    it('runs 2-phase Stats Delta challenge (case-insensitive pairing, thresholds, negative rejection, approved-only draw)', async () => {
      const now = Date.now();
      const { contest } = await upsertContest({
        title: 'Výzva statistik',
        description: 'Splň alespoň 2 ze 3 statistik.',
        status: 'active',
        contestType: 'stats_delta',
        showQualifiedList: true,
        startDate: new Date(now + 3600_000).toISOString(),
        endDate: new Date(now + 7200_000).toISOString(),
        statsDeltaConfig: {
          matchMode: 'min_count',
          minMetricsRequired: 2,
          metrics: [
            { id: 'distance_walked', label: 'Distance walked', unit: 'km', enabled: true, threshold: 5, allowDecimal: true },
            { id: 'pokemon_caught', label: 'Pokémon caught', unit: 'ks', enabled: true, threshold: 50 },
            { id: 'custom_raids', label: 'Vyhrané raidy', unit: 'ks', enabled: true, threshold: 3, isCustom: true },
          ],
        },
      });

      // Phase 1: Ash & Misty submit baselines
      const ashBase = await submitStatsDeltaBaseline(contest.id, {
        trainerName: 'AshKetchum',
        values: { distance_walked: 100.5, pokemon_caught: 1000, custom_raids: 10 },
      });
      expect(ashBase.statsPhase).toBe('baseline_only');
      expect(ashBase.status).toBe('pending_review');
      expect(ashBase.submissionToken).toBeTruthy();

      const mistyBase = await submitStatsDeltaBaseline(contest.id, {
        trainerName: 'Misty',
        values: { distance_walked: 50, pokemon_caught: 500, custom_raids: 5 },
      });

      // Missing or wrong submissionToken must be rejected (BE-009 takeover prevention)
      await expect(
        submitStatsDeltaFinal(contest.id, {
          trainerName: 'ashketchum',
          values: { distance_walked: 120, pokemon_caught: 1200, custom_raids: 20 },
        })
      ).rejects.toThrow('submissionToken');

      await expect(
        submitStatsDeltaFinal(contest.id, {
          trainerName: 'ashketchum',
          submissionToken: 'wrong-token-value',
          values: { distance_walked: 120, pokemon_caught: 1200, custom_raids: 20 },
        })
      ).rejects.toThrow('submissionToken');

      // Negative delta is rejected without locking
      await expect(
        submitStatsDeltaFinal(contest.id, {
          trainerName: 'ashketchum', // case-insensitive!
          submissionToken: ashBase.submissionToken,
          values: { distance_walked: 99, pokemon_caught: 1060, custom_raids: 14 },
        })
      ).rejects.toThrow('nižší než startovní');

      // Ash qualifies (meets 2 of 3: pokemon_caught +60, custom_raids +4)
      const ashFinal = await submitStatsDeltaFinal(contest.id, {
        trainerName: 'ASHKETCHUM',
        submissionToken: ashBase.submissionToken,
        values: { distance_walked: 102.0, pokemon_caught: 1060, custom_raids: 14 },
      });
      expect(ashFinal.status).toBe('approved');
      expect(ashFinal.deltas?.pokemon_caught).toBe(60);
      expect(ashFinal.metMetrics).toEqual(['pokemon_caught', 'custom_raids']);

      // Re-submitting Phase 2 after completion is locked
      await expect(
        submitStatsDeltaFinal(contest.id, {
          trainerName: 'AshKetchum',
          submissionToken: ashBase.submissionToken,
          values: { distance_walked: 200, pokemon_caught: 2000, custom_raids: 50 },
        })
      ).rejects.toThrow('uzamčeny');

      // Misty fails (meets only 1 of 3)
      const mistyFinal = await submitStatsDeltaFinal(contest.id, {
        trainerName: 'misty',
        submissionToken: mistyBase.submissionToken,
        values: { distance_walked: 56, pokemon_caught: 510, custom_raids: 5 },
      });
      expect(mistyFinal.status).toBe('rejected');

      // Raffle must ONLY draw from approved entries (Ash, never Misty!)
      const draw = await drawContestWinners(contest.id, { count: 5, saveToWinners: false });
      expect(draw.totalEligible).toBe(1);
      expect(draw.drawn[0].trainerName).toBe('AshKetchum');

      // Public participants list exposes ALL entries with their current status sorted approved -> rejected
      const pubBeforeOverride = await getPublicContestsData();
      expect(pubBeforeOverride.contests[0].participants).toEqual([
        { trainerName: 'AshKetchum', status: 'approved', statsPhase: 'completed' },
        { trainerName: 'Misty', status: 'rejected', statsPhase: 'completed' },
      ]);

      // Admin manual override can approve Misty
      const overridden = await updateContestEntryStatus(contest.id, mistyFinal.id, 'approved');
      expect(overridden?.status).toBe('approved');

      const pub = await getPublicContestsData();
      expect(pub.contests[0].qualifiedCount).toBe(2);
      expect(pub.contests[0].qualifiedTrainers).toContain('AshKetchum');
      expect(pub.contests[0].qualifiedTrainers).toContain('Misty');
    });

    it('blocks Stats Delta Phase 1 between startDate and endDate while allowing Phase 2, and blocks Inventory Combo outside startDate..endDate', async () => {
      const now = Date.now();
      const { contest: statsContest } = await upsertContest({
        title: 'Časované statistiky',
        description: 'Test časování fází',
        status: 'active',
        contestType: 'stats_delta',
        startDate: new Date(now + 3600_000).toISOString(),
        endDate: new Date(now + 7200_000).toISOString(),
        statsDeltaConfig: {
          matchMode: 'all',
          minMetricsRequired: 1,
          metrics: [
            { id: 'pokemon_caught', label: 'Pokémon caught', unit: 'ks', enabled: true, threshold: 10 },
          ],
        },
      });

      // Phase 1 succeeds before startDate
      const brockBase = await submitStatsDeltaBaseline(statsContest.id, {
        trainerName: 'Brock',
        values: { pokemon_caught: 100 },
      });

      // Move startDate into the past (now between Phase 1 and Phase 2)
      await upsertContest(
        {
          ...statsContest,
          startDate: new Date(now - 60_000).toISOString(),
        },
        statsContest.id
      );

      // New Phase 1 submission must be rejected
      await expect(
        submitStatsDeltaBaseline(statsContest.id, {
          trainerName: 'LatePlayer',
          values: { pokemon_caught: 50 },
        })
      ).rejects.toThrow('1. fáze');

      // Phase 2 submission for Brock still succeeds before endDate
      const brockFinal = await submitStatsDeltaFinal(statsContest.id, {
        trainerName: 'Brock',
        submissionToken: brockBase.submissionToken,
        values: { pokemon_caught: 120 },
      });
      expect(brockFinal.status).toBe('approved');

      // Inventory Combo before startDate must be rejected
      const { contest: invFuture } = await upsertContest({
        title: 'Budoucí štafeta',
        description: 'Ještě nezačala',
        status: 'active',
        contestType: 'inventory_combo',
        startDate: new Date(now + 3600_000).toISOString(),
        endDate: new Date(now + 7200_000).toISOString(),
        inventoryComboConfig: { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true },
      });

      await expect(
        submitInventoryComboEntry(invFuture.id, {
          trainerName: 'EarlyBird',
          screenshotDataUrl: 'data:image/png;base64,AAAA',
        })
      ).rejects.toThrow('ještě nebylo otevřeno');

      // Inventory Combo after endDate must be rejected
      const { contest: invPast } = await upsertContest({
        title: 'Skončená štafeta',
        description: 'Už skončila',
        status: 'active',
        contestType: 'inventory_combo',
        startDate: new Date(now - 7200_000).toISOString(),
        endDate: new Date(now - 60_000).toISOString(),
        inventoryComboConfig: { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true },
      });

      await expect(
        submitInventoryComboEntry(invPast.id, {
          trainerName: 'LateBird',
          screenshotDataUrl: 'data:image/png;base64,AAAA',
        })
      ).rejects.toThrow('již vypršel');

      // Duplicate nickname (case-insensitive) on active Inventory Combo must be rejected
      const { contest: invActive } = await upsertContest({
        title: 'Aktivní štafeta',
        description: 'Právě běží',
        status: 'active',
        contestType: 'inventory_combo',
        startDate: new Date(now - 60_000).toISOString(),
        endDate: new Date(now + 3600_000).toISOString(),
        inventoryComboConfig: { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true },
      });

      await addContestEntry(invActive.id, { trainerName: 'AshKetchum' }, { addedByAdmin: true });

      await expect(
        submitInventoryComboEntry(invActive.id, {
          trainerName: '  ashketchum  ',
          screenshotDataUrl: 'data:image/png;base64,AAAA',
        })
      ).rejects.toThrow('Povolen je 1 pokus');
    });

    it('purges screenshotUrl from all entries when archiving a contest to finished while preserving metadata, winners, and other active contests', async () => {
      const { contest: targetContest } = await upsertContest({
        title: 'Inventářová štafeta – Archivace',
        description: 'Test automatického smazání screenshotů při archivaci.',
        prizes: ['1. místo: 500 PokéCoins'],
        status: 'active',
        contestType: 'inventory_combo',
        inventoryComboConfig: {
          ruleMode: 'specific_pokemon',
          comboLength: 3,
          requiredPokemon: ['Cryogonal'],
          requireAge0: true,
        },
      });

      const { contest: otherActiveContest } = await upsertContest({
        title: 'Jiná aktivní štafeta',
        description: 'Zůstává aktivní včetně screenshotů.',
        status: 'active',
        contestType: 'inventory_combo',
        inventoryComboConfig: {
          ruleMode: 'alphabetical',
          comboLength: 3,
          requireAge0: true,
        },
      });

      const ocrMetaApproved = {
        provider: 'google_vision' as const,
        detectedPokemon: ['Cryogonal', 'Cryogonal', 'Cryogonal'],
        matchedSequence: ['Cryogonal', 'Cryogonal', 'Cryogonal'],
        matchedDirection: 'forward' as const,
        age0Detected: true,
        rawTextSnippet: 'age0 Cryogonal Cryogonal Cryogonal',
        checkedAt: '2026-12-06T10:00:00.000Z',
      };

      const ocrMetaPending = {
        provider: 'google_vision' as const,
        detectedPokemon: ['Cryogonal', 'Pikachu'],
        age0Detected: true,
        rawTextSnippet: 'age0 Cryogonal Pikachu',
        checkedAt: '2026-12-06T10:05:00.000Z',
      };

      const otherScreenshot = 'data:image/webp;base64,OTHR1234';

      const store = await loadContestStore({ forceCloud: false });
      store.entries.push(
        {
          id: 'entry-target-1',
          contestId: targetContest.id,
          trainerName: 'AshKetchum',
          createdAt: '2026-12-06T10:00:00.000Z',
          status: 'approved',
          statusReason: 'Splněno: 3× Cryogonal s filtrem age0.',
          screenshotUrl: 'data:image/jpeg;base64,AAAA1111',
          ocrResult: ocrMetaApproved,
        },
        {
          id: 'entry-target-2',
          contestId: targetContest.id,
          trainerName: 'Misty',
          createdAt: '2026-12-06T10:05:00.000Z',
          status: 'pending_review',
          statusReason: 'Čeká na ruční kontrolu.',
          screenshotUrl: 'data:image/png;base64,BBBB2222',
          ocrResult: ocrMetaPending,
        },
        {
          id: 'entry-other-1',
          contestId: otherActiveContest.id,
          trainerName: 'Brock',
          createdAt: '2026-12-06T10:06:00.000Z',
          status: 'approved',
          statusReason: 'Splněno: abecední řada.',
          screenshotUrl: otherScreenshot,
          ocrResult: {
            provider: 'google_vision',
            detectedPokemon: ['Abra', 'Bellsprout', 'Caterpie'],
            matchedSequence: ['Abra', 'Bellsprout', 'Caterpie'],
            matchedDirection: 'forward',
            age0Detected: true,
            checkedAt: '2026-12-06T10:06:00.000Z',
          },
        }
      );
      await saveContestStore(store);

      // Draw and persist a winner before archiving
      const draw = await drawContestWinners(targetContest.id, {
        count: 1,
        saveToWinners: true,
      });
      expect(draw.contest.winners).toHaveLength(1);
      expect(draw.contest.winners[0].trainerName).toBe('AshKetchum');

      // Archive the target contest (move to 'finished')
      const { contest: archived } = await upsertContest(
        {
          title: targetContest.title,
          description: targetContest.description,
          prizes: targetContest.prizes,
          contestType: targetContest.contestType,
          inventoryComboConfig: targetContest.inventoryComboConfig,
          status: 'finished',
        },
        targetContest.id
      );

      expect(archived.status).toBe('finished');
      expect(archived.winners).toHaveLength(1);
      expect(archived.winners[0].trainerName).toBe('AshKetchum');

      const afterArchive = await loadContestStore({ forceCloud: false });
      const targetEntries = afterArchive.entries.filter((e) => e.contestId === targetContest.id);
      expect(targetEntries).toHaveLength(2);

      const ashEntry = targetEntries.find((e) => e.id === 'entry-target-1');
      expect(ashEntry).toBeDefined();
      expect(ashEntry?.screenshotUrl).toBeUndefined();
      expect('screenshotUrl' in (ashEntry as object)).toBe(false);
      expect(ashEntry?.trainerName).toBe('AshKetchum');
      expect(ashEntry?.status).toBe('approved');
      expect(ashEntry?.statusReason).toBe('Splněno: 3× Cryogonal s filtrem age0.');
      expect(ashEntry?.ocrResult).toEqual(ocrMetaApproved);

      const mistyEntry = targetEntries.find((e) => e.id === 'entry-target-2');
      expect(mistyEntry).toBeDefined();
      expect(mistyEntry?.screenshotUrl).toBeUndefined();
      expect('screenshotUrl' in (mistyEntry as object)).toBe(false);
      expect(mistyEntry?.trainerName).toBe('Misty');
      expect(mistyEntry?.status).toBe('pending_review');
      expect(mistyEntry?.ocrResult).toEqual(ocrMetaPending);

      // Entries belonging to other active contests MUST keep their screenshotUrl untouched
      const otherEntry = afterArchive.entries.find((e) => e.id === 'entry-other-1');
      expect(otherEntry).toBeDefined();
      expect(otherEntry?.screenshotUrl).toBe(otherScreenshot);
      expect(otherEntry?.trainerName).toBe('Brock');

      // Deleting a contest completely removes the contest and all of its entries (including screenshots)
      const deleted = await deleteContest(otherActiveContest.id);
      expect(deleted).toBe(true);

      const afterDelete = await loadContestStore({ forceCloud: false });
      expect(afterDelete.contests.find((c) => c.id === otherActiveContest.id)).toBeUndefined();
      expect(afterDelete.entries.filter((e) => e.contestId === otherActiveContest.id)).toHaveLength(0);
      // Archived contest and its metadata-only entries remain intact
      expect(afterDelete.contests.find((c) => c.id === targetContest.id)?.winners).toHaveLength(1);
      expect(afterDelete.entries.filter((e) => e.contestId === targetContest.id)).toHaveLength(2);
    });
  });

  describe('Interactive Bingo template', () => {
    it('sanitizes 3x3, 4x4, and 5x5 Bingo configs and disables freeCenter on 4x4', async () => {
      const { contest: c3 } = await upsertContest({
        title: 'Bingo 3x3',
        description: 'Klasické 3x3 bingo',
        status: 'active',
        contestType: 'bingo',
        registrationEnabled: false, // should be forced true for bingo
        bingoConfig: {
          gridSize: 3,
          freeCenter: true,
          winMode: 'lines',
          requiredLines: 99, // clamped to 3*2+2 = 8
          shufflePerTrainer: false,
          tiles: [
            { id: 'custom-a', label: '  Chyť Shiny  ' },
            { id: 'custom-b', label: 'A'.repeat(150) },
            { id: 'custom-c', label: '' },
            { id: 'custom-d', label: 'Vyhraj Raid' },
            { id: 'custom-e', label: '' }, // center tile -> FREE
          ],
        },
      });

      expect(c3.registrationEnabled).toBe(true);
      expect(c3.bingoConfig?.gridSize).toBe(3);
      expect(c3.bingoConfig?.freeCenter).toBe(true);
      expect(c3.bingoConfig?.requiredLines).toBe(8);
      expect(c3.bingoConfig?.tiles).toHaveLength(9);
      expect(c3.bingoConfig?.tiles[0]).toEqual({ id: 'tile-1', label: 'Chyť Shiny' });
      expect(c3.bingoConfig?.tiles[1].label).toHaveLength(100);
      expect(c3.bingoConfig?.tiles[2]).toEqual({ id: 'tile-3', label: 'Úkol #3' });
      expect(c3.bingoConfig?.tiles[4]).toEqual({ id: 'tile-5', label: 'FREE' });
      expect(c3.bingoConfig?.tiles[8]).toEqual({ id: 'tile-9', label: 'Úkol #9' });

      // 4x4 forces freeCenter to false and clamps requiredLines to 10
      const cfg4 = sanitizeBingoConfig({
        gridSize: 4,
        freeCenter: true,
        winMode: 'lines',
        requiredLines: 50,
        shufflePerTrainer: true,
        tiles: [],
      });
      expect(cfg4.gridSize).toBe(4);
      expect(cfg4.freeCenter).toBe(false);
      expect(cfg4.requiredLines).toBe(10);
      expect(cfg4.tiles).toHaveLength(16);
      expect(cfg4.tiles[0].id).toBe('tile-1');
      expect(cfg4.tiles[15].id).toBe('tile-16');

      // 5x5 keeps freeCenter and clamps requiredLines to 12
      const cfg5 = sanitizeBingoConfig({
        gridSize: 5,
        freeCenter: true,
        winMode: 'blackout',
        requiredLines: 0,
        tiles: [],
      });
      expect(cfg5.gridSize).toBe(5);
      expect(cfg5.freeCenter).toBe(true);
      expect(cfg5.winMode).toBe('blackout');
      expect(cfg5.requiredLines).toBe(1);
      expect(cfg5.tiles).toHaveLength(25);
      expect(cfg5.tiles[12]).toEqual({ id: 'tile-13', label: 'FREE' });

      // Invalid gridSize falls back to 3
      const cfgInvalid = sanitizeBingoConfig({ gridSize: 7 });
      expect(cfgInvalid.gridSize).toBe(3);
      expect(cfgInvalid.tiles).toHaveLength(9);
    });

    it('evaluates rows, columns, diagonals, freeCenter, multi-line, and blackout accurately', () => {
      const cfg3 = sanitizeBingoConfig({
        gridSize: 3,
        freeCenter: true,
        winMode: 'lines',
        requiredLines: 1,
        shufflePerTrainer: false,
        tiles: Array.from({ length: 9 }, (_, i) => ({
          id: `tile-${i + 1}`,
          label: i === 4 ? '' : `Task ${i + 1}`,
        })),
      });

      // Top row (0, 1, 2) + auto-checked center (4)
      const rowEval = evaluateBingoBoard(cfg3, [0, 1, 2]);
      expect(rowEval.validOrder).toBe(true);
      expect(rowEval.qualified).toBe(true);
      expect(rowEval.submission.completedLines).toBe(1);
      expect(rowEval.submission.completedLineTypes).toEqual(['Řádek 1']);
      expect(rowEval.submission.checkedIndices).toEqual([0, 1, 2, 4]);
      expect(rowEval.submission.totalChecked).toBe(4);
      expect(rowEval.reason).toContain('Splněno Bingo!');

      // Main diagonal (0, 8) succeeds because center (4) is forced checked by freeCenter
      const diagEval = evaluateBingoBoard(cfg3, [0, 8]);
      expect(diagEval.qualified).toBe(true);
      expect(diagEval.submission.completedLineTypes).toEqual(['Diagonála ↘']);

      // Anti-diagonal (2, 6) succeeds with freeCenter
      const antiDiagEval = evaluateBingoBoard(cfg3, [2, 6]);
      expect(antiDiagEval.qualified).toBe(true);
      expect(antiDiagEval.submission.completedLineTypes).toEqual(['Diagonála ↙']);

      // Column 2 (1, 7) + center (4)
      const colEval = evaluateBingoBoard(cfg3, [1, 7]);
      expect(colEval.qualified).toBe(true);
      expect(colEval.submission.completedLineTypes).toEqual(['Sloupec 2']);

      // Multi-line requirement: 2 lines required
      const cfgMulti = { ...cfg3, requiredLines: 2 };
      const oneLineOnly = evaluateBingoBoard(cfgMulti, [0, 1, 2]);
      expect(oneLineOnly.qualified).toBe(false);
      expect(oneLineOnly.reason).toContain('alespoň 2 řady');

      // Row 1 (0,1,2) + Column 1 (0,3,6) + Anti-diagonal (2,4,6 via freeCenter) -> 3 lines
      const threeLines = evaluateBingoBoard(cfgMulti, [0, 1, 2, 3, 6]);
      expect(threeLines.qualified).toBe(true);
      expect(threeLines.submission.completedLines).toBe(3);
      expect(threeLines.submission.completedLineTypes).toEqual([
        'Řádek 1',
        'Sloupec 1',
        'Diagonála ↙',
      ]);

      // Without freeCenter, Row 1 + Column 1 gives strictly 2 lines
      const twoLinesNoFree = evaluateBingoBoard(
        { ...cfgMulti, freeCenter: false },
        [0, 1, 2, 3, 6]
      );
      expect(twoLinesNoFree.qualified).toBe(true);
      expect(twoLinesNoFree.submission.completedLines).toBe(2);
      expect(twoLinesNoFree.submission.completedLineTypes).toEqual(['Řádek 1', 'Sloupec 1']);

      // 4x4 does not auto-check any center tile and detects 4-tile diagonal
      const cfg4 = sanitizeBingoConfig({
        gridSize: 4,
        freeCenter: true,
        winMode: 'lines',
        requiredLines: 1,
        tiles: [],
      });
      const eval4Incomplete = evaluateBingoBoard(cfg4, [0, 5, 10]);
      expect(eval4Incomplete.qualified).toBe(false);
      expect(eval4Incomplete.submission.totalChecked).toBe(3);

      const eval4Diag = evaluateBingoBoard(cfg4, [0, 5, 10, 15]);
      expect(eval4Diag.qualified).toBe(true);
      expect(eval4Diag.submission.completedLineTypes).toEqual(['Diagonála ↘']);

      // Blackout mode
      const cfgBlackout = { ...cfg3, winMode: 'blackout' as const };
      const almostBlackout = evaluateBingoBoard(cfgBlackout, [0, 1, 2, 3, 5, 6, 7]);
      expect(almostBlackout.qualified).toBe(false);
      expect(almostBlackout.submission.totalChecked).toBe(8);
      expect(almostBlackout.reason).toContain('chybí ještě 1 z 9');

      const fullBlackout = evaluateBingoBoard(cfgBlackout, [0, 1, 2, 3, 5, 6, 7, 8]);
      expect(fullBlackout.qualified).toBe(true);
      expect(fullBlackout.submission.totalChecked).toBe(9);
      expect(fullBlackout.submission.completedLines).toBe(8);
      expect(fullBlackout.reason).toContain('Blackout Bingo');
    });

    it('validates shuffled tileOrder permutations and rejects forged orders', () => {
      const cfgShuffle = sanitizeBingoConfig({
        gridSize: 3,
        freeCenter: false,
        winMode: 'lines',
        requiredLines: 1,
        shufflePerTrainer: true,
        tiles: Array.from({ length: 9 }, (_, i) => ({
          id: `tile-${i + 1}`,
          label: `Úkol ${i + 1}`,
        })),
      });

      const validShuffledOrder = [
        'tile-9', 'tile-8', 'tile-7',
        'tile-6', 'tile-5', 'tile-4',
        'tile-3', 'tile-2', 'tile-1',
      ];
      const ok = evaluateBingoBoard(cfgShuffle, [0, 1, 2], validShuffledOrder);
      expect(ok.validOrder).toBe(true);
      expect(ok.qualified).toBe(true);
      expect(ok.submission.tileOrder).toEqual(validShuffledOrder);
      expect(ok.submission.checkedLabels).toEqual(['Úkol 9', 'Úkol 8', 'Úkol 7']);

      // Forged: duplicate tile IDs
      const dupOrder = [
        'tile-1', 'tile-1', 'tile-3',
        'tile-4', 'tile-5', 'tile-6',
        'tile-7', 'tile-8', 'tile-9',
      ];
      const badDup = evaluateBingoBoard(cfgShuffle, [0, 1, 2], dupOrder);
      expect(badDup.validOrder).toBe(false);
      expect(badDup.qualified).toBe(false);

      // Forged: unknown tile ID
      const unknownOrder = [
        'tile-1', 'tile-2', 'tile-999',
        'tile-4', 'tile-5', 'tile-6',
        'tile-7', 'tile-8', 'tile-9',
      ];
      const badUnknown = evaluateBingoBoard(cfgShuffle, [0, 1, 2], unknownOrder);
      expect(badUnknown.validOrder).toBe(false);
      expect(badUnknown.qualified).toBe(false);

      // Forged: wrong length
      const shortOrder = ['tile-1', 'tile-2', 'tile-3'];
      const badShort = evaluateBingoBoard(cfgShuffle, [0, 1, 2], shortOrder);
      expect(badShort.validOrder).toBe(false);

      // When shufflePerTrainer is false, canonical order is always used
      const cfgNoShuffle = { ...cfgShuffle, shufflePerTrainer: false };
      const canonicalEval = evaluateBingoBoard(cfgNoShuffle, [0, 1, 2], validShuffledOrder);
      expect(canonicalEval.validOrder).toBe(true);
      expect(canonicalEval.submission.tileOrder[0]).toBe('tile-1');
      expect(canonicalEval.submission.checkedLabels).toEqual(['Úkol 1', 'Úkol 2', 'Úkol 3']);
    });

    it('submits qualified Bingo card, auto-approves into raffle, rejects duplicates/unqualified/forged/window errors', async () => {
      const now = Date.now();
      const { contest } = await upsertContest({
        title: 'Komunitní PoGo Bingo',
        description: 'Splň alespoň 1 řadu na 3×3 kartě.',
        prizes: ['1. místo: 500 PokéCoins'],
        status: 'active',
        contestType: 'bingo',
        showQualifiedList: true,
        requireContact: true,
        startDate: new Date(now - 60_000).toISOString(),
        endDate: new Date(now + 3600_000).toISOString(),
        bingoConfig: {
          gridSize: 3,
          freeCenter: true,
          winMode: 'lines',
          requiredLines: 1,
          shufflePerTrainer: true,
          tiles: Array.from({ length: 9 }, (_, i) => ({
            id: `tile-${i + 1}`,
            label: i === 4 ? 'FREE' : `Úkol ${i + 1}`,
          })),
        },
      });

      const validOrder = [
        'tile-9', 'tile-2', 'tile-3',
        'tile-4', 'tile-5', 'tile-6',
        'tile-7', 'tile-8', 'tile-1',
      ];

      // Missing contact rejected
      await expect(
        submitBingoContestEntry(contest.id, {
          trainerName: 'AshKetchum',
          checkedIndices: [0, 1, 2],
          tileOrder: validOrder,
        })
      ).rejects.toThrow('kontakt');

      // Forged tileOrder rejected
      await expect(
        submitBingoContestEntry(contest.id, {
          trainerName: 'AshKetchum',
          contact: '@ash',
          checkedIndices: [0, 1, 2],
          tileOrder: ['tile-1', 'tile-1', 'tile-3', 'tile-4', 'tile-5', 'tile-6', 'tile-7', 'tile-8', 'tile-9'],
        })
      ).rejects.toThrow('Neplatné rozložení Bingo karty.');

      // Unqualified board rejected
      await expect(
        submitBingoContestEntry(contest.id, {
          trainerName: 'AshKetchum',
          contact: '@ash',
          checkedIndices: [0, 1],
          tileOrder: validOrder,
        })
      ).rejects.toThrow('alespoň 1 řadu');

      // Qualified submission auto-approved
      const entry = await submitBingoContestEntry(contest.id, {
        trainerName: 'AshKetchum',
        trainerCode: '111122223333',
        contact: '@ash',
        checkedIndices: [0, 8], // diagonal with freeCenter (4)
        tileOrder: validOrder,
      });
      expect(entry.status).toBe('approved');
      expect(entry.trainerCode).toBe('1111 2222 3333');
      expect(entry.statusReason).toContain('Splněno Bingo!');
      expect(entry.bingoSubmission?.completedLines).toBe(1);
      expect(entry.bingoSubmission?.completedLineTypes).toEqual(['Diagonála ↘']);
      expect(entry.bingoSubmission?.checkedIndices).toEqual([0, 4, 8]);

      // Duplicate trainerName (case-insensitive) rejected
      await expect(
        submitBingoContestEntry(contest.id, {
          trainerName: '  ashketchum ',
          contact: '@ash',
          checkedIndices: [0, 1, 2],
          tileOrder: validOrder,
        })
      ).rejects.toThrow('už do této Bingo soutěže kartu odeslal');

      // Public status and public list reflect approved Bingo entry
      const myStatus = await getPublicTrainerEntryStatus(contest.id, 'ashketchum');
      expect(myStatus?.found).toBe(true);
      expect(myStatus?.status).toBe('approved');
      expect(myStatus?.bingoSubmission?.completedLines).toBe(1);

      const pub = await getPublicContestsData();
      expect(pub.contests[0].qualifiedCount).toBe(1);
      expect(pub.contests[0].qualifiedTrainers).toEqual(['AshKetchum']);

      // Raffle draw picks the auto-approved Bingo entry
      const draw = await drawContestWinners(contest.id, { count: 1, saveToWinners: true });
      expect(draw.totalEligible).toBe(1);
      expect(draw.drawn[0].trainerName).toBe('AshKetchum');
      expect(draw.drawn[0].prize).toBe('1. místo: 500 PokéCoins');

      // Future Bingo contest rejects early submission
      const { contest: futureBingo } = await upsertContest({
        title: 'Budoucí Bingo',
        description: 'Ještě nezačalo',
        status: 'active',
        contestType: 'bingo',
        startDate: new Date(now + 3600_000).toISOString(),
        endDate: new Date(now + 7200_000).toISOString(),
        bingoConfig: { gridSize: 3, freeCenter: false, winMode: 'lines', requiredLines: 1, shufflePerTrainer: false, tiles: [] },
      });

      await expect(
        submitBingoContestEntry(futureBingo.id, {
          trainerName: 'EarlyPlayer',
          checkedIndices: [0, 1, 2],
        })
      ).rejects.toThrow('ještě nebylo otevřeno');
    });
  });

  describe('Local-only production contest sync', () => {
    const sampleProdContest1 = {
      id: 'contest-prod-1',
      slug: 'inventarova-stafeta-cryogonal',
      title: 'Inventářová štafeta - Cryogonal',
      description: 'Chyť Cryogonala',
      rules: ['Filtr age0'],
      prizes: ['1. místo: Překvapení'],
      status: 'active',
      contestType: 'inventory_combo',
      registrationEnabled: true,
      motif: { mode: 'pokemon', pokemonDexId: 615, pokemonName: 'Cryogonal', shiny: true },
      winners: [],
      pinned: true,
      showQualifiedList: true,
      inventoryComboConfig: {
        ruleMode: 'specific_pokemon',
        comboLength: 3,
        requiredPokemon: ['Cryogonal'],
        requireAge0: true,
      },
      createdAt: '2026-11-30T15:23:25.522Z',
      updatedAt: '2026-12-06T09:30:09.628Z',
      // Public-only computed properties that MUST be stripped
      entryCount: 4,
      qualifiedCount: 3,
      qualifiedTrainers: ['Ash', 'Misty', 'Brock'],
      participants: [
        { trainerName: 'Ash', status: 'approved' },
        { trainerName: 'Misty', status: 'approved' },
      ],
    };

    const sampleProdContest2 = {
      id: 'contest-prod-2',
      slug: 'vyzva-statistik-trenera',
      title: 'Výzva statistik trenéra',
      description: 'Zapiš startovní hodnoty',
      rules: ['Stejné jméno'],
      prizes: ['1. místo: Pass'],
      status: 'finished',
      contestType: 'stats_delta',
      registrationEnabled: true,
      motif: { mode: 'pokemon', pokemonDexId: 25, pokemonName: 'Pikachu', shiny: false },
      winners: [{ id: 'w-1', trainerName: 'dawop', place: 1, drawnAt: '2026-11-25T17:51:29.246Z' }],
      pinned: false,
      showQualifiedList: true,
      statsDeltaConfig: {
        matchMode: 'min_count',
        minMetricsRequired: 2,
        metrics: [
          {
            id: 'distance_walked',
            label: 'Distance walked (Nachozeno)',
            unit: 'km',
            enabled: true,
            threshold: 1,
            allowDecimal: true,
          },
        ],
      },
      createdAt: '2026-11-25T15:44:11.987Z',
      updatedAt: '2026-11-30T15:19:20.323Z',
      entryCount: 1,
      qualifiedCount: 1,
      qualifiedTrainers: ['dawop'],
      participants: [{ trainerName: 'dawop', status: 'approved', statsPhase: 'completed' }],
    };

    it('merges production contests into empty local store, updates default settings, and strips public-only fields', async () => {
      const fetcher = vi.fn(async (url: string) => {
        expect(url).toBe(`${DEFAULT_PROD_CONTESTS_BASE_URL}/api/contests`);
        return {
          settings: {
            groupName: 'Pokémon GO komunita Hradec Králové',
            hubTitle: 'Komunitní soutěže',
            hubSubtitle: 'Ostrý popisek komunity',
            announcement: 'ETERNATUS PRO VŠECHNY',
            communityUrl: 'https://pogoevents.app',
            communityLabel: 'Web komunity',
          },
          contests: [sampleProdContest1, sampleProdContest2],
        };
      });

      const result = await syncContestsFromProduction({ fetcher });
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result.syncedCount).toBe(2);
      expect(result.addedCount).toBe(2);
      expect(result.updatedCount).toBe(0);
      expect(result.totalContests).toBe(2);
      expect(result.sourceUrl).toBe(`${DEFAULT_PROD_CONTESTS_BASE_URL}/api/contests`);

      const stored = await loadContestStore({ forceCloud: false });
      expect(stored.settings.groupName).toBe('Pokémon GO komunita Hradec Králové');
      expect(stored.settings.announcement).toBe('ETERNATUS PRO VŠECHNY');
      expect(stored.contests).toHaveLength(2);

      const storedFirst = stored.contests[0] as any;
      expect(storedFirst.id).toBe('contest-prod-1');
      expect('entryCount' in storedFirst).toBe(false);
      expect('qualifiedCount' in storedFirst).toBe(false);
      expect('qualifiedTrainers' in storedFirst).toBe(false);
      expect('participants' in storedFirst).toBe(false);

      // normalizeContestItem strips legacy Czech suffix from statsDeltaConfig metrics
      const storedSecond = stored.contests[1];
      expect(storedSecond.statsDeltaConfig?.metrics[0].label).toBe('Distance walked');
    });

    it('updates existing prod contest while preserving locally created draft contests and custom settings', async () => {
      await updateContestHubSettings({
        groupName: 'Moje lokální testovací skupina',
        hubTitle: 'Lokální Hub',
        hubSubtitle: 'Lokální podtitul',
        announcement: 'Lokální oznámení',
      });

      const { contest: localDraft } = await upsertContest({
        title: 'Lokální Bingo koncept',
        description: 'Rozpracovaná lokální soutěž',
        status: 'draft',
        contestType: 'bingo',
      });

      // Pre-seed one contest matching sampleProdContest1 by slug (older title)
      await upsertContest({
        id: 'contest-prod-1',
        slug: 'inventarova-stafeta-cryogonal',
        title: 'Starý název Cryogonal',
        description: 'Starý popis',
        status: 'active',
        contestType: 'inventory_combo',
      });

      const fetcher = vi.fn(async () => ({
        settings: {
          groupName: 'Produkční skupina',
          hubTitle: 'Produkční Hub',
          hubSubtitle: 'Produkční podtitul',
          announcement: 'Produkční oznámení',
        },
        contests: [sampleProdContest1, sampleProdContest2],
      }));

      const result = await syncContestsFromProduction({
        overwriteLocal: false,
        prodBaseUrl: 'https://example.test',
        fetcher,
      });

      expect(fetcher).toHaveBeenCalledWith('https://example.test/api/contests');
      expect(result.syncedCount).toBe(2);
      expect(result.updatedCount).toBe(1);
      expect(result.addedCount).toBe(1);
      expect(result.totalContests).toBe(3);

      const stored = await loadContestStore({ forceCloud: false });
      // Local custom settings must NOT be overwritten when overwriteLocal is false
      expect(stored.settings.groupName).toBe('Moje lokální testovací skupina');
      expect(stored.settings.announcement).toBe('Lokální oznámení');

      // Local draft contest must remain intact
      expect(stored.contests.find((c) => c.id === localDraft.id)?.title).toBe(
        'Lokální Bingo koncept'
      );
      // Existing prod contest must be updated in place
      expect(stored.contests.find((c) => c.id === 'contest-prod-1')?.title).toBe(
        'Inventářová štafeta - Cryogonal'
      );
      // New prod contest must be added
      expect(stored.contests.find((c) => c.id === 'contest-prod-2')?.title).toBe(
        'Výzva statistik trenéra'
      );
    });

    it('replaces local contests and settings when overwriteLocal is true', async () => {
      await updateContestHubSettings({
        groupName: 'Lokální skupina',
        hubTitle: 'Lokální Hub',
        hubSubtitle: 'Lokální podtitul',
      });

      await upsertContest({
        title: 'Dočasný lokální koncept',
        description: 'Bude nahrazen',
        status: 'draft',
      });

      const fetcher = vi.fn(async () => ({
        settings: {
          groupName: 'Ostrá komunita',
          hubTitle: 'Ostré soutěže',
          hubSubtitle: 'Ostrý podtitul',
          announcement: 'Novinka',
        },
        contests: [sampleProdContest1],
      }));

      const result = await syncContestsFromProduction({
        overwriteLocal: true,
        fetcher,
      });

      expect(result.syncedCount).toBe(1);
      expect(result.addedCount).toBe(1);
      expect(result.updatedCount).toBe(0);
      expect(result.totalContests).toBe(1);

      const stored = await loadContestStore({ forceCloud: false });
      expect(stored.contests).toHaveLength(1);
      expect(stored.contests[0].id).toBe('contest-prod-1');
      expect(stored.settings.groupName).toBe('Ostrá komunita');
      expect(stored.settings.announcement).toBe('Novinka');
    });

    it('refuses to run when GCS is enabled unless ignoreGcsGuard is explicitly set', async () => {
      vi.spyOn(dataStore, 'gcsStatus').mockReturnValue({
        enabled: true,
        connected: true,
        bucketName: 'prod-bucket',
        lastSyncAt: null,
        lastError: null,
      });

      const fetcher = vi.fn(async () => ({
        settings: {},
        contests: [sampleProdContest1],
      }));

      await expect(syncContestsFromProduction({ fetcher })).rejects.toThrow(
        'Synchronizace z produkce je dostupná pouze v lokálním režimu bez GCS (aby nedošlo k přepsání ostrých dat).'
      );
      expect(fetcher).not.toHaveBeenCalled();

      // Explicit ignoreGcsGuard allows execution when intentionally bypassed
      const bypassed = await syncContestsFromProduction({ fetcher, ignoreGcsGuard: true });
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(bypassed.syncedCount).toBe(1);
    });
  });
});
