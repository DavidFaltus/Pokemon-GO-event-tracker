import React from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Zap, Check, ShieldCheck, Flame } from 'lucide-react';
import type { EventData } from './EventCard';
import { getLocalizedText } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getSpecialEventDetails, getPokemonImage } from '../data/specialEvents';
import { findPokemonMeta } from '../data/pokemonMeta';
import { getPokemonName } from '../utils/pokemonTranslator';
import { joinLocalizedPokemonNames, splitMultiPokemonNames } from '../utils/multiPokemonUtils';
import { formatEventDateRange } from '../utils/infographicFormatters';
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
          <path d="M9 15L15 9M9.5 9.5H9.51M14.5 14.5H14.51" stroke="#0B254B" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      );
    default:
      return <span>🎁</span>;
  }
};

const CD_LABELS: Record<
  Language,
  {
    featuredPokemon: string;
    featuredFallback: string;
    shinyRate: string;
    specialMoveHeader: string;
    evolveInto: (evo: string) => string;
    specialMoveNote: string;
    normalTag: string;
    shinyTag: string;
    shinyFamilyTitle: string;
    bonusesTitle: string;
    saved: string;
    generating: string;
    download: string;
    bonuses: Array<{ type: string; title: string; subtitle: string; color: string }>;
  }
> = {
  cs: {
    featuredPokemon: 'HLAVNÍ POKÉMON',
    featuredFallback: 'Hlavní Pokémon',
    shinyRate: 'Shiny šance ~1 : 25',
    specialMoveHeader: 'EXKLUZIVNÍ ÚTOK (EVOLUCE)',
    evolveInto: (evo) => `Vyviňte na ${evo}`,
    specialMoveNote: 'Během eventu + 5h po skončení',
    normalTag: 'Běžný',
    shinyTag: '✨ Shiny',
    shinyFamilyTitle: 'SHINY PREVIEW & EVOLUCE',
    bonusesTitle: 'BONUSY EVENTU',
    saved: 'Uloženo PNG!',
    generating: 'Generuji obrázek (4:5)...',
    download: 'Stáhnout infografiku (4:5)',
    bonuses: [
      { type: 'stardust', title: '3× Stardust', subtitle: 'za chycení Pokémona', color: '#f39c12' },
      { type: 'candy', title: '2× Candy', subtitle: 'za chycení Pokémona', color: '#e67e22' },
      { type: 'xlcandy', title: '2× XL Candy', subtitle: 'šance pro Trénery od Lvl 31+', color: '#9b59b6' },
      { type: 'lure', title: '3h Lure Moduly', subtitle: 'aktivní během eventu', color: '#3498db' },
      { type: 'incense', title: '3h Incense', subtitle: 'aktivní během eventu', color: '#1abc9c' },
      { type: 'photobomb', title: '5× Photobomb', subtitle: 'překvapení z fotky', color: '#e74c3c' },
      { type: 'trade', title: '2× Special Trade', subtitle: '1 dodatečný trade/den', color: '#2ecc71' },
      { type: 'discount', title: '-50% Stardust Trade', subtitle: 'sleva na tradování', color: '#f1c40f' },
    ],
  },
  en: {
    featuredPokemon: 'FEATURED POKÉMON',
    featuredFallback: 'Featured Pokémon',
    shinyRate: 'Shiny Rate ~1 : 25',
    specialMoveHeader: 'EXCLUSIVE FEATURED MOVE',
    evolveInto: (evo) => `Evolve into ${evo}`,
    specialMoveNote: 'During event + up to 5 hours after',
    normalTag: 'Normal',
    shinyTag: '✨ Shiny',
    shinyFamilyTitle: 'SHINY PREVIEW & EVOLUTIONS',
    bonusesTitle: 'EVENT BONUSES',
    saved: 'Saved PNG!',
    generating: 'Generating Image (4:5)...',
    download: 'Download Infographic (4:5)',
    bonuses: [
      { type: 'stardust', title: '3× Catch Stardust', subtitle: 'per caught Pokémon', color: '#f39c12' },
      { type: 'candy', title: '2× Catch Candy', subtitle: 'per caught Pokémon', color: '#e67e22' },
      { type: 'xlcandy', title: '2× XL Candy Chance', subtitle: 'for Trainers Lvl 31+', color: '#9b59b6' },
      { type: 'lure', title: '3h Lure Modules', subtitle: 'active during event', color: '#3498db' },
      { type: 'incense', title: '3h Incense', subtitle: 'active during event', color: '#1abc9c' },
      { type: 'photobomb', title: '5× Photobombs', subtitle: 'snapshot encounters', color: '#e74c3c' },
      { type: 'trade', title: '2× Special Trades', subtitle: '1 extra trade per day', color: '#2ecc71' },
      { type: 'discount', title: '50% Stardust Discount', subtitle: 'for all trades', color: '#f1c40f' },
    ],
  },
  ja: {
    featuredPokemon: 'ピックアップポケモン',
    featuredFallback: 'ピックアップポケモン',
    shinyRate: '色違い確率 約1/25',
    specialMoveHeader: '特別なわざ（進化で習得）',
    evolveInto: (evo) => `${evo}へ進化で習得`,
    specialMoveNote: 'イベント中＋終了後5時間まで',
    normalTag: '通常',
    shinyTag: '✨ 色違い',
    shinyFamilyTitle: '色違いプレビュー＆進化',
    bonusesTitle: 'イベントボーナス',
    saved: 'PNGを保存しました！',
    generating: '画像を生成中 (4:5)...',
    download: 'インフォグラフィック保存 (4:5)',
    bonuses: [
      { type: 'stardust', title: '捕獲ほしのすな3倍', subtitle: 'ポケモン捕獲時', color: '#f39c12' },
      { type: 'candy', title: '捕獲アメ2倍', subtitle: 'ポケモン捕獲時', color: '#e67e22' },
      { type: 'xlcandy', title: 'アメXL確率2倍', subtitle: 'TL31以上のトレーナー', color: '#9b59b6' },
      { type: 'lure', title: 'ルアー効果3時間', subtitle: 'イベント期間中', color: '#3498db' },
      { type: 'incense', title: 'おこう効果3時間', subtitle: 'イベント期間中', color: '#1abc9c' },
      { type: 'photobomb', title: 'GOスナップ5回', subtitle: '写真サプライズ出現', color: '#e74c3c' },
      { type: 'trade', title: '特別な交換＋1回', subtitle: '1日最大2回まで', color: '#2ecc71' },
      { type: 'discount', title: '交換すな50%OFF', subtitle: 'すべての交換に適用', color: '#f1c40f' },
    ],
  },
  ru: {
    featuredPokemon: 'ГЛАВНЫЙ ПОКЕМОН',
    featuredFallback: 'Главный покемон',
    shinyRate: 'Шанс Shiny ~1 : 25',
    specialMoveHeader: 'ОСОБАЯ АТАКА (ЭВОЛЮЦИЯ)',
    evolveInto: (evo) => `Эволюция в ${evo}`,
    specialMoveNote: 'Во время события + 5 ч после',
    normalTag: 'Обычный',
    shinyTag: '✨ Shiny',
    shinyFamilyTitle: 'SHINY ПРЕВЬЮ И ЭВОЛЮЦИИ',
    bonusesTitle: 'БОНУСЫ СОБЫТИЯ',
    saved: 'PNG сохранён!',
    generating: 'Создание изображения (4:5)...',
    download: 'Скачать инфографику (4:5)',
    bonuses: [
      { type: 'stardust', title: '3× Звёздная пыль', subtitle: 'за поимку покемона', color: '#f39c12' },
      { type: 'candy', title: '2× Конфеты', subtitle: 'за поимку покемона', color: '#e67e22' },
      { type: 'xlcandy', title: '2× Шанс XL Конфет', subtitle: 'для тренеров 31+ ур.', color: '#9b59b6' },
      { type: 'lure', title: '3 ч Приманки', subtitle: 'активны во время события', color: '#3498db' },
      { type: 'incense', title: '3 ч Благовоние', subtitle: 'активно во время события', color: '#1abc9c' },
      { type: 'photobomb', title: '5× Фотобомб', subtitle: 'сюрприз со снимков', color: '#e74c3c' },
      { type: 'trade', title: '2× Особых обмена', subtitle: '+1 обмен в день', color: '#2ecc71' },
      { type: 'discount', title: '-50% пыли на обмен', subtitle: 'скидка на все обмены', color: '#f1c40f' },
    ],
  },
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
  const copy = CD_LABELS[lang] || CD_LABELS.en;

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
  const staticDetails = specialDetails || getSpecialEventDetails(event.eventID, event.name);

  // Extract 1–3 featured Community Day species (supports Dual CDs like Karrablast & Shelmet)
  const featuredSpawns: Array<{ name: string; image: string }> = [];
  const seenCdSpawns = new Set<string>();
  const pushCdSpawn = (rawName?: string, image?: string) => {
    if (!rawName) return;
    const parts = splitMultiPokemonNames(rawName);
    const targets = parts.length > 0 ? parts : [rawName.trim()];
    for (const part of targets) {
      const key = part.toLowerCase();
      if (!key || seenCdSpawns.has(key) || featuredSpawns.length >= 3) continue;
      seenCdSpawns.add(key);
      featuredSpawns.push({
        name: part,
        image: parts.length === 1 && image ? image : getPokemonImage(part),
      });
    }
  };

  if (Array.isArray(cdData?.spawns) && cdData.spawns.length > 0) {
    cdData.spawns.forEach((s) => pushCdSpawn(s.name, s.image));
  }
  if (featuredSpawns.length === 0 && Array.isArray(specialDetails?.spawns) && specialDetails.spawns.length > 0) {
    specialDetails.spawns.forEach((s: any) => pushCdSpawn(s.name, s.image));
  }
  if (featuredSpawns.length === 0 && Array.isArray(event.extraData?.summaryPreview?.featuredPokemon)) {
    event.extraData.summaryPreview.featuredPokemon.forEach((p) => pushCdSpawn(p.name, p.image));
  }
  if (featuredSpawns.length === 0 && featuredPokemon) {
    pushCdSpawn(featuredPokemon);
  }
  if (featuredSpawns.length === 0) {
    featuredSpawns.push({ name: copy.featuredFallback, image: getPokemonImage(copy.featuredFallback) });
  }

  const isMultiCd = featuredSpawns.length > 1;
  const mainPokemonName = featuredSpawns[0].name;
  const localizedFeaturedTitle = joinLocalizedPokemonNames(
    featuredSpawns.map((s) => getPokemonName(s.name, lang)),
    lang
  );
  const meta = findPokemonMeta(mainPokemonName);
  const pokemonImg = featuredSpawns[0].image || getPokemonImage(mainPokemonName);

  // Extract ALL exclusive moves (handles branched evolutions like Charcadet -> Armarouge & Ceruledge AND dual CDs!)
  const liveAttacks: Array<{ pokemonName: string; moveName: string }> = Array.isArray(specialDetails?.featuredAttacks)
    ? specialDetails.featuredAttacks
        .filter((a: any) => a && (a.moveName || a.move))
        .map((a: any) => ({
          pokemonName: String(a.pokemonName || a.pokemon || mainPokemonName).trim(),
          moveName: String(a.moveName || a.move).trim(),
        }))
        .slice(0, 3)
    : [];
  const finalEvolution = liveAttacks[0]?.pokemonName || (meta ? meta.evolution : mainPokemonName);
  const localizedFinalEvo = getPokemonName(finalEvolution, lang);

  let specialMove =
    liveAttacks.length > 0
      ? liveAttacks.map((a) => `${getPokemonName(a.pokemonName, lang)} — ${a.moveName}`).join(' • ')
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

  // Format dates & times cleanly with valid-date guard
  const hasValidDates =
    Boolean(event.start) &&
    Boolean(event.end) &&
    !Number.isNaN(Date.parse(event.start)) &&
    !Number.isNaN(Date.parse(event.end));
  const formattedRange = hasValidDates
    ? formatEventDateRange(event.start, event.end, lang)
    : { dateStr: '', timeStr: '', isMultiDay: false };
  const dateStr = formattedRange.dateStr;
  const timeStr = formattedRange.isMultiDay ? '' : formattedRange.timeStr;

  const bonusItems = copy.bonuses;

  const handleDownload = async () => {
    editor.setIsExporting(true);
    try {
      const slug = mainPokemonName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'poke';
      await exportAsPng(`pogo_cd_${slug}_4x5`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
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

            {(dateStr || timeStr) && (
              <div className="cd-poster-time-pill">
                {dateStr && (
                  <div className="cd-time-item">
                    <Calendar size={13} />
                    <EditableText value={editor.getTextOverride('date', dateStr)} onChange={(v) => editor.setTextOverride('date', v)} isEditing={isEditing} as="span" />
                  </div>
                )}
                {dateStr && timeStr && <div className="cd-time-divider">•</div>}
                {timeStr && (
                  <div className="cd-time-item">
                    <Clock size={13} />
                    <EditableText value={editor.getTextOverride('time', timeStr)} onChange={(v) => editor.setTextOverride('time', v)} isEditing={isEditing} as="span" />
                  </div>
                )}
              </div>
            )}
          </div>

          <EditableText value={editor.getTextOverride('title', eventName)} onChange={(v) => editor.setTextOverride('title', v)} isEditing={isEditing} as="h2" className="cd-poster-title" />
        </div>

        {/* Featured Pokemon Showcase */}
        <div className={`cd-poster-showcase${isMultiCd ? ' is-multi-cd' : ''}`}>
          <div className="cd-showcase-left">
            <EditableText value={editor.getTextOverride('featuredLabel', copy.featuredPokemon)} onChange={(v) => editor.setTextOverride('featuredLabel', v)} isEditing={isEditing} as="div" className="cd-featured-label" />
            <EditableText value={editor.getTextOverride('pokemonTitle', localizedFeaturedTitle)} onChange={(v) => editor.setTextOverride('pokemonTitle', v)} isEditing={isEditing} as="h3" className="cd-pokemon-title" />

            <div className="cd-shiny-rate-chip">
              <Sparkles size={13} />
              <EditableText value={editor.getTextOverride('shinyRate', copy.shinyRate)} onChange={(v) => editor.setTextOverride('shinyRate', v)} isEditing={isEditing} as="span" />
            </div>

            {/* Featured Special Attack(s) */}
            <div className="cd-attack-box">
              <div className="cd-attack-header">
                <Flame size={14} />
                <EditableText value={editor.getTextOverride('specialMoveHeader', copy.specialMoveHeader)} onChange={(v) => editor.setTextOverride('specialMoveHeader', v)} isEditing={isEditing} as="span" />
              </div>
              {liveAttacks.length > 1 ? (
                <div className="cd-attack-multi-list">
                  {liveAttacks.map((att, aIdx) => (
                    <div key={`${att.pokemonName}-${att.moveName}-${aIdx}`} className="cd-attack-name is-multi-item">
                      {getPokemonName(att.pokemonName, lang)} — {att.moveName}
                    </div>
                  ))}
                </div>
              ) : (
                <EditableText value={editor.getTextOverride('specialMoveName', specialMove || copy.evolveInto(localizedFinalEvo))} onChange={(v) => editor.setTextOverride('specialMoveName', v)} isEditing={isEditing} as="div" className="cd-attack-name" />
              )}
              <EditableText value={editor.getTextOverride('specialMoveNote', copy.specialMoveNote)} onChange={(v) => editor.setTextOverride('specialMoveNote', v)} isEditing={isEditing} as="div" className="cd-attack-note" />
            </div>
          </div>

          <div className="cd-showcase-right">
            <div className="cd-image-halo"></div>
            {isMultiCd ? (
              <div className={`cd-multi-sprites-stack count-${featuredSpawns.length}`}>
                {featuredSpawns.map((sp, sIdx) => (
                  <div key={`${sp.name}-${sIdx}`} className="cd-multi-sprite-row">
                    <div className="cd-featured-img-wrapper is-compact">
                      <EditableImage
                        src={editor.getImageOverride(`normalSprite_${sIdx}`, resolveImage(sp.image, event.eventType, sp.name, false))}
                        alt={sp.name}
                        className="cd-featured-img is-compact"
                        onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, sp.name, false)}
                        isEditing={isEditing}
                        onChange={(v) => editor.setImageOverride(`normalSprite_${sIdx}`, v)}
                        pokemonName={sp.name}
                      />
                    </div>
                    <div className="cd-featured-img-wrapper is-compact">
                      <EditableImage
                        src={editor.getImageOverride(`shinySprite_${sIdx}`, resolveImage(sp.image, event.eventType, sp.name, true))}
                        alt={`${sp.name} Shiny`}
                        className="cd-featured-img shiny-sprite is-compact"
                        style={{ filter: 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.65))' }}
                        onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, sp.name, true)}
                        isEditing={isEditing}
                        onChange={(v) => editor.setImageOverride(`shinySprite_${sIdx}`, v)}
                        pokemonName={sp.name}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="cd-sprites-pair-container">
                <div className="cd-featured-img-wrapper">
                  <EditableImage
                    src={editor.getImageOverride('normalSprite', resolveImage(pokemonImg, event.eventType, mainPokemonName, false))}
                    alt={mainPokemonName}
                    className="cd-featured-img"
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mainPokemonName, false)}
                    isEditing={isEditing}
                    onChange={(v) => editor.setImageOverride('normalSprite', v)}
                    pokemonName={mainPokemonName}
                  />
                  <EditableText value={editor.getTextOverride('tagNormal', copy.normalTag)} onChange={(v) => editor.setTextOverride('tagNormal', v)} isEditing={isEditing} as="span" className="cd-sprite-tag normal" />
                </div>
                <div className="cd-featured-img-wrapper">
                  <EditableImage
                    src={editor.getImageOverride('shinySprite', resolveImage(pokemonImg, event.eventType, mainPokemonName, true))}
                    alt={`${mainPokemonName} Shiny`}
                    className="cd-featured-img shiny-sprite"
                    style={{ filter: 'drop-shadow(0 0 12px rgba(251, 191, 36, 0.65))' }}
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, mainPokemonName, true)}
                    isEditing={isEditing}
                    onChange={(v) => editor.setImageOverride('shinySprite', v)}
                    pokemonName={mainPokemonName}
                  />
                  <EditableText value={editor.getTextOverride('tagShiny', copy.shinyTag)} onChange={(v) => editor.setTextOverride('tagShiny', v)} isEditing={isEditing} as="span" className="cd-sprite-tag shiny" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Shiny Evolutionary Family Row */}
        {cdData?.shinies && cdData.shinies.length > 0 && (
          <div className="cd-shiny-family-card">
            <div className="cd-card-section-title">
              <Sparkles size={15} />
              <EditableText value={editor.getTextOverride('shinyFamilyTitle', copy.shinyFamilyTitle)} onChange={(v) => editor.setTextOverride('shinyFamilyTitle', v)} isEditing={isEditing} as="span" />
            </div>
            <div className="cd-shiny-grid">
              {cdData.shinies.slice(0, 4).map((s: any, idx: number) => (
                <div key={`${s.name}-${idx}`} className="cd-shiny-item">
                  <div className="cd-shiny-sprite-container">
                    <img src="/images/items/shiny-sparkle.svg" alt="" aria-hidden="true" className="cd-shiny-sparkle-svg" />
                    <EditableImage
                      src={editor.getImageOverride(`shinyFamilySprite_${idx}`, resolveImage(s.image, event.eventType, s.name, true))}
                      alt={`${getPokemonName(s.name, lang)} Shiny`}
                      onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, s.name, true)}
                      isEditing={isEditing}
                      onChange={(v) => editor.setImageOverride(`shinyFamilySprite_${idx}`, v)}
                      pokemonName={s.name}
                    />
                  </div>
                  <EditableText value={editor.getTextOverride(`shinyFamilyName_${idx}`, getPokemonName(s.name, lang))} onChange={(v) => editor.setTextOverride(`shinyFamilyName_${idx}`, v)} isEditing={isEditing} as="span" className="cd-shiny-name" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Event Bonuses Grid */}
        <div className="cd-bonuses-container">
          <div className="cd-card-section-title">
            <Zap size={15} />
            <EditableText value={editor.getTextOverride('bonusesTitle', copy.bonusesTitle)} onChange={(v) => editor.setTextOverride('bonusesTitle', v)} isEditing={isEditing} as="span" />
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
                      <EditableText value={editor.getTextOverride(`bonusTitle_${idx}`, item.title)} onChange={(v) => editor.setTextOverride(`bonusTitle_${idx}`, v)} isEditing={isEditing} as="div" className="cd-bonus-tile-title" />
                      <EditableText value={editor.getTextOverride(`bonusSubtitle_${idx}`, item.subtitle)} onChange={(v) => editor.setTextOverride(`bonusSubtitle_${idx}`, v)} isEditing={isEditing} as="div" className="cd-bonus-tile-subtitle" />
                    </div>
                  </div>
                ))}
          </div>
        </div>

        {/* Poster Footer Branding */}
        <div className="cd-poster-footer">
          <div className="cd-footer-left">
            <ShieldCheck size={16} className="cd-shield-icon" />
            <EditableText value={editor.getTextOverride('footerBrand', 'pogoevents.app')} onChange={(v) => editor.setTextOverride('footerBrand', v)} isEditing={isEditing} as="span" />
          </div>
          <div className="cd-footer-right">
            <EditableText value={editor.getTextOverride('footerRight', 'Pokémon GO Event Tracker')} onChange={(v) => editor.setTextOverride('footerRight', v)} isEditing={isEditing} as="span" />
          </div>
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
