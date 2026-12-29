import React, { useEffect, useState } from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Check, ShieldCheck, Swords, Shield, Layers, Zap, Users, User, AlertTriangle, Crown } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError, getBasePokemonNames, MEGA_ICON_URL, SHADOW_ICON_URL, PRIMAL_ICON_URL } from '../utils/imageResolver';
import { getPokemonImage } from '../data/specialEvents';
import { getPokemonName } from '../utils/pokemonTranslator';
import { matchesPokemonWordBoundary, splitMultiPokemonNames } from '../utils/multiPokemonUtils';
import { getRegionalInfo } from '../utils/regionalHelper';
import { findRaidCounters } from '../data/raidCounters';
import { TypeBadge } from './EventCard';
import { TypeIcon } from './icons/TypeIcons';
import { WeatherIcon } from './CounterItem';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { getPokemonTypesByName, getWeaknessesForPokemon, getPokemonRankingInfo, getAccurateRaidCounters, getBossEncounterCpInfo } from '../utils/pokemonCountersHelper';
import { getBossDifficultyInfo } from './RaidDifficultyBox';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import { getTypeBackgroundStyle } from '../utils/typeBackgroundHelper';
import { resolveEventThematicBackground } from '../utils/thematicBackgroundResolver';
import './RaidInfographic.css';

interface RaidInfographicProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  showTabs?: boolean;
  isAdmin?: boolean;
  renderMode?: boolean;
  initialSlideIndex?: number;
  initialBossIndex?: number | null;
  specialDetails?: any;
}

const RAID_TYPE_LABELS: Record<string, Record<Language, string>> = {
  Normal: { cs: 'Normální', en: 'Normal', ja: 'ノーマル', ru: 'Обычный' },
  Fire: { cs: 'Ohnivý', en: 'Fire', ja: 'ほのお', ru: 'Огненный' },
  Water: { cs: 'Vodní', en: 'Water', ja: 'みず', ru: 'Водный' },
  Grass: { cs: 'Travní', en: 'Grass', ja: 'くさ', ru: 'Травяной' },
  Electric: { cs: 'Elektrický', en: 'Electric', ja: 'でんき', ru: 'Электрический' },
  Ice: { cs: 'Ledový', en: 'Ice', ja: 'こおり', ru: 'Ледяной' },
  Fighting: { cs: 'Bojový', en: 'Fighting', ja: 'かくとう', ru: 'Боевой' },
  Poison: { cs: 'Jedovatý', en: 'Poison', ja: 'どく', ru: 'Ядовитый' },
  Ground: { cs: 'Zemní', en: 'Ground', ja: 'じめん', ru: 'Земляной' },
  Flying: { cs: 'Létající', en: 'Flying', ja: 'ひこう', ru: 'Летающий' },
  Psychic: { cs: 'Psychický', en: 'Psychic', ja: 'エスパー', ru: 'Психический' },
  Bug: { cs: 'Hmyzí', en: 'Bug', ja: 'むし', ru: 'Насекомый' },
  Rock: { cs: 'Kamenný', en: 'Rock', ja: 'いわ', ru: 'Каменный' },
  Ghost: { cs: 'Duchový', en: 'Ghost', ja: 'ゴースト', ru: 'Призрачный' },
  Dragon: { cs: 'Dračí', en: 'Dragon', ja: 'ドラゴン', ru: 'Драконий' },
  Dark: { cs: 'Temný', en: 'Dark', ja: 'あく', ru: 'Тёмный' },
  Steel: { cs: 'Ocelový', en: 'Steel', ja: 'はがね', ru: 'Стальной' },
  Fairy: { cs: 'Vílí', en: 'Fairy', ja: 'フェアリー', ru: 'Волшебный' },
};

const RAID_COPY: Record<
  Language,
  {
    selectPokemon: string;
    tab1: string;
    tab2: string;
    tab2RaidDay: string;
    tab3: string;
    badge1: string;
    badge2: string;
    badge2RaidDay: string;
    badge3: string;
    normalTag: string;
    shinyTag: string;
    recParty: string;
    typeWeaknesses: string;
    cpTitle: string;
    cpNormal: string;
    cpBoosted: string;
    cpTba: string;
    boostedBy: string;
    shinyRatePrefix: string;
    shinyRate1in20: string;
    shinyRate1in10: string;
    shinyRate1in64: string;
    shinyUnavailable: string;
    top1Counter: string;
    noCounters: string;
    saved: string;
    download: string;
    downloadAll: string;
    formatRankBadge: (rank: number, typeName: string, csFallback: string, enFallback: string) => string;
  }
> = {
  cs: {
    selectPokemon: 'Vyberte Pokémona:',
    tab1: '1. Raidová rotace',
    tab2: '2. Raid Hour',
    tab2RaidDay: '2. Raid Day & CP',
    tab3: '3. Nejlepší countery',
    badge1: 'RAIDOVÁ ROTACE',
    badge2: 'RAID HOUR',
    badge2RaidDay: 'RAID DAY',
    badge3: 'NEJLEPŠÍ COUNTERY',
    normalTag: 'Běžný',
    shinyTag: '✨ Shiny',
    recParty: 'DOPORUČENÁ SKUPINA',
    typeWeaknesses: 'TYPOVÉ SLABOSTI',
    cpTitle: 'ROZSAH CP PŘI CHYCENÍ',
    cpNormal: 'Běžné (Lvl 20):',
    cpBoosted: 'Počasí (Lvl 25):',
    cpTba: 'Rozsah CP bude doplněn po potvrzení statistik',
    boostedBy: 'Počasí:',
    shinyRatePrefix: 'ŠANCE NA SHINY: ',
    shinyRate1in20: '~1 z 20 (5% šance) ✨',
    shinyRate1in10: '~1 z 10 (10% šance) ✨',
    shinyRate1in64: '~1 ze 64 (1,6% šance) ✨',
    shinyUnavailable: 'Není k dispozici 🚫',
    top1Counter: 'TOP 1 COUNTER',
    noCounters: 'Doporučené countery budou doplněny.',
    saved: 'Uloženo!',
    download: 'Stáhnout Infografiku',
    downloadAll: 'Stáhnout všechny 3 infografiky (PNG)',
    formatRankBadge: (_r, _t, csFallback) => csFallback,
  },
  en: {
    selectPokemon: 'Select Pokémon:',
    tab1: '1. Raid Rotation',
    tab2: '2. Raid Hour',
    tab2RaidDay: '2. Raid Day & CP',
    tab3: '3. Top Counters',
    badge1: 'RAID ROTATION',
    badge2: 'RAID HOUR',
    badge2RaidDay: 'RAID DAY',
    badge3: 'TOP COUNTERS',
    normalTag: 'Normal',
    shinyTag: '✨ Shiny',
    recParty: 'RECOMMENDED PARTY',
    typeWeaknesses: 'TYPE WEAKNESSES',
    cpTitle: 'ENCOUNTER CP RANGES',
    cpNormal: 'Normal (Lvl 20):',
    cpBoosted: 'Boosted (Lvl 25):',
    cpTba: 'Encounter CP range TBA once stats are finalized',
    boostedBy: 'Boosted by:',
    shinyRatePrefix: 'SHINY RATE: ',
    shinyRate1in20: '~1 in 20 (5% Chance) ✨',
    shinyRate1in10: '~1 in 10 (10% Chance) ✨',
    shinyRate1in64: '~1 in 64 (1.6% Chance) ✨',
    shinyUnavailable: 'Not Available 🚫',
    top1Counter: 'TOP 1 COUNTER',
    noCounters: 'Top raid counters will be updated soon.',
    saved: 'Saved PNG!',
    download: 'Download Infographic',
    downloadAll: 'Download All 3 Infographics (PNG Package)',
    formatRankBadge: (_r, _t, _cs, enFallback) => enFallback,
  },
  ja: {
    selectPokemon: 'ポケモンを選択:',
    tab1: '1. レイドローテーション',
    tab2: '2. レイドアワー',
    tab2RaidDay: '2. レイド・デイ＆CP',
    tab3: '3. おすすめ対策',
    badge1: 'レイドローテーション',
    badge2: 'レイドアワー',
    badge2RaidDay: 'レイド・デイ',
    badge3: 'おすすめ対策ポケモン',
    normalTag: '通常',
    shinyTag: '✨ 色違い',
    recParty: '推奨人数',
    typeWeaknesses: '弱点タイプ',
    cpTitle: '捕獲時CP範囲（個体値100%）',
    cpNormal: '通常 (PL20):',
    cpBoosted: '天候ブースト (PL25):',
    cpTba: 'CP範囲はステータス確定後に更新されます',
    boostedBy: '天候ブースト:',
    shinyRatePrefix: '色違い確率：',
    shinyRate1in20: '約1/20（5%）✨',
    shinyRate1in10: '約1/10（10%）✨',
    shinyRate1in64: '約1/64（1.6%）✨',
    shinyUnavailable: '未実装 🚫',
    top1Counter: '最強対策 #1',
    noCounters: '対策ポケモンデータは近日更新予定です。',
    saved: '保存しました！',
    download: 'インフォグラフィック保存',
    downloadAll: '全3スライドを保存 (PNG)',
    formatRankBadge: (rank, typeName) => `#${rank} ${RAID_TYPE_LABELS[typeName]?.ja || typeName}アタッカー`,
  },
  ru: {
    selectPokemon: 'Выберите покемона:',
    tab1: '1. Ротация рейдов',
    tab2: '2. Час рейдов',
    tab2RaidDay: '2. День рейдов и CP',
    tab3: '3. Лучшие контры',
    badge1: 'РОТАЦИЯ РЕЙДОВ',
    badge2: 'ЧАС РЕЙДОВ',
    badge2RaidDay: 'ДЕНЬ РЕЙДОВ',
    badge3: 'ЛУЧШИЕ КОНТРЫ',
    normalTag: 'Обычный',
    shinyTag: '✨ Shiny',
    recParty: 'РЕКОМ. ГРУППА',
    typeWeaknesses: 'СЛАБОСТИ',
    cpTitle: 'ДИАПАЗОН CP ПРИ ПОИМКЕ',
    cpNormal: 'Обычный (Ур. 20):',
    cpBoosted: 'Погода (Ур. 25):',
    cpTba: 'Диапазон CP будет добавлен позже',
    boostedBy: 'Погода:',
    shinyRatePrefix: 'ШАНС SHINY: ',
    shinyRate1in20: '~1 из 20 (5%) ✨',
    shinyRate1in10: '~1 из 10 (10%) ✨',
    shinyRate1in64: '~1 из 64 (1,6%) ✨',
    shinyUnavailable: 'Недоступен 🚫',
    top1Counter: 'ТОП 1 КОНТР',
    noCounters: 'Список лучших контров скоро обновится.',
    saved: 'Сохранено!',
    download: 'Скачать инфографику',
    downloadAll: 'Скачать все 3 инфографики (PNG)',
    formatRankBadge: (rank, typeName) => `#${rank} ${(RAID_TYPE_LABELS[typeName]?.ru || typeName).toUpperCase()} АТАКЕР`,
  },
};

// Helper component to display purely the type icon (NO text label like "Fire" or "Fighting")
export const TypeIconOnly: React.FC<{ typeStr: string }> = ({ typeStr }) => {
  const lower = typeStr.toLowerCase();
  let typeClass = 'normal';

  if (lower.includes('ghost')) { typeClass = 'ghost'; }
  else if (lower.includes('dark')) { typeClass = 'dark'; }
  else if (lower.includes('bug')) { typeClass = 'bug'; }
  else if (lower.includes('fire')) { typeClass = 'fire'; }
  else if (lower.includes('ground')) { typeClass = 'ground'; }
  else if (lower.includes('dragon')) { typeClass = 'dragon'; }
  else if (lower.includes('ice')) { typeClass = 'ice'; }
  else if (lower.includes('fairy')) { typeClass = 'fairy'; }
  else if (lower.includes('fighting')) { typeClass = 'fighting'; }
  else if (lower.includes('psychic')) { typeClass = 'psychic'; }
  else if (lower.includes('flying') || lower.includes('fly')) { typeClass = 'flying'; }
  else if (lower.includes('poison')) { typeClass = 'poison'; }
  else if (lower.includes('steel')) { typeClass = 'steel'; }
  else if (lower.includes('water')) { typeClass = 'water'; }
  else if (lower.includes('grass')) { typeClass = 'grass'; }
  else if (lower.includes('rock')) { typeClass = 'rock'; }
  else if (lower.includes('electric')) { typeClass = 'electric'; }
  else if (lower.includes('normal')) { typeClass = 'normal'; }

  return (
    <span className={`type-badge icon-only-badge pogo-type-${typeClass}`} title={typeStr}>
      <TypeIcon
        type={typeClass}
        size={14}
        className="type-badge-icon"
      />
    </span>
  );
};

// Check if all featured bosses share the same primary type & weaknesses (e.g. Uxie, Mesprit, Azelf)
const areBossesSimilar = (bosses: { name: string }[]): boolean => {
  if (bosses.length <= 1) return true;
  const firstTypes = getPokemonTypesByName(bosses[0].name).sort().join(',');
  const firstWeaknesses = getWeaknessesForPokemon(bosses[0].name).sort().join(',');

  return bosses.every(b => {
    const bTypes = getPokemonTypesByName(b.name).sort().join(',');
    const bWeaknesses = getWeaknessesForPokemon(b.name).sort().join(',');
    return bTypes === firstTypes && bWeaknesses === firstWeaknesses;
  });
};

export const RaidInfographic: React.FC<RaidInfographicProps> = ({
  event,
  lang,
  showTabs = false,
  isAdmin = false,
  renderMode = false,
  initialSlideIndex,
  initialBossIndex = null,
  specialDetails,
}) => {
  const editor = useInfographicEditor(event.eventID, 'raid');
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const [activeSlide, setActiveSlide] = useState<number>(() => {
    if (event.eventType === 'raid-hour') return 2; // 2 = Raid Hour
    return 1; // 1 = Raid Rotation
  });
  const [isBulkExporting, setIsBulkExporting] = useState<boolean>(false);
  const [selectedBossIndex, setSelectedBossIndex] = useState<number>(
    typeof initialBossIndex === 'number' && initialBossIndex >= 0 ? initialBossIndex : 0
  );
  const isEditing = !renderMode && isAdmin && editor.isEditing;
  const copy = RAID_COPY[lang] || RAID_COPY.en;

  useEffect(() => {
    setSelectedBossIndex(
      typeof initialBossIndex === 'number' && initialBossIndex >= 0 ? initialBossIndex : 0
    );
  }, [event.eventID, initialBossIndex]);

  // Extract Bosses List (preserving optional CP / weather / difficulty overrides)
  const raidData = event.extraData?.raidbattles;
  const bossesList: Array<{
    name: string;
    image: string;
    canBeShiny?: boolean;
    minCp?: number;
    maxCp?: number;
    minBoostedCp?: number;
    maxBoostedCp?: number;
    cpRange?: string;
    boostedCpRange?: string;
    weatherBoosts?: string[];
    tier?: string;
    playersRecommended?: string;
    difficultyTier?: string;
    difficultyNotes?: { cs: string; en: string };
  }> = [];
  const nameSet = new Set<string>();

  const pushBossEntry = (b: any) => {
    const rawName = typeof b === 'string' ? b : b?.name;
    if (!rawName || typeof rawName !== 'string') return;
    const splitNames = splitMultiPokemonNames(rawName);
    const targets = splitNames.length > 0 ? splitNames : [rawName.trim()];
    const obj = typeof b === 'object' && b ? b : {};
    for (const bName of targets) {
      if (!bName || nameSet.has(bName.toLowerCase())) continue;
      nameSet.add(bName.toLowerCase());
      bossesList.push({
        name: bName,
        image: (targets.length === 1 && obj.image) || getPokemonImage(bName),
        canBeShiny: typeof obj.canBeShiny === 'boolean' ? obj.canBeShiny : true,
        ...(obj.minCp ? { minCp: obj.minCp } : {}),
        ...(obj.maxCp ? { maxCp: obj.maxCp } : {}),
        ...(obj.minBoostedCp ? { minBoostedCp: obj.minBoostedCp } : {}),
        ...(obj.maxBoostedCp ? { maxBoostedCp: obj.maxBoostedCp } : {}),
        ...(obj.cpRange ? { cpRange: obj.cpRange } : {}),
        ...(obj.boostedCpRange ? { boostedCpRange: obj.boostedCpRange } : {}),
        ...(Array.isArray(obj.weatherBoosts) ? { weatherBoosts: obj.weatherBoosts } : {}),
        ...(obj.tier ? { tier: obj.tier } : {}),
        ...(obj.playersRecommended ? { playersRecommended: obj.playersRecommended } : {}),
        ...(obj.difficultyTier ? { difficultyTier: obj.difficultyTier } : {}),
        ...(obj.difficultyNotes ? { difficultyNotes: obj.difficultyNotes } : {}),
      });
    }
  };

  if (raidData?.bosses && raidData.bosses.length > 0) {
    raidData.bosses.forEach(pushBossEntry);
  }

  if (bossesList.length === 0 && Array.isArray(specialDetails?.raids)) {
    for (const entry of specialDetails.raids) {
      if (Array.isArray(entry?.list)) {
        entry.list.forEach((item: any) =>
          pushBossEntry({
            ...item,
            tier: item?.tier || entry.tier,
            maxCp: item?.maxCp ?? item?.meta?.hundoCp?.l20,
            maxBoostedCp: item?.maxBoostedCp ?? item?.meta?.hundoCp?.l25,
          })
        );
      } else {
        pushBossEntry(entry);
      }
    }
  }

  if (bossesList.length === 0) {
    const knownNames = [...getBasePokemonNames()].sort((a, b) => b.length - a.length);
    knownNames.forEach(n => {
      if (n.length >= 3 && matchesPokemonWordBoundary(event.name, n) && !nameSet.has(n.toLowerCase())) {
        pushBossEntry({ name: n, image: getPokemonImage(n), canBeShiny: true });
      }
    });
  }

  if (bossesList.length === 0) {
    const fallbackName = event.name.replace(/raid\s*(hour|battles|rotation|day)/gi, '').trim() || 'Raid Boss';
    pushBossEntry({ name: fallbackName, image: getPokemonImage(fallbackName), canBeShiny: true });
  }

  // Determine if bosses should be COMBINED (same type/counters e.g. Uxie/Mesprit/Azelf) or SEPARATE (different types e.g. Tornadus/Thundurus/Landorus)
  const isCombined = areBossesSimilar(bossesList);
  const renderBosses = bossesList.slice(0, 4);
  const isMultiBossFlattened = Boolean(
    renderMode && !isCombined && renderBosses.length > 1 && initialBossIndex === null
  );
  const totalRenderSlides = isMultiBossFlattened ? renderBosses.length * 2 : 3;
  const clampedRenderSlide = Math.max(
    0,
    Math.min(
      typeof initialSlideIndex === 'number' && initialSlideIndex >= 0 ? initialSlideIndex : 0,
      totalRenderSlides - 1
    )
  );

  const effectiveBossIndex = isMultiBossFlattened
    ? Math.floor(clampedRenderSlide / 2)
    : selectedBossIndex < bossesList.length
      ? selectedBossIndex
      : 0;

  const effectiveSlide = renderMode
    ? isMultiBossFlattened
      ? clampedRenderSlide % 2 === 0
        ? 2
        : 3
      : clampedRenderSlide + 1
    : activeSlide;

  const safeBossIndex = effectiveBossIndex;

  // Current active boss or all bosses (cap combined display to max 4 to prevent layout overflow)
  const activeBoss = isCombined ? bossesList[0] : bossesList[safeBossIndex] || bossesList[0];
  const visibleBosses = isCombined ? bossesList.slice(0, 4) : [activeBoss];
  const primaryBossName = activeBoss.name;

  // Retrieve counter data & exact CP ranges (override -> curated -> auto-computed from Gamemaster/Rankings; NEVER fake CP for unknown species)
  const countersData = findRaidCounters(primaryBossName);
  const weaknessesList = (countersData?.weaknesses && countersData.weaknesses.length > 0)
    ? countersData.weaknesses
    : getWeaknessesForPokemon(primaryBossName);
  const cpInfo = getBossEncounterCpInfo(primaryBossName, activeBoss);
  const hasKnownCp = Boolean(cpInfo?.minCp && cpInfo?.maxCp);
  const minCp = cpInfo?.minCp ?? 0;
  const maxCp = cpInfo?.maxCp ?? 0;
  const hasKnownBoostedCp = Boolean(cpInfo?.minBoostedCp && cpInfo?.maxBoostedCp);
  const minBoostedCp = cpInfo?.minBoostedCp ?? 0;
  const maxBoostedCp = cpInfo?.maxBoostedCp ?? 0;
  const weatherBoostsList =
    cpInfo?.weatherBoosts && cpInfo.weatherBoosts.length > 0
      ? cpInfo.weatherBoosts
      : countersData?.weatherBoosts || [];

  const lowerBoss = primaryBossName.toLowerCase();
  const lowerType = (event.eventType || '').toLowerCase();
  const isRaidDay = lowerType === 'raid-day' || event.name.toLowerCase().includes('raid day');
  const bossTier =
    (activeBoss as any)?.tier ||
    (lowerType.includes('mega') || lowerBoss.startsWith('mega ')
      ? 'mega'
      : lowerType.includes('shadow') || lowerBoss.startsWith('shadow ')
        ? 'shadow-5'
        : '5');

  const formIconUrl = lowerBoss.startsWith('primal ')
    ? PRIMAL_ICON_URL
    : bossTier === 'mega' || lowerBoss.startsWith('mega ')
      ? MEGA_ICON_URL
      : bossTier === 'shadow-5' || lowerBoss.startsWith('shadow ')
        ? SHADOW_ICON_URL
        : null;

  const shinyRateText = (() => {
    if (activeBoss.canBeShiny === false) return copy.shinyUnavailable;
    if (lowerType === 'raid-day' || event.name.toLowerCase().includes('raid day')) return copy.shinyRate1in10;
    if (bossTier === 'mega') return copy.shinyRate1in64;
    return copy.shinyRate1in20;
  })();

  const diffInfo = getBossDifficultyInfo(
    primaryBossName,
    bossTier,
    (activeBoss as any)?.playersRecommended || countersData?.playersRecommended,
    (activeBoss as any)?.difficultyTier || countersData?.difficultyTier,
    (activeBoss as any)?.difficultyNotes || countersData?.difficultyNotes,
    lang
  );

  // Primary Boss Element Types for Title Badges & Dynamic Element Theming
  const primaryBossTypes = getPokemonTypesByName(primaryBossName);
  const typeStyle = getTypeBackgroundStyle(primaryBossTypes);

  // Background overrides and auto-resolution
  const bgOverride = editor.getBackgroundOverride();
  const autoThematicBg = resolveEventThematicBackground(event);
  const activeBgImage = bgOverride === 'none' ? null : (bgOverride || autoThematicBg);

  // Attacker Tier Ranking Info (e.g. #1 DRAGON ATTACKER) from pokemonRankings
  const bossRankingInfo = getPokemonRankingInfo(primaryBossName);

  // Assemble Top 7 Counters directly from pokemonRankings as Single Source of Truth
  const topCountersList = getAccurateRaidCounters(primaryBossName, 7);

  // Format dates for Slide 1 (Raid Rotation) with valid-date guard
  const hasValidDates =
    Boolean(event.start) &&
    Boolean(event.end) &&
    !Number.isNaN(Date.parse(event.start)) &&
    !Number.isNaN(Date.parse(event.end));
  const { dateStr, timeStr } = hasValidDates
    ? formatEventDateRange(event.start, event.end, lang)
    : { dateStr: '', timeStr: '' };

  // Exact Raid Hour Date Calculation for Slide 2 (Raid Hour)
  const getRaidHourInfo = () => {
    const rhStartRaw = (event.extraData as any)?.raidHourDate;
    if (rhStartRaw && !Number.isNaN(Date.parse(rhStartRaw))) {
      const rhEndRaw = (event.extraData as any).raidHourEnd || rhStartRaw;
      const { dateStr: rhDate, timeStr: rhTime } = formatEventDateRange(rhStartRaw, rhEndRaw, lang);
      return { dateStr: rhDate, timeStr: rhTime || (lang === 'en' ? '6:00 PM – 7:00 PM' : '18:00 – 19:00') };
    }

    if (event.eventType === 'raid-hour' || isRaidDay || (isMultiBossFlattened && event.eventType !== 'raid-hour')) {
      return {
        dateStr,
        timeStr: timeStr || (event.eventType === 'raid-hour' ? (lang === 'en' ? '6:00 PM – 7:00 PM' : '18:00 – 19:00') : ''),
      };
    }

    if (!hasValidDates) {
      return { dateStr: '', timeStr: lang === 'en' ? '6:00 PM – 7:00 PM' : '18:00 – 19:00' };
    }

    // For multi-day raid rotation, calculate Wednesday 18:00 - 19:00
    const start = new Date(event.start);
    const end = new Date(event.end);
    let wednesday = new Date(start);
    while (wednesday <= end && wednesday.getDay() !== 3) {
      wednesday.setDate(wednesday.getDate() + 1);
    }
    if (wednesday > end) wednesday = new Date(start);

    const rhFormatted = formatEventDateRange(wednesday.toISOString(), wednesday.toISOString(), lang).dateStr;
    return { dateStr: rhFormatted, timeStr: lang === 'en' ? '6:00 PM – 7:00 PM' : '18:00 – 19:00' };
  };

  const raidHourInfo = getRaidHourInfo();

  const waitForSlideRender = () =>
    new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 140)));
      } else {
        setTimeout(resolve, 140);
      }
    });

  const bossFileSlug = primaryBossName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'boss';

  // Download Current Slide
  const handleDownloadCurrent = async () => {
    editor.setIsExporting(true);
    try {
      await exportAsPng(`pogo_raid_${bossFileSlug}_slide${activeSlide}_4x5`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
  };

  // Bulk Download All 3 Slides Sequentially
  const handleDownloadAll = async () => {
    if (isExporting || isBulkExporting) return;
    const previousSlide = activeSlide;
    const slides = [1, 2, 3];
    setIsBulkExporting(true);
    editor.setIsExporting(true);
    try {
      for (let i = 0; i < slides.length; i++) {
        const slideNum = slides[i];
        setActiveSlide(slideNum);
        await waitForSlideRender();
        const isLast = i === slides.length - 1;
        await exportAsPng(`pogo_raid_${bossFileSlug}_slide${slideNum}_4x5`, {
          lang,
          skipSuccessToast: !isLast,
        });
      }
    } finally {
      setActiveSlide(previousSlide);
      editor.setIsExporting(false);
      setIsBulkExporting(false);
    }
  };

  return (
    <div className="raid-infographic-wrapper">
      {/* Slide Navigation & Boss Selector Toolbar */}
      {!renderMode && (showTabs || (!isCombined && bossesList.length > 1)) && (
        <div className="raid-carousel-toolbar">
          {!isCombined && bossesList.length > 1 && (
            <div className="boss-switcher-tabs flex-row">
              <span className="boss-switcher-label">{copy.selectPokemon}</span>
              {bossesList.map((b, idx) => (
                <button
                  key={`${b.name}-${idx}`}
                  type="button"
                  className={`boss-tab-btn ${safeBossIndex === idx ? 'active' : ''}`}
                  onClick={() => setSelectedBossIndex(idx)}
                >
                  {getPokemonName(b.name, lang)}
                </button>
              ))}
            </div>
          )}

          {showTabs && (
            <div className="slide-tabs flex-row">
              <button
                type="button"
                className={`slide-tab-btn ${effectiveSlide === 1 ? 'active' : ''}`}
                onClick={() => setActiveSlide(1)}
              >
                {copy.tab1}
              </button>
              <button
                type="button"
                className={`slide-tab-btn ${effectiveSlide === 2 ? 'active' : ''}`}
                onClick={() => setActiveSlide(2)}
              >
                {isRaidDay ? copy.tab2RaidDay : copy.tab2}
              </button>
              <button
                type="button"
                className={`slide-tab-btn ${effectiveSlide === 3 ? 'active' : ''}`}
                onClick={() => setActiveSlide(3)}
              >
                {copy.tab3}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4:5 Aspect Ratio Poster Element */}
      <div 
        className={`raid-poster-container-4x5 ${isExporting ? 'is-exporting' : ''}`} 
        ref={posterRef}
        data-slide-count={totalRenderSlides}
        data-slide-index={renderMode ? clampedRenderSlide : effectiveSlide - 1}
        data-boss-count={renderBosses.length}
        data-boss-index={safeBossIndex}
        style={{
          background: typeStyle.gradientBackground,
          borderColor: typeStyle.borderColor
        }}
      >
        {activeBgImage && (
          <div 
            className="raid-thematic-bg-layer"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${activeBgImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: 0.28,
              filter: 'saturate(1.2) contrast(1.1)',
              pointerEvents: 'none',
              zIndex: 0
            }}
          />
        )}
        {isAdmin && (
          <EditToolbar 
            isEditing={editor.isEditing} 
            onToggleEdit={() => editor.setIsEditing(!editor.isEditing)} 
            hasOverrides={editor.hasOverrides} 
            onReset={editor.resetAll} 
            lang={lang} 
            currentBackground={bgOverride}
            onSelectBackground={(bg) => editor.setBackgroundOverride(bg)}
          />
        )}
        <div 
          className="raid-poster-glow-top"
          style={{
            background: `radial-gradient(circle, ${typeStyle.radialGlowColor} 0%, rgba(0, 0, 0, 0) 70%)`
          }}
        />

        {/* Poster Header (With ICON-ONLY type badges in the main title) */}
        <div className="raid-poster-header">
          <div className="raid-header-top-row">
            <div className="raid-poster-badge">
              {formIconUrl ? (
                <img src={formIconUrl} alt="" aria-hidden="true" className="raid-form-badge-svg" />
              ) : (
                <Swords size={14} className="raid-swords-icon" />
              )}
              <span>
                <EditableText 
                  value={editor.getTextOverride(
                    `slide${effectiveSlide}_badge`,
                    (() => {
                      const bossSuffix = isMultiBossFlattened
                        ? ` • ${safeBossIndex + 1}/${renderBosses.length}`
                        : '';
                      if (effectiveSlide === 1) return `${copy.badge1}${bossSuffix}`;
                      if (effectiveSlide === 2) {
                        const baseBadge = isRaidDay
                          ? copy.badge2RaidDay
                          : isMultiBossFlattened && event.eventType !== 'raid-hour'
                            ? copy.badge1
                            : copy.badge2;
                        return `${baseBadge}${bossSuffix}`;
                      }
                      return `${copy.badge3}${bossSuffix}`;
                    })()
                  )} 
                  onChange={(v) => editor.setTextOverride(`slide${effectiveSlide}_badge`, v)} 
                  isEditing={isEditing} 
                />
              </span>
            </div>

            {/* Date & Time Pill: Slide 1 = Rotation Date, Slide 2 = Raid Hour / Raid Day Date, Slide 3 = Removed */}
            {effectiveSlide === 1 && (dateStr || timeStr) && (
              <div className="raid-poster-time-pill">
                {dateStr && (
                  <div className="raid-time-item">
                    <Calendar size={13} />
                    <span><EditableText value={editor.getTextOverride('slide1_date', dateStr)} onChange={(v) => editor.setTextOverride('slide1_date', v)} isEditing={isEditing} /></span>
                  </div>
                )}
                {dateStr && timeStr && <div className="raid-time-divider">•</div>}
                {timeStr && (
                  <div className="raid-time-item">
                    <Clock size={13} />
                    <span><EditableText value={editor.getTextOverride('slide1_time', timeStr)} onChange={(v) => editor.setTextOverride('slide1_time', v)} isEditing={isEditing} /></span>
                  </div>
                )}
              </div>
            )}

            {effectiveSlide === 2 && (raidHourInfo.dateStr || raidHourInfo.timeStr) && (
              <div className="raid-poster-time-pill">
                {raidHourInfo.dateStr && (
                  <div className="raid-time-item">
                    <Calendar size={13} />
                    <span><EditableText value={editor.getTextOverride('slide2_date', raidHourInfo.dateStr)} onChange={(v) => editor.setTextOverride('slide2_date', v)} isEditing={isEditing} /></span>
                  </div>
                )}
                {raidHourInfo.dateStr && raidHourInfo.timeStr && <div className="raid-time-divider">•</div>}
                {raidHourInfo.timeStr && (
                  <div className="raid-time-item">
                    <Clock size={13} />
                    <span><EditableText value={editor.getTextOverride('slide2_time', raidHourInfo.timeStr)} onChange={(v) => editor.setTextOverride('slide2_time', v)} isEditing={isEditing} /></span>
                  </div>
                )}
              </div>
            )}
          </div>

          <h2 className="raid-poster-title flex-title-row">
            <div className="title-left-group">
              {effectiveSlide === 3 && (
                <img
                  src={resolveImage(activeBoss.image, event.eventType, primaryBossName, false)}
                  alt={primaryBossName}
                  className="header-counter-target-sprite"
                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, primaryBossName, false)}
                />
              )}
              <span className="boss-title-text">
                <EditableText value={editor.getTextOverride(`slide${effectiveSlide}_title`, isCombined && visibleBosses.length > 1 
                    ? visibleBosses.map(b => getPokemonName(b.name, lang)).join(' • ')
                    : getPokemonName(primaryBossName, lang))} onChange={(v) => editor.setTextOverride(`slide${effectiveSlide}_title`, v)} isEditing={isEditing} />
              </span>
            </div>
            <span className="title-type-badges">
              {primaryBossTypes.map((t) => (
                <TypeIconOnly key={t} typeStr={t} />
              ))}
            </span>
          </h2>
        </div>

        {/* SLIDE 1: RAID ROTATION (Displays 2 top, 1 bottom for 3 bosses with names above sprites) */}
        {effectiveSlide === 1 && (
          <div className="slide-content-block slide1">
            {/* Attacker Tier Ranking Badges (up to 3 types in top 10 with type icons) */}
            {bossRankingInfo && bossRankingInfo.topTypeRanks && bossRankingInfo.topTypeRanks.length > 0 && (
              <div className="slide1-rank-pill-container">
                {bossRankingInfo.topTypeRanks.map((rankItem, rIdx) => (
                  <div key={rIdx} className="slide1-rank-pill">
                    <TypeIconOnly typeStr={rankItem.typeName} />
                    <span>
                      <EditableText
                        value={editor.getTextOverride(
                          `slide1_rank_badge_${rIdx}`,
                          copy.formatRankBadge(rankItem.typeRank, rankItem.typeName, rankItem.badgeLabelCs, rankItem.badgeLabelEn)
                        )}
                        onChange={(v) => editor.setTextOverride(`slide1_rank_badge_${rIdx}`, v)}
                        isEditing={isEditing}
                      />
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className={`slide1-bosses-expanded ${visibleBosses.length === 4 ? 'multi-4-grid' : visibleBosses.length === 3 ? 'multi-3-grid' : visibleBosses.length === 2 ? 'multi-2-grid' : ''}`}>
              {visibleBosses.map((boss, idx) => {
                const count = visibleBosses.length;
                const spriteClass = count >= 3 ? 'boss-sprite-grid-3' : count === 2 ? 'boss-sprite-combined-2' : 'boss-sprite-giant-max';

                return (
                  <div key={`${boss.name}-${idx}`} className="slide1-expanded-card">
                    {/* Name ABOVE the sprite pair */}
                    {count > 1 && (
                      <span className="boss-individual-name">
                        <EditableText value={editor.getTextOverride(`slide1_boss_name_${idx}`, getPokemonName(boss.name, lang))} onChange={(v) => editor.setTextOverride(`slide1_boss_name_${idx}`, v)} isEditing={isEditing} />
                      </span>
                    )}

                    <div className="sprites-large-pair">
                      <div className="sprite-large-box">
                        <EditableImage src={editor.getImageOverride(`slide1_boss_img_normal_${idx}`, resolveImage(boss.image, event.eventType, boss.name, false))} alt={boss.name} onChange={(url) => editor.setImageOverride(`slide1_boss_img_normal_${idx}`, url)} isEditing={isEditing} className={spriteClass} onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss.name, false)} />
                        <span className="sprite-label">
                          <EditableText value={editor.getTextOverride('slide1_sprite_label_normal', copy.normalTag)} onChange={(v) => editor.setTextOverride('slide1_sprite_label_normal', v)} isEditing={isEditing} />
                        </span>
                      </div>
                      {boss.canBeShiny && (
                        <div className="sprite-large-box">
                          <EditableImage src={editor.getImageOverride(`slide1_boss_img_shiny_${idx}`, resolveImage(boss.image, event.eventType, boss.name, true))} alt={`${boss.name} Shiny`} onChange={(url) => editor.setImageOverride(`slide1_boss_img_shiny_${idx}`, url)} isEditing={isEditing} className={`${spriteClass} shiny-glow`} onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss.name, true)} />
                          <span className="sprite-label shiny">
                            <EditableText value={editor.getTextOverride('slide1_sprite_label_shiny', copy.shinyTag)} onChange={(v) => editor.setTextOverride('slide1_sprite_label_shiny', v)} isEditing={isEditing} />
                          </span>
                        </div>
                      )}
                    </div>

                    {(() => {
                      const regInfo = getRegionalInfo(boss.name);
                      if (!regInfo) return null;
                      return (
                        <div className="boss-meta-row">
                          <span className="regional-tag">
                            {regInfo.shortLabel[lang] || regInfo.shortLabel.en || regInfo.shortLabel.cs}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            {/* Info Cards Row: Recommended Party & Type Weaknesses */}
            <div className="slide1-info-cards-flex">
              <div className="slide1-weakness-card centered">
                <div className="weakness-header centered">
                  {diffInfo.difficultyTier === 'solo' ? (
                    <User size={14} style={{ color: '#4ade80' }} />
                  ) : diffInfo.difficultyTier === 'hard-group' ? (
                    <AlertTriangle size={14} style={{ color: '#f87171' }} />
                  ) : (
                    <Users size={14} style={{ color: '#38bdf8' }} />
                  )}
                  <span><EditableText value={editor.getTextOverride('slide1_rec_party_header', copy.recParty)} onChange={(v) => editor.setTextOverride('slide1_rec_party_header', v)} isEditing={isEditing} /></span>
                </div>
                <div className="type-badges-row centered">
                  <span className={`diff-infographic-pill tier-${diffInfo.difficultyTier}`}>
                    {diffInfo.difficultyTier === 'solo' ? (
                      <User size={12} />
                    ) : diffInfo.difficultyTier === 'hard-group' ? (
                      <AlertTriangle size={12} />
                    ) : (
                      <Users size={12} />
                    )}
                    <EditableText value={editor.getTextOverride('slide1_diff_label', diffInfo.recLabel)} onChange={(v) => editor.setTextOverride('slide1_diff_label', v)} isEditing={isEditing} />
                  </span>
                </div>
              </div>

              <div className="slide1-weakness-card centered">
                <div className="weakness-header centered">
                  <Zap size={14} style={{ color: '#f87171' }} />
                  <span><EditableText value={editor.getTextOverride('slide1_type_weak_header', copy.typeWeaknesses)} onChange={(v) => editor.setTextOverride('slide1_type_weak_header', v)} isEditing={isEditing} /></span>
                </div>
                <div className="type-badges-row centered">
                  {weaknessesList.map((w) => (
                    <TypeBadge key={w} typeStr={w} lang={lang} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 2: RAID HOUR / RAID DAY / BOSS CP OVERVIEW */}
        {effectiveSlide === 2 && (
          <div className="slide-content-block slide2">
            <div className="slide2-boss-maximized">
              <div className={`max-sprites-grid ${visibleBosses.length === 4 ? 'multi-4-grid' : visibleBosses.length === 3 ? 'multi-3-grid' : visibleBosses.length === 2 ? 'multi-2-grid' : ''}`}>
                {visibleBosses.map((boss, idx) => {
                  const count = visibleBosses.length;
                  const spriteClass = count >= 3 ? 'boss-sprite-grid-3' : count === 2 ? 'boss-sprite-combined-2' : 'boss-max-sprite-giant';

                  return (
                    <div key={`${boss.name}-${idx}`} className="max-sprite-card-item">
                      {count > 1 && (
                        <span className="boss-individual-name">
                          <EditableText value={editor.getTextOverride(`slide2_boss_name_${idx}`, getPokemonName(boss.name, lang))} onChange={(v) => editor.setTextOverride(`slide2_boss_name_${idx}`, v)} isEditing={isEditing} />
                        </span>
                      )}
                      <div className="max-sprite-pair-flex">
                        <EditableImage src={editor.getImageOverride(`slide2_boss_img_normal_${idx}`, resolveImage(boss.image, event.eventType, boss.name, false))} alt={boss.name} onChange={(url) => editor.setImageOverride(`slide2_boss_img_normal_${idx}`, url)} isEditing={isEditing} className={spriteClass} onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss.name, false)} />
                        {boss.canBeShiny && (
                          <EditableImage src={editor.getImageOverride(`slide2_boss_img_shiny_${idx}`, resolveImage(boss.image, event.eventType, boss.name, true))} alt={`${boss.name} Shiny`} onChange={(url) => editor.setImageOverride(`slide2_boss_img_shiny_${idx}`, url)} isEditing={isEditing} className={`${spriteClass} shiny-glow`} onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss.name, true)} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Unified CP Box */}
            <div className="unified-cp-box">
              <div className="cp-box-title">
                <Shield size={13} />
                <span><EditableText value={editor.getTextOverride('slide2_cp_title', copy.cpTitle)} onChange={(v) => editor.setTextOverride('slide2_cp_title', v)} isEditing={isEditing} /></span>
              </div>

              <div className="cp-unified-rows">
                {hasKnownCp ? (
                  <>
                    <div className="cp-line-item">
                      <span className="cp-line-label">
                        <EditableText value={editor.getTextOverride('slide2_cp_normal_label', copy.cpNormal)} onChange={(v) => editor.setTextOverride('slide2_cp_normal_label', v)} isEditing={isEditing} />
                      </span>
                      <div className="cp-line-val">
                        <EditableText value={editor.getTextOverride('slide2_cp_normal_val', `CP ${minCp.toLocaleString()} – `)} onChange={(v) => editor.setTextOverride('slide2_cp_normal_val', v)} isEditing={isEditing} />
                        <strong className="gold-hundo-glow">
                          <EditableText value={editor.getTextOverride('slide2_cp_normal_max', `${maxCp.toLocaleString()} CP 👑`)} onChange={(v) => editor.setTextOverride('slide2_cp_normal_max', v)} isEditing={isEditing} />
                        </strong>
                      </div>
                    </div>

                    {hasKnownBoostedCp && (
                      <div className="cp-line-item boost">
                        <span className="cp-line-label boost">
                          <EditableText value={editor.getTextOverride('slide2_cp_boost_label', copy.cpBoosted)} onChange={(v) => editor.setTextOverride('slide2_cp_boost_label', v)} isEditing={isEditing} />
                        </span>
                        <div className="cp-line-val">
                          <EditableText value={editor.getTextOverride('slide2_cp_boost_val', `CP ${minBoostedCp.toLocaleString()} – `)} onChange={(v) => editor.setTextOverride('slide2_cp_boost_val', v)} isEditing={isEditing} />
                          <strong className="gold-hundo-glow">
                            <EditableText value={editor.getTextOverride('slide2_cp_boost_max', `${maxBoostedCp.toLocaleString()} CP 👑`)} onChange={(v) => editor.setTextOverride('slide2_cp_boost_max', v)} isEditing={isEditing} />
                          </strong>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="cp-line-item cp-tba-note">
                    <EditableText value={editor.getTextOverride('slide2_cp_tba', copy.cpTba)} onChange={(v) => editor.setTextOverride('slide2_cp_tba', v)} isEditing={isEditing} />
                  </div>
                )}

                {weatherBoostsList.length > 0 && (
                  <div className="cp-line-item weather-row">
                    <span className="cp-line-label">
                      <EditableText value={editor.getTextOverride('slide2_weather_label', copy.boostedBy)} onChange={(v) => editor.setTextOverride('slide2_weather_label', v)} isEditing={isEditing} />
                    </span>
                    <div className="weather-icons-flex">
                      {weatherBoostsList.map((w, idx) => (
                        <WeatherIcon key={idx} weatherStr={w} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="slide2-shiny-rate-card">
              <Sparkles size={14} style={{ color: '#fbbf24' }} />
              <span className="shiny-card-single-text">
                <EditableText value={editor.getTextOverride('slide2_shiny_rate_text', copy.shinyRatePrefix)} onChange={(v) => editor.setTextOverride('slide2_shiny_rate_text', v)} isEditing={isEditing} />
                <strong>
                  <EditableText value={editor.getTextOverride('slide2_shiny_rate_val', shinyRateText)} onChange={(v) => editor.setTextOverride('slide2_shiny_rate_val', v)} isEditing={isEditing} />
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* SLIDE 3: TOP COUNTERS (Top 7 Counters Centered, Equal Height, Single Source of Truth) */}
        {effectiveSlide === 3 && (
          <div className="slide-content-block slide3">
            {topCountersList.length > 0 ? (
              <div className="slide3-counters-grid-7">
                {topCountersList.slice(0, 7).map((counter, idx) => (
                  <div key={`${counter.name}-${idx}`} className={`slide3-counter-card-7 ${idx === 0 ? 'top-1-winner' : ''}`}>
                    {idx === 0 ? (
                      <>
                        <div className="top-1-ribbon">
                          <Crown size={11} className="ribbon-crown-icon" />
                          <span>
                            <EditableText
                              value={editor.getTextOverride('slide3_top1_ribbon_text', copy.top1Counter)}
                              onChange={(v) => editor.setTextOverride('slide3_top1_ribbon_text', v)}
                              isEditing={isEditing}
                            />
                          </span>
                        </div>
                        <div className="top-1-inner-flex">
                          <div className="counter-img-wrapper-7 top1-img-wrapper">
                            <EditableImage
                              src={editor.getImageOverride(`slide3_counter_img_${idx}`, counter.image)}
                              alt={counter.name}
                              onChange={(url) => editor.setImageOverride(`slide3_counter_img_${idx}`, url)}
                              isEditing={isEditing}
                              className="counter-img-top1"
                              onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, counter.name)}
                            />
                          </div>
                          <div className="counter-body-centered top1-body">
                            <span className="counter-title-7">
                              <EditableText
                                value={editor.getTextOverride(`slide3_counter_name_${idx}`, getPokemonName(counter.name, lang))}
                                onChange={(v) => editor.setTextOverride(`slide3_counter_name_${idx}`, v)}
                                isEditing={isEditing}
                              />
                            </span>
                            {counter.move && (
                              <span className="counter-attack-7">
                                <EditableText
                                  value={editor.getTextOverride(`slide3_counter_move_${idx}`, counter.move)}
                                  onChange={(v) => editor.setTextOverride(`slide3_counter_move_${idx}`, v)}
                                  isEditing={isEditing}
                                />
                              </span>
                            )}
                            <div className="counter-element-badges-centered">
                              {counter.types.map((t) => (
                                <TypeBadge key={t} typeStr={t} lang={lang} />
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="counter-img-wrapper-7">
                          <EditableImage
                            src={editor.getImageOverride(`slide3_counter_img_${idx}`, counter.image)}
                            alt={counter.name}
                            onChange={(url) => editor.setImageOverride(`slide3_counter_img_${idx}`, url)}
                            isEditing={isEditing}
                            className="counter-img-normal"
                            onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, counter.name)}
                          />
                        </div>
                        <div className="counter-body-centered">
                          <span className="counter-title-7">
                            <EditableText
                              value={editor.getTextOverride(`slide3_counter_name_${idx}`, getPokemonName(counter.name, lang))}
                              onChange={(v) => editor.setTextOverride(`slide3_counter_name_${idx}`, v)}
                              isEditing={isEditing}
                            />
                          </span>
                          {counter.move && (
                            <span className="counter-attack-7">
                              <EditableText
                                value={editor.getTextOverride(`slide3_counter_move_${idx}`, counter.move)}
                                onChange={(v) => editor.setTextOverride(`slide3_counter_move_${idx}`, v)}
                                isEditing={isEditing}
                              />
                            </span>
                          )}
                          <div className="counter-element-badges-centered">
                            {counter.types.map((t) => (
                              <TypeBadge key={t} typeStr={t} lang={lang} />
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="slide3-empty-counters">{copy.noCounters}</div>
            )}
          </div>
        )}

        {/* Poster Footer */}
        <div className="raid-poster-footer">
          <div className="raid-footer-left">
            <ShieldCheck size={14} className="raid-shield-icon" />
            <span><EditableText value={editor.getTextOverride('footer_left', 'pogoevents.app')} onChange={(v) => editor.setTextOverride('footer_left', v)} isEditing={isEditing} /></span>
          </div>
          <span><EditableText value={editor.getTextOverride('footer_right', 'Pokémon GO Event Tracker')} onChange={(v) => editor.setTextOverride('footer_right', v)} isEditing={isEditing} /></span>
        </div>
      </div>

      {!renderMode && (
        <div className="download-actions-flex" style={{ marginTop: '12px' }}>
          <button 
            className={`raid-download-btn ${exportSuccess ? 'success' : ''}`}
            onClick={handleDownloadCurrent}
            disabled={isExporting || isBulkExporting}
          >
            {exportSuccess ? <Check size={15} /> : <Download size={15} />}
            {exportSuccess ? copy.saved : copy.download}
          </button>

          {showTabs && (
            <button 
              className="raid-download-btn bulk"
              onClick={handleDownloadAll}
              disabled={isExporting || isBulkExporting}
            >
              <Layers size={15} />
              {copy.downloadAll}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
