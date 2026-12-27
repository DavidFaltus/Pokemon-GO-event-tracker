'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Trophy,
  Sparkles,
  Calendar,
  Clock,
  Gift,
  CheckCircle2,
  ScrollText,
  ExternalLink,
  Users,
  Send,
  Archive,
  Award,
  Megaphone,
  Gamepad2,
  RefreshCw,
  AlertCircle,
  Lock,
  Upload,
  ScanLine,
  BarChart3,
  ShieldCheck,
  XCircle,
  Hourglass,
  Search,
  Grid3X3,
  Check,
  RotateCcw,
} from 'lucide-react';
import { apiFetch } from '../config';
import { sanitizeExternalUrl } from '../utils/safeUrl';
import {
  type ContestItem,
  type ContestHubSettings,
  type PublicContestsResponse,
  type ContestEntryStatus,
  type BingoConfig,
  type BingoTile,
  type BingoSubmissionMeta,
  cleanMetricLabel,
  getContestMotifImageUrl,
} from '../types/contest';
import './ContestHubView.css';

const DEFAULT_SETTINGS: ContestHubSettings = {
  groupName: 'Lokální Pokémon GO komunita',
  hubTitle: 'Komunitní soutěže',
  hubSubtitle:
    'Soukromý portál soutěží a akcí pro naši lokální Pokémon GO skupinu.',
};

const SUBMITTED_STORAGE_KEY = 'pogo_soutez_submitted_v2';
const BINGO_PROGRESS_STORAGE_PREFIX = 'pogo_contest_bingo_progress_v1_';

interface BingoLocalProgress {
  tileOrder: string[];
  checkedIndices: number[];
}

interface BingoEvaluation {
  completedLines: number;
  completedLineTypes: string[];
  winningCellIndices: Set<number>;
  isWin: boolean;
  totalChecked: number;
  totalTiles: number;
  requiredLines: number;
}

interface SavedSubmissionRecord {
  trainerName: string;
  status: ContestEntryStatus;
  statusReason?: string;
  statsPhase?: 'baseline_only' | 'completed';
  baselineValues?: Record<string, number>;
  deltas?: Record<string, number>;
  metMetrics?: string[];
  failedMetrics?: string[];
  matchedSequence?: string[];
  bingoSubmission?: BingoSubmissionMeta;
  submissionToken?: string;
}

function getBingoCenterIndex(config: BingoConfig): number | null {
  if (config.freeCenter && config.gridSize % 2 === 1) {
    return Math.floor((config.gridSize * config.gridSize) / 2);
  }
  return null;
}

function shuffleBingoTileOrder(tiles: BingoTile[], centerIdx: number | null): string[] {
  const ids = tiles.map((t) => t.id);
  if (centerIdx !== null && centerIdx >= 0 && centerIdx < ids.length) {
    const centerId = ids[centerIdx];
    const others = ids.filter((_, idx) => idx !== centerIdx);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    others.splice(centerIdx, 0, centerId);
    return others;
  }
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function normalizeCheckedIndices(
  indices: unknown,
  total: number,
  centerIdx: number | null
): number[] {
  const set = new Set<number>();
  if (Array.isArray(indices)) {
    for (const val of indices) {
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val < total) {
        set.add(val);
      }
    }
  }
  if (centerIdx !== null && centerIdx >= 0 && centerIdx < total) {
    set.add(centerIdx);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function saveBingoProgress(contestId: string, progress: BingoLocalProgress) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${BINGO_PROGRESS_STORAGE_PREFIX}${contestId}`,
      JSON.stringify(progress)
    );
  } catch {}
}

function readOrInitBingoProgress(contestId: string, config: BingoConfig): BingoLocalProgress {
  const total = config.gridSize * config.gridSize;
  const canonicalTiles = (config.tiles || []).slice(0, total);
  const canonicalIds = canonicalTiles.map((t) => t.id);
  const canonicalSet = new Set(canonicalIds);
  const centerIdx = getBingoCenterIndex(config);

  let parsed: Partial<BingoLocalProgress> | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(`${BINGO_PROGRESS_STORAGE_PREFIX}${contestId}`);
      if (raw) parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }

  const savedOrder = Array.isArray(parsed?.tileOrder)
    ? parsed.tileOrder.filter((id): id is string => typeof id === 'string')
    : [];
  const savedSet = new Set(savedOrder);
  const hasSameTileIds =
    savedOrder.length === canonicalIds.length &&
    savedSet.size === canonicalIds.length &&
    canonicalIds.every((id) => savedSet.has(id));

  let tileOrder: string[];
  let checkedIndices: number[];
  let needsSave = false;

  if (!config.shufflePerTrainer) {
    tileOrder = canonicalIds;
    if (hasSameTileIds) {
      const exactSameOrder = savedOrder.every((id, idx) => id === canonicalIds[idx]);
      if (exactSameOrder) {
        checkedIndices = normalizeCheckedIndices(parsed?.checkedIndices, total, centerIdx);
      } else {
        // Reconcile checked tile IDs to canonical order
        const checkedTileIds = new Set(
          normalizeCheckedIndices(parsed?.checkedIndices, total, null).map((idx) => savedOrder[idx])
        );
        const remapped = canonicalIds
          .map((id, idx) => (checkedTileIds.has(id) ? idx : -1))
          .filter((idx) => idx >= 0);
        checkedIndices = normalizeCheckedIndices(remapped, total, centerIdx);
        needsSave = true;
      }
    } else {
      checkedIndices = normalizeCheckedIndices([], total, centerIdx);
      needsSave = true;
    }
  } else {
    const centerMatches =
      centerIdx === null ||
      (centerIdx < canonicalIds.length && savedOrder[centerIdx] === canonicalIds[centerIdx]);
    if (hasSameTileIds && centerMatches) {
      tileOrder = savedOrder;
      checkedIndices = normalizeCheckedIndices(parsed?.checkedIndices, total, centerIdx);
    } else {
      tileOrder = shuffleBingoTileOrder(canonicalTiles, centerIdx);
      checkedIndices = normalizeCheckedIndices([], total, centerIdx);
      needsSave = true;
    }
  }

  const result: BingoLocalProgress = { tileOrder, checkedIndices };
  if (needsSave || !parsed) {
    saveBingoProgress(contestId, result);
  }
  return result;
}

function evaluateBingoBoard(config: BingoConfig, checkedIndices: number[]): BingoEvaluation {
  const n = config.gridSize;
  const total = n * n;
  const centerIdx = getBingoCenterIndex(config);
  const checkedSet = new Set(normalizeCheckedIndices(checkedIndices, total, centerIdx));
  const completedLineTypes: string[] = [];
  const winningCellIndices = new Set<number>();

  // Rows
  for (let r = 0; r < n; r++) {
    const rowIndices: number[] = [];
    let full = true;
    for (let c = 0; c < n; c++) {
      const idx = r * n + c;
      rowIndices.push(idx);
      if (!checkedSet.has(idx)) full = false;
    }
    if (full) {
      completedLineTypes.push(`row-${r + 1}`);
      rowIndices.forEach((i) => winningCellIndices.add(i));
    }
  }

  // Columns
  for (let c = 0; c < n; c++) {
    const colIndices: number[] = [];
    let full = true;
    for (let r = 0; r < n; r++) {
      const idx = r * n + c;
      colIndices.push(idx);
      if (!checkedSet.has(idx)) full = false;
    }
    if (full) {
      completedLineTypes.push(`col-${c + 1}`);
      colIndices.forEach((i) => winningCellIndices.add(i));
    }
  }

  // Main diagonal
  const mainDiag: number[] = [];
  let mainDiagFull = true;
  for (let i = 0; i < n; i++) {
    const idx = i * n + i;
    mainDiag.push(idx);
    if (!checkedSet.has(idx)) mainDiagFull = false;
  }
  if (mainDiagFull) {
    completedLineTypes.push('diag-main');
    mainDiag.forEach((i) => winningCellIndices.add(i));
  }

  // Anti-diagonal
  const antiDiag: number[] = [];
  let antiDiagFull = true;
  for (let i = 0; i < n; i++) {
    const idx = i * n + (n - 1 - i);
    antiDiag.push(idx);
    if (!checkedSet.has(idx)) antiDiagFull = false;
  }
  if (antiDiagFull) {
    completedLineTypes.push('diag-anti');
    antiDiag.forEach((i) => winningCellIndices.add(i));
  }

  const maxLines = n * 2 + 2;
  const requiredLines = Math.max(1, Math.min(maxLines, config.requiredLines || 1));
  const isWin =
    config.winMode === 'blackout'
      ? checkedSet.size >= total
      : completedLineTypes.length >= requiredLines;

  return {
    completedLines: completedLineTypes.length,
    completedLineTypes,
    winningCellIndices,
    isWin,
    totalChecked: checkedSet.size,
    totalTiles: total,
    requiredLines,
  };
}

function formatBingoWinCondition(config: BingoConfig): string {
  if (config.winMode === 'blackout') return 'Celá karta (Blackout)';
  const req = Math.max(1, config.requiredLines || 1);
  if (req === 1) return '1 řada / sloupec / diagonála';
  if (req >= 2 && req <= 4) return `${req} řady`;
  return `${req} řad`;
}

function readSubmittedRecords(): Record<string, SavedSubmissionRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SUBMITTED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSubmittedRecord(contestId: string, record: SavedSubmissionRecord) {
  if (typeof window === 'undefined') return;
  try {
    const current = readSubmittedRecords();
    current[contestId] = record;
    localStorage.setItem(SUBMITTED_STORAGE_KEY, JSON.stringify(current));
  } catch {}
}

function formatCzDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('cs-CZ', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDurationCz(diffMs: number): string {
  const safeMs = Math.max(0, diffMs);
  const totalSecs = Math.floor(safeMs / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (days > 0) return `${days} d ${hours} h ${mins} min`;
  if (hours > 0) return `${hours} h ${mins} min`;
  if (mins > 0) return `${mins} min ${secs} s`;
  return `${secs} s`;
}

function getHeaderTimeBadge(
  contest: ContestItem,
  nowMs: number
): { label: string; tone: 'phase1' | 'countdown' | 'upcoming' | 'ended' } | null {
  if (contest.status === 'finished') {
    return { label: 'Soutěž ukončena', tone: 'ended' };
  }

  if (contest.contestType === 'stats_delta') {
    const phase1Str = contest.startDate || contest.statsDeltaConfig?.baselineDeadline;
    const phase1Ms = phase1Str ? Date.parse(phase1Str) : NaN;
    const phase2Ms = contest.endDate ? Date.parse(contest.endDate) : NaN;

    if (!isNaN(phase1Ms) && nowMs <= phase1Ms) {
      return {
        label: `První fáze do ${formatCzDate(phase1Str)}`,
        tone: 'phase1',
      };
    }
    if (!isNaN(phase2Ms) && nowMs <= phase2Ms) {
      return {
        label: `Soutěž končí za ${formatDurationCz(phase2Ms - nowMs)}`,
        tone: 'countdown',
      };
    }
    if (!isNaN(phase2Ms) && nowMs > phase2Ms) {
      return { label: 'Soutěž ukončena', tone: 'ended' };
    }
    return null;
  }

  const startMs = contest.startDate ? Date.parse(contest.startDate) : NaN;
  const endMs = contest.endDate ? Date.parse(contest.endDate) : NaN;

  if (!isNaN(startMs) && nowMs < startMs) {
    return {
      label: `Začíná za ${formatDurationCz(startMs - nowMs)}`,
      tone: 'upcoming',
    };
  }
  if (!isNaN(endMs) && nowMs <= endMs) {
    return {
      label: `Soutěž končí za ${formatDurationCz(endMs - nowMs)}`,
      tone: 'countdown',
    };
  }
  if (!isNaN(endMs) && nowMs > endMs) {
    return { label: 'Soutěž ukončena', tone: 'ended' };
  }
  return null;
}

function getCountdownLabel(endDate?: string, startDate?: string, status?: string): string | null {
  const now = Date.now();
  if (status === 'upcoming' && startDate) {
    const diff = Date.parse(startDate) - now;
    if (isNaN(diff) || diff <= 0) return 'Začíná každým okamžikem';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    if (days > 0) return `Začíná za ${days} d ${hours} h`;
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    return `Začíná za ${hours} h ${mins} min`;
  }
  if (status === 'active' && endDate) {
    const diff = Date.parse(endDate) - now;
    if (isNaN(diff)) return null;
    if (diff <= 0) return 'Ukončování soutěže';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    if (days > 0) return `Zbývá ${days} d ${hours} h`;
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    return `Zbývá ${hours} h ${mins} min`;
  }
  return null;
}

function compressScreenshotForOcr(file: File, maxWidth = 1080): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Nepodařilo se načíst soubor.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Vybraný soubor není platný obrázek.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Chyba při zpracování obrázku.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        if (dataUrl.length > 650_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        if (dataUrl.length > 680_000) {
          reject(new Error('Screenshot je příliš velký i po kompresi. Zkus menší rozlišení.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface EntryFormState {
  trainerName: string;
  trainerCode: string;
  answer: string;
  contact: string;
  screenshotDataUrl: string;
  statsPhaseTab: 'phase1' | 'phase2';
  statsValues: Record<string, string>;
  lookedUpBaseline?: Record<string, number>;
  submitting: boolean;
  lookingUp: boolean;
  error: string | null;
}

export const ContestHubView: React.FC = () => {
  const [settings, setSettings] = useState<ContestHubSettings>(DEFAULT_SETTINGS);
  const [contests, setContests] = useState<ContestItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'current' | 'archive'>('current');
  const [submittedMap, setSubmittedMap] = useState<Record<string, SavedSubmissionRecord>>({});
  const [openFormId, setOpenFormId] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, EntryFormState>>({});
  const [bingoProgressMap, setBingoProgressMap] = useState<Record<string, BingoLocalProgress>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchContests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/contests');
      if (!res.ok) {
        throw new Error('Nepodařilo se načíst aktuální soutěže.');
      }
      const data: PublicContestsResponse = await res.json();
      if (data.settings) setSettings(data.settings);
      setContests(Array.isArray(data.contests) ? data.contests : []);
    } catch (err: any) {
      setError(err?.message || 'Chyba při komunikaci se serverem.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSubmittedMap(readSubmittedRecords());
    fetchContests();
  }, [fetchContests]);

  useEffect(() => {
    const bingoContests = contests.filter((c) => c.contestType === 'bingo' && c.bingoConfig);
    if (bingoContests.length === 0) return;
    setBingoProgressMap((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const c of bingoContests) {
        if (!c.bingoConfig) continue;
        const init = readOrInitBingoProgress(c.id, c.bingoConfig);
        const existing = prev[c.id];
        if (
          !existing ||
          existing.tileOrder.join(',') !== init.tileOrder.join(',') ||
          existing.checkedIndices.join(',') !== init.checkedIndices.join(',')
        ) {
          next[c.id] = init;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [contests]);

  const currentContests = useMemo(
    () => contests.filter((c) => c.status === 'active' || c.status === 'upcoming'),
    [contests]
  );

  const archivedContests = useMemo(
    () => contests.filter((c) => c.status === 'finished'),
    [contests]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || contests.length === 0) return;
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const target = contests.find((c) => `soutez-${c.slug}` === hash);
    if (target) {
      if (target.status === 'finished') setActiveTab('archive');
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
    }
  }, [contests]);

  const getForm = (contestId: string, defaultPhaseTab?: 'phase1' | 'phase2'): EntryFormState =>
    forms[contestId] || {
      trainerName: submittedMap[contestId]?.trainerName || '',
      trainerCode: '',
      answer: '',
      contact: '',
      screenshotDataUrl: '',
      statsPhaseTab:
        defaultPhaseTab ||
        (submittedMap[contestId]?.statsPhase === 'baseline_only' ? 'phase2' : 'phase1'),
      statsValues: {},
      lookedUpBaseline: submittedMap[contestId]?.baselineValues,
      submitting: false,
      lookingUp: false,
      error: null,
    };

  const updateForm = (contestId: string, patch: Partial<EntryFormState>) => {
    setForms((prev) => ({
      ...prev,
      [contestId]: { ...getForm(contestId), ...patch },
    }));
  };

  // Classic registration submit
  const handleClassicSubmit = async (e: React.FormEvent, contest: ContestItem) => {
    e.preventDefault();
    const form = getForm(contest.id);
    updateForm(contest.id, { submitting: true, error: null });

    try {
      const res = await apiFetch(`/api/contests/${encodeURIComponent(contest.id)}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainerName: form.trainerName,
          trainerCode: form.trainerCode || undefined,
          answer: form.answer || undefined,
          contact: form.contact || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Přihlášku se nepodařilo odeslat.');

      saveSubmittedRecord(contest.id, {
        trainerName: form.trainerName.trim(),
        status: data.entry?.status || 'approved',
        statusReason: data.entry?.statusReason || 'Přihláška byla přijata do slosování.',
      });
      setSubmittedMap(readSubmittedRecords());
      setOpenFormId(null);
      await fetchContests();
    } catch (err: any) {
      updateForm(contest.id, {
        submitting: false,
        error: err?.message || 'Chyba při odesílání přihlášky.',
      });
      return;
    }

    updateForm(contest.id, { submitting: false, error: null });
  };

  // Template 1: Inventory Combo screenshot upload & OCR verification
  const handleInventoryScreenshotPick = async (
    contestId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    updateForm(contestId, { error: null });
    try {
      const dataUrl = await compressScreenshotForOcr(file);
      updateForm(contestId, { screenshotDataUrl: dataUrl });
    } catch (err: any) {
      updateForm(contestId, { error: err?.message || 'Nepodařilo se zpracovat screenshot.' });
    }
  };

  const handleInventoryComboSubmit = async (e: React.FormEvent, contest: ContestItem) => {
    e.preventDefault();
    const form = getForm(contest.id);
    if (!form.screenshotDataUrl) {
      updateForm(contest.id, { error: 'Nahraj prosím screenshot svého inventáře.' });
      return;
    }

    updateForm(contest.id, { submitting: true, error: null });
    try {
      const res = await apiFetch(
        `/api/contests/${encodeURIComponent(contest.id)}/inventory-combo`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trainerName: form.trainerName,
            trainerCode: form.trainerCode || undefined,
            contact: form.contact || undefined,
            screenshotDataUrl: form.screenshotDataUrl,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Odeslání screenshotu se nezdařilo.');

      saveSubmittedRecord(contest.id, {
        trainerName: data.entry?.trainerName || form.trainerName.trim(),
        status: data.entry?.status || 'pending_review',
        statusReason: data.entry?.statusReason,
        matchedSequence: data.entry?.ocrResult?.matchedSequence,
      });
      setSubmittedMap(readSubmittedRecords());
      setOpenFormId(null);
      await fetchContests();
    } catch (err: any) {
      updateForm(contest.id, {
        submitting: false,
        error: err?.message || 'Chyba při kontrole screenshotu.',
      });
      return;
    }

    updateForm(contest.id, { submitting: false, error: null });
  };

  // Template 2: Stats Delta lookup existing baseline by trainer name (case-insensitive)
  const handleLookupStatsBaseline = async (contest: ContestItem) => {
    const form = getForm(contest.id);
    if (!form.trainerName.trim()) {
      updateForm(contest.id, { error: 'Nejdřív zadej své trenérské jméno.' });
      return;
    }
    updateForm(contest.id, { lookingUp: true, error: null });
    try {
      const res = await apiFetch(
        `/api/contests/${encodeURIComponent(contest.id)}/my-status?trainerName=${encodeURIComponent(form.trainerName.trim())}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Nepodařilo se vyhledat startovní záznam.');
      if (!data.found) {
        updateForm(contest.id, {
          lookingUp: false,
          lookedUpBaseline: undefined,
          error: `Pro trenéra „${form.trainerName.trim()}“ zatím nebyl nalezen startovní záznam z 1. fáze.`,
        });
        return;
      }

      saveSubmittedRecord(contest.id, {
        trainerName: data.trainerName,
        status: data.status,
        statusReason: data.statusReason,
        statsPhase: data.statsPhase,
        baselineValues: data.baselineValues,
        deltas: data.deltas,
        metMetrics: data.metMetrics,
        failedMetrics: data.failedMetrics,
      });
      setSubmittedMap(readSubmittedRecords());
      updateForm(contest.id, {
        lookingUp: false,
        lookedUpBaseline: data.baselineValues,
        error: null,
      });
    } catch (err: any) {
      updateForm(contest.id, {
        lookingUp: false,
        error: err?.message || 'Vyhledání záznamu selhalo.',
      });
    }
  };

  // Template 2: Submit Phase 1 (Baseline) or Phase 2 (Final) — NO screenshot
  const handleStatsSubmit = async (e: React.FormEvent, contest: ContestItem) => {
    e.preventDefault();
    const form = getForm(contest.id);
    const isPhase2 = form.statsPhaseTab === 'phase2';

    updateForm(contest.id, { submitting: true, error: null });
    try {
      const endpoint = isPhase2
        ? `/api/contests/${encodeURIComponent(contest.id)}/stats-final`
        : `/api/contests/${encodeURIComponent(contest.id)}/stats-baseline`;

      const savedSubmissionToken = submittedMap[contest.id]?.submissionToken;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (isPhase2 && savedSubmissionToken) {
        headers['x-submission-token'] = savedSubmissionToken;
      }

      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          trainerName: form.trainerName,
          trainerCode: !isPhase2 ? form.trainerCode || undefined : undefined,
          contact: !isPhase2 ? form.contact || undefined : undefined,
          values: form.statsValues,
          submissionToken: isPhase2 ? savedSubmissionToken || undefined : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Uložení statistik se nezdařilo.');

      saveSubmittedRecord(contest.id, {
        trainerName: data.entry?.trainerName || form.trainerName.trim(),
        status: data.entry?.status || 'pending_review',
        statusReason: data.entry?.statusReason,
        statsPhase: data.entry?.statsPhase,
        baselineValues: data.entry?.baselineValues,
        deltas: data.entry?.deltas,
        metMetrics: data.entry?.metMetrics,
        failedMetrics: data.entry?.failedMetrics,
        submissionToken:
          data.submissionToken || data.entry?.submissionToken || savedSubmissionToken,
      });
      setSubmittedMap(readSubmittedRecords());
      if (isPhase2) {
        setOpenFormId(null);
      } else {
        updateForm(contest.id, {
          submitting: false,
          error: null,
          statsPhaseTab: 'phase2',
          statsValues: {},
          lookedUpBaseline: data.entry?.baselineValues,
        });
      }
      await fetchContests();
    } catch (err: any) {
      updateForm(contest.id, {
        submitting: false,
        error: err?.message || 'Chyba při ukládání statistik.',
      });
      return;
    }

    updateForm(contest.id, { submitting: false, error: null });
  };

  // Template 3: Bingo interactive board handlers
  const handleToggleBingoTile = (contest: ContestItem, index: number) => {
    if (!contest.bingoConfig) return;
    if (submittedMap[contest.id]) return;
    const centerIdx = getBingoCenterIndex(contest.bingoConfig);
    if (centerIdx !== null && index === centerIdx) return;

    setBingoProgressMap((prev) => {
      const current =
        prev[contest.id] || readOrInitBingoProgress(contest.id, contest.bingoConfig!);
      const nextSet = new Set(current.checkedIndices);
      if (nextSet.has(index)) {
        nextSet.delete(index);
      } else {
        nextSet.add(index);
      }
      if (centerIdx !== null) nextSet.add(centerIdx);
      const nextProgress: BingoLocalProgress = {
        tileOrder: current.tileOrder,
        checkedIndices: Array.from(nextSet).sort((a, b) => a - b),
      };
      saveBingoProgress(contest.id, nextProgress);
      return { ...prev, [contest.id]: nextProgress };
    });
  };

  const handleResetBingoProgress = (contest: ContestItem) => {
    if (!contest.bingoConfig) return;
    if (submittedMap[contest.id]) return;
    const centerIdx = getBingoCenterIndex(contest.bingoConfig);

    setBingoProgressMap((prev) => {
      const current =
        prev[contest.id] || readOrInitBingoProgress(contest.id, contest.bingoConfig!);
      const nextProgress: BingoLocalProgress = {
        tileOrder: current.tileOrder,
        checkedIndices: centerIdx !== null ? [centerIdx] : [],
      };
      saveBingoProgress(contest.id, nextProgress);
      return { ...prev, [contest.id]: nextProgress };
    });
  };

  const handleBingoSubmit = async (e: React.FormEvent, contest: ContestItem) => {
    e.preventDefault();
    if (!contest.bingoConfig) return;
    const form = getForm(contest.id);
    const progress =
      bingoProgressMap[contest.id] || readOrInitBingoProgress(contest.id, contest.bingoConfig);
    const evaluation = evaluateBingoBoard(contest.bingoConfig, progress.checkedIndices);

    if (!evaluation.isWin) {
      updateForm(contest.id, {
        error: 'Nejdřív splň výherní podmínku na své Bingo kartě.',
      });
      return;
    }

    updateForm(contest.id, { submitting: true, error: null });
    try {
      const res = await apiFetch(`/api/contests/${encodeURIComponent(contest.id)}/bingo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainerName: form.trainerName,
          trainerCode: form.trainerCode || undefined,
          contact: form.contact || undefined,
          tileOrder: progress.tileOrder,
          checkedIndices: progress.checkedIndices,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Odeslání Binga se nezdařilo.');

      const tilesById = new Map(contest.bingoConfig.tiles.map((t) => [t.id, t.label]));
      const submittedMeta: BingoSubmissionMeta = data.entry?.bingoSubmission || {
        tileOrder: progress.tileOrder,
        checkedIndices: progress.checkedIndices,
        completedLines: evaluation.completedLines,
        completedLineTypes: evaluation.completedLineTypes,
        checkedLabels: progress.checkedIndices.map((i) => tilesById.get(progress.tileOrder[i]) || ''),
        totalChecked: evaluation.totalChecked,
        totalTiles: evaluation.totalTiles,
      };

      saveSubmittedRecord(contest.id, {
        trainerName: data.entry?.trainerName || form.trainerName.trim(),
        status: data.entry?.status || 'approved',
        statusReason:
          data.entry?.statusReason ||
          `Bingo potvrzeno! Splněno ${submittedMeta.totalChecked}/${submittedMeta.totalTiles} políček a ${submittedMeta.completedLines} řad.`,
        bingoSubmission: submittedMeta,
      });
      setSubmittedMap(readSubmittedRecords());
      await fetchContests();
    } catch (err: any) {
      updateForm(contest.id, {
        submitting: false,
        error: err?.message || 'Chyba při odesílání Binga.',
      });
      return;
    }

    updateForm(contest.id, { submitting: false, error: null });
  };

  const displayedContests = activeTab === 'current' ? currentContests : archivedContests;

  return (
    <div className="contest-hub-root">
      {/* Hero Header Card */}
      <section className="contest-hero-card">
        <div className="contest-hero-top-row">
          <span className="contest-private-pill">
            <Lock size={13} />
            <span>{settings.groupName || DEFAULT_SETTINGS.groupName}</span>
          </span>
          <button
            type="button"
            className="contest-refresh-btn"
            onClick={fetchContests}
            disabled={loading}
            title="Obnovit soutěže"
          >
            <RefreshCw size={14} className={loading ? 'contest-spin' : ''} />
            <span>Obnovit</span>
          </button>
        </div>

        <div className="contest-hero-heading">
          <div className="contest-hero-icon-wrap">
            <Trophy size={30} />
          </div>
          <div className="contest-hero-heading-text">
            <h1 className="tab-seo-title contest-hero-title">
              {settings.hubTitle || DEFAULT_SETTINGS.hubTitle}
            </h1>
            {settings.hubSubtitle && (
              <p className="tab-seo-description contest-hero-subtitle">
                {settings.hubSubtitle}
              </p>
            )}
          </div>
        </div>

        <div className="contest-hero-logo-wrap">
          <img
            src="/images/soutez-hk-poklop-logo.webp"
            alt="Oficiální logo Pokémon GO Hradec Králové"
            className="contest-hero-logo-img"
            width={172}
            height={172}
            loading="eager"
            decoding="async"
          />
        </div>

        <div className="contest-hero-lower">
          {settings.announcement && (
            <div className="contest-announcement-bar">
              <Megaphone size={16} />
              <span>{settings.announcement}</span>
            </div>
          )}

          <div className="contest-hero-footer">
            <div className="contest-tab-pills" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'current'}
                className={`contest-pill-btn ${activeTab === 'current' ? 'active' : ''}`}
                onClick={() => setActiveTab('current')}
              >
                <Sparkles size={15} />
                <span>Aktivní &amp; Nadcházející</span>
                <span className="contest-pill-count">{currentContests.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'archive'}
                className={`contest-pill-btn ${activeTab === 'archive' ? 'active' : ''}`}
                onClick={() => setActiveTab('archive')}
              >
                <Archive size={15} />
                <span>Archiv &amp; Výherci</span>
                <span className="contest-pill-count">{archivedContests.length}</span>
              </button>
            </div>

            {(() => {
              const safeCommunityUrl = sanitizeExternalUrl(settings.communityUrl);
              if (!safeCommunityUrl) return null;
              return (
                <a
                  href={safeCommunityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="contest-community-link"
                >
                  <span>{settings.communityLabel || 'Otevřít skupinu'}</span>
                  <ExternalLink size={14} />
                </a>
              );
            })()}
          </div>
        </div>
      </section>

      {error && (
        <div className="contest-error-banner">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={fetchContests} className="contest-retry-btn">
            Zkusit znovu
          </button>
        </div>
      )}

      {loading && contests.length === 0 ? (
        <div className="contest-grid">
          {[1, 2].map((n) => (
            <div key={n} className="contest-card contest-skeleton-card">
              <div className="contest-skeleton-media" />
              <div className="contest-skeleton-body">
                <div className="contest-skeleton-line wide" />
                <div className="contest-skeleton-line" />
                <div className="contest-skeleton-line short" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedContests.length === 0 ? (
        <div className="contest-empty-card">
          <div className="contest-empty-icon">
            {activeTab === 'current' ? <Trophy size={40} /> : <Archive size={40} />}
          </div>
          <h2>
            {activeTab === 'current'
              ? 'Momentálně neprobíhá žádná soutěž'
              : 'Archiv ukončených soutěží je zatím prázdný'}
          </h2>
          <p>
            {activeTab === 'current'
              ? 'Jakmile organizátoři spustí novou soutěž nebo komunitní minihru, zobrazí se přesně tady.'
              : 'Jakmile skončí první soutěže a vyhlásíme výherce, najdeš zde jejich kompletní přehled.'}
          </p>
          {activeTab === 'current' && archivedContests.length > 0 && (
            <button
              type="button"
              className="contest-secondary-action"
              onClick={() => setActiveTab('archive')}
            >
              <Archive size={15} />
              <span>Zobrazit archiv · {archivedContests.length}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="contest-grid">
          {displayedContests.map((contest) => {
            const motifImg = getContestMotifImageUrl(contest.motif);
            const isPokemonMotif = contest.motif?.mode === 'pokemon';
            const countdown = getCountdownLabel(contest.endDate, contest.startDate, contest.status);
            const headerTimeBadge = getHeaderTimeBadge(contest, nowMs);
            const savedRecord = submittedMap[contest.id];
            const isFormOpen = openFormId === contest.id;
            const enabledStatsMetrics = (contest.statsDeltaConfig?.metrics || []).filter(
              (m) => m.enabled
            );

            const phase1DeadlineStr =
              contest.startDate || contest.statsDeltaConfig?.baselineDeadline;
            const baselineClosed = Boolean(
              phase1DeadlineStr &&
                !isNaN(Date.parse(phase1DeadlineStr)) &&
                nowMs > Date.parse(phase1DeadlineStr)
            );
            const statsEnded = Boolean(
              contest.endDate &&
                !isNaN(Date.parse(contest.endDate)) &&
                nowMs > Date.parse(contest.endDate)
            );

            const startMs = contest.startDate ? Date.parse(contest.startDate) : NaN;
            const endMs = contest.endDate ? Date.parse(contest.endDate) : NaN;
            const invNotStarted = Boolean(!isNaN(startMs) && nowMs < startMs);
            const invEnded = Boolean(!isNaN(endMs) && nowMs > endMs);

            const form = getForm(
              contest.id,
              contest.contestType === 'stats_delta' && baselineClosed ? 'phase2' : undefined
            );

            return (
              <article
                key={contest.id}
                id={`soutez-${contest.slug}`}
                className={`contest-card status-${contest.status} ${contest.pinned ? 'is-pinned' : ''}`}
              >
                {/* Visual Header / Motif Banner */}
                <div className={`contest-card-media ${isPokemonMotif ? 'mode-pokemon' : 'mode-image'}`}>
                  <div className="contest-media-badges">
                    <span className={`contest-status-badge ${contest.status}`}>
                      <span className="contest-status-dot" />
                      {contest.status === 'active'
                        ? 'Probíhá'
                        : contest.status === 'upcoming'
                          ? 'Brzy začne'
                          : 'Ukončeno'}
                    </span>

                    {contest.pinned && (
                      <span className="contest-pinned-badge">
                        <Sparkles size={12} />
                        <span>Hlavní soutěž</span>
                      </span>
                    )}

                    {contest.contestType === 'inventory_combo' && (
                      <span className="contest-game-badge">
                        <ScanLine size={12} />
                        <span>Inventářová štafeta</span>
                      </span>
                    )}

                    {contest.contestType === 'stats_delta' && (
                      <span className="contest-game-badge stats">
                        <BarChart3 size={12} />
                        <span>Výzva statistik</span>
                      </span>
                    )}

                    {contest.contestType === 'bingo' && (
                      <span className="contest-game-badge bingo">
                        <Grid3X3 size={12} />
                        <span>Bingo soutěž</span>
                      </span>
                    )}

                    {contest.contestType === 'game_placeholder' && (
                      <span className="contest-game-badge">
                        <Gamepad2 size={12} />
                        <span>Minihra</span>
                      </span>
                    )}
                  </div>

                  {motifImg ? (
                    isPokemonMotif ? (
                      <div className="contest-pokemon-showcase">
                        <div className="contest-pokemon-glow" />
                        <img
                          src={motifImg}
                          alt={contest.motif.pokemonName || contest.title}
                          className="contest-pokemon-art"
                          loading="lazy"
                        />
                        {contest.motif.pokemonName && (
                          <span className="contest-pokemon-chip">
                            {contest.motif.shiny && <Sparkles size={12} className="shiny-icon" />}
                            <span>{contest.motif.pokemonName}</span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <img
                        src={motifImg}
                        alt={contest.title}
                        className="contest-banner-img"
                        loading="lazy"
                      />
                    )
                  ) : (
                    <div className="contest-fallback-art">
                      <Trophy size={48} />
                    </div>
                  )}
                </div>

                {/* Card Content */}
                <div className="contest-card-body">
                  <div className="contest-card-title-row">
                    <div className="contest-card-title-block">
                      <h2 className="contest-card-title">{contest.title}</h2>
                      {contest.subtitle && (
                        <p className="contest-card-subtitle">{contest.subtitle}</p>
                      )}
                    </div>
                    {headerTimeBadge && (
                      <span className={`contest-header-time-badge tone-${headerTimeBadge.tone}`}>
                        <Clock size={13} />
                        <span>{headerTimeBadge.label}</span>
                      </span>
                    )}
                  </div>

                  {/* ── INTERACTIVE PARTICIPATION BLOCKS (Right under title!) ───── */}
                  {contest.status === 'active' && contest.registrationEnabled && (
                    <div className="contest-registration-block">
                      {/* Status Banner when player already submitted (completed or single-attempt) */}
                      {savedRecord &&
                        (contest.contestType !== 'stats_delta' ||
                          savedRecord.statsPhase === 'completed') && (
                          <div
                            className={`contest-submitted-banner status-${savedRecord.status}`}
                          >
                            {savedRecord.status === 'approved' ? (
                              <CheckCircle2 size={19} />
                            ) : savedRecord.status === 'pending_review' ? (
                              <Hourglass size={19} />
                            ) : (
                              <XCircle size={19} />
                            )}
                            <div>
                              <strong>
                                {savedRecord.status === 'approved'
                                  ? `${savedRecord.trainerName} – Splněno! Jsi ve slosování.`
                                  : savedRecord.status === 'pending_review'
                                    ? `${savedRecord.trainerName} – Odesláno ke kontrole adminem.`
                                    : `${savedRecord.trainerName} – Podmínka nebyla splněna.`}
                              </strong>
                              {savedRecord.statusReason && <span>{savedRecord.statusReason}</span>}
                              {savedRecord.matchedSequence &&
                                savedRecord.matchedSequence.length > 0 && (
                                  <span className="contest-seq-highlight">
                                    Ověřená řada: {savedRecord.matchedSequence.join(' → ')}
                                  </span>
                                )}
                              {savedRecord.bingoSubmission && (
                                <div className="contest-bingo-summary-pills">
                                  <span className="bingo-summary-pill">
                                    Splněno políček: {savedRecord.bingoSubmission.totalChecked}/
                                    {savedRecord.bingoSubmission.totalTiles}
                                  </span>
                                  <span className="bingo-summary-pill gold">
                                    Dokončené řady: {savedRecord.bingoSubmission.completedLines}
                                  </span>
                                </div>
                              )}
                              {savedRecord.deltas && enabledStatsMetrics.length > 0 && (
                                <div className="contest-delta-summary-pills">
                                  {enabledStatsMetrics.map((m) => {
                                    const d = savedRecord.deltas?.[m.id];
                                    const ok = savedRecord.metMetrics?.includes(m.id);
                                    return (
                                      <span
                                        key={m.id}
                                        className={`delta-pill ${ok ? 'ok' : 'fail'}`}
                                      >
                                        {cleanMetricLabel(m.label)}: +{d ?? 0} {m.unit}{' '}
                                        {ok ? '✓' : '✗'}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                      {/* Template 1: INVENTORY COMBO FORM */}
                      {contest.contestType === 'inventory_combo' && !savedRecord && (
                        invNotStarted ? (
                          <div className="contest-locked-window-box">
                            <Clock size={16} />
                            <span>
                              Nahrávání screenshotů se otevře {formatCzDate(contest.startDate)} (za{' '}
                              {formatDurationCz(startMs - nowMs)}).
                            </span>
                          </div>
                        ) : invEnded ? (
                          <div className="contest-locked-window-box ended">
                            <Clock size={16} />
                            <span>Čas pro odevzdání screenshotů již vypršel.</span>
                          </div>
                        ) : !isFormOpen ? (
                          <button
                            type="button"
                            className="contest-primary-cta"
                            onClick={() => setOpenFormId(contest.id)}
                          >
                            <ScanLine size={16} />
                            <span>Nahrát screenshot inventáře</span>
                          </button>
                        ) : (
                          <form
                            className="contest-entry-form"
                            onSubmit={(e) => handleInventoryComboSubmit(e, contest)}
                          >
                            <div className="contest-form-title">
                              Odevzdání – Inventářová štafeta
                            </div>
                            <p className="contest-form-hint">
                              Nahraj screenshot mřížky Pokémonů seřazené podle Recent
                              {contest.inventoryComboConfig?.requireAge0
                                ? ' s viditelným filtrem age0 v horní liště'
                                : ''}
                              . Každý trenér má pouze 1 pokus.
                            </p>

                            <div className="contest-field">
                              <label>Trenérské jméno v Pokémon GO *</label>
                              <input
                                type="text"
                                required
                                maxLength={40}
                                placeholder="Např. AshKetchumCZ"
                                value={form.trainerName}
                                onChange={(e) =>
                                  updateForm(contest.id, { trainerName: e.target.value })
                                }
                              />
                            </div>

                            {contest.requireContact && (
                              <div className="contest-field">
                                <label>{contest.contactPrompt || 'Kontakt *'}</label>
                                <input
                                  type="text"
                                  required
                                  maxLength={120}
                                  placeholder="Discord / Messenger..."
                                  value={form.contact}
                                  onChange={(e) =>
                                    updateForm(contest.id, { contact: e.target.value })
                                  }
                                />
                              </div>
                            )}

                            <div className="contest-field">
                              <label>Screenshot inventáře *</label>
                              <label className="contest-upload-dropzone">
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  onChange={(e) => handleInventoryScreenshotPick(contest.id, e)}
                                  style={{ display: 'none' }}
                                />
                                {form.screenshotDataUrl ? (
                                  <img
                                    src={form.screenshotDataUrl}
                                    alt="Náhled screenshotu"
                                    className="contest-upload-preview"
                                  />
                                ) : (
                                  <div className="contest-upload-placeholder">
                                    <Upload size={22} />
                                    <span>Vybrat screenshot z telefonu / PC</span>
                                  </div>
                                )}
                              </label>
                            </div>

                            {form.error && (
                              <div className="contest-form-error">
                                <AlertCircle size={15} />
                                <span>{form.error}</span>
                              </div>
                            )}

                            <div className="contest-form-actions">
                              <button
                                type="submit"
                                className="contest-primary-cta"
                                disabled={form.submitting || !form.screenshotDataUrl}
                              >
                                <ScanLine size={15} />
                                <span>
                                  {form.submitting
                                    ? 'Probíhá OCR kontrola...'
                                    : 'Odeslat a zkontrolovat'}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="contest-cancel-btn"
                                onClick={() => setOpenFormId(null)}
                                disabled={form.submitting}
                              >
                                Zrušit
                              </button>
                            </div>
                          </form>
                        )
                      )}

                      {/* Template 2: STATS DELTA 2-PHASE FORM (NO screenshots!) */}
                      {contest.contestType === 'stats_delta' &&
                        savedRecord?.statsPhase !== 'completed' && (
                          statsEnded ? (
                            <div className="contest-locked-window-box ended">
                              <Clock size={16} />
                              <span>Čas pro odevzdání statistik již vypršel.</span>
                            </div>
                          ) : !isFormOpen ? (
                            <div className="contest-stats-cta-wrap">
                              {savedRecord?.statsPhase === 'baseline_only' && (
                                <div className="contest-submitted-banner status-pending_review">
                                  <Hourglass size={18} />
                                  <div>
                                    <strong>
                                      Start zapsán pro {savedRecord.trainerName}!
                                    </strong>
                                    <span>
                                      Až odehraješ svůj čas, zadej ve 2. fázi finální statistiky.
                                    </span>
                                  </div>
                                </div>
                              )}
                              <button
                                type="button"
                                className="contest-primary-cta"
                                onClick={() => {
                                  if (baselineClosed) {
                                    updateForm(contest.id, { statsPhaseTab: 'phase2', error: null });
                                  }
                                  setOpenFormId(contest.id);
                                }}
                              >
                                <BarChart3 size={16} />
                                <span>
                                  {savedRecord?.statsPhase === 'baseline_only' || baselineClosed
                                    ? 'Zadat finální statistiky'
                                    : 'Zadat statistiky'}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <form
                              className="contest-entry-form"
                              onSubmit={(e) => handleStatsSubmit(e, contest)}
                            >
                              <div className="contest-phase-tabs">
                                <button
                                  type="button"
                                  className={`contest-phase-tab ${
                                    form.statsPhaseTab === 'phase1' ? 'active' : ''
                                  }`}
                                  onClick={() =>
                                    updateForm(contest.id, {
                                      statsPhaseTab: 'phase1',
                                      error: null,
                                    })
                                  }
                                >
                                  1. Startovní stav
                                </button>
                                <button
                                  type="button"
                                  className={`contest-phase-tab ${
                                    form.statsPhaseTab === 'phase2' ? 'active' : ''
                                  }`}
                                  onClick={() =>
                                    updateForm(contest.id, {
                                      statsPhaseTab: 'phase2',
                                      error: null,
                                    })
                                  }
                                >
                                  2. Finální stav
                                </button>
                              </div>

                              <div className="contest-field">
                                <label>Trenérské jméno v Pokémon GO *</label>
                                <div className="contest-name-lookup-row">
                                  <input
                                    type="text"
                                    required
                                    maxLength={40}
                                    placeholder="Stejné jméno v obou fázích"
                                    value={form.trainerName}
                                    onChange={(e) =>
                                      updateForm(contest.id, { trainerName: e.target.value })
                                    }
                                  />
                                  {form.statsPhaseTab === 'phase2' && (
                                    <button
                                      type="button"
                                      className="contest-lookup-btn"
                                      onClick={() => handleLookupStatsBaseline(contest)}
                                      disabled={form.lookingUp}
                                    >
                                      <Search size={14} />
                                      <span>{form.lookingUp ? '...' : 'Načíst start'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              {form.statsPhaseTab === 'phase1' && baselineClosed && (
                                <div className="contest-form-error">
                                  <Clock size={15} />
                                  <span>
                                    Uzávěrka pro 1. fázi ({formatCzDate(phase1DeadlineStr)}) již
                                    proběhla. Nyní lze odevzdat pouze 2. fázi.
                                  </span>
                                </div>
                              )}

                              {enabledStatsMetrics.map((metric) => {
                                const startVal = form.lookedUpBaseline?.[metric.id];
                                const rawInput = form.statsValues[metric.id] || '';
                                const parsedNum = Number(
                                  rawInput.replace(/\s+/g, '').replace(',', '.')
                                );
                                const liveDelta =
                                  form.statsPhaseTab === 'phase2' &&
                                  typeof startVal === 'number' &&
                                  rawInput.trim() !== '' &&
                                  Number.isFinite(parsedNum)
                                    ? Math.round((parsedNum - startVal) * 100) / 100
                                    : null;

                                return (
                                  <div key={metric.id} className="contest-field">
                                    <label className="contest-stat-label-row">
                                      <span>
                                        {cleanMetricLabel(metric.label)} · {metric.unit} *
                                      </span>
                                      {form.statsPhaseTab === 'phase2' &&
                                        typeof startVal === 'number' && (
                                          <span className="contest-start-hint">
                                            Start: {startVal} {metric.unit}
                                          </span>
                                        )}
                                    </label>
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      required
                                      placeholder={
                                        form.statsPhaseTab === 'phase1'
                                          ? `Aktuální hodnota v ${metric.unit}`
                                          : `Nová hodnota · cíl +${metric.threshold} ${metric.unit}`
                                      }
                                      value={rawInput}
                                      onChange={(e) =>
                                        updateForm(contest.id, {
                                          statsValues: {
                                            ...form.statsValues,
                                            [metric.id]: e.target.value,
                                          },
                                        })
                                      }
                                    />
                                    {liveDelta !== null && (
                                      <span
                                        className={`contest-live-delta ${
                                          liveDelta < 0
                                            ? 'neg'
                                            : liveDelta >= metric.threshold
                                              ? 'ok'
                                              : 'warn'
                                        }`}
                                      >
                                        {liveDelta < 0
                                          ? `Pozor: nižší než start: ${liveDelta} ${metric.unit}`
                                          : `Rozdíl: +${liveDelta} ${metric.unit} · cíl +${metric.threshold} ${metric.unit} ${liveDelta >= metric.threshold ? '✓' : ''}`}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}

                              {form.statsPhaseTab === 'phase1' && contest.requireContact && (
                                <div className="contest-field">
                                  <label>{contest.contactPrompt || 'Kontakt *'}</label>
                                  <input
                                    type="text"
                                    required
                                    maxLength={120}
                                    placeholder="Discord / Messenger..."
                                    value={form.contact}
                                    onChange={(e) =>
                                      updateForm(contest.id, { contact: e.target.value })
                                    }
                                  />
                                </div>
                              )}

                              {form.error && (
                                <div className="contest-form-error">
                                  <AlertCircle size={15} />
                                  <span>{form.error}</span>
                                </div>
                              )}

                              <div className="contest-form-actions">
                                <button
                                  type="submit"
                                  className="contest-primary-cta"
                                  disabled={
                                    form.submitting ||
                                    statsEnded ||
                                    Boolean(form.statsPhaseTab === 'phase1' && baselineClosed)
                                  }
                                >
                                  <Send size={15} />
                                  <span>
                                    {form.submitting
                                      ? 'Ukládám...'
                                      : form.statsPhaseTab === 'phase1'
                                        ? 'Uložit startovní stav'
                                        : 'Odeslat a vyhodnotit'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="contest-cancel-btn"
                                  onClick={() => setOpenFormId(null)}
                                  disabled={form.submitting}
                                >
                                  Zrušit
                                </button>
                              </div>
                            </form>
                          )
                        )}

                      {/* Template 3: INTERACTIVE BINGO BOARD */}
                      {contest.contestType === 'bingo' &&
                        contest.bingoConfig &&
                        (() => {
                          const bingoConfig = contest.bingoConfig;
                          const isSubmitted = Boolean(savedRecord);
                          if (!isSubmitted && invNotStarted) {
                            return (
                              <div className="contest-locked-window-box">
                                <Clock size={16} />
                                <span>
                                  Bingo soutěž se otevře {formatCzDate(contest.startDate)} (za{' '}
                                  {formatDurationCz(startMs - nowMs)}).
                                </span>
                              </div>
                            );
                          }
                          if (!isSubmitted && invEnded) {
                            return (
                              <div className="contest-locked-window-box ended">
                                <Clock size={16} />
                                <span>Čas pro odevzdání Bingo karty již vypršel.</span>
                              </div>
                            );
                          }

                          const progress =
                            isSubmitted && savedRecord?.bingoSubmission
                              ? {
                                  tileOrder: savedRecord.bingoSubmission.tileOrder,
                                  checkedIndices: savedRecord.bingoSubmission.checkedIndices,
                                }
                              : bingoProgressMap[contest.id] ||
                                readOrInitBingoProgress(contest.id, bingoConfig);

                          const centerIdx = getBingoCenterIndex(bingoConfig);
                          const evaluation = evaluateBingoBoard(
                            bingoConfig,
                            progress.checkedIndices
                          );
                          const checkedSet = new Set(progress.checkedIndices);
                          if (centerIdx !== null) checkedSet.add(centerIdx);
                          const tilesById = new Map(bingoConfig.tiles.map((t) => [t.id, t]));
                          const minCheckedCount = centerIdx !== null ? 1 : 0;
                          const remainingLines = Math.max(
                            0,
                            evaluation.requiredLines - evaluation.completedLines
                          );

                          return (
                            <div
                              className={`contest-bingo-wrapper ${isSubmitted ? 'is-locked' : ''} ${
                                evaluation.isWin ? 'is-bingo-won' : ''
                              }`}
                            >
                              <div className="contest-bingo-status-bar">
                                <div className="contest-bingo-status-text">
                                  <span className="contest-bingo-progress-metric">
                                    Splněno políček:{' '}
                                    <strong>
                                      {evaluation.totalChecked}/{evaluation.totalTiles}
                                    </strong>
                                    {bingoConfig.winMode !== 'blackout' && (
                                      <>
                                        {' '}
                                        • Řady:{' '}
                                        <strong>
                                          {evaluation.completedLines}/{evaluation.requiredLines}
                                        </strong>
                                      </>
                                    )}
                                  </span>
                                  {isSubmitted ? (
                                    <span className="contest-bingo-win-pill locked">
                                      <Lock size={12} />
                                      <span>Odeslaná karta (uzamčeno)</span>
                                    </span>
                                  ) : evaluation.isWin ? (
                                    <span className="contest-bingo-win-pill">
                                      🎉 BINGO! Můžeš odeslat přihlášku!
                                    </span>
                                  ) : null}
                                </div>

                                {!isSubmitted && (
                                  <button
                                    type="button"
                                    className="contest-bingo-reset-btn"
                                    onClick={() => handleResetBingoProgress(contest)}
                                    disabled={evaluation.totalChecked <= minCheckedCount}
                                    title="Vymazat odškrtnutá políčka (kromě FREE)"
                                  >
                                    <RotateCcw size={13} />
                                    <span>Resetovat odškrtnutí</span>
                                  </button>
                                )}
                              </div>

                              <div
                                className={`contest-bingo-grid size-${bingoConfig.gridSize}`}
                                role="grid"
                                aria-label={`Bingo karta ${bingoConfig.gridSize}×${bingoConfig.gridSize}`}
                              >
                                {progress.tileOrder.map((tileId, idx) => {
                                  const isFree = centerIdx !== null && idx === centerIdx;
                                  const isChecked = isFree || checkedSet.has(idx);
                                  const isWinningCell =
                                    evaluation.winningCellIndices.has(idx) ||
                                    (bingoConfig.winMode === 'blackout' && evaluation.isWin);
                                  const tileLabel = isFree
                                    ? 'FREE ★'
                                    : tilesById.get(tileId)?.label || `Úkol #${idx + 1}`;

                                  return (
                                    <button
                                      key={`${tileId}-${idx}`}
                                      type="button"
                                      className={`contest-bingo-cell ${
                                        isChecked ? 'is-checked' : ''
                                      } ${isFree ? 'is-free' : ''} ${
                                        isWinningCell ? 'is-winning-line' : ''
                                      } ${isSubmitted ? 'is-locked' : ''}`}
                                      onClick={() => handleToggleBingoTile(contest, idx)}
                                      disabled={isFree || isSubmitted}
                                      aria-pressed={isChecked}
                                      data-bingo-index={idx}
                                      data-bingo-free={isFree ? 'true' : 'false'}
                                      data-bingo-winning={isWinningCell ? 'true' : 'false'}
                                      title={tileLabel}
                                    >
                                      {isChecked && !isFree && (
                                        <span
                                          className="contest-bingo-check-badge"
                                          aria-hidden="true"
                                        >
                                          <Check size={10} strokeWidth={3} />
                                        </span>
                                      )}
                                      <span className="contest-bingo-cell-text">{tileLabel}</span>
                                    </button>
                                  );
                                })}
                              </div>

                              {!isSubmitted && (
                                <form
                                  className="contest-entry-form contest-bingo-form"
                                  onSubmit={(e) => handleBingoSubmit(e, contest)}
                                >
                                  <div className="contest-form-title">
                                    Odevzdání – Bingo soutěž
                                  </div>

                                  <div className="contest-bingo-form-row">
                                    <div className="contest-field">
                                      <label htmlFor={`bingo-trainer-${contest.id}`}>
                                        Trenérské jméno v Pokémon GO *
                                      </label>
                                      <input
                                        id={`bingo-trainer-${contest.id}`}
                                        type="text"
                                        required
                                        maxLength={40}
                                        placeholder="Např. AshKetchumCZ"
                                        value={form.trainerName}
                                        onChange={(e) =>
                                          updateForm(contest.id, { trainerName: e.target.value })
                                        }
                                      />
                                    </div>

                                    <div className="contest-field">
                                      <label htmlFor={`bingo-code-${contest.id}`}>
                                        Kód trenéra
                                      </label>
                                      <input
                                        id={`bingo-code-${contest.id}`}
                                        type="text"
                                        maxLength={16}
                                        placeholder="1234 5678 9012"
                                        value={form.trainerCode}
                                        onChange={(e) =>
                                          updateForm(contest.id, { trainerCode: e.target.value })
                                        }
                                      />
                                    </div>
                                  </div>

                                  {(contest.requireContact || contest.contactPrompt) && (
                                    <div className="contest-field">
                                      <label htmlFor={`bingo-contact-${contest.id}`}>
                                        {contest.contactPrompt || 'Kontakt – Discord / Messenger'}
                                        {contest.requireContact ? ' *' : ''}
                                      </label>
                                      <input
                                        id={`bingo-contact-${contest.id}`}
                                        type="text"
                                        required={Boolean(contest.requireContact)}
                                        maxLength={120}
                                        placeholder="Např. @nick na Discordu"
                                        value={form.contact}
                                        onChange={(e) =>
                                          updateForm(contest.id, { contact: e.target.value })
                                        }
                                      />
                                    </div>
                                  )}

                                  {!evaluation.isWin && (
                                    <p className="contest-bingo-submit-hint">
                                      {bingoConfig.winMode === 'blackout'
                                        ? `Pro odeslání odškrtni všechna políčka (zbývá ${
                                            evaluation.totalTiles - evaluation.totalChecked
                                          }).`
                                        : `Pro odeslání splň ještě ${remainingLines} ${
                                            remainingLines === 1
                                              ? 'řadu, sloupec nebo diagonálu'
                                              : remainingLines <= 4
                                                ? 'řady'
                                                : 'řad'
                                          }.`}
                                    </p>
                                  )}

                                  {form.error && (
                                    <div className="contest-form-error">
                                      <AlertCircle size={15} />
                                      <span>{form.error}</span>
                                    </div>
                                  )}

                                  <button
                                    type="submit"
                                    className={`contest-primary-cta ${
                                      evaluation.isWin ? 'contest-bingo-ready-cta' : ''
                                    }`}
                                    disabled={form.submitting || !evaluation.isWin}
                                  >
                                    <Trophy size={16} />
                                    <span>
                                      {form.submitting ? 'Odesílám Bingo...' : 'Odeslat Bingo'}
                                    </span>
                                  </button>
                                </form>
                              )}
                            </div>
                          );
                        })()}

                      {/* Classic Registration Form */}
                      {contest.contestType !== 'inventory_combo' &&
                        contest.contestType !== 'stats_delta' &&
                        contest.contestType !== 'bingo' &&
                        !savedRecord && (
                          !isFormOpen ? (
                            <button
                              type="button"
                              className="contest-primary-cta"
                              onClick={() => setOpenFormId(contest.id)}
                            >
                              <Send size={16} />
                              <span>Zapojit se do soutěže</span>
                            </button>
                          ) : (
                            <form
                              className="contest-entry-form"
                              onSubmit={(e) => handleClassicSubmit(e, contest)}
                            >
                              <div className="contest-form-title">Přihláška do soutěže</div>
                              <div className="contest-field">
                                <label>Trenérské jméno v Pokémon GO *</label>
                                <input
                                  type="text"
                                  required
                                  maxLength={40}
                                  placeholder="Např. AshKetchumCZ"
                                  value={form.trainerName}
                                  onChange={(e) =>
                                    updateForm(contest.id, { trainerName: e.target.value })
                                  }
                                />
                              </div>

                              <div className="contest-field">
                                <label>Kód trenéra</label>
                                <input
                                  type="text"
                                  maxLength={16}
                                  placeholder="1234 5678 9012"
                                  value={form.trainerCode}
                                  onChange={(e) =>
                                    updateForm(contest.id, { trainerCode: e.target.value })
                                  }
                                />
                              </div>

                              {(contest.requireAnswer || contest.answerPrompt) && (
                                <div className="contest-field">
                                  <label>
                                    {contest.answerPrompt || 'Soutěžní odpověď / tip'}
                                    {contest.requireAnswer ? ' *' : ''}
                                  </label>
                                  <textarea
                                    rows={2}
                                    required={Boolean(contest.requireAnswer)}
                                    maxLength={400}
                                    placeholder="Napiš svou odpověď..."
                                    value={form.answer}
                                    onChange={(e) =>
                                      updateForm(contest.id, { answer: e.target.value })
                                    }
                                  />
                                </div>
                              )}

                              {(contest.requireContact || contest.contactPrompt) && (
                                <div className="contest-field">
                                  <label>
                                    {contest.contactPrompt || 'Kontakt – Discord / Messenger'}
                                    {contest.requireContact ? ' *' : ''}
                                  </label>
                                  <input
                                    type="text"
                                    required={Boolean(contest.requireContact)}
                                    maxLength={120}
                                    placeholder="Např. @nick na Discordu"
                                    value={form.contact}
                                    onChange={(e) =>
                                      updateForm(contest.id, { contact: e.target.value })
                                    }
                                  />
                                </div>
                              )}

                              {form.error && (
                                <div className="contest-form-error">
                                  <AlertCircle size={15} />
                                  <span>{form.error}</span>
                                </div>
                              )}

                              <div className="contest-form-actions">
                                <button
                                  type="submit"
                                  className="contest-primary-cta"
                                  disabled={form.submitting}
                                >
                                  <Send size={15} />
                                  <span>
                                    {form.submitting ? 'Odesílám...' : 'Odeslat přihlášku'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="contest-cancel-btn"
                                  onClick={() => setOpenFormId(null)}
                                  disabled={form.submitting}
                                >
                                  Zrušit
                                </button>
                              </div>
                            </form>
                          )
                        )}
                    </div>
                  )}

                  {/* Schedule & Participants Meta Strip */}
                  <div className="contest-meta-strip">
                    {countdown && (
                      <span className="contest-meta-pill highlight">
                        <Clock size={13} />
                        <span>{countdown}</span>
                      </span>
                    )}
                    {contest.startDate && (
                      <span className="contest-meta-pill">
                        <Calendar size={13} />
                        <span>
                          {contest.contestType === 'stats_delta' ? '1. fáze do: ' : 'Od: '}
                          {formatCzDate(contest.startDate)}
                        </span>
                      </span>
                    )}
                    {contest.endDate && (
                      <span className="contest-meta-pill">
                        <Calendar size={13} />
                        <span>
                          {contest.contestType === 'stats_delta' ? '2. fáze do: ' : 'Do: '}
                          {formatCzDate(contest.endDate)}
                        </span>
                      </span>
                    )}
                    {contest.registrationEnabled && (
                      <span className="contest-meta-pill">
                        <ShieldCheck size={13} />
                        <span>
                          Ve slosování: {contest.qualifiedCount ?? contest.entryCount ?? 0}
                        </span>
                      </span>
                    )}
                  </div>

                  {contest.description && (
                    <div className="contest-description">
                      {contest.description.split('\n').map((line, idx) => (
                        <p key={idx}>{line}</p>
                      ))}
                    </div>
                  )}

                  {/* Template 1 Summary Strip: Inventory Combo Rules */}
                  {contest.contestType === 'inventory_combo' && contest.inventoryComboConfig && (
                    <div className="contest-info-box template-spec-box">
                      <div className="contest-info-box-title">
                        <ScanLine size={15} />
                        <span>Zadání Inventářové štafety</span>
                      </div>
                      <div className="contest-spec-pills">
                        <span className="contest-spec-pill accent">
                          {contest.inventoryComboConfig.ruleMode === 'alphabetical'
                            ? `Abecední postupka · ${contest.inventoryComboConfig.comboLength} po sobě`
                            : contest.inventoryComboConfig.ruleMode === 'word_cipher'
                              ? `Slovní šifra: ${contest.inventoryComboConfig.targetWord || 'POG'}`
                              : `Konkrétní Pokémoni: ${(contest.inventoryComboConfig.requiredPokemon || []).join(', ')}`}
                        </span>
                        {contest.inventoryComboConfig.requireAge0 && (
                          <span className="contest-spec-pill cyan">
                            Vyžadován filtr: age0
                          </span>
                        )}
                        <span className="contest-spec-pill">1 pokus na trenéra</span>
                      </div>
                    </div>
                  )}

                  {/* Template 2 Summary Strip: Stats Delta Thresholds */}
                  {contest.contestType === 'stats_delta' && contest.statsDeltaConfig && (
                    <div className="contest-info-box template-spec-box">
                      <div className="contest-info-box-title">
                        <BarChart3 size={15} />
                        <span>
                          Cílové rozdíly –{' '}
                          {contest.statsDeltaConfig.matchMode === 'min_count'
                            ? `splň alespoň ${contest.statsDeltaConfig.minMetricsRequired} z ${enabledStatsMetrics.length}`
                            : 'splň všechny'}
                        </span>
                      </div>
                      <div className="contest-stats-targets">
                        {enabledStatsMetrics.map((m) => (
                          <div key={m.id} className="contest-stat-target-pill">
                            <span>{cleanMetricLabel(m.label)}</span>
                            <strong>
                              +{m.threshold} {m.unit}
                            </strong>
                          </div>
                        ))}
                      </div>
                      {(contest.statsDeltaConfig.baselineDeadline || contest.statsDeltaConfig.finalOpenAt) && (
                        <div className="contest-phase-dates">
                          {contest.statsDeltaConfig.baselineDeadline && (
                            <span>
                              1. fáze – start do: {formatCzDate(contest.statsDeltaConfig.baselineDeadline)}
                            </span>
                          )}
                          {contest.statsDeltaConfig.finalOpenAt && (
                            <span>
                              2. fáze – cíl od: {formatCzDate(contest.statsDeltaConfig.finalOpenAt)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Template 3 Summary Strip: Bingo Config */}
                  {contest.contestType === 'bingo' && contest.bingoConfig && (
                    <div className="contest-info-box template-spec-box bingo-spec-box">
                      <div className="contest-info-box-title">
                        <Grid3X3 size={15} />
                        <span>Zadání Bingo soutěže</span>
                      </div>
                      <div className="contest-spec-pills">
                        <span className="contest-spec-pill accent">
                          Mřížka {contest.bingoConfig.gridSize}×{contest.bingoConfig.gridSize}
                        </span>
                        <span className="contest-spec-pill cyan">
                          {formatBingoWinCondition(contest.bingoConfig)}
                        </span>
                        {contest.bingoConfig.freeCenter &&
                          contest.bingoConfig.gridSize % 2 === 1 && (
                            <span className="contest-spec-pill gold">Střed zdarma (FREE)</span>
                          )}
                        {contest.bingoConfig.shufflePerTrainer && (
                          <span className="contest-spec-pill">Unikátní karta pro každého</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Prizes */}
                  {contest.prizes && contest.prizes.length > 0 && (
                    <div className="contest-info-box prizes-box">
                      <div className="contest-info-box-title">
                        <Gift size={15} />
                        <span>Odměny &amp; Ceny</span>
                      </div>
                      <ul className="contest-prizes-list">
                        {contest.prizes.map((prize, idx) => (
                          <li key={idx}>
                            <span className="prize-rank-pill">{idx + 1}.</span>
                            <span>{prize}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Rules */}
                  {contest.rules && contest.rules.length > 0 && (
                    <div className="contest-info-box rules-box">
                      <div className="contest-info-box-title">
                        <ScrollText size={15} />
                        <span>Pravidla soutěže</span>
                      </div>
                      <ul className="contest-rules-list">
                        {contest.rules.map((rule, idx) => (
                          <li key={idx}>{rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Optional Public Participants List (all trainers with current status) */}
                  {contest.showQualifiedList &&
                    (() => {
                      const participantList =
                        contest.participants && contest.participants.length > 0
                          ? contest.participants
                          : (contest.qualifiedTrainers || []).map((name) => ({
                              trainerName: name,
                              status: 'approved' as const,
                              statsPhase: undefined,
                            }));
                      if (participantList.length === 0) return null;
                      return (
                        <div className="contest-info-box qualified-box">
                          <div className="contest-info-box-title">
                            <Users size={15} />
                            <span>Zapojení trenéři · {participantList.length}</span>
                          </div>
                          <div className="contest-qualified-chips">
                            {participantList.map((p, idx) => {
                              const stateLabel =
                                p.status === 'approved'
                                  ? contest.contestType === 'registration'
                                    ? 'Přihlášen'
                                    : 'Splněno'
                                  : p.status === 'pending_review'
                                    ? p.statsPhase === 'baseline_only'
                                      ? 'Zapsán start'
                                      : 'Ke kontrole'
                                    : 'Nesplněno';
                              return (
                                <span
                                  key={`${p.trainerName}-${idx}`}
                                  className={`contest-qualified-chip status-${p.status}`}
                                >
                                  {p.status === 'approved' ? (
                                    <CheckCircle2 size={12} />
                                  ) : p.status === 'pending_review' ? (
                                    <Hourglass size={12} />
                                  ) : (
                                    <XCircle size={12} />
                                  )}
                                  <span>{p.trainerName}</span>
                                  <span className="contest-participant-state">· {stateLabel}</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                  {/* Announced Winners Showcase */}
                  {contest.winners && contest.winners.length > 0 && (
                    <div className="contest-winners-box">
                      <div className="contest-winners-header">
                        <Award size={16} />
                        <span className="gold-hundo-text">Vyhlášení výherci</span>
                      </div>
                      <div className="contest-winners-list">
                        {contest.winners.map((winner, idx) => (
                          <div key={winner.id || idx} className="contest-winner-row">
                            <span className={`winner-medal place-${winner.place || idx + 1}`}>
                              #{winner.place || idx + 1}
                            </span>
                            <div className="winner-info">
                              <span className="winner-name">{winner.trainerName}</span>
                              {winner.prize && <span className="winner-prize">{winner.prize}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(() => {
                    const safeExternalUrl = sanitizeExternalUrl(contest.externalUrl);
                    if (!safeExternalUrl) return null;
                    return (
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="contest-external-btn"
                      >
                        <span>{contest.externalUrlLabel || 'Více informací / Odkaz'}</span>
                        <ExternalLink size={15} />
                      </a>
                    );
                  })()}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
