'use client';

import React, { useState, useEffect, useMemo } from 'react';
import './FieldResearchView.css';
import { translations, type Language } from '../data/translations';
import { resolveImage, handlePokemonImageError } from '../utils/imageResolver';
import { getPokemonName } from '../utils/pokemonTranslator';
import { Sparkles, Search, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../config';

interface ResearchReward {
  type: 'pokemon' | 'item' | 'stardust' | 'mega_energy' | 'candy';
  name: string;
  image?: string;
  canBeShiny?: boolean;
  isShinyAvailable?: boolean;
  minCp?: number;
  maxCp?: number;
  amount?: number;
}

interface ResearchTask {
  task: {
    cs?: string;
    en: string;
    ja?: string;
    ru?: string;
  };
  category: 'catch' | 'throw' | 'raid' | 'buddy' | 'power_up' | 'spin' | 'misc';
  rewards: ResearchReward[];
}

const getLocalizedResearchTaskText = (taskObj: ResearchTask['task'], lang: Language): string => {
  return taskObj[lang]?.trim() || taskObj.en || taskObj.cs || '';
};

const RESEARCH_UI_TEXT: Record<'loading' | 'empty' | 'shinyAvailable' | 'miscCategory', Record<Language, string>> = {
  loading: {
    cs: 'Načítám aktuální polní výzkumy...',
    en: 'Loading current Field Research tasks...',
    ja: '最新のフィールドリサーチを読み込み中...',
    ru: 'Загрузка текущих полевых исследований...'
  },
  empty: {
    cs: 'Žádné úkoly neodpovídají zvolenému filtru.',
    en: 'No Field Research tasks match the selected filter.',
    ja: '選択した条件に一致するタスクはありません。',
    ru: 'Нет заданий, соответствующих выбранному фильтру.'
  },
  shinyAvailable: {
    cs: 'Může být Shiny',
    en: 'Shiny available',
    ja: '色違い出現あり',
    ru: 'Доступен шайни'
  },
  miscCategory: {
    cs: 'Ostatní',
    en: 'Misc',
    ja: 'その他',
    ru: 'Прочее'
  }
};

interface FieldResearchViewProps {
  lang: Language;
}

export const FieldResearchView: React.FC<FieldResearchViewProps> = ({ lang }) => {
  const t = translations[lang] || translations.en;
  const [tasks, setTasks] = useState<ResearchTask[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    apiFetch('/api/research')
      .then(res => res.json())
      .then((data: ResearchTask[]) => {
        if (isMounted && Array.isArray(data)) {
          setTasks(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const categories = [
    { key: 'all', label: t.research_cat_all || 'All Tasks' },
    { key: 'catch', label: t.research_cat_catch || 'Catch' },
    { key: 'throw', label: t.research_cat_throw || 'Throws' },
    { key: 'raid', label: t.research_cat_raid || 'Raids & Battles' },
    { key: 'buddy', label: t.research_cat_buddy || 'Buddy' },
    { key: 'power_up', label: t.research_cat_power_up || 'Power Up' },
    { key: 'spin', label: t.research_cat_spin || 'PokéStops' },
  ];

  const categoryLabelMap = useMemo(() => {
    const map: Record<string, string> = { misc: RESEARCH_UI_TEXT.miscCategory[lang] };
    categories.forEach((c) => {
      map[c.key] = c.label;
    });
    return map;
  }, [categories, lang]);

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      // Category filter
      if (selectedCategory !== 'all' && task.category !== selectedCategory) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const taskText = getLocalizedResearchTaskText(task.task, lang).toLowerCase();
        const rewardsMatch = (task.rewards || []).some(r =>
          r.name.toLowerCase().includes(q) ||
          getPokemonName(r.name, lang).toLowerCase().includes(q)
        );
        return taskText.includes(q) || rewardsMatch;
      }

      return true;
    });
  }, [tasks, selectedCategory, searchQuery, lang]);

  return (
    <div className="field-research-view-container">
      <header className="research-header-card guides-header">
        <div className="guides-title-badge">
          <Search size={16} />
          {lang === 'cs' ? 'PokéStop Polní Výzkum' : lang === 'ja' ? 'フィールドリサーチタスク' : lang === 'ru' ? 'Полевые исследования' : 'PokéStop Field Research'}
        </div>
        <h1 className="tab-seo-title">{t.research_title || 'Field Research Tasks & Rewards'}</h1>
        <p className="tab-seo-description">{t.research_subtitle || 'Complete database of current PokéStop tasks and encounter rewards.'}</p>

        <div className="research-controls">
          <div className="research-search-bar">
            <Search size={18} color="#94a3b8" />
            <input
              type="text"
              className="research-search-input"
              placeholder={t.research_search_placeholder || 'Search task or Pokémon...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="research-categories-pills">
            {categories.map(cat => (
              <button
                key={cat.key}
                className={`research-pill ${selectedCategory === cat.key ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat.key)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {loading ? (
        <div className="research-loading">{RESEARCH_UI_TEXT.loading[lang]}</div>
      ) : filteredTasks.length === 0 ? (
        <div className="research-empty">{RESEARCH_UI_TEXT.empty[lang]}</div>
      ) : (
        <div className="research-tasks-grid">
          {filteredTasks.map((taskItem, idx) => {
            const displayTask = getLocalizedResearchTaskText(taskItem.task, lang);
            return (
              <div key={`${displayTask}-${idx}`} className="research-task-card">
                <div className="task-card-header">
                  <span className="task-text">{displayTask}</span>
                  <span className="task-category-badge">{categoryLabelMap[taskItem.category] || taskItem.category}</span>
                </div>

                <div className="task-rewards-list">
                  {taskItem.rewards.map((reward, rIdx) => (
                    <div key={`${reward.name}-${rIdx}`} className="reward-item">
                      <div className="reward-img-container">
                        <img
                          src={resolveImage(reward.image, 'research-reward', reward.name)}
                          alt={getPokemonName(reward.name, lang)}
                          className="reward-img"
                          onError={(e) => handlePokemonImageError(e.target as HTMLImageElement, reward.name)}
                        />
                        {reward.canBeShiny && (
                          <span className="shiny-badge-absolute" title={RESEARCH_UI_TEXT.shinyAvailable[lang]}>
                            <Sparkles size={12} fill="currentColor" stroke="none" style={{ color: '#fbbf24' }} />
                          </span>
                        )}
                      </div>
                      <div className="reward-info">
                        <span className="reward-name">
                          {reward.amount ? `${reward.name} ×${reward.amount}` : getPokemonName(reward.name, lang)}
                        </span>
                        {reward.minCp && reward.maxCp && (
                          <span className="reward-cp">
                            CP {reward.minCp === reward.maxCp ? reward.minCp : `${reward.minCp} - ${reward.maxCp}`}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
