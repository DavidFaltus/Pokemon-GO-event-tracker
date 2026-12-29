import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { dataStore, withResourceLock } from '../dataStore';
import {
  EnrichedEgg,
  EnrichedEggGroup,
  EnrichedResearchTask,
  EventData,
  GruntData,
  MaxBattleBoss,
  MonthlyScheduleData,
  RawEggInput,
  RawRaidInput,
  RawResearchInput,
  RawRocketInput,
  RocketLineupsData,
  RocketMember,
  RotationCategory,
  RotationReport,
  RotationReportStatus,
  ScrapedRaidBoss,
  SpecialEventDetails
} from '../types';
import {
  enrichEggs,
  enrichRaids,
  enrichResearch,
  enrichRocketLineups,
  getEggDistanceOrderRank,
  sortRaidBossesDescending
} from '../ingest/enrichmentPipelines';
import {
  extractScheduledMaxBattles,
  normalizeSpecialEventDetailsQuality,
  syncEventQualityAndMaxBattles
} from '../ingest/eventDataNormalization';
import {
  computeEncounterStats,
  isProhibitedImageUrl,
  populateSpecialEventDetailsImages,
  resolveCleanPokemonSprite
} from '../ingest/pokemonStatsEngine';
import {
  normalizeMultiPokemonEntries,
  splitMultiPokemonNames
} from '../ingest/multiPokemonUtils';
import {
  buildSynthesizedEventDetails,
  findPokemonMeta,
  GRUNT_MAP,
  HUB_RATING_DB,
  isClobberedSynthesizedDetails,
  isParentScheduleContainerUrl,
  isSynthesizedScheduleEventId,
  LEADER_COUNTERS_DB,
  POKEMON_TYPES_DB,
  translateTextToCs
} from '../scraper';
import {
  loadEggPoolCache,
  loadEventDetailsCache,
  loadEventsListCache,
  loadRaidBossesCache,
  loadResearchCache,
  loadRocketLineupsCache,
  saveEggPoolCache,
  saveRaidBossesCache,
  saveResearchCache,
  saveRocketLineupsCache
} from '../storage';
import {
  buildOriginalLocalizedEventCopy,
  getOfficialNewsCacheStoreKey,
  isOfficialArticleUrl,
  isOfficialPokemonGoUrl,
  normalizeOfficialUrl,
  OFFICIAL_NEWS_LISTING_URL,
  OfficialNewsHttpCacheState
} from '../ingest/officialNewsIngest';
import {
  mergeAndDeduplicateOfficialEvents,
  synthesizeRecurringScheduleEvents
} from '../ingest/scheduleExpander';

function getStoreKey(base: string): string {
  const prefix = process.env.ROTATION_STORE_PREFIX || '';
  return `${prefix}${base}`;
}

function shouldAutoWriteFallbacks(): boolean {
  return !process.env.VITEST && process.env.NODE_ENV !== 'test';
}

const KEY_RAIDS = 'rotation_raids';
const KEY_ROCKET = 'rotation_rocket';
const KEY_EGGS = 'rotation_eggs';
const KEY_RESEARCH = 'rotation_research';
const KEY_REPORTS = 'rotation_reports';
const KEY_MONTHLY_SCHEDULE = 'rotation_monthly_schedule';

export const VALID_ROTATION_CATEGORIES: RotationCategory[] = [
  'raids',
  'rocket',
  'eggs',
  'research'
];

// ============================================================================
// Clean Seed Defaults (used only if no persisted store or local cache exists)
// ============================================================================

const SEED_RAW_RAIDS: RawRaidInput[] = [
  { name: 'Necrozma', tier: '5', canBeShiny: true },
  { name: 'Dialga', tier: '5', canBeShiny: true },
  { name: 'Palkia', tier: '5', canBeShiny: true },
  { name: 'Mega Lucario', tier: 'mega', canBeShiny: true },
  { name: 'Mega Gardevoir', tier: 'mega', canBeShiny: true },
  { name: 'Shadow Mewtwo', tier: 'shadow-5', canBeShiny: true },
  { name: 'Machamp', tier: '3', canBeShiny: false },
  { name: 'Tyranitar', tier: '3', canBeShiny: true },
  { name: 'Beldum', tier: '1', canBeShiny: true },
  { name: 'Larvitar', tier: '1', canBeShiny: true }
];

const SEED_RAW_EGGS: RawEggInput[] = [
  { name: 'Pichu', eggType: '2 km', canBeShiny: true, rarity: 1 },
  { name: 'Togepi', eggType: '2 km', canBeShiny: true, rarity: 1 },
  { name: 'Larvesta', eggType: '2 km', canBeShiny: true, rarity: 5 },
  { name: 'Munchlax', eggType: '5 km', canBeShiny: true, rarity: 1 },
  { name: 'Riolu', eggType: '5 km', canBeShiny: true, rarity: 3 },
  { name: 'Alolan Sandshrew', eggType: '7 km', canBeShiny: true, isGiftExchange: true, rarity: 1 },
  { name: 'Galarian Meowth', eggType: '7 km', canBeShiny: true, isGiftExchange: true, rarity: 1 },
  { name: 'Frigibax', eggType: '10 km', canBeShiny: true, rarity: 3 },
  { name: 'Dreepy', eggType: '10 km', canBeShiny: false, rarity: 4 },
  { name: 'Larvitar', eggType: '12 km', canBeShiny: true, rarity: 1 },
  { name: 'Pawniard', eggType: '12 km', canBeShiny: true, rarity: 1 },
  { name: 'Sandile', eggType: '12 km', canBeShiny: true, rarity: 2 },
  { name: 'Beldum', eggType: '10 km', isAdventureSync: true, canBeShiny: true, rarity: 1 }
];

const SEED_RAW_RESEARCH: RawResearchInput[] = [
  {
    text: 'Catch 10 Pokémon',
    type: 'catch',
    rewards: [{ name: 'Magikarp', canBeShiny: true }]
  },
  {
    text: 'Make 3 Great Throws',
    type: 'throw',
    rewards: [{ name: 'Gastly', canBeShiny: true }]
  },
  {
    text: 'Make 3 Excellent Throws in a row',
    type: 'throw',
    rewards: [{ name: 'Larvitar', canBeShiny: true }]
  },
  {
    text: 'Win a Raid',
    type: 'raid',
    rewards: [{ name: 'Beldum', canBeShiny: true }]
  },
  {
    text: 'Power up Pokémon 5 times',
    type: 'power_up',
    rewards: [{ name: 'Bulbasaur', canBeShiny: true }]
  },
  {
    text: 'Spin 5 PokéStops or Gyms',
    type: 'spin',
    rewards: [{ name: 'Ralts', canBeShiny: true }]
  }
];

const SEED_RAW_ROCKET: RawRocketInput[] = [
  {
    name: 'Giovanni',
    title: 'Team GO Rocket Boss',
    firstPokemon: [{ name: 'Persian', types: ['Normal'] }],
    secondPokemon: [
      { name: 'Machamp', types: ['Fighting'] },
      { name: 'Kangaskhan', types: ['Normal'] },
      { name: 'Rhyperior', types: ['Ground', 'Rock'] }
    ],
    thirdPokemon: [{ name: 'Zekrom', types: ['Dragon', 'Electric'], isEncounter: true, canBeShiny: true }]
  },
  {
    name: 'Cliff',
    title: 'Team GO Rocket Leader',
    firstPokemon: [{ name: 'Cubone', types: ['Ground'], isEncounter: true, canBeShiny: true }],
    secondPokemon: [
      { name: 'Galarian Weezing', types: ['Poison', 'Fairy'] },
      { name: 'Snorlax', types: ['Normal'] },
      { name: 'Golurk', types: ['Ground', 'Ghost'] }
    ],
    thirdPokemon: [
      { name: 'Tyranitar', types: ['Rock', 'Dark'] },
      { name: 'Camerupt', types: ['Fire', 'Ground'] },
      { name: 'Gallade', types: ['Psychic', 'Fighting'] }
    ]
  },
  {
    name: 'Arlo',
    title: 'Team GO Rocket Leader',
    firstPokemon: [{ name: 'Alolan Grimer', types: ['Poison', 'Dark'], isEncounter: true, canBeShiny: true }],
    secondPokemon: [
      { name: 'Slowbro', types: ['Water', 'Psychic'] },
      { name: 'Steelix', types: ['Steel', 'Ground'] },
      { name: 'Golurk', types: ['Ground', 'Ghost'] }
    ],
    thirdPokemon: [
      { name: 'Charizard', types: ['Fire', 'Flying'] },
      { name: 'Alakazam', types: ['Psychic'] },
      { name: 'Scizor', types: ['Bug', 'Steel'] }
    ]
  },
  {
    name: 'Sierra',
    title: 'Team GO Rocket Leader',
    firstPokemon: [{ name: 'Pancham', types: ['Fighting'], isEncounter: true, canBeShiny: true }],
    secondPokemon: [
      { name: 'Blastoise', types: ['Water'] },
      { name: 'Flygon', types: ['Ground', 'Dragon'] },
      { name: 'Ferrothorn', types: ['Grass', 'Steel'] }
    ],
    thirdPokemon: [
      { name: 'Steelix', types: ['Steel', 'Ground'] },
      { name: 'Houndoom', types: ['Dark', 'Fire'] },
      { name: 'Milotic', types: ['Water'] }
    ]
  },
  {
    name: 'Dragon Grunt',
    title: 'Team GO Rocket Grunt',
    type: 'Dragon',
    quote: "ROAR! ...How'd that sound?",
    firstPokemon: [
      { name: 'Axew', types: ['Dragon'], isEncounter: true },
      { name: 'Deino', types: ['Dark', 'Dragon'], isEncounter: true },
      { name: 'Noibat', types: ['Flying', 'Dragon'], isEncounter: true }
    ]
  },
  {
    name: 'Fire Grunt',
    title: 'Team GO Rocket Grunt',
    type: 'Fire',
    quote: 'Do you know how hot Pokémon fire breath can get?',
    firstPokemon: [
      { name: 'Ponyta', types: ['Fire'], isEncounter: true },
      { name: 'Torchic', types: ['Fire'], isEncounter: true },
      { name: 'Litwick', types: ['Ghost', 'Fire'], isEncounter: true }
    ]
  },
  {
    name: 'Water Grunt',
    title: 'Team GO Rocket Grunt',
    type: 'Water',
    quote: 'These waters are treacherous!',
    firstPokemon: [
      { name: 'Mudkip', types: ['Water'], isEncounter: true },
      { name: 'Tentacool', types: ['Water', 'Poison'], isEncounter: true },
      { name: 'Krabby', types: ['Water'], isEncounter: true }
    ]
  }
];

function readJsonIfExists<T>(filePath: string): T | null {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch {
    // Ignore malformed file
  }
  return null;
}

function getBackendRootPath(filename: string): string {
  return path.resolve(__dirname, '../..', filename);
}

// ============================================================================
// Sanitizers & Auto-Enrichment Engines (zero leekduck.com URLs guaranteed)
// ============================================================================

export function sanitizeAndEnrichRaids(
  input: Array<RawRaidInput | Partial<ScrapedRaidBoss>>
): ScrapedRaidBoss[] {
  if (!Array.isArray(input)) return [];

  const rawInputs: RawRaidInput[] = input
    .filter(item => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .map(item => {
      const asAny = item as any;
      let normalCp = asAny.combatPower?.normal;
      let boostedCp = asAny.combatPower?.boosted;

      if (!normalCp && typeof asAny.minCp === 'number' && typeof asAny.maxCp === 'number') {
        normalCp = { min: asAny.minCp, max: asAny.maxCp };
      } else if (!normalCp && typeof asAny.cpRange === 'string') {
        const m = asAny.cpRange.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (m) normalCp = { min: parseInt(m[1], 10), max: parseInt(m[2], 10) };
      }

      if (
        !boostedCp &&
        typeof asAny.minBoostedCp === 'number' &&
        typeof asAny.maxBoostedCp === 'number'
      ) {
        boostedCp = { min: asAny.minBoostedCp, max: asAny.maxBoostedCp };
      } else if (!boostedCp && typeof asAny.boostedCpRange === 'string') {
        const m = asAny.boostedCpRange.match(/(\d+)\s*[-–]\s*(\d+)/);
        if (m) boostedCp = { min: parseInt(m[1], 10), max: parseInt(m[2], 10) };
      }

      return {
        name: item.name!.trim(),
        tier: String(item.tier || '5'),
        canBeShiny: item.canBeShiny ?? true,
        types: asAny.types,
        boostedWeather: asAny.boostedWeather || asAny.weatherBoosts,
        combatPower: normalCp || boostedCp ? { normal: normalCp, boosted: boostedCp } : undefined,
        image: asAny.image,
        ...(typeof asAny.startTime === 'string' && asAny.startTime ? { startTime: asAny.startTime } : {}),
        ...(typeof asAny.endTime === 'string' && asAny.endTime ? { endTime: asAny.endTime } : {}),
        ...(typeof asAny.eventID === 'string' && asAny.eventID ? { eventID: asAny.eventID } : {}),
        ...(typeof asAny.eventName === 'string' && asAny.eventName ? { eventName: asAny.eventName } : {}),
        ...(typeof asAny.rotationSource === 'string' && asAny.rotationSource
          ? { rotationSource: asAny.rotationSource }
          : {})
      };
    });

  return enrichRaids(rawInputs);
}

export function sanitizeAndEnrichEggs(
  input: Array<RawEggInput | EnrichedEggGroup>
): EnrichedEggGroup[] {
  if (!Array.isArray(input) || input.length === 0) return [];

  // Detect whether payload is grouped (EnrichedEggGroup[]) or flat (RawEggInput[])
  const first: any = input[0];
  if (first && Array.isArray(first.eggs)) {
    const cleanedGroups: EnrichedEggGroup[] = (input as EnrichedEggGroup[])
      .filter(g => g && g.distance && Array.isArray(g.eggs))
      .map(group => {
        const eggs: EnrichedEgg[] = group.eggs
          .filter(e => e && e.name)
          .map(e => {
            const computed = computeEncounterStats(e.name);
            return {
              name: e.name.trim(),
              image: resolveCleanPokemonSprite(e.name, { providedUrl: e.image }),
              canBeShiny: Boolean(e.canBeShiny),
              minCp: e.minCp ?? computed?.lv20MinCp,
              maxCp: e.maxCp ?? computed?.lv20MaxCp,
              rarity: e.rarity,
              isAdventureSync: Boolean(e.isAdventureSync),
              isRegional: Boolean(e.isRegional),
              isGiftExchange: Boolean(e.isGiftExchange)
            };
          });

        return {
          distance: group.distance.trim(),
          title: {
            cs: group.title?.cs || `${group.distance} Vajíčka`,
            en: group.title?.en || `${group.distance} Eggs`,
            ja: group.title?.ja || `${group.distance} タマゴ`,
            ru: group.title?.ru || `Яйца ${group.distance}`
          },
          eggs
        };
      });

    return cleanedGroups.sort(
      (a, b) => getEggDistanceOrderRank(a.distance) - getEggDistanceOrderRank(b.distance)
    );
  }

  return enrichEggs(input as RawEggInput[]);
}

export function sanitizeAndEnrichResearch(
  input: Array<RawResearchInput | EnrichedResearchTask>
): EnrichedResearchTask[] {
  if (!Array.isArray(input) || input.length === 0) return [];

  const first: any = input[0];
  if (first && first.task && typeof first.task === 'object') {
    return (input as EnrichedResearchTask[])
      .filter(t => t && (t.task?.en || t.task?.cs))
      .map(item => {
        const enText = (item.task.en || item.task.cs || '').replace(/<[^>]*>/g, '').trim();
        const csText =
          item.task.cs && item.task.cs !== enText
            ? item.task.cs.trim()
            : translateTextToCs(enText);

        // Deduplicate rewards by name
        const seenRewards = new Set<string>();
        const rewards = (item.rewards || [])
          .filter(r => r && r.name)
          .filter(r => {
            const k = `${r.name.toLowerCase()}-${r.amount || 0}`;
            if (seenRewards.has(k)) return false;
            seenRewards.add(k);
            return true;
          })
          .map(r => {
            const computed = r.amount ? null : computeEncounterStats(r.name);
            return {
              name: r.name.trim(),
              image: resolveCleanPokemonSprite(r.name, { providedUrl: r.image }),
              canBeShiny: Boolean(r.canBeShiny),
              minCp: r.minCp ?? computed?.lv15MinCp,
              maxCp: r.maxCp ?? computed?.lv15MaxCp,
              amount: r.amount
            };
          });

        return {
          task: {
            cs: csText,
            en: enText,
            ...(item.task.ja ? { ja: item.task.ja } : {}),
            ...(item.task.ru ? { ru: item.task.ru } : {})
          },
          category: item.category || 'misc',
          rewards
        };
      });
  }

  return enrichResearch(input as RawResearchInput[]);
}

function sanitizeRocketMember(member: RocketMember): RocketMember {
  const cleanSlot = (slot?: { name: string; types?: string[]; image?: string }[]) =>
    (slot || [])
      .filter(p => p && p.name)
      .map(p => {
        const computed = computeEncounterStats(p.name);
        const types =
          p.types && p.types.length > 0
            ? p.types
            : computed?.types && computed.types.length > 0
              ? computed.types
              : POKEMON_TYPES_DB[p.name.toLowerCase()] || ['Normal'];
        return {
          name: p.name.trim(),
          types,
          image: resolveCleanPokemonSprite(p.name, { providedUrl: p.image })
        };
      });

  const slot1 = cleanSlot(member.lineup?.slot1);
  const slot2 = cleanSlot(member.lineup?.slot2);
  const slot3 = cleanSlot(member.lineup?.slot3);

  const isGiovanni = member.name.toLowerCase().includes('giovanni');
  const rewardName =
    member.reward?.name || (isGiovanni ? slot3[0]?.name : slot1[0]?.name) || member.name;
  const meta = findPokemonMeta(rewardName);
  const leaderKey = isGiovanni ? 'giovanni' : member.name.toLowerCase();

  return {
    name: member.name,
    avatar:
      member.avatar ||
      (isGiovanni
        ? '👑'
        : leaderKey === 'cliff'
          ? '💪'
          : leaderKey === 'arlo'
            ? '👓'
            : leaderKey === 'sierra'
              ? '🧣'
              : '👤'),
    reward: {
      name: rewardName,
      pveRating: member.reward?.pveRating || meta?.pveRating || 'None',
      pvpRating: member.reward?.pvpRating || meta?.pvpRating || 'None',
      worthGrinding:
        member.reward?.worthGrinding ??
        Boolean(
          meta &&
            (meta.pveRating === 'S' ||
              meta.pveRating === 'A' ||
              meta.pvpRating === 'S' ||
              meta.pvpRating === 'A')
        ),
      reason: member.reward?.reason || meta?.notes || `Shadow ${rewardName}`,
      hubRating: member.reward?.hubRating ?? HUB_RATING_DB[rewardName.toLowerCase()] ?? ''
    },
    lineup: { slot1, slot2, slot3 },
    counters: member.counters || LEADER_COUNTERS_DB[leaderKey] || LEADER_COUNTERS_DB.giovanni
  };
}

export function sanitizeAndEnrichRocket(
  input: RocketLineupsData | RawRocketInput[]
): RocketLineupsData {
  if (Array.isArray(input)) {
    const enriched = enrichRocketLineups(input);
    const seed = enrichRocketLineups(SEED_RAW_ROCKET);
    return {
      giovanni: sanitizeRocketMember(enriched.giovanni || seed.giovanni!),
      leaders: (enriched.leaders.length ? enriched.leaders : seed.leaders).map(sanitizeRocketMember),
      grunts: enriched.grunts.length ? enriched.grunts : seed.grunts
    };
  }

  const seed = enrichRocketLineups(SEED_RAW_ROCKET);
  const giovanni = sanitizeRocketMember(input.giovanni || seed.giovanni!);

  // Deduplicate leaders (exclude Giovanni duplicate if present in leaders array)
  const rawLeaders = Array.isArray(input.leaders) ? input.leaders : [];
  const seenLeaders = new Set<string>();
  const leaders: RocketMember[] = [];
  for (const leader of rawLeaders) {
    if (!leader || !leader.name) continue;
    const key = leader.name.toLowerCase().trim();
    if (key === 'giovanni' || seenLeaders.has(key)) continue;
    seenLeaders.add(key);
    leaders.push(sanitizeRocketMember(leader));
  }

  const grunts: GruntData[] = (Array.isArray(input.grunts) ? input.grunts : [])
    .filter(g => g && g.type)
    .map(g => {
      const mapped = GRUNT_MAP[g.type.toLowerCase()];
      return {
        phraseCs: g.phraseCs || mapped?.phraseCs || `Bojuj s mým ${g.type} typem!`,
        phraseEn: g.phraseEn || "Don't bother, I've already won!",
        type: g.type.charAt(0).toUpperCase() + g.type.slice(1).toLowerCase(),
        difficulty: g.difficulty || mapped?.difficulty || 'Easy',
        worthFighting: g.worthFighting ?? mapped?.worthFighting ?? false,
        shadowPokemon:
          Array.isArray(g.shadowPokemon) && g.shadowPokemon.length > 0
            ? g.shadowPokemon
            : ['Shadow Pokémon'],
        counters:
          Array.isArray(g.counters) && g.counters.length > 0
            ? g.counters
            : mapped?.counters || ['Machamp', 'Mamoswine', 'Kyogre']
      };
    });

  return {
    giovanni,
    leaders: leaders.length > 0 ? leaders : seed.leaders.map(sanitizeRocketMember),
    grunts: grunts.length > 0 ? grunts : seed.grunts
  };
}

function deepSanitizeExtraData(node: any, fallbackName: string): any {
  if (node === null || node === undefined) return node;
  if (Array.isArray(node)) {
    return node.map(item => deepSanitizeExtraData(item, fallbackName));
  }
  if (typeof node === 'object') {
    const out: Record<string, any> = {};
    const hasOwnPokemonName = typeof node.name === 'string' && node.name.trim().length > 0;
    const rawLocalName = hasOwnPokemonName ? node.name.trim() : fallbackName;
    // Always resolve primary sprite from the FIRST species in compound strings (e.g. "Plusle and Minun" -> "Plusle")
    const primaryLocalName = splitMultiPokemonNames(rawLocalName)[0] || rawLocalName;
    for (const [key, val] of Object.entries(node)) {
      if (key === 'image' && hasOwnPokemonName && typeof val === 'string') {
        const isPokeApiSprite = val.includes('PokeAPI/sprites');
        if (!val.trim() || isProhibitedImageUrl(val) || isPokeApiSprite) {
          out[key] = resolveCleanPokemonSprite(primaryLocalName, { isShiny: false });
          continue;
        }
      }
      if (typeof val === 'string' && isProhibitedImageUrl(val)) {
        if (key.toLowerCase().includes('link') || key.toLowerCase().includes('url')) {
          out[key] = OFFICIAL_NEWS_LISTING_URL;
        } else {
          out[key] = resolveCleanPokemonSprite(primaryLocalName, { isShiny: false });
        }
      } else {
        out[key] = deepSanitizeExtraData(val, primaryLocalName);
      }
    }
    return out;
  }
  if (typeof node === 'string' && isProhibitedImageUrl(node)) {
    const primaryFallback = splitMultiPokemonNames(fallbackName)[0] || fallbackName;
    return resolveCleanPokemonSprite(primaryFallback, { isShiny: false });
  }
  return node;
}

export function sanitizeEventForPublic(raw: any): EventData {
  const name = String(raw?.name || raw?.eventID || 'Pokémon GO Event').trim();
  const eventID = String(raw?.eventID || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim();
  const eventType = String(raw?.eventType || 'event').trim();
  const heading = String(raw?.heading || 'Event').trim();
  const start =
    typeof raw?.start === 'string' && raw.start.trim() && !Number.isNaN(Date.parse(raw.start))
      ? raw.start.trim()
      : null;
  const end =
    typeof raw?.end === 'string' && raw.end.trim() && !Number.isNaN(Date.parse(raw.end))
      ? raw.end.trim()
      : null;

  const link = isOfficialPokemonGoUrl(raw?.link)
    ? String(raw.link).trim()
    : OFFICIAL_NEWS_LISTING_URL;

  const cleanExtraData =
    raw?.extraData && typeof raw.extraData === 'object'
      ? deepSanitizeExtraData(raw.extraData, name)
      : undefined;

  // Backfill extraData.spotlight.list[] cleanly so single/multi spotlights always carry structured per-Pokémon entries
  if (cleanExtraData?.spotlight && typeof cleanExtraData.spotlight === 'object') {
    const sp = cleanExtraData.spotlight;
    const defaultShiny = typeof sp.canBeShiny === 'boolean' ? sp.canBeShiny : true;
    const entries = normalizeMultiPokemonEntries(
      Array.isArray(sp.list) && sp.list.length > 0 ? sp.list : sp.name,
      defaultShiny
    );
    if (entries.length > 0) {
      sp.list = entries.map(e => ({
        name: e.name,
        image: resolveCleanPokemonSprite(e.name, { isShiny: false }),
        canBeShiny: e.canBeShiny
      }));
      sp.image = sp.list[0].image;
      sp.canBeShiny = sp.list.some((item: { canBeShiny: boolean }) => item.canBeShiny);
    }
  }

  const primaryFeaturedName =
    splitMultiPokemonNames(cleanExtraData?.raidbattles?.bosses?.[0]?.name || '')[0] ||
    splitMultiPokemonNames(cleanExtraData?.maxbattles?.bosses?.[0]?.name || '')[0] ||
    cleanExtraData?.spotlight?.list?.[0]?.name ||
    splitMultiPokemonNames(cleanExtraData?.spotlight?.name || '')[0] ||
    name;

  const rawImg = typeof raw?.image === 'string' ? raw.image.trim() : '';
  const isPokeApiSprite = rawImg.includes('PokeAPI/sprites');
  const image =
    !rawImg || isProhibitedImageUrl(rawImg) || (isPokeApiSprite && primaryFeaturedName !== name)
      ? resolveCleanPokemonSprite(primaryFeaturedName, { isShiny: false })
      : resolveCleanPokemonSprite(primaryFeaturedName, { providedUrl: rawImg, isShiny: false });

  const fallbackCopy = buildOriginalLocalizedEventCopy({
    name,
    eventType,
    heading,
    start,
    end,
    bonusesEn: Array.isArray(raw?.localizedBonuses?.en) ? raw.localizedBonuses.en : [],
    spawns: [],
    featuredMoves: []
  });

  const sanitized: EventData = {
    eventID,
    name,
    eventType,
    heading,
    link,
    image,
    start,
    end,
    localizedName: raw?.localizedName || fallbackCopy.localizedName,
    editorialSummary: raw?.editorialSummary || fallbackCopy.editorialSummary,
    localizedBonuses: raw?.localizedBonuses || fallbackCopy.localizedBonuses,
    contentHash: raw?.contentHash,
    source: raw?.source || 'pokemongo.com',
    ...(cleanExtraData ? { extraData: cleanExtraData } : {})
  };

  return syncEventQualityAndMaxBattles(sanitized);
}

// ============================================================================
// Persisted Rotation Store Read / Write API
// ============================================================================

export async function getRaidsRotation(): Promise<ScrapedRaidBoss[]> {
  const stored = await dataStore.get<ScrapedRaidBoss[]>(getStoreKey(KEY_RAIDS), { defaultValue: null });
  if (Array.isArray(stored) && stored.length > 0) {
    return sanitizeAndEnrichRaids(stored);
  }

  // Seed from local cache if available, otherwise clean defaults
  const cached = await loadRaidBossesCache().catch(() => []);
  const seedSource = Array.isArray(cached) && cached.length >= 4 ? cached : SEED_RAW_RAIDS;
  const enriched = sanitizeAndEnrichRaids(seedSource);
  await dataStore.set(getStoreKey(KEY_RAIDS), enriched).catch(() => {});
  return enriched;
}

export async function saveRaidsRotation(
  input: Array<RawRaidInput | Partial<ScrapedRaidBoss>>
): Promise<ScrapedRaidBoss[]> {
  const enriched = sanitizeAndEnrichRaids(input);
  await dataStore.set(getStoreKey(KEY_RAIDS), enriched);
  if (shouldAutoWriteFallbacks()) {
    await saveRaidBossesCache(enriched).catch(() => {});
    await writeFallbackSnapshots({ raids: enriched }).catch(() => {});
  }
  return enriched;
}

export async function getEggsRotation(): Promise<EnrichedEggGroup[]> {
  const stored = await dataStore.get<EnrichedEggGroup[]>(getStoreKey(KEY_EGGS), { defaultValue: null });
  if (Array.isArray(stored) && stored.length > 0) {
    return sanitizeAndEnrichEggs(stored);
  }

  const cached = await loadEggPoolCache().catch(() => []);
  const seedSource = Array.isArray(cached) && cached.length >= 3 ? cached : SEED_RAW_EGGS;
  const enriched = sanitizeAndEnrichEggs(seedSource);
  await dataStore.set(getStoreKey(KEY_EGGS), enriched).catch(() => {});
  return enriched;
}

export async function saveEggsRotation(
  input: Array<RawEggInput | EnrichedEggGroup>
): Promise<EnrichedEggGroup[]> {
  const enriched = sanitizeAndEnrichEggs(input);
  await dataStore.set(getStoreKey(KEY_EGGS), enriched);
  if (shouldAutoWriteFallbacks()) {
    await saveEggPoolCache(enriched).catch(() => {});
    await writeFallbackSnapshots({ eggs: enriched }).catch(() => {});
  }
  return enriched;
}

export async function getResearchRotation(): Promise<EnrichedResearchTask[]> {
  const stored = await dataStore.get<EnrichedResearchTask[]>(getStoreKey(KEY_RESEARCH), { defaultValue: null });
  if (Array.isArray(stored) && stored.length > 0) {
    return sanitizeAndEnrichResearch(stored);
  }

  const cached = await loadResearchCache().catch(() => []);
  const seedSource = Array.isArray(cached) && cached.length >= 3 ? cached : SEED_RAW_RESEARCH;
  const enriched = sanitizeAndEnrichResearch(seedSource);
  await dataStore.set(getStoreKey(KEY_RESEARCH), enriched).catch(() => {});
  return enriched;
}

export async function saveResearchRotation(
  input: Array<RawResearchInput | EnrichedResearchTask>
): Promise<EnrichedResearchTask[]> {
  const enriched = sanitizeAndEnrichResearch(input);
  await dataStore.set(getStoreKey(KEY_RESEARCH), enriched);
  if (shouldAutoWriteFallbacks()) {
    await saveResearchCache(enriched).catch(() => {});
    await writeFallbackSnapshots({ research: enriched }).catch(() => {});
  }
  return enriched;
}

export async function getRocketRotation(): Promise<RocketLineupsData> {
  const stored = await dataStore.get<RocketLineupsData>(getStoreKey(KEY_ROCKET), { defaultValue: null });
  if (stored && stored.giovanni) {
    return sanitizeAndEnrichRocket(stored);
  }

  const cached =
    (await loadRocketLineupsCache().catch(() => null)) ||
    readJsonIfExists<RocketLineupsData>(getBackendRootPath('rocket_lineups_cache.json'));
  const enriched = cached?.giovanni
    ? sanitizeAndEnrichRocket(cached)
    : sanitizeAndEnrichRocket(SEED_RAW_ROCKET);
  await dataStore.set(getStoreKey(KEY_ROCKET), enriched).catch(() => {});
  return enriched;
}

export async function saveRocketRotation(
  input: RocketLineupsData | RawRocketInput[]
): Promise<RocketLineupsData> {
  const enriched = sanitizeAndEnrichRocket(input);
  await dataStore.set(getStoreKey(KEY_ROCKET), enriched);
  if (shouldAutoWriteFallbacks()) {
    await saveRocketLineupsCache(enriched).catch(() => {});
    await writeFallbackSnapshots({ rocket: enriched }).catch(() => {});
  }
  return enriched;
}

// ============================================================================
// Monthly Recurring Schedule Persistence & Event Synthesis
// ============================================================================

export function sanitizeMonthlySchedule(
  input: Partial<MonthlyScheduleData> | null | undefined
): MonthlyScheduleData {
  const safe = input && typeof input === 'object' ? input : {};

  const spotlightHours = (Array.isArray(safe.spotlightHours) ? safe.spotlightHours : [])
    .filter(
      item =>
        item &&
        typeof item.date === 'string' &&
        (typeof item.pokemon === 'string' || (Array.isArray(item.pokemons) && item.pokemons.length > 0))
    )
    .map(item => {
      const defaultShiny = item.canBeShiny ?? true;
      const entries = normalizeMultiPokemonEntries(
        Array.isArray(item.pokemons) && item.pokemons.length > 0 ? item.pokemons : item.pokemon,
        defaultShiny
      );
      const pokemon =
        typeof item.pokemon === 'string' && item.pokemon.trim()
          ? item.pokemon.trim()
          : entries.map(e => e.name).join(' & ');
      return {
        date: item.date.trim().slice(0, 10),
        pokemon,
        ...(entries.length > 0 ? { pokemons: entries } : {}),
        bonusEn: String(item.bonusEn || '2x Catch Stardust').trim(),
        canBeShiny: entries.length > 0 ? entries.some(e => e.canBeShiny) : defaultShiny
      };
    })
    .filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.pokemon.length > 0);

  const raidHours = (Array.isArray(safe.raidHours) ? safe.raidHours : [])
    .filter(
      item =>
        item &&
        typeof item.date === 'string' &&
        (Array.isArray(item.bosses) || Array.isArray(item.bossDetails))
    )
    .map(item => {
      const defaultShiny = item.canBeShiny ?? true;
      const bossDetails = normalizeMultiPokemonEntries(
        Array.isArray(item.bossDetails) && item.bossDetails.length > 0 ? item.bossDetails : item.bosses,
        defaultShiny
      );
      return {
        date: item.date.trim().slice(0, 10),
        bosses: bossDetails.map(b => b.name),
        ...(bossDetails.length > 0 ? { bossDetails } : {}),
        canBeShiny: bossDetails.length > 0 ? bossDetails.some(b => b.canBeShiny) : defaultShiny
      };
    })
    .filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.bosses.length > 0);

  const maxMondays = (Array.isArray(safe.maxMondays) ? safe.maxMondays : [])
    .filter(
      item =>
        item &&
        typeof item.date === 'string' &&
        (typeof item.pokemon === 'string' || (Array.isArray(item.pokemons) && item.pokemons.length > 0))
    )
    .map(item => {
      const defaultShiny = item.canBeShiny ?? true;
      const entries = normalizeMultiPokemonEntries(
        Array.isArray(item.pokemons) && item.pokemons.length > 0 ? item.pokemons : item.pokemon,
        defaultShiny
      );
      const pokemon =
        typeof item.pokemon === 'string' && item.pokemon.trim()
          ? item.pokemon.trim()
          : entries.map(e => e.name).join(' & ');
      return {
        date: item.date.trim().slice(0, 10),
        pokemon,
        ...(entries.length > 0 ? { pokemons: entries } : {}),
        canBeShiny: entries.length > 0 ? entries.some(e => e.canBeShiny) : defaultShiny
      };
    })
    .filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.pokemon.length > 0);

  const raidRotations = (Array.isArray(safe.raidRotations) ? safe.raidRotations : [])
    .filter(
      item =>
        item &&
        typeof item.start === 'string' &&
        typeof item.end === 'string' &&
        (Array.isArray(item.bosses) || Array.isArray(item.bossDetails))
    )
    .map(item => {
      const rawTier = String(item.tier || '5').toLowerCase().trim();
      const tier: '5' | 'mega' | 'shadow-5' =
        rawTier === 'mega' ? 'mega' : rawTier === 'shadow-5' || rawTier === 'shadow' ? 'shadow-5' : '5';
      const defaultShiny = item.canBeShiny ?? true;
      const bossDetails = normalizeMultiPokemonEntries(
        Array.isArray(item.bossDetails) && item.bossDetails.length > 0 ? item.bossDetails : item.bosses,
        defaultShiny
      );
      return {
        start: item.start.trim(),
        end: item.end.trim(),
        tier,
        bosses: bossDetails.map(b => b.name),
        ...(bossDetails.length > 0 ? { bossDetails } : {}),
        canBeShiny: bossDetails.length > 0 ? bossDetails.some(b => b.canBeShiny) : defaultShiny
      };
    })
    .filter(
      item =>
        !Number.isNaN(Date.parse(item.start)) &&
        !Number.isNaN(Date.parse(item.end)) &&
        item.bosses.length > 0
    );

  return {
    monthLabel:
      typeof safe.monthLabel === 'string' && safe.monthLabel.trim()
        ? safe.monthLabel.trim()
        : undefined,
    updatedAt: new Date().toISOString(),
    spotlightHours,
    raidHours,
    maxMondays,
    raidRotations
  };
}

const EMPTY_MONTHLY_SCHEDULE: MonthlyScheduleData = {
  spotlightHours: [],
  raidHours: [],
  maxMondays: [],
  raidRotations: []
};

/**
 * Detects legacy synthetic placeholder schedules previously auto-seeded by `getDefaultMonthlySchedule`
 * (hardcoded Swinub/Spheal/Snover/Delibird/Cubchoo + Dynamax Slowpoke/Corphish/Beldum/Gastly)
 * so existing deployments automatically purge fabricated events.
 */
export function isLegacySyntheticSeedSchedule(schedule?: MonthlyScheduleData | null): boolean {
  if (!schedule || typeof schedule !== 'object') return false;
  const spotNames = (schedule.spotlightHours || []).map(s => (s?.pokemon || '').toLowerCase().trim());
  const maxNames = (schedule.maxMondays || []).map(m => (m?.pokemon || '').toLowerCase().trim());
  const hasSyntheticSpotlights =
    spotNames.length >= 4 &&
    spotNames.includes('swinub') &&
    spotNames.includes('spheal') &&
    spotNames.includes('snover') &&
    spotNames.includes('cubchoo');
  const hasSyntheticMax =
    maxNames.length >= 4 &&
    maxNames.includes('dynamax slowpoke') &&
    maxNames.includes('dynamax corphish') &&
    maxNames.includes('dynamax beldum');
  return hasSyntheticSpotlights && hasSyntheticMax;
}

export async function getMonthlySchedule(): Promise<MonthlyScheduleData> {
  const stored = await dataStore.get<MonthlyScheduleData>(getStoreKey(KEY_MONTHLY_SCHEDULE), {
    defaultValue: null
  });
  if (
    stored &&
    typeof stored === 'object' &&
    !isLegacySyntheticSeedSchedule(stored) &&
    ((stored.spotlightHours && stored.spotlightHours.length > 0) ||
      (stored.raidHours && stored.raidHours.length > 0) ||
      (stored.maxMondays && stored.maxMondays.length > 0) ||
      (stored.raidRotations && stored.raidRotations.length > 0))
  ) {
    return sanitizeMonthlySchedule(stored);
  }

  // Auto-purge legacy synthetic fake schedule if found on disk/GCS
  if (stored && isLegacySyntheticSeedSchedule(stored)) {
    await dataStore.delete(getStoreKey(KEY_MONTHLY_SCHEDULE)).catch(() => {});
  }

  // Never fabricate fake recurring events; real schedules come from monthly-content-update infographics or Admin Panel
  return { ...EMPTY_MONTHLY_SCHEDULE };
}

export async function saveMonthlySchedule(
  input: Partial<MonthlyScheduleData>
): Promise<{ schedule: MonthlyScheduleData; synthesizedEvents: EventData[] }> {
  const schedule = sanitizeMonthlySchedule(input);
  await dataStore.set(getStoreKey(KEY_MONTHLY_SCHEDULE), schedule);

  const activeRaids = await getRaidsRotation().catch(() => []);
  const synthesizedEvents = synthesizeRecurringScheduleEvents(schedule, activeRaids);

  if (shouldAutoWriteFallbacks()) {
    // Merge updated synthesized recurring events into fallback events.json without losing official news
    const existingEvents = await loadEventsListCache().catch(() => []);
    const nonRecurringExisting = (Array.isArray(existingEvents) ? existingEvents : []).filter(
      (ev: any) =>
        ev &&
        !['pokemon-spotlight-hour', 'raid-hour', 'max-mondays', 'raid-battles'].includes(
          String(ev.eventType || '').toLowerCase()
        )
    );
    const merged = mergeAndDeduplicateOfficialEvents({
      newsEvents: nonRecurringExisting,
      recurringEvents: synthesizedEvents
    });
    if (merged.length > 0) {
      await writeFallbackSnapshots({ events: merged }).catch(() => {});
    }
  }

  return { schedule, synthesizedEvents };
}

// ============================================================================
// Phase 5 Crowdsourced Rotation Reports Queue
// ============================================================================

export function validateRotationReportPayload(body: any):
  | {
      valid: true;
      data: {
        category: RotationCategory;
        summary: string;
        details?: string;
        trainerName?: string;
      };
    }
  | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request body.' };
  }

  const category = String(body.category || '').trim().toLowerCase() as RotationCategory;
  if (!VALID_ROTATION_CATEGORIES.includes(category)) {
    return {
      valid: false,
      error: `Invalid category. Must be one of: ${VALID_ROTATION_CATEGORIES.join(', ')}.`
    };
  }

  const summary = String(body.summary || '').replace(/\s+/g, ' ').trim();
  if (summary.length < 5 || summary.length > 200) {
    return {
      valid: false,
      error: 'Summary is required and must be between 5 and 200 characters.'
    };
  }

  const rawDetails = body.details !== undefined ? String(body.details).trim() : undefined;
  if (rawDetails && rawDetails.length > 1000) {
    return { valid: false, error: 'Details must be 1000 characters or fewer.' };
  }

  const rawTrainer = body.trainerName !== undefined ? String(body.trainerName).trim() : undefined;
  if (rawTrainer && rawTrainer.length > 40) {
    return { valid: false, error: 'Trainer name must be 40 characters or fewer.' };
  }

  return {
    valid: true,
    data: {
      category,
      summary,
      details: rawDetails || undefined,
      trainerName: rawTrainer || undefined
    }
  };
}

export async function submitRotationReport(payload: {
  category: RotationCategory;
  summary: string;
  details?: string;
  trainerName?: string;
}): Promise<RotationReport> {
  const key = getStoreKey(KEY_REPORTS);
  return withResourceLock(key, async () => {
    const reports = (await dataStore.get<RotationReport[]>(key, { defaultValue: [], forceCloud: true })) || [];

    const report: RotationReport = {
      id: `rep-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      category: payload.category,
      summary: payload.summary,
      details: payload.details,
      trainerName: payload.trainerName,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    const updated = [report, ...reports].slice(0, 500);
    await dataStore.set(key, updated);
    return report;
  });
}

export async function listRotationReports(
  statusFilter?: RotationReportStatus
): Promise<RotationReport[]> {
  const reports = (await dataStore.get<RotationReport[]>(getStoreKey(KEY_REPORTS), { defaultValue: [] })) || [];
  if (statusFilter) {
    return reports.filter(r => r.status === statusFilter);
  }
  return reports;
}

export async function reviewRotationReport(
  id: string,
  decision: 'approved' | 'rejected',
  reviewNote?: string
): Promise<RotationReport | null> {
  const key = getStoreKey(KEY_REPORTS);
  return withResourceLock(key, async () => {
    const reports = (await dataStore.get<RotationReport[]>(key, { defaultValue: [], forceCloud: true })) || [];
    const idx = reports.findIndex(r => r.id === id);
    if (idx === -1) return null;

    const updatedReport: RotationReport = {
      ...reports[idx],
      status: decision,
      reviewedAt: new Date().toISOString(),
      reviewNote: reviewNote ? String(reviewNote).trim().slice(0, 300) : reports[idx].reviewNote
    };

    reports[idx] = updatedReport;
    await dataStore.set(key, reports);
    return updatedReport;
  });
}

// ============================================================================
// Static Fallback JSON Snapshot Emitter (`frontend/public/fallback/*.json`)
// ============================================================================

export function getDefaultFallbackDir(): string {
  return path.resolve(__dirname, '../../../frontend/public/fallback');
}

export async function buildEventDetailsSnapshotMap(
  events: EventData[],
  explicitDetails?: Record<string, SpecialEventDetails>
): Promise<Record<string, SpecialEventDetails>> {
  const result: Record<string, SpecialEventDetails> = {};
  const cacheDir = path.resolve(__dirname, '../../.cache');

  // Preload aggregate caches once
  const [aggregateCache, httpCache] = await Promise.all([
    loadEventDetailsCache().catch(() => ({} as Record<string, any>)),
    dataStore.get<OfficialNewsHttpCacheState | null>(getOfficialNewsCacheStoreKey(), { defaultValue: null }).catch(() => null)
  ]);

  const articlesByUrl = httpCache?.articlesByUrl || {};
  const articlesByEventId = new Map<string, SpecialEventDetails>();
  for (const entry of Object.values(articlesByUrl)) {
    if (entry?.event?.eventID && entry?.details && !isSynthesizedScheduleEventId(entry.event.eventID)) {
      articlesByEventId.set(entry.event.eventID, entry.details);
    }
  }

  for (const ev of events) {
    if (!ev?.eventID) continue;
    const id = ev.eventID;
    const isSynthesized =
      isSynthesizedScheduleEventId(id) || isParentScheduleContainerUrl(ev.link, id);

    let chosen: SpecialEventDetails | null = null;

    if (explicitDetails?.[id] && !isClobberedSynthesizedDetails(id, explicitDetails[id])) {
      chosen = explicitDetails[id];
    } else if (isSynthesized || !isOfficialArticleUrl(ev.link)) {
      chosen = buildSynthesizedEventDetails(ev);
    } else {
      // Dedicated official news article -> prefer per-file cache, aggregate cache, or HTTP cache
      const safeId = /^[a-z0-9][a-z0-9._-]{0,160}$/i.test(id) && !id.includes('..') ? id : null;
      const candidatePath = safeId ? path.resolve(cacheDir, `details_${safeId}.json`) : null;
      const perFile =
        candidatePath && candidatePath.startsWith(cacheDir + path.sep)
          ? readJsonIfExists<any>(candidatePath)
          : null;
      const perFileDetails = perFile?.details || (perFile?.eventID ? perFile : null);
      const aggDetails = aggregateCache?.[id]?.details || null;
      const normalizedLink = ev.link ? normalizeOfficialUrl(ev.link) : '';
      const httpDetails =
        (normalizedLink && articlesByUrl[normalizedLink]?.details) ||
        articlesByEventId.get(id) ||
        null;

      chosen = perFileDetails || aggDetails || httpDetails || buildSynthesizedEventDetails(ev);
    }

    if (chosen) {
      result[id] = normalizeSpecialEventDetailsQuality(
        {
          ...chosen,
          eventID: id,
          officialLink: chosen.officialLink || ev.link
        },
        ev
      );
    }
  }

  return result;
}

export { extractScheduledMaxBattles, normalizeSpecialEventDetailsQuality, syncEventQualityAndMaxBattles };

export async function writeFallbackSnapshots(options?: {
  outputDir?: string;
  events?: EventData[];
  eventDetails?: Record<string, SpecialEventDetails>;
  raids?: ScrapedRaidBoss[];
  maxBattles?: MaxBattleBoss[];
  rocket?: RocketLineupsData;
  eggs?: EnrichedEggGroup[];
  research?: EnrichedResearchTask[];
}): Promise<{ written: string[]; outputDir: string }> {
  const outputDir = options?.outputDir || getDefaultFallbackDir();

  // On Cloud Run (K_SERVICE set) or backend-only containers without an explicit outputDir,
  // skip writing monorepo frontend/public/fallback snapshots cleanly (avoids EACCES/ENOENT).
  if (!options?.outputDir && process.env.K_SERVICE) {
    return { written: [], outputDir };
  }
  if (!options?.outputDir) {
    const frontendPublicDir = path.dirname(outputDir);
    if (!fs.existsSync(frontendPublicDir)) {
      return { written: [], outputDir };
    }
  }

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const written: string[] = [];

  const writeAtomic = (fileName: string, payload: unknown) => {
    const filePath = path.join(outputDir, fileName);
    const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(tmpPath, filePath);
      written.push(filePath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      throw err;
    }
  };

  const shouldWriteAll =
    !options?.events &&
    !options?.eventDetails &&
    !options?.raids &&
    !options?.maxBattles &&
    !options?.rocket &&
    !options?.eggs &&
    !options?.research;

  const needsEvents = Boolean(
    options?.events || options?.eventDetails || options?.maxBattles || shouldWriteAll
  );

  let targetEvents: EventData[] = [];
  if (needsEvents) {
    let rawEvents: any[] = options?.events || [];
    if (rawEvents.length === 0) {
      const storedEvents = await loadEventsListCache().catch(() => []);
      rawEvents =
        Array.isArray(storedEvents) && storedEvents.length > 0
          ? storedEvents
          : readJsonIfExists<any[]>(getBackendRootPath('events_list_cache.json')) || [];
    }
    targetEvents = rawEvents.map(sanitizeEventForPublic);
  }

  let detailsMap: Record<string, SpecialEventDetails> | null = null;
  if (options?.eventDetails || options?.events || options?.maxBattles || shouldWriteAll) {
    detailsMap = await buildEventDetailsSnapshotMap(targetEvents, options?.eventDetails);
    // Sync extraData.maxbattles from detailsMap onto events before writing events.json
    if (targetEvents.length > 0) {
      targetEvents = targetEvents.map(ev =>
        syncEventQualityAndMaxBattles(ev, detailsMap?.[ev.eventID])
      );
    }
  }

  if (options?.events || shouldWriteAll) {
    writeAtomic('events.json', targetEvents);
  }

  if ((options?.eventDetails || options?.events || shouldWriteAll) && detailsMap) {
    if (Object.keys(detailsMap).length > 0 || options?.eventDetails) {
      writeAtomic('event-details.json', detailsMap);
    }
  }

  if (options?.maxBattles || options?.events || options?.eventDetails || shouldWriteAll) {
    const maxBattles =
      options?.maxBattles || extractScheduledMaxBattles(targetEvents, detailsMap || undefined);
    writeAtomic('max-battles.json', maxBattles);
  }

  if (options?.raids || shouldWriteAll) {
    const rawRaids = options?.raids || (await getRaidsRotation());
    const sortedRaids = sortRaidBossesDescending(rawRaids);
    writeAtomic('raids.json', sortedRaids);
  }

  if (options?.rocket || shouldWriteAll) {
    const rocket = options?.rocket || (await getRocketRotation());
    writeAtomic('rocket.json', rocket);
  }

  if (options?.eggs || shouldWriteAll) {
    const eggs = options?.eggs || (await getEggsRotation());
    writeAtomic('eggs.json', eggs);
  }

  if (options?.research || shouldWriteAll) {
    const research = options?.research || (await getResearchRotation());
    writeAtomic('research.json', research);
  }

  return { written, outputDir };
}
