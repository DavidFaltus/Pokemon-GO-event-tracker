import React from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Clock, Calendar, Check, ShieldCheck, Skull, AlertTriangle } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError, getBasePokemonNames } from '../utils/imageResolver';
import { getPokemonImage } from '../data/specialEvents';
import { getPokemonName } from '../utils/pokemonTranslator';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import './RocketInfographic.css';

interface RocketInfographicProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  isAdmin?: boolean;
}

const ROCKET_COPY: Record<
  Language,
  {
    badge: string;
    fallbackBoss: string;
    shadowChip: string;
    tmHeader: string;
    tmTitle: string;
    tmDesc: string;
    saved: string;
    generating: string;
    download: string;
  }
> = {
  cs: {
    badge: 'TEAM GO ROCKET TAKEOVER',
    fallbackBoss: 'Shadow Boss',
    shadowChip: 'Shadow Boss',
    tmHeader: 'KLÍČOVÝ BONUS EVENTU',
    tmTitle: 'Odnaučte Frustration!',
    tmDesc: 'Použijte Charged TM k odnaučení Frustration u Shadow Pokémonů během tohoto eventu!',
    saved: 'Uloženo PNG!',
    generating: 'Generuji obrázek (4:5)...',
    download: 'Stáhnout infografiku (4:5)',
  },
  en: {
    badge: 'TEAM GO ROCKET TAKEOVER',
    fallbackBoss: 'Shadow Boss',
    shadowChip: 'Shadow Boss',
    tmHeader: 'KEY EVENT BONUS',
    tmTitle: 'Forget Frustration!',
    tmDesc: 'Use a Charged TM to help Shadow Pokémon forget the Charged Attack Frustration!',
    saved: 'Saved PNG!',
    generating: 'Generating Image (4:5)...',
    download: 'Download Infographic (4:5)',
  },
  ja: {
    badge: 'GOロケット団占拠',
    fallbackBoss: 'シャドウボス',
    shadowChip: 'シャドウボス',
    tmHeader: 'イベント重要ボーナス',
    tmTitle: '「やつあたり」を消去可能！',
    tmDesc: 'イベント期間中、わざマシンスペシャルでシャドウポケモンの「やつあたり」を変更できます！',
    saved: 'PNGを保存しました！',
    generating: '画像を生成中 (4:5)...',
    download: 'インフォグラフィック保存 (4:5)',
  },
  ru: {
    badge: 'ЗАХВАТ TEAM GO ROCKET',
    fallbackBoss: 'Теневой босс',
    shadowChip: 'Теневой босс',
    tmHeader: 'КЛЮЧЕВОЙ БОНУС СОБЫТИЯ',
    tmTitle: 'Забудьте Frustration!',
    tmDesc: 'Используйте Charged TM, чтобы теневые покемоны забыли атаку Frustration во время события!',
    saved: 'PNG сохранён!',
    generating: 'Создание изображения (4:5)...',
    download: 'Скачать инфографику (4:5)',
  },
};

export const RocketInfographic: React.FC<RocketInfographicProps> = ({ event, lang, isAdmin = false }) => {
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const editor = useInfographicEditor(event.eventID, 'rocket');
  const isEditing = isAdmin && editor.isEditing;
  const copy = ROCKET_COPY[lang] || ROCKET_COPY.en;

  // Extract Rocket Boss details (structured bosses -> summaryPreview -> known Pokédex match -> title regex -> fallback)
  let mainBoss = '';
  let bossImage = '';

  const firstBoss = event.extraData?.raidbattles?.bosses?.[0];
  if (firstBoss) {
    if (typeof firstBoss === 'string') {
      mainBoss = firstBoss;
    } else {
      mainBoss = firstBoss.name || '';
      bossImage = firstBoss.image || '';
    }
  }

  const previewMon = event.extraData?.summaryPreview?.featuredPokemon?.[0];
  if (!mainBoss && previewMon?.name) {
    mainBoss = previewMon.name;
    bossImage = previewMon.image || '';
  }

  if (!mainBoss) {
    const knownNames = getBasePokemonNames();
    const lowerName = event.name.toLowerCase();
    for (const n of knownNames) {
      if (lowerName.includes(n.toLowerCase())) {
        mainBoss = n;
        break;
      }
    }
  }

  if (!mainBoss) {
    const match = event.name.match(/(?:shadow|takeover):\s*([^.]+)/i) || event.name.match(/shadow\s+([A-Za-z-'\s]+)/i);
    if (match) {
      mainBoss = match[1].trim();
    } else {
      mainBoss =
        event.name
          .replace(/team\s*go\s*rocket/gi, '')
          .replace(/takeover|taken\s*over/gi, '')
          .trim() || copy.fallbackBoss;
    }
  }

  const eventTitle = event.localizedName?.[lang]?.trim() || event.name;
  const pokemonImg = bossImage || getPokemonImage(mainBoss);

  // Format dates & times cleanly supporting multi-day range with valid-date guard
  const hasValidDates =
    Boolean(event.start) &&
    Boolean(event.end) &&
    !Number.isNaN(Date.parse(event.start)) &&
    !Number.isNaN(Date.parse(event.end));
  const { dateStr, timeStr, isMultiDay } = hasValidDates
    ? formatEventDateRange(event.start, event.end, lang)
    : { dateStr: '', timeStr: '', isMultiDay: false };

  // Download handler
  const handleDownload = async () => {
    editor.setIsExporting(true);
    try {
      const slug = mainBoss.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'rocket';
      await exportAsPng(`pogo_rocket_${slug}_4x5`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
  };

  return (
    <div className="rocket-infographic-wrapper">
      <div className={`rocket-poster-container ${isExporting ? 'is-exporting' : ''}`} ref={posterRef}>
        {isAdmin && (
          <EditToolbar isEditing={editor.isEditing} onToggleEdit={() => editor.setIsEditing(!editor.isEditing)} hasOverrides={editor.hasOverrides} onReset={editor.resetAll} lang={lang} />
        )}
        <div className="rocket-poster-glow-top"></div>

        {/* Header */}
        <div className="rocket-poster-header">
          <div className="rocket-header-top-row">
            <div className="rocket-poster-badge">
              <Skull size={13} className="rocket-skull-icon" />
              <EditableText value={editor.getTextOverride('badge', copy.badge)} onChange={(v) => editor.setTextOverride('badge', v)} isEditing={isEditing} />
            </div>
            {(dateStr || (!isMultiDay && timeStr)) && (
              <div className="rocket-poster-time-pill">
                {dateStr && (
                  <div className="rocket-time-item">
                    <Calendar size={13} />
                    <EditableText value={editor.getTextOverride('date', dateStr)} onChange={(v) => editor.setTextOverride('date', v)} isEditing={isEditing} />
                  </div>
                )}
                {dateStr && !isMultiDay && timeStr && <div className="rocket-time-divider">•</div>}
                {!isMultiDay && timeStr && (
                  <div className="rocket-time-item">
                    <Clock size={13} />
                    <EditableText value={editor.getTextOverride('time', timeStr)} onChange={(v) => editor.setTextOverride('time', v)} isEditing={isEditing} />
                  </div>
                )}
              </div>
            )}
          </div>
          <EditableText value={editor.getTextOverride('title', eventTitle)} onChange={(v) => editor.setTextOverride('title', v)} isEditing={isEditing} as="h2" className="rocket-poster-title" />
        </div>

        {/* Main Section */}
        <div className="rocket-poster-main">
          {/* Giovanni & Shadow Boss Showcase */}
          <div className="rocket-poke-card">
            <div className="rocket-image-halo"></div>
            <img src="/images/items/shadow-badge.svg" alt="" aria-hidden="true" className="rocket-shadow-corner-svg" />
            <EditableImage 
              src={editor.getImageOverride('bossImg', resolveImage(pokemonImg, event.eventType, mainBoss))}
              alt={mainBoss}
              onChange={(url) => editor.setImageOverride('bossImg', url)}
              isEditing={isEditing}
              className="rocket-poke-img"
              onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mainBoss)}
              pokemonName={mainBoss}
            />
            <EditableText value={editor.getTextOverride('bossName', getPokemonName(mainBoss, lang))} onChange={(v) => editor.setTextOverride('bossName', v)} isEditing={isEditing} as="h3" className="rocket-poke-name" />

            <div className="rocket-shadow-chip">
              <img src="/images/items/shadow-badge.svg" alt="" aria-hidden="true" className="rocket-chip-svg" />
              <EditableText value={editor.getTextOverride('shadowChip', copy.shadowChip)} onChange={(v) => editor.setTextOverride('shadowChip', v)} isEditing={isEditing} />
            </div>
          </div>

          {/* Frustration TM Highlight Box */}
          <div className="rocket-tm-box">
            <div className="rocket-tm-header">
              <AlertTriangle size={15} />
              <EditableText 
                value={editor.getTextOverride('tmHeader', copy.tmHeader)} 
                onChange={(v) => editor.setTextOverride('tmHeader', v)} 
                isEditing={isEditing} 
              />
            </div>

            <div className="rocket-tm-content">
              <div className="rocket-tm-title-row">
                <img src="/images/items/charged-tm.svg" alt="" aria-hidden="true" className="rocket-tm-svg" />
                <EditableText 
                  value={editor.getTextOverride('tmTitle', copy.tmTitle)} 
                  onChange={(v) => editor.setTextOverride('tmTitle', v)} 
                  isEditing={isEditing} 
                  as="div" 
                  className="rocket-tm-title" 
                />
              </div>
              <EditableText 
                value={editor.getTextOverride('tmDesc', copy.tmDesc)} 
                onChange={(v) => editor.setTextOverride('tmDesc', v)} 
                isEditing={isEditing} 
                as="div" 
                className="rocket-tm-desc" 
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="rocket-poster-footer">
          <div className="rocket-footer-left">
            <ShieldCheck size={16} className="rocket-shield-icon" />
            <EditableText value={editor.getTextOverride('footerBrand', 'pogoevents.app')} onChange={(v) => editor.setTextOverride('footerBrand', v)} isEditing={isEditing} />
          </div>
          <EditableText value={editor.getTextOverride('footerRight', 'Pokémon GO Event Tracker')} onChange={(v) => editor.setTextOverride('footerRight', v)} isEditing={isEditing} as="span" className="rocket-footer-right" />
        </div>
      </div>

      <div className="rocket-infographic-actions" style={{ marginTop: '12px' }}>
        <button 
          className={`rocket-download-btn ${exportSuccess ? 'success' : ''}`}
          onClick={handleDownload}
          disabled={isExporting}
        >
          {exportSuccess ? (
            <>
              <Check size={18} />
              {copy.saved}
            </>
          ) : isExporting ? (
            <>
              <div className="btn-spinner"></div>
              {copy.generating}
            </>
          ) : (
            <>
              <Download size={18} />
              {copy.download}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
