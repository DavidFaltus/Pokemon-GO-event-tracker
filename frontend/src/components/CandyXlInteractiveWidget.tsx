'use client';

import React, { useMemo, useState } from 'react';
import type { Language } from '../data/translations';
import {
  Award,
  Calculator,
  Check,
  Copy,
  Flame,
  Footprints,
  Info,
  Repeat,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import './CandyXlInteractiveWidget.css';

export interface CandyXlInteractiveWidgetProps {
  lang: Language;
}

export type PokemonVariant = 'normal' | 'lucky' | 'purified' | 'shadow';
export type MegaLevel = 'none' | 'base' | 'high' | 'max';
export type FarmingSource = 'in_person_raid' | 'remote_raid' | 'distance_trade' | 'wild_catch' | 'buddy_walk';
export type BuddyDistanceKm = 1 | 3 | 5 | 20;

export const DISTANCE_TRADE_SEARCH_STRING = 'distance100-&!favorite&!4*';
export const BUDDY_XL_DROP_RATE = 0.75;
export const MAX_OWNED_XL = 360;

interface PowerUpStep {
  fromLevel: number;
  toLevel: number;
  xl: Record<PokemonVariant, number>;
  stardust: Record<PokemonVariant, number>;
}

/**
 * Official Pokémon GO Level 40 -> 50 power-up cost table (20 half-level steps).
 * Verified totals (Lv 40 -> 50):
 * - Normal:   296 Candy XL | 250,000 Stardust
 * - Lucky:    296 Candy XL | 125,000 Stardust (50% Stardust discount)
 * - Purified: 272 Candy XL | 225,000 Stardust (~10% XL & 10% Stardust discount)
 * - Shadow:   360 Candy XL | 300,000 Stardust (+20% XL & +20% Stardust)
 */
const NORMAL_DUST_PER_STEP: readonly number[] = [
  10000, 10000, // 40.0 -> 41.0
  11000, 11000, // 41.0 -> 42.0
  11000, 11000, // 42.0 -> 43.0
  12000, 12000, // 43.0 -> 44.0
  12000, 12000, // 44.0 -> 45.0
  13000, 13000, // 45.0 -> 46.0
  13000, 13000, // 46.0 -> 47.0
  14000, 14000, // 47.0 -> 48.0
  14000, 14000, // 48.0 -> 49.0
  15000, 15000, // 49.0 -> 50.0
];

const XL_PER_STEP_BY_BRACKET: readonly Record<PokemonVariant, number>[] = [
  // 40.0 -> 42.0 (4 steps)
  { normal: 10, lucky: 10, purified: 9, shadow: 12 },
  // 42.0 -> 44.0 (4 steps)
  { normal: 12, lucky: 12, purified: 11, shadow: 15 },
  // 44.0 -> 46.0 (4 steps)
  { normal: 15, lucky: 15, purified: 14, shadow: 18 },
  // 46.0 -> 48.0 (4 steps)
  { normal: 17, lucky: 17, purified: 15, shadow: 21 },
  // 48.0 -> 50.0 (4 steps)
  { normal: 20, lucky: 20, purified: 19, shadow: 24 },
];

export const LEVEL_40_TO_50_STEPS: readonly PowerUpStep[] = NORMAL_DUST_PER_STEP.map(
  (normalDust, idx) => {
    const bracketIndex = Math.floor(idx / 4);
    const xlRow = XL_PER_STEP_BY_BRACKET[bracketIndex];
    return {
      fromLevel: 40 + idx * 0.5,
      toLevel: 40 + (idx + 1) * 0.5,
      xl: { ...xlRow },
      stardust: {
        normal: normalDust,
        lucky: Math.round(normalDust * 0.5),
        purified: Math.round(normalDust * 0.9),
        shadow: Math.round(normalDust * 1.2),
      },
    };
  }
);

export interface PowerUpCostResult {
  totalXl: number;
  remainingXl: number;
  totalStardust: number;
  regularCandyEquivalent: number;
  powerUpSteps: number;
  progressPercent: number;
}

export function calculatePowerUpCost(
  startLevel: number,
  targetLevel: number,
  variant: PokemonVariant,
  ownedXl: number
): PowerUpCostResult {
  const clampedStart = Math.max(40, Math.min(49, Math.floor(startLevel)));
  const clampedTarget = Math.max(clampedStart + 1, Math.min(50, Math.floor(targetLevel)));
  const startStep = (clampedStart - 40) * 2;
  const endStep = (clampedTarget - 40) * 2;

  let totalXl = 0;
  let totalStardust = 0;

  for (let i = startStep; i < endStep; i += 1) {
    const step = LEVEL_40_TO_50_STEPS[i];
    totalXl += step.xl[variant];
    totalStardust += step.stardust[variant];
  }

  const sanitizedOwned = Math.max(0, Math.min(MAX_OWNED_XL, Math.floor(ownedXl || 0)));
  const remainingXl = Math.max(0, totalXl - sanitizedOwned);
  const progressPercent =
    totalXl > 0 ? Math.min(100, Math.round((sanitizedOwned / totalXl) * 100)) : 100;

  return {
    totalXl,
    remainingXl,
    totalStardust,
    regularCandyEquivalent: remainingXl * 100,
    powerUpSteps: endStep - startStep,
    progressPercent,
  };
}

export const MEGA_YIELD_RATES: Record<
  MegaLevel,
  {
    wildCatchXl: number;
    inPersonRaidXl: number;
    remoteRaidXl: number;
    bonusBadge: string;
  }
> = {
  none: {
    wildCatchXl: 0.45,
    inPersonRaidXl: 5.0,
    remoteRaidXl: 3.4,
    bonusBadge: '0%',
  },
  base: {
    wildCatchXl: 0.55,
    inPersonRaidXl: 5.3,
    remoteRaidXl: 3.5,
    bonusBadge: 'Lv1',
  },
  high: {
    wildCatchXl: 0.75,
    inPersonRaidXl: 5.6,
    remoteRaidXl: 3.8,
    bonusBadge: '+10%',
  },
  max: {
    wildCatchXl: 1.15,
    inPersonRaidXl: 6.0,
    remoteRaidXl: 4.2,
    bonusBadge: '+25%',
  },
};

export interface FarmingEstimate {
  unitsNeeded: number;
  ratePerAction: number;
  secondaryValue?: number;
}

export function calculateFarmingEstimate(
  remainingXl: number,
  source: FarmingSource,
  megaLevel: MegaLevel,
  buddyDistanceKm: BuddyDistanceKm,
  buddyExcited: boolean
): FarmingEstimate {
  const safeRemaining = Math.max(0, remainingXl);
  const rates = MEGA_YIELD_RATES[megaLevel];

  if (safeRemaining === 0) {
    return { unitsNeeded: 0, ratePerAction: 0, secondaryValue: 0 };
  }

  switch (source) {
    case 'in_person_raid': {
      const rate = rates.inPersonRaidXl;
      return {
        unitsNeeded: Math.ceil(safeRemaining / rate),
        ratePerAction: rate,
      };
    }
    case 'remote_raid': {
      const rate = rates.remoteRaidXl;
      return {
        unitsNeeded: Math.ceil(safeRemaining / rate),
        ratePerAction: rate,
      };
    }
    case 'distance_trade': {
      return {
        unitsNeeded: safeRemaining,
        ratePerAction: 1.0,
        secondaryValue: Math.ceil(safeRemaining / 100),
      };
    }
    case 'wild_catch': {
      const rate = rates.wildCatchXl;
      return {
        unitsNeeded: Math.ceil(safeRemaining / rate),
        ratePerAction: rate,
      };
    }
    case 'buddy_walk': {
      const effectiveKm = buddyExcited ? buddyDistanceKm * 0.5 : buddyDistanceKm;
      const candyDropsNeeded = Math.ceil(safeRemaining / BUDDY_XL_DROP_RATE);
      const kmNeeded = Math.ceil(candyDropsNeeded * effectiveKm);
      return {
        unitsNeeded: kmNeeded,
        ratePerAction: BUDDY_XL_DROP_RATE,
        secondaryValue: candyDropsNeeded,
      };
    }
  }
}

export function formatNumber(value: number, lang: Language): string {
  const rounded = Math.round(value);
  const sep = lang === 'cs' || lang === 'ru' ? ' ' : ',';
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

interface WidgetCopy {
  badge: string;
  title: string;
  subtitle: string;
  calcTitle: string;
  variantLabel: string;
  variants: Record<PokemonVariant, { label: string; note: string }>;
  startLevelLabel: string;
  targetLevelLabel: string;
  ownedXlLabel: string;
  powerUpsSuffix: string;
  progressLabel: string;
  remainingXlCard: string;
  totalCostPrefix: string;
  stardustCard: string;
  conversionCard: string;
  conversionSub: string;
  simTitle: string;
  megaLabel: string;
  megaOptions: Record<MegaLevel, { title: string; sub: string }>;
  sourceLabel: string;
  sources: Record<FarmingSource, { title: string; desc: string }>;
  buddyDistanceLabel: string;
  buddyExcitedLabel: string;
  resultHeading: string;
  unitLabels: Record<FarmingSource, string>;
  rateSuffix: Record<FarmingSource, string>;
  tradeDaysNote: (days: number) => string;
  buddyDropsNote: (drops: number) => string;
  megaImpactNote: string;
  readyMessage: string;
  searchTitle: string;
  searchDesc: string;
  copyBtn: string;
  copiedBtn: string;
  tipTitle: string;
  tips: string[];
}

const COPY: Record<Language, WidgetCopy> = {
  en: {
    badge: 'LEVEL 50 XL PLANNER & SIMULATOR',
    title: 'Candy XL & Stardust Calculator + Farming Simulator',
    subtitle:
      'Exact official Level 40 → 50 costs for Normal, Lucky, Purified & Shadow Pokémon paired with a Mega Level 3 farming effort simulator.',
    calcTitle: 'Level 40 → 50 Candy XL & Stardust Calculator',
    variantLabel: 'Pokémon Variant',
    variants: {
      normal: { label: 'Normal', note: '296 XL · 250k Dust' },
      lucky: { label: 'Lucky', note: '296 XL · 125k Dust (-50%)' },
      purified: { label: 'Purified', note: '272 XL · 225k Dust (-10%)' },
      shadow: { label: 'Shadow', note: '360 XL · 300k Dust (+20%)' },
    },
    startLevelLabel: 'Start Level',
    targetLevelLabel: 'Target Level',
    ownedXlLabel: 'Current Candy XL Owned',
    powerUpsSuffix: 'power-ups',
    progressLabel: 'XL Progress',
    remainingXlCard: 'Remaining Candy XL Needed',
    totalCostPrefix: 'Total cost',
    stardustCard: 'Total Stardust Needed',
    conversionCard: '100:1 Candy Equivalent',
    conversionSub: 'Regular Candy (avoid on Legendaries!)',
    simTitle: 'Mega Level & Farming Effort Simulator',
    megaLabel: 'Active Matching Mega Evolution Level',
    megaOptions: {
      none: { title: 'None', sub: 'No Mega active' },
      base: { title: 'Base (Lv1)', sub: 'Standard catch bonus' },
      high: { title: 'High (Lv2)', sub: '+10% XL bonus' },
      max: { title: 'Max (Lv3)', sub: '+25% XL (~2.5× wild!)' },
    },
    sourceLabel: 'Farming Source',
    sources: {
      in_person_raid: {
        title: 'In-Person 5★ Raids',
        desc: '3 guaranteed catch XL + in-person victory XL + Mega catch rolls',
      },
      remote_raid: {
        title: 'Remote 5★ Raids',
        desc: '3 guaranteed catch XL + catch rolls (no in-person bonus)',
      },
      distance_trade: {
        title: '100+ km Distance Trades',
        desc: '1.0 guaranteed Candy XL per trade (100 trades/day cap)',
      },
      wild_catch: {
        title: 'Wild Catch Grinding',
        desc: 'Scales sharply with matching Mega Level (0.45 → 1.15 XL/catch)',
      },
      buddy_walk: {
        title: 'Buddy Walking (Lv 31+)',
        desc: '~75% Candy XL drop chance per Buddy distance cycle',
      },
    },
    buddyDistanceLabel: 'Buddy Candy Distance',
    buddyExcitedLabel: 'Excited / Poffin (½ km)',
    resultHeading: 'Estimated Effort to Reach Target',
    unitLabels: {
      in_person_raid: 'In-Person 5★ Raids',
      remote_raid: 'Remote 5★ Raids',
      distance_trade: '100+ km Trades',
      wild_catch: 'Wild Catches',
      buddy_walk: 'km to Walk',
    },
    rateSuffix: {
      in_person_raid: 'avg XL / raid',
      remote_raid: 'avg XL / raid',
      distance_trade: 'guaranteed XL / trade',
      wild_catch: 'avg XL / catch',
      buddy_walk: 'XL chance / candy',
    },
    tradeDaysNote: (days) => `~${days} day${days === 1 ? '' : 's'} at 100 trades/day cap`,
    buddyDropsNote: (drops) => `~${drops} candy cycles at 75% Lv 31+ XL rate`,
    megaImpactNote: 'Mega Lv3 boosts wild XL yield by ~2.5× compared to no Mega!',
    readyMessage: 'You already have enough Candy XL for this level target!',
    searchTitle: '1-Click 100+ km Distance Trade Search String',
    searchDesc: 'Finds non-favorite, non-hundo Pokémon caught 100+ km away for guaranteed XL trades.',
    copyBtn: 'Copy String',
    copiedBtn: 'Copied!',
    tipTitle: 'Pro Candy XL Strategy Tips',
    tips: [
      'Primal Groudon, Primal Kyogre & Mega Rayquaza cover 3 types at once at Max Mega Level (Lv3).',
      'Always power up your Buddy to at least Level 31 to maximize the ~75% walking Candy XL drop rate.',
      'Save Rare Candy XL exclusively for unraidable Mythicals (Zygarde Complete, Mega Diancie, Zarude).',
    ],
  },
  cs: {
    badge: 'LEVEL 50 XL KALKULAČKA & SIMULÁTOR',
    title: 'Kalkulačka Candy XL & Stardustu + Simulátor Farmy',
    subtitle:
      'Přesné oficiální ceny Level 40 → 50 pro Normal, Lucky, Purified a Shadow Pokémony se simulátorem farmy pro Mega Level 3.',
    calcTitle: 'Kalkulačka Candy XL & Stardustu (Level 40 → 50)',
    variantLabel: 'Varianta Pokémona',
    variants: {
      normal: { label: 'Normal', note: '296 XL · 250 tis. Dustu' },
      lucky: { label: 'Lucky', note: '296 XL · 125 tis. Dustu (-50 %)' },
      purified: { label: 'Purified', note: '272 XL · 225 tis. Dustu (-10 %)' },
      shadow: { label: 'Shadow', note: '360 XL · 300 tis. Dustu (+20 %)' },
    },
    startLevelLabel: 'Výchozí Level',
    targetLevelLabel: 'Cílový Level',
    ownedXlLabel: 'Aktuálně vlastněných Candy XL',
    powerUpsSuffix: 'vylepšení',
    progressLabel: 'Progres XL',
    remainingXlCard: 'Zbývající Candy XL',
    totalCostPrefix: 'Celková cena',
    stardustCard: 'Celkem Stardustu',
    conversionCard: 'Ekvivalent konverze 100:1',
    conversionSub: 'Běžných Candy (nepoužívejte u legend!)',
    simTitle: 'Simulátor Mega Levelu & Zdrojů Farmy',
    megaLabel: 'Aktivní odpovídající Mega Evoluce',
    megaOptions: {
      none: { title: 'Žádná', sub: 'Bez aktivní Megy' },
      base: { title: 'Base (Lv1)', sub: 'Základní bonus' },
      high: { title: 'High (Lv2)', sub: '+10 % XL bonus' },
      max: { title: 'Max (Lv3)', sub: '+25 % XL (~2,5× divočina!)' },
    },
    sourceLabel: 'Zdroj farmy',
    sources: {
      in_person_raid: {
        title: 'Osobní 5★ Raidy',
        desc: '3 garantované XL za chycení + bonus za osobní raid + Mega roll',
      },
      remote_raid: {
        title: 'Remote 5★ Raidy',
        desc: '3 garantované XL za chycení + roll (bez osobního bonusu)',
      },
      distance_trade: {
        title: '100+ km Distance Trades',
        desc: '1,0 garantované Candy XL za každou výměnu (limit 100/den)',
      },
      wild_catch: {
        title: 'Chytání v divočině',
        desc: 'Výrazně roste s Mega Levelem (0,45 → 1,15 XL/chycení)',
      },
      buddy_walk: {
        title: 'Chození s Buddym (Lv 31+)',
        desc: '~75 % šance na Candy XL za každý ušlý cyklus Buddyho',
      },
    },
    buddyDistanceLabel: 'Vzdálenost Buddyho',
    buddyExcitedLabel: 'Excited / Poffin (½ km)',
    resultHeading: 'Odhadovaná práce do cílového Levelu',
    unitLabels: {
      in_person_raid: 'Osobních 5★ Raidů',
      remote_raid: 'Remote 5★ Raidů',
      distance_trade: '100+ km Výměn',
      wild_catch: 'Chycení v divočině',
      buddy_walk: 'km k nachození',
    },
    rateSuffix: {
      in_person_raid: 'průměr XL / raid',
      remote_raid: 'průměr XL / raid',
      distance_trade: 'garantované XL / výměna',
      wild_catch: 'průměr XL / chycení',
      buddy_walk: 'šance XL / candy',
    },
    tradeDaysNote: (days) => `~${days} dní při denním limitu 100 výměn`,
    buddyDropsNote: (drops) => `~${drops} cyklů při 75 % šanci (Buddy Lv 31+)`,
    megaImpactNote: 'Mega Lv3 zrychlí divokou farmu XL zhruba 2,5× oproti chytání bez Megy!',
    readyMessage: 'Už máte dostatek Candy XL pro tento cílový Level!',
    searchTitle: 'Vyhledávací řetězec pro 100+ km Distance Trades',
    searchDesc: 'Vyfiltruje neoblíbené a ne-100% Pokémony chycené 100+ km daleko pro garantované XL výměny.',
    copyBtn: 'Kopírovat',
    copiedBtn: 'Zkopírováno!',
    tipTitle: 'Profi tipy na Candy XL',
    tips: [
      'Primal Groudon, Primal Kyogre a Mega Rayquaza na Mega Lv3 kryjí 3 typy současně.',
      'Vylepšete Buddyho alespoň na Level 31 pro maximální ~75 % šanci na drop Candy XL z chůze.',
      'Rare Candy XL šetřete výhradně na neraidovatelné Mythicaly (Zygarde Complete, Mega Diancie, Zarude).',
    ],
  },
  ja: {
    badge: 'PL50 アメXL計算＆周回シミュレーター',
    title: 'アメXL・ほしのすな計算機＆ファーム効率シミュレーター',
    subtitle:
      '通常・キラ・ライト・シャドウ別のPL40→50公式コストと、メガレベル3併用時の必要レイド数・捕獲数・歩行距離を即座に試算。',
    calcTitle: 'PL40 → 50 アメXL・ほしのすな計算機',
    variantLabel: 'ポケモン種別',
    variants: {
      normal: { label: '通常', note: '296 XL・砂25万' },
      lucky: { label: 'キラ', note: '296 XL・砂12.5万 (-50%)' },
      purified: { label: 'ライト', note: '272 XL・砂22.5万 (-10%)' },
      shadow: { label: 'シャドウ', note: '360 XL・砂30万 (+20%)' },
    },
    startLevelLabel: '現在レベル (PL)',
    targetLevelLabel: '目標レベル (PL)',
    ownedXlLabel: '現在の所持アメXL数',
    powerUpsSuffix: '回強化',
    progressLabel: 'XL進捗',
    remainingXlCard: '残り必要アメXL',
    totalCostPrefix: '総コスト',
    stardustCard: '必要ほしのすな合計',
    conversionCard: '通常アメ100:1換算',
    conversionSub: '通常アメ必要数（伝説での変換は非推奨）',
    simTitle: 'メガレベル＆稼ぎ方シミュレーター',
    megaLabel: '発動中の同タイプ・メガレベル',
    megaOptions: {
      none: { title: 'なし', sub: 'メガ未発動' },
      base: { title: 'ベース (Lv1)', sub: '基本ボーナス' },
      high: { title: '高レベル (Lv2)', sub: 'XL +10%ボーナス' },
      max: { title: 'マックス (Lv3)', sub: 'XL +25% (野生約2.5倍!)' },
    },
    sourceLabel: '周回・収集方法',
    sources: {
      in_person_raid: {
        title: '現地5★レイド',
        desc: '捕獲確定3個＋現地勝利ボーナス＋メガ追加抽選',
      },
      remote_raid: {
        title: 'リモート5★レイド',
        desc: '捕獲確定3個＋捕獲抽選（現地ボーナスなし）',
      },
      distance_trade: {
        title: '100km以上 遠距離交換',
        desc: '1回につき確定1.0個（1日100回上限）',
      },
      wild_catch: {
        title: '野生捕獲周回',
        desc: 'メガレベルで大幅上昇（0.45 → 1.15個/匹）',
      },
      buddy_walk: {
        title: '相棒歩行 (PL31以上)',
        desc: 'アメ獲得ごとに約75%の確率でアメXLドロップ',
      },
    },
    buddyDistanceLabel: '相棒のアメ獲得距離',
    buddyExcitedLabel: '大喜び / ポフィン (距離½)',
    resultHeading: '目標達成までの推定周回数・距離',
    unitLabels: {
      in_person_raid: '回の現地5★レイド',
      remote_raid: '回のリモート5★レイド',
      distance_trade: '回の100km交換',
      wild_catch: '匹の野生捕獲',
      buddy_walk: 'km の歩行',
    },
    rateSuffix: {
      in_person_raid: '平均 XL / 戦',
      remote_raid: '平均 XL / 戦',
      distance_trade: '確定 XL / 回',
      wild_catch: '平均 XL / 匹',
      buddy_walk: 'XL獲得率 / アメ',
    },
    tradeDaysNote: (days) => `1日100回上限で約${days}日分`,
    buddyDropsNote: (drops) => `PL31+ドロップ率75%で約${drops}回のアメ獲得`,
    megaImpactNote: 'メガLv3発動時はメガなし比で野生アメXL効率が約2.5倍にアップ！',
    readyMessage: '目標レベルに必要なアメXLはすでに揃っています！',
    searchTitle: '100km遠距離交換用ワンクリック検索コマンド',
    searchDesc: 'お気に入り・個体値100%を除外し、100km以上離れた交換用個体を一括抽出します。',
    copyBtn: 'コピー',
    copiedBtn: 'コピー完了!',
    tipTitle: 'アメXL最速回収のコツ',
    tips: [
      'ゲンシグラードン・ゲンシカイオーガ・メガレックウザはメガLv3で3タイプ同時ブースト可能。',
      '相棒は必ずPL31以上に強化してから歩くと、アメXLドロップ率が最大（約75%）になります。',
      'ふしぎなアメXLはジガルデやメガディアンシーなど1体限定の幻ポケモンに温存しましょう。',
    ],
  },
  ru: {
    badge: 'КАЛЬКУЛЯТОР И СИМУЛЯТОР CANDY XL (LV 50)',
    title: 'Калькулятор Candy XL и Пыли + Симулятор Фарма',
    subtitle:
      'Точные официальные затраты на прокачку Lv 40 → 50 для Normal, Lucky, Purified и Shadow + расчёт усилий с Мегой 3-го уровня.',
    calcTitle: 'Калькулятор Candy XL и Звёздной пыли (Lv 40 → 50)',
    variantLabel: 'Тип покемона',
    variants: {
      normal: { label: 'Normal', note: '296 XL · 250 тыс. пыли' },
      lucky: { label: 'Lucky', note: '296 XL · 125 тыс. пыли (-50%)' },
      purified: { label: 'Purified', note: '272 XL · 225 тыс. пыли (-10%)' },
      shadow: { label: 'Shadow', note: '360 XL · 300 тыс. пыли (+20%)' },
    },
    startLevelLabel: 'Текущий уровень',
    targetLevelLabel: 'Целевой уровень',
    ownedXlLabel: 'Уже имеется Candy XL',
    powerUpsSuffix: 'усилений',
    progressLabel: 'Прогресс XL',
    remainingXlCard: 'Осталось собрать Candy XL',
    totalCostPrefix: 'Всего нужно',
    stardustCard: 'Всего Звёздной пыли',
    conversionCard: 'Эквивалент обмена 100:1',
    conversionSub: 'Обычных конфет (не меняйте для легенд!)',
    simTitle: 'Симулятор Мега-уровня и способов фарма',
    megaLabel: 'Активная Мега-эволюция того же типа',
    megaOptions: {
      none: { title: 'Нет', sub: 'Без Меги' },
      base: { title: 'Base (Lv1)', sub: 'Базовый бонус' },
      high: { title: 'High (Lv2)', sub: '+10% шанс XL' },
      max: { title: 'Max (Lv3)', sub: '+25% XL (~2.5× в дикой!)' },
    },
    sourceLabel: 'Источник фарма',
    sources: {
      in_person_raid: {
        title: 'Очные 5★ рейды',
        desc: '3 гарантированных XL за поимку + очный бонус + броски Меги',
      },
      remote_raid: {
        title: 'Remote 5★ рейды',
        desc: '3 гарантированных XL за поимку + броски (без очного бонуса)',
      },
      distance_trade: {
        title: 'Обмены на 100+ км',
        desc: '1.0 гарантированная Candy XL за обмен (лимит 100/день)',
      },
      wild_catch: {
        title: 'Ловля в дикой природе',
        desc: 'Сильно растёт с Мега-уровнем (0.45 → 1.15 XL/поимку)',
      },
      buddy_walk: {
        title: 'Прогулка с Buddy (Lv 31+)',
        desc: '~75% шанс Candy XL за каждый цикл дистанции Buddy',
      },
    },
    buddyDistanceLabel: 'Дистанция конфеты Buddy',
    buddyExcitedLabel: 'Excited / Poffin (½ км)',
    resultHeading: 'Оценка усилий до целевого уровня',
    unitLabels: {
      in_person_raid: 'Очных 5★ рейдов',
      remote_raid: 'Remote 5★ рейдов',
      distance_trade: 'Обменов на 100+ км',
      wild_catch: 'Поимок в дикой природе',
      buddy_walk: 'км ходьбы',
    },
    rateSuffix: {
      in_person_raid: 'в среднем XL / рейд',
      remote_raid: 'в среднем XL / рейд',
      distance_trade: 'гарант. XL / обмен',
      wild_catch: 'в среднем XL / поимку',
      buddy_walk: 'шанс XL / конфету',
    },
    tradeDaysNote: (days) => `~${days} дн. при лимите 100 обменов в день`,
    buddyDropsNote: (drops) => `~${drops} циклов конфет при шансе 75% (Buddy Lv 31+)`,
    megaImpactNote: 'Мега Lv3 ускоряет дикий фарм Candy XL примерно в 2.5× по сравнению с игрой без Меги!',
    readyMessage: 'У вас уже достаточно Candy XL для выбранной цели!',
    searchTitle: 'Поисковая строка для обменов на 100+ км',
    searchDesc: 'Находит неизбранных и не-100% покемонов, пойманных дальше 100 км, для гарантированного XL.',
    copyBtn: 'Копировать',
    copiedBtn: 'Скопировано!',
    tipTitle: 'Советы по фарму Candy XL',
    tips: [
      'Primal Groudon, Primal Kyogre и Mega Rayquaza на Mega Lv3 покрывают сразу по 3 типа.',
      'Прокачайте Buddy минимум до 31 уровня, чтобы получить максимальный ~75% шанс XL при ходьбе.',
      'Тратьте Rare Candy XL только на уникальных мифических покемонов (Zygarde Complete, Mega Diancie, Zarude).',
    ],
  },
};

const VARIANTS: PokemonVariant[] = ['normal', 'lucky', 'purified', 'shadow'];
const MEGA_LEVELS: MegaLevel[] = ['none', 'base', 'high', 'max'];
const FARMING_SOURCES: FarmingSource[] = [
  'in_person_raid',
  'remote_raid',
  'distance_trade',
  'wild_catch',
  'buddy_walk',
];
const BUDDY_DISTANCES: BuddyDistanceKm[] = [1, 3, 5, 20];

export const CandyXlInteractiveWidget: React.FC<CandyXlInteractiveWidgetProps> = ({ lang }) => {
  const t = COPY[lang] || COPY.en;

  const [variant, setVariant] = useState<PokemonVariant>('normal');
  const [startLevel, setStartLevel] = useState<number>(40);
  const [targetLevel, setTargetLevel] = useState<number>(50);
  const [ownedXl, setOwnedXl] = useState<number>(0);

  const [megaLevel, setMegaLevel] = useState<MegaLevel>('max');
  const [farmingSource, setFarmingSource] = useState<FarmingSource>('in_person_raid');
  const [buddyDistanceKm, setBuddyDistanceKm] = useState<BuddyDistanceKm>(5);
  const [buddyExcited, setBuddyExcited] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const handleStartLevelChange = (nextStart: number) => {
    const clamped = Math.max(40, Math.min(49, nextStart));
    setStartLevel(clamped);
    if (clamped >= targetLevel) {
      setTargetLevel(Math.min(50, clamped + 1));
    }
  };

  const handleTargetLevelChange = (nextTarget: number) => {
    const clamped = Math.max(41, Math.min(50, nextTarget));
    setTargetLevel(clamped);
    if (clamped <= startLevel) {
      setStartLevel(Math.max(40, clamped - 1));
    }
  };

  const handleOwnedXlChange = (raw: string) => {
    if (raw.trim() === '') {
      setOwnedXl(0);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setOwnedXl(0);
      return;
    }
    setOwnedXl(Math.max(0, Math.min(MAX_OWNED_XL, parsed)));
  };

  const cost = useMemo(
    () => calculatePowerUpCost(startLevel, targetLevel, variant, ownedXl),
    [startLevel, targetLevel, variant, ownedXl]
  );

  const estimate = useMemo(
    () =>
      calculateFarmingEstimate(
        cost.remainingXl,
        farmingSource,
        megaLevel,
        buddyDistanceKm,
        buddyExcited
      ),
    [cost.remainingXl, farmingSource, megaLevel, buddyDistanceKm, buddyExcited]
  );

  const handleCopySearch = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(DISTANCE_TRADE_SEARCH_STRING);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const renderSourceIcon = (source: FarmingSource) => {
    switch (source) {
      case 'in_person_raid':
        return <Swords size={16} />;
      case 'remote_raid':
        return <Zap size={16} />;
      case 'distance_trade':
        return <Repeat size={16} />;
      case 'wild_catch':
        return <Sparkles size={16} />;
      case 'buddy_walk':
        return <Footprints size={16} />;
    }
  };

  const renderVariantIcon = (v: PokemonVariant) => {
    switch (v) {
      case 'normal':
        return <Award size={15} />;
      case 'lucky':
        return <Sparkles size={15} />;
      case 'purified':
        return <Shield size={15} />;
      case 'shadow':
        return <Flame size={15} />;
    }
  };

  const rateDisplay =
    farmingSource === 'buddy_walk'
      ? `${Math.round(BUDDY_XL_DROP_RATE * 100)}%`
      : estimate.ratePerAction.toFixed(farmingSource === 'wild_catch' ? 2 : 1);

  return (
    <div className="candyxl-widget-container" data-testid="candyxl-widget">
      {/* Hero Header */}
      <div className="candyxl-hero-header">
        <div className="candyxl-badge-pill">
          <img
            src="/images/items/rare-candy.svg"
            alt=""
            width={16}
            height={16}
            className="candyxl-inline-svg"
          />
          <span>{t.badge}</span>
        </div>
        <h2>{t.title}</h2>
        <p>{t.subtitle}</p>
      </div>

      {/* Section 1: Level 40 -> 50 Candy XL & Stardust Calculator */}
      <section className="candyxl-panel" aria-labelledby="candyxl-calc-heading">
        <div className="candyxl-panel-header">
          <Calculator size={20} className="candyxl-header-icon" />
          <h3 id="candyxl-calc-heading">{t.calcTitle}</h3>
        </div>

        {/* Variant Selector Pills */}
        <div className="candyxl-field-block">
          <span className="candyxl-field-label">{t.variantLabel}</span>
          <div className="candyxl-variant-grid" role="group" aria-label={t.variantLabel}>
            {VARIANTS.map((v) => (
              <button
                key={v}
                type="button"
                className={`candyxl-variant-pill variant-${v} ${variant === v ? 'active' : ''}`}
                aria-pressed={variant === v}
                data-testid={`variant-btn-${v}`}
                onClick={() => setVariant(v)}
              >
                <span className="candyxl-variant-top">
                  {renderVariantIcon(v)}
                  <strong>{t.variants[v].label}</strong>
                </span>
                <span className="candyxl-variant-note">{t.variants[v].note}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Sliders & Owned Input Grid */}
        <div className="candyxl-controls-grid">
          <div className="candyxl-control-card">
            <div className="candyxl-control-header">
              <label htmlFor="candyxl-start-level">{t.startLevelLabel}</label>
              <strong className="candyxl-level-badge" data-testid="start-level-value">
                Lv {startLevel}
              </strong>
            </div>
            <input
              id="candyxl-start-level"
              type="range"
              min={40}
              max={49}
              step={1}
              value={startLevel}
              onChange={(e) => handleStartLevelChange(parseInt(e.target.value, 10))}
              className="candyxl-range-input"
              data-testid="start-level-slider"
            />
            <div className="candyxl-range-ticks">
              <span>40</span>
              <span>45</span>
              <span>49</span>
            </div>
          </div>

          <div className="candyxl-control-card">
            <div className="candyxl-control-header">
              <label htmlFor="candyxl-target-level">{t.targetLevelLabel}</label>
              <strong className="candyxl-level-badge target" data-testid="target-level-value">
                Lv {targetLevel}
              </strong>
            </div>
            <input
              id="candyxl-target-level"
              type="range"
              min={41}
              max={50}
              step={1}
              value={targetLevel}
              onChange={(e) => handleTargetLevelChange(parseInt(e.target.value, 10))}
              className="candyxl-range-input"
              data-testid="target-level-slider"
            />
            <div className="candyxl-range-ticks">
              <span>41</span>
              <span>45</span>
              <span>50 ({cost.powerUpSteps} {t.powerUpsSuffix})</span>
            </div>
          </div>

          <div className="candyxl-control-card">
            <div className="candyxl-control-header">
              <label htmlFor="candyxl-owned-input">{t.ownedXlLabel}</label>
              <span className="candyxl-progress-chip">
                {t.progressLabel}: {cost.progressPercent}%
              </span>
            </div>
            <div className="candyxl-owned-row">
              <input
                id="candyxl-owned-input"
                type="number"
                min={0}
                max={MAX_OWNED_XL}
                value={ownedXl}
                onChange={(e) => handleOwnedXlChange(e.target.value)}
                className="candyxl-number-input"
                data-testid="owned-xl-input"
              />
              <div className="candyxl-quick-presets">
                {[0, 100, 200].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`candyxl-preset-chip ${ownedXl === preset ? 'active' : ''}`}
                    onClick={() => setOwnedXl(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="candyxl-progress-track" aria-hidden="true">
              <div
                className="candyxl-progress-fill"
                style={{ width: `${cost.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Cost Summary Stat Cards */}
        <div className="candyxl-results-grid">
          <div className="candyxl-stat-card accent-xl">
            <div className="candyxl-stat-top">
              <img
                src="/images/items/rare-candy.svg"
                alt=""
                width={22}
                height={22}
                className="candyxl-stat-icon"
              />
              <span className="candyxl-stat-label">{t.remainingXlCard}</span>
            </div>
            <strong className="candyxl-stat-value xl-val" data-testid="remaining-xl-value">
              {formatNumber(cost.remainingXl, lang)} XL
            </strong>
            <span className="candyxl-stat-sub" data-testid="total-xl-value">
              {t.totalCostPrefix}: {formatNumber(cost.totalXl, lang)} XL
            </span>
          </div>

          <div className="candyxl-stat-card accent-dust">
            <div className="candyxl-stat-top">
              <img
                src="/images/items/stardust.svg"
                alt=""
                width={22}
                height={22}
                className="candyxl-stat-icon"
              />
              <span className="candyxl-stat-label">{t.stardustCard}</span>
            </div>
            <strong className="candyxl-stat-value dust-val" data-testid="stardust-value">
              {formatNumber(cost.totalStardust, lang)}
            </strong>
            <span className="candyxl-stat-sub">
              Lv {startLevel} → Lv {targetLevel} ({cost.powerUpSteps} {t.powerUpsSuffix})
            </span>
          </div>

          <div className="candyxl-stat-card accent-conv">
            <div className="candyxl-stat-top">
              <Repeat size={20} className="candyxl-conv-icon" />
              <span className="candyxl-stat-label">{t.conversionCard}</span>
            </div>
            <strong className="candyxl-stat-value conv-val" data-testid="candy-conversion-value">
              {formatNumber(cost.regularCandyEquivalent, lang)}
            </strong>
            <span className="candyxl-stat-sub">{t.conversionSub}</span>
          </div>
        </div>
      </section>

      {/* Section 2: Mega Level & Farming Effort Simulator */}
      <section className="candyxl-panel" aria-labelledby="candyxl-sim-heading">
        <div className="candyxl-panel-header">
          <img
            src="/images/items/mega-energy.svg"
            alt=""
            width={22}
            height={22}
            className="candyxl-inline-svg"
          />
          <h3 id="candyxl-sim-heading">{t.simTitle}</h3>
        </div>

        {/* Mega Level Selector */}
        <div className="candyxl-field-block">
          <span className="candyxl-field-label">{t.megaLabel}</span>
          <div className="candyxl-mega-grid" role="group" aria-label={t.megaLabel}>
            {MEGA_LEVELS.map((mLevel) => (
              <button
                key={mLevel}
                type="button"
                className={`candyxl-mega-pill mega-${mLevel} ${megaLevel === mLevel ? 'active' : ''}`}
                aria-pressed={megaLevel === mLevel}
                data-testid={`mega-btn-${mLevel}`}
                onClick={() => setMegaLevel(mLevel)}
              >
                <div className="candyxl-mega-pill-top">
                  <strong>{t.megaOptions[mLevel].title}</strong>
                  <span className="candyxl-mega-badge">{MEGA_YIELD_RATES[mLevel].bonusBadge}</span>
                </div>
                <span className="candyxl-mega-sub">{t.megaOptions[mLevel].sub}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Farming Source Selector + Result Layout */}
        <div className="candyxl-sim-layout">
          <div className="candyxl-sources-list" role="group" aria-label={t.sourceLabel}>
            <span className="candyxl-field-label">{t.sourceLabel}</span>
            {FARMING_SOURCES.map((source) => (
              <button
                key={source}
                type="button"
                className={`candyxl-source-btn ${farmingSource === source ? 'active' : ''}`}
                aria-pressed={farmingSource === source}
                data-testid={`source-btn-${source}`}
                onClick={() => setFarmingSource(source)}
              >
                <span className="candyxl-source-icon">{renderSourceIcon(source)}</span>
                <span className="candyxl-source-text">
                  <strong>{t.sources[source].title}</strong>
                  <span>{t.sources[source].desc}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="candyxl-estimate-card" data-testid="farming-estimate-card">
            <span className="candyxl-estimate-eyebrow">{t.resultHeading}</span>

            {farmingSource === 'buddy_walk' && (
              <div className="candyxl-buddy-controls">
                <span className="candyxl-field-label">{t.buddyDistanceLabel}</span>
                <div className="candyxl-buddy-pills">
                  {BUDDY_DISTANCES.map((km) => (
                    <button
                      key={km}
                      type="button"
                      className={`candyxl-buddy-pill ${buddyDistanceKm === km ? 'active' : ''}`}
                      aria-pressed={buddyDistanceKm === km}
                      data-testid={`buddy-km-${km}`}
                      onClick={() => setBuddyDistanceKm(km)}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
                <label className="candyxl-excited-toggle">
                  <input
                    type="checkbox"
                    checked={buddyExcited}
                    onChange={(e) => setBuddyExcited(e.target.checked)}
                    data-testid="buddy-excited-toggle"
                  />
                  <span>{t.buddyExcitedLabel}</span>
                </label>
              </div>
            )}

            {cost.remainingXl === 0 ? (
              <div className="candyxl-ready-banner" data-testid="farming-ready-banner">
                <Check size={20} />
                <span>{t.readyMessage}</span>
              </div>
            ) : (
              <div className="candyxl-estimate-main">
                <div className="candyxl-estimate-figure" data-testid="farming-estimate-value">
                  {formatNumber(estimate.unitsNeeded, lang)}
                </div>
                <div className="candyxl-estimate-unit" data-testid="farming-estimate-unit">
                  {t.unitLabels[farmingSource]}
                </div>
                <div className="candyxl-estimate-rate-pill" data-testid="farming-rate-pill">
                  <span>
                    ~{rateDisplay} {t.rateSuffix[farmingSource]}
                  </span>
                </div>

                {farmingSource === 'distance_trade' && estimate.secondaryValue !== undefined && (
                  <p className="candyxl-estimate-footnote">
                    {t.tradeDaysNote(estimate.secondaryValue)}
                  </p>
                )}

                {farmingSource === 'buddy_walk' && estimate.secondaryValue !== undefined && (
                  <p className="candyxl-estimate-footnote">
                    {t.buddyDropsNote(estimate.secondaryValue)}
                  </p>
                )}

                {farmingSource === 'wild_catch' && (
                  <p className="candyxl-estimate-footnote">{t.megaImpactNote}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 3: 1-Click Copyable Distance Trade Search String + Strategy Tip Strip */}
      <section className="candyxl-panel candyxl-search-panel">
        <div className="candyxl-search-row">
          <div className="candyxl-search-info">
            <div className="candyxl-search-heading">
              <Copy size={18} className="candyxl-copy-accent" />
              <h3>{t.searchTitle}</h3>
            </div>
            <p>{t.searchDesc}</p>
            <code className="candyxl-search-code" data-testid="distance-search-string">
              {DISTANCE_TRADE_SEARCH_STRING}
            </code>
          </div>
          <button
            type="button"
            className={`candyxl-copy-btn ${copied ? 'copied' : ''}`}
            onClick={handleCopySearch}
            data-testid="copy-search-btn"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? t.copiedBtn : t.copyBtn}</span>
          </button>
        </div>

        <div className="candyxl-tip-strip">
          <div className="candyxl-tip-title">
            <Info size={16} />
            <strong>{t.tipTitle}</strong>
          </div>
          <ul className="candyxl-tip-list">
            {t.tips.map((tip, index) => (
              <li key={index}>{tip}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};

export default CandyXlInteractiveWidget;
