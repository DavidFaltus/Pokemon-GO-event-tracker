'use client';

import React, { useState, useMemo } from 'react';
import type { Language } from '../data/translations';
import {
  Sparkles,
  Calculator,
  Copy,
  Check,
  Zap,
  Shield,
  Award,
  Flame,
  Users,
  TrendingUp,
  Percent,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import './LuckyFriendsInteractiveWidget.css';

export interface LuckyFriendsInteractiveWidgetProps {
  lang: Language;
}

export type CatchYearOption = '2016-2020' | '2021' | '2022' | '2023' | '2024' | '2025' | '2026';
export type FriendshipTier = 'good' | 'great' | 'ultra' | 'best';
export type TradeCategory = 'standard' | 'registered_special' | 'unregistered_special';

export const GUARANTEED_LUCKY_CAP = 35;

export const CATCH_YEAR_OPTIONS: {
  id: CatchYearOption;
  fullYears: number;
  isGuaranteedEligible: boolean;
}[] = [
  { id: '2016-2020', fullYears: 6, isGuaranteedEligible: true },
  { id: '2021', fullYears: 5, isGuaranteedEligible: false },
  { id: '2022', fullYears: 4, isGuaranteedEligible: false },
  { id: '2023', fullYears: 3, isGuaranteedEligible: false },
  { id: '2024', fullYears: 2, isGuaranteedEligible: false },
  { id: '2025', fullYears: 1, isGuaranteedEligible: false },
  { id: '2026', fullYears: 0, isGuaranteedEligible: false },
];

export const TRADE_STARDUST_MATRIX: Record<TradeCategory, Record<FriendshipTier, number>> = {
  standard: {
    good: 100,
    great: 100,
    ultra: 100,
    best: 100,
  },
  registered_special: {
    good: 20000,
    great: 16000,
    ultra: 1600,
    best: 800,
  },
  unregistered_special: {
    good: 1000000,
    great: 800000,
    ultra: 80000,
    best: 40000,
  },
};

export const FRIENDSHIP_TIERS: {
  id: FriendshipTier;
  days: number;
  ivFloor: string;
  label: Record<Language, string>;
}[] = [
  {
    id: 'good',
    days: 1,
    ivFloor: '1/1/1',
    label: { cs: 'Good Friend', en: 'Good', ja: '友達', ru: 'Хороший' },
  },
  {
    id: 'great',
    days: 7,
    ivFloor: '2/2/2',
    label: { cs: 'Great Friend', en: 'Great', ja: '仲良し', ru: 'Отличный' },
  },
  {
    id: 'ultra',
    days: 30,
    ivFloor: '3/3/3',
    label: { cs: 'Ultra Friend', en: 'Ultra', ja: '親友', ru: 'Ультра' },
  },
  {
    id: 'best',
    days: 90,
    ivFloor: '5/5/5',
    label: { cs: 'Best Friend', en: 'Best', ja: '大親友', ru: 'Лучший' },
  },
];

export const TRADE_CATEGORIES: {
  id: TradeCategory;
  isSpecial: boolean;
  label: Record<Language, string>;
  shortDesc: Record<Language, string>;
}[] = [
  {
    id: 'standard',
    isSpecial: false,
    label: {
      cs: 'Běžný Pokémon',
      en: 'Standard Pokémon',
      ja: '通常ポケモン',
      ru: 'Обычный покемон',
    },
    shortDesc: {
      cs: 'Až 100 výměn denně',
      en: 'Up to 100 trades/day',
      ja: '1日最大100回まで',
      ru: 'До 100 обменов в день',
    },
  },
  {
    id: 'registered_special',
    isSpecial: true,
    label: {
      cs: 'Registrovaný Shiny / Legendární',
      en: 'Registered Shiny / Legendary',
      ja: '図鑑登録済 色違い・伝説',
      ru: 'Зарег. Шайни / Легендарный',
    },
    shortDesc: {
      cs: 'Speciální výměna (1× denně)',
      en: 'Special Trade (1/day)',
      ja: '特別な交換（1日1回）',
      ru: 'Особый обмен (1 в день)',
    },
  },
  {
    id: 'unregistered_special',
    isSpecial: true,
    label: {
      cs: 'Neregistrovaný Shiny / Legendární',
      en: 'Unregistered Shiny / Legendary',
      ja: '図鑑未登録 色違い・伝説',
      ru: 'Незарег. Шайни / Легендарный',
    },
    shortDesc: {
      cs: 'Speciální výměna (1× denně)',
      en: 'Special Trade (1/day)',
      ja: '特別な交換（1日1回）',
      ru: 'Особый обмен (1 в день)',
    },
  },
];

export interface LuckyOddsResult {
  oddsPercent: number;
  isGuaranteed: boolean;
  reason: 'lucky_friend' | 'guaranteed_2016_2020' | 'cap_exhausted' | 'age_capped' | 'age_bonus' | 'base';
  combinedFullYears: number;
  baseRate: number;
  maxCap: number;
  hasEligibleVintage: boolean;
  guaranteedRemaining: number;
}

export function calculateLuckyOdds(params: {
  yearA: CatchYearOption;
  yearB: CatchYearOption;
  guaranteedUsed: number;
  luckyFriendActive: boolean;
  eventBoostActive: boolean;
}): LuckyOddsResult {
  const { yearA, yearB, guaranteedUsed, luckyFriendActive, eventBoostActive } = params;
  const optA = CATCH_YEAR_OPTIONS.find((o) => o.id === yearA) ?? CATCH_YEAR_OPTIONS[CATCH_YEAR_OPTIONS.length - 1];
  const optB = CATCH_YEAR_OPTIONS.find((o) => o.id === yearB) ?? CATCH_YEAR_OPTIONS[CATCH_YEAR_OPTIONS.length - 1];

  const combinedFullYears = optA.fullYears + optB.fullYears;
  const hasEligibleVintage = optA.isGuaranteedEligible || optB.isGuaranteedEligible;
  const clampedUsed = Math.max(0, Math.min(GUARANTEED_LUCKY_CAP, guaranteedUsed));
  const guaranteedRemaining = Math.max(0, GUARANTEED_LUCKY_CAP - clampedUsed);

  const baseRate = eventBoostActive ? 9 : 5;
  const maxCap = eventBoostActive ? 24 : 20;

  if (luckyFriendActive) {
    return {
      oddsPercent: 100,
      isGuaranteed: true,
      reason: 'lucky_friend',
      combinedFullYears,
      baseRate,
      maxCap,
      hasEligibleVintage,
      guaranteedRemaining,
    };
  }

  if (hasEligibleVintage && clampedUsed < GUARANTEED_LUCKY_CAP) {
    return {
      oddsPercent: 100,
      isGuaranteed: true,
      reason: 'guaranteed_2016_2020',
      combinedFullYears,
      baseRate,
      maxCap,
      hasEligibleVintage,
      guaranteedRemaining,
    };
  }

  const rawOdds = baseRate + combinedFullYears * 5;
  const oddsPercent = Math.min(maxCap, rawOdds);

  let reason: LuckyOddsResult['reason'] = 'base';
  if (hasEligibleVintage && clampedUsed >= GUARANTEED_LUCKY_CAP) {
    reason = 'cap_exhausted';
  } else if (rawOdds >= maxCap) {
    reason = 'age_capped';
  } else if (combinedFullYears > 0) {
    reason = 'age_bonus';
  }

  return {
    oddsPercent,
    isGuaranteed: false,
    reason,
    combinedFullYears,
    baseRate,
    maxCap,
    hasEligibleVintage,
    guaranteedRemaining,
  };
}

export function calculateTradeStardustCost(
  category: TradeCategory,
  tier: FriendshipTier,
  halfStardustEvent: boolean
): number {
  const baseCost = TRADE_STARDUST_MATRIX[category][tier];
  return halfStardustEvent ? Math.round(baseCost / 2) : baseCost;
}

function formatNumber(value: number, lang: Language): string {
  const formatted = value.toLocaleString('en-US');
  if (lang === 'cs' || lang === 'ru') {
    return formatted.replace(/,/g, '\u00A0');
  }
  return formatted;
}

const COPY = {
  badge: {
    cs: 'LUCKY FRIENDS & TRADING HUB 2026',
    en: 'LUCKY FRIENDS & TRADING HUB 2026',
    ja: 'キラフレンド＆交換完全ツール 2026',
    ru: 'ЦЕНТР LUCKY FRIENDS И ОБМЕНОВ 2026',
  },
  heroTitle: {
    cs: 'Kalkulačka Lucky šancí, garantovaných výměn (2016–2020) a cen Stardustu',
    en: 'Lucky Trade Odds, Guaranteed Lucky (2016–2020) & Stardust Cost Calculator',
    ja: 'キラ交換確率・確定キラ枠（2016〜2020年産）＆ほしのすなコスト計算機',
    ru: 'Калькулятор шанса Lucky-обмена, гаранта (2016–2020) и стоимости пыли',
  },
  heroDesc: {
    cs: 'Spočítejte si přesnou pravděpodobnost Lucky Trade podle stáří obou Pokémonů, sledujte limit 35 garantovaných výměn a porovnejte náklady Stardustu podle úrovně přátelství.',
    en: 'Compute exact Lucky Trade odds from combined Pokémon age, track the 35 Guaranteed Lucky cap for 2016–2020 Pokémon, and compare Stardust trade costs across all Friendship tiers.',
    ja: '双方のポケモンの捕獲年数からキラ確率をリアルタイム算出し、2016〜2020年産の35回確定キラ枠と仲良し度別のほしのすな消費量を比較できます。',
    ru: 'Рассчитайте точный шанс Lucky-обмена по возрасту покемонов, отслеживайте лимит 35 гарантированных обменов (2016–2020) и сравнивайте затраты пыли по уровню дружбы.',
  },
  calcPanelTitle: {
    cs: 'Kalkulačka Lucky Trade šancí a garantovaných výměn',
    en: 'Lucky Trade Odds & Guaranteed Lucky Calculator',
    ja: 'キラ交換確率＆確定キラ計算機',
    ru: 'Калькулятор шанса Lucky-обмена и гаранта',
  },
  pokemonAYear: {
    cs: 'Rok chycení Pokémona A',
    en: 'Pokémon A Catch Year',
    ja: 'ポケモンAの捕獲年',
    ru: 'Год поимки покемона A',
  },
  pokemonBYear: {
    cs: 'Rok chycení Pokémona B',
    en: 'Pokémon B Catch Year',
    ja: 'ポケモンBの捕獲年',
    ru: 'Год поимки покемона B',
  },
  guaranteedLabel: {
    cs: 'Využité garantované Lucky výměny (odesílatel)',
    en: 'Guaranteed Lucky Trades Used (Sender)',
    ja: '確定キラ交換の使用済み回数（送り手）',
    ru: 'Использовано гарант. Lucky-обменов (отправитель)',
  },
  guaranteedRemaining: {
    cs: 'Zbývá garantovaných',
    en: 'Guaranteed left',
    ja: '残り確定枠',
    ru: 'Осталось гарантов',
  },
  guaranteedCapHit: {
    cs: 'Limit 35/35 vyčerpán',
    en: '35/35 Cap Reached',
    ja: '35/35上限到達',
    ru: 'Лимит 35/35 исчерпан',
  },
  luckyFriendToggle: {
    cs: 'Lucky Friend aktivní (100 %)',
    en: 'Lucky Friend Active (100%)',
    ja: 'キラフレンド成立中（100%）',
    ru: 'Lucky Friend активен (100%)',
  },
  eventBoostToggle: {
    cs: 'Lunar New Year / Event Boost (+4 % / základ 9 %)',
    en: 'Lunar New Year / Event Boost (+4% / 9% base)',
    ja: '旧正月・イベントブースト（+4%／基本9%）',
    ru: 'Лунный Новый год / Ивент-буст (+4% / база 9%)',
  },
  liveOddsLabel: {
    cs: 'Aktuální pravděpodobnost Lucky Trade',
    en: 'Live Lucky Trade Probability',
    ja: '現在のキラ交換発生確率',
    ru: 'Текущий шанс Lucky-обмена',
  },
  guaranteedBadge: {
    cs: '100 % GARANTOVÁNO',
    en: '100% GUARANTEED',
    ja: '100% 確定キラ',
    ru: '100% ГАРАНТИЯ',
  },
  capExhaustedBadge: {
    cs: 'LIMIT 35/35 — BĚŽNÁ ŠANCE PODLE STÁŘÍ',
    en: '35/35 CAP REACHED — REGULAR AGE ODDS',
    ja: '35回上限到達 — 通常年数確率へ移行',
    ru: 'ЛИМИТ 35/35 — ОБЫЧНЫЙ ШАНС ПО ВОЗРАСТУ',
  },
  ageCapBadge: {
    cs: 'MAXIMÁLNÍ BĚŽNÝ STROP',
    en: 'MAX REGULAR ODDS CAP',
    ja: '通常交換の最大上限',
    ru: 'МАКС. ОБЫЧНЫЙ ЛИМИТ',
  },
  ageBonusBadge: {
    cs: 'BONUS ZA STÁŘÍ POKÉMONŮ',
    en: 'COMBINED AGE BONUS ACTIVE',
    ja: '合算年数ボーナス適用中',
    ru: 'БОНУС ЗА ВОЗРАСТ ПОКЕМОНОВ',
  },
  baseOddsBadge: {
    cs: 'ZÁKLADNÍ ŠANCE VÝMĚNY',
    en: 'BASE TRADE ODDS',
    ja: '基本キラ確率',
    ru: 'БАЗОВЫЙ ШАНС ОБМЕНА',
  },
  reasonLuckyFriend: {
    cs: 'Aktivní stav Lucky Friend garantuje 100 % Lucky Trade a nezapočítává se do limitu 35 garantovaných výměn.',
    en: 'Active Lucky Friend guarantees a 100% Lucky Trade and does NOT consume your 35 Guaranteed Lucky counter.',
    ja: 'キラフレンド交換は100%キラ確定となり、2016〜2020年産の35回確定枠を消費しません。',
    ru: 'Активный Lucky Friend гарантирует 100% Lucky-обмен и НЕ расходует лимит из 35 гарантов.',
  },
  reasonGuaranteedVintage: {
    cs: 'Pokémon z let 2016–2020 spouští 100 % garantovaný Lucky Trade (odesílatel má méně než 35 využitých garantů).',
    en: 'An eligible 2016–2020 Pokémon triggers a 100% Guaranteed Lucky Trade while the sender is under the 35 cap.',
    ja: '2016〜2020年産ポケモンは送り手の確定枠が35未満の間、100%確定キラ交換になります。',
    ru: 'Покемон 2016–2020 гг. активирует 100% гарантированный Lucky-обмен, пока у отправителя меньше 35 гарантов.',
  },
  reasonCapExhausted: {
    cs: 'Odesílatel dosáhl 35/35 garantovaných výměn — šance klesá zpět na běžný strop podle kombinovaného stáří.',
    en: 'Sender reached 35/35 guaranteed trades — odds drop back to the regular combined-age cap.',
    ja: '送り手が確定キラ35/35回に達しているため、通常の合算年数上限確率へ戻ります。',
    ru: 'Отправитель достиг лимита 35/35 — шанс снижается обратно до обычного потолка по возрасту.',
  },
  reasonRegular: {
    cs: 'Kombinované celé roky stáří',
    en: 'Combined full years of age',
    ja: '合算満年数',
    ru: 'Суммарно полных лет',
  },
  maxCapWord: {
    cs: 'max',
    en: 'max',
    ja: '上限',
    ru: 'макс.',
  },
  sliderCapTick: {
    cs: '35 (Limit)',
    en: '35 (Cap)',
    ja: '35 (上限)',
    ru: '35 (Лимит)',
  },
  discountEventTag: {
    cs: '−50 % EVENT',
    en: '−50% EVENT',
    ja: '−50% イベント',
    ru: '−50% ИВЕНТ',
  },
  statIvFloorLabel: {
    cs: 'Lucky IV minimum',
    en: 'Lucky IV Floor',
    ja: 'キラ最低個体値',
    ru: 'Минимум IV (Lucky)',
  },
  statIvFloorSub: {
    cs: 'Min. 80 % IV',
    en: 'Min. 80% IV',
    ja: '最低 80% IV',
    ru: 'Мин. 80% IV',
  },
  statHundoLabel: {
    cs: 'Šance na 100% Hundo',
    en: 'Hundo Probability',
    ja: '個体値100%確率',
    ru: 'Шанс на 100% Hundo',
  },
  statHundoVal: {
    cs: '1 z 64',
    en: '1 in 64',
    ja: '1 / 64',
    ru: '1 из 64',
  },
  statDustLabel: {
    cs: 'Úspora Stardustu na Power-Up',
    en: 'Power-Up Stardust Savings',
    ja: '強化ほしのすな割引',
    ru: 'Экономия пыли на прокачке',
  },
  statDustSub: {
    cs: 'Poloviční cena na Level 50',
    en: 'Half cost to Level 50',
    ja: 'PL50まで半額',
    ru: 'Вдвое дешевле до Lv 50',
  },
  matrixPanelTitle: {
    cs: 'Interaktivní matice nákladů Stardustu za výměny',
    en: 'Interactive Stardust Trade Cost Matrix',
    ja: '交換ほしのすなコスト比較マトリクス',
    ru: 'Интерактивная матрица стоимости обменов (Stardust)',
  },
  friendshipTierLabel: {
    cs: 'Úroveň přátelství',
    en: 'Friendship Tier',
    ja: '仲良し度レベル',
    ru: 'Уровень дружбы',
  },
  tradeCategoryLabel: {
    cs: 'Kategorie výměny',
    en: 'Trade Category',
    ja: '交換カテゴリー',
    ru: 'Категория обмена',
  },
  halfDustToggle: {
    cs: 'Event sleva −50 % Stardustu (Community Day / Trade Event)',
    en: 'Event Half-Stardust Discount (−50%)',
    ja: 'イベント交換すな半減（−50%）',
    ru: 'Ивент-скидка −50% пыли',
  },
  activeCostLabel: {
    cs: 'Oficiální cena výměny (na trenéra)',
    en: 'Official Trade Cost (per Trainer)',
    ja: '公式交換コスト（1人あたり）',
    ru: 'Официальная цена обмена (за тренера)',
  },
  stardustUnit: {
    cs: 'Stardustu',
    en: 'Stardust',
    ja: 'ほしのすな',
    ru: 'Stardust',
  },
  tierIvFloor: {
    cs: 'Běžné IV minimum',
    en: 'Regular IV Floor',
    ja: '通常最低IV',
    ru: 'Обычный IV минимум',
  },
  daysLabel: {
    cs: 'dní',
    en: 'days',
    ja: '日',
    ru: 'дн.',
  },
  daySingle: {
    cs: 'den',
    en: 'day',
    ja: '日',
    ru: 'день',
  },
  comparisonTitle: {
    cs: 'Porovnání všech 4 úrovní přátelství',
    en: '4-Tier Friendship Cost Comparison',
    ja: '全4段階の仲良し度コスト比較',
    ru: 'Сравнение всех 4 уровней дружбы',
  },
  savingsCalloutPrefix: {
    cs: 'Čekání na Best Friends ušetří',
    en: 'Waiting for Best Friends saves',
    ja: '大親友まで待つと節約できるすな：',
    ru: 'Ожидание Best Friends экономит',
  },
  savingsSameStandard: {
    cs: 'Běžné výměny stojí vždy stejně napříč všemi úrovněmi přátelství.',
    en: 'Standard trades cost the same across all Friendship tiers.',
    ja: '通常ポケモンの交換コストは全仲良し度で一律です。',
    ru: 'Обычные обмены стоят одинаково на всех уровнях дружбы.',
  },
  filtersPanelTitle: {
    cs: '1-Click vyhledávací filtry pro Lucky a staré Pokémony',
    en: '1-Click Copyable Trade Filter Strings',
    ja: 'ワンタップでコピーできる交換用検索フィルター',
    ru: 'Поисковые фильтры для обменов в 1 клик',
  },
  filterGuaranteedTitle: {
    cs: 'Kandidáti pro garantovaný Lucky Trade (2016–2020)',
    en: 'Guaranteed Lucky Pool (2016–2020)',
    ja: '確定キラ対象プール（2016〜2020年産）',
    ru: 'Пул для гарант. Lucky (2016–2020)',
  },
  filterGuaranteedDesc: {
    cs: 'Vyfiltruje staré Pokémony z let 2016–2020 mimo oblíbené, Mythical a Shadow kusy.',
    en: 'Finds eligible 2016–2020 Pokémon while safely excluding Favorites, Mythicals, and Shadows.',
    ja: 'お気に入り・幻・シャドウを除いた2016〜2020年産の確定キラ候補を一覧表示します。',
    ru: 'Находит покемонов 2016–2020 гг., исключая избранных, мифических и теневых.',
  },
  filterAgeTitle: {
    cs: 'Kandidáti pro 20% maximální běžnou šanci (1+ rok staří)',
    en: '20% Max Regular Odds Pool (1+ Year Old)',
    ja: '通常20%上限狙いプール（捕獲から1年以上）',
    ru: 'Пул для 20% обычного шанса (старше 1 года)',
  },
  filterAgeDesc: {
    cs: 'Zobrazí Pokémony starší 365 dní mimo oblíbené, 4* Hundo a Mythical — ideální pro hromadné výměny.',
    en: 'Filters Pokémon caught 365+ days ago while protecting Favorites, 4* Hundos, and Mythicals.',
    ja: 'お気に入り・個体値100%・幻を保護しつつ、捕獲365日以上の高確率交換用ポケモンを抽出します。',
    ru: 'Показывает покемонов старше 365 дней, защищая избранных, 4* Hundo и мифических.',
  },
  copyBtn: {
    cs: 'Kopírovat',
    en: 'Copy',
    ja: 'コピー',
    ru: 'Копировать',
  },
  copiedBtn: {
    cs: 'Zkopírováno!',
    en: 'Copied!',
    ja: 'コピー済み!',
    ru: 'Скопировано!',
  },
  speedrunTitle: {
    cs: 'SPEEDRUN STRATEGIE',
    en: 'SPEEDRUN STRATEGY',
    ja: '最速攻略プロ戦略',
    ru: 'СПИДРАН-СТРАТЕГИЯ',
  },
  speedrunText: {
    cs: 'Otevírejte dárky Best Friends ihned po půlnoci (1 % šance denně na Lucky Friends) a šetřete Pokémony z let 2016–2020 výhradně na meta Shiny Legendární, Mega a Dynamax/Gigantamax cíle. Neregistrované Legendární vždy měňte až na Ultra/Best Friends (úspora až 960 000 Stardustu) a během Lunar New Year prožeňte 100 denních mirror výměn přes filtr age365-.',
    en: 'Trigger Best Friend interactions right after midnight (1% daily Lucky Friend roll) and reserve 2016–2020 Pokémon strictly for meta Shiny Legendaries, Megas, and Dynamax/Gigantamax targets. Always wait for Ultra/Best Friends on unregistered Special Trades (saving up to 960,000 Stardust), and batch 100 daily mirror trades using age365- during Lunar New Year boosts.',
    ja: '日付変更直後に大親友とのインタラクション（毎日約1%でキラフレンド抽選）を消化し、2016〜2020年産は伝説色違い・メガ進化・ダイマックス主力だけに温存しましょう。未登録の特別な交換は必ず親友・大親友まで待機（最大960,000すな節約）し、旧正月イベント中はage365-で毎日100回のミラー交換を回すのが最効率です。',
    ru: 'Активируйте взаимодействия с Best Friends сразу после полуночи (~1% шанс Lucky Friends в день) и берегите покемонов 2016–2020 строго для метовых шайни-легендарок, Мега и Динамакс/Гигантамакс. Незарегистрированные особые обмены всегда ждите до Ultra/Best Friends (экономия до 960 000 пыли), а в Лунный Новый год делайте по 100 зеркальных обменов в день по фильтру age365-.',
  },
} as const;

const FILTER_GUARANTEED = 'year2016-2020&!favorite&!mythical&!shadow';
const FILTER_AGE_20 = 'age365-&!favorite&!4*&!mythical';

export const LuckyFriendsInteractiveWidget: React.FC<LuckyFriendsInteractiveWidgetProps> = ({ lang }) => {
  const [yearA, setYearA] = useState<CatchYearOption>('2026');
  const [yearB, setYearB] = useState<CatchYearOption>('2026');
  const [guaranteedUsed, setGuaranteedUsed] = useState<number>(0);
  const [luckyFriendActive, setLuckyFriendActive] = useState<boolean>(false);
  const [eventBoostActive, setEventBoostActive] = useState<boolean>(false);

  const [friendshipTier, setFriendshipTier] = useState<FriendshipTier>('best');
  const [tradeCategory, setTradeCategory] = useState<TradeCategory>('unregistered_special');
  const [halfStardustEvent, setHalfStardustEvent] = useState<boolean>(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const oddsResult = useMemo(
    () =>
      calculateLuckyOdds({
        yearA,
        yearB,
        guaranteedUsed,
        luckyFriendActive,
        eventBoostActive,
      }),
    [yearA, yearB, guaranteedUsed, luckyFriendActive, eventBoostActive]
  );

  const activeDustCost = useMemo(
    () => calculateTradeStardustCost(tradeCategory, friendshipTier, halfStardustEvent),
    [tradeCategory, friendshipTier, halfStardustEvent]
  );

  const goodFriendCost = useMemo(
    () => calculateTradeStardustCost(tradeCategory, 'good', halfStardustEvent),
    [tradeCategory, halfStardustEvent]
  );

  const bestFriendCost = useMemo(
    () => calculateTradeStardustCost(tradeCategory, 'best', halfStardustEvent),
    [tradeCategory, halfStardustEvent]
  );

  const maxSavingsVsGood = goodFriendCost - bestFriendCost;
  const activeTierMeta = FRIENDSHIP_TIERS.find((t) => t.id === friendshipTier) ?? FRIENDSHIP_TIERS[3];
  const activeCategoryMeta = TRADE_CATEGORIES.find((c) => c.id === tradeCategory) ?? TRADE_CATEGORIES[2];

  const handleCopy = async (text: string, key: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    }
  };

  const statusBadgeText = useMemo(() => {
    if (oddsResult.isGuaranteed) return COPY.guaranteedBadge[lang];
    if (oddsResult.reason === 'cap_exhausted') return COPY.capExhaustedBadge[lang];
    if (oddsResult.reason === 'age_capped') return COPY.ageCapBadge[lang];
    if (oddsResult.reason === 'age_bonus') return COPY.ageBonusBadge[lang];
    return COPY.baseOddsBadge[lang];
  }, [oddsResult, lang]);

  const statusReasonText = useMemo(() => {
    if (oddsResult.reason === 'lucky_friend') return COPY.reasonLuckyFriend[lang];
    if (oddsResult.reason === 'guaranteed_2016_2020') return COPY.reasonGuaranteedVintage[lang];
    if (oddsResult.reason === 'cap_exhausted') return COPY.reasonCapExhausted[lang];
    return `${COPY.reasonRegular[lang]}: ${oddsResult.combinedFullYears} (${oddsResult.baseRate}% + ${oddsResult.combinedFullYears * 5}% → ${COPY.maxCapWord[lang]} ${oddsResult.maxCap}%)`;
  }, [oddsResult, lang]);

  return (
    <div className="lf-widget-container">
      {/* Hero Header */}
      <div className="lf-hero-card">
        <div className="lf-hero-top">
          <div className="lf-badge-pill">
            <Sparkles size={15} />
            <span>{COPY.badge[lang]}</span>
          </div>
          <div className="lf-hero-icons" aria-hidden="true">
            <img src="/images/items/poke-ball.svg" alt="" className="lf-hero-svg-icon" />
            <img src="/images/items/stardust.svg" alt="" className="lf-hero-svg-icon" />
          </div>
        </div>
        <h2 className="lf-hero-title">{COPY.heroTitle[lang]}</h2>
        <p className="lf-hero-desc">{COPY.heroDesc[lang]}</p>
      </div>

      {/* SECTION 1: Interactive Lucky Trade Odds & Guaranteed Lucky Calculator */}
      <section className="lf-panel" aria-label={COPY.calcPanelTitle[lang]}>
        <div className="lf-panel-header">
          <Calculator size={20} className="lf-icon-gold" />
          <h3>{COPY.calcPanelTitle[lang]}</h3>
        </div>

        <div className="lf-odds-layout">
          {/* Controls Column */}
          <div className="lf-odds-controls">
            {/* Pokémon A Catch Year */}
            <div className="lf-control-group">
              <div className="lf-control-label">
                <img src="/images/items/poke-ball.svg" alt="" className="lf-inline-svg" />
                <span>{COPY.pokemonAYear[lang]}</span>
              </div>
              <div className="lf-pill-row" role="group" aria-label={COPY.pokemonAYear[lang]}>
                {CATCH_YEAR_OPTIONS.map((opt) => (
                  <button
                    key={`a-${opt.id}`}
                    type="button"
                    data-testid={`year-a-${opt.id}`}
                    className={`lf-pill-btn ${yearA === opt.id ? 'is-active' : ''} ${opt.isGuaranteedEligible ? 'is-vintage' : ''}`}
                    onClick={() => setYearA(opt.id)}
                    aria-pressed={yearA === opt.id}
                  >
                    {opt.id}
                  </button>
                ))}
              </div>
            </div>

            {/* Pokémon B Catch Year */}
            <div className="lf-control-group">
              <div className="lf-control-label">
                <img src="/images/items/poke-ball.svg" alt="" className="lf-inline-svg" />
                <span>{COPY.pokemonBYear[lang]}</span>
              </div>
              <div className="lf-pill-row" role="group" aria-label={COPY.pokemonBYear[lang]}>
                {CATCH_YEAR_OPTIONS.map((opt) => (
                  <button
                    key={`b-${opt.id}`}
                    type="button"
                    data-testid={`year-b-${opt.id}`}
                    className={`lf-pill-btn ${yearB === opt.id ? 'is-active' : ''} ${opt.isGuaranteedEligible ? 'is-vintage' : ''}`}
                    onClick={() => setYearB(opt.id)}
                    aria-pressed={yearB === opt.id}
                  >
                    {opt.id}
                  </button>
                ))}
              </div>
            </div>

            {/* Guaranteed Lucky Trades Used Slider */}
            <div className="lf-slider-card">
              <div className="lf-slider-header">
                <label htmlFor="lf-guaranteed-slider" className="lf-slider-label">
                  {COPY.guaranteedLabel[lang]}
                </label>
                <div className="lf-slider-counter">
                  <strong data-testid="guaranteed-used-value" className={guaranteedUsed >= GUARANTEED_LUCKY_CAP ? 'lf-text-warn' : 'lf-text-gold'}>
                    {guaranteedUsed} / {GUARANTEED_LUCKY_CAP}
                  </strong>
                  <span className="lf-slider-sub">
                    {guaranteedUsed >= GUARANTEED_LUCKY_CAP
                      ? COPY.guaranteedCapHit[lang]
                      : `${COPY.guaranteedRemaining[lang]}: ${oddsResult.guaranteedRemaining}`}
                  </span>
                </div>
              </div>
              <input
                id="lf-guaranteed-slider"
                data-testid="guaranteed-slider"
                type="range"
                min={0}
                max={GUARANTEED_LUCKY_CAP}
                step={1}
                value={guaranteedUsed}
                onChange={(e) => setGuaranteedUsed(Number(e.target.value))}
                className="lf-range-input"
              />
              <div className="lf-slider-ticks">
                <span>0</span>
                <span>10</span>
                <span>25</span>
                <span>{COPY.sliderCapTick[lang]}</span>
              </div>
            </div>

            {/* Toggles Row */}
            <div className="lf-toggles-row">
              <button
                type="button"
                data-testid="toggle-lucky-friend"
                className={`lf-toggle-pill ${luckyFriendActive ? 'is-gold-active' : ''}`}
                onClick={() => setLuckyFriendActive((prev) => !prev)}
                aria-pressed={luckyFriendActive}
              >
                <Sparkles size={15} />
                <span>{COPY.luckyFriendToggle[lang]}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-event-boost"
                className={`lf-toggle-pill ${eventBoostActive ? 'is-accent-active' : ''}`}
                onClick={() => setEventBoostActive((prev) => !prev)}
                aria-pressed={eventBoostActive}
              >
                <Flame size={15} />
                <span>{COPY.eventBoostToggle[lang]}</span>
              </button>
            </div>
          </div>

          {/* Live Odds Output Column */}
          <div className="lf-odds-output">
            <div className={`lf-odds-hero-box ${oddsResult.isGuaranteed ? 'is-guaranteed' : oddsResult.reason === 'cap_exhausted' ? 'is-cap-warn' : ''}`}>
              <span className="lf-odds-caption">{COPY.liveOddsLabel[lang]}</span>
              <div className="lf-odds-big-value" data-testid="lucky-odds-value">
                {oddsResult.oddsPercent}%
              </div>
              <div className={`lf-status-chip ${oddsResult.isGuaranteed ? 'chip-guaranteed' : oddsResult.reason === 'cap_exhausted' ? 'chip-warn' : 'chip-regular'}`} data-testid="lucky-odds-badge">
                {oddsResult.isGuaranteed ? (
                  <CheckCircle2 size={14} />
                ) : oddsResult.reason === 'cap_exhausted' ? (
                  <AlertTriangle size={14} />
                ) : (
                  <Percent size={14} />
                )}
                <span>{statusBadgeText}</span>
              </div>
              <p className="lf-odds-reason">{statusReasonText}</p>
            </div>

            {/* Lucky Guarantees Trio */}
            <div className="lf-lucky-stats-grid">
              <div className="lf-mini-stat-card">
                <div className="lf-mini-stat-top">
                  <Shield size={14} className="lf-icon-gold" />
                  <span>{COPY.statIvFloorLabel[lang]}</span>
                </div>
                <strong className="lf-mini-stat-val lf-text-gold">12/12/12</strong>
                <span className="lf-mini-stat-sub">{COPY.statIvFloorSub[lang]}</span>
              </div>

              <div className="lf-mini-stat-card">
                <div className="lf-mini-stat-top">
                  <Award size={14} className="lf-icon-gold" />
                  <span>{COPY.statHundoLabel[lang]}</span>
                </div>
                <strong className="lf-mini-stat-val lf-text-gold">{COPY.statHundoVal[lang]}</strong>
                <span className="lf-mini-stat-sub">1.56%</span>
              </div>

              <div className="lf-mini-stat-card">
                <div className="lf-mini-stat-top">
                  <TrendingUp size={14} className="lf-icon-green" />
                  <span>{COPY.statDustLabel[lang]}</span>
                </div>
                <strong className="lf-mini-stat-val lf-text-green">-50%</strong>
                <span className="lf-mini-stat-sub">{COPY.statDustSub[lang]}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Interactive Stardust Trade Cost Matrix */}
      <section className="lf-panel" aria-label={COPY.matrixPanelTitle[lang]}>
        <div className="lf-panel-header">
          <img src="/images/items/stardust.svg" alt="Stardust" className="lf-panel-svg" />
          <h3>{COPY.matrixPanelTitle[lang]}</h3>
        </div>

        <div className="lf-matrix-layout">
          {/* Matrix Controls */}
          <div className="lf-matrix-controls">
            {/* Friendship Tier Pills */}
            <div className="lf-control-group">
              <div className="lf-control-label">
                <Users size={15} className="lf-icon-accent" />
                <span>{COPY.friendshipTierLabel[lang]}</span>
              </div>
              <div className="lf-tier-grid" role="group" aria-label={COPY.friendshipTierLabel[lang]}>
                {FRIENDSHIP_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    data-testid={`tier-${tier.id}`}
                    className={`lf-tier-btn ${friendshipTier === tier.id ? 'is-active' : ''}`}
                    onClick={() => setFriendshipTier(tier.id)}
                    aria-pressed={friendshipTier === tier.id}
                  >
                    <span className="lf-tier-name">{tier.label[lang]}</span>
                    <span className="lf-tier-meta">
                      {tier.days} {tier.days === 1 ? COPY.daySingle[lang] : COPY.daysLabel[lang]} · IV {tier.ivFloor}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Trade Category Pills */}
            <div className="lf-control-group">
              <div className="lf-control-label">
                <Sparkles size={15} className="lf-icon-gold" />
                <span>{COPY.tradeCategoryLabel[lang]}</span>
              </div>
              <div className="lf-category-stack" role="group" aria-label={COPY.tradeCategoryLabel[lang]}>
                {TRADE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`category-${cat.id}`}
                    className={`lf-category-btn ${tradeCategory === cat.id ? 'is-active' : ''}`}
                    onClick={() => setTradeCategory(cat.id)}
                    aria-pressed={tradeCategory === cat.id}
                  >
                    <span className="lf-cat-name">{cat.label[lang]}</span>
                    <span className="lf-cat-desc">{cat.shortDesc[lang]}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Event Half-Stardust Toggle */}
            <button
              type="button"
              data-testid="toggle-half-stardust"
              className={`lf-toggle-pill lf-toggle-full ${halfStardustEvent ? 'is-accent-active' : ''}`}
              onClick={() => setHalfStardustEvent((prev) => !prev)}
              aria-pressed={halfStardustEvent}
            >
              <Zap size={15} />
              <span>{COPY.halfDustToggle[lang]}</span>
            </button>
          </div>

          {/* Active Cost + 4-Tier Comparison Bar */}
          <div className="lf-matrix-output">
            <div className="lf-cost-spotlight">
              <div className="lf-cost-top-row">
                <span className="lf-cost-caption">{COPY.activeCostLabel[lang]}</span>
                <span className={`lf-trade-type-pill ${activeCategoryMeta.isSpecial ? 'is-special' : 'is-standard'}`}>
                  {activeCategoryMeta.shortDesc[lang]}
                </span>
              </div>

              <div className="lf-cost-value-row">
                <img src="/images/items/stardust.svg" alt="Stardust" className="lf-cost-dust-svg" />
                <strong className="lf-cost-number" data-testid="stardust-cost-value">
                  {formatNumber(activeDustCost, lang)}
                </strong>
                <span className="lf-cost-unit">{COPY.stardustUnit[lang]}</span>
              </div>

              <div className="lf-cost-subrow">
                <span>
                  {activeTierMeta.label[lang]} · {COPY.tierIvFloor[lang]}: <strong>{activeTierMeta.ivFloor}</strong>
                </span>
                {halfStardustEvent && <span className="lf-discount-tag">{COPY.discountEventTag[lang]}</span>}
              </div>
            </div>

            {/* 4-Tier Comparison Bar */}
            <div className="lf-comparison-card">
              <div className="lf-comparison-header">
                <strong>{COPY.comparisonTitle[lang]}</strong>
                {maxSavingsVsGood > 0 ? (
                  <span className="lf-savings-pill" data-testid="stardust-savings-pill">
                    {COPY.savingsCalloutPrefix[lang]} {formatNumber(maxSavingsVsGood, lang)} {COPY.stardustUnit[lang]}
                  </span>
                ) : (
                  <span className="lf-savings-muted">{COPY.savingsSameStandard[lang]}</span>
                )}
              </div>

              <div className="lf-comparison-bars">
                {FRIENDSHIP_TIERS.map((tier) => {
                  const tierCost = calculateTradeStardustCost(tradeCategory, tier.id, halfStardustEvent);
                  const ratioPercent = goodFriendCost > 0 ? Math.max(4, Math.round((tierCost / goodFriendCost) * 100)) : 100;
                  const isSelected = tier.id === friendshipTier;

                  return (
                    <div
                      key={`bar-${tier.id}`}
                      data-testid={`comparison-row-${tier.id}`}
                      className={`lf-bar-row ${isSelected ? 'is-selected' : ''}`}
                    >
                      <div className="lf-bar-label-col">
                        <span className="lf-bar-tier-name">{tier.label[lang]}</span>
                        <span className="lf-bar-cost">
                          {formatNumber(tierCost, lang)}
                        </span>
                      </div>
                      <div className="lf-bar-track">
                        <div
                          className={`lf-bar-fill tier-fill-${tier.id}`}
                          style={{ width: `${ratioPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: 1-Click Copyable Trade Filter Strings */}
      <section className="lf-panel" aria-label={COPY.filtersPanelTitle[lang]}>
        <div className="lf-panel-header">
          <Copy size={19} className="lf-icon-gold" />
          <h3>{COPY.filtersPanelTitle[lang]}</h3>
        </div>

        <div className="lf-filters-grid">
          <div className="lf-filter-card is-gold-border">
            <div className="lf-filter-info">
              <span className="lf-filter-title">{COPY.filterGuaranteedTitle[lang]}</span>
              <code className="lf-filter-code">{FILTER_GUARANTEED}</code>
              <span className="lf-filter-desc">{COPY.filterGuaranteedDesc[lang]}</span>
            </div>
            <button
              type="button"
              data-testid="copy-guaranteed-filter"
              className={`lf-copy-btn ${copiedKey === 'guaranteed' ? 'is-copied' : ''}`}
              onClick={() => handleCopy(FILTER_GUARANTEED, 'guaranteed')}
            >
              {copiedKey === 'guaranteed' ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedKey === 'guaranteed' ? COPY.copiedBtn[lang] : COPY.copyBtn[lang]}</span>
            </button>
          </div>

          <div className="lf-filter-card">
            <div className="lf-filter-info">
              <span className="lf-filter-title">{COPY.filterAgeTitle[lang]}</span>
              <code className="lf-filter-code">{FILTER_AGE_20}</code>
              <span className="lf-filter-desc">{COPY.filterAgeDesc[lang]}</span>
            </div>
            <button
              type="button"
              data-testid="copy-age-filter"
              className={`lf-copy-btn ${copiedKey === 'age20' ? 'is-copied' : ''}`}
              onClick={() => handleCopy(FILTER_AGE_20, 'age20')}
            >
              {copiedKey === 'age20' ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedKey === 'age20' ? COPY.copiedBtn[lang] : COPY.copyBtn[lang]}</span>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 4: Bottom Speedrun Strategy Strip */}
      <div className="lf-speedrun-strip" role="note">
        <div className="lf-speedrun-icon-wrap">
          <Zap size={18} />
        </div>
        <div className="lf-speedrun-body">
          <strong className="lf-speedrun-label">{COPY.speedrunTitle[lang]}: </strong>
          <span>{COPY.speedrunText[lang]}</span>
        </div>
      </div>
    </div>
  );
};
