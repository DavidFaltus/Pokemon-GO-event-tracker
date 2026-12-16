'use client';

import React, { useState, useEffect, useMemo } from 'react';
import './FilterGeneratorView.css';
import type { Language } from '../data/translations';
import type { EventData } from './EventCard';
import type {
  CounterPokemonInfo,
  RaidFilterOptions,
} from '../utils/pokemonCountersHelper';
import { handlePokemonImageError, getPokemonIconUrl, getBasePokemonName } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { getRecommendedMegaForEvents } from '../utils/megaFilterHelper';
import { apiFetch } from '../config';
import { getRaidFilterBucket, normalizeRaidTier, sortRaidBossesDescending } from '../utils/raidTierUtils';
import { trackCopyFilterString } from '../utils/analytics';
import { copyTextToClipboard } from '../utils/clipboard';
import { Copy, Check, Search, Filter, Zap, Sparkles, Dna, ShieldCheck, ShieldAlert, Sliders, Globe, Sprout, CloudSun } from 'lucide-react';

interface LazyCounterEngine {
  getFilteredCountersForBoss: (
    bossName: string,
    options?: {
      tierMode?: 'universal' | 'budget' | 'hardcore' | 'weather';
      filterStrategy?: 'resistant' | 'max_dps';
      dualMoves?: boolean;
      excludeFrustration?: boolean;
      ivFilter?: 'all' | '3*,4*' | '4*';
      limit?: number;
    }
  ) => CounterPokemonInfo[];
  generateRaidSearchString: (bossName: string, options?: RaidFilterOptions) => string;
  knownRankingNames: string[];
}

let cachedCounterEngine: LazyCounterEngine | null = null;
let counterEnginePromise: Promise<LazyCounterEngine> | null = null;

function loadCounterEngine(): Promise<LazyCounterEngine> {
  if (cachedCounterEngine) return Promise.resolve(cachedCounterEngine);
  if (!counterEnginePromise) {
    counterEnginePromise = Promise.all([
      import('../utils/pokemonCountersHelper'),
      import('../data/pokemonRankings'),
    ])
      .then(([countersMod, rankingsMod]) => {
        const nameSet = new Set<string>();
        rankingsMod.pokemonRankings.forEach((p) =>
          nameSet.add(p.name.replace(/shadow|mega|primal/gi, '').trim())
        );
        const engine: LazyCounterEngine = {
          getFilteredCountersForBoss: countersMod.getFilteredCountersForBoss,
          generateRaidSearchString: countersMod.generateRaidSearchString,
          knownRankingNames: Array.from(nameSet),
        };
        cachedCounterEngine = engine;
        return engine;
      })
      .catch((err) => {
        counterEnginePromise = null;
        throw err;
      });
  }
  return counterEnginePromise;
}

interface FilterGeneratorViewProps {
  lang: Language;
  events?: EventData[];
  initialRaidBoss?: string;
}

// Set of 5-Star Legendary Raid Bosses and Mega/Primal Raid Bosses Only
const LEGENDARY_5STAR_AND_MEGAS = new Set<string>([
  // 5-Star Legendaries & Mythicals
  'Palkia', 'Dialga', 'Rayquaza', 'Mewtwo', 'Giratina', 'Kyogre', 'Groudon',
  'Reshiram', 'Zekrom', 'Heatran', 'Darkrai', 'Necrozma', 'Kyurem', 'Regigigas',
  'Regirock', 'Regice', 'Registeel', 'Raikou', 'Entei', 'Suicune', 'Lugia',
  'Ho-Oh', 'Latios', 'Latias', 'Cobalion', 'Terrakion', 'Virizion', 'Tornadus',
  'Thundurus', 'Landorus', 'Xerneas', 'Yveltal', 'Tapu Koko', 'Tapu Lele',
  'Tapu Bulu', 'Tapu Fini', 'Zacian', 'Zamazenta', 'Nihilego', 'Buzzwole',
  'Pheromosa', 'Xurkitree', 'Celesteela', 'Kartana', 'Guzzlord', 'Blacephalon',
  'Stakataka', 'Deoxys', 'Genesect', 'Keldeo', 'Meloetta', 'Mesprit', 'Uxie', 'Azelf',

  // Megas & Primals
  'Mega Rayquaza', 'Mega Charizard Y', 'Mega Charizard X', 'Mega Lucario',
  'Mega Garchomp', 'Mega Tyranitar', 'Mega Gardevoir', 'Mega Alakazam',
  'Mega Gengar', 'Mega Blaziken', 'Mega Swampert', 'Mega Sceptile',
  'Mega Aerodactyl', 'Mega Lopunny', 'Mega Salamence', 'Mega Latios',
  'Mega Latias', 'Mega Aggron', 'Mega Steelix', 'Mega Scizor',
  'Mega Houndoom', 'Mega Ampharos', 'Mega Manectric', 'Mega Gyarados',
  'Mega Venusaur', 'Mega Blastoise', 'Mega Pinsir', 'Mega Heracross',
  'Mega Beedrill', 'Mega Pidgeot', 'Mega Kangaskhan', 'Mega Banette',
  'Mega Abomasnow', 'Mega Slowbro', 'Mega Medicham', 'Mega Glalie',
  'Mega Diancie', 'Primal Kyogre', 'Primal Groudon',
  'Lopunny', 'Charizard', 'Lucario', 'Garchomp', 'Tyranitar', 'Gardevoir',
  'Alakazam', 'Gengar', 'Blaziken', 'Swampert', 'Sceptile', 'Aerodactyl',
  'Salamence', 'Aggron', 'Steelix', 'Scizor', 'Houndoom', 'Ampharos',
  'Manectric', 'Gyarados', 'Venusaur', 'Blastoise', 'Pinsir', 'Heracross',
  'Beedrill', 'Pidgeot', 'Kangaskhan', 'Banette', 'Abomasnow', 'Slowbro',
  'Medicham', 'Glalie', 'Diancie'
]);

function is5StarOrMegaBoss(name: string): boolean {
  if (!name) return false;
  const lower = name.toLowerCase();
  if (lower.startsWith('mega ') || lower.startsWith('primal ') || lower.includes('mega') || lower.includes('primal')) {
    return true;
  }
  const clean = name.replace(/^(shadow|mega|primal)\s+/, '').trim().toLowerCase();
  for (const item of LEGENDARY_5STAR_AND_MEGAS) {
    const itemClean = item.replace(/^(shadow|mega|primal)\s+/, '').trim().toLowerCase();
    if (clean === itemClean || clean.includes(itemClean) || itemClean.includes(clean)) {
      return true;
    }
  }
  return false;
}

export const FilterGeneratorView: React.FC<FilterGeneratorViewProps> = ({
  lang,
  events = [],
  initialRaidBoss
}) => {
  const [selectedBoss, setSelectedBoss] = useState<string>(initialRaidBoss || 'Dialga');
  const [copiedRaid, setCopiedRaid] = useState<boolean>(false);
  const [copiedMega, setCopiedMega] = useState<boolean>(false);
  const [filterStrategy, setFilterStrategy] = useState<'resistant' | 'max_dps'>('resistant');
  const [apiRaidBosses, setApiRaidBosses] = useState<string[]>([]);
  const [counterEngine, setCounterEngine] = useState<LazyCounterEngine | null>(() => cachedCounterEngine);

  // Lazy-load the heavy rankings/counter engine post-mount so /filter initial JS drops by ~7.26 MB
  useEffect(() => {
    if (counterEngine) return;
    let isMounted = true;
    loadCounterEngine()
      .then((engine) => {
        if (isMounted) setCounterEngine(engine);
      })
      .catch((err) => {
        console.warn('FilterGeneratorView counter engine lazy-load failed:', err?.message || err);
      });
    return () => {
      isMounted = false;
    };
  }, [counterEngine]);

  // Fetch live active raid bosses directly via resilient apiFetch (with Cloud Run and CDN fallback)
  useEffect(() => {
    let isMounted = true;
    apiFetch('/api/raids')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (isMounted && Array.isArray(data)) {
          const sortedData = sortRaidBossesDescending(data);
          if (typeof window !== 'undefined' && Boolean((window as any).Capacitor)) {
            import('../utils/overlaySyncHelper')
              .then(({ syncRaidDataToNativeOverlay }) => syncRaidDataToNativeOverlay(sortedData, lang))
              .catch(() => {});
          }
          const fetchedNames: string[] = [];
          sortedData.forEach(item => {
            const nameStr = (item.name || '').toLowerCase();
            const normTier = normalizeRaidTier(item.tier, item.name);
            const bucket = getRaidFilterBucket({ tier: normTier, name: item.name });
            const isTopTier = bucket === '6' || bucket === '5' || bucket === '4-mega';
            const isPrimal = normTier === 'primal' || nameStr.startsWith('primal ');
            const isMega = !isPrimal && (normTier === 'mega' || normTier === 'super-mega' || nameStr.startsWith('mega '));

            // Keep 6-Star (Primal/Super Mega/Mega Legendary), 5-Star, Shadow-5, and 4-Star/Mega raid bosses in descending order
            if (isTopTier) {
              let cleanName = item.name.trim();
              cleanName = cleanName.replace(/\s+in\s+.*raids?/gi, '').replace(/\s+raids?/gi, '').trim();
              const base = getBasePokemonName(cleanName);
              let finalName = base;
              if (isPrimal && !finalName.toLowerCase().startsWith('primal ')) {
                finalName = `Primal ${finalName}`;
              } else if (isMega && !finalName.toLowerCase().startsWith('mega ') && !finalName.toLowerCase().startsWith('primal ')) {
                finalName = `Mega ${finalName}`;
              }
              if (finalName && !fetchedNames.includes(finalName)) {
                fetchedNames.push(finalName);
              }
            }
          });
          if (fetchedNames.length > 0) {
            setApiRaidBosses(fetchedNames);
            if (!initialRaidBoss) {
              setSelectedBoss(fetchedNames[0]);
            }
          }
        }
      })
      .catch(err => {
        // Fallback to static/event data cleanly without triggering Next.js dev error overlay
        console.warn('FilterGeneratorView live raid fetch fallback:', err?.message || err);
      });

    return () => { isMounted = false; };
  }, [initialRaidBoss]);

  useEffect(() => {
    if (initialRaidBoss && initialRaidBoss.trim()) {
      setSelectedBoss(initialRaidBoss);
    }
  }, [initialRaidBoss]);

  // Recommended Mega Evolution based on active events
  const recommendedMega = useMemo(() => {
    return getRecommendedMegaForEvents(events);
  }, [events]);

  // Extract STRICTLY ONLY 5-Star Legendary and Mega Raid Bosses from live API or current events
  const currentRaidBosses = useMemo(() => {
    const set = new Set<string>();

    // 1. First add live raid bosses from /api/raids (Dialga, Mega Dragonite, Mega Charizard Y, etc.)
    if (apiRaidBosses && apiRaidBosses.length > 0) {
      apiRaidBosses.forEach(b => set.add(b));
    }

    // 2. Add raid bosses from current active events
    if (events && events.length > 0) {
      events.forEach(e => {
        const isRaidEvent =
          (e.eventType || '').toLowerCase().includes('raid') ||
          (e.eventType || '').toLowerCase().includes('mega') ||
          (e.heading || '').toLowerCase().includes('raid') ||
          (e.name || '').toLowerCase().includes('raid');

        if (isRaidEvent) {
          const bossesList = [
            e.extraData?.raidbattles?.bosses,
            (e.extraData as any)?.raids,
            (e.extraData as any)?.bosses
          ];

          bossesList.forEach(list => {
            if (Array.isArray(list)) {
              list.forEach(b => {
                const rawName = typeof b === 'string' ? b : b?.name;
                const tierStr = typeof b === 'object' && b?.tier ? String(b.tier).toLowerCase() : '';
                if (rawName) {
                  const base = getBasePokemonName(rawName);
                  const isMegaItem = rawName.toLowerCase().includes('mega') || tierStr.includes('mega') || rawName.toLowerCase().includes('primal') || tierStr.includes('primal');
                  let finalName = base;
                  if (isMegaItem && !finalName.toLowerCase().startsWith('mega ') && !finalName.toLowerCase().startsWith('primal ')) {
                    finalName = `Mega ${finalName}`;
                  }
                  if (finalName && is5StarOrMegaBoss(finalName)) {
                    set.add(finalName);
                  }
                }
              });
            }
          });

          const titleBase = getBasePokemonName(e.name);
          const isTitleMega = e.name.toLowerCase().includes('mega') || e.name.toLowerCase().includes('primal');
          let finalTitle = titleBase;
          if (isTitleMega && !finalTitle.toLowerCase().startsWith('mega ') && !finalTitle.toLowerCase().startsWith('primal ')) {
            finalTitle = `Mega ${finalTitle}`;
          }
          if (finalTitle && finalTitle.length > 2 && is5StarOrMegaBoss(finalTitle)) {
            set.add(finalTitle);
          }
        }
      });
    }

    // 3. Fallback default legendaries and megas
    if (set.size === 0) {
      [
        'Dialga', 'Palkia', 'Mega Dragonite', 'Mega Charizard Y', 'Mega Lucario',
        'Rayquaza', 'Giratina', 'Groudon', 'Kyogre', 'Mega Garchomp',
        'Reshiram', 'Zekrom', 'Mewtwo', 'Mega Tyranitar', 'Heatran', 'Darkrai'
      ].forEach(b => set.add(b));
    }

    if (initialRaidBoss && initialRaidBoss.trim()) {
      const baseInit = getBasePokemonName(initialRaidBoss);
      if (baseInit && is5StarOrMegaBoss(baseInit)) {
        set.add(baseInit);
      }
    }

    return Array.from(set).filter(Boolean);
  }, [apiRaidBosses, events, initialRaidBoss]);

  // Autocomplete suggestions for typed query matching 360+ species
  const autocompleteSuggestions = useMemo(() => {
    if (!selectedBoss || selectedBoss.trim().length < 2) return [];
    const q = selectedBoss.toLowerCase().trim();
    
    const allKnownNames = new Set<string>();
    if (counterEngine) {
      counterEngine.knownRankingNames.forEach(name => allKnownNames.add(name));
    }
    currentRaidBosses.forEach(b => allKnownNames.add(b));

    return Array.from(allKnownNames)
      .filter(name => name.toLowerCase().includes(q))
      .slice(0, 10);
  }, [selectedBoss, currentRaidBosses, counterEngine]);

  const [tierMode, setTierMode] = useState<'universal' | 'budget' | 'weather'>('universal');
  const [excludeFrustration, setExcludeFrustration] = useState<boolean>(true);
  const [dualMoves, setDualMoves] = useState<boolean>(true);
  const [ivFilter, setIvFilter] = useState<'all' | '3*,4*' | '4*'>('all');

  // Detailed Top Counters algorithm dynamically recalculating based on ALL active filter options
  const topCountersDetailed = useMemo(() => {
    if (!counterEngine) return [];
    return counterEngine.getFilteredCountersForBoss(selectedBoss, {
      tierMode,
      filterStrategy,
      dualMoves,
      excludeFrustration,
      ivFilter,
      limit: 12
    });
  }, [counterEngine, selectedBoss, tierMode, filterStrategy, dualMoves, excludeFrustration, ivFilter]);

  const searchFilterString = useMemo(() => {
    if (!counterEngine) return '';
    return counterEngine.generateRaidSearchString(selectedBoss, {
      tierMode,
      includeFrustrationExclusion: excludeFrustration,
      dualMoveCheck: dualMoves,
      ivFilter: ivFilter,
      filterStrategy,
      weatherBoosted: tierMode === 'weather',
      maxCountersCount: tierMode === 'universal' ? 25 : 16
    });
  }, [counterEngine, selectedBoss, tierMode, excludeFrustration, dualMoves, ivFilter, filterStrategy]);

  const handleCopyRaid = () => {
    if (!searchFilterString) return;
    void copyTextToClipboard(searchFilterString);
    trackCopyFilterString({
      source: 'filter_generator',
      filterType: 'raid_counters',
      target: selectedBoss,
      filterLength: searchFilterString.length,
    });
    setCopiedRaid(true);
    setTimeout(() => setCopiedRaid(false), 2500);
  };

  const handleCopyMega = () => {
    if (!recommendedMega.filterString) return;
    void copyTextToClipboard(recommendedMega.filterString);
    trackCopyFilterString({
      source: 'filter_generator',
      filterType: 'mega',
      target: selectedBoss,
      filterLength: recommendedMega.filterString.length,
    });
    setCopiedMega(true);
    setTimeout(() => setCopiedMega(false), 2500);
  };

  const getText = (key: string) => {
    switch (key) {
      case 'title':
        if (lang === 'ja') return 'ポケモンGO 検索フィルタージェネレーター';
        if (lang === 'ru') return 'Генератор поискового фильтра для Pokémon GO';
        if (lang === 'en') return 'Pokémon GO Search Filter Generator';
        return 'Generátor vyhledávacího filtru do Pokémon GO';
      case 'desc':
        if (lang === 'ja') return 'ポケモンGOのボックス用検索文字列を自動生成します。対策ポケモンやメガシンカのフィルターを1タップでコピー！';
        if (lang === 'ru') return 'Генерирует поисковые фильтры для Pokémon GO. Быстро копируйте фильтры контр-покемонов и Мега-эволюций!';
        if (lang === 'en') return 'Generates exact search strings for Pokémon GO storage. Copy raid counters and Mega evolution filters with one tap!';
        return 'Vygeneruje přesný vyhledávací řetězec útoků, typů a Mega evolucí pro Pokémon GO inventář. Kopírujte filtry counterů i Mega evolucí jedním klepnutím!';
      case 'select_prompt':
        if (lang === 'ja') return 'レイドボスを選択または入力:';
        if (lang === 'ru') return 'Выберите или введите рейд-босса:';
        if (lang === 'en') return 'Select or type any Raid Boss:';
        return 'Vyberte nebo zadejte Raid Bosse:';
      case 'placeholder':
        if (lang === 'ja') return 'ポケモン名を入力（例: レックウザ, ギラティナ）...';
        if (lang === 'ru') return 'Введите имя босса (напр. Райкваза, Гиратина)...';
        if (lang === 'en') return 'Type boss name (e.g. Rayquaza, Giratina)...';
        return 'Napište jméno bosse (např. Rayquaza, Giratina)...';
      case 'suggestions':
        if (lang === 'ja') return '候補:';
        if (lang === 'ru') return 'Подсказки:';
        if (lang === 'en') return 'Suggestions:';
        return 'Našeptávač:';
      case 'current_bosses_header':
        if (lang === 'ja') return '現在開催中のレイドボス (5★＆メガ):';
        if (lang === 'ru') return 'Рейд-боссы в текущей ротации (только 5★ и Мега):';
        if (lang === 'en') return 'Raid bosses in current rotation (5★ & Mega Raids only):';
        return 'Raid bossové v aktuální rotaci (pouze 5★ a Mega Raidy):';
      case 'counters_showcase_header':
        if (lang === 'ja') return 'おすすめ対策ポケモン:';
        if (lang === 'ru') return 'Рекомендуемые покемоны-контрники:';
        if (lang === 'en') return 'Top Recommended Counters:';
        return 'Top Doporučení Counterři:';
      case 'filter_output':
        if (lang === 'ja') return 'レイド対策検索フィルター';
        if (lang === 'ru') return 'Фильтр контр-покемонов';
        if (lang === 'en') return 'Raid Counter Filter';
        return 'Vyhledávací filtr Raid Counterů';
      case 'mega_title':
        if (lang === 'ja') return '🧬 イベント向けおすすめメガシンカ (アメボーナス)';
        if (lang === 'ru') return '🧬 Рекомендуемая Мега-эволюция (бонус конфет)';
        if (lang === 'en') return '🧬 Recommended Mega Evolution (Candy Bonus)';
        return '🧬 Doporučená Mega Evoluce (Bonus Candy & XL)';
      case 'copy':
        if (lang === 'ja') return 'コピー';
        if (lang === 'ru') return 'Копировать';
        if (lang === 'en') return 'Copy';
        return 'Kopírovat';
      case 'copied':
        if (lang === 'ja') return 'コピー完了！';
        if (lang === 'ru') return 'Скопировано!';
        if (lang === 'en') return 'Copied!';
        return 'Zkopírováno!';
      case 'tier_select_title':
        if (lang === 'ja') return 'プレイヤータイプ・フィルターモード:';
        if (lang === 'ru') return 'Профиль игрока и режим фильтра:';
        if (lang === 'en') return 'Player Tier & Filter Mode:';
        return 'Profil hráče & Režim filtru:';
      case 'options_title':
        if (lang === 'ja') return '高度な絞り込み設定:';
        if (lang === 'ru') return 'Дополнительные настройки фильтра:';
        if (lang === 'en') return 'Advanced Filter Controls:';
        return 'Pokročilé nastavení vyhledávání:';
      default:
        return '';
    }
  };

  return (
    <div className="tab-content filter-generator-view">
      <header className="filter-generator-header guides-header">
        <div className="guides-title-badge">
          <Filter size={16} />
          {lang === 'cs' ? 'In-game Vyhledávací Řetězce' : lang === 'ja' ? 'ボックス検索フィルター' : lang === 'ru' ? 'Поисковые фильтры' : 'In-Game Search Strings'}
        </div>
        <h1 className="tab-seo-title">{getText('title')}</h1>
        <p className="tab-seo-description">{getText('desc')}</p>
      </header>

      {/* Interactive Filter Strategy Cards (Clickable Toggles) */}
      <div className="filter-modes-info-banner">
        <div
          className={`mode-info-card interactive ${filterStrategy === 'resistant' ? 'active-resistant' : ''}`}
          onClick={() => setFilterStrategy('resistant')}
          role="button"
          tabIndex={0}
        >
          <div className="mode-info-header">
            <ShieldCheck size={20} className="mode-icon green" />
            <strong className="mode-title-text">
              {lang === 'cs' ? '🛡️ Režim Odolní & Tanky (Doporučeno)' : '🛡️ Tanky & NVE Resistant Mode (Recommended)'}
            </strong>
            <span className={`mode-status-badge ${filterStrategy === 'resistant' ? 'active' : ''}`}>
              {filterStrategy === 'resistant' ? (lang === 'cs' ? 'Aktivní' : 'Active') : (lang === 'cs' ? 'Vybrat' : 'Select')}
            </span>
          </div>
          <p>
            {lang === 'cs'
              ? 'Odfiltruje křehké skleněné kanóny (Glass Cannons). Výběr upřednostňuje Pokémony, kteří udělují Super Effective poškození a ZÁROVEŇ sami odolávají útokům bosse (NVE). Šetří oživovače a lektvary v raidech!'
              : 'Filters out fragile glass cannons and prioritizes high-damage counters that resist the boss’s STAB attacks (NVE). Saves revives & potions in raids!'}
          </p>
        </div>

        <div
          className={`mode-info-card interactive ${filterStrategy === 'max_dps' ? 'active-dps' : ''}`}
          onClick={() => setFilterStrategy('max_dps')}
          role="button"
          tabIndex={0}
        >
          <div className="mode-info-header">
            <Zap size={20} className="mode-icon purple" />
            <strong className="mode-title-text">
              {lang === 'cs' ? '⚡ Režim Max DPS & Všechny Countery' : '⚡ Max DPS & All Counters Mode'}
            </strong>
            <span className={`mode-status-badge ${filterStrategy === 'max_dps' ? 'active' : ''}`}>
              {filterStrategy === 'max_dps' ? (lang === 'cs' ? 'Aktivní' : 'Active') : (lang === 'cs' ? 'Vybrat' : 'Select')}
            </span>
          </div>
          <p>
            {lang === 'cs'
              ? 'Zobrazí kompletní žebříček podle nejsilnějšího poškození za sekundu (DPS) včetně skleněných útočníků, bez ohledu na jejich zranitelnost.'
              : 'Displays raw maximum damage per second (DPS) counters including fragile attackers regardless of defender vulnerabilities.'}
          </p>
        </div>
      </div>

      {/* Raid Counter Filter Generator Card */}
      <div className="filter-generator-card">
        <div className="filter-group-header">
          <Search size={16} style={{ color: 'var(--accent-purple, #a855f7)' }} />
          <span>{getText('select_prompt')}</span>
        </div>
        
        <div className="filter-search-suggestions-row">
          <div className="filter-search-input-wrapper">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="filter-search-input"
              value={selectedBoss}
              onChange={e => setSelectedBoss(e.target.value)}
              placeholder={getText('placeholder')}
            />
          </div>

          {autocompleteSuggestions.length > 0 && selectedBoss.trim().length >= 2 && (
            <div className="filter-autocomplete-bar">
              <span className="autocomplete-label">{getText('suggestions')}</span>
              <div className="autocomplete-chips">
                {autocompleteSuggestions.map(name => (
                  <button
                    key={name}
                    type="button"
                    className="autocomplete-chip-btn"
                    onClick={() => setSelectedBoss(name)}
                  >
                    <img
                      src={getPokemonIconUrl(name)}
                      alt={name}
                      className="chip-pokemon-sprite"
                      onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, name)}
                    />
                    <span>{getPokemonName(name, lang)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Current Active Events Raid Bosses Section (STRICTLY Live API & 5-Star & Megas Only) */}
        <div className="filter-boss-section-header">
          <Sparkles size={14} style={{ color: 'var(--accent-purple, #a855f7)' }} />
          <span>{getText('current_bosses_header')}</span>
        </div>
        
        <div className="filter-boss-chips-container">
          {currentRaidBosses.map(boss => (
            <button
              key={boss}
              type="button"
              className={`filter-boss-chip-btn ${selectedBoss.toLowerCase() === boss.toLowerCase() ? 'active' : ''}`}
              onClick={() => setSelectedBoss(boss)}
            >
              <img
                src={getPokemonIconUrl(boss)}
                alt={boss}
                className="chip-pokemon-sprite"
                onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss)}
              />
              <span>{getPokemonName(boss, lang)}</span>
            </button>
          ))}
        </div>

        {/* Tier Mode Selector (Universal vs Budget vs Weather boosted) */}
        <div className="filter-tier-section">
          <div className="filter-tier-header">
            <Sliders size={14} style={{ color: 'var(--accent-purple, #a855f7)' }} />
            <span>{getText('tier_select_title')}</span>
          </div>
          <div className="filter-tier-pills-grid">
            <button
              type="button"
              className={`filter-tier-pill-btn ${tierMode === 'universal' ? 'active' : ''}`}
              onClick={() => {
                setTierMode('universal');
                setIvFilter('all');
              }}
            >
              <Globe size={14} />
              <span>Universal</span>
            </button>

            <button
              type="button"
              className={`filter-tier-pill-btn ${tierMode === 'budget' ? 'active' : ''}`}
              onClick={() => {
                setTierMode('budget');
                setIvFilter('all');
              }}
            >
              <Sprout size={14} />
              <span>Budget</span>
            </button>

            <button
              type="button"
              className={`filter-tier-pill-btn ${tierMode === 'weather' ? 'active' : ''}`}
              onClick={() => setTierMode('weather')}
            >
              <CloudSun size={14} />
              <span>Weather boosted</span>
            </button>
          </div>
        </div>

        {/* Advanced Filter Toggles (Exclude frustration, Correct attacks, IV) */}
        <div className="filter-options-toolbar">
          <button
            type="button"
            className={`filter-toggle-chip ${excludeFrustration ? 'active' : ''}`}
            onClick={() => setExcludeFrustration(prev => !prev)}
            title={lang === 'cs' ? 'Vyloučí Shadow Pokémony s neupraveným útokem Frustration' : 'Excludes Shadow Pokémon with un-TMd Frustration'}
          >
            <ShieldAlert size={14} />
            <span>Exclude frustration</span>
            {excludeFrustration && <Check size={12} className="toggle-check-icon" />}
          </button>

          <button
            type="button"
            className={`filter-toggle-chip ${dualMoves ? 'active' : ''}`}
            onClick={() => setDualMoves(prev => !prev)}
            title={lang === 'cs' ? 'Filtruje rychlý útok (@1) i nabitý útok (@2,@3) se Super Effective bonusem' : 'Validates both Fast move (@1) and Charged move (@2,@3)'}
          >
            <Zap size={14} />
            <span>Correct attacks</span>
            {dualMoves && <Check size={12} className="toggle-check-icon" />}
          </button>

          <div className="filter-iv-selector-group">
            <span className="iv-selector-label">IV:</span>
            <button
              type="button"
              className={`filter-iv-pill ${ivFilter === 'all' ? 'active' : ''}`}
              onClick={() => setIvFilter('all')}
            >
              {lang === 'cs' ? 'Všechna IV' : lang === 'ja' ? 'すべて' : lang === 'ru' ? 'Все IV' : 'All IV'}
            </button>
            <button
              type="button"
              className={`filter-iv-pill ${ivFilter === '3*,4*' ? 'active' : ''}`}
              onClick={() => setIvFilter('3*,4*')}
            >
              3*,4*
            </button>
            <button
              type="button"
              className={`filter-iv-pill ${ivFilter === '4*' ? 'active' : ''}`}
              onClick={() => setIvFilter('4*')}
            >
              100% (4*)
            </button>
          </div>
        </div>
      </div>

      {/* Generated Filter Output Card (Samotný filtr - placed ABOVE Recommended counters) */}
      <div className="filter-output-card">
        <div className="filter-output-header">
          <div className="filter-output-title-wrapper">
            {selectedBoss && selectedBoss.trim() ? (
              <img
                src={getPokemonIconUrl(selectedBoss)}
                alt={selectedBoss}
                className="header-pokemon-avatar"
                onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, selectedBoss)}
              />
            ) : (
              <Zap size={18} style={{ color: 'var(--accent-purple, #a855f7)', filter: 'drop-shadow(0 0 6px rgba(168,85,247,0.5))' }} />
            )}
            <span className="filter-output-title">
              {getText('filter_output')}
              {selectedBoss && selectedBoss.trim() ? ` (${getPokemonName(selectedBoss.trim(), lang)})` : ''}
            </span>
          </div>
          <button
            type="button"
            className={`filter-copy-action-btn ${copiedRaid ? 'copied' : ''}`}
            onClick={handleCopyRaid}
          >
            {copiedRaid ? <Check size={16} /> : <Copy size={16} />}
            <span>{copiedRaid ? getText('copied') : getText('copy')}</span>
          </button>
        </div>
        <div className="filter-code-display-box" onClick={handleCopyRaid}>
          <code>{searchFilterString}</code>
        </div>
      </div>

      {/* Recommended Counters Showcase Card (Placed BELOW the generated filter) */}
      {topCountersDetailed.length > 0 && (
        <div className="filter-counters-card">
          <div className="counters-showcase-header">
            <div className="counters-showcase-title-group">
              <ShieldCheck size={16} style={{ color: 'var(--accent-purple, #a855f7)' }} />
              <span>{getText('counters_showcase_header')}</span>
            </div>
            <div className="counters-active-filter-indicators">
              {tierMode === 'budget' && (
                <span className="active-mode-pill budget">🌱 Budget (CP 1800+)</span>
              )}
              {tierMode === 'weather' && (
                <span className="active-mode-pill weather">☀️ Weather boosted (+20%)</span>
              )}
              {tierMode === 'universal' && (
                <span className="active-mode-pill universal">🌐 Universal</span>
              )}
              {dualMoves && (
                <span className="active-mode-pill dual">⚔️ Correct attacks</span>
              )}
              {filterStrategy === 'resistant' ? (
                <span className="active-mode-pill resistant">🛡️ Tanky & NVE</span>
              ) : (
                <span className="active-mode-pill dps">⚡ Max DPS</span>
              )}
              {ivFilter !== 'all' && (
                <span className="active-mode-pill iv">⭐ {ivFilter}</span>
              )}
            </div>
          </div>
          <div className="counters-showcase-grid">
            {topCountersDetailed.map(c => (
              <div key={c.pokemon.name} className={`counter-card-mini ${c.defensiveRating}`}>
                <div className="counter-sprite-wrapper">
                  <img
                    src={getPokemonIconUrl(c.pokemon.name)}
                    alt={c.pokemon.name}
                    className="counter-sprite-img"
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, c.pokemon.name)}
                  />
                </div>
                <div className="counter-card-meta">
                  <strong className="counter-poke-name">{getPokemonName(c.pokemon.name, lang)}</strong>
                  <span className="counter-move-badge">
                    ⚔️ {dualMoves && c.pokemon.bestFastMove ? `${c.pokemon.bestFastMove.name} / ` : ''}{c.pokemon.bestChargedMove.name}
                  </span>
                  <div className="counter-card-badges-row">
                    <span className={`counter-def-badge ${c.defensiveRating}`}>
                      {c.defensiveRating === 'resistant'
                        ? (lang === 'cs' ? '🛡️ Odolný' : '🛡️ Resists')
                        : c.defensiveRating === 'vulnerable'
                        ? (lang === 'cs' ? '⚠️ Glass' : '⚠️ Glass')
                        : (lang === 'cs' ? '⚔️ Neutrální' : '⚔️ Neutral')}
                    </span>
                    {c.isBudget && (
                      <span className="counter-def-badge budget">🌱 Budget</span>
                    )}
                    {c.weatherBoosted && (
                      <span className="counter-def-badge weather">☀️ +20%</span>
                    )}
                    {ivFilter === '4*' && (
                      <span className="counter-def-badge gold-hundo">⭐ 100%</span>
                    )}
                    {ivFilter === '3*,4*' && (
                      <span className="counter-def-badge iv-high">⭐ 3★+</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Mega Evolution Card */}
      <div className="filter-mega-card">
        <div className="filter-mega-header">
          <div className="filter-mega-title-group">
            <Dna size={20} className="mega-icon-glow" />
            <span className="filter-mega-title">{getText('mega_title')}</span>
          </div>
          <button
            type="button"
            className={`filter-copy-action-btn ${copiedMega ? 'copied' : ''}`}
            onClick={handleCopyMega}
          >
            {copiedMega ? <Check size={16} /> : <Copy size={16} />}
            <span>{copiedMega ? getText('copied') : getText('copy')}</span>
          </button>
        </div>

        <p className="filter-mega-reason">
          {lang === 'cs' ? recommendedMega.reasonCs : recommendedMega.reasonEn}
        </p>

        <div className="filter-mega-chips">
          {recommendedMega.megas.map(megaName => (
            <div key={megaName} className="filter-mega-chip">
              <img
                src={getPokemonIconUrl(megaName)}
                alt={megaName}
                className="chip-pokemon-sprite"
                onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, megaName)}
              />
              <span>{getPokemonName(megaName, lang)}</span>
            </div>
          ))}
        </div>

        <div className="filter-code-display-box" onClick={handleCopyMega}>
          <code>{recommendedMega.filterString}</code>
        </div>
      </div>

    </div>
  );
};
