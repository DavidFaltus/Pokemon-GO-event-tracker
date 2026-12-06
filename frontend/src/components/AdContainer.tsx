'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { isAdSenseEligiblePath } from './AdSenseScript';

interface AdContainerProps {
  type: 'banner' | 'sidebar' | 'rectangle' | 'inline';
  slot?: string;
  client?: string;
  lang?: 'cs' | 'en' | 'ja' | 'ru';
}

// Keep disabled until Google AdSense site review is approved; when enabled, slots only render on whitelisted editorial routes.
export const ENABLE_ADS = false;

export const AdContainer: React.FC<AdContainerProps> = ({
  type,
  slot,
  client = 'ca-pub-8800056915088711',
  lang = 'cs',
}) => {
  const pathname = usePathname();
  const isEligible = ENABLE_ADS && isAdSenseEligiblePath(pathname);
  const adRef = React.useRef<HTMLModElement>(null);

  useEffect(() => {
    if (!isEligible || !slot || typeof window === 'undefined' || !adRef.current) return;
    const status = adRef.current.getAttribute('data-adsbygoogle-status');
    if (!status) {
      try {
        ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
      } catch {
        // Ignore duplicate push in dev mode
      }
    }
  }, [isEligible, slot]);

  if (!isEligible || !slot) return null;

  const isCzech = lang === 'cs';
  const isJapanese = lang === 'ja';
  const isRussian = lang === 'ru';

  const getAdStyles = () => {
    switch (type) {
      case 'banner':
        return {
          minHeight: '90px',
          width: '100%',
          maxWidth: '728px',
          margin: '16px auto',
        };
      case 'sidebar':
        return {
          minHeight: '600px',
          width: '300px',
          margin: '0 auto',
        };
      case 'rectangle':
        return {
          minHeight: '250px',
          width: '300px',
          margin: '0 auto',
        };
      case 'inline':
        return {
          minHeight: '120px',
          width: '100%',
          margin: '16px 0',
        };
      default:
        return {};
    }
  };

  return (
    <div
      className={`ad-wrapper ad-${type}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        ...getAdStyles(),
      }}
    >
      <span
        className="ad-label"
        style={{
          fontSize: '11px',
          color: 'var(--text-muted)',
          marginBottom: '4px',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}
      >
        {isJapanese
          ? 'スポンサー提供'
          : isRussian
            ? 'Реклама'
            : isCzech
              ? 'Sponzorovaný obsah'
              : 'Sponsored Content'}
      </span>
      <ins
        ref={adRef}
        className="adsbygoogle"
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          minHeight: type === 'sidebar' ? '600px' : type === 'rectangle' ? '250px' : type === 'banner' ? '90px' : 'auto',
        }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};
