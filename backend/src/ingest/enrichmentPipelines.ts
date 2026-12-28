import {
  RawRaidInput,
  RawEggInput,
  RawResearchInput,
  RawRocketInput,
  RaidTier,
  ScrapedRaidBoss,
  EnrichedEggGroup,
  EnrichedEgg,
  EnrichedResearchTask,
  RocketMember,
  GruntData
} from '../types';
import {
  findRaidCounters,
  calculateRaidDifficulty,
  translateTextToCs,
  findPokemonMeta,
  POKEMON_TYPES_DB,
  LEADER_COUNTERS_DB,
  GRUNT_MAP,
  HUB_RATING_DB
} from '../scraper';
import {
  computeEncounterStats,
  deriveWeatherBoostsFromTypes,
  resolveCleanPokemonSprite
} from './pokemonStatsEngine';

// ============================================================================
// 1. Raid Boss Enrichment
// ============================================================================

export const CANONICAL_RAID_TIER_ORDER: readonly RaidTier[] = [
  '6',
  'super-mega',
  'primal',
  '5',
  'shadow-5',
  '4',
  'mega',
  '3',
  'shadow-3',
  '1',
  'shadow-1'
];

const MEGA_LEGENDARY_BOSS_RE =
  /\bmega\s+(?:rayquaza|latias|latios|mewtwo(?:\s+[xy])?|diancie|kyogre|groudon)\b/i;

export function isMegaLegendaryBossName(bossName?: string): boolean {
  if (!bossName) return false;
  return MEGA_LEGENDARY_BOSS_RE.test(bossName.trim());
}

export function mapRaidTier(rawTier: string, bossName?: string): RaidTier {
  const lower = (rawTier || '').toLowerCase().trim();
  const lowerName = (bossName || '').toLowerCase().trim();
  const isShadow = lower.includes('shadow') || /^shadow\s+/i.test(lowerName);

  if (
    lower.includes('super-mega') ||
    lower.includes('super mega') ||
    lower.includes('supermega') ||
    lowerName.includes('super mega')
  ) {
    return 'super-mega';
  }
  if (lower.includes('primal') || /^primal\s+/i.test(lowerName)) {
    return 'primal';
  }
  if (
    lower === '6' ||
    lower.includes('6-star') ||
    lower.includes('6 star') ||
    lower.includes('tier 6') ||
    lower.includes('mega legendary') ||
    lower.includes('mega-legendary')
  ) {
    return '6';
  }
  if (lower.includes('mega')) {
    return isMegaLegendaryBossName(lowerName) ? '6' : 'mega';
  }
  if (
    lower.includes('5-star') ||
    lower.includes('5 star') ||
    lower.includes('tier 5') ||
    lower.includes('legendary') ||
    lower.includes('elite') ||
    lower === '5' ||
    lower === 'shadow-5'
  ) {
    return isShadow ? 'shadow-5' : '5';
  }
  if (
    lower.includes('4-star') ||
    lower.includes('4 star') ||
    lower.includes('tier 4') ||
    lower === '4'
  ) {
    return '4';
  }
  if (
    lower.includes('3-star') ||
    lower.includes('3 star') ||
    lower.includes('tier 3') ||
    lower === '3' ||
    lower === 'shadow-3'
  ) {
    return isShadow ? 'shadow-3' : '3';
  }
  if (
    lower.includes('1-star') ||
    lower.includes('1 star') ||
    lower.includes('tier 1') ||
    lower === '1' ||
    lower === 'shadow-1'
  ) {
    return isShadow ? 'shadow-1' : '1';
  }
  return isShadow ? 'shadow-1' : '1';
}

/**
 * Returns the canonical descending in-game star rank for a raid tier:
 * 6 / super-mega / primal (0) -> 5 (1) -> shadow-5 (2) -> 4 / mega (3) ->
 * 3 (4) -> shadow-3 (5) -> 1 (6) -> shadow-1 (7).
 */
export function getRaidTierRank(tier: string, bossName?: string): number {
  const normalized = mapRaidTier(tier, bossName);
  switch (normalized) {
    case '6':
    case 'super-mega':
    case 'primal':
      return 0;
    case '5':
      return 1;
    case 'shadow-5':
      return 2;
    case '4':
    case 'mega':
      return 3;
    case '3':
      return 4;
    case 'shadow-3':
      return 5;
    case '1':
      return 6;
    case 'shadow-1':
      return 7;
    default:
      return 8;
  }
}

export function compareRaidBossesDescending(
  a: { tier: string; name: string },
  b: { tier: string; name: string }
): number {
  const rankDiff = getRaidTierRank(a.tier, a.name) - getRaidTierRank(b.tier, b.name);
  if (rankDiff !== 0) return rankDiff;
  return (a.name || '').localeCompare(b.name || '', 'en', { sensitivity: 'base' });
}

export function sortRaidBossesDescending<T extends { tier: string; name: string }>(bosses: T[]): T[] {
  if (!Array.isArray(bosses)) return [];
  return [...bosses].sort(compareRaidBossesDescending);
}

export function enrichRaids(rawRaids: RawRaidInput[]): ScrapedRaidBoss[] {
  if (!Array.isArray(rawRaids)) return [];

  const enriched = rawRaids
    .filter(raw => raw && typeof raw.name === 'string' && raw.name.trim().length > 0)
    .map(raw => {
      const name = raw.name.trim();
      const tier = mapRaidTier(raw.tier, name);
      const isShadow = tier.startsWith('shadow-') || /^shadow\s+/i.test(name);
      const computed = computeEncounterStats(name, { isShadow });

      // Types: prefer explicitly provided, otherwise auto-compute from PvPoke Gamemaster
      const providedTypes = (raw.types || [])
        .map(t => {
          const typeName = typeof t === 'string' ? t : t?.name;
          return typeName
            ? typeName.charAt(0).toUpperCase() + typeName.slice(1).toLowerCase()
            : '';
        })
        .filter(Boolean);
      const types =
        providedTypes.length > 0
          ? providedTypes
          : computed?.types && computed.types.length > 0
            ? computed.types
            : POKEMON_TYPES_DB[name.toLowerCase()] || [];

      // Weather Boosts: prefer provided, otherwise auto-derive from types
      const providedWeather = (raw.boostedWeather || [])
        .map(w => {
          const weatherName = typeof w === 'string' ? w : w?.name;
          return weatherName
            ? weatherName.charAt(0).toUpperCase() + weatherName.slice(1).toLowerCase()
            : '';
        })
        .filter(Boolean);
      const weatherBoosts =
        providedWeather.length > 0
          ? providedWeather
          : computed?.weatherBoosts && computed.weatherBoosts.length > 0
            ? computed.weatherBoosts
            : deriveWeatherBoostsFromTypes(types);

      // Normal Lv 20 CP Range (auto-computed if missing)
      let minCp = raw.combatPower?.normal?.min;
      let maxCp = raw.combatPower?.normal?.max;
      if ((minCp === undefined || maxCp === undefined) && computed) {
        minCp = isShadow ? computed.shadowLv20MinCp : computed.lv20MinCp;
        maxCp = computed.lv20MaxCp;
      }
      const cpRange =
        minCp !== undefined && maxCp !== undefined
          ? minCp === maxCp
            ? `${minCp}`
            : `${minCp} - ${maxCp}`
          : undefined;

      // Boosted Lv 25 CP Range (auto-computed if missing)
      let minBoostedCp = raw.combatPower?.boosted?.min;
      let maxBoostedCp = raw.combatPower?.boosted?.max;
      if ((minBoostedCp === undefined || maxBoostedCp === undefined) && computed) {
        minBoostedCp = isShadow ? computed.shadowLv25MinCp : computed.lv25MinCp;
        maxBoostedCp = computed.lv25MaxCp;
      }
      const boostedCpRange =
        minBoostedCp !== undefined && maxBoostedCp !== undefined
          ? minBoostedCp === maxBoostedCp
            ? `${minBoostedCp}`
            : `${minBoostedCp} - ${maxBoostedCp}`
          : undefined;

      // Calculate raid counters & difficulty
      const counters = findRaidCounters(name, types, cpRange, boostedCpRange, weatherBoosts);
      const difficulty = calculateRaidDifficulty(name, tier, counters);

      if (counters) {
        if (!counters.minCp && minCp) counters.minCp = minCp;
        if (!counters.maxCp && maxCp) counters.maxCp = maxCp;
        if (!counters.minBoostedCp && minBoostedCp) counters.minBoostedCp = minBoostedCp;
        if (!counters.maxBoostedCp && maxBoostedCp) counters.maxBoostedCp = maxBoostedCp;
        if ((!counters.weatherBoosts || counters.weatherBoosts.length === 0) && weatherBoosts.length > 0) {
          counters.weatherBoosts = weatherBoosts;
        }
        counters.playersRecommended = counters.playersRecommended || difficulty.playersRecommended;
        counters.difficultyTier = counters.difficultyTier || difficulty.difficultyTier;
        counters.difficultyNotes = counters.difficultyNotes || difficulty.difficultyNotes;
        counters.pokebattlerUrl = counters.pokebattlerUrl || difficulty.pokebattlerUrl;
      }

      return {
        name,
        tier,
        image: resolveCleanPokemonSprite(name, { providedUrl: raw.image }),
        canBeShiny: Boolean(raw.canBeShiny),
        cpRange,
        boostedCpRange,
        minCp,
        maxCp,
        minBoostedCp,
        maxBoostedCp,
        weatherBoosts: weatherBoosts.length > 0 ? weatherBoosts : undefined,
        types: types.length > 0 ? types : undefined,
        counters: counters || null,
        difficultyTier: counters?.difficultyTier || difficulty.difficultyTier,
        playersRecommended: counters?.playersRecommended || difficulty.playersRecommended,
        difficultyNotes: counters?.difficultyNotes || difficulty.difficultyNotes,
        pokebattlerUrl: counters?.pokebattlerUrl || difficulty.pokebattlerUrl,
        ...(raw.startTime ? { startTime: raw.startTime } : {}),
        ...(raw.endTime ? { endTime: raw.endTime } : {}),
        ...(raw.eventID ? { eventID: raw.eventID } : {}),
        ...(raw.eventName ? { eventName: raw.eventName } : {}),
        ...(raw.rotationSource ? { rotationSource: raw.rotationSource } : {})
      };
    });

  return sortRaidBossesDescending(enriched);
}

// ============================================================================
// 2. Egg Pool Enrichment (with 1 km ordered FIRST at rank 0)
// ============================================================================

export function getEggDistanceOrderRank(dist: string): number {
  const clean = (dist || '').trim().toLowerCase();
  if (clean.includes('adventure')) return 6;
  if (/^1\s*km\b/.test(clean) || clean === '1') return 0;
  if (/^2\s*km\b/.test(clean) || clean === '2') return 1;
  if (/^5\s*km\b/.test(clean) || clean === '5') return 2;
  if (/^7\s*km\b/.test(clean) || clean === '7') return 3;
  if (/^10\s*km\b/.test(clean) || clean === '10') return 4;
  if (/^12\s*km\b/.test(clean) || clean === '12') return 5;
  return 10;
}

export function enrichEggs(rawEggs: RawEggInput[]): EnrichedEggGroup[] {
  if (!Array.isArray(rawEggs)) return [];

  const groupsMap = new Map<string, EnrichedEgg[]>();

  for (const raw of rawEggs) {
    if (!raw || !raw.name) continue;
    const name = raw.name.trim();
    let distanceKey = (raw.eggType || '2 km').trim();
    if (raw.isAdventureSync) {
      distanceKey = distanceKey.toLowerCase().includes('adventure')
        ? distanceKey
        : `Adventure Sync (${distanceKey})`;
    }

    if (!groupsMap.has(distanceKey)) {
      groupsMap.set(distanceKey, []);
    }

    // Auto-compute Lv 20 Egg Hatch CP (IV 10-15) when not explicitly provided
    const computed = computeEncounterStats(name);
    const minCp = raw.combatPower?.min ?? computed?.lv20MinCp;
    const maxCp = raw.combatPower?.max ?? computed?.lv20MaxCp;

    const eggItem: EnrichedEgg = {
      name,
      image: resolveCleanPokemonSprite(name, { providedUrl: raw.image }),
      canBeShiny: Boolean(raw.canBeShiny),
      minCp,
      maxCp,
      rarity: raw.rarity,
      isAdventureSync: Boolean(raw.isAdventureSync),
      isRegional: Boolean(raw.isRegional),
      isGiftExchange: Boolean(raw.isGiftExchange)
    };

    groupsMap.get(distanceKey)!.push(eggItem);
  }

  const result: EnrichedEggGroup[] = [];

  for (const [distance, eggs] of groupsMap.entries()) {
    let csTitle = `${distance} Vajíčka`;
    let enTitle = `${distance} Eggs`;
    let jaTitle = `${distance} タマゴ`;
    let ruTitle = `Яйца ${distance}`;

    const lower = distance.toLowerCase();
    if (/^1\s*km\b/.test(lower)) {
      csTitle = '1 km Vajíčka (Denní / Event)';
      enTitle = '1 km Eggs (Daily / Event)';
      jaTitle = '1 km タマゴ';
      ruTitle = 'Яйца 1 км';
    } else if (lower.includes('7 km') || lower.includes('7km')) {
      csTitle = '7 km Vajíčka (Dárky od přátel)';
      enTitle = '7 km Eggs (Gift Exchange)';
      jaTitle = '7 km タマゴ（ギフト）';
      ruTitle = 'Яйца 7 км (Подарки)';
    } else if (lower.includes('12 km') || lower.includes('12km')) {
      csTitle = '12 km Temná vajíčka (Team GO Rocket)';
      enTitle = '12 km Strange Eggs (Team GO Rocket)';
      jaTitle = '12 km タマゴ（GOロケット団）';
      ruTitle = 'Странные яйца 12 км (Команда GO Rocket)';
    } else if (lower.includes('adventure')) {
      csTitle = `${distance} Odměny`;
      enTitle = `${distance} Rewards`;
      jaTitle = `${distance} リワード`;
      ruTitle = `Награды ${distance}`;
    }

    result.push({
      distance,
      title: { cs: csTitle, en: enTitle, ja: jaTitle, ru: ruTitle },
      eggs
    });
  }

  // Ordering: 1 km (0), 2 km (1), 5 km (2), 7 km (3), 10 km (4), 12 km (5), Adventure Sync (6)
  return result.sort((a, b) => getEggDistanceOrderRank(a.distance) - getEggDistanceOrderRank(b.distance));
}

// ============================================================================
// 3. Field Research Enrichment
// ============================================================================

export function enrichResearch(rawTasks: RawResearchInput[]): EnrichedResearchTask[] {
  if (!Array.isArray(rawTasks)) return [];

  return rawTasks
    .filter(raw => raw && typeof raw.text === 'string' && raw.text.trim().length > 0)
    .map(raw => {
      const cleanText = (raw.text || '')
        .replace(/<[^>]*>/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      const translatedCs = translateTextToCs(cleanText);

      const lower = cleanText.toLowerCase();
      let category: EnrichedResearchTask['category'] = 'misc';

      if (raw.type === 'catch' || lower.includes('catch') || lower.includes('chyť')) {
        category = 'catch';
      } else if (
        raw.type === 'throw' ||
        lower.includes('throw') ||
        lower.includes('curveball') ||
        lower.includes('great') ||
        lower.includes('excellent') ||
        lower.includes('nice')
      ) {
        category = 'throw';
      } else if (raw.type === 'raid' || lower.includes('raid') || lower.includes('win')) {
        category = 'raid';
      } else if (
        raw.type === 'buddy' ||
        lower.includes('buddy') ||
        lower.includes('feed') ||
        lower.includes('parťák')
      ) {
        category = 'buddy';
      } else if (
        lower.includes('power up') ||
        lower.includes('evolve') ||
        lower.includes('vylepši') ||
        lower.includes('vyviň')
      ) {
        category = 'power_up';
      } else if (
        lower.includes('spin') ||
        lower.includes('pokéstop') ||
        lower.includes('protoč')
      ) {
        category = 'spin';
      }

      const rewards = (raw.rewards || []).map(r => {
        const rewardName = (r.name || '').trim();
        // Auto-compute Lv 15 Field Research encounter CP when missing and reward is a Pokémon
        const computed = r.amount ? null : computeEncounterStats(rewardName);
        return {
          name: rewardName,
          image: resolveCleanPokemonSprite(rewardName, { providedUrl: r.image }),
          canBeShiny: Boolean(r.canBeShiny),
          minCp: r.combatPower?.min ?? computed?.lv15MinCp,
          maxCp: r.combatPower?.max ?? computed?.lv15MaxCp,
          amount: r.amount
        };
      });

      return {
        task: {
          en: cleanText,
          cs: translatedCs
        },
        category,
        rewards
      };
    });
}

// ============================================================================
// 4. Team GO Rocket Enrichment
// ============================================================================

export function enrichRocketLineups(rawLineups: RawRocketInput[]): {
  giovanni?: RocketMember;
  leaders: RocketMember[];
  grunts: GruntData[];
} {
  if (!Array.isArray(rawLineups)) {
    return { leaders: [], grunts: [] };
  }

  let giovanni: RocketMember | undefined;
  const leaders: RocketMember[] = [];
  const grunts: GruntData[] = [];

  const mapSlot = (pokemonList?: { name: string; image?: string; types?: string[] }[]) => {
    return (pokemonList || [])
      .filter(p => p && p.name)
      .map(p => {
        const computed = computeEncounterStats(p.name);
        const resolvedTypes =
          p.types && p.types.length > 0
            ? p.types.map(t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
            : computed?.types && computed.types.length > 0
              ? computed.types
              : POKEMON_TYPES_DB[p.name.toLowerCase()] || ['Normal'];

        return {
          name: p.name.trim(),
          types: resolvedTypes,
          image: resolveCleanPokemonSprite(p.name, { providedUrl: p.image })
        };
      });
  };

  for (const item of rawLineups) {
    if (!item || !item.name) continue;
    const name = item.name.trim();
    const lowerName = name.toLowerCase();
    const isDecoyOrGrunt = lowerName.includes('decoy') || lowerName.includes('grunt');
    const isGiovanni = !isDecoyOrGrunt && lowerName.includes('giovanni');
    const isLeader =
      !isDecoyOrGrunt &&
      (['cliff', 'arlo', 'sierra'].includes(lowerName) ||
        Boolean(item.title && item.title.toLowerCase().includes('leader')));

    if (isGiovanni || isLeader) {
      let avatar = '👤';
      if (isGiovanni) avatar = '👑';
      else if (name.toLowerCase().includes('cliff')) avatar = '💪';
      else if (name.toLowerCase().includes('arlo')) avatar = '👓';
      else if (name.toLowerCase().includes('sierra')) avatar = '🧣';

      const slot1 = mapSlot(item.firstPokemon);
      const slot2 = mapSlot(item.secondPokemon);
      const slot3 = mapSlot(item.thirdPokemon);

      const encounterInSlot1 = (item.firstPokemon || []).find(p => p.isEncounter)?.name;
      const encounterInSlot3 = (item.thirdPokemon || []).find(p => p.isEncounter)?.name;
      const rewardName =
        encounterInSlot1 ||
        encounterInSlot3 ||
        (isGiovanni ? slot3[0]?.name : slot1[0]?.name) ||
        name;

      const meta = findPokemonMeta(rewardName);
      const leaderKey = isGiovanni ? 'giovanni' : name.toLowerCase();
      const counters = LEADER_COUNTERS_DB[leaderKey] || {
        megaCounters: ['Mega Gardevoir', 'Mega Rayquaza', 'Mega Swampert'],
        advancedCounters: [
          'Lucario (Counter/Aura Sphere)',
          'Mamoswine (Powder Snow/Avalanche)',
          'Mewtwo (Confusion/Psystrike)'
        ],
        budgetCounters: [
          'Machamp (Counter/Dynamic Punch)',
          'Gardevoir (Charm/Dazzling Gleam)',
          'Glaceon (Frost Breath/Avalanche)'
        ]
      };

      const member: RocketMember = {
        name: isGiovanni ? 'Giovanni' : name,
        avatar,
        reward: {
          name: rewardName,
          pveRating: meta?.pveRating || 'None',
          pvpRating: meta?.pvpRating || 'None',
          worthGrinding: meta
            ? meta.pveRating === 'S' ||
              meta.pveRating === 'A' ||
              meta.pvpRating === 'S' ||
              meta.pvpRating === 'A'
            : false,
          reason: meta?.notes || `Shadow ${rewardName} je užitečný pokémon do hry.`,
          hubRating: HUB_RATING_DB[rewardName.toLowerCase()] || ''
        },
        lineup: { slot1, slot2, slot3 },
        counters
      };

      if (isGiovanni) {
        giovanni = member;
      } else {
        leaders.push(member);
      }
    } else {
      const type = item.type || 'Normal';
      const typeKey = type.toLowerCase();
      const mappedGrunt = GRUNT_MAP[typeKey] || {
        phraseCs: `Bojuj s mým ${type} typem!`,
        difficulty: 'Easy' as const,
        worthFighting: false,
        counters: ['Machamp', 'Mamoswine', 'Kyogre']
      };

      const shadowPokemon = (item.firstPokemon || []).map(p => p.name);
      if (shadowPokemon.length === 0 && item.secondPokemon?.length) {
        shadowPokemon.push(...item.secondPokemon.map(p => p.name));
      }

      grunts.push({
        phraseCs: mappedGrunt.phraseCs,
        phraseEn: item.quote || "Don't bother, I've already won!",
        type: type.charAt(0).toUpperCase() + type.slice(1).toLowerCase(),
        difficulty: mappedGrunt.difficulty,
        worthFighting: mappedGrunt.worthFighting,
        shadowPokemon: shadowPokemon.length > 0 ? shadowPokemon : ['Shadow Pokémon'],
        counters: mappedGrunt.counters
      });
    }
  }

  return { giovanni, leaders, grunts };
}
