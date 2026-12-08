'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { Language } from '../data/translations';
import {
  Compass,
  Sparkles,
  Calendar,
  CheckCircle2,
  Circle,
  RotateCcw,
  Zap,
  Shield,
  TrendingUp,
  Gift,
  Footprints,
  Heart,
  Flame,
  Plus,
  Minus,
  Clock,
  Check,
  Navigation,
} from 'lucide-react';
import {
  getPokemonIconUrl,
  getOfficialArtworkUrl,
  handlePokemonImageError,
} from '../utils/imageResolver';
import './ZygardeRoutesInteractiveWidget.css';

export interface ZygardeRoutesInteractiveWidgetProps {
  lang: Language;
}

export const ZYGARDE_STORAGE_KEY = 'pogo_zygarde_cells_v1';
export const ZYGARDE_MAX_CELLS = 250;
export const ZYGARDE_FORM_50_CELLS = 50;
export const ZYGARDE_DAILY_CELL_CAP = 3;
export const MIN_UNIQUE_ROUTES_PER_DAY = 1;
export const MAX_UNIQUE_ROUTES_PER_DAY = 6;

export type DailyChecklistKey = 'mateo' | 'pause70m' | 'streak7d' | 'buddyEp';

export type DailyChecklistState = Record<DailyChecklistKey, boolean>;

const DEFAULT_CHECKLIST: DailyChecklistState = {
  mateo: false,
  pause70m: false,
  streak7d: false,
  buddyEp: false,
};

export function clampZygardeCells(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(ZYGARDE_MAX_CELLS, Math.round(value)));
}

export function clampUniqueRoutes(value: number): number {
  if (!Number.isFinite(value)) return 3;
  return Math.max(MIN_UNIQUE_ROUTES_PER_DAY, Math.min(MAX_UNIQUE_ROUTES_PER_DAY, Math.round(value)));
}

/**
 * Estimates expected daily Zygarde Cells from walking N unique routes per day
 * (1st completion per unique route only; ~68% sparkle spawn chance yielding 1-2 cells,
 * strictly capped at 3.0 cells/day).
 */
export function estimateExpectedDailyCells(uniqueRoutesPerDay: number): number {
  const routes = clampUniqueRoutes(uniqueRoutesPerDay);
  // Per unique route distribution: 32% -> 0 cells, 58% -> 1 cell, 10% -> 2 cells (68% spawn rate)
  let dist = [1, 0, 0, 0];
  for (let r = 0; r < routes; r++) {
    const next = [0, 0, 0, 0];
    for (let current = 0; current <= ZYGARDE_DAILY_CELL_CAP; current++) {
      const prob = dist[current];
      if (prob === 0) continue;
      next[current] += prob * 0.32;
      next[Math.min(ZYGARDE_DAILY_CELL_CAP, current + 1)] += prob * 0.58;
      next[Math.min(ZYGARDE_DAILY_CELL_CAP, current + 2)] += prob * 0.10;
    }
    dist = next;
  }
  const expected = dist[1] * 1 + dist[2] * 2 + dist[3] * 3;
  return Math.min(ZYGARDE_DAILY_CELL_CAP, Math.round(expected * 100) / 100);
}

export interface ZygardeEtaSummary {
  avgCellsPerDay: number;
  remainingTo50: number;
  remainingToComplete: number;
  daysTo50: number;
  daysToComplete: number;
  estimatedCompleteDate: Date;
}

export function calculateZygardeEta(
  currentCells: number,
  uniqueRoutesPerDay: number,
  referenceDate: Date = new Date()
): ZygardeEtaSummary {
  const safeCells = clampZygardeCells(currentCells);
  const avgCellsPerDay = estimateExpectedDailyCells(uniqueRoutesPerDay);
  const remainingTo50 = Math.max(0, ZYGARDE_FORM_50_CELLS - safeCells);
  const remainingToComplete = Math.max(0, ZYGARDE_MAX_CELLS - safeCells);
  const daysTo50 = remainingTo50 === 0 ? 0 : Math.ceil(remainingTo50 / avgCellsPerDay);
  const daysToComplete = remainingToComplete === 0 ? 0 : Math.ceil(remainingToComplete / avgCellsPerDay);

  const estimatedCompleteDate = new Date(referenceDate.getTime());
  estimatedCompleteDate.setHours(12, 0, 0, 0);
  estimatedCompleteDate.setDate(estimatedCompleteDate.getDate() + daysToComplete);

  return {
    avgCellsPerDay,
    remainingTo50,
    remainingToComplete,
    daysTo50,
    daysToComplete,
    estimatedCompleteDate,
  };
}

const LOCALE_MAP: Record<Language, string> = {
  cs: 'cs-CZ',
  en: 'en-US',
  ja: 'ja-JP',
  ru: 'ru-RU',
};

interface WidgetCopy {
  badge: string;
  heroTitle: string;
  heroSubtitle: string;
  currentFormLabel: string;
  cellsCollectedLabel: string;
  trackerTitle: string;
  trackerHint: string;
  dailyCapTag: string;
  resetCells: string;
  cellsSliderLabel: string;
  cellsInputLabel: string;
  cellsUnit: string;
  milestone10Title: string;
  milestone10Sub: string;
  milestone50Title: string;
  milestone50Sub: string;
  milestoneCompleteTitle: string;
  milestoneCompleteSub: string;
  statusUnlocked: string;
  statusActive: string;
  statusLocked: string;
  cellsRemaining: (count: number) => string;
  etaTitle: string;
  etaSubtitle: string;
  uniqueRoutesLabel: string;
  routesPerDayValue: (count: number) => string;
  capRuleNote: string;
  avgCellsLabel: string;
  avgCellsSub: string;
  daysTo50Label: string;
  daysToCompleteLabel: string;
  etaDateLabel: string;
  daysValue: (days: number) => string;
  unlockedNow: string;
  completedNow: string;
  checklistTitle: string;
  checklistSubtitle: string;
  checklistProgress: (done: number, total: number) => string;
  checklistReset: string;
  checklistItems: Record<
    DailyChecklistKey,
    {
      title: string;
      desc: string;
      tag: string;
    }
  >;
  speedrunLabel: string;
  speedrunTip: string;
}

const COPY: Record<Language, WidgetCopy> = {
  cs: {
    badge: 'ZYGARDE & ROUTES KOMPANION',
    heroTitle: 'Tracker Zygarde Buněk (0–250) & Plánovač Denních Tras',
    heroSubtitle:
      'Sledujte postup k 50% a Complete Forme, spočítejte reálné datum dokončení při denním limitu 3 buněk a odškrtávejte denní Route bonusy.',
    currentFormLabel: 'Aktuální forma',
    cellsCollectedLabel: 'Nasbírané buňky',
    trackerTitle: 'Evoluce Zygarda & Sledování 250 Buněk',
    trackerHint: 'Postup se automaticky ukládá v prohlížeči. Denní limit z Tras jsou 3 buňky.',
    dailyCapTag: 'denní limit',
    resetCells: 'Reset',
    cellsSliderLabel: 'Posuvník počtu Zygarde buněk',
    cellsInputLabel: 'Přesný počet buněk',
    cellsUnit: 'buněk',
    milestone10Title: '10% Form',
    milestone10Sub: 'Výchozí forma (0 buněk)',
    milestone50Title: '50% Form',
    milestone50Sub: '50 buněk • Ultra / Master základ',
    milestoneCompleteTitle: 'Complete Forme',
    milestoneCompleteSub: '250 buněk (50 + 200) • Master League S-Tier Tank!',
    statusUnlocked: 'Odemčeno',
    statusActive: 'Aktivní',
    statusLocked: 'Zamčeno',
    cellsRemaining: (count) => `Zbývá ${count} buněk`,
    etaTitle: 'Denní Limit Tras & Plánovač Dokončení (ETA)',
    etaSubtitle:
      'Zygarde buňka se může objevit pouze při 1. dokončení každé unikátní Trasy za den (šance ~68 %, 1–2 buňky, strop 3,0/den).',
    uniqueRoutesLabel: 'Unikátních Tras denně:',
    routesPerDayValue: (count) => `${count} ${count === 1 ? 'Trasa' : count <= 4 ? 'Trasy' : 'Tras'} / den`,
    capRuleNote:
      'Pravidlo 1. průchodu: Opakování stejné Trasy tentýž den buňku nedá. Pro spolehlivé dosažení limitu 3 buněk/den choďte 4–5 různých Tras.',
    avgCellsLabel: 'Odhad buněk / den',
    avgCellsSub: 'max 3,00 / den',
    daysTo50Label: 'Dnů do 50% Form',
    daysToCompleteLabel: 'Dnů do Complete Forme',
    etaDateLabel: 'Odhadované datum dokončení',
    daysValue: (days) => `${days} dní`,
    unlockedNow: 'Odemčeno!',
    completedNow: 'Hotovo!',
    checklistTitle: 'Denní Route Checklist',
    checklistSubtitle: 'Odškrtněte klíčové denní bonusy a resetujte každý den po půlnoci.',
    checklistProgress: (done, total) => `${done} / ${total} splněno`,
    checklistReset: 'Resetovat den',
    checklistItems: {
      mateo: {
        title: 'Mateo Gift Exchange',
        desc: 'Vyměňte dárek na konci 1. Trasy dne pro vzdálené Vivillon pohlednice a 7 km vejce.',
        tag: '1. Trasa dne',
      },
      pause70m: {
        title: 'Pauza ~70 m před cílem Trasy',
        desc: 'Zastavte 60–100 m před koncem a počkejte na zelený záblesk Zygarde buňky před dokončením.',
        tag: 'Spawn trik',
      },
      streak7d: {
        title: '7denní Route Streak Bonus',
        desc: 'Dokončete alespoň 1 Trasu denně pro velký 7denní bonus XP, Stardustu a předmětů.',
        tag: 'Extra XP & Dust',
      },
      buddyEp: {
        title: 'Buddy Excited Synergie',
        desc: 'Každá dokončená Trasa přidává +4 EP k náladě Buddyho — rychlejší cesta k poloviční vzdálenosti!',
        tag: '+4 EP / Trasa',
      },
    },
    speedrunLabel: 'SPEEDRUN STRATEGIE',
    speedrunTip:
      'Vytvořte si okruh 4–5 krátkých unikátních Tras (~500 m) v okolí. Na 1. Trase vyměňte dárek s Mateem, u každé zastavte ~70 m před cílem (případně 1× restartujte hru, pokud buňka neproblikne) a současně sbírejte +4 EP pro Excited Buddyho!',
  },
  en: {
    badge: 'ZYGARDE & ROUTES COMPANION',
    heroTitle: 'Zygarde Cell Tracker (0–250) & Daily Route ETA Planner',
    heroSubtitle:
      'Track your evolution toward 50% and Complete Forme, estimate your completion date under the 3 Cells/day cap, and check off daily Route perks.',
    currentFormLabel: 'Current Form',
    cellsCollectedLabel: 'Cells Collected',
    trackerTitle: 'Zygarde 250-Cell Form Evolution Tracker',
    trackerHint: 'Progress saves automatically in your browser. Strict daily cap is 3 Cells/day from Routes.',
    dailyCapTag: 'daily cap',
    resetCells: 'Reset',
    cellsSliderLabel: 'Zygarde cell count slider',
    cellsInputLabel: 'Exact cell count',
    cellsUnit: 'cells',
    milestone10Title: '10% Form',
    milestone10Sub: 'Starting Form (0 cells)',
    milestone50Title: '50% Form',
    milestone50Sub: '50 cells required • Core Upgrade',
    milestoneCompleteTitle: 'Complete Forme',
    milestoneCompleteSub: '250 total cells (50 + 200) • Master League S-Tier Tank!',
    statusUnlocked: 'Unlocked',
    statusActive: 'Active',
    statusLocked: 'Locked',
    cellsRemaining: (count) => `${count} cells left`,
    etaTitle: 'Daily Route Cap & ETA Planner',
    etaSubtitle:
      'Only the 1st completion of each unique Route per day can spawn a Cell (~68% chance, 1–2 cells per sparkle, strict 3.0/day cap).',
    uniqueRoutesLabel: 'Unique Routes Walked / Day:',
    routesPerDayValue: (count) => `${count} ${count === 1 ? 'Route' : 'Routes'} / day`,
    capRuleNote:
      '1st-Completion Rule: Re-walking the same Route on the same day cannot spawn another Cell. Walking 4–5 unique Routes/day reliably approaches the 3-Cell daily cap.',
    avgCellsLabel: 'Est. Avg Cells / Day',
    avgCellsSub: 'capped at 3.00/day',
    daysTo50Label: 'Days to 50% Form',
    daysToCompleteLabel: 'Days to Complete Forme',
    etaDateLabel: 'Est. Completion Date',
    daysValue: (days) => `${days}d`,
    unlockedNow: 'Unlocked!',
    completedNow: 'Complete!',
    checklistTitle: 'Interactive Daily Route Checklist',
    checklistSubtitle: 'Toggle your daily Route bonuses as you walk and reset fresh each day.',
    checklistProgress: (done, total) => `${done} / ${total} done`,
    checklistReset: 'Reset Daily',
    checklistItems: {
      mateo: {
        title: 'Mateo Gift Exchange',
        desc: '1st Route/day exchange for distant Vivillon postcards & a special 7 km Egg.',
        tag: '1st Route/day',
      },
      pause70m: {
        title: 'Pause ~70m Before Endpoint',
        desc: 'Slow down ~70m before finishing the Route to spot and tap the green Cell sparkle.',
        tag: 'Cell Sparkle',
      },
      streak7d: {
        title: '7-Day Route Streak Bonus',
        desc: 'Complete at least 1 Route daily to secure the big 7-day XP & Stardust streak payout.',
        tag: 'Extra XP & Dust',
      },
      buddyEp: {
        title: 'Buddy Excited Synergy',
        desc: 'Every completed Route grants +4 Emotion Points (EP) toward an Excited Buddy!',
        tag: '+4 EP / Route',
      },
    },
    speedrunLabel: 'SPEEDRUN STRATEGY',
    speedrunTip:
      'Chain 4–5 short (~500m) unique Routes back-to-back near home or parks. Claim Mateo on Route #1, pause ~70m before each endpoint to catch Cell sparkles before completing, and farm +4 Buddy EP per Route to reach Excited mood with zero Poffins!',
  },
  ja: {
    badge: 'ジガルデ＆ルート攻略トラッカー',
    heroTitle: 'ジガルデ・セル進捗（0〜250）＆ルート完了予測プランナー',
    heroSubtitle:
      '50%フォルム・パーフェクトフォルムへの進化進捗を記録し、1日上限3個ルールに基づく完成予定日と日課ボーナスを管理できます。',
    currentFormLabel: '現在のフォルム',
    cellsCollectedLabel: '獲得セル数',
    trackerTitle: 'ジガルデ250セル フォルムチェンジ進捗トラッカー',
    trackerHint: '進捗はブラウザに自動保存されます。ルートで獲得できるセルは1日最大3個までです。',
    dailyCapTag: '1日上限',
    resetCells: 'リセット',
    cellsSliderLabel: 'ジガルデ・セル数スライダー',
    cellsInputLabel: 'セル数を直接入力',
    cellsUnit: 'セル',
    milestone10Title: '10%フォルム',
    milestone10Sub: '初期フォルム（0セル）',
    milestone50Title: '50%フォルム',
    milestone50Sub: '必要セル50個 • 中間フォルム解放',
    milestoneCompleteTitle: 'パーフェクトフォルム',
    milestoneCompleteSub: '累計250セル（50+200）• マスターリーグSティア耐久！',
    statusUnlocked: '解放済み',
    statusActive: '現在',
    statusLocked: '未解放',
    cellsRemaining: (count) => `残り ${count} セル`,
    etaTitle: '1日ルート上限＆完成予定日（ETA）プランナー',
    etaSubtitle:
      '各ユニークルートの当日1回目の踏破のみセルが出現可能（出現率約68%、1〜2個、1日上限3.0個）。',
    uniqueRoutesLabel: '1日に歩くユニークルート数:',
    routesPerDayValue: (count) => `1日 ${count} ルート`,
    capRuleNote:
      '初回限定ルール：同じ日に同じルートを再踏破してもセルは出現しません。毎日4〜5本の別ルートを歩くと1日上限の3個に安定して近づけます。',
    avgCellsLabel: '1日平均セル期待値',
    avgCellsSub: '上限 3.00個/日',
    daysTo50Label: '50%フォルムまで',
    daysToCompleteLabel: 'パーフェクトまで',
    etaDateLabel: '完成予定日',
    daysValue: (days) => `約${days}日`,
    unlockedNow: '解放済み！',
    completedNow: '完成済み！',
    checklistTitle: 'デイリールート・チェックリスト',
    checklistSubtitle: '毎日のルート日課をタップして記録し、日付変更でリセットできます。',
    checklistProgress: (done, total) => `${done} / ${total} 完了`,
    checklistReset: '日課リセット',
    checklistItems: {
      mateo: {
        title: 'マテオのギフト交換',
        desc: '当日1本目のルート終点で海外ビビヨン用ポストカード＆7kmタマゴを交換。',
        tag: '1日1回',
      },
      pause70m: {
        title: 'ゴール約70m手前で一時停止',
        desc: 'ルート終了の約70m手前で数秒待機し、緑色に光るセルを確実にタップ回収。',
        tag: 'セル回収テク',
      },
      streak7d: {
        title: '7日連続ルートボーナス',
        desc: '毎日1本以上ルートを完走して、7日目の追加XP＆ほしのすなボーナスを獲得。',
        tag: 'XP＆すな増量',
      },
      buddyEp: {
        title: '相棒大喜びシナジー',
        desc: 'ルート1本完走ごとに相棒の感情ポイント（EP）が+4上昇し、大喜び化が加速！',
        tag: '+4 EP / ルート',
      },
    },
    speedrunLabel: '最速周回テクニック',
    speedrunTip:
      '自宅や公園周辺にある500m前後の短い別ルートを4〜5本つなげて周回するのが最速。1本目でマテオ交換を済ませ、各ゴール約70m手前で立ち止まってセルを確認しつつ、ルート毎の+4 EPでポフィン無し大喜び相棒を同時育成しましょう！',
  },
  ru: {
    badge: 'ТРЕКЕР ЗИГАРДА И МАРШРУТОВ',
    heroTitle: 'Трекер Клеток Зигарда (0–250) и Планировщик Маршрутов',
    heroSubtitle:
      'Отслеживайте прогресс до 50% и Complete Forme, рассчитывайте дату завершения с лимитом 3 клетки/день и отмечайте ежедневные бонусы.',
    currentFormLabel: 'Текущая форма',
    cellsCollectedLabel: 'Собрано клеток',
    trackerTitle: 'Эволюция Форм Зигарда и Прогресс (250 Клеток)',
    trackerHint: 'Прогресс сохраняется в браузере. Строгий лимит с Маршрутов — 3 клетки в день.',
    dailyCapTag: 'лимит/день',
    resetCells: 'Сброс',
    cellsSliderLabel: 'Ползунок количества клеток Зигарда',
    cellsInputLabel: 'Точное число клеток',
    cellsUnit: 'клеток',
    milestone10Title: '10% Form',
    milestone10Sub: 'Стартовая форма (0 клеток)',
    milestone50Title: '50% Form',
    milestone50Sub: 'Нужно 50 клеток • Промежуточная форма',
    milestoneCompleteTitle: 'Complete Forme',
    milestoneCompleteSub: '250 клеток (50 + 200) • S-Tier танк Master League!',
    statusUnlocked: 'Открыто',
    statusActive: 'Активно',
    statusLocked: 'Закрыто',
    cellsRemaining: (count) => `Осталось ${count} кл.`,
    etaTitle: 'Дневной Лимит Маршрутов и Расчёт Сроков (ETA)',
    etaSubtitle:
      'Клетка может появиться только при 1-м прохождении каждого уникального Маршрута за день (шанс ~68%, 1–2 клетки, лимит 3,0/день).',
    uniqueRoutesLabel: 'Уникальных Маршрутов в день:',
    routesPerDayValue: (count) => `${count} ${count === 1 ? 'маршрут' : count <= 4 ? 'маршрута' : 'маршрутов'} / день`,
    capRuleNote:
      'Правило 1-го прохождения: повторный проход того же Маршрута в тот же день не даст клетку. Проходите 4–5 разных Маршрутов, чтобы стабильно приближаться к лимиту 3/день.',
    avgCellsLabel: 'Среднее клеток / день',
    avgCellsSub: 'лимит 3,00 / день',
    daysTo50Label: 'Дней до 50% Form',
    daysToCompleteLabel: 'Дней до Complete Forme',
    etaDateLabel: 'Примерная дата завершения',
    daysValue: (days) => `${days} дн.`,
    unlockedNow: 'Открыто!',
    completedNow: 'Готово!',
    checklistTitle: 'Ежедневный Чек-лист Маршрутов',
    checklistSubtitle: 'Отмечайте ежедневные бонусы Маршрутов и сбрасывайте чек-лист каждый день.',
    checklistProgress: (done, total) => `Выполнено ${done} / ${total}`,
    checklistReset: 'Сбросить день',
    checklistItems: {
      mateo: {
        title: 'Обмен подарками с Матео',
        desc: 'На 1-м Маршруте дня обменяйте подарок для редких открыток Vivillon и яйца 7 км.',
        tag: '1-й маршрут/день',
      },
      pause70m: {
        title: 'Пауза за ~70 м до финиша',
        desc: 'Притормозите за ~70 м до конца Маршрута, чтобы заметить и собрать зелёную искру клетки.',
        tag: 'Спавн клетки',
      },
      streak7d: {
        title: '7-дневная серия Маршрутов',
        desc: 'Проходите минимум 1 Маршрут в день ради крупного бонуса XP и Звёздной пыли на 7-й день.',
        tag: 'Бонус XP и Пыли',
      },
      buddyEp: {
        title: 'Синергия Excited Buddy',
        desc: 'Каждый завершённый Маршрут даёт +4 EP к настроению Бадди (вдвое короче дистанция конфет!).',
        tag: '+4 EP / Маршрут',
      },
    },
    speedrunLabel: 'СТРАТЕГИЯ СПИДРАНА',
    speedrunTip:
      'Свяжите 4–5 коротких (~500 м) уникальных Маршрутов в один круг. На 1-м обменяйтесь с Матео, перед финишем каждого делайте паузу за ~70 м для спавна клетки и копите +4 EP за Маршрут для быстрого Excited Buddy без Поффинов!',
  },
};

const CHECKLIST_KEYS: DailyChecklistKey[] = ['mateo', 'pause70m', 'streak7d', 'buddyEp'];

export const ZygardeRoutesInteractiveWidget: React.FC<ZygardeRoutesInteractiveWidgetProps> = ({
  lang,
}) => {
  const t = COPY[lang] || COPY.en;
  const [cells, setCells] = useState<number>(0);
  const [routesPerDay, setRoutesPerDay] = useState<number>(3);
  const [checklist, setChecklist] = useState<DailyChecklistState>(DEFAULT_CHECKLIST);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  // SSR-safe hydration from localStorage
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(ZYGARDE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed === 'number' && Number.isFinite(parsed)) {
            setCells(clampZygardeCells(parsed));
          } else if (parsed && typeof parsed === 'object') {
            if (typeof parsed.cells === 'number' && Number.isFinite(parsed.cells)) {
              setCells(clampZygardeCells(parsed.cells));
            }
            if (typeof parsed.routesPerDay === 'number' && Number.isFinite(parsed.routesPerDay)) {
              setRoutesPerDay(clampUniqueRoutes(parsed.routesPerDay));
            }
            if (parsed.checklist && typeof parsed.checklist === 'object') {
              setChecklist({
                mateo: Boolean(parsed.checklist.mateo),
                pause70m: Boolean(parsed.checklist.pause70m),
                streak7d: Boolean(parsed.checklist.streak7d),
                buddyEp: Boolean(parsed.checklist.buddyEp),
              });
            }
          }
        }
      }
    } catch {
      // Ignore storage access or malformed JSON errors
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Persist after hydration
  useEffect(() => {
    if (!isHydrated) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          ZYGARDE_STORAGE_KEY,
          JSON.stringify({ cells, routesPerDay, checklist })
        );
      }
    } catch {
      // Ignore quota / privacy mode errors
    }
  }, [cells, routesPerDay, checklist, isHydrated]);

  const adjustCells = (delta: number) => {
    setCells((prev) => clampZygardeCells(prev + delta));
  };

  const handleCellInputChange = (rawVal: string) => {
    if (rawVal.trim() === '') {
      setCells(0);
      return;
    }
    const parsed = parseInt(rawVal, 10);
    if (!Number.isNaN(parsed)) {
      setCells(clampZygardeCells(parsed));
    }
  };

  const toggleChecklistItem = (key: DailyChecklistKey) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetDailyChecklist = () => {
    setChecklist(DEFAULT_CHECKLIST);
  };

  const eta = useMemo(
    () => calculateZygardeEta(cells, routesPerDay),
    [cells, routesPerDay]
  );

  const formattedEtaDate = useMemo(() => {
    if (eta.daysToComplete === 0) return t.completedNow;
    try {
      return new Intl.DateTimeFormat(LOCALE_MAP[lang] || 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(eta.estimatedCompleteDate);
    } catch {
      return eta.estimatedCompleteDate.toISOString().slice(0, 10);
    }
  }, [eta.daysToComplete, eta.estimatedCompleteDate, lang, t.completedNow]);

  const form50Unlocked = cells >= ZYGARDE_FORM_50_CELLS;
  const completeUnlocked = cells >= ZYGARDE_MAX_CELLS;
  const form50Percent = Math.min(100, Math.round((cells / ZYGARDE_FORM_50_CELLS) * 100));
  const completePercent = Math.min(100, Math.round((cells / ZYGARDE_MAX_CELLS) * 100));

  const currentFormName = completeUnlocked
    ? t.milestoneCompleteTitle
    : form50Unlocked
      ? t.milestone50Title
      : t.milestone10Title;

  const checklistCompletedCount = CHECKLIST_KEYS.filter((k) => checklist[k]).length;

  const handleFormImageError = (e: React.SyntheticEvent<HTMLImageElement>, isBaseForm: boolean) => {
    const img = e.currentTarget;
    if (!isBaseForm && !img.getAttribute('data-fb-zygarde-base')) {
      img.setAttribute('data-fb-zygarde-base', 'true');
      img.src = getPokemonIconUrl('Zygarde');
      return;
    }
    handlePokemonImageError(img, 'Zygarde');
  };

  const milestones = [
    {
      id: 'form-10',
      title: t.milestone10Title,
      subtitle: t.milestone10Sub,
      requiredCells: 0,
      unlocked: true,
      isCurrent: !form50Unlocked,
      percent: 100,
      remaining: 0,
      artworkUrl: getOfficialArtworkUrl(10118, false),
      isBaseForm: false,
      alt: 'Zygarde 10% Form',
    },
    {
      id: 'form-50',
      title: t.milestone50Title,
      subtitle: t.milestone50Sub,
      requiredCells: ZYGARDE_FORM_50_CELLS,
      unlocked: form50Unlocked,
      isCurrent: form50Unlocked && !completeUnlocked,
      percent: form50Percent,
      remaining: eta.remainingTo50,
      artworkUrl: getPokemonIconUrl('Zygarde'),
      isBaseForm: true,
      alt: 'Zygarde 50% Form',
    },
    {
      id: 'form-complete',
      title: t.milestoneCompleteTitle,
      subtitle: t.milestoneCompleteSub,
      requiredCells: ZYGARDE_MAX_CELLS,
      unlocked: completeUnlocked,
      isCurrent: completeUnlocked,
      percent: completePercent,
      remaining: eta.remainingToComplete,
      artworkUrl: getOfficialArtworkUrl(10120, false),
      isBaseForm: false,
      alt: 'Zygarde Complete Forme',
    },
  ];

  const checklistIcons: Record<DailyChecklistKey, React.ReactNode> = {
    mateo: <Gift size={18} />,
    pause70m: <Navigation size={18} />,
    streak7d: <Flame size={18} />,
    buddyEp: <Heart size={18} />,
  };

  return (
    <section className="zygarde-routes-widget" aria-label={t.heroTitle}>
      {/* Hero Header */}
      <div className="zrw-hero-header">
        <div className="zrw-hero-top">
          <div className="zrw-hero-copy">
            <div className="zrw-badge-pill">
              <Compass size={15} />
              <span>{t.badge}</span>
            </div>
            <h2>{t.heroTitle}</h2>
            <p>{t.heroSubtitle}</p>
          </div>

          <div className="zrw-hero-summary-pills">
            <div className="zrw-summary-pill">
              <span className="zrw-summary-label">{t.currentFormLabel}</span>
              <strong className="zrw-summary-val emerald" data-testid="zygarde-current-form">
                {currentFormName}
              </strong>
            </div>
            <div className="zrw-summary-pill">
              <span className="zrw-summary-label">{t.cellsCollectedLabel}</span>
              <strong className="zrw-summary-val" data-testid="zygarde-cells-total">
                {cells} / {ZYGARDE_MAX_CELLS}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Interactive Zygarde 250-Cell Form Evolution & Progress Tracker */}
      <div className="zrw-card-panel">
        <div className="zrw-panel-header">
          <div className="zrw-panel-title">
            <Sparkles size={20} className="zrw-emerald-icon" />
            <h3>{t.trackerTitle}</h3>
          </div>
          <span className="zrw-progress-chip">{completePercent}%</span>
        </div>
        <p className="zrw-panel-hint">{t.trackerHint}</p>

        {/* Master 0-250 Progress Bar with 50-cell marker */}
        <div className="zrw-master-progress-wrap">
          <div
            className="zrw-master-progress-track"
            role="progressbar"
            aria-valuenow={cells}
            aria-valuemin={0}
            aria-valuemax={ZYGARDE_MAX_CELLS}
            aria-label={t.cellsCollectedLabel}
          >
            <div
              className="zrw-master-progress-fill"
              style={{ width: `${completePercent}%` }}
            />
            <span className="zrw-milestone-marker" style={{ left: '20%' }} title="50% Form (50)" />
          </div>
          <div className="zrw-master-scale">
            <span>0 (10%)</span>
            <span className="zrw-scale-50">50 (50%)</span>
            <span>250 (Complete)</span>
          </div>
        </div>

        {/* Quick Action Buttons + Slider / Direct Input */}
        <div className="zrw-controls-grid">
          <div className="zrw-quick-actions" role="group" aria-label={t.trackerTitle}>
            <button
              type="button"
              className="zrw-pill-btn zrw-btn-step"
              onClick={() => adjustCells(-1)}
              disabled={cells <= 0}
              aria-label="-1"
            >
              <Minus size={14} />
              <span>-1</span>
            </button>
            <button
              type="button"
              className="zrw-pill-btn zrw-btn-add"
              onClick={() => adjustCells(1)}
              disabled={cells >= ZYGARDE_MAX_CELLS}
              aria-label="+1"
            >
              <Plus size={14} />
              <span>+1</span>
            </button>
            <button
              type="button"
              className="zrw-pill-btn zrw-btn-add"
              onClick={() => adjustCells(2)}
              disabled={cells >= ZYGARDE_MAX_CELLS}
              aria-label="+2"
            >
              <Plus size={14} />
              <span>+2</span>
            </button>
            <button
              type="button"
              className="zrw-pill-btn zrw-btn-cap"
              onClick={() => adjustCells(3)}
              disabled={cells >= ZYGARDE_MAX_CELLS}
              aria-label={`+3 (${t.dailyCapTag})`}
            >
              <Sparkles size={14} />
              <span>+3</span>
              <small>{t.dailyCapTag}</small>
            </button>
            <button
              type="button"
              className="zrw-pill-btn zrw-btn-reset"
              onClick={() => setCells(0)}
              disabled={cells === 0}
            >
              <RotateCcw size={14} />
              <span>{t.resetCells}</span>
            </button>
          </div>

          <div className="zrw-slider-input-box">
            <input
              type="range"
              min={0}
              max={ZYGARDE_MAX_CELLS}
              step={1}
              value={cells}
              onChange={(e) => setCells(clampZygardeCells(parseInt(e.target.value, 10)))}
              aria-label={t.cellsSliderLabel}
              className="zrw-range-slider"
            />
            <div className="zrw-number-input-wrap">
              <input
                type="number"
                min={0}
                max={ZYGARDE_MAX_CELLS}
                value={cells}
                onChange={(e) => handleCellInputChange(e.target.value)}
                aria-label={t.cellsInputLabel}
                className="zrw-number-input"
              />
              <span className="zrw-number-suffix">/ {ZYGARDE_MAX_CELLS} {t.cellsUnit}</span>
            </div>
          </div>
        </div>

        {/* 3-Stage Form Evolution Milestone Strip */}
        <div className="zrw-milestones-grid">
          {milestones.map((m) => (
            <div
              key={m.id}
              data-testid={`milestone-${m.id}`}
              data-unlocked={m.unlocked ? 'true' : 'false'}
              className={`zrw-milestone-card ${m.unlocked ? 'unlocked' : 'locked'} ${
                m.isCurrent ? 'current' : ''
              }`}
            >
              <div className="zrw-milestone-top">
                <div className="zrw-form-avatar-wrap">
                  <img
                    src={m.artworkUrl}
                    alt={m.alt}
                    className="zrw-form-avatar"
                    loading="lazy"
                    onError={(e) => handleFormImageError(e, m.isBaseForm)}
                  />
                </div>
                <div className="zrw-milestone-meta">
                  <div className="zrw-milestone-title-row">
                    <strong>{m.title}</strong>
                    <span
                      className={`zrw-status-badge ${
                        m.isCurrent ? 'active' : m.unlocked ? 'done' : 'locked'
                      }`}
                    >
                      {m.unlocked ? <Check size={12} /> : <Shield size={12} />}
                      <span>
                        {m.isCurrent
                          ? t.statusActive
                          : m.unlocked
                            ? t.statusUnlocked
                            : t.statusLocked}
                      </span>
                    </span>
                  </div>
                  <p className="zrw-milestone-sub">{m.subtitle}</p>
                </div>
              </div>

              <div className="zrw-milestone-progress-block">
                <div className="zrw-milestone-bar-track">
                  <div
                    className="zrw-milestone-bar-fill"
                    style={{ width: `${m.percent}%` }}
                  />
                </div>
                <div className="zrw-milestone-stats">
                  <span className="zrw-milestone-pct">{m.percent}%</span>
                  <span className="zrw-milestone-rem">
                    {m.unlocked ? t.statusUnlocked : t.cellsRemaining(m.remaining)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Daily Route Cap & ETA Planner + 3. Daily Route Checklist */}
      <div className="zrw-two-col-grid">
        {/* Daily Route Cap & ETA Planner */}
        <div className="zrw-card-panel">
          <div className="zrw-panel-header">
            <div className="zrw-panel-title">
              <TrendingUp size={20} className="zrw-emerald-icon" />
              <h3>{t.etaTitle}</h3>
            </div>
          </div>
          <p className="zrw-panel-hint">{t.etaSubtitle}</p>

          <div className="zrw-routes-slider-box">
            <div className="zrw-slider-header-row">
              <label htmlFor="zrw-routes-per-day-slider" className="zrw-slider-label">
                <Footprints size={16} className="zrw-emerald-icon" />
                <span>{t.uniqueRoutesLabel}</span>
              </label>
              <strong className="zrw-routes-badge" data-testid="routes-per-day-value">
                {t.routesPerDayValue(routesPerDay)}
              </strong>
            </div>

            <input
              id="zrw-routes-per-day-slider"
              type="range"
              min={MIN_UNIQUE_ROUTES_PER_DAY}
              max={MAX_UNIQUE_ROUTES_PER_DAY}
              step={1}
              value={routesPerDay}
              onChange={(e) => setRoutesPerDay(clampUniqueRoutes(parseInt(e.target.value, 10)))}
              aria-label={t.uniqueRoutesLabel}
              className="zrw-range-slider"
            />

            <div className="zrw-route-ticks">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`zrw-tick-btn ${routesPerDay === n ? 'selected' : ''}`}
                  onClick={() => setRoutesPerDay(n)}
                >
                  {n}
                </button>
              ))}
            </div>

            <p className="zrw-cap-note">{t.capRuleNote}</p>
          </div>

          <div className="zrw-eta-stats-grid">
            <div className="zrw-eta-stat-card">
              <span className="zrw-eta-label">{t.avgCellsLabel}</span>
              <strong className="zrw-eta-value emerald" data-testid="eta-avg-cells">
                ~{eta.avgCellsPerDay.toFixed(2)}
              </strong>
              <span className="zrw-eta-sub">{t.avgCellsSub}</span>
            </div>

            <div className="zrw-eta-stat-card">
              <span className="zrw-eta-label">{t.daysTo50Label}</span>
              <strong className="zrw-eta-value" data-testid="eta-days-50">
                {eta.daysTo50 === 0 ? t.unlockedNow : t.daysValue(eta.daysTo50)}
              </strong>
              <span className="zrw-eta-sub">
                {eta.remainingTo50 === 0 ? '50 / 50' : t.cellsRemaining(eta.remainingTo50)}
              </span>
            </div>

            <div className="zrw-eta-stat-card">
              <span className="zrw-eta-label">{t.daysToCompleteLabel}</span>
              <strong className="zrw-eta-value" data-testid="eta-days-complete">
                {eta.daysToComplete === 0 ? t.completedNow : t.daysValue(eta.daysToComplete)}
              </strong>
              <span className="zrw-eta-sub">
                {eta.remainingToComplete === 0 ? '250 / 250' : t.cellsRemaining(eta.remainingToComplete)}
              </span>
            </div>

            <div className="zrw-eta-stat-card highlight">
              <span className="zrw-eta-label">
                <Calendar size={13} />
                <span>{t.etaDateLabel}</span>
              </span>
              <strong className="zrw-eta-value gold" data-testid="eta-date">
                {formattedEtaDate}
              </strong>
              <span className="zrw-eta-sub">
                <Clock size={11} />
                <span>
                  {eta.daysToComplete === 0
                    ? t.milestoneCompleteTitle
                    : t.routesPerDayValue(routesPerDay)}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Daily Route Checklist */}
        <div className="zrw-card-panel">
          <div className="zrw-panel-header">
            <div className="zrw-panel-title">
              <CheckCircle2 size={20} className="zrw-emerald-icon" />
              <h3>{t.checklistTitle}</h3>
            </div>
            <div className="zrw-checklist-header-actions">
              <span className="zrw-progress-chip" data-testid="checklist-progress">
                {t.checklistProgress(checklistCompletedCount, CHECKLIST_KEYS.length)}
              </span>
              <button
                type="button"
                className="zrw-mini-reset-btn"
                onClick={resetDailyChecklist}
                disabled={checklistCompletedCount === 0}
              >
                <RotateCcw size={13} />
                <span>{t.checklistReset}</span>
              </button>
            </div>
          </div>
          <p className="zrw-panel-hint">{t.checklistSubtitle}</p>

          <div className="zrw-checklist-stack">
            {CHECKLIST_KEYS.map((key) => {
              const item = t.checklistItems[key];
              const checked = checklist[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={`zrw-checklist-pill ${checked ? 'checked' : ''}`}
                  onClick={() => toggleChecklistItem(key)}
                  aria-pressed={checked}
                  data-testid={`checklist-item-${key}`}
                >
                  <span className="zrw-check-indicator" aria-hidden="true">
                    {checked ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                  </span>
                  <span className="zrw-check-icon" aria-hidden="true">
                    {checklistIcons[key]}
                  </span>
                  <span className="zrw-check-body">
                    <span className="zrw-check-title-row">
                      <strong>{item.title}</strong>
                      <span className="zrw-check-tag">{item.tag}</span>
                    </span>
                    <span className="zrw-check-desc">{item.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Bottom Speedrun Strategy Strip */}
      <div className="zrw-speedrun-strip">
        <div className="zrw-speedrun-icon-wrap" aria-hidden="true">
          <Zap size={18} />
        </div>
        <div className="zrw-speedrun-copy">
          <strong className="zrw-speedrun-label">{t.speedrunLabel}:</strong>{' '}
          <span>{t.speedrunTip}</span>
        </div>
      </div>
    </section>
  );
};
