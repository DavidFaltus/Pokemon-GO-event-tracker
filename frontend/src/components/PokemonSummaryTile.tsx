'use client';

import React from 'react';
import type { Language } from '../data/translations';
import type {
  PokemonFormBadge,
  PokemonStatSnapshot,
  PriorityTargetReasonTag,
  PriorityTargetSource,
} from '../types';
import { getPokemonName } from '../utils/pokemonTranslator';
import {
  SHADOW_ICON_URL,
  MEGA_ICON_URL,
  PRIMAL_ICON_URL,
} from '../utils/imageResolver';
import {
  FORM_BADGE_LABELS,
  POSTER_SECTION_LABELS,
  REASON_TAG_LABELS,
} from '../utils/infographicLabels';
import {
  getLocalizedCostumeBadge,
  resolveCostumeVisual,
} from '../utils/costumeVisualResolver';
import { PokemonCostumeArtwork } from './PokemonCostumeArtwork';
import { TypeIcon } from './icons/TypeIcons';
import './PokemonSummaryTile.css';

export interface PokemonSummaryTileProps {
  name: string;
  image?: string;
  isShinyAvailable?: boolean;
  meta?: PokemonStatSnapshot;
  reasonTag?: PriorityTargetReasonTag;
  source?: PriorityTargetSource;
  tierBadge?: string;
  cpContext?: 'raid' | 'egg' | 'research' | 'wild';
  variant?: 'hero' | 'spotlight' | 'medium' | 'compact';
  theme?: 'poster' | 'web';
  lang: Language;
  className?: string;
}

const FORM_SVG_MAP: Partial<Record<PokemonFormBadge, string>> = {
  shadow: SHADOW_ICON_URL,
  mega: MEGA_ICON_URL,
  primal: PRIMAL_ICON_URL,
};

function formatContextHundoCp(
  meta: PokemonStatSnapshot | undefined,
  cpContext: 'raid' | 'egg' | 'research' | 'wild' | undefined,
  source: PriorityTargetSource | undefined
): string | null {
  const cp = meta?.hundoCp;
  if (!cp) return null;
  const ctx =
    cpContext ||
    (source === 'raid'
      ? 'raid'
      : source === 'egg'
        ? 'egg'
        : source === 'research' || source === 'go-pass'
          ? 'research'
          : 'wild');

  if (ctx === 'raid') {
    if (cp.l20 && cp.l25) return `${cp.l20}/${cp.l25}`;
    if (cp.l20) return `L20 ${cp.l20}`;
  }
  if (ctx === 'egg' && cp.l20) {
    return `L20 ${cp.l20}`;
  }
  if (ctx === 'research' && cp.l15) {
    return `L15 ${cp.l15}`;
  }
  if (cp.l20 && cp.l25) return `${cp.l20}/${cp.l25}`;
  if (cp.l15) return `L15 ${cp.l15}`;
  if (cp.l50) return `L50 ${cp.l50}`;
  return null;
}

export const PokemonSummaryTile: React.FC<PokemonSummaryTileProps> = ({
  name,
  image,
  isShinyAvailable,
  meta,
  reasonTag,
  source,
  tierBadge,
  cpContext,
  variant = 'compact',
  theme = 'poster',
  lang,
  className = '',
}) => {
  const labels = POSTER_SECTION_LABELS[lang] || POSTER_SECTION_LABELS.en;
  const localizedName = getPokemonName(name, lang) || name;
  const isDebut = Boolean(
    meta?.isDebut || meta?.isShinyDebut || reasonTag === 'debut' || reasonTag === 'shiny-debut'
  );
  const showShiny = Boolean(isShinyAvailable || meta?.isShinyDebut);

  const costumeVisual = resolveCostumeVisual({
    pokemonName: name,
    costumeLabel: meta?.costumeLabel,
    forceCostume: meta?.formBadge === 'costume',
  });

  const formBadge: PokemonFormBadge | undefined =
    meta?.formBadge || (costumeVisual ? 'costume' : undefined);
  const formSvg = formBadge ? FORM_SVG_MAP[formBadge] : undefined;
  const specificCostumeBadge =
    formBadge === 'costume'
      ? getLocalizedCostumeBadge(costumeVisual, lang, 'short')
      : null;
  const formText = formBadge
    ? specificCostumeBadge || FORM_BADGE_LABELS[formBadge]?.[lang] || formBadge.toUpperCase()
    : null;
  const costumeTooltip =
    costumeVisual?.localizedLabel[lang] || costumeVisual?.localizedLabel.en || undefined;

  const types = Array.isArray(meta?.types) ? meta.types.slice(0, 2) : [];

  // Build up to 2–3 high-signal stat pills (strict badge cap)
  const statPills: Array<{ key: string; label: string; tone: 'pve' | 'pvp' | 'reason' | 'tier-s' }> = [];

  if (meta?.pve && (meta.pve.tier === 'S' || meta.pve.tier === 'A' || meta.pve.typeRank <= 15)) {
    const pveLabel =
      meta.pve.typeRank && meta.pve.typeRank <= 15
        ? `#${meta.pve.typeRank} ${meta.pve.type}`
        : `${meta.pve.tier}-PvE`;
    statPills.push({
      key: 'pve',
      label: pveLabel,
      tone: meta.pve.tier === 'S' ? 'tier-s' : 'pve',
    });
  }

  if (meta?.pvp && meta.pvp.rank <= 60) {
    statPills.push({
      key: 'pvp',
      label: `${meta.pvp.league} #${meta.pvp.rank}`,
      tone: 'pvp',
    });
  }

  const isLargeVariant = variant === 'hero' || variant === 'spotlight' || variant === 'medium';
  const maxPills = variant === 'hero' ? 3 : variant === 'spotlight' || variant === 'medium' ? 2 : 1;
  if (reasonTag && statPills.length < maxPills) {
    const isRedundant =
      (reasonTag === 'pve-top' && statPills.some((p) => p.key === 'pve')) ||
      (reasonTag === 'pvp-top' && statPills.some((p) => p.key === 'pvp'));
    if (!isRedundant) {
      statPills.push({
        key: 'reason',
        label: REASON_TAG_LABELS[reasonTag]?.[lang] || reasonTag,
        tone: reasonTag === 'shiny-debut' || reasonTag === 'legacy-move' ? 'tier-s' : 'reason',
      });
    }
  }

  const visiblePills = statPills.slice(0, maxPills);
  const hundoCpStr = formatContextHundoCp(meta, cpContext, source);
  const evolvedTarget = meta?.pvp?.evolvedFrom || meta?.pve?.evolvedFrom;

  return (
    <div
      className={`pst-tile pst-${variant} pst-theme-${theme} ${isDebut ? 'is-debut' : ''} ${className}`}
      title={localizedName}
    >
      {/* Top-Left Corner: Form SVG / Text Chip or Tier Badge */}
      {(formSvg || formText || tierBadge) && (
        <div className="pst-corner-tl">
          {formSvg ? (
            <img src={formSvg} alt={formText || 'Form'} className="pst-form-svg" />
          ) : formText ? (
            <span
              className={`pst-form-chip form-${formBadge}`}
              title={formBadge === 'costume' ? costumeTooltip : undefined}
            >
              {formText}
            </span>
          ) : tierBadge ? (
            <span className="pst-tier-chip">{tierBadge}</span>
          ) : null}
        </div>
      )}

      {/* Top-Right Corner: Shiny Sparkle & Debut NEW Badge */}
      {(showShiny || isDebut) && (
        <div className="pst-corner-tr">
          {isDebut && <span className="pst-new-pill">{labels.newBadge}</span>}
          {showShiny && (
            <img
              src="/images/items/shiny-sparkle.svg"
              alt="Shiny"
              className="pst-shiny-svg"
            />
          )}
        </div>
      )}

      {/* Sprite Artwork (3-tier cascade: Custom upload -> PokeAPI costume -> Base + SVG overlay) */}
      <div className="pst-art-wrap">
        <PokemonCostumeArtwork
          name={name}
          image={image}
          dexId={meta?.dexId}
          costumeLabel={meta?.costumeLabel}
          isCostume={meta?.formBadge === 'costume'}
          eventType={source === 'raid' ? 'raid' : 'event'}
          alt={localizedName}
          imgClassName="pst-art-img"
          size={variant === 'hero' ? 'lg' : variant === 'medium' || variant === 'spotlight' ? 'md' : 'sm'}
          theme={theme}
          lang={lang}
        />
      </div>

      {/* Name + Inline Type Icons */}
      <div className="pst-identity">
        <span className="pst-name">{localizedName}</span>
        {types.length > 0 && (
          <span className="pst-types">
            {types.map((tp) => (
              <TypeIcon
                key={tp}
                type={tp}
                size={variant === 'hero' ? 14 : variant === 'medium' || variant === 'spotlight' ? 12 : 10}
              />
            ))}
          </span>
        )}
      </div>

      {/* Stat Strip (PvE / PvP / Reason / Hundo CP) */}
      {(visiblePills.length > 0 || (isLargeVariant && hundoCpStr) || (variant === 'compact' && hundoCpStr && (cpContext === 'raid' || cpContext === 'research'))) && (
        <div className="pst-stats-row">
          {visiblePills.map((pill) => (
            <span key={pill.key} className={`pst-stat-pill tone-${pill.tone}`}>
              {pill.label}
            </span>
          ))}
          {hundoCpStr && (isLargeVariant || cpContext === 'raid' || cpContext === 'research') && (
            <span className="pst-hundo-chip gold-hundo-text" title={labels.hundoLabel}>
              {hundoCpStr}
            </span>
          )}
        </div>
      )}

      {/* Evolution hint on hero/spotlight/medium when meta comes from evolution (e.g. Swinub → Mamoswine) */}
      {isLargeVariant && evolvedTarget && evolvedTarget.toLowerCase() !== name.toLowerCase() && (
        <div className="pst-evo-hint">
          {labels.fromEvoPrefix(getPokemonName(evolvedTarget, lang))}
        </div>
      )}
    </div>
  );
};
