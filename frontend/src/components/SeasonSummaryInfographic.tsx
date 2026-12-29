import React, { useState } from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Layers, Trophy, Calendar, Gift, Star, Sparkles, Check } from 'lucide-react';
import type { EventData } from './EventCard';
import { getLocalizedText } from './EventCard';
import type { Language } from '../data/translations';
import { splitMultiPokemonNames } from '../utils/multiPokemonUtils';
import type { PriorityTarget } from '../types';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditToolbar } from './InfographicEditable';
import { resolveEventThematicBackground } from '../utils/thematicBackgroundResolver';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { PokemonSummaryTile } from './PokemonSummaryTile';
import { BonusIconPill } from './BonusIconPill';
import { POSTER_SECTION_LABELS, getScopeBadgeLabel } from '../utils/infographicLabels';
import './SeasonSummaryInfographic.css';

export type SeasonPosterDensity = 'sparse' | 'balanced' | 'dense';

interface SeasonSummaryInfographicProps {
  event?: EventData;
  events?: EventData[];
  specialDetails?: any;
  lang: Language;
  isAdmin?: boolean;
  onClose?: () => void;
}

export const SeasonSummaryInfographic: React.FC<SeasonSummaryInfographicProps> = ({
  event,
  events = [],
  specialDetails,
  lang = 'cs',
  isAdmin = false,
}) => {
  const seasonEvent =
    event ||
    events.find(
      (e) =>
        e.eventType === 'season' ||
        e.eventType === 'go-pass' ||
        (typeof e.name === 'string' &&
          (e.name.toLowerCase().includes('season') || e.name.toLowerCase().includes('go pass')))
    );

  const isGoPass =
    seasonEvent?.eventType === 'go-pass' ||
    (seasonEvent?.name || '').toLowerCase().includes('go pass') ||
    (seasonEvent?.name || '').toLowerCase().includes('battle pass');

  const [activeSlide, setActiveSlide] = useState<1 | 2>(isGoPass ? 2 : 1);
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const editorKey = `${seasonEvent?.eventID || 'season'}_${activeSlide}`;
  const editor = useInfographicEditor(editorKey, 'seasonSummary');
  const isEditing = isAdmin && editor.isEditing;
  const labels = POSTER_SECTION_LABELS[lang] || POSTER_SECTION_LABELS.en;

  const dynamicTitle =
    seasonEvent?.localizedName?.[lang]?.trim() ||
    seasonEvent?.name ||
    (lang === 'cs'
      ? 'Aktuální sezóna Pokémon GO'
      : lang === 'ja'
        ? '現在のPokémon GOシーズン'
        : lang === 'ru'
          ? 'Текущий сезон Pokémon GO'
          : 'Current Pokémon GO Season');

  const dynamicDates = (() => {
    if (seasonEvent?.start && seasonEvent?.end) {
      const formatted = formatEventDateRange(seasonEvent.start, seasonEvent.end, lang);
      if (formatted.dateStr && !formatted.dateStr.includes('NaN')) {
        return formatted.dateStr;
      }
    }
    if (seasonEvent?.start) {
      return seasonEvent.start.slice(0, 10);
    }
    return lang === 'cs'
      ? 'Aktuální sezóna'
      : lang === 'ja'
        ? '開催中シーズン'
        : lang === 'ru'
          ? 'Текущий сезон'
          : 'Active Season';
  })();

  const extra = (seasonEvent?.extraData || {}) as any;
  const goPass = extra?.goPass || specialDetails?.goPass;
  const paidTicket = extra?.paidTicket || specialDetails?.paidTicket;
  const highlights = extra?.highlights || specialDetails?.highlights;
  const scope = specialDetails?.scope || seasonEvent?.scope || extra?.scope;
  const scopeLabel = getScopeBadgeLabel(scope, lang);
  const shortTaglineRaw = specialDetails?.shortTagline || seasonEvent?.shortTagline;
  const shortTagline = shortTaglineRaw ? getLocalizedText(shortTaglineRaw, lang) : '';

  // Build structured bonus objects (preferring structured specialDetails.bonuses over plain localizedBonuses)
  const rawBonuses: any[] = (() => {
    const structured =
      specialDetails?.bonuses ||
      extra?.bonuses ||
      (seasonEvent as any)?.bonuses;
    if (Array.isArray(structured) && structured.length > 0) return structured;
    const preLoc = seasonEvent?.localizedBonuses?.[lang];
    if (Array.isArray(preLoc) && preLoc.length > 0) {
      return preLoc.filter(Boolean).map((text) => ({ text, icon: '✦' }));
    }
    return [];
  })();

  // Separate Free vs Deluxe/Ticket bonuses for Slide 1 vs Slide 2
  const freeBonuses = rawBonuses.filter((b: any) => b?.tier !== 'deluxe' && b?.tier !== 'ticket');
  const deluxeOrTicketBonuses: any[] = [
    ...rawBonuses.filter((b: any) => b?.tier === 'deluxe' || b?.tier === 'ticket'),
    ...(goPass?.milestones || []),
    ...(paidTicket?.bonuses || []),
  ];

  // Build visual Featured Encounter / Reward Pokémon tiles (NEVER text-only pills!)
  const featuredTargets: PriorityTarget[] = (() => {
    const backendTargets: PriorityTarget[] = Array.isArray(highlights?.priorityTargets)
      ? highlights.priorityTargets
      : [];
    if (backendTargets.length > 0) return backendTargets.slice(0, 3);

    const list: PriorityTarget[] = [];
    const seen = new Set<string>();
    const addTarget = (t: PriorityTarget) => {
      const k = t.name.toLowerCase();
      if (!t.name || seen.has(k) || list.length >= 3) return;
      seen.add(k);
      list.push(t);
    };

    const goPassEncounters: Array<{ name: string; canBeShiny?: boolean }> =
      Array.isArray(goPass?.featuredEncounters) && goPass.featuredEncounters.length > 0
        ? goPass.featuredEncounters
        : goPass?.featuredEncounter
          ? splitMultiPokemonNames(goPass.featuredEncounter).map((name) => ({
              name,
              canBeShiny: Boolean(goPass.canBeShiny),
            }))
          : [];
    goPassEncounters.forEach((enc) => {
      addTarget({
        name: enc.name,
        image: '',
        isShinyAvailable: Boolean(enc.canBeShiny ?? goPass?.canBeShiny),
        source: 'go-pass',
        reasonTag: 'pve-top',
        meta: { dexId: 0, types: [] },
      });
    });

    const rawDebuts: any[] = specialDetails?.debuts || extra?.debuts || [];
    rawDebuts.forEach((d: any) => {
      const name = typeof d?.name === 'object' ? d.name.en || d.name.cs : d?.name;
      if (!name) return;
      addTarget({
        name,
        image: d.image || '',
        isShinyAvailable: Boolean(d.isShinyAvailable || d.debutKind === 'shiny'),
        source: 'debut',
        reasonTag: 'debut',
        meta: d.meta || { dexId: 0, types: [], isDebut: true },
      });
    });

    const rawSpawns: any[] =
      specialDetails?.spawns || extra?.spawns || (seasonEvent as any)?.spawns || [];
    rawSpawns.forEach((s: any) => {
      const name = typeof s === 'string' ? s : s?.name;
      if (!name || typeof name !== 'string') return;
      addTarget({
        name,
        image: typeof s === 'object' ? s.image || '' : '',
        isShinyAvailable: Boolean(typeof s === 'object' && (s.canBeShiny || s.isShinyAvailable)),
        source: 'wild',
        reasonTag: 'pvp-top',
        meta: typeof s === 'object' && s.meta ? s.meta : { dexId: 0, types: [] },
      });
    });

    return list;
  })();

  const goPassRanks: any[] = Array.isArray(goPass?.ranks) ? goPass.ranks.slice(0, 4) : [];
  const deluxeHighlightText = goPass?.deluxeHighlight
    ? getLocalizedText(goPass.deluxeHighlight, lang)
    : '';

  // Compute deterministic density tier per slide ('sparse' | 'balanced' | 'dense')
  const slide1SourceBonuses = freeBonuses.length > 0 ? freeBonuses : rawBonuses;
  const slide1Bonuses = slide1SourceBonuses.slice(0, 6);
  const slide1OverflowCount = Math.max(0, slide1SourceBonuses.length - slide1Bonuses.length);

  const slide2SourceBonuses = deluxeOrTicketBonuses.length > 0 ? deluxeOrTicketBonuses : rawBonuses;
  const slide2BonusCap =
    goPassRanks.length > 0 && featuredTargets.length > 0
      ? featuredTargets.length >= 2 || Boolean(deluxeHighlightText)
        ? 2
        : 4
      : goPassRanks.length > 0
        ? 4
        : 6;
  const slide2Bonuses = slide2SourceBonuses.slice(0, slide2BonusCap);
  const slide2OverflowCount = Math.max(0, slide2SourceBonuses.length - slide2Bonuses.length);

  const slideDensity: SeasonPosterDensity = (() => {
    if (activeSlide === 1) {
      if (
        featuredTargets.length === 0 ||
        slide1Bonuses.length === 0 ||
        (featuredTargets.length <= 2 && slide1Bonuses.length <= 3) ||
        (featuredTargets.length <= 3 && slide1Bonuses.length <= 2)
      ) {
        return 'sparse';
      }
      if (featuredTargets.length >= 3 && slide1Bonuses.length >= 5) {
        return 'dense';
      }
      return 'balanced';
    }

    // Slide 2: GO Pass & Perks
    const hasTracks = goPassRanks.length > 0;
    const perksCount = slide2Bonuses.length + (deluxeHighlightText ? 1 : 0);
    if (!hasTracks && featuredTargets.length <= 2 && perksCount <= 3) {
      return 'sparse';
    }
    if (hasTracks && (featuredTargets.length >= 2 || perksCount >= 4)) {
      return 'dense';
    }
    if (!hasTracks && perksCount <= 2) {
      return 'sparse';
    }
    return 'balanced';
  })();

  // Adaptive tile scaling for featured rewards (88-104px hero artwork when sparse/few targets)
  const featuredTileVariant: 'hero' | 'medium' | 'spotlight' = (() => {
    if (activeSlide === 1) {
      if (featuredTargets.length <= 2) return 'hero';
      return slideDensity === 'dense' ? 'spotlight' : 'medium';
    }
    // Slide 2: keep clip-free when both Free & Deluxe GO Pass tracks are shown
    if (goPassRanks.length === 0) {
      return featuredTargets.length <= 2 ? 'hero' : 'medium';
    }
    if (featuredTargets.length === 1 && slideDensity !== 'dense') {
      return 'hero';
    }
    if (featuredTargets.length <= 2 && slideDensity === 'sparse') {
      return 'medium';
    }
    return 'spotlight';
  })();

  const bgOverride = editor.getBackgroundOverride();
  const autoThematicBg = seasonEvent ? resolveEventThematicBackground(seasonEvent) : null;
  const activeBgImage = bgOverride === 'none' ? null : bgOverride || autoThematicBg;

  const handleDownload = async () => {
    editor.setIsExporting(true);
    try {
      const slugPart = (seasonEvent?.eventID || 'season').replace(/[^a-z0-9-_]/gi, '_');
      await exportAsPng(`pogo_${slugPart}_${activeSlide === 1 ? 'overview' : 'gopass'}_4x5`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
  };

  const tab1Label =
    lang === 'cs'
      ? '1. Přehled & Bonusy'
      : lang === 'ja'
        ? '1. 概要・ボーナス'
        : lang === 'ru'
          ? '1. Обзор и бонусы'
          : '1. Overview & Bonuses';

  const tab2Label =
    lang === 'cs'
      ? '2. GO Pass & Odměny'
      : lang === 'ja'
        ? '2. GOパス・リワード'
        : lang === 'ru'
          ? '2. GO Pass и награды'
          : '2. GO Pass & Rewards';

  const downloadLabel = exportSuccess
    ? lang === 'cs'
      ? 'Uloženo PNG!'
      : lang === 'ja'
        ? 'PNGを保存しました！'
        : lang === 'ru'
          ? 'PNG сохранён!'
          : 'Saved PNG!'
    : isExporting
      ? lang === 'cs'
        ? 'Generuji...'
        : lang === 'ja'
          ? '書き出し中...'
          : lang === 'ru'
            ? 'Экспорт...'
            : 'Exporting...'
      : lang === 'cs'
        ? 'Stáhnout PNG (4:5)'
        : lang === 'ja'
          ? 'PNGを保存 (4:5)'
          : lang === 'ru'
            ? 'Скачать PNG (4:5)'
            : 'Download PNG (4:5)';

  const rankRangeLabel =
    lang === 'cs'
      ? 'Úroveň 1 – 100'
      : lang === 'ja'
        ? 'ランク 1 – 100'
        : lang === 'ru'
          ? 'Ранг 1 – 100'
          : 'Rank 1 – 100';

  return (
    <div className="ssi-wrapper">
      {/* Toolbar & Slide Switcher */}
      <div className="ssi-toolbar">
        <div className="ssi-tabs-row">
          <button
            type="button"
            data-slide-index={0}
            className={`ssi-tab-btn ${activeSlide === 1 ? 'active' : ''}`}
            onClick={() => setActiveSlide(1)}
          >
            <Layers size={14} />
            <span>{tab1Label}</span>
          </button>
          <button
            type="button"
            data-slide-index={1}
            className={`ssi-tab-btn ${activeSlide === 2 ? 'active' : ''}`}
            onClick={() => setActiveSlide(2)}
          >
            <Trophy size={14} />
            <span>{tab2Label}</span>
          </button>
        </div>

        <div className="ssi-download-actions">
          <button
            type="button"
            className={`ssi-download-btn ${exportSuccess ? 'success' : ''}`}
            onClick={handleDownload}
            disabled={isExporting}
          >
            {exportSuccess ? <Check size={14} /> : <Download size={14} />}
            <span>{downloadLabel}</span>
          </button>
        </div>
      </div>

      {/* 4:5 Poster Container */}
      <div
        className={`ssi-poster ${isExporting ? 'is-exporting' : ''}`}
        data-slide-count={2}
        data-slide-index={activeSlide - 1}
        ref={posterRef}
      >
        {activeBgImage && (
          <div className="ssi-bg-layer" style={{ backgroundImage: `url(${activeBgImage})` }} />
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

        <div className="ssi-glow-top" />

        {/* Poster Header */}
        <div className="ssi-header">
          <div className="ssi-header-top">
            <div className="ssi-badge-group">
              <div className="ssi-badge">
                {activeSlide === 1 ? <Layers size={13} /> : <Trophy size={13} />}
                <span>
                  <EditableText
                    value={editor.getTextOverride(
                      `badge_${activeSlide}`,
                      activeSlide === 1
                        ? lang === 'cs'
                          ? 'SEZÓNNÍ PŘEHLED'
                          : lang === 'ja'
                            ? 'シーズン概要'
                            : lang === 'ru'
                              ? 'ОБЗОР СЕЗОНА'
                              : 'SEASON OVERVIEW'
                        : 'GO PASS'
                    )}
                    onChange={(v) => editor.setTextOverride(`badge_${activeSlide}`, v)}
                    isEditing={isEditing}
                  />
                </span>
              </div>
              {scopeLabel && <span className="ssi-scope-pill">{scopeLabel}</span>}
            </div>
            <div className="ssi-date-pill">
              <Calendar size={12} />
              <span>
                <EditableText
                  value={editor.getTextOverride('seasonDates', dynamicDates)}
                  onChange={(v) => editor.setTextOverride('seasonDates', v)}
                  isEditing={isEditing}
                />
              </span>
            </div>
          </div>
          <h2 className="ssi-title">
            <EditableText
              value={editor.getTextOverride('seasonTitle', dynamicTitle)}
              onChange={(v) => editor.setTextOverride('seasonTitle', v)}
              isEditing={isEditing}
            />
          </h2>
          {shortTagline && <p className="ssi-tagline">{shortTagline}</p>}
        </div>

        {/* Poster Body */}
        <div
          className={`ssi-body ssi-density-${slideDensity} ssi-slide-${activeSlide}`}
          data-density={slideDensity}
        >
          {/* Visual Pokémon Featured Rewards Strip (Sprites + Meta, NEVER text-only pills) */}
          {featuredTargets.length > 0 && (
            <div className="ssi-section-card ssi-section-targets">
              <div className="ssi-card-title" style={{ color: '#facc15' }}>
                <Sparkles size={13} />
                <span>
                  {activeSlide === 2 ? labels.rank100Reward : labels.priorityTargets}
                </span>
              </div>
              <div
                className={`ssi-targets-grid count-${Math.min(featuredTargets.length, 3)} variant-${featuredTileVariant}`}
              >
                {featuredTargets.map((target, idx) => (
                  <PokemonSummaryTile
                    key={`${target.name}-${idx}`}
                    name={target.name}
                    image={target.image}
                    isShinyAvailable={target.isShinyAvailable}
                    meta={target.meta}
                    reasonTag={target.reasonTag}
                    source={target.source}
                    variant={featuredTileVariant}
                    theme="poster"
                    lang={lang}
                  />
                ))}
              </div>
            </div>
          )}

          {activeSlide === 1 ? (
            <div className="ssi-section-card ssi-section-bonuses">
              <div className="ssi-card-title">
                <Gift size={13} />
                <span>{labels.keyBonuses}</span>
                {slide1OverflowCount > 0 && (
                  <span className="ssi-overflow-pill">+{slide1OverflowCount}</span>
                )}
              </div>
              {slide1Bonuses.length > 0 ? (
                <div
                  className={`ssi-bonuses-grid ${slide1Bonuses.length === 1 ? 'count-1' : slide1Bonuses.length === 2 ? 'count-2' : ''}`}
                >
                  {slide1Bonuses.map((b: any, idx: number) => (
                    <BonusIconPill key={idx} bonus={b} lang={lang} theme="poster" />
                  ))}
                </div>
              ) : (
                <div className="ssi-empty-note">
                  {lang === 'cs'
                    ? 'Sezónní bonusy budou doplněny dle oficiálního oznámení.'
                    : lang === 'ja'
                      ? '公式発表に基づきシーズンボーナスが順次更新されます。'
                      : lang === 'ru'
                        ? 'Сезонные бонусы обновляются по мере официальных анонсов.'
                        : 'Seasonal bonuses update automatically when officially announced.'}
                </div>
              )}
            </div>
          ) : (
            /* Slide 2: Real GO Pass Free vs Deluxe Track */
            <div className="ssi-gopass-tracks">
              {goPassRanks.length > 0 && (
                <>
                  <div className="ssi-track-row">
                    <div className="ssi-track-title free">
                      <span>{labels.goPassFreeTrack}</span>
                      <span>{rankRangeLabel}</span>
                    </div>
                    <div className="ssi-track-milestones">
                      {goPassRanks.map((r: any, idx: number) => (
                        <div key={idx} className="ssi-milestone-pill">
                          <span className="ssi-milestone-rank">R{r.rank}</span>
                          {r.freeReward?.image && (
                            <img
                              src={resolveImage(r.freeReward.image, 'event', r.freeReward.name)}
                              alt={r.freeReward.name}
                              className="ssi-milestone-img"
                              onError={(e) =>
                                handlePokemonImageError(e.target as HTMLImageElement, r.freeReward.name)
                              }
                            />
                          )}
                          <span className="ssi-milestone-reward">
                            {r.freeReward?.name ? getPokemonName(r.freeReward.name, lang) : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="ssi-track-row deluxe">
                    <div className="ssi-track-title deluxe">
                      <span>⭐ {labels.goPassDeluxeTrack}</span>
                      <img src="/images/items/ticket-pass.svg" alt="" className="ssi-deluxe-ticket-svg" />
                    </div>
                    <div className="ssi-track-milestones">
                      {goPassRanks.map((r: any, idx: number) => (
                        <div key={idx} className="ssi-milestone-pill">
                          <span className="ssi-milestone-rank">R{r.rank}</span>
                          {r.deluxeReward?.image && (
                            <img
                              src={resolveImage(r.deluxeReward.image, 'event', r.deluxeReward.name)}
                              alt={r.deluxeReward.name}
                              className="ssi-milestone-img"
                              onError={(e) =>
                                handlePokemonImageError(e.target as HTMLImageElement, r.deluxeReward.name)
                              }
                            />
                          )}
                          <span className="ssi-milestone-reward">
                            {r.deluxeReward?.name ? getPokemonName(r.deluxeReward.name, lang) : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Deluxe Highlight Strip + Perks Grid */}
              <div className="ssi-section-card ssi-section-perks">
                <div className="ssi-card-title" style={{ color: '#facc15' }}>
                  <Star size={13} />
                  <span>
                    {lang === 'cs'
                      ? 'GO Pass – Perky & Deluxe'
                      : lang === 'ja'
                        ? 'GOパス – 特典・デラックス'
                        : lang === 'ru'
                          ? 'GO Pass – Перки и Deluxe'
                          : 'GO Pass – Perks & Deluxe'}
                  </span>
                  {slide2OverflowCount > 0 && (
                    <span className="ssi-overflow-pill">+{slide2OverflowCount}</span>
                  )}
                </div>

                {deluxeHighlightText && (
                  <BonusIconPill
                    bonus={{
                      text: deluxeHighlightText,
                      iconAsset: '/images/items/ticket-pass.svg',
                      tier: 'deluxe',
                    }}
                    lang={lang}
                    theme="poster"
                  />
                )}

                {slide2Bonuses.length > 0 ? (
                  <div
                    className={`ssi-bonuses-grid ${slide2Bonuses.length === 1 ? 'count-1' : slide2Bonuses.length === 2 ? 'count-2' : ''}`}
                  >
                    {slide2Bonuses.map((b: any, idx: number) => (
                      <BonusIconPill
                        key={idx}
                        bonus={b}
                        lang={lang}
                        theme="poster"
                        tierOverride={deluxeOrTicketBonuses.length > 0 ? b?.tier || 'deluxe' : undefined}
                      />
                    ))}
                  </div>
                ) : !deluxeHighlightText ? (
                  <div className="ssi-empty-note">
                    {lang === 'cs'
                      ? 'Perky a odměny GO Pass budou doplněny dle oficiálního oznámení.'
                      : lang === 'ja'
                        ? 'GOパスの特典・リワードは公式発表後に順次更新されます。'
                        : lang === 'ru'
                          ? 'Перки и награды GO Pass обновляются по мере официальных анонсов.'
                          : 'GO Pass perks & rewards update automatically when announced.'}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {/* Poster Footer */}
        <div className="ssi-footer">
          <span className="ssi-footer-brand">
            <EditableText
              value={editor.getTextOverride('footerBrand', 'pogoevents.app')}
              onChange={(v) => editor.setTextOverride('footerBrand', v)}
              isEditing={isEditing}
            />
          </span>
          <span className="ssi-footer-note">
            <EditableText
              value={editor.getTextOverride(
                'footerNote',
                lang === 'cs'
                  ? 'Aktuální přehled událostí a IV CP na pogoevents.app'
                  : lang === 'ja'
                    ? '最新のイベント情報とIV CP早見表：pogoevents.app'
                    : lang === 'ru'
                      ? 'Актуальные события и IV CP на pogoevents.app'
                      : 'Live events & IV CP tracker at pogoevents.app'
              )}
              onChange={(v) => editor.setTextOverride('footerNote', v)}
              isEditing={isEditing}
            />
          </span>
        </div>
      </div>
    </div>
  );
};
