'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Sparkles,
  Check,
  Copy,
  RotateCcw,
  ExternalLink,
  Filter,
  Award,
  Zap,
} from 'lucide-react';
import type { Language } from '../data/translations';
import {
  SPECIAL_FORM_CATEGORY_LABELS,
  getAllSpecialForms,
  loadSpecialFormsChecklist,
  resolveSpecialFormVerifiedSpriteUrl,
  saveSpecialFormsChecklist,
  toggleSpecialFormChecklist,
  type SpecialFormCategory,
  type SpecialFormChecklistMap,
} from '../data/specialFormsCatalog';
import { getPokedexEntryById } from '../data/pokedexCatalog';
import { getPokemonName } from '../utils/pokemonTranslator';
import { getCustomCostumeOverrides } from '../utils/imageResolver';
import { hydrateArtworkOverrides, useArtworkOverridesVersion } from '../utils/costumeOverridesLoader';
import { copyTextToClipboard } from '../utils/clipboard';
import { PokemonCostumeArtwork } from './PokemonCostumeArtwork';
import './SpecialFormsCatalogInteractiveWidget.css';

interface SpecialFormsCatalogInteractiveWidgetProps {
  lang: Language;
}

type CollectionFilter = 'all' | 'caught' | 'missing' | 'shiny_caught' | 'shiny_available';

const PAGE_SIZE = 48;

const CATEGORY_ORDER: SpecialFormCategory[] = [
  'event_costume',
  'regional_outfit',
  'clone_armored',
  'furfrou_trim',
  'unown_letter',
  'spinda_pattern',
  'vivillon_pattern',
  'flabebe_color',
];

const UI_TEXT: Record<
  Language,
  {
    badge: string;
    title: string;
    subtitle: string;
    normalProgress: string;
    shinyProgress: string;
    copySearch: string;
    copied: string;
    shinyPreview: string;
    reset: string;
    resetConfirm: string;
    searchPlaceholder: string;
    allCategories: string;
    allYears: string;
    statusAll: string;
    statusCaught: string;
    statusMissing: string;
    statusShinyCaught: string;
    statusShinyAvail: string;
    haveBtn: string;
    shinyBtn: string;
    evolvable: string;
    noShiny: string;
    runtimeBadge: string;
    showingCount: string;
    loadMore: string;
    emptyState: string;
    openPokedex: string;
    tipStrip: string;
  }
> = {
  cs: {
    badge: 'Interaktivní sběratelský katalog',
    title: 'Kompletní Form & Kostým Dex (360+ speciálních forem)',
    subtitle:
      'Sledujte svou sbírku všech eventových kostýmů, regionálních outfitů, klonů, střihů Furfrou, písmen Unown, vzorů Spinda, Vivillon a barev Flabébé. Postup se ukládá automaticky do vašeho prohlížeče.',
    normalProgress: 'Chyceno celkem',
    shinyProgress: 'Shiny sbírka',
    copySearch: 'Kopírovat filtr: costume',
    copied: 'Zkopírováno!',
    shinyPreview: 'Shiny náhled',
    reset: 'Vynulovat',
    resetConfirm: 'Opravdu chceš vynulovat celý sběratelský checklist?',
    searchPlaceholder: 'Hledat Pokémona, kostým, event nebo #číslo (např. Pikachu, Furfrou, GO Fest)...',
    allCategories: 'Všechny kategorie',
    allYears: 'Všechny roky',
    statusAll: 'Vše',
    statusCaught: 'Mám',
    statusMissing: 'Chybí',
    statusShinyCaught: 'Mám Shiny',
    statusShinyAvail: 'Může být Shiny',
    haveBtn: 'Mám',
    shinyBtn: 'Shiny',
    evolvable: 'Lze vyvinout',
    noShiny: 'Shiny zamčeno',
    runtimeBadge: 'Nově přidáno',
    showingCount: 'Zobrazeno',
    loadMore: 'Načíst další formy',
    emptyState: 'Žádná speciální forma neodpovídá zvoleným filtrům.',
    openPokedex: 'Pokédex',
    tipStrip:
      'Tip pro sběratele: V Pokémon GO použijte v boxu vyhledávací řetězec "costume" (nebo "costume&shiny") a kliknutím na karty níže si odškrtávejte své úlovky — checklist je propojený přímo s detaily Pokédexu.',
  },
  en: {
    badge: 'Interactive Collector Catalog',
    title: 'Complete Event Costume & Special Forms Dex (360+ Forms)',
    subtitle:
      'Track your personal collection across all Event Costumes, Regional Outfits, Clones/Armored forms, Furfrou Trims, Unown Letters, Spinda Patterns, Vivillon Patterns, and Flabébé Colors. Saved locally in your browser.',
    normalProgress: 'Collected',
    shinyProgress: 'Shiny Collected',
    copySearch: 'Copy filter: costume',
    copied: 'Copied!',
    shinyPreview: 'Shiny Preview',
    reset: 'Reset',
    resetConfirm: 'Reset your entire Special Forms collector checklist?',
    searchPlaceholder: 'Search Pokémon, costume, event, or #dex (e.g. Pikachu, Furfrou, GO Fest)...',
    allCategories: 'All Categories',
    allYears: 'All Years',
    statusAll: 'All',
    statusCaught: 'Owned',
    statusMissing: 'Missing',
    statusShinyCaught: 'Shiny Owned',
    statusShinyAvail: 'Shiny Eligible',
    haveBtn: 'Have',
    shinyBtn: 'Shiny',
    evolvable: 'Evolvable',
    noShiny: 'Shiny Locked',
    runtimeBadge: 'Live Added',
    showingCount: 'Showing',
    loadMore: 'Load more forms',
    emptyState: 'No special forms match your current filters.',
    openPokedex: 'Pokédex',
    tipStrip:
      'Collector tip: Use "costume" (or "costume&shiny") in Pokémon GO storage search, then check off each form below — your progress stays synced with every Pokédex detail page.',
  },
  ja: {
    badge: 'インタラクティブ図鑑チェッカー',
    title: 'イベント衣装＆特別フォルム完全カタログ（360種以上）',
    subtitle:
      'イベント衣装、ご当地衣装、コピー・アーマード、トリミアン、アンノーン全28種、パッチール、ビビヨン、フラベベを一覧管理。進捗はブラウザに自動保存されます。',
    normalProgress: '所持数',
    shinyProgress: '色違い所持',
    copySearch: '検索語をコピー: costume',
    copied: 'コピー完了!',
    shinyPreview: '色違い表示',
    reset: 'リセット',
    resetConfirm: 'チェックリストをすべてリセットしますか？',
    searchPlaceholder: 'ポケモン名・衣装・イベント名・図鑑番号で検索...',
    allCategories: '全カテゴリ',
    allYears: '全年代',
    statusAll: 'すべて',
    statusCaught: '所持済み',
    statusMissing: '未所持',
    statusShinyCaught: '色違い所持',
    statusShinyAvail: '色違い実装済',
    haveBtn: '所持',
    shinyBtn: '色違い',
    evolvable: '進化可能',
    noShiny: '色違い未実装',
    runtimeBadge: '新着追加',
    showingCount: '表示中',
    loadMore: 'さらに表示',
    emptyState: '条件に一致する特別フォルムが見つかりませんでした。',
    openPokedex: '図鑑',
    tipStrip:
      'ヒント：ポケモンGOのボックス検索で「とくべつ」（英語では costume）を使うと衣装ポケモンだけを一覧表示でき、下のチェックリストと照合しやすくなります。',
  },
  ru: {
    badge: 'Интерактивный каталог коллекционера',
    title: 'Полный каталог костюмов и особых форм (360+ форм)',
    subtitle:
      'Отслеживайте коллекцию всех ивент-костюмов, региональных нарядов, клонов, стрижек Фурфру, букв Аноуна, узоров Спинды, Вивильона и цветов Флабебе. Прогресс сохраняется в браузере.',
    normalProgress: 'Собрано',
    shinyProgress: 'Шайни собрано',
    copySearch: 'Копировать фильтр: costume',
    copied: 'Скопировано!',
    shinyPreview: 'Шайни превью',
    reset: 'Сбросить',
    resetConfirm: 'Сбросить весь чек-лист особых форм?',
    searchPlaceholder: 'Поиск покемона, костюма, ивента или #номера...',
    allCategories: 'Все категории',
    allYears: 'Все годы',
    statusAll: 'Все',
    statusCaught: 'Есть',
    statusMissing: 'Нет',
    statusShinyCaught: 'Есть Шайни',
    statusShinyAvail: 'Доступен Шайни',
    haveBtn: 'Есть',
    shinyBtn: 'Шайни',
    evolvable: 'Эволюционирует',
    noShiny: 'Без Шайни',
    runtimeBadge: 'Новинка',
    showingCount: 'Показано',
    loadMore: 'Показать ещё',
    emptyState: 'По выбранным фильтрам особые формы не найдены.',
    openPokedex: 'Покедекс',
    tipStrip:
      'Совет коллекционеру: используйте в поиске Pokémon GO запрос "costume" (или "costume&shiny"), чтобы быстро сверить хранилище — чек-лист синхронизирован со страницами Покедекса.',
  },
};

export const SpecialFormsCatalogInteractiveWidget: React.FC<
  SpecialFormsCatalogInteractiveWidgetProps
> = ({ lang }) => {
  const t = UI_TEXT[lang] || UI_TEXT.en;
  const overridesVersion = useArtworkOverridesVersion();

  const [checklist, setChecklist] = useState<SpecialFormChecklistMap>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SpecialFormCategory | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('all');
  const [shinyPreview, setShinyPreview] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [copiedSearch, setCopiedSearch] = useState(false);

  useEffect(() => {
    setChecklist(loadSpecialFormsChecklist());
    hydrateArtworkOverrides();
  }, []);

  const allForms = useMemo(() => {
    const runtimeOverrides = getCustomCostumeOverrides();
    return getAllSpecialForms(runtimeOverrides);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overridesVersion]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const f of allForms) years.add(f.debutYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [allForms]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allForms.length };
    for (const f of allForms) {
      counts[f.category] = (counts[f.category] || 0) + 1;
    }
    return counts;
  }, [allForms]);

  const stats = useMemo(() => {
    let normalCaught = 0;
    let shinyCaught = 0;
    let shinyEligible = 0;
    for (const f of allForms) {
      const rec = checklist[f.id];
      if (rec?.normal) normalCaught++;
      if (f.canBeShiny) {
        shinyEligible++;
        if (rec?.shiny) shinyCaught++;
      }
    }
    return {
      total: allForms.length,
      normalCaught,
      normalPct: allForms.length > 0 ? Math.round((normalCaught / allForms.length) * 100) : 0,
      shinyEligible,
      shinyCaught,
      shinyPct: shinyEligible > 0 ? Math.round((shinyCaught / shinyEligible) * 100) : 0,
    };
  }, [allForms, checklist]);

  const filteredForms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allForms.filter((entry) => {
      if (selectedCategory !== 'all' && entry.category !== selectedCategory) return false;
      if (selectedYear !== 'all' && entry.debutYear !== selectedYear) return false;

      const rec = checklist[entry.id];
      if (collectionFilter === 'caught' && !rec?.normal) return false;
      if (collectionFilter === 'missing' && rec?.normal) return false;
      if (collectionFilter === 'shiny_caught' && !rec?.shiny) return false;
      if (collectionFilter === 'shiny_available' && !entry.canBeShiny) return false;

      if (q) {
        const localizedSpecies = getPokemonName(entry.speciesEn, lang).toLowerCase();
        const dexToken = `#${entry.dexId}`;
        const matches =
          entry.speciesEn.toLowerCase().includes(q) ||
          localizedSpecies.includes(q) ||
          entry.label.en.toLowerCase().includes(q) ||
          (entry.label[lang] || '').toLowerCase().includes(q) ||
          entry.debutEvent.toLowerCase().includes(q) ||
          String(entry.dexId) === q ||
          dexToken === q;
        if (!matches) return false;
      }

      return true;
    });
  }, [allForms, selectedCategory, selectedYear, collectionFilter, searchQuery, checklist, lang]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory, selectedYear, collectionFilter, searchQuery]);

  const displayedForms = useMemo(
    () => filteredForms.slice(0, visibleCount),
    [filteredForms, visibleCount]
  );

  const handleToggle = (id: string, kind: 'normal' | 'shiny') => {
    setChecklist((prev) => toggleSpecialFormChecklist(prev, id, kind));
  };

  const handleCopySearchString = async () => {
    const query = shinyPreview ? 'costume&shiny' : 'costume';
    await copyTextToClipboard(query);
    setCopiedSearch(true);
    setTimeout(() => setCopiedSearch(false), 1800);
  };

  const handleResetChecklist = () => {
    if (typeof window !== 'undefined' && !window.confirm(t.resetConfirm)) return;
    saveSpecialFormsChecklist({});
    setChecklist({});
  };

  return (
    <div className="sfc-widget">
      {/* Hero Progress & Quick Controls Card */}
      <div className="sfc-hero-card">
        <div className="sfc-hero-top">
          <div>
            <span className="sfc-hero-badge">
              <Award size={14} /> {t.badge}
            </span>
            <h3 className="sfc-hero-title">{t.title}</h3>
            <p className="sfc-hero-subtitle">{t.subtitle}</p>
          </div>
          <div className="sfc-hero-actions">
            <button
              type="button"
              className={`sfc-action-btn ${shinyPreview ? 'active-shiny' : ''}`}
              onClick={() => setShinyPreview((v) => !v)}
            >
              <Sparkles size={15} />
              <span>{t.shinyPreview}</span>
            </button>
            <button
              type="button"
              className="sfc-action-btn primary"
              onClick={handleCopySearchString}
            >
              {copiedSearch ? <Check size={15} /> : <Copy size={15} />}
              <span>{copiedSearch ? t.copied : t.copySearch}</span>
            </button>
            {stats.normalCaught + stats.shinyCaught > 0 && (
              <button
                type="button"
                className="sfc-action-btn danger"
                onClick={handleResetChecklist}
                title={t.reset}
              >
                <RotateCcw size={14} />
                <span>{t.reset}</span>
              </button>
            )}
          </div>
        </div>

        {/* Dual Progress Bars: Normal vs Shiny */}
        <div className="sfc-progress-grid">
          <div className="sfc-progress-box">
            <div className="sfc-progress-row">
              <span>{t.normalProgress}</span>
              <strong>
                {stats.normalCaught} / {stats.total} ({stats.normalPct}%)
              </strong>
            </div>
            <div className="sfc-progress-track">
              <div className="sfc-progress-fill normal" style={{ width: `${stats.normalPct}%` }} />
            </div>
          </div>
          <div className="sfc-progress-box">
            <div className="sfc-progress-row">
              <span>✨ {t.shinyProgress}</span>
              <strong>
                {stats.shinyCaught} / {stats.shinyEligible} ({stats.shinyPct}%)
              </strong>
            </div>
            <div className="sfc-progress-track">
              <div className="sfc-progress-fill shiny" style={{ width: `${stats.shinyPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="sfc-controls-card">
        <div className="sfc-search-row">
          <div className="sfc-search-bar">
            <Search size={17} className="sfc-search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
            />
          </div>
          <div className="sfc-select-wrap">
            <Filter size={15} />
            <select
              value={selectedYear}
              onChange={(e) =>
                setSelectedYear(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label={t.allYears}
            >
              <option value="all">{t.allYears}</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div className="sfc-pills-row">
          <button
            type="button"
            className={`sfc-pill ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            {t.allCategories} ({categoryCounts.all || 0})
          </button>
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`sfc-pill ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {SPECIAL_FORM_CATEGORY_LABELS[cat][lang] || SPECIAL_FORM_CATEGORY_LABELS[cat].en}{' '}
              <span className="sfc-pill-count">{categoryCounts[cat] || 0}</span>
            </button>
          ))}
        </div>

        {/* Status Filter Pills + Result Count */}
        <div className="sfc-status-bar">
          <div className="sfc-status-pills">
            {(
              [
                ['all', t.statusAll],
                ['caught', t.statusCaught],
                ['missing', t.statusMissing],
                ['shiny_available', t.statusShinyAvail],
                ['shiny_caught', t.statusShinyCaught],
              ] as Array<[CollectionFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`sfc-status-pill ${collectionFilter === key ? 'active' : ''}`}
                onClick={() => setCollectionFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="sfc-result-counter">
            {t.showingCount}: <strong>{displayedForms.length}</strong> / {filteredForms.length}
          </span>
        </div>
      </div>

      {/* Cards Grid */}
      {displayedForms.length === 0 ? (
        <div className="sfc-empty-state">{t.emptyState}</div>
      ) : (
        <div className="sfc-grid">
          {displayedForms.map((entry) => {
            const rec = checklist[entry.id] || {};
            const localizedSpecies = getPokemonName(entry.speciesEn, lang);
            const localizedForm = entry.label[lang] || entry.label.en;
            const dexObj = getPokedexEntryById(entry.dexId);
            const verifiedUrl = resolveSpecialFormVerifiedSpriteUrl(
              entry,
              shinyPreview && entry.canBeShiny
            );
            const isCaught = Boolean(rec.normal);
            const isShinyCaught = Boolean(rec.shiny);

            return (
              <article
                key={entry.id}
                className={`sfc-item-card ${isCaught ? 'is-caught' : ''} ${
                  isShinyCaught ? 'is-shiny-caught' : ''
                }`}
              >
                <div className="sfc-item-head">
                  <span className="sfc-dex-tag">#{String(entry.dexId).padStart(3, '0')}</span>
                  <span className="sfc-year-tag">{entry.debutYear}</span>
                </div>

                <div className="sfc-artwork-stage">
                  <PokemonCostumeArtwork
                    name={`${entry.speciesEn} (${entry.label.en})`}
                    dexId={entry.dexId}
                    costumeSlug={entry.costumeSlug}
                    costumeLabel={entry.label.en}
                    isCostume={true}
                    isShiny={shinyPreview && entry.canBeShiny}
                    verifiedOverrideUrl={verifiedUrl}
                    size="lg"
                    theme="web"
                    lang={lang}
                    width={76}
                    height={76}
                  />
                </div>

                <div className="sfc-item-body">
                  <div className="sfc-species-row">
                    <h4 className="sfc-species-name">{localizedSpecies}</h4>
                    {dexObj && (
                      <Link
                        href={`/${lang}/pokedex/${dexObj.slug}`}
                        className="sfc-pokedex-link"
                        title={t.openPokedex}
                      >
                        <ExternalLink size={13} />
                      </Link>
                    )}
                  </div>
                  <div className="sfc-form-label" title={localizedForm}>
                    {localizedForm}
                  </div>
                  <div className="sfc-debut-event" title={entry.debutEvent}>
                    {entry.debutEvent}
                  </div>

                  <div className="sfc-meta-chips">
                    <span className="sfc-meta-chip cat">
                      {SPECIAL_FORM_CATEGORY_LABELS[entry.category][lang] ||
                        SPECIAL_FORM_CATEGORY_LABELS[entry.category].en}
                    </span>
                    {entry.canEvolve && (
                      <span className="sfc-meta-chip evolve">↗ {t.evolvable}</span>
                    )}
                    {!entry.canBeShiny && (
                      <span className="sfc-meta-chip locked">{t.noShiny}</span>
                    )}
                    {entry.isRuntimeCustom && (
                      <span className="sfc-meta-chip live">{t.runtimeBadge}</span>
                    )}
                  </div>
                </div>

                <div className="sfc-check-actions">
                  <button
                    type="button"
                    className={`sfc-check-btn ${isCaught ? 'checked' : ''}`}
                    onClick={() => handleToggle(entry.id, 'normal')}
                    aria-pressed={isCaught}
                  >
                    <Check size={14} />
                    <span>{t.haveBtn}</span>
                  </button>
                  {entry.canBeShiny && (
                    <button
                      type="button"
                      className={`sfc-check-btn shiny ${isShinyCaught ? 'checked' : ''}`}
                      onClick={() => handleToggle(entry.id, 'shiny')}
                      aria-pressed={isShinyCaught}
                    >
                      <Sparkles size={13} />
                      <span>{t.shinyBtn}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Load More Pagination */}
      {displayedForms.length < filteredForms.length && (
        <div className="sfc-load-more-wrap">
          <button
            type="button"
            className="sfc-load-more-btn"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          >
            {t.loadMore} (+{Math.min(PAGE_SIZE, filteredForms.length - displayedForms.length)})
          </button>
        </div>
      )}

      {/* Bottom Strategy Strip */}
      <div className="sfc-tip-strip">
        <Zap size={16} className="sfc-tip-icon" />
        <span>{t.tipStrip}</span>
      </div>
    </div>
  );
};
