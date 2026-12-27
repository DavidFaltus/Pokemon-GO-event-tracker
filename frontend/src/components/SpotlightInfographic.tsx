import React from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Zap, Check, ShieldCheck, Star } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonImage } from '../data/specialEvents';
import { getPokemonName } from '../utils/pokemonTranslator';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import { getPokemonTypesByName } from '../utils/pokemonCountersHelper';
import { getTypeBackgroundStyle } from '../utils/typeBackgroundHelper';
import { resolveEventThematicBackground } from '../utils/thematicBackgroundResolver';
import './SpotlightInfographic.css';

interface SpotlightInfographicProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  isAdmin?: boolean;
}

const SPOTLIGHT_COPY: Record<
  Language,
  {
    fallbackName: string;
    normalTag: string;
    shinyTag: string;
    bonusHeader: string;
    bonusDesc: string;
    shinyAvailable: string;
    shinyUnavailable: string;
    bonuses: {
      stardust: string;
      evolveXp: string;
      catchXp: string;
      transferCandy: string;
      catchCandy: string;
      defaultBonus: string;
    };
  }
> = {
  cs: {
    fallbackName: 'Spotlight Pokémon',
    normalTag: 'Běžný',
    shinyTag: '✨ Shiny',
    bonusHeader: 'BONUS AKTIVNÍ HODINY',
    bonusDesc: 'Platí po celou hodinu Spotlight eventu.',
    shinyAvailable: 'ŠANCE NA SHINY: ~1 z 500 (0,2% šance) ✨',
    shinyUnavailable: 'SHINY: Není k dispozici 🚫',
    bonuses: {
      stardust: '2× Stardust za chycení',
      evolveXp: '2× XP za vývoj',
      catchXp: '2× XP za chycení',
      transferCandy: '2× Candy za přenos',
      catchCandy: '2× Candy za chycení',
      defaultBonus: '2× Bonus za chycení',
    },
  },
  en: {
    fallbackName: 'Spotlight Pokémon',
    normalTag: 'Normal',
    shinyTag: '✨ Shiny',
    bonusHeader: 'ACTIVE HOUR BONUS',
    bonusDesc: 'Active throughout the entire 1-hour Spotlight event.',
    shinyAvailable: 'SHINY RATE: ~1 in 500 (0.2% Chance) ✨',
    shinyUnavailable: 'SHINY RATE: Not Available 🚫',
    bonuses: {
      stardust: '2× Catch Stardust',
      evolveXp: '2× Evolve XP',
      catchXp: '2× Catch XP',
      transferCandy: '2× Transfer Candy',
      catchCandy: '2× Catch Candy',
      defaultBonus: '2× Catch Bonus',
    },
  },
  ja: {
    fallbackName: 'スポットライトポケモン',
    normalTag: '通常',
    shinyTag: '✨ 色違い',
    bonusHeader: '開催1時間限定ボーナス',
    bonusDesc: 'スポットライトアワー開催中の1時間適用されます。',
    shinyAvailable: '色違い確率：約1/500（0.2%）✨',
    shinyUnavailable: '色違い：未実装 🚫',
    bonuses: {
      stardust: '捕獲時のほしのすな2倍',
      evolveXp: '進化時のXP 2倍',
      catchXp: '捕獲時のXP 2倍',
      transferCandy: '博士に送るアメ2倍',
      catchCandy: '捕獲時のアメ2倍',
      defaultBonus: '捕獲ボーナス2倍',
    },
  },
  ru: {
    fallbackName: 'Покемон часа',
    normalTag: 'Обычный',
    shinyTag: '✨ Shiny',
    bonusHeader: 'БОНУС АКТИВНОГО ЧАСА',
    bonusDesc: 'Действует на протяжении всего часа события.',
    shinyAvailable: 'ШАНС SHINY: ~1 из 500 (0,2%) ✨',
    shinyUnavailable: 'SHINY: Недоступен 🚫',
    bonuses: {
      stardust: '2× Звёздная пыль за поимку',
      evolveXp: '2× Опыт за эволюцию',
      catchXp: '2× Опыт за поимку',
      transferCandy: '2× Конфеты за передачу',
      catchCandy: '2× Конфеты за поимку',
      defaultBonus: '2× Бонус события',
    },
  },
};

export const SpotlightInfographic: React.FC<SpotlightInfographicProps> = ({ event, lang = 'en', isAdmin = false }) => {
  const editor = useInfographicEditor(event.eventID, 'spotlight');
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const isEditing = isAdmin && editor.isEditing;
  const copy = SPOTLIGHT_COPY[lang] || SPOTLIGHT_COPY.en;

  const spotlightData = event.extraData?.spotlight;
  const cleanedName = event.name.replace(/spotlight\s*hour/gi, '').trim();
  const pokeName = spotlightData?.name || cleanedName || copy.fallbackName;
  const pokemonImg = spotlightData?.image || getPokemonImage(pokeName);
  const canBeShiny = spotlightData?.canBeShiny ?? true;
  const rawBonus = spotlightData?.bonus || '';

  // Format dates & times cleanly with valid-date guard
  const hasValidDates =
    Boolean(event.start) &&
    Boolean(event.end) &&
    !Number.isNaN(Date.parse(event.start)) &&
    !Number.isNaN(Date.parse(event.end));
  const { dateStr, timeStr, isMultiDay } = hasValidDates
    ? formatEventDateRange(event.start, event.end, lang)
    : { dateStr: '', timeStr: '', isMultiDay: false };

  // Translate bonus details across CS, EN, JA, RU with compliant local SVG icons
  const getBonusText = (b: string) => {
    const lower = b.toLowerCase();
    if (lower.includes('stardust')) {
      return {
        title: copy.bonuses.stardust,
        iconUrl: '/images/items/stardust.svg',
        color: '#f39c12'
      };
    }
    if (lower.includes('xp') && lower.includes('evolve')) {
      return {
        title: copy.bonuses.evolveXp,
        iconUrl: '/images/items/evolve-badge.svg',
        color: '#9b59b6'
      };
    }
    if (lower.includes('xp')) {
      return {
        title: copy.bonuses.catchXp,
        iconUrl: '/images/items/xp-badge.svg',
        color: '#3498db'
      };
    }
    if (lower.includes('candy') && lower.includes('transfer')) {
      return {
        title: copy.bonuses.transferCandy,
        iconUrl: '/images/items/rare-candy.svg',
        color: '#e67e22'
      };
    }
    if (lower.includes('candy')) {
      return {
        title: copy.bonuses.catchCandy,
        iconUrl: '/images/items/rare-candy.svg',
        color: '#e67e22'
      };
    }
    return {
      title: b || copy.bonuses.defaultBonus,
      iconUrl: '/images/items/star-piece.svg',
      color: '#f1c40f'
    };
  };

  const bonusInfo = getBonusText(rawBonus);

  // Dynamic Pokemon Element Type & Thematic Background Theming
  const types = getPokemonTypesByName(pokeName);
  const typeStyle = getTypeBackgroundStyle(types);

  const bgOverride = editor.getBackgroundOverride();
  const autoThematicBg = resolveEventThematicBackground(event);
  const activeBgImage = bgOverride === 'none' ? null : (bgOverride || autoThematicBg);

  // Download handler
  const handleDownload = async () => {
    editor.setIsExporting(true);
    try {
      const slug = pokeName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'pokemon';
      await exportAsPng(`pogo_spotlight_${slug}_4x5`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
  };

  return (
    <div className="spotlight-infographic-wrapper">
      <div 
        className={`spotlight-poster-container ${isExporting ? 'is-exporting' : ''}`} 
        ref={posterRef}
        style={{
          background: typeStyle.gradientBackground,
          borderColor: typeStyle.borderColor
        }}
      >
        {activeBgImage && (
          <div 
            className="spotlight-thematic-bg-layer"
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
          className="spotlight-poster-glow-top"
          style={{
            background: `radial-gradient(circle, ${typeStyle.radialGlowColor} 0%, rgba(0, 0, 0, 0) 70%)`
          }}
        />

        {/* Header */}
        <div className="spotlight-poster-header">
          <div className="spotlight-header-top-row">
            <div className="spotlight-poster-badge">
              <Star size={13} className="spotlight-star-icon" fill="currentColor" />
              <EditableText value={editor.getTextOverride('badge', 'SPOTLIGHT HOUR')} onChange={(v) => editor.setTextOverride('badge', v)} isEditing={isEditing} />
            </div>
            {(dateStr || (!isMultiDay && timeStr)) && (
              <div className="spotlight-poster-time-pill">
                {dateStr && (
                  <div className="spotlight-time-item">
                    <Calendar size={13} />
                    <EditableText value={editor.getTextOverride('date', dateStr)} onChange={(v) => editor.setTextOverride('date', v)} isEditing={isEditing} />
                  </div>
                )}
                {dateStr && !isMultiDay && timeStr && <div className="spotlight-time-divider">•</div>}
                {!isMultiDay && timeStr && (
                  <div className="spotlight-time-item">
                    <Clock size={13} />
                    <EditableText value={editor.getTextOverride('time', timeStr)} onChange={(v) => editor.setTextOverride('time', v)} isEditing={isEditing} />
                  </div>
                )}
              </div>
            )}
          </div>
          <EditableText value={editor.getTextOverride('title', getPokemonName(pokeName, lang))} onChange={(v) => editor.setTextOverride('title', v)} isEditing={isEditing} as="h2" className="spotlight-poster-title" />
        </div>

        {/* Main Section */}
        <div className="spotlight-poster-main">
          {/* 1. Featured Pokemon Showcase (Normal & Shiny Sprites Side-by-Side, exact same sizes) */}
          <div className="spotlight-poke-showcase">
            <div className="spotlight-sprites-pair">
              <div className="spotlight-sprite-box">
                <EditableImage 
                  src={editor.getImageOverride('normalSprite', resolveImage(pokemonImg, event.eventType, pokeName, false))}
                  alt={pokeName}
                  onChange={(url) => editor.setImageOverride('normalSprite', url)}
                  isEditing={isEditing}
                  className="spotlight-poke-sprite"
                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, pokeName, false)}
                  pokemonName={pokeName}
                />
                <EditableText value={editor.getTextOverride('normalTag', copy.normalTag)} onChange={(v) => editor.setTextOverride('normalTag', v)} isEditing={isEditing} as="span" className="sprite-tag" />
              </div>
              {canBeShiny && (
                <div className="spotlight-sprite-box">
                  <EditableImage
                    src={editor.getImageOverride('shinySprite', resolveImage(pokemonImg, event.eventType, pokeName, true))}
                    alt={`${pokeName} Shiny`}
                    onChange={(url) => editor.setImageOverride('shinySprite', url)}
                    isEditing={isEditing}
                    className="spotlight-poke-sprite shiny-glow"
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, pokeName, true)}
                    pokemonName={pokeName}
                  />
                  <EditableText value={editor.getTextOverride('shinyTag', copy.shinyTag)} onChange={(v) => editor.setTextOverride('shinyTag', v)} isEditing={isEditing} as="span" className="sprite-tag shiny" />
                </div>
              )}
            </div>
          </div>

          {/* 2. Active Hour Bonus Card */}
          <div className="spotlight-bonus-card" style={{ borderColor: bonusInfo.color }}>
            <div className="spotlight-bonus-header">
              <Zap size={16} style={{ color: bonusInfo.color }} />
              <span>
                <EditableText 
                  value={editor.getTextOverride('bonusHeader', copy.bonusHeader)} 
                  onChange={(v) => editor.setTextOverride('bonusHeader', v)} 
                  isEditing={isEditing} 
                />
              </span>
            </div>
            <div className="spotlight-bonus-val-box" style={{ backgroundColor: `${bonusInfo.color}18` }}>
              <img src={bonusInfo.iconUrl} alt="" aria-hidden="true" className="spotlight-bonus-img" />
              <EditableText value={editor.getTextOverride('bonusTitle', bonusInfo.title)} onChange={(v) => editor.setTextOverride('bonusTitle', v)} isEditing={isEditing} as="div" className="spotlight-bonus-title" style={{ color: bonusInfo.color }} />
            </div>
            <EditableText 
              value={editor.getTextOverride('bonusDesc', copy.bonusDesc)} 
              onChange={(v) => editor.setTextOverride('bonusDesc', v)} 
              isEditing={isEditing} 
              as="div" 
              className="spotlight-bonus-desc" 
            />
          </div>

          {/* 3. Shiny Rate Card */}
          <div className="spotlight-shiny-rate-card">
            <Sparkles size={15} style={{ color: '#fbbf24' }} />
            <EditableText 
              value={editor.getTextOverride('shinyRate', canBeShiny ? copy.shinyAvailable : copy.shinyUnavailable)} 
              onChange={(v) => editor.setTextOverride('shinyRate', v)} 
              isEditing={isEditing} 
              as="span" 
            />
          </div>
        </div>

        {/* Footer */}
        <div className="spotlight-poster-footer">
          <div className="spotlight-footer-left">
            <ShieldCheck size={16} className="spotlight-shield-icon" />
            <EditableText value={editor.getTextOverride('footerBrand', 'pogoevents.app')} onChange={(v) => editor.setTextOverride('footerBrand', v)} isEditing={isEditing} />
          </div>
          <EditableText value={editor.getTextOverride('footerRight', 'Pokémon GO Event Tracker')} onChange={(v) => editor.setTextOverride('footerRight', v)} isEditing={isEditing} />
        </div>
      </div>

      <div className="spotlight-infographic-actions" style={{ marginTop: '12px' }}>
        <button 
          className={`spotlight-download-btn ${exportSuccess ? 'success' : ''}`}
          onClick={handleDownload}
          disabled={isExporting}
        >
          {exportSuccess ? (
            <>
              <Check size={18} />
              {{ cs: 'Uloženo PNG!', en: 'Saved PNG!', ja: 'PNGを保存しました！', ru: 'PNG сохранён!' }[lang] || 'Saved PNG!'}
            </>
          ) : isExporting ? (
            <>
              <div className="btn-spinner"></div>
              {{ cs: 'Generuji obrázek (4:5)...', en: 'Generating Image (4:5)...', ja: '画像を生成中 (4:5)...', ru: 'Создание изображения (4:5)...' }[lang] || 'Generating Image (4:5)...'}
            </>
          ) : (
            <>
              <Download size={18} />
              {{ cs: 'Stáhnout infografiku (4:5)', en: 'Download Infographic (4:5)', ja: 'インフォグラフィック保存 (4:5)', ru: 'Скачать инфографику (4:5)' }[lang] || 'Download Infographic (4:5)'}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
