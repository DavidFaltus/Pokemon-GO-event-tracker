import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import './AdminPanelView.css';
import type { Language } from '../data/translations';
import { API_BASE_URL, apiFetch } from '../config';
import {
  ArrowLeft, Lock, Plus, Trash2, Save, AlertTriangle, CheckCircle,
  EyeOff, Search, Edit, Database, Upload, RefreshCw, Server,
  Image, PackageOpen, ChevronDown, ChevronUp, X, FileJson, Zap,
  Star, Egg, Swords, Gift, Download, FileText, Sparkles, ExternalLink,
  Share2, Send, Copy, Check, Filter, Calendar, RotateCcw, Users,
  BookOpen, Eye, ArrowUp, ArrowDown, Shield, Trophy, Globe, MapPin, Clock, Award, Target, Gamepad2
} from 'lucide-react';
import { AdminPokedleStatsTab } from './AdminPokedleStatsTab';
import { GUIDES_DATA, type GuideArticle, type GuideSection } from '../data/guidesData';
import { EventCard } from './EventCard';
import type { EventData } from './EventCard';
import { MonthSummaryInfographic } from './MonthSummaryInfographic';
import { EventInfographicRouter } from './EventInfographicRouter';
import { useDynamicEventDetails } from '../hooks/useDynamicEventDetails';
import { resolveSpecialEventDetails } from '../data/specialEvents';
import { markBrowserAsAdminExcluded } from '../utils/analytics';
import { getPokemonIconUrl, resolveImage, setPokemonIconOverrides, setCustomCostumeOverrides, type CustomCostumeEntry } from '../utils/imageResolver';
import { normalizeCostumeSlug } from '../utils/costumeVisualResolver';
import { safeStorage } from '../utils/safeStorage';
import { copyTextToClipboard } from '../utils/clipboard';
import { sanitizeHref } from '../utils/safeUrl';

function isPokemonGoLiveUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const hostname = parsed.hostname.toLowerCase();
    return hostname === 'pokemongolive.com' || hostname.endsWith('.pokemongolive.com');
  } catch {
    return false;
  }
}

interface AdminPanelViewProps {
  lang: Language;
  onBack: () => void;
}

export interface AdminGuideArticle extends GuideArticle {
  isCustom?: boolean;
  isModified?: boolean;
  isHidden?: boolean;
}

const GUIDE_AVAILABLE_ICONS = [
  'BookOpen', 'Target', 'Shield', 'Swords', 'Calendar',
  'Sparkles', 'Trophy', 'Globe', 'MapPin', 'Clock', 'Award'
];

const GUIDE_CATEGORY_SUGGESTIONS = [
  'Legendární průvodci & Denní mechaniky',
  'Základy & Mechaniky',
  'PvP & Bojové mechaniky',
  'Týmové úkoly & Výzvy',
  'Regionální & Zvláštní formy',
  'Pokročilé mechaniky & IV',
  'Vývoj & Speciální úkoly',
  'Eventové speciality'
];

export const formatLocalizedString = (val: any, targetLang: Language = 'cs'): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    if (val[targetLang]) return String(val[targetLang]);
    if (val.cs) return String(val.cs);
    if (val.en) return String(val.en);
    return JSON.stringify(val);
  }
  return String(val);
};

interface CustomEventOverride {
  eventID: string;
  name: string;
  eventType: string;
  heading: string;
  link: string;
  officialLink?: string;
  secondaryLink?: string;
  image: string;
  icon?: string;
  start: string;
  end: string;
  extraData?: any;
  isDeleted?: boolean;
  isCustom?: boolean;
}

// ---- Structured Extra Data ----
interface PokemonEntry {
  name: string;
  isShinyAvailable?: boolean;
  canBeShiny?: boolean;
  image?: string;
}
interface EggGroup {
  distance: string;
  contents: PokemonEntry[];
}
interface RaidBoss {
  name: string;
  canBeShiny?: boolean;
  image?: string;
}

const POPULAR_POKEMON_SUGGESTIONS = [
  'Pikachu', 'Necrozma', 'Zekrom', 'Frigibax', 'Charizard',
  'Lucario', 'Gengar', 'Rayquaza', 'Mewtwo', 'Groudon',
  'Beldum', 'Bagon', 'Larvitar', 'Jangmo-o', 'Ditto'
];

// ---- Inline Pokemon Icon Picker ----
const PokemonIconPicker: React.FC<{
  value: string;
  onChange: (name: string) => void;
  placeholder?: string;
  onEditIcon?: (name: string) => void;
}> = ({ value, onChange, placeholder = 'Pokémon name...', onEditIcon }) => {
  const [showChips, setShowChips] = useState(false);
  const iconUrl = value.trim() ? getPokemonIconUrl(value.trim()) : null;

  return (
    <div className="poke-icon-picker-container" style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
      <div className="poke-icon-picker" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        {iconUrl && (
          <img
            src={iconUrl}
            alt={value}
            className="poke-picker-preview"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setShowChips(true)}
          placeholder={placeholder}
          className="poke-picker-input"
          style={{ flex: 1 }}
        />
        {value.trim() && onEditIcon && (
          <button
            type="button"
            onClick={() => onEditIcon(value)}
            style={{
              padding: '4px 8px',
              fontSize: '0.72rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'rgba(42, 117, 187, 0.15)',
              color: '#4FC3F7',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap'
            }}
            title="Změnit ikonu/sprite tohoto Pokémona"
          >
            <Sparkles size={12} /> Změnit ikonu
          </button>
        )}
      </div>
      {showChips && (
        <div className="poke-chip-suggestions" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
          {POPULAR_POKEMON_SUGGESTIONS.slice(0, 7).map(name => (
            <button
              key={name}
              type="button"
              onClick={() => { onChange(name); setShowChips(false); }}
              style={{
                fontSize: '0.68rem',
                padding: '2px 6px',
                borderRadius: '6px',
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#cbd5e1',
                cursor: 'pointer'
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ---- Structured Section Editor ----
const StructuredEditor: React.FC<{
  data: any;
  onChange: (data: any) => void;
  lang: Language;
  onEditIcon?: (name: string) => void;
}> = ({ data, onChange, lang, onEditIcon }) => {
  const safe = data || {};

  // Bonuses
  const bonuses: string[] = safe.bonuses || [];
  const setBonuses = (b: string[]) => onChange({ ...safe, bonuses: b });

  // Spawns
  const spawns: PokemonEntry[] = safe.spawns || [];
  const setSpawns = (s: PokemonEntry[]) => onChange({ ...safe, spawns: s });

  // Helper to extract raid bosses list from any format
  const getRawRaidBosses = (dataObj: any): RaidBoss[] => {
    if (!dataObj) return [];
    let list: any[] = [];
    if (Array.isArray(dataObj.raidbattles?.bosses)) {
      list = dataObj.raidbattles.bosses;
    } else if (Array.isArray(dataObj.raids)) {
      list = dataObj.raids;
    } else if (Array.isArray(dataObj.raidBosses)) {
      list = dataObj.raidBosses;
    } else if (Array.isArray(dataObj.bosses)) {
      list = dataObj.bosses;
    } else if (dataObj.raidbattles?.tiers && typeof dataObj.raidbattles.tiers === 'object') {
      Object.values(dataObj.raidbattles.tiers).forEach((tb: any) => {
        if (Array.isArray(tb)) list.push(...tb);
      });
    }

    const normalized: RaidBoss[] = [];
    list.forEach((item: any) => {
      if (typeof item === 'string') {
        if (item.includes(',')) {
          item.split(',').forEach(subName => {
            const trimmed = subName.trim();
            if (trimmed) normalized.push({ name: trimmed, canBeShiny: false });
          });
        } else {
          const trimmed = item.trim();
          if (trimmed) normalized.push({ name: trimmed, canBeShiny: false });
        }
      } else if (item && typeof item === 'object') {
        const nameVal = typeof item.name === 'object' ? (item.name.en || item.name.cs || '') : (item.name || '');
        if (typeof nameVal === 'string' && nameVal.includes(',') && !item.isSingle) {
          nameVal.split(',').forEach((subName: string) => {
            const trimmed = subName.trim();
            if (trimmed) normalized.push({ ...item, name: trimmed, canBeShiny: item.canBeShiny ?? false });
          });
        } else {
          normalized.push({ ...item, name: nameVal, canBeShiny: item.canBeShiny ?? false });
        }
      }
    });
    return normalized;
  };

  // Raids
  const raidBosses: RaidBoss[] = getRawRaidBosses(safe);
  const setRaidBosses = (r: RaidBoss[]) => onChange({
    ...safe,
    raidbattles: { ...(safe.raidbattles || {}), bosses: r },
    raids: r,
    bosses: r
  });

  // Eggs
  const eggGroups: EggGroup[] = safe.eggs || [];
  const setEggGroups = (e: EggGroup[]) => onChange({ ...safe, eggs: e });

  // Featured Pokémon
  const featured: PokemonEntry[] = safe.featured || [];
  const setFeatured = (f: PokemonEntry[]) => onChange({ ...safe, featured: f });

  return (
    <div className="structured-editor">
      {/* BONUSES */}
      <div className="se-section">
        <div className="se-section-header">
          <Gift size={14} />
          <span>{lang === 'cs' ? 'Bonusy' : 'Bonuses'}</span>
          <button
            type="button"
            className="se-add-btn"
            onClick={() => setBonuses([...bonuses, ''])}
          >
            <Plus size={12} /> {lang === 'cs' ? 'Přidat' : 'Add'}
          </button>
        </div>
        <div className="se-items-list">
          {bonuses.map((b, i) => (
            <div key={i} className="se-text-row">
              <input
                type="text"
                value={formatLocalizedString(b, lang)}
                onChange={(e) => {
                  const nb = [...bonuses];
                  nb[i] = e.target.value;
                  setBonuses(nb);
                }}
                placeholder={lang === 'cs' ? 'Popis bonusu...' : 'Bonus description...'}
                className="se-text-input"
              />
              <button type="button" className="se-remove-btn" onClick={() => setBonuses(bonuses.filter((_, j) => j !== i))}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* WILD SPAWNS */}
      <div className="se-section">
        <div className="se-section-header">
          <Star size={14} />
          <span>{lang === 'cs' ? 'Divoké spawny' : 'Wild Spawns'}</span>
          <button type="button" className="se-add-btn" onClick={() => setSpawns([...spawns, { name: '', isShinyAvailable: false }])}>
            <Plus size={12} /> {lang === 'cs' ? 'Přidat' : 'Add'}
          </button>
        </div>
        <div className="se-items-list">
          {spawns.map((s, i) => (
            <div key={i} className="se-pokemon-row">
              <PokemonIconPicker
                value={formatLocalizedString(s.name, 'en')}
                onChange={(name) => { const ns = [...spawns]; ns[i] = { ...ns[i], name }; setSpawns(ns); }}
                onEditIcon={onEditIcon}
              />
              <label className="se-shiny-checkbox">
                <input
                  type="checkbox"
                  checked={s.isShinyAvailable || false}
                  onChange={(e) => { const ns = [...spawns]; ns[i] = { ...ns[i], isShinyAvailable: e.target.checked }; setSpawns(ns); }}
                />
                ✨ Shiny
              </label>
              <button type="button" className="se-remove-btn" onClick={() => setSpawns(spawns.filter((_, j) => j !== i))}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* FEATURED POKEMON */}
      <div className="se-section">
        <div className="se-section-header">
          <Zap size={14} />
          <span>{lang === 'cs' ? 'Hlavní Pokémoni' : 'Featured Pokémon'}</span>
          <button type="button" className="se-add-btn" onClick={() => setFeatured([...featured, { name: '', isShinyAvailable: false }])}>
            <Plus size={12} /> {lang === 'cs' ? 'Přidat' : 'Add'}
          </button>
        </div>
        <div className="se-items-list">
          {featured.map((f, i) => (
            <div key={i} className="se-pokemon-row">
              <PokemonIconPicker
                value={formatLocalizedString(f.name, 'en')}
                onChange={(name) => { const nf = [...featured]; nf[i] = { ...nf[i], name }; setFeatured(nf); }}
                onEditIcon={onEditIcon}
              />
              <label className="se-shiny-checkbox">
                <input
                  type="checkbox"
                  checked={f.isShinyAvailable || false}
                  onChange={(e) => { const nf = [...featured]; nf[i] = { ...nf[i], isShinyAvailable: e.target.checked }; setFeatured(nf); }}
                />
                ✨ Shiny
              </label>
              <button type="button" className="se-remove-btn" onClick={() => setFeatured(featured.filter((_, j) => j !== i))}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* RAID BOSSES */}
      <div className="se-section">
        <div className="se-section-header">
          <Swords size={14} />
          <span>{lang === 'cs' ? 'Raid bossové' : 'Raid Bosses'}</span>
          <button type="button" className="se-add-btn" onClick={() => setRaidBosses([...raidBosses, { name: '', canBeShiny: false }])}>
            <Plus size={12} /> {lang === 'cs' ? 'Přidat' : 'Add'}
          </button>
        </div>
        <div className="se-items-list">
          {raidBosses.map((r, i) => (
            <div key={i} className="se-pokemon-row">
              <PokemonIconPicker
                value={formatLocalizedString(r.name, 'en')}
                onChange={(name) => { const nr = [...raidBosses]; nr[i] = { ...nr[i], name }; setRaidBosses(nr); }}
                onEditIcon={onEditIcon}
              />
              <label className="se-shiny-checkbox">
                <input
                  type="checkbox"
                  checked={r.canBeShiny || false}
                  onChange={(e) => { const nr = [...raidBosses]; nr[i] = { ...nr[i], canBeShiny: e.target.checked }; setRaidBosses(nr); }}
                />
                ✨ Shiny
              </label>
              <button type="button" className="se-remove-btn" onClick={() => setRaidBosses(raidBosses.filter((_, j) => j !== i))}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* EGGS */}
      <div className="se-section">
        <div className="se-section-header">
          <Egg size={14} />
          <span>{lang === 'cs' ? 'Vejce' : 'Eggs'}</span>
          <button type="button" className="se-add-btn" onClick={() => setEggGroups([...eggGroups, { distance: '2 km', contents: [] }])}>
            <Plus size={12} /> {lang === 'cs' ? 'Přidat skupinu' : 'Add Group'}
          </button>
        </div>
        <div className="se-items-list">
          {eggGroups.map((g, gi) => (
            <div key={gi} className="se-egg-group">
              <div className="se-egg-group-header">
                <input
                  type="text"
                  value={g.distance}
                  onChange={(e) => {
                    const ng = [...eggGroups];
                    ng[gi] = { ...ng[gi], distance: e.target.value };
                    setEggGroups(ng);
                  }}
                  placeholder="2 km"
                  className="se-egg-distance-input"
                />
                <button type="button" className="se-add-btn-sm" onClick={() => {
                  const ng = [...eggGroups];
                  ng[gi] = { ...ng[gi], contents: [...ng[gi].contents, { name: '', isShinyAvailable: false }] };
                  setEggGroups(ng);
                }}>
                  <Plus size={11} />
                </button>
                <button type="button" className="se-remove-btn" onClick={() => setEggGroups(eggGroups.filter((_, j) => j !== gi))}>
                  <X size={12} />
                </button>
              </div>
              {g.contents.map((c, ci) => (
                <div key={ci} className="se-pokemon-row se-egg-content-row">
                  <PokemonIconPicker
                    value={c.name}
                    onChange={(name) => {
                      const ng = [...eggGroups];
                      const nc = [...ng[gi].contents];
                      nc[ci] = { ...nc[ci], name };
                      ng[gi] = { ...ng[gi], contents: nc };
                      setEggGroups(ng);
                    }}
                  />
                  <label className="se-shiny-checkbox">
                    <input
                      type="checkbox"
                      checked={c.isShinyAvailable || false}
                      onChange={(e) => {
                        const ng = [...eggGroups];
                        const nc = [...ng[gi].contents];
                        nc[ci] = { ...nc[ci], isShinyAvailable: e.target.checked };
                        ng[gi] = { ...ng[gi], contents: nc };
                        setEggGroups(ng);
                      }}
                    />
                    ✨ Shiny
                  </label>
                  <button type="button" className="se-remove-btn" onClick={() => {
                    const ng = [...eggGroups];
                    ng[gi] = { ...ng[gi], contents: ng[gi].contents.filter((_, j) => j !== ci) };
                    setEggGroups(ng);
                  }}>
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const PRESET_BACKGROUNDS = [
  { label: '⚡ Raid Hour', url: '/images/banners/raid-hour.svg' },
  { label: '🚀 GO Rocket', url: '/images/banners/rocket.svg' },
  { label: '🎈 Community Day', url: '/images/banners/community-day.svg' },
  { label: '💡 Spotlight Hour', url: '/images/banners/spotlight.svg' },
  { label: '✨ Mega / Primal', url: '/images/banners/mega.svg' },
  { label: '⚔️ Max Battle', url: '/images/banners/max-battle.svg' },
  { label: '📅 Default Event', url: '/images/banners/default.svg' },
];

const MONTH_OPTIONS_CS = [
  { value: '0', label: 'Leden' },
  { value: '1', label: 'Únor' },
  { value: '2', label: 'Březen' },
  { value: '3', label: 'Duben' },
  { value: '4', label: 'Květen' },
  { value: '5', label: 'Červen' },
  { value: '6', label: 'Červenec' },
  { value: '7', label: 'Srpen' },
  { value: '8', label: 'Září' },
  { value: '9', label: 'Říjen' },
  { value: '10', label: 'Listopad' },
  { value: '11', label: 'Prosinec' }
];

const MONTH_OPTIONS_EN = [
  { value: '0', label: 'January' },
  { value: '1', label: 'February' },
  { value: '2', label: 'March' },
  { value: '3', label: 'April' },
  { value: '4', label: 'May' },
  { value: '5', label: 'June' },
  { value: '6', label: 'July' },
  { value: '7', label: 'August' },
  { value: '8', label: 'September' },
  { value: '9', label: 'October' },
  { value: '10', label: 'November' },
  { value: '11', label: 'December' }
];

const generateSocialCaption = (event: EventData, lang: Language): string => {
  const nameStr = formatLocalizedString(event.name, lang);
  const typeStr = event.eventType || 'Event';
  const startStr = new Date(event.start).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const endStr = new Date(event.end).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const cleanType = typeStr.replace(/[^a-zA-Z0-9]/g, '');
  const cleanName = nameStr.replace(/[^a-zA-Z0-9]/g, '');

  if (lang === 'cs') {
    return `🎉 Událost: ${nameStr} v Pokémon GO! 📱\n\n📅 Trvání: ${startStr} – ${endStr}\n⚡ Typ události: ${typeStr}\n\n✨ Sleduj podrobného průvodce, bossy v raidech, bonusy a nejlepší counters přímo v naší aplikaci!\n👉 https://pogoevents.app\n\n#PokemonGO #PogoEvents #Pokemon #GottaCatchEmAll #${cleanType} #${cleanName} #PokemonGOCzech #PogoCS`;
  }

  return `🎉 Event: ${nameStr} in Pokémon GO! 📱\n\n📅 Date: ${startStr} – ${endStr}\n⚡ Category: ${typeStr}\n\n✨ Check full event guide, raid bosses, counters, and bonuses in our app!\n👉 https://pogoevents.app\n\n#PokemonGO #PogoEvents #Pokemon #GottaCatchEmAll #${cleanType} #${cleanName}`;
};

// ============================================================
// Monthly Schedule Manager types, helpers & localization
// ============================================================

export interface MonthlyScheduleData {
  spotlightHours: Array<{ date: string; pokemon: string; bonusEn: string; canBeShiny?: boolean }>;
  raidHours: Array<{ date: string; bosses: string[]; canBeShiny?: boolean }>;
  maxMondays: Array<{ date: string; pokemon: string; canBeShiny?: boolean }>;
  raidRotations: Array<{ start: string; end: string; tier: '5' | 'mega' | 'shadow-5'; bosses: string[]; canBeShiny?: boolean }>;
}

interface MonthlyScheduleDraft {
  spotlightHours: Array<{ date: string; pokemon: string; bonusEn: string; canBeShiny: boolean }>;
  raidHours: Array<{ date: string; bossesText: string; canBeShiny: boolean }>;
  maxMondays: Array<{ date: string; pokemon: string; canBeShiny: boolean }>;
  raidRotations: Array<{ start: string; end: string; tier: '5' | 'mega' | 'shadow-5'; bossesText: string; canBeShiny: boolean }>;
}

type RotationSubTab = 'monthly-schedule' | 'raids' | 'rocket' | 'eggs' | 'research' | 'reports';

const EMPTY_MONTHLY_SCHEDULE_DRAFT: MonthlyScheduleDraft = {
  spotlightHours: [],
  raidHours: [],
  maxMondays: [],
  raidRotations: [],
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const SPOTLIGHT_BONUS_SUGGESTIONS = [
  '2× Catch Stardust',
  '2× Catch XP',
  '2× Catch Candy',
  '2× Transfer Candy',
  '2× Evolution XP',
];

const splitBossNames = (text: string): string[] =>
  text
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);

const normalizeIsoDateInput = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : trimmed;
};

const toMonthlyScheduleDraft = (raw?: Partial<MonthlyScheduleData> | null): MonthlyScheduleDraft => {
  if (!raw || typeof raw !== 'object') {
    return {
      spotlightHours: [],
      raidHours: [],
      maxMondays: [],
      raidRotations: [],
    };
  }
  return {
    spotlightHours: Array.isArray(raw.spotlightHours)
      ? raw.spotlightHours.map((item) => ({
          date: normalizeIsoDateInput(item?.date),
          pokemon: typeof item?.pokemon === 'string' ? item.pokemon : '',
          bonusEn: typeof item?.bonusEn === 'string' ? item.bonusEn : '',
          canBeShiny: Boolean(item?.canBeShiny),
        }))
      : [],
    raidHours: Array.isArray(raw.raidHours)
      ? raw.raidHours.map((item) => ({
          date: normalizeIsoDateInput(item?.date),
          bossesText: Array.isArray(item?.bosses) ? item.bosses.join(', ') : '',
          canBeShiny: Boolean(item?.canBeShiny),
        }))
      : [],
    maxMondays: Array.isArray(raw.maxMondays)
      ? raw.maxMondays.map((item) => ({
          date: normalizeIsoDateInput(item?.date),
          pokemon: typeof item?.pokemon === 'string' ? item.pokemon : '',
          canBeShiny: Boolean(item?.canBeShiny),
        }))
      : [],
    raidRotations: Array.isArray(raw.raidRotations)
      ? raw.raidRotations.map((item) => ({
          start: normalizeIsoDateInput(item?.start),
          end: normalizeIsoDateInput(item?.end),
          tier: item?.tier === 'mega' || item?.tier === 'shadow-5' ? item.tier : '5',
          bossesText: Array.isArray(item?.bosses) ? item.bosses.join(', ') : '',
          canBeShiny: Boolean(item?.canBeShiny),
        }))
      : [],
  };
};

const fromMonthlyScheduleDraft = (draft: MonthlyScheduleDraft): MonthlyScheduleData => ({
  spotlightHours: draft.spotlightHours
    .map((row) => ({
      date: normalizeIsoDateInput(row.date),
      pokemon: row.pokemon.trim(),
      bonusEn: row.bonusEn.trim(),
      canBeShiny: row.canBeShiny,
    }))
    .filter((row) => row.date || row.pokemon || row.bonusEn),
  raidHours: draft.raidHours
    .map((row) => ({
      date: normalizeIsoDateInput(row.date),
      bosses: splitBossNames(row.bossesText),
      canBeShiny: row.canBeShiny,
    }))
    .filter((row) => row.date || row.bosses.length > 0),
  maxMondays: draft.maxMondays
    .map((row) => ({
      date: normalizeIsoDateInput(row.date),
      pokemon: row.pokemon.trim(),
      canBeShiny: row.canBeShiny,
    }))
    .filter((row) => row.date || row.pokemon),
  raidRotations: draft.raidRotations
    .map((row) => ({
      start: normalizeIsoDateInput(row.start),
      end: normalizeIsoDateInput(row.end),
      tier: row.tier,
      bosses: splitBossNames(row.bossesText),
      canBeShiny: row.canBeShiny,
    }))
    .filter((row) => row.start || row.end || row.bosses.length > 0),
});

const getNextScheduleDate = (existingDates: string[], targetWeekday: number): string => {
  const valid = existingDates
    .map((d) => d.trim())
    .filter((d) => ISO_DATE_RE.test(d))
    .sort();
  if (valid.length > 0) {
    const last = new Date(`${valid[valid.length - 1]}T12:00:00Z`);
    if (!Number.isNaN(last.getTime())) {
      last.setUTCDate(last.getUTCDate() + 7);
      return last.toISOString().slice(0, 10);
    }
  }
  const now = new Date();
  const diff = (targetWeekday - now.getDay() + 7) % 7;
  now.setDate(now.getDate() + (diff === 0 ? 7 : diff));
  return now.toISOString().slice(0, 10);
};

const getNextRotationRange = (existingEnds: string[]): { start: string; end: string } => {
  const valid = existingEnds
    .map((d) => d.trim())
    .filter((d) => ISO_DATE_RE.test(d))
    .sort();
  const startDt = valid.length > 0 ? new Date(`${valid[valid.length - 1]}T12:00:00Z`) : new Date();
  if (Number.isNaN(startDt.getTime())) {
    const fallbackStart = new Date();
    const fallbackEnd = new Date(fallbackStart);
    fallbackEnd.setDate(fallbackEnd.getDate() + 7);
    return { start: fallbackStart.toISOString().slice(0, 10), end: fallbackEnd.toISOString().slice(0, 10) };
  }
  const endDt = new Date(startDt);
  endDt.setUTCDate(endDt.getUTCDate() + 7);
  return { start: startDt.toISOString().slice(0, 10), end: endDt.toISOString().slice(0, 10) };
};

interface MonthlyScheduleLabels {
  subTabMonthly: string;
  subTabReports: string;
  title: string;
  subtitle: string;
  quickImportTitle: string;
  quickImportDesc: string;
  quickImportPlaceholder: string;
  parseBtn: string;
  parsingBtn: string;
  clearBtn: string;
  saveBtn: string;
  savingBtn: string;
  reloadBtn: string;
  loading: string;
  unsavedBadge: string;
  addRow: string;
  emptyRows: string;
  spotlightTitle: string;
  spotlightTiming: string;
  raidHoursTitle: string;
  raidHoursTiming: string;
  maxMondaysTitle: string;
  maxMondaysTiming: string;
  raidRotationsTitle: string;
  raidRotationsTiming: string;
  colDate: string;
  colStart: string;
  colEnd: string;
  colPokemon: string;
  colBonusEn: string;
  colBosses: string;
  colTier: string;
  colShiny: string;
  tier5: string;
  tierMega: string;
  tierShadow5: string;
  placeholderPokemon: string;
  placeholderMaxPokemon: string;
  placeholderBonus: string;
  placeholderBosses: string;
  deleteRowTitle: string;
  savedMsg: (count: number) => string;
  parsedMsg: (s: number, r: number, m: number, rot: number) => string;
  emptyTextError: string;
  invalidRowError: (section: string, rowNum: number) => string;
}

const MONTHLY_SCHEDULE_I18N: Record<Language, MonthlyScheduleLabels> = {
  cs: {
    subTabMonthly: 'Měsíční rozvrh',
    subTabReports: 'Hlášení',
    title: 'Měsíční rozvrh (Pravidelné týdenní eventy)',
    subtitle: 'Spravujte Spotlight Hours, Raid Hours, Max Mondays a Raid Rotace za 1 minutu měsíčně. Uložení automaticky vygeneruje události do kalendáře.',
    quickImportTitle: 'Rychlý import z textu oznámení',
    quickImportDesc: 'Vložte text oficiálního měsíčního oznámení Pokémon GO a klikněte na Rozparsovat text. Tabulky níže se předvyplní ke kontrole před uložením.',
    quickImportPlaceholder: 'Vložte oficiální text měsíčního rozvrhu (Spotlight Hours, Raid Hours, Max Mondays, Five-Star / Mega / Shadow Raids)...',
    parseBtn: 'Rozparsovat text',
    parsingBtn: 'Parsuji...',
    clearBtn: 'Vyčistit',
    saveBtn: 'Uložit měsíční rozvrh',
    savingBtn: 'Ukládám...',
    reloadBtn: 'Znovu načíst',
    loading: 'Načítám měsíční rozvrh...',
    unsavedBadge: 'Neuložené změny',
    addRow: 'Přidat řádek',
    emptyRows: 'Zatím žádné záznamy. Přidejte řádek nebo použijte rychlý import výše.',
    spotlightTitle: 'Spotlight Hours',
    spotlightTiming: 'Úterý 18:00–19:00',
    raidHoursTitle: 'Raid Hours',
    raidHoursTiming: 'Středa 18:00–19:00',
    maxMondaysTitle: 'Max Mondays',
    maxMondaysTiming: 'Pondělí 18:00–19:00',
    raidRotationsTitle: 'Raid Rotace',
    raidRotationsTiming: '5★ / Mega / Shadow 5★',
    colDate: 'Datum',
    colStart: 'Začátek',
    colEnd: 'Konec',
    colPokemon: 'Pokémon',
    colBonusEn: 'Bonus (EN)',
    colBosses: 'Bossové (oddělení čárkou)',
    colTier: 'Tier',
    colShiny: 'Shiny',
    tier5: '5★ Legendární',
    tierMega: 'Mega Raid',
    tierShadow5: 'Shadow 5★',
    placeholderPokemon: 'např. Pikachu',
    placeholderMaxPokemon: 'např. Dynamax Beldum',
    placeholderBonus: 'např. 2× Catch Stardust',
    placeholderBosses: 'např. Zacian, Zamazenta',
    deleteRowTitle: 'Smazat řádek',
    savedMsg: (count) => `Měsíční rozvrh uložen! Syntetizováno ${count} pravidelných eventů.`,
    parsedMsg: (s, r, m, rot) =>
      `Rozparsováno: ${s}× Spotlight, ${r}× Raid Hour, ${m}× Max Monday, ${rot}× Raid Rotace. Zkontrolujte řádky níže a klikněte na Uložit.`,
    emptyTextError: 'Nejprve vložte text měsíčního oznámení k rozparsování.',
    invalidRowError: (section, rowNum) => `Neplatný nebo neúplný řádek #${rowNum} v sekci ${section}. Zkontrolujte datum (YYYY-MM-DD) a Pokémona/bosse.`,
  },
  en: {
    subTabMonthly: 'Monthly Schedule',
    subTabReports: 'Reports',
    title: 'Monthly Schedule (Recurring Weekly Events)',
    subtitle: 'Manage Spotlight Hours, Raid Hours, Max Mondays, and Raid Rotations in 1 minute per month. Saving automatically synthesizes live calendar events.',
    quickImportTitle: 'Quick Text Importer',
    quickImportDesc: 'Paste an official monthly Pokémon GO schedule announcement and click Parse Schedule to prefill the 4 tables below for review before saving.',
    quickImportPlaceholder: 'Paste official monthly schedule announcement text (Spotlight Hours, Raid Hours, Max Mondays, Five-Star / Mega / Shadow Raids)...',
    parseBtn: 'Parse Schedule',
    parsingBtn: 'Parsing...',
    clearBtn: 'Clear',
    saveBtn: 'Save Monthly Schedule',
    savingBtn: 'Saving...',
    reloadBtn: 'Reload',
    loading: 'Loading monthly schedule...',
    unsavedBadge: 'Unsaved changes',
    addRow: 'Add Row',
    emptyRows: 'No entries yet. Add a row or use the Quick Text Importer above.',
    spotlightTitle: 'Spotlight Hours',
    spotlightTiming: 'Tuesdays 18:00–19:00',
    raidHoursTitle: 'Raid Hours',
    raidHoursTiming: 'Wednesdays 18:00–19:00',
    maxMondaysTitle: 'Max Mondays',
    maxMondaysTiming: 'Mondays 18:00–19:00',
    raidRotationsTitle: 'Raid Rotations',
    raidRotationsTiming: '5★ / Mega / Shadow 5★',
    colDate: 'Date',
    colStart: 'Start',
    colEnd: 'End',
    colPokemon: 'Pokémon',
    colBonusEn: 'Bonus (EN)',
    colBosses: 'Bosses (comma-separated)',
    colTier: 'Tier',
    colShiny: 'Shiny',
    tier5: '5★ Legendary',
    tierMega: 'Mega Raid',
    tierShadow5: 'Shadow 5★',
    placeholderPokemon: 'e.g. Pikachu',
    placeholderMaxPokemon: 'e.g. Dynamax Beldum',
    placeholderBonus: 'e.g. 2× Catch Stardust',
    placeholderBosses: 'e.g. Zacian, Zamazenta',
    deleteRowTitle: 'Delete row',
    savedMsg: (count) => `Monthly schedule saved! Synthesized ${count} recurring events.`,
    parsedMsg: (s, r, m, rot) =>
      `Parsed: ${s} Spotlight, ${r} Raid Hours, ${m} Max Mondays, ${rot} Raid Rotations. Review below and click Save.`,
    emptyTextError: 'Please paste a monthly schedule announcement before parsing.',
    invalidRowError: (section, rowNum) => `Incomplete or invalid row #${rowNum} in ${section}. Check the YYYY-MM-DD date and Pokémon/bosses.`,
  },
  ja: {
    subTabMonthly: '月間スケジュール',
    subTabReports: '報告',
    title: '月間スケジュール（定期ウィークリーイベント）',
    subtitle: 'スポットライトアワー、レイドアワー、マックスマンデー、レイドローテーションを月1分で管理。保存するとイベントが自動生成されます。',
    quickImportTitle: '公式テキスト一括インポート',
    quickImportDesc: 'Pokémon GO の公式月間スケジュール発表テキストを貼り付けて「テキストを解析」を押すと、下の4つの表へ自動入力されます。',
    quickImportPlaceholder: '公式の月間スケジュールテキスト（スポットライトアワー、レイドアワー、マックスマンデー、伝説・メガ・シャドウレイドなど）を貼り付けてください...',
    parseBtn: 'テキストを解析',
    parsingBtn: '解析中...',
    clearBtn: 'クリア',
    saveBtn: '月間スケジュールを保存',
    savingBtn: '保存中...',
    reloadBtn: '再読み込み',
    loading: '月間スケジュールを読み込み中...',
    unsavedBadge: '未保存の変更',
    addRow: '行を追加',
    emptyRows: '項目がまだありません。行を追加するか、上のクイックインポートをご利用ください。',
    spotlightTitle: 'スポットライトアワー',
    spotlightTiming: '毎週火曜 18:00–19:00',
    raidHoursTitle: 'レイドアワー',
    raidHoursTiming: '毎週水曜 18:00–19:00',
    maxMondaysTitle: 'マックスマンデー',
    maxMondaysTiming: '毎週月曜 18:00–19:00',
    raidRotationsTitle: 'レイドローテーション',
    raidRotationsTiming: '5★ / メガ / シャドウ5★',
    colDate: '日付',
    colStart: '開始日',
    colEnd: '終了日',
    colPokemon: 'ポケモン',
    colBonusEn: 'ボーナス (EN)',
    colBosses: 'ボス（カンマ区切り）',
    colTier: 'ティア',
    colShiny: '色違い',
    tier5: '5★ 伝説レイド',
    tierMega: 'メガレイド',
    tierShadow5: 'シャドウ5★',
    placeholderPokemon: '例: Pikachu',
    placeholderMaxPokemon: '例: Dynamax Beldum',
    placeholderBonus: '例: 2× Catch Stardust',
    placeholderBosses: '例: Zacian, Zamazenta',
    deleteRowTitle: '行を削除',
    savedMsg: (count) => `月間スケジュールを保存しました！${count} 件の定期イベントを生成しました。`,
    parsedMsg: (s, r, m, rot) =>
      `解析完了: スポットライト ${s}件、レイドアワー ${r}件、マックスマンデー ${m}件、レイドローテーション ${rot}件。内容を確認して保存してください。`,
    emptyTextError: '解析する月間スケジュールテキストを貼り付けてください。',
    invalidRowError: (section, rowNum) => `${section} の ${rowNum} 行目が不完全または無効です。日付 (YYYY-MM-DD) とポケモン名を確認してください。`,
  },
  ru: {
    subTabMonthly: 'Месячный график',
    subTabReports: 'Отчёты',
    title: 'Месячное расписание (Регулярные события)',
    subtitle: 'Управляйте Часами прожектора, Часами рейдов, Макс-понедельниками и ротациями рейдов за 1 минуту в месяц. Сохранение автоматически создаст события.',
    quickImportTitle: 'Быстрый импорт из текста анонса',
    quickImportDesc: 'Вставьте официальный анонс месячного расписания Pokémon GO и нажмите «Распарсить текст», чтобы предзаполнить 4 таблицы для проверки перед сохранением.',
    quickImportPlaceholder: 'Вставьте текст официального месячного расписания (Spotlight Hours, Raid Hours, Max Mondays, 5★ / Mega / Shadow Raids)...',
    parseBtn: 'Распарсить текст',
    parsingBtn: 'Анализ...',
    clearBtn: 'Очистить',
    saveBtn: 'Сохранить расписание',
    savingBtn: 'Сохранение...',
    reloadBtn: 'Обновить',
    loading: 'Загрузка месячного расписания...',
    unsavedBadge: 'Несохранённые изменения',
    addRow: 'Добавить строку',
    emptyRows: 'Записей пока нет. Добавьте строку или используйте быстрый импорт выше.',
    spotlightTitle: 'Spotlight Hours',
    spotlightTiming: 'Вторники 18:00–19:00',
    raidHoursTitle: 'Raid Hours',
    raidHoursTiming: 'Среды 18:00–19:00',
    maxMondaysTitle: 'Max Mondays',
    maxMondaysTiming: 'Понедельники 18:00–19:00',
    raidRotationsTitle: 'Ротации рейдов',
    raidRotationsTiming: '5★ / Мега / Теневые 5★',
    colDate: 'Дата',
    colStart: 'Начало',
    colEnd: 'Конец',
    colPokemon: 'Покемон',
    colBonusEn: 'Бонус (EN)',
    colBosses: 'Боссы (через запятую)',
    colTier: 'Уровень',
    colShiny: 'Шайни',
    tier5: '5★ Легендарный',
    tierMega: 'Мега-рейд',
    tierShadow5: 'Теневой 5★',
    placeholderPokemon: 'напр. Pikachu',
    placeholderMaxPokemon: 'напр. Dynamax Beldum',
    placeholderBonus: 'напр. 2× Catch Stardust',
    placeholderBosses: 'напр. Zacian, Zamazenta',
    deleteRowTitle: 'Удалить строку',
    savedMsg: (count) => `Месячное расписание сохранено! Сгенерировано ${count} регулярных событий.`,
    parsedMsg: (s, r, m, rot) =>
      `Распознано: ${s} Spotlight, ${r} Raid Hours, ${m} Max Mondays, ${rot} ротаций рейдов. Проверьте строки ниже и нажмите «Сохранить».`,
    emptyTextError: 'Сначала вставьте текст месячного расписания для разбора.',
    invalidRowError: (section, rowNum) => `Некорректная или неполная строка #${rowNum} в разделе «${section}». Проверьте дату (YYYY-MM-DD) и имя покемона.`,
  },
};

// ============================================================
// Main AdminPanelView component
// ============================================================

type AdminTab = 'events' | 'guides' | 'raids' | 'rotations' | 'friends' | 'pokedle' | 'social' | 'icons' | 'scraper' | 'import' | 'cache';

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({ lang, onBack }) => {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [password, setPassword] = useState<string>('');
  const [token, setToken] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [adminTab, setAdminTab] = useState<AdminTab>('events');
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);

  // Raid management state
  const [liveRaidBosses, setLiveRaidBosses] = useState<any[]>([]);
  const [raidOverrides, setRaidOverrides] = useState<any[]>([]);
  const [raidReconciliation, setRaidReconciliation] = useState<any | null>(null);
  const [raidTimerArmedFor, setRaidTimerArmedFor] = useState<string | null>(null);
  const [raidsLoading, setRaidsLoading] = useState<boolean>(false);
  const [raidsRefreshing, setRaidsRefreshing] = useState<boolean>(false);
  const [raidMsg, setRaidMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Rotation Manager, Monthly Schedule & Crowdsourced Reports Queue state
  const [rotationSubTab, setRotationSubTab] = useState<RotationSubTab>('monthly-schedule');
  const [rotationCategory, setRotationCategory] = useState<'raids' | 'rocket' | 'eggs' | 'research'>('raids');
  const [rotationJson, setRotationJson] = useState<string>('');
  const [rotationLoading, setRotationLoading] = useState<boolean>(false);
  const [rotationSaving, setRotationSaving] = useState<boolean>(false);
  const [rotationMsg, setRotationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rotationReports, setRotationReports] = useState<any[]>([]);
  const [reportsLoading, setReportsLoading] = useState<boolean>(false);

  // Monthly Schedule Manager state
  const [monthlySchedule, setMonthlySchedule] = useState<MonthlyScheduleDraft>(EMPTY_MONTHLY_SCHEDULE_DRAFT);
  const [monthlyScheduleLoading, setMonthlyScheduleLoading] = useState<boolean>(false);
  const [monthlyScheduleLoaded, setMonthlyScheduleLoaded] = useState<boolean>(false);
  const [monthlyScheduleSaving, setMonthlyScheduleSaving] = useState<boolean>(false);
  const [monthlyScheduleDirty, setMonthlyScheduleDirty] = useState<boolean>(false);
  const [monthlyImportText, setMonthlyImportText] = useState<string>('');
  const [monthlyParsing, setMonthlyParsing] = useState<boolean>(false);

  // Friends management state
  const [adminFriendsList, setAdminFriendsList] = useState<any[]>([]);
  const [friendsLoading, setFriendsLoading] = useState<boolean>(false);
  const [friendsSearchQuery, setFriendsSearchQuery] = useState<string>('');
  const [friendsGcsStatus, setFriendsGcsStatus] = useState<any>(null);
  const [friendsMsg, setFriendsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const friendsFileInputRef = useRef<HTMLInputElement | null>(null);

  // Guides management state
  const [adminGuides, setAdminGuides] = useState<AdminGuideArticle[]>([]);
  const [guidesLoading, setGuidesLoading] = useState<boolean>(false);
  const [guidesSearchQuery, setGuidesSearchQuery] = useState<string>('');
  const [guidesFilter, setGuidesFilter] = useState<'all' | 'custom' | 'modified' | 'hidden'>('all');
  const [selectedGuide, setSelectedGuide] = useState<AdminGuideArticle | null>(null);
  const [guideEditMode, setGuideEditMode] = useState<'visual' | 'json'>('visual');
  const [guideLangTab, setGuideLangTab] = useState<Language>('cs');
  const [guideCopiedSlug, setGuideCopiedSlug] = useState<string | null>(null);
  const [guidesMsg, setGuidesMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const guideHeroFileInputRef = useRef<HTMLInputElement | null>(null);
  const guidesImportFileInputRef = useRef<HTMLInputElement | null>(null);

  // Guide form state
  const [formGuideId, setFormGuideId] = useState<string>('');
  const [formGuideSlug, setFormGuideSlug] = useState<string>('');
  const [formGuideIsCustom, setFormGuideIsCustom] = useState<boolean>(true);
  const [formGuideIsHidden, setFormGuideIsHidden] = useState<boolean>(false);
  const [formGuideFeatured, setFormGuideFeatured] = useState<boolean>(false);
  const [formGuideAuthor, setFormGuideAuthor] = useState<string>('PoGo Events Team');
  const [formGuideReadTime, setFormGuideReadTime] = useState<string>('5 min');
  const [formGuideUpdatedAt, setFormGuideUpdatedAt] = useState<string>('');
  const [formGuideIconName, setFormGuideIconName] = useState<string>('BookOpen');
  const [formGuideImageUrl, setFormGuideImageUrl] = useState<string>('');
  const [formGuideTitle, setFormGuideTitle] = useState<{ cs: string; en: string; ja: string; ru: string }>({ cs: '', en: '', ja: '', ru: '' });
  const [formGuideSubtitle, setFormGuideSubtitle] = useState<{ cs: string; en: string; ja: string; ru: string }>({ cs: '', en: '', ja: '', ru: '' });
  const [formGuideCategory, setFormGuideCategory] = useState<{ cs: string; en: string; ja: string; ru: string }>({ cs: 'Návody & Tipy', en: 'Guides & Tips', ja: 'ガイド', ru: 'Гайды' });
  const [formGuideSections, setFormGuideSections] = useState<GuideSection[]>([]);
  const [formGuideJson, setFormGuideJson] = useState<string>('');
  const [activePokemonChipInput, setActivePokemonChipInput] = useState<{ [sectionIndex: number]: string }>({});

  // Add Custom Raid modal state
  const [showRaidModal, setShowRaidModal] = useState<boolean>(false);
  const [raidFormName, setRaidFormName] = useState<string>('');
  const [raidFormTier, setRaidFormTier] = useState<string>('5');
  const [raidFormCanBeShiny, setRaidFormCanBeShiny] = useState<boolean>(true);
  const [raidFormCpRange, setRaidFormCpRange] = useState<string>('');
  const [raidFormBoostedCpRange, setRaidFormBoostedCpRange] = useState<string>('');
  const [raidFormWeather, setRaidFormWeather] = useState<string>('');
  const [raidFormTypes, setRaidFormTypes] = useState<string>('');
  const [raidFormPlayers, setRaidFormPlayers] = useState<string>('');

  // Social Media tab state
  const [socialSubTab, setSocialSubTab] = useState<'single' | 'summary'>('single');
  const [socialSelectedEventId, setSocialSelectedEventId] = useState<string>('');
  const [socialSearchQuery, setSocialSearchQuery] = useState<string>('');
  const [socialFilterMonth, setSocialFilterMonth] = useState<string>('all');
  const [socialFilterYear, setSocialFilterYear] = useState<string>('all');
  const [socialFilterType, setSocialFilterType] = useState<string>('all');
  const [socialFilterStatus, setSocialFilterStatus] = useState<'all' | 'upcoming' | 'active' | 'past'>('all');
  const [socialWebhookUrl, setSocialWebhookUrl] = useState<string>(() => {
    return safeStorage.getItem('pogo_admin_social_webhook_url') || '';
  });
  const [socialCopied, setSocialCopied] = useState<boolean>(false);
  const [socialSending, setSocialSending] = useState<boolean>(false);
  const [socialSendStatus, setSocialSendStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [generatedSocialCaption, setGeneratedSocialCaption] = useState<string>('');

  // Pokemon Icons tab state
  const pokemonIconFileInputRef = useRef<HTMLInputElement | null>(null);
  const [iconOverrides, setIconOverrides] = useState<Record<string, string>>({});
  const [iconSearchQuery, setIconSearchQuery] = useState<string>('');
  const [editingPokemonName, setEditingPokemonName] = useState<string>('');
  const [editingPokemonUrl, setEditingPokemonUrl] = useState<string>('');
  const [iconsLoading, setIconsLoading] = useState<boolean>(false);
  const [iconsSaving, setIconsSaving] = useState<boolean>(false);
  const [iconsMsg, setIconsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Costume Photo Registry state (Option B: /api/costumes & /api/admin/costumes)
  const costumeFileInputRef = useRef<HTMLInputElement | null>(null);
  const costumeShinyFileInputRef = useRef<HTMLInputElement | null>(null);
  const [costumeOverrides, setCostumeOverrides] = useState<Record<string, CustomCostumeEntry>>({});
  const [costumeDexId, setCostumeDexId] = useState<string>('185');
  const [costumeSlug, setCostumeSlug] = useState<string>('holiday-attire');
  const [costumeLabel, setCostumeLabel] = useState<string>('Holiday Attire');
  const [costumeDebutEvent, setCostumeDebutEvent] = useState<string>('');
  const [costumeImageUrl, setCostumeImageUrl] = useState<string>('');
  const [costumeImageBase64, setCostumeImageBase64] = useState<string>('');
  const [costumeShinyUrl, setCostumeShinyUrl] = useState<string>('');
  const [costumeShinyBase64, setCostumeShinyBase64] = useState<string>('');
  const [costumeSaving, setCostumeSaving] = useState<boolean>(false);
  const [costumeMsg, setCostumeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Events state
  const [scrapedEvents, setScrapedEvents] = useState<EventData[]>([]);
  const [customOverrides, setCustomOverrides] = useState<CustomEventOverride[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<CustomEventOverride | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [listFilter, setListFilter] = useState<'all' | 'custom' | 'hidden'>('all');

  // Event Icon state
  const eventIconFileInputRef = useRef<HTMLInputElement | null>(null);
  const [formIconUrl, setFormIconUrl] = useState<string>('');

  // Edit mode: 'visual' or 'json'
  const [editMode, setEditMode] = useState<'visual' | 'json'>('visual');
  const [jsonExpanded, setJsonExpanded] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState<boolean>(false);

  // Form fields
  const [formEventID, setFormEventID] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formEventType, setFormEventType] = useState<string>('other');
  const [formHeading, setFormHeading] = useState<string>('');
  const [formLink, setFormLink] = useState<string>('');
  const [formOfficialLink, setFormOfficialLink] = useState<string>('');
  const [formSecondaryLink, setFormSecondaryLink] = useState<string>('');
  const [formScrapedText, setFormScrapedText] = useState<string>('');
  const [showRawTextEditor, setShowRawTextEditor] = useState<boolean>(false);
  const [formImage, setFormImage] = useState<string>('');
  const [formStart, setFormStart] = useState<string>('');
  const [formEnd, setFormEnd] = useState<string>('');
  const [formIsDeleted, setFormIsDeleted] = useState<boolean>(false);
  const [formExtraData, setFormExtraData] = useState<any>({});
  const [formExtraDataJson, setFormExtraDataJson] = useState<string>('{}');

  // Scraper state
  const [scraperStatus, setScraperStatus] = useState<any>(null);
  const [scraperRunning, setScraperRunning] = useState(false);

  // Cache stats state
  const [cacheStats, setCacheStats] = useState<any>(null);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importDragOver, setImportDragOver] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importResult, setImportResult] = useState<any>(null);
  const [importLoading, setImportLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Rescrape state
  const [rescrapeUrl, setRescrapeUrl] = useState<string>('');
  const [rescrapeLoading, setRescrapeLoading] = useState(false);
  const [rescrapeMsg, setRescrapeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const savedToken = safeStorage.getItem('pogo_admin_token');
    if (savedToken) {
      markBrowserAsAdminExcluded();
      setToken(savedToken);
      setIsLoggedIn(true);
      fetchAdminData(savedToken);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        safeStorage.setItem('pogo_admin_token', data.token);
        markBrowserAsAdminExcluded();
        setToken(data.token);
        setIsLoggedIn(true);
        fetchAdminData(data.token);
      } else {
        setError(lang === 'cs' ? 'Nesprávné heslo' : 'Incorrect password');
      }
    } catch (err) {
      setError(lang === 'cs' ? 'Chyba připojení k serveru' : 'Failed to connect to server');
    }
  };

  const handleLogout = () => {
    safeStorage.removeItem('pogo_admin_token');
    setToken('');
    setIsLoggedIn(false);
    setSelectedEvent(null);
  };

  const fetchAdminData = async (authToken: string) => {
    try {
      const resPublic = await apiFetch('/api/events');
      if (resPublic.ok) {
        const eventsData = await resPublic.json();
        setScrapedEvents(eventsData);
      }

      const resAdmin = await apiFetch('/api/admin/events', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (resAdmin.ok) {
        const overrides = await resAdmin.json();
        setCustomOverrides(overrides);
      } else if (resAdmin.status === 401 || resAdmin.status === 403) {
        safeStorage.removeItem('pogo_admin_token');
        setToken('');
        setIsLoggedIn(false);
      }
    } catch {
      /* silent fallback when offline/backend restarting */
    }
  };

  const fetchScraperStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/scraper/status');
      if (res.ok) setScraperStatus(await res.json());
    } catch { /* silent */ }
  }, []);

  const fetchCacheStats = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch('/api/admin/cache-stats', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) setCacheStats(await res.json());
    } catch { /* silent */ }
  }, [token]);

  const fetchIconOverrides = useCallback(async () => {
    setIconsLoading(true);
    try {
      const [iconsRes, costumesRes] = await Promise.allSettled([
        apiFetch('/api/pokemon-icons'),
        apiFetch('/api/costumes'),
      ]);
      if (iconsRes.status === 'fulfilled' && iconsRes.value.ok) {
        const data = await iconsRes.value.json();
        if (data && data.overrides) {
          setIconOverrides(data.overrides);
          setPokemonIconOverrides(data.overrides);
        }
      }
      if (costumesRes.status === 'fulfilled' && costumesRes.value.ok) {
        const data = await costumesRes.value.json();
        if (data && data.costumes) {
          setCostumeOverrides(data.costumes);
          setCustomCostumeOverrides(data.costumes);
        }
      }
    } catch {
      /* silent fallback when offline/dev server starting */
    } finally {
      setIconsLoading(false);
    }
  }, []);

  const fetchRaidData = useCallback(async () => {
    setRaidsLoading(true);
    try {
      const res = await apiFetch('/api/admin/raids', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setLiveRaidBosses(data.live || []);
        setRaidOverrides(data.overrides || []);
        setRaidReconciliation(data.reconciliation || null);
        setRaidTimerArmedFor(data.timerArmedFor || null);
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err.message });
    } finally {
      setRaidsLoading(false);
    }
  }, [token]);

  const fetchRotationCategory = useCallback(async (cat: 'raids' | 'rocket' | 'eggs' | 'research') => {
    if (!token) return;
    setRotationLoading(true);
    setRotationMsg(null);
    try {
      const res = await apiFetch(`/api/admin/rotations/${cat}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRotationJson(JSON.stringify(data, null, 2));
      } else {
        setRotationMsg({ type: 'error', text: `HTTP ${res.status}: Failed to load ${cat} rotation.` });
      }
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: err?.message || 'Failed to load rotation data.' });
    } finally {
      setRotationLoading(false);
    }
  }, [token]);

  const handleSaveRotationCategory = async () => {
    if (!token) return;
    setRotationMsg(null);
    let parsed: any;
    try {
      parsed = JSON.parse(rotationJson);
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: lang === 'cs' ? `Neplatný JSON: ${err.message}` : `Invalid JSON: ${err.message}` });
      return;
    }
    setRotationSaving(true);
    try {
      const res = await apiFetch(`/api/admin/rotations/${rotationCategory}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parsed),
      });
      if (res.ok) {
        setRotationMsg({
          type: 'success',
          text: lang === 'cs'
            ? `Rotace „${rotationCategory}“ byla úspěšně uložena.`
            : `Rotation "${rotationCategory}" saved successfully.`,
        });
      } else {
        const errData = await res.json().catch(() => null);
        setRotationMsg({ type: 'error', text: errData?.error || `Save failed (HTTP ${res.status})` });
      }
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: err?.message || 'Failed to save rotation.' });
    } finally {
      setRotationSaving(false);
    }
  };

  const fetchRotationReports = useCallback(async () => {
    if (!token) return;
    setReportsLoading(true);
    try {
      const res = await apiFetch('/api/admin/rotations/reports', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRotationReports(Array.isArray(data) ? data : data?.reports || []);
      }
    } catch {
      /* silent */
    } finally {
      setReportsLoading(false);
    }
  }, [token]);

  const handleReportDecision = async (reportId: string, action: 'approve' | 'reject') => {
    if (!token) return;
    try {
      const res = await apiFetch(`/api/admin/rotations/reports/${encodeURIComponent(reportId)}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setRotationMsg({
          type: 'success',
          text: action === 'approve'
            ? (lang === 'cs' ? 'Hlášení schváleno.' : 'Report approved.')
            : (lang === 'cs' ? 'Hlášení zamítnuto.' : 'Report rejected.'),
        });
        fetchRotationReports();
      } else {
        const data = await res.json().catch(() => null);
        setRotationMsg({ type: 'error', text: data?.error || `Action failed (HTTP ${res.status})` });
      }
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: err?.message || 'Action failed.' });
    }
  };

  const msText = MONTHLY_SCHEDULE_I18N[lang] || MONTHLY_SCHEDULE_I18N.en;

  const fetchMonthlySchedule = useCallback(async () => {
    if (!token) return;
    setMonthlyScheduleLoading(true);
    setRotationMsg(null);
    try {
      const res = await apiFetch('/api/admin/rotations/monthly-schedule', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMonthlySchedule(toMonthlyScheduleDraft(data?.schedule));
        setMonthlyScheduleLoaded(true);
        setMonthlyScheduleDirty(false);
      } else {
        const errData = await res.json().catch(() => null);
        setRotationMsg({
          type: 'error',
          text: errData?.error || `HTTP ${res.status}: Failed to load monthly schedule.`,
        });
      }
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: err?.message || 'Failed to load monthly schedule.' });
    } finally {
      setMonthlyScheduleLoading(false);
    }
  }, [token]);

  const handleParseMonthlySchedule = async () => {
    if (!token) return;
    const trimmed = monthlyImportText.trim();
    if (!trimmed) {
      setRotationMsg({ type: 'error', text: msText.emptyTextError });
      return;
    }
    setMonthlyParsing(true);
    setRotationMsg(null);
    try {
      const res = await apiFetch('/api/admin/rotations/monthly-schedule/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data?.schedule) {
        const draft = toMonthlyScheduleDraft(data.schedule);
        setMonthlySchedule(draft);
        setMonthlyScheduleLoaded(true);
        setMonthlyScheduleDirty(true);
        setRotationMsg({
          type: 'success',
          text: msText.parsedMsg(
            draft.spotlightHours.length,
            draft.raidHours.length,
            draft.maxMondays.length,
            draft.raidRotations.length
          ),
        });
      } else {
        setRotationMsg({
          type: 'error',
          text: data?.error || `Parse failed (HTTP ${res.status})`,
        });
      }
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: err?.message || 'Failed to parse schedule text.' });
    } finally {
      setMonthlyParsing(false);
    }
  };

  const handleSaveMonthlySchedule = async () => {
    if (!token) return;
    setRotationMsg(null);

    const payload = fromMonthlyScheduleDraft(monthlySchedule);

    for (let i = 0; i < payload.spotlightHours.length; i++) {
      const r = payload.spotlightHours[i];
      if (!ISO_DATE_RE.test(r.date) || !r.pokemon) {
        setRotationMsg({ type: 'error', text: msText.invalidRowError(msText.spotlightTitle, i + 1) });
        return;
      }
    }
    for (let i = 0; i < payload.raidHours.length; i++) {
      const r = payload.raidHours[i];
      if (!ISO_DATE_RE.test(r.date) || r.bosses.length === 0) {
        setRotationMsg({ type: 'error', text: msText.invalidRowError(msText.raidHoursTitle, i + 1) });
        return;
      }
    }
    for (let i = 0; i < payload.maxMondays.length; i++) {
      const r = payload.maxMondays[i];
      if (!ISO_DATE_RE.test(r.date) || !r.pokemon) {
        setRotationMsg({ type: 'error', text: msText.invalidRowError(msText.maxMondaysTitle, i + 1) });
        return;
      }
    }
    for (let i = 0; i < payload.raidRotations.length; i++) {
      const r = payload.raidRotations[i];
      if (!ISO_DATE_RE.test(r.start) || !ISO_DATE_RE.test(r.end) || r.start > r.end || r.bosses.length === 0) {
        setRotationMsg({ type: 'error', text: msText.invalidRowError(msText.raidRotationsTitle, i + 1) });
        return;
      }
    }

    setMonthlyScheduleSaving(true);
    try {
      const res = await apiFetch('/api/admin/rotations/monthly-schedule', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ schedule: payload }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        if (data.schedule) {
          setMonthlySchedule(toMonthlyScheduleDraft(data.schedule));
        } else {
          setMonthlySchedule(toMonthlyScheduleDraft(payload));
        }
        setMonthlyScheduleDirty(false);
        const synthesizedCount = typeof data.synthesizedCount === 'number' ? data.synthesizedCount : 0;
        setRotationMsg({
          type: 'success',
          text: msText.savedMsg(synthesizedCount),
        });
        window.dispatchEvent(new Event('pogo_events_updated'));
        fetchAdminData(token);
      } else {
        setRotationMsg({
          type: 'error',
          text: data?.error || `Save failed (HTTP ${res.status})`,
        });
      }
    } catch (err: any) {
      setRotationMsg({ type: 'error', text: err?.message || 'Failed to save monthly schedule.' });
    } finally {
      setMonthlyScheduleSaving(false);
    }
  };

  const fetchAdminFriends = useCallback(async () => {
    if (!token) return;
    setFriendsLoading(true);
    try {
      const res = await apiFetch('/api/admin/friends', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAdminFriendsList(data.listings || []);
        if (data.gcsStatus) setFriendsGcsStatus(data.gcsStatus);
      }
    } catch (err: any) {
      setFriendsMsg({ type: 'error', text: err.message });
    } finally {
      setFriendsLoading(false);
    }
  }, [token]);

  const handleDeleteAdminFriend = async (trainerCode: string) => {
    const clean = trainerCode.replace(/\D/g, '');
    try {
      const res = await apiFetch(`/api/admin/friends/${clean}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminFriendsList(data.listings || []);
        setFriendsMsg({
          type: 'success',
          text: lang === 'cs' ? `Kód ${trainerCode} byl smazán.` : `Trainer code ${trainerCode} deleted.`
        });
      } else {
        setFriendsMsg({ type: 'error', text: data.error || 'Failed to delete friend code' });
      }
    } catch (err: any) {
      setFriendsMsg({ type: 'error', text: err.message });
    }
  };

  const handleExportFriendsJson = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), total: adminFriendsList.length, listings: adminFriendsList }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pogo-friends-backup-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFriendsJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFriendsMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const listingsToImport = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.listings) ? parsed.listings : null);
      if (!listingsToImport) {
        setFriendsMsg({ type: 'error', text: lang === 'cs' ? 'Neplatný JSON formát pro Friend kódy.' : 'Invalid JSON format for Friend codes.' });
        return;
      }
      const res = await apiFetch('/api/admin/friends/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ listings: listingsToImport, mode: 'merge' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminFriendsList(data.listings || []);
        if (data.gcsStatus) setFriendsGcsStatus(data.gcsStatus);
        setFriendsMsg({
          type: 'success',
          text: lang === 'cs'
            ? `Úspěšně nahráno! Přidáno ${data.added} nových kódů (celkem ${data.total} v cloudu).`
            : `Imported successfully! Added ${data.added} new codes (${data.total} total in cloud).`
        });
      } else {
        setFriendsMsg({ type: 'error', text: data.error || 'Import failed' });
      }
    } catch (err: any) {
      setFriendsMsg({ type: 'error', text: err.message });
    } finally {
      if (friendsFileInputRef.current) friendsFileInputRef.current.value = '';
    }
  };

  const safeParseApiResponse = async (res: Response): Promise<{ ok: boolean; data: any; error?: string }> => {
    const contentType = res.headers.get('content-type') || '';
    let data: any = null;
    if (contentType.includes('application/json')) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    } else {
      const text = await res.text().catch(() => '');
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      const errorMsg = data?.error || (res.status === 404 ? 'Endpoint nenalezen (HTTP 404)' : `Chyba serveru (HTTP ${res.status})`);
      return { ok: false, data, error: errorMsg };
    }

    return { ok: true, data };
  };

  // Guides management functions
  const fetchAdminGuides = useCallback(async () => {
    if (!token) return;
    setGuidesLoading(true);
    setGuidesMsg(null);
    try {
      const res = await apiFetch('/api/admin/guides', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const parsed = await safeParseApiResponse(res);
      if (parsed.ok && parsed.data) {
        const guidesList = Array.isArray(parsed.data) ? parsed.data : (parsed.data.guides || []);
        setAdminGuides(guidesList);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('pogo_admin_guides_cache', JSON.stringify(guidesList));
          } catch {}
        }
      } else {
        // Fallback: load GUIDES_DATA merged with any local cache
        let fallbackList: AdminGuideArticle[] = GUIDES_DATA.map(g => ({ ...g, isCustom: false, isModified: false }));
        if (typeof window !== 'undefined') {
          try {
            const cached = localStorage.getItem('pogo_admin_guides_cache');
            if (cached) {
              const list = JSON.parse(cached);
              if (Array.isArray(list) && list.length > 0) {
                fallbackList = list;
              }
            }
          } catch {}
        }
        setAdminGuides(fallbackList);
      }
    } catch (err: any) {
      let fallbackList: AdminGuideArticle[] = GUIDES_DATA.map(g => ({ ...g, isCustom: false, isModified: false }));
      if (typeof window !== 'undefined') {
        try {
          const cached = localStorage.getItem('pogo_admin_guides_cache');
          if (cached) {
            const list = JSON.parse(cached);
            if (Array.isArray(list) && list.length > 0) fallbackList = list;
          }
        } catch {}
      }
      setAdminGuides(fallbackList);
    } finally {
      setGuidesLoading(false);
    }
  }, [token]);

  const populateGuideForm = useCallback((guide: AdminGuideArticle) => {
    setFormGuideId(guide.id || guide.slug);
    setFormGuideSlug(guide.slug);
    setFormGuideIsCustom(!!guide.isCustom);
    setFormGuideIsHidden(!!guide.isHidden);
    setFormGuideFeatured(!!guide.featured);
    setFormGuideAuthor(guide.author || 'PoGo Events Team');
    setFormGuideReadTime(guide.readTime || '5 min');
    setFormGuideUpdatedAt(guide.updatedAt || new Date().toISOString().split('T')[0]);
    setFormGuideIconName(guide.iconName || 'BookOpen');
    setFormGuideImageUrl(guide.imageUrl || '');
    setFormGuideTitle({
      cs: guide.title?.cs || '',
      en: guide.title?.en || '',
      ja: guide.title?.ja || '',
      ru: guide.title?.ru || ''
    });
    setFormGuideSubtitle({
      cs: guide.subtitle?.cs || '',
      en: guide.subtitle?.en || '',
      ja: guide.subtitle?.ja || '',
      ru: guide.subtitle?.ru || ''
    });
    setFormGuideCategory({
      cs: guide.category?.cs || 'Návody & Tipy',
      en: guide.category?.en || 'Guides & Tips',
      ja: guide.category?.ja || 'ガイド',
      ru: guide.category?.ru || 'Гайды'
    });
    setFormGuideSections(Array.isArray(guide.sections) ? JSON.parse(JSON.stringify(guide.sections)) : []);
    setFormGuideJson(JSON.stringify(guide, null, 2));
  }, []);

  const handleSelectGuide = (guide: AdminGuideArticle) => {
    setSelectedGuide(guide);
    populateGuideForm(guide);
    setGuideEditMode('visual');
    setGuidesMsg(null);
  };

  const handleCreateNewGuide = () => {
    const timestamp = Date.now().toString().slice(-4);
    const initialSlug = `novy-navod-${timestamp}`;
    const newGuide: AdminGuideArticle = {
      id: initialSlug,
      slug: initialSlug,
      title: {
        cs: lang === 'cs' ? 'Nový článek / průvodce' : 'New Article / Guide',
        en: '',
        ja: '',
        ru: ''
      },
      subtitle: {
        cs: '',
        en: '',
        ja: '',
        ru: ''
      },
      category: {
        cs: 'Návody & Mechaniky',
        en: 'Guides & Mechanics',
        ja: 'ガイド＆仕様',
        ru: 'Гайды и механики'
      },
      author: 'PoGo Events Team',
      readTime: '5 min',
      updatedAt: new Date().toISOString().split('T')[0],
      iconName: 'BookOpen',
      imageUrl: '',
      featured: false,
      isCustom: true,
      sections: [
        {
          id: 'sec-1',
          heading: { cs: 'Úvod', en: 'Introduction', ja: '', ru: '' },
          content: {
            cs: 'Vítejte v novém průvodci. Zde můžete popsat podrobnosti herní mechaniky...',
            en: '',
            ja: '',
            ru: ''
          },
          tips: { cs: [], en: [], ja: [], ru: [] },
          pokemon: []
        }
      ]
    };
    setSelectedGuide(newGuide);
    populateGuideForm(newGuide);
    setGuideEditMode('visual');
    setGuidesMsg(null);
  };

  const handleGenerateSlugFromTitle = () => {
    const sourceText = formGuideTitle.cs || formGuideTitle.en || '';
    if (!sourceText.trim()) return;
    const generated = sourceText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    if (generated) {
      setFormGuideSlug(generated);
      if (formGuideIsCustom) {
        setFormGuideId(generated);
      }
    }
  };

  const handleToggleGuideEditMode = (mode: 'visual' | 'json') => {
    if (mode === 'json' && guideEditMode === 'visual') {
      const currentObj: AdminGuideArticle = {
        id: formGuideId || formGuideSlug,
        slug: formGuideSlug,
        title: formGuideTitle,
        subtitle: formGuideSubtitle,
        category: formGuideCategory,
        author: formGuideAuthor,
        readTime: formGuideReadTime,
        updatedAt: formGuideUpdatedAt,
        iconName: formGuideIconName,
        imageUrl: formGuideImageUrl,
        featured: formGuideFeatured,
        isCustom: formGuideIsCustom,
        isHidden: formGuideIsHidden,
        sections: formGuideSections
      };
      setFormGuideJson(JSON.stringify(currentObj, null, 2));
    } else if (mode === 'visual' && guideEditMode === 'json') {
      try {
        const parsed = JSON.parse(formGuideJson);
        populateGuideForm(parsed);
      } catch (err: any) {
        alert(lang === 'cs' ? `Nelze přepnout do vizuálního editoru, JSON obsahuje chybu: ${err.message}` : `Invalid JSON: ${err.message}`);
        return;
      }
    }
    setGuideEditMode(mode);
  };

  const handleSaveGuide = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!token) return;

    let guideToSave: AdminGuideArticle;

    if (guideEditMode === 'json') {
      try {
        guideToSave = JSON.parse(formGuideJson);
      } catch (err: any) {
        setGuidesMsg({ type: 'error', text: lang === 'cs' ? `Neplatný JSON: ${err.message}` : `Invalid JSON: ${err.message}` });
        return;
      }
    } else {
      const cleanSlug = formGuideSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/(^-|-$)+/g, '');
      if (!cleanSlug) {
        setGuidesMsg({ type: 'error', text: lang === 'cs' ? 'URL Slug je povinný!' : 'URL Slug is required!' });
        return;
      }
      if (!formGuideTitle.cs.trim()) {
        setGuidesMsg({ type: 'error', text: lang === 'cs' ? 'Český název (CS) je povinný!' : 'Czech Title (CS) is required!' });
        return;
      }
      if (!formGuideTitle.en.trim()) {
        setGuidesMsg({ type: 'error', text: lang === 'cs' ? 'Anglický název (EN) je povinný!' : 'English Title (EN) is required!' });
        return;
      }
      if (formGuideSections.length === 0) {
        setGuidesMsg({ type: 'error', text: lang === 'cs' ? 'Článek musí mít alespoň jednu sekci!' : 'Article must have at least one section!' });
        return;
      }

      guideToSave = {
        id: formGuideId || cleanSlug,
        slug: cleanSlug,
        title: {
          cs: formGuideTitle.cs.trim(),
          en: formGuideTitle.en.trim(),
          ja: formGuideTitle.ja.trim() || formGuideTitle.en.trim() || formGuideTitle.cs.trim(),
          ru: formGuideTitle.ru.trim() || formGuideTitle.en.trim() || formGuideTitle.cs.trim()
        },
        subtitle: {
          cs: formGuideSubtitle.cs.trim(),
          en: formGuideSubtitle.en.trim() || formGuideSubtitle.cs.trim(),
          ja: formGuideSubtitle.ja.trim() || formGuideSubtitle.cs.trim(),
          ru: formGuideSubtitle.ru.trim() || formGuideSubtitle.cs.trim()
        },
        category: {
          cs: formGuideCategory.cs.trim() || 'Návody & Mechaniky',
          en: formGuideCategory.en.trim() || formGuideCategory.cs.trim() || 'Guides',
          ja: formGuideCategory.ja.trim() || formGuideCategory.cs.trim() || 'ガイド',
          ru: formGuideCategory.ru.trim() || formGuideCategory.cs.trim() || 'Гайды'
        },
        author: formGuideAuthor.trim() || 'PoGo Events Team',
        readTime: formGuideReadTime.trim() || '5 min',
        updatedAt: formGuideUpdatedAt.trim() || new Date().toISOString().split('T')[0],
        iconName: formGuideIconName.trim() || 'BookOpen',
        imageUrl: formGuideImageUrl.trim(),
        featured: formGuideFeatured,
        isCustom: formGuideIsCustom,
        isHidden: formGuideIsHidden,
        sections: formGuideSections.map((sec, idx) => ({
          id: sec.id || `sec-${idx + 1}`,
          heading: {
            cs: sec.heading?.cs?.trim() || `Sekce ${idx + 1}`,
            en: sec.heading?.en?.trim() || sec.heading?.cs?.trim() || `Section ${idx + 1}`,
            ja: sec.heading?.ja?.trim() || sec.heading?.cs?.trim() || '',
            ru: sec.heading?.ru?.trim() || sec.heading?.cs?.trim() || ''
          },
          content: {
            cs: sec.content?.cs || '',
            en: sec.content?.en || sec.content?.cs || '',
            ja: sec.content?.ja || sec.content?.cs || '',
            ru: sec.content?.ru || sec.content?.cs || ''
          },
          tips: {
            cs: Array.isArray(sec.tips?.cs) ? sec.tips.cs.filter(Boolean) : [],
            en: Array.isArray(sec.tips?.en) ? sec.tips.en.filter(Boolean) : (Array.isArray(sec.tips?.cs) ? sec.tips.cs.filter(Boolean) : []),
            ja: Array.isArray(sec.tips?.ja) ? sec.tips.ja.filter(Boolean) : [],
            ru: Array.isArray(sec.tips?.ru) ? sec.tips.ru.filter(Boolean) : []
          },
          pokemon: Array.isArray(sec.pokemon) ? sec.pokemon.filter(Boolean) : []
        }))
      };
    }

    try {
      const res = await apiFetch('/api/admin/guides', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ guide: guideToSave })
      });
      const parsed = await safeParseApiResponse(res);
      if (parsed.ok && (parsed.data?.success || res.ok)) {
        setGuidesMsg({
          type: 'success',
          text: lang === 'cs' ? `Článek "${guideToSave.slug}" úspěšně uložen na server!` : `Guide "${guideToSave.slug}" saved successfully!`
        });
        setSelectedGuide(guideToSave);
        populateGuideForm(guideToSave);
        if (typeof window !== 'undefined') {
          try {
            const currentList = parsed.data?.guides || adminGuides;
            localStorage.setItem('pogo_admin_guides_cache', JSON.stringify(currentList));
          } catch {}
        }
        fetchAdminGuides();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
        }
      } else {
        // Fallback: save to localStorage if backend is waiting for deployment
        if (typeof window !== 'undefined') {
          try {
            let currentList: AdminGuideArticle[] = [...adminGuides];
            if (currentList.length === 0) {
              currentList = GUIDES_DATA.map(g => ({ ...g, isCustom: false, isModified: false }));
            }
            const existingIdx = currentList.findIndex(g => g.slug === guideToSave.slug);
            if (existingIdx !== -1) {
              currentList[existingIdx] = { ...currentList[existingIdx], ...guideToSave, isModified: true };
            } else {
              currentList.push({ ...guideToSave, isCustom: true });
            }
            safeStorage.setItem('pogo_admin_guides_cache', JSON.stringify(currentList));
            setAdminGuides(currentList);
            setSelectedGuide(guideToSave);
            populateGuideForm(guideToSave);
            window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
            setGuidesMsg({
              type: 'success',
              text: lang === 'cs'
                ? `Článek "${guideToSave.slug}" byl úspěšně uložen! (Na produkčním serveru bude synchronizován po deployi).`
                : `Guide "${guideToSave.slug}" saved successfully! (Will sync to server after deploy).`
            });
            return;
          } catch {}
        }
        setGuidesMsg({ type: 'error', text: parsed.error || (lang === 'cs' ? 'Chyba při ukládání' : 'Save failed') });
      }
    } catch (err: any) {
      setGuidesMsg({ type: 'error', text: err.message });
    }
  };

  const handleDeleteOrHideGuide = async (guide: AdminGuideArticle) => {
    const isCustom = guide.isCustom;
    const confirmPrompt = isCustom
      ? (lang === 'cs' ? `Opravdu chcete trvale smazat vlastní článek "${guide.slug}"?` : `Permanently delete custom guide "${guide.slug}"?`)
      : (guide.isHidden
          ? (lang === 'cs' ? `Znovu zobrazit článek "${guide.slug}" na webu?` : `Unhide guide "${guide.slug}"?`)
          : (lang === 'cs' ? `Opravdu chcete skrýt článek "${guide.slug}" z webu?` : `Hide guide "${guide.slug}" from public view?`));

    if (!window.confirm(confirmPrompt)) return;

    try {
      const res = await apiFetch(`/api/admin/guides/${encodeURIComponent(guide.slug)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const parsed = await safeParseApiResponse(res);
      if (parsed.ok && (parsed.data?.success || res.ok)) {
        setGuidesMsg({
          type: 'success',
          text: lang === 'cs' ? `Akce pro "${guide.slug}" proběhla úspěšně.` : `Action for "${guide.slug}" completed.`
        });
        if (selectedGuide?.slug === guide.slug) {
          if (isCustom) {
            setSelectedGuide(null);
          } else {
            const updated = { ...selectedGuide, isHidden: !selectedGuide.isHidden };
            setSelectedGuide(updated);
            populateGuideForm(updated);
          }
        }
        fetchAdminGuides();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
        }
      } else {
        // Fallback in localStorage
        if (typeof window !== 'undefined') {
          let currentList: AdminGuideArticle[] = [...adminGuides];
          if (isCustom) {
            currentList = currentList.filter(g => g.slug !== guide.slug);
            setSelectedGuide(null);
          } else {
            const idx = currentList.findIndex(g => g.slug === guide.slug);
            if (idx !== -1) {
              currentList[idx] = { ...currentList[idx], isHidden: !currentList[idx].isHidden };
              if (selectedGuide?.slug === guide.slug) {
                setSelectedGuide(currentList[idx]);
                populateGuideForm(currentList[idx]);
              }
            }
          }
          safeStorage.setItem('pogo_admin_guides_cache', JSON.stringify(currentList));
          setAdminGuides(currentList);
          window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
          setGuidesMsg({
            type: 'success',
            text: lang === 'cs' ? `Změna pro "${guide.slug}" uložena lokálně.` : `Change for "${guide.slug}" saved locally.`
          });
          return;
        }
        setGuidesMsg({ type: 'error', text: parsed.error || 'Operation failed' });
      }
    } catch (err: any) {
      setGuidesMsg({ type: 'error', text: err.message });
    }
  };

  const handleResetDefaultGuide = async (guide: AdminGuideArticle) => {
    if (!window.confirm(lang === 'cs' ? `Opravdu obnovit článek "${guide.slug}" na původní výchozí verzi? Veškeré úpravy v něm budou zrušeny.` : `Reset guide "${guide.slug}" to default? All custom edits will be undone.`)) return;

    try {
      const res = await apiFetch(`/api/admin/guides/reset/${encodeURIComponent(guide.slug)}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const parsed = await safeParseApiResponse(res);
      if (parsed.ok && (parsed.data?.success || res.ok)) {
        setGuidesMsg({
          type: 'success',
          text: lang === 'cs' ? `Článek "${guide.slug}" byl resetován do výchozího stavu.` : `Guide "${guide.slug}" was reset to default.`
        });
        fetchAdminGuides();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
        }
      } else {
        const stock = GUIDES_DATA.find(g => g.slug === guide.slug);
        if (stock) {
          let currentList = adminGuides.map(g => g.slug === guide.slug ? { ...stock, isCustom: false, isModified: false } : g);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('pogo_admin_guides_cache', JSON.stringify(currentList));
            } catch {}
          }
          setAdminGuides(currentList);
          if (selectedGuide?.slug === guide.slug) {
            const updatedStock = { ...stock, isCustom: false, isModified: false };
            setSelectedGuide(updatedStock);
            populateGuideForm(updatedStock);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
          }
          setGuidesMsg({
            type: 'success',
            text: lang === 'cs' ? `Článek "${guide.slug}" byl resetován do výchozího stavu.` : `Guide "${guide.slug}" was reset to default.`
          });
          return;
        }
        setGuidesMsg({ type: 'error', text: parsed.error || 'Reset failed' });
      }
    } catch (err: any) {
      setGuidesMsg({ type: 'error', text: err.message });
    }
  };

  const handleCopyGuideUrl = (slug: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pogoevents.app';
    const fullUrl = `${origin}/${lang}/guides/${slug}`;
    copyTextToClipboard(fullUrl).then((copied) => {
      if (copied) {
        setGuideCopiedSlug(slug);
        setTimeout(() => setGuideCopiedSlug(null), 2500);
      }
    });
  };

  const handleExportGuidesJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(adminGuides, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `pogo_guides_export_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportGuidesJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        const listToImport = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.guides) ? parsed.guides : null);
        if (!listToImport) {
          setGuidesMsg({ type: 'error', text: lang === 'cs' ? 'Neplatný formát souboru (očekáváno pole článků).' : 'Invalid format (array of articles expected).' });
          return;
        }
        const res = await apiFetch('/api/admin/guides/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ guides: listToImport })
        });
        const parsedRes = await safeParseApiResponse(res);
        if (parsedRes.ok && (parsedRes.data?.success || res.ok)) {
          setGuidesMsg({
            type: 'success',
            text: lang === 'cs' ? `Úspěšně importováno ${parsedRes.data?.count || parsedRes.data?.total || listToImport.length} článků!` : `Successfully imported articles!`
          });
          fetchAdminGuides();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
          }
        } else {
          // Fallback: save imported to localStorage
          if (typeof window !== 'undefined') {
            safeStorage.setItem('pogo_admin_guides_cache', JSON.stringify(listToImport));
            setAdminGuides(listToImport);
            window.dispatchEvent(new CustomEvent('pogo_guides_updated'));
            setGuidesMsg({
              type: 'success',
              text: lang === 'cs' ? `Články úspěšně naimportovány do lokální paměti (${listToImport.length} článků).` : `Articles imported locally.`
            });
            return;
          }
          setGuidesMsg({ type: 'error', text: parsedRes.error || 'Import failed' });
        }
      } catch (err: any) {
        setGuidesMsg({ type: 'error', text: lang === 'cs' ? `Chyba při čtení souboru: ${err.message}` : `Error reading file: ${err.message}` });
      } finally {
        if (guidesImportFileInputRef.current) guidesImportFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleGuideHeroFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setGuidesMsg({ type: 'error', text: lang === 'cs' ? 'Soubor je příliš velký (max 5 MB)' : 'File too large (max 5 MB)' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setFormGuideImageUrl(ev.target.result as string);
        setGuidesMsg({ type: 'success', text: lang === 'cs' ? 'Obrázek byl nahrán!' : 'Image loaded!' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickPokemonHeroSprite = (pokeName: string) => {
    if (!pokeName.trim()) return;
    const spriteUrl = getPokemonIconUrl(pokeName.trim());
    setFormGuideImageUrl(spriteUrl);
    setGuidesMsg({ type: 'success', text: lang === 'cs' ? `Obrázek nastaven na sprite: ${pokeName}` : `Set hero image to: ${pokeName}` });
  };

  const handleAddSection = () => {
    const newSec: GuideSection = {
      id: `sec-${Date.now().toString().slice(-4)}`,
      heading: { cs: 'Nová sekce', en: '', ja: '', ru: '' },
      content: { cs: '', en: '', ja: '', ru: '' },
      tips: { cs: [], en: [], ja: [], ru: [] },
      pokemon: []
    };
    setFormGuideSections(prev => [...prev, newSec]);
  };

  const handleRemoveSection = (idx: number) => {
    if (formGuideSections.length <= 1) {
      alert(lang === 'cs' ? 'Článek musí mít alespoň jednu sekci!' : 'Article must have at least one section!');
      return;
    }
    if (!window.confirm(lang === 'cs' ? 'Opravdu chcete odebrat tuto sekci?' : 'Remove this section?')) return;
    setFormGuideSections(prev => prev.filter((_, i) => i !== idx));
  };

  const handleMoveSection = (idx: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && idx === 0) || (direction === 'down' && idx === formGuideSections.length - 1)) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    setFormGuideSections(prev => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  const handleSectionTextChange = (idx: number, field: 'heading' | 'content', text: string) => {
    setFormGuideSections(prev => {
      const copy = [...prev];
      const sec = { ...copy[idx] };
      const currentObj = (sec as any)[field] || { cs: '', en: '', ja: '', ru: '' };
      (sec as any)[field] = {
        ...currentObj,
        [guideLangTab]: text
      };
      copy[idx] = sec;
      return copy;
    });
  };

  const handleInsertSectionFormatting = (idx: number, prefix: string, suffix: string = '') => {
    const currentText = formGuideSections[idx]?.content?.[guideLangTab] || '';
    const newText = currentText ? `${currentText}\n${prefix}${suffix}` : `${prefix}${suffix}`;
    handleSectionTextChange(idx, 'content', newText);
  };

  const handleAddSectionTip = (idx: number) => {
    const tipText = window.prompt(lang === 'cs' ? 'Zadejte užitečný tip pro čtenáře:' : 'Enter useful tip:');
    if (!tipText || !tipText.trim()) return;
    setFormGuideSections(prev => {
      const copy = [...prev];
      const sec = { ...copy[idx] };
      const currentTips = sec.tips || { cs: [], en: [], ja: [], ru: [] };
      const langTips = currentTips[guideLangTab] || [];
      sec.tips = {
        ...currentTips,
        [guideLangTab]: [...langTips, tipText.trim()]
      };
      copy[idx] = sec;
      return copy;
    });
  };

  const handleRemoveSectionTip = (secIdx: number, tipIdx: number) => {
    setFormGuideSections(prev => {
      const copy = [...prev];
      const sec = { ...copy[secIdx] };
      const currentTips = sec.tips || { cs: [], en: [], ja: [], ru: [] };
      const langTips = currentTips[guideLangTab] || [];
      sec.tips = {
        ...currentTips,
        [guideLangTab]: langTips.filter((_, i) => i !== tipIdx)
      };
      copy[secIdx] = sec;
      return copy;
    });
  };

  const handleAddPokemonToSection = (secIdx: number, pokeName: string) => {
    const clean = pokeName.trim();
    if (!clean) return;
    setFormGuideSections(prev => {
      const copy = [...prev];
      const sec = { ...copy[secIdx] };
      const currentPokes = sec.pokemon || [];
      if (!currentPokes.includes(clean)) {
        sec.pokemon = [...currentPokes, clean];
      }
      copy[secIdx] = sec;
      return copy;
    });
  };

  const handleRemovePokemonFromSection = (secIdx: number, pokeName: string) => {
    setFormGuideSections(prev => {
      const copy = [...prev];
      const sec = { ...copy[secIdx] };
      sec.pokemon = (sec.pokemon || []).filter(p => p !== pokeName);
      copy[secIdx] = sec;
      return copy;
    });
  };

  const renderGuideIcon = (name: string, size = 16) => {
    switch (name) {
      case 'Shield': return <Shield size={size} />;
      case 'Swords': return <Swords size={size} />;
      case 'Calendar': return <Calendar size={size} />;
      case 'Sparkles': return <Sparkles size={size} />;
      case 'Trophy': return <Trophy size={size} />;
      case 'Globe': return <Globe size={size} />;
      case 'MapPin': return <MapPin size={size} />;
      case 'Clock': return <Clock size={size} />;
      case 'Target': return <Target size={size} />;
      case 'Award': return <Award size={size} />;
      default: return <BookOpen size={size} />;
    }
  };

  const filteredGuides = useMemo(() => {
    return adminGuides.filter(g => {
      if (guidesFilter === 'custom' && !g.isCustom) return false;
      if (guidesFilter === 'modified' && (!g.isModified || g.isCustom)) return false;
      if (guidesFilter === 'hidden' && !g.isHidden) return false;

      if (guidesSearchQuery.trim()) {
        const q = guidesSearchQuery.toLowerCase();
        const titleMatch = (g.title?.cs?.toLowerCase() || '').includes(q) ||
                           (g.title?.en?.toLowerCase() || '').includes(q);
        const slugMatch = g.slug.toLowerCase().includes(q);
        const catMatch = (g.category?.cs?.toLowerCase() || '').includes(q) ||
                         (g.category?.en?.toLowerCase() || '').includes(q);
        if (!titleMatch && !slugMatch && !catMatch) return false;
      }
      return true;
    });
  }, [adminGuides, guidesFilter, guidesSearchQuery]);

  useEffect(() => {
    if (isLoggedIn) {
      fetchScraperStatus();
      fetchCacheStats();
      fetchIconOverrides();
      fetchRaidData();
      fetchAdminFriends();
      fetchAdminGuides();
    }
  }, [isLoggedIn, fetchScraperStatus, fetchCacheStats, fetchIconOverrides, fetchRaidData, fetchAdminFriends, fetchAdminGuides]);

  useEffect(() => {
    if (adminTab === 'scraper' && isLoggedIn) fetchScraperStatus();
    if (adminTab === 'cache' && isLoggedIn) fetchCacheStats();
    if (adminTab === 'icons' && isLoggedIn) fetchIconOverrides();
    if (adminTab === 'raids' && isLoggedIn) fetchRaidData();
    if (adminTab === 'friends' && isLoggedIn) fetchAdminFriends();
    if (adminTab === 'guides' && isLoggedIn) fetchAdminGuides();
    if (adminTab === 'rotations' && isLoggedIn) {
      if (!monthlyScheduleLoaded) {
        fetchMonthlySchedule();
      }
      if (rotationSubTab === 'raids' || rotationSubTab === 'rocket' || rotationSubTab === 'eggs' || rotationSubTab === 'research') {
        fetchRotationCategory(rotationSubTab);
      }
      fetchRotationReports();
    }
  }, [adminTab, isLoggedIn, fetchScraperStatus, fetchCacheStats, fetchIconOverrides, fetchRaidData, fetchAdminFriends, fetchAdminGuides, fetchMonthlySchedule, fetchRotationCategory, fetchRotationReports]);

  const handleRefreshRaids = async () => {
    setRaidsRefreshing(true);
    setRaidMsg(null);
    try {
      const res = await apiFetch('/api/admin/raids/reconcile', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLiveRaidBosses(data.live || []);
        if (Array.isArray(data.overrides)) setRaidOverrides(data.overrides);
        setRaidReconciliation(data.reconciliation || null);
        setRaidTimerArmedFor(data.timerArmedFor || null);
        const addedCount = data.reconciliation?.added?.length ?? 0;
        const removedCount = data.reconciliation?.removed?.length ?? 0;
        setRaidMsg({
          type: 'success',
          text:
            lang === 'cs'
              ? `Raid bossové porovnáni a synchronizováni (${data.live?.length ?? 0} aktivních, +${addedCount} doplněno, -${removedCount} odstraněno).`
              : `Raid bosses reconciled & synced (${data.live?.length ?? 0} active, +${addedCount} added, -${removedCount} removed).`
        });
      } else {
        setRaidMsg({ type: 'error', text: data.error || 'Failed to refresh raids' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err.message });
    } finally {
      setRaidsRefreshing(false);
    }
  };

  const handleToggleHideRaid = async (boss: any, isCurrentlyDeleted: boolean) => {
    setRaidMsg(null);
    try {
      const res = await apiFetch('/api/admin/raids/override', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: boss.name,
          tier: boss.tier,
          image: boss.image,
          canBeShiny: boss.canBeShiny,
          cpRange: boss.cpRange,
          boostedCpRange: boss.boostedCpRange,
          weatherBoosts: boss.weatherBoosts,
          types: boss.types,
          isDeleted: !isCurrentlyDeleted,
          isCustom: false
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLiveRaidBosses(data.live || []);
        setRaidOverrides(data.overrides || []);
        setRaidMsg({
          type: 'success',
          text: !isCurrentlyDeleted
            ? (lang === 'cs' ? `Boss "${boss.name}" byl skryt.` : `Boss "${boss.name}" hidden.`)
            : (lang === 'cs' ? `Boss "${boss.name}" byl opět zobrazen.` : `Boss "${boss.name}" restored.`)
        });
      } else {
        setRaidMsg({ type: 'error', text: data.error || 'Operation failed' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err.message });
    }
  };

  const handleDeleteRaidOverride = async (name: string, tier: string) => {
    setRaidMsg(null);
    try {
      const res = await apiFetch(`/api/admin/raids/override/${encodeURIComponent(name)}/${encodeURIComponent(tier)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLiveRaidBosses(data.live || []);
        setRaidOverrides(data.overrides || []);
        setRaidMsg({ type: 'success', text: lang === 'cs' ? 'Override byl odstraněn.' : 'Override removed.' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err.message });
    }
  };

  const handleSaveCustomRaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!raidFormName.trim()) return;

    setRaidMsg(null);
    try {
      const weatherArray = raidFormWeather.split(',').map(s => s.trim()).filter(Boolean);
      const typesArray = raidFormTypes.split(',').map(s => s.trim()).filter(Boolean);

      const res = await apiFetch('/api/admin/raids/override', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: raidFormName.trim(),
          tier: raidFormTier,
          canBeShiny: raidFormCanBeShiny,
          cpRange: raidFormCpRange.trim() || undefined,
          boostedCpRange: raidFormBoostedCpRange.trim() || undefined,
          weatherBoosts: weatherArray.length > 0 ? weatherArray : undefined,
          types: typesArray.length > 0 ? typesArray : undefined,
          playersRecommended: raidFormPlayers.trim() || undefined,
          isDeleted: false,
          isCustom: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLiveRaidBosses(data.live || []);
        setRaidOverrides(data.overrides || []);
        setShowRaidModal(false);
        setRaidFormName('');
        setRaidFormCpRange('');
        setRaidFormBoostedCpRange('');
        setRaidFormWeather('');
        setRaidFormTypes('');
        setRaidFormPlayers('');
        setRaidMsg({ type: 'success', text: lang === 'cs' ? `Raid boss "${raidFormName}" byl přidán!` : `Raid boss "${raidFormName}" added!` });
      } else {
        setRaidMsg({ type: 'error', text: data.error || 'Failed to save custom raid boss' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err.message });
    }
  };

  const handleSaveIconOverrides = async (updatedMap?: Record<string, string>) => {
    const mapToSave = updatedMap || iconOverrides;
    setIconsSaving(true);
    setIconsMsg(null);
    try {
      const res = await apiFetch('/api/admin/pokemon-icons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ overrides: mapToSave })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIconOverrides(mapToSave);
        setPokemonIconOverrides(mapToSave);
        setIconsMsg({
          type: 'success',
          text: lang === 'cs' ? '✅ Změny ikon Pokémonů byly úspěšně uloženy!' : '✅ Pokémon icon changes saved successfully!'
        });
      } else {
        setIconsMsg({
          type: 'error',
          text: (lang === 'cs' ? '❌ Uložení selhalo: ' : '❌ Save failed: ') + (data.error || 'Unknown error')
        });
      }
    } catch (err: any) {
      setIconsMsg({
        type: 'error',
        text: (lang === 'cs' ? '❌ Chyba sítě: ' : '❌ Network error: ') + err.message
      });
    } finally {
      setIconsSaving(false);
    }
  };

  const handlePokemonIconFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setIconsMsg({ type: 'error', text: lang === 'cs' ? 'Soubor je příliš velký (max 5 MB)' : 'File too large (max 5 MB)' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setEditingPokemonUrl(ev.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCostumeFileUpload = (e: React.ChangeEvent<HTMLInputElement>, isShinyFile: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setCostumeMsg({ type: 'error', text: lang === 'cs' ? 'Soubor je příliš velký (max 5 MB)' : 'File too large (max 5 MB)' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        if (isShinyFile) {
          setCostumeShinyBase64(ev.target.result);
          setCostumeShinyUrl('');
        } else {
          setCostumeImageBase64(ev.target.result);
          setCostumeImageUrl('');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCostumeOverride = async () => {
    const parsedDex = parseInt(costumeDexId, 10);
    const normalizedSlug = normalizeCostumeSlug(costumeSlug);
    if (!parsedDex || parsedDex <= 0 || !normalizedSlug) {
      setCostumeMsg({
        type: 'error',
        text: lang === 'cs' ? 'Zadejte platné Dex ID a costume slug.' : 'Please provide a valid Dex ID and costume slug.',
      });
      return;
    }
    if (!costumeImageBase64 && !costumeImageUrl.trim()) {
      setCostumeMsg({
        type: 'error',
        text: lang === 'cs' ? 'Nahrajte vlastní obrázek nebo zadejte bezpečnou URL.' : 'Upload a photo or enter a safe image URL.',
      });
      return;
    }

    setCostumeSaving(true);
    setCostumeMsg(null);
    try {
      const payload: Record<string, unknown> = {
        dexId: parsedDex,
        costumeSlug: normalizedSlug,
        label: costumeLabel.trim() || undefined,
        debutEvent: costumeDebutEvent.trim() || undefined,
      };
      if (costumeImageBase64) payload.imageBase64 = costumeImageBase64;
      else if (costumeImageUrl.trim()) payload.imageUrl = costumeImageUrl.trim();
      if (costumeShinyBase64) payload.shinyImageBase64 = costumeShinyBase64;
      else if (costumeShinyUrl.trim()) payload.shinyImageUrl = costumeShinyUrl.trim();

      const res = await apiFetch('/api/admin/costumes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.costumes) {
          setCostumeOverrides(data.costumes);
          setCustomCostumeOverrides(data.costumes);
        }
        setCostumeImageUrl('');
        setCostumeImageBase64('');
        setCostumeShinyUrl('');
        setCostumeShinyBase64('');
        setCostumeMsg({
          type: 'success',
          text:
            lang === 'cs'
              ? `✅ Kostým ${parsedDex}:${normalizedSlug} uložen a aktivní v Pokédexu i infografikách!`
              : `✅ Costume ${parsedDex}:${normalizedSlug} saved and live across Pokédex & infographics!`,
        });
      } else {
        setCostumeMsg({
          type: 'error',
          text: (lang === 'cs' ? '❌ Chyba: ' : '❌ Error: ') + (data.error || `HTTP ${res.status}`),
        });
      }
    } catch (err: any) {
      setCostumeMsg({
        type: 'error',
        text: (lang === 'cs' ? '❌ Chyba sítě: ' : '❌ Network error: ') + (err?.message || 'Unknown error'),
      });
    } finally {
      setCostumeSaving(false);
    }
  };

  const handleDeleteCostumeOverride = async (key: string) => {
    setCostumeSaving(true);
    setCostumeMsg(null);
    try {
      const res = await apiFetch(`/api/admin/costumes/${encodeURIComponent(key)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.costumes) {
          setCostumeOverrides(data.costumes);
          setCustomCostumeOverrides(data.costumes);
        } else {
          const next = { ...costumeOverrides };
          delete next[key];
          setCostumeOverrides(next);
          setCustomCostumeOverrides(next);
        }
        setCostumeMsg({
          type: 'success',
          text: lang === 'cs' ? `🗑️ Kostým ${key} odstraněn.` : `🗑️ Deleted costume ${key}.`,
        });
      } else {
        setCostumeMsg({
          type: 'error',
          text: (lang === 'cs' ? '❌ Smazání selhalo: ' : '❌ Delete failed: ') + (data.error || `HTTP ${res.status}`),
        });
      }
    } catch (err: any) {
      setCostumeMsg({
        type: 'error',
        text: (lang === 'cs' ? '❌ Chyba sítě: ' : '❌ Network error: ') + (err?.message || 'Unknown error'),
      });
    } finally {
      setCostumeSaving(false);
    }
  };

  const handleEventIconFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(lang === 'cs' ? 'Soubor je příliš velký (max 5 MB)' : 'File too large (max 5 MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setFormIconUrl(ev.target.result as string);
        setSuccessMsg(lang === 'cs' ? 'Ikona události načtena ze souboru!' : 'Event icon loaded from file!');
      }
    };
    reader.readAsDataURL(file);
  };

  const selectEventForEditing = async (event: EventData | CustomEventOverride) => {
    setError('');
    setSuccessMsg('');
    setRescrapeUrl('');
    setRescrapeMsg(null);
    const override = customOverrides.find(o => o.eventID === event.eventID);
    const activeEvent = override || {
      eventID: event.eventID,
      name: event.name,
      eventType: event.eventType,
      heading: (event as any).heading || '',
      link: event.link || '',
      image: event.image || '',
      start: event.start,
      end: event.end,
      extraData: (event as any).extraData || null,
      isDeleted: false,
      isCustom: (event as any).isCustom || false
    };
    setSelectedEvent(activeEvent);
    setFormEventID(activeEvent.eventID);
    setFormName(activeEvent.name);
    setFormEventType(activeEvent.eventType);
    setFormHeading(activeEvent.heading);
    setFormLink(activeEvent.link);
    setFormOfficialLink((activeEvent as any).officialLink || (isPokemonGoLiveUrl(activeEvent.link) ? activeEvent.link : ''));
    setFormSecondaryLink((activeEvent as any).secondaryLink || '');
    const rawTxt = activeEvent.extraData?.rawDescription || activeEvent.extraData?.scrapedText || activeEvent.extraData?.description || activeEvent.heading || '';
    setFormScrapedText(typeof rawTxt === 'object' ? formatLocalizedString(rawTxt, 'cs') : String(rawTxt));
    setFormImage(activeEvent.image);
    setFormIconUrl((activeEvent as any).icon || activeEvent.extraData?.iconUrl || '');
    const fmt = (s: string) => s ? s.substring(0, 16) : '';
    setFormStart(fmt(activeEvent.start));
    setFormEnd(fmt(activeEvent.end));
    setFormIsDeleted(activeEvent.isDeleted || false);
    const extra = activeEvent.extraData || {};
    setFormExtraData(extra);
    setFormExtraDataJson(JSON.stringify(extra, null, 2));

    setDetailsLoading(true);
    try {
      let url = `/api/events/${activeEvent.eventID}/details`;
      const queryParams = [];
      if (activeEvent.link) queryParams.push(`link=${encodeURIComponent(activeEvent.link)}`);
      if (activeEvent.name) queryParams.push(`name=${encodeURIComponent(activeEvent.name)}`);
      if (queryParams.length > 0) url += `?${queryParams.join('&')}`;

      const res = await apiFetch(url);
      if (res.ok) {
        const fetchedDetails = await res.json();
        setSelectedEvent(current => {
          if (current && current.eventID === activeEvent.eventID) {
            if (fetchedDetails && Object.keys(fetchedDetails).length > 0) {
              setFormExtraData(fetchedDetails);
              setFormExtraDataJson(JSON.stringify(fetchedDetails, null, 2));
              if (fetchedDetails.rawDescription || fetchedDetails.scrapedText) {
                const rawVal = fetchedDetails.rawDescription || fetchedDetails.scrapedText;
                setFormScrapedText(typeof rawVal === 'object' ? formatLocalizedString(rawVal, 'cs') : String(rawVal));
              }
              return { ...current, extraData: fetchedDetails };
            }
          }
          return current;
        });
      }
    } catch {
      /* silent fallback */
    } finally {
      setSelectedEvent(current => {
        if (current && current.eventID === activeEvent.eventID) {
          setDetailsLoading(false);
        }
        return current;
      });
    }
  };

  const handleCreateNewEvent = () => {
    setError('');
    setSuccessMsg('');
    setDetailsLoading(false);
    const randomId = 'custom_' + Date.now();
    const newEvent: CustomEventOverride = {
      eventID: randomId,
      name: lang === 'cs' ? 'Nová událost' : 'New Event',
      eventType: 'other',
      heading: 'Event',
      link: '',
      image: '',
      start: new Date().toISOString().substring(0, 16),
      end: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().substring(0, 16),
      isDeleted: false,
      isCustom: true,
      extraData: {}
    };
    setSelectedEvent(newEvent);
    setFormEventID(newEvent.eventID);
    setFormName(newEvent.name);
    setFormEventType(newEvent.eventType);
    setFormHeading(newEvent.heading);
    setFormLink(newEvent.link);
    setFormImage(newEvent.image);
    setFormStart(newEvent.start);
    setFormEnd(newEvent.end);
    setFormIsDeleted(false);
    setFormExtraData({});
    setFormExtraDataJson('{}');
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!formEventID || !formName || !formStart || !formEnd) {
      setError(lang === 'cs' ? 'Vyplňte základní údaje (ID, Název, Začátek, Konec)' : 'Please fill in basic fields (ID, Name, Start, End)');
      return;
    }
    let parsedExtraData: any = formExtraData;
    if (editMode === 'json') {
      try {
        parsedExtraData = formExtraDataJson.trim() ? JSON.parse(formExtraDataJson) : {};
      } catch (err: any) {
        setError((lang === 'cs' ? 'Chybný JSON: ' : 'Invalid JSON: ') + err.message);
        return;
      }
    }
    let isoStart = formStart;
    let isoEnd = formEnd;
    try {
      const startDate = new Date(formStart);
      if (!isNaN(startDate.getTime())) isoStart = startDate.toISOString();
      const endDate = new Date(formEnd);
      if (!isNaN(endDate.getTime())) isoEnd = endDate.toISOString();
    } catch { /* keep original */ }

    const finalExtraData = {
      ...(parsedExtraData || {}),
      rawDescription: formScrapedText,
      iconUrl: formIconUrl
    };

    const eventPayload: CustomEventOverride = {
      eventID: formEventID,
      name: formName,
      eventType: formEventType,
      heading: formHeading || getHeadingForType(formEventType),
      link: formOfficialLink || formSecondaryLink || formLink,
      officialLink: formOfficialLink,
      secondaryLink: formSecondaryLink,
      image: formImage,
      icon: formIconUrl,
      start: isoStart,
      end: isoEnd,
      extraData: finalExtraData,
      isDeleted: formIsDeleted,
      isCustom: selectedEvent?.isCustom || false
    };
    try {
      const res = await apiFetch('/api/admin/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(eventPayload)
      });
      const data = await res.json().catch(() => ({ success: res.ok }));
      if (res.ok && data.success) {
        setSuccessMsg(lang === 'cs' ? 'Událost uložena!' : 'Event saved!');
        safeStorage.removeItem('pogo_events_cache');
        safeStorage.removeItem('pogo_events_cache_time');
        safeStorage.removeItem('pogo_events_cache_v2');
        safeStorage.removeItem('pogo_events_cache_time_v2');
        safeStorage.removeItem(`pogo_scraped_details_${formEventID}`);
        window.dispatchEvent(new CustomEvent('pogo_events_updated', { detail: { eventID: formEventID } }));
        fetchAdminData(token);
        setSelectedEvent(eventPayload);
      } else {
        setError(data.error || 'Failed to save');
      }
    } catch (err) {
      setError(lang === 'cs' ? 'Chyba sítě' : 'Network error');
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    const msg = lang === 'cs'
      ? `Odstranit/skrýt "${selectedEvent.name}"?`
      : `Delete/hide "${selectedEvent.name}"?`;
    if (!window.confirm(msg)) return;
    setError(''); setSuccessMsg('');
    try {
      const res = await apiFetch(`/api/admin/events/${selectedEvent.eventID}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({ success: res.ok }));
      if (res.ok && data.success) {
        setSuccessMsg(lang === 'cs' ? 'Odstraněno!' : 'Deleted!');
        safeStorage.removeItem('pogo_events_cache');
        safeStorage.removeItem('pogo_events_cache_time');
        safeStorage.removeItem('pogo_events_cache_v2');
        safeStorage.removeItem('pogo_events_cache_time_v2');
        safeStorage.removeItem(`pogo_scraped_details_${selectedEvent.eventID}`);
        window.dispatchEvent(new CustomEvent('pogo_events_updated', { detail: { eventID: selectedEvent.eventID } }));
        setSelectedEvent(null);
        fetchAdminData(token);
      } else {
        setError(data.error || 'Failed to delete');
      }
    } catch { setError(lang === 'cs' ? 'Chyba sítě' : 'Network error'); }
  };

  const handleExportScrapedData = (format: 'json' | 'txt') => {
    const dataStr = format === 'json'
      ? JSON.stringify(scrapedEvents, null, 2)
      : scrapedEvents.map(e => `[${e.eventID}] ${e.name} (${e.eventType})\n  Start: ${e.start}\n  End: ${e.end}\n  Link: ${e.link}\n  Image: ${e.image}\n  ExtraData: ${JSON.stringify((e as any).extraData || {})}\n`).join('\n----------------------------------------\n');
    
    const blob = new Blob([dataStr], { type: format === 'json' ? 'application/json' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pogo_scraped_events_${Date.now()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSingleEvent = (format: 'json' | 'txt') => {
    if (!selectedEvent) return;
    const dataStr = format === 'json'
      ? JSON.stringify(selectedEvent, null, 2)
      : `[${selectedEvent.eventID}] ${selectedEvent.name}\nType: ${selectedEvent.eventType}\nHeading: ${selectedEvent.heading}\nStart: ${selectedEvent.start}\nEnd: ${selectedEvent.end}\nLink: ${selectedEvent.link}\nImage: ${selectedEvent.image}\nIsDeleted: ${selectedEvent.isDeleted}\nIsCustom: ${selectedEvent.isCustom}\nExtraData:\n${JSON.stringify(selectedEvent.extraData || {}, null, 2)}`;
    
    const blob = new Blob([dataStr], { type: format === 'json' ? 'application/json' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedEvent.eventID}_scrape.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTriggerScraper = async (force: boolean = false) => {
    setScraperRunning(true);
    setError(''); setSuccessMsg('');
    try {
      const res = await apiFetch(`/api/admin/scrape${force ? '?force=true' : ''}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 401) {
        setError(lang === 'cs' ? 'Relace vypršela. Prosím přihlaste se znovu.' : 'Session expired. Please log in again.');
        return;
      }
      const data = await res.json().catch(() => ({ success: res.ok }));
      if (res.ok && data.success) {
        setSuccessMsg(lang === 'cs' ? 'Scraper spuštěn na pozadí!' : 'Scraper started in background!');
        setTimeout(fetchScraperStatus, 3000);
      } else {
        setError(data.message || (lang === 'cs' ? 'Chyba při spuštění scraperu' : 'Failed to start scraper'));
      }
    } catch { setError(lang === 'cs' ? 'Chyba sítě při připojení k serveru' : 'Network error'); }
    finally { setScraperRunning(false); }
  };

  const handleRescrapeEvent = async () => {
    if (!selectedEvent || !rescrapeUrl.trim()) return;
    const url = rescrapeUrl.trim();
    if (!url.startsWith('http')) {
      setRescrapeMsg({ type: 'error', text: lang === 'cs' ? 'URL musí začínat http(s)://' : 'URL must start with http(s)://' });
      return;
    }
    setRescrapeLoading(true);
    setRescrapeMsg(null);
    try {
      const res = await apiFetch(`/api/admin/events/${selectedEvent.eventID}/rescrape`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ url })
      });
      const data = await res.json().catch(() => ({ error: 'Failed to rescrape' }));
      if (res.ok && data.success) {
        // Update form with freshly scraped extra data
        setFormExtraData(data.details);
        setFormExtraDataJson(JSON.stringify(data.details, null, 2));
        if (data.details.rawDescription || data.details.scrapedText) {
          const rawVal = data.details.rawDescription || data.details.scrapedText;
          setFormScrapedText(typeof rawVal === 'object' ? formatLocalizedString(rawVal, 'cs') : String(rawVal));
        }
        setSelectedEvent(prev => prev ? { ...prev, extraData: data.details } : prev);
        // Also update official link if scraper found one
        if (data.details.officialLink && !formOfficialLink) {
          setFormOfficialLink(data.details.officialLink);
        }
        setRescrapeMsg({
          type: 'success',
          text: lang === 'cs'
            ? `✅ Znovuscrapování dokončeno! Data načtena ze: ${url}`
            : `✅ Re-scrape complete! Data loaded from: ${url}`
        });
        // Invalidate local cache
        safeStorage.removeItem(`pogo_scraped_details_${selectedEvent.eventID}`);
      } else {
        setRescrapeMsg({
          type: 'error',
          text: (lang === 'cs' ? '❌ Chyba: ' : '❌ Error: ') + (data.error || 'Unknown error')
        });
      }
    } catch {
      setRescrapeMsg({ type: 'error', text: lang === 'cs' ? '❌ Chyba sítě' : '❌ Network error' });
    } finally {
      setRescrapeLoading(false);
    }
  };

  const handleFileImport = async () => {
    if (!importFile) return;
    setImportLoading(true);
    setImportResult(null);
    setError('');
    try {
      const text = await importFile.text();
      const parsed = JSON.parse(text);
      const eventsToImport = Array.isArray(parsed) ? parsed : (parsed.events || [parsed]);
      const res = await apiFetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ events: eventsToImport, mode: importMode })
      });
      const result = await res.json().catch(() => ({ success: res.ok }));
      if (res.ok && result.success) {
        setImportResult(result);
        safeStorage.removeItem('pogo_events_cache');
        safeStorage.removeItem('pogo_events_cache_time');
        safeStorage.removeItem('pogo_events_cache_v2');
        safeStorage.removeItem('pogo_events_cache_time_v2');
        window.dispatchEvent(new CustomEvent('pogo_events_updated'));
        fetchAdminData(token);
      } else {
        setError(result.error || 'Import failed');
      }
    } catch (err: any) {
      setError(`${lang === 'cs' ? 'Chyba importu' : 'Import error'}: ${err.message}`);
    } finally {
      setImportLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setImportDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && (file.name.endsWith('.json') || file.name.endsWith('.txt'))) {
      setImportFile(file);
    }
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(lang === 'cs' ? 'Soubor je příliš velký (max 5 MB)' : 'File too large (max 5 MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setFormImage(ev.target.result as string);
        setSuccessMsg(lang === 'cs' ? 'Fotka načtena ze souboru!' : 'Image loaded from file!');
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickPokemonSprite = () => {
    const nameToUse = formName || selectedEvent?.name || '';
    if (!nameToUse) return;
    const spriteUrl = getPokemonIconUrl(nameToUse);
    setFormImage(spriteUrl);
    setSuccessMsg(lang === 'cs' ? `Načten sprite pro: ${nameToUse}` : `Loaded sprite for: ${nameToUse}`);
  };

  const socialAvailableYears = useMemo(() => {
    const years = new Set<string>();
    scrapedEvents.forEach(e => {
      if (e.start) {
        const y = new Date(e.start).getFullYear();
        if (!isNaN(y)) years.add(y.toString());
      }
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [scrapedEvents]);

  const socialAvailableTypes = useMemo(() => {
    const types = new Set<string>();
    scrapedEvents.forEach(e => {
      if (e.eventType) types.add(e.eventType);
    });
    return Array.from(types).sort();
  }, [scrapedEvents]);

  const filteredSocialEvents = useMemo(() => {
    const now = new Date().getTime();
    return scrapedEvents.filter(e => {
      const startDate = new Date(e.start);
      const endDate = new Date(e.end);
      const startMs = startDate.getTime();
      const endMs = endDate.getTime();

      // Year filter
      if (socialFilterYear && socialFilterYear !== 'all') {
        if (startDate.getFullYear().toString() !== socialFilterYear) return false;
      }

      // Month filter (0-11)
      if (socialFilterMonth && socialFilterMonth !== 'all') {
        if (startDate.getMonth().toString() !== socialFilterMonth) return false;
      }

      // Type filter
      if (socialFilterType && socialFilterType !== 'all') {
        if (e.eventType !== socialFilterType) return false;
      }

      // Status filter
      if (socialFilterStatus === 'upcoming') {
        if (startMs <= now) return false;
      } else if (socialFilterStatus === 'active') {
        if (startMs > now || endMs < now) return false;
      } else if (socialFilterStatus === 'past') {
        if (endMs >= now) return false;
      }

      // Search query
      if (socialSearchQuery.trim()) {
        const query = socialSearchQuery.toLowerCase().trim();
        const name = formatLocalizedString(e.name, lang).toLowerCase();
        const type = (e.eventType || '').toLowerCase();
        if (!name.includes(query) && !type.includes(query) && !e.eventID.toLowerCase().includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [scrapedEvents, socialFilterYear, socialFilterMonth, socialFilterType, socialFilterStatus, socialSearchQuery, lang]);

  const socialSelectedEvent = scrapedEvents.find(e => e.eventID === socialSelectedEventId) || null;
  const { details: socialDynamicDetails } = useDynamicEventDetails(
    socialSelectedEvent?.eventID || '',
    socialSelectedEvent?.link || '',
    Boolean(socialSelectedEvent),
    typeof socialSelectedEvent?.name === 'string' ? socialSelectedEvent.name : undefined
  );
  const socialSpecialDetails = socialSelectedEvent
    ? resolveSpecialEventDetails(
        socialSelectedEvent.eventID,
        typeof socialSelectedEvent.name === 'string' ? socialSelectedEvent.name : '',
        socialDynamicDetails
      )
    : null;

  useEffect(() => {
    if (socialSelectedEvent) {
      const caption = generateSocialCaption(socialSelectedEvent, lang);
      setGeneratedSocialCaption(caption);
    } else {
      setGeneratedSocialCaption('');
    }
  }, [socialSelectedEvent, lang]);

  const handleSendSocialWebhook = async () => {
    if (!socialSelectedEvent || !socialWebhookUrl.trim()) return;
    setSocialSending(true);
    setSocialSendStatus(null);
    try {
      const payload = {
        eventId: socialSelectedEvent.eventID,
        title: formatLocalizedString(socialSelectedEvent.name, lang),
        eventType: socialSelectedEvent.eventType,
        start: socialSelectedEvent.start,
        end: socialSelectedEvent.end,
        caption: generatedSocialCaption,
        imageUrl: resolveImage(socialSelectedEvent.image, socialSelectedEvent.eventType, socialSelectedEvent.name),
        appUrl: 'https://pogoevents.app',
        timestamp: new Date().toISOString()
      };
      const res = await fetch(socialWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setSocialSendStatus({
          type: 'success',
          text: lang === 'cs' ? '✅ Příspěvek byl úspěšně odeslán na Webhook!' : '✅ Post successfully sent to Webhook!'
        });
      } else {
        setSocialSendStatus({
          type: 'error',
          text: (lang === 'cs' ? '❌ Webhook vrátil chybu HTTP ' : '❌ Webhook returned HTTP error ') + res.status
        });
      }
    } catch (err: any) {
      setSocialSendStatus({
        type: 'error',
        text: (lang === 'cs' ? '❌ Chyba sítě při volání webhooku: ' : '❌ Network error calling webhook: ') + err.message
      });
    } finally {
      setSocialSending(false);
    }
  };

  const getHeadingForType = (type: string): string => {
    switch (type) {
      case 'community-day': return 'Community Day';
      case 'pokemon-spotlight-hour': return 'Spotlight Hour';
      case 'raid-hour': return 'Raid Hour';
      case 'raid-battles': return 'Raid Battles';
      case 'raid-day': return 'Raid Day';
      case 'rocket-takeover': return 'Rocket Takeover';
      case 'hatch-day': return 'Hatch Day';
      case 'limited-research': return 'Limited Research';
      case 'showcase': return 'PokéStop Showcase';
      case 'event': return 'Event';
      default: return 'Event';
    }
  };

  const filteredEvents = scrapedEvents.filter(e => {
    const matchesSearch = e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.eventID.toLowerCase().includes(searchQuery.toLowerCase());
    const override = customOverrides.find(o => o.eventID === e.eventID);
    const isHidden = override?.isDeleted;
    const isCustom = (e as any).isCustom || override?.isCustom;
    if (listFilter === 'custom') return matchesSearch && isCustom;
    if (listFilter === 'hidden') return matchesSearch && isHidden;
    return matchesSearch;
  });

  // =================== LOGIN SCREEN ===================
  if (!isLoggedIn) {
    return (
      <div className="admin-login-container">
        <div className="admin-login-card">
          <div className="login-header">
            <Lock size={40} className="login-lock-icon" />
            <h2>{lang === 'cs' ? 'Vstup do Administrace' : 'Admin Portal'}</h2>
            <p>{lang === 'cs' ? 'Přístupné také přes /admin URL' : 'Also accessible via /admin URL'}</p>
          </div>
          <form onSubmit={handleLogin} className="login-form">
            <div className="form-group">
              <input
                type="password"
                placeholder={lang === 'cs' ? 'Administrátorské heslo' : 'Administrator Password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="admin-password-input"
                autoFocus
              />
            </div>
            {error && (
              <div className="admin-form-error">
                <AlertTriangle size={16} /><span>{error}</span>
              </div>
            )}
            <div className="login-buttons-row">
              <button type="button" onClick={onBack} className="admin-btn btn-secondary">
                <ArrowLeft size={16} />{lang === 'cs' ? 'Zpět' : 'Back'}
              </button>
              <button type="submit" className="admin-btn btn-primary">
                {lang === 'cs' ? 'Přihlásit se' : 'Log In'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =================== DASHBOARD ===================
  return (
    <div className="admin-dashboard-container">
      {/* Header */}
      <div className="admin-dashboard-header">
        <div className="dashboard-title-section">
          <h2>{lang === 'cs' ? 'Administrace' : 'Administration'}</h2>
          <span className="admin-badge">Admin</span>
          <span className="admin-url-hint">/admin</span>
        </div>
        <div className="dashboard-header-buttons">
          <button onClick={handleLogout} className="admin-btn btn-secondary">
            {lang === 'cs' ? 'Odhlásit' : 'Log Out'}
          </button>
          <button onClick={onBack} className="admin-btn btn-primary">
            <ArrowLeft size={16} />{lang === 'cs' ? 'Zpět do aplikace' : 'Back to App'}
          </button>
        </div>
      </div>

      {/* Admin Navigation Tabs */}
      <div className="admin-nav-tabs">
        <button className={`admin-nav-btn ${adminTab === 'events' ? 'active' : ''}`} onClick={() => setAdminTab('events')}>
          <Edit size={15} />{lang === 'cs' ? 'Události' : 'Events'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'guides' ? 'active' : ''}`} onClick={() => setAdminTab('guides')}>
          <BookOpen size={15} />{lang === 'cs' ? 'Články & Návody' : 'Articles & Guides'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'raids' ? 'active' : ''}`} onClick={() => setAdminTab('raids')}>
          <Swords size={15} />{lang === 'cs' ? 'Správa Raidů' : 'Raid Bosses'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'rotations' ? 'active' : ''}`} onClick={() => setAdminTab('rotations')}>
          <Database size={15} />{lang === 'cs' ? 'Rotace & Hlášení' : 'Rotations & Reports'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'friends' ? 'active' : ''}`} onClick={() => setAdminTab('friends')}>
          <Users size={15} />{lang === 'cs' ? 'Friend Kódy' : 'Friend Codes'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'pokedle' ? 'active' : ''}`} onClick={() => setAdminTab('pokedle')}>
          <Gamepad2 size={15} />{lang === 'cs' ? 'PoGoDle Statistiky' : 'PoGoDle Stats'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'social' ? 'active' : ''}`} onClick={() => setAdminTab('social')}>
          <Share2 size={15} />{lang === 'cs' ? 'TikTok & IG Hub' : 'TikTok & IG Hub'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'icons' ? 'active' : ''}`} onClick={() => setAdminTab('icons')}>
          <Sparkles size={15} />{lang === 'cs' ? 'Ikony Pokémonů' : 'Pokémon Icons'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'scraper' ? 'active' : ''}`} onClick={() => setAdminTab('scraper')}>
          <RefreshCw size={15} />{lang === 'cs' ? 'Scraper' : 'Scraper'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'import' ? 'active' : ''}`} onClick={() => setAdminTab('import')}>
          <Upload size={15} />{lang === 'cs' ? 'Import' : 'Import'}
        </button>
        <button className={`admin-nav-btn ${adminTab === 'cache' ? 'active' : ''}`} onClick={() => setAdminTab('cache')}>
          <Server size={15} />{lang === 'cs' ? 'Cache' : 'Cache'}
        </button>
      </div>

      {/* ===== TAB: GUIDES & ARTICLES ===== */}
      {adminTab === 'guides' && (
        <div className="admin-guides-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Header Action Bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px', background: 'rgba(255,255,255,0.03)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <BookOpen size={22} style={{ color: '#4FC3F7' }} />
                {lang === 'cs' ? 'Správa článků & Průvodců' : 'Articles & Guides Manager'}
              </h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {lang === 'cs'
                  ? 'Upravujte výchozí články, publikujte nové a generujte čisté indexovatelné URL adresy pro sdílení.'
                  : 'Manage stock guides, write new articles, and generate clean indexable URLs for easy sharing.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                onClick={handleCreateNewGuide}
                className="admin-btn btn-success"
              >
                <Plus size={15} />
                {lang === 'cs' ? 'Nový článek' : 'New Article'}
              </button>
              <button
                type="button"
                onClick={handleExportGuidesJson}
                className="admin-btn btn-secondary"
                title="Stáhnout zálohu všech článků v JSON"
              >
                <Download size={14} />
                {lang === 'cs' ? 'Export JSON' : 'Export JSON'}
              </button>
              <input
                type="file"
                accept=".json"
                ref={guidesImportFileInputRef}
                onChange={handleImportGuidesJson}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                onClick={() => guidesImportFileInputRef.current?.click()}
                className="admin-btn btn-secondary"
                title="Importovat články ze souboru JSON"
              >
                <Upload size={14} />
                {lang === 'cs' ? 'Import JSON' : 'Import JSON'}
              </button>
              <button
                type="button"
                onClick={fetchAdminGuides}
                className="admin-btn btn-secondary"
                title="Znovu načíst data ze serveru"
                disabled={guidesLoading}
              >
                <RefreshCw size={14} className={guidesLoading ? 'spin' : ''} />
                {lang === 'cs' ? 'Obnovit' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* Feedback Messages */}
          {guidesMsg && (
            <div className={guidesMsg.type === 'error' ? 'admin-form-error' : 'admin-form-success'}>
              {guidesMsg.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle size={16} />}
              <span>{guidesMsg.text}</span>
            </div>
          )}

          {/* Main Content Layout */}
          <div className="admin-dashboard-layout admin-guides-layout">
            {/* Left Sidebar List */}
            <div className="admin-sidebar-list admin-guides-sidebar">
              <div className="sidebar-list-controls">
                <div className="search-box-container">
                  <Search size={16} className="search-icon" />
                  <input
                    type="text"
                    placeholder={lang === 'cs' ? 'Hledat v článcích...' : 'Search guides...'}
                    value={guidesSearchQuery}
                    onChange={(e) => setGuidesSearchQuery(e.target.value)}
                    className="admin-search-input"
                  />
                </div>
                <div className="admin-list-tabs">
                  {(['all', 'custom', 'modified', 'hidden'] as const).map(f => (
                    <button
                      key={f}
                      type="button"
                      className={`list-tab-btn ${guidesFilter === f ? 'active' : ''}`}
                      onClick={() => setGuidesFilter(f)}
                    >
                      {f === 'all' ? (lang === 'cs' ? 'Vše' : 'All') :
                       f === 'custom' ? (lang === 'cs' ? 'Vlastní' : 'Custom') :
                       f === 'modified' ? (lang === 'cs' ? 'Upraveno' : 'Modified') :
                       (lang === 'cs' ? 'Skryté' : 'Hidden')}
                      {f === 'all' && ` (${adminGuides.length})`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="admin-events-scroller">
                {guidesLoading ? (
                  <div className="no-events-found" style={{ padding: '30px 10px', textAlign: 'center' }}>
                    <RefreshCw size={24} className="spin" style={{ color: '#4FC3F7', margin: '0 auto 10px auto' }} />
                    <p>{lang === 'cs' ? 'Načítám články...' : 'Loading articles...'}</p>
                  </div>
                ) : filteredGuides.length === 0 ? (
                  <div className="no-events-found">
                    <p>{lang === 'cs' ? 'Žádné články nenalezeny' : 'No articles found'}</p>
                  </div>
                ) : (
                  filteredGuides.map(guide => {
                    const isSelected = selectedGuide?.slug === guide.slug;
                    return (
                      <div
                        key={guide.slug}
                        className={`admin-guide-card ${isSelected ? 'selected' : ''} ${guide.isHidden ? 'hidden-guide' : ''}`}
                        onClick={() => handleSelectGuide(guide)}
                      >
                        <div className="guide-card-header-row">
                          <span className="guide-category-chip">
                            {renderGuideIcon(guide.iconName, 12)}
                            {guide.category?.[lang] || guide.category?.cs || 'Průvodce'}
                          </span>
                          <div className="guide-card-badges">
                            {guide.isCustom && <span className="guide-badge custom">vlastní</span>}
                            {!guide.isCustom && guide.isModified && <span className="guide-badge modified">upraveno</span>}
                            {!guide.isCustom && !guide.isModified && <span className="guide-badge default">výchozí</span>}
                            {guide.isHidden && <span className="guide-badge hidden"><EyeOff size={10} /> skrytý</span>}
                            {guide.featured && <span className="guide-badge featured"><Star size={10} /></span>}
                          </div>
                        </div>

                        <h4 className="guide-card-title">
                          {guide.title?.[lang] || guide.title?.cs || guide.slug}
                        </h4>

                        <div className="guide-card-url-row">
                          <code className="guide-slug-tag">/{lang}/guides/{guide.slug}</code>
                          <div className="guide-card-quick-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="guide-mini-btn"
                              onClick={() => handleCopyGuideUrl(guide.slug)}
                              title={lang === 'cs' ? 'Kopírovat URL adresu' : 'Copy URL'}
                            >
                              {guideCopiedSlug === guide.slug ? <Check size={12} color="#22c55e" /> : <Copy size={12} />}
                            </button>
                            <a
                              href={`/${lang}/guides/${guide.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="guide-mini-btn"
                              title={lang === 'cs' ? 'Otevřít článek na webu' : 'Open in app'}
                            >
                              <ExternalLink size={12} />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Editor Container */}
            <div className="admin-form-container admin-guide-editor-container">
              {selectedGuide ? (
                <div className="admin-guide-editor">
                  {/* Editor Header */}
                  <div className="admin-guide-editor-header">
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Edit size={18} style={{ color: '#4FC3F7' }} />
                        {selectedGuide.isCustom
                          ? (lang === 'cs' ? 'Editace vlastního článku' : 'Edit Custom Guide')
                          : (lang === 'cs' ? 'Úprava výchozího článku' : 'Override Default Guide')}
                      </h3>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        ID: <code>{formGuideId || formGuideSlug}</code>
                      </span>
                    </div>

                    <div className="admin-editor-mode-toggle">
                      <button
                        type="button"
                        className={`mode-toggle-btn ${guideEditMode === 'visual' ? 'active' : ''}`}
                        onClick={() => handleToggleGuideEditMode('visual')}
                      >
                        <Eye size={13} /> {lang === 'cs' ? 'Vizuální bloky' : 'Visual Blocks'}
                      </button>
                      <button
                        type="button"
                        className={`mode-toggle-btn ${guideEditMode === 'json' ? 'active' : ''}`}
                        onClick={() => handleToggleGuideEditMode('json')}
                      >
                        <FileJson size={13} /> {lang === 'cs' ? 'JSON kód' : 'JSON Raw'}
                      </button>
                    </div>
                  </div>

                  {/* Public URL Live Banner */}
                  <div className="guide-editor-url-banner">
                    <div className="guide-url-info">
                      <span className="guide-url-label">{lang === 'cs' ? 'Čistá URL adresa pro sdílení & indexaci:' : 'Public Shareable & Indexable URL:'}</span>
                      <code className="guide-url-preview-code">
                        {typeof window !== 'undefined' ? window.location.origin : 'https://pogoevents.app'}/{lang}/guides/{formGuideSlug || '...'}
                      </code>
                    </div>
                    <div className="guide-url-actions">
                      <button
                        type="button"
                        className="admin-btn btn-secondary"
                        onClick={() => handleCopyGuideUrl(formGuideSlug)}
                        disabled={!formGuideSlug}
                      >
                        {guideCopiedSlug === formGuideSlug ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
                        {guideCopiedSlug === formGuideSlug ? (lang === 'cs' ? 'Zkopírováno!' : 'Copied!') : (lang === 'cs' ? 'Kopírovat URL' : 'Copy URL')}
                      </button>
                      <a
                        href={`/${lang}/guides/${formGuideSlug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-btn btn-secondary"
                        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <ExternalLink size={14} />
                        {lang === 'cs' ? 'Zobrazit na webu' : 'View in app'}
                      </a>
                    </div>
                  </div>

                  {guideEditMode === 'visual' ? (
                    <form onSubmit={handleSaveGuide} className="guide-visual-form">
                      {/* Language Switcher Tabs */}
                      <div className="guide-lang-tabs-container">
                        <div className="guide-lang-tabs">
                          {(['cs', 'en', 'ja', 'ru'] as const).map(l => (
                            <button
                              key={l}
                              type="button"
                              className={`guide-lang-tab-btn ${guideLangTab === l ? 'active' : ''}`}
                              onClick={() => setGuideLangTab(l)}
                            >
                              <span className="lang-code">{l.toUpperCase()}</span>
                              <span className="lang-name">
                                {l === 'cs' ? 'Čeština (Výchozí)' : l === 'en' ? 'English' : l === 'ja' ? '日本語' : 'Русский'}
                              </span>
                              {formGuideTitle[l] && <span className="lang-filled-dot" title="Vyplněno" />}
                            </button>
                          ))}
                        </div>
                        <div className="guide-lang-help">
                          {lang === 'cs'
                            ? `Aktuálně upravujete texty pro: ${guideLangTab.toUpperCase()}. Pokud cizojazyčné záložky nevyplníte, systém automaticky použije českou verzi.`
                            : `Editing strings for ${guideLangTab.toUpperCase()}. Blank translations fallback to Czech.`}
                        </div>
                      </div>

                      {/* Core Metadata Grid */}
                      <div className="form-grid">
                        {/* Slug */}
                        <div className="form-field full-width-field">
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>{lang === 'cs' ? 'URL Slug (identifikátor v URL adrese)' : 'URL Slug'} <strong style={{ color: '#ef4444' }}>*</strong></span>
                            <button
                              type="button"
                              onClick={handleGenerateSlugFromTitle}
                              className="slug-generate-btn"
                              title="Automaticky vygenerovat z názvu"
                            >
                              <Zap size={12} /> {lang === 'cs' ? 'Vygenerovat z názvu' : 'Generate from Title'}
                            </button>
                          </label>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600 }}>/{lang}/guides/</span>
                            <input
                              type="text"
                              value={formGuideSlug}
                              onChange={(e) => {
                                const val = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-');
                                setFormGuideSlug(val);
                                if (formGuideIsCustom) setFormGuideId(val);
                              }}
                              placeholder="napr-jak-chytit-galarian-birds"
                              required
                              style={{ flex: 1 }}
                            />
                          </div>
                        </div>

                        {/* Title */}
                        <div className="form-field full-width-field">
                          <label>
                            {lang === 'cs' ? `Název článku (${guideLangTab.toUpperCase()})` : `Article Title (${guideLangTab.toUpperCase()})`}
                            {(guideLangTab === 'cs' || guideLangTab === 'en') && <strong style={{ color: '#ef4444' }}> *</strong>}
                          </label>
                          <input
                            type="text"
                            value={formGuideTitle[guideLangTab] || ''}
                            onChange={(e) => {
                              const newTitle = e.target.value;
                              setFormGuideTitle({ ...formGuideTitle, [guideLangTab]: newTitle });
                              if (guideLangTab === 'cs' && formGuideIsCustom && (formGuideSlug.startsWith('novy-navod-') || !formGuideSlug)) {
                                const generated = newTitle
                                  .normalize('NFD')
                                  .replace(/[\u0300-\u036f]/g, '')
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]+/g, '-')
                                  .replace(/(^-|-$)+/g, '');
                                if (generated) {
                                  setFormGuideSlug(generated);
                                  setFormGuideId(generated);
                                }
                              }
                            }}
                            placeholder={guideLangTab === 'cs' ? 'např. Kompletní průvodce chytáním Galarian Birds' : 'Title in this language...'}
                            required={guideLangTab === 'cs' || guideLangTab === 'en'}
                          />
                        </div>

                        {/* Subtitle */}
                        <div className="form-field full-width-field">
                          <label>{lang === 'cs' ? `Podtitul (${guideLangTab.toUpperCase()})` : `Subtitle (${guideLangTab.toUpperCase()})`}</label>
                          <input
                            type="text"
                            value={formGuideSubtitle[guideLangTab] || ''}
                            onChange={(e) => setFormGuideSubtitle({ ...formGuideSubtitle, [guideLangTab]: e.target.value })}
                            placeholder={guideLangTab === 'cs' ? 'např. Strategie pro Daily Adventure Incense, Master Ball a techniky hodu' : 'Short subtitle / summary...'}
                          />
                        </div>

                        {/* Category */}
                        <div className="form-field full-width-field">
                          <label>{lang === 'cs' ? `Kategorie (${guideLangTab.toUpperCase()})` : `Category (${guideLangTab.toUpperCase()})`}</label>
                          <input
                            type="text"
                            value={formGuideCategory[guideLangTab] || ''}
                            onChange={(e) => setFormGuideCategory({ ...formGuideCategory, [guideLangTab]: e.target.value })}
                            placeholder="např. Legendární průvodci & Denní mechaniky"
                          />
                          <div className="guide-preset-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                            {GUIDE_CATEGORY_SUGGESTIONS.map(cat => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setFormGuideCategory({ ...formGuideCategory, [guideLangTab]: cat })}
                                className="guide-preset-chip"
                              >
                                {cat}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Author */}
                        <div className="form-field">
                          <label>{lang === 'cs' ? 'Autor' : 'Author'}</label>
                          <input
                            type="text"
                            value={formGuideAuthor}
                            onChange={(e) => setFormGuideAuthor(e.target.value)}
                            placeholder="PoGo Events Team"
                          />
                        </div>

                        {/* Read Time */}
                        <div className="form-field">
                          <label>{lang === 'cs' ? 'Doba čtení' : 'Read Time'}</label>
                          <input
                            type="text"
                            value={formGuideReadTime}
                            onChange={(e) => setFormGuideReadTime(e.target.value)}
                            placeholder="5 min"
                          />
                        </div>

                        {/* Updated Date */}
                        <div className="form-field">
                          <label>{lang === 'cs' ? 'Datum aktualizace (YYYY-MM-DD)' : 'Updated Date (YYYY-MM-DD)'}</label>
                          <input
                            type="date"
                            value={formGuideUpdatedAt}
                            onChange={(e) => setFormGuideUpdatedAt(e.target.value)}
                          />
                        </div>

                        {/* Icon */}
                        <div className="form-field">
                          <label>{lang === 'cs' ? 'Ikona kategorie' : 'Category Icon'}</label>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div className="guide-icon-preview-box">
                              {renderGuideIcon(formGuideIconName, 18)}
                            </div>
                            <select
                              value={formGuideIconName}
                              onChange={(e) => setFormGuideIconName(e.target.value)}
                              style={{ flex: 1 }}
                            >
                              {GUIDE_AVAILABLE_ICONS.map(ic => (
                                <option key={ic} value={ic}>{ic}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Toggles */}
                        <div className="form-field checkbox-field">
                          <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={formGuideFeatured}
                              onChange={(e) => setFormGuideFeatured(e.target.checked)}
                            />
                            <span><Star size={14} style={{ color: '#facc15', verticalAlign: 'middle' }} /> {lang === 'cs' ? 'Doporučený článek (Featured)' : 'Featured Article'}</span>
                          </label>
                        </div>

                        <div className="form-field checkbox-field">
                          <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={formGuideIsHidden}
                              onChange={(e) => setFormGuideIsHidden(e.target.checked)}
                            />
                            <span><EyeOff size={14} style={{ color: '#ef4444', verticalAlign: 'middle' }} /> {lang === 'cs' ? 'Skrýt článek na webu (Hidden)' : 'Hide article from web'}</span>
                          </label>
                        </div>

                        {/* Hero Image */}
                        <div className="form-field full-width-field" style={{ background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                          <label style={{ fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Image size={15} style={{ color: '#38bdf8' }} />
                            {lang === 'cs' ? 'Hlavní obrázek / Artwork článku (Hero Image)' : 'Hero Image / Artwork'}
                          </label>
                          
                          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                            <input type="file" accept="image/*" ref={guideHeroFileInputRef} onChange={handleGuideHeroFileUpload} style={{ display: 'none' }} />
                            <button
                              type="button"
                              className="admin-btn btn-secondary"
                              onClick={() => guideHeroFileInputRef.current?.click()}
                            >
                              <Upload size={13} /> {lang === 'cs' ? 'Nahrát soubor z PC/Mobilu' : 'Upload file from PC/Mobile'}
                            </button>
                          </div>

                          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                            <input
                              type="text"
                              value={formGuideImageUrl}
                              onChange={(e) => setFormGuideImageUrl(e.target.value)}
                              placeholder="https://... nebo vložte URL obrázku"
                              style={{ flex: 1 }}
                            />
                            {formGuideImageUrl && (
                              <button
                                type="button"
                                className="admin-btn btn-secondary"
                                onClick={() => setFormGuideImageUrl('')}
                                title="Vymazat obrázek"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>

                          <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              {lang === 'cs' ? 'Nebo použít artwork Pokémona:' : 'Or use Pokémon artwork:'}
                            </span>
                            {['Articuno', 'Zapdos', 'Moltres', 'Mewtwo', 'Rayquaza', 'Necrozma', 'Lucario', 'Ditto', 'Vivillon', 'Eevee', 'Zygarde', 'Gengar'].map(p => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => handlePickPokemonHeroSprite(p)}
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  background: 'rgba(255,255,255,0.06)',
                                  border: '1px solid rgba(255,255,255,0.12)',
                                  color: 'var(--text-secondary)',
                                  cursor: 'pointer'
                                }}
                              >
                                {p}
                              </button>
                            ))}
                          </div>

                          {formGuideImageUrl && (
                            <div style={{ marginTop: '12px', textAlign: 'center', background: 'rgba(0,0,0,0.3)', padding: '10px', borderRadius: '8px' }}>
                              <img
                                src={formGuideImageUrl}
                                alt="Hero Preview"
                                style={{ maxHeight: '140px', maxWidth: '100%', objectFit: 'contain', borderRadius: '6px' }}
                                onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0.3'; }}
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Visual Sections Builder */}
                      <div className="guide-sections-builder" style={{ marginTop: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                          <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <FileText size={18} style={{ color: '#38bdf8' }} />
                            {lang === 'cs' ? `Sekce článku (${formGuideSections.length})` : `Article Sections (${formGuideSections.length})`}
                          </h3>
                          <button
                            type="button"
                            onClick={handleAddSection}
                            className="admin-btn btn-secondary"
                            style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                          >
                            <Plus size={14} /> {lang === 'cs' ? 'Přidat sekci' : 'Add Section'}
                          </button>
                        </div>

                        <div className="guide-sections-list" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          {formGuideSections.map((sec, idx) => {
                            const headingText = sec.heading?.[guideLangTab] || sec.heading?.cs || '';
                            const contentText = sec.content?.[guideLangTab] || '';
                            const tipsList = sec.tips?.[guideLangTab] || [];
                            const pokemonList = sec.pokemon || [];

                            return (
                              <div key={sec.id || idx} className="guide-section-card">
                                <div className="guide-section-card-header">
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span className="guide-section-number">#{idx + 1}</span>
                                    <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                      {headingText || (lang === 'cs' ? 'Bez nadpisu' : 'Untitled Section')}
                                    </strong>
                                  </div>
                                  <div className="guide-section-card-tools">
                                    <button
                                      type="button"
                                      className="guide-mini-btn"
                                      onClick={() => handleMoveSection(idx, 'up')}
                                      disabled={idx === 0}
                                      title={lang === 'cs' ? 'Posunout nahoru' : 'Move up'}
                                    >
                                      <ArrowUp size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="guide-mini-btn"
                                      onClick={() => handleMoveSection(idx, 'down')}
                                      disabled={idx === formGuideSections.length - 1}
                                      title={lang === 'cs' ? 'Posunout dolů' : 'Move down'}
                                    >
                                      <ArrowDown size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="guide-mini-btn btn-danger-icon"
                                      onClick={() => handleRemoveSection(idx)}
                                      title={lang === 'cs' ? 'Odebrat sekci' : 'Remove section'}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>

                                <div className="guide-section-card-body">
                                  {/* Heading Input */}
                                  <div className="form-field" style={{ marginBottom: '12px' }}>
                                    <label style={{ fontSize: '0.78rem' }}>
                                      {lang === 'cs' ? `Nadpis sekce (${guideLangTab.toUpperCase()})` : `Section Heading (${guideLangTab.toUpperCase()})`}
                                    </label>
                                    <input
                                      type="text"
                                      value={headingText}
                                      onChange={(e) => handleSectionTextChange(idx, 'heading', e.target.value)}
                                      placeholder={lang === 'cs' ? 'např. Mechaniky střetnutí a útěk' : 'Section heading...'}
                                    />
                                  </div>

                                  {/* Formatting Toolbar */}
                                  <div className="guide-formatting-toolbar">
                                    <button
                                      type="button"
                                      onClick={() => handleInsertSectionFormatting(idx, '**tučný text**')}
                                      title="Tučné písmo"
                                    >
                                      <strong>B</strong>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleInsertSectionFormatting(idx, '*kurzíva*')}
                                      title="Kurzíva"
                                    >
                                      <em>I</em>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleInsertSectionFormatting(idx, '\n### Podnadpis H3\n')}
                                      title="Podnadpis H3"
                                    >
                                      H3
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleInsertSectionFormatting(idx, '\n- Položka seznamu 1\n- Položka seznamu 2\n')}
                                      title="Odrážkový seznam"
                                    >
                                      • Seznam
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleInsertSectionFormatting(idx, '\n![Popis obrázku](https://...)\n')}
                                      title="Vložit obrázek"
                                    >
                                      🖼️ Obrázek
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleInsertSectionFormatting(idx, ' [Text odkazu](https://...) ')}
                                      title="Vložit odkaz"
                                    >
                                      🔗 Odkaz
                                    </button>
                                  </div>

                                  {/* Content Textarea */}
                                  <div className="form-field" style={{ marginBottom: '12px' }}>
                                    <textarea
                                      rows={6}
                                      value={contentText}
                                      onChange={(e) => handleSectionTextChange(idx, 'content', e.target.value)}
                                      placeholder={lang === 'cs' ? 'Napište obsah sekce... Podporuje formátování markdown, obrázky a odkazy.' : 'Write section content in markdown...'}
                                      className="guide-section-textarea"
                                    />
                                  </div>

                                  {/* Tips */}
                                  <div className="guide-tips-editor-box">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                      <label style={{ fontSize: '0.78rem', margin: 0, display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <Sparkles size={13} style={{ color: '#facc15' }} />
                                        {lang === 'cs' ? `Užitečné tipy (${tipsList.length})` : `Helpful Tips (${tipsList.length})`}
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => handleAddSectionTip(idx)}
                                        style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '4px', background: 'rgba(250, 204, 21, 0.15)', border: '1px solid rgba(250, 204, 21, 0.3)', color: '#facc15', cursor: 'pointer' }}
                                      >
                                        + Přidat tip
                                      </button>
                                    </div>
                                    {tipsList.length > 0 ? (
                                      <div className="guide-tips-list">
                                        {tipsList.map((tip, tipIdx) => (
                                          <div key={tipIdx} className="guide-tip-item">
                                            <span>💡 {tip}</span>
                                            <button
                                              type="button"
                                              onClick={() => handleRemoveSectionTip(idx, tipIdx)}
                                              title="Smazat tip"
                                            >
                                              <X size={12} />
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                        {lang === 'cs' ? 'Žádné tipy v této sekci' : 'No tips in this section'}
                                      </span>
                                    )}
                                  </div>

                                  {/* Pokemon Chips */}
                                  <div className="guide-pokes-editor-box" style={{ marginTop: '10px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                      <label style={{ fontSize: '0.78rem', margin: 0, display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <Egg size={13} style={{ color: '#38bdf8' }} />
                                        {lang === 'cs' ? `Přiřazení Pokémoni (${pokemonList.length})` : `Tagged Pokémon (${pokemonList.length})`}
                                      </label>
                                    </div>

                                    {/* Chips List */}
                                    <div className="guide-pokemon-chips">
                                      {pokemonList.map(pokeName => (
                                        <div key={pokeName} className="guide-pokemon-chip">
                                          <img
                                            src={getPokemonIconUrl(pokeName)}
                                            alt={pokeName}
                                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                          />
                                          <span>{pokeName}</span>
                                          <button
                                            type="button"
                                            onClick={() => handleRemovePokemonFromSection(idx, pokeName)}
                                            title="Odebrat Pokémona"
                                          >
                                            <X size={10} />
                                          </button>
                                        </div>
                                      ))}
                                    </div>

                                    {/* Inline Add Input */}
                                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                                      <input
                                        type="text"
                                        placeholder="Název Pokémona (např. Pikachu)..."
                                        value={activePokemonChipInput[idx] || ''}
                                        onChange={(e) => setActivePokemonChipInput({ ...activePokemonChipInput, [idx]: e.target.value })}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            if (activePokemonChipInput[idx]) {
                                              handleAddPokemonToSection(idx, activePokemonChipInput[idx]);
                                              setActivePokemonChipInput({ ...activePokemonChipInput, [idx]: '' });
                                            }
                                          }
                                        }}
                                        style={{ fontSize: '0.75rem', padding: '4px 8px', flex: 1 }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (activePokemonChipInput[idx]) {
                                            handleAddPokemonToSection(idx, activePokemonChipInput[idx]);
                                            setActivePokemonChipInput({ ...activePokemonChipInput, [idx]: '' });
                                          }
                                        }}
                                        style={{ fontSize: '0.75rem', padding: '4px 10px', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.2)', border: '1px solid rgba(56, 189, 248, 0.4)', color: '#38bdf8', cursor: 'pointer' }}
                                      >
                                        + Přidat
                                      </button>
                                    </div>

                                    {/* Quick chips */}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                      {POPULAR_POKEMON_SUGGESTIONS.slice(0, 8).map(p => (
                                        <button
                                          key={p}
                                          type="button"
                                          onClick={() => handleAddPokemonToSection(idx, p)}
                                          style={{ fontSize: '0.66rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-muted)', cursor: 'pointer' }}
                                        >
                                          {p}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={handleAddSection}
                            className="guide-add-section-big-btn"
                          >
                            <Plus size={16} />
                            {lang === 'cs' ? 'Přidat další sekci článku' : 'Add another section'}
                          </button>
                        </div>
                      </div>

                      {/* Bottom Action Footer */}
                      <div className="form-actions" style={{ marginTop: '24px', display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                          <button type="submit" className="admin-btn btn-success" style={{ padding: '10px 22px', fontSize: '0.95rem' }}>
                            <Save size={16} />
                            {lang === 'cs' ? 'Uložit článek' : 'Save Guide'}
                          </button>
                          {selectedGuide && !selectedGuide.isCustom && selectedGuide.isModified && (
                            <button
                              type="button"
                              className="admin-btn btn-secondary"
                              onClick={() => handleResetDefaultGuide(selectedGuide)}
                              title="Vrátit článek do původního stavu"
                            >
                              <RotateCcw size={15} />
                              {lang === 'cs' ? 'Obnovit výchozí verzi' : 'Reset to Default'}
                            </button>
                          )}
                          {selectedGuide && (
                            <button
                              type="button"
                              className={selectedGuide.isCustom ? 'admin-btn btn-danger' : 'admin-btn btn-secondary'}
                              onClick={() => handleDeleteOrHideGuide(selectedGuide)}
                            >
                              {selectedGuide.isCustom ? (
                                <><Trash2 size={15} /> {lang === 'cs' ? 'Smazat článek' : 'Delete Guide'}</>
                              ) : selectedGuide.isHidden ? (
                                <><Eye size={15} /> {lang === 'cs' ? 'Znovu zobrazit na webu' : 'Unhide Guide'}</>
                              ) : (
                                <><EyeOff size={15} /> {lang === 'cs' ? 'Skrýt z webu' : 'Hide Guide'}</>
                              )}
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          className="admin-btn btn-secondary"
                          onClick={() => setSelectedGuide(null)}
                        >
                          {lang === 'cs' ? 'Zavřít editor' : 'Close Editor'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    /* JSON Raw Editor */
                    <div className="guide-json-form" style={{ marginTop: '16px' }}>
                      <div style={{ background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.2)', padding: '12px 16px', borderRadius: '10px', marginBottom: '14px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <p style={{ margin: 0 }}>
                          {lang === 'cs'
                            ? 'Můžete přímo editovat kompletní JSON strukturu článku (všechny jazyky, sekce, tipy a tagy). Po uložení budou data ihned zvalidována a uložena.'
                            : 'Directly edit complete JSON article structure. Validated and saved upon submit.'}
                        </p>
                      </div>
                      <textarea
                        rows={24}
                        value={formGuideJson}
                        onChange={(e) => setFormGuideJson(e.target.value)}
                        className="admin-textarea"
                        style={{ fontFamily: 'monospace', fontSize: '0.82rem', lineHeight: '1.5', width: '100%', boxSizing: 'border-box' }}
                      />
                      <div className="form-actions" style={{ marginTop: '16px', display: 'flex', gap: '10px' }}>
                        <button
                          type="button"
                          onClick={() => handleSaveGuide()}
                          className="admin-btn btn-success"
                        >
                          <Save size={16} />
                          {lang === 'cs' ? 'Uložit JSON' : 'Save JSON'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleGuideEditMode('visual')}
                          className="admin-btn btn-secondary"
                        >
                          <Eye size={15} />
                          {lang === 'cs' ? 'Zpět do vizuálního editoru' : 'Back to Visual Blocks'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="admin-form-placeholder">
                  <BookOpen size={48} className="db-placeholder-icon" />
                  <p>
                    {lang === 'cs'
                      ? 'Vyberte článek ze seznamu vlevo nebo klikněte na "+ Nový článek".'
                      : 'Select a guide from the list on the left or click "+ New Article".'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== TAB: RAIDS ===== */}
      {adminTab === 'raids' && (
        <div className="admin-raids-layout" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Action Header */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', background: 'rgba(255,255,255,0.03)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Swords size={20} style={{ color: '#4FC3F7' }} />
                {lang === 'cs' ? 'Správa Raid Bossů & Rotací' : 'Raid Boss & Rotation Management'}
              </h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {lang === 'cs'
                  ? 'Zde můžete okamžitě obnovit aktuální raid lineup, skrýt libovolného bosse nebo ručně přidat nového.'
                  : 'Manage active raid bosses, force refresh rotations, or override current lineups.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                className="admin-btn btn-secondary"
                onClick={handleRefreshRaids}
                disabled={raidsRefreshing}
                title={lang === 'cs' ? 'Vynutit okamžitý re-scrape a pročištění keše raidů' : 'Force fresh scrape & clear raid cache'}
              >
                <RefreshCw size={15} className={raidsRefreshing ? 'spin' : ''} />
                {lang === 'cs' ? 'Pročistit & Obnovit Raidy' : 'Refresh & Clear Raids'}
              </button>
              <button
                className="admin-btn btn-primary"
                onClick={() => setShowRaidModal(true)}
              >
                <Plus size={15} />
                {lang === 'cs' ? 'Přidat Raid Bosse' : 'Add Raid Boss'}
              </button>
            </div>
          </div>

          {/* Live JSON Reconciliation & Scheduled Timer Panel */}
          {raidReconciliation && (
            <div
              style={{
                background: 'rgba(56, 189, 248, 0.06)',
                border: '1px solid rgba(56, 189, 248, 0.22)',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                fontSize: '0.82rem'
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                    {lang === 'cs' ? 'Live JSON Sync & Časovače:' : 'Live JSON Sync & Timers:'}
                  </span>
                  <span style={{ padding: '2px 8px', borderRadius: '999px', background: 'rgba(42, 117, 187, 0.18)', color: '#93D4FF', fontWeight: 700, fontSize: '0.72rem' }}>
                    {String(raidReconciliation.upstreamSource || 'none').toUpperCase()} ({raidReconciliation.upstreamCount ?? 0})
                  </span>
                  <span style={{ padding: '2px 8px', borderRadius: '999px', background: 'rgba(34,197,94,0.16)', color: '#4ade80', fontWeight: 700, fontSize: '0.72rem' }}>
                    +{raidReconciliation.added?.length ?? 0} {lang === 'cs' ? 'doplněno' : 'added'}
                  </span>
                  <span style={{ padding: '2px 8px', borderRadius: '999px', background: 'rgba(239,68,68,0.16)', color: '#f87171', fontWeight: 700, fontSize: '0.72rem' }}>
                    -{raidReconciliation.removed?.length ?? 0} {lang === 'cs' ? 'odstraněno' : 'removed'}
                  </span>
                </div>
                {raidReconciliation.nextTransitionAt && (
                  <span style={{ color: '#7dd3fc', fontWeight: 600, fontSize: '0.76rem' }}>
                    ⏰ {lang === 'cs' ? 'Další automatická změna:' : 'Next auto-transition:'}{' '}
                    {new Date(raidReconciliation.nextTransitionAt).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US')}
                    {raidReconciliation.nextTransitionReason ? ` (${raidReconciliation.nextTransitionReason})` : ''}
                    {raidTimerArmedFor ? ' ✓' : ''}
                  </span>
                )}
              </div>

              {Array.isArray(raidReconciliation.upcoming) && raidReconciliation.upcoming.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                  <strong style={{ color: 'var(--text-secondary)' }}>
                    {lang === 'cs' ? 'Naplánované nadcházející:' : 'Scheduled upcoming:'}
                  </strong>
                  {raidReconciliation.upcoming.slice(0, 6).map((up: any, i: number) => (
                    <span
                      key={`${up.name}-${up.tier}-${i}`}
                      style={{
                        padding: '2px 7px',
                        borderRadius: '6px',
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid var(--border-color)'
                      }}
                    >
                      {up.name} ({String(up.tier).toUpperCase()}) · {String(up.startTime || '').slice(0, 10)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Status Message */}
          {raidMsg && (
            <div className={`status-alert ${raidMsg.type}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', borderRadius: '12px', background: raidMsg.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)', border: raidMsg.type === 'success' ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)', color: raidMsg.type === 'success' ? '#4ade80' : '#f87171', fontSize: '0.85rem' }}>
              {raidMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              <span>{raidMsg.text}</span>
            </div>
          )}

          {raidsLoading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={24} className="spin" style={{ margin: '0 auto 12px auto' }} />
              <p>{lang === 'cs' ? 'Načítání raid bossů...' : 'Loading raid bosses...'}</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* Live Active Raid Bosses */}
              <div>
                <h3 style={{ fontSize: '1rem', margin: '0 0 12px 0', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Zap size={16} style={{ color: '#facc15' }} />
                  {lang === 'cs' ? 'Aktuálně Zobrazovaní Raid Bossové' : 'Currently Active Raid Bosses'}
                  <span style={{ fontSize: '0.75rem', background: 'rgba(42, 117, 187, 0.2)', color: '#4FC3F7', padding: '2px 8px', borderRadius: '12px' }}>
                    {liveRaidBosses.length}
                  </span>
                </h3>

                {liveRaidBosses.length === 0 ? (
                  <div style={{ padding: '24px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    {lang === 'cs' ? 'Žádní raid bossové nebyly nalezeni. Klikněte na tlačítko Obnovit Raidy.' : 'No active raid bosses found. Click Refresh & Clear Raids.'}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
                    {liveRaidBosses.map((boss: any, idx: number) => {
                      const iconUrl = boss.image || getPokemonIconUrl(boss.name);
                      return (
                        <div
                          key={`${boss.name}-${boss.tier}-${idx}`}
                          style={{
                            background: 'rgba(20, 24, 36, 0.75)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '16px',
                            padding: '14px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px',
                            backdropFilter: 'blur(12px)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.3)', borderRadius: '12px', padding: '4px' }}>
                              <img
                                src={iconUrl}
                                alt={boss.name}
                                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                onError={(e) => { (e.target as HTMLImageElement).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
                              />
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>{boss.name}</span>
                                {boss.canBeShiny && (
                                  <span title="Shiny available" style={{ fontSize: '0.75rem' }}>✨</span>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                                <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '1px 7px', borderRadius: '6px', background: boss.tier === 'mega' ? 'linear-gradient(135deg, #ec4899, #8b5cf6)' : boss.tier.includes('shadow') ? 'linear-gradient(135deg, #7c3aed, #4c1d95)' : 'rgba(56, 189, 248, 0.2)', color: boss.tier === 'mega' || boss.tier.includes('shadow') ? '#fff' : '#38bdf8' }}>
                                  Tier {String(boss.tier).toUpperCase()}
                                </span>
                              </div>
                            </div>
                          </div>

                          {(boss.cpRange || boss.boostedCpRange) && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', background: 'rgba(0,0,0,0.2)', padding: '6px 10px', borderRadius: '8px' }}>
                              {boss.cpRange && <div><strong>CP:</strong> {boss.cpRange}</div>}
                              {boss.boostedCpRange && <div><strong>Weather Boosted:</strong> {boss.boostedCpRange}</div>}
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                            <button
                              className="admin-btn btn-secondary"
                              onClick={() => handleToggleHideRaid(boss, false)}
                              style={{ flex: 1, padding: '6px 10px', fontSize: '0.78rem' }}
                              title={lang === 'cs' ? 'Skrýt tohoto bosse z aplikace' : 'Hide this boss from app'}
                            >
                              <EyeOff size={13} />
                              {lang === 'cs' ? 'Skrýt' : 'Hide'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Custom Overrides & Blacklisted Bosses */}
              {raidOverrides.length > 0 && (
                <div>
                  <h3 style={{ fontSize: '1rem', margin: '16px 0 12px 0', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <EyeOff size={16} style={{ color: '#ef4444' }} />
                    {lang === 'cs' ? 'Vlastní Úpravy a Skrytí (Blacklist)' : 'Custom Overrides & Hidden Bosses'}
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
                    {raidOverrides.map((override: any, idx: number) => (
                      <div
                        key={`override-${override.name}-${override.tier}-${idx}`}
                        style={{
                          background: override.isDeleted ? 'rgba(239, 68, 68, 0.08)' : 'rgba(42, 117, 187, 0.08)',
                          border: override.isDeleted ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(42, 117, 187, 0.3)',
                          borderRadius: '16px',
                          padding: '14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <img
                            src={override.image || getPokemonIconUrl(override.name)}
                            alt={override.name}
                            style={{ width: '36px', height: '36px', objectFit: 'contain' }}
                            onError={(e) => { (e.target as HTMLImageElement).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
                          />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{override.name}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              Tier: {override.tier} • {override.isDeleted ? (lang === 'cs' ? 'SKRYTÝ' : 'HIDDEN') : (lang === 'cs' ? 'VLASTNÍ' : 'CUSTOM')}
                            </div>
                          </div>
                        </div>

                        <button
                          className="admin-btn btn-danger"
                          onClick={() => handleDeleteRaidOverride(override.name, override.tier)}
                          style={{ padding: '6px 10px', fontSize: '0.75rem' }}
                          title={lang === 'cs' ? 'Odstranit toto pravidlo' : 'Remove rule'}
                        >
                          <Trash2 size={13} />
                          {lang === 'cs' ? 'Smazat' : 'Delete'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Add Custom Raid Boss Modal */}
          {showRaidModal && (
            <div className="admin-modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
              <div style={{ background: 'var(--bg-card, #0f172a)', border: '1px solid var(--border-color)', borderRadius: '20px', padding: '24px', width: '100%', maxWidth: '460px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Plus size={18} style={{ color: '#4FC3F7' }} />
                    {lang === 'cs' ? 'Přidat Vlastního Raid Bosse' : 'Add Custom Raid Boss'}
                  </h3>
                  <button onClick={() => setShowRaidModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleSaveCustomRaid} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                      {lang === 'cs' ? 'Jméno Pokémona *' : 'Pokémon Name *'}
                    </label>
                    <input
                      type="text"
                      className="admin-password-input"
                      value={raidFormName}
                      onChange={(e) => setRaidFormName(e.target.value)}
                      placeholder="e.g. Rayquaza, Necrozma"
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        Tier *
                      </label>
                      <select
                        className="admin-password-input"
                        value={raidFormTier}
                        onChange={(e) => setRaidFormTier(e.target.value)}
                      >
                        <option value="6">6★ / Primal / Super Mega</option>
                        <option value="5">5★ (Legendary)</option>
                        <option value="shadow-5">Shadow 5★</option>
                        <option value="4">4★ Raid</option>
                        <option value="mega">Mega Raid (4★)</option>
                        <option value="3">3★ Raid</option>
                        <option value="shadow-3">Shadow 3★</option>
                        <option value="1">1★ Raid</option>
                        <option value="shadow-1">Shadow 1★</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '20px' }}>
                      <input
                        type="checkbox"
                        id="canBeShinyCheck"
                        checked={raidFormCanBeShiny}
                        onChange={(e) => setRaidFormCanBeShiny(e.target.checked)}
                      />
                      <label htmlFor="canBeShinyCheck" style={{ fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                        Shiny ✨
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        CP Range (Normální)
                      </label>
                      <input
                        type="text"
                        className="admin-password-input"
                        value={raidFormCpRange}
                        onChange={(e) => setRaidFormCpRange(e.target.value)}
                        placeholder="e.g. 2100 - 2195"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        CP Range (Boosted)
                      </label>
                      <input
                        type="text"
                        className="admin-password-input"
                        value={raidFormBoostedCpRange}
                        onChange={(e) => setRaidFormBoostedCpRange(e.target.value)}
                        placeholder="e.g. 2625 - 2744"
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                      Počasí (Weather Boosts, oddělené čárkou)
                    </label>
                    <input
                      type="text"
                      className="admin-password-input"
                      value={raidFormWeather}
                      onChange={(e) => setRaidFormWeather(e.target.value)}
                      placeholder="e.g. Windy, Dragon"
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                      Typy (Types, oddělené čárkou)
                    </label>
                    <input
                      type="text"
                      className="admin-password-input"
                      value={raidFormTypes}
                      onChange={(e) => setRaidFormTypes(e.target.value)}
                      placeholder="e.g. Dragon, Flying"
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                      {lang === 'cs' ? 'Doporučený počet hráčů (volitelné)' : 'Recommended Players (optional)'}
                    </label>
                    <input
                      type="text"
                      className="admin-password-input"
                      value={raidFormPlayers}
                      onChange={(e) => setRaidFormPlayers(e.target.value)}
                      placeholder="e.g. 1-2 hráči (Duo), 3-5 hráčů"
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                    <button type="button" className="admin-btn btn-secondary" onClick={() => setShowRaidModal(false)}>
                      {lang === 'cs' ? 'Zrušit' : 'Cancel'}
                    </button>
                    <button type="submit" className="admin-btn btn-primary">
                      <Save size={15} />
                      {lang === 'cs' ? 'Uložit Raid Bosse' : 'Save Raid Boss'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== TAB: EVENTS ===== */}
      {adminTab === 'events' && (
        <div className="admin-dashboard-layout">
          {/* Sidebar list */}
          <div className="admin-sidebar-list">
            <div className="sidebar-list-controls">
              <button onClick={handleCreateNewEvent} className="admin-btn btn-success add-event-btn">
                <Plus size={16} />{lang === 'cs' ? 'Nová Vlastní Událost' : 'New Custom Event'}
              </button>
              <div className="search-box-container">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  placeholder={lang === 'cs' ? 'Hledat...' : 'Search...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="admin-search-input"
                />
              </div>
              <div className="admin-list-tabs">
                {(['all', 'custom', 'hidden'] as const).map(f => (
                  <button
                    key={f}
                    className={`list-tab-btn ${listFilter === f ? 'active' : ''}`}
                    onClick={() => setListFilter(f)}
                  >
                    {f === 'all' ? (lang === 'cs' ? 'Vše' : 'All') :
                     f === 'custom' ? (lang === 'cs' ? 'Vlastní' : 'Custom') :
                     (lang === 'cs' ? 'Skryté' : 'Hidden')}
                    {f === 'all' && ` (${scrapedEvents.length})`}
                  </button>
                ))}
              </div>
            </div>
            <div className="admin-events-scroller">
              {filteredEvents.length === 0 ? (
                <div className="no-events-found"><p>{lang === 'cs' ? 'Žádné výsledky' : 'No results'}</p></div>
              ) : (
                filteredEvents.map(event => {
                  const override = customOverrides.find(o => o.eventID === event.eventID);
                  const isHidden = override?.isDeleted;
                  const isCustom = (event as any).isCustom || override?.isCustom;
                  return (
                    <div
                      key={event.eventID}
                      className={`admin-event-item-card ${selectedEvent?.eventID === event.eventID ? 'selected' : ''} ${isHidden ? 'hidden-event' : ''}`}
                      onClick={() => selectEventForEditing(event)}
                    >
                      <div className="event-item-meta">
                        <span className={`event-type-badge-mini ${event.eventType}`}>{event.eventType}</span>
                        {isCustom && <span className="custom-indicator">vlastní</span>}
                        {isHidden && <span className="hidden-indicator"><EyeOff size={10} /> skrytý</span>}
                      </div>
                      <h4 className="event-item-name">{event.name}</h4>
                      <span className="event-item-dates">
                        {new Date(event.start).toLocaleDateString()} – {new Date(event.end).toLocaleDateString()}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Edit Form */}
          <div className="admin-form-container">
            {selectedEvent ? (
              <form onSubmit={handleSaveEvent} className="event-edit-form">
                <div className="form-header">
                  <h3><Edit size={18} />
                    {selectedEvent.isCustom
                      ? (lang === 'cs' ? 'Editovat Vlastní' : 'Edit Custom')
                      : (lang === 'cs' ? 'Přepsat Scrapovanou' : 'Override Scraped')}
                  </h3>
                  <span className="event-id-lbl">ID: <code>{formEventID}</code></span>
                </div>

                {error && <div className="admin-form-error"><AlertTriangle size={16} /><span>{error}</span></div>}
                {successMsg && <div className="admin-form-success"><CheckCircle size={16} /><span>{successMsg}</span></div>}

                {/* Basic Fields */}
                <div className="form-grid">
                  <div className="form-field">
                    <label>{lang === 'cs' ? 'Název' : 'Event Name'}</label>
                    <input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} required />
                  </div>
                  <div className="form-field">
                    <label>{lang === 'cs' ? 'Kategorie' : 'Category'}</label>
                    <select value={formEventType} onChange={(e) => setFormEventType(e.target.value)}>
                      <option value="community-day">Community Day</option>
                      <option value="pokemon-spotlight-hour">Spotlight Hour</option>
                      <option value="raid-hour">Raid Hour</option>
                      <option value="raid-battles">Raid Battles</option>
                      <option value="raid-day">Raid Day</option>
                      <option value="rocket-takeover">Rocket Takeover</option>
                      <option value="hatch-day">Hatch Day</option>
                      <option value="limited-research">Limited Research</option>
                      <option value="showcase">PokéStop Showcase</option>
                      <option value="event">Event (velká událost)</option>
                      <option value="other">Ostatní (Major Event)</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label>Heading</label>
                    <input type="text" value={formHeading} onChange={(e) => setFormHeading(e.target.value)} />
                  </div>
                  
                  <div className="form-field full-width-field">
                    <label>{lang === 'cs' ? 'Oficiální odkaz (pokemongo.com)' : 'Official Link (pokemongo.com)'}</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="url"
                        value={formOfficialLink}
                        onChange={(e) => setFormOfficialLink(e.target.value)}
                        placeholder="https://pokemongolive.com/news/..."
                        style={{ flex: 1 }}
                      />
                      <a
                        href="https://pokemongo.com/news"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-btn btn-secondary"
                        style={{ whiteSpace: 'nowrap', fontSize: '0.75rem', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <ExternalLink size={12} /> {lang === 'cs' ? 'Novinky pokemongo.com' : 'Official News'}
                      </a>
                    </div>
                  </div>

                  <div className="form-field full-width-field">
                    <label>{lang === 'cs' ? 'Sekundární referenční odkaz (volitelný)' : 'Secondary Reference Link (optional)'}</label>
                    <input
                      type="url"
                      value={formSecondaryLink}
                      onChange={(e) => setFormSecondaryLink(e.target.value)}
                      placeholder="https://pokemongo.com/en/news/..."
                    />
                  </div>

                  {/* Re-scrape from URL */}
                  <div className="form-field full-width-field" style={{ marginTop: '4px' }}>
                    <div style={{
                      background: 'rgba(99, 102, 241, 0.08)',
                      border: '1px solid rgba(99, 102, 241, 0.3)',
                      borderRadius: '12px',
                      padding: '14px 16px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                        <RefreshCw size={15} style={{ color: '#818cf8' }} />
                        <span style={{ fontWeight: 600, fontSize: '0.88rem', color: '#e2e8f0' }}>
                          {lang === 'cs' ? 'Znovuscrapovat z nové URL' : 'Re-scrape from New URL'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.78rem', color: '#94a3b8', margin: '0 0 10px 0', lineHeight: 1.5 }}>
                        {lang === 'cs'
                          ? 'Zadejte oficiální URL (pokemongo.com/en/news/...) a klikněte na Načíst. Stávající cache bude vymazána a formulář se aktualizuje.'
                          : 'Enter an official URL (pokemongo.com/en/news/...) and click Fetch. Existing cache will be cleared and the form will be updated.'}
                      </p>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
                        <input
                          id={`rescrape-url-${selectedEvent?.eventID}`}
                          type="url"
                          value={rescrapeUrl}
                          onChange={(e) => { setRescrapeUrl(e.target.value); setRescrapeMsg(null); }}
                          placeholder={formOfficialLink || formSecondaryLink || formLink || 'https://pokemongolive.com/post/...'}
                          style={{ flex: 1, background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px', color: '#e2e8f0', padding: '8px 12px', fontSize: '0.85rem' }}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleRescrapeEvent(); } }}
                        />
                        <button
                          type="button"
                          onClick={handleRescrapeEvent}
                          disabled={rescrapeLoading || !rescrapeUrl.trim()}
                          className="admin-btn btn-primary"
                          style={{ whiteSpace: 'nowrap', opacity: rescrapeLoading || !rescrapeUrl.trim() ? 0.6 : 1 }}
                        >
                          {rescrapeLoading
                            ? <><RefreshCw size={14} className="spin-icon" /> {lang === 'cs' ? 'Scrapuji...' : 'Scraping...'}</>
                            : <><RefreshCw size={14} /> {lang === 'cs' ? 'Scrapovat' : 'Scrape'}</>
                          }
                        </button>
                      </div>
                      {rescrapeMsg && (
                        <div style={{
                          marginTop: '10px',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          fontSize: '0.8rem',
                          lineHeight: 1.5,
                          background: rescrapeMsg.type === 'success' ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                          border: `1px solid ${rescrapeMsg.type === 'success' ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
                          color: rescrapeMsg.type === 'success' ? '#4ade80' : '#f87171',
                        }}>
                          {rescrapeMsg.text}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Scraped Raw Text Section */}
                  <div className="form-field full-width-field" style={{ marginTop: '4px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ margin: 0, fontWeight: 600 }}>
                        <FileText size={13} style={{ display: 'inline', marginRight: '5px', verticalAlign: 'middle' }} />
                        {lang === 'cs' ? 'Celý scrapený text (Raw Text ze zdroje)' : 'Full Scraped Raw Text'}
                      </label>
                      <button
                        type="button"
                        className="se-add-btn-sm"
                        onClick={() => setShowRawTextEditor(prev => !prev)}
                        style={{ cursor: 'pointer', padding: '4px 10px' }}
                      >
                        {showRawTextEditor ? (lang === 'cs' ? 'Skrýt text' : 'Hide text') : (lang === 'cs' ? 'Zobrazit / Upravit text' : 'Show / Edit text')}
                      </button>
                    </div>
                    {showRawTextEditor && (
                      <textarea
                        value={formScrapedText}
                        onChange={(e) => setFormScrapedText(e.target.value)}
                        placeholder={lang === 'cs' ? 'Zdrojový text z oficiálního oznámení Pokémon GO. Můžete doplňovat vlastní redakční poznámky...' : 'Source text from official Pokémon GO announcement. You can edit or append editorial notes...'}
                        rows={8}
                        style={{
                          width: '100%',
                          padding: '10px',
                          borderRadius: '8px',
                          background: 'rgba(0,0,0,0.35)',
                          border: '1px solid rgba(255,255,255,0.18)',
                          color: '#e2e8f0',
                          fontFamily: 'monospace',
                          fontSize: '0.82rem',
                          resize: 'vertical'
                        }}
                      />
                    )}
                  </div>

                  {/* Image Management with Live Preview, File Upload, Sprites & Presets */}
                  <div className="form-field full-width-field image-management-box" style={{ background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Image size={14} style={{ color: 'var(--accent-color)' }} />
                        {lang === 'cs' ? 'Správa a úprava fotky eventu' : 'Event Image Management'}
                      </label>
                      {formImage && (
                        <button
                          type="button"
                          onClick={() => setFormImage('')}
                          style={{ fontSize: '0.75rem', cursor: 'pointer', background: 'none', border: 'none', color: '#f87171', display: 'flex', alignItems: 'center', gap: '3px' }}
                        >
                          <X size={12} /> {lang === 'cs' ? 'Odstranit obrázek' : 'Remove image'}
                        </button>
                      )}
                    </div>

                    {/* Toolbar for Upload & Sprite Picker */}
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                      <input type="file" accept="image/*" ref={imageFileInputRef} onChange={handleImageFileUpload} style={{ display: 'none' }} />
                      <button
                        type="button"
                        className="admin-btn btn-secondary"
                        onClick={() => imageFileInputRef.current?.click()}
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                      >
                        <Upload size={13} /> {lang === 'cs' ? 'Nahrát soubor z PC/Mobilu' : 'Upload file from PC/Mobile'}
                      </button>
                      
                      <button
                        type="button"
                        className="admin-btn btn-secondary"
                        onClick={handlePickPokemonSprite}
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                        title={lang === 'cs' ? 'Načíst ikonu Pokémona podle názvu' : 'Get Pokémon sprite by name'}
                      >
                        <Sparkles size={13} /> {lang === 'cs' ? 'Použít Pokémon Sprite' : 'Use Pokémon Sprite'}
                      </button>
                    </div>

                    {/* Presets Bar */}
                    <div style={{ marginBottom: '10px' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                        {lang === 'cs' ? 'Lokální tématické bannery:' : 'Self-hosted themed banners:'}
                      </span>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {PRESET_BACKGROUNDS.map((preset, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setFormImage(preset.url)}
                            style={{
                              fontSize: '0.72rem',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              background: formImage === preset.url ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                              color: formImage === preset.url ? '#000' : 'var(--text-primary)',
                              cursor: 'pointer',
                              fontWeight: formImage === preset.url ? 'bold' : 'normal'
                            }}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* URL Input & Live Preview */}
                    <div className="image-url-row">
                      <input
                        type="text"
                        placeholder="https://..."
                        value={formImage}
                        onChange={(e) => setFormImage(e.target.value)}
                      />
                      {formImage && (
                        <img src={formImage} alt="preview" className="image-url-preview" onError={(e) => (e.target as HTMLImageElement).style.display = 'none'} />
                      )}
                    </div>
                  </div>

                  {/* Event Icon Management */}
                  <div className="form-field full-width-field icon-management-box" style={{ background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)', marginTop: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Sparkles size={14} style={{ color: '#4FC3F7' }} />
                        {lang === 'cs' ? 'Správa ikony události (Event Icon)' : 'Event Icon Management'}
                      </label>
                      {formIconUrl && (
                        <button
                          type="button"
                          onClick={() => setFormIconUrl('')}
                          style={{ fontSize: '0.75rem', cursor: 'pointer', background: 'none', border: 'none', color: '#f87171', display: 'flex', alignItems: 'center', gap: '3px' }}
                        >
                          <X size={12} /> {lang === 'cs' ? 'Odstranit ikonu' : 'Remove icon'}
                        </button>
                      )}
                    </div>

                    {/* Toolbar for Uploading Event Icon & Presets */}
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input type="file" accept="image/*" ref={eventIconFileInputRef} onChange={handleEventIconFileUpload} style={{ display: 'none' }} />
                      <button
                        type="button"
                        className="admin-btn btn-secondary"
                        onClick={() => eventIconFileInputRef.current?.click()}
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                      >
                        <Upload size={13} /> {lang === 'cs' ? 'Nahrát ikonu z PC/Mobilu' : 'Upload icon from PC/Mobile'}
                      </button>

                      {/* Icon presets (self-hosted local SVGs) */}
                      <button type="button" className="preset-bg-chip" onClick={() => setFormIconUrl('/images/items/poke-ball.svg')} style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.06)', color: '#fff', cursor: 'pointer' }}>
                        🔴 Poké Ball
                      </button>
                      <button type="button" className="preset-bg-chip" onClick={() => setFormIconUrl('/images/items/premium-battle-pass.svg')} style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.06)', color: '#fff', cursor: 'pointer' }}>
                        🎟️ Raid Pass
                      </button>
                      <button type="button" className="preset-bg-chip" onClick={() => setFormIconUrl('/images/items/shadow-badge.svg')} style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.06)', color: '#fff', cursor: 'pointer' }}>
                        🚀 Rocket R
                      </button>
                    </div>

                    <div className="image-url-row">
                      <input
                        type="text"
                        placeholder="https://... (URL ikony události)"
                        value={formIconUrl}
                        onChange={(e) => setFormIconUrl(e.target.value)}
                      />
                      {formIconUrl && (
                        <img src={formIconUrl} alt="icon preview" className="image-url-preview" style={{ width: '42px', height: '42px', objectFit: 'contain' }} onError={(e) => (e.target as HTMLImageElement).style.display = 'none'} />
                      )}
                    </div>
                  </div>

                  <div className="form-field">
                    <label>{lang === 'cs' ? 'Začátek (lokální čas)' : 'Start (local time)'}</label>
                    <input type="datetime-local" value={formStart} onChange={(e) => setFormStart(e.target.value)} required />
                  </div>
                  <div className="form-field">
                    <label>{lang === 'cs' ? 'Konec (lokální čas)' : 'End (local time)'}</label>
                    <input type="datetime-local" value={formEnd} onChange={(e) => setFormEnd(e.target.value)} required />
                  </div>

                  <div className="form-field">
                    <label className="checkbox-label">
                      <input type="checkbox" checked={formIsDeleted} onChange={(e) => setFormIsDeleted(e.target.checked)} />
                      <span className="checkbox-text">{lang === 'cs' ? 'Skrýt z aplikace' : 'Hide from app'}</span>
                    </label>
                  </div>
                </div>

                {/* Extra Data Editor */}
                <div className="extra-data-section">
                  {detailsLoading && (
                    <div className="admin-details-loader-overlay">
                      <RefreshCw size={18} className="spin-icon" />
                      <span>{lang === 'cs' ? 'Načítání detailů události...' : 'Loading event details...'}</span>
                    </div>
                  )}
                  <div className="extra-data-header">
                    <span className="extra-data-title">
                      <PackageOpen size={15} />
                      {lang === 'cs' ? 'Detaily události' : 'Event Details'}
                    </span>
                    <div className="edit-mode-toggle">
                      <button
                        type="button"
                        className={`mode-toggle-btn ${editMode === 'visual' ? 'active' : ''}`}
                        onClick={() => setEditMode('visual')}
                      >
                        {lang === 'cs' ? '🎨 Vizuální' : '🎨 Visual'}
                      </button>
                      <button
                        type="button"
                        className={`mode-toggle-btn ${editMode === 'json' ? 'active' : ''}`}
                        onClick={() => {
                          setFormExtraDataJson(JSON.stringify(formExtraData, null, 2));
                          setEditMode('json');
                        }}
                      >
                        <FileJson size={12} /> JSON
                      </button>
                    </div>
                  </div>

                  {editMode === 'visual' ? (
                    <StructuredEditor
                      data={formExtraData}
                      onChange={(d) => {
                        setFormExtraData(d);
                        setFormExtraDataJson(JSON.stringify(d, null, 2));
                      }}
                      lang={lang}
                      onEditIcon={(pokeName) => {
                        setEditingPokemonName(pokeName);
                        setAdminTab('icons');
                        if (typeof window !== 'undefined') {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                    />
                  ) : (
                    <div className="json-editor-wrapper">
                      <textarea
                        value={formExtraDataJson}
                        onChange={(e) => {
                          setFormExtraDataJson(e.target.value);
                          try {
                            setFormExtraData(JSON.parse(e.target.value));
                          } catch { /* wait for valid json */ }
                        }}
                        rows={12}
                        className="json-textarea"
                        spellCheck={false}
                      />
                      <div className="json-preview-toggle" onClick={() => setJsonExpanded(!jsonExpanded)}>
                        {jsonExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        {lang === 'cs' ? 'Náhled struktury' : 'Structure preview'}
                      </div>
                      {jsonExpanded && (
                        <pre className="json-structure-preview">
                          {JSON.stringify(formExtraData, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                <div className="form-action-row">
                  <button type="button" onClick={handleDeleteEvent} className="admin-btn btn-danger">
                    <Trash2 size={16} />
                    {selectedEvent.isCustom ? (lang === 'cs' ? 'Smazat' : 'Delete') : (lang === 'cs' ? 'Skrýt' : 'Hide')}
                  </button>
                  <button type="submit" className="admin-btn btn-success">
                    <Save size={16} />{lang === 'cs' ? 'Uložit' : 'Save'}
                  </button>
                </div>

                {/* Live Event Card Preview */}
                <div className="admin-card-preview-container" style={{ marginTop: '24px', padding: '16px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.7)', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#e2e8f0', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles size={16} style={{ color: '#fbbf24' }} />
                      {lang === 'cs' ? 'Živý Náhled Karty Události' : 'Live Event Card Preview'}
                    </span>
                    {selectedEvent && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" onClick={() => handleExportSingleEvent('json')} className="admin-btn-xs" style={{ fontSize: '0.7rem', padding: '4px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.1)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Download size={12} /> JSON
                        </button>
                        <button type="button" onClick={() => handleExportSingleEvent('txt')} className="admin-btn-xs" style={{ fontSize: '0.7rem', padding: '4px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.1)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <FileText size={12} /> TXT
                        </button>
                      </div>
                    )}
                  </div>
                  <EventCard
                    event={{
                      eventID: formEventID || 'preview_id',
                      name: formName || 'Preview Event',
                      eventType: formEventType || 'other',
                      heading: formHeading || getHeadingForType(formEventType),
                      link: formLink || 'https://pokemongo.com/en/news',
                      image: formImage || '',
                      start: formStart ? new Date(formStart).toISOString() : new Date().toISOString(),
                      end: formEnd ? new Date(formEnd).toISOString() : new Date().toISOString(),
                      extraData: editMode === 'json'
                        ? (() => { try { return JSON.parse(formExtraDataJson); } catch { return formExtraData; } })()
                        : formExtraData
                    }}
                    lang={lang}
                    defaultExpanded={true}
                  />
                </div>
              </form>
            ) : (
              <div className="admin-form-placeholder">
                <Database size={48} className="db-placeholder-icon" />
                <p>{lang === 'cs' ? 'Vyberte událost nebo vytvořte novou.' : 'Select an event or create a new one.'}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== TAB: SOCIAL MEDIA HUB (TikTok & Instagram) ===== */}
      {adminTab === 'social' && (
        <div className="admin-social-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="admin-card-glass" style={{ padding: '24px', borderRadius: '16px', border: '1px solid rgba(56, 189, 248, 0.25)', background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.9), rgba(30, 41, 59, 0.8))' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Share2 size={24} style={{ color: 'var(--accent-color, #38bdf8)' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                  {lang === 'cs' ? 'Generátor & Publikace pro TikTok a Instagram' : 'TikTok & Instagram Infographic Publisher'}
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {lang === 'cs'
                    ? 'Vyberte událost nebo vygenerujte kompletní týdenní a měsíční přehled pro vaše sociální sítě.'
                    : 'Generate individual event graphics or full weekly and monthly infographic summaries for social media.'}
                </p>
              </div>
            </div>

            {/* Sub-tab Navigation Bar */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', paddingBottom: '12px' }}>
              <button
                type="button"
                onClick={() => setSocialSubTab('single')}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: socialSubTab === 'single' ? 'var(--accent-color, #38bdf8)' : 'rgba(255, 255, 255, 0.06)',
                  color: socialSubTab === 'single' ? '#090d16' : '#94a3b8',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.2s ease'
                }}
              >
                <Share2 size={15} />
                {lang === 'cs' ? '📸 Infografika Události & Auto-Post' : '📸 Single Event & Auto-Post'}
              </button>
              <button
                type="button"
                onClick={() => setSocialSubTab('summary')}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: socialSubTab === 'summary' ? 'var(--accent-color, #38bdf8)' : 'rgba(255, 255, 255, 0.06)',
                  color: socialSubTab === 'summary' ? '#090d16' : '#94a3b8',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.2s ease'
                }}
              >
                <Sparkles size={15} />
                {lang === 'cs' ? '📅 Týdenní & Měsíční Shrnutí' : '📅 Weekly & Monthly Summaries'}
              </button>
            </div>

            {socialSubTab === 'single' ? (
              <>
                {/* Search & Filter Controls for Single Event Generation */}
                <div style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '14px',
                  padding: '16px',
                  marginBottom: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  {/* Search bar + Reset button */}
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        value={socialSearchQuery}
                        onChange={(e) => setSocialSearchQuery(e.target.value)}
                        placeholder={lang === 'cs' ? 'Hledat událost podle názvu, Pokémona či typu...' : 'Search event by title, Pokémon or type...'}
                        className="admin-input"
                        style={{ width: '100%', paddingLeft: '36px', paddingRight: socialSearchQuery ? '36px' : '12px', boxSizing: 'border-box' }}
                      />
                      {socialSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setSocialSearchQuery('')}
                          style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {/* Reset filters button */}
                    {(socialSearchQuery || socialFilterMonth !== 'all' || socialFilterYear !== 'all' || socialFilterType !== 'all' || socialFilterStatus !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSocialSearchQuery('');
                          setSocialFilterMonth('all');
                          setSocialFilterYear('all');
                          setSocialFilterType('all');
                          setSocialFilterStatus('all');
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '9px 14px',
                          background: 'rgba(239, 68, 68, 0.15)',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          color: '#f87171',
                          borderRadius: '8px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <RotateCcw size={13} />
                        {lang === 'cs' ? 'Reset filtrů' : 'Reset Filters'}
                      </button>
                    )}
                  </div>

                  {/* Filter Selectors: Year, Month, Type, Status */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                    {/* Month Filter */}
                    <div>
                      <label style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                        {lang === 'cs' ? '📅 Měsíc:' : '📅 Month:'}
                      </label>
                      <select
                        value={socialFilterMonth}
                        onChange={(e) => setSocialFilterMonth(e.target.value)}
                        className="admin-select"
                        style={{ width: '100%', padding: '7px 10px', fontSize: '0.8rem' }}
                      >
                        <option value="all">{lang === 'cs' ? 'Všechny měsíce' : 'All Months'}</option>
                        {(lang === 'cs' ? MONTH_OPTIONS_CS : MONTH_OPTIONS_EN).map(m => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>

                    {/* Year Filter */}
                    <div>
                      <label style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                        {lang === 'cs' ? '🗓️ Rok:' : '🗓️ Year:'}
                      </label>
                      <select
                        value={socialFilterYear}
                        onChange={(e) => setSocialFilterYear(e.target.value)}
                        className="admin-select"
                        style={{ width: '100%', padding: '7px 10px', fontSize: '0.8rem' }}
                      >
                        <option value="all">{lang === 'cs' ? 'Všechny roky' : 'All Years'}</option>
                        {socialAvailableYears.map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>

                    {/* Type Filter */}
                    <div>
                      <label style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                        {lang === 'cs' ? '⚡ Typ události:' : '⚡ Event Type:'}
                      </label>
                      <select
                        value={socialFilterType}
                        onChange={(e) => setSocialFilterType(e.target.value)}
                        className="admin-select"
                        style={{ width: '100%', padding: '7px 10px', fontSize: '0.8rem' }}
                      >
                        <option value="all">{lang === 'cs' ? 'Všechny typy' : 'All Types'}</option>
                        {socialAvailableTypes.map(t => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    {/* Status Filter */}
                    <div>
                      <label style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                        {lang === 'cs' ? '⏳ Stav:' : '⏳ Status:'}
                      </label>
                      <select
                        value={socialFilterStatus}
                        onChange={(e) => setSocialFilterStatus(e.target.value as any)}
                        className="admin-select"
                        style={{ width: '100%', padding: '7px 10px', fontSize: '0.8rem' }}
                      >
                        <option value="all">{lang === 'cs' ? 'Všechny stavy' : 'All Statuses'}</option>
                        <option value="upcoming">{lang === 'cs' ? '⏳ Nadcházející' : '⏳ Upcoming'}</option>
                        <option value="active">{lang === 'cs' ? '🟢 Probíhající' : '🟢 Active'}</option>
                        <option value="past">{lang === 'cs' ? '⌛ Uplynulé' : '⌛ Past'}</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Event Select Dropdown & Counter */}
                <div className="form-field" style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                      {lang === 'cs' ? '1. Vyberte událost ze seznamu:' : '1. Select Event:'}
                    </label>
                    <span style={{ fontSize: '0.75rem', color: 'var(--accent-color, #38bdf8)', fontWeight: 600 }}>
                      {lang === 'cs' ? `Nalezeno: ${filteredSocialEvents.length} událostí` : `Found: ${filteredSocialEvents.length} events`}
                    </span>
                  </div>
                  <select
                    value={socialSelectedEventId}
                    onChange={(e) => setSocialSelectedEventId(e.target.value)}
                    className="admin-select"
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.4)', color: '#fff', border: '1px solid var(--border-color)' }}
                  >
                    <option value="">-- {lang === 'cs' ? `Vyberte událost (${filteredSocialEvents.length} dostupných)` : `Select an event (${filteredSocialEvents.length} available)`} --</option>
                    {filteredSocialEvents.map(e => (
                      <option key={e.eventID} value={e.eventID}>
                        [{e.eventType}] {formatLocalizedString(e.name, lang)} ({new Date(e.start).toLocaleDateString()})
                      </option>
                    ))}
                  </select>
                </div>

                {socialSelectedEvent ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '20px', alignItems: 'start' }}>
                    {/* Left Column: Interactive Event Infographic Generator */}
                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
                      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h4 style={{ margin: '0 0 4px 0', fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-color)' }}>
                          {lang === 'cs' ? '📸 Generátor & Náhled Infografiky Události (4:5)' : '📸 Live Event Infographic Generator (4:5)'}
                        </h4>
                      </div>
                      
                      <EventInfographicRouter
                        event={socialSelectedEvent}
                        events={scrapedEvents}
                        specialDetails={socialSpecialDetails}
                        lang={lang}
                        showRaidTabs={true}
                        isAdmin={true}
                      />
                    </div>

                    {/* Right Column: Social Caption Generator & Webhook Publishing */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <label style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                            {lang === 'cs' ? '📝 Popisek pro Instagram / TikTok:' : '📝 IG / TikTok Caption:'}
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              void copyTextToClipboard(generatedSocialCaption);
                              setSocialCopied(true);
                              setTimeout(() => setSocialCopied(false), 2000);
                            }}
                            className="admin-btn btn-secondary"
                            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                          >
                            {socialCopied ? <Check size={13} style={{ color: '#4ade80' }} /> : <Copy size={13} />}
                            {socialCopied ? (lang === 'cs' ? 'Zkopírováno!' : 'Copied!') : (lang === 'cs' ? 'Zkopírovat popisek' : 'Copy Caption')}
                          </button>
                        </div>
                        <textarea
                          rows={10}
                          value={generatedSocialCaption}
                          onChange={(e) => setGeneratedSocialCaption(e.target.value)}
                          style={{
                            width: '100%',
                            background: 'rgba(0,0,0,0.5)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '10px',
                            padding: '10px',
                            color: '#fff',
                            fontSize: '0.82rem',
                            fontFamily: 'monospace',
                            resize: 'vertical'
                          }}
                        />
                      </div>

                      {/* Webhook Configuration & Auto-Post Trigger */}
                      <div style={{ background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                        <label style={{ fontWeight: 700, fontSize: '0.8rem', display: 'block', marginBottom: '6px' }}>
                          {lang === 'cs' ? '🔗 Webhook URL (Make.com / Zapier / Buffer):' : '🔗 Webhook URL (Make.com / Zapier / Buffer):'}
                        </label>
                        <input
                          type="text"
                          placeholder="https://hook.eu1.make.com/your-custom-webhook-id"
                          value={socialWebhookUrl}
                          onChange={(e) => {
                            setSocialWebhookUrl(e.target.value);
                            safeStorage.setItem('pogo_admin_social_webhook_url', e.target.value);
                          }}
                          style={{ width: '100%', padding: '8px 12px', fontSize: '0.8rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', marginBottom: '10px' }}
                        />

                        {socialSendStatus && (
                          <div style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            fontSize: '0.8rem',
                            marginBottom: '10px',
                            background: socialSendStatus.type === 'success' ? 'rgba(74, 222, 128, 0.15)' : 'rgba(248, 113, 113, 0.15)',
                            color: socialSendStatus.type === 'success' ? '#4ade80' : '#f87171',
                            border: `1px solid ${socialSendStatus.type === 'success' ? 'rgba(74, 222, 128, 0.3)' : 'rgba(248, 113, 113, 0.3)'}`
                          }}>
                            {socialSendStatus.text}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleSendSocialWebhook}
                          disabled={socialSending || !socialWebhookUrl.trim()}
                          className="admin-btn btn-primary"
                          style={{ width: '100%', padding: '10px', fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                          <Send size={15} />
                          {socialSending
                            ? (lang === 'cs' ? 'Odesílám...' : 'Sending...')
                            : (lang === 'cs' ? 'Odeslat na Webhook (Auto-post na IG / TikTok)' : 'Send to Webhook (Auto-post IG/TikTok)')}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    {lang === 'cs' ? 'Vyberte událost ze seznamu výše pro generování popisku a podkladů.' : 'Select an event above to generate captions and media.'}
                  </div>
                )}
              </>
            ) : (
              /* Summary Infographics Tab (Weekly & Monthly Overview) */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <MonthSummaryInfographic events={scrapedEvents} lang={lang} isAdmin={true} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== TAB: POKEMON ICONS MANAGER ===== */}
      {adminTab === 'icons' && (
        <div className="admin-icons-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="admin-card-glass" style={{ padding: '24px', borderRadius: '16px', border: '1px solid rgba(42, 117, 187, 0.25)', background: 'linear-gradient(135deg, rgba(30, 51, 84, 0.92), rgba(15, 26, 43, 0.94))' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Sparkles size={24} style={{ color: '#4FC3F7' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                  {lang === 'cs' ? 'Globální správa ikonek Pokémonů' : 'Global Pokémon Icons Manager'}
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {lang === 'cs'
                    ? 'Zde můžete změnit ikonu nebo sprite jakéhokoliv Pokémona v celé aplikaci (raidy, spawny, líhnutí, žebříčky).'
                    : 'Change the icon or sprite for any Pokémon globally across the app (raids, spawns, eggs, rankings).'}
                </p>
              </div>
            </div>

            {iconsMsg && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '0.85rem',
                marginBottom: '16px',
                background: iconsMsg.type === 'success' ? 'rgba(74, 222, 128, 0.15)' : 'rgba(248, 113, 113, 0.15)',
                color: iconsMsg.type === 'success' ? '#4ade80' : '#f87171',
                border: `1px solid ${iconsMsg.type === 'success' ? 'rgba(74, 222, 128, 0.3)' : 'rgba(248, 113, 113, 0.3)'}`
              }}>
                {iconsMsg.text}
              </div>
            )}

            {/* Form to Add/Edit a Pokémon Icon */}
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
              <h4 style={{ margin: '0 0 14px 0', fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-color)' }}>
                {lang === 'cs' ? '✏️ Přidat / Upravit ikonu Pokémona' : '✏️ Add / Edit Pokémon Icon'}
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    {lang === 'cs' ? 'Název Pokémona:' : 'Pokémon Name:'}
                  </label>
                  <input
                    type="text"
                    placeholder="např. Pikachu, Mewtwo, Kyurem"
                    value={editingPokemonName}
                    onChange={(e) => setEditingPokemonName(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.85rem' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    {lang === 'cs' ? 'URL adresa vlastního obrázku / spritu:' : 'Custom Image / Sprite URL:'}
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder="https://..."
                      value={editingPokemonUrl}
                      onChange={(e) => setEditingPokemonUrl(e.target.value)}
                      style={{ flex: 1, padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.85rem' }}
                    />
                    {editingPokemonUrl && (
                      <img
                        src={editingPokemonUrl}
                        alt="preview"
                        style={{ width: '38px', height: '38px', objectFit: 'contain', borderRadius: '6px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-color)' }}
                        onError={(e) => (e.target as HTMLImageElement).style.display = 'none'}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Actions & Presets */}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
                <input type="file" accept="image/*" ref={pokemonIconFileInputRef} onChange={handlePokemonIconFileUpload} style={{ display: 'none' }} />
                <button
                  type="button"
                  className="admin-btn btn-secondary"
                  onClick={() => pokemonIconFileInputRef.current?.click()}
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  <Upload size={13} /> {lang === 'cs' ? 'Nahrát fotku z PC/Mobilu' : 'Upload photo from PC/Mobile'}
                </button>

                {editingPokemonName && (
                  <>
                    <button
                      type="button"
                      className="admin-btn btn-secondary"
                      onClick={() => {
                        setEditingPokemonUrl(getPokemonIconUrl(editingPokemonName.trim(), true));
                      }}
                      style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    >
                      🌟 Shiny Artwork (PokéAPI)
                    </button>

                    <button
                      type="button"
                      className="admin-btn btn-secondary"
                      onClick={() => {
                        setEditingPokemonUrl(getPokemonIconUrl(editingPokemonName.trim(), false));
                      }}
                      style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    >
                      🎨 Official Artwork (PokéAPI)
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="admin-btn btn-primary"
                  onClick={() => {
                    const key = editingPokemonName.toLowerCase().trim();
                    if (!key || !editingPokemonUrl.trim()) return;
                    const next = { ...iconOverrides, [key]: editingPokemonUrl.trim() };
                    handleSaveIconOverrides(next);
                    setEditingPokemonName('');
                    setEditingPokemonUrl('');
                  }}
                  disabled={!editingPokemonName.trim() || !editingPokemonUrl.trim() || iconsSaving}
                  style={{ padding: '6px 14px', fontSize: '0.78rem', marginLeft: 'auto' }}
                >
                  <Plus size={13} /> {lang === 'cs' ? 'Uložit ikonu Pokémona' : 'Save Pokémon Icon'}
                </button>
              </div>
            </div>

            {/* List of Current Overrides */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                  {lang === 'cs' ? '📋 Aktivní změněné ikony Pokémonů' : '📋 Active Custom Pokémon Icons'}
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '8px' }}>
                    ({Object.keys(iconOverrides).length})
                  </span>
                </h4>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder={lang === 'cs' ? 'Hledat v ikonách...' : 'Search icons...'}
                    value={iconSearchQuery}
                    onChange={(e) => setIconSearchQuery(e.target.value)}
                    style={{ padding: '5px 10px', fontSize: '0.78rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff' }}
                  />
                </div>
              </div>

              {Object.keys(iconOverrides).length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  {lang === 'cs' ? 'Zatím nebyly nastaveny žádné vlastní ikony Pokémonů.' : 'No custom Pokémon icon overrides set yet.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
                  {Object.entries(iconOverrides)
                    .filter(([name]) => name.toLowerCase().includes(iconSearchQuery.toLowerCase()))
                    .map(([name, url]) => (
                      <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                        <img
                          src={url}
                          alt={name}
                          style={{ width: '40px', height: '40px', objectFit: 'contain', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', padding: '2px' }}
                          onError={(e) => (e.target as HTMLImageElement).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'}
                        />
                        <div style={{ flex: 1, overflow: 'hidden' }}>
                          <div style={{ fontWeight: 800, fontSize: '0.85rem', textTransform: 'capitalize', color: '#fff' }}>{name}</div>
                          {(() => {
                            const safeIconUrl = sanitizeHref(url);
                            return safeIconUrl ? (
                              <a href={safeIconUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.7rem', color: 'var(--accent-color)', textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                                {url}
                              </a>
                            ) : (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                                {url}
                              </span>
                            );
                          })()}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...iconOverrides };
                            delete next[name];
                            handleSaveIconOverrides(next);
                          }}
                          style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: '4px' }}
                          title={lang === 'cs' ? 'Smazat úpravu ikony' : 'Delete icon override'}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* ── Option B: Costume Photo Registry & Custom Upload (/api/admin/costumes) ── */}
          <div className="admin-card-glass" style={{ padding: '24px', borderRadius: '16px', border: '1px solid rgba(250, 204, 21, 0.3)', background: 'linear-gradient(135deg, rgba(28, 20, 42, 0.92), rgba(10, 12, 22, 0.92))' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Sparkles size={24} style={{ color: '#facc15' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                  {lang === 'cs'
                    ? '🎭 Registr vlastních kostýmů Pokémonů (Pokédex & Infografiky)'
                    : '🎭 Costume Pokémon Photo Registry (Pokédex & Infographics)'}
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {lang === 'cs'
                    ? 'Nahrajte vlastní / originální obrázek pro kostýmového Pokémona (např. 185:holiday-attire). Automaticky nahradí SVG překryv v Pokédexu i na kartách událostí.'
                    : 'Upload an original/custom illustration for a costume Pokémon (e.g. 185:holiday-attire). Automatically replaces the SVG overlay in Pokédex and event infographics.'}
                </p>
              </div>
            </div>

            {costumeMsg && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '0.85rem',
                marginBottom: '14px',
                background: costumeMsg.type === 'success' ? 'rgba(74, 222, 128, 0.15)' : 'rgba(248, 113, 113, 0.15)',
                color: costumeMsg.type === 'success' ? '#4ade80' : '#f87171',
                border: `1px solid ${costumeMsg.type === 'success' ? 'rgba(74, 222, 128, 0.3)' : 'rgba(248, 113, 113, 0.3)'}`,
              }}>
                {costumeMsg.text}
              </div>
            )}

            {/* Quick Presets */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '14px' }}>
              {[
                { dexId: '185', slug: 'holiday-attire', label: 'Sudowoodo (Holiday)' },
                { dexId: '737', slug: 'holiday-attire', label: 'Charjabug (Holiday)' },
                { dexId: '194', slug: 'holiday-attire', label: 'Paldean Wooper (Holiday)' },
                { dexId: '980', slug: 'holiday-attire', label: 'Clodsire (Holiday)' },
                { dexId: '25', slug: 'party-top-hat', label: 'Pikachu (Party Top Hat)' },
              ].map((preset) => (
                <button
                  key={`${preset.dexId}:${preset.slug}`}
                  type="button"
                  className="admin-btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                  onClick={() => {
                    setCostumeDexId(preset.dexId);
                    setCostumeSlug(preset.slug);
                    setCostumeLabel(preset.label);
                  }}
                >
                  #{preset.dexId} {preset.label}
                </button>
              ))}
            </div>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '18px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', alignItems: 'start', marginBottom: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Dex ID:
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    value={costumeDexId}
                    onChange={(e) => setCostumeDexId(e.target.value)}
                    placeholder="185"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.84rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Costume Slug:
                  </label>
                  <input
                    type="text"
                    value={costumeSlug}
                    onChange={(e) => setCostumeSlug(e.target.value)}
                    placeholder="holiday-attire"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.84rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    {lang === 'cs' ? 'Popisek kostýmu:' : 'Costume Label:'}
                  </label>
                  <input
                    type="text"
                    value={costumeLabel}
                    onChange={(e) => setCostumeLabel(e.target.value)}
                    placeholder="Holiday Attire"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.84rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    {lang === 'cs' ? 'Debut event (volitelné):' : 'Debut Event (optional):'}
                  </label>
                  <input
                    type="text"
                    value={costumeDebutEvent}
                    onChange={(e) => setCostumeDebutEvent(e.target.value)}
                    placeholder="Winter Holiday"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.84rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px', alignItems: 'start', marginBottom: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    {lang === 'cs' ? 'Normální obrázek (URL nebo soubor):' : 'Normal Image (Safe URL or Upload):'}
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={costumeImageUrl}
                      onChange={(e) => {
                        setCostumeImageUrl(e.target.value);
                        setCostumeImageBase64('');
                      }}
                      placeholder="https://... (vlastní CDN)"
                      style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.82rem' }}
                    />
                    <input type="file" accept="image/png,image/webp,image/svg+xml" ref={costumeFileInputRef} onChange={(e) => handleCostumeFileUpload(e, false)} style={{ display: 'none' }} />
                    <button
                      type="button"
                      className="admin-btn btn-secondary"
                      onClick={() => costumeFileInputRef.current?.click()}
                      style={{ padding: '7px 10px', fontSize: '0.76rem', whiteSpace: 'nowrap' }}
                    >
                      <Upload size={13} /> {lang === 'cs' ? 'Nahrát' : 'Upload'}
                    </button>
                    {(costumeImageBase64 || costumeImageUrl) && (
                      <img
                        src={costumeImageBase64 || costumeImageUrl}
                        alt="Costume preview"
                        style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-color)' }}
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    {lang === 'cs' ? 'Shiny obrázek (volitelné):' : 'Shiny Image (optional):'}
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={costumeShinyUrl}
                      onChange={(e) => {
                        setCostumeShinyUrl(e.target.value);
                        setCostumeShinyBase64('');
                      }}
                      placeholder="https://... (shiny)"
                      style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: '0.82rem' }}
                    />
                    <input type="file" accept="image/png,image/webp,image/svg+xml" ref={costumeShinyFileInputRef} onChange={(e) => handleCostumeFileUpload(e, true)} style={{ display: 'none' }} />
                    <button
                      type="button"
                      className="admin-btn btn-secondary"
                      onClick={() => costumeShinyFileInputRef.current?.click()}
                      style={{ padding: '7px 10px', fontSize: '0.76rem', whiteSpace: 'nowrap' }}
                    >
                      <Upload size={13} /> Shiny
                    </button>
                    {(costumeShinyBase64 || costumeShinyUrl) && (
                      <img
                        src={costumeShinyBase64 || costumeShinyUrl}
                        alt="Shiny costume preview"
                        style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-color)' }}
                      />
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="admin-btn btn-primary"
                  onClick={handleSaveCostumeOverride}
                  disabled={costumeSaving || !costumeDexId || !costumeSlug.trim() || (!costumeImageBase64 && !costumeImageUrl.trim())}
                  style={{ padding: '7px 16px', fontSize: '0.8rem' }}
                >
                  <Plus size={14} /> {lang === 'cs' ? 'Uložit kostým Pokémona' : 'Save Costume Photo'}
                </button>
              </div>
            </div>

            {/* Active Costume Overrides List */}
            <div>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '0.92rem', fontWeight: 700 }}>
                {lang === 'cs' ? '🎭 Uložené vlastní kostýmy' : '🎭 Active Custom Costume Photos'}
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '8px' }}>
                  ({Object.keys(costumeOverrides).length})
                </span>
              </h4>
              {Object.keys(costumeOverrides).length === 0 ? (
                <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.83rem' }}>
                  {lang === 'cs'
                    ? 'Zatím žádné vlastní fotky kostýmů — zobrazují se čisté SVG odznaky a PokéAPI kostýmy.'
                    : 'No custom costume photos uploaded yet — clean-room SVG overlays and PokeAPI mainline costumes are active.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '10px', alignItems: 'start' }}>
                  {Object.values(costumeOverrides).map((entry) => (
                    <div key={entry.key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'rgba(0,0,0,0.32)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                      <img
                        src={entry.imageUrl}
                        alt={entry.label || entry.key}
                        style={{ width: '44px', height: '44px', objectFit: 'contain', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '2px' }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#fde047' }}>{entry.key}</div>
                        {entry.label && <div style={{ fontSize: '0.76rem', color: '#e2e8f0' }}>{entry.label}</div>}
                        {entry.debutEvent && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{entry.debutEvent}</div>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCostumeOverride(entry.key)}
                        style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: '4px' }}
                        title={lang === 'cs' ? 'Smazat kostým' : 'Delete costume'}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== TAB: SCRAPER ===== */}
      {adminTab === 'scraper' && (
        <div className="admin-scraper-panel">
          <div className="scraper-status-card">
            <div className="scraper-status-header">
              <RefreshCw size={20} className={scraperStatus?.isRunning ? 'spin-icon' : ''} />
              <h3>{lang === 'cs' ? 'Stav Scraperu' : 'Scraper Status'}</h3>
            </div>
            {scraperStatus ? (
              <div className="scraper-stats-grid">
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{lang === 'cs' ? 'Poslední scrape' : 'Last scraped'}</span>
                  <span className="scraper-stat-val">
                    {scraperStatus.lastScrapedAt ? new Date(scraperStatus.lastScrapedAt).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{lang === 'cs' ? 'Příští scrape' : 'Next scrape'}</span>
                  <span className="scraper-stat-val">
                    {scraperStatus.nextScrapeAt ? new Date(scraperStatus.nextScrapeAt).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{lang === 'cs' ? 'Celkem eventů' : 'Total events'}</span>
                  <span className="scraper-stat-val scraper-stat-highlight">{scraperStatus.totalEvents}</span>
                </div>
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{lang === 'cs' ? 'Stav' : 'Status'}</span>
                  <span className={`scraper-running-badge ${scraperStatus.isRunning ? 'running' : 'idle'}`}>
                    {scraperStatus.isRunning ? '🔄 Running' : '✅ Idle'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="scraper-no-data">{lang === 'cs' ? 'Načítám...' : 'Loading...'}</p>
            )}
            <div className="scraper-actions">
              {successMsg && <div className="admin-form-success"><CheckCircle size={14} /><span>{successMsg}</span></div>}
              {error && <div className="admin-form-error"><AlertTriangle size={14} /><span>{error}</span></div>}
              <button
                className="admin-btn btn-primary scraper-trigger-btn"
                onClick={() => handleTriggerScraper(false)}
                disabled={scraperRunning || scraperStatus?.isRunning}
              >
                <RefreshCw size={16} className={scraperRunning ? 'spin-icon' : ''} />
                {scraperRunning ? (lang === 'cs' ? 'Spouštím...' : 'Starting...') : (lang === 'cs' ? 'Spustit Scraper nyní' : 'Run Scraper Now')}
              </button>
              <button
                className="admin-btn btn-secondary"
                onClick={() => handleTriggerScraper(true)}
                disabled={scraperRunning}
                title={lang === 'cs' ? 'Vynutit opětovný sběr všech eventů' : 'Force re-scraping all events'}
              >
                ⚡ {lang === 'cs' ? 'Vynutit nový start' : 'Force Re-scrape'}
              </button>
              <button className="admin-btn btn-secondary" onClick={fetchScraperStatus}>
                {lang === 'cs' ? 'Obnovit stav' : 'Refresh Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== TAB: IMPORT ===== */}
      {adminTab === 'import' && (
        <div className="admin-import-panel">
          <div className="import-info-card">
            <h3><Upload size={18} />{lang === 'cs' ? 'Import JSON souborů' : 'Import JSON Files'}</h3>
            <p className="import-desc">
              {lang === 'cs'
                ? 'Nahrajte JSON soubor se scraped daty (pole eventů nebo objekt s klíčem "events"). Každý event musí mít eventID a name.'
                : 'Upload a JSON file with scraped data (array of events or object with "events" key). Each event must have eventID and name.'}
            </p>
          </div>

          <div
            className={`import-drop-zone ${importDragOver ? 'drag-over' : ''} ${importFile ? 'has-file' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setImportDragOver(true); }}
            onDragLeave={() => setImportDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.txt"
              style={{ display: 'none' }}
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
            />
            {importFile ? (
              <div className="import-file-ready">
                <FileJson size={32} className="import-file-icon" />
                <strong>{importFile.name}</strong>
                <span>{(importFile.size / 1024).toFixed(1)} KB</span>
                <button type="button" className="import-clear-btn" onClick={(e) => { e.stopPropagation(); setImportFile(null); setImportResult(null); }}>
                  <X size={14} />{lang === 'cs' ? 'Odebrat' : 'Remove'}
                </button>
              </div>
            ) : (
              <div className="import-drop-hint">
                <Upload size={32} />
                <strong>{lang === 'cs' ? 'Přetáhněte nebo klikněte' : 'Drag & Drop or Click'}</strong>
                <span>{lang === 'cs' ? '.json nebo .txt soubor' : '.json or .txt file'}</span>
              </div>
            )}
          </div>

          <div className="import-options">
            <label className="import-mode-label">{lang === 'cs' ? 'Režim importu:' : 'Import mode:'}</label>
            <div className="import-mode-btns">
              <button
                type="button"
                className={`mode-toggle-btn ${importMode === 'merge' ? 'active' : ''}`}
                onClick={() => setImportMode('merge')}
              >
                {lang === 'cs' ? '🔀 Sloučit (zachovat existující)' : '🔀 Merge (keep existing)'}
              </button>
              <button
                type="button"
                className={`mode-toggle-btn ${importMode === 'replace' ? 'active' : ''}`}
                onClick={() => setImportMode('replace')}
              >
                {lang === 'cs' ? '🔄 Přepsat (aktualizovat existující)' : '🔄 Replace (update existing)'}
              </button>
            </div>
          </div>

          {error && <div className="admin-form-error"><AlertTriangle size={16} /><span>{error}</span></div>}

          {importResult && (
            <div className="import-result-card">
              <CheckCircle size={20} className="import-success-icon" />
              <div className="import-result-stats">
                <span>✅ {lang === 'cs' ? 'Přidáno' : 'Added'}: <strong>{importResult.added}</strong></span>
                <span>🔄 {lang === 'cs' ? 'Aktualizováno' : 'Updated'}: <strong>{importResult.updated}</strong></span>
                <span>⏭ {lang === 'cs' ? 'Přeskočeno' : 'Skipped'}: <strong>{importResult.skipped}</strong></span>
                <span>📦 {lang === 'cs' ? 'Celkem v DB' : 'Total in DB'}: <strong>{importResult.total}</strong></span>
              </div>
            </div>
          )}

          <button
            className="admin-btn btn-success import-execute-btn"
            onClick={handleFileImport}
            disabled={!importFile || importLoading}
          >
            {importLoading ? (
              <><RefreshCw size={16} className="spin-icon" />{lang === 'cs' ? 'Importuji...' : 'Importing...'}</>
            ) : (
              <><Upload size={16} />{lang === 'cs' ? 'Spustit Import' : 'Execute Import'}</>
            )}
          </button>

          {/* Export Scraped Data & Text Files Section */}
          <div className="export-section-card" style={{ marginTop: '24px', padding: '16px', borderRadius: '12px', background: 'rgba(15, 23, 42, 0.6)', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '0.9rem', color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Download size={16} />
              {lang === 'cs' ? 'Export Scrapovaných Dat (JSON & Textové soubory)' : 'Export Scraped Data (JSON & Text files)'}
            </h4>
            <p className="import-desc" style={{ marginBottom: '12px' }}>
              {lang === 'cs'
                ? 'Stáhněte si kompletní databázi scrapovaných událostí ve formátu JSON nebo jako strukturovaný textový soubor (.txt) se všemi detaily.'
                : 'Download full database of scraped events in JSON format or as structured text files (.txt) with all event details.'}
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button onClick={() => handleExportScrapedData('json')} className="admin-btn btn-secondary">
                <Download size={14} /> Export Vše (JSON)
              </button>
              <button onClick={() => handleExportScrapedData('txt')} className="admin-btn btn-secondary">
                <FileText size={14} /> Export Vše (TXT Scrape)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== TAB: FRIENDS ===== */}
      {adminTab === 'friends' && (
        <div className="admin-raids-layout" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', background: 'rgba(255,255,255,0.03)', padding: '16px 20px', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={20} style={{ color: '#38bdf8' }} />
                {lang === 'cs' ? 'Správa Friend Kódů & Trvalé GCS Úložiště' : 'Friend Codes & Persistent GCS Storage'}
                <span style={{ fontSize: '0.78rem', background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', padding: '2px 10px', borderRadius: '12px' }}>
                  {adminFriendsList.length}
                </span>
              </h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {lang === 'cs'
                  ? 'Přehled všech trvale uložených Friend kódů v Google Cloud Storage, možnost mazání a JSON zálohování.'
                  : 'Overview of all permanently stored Friend codes in Google Cloud Storage, moderation, and JSON backup/restore.'}
              </p>
              {friendsGcsStatus && (
                <div style={{ marginTop: '8px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.78rem' }}>
                  <span style={{
                    padding: '3px 10px',
                    borderRadius: '20px',
                    fontWeight: 700,
                    background: friendsGcsStatus.enabled ? 'rgba(34, 197, 94, 0.15)' : 'rgba(250, 204, 21, 0.15)',
                    color: friendsGcsStatus.enabled ? '#4ade80' : '#facc15',
                    border: `1px solid ${friendsGcsStatus.enabled ? 'rgba(34, 197, 94, 0.35)' : 'rgba(250, 204, 21, 0.35)'}`
                  }}>
                    {friendsGcsStatus.enabled
                      ? (lang === 'cs' ? `☁️ GCS Aktivní (${friendsGcsStatus.bucketName || 'bucket'})` : `☁️ GCS Active (${friendsGcsStatus.bucketName || 'bucket'})`)
                      : (lang === 'cs' ? '💾 Lokální diskový režim (Dev)' : '💾 Local Disk Mode (Dev)')}
                  </span>
                  {friendsGcsStatus.lastSyncAt && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      Sync: {new Date(friendsGcsStatus.lastSyncAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                ref={friendsFileInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={handleImportFriendsJson}
              />
              <button
                className="admin-btn btn-secondary"
                onClick={fetchAdminFriends}
                disabled={friendsLoading}
              >
                <RefreshCw size={15} className={friendsLoading ? 'spin' : ''} />
                {lang === 'cs' ? 'Obnovit z Cloudu' : 'Sync from Cloud'}
              </button>
              <button
                className="admin-btn btn-secondary"
                onClick={handleExportFriendsJson}
                disabled={adminFriendsList.length === 0}
              >
                <Download size={15} />
                {lang === 'cs' ? 'Export JSON Zálohy' : 'Export JSON Backup'}
              </button>
              <button
                className="admin-btn btn-primary"
                onClick={() => friendsFileInputRef.current?.click()}
              >
                <Upload size={15} />
                {lang === 'cs' ? 'Import JSON Zálohy' : 'Import JSON Backup'}
              </button>
            </div>
          </div>

          {friendsMsg && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 16px',
              borderRadius: '12px',
              background: friendsMsg.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              border: friendsMsg.type === 'success' ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)',
              color: friendsMsg.type === 'success' ? '#4ade80' : '#f87171',
              fontSize: '0.85rem'
            }}>
              {friendsMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              <span>{friendsMsg.text}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <input
              type="text"
              placeholder={lang === 'cs' ? 'Hledat podle jména trenéra, kódu, země nebo Vivillona...' : 'Search by trainer name, code, country, or Vivillon...'}
              value={friendsSearchQuery}
              onChange={(e) => setFriendsSearchQuery(e.target.value)}
              className="admin-password-input"
              style={{ maxWidth: '420px' }}
            />
          </div>

          {friendsLoading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={24} className="spin" style={{ margin: '0 auto 12px auto' }} />
              <p>{lang === 'cs' ? 'Načítám Friend kódy z cloudu...' : 'Loading friend codes from cloud...'}</p>
            </div>
          ) : adminFriendsList.length === 0 ? (
            <div style={{ padding: '24px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', textAlign: 'center', color: 'var(--text-muted)' }}>
              {lang === 'cs' ? 'V databázi zatím nejsou žádné Friend kódy.' : 'No friend codes in database yet.'}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '12px' }}>
              {adminFriendsList
                .filter((f: any) => {
                  if (!friendsSearchQuery.trim()) return true;
                  const q = friendsSearchQuery.toLowerCase();
                  return (
                    f.trainerName?.toLowerCase().includes(q) ||
                    f.trainerCode?.toLowerCase().includes(q) ||
                    f.country?.toLowerCase().includes(q) ||
                    f.vivillonPattern?.toLowerCase().includes(q)
                  );
                })
                .map((item: any) => (
                  <div
                    key={item.id || item.trainerCode}
                    style={{
                      background: 'rgba(20, 24, 36, 0.8)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '14px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                          {item.trainerName}
                        </div>
                        <div style={{ fontFamily: 'monospace', fontSize: '0.9rem', color: '#38bdf8', fontWeight: 700, marginTop: '2px' }}>
                          {item.trainerCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="admin-btn btn-danger"
                        onClick={() => handleDeleteAdminFriend(item.trainerCode)}
                        style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                      >
                        <Trash2 size={13} />
                        {lang === 'cs' ? 'Smazat' : 'Delete'}
                      </button>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <span>🦋 {item.vivillonPattern}</span>
                      <span>• 🛡️ {item.team}</span>
                      {item.country && <span>• 📍 {item.country}</span>}
                    </div>
                    {item.note && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        “{item.note}”
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ===== TAB: ROTATIONS MANAGER, MONTHLY SCHEDULE & CROWDSOURCED REPORTS ===== */}
      {adminTab === 'rotations' && (() => {
        const pendingReportsCount = rotationReports.filter((r: any) => (r?.status || 'pending') === 'pending').length;
        const inputBaseStyle: React.CSSProperties = {
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 10px',
          borderRadius: '8px',
          background: 'rgba(6, 7, 9, 0.5)',
          border: '1px solid var(--border-color)',
          color: 'var(--text-primary)',
          fontSize: '0.82rem',
          fontFamily: 'var(--font-sans)',
        };
        const sectionCardStyle: React.CSSProperties = {
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        };
        const rowCardStyle: React.CSSProperties = {
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '10px',
          padding: '10px 12px',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          background: 'rgba(255, 255, 255, 0.02)',
        };
        const fieldColLabelStyle: React.CSSProperties = {
          fontSize: '0.68rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: 'var(--text-muted)',
          marginBottom: '4px',
          display: 'block',
        };
        const renderMiniSprites = (names: string[]) => {
          const clean = names.map((n) => n.trim()).filter(Boolean).slice(0, 4);
          if (clean.length === 0) return null;
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
              {clean.map((name, idx) => {
                const iconUrl = getPokemonIconUrl(name);
                return (
                  <span
                    key={`${name}-${idx}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 7px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      background: 'rgba(42, 117, 187, 0.12)',
                      border: '1px solid rgba(42, 117, 187, 0.25)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {iconUrl && (
                      <img
                        src={iconUrl}
                        alt={name}
                        style={{ width: '16px', height: '16px', objectFit: 'contain' }}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                    {name}
                  </span>
                );
              })}
            </div>
          );
        };

        return (
        <div className="admin-rotations-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Sub-tab Switcher: Monthly Schedule | Raids | Rocket | Eggs | Research | Reports */}
          <div
            className="admin-card"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              padding: '8px',
              borderRadius: '14px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card)',
            }}
          >
            <button
              type="button"
              className={`admin-btn ${rotationSubTab === 'monthly-schedule' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: '0 1 auto', padding: '8px 14px', fontSize: '0.82rem' }}
              onClick={() => {
                setRotationSubTab('monthly-schedule');
                if (!monthlyScheduleLoaded) fetchMonthlySchedule();
              }}
            >
              <Calendar size={14} />
              {msText.subTabMonthly}
            </button>
            {(['raids', 'rocket', 'eggs', 'research'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`admin-btn ${rotationSubTab === cat ? 'btn-primary' : 'btn-secondary'}`}
                style={{ flex: '0 1 auto', padding: '8px 14px', fontSize: '0.82rem', textTransform: 'capitalize' }}
                onClick={() => {
                  setRotationSubTab(cat);
                  setRotationCategory(cat);
                  fetchRotationCategory(cat);
                }}
              >
                {cat === 'raids' && <Swords size={14} />}
                {cat === 'rocket' && <Shield size={14} />}
                {cat === 'eggs' && <Egg size={14} />}
                {cat === 'research' && <BookOpen size={14} />}
                {cat}
              </button>
            ))}
            <button
              type="button"
              className={`admin-btn ${rotationSubTab === 'reports' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: '0 1 auto', padding: '8px 14px', fontSize: '0.82rem' }}
              onClick={() => {
                setRotationSubTab('reports');
                fetchRotationReports();
              }}
            >
              <CheckCircle size={14} />
              {msText.subTabReports}
              {pendingReportsCount > 0 && (
                <span
                  style={{
                    marginLeft: '4px',
                    padding: '1px 7px',
                    borderRadius: '999px',
                    background: 'rgba(250, 204, 21, 0.22)',
                    color: '#facc15',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                  }}
                >
                  {pendingReportsCount}
                </span>
              )}
            </button>
          </div>

          {rotationMsg && (
            <div
              role="status"
              style={{
                padding: '11px 14px',
                borderRadius: '12px',
                backgroundColor: rotationMsg.type === 'success' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                border: `1px solid ${rotationMsg.type === 'success' ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)'}`,
                color: rotationMsg.type === 'success' ? '#4ade80' : '#f87171',
                fontSize: '0.86rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                {rotationMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                {rotationMsg.text}
              </span>
              <button
                type="button"
                onClick={() => setRotationMsg(null)}
                aria-label="Close"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'inline-flex',
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* ===== SUB-TAB: MONTHLY SCHEDULE MANAGER ===== */}
          {rotationSubTab === 'monthly-schedule' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <datalist id="monthly-spotlight-bonuses">
                {SPOTLIGHT_BONUS_SUGGESTIONS.map((bonus) => (
                  <option key={bonus} value={bonus} />
                ))}
              </datalist>

              {/* Header + Summary + Top Actions */}
              <div className="cache-stats-card admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '720px' }}>
                    <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <Calendar size={18} style={{ color: '#4FC3F7' }} />
                      {msText.title}
                      {monthlyScheduleDirty && (
                        <span
                          style={{
                            padding: '2px 9px',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: 'rgba(250, 204, 21, 0.16)',
                            border: '1px solid rgba(250, 204, 21, 0.35)',
                            color: '#facc15',
                          }}
                        >
                          {msText.unsavedBadge}
                        </span>
                      )}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      {msText.subtitle}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="admin-btn btn-secondary"
                      style={{ flex: '0 1 auto', padding: '9px 14px' }}
                      disabled={monthlyScheduleLoading}
                      onClick={fetchMonthlySchedule}
                    >
                      <RefreshCw size={14} className={monthlyScheduleLoading ? 'spin-icon' : ''} />
                      {msText.reloadBtn}
                    </button>
                    <button
                      type="button"
                      className="admin-btn btn-primary"
                      style={{ flex: '0 1 auto', padding: '9px 16px' }}
                      disabled={monthlyScheduleSaving || monthlyScheduleLoading}
                      onClick={handleSaveMonthlySchedule}
                    >
                      <Save size={14} />
                      {monthlyScheduleSaving ? msText.savingBtn : msText.saveBtn}
                    </button>
                  </div>
                </div>

                {/* Live Section Counts */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 700, background: 'rgba(250, 204, 21, 0.12)', border: '1px solid rgba(250, 204, 21, 0.28)', color: '#fbbf24' }}>
                    ⭐ {msText.spotlightTitle}: {monthlySchedule.spotlightHours.length}
                  </span>
                  <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 700, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.28)', color: '#f87171' }}>
                    ⚔️ {msText.raidHoursTitle}: {monthlySchedule.raidHours.length}
                  </span>
                  <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 700, background: 'rgba(42, 117, 187, 0.14)', border: '1px solid rgba(42, 117, 187, 0.3)', color: '#4FC3F7' }}>
                    ⚡ {msText.maxMondaysTitle}: {monthlySchedule.maxMondays.length}
                  </span>
                  <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 700, background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.28)', color: '#38bdf8' }}>
                    🛡️ {msText.raidRotationsTitle}: {monthlySchedule.raidRotations.length}
                  </span>
                </div>
              </div>

              {/* Quick Text Importer Box */}
              <div
                className="admin-card"
                style={{
                  ...sectionCardStyle,
                  border: '1px solid rgba(42, 117, 187, 0.35)',
                  background: 'linear-gradient(135deg, rgba(42, 117, 187, 0.08), rgba(56, 189, 248, 0.04))',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    <Sparkles size={16} style={{ color: '#4FC3F7' }} />
                    {msText.quickImportTitle}
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {msText.quickImportDesc}
                  </p>
                </div>
                <textarea
                  className="admin-textarea"
                  value={monthlyImportText}
                  onChange={(e) => setMonthlyImportText(e.target.value)}
                  rows={5}
                  placeholder={msText.quickImportPlaceholder}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'rgba(6, 7, 9, 0.55)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-sans)',
                    fontSize: '0.83rem',
                    lineHeight: 1.5,
                    resize: 'vertical',
                  }}
                />
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="admin-btn btn-primary"
                    style={{ flex: '0 1 auto', padding: '9px 16px' }}
                    disabled={monthlyParsing || !monthlyImportText.trim()}
                    onClick={handleParseMonthlySchedule}
                  >
                    {monthlyParsing ? <RefreshCw size={14} className="spin-icon" /> : <Zap size={14} />}
                    {monthlyParsing ? msText.parsingBtn : msText.parseBtn}
                  </button>
                  <button
                    type="button"
                    className="admin-btn btn-secondary"
                    style={{ flex: '0 1 auto', padding: '9px 14px' }}
                    disabled={!monthlyImportText}
                    onClick={() => setMonthlyImportText('')}
                  >
                    <X size={14} />
                    {msText.clearBtn}
                  </button>
                </div>
              </div>

              {monthlyScheduleLoading ? (
                <div className="cache-stats-card admin-card">
                  <p className="scraper-no-data">{msText.loading}</p>
                </div>
              ) : (
                <>
                  {/* 1. SPOTLIGHT HOURS */}
                  <div className="admin-card" style={sectionCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <Star size={17} style={{ color: '#fbbf24' }} />
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {msText.spotlightTitle}
                        </h4>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(250, 204, 21, 0.12)', color: '#fbbf24' }}>
                          {msText.spotlightTiming}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="se-add-btn"
                        style={{ marginLeft: 0, padding: '6px 12px', fontSize: '0.76rem' }}
                        onClick={() => {
                          const nextDate = getNextScheduleDate(
                            monthlySchedule.spotlightHours.map((r) => r.date),
                            2
                          );
                          setMonthlySchedule((prev) => ({
                            ...prev,
                            spotlightHours: [
                              ...prev.spotlightHours,
                              { date: nextDate, pokemon: '', bonusEn: '', canBeShiny: true },
                            ],
                          }));
                          setMonthlyScheduleDirty(true);
                        }}
                      >
                        <Plus size={13} /> {msText.addRow}
                      </button>
                    </div>

                    {monthlySchedule.spotlightHours.length === 0 ? (
                      <p className="scraper-no-data" style={{ padding: '10px 0', margin: 0 }}>{msText.emptyRows}</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {monthlySchedule.spotlightHours.map((row, idx) => (
                          <div key={`spotlight-${idx}`} style={rowCardStyle}>
                            <div style={{ flex: '0 0 148px' }}>
                              <span style={fieldColLabelStyle}>{msText.colDate}</span>
                              <input
                                type="date"
                                className="admin-input"
                                value={row.date}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.spotlightHours];
                                    next[idx] = { ...next[idx], date: value };
                                    return { ...prev, spotlightHours: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                            </div>
                            <div style={{ flex: '1 1 180px', minWidth: '150px' }}>
                              <span style={fieldColLabelStyle}>{msText.colPokemon}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                {row.pokemon.trim() && (
                                  <img
                                    src={getPokemonIconUrl(row.pokemon.trim())}
                                    alt={row.pokemon}
                                    style={{ width: '24px', height: '24px', objectFit: 'contain', flexShrink: 0 }}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                )}
                                <input
                                  type="text"
                                  className="admin-input"
                                  value={row.pokemon}
                                  placeholder={msText.placeholderPokemon}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setMonthlySchedule((prev) => {
                                      const next = [...prev.spotlightHours];
                                      next[idx] = { ...next[idx], pokemon: value };
                                      return { ...prev, spotlightHours: next };
                                    });
                                    setMonthlyScheduleDirty(true);
                                  }}
                                  style={inputBaseStyle}
                                />
                              </div>
                            </div>
                            <div style={{ flex: '1.2 1 200px', minWidth: '170px' }}>
                              <span style={fieldColLabelStyle}>{msText.colBonusEn}</span>
                              <input
                                type="text"
                                list="monthly-spotlight-bonuses"
                                className="admin-input"
                                value={row.bonusEn}
                                placeholder={msText.placeholderBonus}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.spotlightHours];
                                    next[idx] = { ...next[idx], bonusEn: value };
                                    return { ...prev, spotlightHours: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
                              <label className="se-shiny-checkbox">
                                <input
                                  type="checkbox"
                                  checked={row.canBeShiny}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setMonthlySchedule((prev) => {
                                      const next = [...prev.spotlightHours];
                                      next[idx] = { ...next[idx], canBeShiny: checked };
                                      return { ...prev, spotlightHours: next };
                                    });
                                    setMonthlyScheduleDirty(true);
                                  }}
                                />
                                ✨ {msText.colShiny}
                              </label>
                              <button
                                type="button"
                                className="se-remove-btn"
                                title={msText.deleteRowTitle}
                                onClick={() => {
                                  setMonthlySchedule((prev) => ({
                                    ...prev,
                                    spotlightHours: prev.spotlightHours.filter((_, j) => j !== idx),
                                  }));
                                  setMonthlyScheduleDirty(true);
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 2. RAID HOURS */}
                  <div className="admin-card" style={sectionCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <Swords size={17} style={{ color: '#f87171' }} />
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {msText.raidHoursTitle}
                        </h4>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.12)', color: '#f87171' }}>
                          {msText.raidHoursTiming}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="se-add-btn"
                        style={{ marginLeft: 0, padding: '6px 12px', fontSize: '0.76rem' }}
                        onClick={() => {
                          const nextDate = getNextScheduleDate(
                            monthlySchedule.raidHours.map((r) => r.date),
                            3
                          );
                          setMonthlySchedule((prev) => ({
                            ...prev,
                            raidHours: [
                              ...prev.raidHours,
                              { date: nextDate, bossesText: '', canBeShiny: true },
                            ],
                          }));
                          setMonthlyScheduleDirty(true);
                        }}
                      >
                        <Plus size={13} /> {msText.addRow}
                      </button>
                    </div>

                    {monthlySchedule.raidHours.length === 0 ? (
                      <p className="scraper-no-data" style={{ padding: '10px 0', margin: 0 }}>{msText.emptyRows}</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {monthlySchedule.raidHours.map((row, idx) => (
                          <div key={`raid-hour-${idx}`} style={rowCardStyle}>
                            <div style={{ flex: '0 0 148px' }}>
                              <span style={fieldColLabelStyle}>{msText.colDate}</span>
                              <input
                                type="date"
                                className="admin-input"
                                value={row.date}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.raidHours];
                                    next[idx] = { ...next[idx], date: value };
                                    return { ...prev, raidHours: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                            </div>
                            <div style={{ flex: '1 1 260px', minWidth: '200px' }}>
                              <span style={fieldColLabelStyle}>{msText.colBosses}</span>
                              <input
                                type="text"
                                className="admin-input"
                                value={row.bossesText}
                                placeholder={msText.placeholderBosses}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.raidHours];
                                    next[idx] = { ...next[idx], bossesText: value };
                                    return { ...prev, raidHours: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                              {renderMiniSprites(splitBossNames(row.bossesText))}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
                              <label className="se-shiny-checkbox">
                                <input
                                  type="checkbox"
                                  checked={row.canBeShiny}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setMonthlySchedule((prev) => {
                                      const next = [...prev.raidHours];
                                      next[idx] = { ...next[idx], canBeShiny: checked };
                                      return { ...prev, raidHours: next };
                                    });
                                    setMonthlyScheduleDirty(true);
                                  }}
                                />
                                ✨ {msText.colShiny}
                              </label>
                              <button
                                type="button"
                                className="se-remove-btn"
                                title={msText.deleteRowTitle}
                                onClick={() => {
                                  setMonthlySchedule((prev) => ({
                                    ...prev,
                                    raidHours: prev.raidHours.filter((_, j) => j !== idx),
                                  }));
                                  setMonthlyScheduleDirty(true);
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. MAX MONDAYS */}
                  <div className="admin-card" style={sectionCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <Zap size={17} style={{ color: '#4FC3F7' }} />
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {msText.maxMondaysTitle}
                        </h4>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(42, 117, 187, 0.14)', color: '#4FC3F7' }}>
                          {msText.maxMondaysTiming}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="se-add-btn"
                        style={{ marginLeft: 0, padding: '6px 12px', fontSize: '0.76rem' }}
                        onClick={() => {
                          const nextDate = getNextScheduleDate(
                            monthlySchedule.maxMondays.map((r) => r.date),
                            1
                          );
                          setMonthlySchedule((prev) => ({
                            ...prev,
                            maxMondays: [
                              ...prev.maxMondays,
                              { date: nextDate, pokemon: '', canBeShiny: true },
                            ],
                          }));
                          setMonthlyScheduleDirty(true);
                        }}
                      >
                        <Plus size={13} /> {msText.addRow}
                      </button>
                    </div>

                    {monthlySchedule.maxMondays.length === 0 ? (
                      <p className="scraper-no-data" style={{ padding: '10px 0', margin: 0 }}>{msText.emptyRows}</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {monthlySchedule.maxMondays.map((row, idx) => (
                          <div key={`max-monday-${idx}`} style={rowCardStyle}>
                            <div style={{ flex: '0 0 148px' }}>
                              <span style={fieldColLabelStyle}>{msText.colDate}</span>
                              <input
                                type="date"
                                className="admin-input"
                                value={row.date}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.maxMondays];
                                    next[idx] = { ...next[idx], date: value };
                                    return { ...prev, maxMondays: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                            </div>
                            <div style={{ flex: '1 1 240px', minWidth: '180px' }}>
                              <span style={fieldColLabelStyle}>{msText.colPokemon}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                {row.pokemon.trim() && (
                                  <img
                                    src={getPokemonIconUrl(row.pokemon.trim().replace(/^(Dynamax|Gigantamax)\s+/i, ''))}
                                    alt={row.pokemon}
                                    style={{ width: '24px', height: '24px', objectFit: 'contain', flexShrink: 0 }}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                )}
                                <input
                                  type="text"
                                  className="admin-input"
                                  value={row.pokemon}
                                  placeholder={msText.placeholderMaxPokemon}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setMonthlySchedule((prev) => {
                                      const next = [...prev.maxMondays];
                                      next[idx] = { ...next[idx], pokemon: value };
                                      return { ...prev, maxMondays: next };
                                    });
                                    setMonthlyScheduleDirty(true);
                                  }}
                                  style={inputBaseStyle}
                                />
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
                              <label className="se-shiny-checkbox">
                                <input
                                  type="checkbox"
                                  checked={row.canBeShiny}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setMonthlySchedule((prev) => {
                                      const next = [...prev.maxMondays];
                                      next[idx] = { ...next[idx], canBeShiny: checked };
                                      return { ...prev, maxMondays: next };
                                    });
                                    setMonthlyScheduleDirty(true);
                                  }}
                                />
                                ✨ {msText.colShiny}
                              </label>
                              <button
                                type="button"
                                className="se-remove-btn"
                                title={msText.deleteRowTitle}
                                onClick={() => {
                                  setMonthlySchedule((prev) => ({
                                    ...prev,
                                    maxMondays: prev.maxMondays.filter((_, j) => j !== idx),
                                  }));
                                  setMonthlyScheduleDirty(true);
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 4. RAID ROTATIONS */}
                  <div className="admin-card" style={sectionCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <Shield size={17} style={{ color: '#38bdf8' }} />
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {msText.raidRotationsTitle}
                        </h4>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8' }}>
                          {msText.raidRotationsTiming}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="se-add-btn"
                        style={{ marginLeft: 0, padding: '6px 12px', fontSize: '0.76rem' }}
                        onClick={() => {
                          const range = getNextRotationRange(monthlySchedule.raidRotations.map((r) => r.end));
                          setMonthlySchedule((prev) => ({
                            ...prev,
                            raidRotations: [
                              ...prev.raidRotations,
                              { start: range.start, end: range.end, tier: '5', bossesText: '', canBeShiny: true },
                            ],
                          }));
                          setMonthlyScheduleDirty(true);
                        }}
                      >
                        <Plus size={13} /> {msText.addRow}
                      </button>
                    </div>

                    {monthlySchedule.raidRotations.length === 0 ? (
                      <p className="scraper-no-data" style={{ padding: '10px 0', margin: 0 }}>{msText.emptyRows}</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {monthlySchedule.raidRotations.map((row, idx) => (
                          <div key={`raid-rotation-${idx}`} style={rowCardStyle}>
                            <div style={{ flex: '0 0 144px' }}>
                              <span style={fieldColLabelStyle}>{msText.colStart}</span>
                              <input
                                type="date"
                                className="admin-input"
                                value={row.start}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.raidRotations];
                                    next[idx] = { ...next[idx], start: value };
                                    return { ...prev, raidRotations: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                            </div>
                            <div style={{ flex: '0 0 144px' }}>
                              <span style={fieldColLabelStyle}>{msText.colEnd}</span>
                              <input
                                type="date"
                                className="admin-input"
                                value={row.end}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.raidRotations];
                                    next[idx] = { ...next[idx], end: value };
                                    return { ...prev, raidRotations: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                            </div>
                            <div style={{ flex: '0 0 145px' }}>
                              <span style={fieldColLabelStyle}>{msText.colTier}</span>
                              <select
                                className="admin-select"
                                value={row.tier}
                                onChange={(e) => {
                                  const tier = e.target.value as '5' | 'mega' | 'shadow-5';
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.raidRotations];
                                    next[idx] = { ...next[idx], tier };
                                    return { ...prev, raidRotations: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              >
                                <option value="5">{msText.tier5}</option>
                                <option value="mega">{msText.tierMega}</option>
                                <option value="shadow-5">{msText.tierShadow5}</option>
                              </select>
                            </div>
                            <div style={{ flex: '1 1 220px', minWidth: '180px' }}>
                              <span style={fieldColLabelStyle}>{msText.colBosses}</span>
                              <input
                                type="text"
                                className="admin-input"
                                value={row.bossesText}
                                placeholder={msText.placeholderBosses}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setMonthlySchedule((prev) => {
                                    const next = [...prev.raidRotations];
                                    next[idx] = { ...next[idx], bossesText: value };
                                    return { ...prev, raidRotations: next };
                                  });
                                  setMonthlyScheduleDirty(true);
                                }}
                                style={inputBaseStyle}
                              />
                              {renderMiniSprites(splitBossNames(row.bossesText))}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
                              <label className="se-shiny-checkbox">
                                <input
                                  type="checkbox"
                                  checked={row.canBeShiny}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setMonthlySchedule((prev) => {
                                      const next = [...prev.raidRotations];
                                      next[idx] = { ...next[idx], canBeShiny: checked };
                                      return { ...prev, raidRotations: next };
                                    });
                                    setMonthlyScheduleDirty(true);
                                  }}
                                />
                                ✨ {msText.colShiny}
                              </label>
                              <button
                                type="button"
                                className="se-remove-btn"
                                title={msText.deleteRowTitle}
                                onClick={() => {
                                  setMonthlySchedule((prev) => ({
                                    ...prev,
                                    raidRotations: prev.raidRotations.filter((_, j) => j !== idx),
                                  }));
                                  setMonthlyScheduleDirty(true);
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Bottom Save Action Bar */}
                  <div
                    className="admin-card"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '14px 18px',
                      borderRadius: '14px',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'var(--bg-card)',
                    }}
                  >
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {monthlyScheduleDirty ? `⚠️ ${msText.unsavedBadge}` : '✓'}
                    </div>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="admin-btn btn-secondary"
                        style={{ flex: '0 1 auto', padding: '10px 16px' }}
                        disabled={monthlyScheduleLoading}
                        onClick={fetchMonthlySchedule}
                      >
                        <RefreshCw size={14} />
                        {msText.reloadBtn}
                      </button>
                      <button
                        type="button"
                        className="admin-btn btn-primary"
                        style={{ flex: '0 1 auto', padding: '10px 20px' }}
                        disabled={monthlyScheduleSaving}
                        onClick={handleSaveMonthlySchedule}
                      >
                        <Save size={14} />
                        {monthlyScheduleSaving ? msText.savingBtn : msText.saveBtn}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ===== SUB-TABS: LIVE ROTATION JSON EDITOR (Raids / Rocket / Eggs / Research) ===== */}
          {(rotationSubTab === 'raids' || rotationSubTab === 'rocket' || rotationSubTab === 'eggs' || rotationSubTab === 'research') && (
          <div className="cache-stats-card admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Database size={18} />
                {lang === 'cs' ? `Správce živé rotace (${rotationCategory})` : `Live Rotation Editor (${rotationCategory})`}
              </h3>
            </div>

            {rotationLoading ? (
              <p className="scraper-no-data">{lang === 'cs' ? 'Načítám rotaci...' : 'Loading rotation...'}</p>
            ) : (
              <>
                <textarea
                  className="admin-textarea"
                  value={rotationJson}
                  onChange={(e) => setRotationJson(e.target.value)}
                  rows={14}
                  spellCheck={false}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'rgba(0,0,0,0.35)',
                    border: '1px solid var(--border-color)',
                    color: '#e2e8f0',
                    fontFamily: 'monospace',
                    fontSize: '0.8rem',
                    resize: 'vertical',
                  }}
                />
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="admin-btn btn-primary"
                    disabled={rotationSaving}
                    onClick={handleSaveRotationCategory}
                  >
                    <Save size={14} />
                    {rotationSaving
                      ? (lang === 'cs' ? 'Ukládám...' : 'Saving...')
                      : (lang === 'cs' ? `Uložit rotaci (${rotationCategory})` : `Save Rotation (${rotationCategory})`)}
                  </button>
                  <button
                    type="button"
                    className="admin-btn btn-secondary"
                    onClick={() => fetchRotationCategory(rotationCategory)}
                  >
                    <RefreshCw size={14} />
                    {lang === 'cs' ? 'Znovu načíst' : 'Reload'}
                  </button>
                </div>
              </>
            )}
          </div>
          )}

          {/* ===== SUB-TAB: CROWDSOURCED REPORTS APPROVAL QUEUE ===== */}
          {rotationSubTab === 'reports' && (
          <div className="cache-stats-card admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle size={18} />
                {lang === 'cs' ? 'Fronta hlášení od trenérů (Crowdsourcing)' : 'Crowdsourced Rotation Reports Queue'}
              </h3>
              <button type="button" className="admin-btn btn-secondary" style={{ flex: '0 1 auto' }} onClick={fetchRotationReports}>
                <RefreshCw size={14} />
                {lang === 'cs' ? 'Obnovit frontu' : 'Refresh Queue'}
              </button>
            </div>

            {reportsLoading ? (
              <p className="scraper-no-data">{lang === 'cs' ? 'Načítám hlášení...' : 'Loading reports...'}</p>
            ) : rotationReports.length === 0 ? (
              <p className="scraper-no-data">
                {lang === 'cs' ? 'Žádná nová hlášení ve frontě.' : 'No trainer rotation reports in queue.'}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {rotationReports.map((rep: any) => {
                  const status = rep.status || 'pending';
                  return (
                    <div
                      key={rep.id || `${rep.category}-${rep.createdAt}`}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid var(--border-color)',
                        backgroundColor: 'rgba(255,255,255,0.025)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: 'rgba(42, 117, 187, 0.18)',
                              color: '#4FC3F7',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                            }}
                          >
                            {rep.category || 'general'}
                          </span>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: status === 'approved' ? '#4ade80' : status === 'rejected' ? '#f87171' : '#facc15' }}>
                            [{status}]
                          </span>
                          {rep.trainerName && (
                            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              by <strong>{rep.trainerName}</strong>
                            </span>
                          )}
                        </div>
                        {rep.createdAt && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {new Date(rep.createdAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {rep.summary}
                      </div>
                      {rep.details && (
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                          {rep.details}
                        </div>
                      )}
                      {status === 'pending' && rep.id && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                          <button
                            type="button"
                            className="admin-btn btn-success"
                            style={{ padding: '5px 12px', fontSize: '0.78rem' }}
                            onClick={() => handleReportDecision(rep.id, 'approve')}
                          >
                            <Check size={13} /> {lang === 'cs' ? 'Schválit' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            className="admin-btn btn-danger"
                            style={{ padding: '5px 12px', fontSize: '0.78rem' }}
                            onClick={() => handleReportDecision(rep.id, 'reject')}
                          >
                            <X size={13} /> {lang === 'cs' ? 'Zamítnout' : 'Reject'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}
        </div>
        );
      })()}

      {/* ===== TAB: POGODLE STATS ===== */}
      {adminTab === 'pokedle' && (
        <AdminPokedleStatsTab token={token} lang={lang} />
      )}

      {/* ===== TAB: CACHE ===== */}
      {adminTab === 'cache' && (
        <div className="admin-cache-panel">
          <div className="cache-stats-card">
            <h3><Server size={18} />{lang === 'cs' ? 'Statistiky Cache & Cloud Storage' : 'Cache & Cloud Storage Statistics'}</h3>
            {cacheStats ? (
              <div className="cache-stats-grid">
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{lang === 'cs' ? 'Soubory v cache' : 'Cache files'}</span>
                  <span className="cache-stat-val">{cacheStats.cacheFileCount}</span>
                </div>
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{lang === 'cs' ? 'Velikost cache' : 'Cache size'}</span>
                  <span className="cache-stat-val">{cacheStats.cacheSizeKB} KB</span>
                </div>
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{lang === 'cs' ? 'Google Cloud Storage' : 'Google Cloud Storage'}</span>
                  <span className="cache-stat-val" style={{ color: cacheStats.gcsStatus?.enabled ? '#4ade80' : '#facc15' }}>
                    {cacheStats.gcsStatus?.enabled
                      ? `✅ ${cacheStats.gcsStatus.bucketName || 'GCS Active'}`
                      : (lang === 'cs' ? 'Lokální disk' : 'Local disk')}
                  </span>
                </div>
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{lang === 'cs' ? 'Uložené Friend kódy' : 'Stored Friend Codes'}</span>
                  <span className="cache-stat-val">{cacheStats.friendsCount ?? adminFriendsList.length}</span>
                </div>
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{lang === 'cs' ? 'Poslední scrape' : 'Last scraped'}</span>
                  <span className="cache-stat-val">
                    {cacheStats.scraperMeta?.lastScrapedAt
                      ? new Date(cacheStats.scraperMeta.lastScrapedAt).toLocaleString()
                      : '—'}
                  </span>
                </div>
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{lang === 'cs' ? 'Stav scraperu' : 'Scraper status'}</span>
                  <span className={`scraper-running-badge ${cacheStats.isScraperRunning ? 'running' : 'idle'}`}>
                    {cacheStats.isScraperRunning ? '🔄 Running' : '✅ Idle'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="scraper-no-data">{lang === 'cs' ? 'Načítám...' : 'Loading...'}</p>
            )}
            <button className="admin-btn btn-secondary" onClick={fetchCacheStats}>
              <RefreshCw size={14} />{lang === 'cs' ? 'Obnovit' : 'Refresh'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
