'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Check, Search, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import type { Language } from '../data/translations';
import {
  SPECIAL_FORM_CATEGORY_LABELS,
  getSpecialFormsByDexId,
  loadSpecialFormsChecklist,
  resolveSpecialFormVerifiedSpriteUrl,
  toggleSpecialFormChecklist,
  type SpecialFormChecklistMap,
} from '../data/specialFormsCatalog';
import { getCustomCostumeOverrides } from '../utils/imageResolver';
import { hydrateArtworkOverrides, useArtworkOverridesVersion } from '../utils/costumeOverridesLoader';
import { PokemonCostumeArtwork } from './PokemonCostumeArtwork';
import './PokedexSpecialFormsSection.css';

interface PokedexSpecialFormsSectionProps {
  dexId: number;
  speciesEn: string;
  lang: Language;
  isShinyPreview: boolean;
}

const INITIAL_VISIBLE = 12;

const LABELS: Record<
  Language,
  {
    title: string;
    subtitle: string;
    openCatalog: string;
    searchPlaceholder: string;
    ownedCount: string;
    have: string;
    shiny: string;
    evolvable: string;
    showAll: string;
    showLess: string;
  }
> = {
  cs: {
    title: 'Event kostýmy & speciální formy',
    subtitle: 'Kompletní přehled eventových a sběratelských variant tohoto Pokémona s uložením sbírky.',
    openCatalog: 'Celý katalog (360+)',
    searchPlaceholder: 'Filtrovat kostýmy nebo eventy...',
    ownedCount: 'Ve sbírce',
    have: 'Mám',
    shiny: 'Shiny',
    evolvable: 'Lze vyvinout',
    showAll: 'Zobrazit vše',
    showLess: 'Sbalit seznam',
  },
  en: {
    title: 'Event Costumes & Special Forms',
    subtitle: 'Complete collector checklist of event costumes and special forms for this Pokémon.',
    openCatalog: 'Full Catalog (360+)',
    searchPlaceholder: 'Filter costumes or debut events...',
    ownedCount: 'Collected',
    have: 'Have',
    shiny: 'Shiny',
    evolvable: 'Evolvable',
    showAll: 'Show all',
    showLess: 'Show less',
  },
  ja: {
    title: 'イベント衣装＆特別フォルム',
    subtitle: 'このポケモンのイベント衣装や特別フォルムのコレクション管理リスト。',
    openCatalog: '全カタログ（360種+）',
    searchPlaceholder: '衣装名・イベント名で絞り込み...',
    ownedCount: '所持数',
    have: '所持',
    shiny: '色違い',
    evolvable: '進化可能',
    showAll: 'すべて表示',
    showLess: '折りたたむ',
  },
  ru: {
    title: 'Ивент-костюмы и особые формы',
    subtitle: 'Полный список костюмов и коллекционных форм этого покемона с чек-листом.',
    openCatalog: 'Весь каталог (360+)',
    searchPlaceholder: 'Фильтр по костюму или ивенту...',
    ownedCount: 'В коллекции',
    have: 'Есть',
    shiny: 'Шайни',
    evolvable: 'Эволюц.',
    showAll: 'Показать все',
    showLess: 'Свернуть',
  },
};

export const PokedexSpecialFormsSection: React.FC<PokedexSpecialFormsSectionProps> = ({
  dexId,
  speciesEn,
  lang,
  isShinyPreview,
}) => {
  const t = LABELS[lang] || LABELS.en;
  const overridesVersion = useArtworkOverridesVersion();
  const [checklist, setChecklist] = useState<SpecialFormChecklistMap>({});
  const [filterText, setFilterText] = useState('');
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setChecklist(loadSpecialFormsChecklist());
    hydrateArtworkOverrides();
  }, [dexId]);

  const forms = useMemo(() => {
    const runtimeOverrides = getCustomCostumeOverrides();
    return getSpecialFormsByDexId(dexId, runtimeOverrides);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dexId, overridesVersion]);

  const filteredForms = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return forms;
    return forms.filter(
      (f) =>
        f.label.en.toLowerCase().includes(q) ||
        (f.label[lang] || '').toLowerCase().includes(q) ||
        f.debutEvent.toLowerCase().includes(q) ||
        String(f.debutYear).includes(q)
    );
  }, [forms, filterText, lang]);

  const ownedCount = useMemo(
    () => forms.filter((f) => checklist[f.id]?.normal).length,
    [forms, checklist]
  );

  if (forms.length === 0) return null;

  const visibleForms =
    expanded || filterText.trim().length > 0
      ? filteredForms
      : filteredForms.slice(0, INITIAL_VISIBLE);

  const handleToggle = (id: string, kind: 'normal' | 'shiny') => {
    setChecklist((prev) => toggleSpecialFormChecklist(prev, id, kind));
  };

  return (
    <section
      className="pokedex-detail-card psf-section-card"
      aria-label={t.title}
    >
      <div className="psf-header">
        <div>
          <h2 className="pokedex-detail-card-title psf-title">
            <Sparkles size={18} style={{ color: 'var(--pkm-yellow, #FFCB05)' }} />
            <span>
              {t.title} ({forms.length})
            </span>
          </h2>
          <p className="psf-subtitle">{t.subtitle}</p>
        </div>
        <div className="psf-header-right">
          <span className="psf-owned-pill">
            {t.ownedCount}: <strong>{ownedCount}/{forms.length}</strong>
          </span>
          <Link
            href={`/${lang}/guides/event-costume-pokemon-catalog`}
            className="psf-catalog-link"
          >
            <span>{t.openCatalog}</span>
            <ExternalLink size={13} />
          </Link>
        </div>
      </div>

      {forms.length > 8 && (
        <div className="psf-search-wrap">
          <Search size={15} className="psf-search-icon" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
          />
        </div>
      )}

      <div className="psf-grid">
        {visibleForms.map((entry) => {
          const rec = checklist[entry.id] || {};
          const verifiedUrl = resolveSpecialFormVerifiedSpriteUrl(
            entry,
            isShinyPreview && entry.canBeShiny
          );
          const formName = entry.label[lang] || entry.label.en;
          return (
            <div
              key={entry.id}
              className={`psf-card ${rec.normal ? 'is-owned' : ''} ${
                rec.shiny ? 'is-shiny-owned' : ''
              }`}
            >
              <div className="psf-card-top">
                <span className="psf-year">{entry.debutYear}</span>
                <span className="psf-cat">
                  {SPECIAL_FORM_CATEGORY_LABELS[entry.category][lang] ||
                    SPECIAL_FORM_CATEGORY_LABELS[entry.category].en}
                </span>
              </div>

              <div className="psf-sprite-box">
                <PokemonCostumeArtwork
                  name={`${speciesEn} (${entry.label.en})`}
                  dexId={dexId}
                  costumeSlug={entry.costumeSlug}
                  costumeLabel={entry.label.en}
                  isCostume={true}
                  isShiny={isShinyPreview && entry.canBeShiny}
                  verifiedOverrideUrl={verifiedUrl}
                  size="md"
                  theme="web"
                  lang={lang}
                  width={64}
                  height={64}
                />
              </div>

              <div className="psf-card-label" title={formName}>
                {formName}
              </div>
              <div className="psf-card-event" title={entry.debutEvent}>
                {entry.debutEvent}
              </div>

              {entry.canEvolve && (
                <span className="psf-evolve-pill">↗ {t.evolvable}</span>
              )}

              <div className="psf-actions">
                <button
                  type="button"
                  className={`psf-btn ${rec.normal ? 'active' : ''}`}
                  onClick={() => handleToggle(entry.id, 'normal')}
                  aria-pressed={Boolean(rec.normal)}
                >
                  <Check size={12} />
                  <span>{t.have}</span>
                </button>
                {entry.canBeShiny && (
                  <button
                    type="button"
                    className={`psf-btn shiny ${rec.shiny ? 'active' : ''}`}
                    onClick={() => handleToggle(entry.id, 'shiny')}
                    aria-pressed={Boolean(rec.shiny)}
                  >
                    <Sparkles size={12} />
                    <span>{t.shiny}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filteredForms.length > INITIAL_VISIBLE && filterText.trim().length === 0 && (
        <div className="psf-expand-row">
          <button
            type="button"
            className="psf-expand-btn"
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? (
              <>
                <ChevronUp size={15} />
                <span>{t.showLess}</span>
              </>
            ) : (
              <>
                <ChevronDown size={15} />
                <span>
                  {t.showAll} ({filteredForms.length})
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
};
