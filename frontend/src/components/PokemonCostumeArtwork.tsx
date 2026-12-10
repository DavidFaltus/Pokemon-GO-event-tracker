'use client';

import React from 'react';
import type { Language } from '../data/translations';
import {
  getCustomCostumeOverride,
  getOfficialArtworkUrl,
  getPokemonIconUrl,
  handlePokemonImageError,
  hasVerifiedCostumeArtwork,
  resolveImage,
} from '../utils/imageResolver';
import { resolveCostumeVisual } from '../utils/costumeVisualResolver';
import { useArtworkOverridesVersion } from '../utils/costumeOverridesLoader';
import './PokemonCostumeArtwork.css';

export interface PokemonCostumeArtworkProps {
  name: string;
  image?: string;
  dexId?: number | null;
  costumeLabel?: string;
  costumeSlug?: string;
  isCostume?: boolean;
  isShiny?: boolean;
  eventType?: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  theme?: 'poster' | 'web';
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
  width?: number;
  height?: number;
  lang?: Language;
  /** Explicit verified sprite URL from Pokédex variant spriteOverrides (skips SVG overlay). */
  verifiedOverrideUrl?: string;
  /** Optional custom image error handler. */
  onImgError?: (e: React.SyntheticEvent<HTMLImageElement, Event>) => void;
}

export const PokemonCostumeArtwork: React.FC<PokemonCostumeArtworkProps> = ({
  name,
  image,
  dexId,
  costumeLabel,
  costumeSlug,
  isCostume = false,
  isShiny = false,
  eventType = 'event',
  alt,
  className = '',
  imgClassName = '',
  size = 'md',
  theme = 'poster',
  loading = 'lazy',
  decoding = 'async',
  width,
  height,
  lang = 'en',
  verifiedOverrideUrl,
  onImgError,
}) => {
  // Subscribe to async `/api/costumes` & `/api/pokemon-icons` hydration updates
  useArtworkOverridesVersion();

  const costumeVisual = resolveCostumeVisual({
    pokemonName: name,
    costumeLabel,
    costumeSlug,
    forceCostume: isCostume,
  });

  const resolvedSlug = costumeSlug || costumeVisual?.costumeSlug || undefined;

  // Tier 1 (Option B): Custom uploaded costume photo from `/api/costumes`
  const customOverride = getCustomCostumeOverride(name, dexId, resolvedSlug);

  let artworkSrc = '';
  let tier: 'custom' | 'pokeapi' | 'overlay' | 'base' = 'base';

  if (customOverride) {
    artworkSrc = (isShiny && customOverride.shinyImageUrl) || customOverride.imageUrl;
    tier = 'custom';
  } else if (verifiedOverrideUrl) {
    artworkSrc = verifiedOverrideUrl;
    tier = 'pokeapi';
  } else if (hasVerifiedCostumeArtwork(name, dexId, resolvedSlug)) {
    // Tier 2 (Option A): Verified PokeAPI mainline costume/cap/trim OR exact directKey override
    artworkSrc = getPokemonIconUrl(name, isShiny);
    tier = 'pokeapi';
  } else {
    // Base sprite (Tier 3 adds SVG overlay if this Pokémon is a costume)
    if (name) {
      artworkSrc = resolveImage(image, eventType, name, isShiny);
    } else if (typeof dexId === 'number' && dexId > 0) {
      artworkSrc = getOfficialArtworkUrl(dexId, isShiny);
    } else {
      artworkSrc = resolveImage(image, eventType, name, isShiny);
    }
    tier = costumeVisual ? 'overlay' : 'base';
  }

  const showOverlay = tier === 'overlay' && Boolean(costumeVisual?.overlayIcon);
  const badgeTitle = costumeVisual
    ? costumeVisual.localizedLabel[lang] || costumeVisual.localizedLabel.en
    : undefined;

  return (
    <span
      className={`pca-wrap pca-size-${size} pca-theme-${theme} ${showOverlay ? 'pca-has-overlay' : ''} ${className}`}
      data-costume-tier={tier}
      data-costume-slug={resolvedSlug || undefined}
    >
      <img
        src={artworkSrc}
        alt={alt || name}
        width={width}
        height={height}
        loading={loading}
        decoding={decoding}
        className={`pca-img ${imgClassName}`}
        onError={(e) => {
          if (onImgError) {
            onImgError(e);
          } else {
            handlePokemonImageError(e.target as HTMLImageElement, name, isShiny);
          }
        }}
      />
      {showOverlay && costumeVisual && (
        <span
          className="pca-overlay-badge"
          title={badgeTitle}
          aria-label={badgeTitle}
        >
          <img
            src={costumeVisual.overlayIcon}
            alt={badgeTitle || 'Costume'}
            className="pca-overlay-svg"
            loading="eager"
            decoding="sync"
          />
        </span>
      )}
    </span>
  );
};
