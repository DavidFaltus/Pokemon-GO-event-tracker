import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { dataStore } from '../dataStore';
import {
  getEggsRotation,
  getMonthlySchedule,
  getRaidsRotation,
  getResearchRotation,
  getRocketRotation,
  listRotationReports,
  reviewRotationReport,
  saveEggsRotation,
  saveMonthlySchedule,
  saveRaidsRotation,
  saveResearchRotation,
  saveRocketRotation,
  submitRotationReport,
  validateRotationReportPayload,
  writeFallbackSnapshots
} from './rotationManagerService';

describe('Rotation Manager Service & Crowdsourcing Hub', () => {
  const TEST_PREFIX = 'test_svc_';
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

  beforeEach(async () => {
    process.env.ROTATION_STORE_PREFIX = TEST_PREFIX;
    await cleanupKeys();
  });

  afterEach(async () => {
    await cleanupKeys();
    delete process.env.ROTATION_STORE_PREFIX;
  });

  it('auto-computes Lv 20/25 CPs, weather boosts, weaknesses, and counters when saving raids by name only', async () => {
    const saved = await saveRaidsRotation([
      { name: 'Rayquaza', tier: '5', canBeShiny: true },
      { name: 'Mega Charizard Y', tier: 'mega', canBeShiny: true }
    ]);

    expect(saved).toHaveLength(2);
    const ray = saved.find(b => b.name === 'Rayquaza')!;
    expect(ray.maxCp).toBe(2191);
    expect(ray.maxBoostedCp).toBe(2739);
    expect(ray.weatherBoosts).toContain('Windy');
    expect(ray.counters?.weaknesses).toContain('Ice (2x)');
    expect(ray.difficultyTier).toBe('duo');
    expect(ray.image).toContain('PokeAPI');
    expect(ray.image).not.toContain('leekduck');

    const loaded = await getRaidsRotation();
    expect(loaded).toHaveLength(2);
  });

  it('saves eggs with 1 km ordered first and auto-computes Lv 20 hatch CP', async () => {
    const saved = await saveEggsRotation([
      { name: 'Larvitar', eggType: '12 km', canBeShiny: true },
      { name: 'Pichu', eggType: '1 km', canBeShiny: true },
      { name: 'Bulbasaur', eggType: '2 km', canBeShiny: true }
    ]);

    expect(saved[0].distance).toBe('1 km');
    expect(saved[1].distance).toBe('2 km');
    expect(saved[2].distance).toBe('12 km');
    expect(saved[1].eggs[0].maxCp).toBe(637);

    const loaded = await getEggsRotation();
    expect(loaded[0].distance).toBe('1 km');
  });

  it('saves field research with Lv 15 encounter CP and Czech translation', async () => {
    const saved = await saveResearchRotation([
      {
        text: 'Catch 5 Grass-type Pokémon',
        rewards: [{ name: 'Bulbasaur', canBeShiny: true }]
      }
    ]);

    expect(saved).toHaveLength(1);
    expect(saved[0].task.cs).toContain('Chyť 5');
    expect(saved[0].rewards[0].maxCp).toBe(477);
    expect(saved[0].rewards[0].image).toContain('PokeAPI');

    const loaded = await getResearchRotation();
    expect(loaded).toHaveLength(1);
  });

  it('seeds and sanitizes Team GO Rocket lineups with zero leekduck URLs', async () => {
    const rocket = await getRocketRotation();
    expect(rocket.giovanni.name).toBe('Giovanni');
    expect(rocket.leaders.length).toBeGreaterThan(0);
    expect(rocket.grunts.length).toBeGreaterThan(0);
    expect(JSON.stringify(rocket)).not.toContain('leekduck');

    const updated = await saveRocketRotation(rocket);
    expect(updated.giovanni.name).toBe('Giovanni');
  });

  it('validates, submits, lists, approves, and rejects crowdsourced rotation reports', async () => {
    const invalidCat = validateRotationReportPayload({ category: 'invalid', summary: 'Hello world' });
    expect(invalidCat.valid).toBe(false);

    const invalidShort = validateRotationReportPayload({ category: 'raids', summary: 'hi' });
    expect(invalidShort.valid).toBe(false);

    const valid = validateRotationReportPayload({
      category: 'raids',
      summary: 'Mega Rayquaza now appearing in Mega Raids',
      details: 'Spotted in Prague gym at 10:05',
      trainerName: 'AshCZ'
    });
    expect(valid.valid).toBe(true);

    if (valid.valid) {
      const created = await submitRotationReport(valid.data);
      expect(created.status).toBe('pending');
      expect(created.category).toBe('raids');

      const pending = await listRotationReports('pending');
      expect(pending.some(r => r.id === created.id)).toBe(true);

      const approved = await reviewRotationReport(created.id, 'approved', 'Verified in-game');
      expect(approved?.status).toBe('approved');
      expect(approved?.reviewNote).toBe('Verified in-game');
      expect(approved?.reviewedAt).toBeTruthy();

      const rejected = await reviewRotationReport(created.id, 'rejected', 'Duplicate');
      expect(rejected?.status).toBe('rejected');
    }
  });

  it('emits clean sanitized static fallback JSON snapshots to target directory', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-fallback-'));
    try {
      const res = await writeFallbackSnapshots({
        outputDir: tmpDir,
        events: [
          {
            eventID: 'sample-event',
            name: 'Sample Event',
            eventType: 'event',
            heading: 'Event',
            link: 'https://pokemongo.com/en/news/sample-event',
            image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
            start: '2026-12-01T10:00:00.000',
            end: '2026-12-05T20:00:00.000'
          }
        ]
      });

      expect(res.written.length).toBeGreaterThanOrEqual(2);
      const eventsPath = path.join(tmpDir, 'events.json');
      const detailsPath = path.join(tmpDir, 'event-details.json');
      const maxBattlesPath = path.join(tmpDir, 'max-battles.json');
      expect(fs.existsSync(eventsPath)).toBe(true);
      expect(fs.existsSync(detailsPath)).toBe(true);
      expect(fs.existsSync(maxBattlesPath)).toBe(true);
      const content = fs.readFileSync(eventsPath, 'utf-8');
      expect(content).not.toContain('leekduck');
      const detailsMap = JSON.parse(fs.readFileSync(detailsPath, 'utf-8'));
      expect(detailsMap['sample-event']).toBeDefined();
      expect(detailsMap['sample-event'].eventID).toBe('sample-event');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('writes raids.json in canonical descending tier order and emits max-battles.json with extraData.maxbattles synced', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-fallback-max-'));
    try {
      await writeFallbackSnapshots({
        outputDir: tmpDir,
        raids: [
          { name: 'Larvitar', tier: '1', image: '', canBeShiny: true },
          { name: 'Machamp', tier: '3', image: '', canBeShiny: false },
          { name: 'Mega Slowbro', tier: 'mega', image: '', canBeShiny: true },
          { name: 'Shadow Dialga', tier: 'shadow-5', image: '', canBeShiny: true },
          { name: 'Regidrago', tier: '5', image: '', canBeShiny: false },
          { name: 'Primal Groudon', tier: 'primal', image: '', canBeShiny: true }
        ],
        events: [
          {
            eventID: 'gigantamax-inteleon-max-battle-day-2026',
            name: 'Gigantamax Inteleon Max Battle Day',
            eventType: 'max-battles',
            heading: 'Max Battles',
            link: 'https://pokemongo.com/en/news/gigantamax-inteleon-max-battle-day-2026',
            image: '',
            start: '2026-12-05T14:00:00.000',
            end: '2026-12-05T17:00:00.000'
          },
          {
            eventID: 'max-monday-2026-12-07-dynamax-deino',
            name: 'Dynamax Deino during Max Monday',
            eventType: 'max-mondays',
            heading: 'Max Mondays',
            link: 'https://pokemongo.com/en/news/monthly',
            image: '',
            start: '2026-12-07T06:00:00.000',
            end: '2026-12-07T21:00:00.000',
            extraData: {
              maxbattles: {
                bosses: [{ name: 'Dynamax Deino', image: '', canBeShiny: true }]
              }
            }
          },
          {
            eventID: 'save-the-date-2027-01-23-max-battle-day',
            name: 'January Max Battle Day',
            eventType: 'max-battles',
            heading: 'Max Battles',
            link: 'https://pokemongo.com/en/news/save-the-date',
            image: '',
            start: '2027-01-23T14:00:00.000',
            end: '2027-01-23T17:00:00.000',
            extraData: { isSaveTheDate: true }
          }
        ],
        eventDetails: {
          'gigantamax-inteleon-max-battle-day-2026': {
            eventID: 'gigantamax-inteleon-max-battle-day-2026',
            raids: [
              {
                tier: '5',
                list: [{ name: 'Gigantamax Inteleon', image: '', canBeShiny: true }]
              }
            ]
          }
        }
      });

      const raidsOut = JSON.parse(fs.readFileSync(path.join(tmpDir, 'raids.json'), 'utf-8'));
      expect(raidsOut.map((r: any) => `${r.name} (${r.tier})`)).toEqual([
        'Primal Groudon (primal)',
        'Regidrago (5)',
        'Shadow Dialga (shadow-5)',
        'Mega Slowbro (mega)',
        'Machamp (3)',
        'Larvitar (1)'
      ]);

      const maxOut = JSON.parse(fs.readFileSync(path.join(tmpDir, 'max-battles.json'), 'utf-8'));
      expect(maxOut).toHaveLength(2);
      expect(maxOut[0].name).toBe('Gigantamax Inteleon');
      expect(maxOut[0].tier).toBe('6');
      expect(maxOut[0].mpCost).toBe(800);
      expect(maxOut[0].xpReward).toBe(25000);
      expect(maxOut[1].name).toBe('Dynamax Deino');
      expect(maxOut[1].tier).toBe('3');
      expect(maxOut[1].mpCost).toBe(400);
      expect(maxOut[1].xpReward).toBe(7500);

      const eventsOut = JSON.parse(fs.readFileSync(path.join(tmpDir, 'events.json'), 'utf-8'));
      const gmaxEvent = eventsOut.find((e: any) => e.eventID === 'gigantamax-inteleon-max-battle-day-2026');
      expect(gmaxEvent?.extraData?.maxbattles?.bosses?.[0]?.name).toBe('Gigantamax Inteleon');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns empty monthly_schedule by default (no fabricated events), persists, sanitizes, and synthesizes recurring events with ROTATION_STORE_PREFIX isolation', async () => {
    const initial = await getMonthlySchedule();
    expect(initial.spotlightHours).toHaveLength(0);
    expect(initial.raidHours).toHaveLength(0);
    expect(initial.maxMondays).toHaveLength(0);
    expect(initial.raidRotations).toHaveLength(0);

    const saved = await saveMonthlySchedule({
      monthLabel: 'December 2026',
      spotlightHours: [{ date: '2026-12-03', pokemon: 'Wimpod', bonusEn: '2x Transfer Candy' }],
      raidHours: [{ date: '2026-12-02', bosses: ['Regidrago'] }],
      maxMondays: [{ date: '2026-12-07', pokemon: 'Dynamax Deino' }],
      raidRotations: [
        {
          start: '2026-12-02T06:00:00.000',
          end: '2026-12-08T22:00:00.000',
          tier: '5',
          bosses: ['Regidrago']
        }
      ]
    });

    expect(saved.synthesizedEvents).toHaveLength(4);
    expect(saved.schedule.monthLabel).toBe('December 2026');

    const reloaded = await getMonthlySchedule();
    expect(reloaded.spotlightHours).toHaveLength(1);
    expect(reloaded.spotlightHours[0].pokemon).toBe('Wimpod');
  });
});
