import type { Language } from './data/translations';

export type LocalizedRecord = Partial<Record<Language, string>> & { en?: string; cs?: string };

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

export type PokemonFormBadge =
  | 'shadow'
  | 'mega'
  | 'primal'
  | 'dynamax'
  | 'gigantamax'
  | 'costume'
  | 'regional';

export interface PokemonStatSnapshot {
  dexId: number;
  types: string[];
  shinyImage?: string;
  formBadge?: PokemonFormBadge;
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

export type PriorityTargetSource =
  | 'debut'
  | 'wild'
  | 'raid'
  | 'egg'
  | 'research'
  | 'go-pass'
  | 'attack';

export type PriorityTargetReasonTag =
  | 'shiny-debut'
  | 'debut'
  | 'legacy-move'
  | 'pve-top'
  | 'pvp-top'
  | 'costume'
  | 'xl-farm';

export interface PriorityTarget {
  name: string;
  image: string;
  isShinyAvailable: boolean;
  source: PriorityTargetSource;
  reasonTag: PriorityTargetReasonTag;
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
  }>;
  grindScore?: number;
  scopeType?: 'global' | 'regional' | 'in-person';
  summaryArchetype?: SummaryArchetype;
}

export interface SpecialEventResearchRewardItem {
  name: string;
  kind: 'pokemon' | 'item';
  image: string;
  isShinyAvailable?: boolean;
  l15MaxCp?: number;
  meta?: PokemonStatSnapshot;
}
