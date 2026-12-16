import React from 'react';
import './NotificationSettings.css';
import { useNotifications } from '../hooks/useNotifications';
import type { NotificationPreference } from '../hooks/useNotifications';
import { translations } from '../data/translations';
import type { Language } from '../data/translations';
import { MapPin, CheckCircle, AlertTriangle, Bell, SlidersHorizontal, Eye, Scale, Lock, Globe, LayoutGrid, Sun, Moon, Layers } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import OverlayPlugin from '../utils/overlayPlugin';
import { syncRaidDataToNativeOverlay } from '../utils/overlaySyncHelper';
import { apiFetch } from '../config';
import { safeStorage } from '../utils/safeStorage';

export interface VisibleEventsPreference {
  communityDays: boolean;
  spotlightHours: boolean;
  raidHours: boolean;
  raidBattles: boolean;
  rocketTakeovers: boolean;
  goBattleLeague: boolean;
  hatchDays: boolean;
  researchDays: boolean;
  showcases: boolean;
  maxMondays: boolean;
  majorEvents: boolean;
}

interface NotificationSettingsProps {
  notificationsHook: ReturnType<typeof useNotifications>;
  lang: Language;
  setLang: (lang: Language) => void;
  timezone: string;
  setTimezone: (tz: string) => void;
  visibleEvents: VisibleEventsPreference;
  toggleVisibleEvent: (key: keyof VisibleEventsPreference) => void;
  viewMode: 'list' | 'timeline';
  setViewMode: (mode: 'list' | 'timeline') => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
}

export const NotificationSettings: React.FC<NotificationSettingsProps> = ({
  notificationsHook,
  lang,
  setLang,
  timezone,
  setTimezone,
  visibleEvents,
  toggleVisibleEvent,
  viewMode,
  setViewMode,
  theme,
  setTheme,
}) => {
  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  const [gpsSyncing, setGpsSyncing] = React.useState(false);
  const [syncStatus, setSyncStatus] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [overlayActive, setOverlayActive] = React.useState(false);

  React.useEffect(() => {
    if (isNative) {
      OverlayPlugin.isPermissionGranted().then(res => {
        OverlayPlugin.isOverlayRunning().then(runRes => {
          if (runRes?.running) {
            setOverlayActive(true);
          } else {
            const saved = safeStorage.getItem('pogo_tracker_overlay_enabled');
            if (saved === 'true' && res.granted) {
              setOverlayActive(true);
            }
          }
        }).catch(() => {});
      }).catch(() => {});
    }
  }, [isNative]);

  React.useEffect(() => {
    if (isNative && overlayActive) {
      OverlayPlugin.updateLanguage({ lang }).catch(() => {});
    }
  }, [lang, overlayActive, isNative]);

  const toggleOverlay = async () => {
    try {
      if (overlayActive) {
        await OverlayPlugin.stopOverlay();
        setOverlayActive(false);
        safeStorage.setItem('pogo_tracker_overlay_enabled', 'false');
      } else {
        const perm = await OverlayPlugin.isPermissionGranted();
        if (!perm.granted) {
          await OverlayPlugin.requestPermission();
        }
        try {
          const res = await apiFetch('/api/raids');
          if (res.ok) {
            const raids = await res.json();
            await syncRaidDataToNativeOverlay(raids, lang);
          }
        } catch {}
        await OverlayPlugin.startOverlay({ lang });
        setOverlayActive(true);
        safeStorage.setItem('pogo_tracker_overlay_enabled', 'true');
      }
    } catch (err: any) {
      console.warn('Overlay toggle failed:', err);
    }
  };

  const {
    permission,
    preferences,
    requestPermission,
    togglePreference,
    triggerNotification
  } = notificationsHook;

  const t = translations[lang];

  const syncTimezoneWithGps = () => {
    setGpsSyncing(true);
    setSyncStatus(null);

    const resolveLocalIntlTimezone = (): string | null => {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz && typeof tz === 'string' && tz.length > 0) {
          return tz;
        }
      } catch {
        // Fallback below
      }
      return null;
    };

    const resolveLongitudeFallbackTz = (longitude: number): string => {
      // Standard solar timezone approximation: 15° longitude per hour, clamped [-12, +14]
      const offsetHours = Math.max(-12, Math.min(14, Math.round(longitude / 15)));
      // Note: IANA Etc/GMT signs are intentionally inverted (UTC+2 == Etc/GMT-2)
      if (offsetHours === 0) return 'UTC';
      const etcSign = offsetHours > 0 ? '-' : '+';
      return `Etc/GMT${etcSign}${Math.abs(offsetHours)}`;
    };

    const applyDetectedTimezone = (detectedTz: string) => {
      try {
        localStorage.setItem('pogo_tracker_timezone', detectedTz);
      } catch {}
      setTimezone(detectedTz);
      setSyncStatus({
        type: 'success',
        text: `${t.gps_success}${detectedTz}`
      });
      setGpsSyncing(false);
    };

    // 100% client-side offline resolution: use browser IANA timezone first;
    // optionally refine via GPS longitude fallback if Intl timezone is unavailable.
    const intlTz = resolveLocalIntlTimezone();
    if (intlTz) {
      applyDetectedTimezone(intlTz);
      return;
    }

    if (!navigator.geolocation) {
      const offsetMins = -new Date().getTimezoneOffset();
      const offsetHrs = Math.round(offsetMins / 60);
      applyDetectedTimezone(offsetHrs === 0 ? 'UTC' : `Etc/GMT${offsetHrs > 0 ? '-' : '+'}${Math.abs(offsetHrs)}`);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const fallbackTz = resolveLongitudeFallbackTz(position.coords.longitude);
        applyDetectedTimezone(fallbackTz);
      },
      (error) => {
        console.error('Geolocation failed:', error);
        setSyncStatus({
          type: 'error',
          text: t.gps_error
        });
        setGpsSyncing(false);
      },
      { timeout: 10000 }
    );
  };

  const isEnabled = permission === 'granted';

  const testNotification = () => {
    triggerNotification(
      lang === 'cs' ? "🎯 Testovací notifikace" : lang === 'ru' ? "🎯 Тестовое уведомление" : "🎯 Test Notification",
      lang === 'cs' 
        ? "Vše funguje! Budeme vás upozorňovat na začátky Pokémon GO eventů s meta radami." 
        : lang === 'ru'
          ? "Всё работает! Мы уведомим вас о начале событий Pokémon GO с полезными советами."
          : "Everything works! We will notify you when Pokemon GO events start with helpful tips.",
      "general"
    );
  };

  const getPrefLabel = (key: keyof NotificationPreference) => {
    switch(key) {
      case 'all': return t.pref_all;
      case 'communityDays': return t.pref_cd;
      case 'spotlightHours': return t.pref_spotlight;
      case 'raidHours': return t.pref_raid_hour;
      case 'majorEvents': return t.pref_major;
      case 'rocketTakeovers': return t.pref_rocket;
      case 'goBattleLeague': return t.pref_gbl;
      case 'maxMondays': return t.pref_max_mondays;
      case 'newEvents': return (t as any).pref_new_events || 'New events';
    }
  };

  const getVisibleEventLabel = (key: keyof VisibleEventsPreference) => {
    switch(key) {
      case 'communityDays': return t.pref_cd;
      case 'spotlightHours': return t.pref_spotlight;
      case 'raidHours': return t.pref_raid_hour;
      case 'raidBattles': return t.pref_raid_battles;
      case 'rocketTakeovers': return t.pref_rocket;
      case 'goBattleLeague': return t.pref_gbl;
      case 'hatchDays': return t.pref_hatch;
      case 'researchDays': return t.pref_research_day;
      case 'showcases': return t.pref_showcase;
      case 'maxMondays': return t.pref_max_mondays;
      case 'majorEvents': return t.pref_major;
    }
  };

  const getStatusLabel = (perm: NotificationPermission) => {
    if (perm === 'granted') return t.settings_granted;
    if (perm === 'denied') return t.settings_denied;
    return t.settings_default;
  };

  return (
    <div className="notification-settings-panel">
      {/* Settings Header */}
      <header className="settings-header-card guides-header">
        <div className="guides-title-badge">
          <SlidersHorizontal size={16} />
          {lang === 'cs' ? 'Konfigurace & Předvolby' : lang === 'ja' ? '設定とカスタマイズ' : lang === 'ru' ? 'Конфигурация и настройки' : 'Preferences & Configuration'}
        </div>
        <h1 className="tab-seo-title">
          {lang === 'cs' ? 'Nastavení' : lang === 'ru' ? 'Настройки' : lang === 'ja' ? '設定' : 'Settings'}
        </h1>
        <p className="settings-subtitle">
          {lang === 'cs'
            ? 'Správa jazyka, rozvržení kalendáře, časových pásem a předvoleb notifikací.'
            : lang === 'ru'
            ? 'Управление языком, макетом календаря, часовыми поясами и настройками уведомлений.'
            : lang === 'ja'
            ? '言語、カレンダーレイアウト、タイムゾーン、および通知設定の管理。'
            : 'Manage language, calendar layout, timezones, and notification preferences.'}
        </p>
      </header>

      <div className="settings-grid">
        {/* Column 1: General Settings */}
        <div className="settings-column">
          <div className="settings-group-title">
            {lang === 'cs' ? 'Obecné' : lang === 'ru' ? 'Общие' : lang === 'ja' ? '一般' : 'General'}
          </div>

          {/* Language Picker */}
          <div className="settings-card language-picker-card">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span className="duotone-icon duotone-white"><Globe size={16} /></span>
              {t.settings_language}
            </h3>
            <div className="language-selector-wrapper">
              <select 
                value={lang} 
                onChange={(e) => setLang(e.target.value as Language)}
                className="language-select"
              >
                <option value="cs">Čeština (Czech)</option>
                <option value="en">English</option>
                <option value="ja">日本語 (Japanese)</option>
                <option value="ru">Русский (Russian)</option>
              </select>
            </div>
          </div>

          {/* Theme Selector */}
          <div className="settings-card theme-picker-card">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span className="duotone-icon duotone-white">
                {theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}
              </span>
              {(t as any).settings_theme_title || 'Theme Mode'}
            </h3>
            <div className="checkbox-list">
              <label className="checkbox-item">
                <input
                  type="radio"
                  name="themeMode"
                  checked={theme === 'light'}
                  onChange={() => setTheme('light')}
                />
                <span className="checkbox-custom" style={{ borderRadius: '50%' }}></span>
                <span className="checkbox-label">{(t as any).settings_theme_light || 'Light'}</span>
              </label>
              <label className="checkbox-item">
                <input
                  type="radio"
                  name="themeMode"
                  checked={theme === 'dark'}
                  onChange={() => setTheme('dark')}
                />
                <span className="checkbox-custom" style={{ borderRadius: '50%' }}></span>
                <span className="checkbox-label">{(t as any).settings_theme_dark || 'Dark'}</span>
              </label>
            </div>
          </div>

          {/* Mobile Floating Overlay Settings Card (Mobile Capacitor app only) */}
          {isNative && (
            <div className="settings-card overlay-picker-card">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                <span className="duotone-icon duotone-white"><Layers size={16} /></span>
                {t.settings_overlay_title}
              </h3>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: '1.4' }}>
                {t.settings_overlay_desc}
              </p>
              <button
                onClick={toggleOverlay}
                className={`test-notification-btn ${overlayActive ? 'active' : ''}`}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: overlayActive ? 'var(--accent-gradient)' : 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <Layers size={16} />
                {overlayActive
                  ? t.settings_overlay_active
                  : t.settings_overlay_inactive}
              </button>
            </div>
          )}

          {/* Event Layout Selector */}
          <div className="settings-card layout-picker-card">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span className="duotone-icon duotone-white"><LayoutGrid size={16} /></span>
              {t.settings_layout_title}
            </h3>
            <div className="checkbox-list">
              <label className="checkbox-item">
                <input
                  type="radio"
                  name="layoutView"
                  checked={viewMode === 'list'}
                  onChange={() => setViewMode('list')}
                />
                <span className="checkbox-custom" style={{ borderRadius: '50%' }}></span>
                <span className="checkbox-label">{t.settings_layout_list}</span>
              </label>
              <label className="checkbox-item">
                <input
                  type="radio"
                  name="layoutView"
                  checked={viewMode === 'timeline'}
                  onChange={() => setViewMode('timeline')}
                />
                <span className="checkbox-custom" style={{ borderRadius: '50%' }}></span>
                <span className="checkbox-label">{t.settings_layout_timeline}</span>
              </label>
            </div>
          </div>

          {/* GPS Timezone Synchronization */}
          <div className="settings-card gps-sync-card">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span className="duotone-icon duotone-white"><MapPin size={16} /></span>
              {t.gps_title}
            </h3>
            <div className="gps-sync-box">
              <div className="timezone-display">
                <span className="tz-label">{t.gps_current_tz}</span>
                <code className="tz-code">{timezone}</code>
              </div>
              
              <button 
                className="primary-btn gps-btn" 
                onClick={syncTimezoneWithGps}
                disabled={gpsSyncing}
              >
                {gpsSyncing ? t.gps_syncing : t.gps_sync_btn}
              </button>
              
              {syncStatus && (
                <div className={`sync-status-msg ${syncStatus.type}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {syncStatus.type === 'success' ? <CheckCircle size={14} style={{ color: '#34d399' }} /> : <AlertTriangle size={14} style={{ color: '#f87171' }} />}
                  <span>{syncStatus.text}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Column 2: Notifications */}
        <div className="settings-column">
          <div className="settings-group-title">
            {lang === 'cs' ? 'Notifikace' : lang === 'ru' ? 'Уведомления' : lang === 'ja' ? '通知' : 'Notifications'}
          </div>

          {/* Native Browser Notification Request */}
          {isNative && (
            <div className="settings-card permission-card">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                <span className="duotone-icon duotone-white"><Bell size={16} /></span>
                {t.settings_push_title}
              </h3>
              <div className="permission-status-box">
                <div className="status-indicator">
                  {t.settings_status} <span className={`status-badge ${permission}`}>{getStatusLabel(permission)}</span>
                </div>
                {!isEnabled && (
                  <button className="primary-btn" onClick={requestPermission}>
                    {t.settings_enable_btn}
                  </button>
                )}
                {isEnabled && (
                  <button className="secondary-btn" onClick={testNotification}>
                    {t.settings_test_btn}
                  </button>
                )}
              </div>
              <p className="help-text">{t.settings_help}</p>
            </div>
          )}

          {/* Preferences Toggles */}
          {isNative && (
            <div className="settings-card preferences-card">
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                <span className="duotone-icon duotone-white"><SlidersHorizontal size={16} /></span>
                {t.settings_filter_title}
              </h3>
              <div className="checkbox-list">
                {(Object.keys(preferences) as Array<keyof NotificationPreference>).map(key => (
                  <label key={key} className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={preferences[key]}
                      onChange={() => togglePreference(key)}
                    />
                    <span className="checkbox-custom"></span>
                    <span className="checkbox-label">{getPrefLabel(key)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Event Visibility Toggles */}
          <div className="settings-card preferences-card">
            <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
              <span className="duotone-icon duotone-white"><Eye size={16} /></span>
              {t.settings_visibility_title}
            </h3>
            <div className="checkbox-list">
              {(Object.keys(visibleEvents) as Array<keyof VisibleEventsPreference>).map(key => (
                <label key={key} className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={visibleEvents[key]}
                    onChange={() => toggleVisibleEvent(key)}
                  />
                  <span className="checkbox-custom"></span>
                  <span className="checkbox-label">{getVisibleEventLabel(key)}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Row 3: Legal & Attribution (span columns) */}
        <div className="settings-column full-width-column">
          <div className="settings-group-title">
            {lang === 'cs' ? 'Právní informace' : lang === 'ru' ? 'Правовая информация' : lang === 'ja' ? '法的情報' : 'Legal & Privacy'}
          </div>

          <div className="legal-row">
            {/* Legal & Attribution Card */}
            <div className="settings-card legal-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                <span className="duotone-icon duotone-white"><Scale size={16} /></span>
                {t.legal_disclaimer_title}
              </h3>
              <p className="help-text" style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                {t.legal_disclaimer_text}
              </p>
              <p className="help-text" style={{ margin: '8px 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                {lang === 'cs'
                  ? 'Otevřená data: PokéAPI (BSD-3-Clause), PvPoke (MIT) a oficiální oznámení Pokémon GO.'
                  : lang === 'ja'
                  ? 'オープンデータ: PokéAPI (BSD-3-Clause)、PvPoke (MIT)、Pokémon GO 公式ニュース。'
                  : lang === 'ru'
                  ? 'Открытые данные: PokéAPI (BSD-3-Clause), PvPoke (MIT) и официальные новости Pokémon GO.'
                  : 'Open data attributions: PokéAPI (BSD-3-Clause), PvPoke (MIT), and official Pokémon GO News.'}
              </p>
            </div>

            {/* Privacy Policy Link Card */}
            <div className="settings-card privacy-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h3 style={{ display: 'inline-flex', alignItems: 'center' }}>
                <span className="duotone-icon duotone-white"><Lock size={16} /></span>
                {lang === 'cs' ? 'Ochrana soukromí' : lang === 'ru' ? 'Политика конфиденциальности' : 'Privacy Policy'}
              </h3>
              <p className="help-text" style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {lang === 'cs' 
                  ? 'Naše zásady ochrany osobních údajů v souladu s nařízením GDPR a pravidly Google AdSense.' 
                  : lang === 'ru'
                    ? 'Наша политика конфиденциальности соответствует требованиям GDPR и правилам Google AdSense.'
                    : 'Our privacy policy complies with GDPR regulations and Google AdSense guidelines.'
                }
              </p>
              <a 
                href="/privacy-policy.html" 
                target="_blank" 
                rel="noopener noreferrer"
                className="secondary-btn"
                style={{ 
                  display: 'inline-flex', 
                  justifyContent: 'center', 
                  alignItems: 'center',
                  textDecoration: 'none', 
                  marginTop: 'auto',
                  textAlign: 'center',
                  fontSize: '0.8rem',
                  padding: '8px 16px',
                  borderRadius: '8px'
                }}
              >
                {lang === 'cs' ? 'Zobrazit Zásady ochrany osobních údajů' : lang === 'ru' ? 'Просмотреть политику конфиденциальности' : 'View Privacy Policy'}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
