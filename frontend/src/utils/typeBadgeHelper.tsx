import React from 'react';
import type { Language } from '../data/translations';
import { TypeIcon, TYPE_COLORS } from '../components/icons/TypeIcons';

export { TYPE_COLORS };

export const TYPE_TRANSLATIONS: Record<string, Record<Language, string>> = {
  Normal:   { cs: 'Normal', en: 'Normal', ja: 'ノーマル', ru: 'Обычный' },
  Fire:     { cs: 'Fire', en: 'Fire', ja: 'ほのお', ru: 'Огненный' },
  Water:    { cs: 'Water', en: 'Water', ja: 'みず', ru: 'Водный' },
  Grass:    { cs: 'Grass', en: 'Grass', ja: 'くさ', ru: 'Травяной' },
  Electric: { cs: 'Electric', en: 'Electric', ja: 'でんき', ru: 'Электрический' },
  Ice:      { cs: 'Ice', en: 'Ice', ja: 'こおり', ru: 'Ледяной' },
  Fighting: { cs: 'Fighting', en: 'Fighting', ja: 'かくとう', ru: 'Боевой' },
  Poison:   { cs: 'Poison', en: 'Poison', ja: 'どく', ru: 'Ядовитый' },
  Ground:   { cs: 'Ground', en: 'Ground', ja: 'じめん', ru: 'Земляной' },
  Flying:   { cs: 'Flying', en: 'Flying', ja: 'ひこう', ru: 'Летающий' },
  Psychic:  { cs: 'Psychic', en: 'Psychic', ja: 'エスパー', ru: 'Психический' },
  Bug:      { cs: 'Bug', en: 'Bug', ja: 'むし', ru: 'Насекомый' },
  Rock:     { cs: 'Rock', en: 'Rock', ja: 'いわ', ru: 'Каменный' },
  Ghost:    { cs: 'Ghost', en: 'Ghost', ja: 'ゴースト', ru: 'Призрачный' },
  Dragon:   { cs: 'Dragon', en: 'Dragon', ja: 'ドラゴン', ru: 'Драконий' },
  Dark:     { cs: 'Dark', en: 'Dark', ja: 'あく', ru: 'Тёмный' },
  Steel:    { cs: 'Steel', en: 'Steel', ja: 'はがね', ru: 'Стальной' },
  Fairy:    { cs: 'Fairy', en: 'Fairy', ja: 'フェアリー', ru: 'Волшебный' }
};

export function getTypeSvgUrl(type: string, isDark: boolean = false): string {
  const clean = type.toLowerCase().trim();
  return isDark
    ? `/icons/types/dark/${clean}.svg`
    : `/icons/types/white/${clean}.svg`;
}

export function getTypeStyle(type: string): React.CSSProperties {
  const norm = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
  const cfg = TYPE_COLORS[norm] || TYPE_COLORS.Normal;
  return {
    backgroundColor: cfg.bg,
    borderColor: cfg.border,
    color: '#ffffff'
  };
}

interface UnifiedTypeBadgeProps {
  type: string;
  lang?: Language;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  onClick?: () => void;
  className?: string;
  showIcon?: boolean;
}

export const UnifiedTypeBadge: React.FC<UnifiedTypeBadgeProps> = ({
  type,
  lang = 'en',
  size = 'sm',
  active = false,
  onClick,
  className = '',
  showIcon = true
}) => {
  const norm = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
  const cfg = TYPE_COLORS[norm] || TYPE_COLORS.Normal;
  const typeClass = norm.toLowerCase();
  const label = TYPE_TRANSLATIONS[norm]?.[lang] || norm;

  const fontSizes = {
    xs: '0.68rem',
    sm: '0.74rem',
    md: '0.82rem',
    lg: '0.88rem'
  };

  const iconSizes = {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 17
  };

  const paddings = {
    xs: '2px 6px',
    sm: '3px 8px',
    md: '6px 12px',
    lg: '8px 14px'
  };

  return (
    <span
      onClick={onClick}
      className={`unified-type-badge type-${typeClass} ${active ? 'active' : ''} ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: size === 'xs' ? '3px' : '5px',
        fontSize: fontSizes[size],
        fontWeight: 750,
        padding: paddings[size],
        borderRadius: '8px',
        backgroundColor: active ? cfg.accent : cfg.bg,
        border: `1px solid ${active ? cfg.accent : cfg.border}`,
        color: '#ffffff',
        cursor: onClick ? 'pointer' : 'default',
        whiteSpace: 'nowrap',
        lineHeight: 1.2,
        transition: 'all 0.2s ease',
        boxShadow: active ? `0 0 12px ${cfg.border}` : 'none'
      }}
    >
      {showIcon && (
        <TypeIcon
          type={typeClass}
          size={iconSizes[size]}
          className="type-badge-icon unified-type-badge-icon"
        />
      )}
      <span>{label}</span>
    </span>
  );
};
