'use client';

import React, { useState } from 'react';
import { Flag, X, Send, CheckCircle, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../config';
import type { Language } from '../data/translations';
import { trackCrowdsourceSubmit } from '../utils/analytics';

export type RotationCategory = 'raids' | 'rocket' | 'eggs' | 'research';

interface RotationReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  defaultCategory?: RotationCategory;
}

const LABELS: Record<
  Language,
  {
    title: string;
    subtitle: string;
    categoryLabel: string;
    categories: Record<RotationCategory, string>;
    summaryLabel: string;
    summaryPlaceholder: string;
    detailsLabel: string;
    detailsPlaceholder: string;
    trainerLabel: string;
    trainerPlaceholder: string;
    submitBtn: string;
    submittingBtn: string;
    cancelBtn: string;
    successTitle: string;
    successDesc: string;
    closeBtn: string;
    errorRequired: string;
    errorServer: string;
  }
> = {
  cs: {
    title: 'Nahlásit změnu rotace',
    subtitle: 'Všimli jste si nového Raid Bosse, změny sestavy Rakeťáků, vajec nebo Field Research úkolu? Pomozte komunitě aktualizovat data.',
    categoryLabel: 'Kategorie rotace',
    categories: {
      raids: 'Raid Bossové',
      rocket: 'Team GO Rocket',
      eggs: 'Vejce (2–12 km)',
      research: 'Field Research',
    },
    summaryLabel: 'Stručné shrnutí změny *',
    summaryPlaceholder: 'Např. Shadow Heatran nahrazen Shadow Palkiou u Giovanniho...',
    detailsLabel: 'Podrobnosti (volitelné)',
    detailsPlaceholder: 'Další sloty, časy, zdroj nebo pozorování ze hry...',
    trainerLabel: 'Přezdívka trenéra (volitelné)',
    trainerPlaceholder: 'Např. AshCZ',
    submitBtn: 'Odeslat hlášení',
    submittingBtn: 'Odesílám...',
    cancelBtn: 'Zrušit',
    successTitle: 'Děkujeme za hlášení!',
    successDesc: 'Vaše hlášení bylo přijato do fronty redakčního ověření a pomůže udržet data aktuální pro všechny trenéry.',
    closeBtn: 'Zavřít',
    errorRequired: 'Vyplňte prosím stručné shrnutí změny.',
    errorServer: 'Nepodařilo se odeslat hlášení. Zkuste to prosím znovu později.',
  },
  en: {
    title: 'Report Rotation Update',
    subtitle: 'Spotted a new Raid Boss, Team GO Rocket lineup shift, Egg pool change, or Field Research task? Help keep community data accurate.',
    categoryLabel: 'Rotation Category',
    categories: {
      raids: 'Raid Bosses',
      rocket: 'Team GO Rocket',
      eggs: 'Egg Pools (2–12km)',
      research: 'Field Research',
    },
    summaryLabel: 'Brief Summary of Change *',
    summaryPlaceholder: 'e.g. Cliff Slot 1 changed to Shadow Larvitar...',
    detailsLabel: 'Additional Details (optional)',
    detailsPlaceholder: 'Slot 2/3 Pokémon, observed timezone, or extra notes...',
    trainerLabel: 'Trainer Nickname (optional)',
    trainerPlaceholder: 'e.g. TrainerRed',
    submitBtn: 'Submit Report',
    submittingBtn: 'Submitting...',
    cancelBtn: 'Cancel',
    successTitle: 'Thank you for your report!',
    successDesc: 'Your submission has been queued for editorial review and will help keep live rotations accurate for trainers worldwide.',
    closeBtn: 'Close',
    errorRequired: 'Please enter a brief summary of the rotation change.',
    errorServer: 'Could not submit your report right now. Please try again later.',
  },
  ja: {
    title: 'ローテーション変更を報告',
    subtitle: '新しいレイドボス、GOロケット団の手持ち変更、タマゴ孵化・フィールドリサーチの更新を見つけましたか？コミュニティの情報更新にご協力ください。',
    categoryLabel: 'カテゴリ',
    categories: {
      raids: 'レイドボス',
      rocket: 'GOロケット団',
      eggs: 'タマゴ (2〜12km)',
      research: 'フィールドリサーチ',
    },
    summaryLabel: '変更内容の要約 *',
    summaryPlaceholder: '例：クリフの1匹目がシャドウヨーギラスに変更...',
    detailsLabel: '詳細情報（任意）',
    detailsPlaceholder: '2〜3匹目の手持ちや確認時刻などのメモ...',
    trainerLabel: 'トレーナー名（任意）',
    trainerPlaceholder: '例：Satoshi',
    submitBtn: '報告を送信',
    submittingBtn: '送信中...',
    cancelBtn: 'キャンセル',
    successTitle: 'ご報告ありがとうございます！',
    successDesc: '報告を受け付けました。編集チームで確認後、最新データに反映されます。',
    closeBtn: '閉じる',
    errorRequired: '変更内容の要約を入力してください。',
    errorServer: '送信に失敗しました。しばらくしてから再度お試しください。',
  },
  ru: {
    title: 'Сообщить об изменении ротации',
    subtitle: 'Заметили нового рейд-босса, смену состава Команды GO Rocket, пула яиц или полевых квестов? Помогите сообществу обновить данные.',
    categoryLabel: 'Категория ротации',
    categories: {
      raids: 'Рейд-боссы',
      rocket: 'Команда GO Rocket',
      eggs: 'Яйца (2–12 км)',
      research: 'Полевые квесты',
    },
    summaryLabel: 'Краткое описание изменения *',
    summaryPlaceholder: 'Например: У Клиффа в 1 слоте появился Теневой Ларвитар...',
    detailsLabel: 'Подробности (необязательно)',
    detailsPlaceholder: '2-й и 3-й слоты, время наблюдения или заметки...',
    trainerLabel: 'Ник тренера (необязательно)',
    trainerPlaceholder: 'Например: TrainerPro',
    submitBtn: 'Отправить отчёт',
    submittingBtn: 'Отправка...',
    cancelBtn: 'Отмена',
    successTitle: 'Спасибо за сообщение!',
    successDesc: 'Ваш отчёт добавлен в очередь проверки редакцией и поможет актуализировать данные для всех тренеров.',
    closeBtn: 'Закрыть',
    errorRequired: 'Пожалуйста, укажите краткое описание изменения.',
    errorServer: 'Не удалось отправить отчёт. Попробуйте позже.',
  },
};

export const RotationReportModal: React.FC<RotationReportModalProps> = ({
  isOpen,
  onClose,
  lang,
  defaultCategory = 'raids',
}) => {
  const [category, setCategory] = useState<RotationCategory>(defaultCategory);
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [trainerName, setTrainerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setCategory(defaultCategory);
      setSubmitted(false);
      setError(null);
    }
  }, [isOpen, defaultCategory]);

  if (!isOpen) return null;

  const t = LABELS[lang] || LABELS.en;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!summary.trim()) {
      setError(t.errorRequired);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/rotations/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          summary: summary.trim(),
          details: details.trim() || undefined,
          trainerName: trainerName.trim() || undefined,
        }),
      });

      if (res.ok) {
        trackCrowdsourceSubmit({ category });
        setSubmitted(true);
        setSummary('');
        setDetails('');
      } else {
        const data = await res.json().catch(() => null);
        setError(data?.error || t.errorServer);
      }
    } catch {
      setError(t.errorServer);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotation-report-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        backgroundColor: 'rgba(6, 7, 9, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '500px',
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '18px',
          padding: '22px 24px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
          color: 'var(--text-primary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h3
            id="rotation-report-modal-title"
            style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <Flag size={18} style={{ color: 'var(--accent-color)' }} />
            {t.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeBtn}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              color: 'var(--text-muted)',
              padding: '6px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {submitted ? (
          <div style={{ textAlign: 'center', padding: '16px 6px' }}>
            <CheckCircle size={40} style={{ color: '#4ade80', marginBottom: '10px' }} />
            <h4 style={{ margin: '0 0 8px 0', fontSize: '1.05rem', fontWeight: 800 }}>{t.successTitle}</h4>
            <p style={{ margin: '0 0 18px 0', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {t.successDesc}
            </p>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '10px 22px',
                borderRadius: '12px',
                border: 'none',
                background: 'var(--accent-gradient)',
                color: '#ffffff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t.closeBtn}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {t.subtitle}
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                {t.categoryLabel}
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(['raids', 'rocket', 'eggs', 'research'] as RotationCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '20px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: category === cat ? '1px solid rgba(168, 85, 247, 0.7)' : '1px solid var(--border-color)',
                      background: category === cat ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.03)',
                      color: category === cat ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {t.categories[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                {t.summaryLabel}
              </label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={t.summaryPlaceholder}
                maxLength={200}
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: 'rgba(0, 0, 0, 0.22)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                {t.detailsLabel}
              </label>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t.detailsPlaceholder}
                rows={3}
                maxLength={1000}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: 'rgba(0, 0, 0, 0.22)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                  resize: 'vertical',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                {t.trainerLabel}
              </label>
              <input
                type="text"
                value={trainerName}
                onChange={(e) => setTrainerName(e.target.value)}
                placeholder={t.trainerPlaceholder}
                maxLength={60}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: 'rgba(0, 0, 0, 0.22)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                }}
              />
            </div>

            {error && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#f87171',
                  fontSize: '0.82rem',
                }}
              >
                <AlertTriangle size={15} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                }}
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'var(--accent-gradient)',
                  color: '#ffffff',
                  fontWeight: 750,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.7 : 1,
                  fontSize: '0.85rem',
                }}
              >
                <Send size={14} />
                {submitting ? t.submittingBtn : t.submitBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
