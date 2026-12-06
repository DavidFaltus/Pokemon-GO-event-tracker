'use client';

import React, { useRef } from 'react';
import {
  EVENT_BANNER_MAP,
  handlePokemonImageError,
  LOCAL_POKEBALL_FALLBACK,
} from '@/utils/imageResolver';

interface PokemonArtworkImgProps {
  src: string;
  fallbackSrc?: string;
  pokemonName: string;
  alt: string;
  width: number;
  height: number;
  isShiny?: boolean;
  className?: string;
  style?: React.CSSProperties;
  priority?: boolean;
}

export const PokemonArtworkImg: React.FC<PokemonArtworkImgProps> = ({
  src,
  fallbackSrc,
  pokemonName,
  alt,
  width,
  height,
  isShiny = false,
  className,
  style,
  priority = false,
}) => {
  const triedFallbackRef = useRef(false);

  return (
    <img
      src={src || fallbackSrc || LOCAL_POKEBALL_FALLBACK}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
      style={{ objectFit: 'contain', ...style }}
      onError={(e) => {
        const img = e.currentTarget;
        if (!triedFallbackRef.current && fallbackSrc && img.src !== fallbackSrc) {
          triedFallbackRef.current = true;
          img.src = fallbackSrc;
          return;
        }
        handlePokemonImageError(img, pokemonName, isShiny);
      }}
    />
  );
};

interface EventHeroBannerImgProps {
  src: string;
  alt: string;
  fallbackBanner?: string;
  className?: string;
}

export const EventHeroBannerImg: React.FC<EventHeroBannerImgProps> = ({
  src,
  alt,
  fallbackBanner = EVENT_BANNER_MAP.default,
  className,
}) => {
  return (
    <img
      src={src}
      alt={alt}
      loading="eager"
      decoding="async"
      className={className}
      onError={(e) => {
        const img = e.currentTarget;
        if (img.getAttribute('data-banner-fb')) {
          img.style.display = 'none';
          return;
        }
        img.setAttribute('data-banner-fb', 'true');
        img.src = fallbackBanner;
      }}
    />
  );
};
