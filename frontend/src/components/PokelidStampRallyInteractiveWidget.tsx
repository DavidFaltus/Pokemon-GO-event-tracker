'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { Language } from '../data/translations';
import {
  MapPin,
  ArrowLeft,
  ChevronRight,
  Sparkles,
  Search,
  Check,
  CheckCircle2,
  ExternalLink,
  Award,
  X,
  Compass,
} from 'lucide-react';
import { POKELID_PREFECTURES, type PokelidPrefectureItem } from '../data/specialBackgroundsData';
import {
  JAPAN_REGIONS,
  getAllPokelidsList,
  getPokelidsByPrefecture,
  getPokelidsByRegion,
  type PokelidDetailItem,
} from '../data/pokelidDetailsData';
import {
  ALL_JAPAN_PREFECTURES_PATHS,
  PREFECTURE_LOCAL_MAPS,
  POKELID_MAP_PINS,
  projectCoordinatesToLocalMap,
} from '../data/japanPrefecturesMapData';
import { getPokemonIconUrl, handlePokemonImageError, getOfficialArtworkUrl } from '../utils/imageResolver';
import './PokelidStampRallyInteractiveWidget.css';

export interface LightboxGalleryItem {
  url: string;
  thumb?: string;
  title?: string;
  subtitle?: string;
}

export interface PokelidStampRallyInteractiveWidgetProps {
  lang: Language;
  onOpenLightbox?: (gallery: { items: LightboxGalleryItem[]; currentIndex: number }) => void;
  onNavigateArticle?: (slug: string) => void;
}

const REGION_ACCENT_PALETTE: Record<string, { ring: string; glow: string; bg: string }> = {
  hokkaido: { ring: '#38bdf8', glow: 'rgba(56, 189, 248, 0.35)', bg: 'linear-gradient(145deg, #0c1f33 0%, #162642 100%)' },
  tohoku:   { ring: '#60a5fa', glow: 'rgba(96, 165, 250, 0.35)', bg: 'linear-gradient(145deg, #101b36 0%, #1c2445 100%)' },
  kanto:    { ring: '#facc15', glow: 'rgba(250, 204, 21, 0.35)', bg: 'linear-gradient(145deg, #211a0e 0%, #2a1d3b 100%)' },
  chubu:    { ring: '#4ade80', glow: 'rgba(74, 222, 128, 0.35)', bg: 'linear-gradient(145deg, #0f241f 0%, #18233a 100%)' },
  kansai:   { ring: '#c084fc', glow: 'rgba(192, 132, 252, 0.35)', bg: 'linear-gradient(145deg, #1d1233 0%, #2b1640 100%)' },
  chugoku:  { ring: '#fb923c', glow: 'rgba(251, 146, 60, 0.35)', bg: 'linear-gradient(145deg, #261812 0%, #241933 100%)' },
  shikoku:  { ring: '#2dd4bf', glow: 'rgba(45, 212, 191, 0.35)', bg: 'linear-gradient(145deg, #0e2429 0%, #172338 100%)' },
  kyushu:   { ring: '#f87171', glow: 'rgba(248, 113, 113, 0.35)', bg: 'linear-gradient(145deg, #29131c 0%, #211533 100%)' },
  okinawa:  { ring: '#f472b6', glow: 'rgba(244, 114, 182, 0.35)', bg: 'linear-gradient(145deg, #2b1228 0%, #14263b 100%)' },
};

function getRegionPaletteForPrefecture(prefId: string) {
  const region = JAPAN_REGIONS.find((r) => r.prefectures.includes(prefId));
  return REGION_ACCENT_PALETTE[region?.id || 'kanto'] || REGION_ACCENT_PALETTE.kanto;
}

const VIEW_ON_OFFICIAL_LABELS: Record<Language, string> = {
  cs: 'Zobrazit na local.pokemon.jp',
  en: 'View on local.pokemon.jp',
  ja: 'local.pokemon.jp で見る',
  ru: 'Открыть на local.pokemon.jp',
};

const STAMP_STORAGE_KEY = 'pogo_pokelid_collected_stamps_v1';

export const PokelidStampRallyInteractiveWidget: React.FC<PokelidStampRallyInteractiveWidgetProps> = ({
  lang,
  onNavigateArticle,
}) => {
  const [pokelidFilter, setPokelidFilter] = useState<string>('all');
  const [pokelidSearch, setPokelidSearch] = useState<string>('');
  const [selectedPrefectureId, setSelectedPrefectureId] = useState<string>('all');
  const [hoveredPrefectureId, setHoveredPrefectureId] = useState<string | null>(null);
  const [hoveredLocalLidId, setHoveredLocalLidId] = useState<string | null>(null);
  const [pokelidLidSearch, setPokelidLidSearch] = useState<string>('');
  const [collectedStamps, setCollectedStamps] = useState<Record<string, boolean>>({});
  const [activeLidModal, setActiveLidModal] = useState<PokelidDetailItem | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STAMP_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setCollectedStamps(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleStampCollected = (lidId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCollectedStamps((prev) => {
      const next = { ...prev };
      if (next[lidId]) {
        delete next[lidId];
      } else {
        next[lidId] = true;
      }
      try {
        localStorage.setItem(STAMP_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleArticleClick = (slug: string) => {
    if (onNavigateArticle) {
      onNavigateArticle(slug);
    } else {
      window.location.href = `/${lang}/guides/${slug}`;
    }
  };

  const allLidsList = useMemo(() => getAllPokelidsList(), []);
  const totalCollectedCount = useMemo(
    () => Object.values(collectedStamps).filter(Boolean).length,
    [collectedStamps]
  );

  const prefectureById = useMemo(() => {
    const map: Record<string, PokelidPrefectureItem> = {};
    for (const p of POKELID_PREFECTURES) {
      map[p.id] = p;
    }
    return map;
  }, []);

  const pokelidFilterTabs = [
    { id: 'all', label: { cs: '🗾 Všechny (482)', en: '🗾 All (482)', ja: '🗾 全国（482）', ru: '🗾 Все (482)' } },
    { id: 'full-coverage', label: { cs: '⭐ 100% Pokrytí (7)', en: '⭐ 100% Coverage (7)', ja: '⭐ 全域コンプ（7）', ru: '⭐ 100% Покрытие (7)' } },
    { id: 'hokkaido', label: { cs: '❄️ Hokkaidó (50)', en: '❄️ Hokkaido (50)', ja: '❄️ 北海道（50）', ru: '❄️ Хоккайдо (50)' } },
    { id: 'tohoku', label: { cs: '🏔️ Tóhoku (128)', en: '🏔️ Tohoku (128)', ja: '🏔️ 東北地方（128）', ru: '🏔️ Тохоку (128)' } },
    { id: 'kanto', label: { cs: '⚡ Kanto (33)', en: '⚡ Kanto (33)', ja: '⚡ 関東地方（33）', ru: '⚡ Канто (33)' } },
    { id: 'chubu', label: { cs: '🦖 Čúbu (57)', en: '🦖 Chubu (57)', ja: '🦖 中部地方（57）', ru: '🦖 Тюбу (57)' } },
    { id: 'kansai', label: { cs: '🦦 Kansai (62)', en: '🦦 Kansai (62)', ja: '🦦 近畿地方（62）', ru: '🦦 Кансай (62)' } },
    { id: 'chugoku', label: { cs: '🏜️ Čúgoku (33)', en: '🏜️ Chugoku (33)', ja: '🏜️ 中国地方（33）', ru: '🏜️ Тюгоку (33)' } },
    { id: 'shikoku', label: { cs: '🍜 Šikoku (41)', en: '🍜 Shikoku (41)', ja: '🍜 四国地方（41）', ru: '🍜 Сикоку (41)' } },
    { id: 'kyushu', label: { cs: '⚡ Kjúšú (61)', en: '⚡ Kyushu (61)', ja: '⚡ 九州地方（61）', ru: '⚡ Кюсю (61)' } },
    { id: 'okinawa', label: { cs: '🌺 Okinawa (17)', en: '🌺 Okinawa (17)', ja: '🌺 沖縄地方（17）', ru: '🌺 Окинава (17)' } },
  ];

  const prefectureNameMap: Record<string, string> = {};
  POKELID_PREFECTURES.forEach((p) => {
    prefectureNameMap[p.id] = p.prefecture[lang] || p.prefecture.en;
  });

  // Filtered Prefectures
  const filteredPokelids = POKELID_PREFECTURES.filter((item) => {
    if (selectedPrefectureId !== 'all') {
      return item.id === selectedPrefectureId;
    }
    if (pokelidFilter === 'full-coverage' && !item.hasFullCoverage) return false;
    if (pokelidFilter !== 'all' && pokelidFilter !== 'full-coverage') {
      const regionObj = JAPAN_REGIONS.find((r) => r.id === pokelidFilter);
      if (regionObj && !regionObj.prefectures.includes(item.id)) return false;
    }

    if (pokelidSearch.trim()) {
      const q = pokelidSearch.toLowerCase();
      const matchPref = (item.prefecture[lang] || item.prefecture.en).toLowerCase().includes(q);
      const matchAmb =
        (item.ambassadorName[lang] || item.ambassadorName.en).toLowerCase().includes(q) ||
        item.ambassadorPokemon.toLowerCase().includes(q);
      const matchTheme = (item.backgroundTheme[lang] || item.backgroundTheme.en).toLowerCase().includes(q);
      if (!matchPref && !matchAmb && !matchTheme) return false;
    }
    return true;
  });

  // Active Lids Resolution
  let activeLidsList: PokelidDetailItem[] = [];
  if (selectedPrefectureId !== 'all') {
    activeLidsList = getPokelidsByPrefecture(selectedPrefectureId);
  } else {
    if (pokelidFilter === 'full-coverage') {
      const fullCoverageIds = POKELID_PREFECTURES.filter((p) => p.hasFullCoverage).map((p) => p.id);
      activeLidsList = getPokelidsByRegion(fullCoverageIds);
    } else if (pokelidFilter !== 'all') {
      const regionObj = JAPAN_REGIONS.find((r) => r.id === pokelidFilter);
      activeLidsList = regionObj ? getPokelidsByRegion(regionObj.prefectures) : allLidsList;
    } else {
      activeLidsList = allLidsList;
    }
  }

  // Live search filter on municipality lids
  const filteredLids = activeLidsList.filter((lid) => {
    if (!pokelidLidSearch.trim()) return true;
    const q = pokelidLidSearch.toLowerCase().trim();
    const matchCity = lid.city.toLowerCase().includes(q);
    const matchCityEn = lid.cityEn.toLowerCase().includes(q);
    const matchId = lid.descId.includes(q);
    const prefName = (prefectureNameMap[lid.prefectureId] || '').toLowerCase();
    return matchCity || matchCityEn || matchId || prefName.includes(q);
  });

  const selectedPrefItem = POKELID_PREFECTURES.find((p) => p.id === selectedPrefectureId);

  /**
   * Renders a self-contained stylized circular SVG/CSS Poké Lid Stamp Badge (zero hotlinked images).
   */
  const renderCircularStampBadge = (
    prefId: string,
    ambassadorPokemon: string,
    descId?: string,
    collected?: boolean,
    size: 'sm' | 'md' | 'lg' = 'md'
  ) => {
    const palette = getRegionPaletteForPrefecture(prefId);
    const dim = size === 'lg' ? 148 : size === 'sm' ? 76 : 96;
    const spriteSize = size === 'lg' ? 78 : size === 'sm' ? 42 : 54;
    const iconUrl = getPokemonIconUrl(ambassadorPokemon);

    return (
      <div
        className={`pokelid-stamp-crest size-${size} ${collected ? 'is-collected' : ''}`}
        style={{
          width: dim,
          height: dim,
          background: palette.bg,
          borderColor: collected ? '#22c55e' : palette.ring,
          boxShadow: collected
            ? '0 0 20px rgba(34, 197, 94, 0.35), inset 0 0 18px rgba(34, 197, 94, 0.18)'
            : `0 6px 18px rgba(0, 0, 0, 0.35), inset 0 0 16px ${palette.glow}`,
        }}
      >
        <svg
          className="pokelid-stamp-svg-ring"
          viewBox="0 0 120 120"
          width={dim}
          height={dim}
          aria-hidden="true"
        >
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            stroke={collected ? '#4ade80' : palette.ring}
            strokeWidth="2.5"
            strokeDasharray="6 5"
            opacity="0.7"
          />
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1.2"
          />
          <line x1="12" y1="60" x2="34" y2="60" stroke={palette.ring} strokeWidth="2.5" opacity="0.45" />
          <line x1="86" y1="60" x2="108" y2="60" stroke={palette.ring} strokeWidth="2.5" opacity="0.45" />
          <circle cx="60" cy="60" r="24" fill="rgba(15, 26, 43, 0.65)" stroke={palette.ring} strokeWidth="1.5" opacity="0.55" />
        </svg>

        <img
          src={iconUrl}
          alt={ambassadorPokemon}
          className="pokelid-stamp-pokemon-art"
          style={{ width: spriteSize, height: spriteSize }}
          loading="lazy"
          onError={(e) => handlePokemonImageError(e.currentTarget, ambassadorPokemon)}
        />

        {descId && (
          <span className="pokelid-stamp-seal-id">#{descId}</span>
        )}

        {collected && (
          <span className="pokelid-stamp-check-badge" title={lang === 'cs' ? 'Razítko získáno' : 'Stamp collected'}>
            <Check size={size === 'lg' ? 16 : 12} strokeWidth={3} />
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="guide-pokelid-widget">
      {/* Header Banner */}
      <div className="pokelid-hero-banner">
        <h3>
          {lang === 'cs'
            ? 'Poké Lid Stamp Rally & Ambasadoři prefektur'
            : lang === 'ja'
            ? 'ポケふたスタンプラリー＆推しポケモン名鑑'
            : lang === 'ru'
            ? 'Poké Lid Stamp Rally и покемоны-амбассадоры'
            : 'Poké Lid Stamp Rally & Regional Ambassadors'}
        </h3>
        <p>
          {lang === 'cs'
            ? 'Navštivte skutečné litinové poklopy v Japonsku, sbírejte razítka v albu Scrapbook a za každé 2 razítka získejte garantovaného Pikachu s lokačním pozadím dané prefektury!'
            : lang === 'ja'
            ? '実在する世界に1枚のポケふたを巡り、現地スピンでスタンプを収集。同一県内で2個集めるごとに、限定ロケーション背景付きピカチュウを確定ゲット！'
            : lang === 'ru'
            ? 'Посещайте чугунные люки в Японии, собирайте штампы и за каждые 2 штампа получайте гарантированного Пикачу с фоном префектуры!'
            : 'Explore authentic utility hole covers in Japan, collect stamps in your Scrapbook, and unlock guaranteed Pikachu encounters with exclusive prefectural Location Cards every 2 stamps!'}
        </p>

        {/* Personal Stamp Progress Strip */}
        <div className="pokelid-progress-strip">
          <div className="pokelid-progress-metric">
            <Award size={16} color="var(--pkm-yellow, #FFCB05)" />
            <span>
              {lang === 'cs'
                ? `Vaše razítka: ${totalCollectedCount} / ${allLidsList.length}`
                : lang === 'ja'
                ? `獲得スタンプ: ${totalCollectedCount} / ${allLidsList.length}`
                : lang === 'ru'
                ? `Собрано штампов: ${totalCollectedCount} / ${allLidsList.length}`
                : `Collected Stamps: ${totalCollectedCount} / ${allLidsList.length}`}
            </span>
          </div>
          <div className="pokelid-progress-metric highlight">
            <Sparkles size={15} color="#4ade80" />
            <span>
              {lang === 'cs'
                ? `Odemčených Pikachu odměn: ${Math.floor(totalCollectedCount / 2)}`
                : lang === 'ja'
                ? `ピカチュウ報酬獲得数: ${Math.floor(totalCollectedCount / 2)}`
                : lang === 'ru'
                ? `Наград Пикачу открыто: ${Math.floor(totalCollectedCount / 2)}`
                : `Pikachu Encounters Unlocked: ${Math.floor(totalCollectedCount / 2)}`}
            </span>
          </div>
          <a
            href="https://local.pokemon.jp/en/manhole/"
            target="_blank"
            rel="noopener noreferrer"
            className="pokelid-official-link-pill"
          >
            <ExternalLink size={13} />
            <span>{VIEW_ON_OFFICIAL_LABELS[lang] || VIEW_ON_OFFICIAL_LABELS.en}</span>
          </a>
        </div>
      </div>

      {/* Reward Banner */}
      <div className="pokelid-reward-callout">
        <div className="reward-icon-frame">
          <img
            src={getOfficialArtworkUrl(25)}
            alt="Pikachu"
            className="reward-pikachu-img"
            onError={(e) => handlePokemonImageError(e.currentTarget, 'Pikachu')}
          />
        </div>
        <div className="reward-callout-text">
          <span className="reward-tag">
            🎁{' '}
            {lang === 'cs'
              ? 'Garantovaná Odměna'
              : lang === 'ja'
              ? '確定リワード遭遇'
              : lang === 'ru'
              ? 'Гарантированная награда'
              : 'Guaranteed Encounter'}
          </span>
          <h4>
            {lang === 'cs'
              ? 'Každá 2 Razítka = Pikachu s Lokačním Pozadím'
              : lang === 'ja'
              ? 'スタンプ2個ごとに限定背景ピカチュウ確定！'
              : lang === 'ru'
              ? 'Каждые 2 штампа = Пикачу с фоном локации'
              : 'Every 2 Stamps = Location Background Pikachu'}
          </h4>
          <p>
            {lang === 'cs'
              ? 'Střetnutí s Pikachu, který má na obrazovce shrnutí originální umělecké pozadí dané prefektury. Může být Shiny! Opakovatelné bez omezení.'
              : lang === 'ja'
              ? '詳細画面にご当地の名所が描かれた限定背景ピカチュウが出現！色違い判定あり、回数無制限で何度でも獲得可能。'
              : lang === 'ru'
              ? 'Пикачу с уникальным фоном префектуры на экране. Может быть Shiny! Безлимитный сбор.'
              : 'Encounter Pikachu bearing custom regional backdrop art. Can be Shiny! Fully repeatable without cap.'}
          </p>
        </div>
      </div>

      {/* Interactive Japan Poké Lids Map Card */}
      <div className="pokelid-interactive-map-card">
        <div className="map-card-header">
          <div className="map-title-badge">
            <MapPin size={15} />
            <span>
              {lang === 'cs'
                ? 'Interaktivní Mapa & Regiony'
                : lang === 'ja'
                ? 'インタラクティブ日本地図'
                : lang === 'ru'
                ? 'Интерактивная карта Японии'
                : 'Interactive Japan Map'}
            </span>
          </div>
          <h3>
            {selectedPrefectureId === 'all'
              ? lang === 'cs'
                ? 'Mapa Poké Lids v Japonsku (47 prefektur)'
                : lang === 'ja'
                ? '全国47都道府県ポケふた設置マップ'
                : lang === 'ru'
                ? 'Карта люков Poké Lids в Японии (47 префектур)'
                : 'Japan Poké Lids Map (47 Prefectures)'
              : selectedPrefItem
              ? `${selectedPrefItem.prefecture[lang] || selectedPrefItem.prefecture.en} — ${
                  lang === 'cs'
                    ? 'Detailní mapa poklopů'
                    : lang === 'ja'
                    ? '地域詳細マップ'
                    : lang === 'ru'
                    ? 'Подробная карта люков'
                    : 'Municipality Map'
                }`
              : 'Poké Lids Map'}
          </h3>
          <p>
            {selectedPrefectureId === 'all'
              ? lang === 'cs'
                ? 'Prohlédněte si všech 47 prefektur Japonska. 42 aktivních prefektur má vlastní oficiální Poké Lids (482 poklopů). Kliknutím na prefekturu na mapě nebo v rychlém výběru níže otevřete její detail se všemi umístěnými poklopy.'
                : lang === 'ja'
                ? '日本全国47都道府県の境界を正確に表示。ポケふたが配備された42都道府県をクリックすると、設置位置をプロットした詳細マップが開きます。'
                : lang === 'ru'
                ? 'Все 47 префектур Японии. Нажмите на любую из 42 префектур с люками Poké Lids для перехода к подробной карте с точным расположением.'
                : 'Explore all 47 Japanese prefectures. Click any of the 42 official prefectures with Poké Lids to zoom into high-detail vector map with exact lid coordinates.'
              : lang === 'cs'
              ? 'Všechny poklopy jsou umístěny na reálných GPS souřadnicích. Kliknutím na pin poklopu na mapě otevřete kartu razítka s navigací Google Maps a přímým odkazem na oficiální katalog local.pokemon.jp.'
              : lang === 'ja'
              ? 'すべてのポケふたが実際のGPS座標に正確に配置されています。ピンをクリックするとスタンプ詳細とGoogleマップ・公式サイトへのリンクが開きます。'
              : lang === 'ru'
              ? 'Все люки нанесены на карту по реальным координатам GPS. Нажмите на точку, чтобы открыть карточку штампа, Google Maps и ссылку на local.pokemon.jp.'
              : 'All Poké Lids plotted at verified real-world GPS coordinates. Click any pin on the map to inspect its Stamp Badge, Google Maps directions, and official local.pokemon.jp listing.'}
          </p>

          {/* Stats Bar */}
          <div className="map-stats-strip">
            <div className="map-stat-badge">
              <span className="stat-num">{selectedPrefectureId === 'all' ? allLidsList.length : activeLidsList.length}</span>
              <span className="stat-label">
                {lang === 'cs' ? 'Litinových poklopů' : lang === 'ja' ? '設置ポケふた' : lang === 'ru' ? 'Люков' : 'Poké Lids'}
              </span>
            </div>
            <div className="map-stat-badge">
              <span className="stat-num">{selectedPrefectureId === 'all' ? POKELID_PREFECTURES.length : '1'}</span>
              <span className="stat-label">
                {lang === 'cs' ? 'Aktivních prefektur' : lang === 'ja' ? '参加都道府県' : lang === 'ru' ? 'Префектур' : 'Prefectures'}
              </span>
            </div>
            {selectedPrefItem?.hasFullCoverage ? (
              <div className="map-stat-badge highlight-stat">
                <span className="stat-num">⭐ 100%</span>
                <span className="stat-label">
                  {lang === 'cs' ? 'Plné pokrytí obcí' : lang === 'ja' ? '市町村全域コンプ' : lang === 'ru' ? '100% Покрытие' : '100% Coverage'}
                </span>
              </div>
            ) : (
              <div className="map-stat-badge highlight-stat">
                <span className="stat-num">⭐ 7</span>
                <span className="stat-label">
                  {lang === 'cs' ? '100% Pokrytí obcí' : lang === 'ja' ? '全域配備完了' : lang === 'ru' ? '100% Покрытие' : '100% Coverage'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Region Selector Pills (in National Map Mode) */}
        {selectedPrefectureId === 'all' ? (
          <div className="map-region-filter-pills">
            {pokelidFilterTabs.map((tab) => (
              <button
                key={tab.id}
                className={`map-region-pill ${pokelidFilter === tab.id ? 'active' : ''}`}
                onClick={() => setPokelidFilter(tab.id)}
              >
                {tab.label[lang] || tab.label.en}
              </button>
            ))}
          </div>
        ) : (
          <div className="local-map-nav-header">
            <button className="local-back-to-japan-btn" onClick={() => setSelectedPrefectureId('all')}>
              <ArrowLeft size={16} />
              <span>
                {lang === 'cs'
                  ? 'Zpět na celou mapu Japonska'
                  : lang === 'ja'
                  ? '全国マップに戻る'
                  : lang === 'ru'
                  ? 'Назад ко всей карте'
                  : 'Back to Japan Map'}
              </span>
            </button>
            {selectedPrefItem && (
              <div className="local-header-title-badge">
                <img
                  src={getPokemonIconUrl(selectedPrefItem.ambassadorPokemon)}
                  alt={selectedPrefItem.ambassadorName[lang] || selectedPrefItem.ambassadorName.en}
                  className="local-ambassador-badge-avatar"
                  onError={(e) => handlePokemonImageError(e.currentTarget, selectedPrefItem.ambassadorPokemon)}
                />
                <span className="local-header-pref-name">
                  {selectedPrefItem.prefecture[lang] || selectedPrefItem.prefecture.en}
                </span>
                <span className="local-header-count-tag">
                  {activeLidsList.length} {lang === 'cs' ? 'poklopů' : lang === 'ja' ? '枚' : lang === 'ru' ? 'люков' : 'lids'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* SVG Visual Map Container */}
        <div className="pokelid-svg-viewport">
          {selectedPrefectureId === 'all' ? (
            <svg viewBox="15 15 580 465" className="pokelid-japan-svg" preserveAspectRatio="xMidYMid meet">
              <g className="map-all-prefectures-layer">
                {ALL_JAPAN_PREFECTURES_PATHS.map((pref) => {
                  if (pref.id === 'okinawa') return null;
                  const isPokelidPref = pref.hasPokelid;
                  const isHovered = hoveredPrefectureId === pref.id;
                  const prefName = pref.name[lang] || pref.name.en;
                  const isRegionActive =
                    (pokelidFilter === 'hokkaido' && pref.id === 'hokkaido') ||
                    (pokelidFilter === 'tohoku' && ['iwate', 'miyagi', 'fukushima', 'aomori', 'akita', 'yamagata'].includes(pref.id)) ||
                    (pokelidFilter === 'chubu' && ['fukui', 'niigata', 'toyama', 'ishikawa', 'nagano', 'gifu', 'shizuoka', 'aichi'].includes(pref.id)) ||
                    (pokelidFilter === 'kansai' && ['mie', 'shiga', 'kyoto', 'osaka', 'hyogo', 'nara', 'wakayama'].includes(pref.id)) ||
                    (pokelidFilter === 'chugoku' && ['tottori', 'shimane', 'okayama', 'hiroshima', 'yamaguchi'].includes(pref.id)) ||
                    (pokelidFilter === 'shikoku' && ['kagawa', 'kochi', 'tokushima', 'ehime'].includes(pref.id)) ||
                    (pokelidFilter === 'kyushu' && ['fukuoka', 'saga', 'nagasaki', 'kumamoto', 'oita', 'miyazaki', 'kagoshima'].includes(pref.id)) ||
                    (pokelidFilter === 'full-coverage' && ['iwate', 'miyagi', 'fukui', 'tottori', 'kagawa', 'miyazaki', 'nara'].includes(pref.id));

                  return (
                    <path
                      key={pref.id}
                      d={pref.path}
                      className={`map-pref-path ${isPokelidPref ? 'has-pokelid' : 'subtle-prefecture'} ${isRegionActive ? 'region-highlighted' : ''} ${isHovered ? 'is-hovered' : ''}`}
                      onMouseEnter={() => {
                        if (isPokelidPref) setHoveredPrefectureId(pref.id);
                      }}
                      onMouseLeave={() => {
                        if (isPokelidPref) setHoveredPrefectureId(null);
                      }}
                      onClick={() => {
                        if (isPokelidPref) {
                          setSelectedPrefectureId(pref.id);
                          const el = document.getElementById('pokelid-gallery-anchor');
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                      style={{ cursor: isPokelidPref ? 'pointer' : 'default' }}
                    >
                      <title>
                        {prefName}
                        {isPokelidPref
                          ? ` • ${pref.pokelidCount} Poké Lids (${lang === 'cs' ? 'Kliknutím zobrazit detail' : 'Click to view detail'})`
                          : ''}
                      </title>
                    </path>
                  );
                })}
              </g>

              {/* Okinawa Inset Box */}
              <g
                className={`map-okinawa-inset-group ${hoveredPrefectureId === 'okinawa' ? 'is-hovered' : ''}`}
                onMouseEnter={() => setHoveredPrefectureId('okinawa')}
                onMouseLeave={() => setHoveredPrefectureId(null)}
                onClick={() => {
                  setSelectedPrefectureId('okinawa');
                  const el = document.getElementById('pokelid-gallery-anchor');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                style={{ cursor: 'pointer' }}
              >
                <rect x="24" y="24" width="120" height="92" rx="10" className="map-okinawa-box" />
                <text x="32" y="40" className="map-inset-tag">OKINAWA / 沖縄</text>
                <g transform="translate(28, 40) scale(0.15)">
                  <path
                    d={PREFECTURE_LOCAL_MAPS['okinawa']?.path}
                    className={`map-pref-path has-pokelid okinawa-inset-path ${pokelidFilter === 'okinawa' ? 'region-highlighted' : ''} ${hoveredPrefectureId === 'okinawa' ? 'is-hovered' : ''}`}
                  >
                    <title>Okinawa (17 Poké Lids)</title>
                  </path>
                </g>
              </g>

              <path
                d="M 475,95 L 424,215 L 415,245 L 390,276 L 291,323 L 303,362 L 237,335 L 241,364 L 223,395 L 132,393 L 180,425 L 155,451"
                className="map-route-line"
              />
              <path
                d="M 155,451 C 60,420 30,220 84,116"
                className="map-route-line map-route-okinawa-line"
              />

              {POKELID_MAP_PINS.map((pin) => {
                if (hoveredPrefectureId === pin.id) return null;
                return (
                  <g
                    key={`subtle-dot-${pin.id}`}
                    transform={`translate(${pin.x}, ${pin.y})`}
                    className="map-subtle-dot-group"
                    style={{ pointerEvents: 'none' }}
                  >
                    <circle r="4" className="pin-subtle-dot-halo" />
                    <circle r="2.5" className="pin-subtle-dot-center" />
                  </g>
                );
              })}

              {hoveredPrefectureId &&
                (() => {
                  const activePin = POKELID_MAP_PINS.find((p) => p.id === hoveredPrefectureId);
                  if (!activePin) return null;
                  const labelText = activePin.label[lang] || activePin.label.en;
                  const prefData = prefectureById[activePin.id];
                  const ambName = prefData ? prefData.ambassadorName[lang] || prefData.ambassadorName.en : activePin.pokemon;
                  const fullLabel = `${labelText} • ${ambName}`;

                  return (
                    <g
                      key={`hovered-pin-${activePin.id}`}
                      className="map-pin-group hovered"
                      transform={`translate(${activePin.x}, ${activePin.y})`}
                      style={{ pointerEvents: 'none' }}
                    >
                      <circle r="24" className="pin-pulse-ring" />
                      <circle r="18" className="pin-circle" />
                      <image
                        href={getPokemonIconUrl(activePin.pokemon)}
                        x="-15"
                        y="-15"
                        width="30"
                        height="30"
                        className="pin-pokemon-img"
                      />
                      <g transform="translate(0, 26)">
                        <rect
                          x={-fullLabel.length * 4.2 - 12}
                          y="-9"
                          width={fullLabel.length * 8.4 + 24}
                          height="18"
                          rx="9"
                          className="pin-label-bg"
                        />
                        <text textAnchor="middle" y="4" className="pin-label-text">
                          {fullLabel}
                        </text>
                      </g>
                      <text textAnchor="middle" y="44" className="pin-count-text">
                        {activePin.count} {lang === 'cs' ? 'poklopů' : lang === 'ja' ? '枚' : lang === 'ru' ? 'люков' : 'lids'}
                      </text>
                    </g>
                  );
                })()}
            </svg>
          ) : (
            /* LOCAL PREFECTURE DETAIL MAP WITH STYLIZED CIRCULAR STAMP PINS */
            <div className="local-prefecture-map-wrapper">
              {PREFECTURE_LOCAL_MAPS[selectedPrefectureId] && (
                <svg viewBox="0 0 500 400" className="pokelid-local-prefecture-svg" preserveAspectRatio="xMidYMid meet">
                  <defs>
                    <clipPath id="localLidPinClip">
                      <circle cx="0" cy="0" r="13" />
                    </clipPath>
                  </defs>

                  <path
                    d={PREFECTURE_LOCAL_MAPS[selectedPrefectureId].path}
                    className="local-prefecture-boundary-path"
                  />

                  {activeLidsList.map((lid) => {
                    const { x, y } = projectCoordinatesToLocalMap(lid.lat, lid.lng, PREFECTURE_LOCAL_MAPS[selectedPrefectureId]);
                    const isLidHovered = hoveredLocalLidId === lid.id;
                    const isCollected = Boolean(collectedStamps[lid.id]);
                    const cityDisplay = lid.cityEn && lid.cityEn !== lid.city ? `${lid.city} (${lid.cityEn})` : lid.city;
                    const ambIcon = getPokemonIconUrl(selectedPrefItem?.ambassadorPokemon || 'Pikachu');
                    const palette = getRegionPaletteForPrefecture(lid.prefectureId);

                    return (
                      <g
                        key={lid.id}
                        className={`local-lid-pin-group ${isLidHovered ? 'is-hovered' : ''}`}
                        transform={`translate(${x}, ${y})`}
                        onMouseEnter={() => setHoveredLocalLidId(lid.id)}
                        onMouseLeave={() => setHoveredLocalLidId(null)}
                        onClick={() => setActiveLidModal(lid)}
                        tabIndex={0}
                        role="button"
                        aria-label={`#${lid.descId} • ${cityDisplay}`}
                      >
                        <title>{`#${lid.descId} • ${cityDisplay} (GPS: ${lid.lat.toFixed(4)}, ${lid.lng.toFixed(4)})`}</title>
                        <circle r="22" fill="transparent" stroke="none" className="local-lid-hit-target" />
                        <g className="local-lid-pin-visual" transform={isLidHovered ? 'scale(1.25)' : 'scale(1)'}>
                          <circle r="17" fill={isCollected ? 'rgba(34,197,94,0.28)' : palette.glow} />
                          <circle
                            r="14.5"
                            fill="var(--bg-card, #18253D)"
                            stroke={isCollected ? '#4ade80' : palette.ring}
                            strokeWidth="2.2"
                          />
                          <image
                            href={ambIcon}
                            x="-12"
                            y="-12"
                            width="24"
                            height="24"
                            clipPath="url(#localLidPinClip)"
                          />
                        </g>
                      </g>
                    );
                  })}

                  {hoveredLocalLidId &&
                    (() => {
                      const lid = activeLidsList.find((l) => l.id === hoveredLocalLidId);
                      if (!lid) return null;
                      const { x, y } = projectCoordinatesToLocalMap(lid.lat, lid.lng, PREFECTURE_LOCAL_MAPS[selectedPrefectureId]);
                      const cityDisplay = lid.cityEn && lid.cityEn !== lid.city ? `${lid.city} (${lid.cityEn})` : lid.city;
                      return (
                        <g
                          className="local-lid-active-overlay"
                          transform={`translate(${x}, ${y})`}
                          style={{ pointerEvents: 'none' }}
                        >
                          <circle r="20" className="local-lid-active-ring" />
                          <g transform="translate(0, -22)">
                            <rect
                              x={-String(lid.descId).length * 4.5 - 10}
                              y="-8"
                              width={String(lid.descId).length * 9 + 20}
                              height="16"
                              rx="8"
                              className="local-lid-id-rect"
                            />
                            <text textAnchor="middle" y="4" className="local-lid-id-text">
                              #{lid.descId}
                            </text>
                          </g>
                          <g transform="translate(0, 26)">
                            <rect
                              x={-Math.min(cityDisplay.length * 4 + 10, 80)}
                              y="-8"
                              width={Math.min(cityDisplay.length * 8 + 20, 160)}
                              height="16"
                              rx="8"
                              className="local-lid-city-rect"
                            />
                            <text textAnchor="middle" y="4" className="local-lid-city-text">
                              {cityDisplay}
                            </text>
                          </g>
                        </g>
                      );
                    })()}
                </svg>
              )}
            </div>
          )}
        </div>

        {/* Prefecture Quick Selector Chips */}
        <div className="map-prefecture-chips-strip">
          <span className="chips-title">
            {lang === 'cs'
              ? 'Rychlý výběr prefektury:'
              : lang === 'ja'
              ? '都道府県クイック選択：'
              : lang === 'ru'
              ? 'Быстрый выбор:'
              : 'Select Prefecture:'}
          </span>
          <div className="chips-container">
            <button
              className={`pref-chip-btn ${selectedPrefectureId === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedPrefectureId('all')}
            >
              <span>
                🗾{' '}
                {lang === 'cs'
                  ? `Všechny (${allLidsList.length})`
                  : lang === 'ja'
                  ? `全国（${allLidsList.length}）`
                  : lang === 'ru'
                  ? `Все (${allLidsList.length})`
                  : `All (${allLidsList.length})`}
              </span>
            </button>
            {POKELID_PREFECTURES.map((pref) => {
              const isChipActive = selectedPrefectureId === pref.id;
              return (
                <button
                  key={pref.id}
                  className={`pref-chip-btn ${isChipActive ? 'active' : ''}`}
                  onMouseEnter={() => setHoveredPrefectureId(pref.id)}
                  onMouseLeave={() => setHoveredPrefectureId(null)}
                  onClick={() => {
                    setSelectedPrefectureId(pref.id);
                    const el = document.getElementById('pokelid-gallery-anchor');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <img
                    src={getPokemonIconUrl(pref.ambassadorPokemon)}
                    alt={pref.ambassadorName[lang] || pref.ambassadorName.en}
                    className="pref-chip-avatar"
                    onError={(e) => handlePokemonImageError(e.currentTarget, pref.ambassadorPokemon)}
                  />
                  <span>{pref.prefecture[lang] || pref.prefecture.en}</span>
                  <span className="pref-chip-count">{pref.manholeCount}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Prefecture Ambassador Showcase Cards */}
      <div className="pokelid-grid">
        {filteredPokelids.map((item) => {
          const prefLids = getPokelidsByPrefecture(item.id);
          const prefCollected = prefLids.filter((l) => collectedStamps[l.id]).length;
          return (
            <div key={item.id} className={`pokelid-card ${selectedPrefectureId === item.id ? 'highlighted-prefecture' : ''}`}>
              <div className="pokelid-card-header">
                <div className="pokelid-pref-title">
                  <h4>{item.prefecture[lang] || item.prefecture.en}</h4>
                  <span className="pokelid-region-badge">{item.region[lang] || item.region.en}</span>
                </div>
                {item.hasFullCoverage && (
                  <span className="pokelid-coverage-badge" title="100% municipal coverage">
                    ⭐ 100% {lang === 'cs' ? 'Pokrytí' : lang === 'ja' ? '全域配備' : lang === 'ru' ? 'Покрытие' : 'Coverage'}
                  </span>
                )}
              </div>

              <div className="pokelid-ambassador-row">
                {renderCircularStampBadge(item.id, item.ambassadorPokemon, undefined, prefCollected > 0 && prefCollected === prefLids.length, 'sm')}
                <div className="pokelid-ambassador-info">
                  <span className="pokelid-amb-label">
                    {lang === 'cs' ? 'Oficiální Ambasador' : lang === 'ja' ? '推しポケモン' : lang === 'ru' ? 'Амбассадор' : 'Official Ambassador'}
                  </span>
                  <strong>{item.ambassadorName[lang] || item.ambassadorName.en}</strong>
                  <span className="pokelid-count-pill">
                    {item.manholeCount} {lang === 'cs' ? 'poklopů' : lang === 'ja' ? '箇所のポケふた' : lang === 'ru' ? 'люков' : 'Poké Lids'}
                    {prefCollected > 0 ? ` • ✓ ${prefCollected}` : ''}
                  </span>
                </div>
              </div>

              <p className="pokelid-rationale">{item.culturalRationale[lang] || item.culturalRationale.en}</p>

              <div className="pokelid-bg-theme-row">
                <span className="bg-theme-label">
                  {lang === 'cs'
                    ? 'Vzhled Lokačního pozadí:'
                    : lang === 'ja'
                    ? 'ロケーション背景テーマ：'
                    : lang === 'ru'
                    ? 'Тема фона локации:'
                    : 'Location Card Motif:'}
                </span>
                <p className="bg-theme-text">{item.backgroundTheme[lang] || item.backgroundTheme.en}</p>
              </div>

              <div className="pokelid-card-footer pokelid-card-footer-actions">
                <button
                  className="pokelid-view-lids-btn"
                  onClick={() => {
                    setSelectedPrefectureId(item.id);
                    const el = document.getElementById('pokelid-gallery-anchor');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span>
                    {lang === 'cs'
                      ? `Zobrazit všech ${item.manholeCount} poklopů`
                      : lang === 'ja'
                      ? `全${item.manholeCount}枚のポケふたを見る`
                      : lang === 'ru'
                      ? `Смотреть все ${item.manholeCount} люков`
                      : `View all ${item.manholeCount} Poké Lids`}
                  </span>
                  <ChevronRight size={14} />
                </button>
                {item.officialPageUrl && (
                  <a
                    href={item.officialPageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pokelid-official-pref-link"
                  >
                    <ExternalLink size={13} />
                    <span>{VIEW_ON_OFFICIAL_LABELS[lang] || VIEW_ON_OFFICIAL_LABELS.en}</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* DEDICATED POKÉ LID STAMP BADGE CATALOG */}
      <div id="pokelid-gallery-anchor" className="pokelid-lids-explorer-section">
        <div className="explorer-header">
          <div className="explorer-header-left">
            <div className="explorer-badge">
              <Sparkles size={14} />
              <span>
                {lang === 'cs'
                  ? 'Katalog razítek Poké Lids'
                  : lang === 'ja'
                  ? 'ポケふたスタンプ図鑑'
                  : lang === 'ru'
                  ? 'Каталог штампов Poké Lids'
                  : 'Poké Lids Stamp Catalog'}
              </span>
            </div>
            <h3>
              {selectedPrefItem
                ? `${selectedPrefItem.prefecture[lang] || selectedPrefItem.prefecture.en} — ${selectedPrefItem.manholeCount} ${
                    lang === 'cs' ? 'originálních poklopů' : lang === 'ja' ? '枚のポケふた' : lang === 'ru' ? 'оригинальных люков' : 'Official Poké Lids'
                  }`
                : lang === 'cs'
                ? `Všech ${allLidsList.length} poklopů Poké Lids v Japonsku`
                : lang === 'ja'
                ? `全国${allLidsList.length}枚のポケふた一覧`
                : lang === 'ru'
                ? `Все ${allLidsList.length} люков Poké Lids в Японии`
                : `All ${allLidsList.length} Japan Poké Lids`}
            </h3>
            <p className="explorer-subtitle">
              {lang === 'cs'
                ? 'Odškrtávejte si navštívené poklopy ve svém osobním albu razítek, navigujte přes Google Maps nebo si prohlédněte oficiální fotografii poklopu přímo na local.pokemon.jp.'
                : lang === 'ja'
                ? '訪問したポケふたをスタンプチェックで記録し、Googleマップでのナビゲーションや公式サイト（local.pokemon.jp）での詳細確認ができます。'
                : lang === 'ru'
                ? 'Отмечайте собранные штампы, стройте маршрут через Google Maps или открывайте официальную фотографию люка на local.pokemon.jp.'
                : 'Track your collected Poké Lid stamps locally, jump straight to Google Maps GPS navigation, or view the official manhole artwork on local.pokemon.jp.'}
            </p>
          </div>
        </div>

        {/* Search within Municipality Lids */}
        <div className="explorer-search-bar">
          <Search size={16} color="var(--text-muted, #A9BAD6)" />
          <input
            type="text"
            placeholder={
              lang === 'cs'
                ? 'Hledat město nebo obec (např. Sendai, Betsukai, Naha)...'
                : lang === 'ja'
                ? '市区町村名で検索（例：仙台市、別海町、那覇市）...'
                : lang === 'ru'
                ? 'Поиск города или муниципалитета (напр. Sendai, Naha)...'
                : 'Search municipality (e.g. Sendai, Betsukai, Naha)...'
            }
            value={pokelidLidSearch}
            onChange={(e) => setPokelidLidSearch(e.target.value)}
          />
          {pokelidLidSearch && (
            <button className="clear-search-btn" onClick={() => setPokelidLidSearch('')}>
              <X size={14} />
            </button>
          )}
          <span className="lids-count-tag">
            {filteredLids.length} {lang === 'cs' ? 'poklopů' : lang === 'ja' ? '枚' : lang === 'ru' ? 'люков' : 'lids'}
          </span>
        </div>

        {/* Poké Lids Stamp Badge Grid */}
        {filteredLids.length === 0 ? (
          <div className="pokelid-empty-search">
            <p>
              {lang === 'cs'
                ? 'Žádné poklopy neodpovídají zadanému filtru.'
                : lang === 'ja'
                ? '該当するポケふたが見つかりませんでした。'
                : lang === 'ru'
                ? 'По вашему запросу ничего не найдено.'
                : 'No Poké Lids matched your search query.'}
            </p>
            <button
              className="reset-filter-btn"
              onClick={() => {
                setPokelidLidSearch('');
                setSelectedPrefectureId('all');
                setPokelidFilter('all');
              }}
            >
              {lang === 'cs' ? 'Zobrazit všechny poklopy' : lang === 'ja' ? '全ポケふたを表示' : lang === 'ru' ? 'Показать все' : 'Show All Poké Lids'}
            </button>
          </div>
        ) : (
          <div className="pokelid-lids-grid">
            {filteredLids.map((lid) => {
              const prefItem = prefectureById[lid.prefectureId];
              const prefTitle = prefectureNameMap[lid.prefectureId] || lid.prefectureId;
              const cityDisplay = lid.cityEn && lid.cityEn !== lid.city ? `${lid.city} (${lid.cityEn})` : lid.city;
              const isCollected = Boolean(collectedStamps[lid.id]);
              const ambassador = prefItem?.ambassadorPokemon || 'Pikachu';

              return (
                <div
                  key={lid.id}
                  id={`pokelid-card-${lid.descId}`}
                  className={`pokelid-lid-item-card ${hoveredLocalLidId === lid.id ? 'is-hovered' : ''} ${isCollected ? 'is-stamped' : ''}`}
                  onMouseEnter={() => setHoveredLocalLidId(lid.id)}
                  onMouseLeave={() => setHoveredLocalLidId(null)}
                  onClick={() => setActiveLidModal(lid)}
                >
                  <div className="lid-card-top-bar">
                    <div className="lid-card-id-pill">
                      <span className="lid-card-hash">#</span>
                      <span className="lid-card-id-number">{lid.descId}</span>
                    </div>
                    <button
                      type="button"
                      className={`lid-stamp-toggle-btn ${isCollected ? 'collected' : ''}`}
                      onClick={(e) => toggleStampCollected(lid.id, e)}
                      title={
                        isCollected
                          ? lang === 'cs'
                            ? 'Razítko označeno'
                            : 'Stamp collected'
                          : lang === 'cs'
                          ? 'Označit jako navštívené'
                          : 'Mark stamp collected'
                      }
                    >
                      <CheckCircle2 size={13} />
                      <span>
                        {isCollected
                          ? lang === 'cs'
                            ? 'Mám'
                            : lang === 'ja'
                            ? '済'
                            : lang === 'ru'
                            ? 'Есть'
                            : 'Stamped'
                          : lang === 'cs'
                          ? 'Razítko'
                          : lang === 'ja'
                          ? '記録'
                          : lang === 'ru'
                          ? 'Штамп'
                          : 'Stamp'}
                      </span>
                    </button>
                  </div>

                  <div className="lid-stamp-crest-stage">
                    {renderCircularStampBadge(lid.prefectureId, ambassador, lid.descId, isCollected, 'md')}
                  </div>

                  <div className="lid-item-info">
                    <strong className="lid-city-name">{cityDisplay}</strong>
                    <span className="lid-pref-tag">{prefTitle}</span>
                  </div>

                  <div className="lid-card-actions-bar" onClick={(e) => e.stopPropagation()}>
                    <a
                      href={`https://maps.google.com/maps?q=${lid.lat},${lid.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lid-card-map-btn"
                      title="Google Maps GPS"
                    >
                      <MapPin size={11} />
                      <span>Maps</span>
                    </a>
                    <a
                      href={lid.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lid-card-official-btn"
                      title={VIEW_ON_OFFICIAL_LABELS[lang] || VIEW_ON_OFFICIAL_LABELS.en}
                    >
                      <ExternalLink size={11} />
                      <span>local.pokemon.jp</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Self-Contained Poké Lid Stamp Detail Modal */}
      {activeLidModal &&
        (() => {
          const lid = activeLidModal;
          const prefItem = prefectureById[lid.prefectureId];
          const prefTitle = prefectureNameMap[lid.prefectureId] || lid.prefectureId;
          const cityDisplay = lid.cityEn && lid.cityEn !== lid.city ? `${lid.city} (${lid.cityEn})` : lid.city;
          const isCollected = Boolean(collectedStamps[lid.id]);
          const ambassador = prefItem?.ambassadorPokemon || 'Pikachu';

          return (
            <div className="pokelid-stamp-modal-backdrop" onClick={() => setActiveLidModal(null)}>
              <div className="pokelid-stamp-modal" onClick={(e) => e.stopPropagation()}>
                <div className="pokelid-stamp-modal-header">
                  <div>
                    <span className="pokelid-modal-id-pill">Poké Lid #{lid.descId}</span>
                    <h4>{cityDisplay}</h4>
                    <p>{prefTitle}</p>
                  </div>
                  <button
                    type="button"
                    className="pokelid-modal-close"
                    onClick={() => setActiveLidModal(null)}
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="pokelid-stamp-modal-body">
                  {renderCircularStampBadge(lid.prefectureId, ambassador, lid.descId, isCollected, 'lg')}
                  {prefItem && (
                    <div className="pokelid-modal-ambassador-meta">
                      <strong>{prefItem.ambassadorName[lang] || prefItem.ambassadorName.en}</strong>
                      <span>{prefItem.backgroundTheme[lang] || prefItem.backgroundTheme.en}</span>
                    </div>
                  )}
                  <div className="pokelid-modal-gps-chip">
                    <Compass size={14} />
                    <span>
                      GPS: {lid.lat.toFixed(5)}, {lid.lng.toFixed(5)}
                    </span>
                  </div>
                </div>

                <div className="pokelid-stamp-modal-actions">
                  <button
                    type="button"
                    className={`pokelid-modal-stamp-btn ${isCollected ? 'collected' : ''}`}
                    onClick={() => toggleStampCollected(lid.id)}
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      {isCollected
                        ? lang === 'cs'
                          ? 'Razítko získáno (Odebrat)'
                          : lang === 'ja'
                          ? 'スタンプ取得済み（解除）'
                          : lang === 'ru'
                          ? 'Штамп собран (Убрать)'
                          : 'Stamp Collected (Undo)'
                        : lang === 'cs'
                        ? 'Označit razítko jako získané'
                        : lang === 'ja'
                        ? 'スタンプ獲得として記録'
                        : lang === 'ru'
                        ? 'Отметить штамп собранным'
                        : 'Mark Stamp Collected'}
                    </span>
                  </button>

                  <a
                    href={`https://maps.google.com/maps?q=${lid.lat},${lid.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pokelid-modal-maps-btn"
                  >
                    <MapPin size={15} />
                    <span>
                      {lang === 'cs'
                        ? 'Navigovat v Google Maps'
                        : lang === 'ja'
                        ? 'Googleマップで開く'
                        : lang === 'ru'
                        ? 'Открыть в Google Maps'
                        : 'Open in Google Maps'}
                    </span>
                  </a>

                  <a
                    href={lid.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pokelid-modal-official-btn"
                  >
                    <ExternalLink size={15} />
                    <span>{VIEW_ON_OFFICIAL_LABELS[lang] || VIEW_ON_OFFICIAL_LABELS.en}</span>
                  </a>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Cross Link Banner to Special Backgrounds */}
      <div className="guide-crosslink-banner">
        <div className="crosslink-content">
          <Sparkles size={20} color="var(--accent-color, #4FC3F7)" />
          <div>
            <h4>
              {lang === 'cs'
                ? 'Zajímají vás globální Speciální pozadí a Lokační karty z celého světa?'
                : lang === 'ja'
                ? '世界各国のGO Festやウルトラホールのスペシャル背景もチェック！'
                : lang === 'ru'
                ? 'Интересуют глобальные фоны и карточки с GO Fest по всему миру?'
                : 'Explore Global Special Backgrounds & City Location Cards worldwide!'}
            </h4>
            <p>
              {lang === 'cs'
                ? 'Přečtěte si o kartách z Madridu, New Yorku, Ultra Space červích dírách a fúzích Necrozmy.'
                : 'Learn about Madrid, NYC, Ultra Space Wormholes, and Necrozma & Kyurem fusion mechanics.'}
            </p>
          </div>
        </div>
        <button className="crosslink-btn" onClick={() => handleArticleClick('special-backgrounds-location-cards-guide')}>
          <span>
            {lang === 'cs'
              ? 'Otevřít Velký Průvodce Pozadími'
              : lang === 'ja'
              ? 'スペシャル背景ガイドを開く'
              : lang === 'ru'
              ? 'Открыть гайд по фонам'
              : 'Open Special Backgrounds Guide'}
          </span>
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};
