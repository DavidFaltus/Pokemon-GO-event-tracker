'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Play,
  Pause,
  FlaskConical,
  RefreshCw,
  Send,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Clock,
  Film,
  Image as ImageIcon,
  ExternalLink,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../config';
import type { Language } from '../data/translations';
import type { EventData } from './EventCard';

type SocialChannelKey = 'instagram_en' | 'tiktok_en' | 'x_en' | 'x_ja';
type SocialAutopostMode = 'dry_run' | 'live' | 'paused';

interface SocialAutomationConfig {
  mode: SocialAutopostMode;
  enabledChannels: Record<SocialChannelKey, boolean>;
  maxDailyPerChannel: Record<SocialChannelKey, number>;
  tiktokPublishMode: 'inbox' | 'direct';
  xOmitUrlInTweet: boolean;
  autoTriggerGitHubRender: boolean;
  updatedAt: string;
}

interface ChannelCredStatus {
  channel: SocialChannelKey;
  platform: string;
  lang: string;
  configured: boolean;
  missingEnvVars: string[];
  connectedUsername?: string | null;
  accountId?: string | null;
}

interface SocialPostJob {
  id: string;
  eventID: string;
  eventName: string;
  channel: SocialChannelKey;
  lang: string;
  wave: string;
  mediaFormat: string;
  status: string;
  scheduledFor: string;
  copyText: string;
  targetUrl: string;
  mediaUrls: string[];
  videoUrl: string | null;
  qualityScore: number;
  attempts: number;
  lastError: string | null;
  remotePostId: string | null;
  remotePostUrl: string | null;
  dryRunSimulated?: boolean;
  publishedAt: string | null;
}

interface SocialStatusPayload {
  config: SocialAutomationConfig;
  credentials: ChannelCredStatus[];
  counts: Record<string, number>;
  lastPlannedAt: string | null;
  lastProcessedAt: string | null;
  lastRenderDispatchAt: string | null;
  githubDispatchConfigured: boolean;
  workerSecretConfigured: boolean;
  jobs: SocialPostJob[];
}

interface AdminSocialAutomationTabProps {
  token: string;
  lang: Language;
  events: EventData[];
}

const CHANNEL_LABELS: Record<SocialChannelKey, string> = {
  instagram_en: 'Instagram (EN • 4:5 Carousel)',
  tiktok_en: 'TikTok (EN • Format B Video)',
  x_en: 'X / Twitter (EN • Format B Video)',
  x_ja: 'X / Twitter (JA • 日本語 Format B Video)',
};

export const AdminSocialAutomationTab: React.FC<AdminSocialAutomationTabProps> = ({
  token,
  lang,
  events,
}) => {
  const [status, setStatus] = useState<SocialStatusPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [selectedWave, setSelectedWave] = useState<'breaking' | 'pre_event'>('pre_event');
  const [igManualToken, setIgManualToken] = useState<string>('');

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  );

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/social/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load social status');
      setStatus(data);
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Error loading social automation status' });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0].eventID);
    }
  }, [events, selectedEventId]);

  const updateConfig = async (patch: Partial<SocialAutomationConfig>) => {
    setBusyAction('config');
    setNotice(null);
    try {
      const res = await apiFetch('/api/admin/social/config', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Config update failed');
      setNotice({ tone: 'ok', text: lang === 'cs' ? 'Konfigurace uložena.' : 'Configuration saved.' });
      await loadStatus();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Config update error' });
    } finally {
      setBusyAction(null);
    }
  };

  const runAction = async (
    actionKey: string,
    url: string,
    body?: any,
    method: 'POST' | 'DELETE' = 'POST'
  ) => {
    setBusyAction(actionKey);
    setNotice(null);
    try {
      const res = await apiFetch(url, {
        method,
        headers: authHeaders(),
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Action failed');
      setNotice({
        tone: 'ok',
        text:
          data.enqueuedCount !== undefined
            ? `Naplánováno ${data.enqueuedCount} jobů (render dispatch: ${data.dispatchedRender ? 'ANO' : 'NE'}).`
            : data.processed !== undefined
              ? `Zpracováno ${data.processed} jobů (publikováno: ${data.published}, chyby: ${data.failed}).`
              : lang === 'cs'
                ? 'Akce úspěšně dokončena.'
                : 'Action completed.',
      });
      await loadStatus();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Request failed' });
    } finally {
      setBusyAction(null);
    }
  };

  const startOAuthConnect = async (channel: SocialChannelKey) => {
    setBusyAction(`oauth-${channel}`);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/admin/social/oauth/${channel}/start`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Nepodařilo se zahájit OAuth připojení.');
      }
      window.open(data.url, '_blank', 'noopener,noreferrer');
      setNotice({
        tone: 'ok',
        text: `Otevřeno přihlášení pro ${CHANNEL_LABELS[channel]} (Callback URL: ${data.callbackUrl}). Po potvrzení klikni na Obnovit.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Chyba OAuth startu.' });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !status) {
    return (
      <div className="admin-empty-box">
        {lang === 'cs' ? 'Načítám stav automatizace sociálních sítí...' : 'Loading social automation status...'}
      </div>
    );
  }

  const cfg = status?.config;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {notice && (
        <div className={`admin-status-banner ${notice.tone === 'ok' ? 'success' : 'error'}`}>
          {notice.text}
        </div>
      )}

      {/* Mode Switcher & Quick Controls */}
      {cfg && (
        <div
          className="admin-subcard"
          style={{
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {lang === 'cs' ? 'Režim automatického postování (Kill-Switch)' : 'Auto-Post Mode (Kill-Switch)'}
              </h4>
              <p className="admin-panel-subtitle" style={{ margin: '4px 0 0' }}>
                {lang === 'cs'
                  ? 'Dry Run simuluje publikaci bezpečně bez odesílání ven. Live publikuje automaticky přes API.'
                  : 'Dry Run simulates publishing without calling external APIs. Live publishes automatically.'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'dry_run', label: 'Dry Run', icon: FlaskConical, color: '#0ea5e9' },
                  { id: 'live', label: 'LIVE Auto-Post', icon: Play, color: '#16a34a' },
                  { id: 'paused', label: 'Paused', icon: Pause, color: '#dc2626' },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = cfg.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => updateConfig({ mode: m.id })}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${active ? m.color : 'var(--border-color)'}`,
                      background: active ? m.color : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size={14} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Channel Toggles & Credential Status */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', alignItems: 'start' }}>
            {(status?.credentials || []).map((cred) => {
              const enabled = cfg.enabledChannels[cred.channel];
              return (
                <div
                  key={cred.channel}
                  className="admin-social-channel-card"
                  style={{
                    borderColor: enabled ? 'rgba(168, 85, 247, 0.45)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{CHANNEL_LABELS[cred.channel]}</strong>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        updateConfig({
                          enabledChannels: {
                            ...cfg.enabledChannels,
                            [cred.channel]: !enabled,
                          },
                        })
                      }
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: enabled ? '#22c55e' : 'var(--border-color)',
                        color: enabled ? '#052e16' : 'var(--text-secondary)',
                      }}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: cred.configured ? '#16a34a' : '#d97706' }}>
                    {cred.configured ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    <span>
                      {cred.configured
                        ? cred.connectedUsername
                          ? `Připojeno (@${cred.connectedUsername})`
                          : 'API klíče nastaveny'
                        : `Chybí: ${cred.missingEnvVars.join(', ')}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => startOAuthConnect(cred.channel)}
                    className="admin-btn btn-secondary admin-btn-compact"
                    style={{ width: '100%' }}
                  >
                    {cred.configured ? '🔄 Připojit jiný účet / Obnovit OAuth' : '🔗 Připojit na 1 klik (OAuth)'}
                  </button>
                  {cred.channel === 'instagram_en' && (
                    <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                      <input
                        type="password"
                        value={igManualToken}
                        onChange={(e) => setIgManualToken(e.target.value)}
                        placeholder="Nebo vlož Meta token..."
                        className="admin-input"
                        style={{ flex: 1, fontSize: '0.72rem', padding: '4px 8px', minWidth: 0 }}
                      />
                      <button
                        type="button"
                        disabled={!igManualToken.trim() || busyAction !== null}
                        onClick={async () => {
                          await runAction('ig-token', '/api/admin/social/tokens/instagram', {
                            accessToken: igManualToken.trim(),
                          });
                          setIgManualToken('');
                        }}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '8px',
                          border: '1px solid rgba(74, 222, 128, 0.4)',
                          background: 'rgba(34, 197, 94, 0.16)',
                          color: '#86efac',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Uložit
                      </button>
                    </div>
                  )}
                  {cred.channel === 'tiktok_en' && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      {(['inbox', 'direct'] as const).map((ttMode) => (
                        <button
                          key={ttMode}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => updateConfig({ tiktokPublishMode: ttMode })}
                          style={{
                            flex: 1,
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: '1px solid rgba(255,255,255,0.12)',
                            background: cfg.tiktokPublishMode === ttMode ? 'rgba(56, 189, 248, 0.25)' : 'transparent',
                            color: cfg.tiktokPublishMode === ttMode ? '#7dd3fc' : '#94a3b8',
                          }}
                        >
                          {ttMode === 'inbox' ? 'Inbox Drafts' : 'Direct Post'}
                        </button>
                      ))}
                    </div>
                  )}
                  {(cred.channel === 'x_en' || cred.channel === 'x_ja') && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => updateConfig({ xOmitUrlInTweet: !cfg.xOmitUrlInTweet })}
                        style={{
                          flex: 1,
                          padding: '4px 8px',
                          borderRadius: '8px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: '1px solid rgba(255,255,255,0.12)',
                          background: cfg.xOmitUrlInTweet ? 'rgba(34, 197, 94, 0.2)' : 'rgba(250, 204, 21, 0.16)',
                          color: cfg.xOmitUrlInTweet ? '#86efac' : '#fde047',
                        }}
                      >
                        {cfg.xOmitUrlInTweet
                          ? 'Bez URL (~$0.015 • vyšší dosah)'
                          : 'S URL odkazem (~$0.20)'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('plan', '/api/admin/social/plan', {})}
              className="admin-btn btn-primary admin-btn-compact"
            >
              <Sparkles size={14} />
              <span>{lang === 'cs' ? 'Naskenovat & Naplánovat eventy' : 'Scan & Plan Upcoming Events'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('process', '/api/admin/social/process', {})}
              className="admin-btn btn-success admin-btn-compact"
            >
              <Send size={14} />
              <span>{lang === 'cs' ? 'Zpracovat frontu teď' : 'Process Due Queue Now'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('dispatch', '/api/admin/social/dispatch-render', {})}
              className="admin-btn btn-secondary admin-btn-compact"
            >
              <Zap size={14} />
              <span>{lang === 'cs' ? 'Spustit GH Render Worker' : 'Trigger GH Render Worker'}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={loadStatus}
              className="admin-btn btn-secondary admin-btn-compact"
              style={{ marginLeft: 'auto' }}
            >
              <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
              <span>{lang === 'cs' ? 'Obnovit' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Manual Enqueue Specific Event */}
      <div
        className="admin-subcard"
        style={{
          padding: '16px',
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="admin-select"
          style={{ flex: '1 1 260px', minWidth: '220px' }}
        >
          {events.map((ev) => (
            <option key={ev.eventID} value={ev.eventID}>
              {ev.name} ({ev.eventID})
            </option>
          ))}
        </select>
        <select
          value={selectedWave}
          onChange={(e) => setSelectedWave(e.target.value as 'breaking' | 'pre_event')}
          className="admin-select"
          style={{ width: '175px' }}
        >
          <option value="pre_event">Wave 2 (Pre-Event)</option>
          <option value="breaking">Wave 1 (Breaking)</option>
        </select>
        <button
          type="button"
          disabled={!selectedEventId || busyAction !== null}
          onClick={() =>
            runAction('enqueue', '/api/admin/social/enqueue', {
              eventID: selectedEventId,
              wave: selectedWave,
              bypassQualityGate: true,
            })
          }
          className="admin-btn btn-primary admin-btn-compact"
        >
          {lang === 'cs' ? '+ Zařadit event do fronty (IG + TikTok + X EN/JA)' : '+ Enqueue Event (All Wave 1 Channels)'}
        </button>
      </div>

      {/* Queue List */}
      <div
        className="admin-subcard"
        style={{
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {lang === 'cs' ? `Fronta příspěvků (${status?.jobs.length || 0})` : `Scheduled & Recent Posts (${status?.jobs.length || 0})`}
          </h4>
          {status?.counts && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <span>Queued: <strong style={{ color: 'var(--text-primary)' }}>{status.counts.queued || 0}</strong></span>
              <span>Ready: <strong style={{ color: 'var(--text-primary)' }}>{status.counts.ready || 0}</strong></span>
              <span>Published: <strong style={{ color: '#16a34a' }}>{status.counts.published || 0}</strong></span>
              <span>Failed: <strong style={{ color: '#dc2626' }}>{status.counts.failed || 0}</strong></span>
            </div>
          )}
        </div>

        {(status?.jobs || []).length === 0 ? (
          <p className="admin-muted-text" style={{ margin: '8px 0' }}>
            {lang === 'cs'
              ? 'Fronta je zatím prázdná. Klikni na „Naskenovat & Naplánovat eventy“ nebo zařaď konkrétní event výše.'
              : 'No jobs queued yet. Click "Scan & Plan Upcoming Events" or enqueue an event above.'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(status?.jobs || []).map((job) => (
              <div
                key={job.id}
                className="admin-social-channel-card"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      className={`admin-pill-badge ${
                        job.status === 'published'
                          ? 'success'
                          : job.status === 'failed'
                            ? 'danger'
                            : job.status === 'ready'
                              ? 'info'
                              : 'warning'
                      }`}
                    >
                      {job.status.toUpperCase()}
                      {job.dryRunSimulated ? ' (DRY)' : ''}
                    </span>
                    <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{job.eventName}</strong>
                    <span className="admin-muted-text">
                      {CHANNEL_LABELS[job.channel]} • {job.wave}
                    </span>
                  </div>

                  <div className="admin-muted-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={13} />
                    <span>{new Date(job.scheduledFor).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US')}</span>
                  </div>
                </div>

                <p className="admin-social-copy-box">
                  {job.copyText}
                </p>

                {job.lastError && (
                  <div style={{ fontSize: '0.76rem', color: '#dc2626', fontWeight: 600 }}>
                    Chyba: {job.lastError}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div className="admin-muted-text" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {job.mediaFormat === 'video_format_b' ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Film size={13} />
                        {job.videoUrl ? 'MP4 Ready' : 'Čeká na Format B Video'}
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <ImageIcon size={13} />
                        {job.mediaUrls.length > 0 ? `${job.mediaUrls.length} PNG Ready` : 'Čeká na render PNG'}
                      </span>
                    )}
                    {job.remotePostUrl && (
                      <a
                        href={job.remotePostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#7dd3fc', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                      >
                        <span>Otevřít post</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    {job.status !== 'published' && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runAction(`pub-${job.id}`, `/api/admin/social/jobs/${job.id}/publish-now`, {})}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border: '1px solid rgba(74, 222, 128, 0.4)',
                          background: 'rgba(34, 197, 94, 0.14)',
                          color: '#86efac',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Send size={12} />
                        <span>{cfg?.mode === 'dry_run' ? 'Simulovat teď' : 'Publikovat teď'}</span>
                      </button>
                    )}
                    {job.status === 'failed' && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runAction(`retry-${job.id}`, `/api/admin/social/jobs/${job.id}/retry`, {})}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border: '1px solid rgba(56, 189, 248, 0.4)',
                          background: 'rgba(56, 189, 248, 0.14)',
                          color: '#7dd3fc',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <RotateCcw size={12} />
                        <span>Znovu</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runAction(`del-${job.id}`, `/api/admin/social/jobs/${job.id}`, undefined, 'DELETE')}
                      style={{
                        padding: '5px 9px',
                        borderRadius: '8px',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        background: 'rgba(239, 68, 68, 0.12)',
                        color: '#fca5a5',
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                      title="Smazat z fronty"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
