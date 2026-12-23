/**
 * generatePokedexCatalog.ts — Synthesizes clean open-source Pokédex data into a static catalog.
 *
 * Data Sources (100% Licensed / Open):
 *   1. PvPoke `gamemaster.json` (MIT License — Copyright (c) 2019 pvpoke):
 *      Pokémon GO base stats (ATK/DEF/HP), typings, move pools, forms, Mega/Primal stats, tags.
 *   2. PokéAPI CSV datasets (BSD-3-Clause — Copyright (c) 2013-2023 Paul Hallett & contributors):
 *      All 1,025 National Pokédex species, official EN/JA names, generations, evolution chains.
 *   3. Local factual registries (`backend/data/pokemonNamesRu.json`, `backend/data/pveMovesRegistry.json`):
 *      Proper-noun Russian species names & factual PvE move names/types.
 *
 * Generates:
 *   - `frontend/src/data/pokedexCatalog.json` (Compact static dataset)
 *   - `frontend/src/data/pokedexCatalog.ts` (Type-safe accessors & helpers)
 *
 * Usage:
 *   cd backend && npm.cmd run generate:pokedex
 */

import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { checkAndSyncPvPokeGamemaster } from '../services/pvpokeGamemasterService';

// ─── PATHS & CONSTANTS ────────────────────────────────────────────────────────

const GAMEMASTER_PATH = path.resolve(__dirname, '../../data/pvpoke_gamemaster_cache.json');
const PVE_MOVES_PATH = path.resolve(__dirname, '../../data/pveMovesRegistry.json');
const RU_NAMES_PATH = path.resolve(__dirname, '../../data/pokemonNamesRu.json');
const POKEAPI_CACHE_DIR = path.resolve(__dirname, '../../.cache/pokeapi');

const JSON_OUTPUT_PATH = path.resolve(__dirname, '../../../frontend/src/data/pokedexCatalog.json');
const TS_OUTPUT_PATH = path.resolve(__dirname, '../../../frontend/src/data/pokedexCatalog.ts');

const POKEAPI_CSVS: Array<{ file: string; url: string }> = [
  {
    file: 'pokemon_species.csv',
    url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv',
  },
  {
    file: 'pokemon_species_names.csv',
    url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv',
  },
];

// CP Multipliers
const CPM_LV50 = 0.84029999;
const CPM_LV40 = 0.7903;
const CPM_LV25 = 0.667934;
const CPM_LV20 = 0.5974;
const CPM_LV15 = 0.51739395;

function calculateCp(atk: number, def: number, sta: number, cpm: number, iv = 15): number {
  const effectiveAtk = (atk + iv) * cpm;
  const effectiveDef = (def + iv) * cpm;
  const effectiveSta = (sta + iv) * cpm;
  return Math.max(10, Math.floor((effectiveAtk * Math.sqrt(effectiveDef) * Math.sqrt(effectiveSta)) / 10));
}

// ─── VARIANT POKEAPI SPRITE IDS (PokeAPI/sprites CC0) ─────────────────────────

const GMAX_POKEAPI_IDS: Record<string, number> = {
  venusaur: 10195,
  charizard: 10196,
  blastoise: 10197,
  butterfree: 10198,
  pikachu: 10199,
  meowth: 10200,
  machamp: 10201,
  gengar: 10202,
  kingler: 10203,
  lapras: 10204,
  eevee: 10205,
  snorlax: 10206,
  garbodor: 10207,
  melmetal: 10208,
  rillaboom: 10209,
  cinderace: 10210,
  inteleon: 10211,
  corviknight: 10212,
  orbeetle: 10213,
  drednaw: 10214,
  coalossal: 10215,
  flapple: 10216,
  appletun: 10217,
  sandaconda: 10218,
  toxtricity: 10219,
  centiskorch: 10220,
  hatterene: 10221,
  grimmsnarl: 10222,
  alcremie: 10223,
  copperajah: 10224,
  duraludon: 10225,
  urshifu: 10226,
};

const GMAX_MOVES: Record<string, string> = {
  venusaur: 'G-Max Vine Lash',
  charizard: 'G-Max Wildfire',
  blastoise: 'G-Max Cannonade',
  butterfree: 'G-Max Befuddle',
  pikachu: 'G-Max Volt Crash',
  meowth: 'G-Max Gold Rush',
  machamp: 'G-Max Chi Strike',
  gengar: 'G-Max Terror',
  kingler: 'G-Max Foam Burst',
  lapras: 'G-Max Resonance',
  eevee: 'G-Max Cuddle',
  snorlax: 'G-Max Replenish',
  garbodor: 'G-Max Malodor',
  melmetal: 'G-Max Meltdown',
  rillaboom: 'G-Max Drum Solo',
  cinderace: 'G-Max Fireball',
  inteleon: 'G-Max Hydrosnipe',
  corviknight: 'G-Max Wind Rage',
  orbeetle: 'G-Max Gravitas',
  drednaw: 'G-Max Stonesurge',
  coalossal: 'G-Max Volcalith',
  flapple: 'G-Max Tartness',
  appletun: 'G-Max Sweetness',
  sandaconda: 'G-Max Sandblast',
  toxtricity: 'G-Max Stun Shock',
  centiskorch: 'G-Max Centiferno',
  hatterene: 'G-Max Smite',
  grimmsnarl: 'G-Max Snooze',
  alcremie: 'G-Max Finale',
  copperajah: 'G-Max Steelsurge',
  duraludon: 'G-Max Depletion',
  urshifu: 'G-Max One Blow',
};

const DYNAMAX_ELIGIBLE_DEX_IDS = new Set<number>([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 25, 52, 66, 67, 68, 92, 93, 94, 98, 99, 131, 133, 143, 144, 145, 146,
  243, 244, 245, 374, 375, 376, 480, 481, 482, 529, 530, 569, 615, 809,
  810, 811, 812, 813, 814, 815, 816, 817, 818, 819, 820, 821, 822, 823, 824, 825, 826, 831, 832, 833, 834, 837, 838, 839,
  840, 841, 842, 843, 844, 848, 849, 850, 851, 856, 857, 858, 859, 860, 861, 868, 869, 870, 878, 879, 884, 891, 892,
]);

const CANONICAL_MEGA_POKEAPI_IDS: Record<string, number> = {
  VENUSAUR_MEGA: 10033,
  CHARIZARD_MEGA_X: 10034,
  CHARIZARD_MEGA_Y: 10035,
  BLASTOISE_MEGA: 10036,
  BEEDRILL_MEGA: 10090,
  PIDGEOT_MEGA: 10073,
  ALAKAZAM_MEGA: 10037,
  SLOWBRO_MEGA: 10071,
  GENGAR_MEGA: 10038,
  KANGASKHAN_MEGA: 10039,
  PINSIR_MEGA: 10040,
  GYARADOS_MEGA: 10041,
  AERODACTYL_MEGA: 10042,
  MEWTWO_MEGA_X: 10043,
  MEWTWO_MEGA_Y: 10044,
  AMPHAROS_MEGA: 10045,
  STEELIX_MEGA: 10072,
  SCIZOR_MEGA: 10046,
  HERACROSS_MEGA: 10047,
  HOUNDOOM_MEGA: 10048,
  TYRANITAR_MEGA: 10049,
  SCEPTILE_MEGA: 10065,
  BLAZIKEN_MEGA: 10050,
  SWAMPERT_MEGA: 10064,
  GARDEVOIR_MEGA: 10051,
  SABLEYE_MEGA: 10066,
  MAWILE_MEGA: 10052,
  AGGRON_MEGA: 10053,
  MEDICHAM_MEGA: 10054,
  MANECTRIC_MEGA: 10055,
  SHARPEDO_MEGA: 10070,
  CAMERUPT_MEGA: 10087,
  ALTARIA_MEGA: 10067,
  BANETTE_MEGA: 10056,
  ABSOL_MEGA: 10057,
  GLALIE_MEGA: 10074,
  SALAMENCE_MEGA: 10089,
  METAGROSS_MEGA: 10076,
  LATIAS_MEGA: 10062,
  LATIOS_MEGA: 10063,
  KYOGRE_PRIMAL: 10077,
  GROUDON_PRIMAL: 10078,
  RAYQUAZA_MEGA: 10079,
  LOPUNNY_MEGA: 10088,
  GARCHOMP_MEGA: 10058,
  LUCARIO_MEGA: 10059,
  ABOMASNOW_MEGA: 10060,
  GALLADE_MEGA: 10068,
  AUDINO_MEGA: 10069,
  DIANCIE_MEGA: 10075,
};

const REGIONAL_POKEAPI_IDS: Record<string, number> = {
  RATTATA_ALOLA: 10091,
  RATICATE_ALOLA: 10092,
  RAICHU_ALOLA: 10100,
  SANDSHREW_ALOLA: 10101,
  SANDSLASH_ALOLA: 10102,
  VULPIX_ALOLA: 10103,
  NINETALES_ALOLA: 10104,
  DIGLETT_ALOLA: 10105,
  DUGTRIO_ALOLA: 10106,
  MEOWTH_ALOLA: 10107,
  PERSIAN_ALOLA: 10108,
  GEODUDE_ALOLA: 10109,
  GRAVELER_ALOLA: 10110,
  GOLEM_ALOLA: 10111,
  GRIMER_ALOLA: 10112,
  MUK_ALOLA: 10113,
  EXEGGUTOR_ALOLA: 10114,
  MAROWAK_ALOLA: 10115,
  MEOWTH_GALARIAN: 10161,
  PONYTA_GALARIAN: 10162,
  RAPIDASH_GALARIAN: 10163,
  SLOWPOKE_GALARIAN: 10164,
  SLOWBRO_GALARIAN: 10165,
  FARFETCHD_GALARIAN: 10166,
  WEEZING_GALARIAN: 10167,
  MR_MIME_GALARIAN: 10168,
  ARTICUNO_GALARIAN: 10169,
  ZAPDOS_GALARIAN: 10170,
  MOLTRES_GALARIAN: 10171,
  SLOWKING_GALARIAN: 10172,
  CORSOLA_GALARIAN: 10173,
  ZIGZAGOON_GALARIAN: 10174,
  LINOONE_GALARIAN: 10175,
  DARUMAKA_GALARIAN: 10176,
  DARMANITAN_GALARIAN: 10177,
  DARMANITAN_GALARIAN_STANDARD: 10177,
  YAMASK_GALARIAN: 10179,
  STUNFISK_GALARIAN: 10180,
  GROWLITHE_HISUIAN: 10229,
  ARCANINE_HISUIAN: 10230,
  VOLTORB_HISUIAN: 10231,
  ELECTRODE_HISUIAN: 10232,
  TYPHLOSION_HISUIAN: 10233,
  QWILFISH_HISUIAN: 10234,
  SNEASEL_HISUIAN: 10235,
  SAMUROTT_HISUIAN: 10236,
  LILLIGANT_HISUIAN: 10237,
  ZORUA_HISUIAN: 10238,
  ZOROARK_HISUIAN: 10239,
  BRAVIARY_HISUIAN: 10240,
  SLIGGOO_HISUIAN: 10241,
  GOODRA_HISUIAN: 10242,
  AVALUGG_HISUIAN: 10243,
  DECIDUEYE_HISUIAN: 10244,
  WOOPER_PALDEA: 10253,
  TAUROS_PALDEA_COMBAT: 10250,
  TAUROS_PALDEA_BLAZE: 10251,
  TAUROS_PALDEA_AQUA: 10252,
};

const SPECIAL_FORM_POKEAPI_IDS: Record<string, number> = {
  ROTOM_HEAT: 10008,
  ROTOM_WASH: 10009,
  ROTOM_FROST: 10010,
  ROTOM_FAN: 10011,
  ROTOM_MOW: 10012,
  CASTFORM_SUNNY: 10013,
  CASTFORM_RAINY: 10014,
  CASTFORM_SNOWY: 10015,
  DEOXYS_ATTACK: 10001,
  DEOXYS_DEFENSE: 10002,
  DEOXYS_SPEED: 10003,
  WORMADAM_SANDY: 10004,
  WORMADAM_TRASH: 10005,
  SHAYMIN_SKY: 10006,
  GIRATINA_ORIGIN: 10007,
  BASCULIN_BLUE_STRIPED: 10016,
  BASCULIN_WHITE_STRIPED: 10247,
  DARMANITAN_ZEN: 10017,
  DARMANITAN_GALARIAN_ZEN: 10178,
  MELOETTA_PIROUETTE: 10018,
  TORNADUS_THERIAN: 10019,
  THUNDURUS_THERIAN: 10020,
  LANDORUS_THERIAN: 10021,
  ENAMORUS_THERIAN: 10249,
  KYUREM_BLACK: 10022,
  KYUREM_WHITE: 10023,
  KELDEO_RESOLUTE: 10024,
  AEGISLASH_BLADE: 10026,
  PUMPKABOO_SMALL: 10027,
  PUMPKABOO_LARGE: 10028,
  PUMPKABOO_SUPER: 10029,
  GOURGEIST_SMALL: 10030,
  GOURGEIST_LARGE: 10031,
  GOURGEIST_SUPER: 10032,
  ZYGARDE_TEN_PERCENT: 10181,
  ZYGARDE_COMPLETE: 10120,
  HOOPA_UNBOUND: 10086,
  ORICORIO_POMPOM: 10123,
  ORICORIO_PAU: 10124,
  ORICORIO_SENSU: 10125,
  LYCANROC_MIDNIGHT: 10126,
  LYCANROC_DUSK: 10152,
  WISHIWASHI_SCHOOL: 10127,
  NECROZMA_DUSK_MANE: 10155,
  NECROZMA_DAWN_WINGS: 10156,
  NECROZMA_ULTRA: 10157,
  TOXTRICITY_LOW_KEY: 10184,
  EISCUE_NOICE: 10185,
  MORPEKO_HANGRY: 10187,
  ZACIAN_CROWNED_SWORD: 10188,
  ZAMAZENTA_CROWNED_SHIELD: 10189,
  ETERNATUS_ETERNAMAX: 10190,
  URSHIFU_RAPID_STRIKE: 10191,
  CALYREX_ICE_RIDER: 10193,
  CALYREX_SHADOW_RIDER: 10194,
  DIALGA_ORIGIN: 10245,
  PALKIA_ORIGIN: 10246,
  PALAFIN_HERO: 10256,
  GRENINJA_ASH: 10117,
};

const COSTUME_POKEAPI_IDS: Record<string, number | string> = {
  PIKACHU_ROCK_STAR: 10080,
  PIKACHU_BELLE: 10081,
  PIKACHU_POP_STAR: 10082,
  PIKACHU_PHD: 10083,
  PIKACHU_LIBRE: 10084,
  PIKACHU_COSPLAY: 10085,
  PIKACHU_ORIGINAL_CAP: 10094,
  PIKACHU_HOENN_CAP: 10095,
  PIKACHU_SINNOH_CAP: 10096,
  PIKACHU_UNOVA_CAP: 10097,
  PIKACHU_KALOS_CAP: 10098,
  PIKACHU_ALOLA_CAP: 10099,
  PIKACHU_PARTNER_CAP: 10148,
  PIKACHU_WORLD_CAP: 10160,
  PICHU_SPIKY_EARED: '172-spiky-eared',
  FURFROU_HEART: '676-heart',
  FURFROU_STAR: '676-star',
  FURFROU_DIAMOND: '676-diamond',
  FURFROU_DEBUTANTE: '676-debutante',
  FURFROU_MATRON: '676-matron',
  FURFROU_DANDY: '676-dandy',
  FURFROU_LA_REINE: '676-la-reine',
  FURFROU_KABUKI: '676-kabuki',
  FURFROU_PHARAOH: '676-pharaoh',
};

const VERIFIED_PIKACHU_COSTUME_VARIANTS: Array<{
  id: string;
  pokeapiId: number;
  costumeSlug: string;
  costumeLabel: string;
  name: Record<'cs' | 'en' | 'ja' | 'ru', string>;
}> = [
  { id: 'PIKACHU_ROCK_STAR', pokeapiId: 10080, costumeSlug: 'rock-star', costumeLabel: 'Rock Star', name: { cs: 'Pikachu (Rock Star)', en: 'Pikachu (Rock Star)', ja: 'ピカチュウ (ハードロック)', ru: 'Пикачу (Рок-звезда)' } },
  { id: 'PIKACHU_BELLE', pokeapiId: 10081, costumeSlug: 'belle', costumeLabel: 'Belle', name: { cs: 'Pikachu (Belle)', en: 'Pikachu (Belle)', ja: 'ピカチュウ (マダム)', ru: 'Пикачу (Белль)' } },
  { id: 'PIKACHU_POP_STAR', pokeapiId: 10082, costumeSlug: 'pop-star', costumeLabel: 'Pop Star', name: { cs: 'Pikachu (Pop Star)', en: 'Pikachu (Pop Star)', ja: 'ピカチュウ (アイドル)', ru: 'Пикачу (Поп-звезда)' } },
  { id: 'PIKACHU_PHD', pokeapiId: 10083, costumeSlug: 'phd', costumeLabel: 'Ph.D.', name: { cs: 'Pikachu (Ph.D.)', en: 'Pikachu (Ph.D.)', ja: 'ピカチュウ (ドクター)', ru: 'Пикачу (Доктор)' } },
  { id: 'PIKACHU_LIBRE', pokeapiId: 10084, costumeSlug: 'libre', costumeLabel: 'Libre', name: { cs: 'Pikachu (Libre)', en: 'Pikachu (Libre)', ja: 'ピカチュウ (マスクド)', ru: 'Пикачу (Либре)' } },
  { id: 'PIKACHU_COSPLAY', pokeapiId: 10085, costumeSlug: 'cosplay', costumeLabel: 'Cosplay', name: { cs: 'Pikachu (Cosplay)', en: 'Pikachu (Cosplay)', ja: 'おきがえピカチュウ', ru: 'Пикачу (Косплей)' } },
  { id: 'PIKACHU_ORIGINAL_CAP', pokeapiId: 10094, costumeSlug: 'original-cap', costumeLabel: 'Original Cap', name: { cs: 'Pikachu (Original Cap)', en: 'Pikachu (Original Cap)', ja: 'ピカチュウ (オリジナルキャップ)', ru: 'Пикачу (Оригинальная кепка)' } },
  { id: 'PIKACHU_HOENN_CAP', pokeapiId: 10095, costumeSlug: 'hoenn-cap', costumeLabel: 'Hoenn Cap', name: { cs: 'Pikachu (Hoenn Cap)', en: 'Pikachu (Hoenn Cap)', ja: 'ピカチュウ (ホウエンキャップ)', ru: 'Пикачу (Кепка Хоэнна)' } },
  { id: 'PIKACHU_SINNOH_CAP', pokeapiId: 10096, costumeSlug: 'sinnoh-cap', costumeLabel: 'Sinnoh Cap', name: { cs: 'Pikachu (Sinnoh Cap)', en: 'Pikachu (Sinnoh Cap)', ja: 'ピカチュウ (シンオウキャップ)', ru: 'Пикачу (Кепка Синно)' } },
  { id: 'PIKACHU_UNOVA_CAP', pokeapiId: 10097, costumeSlug: 'unova-cap', costumeLabel: 'Unova Cap', name: { cs: 'Pikachu (Unova Cap)', en: 'Pikachu (Unova Cap)', ja: 'ピカチュウ (イッシュキャップ)', ru: 'Пикачу (Кепка Юновы)' } },
  { id: 'PIKACHU_KALOS_CAP', pokeapiId: 10098, costumeSlug: 'kalos-cap', costumeLabel: 'Kalos Cap', name: { cs: 'Pikachu (Kalos Cap)', en: 'Pikachu (Kalos Cap)', ja: 'ピカチュウ (カロスキャップ)', ru: 'Пикачу (Кепка Калоса)' } },
  { id: 'PIKACHU_ALOLA_CAP', pokeapiId: 10099, costumeSlug: 'alola-cap', costumeLabel: 'Alola Cap', name: { cs: 'Pikachu (Alola Cap)', en: 'Pikachu (Alola Cap)', ja: 'ピカチュウ (アローラキャップ)', ru: 'Пикачу (Кепка Алолы)' } },
  { id: 'PIKACHU_PARTNER_CAP', pokeapiId: 10148, costumeSlug: 'partner-cap', costumeLabel: 'Partner Cap', name: { cs: 'Pikachu (Partner Cap)', en: 'Pikachu (Partner Cap)', ja: 'ピカチュウ (キミにきめたキャップ)', ru: 'Пикачу (Кепка партнёра)' } },
  { id: 'PIKACHU_WORLD_CAP', pokeapiId: 10160, costumeSlug: 'world-cap', costumeLabel: 'World Cap', name: { cs: 'Pikachu (World Cap)', en: 'Pikachu (World Cap)', ja: 'ピカチュウ (ワールドキャップ)', ru: 'Пикачу (Мировая кепка)' } },
];

const FUSION_KEYS = new Set<string>([
  'NECROZMA_DUSK_MANE',
  'NECROZMA_DAWN_WINGS',
  'NECROZMA_ULTRA',
  'KYUREM_BLACK',
  'KYUREM_WHITE',
  'CALYREX_ICE_RIDER',
  'CALYREX_SHADOW_RIDER',
]);

const BATTLE_FORM_KEYS = new Set<string>([
  'ZACIAN_CROWNED_SWORD',
  'ZACIAN_HERO',
  'ZAMAZENTA_CROWNED_SHIELD',
  'ZAMAZENTA_HERO',
  'DIALGA_ORIGIN',
  'PALKIA_ORIGIN',
  'GIRATINA_ORIGIN',
  'DEOXYS_ATTACK',
  'DEOXYS_DEFENSE',
  'DEOXYS_SPEED',
  'SHAYMIN_SKY',
  'TORNADUS_THERIAN',
  'THUNDURUS_THERIAN',
  'LANDORUS_THERIAN',
  'ENAMORUS_THERIAN',
  'URSHIFU_RAPID_STRIKE',
  'URSHIFU_SINGLE_STRIKE',
  'ZYGARDE_TEN_PERCENT',
  'ZYGARDE_COMPLETE',
  'HOOPA_UNBOUND',
  'MELOETTA_PIROUETTE',
  'DARMANITAN_ZEN',
  'DARMANITAN_GALARIAN_ZEN',
  'AEGISLASH_BLADE',
  'WISHIWASHI_SCHOOL',
  'PALAFIN_HERO',
  'ETERNATUS_ETERNAMAX',
  'KELDEO_RESOLUTE',
]);

const FUSION_METADATA: Record<
  string,
  {
    partner: string;
    energyType: string;
    energyAmount: number;
    candy1: string;
    candy1Amount: number;
    candy2?: string;
    candy2Amount?: number;
    signatureMove: { name: string; type: string; pvePower: number; pvpPower: number };
    adventureEffect?: { cs: string; en: string; ja: string; ru: string };
  }
> = {
  NECROZMA_DUSK_MANE: {
    partner: 'Solgaleo',
    energyType: 'Solar Fusion Energy',
    energyAmount: 1000,
    candy1: 'Necrozma Candy',
    candy1Amount: 30,
    candy2: 'Cosmog Candy',
    candy2Amount: 30,
    signatureMove: { name: 'Sunsteel Strike', type: 'Steel', pvePower: 230, pvpPower: 135 },
    adventureEffect: {
      cs: 'Aktivuje denní efekty na 10 minut: promění herní oblohu na den, umožňuje denní evoluce (např. Tyrantrum, Midday Lycanroc) a přitahuje denní Pokémony.',
      en: 'Activates daytime in-game effects for 10 minutes: transforms skybox to day, enables daytime evolutions, and attracts daytime Pokémon spawns.',
      ja: '10分間フィールドを昼状態にし、昼限定の進化を可能にし、昼に出現するポケモンを引き寄せます。',
      ru: 'Активирует дневной эффект на 10 минут: меняет небо на день, позволяет дневные эволюции и привлекает дневных покемонов.',
    },
  },
  NECROZMA_DAWN_WINGS: {
    partner: 'Lunala',
    energyType: 'Lunar Fusion Energy',
    energyAmount: 1000,
    candy1: 'Necrozma Candy',
    candy1Amount: 30,
    candy2: 'Cosmog Candy',
    candy2Amount: 30,
    signatureMove: { name: 'Moongeist Beam', type: 'Ghost', pvePower: 230, pvpPower: 135 },
    adventureEffect: {
      cs: 'Aktivuje noční efekty na 10 minut: promění herní oblohu na noc, umožňuje noční evoluce (např. Aurorus, Midnight Lycanroc) a přitahuje noční Pokémony.',
      en: 'Activates nighttime in-game effects for 10 minutes: transforms skybox to night, enables nighttime evolutions, and attracts nighttime Pokémon spawns.',
      ja: '10分間フィールドを夜状態にし、夜限定の進化を可能にし、夜に出現するポケモンを引き寄せます。',
      ru: 'Активирует ночной эффект на 10 минут: меняет небо на ночь, позволяет ночные эволюции и привлекает ночных покемонов.',
    },
  },
  NECROZMA_ULTRA: {
    partner: 'Solgaleo / Lunala (Ultra Burst)',
    energyType: 'Light Energy',
    energyAmount: 0,
    candy1: 'Necrozma Candy',
    candy1Amount: 0,
    signatureMove: { name: 'Light That Burns the Sky', type: 'Psychic', pvePower: 250, pvpPower: 150 },
  },
  KYUREM_BLACK: {
    partner: 'Zekrom',
    energyType: 'DNA Splicers / Volt Energy',
    energyAmount: 1000,
    candy1: 'Kyurem Candy',
    candy1Amount: 30,
    candy2: 'Zekrom Candy',
    candy2Amount: 30,
    signatureMove: { name: 'Freeze Shock', type: 'Ice', pvePower: 160, pvpPower: 130 },
  },
  KYUREM_WHITE: {
    partner: 'Reshiram',
    energyType: 'DNA Splicers / Flare Energy',
    energyAmount: 1000,
    candy1: 'Kyurem Candy',
    candy1Amount: 30,
    candy2: 'Reshiram Candy',
    candy2Amount: 30,
    signatureMove: { name: 'Ice Burn', type: 'Ice', pvePower: 160, pvpPower: 130 },
  },
  CALYREX_ICE_RIDER: {
    partner: 'Glastrier',
    energyType: 'Reins of Unity',
    energyAmount: 1,
    candy1: 'Calyrex Candy',
    candy1Amount: 30,
    candy2: 'Glastrier Candy',
    candy2Amount: 30,
    signatureMove: { name: 'Glacial Lance', type: 'Ice', pvePower: 140, pvpPower: 130 },
  },
  CALYREX_SHADOW_RIDER: {
    partner: 'Spectrier',
    energyType: 'Reins of Unity',
    energyAmount: 1,
    candy1: 'Calyrex Candy',
    candy1Amount: 30,
    candy2: 'Spectrier Candy',
    candy2Amount: 30,
    signatureMove: { name: 'Astral Barrage', type: 'Ghost', pvePower: 140, pvpPower: 130 },
  },
};

const SIGNATURE_FORM_METADATA: Record<
  string,
  {
    signatureMove: { name: string; type: string; pvePower: number; pvpPower: number };
    adventureEffect?: { cs: string; en: string; ja: string; ru: string };
  }
> = {
  DIALGA_ORIGIN: {
    signatureMove: { name: 'Roar of Time', type: 'Dragon', pvePower: 160, pvpPower: 150 },
    adventureEffect: {
      cs: 'Zastaví odpočítávání časovačů u předmětů jako Incense, Lucky Egg a Star Piece na dobu 6 minut až 24 hodin.',
      en: 'Pauses the timer of in-game items such as Incense, Lucky Eggs, and Star Pieces for 6 minutes up to 24 hours.',
      ja: 'おこう、しあわせタマゴ、ほしのかけら等の有効時間を6分〜最長24時間停止させます。',
      ru: 'Останавливает таймеры предметов Incense, Lucky Egg и Star Piece на время от 6 минут до 24 часов.',
    },
  },
  PALKIA_ORIGIN: {
    signatureMove: { name: 'Spacial Rend', type: 'Dragon', pvePower: 160, pvpPower: 105 },
    adventureEffect: {
      cs: 'Rozšiřuje dosah detekce divokých Pokémonů na mapě z 80 metrů na 160 metrů na dobu 10 minut až 24 hodin.',
      en: 'Expands the map radius for encountering wild Pokémon from 80m to 160m for 10 minutes up to 24 hours.',
      ja: '野生のポケモンと遭遇できるマップ上の範囲を80mから160mへ拡大します。',
      ru: 'Увеличивает радиус обнаружения диких покемонов на карте с 80 до 160 метров на 10 минут до 24 часов.',
    },
  },
  GIRATINA_ORIGIN: {
    signatureMove: { name: 'Shadow Force', type: 'Ghost', pvePower: 140, pvpPower: 120 },
  },
  ZACIAN_CROWNED_SWORD: {
    signatureMove: { name: 'Behemoth Blade', type: 'Steel', pvePower: 200, pvpPower: 130 },
  },
  ZAMAZENTA_CROWNED_SHIELD: {
    signatureMove: { name: 'Behemoth Bash', type: 'Steel', pvePower: 125, pvpPower: 130 },
  },
};

const STARTER_DEX_IDS = new Set<number>([
  1, 2, 3, 4, 5, 6, 7, 8, 9,
  152, 153, 154, 155, 156, 157, 158, 159, 160,
  252, 253, 254, 255, 256, 257, 258, 259, 260,
  387, 388, 389, 390, 391, 392, 393, 394, 395,
  495, 496, 497, 498, 499, 500, 501, 502, 503,
  650, 651, 652, 653, 654, 655, 656, 657, 658,
  722, 723, 724, 725, 726, 727, 728, 729, 730,
  810, 811, 812, 813, 814, 815, 816, 817, 818,
  906, 907, 908, 909, 910, 911, 912, 913, 914,
]);

const BABY_DEX_IDS = new Set<number>([
  172, 173, 174, 175, 236, 238, 239, 240,
  298, 360, 406, 433, 438, 439, 440, 446, 447, 458, 848,
]);

const PARADOX_DEX_IDS = new Set<number>([
  984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995,
  1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023,
]);

const MYTHICAL_DEX_IDS = new Set<number>([
  151, 251, 385, 386, 489, 490, 491, 492, 493, 494,
  647, 648, 649, 719, 720, 721, 801, 802, 807, 808, 809, 893, 1025,
]);

const UNRELEASED_GEN_1_TO_7_IDS = new Set<number>([
  489, 490, 493, 746, 771, 772, 773, 774, 778, 801,
]);

const RELEASED_GEN_8_IDS = new Set<number>([
  810, 811, 812, 813, 814, 815, 816, 817, 818, 819, 820,
  821, 822, 823, 824, 825, 826, 827, 828, 829, 830, 831, 832,
  833, 834, 835, 836, 837, 838, 839, 840, 841, 842, 843, 844,
  845, 846, 847, 848, 849, 850, 851, 852, 853, 854, 855, 856,
  857, 858, 859, 860, 861, 862, 863, 864, 865, 866, 867, 870,
  872, 873, 874, 876, 877, 884, 885, 886, 887, 888, 889, 890,
  891, 892, 893, 894, 895, 899, 900, 901, 903, 904, 905,
]);

const RELEASED_GEN_9_IDS = new Set<number>([
  906, 907, 908, 909, 910, 911, 912, 913, 914, 915, 916,
  917, 918, 919, 920, 921, 922, 923, 924, 925, 926, 927,
  928, 929, 930, 935, 936, 937, 938, 939, 944, 945, 953,
  954, 955, 956, 957, 958, 959, 960, 961, 962, 965, 966,
  968, 971, 972, 974, 975, 978, 979, 980, 982, 983, 996,
  997, 998, 999, 1000, 1011, 1012, 1013, 1019,
]);

const PURIFICATION_1000_IDS = new Set<number>([
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 41, 42, 129, 130, 161, 162, 263, 264, 265, 266, 267, 268, 269, 304, 305, 306,
]);

const FORMS_EXCLUDED_FROM_SHADOW = new Set<string>([
  'NECROZMA_DAWN_WINGS', 'NECROZMA_DUSK_MANE', 'NECROZMA_ULTRA',
  'KYUREM_BLACK', 'KYUREM_WHITE',
  'ZACIAN_CROWNED_SWORD', 'ZAMAZENTA_CROWNED_SHIELD',
  'ETERNATUS_ETERNAMAX', 'ETERNATUS',
  'CALYREX_ICE_RIDER', 'CALYREX_SHADOW_RIDER', 'CALYREX',
  'PALAFIN_HERO', 'PALAFIN_ZERO',
  'KORAIDON_APEX', 'KORAIDON',
  'MIRAIDON_ULTIMATE', 'MIRAIDON',
  'TERAPAGOS_STELLAR', 'TERAPAGOS_TERASTAL', 'TERAPAGOS',
  'PECHARUNT', 'OGERPON',
  'TING_LU', 'CHIEN_PAO', 'WO_CHIEN', 'CHI_YU',
  'OKIDOGI', 'MUNKIDORI', 'FEZANDIPITI',
]);

// Preferred canonical base speciesId in PvPoke for multi-form dex entries
const PREFERRED_BASE_SPECIES_ID: Record<number, string> = {
  122: 'mr_mime',
  412: 'burmy_plant',
  413: 'wormadam_plant',
  421: 'cherrim_overcast',
  487: 'giratina_altered',
  492: 'shaymin_land',
  555: 'darmanitan_standard',
  641: 'tornadus_incarnate',
  642: 'thundurus_incarnate',
  645: 'landorus_incarnate',
  647: 'keldeo_ordinary',
  648: 'meloetta_aria',
  681: 'aegislash_shield',
  710: 'pumpkaboo_average',
  711: 'gourgeist_average',
  741: 'oricorio_baile',
  745: 'lycanroc_midday',
  774: 'minior_meteor',
  875: 'eiscue_ice',
  876: 'indeedee_male',
  877: 'morpeko_full_belly',
  888: 'zacian_hero',
  889: 'zamazenta_hero',
  892: 'urshifu_single_strike',
  902: 'basculegion_male',
  905: 'enamorus_incarnate',
  978: 'tatsugiri_curly',
};

// ─── TYPES ───────────────────────────────────────────────────────────────────

interface PvPokePokemon {
  dex: number;
  speciesName: string;
  speciesId: string;
  baseStats: { atk: number; def: number; hp: number };
  types: string[];
  fastMoves?: string[];
  chargedMoves?: string[];
  eliteMoves?: string[];
  legacyMoves?: string[];
  tags?: string[];
  released?: boolean;
  family?: { id: string; parent?: string; evolutions?: string[] };
}

interface PvPokeMove {
  moveId: string;
  name: string;
  type: string;
  power?: number;
  energy?: number;
  energyGain?: number;
}

interface PveMoveRecord {
  id: string;
  name: string;
  type: string;
  category: 'fast' | 'charged';
  power: number;
  energy: number;
  durationMs: number;
}

interface PokeApiSpeciesRow {
  dexId: number;
  identifier: string;
  generation: number;
  evolvesFrom: number | null;
  evolutionChainId: number;
  isBaby: boolean;
  isLegendary: boolean;
  isMythical: boolean;
}

// ─── HELPERS ────────────────────────────────────────────────────────────────

function capitalizeType(raw: string | undefined): string {
  if (!raw || raw.toLowerCase() === 'none') return '';
  return raw.toLowerCase().replace(/^./, (c) => c.toUpperCase());
}

function parseTypes(rawTypes: string[] | undefined): string[] {
  const result = (rawTypes || []).map(capitalizeType).filter(Boolean);
  return result.length > 0 ? result : ['Normal'];
}

function formatSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && content[i + 1] === '\n') i++;
      row.push(field);
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function ensurePokeApiCsvs(): Promise<void> {
  fs.mkdirSync(POKEAPI_CACHE_DIR, { recursive: true });
  for (const src of POKEAPI_CSVS) {
    const dest = path.join(POKEAPI_CACHE_DIR, src.file);
    if (!fs.existsSync(dest)) {
      console.log(`⬇️  Downloading PokéAPI CSV: ${src.file}...`);
      const res = await axios.get<string>(src.url, { timeout: 20000, responseType: 'text' });
      fs.writeFileSync(dest, res.data, 'utf-8');
    }
  }
}

/**
 * Normalizes a PvPoke speciesId (e.g. `rattata_alolan`, `wooper_paldean`, `oricorio_pom_pom`)
 * into canonical uppercase variant IDs (`RATTATA_ALOLA`, `WOOPER_PALDEA`, `ORICORIO_POMPOM`).
 */
function toCanonicalVariantId(speciesId: string): string {
  const upper = speciesId.toUpperCase();
  if (upper.endsWith('_ALOLAN')) return upper.replace(/_ALOLAN$/, '_ALOLA');
  if (upper.endsWith('_PALDEAN')) return upper.replace(/_PALDEAN$/, '_PALDEA');
  if (upper === 'TAUROS_PALDEAN_COMBAT' || upper === 'TAUROS_COMBAT') return 'TAUROS_PALDEA_COMBAT';
  if (upper === 'TAUROS_PALDEAN_BLAZE' || upper === 'TAUROS_BLAZE') return 'TAUROS_PALDEA_BLAZE';
  if (upper === 'TAUROS_PALDEAN_AQUA' || upper === 'TAUROS_AQUA') return 'TAUROS_PALDEA_AQUA';
  if (upper === 'ORICORIO_POM_POM') return 'ORICORIO_POMPOM';
  if (upper === 'ZYGARDE_10') return 'ZYGARDE_TEN_PERCENT';
  if (upper === 'ZYGARDE_COMPLETE') return 'ZYGARDE_COMPLETE';
  return upper;
}

function getBaseSpeciesKey(nameEn: string): string {
  return nameEn
    .toUpperCase()
    .replace(/['’.\-:]/g, '')
    .replace(/\s+/g, '_')
    .replace(/♀/g, '_FEMALE')
    .replace(/♂/g, '_MALE');
}

function getRarityClass(dexId: number, gmEntry: PvPokePokemon | undefined, speciesRow: PokeApiSpeciesRow): string {
  const tags = gmEntry?.tags || [];
  if (speciesRow.isMythical || tags.includes('mythical') || MYTHICAL_DEX_IDS.has(dexId)) return 'mythical';
  if (tags.includes('ultrabeast')) return 'ultra_beast';
  if (speciesRow.isLegendary || tags.includes('legendary')) return 'legendary';
  if (PARADOX_DEX_IDS.has(dexId)) return 'paradox';
  if (tags.includes('starter') || STARTER_DEX_IDS.has(dexId)) return 'starter';
  if (speciesRow.isBaby || BABY_DEX_IDS.has(dexId)) return 'baby';
  return 'standard';
}

function isPokemonReleased(dex: number, gmEntry?: PvPokePokemon): boolean {
  if (dex <= 809) return !UNRELEASED_GEN_1_TO_7_IDS.has(dex);
  if (dex <= 905) return RELEASED_GEN_8_IDS.has(dex) || Boolean(gmEntry?.released);
  if (dex <= 1025) return RELEASED_GEN_9_IDS.has(dex) || Boolean(gmEntry?.released);
  return false;
}

function getPurificationCost(dex: number, rarityClass: string): number {
  if (rarityClass === 'legendary' || rarityClass === 'mythical' || rarityClass === 'ultra_beast') return 20000;
  if (PURIFICATION_1000_IDS.has(dex)) return 1000;
  return 3000;
}

function formatMoveDisplayName(moveId: string): string {
  return moveId
    .replace(/_FAST$/, '')
    .replace(/_PLUS_PLUS$/, '++')
    .replace(/_PLUS$/, '+')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractMovesFromPvPoke(
  gmEntry: PvPokePokemon | undefined,
  pveMovesById: Map<string, PveMoveRecord>,
  gmMovesById: Map<string, PvPokeMove>
): { quickMoves: Array<{ name: string; type: string; isElite: boolean }>; cinematicMoves: Array<{ name: string; type: string; isElite: boolean }> } {
  if (!gmEntry) return { quickMoves: [], cinematicMoves: [] };

  const eliteSet = new Set<string>([...(gmEntry.eliteMoves || []), ...(gmEntry.legacyMoves || [])]);

  const mapList = (ids: string[] | undefined) => {
    const out: Array<{ name: string; type: string; isElite: boolean }> = [];
    const seen = new Set<string>();
    for (const rawId of ids || []) {
      const cleanId = rawId.replace(/_FAST$/, '');
      if (cleanId === 'FRUSTRATION' || cleanId === 'RETURN') continue;
      const pve = pveMovesById.get(cleanId);
      const pvp = gmMovesById.get(cleanId);
      const name = pve?.name || pvp?.name || formatMoveDisplayName(cleanId);
      const type = pve?.type || capitalizeType(pvp?.type) || 'Normal';
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ name, type, isElite: eliteSet.has(rawId) || eliteSet.has(cleanId) });
    }
    return out;
  };

  return {
    quickMoves: mapList(gmEntry.fastMoves),
    cinematicMoves: mapList(gmEntry.chargedMoves),
  };
}

function selectBasePvPokeEntry(dexId: number, candidates: PvPokePokemon[]): PvPokePokemon | undefined {
  const nonShadow = candidates.filter(
    (p) => !p.speciesId.endsWith('_shadow') && !p.speciesId.includes('_mega') && !p.speciesId.includes('_primal') && !(p.tags || []).includes('mega')
  );
  if (nonShadow.length === 0) return candidates[0];

  const preferredId = PREFERRED_BASE_SPECIES_ID[dexId];
  if (preferredId) {
    const match = nonShadow.find((p) => p.speciesId === preferredId);
    if (match) return match;
  }

  // Prefer non-regional unsuffixed entry
  const nonRegional = nonShadow.filter(
    (p) => !(p.tags || []).some((t) => ['alolan', 'galarian', 'hisuian', 'paldean'].includes(t))
  );
  const pool = nonRegional.length > 0 ? nonRegional : nonShadow;
  const exact = pool.find((p) => !p.speciesId.includes('_'));
  return exact || pool[0];
}

// ─── MAIN BUILD PIPELINE ────────────────────────────────────────────────────

async function main() {
  // 1. Ensure PvPoke Gamemaster cache exists (MIT)
  if (!fs.existsSync(GAMEMASTER_PATH) || fs.statSync(GAMEMASTER_PATH).size < 100000) {
    console.log('🔄 Syncing PvPoke Gamemaster (MIT)...');
    await checkAndSyncPvPokeGamemaster(true);
  }
  const gamemaster = JSON.parse(fs.readFileSync(GAMEMASTER_PATH, 'utf-8')) as {
    pokemon: PvPokePokemon[];
    moves: PvPokeMove[];
  };
  console.log(`📊 Loaded PvPoke Gamemaster: ${gamemaster.pokemon.length} Pokémon forms, ${gamemaster.moves.length} moves.`);

  // 2. Ensure PokéAPI CSVs (BSD-3-Clause)
  await ensurePokeApiCsvs();

  // 3. Load factual PvE move registry + Russian species proper nouns
  const pveMovesById = new Map<string, PveMoveRecord>();
  if (fs.existsSync(PVE_MOVES_PATH)) {
    const rawPve = JSON.parse(fs.readFileSync(PVE_MOVES_PATH, 'utf-8')) as { moves: PveMoveRecord[] };
    for (const m of rawPve.moves || []) {
      pveMovesById.set(m.id, m);
    }
  }
  const gmMovesById = new Map<string, PvPokeMove>(gamemaster.moves.map((m) => [m.moveId, m]));

  const ruNamesMap: Record<string, string> = fs.existsSync(RU_NAMES_PATH)
    ? JSON.parse(fs.readFileSync(RU_NAMES_PATH, 'utf-8'))
    : {};

  // 4. Parse PokéAPI pokemon_species.csv
  const speciesRows: PokeApiSpeciesRow[] = [];
  const chainMembers = new Map<number, number[]>();
  const childrenByParent = new Map<number, number[]>();

  const specLines = parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_species.csv'), 'utf-8')).slice(1);
  for (const cols of specLines) {
    const dexId = Number(cols[0]);
    if (!dexId || dexId > 1025) continue;
    const evolvesFrom = cols[3] ? Number(cols[3]) : null;
    const evolutionChainId = Number(cols[4]) || dexId;
    const row: PokeApiSpeciesRow = {
      dexId,
      identifier: cols[1],
      generation: Number(cols[2]) || 1,
      evolvesFrom,
      evolutionChainId,
      isBaby: cols[11] === '1',
      isLegendary: cols[16] === '1',
      isMythical: cols[17] === '1',
    };
    speciesRows.push(row);

    if (!chainMembers.has(evolutionChainId)) chainMembers.set(evolutionChainId, []);
    chainMembers.get(evolutionChainId)!.push(dexId);

    if (evolvesFrom) {
      if (!childrenByParent.has(evolvesFrom)) childrenByParent.set(evolvesFrom, []);
      childrenByParent.get(evolvesFrom)!.push(dexId);
    }
  }

  // 5. Parse PokéAPI pokemon_species_names.csv (EN = 9, JA = 11)
  const enNameByDex = new Map<number, string>();
  const jaNameByDex = new Map<number, string>();
  const nameLines = parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_species_names.csv'), 'utf-8')).slice(1);
  for (const cols of nameLines) {
    const dexId = Number(cols[0]);
    const langId = Number(cols[1]);
    const name = (cols[2] || '').trim();
    if (!dexId || !name) continue;
    if (langId === 9) enNameByDex.set(dexId, name);
    if (langId === 11) jaNameByDex.set(dexId, name);
  }

  // 6. Group PvPoke entries by dexId
  const gmByDex = new Map<number, PvPokePokemon[]>();
  for (const p of gamemaster.pokemon) {
    if (!p.dex) continue;
    if (!gmByDex.has(p.dex)) gmByDex.set(p.dex, []);
    gmByDex.get(p.dex)!.push(p);
  }

  // 7. Synthesize all 1,025 species
  const catalogEntries: any[] = [];

  for (const spec of speciesRows) {
    const dexId = spec.dexId;
    const gmCandidates = gmByDex.get(dexId) || [];
    const baseGm = selectBasePvPokeEntry(dexId, gmCandidates);

    const nameEn = enNameByDex.get(dexId) || baseGm?.speciesName || spec.identifier;
    const nameJa = jaNameByDex.get(dexId) || nameEn;
    const nameRu = ruNamesMap[String(dexId)] || nameEn;
    const slug = formatSlug(nameEn);
    const baseKey = getBaseSpeciesKey(nameEn);

    // Canonical Base Types Correction (Zacian & Zamazenta Hero forms)
    let types = parseTypes(baseGm?.types);
    if (dexId === 888) types = ['Fairy'];
    else if (dexId === 889) types = ['Fighting'];

    const stats = {
      attack: baseGm?.baseStats?.atk || 100,
      defense: baseGm?.baseStats?.def || 100,
      stamina: baseGm?.baseStats?.hp || 100,
    };

    const maxCp = {
      lv15: calculateCp(stats.attack, stats.defense, stats.stamina, CPM_LV15),
      lv20: calculateCp(stats.attack, stats.defense, stats.stamina, CPM_LV20),
      lv25: calculateCp(stats.attack, stats.defense, stats.stamina, CPM_LV25),
      lv40: calculateCp(stats.attack, stats.defense, stats.stamina, CPM_LV40),
      lv50: calculateCp(stats.attack, stats.defense, stats.stamina, CPM_LV50),
    };

    const rarityClass = getRarityClass(dexId, baseGm, spec);
    const isReleased = isPokemonReleased(dexId, baseGm);
    const hasDyn = DYNAMAX_ELIGIBLE_DEX_IDS.has(dexId) || Boolean(GMAX_POKEAPI_IDS[slug]);
    const hasGmax = Boolean(GMAX_POKEAPI_IDS[slug]);
    const hasShadow =
      isReleased &&
      !FORMS_EXCLUDED_FROM_SHADOW.has(baseKey) &&
      rarityClass !== 'mythical';

    const variants: any[] = [];
    const seenVariantIds = new Set<string>();

    // A. Megas & Primals from PvPoke Gamemaster
    let hasMega = false;
    for (const cand of gmCandidates) {
      if (cand.speciesId.endsWith('_shadow')) continue;
      const isMegaOrPrimal =
        cand.speciesId.includes('_mega') ||
        cand.speciesId.includes('_primal') ||
        (cand.tags || []).includes('mega');
      if (!isMegaOrPrimal) continue;

      const canonId = toCanonicalVariantId(cand.speciesId);
      const pokeapiId = CANONICAL_MEGA_POKEAPI_IDS[canonId];
      if (!pokeapiId || seenVariantIds.has(canonId)) continue;
      seenVariantIds.add(canonId);
      hasMega = true;

      const isPrimal = canonId.includes('PRIMAL');
      const mTypes = parseTypes(cand.types);
      const mStats = {
        attack: cand.baseStats?.atk || stats.attack,
        defense: cand.baseStats?.def || stats.defense,
        stamina: cand.baseStats?.hp || stats.stamina,
      };
      const mCp = calculateCp(mStats.attack, mStats.defense, mStats.stamina, CPM_LV50);

      const enLabel = isPrimal
        ? `Primal ${nameEn}`
        : canonId.endsWith('_MEGA_X')
          ? `Mega ${nameEn} X`
          : canonId.endsWith('_MEGA_Y')
            ? `Mega ${nameEn} Y`
            : `Mega ${nameEn}`;

      const jaLabel = isPrimal
        ? `ゲンシ${nameJa}`
        : canonId.endsWith('_MEGA_X')
          ? `メガ${nameJa} X`
          : canonId.endsWith('_MEGA_Y')
            ? `メガ${nameJa} Y`
            : `メガ${nameJa}`;

      const ruLabel = isPrimal
        ? `Первобытный ${nameRu}`
        : canonId.endsWith('_MEGA_X')
          ? `Мега ${nameRu} X`
          : canonId.endsWith('_MEGA_Y')
            ? `Мега ${nameRu} Y`
            : `Мега ${nameRu}`;

      variants.push({
        id: canonId,
        category: isPrimal ? 'primal' : 'mega',
        name: {
          cs: enLabel,
          en: enLabel,
          ja: jaLabel,
          ru: ruLabel,
        },
        types: mTypes,
        stats: mStats,
        maxCp: mCp,
        megaEnergyFirstCost: isPrimal ? 400 : 200,
        spriteOverrides: {
          officialArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokeapiId}.png`,
          shinyArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${pokeapiId}.png`,
        },
      });
    }

    // B. Gigantamax
    if (hasGmax) {
      const gmaxId = GMAX_POKEAPI_IDS[slug];
      const gmaxMove = GMAX_MOVES[slug] || 'G-Max Strike';
      const gmaxVarId = `${baseKey}_GMAX`;
      seenVariantIds.add(gmaxVarId);
      variants.push({
        id: gmaxVarId,
        category: 'gigantamax',
        name: {
          cs: `Gigantamax ${nameEn}`,
          en: `Gigantamax ${nameEn}`,
          ja: `キョダイマックス ${nameJa}`,
          ru: `Гигантамакс ${nameRu}`,
        },
        types,
        stats,
        maxCp: maxCp.lv50,
        gmaxMoveName: gmaxMove,
        spriteOverrides: {
          officialArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${gmaxId}.png`,
          shinyArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${gmaxId}.png`,
        },
      });
    }

    // C. Dynamax
    if (hasDyn && !hasGmax) {
      const dynId = `${baseKey}_DYNAMAX`;
      seenVariantIds.add(dynId);
      variants.push({
        id: dynId,
        category: 'dynamax',
        name: {
          cs: `Dynamax ${nameEn}`,
          en: `Dynamax ${nameEn}`,
          ja: `ダイマックス ${nameJa}`,
          ru: `Динамакс ${nameRu}`,
        },
        types,
        stats,
        maxCp: maxCp.lv50,
      });
    }

    // D. Shadow
    if (hasShadow) {
      const shadowStats = {
        attack: Math.round(stats.attack * 1.2),
        defense: Math.round(stats.defense * (5 / 6)),
        stamina: stats.stamina,
      };
      const shadowId = `${baseKey}_SHADOW`;
      seenVariantIds.add(shadowId);
      variants.push({
        id: shadowId,
        category: 'shadow',
        name: {
          cs: `Shadow ${nameEn}`,
          en: `Shadow ${nameEn}`,
          ja: `シャドウ ${nameJa}`,
          ru: `Теневой ${nameRu}`,
        },
        types,
        stats: shadowStats,
        maxCp: maxCp.lv50,
        purificationStardust: getPurificationCost(dexId, rarityClass),
      });
    }

    // E. Regional, Fusion, Battle, Costume & Alternate Forms from PvPoke Gamemaster
    let hasRegional = false;
    let hasFusion = false;
    let hasBattleForm = false;
    let hasAlternateForm = false;
    let hasCostumes = false;

    for (const cand of gmCandidates) {
      if (cand === baseGm) continue;
      if (cand.speciesId.endsWith('_shadow')) continue;
      if (cand.speciesId.includes('_mega') || cand.speciesId.includes('_primal') || (cand.tags || []).includes('mega')) continue;
      if (cand.speciesId.endsWith('_xs') || cand.speciesId.includes('halloween') || cand.speciesId.includes('costume')) continue;

      const canonId = toCanonicalVariantId(cand.speciesId);
      if (seenVariantIds.has(canonId)) continue;
      if (canonId === `${baseKey}_ICE` && dexId === 875) continue; // base Eiscue already represents Ice Face
      seenVariantIds.add(canonId);

      const tags = cand.tags || [];
      const isRegional =
        tags.some((t) => ['alolan', 'galarian', 'hisuian', 'paldean'].includes(t)) ||
        canonId.includes('ALOLA') ||
        canonId.includes('GALAR') ||
        canonId.includes('HISUI') ||
        canonId.includes('PALDEA');
      const isFusion = FUSION_KEYS.has(canonId);
      const isBattleForm = BATTLE_FORM_KEYS.has(canonId);
      const EXTRA_COSTUME_VARIANT_IDS = new Set([
        'PIKACHU_FLYING',
        'PIKACHU_KARIYUSHI',
        'PIKACHU_5TH_ANNIVERSARY',
        'PIKACHU_HORIZONS',
        'PIKACHU_SHAYMIN',
        'MEWTWO_ARMORED',
      ]);
      const isCostume = COSTUME_POKEAPI_IDS[canonId] !== undefined || EXTRA_COSTUME_VARIANT_IDS.has(canonId);

      let category: 'regional' | 'fusion' | 'battle_form' | 'alternate_form' | 'costume' = 'alternate_form';
      if (isRegional) {
        category = 'regional';
        hasRegional = true;
      } else if (isFusion) {
        category = 'fusion';
        hasFusion = true;
      } else if (isBattleForm) {
        category = 'battle_form';
        hasBattleForm = true;
      } else if (isCostume) {
        category = 'costume';
        hasCostumes = true;
      } else {
        category = 'alternate_form';
        hasAlternateForm = true;
      }

      let region: 'alola' | 'galar' | 'hisui' | 'paldea' | undefined;
      if (isRegional) {
        if (tags.includes('galarian') || canonId.includes('GALAR')) region = 'galar';
        else if (tags.includes('hisuian') || canonId.includes('HISUI')) region = 'hisui';
        else if (tags.includes('paldean') || canonId.includes('PALDEA')) region = 'paldea';
        else region = 'alola';
      }

      const rTypes = parseTypes(cand.types);
      const rStats = {
        attack: cand.baseStats?.atk || stats.attack,
        defense: cand.baseStats?.def || stats.defense,
        stamina: cand.baseStats?.hp || stats.stamina,
      };
      const rCp = calculateCp(rStats.attack, rStats.defense, rStats.stamina, CPM_LV50);

      // Clean PokeAPI/sprites CC0 artwork override (100% open-licensed sprites only)
      const pokeapiId =
        COSTUME_POKEAPI_IDS[canonId] ||
        SPECIAL_FORM_POKEAPI_IDS[canonId] ||
        REGIONAL_POKEAPI_IDS[canonId];
      const spriteOverrides = pokeapiId
        ? {
            officialArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokeapiId}.png`,
            shinyArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${pokeapiId}.png`,
          }
        : undefined;

      const { quickMoves: formQuick, cinematicMoves: formCinematic } = extractMovesFromPvPoke(
        cand,
        pveMovesById,
        gmMovesById
      );

      const fusionData = FUSION_METADATA[canonId];
      const signatureData = SIGNATURE_FORM_METADATA[canonId];

      const regionLabelJa: Record<string, string> = {
        alola: 'アローラ',
        galar: 'ガラル',
        hisui: 'ヒスイ',
        paldea: 'パルデア',
      };
      const formLabelEn = cand.speciesName || canonId;

      const formVariant: any = {
        id: canonId,
        category,
        name: {
          cs: formLabelEn,
          en: formLabelEn,
          ja: region ? `${nameJa} (${regionLabelJa[region]})` : `${nameJa} (${formLabelEn.replace(nameEn, '').replace(/[()]/g, '').trim() || formLabelEn})`,
          ru: formLabelEn.replace(nameEn, nameRu),
        },
        types: rTypes,
        stats: rStats,
        maxCp: rCp,
      };

      if (region) formVariant.regionalRegion = region;
      if (isCostume) {
        const costumeMeta = VERIFIED_PIKACHU_COSTUME_VARIANTS.find((c) => c.id === canonId);
        formVariant.costumeSlug = costumeMeta?.costumeSlug || canonId.toLowerCase().replace(/^[^_]+_/, '').replace(/_/g, '-');
        formVariant.costumeLabel = costumeMeta?.costumeLabel || formLabelEn.replace(nameEn, '').replace(/[()]/g, '').trim();
      }
      if (spriteOverrides) formVariant.spriteOverrides = spriteOverrides;
      if (formQuick.length > 0) formVariant.quickMoves = formQuick;
      if (formCinematic.length > 0) formVariant.cinematicMoves = formCinematic;

      if (fusionData) {
        formVariant.fusionPartner = fusionData.partner;
        formVariant.fusionEnergyCost = {
          energyType: fusionData.energyType,
          energyAmount: fusionData.energyAmount,
          candy1: fusionData.candy1,
          candy1Amount: fusionData.candy1Amount,
          candy2: fusionData.candy2,
          candy2Amount: fusionData.candy2Amount,
        };
        formVariant.signatureMove = fusionData.signatureMove;
        if (fusionData.adventureEffect) formVariant.adventureEffect = fusionData.adventureEffect;
      }

      if (signatureData) {
        formVariant.signatureMove = signatureData.signatureMove;
        if (signatureData.adventureEffect) formVariant.adventureEffect = signatureData.adventureEffect;
      }

      variants.push(formVariant);
    }

    // F. Ensure verified PokeAPI Pikachu Cosplay & Cap costume variants (#25) are populated with spriteOverrides
    if (dexId === 25) {
      for (const pikachuCostume of VERIFIED_PIKACHU_COSTUME_VARIANTS) {
        if (seenVariantIds.has(pikachuCostume.id)) continue;
        seenVariantIds.add(pikachuCostume.id);
        hasCostumes = true;
        variants.push({
          id: pikachuCostume.id,
          category: 'costume',
          name: pikachuCostume.name,
          types,
          stats,
          maxCp: maxCp.lv50,
          costumeSlug: pikachuCostume.costumeSlug,
          costumeLabel: pikachuCostume.costumeLabel,
          spriteOverrides: {
            officialArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pikachuCostume.pokeapiId}.png`,
            shinyArtwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${pikachuCostume.pokeapiId}.png`,
          },
        });
      }
    }

    // G. Ensure Calyrex Shadow Rider (#898) is represented even when absent from PvPoke
    if (dexId === 898 && !variants.some((v) => v.id === 'CALYREX_SHADOW_RIDER')) {
      hasFusion = true;
      const shadowStats = { attack: 324, defense: 186, stamina: 205 };
      variants.push({
        id: 'CALYREX_SHADOW_RIDER',
        category: 'fusion',
        name: {
          cs: 'Calyrex (Shadow Rider)',
          en: 'Calyrex (Shadow Rider)',
          ja: 'バドレックス (こくばじょうのすがた)',
          ru: 'Калирекс (Shadow Rider)',
        },
        types: ['Psychic', 'Ghost'],
        stats: shadowStats,
        maxCp: calculateCp(shadowStats.attack, shadowStats.defense, shadowStats.stamina, CPM_LV50),
        fusionPartner: 'Spectrier',
        fusionEnergyCost: {
          energyType: 'Reins of Unity',
          energyAmount: 1,
          candy1: 'Calyrex Candy',
          candy1Amount: 30,
          candy2: 'Spectrier Candy',
          candy2Amount: 30,
        },
        signatureMove: {
          name: 'Astral Barrage',
          type: 'Ghost',
          pvePower: 140,
          pvpPower: 130,
        },
        spriteOverrides: {
          officialArtwork: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10194.png',
          shinyArtwork: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/10194.png',
        },
        quickMoves: [
          { name: 'Confusion', type: 'Psychic', isElite: false },
          { name: 'Hex', type: 'Ghost', isElite: false },
        ],
        cinematicMoves: [
          { name: 'Shadow Ball', type: 'Ghost', isElite: false },
          { name: 'Psychic', type: 'Psychic', isElite: false },
          { name: 'Energy Ball', type: 'Grass', isElite: false },
        ],
      });
    }

    // Evolutions from PokéAPI species tree
    const directChildren = (childrenByParent.get(dexId) || []).sort((a, b) => a - b);
    const evolutions = directChildren.map((targetDex) => {
      const targetNameEn = enNameByDex.get(targetDex) || String(targetDex);
      const evoDepth = spec.evolvesFrom ? 2 : 1;
      const defaultCandies = directChildren.length > 2 ? 25 : evoDepth === 2 ? 100 : 25;
      return {
        targetDexId: targetDex,
        targetName: getBaseSpeciesKey(targetNameEn),
        candies: defaultCandies,
        itemRequired: null,
        questRequirement: null,
      };
    });

    const evolutionChainIds = [...(chainMembers.get(spec.evolutionChainId) || [dexId])].sort((a, b) => a - b);

    // Base movesets from PvPoke Gamemaster
    const { quickMoves, cinematicMoves } = extractMovesFromPvPoke(baseGm, pveMovesById, gmMovesById);

    catalogEntries.push({
      dexId,
      slug,
      generation: spec.generation || 1,
      names: {
        cs: nameEn,
        en: nameEn,
        ja: nameJa,
        ru: nameRu,
      },
      types,
      stats,
      maxCp,
      rarityClass,
      isReleasedInGo: isReleased,
      canBeShinyInGo: isReleased && dexId <= 800,
      hasDynamax: hasDyn,
      hasGigantamax: hasGmax,
      hasMega,
      hasShadow,
      hasRegionalVariants: hasRegional,
      hasFusions: hasFusion,
      hasBattleForms: hasBattleForm,
      hasAlternateForms: hasAlternateForm,
      ...(hasCostumes ? { hasCostumes: true } : {}),
      variants,
      evolutions,
      evolutionChainIds,
      quickMoves,
      cinematicMoves,
    });
  }

  catalogEntries.sort((a, b) => a.dexId - b.dexId);

  // 1. Write pokedexCatalog.json (compact minified)
  const jsonContent = JSON.stringify(catalogEntries);
  fs.writeFileSync(JSON_OUTPUT_PATH, jsonContent, 'utf-8');
  console.log(`✅ Pokedex JSON written to: ${JSON_OUTPUT_PATH} (${catalogEntries.length} species)`);
  console.log(`📦 JSON Size: ${(Buffer.byteLength(jsonContent, 'utf-8') / 1024).toFixed(1)} KB`);

  // 2. Write pokedexCatalog.ts (clean TypeScript interface and typed wrapper)
  const tsContent = `/**
 * pokedexCatalog.ts — Complete Static Pokédex Database for Pokémon GO
 *
 * Generated automatically by backend/src/scripts/generatePokedexCatalog.ts
 * Data sources: PvPoke Gamemaster (MIT License) + PokéAPI CSVs (BSD-3-Clause)
 */

import pokedexDataJson from './pokedexCatalog.json';

export type PokemonType =
  | 'Normal' | 'Fire' | 'Water' | 'Grass' | 'Electric' | 'Ice'
  | 'Fighting' | 'Poison' | 'Ground' | 'Flying' | 'Psychic' | 'Bug'
  | 'Rock' | 'Ghost' | 'Dragon' | 'Dark' | 'Steel' | 'Fairy';

export type VariantCategory =
  | 'mega'
  | 'primal'
  | 'gigantamax'
  | 'dynamax'
  | 'shadow'
  | 'regional'
  | 'fusion'
  | 'battle_form'
  | 'alternate_form'
  | 'costume';

export type RegionalRegion = 'alola' | 'galar' | 'hisui' | 'paldea';
export type RarityClass = 'standard' | 'starter' | 'baby' | 'legendary' | 'mythical' | 'ultra_beast' | 'paradox';

export interface PokedexMove {
  name: string;
  type: PokemonType;
  isElite?: boolean;
}

export interface PokedexVariant {
  id: string;
  category: VariantCategory;
  name: Record<'cs' | 'en' | 'ja' | 'ru', string>;
  types: PokemonType[];
  stats: {
    attack: number;
    defense: number;
    stamina: number;
  };
  maxCp: number;
  regionalRegion?: RegionalRegion;
  gmaxMoveName?: string;
  megaEnergyFirstCost?: number;
  purificationStardust?: number;
  // Fusion & Signature mechanics
  fusionPartner?: string;
  fusionEnergyCost?: {
    energyType: string;
    energyAmount: number;
    candy1: string;
    candy1Amount: number;
    candy2?: string;
    candy2Amount?: number;
  };
  signatureMove?: {
    name: string;
    type: PokemonType;
    pvePower?: number;
    pvpPower?: number;
  };
  adventureEffect?: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
  quickMoves?: PokedexMove[];
  cinematicMoves?: PokedexMove[];
  costumeSlug?: string;
  costumeLabel?: string;
  debutEvent?: string;
  spriteOverrides?: {
    officialArtwork?: string;
    shinyArtwork?: string;
    goAsset?: string;
  };
}

export interface EvolutionNode {
  targetDexId: number;
  targetName: string;
  candies: number;
  itemRequired?: string | null;
  questRequirement?: string | null;
}

export interface PokedexCatalogEntry {
  dexId: number;
  slug: string;
  generation: number;
  names: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
  types: PokemonType[];
  stats: {
    attack: number;
    defense: number;
    stamina: number;
  };
  maxCp: {
    lv15: number;
    lv20: number;
    lv25: number;
    lv40: number;
    lv50: number;
  };
  rarityClass: RarityClass;
  isReleasedInGo: boolean;
  canBeShinyInGo: boolean;
  hasDynamax: boolean;
  hasGigantamax: boolean;
  hasMega: boolean;
  hasShadow: boolean;
  hasRegionalVariants: boolean;
  hasFusions?: boolean;
  hasBattleForms?: boolean;
  hasAlternateForms?: boolean;
  hasCostumes?: boolean;
  variants: PokedexVariant[];
  evolutions: EvolutionNode[];
  evolutionChainIds: number[];
  quickMoves: PokedexMove[];
  cinematicMoves: PokedexMove[];
}

export const POKEDEX_CATALOG: PokedexCatalogEntry[] = pokedexDataJson as unknown as PokedexCatalogEntry[];

export const POKEDEX_MAP: Record<number, PokedexCatalogEntry> = POKEDEX_CATALOG.reduce((acc, entry) => {
  acc[entry.dexId] = entry;
  return acc;
}, {} as Record<number, PokedexCatalogEntry>);

export function getPokedexEntryById(id: number | string): PokedexCatalogEntry | undefined {
  const num = typeof id === 'number' ? id : parseInt(id, 10);
  return POKEDEX_MAP[num];
}

export function getPokedexEntryBySlug(slug: string): PokedexCatalogEntry | undefined {
  const clean = slug.toLowerCase().trim();
  return POKEDEX_CATALOG.find(e => e.slug === clean || e.names.en.toLowerCase() === clean);
}
`;

  fs.writeFileSync(TS_OUTPUT_PATH, tsContent, 'utf-8');
  console.log(`✅ Pokedex TS wrapper written to: ${TS_OUTPUT_PATH}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('❌ Error generating pokedex catalog:', err);
    process.exit(1);
  });
}
