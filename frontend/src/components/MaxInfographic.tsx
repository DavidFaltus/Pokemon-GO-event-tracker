import React from 'react';
import { useInfographicExport } from '../hooks/useInfographicExport';
import { Download, Sparkles, Clock, Calendar, Zap, Check, ShieldCheck, Activity } from 'lucide-react';
import type { EventData } from './EventCard';
import type { Language } from '../data/translations';
import { resolveImage, handlePokemonImageError, getBasePokemonNames } from '../utils/imageResolver';
import { getPokemonImage } from '../data/specialEvents';
import { getPokemonName } from '../utils/pokemonTranslator';
import {
  joinLocalizedPokemonNames,
  matchesPokemonWordBoundary,
  splitMultiPokemonNames,
} from '../utils/multiPokemonUtils';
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
  specialDetails?: any;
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

export const MaxInfographic: React.FC<MaxInfographicProps> = ({ event, lang = 'en', specialDetails, isAdmin = false }) => {
  const editor = useInfographicEditor(event.eventID, 'max');
  const { posterRef, isExporting, exportSuccess, exportAsPng } = useInfographicExport();
  const isEditing = isAdmin && editor.isEditing;
  const copy = MAX_COPY[lang] || MAX_COPY.en;

  // Extract 1–3 Max Boss entries (prefer extraData.maxbattles -> specialDetails.raids -> raidbattles -> summaryPreview -> word-boundary title match)
  const bossItems: Array<{ name: string; image: string; canBeShiny: boolean; explicitTier?: string }> = [];
  const seenBosses = new Set<string>();
  const pushBoss = (rawName: string, image?: string, shiny?: boolean, explicitTier?: string) => {
    const parts = splitMultiPokemonNames(rawName);
    const targets = parts.length > 0 ? parts : rawName.trim() ? [rawName.trim()] : [];
    for (const part of targets) {
      const key = part.toLowerCase();
      if (!key || seenBosses.has(key) || bossItems.length >= 3) continue;
      seenBosses.add(key);
      bossItems.push({
        name: part,
        image: parts.length === 1 && image ? image : getPokemonImage(part),
        canBeShiny: typeof shiny === 'boolean' ? shiny : true,
        explicitTier,
      });
    }
  };

  if (Array.isArray(event.extraData?.maxbattles?.bosses)) {
    event.extraData.maxbattles.bosses.forEach((b: any) => {
      if (typeof b === 'string') pushBoss(b);
      else if (b?.name) pushBoss(b.name, b.image, b.canBeShiny, b.tier);
    });
  }
  if (bossItems.length === 0 && Array.isArray(specialDetails?.raids)) {
    specialDetails.raids.forEach((g: any) => {
      if (Array.isArray(g?.list)) {
        g.list.forEach((b: any) => {
          if (typeof b === 'string') pushBoss(b, undefined, true, g.tier);
          else if (b?.name) pushBoss(b.name, b.image, b.canBeShiny, b.tier || g.tier);
        });
      }
    });
  }
  if (bossItems.length === 0 && Array.isArray(event.extraData?.raidbattles?.bosses)) {
    event.extraData.raidbattles.bosses.forEach((b: any) => {
      if (typeof b === 'string') pushBoss(b);
      else if (b?.name) pushBoss(b.name, b.image, b.canBeShiny, b.tier);
    });
  }
  if (bossItems.length === 0 && Array.isArray(event.extraData?.summaryPreview?.featuredPokemon)) {
    event.extraData.summaryPreview.featuredPokemon.forEach((p: any) => {
      if (p?.name) {
        const shinyVal =
          typeof p.canBeShiny === 'boolean'
            ? p.canBeShiny
            : typeof p.isShinyAvailable === 'boolean'
              ? p.isShinyAvailable
              : true;
        pushBoss(p.name, p.image, shinyVal);
      }
    });
  }
  if (bossItems.length === 0) {
    const knownNames = [...getBasePokemonNames()].sort((a, b) => b.length - a.length);
    for (const p of knownNames) {
      if (p.length >= 3 && matchesPokemonWordBoundary(event.name, p)) {
        pushBoss(p);
      }
    }
  }
  if (bossItems.length === 0) {
    const fallbackName =
      event.name
        .replace(/during\s+max\s+monday/gi, '')
        .replace(/during/gi, '')
        .replace(/max\s*monday/gi, '')
        .replace(/max\s*battles?/gi, '')
        .replace(/dynamax/gi, '')
        .replace(/gigantamax/gi, '')
        .trim() || copy.fallbackBoss;
    pushBoss(fallbackName);
  }

  const isMultiBoss = bossItems.length > 1;
  const primaryBoss = bossItems[0];
  const bossName = primaryBoss.name;
  const pokemonImg = primaryBoss.image || getPokemonImage(bossName);
  const canBeShiny = bossItems.some((b) => b.canBeShiny);
  const localizedBossTitle = joinLocalizedPokemonNames(
    bossItems.map((b) => getPokemonName(b.name, lang)),
    lang
  );
  const eventNameLower = event.name.toLowerCase();
  const isGigantamax =
    eventNameLower.includes('gigantamax') ||
    event.eventType?.toLowerCase().includes('gigantamax') ||
    bossItems.some((b) => /^(?:gigantamax|g-max)\s+/i.test(b.name));
  const isHighTierMax =
    isGigantamax ||
    eventNameLower.includes('5-star') ||
    eventNameLower.includes('6-star') ||
    eventNameLower.includes('legendary') ||
    eventNameLower.includes('eternatus');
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

  // Per-boss exact Tier MP & XP values inferred from tier + boss species
  const bossMetas = bossItems.map((b) =>
    inferMaxBattleMeta(event.name, {
      isGigantamax: Boolean(isGigantamax || /^(?:gigantamax|g-max)\s+/i.test(b.name)),
      bossName: b.name,
      explicitTier: b.explicitTier,
    })
  );
  const maxMeta = bossMetas[0];
  const minMp = Math.min(...bossMetas.map((m) => m.mpCost));
  const maxMp = Math.max(...bossMetas.map((m) => m.mpCost));
  const minXp = Math.min(...bossMetas.map((m) => m.xpReward));
  const maxXp = Math.max(...bossMetas.map((m) => m.xpReward));
  const hasMixedTiers = minMp !== maxMp || minXp !== maxXp;
  const mpCost = minMp === maxMp ? `${minMp} MP` : `${minMp}–${maxMp} MP`;
  const xpReward =
    minXp === maxXp
      ? `${minXp.toLocaleString('en-US')} XP`
      : `${minXp.toLocaleString('en-US')}–${maxXp.toLocaleString('en-US')} XP`;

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
            value={editor.getTextOverride('title', localizedBossTitle)} 
            onChange={(v) => editor.setTextOverride('title', v)} 
            isEditing={isEditing} 
            as="h2" 
            className={`max-poster-title${isMultiBoss ? ' is-multi' : ''}`} 
          />
        </div>

        {/* Main Section */}
        <div className="max-poster-main">
          {/* 1. Max Boss Showcase (Single giant pair OR compact 2–3 Max Boss rows) */}
          <div className={`max-poke-showcase${isMultiBoss ? ` is-multi count-${bossItems.length}` : ''}`}>
            {isMultiBoss ? (
              <div className={`max-multi-list count-${bossItems.length}`}>
                {bossItems.map((boss, idx) => {
                  const meta = bossMetas[idx];
                  return (
                    <div key={`${boss.name}-${idx}`} className="max-multi-row">
                      <div className="max-multi-name">
                        <span>{getPokemonName(boss.name, lang)}</span>
                        {hasMixedTiers && (
                          <span className="max-multi-tier-pill">
                            {meta.tier}★ • {meta.mpCost} MP
                          </span>
                        )}
                      </div>
                      <div className="max-multi-sprites">
                        <div className="max-multi-sprite-cell">
                          <EditableImage
                            src={editor.getImageOverride(`normalSprite_${idx}`, resolveImage(boss.image, event.eventType, boss.name, false))}
                            alt={boss.name}
                            onChange={(url) => editor.setImageOverride(`normalSprite_${idx}`, url)}
                            isEditing={isEditing}
                            className="max-multi-sprite"
                            onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss.name, false)}
                            pokemonName={boss.name}
                          />
                          <span className="sprite-tag">{copy.normalTag}</span>
                        </div>
                        {boss.canBeShiny ? (
                          <div className="max-multi-sprite-cell">
                            <EditableImage
                              src={editor.getImageOverride(`shinySprite_${idx}`, resolveImage(boss.image, event.eventType, boss.name, true))}
                              alt={`${boss.name} Shiny`}
                              onChange={(url) => editor.setImageOverride(`shinySprite_${idx}`, url)}
                              isEditing={isEditing}
                              className="max-multi-sprite shiny-glow"
                              onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, boss.name, true)}
                              pokemonName={boss.name}
                            />
                            <span className="sprite-tag shiny">{copy.shinyTag}</span>
                          </div>
                        ) : (
                          <div className="max-multi-no-shiny">🚫</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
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
            )}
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
