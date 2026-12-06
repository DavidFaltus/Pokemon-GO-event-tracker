import React from 'react';

export interface TypeIconProps {
  type: string;
  size?: number;
  className?: string;
}

export const TYPE_COLORS: Record<string, { accent: string; bg: string; border: string }> = {
  Normal:   { accent: '#cbd5e1', bg: 'rgba(203, 213, 225, 0.16)', border: 'rgba(203, 213, 225, 0.35)' },
  Fire:     { accent: '#f87171', bg: 'rgba(248, 113, 113, 0.18)', border: 'rgba(248, 113, 113, 0.38)' },
  Water:    { accent: '#38bdf8', bg: 'rgba(56, 189, 248, 0.18)',  border: 'rgba(56, 189, 248, 0.38)' },
  Grass:    { accent: '#4ade80', bg: 'rgba(74, 222, 128, 0.18)',  border: 'rgba(74, 222, 128, 0.38)' },
  Electric: { accent: '#facc15', bg: 'rgba(250, 204, 21, 0.18)',  border: 'rgba(250, 204, 21, 0.38)' },
  Ice:      { accent: '#67e8f9', bg: 'rgba(103, 232, 249, 0.18)', border: 'rgba(103, 232, 249, 0.38)' },
  Fighting: { accent: '#fb7185', bg: 'rgba(251, 113, 133, 0.18)', border: 'rgba(251, 113, 133, 0.38)' },
  Poison:   { accent: '#c084fc', bg: 'rgba(192, 132, 252, 0.18)', border: 'rgba(192, 132, 252, 0.38)' },
  Ground:   { accent: '#fbbf24', bg: 'rgba(251, 191, 36, 0.18)',  border: 'rgba(251, 191, 36, 0.38)' },
  Flying:   { accent: '#a5b4fc', bg: 'rgba(165, 180, 252, 0.18)', border: 'rgba(165, 180, 252, 0.38)' },
  Psychic:  { accent: '#f472b6', bg: 'rgba(244, 114, 182, 0.18)', border: 'rgba(244, 114, 182, 0.38)' },
  Bug:      { accent: '#a3e635', bg: 'rgba(163, 230, 53, 0.18)',  border: 'rgba(163, 230, 53, 0.38)' },
  Rock:     { accent: '#d97706', bg: 'rgba(217, 119, 6, 0.18)',   border: 'rgba(217, 119, 6, 0.38)' },
  Ghost:    { accent: '#c084fc', bg: 'rgba(192, 132, 252, 0.18)', border: 'rgba(192, 132, 252, 0.38)' },
  Dragon:   { accent: '#818cf8', bg: 'rgba(129, 140, 248, 0.18)', border: 'rgba(129, 140, 248, 0.38)' },
  Dark:     { accent: '#94a3b8', bg: 'rgba(148, 163, 184, 0.18)', border: 'rgba(148, 163, 184, 0.38)' },
  Steel:    { accent: '#cbd5e1', bg: 'rgba(203, 213, 225, 0.18)', border: 'rgba(203, 213, 225, 0.38)' },
  Fairy:    { accent: '#f472b6', bg: 'rgba(244, 114, 182, 0.18)', border: 'rgba(244, 114, 182, 0.38)' },
};

export const POKEMON_TYPES = Object.keys(TYPE_COLORS);

export function normalizePokemonTypeKey(type: string): string {
  return (type || 'normal').toLowerCase().trim();
}

/**
 * Original inline SVG vector emblems for all 18 Pokémon types.
 * Zero external icon CDNs or hotlinks; inherits color via `currentColor`.
 */
export const TypeIcon: React.FC<TypeIconProps> = ({ type, size = 16, className = '' }) => {
  const key = normalizePokemonTypeKey(type);

  const renderGlyph = () => {
    switch (key) {
      case 'fire':
        return (
          <path d="M12.6 2.2c.5 3.1-1.3 5.1-2.8 6.6-1.4 1.4-2.1 2.7-1.6 4.4.4-1 1.4-1.7 2.4-1.8-.4 1.8.8 3.2 2.2 3.8 1.5.6 3-.3 3.3-1.8.3-1.5-.3-3.1-1.1-4.3 2.5 1.3 4.3 4.1 4 7.3-.4 3.4-3.3 5.8-7 5.8-4 0-7.1-3-7.1-7 0-3.5 2-6.1 4.4-8.3 1.5-1.4 2.8-2.9 3.3-4.7z" />
        );
      case 'water':
        return (
          <path d="M12 2.2C9.2 6.4 5.2 10.6 5.2 14.8c0 3.9 3 7 6.8 7s6.8-3.1 6.8-7C18.8 10.6 14.8 6.4 12 2.2zm-1.1 16.5c-2-.4-3.4-2.1-3.4-4.1 0-1 .4-2.1 1-3.2-.1 2.1.8 4 2.4 5.1.8.6 1.7.9 2.6.9-.7.9-1.6 1.5-2.6 1.3z" />
        );
      case 'grass':
        return (
          <path d="M19.8 4.2C13 4 7.2 6.8 5.2 12.6c-.7 2-.5 4.2.5 5.9l-1.9 1.9a1 1 0 0 0 1.4 1.4l2-2c1.8.9 4.1 1.1 6.3.3 5.3-2 7.8-7.6 6.3-15.9zm-4.1 4.1L9.2 14.8a.9.9 0 0 1-1.3-1.3l6.5-6.5a.9.9 0 0 1 1.3 1.3z" />
        );
      case 'electric':
        return (
          <path d="M13.8 2L5.5 13.1h5.4L9.7 22l8.8-11.5h-5.4L13.8 2z" />
        );
      case 'ice':
        return (
          <path d="M12 2l2.3 3.9L18.8 5l-1 4.5L21 12l-3.2 2.5 1 4.5-4.5-.9L12 22l-2.3-3.9-4.5.9 1-4.5L3 12l3.2-2.5-1-4.5 4.5.9L12 2zm0 5.4L8.6 9.8v4.4L12 16.6l3.4-2.4V9.8L12 7.4z" />
        );
      case 'fighting':
        return (
          <path d="M7.5 6.5a1.7 1.7 0 0 1 3.4 0v2.8h.6V5.6a1.7 1.7 0 0 1 3.4 0v3.7h.6V6.8a1.6 1.6 0 0 1 3.2 0v5.9c0 4.2-2.9 7.3-7.1 7.3-3.7 0-6.8-2.6-7.3-6.3l-.5-3.4a1.6 1.6 0 0 1 3.1-.6l.6 1.9V6.5z" />
        );
      case 'poison':
        return (
          <path d="M12 3.2c-4.7 0-8.4 3.4-8.4 7.7 0 2.5 1.3 4.8 3.4 6.2-.2 1.2.4 2.4 1.6 2.9 1.1.4 2.3.1 3.1-.7.2 0 .4 0 .6 0 .8.8 2 1.1 3.1.7 1.2-.5 1.8-1.7 1.6-2.9 2.1-1.4 3.4-3.7 3.4-6.2 0-4.3-3.7-7.7-8.4-7.7zm-3 9.3a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm6 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" />
        );
      case 'ground':
        return (
          <path d="M3 18.5h18l-4.2-9.2-3.4 4.4-3.9-7.9L3 18.5zm2.2 2h13.6a1 1 0 0 0 0-2H5.2a1 1 0 0 0 0 2z" />
        );
      case 'flying':
        return (
          <path d="M21 5.2C15.5 5.4 10.6 7.9 7.6 12.1L4.2 11l1.9 3.4-3.1 2.2 4.6.4c3.9.4 7.9-1.1 10.7-4.1l-4.5.4c2.8-1.5 5.4-4.2 7.2-8.1z" />
        );
      case 'psychic':
        return (
          <path d="M12 4.5C6.8 4.5 2.7 8.4 2 12c.7 3.6 4.8 7.5 10 7.5s9.3-3.9 10-7.5c-.7-3.6-4.8-7.5-10-7.5zm0 12.1a4.6 4.6 0 1 1 0-9.2 4.6 4.6 0 0 1 0 9.2zm0-6.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z" />
        );
      case 'bug':
        return (
          <path d="M9.4 3.4l1.5 2.2c.3-.1.7-.1 1.1-.1s.8 0 1.1.1l1.5-2.2a.9.9 0 0 1 1.5 1l-1.2 1.8c1.9 1 3.3 2.9 3.6 5.2H20a.9.9 0 0 1 0 1.8h-1.5c-.1 1.3-.5 2.5-1.2 3.5l1.4 1.4a.9.9 0 0 1-1.3 1.3l-1.3-1.3c-1.1.9-2.5 1.4-4.1 1.4s-3-.5-4.1-1.4l-1.3 1.3a.9.9 0 0 1-1.3-1.3l1.4-1.4c-.7-1-1.1-2.2-1.2-3.5H4a.9.9 0 0 1 0-1.8h1.5c.3-2.3 1.7-4.2 3.6-5.2L7.9 4.4a.9.9 0 0 1 1.5-1zm1.8 6.8v7.6h1.6v-7.6h-1.6z" />
        );
      case 'rock':
        return (
          <path d="M8.5 4.2L3.2 10.6 5.6 18.8h12.8l2.4-7.6-5.1-7H8.5zm.9 2.3h4.9l3.1 4.3-4.6 2.1-5.8-2.6 2.4-3.8zm-2.8 5.8l5.1 2.3-1.2 2.2H7.2l-.6-4.5zm10.9.5l-1.1 4h-3.8l1.2-2.2 3.7-1.8z" />
        );
      case 'ghost':
        return (
          <path d="M12 3c-4.7 0-8.2 3.6-8.2 8.4v8.2c0 .8.9 1.2 1.5.7l2.2-1.8 2.2 1.8c.5.4 1.1.4 1.6 0l.7-.6.7.6c.5.4 1.1.4 1.6 0l2.2-1.8 2.2 1.8c.6.5 1.5.1 1.5-.7v-8.2C20.2 6.6 16.7 3 12 3zm-3 8.8a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm6 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z" />
        );
      case 'dragon':
        return (
          <path d="M18.6 4.4c-3.9-.8-8.1.4-10.9 3.4-3 3.2-3.7 8.1-1.6 12.1 1.4-2.1 3.7-3.4 6.2-3.4 2.1 0 4 .8 5.4 2.2.8-2.9.2-6.1-1.7-8.4l3.5-1.2-2.7-2.2 1.8-2.5zm-7.8 6.4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" />
        );
      case 'dark':
        return (
          <path d="M13.5 3.1a9 9 0 1 0 7.4 14.1 7.2 7.2 0 0 1-9.4-9.4 7.3 7.3 0 0 1 2-4.7z" />
        );
      case 'steel':
        return (
          <path d="M12 2.5L4 7.1v9.8l8 4.6 8-4.6V7.1l-8-4.6zm0 4.6a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8zm0 2.5a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z" />
        );
      case 'fairy':
        return (
          <path d="M12 2.2l2.4 6.4 6.4 2.4-6.4 2.4L12 19.8l-2.4-6.4-6.4-2.4 6.4-2.4L12 2.2zm6.4 13.6l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9.9-2.3zM5.6 15.8l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7z" />
        );
      case 'normal':
      default:
        return (
          <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6zm0 2.8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      {renderGlyph()}
    </svg>
  );
};
