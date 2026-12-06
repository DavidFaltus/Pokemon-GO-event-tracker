'use client';

import React, { useState, useMemo } from 'react';
import type { Language } from '../data/translations';
import {
  Globe,
  Search,
  MapPin,
  Compass,
  Copy,
  Check,
  Layers,
  Sparkles,
  Zap,
  Info
} from 'lucide-react';
import { getPokemonIconUrl, handlePokemonImageError } from '../utils/imageResolver';
import { REGIONAL_POKEMON_WIDGET_DATA as REGIONAL_POKEMON_DATA } from '../data/pokemonSpecialTraits';
import './RegionalPokemonInteractiveWidget.css';

interface RegionalPokemonInteractiveWidgetProps {
  lang: Language;
}

const FILTER_TABS = [
  { id: 'all', label: { cs: '🌐 Všechny', en: '🌐 All', ja: '🌐 すべて', ru: '🌐 Все' } },
  { id: 'europe', label: { cs: '🇪🇺 Evropa & UK', en: '🇪🇺 Europe & UK', ja: '🇪🇺 ヨーロッパ', ru: '🇪🇺 Европа' } },
  { id: 'north-america', label: { cs: '🇺🇸 Severní Amerika', en: '🇺🇸 North America', ja: '🇺🇸 北米', ru: '🇺🇸 Сев. Америка' } },
  { id: 'latin-america', label: { cs: '🇧🇷 Latinská Amerika', en: '🇧🇷 Latin America', ja: '🇧🇷 中南米', ru: '🇧🇷 Лат. Америка' } },
  { id: 'asia-oceania', label: { cs: '🇯🇵 Asie & Austrálie', en: '🇯🇵 Asia & Oceania', ja: '🇯🇵 アジア・豪州', ru: '🇯🇵 Азия и Океания' } },
  { id: 'africa', label: { cs: '🌍 Afrika & Středomoří', en: '🌍 Africa & Med', ja: '🌍 アフリカ・地中海', ru: '🌍 Африка' } },
  { id: 'hemisphere', label: { cs: '🔄 Polokoule & Páry', en: '🔄 Hemisphere Pairs', ja: '🔄 半球ローテーション', ru: '🔄 Полушария' } },
];

export const RegionalPokemonInteractiveWidget: React.FC<RegionalPokemonInteractiveWidgetProps> = ({ lang }) => {
  const [regionalFilter, setRegionalFilter] = useState<string>('all');
  const [regionalSearch, setRegionalSearch] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const visiblePokemon = useMemo(() => {
    return REGIONAL_POKEMON_DATA.filter(p => {
      const matchesCategory = regionalFilter === 'all' || p.region === regionalFilter;
      if (!matchesCategory) return false;
      if (!regionalSearch.trim()) return true;
      const q = regionalSearch.toLowerCase().trim();
      const nameMatch = p.name.toLowerCase().includes(q);
      const areaMatch = (p.area[lang] || p.area.en || '').toLowerCase().includes(q);
      const noteMatch = (p.note[lang] || p.note.en || '').toLowerCase().includes(q);
      return nameMatch || areaMatch || noteMatch;
    });
  }, [regionalFilter, regionalSearch, lang]);

  return (
    <div className="regional-interactive-widget-container">
      {/* Hero Header */}
      <div className="regional-widget-hero">
        <div className="regional-hero-badge">
          <Globe size={16} />
          <span>WORLDWIDE REGIONAL ATLAS & TRAVEL DATABASE</span>
        </div>
        <h2>
          {lang === 'cs' ? 'Atlas Regionálních Pokémonů v Pokémon GO (2026)' :
           lang === 'ja' ? '地域限定ポケモン完全図鑑・生息地マップ (2026)' :
           lang === 'ru' ? 'Атлас региональных покемонов в Pokémon GO (2026)' :
           'Worldwide Regional Pokémon Atlas & Geographic Guide (2026)'}
        </h2>
        <p>
          {lang === 'cs' ? 'Kompletní přehled všech 26+ regionálních Pokémonů, přesné hranice výskytu, hemisférové rotace a tipy jak získat zahraniční druhy výměnami.' :
           lang === 'ja' ? '世界26体以上の地域限定ポケモンの正確な出現エリア、半球ローテーション、旅行時・トレードでの効率的入手方法。' :
           lang === 'ru' ? 'Полный список 26+ региональных покемонов, географические границы спавна, ротации полушарий и советы по трейдам.' :
           'Comprehensive index of all 26+ regional exclusive Pokémon, continental boundaries, hemisphere pair rotations, and trade tips.'}
        </p>

        {/* Travel & Trade Pro-Tip Banner */}
        <div className="regional-trade-banner">
          <Zap size={18} color="#facc15" />
          <div className="banner-text">
            <strong>
              {lang === 'cs' ? '✈️ PRAVIDLO PRO CESTOVATELE (DISTANCE TRADE XL):' :
               lang === 'ja' ? '✈️ 旅行者・長距離交換の黄金ルール（アメXL確定）：' :
               lang === 'ru' ? '✈️ ПРАВИЛО ДЛЯ ПУТЕШЕСТВЕННИКОВ (DISTANCE TRADE XL):' :
               '✈️ TRAVELER & AIRPORT PRO-TIP (DISTANCE TRADE CANDY XL):'}
            </strong>
            <span>
              {lang === 'cs' ? 'Kdykoliv letíte do zahraničí, chyťte desítky místních Pokémonů! Při výměně s přáteli doma (100+ km) obdržíte VY I VÁŠ PŘÍTEL garantované 1× Candy XL a 3× Candy za každý trade.' :
               'Whenever traveling 100+ km away, stock up on local common spawns! Trading them back home awards BOTH players 1 guaranteed Candy XL and 3 bonus Candies.'}
            </span>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="regional-controls-card">
        <div className="regional-search-bar">
          <Search size={18} className="regional-search-icon" />
          <input
            type="text"
            placeholder={lang === 'cs' ? 'Hledat Pokémona, stát nebo město (např. Tauros, Paříž, Japonsko, Klefki)...' :
                         lang === 'ja' ? 'ポケモン名、国、都市で検索（例：バリヤード、パリ、日本、クレッフィ）...' :
                         lang === 'ru' ? 'Поиск покемона, страны или города...' :
                         'Search Pokémon, country, or city (e.g. Tauros, Paris, Japan, Klefki)...'}
            value={regionalSearch}
            onChange={e => setRegionalSearch(e.target.value)}
            className="regional-search-input"
          />
          {regionalSearch && (
            <button
              type="button"
              className="regional-search-clear"
              onClick={() => setRegionalSearch('')}
            >
              ✕
            </button>
          )}
        </div>

        <div className="regional-filter-tabs">
          {FILTER_TABS.map(tab => (
            <button
              key={tab.id}
              className={`regional-tab-btn ${regionalFilter === tab.id ? 'active' : ''}`}
              onClick={() => setRegionalFilter(tab.id)}
            >
              {tab.label[lang] || tab.label.en}
            </button>
          ))}
        </div>

        <div className="regional-results-bar">
          <span>{lang === 'cs' ? `Zobrazeno ${visiblePokemon.length} regionálních Pokémonů` : `Showing ${visiblePokemon.length} regional Pokémon`}</span>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="regional-cards-grid">
        {visiblePokemon.map((p, idx) => (
          <div key={idx} className="regional-card">
            <div className="regional-card-header">
              <div className="regional-card-avatar">
                <img
                  src={getPokemonIconUrl(p.name)}
                  alt={p.name}
                  onError={(e) => handlePokemonImageError(e.currentTarget, p.name)}
                  loading="lazy"
                />
              </div>
              <div className="regional-card-meta">
                <div className="regional-card-title-row">
                  <h4>{p.name.replace('-', ' ')}</h4>
                  <span className="regional-flag-pill" title={p.area[lang] || p.area.en}>{p.emoji}</span>
                </div>
                <div className="regional-badges-row">
                  <span className="regional-gen-pill">{p.gen}</span>
                  <span className="regional-method-pill">{p.method[lang] || p.method.en}</span>
                </div>
              </div>
            </div>

            <div className="regional-card-body">
              <div className="regional-card-location">
                <MapPin size={14} color="#38bdf8" />
                <span className="location-text">{p.area[lang] || p.area.en}</span>
              </div>
              <p className="regional-card-note">{p.note[lang] || p.note.en}</p>
            </div>
          </div>
        ))}
      </div>

      {visiblePokemon.length === 0 && (
        <div className="regional-empty-state">
          <span>🔍</span>
          <p>{lang === 'cs' ? 'Žádný regionální Pokémon neodpovídá zadanému filtru.' : 'No regional Pokémon matches your filter.'}</p>
        </div>
      )}

      {/* 1-Click Search Operators Panel */}
      <div className="regional-search-panel">
        <div className="panel-title-row">
          <Copy size={18} color="#facc15" />
          <h3>
            {lang === 'cs' ? '1-Click Vyhledávací Filtry pro Batoh & Výměny' :
             lang === 'ja' ? '地域限定・長距離トレード用検索コマンド' :
             lang === 'ru' ? 'Быстрые поисковые фильтры для трейдов' :
             '1-Click Regional & Distance Trade In-Game Search Strings'}
          </h3>
        </div>

        <div className="search-buttons-grid">
          <div className="search-action-card">
            <div className="search-info">
              <code>distance100-</code>
              <span>{lang === 'cs' ? 'Pokémoni chycení 100+ km daleko (garantovaná Candy XL při trade)' : 'Pokémon caught 100+ km away for guaranteed Candy XL trades'}</span>
            </div>
            <button
              type="button"
              className="copy-chip-btn"
              onClick={() => handleCopy('distance100-', 'dist100')}
            >
              {copiedKey === 'dist100' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'dist100' ? (lang === 'cs' ? 'Zkopírováno!' : 'Copied!') : (lang === 'cs' ? 'Kopírovat' : 'Copy')}</span>
            </button>
          </div>

          <div className="search-action-card">
            <div className="search-info">
              <code>mime-jr,klefki,tauros,heracross,corsola,relicanth</code>
              <span>{lang === 'cs' ? 'Rychlá kontrola nejžádanějších regionálů v batohu' : 'Quick check for top coveted regional trade specimens'}</span>
            </div>
            <button
              type="button"
              className="copy-chip-btn"
              onClick={() => handleCopy('mime-jr,klefki,tauros,heracross,corsola,relicanth', 'topregionals')}
            >
              {copiedKey === 'topregionals' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'topregionals' ? (lang === 'cs' ? 'Zkopírováno!' : 'Copied!') : (lang === 'cs' ? 'Kopírovat' : 'Copy')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
