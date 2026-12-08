'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { Language } from '../data/translations';
import {
  Heart,
  Flame,
  Sparkles,
  Timer,
  Play,
  Pause,
  RotateCcw,
  Camera,
  Swords,
  Shield,
  Footprints,
  Compass,
  Gift,
  MapPin,
  Award,
  Copy,
  Check,
  Zap,
  Apple,
  Smile,
  AlertTriangle,
  Trophy,
  Search,
} from 'lucide-react';
import { getPokemonIconUrl, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import './BuddyExciteInteractiveWidget.css';

interface BuddyExciteInteractiveWidgetProps {
  lang: Language;
}

type PaceMode = 'normal' | 'f2pExcited' | 'poffinMax';

interface EpActionItem {
  id: string;
  ep: number;
  cooldownKey: 'cd30' | 'noCd';
  inF2pCycle?: boolean;
  icon: React.ReactNode;
  label: Record<Language, string>;
}

const EXCITED_THRESHOLD = 32;
const COOLDOWN_SECONDS = 30 * 60; // 30:00

export const BUDDY_HEART_THRESHOLDS = {
  good: 1,
  great: 70,
  ultra: 150,
  best: 300,
} as const;

export const PACE_HEARTS_PER_DAY: Record<PaceMode, number> = {
  normal: 12,
  f2pExcited: 24,
  poffinMax: 27,
};

const EP_ACTIONS: EpActionItem[] = [
  {
    id: 'feed',
    ep: 2,
    cooldownKey: 'cd30',
    inF2pCycle: true,
    icon: <Apple size={18} />,
    label: {
      cs: 'Nakrmit bobulí (Feed)',
      en: 'Feed Berry',
      ja: 'おやつをあげる',
      ru: 'Покормить ягодой',
    },
  },
  {
    id: 'play',
    ep: 2,
    cooldownKey: 'cd30',
    inF2pCycle: true,
    icon: <Smile size={18} />,
    label: {
      cs: 'Pohladit (Play)',
      en: 'Play Together',
      ja: 'なでる',
      ru: 'Погладить (Play)',
    },
  },
  {
    id: 'snapshot',
    ep: 2,
    cooldownKey: 'cd30',
    inF2pCycle: true,
    icon: <Camera size={18} />,
    label: {
      cs: 'Vyfotit (Snapshot)',
      en: 'Take Snapshot',
      ja: 'スナップショット',
      ru: 'Сделать снимок',
    },
  },
  {
    id: 'battle-leader',
    ep: 2,
    cooldownKey: 'cd30',
    inF2pCycle: true,
    icon: <Shield size={18} />,
    label: {
      cs: 'Souboj — Trénink s lídrem',
      en: 'Battle — Team Leader Training',
      ja: 'バトル（チームリーダー）',
      ru: 'Бой — Тренировка с лидером',
    },
  },
  {
    id: 'battle-gym-raid',
    ep: 2,
    cooldownKey: 'cd30',
    icon: <Swords size={18} />,
    label: {
      cs: 'Souboj — Gym / Raid',
      en: 'Battle — Gym/Raid',
      ja: 'バトル（ジム・レイド）',
      ru: 'Бой — Гим / Рейд',
    },
  },
  {
    id: 'battle-rocket',
    ep: 2,
    cooldownKey: 'cd30',
    icon: <Flame size={18} />,
    label: {
      cs: 'Souboj — Team Rocket',
      en: 'Battle — Team Rocket',
      ja: 'バトル（GOロケット団）',
      ru: 'Бой — Team Rocket',
    },
  },
  {
    id: 'walk-2km',
    ep: 2,
    cooldownKey: 'noCd',
    icon: <Footprints size={18} />,
    label: {
      cs: 'Ujití 2 km chůzí',
      en: 'Walk 2 km',
      ja: '2 km 歩く',
      ru: 'Пройти 2 км',
    },
  },
  {
    id: 'route',
    ep: 4,
    cooldownKey: 'noCd',
    icon: <Compass size={18} />,
    label: {
      cs: 'Projít trasu (Route)',
      en: 'Follow a Route',
      ja: 'ルートを歩く',
      ru: 'Пройти маршрут (Route)',
    },
  },
  {
    id: 'gift-souvenir',
    ep: 4,
    cooldownKey: 'noCd',
    icon: <Gift size={18} />,
    label: {
      cs: 'Otevřít dárek / suvenýr',
      en: 'Open Buddy Gift/Souvenir',
      ja: 'プレゼント・おみやげを開封',
      ru: 'Открыть подарок / сувенир',
    },
  },
  {
    id: 'new-pokestop',
    ep: 2,
    cooldownKey: 'noCd',
    icon: <MapPin size={18} />,
    label: {
      cs: 'Protočit nový PokéStop',
      en: 'Spin New PokéStop',
      ja: '新しいポケストップを回す',
      ru: 'Покрутить новый ПокеСтоп',
    },
  },
];

const LEVEL_51_CANDIDATES = ['Dialga', 'Zygarde', 'Umbreon'] as const;

const COPY_STRINGS: Array<{
  key: string;
  query: string;
  title: Record<Language, string>;
  desc: Record<Language, string>;
}> = [
  {
    key: 'buddy1-4',
    query: 'buddy1-4',
    title: {
      cs: 'Aktivní Buddyové v tréninku',
      en: 'Active Buddies in Progress',
      ja: '育成中の相棒一覧',
      ru: 'Активные Buddy в прокачке',
    },
    desc: {
      cs: 'Zobrazí všechny rozpracované Buddy (Good až Ultra) pro rychlou denní rotaci.',
      en: 'Filters all in-progress buddies (Good through Ultra) for rapid daily swaps.',
      ja: 'グッド〜素晴らしい相棒まで育成途中のポケモンを一括表示します。',
      ru: 'Показывает всех напарников в процессе прокачки (от Good до Ultra).',
    },
  },
  {
    key: 'buddy5',
    query: 'buddy5',
    title: {
      cs: 'Dokončení Best Buddies (300 ♥)',
      en: 'Completed Best Buddies',
      ja: '最高の相棒（リボン付き）',
      ru: 'Готовые Best Buddies (300 ♥)',
    },
    desc: {
      cs: 'Filtruje všechny Pokémony se stuhou Best Buddy připravené na Level 51 CP Boost.',
      en: 'Shows every Best Buddy Ribbon Pokémon ready to equip for the Level 51 CP Boost.',
      ja: 'がんばリボン獲得済みのポケモン（PL51ブースト対象）を絞り込みます。',
      ru: 'Отображает всех покемонов с лентой Best Buddy для бонуса +1 уровня (Lv 51).',
    },
  },
];

const UI_TEXT = {
  heroBadge: {
    cs: 'EXCITED BUDDY & BEST BUDDY KOMPANION',
    en: 'EXCITED BUDDY & BEST BUDDY COMPANION',
    ja: '大喜び＆最高の相棒トラッカー',
    ru: 'ТРЕКЕР EXCITED & BEST BUDDY',
  },
  heroTitle: {
    cs: '32-EP Tracker pro Excited bez Poffinu & Kalkulačka Best Buddy',
    en: '32-EP Free Excited Buddy Tracker & Best Buddy Calculator',
    ja: 'ポフィン不要32EP大喜びトラッカー＆最高の相棒日数計算機',
    ru: 'Трекер 32 EP для Excited без Poffin и калькулятор Best Buddy',
  },
  heroSubtitle: {
    cs: 'Sledujte skryté Emotion Points s 30minutovým časovačem cooldownu, naplánujte cestu k 300 srdíčkům a odemkněte Level 51 CP Boost.',
    en: 'Track hidden Emotion Points with a built-in 30-minute cooldown timer, plan your 300-heart Best Buddy timeline, and unlock the Level 51 CP Boost.',
    ja: '隠しパラメータ「感情ポイント（EP）」と30分クールダウンタイマーを管理し、最高の相棒（300ハート）到達日数とPL51ブーストを最速計画。',
    ru: 'Отслеживайте скрытые Emotion Points с 30-минутным таймером отката, рассчитывайте дни до 300 сердец и открывайте бонус 51-го уровня.',
  },
  epPanelTitle: {
    cs: '1. Interaktivní 32-EP Tracker nálady Buddyho',
    en: '1. Interactive 32-EP Excited Buddy Tracker',
    ja: '1. インタラクティブ32EP大喜びトラッカー',
    ru: '1. Интерактивный трекер 32 EP (Excited)',
  },
  moodLabel: {
    cs: 'Aktuální nálada',
    en: 'Current Mood',
    ja: '現在のきぶん',
    ru: 'Текущее настроение',
  },
  moodStages: {
    normal: {
      cs: 'Normal (0–7 EP)',
      en: 'Normal (0–7 EP)',
      ja: 'ふつう (0〜7 EP)',
      ru: 'Normal (0–7 EP)',
    },
    good: {
      cs: 'Good (8–15 EP)',
      en: 'Good (8–15 EP)',
      ja: 'ごきげん (8〜15 EP)',
      ru: 'Good (8–15 EP)',
    },
    great: {
      cs: 'Great (16–31 EP)',
      en: 'Great (16–31 EP)',
      ja: 'ルンルン (16〜31 EP)',
      ru: 'Great (16–31 EP)',
    },
    excited: {
      cs: 'EXCITED! 2× Srdíčka & ½ Vzdálenost',
      en: 'EXCITED! 2× Hearts & ½ Walk Distance',
      ja: '大喜び！ハート2倍＆歩行距離1/2',
      ru: 'EXCITED! 2× Сердец и ½ Дистанции',
    },
  },
  excitedPerksDesc: {
    cs: 'Aktivní bonus: dvojitá denní srdíčka (až 24–27/den) a poloviční vzdálenost pro Candy, Candy XL i Mega Energii!',
    en: 'Active perks: Double daily Hearts (up to 24–27/day) and half walking distance for Candy, Candy XL, and Mega Energy!',
    ja: '発動中ボーナス：1日の獲得ハート上限2倍＆アメ・アメXL・メガエナジーの必要歩行距離が半減！',
    ru: 'Активный бонус: двойные дневные сердца (до 24–27/день) и вдвое меньшая дистанция для конфет, Candy XL и Мега-энергии!',
  },
  logCycleBtn: {
    cs: 'Zapsat 30min F2P cyklus (+8 EP)',
    en: 'Log 30-Min F2P Cycle (+8 EP)',
    ja: '30分無料ループを記録 (+8 EP)',
    ru: 'Записать 30-мин F2P цикл (+8 EP)',
  },
  logCycleHint: {
    cs: 'Krmení + Hlazení + Foto + Trénink s lídrem',
    en: 'Feed + Play + Snapshot + Leader Battle',
    ja: 'おやつ＋なでる＋写真＋リーダー戦',
    ru: 'Ягода + Погладить + Снимок + Лидер',
  },
  resetEpBtn: {
    cs: 'Reset EP',
    en: 'Reset',
    ja: 'リセット',
    ru: 'Сброс',
  },
  cd30: {
    cs: '30m CD',
    en: '30m CD',
    ja: '30分CD',
    ru: '30м откат',
  },
  noCd: {
    cs: 'Bez CD',
    en: 'No CD',
    ja: 'CDなし',
    ru: 'Без отката',
  },
  timerTitle: {
    cs: '30:00 Cooldown Časovač',
    en: '30:00 Cooldown Timer',
    ja: '30:00 クールダウンタイマー',
    ru: 'Таймер отката 30:00',
  },
  timerStart: {
    cs: 'Spustit',
    en: 'Start',
    ja: '開始',
    ru: 'Старт',
  },
  timerPause: {
    cs: 'Pozastavit',
    en: 'Pause',
    ja: '一時停止',
    ru: 'Пауза',
  },
  timerReset: {
    cs: 'Reset',
    en: 'Reset',
    ja: 'リセット',
    ru: 'Сброс',
  },
  timerReady: {
    cs: 'Cooldown skončil — proveďte další 30min cyklus!',
    en: 'Cooldown finished — ready for next 30-min cycle!',
    ja: 'クールダウン完了！次の30分セットを実行できます',
    ru: 'Откат завершён — можно выполнять следующий цикл!',
  },
  decayReminder: {
    cs: 'Proveďte interakci do 25 min, abyste zabránili poklesu -1 EP každých 10 min.',
    en: 'Interact within 25 min to prevent -1 EP decay every 10 min.',
    ja: '25分以内にアクションしないと10分ごとに-1 EP減少します。',
    ru: 'Взаимодействуйте в течение 25 мин, чтобы избежать спада -1 EP каждые 10 мин.',
  },
  calcPanelTitle: {
    cs: '2. Kalkulačka cesty k Best Buddy (300 srdíček)',
    en: '2. Best Buddy Timeline Calculator',
    ja: '2. 最高の相棒（300ハート）達成日数計算機',
    ru: '2. Калькулятор пути до Best Buddy (300 сердец)',
  },
  currentHeartsLabel: {
    cs: 'Aktuální počet srdíček (0–300):',
    en: 'Current Hearts (0–300):',
    ja: '現在のハート数 (0〜300)：',
    ru: 'Текущие сердца (0–300):',
  },
  heartsUnit: {
    cs: 'srdíček',
    en: 'hearts',
    ja: 'ハート',
    ru: 'сердец',
  },
  paceLabel: {
    cs: 'Denní tempo sběru srdíček:',
    en: 'Daily Heart Pace:',
    ja: '1日の獲得ペース：',
    ru: 'Дневной темп фарма:',
  },
  paceModes: {
    normal: {
      cs: 'Běžné hraní (12 ♥/den)',
      en: 'Normal Play (12 hearts/day)',
      ja: '通常プレイ (12ハート/日)',
      ru: 'Обычный режим (12/день)',
    },
    f2pExcited: {
      cs: 'F2P Excited (24 ♥/den)',
      en: 'F2P Excited (24 hearts/day)',
      ja: '無料大喜び (24ハート/日)',
      ru: 'F2P Excited (24/день)',
    },
    poffinMax: {
      cs: 'Poffin Max (27 ♥/den)',
      en: 'Poffin Max (27 hearts/day)',
      ja: 'ポフィン最大 (27ハート/日)',
      ru: 'Poffin Max (27/день)',
    },
  },
  tiers: {
    good: {
      cs: 'Good Buddy',
      en: 'Good Buddy',
      ja: 'グッドな相棒',
      ru: 'Good Buddy',
    },
    great: {
      cs: 'Great Buddy',
      en: 'Great Buddy',
      ja: 'グレートな相棒',
      ru: 'Great Buddy',
    },
    ultra: {
      cs: 'Ultra Buddy',
      en: 'Ultra Buddy',
      ja: '素晴らしい相棒',
      ru: 'Ultra Buddy',
    },
    best: {
      cs: 'Best Buddy',
      en: 'Best Buddy',
      ja: '最高の相棒',
      ru: 'Best Buddy',
    },
  },
  tierPerks: {
    good: {
      cs: 'Chodí po mapě + zobrazuje náladu',
      en: 'Joins Map + Reads Mood',
      ja: 'マップ同行＋きぶん表示',
      ru: 'На карте + индикатор настроения',
    },
    great: {
      cs: 'Catch Assist + Dárky od Buddyho',
      en: 'Catch Assist + Brings Gifts',
      ja: 'ボールアシスト＋プレゼント',
      ru: 'Catch Assist + Подарки',
    },
    ultra: {
      cs: 'Suvenýry + Hledání lokací',
      en: 'Find Locations + Souvenirs',
      ja: 'おみやげ＋おもしろい場所',
      ru: 'Сувениры + Новые локации',
    },
    best: {
      cs: 'Stuha + Level 51 CP Boost (+1 Level)',
      en: 'Ribbon + Level 51 CP Boost (+1 Level)',
      ja: 'がんばリボン＋PL51 CPブースト',
      ru: 'Лента + Бонус Lv 51 (+1 уровень)',
    },
  },
  unlockedLabel: {
    cs: 'Odemčeno!',
    en: 'Unlocked!',
    ja: '達成済み！',
    ru: 'Открыто!',
  },
  daysLeftLabel: {
    cs: 'dní',
    en: 'days',
    ja: '日',
    ru: 'дн.',
  },
  heartsRemainingLabel: {
    cs: 'zbývá',
    en: 'left',
    ja: '残り',
    ru: 'осталось',
  },
  lv51Title: {
    cs: 'Level 51 CP Boost (+1 celý Level) & Candy XL pravidlo',
    en: 'Level 51 CP Boost (+1 Full Level) & Candy XL Synergy',
    ja: 'PL51 CPブースト（+1フルレベル）＆アメXL上限ルール',
    ru: 'Бонус CP до 51-го уровня (+1 уровень) и правило Candy XL',
  },
  lv51Desc: {
    cs: 'Aktivní Best Buddy získává +1 Level navíc (až Level 51), čímž vyhrává klíčové Master League breakpointy a CMP remízy. Před chůzí s legendou vylepšete Buddyho na Level 31 pro maximální ~75–80% šanci na Candy XL.',
    en: 'Setting a Best Buddy as active grants +1 full level (up to Level 51), flipping Master League Fast Move breakpoints and mirror CMP ties. Power buddies to Level 31+ first to hit the ~75–80% walking Candy XL cap.',
    ja: '最高の相棒を相棒に設定するとPL+1（最大PL51）のCPブーストが発動し、マスターリーグのブレイクポイントやCMP同発で有利に。歩行アメXL狙いはPL31以上（確率上限約75〜80%）が必須です。',
    ru: 'Активный Best Buddy получает +1 полный уровень (до Lv 51), решая брейкпоинты и CMP-тай в Master League. Для максимального шанса Candy XL (~75–80%) сперва поднимите напарника до 31-го уровня.',
  },
  searchPanelTitle: {
    cs: '3. Vyhledávací řetězce Buddy na 1 kliknutí',
    en: '3. 1-Click Copyable Buddy Search Strings',
    ja: '3. ワンクリックコピー対応・相棒検索コマンド',
    ru: '3. Поисковые строки Buddy в 1 клик',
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
    ja: 'コピー完了！',
    ru: 'Скопировано!',
  },
  speedrunTip: {
    cs: 'Speedrun tip: U 20km legendy počkejte na ~19,5 km a teprve pak aktivujte Excited (nebo Poffin) — okamžitě dostanete 1 Candy a zbude vám 9,5/10 km k dalšímu! Pro platinovou medaili (200 Best Buddies) využijte až 20 denních přepnutí Buddyho.',
    en: 'Speedrun Pro Tip: Walking a 20 km Legendary? Wait until ~19.5 km before triggering Excited (or popping a Poffin) to instantly bank 1 Candy and start at 9.5/10 km toward the next! Rotate up to 20 buddies/day (6 quick hearts each) for the Platinum Best Buddy medal.',
    ja: '最速攻略のコツ：伝説ポケモン（20km）は19.5km時点で大喜び（またはポフィン）にすると即座にアメ1個を獲得でき、残り9.5/10kmから2個目もすぐ入手可能！1日最大20回の相棒交代を活用すればプラチナメダルも効率よく進みます。',
    ru: 'Совет спидраннера: с 20-км легендой дождитесь ~19,5 км и активируйте Excited (или Poffin) — вы сразу получите 1 конфету и окажетесь на 9,5/10 км до следующей! Используйте до 20 смен напарника в день (по 6 быстрых сердец) ради платиновой медали.',
  },
} as const;

function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getMoodStage(ep: number): 'normal' | 'good' | 'great' | 'excited' {
  if (ep >= EXCITED_THRESHOLD) return 'excited';
  if (ep >= 16) return 'great';
  if (ep >= 8) return 'good';
  return 'normal';
}

export function calculateDaysToThreshold(
  currentHearts: number,
  targetHearts: number,
  heartsPerDay: number
): number {
  if (currentHearts >= targetHearts) return 0;
  return Math.ceil((targetHearts - currentHearts) / heartsPerDay);
}

export const BuddyExciteInteractiveWidget: React.FC<BuddyExciteInteractiveWidgetProps> = ({ lang }) => {
  const [ep, setEp] = useState<number>(0);
  const [actionCounts, setActionCounts] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(COOLDOWN_SECONDS);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  const [currentHearts, setCurrentHearts] = useState<number>(0);
  const [paceMode, setPaceMode] = useState<PaceMode>('f2pExcited');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning]);

  const mood = useMemo(() => getMoodStage(ep), [ep]);
  const isExcited = mood === 'excited';
  const epProgressPct = Math.min(100, Math.round((ep / EXCITED_THRESHOLD) * 100));
  const timerProgressPct = Math.round(((COOLDOWN_SECONDS - secondsLeft) / COOLDOWN_SECONDS) * 100);

  const heartsPerDay = PACE_HEARTS_PER_DAY[paceMode];
  const timelineStats = useMemo(() => {
    return {
      good: {
        threshold: BUDDY_HEART_THRESHOLDS.good,
        remaining: Math.max(0, BUDDY_HEART_THRESHOLDS.good - currentHearts),
        days: calculateDaysToThreshold(currentHearts, BUDDY_HEART_THRESHOLDS.good, heartsPerDay),
      },
      great: {
        threshold: BUDDY_HEART_THRESHOLDS.great,
        remaining: Math.max(0, BUDDY_HEART_THRESHOLDS.great - currentHearts),
        days: calculateDaysToThreshold(currentHearts, BUDDY_HEART_THRESHOLDS.great, heartsPerDay),
      },
      ultra: {
        threshold: BUDDY_HEART_THRESHOLDS.ultra,
        remaining: Math.max(0, BUDDY_HEART_THRESHOLDS.ultra - currentHearts),
        days: calculateDaysToThreshold(currentHearts, BUDDY_HEART_THRESHOLDS.ultra, heartsPerDay),
      },
      best: {
        threshold: BUDDY_HEART_THRESHOLDS.best,
        remaining: Math.max(0, BUDDY_HEART_THRESHOLDS.best - currentHearts),
        days: calculateDaysToThreshold(currentHearts, BUDDY_HEART_THRESHOLDS.best, heartsPerDay),
      },
    };
  }, [currentHearts, heartsPerDay]);

  const handleLogAction = (action: EpActionItem) => {
    setEp((prev) => prev + action.ep);
    setActionCounts((prev) => ({
      ...prev,
      [action.id]: (prev[action.id] || 0) + 1,
    }));
  };

  const handleLogF2pCycle = () => {
    setEp((prev) => prev + 8);
    setActionCounts((prev) => ({
      ...prev,
      feed: (prev.feed || 0) + 1,
      play: (prev.play || 0) + 1,
      snapshot: (prev.snapshot || 0) + 1,
      'battle-leader': (prev['battle-leader'] || 0) + 1,
    }));
  };

  const handleResetEp = () => {
    setEp(0);
    setActionCounts({});
  };

  const handleToggleTimer = () => {
    if (secondsLeft === 0) {
      setSecondsLeft(COOLDOWN_SECONDS);
      setTimerRunning(true);
    } else {
      setTimerRunning((prev) => !prev);
    }
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(COOLDOWN_SECONDS);
  };

  const handleHeartsChange = (rawVal: number) => {
    if (Number.isNaN(rawVal)) {
      setCurrentHearts(0);
      return;
    }
    const clamped = Math.max(0, Math.min(BUDDY_HEART_THRESHOLDS.best, Math.round(rawVal)));
    setCurrentHearts(clamped);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2500);
    } catch {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2500);
    }
  };

  return (
    <div className="buddy-excite-widget">
      {/* Hero Banner */}
      <div className="buddy-hero-banner">
        <div className="buddy-hero-copy">
          <div className="buddy-hero-badge">
            <Heart size={15} />
            <span>{UI_TEXT.heroBadge[lang]}</span>
          </div>
          <h2 className="buddy-hero-title">{UI_TEXT.heroTitle[lang]}</h2>
          <p className="buddy-hero-subtitle">{UI_TEXT.heroSubtitle[lang]}</p>
        </div>

        <div className="buddy-hero-highlights">
          <div className="buddy-hero-stat">
            <img src="/images/items/rare-candy.svg" alt="" className="buddy-item-svg" aria-hidden="true" />
            <div>
              <strong>32 EP</strong>
              <span>{lang === 'cs' ? 'Práh Excited' : lang === 'ja' ? '大喜び到達ライン' : lang === 'ru' ? 'Порог Excited' : 'Excited Threshold'}</span>
            </div>
          </div>
          <div className="buddy-hero-stat">
            <img src="/images/items/poke-ball.svg" alt="" className="buddy-item-svg" aria-hidden="true" />
            <div>
              <strong>300 ♥</strong>
              <span>{UI_TEXT.tiers.best[lang]}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: 32-EP Excited Tracker + 30-Min Cooldown Timer */}
      <div className="buddy-main-grid">
        <section className="buddy-card-panel buddy-ep-panel">
          <div className="buddy-panel-header">
            <div className="buddy-panel-title-wrap">
              <Sparkles size={20} className="buddy-icon-accent" />
              <h3>{UI_TEXT.epPanelTitle[lang]}</h3>
            </div>
            <button
              type="button"
              className="buddy-reset-pill"
              onClick={handleResetEp}
              aria-label={UI_TEXT.resetEpBtn[lang]}
              data-testid="ep-reset-btn"
            >
              <RotateCcw size={14} />
              <span>{UI_TEXT.resetEpBtn[lang]}</span>
            </button>
          </div>

          {/* Live EP Meter & Mood Display */}
          <div className={`buddy-ep-meter-box mood-${mood}`} data-testid="buddy-ep-meter">
            <div className="buddy-ep-meter-top">
              <div className="buddy-ep-score-group">
                <span className="buddy-ep-count" data-testid="buddy-ep-value">
                  {ep} / {EXCITED_THRESHOLD} EP
                </span>
                <span className={`buddy-mood-pill mood-pill-${mood}`} data-testid="buddy-mood-stage">
                  {isExcited ? <Flame size={14} /> : <Heart size={14} />}
                  <span>{UI_TEXT.moodStages[mood][lang]}</span>
                </span>
              </div>
              <span className="buddy-ep-pct">{epProgressPct}%</span>
            </div>

            <div className="buddy-ep-bar-track" role="progressbar" aria-valuenow={ep} aria-valuemin={0} aria-valuemax={EXCITED_THRESHOLD}>
              <div
                className={`buddy-ep-bar-fill fill-${mood}`}
                style={{ width: `${epProgressPct}%` }}
              />
            </div>

            <div className="buddy-ep-ticks">
              <span className={ep >= 0 ? 'reached' : ''}>0 {lang === 'ja' ? 'ふつう' : 'Normal'}</span>
              <span className={ep >= 8 ? 'reached' : ''}>8 {lang === 'ja' ? 'ごきげん' : 'Good'}</span>
              <span className={ep >= 16 ? 'reached' : ''}>16 {lang === 'ja' ? 'ルンルン' : 'Great'}</span>
              <span className={isExcited ? 'reached excited-tick' : ''}>32 {lang === 'ja' ? '大喜び!' : 'EXCITED!'}</span>
            </div>

            {isExcited && (
              <div className="buddy-excited-callout" data-testid="buddy-excited-banner">
                <Sparkles size={16} />
                <span>{UI_TEXT.excitedPerksDesc[lang]}</span>
              </div>
            )}
          </div>

          {/* Quick 30-Min F2P Cycle Preset */}
          <div className="buddy-cycle-bar">
            <button
              type="button"
              className="buddy-f2p-cycle-btn"
              onClick={handleLogF2pCycle}
              data-testid="log-f2p-cycle-btn"
            >
              <Zap size={16} />
              <span>{UI_TEXT.logCycleBtn[lang]}</span>
            </button>
            <span className="buddy-cycle-hint">{UI_TEXT.logCycleHint[lang]}</span>
          </div>

          {/* Interactive EP Action Grid */}
          <div className="buddy-actions-grid">
            {EP_ACTIONS.map((action) => {
              const count = actionCounts[action.id] || 0;
              return (
                <button
                  key={action.id}
                  type="button"
                  className={`buddy-action-card ${count > 0 ? 'logged' : ''} ${action.ep === 4 ? 'high-ep' : ''}`}
                  onClick={() => handleLogAction(action)}
                  data-testid={`ep-action-${action.id}`}
                >
                  <div className="buddy-action-top">
                    <span className="buddy-action-icon">{action.icon}</span>
                    <div className="buddy-action-badges">
                      <span className={`buddy-ep-chip ${action.ep === 4 ? 'ep-4' : 'ep-2'}`}>
                        +{action.ep} EP
                      </span>
                      <span className={`buddy-cd-chip ${action.cooldownKey}`}>
                        {UI_TEXT[action.cooldownKey][lang]}
                      </span>
                    </div>
                  </div>
                  <div className="buddy-action-bottom">
                    <span className="buddy-action-label">{action.label[lang]}</span>
                    {count > 0 && <span className="buddy-action-count">×{count}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Built-in 30:00 Cooldown Countdown Timer */}
        <aside className="buddy-card-panel buddy-timer-panel">
          <div className="buddy-panel-header">
            <div className="buddy-panel-title-wrap">
              <Timer size={20} className="buddy-icon-cyan" />
              <h3>{UI_TEXT.timerTitle[lang]}</h3>
            </div>
          </div>

          <div className={`buddy-timer-display ${timerRunning ? 'running' : ''} ${secondsLeft === 0 ? 'finished' : ''}`}>
            <span className="buddy-timer-clock" data-testid="buddy-timer-clock">
              {formatTimer(secondsLeft)}
            </span>
            <div className="buddy-timer-bar-bg">
              <div
                className="buddy-timer-bar-fill"
                style={{ width: `${timerProgressPct}%` }}
              />
            </div>
            {secondsLeft === 0 && (
              <span className="buddy-timer-ready-msg">{UI_TEXT.timerReady[lang]}</span>
            )}
          </div>

          <div className="buddy-timer-controls">
            <button
              type="button"
              className={`buddy-timer-btn primary ${timerRunning ? 'is-running' : ''}`}
              onClick={handleToggleTimer}
              data-testid="timer-toggle-btn"
            >
              {timerRunning ? <Pause size={16} /> : <Play size={16} />}
              <span>{timerRunning ? UI_TEXT.timerPause[lang] : UI_TEXT.timerStart[lang]}</span>
            </button>
            <button
              type="button"
              className="buddy-timer-btn secondary"
              onClick={handleResetTimer}
              data-testid="timer-reset-btn"
            >
              <RotateCcw size={16} />
              <span>{UI_TEXT.timerReset[lang]}</span>
            </button>
          </div>

          <div className="buddy-decay-reminder">
            <AlertTriangle size={16} className="buddy-decay-icon" />
            <span>{UI_TEXT.decayReminder[lang]}</span>
          </div>

          {/* Official Buddy Threshold Quick Legend */}
          <div className="buddy-thresholds-mini">
            <div className="buddy-mini-row">
              <span>{UI_TEXT.tiers.good[lang]}</span>
              <strong>{BUDDY_HEART_THRESHOLDS.good} ♥</strong>
            </div>
            <div className="buddy-mini-row">
              <span>{UI_TEXT.tiers.great[lang]}</span>
              <strong>{BUDDY_HEART_THRESHOLDS.great} ♥</strong>
            </div>
            <div className="buddy-mini-row">
              <span>{UI_TEXT.tiers.ultra[lang]}</span>
              <strong>{BUDDY_HEART_THRESHOLDS.ultra} ♥</strong>
            </div>
            <div className="buddy-mini-row highlight">
              <span>{UI_TEXT.tiers.best[lang]}</span>
              <strong>{BUDDY_HEART_THRESHOLDS.best} ♥</strong>
            </div>
          </div>
        </aside>
      </div>

      {/* Section 2: Best Buddy Timeline Calculator */}
      <section className="buddy-card-panel buddy-calculator-panel">
        <div className="buddy-panel-header">
          <div className="buddy-panel-title-wrap">
            <Award size={20} className="buddy-icon-gold" />
            <h3>{UI_TEXT.calcPanelTitle[lang]}</h3>
          </div>
        </div>

        <div className="buddy-calc-controls">
          <div className="buddy-hearts-input-box">
            <div className="buddy-hearts-header">
              <label htmlFor="buddy-hearts-number-input">{UI_TEXT.currentHeartsLabel[lang]}</label>
              <div className="buddy-hearts-num-wrap">
                <input
                  id="buddy-hearts-number-input"
                  type="number"
                  min={0}
                  max={BUDDY_HEART_THRESHOLDS.best}
                  value={currentHearts}
                  onChange={(e) => handleHeartsChange(parseInt(e.target.value, 10))}
                  className="buddy-hearts-number"
                  data-testid="buddy-hearts-input"
                />
                <span className="buddy-hearts-suffix">/ 300 {UI_TEXT.heartsUnit[lang]}</span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={BUDDY_HEART_THRESHOLDS.best}
              step={1}
              value={currentHearts}
              onChange={(e) => handleHeartsChange(parseInt(e.target.value, 10))}
              className="buddy-hearts-slider"
              aria-label={UI_TEXT.currentHeartsLabel[lang]}
              data-testid="buddy-hearts-slider"
            />

            <div className="buddy-slider-ticks">
              <span>0</span>
              <span>1 ({UI_TEXT.tiers.good[lang]})</span>
              <span>70 ({UI_TEXT.tiers.great[lang]})</span>
              <span>150 ({UI_TEXT.tiers.ultra[lang]})</span>
              <span>300 ({UI_TEXT.tiers.best[lang]})</span>
            </div>
          </div>

          <div className="buddy-pace-box">
            <span className="buddy-pace-label">{UI_TEXT.paceLabel[lang]}</span>
            <div className="buddy-pace-pills" role="group" aria-label={UI_TEXT.paceLabel[lang]}>
              {(['normal', 'f2pExcited', 'poffinMax'] as PaceMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`buddy-pace-pill ${paceMode === mode ? 'selected' : ''}`}
                  onClick={() => setPaceMode(mode)}
                  aria-pressed={paceMode === mode}
                  data-testid={`pace-btn-${mode}`}
                >
                  {UI_TEXT.paceModes[mode][lang]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Official Milestones Cards */}
        <div className="buddy-milestones-grid">
          {(['great', 'ultra', 'best'] as const).map((tierKey) => {
            const stat = timelineStats[tierKey];
            const isUnlocked = stat.remaining === 0;
            return (
              <div
                key={tierKey}
                className={`buddy-milestone-card tier-${tierKey} ${isUnlocked ? 'unlocked' : ''}`}
                data-testid={`milestone-${tierKey}`}
              >
                <div className="buddy-milestone-top">
                  <span className="buddy-milestone-name">{UI_TEXT.tiers[tierKey][lang]}</span>
                  <span className="buddy-milestone-req">{stat.threshold} ♥</span>
                </div>
                <div className="buddy-milestone-days" data-testid={`days-${tierKey}`}>
                  {isUnlocked ? (
                    <span className="buddy-unlocked-text">{UI_TEXT.unlockedLabel[lang]}</span>
                  ) : (
                    <>
                      <strong>{stat.days}</strong>
                      <span>{UI_TEXT.daysLeftLabel[lang]}</span>
                    </>
                  )}
                </div>
                <div className="buddy-milestone-sub">
                  {!isUnlocked && (
                    <span className="buddy-remaining-hearts">
                      {stat.remaining} ♥ {UI_TEXT.heartsRemainingLabel[lang]}
                    </span>
                  )}
                  <span className="buddy-milestone-perk">{UI_TEXT.tierPerks[tierKey][lang]}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Level 51 CP Boost Callout */}
        <div className="buddy-lv51-callout">
          <div className="buddy-lv51-text">
            <div className="buddy-lv51-badge">
              <Trophy size={15} />
              <span>+1 LEVEL → LV 51 CP BOOST</span>
            </div>
            <h4>{UI_TEXT.lv51Title[lang]}</h4>
            <p>{UI_TEXT.lv51Desc[lang]}</p>
          </div>
          <div className="buddy-lv51-sprites">
            {LEVEL_51_CANDIDATES.map((pkm) => (
              <div key={pkm} className="buddy-lv51-chip">
                <img
                  src={getPokemonIconUrl(pkm)}
                  alt={getPokemonName(pkm, lang)}
                  className="buddy-lv51-avatar"
                  onError={(e) => handlePokemonImageError(e.currentTarget, pkm)}
                  loading="lazy"
                />
                <span>{getPokemonName(pkm, lang)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: 1-Click Copyable Buddy Search Strings */}
      <section className="buddy-card-panel buddy-search-panel">
        <div className="buddy-panel-header">
          <div className="buddy-panel-title-wrap">
            <Search size={20} className="buddy-icon-accent" />
            <h3>{UI_TEXT.searchPanelTitle[lang]}</h3>
          </div>
        </div>

        <div className="buddy-search-grid">
          {COPY_STRINGS.map((item) => {
            const isCopied = copiedKey === item.key;
            return (
              <div key={item.key} className="buddy-search-card">
                <div className="buddy-search-meta">
                  <div className="buddy-search-code-row">
                    <code className="buddy-search-code">{item.query}</code>
                    <span className="buddy-search-title">{item.title[lang]}</span>
                  </div>
                  <p className="buddy-search-desc">{item.desc[lang]}</p>
                </div>
                <button
                  type="button"
                  className={`buddy-copy-btn ${isCopied ? 'copied' : ''}`}
                  onClick={() => handleCopy(item.query, item.key)}
                  data-testid={`copy-btn-${item.key}`}
                >
                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{isCopied ? UI_TEXT.copiedBtn[lang] : UI_TEXT.copyBtn[lang]}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: Bottom Speedrun Strategy Strip */}
      <div className="buddy-milestone-tip-strip milestone-tip-strip">
        <Zap size={16} className="buddy-tip-strip-icon tip-strip-icon" />
        <p className="buddy-tip-strip-text tip-strip-text">{UI_TEXT.speedrunTip[lang]}</p>
      </div>
    </div>
  );
};
