export type Language = 'cs' | 'en' | 'ja' | 'ru';

export type LocalizedText = Record<Language, string>;

export type SummaryArchetype =
  | 'festival'
  | 'single-feature'
  | 'raid-max'
  | 'rocket'
  | 'hatch-research'
  | 'seasonal-mini';

export type BonusCategory =
  | 'stardust'
  | 'xp'
  | 'candy'
  | 'xl_candy'
  | 'hatch'
  | 'raid_pass'
  | 'lure'
  | 'incense'
  | 'shiny'
  | 'trade'
  | 'rocket'
  | 'move'
  | 'ticket'
  | 'general';

export interface EventScope {
  type: 'global' | 'regional' | 'in-person';
  regions?: string[];
  ticketMode?: 'free' | 'optional-ticket' | 'ticket-only';
}

export interface PokemonStatSnapshot {
  dexId: number;
  types: string[];
  shinyImage?: string;
  formBadge?: 'shadow' | 'mega' | 'primal' | 'dynamax' | 'gigantamax' | 'costume' | 'regional';
  costumeLabel?: string;
  isDebut?: boolean;
  isShinyDebut?: boolean;
  hundoCp?: {
    l15?: number;
    l20?: number;
    l25?: number;
    l50?: number;
  };
  pve?: {
    tier: 'S' | 'A' | 'B' | 'C';
    type: string;
    typeRank: number;
    dps?: number;
    evolvedFrom?: string;
  };
  pvp?: {
    league: 'GL' | 'UL' | 'ML' | 'LC';
    rank: number;
    score: number;
    isShadow?: boolean;
    evolvedFrom?: string;
  };
  raidDifficulty?: {
    tier: string;
    players: string;
    topCounters?: string[];
  };
}

export interface PriorityTarget {
  name: string;
  image: string;
  isShinyAvailable: boolean;
  source: 'debut' | 'wild' | 'raid' | 'egg' | 'research' | 'go-pass' | 'attack';
  reasonTag: 'shiny-debut' | 'debut' | 'legacy-move' | 'pve-top' | 'pvp-top' | 'costume' | 'xl-farm';
  meta: PokemonStatSnapshot;
}

export interface EventValueMeter {
  shinyScore: 0 | 1 | 2 | 3;
  pvpScore: 0 | 1 | 2 | 3;
  pveScore: 0 | 1 | 2 | 3;
  farmScore: 0 | 1 | 2 | 3;
  shinyCount: number;
  debutCount: number;
}

export interface EventDaySummary {
  dayIndex: number;
  date: string;
  startTime?: string;
  endTime?: string;
  label?: Partial<Record<Language, string>>;
  featuredPokemon: Array<{
    name: string;
    image: string;
    isShinyAvailable?: boolean;
    badge?: string;
  }>;
}

export interface EventSummaryPreview {
  featuredPokemon: Array<{
    name: string;
    image: string;
    isShinyAvailable?: boolean;
    badge?: string;
  }>;
  topBonuses: Array<{
    valueBadge?: string;
    iconAsset?: string;
    shortLabel?: Record<Language, string>;
    category?: BonusCategory | string;
    tier?: 'free' | 'ticket' | 'deluxe';
  }>;
  grindScore?: number;
  scopeType?: 'global' | 'regional' | 'in-person';
  summaryArchetype?: SummaryArchetype;
  daySummaries?: EventDaySummary[];
}

export interface EventData {
  eventID: string;
  name: string;
  eventType: string;
  heading: string;
  link: string;
  image: string;
  start: string | null;
  end: string | null;
  localizedName?: Record<Language, string>;
  shortTagline?: Record<Language, string>;
  editorialSummary?: Record<Language, string>;
  localizedBonuses?: Record<Language, string[]>;
  summaryArchetype?: SummaryArchetype;
  scope?: EventScope;
  contentHash?: string;
  source?: string;
  extraData?: {
    raidbattles?: {
      bosses: {
        name: string;
        image: string;
        canBeShiny: boolean;
      }[];
    };
    spotlight?: {
      name: string;
      image: string;
      canBeShiny: boolean;
      bonus: string;
      list?: {
        name: string;
        image: string;
        canBeShiny: boolean;
      }[];
    };
    maxbattles?: {
      bosses: {
        name: string;
        image: string;
        canBeShiny: boolean;
      }[];
    };
    gbl?: {
      leagues: string[];
      stardustBonus4x: boolean;
      dateLabel?: string;
    };
    summaryPreview?: EventSummaryPreview;
    [key: string]: any;
  };
}

export interface SpecialEventBonus {
  text: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
  shortLabel?: Record<Language, string>;
  valueBadge?: string;
  category?: BonusCategory;
  icon: string;
  iconAsset?: string;
  tier?: 'free' | 'ticket' | 'deluxe';
}

export interface SpecialEventDebut {
  name: string;
  image: string;
  debutKind?: 'species' | 'shiny' | 'costume' | 'mega' | 'shadow' | 'dynamax' | 'gigantamax';
  description: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventSpawn {
  name: string;
  image: string;
  isShinyAvailable: boolean;
  isHighPriority: boolean;
  habitat?: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventEgg {
  distance: string;
  contents: {
    name: string;
    image: string;
    isShinyAvailable: boolean;
    meta?: PokemonStatSnapshot;
  }[];
}

export interface SpecialEventResearchRewardItem {
  name: string;
  kind: 'pokemon' | 'item';
  image: string;
  isShinyAvailable?: boolean;
  l15MaxCp?: number;
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventResearch {
  task: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
  reward: string;
  image: string;
  isShinyAvailable: boolean;
  rewardItems?: SpecialEventResearchRewardItem[];
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventAttack {
  pokemonName: string;
  moveName: string;
  isEliteMove?: boolean;
  moveType?: string;
  pokemonImage?: string;
  acquisition?: 'evolve' | 'catch' | 'super-max' | 'tm';
  description?: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
}

export interface SpecialEventShowcase {
  pokemonName: string;
  pokemonImage?: string;
  description?: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
}

export interface SpecialEventPaidTicket {
  name?: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
  price?: string;
  bonuses?: SpecialEventBonus[];
}

export interface EventHighlights {
  pveTopPicks: string[];
  pvpTopPicks: string[];
  mustDoBonuses: string[];
  grindScore: 'S' | 'A' | 'B' | 'C';
  priorityTargets?: PriorityTarget[];
  valueMeter?: EventValueMeter;
}

export interface SpecialEventGoPass {
  featuredEncounter?: string;
  featuredEncounters?: {
    name: string;
    canBeShiny?: boolean;
  }[];
  canBeShiny?: boolean;
  deluxeHighlight?: Partial<Record<Language, string>>;
  ranks?: {
    rank: number;
    pointsRequired?: number;
    freeReward?: { name: string; image?: string };
    deluxeReward?: { name: string; image?: string };
  }[];
  milestones?: SpecialEventBonus[];
}

export interface SpecialEventCatchMastery {
  featuredPokemon?: string;
  featuredPokemonList?: string[];
  shinyRateBoosted?: boolean;
  estimatedShinyRate?: string;
  throwBonuses?: {
    throwType: 'nice' | 'great' | 'excellent' | 'curveball';
    xpMultiplier?: string;
    candyBonus?: string;
    stardustBonus?: string;
  }[];
  timedResearchStagesCount?: number;
  totalEncountersFromResearch?: number;
}

export interface SpecialEventMechanics {
  lureMechanics?: {
    lureType: string;
    drops?: string[];
    attractedPokemon?: string[];
  };
  sizeVariants?: {
    speciesName: string;
    sizeCategory: string;
    isBestForShowcase?: boolean;
  }[];
}

export interface EventDaySchedule {
  dayIndex: number;
  date: string;
  startTime?: string;
  endTime?: string;
  label?: Record<Language, string>;
  subtitle?: Record<Language, string>;
  spawns?: SpecialEventSpawn[];
  raids?: {
    tier: string;
    list: {
      name: string;
      image: string;
      canBeShiny: boolean;
      meta?: PokemonStatSnapshot;
    }[];
  }[];
  eggs?: SpecialEventEgg[];
  bonuses?: SpecialEventBonus[];
  featuredAttacks?: SpecialEventAttack[];
}

export interface SpecialEventDetails {
  eventID: string;
  officialLink?: string;
  localizedName?: Record<Language, string>;
  shortTagline?: Record<Language, string>;
  editorialSummary?: Record<Language, string>;
  localizedBonuses?: Record<Language, string[]>;
  summaryArchetype?: SummaryArchetype;
  scope?: EventScope;
  enrichmentVersion?: number;
  contentHash?: string;
  bonuses?: SpecialEventBonus[];
  debuts?: SpecialEventDebut[];
  spawns?: SpecialEventSpawn[];
  eggs?: SpecialEventEgg[];
  research?: SpecialEventResearch[];
  raids?: {
    tier: string;
    list: {
      name: string;
      image: string;
      canBeShiny: boolean;
      meta?: PokemonStatSnapshot;
    }[];
  }[];
  featuredAttacks?: SpecialEventAttack[];
  showcases?: SpecialEventShowcase[];
  paidTicket?: SpecialEventPaidTicket;
  goPass?: SpecialEventGoPass;
  catchMastery?: SpecialEventCatchMastery;
  mechanics?: SpecialEventMechanics;
  daySchedules?: EventDaySchedule[];
  highlights?: EventHighlights;
  sourcesMerged?: string[];
}

export interface RaidCounters {
  bossName: string;
  weaknesses: string[];
  megaCounters: string[];
  advancedCounters: string[];
  budgetCounters: string[];
  minCp: number;
  maxCp: number;
  minBoostedCp: number;
  maxBoostedCp: number;
  weatherBoosts: string[];
  playersRecommended?: string;
  difficultyTier?: 'solo' | 'duo' | 'trio' | 'group' | 'hard-group';
  difficultyNotes?: { cs: string; en: string };
  pokebattlerUrl?: string;
}

export type RaidTier =
  | '6'
  | 'super-mega'
  | 'primal'
  | '5'
  | 'shadow-5'
  | '4'
  | 'mega'
  | '3'
  | 'shadow-3'
  | '1'
  | 'shadow-1';

export type RaidRotationSource =
  | 'official-event'
  | 'live-json'
  | 'both'
  | 'monthly-schedule'
  | 'custom'
  | 'fallback';

export interface ScrapedRaidBoss {
  name: string;
  tier: RaidTier;
  image: string;
  canBeShiny: boolean;
  cpRange?: string;
  boostedCpRange?: string;
  minCp?: number;
  maxCp?: number;
  minBoostedCp?: number;
  maxBoostedCp?: number;
  weatherBoosts?: string[];
  types?: string[];
  counters?: RaidCounters | null;
  playersRecommended?: string;
  difficultyTier?: 'solo' | 'duo' | 'trio' | 'group' | 'hard-group';
  difficultyNotes?: { cs: string; en: string };
  pokebattlerUrl?: string;
  startTime?: string;
  endTime?: string;
  eventID?: string;
  eventName?: string;
  rotationSource?: RaidRotationSource;
}

export interface ScheduledRaidWindow {
  name: string;
  tier: RaidTier;
  canBeShiny: boolean;
  startTime: string;
  endTime?: string;
  eventID?: string;
  eventName?: string;
  source: 'official-event' | 'monthly-schedule' | 'pokebattler-upcoming';
}

export interface RaidReconciliationDiffItem {
  name: string;
  tier: RaidTier;
  reason: 'upstream-missing' | 'scheduled-active' | 'expired' | 'left-rotation';
  startTime?: string;
  endTime?: string;
  eventID?: string;
}

export interface RaidReconciliationReport {
  checkedAt: string;
  upstreamSource: 'pokebattler' | 'pokemon-go-api' | 'cache' | 'override' | 'none';
  upstreamCount: number;
  previousCount: number;
  activeCount: number;
  matchedCount: number;
  added: RaidReconciliationDiffItem[];
  removed: RaidReconciliationDiffItem[];
  upcoming: ScheduledRaidWindow[];
  nextTransitionAt: string | null;
  nextTransitionReason: string | null;
}

export interface MaxBattleBoss {
  id: string;
  name: string;
  localizedName?: Record<Language, string>;
  maxType: 'gigantamax' | 'dynamax';
  tier: '6' | '5' | '4' | '3' | '2' | '1';
  mpCost: number; // 800 for G-Max/5*/4*, 400 for 3*/2*, 250 for 1*
  xpReward?: number; // 5000 (1*), 6000 (2*), 7500 (3*), 10000 (4*), 15000 (5*), 25000 (6* G-Max), 50000 (Eternamax)
  stardustReward?: number; // 15000 (5*), 25000 (6* G-Max/Eternamax)
  canBeShiny: boolean;
  image: string;
  types: string[];
  cpRange?: { min: number; max: number };
  start: string;
  end: string;
  eventID: string;
  eventName: string;
  eventType: 'max-battles' | 'max-mondays';
}

export interface RocketMember {
  name: string;
  avatar: string;
  reward: {
    name: string;
    pveRating: 'S' | 'A' | 'B' | 'C' | 'None';
    pvpRating: 'S' | 'A' | 'B' | 'C' | 'None';
    worthGrinding: boolean;
    reason: string;
    hubRating: string;
  };
  lineup: {
    slot1: { name: string; types: string[]; image: string }[];
    slot2: { name: string; types: string[]; image: string }[];
    slot3: { name: string; types: string[]; image: string }[];
  };
  counters: {
    megaCounters: string[];
    advancedCounters: string[];
    budgetCounters: string[];
  };
}

export interface GruntData {
  phraseCs: string;
  phraseEn: string;
  type: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  worthFighting: boolean;
  shadowPokemon: string[];
  counters: string[];
}

export interface RocketLineupsData {
  giovanni: RocketMember;
  leaders: RocketMember[];
  grunts: GruntData[];
}

// ============================================================================
// Clean Internal Raw Input Types (Rotation Manager & Enrichment Pipelines)
// ============================================================================

export interface RawRaidInput {
  name: string;
  tier: string;
  canBeShiny?: boolean;
  types?: Array<string | { name: string; image?: string }>;
  combatPower?: {
    normal?: { min: number; max: number };
    boosted?: { min: number; max: number };
  };
  boostedWeather?: Array<string | { name: string; image?: string }>;
  image?: string;
  startTime?: string;
  endTime?: string;
  eventID?: string;
  eventName?: string;
  rotationSource?: RaidRotationSource;
}

export interface RawEggInput {
  name: string;
  eggType: string;
  isAdventureSync?: boolean;
  image?: string;
  canBeShiny?: boolean;
  combatPower?: { min: number; max: number };
  isRegional?: boolean;
  isGiftExchange?: boolean;
  rarity?: number;
}

export interface EnrichedEgg {
  name: string;
  image: string;
  canBeShiny: boolean;
  minCp?: number;
  maxCp?: number;
  rarity?: number;
  isAdventureSync?: boolean;
  isRegional?: boolean;
  isGiftExchange?: boolean;
}

export interface EnrichedEggGroup {
  distance: string;
  title: { cs: string; en: string; ja?: string; ru?: string };
  eggs: EnrichedEgg[];
}

export interface RawResearchInput {
  text: string;
  type?: string;
  rewards: {
    name: string;
    image?: string;
    canBeShiny?: boolean;
    combatPower?: { min: number; max: number };
    amount?: number;
  }[];
}

export interface EnrichedResearchTask {
  task: { cs: string; en: string; ja?: string; ru?: string };
  category: 'catch' | 'throw' | 'raid' | 'buddy' | 'power_up' | 'spin' | 'misc';
  rewards: {
    name: string;
    image: string;
    canBeShiny: boolean;
    minCp?: number;
    maxCp?: number;
    amount?: number;
  }[];
}

export interface RawRocketPokemonInput {
  name: string;
  image?: string;
  types?: string[];
  isEncounter?: boolean;
  canBeShiny?: boolean;
}

export interface RawRocketInput {
  name: string;
  title?: string;
  type?: string;
  quote?: string;
  firstPokemon?: RawRocketPokemonInput[];
  secondPokemon?: RawRocketPokemonInput[];
  thirdPokemon?: RawRocketPokemonInput[];
}

// ============================================================================
// Rotation Manager & Crowdsourcing Hub Types
// ============================================================================

export type RotationCategory = 'raids' | 'rocket' | 'eggs' | 'research';

export type RotationReportStatus = 'pending' | 'approved' | 'rejected';

export interface RotationReport {
  id: string;
  category: RotationCategory;
  summary: string;
  details?: string;
  trainerName?: string;
  status: RotationReportStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}

// ============================================================================
// Monthly Recurring Schedule Types (Spotlight, Raid Hour, Max Monday, Raids)
// ============================================================================

export interface MonthlyPokemonEntry {
  name: string;
  canBeShiny?: boolean;
}

export interface MonthlySpotlightHour {
  date: string; // YYYY-MM-DD (Tuesday 18:00-19:00)
  pokemon: string;
  pokemons?: Array<string | MonthlyPokemonEntry>;
  bonusEn: string;
  canBeShiny?: boolean;
}

export interface MonthlyRaidHour {
  date: string; // YYYY-MM-DD (Wednesday 18:00-19:00)
  bosses: string[];
  bossDetails?: MonthlyPokemonEntry[];
  canBeShiny?: boolean;
}

export interface MonthlyMaxMonday {
  date: string; // YYYY-MM-DD (Monday 18:00-19:00)
  pokemon: string;
  pokemons?: Array<string | MonthlyPokemonEntry>;
  canBeShiny?: boolean;
}

export interface MonthlyRaidRotation {
  start: string; // ISO string or YYYY-MM-DD
  end: string;   // ISO string or YYYY-MM-DD
  tier: '5' | 'mega' | 'shadow-5';
  bosses: string[];
  bossDetails?: MonthlyPokemonEntry[];
  canBeShiny?: boolean;
}

export interface MonthlyScheduleData {
  monthLabel?: string;
  updatedAt?: string;
  spotlightHours: MonthlySpotlightHour[];
  raidHours: MonthlyRaidHour[];
  maxMondays: MonthlyMaxMonday[];
  raidRotations: MonthlyRaidRotation[];
}
