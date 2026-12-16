'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import './PokemonRankingsView.css';
import { translations } from '../data/translations';
import type { Language } from '../data/translations';
import { pokemonRankings } from '../data/pokemonRankings';
import type { PokemonRankData } from '../data/pokemonRankings';
import { POKEDEX_MAP } from '../data/pokedexCatalog';
import { resolveImage, handlePokemonImageError, SHADOW_ICON_URL, MEGA_ICON_URL, PRIMAL_ICON_URL, handleShadowIconError, handleMegaIconError, handlePrimalIconError } from '../utils/imageResolver';
import { TypeBadge } from './EventCard';
import { TYPE_COLORS, TYPE_TRANSLATIONS } from '../utils/typeBadgeHelper';
import { TypeIcon } from './icons/TypeIcons';
import { useTheme } from '../context/ThemeContext';
import { getPokemonName, getStatusTagName } from '../utils/pokemonTranslator';
import { Search, Trophy, Sword, ShieldAlert, Heart, Star, ChevronDown, ChevronUp, Target, Zap, Sparkles, SlidersHorizontal, Clock, Swords, Shield, Flame, ShieldCheck, Compass } from 'lucide-react';
import { PokemonMetaRankingBadges } from './PokemonMetaRankingBadges';
import metaIndexData from '../data/pokedexMetaIndex.json';

const META_INDEX = metaIndexData as Record<string, any>;
import {
  getCounterTypes,
  getTopCountersForPokemon,
  getTopMovesetsForPokemon,
  isLegacyMove
} from '../utils/pokemonCountersHelper';
import { calculateDialgaDexMetrics } from '../utils/dialgaDexCalculator';
import { isPokemonReleasedInGo } from '../utils/pokemonReleaseHelper';

function getMoveTypeColor(type: string): string {
  const colors: Record<string, string> = {
    Normal: '#a8a878', Fire: '#f08030', Water: '#6890f0', Grass: '#78c850',
    Electric: '#f8d030', Ice: '#98d8d8', Fighting: '#c03028', Poison: '#a040a0',
    Ground: '#e0c068', Flying: '#a890f0', Psychic: '#f85888', Bug: '#a8b820',
    Rock: '#b8a038', Ghost: '#705898', Dragon: '#7038f8', Dark: '#705848',
    Steel: '#b8b8d0', Fairy: '#ee99ac',
  };
  return colors[type] || '#888888';
}

function getMoveTypeBadgeStyle(type: string): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    backgroundColor: getMoveTypeColor(type),
    color: '#fff',
    fontSize: '0.62rem',
    fontWeight: 700,
    padding: '1px 6px',
    borderRadius: '20px',
    marginRight: '5px',
    verticalAlign: 'middle',
    textShadow: '0 1px 2px rgba(0,0,0,0.4)',
    letterSpacing: '0.03em',
    whiteSpace: 'nowrap' as const,
    flexShrink: 0,
  };
}

const MoveTypeBadgeWithIcon: React.FC<{ type: string }> = ({ type }) => {
  const typeClass = type.toLowerCase();
  return (
    <span style={getMoveTypeBadgeStyle(type)} className="move-type-badge">
      <TypeIcon
        type={typeClass}
        size={13}
        className="move-type-icon"
      />
      {type}
    </span>
  );
};

const MoveNameWithBadges: React.FC<{ move: { name: string; isPlus?: boolean; isElite?: boolean }; isLegacy?: boolean }> = ({ move, isLegacy }) => {
  const plusMatches = move.name.match(/\+{1,2}$/);
  const plusCount = plusMatches ? plusMatches[0].length : (move.isPlus ? 1 : 0);
  const cleanName = move.name.replace(/\+{1,2}$/, '');
  const hasLegacy = isLegacy || move.isElite;

  return (
    <span>
      {cleanName}
      {plusCount > 0 && (
        <span className="plus-move-badge" title={plusCount === 2 ? 'Apex Plus Move (++)' : 'Mega Level 4 Plus Move (+)'}>
          {plusCount === 2 ? '++' : '+'}
        </span>
      )}
      {hasLegacy && (
        <span className="legacy-asterisk" title="Legacy / Elite TM Move">*</span>
      )}
    </span>
  );
};

function formatPvpMoveName(raw: string): string {
  if (!raw) return '';
  return raw.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
}

interface PokemonRankingsViewProps {
  lang: Language;
  initialSearchQuery?: string;
  initialCategory?: string;
  initialSelectedType?: string;
  onSearchChange?: (query: string) => void;
}

const ALL_TYPES = [
  "Normal", "Fire", "Water", "Grass", "Electric", "Ice", 
  "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug", 
  "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"
];

const HUB_ATTACKER_TYPES = [
  'Fire', 'Water', 'Grass', 'Electric', 'Dragon', 'Ghost',
  'Dark', 'Fairy', 'Steel', 'Fighting', 'Ice', 'Rock',
  'Ground', 'Flying', 'Psychic', 'Poison', 'Bug', 'Normal'
] as const;

const RANKING_HUB_CATEGORIES: {
  slug: string;
  icon: 'sparkles' | 'flame' | 'zap' | 'swords' | 'trophy' | 'star' | 'shield';
  label: Record<Language, string>;
}[] = [
  {
    slug: 'max-battles',
    icon: 'sparkles',
    label: {
      cs: 'Max Battles (Dynamax)',
      en: 'Max Battles',
      ja: 'マックスバトル',
      ru: 'Макс-битвы',
    },
  },
  {
    slug: 'best-mega',
    icon: 'flame',
    label: {
      cs: 'Nejlepší Mega',
      en: 'Best Mega',
      ja: '最強メガシンカ',
      ru: 'Лучшие Мега',
    },
  },
  {
    slug: 'best-shadow',
    icon: 'zap',
    label: {
      cs: 'Nejlepší Shadow',
      en: 'Best Shadow',
      ja: '最強シャドウ',
      ru: 'Лучшие Shadow',
    },
  },
  {
    slug: 'great-league',
    icon: 'swords',
    label: {
      cs: 'Great League (1500)',
      en: 'Great League (1500)',
      ja: 'スーパーリーグ',
      ru: 'Великая Лига (1500)',
    },
  },
  {
    slug: 'ultra-league',
    icon: 'swords',
    label: {
      cs: 'Ultra League (2500)',
      en: 'Ultra League (2500)',
      ja: 'ハイパーリーグ',
      ru: 'Ультра Лига (2500)',
    },
  },
  {
    slug: 'master-league',
    icon: 'trophy',
    label: {
      cs: 'Master League',
      en: 'Master League',
      ja: 'マスターリーグ',
      ru: 'Мастер Лига',
    },
  },
  {
    slug: 'max-cp',
    icon: 'star',
    label: {
      cs: 'Nejvyšší Max CP',
      en: 'Highest Max CP',
      ja: '最大CPランキング',
      ru: 'Макс. CP',
    },
  },
  {
    slug: 'best-gym-defenders',
    icon: 'shield',
    label: {
      cs: 'Obránci Gymů',
      en: 'Best Gym Defenders',
      ja: 'ジム防衛最強',
      ru: 'Защитники гимов',
    },
  },
];

const RANKING_HUB_COPY: Record<Language, {
  title: string;
  subtitle: string;
  categoriesHeading: string;
  typesHeading: string;
  hide: string;
  show: string;
  attackersAriaSuffix: string;
}> = {
  cs: {
    title: 'Prozkoumat žebříčky podle kategorií a typů',
    subtitle: 'Rychlá navigace na PvP ligy, Max Battles, Mega/Shadow žebříčky a nejlepší PvE raidové útočníky všech 18 typů.',
    categoriesHeading: 'Kategorie & Ligy',
    typesHeading: 'Nejlepší PvE Raid Útočníci podle typu',
    hide: 'Sbalit',
    show: 'Rozbalit',
    attackersAriaSuffix: 'útočníci do raidů',
  },
  en: {
    title: 'Explore Rankings by Category & Type',
    subtitle: 'Quick links to PvP leagues, Max Battles, Mega/Shadow tiers, and top PvE raid attackers across all 18 types.',
    categoriesHeading: 'Categories & Leagues',
    typesHeading: 'Best PvE Raid Attackers by Type',
    hide: 'Collapse',
    show: 'Expand',
    attackersAriaSuffix: 'raid attackers',
  },
  ja: {
    title: 'カテゴリ・タイプ別ランキングを探索',
    subtitle: 'PvPリーグ、マックスバトル、メガ・シャドウ最強ランキング、全18タイプのレイドアタッカー一覧へすぐアクセス。',
    categoriesHeading: 'カテゴリ・リーグ',
    typesHeading: 'タイプ別 最強レイドアタッカー',
    hide: '閉じる',
    show: '開く',
    attackersAriaSuffix: 'レイドアタッカー',
  },
  ru: {
    title: 'Рейтинги по категориям и типам',
    subtitle: 'Быстрый переход к PvP-лигам, Макс-битвам, лучшим Мега/Shadow и рейдовым атакующим всех 18 типов.',
    categoriesHeading: 'Категории и Лиги',
    typesHeading: 'Лучшие PvE Рейд-атакующие по типам',
    hide: 'Свернуть',
    show: 'Развернуть',
    attackersAriaSuffix: 'рейд-атакующие',
  },
};

function renderHubCategoryIcon(icon: 'sparkles' | 'flame' | 'zap' | 'swords' | 'trophy' | 'star' | 'shield') {
  switch (icon) {
    case 'sparkles': return <Sparkles size={14} aria-hidden="true" />;
    case 'flame': return <Flame size={14} aria-hidden="true" />;
    case 'zap': return <Zap size={14} aria-hidden="true" />;
    case 'swords': return <Swords size={14} aria-hidden="true" />;
    case 'trophy': return <Trophy size={14} aria-hidden="true" />;
    case 'star': return <Star size={14} aria-hidden="true" />;
    case 'shield': return <Shield size={14} aria-hidden="true" />;
  }
}

export const PokemonRankingsView: React.FC<PokemonRankingsViewProps> = ({
  lang,
  initialSearchQuery,
  initialCategory,
  initialSelectedType,
  onSearchChange
}) => {
  const t = translations[lang] || translations.cs;
  const router = useRouter();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery || '');
  const [selectedType, setSelectedType] = useState<string | null>(initialSelectedType || null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory || null);
  const [currentLeague, setCurrentLeague] = useState<string>(() => {
    if (initialCategory && ['great-league', 'ultra-league', 'master-league', 'little-cup', 'max-battles'].includes(initialCategory)) {
      return initialCategory;
    }
    return 'pve';
  });
  const [maxBattleRole, setMaxBattleRole] = useState<'attacker' | 'tank'>('attacker');

  const handleLeagueChange = (league: string) => {
    setCurrentLeague(league);
    if (league === 'pve') {
      setSelectedCategory(null);
      router.push(`/${lang}/rankings`);
    } else {
      setSelectedCategory(league);
      setSelectedType(null);
      router.push(`/${lang}/rankings/${league}`);
    }
    setVisibleCount(40);
  };
  const [expandedPokes, setExpandedPokes] = useState<Set<string>>(new Set());
  const [rankingMode, setRankingMode] = useState<'er' | 'basic'>('er');
  const [onlyReleased, setOnlyReleased] = useState<boolean>(true);
  const [visibleCount, setVisibleCount] = useState(40);
  const [isHubExpanded, setIsHubExpanded] = useState(true);
  const rankingsData = pokemonRankings;
  const hubCopy = RANKING_HUB_COPY[lang] || RANKING_HUB_COPY.en;

  const handleOpenPokemonDetail = useCallback((e: React.MouseEvent, url: string) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button, .meta-ranking-badge')) {
      return;
    }
    if (typeof window !== 'undefined') {
      const selection = window.getSelection?.();
      if (selection && selection.toString().trim().length > 0) {
        return;
      }
      if (e.metaKey || e.ctrlKey) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        router.push(url);
      }
    }
  }, [router]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('pogo_ranking_only_released');
      if (saved !== null) {
        setOnlyReleased(saved === 'true');
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (initialSearchQuery !== undefined && initialSearchQuery !== searchQuery) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    if (initialSelectedType !== undefined) {
      setSelectedType(initialSelectedType || null);
    }
  }, [initialSelectedType]);

  useEffect(() => {
    if (initialCategory !== undefined) {
      setSelectedCategory(initialCategory || null);
      if (['great-league', 'ultra-league', 'master-league', 'little-cup', 'max-battles'].includes(initialCategory)) {
        setCurrentLeague(initialCategory);
      } else {
        setCurrentLeague('pve');
      }
    }
  }, [initialCategory]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    onSearchChange?.(val);
  };

  const toggleReleasedOnly = () => {
    setOnlyReleased(prev => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('pogo_ranking_only_released', String(next));
        } catch {}
      }
      return next;
    });
  };

  useEffect(() => {
    setVisibleCount(40);
  }, [searchQuery, selectedType, rankingMode, onlyReleased]);

  const toggleExpand = useCallback((pokeKey: string) => {
    setExpandedPokes(prev => {
      const next = new Set(prev);
      if (next.has(pokeKey)) {
        next.delete(pokeKey);
      } else {
        next.add(pokeKey);
      }
      return next;
    });
  }, []);

  const getPokeKey = useCallback((poke: PokemonRankData) =>
    `${poke.name}-${poke.pokedexId}-${poke.bestChargedMove?.type || 'none'}-${poke.bestChargedMove?.name || 'none'}-${poke.bestFastMove?.name || 'none'}-${poke.isShadow ? '1' : '0'}-${poke.isMega ? '1' : '0'}-${poke.isPrimal ? '1' : '0'}`, []);

  const sortScoreMap = useMemo(() => {
    const map = new Map<PokemonRankData, number>();
    for (const poke of rankingsData) {
      const score =
        rankingMode === 'er'
          ? calculateDialgaDexMetrics(poke).rawEr
          : (poke.pveScore * 10) + (poke.dps * 0.5);
      map.set(poke, score);
    }
    return map;
  }, [rankingsData, rankingMode]);

  const getSortScore = useCallback((poke: PokemonRankData) => {
    const cached = sortScoreMap.get(poke);
    if (cached !== undefined) return cached;
    if (rankingMode === 'er') {
      const dd = calculateDialgaDexMetrics(poke);
      return dd.rawEr;
    }
    // Basic GamePress PVE Score + DPS precision
    return (poke.pveScore * 10) + (poke.dps * 0.5);
  }, [sortScoreMap, rankingMode]);

  // Comprehensive multi-factor decision tree to completely eliminate ties
  const dynamicSortFn = useCallback((a: PokemonRankData, b: PokemonRankData) => {
    // 1. Primary score comparison (Continuous ER or PVE score)
    const scoreA = getSortScore(a);
    const scoreB = getSortScore(b);
    if (Math.abs(scoreB - scoreA) > 0.0001) return scoreB - scoreA;

    // 2. Attack stat (Effective attack accounting for Shadow/Mega boost)
    const effAtkA = a.isShadow ? Math.round(a.attack * 1.2) : a.attack;
    const effAtkB = b.isShadow ? Math.round(b.attack * 1.2) : b.attack;
    if (effAtkB !== effAtkA) return effAtkB - effAtkA;

    // 3. Move DPS / Power
    if (b.dps !== a.dps) return b.dps - a.dps;

    // 4. Survivability Bulk (Def * Sta)
    const bulkA = (a.defense * a.stamina) / 100;
    const bulkB = (b.defense * b.stamina) / 100;
    if (Math.abs(bulkB - bulkA) > 0.01) return bulkB - bulkA;

    // 5. Max CP 100% IV
    if (b.maxCp !== a.maxCp) return b.maxCp - a.maxCp;

    // 6. Tier hierarchy: Primal/Mega (3) > Shadow (2) > Normal (1)
    const tierA = a.isPrimal ? 3 : a.isMega ? 3 : a.isShadow ? 2 : 1;
    const tierB = b.isPrimal ? 3 : b.isMega ? 3 : b.isShadow ? 2 : 1;
    if (tierB !== tierA) return tierB - tierA;

    // 7. Pokédex ID (Lower generation/ID first for stability)
    if (a.pokedexId !== b.pokedexId) return a.pokedexId - b.pokedexId;

    // 8. Move Names (Alphabetical deterministic tie-breaker)
    const moveComp = (b.bestChargedMove?.name || '').localeCompare(a.bestChargedMove?.name || '');
    if (moveComp !== 0) return moveComp;

    return a.name.localeCompare(b.name);
  }, [getSortScore]);

  // Compute primary builds for overall ranking (single best build per Pokemon)
  const overallSortedRankings = useMemo(() => {
    let list = rankingsData.filter(p => p.isOverallBest !== false);
    if (onlyReleased) {
      list = list.filter(isPokemonReleasedInGo);
    }
    return [...list].sort(dynamicSortFn);
  }, [rankingsData, onlyReleased, dynamicSortFn]);

  // Compute the FULL sorted list of all builds — used to derive stable type ranks and counter matchups
  const fullSortedRankings = useMemo(() => {
    let list = rankingsData;
    if (onlyReleased) {
      list = list.filter(isPokemonReleasedInGo);
    }
    return [...list].sort(dynamicSortFn);
  }, [rankingsData, onlyReleased, dynamicSortFn]);

  // Map: uniqueKey -> overall rank (1-based, continuous in overall view)
  const overallRankMap = useMemo(() => {
    const map = new Map<string, number>();
    let overallIdx = 0;
    for (const poke of fullSortedRankings) {
      while (overallIdx < overallSortedRankings.length && dynamicSortFn(overallSortedRankings[overallIdx], poke) < 0) {
        overallIdx++;
      }
      map.set(getPokeKey(poke), overallIdx + 1);
    }
    return map;
  }, [overallSortedRankings, fullSortedRankings, getPokeKey, dynamicSortFn]);

  // Map: uniqueKey -> rank within its attack type (based on bestChargedMove.type)
  const typeRankMap = useMemo(() => {
    const map = new Map<string, number>();
    const byType = new Map<string, typeof pokemonRankings>();
    fullSortedRankings.forEach(poke => {
      const attackType = poke.bestChargedMove?.type || poke.types[0];
      if (!byType.has(attackType)) byType.set(attackType, []);
      byType.get(attackType)!.push(poke);
    });
    byType.forEach(list => {
      list.forEach((poke, idx) => {
        const key = getPokeKey(poke);
        map.set(key, idx + 1);
      });
    });
    return map;
  }, [fullSortedRankings, getPokeKey]);

  // Filtered + sorted list for display
  const filteredRankings = useMemo(() => {
    let result = [...rankingsData];
    const trimmedQuery = searchQuery.trim().toLowerCase();
    const isDirectDexLookup = trimmedQuery.startsWith('#') && /^\d+$/.test(trimmedQuery.slice(1));

    // Filter by released status strictly (except when directly looking up a specific Pokédex #ID page)
    if (onlyReleased && !isDirectDexLookup) {
      result = result.filter(isPokemonReleasedInGo);
    }

    // When type is selected, filter strictly by charged move type (specialist raid attackers)
    if (selectedType) {
      result = result.filter(poke => poke.bestChargedMove?.type === selectedType);
    } else {
      // In global view (no type selected), only show 1 best overall build per species/form
      // to avoid duplicate entries for the same Pokémon
      result = result.filter(poke => poke.isOverallBest !== false);
    }

    // Filter by category or main league when active
    if (currentLeague === 'great-league') {
      result = result.filter(poke => META_INDEX[poke.slug]?.pvp?.great != null);
      const seen = new Set<string>();
      result = result.filter(poke => {
        const s = poke.slug || String(poke.pokedexId);
        if (seen.has(s)) return false;
        seen.add(s);
        return true;
      });
      result.sort((a, b) => {
        const rankA = META_INDEX[a.slug]?.pvp?.great?.rank ?? 9999;
        const rankB = META_INDEX[b.slug]?.pvp?.great?.rank ?? 9999;
        return rankA - rankB;
      });
    } else if (currentLeague === 'ultra-league') {
      result = result.filter(poke => META_INDEX[poke.slug]?.pvp?.ultra != null);
      const seen = new Set<string>();
      result = result.filter(poke => {
        const s = poke.slug || String(poke.pokedexId);
        if (seen.has(s)) return false;
        seen.add(s);
        return true;
      });
      result.sort((a, b) => {
        const rankA = META_INDEX[a.slug]?.pvp?.ultra?.rank ?? 9999;
        const rankB = META_INDEX[b.slug]?.pvp?.ultra?.rank ?? 9999;
        return rankA - rankB;
      });
    } else if (currentLeague === 'master-league') {
      result = result.filter(poke => META_INDEX[poke.slug]?.pvp?.master != null);
      const seen = new Set<string>();
      result = result.filter(poke => {
        const s = poke.slug || String(poke.pokedexId);
        if (seen.has(s)) return false;
        seen.add(s);
        return true;
      });
      result.sort((a, b) => {
        const rankA = META_INDEX[a.slug]?.pvp?.master?.rank ?? 9999;
        const rankB = META_INDEX[b.slug]?.pvp?.master?.rank ?? 9999;
        return rankA - rankB;
      });
    } else if (currentLeague === 'little-cup') {
      result = result.filter(poke => META_INDEX[poke.slug]?.pvp?.little != null);
      const seen = new Set<string>();
      result = result.filter(poke => {
        const s = poke.slug || String(poke.pokedexId);
        if (seen.has(s)) return false;
        seen.add(s);
        return true;
      });
      result.sort((a, b) => {
        const rankA = META_INDEX[a.slug]?.pvp?.little?.rank ?? 9999;
        const rankB = META_INDEX[b.slug]?.pvp?.little?.rank ?? 9999;
        return rankA - rankB;
      });
    } else if (currentLeague === 'max-battles') {
      result = result.filter(poke => META_INDEX[poke.slug]?.maxBattle != null);
      const seen = new Set<string>();
      result = result.filter(poke => {
        const s = poke.slug || String(poke.pokedexId);
        if (seen.has(s)) return false;
        seen.add(s);
        return true;
      });
      result.sort((a, b) => {
        const metaA = META_INDEX[a.slug]?.maxBattle;
        const metaB = META_INDEX[b.slug]?.maxBattle;
        if (maxBattleRole === 'tank') {
          return (metaA?.tankRank?.rank ?? 9999) - (metaB?.tankRank?.rank ?? 9999);
        }
        return (metaA?.attackerRank?.rank ?? 9999) - (metaB?.attackerRank?.rank ?? 9999);
      });
    } else if (selectedCategory) {
      if (selectedCategory === 'best-mega') {
        result = result.filter(poke => poke.isMega || poke.isPrimal);
      } else if (selectedCategory === 'best-shadow') {
        result = result.filter(poke => poke.isShadow);
      } else if (selectedCategory === 'best-gym-defenders') {
        result = result.filter(poke => !poke.isMega && !poke.isPrimal && !poke.isShadow && poke.maxCp <= 4200);
      }
    }

    // Filter by search query (supports English name, translated name, #pokedexId, and forms)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const numQuery = q.replace(/^#/, '');
      const isExactDexQuery = q.startsWith('#') && /^\d+$/.test(numQuery);
      result = result.filter(poke => {
        if (isExactDexQuery) {
          return poke.pokedexId.toString() === numQuery;
        }
        const engName = poke.name.toLowerCase();
        const transName = getPokemonName(poke.name, lang).toLowerCase();
        return (
          engName.includes(q) ||
          transName.includes(q) ||
          poke.pokedexId.toString() === numQuery ||
          `#${poke.pokedexId}` === q ||
          (q === 'mega' && (poke.isMega || engName.includes('mega'))) ||
          (q === 'shadow' && (poke.isShadow || engName.includes('shadow'))) ||
          (q === 'primal' && (poke.isPrimal || engName.includes('primal')))
        );
      });
    }

    if (['great-league', 'ultra-league', 'master-league', 'little-cup', 'max-battles'].includes(currentLeague)) {
      return result; // Already sorted by league rank
    }
    if (selectedCategory === 'max-cp') {
      return result.sort((a, b) => b.maxCp - a.maxCp || dynamicSortFn(a, b));
    }
    if (selectedCategory === 'best-gym-defenders') {
      return result.sort((a, b) => (b.defense * b.stamina) - (a.defense * a.stamina) || dynamicSortFn(a, b));
    }

    return result.sort(dynamicSortFn);
  }, [rankingsData, onlyReleased, selectedCategory, searchQuery, selectedType, dynamicSortFn, lang, currentLeague, maxBattleRole]);

  // Auto-expand matching Pokemon when search query is active
  useEffect(() => {
    if (searchQuery.trim() && filteredRankings.length > 0) {
      const firstPoke = filteredRankings[0];
      const key = getPokeKey(firstPoke);
      setExpandedPokes(prev => {
        if (!prev.has(key)) {
          const next = new Set(prev);
          next.add(key);
          return next;
        }
        return prev;
      });
    }
  }, [searchQuery, filteredRankings, getPokeKey]);

  return (
    <div className="pokemon-rankings-container">
      <div className="rankings-header-card guides-header">
        <div className="guides-title-badge">
          <Trophy size={16} />
          {currentLeague === 'great-league'
            ? 'Great League PvP (CP ≤ 1500)'
            : currentLeague === 'ultra-league'
            ? 'Ultra League PvP (CP ≤ 2500)'
            : currentLeague === 'master-league'
            ? 'Master League PvP (Open)'
            : currentLeague === 'little-cup'
            ? 'Little Cup PvP (CP ≤ 500)'
            : currentLeague === 'max-battles'
            ? 'Max Battles (Dynamax & Gigantamax)'
            : (lang === 'cs' ? 'PvE & Raid Meta Žebříčky' : lang === 'ja' ? '最強ポケモンランキング' : lang === 'ru' ? 'Рейтинги и тир-лист' : 'PvE & Raid Meta Rankings')}
        </div>
        <div className="rankings-title-row">
          <div className="rankings-title-left">
            <h1 className="tab-seo-title" style={{ margin: 0, padding: 0 }}>
              {currentLeague === 'great-league'
                ? ((t as any).ranking_league_great || 'Great League (1500)')
                : currentLeague === 'ultra-league'
                ? ((t as any).ranking_league_ultra || 'Ultra League (2500)')
                : currentLeague === 'master-league'
                ? ((t as any).ranking_league_master || 'Master League')
                : currentLeague === 'little-cup'
                ? ((t as any).ranking_league_little || 'Little Cup (500)')
                : currentLeague === 'max-battles'
                ? ((t as any).ranking_league_max || 'Max Battles')
                : t.ranking_title}
            </h1>
          </div>
          <div className="ranking-mode-selector-header">
            <button
              type="button"
              className={`mode-toggle-btn released-filter-btn ${onlyReleased ? 'active' : ''}`}
              onClick={toggleReleasedOnly}
              title={onlyReleased ? (t as any).ranking_filter_released_tooltip : (t as any).ranking_filter_all}
              aria-label="Filter released Pokemon in Pokemon GO"
            >
              <Sparkles size={13} />
              <span>{onlyReleased ? (t as any).ranking_filter_released_only : (t as any).ranking_filter_all}</span>
            </button>
            {currentLeague === 'pve' && (
              <>
                <button
                  type="button"
                  className={`mode-toggle-btn ${rankingMode === 'er' ? 'active' : ''}`}
                  onClick={() => setRankingMode('er')}
                  title="Equivalent ranking (DialgaDex ER)"
                >
                  <SlidersHorizontal size={13} />
                  <span>{t.ranking_metric_eq}</span>
                </button>
                <button
                  type="button"
                  className={`mode-toggle-btn ${rankingMode === 'basic' ? 'active' : ''}`}
                  onClick={() => setRankingMode('basic')}
                  title="Basic ranking (GamePress PVE Score)"
                >
                  <Zap size={13} />
                  <span>{t.ranking_metric_basic}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <p className="tab-seo-description" style={{ margin: '2px 0 6px 0' }}>
          {currentLeague === 'great-league'
            ? (lang === 'cs' ? 'Nejlepší Pokémoni pro PvP Great League (do 1500 CP) na základě reálných soubojových simulací PvPoke.' : 'Top Pokémon for PvP Great League (CP ≤ 1500) based on realistic PvPoke battle simulations.')
            : currentLeague === 'ultra-league'
            ? (lang === 'cs' ? 'Nejlepší Pokémoni pro PvP Ultra League (do 2500 CP) na základě reálných soubojových simulací PvPoke.' : 'Top Pokémon for PvP Ultra League (CP ≤ 2500) based on realistic PvPoke battle simulations.')
            : currentLeague === 'master-league'
            ? (lang === 'cs' ? 'Nejlepší Pokémoni pro PvP Master League (neomezené CP) na základě reálných soubojových simulací PvPoke.' : 'Top Pokémon for PvP Master League (Open uncapped CP) based on realistic PvPoke battle simulations.')
            : currentLeague === 'little-cup'
            ? (lang === 'cs' ? 'Nejlepší Pokémoni pro PvP Little Cup (do 500 CP) na základě reálných soubojových simulací PvPoke.' : 'Top Pokémon for PvP Little Cup (CP ≤ 500) based on realistic PvPoke battle simulations.')
            : currentLeague === 'max-battles'
            ? (lang === 'cs' ? 'Nejlepší Pokémoni pro Max Battles (Dynamax & Gigantamax) rozdělení na útočníky a tanky/podporu.' : 'Top Pokémon for Max Battles (Dynamax & Gigantamax) ranked by Max Move DPS and Tank survivability.')
            : (t as any).seo_ranking_desc}
        </p>

        {/* League Switcher Navigation Bar */}
        <div className="rankings-leagues-nav-bar">
          <button
            type="button"
            className={`league-nav-btn ${currentLeague === 'pve' ? 'active' : ''}`}
            onClick={() => handleLeagueChange('pve')}
          >
            <img src="/icons/leagues/raid.png" alt="Raid" className="league-nav-icon-img" />
            <span>{(t as any).ranking_league_pve || 'PvE Raidy'}</span>
          </button>
          <button
            type="button"
            className={`league-nav-btn ${currentLeague === 'great-league' ? 'active' : ''}`}
            onClick={() => handleLeagueChange('great-league')}
          >
            <img src="/icons/leagues/great.png" alt="GL" className="league-nav-icon-img" />
            <span>{(t as any).ranking_league_great || 'Great League (1500)'}</span>
          </button>
          <button
            type="button"
            className={`league-nav-btn ${currentLeague === 'ultra-league' ? 'active' : ''}`}
            onClick={() => handleLeagueChange('ultra-league')}
          >
            <img src="/icons/leagues/ultra.png" alt="UL" className="league-nav-icon-img" />
            <span>{(t as any).ranking_league_ultra || 'Ultra League (2500)'}</span>
          </button>
          <button
            type="button"
            className={`league-nav-btn ${currentLeague === 'master-league' ? 'active' : ''}`}
            onClick={() => handleLeagueChange('master-league')}
          >
            <img src="/icons/leagues/master.png" alt="ML" className="league-nav-icon-img" />
            <span>{(t as any).ranking_league_master || 'Master League'}</span>
          </button>
          <button
            type="button"
            className={`league-nav-btn ${currentLeague === 'little-cup' ? 'active' : ''}`}
            onClick={() => handleLeagueChange('little-cup')}
          >
            <img src="/icons/leagues/little.png" alt="LC" className="league-nav-icon-img" />
            <span>{(t as any).ranking_league_little || 'Little Cup (500)'}</span>
          </button>
          <button
            type="button"
            className={`league-nav-btn ${currentLeague === 'max-battles' ? 'active' : ''}`}
            onClick={() => handleLeagueChange('max-battles')}
          >
            <img src="/icons/leagues/max.png" alt="Max" className="league-nav-icon-img" />
            <span>{(t as any).ranking_league_max || 'Max Battles'}</span>
          </button>
        </div>

        {/* Max Battles Role Selector */}
        {currentLeague === 'max-battles' && (
          <div className="max-battle-role-selector">
            <button
              type="button"
              className={`mode-toggle-btn ${maxBattleRole === 'attacker' ? 'active' : ''}`}
              onClick={() => setMaxBattleRole('attacker')}
            >
              <Zap size={13} />
              <span>{lang === 'cs' ? 'Max Útočníci' : lang === 'ja' ? 'マックスアタッカー' : lang === 'ru' ? 'Макс Атакующие' : 'Max Attackers'}</span>
            </button>
            <button
              type="button"
              className={`mode-toggle-btn ${maxBattleRole === 'tank' ? 'active' : ''}`}
              onClick={() => setMaxBattleRole('tank')}
            >
              <ShieldCheck size={13} />
              <span>{lang === 'cs' ? 'Tanci & Podpora' : lang === 'ja' ? 'タンク・サポーター' : lang === 'ru' ? 'Танки и Поддержка' : 'Tanks & Support'}</span>
            </button>
          </div>
        )}

        <div className="search-bar-wrapper">
          <Search size={18} className="search-icon" />
          <input 
            type="text"
            className="ranking-search-input"
            placeholder={t.ranking_search_placeholder}
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>

        {currentLeague === 'pve' && (
          <div className="types-filter-container">
            <Link
              href={`/${lang}/rankings`}
              className={`type-filter-btn ${selectedType === null && !selectedCategory ? 'active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                setSelectedType(null);
                setSelectedCategory(null);
              }}
              style={{ textDecoration: 'none' }}
            >
              <Trophy size={14} style={{ marginRight: '6px' }} />
              {t.ranking_type_all}
            </Link>
            {ALL_TYPES.map(type => {
              const typeClass = type.toLowerCase();
              const cfg = TYPE_COLORS[type] || TYPE_COLORS.Normal;
              const isSelected = selectedType === type;
              return (
                <Link
                  key={type}
                  href={`/${lang}/rankings/attackers-${typeClass}`}
                  className={`type-filter-btn type-${typeClass} ${isSelected ? 'active' : ''}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setSelectedType(type);
                    setSelectedCategory(null);
                  }}
                  style={{
                    textDecoration: 'none',
                    backgroundColor: isSelected ? cfg.accent : cfg.bg,
                    borderColor: isSelected ? cfg.accent : cfg.border,
                    boxShadow: isSelected ? `0 0 12px ${cfg.border}` : 'none'
                  }}
                >
                  <TypeIcon
                    type={typeClass}
                    size={15}
                    className="filter-type-icon"
                  />
                  {type}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="rankings-list">
        {filteredRankings.length === 0 ? (
          <div className="no-rankings-found">
            <p>{t.ranking_no_results}</p>
          </div>
        ) : (
          filteredRankings.slice(0, visibleCount).map((poke, indexInFiltered) => {
            const pokeKey = getPokeKey(poke);
            const pokeSlug = poke.slug || POKEDEX_MAP[poke.pokedexId]?.slug || poke.name.toLowerCase().replace(/[^a-z0-9]/g, '-');
            const metaEntry = META_INDEX[pokeSlug];

            let pvpRank = 0;
            let pvpScore = 0;
            let pvpData: any = null;
            if (currentLeague === 'great-league') {
              pvpData = metaEntry?.pvp?.great;
              pvpRank = pvpData?.rank ?? (indexInFiltered + 1);
              pvpScore = pvpData?.score ?? 0;
            } else if (currentLeague === 'ultra-league') {
              pvpData = metaEntry?.pvp?.ultra;
              pvpRank = pvpData?.rank ?? (indexInFiltered + 1);
              pvpScore = pvpData?.score ?? 0;
            } else if (currentLeague === 'master-league') {
              pvpData = metaEntry?.pvp?.master;
              pvpRank = pvpData?.rank ?? (indexInFiltered + 1);
              pvpScore = pvpData?.score ?? 0;
            } else if (currentLeague === 'little-cup') {
              pvpData = metaEntry?.pvp?.little;
              pvpRank = pvpData?.rank ?? (indexInFiltered + 1);
              pvpScore = pvpData?.score ?? 0;
            }

            const maxData = metaEntry?.maxBattle;
            const isTank = maxBattleRole === 'tank';
            const maxRank = (isTank ? maxData?.tankRank?.rank : maxData?.attackerRank?.rank) ?? (indexInFiltered + 1);
            const maxScore = (isTank ? maxData?.tankRank?.score : maxData?.attackerRank?.score) ?? 0;
            const maxAtkType = maxData?.attackerRank?.type;

            const overallRank = (!selectedType && !selectedCategory && !searchQuery.trim())
              ? (indexInFiltered + 1)
              : (overallRankMap.get(pokeKey) ?? 1);
            const primaryType = selectedType || poke.bestChargedMove?.type || poke.types[0];
            const typeRank = selectedType ? indexInFiltered + 1 : (typeRankMap.get(pokeKey) ?? 1);
            const isExpanded = expandedPokes.has(pokeKey) || (searchQuery.trim() !== '' && indexInFiltered === 0);

            const isFastLegacy = isLegacyMove(poke.bestFastMove.name);
            const isChargedLegacy = isLegacyMove(poke.bestChargedMove.name);
            const counterTypes = getCounterTypes(poke.types);
            const topCounters = getTopCountersForPokemon(poke, fullSortedRankings);
            const topMovesets = getTopMovesetsForPokemon(poke);
            const dialgaDex = calculateDialgaDexMetrics(poke);
            const isReleased = isPokemonReleasedInGo(poke);
            const pokedexUrl = `/${lang}/pokedex/${poke.slug || POKEDEX_MAP[poke.pokedexId]?.slug || poke.pokedexId}${poke.variantId ? `?variant=${encodeURIComponent(poke.variantId)}` : ''}`;

            return (
              <div 
                key={pokeKey} 
                className={`ranking-pokemon-row ${!isExpanded ? 'collapsed' : ''} ${!isReleased ? 'unreleased-pokemon' : ''}`}
                onClick={(e) => handleOpenPokemonDetail(e, pokedexUrl)}
                style={{ cursor: 'pointer' }}
              >
                <div className="ranking-row-top-main">
                  <div className="ranking-rank-col">
                    {currentLeague === 'great-league' ? (
                      <div className="rank-badge rank-overall" title="Great League Rank" style={{ background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.35), rgba(14, 165, 233, 0.15))', borderColor: 'rgba(56, 189, 248, 0.6)' }}>
                        <div className="rank-num-row">
                          <span className="rank-hash">#</span>
                          <span className="rank-num">{pvpRank}</span>
                        </div>
                        <span className="rank-lbl" style={{ color: '#38bdf8' }}>GREAT</span>
                      </div>
                    ) : currentLeague === 'ultra-league' ? (
                      <div className="rank-badge rank-overall" title="Ultra League Rank" style={{ background: 'linear-gradient(135deg, rgba(250, 204, 21, 0.35), rgba(234, 179, 8, 0.15))', borderColor: 'rgba(250, 204, 21, 0.6)' }}>
                        <div className="rank-num-row">
                          <span className="rank-hash">#</span>
                          <span className="rank-num">{pvpRank}</span>
                        </div>
                        <span className="rank-lbl" style={{ color: '#facc15' }}>ULTRA</span>
                      </div>
                    ) : currentLeague === 'master-league' ? (
                      <div className="rank-badge rank-overall" title="Master League Rank" style={{ background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.35), rgba(147, 51, 234, 0.15))', borderColor: 'rgba(168, 85, 247, 0.6)' }}>
                        <div className="rank-num-row">
                          <span className="rank-hash">#</span>
                          <span className="rank-num">{pvpRank}</span>
                        </div>
                        <span className="rank-lbl" style={{ color: '#c084fc' }}>MASTER</span>
                      </div>
                    ) : currentLeague === 'little-cup' ? (
                      <div className="rank-badge rank-overall" title="Little Cup Rank" style={{ background: 'linear-gradient(135deg, rgba(251, 113, 133, 0.35), rgba(244, 63, 94, 0.15))', borderColor: 'rgba(251, 113, 133, 0.6)' }}>
                        <div className="rank-num-row">
                          <span className="rank-hash">#</span>
                          <span className="rank-num">{pvpRank}</span>
                        </div>
                        <span className="rank-lbl" style={{ color: '#fb7185' }}>LITTLE</span>
                      </div>
                    ) : currentLeague === 'max-battles' ? (
                      <>
                        <div className="rank-badge rank-overall" title="Max Battle Rank" style={{ background: 'linear-gradient(135deg, rgba(192, 132, 252, 0.35), rgba(168, 85, 247, 0.15))', borderColor: 'rgba(192, 132, 252, 0.6)' }}>
                          <div className="rank-num-row">
                            <span className="rank-hash">#</span>
                            <span className="rank-num">{maxRank}</span>
                          </div>
                          <span className="rank-lbl" style={{ color: '#c084fc' }}>{isTank ? 'TANK' : 'MAX'}</span>
                        </div>
                        {!isTank && maxAtkType && (
                          <div className="rank-badge rank-type" title={`Max Move: ${maxAtkType}`} style={{ background: `linear-gradient(135deg, ${getMoveTypeColor(maxAtkType)}cc, ${getMoveTypeColor(maxAtkType)}66)` }}>
                            <div className="rank-num-row">
                              <span className="rank-hash">#</span>
                              <span className="rank-num">{maxRank}</span>
                            </div>
                            <span className="rank-lbl">{maxAtkType.toUpperCase()}</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="rank-badge rank-overall" title="Celkové pořadí">
                          <div className="rank-num-row">
                            <span className="rank-hash">#</span>
                            <span className="rank-num">{overallRank}</span>
                          </div>
                          <span className="rank-lbl">OVERALL</span>
                        </div>
                        <div className="rank-badge rank-type" title={`Pořadí v typu ${primaryType}`} style={{ background: `linear-gradient(135deg, ${getMoveTypeColor(primaryType)}cc, ${getMoveTypeColor(primaryType)}66)` }}>
                          <div className="rank-num-row">
                            <span className="rank-hash">#</span>
                            <span className="rank-num">{typeRank}</span>
                          </div>
                          <span className="rank-lbl">{primaryType.toUpperCase()}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {['great-league', 'ultra-league', 'master-league', 'little-cup'].includes(currentLeague) ? (
                    <div className="ranking-score-badge" style={{
                      background: pvpScore >= 90
                        ? 'linear-gradient(135deg, #eab308, #ca8a04)'
                        : pvpScore >= 80
                        ? 'linear-gradient(135deg, #a855f7, #7e22ce)'
                        : 'linear-gradient(135deg, #3b82f6, #1d4ed8)'
                    }}>
                      <span className="score-val">{pvpScore.toFixed(1)}</span>
                      <span className="score-lbl">PVP</span>
                    </div>
                  ) : currentLeague === 'max-battles' ? (
                    <div className="ranking-score-badge" style={{
                      background: maxScore >= 85
                        ? 'linear-gradient(135deg, #eab308, #ca8a04)'
                        : maxScore >= 70
                        ? 'linear-gradient(135deg, #a855f7, #7e22ce)'
                        : 'linear-gradient(135deg, #3b82f6, #1d4ed8)'
                    }}>
                      <span className="score-val">{maxScore.toFixed(1)}</span>
                      <span className="score-lbl">MAX</span>
                    </div>
                  ) : (
                    <div className="ranking-score-badge" style={{
                      background: (rankingMode === 'er' ? dialgaDex.rawEr : poke.pveScore) >= 75
                        ? 'linear-gradient(135deg, #eab308, #ca8a04)'
                        : (rankingMode === 'er' ? dialgaDex.rawEr : poke.pveScore) >= 60
                        ? 'linear-gradient(135deg, #a855f7, #7e22ce)'
                        : 'linear-gradient(135deg, #3b82f6, #1d4ed8)'
                    }}>
                      <span className="score-val">
                        {rankingMode === 'er' ? dialgaDex.rawEr.toFixed(1) : poke.pveScore}
                      </span>
                      <span className="score-lbl">
                        {rankingMode === 'er' ? 'ER' : 'BASIC'}
                      </span>
                    </div>
                  )}

                  <a
                    href={pokedexUrl}
                    className="ranking-poke-img-wrapper"
                    style={{ position: 'relative', textDecoration: 'none' }}
                    aria-label={getPokemonName(poke.name, lang)}
                  >
                    <img 
                      src={resolveImage(undefined, undefined, poke.name, false)} 
                      alt={poke.name} 
                      className="ranking-poke-img"
                      onError={(e) => {
                        handlePokemonImageError(e.target as HTMLImageElement, poke.name, false);
                      }}
                    />
                    {poke.isShadow && (
                      <img 
                        src={SHADOW_ICON_URL} 
                        alt="Shadow" 
                        className="poke-sprite-badge-bottom-left shadow-badge-img"
                        title="Shadow Pokémon"
                        onError={(e) => handleShadowIconError(e.target as HTMLImageElement)}
                      />
                    )}
                    {poke.isPrimal && (
                      <img 
                        src={PRIMAL_ICON_URL} 
                        alt="Primal" 
                        className="poke-sprite-badge-bottom-left mega-badge-img"
                        title="Primal Pokémon"
                        onError={(e) => handlePrimalIconError(e.target as HTMLImageElement)}
                      />
                    )}
                    {poke.isMega && !poke.isPrimal && (
                      <img 
                        src={MEGA_ICON_URL} 
                        alt="Mega" 
                        className="poke-sprite-badge-bottom-left mega-badge-img"
                        title="Mega Pokémon"
                        onError={(e) => handleMegaIconError(e.target as HTMLImageElement)}
                      />
                    )}
                  </a>

                  <div className="ranking-poke-main-info">
                    <div className="poke-title-flex">
                      <a
                        href={pokedexUrl}
                        className="poke-name"
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        {getPokemonName(poke.name, lang)}
                      </a>
                      <span className="poke-dex-id">#{poke.pokedexId}</span>
                    </div>
                    <div className="poke-badges-flex">
                      <div className="poke-types-row">
                        {poke.types.map(type => (
                          <TypeBadge key={type} typeStr={type} lang={lang} />
                        ))}
                      </div>
                      {poke.isShadow && (
                        <span className="status-tag shadow-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <img src={SHADOW_ICON_URL} alt="Shadow" style={{ width: '12px', height: '12px', objectFit: 'contain' }} onError={(e) => handleShadowIconError(e.target as HTMLImageElement)} />
                          {getStatusTagName('Shadow', lang)}
                        </span>
                      )}
                      {poke.isMega && (
                        <span className="status-tag mega-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <img src={MEGA_ICON_URL} alt="Mega" style={{ width: '12px', height: '12px', objectFit: 'contain' }} onError={(e) => handleMegaIconError(e.target as HTMLImageElement)} />
                          {getStatusTagName('Mega', lang)}
                        </span>
                      )}
                      {poke.isPrimal && (
                        <span className="status-tag primal-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <img src={PRIMAL_ICON_URL} alt="Primal" style={{ width: '12px', height: '12px', objectFit: 'contain' }} onError={(e) => handlePrimalIconError(e.target as HTMLImageElement)} />
                          {getStatusTagName('Primal', lang)}
                        </span>
                      )}
                      {!isReleased && (
                        <span className="status-tag unreleased-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} />
                          {(t as any).ranking_unreleased_badge || 'Nevydáno v GO'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="ranking-badges-col">
                    <PokemonMetaRankingBadges
                      slug={pokeSlug}
                      lang={lang}
                      meta={META_INDEX[pokeSlug.toLowerCase().trim()] || null}
                      size="sm"
                      maxItems={8}
                    />
                  </div>

                  <div className="ranking-moveset-col">
                    <div className="moveset-header-row">
                      <span className="moveset-header">
                        {['great-league', 'ultra-league', 'master-league', 'little-cup'].includes(currentLeague)
                          ? 'PvP Moveset:'
                          : currentLeague === 'max-battles'
                          ? 'Max Moveset:'
                          : `${t.ranking_ideal_moveset}:`}
                      </span>
                      {currentLeague === 'pve' && poke.dps && poke.dps > 0 && (
                        <span className="moveset-dps">
                          eDPS: <strong>{dialgaDex.eDps}</strong>
                        </span>
                      )}
                    </div>
                    {['great-league', 'ultra-league', 'master-league', 'little-cup'].includes(currentLeague) && pvpData?.moveset && pvpData.moveset.length > 0 ? (
                      <div className="moves-box">
                        <span className="fast-move" title="Fast Move">
                          <Zap size={12} style={{ color: '#38bdf8', marginRight: '4px', verticalAlign: 'middle' }} />
                          <span>{formatPvpMoveName(pvpData.moveset[0])}</span>
                        </span>
                        <span className="move-divider">+</span>
                        <span className="charged-move" title="Charged Moves">
                          <Swords size={12} style={{ color: '#c084fc', marginRight: '4px', verticalAlign: 'middle' }} />
                          <span>{pvpData.moveset.slice(1).map(formatPvpMoveName).join(' / ')}</span>
                        </span>
                      </div>
                    ) : currentLeague === 'max-battles' && maxData ? (
                      <div className="moves-box">
                        <span className="fast-move">
                          <MoveTypeBadgeWithIcon type={poke.bestFastMove.type} />
                          <MoveNameWithBadges move={poke.bestFastMove} isLegacy={isFastLegacy} />
                        </span>
                        <span className="move-divider">+</span>
                        <span className="charged-move">
                          <Sparkles size={12} style={{ color: '#fbbf24', marginRight: '4px', verticalAlign: 'middle' }} />
                          <span>{isTank && maxData?.tankRank?.isHealer ? 'Max Spirit (Heal)' : maxData?.attackerRank?.maxMove || 'Max Attack'}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="moves-box">
                        <span className="fast-move">
                          <MoveTypeBadgeWithIcon type={poke.bestFastMove.type} />
                          <MoveNameWithBadges move={poke.bestFastMove} isLegacy={isFastLegacy} />
                        </span>
                        <span className="move-divider">+</span>
                        <span className="charged-move">
                          <MoveTypeBadgeWithIcon type={poke.bestChargedMove.type} />
                          <MoveNameWithBadges move={poke.bestChargedMove} isLegacy={isChargedLegacy} />
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      className="poke-expand-hint-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(pokeKey);
                      }}
                      aria-expanded={isExpanded}
                      title={isExpanded ? (lang === 'cs' ? 'Skrýt detaily' : 'Hide details') : (lang === 'cs' ? 'Zobrazit detaily' : 'Show details')}
                    >
                      <span className="expand-hint-text">
                        {isExpanded ? (lang === 'cs' ? 'Zavřít' : 'Close') : (lang === 'cs' ? 'Detaily' : 'Details')}
                      </span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="poke-expanded-details-panel" onClick={(e) => e.stopPropagation()}>
                    <div className="expanded-divider"></div>

                    <div className="expanded-base-stats-bar">
                      <div className="base-stat-item atk">
                        <span className="base-stat-icon"><Sword size={14} style={{ color: '#f87171' }} /></span>
                        <span className="base-stat-label">{t.ranking_attack}:</span>
                        <strong className="base-stat-val">{poke.attack}</strong>
                      </div>
                      <div className="base-stat-item def">
                        <span className="base-stat-icon"><ShieldAlert size={14} style={{ color: '#60a5fa' }} /></span>
                        <span className="base-stat-label">{t.ranking_defense}:</span>
                        <strong className="base-stat-val">{poke.defense}</strong>
                      </div>
                      <div className="base-stat-item hp">
                        <span className="base-stat-icon"><Heart size={14} style={{ color: '#4ade80' }} /></span>
                        <span className="base-stat-label">{t.ranking_stamina}:</span>
                        <strong className="base-stat-val">{poke.stamina}</strong>
                      </div>
                      <div className="base-stat-item cp">
                        <span className="base-stat-icon"><Star size={14} style={{ color: '#fbbf24' }} /></span>
                        <span className="base-stat-label">Max CP:</span>
                        <strong className="base-stat-val">{poke.maxCp}</strong>
                      </div>
                    </div>

                    <div className="expanded-sections-grid">
                      {/* Top 5 Moveset Combinations */}
                      <div className="movesets-top5-card">
                        <h4 className="expanded-card-title">
                          <Zap size={15} style={{ color: '#c084fc' }} />
                          {lang === 'cs' ? 'Top 5 Kombinací Movesetů' : 'Top 5 Moveset Combinations'}
                        </h4>
                        <div className="movesets-table">
                          {topMovesets.map((ms, index) => (
                            <div key={index} className={`moveset-row-item ${index === 0 ? 'best-moveset' : ''}`}>
                              <div className="moveset-main-col">
                                <span className="moveset-rank-index">#{index + 1}</span>
                                <div className="moveset-moves-pair">
                                  <span className="moveset-move">
                                    <MoveTypeBadgeWithIcon type={ms.fastMove.type} />
                                    <MoveNameWithBadges move={ms.fastMove} isLegacy={ms.fastMove.isLegacy} />
                                  </span>
                                  <span className="moveset-plus">+</span>
                                  <span className="moveset-move">
                                    <MoveTypeBadgeWithIcon type={ms.chargedMove.type} />
                                    <MoveNameWithBadges move={ms.chargedMove} isLegacy={ms.chargedMove.isLegacy} />
                                  </span>
                                </div>
                              </div>
                              <div className="moveset-stats-badge">
                                <span className="moveset-dps-val">{ms.dps} DPS</span>
                                <span className="moveset-pct">{ms.pctOfBest}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <span className="legacy-legend-hint">
                          <span className="legacy-asterisk">*</span> {lang === 'cs' ? 'Elite TM / Legacy útok' : 'Elite TM / Legacy move'}
                          <span className="plus-move-badge" style={{ margin: '0 4px 0 10px' }}>+</span> {lang === 'cs' ? 'Mega Level 4 / Apex Plus útok' : 'Mega Level 4 / Apex Plus move'}
                        </span>
                      </div>

                      {/* Optimal Counters & Weaknesses */}
                      <div className="counters-section-card">
                        <h4 className="expanded-card-title">
                          <Target size={15} style={{ color: '#f87171' }} />
                          {t.ranking_top_counters} - {getPokemonName(poke.name, lang)}
                        </h4>

                        {/* Optimal Counter Types Row */}
                        <div className="counter-types-box">
                          <span className="counter-box-lbl">{t.ranking_optimal_counter_types}</span>
                          <div className="counter-types-list">
                            {counterTypes.map(ct => (
                              <span key={ct.type} className={`counter-type-badge ${ct.multiplier >= 2 ? 'double-weakness' : ''}`}>
                                <MoveTypeBadgeWithIcon type={ct.type} />
                                <span className="weakness-mult">{ct.label}</span>
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Top 5 Counter Pokémon list */}
                        <div className="top-counters-list">
                          <span className="counter-box-lbl" style={{ marginBottom: '4px' }}>
                            {t.ranking_top_counters}:
                          </span>
                          {topCounters.map((cp, idx) => {
                            const counterSlug = cp.pokemon.slug || POKEDEX_MAP[cp.pokemon.pokedexId]?.slug || cp.pokemon.pokedexId;
                            const counterHref = `/${lang}/pokedex/${counterSlug}${cp.pokemon.variantId ? `?variant=${encodeURIComponent(cp.pokemon.variantId)}` : ''}`;
                            return (
                              <a
                                key={idx}
                                href={counterHref}
                                className="counter-poke-item"
                                style={{ textDecoration: 'none', color: 'inherit' }}
                              >
                                <span className="counter-poke-rank">#{idx + 1}</span>
                                <img
                                  src={resolveImage(undefined, undefined, cp.pokemon.name)}
                                  alt={cp.pokemon.name}
                                  className="counter-poke-img"
                                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, cp.pokemon.name)}
                                />
                                <div className="counter-poke-info">
                                  <span className="counter-poke-name">{getPokemonName(cp.pokemon.name, lang)}</span>
                                  <span className="counter-poke-moves">
                                    <MoveTypeBadgeWithIcon type={cp.pokemon.bestFastMove.type} />
                                    <span className="counter-moves-text">
                                      {cp.pokemon.bestFastMove.name} + {cp.pokemon.bestChargedMove.name}
                                    </span>
                                  </span>
                                </div>
                                <span className="counter-score-pill">
                                  {cp.counterRating} {t.ranking_points_short}
                                </span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* DialgaDex Formula & Metrics Details Box */}
                    <div className="dialgadex-metrics-card">
                      <h4 className="expanded-card-title">
                        <Sparkles size={15} style={{ color: '#fbbf24' }} />
                        {t.ranking_dialgadex_title}
                      </h4>
                      <div className="dd-metrics-grid">
                        <div className="dd-stat-box">
                          <span className="dd-stat-label">{t.ranking_edps_label}</span>
                          <strong className="dd-stat-value" style={{ color: '#c084fc' }}>{dialgaDex.eDps}</strong>
                        </div>
                        <div className="dd-stat-box">
                          <span className="dd-stat-label">{t.ranking_er_label}</span>
                          <strong className="dd-stat-value" style={{ color: '#fbbf24' }}>{dialgaDex.erScore} {t.ranking_points_short}</strong>
                        </div>
                        <div className="dd-stat-box">
                          <span className="dd-stat-label">{t.ranking_bulk_label}</span>
                          <strong className="dd-stat-value" style={{ color: '#60a5fa' }}>{dialgaDex.bulk}</strong>
                        </div>
                        <div className="dd-stat-box">
                          <span className="dd-stat-label">{t.ranking_tof_label}</span>
                          <strong className="dd-stat-value" style={{ color: '#4ade80' }}>{dialgaDex.timeToFaint}s</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
        {filteredRankings.length > visibleCount && (
          <div style={{ textAlign: 'center', marginTop: '20px', marginBottom: '20px' }}>
            <button
              type="button"
              className="mode-toggle-btn active"
              onClick={() => setVisibleCount(prev => prev + 40)}
              style={{ padding: '10px 24px', fontSize: '0.9rem', cursor: 'pointer' }}
            >
              Zobrazit více ({filteredRankings.length - visibleCount} zbývá)
            </button>
          </div>
        )}
      </div>

      {/* SEO & Quick-Navigation Hub: Categories, Leagues & All 18 PvE Attacker Types */}
      <nav
        className="rankings-seo-hub-card"
        aria-label={hubCopy.title}
      >
        <div className="rankings-seo-hub-header">
          <div className="rankings-seo-hub-heading-wrap">
            <h2 className="rankings-hub-title">
              <Compass size={18} className="rankings-hub-title-icon" aria-hidden="true" />
              <span>{hubCopy.title}</span>
            </h2>
            <p className="rankings-hub-subtitle">{hubCopy.subtitle}</p>
          </div>
          <button
            type="button"
            className="rankings-hub-collapse-btn"
            onClick={() => setIsHubExpanded(prev => !prev)}
            aria-expanded={isHubExpanded}
          >
            <span>{isHubExpanded ? hubCopy.hide : hubCopy.show}</span>
            {isHubExpanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          </button>
        </div>

        {isHubExpanded && (
          <div className="rankings-seo-hub-body">
            <div className="rankings-hub-group">
              <h3 className="rankings-hub-group-label">{hubCopy.categoriesHeading}</h3>
              <div className="rankings-hub-pills-row">
                {RANKING_HUB_CATEGORIES.map((cat) => {
                  const isActive = selectedCategory === cat.slug || currentLeague === cat.slug;
                  return (
                    <Link
                      key={cat.slug}
                      href={`/${lang}/rankings/${cat.slug}`}
                      className={`rankings-hub-pill ${isActive ? 'active' : ''}`}
                    >
                      {renderHubCategoryIcon(cat.icon)}
                      <span>{cat.label[lang] || cat.label.en}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="rankings-hub-group">
              <h3 className="rankings-hub-group-label">{hubCopy.typesHeading}</h3>
              <div className="rankings-hub-types-grid">
                {HUB_ATTACKER_TYPES.map((type) => {
                  const typeLower = type.toLowerCase();
                  const cfg = TYPE_COLORS[type] || TYPE_COLORS.Normal;
                  const typeLabel = TYPE_TRANSLATIONS[type]?.[lang] || type;
                  const isActive = selectedType?.toLowerCase() === typeLower;
                  return (
                    <Link
                      key={type}
                      href={`/${lang}/rankings/attackers-${typeLower}`}
                      className={`rankings-hub-type-pill type-${typeLower} ${isActive ? 'active' : ''}`}
                      aria-label={`${typeLabel} ${hubCopy.attackersAriaSuffix}`}
                      style={{
                        '--hub-type-accent': cfg.accent,
                        '--hub-type-bg': cfg.bg,
                        '--hub-type-border': cfg.border,
                      } as React.CSSProperties}
                    >
                      <TypeIcon
                        type={typeLower}
                        size={14}
                        className="rankings-hub-type-icon"
                      />
                      <span>{typeLabel}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </nav>
    </div>
  );
};
