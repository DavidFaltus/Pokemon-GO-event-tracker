import React, { useState, useEffect, useRef } from 'react';
import { Pencil, Eye, RotateCcw, Camera, Upload, Search, Link, X, Sparkles } from 'lucide-react';
import { getPokemonIconUrl } from '../utils/imageResolver';
import { Language } from '../data/translations';
import { THEMATIC_BACKGROUNDS } from '../utils/thematicBackgroundResolver';
import './InfographicEditable.css';

const EDIT_LABELS: Record<
  Language,
  {
    edit: string;
    preview: string;
    editModeTitle: string;
    previewModeTitle: string;
    background: string;
    changeBackgroundTitle: string;
    reset: string;
    resetTitle: string;
    editImage: string;
    searchTab: string;
    urlTab: string;
    uploadTab: string;
    pokemonPlaceholder: string;
    shiny: string;
    cancel: string;
    apply: string;
    selectBgTitle: string;
    autoDetect: string;
    pureDark: string;
    seasonalBgs: string;
    customUrlLabel: string;
    customUrlPlaceholder: string;
    useUrl: string;
    invalidUrl: string;
  }
> = {
  cs: {
    edit: 'Upravit',
    preview: 'Náhled',
    editModeTitle: 'Režim úprav',
    previewModeTitle: 'Režim náhledu',
    background: 'Pozadí',
    changeBackgroundTitle: 'Změnit pozadí',
    reset: 'Reset',
    resetTitle: 'Obnovit všechny změny',
    editImage: 'Upravit obrázek',
    searchTab: 'Hledat',
    urlTab: 'URL',
    uploadTab: 'Nahrát',
    pokemonPlaceholder: 'Název Pokémona (např. pikachu)',
    shiny: 'Shiny',
    cancel: 'Zrušit',
    apply: 'Použít',
    selectBgTitle: 'Vybrat pozadí infografiky',
    autoDetect: '🔄 Automaticky',
    pureDark: '⬛ Čistý tmavý gradient',
    seasonalBgs: 'Sezónní a tématická pozadí:',
    customUrlLabel: 'Vlastní URL obrázku:',
    customUrlPlaceholder: 'https://... nebo /backgrounds/...',
    useUrl: 'Použít',
    invalidUrl: 'Povoleny jsou pouze bezpečné https://, / nebo obrázkové data: URL.',
  },
  en: {
    edit: 'Edit',
    preview: 'Preview',
    editModeTitle: 'Edit Mode',
    previewModeTitle: 'Preview Mode',
    background: 'Background',
    changeBackgroundTitle: 'Change Background',
    reset: 'Reset',
    resetTitle: 'Reset all changes',
    editImage: 'Edit Image',
    searchTab: 'Search',
    urlTab: 'URL',
    uploadTab: 'Upload',
    pokemonPlaceholder: 'Pokémon name (e.g. pikachu)',
    shiny: 'Shiny',
    cancel: 'Cancel',
    apply: 'Apply',
    selectBgTitle: 'Select Infographic Background',
    autoDetect: '🔄 Auto-detect',
    pureDark: '⬛ Pure Dark Gradient',
    seasonalBgs: 'Season & Event Backgrounds:',
    customUrlLabel: 'Custom Image URL:',
    customUrlPlaceholder: 'https://... or /backgrounds/...',
    useUrl: 'Apply',
    invalidUrl: 'Only safe https://, relative /, or image data: URLs are allowed.',
  },
  ja: {
    edit: '編集',
    preview: 'プレビュー',
    editModeTitle: '編集モード',
    previewModeTitle: 'プレビューモード',
    background: '背景',
    changeBackgroundTitle: '背景を変更',
    reset: 'リセット',
    resetTitle: 'すべての変更をリセット',
    editImage: '画像を編集',
    searchTab: '検索',
    urlTab: 'URL',
    uploadTab: 'アップロード',
    pokemonPlaceholder: 'ポケモン名（例: pikachu）',
    shiny: '色違い',
    cancel: 'キャンセル',
    apply: '適用',
    selectBgTitle: 'インフォグラフィックの背景を選択',
    autoDetect: '🔄 自動検出',
    pureDark: '⬛ ダークグラデーションのみ',
    seasonalBgs: 'シーズン＆テーマ背景:',
    customUrlLabel: 'カスタム画像URL:',
    customUrlPlaceholder: 'https://... または /backgrounds/...',
    useUrl: '適用',
    invalidUrl: '安全な https://、相対パス /、または画像 data: URL のみ許可されています。',
  },
  ru: {
    edit: 'Править',
    preview: 'Просмотр',
    editModeTitle: 'Режим редактирования',
    previewModeTitle: 'Режим просмотра',
    background: 'Фон',
    changeBackgroundTitle: 'Изменить фон',
    reset: 'Сброс',
    resetTitle: 'Сбросить все изменения',
    editImage: 'Изменить изображение',
    searchTab: 'Поиск',
    urlTab: 'URL',
    uploadTab: 'Загрузить',
    pokemonPlaceholder: 'Имя покемона (напр. pikachu)',
    shiny: 'Shiny',
    cancel: 'Отмена',
    apply: 'Применить',
    selectBgTitle: 'Выбор фона инфографики',
    autoDetect: '🔄 Автовыбор',
    pureDark: '⬛ Чистый тёмный градиент',
    seasonalBgs: 'Сезонные и тематические фоны:',
    customUrlLabel: 'Свой URL изображения:',
    customUrlPlaceholder: 'https://... или /backgrounds/...',
    useUrl: 'Применить',
    invalidUrl: 'Разрешены только безопасные https://, относительные / или data:image/ URL.',
  },
};

function sanitizeImageInputUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('\\')) {
    return null;
  }
  if (trimmed.startsWith('/')) return trimmed;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export const EditableText = ({
  value,
  onChange,
  isEditing,
  className = '',
  style = {},
  as: Component = 'span',
  multiline = false,
}: {
  value: string;
  onChange: (v: string) => void;
  isEditing: boolean;
  className?: string;
  style?: React.CSSProperties;
  as?: any;
  multiline?: boolean;
}) => {
  const [isInputting, setIsInputting] = useState(false);
  const [tempValue, setTempValue] = useState(value);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    setTempValue(value);
  }, [value]);

  useEffect(() => {
    if (isInputting && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isInputting]);

  const handleBlur = () => {
    setIsInputting(false);
    if (tempValue !== value) {
      onChange(tempValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !multiline) {
      handleBlur();
    }
    if (e.key === 'Escape') {
      setIsInputting(false);
      setTempValue(value);
    }
  };

  if (!isEditing) {
    return <Component className={className} style={style}>{value}</Component>;
  }

  if (isInputting) {
    if (multiline) {
      return (
        <textarea
          ref={inputRef}
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className={`editable-text-input ${className}`}
          style={style}
        />
      );
    }
    return (
      <input
        ref={inputRef}
        type="text"
        value={tempValue}
        onChange={(e) => setTempValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`editable-text-input ${className}`}
        style={style}
      />
    );
  }

  return (
    <Component 
      className={`editable-text editing ${className}`} 
      style={style}
      onClick={() => setIsInputting(true)}
    >
      {value}
      <Pencil className="editable-text-icon" size={14} />
    </Component>
  );
};

export const PokemonImagePicker = ({
  isOpen,
  onClose,
  onSelect,
  currentUrl,
  initialPokemonName = '',
  lang = 'en',
}: {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  currentUrl: string;
  initialPokemonName?: string;
  lang?: Language;
}) => {
  const [tab, setTab] = useState<'search' | 'url' | 'upload'>('search');
  const [searchName, setSearchName] = useState(initialPokemonName);
  const [isShiny, setIsShiny] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState(currentUrl);
  const t = EDIT_LABELS[lang] || EDIT_LABELS.en;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (tab === 'search') {
      setUrlError(null);
      if (searchName) {
        setPreviewUrl(getPokemonIconUrl(searchName, isShiny));
      }
    } else if (tab === 'url') {
      if (!customUrl.trim()) {
        setUrlError(null);
        setPreviewUrl(currentUrl);
      } else {
        const safe = sanitizeImageInputUrl(customUrl);
        if (safe) {
          setUrlError(null);
          setPreviewUrl(safe);
        } else {
          setUrlError(t.invalidUrl);
        }
      }
    }
  }, [tab, searchName, isShiny, customUrl, currentUrl, t.invalidUrl]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setUrlError(null);
          setPreviewUrl(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  if (!isOpen) return null;

  const handleApply = () => {
    const safe = sanitizeImageInputUrl(previewUrl);
    if (!safe) {
      setUrlError(t.invalidUrl);
      return;
    }
    onSelect(safe);
  };

  return (
    <div className="pokemon-picker-modal" onClick={onClose}>
      <div className="pokemon-picker-content" onClick={(e) => e.stopPropagation()}>
        <div className="pokemon-picker-header">
          <h3>{t.editImage}</h3>
          <button type="button" onClick={onClose} className="close-btn" aria-label={t.cancel}>
            <X size={20} />
          </button>
        </div>
        
        <div className="pokemon-picker-tabs">
          <button type="button" className={tab === 'search' ? 'active' : ''} onClick={() => setTab('search')}><Search size={16}/> {t.searchTab}</button>
          <button type="button" className={tab === 'url' ? 'active' : ''} onClick={() => setTab('url')}><Link size={16}/> {t.urlTab}</button>
          <button type="button" className={tab === 'upload' ? 'active' : ''} onClick={() => setTab('upload')}><Upload size={16}/> {t.uploadTab}</button>
        </div>

        <div className="pokemon-picker-body">
          <div className="pokemon-picker-preview">
            <img src={previewUrl} alt="Preview" onError={(e) => { (e.target as HTMLImageElement).src = currentUrl; }} />
          </div>

          <div className="pokemon-picker-controls">
            {tab === 'search' && (
              <>
                <input 
                  type="text" 
                  value={searchName} 
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder={t.pokemonPlaceholder}
                  className="pokemon-picker-search-input"
                />
                <label className="pokemon-picker-shiny-toggle">
                  <input type="checkbox" checked={isShiny} onChange={(e) => setIsShiny(e.target.checked)} />
                  <Sparkles size={16} /> {t.shiny}
                </label>
              </>
            )}
            
            {tab === 'url' && (
              <>
                <input 
                  type="text" 
                  value={customUrl} 
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="https://..."
                  className="pokemon-picker-search-input"
                />
                {urlError && <div className="pokemon-picker-error">{urlError}</div>}
              </>
            )}

            {tab === 'upload' && (
              <input 
                type="file" 
                accept="image/*"
                onChange={handleFileUpload}
                className="pokemon-picker-file-input"
              />
            )}
          </div>
        </div>

        <div className="pokemon-picker-footer">
          <button type="button" className="btn-cancel" onClick={onClose}>{t.cancel}</button>
          <button type="button" className="btn-apply" onClick={handleApply} disabled={Boolean(urlError)}>
            {t.apply}
          </button>
        </div>
      </div>
    </div>
  );
};

export const EditableImage = ({
  src,
  alt,
  onChange,
  isEditing,
  className = '',
  style = {},
  onError,
  pokemonName,
  lang = 'en',
}: {
  src: string;
  alt: string;
  onChange: (v: string) => void;
  isEditing: boolean;
  className?: string;
  style?: React.CSSProperties;
  onError?: React.ReactEventHandler<HTMLImageElement>;
  pokemonName?: string;
  lang?: Language;
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!isEditing) {
    return <img src={src} alt={alt} className={className} style={style} onError={onError} />;
  }

  return (
    <>
      <div className={`editable-image-wrapper ${className}`} style={style}>
        <img src={src} alt={alt} style={{ width: '100%', height: '100%', objectFit: style.objectFit || 'contain' }} onError={onError} />
        <div className="editable-image-overlay" onClick={() => setIsModalOpen(true)}>
          <Camera size={24} />
        </div>
      </div>
      {isModalOpen && (
        <PokemonImagePicker
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSelect={(url) => {
            onChange(url);
            setIsModalOpen(false);
          }}
          currentUrl={src}
          initialPokemonName={pokemonName}
          lang={lang}
        />
      )}
    </>
  );
};

export const BackgroundPickerModal = ({
  isOpen,
  onClose,
  onSelect,
  currentUrl,
  lang = 'en',
}: {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string | undefined) => void;
  currentUrl?: string;
  lang?: Language;
}) => {
  const [customUrl, setCustomUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const t = EDIT_LABELS[lang] || EDIT_LABELS.en;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);
  
  if (!isOpen) return null;

  const handleApplyCustomUrl = () => {
    const safe = sanitizeImageInputUrl(customUrl);
    if (!safe) {
      setUrlError(t.invalidUrl);
      return;
    }
    setUrlError(null);
    onSelect(safe);
    onClose();
  };

  return (
    <div className="pokemon-picker-modal" onClick={onClose}>
      <div className="pokemon-picker-content bg-picker-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="pokemon-picker-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} color="#38bdf8" />
            <h3 style={{ margin: 0 }}>{t.selectBgTitle}</h3>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label={t.cancel}>
            <X size={18} />
          </button>
        </div>

        <div className="pokemon-picker-body">
          <div className="bg-picker-mode-tabs">
            <button
              type="button"
              className={`bg-picker-mode-btn ${!currentUrl ? 'active' : ''}`}
              onClick={() => { onSelect(undefined); onClose(); }}
            >
              {t.autoDetect}
            </button>
            <button
              type="button"
              className={`bg-picker-mode-btn ${currentUrl === 'none' ? 'active' : ''}`}
              onClick={() => { onSelect('none'); onClose(); }}
            >
              {t.pureDark}
            </button>
          </div>

          <div className="bg-picker-section-label">
            {t.seasonalBgs}
          </div>

          <div className="bg-picker-grid">
            {THEMATIC_BACKGROUNDS.map((bg) => {
              const isSelected = currentUrl === bg.url;
              return (
                <button
                  type="button"
                  key={bg.id}
                  onClick={() => { onSelect(bg.url); onClose(); }}
                  className={`bg-picker-card ${isSelected ? 'selected' : ''}`}
                  title={bg.name}
                >
                  <img
                    src={bg.url}
                    alt={bg.name}
                    className="bg-picker-card-img"
                    loading="lazy"
                  />
                  <div className="bg-picker-card-label">
                    {bg.name}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-picker-custom-row">
            <div className="bg-picker-section-label">
              {t.customUrlLabel}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder={t.customUrlPlaceholder}
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setUrlError(null);
                }}
                className="pokemon-picker-search-input"
              />
              <button
                type="button"
                className="btn-apply"
                onClick={handleApplyCustomUrl}
                disabled={!customUrl.trim()}
                style={{ padding: '6px 14px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
              >
                {t.useUrl}
              </button>
            </div>
            {urlError && <div className="pokemon-picker-error">{urlError}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};

export const EditToolbar = ({
  isEditing,
  onToggleEdit,
  hasOverrides,
  onReset,
  lang,
  currentBackground,
  onSelectBackground
}: {
  isEditing: boolean;
  onToggleEdit: () => void;
  hasOverrides: boolean;
  onReset: () => void;
  lang: Language;
  currentBackground?: string;
  onSelectBackground?: (bg: string | undefined) => void;
}) => {
  const [isBgModalOpen, setIsBgModalOpen] = useState(false);
  const t = EDIT_LABELS[lang] || EDIT_LABELS.en;

  return (
    <>
      <div className="edit-toolbar">
        <button 
          type="button"
          className={`edit-toolbar-btn ${isEditing ? 'active' : ''}`}
          onClick={onToggleEdit}
          title={isEditing ? t.previewModeTitle : t.editModeTitle}
        >
          {isEditing ? <Eye size={16} /> : <Pencil size={16} />}
          <span>{isEditing ? t.preview : t.edit}</span>
        </button>

        {isEditing && onSelectBackground && (
          <button
            type="button"
            className="edit-toolbar-btn bg-picker-btn"
            onClick={() => setIsBgModalOpen(true)}
            title={t.changeBackgroundTitle}
          >
            <Sparkles size={15} />
            <span>{t.background}</span>
          </button>
        )}
        
        {hasOverrides && (
          <button 
            type="button"
            className="edit-toolbar-btn reset-btn"
            onClick={onReset}
            title={t.resetTitle}
          >
            <RotateCcw size={16} />
            <span>{t.reset}</span>
          </button>
        )}
      </div>

      {isBgModalOpen && onSelectBackground && (
        <BackgroundPickerModal
          isOpen={isBgModalOpen}
          onClose={() => setIsBgModalOpen(false)}
          onSelect={onSelectBackground}
          currentUrl={currentBackground}
          lang={lang}
        />
      )}
    </>
  );
};
