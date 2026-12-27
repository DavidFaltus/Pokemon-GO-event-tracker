'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { Language } from '../data/translations';
import {
  Sun,
  Moon,
  Sparkles,
  CheckCircle2,
  Circle,
  RotateCcw,
  Zap,
  ShieldCheck,
  Clock,
  Ticket,
  Compass,
  Filter,
  Star,
  AlertCircle,
  Swords,
  Egg,
  Backpack,
  Heart,
} from 'lucide-react';
import {
  getPokemonIconUrl,
  getOfficialArtworkUrl,
  handlePokemonImageError,
  LOCAL_ITEM_ICON_MAP,
  LOCAL_POKEBALL_FALLBACK,
} from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import './AlolaTourInteractiveWidget.css';

export interface AlolaTourInteractiveWidgetProps {
  lang: Language;
}

export const ALOLA_TOUR_STORAGE_KEY = 'pogo_alola_tour_2027_v1';

export type VersionPath = 'sun' | 'moon';
export type AlolaIslandId = 'melemele' | 'akala' | 'ulaula' | 'poni';

export type AlolaChecklistKey =
  | 'storage'
  | 'ballsBerries'
  | 'raidCounters'
  | 'typeNullHearts'
  | 'eggSlots'
  | 'versionChoice'
  | 'adventureFuel'
  | 'megaLevel3';

export const ALOLA_CHECKLIST_KEYS: AlolaChecklistKey[] = [
  'storage',
  'ballsBerries',
  'raidCounters',
  'typeNullHearts',
  'eggSlots',
  'versionChoice',
  'adventureFuel',
  'megaLevel3',
];

export type AlolaChecklistState = Record<AlolaChecklistKey, boolean>;

export const DEFAULT_ALOLA_CHECKLIST: AlolaChecklistState = {
  storage: false,
  ballsBerries: false,
  raidCounters: false,
  typeNullHearts: false,
  eggSlots: false,
  versionChoice: false,
  adventureFuel: false,
  megaLevel3: false,
};

export type SpawnBadgeType =
  | 'shinyDebut'
  | 'egg10km'
  | 'raid5'
  | 'masterwork'
  | 'regionalExpected'
  | 'alolanForm'
  | 'pvpMeta';

export interface AlolaHabitatPokemon {
  id: string;
  name: string;
  /** Optional explicit PokeAPI artwork ID (used for Oricorio styles 741/10123/10124/10125) */
  artworkId?: number;
  customLabel?: Record<Language, string>;
  badge?: SpawnBadgeType;
  confirmed?: boolean;
}

export interface AlolaIslandHabitat {
  id: AlolaIslandId;
  accentColor: string;
  islandName: Record<Language, string>;
  habitatTitle: Record<Language, string>;
  themeSubtitle: Record<Language, string>;
  oricorio: AlolaHabitatPokemon;
  spawns: AlolaHabitatPokemon[];
}

export const ALOLA_ISLANDS: AlolaIslandHabitat[] = [
  {
    id: 'melemele',
    accentColor: '#facc15',
    islandName: {
      cs: 'Melemele',
      en: 'Melemele',
      ja: 'メレメレ島',
      ru: 'Мелемеле',
    },
    habitatTitle: {
      cs: 'Masterful Training Ground',
      en: 'Masterful Training Ground',
      ja: 'マスターの修行場 (Masterful Training Ground)',
      ru: 'Полигон Мастеров (Masterful Training Ground)',
    },
    themeSubtitle: {
      cs: 'Startovní ostrov Aloly — Alola startéři, bojoví a klasičtí Alolan Pokémoni.',
      en: 'Alola’s starting island — Alola starters, Fighting specialists, and signature Alolan forms.',
      ja: 'アローラの始まりの島 — 御三家・かくとうタイプ・アローラのすがたが集結。',
      ru: 'Стартовый остров Алолы — стартовики, бойцы и знаковые алольские формы.',
    },
    oricorio: {
      id: 'oricorio-pom-pom',
      name: 'Oricorio',
      artworkId: 10123,
      customLabel: {
        cs: 'Oricorio (Pom-Pom)',
        en: 'Oricorio (Pom-Pom)',
        ja: 'オドリドリ（ぱちぱち）',
        ru: 'Орикорио (Пом-Пом)',
      },
      badge: 'regionalExpected',
      confirmed: false,
    },
    spawns: [
      { id: 'type-null', name: 'Type: Null', badge: 'shinyDebut', confirmed: true },
      { id: 'alolan-marowak', name: 'Alolan Marowak', badge: 'pvpMeta', confirmed: true },
      { id: 'alolan-rattata', name: 'Alolan Rattata', badge: 'alolanForm', confirmed: true },
      { id: 'alolan-grimer', name: 'Alolan Grimer', badge: 'alolanForm', confirmed: true },
      { id: 'rowlet', name: 'Rowlet', confirmed: true },
      { id: 'litten', name: 'Litten', confirmed: true },
      { id: 'popplio', name: 'Popplio', confirmed: true },
      { id: 'pikipek', name: 'Pikipek', confirmed: true },
      { id: 'yungoos', name: 'Yungoos', confirmed: true },
      { id: 'crabrawler', name: 'Crabrawler', confirmed: true },
      { id: 'stufful', name: 'Stufful', confirmed: true },
      { id: 'passimian', name: 'Passimian', confirmed: true },
      { id: 'komala', name: 'Komala', confirmed: true },
    ],
  },
  {
    id: 'akala',
    accentColor: '#f472b6',
    islandName: {
      cs: 'Akala',
      en: 'Akala',
      ja: 'アーカラ島',
      ru: 'Акала',
    },
    habitatTitle: {
      cs: 'Abundant Rocky Reef',
      en: 'Abundant Rocky Reef',
      ja: '豊かな岩礁 (Abundant Rocky Reef)',
      ru: 'Богатый Скалистый Риф (Abundant Rocky Reef)',
    },
    themeSubtitle: {
      cs: 'Korálový ostrov s 10 km Shiny debutem Comfey, Rockruffem, Wimpodem a vodními/kamennými spawny.',
      en: 'Reef island spotlighting 10 km Egg Shiny debut Comfey, Rockruff, Wimpod, and Water/Rock spawns.',
      ja: '10kmタマゴ色違い初実装のキュワワーをはじめ、イワンコ・コソクムシ・みず＆いわタイプが多数出現。',
      ru: 'Коралловый остров с шайни-дебютом Комфи в 10 км яйцах, Рокраффом и водными/каменными спавнами.',
    },
    oricorio: {
      id: 'oricorio-pau',
      name: 'Oricorio',
      artworkId: 10124,
      customLabel: {
        cs: "Oricorio (Pa'u)",
        en: "Oricorio (Pa'u)",
        ja: 'オドリドリ（ふらふら）',
        ru: "Орикорио (Па'у)",
      },
      badge: 'regionalExpected',
      confirmed: false,
    },
    spawns: [
      { id: 'comfey', name: 'Comfey', badge: 'egg10km', confirmed: true },
      { id: 'rockruff', name: 'Rockruff', badge: 'pvpMeta', confirmed: true },
      { id: 'alolan-geodude', name: 'Alolan Geodude', badge: 'alolanForm', confirmed: true },
      { id: 'alolan-marowak-akala', name: 'Alolan Marowak', badge: 'alolanForm', confirmed: true },
      { id: 'mareanie', name: 'Mareanie', badge: 'pvpMeta', confirmed: true },
      { id: 'dewpider', name: 'Dewpider', badge: 'pvpMeta', confirmed: true },
      { id: 'fomantis', name: 'Fomantis', confirmed: true },
      { id: 'wimpod', name: 'Wimpod', badge: 'pvpMeta', confirmed: true },
      { id: 'bruxish', name: 'Bruxish', confirmed: true },
    ],
  },
  {
    id: 'ulaula',
    accentColor: '#ef4444',
    islandName: {
      cs: "Ula'ula",
      en: "Ula'ula",
      ja: 'ウラウラ島',
      ru: "Ула'ула",
    },
    habitatTitle: {
      cs: 'Uncanny Mini Mart',
      en: 'Uncanny Mini Mart',
      ja: '不思議なミニマート (Uncanny Mini Mart)',
      ru: 'Таинственный Мини-маркет (Uncanny Mini Mart)',
    },
    themeSubtitle: {
      cs: 'Tajemný ostrov duchů a ledu — Mimikyu, Sandygast, Alolan Raichu, Alolan Vulpix a Alolan Sandshrew.',
      en: 'Eerie Ghost & Ice showcase — Mimikyu, Sandygast, Alolan Raichu, Alolan Vulpix, and Alolan Sandshrew.',
      ja: 'ミミッキュ・スナバァに加え、アローラライチュウ・アローラロコン・アローラサンドが狙い目。',
      ru: 'Мистический остров призраков и льда — Мимикью, Сэндигаст, Алольский Райчу, Вульпикс и Сэндшрю.',
    },
    oricorio: {
      id: 'oricorio-baile',
      name: 'Oricorio',
      artworkId: 741,
      customLabel: {
        cs: 'Oricorio (Baile)',
        en: 'Oricorio (Baile)',
        ja: 'オドリドリ（めらめら）',
        ru: 'Орикорио (Байле)',
      },
      badge: 'regionalExpected',
      confirmed: false,
    },
    spawns: [
      { id: 'mimikyu', name: 'Mimikyu', badge: 'pvpMeta', confirmed: true },
      { id: 'alolan-raichu', name: 'Alolan Raichu', badge: 'alolanForm', confirmed: true },
      { id: 'alolan-sandshrew', name: 'Alolan Sandshrew', badge: 'pvpMeta', confirmed: true },
      { id: 'alolan-vulpix', name: 'Alolan Vulpix', badge: 'pvpMeta', confirmed: true },
      { id: 'alolan-meowth', name: 'Alolan Meowth', badge: 'alolanForm', confirmed: true },
      { id: 'grubbin', name: 'Grubbin', confirmed: true },
      { id: 'sandygast', name: 'Sandygast', confirmed: true },
      { id: 'togedemaru', name: 'Togedemaru', confirmed: true },
    ],
  },
  {
    id: 'poni',
    accentColor: '#a855f7',
    islandName: {
      cs: 'Poni',
      en: 'Poni',
      ja: 'ポニ島',
      ru: 'Пони',
    },
    habitatTitle: {
      cs: 'Paradise Surf Shack',
      en: 'Paradise Surf Shack',
      ja: 'パラダイスサーフ小屋 (Paradise Surf Shack)',
      ru: 'Райский Серф-Шек (Paradise Surf Shack)',
    },
    themeSubtitle: {
      cs: 'Divoký ostrov draků a pokladů — Jangmo-o, Mudbray, Morelull (extra Stardust!), Alolan Exeggutor a Shiny Poipole Masterwork.',
      en: 'Untamed finale island — Jangmo-o, Mudbray, Morelull (bonus Stardust!), Alolan Exeggutor, and Shiny Poipole Masterwork.',
      ja: 'ジャラコ・ドロバンコ・ほしのすな多めのネマシュ・アローラナッシー＆色違いベベノム続行リサーチ。',
      ru: 'Дикий остров драконов — Джангмо-о, Мадбрей, Морелулл (бонус пыли!), Алольский Экзеггутор и Шайни Пойпол.',
    },
    oricorio: {
      id: 'oricorio-sensu',
      name: 'Oricorio',
      artworkId: 10125,
      customLabel: {
        cs: 'Oricorio (Sensu)',
        en: 'Oricorio (Sensu)',
        ja: 'オドリドリ（まいまい）',
        ru: 'Орикорио (Сэнсу)',
      },
      badge: 'regionalExpected',
      confirmed: false,
    },
    spawns: [
      { id: 'poipole', name: 'Poipole', badge: 'masterwork', confirmed: true },
      { id: 'jangmo-o', name: 'Jangmo-o', badge: 'pvpMeta', confirmed: true },
      { id: 'morelull', name: 'Morelull', confirmed: true },
      { id: 'mudbray', name: 'Mudbray', confirmed: true },
      { id: 'alolan-exeggutor', name: 'Alolan Exeggutor', badge: 'alolanForm', confirmed: true },
      { id: 'alolan-diglett', name: 'Alolan Diglett', badge: 'alolanForm', confirmed: true },
      { id: 'cutiefly', name: 'Cutiefly', confirmed: true },
      { id: 'bounsweet', name: 'Bounsweet', confirmed: true },
      { id: 'oranguru', name: 'Oranguru', confirmed: true },
    ],
  },
];

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface AlolaResourcePlanInput {
  plannedRaids: number;
  plannedEggs: number;
  playHours: number;
  hasGlobalTicket: boolean;
  selectedVersion: VersionPath;
}

export interface AlolaResourcePlanResult {
  freeRaidPasses: number;
  premiumPassesNeeded: number;
  superIncubatorsNeeded: number;
  recommendedBalls: number;
  incenseNeeded: number;
  starPiecesNeeded: number;
  projectedFusionEnergy: number;
  projectedFusionsUnlocked: number;
  bonusVersionCandy: number;
  adventureEffectDustFor1Hr: number;
  adventureEffectCandyFor1Hr: number;
}

/**
 * Computes weekend resource requirements for Pokémon GO Tour: Alola – Global (Feb 27–28, 2027).
 * - Confirmed: Global Ticket grants up to 9 free daily Raid Passes/day (18 across 2 days) vs 1/day (2 total) Free.
 * - Confirmed: Global Ticket grants 2× Incense duration (2h/Incense vs 1h/Incense).
 * - Confirmed: Chosen Sun/Moon path gives +5 extra Candy from Solgaleo/Lunala raids & 2× Adventure Effect duration
 *   (3,000 Dust + 3 Candy = 20 min instead of 10 min → 9,000 Dust + 9 Candy per hour vs 18,000 Dust + 18 Candy).
 * - Projected: If Necrozma Fusion Energy raids return (~100 avg energy/raid, 1,000 energy per fusion).
 */
export function calculateAlolaWeekendResources(
  input: AlolaResourcePlanInput
): AlolaResourcePlanResult {
  const raids = clampNumber(input.plannedRaids, 0, 60);
  const eggs = clampNumber(input.plannedEggs, 0, 60);
  const hours = clampNumber(input.playHours, 2, 16);

  const freeRaidPasses = input.hasGlobalTicket ? 18 : 2;
  const premiumPassesNeeded = Math.max(0, raids - freeRaidPasses);

  // Assume ~4 eggs hatched on Infinite Incubator over the weekend; remaining use 3-use Super Incubators
  const paidEggHatches = Math.max(0, eggs - 4);
  const superIncubatorsNeeded = paidEggHatches === 0 ? 0 : Math.ceil(paidEggHatches / 3);

  // ~65 balls per active grinding hour
  const recommendedBalls = hours * 65;

  // Confirmed 2× Incense duration with Global Ticket (2 hours/Incense) vs 1 hour/Incense free
  const incenseNeeded = Math.ceil(hours / (input.hasGlobalTicket ? 2 : 1));

  // 30-min Star Pieces for full active play window
  const starPiecesNeeded = hours * 2;

  // Projected fusion energy estimate if fusion raids return (~100 energy/raid, 1,000 per fusion)
  const projectedFusionEnergy = raids * 100;
  const projectedFusionsUnlocked = Math.floor(projectedFusionEnergy / 1000);

  // Confirmed +5 extra Candy per Solgaleo/Lunala raid with ticketed Sun/Moon path (assuming ~50% of raids target featured Legendary)
  const featuredLegendaryRaids = input.hasGlobalTicket ? Math.ceil(raids * 0.5) : 0;
  const bonusVersionCandy = featuredLegendaryRaids * 5;

  // Confirmed 2× duration for chosen Sunsteel Strike / Moongeist Beam (3k Dust + 3 Candy for 20 min → 3 activations/hr)
  // Without ticket: standard 10 min → 6 activations/hr
  const activationsPerHour = input.hasGlobalTicket ? 3 : 6;
  const adventureEffectDustFor1Hr = activationsPerHour * 3000;
  const adventureEffectCandyFor1Hr = activationsPerHour * 3;

  return {
    freeRaidPasses,
    premiumPassesNeeded,
    superIncubatorsNeeded,
    recommendedBalls,
    incenseNeeded,
    starPiecesNeeded,
    projectedFusionEnergy,
    projectedFusionsUnlocked,
    bonusVersionCandy,
    adventureEffectDustFor1Hr,
    adventureEffectCandyFor1Hr,
  };
}

interface StoredAlolaState {
  version: VersionPath;
  activeIsland: AlolaIslandId;
  markedShinies: string[];
  plannedRaids: number;
  plannedEggs: number;
  playHours: number;
  hasGlobalTicket: boolean;
  checklist: AlolaChecklistState;
}

interface AlolaWidgetCopy {
  badge: string;
  datesChip: string;
  heroTitle: string;
  heroSubtitle: string;
  kpiPathLabel: string;
  kpiShiniesLabel: string;
  kpiPrepLabel: string;
  legendConfirmed: string;
  legendExpected: string;
  sunName: string;
  moonName: string;
  // Section 1: Comparator
  versionSectionTitle: string;
  versionSectionHint: string;
  selectSunBtn: string;
  selectMoonBtn: string;
  selectedPathTag: string;
  confirmedTag: string;
  expectedTag: string;
  sunCardTitle: string;
  sunCardSub: string;
  moonCardTitle: string;
  moonCardSub: string;
  sunPerks: {
    encounter: string;
    effect: string;
    raidBonus: string;
    raidDay: string;
    metaRole: string;
    recommendedFor: string;
  };
  moonPerks: {
    encounter: string;
    effect: string;
    raidBonus: string;
    raidDay: string;
    metaRole: string;
    recommendedFor: string;
  };
  recommendedProfileLabel: string;
  unconfirmedVersionNote: string;
  silvallyBannerTitle: string;
  silvallyBannerDesc: string;
  // Section 2: Habitats
  habitatSectionTitle: string;
  habitatSectionHint: string;
  showAllMarkedBtn: (count: number) => string;
  showIslandBtn: string;
  clearShiniesBtn: string;
  oricorioCardLabel: string;
  oricorioExpectedNote: string;
  tapToMarkHint: string;
  markedCountText: (count: number) => string;
  emptyMarkedText: string;
  badges: Record<SpawnBadgeType, string>;
  // Section 3: Planner & Checklist
  plannerSectionTitle: string;
  plannerSectionHint: string;
  ticketModeLabel: string;
  ticketFreeLabel: string;
  ticketPaidLabel: string;
  raidsSliderLabel: string;
  eggsSliderLabel: string;
  hoursSliderLabel: string;
  raidsUnit: string;
  eggsUnit: string;
  hoursUnit: string;
  metricPassesLabel: string;
  metricPassesSub: (free: number) => string;
  metricIncubatorsLabel: string;
  metricIncubatorsSub: string;
  metricBallsLabel: string;
  metricBallsSub: string;
  metricIncenseLabel: string;
  metricIncenseSub: (hasTicket: boolean) => string;
  metricFusionLabel: string;
  metricFusionSub: (fusions: number) => string;
  metricDustLabel: string;
  metricDustSub: (candy: number, bonusCandy: number) => string;
  checklistTitle: string;
  checklistSubtitle: string;
  checklistProgress: (done: number, total: number, pct: number) => string;
  checklistReset: string;
  checklistItems: Record<
    AlolaChecklistKey,
    {
      title: string;
      desc: string;
      tag: string;
    }
  >;
  speedrunLabel: string;
  speedrunTip: string;
}

const COPY: Record<Language, AlolaWidgetCopy> = {
  cs: {
    badge: 'POKÉMON GO TOUR: ALOLA 2027 KOMPANION',
    datesChip: 'Global: 27.–28. února 2027 • LA & Kaohsiung: 19.–21. února',
    heroTitle: 'Plánovač GO Tour: Alola — Sun vs. Moon, 4 Ostrovy & Příprava',
    heroSubtitle:
      'Porovnejte ticketové větve Sun (Solgaleo) a Moon (Lunala), označte si prioritní Shiny cíle v 4 ostrovních habitatech a spočítejte raid passy, inkubátory a Stardust.',
    kpiPathLabel: 'Zvolená verze',
    kpiShiniesLabel: 'Shiny cíle',
    kpiPrepLabel: 'Příprava',
    legendConfirmed: 'Oficiálně potvrzeno (GO Tour: Alola 2027)',
    legendExpected: 'Očekáváno / nepotvrzeno pro všechny vrstvy',
    sunName: 'Sun (Solgaleo)',
    moonName: 'Moon (Lunala)',
    versionSectionTitle: '1. Srovnávač verzí: Sun (Solgaleo) vs. Moon (Lunala)',
    versionSectionHint:
      'S Global Ticketem ($14.99) si vyberete větev Timed Research. Zvolená cesta ovlivní setkání se speciálním pozadím, +5 Candy z raidů a 2× delší Adventure Effect.',
    selectSunBtn: 'Vybrat Sun verzi',
    selectMoonBtn: 'Vybrat Moon verzi',
    selectedPathTag: 'Zvolená cesta',
    confirmedTag: 'Potvrzeno',
    expectedTag: 'Nepotvrzeno / Očekáváno',
    sunCardTitle: 'Sun Version — Solgaleo & Dusk Mane',
    sunCardSub: 'Sluneční cesta • Ocelový raidový král & denní evoluce',
    moonCardTitle: 'Moon Version — Lunala & Dawn Wings',
    moonCardSub: 'Měsíční cesta • Duchový raidový král & úplněk kdykoliv',
    sunPerks: {
      encounter: 'Garantovaný Solgaleo se Speciálním pozadím (Timed Research)',
      effect: '2× delší Sunsteel Strike (20 min za 3 000 Dust + 3 Candy) — denní spawny & evoluce',
      raidBonus: '+5 extra Candy z každého Solgaleo 5★ Raidu',
      raidDay: 'Hlavní 5★ Raid den: Neděle 28. února (Solgaleo)',
      metaRole: 'Dusk Mane Necrozma = #1 Steel PvE útočník & top Master League pick',
      recommendedFor: 'Ideální pro hráče bez top Steel týmu, milovníky nedělního raidování a rychlé denní evoluce (Midday Lycanroc, Espeon).',
    },
    moonPerks: {
      encounter: 'Garantovaná Lunala se Speciálním pozadím (Timed Research)',
      effect: '2× delší Moongeist Beam (20 min za 3 000 Dust + 3 Candy) — noční spawny & simulace úplňku',
      raidBonus: '+5 extra Candy z každého Lunala 5★ Raidu',
      raidDay: 'Hlavní 5★ Raid den: Sobota 27. února (Lunala)',
      metaRole: 'Dawn Wings Necrozma = #1 Ghost PvE útočník & elita Master League',
      recommendedFor: 'Ideální pro lovce top Ghost raiderů, okamžitou evoluci Ursaring → Ursaluna bez čekání na úplněk a sobotní raidy.',
    },
    recommendedProfileLabel: 'Doporučený profil trenéra',
    unconfirmedVersionNote:
      'Poznámka (nepotvrzeno): Shiny Solgaleo / Shiny Lunala a plný návrat Solar/Lunar Fusion Energy (1 000 energie na fúzi) zatím nejsou oficiálně potvrzeny pro všechny tier odměny. Ultra Necrozma, Zeraora, Magearna a Marshadow NEJSOU potvrzeni.',
    silvallyBannerTitle: 'Obě verze získají: Type: Null & Silvally Debut (5★ Raidy + Multi-Attack)',
    silvallyBannerDesc:
      'Potvrzeno: Shiny-eligible Type: Null (#772) v 5★ Raidech → evoluce na Silvally (#773) za 20 Buddy srdíček + 50 Candy. Sbírejte Memory Shards pro Memory Discs (17 typů) a využijte Multi-Attack Adventure Effect pro vyšší šanci chycení a bonusové poškození proti Ultra Beasts a Necrozmovi!',
    habitatSectionTitle: '2. Rotace 4 ostrovních habitatů & Tracker prioritních Shiny',
    habitatSectionHint:
      'Přepínejte mezi 4 hodinovými habitaty Aloly a kliknutím označte Shiny cíle, které chcete lovit (uloží se automaticky v prohlížeči).',
    showAllMarkedBtn: (count) => `Moje Shiny cíle (${count})`,
    showIslandBtn: 'Zpět na ostrovy',
    clearShiniesBtn: 'Vymazat výběr',
    oricorioCardLabel: 'Ostrovní Oricorio styl',
    oricorioExpectedNote: 'Oricorio styly ladí ke 4 ostrovům — přesný Global spawn/egg rozpis zatím není plně potvrzen.',
    tapToMarkHint: 'Kliknutím na Pokémona přepnete sledování Shiny cíle:',
    markedCountText: (count) => `Označeno ${count} prioritních cílů`,
    emptyMarkedText: 'Zatím nemáte označený žádný Shiny cíl. Přepněte na ostrovy a klepněte na Pokémony, které chcete lovit!',
    badges: {
      shinyDebut: 'Shiny Debut',
      egg10km: '10 km Vejce • Shiny Debut',
      raid5: '5★ Raid',
      masterwork: 'Masterwork Shiny',
      regionalExpected: 'Regionální (Očekáváno)',
      alolanForm: 'Alolan forma',
      pvpMeta: 'PvP / Meta',
    },
    plannerSectionTitle: '3. Kalkulačka víkendových zásob & Přípravný checklist',
    plannerSectionHint:
      'Nastavte plánovaný počet raidů, vajec a hodin hraní pro víkend 27.–28. února 2027 a odškrtávejte přípravu před akcí.',
    ticketModeLabel: 'Režim víkendu:',
    ticketFreeLabel: 'Zdarma (Free Global)',
    ticketPaidLabel: 'Global Ticket ($14.99)',
    raidsSliderLabel: 'Plánované Raidy za víkend',
    eggsSliderLabel: 'Plánovaná vylíhnutá vejce',
    hoursSliderLabel: 'Aktivní doba hraní (So + Ne)',
    raidsUnit: 'raidů',
    eggsUnit: 'vajec',
    hoursUnit: 'hodin',
    metricPassesLabel: 'Premium Raid Passy',
    metricPassesSub: (free) => `po odečtení ${free} bezplatných denních passů`,
    metricIncubatorsLabel: 'Super Inkubátory',
    metricIncubatorsSub: 'pro 10 km Shiny Comfey (nad ~4 vejce v Infinite)',
    metricBallsLabel: 'Doporučené PokéBally',
    metricBallsSub: 'Ultra / Great Bally na aktivní lov (~65/hod)',
    metricIncenseLabel: 'Incense (Kadidla)',
    metricIncenseSub: (hasTicket) =>
      hasTicket ? 'Potvrzeno: 2× délka Incense (2 hod/ks)' : 'Standardní 1 hod/ks (bez ticketu)',
    metricFusionLabel: 'Odhad Fusion Energy (Oček.)',
    metricFusionSub: (fusions) => `≈ ${fusions}× fúze (1 000/fúze • pokud se raidy vrátí)`,
    metricDustLabel: 'Adventure Effect / 1 hod',
    metricDustSub: (candy, bonusCandy) =>
      `+ ${candy} Candy (bonus z cesty: +${bonusCandy} Candy)`,
    checklistTitle: 'Předeventový Checklist (8 kroků)',
    checklistSubtitle: 'Odškrtněte připravené body před sobotní 10:00 hodinou.',
    checklistProgress: (done, total, pct) => `${done} / ${total} (${pct} %)`,
    checklistReset: 'Resetovat',
    checklistItems: {
      storage: {
        title: 'Uvolnit 400+ míst v Pokémon Boxu',
        desc: 'Připravte si vyhledávací filtr (age0&!shiny&!4*) pro bleskové čištění mezi hodinovými habitaty.',
        tag: 'Box',
      },
      ballsBerries: {
        title: 'Naskladnit 500+ Ultra/Great Ballů & Bobule',
        desc: 'Uložte alespoň 150 Golden Razz & Silver Pinap Berry pro 5★ Raidy (Type: Null, Solgaleo, Lunala, Tapu).',
        tag: 'Batoh',
      },
      raidCounters: {
        title: 'Sestavit 5★ Raid týmy (Fighting / Ghost / Ground / Ice)',
        desc: 'Type: Null je slabý na Fighting; Solgaleo na Fire/Ground/Ghost/Dark; Lunala má 4× slabost na Ghost/Dark.',
        tag: 'Raidy',
      },
      typeNullHearts: {
        title: 'Připravit Poffiny / plán na 20 Buddy srdíček',
        desc: 'Evoluce Type: Null → Silvally vyžaduje 20 Buddy srdíček + 50 Candy — s Poffinem stihnete za 1 den!',
        tag: 'Silvally',
      },
      eggSlots: {
        title: 'Vyprázdnit sloty na vejce těsně před So 10:00',
        desc: 'Nechte v inkubátorech 2 km vejce, abyste od 10:00 okamžitě sbírali 10 km vejce se Shiny Comfey debutem.',
        tag: '10 km Comfey',
      },
      versionChoice: {
        title: 'Vybrat Sun nebo Moon cestu před vyzvednutím úkolu',
        desc: 'Volba Sun (Solgaleo) vs. Moon (Lunala) je nevratná a určuje 2× Adventure Effect a +5 Raid Candy.',
        tag: 'Sun / Moon',
      },
      adventureFuel: {
        title: 'Zásoba Stardustu & Necrozma Candy pro 2× Efekty',
        desc: 'Díky 2× trvání stojí 1 hodina Sunsteel Strike / Moongeist Beam jen 9 000 Dustu + 9 Candy (místo 18k).',
        tag: 'Efekty',
      },
      megaLevel3: {
        title: 'Aktivovat Mega Level 3 Pokémona (Psychic / Steel / Ghost)',
        desc: 'Mega Level 3 přidá extra Candy a výrazně vyšší šanci na Candy XL ze všech legendárních raidů i chytání.',
        tag: 'Candy XL',
      },
    },
    speedrunLabel: 'ALOLA TOUR STRATEGIE',
    speedrunTip:
      'Sobotu věnujte 5★ raidům Lunaly a Type: Null (hned si ho dejte jako Buddyho s Poffinem na 20 srdíček pro Silvally!), v neděli fokusujte Solgalea. Aktivujte Mega Level 3 Psychic (Alakazam / Gardevoir / Rayquaza) pro bonus Candy XL ze Solgalea, Lunaly i Tapu Lele a nezapomeňte na 10 km vejce pro Shiny Comfey!',
  },
  en: {
    badge: 'POKÉMON GO TOUR: ALOLA 2027 COMPANION',
    datesChip: 'Global: Feb 27–28, 2027 • LA & Kaohsiung: Feb 19–21',
    heroTitle: 'GO Tour: Alola Planner — Sun vs. Moon, 4 Islands & Prep',
    heroSubtitle:
      'Compare the ticketed Sun (Solgaleo) and Moon (Lunala) paths, star your priority Shiny targets across all 4 rotating island habitats, and plan your weekend Raid Passes, Incubators, and checklist.',
    kpiPathLabel: 'Selected Path',
    kpiShiniesLabel: 'Shiny Targets',
    kpiPrepLabel: 'Prep Ready',
    legendConfirmed: 'Officially Confirmed (GO Tour: Alola 2027)',
    legendExpected: 'Expected / Unconfirmed for all tiers',
    sunName: 'Sun (Solgaleo)',
    moonName: 'Moon (Lunala)',
    versionSectionTitle: '1. Sun vs. Moon Version Path Comparator',
    versionSectionHint:
      'Global Ticket ($14.99) holders pick a branching Timed Research path. Your choice locks in your Special Background encounter, +5 bonus raid Candy, and 2× Adventure Effect duration.',
    selectSunBtn: 'Select Sun Path',
    selectMoonBtn: 'Select Moon Path',
    selectedPathTag: 'Selected Path',
    confirmedTag: 'Confirmed',
    expectedTag: 'Unconfirmed / Expected',
    sunCardTitle: 'Sun Version — Solgaleo & Dusk Mane',
    sunCardSub: 'Solar path • #1 Steel raid attacker & daytime evolutions',
    moonCardTitle: 'Moon Version — Lunala & Dawn Wings',
    moonCardSub: 'Lunar path • #1 Ghost raid attacker & Full Moon anytime',
    sunPerks: {
      encounter: 'Featured Solgaleo encounter with Special Background (Timed Research)',
      effect: '2× Sunsteel Strike duration (20 min per 3,000 Dust + 3 Candy) — daytime spawns & evolutions',
      raidBonus: '+5 extra Candy from every Solgaleo 5★ Raid',
      raidDay: 'Featured 5★ Raid Day: Sunday, Feb 28 (Solgaleo)',
      metaRole: 'Dusk Mane Necrozma = #1 Steel PvE attacker & Master League staple',
      recommendedFor: 'Best for trainers building a Steel raid squad, Sunday-heavy raiders, and on-demand daytime evolutions (Midday Lycanroc, Espeon).',
    },
    moonPerks: {
      encounter: 'Featured Lunala encounter with Special Background (Timed Research)',
      effect: '2× Moongeist Beam duration (20 min per 3,000 Dust + 3 Candy) — nighttime spawns & Full Moon simulation',
      raidBonus: '+5 extra Candy from every Lunala 5★ Raid',
      raidDay: 'Featured 5★ Raid Day: Saturday, Feb 27 (Lunala)',
      metaRole: 'Dawn Wings Necrozma = #1 Ghost PvE attacker & Master League powerhouse',
      recommendedFor: 'Best for Ghost raid counters, instant Ursaring → Ursaluna Full Moon evolutions anytime, and Saturday-heavy raid grinding.',
    },
    recommendedProfileLabel: 'Recommended Trainer Profile',
    unconfirmedVersionNote:
      'Unconfirmed / Projected Note: Shiny Solgaleo / Shiny Lunala debuts and full Solar/Lunar Fusion Energy returns (1,000 energy per fusion) are not yet officially confirmed across all tiers. Ultra Necrozma, Zeraora, Magearna, and Marshadow are NOT confirmed.',
    silvallyBannerTitle: 'Both Versions Get: Type: Null & Silvally Debut (5★ Raids + Multi-Attack)',
    silvallyBannerDesc:
      'Confirmed: Shiny-eligible Type: Null (#772) debuts in 5★ Raids and evolves into Silvally (#773) with 20 Buddy Hearts + 50 Candy. Collect type-specific Memory Shards for Memory Discs (17 types) and activate Silvally’s Multi-Attack Adventure Effect for matching-type catch boosts and extra raid damage vs. Ultra Beasts & Necrozma!',
    habitatSectionTitle: '2. 4-Island Habitat Rotation & Priority Shiny Hunt Tracker',
    habitatSectionHint:
      'Switch between Alola’s 4 rotating hourly habitats and tap any Pokémon chip to save your priority Shiny hunt list locally.',
    showAllMarkedBtn: (count) => `My Shiny List (${count})`,
    showIslandBtn: 'Back to Islands',
    clearShiniesBtn: 'Clear List',
    oricorioCardLabel: 'Island Signature Oricorio',
    oricorioExpectedNote: 'Oricorio styles align with the 4 Alola islands — exact Global non-ticket spawn/egg rates remain subject to final schedule.',
    tapToMarkHint: 'Tap any Pokémon to toggle it on your Shiny Hunt list:',
    markedCountText: (count) => `${count} priority targets starred`,
    emptyMarkedText: 'No Shiny targets starred yet. Switch back to the islands and tap Pokémon chips to build your personal hunt list!',
    badges: {
      shinyDebut: 'Shiny Debut',
      egg10km: '10 km Egg • Shiny Debut',
      raid5: '5★ Raid',
      masterwork: 'Masterwork Shiny',
      regionalExpected: 'Regional (Expected)',
      alolanForm: 'Alolan Form',
      pvpMeta: 'PvP / Meta',
    },
    plannerSectionTitle: '3. GO Tour Weekend Resource Planner & Prep Checklist',
    plannerSectionHint:
      'Dial in your planned Raids, Egg hatches, and active hours for Feb 27–28, 2027 to compute required Passes, Incubators, PokéBalls, and checklist progress.',
    ticketModeLabel: 'Weekend Play Mode:',
    ticketFreeLabel: 'Free Global',
    ticketPaidLabel: 'Global Ticket ($14.99)',
    raidsSliderLabel: 'Planned Weekend Raids',
    eggsSliderLabel: 'Planned Egg Hatches',
    hoursSliderLabel: 'Active Play Hours (Sat + Sun)',
    raidsUnit: 'raids',
    eggsUnit: 'eggs',
    hoursUnit: 'hrs',
    metricPassesLabel: 'Premium Raid Passes',
    metricPassesSub: (free) => `after subtracting ${free} free daily Gym passes`,
    metricIncubatorsLabel: 'Super Incubators',
    metricIncubatorsSub: 'for 10 km Shiny Comfey (beyond ~4 Infinite hatches)',
    metricBallsLabel: 'Recommended Balls',
    metricBallsSub: 'Ultra / Great Balls for active catching (~65/hr)',
    metricIncenseLabel: 'Incense Needed',
    metricIncenseSub: (hasTicket) =>
      hasTicket ? 'Confirmed: 2× Incense duration (2h each)' : 'Standard 1h each (Free track)',
    metricFusionLabel: 'Projected Fusion Energy',
    metricFusionSub: (fusions) => `≈ ${fusions} fusion(s) (1,000/ea • if Fusion raids return)`,
    metricDustLabel: 'Adventure Effect / 1 hr',
    metricDustSub: (candy, bonusCandy) =>
      `+ ${candy} Candy (path bonus: +${bonusCandy} raid Candy)`,
    checklistTitle: 'Pre-Event Prep Checklist (8 Steps)',
    checklistSubtitle: 'Check off each milestone before Saturday 10:00 AM local time.',
    checklistProgress: (done, total, pct) => `${done} / ${total} (${pct}%)`,
    checklistReset: 'Reset',
    checklistItems: {
      storage: {
        title: 'Free up 400+ Pokémon Storage slots',
        desc: 'Save a quick transfer search string (age0&!shiny&!4*) to clear catches cleanly between hourly habitats.',
        tag: 'Storage',
      },
      ballsBerries: {
        title: 'Stock 500+ Ultra/Great Balls & 150+ Berries',
        desc: 'Keep Golden Razz & Silver Pinap Berries stocked for 5★ Raids (Type: Null, Solgaleo, Lunala, Tapus).',
        tag: 'Item Bag',
      },
      raidCounters: {
        title: 'Build 5★ Raid Teams (Fighting / Ghost / Dark / Ground)',
        desc: 'Type: Null is weak to Fighting; Solgaleo to Fire/Ground/Ghost/Dark; Lunala takes 4× from Ghost & Dark.',
        tag: 'Raids',
      },
      typeNullHearts: {
        title: 'Prep Poffins / Buddy Routine for 20 Hearts',
        desc: 'Evolving Type: Null → Silvally needs 20 Buddy Hearts + 50 Candy — a single Poffin finishes it in 1 day!',
        tag: 'Silvally',
      },
      eggSlots: {
        title: 'Clear Egg Slots with 2 km Eggs before Sat 10:00',
        desc: 'Finish short eggs right before event start so you immediately collect 10 km Eggs for Shiny Comfey.',
        tag: '10 km Comfey',
      },
      versionChoice: {
        title: 'Pick Sun or Moon Path Before Claiming Step 1',
        desc: 'Your Sun (Solgaleo) vs. Moon (Lunala) branch is permanent and locks in 2× Adventure Effect & +5 Raid Candy.',
        tag: 'Sun / Moon',
      },
      adventureFuel: {
        title: 'Save Stardust & Necrozma Candy for 2× Effects',
        desc: 'With 2× duration, 1 hour of Sunsteel Strike / Moongeist Beam costs just 9,000 Dust + 9 Candy (down from 18k).',
        tag: 'Effects',
      },
      megaLevel3: {
        title: 'Mega Evolve a Level 3 Psychic / Steel / Ghost',
        desc: 'Level 3 Mega boosts Candy XL drops across Solgaleo, Lunala, Tapu Lele, and matching habitat wild spawns.',
        tag: 'Candy XL',
      },
    },
    speedrunLabel: 'ALOLA TOUR STRATEGY',
    speedrunTip:
      'Focus Saturday 5★ Raids on Lunala and Shiny Type: Null (buddy Type: Null immediately with a Poffin to knock out 20 hearts for Silvally!), then pivot Sunday raids to Solgaleo. Keep a Mega Level 3 Psychic active for extra Candy XL and hatch 10 km Eggs nonstop for Shiny Comfey!',
  },
  ja: {
    badge: 'Pokémon GO Tour：アローラ 2027 コンパニオン',
    datesChip: 'グローバル：2027年2月27〜28日 • LA・高雄：2月19〜21日',
    heroTitle: 'GO Tour アローラ計画ツール — サン vs ムーン・4島ハビタット＆準備',
    heroSubtitle:
      'チケット限定のサン（ソルガレオ）とムーン（ルナアーラ）を比較し、4島ローテーションの色違いターゲットを管理。レイドパス・ふかそうち・ほしのすなの必要数も自動計算します。',
    kpiPathLabel: '選択バージョン',
    kpiShiniesLabel: '色違い目標',
    kpiPrepLabel: '準備完了率',
    legendConfirmed: '公式発表済み（GO Tour：アローラ 2027）',
    legendExpected: '未発表・予想項目（最終発表待ち）',
    sunName: 'サン（ソルガレオ）',
    moonName: 'ムーン（ルナアーラ）',
    versionSectionTitle: '1. サン vs ムーン 分岐パス比較',
    versionSectionHint:
      'グローバルチケット（$14.99）でサンまたはムーンを選択。スペシャル背景の出会い、レイド追加アメ+5、フィールド効果2倍の対象が変わります。',
    selectSunBtn: 'サンを選択',
    selectMoonBtn: 'ムーンを選択',
    selectedPathTag: '選択中のパス',
    confirmedTag: '公式確認済み',
    expectedTag: '未発表 / 予想',
    sunCardTitle: 'サンバージョン — ソルガレオ ＆ 日食ネクロズマ',
    sunCardSub: '太陽ルート • はがね最強レイド＆昼進化の解放',
    moonCardTitle: 'ムーンバージョン — ルナアーラ ＆ 月食ネクロズマ',
    moonCardSub: '月ルート • ゴースト最強レイド＆満月進化をいつでも',
    sunPerks: {
      encounter: 'スペシャル背景付きソルガレオと出会えるタイムチャレンジ',
      effect: 'メテオドライブ効果時間2倍（砂3,000＋アメ3個で20分）— 昼ポケモン誘引＆昼進化',
      raidBonus: 'ソルガレオの伝説レイド勝利でアメ+5個',
      raidDay: 'ピックアップ伝説レイド日：2月28日（日）ソルガレオ',
      metaRole: 'たそがれのたてがみネクロズマ＝はがね最強PvE＆マスターリーグ主力',
      recommendedFor: 'はがねレイド戦力を強化したい方、日曜メインで周回する方、まひるルガルガンやエーフィを夜でも進化させたい方に最適。',
    },
    moonPerks: {
      encounter: 'スペシャル背景付きルナアーラと出会えるタイムチャレンジ',
      effect: 'シャドーレイ効果時間2倍（砂3,000＋アメ3個で20分）— 夜ポケモン誘引＆満月効果',
      raidBonus: 'ルナアーラの伝説レイド勝利でアメ+5個',
      raidDay: 'ピックアップ伝説レイド日：2月27日（土）ルナアーラ',
      metaRole: 'あかつきのつばさネクロズマ＝ゴースト最強PvE＆マスターリーグ主力',
      recommendedFor: 'ゴースト最強アタッカーを求める方、リングマ→ガチグマを満月待ちなしで進化させたい方、土曜メイン周回に最適。',
    },
    recommendedProfileLabel: 'おすすめトレーナータイプ',
    unconfirmedVersionNote:
      '未確認事項：色違いソルガレオ／ルナアーラ初実装およびサン／ムーンエナジー（合体1回あたり1,000必要）の全枠復刻は未発表です。ウルトラネクロズマ・ゼラオラ・マギアナ・マーシャドーは未発表です。',
    silvallyBannerTitle: '両バージョン共通：タイプ：ヌル＆シルヴァディ初登場（伝説レイド＋マルチアタック）',
    silvallyBannerDesc:
      '公式確認：色違い実装のタイプ：ヌル（#772）が5★レイドに登場。相棒ハート20個＋アメ50個でシルヴァディ（#773）へ進化！メモリシャードで全17タイプのメモリディスクを入手し、フィールド効果「マルチアタック」で捕獲率＆対ウルトラビースト／ネクロズマ火力を強化！',
    habitatSectionTitle: '2. 4島ローテーション・ハビタット＆色違いターゲット管理',
    habitatSectionHint:
      'メレメレ・アーカラ・ウラウラ・ポニの4島を切り替えて、狙いたい色違いポケモンをタップして保存しましょう（ブラウザに自動保存）。',
    showAllMarkedBtn: (count) => `お気に入り色違い (${count})`,
    showIslandBtn: '4島タブへ戻る',
    clearShiniesBtn: 'すべて解除',
    oricorioCardLabel: '各島のオドリドリ',
    oricorioExpectedNote: 'オドリドリの4フォルムは4島に対応していますが、グローバル無課金枠の出現・タマゴ率は最終発表待ちです。',
    tapToMarkHint: 'ポケモンをタップして色違い狙いリストに追加・解除：',
    markedCountText: (count) => `${count} 匹を優先ターゲット登録中`,
    emptyMarkedText: 'まだ色違いターゲットが登録されていません。各島タブから狙いたいポケモンをタップしてください！',
    badges: {
      shinyDebut: '色違い初実装',
      egg10km: '10kmタマゴ・色違い初',
      raid5: '5★レイド',
      masterwork: '続行リサーチ色違い',
      regionalExpected: '地域限定（予想）',
      alolanForm: 'アローラのすがた',
      pvpMeta: 'PvP / 最強枠',
    },
    plannerSectionTitle: '3. 週末リソース計算機＆事前準備チェックリスト',
    plannerSectionHint:
      '2027年2月27〜28日の予定レイド数・タマゴ孵化数・プレイ時間を入力して必要アイテムと事前準備を確認しましょう。',
    ticketModeLabel: 'プレイ形態：',
    ticketFreeLabel: '無料参加（グローバル）',
    ticketPaidLabel: 'グローバルチケット（$14.99）',
    raidsSliderLabel: '週末の予定レイド数',
    eggsSliderLabel: '予定タマゴ孵化数',
    hoursSliderLabel: '合計プレイ時間（土日）',
    raidsUnit: '回',
    eggsUnit: '個',
    hoursUnit: '時間',
    metricPassesLabel: 'プレミアムレイドパス',
    metricPassesSub: (free) => `無料ジムパス計 ${free} 枚を差し引き済み`,
    metricIncubatorsLabel: 'スーパーふかそうち',
    metricIncubatorsSub: '10km色違いキュワワー狙い（無限孵化約4個除く）',
    metricBallsLabel: '推奨ボール備蓄数',
    metricBallsSub: 'ハイパー／スーパーボール目安（約65個/時間）',
    metricIncenseLabel: '必要なおこう数',
    metricIncenseSub: (hasTicket) =>
      hasTicket ? '公式確認：おこう効果2倍（2時間/個）' : '通常1時間/個（チケットなし）',
    metricFusionLabel: '予想合体エナジー（参考）',
    metricFusionSub: (fusions) => `約 ${fusions} 回分（1,000/回・復刻時の目安）`,
    metricDustLabel: 'フィールド効果 / 1時間',
    metricDustSub: (candy, bonusCandy) =>
      `＋アメ ${candy} 個（選択パス追加アメ：+${bonusCandy}）`,
    checklistTitle: '開催前チェックリスト（全8項目）',
    checklistSubtitle: '土曜10:00スタートまでに事前準備を済ませましょう。',
    checklistProgress: (done, total, pct) => `${done} / ${total}（${pct}%）`,
    checklistReset: 'リセット',
    checklistItems: {
      storage: {
        title: 'ポケモンボックスを400枠以上空ける',
        desc: '1時間ごとのハビタット切替で素早く整理できるよう検索文字列（age0&!色違い&!4*）を登録。',
        tag: 'ボックス',
      },
      ballsBerries: {
        title: 'ハイパーボール500個以上＆きのみ150個以上備蓄',
        desc: 'タイプ：ヌル・ソルガレオ・ルナアーラ・カプ系5★レイド用にきんのズリ＆ぎんのパイルを確保。',
        tag: '道具',
      },
      raidCounters: {
        title: '5★レイド対策パーティ作成（かくとう／ゴースト／あく）',
        desc: 'タイプ：ヌルはかくとう弱点、ルナアーラはゴースト・あく二重弱点（2.56倍）！',
        tag: 'レイド',
      },
      typeNullHearts: {
        title: 'タイプ：ヌル進化用のポフィン＆相棒ハート20個準備',
        desc: 'シルヴァディ進化には相棒ハート20個＋アメ50個が必要。ポフィンを使えば1日で達成可能！',
        tag: 'シルヴァディ',
      },
      eggSlots: {
        title: '土曜10:00直前に2kmタマゴで枠を空けやすくする',
        desc: '開始直後に10kmタマゴ（色違いキュワワー初登場）をすぐ拾える状態にしておきましょう。',
        tag: '10kmタマゴ',
      },
      versionChoice: {
        title: 'サンまたはムーンの分岐を事前決定',
        desc: '一度選ぶと変更不可。2倍フィールド効果と追加アメ+5の対象を自分の目的に合わせて選択。',
        tag: 'サン/ムーン',
      },
      adventureFuel: {
        title: '2倍フィールド効果用のほしのすな＆ネクロズマのアメ確保',
        desc: 'チケット特典の2倍効果なら1時間あたり砂9,000＋アメ9個（通常の半額）で維持可能！',
        tag: '効果維持',
      },
      megaLevel3: {
        title: 'メガレベル3（エスパー／はがね／ゴースト）をメガシンカ',
        desc: 'ソルガレオ・ルナアーラ・カプ・テテフ等の伝説レイド＆野生捕獲でアメXL獲得率アップ。',
        tag: 'アメXL',
      },
    },
    speedrunLabel: 'アローラツアー攻略のコツ',
    speedrunTip:
      '土曜はルナアーラとタイプ：ヌル5★レイドを集中周回し、初獲得したタイプ：ヌルに即ポフィンを与えて当日中にシルヴァディへ進化させましょう。日曜はソルガレオを重点周回し、エスパーのメガレベル3＋10kmタマゴ孵化で色違いキュワワー＆アメXLを最大化！',
  },
  ru: {
    badge: 'КОМПАНЬОН POKÉMON GO TOUR: ALOLA 2027',
    datesChip: 'Глобал: 27–28 фев 2027 • LA и Гаосюн: 19–21 фев',
    heroTitle: 'Планировщик GO Tour: Alola — Солнце vs Луна, 4 Острова и Подготовка',
    heroSubtitle:
      'Сравните ветки Sun (Солгалео) и Moon (Лунала), отметьте приоритетных Шайни в 4 островных биомах и рассчитайте пассы, инкубаторы и ресурсы на выходные.',
    kpiPathLabel: 'Выбранный путь',
    kpiShiniesLabel: 'Цели Шайни',
    kpiPrepLabel: 'Готовность',
    legendConfirmed: 'Официально подтверждено (GO Tour: Alola 2027)',
    legendExpected: 'Ожидается / не подтверждено для всех уровней',
    sunName: 'Sun (Солгалео)',
    moonName: 'Moon (Лунала)',
    versionSectionTitle: '1. Сравнение путей: Sun (Солгалео) vs. Moon (Лунала)',
    versionSectionHint:
      'Обладатели Глобального билета ($14.99) выбирают ветку Временного исследования: встреча со спецфоном, +5 конфет в рейдах и 2× длительность Adventure Effect.',
    selectSunBtn: 'Выбрать путь Sun',
    selectMoonBtn: 'Выбрать путь Moon',
    selectedPathTag: 'Выбранный путь',
    confirmedTag: 'Подтверждено',
    expectedTag: 'Не подтверждено / Ожидается',
    sunCardTitle: 'Версия Sun — Солгалео и Сумеречная Грива',
    sunCardSub: 'Путь Солнца • #1 Стальной PvE-атакер и дневные эволюции',
    moonCardTitle: 'Версия Moon — Лунала и Крылья Рассвета',
    moonCardSub: 'Путь Луны • #1 Призрачный PvE-атакер и Полнолуние всегда',
    sunPerks: {
      encounter: 'Гарантированный Солгалео со спецфоном (Timed Research)',
      effect: '2× длительность Sunsteel Strike (20 мин за 3 000 пыли + 3 конфеты) — дневные спавны и эволюции',
      raidBonus: '+5 доп. конфет за каждый 5★ рейд на Солгалео',
      raidDay: 'Главный день 5★ рейдов: Воскресенье, 28 фев (Солгалео)',
      metaRole: 'Dusk Mane Necrozma = #1 Стальной PvE-атакер и топ Мастер-лиги',
      recommendedFor: 'Лучший выбор для стальной рейд-команды, активных рейдов в воскресенье и дневных эволюций ночью (Midday Lycanroc, Espeon).',
    },
    moonPerks: {
      encounter: 'Гарантированная Лунала со спецфоном (Timed Research)',
      effect: '2× длительность Moongeist Beam (20 мин за 3 000 пыли + 3 конфеты) — ночные спавны и эффект Полнолуния',
      raidBonus: '+5 доп. конфет за каждый 5★ рейд на Луналу',
      raidDay: 'Главный день 5★ рейдов: Суббота, 27 фев (Лунала)',
      metaRole: 'Dawn Wings Necrozma = #1 Призрачный PvE-атакер и элита Мастер-лиги',
      recommendedFor: 'Лучший выбор для призрачной рейд-команды, мгновенной эволюции Ursaring → Ursaluna без ожидания полнолуния и рейдов в субботу.',
    },
    recommendedProfileLabel: 'Рекомендуемый профиль тренера',
    unconfirmedVersionNote:
      'Примечание (не подтверждено): Шайни Солгалео / Лунала и возвращение Solar/Lunar Fusion Energy (1 000 энергии на слияние) пока не подтверждены для всех уровней наград. Ultra Necrozma, Zeraora, Magearna и Marshadow НЕ подтверждены.',
    silvallyBannerTitle: 'Для обеих версий: Дебют Type: Null и Silvally (5★ рейды + Multi-Attack)',
    silvallyBannerDesc:
      'Подтверждено: Шайни-доступный Type: Null (#772) в 5★ рейдах → эволюция в Silvally (#773) за 20 сердец Бадди + 50 конфет. Собирайте Memory Shards для Memory Discs (17 типов) и используйте Adventure Effect Multi-Attack для буста ловли и урона по Ультрабистам и Некрозме!',
    habitatSectionTitle: '2. Ротация 4 островов и трекер приоритетных Шайни',
    habitatSectionHint:
      'Переключайтесь между 4 часовыми биомами Алолы и нажимайте на покемонов, чтобы отметить личные цели Шайни (сохраняется локально).',
    showAllMarkedBtn: (count) => `Мои Шайни-цели (${count})`,
    showIslandBtn: 'Назад к островам',
    clearShiniesBtn: 'Сбросить выбор',
    oricorioCardLabel: 'Островной стиль Орикорио',
    oricorioExpectedNote: 'Стили Орикорио соответствуют 4 островам — точные глобальные шансы без билета ожидают финального анонса.',
    tapToMarkHint: 'Нажмите на покемона, чтобы добавить или убрать из списка Шайни:',
    markedCountText: (count) => `Отмечено приоритетных целей: ${count}`,
    emptyMarkedText: 'Шайни-цели пока не выбраны. Вернитесь к вкладкам островов и отметьте нужных покемонов!',
    badges: {
      shinyDebut: 'Шайни-дебют',
      egg10km: '10 км Яйцо • Шайни',
      raid5: '5★ Рейд',
      masterwork: 'Masterwork Шайни',
      regionalExpected: 'Регионал (Ожидается)',
      alolanForm: 'Алольская форма',
      pvpMeta: 'PvP / Мета',
    },
    plannerSectionTitle: '3. Калькулятор ресурсов на выходные и чек-лист подготовки',
    plannerSectionHint:
      'Укажите план по рейдам, вылуплению яиц и часам игры 27–28 фев 2027, чтобы рассчитать пассы, инкубаторы и отслеживать готовность.',
    ticketModeLabel: 'Режим участия:',
    ticketFreeLabel: 'Бесплатный Глобал',
    ticketPaidLabel: 'Глобал Билет ($14.99)',
    raidsSliderLabel: 'Планируемые рейды за выходные',
    eggsSliderLabel: 'Планируемые яйца',
    hoursSliderLabel: 'Часы активной игры (Сб + Вс)',
    raidsUnit: 'рейдов',
    eggsUnit: 'яиц',
    hoursUnit: 'ч',
    metricPassesLabel: 'Премиум рейд-пассы',
    metricPassesSub: (free) => `с учётом ${free} бесплатных дневных пассов`,
    metricIncubatorsLabel: 'Супер-инкубаторы',
    metricIncubatorsSub: 'для 10 км Шайни Комфи (сверх ~4 в бесконечном)',
    metricBallsLabel: 'Запас Покеболов',
    metricBallsSub: 'Ультра / Грейт болы на активный фарм (~65/ч)',
    metricIncenseLabel: 'Ладан (Incense)',
    metricIncenseSub: (hasTicket) =>
      hasTicket ? 'Подтверждено: 2× длительность ладана (2 ч/шт)' : 'Стандарт 1 ч/шт (без билета)',
    metricFusionLabel: 'Прогноз Fusion Energy',
    metricFusionSub: (fusions) => `≈ ${fusions} слиян. (1 000/шт • если рейды вернутся)`,
    metricDustLabel: 'Adventure Effect / 1 ч',
    metricDustSub: (candy, bonusCandy) =>
      `+ ${candy} конф. (бонус пути: +${bonusCandy} конф.)`,
    checklistTitle: 'Чек-лист подготовки (8 шагов)',
    checklistSubtitle: 'Отмечайте выполненные пункты до старта в субботу в 10:00.',
    checklistProgress: (done, total, pct) => `${done} / ${total} (${pct}%)`,
    checklistReset: 'Сброс',
    checklistItems: {
      storage: {
        title: 'Освободить 400+ слотов в хранилище покемонов',
        desc: 'Подготовьте строку поиска (age0&!shiny&!4*) для быстрой чистки между часовыми биомами.',
        tag: 'Бокс',
      },
      ballsBerries: {
        title: 'Накопить 500+ Ультра/Грейт болов и 150+ ягод',
        desc: 'Запасите Golden Razz и Silver Pinap для 5★ рейдов (Type: Null, Солгалео, Лунала, Тапу).',
        tag: 'Сумка',
      },
      raidCounters: {
        title: 'Собрать команды на 5★ рейды (Боевые / Призраки / Тьма)',
        desc: 'Type: Null слаб к Боевым; Солгалео — к Огню/Земле/Призракам/Тьме; у Луналы 4× слабость к Призракам и Тьме.',
        tag: 'Рейды',
      },
      typeNullHearts: {
        title: 'Подготовить Поффины и план на 20 сердец Бадди',
        desc: 'Эволюция Type: Null → Silvally требует 20 сердец Бадди + 50 конфет — с Поффином это реально за 1 день!',
        tag: 'Silvally',
      },
      eggSlots: {
        title: 'Очистить слоты яиц 2 км яйцами до 10:00 субботы',
        desc: 'Сразу после старта в 10:00 собирайте 10 км яйца ради дебюта Шайни Комфи.',
        tag: '10 км Комфи',
      },
      versionChoice: {
        title: 'Выбрать путь Sun или Moon до получения шага 1',
        desc: 'Выбор Sun (Солгалео) или Moon (Лунала) необратим и закрепляет 2× Adventure Effect и +5 конфет.',
        tag: 'Sun / Moon',
      },
      adventureFuel: {
        title: 'Запасти пыль и конфеты Некрозмы для 2× эффектов',
        desc: 'С 2× длительностью 1 час Sunsteel Strike / Moongeist Beam стоит всего 9 000 пыли + 9 конфет.',
        tag: 'Эффекты',
      },
      megaLevel3: {
        title: 'Активировать Мега 3-го уровня (Псих / Сталь / Призрак)',
        desc: 'Мега 3-го уровня даёт бонусные Candy XL в рейдах Солгалео, Луналы, Тапу Леле и диких спавнах.',
        tag: 'Candy XL',
      },
    },
    speedrunLabel: 'СТРАТЕГИЯ ALOLA TOUR',
    speedrunTip:
      'В субботу фокусируйтесь на 5★ рейдах Луналы и Type: Null (сразу ставьте Type: Null в Бадди с Поффином ради 20 сердец для Silvally!), в воскресенье переходите на Солгалео. Держите активным Психического Мега 3-го уровня для Candy XL и крутите 10 км яйца ради Шайни Комфи!',
  },
};

function readStoredState(): Partial<StoredAlolaState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ALOLA_TOUR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const validIslands: AlolaIslandId[] = ['melemele', 'akala', 'ulaula', 'poni'];
    const checklist: AlolaChecklistState = { ...DEFAULT_ALOLA_CHECKLIST };
    if (parsed.checklist && typeof parsed.checklist === 'object') {
      for (const key of ALOLA_CHECKLIST_KEYS) {
        checklist[key] = Boolean(parsed.checklist[key]);
      }
    }

    return {
      version: parsed.version === 'moon' ? 'moon' : 'sun',
      activeIsland: validIslands.includes(parsed.activeIsland) ? parsed.activeIsland : 'melemele',
      markedShinies: Array.isArray(parsed.markedShinies)
        ? parsed.markedShinies.filter((item: unknown): item is string => typeof item === 'string')
        : [],
      plannedRaids:
        typeof parsed.plannedRaids === 'number' ? clampNumber(parsed.plannedRaids, 0, 60) : 20,
      plannedEggs:
        typeof parsed.plannedEggs === 'number' ? clampNumber(parsed.plannedEggs, 0, 60) : 18,
      playHours:
        typeof parsed.playHours === 'number' ? clampNumber(parsed.playHours, 2, 16) : 12,
      hasGlobalTicket:
        typeof parsed.hasGlobalTicket === 'boolean' ? parsed.hasGlobalTicket : true,
      checklist,
    };
  } catch {
    return {};
  }
}

export const AlolaTourInteractiveWidget: React.FC<AlolaTourInteractiveWidgetProps> = ({ lang }) => {
  const copy = COPY[lang] || COPY.en;
  const initial = useMemo(() => readStoredState(), []);

  const [selectedVersion, setSelectedVersion] = useState<VersionPath>(initial.version ?? 'sun');
  const [activeIsland, setActiveIsland] = useState<AlolaIslandId>(
    initial.activeIsland ?? 'melemele'
  );
  const [showOnlyMarked, setShowOnlyMarked] = useState<boolean>(false);
  const [markedShinies, setMarkedShinies] = useState<string[]>(initial.markedShinies ?? []);
  const [plannedRaids, setPlannedRaids] = useState<number>(initial.plannedRaids ?? 20);
  const [plannedEggs, setPlannedEggs] = useState<number>(initial.plannedEggs ?? 18);
  const [playHours, setPlayHours] = useState<number>(initial.playHours ?? 12);
  const [hasGlobalTicket, setHasGlobalTicket] = useState<boolean>(
    initial.hasGlobalTicket ?? true
  );
  const [checklist, setChecklist] = useState<AlolaChecklistState>(
    initial.checklist ?? { ...DEFAULT_ALOLA_CHECKLIST }
  );

  // Persist interactive state in localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: StoredAlolaState = {
        version: selectedVersion,
        activeIsland,
        markedShinies,
        plannedRaids,
        plannedEggs,
        playHours,
        hasGlobalTicket,
        checklist,
      };
      window.localStorage.setItem(ALOLA_TOUR_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore private browsing quota errors
    }
  }, [
    selectedVersion,
    activeIsland,
    markedShinies,
    plannedRaids,
    plannedEggs,
    playHours,
    hasGlobalTicket,
    checklist,
  ]);

  const allTrackablePokemon = useMemo(() => {
    const map = new Map<string, AlolaHabitatPokemon>();
    for (const island of ALOLA_ISLANDS) {
      map.set(island.oricorio.id, island.oricorio);
      for (const spawn of island.spawns) {
        if (!map.has(spawn.id)) {
          map.set(spawn.id, spawn);
        }
      }
    }
    return map;
  }, []);

  const currentIslandData = useMemo(
    () => ALOLA_ISLANDS.find((i) => i.id === activeIsland) || ALOLA_ISLANDS[0],
    [activeIsland]
  );

  const markedSet = useMemo(() => new Set(markedShinies), [markedShinies]);

  const markedPokemonList = useMemo(() => {
    const list: AlolaHabitatPokemon[] = [];
    for (const id of markedShinies) {
      const found = allTrackablePokemon.get(id);
      if (found) list.push(found);
    }
    return list;
  }, [markedShinies, allTrackablePokemon]);

  const resources = useMemo(
    () =>
      calculateAlolaWeekendResources({
        plannedRaids,
        plannedEggs,
        playHours,
        hasGlobalTicket,
        selectedVersion,
      }),
    [plannedRaids, plannedEggs, playHours, hasGlobalTicket, selectedVersion]
  );

  const completedChecklistCount = useMemo(
    () => ALOLA_CHECKLIST_KEYS.filter((k) => checklist[k]).length,
    [checklist]
  );
  const checklistPct = Math.round((completedChecklistCount / ALOLA_CHECKLIST_KEYS.length) * 100);

  const toggleShinyTarget = (id: string) => {
    setMarkedShinies((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleChecklistItem = (key: AlolaChecklistKey) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetChecklist = () => {
    setChecklist({ ...DEFAULT_ALOLA_CHECKLIST });
  };

  const resolvePokemonChipArtwork = (pokemon: AlolaHabitatPokemon, isMarked: boolean): string => {
    if (pokemon.artworkId) {
      return getOfficialArtworkUrl(pokemon.artworkId, isMarked);
    }
    return getPokemonIconUrl(pokemon.name, isMarked);
  };

  const resolvePokemonChipName = (pokemon: AlolaHabitatPokemon): string => {
    if (pokemon.customLabel) {
      return pokemon.customLabel[lang] || pokemon.customLabel.en;
    }
    return getPokemonName(pokemon.name, lang);
  };

  const handleChipImgError = (
    img: HTMLImageElement,
    pokemon: AlolaHabitatPokemon,
    isMarked: boolean
  ) => {
    if (pokemon.artworkId) {
      if (!img.getAttribute('data-fb-oricorio-normal')) {
        img.setAttribute('data-fb-oricorio-normal', 'true');
        img.src = getOfficialArtworkUrl(pokemon.artworkId, false);
        return;
      }
      if (!img.getAttribute('data-fb-oricorio-base')) {
        img.setAttribute('data-fb-oricorio-base', 'true');
        img.src = getOfficialArtworkUrl(741, false);
        return;
      }
      img.onerror = null;
      img.src = LOCAL_POKEBALL_FALLBACK;
      return;
    }
    handlePokemonImageError(img, pokemon.name, isMarked);
  };

  const formatNumber = (val: number): string => {
    const locale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
    return val.toLocaleString(locale);
  };

  return (
    <div className="alola-tour-widget" data-testid="alola-tour-widget">
      {/* HERO HEADER */}
      <section className="atw-hero-header">
        <div className="atw-hero-top">
          <div className="atw-hero-copy">
            <div className="atw-badge-row">
              <span className="atw-badge-pill">
                <Sparkles size={14} aria-hidden="true" />
                <span>{copy.badge}</span>
              </span>
              <span className="atw-dates-pill">
                <Clock size={13} aria-hidden="true" />
                <span>{copy.datesChip}</span>
              </span>
            </div>
            <h2>{copy.heroTitle}</h2>
            <p>{copy.heroSubtitle}</p>
          </div>

          <div className="atw-hero-kpis">
            <div className={`atw-kpi-pill ${selectedVersion === 'sun' ? 'is-sun' : 'is-moon'}`}>
              <span className="atw-kpi-label">{copy.kpiPathLabel}</span>
              <strong className="atw-kpi-val" data-testid="alola-kpi-path">
                {selectedVersion === 'sun' ? copy.sunName : copy.moonName}
              </strong>
            </div>
            <div className="atw-kpi-pill">
              <span className="atw-kpi-label">{copy.kpiShiniesLabel}</span>
              <strong className="atw-kpi-val gold" data-testid="alola-kpi-shinies">
                {markedShinies.length}
              </strong>
            </div>
            <div className="atw-kpi-pill">
              <span className="atw-kpi-label">{copy.kpiPrepLabel}</span>
              <strong className="atw-kpi-val emerald" data-testid="alola-kpi-prep">
                {checklistPct}%
              </strong>
            </div>
          </div>
        </div>

        <div className="atw-legend-strip">
          <span className="atw-legend-item confirmed">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{copy.legendConfirmed}</span>
          </span>
          <span className="atw-legend-item expected">
            <AlertCircle size={14} aria-hidden="true" />
            <span>{copy.legendExpected}</span>
          </span>
        </div>
      </section>

      {/* SECTION 1: SUN VS MOON VERSION PATH COMPARATOR */}
      <section className="atw-card-panel" aria-labelledby="alola-version-heading">
        <div className="atw-panel-header">
          <div className="atw-panel-title">
            <Sun size={20} className="atw-sun-icon" aria-hidden="true" />
            <h3 id="alola-version-heading">{copy.versionSectionTitle}</h3>
          </div>
          <span className="atw-status-chip confirmed">
            <ShieldCheck size={13} aria-hidden="true" />
            <span>{copy.confirmedTag}</span>
          </span>
        </div>
        <p className="atw-panel-hint">{copy.versionSectionHint}</p>

        <div className="atw-version-grid">
          {/* SUN CARD */}
          <article
            className={`atw-version-card is-sun ${selectedVersion === 'sun' ? 'selected' : ''}`}
            data-testid="version-card-sun"
            data-selected={selectedVersion === 'sun' ? 'true' : 'false'}
          >
            <div className="atw-version-card-head">
              <div className="atw-version-title-wrap">
                <span className="atw-version-icon-badge sun">
                  <Sun size={18} aria-hidden="true" />
                </span>
                <div>
                  <h4>{copy.sunCardTitle}</h4>
                  <span className="atw-version-sub">{copy.sunCardSub}</span>
                </div>
              </div>
              {selectedVersion === 'sun' && (
                <span className="atw-selected-pill sun">{copy.selectedPathTag}</span>
              )}
            </div>

            <div className="atw-version-sprites">
              <div className="atw-sprite-box sun">
                <img
                  src={getPokemonIconUrl('Solgaleo', false)}
                  alt={getPokemonName('Solgaleo', lang)}
                  loading="lazy"
                  onError={(e) => handlePokemonImageError(e.currentTarget, 'Solgaleo', false)}
                />
                <span>{getPokemonName('Solgaleo', lang)}</span>
              </div>
              <div className="atw-sprite-box sun">
                <img
                  src={getPokemonIconUrl('Dusk Mane Necrozma', false)}
                  alt={getPokemonName('Dusk Mane Necrozma', lang)}
                  loading="lazy"
                  onError={(e) =>
                    handlePokemonImageError(e.currentTarget, 'Dusk Mane Necrozma', false)
                  }
                />
                <span>{getPokemonName('Dusk Mane Necrozma', lang)}</span>
              </div>
            </div>

            <ul className="atw-perk-list">
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['ticket-pass']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.sunPerks.encounter}</span>
              </li>
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['stardust']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.sunPerks.effect}</span>
              </li>
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['rare-candy']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.sunPerks.raidBonus}</span>
              </li>
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['premium-battle-pass']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.sunPerks.raidDay}</span>
              </li>
              <li>
                <Swords size={16} className="atw-sun-icon atw-inline-lucide" aria-hidden="true" />
                <span>{copy.sunPerks.metaRole}</span>
              </li>
            </ul>

            <div className="atw-profile-box sun">
              <strong>{copy.recommendedProfileLabel}:</strong>
              <span>{copy.sunPerks.recommendedFor}</span>
            </div>

            <button
              type="button"
              className={`atw-select-version-btn sun ${selectedVersion === 'sun' ? 'active' : ''}`}
              aria-pressed={selectedVersion === 'sun'}
              data-testid="select-sun-btn"
              onClick={() => setSelectedVersion('sun')}
            >
              <Sun size={16} aria-hidden="true" />
              <span>{selectedVersion === 'sun' ? copy.selectedPathTag : copy.selectSunBtn}</span>
            </button>
          </article>

          {/* MOON CARD */}
          <article
            className={`atw-version-card is-moon ${selectedVersion === 'moon' ? 'selected' : ''}`}
            data-testid="version-card-moon"
            data-selected={selectedVersion === 'moon' ? 'true' : 'false'}
          >
            <div className="atw-version-card-head">
              <div className="atw-version-title-wrap">
                <span className="atw-version-icon-badge moon">
                  <Moon size={18} aria-hidden="true" />
                </span>
                <div>
                  <h4>{copy.moonCardTitle}</h4>
                  <span className="atw-version-sub">{copy.moonCardSub}</span>
                </div>
              </div>
              {selectedVersion === 'moon' && (
                <span className="atw-selected-pill moon">{copy.selectedPathTag}</span>
              )}
            </div>

            <div className="atw-version-sprites">
              <div className="atw-sprite-box moon">
                <img
                  src={getPokemonIconUrl('Lunala', false)}
                  alt={getPokemonName('Lunala', lang)}
                  loading="lazy"
                  onError={(e) => handlePokemonImageError(e.currentTarget, 'Lunala', false)}
                />
                <span>{getPokemonName('Lunala', lang)}</span>
              </div>
              <div className="atw-sprite-box moon">
                <img
                  src={getPokemonIconUrl('Dawn Wings Necrozma', false)}
                  alt={getPokemonName('Dawn Wings Necrozma', lang)}
                  loading="lazy"
                  onError={(e) =>
                    handlePokemonImageError(e.currentTarget, 'Dawn Wings Necrozma', false)
                  }
                />
                <span>{getPokemonName('Dawn Wings Necrozma', lang)}</span>
              </div>
            </div>

            <ul className="atw-perk-list">
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['ticket-pass']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.moonPerks.encounter}</span>
              </li>
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['stardust']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.moonPerks.effect}</span>
              </li>
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['rare-candy']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.moonPerks.raidBonus}</span>
              </li>
              <li>
                <img
                  src={LOCAL_ITEM_ICON_MAP['premium-battle-pass']}
                  alt=""
                  className="atw-item-mini-icon"
                />
                <span>{copy.moonPerks.raidDay}</span>
              </li>
              <li>
                <Swords size={16} className="atw-moon-icon atw-inline-lucide" aria-hidden="true" />
                <span>{copy.moonPerks.metaRole}</span>
              </li>
            </ul>

            <div className="atw-profile-box moon">
              <strong>{copy.recommendedProfileLabel}:</strong>
              <span>{copy.moonPerks.recommendedFor}</span>
            </div>

            <button
              type="button"
              className={`atw-select-version-btn moon ${selectedVersion === 'moon' ? 'active' : ''}`}
              aria-pressed={selectedVersion === 'moon'}
              data-testid="select-moon-btn"
              onClick={() => setSelectedVersion('moon')}
            >
              <Moon size={16} aria-hidden="true" />
              <span>{selectedVersion === 'moon' ? copy.selectedPathTag : copy.selectMoonBtn}</span>
            </button>
          </article>
        </div>

        {/* Shared Type: Null & Silvally Debut Callout */}
        <div className="atw-silvally-banner">
          <div className="atw-silvally-sprites">
            <img
              src={getPokemonIconUrl('Type: Null', false)}
              alt={getPokemonName('Type: Null', lang)}
              loading="lazy"
              onError={(e) => handlePokemonImageError(e.currentTarget, 'Type: Null', false)}
            />
            <img
              src={getPokemonIconUrl('Silvally', false)}
              alt={getPokemonName('Silvally', lang)}
              loading="lazy"
              onError={(e) => handlePokemonImageError(e.currentTarget, 'Silvally', false)}
            />
          </div>
          <div className="atw-silvally-copy">
            <div className="atw-silvally-title-row">
              <Heart size={15} className="atw-emerald-icon" aria-hidden="true" />
              <strong>{copy.silvallyBannerTitle}</strong>
            </div>
            <p>{copy.silvallyBannerDesc}</p>
          </div>
        </div>

        {/* Honest Unconfirmed / Projected Disclosure */}
        <div className="atw-unconfirmed-note" role="note">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{copy.unconfirmedVersionNote}</span>
        </div>
      </section>

      {/* SECTION 2: 4-ISLAND HABITAT ROTATION & PRIORITY SHINY HUNT TRACKER */}
      <section className="atw-card-panel" aria-labelledby="alola-habitat-heading">
        <div className="atw-panel-header">
          <div className="atw-panel-title">
            <Compass size={20} className="atw-cyan-icon" aria-hidden="true" />
            <h3 id="alola-habitat-heading">{copy.habitatSectionTitle}</h3>
          </div>
          <div className="atw-habitat-actions">
            <button
              type="button"
              className={`atw-filter-pill-btn ${showOnlyMarked ? 'active' : ''}`}
              aria-pressed={showOnlyMarked}
              data-testid="toggle-marked-filter"
              onClick={() => setShowOnlyMarked((prev) => !prev)}
            >
              <Filter size={14} aria-hidden="true" />
              <span>
                {showOnlyMarked
                  ? copy.showIslandBtn
                  : copy.showAllMarkedBtn(markedShinies.length)}
              </span>
            </button>
            <button
              type="button"
              className="atw-mini-reset-btn"
              disabled={markedShinies.length === 0}
              data-testid="clear-shinies-btn"
              onClick={() => setMarkedShinies([])}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{copy.clearShiniesBtn}</span>
            </button>
          </div>
        </div>
        <p className="atw-panel-hint">{copy.habitatSectionHint}</p>

        {/* 4 Island Tabs */}
        <div className="atw-island-tabs" role="tablist" aria-label={copy.habitatSectionTitle}>
          {ALOLA_ISLANDS.map((island) => {
            const isActive = !showOnlyMarked && activeIsland === island.id;
            const islandMarkedCount = [island.oricorio, ...island.spawns].filter((p) =>
              markedSet.has(p.id)
            ).length;
            return (
              <button
                key={island.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`island-tab-${island.id}`}
                className={`atw-island-tab ${isActive ? 'active' : ''}`}
                style={{ '--island-accent': island.accentColor } as React.CSSProperties}
                onClick={() => {
                  setShowOnlyMarked(false);
                  setActiveIsland(island.id);
                }}
              >
                <span className="atw-island-dot" style={{ backgroundColor: island.accentColor }} />
                <span className="atw-island-tab-name">{island.islandName[lang]}</span>
                {islandMarkedCount > 0 && (
                  <span className="atw-island-tab-count">{islandMarkedCount}</span>
                )}
              </button>
            );
          })}
        </div>

        {showOnlyMarked ? (
          <div className="atw-marked-view" data-testid="marked-shinies-view">
            <div className="atw-marked-header">
              <strong>{copy.markedCountText(markedPokemonList.length)}</strong>
            </div>
            {markedPokemonList.length === 0 ? (
              <div className="atw-empty-marked">{copy.emptyMarkedText}</div>
            ) : (
              <div className="atw-spawn-grid">
                {markedPokemonList.map((pokemon) => {
                  const displayName = resolvePokemonChipName(pokemon);
                  return (
                    <button
                      key={pokemon.id}
                      type="button"
                      className="atw-spawn-chip marked"
                      aria-pressed={true}
                      data-testid={`shiny-chip-${pokemon.id}`}
                      onClick={() => toggleShinyTarget(pokemon.id)}
                    >
                      <span className="atw-shiny-star-icon" aria-hidden="true">
                        <Star size={14} fill="currentColor" />
                      </span>
                      <img
                        src={resolvePokemonChipArtwork(pokemon, true)}
                        alt={displayName}
                        className="atw-spawn-sprite"
                        loading="lazy"
                        onError={(e) => handleChipImgError(e.currentTarget, pokemon, true)}
                      />
                      <span className="atw-spawn-name">{displayName}</span>
                      {pokemon.badge && (
                        <span
                          className={`atw-spawn-tag ${
                            pokemon.confirmed === false ? 'expected' : 'confirmed'
                          }`}
                        >
                          {copy.badges[pokemon.badge]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div
            className="atw-island-content"
            role="tabpanel"
            data-testid={`island-panel-${currentIslandData.id}`}
          >
            <div className="atw-island-banner">
              <div className="atw-island-banner-text">
                <div className="atw-island-heading-row">
                  <span
                    className="atw-island-badge"
                    style={{ borderColor: currentIslandData.accentColor }}
                  >
                    {currentIslandData.islandName[lang]}
                  </span>
                  <h4>{currentIslandData.habitatTitle[lang]}</h4>
                </div>
                <p>{currentIslandData.themeSubtitle[lang]}</p>
              </div>

              {/* Island Oricorio Highlight Chip */}
              {(() => {
                const oricorio = currentIslandData.oricorio;
                const isMarked = markedSet.has(oricorio.id);
                const label = resolvePokemonChipName(oricorio);
                return (
                  <button
                    type="button"
                    className={`atw-oricorio-card ${isMarked ? 'marked' : ''}`}
                    aria-pressed={isMarked}
                    data-testid={`shiny-chip-${oricorio.id}`}
                    onClick={() => toggleShinyTarget(oricorio.id)}
                  >
                    <img
                      src={resolvePokemonChipArtwork(oricorio, isMarked)}
                      alt={label}
                      className="atw-oricorio-sprite"
                      loading="lazy"
                      onError={(e) => handleChipImgError(e.currentTarget, oricorio, isMarked)}
                    />
                    <div className="atw-oricorio-info">
                      <span className="atw-oricorio-eyebrow">
                        {copy.oricorioCardLabel} • {copy.expectedTag}
                      </span>
                      <strong>{label}</strong>
                      <span className="atw-oricorio-note">{copy.oricorioExpectedNote}</span>
                    </div>
                    <span className="atw-oricorio-star" aria-hidden="true">
                      <Star size={16} fill={isMarked ? 'currentColor' : 'none'} />
                    </span>
                  </button>
                );
              })()}
            </div>

            <div className="atw-tap-hint-row">
              <img
                src={LOCAL_ITEM_ICON_MAP['shiny-sparkle']}
                alt=""
                className="atw-item-mini-icon"
              />
              <span>{copy.tapToMarkHint}</span>
              <span className="atw-marked-inline-pill" data-testid="habitat-marked-count">
                {copy.markedCountText(markedShinies.length)}
              </span>
            </div>

            <div className="atw-spawn-grid">
              {currentIslandData.spawns.map((pokemon) => {
                const isMarked = markedSet.has(pokemon.id);
                const displayName = resolvePokemonChipName(pokemon);
                return (
                  <button
                    key={pokemon.id}
                    type="button"
                    className={`atw-spawn-chip ${isMarked ? 'marked' : ''}`}
                    aria-pressed={isMarked}
                    data-testid={`shiny-chip-${pokemon.id}`}
                    onClick={() => toggleShinyTarget(pokemon.id)}
                  >
                    <span className="atw-shiny-star-icon" aria-hidden="true">
                      <Star size={14} fill={isMarked ? 'currentColor' : 'none'} />
                    </span>
                    <img
                      src={resolvePokemonChipArtwork(pokemon, isMarked)}
                      alt={displayName}
                      className="atw-spawn-sprite"
                      loading="lazy"
                      onError={(e) => handleChipImgError(e.currentTarget, pokemon, isMarked)}
                    />
                    <span className="atw-spawn-name">{displayName}</span>
                    {pokemon.badge && (
                      <span
                        className={`atw-spawn-tag ${
                          pokemon.badge === 'shinyDebut' ||
                          pokemon.badge === 'egg10km' ||
                          pokemon.badge === 'masterwork'
                            ? 'debut'
                            : 'confirmed'
                        }`}
                      >
                        {copy.badges[pokemon.badge]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 3: WEEKEND RESOURCE PLANNER & PREP CHECKLIST */}
      <section className="atw-card-panel" aria-labelledby="alola-planner-heading">
        <div className="atw-panel-header">
          <div className="atw-panel-title">
            <Backpack size={20} className="atw-purple-icon" aria-hidden="true" />
            <h3 id="alola-planner-heading">{copy.plannerSectionTitle}</h3>
          </div>
        </div>
        <p className="atw-panel-hint">{copy.plannerSectionHint}</p>

        <div className="atw-planner-grid">
          {/* LEFT: RESOURCE PLANNER */}
          <div className="atw-planner-column">
            {/* Ticket Mode Toggle */}
            <div className="atw-ticket-toggle-row">
              <span className="atw-ticket-label">
                <Ticket size={15} aria-hidden="true" />
                <span>{copy.ticketModeLabel}</span>
              </span>
              <div className="atw-ticket-pills">
                <button
                  type="button"
                  className={`atw-ticket-btn ${!hasGlobalTicket ? 'active' : ''}`}
                  aria-pressed={!hasGlobalTicket}
                  data-testid="ticket-mode-free"
                  onClick={() => setHasGlobalTicket(false)}
                >
                  {copy.ticketFreeLabel}
                </button>
                <button
                  type="button"
                  className={`atw-ticket-btn ${hasGlobalTicket ? 'active' : ''}`}
                  aria-pressed={hasGlobalTicket}
                  data-testid="ticket-mode-paid"
                  onClick={() => setHasGlobalTicket(true)}
                >
                  {copy.ticketPaidLabel}
                </button>
              </div>
            </div>

            {/* Sliders */}
            <div className="atw-sliders-stack">
              <div className="atw-slider-card">
                <div className="atw-slider-head">
                  <label htmlFor="alola-raids-slider">
                    <Swords size={14} aria-hidden="true" />
                    <span>{copy.raidsSliderLabel}</span>
                  </label>
                  <strong className="atw-slider-val" data-testid="planned-raids-val">
                    {plannedRaids} {copy.raidsUnit}
                  </strong>
                </div>
                <input
                  id="alola-raids-slider"
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={plannedRaids}
                  onChange={(e) => setPlannedRaids(clampNumber(Number(e.target.value), 0, 60))}
                  className="atw-range-input"
                />
              </div>

              <div className="atw-slider-card">
                <div className="atw-slider-head">
                  <label htmlFor="alola-eggs-slider">
                    <Egg size={14} aria-hidden="true" />
                    <span>{copy.eggsSliderLabel}</span>
                  </label>
                  <strong className="atw-slider-val" data-testid="planned-eggs-val">
                    {plannedEggs} {copy.eggsUnit}
                  </strong>
                </div>
                <input
                  id="alola-eggs-slider"
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={plannedEggs}
                  onChange={(e) => setPlannedEggs(clampNumber(Number(e.target.value), 0, 60))}
                  className="atw-range-input"
                />
              </div>

              <div className="atw-slider-card">
                <div className="atw-slider-head">
                  <label htmlFor="alola-hours-slider">
                    <Clock size={14} aria-hidden="true" />
                    <span>{copy.hoursSliderLabel}</span>
                  </label>
                  <strong className="atw-slider-val" data-testid="planned-hours-val">
                    {playHours} {copy.hoursUnit}
                  </strong>
                </div>
                <input
                  id="alola-hours-slider"
                  type="range"
                  min={2}
                  max={16}
                  step={1}
                  value={playHours}
                  onChange={(e) => setPlayHours(clampNumber(Number(e.target.value), 2, 16))}
                  className="atw-range-input"
                />
              </div>
            </div>

            {/* Computed Resource Output Cards */}
            <div className="atw-metrics-grid">
              <div className="atw-metric-card highlight">
                <img
                  src={LOCAL_ITEM_ICON_MAP['premium-battle-pass']}
                  alt=""
                  className="atw-metric-icon"
                />
                <div className="atw-metric-body">
                  <span className="atw-metric-label">{copy.metricPassesLabel}</span>
                  <strong className="atw-metric-value" data-testid="calc-premium-passes">
                    {resources.premiumPassesNeeded}
                  </strong>
                  <span className="atw-metric-sub">
                    {copy.metricPassesSub(resources.freeRaidPasses)}
                  </span>
                </div>
              </div>

              <div className="atw-metric-card">
                <img
                  src={LOCAL_ITEM_ICON_MAP['super-incubator']}
                  alt=""
                  className="atw-metric-icon"
                />
                <div className="atw-metric-body">
                  <span className="atw-metric-label">{copy.metricIncubatorsLabel}</span>
                  <strong className="atw-metric-value" data-testid="calc-super-incubators">
                    {resources.superIncubatorsNeeded}
                  </strong>
                  <span className="atw-metric-sub">{copy.metricIncubatorsSub}</span>
                </div>
              </div>

              <div className="atw-metric-card">
                <img
                  src={LOCAL_ITEM_ICON_MAP['poke-ball']}
                  alt=""
                  className="atw-metric-icon"
                />
                <div className="atw-metric-body">
                  <span className="atw-metric-label">{copy.metricBallsLabel}</span>
                  <strong className="atw-metric-value" data-testid="calc-balls">
                    {formatNumber(resources.recommendedBalls)}
                  </strong>
                  <span className="atw-metric-sub">{copy.metricBallsSub}</span>
                </div>
              </div>

              <div className="atw-metric-card">
                <img
                  src={LOCAL_ITEM_ICON_MAP['incense']}
                  alt=""
                  className="atw-metric-icon"
                />
                <div className="atw-metric-body">
                  <span className="atw-metric-label">{copy.metricIncenseLabel}</span>
                  <strong className="atw-metric-value" data-testid="calc-incense">
                    {resources.incenseNeeded}
                  </strong>
                  <span className="atw-metric-sub">
                    {copy.metricIncenseSub(hasGlobalTicket)}
                  </span>
                </div>
              </div>

              <div className="atw-metric-card">
                <img
                  src={LOCAL_ITEM_ICON_MAP['stardust']}
                  alt=""
                  className="atw-metric-icon"
                />
                <div className="atw-metric-body">
                  <span className="atw-metric-label">{copy.metricDustLabel}</span>
                  <strong className="atw-metric-value gold" data-testid="calc-adventure-dust">
                    {formatNumber(resources.adventureEffectDustFor1Hr)}
                  </strong>
                  <span className="atw-metric-sub">
                    {copy.metricDustSub(
                      resources.adventureEffectCandyFor1Hr,
                      resources.bonusVersionCandy
                    )}
                  </span>
                </div>
              </div>

              <div className="atw-metric-card expected-border">
                <img
                  src={LOCAL_ITEM_ICON_MAP['mega-energy']}
                  alt=""
                  className="atw-metric-icon"
                />
                <div className="atw-metric-body">
                  <span className="atw-metric-label">{copy.metricFusionLabel}</span>
                  <strong className="atw-metric-value" data-testid="calc-fusion-energy">
                    {formatNumber(resources.projectedFusionEnergy)}
                  </strong>
                  <span className="atw-metric-sub">
                    {copy.metricFusionSub(resources.projectedFusionsUnlocked)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: PRE-EVENT CHECKLIST */}
          <div className="atw-checklist-column">
            <div className="atw-checklist-head">
              <div>
                <h4>{copy.checklistTitle}</h4>
                <p className="atw-checklist-sub">{copy.checklistSubtitle}</p>
              </div>
              <div className="atw-checklist-head-actions">
                <span className="atw-progress-chip" data-testid="alola-checklist-progress">
                  {copy.checklistProgress(
                    completedChecklistCount,
                    ALOLA_CHECKLIST_KEYS.length,
                    checklistPct
                  )}
                </span>
                <button
                  type="button"
                  className="atw-mini-reset-btn"
                  disabled={completedChecklistCount === 0}
                  data-testid="reset-checklist-btn"
                  onClick={resetChecklist}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>{copy.checklistReset}</span>
                </button>
              </div>
            </div>

            <div
              className="atw-progress-track"
              role="progressbar"
              aria-valuenow={checklistPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="atw-progress-fill"
                style={{ width: `${checklistPct}%` }}
                data-testid="alola-checklist-bar"
              />
            </div>

            <div className="atw-checklist-list">
              {ALOLA_CHECKLIST_KEYS.map((key) => {
                const item = copy.checklistItems[key];
                const isChecked = checklist[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className={`atw-checklist-item ${isChecked ? 'checked' : ''}`}
                    aria-pressed={isChecked}
                    data-testid={`alola-check-${key}`}
                    onClick={() => toggleChecklistItem(key)}
                  >
                    <span className="atw-check-indicator" aria-hidden="true">
                      {isChecked ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                    </span>
                    <div className="atw-check-body">
                      <div className="atw-check-title-row">
                        <strong>{item.title}</strong>
                        <span className="atw-check-tag">{item.tag}</span>
                      </div>
                      <span className="atw-check-desc">{item.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* BOTTOM SPEEDRUN STRATEGY STRIP */}
        <div className="atw-speedrun-strip">
          <div className="atw-speedrun-icon-wrap" aria-hidden="true">
            <Zap size={18} />
          </div>
          <p>
            <strong className="atw-speedrun-label">{copy.speedrunLabel}:</strong>{' '}
            {copy.speedrunTip}
          </p>
        </div>
      </section>
    </div>
  );
};
