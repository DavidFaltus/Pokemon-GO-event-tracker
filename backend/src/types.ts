export type Language = 'cs' | 'en' | 'ja' | 'ru';

export type LocalizedText = Record<Language, string>;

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
  editorialSummary?: Record<Language, string>;
  localizedBonuses?: Record<Language, string[]>;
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
  icon: string;
}

export interface SpecialEventDebut {
  name: string;
  image: string;
  description: {
    cs: string;
    en: string;
    ja?: string;
    ru?: string;
  };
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
}

export interface SpecialEventEgg {
  distance: string;
  contents: {
    name: string;
    image: string;
    isShinyAvailable: boolean;
  }[];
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
}

export interface SpecialEventAttack {
  pokemonName: string;
  moveName: string;
  isEliteMove?: boolean;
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
}

export interface SpecialEventGoPass {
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

export interface SpecialEventDetails {
  eventID: string;
  officialLink?: string;
  localizedName?: Record<Language, string>;
  editorialSummary?: Record<Language, string>;
  localizedBonuses?: Record<Language, string[]>;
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
    }[];
  }[];
  featuredAttacks?: SpecialEventAttack[];
  showcases?: SpecialEventShowcase[];
  paidTicket?: SpecialEventPaidTicket;
  goPass?: SpecialEventGoPass;
  catchMastery?: SpecialEventCatchMastery;
  mechanics?: SpecialEventMechanics;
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
  tier: '6' | '5' | '3' | '1';
  mpCost: number; // 800 for G-Max/5*, 400 for 3*, 250 for 1*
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

export interface MonthlySpotlightHour {
  date: string; // YYYY-MM-DD (Tuesday 18:00-19:00)
  pokemon: string;
  bonusEn: string;
  canBeShiny?: boolean;
}

export interface MonthlyRaidHour {
  date: string; // YYYY-MM-DD (Wednesday 18:00-19:00)
  bosses: string[];
  canBeShiny?: boolean;
}

export interface MonthlyMaxMonday {
  date: string; // YYYY-MM-DD (Monday 18:00-19:00)
  pokemon: string;
  canBeShiny?: boolean;
}

export interface MonthlyRaidRotation {
  start: string; // ISO string or YYYY-MM-DD
  end: string;   // ISO string or YYYY-MM-DD
  tier: '5' | 'mega' | 'shadow-5';
  bosses: string[];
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
