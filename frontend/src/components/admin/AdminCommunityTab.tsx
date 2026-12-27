'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  Gamepad2,
  Trophy,
  RefreshCw,
  Download,
  Upload,
  Trash2,
  CheckCircle,
  AlertTriangle,
  ExternalLink,
  Search,
} from 'lucide-react';
import { apiFetch } from '../../config';
import type { Language } from '../../data/translations';
import { AdminPokedleStatsTab } from '../AdminPokedleStatsTab';

export type CommunitySubTab = 'friends' | 'pokedle';

interface AdminCommunityTabProps {
  token: string;
  lang: Language;
  activeSubTab: CommunitySubTab;
  onSubTabChange: (tab: CommunitySubTab) => void;
  onFriendsCountChange?: (count: number) => void;
}

const COMMUNITY_I18N: Record<Language, {
  subFriends: string;
  subPokedle: string;
  contestTitle: string;
  contestDesc: string;
  contestBtn: string;
  friendsTitle: string;
  friendsDesc: string;
  gcsActive: string;
  localMode: string;
  syncCloud: string;
  exportJson: string;
  importJson: string;
  searchPlaceholder: string;
  loadingFriends: string;
  noFriends: string;
  deleteBtn: string;
  deletedMsg: (code: string) => string;
  invalidJson: string;
  importedMsg: (added: number, total: number) => string;
}> = {
  cs: {
    subFriends: 'Friend Kódy',
    subPokedle: 'PoGoDle Analytika',
    contestTitle: 'Administrace lokálních soutěží',
    contestDesc: 'Správa lokálních soutěží, účastníků, QR kódů, Binga a losování výherců (/cs/soutez/admin).',
    contestBtn: 'Otevřít Soutěže',
    friendsTitle: 'Správa Friend Kódů',
    friendsDesc: 'Moderace trvale uložených Friend kódů trenérů a JSON zálohování.',
    gcsActive: 'GCS Aktivní',
    localMode: 'Lokální diskový režim (Dev)',
    syncCloud: 'Obnovit z Cloudu',
    exportJson: 'Export JSON',
    importJson: 'Import JSON',
    searchPlaceholder: 'Hledat podle jména trenéra, kódu, země nebo Vivillona...',
    loadingFriends: 'Načítám Friend kódy z cloudu...',
    noFriends: 'V databázi zatím nejsou žádné Friend kódy.',
    deleteBtn: 'Smazat',
    deletedMsg: (code) => `Kód ${code} byl smazán.`,
    invalidJson: 'Neplatný JSON formát pro Friend kódy.',
    importedMsg: (added, total) => `Úspěšně nahráno! Přidáno ${added} nových kódů (celkem ${total}).`,
  },
  en: {
    subFriends: 'Friend Codes',
    subPokedle: 'PoGoDle Analytics',
    contestTitle: 'Local Contests Administration',
    contestDesc: 'Manage local community contests, entries, QR codes, Bingo, and winner raffles (/cs/soutez/admin).',
    contestBtn: 'Open Contests',
    friendsTitle: 'Friend Codes Moderation',
    friendsDesc: 'Review permanently stored Trainer Friend Codes, delete invalid entries, and manage JSON backups.',
    gcsActive: 'GCS Active',
    localMode: 'Local Disk Mode (Dev)',
    syncCloud: 'Sync from Cloud',
    exportJson: 'Export JSON',
    importJson: 'Import JSON',
    searchPlaceholder: 'Search by trainer name, code, country, or Vivillon...',
    loadingFriends: 'Loading friend codes from cloud...',
    noFriends: 'No friend codes in database yet.',
    deleteBtn: 'Delete',
    deletedMsg: (code) => `Trainer code ${code} deleted.`,
    invalidJson: 'Invalid JSON format for Friend codes.',
    importedMsg: (added, total) => `Imported successfully! Added ${added} new codes (${total} total).`,
  },
  ja: {
    subFriends: 'フレンドコード',
    subPokedle: 'PoGoDle 統計',
    contestTitle: 'ローカルコンテスト管理',
    contestDesc: 'コミュニティコンテスト、参加者、QRコード、ビンゴ、抽選を管理します (/cs/soutez/admin)。',
    contestBtn: 'コンテスト管理を開く',
    friendsTitle: 'フレンドコード管理',
    friendsDesc: '保存されたフレンドコードの確認、削除、JSONバックアップを管理します。',
    gcsActive: 'GCS 有効',
    localMode: 'ローカルディスクモード (Dev)',
    syncCloud: 'クラウド同期',
    exportJson: 'JSON エクスポート',
    importJson: 'JSON インポート',
    searchPlaceholder: 'トレーナー名・コード・国・ビビヨンで検索...',
    loadingFriends: 'フレンドコードを読み込み中...',
    noFriends: 'フレンドコードはまだ登録されていません。',
    deleteBtn: '削除',
    deletedMsg: (code) => `コード ${code} を削除しました。`,
    invalidJson: 'フレンドコードのJSON形式が無効です。',
    importedMsg: (added, total) => `インポート完了: ${added} 件追加（合計 ${total} 件）。`,
  },
  ru: {
    subFriends: 'Коды друзей',
    subPokedle: 'Аналитика PoGoDle',
    contestTitle: 'Управление локальными конкурсами',
    contestDesc: 'Управление конкурсами, участниками, QR-кодами, Бинго и розыгрышами (/cs/soutez/admin).',
    contestBtn: 'Открыть конкурсы',
    friendsTitle: 'Модерация кодов друзей',
    friendsDesc: 'Просмотр сохранённых кодов тренеров, удаление и резервное копирование JSON.',
    gcsActive: 'GCS активен',
    localMode: 'Локальный диск (Dev)',
    syncCloud: 'Обновить из облака',
    exportJson: 'Экспорт JSON',
    importJson: 'Импорт JSON',
    searchPlaceholder: 'Поиск по имени тренера, коду, стране или Вивиллону...',
    loadingFriends: 'Загрузка кодов друзей...',
    noFriends: 'В базе пока нет кодов друзей.',
    deleteBtn: 'Удалить',
    deletedMsg: (code) => `Код ${code} удалён.`,
    invalidJson: 'Некорректный JSON-формат для кодов друзей.',
    importedMsg: (added, total) => `Импорт завершён! Добавлено ${added} (всего ${total}).`,
  },
};

export const AdminCommunityTab: React.FC<AdminCommunityTabProps> = ({
  token,
  lang,
  activeSubTab,
  onSubTabChange,
  onFriendsCountChange,
}) => {
  const t = COMMUNITY_I18N[lang] || COMMUNITY_I18N.en;
  const [friendsList, setFriendsList] = useState<any[]>([]);
  const [friendsLoading, setFriendsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [gcsStatus, setGcsStatus] = useState<any>(null);
  const [friendsMsg, setFriendsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchAdminFriends = useCallback(async () => {
    if (!token) return;
    setFriendsLoading(true);
    try {
      const res = await apiFetch('/api/admin/friends', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const list = data.listings || [];
        setFriendsList(list);
        onFriendsCountChange?.(list.length);
        if (data.gcsStatus) setGcsStatus(data.gcsStatus);
      }
    } catch (err: any) {
      setFriendsMsg({ type: 'error', text: err?.message || 'Failed to load friend codes' });
    } finally {
      setFriendsLoading(false);
    }
  }, [token, onFriendsCountChange]);

  useEffect(() => {
    if (activeSubTab === 'friends') {
      fetchAdminFriends();
    }
  }, [activeSubTab, fetchAdminFriends]);

  const handleDeleteFriend = async (trainerCode: string) => {
    const clean = trainerCode.replace(/\D/g, '');
    try {
      const res = await apiFetch(`/api/admin/friends/${clean}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const list = data.listings || [];
        setFriendsList(list);
        onFriendsCountChange?.(list.length);
        setFriendsMsg({ type: 'success', text: t.deletedMsg(trainerCode) });
      } else {
        setFriendsMsg({ type: 'error', text: data.error || 'Failed to delete friend code' });
      }
    } catch (err: any) {
      setFriendsMsg({ type: 'error', text: err?.message || 'Delete failed' });
    }
  };

  const handleExportFriendsJson = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), total: friendsList.length, listings: friendsList }, null, 2)],
      { type: 'application/json' }
    );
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
      const listingsToImport = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.listings)
          ? parsed.listings
          : null;
      if (!listingsToImport) {
        setFriendsMsg({ type: 'error', text: t.invalidJson });
        return;
      }
      const res = await apiFetch('/api/admin/friends/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ listings: listingsToImport, mode: 'merge' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const list = data.listings || [];
        setFriendsList(list);
        onFriendsCountChange?.(list.length);
        if (data.gcsStatus) setGcsStatus(data.gcsStatus);
        setFriendsMsg({ type: 'success', text: t.importedMsg(data.added ?? 0, data.total ?? list.length) });
      } else {
        setFriendsMsg({ type: 'error', text: data.error || 'Import failed' });
      }
    } catch (err: any) {
      setFriendsMsg({ type: 'error', text: err?.message || 'Import error' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const filteredFriends = friendsList.filter((f: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      f.trainerName?.toLowerCase().includes(q) ||
      f.trainerCode?.toLowerCase().includes(q) ||
      f.country?.toLowerCase().includes(q) ||
      f.vivillonPattern?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="admin-workspace-stack">
      {/* Sub-tab bar + Contest Admin Shortcut */}
      <div className="admin-subtab-bar-row">
        <div className="admin-subtab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'friends'}
            className={`admin-subtab-btn ${activeSubTab === 'friends' ? 'active' : ''}`}
            onClick={() => onSubTabChange('friends')}
          >
            <Users size={15} />
            <span>{t.subFriends}</span>
            {friendsList.length > 0 && <span className="admin-count-pill">{friendsList.length}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'pokedle'}
            className={`admin-subtab-btn ${activeSubTab === 'pokedle' ? 'active' : ''}`}
            onClick={() => onSubTabChange('pokedle')}
          >
            <Gamepad2 size={15} />
            <span>{t.subPokedle}</span>
          </button>
        </div>

        <a
          href="/cs/soutez/admin"
          target="_blank"
          rel="noopener noreferrer"
          className="admin-contest-shortcut-card"
        >
          <Trophy size={16} className="admin-contest-icon" />
          <div className="admin-contest-shortcut-text">
            <strong>{t.contestTitle}</strong>
            <span>{t.contestDesc}</span>
          </div>
          <span className="admin-contest-shortcut-cta">
            {t.contestBtn}
            <ExternalLink size={13} />
          </span>
        </a>
      </div>

      {/* Friends Sub-tab */}
      {activeSubTab === 'friends' && (
        <div className="admin-workspace-stack">
          <div className="admin-panel-header">
            <div>
              <h3 className="admin-panel-title">
                <Users size={20} style={{ color: '#38bdf8' }} />
                <span>{t.friendsTitle}</span>
                <span className="admin-count-pill">{friendsList.length}</span>
              </h3>
              <p className="admin-panel-subtitle">{t.friendsDesc}</p>
              {gcsStatus && (
                <div className="admin-inline-meta">
                  <span className={`admin-pill-badge ${gcsStatus.enabled ? 'success' : 'warning'}`}>
                    {gcsStatus.enabled
                      ? `☁️ ${t.gcsActive} (${gcsStatus.bucketName || 'bucket'})`
                      : `💾 ${t.localMode}`}
                  </span>
                  {gcsStatus.lastSyncAt && (
                    <span className="admin-muted-text">
                      Sync: {new Date(gcsStatus.lastSyncAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="admin-header-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={handleImportFriendsJson}
              />
              <button
                type="button"
                className="admin-btn btn-secondary"
                onClick={fetchAdminFriends}
                disabled={friendsLoading}
              >
                <RefreshCw size={14} className={friendsLoading ? 'spin-icon' : ''} />
                <span>{t.syncCloud}</span>
              </button>
              <button
                type="button"
                className="admin-btn btn-secondary"
                onClick={handleExportFriendsJson}
                disabled={friendsList.length === 0}
              >
                <Download size={14} />
                <span>{t.exportJson}</span>
              </button>
              <button
                type="button"
                className="admin-btn btn-primary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                <span>{t.importJson}</span>
              </button>
            </div>
          </div>

          {friendsMsg && (
            <div className={`admin-status-banner ${friendsMsg.type}`}>
              {friendsMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              <span>{friendsMsg.text}</span>
            </div>
          )}

          <div className="search-box-container" style={{ maxWidth: '440px' }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="admin-search-input"
            />
          </div>

          {friendsLoading ? (
            <div className="admin-empty-box">
              <RefreshCw size={22} className="spin-icon" />
              <p>{t.loadingFriends}</p>
            </div>
          ) : filteredFriends.length === 0 ? (
            <div className="admin-empty-box">
              <p>{t.noFriends}</p>
            </div>
          ) : (
            <div className="admin-cards-grid">
              {filteredFriends.map((item: any) => (
                <div key={item.id || item.trainerCode} className="admin-subcard">
                  <div className="admin-subcard-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-subcard-title">{item.trainerName}</div>
                      <div className="admin-friend-code">{item.trainerCode}</div>
                    </div>
                    <button
                      type="button"
                      className="admin-btn btn-danger admin-btn-compact"
                      onClick={() => handleDeleteFriend(item.trainerCode)}
                    >
                      <Trash2 size={13} />
                      <span>{t.deleteBtn}</span>
                    </button>
                  </div>
                  <div className="admin-muted-text" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <span>🦋 {item.vivillonPattern}</span>
                    <span>• 🛡️ {item.team}</span>
                    {item.country && <span>• 📍 {item.country}</span>}
                  </div>
                  {item.note && <div className="admin-friend-note">“{item.note}”</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PoGoDle Stats Sub-tab */}
      {activeSubTab === 'pokedle' && <AdminPokedleStatsTab token={token} lang={lang} />}
    </div>
  );
};
