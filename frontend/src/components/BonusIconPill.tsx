'use client';

import React from 'react';
import type { Language } from '../data/translations';
import type { BonusCategory } from '../types';
import { getLocalizedText } from './EventCard';
import { inferBonusVisual, TIER_BADGE_LABELS } from '../utils/infographicLabels';
import './BonusIconPill.css';

export interface BonusLikeItem {
  text?: any;
  shortLabel?: Partial<Record<Language, string>> | string;
  valueBadge?: string;
  iconAsset?: string;
  icon?: string;
  category?: BonusCategory | string;
  tier?: 'free' | 'ticket' | 'deluxe';
}

export interface BonusIconPillProps {
  bonus: BonusLikeItem | string;
  lang: Language;
  compact?: boolean;
  theme?: 'poster' | 'web';
  tierOverride?: 'free' | 'ticket' | 'deluxe';
  showTier?: boolean;
  className?: string;
}

export const BonusIconPill: React.FC<BonusIconPillProps> = ({
  bonus,
  lang,
  compact = false,
  theme = 'poster',
  tierOverride,
  showTier = true,
  className = '',
}) => {
  const isObj = typeof bonus === 'object' && bonus !== null;
  const fullText = isObj
    ? getLocalizedText(bonus.text, lang) || getLocalizedText(bonus.shortLabel, lang) || ''
    : String(bonus || '');

  const explicitShort = isObj && bonus.shortLabel ? getLocalizedText(bonus.shortLabel, lang) : '';
  const explicitBadge = isObj ? bonus.valueBadge : undefined;
  const explicitIcon = isObj && bonus.iconAsset && bonus.iconAsset.startsWith('/') ? bonus.iconAsset : undefined;
  const tier = tierOverride || (isObj ? bonus.tier : undefined);

  const inferred = inferBonusVisual(
    fullText || explicitShort,
    lang,
    isObj ? (bonus.category as BonusCategory | undefined) : undefined
  );

  const iconAsset = explicitIcon || inferred.iconAsset;
  const valueBadge = explicitBadge || inferred.valueBadge;
  const label = explicitShort || inferred.shortLabel || fullText;

  if (!label && !valueBadge) return null;

  const shouldRenderTier = showTier && tier && (tier === 'ticket' || tier === 'deluxe' || !compact);
  const tierLabel = tier ? TIER_BADGE_LABELS[tier]?.[lang] || tier.toUpperCase() : null;

  return (
    <div
      className={`bip-pill bip-theme-${theme} ${compact ? 'bip-compact' : ''} ${tier ? `bip-tier-${tier}` : ''} ${className}`}
      title={fullText || label}
    >
      <img src={iconAsset} alt="" aria-hidden="true" className="bip-icon-svg" />

      <div className="bip-body">
        <div className="bip-main-line">
          {valueBadge && <span className="bip-value-badge">{valueBadge}</span>}
          <span className="bip-label">{label}</span>
        </div>
      </div>

      {shouldRenderTier && tierLabel && (
        <span className={`bip-tier-tag tag-${tier}`}>{tierLabel}</span>
      )}
    </div>
  );
};
