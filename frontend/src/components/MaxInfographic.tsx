import React from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Zap, Check, ShieldCheck, Activity } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError, getBasePokemonNames } from '../utils/imageResolver';
import { getPokemonImage } from '../data/specialEvents';
import { getPokemonName } from '../utils/pokemonTranslator';
import { useInfographicEditor } from '../hooks/useInfographicEditor';
import { formatEventDateRange } from '../utils/infographicFormatters';
import { FORM_BADGE_LABELS } from '../utils/infographicLabels';
import { EditableText, EditableImage, EditToolbar } from './InfographicEditable';
import { inferMaxBattleMeta } from '../utils/raidTierUtils';
import './MaxInfographic.css';

interface MaxInfographicProps {
  event: EventData;
  lang: Language;
  timezone?: string;
  isAdmin?: boolean;
}

const MAX_COPY: Record<
  Language,
  {
    fallbackBoss: string;
    normalTag: string;
    shinyTag: string;
    detailsHeader: string;
    mpCostLabel: string;
    xpRewardLabel: string;
    shinyRateHighTier: string;
    shinyRateStandard: string;
    shinyUnavailable: string;
  }
> = {
  cs: {
    fallbackBoss: 'Max Boss',
    normalTag: 'Běžný',
    shinyTag: '✨ Shiny',
    detailsHeader: 'POWER SPOT & MAX PARTICLES',
    mpCostLabel: 'CENA V MP:',
    xpRewardLabel: 'ODMĚNA XP:',
    shinyRateHighTier: 'ŠANCE NA SHINY: ~1 z 20 (5% šance) ✨',
    shinyRateStandard: 'SHINY: K dispozici při chycení ✨',
    shinyUnavailable: 'SHINY: Není k dispozici 🚫',
  },
  en: {
    fallbackBoss: 'Max Boss',
    normalTag: 'Normal',
    shinyTag: '✨ Shiny',
    detailsHeader: 'POWER SPOT & MAX PARTICLES',
    mpCostLabel: 'MP COST:',
    xpRewardLabel: 'XP REWARD:',
    shinyRateHighTier: 'SHINY RATE: ~1 in 20 (5% Chance) ✨',
    shinyRateStandard: 'SHINY: Available on Encounter ✨',
    shinyUnavailable: 'SHINY RATE: Not Available 🚫',
  },
  ja: {
    fallbackBoss: 'マックスボス',
    normalTag: '通常',
    shinyTag: '✨ 色違い',
    detailsHeader: 'パワースポット＆マックス粒子',
    mpCostLabel: '消費MP：',
    xpRewardLabel: '報酬XP：',
    shinyRateHighTier: '色違い確率：約1/20（5%）✨',
    shinyRateStandard: '色違い：出現あり ✨',
    shinyUnavailable: '色違い：未実装 🚫',
  },
  ru: {
    fallbackBoss: 'Макс-босс',
    normalTag: 'Обычный',
    shinyTag: '✨ Shiny',
    detailsHeader: 'POWER SPOT И MAX PARTICLES',
    mpCostLabel: 'ЦЕНА MP:',
    xpRewardLabel: 'НАГРАДА XP:',
    shinyRateHighTier: 'ШАНС SHINY: ~1 из 20 (5%) ✨',
    shinyRateStandard: 'SHINY: Доступен при поимке ✨',
    shinyUnavailable: 'SHINY: Недоступен 🚫',
  },
};

// Max Particle (MP) Costs & Rewards by Tier (verified against Bulbapedia, Pokémon GO Wiki & Pokébattler):
// Tier 1: 250 MP | 5,000 XP (e.g. Magikarp, Roggenrola, Slowpoke, Mareanie, Trapinch, starters)
// Tier 2: 400 MP | 6,000 XP (e.g. Eevee, Darumaka, Feebas, Machop, Shuckle, Wailmer)
// Tier 3: 400 MP | 7,500 XP (e.g. Beldum, Chansey, Cryogonal, Deino, Falinks, Sableye, Passimian)
// Tier 4: 800 MP | 10,000 XP (e.g. Toxtricity)
// Tier 5 (Legendary Dynamax): 800 MP | 15,000 XP + 15,000 Stardust
// Tier 6 (Gigantamax): 800 MP | 25,000 XP + 25,000 Stardust
// Tier 6 (Eternamax Eternatus): 800 MP | 50,000 XP + 25,000 Stardust
// Note: MP is only consumed upon victory; +2,500 XP & +2 Premier Balls bonus for in-person battles.
export function getMaxBattleMpCost(
  eventName: string,
  isGigantamax: boolean,
  bossName?: string,
  explicitTier?: string
): string {
  const meta = inferMaxBattleMeta(eventName, { isGigantamax, bossName, explicitTier });
  return `${meta.mpCost} MP`;
}

export function getMaxBattleXpReward(
  eventName: string,
  isGigantamax: boolean,
  bossName?: string,
  explicitTier?: string
): string {
  const meta = inferMaxBattleMeta(eventName, { isGigantamax, bossName, explicitTier });
  return `${meta.xpReward.toLocaleString('en-US')} XP`;
}

export const MaxInfographic: React.FC<MaxInfographicProps> = ({ event, lang = 'en', isAdmin = false }) => {
  const editor = useInfographicEditor(event.eventID, 'max');
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const isEditing = isAdmin && editor.isEditing;
  const copy = MAX_COPY[lang] || MAX_COPY.en;

  // Extract Max Boss details (prefer extraData.maxbattles -> raidbattles -> summaryPreview -> Pokédex match -> cleaned title)
  let bossName = '';
  let bossImage = '';
  let canBeShiny = true;

  const firstBoss =
    event.extraData?.maxbattles?.bosses?.[0] || event.extraData?.raidbattles?.bosses?.[0];
  if (firstBoss) {
    if (typeof firstBoss === 'string') {
      bossName = firstBoss;
    } else {
      bossName = firstBoss.name || '';
      bossImage = firstBoss.image || '';
      if (typeof firstBoss.canBeShiny === 'boolean') {
        canBeShiny = firstBoss.canBeShiny;
      }
    }
  }

  const previewMon = event.extraData?.summaryPreview?.featuredPokemon?.[0];
  if (!bossName && previewMon?.name) {
    bossName = previewMon.name;
    bossImage = previewMon.image || '';
    if (typeof (previewMon as any).canBeShiny === 'boolean') {
      canBeShiny = (previewMon as any).canBeShiny;
    } else if (typeof (previewMon as any).isShinyAvailable === 'boolean') {
      canBeShiny = (previewMon as any).isShinyAvailable;
    }
  }

  if (!bossName) {
    const knownNames = getBasePokemonNames();
    const eventNameLower = event.name.toLowerCase();
    for (const p of knownNames) {
      if (eventNameLower.includes(p.toLowerCase())) {
        bossName = p;
        break;
      }
    }
  }

  if (!bossName) {
    bossName = event.name
      .replace(/during\s+max\s+monday/gi, '')
      .replace(/during/gi, '')
      .replace(/max\s*monday/gi, '')
      .replace(/max\s*battles?/gi, '')
      .replace(/dynamax/gi, '')
      .replace(/gigantamax/gi, '')
      .trim() || copy.fallbackBoss;
  }

  const pokemonImg = bossImage || getPokemonImage(bossName);
  const eventNameLower = event.name.toLowerCase();
  const isGigantamax = eventNameLower.includes('gigantamax') || event.eventType?.toLowerCase().includes('gigantamax');
  const isHighTierMax = isGigantamax || eventNameLower.includes('5-star') || eventNameLower.includes('6-star') || eventNameLower.includes('legendary') || eventNameLower.includes('eternatus');
  const formBadgeText = isGigantamax
    ? FORM_BADGE_LABELS.gigantamax[lang]
    : FORM_BADGE_LABELS.dynamax[lang];

  // Format dates & times cleanly with valid-date guard
  const hasValidDates =
    Boolean(event.start) &&
    Boolean(event.end) &&
    !Number.isNaN(Date.parse(event.start)) &&
    !Number.isNaN(Date.parse(event.end));
  const { dateStr, timeStr, isMultiDay } = hasValidDates
    ? formatEventDateRange(event.start, event.end, lang)
    : { dateStr: '', timeStr: '', isMultiDay: false };

  // Exact Tier MP & XP values inferred from tier + boss species
  const maxMeta = inferMaxBattleMeta(event.name, { isGigantamax: Boolean(isGigantamax), bossName });
  const mpCost = getMaxBattleMpCost(event.name, Boolean(isGigantamax), bossName);
  const xpReward = getMaxBattleXpReward(event.name, Boolean(isGigantamax), bossName);

  // Download handler
  const handleDownload = async () => {
    editor.setIsExporting(true);
    try {
      const slug = bossName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'maxboss';
      await exportAsPng(`pogo_max_${slug}_4x5`, { lang });
    } finally {
      editor.setIsExporting(false);
    }
  };

  return (
    <div className="max-infographic-wrapper">
      <div className={`max-poster-container ${isExporting ? 'is-exporting' : ''}`} ref={posterRef}>
        {isAdmin && (
          <EditToolbar 
            isEditing={editor.isEditing} 
            onToggleEdit={() => editor.setIsEditing(!editor.isEditing)} 
            hasOverrides={editor.hasOverrides} 
            onReset={editor.resetAll} 
            lang={lang} 
          />
        )}
        <div className="max-poster-glow-top"></div>

        {/* Header */}
        <div className="max-poster-header">
          <div className="max-header-top-row">
            <div className="max-badge-group">
              <div className="max-poster-badge">
                <Activity size={13} className="max-icon-pulse" />
                <EditableText 
                  value={editor.getTextOverride('badgeText', isGigantamax ? 'GIGANTAMAX BATTLE' : event.eventType === 'max-monday' || event.eventType === 'max-mondays' || eventNameLower.includes('monday') ? 'MAX MONDAY' : 'DYNAMAX MAX BATTLE')} 
                  onChange={(v) => editor.setTextOverride('badgeText', v)} 
                  isEditing={isEditing} 
                  as="span" 
                />
              </div>
              <span className={`max-form-pill ${isGigantamax ? 'is-gmax' : 'is-dmax'}`}>
                {formBadgeText}
              </span>
            </div>
            {(dateStr || (!isMultiDay && timeStr)) && (
              <div className="max-poster-time-pill">
                {dateStr && (
                  <div className="max-time-item">
                    <Calendar size={13} />
                    <EditableText 
                      value={editor.getTextOverride('dateStr', dateStr)} 
                      onChange={(v) => editor.setTextOverride('dateStr', v)} 
                      isEditing={isEditing} 
                      as="span" 
                    />
                  </div>
                )}
                {dateStr && !isMultiDay && timeStr && <div className="max-time-divider">•</div>}
                {!isMultiDay && timeStr && (
                  <div className="max-time-item">
                    <Clock size={13} />
                    <EditableText 
                      value={editor.getTextOverride('timeStr', timeStr)} 
                      onChange={(v) => editor.setTextOverride('timeStr', v)} 
                      isEditing={isEditing} 
                      as="span" 
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          <EditableText 
            value={editor.getTextOverride('title', getPokemonName(bossName, lang))} 
            onChange={(v) => editor.setTextOverride('title', v)} 
            isEditing={isEditing} 
            as="h2" 
            className="max-poster-title" 
          />
        </div>

        {/* Main Section */}
        <div className="max-poster-main">
          {/* 1. Max Boss Showcase (Normal & Shiny Sprites Side-by-Side at the top) */}
          <div className="max-poke-showcase">
            <div className="max-sprites-pair">
              <div className="max-sprite-box">
                <EditableImage 
                  src={editor.getImageOverride('normalSprite', resolveImage(pokemonImg, event.eventType, bossName, false))} 
                  alt={bossName} 
                  onChange={(url) => editor.setImageOverride('normalSprite', url)} 
                  isEditing={isEditing} 
                  className="max-poke-sprite"
                  onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, bossName, false)}
                  pokemonName={bossName}
                />
                <EditableText 
                  value={editor.getTextOverride('normalTag', copy.normalTag)} 
                  onChange={(v) => editor.setTextOverride('normalTag', v)} 
                  isEditing={isEditing} 
                  className="sprite-tag" 
                />
              </div>
              {canBeShiny && (
                <div className="max-sprite-box">
                  <EditableImage 
                    src={editor.getImageOverride('shinySprite', resolveImage(pokemonImg, event.eventType, bossName, true))} 
                    alt={`${bossName} Shiny`} 
                    onChange={(url) => editor.setImageOverride('shinySprite', url)} 
                    isEditing={isEditing} 
                    className="max-poke-sprite shiny-glow"
                    onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, bossName, true)}
                    pokemonName={bossName}
                  />
                  <EditableText 
                    value={editor.getTextOverride('shinyTag', copy.shinyTag)} 
                    onChange={(v) => editor.setTextOverride('shinyTag', v)} 
                    isEditing={isEditing} 
                    className="sprite-tag shiny" 
                  />
                </div>
              )}
            </div>
          </div>

          {/* 2. Event Info Box */}
          <div className="max-details-box">
            <div className="max-details-header">
              <Zap size={16} />
              <EditableText 
                value={editor.getTextOverride('detailsHeader', copy.detailsHeader)} 
                onChange={(v) => editor.setTextOverride('detailsHeader', v)} 
                isEditing={isEditing} 
                as="span" 
              />
            </div>

            <div className="max-details-row">
              <div className="max-detail-item">
                <EditableImage
                  src={editor.getImageOverride('mpPackImg', '/images/items/max-particle.svg')}
                  alt="MP Pack"
                  onChange={(url) => editor.setImageOverride('mpPackImg', url)}
                  isEditing={isEditing}
                  className="max-mp-pack-img"
                />
                <div>
                  <EditableText 
                    value={editor.getTextOverride('mpCostLabel', copy.mpCostLabel)} 
                    onChange={(v) => editor.setTextOverride('mpCostLabel', v)} 
                    isEditing={isEditing} 
                    className="max-detail-label" 
                  />
                  <EditableText 
                    value={editor.getTextOverride('mpCostVal', mpCost)} 
                    onChange={(v) => editor.setTextOverride('mpCostVal', v)} 
                    isEditing={isEditing} 
                    className="max-detail-val" 
                  />
                </div>
              </div>

              <div className="max-detail-item highlight">
                <img src="/images/items/xp-badge.svg" alt="" aria-hidden="true" className="max-mp-pack-img" />
                <div>
                  <EditableText 
                    value={editor.getTextOverride('xpRewardLabel', copy.xpRewardLabel)} 
                    onChange={(v) => editor.setTextOverride('xpRewardLabel', v)} 
                    isEditing={isEditing} 
                    className="max-detail-label highlight" 
                  />
                  <EditableText 
                    value={editor.getTextOverride('xpRewardVal', xpReward)} 
                    onChange={(v) => editor.setTextOverride('xpRewardVal', v)} 
                    isEditing={isEditing} 
                    className="max-detail-val highlight" 
                  />
                  {maxMeta.stardustReward && (
                    <div className="max-detail-label" style={{ marginTop: '2px', opacity: 0.9 }}>
                      + {maxMeta.stardustReward.toLocaleString('en-US')} Stardust
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Shiny Rate Card */}
          <div className="max-shiny-rate-card">
            <Sparkles size={15} style={{ color: '#f472b6' }} />
            <EditableText 
              value={editor.getTextOverride(
                'shinyRateText',
                canBeShiny
                  ? isHighTierMax
                    ? copy.shinyRateHighTier
                    : copy.shinyRateStandard
                  : copy.shinyUnavailable
              )} 
              onChange={(v) => editor.setTextOverride('shinyRateText', v)} 
              isEditing={isEditing} 
              as="span" 
            />
          </div>
        </div>

        {/* Footer */}
        <div className="max-poster-footer">
          <div className="max-footer-left">
            <ShieldCheck size={16} className="max-shield-icon" />
            <EditableText 
              value={editor.getTextOverride('footerLeft', 'pogoevents.app')} 
              onChange={(v) => editor.setTextOverride('footerLeft', v)} 
              isEditing={isEditing} 
              as="span" 
            />
          </div>
          <EditableText 
            value={editor.getTextOverride('footerRight', 'Pokémon GO Event Tracker')} 
            onChange={(v) => editor.setTextOverride('footerRight', v)} 
            isEditing={isEditing} 
            as="span" 
          />
        </div>
      </div>

      <div className="max-infographic-actions" style={{ marginTop: '12px' }}>
        <button 
          className={`max-download-btn ${exportSuccess ? 'success' : ''}`}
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
