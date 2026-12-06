import React, { useState } from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Layers, Trophy, Calendar, Gift, Star, Sparkles } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditToolbar } from './InfographicEditable';
import { resolveEventThematicBackground } from '../utils/thematicBackgroundResolver';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { getPokemonName } from '../utils/pokemonTranslator';
import './SeasonSummaryInfographic.css';

interface SeasonSummaryInfographicProps {
  event?: EventData;
  events?: EventData[];
  specialDetails?: any;
  lang: Language;
  isAdmin?: boolean;
  onClose?: () => void;
}

function extractLocalizedBonusText(item: any, lang: Language): string {
  if (!item) return '';
  if (typeof item === 'string') return item.trim();
  if (typeof item === 'object') {
    const t = item.text ?? item;
    if (typeof t === 'string') return t.trim();
    if (typeof t === 'object') {
      return (t[lang] || t.en || t.cs || '').trim();
    }
  }
  return '';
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
  const { posterRef, isExporting, exportAsPng } = useInfographicExport();
  const editorKey = `${seasonEvent?.eventID || 'season'}_${activeSlide}`;
  const editor = useInfographicEditor(editorKey, 'seasonSummary');
  const isEditing = isAdmin && editor.isEditing;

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
      ? 'Aktuální sezónní období'
      : lang === 'ja'
        ? '開催中シーズン'
        : lang === 'ru'
          ? 'Текущий сезон'
          : 'Active Season Window';
  })();

  // Extract real bonuses from event or specialDetails — never hardcoded stale "Might & Mastery" bonuses
  const eventBonuses: string[] = (() => {
    const preLoc = seasonEvent?.localizedBonuses?.[lang];
    if (Array.isArray(preLoc) && preLoc.length > 0) {
      return Array.from(new Set(preLoc.filter(Boolean)));
    }
    const rawList: any[] =
      (seasonEvent as any)?.bonuses ||
      (seasonEvent?.extraData as any)?.bonuses ||
      specialDetails?.bonuses ||
      [];
    if (Array.isArray(rawList) && rawList.length > 0) {
      return Array.from(
        new Set(rawList.map((b) => extractLocalizedBonusText(b, lang)).filter(Boolean))
      );
    }
    return [];
  })();

  const featuredRewards: string[] = (() => {
    const rawSpawns: any[] =
      (seasonEvent as any)?.spawns ||
      (seasonEvent?.extraData as any)?.spawns ||
      specialDetails?.spawns ||
      [];
    if (!Array.isArray(rawSpawns)) return [];
    return Array.from(
      new Set(
        rawSpawns
          .map((s) => {
            const rawName = typeof s === 'string' ? s : s?.name;
            if (!rawName || typeof rawName !== 'string') return '';
            const shiny = typeof s === 'object' && (s.canBeShiny || s.isShinyAvailable) ? ' ✨' : '';
            return `${getPokemonName(rawName, lang)}${shiny}`;
          })
          .filter(Boolean)
      )
    );
  })();

  const bonusDisplayList =
    eventBonuses.length > 0
      ? eventBonuses.slice(0, 8).map((text) => ({ emoji: '✦', text }))
      : [
          {
            emoji: '📅',
            text:
              lang === 'cs'
                ? 'Podrobnosti sezónních bonusů budou doplněny dle oficiálního oznámení.'
                : lang === 'ja'
                  ? '公式発表に基づきシーズンボーナスが順次更新されます。'
                  : lang === 'ru'
                    ? 'Подробности сезонных бонусов обновляются по мере официальных анонсов.'
                    : 'Confirmed seasonal bonuses update automatically as official details are announced.',
          },
        ];

  const bgOverride = editor.getBackgroundOverride();
  const autoThematicBg = seasonEvent ? resolveEventThematicBackground(seasonEvent) : null;
  const activeBgImage = bgOverride === 'none' ? null : bgOverride || autoThematicBg;

  const handleDownload = async () => {
    editor.setIsExporting(true);
    const slugPart = (seasonEvent?.eventID || 'season').replace(/[^a-z0-9-_]/gi, '_');
    await exportAsPng(`pogo_${slugPart}_${activeSlide === 1 ? 'overview' : 'gopass'}_4x5`);
    editor.setIsExporting(false);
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

  const downloadLabel = isExporting
    ? lang === 'cs'
      ? 'Generuji...'
      : lang === 'ja'
        ? '書き出し中...'
        : lang === 'ru'
          ? 'Экспорт...'
          : 'Exporting...'
    : lang === 'cs'
      ? `Stáhnout PNG (4:5)`
      : lang === 'ja'
        ? 'PNGを保存 (4:5)'
        : lang === 'ru'
          ? 'Скачать PNG (4:5)'
          : 'Download PNG (4:5)';

  return (
    <div className="ssi-wrapper">
      {/* Toolbar & Slide Switcher */}
      <div className="ssi-toolbar">
        <div className="ssi-tabs-row">
          <button
            type="button"
            className={`ssi-tab-btn ${activeSlide === 1 ? 'active' : ''}`}
            onClick={() => setActiveSlide(1)}
          >
            <Layers size={14} />
            <span>{tab1Label}</span>
          </button>
          <button
            type="button"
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
            className="ssi-download-btn"
            onClick={handleDownload}
            disabled={isExporting}
          >
            <Download size={14} />
            <span>{downloadLabel}</span>
          </button>
        </div>
      </div>

      {/* 4:5 Poster Container */}
      <div className={`ssi-poster ${isExporting ? 'is-exporting' : ''}`} ref={posterRef}>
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
        </div>

        {/* Poster Body */}
        <div className="ssi-body">
          {featuredRewards.length > 0 && (
            <div className="ssi-section-card">
              <div className="ssi-card-title" style={{ color: '#facc15' }}>
                <Sparkles size={13} />
                <span>
                  {lang === 'cs'
                    ? 'Hlavní odměna / Pokémon'
                    : lang === 'ja'
                      ? '注目の報酬ポケモン'
                      : lang === 'ru'
                        ? 'Ключевая награда / покемон'
                        : 'Featured Encounter / Reward'}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {featuredRewards.map((name, idx) => (
                  <span
                    key={idx}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '100px',
                      backgroundColor: 'rgba(250, 204, 21, 0.14)',
                      border: '1px solid rgba(250, 204, 21, 0.35)',
                      color: '#fef08a',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {activeSlide === 1 ? (
            <div className="ssi-section-card">
              <div className="ssi-card-title">
                <Gift size={13} />
                <span>
                  {lang === 'cs'
                    ? 'Potvrzené bonusy a obsah'
                    : lang === 'ja'
                      ? '確認済みボーナス・内容'
                      : lang === 'ru'
                        ? 'Подтверждённые бонусы'
                        : 'Confirmed Bonuses & Highlights'}
                </span>
              </div>
              <div className="ssi-bonuses-grid">
                {bonusDisplayList.map((b, idx) => (
                  <div key={idx} className="ssi-bonus-item">
                    <span className="ssi-bonus-emoji">{b.emoji}</span>
                    <span>
                      <EditableText
                        value={editor.getTextOverride(`bonus_${idx}`, b.text)}
                        onChange={(v) => editor.setTextOverride(`bonus_${idx}`, v)}
                        isEditing={isEditing}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="ssi-section-card">
              <div className="ssi-card-title" style={{ color: '#facc15' }}>
                <Star size={13} />
                <span>
                  {lang === 'cs'
                    ? 'GO Pass – Aktivní perky a bonusy'
                    : lang === 'ja'
                      ? 'GOパス – 対象ボーナス・特典'
                      : lang === 'ru'
                        ? 'GO Pass – Активные бонусы и награды'
                        : 'GO Pass – Active Perks & Bonuses'}
                </span>
              </div>
              <div className="ssi-bonuses-grid">
                {bonusDisplayList.map((b, idx) => (
                  <div key={idx} className="ssi-bonus-item">
                    <span className="ssi-bonus-emoji">{b.emoji}</span>
                    <span>
                      <EditableText
                        value={editor.getTextOverride(`gopass_bonus_${idx}`, b.text)}
                        onChange={(v) => editor.setTextOverride(`gopass_bonus_${idx}`, v)}
                        isEditing={isEditing}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Poster Footer */}
        <div className="ssi-footer">
          <span className="ssi-footer-brand">pogoevents.app</span>
          <span>
            {lang === 'cs'
              ? 'Aktuální přehled událostí a IV CP na pogoevents.app'
              : lang === 'ja'
                ? '最新のイベント情報とIV CP早見表：pogoevents.app'
                : lang === 'ru'
                  ? 'Актуальные события и IV CP на pogoevents.app'
                  : 'Live events & IV CP tracker at pogoevents.app'}
          </span>
        </div>
      </div>
    </div>
  );
};
