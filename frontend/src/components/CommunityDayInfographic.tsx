import React, { useRef, useState } from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Zap, Check, ShieldCheck, Flame } from 'lucide-react';
import type { EventData } from './EventCard';
import { getLocalizedText } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getSpecialEventDetails, getPokemonImage } from '../data/specialEvents';
import { findPokemonMeta } from '../data/pokemonMeta';
import { getPokemonName } from '../utils/pokemonTranslator';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import { BonusIconPill } from './BonusIconPill';
import './CommunityDayInfographic.css';

interface CommunityDayInfographicProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  specialDetails?: any;
  isAdmin?: boolean;
}

const MONTH_NAME_RE = /^(january|february|march|april|may|june|july|august|september|october|november|december|save the date|community|classic|20\d{2})$/i;

// Vector SVG Pokémon GO Bonus Icons
const BonusIcon: React.FC<{ type: string; color: string }> = ({ type, color }) => {
  switch (type) {
    case 'stardust':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path d="M12 2L14.4 8.6L21 9.6L16.2 14.3L17.3 21L12 17.8L6.7 21L7.8 14.3L3 9.6L9.6 8.6L12 2Z" fill="#f39c12" stroke="#f1c40f" strokeWidth="1"/>
          <circle cx="6" cy="5" r="1.5" fill="#f1c40f" />
          <circle cx="18" cy="5" r="1.5" fill="#f1c40f" />
          <circle cx="19" cy="18" r="1" fill="#f1c40f" />
        </svg>
      );
    case 'candy':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <circle cx="12" cy="12" r="7" fill="#e67e22" stroke="#d35400" strokeWidth="1.5" />
          <path d="M12 5C8.1 5 5 8.1 5 12" stroke="#f39c12" strokeWidth="1.5" strokeLinecap="round"/>
          <path d="M4 4L7 7M20 20L17 17M20 4L17 7M4 20L7 17" stroke="#e67e22" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      );
    case 'xlcandy':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path d="M12 2L16 6L12 10L8 6L12 2Z" fill="#9b59b6" />
          <circle cx="12" cy="14" r="6" fill="#8e44ad" stroke="#9b59b6" strokeWidth="1.5"/>
          <path d="M12 9C9.2 9 7 11.2 7 14" stroke="#d6a2e8" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      );
    case 'lure':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <rect x="4" y="6" width="16" height="12" rx="3" fill="#3498db" stroke="#2980b9" strokeWidth="1.5"/>
          <path d="M8 10H16M8 14H13" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round"/>
          <circle cx="17" cy="14" r="1.5" fill="#f1c40f"/>
        </svg>
      );
    case 'incense':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <ellipse cx="12" cy="16" rx="8" ry="5" fill="#1abc9c" stroke="#16a085" strokeWidth="1.5"/>
          <ellipse cx="12" cy="14" rx="4" ry="2" fill="#a3e4d7"/>
          <path d="M10 10C10 8 11 7 11 5M14 10C14 8 13 7 13 5" stroke="#1abc9c" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      );
    case 'photobomb':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path d="M4 8C4 6.9 4.9 6 6 6H8L9.5 4H14.5L16 6H18C19.1 6 20 6.9 20 8V17C20 18.1 19.1 19 18 19H6C4.9 19 4 18.1 4 17V8Z" fill="#e74c3c" stroke="#c0392b" strokeWidth="1.5"/>
          <circle cx="12" cy="12.5" r="3.5" fill="#ffffff" stroke="#c0392b" strokeWidth="1.5"/>
          <circle cx="17" cy="9" r="1" fill="#f1c40f"/>
        </svg>
      );
    case 'trade':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path d="M7 10L4 7L7 4M4 7H16C18.2 7 20 8.8 20 11" stroke="#2ecc71" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M17 14L20 17L17 20M20 17H8C5.8 17 4 15.2 4 13" stroke="#2ecc71" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      );
    case 'discount':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path d="M12 2L14.4 8.6L21 9.6L16.2 14.3L17.3 21L12 17.8L6.7 21L7.8 14.3L3 9.6L9.6 8.6L12 2Z" fill="#f1c40f"/>
          <path d="M9 15L15 9M9.5 9.5H9.51M14.5 14.5H14.51" stroke="#0d1117" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      );
    default:
      return <span>🎁</span>;
  }
};

export const CommunityDayInfographic: React.FC<CommunityDayInfographicProps> = ({
  event,
  lang,
  specialDetails,
  isAdmin = false
}) => {
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const editor = useInfographicEditor(event.eventID, 'communityDay');
  const isEditing = isAdmin && editor.isEditing;

  const eventName = event.localizedName?.[lang]?.trim() || event.name;
  const rawEnName = event.name || '';

  let featuredPokemon = '';
  const cdMatch = rawEnName.match(/([A-Za-z-'\s]+?)\s+(?:Community\s+Day|Classic)/i);
  if (cdMatch && !MONTH_NAME_RE.test(cdMatch[1].trim())) {
    featuredPokemon = cdMatch[1].trim();
  } else {
    const cleaned = rawEnName.replace(/community\s*day/gi, '').replace(/classic/gi, '').replace(/\b20\d{2}\b/g, '').trim();
    if (cleaned && !MONTH_NAME_RE.test(cleaned)) {
      featuredPokemon = cleaned;
    }
  }

  const cdData = event.extraData?.communityday;
  const summaryPreviewMon = event.extraData?.summaryPreview?.featuredPokemon?.[0];
  const liveSpawn = specialDetails?.spawns?.[0];
  const staticDetails = specialDetails || getSpecialEventDetails(event.eventID, event.name);

  const mainPokemonName =
    cdData?.spawns?.[0]?.name ||
    liveSpawn?.name ||
    summaryPreviewMon?.name ||
    featuredPokemon ||
    'Featured Pokémon';
  const meta = findPokemonMeta(mainPokemonName);
  const pokemonImg =
    cdData?.spawns?.[0]?.image ||
    liveSpawn?.image ||
    summaryPreviewMon?.image ||
    getPokemonImage(mainPokemonName);
  const liveAttack = specialDetails?.featuredAttacks?.[0];
  const finalEvolution = liveAttack?.pokemonName || (meta ? meta.evolution : mainPokemonName);

  // Extract special move (prefer live specialDetails.featuredAttacks[0])
  let specialMove = liveAttack?.moveName
    ? `${getPokemonName(liveAttack.pokemonName, lang)} — ${liveAttack.moveName}`
    : '';
  if (!specialMove && staticDetails?.bonuses) {
    const moveBonus = staticDetails.bonuses.find((b: any) => b.icon === '⚔️' || b.category === 'move');
    if (moveBonus) {
      const text = getLocalizedText(moveBonus.text, lang);
      const match = text.match(/(?:exkluzivní útok|featured move):\s*([^\.]+)/i) || text.match(/útok:\s*([^\.]+)/i);
      specialMove = match ? match[1].trim() : text;
    }
  }

  const liveBonuses: any[] =
    Array.isArray(specialDetails?.bonuses) && specialDetails.bonuses.length > 0
      ? specialDetails.bonuses
      : [];

  // Format dates & times
  const startDate = new Date(event.start);
  const endDate = new Date(event.end);
  const locale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';

  const dateStr = startDate.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const timeStr = `${startDate.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} - ${endDate.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;

  // Bonuses list with authentic vector icons
  const bonusItems = [
    {
      type: "stardust",
      title: lang === 'cs' ? "3× Stardust" : "3× Catch Stardust",
      subtitle: lang === 'cs' ? "za chycení Pokémona" : "per caught Pokémon",
      color: "#f39c12"
    },
    {
      type: "candy",
      title: lang === 'cs' ? "2× Candy" : "2× Catch Candy",
      subtitle: lang === 'cs' ? "za chycení Pokémona" : "per caught Pokémon",
      color: "#e67e22"
    },
    {
      type: "xlcandy",
      title: lang === 'cs' ? "2× XL Candy" : "2× XL Candy Chance",
      subtitle: lang === 'cs' ? "šance pro Trénery od Lvl 31+" : "for Trainers Lvl 31+",
      color: "#9b59b6"
    },
    {
      type: "lure",
      title: lang === 'cs' ? "3h Lure Moduly" : "3h Lure Modules",
      subtitle: lang === 'cs' ? "aktivní během eventu" : "active during event",
      color: "#3498db"
    },
    {
      type: "incense",
      title: lang === 'cs' ? "3h Incense" : "3h Incense",
      subtitle: lang === 'cs' ? "aktivní během eventu" : "active during event",
      color: "#1abc9c"
    },
    {
      type: "photobomb",
      title: lang === 'cs' ? "5× Photobomb" : "5× Photobombs",
      subtitle: lang === 'cs' ? "překvapení z fotky" : "snapshot encounters",
      color: "#e74c3c"
    },
    {
      type: "trade",
      title: lang === 'cs' ? "2× Special Trade" : "2× Special Trades",
      subtitle: lang === 'cs' ? "1 dodatečný trade/den" : "1 extra trade per day",
      color: "#2ecc71"
    },
    {
      type: "discount",
      title: lang === 'cs' ? "-50% Stardust Trade" : "50% Stardust Discount",
      subtitle: lang === 'cs' ? "sleva na tradování" : "for all trades",
      color: "#f1c40f"
    }
  ];

  // Download handler: Pre-converts all img elements to Base64 to ensure 100% reliable image rendering
  const handleDownload = async () => {
    editor.setIsExporting(true);
    const mPoke = cdData?.spawns?.[0]?.name || "poke";
    await exportAsPng(`pogo_cd_${mPoke.toLowerCase()}_4x5`);
    editor.setIsExporting(false);
  };

  return (
    <div className="cd-infographic-wrapper">
      {/* Main Infographic Poster (Canvas Target) */}
      <div className={`cd-poster-container ${isExporting ? 'is-exporting' : ''}`} ref={posterRef}>
        {isAdmin && (
          <EditToolbar isEditing={editor.isEditing} onToggleEdit={() => editor.setIsEditing(!editor.isEditing)} hasOverrides={editor.hasOverrides} onReset={editor.resetAll} lang={lang} />
        )}
        {/* Background Decorative Glows */}
        <div className="cd-poster-glow-top"></div>
        <div className="cd-poster-glow-bottom"></div>

        {/* Header Section */}
        <div className="cd-poster-header">
          <div className="cd-header-top-row">
            <div className="cd-poster-badge">
              <Sparkles size={13} className="cd-sparkle-icon" />
              <EditableText value={editor.getTextOverride('badge', 'COMMUNITY DAY')} onChange={(v) => editor.setTextOverride('badge', v)} isEditing={isEditing} as="span" />
            </div>
            
            <div className="cd-poster-time-pill">
              <div className="cd-time-item">
                <Calendar size={13} />
                <EditableText value={editor.getTextOverride('date', dateStr)} onChange={(v) => editor.setTextOverride('date', v)} isEditing={editor.isEditing} as="span" />
              </div>
              <div className="cd-time-divider">•</div>
              <div className="cd-time-item">
                <Clock size={13} />
                <EditableText value={editor.getTextOverride('time', timeStr)} onChange={(v) => editor.setTextOverride('time', v)} isEditing={editor.isEditing} as="span" />
              </div>
            </div>
          </div>

          <EditableText value={editor.getTextOverride('title', eventName)} onChange={(v) => editor.setTextOverride('title', v)} isEditing={isEditing} as="h2" className="cd-poster-title" />
        </div>

        {/* Featured Pokemon Showcase */}
        <div className="cd-poster-showcase">
          <div className="cd-showcase-left">
            <EditableText value={editor.getTextOverride('featuredLabel', lang === 'cs' ? 'HLAVNÍ POKÉMON' : 'FEATURED POKÉMON')} onChange={(v) => editor.setTextOverride('featuredLabel', v)} isEditing={editor.isEditing} as="div" className="cd-featured-label" />
            <EditableText value={editor.getTextOverride('pokemonTitle', getPokemonName(mainPokemonName, lang))} onChange={(v) => editor.setTextOverride('pokemonTitle', v)} isEditing={editor.isEditing} as="h3" className="cd-pokemon-title" />
            
            <div className="cd-shiny-rate-chip">
              <Sparkles size={13} />
              <EditableText value={editor.getTextOverride('shinyRate', 'Shiny Rate ~1 : 25')} onChange={(v) => editor.setTextOverride('shinyRate', v)} isEditing={editor.isEditing} as="span" />
            </div>

            {/* Featured Special Attack */}
            <div className="cd-attack-box">
              <div className="cd-attack-header">
                <Flame size={14} />
                <EditableText value={editor.getTextOverride('specialMoveHeader', lang === 'cs' ? 'EXKLUZIVNÍ ÚTOK (EVOLUCE)' : 'EXCLUSIVE FEATURED MOVE')} onChange={(v) => editor.setTextOverride('specialMoveHeader', v)} isEditing={editor.isEditing} as="span" />
              </div>
              <EditableText value={editor.getTextOverride('specialMoveName', specialMove || (lang === 'cs' ? `Vyviňte na ${finalEvolution}` : `Evolve into ${finalEvolution}`))} onChange={(v) => editor.setTextOverride('specialMoveName', v)} isEditing={editor.isEditing} as="div" className="cd-attack-name" />
              <EditableText value={editor.getTextOverride('specialMoveNote', lang === 'cs' ? `Během eventu + 5h po skončení` : `During event + up to 5 hours after`)} onChange={(v) => editor.setTextOverride('specialMoveNote', v)} isEditing={editor.isEditing} as="div" className="cd-attack-note" />
            </div>
          </div>

          <div className="cd-showcase-right">
            <div className="cd-image-halo"></div>
            <div className="cd-sprites-pair-container">
              <div className="cd-featured-img-wrapper">
                <EditableImage
                  src={editor.getImageOverride('normalSprite', resolveImage(pokemonImg, event.eventType, mainPokemonName, false))}
                  alt={mainPokemonName}
                  className="cd-featured-img"
                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mainPokemonName, false)}
                  isEditing={editor.isEditing}
                  onChange={(v) => editor.setImageOverride('normalSprite', v)}
                  pokemonName={mainPokemonName}
                />
                <EditableText value={editor.getTextOverride('tagNormal', 'Normal')} onChange={(v) => editor.setTextOverride('tagNormal', v)} isEditing={editor.isEditing} as="span" className="cd-sprite-tag normal" />
              </div>
              <div className="cd-featured-img-wrapper">
                <EditableImage
                  src={editor.getImageOverride('shinySprite', resolveImage(pokemonImg, event.eventType, mainPokemonName, true))}
                  alt={`${mainPokemonName} Shiny`}
                  className="cd-featured-img shiny-sprite"
                  style={{ filter: 'drop-shadow(0 0 12px rgba(251, 191, 36, 0.65))' }}
                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mainPokemonName, true)}
                  isEditing={editor.isEditing}
                  onChange={(v) => editor.setImageOverride('shinySprite', v)}
                  pokemonName={mainPokemonName}
                />
                <EditableText value={editor.getTextOverride('tagShiny', '✨ Shiny')} onChange={(v) => editor.setTextOverride('tagShiny', v)} isEditing={editor.isEditing} as="span" className="cd-sprite-tag shiny" />
              </div>
            </div>
          </div>
        </div>

        {/* Shiny Evolutionary Family Row */}
        {cdData?.shinies && cdData.shinies.length > 0 && (
          <div className="cd-shiny-family-card">
            <div className="cd-card-section-title">
              <Sparkles size={15} />
              <EditableText value={editor.getTextOverride('shinyFamilyTitle', lang === 'cs' ? 'SHINY PREVIEW & EVOLUCE' : 'SHINY PREVIEW & EVOLUTIONS')} onChange={(v) => editor.setTextOverride('shinyFamilyTitle', v)} isEditing={editor.isEditing} as="span" />
            </div>
            <div className="cd-shiny-grid">
              {cdData.shinies.map((s: any, idx: number) => (
                <div key={s.name} className="cd-shiny-item">
                  <div className="cd-shiny-sprite-container">
                    <div className="cd-shiny-sparkle-overlay">✨</div>
                    <EditableImage
                      src={editor.getImageOverride(`shinyFamilySprite_${idx}`, resolveImage(s.image, event.eventType, s.name))}
                      alt={getPokemonName(s.name, lang)}
                      onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, s.name)}
                      isEditing={editor.isEditing}
                      onChange={(v) => editor.setImageOverride(`shinyFamilySprite_${idx}`, v)}
                      pokemonName={s.name}
                    />
                  </div>
                  <EditableText value={editor.getTextOverride(`shinyFamilyName_${idx}`, getPokemonName(s.name, lang))} onChange={(v) => editor.setTextOverride(`shinyFamilyName_${idx}`, v)} isEditing={editor.isEditing} as="span" className="cd-shiny-name" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Event Bonuses Grid */}
        <div className="cd-bonuses-container">
          <div className="cd-card-section-title">
            <Zap size={15} />
            <EditableText value={editor.getTextOverride('bonusesTitle', lang === 'cs' ? 'BONUSY EVENTU' : 'EVENT BONUSES')} onChange={(v) => editor.setTextOverride('bonusesTitle', v)} isEditing={editor.isEditing} as="span" />
          </div>
          
          <div className="cd-bonuses-grid">
            {liveBonuses.length > 0
              ? liveBonuses.slice(0, 8).map((bonus, idx) => (
                  <BonusIconPill key={idx} bonus={bonus} lang={lang} theme="poster" />
                ))
              : bonusItems.map((item, idx) => (
                  <div key={idx} className="cd-bonus-tile">
                    <div className="cd-bonus-tile-icon" style={{ borderColor: item.color, backgroundColor: `${item.color}15` }}>
                      <BonusIcon type={item.type} color={item.color} />
                    </div>
                    <div className="cd-bonus-tile-info">
                      <EditableText value={editor.getTextOverride(`bonusTitle_${idx}`, item.title)} onChange={(v) => editor.setTextOverride(`bonusTitle_${idx}`, v)} isEditing={editor.isEditing} as="div" className="cd-bonus-tile-title" />
                      <EditableText value={editor.getTextOverride(`bonusSubtitle_${idx}`, item.subtitle)} onChange={(v) => editor.setTextOverride(`bonusSubtitle_${idx}`, v)} isEditing={editor.isEditing} as="div" className="cd-bonus-tile-subtitle" />
                    </div>
                  </div>
                ))}
          </div>
        </div>

        {/* Poster Footer Branding */}
        <div className="cd-poster-footer">
          <div className="cd-footer-left">
            <ShieldCheck size={16} className="cd-shield-icon" />
            <EditableText value={editor.getTextOverride('footerBrand', 'pogoevents.app')} onChange={(v) => editor.setTextOverride('footerBrand', v)} isEditing={editor.isEditing} as="span" />
          </div>
          <div className="cd-footer-right"></div>
        </div>
      </div>

      {/* Action Bar (Below Infographic) */}
      <div className="cd-infographic-actions" style={{ marginTop: '12px' }}>
        <button 
          className={`cd-download-btn ${exportSuccess ? 'success' : ''}`}
          onClick={handleDownload}
          disabled={isExporting}
        >
          {exportSuccess ? (
            <>
              <Check size={18} />
              {lang === 'cs' ? 'Uloženo!' : 'Saved!'}
            </>
          ) : isExporting ? (
            <>
              <div className="btn-spinner"></div>
              {lang === 'cs' ? 'Generuji obrázek...' : 'Generating image...'}
            </>
          ) : (
            <>
              <Download size={18} />
              {lang === 'cs' ? 'Stáhnout Infografiku' : 'Download Infographic'}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
