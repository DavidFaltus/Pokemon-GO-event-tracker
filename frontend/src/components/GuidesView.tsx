'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import './GuidesView.css';
import { GUIDES_DATA, type GuideArticle } from '../data/guidesData';
import { apiFetch } from '../config';
import type { Language } from '../data/translations';
import { 
  getPokemonIconUrl, 
  handlePokemonImageError, 
  SHADOW_ICON_URL, 
  handleShadowIconError
} from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { copyTextToClipboard } from '../utils/clipboard';
import { sanitizeHref } from '../utils/safeUrl';
const DittoEggsView = dynamic(() => import('./DittoEggsView').then(m => ({ default: m.DittoEggsView })));
const FieldResearchView = dynamic(() => import('./FieldResearchView').then(m => ({ default: m.FieldResearchView })));
const GalarianBirdsInteractiveWidget = dynamic(() => import('./GalarianBirdsInteractiveWidget').then(m => ({ default: m.GalarianBirdsInteractiveWidget })));
const ReferralProgramInteractiveWidget = dynamic(() => import('./ReferralProgramInteractiveWidget').then(m => ({ default: m.ReferralProgramInteractiveWidget })));
const RocketLeadersInteractiveWidget = dynamic(() => import('./RocketLeadersInteractiveWidget').then(m => ({ default: m.RocketLeadersInteractiveWidget })));
const RaidCountersInteractiveWidget = dynamic(() => import('./RaidCountersInteractiveWidget').then(m => ({ default: m.RaidCountersInteractiveWidget })));
const IvAppraisalInteractiveWidget = dynamic(() => import('./IvAppraisalInteractiveWidget').then(m => ({ default: m.IvAppraisalInteractiveWidget })));
const MegaDynamaxInteractiveWidget = dynamic(() => import('./MegaDynamaxInteractiveWidget').then(m => ({ default: m.MegaDynamaxInteractiveWidget })));
const EventMasteryInteractiveWidget = dynamic(() => import('./EventMasteryInteractiveWidget').then(m => ({ default: m.EventMasteryInteractiveWidget })));
const DittoHunterInteractiveWidget = dynamic(() => import('./DittoHunterInteractiveWidget').then(m => ({ default: m.DittoHunterInteractiveWidget })));
const EggHatchingInteractiveWidget = dynamic(() => import('./EggHatchingInteractiveWidget').then(m => ({ default: m.EggHatchingInteractiveWidget })));
const FieldResearchInteractiveWidget = dynamic(() => import('./FieldResearchInteractiveWidget').then(m => ({ default: m.FieldResearchInteractiveWidget })));
const ExtraStardustInteractiveWidget = dynamic(() => import('./ExtraStardustInteractiveWidget').then(m => ({ default: m.ExtraStardustInteractiveWidget })));
const EvolutionQuestsInteractiveWidget = dynamic(() => import('./EvolutionQuestsInteractiveWidget').then(m => ({ default: m.EvolutionQuestsInteractiveWidget })));
const VivillonPatternsInteractiveWidget = dynamic(() => import('./VivillonPatternsInteractiveWidget').then(m => ({ default: m.VivillonPatternsInteractiveWidget })));
const WeeklyMiniEventsInteractiveWidget = dynamic(() => import('./WeeklyMiniEventsInteractiveWidget').then(m => ({ default: m.WeeklyMiniEventsInteractiveWidget })));
const RegionalPokemonInteractiveWidget = dynamic(() => import('./RegionalPokemonInteractiveWidget').then(m => ({ default: m.RegionalPokemonInteractiveWidget })));
const AdventureEffectsInteractiveWidget = dynamic(() => import('./AdventureEffectsInteractiveWidget').then(m => ({ default: m.AdventureEffectsInteractiveWidget })));
const PokelidStampRallyInteractiveWidget = dynamic(() => import('./PokelidStampRallyInteractiveWidget').then(m => ({ default: m.PokelidStampRallyInteractiveWidget })));
const SpecialBackgroundsInteractiveWidget = dynamic(() => import('./SpecialBackgroundsInteractiveWidget').then(m => ({ default: m.SpecialBackgroundsInteractiveWidget })));
const TrainerLevelsInteractiveWidget = dynamic(() => import('./TrainerLevelsInteractiveWidget').then(m => ({ default: m.TrainerLevelsInteractiveWidget })));
const BuddyExciteInteractiveWidget = dynamic(() => import('./BuddyExciteInteractiveWidget').then(m => ({ default: m.BuddyExciteInteractiveWidget })));
const LuckyFriendsInteractiveWidget = dynamic(() => import('./LuckyFriendsInteractiveWidget').then(m => ({ default: m.LuckyFriendsInteractiveWidget })));
const CandyXlInteractiveWidget = dynamic(() => import('./CandyXlInteractiveWidget').then(m => ({ default: m.CandyXlInteractiveWidget })));
const ZygardeRoutesInteractiveWidget = dynamic(() => import('./ZygardeRoutesInteractiveWidget').then(m => ({ default: m.ZygardeRoutesInteractiveWidget })));
const ShowcaseXxlInteractiveWidget = dynamic(() => import('./ShowcaseXxlInteractiveWidget').then(m => ({ default: m.ShowcaseXxlInteractiveWidget })));
const SpecialFormsCatalogInteractiveWidget = dynamic(() => import('./SpecialFormsCatalogInteractiveWidget').then(m => ({ default: m.SpecialFormsCatalogInteractiveWidget })));
const AlolaTourInteractiveWidget = dynamic(() => import('./AlolaTourInteractiveWidget').then(m => ({ default: m.AlolaTourInteractiveWidget })));
import { 
  BookOpen, 
  Search, 
  Clock, 
  ArrowLeft, 
  Lightbulb, 
  Shield, 
  Swords, 
  Calendar, 
  Sparkles, 
  Trophy, 
  ChevronRight,
  ChevronLeft,
  User,
  Target,
  Award,
  Globe,
  Compass,
  MapPin,
  X,
  ZoomIn,
  Share2,
  Check,
  Copy,
  Users,
  SlidersHorizontal,
  ArrowUpRight
} from 'lucide-react';

type GuideToolId = 'friends' | 'filter' | 'rankings' | 'max-battles' | 'raids' | 'rocket' | 'pokedex';

interface GuideLiveTool {
  id: GuideToolId;
  path: string;
  accent: string;
  title: Record<Language, string>;
  description: Record<Language, string>;
}

const GUIDE_LIVE_TOOLS: Record<GuideToolId, GuideLiveTool> = {
  friends: {
    id: 'friends',
    path: '/friends',
    accent: '#38bdf8',
    title: {
      cs: 'Kódy přátel & Vivillon',
      en: 'Friend Codes & Vivillon',
      ja: 'フレンドコード＆ビビヨン',
      ru: 'Коды друзей и Вивильон',
    },
    description: {
      cs: 'Najděte aktivní trenéry z celého světa pro dárky, XP, Lucky trady a 18 vzorů Vivillon.',
      en: 'Connect with global trainers for daily gifts, Lucky trades, XP grinds, and all 18 Vivillon patterns.',
      ja: '世界中のトレーナーとフレンド交換してギフト・キラ交換・全18種のビビヨンを集めよう。',
      ru: 'Находите активных тренеров по всему миру для подарков, Удачных обменов и 18 узоров Вивильона.',
    },
  },
  filter: {
    id: 'filter',
    path: '/filter',
    accent: '#2A75BB',
    title: {
      cs: 'Generátor Search Stringů',
      en: 'Search String Builder',
      ja: '検索文字列ビルダー',
      ru: 'Конструктор фильтров поиска',
    },
    description: {
      cs: 'Sestavte si vlastní vyhledávací filtry pro úklid boxu, 4* Hundo, PvP IV, Shiny i XXL Pokémony.',
      en: 'Build custom storage filters for mass transfers, 4* Hundos, PvP IVs, Shinies, and Showcase XXL picks.',
      ja: 'ボックス整理、個体値100%、PvP個体、色違い、おひろめXXL用の検索文字列を瞬時に作成。',
      ru: 'Создавайте строки поиска для чистки хранилища, 4* Hundo, PvP IV, Шайни и XXL-покемонов.',
    },
  },
  rankings: {
    id: 'rankings',
    path: '/rankings',
    accent: '#facc15',
    title: {
      cs: 'PvE & PvP Žebříčky',
      en: 'PvE & PvP Rankings',
      ja: 'PvE & PvP 最強ランキング',
      ru: 'Рейтинги PvE и PvP',
    },
    description: {
      cs: 'Aktuální tier list nejlepších raidových útočníků podle ER/DPS i PvP lig (Great, Ultra, Master).',
      en: 'Live tier lists for top raid attackers by ER/DPS alongside Great, Ultra, and Master League PvP.',
      ja: 'ER/DPS基準のレイドアタッカーからスーパー・ハイパー・マスターリーグ最強順位まで網羅。',
      ru: 'Актуальный тир-лист лучших атакующих для рейдов (ER/DPS) и всех PvP-лиг.',
    },
  },
  'max-battles': {
    id: 'max-battles',
    path: '/rankings/max-battles',
    accent: '#FF7A85',
    title: {
      cs: 'Max Battles Žebříček',
      en: 'Max Battles Tier List',
      ja: 'マックスバトル最強一覧',
      ru: 'Рейтинг Макс-битв',
    },
    description: {
      cs: 'Nejlepší Dynamax a Gigantamax útočníci i tanci pro Power Spot Max Battles.',
      en: 'Top Dynamax & Gigantamax attackers and tanks ranked for Power Spot Max Battles.',
      ja: 'パワースポット攻略に最適なダイマックス・キョダイマックスのアタッカーとタンク。',
      ru: 'Лучшие Динамакс и Гигантамакс атакующие и танки для Power Spot битв.',
    },
  },
  raids: {
    id: 'raids',
    path: '/raids',
    accent: '#f87171',
    title: {
      cs: 'Aktuální Raid Bossové',
      en: 'Live Raid Bosses',
      ja: '開催中のレイドボス一覧',
      ru: 'Текущие Рейд-боссы',
    },
    description: {
      cs: 'Živá rotace 5★, Mega a Shadow raidů s nejlepšími countery a 100% IV CP tabulkou.',
      en: 'Current 5★, Mega, and Shadow raid rotation with top counters and 100% IV CP ranges.',
      ja: '現在の伝説・メガ・シャドウレイドの最適対策ポケモンと個体値100% CP表。',
      ru: 'Живая ротация 5★, Мега и Shadow рейдов с контерами и таблицей 100% IV CP.',
    },
  },
  rocket: {
    id: 'rocket',
    path: '/rocket',
    accent: '#fb7185',
    title: {
      cs: 'Team GO Rocket Tracker',
      en: 'Team GO Rocket Tracker',
      ja: 'GOロケット団対策トラッカー',
      ru: 'Трекер Team GO Rocket',
    },
    description: {
      cs: 'Aktuální sestavy Cliffa, Arla, Sierry, Giovanniho i Gruntů včetně ideálních counterů.',
      en: 'Live lineups and optimal counters for Giovanni, Arlo, Cliff, Sierra, and all Rocket Grunts.',
      ja: 'サカキ・アルロ・クリフ・シエラと下っ端の最新パーティ構成と最適対策ポケモン。',
      ru: 'Актуальные составы Джованни, Арло, Клиффа, Сьерры и грантов с лучшими контерами.',
    },
  },
  pokedex: {
    id: 'pokedex',
    path: '/pokedex',
    accent: '#4ade80',
    title: {
      cs: 'Kompletní Pokédex',
      en: 'Full Pokédex Database',
      ja: '完全ポケモン図鑑',
      ru: 'Полный Покедекс',
    },
    description: {
      cs: 'Statistiky, evoluce, nejlepší movesety a meta odznaky všech Pokémonů v Pokémon GO.',
      en: 'Base stats, evolutions, optimal movesets, and PvE/PvP meta badges for every Pokémon.',
      ja: '全ポケモンの種族値、進化条件、最適技構成、PvE・PvP評価バッジを一覧チェック。',
      ru: 'Статы, эволюции, оптимальные атаки и мета-значки всех покемонов в Pokémon GO.',
    },
  },
};

const GUIDE_TOOLS_STRIP_COPY: Record<Language, { heading: string; subtitle: string; openLabel: string }> = {
  cs: {
    heading: 'Související živé nástroje a trackery',
    subtitle: 'Aplikujte tento návod ihned v praxi pomocí našich živých trackerů, filtrů a žebříčků.',
    openLabel: 'Otevřít nástroj',
  },
  en: {
    heading: 'Related Live Tools & Trackers',
    subtitle: 'Put this guide into action with our live Pokémon GO trackers, filters, and tier lists.',
    openLabel: 'Open tool',
  },
  ja: {
    heading: '関連ライブツール＆トラッカー',
    subtitle: 'このガイドの内容をリアルタイムツール、検索フィルター、最強ランキングで今すぐ活用しましょう。',
    openLabel: 'ツールを開く',
  },
  ru: {
    heading: 'Связанные инструменты и трекеры',
    subtitle: 'Применяйте гайд на практике с нашими живыми трекерами, фильтрами и рейтингами.',
    openLabel: 'Открыть инструмент',
  },
};

function getRelatedToolIdsForGuide(slug: string): GuideToolId[] {
  const s = (slug || '').toLowerCase();

  if (
    s.includes('buddy') ||
    s.includes('candy-xl') ||
    s.includes('lucky') ||
    s.includes('vivillon') ||
    s.includes('referral') ||
    s.includes('party-play') ||
    s.includes('evolution') ||
    s.includes('trainer-level')
  ) {
    return ['friends', 'filter', 'rankings', 'pokedex'];
  }

  if (
    s.includes('raid') ||
    s.includes('max-battles') ||
    s.includes('dynamax') ||
    s.includes('mega') ||
    s.includes('shadow') ||
    s.includes('breakpoint') ||
    s.includes('adventure-effect') ||
    s.includes('fusion') ||
    s.includes('pvp') ||
    s.includes('iv-cp') ||
    s.includes('budget-meta')
  ) {
    return ['rankings', 'max-battles', 'raids', 'filter'];
  }

  return ['rocket', 'rankings', 'friends', 'filter'];
}

function renderGuideToolIcon(id: GuideToolId) {
  switch (id) {
    case 'friends': return <Users size={18} aria-hidden="true" />;
    case 'filter': return <SlidersHorizontal size={18} aria-hidden="true" />;
    case 'rankings': return <Trophy size={18} aria-hidden="true" />;
    case 'max-battles': return <Sparkles size={18} aria-hidden="true" />;
    case 'raids': return <Swords size={18} aria-hidden="true" />;
    case 'rocket': return <Shield size={18} aria-hidden="true" />;
    case 'pokedex': return <BookOpen size={18} aria-hidden="true" />;
  }
}

interface GuidesViewProps {
  lang: Language;
  initialArticleSlug?: string;
  onSelectArticle?: (slug: string) => void;
}

export const GuidesView: React.FC<GuidesViewProps> = ({ 
  lang, 
  initialArticleSlug,
  onSelectArticle 
}) => {
  const [articles, setArticles] = useState<GuideArticle[]>(GUIDES_DATA);
  const [copiedLink, setCopiedLink] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let isMounted = true;
    const fetchGuides = async () => {
      try {
        const res = await apiFetch('/api/guides');
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0 && isMounted) {
              const localBySlug = new Map<string, GuideArticle>();
              GUIDES_DATA.forEach((g) => localBySlug.set(g.slug, g));
              const mergedList: GuideArticle[] = [];
              const seenSlugs = new Set<string>();
              data.forEach((g: any) => {
                if (!g || !g.slug || g.isDeleted || g.isHidden || seenSlugs.has(g.slug)) return;
                seenSlugs.add(g.slug);
                const local = localBySlug.get(g.slug);
                mergedList.push(local ? { ...local, ...g } : g);
              });
              if (mergedList.length > 0) {
                setArticles(mergedList);
                return;
              }
            }
          }
        }
        if (typeof window !== 'undefined' && isMounted) {
          try {
            const cached = localStorage.getItem('pogo_admin_guides_cache');
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setArticles(parsed.filter((g) => !g.isHidden && !g.isDeleted));
                return;
              }
            }
          } catch {}
        }
      } catch {
        // Fallback to GUIDES_DATA
      }
    };
    fetchGuides();

    const onGuidesUpdated = () => {
      fetchGuides();
    };
    window.addEventListener('pogo_guides_updated', onGuidesUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('pogo_guides_updated', onGuidesUpdated);
    };
  }, []);
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string | null>(initialArticleSlug || null);

  useEffect(() => {
    if (initialArticleSlug) {
      setSelectedArticleSlug(initialArticleSlug);
    }
  }, [initialArticleSlug]);

  // Upgraded Lightbox Gallery with Prev/Next and Miniature Thumbnails
  const [lightboxGallery, setLightboxGallery] = useState<{
    items: {
      url: string;
      thumb?: string;
      title: string;
      subtitle?: string;
      badge?: string;
      city?: string;
      prefecture?: string;
      descId?: string;
      lat?: number;
      lng?: number;
    }[];
    currentIndex: number;
  } | null>(null);

  // Backward compatible helper for single-image previews
  const setPreviewModalImg = (data: { url: string; title: string } | null) => {
    if (!data) {
      setLightboxGallery(null);
    } else {
      setLightboxGallery({
        items: [{ url: data.url, thumb: data.url, title: data.title }],
        currentIndex: 0
      });
    }
  };

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Lightbox loaded URLs cache & refs
  const [loadedLightboxUrls, setLoadedLightboxUrls] = useState<Set<string>>(() => new Set());
  const thumbStripRef = useRef<HTMLDivElement | null>(null);
  const activeThumbBtnRef = useRef<HTMLButtonElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const markLightboxUrlLoaded = useCallback((url: string) => {
    setLoadedLightboxUrls(prev => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const isLightboxOpen = lightboxGallery !== null;

  // Keyboard navigation & body scroll lock support for gallery
  useEffect(() => {
    if (!isLightboxOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxGallery(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxGallery(prev => {
          if (!prev || prev.items.length <= 1) return prev;
          return {
            ...prev,
            currentIndex: (prev.currentIndex + 1) % prev.items.length
          };
        });
      } else if (e.key === 'ArrowLeft') {
        setLightboxGallery(prev => {
          if (!prev || prev.items.length <= 1) return prev;
          return {
            ...prev,
            currentIndex: (prev.currentIndex - 1 + prev.items.length) % prev.items.length
          };
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isLightboxOpen]);

  // Proactively preload current and adjacent images (±1, ±2) for instant switching
  useEffect(() => {
    if (!lightboxGallery || lightboxGallery.items.length === 0) return;
    let cancelled = false;
    const preloadedImages: HTMLImageElement[] = [];
    const items = lightboxGallery.items;
    const cur = lightboxGallery.currentIndex;
    const indicesToPreload = items.length === 1 ? [0] : [
      cur,
      (cur + 1) % items.length,
      (cur - 1 + items.length) % items.length,
      (cur + 2) % items.length,
      (cur - 2 + items.length) % items.length,
    ];

    indicesToPreload.forEach(idx => {
      const url = items[idx]?.url;
      if (url) {
        const img = new Image();
        preloadedImages.push(img);
        img.src = url;
        if (img.complete && img.naturalWidth > 0) {
          if (!cancelled) markLightboxUrlLoaded(url);
        } else {
          img.onload = () => {
            if (!cancelled) markLightboxUrlLoaded(url);
          };
        }
      }
    });

    return () => {
      cancelled = true;
      preloadedImages.forEach(img => {
        img.onload = null;
      });
    };
  }, [lightboxGallery?.currentIndex, lightboxGallery?.items, markLightboxUrlLoaded]);

  // Background gallery warmup: progressively prefetch all lids in the active prefecture during idle time
  useEffect(() => {
    if (!lightboxGallery || lightboxGallery.items.length <= 1) return;
    let cancelled = false;
    const preloadedImages: HTMLImageElement[] = [];
    const timer = setTimeout(() => {
      lightboxGallery.items.forEach(item => {
        if (item.url) {
          const img = new Image();
          preloadedImages.push(img);
          img.src = item.url;
          if (img.complete && img.naturalWidth > 0) {
            if (!cancelled) markLightboxUrlLoaded(item.url);
          } else {
            img.onload = () => {
              if (!cancelled) markLightboxUrlLoaded(item.url);
            };
          }
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      preloadedImages.forEach(img => {
        img.onload = null;
      });
    };
  }, [lightboxGallery?.items, markLightboxUrlLoaded]);

  // Synchronize active thumbnail in bottom strip to center smoothly
  useEffect(() => {
    if (activeThumbBtnRef.current && thumbStripRef.current) {
      const container = thumbStripRef.current;
      const btn = activeThumbBtnRef.current;
      const btnLeft = btn.offsetLeft;
      const btnWidth = btn.offsetWidth;
      const containerWidth = container.offsetWidth;
      const scrollTarget = btnLeft - (containerWidth / 2) + (btnWidth / 2);
      container.scrollTo({
        left: Math.max(0, scrollTarget),
        behavior: 'smooth'
      });
    }
  }, [lightboxGallery?.currentIndex]);

  // Touch handlers for mobile swipe navigation
  const handleLightboxTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleLightboxTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !lightboxGallery || lightboxGallery.items.length <= 1) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchEndX - touchStartXRef.current;
    if (diff > 45) {
      // Swipe right -> Previous
      setLightboxGallery(prev => prev ? {
        ...prev,
        currentIndex: (prev.currentIndex - 1 + prev.items.length) % prev.items.length
      } : null);
    } else if (diff < -45) {
      // Swipe left -> Next
      setLightboxGallery(prev => prev ? {
        ...prev,
        currentIndex: (prev.currentIndex + 1) % prev.items.length
      } : null);
    }
    touchStartXRef.current = null;
  };

  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Shield': return <Shield size={16} />;
      case 'Swords': return <Swords size={16} />;
      case 'Calendar': return <Calendar size={16} />;
      case 'Sparkles': return <Sparkles size={16} />;
      case 'Trophy': return <Trophy size={16} />;
      case 'Globe': return <Globe size={16} />;
      case 'MapPin': return <MapPin size={16} />;
      case 'Clock': return <Clock size={16} />;
      case 'Target': return <Target size={16} />;
      case 'Award': return <Award size={16} />;
      default: return <BookOpen size={16} />;
    }
  };

  const selectedArticle = articles.find(a => a.slug === selectedArticleSlug);

  const filteredArticles = articles.filter(article => {
    const titleText = article.title[lang] || article.title.en;
    const subtitleText = article.subtitle[lang] || article.subtitle.en;
    const categoryText = article.category[lang] || article.category.en;
    const q = searchQuery.toLowerCase();
    return titleText.toLowerCase().includes(q) || subtitleText.toLowerCase().includes(q) || categoryText.toLowerCase().includes(q);
  });

  const handleArticleClick = (slug: string) => {
    setSelectedArticleSlug(slug);
    if (typeof window !== 'undefined') {
      const targetPath = `/${lang}/guides/${slug}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    }
    if (onSelectArticle) {
      onSelectArticle(slug);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderBoldText = (text: string): React.ReactNode => {
    const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
    return boldParts.map((chunk, i) => {
      if (chunk.startsWith('**') && chunk.endsWith('**')) {
        return <strong key={i}>{chunk.slice(2, -2)}</strong>;
      }
      return chunk;
    });
  };

  const renderFormattedText = (text: string): React.ReactNode => {
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = linkRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(renderBoldText(text.slice(lastIndex, match.index)));
      }
      const label = match[1];
      const url = match[2];
      if (url.startsWith('/guides/')) {
        const targetSlug = url.replace('/guides/', '');
        parts.push(
          <button
            key={match.index}
            type="button"
            className="guide-inline-article-link"
            onClick={() => handleArticleClick(targetSlug)}
          >
            {label}
          </button>
        );
      } else {
        const safeUrl = sanitizeHref(url);
        if (safeUrl) {
          parts.push(
            <a
              key={match.index}
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="guide-inline-link"
            >
              {label}
            </a>
          );
        } else {
          parts.push(<span key={match.index}>{label}</span>);
        }
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parts.push(renderBoldText(text.slice(lastIndex)));
    }

    return parts;
  };

  const renderPokemonChip = (name: string, isShadow = false, isShiny = false) => {
    const iconUrl = getPokemonIconUrl(name, isShiny);
    const displayName = getPokemonName(name, lang);
    return (
      <div key={name} className="guide-pokemon-chip">
        <img 
          src={iconUrl} 
          alt={displayName} 
          onError={(e) => handlePokemonImageError(e.currentTarget, name, isShiny)}
          loading="lazy"
        />
        <span>{displayName}</span>
        {isShadow && (
          <img 
            src={SHADOW_ICON_URL} 
            alt="Shadow" 
            style={{ width: 14, height: 14, marginLeft: 2 }}
            onError={(e) => handleShadowIconError(e.currentTarget)}
          />
        )}
      </div>
    );
  };

  const renderVisualArticleWidget = (slug: string) => {
    if (slug === 'galarian-birds-encounter-catch-guide') {
      return <GalarianBirdsInteractiveWidget lang={lang} />;
    }
    if (slug === 'pokemon-go-referral-program-guide') {
      return <ReferralProgramInteractiveWidget lang={lang} />;
    }
    // 1. All Evolution Quests Master Widget
    if (slug === 'pokemon-evolution-quests-guide') {
      return <EvolutionQuestsInteractiveWidget lang={lang} />;
    }

    // 2. Vivillon 18 Patterns Showcase Widget
    if (slug === 'vivillon-patterns-postcard-guide') {
      return <VivillonPatternsInteractiveWidget lang={lang} />;
    }

    // 3. Weekly Mini-Events Widget
    if (slug === 'weekly-hidden-mini-events-guide') {
      return <WeeklyMiniEventsInteractiveWidget lang={lang} />;
    }

    // 4. Rocket Leaders & Giovanni Widget
    if (slug === 'rocket-leaders-giovanni-guide') {
      return <RocketLeadersInteractiveWidget lang={lang} />;
    }

    // 5. Raid Battles Guide Widget
    if (slug === 'raid-battles-counter-guide') {
      return <RaidCountersInteractiveWidget lang={lang} />;
    }

    // 6. Spotlight & Community Day Widget (Interactive Tier S Multiplier & Fast Catch Guide)
    if (slug === 'spotlight-community-day-guide') {
      return <EventMasteryInteractiveWidget lang={lang} />;
    }

    // 7. IV & Appraisal Widget (Interactive Tier S Gauge & Simulator)
    if (slug === 'pokemon-iv-cp-appraise-guide') {
      return <IvAppraisalInteractiveWidget lang={lang} />;
    }

    // 8. Mega & Dynamax Widget (Interactive Tier S Calculator & Simulator)
    if (slug === 'mega-dynamax-mechanics-guide') {
      return <MegaDynamaxInteractiveWidget lang={lang} />;
    }

    if (slug === 'regional-pokemon-world-guide') {
      return <RegionalPokemonInteractiveWidget lang={lang} />;
    }

    // 5. Adventure Effects Master Interactive Widget
    if (slug === 'adventure-effects-master-guide') {
      return <AdventureEffectsInteractiveWidget lang={lang} />;
    }

    // 6. PokéLid Stamp Rally Interactive Widget
    if (slug === 'pokelid-stamp-rally-japan-guide') {
      return (
        <PokelidStampRallyInteractiveWidget 
          lang={lang} 
          onOpenLightbox={setLightboxGallery as any} 
          onNavigateArticle={handleArticleClick}
        />
      );
    }

    // 7. Special Backgrounds & Location Cards Master Widget
    if (slug === 'special-backgrounds-location-cards-guide') {
      return (
        <SpecialBackgroundsInteractiveWidget 
          lang={lang} 
          onNavigateArticle={handleArticleClick}
        />
      );
    }

    // 8. Trainer Levels & Tasks Master Widget
    if (slug === 'trainer-level-rewards-tasks-guide') {
      return <TrainerLevelsInteractiveWidget lang={lang} />;
    }

    // Ditto Disguises Live Tracker Widget (Interactive Tier S Radar & Simulator)
    if (slug === 'ditto-disguises-guide') {
      return <DittoHunterInteractiveWidget lang={lang} />;
    }

    // Egg Hatching Pools Live Tracker Widget (Interactive Tier S Distance Calculator & Salandit Chase)
    if (slug === 'egg-hatching-guide') {
      return <EggHatchingInteractiveWidget lang={lang} />;
    }

    // Field Research Live Tasks & Rewards Matrix Widget (Interactive Tier S Stack Bank & Hundo Lookup)
    if (slug === 'field-research-tasks-guide') {
      return <FieldResearchInteractiveWidget lang={lang} />;
    }

    // Extra Stardust Pokémon Tier Overview Widget (Interactive Tier S Table & Weather Filter)
    if (slug === 'extra-stardust-pokemon-guide') {
      return <ExtraStardustInteractiveWidget lang={lang} />;
    }

    // Best Buddy & 32-EP Excited Buddy Tracker + 30-Min Cooldown Timer
    if (slug === 'pokemon-go-buddy-best-buddy-excite-guide') {
      return <BuddyExciteInteractiveWidget lang={lang} />;
    }

    // Lucky Friends & Trading Odds + Stardust Trade Cost Matrix
    if (slug === 'pokemon-go-lucky-friends-trading-guide') {
      return <LuckyFriendsInteractiveWidget lang={lang} />;
    }

    // Candy XL & Rare Candy XL Level 40-50 Calculator + Mega Drop Simulator
    if (slug === 'pokemon-go-candy-xl-rare-candy-farming-guide') {
      return <CandyXlInteractiveWidget lang={lang} />;
    }

    // Zygarde 250-Cell Form Progress Tracker & Daily Route ETA Planner
    if (slug === 'pokemon-go-routes-zygarde-cells-guide') {
      return <ZygardeRoutesInteractiveWidget lang={lang} />;
    }

    // PokéStop Showcases & XXL Exact Point Formula Calculator + Pikachu Ph.D. Tracker
    if (slug === 'pokemon-go-showcase-xxl-size-scoring-guide') {
      return <ShowcaseXxlInteractiveWidget lang={lang} />;
    }

    // Complete Event Costumes & Special Forms Interactive Collector Catalog (360+ forms)
    if (slug === 'event-costume-pokemon-catalog') {
      return <SpecialFormsCatalogInteractiveWidget lang={lang} />;
    }

    // Pokémon GO Tour: Alola 2027 Interactive Companion (Sun vs Moon, 4 Islands, Planner)
    if (slug === 'pokemon-go-tour-alola-2027-guide') {
      return <AlolaTourInteractiveWidget lang={lang} />;
    }

    return null;
  };

  const getTranslation = (key: string) => {
    const labels: Record<string, Record<Language, string>> = {
      headerBadge: {
        cs: "Průvodce & Tipy",
        en: "Guides & Tips",
        ja: "ガイド & ヒント",
        ru: "Гайды и Советы"
      },
      headerTitle: {
        cs: "Pokémon GO Strategické Průvodce a Návody",
        en: "Pokémon GO Strategy Guides & Tutorials",
        ja: "Pokémon GO 戦略ガイド & チュートリアル",
        ru: "Стратегические гайды и инструкции Pokémon GO"
      },
      headerDesc: {
        cs: "Kompletní návody na poražení lídrů Team GO Rocket, nejlepší countery na Raidy, rozbor 100% IV hodnot a jak maximálně využít bonusy v Community Days a Spotlight Hours.",
        en: "In-depth guides for beating Team GO Rocket Leaders, best Raid counters, 100% IV appraisal deep dives, and maximizing Community Day & Spotlight Hour bonuses.",
        ja: "GOロケット団リーダー攻略、レイドカウンター最適化、個体値100%判別法、コミュニティ・デイ＆スポットライトアワーの活用テクニックを徹底解説。",
        ru: "Подробные инструкции по победам над Лидерами Ракеты, контерам на Райды, 100% IV значениям и максимизации бонусов на ивентах."
      },
      searchPlaceholder: {
        cs: "Hledat v průvodcích...",
        en: "Search guides...",
        ja: "ガイドを検索...",
        ru: "Поиск в гайдах..."
      },
      backToList: {
        cs: "Zpět na seznam průvodců",
        en: "Back to all guides",
        ja: "ガイド一覧に戻る",
        ru: "Назад к списку гайдов"
      },
      proTips: {
        cs: "Tipy pro maximální efektivitu:",
        en: "Pro Tips for Max Efficiency:",
        ja: "効率化のためのプロヒント：",
        ru: "Советы для максимальной эффективности:"
      },
      noResults: {
        cs: "Nenalezeny žádné průvodce odpovídající vašemu vyhledávání.",
        en: "No guides found matching your search.",
        ja: "該当するガイドが見つかりませんでした。",
        ru: "Гайдов по вашему запросу не найдено."
      }
    };

    return labels[key]?.[lang] || labels[key]?.en || '';
  };

  const handleBackToList = () => {
    setSelectedArticleSlug(null);
    if (typeof window !== 'undefined') {
      const targetPath = `/${lang}/guides`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    }
    if (onSelectArticle) {
      onSelectArticle(null as any);
    }
  };

  const handleCopyArticleLink = () => {
    if (typeof window === 'undefined' || !selectedArticle) return;
    const url = `${window.location.origin}/${lang}/guides/${selectedArticle.slug}`;
    copyTextToClipboard(url).then((copied) => {
      if (copied) {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      }
    });
  };

  if (selectedArticle) {
    return (
      <div className="guides-container">
        <div className="guide-article-reader">
          <div className="reader-top-actions" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <button className="back-btn" onClick={handleBackToList}>
              <ArrowLeft size={16} />
              {getTranslation('backToList')}
            </button>
            <button 
              type="button" 
              onClick={handleCopyArticleLink}
              className={`share-guide-btn ${copiedLink ? 'is-copied' : ''}`}
              title={lang === 'cs' ? 'Zkopírovat odkaz na článek' : 'Copy link to article'}
            >
              {copiedLink ? <Check size={14} /> : <Share2 size={14} />}
              <span>{copiedLink ? (lang === 'cs' ? 'Zkopírováno!' : lang === 'ja' ? 'コピーしました！' : lang === 'ru' ? 'Скопировано!' : 'Copied!') : (lang === 'cs' ? 'Sdílet odkaz' : lang === 'ja' ? 'リンクを共有' : lang === 'ru' ? 'Поделиться' : 'Share link')}</span>
            </button>
          </div>

          <header className="article-header">
            <div className="article-hero-deck">
              <div className="article-hero-info">
                <div className="guide-card-tag">
                  {getCategoryIcon(selectedArticle.iconName)}
                  {selectedArticle.category[lang] || selectedArticle.category.en}
                </div>

                <h1>{selectedArticle.title[lang] || selectedArticle.title.en}</h1>

                <p className="article-subtitle">
                  {selectedArticle.subtitle[lang] || selectedArticle.subtitle.en}
                </p>

                <div className="guide-card-meta">
                  <Link href={`/${lang}/about`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'inherit', textDecoration: 'none', fontWeight: 700 }}><User size={14} /> {selectedArticle.author}</Link>
                  <span><Clock size={14} /> {selectedArticle.readTime}</span>
                  <span>{selectedArticle.updatedAt}</span>
                </div>
              </div>

              {selectedArticle.imageUrl && (
                <div className="article-hero-art-frame">
                  <img 
                    src={selectedArticle.imageUrl} 
                    alt={selectedArticle.title[lang] || selectedArticle.title.en} 
                    className="article-hero-art-img"
                    loading="eager"
                  />
                </div>
              )}
            </div>
          </header>

          <div className="article-body-content" style={{ marginTop: '28px' }}>
            {renderVisualArticleWidget(selectedArticle.slug)}

            {selectedArticle.sections.map((section) => (
              <section key={section.id} className="article-section">
                <h2>{section.heading[lang] || section.heading.en}</h2>

                {section.pokemon && section.pokemon.length > 0 && (
                  <div className="guide-section-pokemon-deck">
                    <span className="deck-label">{lang === 'cs' ? 'Pokémoni v této sekci:' : lang === 'ja' ? 'このセクションの注目ポケモン:' : lang === 'ru' ? 'Покемоны в этом разделе:' : 'Featured Pokémon in this section:'}</span>
                    <div className="guide-pokemon-chips">
                      {section.pokemon.map(p => renderPokemonChip(p))}
                    </div>
                  </div>
                )}

                <div className="article-text-flow">
                  {(section.content[lang] || section.content.en).split('\n').map((paragraph, pIdx) => {
                    if (!paragraph.trim()) return null;

                    const collectibleMatch = paragraph.match(/^\[\[(LOCATION_CARD|SPECIAL_BG)\|(.+)\]\]$/);
                    if (collectibleMatch) {
                      const cardKind = collectibleMatch[1];
                      const cardTitle = collectibleMatch[2].trim();
                      const yearMatch = cardTitle.match(/\((202\d)\)/);
                      const cardYear = yearMatch ? yearMatch[1] : null;
                      const isLocation = cardKind === 'LOCATION_CARD';
                      return (
                        <div
                          key={pIdx}
                          className={`guide-collectible-bg-card ${isLocation ? 'kind-location' : 'kind-special'}`}
                        >
                          <div className="collectible-card-art" aria-hidden="true">
                            {isLocation ? (
                              <svg viewBox="0 0 64 64" width="44" height="44" fill="none">
                                <defs>
                                  <linearGradient id={`locGrad-${pIdx}`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                                    <stop offset="0%" stopColor="#4FC3F7" />
                                    <stop offset="100%" stopColor="#2A75BB" />
                                  </linearGradient>
                                </defs>
                                <rect x="4" y="4" width="56" height="56" rx="14" fill="#0F1A2B" stroke={`url(#locGrad-${pIdx})`} strokeWidth="2.5" />
                                <path d="M14 46V28l8-4v22m4 0V20l10-5v31m4 0V25l10 5v16" stroke={`url(#locGrad-${pIdx})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                                <circle cx="44" cy="18" r="4" fill="#FFCB05" />
                              </svg>
                            ) : (
                              <svg viewBox="0 0 64 64" width="44" height="44" fill="none">
                                <defs>
                                  <linearGradient id={`spGrad-${pIdx}`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                                    <stop offset="0%" stopColor="#FFCB05" />
                                    <stop offset="50%" stopColor="#4FC3F7" />
                                    <stop offset="100%" stopColor="#2A75BB" />
                                  </linearGradient>
                                </defs>
                                <rect x="4" y="4" width="56" height="56" rx="14" fill="#0F1A2B" stroke={`url(#spGrad-${pIdx})`} strokeWidth="2.5" />
                                <circle cx="32" cy="32" r="16" stroke={`url(#spGrad-${pIdx})`} strokeWidth="2.2" strokeDasharray="5 4" />
                                <path d="M32 18l3.5 9.5L45 31l-9.5 3.5L32 44l-3.5-9.5L19 31l9.5-3.5L32 18z" fill={`url(#spGrad-${pIdx})`} />
                              </svg>
                            )}
                          </div>
                          <div className="collectible-card-meta">
                            <div className="collectible-card-badges">
                              <span className="collectible-card-kind-pill">
                                {isLocation ? <MapPin size={12} /> : <Sparkles size={12} />}
                                <span>
                                  {isLocation
                                    ? lang === 'cs'
                                      ? 'Lokační karta'
                                      : lang === 'ja'
                                      ? 'ロケーションカード'
                                      : lang === 'ru'
                                      ? 'Карточка локации'
                                      : 'Location Card'
                                    : lang === 'cs'
                                    ? 'Speciální pozadí'
                                    : lang === 'ja'
                                    ? 'スペシャル背景'
                                    : lang === 'ru'
                                    ? 'Специальный фон'
                                    : 'Special Background'}
                                </span>
                              </span>
                              {cardYear && <span className="collectible-card-year-pill">{cardYear}</span>}
                            </div>
                            <div className="collectible-card-title">{cardTitle}</div>
                          </div>
                        </div>
                      );
                    }

                    const imgMatch = paragraph.match(/^!\[(.*?)\]\((.*?)\)$/);
                    if (imgMatch) {
                      const alt = imgMatch[1];
                      const url = imgMatch[2];
                      return (
                        <div
                          key={pIdx}
                          className="guide-inline-image-card"
                          onClick={() => setPreviewModalImg({ url, title: alt })}
                          title={lang === 'cs' ? 'Kliknutím zvětšit pozadí' : 'Click to enlarge background'}
                        >
                          <div className="guide-inline-image-frame">
                            <img src={url} alt={alt} loading="lazy" />
                            <div className="guide-inline-image-overlay">
                              <ZoomIn size={15} />
                              <span>{lang === 'cs' ? 'Zvětšit' : lang === 'ja' ? '拡大' : lang === 'ru' ? 'Увеличить' : 'Enlarge'}</span>
                            </div>
                          </div>
                          {alt && <div className="guide-inline-image-caption">{alt}</div>}
                        </div>
                      );
                    }

                    if (paragraph.startsWith('### ')) {
                      return (
                        <h3 key={pIdx} className="guide-content-subheading">
                          {renderFormattedText(paragraph.replace(/^###\s*/, ''))}
                        </h3>
                      );
                    }
                    if (paragraph.startsWith('## ')) {
                      return (
                        <h3 key={pIdx} className="guide-content-subheading">
                          {renderFormattedText(paragraph.replace(/^##\s*/, ''))}
                        </h3>
                      );
                    }

                    if (/^\s{2,}[•-]\s*/.test(paragraph)) {
                      const cleanText = paragraph.replace(/^\s+[•-]\s*/, '');
                      return (
                        <div key={pIdx} className="guide-bullet-point-row sub-bullet">
                          <span className="bullet-dot sub-dot" />
                          <span>{renderFormattedText(cleanText)}</span>
                        </div>
                      );
                    }

                    if (paragraph.startsWith('•') || paragraph.startsWith('-')) {
                      return (
                        <div key={pIdx} className="guide-bullet-point-row">
                          <span className="bullet-dot" />
                          <span>{renderFormattedText(paragraph.replace(/^[•-]\s*/, ''))}</span>
                        </div>
                      );
                    }
                    return <p key={pIdx}>{renderFormattedText(paragraph)}</p>;
                  })}
                </div>

                {section.tips && (
                  <div className="tips-box">
                    <h4><Lightbulb size={16} /> {getTranslation('proTips')}</h4>
                    <ul>
                      {(section.tips[lang] || section.tips.en).map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Contextual Related Live Tools & Trackers Strip */}
          {(() => {
            const stripCopy = GUIDE_TOOLS_STRIP_COPY[lang] || GUIDE_TOOLS_STRIP_COPY.en;
            const relatedTools = getRelatedToolIdsForGuide(selectedArticle.slug).map(
              (id) => GUIDE_LIVE_TOOLS[id]
            );
            return (
              <section
                className="guide-related-tools-section"
                aria-label={stripCopy.heading}
              >
                <div className="guide-related-tools-header">
                  <div className="guide-related-tools-heading-wrap">
                    <h2 className="guide-related-tools-title">
                      <Compass size={18} className="guide-related-tools-title-icon" aria-hidden="true" />
                      <span>{stripCopy.heading}</span>
                    </h2>
                    <p className="guide-related-tools-subtitle">{stripCopy.subtitle}</p>
                  </div>
                </div>
                <div className="guide-related-tools-grid">
                  {relatedTools.map((tool) => (
                    <Link
                      key={tool.id}
                      href={`/${lang}${tool.path}`}
                      className="guide-related-tool-card"
                      style={{ '--tool-accent': tool.accent } as React.CSSProperties}
                    >
                      <div className="guide-tool-card-top">
                        <span className="guide-tool-icon-badge">
                          {renderGuideToolIcon(tool.id)}
                        </span>
                        <span className="guide-tool-card-title">
                          {tool.title[lang] || tool.title.en}
                        </span>
                        <ArrowUpRight size={15} className="guide-tool-card-arrow" aria-hidden="true" />
                      </div>
                      <p className="guide-tool-card-desc">
                        {tool.description[lang] || tool.description.en}
                      </p>
                      <span className="guide-tool-card-cta">
                        {stripCopy.openLabel}
                        <ChevronRight size={13} aria-hidden="true" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Lightbox Image Preview Modal (Rendered via Portal directly to body for fixed viewport positioning) */}
          {isMounted && typeof document !== 'undefined' && lightboxGallery && createPortal(
            <div 
              className="guide-lightbox-backdrop"
              onClick={() => setLightboxGallery(null)}
            >
              <div 
                className="guide-lightbox-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="lightbox-modal-header">
                  <div className="lightbox-header-titles">
                    <div className="lightbox-title-row">
                      {lightboxGallery.items[lightboxGallery.currentIndex]?.badge && (
                        <span className="lightbox-hero-id-badge">
                          {lightboxGallery.items[lightboxGallery.currentIndex].badge}
                        </span>
                      )}
                      <h4>{lightboxGallery.items[lightboxGallery.currentIndex]?.title}</h4>
                    </div>
                    <div className="lightbox-meta-row">
                      {lightboxGallery.items[lightboxGallery.currentIndex]?.subtitle && (
                        <span className="lightbox-counter-badge">
                          {lightboxGallery.items[lightboxGallery.currentIndex].subtitle}
                        </span>
                      )}
                      {lightboxGallery.items[lightboxGallery.currentIndex]?.lat && 
                       lightboxGallery.items[lightboxGallery.currentIndex]?.lng && (
                        <a
                          href={`https://maps.google.com/maps?q=${lightboxGallery.items[lightboxGallery.currentIndex].lat},${lightboxGallery.items[lightboxGallery.currentIndex].lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lightbox-maps-action-btn"
                          title={lang === 'cs' ? 'Navigovat v Google Maps' : 'Open in Google Maps'}
                        >
                          <MapPin size={13} />
                          <span>{lang === 'cs' ? 'Navigovat v Google Maps' : lang === 'ja' ? 'Google マップでナビ' : lang === 'ru' ? 'Навигация в Google Maps' : 'Open in Google Maps'}</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <button 
                    className="lightbox-close-btn"
                    onClick={() => setLightboxGallery(null)}
                    aria-label="Close image preview"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div 
                  className="lightbox-image-container"
                  onTouchStart={handleLightboxTouchStart}
                  onTouchEnd={handleLightboxTouchEnd}
                >
                  {lightboxGallery.items.length > 1 && (
                    <button 
                      className="lightbox-nav-btn lightbox-prev-btn"
                      onClick={() => setLightboxGallery(prev => prev ? {
                        ...prev,
                        currentIndex: (prev.currentIndex - 1 + prev.items.length) % prev.items.length
                      } : null)}
                      title={lang === 'cs' ? 'Předchozí (←)' : lang === 'ja' ? '前へ (←)' : lang === 'ru' ? 'Предыдущий (←)' : 'Previous (←)'}
                      aria-label="Previous image"
                    >
                      <ChevronLeft size={28} />
                    </button>
                  )}

                  <div className="lightbox-image-stage">
                    {/* Instant 0ms cached thumbnail underlay while full image decodes */}
                    {lightboxGallery.items[lightboxGallery.currentIndex]?.thumb && 
                     lightboxGallery.items[lightboxGallery.currentIndex].thumb !== lightboxGallery.items[lightboxGallery.currentIndex].url && (
                      <img 
                        src={lightboxGallery.items[lightboxGallery.currentIndex].thumb} 
                        alt="" 
                        aria-hidden="true"
                        className={`lightbox-stage-thumb ${loadedLightboxUrls.has(lightboxGallery.items[lightboxGallery.currentIndex]?.url || '') ? 'is-covered' : 'is-visible'} ${lightboxGallery.items[lightboxGallery.currentIndex]?.descId || lightboxGallery.items[lightboxGallery.currentIndex]?.url?.includes('manhole') ? 'is-pokelid' : 'is-card'}`}
                      />
                    )}

                    <img 
                      key={lightboxGallery.items[lightboxGallery.currentIndex]?.url}
                      src={lightboxGallery.items[lightboxGallery.currentIndex]?.url} 
                      alt={lightboxGallery.items[lightboxGallery.currentIndex]?.title} 
                      decoding="async"
                      className={`lightbox-full-img ${loadedLightboxUrls.has(lightboxGallery.items[lightboxGallery.currentIndex]?.url || '') ? 'loaded' : 'loading'} ${lightboxGallery.items[lightboxGallery.currentIndex]?.descId || lightboxGallery.items[lightboxGallery.currentIndex]?.url?.includes('manhole') ? 'is-pokelid' : 'is-card'}`} 
                      onLoad={() => {
                        const url = lightboxGallery.items[lightboxGallery.currentIndex]?.url;
                        if (url) markLightboxUrlLoaded(url);
                      }}
                    />
                  </div>

                  {lightboxGallery.items.length > 1 && (
                    <button 
                      className="lightbox-nav-btn lightbox-next-btn"
                      onClick={() => setLightboxGallery(prev => prev ? {
                        ...prev,
                        currentIndex: (prev.currentIndex + 1) % prev.items.length
                      } : null)}
                      title={lang === 'cs' ? 'Další (→)' : lang === 'ja' ? '次へ (→)' : lang === 'ru' ? 'Следующий (→)' : 'Next (→)'}
                      aria-label="Next image"
                    >
                      <ChevronRight size={28} />
                    </button>
                  )}
                </div>

                {/* Navigation hint */}
                {lightboxGallery.items.length > 1 && (
                  <div className="lightbox-nav-hint">
                    <span>{lang === 'cs' ? 'Použijte šipky ← / →, tažení prstem nebo náhledy níže pro okamžité procházení' : lang === 'ja' ? '矢印キー（← / →）、スワイプ、下のサムネイルで即座に切り替え' : lang === 'ru' ? 'Стрелки ← / →, свайп или миниатюры внизу для быстрого просмотра' : 'Use ← / → arrow keys, swipe, or click thumbnails below'}</span>
                  </div>
                )}

                {/* Miniature Thumbnail Preview Strip */}
                {lightboxGallery.items.length > 1 && (
                  <div className="lightbox-thumbnail-strip" ref={thumbStripRef}>
                    {lightboxGallery.items.map((item, idx) => (
                      <button
                        key={`${item.badge || idx}-${item.url}`}
                        ref={idx === lightboxGallery.currentIndex ? activeThumbBtnRef : null}
                        className={`lightbox-thumb-btn ${idx === lightboxGallery.currentIndex ? 'active' : ''}`}
                        onClick={() => setLightboxGallery(prev => prev ? { ...prev, currentIndex: idx } : null)}
                        title={item.title}
                      >
                        <img src={item.thumb || item.url} alt={item.title} className="lightbox-thumb-img" />
                        {item.badge && <span className="lightbox-thumb-badge">{item.badge}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>,
            document.body
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="guides-container">
      <header className="guides-header">
        <div className="guides-title-badge">
          <BookOpen size={16} />
          {getTranslation('headerBadge')}
        </div>

        <h1>{getTranslation('headerTitle')}</h1>
        <p>{getTranslation('headerDesc')}</p>

        <div className="guides-controls">
          <div className="guides-search">
            <Search size={18} color="var(--text-muted, #A9BAD6)" />
            <input 
              type="text" 
              placeholder={getTranslation('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </header>

      {filteredArticles.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted, #A9BAD6)' }}>
          <p>{getTranslation('noResults')}</p>
        </div>
      ) : (
        <div className="guides-grid">
          {filteredArticles.map((article, index) => {
            const isFeatured = index === 0 && !searchQuery;
            return (
              <Link 
                key={article.id || article.slug} 
                href={`/${lang}/guides/${article.slug}`}
                className={`guide-card ${isFeatured ? 'featured' : ''}`}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                  handleArticleClick(article.slug);
                }}
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                {article.imageUrl && (
                  <div className="guide-card-image-wrapper">
                    <img 
                      src={article.imageUrl} 
                      alt={article.title[lang] || article.title.en} 
                      className="guide-card-art-img"
                      loading="lazy"
                    />
                    <div className="guide-card-image-overlay" />
                  </div>
                )}

                <div className="guide-card-content">
                  <div className="guide-card-tag">
                    {getCategoryIcon(article.iconName)}
                    {article.category[lang] || article.category.en}
                  </div>

                  <h2>{article.title[lang] || article.title.en}</h2>
                  <p>{article.subtitle[lang] || article.subtitle.en}</p>

                  <div className="guide-card-meta">
                    <span><Clock size={14} /> {article.readTime}</span>
                    <span><ChevronRight size={16} color="var(--accent-color, #4FC3F7)" style={{ marginLeft: 'auto' }} /></span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
