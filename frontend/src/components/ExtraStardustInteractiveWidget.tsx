'use client';

import React, { useState, useMemo } from 'react';
import type { Language } from '../data/translations';
import { 
  Sparkles, 
  CloudRain, 
  Sun, 
  Cloud, 
  Wind, 
  Copy, 
  Check, 
  Calculator, 
  Award,
  Zap,
  TrendingUp,
  Filter
} from 'lucide-react';
import { getPokemonIconUrl, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { STARDUST_TIERS, type WeatherKey } from '../data/pokemonSpecialTraits';
import './ExtraStardustInteractiveWidget.css';

interface ExtraStardustInteractiveWidgetProps {
  lang: Language;
}

const WEATHER_LABELS: Record<WeatherKey, { icon: string; label: Record<Language, string> }> = {
  'all': {
    icon: '✨',
    label: { cs: 'Všechna počasí', en: 'All Weather', ja: '全天候', ru: 'Вся погода' }
  },
  'partly-cloudy': {
    icon: '⛅',
    label: { cs: 'Polojasno', en: 'Partly Cloudy', ja: 'ときどき曇り', ru: 'Переменная облачность' }
  },
  'rainy': {
    icon: '🌧️',
    label: { cs: 'Déšť', en: 'Rainy', ja: '雨', ru: 'Дождь' }
  },
  'snow': {
    icon: '❄️',
    label: { cs: 'Sníh', en: 'Snow', ja: '雪', ru: 'Снег' }
  },
  'windy': {
    icon: '🌬️',
    label: { cs: 'Větrno', en: 'Windy', ja: '強風', ru: 'Ветрено' }
  },
  'fog': {
    icon: '🌫️',
    label: { cs: 'Mlha', en: 'Fog', ja: '霧', ru: 'Туман' }
  },
  'cloudy': {
    icon: '☁️',
    label: { cs: 'Zataženo', en: 'Cloudy', ja: '曇り', ru: 'Облачно' }
  },
  'sunny': {
    icon: '☀️',
    label: { cs: 'Slunečno', en: 'Sunny / Clear', ja: '晴天', ru: 'Солнечно / Ясно' }
  }
};

export const ExtraStardustInteractiveWidget: React.FC<ExtraStardustInteractiveWidgetProps> = ({ lang }) => {
  const [selectedWeather, setSelectedWeather] = useState<WeatherKey>('all');
  const [starPieceActive, setStarPieceActive] = useState<boolean>(true);
  const [targetCatches, setTargetCatches] = useState<number>(50);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const numberLocale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
  const fmtNum = (n: number) => n.toLocaleString(numberLocale);
  const dustUnit = lang === 'ja' ? '砂' : lang === 'ru' ? 'пыли' : 'Dust';
  const stardustUnit = lang === 'ja' ? 'ほしのすな' : lang === 'ru' ? 'звёздной пыли' : 'Stardust';

  const uiText = {
    badge: {
      cs: 'KOMPENDIUM EXTRA STARDUSTU',
      en: 'STARDUST FARMING COMPENDIUM',
      ja: 'ほしのすな稼ぎ完全図鑑',
      ru: 'СПРАВОЧНИК ФАРМА ПЫЛИ'
    },
    catchesLabel: {
      cs: 'Počet chycených Extra Dust Pokémonů:',
      en: 'Number of Extra Dust Catches:',
      ja: '増量ポケモンの捕獲数：',
      ru: 'Количество пойманных покемонов с бонусной пылью:'
    },
    catchesUnit: {
      cs: 'Pokémonů',
      en: 'Pokémon',
      ja: '匹',
      ru: 'покемонов'
    },
    hourlyTick: {
      cs: '100 (Hodinový grind)',
      en: '100 (1-hour grind)',
      ja: '100（1時間周回）',
      ru: '100 (1 час фарма)'
    },
    searchDesc: {
      cs: 'Filtruje všech 23 druhů se zvýšeným Stardustem',
      en: 'Filters all 23 bonus Stardust species in storage',
      ja: 'ボックス内のすな増量ポケモン全23種を一括抽出',
      ru: 'Фильтрует все 23 вида с повышенной звёздной пылью в хранилище'
    },
    copied: { cs: 'Zkopírováno!', en: 'Copied!', ja: 'コピー完了！', ru: 'Скопировано!' },
    copy: { cs: 'Kopírovat', en: 'Copy', ja: 'コピー', ru: 'Копировать' }
  };

  const colLabels = {
    base: { cs: 'Základ', en: 'Base', ja: '基本', ru: 'База' },
    weather: { cs: 'Počasí (+25 %)', en: 'Weather (+25%)', ja: '天候 (+25%)', ru: 'Погода (+25%)' },
    starPiece: { cs: 'Star Piece (+50 %)', en: 'Star Piece (+50%)', ja: 'かけら (+50%)', ru: 'Star Piece (+50%)' },
    both: { cs: 'Počasí + Star Piece', en: 'Weather + Star Piece', ja: '天候＋かけら', ru: 'Погода + Star Piece' }
  };

  // Filter tiers based on selected weather
  const filteredTiers = useMemo(() => {
    if (selectedWeather === 'all') return STARDUST_TIERS;
    return STARDUST_TIERS.map(t => ({
      ...t,
      pokemon: t.pokemon.filter(p => p.weather.includes(selectedWeather))
    })).filter(t => t.pokemon.length > 0);
  }, [selectedWeather]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    }
  };

  const allDustSearchQuery = 'Audino,Shellder,Cloyster,Paras,Parasect,Meowth,Persian,Staryu,Starmie,Foongus,Amoonguss,Shroomish,Breloom,Delibird,Sableye,Combee,Vespiquen,Chimecho,Trubbish,Garbodor,Morelull,Shiinotic';

  return (
    <div className="extra-stardust-widget-container">
      {/* Hero Header */}
      <div className="dust-widget-hero-header">
        <div className="dust-hero-title-group">
          <div className="dust-badge-pill">
            <Sparkles size={16} />
            <span>{uiText.badge[lang]}</span>
          </div>
          <h2>
            {lang === 'cs' ? 'Extra Stardust Pokémoni: Kompletní Tabulka & Počasí' :
             lang === 'ja' ? 'ほしのすな増量ポケモン完全名鑑：天候ブースト＆倍率一覧' :
             lang === 'ru' ? 'Покемоны с повышенной пылью: База наград и Weather Boost' :
             'Extra Stardust Pokémon Compendium: Weather Boosts & Multipliers'}
          </h2>
          <p>
            {lang === 'cs' ? 'Kompletní přehled všech 23 druhů s přirozeně zvýšenou odměnou Stardustu (až 3 938 Dustu za 1 Audina se Star Piece) a interaktivní filtr počasí.' :
             lang === 'ja' ? '捕獲時すな増量対象（タブンネ1匹最大3,938砂）の全23種網羅、天候別絞り込みフィルター＆獲得試算。' :
             lang === 'ru' ? 'Полный список всех 23 видов с повышенной пылью (до 3 938 за одного Audino со Star Piece) и фильтр по погоде.' :
             'Complete database of all 23 bonus Stardust species (up to 3,938 Dust per Audino with Star Piece) and interactive weather filters.'}
          </p>
        </div>

        {/* Weather Filter Buttons Row */}
        <div className="weather-filter-buttons-row">
          {(Object.keys(WEATHER_LABELS) as WeatherKey[]).map((wKey) => {
            const w = WEATHER_LABELS[wKey];
            return (
              <button
                key={wKey}
                type="button"
                className={`weather-filter-btn ${selectedWeather === wKey ? 'selected' : ''}`}
                onClick={() => setSelectedWeather(wKey)}
              >
                <span className="weather-btn-icon">{w.icon}</span>
                <span>{w.label[lang]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Grinding Calculator Card */}
      <div className="dust-card-panel">
        <div className="panel-title-bar">
          <Calculator size={20} color="var(--accent-color, #4FC3F7)" />
          <h3>
            {lang === 'cs' ? 'Kalkulačka Výnosu ze Sbíraného Hnízda / Grindovací Relace' :
             lang === 'ja' ? '巣・グラインドセッション獲得すな計算機' :
             lang === 'ru' ? 'Калькулятор фарма в гнездах и спотах' :
             'Nest Grinding & Farming Yield Calculator'}
          </h3>
        </div>

        <div className="calculator-controls-grid">
          <div className="calc-slider-box">
            <div className="slider-header-row">
              <span>{uiText.catchesLabel[lang]}</span>
              <strong className="dust-count-hl">{targetCatches} {uiText.catchesUnit[lang]}</strong>
            </div>
            <input 
              type="range"
              min="10"
              max="200"
              step="10"
              value={targetCatches}
              onChange={(e) => setTargetCatches(parseInt(e.target.value, 10))}
              className="dust-range-input"
            />
            <div className="slider-ticks-row">
              <span>10</span>
              <span>50</span>
              <span>{uiText.hourlyTick[lang]}</span>
              <span>200</span>
            </div>
          </div>

          <div className="calc-yield-results">
            <div className="calc-result-box shellder">
              <span className="res-title">{fmtNum(500)} {dustUnit} ({getPokemonName('Paras', lang)}/{getPokemonName('Meowth', lang)})</span>
              <strong className="res-val">{fmtNum(targetCatches * (starPieceActive ? 750 : 500))} {dustUnit}</strong>
            </div>
            <div className="calc-result-box cloyster">
              <span className="res-title">{fmtNum(1000)} {dustUnit} ({getPokemonName('Shellder', lang)})</span>
              <strong className="res-val">{fmtNum(targetCatches * (starPieceActive ? 1500 : 1000))} {dustUnit}</strong>
            </div>
            <div className="calc-result-box audino">
              <span className="res-title">{fmtNum(2100)} {dustUnit} ({getPokemonName('Audino', lang)}) 💎</span>
              <strong className="res-val gold">{fmtNum(targetCatches * (starPieceActive ? 3150 : 2100))} {dustUnit}!</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Tier Breakdown Cards */}
      <div className="stardust-tiers-stack">
        {filteredTiers.map((tier) => (
          <div key={tier.base} className={`stardust-tier-card ${tier.accentClass}`}>
            <div className="stardust-tier-header">
              <div className="stardust-tier-title-badge">
                <Sparkles size={18} />
                <span>{fmtNum(tier.base)} {stardustUnit}</span>
              </div>
              <div className="stardust-tier-summary-pills">
                <div className="stardust-stat-pill">
                  <span className="pill-label">{colLabels.base[lang]}</span>
                  <strong className="pill-value">{fmtNum(tier.base)}</strong>
                </div>
                <div className="stardust-stat-pill">
                  <span className="pill-label">{colLabels.weather[lang]}</span>
                  <strong className="pill-value cyan-val">{fmtNum(tier.weatherBoost)}</strong>
                </div>
                <div className="stardust-stat-pill">
                  <span className="pill-label">{colLabels.starPiece[lang]}</span>
                  <strong className="pill-value purple-val">{fmtNum(tier.starPiece)}</strong>
                </div>
                <div className="stardust-stat-pill highlight-both">
                  <span className="pill-label">{colLabels.both[lang]}</span>
                  <strong className="pill-value gold-hundo-text">{fmtNum(tier.both)}</strong>
                </div>
              </div>
            </div>

            <div className="stardust-pokemon-grid">
              {tier.pokemon.map((pkm) => (
                <div key={pkm.name} className="stardust-pokemon-item-card">
                  <div className="stardust-pkm-top">
                    <div className="stardust-pkm-avatar-wrap">
                      <img
                        src={getPokemonIconUrl(pkm.name)}
                        alt={getPokemonName(pkm.name, lang)}
                        className="stardust-pkm-avatar"
                        onError={(e) => handlePokemonImageError(e.currentTarget, pkm.name)}
                        loading="lazy"
                      />
                    </div>
                    <div className="stardust-pkm-identity">
                      <strong className="stardust-pkm-name">{getPokemonName(pkm.name, lang)}</strong>
                      <div className="stardust-weather-badges">
                        {pkm.weather.map((wKey) => (
                          <span key={wKey} className={`stardust-weather-chip weather-${wKey}`}>
                            <span className="weather-emoji">{WEATHER_LABELS[wKey]?.icon}</span>
                            <span>{WEATHER_LABELS[wKey]?.label[lang]}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="stardust-pkm-payout-row">
                    <div className="payout-cell">
                      <span className="payout-label">{colLabels.base[lang]}</span>
                      <span className="payout-val">{fmtNum(tier.base)}</span>
                    </div>
                    <div className="payout-cell">
                      <span className="payout-label">{colLabels.weather[lang]}</span>
                      <span className="payout-val cyan-val">{fmtNum(tier.weatherBoost)}</span>
                    </div>
                    <div className="payout-cell">
                      <span className="payout-label">{colLabels.starPiece[lang]}</span>
                      <span className="payout-val purple-val">{fmtNum(tier.starPiece)}</span>
                    </div>
                    <div className="payout-cell best-cell">
                      <span className="payout-label">{colLabels.both[lang]}</span>
                      <span className="payout-val gold-hundo-text">{fmtNum(tier.both)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 1-Click Search Operators */}
      <div className="dust-card-panel">
        <div className="panel-title-bar">
          <Copy size={20} color="#facc15" />
          <h3>
            {lang === 'cs' ? 'Vyhledávací Řetězce pro Všechny Extra Stardust Druhy' :
             lang === 'ja' ? 'ほしのすな増量ポケモン全種一括検索コマンド' :
             lang === 'ru' ? 'Поисковые строки для всех покемонов с пылью' :
             'All Extra Stardust Species Search Operators'}
          </h3>
        </div>

        <div className="dust-searches-grid">
          <div className="search-code-card">
            <div className="search-meta">
              <strong>{allDustSearchQuery}</strong>
              <span>{uiText.searchDesc[lang]}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopy(allDustSearchQuery, 'alldust')}
            >
              {copiedKey === 'alldust' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'alldust' ? uiText.copied[lang] : uiText.copy[lang]}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
