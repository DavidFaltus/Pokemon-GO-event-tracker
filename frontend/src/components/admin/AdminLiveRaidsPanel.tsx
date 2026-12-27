'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Swords,
  RefreshCw,
  Plus,
  Zap,
  EyeOff,
  Trash2,
  X,
  Save,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../../config';
import type { Language } from '../../data/translations';
import { getPokemonIconUrl } from '../../utils/imageResolver';

interface AdminLiveRaidsPanelProps {
  token: string;
  lang: Language;
  onLiveCountChange?: (count: number) => void;
}

export const AdminLiveRaidsPanel: React.FC<AdminLiveRaidsPanelProps> = ({
  token,
  lang,
  onLiveCountChange,
}) => {
  const isCs = lang === 'cs';
  const [liveRaidBosses, setLiveRaidBosses] = useState<any[]>([]);
  const [raidOverrides, setRaidOverrides] = useState<any[]>([]);
  const [raidReconciliation, setRaidReconciliation] = useState<any | null>(null);
  const [raidTimerArmedFor, setRaidTimerArmedFor] = useState<string | null>(null);
  const [raidsLoading, setRaidsLoading] = useState<boolean>(false);
  const [raidsRefreshing, setRaidsRefreshing] = useState<boolean>(false);
  const [raidMsg, setRaidMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [showRaidModal, setShowRaidModal] = useState<boolean>(false);
  const [raidFormName, setRaidFormName] = useState<string>('');
  const [raidFormTier, setRaidFormTier] = useState<string>('5');
  const [raidFormCanBeShiny, setRaidFormCanBeShiny] = useState<boolean>(true);
  const [raidFormCpRange, setRaidFormCpRange] = useState<string>('');
  const [raidFormBoostedCpRange, setRaidFormBoostedCpRange] = useState<string>('');
  const [raidFormWeather, setRaidFormWeather] = useState<string>('');
  const [raidFormTypes, setRaidFormTypes] = useState<string>('');
  const [raidFormPlayers, setRaidFormPlayers] = useState<string>('');

  const fetchRaidData = useCallback(async () => {
    if (!token) return;
    setRaidsLoading(true);
    try {
      const res = await apiFetch('/api/admin/raids', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const live = data.live || [];
        setLiveRaidBosses(live);
        onLiveCountChange?.(live.length);
        setRaidOverrides(data.overrides || []);
        setRaidReconciliation(data.reconciliation || null);
        setRaidTimerArmedFor(data.timerArmedFor || null);
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err?.message || 'Failed to load raids' });
    } finally {
      setRaidsLoading(false);
    }
  }, [token, onLiveCountChange]);

  useEffect(() => {
    fetchRaidData();
  }, [fetchRaidData]);

  const handleRefreshRaids = async () => {
    setRaidsRefreshing(true);
    setRaidMsg(null);
    try {
      const res = await apiFetch('/api/admin/raids/reconcile', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const live = data.live || [];
        setLiveRaidBosses(live);
        onLiveCountChange?.(live.length);
        if (Array.isArray(data.overrides)) setRaidOverrides(data.overrides);
        setRaidReconciliation(data.reconciliation || null);
        setRaidTimerArmedFor(data.timerArmedFor || null);
        const addedCount = data.reconciliation?.added?.length ?? 0;
        const removedCount = data.reconciliation?.removed?.length ?? 0;
        setRaidMsg({
          type: 'success',
          text: isCs
            ? `Raid bossové porovnáni a synchronizováni (${live.length} aktivních, +${addedCount} doplněno, -${removedCount} odstraněno).`
            : `Raid bosses reconciled & synced (${live.length} active, +${addedCount} added, -${removedCount} removed).`,
        });
      } else {
        setRaidMsg({ type: 'error', text: data.error || 'Failed to refresh raids' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err?.message || 'Refresh failed' });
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
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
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
          isCustom: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const live = data.live || [];
        setLiveRaidBosses(live);
        onLiveCountChange?.(live.length);
        setRaidOverrides(data.overrides || []);
        setRaidMsg({
          type: 'success',
          text: !isCurrentlyDeleted
            ? isCs
              ? `Boss "${boss.name}" byl skryt.`
              : `Boss "${boss.name}" hidden.`
            : isCs
              ? `Boss "${boss.name}" byl opět zobrazen.`
              : `Boss "${boss.name}" restored.`,
        });
      } else {
        setRaidMsg({ type: 'error', text: data.error || 'Operation failed' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err?.message || 'Operation failed' });
    }
  };

  const handleDeleteRaidOverride = async (name: string, tier: string) => {
    setRaidMsg(null);
    try {
      const res = await apiFetch(
        `/api/admin/raids/override/${encodeURIComponent(name)}/${encodeURIComponent(tier)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        const live = data.live || [];
        setLiveRaidBosses(live);
        onLiveCountChange?.(live.length);
        setRaidOverrides(data.overrides || []);
        setRaidMsg({ type: 'success', text: isCs ? 'Override byl odstraněn.' : 'Override removed.' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err?.message || 'Delete failed' });
    }
  };

  const handleSaveCustomRaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!raidFormName.trim()) return;

    setRaidMsg(null);
    try {
      const weatherArray = raidFormWeather.split(',').map((s) => s.trim()).filter(Boolean);
      const typesArray = raidFormTypes.split(',').map((s) => s.trim()).filter(Boolean);

      const res = await apiFetch('/api/admin/raids/override', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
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
          isCustom: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const live = data.live || [];
        setLiveRaidBosses(live);
        onLiveCountChange?.(live.length);
        setRaidOverrides(data.overrides || []);
        setShowRaidModal(false);
        setRaidFormName('');
        setRaidFormCpRange('');
        setRaidFormBoostedCpRange('');
        setRaidFormWeather('');
        setRaidFormTypes('');
        setRaidFormPlayers('');
        setRaidMsg({
          type: 'success',
          text: isCs ? `Raid boss "${raidFormName}" byl přidán!` : `Raid boss "${raidFormName}" added!`,
        });
      } else {
        setRaidMsg({ type: 'error', text: data.error || 'Failed to save custom raid boss' });
      }
    } catch (err: any) {
      setRaidMsg({ type: 'error', text: err?.message || 'Save failed' });
    }
  };

  return (
    <div className="admin-workspace-stack">
      {/* Action Header */}
      <div className="admin-panel-header">
        <div>
          <h3 className="admin-panel-title">
            <Swords size={20} style={{ color: '#4FC3F7' }} />
            <span>{isCs ? 'Aktivní Raid Bossové & Synchronizace' : 'Active Raid Bosses & Reconciliation'}</span>
            <span className="admin-count-pill">{liveRaidBosses.length}</span>
          </h3>
          <p className="admin-panel-subtitle">
            {isCs
              ? 'Okamžitá synchronizace raid lineupu, skrytí bosse nebo ruční přidání vlastního raid bosse.'
              : 'Manage active raid bosses, reconcile live rotations, or add custom overrides.'}
          </p>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="admin-btn btn-secondary"
            onClick={handleRefreshRaids}
            disabled={raidsRefreshing}
          >
            <RefreshCw size={15} className={raidsRefreshing ? 'spin-icon' : ''} />
            <span>{isCs ? 'Pročistit & Obnovit Raidy' : 'Refresh & Reconcile'}</span>
          </button>
          <button
            type="button"
            className="admin-btn btn-primary"
            onClick={() => setShowRaidModal(true)}
          >
            <Plus size={15} />
            <span>{isCs ? 'Přidat Raid Bosse' : 'Add Raid Boss'}</span>
          </button>
        </div>
      </div>

      {/* Live JSON Reconciliation & Scheduled Timer Panel */}
      {raidReconciliation && (
        <div className="admin-reconcile-banner">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {isCs ? 'Live JSON Sync & Časovače:' : 'Live JSON Sync & Timers:'}
              </span>
              <span className="admin-pill-badge info">
                {String(raidReconciliation.upstreamSource || 'none').toUpperCase()} ({raidReconciliation.upstreamCount ?? 0})
              </span>
              <span className="admin-pill-badge success">
                +{raidReconciliation.added?.length ?? 0} {isCs ? 'doplněno' : 'added'}
              </span>
              <span className="admin-pill-badge danger">
                -{raidReconciliation.removed?.length ?? 0} {isCs ? 'odstraněno' : 'removed'}
              </span>
            </div>
            {raidReconciliation.nextTransitionAt && (
              <span className="admin-reconcile-timer">
                ⏰ {isCs ? 'Další automatická změna:' : 'Next auto-transition:'}{' '}
                {new Date(raidReconciliation.nextTransitionAt).toLocaleString(isCs ? 'cs-CZ' : 'en-US')}
                {raidReconciliation.nextTransitionReason ? ` (${raidReconciliation.nextTransitionReason})` : ''}
                {raidTimerArmedFor ? ' ✓' : ''}
              </span>
            )}
          </div>

          {Array.isArray(raidReconciliation.upcoming) && raidReconciliation.upcoming.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', fontSize: '0.75rem' }}>
              <strong style={{ color: 'var(--text-secondary)' }}>
                {isCs ? 'Naplánované nadcházející:' : 'Scheduled upcoming:'}
              </strong>
              {raidReconciliation.upcoming.slice(0, 6).map((up: any, i: number) => (
                <span key={`${up.name}-${up.tier}-${i}`} className="admin-upcoming-chip">
                  {up.name} ({String(up.tier).toUpperCase()}) · {String(up.startTime || '').slice(0, 10)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {raidMsg && (
        <div className={`admin-status-banner ${raidMsg.type}`}>
          {raidMsg.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
          <span>{raidMsg.text}</span>
        </div>
      )}

      {raidsLoading ? (
        <div className="admin-empty-box">
          <RefreshCw size={22} className="spin-icon" />
          <p>{isCs ? 'Načítání raid bossů...' : 'Loading raid bosses...'}</p>
        </div>
      ) : (
        <div className="admin-workspace-stack">
          <div>
            <h4 className="admin-section-subheading">
              <Zap size={15} style={{ color: '#eab308' }} />
              <span>{isCs ? 'Aktuálně Zobrazovaní Raid Bossové' : 'Currently Active Raid Bosses'}</span>
              <span className="admin-count-pill">{liveRaidBosses.length}</span>
            </h4>

            {liveRaidBosses.length === 0 ? (
              <div className="admin-empty-box">
                {isCs
                  ? 'Žádní raid bossové nebyli nalezeni. Klikněte na tlačítko Obnovit Raidy.'
                  : 'No active raid bosses found. Click Refresh & Reconcile.'}
              </div>
            ) : (
              <div className="admin-cards-grid">
                {liveRaidBosses.map((boss: any, idx: number) => {
                  const iconUrl = boss.image || getPokemonIconUrl(boss.name);
                  return (
                    <div key={`${boss.name}-${boss.tier}-${idx}`} className="admin-subcard">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="admin-boss-avatar">
                          <img
                            src={iconUrl}
                            alt={boss.name}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/images/items/poke-ball.svg';
                            }}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span className="admin-subcard-title">{boss.name}</span>
                            {boss.canBeShiny && <span title="Shiny available">✨</span>}
                          </div>
                          <div style={{ marginTop: '4px' }}>
                            <span
                              className="admin-tier-badge"
                              style={{
                                background:
                                  boss.tier === 'mega'
                                    ? 'linear-gradient(135deg, #ec4899, #8b5cf6)'
                                    : String(boss.tier).includes('shadow')
                                      ? 'linear-gradient(135deg, #7c3aed, #4c1d95)'
                                      : 'rgba(56, 189, 248, 0.2)',
                                color:
                                  boss.tier === 'mega' || String(boss.tier).includes('shadow')
                                    ? '#ffffff'
                                    : '#38bdf8',
                              }}
                            >
                              Tier {String(boss.tier).toUpperCase()}
                            </span>
                          </div>
                        </div>
                      </div>

                      {(boss.cpRange || boss.boostedCpRange) && (
                        <div className="admin-boss-cp-box">
                          {boss.cpRange && (
                            <div>
                              <strong>CP:</strong> {boss.cpRange}
                            </div>
                          )}
                          {boss.boostedCpRange && (
                            <div>
                              <strong>Weather Boosted:</strong> {boss.boostedCpRange}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        className="admin-btn btn-secondary admin-btn-compact"
                        onClick={() => handleToggleHideRaid(boss, false)}
                      >
                        <EyeOff size={13} />
                        <span>{isCs ? 'Skrýt' : 'Hide'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Custom Overrides & Blacklisted Bosses */}
          {raidOverrides.length > 0 && (
            <div>
              <h4 className="admin-section-subheading">
                <EyeOff size={15} style={{ color: '#ef4444' }} />
                <span>{isCs ? 'Vlastní Úpravy a Skrytí (Blacklist)' : 'Custom Overrides & Hidden Bosses'}</span>
                <span className="admin-count-pill">{raidOverrides.length}</span>
              </h4>
              <div className="admin-cards-grid">
                {raidOverrides.map((override: any, idx: number) => (
                  <div
                    key={`override-${override.name}-${override.tier}-${idx}`}
                    className={`admin-subcard admin-override-card ${override.isDeleted ? 'deleted' : 'custom'}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <img
                        src={override.image || getPokemonIconUrl(override.name)}
                        alt={override.name}
                        className="admin-icon-thumb"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/images/items/poke-ball.svg';
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="admin-subcard-title">{override.name}</div>
                        <div className="admin-muted-text" style={{ fontSize: '0.74rem' }}>
                          Tier: {override.tier} •{' '}
                          {override.isDeleted ? (isCs ? 'SKRYTÝ' : 'HIDDEN') : isCs ? 'VLASTNÍ' : 'CUSTOM'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="admin-btn btn-danger admin-btn-compact"
                      onClick={() => handleDeleteRaidOverride(override.name, override.tier)}
                    >
                      <Trash2 size={13} />
                      <span>{isCs ? 'Smazat' : 'Delete'}</span>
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
        <div className="admin-modal-overlay">
          <div className="admin-modal-dialog">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 className="admin-panel-title" style={{ fontSize: '1.08rem' }}>
                <Plus size={18} style={{ color: '#4FC3F7' }} />
                <span>{isCs ? 'Přidat Vlastního Raid Bosse' : 'Add Custom Raid Boss'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowRaidModal(false)}
                aria-label="Close modal"
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCustomRaid} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-field">
                <label>{isCs ? 'Jméno Pokémona *' : 'Pokémon Name *'}</label>
                <input
                  type="text"
                  className="admin-input"
                  value={raidFormName}
                  onChange={(e) => setRaidFormName(e.target.value)}
                  placeholder="e.g. Rayquaza, Necrozma"
                  required
                />
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label>Tier *</label>
                  <select className="admin-select" value={raidFormTier} onChange={(e) => setRaidFormTier(e.target.value)}>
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

                <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                  <label className="checkbox-label" style={{ marginTop: 0 }}>
                    <input
                      type="checkbox"
                      id="canBeShinyCheck"
                      checked={raidFormCanBeShiny}
                      onChange={(e) => setRaidFormCanBeShiny(e.target.checked)}
                    />
                    <span className="checkbox-text">Shiny ✨</span>
                  </label>
                </div>
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label>CP Range ({isCs ? 'Normální' : 'Normal'})</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={raidFormCpRange}
                    onChange={(e) => setRaidFormCpRange(e.target.value)}
                    placeholder="e.g. 2100 - 2195"
                  />
                </div>
                <div className="form-field">
                  <label>CP Range (Boosted)</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={raidFormBoostedCpRange}
                    onChange={(e) => setRaidFormBoostedCpRange(e.target.value)}
                    placeholder="e.g. 2625 - 2744"
                  />
                </div>
              </div>

              <div className="form-field">
                <label>{isCs ? 'Počasí (Weather Boosts, oddělené čárkou)' : 'Weather Boosts (comma-separated)'}</label>
                <input
                  type="text"
                  className="admin-input"
                  value={raidFormWeather}
                  onChange={(e) => setRaidFormWeather(e.target.value)}
                  placeholder="e.g. Windy, Dragon"
                />
              </div>

              <div className="form-field">
                <label>{isCs ? 'Typy (oddělené čárkou)' : 'Types (comma-separated)'}</label>
                <input
                  type="text"
                  className="admin-input"
                  value={raidFormTypes}
                  onChange={(e) => setRaidFormTypes(e.target.value)}
                  placeholder="e.g. Dragon, Flying"
                />
              </div>

              <div className="form-field">
                <label>{isCs ? 'Doporučený počet hráčů (volitelné)' : 'Recommended Players (optional)'}</label>
                <input
                  type="text"
                  className="admin-input"
                  value={raidFormPlayers}
                  onChange={(e) => setRaidFormPlayers(e.target.value)}
                  placeholder="e.g. 1-2 hráči (Duo), 3-5 hráčů"
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="admin-btn btn-secondary" onClick={() => setShowRaidModal(false)}>
                  {isCs ? 'Zrušit' : 'Cancel'}
                </button>
                <button type="submit" className="admin-btn btn-primary">
                  <Save size={15} />
                  <span>{isCs ? 'Uložit Raid Bosse' : 'Save Raid Boss'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
