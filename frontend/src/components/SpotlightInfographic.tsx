import React from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Zap, Check, ShieldCheck, Star } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonImage } from '../data/specialEvents';
import { getPokemonName } from '../utils/pokemonTranslator';
import { joinLocalizedPokemonNames, splitMultiPokemonNames } from '../utils/multiPokemonUtils';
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
  specialDetails?: any;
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

export const SpotlightInfographic: React.FC<SpotlightInfographicProps> = ({ event, lang = 'en', specialDetails, isAdmin = false }) => {
  const editor = useInfographicEditor(event.eventID, 'spotlight');
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const isEditing = isAdmin && editor.isEditing;
  const copy = SPOTLIGHT_COPY[lang] || SPOTLIGHT_COPY.en;

  const spotlightData = event.extraData?.spotlight;
  const cleanedName = event.name.replace(/spotlight\s*hour/gi, '').trim();
  const defaultShiny = spotlightData?.canBeShiny ?? true;

  // Build deduplicated list of 1–3 featured Spotlight Pokémon (supports Plusle & Minun, 3-mon spotlights, per-Pokémon Shiny)
  const spotlightItems: Array<{ name: string; image: string; canBeShiny: boolean }> = [];
  const seenSpotlight = new Set<string>();
  const pushSpotlightMon = (rawName: string, image?: string, monShiny?: boolean) => {
    const parts = splitMultiPokemonNames(rawName);
    const targets = parts.length > 0 ? parts : rawName.trim() ? [rawName.trim()] : [];
    for (const part of targets) {
      const key = part.toLowerCase();
      if (!key || seenSpotlight.has(key) || spotlightItems.length >= 3) continue;
      seenSpotlight.add(key);
      spotlightItems.push({
        name: part,
        image: parts.length === 1 && image ? image : getPokemonImage(part),
        canBeShiny: typeof monShiny === 'boolean' ? monShiny : defaultShiny,
      });
    }
  };

  if (Array.isArray(spotlightData?.list) && spotlightData.list.length > 0) {
    spotlightData.list.forEach((item) => pushSpotlightMon(item.name, item.image, item.canBeShiny));
  }
  if (spotlightItems.length === 0 && Array.isArray(specialDetails?.spawns) && specialDetails.spawns.length > 0) {
    specialDetails.spawns.forEach((s: any) =>
      pushSpotlightMon(s.name, s.image, typeof s.isShinyAvailable === 'boolean' ? s.isShinyAvailable : defaultShiny)
    );
  }
  if (spotlightItems.length === 0 && spotlightData?.name) {
    pushSpotlightMon(spotlightData.name, spotlightData.image, defaultShiny);
  }
  if (spotlightItems.length === 0 && Array.isArray(event.extraData?.summaryPreview?.featuredPokemon)) {
    event.extraData.summaryPreview.featuredPokemon.forEach((p) =>
      pushSpotlightMon(p.name, p.image, p.isShinyAvailable ?? defaultShiny)
    );
  }
  if (spotlightItems.length === 0) {
    pushSpotlightMon(cleanedName || copy.fallbackName, undefined, defaultShiny);
  }

  const isMultiSpotlight = spotlightItems.length > 1;
  const pokeName = spotlightItems.map((p) => p.name).join(' & ');
  const localizedTitle = joinLocalizedPokemonNames(
    spotlightItems.map((p) => getPokemonName(p.name, lang)),
    lang
  );
  const primaryMon = spotlightItems[0];
  const pokemonImg = primaryMon?.image || getPokemonImage(pokeName);
  const canBeShiny = spotlightItems.some((p) => p.canBeShiny);
  const allShiny = spotlightItems.every((p) => p.canBeShiny);
  const shinyEligibleNames = spotlightItems.filter((p) => p.canBeShiny).map((p) => getPokemonName(p.name, lang));
  const rawBonus = spotlightData?.bonus || event.localizedBonuses?.en?.[0] || '';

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

  // Dynamic Pokemon Element Type & Thematic Background Theming (combine types across all featured Spotlight Pokémon)
  const types = Array.from(
    new Set(spotlightItems.flatMap((p) => getPokemonTypesByName(p.name)))
  );
  const typeStyle = getTypeBackgroundStyle(types.length > 0 ? types : ['Normal']);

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
          <EditableText value={editor.getTextOverride('title', localizedTitle)} onChange={(v) => editor.setTextOverride('title', v)} isEditing={isEditing} as="h2" className={`spotlight-poster-title${isMultiSpotlight ? ' is-multi' : ''}`} />
        </div>

        {/* Main Section */}
        <div className="spotlight-poster-main">
          {/* 1. Featured Pokemon Showcase (Single giant pair OR compact 2–3 Pokémon rows) */}
          <div className={`spotlight-poke-showcase${isMultiSpotlight ? ` is-multi count-${spotlightItems.length}` : ''}`}>
            {isMultiSpotlight ? (
              <div className={`spotlight-multi-list count-${spotlightItems.length}`}>
                {spotlightItems.map((mon, idx) => (
                  <div key={`${mon.name}-${idx}`} className="spotlight-multi-row">
                    <div className="spotlight-multi-name">
                      <EditableText
                        value={editor.getTextOverride(`monName_${idx}`, getPokemonName(mon.name, lang))}
                        onChange={(v) => editor.setTextOverride(`monName_${idx}`, v)}
                        isEditing={isEditing}
                        as="span"
                      />
                    </div>
                    <div className="spotlight-multi-sprites">
                      <div className="spotlight-multi-sprite-cell">
                        <EditableImage
                          src={editor.getImageOverride(`normalSprite_${idx}`, resolveImage(mon.image, event.eventType, mon.name, false))}
                          alt={mon.name}
                          onChange={(url) => editor.setImageOverride(`normalSprite_${idx}`, url)}
                          isEditing={isEditing}
                          className="spotlight-multi-sprite"
                          onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mon.name, false)}
                          pokemonName={mon.name}
                        />
                        <span className="sprite-tag">{copy.normalTag}</span>
                      </div>
                      {mon.canBeShiny ? (
                        <div className="spotlight-multi-sprite-cell">
                          <EditableImage
                            src={editor.getImageOverride(`shinySprite_${idx}`, resolveImage(mon.image, event.eventType, mon.name, true))}
                            alt={`${mon.name} Shiny`}
                            onChange={(url) => editor.setImageOverride(`shinySprite_${idx}`, url)}
                            isEditing={isEditing}
                            className="spotlight-multi-sprite shiny-glow"
                            onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mon.name, true)}
                            pokemonName={mon.name}
                          />
                          <span className="sprite-tag shiny">{copy.shinyTag}</span>
                        </div>
                      ) : (
                        <div className="spotlight-multi-no-shiny">🚫</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="spotlight-sprites-pair">
                <div className="spotlight-sprite-box">
                  <EditableImage 
                    src={editor.getImageOverride('normalSprite', resolveImage(pokemonImg, event.eventType, primaryMon.name, false))}
                    alt={primaryMon.name}
                    onChange={(url) => editor.setImageOverride('normalSprite', url)}
                    isEditing={isEditing}
                    className="spotlight-poke-sprite"
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, primaryMon.name, false)}
                    pokemonName={primaryMon.name}
                  />
                  <EditableText value={editor.getTextOverride('normalTag', copy.normalTag)} onChange={(v) => editor.setTextOverride('normalTag', v)} isEditing={isEditing} as="span" className="sprite-tag" />
                </div>
                {canBeShiny && (
                  <div className="spotlight-sprite-box">
                    <EditableImage
                      src={editor.getImageOverride('shinySprite', resolveImage(pokemonImg, event.eventType, primaryMon.name, true))}
                      alt={`${primaryMon.name} Shiny`}
                      onChange={(url) => editor.setImageOverride('shinySprite', url)}
                      isEditing={isEditing}
                      className="spotlight-poke-sprite shiny-glow"
                      onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, primaryMon.name, true)}
                      pokemonName={primaryMon.name}
                    />
                    <EditableText value={editor.getTextOverride('shinyTag', copy.shinyTag)} onChange={(v) => editor.setTextOverride('shinyTag', v)} isEditing={isEditing} as="span" className="sprite-tag shiny" />
                  </div>
                )}
              </div>
            )}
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
              value={editor.getTextOverride(
                'shinyRate',
                !canBeShiny
                  ? copy.shinyUnavailable
                  : isMultiSpotlight && !allShiny
                    ? `✨ ${joinLocalizedPokemonNames(shinyEligibleNames, lang)}: ~1/500`
                    : copy.shinyAvailable
              )} 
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
