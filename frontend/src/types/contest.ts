export type ContestStatus = 'draft' | 'upcoming' | 'active' | 'finished';

export type ContestType =
  | 'info'
  | 'registration'
  | 'inventory_combo'
  | 'stats_delta'
  | 'bingo'
  | 'game_placeholder';

export type ContestEntryStatus = 'approved' | 'pending_review' | 'rejected';

export type InventoryComboRuleMode = 'alphabetical' | 'word_cipher' | 'specific_pokemon';

export interface InventoryComboConfig {
  ruleMode: InventoryComboRuleMode;
  comboLength: number;
  targetWord?: string;
  requiredPokemon?: string[];
  requireAge0: boolean;
}

export interface StatsMetricConfig {
  id: string;
  label: string;
  unit: string;
  enabled: boolean;
  threshold: number;
  allowDecimal?: boolean;
  isCustom?: boolean;
}

export interface StatsDeltaConfig {
  baselineDeadline?: string;
  finalOpenAt?: string;
  matchMode: 'all' | 'min_count';
  minMetricsRequired: number;
  metrics: StatsMetricConfig[];
}

export type BingoGridSize = 3 | 4 | 5;
export type BingoWinMode = 'lines' | 'blackout';

export interface BingoTile {
  id: string;
  label: string;
}

export interface BingoConfig {
  gridSize: BingoGridSize;
  freeCenter: boolean;
  winMode: BingoWinMode;
  requiredLines: number;
  shufflePerTrainer: boolean;
  tiles: BingoTile[];
}

export interface BingoSubmissionMeta {
  tileOrder: string[];
  checkedIndices: number[];
  completedLines: number;
  completedLineTypes: string[];
  checkedLabels: string[];
  totalChecked: number;
  totalTiles: number;
}

export interface ContestMotif {
  mode: 'pokemon' | 'image';
  pokemonDexId?: number;
  pokemonName?: string;
  shiny?: boolean;
  imageUrl?: string;
}

export interface ContestWinner {
  id: string;
  trainerName: string;
  prize?: string;
  place?: number;
  drawnAt: string;
  entryId?: string;
}

export interface PublicContestParticipant {
  trainerName: string;
  status: ContestEntryStatus;
  statsPhase?: 'baseline_only' | 'completed';
}

export interface ContestItem {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  description: string;
  rules: string[];
  prizes: string[];
  status: ContestStatus;
  contestType: ContestType;
  gameModule?: string | null;
  startDate?: string;
  endDate?: string;
  registrationEnabled: boolean;
  requireAnswer?: boolean;
  answerPrompt?: string;
  requireContact?: boolean;
  contactPrompt?: string;
  externalUrl?: string;
  externalUrlLabel?: string;
  motif: ContestMotif;
  winners: ContestWinner[];
  pinned?: boolean;
  showQualifiedList?: boolean;
  inventoryComboConfig?: InventoryComboConfig;
  statsDeltaConfig?: StatsDeltaConfig;
  bingoConfig?: BingoConfig;
  createdAt: string;
  updatedAt: string;
  /** Computed counts exposed on public endpoint without leaking private details */
  entryCount?: number;
  qualifiedCount?: number;
  qualifiedTrainers?: string[];
  participants?: PublicContestParticipant[];
}

export interface ContestEntryOcrMeta {
  provider: 'google_vision' | 'tesseract' | 'none';
  detectedPokemon: string[];
  matchedSequence?: string[];
  matchedDirection?: 'forward' | 'reverse';
  age0Detected: boolean;
  rawTextSnippet?: string;
  checkedAt: string;
}

export interface ContestEntry {
  id: string;
  contestId: string;
  trainerName: string;
  trainerCode?: string;
  answer?: string;
  contact?: string;
  createdAt: string;
  addedByAdmin?: boolean;
  status: ContestEntryStatus;
  statusReason?: string;
  reviewedByAdmin?: boolean;
  screenshotUrl?: string;
  ocrResult?: ContestEntryOcrMeta;
  statsPhase?: 'baseline_only' | 'completed';
  baselineValues?: Record<string, number>;
  baselineSubmittedAt?: string;
  finalValues?: Record<string, number>;
  finalSubmittedAt?: string;
  deltas?: Record<string, number>;
  metMetrics?: string[];
  failedMetrics?: string[];
  bingoSubmission?: BingoSubmissionMeta;
}

export interface ContestHubSettings {
  groupName: string;
  hubTitle: string;
  hubSubtitle: string;
  announcement?: string;
  communityUrl?: string;
  communityLabel?: string;
}

export interface PublicContestsResponse {
  settings: ContestHubSettings;
  contests: ContestItem[];
}

export interface OcrMonthlyUsage {
  month: string;
  visionCalls: number;
  visionLimit: number;
}

export interface AdminContestsStateResponse {
  settings: ContestHubSettings;
  contests: ContestItem[];
  entries: ContestEntry[];
  gcsStatus?: {
    enabled: boolean;
    connected: boolean;
    bucketName: string | null;
    lastSyncAt: string | null;
    lastError: string | null;
  };
  ocrUsage?: OcrMonthlyUsage;
}

export const DEFAULT_STATS_METRICS: StatsMetricConfig[] = [
  {
    id: 'distance_walked',
    label: 'Distance walked',
    unit: 'km',
    enabled: true,
    threshold: 5,
    allowDecimal: true,
    isCustom: false,
  },
  {
    id: 'pokemon_caught',
    label: 'Pokémon caught',
    unit: 'ks',
    enabled: true,
    threshold: 50,
    allowDecimal: false,
    isCustom: false,
  },
  {
    id: 'pokestops_visited',
    label: 'PokéStops visited',
    unit: 'ks',
    enabled: false,
    threshold: 30,
    allowDecimal: false,
    isCustom: false,
  },
  {
    id: 'total_xp',
    label: 'Total XP',
    unit: 'XP',
    enabled: false,
    threshold: 50000,
    allowDecimal: false,
    isCustom: false,
  },
];

export type BingoPresetKey = 'classic' | 'community_day' | 'raid_day';

export interface BingoPreset {
  key: BingoPresetKey;
  name: string;
  description: string;
  tasks: string[];
}

export const BINGO_PRESETS: Record<BingoPresetKey, BingoPreset> = {
  classic: {
    key: 'classic',
    name: 'Klasické PoGo Bingo',
    description: 'Všestranné úkoly pro každodenní hraní i komunitní srazy.',
    tasks: [
      'Chyť Shiny Pokémona',
      'Hoď Excellent Throw',
      'Vylíhni vajíčko',
      'Vyhraj Raid',
      'Poraz člena Team GO Rocket',
      'Splň 3 Field Research úkoly',
      'Udělej Trade s kamarádem',
      'Získej Lucky Pokémona',
      'Chyť Pokémona se 3★ hodnocením',
      'Vytoč 10 PokéStopů',
      'Pošli 5 dárků přátelům',
      'Vyfoť Snapshot svého Buddyho',
      'Nakrm Buddyho na mapě',
      'Chyť Pokémona s Weather Boostem',
      'Chyť XXS nebo XXL Pokémona',
      'Využij Daily Adventure Incense',
      'Vyviň libovolného Pokémona',
      'Power-upni Pokémona 5×',
      'Vlož Pokémona do Gymu',
      'Odejdi Route trasu',
      'Chyť Pokémona s CP nad 1000',
      'Získej 10 000 Stardustu',
      'Hoď 3 Great Throws v řadě',
      'Otevři 5 dárků od přátel',
      'Chyť Pokémona prvním míčkem',
    ],
  },
  community_day: {
    key: 'community_day',
    name: 'Community Day',
    description: 'Lov shiny Pokémonů, vývoj s CD útokem, moduly a výměny.',
    tasks: [
      'Chyť 3 Shiny Pokémony',
      'Chyť Shiny s 3★ hodnocením',
      'Chyť 50 eventových Pokémonů',
      'Chyť 100 eventových Pokémonů',
      'Vyviň finální formu s CD útokem',
      'Vyviň Shiny do finální formy',
      'Hoď 5 Excellent Throws',
      'Hoď 3 Nice Throws v řadě',
      'Udělej 5 Snapshots (photobomb)',
      'Aktivuj Lure Module na PokéStopu',
      'Spusť Incense nebo Star Piece',
      'Chyť XXL nebo XXS event Pokémona',
      'Udělej 5 Trade výměn po eventu',
      'Získej Lucky eventového Pokémona',
      'Vylíhni 2 vajíčka během CD',
      'Splň 5 eventových Field Research',
      'Aktivuj Mega Evoluci na Candy',
      'Nasbírej 200+ event Candy',
      'Chyť Pokémona s 0★ (Nundo lov)',
      'Chyť Pokémona s CP přes 800',
      'Získej 25 000 Stardustu během CD',
      'Připoj se do Party Play skupiny',
      'Vyhraj 4★ Bonus Raid po eventu',
      'Chyť Pokémona s Pinap Berry',
      'Společná fotka s komunitou',
    ],
  },
  raid_day: {
    key: 'raid_day',
    name: 'Raid Day / Hodina',
    description: 'Raidy, legendární úlovky, Party Play a souboje v Gymech.',
    tasks: [
      'Vyhraj 1 Raid',
      'Vyhraj 3 Raidy',
      'Vyhraj 5 Raidů',
      'Chyť Shiny Raid Bosse',
      'Chyť Bosse se 3★ hodnocením',
      'Chyť Bosse s IV 90%+',
      'Chyť Bosse s Weather Boostem',
      'Chyť Bosse na první Premier Ball',
      'Chyť Bosse na poslední míček',
      'Poraz Bosse v Party Play',
      'Aktivuj Mega Evoluci do Raidu',
      'Získej ocenění Hardest Hitter',
      'Získej ocenění Final Strike',
      'Pozvi kamaráda na Remote Raid',
      'Získej Rare Candy XL z Raidu',
      'Získej Charged nebo Fast TM',
      'Chyť XXL nebo XXS Raid Bosse',
      'Hoď 3 Excellent Throws na Bosse',
      'Použij Golden Razz Berry',
      'Spusť Lucky Egg před Raidy',
      'Vyhraj Raid v lobby s 10+ hráči',
      'Poraz Bosse ve 2–3 trenérech',
      'Vyměň Bosse ve Special Trade',
      'Oživ celý tým po boji (Revive)',
      'Vyhraj Raid na Gymu svého týmu',
    ],
  },
};

export function createDefaultBingoTiles(
  gridSize: BingoGridSize,
  presetKey: BingoPresetKey = 'classic'
): BingoTile[] {
  const total = gridSize * gridSize;
  const tasks = BINGO_PRESETS[presetKey]?.tasks || BINGO_PRESETS.classic.tasks;
  return Array.from({ length: total }, (_, idx) => ({
    id: `tile-${idx + 1}`,
    label: tasks[idx] || `Úkol #${idx + 1}`,
  }));
}

export function cleanMetricLabel(label: string): string {
  return (label || '')
    .replace(/\s*\((Nachozeno|Chyceno Pokémonů|Vytočeno PokéStopů|Celkové XP)\)\s*$/i, '')
    .trim();
}

export function getContestMotifImageUrl(motif?: ContestMotif): string | null {
  if (!motif) return null;
  if (motif.mode === 'image' && motif.imageUrl?.trim()) {
    return motif.imageUrl.trim();
  }
  if (motif.mode === 'pokemon' && motif.pokemonDexId && motif.pokemonDexId > 0) {
    return motif.shiny
      ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${motif.pokemonDexId}.png`
      : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${motif.pokemonDexId}.png`;
  }
  return null;
}
