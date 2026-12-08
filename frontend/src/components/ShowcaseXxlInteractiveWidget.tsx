'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import type { Language } from '../data/translations';
import {
  Trophy,
  Ruler,
  Scale,
  Sparkles,
  Award,
  Copy,
  Check,
  Zap,
  RotateCcw,
  Crown,
  Search,
  Sliders,
  Plus,
  Minus,
  X,
  Trash2,
  ListOrdered,
} from 'lucide-react';
import {
  getPokemonIconUrl,
  handlePokemonImageError,
  SPRITES_CDN_BASE,
} from '../utils/imageResolver';
import showcaseSizesRaw from '../data/pokemonShowcaseSizes.json';
import './ShowcaseXxlInteractiveWidget.css';

interface RawShowcaseSizeEntry {
  id: string;
  dexId: number;
  spriteId: number;
  h: number;
  w: number;
  n: Record<Language, string>;
}

export interface ShowcasePokemonSpecies {
  id: string;
  dexId: number;
  spriteId: number;
  pokemonKey: string;
  avgHeightM: number;
  avgWeightKg: number;
  name: Record<Language, string>;
}

export interface ShowcaseCompareCandidate {
  uid: string;
  speciesId: string;
  spriteId: number;
  pokemonKey: string;
  name: Record<Language, string>;
  heightM: number;
  weightKg: number;
  heightRatio: number;
  weightRatio: number;
  atk: number;
  def: number;
  hp: number;
  sizeTag: ShowcaseSizeTag;
  totalPoints: number;
  tier: ShowcaseTierId;
}

export const SHOWCASE_ALL_POKEMON: ShowcasePokemonSpecies[] = (
  showcaseSizesRaw as RawShowcaseSizeEntry[]
).map((raw) => ({
  id: raw.id,
  dexId: raw.dexId,
  spriteId: raw.spriteId,
  pokemonKey: raw.n.en,
  avgHeightM: raw.h,
  avgWeightKg: raw.w,
  name: raw.n,
}));

const SHOWCASE_SPECIES_MAP = new Map<string, ShowcasePokemonSpecies>(
  SHOWCASE_ALL_POKEMON.map((sp) => [sp.id, sp])
);

export const MAX_COMPARE_CANDIDATES = 5;

export function inferShowcaseSizeTag(heightRatio: number): ShowcaseSizeTag {
  if (heightRatio >= 1.5) return 'XXL';
  if (heightRatio >= 1.25) return 'XL';
  return 'Normal';
}

export function getShowcaseSpriteUrl(species: { spriteId?: number; pokemonKey: string }): string {
  if (species.spriteId && species.spriteId > 0) {
    return `${SPRITES_CDN_BASE}/pokemon/other/official-artwork/${species.spriteId}.png`;
  }
  return getPokemonIconUrl(species.pokemonKey);
}

export type ShowcaseSizeTag = 'Normal' | 'XL' | 'XXL';
export type ShowcaseTierId = 'casual' | 'contender' | 'favorite' | 'dominant';
export type ShowcaseMedalTierId = 'none' | 'bronze' | 'silver' | 'gold' | 'platinum';

export interface ShowcaseSpeciesPreset {
  id: string;
  pokemonKey: string;
  avgHeightM: number;
  avgWeightKg: number;
  name: Record<Language, string>;
  note: Record<Language, string>;
}

export interface ShowcaseScoreBreakdown {
  heightPoints: number;
  weightPoints: number;
  ivPoints: number;
  xxlBonus: number;
  totalPoints: number;
  tier: ShowcaseTierId;
}

export interface ShowcaseMedalTier {
  id: Exclude<ShowcaseMedalTierId, 'none'>;
  winsRequired: number;
  label: Record<Language, string>;
}

export const SHOWCASE_WINS_STORAGE_KEY = 'pogo_showcase_wins_v1';
export const SHOWCASE_XXL_FLAT_BONUS = 178;

export const SHOWCASE_SPECIES_PRESETS: ShowcaseSpeciesPreset[] = [
  {
    id: 'pikachu',
    pokemonKey: 'Pikachu',
    avgHeightM: 0.4,
    avgWeightKg: 6.0,
    name: {
      cs: 'Pikachu',
      en: 'Pikachu',
      ja: 'ピカチュウ',
      ru: 'Пикачу',
    },
    note: {
      cs: 'Maskot Showcases & odměna Pikachu Ph.D.',
      en: 'Showcase icon & Pikachu Ph.D. mascot',
      ja: 'おひろめの象徴・博士ピカチュウ基準',
      ru: 'Талисман Showcases и Pikachu Ph.D.',
    },
  },
  {
    id: 'wailord',
    pokemonKey: 'Wailord',
    avgHeightM: 14.5,
    avgWeightKg: 398.0,
    name: {
      cs: 'Wailord',
      en: 'Wailord',
      ja: 'ホエルオー',
      ru: 'Вейлорд',
    },
    note: {
      cs: 'Vodní gigant (průměr 14,5 m)',
      en: 'Water-type giant (14.5m avg)',
      ja: 'みずタイプの巨体（平均14.5m）',
      ru: 'Водный гигант (в среднем 14,5 м)',
    },
  },
  {
    id: 'alolan-exeggutor',
    pokemonKey: 'Alolan Exeggutor',
    avgHeightM: 10.9,
    avgWeightKg: 415.6,
    name: {
      cs: 'Alolan Exeggutor',
      en: 'Alolan Exeggutor',
      ja: 'アローラナッシー',
      ru: 'Алола Экзеггутор',
    },
    note: {
      cs: 'Král typových Showcases (10,9 m vs. 2,0 m)',
      en: 'All-Type baseline breaker (10.9m vs. 2.0m)',
      ja: 'タイプ別最強クラス（10.9m基準）',
      ru: 'Рекордсмен типовых конкурсов (10,9 м)',
    },
  },
  {
    id: 'snorlax',
    pokemonKey: 'Snorlax',
    avgHeightM: 2.1,
    avgWeightKg: 460.0,
    name: {
      cs: 'Snorlax',
      en: 'Snorlax',
      ja: 'カビゴン',
      ru: 'Снорлакс',
    },
    note: {
      cs: 'Těžkotonážní Normal favorit (460 kg)',
      en: 'Heavyweight Normal favorite (460 kg)',
      ja: '重量級ノーマル代表（平均460kg）',
      ru: 'Тяжеловес Normal-типа (460 кг)',
    },
  },
  {
    id: 'magikarp',
    pokemonKey: 'Magikarp',
    avgHeightM: 0.9,
    avgWeightKg: 10.0,
    name: {
      cs: 'Magikarp',
      en: 'Magikarp',
      ja: 'コイキング',
      ru: 'Мэджикарп',
    },
    note: {
      cs: 'Klasický lovec XL/XXL velikostí',
      en: 'Classic Jumbo XXL showcase hunter',
      ja: '定番の大きい個体コレクター枠',
      ru: 'Классика охоты за гигантскими XXL',
    },
  },
];

export const SHOWCASE_MEDAL_TIERS: ShowcaseMedalTier[] = [
  {
    id: 'bronze',
    winsRequired: 10,
    label: { cs: 'Bronz', en: 'Bronze', ja: 'ブロンズ', ru: 'Бронза' },
  },
  {
    id: 'silver',
    winsRequired: 25,
    label: { cs: 'Stříbro', en: 'Silver', ja: 'シルバー', ru: 'Серебро' },
  },
  {
    id: 'gold',
    winsRequired: 50,
    label: { cs: 'Zlato', en: 'Gold', ja: 'ゴールド', ru: 'Золото' },
  },
  {
    id: 'platinum',
    winsRequired: 100,
    label: { cs: 'Platina', en: 'Platinum', ja: 'プラチナ', ru: 'Платина' },
  },
];

const REWARD_ITEMS: Array<{
  icon: string;
  label: Record<Language, string>;
}> = [
  {
    icon: '/images/items/super-incubator.svg',
    label: {
      cs: 'Super Incubator',
      en: 'Super Incubator',
      ja: 'スーパーふかそうち',
      ru: 'Super Incubator',
    },
  },
  {
    icon: '/images/items/star-piece.svg',
    label: {
      cs: 'Star Piece',
      en: 'Star Piece',
      ja: 'ほしのかけら',
      ru: 'Star Piece',
    },
  },
  {
    icon: '/images/items/lucky-egg.svg',
    label: {
      cs: 'Lucky Egg',
      en: 'Lucky Egg',
      ja: 'しあわせタマゴ',
      ru: 'Lucky Egg',
    },
  },
  {
    icon: '/images/items/lure-module.svg',
    label: {
      cs: 'Lure Module',
      en: 'Lure Module',
      ja: 'ルアーモジュール',
      ru: 'Lure Module',
    },
  },
];

const SEARCH_STRINGS: Array<{
  key: string;
  query: string;
  title: Record<Language, string>;
  description: Record<Language, string>;
}> = [
  {
    key: 'xxl',
    query: 'xxl',
    title: {
      cs: 'Všichni XXL Pokémoni',
      en: 'All XXL Pokémon',
      ja: '全XXL個体フィルター',
      ru: 'Все XXL покемоны',
    },
    description: {
      cs: 'Zobrazí všechny XXL kandidáty připravené pro +178 bodový bonus v Showcases.',
      en: 'Lists every XXL Pokémon eligible for the flat +178 Showcase bonus.',
      ja: '一律+178点ボーナス対象のXXL個体をすべて表示します。',
      ru: 'Показывает всех XXL-покемонов, получающих бонус +178 очков.',
    },
  },
  {
    key: 'xxl-xl-cleanup',
    query: 'xxl,xl&!favorite',
    title: {
      cs: 'Neoblíbení XXL & XL k roztřídění',
      en: 'Unfavorited XXL & XL Sorting Filter',
      ja: 'お気に入り以外のXXL・XL整理用',
      ru: 'Неизбранные XXL и XL для отбора',
    },
    description: {
      cs: 'Rychle najde nové XXL/XL úlovky, abyste si uložili 1–3 nejvyšší kusy na druh.',
      en: 'Finds untagged XXL & XL catches so you can favorite the tallest 1–3 per species.',
      ja: '未整理のXXL・XLを抽出し、各種族で最も背が高い上位1〜3匹を厳選できます。',
      ru: 'Быстро находит новые XXL и XL, чтобы оставить 1–3 самых высоких на вид.',
    },
  },
];

/**
 * Deterministic PokéStop Showcase point calculator:
 * - Height (80% weight): 0–850+ pts (1.00× = 500, 1.50× = 750, 1.75× = 800, 2.00× = 850)
 * - Weight (15% weight): 0–175+ pts (1.00× = 75, 2.00× = 150, 2.50× = 175)
 * - IVs (5% weight): Math.round(((atk + def + hp) / 45) * 50) (0–50 pts)
 * - XXL Flat Bonus: +178 pts when sizeTag === 'XXL', else 0
 */
export function calculateShowcaseScore(params: {
  heightRatio: number;
  weightRatio: number;
  atk: number;
  def: number;
  hp: number;
  sizeTag: ShowcaseSizeTag;
}): ShowcaseScoreBreakdown {
  const safeHeightRatio = Math.max(0, params.heightRatio);
  const safeWeightRatio = Math.max(0, params.weightRatio);
  const clampedAtk = Math.min(15, Math.max(0, Math.round(params.atk)));
  const clampedDef = Math.min(15, Math.max(0, Math.round(params.def)));
  const clampedHp = Math.min(15, Math.max(0, Math.round(params.hp)));

  const heightPoints =
    safeHeightRatio <= 1.5
      ? Math.round(safeHeightRatio * 500)
      : Math.round(750 + (safeHeightRatio - 1.5) * 200);

  const weightPoints =
    safeWeightRatio <= 2.0
      ? Math.round(safeWeightRatio * 75)
      : Math.round(150 + (safeWeightRatio - 2.0) * 50);

  const ivPoints = Math.round(((clampedAtk + clampedDef + clampedHp) / 45) * 50);
  const xxlBonus = params.sizeTag === 'XXL' ? SHOWCASE_XXL_FLAT_BONUS : 0;
  const totalPoints = heightPoints + weightPoints + ivPoints + xxlBonus;

  let tier: ShowcaseTierId = 'casual';
  if (totalPoints >= 1050) {
    tier = 'dominant';
  } else if (totalPoints >= 950) {
    tier = 'favorite';
  } else if (totalPoints >= 800) {
    tier = 'contender';
  }

  return {
    heightPoints,
    weightPoints,
    ivPoints,
    xxlBonus,
    totalPoints,
    tier,
  };
}

export function getShowcaseMedalTier(wins: number): ShowcaseMedalTierId {
  if (wins >= 100) return 'platinum';
  if (wins >= 50) return 'gold';
  if (wins >= 25) return 'silver';
  if (wins >= 10) return 'bronze';
  return 'none';
}

const COPY: Record<
  Language,
  {
    heroBadge: string;
    heroTitle: string;
    heroSubtitle: string;
    presetsTitle: string;
    speciesSearchLabel: string;
    speciesSearchPlaceholder: string;
    speciesSearchNoResults: string;
    speciesSearchCount: (n: number) => string;
    avgLabel: string;
    autoTagHint: string;
    addCompareBtn: string;
    compareFullBtn: string;
    compareTitle: string;
    compareClearBtn: string;
    compareLeaderBadge: string;
    compareRemoveAria: string;
    calcTitle: string;
    resetBtn: string;
    sizeTagLabel: string;
    sizeNormal: string;
    sizeXl: string;
    sizeXxl: string;
    heightTitle: string;
    heightWeightBadge: string;
    weightTitle: string;
    weightWeightBadge: string;
    metersLabel: string;
    kgLabel: string;
    ratioLabel: string;
    ivTitle: string;
    ivWeightBadge: string;
    atkLabel: string;
    defLabel: string;
    hpLabel: string;
    ivPresetNundo: string;
    ivPresetMid: string;
    ivPresetHundo: string;
    scoreCardLabel: string;
    ptsUnit: string;
    formulaNote: string;
    segHeight: string;
    segWeight: string;
    segIv: string;
    segXxl: string;
    tiers: Record<ShowcaseTierId, { label: string; desc: string }>;
    medalTitle: string;
    medalSubtitle: string;
    winsLabel: string;
    weekendSweep: string;
    winsRemaining: (n: number) => string;
    platinumUnlockedTitle: string;
    platinumUnlockedDesc: string;
    currentMedalLabel: string;
    medalNone: string;
    rewardsTitle: string;
    searchTitle: string;
    copyBtn: string;
    copiedBtn: string;
    tipLabel: string;
    tipText: string;
  }
> = {
  cs: {
    heroBadge: 'POKÉSTOP SHOWCASES & XXL KALKULAČKA',
    heroTitle: 'Kalkulačka bodů PokéStop Showcases & Pikachu Ph.D. Tracker',
    heroSubtitle:
      'Spočítejte přesné skóre svého XXL Pokémona podle ověřeného vzorce (80 % Výška · 15 % Váha · 5 % IV + 178 XXL bonus) a sledujte cestu ke 100 vítězstvím.',
    presetsTitle: 'Rychlé předvolby (průměrná velikost)',
    speciesSearchLabel: 'Vyberte libovolného Pokémona (všech 1 078 druhů a forem)',
    speciesSearchPlaceholder: 'Hledat Pokémona podle jména nebo #ID (např. Rayquaza, Eevee, #384)…',
    speciesSearchNoResults: 'Žádný Pokémon neodpovídá hledání.',
    speciesSearchCount: (n) => `${n} druhů`,
    avgLabel: 'Průměr',
    autoTagHint: 'Štítek se odhaduje podle výšky (≥1,50× XXL, ≥1,25× XL) – kliknutím ho můžete přepsat',
    addCompareBtn: 'Přidat do porovnání',
    compareFullBtn: 'Porovnání plné (5/5)',
    compareTitle: 'Porovnání mých kandidátů (seřazeno podle bodů)',
    compareClearBtn: 'Vymazat vše',
    compareLeaderBadge: 'Nejlepší volba',
    compareRemoveAria: 'Odebrat z porovnání',
    calcTitle: 'Přesný vzorec bodů Showcase',
    resetBtn: 'Výchozí XXL',
    sizeTagLabel: 'Velikostní štítek',
    sizeNormal: 'Normal',
    sizeXl: 'XL',
    sizeXxl: 'XXL (+178)',
    heightTitle: 'Výška (Height)',
    heightWeightBadge: '80 % váhy skóre',
    weightTitle: 'Váha (Weight)',
    weightWeightBadge: '15 % váhy skóre',
    metersLabel: 'Metry (m)',
    kgLabel: 'Kilogramy (kg)',
    ratioLabel: 'Násobek průměru',
    ivTitle: 'IV statistiky',
    ivWeightBadge: '5 % váhy (max 50 b.)',
    atkLabel: 'Útok (ATK)',
    defLabel: 'Obrana (DEF)',
    hpLabel: 'Výdrž (HP)',
    ivPresetNundo: '0/0/0 (0 b.)',
    ivPresetMid: '10/10/10',
    ivPresetHundo: '15/15/15 (50 b.)',
    scoreCardLabel: 'Odhadované Showcase skóre',
    ptsUnit: 'bodů',
    formulaNote:
      'Výška tvoří 80 % základu (1,00× = 500 b., 1,50× = 750 b., 1,75× = 800 b., 2,00× = 850 b.), Váha 15 % a IV max 50 b. Štítek XXL přidá pevných +178 b.',
    segHeight: 'Výška (80 %)',
    segWeight: 'Váha (15 %)',
    segIv: 'IV (5 %)',
    segXxl: 'XXL bonus',
    tiers: {
      casual: {
        label: 'Rekreační (<800)',
        desc: 'Vhodné jen na prázdné venkovské PokéStopy — hledejte vyšší XXL kus.',
      },
      contender: {
        label: 'Vyzyvatel (800–949)',
        desc: 'Solidní skóre na menší PokéStopy, v centru města ale často nestačí na 1. místo.',
      },
      favorite: {
        label: 'Silný favorit (950–1 049)',
        desc: 'Velmi silný XXL adept na 1. místo ve většině parků a okrajových částí města.',
      },
      dominant: {
        label: 'Dominantní vítěz (1 050+)',
        desc: 'Elitní gigantický XXL — špičková šance na 1. místo a prémiové odměny i v silné konkurenci!',
      },
    },
    medalTitle: 'Showcase Star Medaile & Pikachu Ph.D. Tracker',
    medalSubtitle:
      'Každé 1. místo v PokéStop Showcase se počítá (až +3 výhry za jeden víkend). Na 100 výhrách odemknete exkluzivní setkání s Pikachu Ph.D.!',
    winsLabel: '1. místa v Showcases',
    weekendSweep: '+3 Víkendový sweep',
    winsRemaining: (n) => `Zbývá ${n} výher do Platiny & Pikachu Ph.D.`,
    platinumUnlockedTitle: 'Platina odemčena — Pikachu Ph.D. získán!',
    platinumUnlockedDesc:
      'Gratulujeme! Dosáhli jste 100 prvních míst a odemkli platinovou medaili Showcase Star s exkluzivním Pikachu Ph.D.',
    currentMedalLabel: 'Aktuální stupeň',
    medalNone: 'Zatím bez medaile',
    rewardsTitle: 'Odměny zdarma za 1. místo',
    searchTitle: '1-Click vyhledávací řetězce pro úložiště XXL/XL',
    copyBtn: 'Kopírovat',
    copiedBtn: 'Zkopírováno!',
    tipLabel: 'Pro Tip pro Showcases',
    tipText:
      'Výška tvoří celých 80 % skóre — vyšší XXL téměř vždy porazí těžšího XL nebo Pokémona s 100% IV. Zapisujte se do okrajových/venkovských PokéStopů a před 20:00 vyměňujte své nejlepší XXL na dálku!',
  },
  en: {
    heroBadge: 'POKÉSTOP SHOWCASES & XXL CALCULATOR',
    heroTitle: 'PokéStop Showcase Point Calculator & Pikachu Ph.D. Tracker',
    heroSubtitle:
      'Calculate your XXL Pokémon’s exact Showcase score using the verified formula (80% Height · 15% Weight · 5% IV + 178 XXL bonus) and track your 100 wins.',
    presetsTitle: 'Quick Species Presets (Species Average)',
    speciesSearchLabel: 'Pick Any Pokémon (All 1,078 Species & Regional Forms)',
    speciesSearchPlaceholder: 'Search any Pokémon by name or #ID (e.g. Rayquaza, Eevee, #384)…',
    speciesSearchNoResults: 'No Pokémon matched your search.',
    speciesSearchCount: (n) => `${n} species`,
    avgLabel: 'Avg',
    autoTagHint: 'Size tag auto-updates from height (≥1.50× XXL, ≥1.25× XL) — click any pill to override',
    addCompareBtn: 'Add to Compare',
    compareFullBtn: 'Compare Full (5/5)',
    compareTitle: 'Compare My Candidates (Ranked by Score)',
    compareClearBtn: 'Clear All',
    compareLeaderBadge: 'Best Pick',
    compareRemoveAria: 'Remove candidate',
    calcTitle: 'Exact Showcase Point Formula',
    resetBtn: 'Default XXL',
    sizeTagLabel: 'Size Tag',
    sizeNormal: 'Normal',
    sizeXl: 'XL',
    sizeXxl: 'XXL (+178)',
    heightTitle: 'Height',
    heightWeightBadge: '80% weight',
    weightTitle: 'Weight',
    weightWeightBadge: '15% weight',
    metersLabel: 'Meters (m)',
    kgLabel: 'Kilograms (kg)',
    ratioLabel: 'Avg Multiplier',
    ivTitle: 'IV Stats',
    ivWeightBadge: '5% weight (0–50 pts)',
    atkLabel: 'Attack (ATK)',
    defLabel: 'Defense (DEF)',
    hpLabel: 'HP (Stamina)',
    ivPresetNundo: '0/0/0 (0 pts)',
    ivPresetMid: '10/10/10',
    ivPresetHundo: '15/15/15 (50 pts)',
    scoreCardLabel: 'Estimated Showcase Score',
    ptsUnit: 'pts',
    formulaNote:
      'Height drives 80% of base points (1.00× = 500, 1.50× = 750, 1.75× = 800, 2.00× = 850), Weight 15%, and IVs up to 50 pts. Qualifying XXL adds a flat +178 pts.',
    segHeight: 'Height (80%)',
    segWeight: 'Weight (15%)',
    segIv: 'IV (5%)',
    segXxl: 'XXL Bonus',
    tiers: {
      casual: {
        label: 'Casual (<800)',
        desc: 'Only competitive at near-empty rural stops—hunt for a taller XXL specimen.',
      },
      contender: {
        label: 'Contender (800–949)',
        desc: 'Respectable entry for quiet suburban stops, though downtown lobbies usually require XXL.',
      },
      favorite: {
        label: 'Strong Favorite (950–1,049)',
        desc: 'Strong 1st-place contender in most neighborhood, park, and suburban Showcases.',
      },
      dominant: {
        label: 'Dominant Winner (1,050+)',
        desc: 'Elite trophy XXL! Prime favorite to lock down 1st place and free premium rewards.',
      },
    },
    medalTitle: 'Showcase Star Medal & Pikachu Ph.D. Tracker',
    medalSubtitle:
      'Every 1st-place Showcase finish counts (up to +3 wins per weekend). Reaching 100 wins unlocks the exclusive Pikachu Ph.D. encounter!',
    winsLabel: '1st-Place Showcase Wins',
    weekendSweep: '+3 Weekend Sweep',
    winsRemaining: (n) => `${n} wins remaining to Platinum & Pikachu Ph.D.`,
    platinumUnlockedTitle: 'Platinum Unlocked — Pikachu Ph.D. Ready!',
    platinumUnlockedDesc:
      'Congratulations! You hit 100 Showcase 1st-place wins and unlocked the Platinum Showcase Star medal & Pikachu Ph.D. encounter.',
    currentMedalLabel: 'Current Tier',
    medalNone: 'No Medal Yet',
    rewardsTitle: 'Free 1st-Place Rewards',
    searchTitle: '1-Click XXL/XL Storage Search Strings',
    copyBtn: 'Copy',
    copiedBtn: 'Copied!',
    tipLabel: 'Showcase Pro Tip',
    tipText:
      'Height makes up 80% of Showcase points—a tall XXL almost always beats a heavier XL or higher-IV Pokémon. Entering lower-traffic rural or suburban PokéStops (and remotely swapping before 8:00 PM) dramatically boosts your 1st-place win rate!',
  },
  ja: {
    heroBadge: 'ポケストップおひろめ・XXLスコア計算機',
    heroTitle: 'おひろめ点数シミュレーター＆博士ピカチュウ進捗トラッカー',
    heroSubtitle:
      'おひろめ計算式（高さ80%・重さ15%・個体値5%＋XXL一律+178点）でスコアを即時計算し、プラチナメダル100勝までの道のりを記録できます。',
    presetsTitle: '代表種族プリセット（種族平均サイズ）',
    speciesSearchLabel: '全1,078種・リージョンフォームから任意のポケモンを選択',
    speciesSearchPlaceholder: 'ポケモン名や図鑑番号で検索（例: レックウザ、イーブイ、#384）…',
    speciesSearchNoResults: '一致するポケモンが見つかりません。',
    speciesSearchCount: (n) => `全${n}種`,
    avgLabel: '平均',
    autoTagHint: '高さ比率から自動判定（1.50倍以上XXL / 1.25倍以上XL）・ボタンで手動上書き可能',
    addCompareBtn: '比較リストに追加',
    compareFullBtn: '比較上限 (5/5)',
    compareTitle: '手持ち候補スコア比較（高得点順）',
    compareClearBtn: 'すべて削除',
    compareLeaderBadge: '最適候補',
    compareRemoveAria: '比較から削除',
    calcTitle: 'おひろめスコア精密計算',
    resetBtn: 'XXL初期値',
    sizeTagLabel: 'サイズ判定',
    sizeNormal: '通常',
    sizeXl: 'XL',
    sizeXxl: 'XXL (+178)',
    heightTitle: '高さ (Height)',
    heightWeightBadge: '配点 80%',
    weightTitle: '重さ (Weight)',
    weightWeightBadge: '配点 15%',
    metersLabel: '高さ (m)',
    kgLabel: '重さ (kg)',
    ratioLabel: '平均比倍率',
    ivTitle: '個体値 (IV)',
    ivWeightBadge: '配点 5%（最大50点）',
    atkLabel: 'こうげき (ATK)',
    defLabel: 'ぼうぎょ (DEF)',
    hpLabel: 'HP',
    ivPresetNundo: '0/0/0 (0点)',
    ivPresetMid: '10/10/10',
    ivPresetHundo: '15/15/15 (50点)',
    scoreCardLabel: '推定おひろめスコア',
    ptsUnit: '点',
    formulaNote:
      '高さが基礎点の80%（1.00倍=500点、1.50倍=750点、1.75倍=800点、2.00倍=850点）、重さ15%、個体値最大50点。さらにXXL個体は一律+178点加算されます。',
    segHeight: '高さ (80%)',
    segWeight: '重さ (15%)',
    segIv: '個体値 (5%)',
    segXxl: 'XXLボーナス',
    tiers: {
      casual: {
        label: '参加級 (<800)',
        desc: '過疎ストップ向き。より背の高いXXL個体を探しましょう。',
      },
      contender: {
        label: '入賞候補 (800–949)',
        desc: '郊外のポケストップなら上位を狙える水準です。',
      },
      favorite: {
        label: '有力優勝候補 (950–1,049)',
        desc: '公園や郊外のおひろめで1位を十分狙える高得点XXLです。',
      },
      dominant: {
        label: '圧倒的1位クラス (1,050+)',
        desc: '激戦区でも優勝を狙える超大型XXL！無料ふかそうち量産のエースです。',
      },
    },
    medalTitle: 'おひろめスター進捗＆博士ピカチュウ獲得トラッカー',
    medalSubtitle:
      '1位獲得ごとに加算（週末3か所同時参加で最大+3勝）。100勝でプラチナメダル＆限定の博士ピカチュウが確定解放！',
    winsLabel: 'おひろめ1位獲得数',
    weekendSweep: '+3 週末3枠全勝',
    winsRemaining: (n) => `プラチナ＆博士ピカチュウまであと ${n} 勝`,
    platinumUnlockedTitle: 'プラチナ達成！博士ピカチュウ解放！',
    platinumUnlockedDesc:
      'おめでとうございます！おひろめ1位100勝を達成し、プラチナメダルと限定「博士ピカチュウ」を解放しました。',
    currentMedalLabel: '現在のランク',
    medalNone: '未獲得',
    rewardsTitle: '1位限定の無料豪華報酬',
    searchTitle: 'ワンタップコピー：XXL/XLボックス検索文字列',
    copyBtn: 'コピー',
    copiedBtn: 'コピー完了！',
    tipLabel: 'おひろめ攻略のコツ',
    tipText:
      'スコアの80%は「高さ」で決まります。重いXLや高個体値より「背が高いXXL」が圧倒的に有利です。郊外や公園など参加者の少ないポケストップを狙い、20時直前に遠隔入れ替えを活用しましょう！',
  },
  ru: {
    heroBadge: 'КАЛЬКУЛЯТОР POKÉSTOP SHOWCASES & XXL',
    heroTitle: 'Калькулятор очков Showcases и трекер Pikachu Ph.D.',
    heroSubtitle:
      'Рассчитайте точный балл XXL-покемона по проверенной формуле (80% Рост · 15% Вес · 5% IV + 178 бонус XXL) и отслеживайте путь к 100 победам.',
    presetsTitle: 'Быстрые пресеты (средний размер)',
    speciesSearchLabel: 'Выберите любого покемона (все 1 078 видов и региональных форм)',
    speciesSearchPlaceholder: 'Поиск по имени или #ID (напр. Райкваза, Eevee, #384)…',
    speciesSearchNoResults: 'Покемоны по запросу не найдены.',
    speciesSearchCount: (n) => `${n} видов`,
    avgLabel: 'Средн.',
    autoTagHint: 'Метка подбирается по росту (≥1.50× XXL, ≥1.25× XL) — можно изменить вручную',
    addCompareBtn: 'Добавить к сравнению',
    compareFullBtn: 'Список полон (5/5)',
    compareTitle: 'Сравнение кандидатов (по убыванию очков)',
    compareClearBtn: 'Очистить всё',
    compareLeaderBadge: 'Лучший выбор',
    compareRemoveAria: 'Удалить из сравнения',
    calcTitle: 'Точная формула очков Showcase',
    resetBtn: 'Сброс XXL',
    sizeTagLabel: 'Метка размера',
    sizeNormal: 'Обычный',
    sizeXl: 'XL',
    sizeXxl: 'XXL (+178)',
    heightTitle: 'Рост (Height)',
    heightWeightBadge: '80% веса формулы',
    weightTitle: 'Вес (Weight)',
    weightWeightBadge: '15% веса формулы',
    metersLabel: 'Метры (м)',
    kgLabel: 'Килограммы (кг)',
    ratioLabel: 'Множитель от среднего',
    ivTitle: 'Характеристики IV',
    ivWeightBadge: '5% веса (0–50 очков)',
    atkLabel: 'Атака (ATK)',
    defLabel: 'Защита (DEF)',
    hpLabel: 'Выносливость (HP)',
    ivPresetNundo: '0/0/0 (0 очк.)',
    ivPresetMid: '10/10/10',
    ivPresetHundo: '15/15/15 (50 очк.)',
    scoreCardLabel: 'Расчётный счёт Showcase',
    ptsUnit: 'очк.',
    formulaNote:
      'Рост даёт 80% базы (1.00× = 500, 1.50× = 750, 1.75× = 800, 2.00× = 850), Вес — 15%, IV — до 50 очков. Статус XXL добавляет фиксированные +178 очков.',
    segHeight: 'Рост (80%)',
    segWeight: 'Вес (15%)',
    segIv: 'IV (5%)',
    segXxl: 'Бонус XXL',
    tiers: {
      casual: {
        label: 'Базовый (<800)',
        desc: 'Подойдёт только для пустых загородных покестопов — ищите более высокого XXL.',
      },
      contender: {
        label: 'Претендент (800–949)',
        desc: 'Неплохой результат для тихих парков, но в центре города обычно нужен XXL.',
      },
      favorite: {
        label: 'Сильный фаворит (950–1 049)',
        desc: 'Отличный XXL-кандидат на 1-е место на большинстве районных покестопов.',
      },
      dominant: {
        label: 'Безусловный лидер (1 050+)',
        desc: 'Элитный гигант XXL! Главный фаворит на 1-е место и бесплатные премиум-награды.',
      },
    },
    medalTitle: 'Медаль Showcase Star и трекер Pikachu Ph.D.',
    medalSubtitle:
      'Каждое 1-е место идёт в зачёт (до +3 побед за уикенд). На 100 победах открывается эксклюзивный Pikachu Ph.D.!',
    winsLabel: 'Победы (1-е место)',
    weekendSweep: '+3 Победа в 3 слотах',
    winsRemaining: (n) => `Осталось ${n} побед до Платины и Pikachu Ph.D.`,
    platinumUnlockedTitle: 'Платина открыта — Pikachu Ph.D. доступен!',
    platinumUnlockedDesc:
      'Поздравляем! Вы набрали 100 первых мест и открыли платиновую медаль Showcase Star и встречу с Pikachu Ph.D.',
    currentMedalLabel: 'Текущий ранг',
    medalNone: 'Медали пока нет',
    rewardsTitle: 'Бесплатные награды за 1-е место',
    searchTitle: 'Поисковые строки XXL/XL в 1 клик',
    copyBtn: 'Копировать',
    copiedBtn: 'Скопировано!',
    tipLabel: 'Совет по Showcases',
    tipText:
      'Рост формирует 80% всех очков — высокий XXL почти всегда обыгрывает тяжёлого XL или покемона с 100% IV. Занимайте малолюдные загородные покестопы и удалённо подменяйте лидеров перед 20:00!',
  },
};

function clampNumber(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export const ShowcaseXxlInteractiveWidget: React.FC<{ lang: Language }> = ({ lang }) => {
  const t = COPY[lang] || COPY.en;

  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('pikachu');
  const [speciesQuery, setSpeciesQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [heightRatio, setHeightRatio] = useState<number>(1.6);
  const [weightRatio, setWeightRatio] = useState<number>(1.7);
  const [atk, setAtk] = useState<number>(12);
  const [def, setDef] = useState<number>(12);
  const [hp, setHp] = useState<number>(12);
  const [sizeTag, setSizeTag] = useState<ShowcaseSizeTag>('XXL');
  const [compareList, setCompareList] = useState<ShowcaseCompareCandidate[]>([]);

  // Close species autocomplete when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // SSR-safe localStorage persistence for Showcase 1st-place wins
  const [wins, setWins] = useState<number>(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(SHOWCASE_WINS_STORAGE_KEY);
      if (saved !== null) {
        const parsed = parseInt(saved, 10);
        if (!Number.isNaN(parsed) && parsed >= 0) {
          setWins(parsed);
        }
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const persistWins = useCallback((nextWins: number) => {
    const safeWins = clampNumber(Math.round(nextWins), 0, 9999);
    setWins(safeWins);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SHOWCASE_WINS_STORAGE_KEY, String(safeWins));
      } catch {
        // Ignore storage restrictions
      }
    }
  }, []);

  const selectedSpecies: ShowcasePokemonSpecies = useMemo(() => {
    const fromCatalog = SHOWCASE_SPECIES_MAP.get(selectedSpeciesId);
    if (fromCatalog) return fromCatalog;
    const preset =
      SHOWCASE_SPECIES_PRESETS.find((p) => p.id === selectedSpeciesId) ||
      SHOWCASE_SPECIES_PRESETS[0];
    return {
      id: preset.id,
      dexId: 25,
      spriteId: 25,
      pokemonKey: preset.pokemonKey,
      avgHeightM: preset.avgHeightM,
      avgWeightKg: preset.avgWeightKg,
      name: preset.name,
    };
  }, [selectedSpeciesId]);

  const searchResults = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) return SHOWCASE_ALL_POKEMON.slice(0, 8);
    const exactOrStarts: ShowcasePokemonSpecies[] = [];
    const contains: ShowcasePokemonSpecies[] = [];
    for (const sp of SHOWCASE_ALL_POKEMON) {
      const dexStr = String(sp.dexId);
      const namesLower = [
        sp.name.cs.toLowerCase(),
        sp.name.en.toLowerCase(),
        sp.name.ja.toLowerCase(),
        sp.name.ru.toLowerCase(),
        sp.id.toLowerCase(),
      ];
      if (dexStr === q || namesLower.some((n) => n.startsWith(q))) {
        exactOrStarts.push(sp);
      } else if (dexStr.includes(q) || namesLower.some((n) => n.includes(q))) {
        contains.push(sp);
      }
      if (exactOrStarts.length >= 8) break;
    }
    return [...exactOrStarts, ...contains].slice(0, 8);
  }, [speciesQuery]);

  const handleSelectSpecies = (id: string) => {
    setSelectedSpeciesId(id);
    setSpeciesQuery('');
    setIsSearchOpen(false);
  };

  const score = useMemo(
    () =>
      calculateShowcaseScore({
        heightRatio,
        weightRatio,
        atk,
        def,
        hp,
        sizeTag,
      }),
    [heightRatio, weightRatio, atk, def, hp, sizeTag]
  );

  const actualHeightM = Number((selectedSpecies.avgHeightM * heightRatio).toFixed(2));
  const actualWeightKg = Number((selectedSpecies.avgWeightKg * weightRatio).toFixed(1));

  const barTotal = Math.max(score.totalPoints, 1);
  const heightPct = (score.heightPoints / barTotal) * 100;
  const weightPct = (score.weightPoints / barTotal) * 100;
  const ivPct = (score.ivPoints / barTotal) * 100;
  const xxlPct = (score.xxlBonus / barTotal) * 100;

  const currentMedalTier = getShowcaseMedalTier(wins);
  const winsProgressPct = Math.min(100, (wins / 100) * 100);
  const winsRemaining = Math.max(0, 100 - wins);
  const isPlatinumUnlocked = wins >= 100;

  const applyHeightRatio = (nextRatio: number) => {
    const rounded = Number(nextRatio.toFixed(2));
    setHeightRatio(rounded);
    setSizeTag(inferShowcaseSizeTag(rounded));
  };

  const handleMetersChange = (rawValue: string) => {
    const parsed = parseFloat(rawValue);
    if (Number.isNaN(parsed) || parsed <= 0) return;
    const nextRatio = clampNumber(parsed / selectedSpecies.avgHeightM, 0.5, 2.5);
    applyHeightRatio(nextRatio);
  };

  const handleKgChange = (rawValue: string) => {
    const parsed = parseFloat(rawValue);
    if (Number.isNaN(parsed) || parsed <= 0) return;
    const nextRatio = clampNumber(parsed / selectedSpecies.avgWeightKg, 0.25, 3.0);
    setWeightRatio(Number(nextRatio.toFixed(2)));
  };

  const handleAddToCompare = () => {
    setCompareList((prev) => {
      if (prev.length >= MAX_COMPARE_CANDIDATES) return prev;
      const nextCandidate: ShowcaseCompareCandidate = {
        uid: `${selectedSpecies.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speciesId: selectedSpecies.id,
        spriteId: selectedSpecies.spriteId,
        pokemonKey: selectedSpecies.pokemonKey,
        name: selectedSpecies.name,
        heightM: actualHeightM,
        weightKg: actualWeightKg,
        heightRatio,
        weightRatio,
        atk,
        def,
        hp,
        sizeTag,
        totalPoints: score.totalPoints,
        tier: score.tier,
      };
      return [...prev, nextCandidate].sort((a, b) => b.totalPoints - a.totalPoints);
    });
  };

  const handleRemoveCandidate = (uid: string) => {
    setCompareList((prev) => prev.filter((item) => item.uid !== uid));
  };

  const handleResetCalculator = () => {
    setHeightRatio(1.6);
    setWeightRatio(1.7);
    setAtk(12);
    setDef(12);
    setHp(12);
    setSizeTag('XXL');
  };

  const handleCopy = async (query: string, key: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(query);
      }
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    } catch {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    }
  };

  const activeTierMeta = t.tiers[score.tier];

  return (
    <section
      className="showcase-xxl-widget"
      aria-label={t.heroTitle}
      data-testid="showcase-xxl-widget"
    >
      {/* Hero Banner */}
      <div className="showcase-xxl-hero">
        <div className="showcase-xxl-hero-top">
          <div className="showcase-xxl-hero-copy">
            <div className="showcase-xxl-badge-pill">
              <Trophy size={15} />
              <span>{t.heroBadge}</span>
            </div>
            <h2>{t.heroTitle}</h2>
            <p>{t.heroSubtitle}</p>
          </div>
          <div className="showcase-xxl-hero-mascot" data-testid="selected-species-card">
            <img
              src={getShowcaseSpriteUrl(selectedSpecies)}
              alt={selectedSpecies.name[lang]}
              className="showcase-xxl-mascot-img"
              onError={(e) => handlePokemonImageError(e.currentTarget, selectedSpecies.pokemonKey)}
            />
            <span className="showcase-xxl-mascot-caption">
              #{selectedSpecies.dexId} {selectedSpecies.name[lang]} ·{' '}
              {selectedSpecies.avgHeightM.toFixed(2)}m / {selectedSpecies.avgWeightKg.toFixed(1)}kg
            </span>
          </div>
        </div>

        {/* Any-Pokémon Search Autocomplete */}
        <div className="showcase-xxl-species-search-block" ref={searchBoxRef}>
          <div className="showcase-xxl-species-search-header">
            <label htmlFor="showcase-pokemon-search" className="showcase-xxl-presets-label">
              {t.speciesSearchLabel}
            </label>
            <span className="showcase-xxl-species-count-pill">
              {t.speciesSearchCount(SHOWCASE_ALL_POKEMON.length)}
            </span>
          </div>
          <div className="showcase-xxl-search-input-wrap">
            <Search size={16} className="showcase-xxl-search-input-icon" />
            <input
              id="showcase-pokemon-search"
              type="text"
              className="showcase-xxl-species-input"
              value={speciesQuery}
              placeholder={t.speciesSearchPlaceholder}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSpeciesQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length > 0) {
                  e.preventDefault();
                  handleSelectSpecies(searchResults[0].id);
                } else if (e.key === 'Escape') {
                  setIsSearchOpen(false);
                }
              }}
              aria-autocomplete="list"
              aria-expanded={isSearchOpen}
              data-testid="showcase-species-search"
            />
            {speciesQuery && (
              <button
                type="button"
                className="showcase-xxl-search-clear-btn"
                onClick={() => setSpeciesQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {isSearchOpen && (
            <div
              className="showcase-xxl-search-dropdown"
              role="listbox"
              data-testid="showcase-species-dropdown"
            >
              {searchResults.length === 0 ? (
                <div className="showcase-xxl-search-empty">{t.speciesSearchNoResults}</div>
              ) : (
                searchResults.map((sp) => {
                  const isCurrent = sp.id === selectedSpecies.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      className={`showcase-xxl-search-option ${isCurrent ? 'selected' : ''}`}
                      onClick={() => handleSelectSpecies(sp.id)}
                    >
                      <img
                        src={getShowcaseSpriteUrl(sp)}
                        alt={sp.name[lang]}
                        className="showcase-xxl-option-icon"
                        onError={(e) => handlePokemonImageError(e.currentTarget, sp.pokemonKey)}
                        loading="lazy"
                      />
                      <div className="showcase-xxl-option-meta">
                        <strong>
                          <span className="showcase-xxl-option-dex">#{sp.dexId}</span>{' '}
                          {sp.name[lang]}
                        </strong>
                        <span>
                          {t.avgLabel}: {sp.avgHeightM}m · {sp.avgWeightKg}kg
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Species Quick Presets */}
        <div className="showcase-xxl-presets-block">
          <span className="showcase-xxl-presets-label">{t.presetsTitle}</span>
          <div className="showcase-xxl-presets-row" role="group" aria-label={t.presetsTitle}>
            {SHOWCASE_SPECIES_PRESETS.map((preset) => {
              const isSelected = preset.id === selectedSpecies.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`showcase-xxl-preset-btn ${isSelected ? 'selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectSpecies(preset.id)}
                >
                  <img
                    src={getPokemonIconUrl(preset.pokemonKey)}
                    alt={preset.name[lang]}
                    className="showcase-xxl-preset-icon"
                    onError={(e) => handlePokemonImageError(e.currentTarget, preset.pokemonKey)}
                    loading="lazy"
                  />
                  <div className="showcase-xxl-preset-meta">
                    <strong>{preset.name[lang]}</strong>
                    <span>
                      {t.avgLabel}: {preset.avgHeightM}m · {preset.avgWeightKg}kg
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 2-Column Interactive Grid */}
      <div className="showcase-xxl-main-grid">
        {/* Left Column: Point Formula Controls */}
        <div className="showcase-xxl-panel">
          <div className="showcase-xxl-panel-header">
            <div className="showcase-xxl-panel-title">
              <Sliders size={18} className="showcase-xxl-gold-icon" />
              <h3>{t.calcTitle}</h3>
            </div>
            <button
              type="button"
              className="showcase-xxl-reset-btn"
              onClick={handleResetCalculator}
            >
              <RotateCcw size={14} />
              <span>{t.resetBtn}</span>
            </button>
          </div>

          {/* Size Tag Selector */}
          <div className="showcase-xxl-control-card">
            <div className="showcase-xxl-control-top">
              <span className="showcase-xxl-control-label">
                <Sparkles size={15} className="showcase-xxl-gold-icon" />
                {t.sizeTagLabel}
              </span>
              <span className="showcase-xxl-bonus-pill">
                {sizeTag === 'XXL' ? `+${SHOWCASE_XXL_FLAT_BONUS} ${t.ptsUnit}` : `0 ${t.ptsUnit}`}
              </span>
            </div>
            <div className="showcase-xxl-size-pills" role="group" aria-label={t.sizeTagLabel}>
              {(
                [
                  { id: 'Normal', label: t.sizeNormal },
                  { id: 'XL', label: t.sizeXl },
                  { id: 'XXL', label: t.sizeXxl },
                ] as const
              ).map((tagOption) => (
                <button
                  key={tagOption.id}
                  type="button"
                  className={`showcase-xxl-size-pill ${sizeTag === tagOption.id ? 'active' : ''} ${
                    tagOption.id === 'XXL' ? 'is-xxl' : ''
                  }`}
                  aria-pressed={sizeTag === tagOption.id}
                  onClick={() => setSizeTag(tagOption.id)}
                >
                  {tagOption.label}
                </button>
              ))}
            </div>
            <p className="showcase-xxl-autotag-hint">{t.autoTagHint}</p>
          </div>

          {/* Height Control (80%) */}
          <div className="showcase-xxl-control-card">
            <div className="showcase-xxl-control-top">
              <span className="showcase-xxl-control-label">
                <Ruler size={15} className="showcase-xxl-gold-icon" />
                {t.heightTitle}
                <em className="showcase-xxl-weight-tag height">{t.heightWeightBadge}</em>
              </span>
              <strong className="showcase-xxl-pts-readout gold" data-testid="height-points">
                {score.heightPoints} {t.ptsUnit}
              </strong>
            </div>

            <div className="showcase-xxl-dual-input-row">
              <label className="showcase-xxl-num-field">
                <span>{t.metersLabel}</span>
                <input
                  type="number"
                  min={Number((selectedSpecies.avgHeightM * 0.5).toFixed(2))}
                  max={Number((selectedSpecies.avgHeightM * 2.5).toFixed(2))}
                  step="0.01"
                  value={actualHeightM}
                  onChange={(e) => handleMetersChange(e.target.value)}
                  aria-label={t.metersLabel}
                />
              </label>
              <div className="showcase-xxl-ratio-badge">
                <span>{t.ratioLabel}</span>
                <strong>{heightRatio.toFixed(2)}×</strong>
              </div>
            </div>

            <input
              type="range"
              min="0.75"
              max="2.00"
              step="0.01"
              value={clampNumber(heightRatio, 0.75, 2.0)}
              onChange={(e) => applyHeightRatio(parseFloat(e.target.value))}
              className="showcase-xxl-slider gold"
              aria-label={t.heightTitle}
            />
            <div className="showcase-xxl-ticks">
              <span>0.75×</span>
              <span>1.00× (500)</span>
              <span>1.50× (750)</span>
              <span>1.75× (800)</span>
              <span>2.00× (850)</span>
            </div>
          </div>

          {/* Weight Control (15%) */}
          <div className="showcase-xxl-control-card">
            <div className="showcase-xxl-control-top">
              <span className="showcase-xxl-control-label">
                <Scale size={15} className="showcase-xxl-cyan-icon" />
                {t.weightTitle}
                <em className="showcase-xxl-weight-tag weight">{t.weightWeightBadge}</em>
              </span>
              <strong className="showcase-xxl-pts-readout cyan" data-testid="weight-points">
                {score.weightPoints} {t.ptsUnit}
              </strong>
            </div>

            <div className="showcase-xxl-dual-input-row">
              <label className="showcase-xxl-num-field">
                <span>{t.kgLabel}</span>
                <input
                  type="number"
                  min={Number((selectedSpecies.avgWeightKg * 0.25).toFixed(1))}
                  max={Number((selectedSpecies.avgWeightKg * 3.0).toFixed(1))}
                  step="0.1"
                  value={actualWeightKg}
                  onChange={(e) => handleKgChange(e.target.value)}
                  aria-label={t.kgLabel}
                />
              </label>
              <div className="showcase-xxl-ratio-badge">
                <span>{t.ratioLabel}</span>
                <strong>{weightRatio.toFixed(2)}×</strong>
              </div>
            </div>

            <input
              type="range"
              min="0.50"
              max="2.50"
              step="0.01"
              value={clampNumber(weightRatio, 0.5, 2.5)}
              onChange={(e) => setWeightRatio(parseFloat(e.target.value))}
              className="showcase-xxl-slider cyan"
              aria-label={t.weightTitle}
            />
            <div className="showcase-xxl-ticks">
              <span>0.50×</span>
              <span>1.00× (75)</span>
              <span>1.50× (113)</span>
              <span>2.00× (150)</span>
              <span>2.50× (175)</span>
            </div>
          </div>

          {/* IV Sliders (5%) */}
          <div className="showcase-xxl-control-card">
            <div className="showcase-xxl-control-top">
              <span className="showcase-xxl-control-label">
                <Award size={15} className="showcase-xxl-purple-icon" />
                {t.ivTitle}
                <em className="showcase-xxl-weight-tag iv">{t.ivWeightBadge}</em>
              </span>
              <strong className="showcase-xxl-pts-readout purple" data-testid="iv-points">
                {score.ivPoints} {t.ptsUnit}
              </strong>
            </div>

            <div className="showcase-xxl-iv-presets">
              <button
                type="button"
                className={`showcase-xxl-mini-pill ${atk === 0 && def === 0 && hp === 0 ? 'active' : ''}`}
                onClick={() => {
                  setAtk(0);
                  setDef(0);
                  setHp(0);
                }}
              >
                {t.ivPresetNundo}
              </button>
              <button
                type="button"
                className={`showcase-xxl-mini-pill ${atk === 10 && def === 10 && hp === 10 ? 'active' : ''}`}
                onClick={() => {
                  setAtk(10);
                  setDef(10);
                  setHp(10);
                }}
              >
                {t.ivPresetMid}
              </button>
              <button
                type="button"
                className={`showcase-xxl-mini-pill ${atk === 15 && def === 15 && hp === 15 ? 'active' : ''}`}
                onClick={() => {
                  setAtk(15);
                  setDef(15);
                  setHp(15);
                }}
              >
                {t.ivPresetHundo}
              </button>
            </div>

            <div className="showcase-xxl-iv-grid">
              <div className="showcase-xxl-iv-row">
                <div className="showcase-xxl-iv-header">
                  <span>{t.atkLabel}</span>
                  <strong>{atk} / 15</strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="15"
                  step="1"
                  value={atk}
                  onChange={(e) => setAtk(parseInt(e.target.value, 10))}
                  className="showcase-xxl-slider purple"
                  aria-label={t.atkLabel}
                />
              </div>

              <div className="showcase-xxl-iv-row">
                <div className="showcase-xxl-iv-header">
                  <span>{t.defLabel}</span>
                  <strong>{def} / 15</strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="15"
                  step="1"
                  value={def}
                  onChange={(e) => setDef(parseInt(e.target.value, 10))}
                  className="showcase-xxl-slider purple"
                  aria-label={t.defLabel}
                />
              </div>

              <div className="showcase-xxl-iv-row">
                <div className="showcase-xxl-iv-header">
                  <span>{t.hpLabel}</span>
                  <strong>{hp} / 15</strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="15"
                  step="1"
                  value={hp}
                  onChange={(e) => setHp(parseInt(e.target.value, 10))}
                  className="showcase-xxl-slider purple"
                  aria-label={t.hpLabel}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Score Card + Pikachu Ph.D. Medal Tracker */}
        <div className="showcase-xxl-right-stack">
          {/* Live Score Summary Card */}
          <div className={`showcase-xxl-score-card tier-${score.tier}`}>
            <div className="showcase-xxl-score-top">
              <div>
                <span className="showcase-xxl-score-label">{t.scoreCardLabel}</span>
                <div className="showcase-xxl-score-number-row">
                  <strong className="showcase-xxl-total-score" data-testid="total-score">
                    {score.totalPoints.toLocaleString('en-US')}
                  </strong>
                  <span className="showcase-xxl-score-unit">{t.ptsUnit}</span>
                </div>
              </div>
              <div className={`showcase-xxl-tier-badge tier-${score.tier}`} data-testid="tier-badge">
                <Crown size={15} />
                <span>{activeTierMeta.label}</span>
              </div>
            </div>

            <p className="showcase-xxl-tier-desc">{activeTierMeta.desc}</p>

            {/* 4-Segment Breakdown Bar */}
            <div className="showcase-xxl-breakdown-bar" role="img" aria-label={t.scoreCardLabel}>
              <div
                className="showcase-xxl-seg seg-height"
                style={{ width: `${heightPct}%` }}
                title={`${t.segHeight}: ${score.heightPoints}`}
              />
              <div
                className="showcase-xxl-seg seg-weight"
                style={{ width: `${weightPct}%` }}
                title={`${t.segWeight}: ${score.weightPoints}`}
              />
              <div
                className="showcase-xxl-seg seg-iv"
                style={{ width: `${ivPct}%` }}
                title={`${t.segIv}: ${score.ivPoints}`}
              />
              {score.xxlBonus > 0 && (
                <div
                  className="showcase-xxl-seg seg-xxl"
                  style={{ width: `${xxlPct}%` }}
                  title={`${t.segXxl}: +${score.xxlBonus}`}
                />
              )}
            </div>

            {/* Breakdown Legend Pills */}
            <div className="showcase-xxl-breakdown-legend">
              <div className="showcase-xxl-legend-item">
                <span className="showcase-xxl-dot dot-height" />
                <span className="showcase-xxl-legend-name">{t.segHeight}</span>
                <strong>{score.heightPoints}</strong>
              </div>
              <div className="showcase-xxl-legend-item">
                <span className="showcase-xxl-dot dot-weight" />
                <span className="showcase-xxl-legend-name">{t.segWeight}</span>
                <strong>{score.weightPoints}</strong>
              </div>
              <div className="showcase-xxl-legend-item">
                <span className="showcase-xxl-dot dot-iv" />
                <span className="showcase-xxl-legend-name">{t.segIv}</span>
                <strong>{score.ivPoints}</strong>
              </div>
              <div className="showcase-xxl-legend-item">
                <span className="showcase-xxl-dot dot-xxl" />
                <span className="showcase-xxl-legend-name">{t.segXxl}</span>
                <strong data-testid="xxl-bonus-points">
                  {score.xxlBonus > 0 ? `+${score.xxlBonus}` : '0'}
                </strong>
              </div>
            </div>

            <div className="showcase-xxl-formula-note">{t.formulaNote}</div>

            <button
              type="button"
              className="showcase-xxl-add-compare-btn"
              onClick={handleAddToCompare}
              disabled={compareList.length >= MAX_COMPARE_CANDIDATES}
              data-testid="add-compare-btn"
            >
              <ListOrdered size={16} />
              <span>
                {compareList.length >= MAX_COMPARE_CANDIDATES
                  ? t.compareFullBtn
                  : `${t.addCompareBtn} (${compareList.length}/${MAX_COMPARE_CANDIDATES})`}
              </span>
            </button>
          </div>

          {/* Candidate Comparison Leaderboard (up to 5 Pokémon) */}
          {compareList.length > 0 && (
            <div
              className="showcase-xxl-panel showcase-xxl-compare-panel"
              data-testid="showcase-compare-panel"
            >
              <div className="showcase-xxl-panel-header">
                <div className="showcase-xxl-panel-title">
                  <ListOrdered size={18} className="showcase-xxl-gold-icon" />
                  <h3>{t.compareTitle}</h3>
                </div>
                <button
                  type="button"
                  className="showcase-xxl-reset-btn"
                  onClick={() => setCompareList([])}
                >
                  <Trash2 size={13} />
                  <span>{t.compareClearBtn}</span>
                </button>
              </div>

              <div className="showcase-xxl-compare-list">
                {compareList.map((cand, idx) => {
                  const topScore = compareList[0]?.totalPoints || cand.totalPoints;
                  const delta = cand.totalPoints - topScore;
                  const isLeader = idx === 0;
                  return (
                    <div
                      key={cand.uid}
                      className={`showcase-xxl-compare-row ${isLeader ? 'is-leader' : ''}`}
                      data-testid={`compare-row-${idx}`}
                    >
                      <span className={`showcase-xxl-compare-rank ${isLeader ? 'leader' : ''}`}>
                        #{idx + 1}
                      </span>
                      <img
                        src={getShowcaseSpriteUrl(cand)}
                        alt={cand.name[lang]}
                        className="showcase-xxl-compare-sprite"
                        onError={(e) => handlePokemonImageError(e.currentTarget, cand.pokemonKey)}
                      />
                      <div className="showcase-xxl-compare-info">
                        <div className="showcase-xxl-compare-name-row">
                          <strong>{cand.name[lang]}</strong>
                          <span
                            className={`showcase-xxl-compare-tag tag-${cand.sizeTag.toLowerCase()}`}
                          >
                            {cand.sizeTag}
                          </span>
                          {isLeader && (
                            <span className="showcase-xxl-compare-leader-pill">
                              <Crown size={11} />
                              {t.compareLeaderBadge}
                            </span>
                          )}
                        </div>
                        <span className="showcase-xxl-compare-specs">
                          {cand.heightM.toFixed(2)}m · {cand.weightKg.toFixed(1)}kg · IV{' '}
                          {cand.atk}/{cand.def}/{cand.hp}
                        </span>
                      </div>
                      <div className="showcase-xxl-compare-score-col">
                        <strong>{cand.totalPoints.toLocaleString('en-US')}</strong>
                        <span>{isLeader ? t.ptsUnit : `${delta} ${t.ptsUnit}`}</span>
                      </div>
                      <button
                        type="button"
                        className="showcase-xxl-compare-remove-btn"
                        onClick={() => handleRemoveCandidate(cand.uid)}
                        aria-label={`${t.compareRemoveAria} ${cand.name[lang]}`}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pikachu Ph.D. Medal Progress Tracker */}
          <div className="showcase-xxl-panel showcase-xxl-medal-panel">
            <div className="showcase-xxl-panel-header">
              <div className="showcase-xxl-panel-title">
                <Trophy size={18} className="showcase-xxl-gold-icon" />
                <h3>{t.medalTitle}</h3>
              </div>
              <span className={`showcase-xxl-medal-rank-chip rank-${currentMedalTier}`}>
                {currentMedalTier === 'none'
                  ? t.medalNone
                  : SHOWCASE_MEDAL_TIERS.find((m) => m.id === currentMedalTier)?.label[lang]}
              </span>
            </div>

            <p className="showcase-xxl-medal-subtitle">{t.medalSubtitle}</p>

            {/* Counter Row */}
            <div className="showcase-xxl-counter-box">
              <div className="showcase-xxl-counter-readout">
                <span className="showcase-xxl-counter-label">{t.winsLabel}</span>
                <div className="showcase-xxl-counter-value-row">
                  <strong className="showcase-xxl-wins-count" data-testid="showcase-wins-count">
                    {wins}
                  </strong>
                  <span className="showcase-xxl-wins-target">/ 100</span>
                </div>
              </div>

              <div className="showcase-xxl-counter-actions">
                <button
                  type="button"
                  className="showcase-xxl-step-btn"
                  onClick={() => persistWins(wins - 1)}
                  disabled={wins <= 0}
                  aria-label="-1"
                >
                  <Minus size={15} />
                  <span>1</span>
                </button>
                <button
                  type="button"
                  className="showcase-xxl-step-btn primary"
                  onClick={() => persistWins(wins + 1)}
                  aria-label="+1"
                >
                  <Plus size={15} />
                  <span>1</span>
                </button>
                <button
                  type="button"
                  className="showcase-xxl-step-btn sweep"
                  onClick={() => persistWins(wins + 3)}
                >
                  <Trophy size={14} />
                  <span>{t.weekendSweep}</span>
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="showcase-xxl-medal-progress-wrap">
              <div className="showcase-xxl-medal-progress-track">
                <div
                  className={`showcase-xxl-medal-progress-fill ${isPlatinumUnlocked ? 'platinum' : ''}`}
                  style={{ width: `${winsProgressPct}%` }}
                />
              </div>
              <div className="showcase-xxl-medal-tiers-row">
                {SHOWCASE_MEDAL_TIERS.map((tier) => {
                  const achieved = wins >= tier.winsRequired;
                  return (
                    <div
                      key={tier.id}
                      className={`showcase-xxl-medal-tier-pill tier-${tier.id} ${
                        achieved ? 'achieved' : ''
                      }`}
                    >
                      <strong>{tier.winsRequired}</strong>
                      <span>{tier.label[lang]}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Status / Platinum Unlocked Banner */}
            {isPlatinumUnlocked ? (
              <div
                className="showcase-xxl-platinum-banner"
                data-testid="pikachu-phd-unlocked"
              >
                <img
                  src={getPokemonIconUrl('Pikachu')}
                  alt="Pikachu Ph.D."
                  className="showcase-xxl-phd-avatar"
                  onError={(e) => handlePokemonImageError(e.currentTarget, 'Pikachu')}
                />
                <div>
                  <strong>{t.platinumUnlockedTitle}</strong>
                  <p>{t.platinumUnlockedDesc}</p>
                </div>
              </div>
            ) : (
              <div className="showcase-xxl-remaining-strip">
                <img
                  src={getPokemonIconUrl('Pikachu')}
                  alt="Pikachu"
                  className="showcase-xxl-phd-mini"
                  onError={(e) => handlePokemonImageError(e.currentTarget, 'Pikachu')}
                />
                <span>{t.winsRemaining(winsRemaining)}</span>
              </div>
            )}

            {/* Free 1st-Place Rewards Strip (local SVGs) */}
            <div className="showcase-xxl-rewards-row">
              <span className="showcase-xxl-rewards-label">{t.rewardsTitle}:</span>
              <div className="showcase-xxl-reward-chips">
                {REWARD_ITEMS.map((item) => (
                  <span key={item.icon} className="showcase-xxl-reward-chip">
                    <img src={item.icon} alt={item.label[lang]} loading="lazy" />
                    <span>{item.label[lang]}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 1-Click Storage Search Strings */}
      <div className="showcase-xxl-panel">
        <div className="showcase-xxl-panel-header">
          <div className="showcase-xxl-panel-title">
            <Search size={18} className="showcase-xxl-gold-icon" />
            <h3>{t.searchTitle}</h3>
          </div>
        </div>

        <div className="showcase-xxl-search-grid">
          {SEARCH_STRINGS.map((item) => {
            const isCopied = copiedKey === item.key;
            return (
              <div key={item.key} className="showcase-xxl-search-card">
                <div className="showcase-xxl-search-info">
                  <div className="showcase-xxl-search-top-line">
                    <strong>{item.title[lang]}</strong>
                    <code className="showcase-xxl-query-code">{item.query}</code>
                  </div>
                  <p>{item.description[lang]}</p>
                </div>
                <button
                  type="button"
                  className={`showcase-xxl-copy-btn ${isCopied ? 'copied' : ''}`}
                  onClick={() => handleCopy(item.query, item.key)}
                  data-testid={`copy-btn-${item.key}`}
                >
                  {isCopied ? <Check size={15} /> : <Copy size={15} />}
                  <span>{isCopied ? t.copiedBtn : t.copyBtn}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Strategy Tip Strip */}
      <div className="showcase-xxl-tip-strip">
        <div className="showcase-xxl-tip-icon">
          <Zap size={18} />
        </div>
        <div className="showcase-xxl-tip-content">
          <strong>{t.tipLabel}:</strong> {t.tipText}
        </div>
      </div>
    </section>
  );
};
