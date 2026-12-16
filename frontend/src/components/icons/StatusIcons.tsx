import React from 'react';
import { SHADOW_ICON_URL, handleShadowIconError } from '../../utils/imageResolver';

export const ShadowIcon: React.FC<{ className?: string; style?: React.CSSProperties }> = ({
  className,
  style,
}) => (
  <img
    src={SHADOW_ICON_URL}
    alt="Shadow"
    className={className}
    style={{
      width: '18px',
      height: '18px',
      objectFit: 'contain',
      display: 'inline-block',
      verticalAlign: 'middle',
      ...style,
    }}
    onError={(e) => handleShadowIconError(e.target as HTMLImageElement)}
  />
);
