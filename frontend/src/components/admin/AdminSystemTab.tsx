'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Server,
  RefreshCw,
  Upload,
  Download,
  FileJson,
  FileText,
  Sparkles,
  Plus,
  Trash2,
  X,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../../config';
import type { Language } from '../../data/translations';
import type { EventData } from '../EventCard';
import {
  getPokemonIconUrl,
  setPokemonIconOverrides,
  setCustomCostumeOverrides,
  type CustomCostumeEntry,
} from '../../utils/imageResolver';
import { normalizeCostumeSlug } from '../../utils/costumeVisualResolver';
import { safeStorage } from '../../utils/safeStorage';
import { sanitizeHref } from '../../utils/safeUrl';

export type SystemSubTab = 'health' | 'import' | 'icons';

interface AdminSystemTabProps {
  token: string;
  lang: Language;
  activeSubTab: SystemSubTab;
  onSubTabChange: (tab: SystemSubTab) => void;
  scrapedEvents: EventData[];
  scraperStatus: any;
  scraperRunning: boolean;
  cacheStats: any;
  onRefreshScraperStatus: () => void;
  onRefreshCacheStats: () => void;
  onTriggerScraper: (force?: boolean) => void;
  onEventsChanged: () => void;
  initialEditPokemonName?: string;
  onClearInitialEditPokemonName?: () => void;
  scraperError?: string;
  scraperSuccessMsg?: string;
}

const SYSTEM_I18N: Record<Language, {
  subHealth: string;
  subImport: string;
  subIcons: string;
  scraperTitle: string;
  lastScraped: string;
  nextScrape: string;
  totalEvents: string;
  statusLabel: string;
  runScraper: string;
  starting: string;
  forceRescrape: string;
  refreshBtn: string;
  loading: string;
  cacheTitle: string;
  cacheDesc: string;
  cacheFiles: string;
  cacheSize: string;
  gcsLabel: string;
  localDisk: string;
  importTitle: string;
  importDesc: string;
  dropHint: string;
  dropSub: string;
  removeFile: string;
  importModeLabel: string;
  mergeMode: string;
  replaceMode: string;
  executeImport: string;
  importing: string;
  added: string;
  updated: string;
  skipped: string;
  totalDb: string;
  exportTitle: string;
  exportDesc: string;
  exportJson: string;
  exportTxt: string;
  iconsTitle: string;
  iconsDesc: string;
  addEditIcon: string;
  pokeNameLabel: string;
  iconUrlLabel: string;
  uploadPhoto: string;
  saveIcon: string;
  activeIcons: string;
  searchIcons: string;
  noIcons: string;
  costumesTitle: string;
  costumesDesc: string;
  costumeLabel: string;
  debutEvent: string;
  normalImage: string;
  shinyImage: string;
  uploadBtn: string;
  saveCostume: string;
  activeCostumes: string;
  noCostumes: string;
}> = {
  cs: {
    subHealth: 'Scraper & Stav systému',
    subImport: 'Import & Export dat',
    subIcons: 'Ikony & Kostýmy',
    scraperTitle: 'Stav Scraperu & Ovládání',
    lastScraped: 'Poslední scrape',
    nextScrape: 'Příští scrape',
    totalEvents: 'Celkem událostí',
    statusLabel: 'Stav',
    runScraper: 'Spustit Scraper nyní',
    starting: 'Spouštím...',
    forceRescrape: 'Vynutit nový start',
    refreshBtn: 'Obnovit',
    loading: 'Načítám...',
    cacheTitle: 'Cache & Cloud Storage',
    cacheDesc: 'Stav lokální keše a trvalého úložiště Google Cloud Storage.',
    cacheFiles: 'Soubory v cache',
    cacheSize: 'Velikost cache',
    gcsLabel: 'Google Cloud Storage',
    localDisk: 'Lokální disk',
    importTitle: 'Import JSON událostí',
    importDesc: 'Nahrajte JSON soubor se scraped daty (pole eventů nebo objekt s klíčem "events"). Každý event musí mít eventID a name.',
    dropHint: 'Přetáhněte soubor nebo klikněte',
    dropSub: '.json nebo .txt soubor',
    removeFile: 'Odebrat',
    importModeLabel: 'Režim importu:',
    mergeMode: 'Sloučit (zachovat existující)',
    replaceMode: 'Přepsat (aktualizovat existující)',
    executeImport: 'Spustit Import',
    importing: 'Importuji...',
    added: 'Přidáno',
    updated: 'Aktualizováno',
    skipped: 'Přeskočeno',
    totalDb: 'Celkem v DB',
    exportTitle: 'Export databáze událostí',
    exportDesc: 'Stáhněte si kompletní databázi scrapovaných událostí ve formátu JSON nebo strukturovaný text (.txt).',
    exportJson: 'Export Vše (JSON)',
    exportTxt: 'Export Vše (TXT)',
    iconsTitle: 'Globální správa ikon Pokémonů',
    iconsDesc: 'Změňte ikonu nebo sprite jakéhokoliv Pokémona v celé aplikaci (raidy, spawny, vejce, žebříčky).',
    addEditIcon: 'Přidat / Upravit ikonu Pokémona',
    pokeNameLabel: 'Název Pokémona:',
    iconUrlLabel: 'URL vlastního obrázku / spritu:',
    uploadPhoto: 'Nahrát z PC/Mobilu',
    saveIcon: 'Uložit ikonu Pokémona',
    activeIcons: 'Aktivní vlastní ikony Pokémonů',
    searchIcons: 'Hledat v ikonách...',
    noIcons: 'Zatím nebyly nastaveny žádné vlastní ikony Pokémonů.',
    costumesTitle: 'Registr vlastních kostýmů Pokémonů',
    costumesDesc: 'Nahrajte vlastní obrázek pro kostýmového Pokémona (např. 185:holiday-attire) pro Pokédex a infografiky.',
    costumeLabel: 'Popisek kostýmu:',
    debutEvent: 'Debut event (volitelné):',
    normalImage: 'Normální obrázek (URL nebo soubor):',
    shinyImage: 'Shiny obrázek (volitelné):',
    uploadBtn: 'Nahrát',
    saveCostume: 'Uložit kostým Pokémona',
    activeCostumes: 'Uložené vlastní kostýmy',
    noCostumes: 'Zatím žádné vlastní fotky kostýmů — aktivní jsou SVG překryvy a PokéAPI kostýmy.',
  },
  en: {
    subHealth: 'Scraper & System Health',
    subImport: 'Import & Export Data',
    subIcons: 'Icons & Costumes',
    scraperTitle: 'Scraper Status & Controls',
    lastScraped: 'Last scraped',
    nextScrape: 'Next scrape',
    totalEvents: 'Total events',
    statusLabel: 'Status',
    runScraper: 'Run Scraper Now',
    starting: 'Starting...',
    forceRescrape: 'Force Re-scrape',
    refreshBtn: 'Refresh',
    loading: 'Loading...',
    cacheTitle: 'Cache & Cloud Storage',
    cacheDesc: 'Local cache footprint and Google Cloud Storage persistence status.',
    cacheFiles: 'Cache files',
    cacheSize: 'Cache size',
    gcsLabel: 'Google Cloud Storage',
    localDisk: 'Local disk',
    importTitle: 'Import Event JSON',
    importDesc: 'Upload a JSON file with event data (array of events or object with "events" key). Each event requires eventID and name.',
    dropHint: 'Drag & Drop or Click',
    dropSub: '.json or .txt file',
    removeFile: 'Remove',
    importModeLabel: 'Import mode:',
    mergeMode: 'Merge (keep existing)',
    replaceMode: 'Replace (update existing)',
    executeImport: 'Execute Import',
    importing: 'Importing...',
    added: 'Added',
    updated: 'Updated',
    skipped: 'Skipped',
    totalDb: 'Total in DB',
    exportTitle: 'Export Event Database',
    exportDesc: 'Download the full scraped events database as JSON or structured text (.txt).',
    exportJson: 'Export All (JSON)',
    exportTxt: 'Export All (TXT)',
    iconsTitle: 'Global Pokémon Icons Manager',
    iconsDesc: 'Override the icon or sprite for any Pokémon globally across raids, spawns, eggs, and rankings.',
    addEditIcon: 'Add / Edit Pokémon Icon',
    pokeNameLabel: 'Pokémon Name:',
    iconUrlLabel: 'Custom Image / Sprite URL:',
    uploadPhoto: 'Upload from PC/Mobile',
    saveIcon: 'Save Pokémon Icon',
    activeIcons: 'Active Custom Pokémon Icons',
    searchIcons: 'Search icons...',
    noIcons: 'No custom Pokémon icon overrides set yet.',
    costumesTitle: 'Costume Pokémon Photo Registry',
    costumesDesc: 'Upload custom artwork for costume Pokémon (e.g. 185:holiday-attire) for Pokédex and infographics.',
    costumeLabel: 'Costume Label:',
    debutEvent: 'Debut Event (optional):',
    normalImage: 'Normal Image (URL or Upload):',
    shinyImage: 'Shiny Image (optional):',
    uploadBtn: 'Upload',
    saveCostume: 'Save Costume Photo',
    activeCostumes: 'Active Custom Costume Photos',
    noCostumes: 'No custom costume photos uploaded yet — clean-room SVG overlays and PokeAPI costumes are active.',
  },
  ja: {
    subHealth: 'スクレイパー＆システム状態',
    subImport: 'データ入出力',
    subIcons: 'アイコン＆コスチューム',
    scraperTitle: 'スクレイパー状態と操作',
    lastScraped: '最終取得',
    nextScrape: '次回予定',
    totalEvents: 'イベント総数',
    statusLabel: 'ステータス',
    runScraper: '今すぐスクレイプ実行',
    starting: '実行中...',
    forceRescrape: '強制再取得',
    refreshBtn: '更新',
    loading: '読み込み中...',
    cacheTitle: 'キャッシュ＆クラウドストレージ',
    cacheDesc: 'ローカルキャッシュ容量と Google Cloud Storage の接続状態です。',
    cacheFiles: 'キャッシュファイル数',
    cacheSize: 'キャッシュサイズ',
    gcsLabel: 'Google Cloud Storage',
    localDisk: 'ローカルディスク',
    importTitle: 'イベントJSONインポート',
    importDesc: 'イベント配列または "events" キーを含む JSON ファイルをアップロードします。',
    dropHint: 'ドラッグ＆ドロップまたはクリック',
    dropSub: '.json または .txt ファイル',
    removeFile: '削除',
    importModeLabel: 'インポートモード:',
    mergeMode: 'マージ（既存を保持）',
    replaceMode: '上書き（既存を更新）',
    executeImport: 'インポート実行',
    importing: 'インポート中...',
    added: '追加',
    updated: '更新',
    skipped: 'スキップ',
    totalDb: 'DB合計',
    exportTitle: 'イベントデータ出力',
    exportDesc: '取得済みイベントを JSON またはテキスト (.txt) としてダウンロードします。',
    exportJson: '全件エクスポート (JSON)',
    exportTxt: '全件エクスポート (TXT)',
    iconsTitle: 'ポケモンアイコン管理',
    iconsDesc: 'アプリ全体で使用されるポケモン画像・スプライトを上書き管理します。',
    addEditIcon: 'ポケモンアイコンを追加 / 編集',
    pokeNameLabel: 'ポケモン名:',
    iconUrlLabel: 'カスタム画像 / スプライトURL:',
    uploadPhoto: 'ファイルからアップロード',
    saveIcon: 'アイコンを保存',
    activeIcons: '設定済みカスタムアイコン',
    searchIcons: 'アイコンを検索...',
    noIcons: 'カスタムアイコンはまだ設定されていません。',
    costumesTitle: 'コスチュームポケモン画像登録',
    costumesDesc: '図鑑やインフォグラフィック用のコスチューム画像を登録します（例: 185:holiday-attire）。',
    costumeLabel: 'コスチューム名:',
    debutEvent: '初登場イベント（任意）:',
    normalImage: '通常画像（URLまたはアップロード）:',
    shinyImage: '色違い画像（任意）:',
    uploadBtn: 'アップロード',
    saveCostume: 'コスチュームを保存',
    activeCostumes: '登録済みコスチューム画像',
    noCostumes: 'カスタムコスチューム画像はまだありません。',
  },
  ru: {
    subHealth: 'Скрапер и система',
    subImport: 'Импорт и экспорт',
    subIcons: 'Иконки и костюмы',
    scraperTitle: 'Состояние скрапера',
    lastScraped: 'Последний сбор',
    nextScrape: 'Следующий сбор',
    totalEvents: 'Всего событий',
    statusLabel: 'Статус',
    runScraper: 'Запустить скрапер сейчас',
    starting: 'Запуск...',
    forceRescrape: 'Принудительный перезапуск',
    refreshBtn: 'Обновить',
    loading: 'Загрузка...',
    cacheTitle: 'Кэш и облачное хранилище',
    cacheDesc: 'Состояние локального кэша и постоянного хранилища Google Cloud Storage.',
    cacheFiles: 'Файлов в кэше',
    cacheSize: 'Размер кэша',
    gcsLabel: 'Google Cloud Storage',
    localDisk: 'Локальный диск',
    importTitle: 'Импорт событий (JSON)',
    importDesc: 'Загрузите JSON-файл с массивом событий или ключом "events" (нужны eventID и name).',
    dropHint: 'Перетащите файл или нажмите',
    dropSub: 'файл .json или .txt',
    removeFile: 'Убрать',
    importModeLabel: 'Режим импорта:',
    mergeMode: 'Объединить (сохранить текущие)',
    replaceMode: 'Перезаписать (обновить текущие)',
    executeImport: 'Выполнить импорт',
    importing: 'Импорт...',
    added: 'Добавлено',
    updated: 'Обновлено',
    skipped: 'Пропущено',
    totalDb: 'Всего в БД',
    exportTitle: 'Экспорт базы событий',
    exportDesc: 'Скачайте полную базу событий в формате JSON или структурированного текста (.txt).',
    exportJson: 'Экспорт всех (JSON)',
    exportTxt: 'Экспорт всех (TXT)',
    iconsTitle: 'Глобальное управление иконками покемонов',
    iconsDesc: 'Переопределение иконок и спрайтов покемонов во всём приложении.',
    addEditIcon: 'Добавить / изменить иконку',
    pokeNameLabel: 'Имя покемона:',
    iconUrlLabel: 'URL изображения / спрайта:',
    uploadPhoto: 'Загрузить файл',
    saveIcon: 'Сохранить иконку',
    activeIcons: 'Активные пользовательские иконки',
    searchIcons: 'Поиск иконок...',
    noIcons: 'Пользовательские иконки пока не заданы.',
    costumesTitle: 'Реестр костюмированных покемонов',
    costumesDesc: 'Загрузите изображение костюма (например, 185:holiday-attire) для Покедекса и инфографик.',
    costumeLabel: 'Название костюма:',
    debutEvent: 'Событие дебюта (необязательно):',
    normalImage: 'Обычное изображение (URL или файл):',
    shinyImage: 'Шайни-изображение (необязательно):',
    uploadBtn: 'Загрузить',
    saveCostume: 'Сохранить костюм',
    activeCostumes: 'Сохранённые костюмы',
    noCostumes: 'Пользовательских фото костюмов пока нет.',
  },
};

export const AdminSystemTab: React.FC<AdminSystemTabProps> = ({
  token,
  lang,
  activeSubTab,
  onSubTabChange,
  scrapedEvents,
  scraperStatus,
  scraperRunning,
  cacheStats,
  onRefreshScraperStatus,
  onRefreshCacheStats,
  onTriggerScraper,
  onEventsChanged,
  initialEditPokemonName,
  onClearInitialEditPokemonName,
  scraperError,
  scraperSuccessMsg,
}) => {
  const t = SYSTEM_I18N[lang] || SYSTEM_I18N.en;

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importDragOver, setImportDragOver] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importResult, setImportResult] = useState<any>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Icons state
  const pokemonIconFileInputRef = useRef<HTMLInputElement | null>(null);
  const [iconOverrides, setIconOverrides] = useState<Record<string, string>>({});
  const [iconSearchQuery, setIconSearchQuery] = useState<string>('');
  const [editingPokemonName, setEditingPokemonName] = useState<string>('');
  const [editingPokemonUrl, setEditingPokemonUrl] = useState<string>('');
  const [iconsSaving, setIconsSaving] = useState<boolean>(false);
  const [iconsMsg, setIconsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Costumes state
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

  useEffect(() => {
    if (initialEditPokemonName) {
      setEditingPokemonName(initialEditPokemonName);
      onClearInitialEditPokemonName?.();
    }
  }, [initialEditPokemonName, onClearInitialEditPokemonName]);

  const fetchIconOverrides = useCallback(async () => {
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
      /* silent */
    }
  }, []);

  useEffect(() => {
    if (activeSubTab === 'health') {
      onRefreshScraperStatus();
      onRefreshCacheStats();
    }
    if (activeSubTab === 'icons') {
      fetchIconOverrides();
    }
  }, [activeSubTab, onRefreshScraperStatus, onRefreshCacheStats, fetchIconOverrides]);

  const handleFileImport = async () => {
    if (!importFile) return;
    setImportLoading(true);
    setImportResult(null);
    setImportError('');
    try {
      const text = await importFile.text();
      const parsed = JSON.parse(text);
      const eventsToImport = Array.isArray(parsed) ? parsed : parsed.events || [parsed];
      const res = await apiFetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ events: eventsToImport, mode: importMode }),
      });
      const result = await res.json().catch(() => ({ success: res.ok }));
      if (res.ok && result.success) {
        setImportResult(result);
        safeStorage.removeItem('pogo_events_cache');
        safeStorage.removeItem('pogo_events_cache_time');
        safeStorage.removeItem('pogo_events_cache_v2');
        safeStorage.removeItem('pogo_events_cache_time_v2');
        window.dispatchEvent(new CustomEvent('pogo_events_updated'));
        onEventsChanged();
      } else {
        setImportError(result.error || 'Import failed');
      }
    } catch (err: any) {
      setImportError(`${lang === 'cs' ? 'Chyba importu' : 'Import error'}: ${err.message}`);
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

  const handleExportScrapedData = (format: 'json' | 'txt') => {
    const dataStr =
      format === 'json'
        ? JSON.stringify(scrapedEvents, null, 2)
        : scrapedEvents
            .map(
              (e) =>
                `[${e.eventID}] ${e.name} (${e.eventType})\n  Start: ${e.start}\n  End: ${e.end}\n  Link: ${e.link}\n  Image: ${e.image}\n  ExtraData: ${JSON.stringify((e as any).extraData || {})}\n`
            )
            .join('\n----------------------------------------\n');

    const blob = new Blob([dataStr], { type: format === 'json' ? 'application/json' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pogo_scraped_events_${Date.now()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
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
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ overrides: mapToSave }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIconOverrides(mapToSave);
        setPokemonIconOverrides(mapToSave);
        setIconsMsg({
          type: 'success',
          text: lang === 'cs' ? 'Změny ikon Pokémonů byly uloženy.' : 'Pokémon icon changes saved.',
        });
      } else {
        setIconsMsg({ type: 'error', text: data.error || 'Save failed' });
      }
    } catch (err: any) {
      setIconsMsg({ type: 'error', text: err?.message || 'Network error' });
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
      if (ev.target?.result) setEditingPokemonUrl(ev.target.result as string);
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
              ? `Kostým ${parsedDex}:${normalizedSlug} uložen a aktivní!`
              : `Costume ${parsedDex}:${normalizedSlug} saved and live!`,
        });
      } else {
        setCostumeMsg({ type: 'error', text: data.error || `HTTP ${res.status}` });
      }
    } catch (err: any) {
      setCostumeMsg({ type: 'error', text: err?.message || 'Network error' });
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
          text: lang === 'cs' ? `Kostým ${key} odstraněn.` : `Deleted costume ${key}.`,
        });
      } else {
        setCostumeMsg({ type: 'error', text: data.error || `HTTP ${res.status}` });
      }
    } catch (err: any) {
      setCostumeMsg({ type: 'error', text: err?.message || 'Network error' });
    } finally {
      setCostumeSaving(false);
    }
  };

  return (
    <div className="admin-workspace-stack">
      {/* System Sub-tab Bar */}
      <div className="admin-subtab-bar" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'health'}
          className={`admin-subtab-btn ${activeSubTab === 'health' ? 'active' : ''}`}
          onClick={() => onSubTabChange('health')}
        >
          <Server size={15} />
          <span>{t.subHealth}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'import'}
          className={`admin-subtab-btn ${activeSubTab === 'import' ? 'active' : ''}`}
          onClick={() => onSubTabChange('import')}
        >
          <Upload size={15} />
          <span>{t.subImport}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'icons'}
          className={`admin-subtab-btn ${activeSubTab === 'icons' ? 'active' : ''}`}
          onClick={() => onSubTabChange('icons')}
        >
          <Sparkles size={15} />
          <span>{t.subIcons}</span>
        </button>
      </div>

      {/* ===== SUB-TAB: SCRAPER & SYSTEM HEALTH (Merged Scraper + Deduplicated Cache) ===== */}
      {activeSubTab === 'health' && (
        <div className="admin-grid-2">
          {/* Left Card: Scraper Controls */}
          <div className="scraper-status-card">
            <div className="scraper-status-header">
              <RefreshCw size={20} className={scraperStatus?.isRunning ? 'spin-icon' : ''} />
              <h3>{t.scraperTitle}</h3>
            </div>
            {scraperStatus ? (
              <div className="scraper-stats-grid">
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{t.lastScraped}</span>
                  <span className="scraper-stat-val">
                    {scraperStatus.lastScrapedAt ? new Date(scraperStatus.lastScrapedAt).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{t.nextScrape}</span>
                  <span className="scraper-stat-val">
                    {scraperStatus.nextScrapeAt ? new Date(scraperStatus.nextScrapeAt).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{t.totalEvents}</span>
                  <span className="scraper-stat-val scraper-stat-highlight">{scraperStatus.totalEvents}</span>
                </div>
                <div className="scraper-stat">
                  <span className="scraper-stat-label">{t.statusLabel}</span>
                  <span className={`scraper-running-badge ${scraperStatus.isRunning ? 'running' : 'idle'}`}>
                    {scraperStatus.isRunning ? '🔄 Running' : '✅ Idle'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="scraper-no-data">{t.loading}</p>
            )}
            <div className="scraper-actions">
              {scraperSuccessMsg && (
                <div className="admin-form-success">
                  <CheckCircle size={14} />
                  <span>{scraperSuccessMsg}</span>
                </div>
              )}
              {scraperError && (
                <div className="admin-form-error">
                  <AlertTriangle size={14} />
                  <span>{scraperError}</span>
                </div>
              )}
              <button
                type="button"
                className="admin-btn btn-primary scraper-trigger-btn"
                onClick={() => onTriggerScraper(false)}
                disabled={scraperRunning || scraperStatus?.isRunning}
              >
                <RefreshCw size={16} className={scraperRunning ? 'spin-icon' : ''} />
                {scraperRunning ? t.starting : t.runScraper}
              </button>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="admin-btn btn-secondary"
                  onClick={() => onTriggerScraper(true)}
                  disabled={scraperRunning}
                >
                  ⚡ {t.forceRescrape}
                </button>
                <button
                  type="button"
                  className="admin-btn btn-secondary"
                  onClick={() => {
                    onRefreshScraperStatus();
                    onRefreshCacheStats();
                  }}
                >
                  <RefreshCw size={14} /> {t.refreshBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Right Card: Deduplicated Cache & GCS Storage Telemetry */}
          <div className="cache-stats-card">
            <div>
              <h3>
                <Server size={18} />
                {t.cacheTitle}
              </h3>
              <p className="admin-panel-subtitle" style={{ marginTop: '6px' }}>
                {t.cacheDesc}
              </p>
            </div>
            {cacheStats ? (
              <div className="cache-stats-grid">
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{t.cacheFiles}</span>
                  <span className="cache-stat-val">{cacheStats.cacheFileCount}</span>
                </div>
                <div className="cache-stat-item">
                  <span className="cache-stat-label">{t.cacheSize}</span>
                  <span className="cache-stat-val">{cacheStats.cacheSizeKB} KB</span>
                </div>
                <div className="cache-stat-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="cache-stat-label">{t.gcsLabel}</span>
                  <span
                    className="cache-stat-val"
                    style={{ color: cacheStats.gcsStatus?.enabled ? '#22c55e' : '#eab308' }}
                  >
                    {cacheStats.gcsStatus?.enabled
                      ? `✅ ${cacheStats.gcsStatus.bucketName || 'GCS Active'}`
                      : t.localDisk}
                  </span>
                </div>
              </div>
            ) : (
              <p className="scraper-no-data">{t.loading}</p>
            )}
            <button type="button" className="admin-btn btn-secondary" onClick={onRefreshCacheStats}>
              <RefreshCw size={14} />
              {t.refreshBtn}
            </button>
          </div>
        </div>
      )}

      {/* ===== SUB-TAB: IMPORT & EXPORT ===== */}
      {activeSubTab === 'import' && (
        <div className="admin-grid-2">
          <div className="admin-surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <h3 className="admin-panel-title">
                <Upload size={18} />
                <span>{t.importTitle}</span>
              </h3>
              <p className="admin-panel-subtitle">{t.importDesc}</p>
            </div>

            <div
              className={`import-drop-zone ${importDragOver ? 'drag-over' : ''} ${importFile ? 'has-file' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setImportDragOver(true);
              }}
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
                  <button
                    type="button"
                    className="import-clear-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setImportFile(null);
                      setImportResult(null);
                    }}
                  >
                    <X size={14} />
                    {t.removeFile}
                  </button>
                </div>
              ) : (
                <div className="import-drop-hint">
                  <Upload size={32} />
                  <strong>{t.dropHint}</strong>
                  <span>{t.dropSub}</span>
                </div>
              )}
            </div>

            <div className="import-options">
              <label className="import-mode-label">{t.importModeLabel}</label>
              <div className="import-mode-btns">
                <button
                  type="button"
                  className={`mode-toggle-btn ${importMode === 'merge' ? 'active' : ''}`}
                  onClick={() => setImportMode('merge')}
                >
                  🔀 {t.mergeMode}
                </button>
                <button
                  type="button"
                  className={`mode-toggle-btn ${importMode === 'replace' ? 'active' : ''}`}
                  onClick={() => setImportMode('replace')}
                >
                  🔄 {t.replaceMode}
                </button>
              </div>
            </div>

            {importError && (
              <div className="admin-form-error">
                <AlertTriangle size={16} />
                <span>{importError}</span>
              </div>
            )}

            {importResult && (
              <div className="import-result-card">
                <CheckCircle size={20} className="import-success-icon" />
                <div className="import-result-stats">
                  <span>
                    ✅ {t.added}: <strong>{importResult.added}</strong>
                  </span>
                  <span>
                    🔄 {t.updated}: <strong>{importResult.updated}</strong>
                  </span>
                  <span>
                    ⏭ {t.skipped}: <strong>{importResult.skipped}</strong>
                  </span>
                  <span>
                    📦 {t.totalDb}: <strong>{importResult.total}</strong>
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              className="admin-btn btn-success import-execute-btn"
              onClick={handleFileImport}
              disabled={!importFile || importLoading}
            >
              {importLoading ? (
                <>
                  <RefreshCw size={16} className="spin-icon" />
                  {t.importing}
                </>
              ) : (
                <>
                  <Upload size={16} />
                  {t.executeImport}
                </>
              )}
            </button>
          </div>

          {/* Export Card */}
          <div className="admin-surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <h3 className="admin-panel-title">
                <Download size={18} />
                <span>{t.exportTitle}</span>
              </h3>
              <p className="admin-panel-subtitle">{t.exportDesc}</p>
            </div>
            <div className="admin-subcard">
              <div className="admin-muted-text" style={{ marginBottom: '12px' }}>
                {t.totalEvents}: <strong style={{ color: 'var(--text-primary)' }}>{scrapedEvents.length}</strong>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleExportScrapedData('json')}
                  className="admin-btn btn-secondary"
                >
                  <Download size={14} /> {t.exportJson}
                </button>
                <button
                  type="button"
                  onClick={() => handleExportScrapedData('txt')}
                  className="admin-btn btn-secondary"
                >
                  <FileText size={14} /> {t.exportTxt}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== SUB-TAB: POKEMON ICONS & COSTUMES ===== */}
      {activeSubTab === 'icons' && (
        <div className="admin-workspace-stack">
          {/* Global Pokémon Icons Manager */}
          <div className="admin-surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="admin-panel-title-group">
              <h3 className="admin-panel-title">
                <Sparkles size={20} style={{ color: '#4FC3F7' }} />
                <span>{t.iconsTitle}</span>
              </h3>
              <p className="admin-panel-subtitle">{t.iconsDesc}</p>
            </div>

            {iconsMsg && (
              <div className={`admin-status-banner ${iconsMsg.type}`}>
                {iconsMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                <span>{iconsMsg.text}</span>
              </div>
            )}

            <div className="admin-subcard" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 700, color: 'var(--accent-color)' }}>
                ✏️ {t.addEditIcon}
              </h4>

              <div className="admin-grid-icons-form">
                <div className="form-field">
                  <label>{t.pokeNameLabel}</label>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="Pikachu, Mewtwo, Kyurem..."
                    value={editingPokemonName}
                    onChange={(e) => setEditingPokemonName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label>{t.iconUrlLabel}</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="admin-input"
                      placeholder="https://..."
                      value={editingPokemonUrl}
                      onChange={(e) => setEditingPokemonUrl(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    {editingPokemonUrl && (
                      <img
                        src={editingPokemonUrl}
                        alt="preview"
                        className="admin-icon-thumb"
                        onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
                      />
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="file"
                  accept="image/*"
                  ref={pokemonIconFileInputRef}
                  onChange={handlePokemonIconFileUpload}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  className="admin-btn btn-secondary admin-btn-compact"
                  onClick={() => pokemonIconFileInputRef.current?.click()}
                >
                  <Upload size={13} /> {t.uploadPhoto}
                </button>

                {editingPokemonName && (
                  <>
                    <button
                      type="button"
                      className="admin-btn btn-secondary admin-btn-compact"
                      onClick={() => setEditingPokemonUrl(getPokemonIconUrl(editingPokemonName.trim(), true))}
                    >
                      🌟 Shiny Artwork (PokéAPI)
                    </button>
                    <button
                      type="button"
                      className="admin-btn btn-secondary admin-btn-compact"
                      onClick={() => setEditingPokemonUrl(getPokemonIconUrl(editingPokemonName.trim(), false))}
                    >
                      🎨 Official Artwork (PokéAPI)
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="admin-btn btn-primary admin-btn-compact"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => {
                    const key = editingPokemonName.toLowerCase().trim();
                    if (!key || !editingPokemonUrl.trim()) return;
                    const next = { ...iconOverrides, [key]: editingPokemonUrl.trim() };
                    handleSaveIconOverrides(next);
                    setEditingPokemonName('');
                    setEditingPokemonUrl('');
                  }}
                  disabled={!editingPokemonName.trim() || !editingPokemonUrl.trim() || iconsSaving}
                >
                  <Plus size={13} /> {t.saveIcon}
                </button>
              </div>
            </div>

            {/* Active Icons List */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 700 }}>
                  📋 {t.activeIcons}{' '}
                  <span className="admin-muted-text">({Object.keys(iconOverrides).length})</span>
                </h4>
                <input
                  type="text"
                  className="admin-input"
                  placeholder={t.searchIcons}
                  value={iconSearchQuery}
                  onChange={(e) => setIconSearchQuery(e.target.value)}
                  style={{ width: '220px' }}
                />
              </div>

              {Object.keys(iconOverrides).length === 0 ? (
                <div className="admin-empty-box">{t.noIcons}</div>
              ) : (
                <div className="admin-cards-grid-compact">
                  {Object.entries(iconOverrides)
                    .filter(([name]) => name.toLowerCase().includes(iconSearchQuery.toLowerCase()))
                    .map(([name, url]) => (
                      <div key={name} className="admin-subcard admin-icon-card-row">
                        <img
                          src={url}
                          alt={name}
                          className="admin-icon-thumb"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/images/items/poke-ball.svg';
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="admin-subcard-title" style={{ textTransform: 'capitalize' }}>
                            {name}
                          </div>
                          {(() => {
                            const safeIconUrl = sanitizeHref(url);
                            return safeIconUrl ? (
                              <a
                                href={safeIconUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="admin-icon-url-link"
                              >
                                {url}
                              </a>
                            ) : (
                              <span className="admin-icon-url-link admin-muted-text">{url}</span>
                            );
                          })()}
                        </div>
                        <button
                          type="button"
                          className="se-remove-btn"
                          onClick={() => {
                            const next = { ...iconOverrides };
                            delete next[name];
                            handleSaveIconOverrides(next);
                          }}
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

          {/* Costume Photo Registry */}
          <div className="admin-surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="admin-panel-title-group">
              <h3 className="admin-panel-title">
                <Sparkles size={20} style={{ color: '#facc15' }} />
                <span>🎭 {t.costumesTitle}</span>
              </h3>
              <p className="admin-panel-subtitle">{t.costumesDesc}</p>
            </div>

            {costumeMsg && (
              <div className={`admin-status-banner ${costumeMsg.type}`}>
                {costumeMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                <span>{costumeMsg.text}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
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
                  className="admin-btn btn-secondary admin-btn-compact"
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

            <div className="admin-subcard" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', alignItems: 'start' }}>
                <div className="form-field">
                  <label>Dex ID:</label>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    className="admin-input"
                    value={costumeDexId}
                    onChange={(e) => setCostumeDexId(e.target.value)}
                    placeholder="185"
                  />
                </div>
                <div className="form-field">
                  <label>Costume Slug:</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={costumeSlug}
                    onChange={(e) => setCostumeSlug(e.target.value)}
                    placeholder="holiday-attire"
                  />
                </div>
                <div className="form-field">
                  <label>{t.costumeLabel}</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={costumeLabel}
                    onChange={(e) => setCostumeLabel(e.target.value)}
                    placeholder="Holiday Attire"
                  />
                </div>
                <div className="form-field">
                  <label>{t.debutEvent}</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={costumeDebutEvent}
                    onChange={(e) => setCostumeDebutEvent(e.target.value)}
                    placeholder="Winter Holiday"
                  />
                </div>
              </div>

              <div className="admin-grid-2">
                <div className="form-field">
                  <label>{t.normalImage}</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="admin-input"
                      value={costumeImageUrl}
                      onChange={(e) => {
                        setCostumeImageUrl(e.target.value);
                        setCostumeImageBase64('');
                      }}
                      placeholder="https://..."
                      style={{ flex: 1 }}
                    />
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml"
                      ref={costumeFileInputRef}
                      onChange={(e) => handleCostumeFileUpload(e, false)}
                      style={{ display: 'none' }}
                    />
                    <button
                      type="button"
                      className="admin-btn btn-secondary admin-btn-compact"
                      onClick={() => costumeFileInputRef.current?.click()}
                    >
                      <Upload size={13} /> {t.uploadBtn}
                    </button>
                    {(costumeImageBase64 || costumeImageUrl) && (
                      <img src={costumeImageBase64 || costumeImageUrl} alt="Costume preview" className="admin-icon-thumb" />
                    )}
                  </div>
                </div>

                <div className="form-field">
                  <label>{t.shinyImage}</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="admin-input"
                      value={costumeShinyUrl}
                      onChange={(e) => {
                        setCostumeShinyUrl(e.target.value);
                        setCostumeShinyBase64('');
                      }}
                      placeholder="https://..."
                      style={{ flex: 1 }}
                    />
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml"
                      ref={costumeShinyFileInputRef}
                      onChange={(e) => handleCostumeFileUpload(e, true)}
                      style={{ display: 'none' }}
                    />
                    <button
                      type="button"
                      className="admin-btn btn-secondary admin-btn-compact"
                      onClick={() => costumeShinyFileInputRef.current?.click()}
                    >
                      <Upload size={13} /> Shiny
                    </button>
                    {(costumeShinyBase64 || costumeShinyUrl) && (
                      <img src={costumeShinyBase64 || costumeShinyUrl} alt="Shiny preview" className="admin-icon-thumb" />
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="admin-btn btn-primary admin-btn-compact"
                  onClick={handleSaveCostumeOverride}
                  disabled={costumeSaving || !costumeDexId || !costumeSlug.trim() || (!costumeImageBase64 && !costumeImageUrl.trim())}
                >
                  <Plus size={14} /> {t.saveCostume}
                </button>
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '0.94rem', fontWeight: 700 }}>
                🎭 {t.activeCostumes}{' '}
                <span className="admin-muted-text">({Object.keys(costumeOverrides).length})</span>
              </h4>
              {Object.keys(costumeOverrides).length === 0 ? (
                <div className="admin-empty-box">{t.noCostumes}</div>
              ) : (
                <div className="admin-cards-grid-compact">
                  {Object.values(costumeOverrides).map((entry) => (
                    <div key={entry.key} className="admin-subcard admin-icon-card-row">
                      <img
                        src={entry.imageUrl}
                        alt={entry.label || entry.key}
                        className="admin-icon-thumb"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/images/items/poke-ball.svg';
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="admin-subcard-title" style={{ color: 'var(--accent-color)' }}>
                          {entry.key}
                        </div>
                        {entry.label && <div className="admin-muted-text">{entry.label}</div>}
                        {entry.debutEvent && <div className="admin-muted-text" style={{ fontSize: '0.72rem' }}>{entry.debutEvent}</div>}
                      </div>
                      <button
                        type="button"
                        className="se-remove-btn"
                        onClick={() => handleDeleteCostumeOverride(entry.key)}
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
    </div>
  );
};
