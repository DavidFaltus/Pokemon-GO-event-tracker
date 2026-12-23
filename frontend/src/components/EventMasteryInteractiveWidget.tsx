'use client';

import React, { useState, useMemo } from 'react';
import type { Language } from '../data/translations';
import { 
  Calendar, 
  Sparkles, 
  Zap, 
  Target, 
  Trash2, 
  Repeat, 
  CheckSquare, 
  Square, 
  Clock, 
  Copy, 
  Check, 
  ArrowRight,
  TrendingUp,
  Sliders,
  Award
} from 'lucide-react';
import './EventMasteryInteractiveWidget.css';

interface EventMasteryInteractiveWidgetProps {
  lang: Language;
}

type BonusType = 'stardust' | 'xp' | 'candy' | 'transfer' | 'evolve';

export const EventMasteryInteractiveWidget: React.FC<EventMasteryInteractiveWidgetProps> = ({ lang }) => {
  const [activeBonus, setActiveBonus] = useState<BonusType>('stardust');
  const [starPieceActive, setStarPieceActive] = useState<boolean>(true);
  const [luckyEggActive, setLuckyEggActive] = useState<boolean>(true);
  const [isExtraDustSpecies, setIsExtraDustSpecies] = useState<boolean>(false); // Paras/Shellder base 500/1000
  const [hourlyCatches, setHourlyCatches] = useState<number>(300); // 100 to 500
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const numberLocale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
  const fmtNum = (n: number) => n.toLocaleString(numberLocale);
  const pick = (m: Record<Language, string>) => m[lang];

  const onOff = {
    active: pick({ cs: 'AKTIVNÍ', en: 'ACTIVE', ja: '有効', ru: 'АКТИВНО' }),
    off: pick({ cs: 'VYPNUTO', en: 'OFF', ja: '無効', ru: 'ВЫКЛ' }),
    copied: pick({ cs: 'Zkopírováno!', en: 'Copied!', ja: 'コピー完了！', ru: 'Скопировано!' }),
    copy: pick({ cs: 'Kopírovat', en: 'Copy', ja: 'コピー', ru: 'Копировать' }),
    dustUnit: pick({ cs: 'Dust', en: 'Dust', ja: '砂', ru: 'пыли' }),
    stardustUnit: pick({ cs: 'Stardust', en: 'Stardust', ja: 'ほしのすな', ru: 'звёздной пыли' }),
    candyUnit: pick({ cs: 'Candy', en: 'Candy', ja: 'アメ', ru: 'конфет' }),
    hourlyTotal: pick({ cs: 'Celkem za hodinu:', en: '1-Hour Total:', ja: '1時間合計：', ru: 'Итого за 1 час:' })
  };

  // Pre-event checklist state
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    storage: true,
    balls: true,
    mega: true,
    items: false,
    tags: false
  });

  const toggleChecklist = (key: string) => {
    setChecklist(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Yield Calculations
  const calculatedYield = useMemo(() => {
    // Stardust
    const baseDust = isExtraDustSpecies ? 1000 : 100;
    const eventDustMultiplier = activeBonus === 'stardust' ? 2 : 1;
    const itemDustMultiplier = starPieceActive ? 1.5 : 1;
    const dustPerCatch = Math.floor(baseDust * eventDustMultiplier * itemDustMultiplier);
    const totalDust = dustPerCatch * hourlyCatches;

    // XP
    const baseCatchXp = 1170; // 1000 (Excellent) + 100 (Catch) + 50 (Curveball) + 20 (First Throw)
    const eventXpMultiplier = activeBonus === 'xp' ? 2 : 1;
    const itemXpMultiplier = luckyEggActive ? 2 : 1;
    const xpPerCatch = Math.floor(baseCatchXp * eventXpMultiplier * itemXpMultiplier);
    const totalXp = xpPerCatch * hourlyCatches;

    // Candy
    const baseCandy = 3;
    const eventCandy = activeBonus === 'candy' ? baseCandy * 2 : baseCandy;
    const megaBonus = 2; // Mega Lv 3
    const pinapBonus = 3; // Pinap doubles base
    const totalCandyPerCatch = eventCandy + megaBonus + (activeBonus === 'candy' ? pinapBonus : 0);

    return {
      dustPerCatch,
      totalDust,
      xpPerCatch,
      totalXp,
      totalCandyPerCatch
    };
  }, [activeBonus, starPieceActive, luckyEggActive, isExtraDustSpecies, hourlyCatches]);

  const handleCopySearch = async (query: string, key: string) => {
    try {
      await navigator.clipboard.writeText(query);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    }
  };

  return (
    <div className="event-mastery-widget-container">
      {/* Hero Header */}
      <div className="event-widget-hero-header">
        <div className="event-hero-title-group">
          <div className="event-badge-pill">
            <Calendar size={16} />
            <span>{pick({ cs: 'SIMULÁTOR COMMUNITY DAY & SPOTLIGHT', en: 'COMMUNITY DAY & SPOTLIGHT SIMULATOR', ja: 'コミュデイ＆スポットライト計算機', ru: 'СИМУЛЯТОР COMMUNITY DAY И SPOTLIGHT' })}</span>
          </div>
          <h2>
            {lang === 'cs' ? 'Spotlight Hour & Community Day: Bonus Multiplier & Fast Catch' :
             lang === 'ja' ? 'スポットライトアワー＆コミュデイ攻略：倍率計算機＆高速捕獲' :
             lang === 'ru' ? 'Spotlight Hour и Community Day: Калькулятор бонусов и Fast Catch' :
             'Spotlight Hour & Community Day: Bonus Stacking & Fast Catch Engine'}
          </h2>
          <p>
            {lang === 'cs' ? 'Optimalizace rotujících bonusů, kalkulačka zisku Stardustu a XP, interaktivní návod na techniku Fast Catch a před-eventový checklist.' :
             lang === 'ja' ? '5大ボーナスの重ねがけシミュレータ、ほしのすな・XP試算、ファストキャッチ（高速捕獲）実践手順と事前チェックリスト。' :
             lang === 'ru' ? 'Оптимизация ротирующихся бонусов, калькулятор пыли и XP, интерактивная инструкция Fast Catch и чек-лист подготовки.' :
             'Rotational bonus stacking simulator, Stardust/XP yield projections, step-by-step Fast Catch guide, and pre-event readiness checklist.'}
          </p>
        </div>

        {/* Bonus Selector Row */}
        <div className="bonus-selector-tabs">
          <button
            type="button"
            className={`bonus-tab-btn ${activeBonus === 'stardust' ? 'active stardust' : ''}`}
            onClick={() => setActiveBonus('stardust')}
          >
            <Sparkles size={16} />
            <span>{pick({ cs: '2× Catch Stardust', en: '2× Catch Stardust', ja: '捕獲ほしのすな2倍', ru: '2× пыли за поимку' })}</span>
          </button>
          <button
            type="button"
            className={`bonus-tab-btn ${activeBonus === 'xp' ? 'active xp' : ''}`}
            onClick={() => setActiveBonus('xp')}
          >
            <Zap size={16} />
            <span>{pick({ cs: '2× Catch XP', en: '2× Catch XP', ja: '捕獲XP 2倍', ru: '2× XP за поимку' })}</span>
          </button>
          <button
            type="button"
            className={`bonus-tab-btn ${activeBonus === 'candy' ? 'active candy' : ''}`}
            onClick={() => setActiveBonus('candy')}
          >
            <Target size={16} />
            <span>{pick({ cs: '2× Catch Candy', en: '2× Catch Candy', ja: '捕獲アメ2倍', ru: '2× конфет за поимку' })}</span>
          </button>
          <button
            type="button"
            className={`bonus-tab-btn ${activeBonus === 'transfer' ? 'active transfer' : ''}`}
            onClick={() => setActiveBonus('transfer')}
          >
            <Trash2 size={16} />
            <span>{pick({ cs: '2× Transfer Candy', en: '2× Transfer Candy', ja: '博士送りアメ2倍', ru: '2× конфет за отправку' })}</span>
          </button>
          <button
            type="button"
            className={`bonus-tab-btn ${activeBonus === 'evolve' ? 'active evolve' : ''}`}
            onClick={() => setActiveBonus('evolve')}
          >
            <Repeat size={16} />
            <span>{pick({ cs: '2× Evolve XP', en: '2× Evolve XP', ja: '進化XP 2倍', ru: '2× XP за эволюцию' })}</span>
          </button>
        </div>
      </div>

      {/* Bonus Yield Calculator Card */}
      <div className="event-card-panel">
        <div className="panel-title-bar">
          <TrendingUp size={20} color="var(--accent-color, #4FC3F7)" />
          <h3>
            {lang === 'cs' ? 'Kalkulačka Výnosů & Multiplikátorů Předmětů' :
             lang === 'ja' ? 'アイテム重複ボーナス＆1時間あたりの獲得試算' :
             lang === 'ru' ? 'Калькулятор наград и умножения предметов' :
             'Item Multiplier Stacking & Hourly Yield Projector'}
          </h3>
        </div>

        {/* Item Toggles Row */}
        <div className="item-toggles-grid">
          <button
            type="button"
            className={`item-toggle-pill ${starPieceActive ? 'active starpiece' : ''}`}
            onClick={() => setStarPieceActive(!starPieceActive)}
          >
            <Sparkles size={16} />
            <span>{pick({ cs: 'Star Piece (+50 % Stardust)', en: 'Star Piece (+50% Stardust)', ja: 'ほしのかけら（すな+50%）', ru: 'Star Piece (+50% пыли)' })}</span>
            <strong>{starPieceActive ? onOff.active : onOff.off}</strong>
          </button>

          <button
            type="button"
            className={`item-toggle-pill ${luckyEggActive ? 'active luckyegg' : ''}`}
            onClick={() => setLuckyEggActive(!luckyEggActive)}
          >
            <Zap size={16} />
            <span>{pick({ cs: 'Lucky Egg (2× XP)', en: 'Lucky Egg (2× XP)', ja: 'しあわせタマゴ（XP 2倍）', ru: 'Lucky Egg (2× XP)' })}</span>
            <strong>{luckyEggActive ? onOff.active : onOff.off}</strong>
          </button>

          <button
            type="button"
            className={`item-toggle-pill ${isExtraDustSpecies ? 'active paradust' : ''}`}
            onClick={() => setIsExtraDustSpecies(!isExtraDustSpecies)}
          >
            <Award size={16} />
            <span>{pick({ cs: 'Extra Dust druh (Paras/Shellder/Foongus)', en: 'Bonus Dust Species (Paras/Shellder/Foongus)', ja: 'すな増量ポケモン（パラス/シェルダー等）', ru: 'Виды с доп. пылью (Paras/Shellder/Foongus)' })}</span>
            <strong>
              {isExtraDustSpecies
                ? pick({ cs: `${fmtNum(1000)} Základ`, en: `${fmtNum(1000)} Base`, ja: `基本 ${fmtNum(1000)}`, ru: `База ${fmtNum(1000)}` })
                : pick({ cs: '100 Základ', en: '100 Base', ja: '基本 100', ru: 'База 100' })}
            </strong>
          </button>
        </div>

        {/* Projected Catches Slider */}
        <div className="hourly-catches-slider-box">
          <div className="slider-header-row">
            <span>{pick({
              cs: 'Odhadovaný počet odchytů za 1 hodinu (s Fast Catch):',
              en: 'Estimated Catches per Hour (using Fast Catch):',
              ja: '1時間あたりの予想捕獲数（ファストキャッチ使用）：',
              ru: 'Ожидаемое число поимок за 1 час (с Fast Catch):'
            })}</span>
            <strong className="catches-count">{hourlyCatches} {pick({ cs: 'Pokémonů', en: 'Pokémon', ja: '匹', ru: 'покемонов' })}</strong>
          </div>
          <input
            type="range"
            min="50"
            max="500"
            step="25"
            value={hourlyCatches}
            onChange={(e) => setHourlyCatches(parseInt(e.target.value, 10))}
            className="event-range-input"
          />
          <div className="slider-ticks-row">
            <span>{pick({ cs: '50 (Pomalé)', en: '50 (Casual)', ja: '50（ゆっくり）', ru: '50 (Медленно)' })}</span>
            <span>{pick({ cs: '200 (Běžné)', en: '200 (Average)', ja: '200（通常）', ru: '200 (Обычно)' })}</span>
            <span>{pick({ cs: '350 (Fast Catch)', en: '350 (Fast Catch)', ja: '350（高速捕獲）', ru: '350 (Fast Catch)' })}</span>
            <span>{pick({ cs: '500 (Pro Master)', en: '500 (Pro Master)', ja: '500（上級者）', ru: '500 (Профи)' })}</span>
          </div>
        </div>

        {/* Live Projected Results Display */}
        <div className="projected-results-grid">
          <div className="result-metric-box stardust">
            <span className="metric-title">{pick({ cs: 'Zisk Stardustu / Odchyt:', en: 'Stardust / Catch:', ja: '捕獲1回あたりのすな：', ru: 'Пыль / поимка:' })}</span>
            <span className="metric-val">+{fmtNum(calculatedYield.dustPerCatch)} {onOff.dustUnit}</span>
            <div className="metric-total-pill">
              <span>{onOff.hourlyTotal}</span>
              <strong>{fmtNum(calculatedYield.totalDust)} {onOff.stardustUnit}</strong>
            </div>
          </div>

          <div className="result-metric-box xp">
            <span className="metric-title">{pick({ cs: 'Zisk XP / Excellent odchyt:', en: 'XP / Excellent Catch:', ja: 'エクセレント捕獲XP：', ru: 'XP / бросок Excellent:' })}</span>
            <span className="metric-val">+{fmtNum(calculatedYield.xpPerCatch)} XP</span>
            <div className="metric-total-pill">
              <span>{onOff.hourlyTotal}</span>
              <strong>{fmtNum(calculatedYield.totalXp)} XP</strong>
            </div>
          </div>

          <div className="result-metric-box candy">
            <span className="metric-title">{pick({ cs: 'Candy / Odchyt (Mega Lv 3):', en: 'Candy / Catch (Mega Lv 3):', ja: '捕獲アメ（メガLv3）：', ru: 'Конфеты / поимка (Мега ур. 3):' })}</span>
            <span className="metric-val">+{calculatedYield.totalCandyPerCatch} {onOff.candyUnit}</span>
            <div className="metric-total-pill">
              <span>{onOff.hourlyTotal}</span>
              <strong>{fmtNum(calculatedYield.totalCandyPerCatch * hourlyCatches)} {onOff.candyUnit}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Fast Catch Execution Guide Card */}
      <div className="event-card-panel">
        <div className="panel-title-bar">
          <Target size={20} color="#38bdf8" />
          <h3>
            {lang === 'cs' ? 'Technika Fast Catch (Zrychlené Chytání): 4-Krokový Postup' :
             lang === 'ja' ? 'ファストキャッチ（高速捕獲）：4ステップ完全マニュアル' :
             lang === 'ru' ? 'Техника Fast Catch: Пошаговое руководство из 4 действий' :
             'Fast Catch Mastery: 4-Step High-Velocity Catch Technique'}
          </h3>
        </div>

        <div className="speed-comparison-strip">
          <div className="speed-metric standard">
            <Clock size={16} />
            <span>{pick({ cs: 'Běžné chytání s animací:', en: 'Standard Catch Animation:', ja: '通常の捕獲アニメーション：', ru: 'Обычная поимка с анимацией:' })}</span>
            <strong>{pick({ cs: '~16,5 s / odchyt (max 120/h)', en: '~16.5s / catch (max 120/h)', ja: '約16.5秒/匹（最大120匹/時）', ru: '~16,5 с / поимка (макс. 120/ч)' })}</strong>
          </div>
          <ArrowRight size={20} color="var(--accent-color, #4FC3F7)" />
          <div className="speed-metric fastcatch">
            <Zap size={16} />
            <span>{pick({ cs: 'Fast Catch technika:', en: 'Fast Catch Technique:', ja: 'ファストキャッチ：', ru: 'Техника Fast Catch:' })}</span>
            <strong>{pick({ cs: '~3,2 s / odchyt (až 500+/h!)', en: '~3.2s / catch (up to 500+/h!)', ja: '約3.2秒/匹（最大500匹以上/時！）', ru: '~3,2 с / поимка (до 500+/ч!)' })}</strong>
          </div>
        </div>

        <div className="fast-catch-steps-grid">
          <div className="fc-step-card">
            <div className="step-num-badge">1</div>
            <h4>{pick({ cs: 'Podržet lištu míčků', en: 'Hold & Drag Ball Drawer', ja: 'ボールメニューを長押しスライド', ru: 'Удерживайте панель покеболов' })}</h4>
            <p>
              {pick({
                cs: 'Levým palcem stiskněte ikonu Poké Ballu (vpravo dole) a táhněte ji mírně doleva. Prst NESMÍTE pustit!',
                en: 'Using your left thumb, tap and slide the Poké Ball tray icon slightly to the left. DO NOT RELEASE your thumb!',
                ja: '左親指で右下のボールアイコンを押したまま少し左へスライドし、指を離さずキープします。',
                ru: 'Левым пальцем нажмите на иконку покеболов (справа внизу) и слегка сдвиньте её влево. НЕ отпускайте палец!'
              })}
            </p>
          </div>

          <div className="fc-step-card">
            <div className="step-num-badge">2</div>
            <h4>{pick({ cs: 'Házet pravou rukou', en: 'Throw with Right Hand', ja: '右手でボールを投げる', ru: 'Бросайте правой рукой' })}</h4>
            <p>
              {pick({
                cs: 'Zatímco levý palec stále drží lištu, pravým ukazováčkem hoďte Curveball Excellent hod na Pokémona.',
                en: 'While your left thumb maintains its drag hold, throw your normal Curveball Excellent throw with your right finger.',
                ja: '左親指を離さないまま、右手の指で通常通りカーブボールをポケモンに向かって投げます。',
                ru: 'Пока левый палец удерживает панель, правой рукой сделайте обычный кручёный бросок Excellent в покемона.'
              })}
            </p>
          </div>

          <div className="fc-step-card">
            <div className="step-num-badge">3</div>
            <h4>{pick({ cs: 'Pustit levý palec', en: 'Release Left Thumb', ja: '着弾後に左親指を離す', ru: 'Отпустите левый палец' })}</h4>
            <p>
              {pick({
                cs: 'Jakmile míček zasáhne Pokémona, pusťte levý palec. V levém horním rohu okamžitě naskočí ikona Útěku (Run)!',
                en: 'The millisecond the ball impacts the Pokémon, release your left thumb. The Run/Escape door icon instantly appears in the top left!',
                ja: 'ボールがポケモンに当たった瞬間に左親指を離すと、左上に逃げるアイコンが即座に表示されます！',
                ru: 'Как только покебол коснётся покемона, отпустите левый палец. В левом верхнем углу мгновенно появится кнопка побега!'
              })}
            </p>
          </div>

          <div className="fc-step-card">
            <div className="step-num-badge">4</div>
            <h4>{pick({ cs: 'Okamžitý Útěk', en: 'Tap Escape & Continue', ja: '逃げるをタップして次へ', ru: 'Нажмите «Сбежать»' })}</h4>
            <p>
              {pick({
                cs: 'Klepněte na ikonu Útěku vlevo nahoře. Animace se přeskočí a Pokémon je již v batohu (nebo na mapě, pokud vyskočil)!',
                en: 'Tap the Run door icon immediately to exit. The 15s animation is bypassed entirely, catching 500+ Pokémon an hour!',
                ja: '左上の逃げるアイコンをタップして画面を閉じます。15秒の演出を丸ごとスキップし、1時間500匹以上の捕獲が可能です！',
                ru: 'Сразу нажмите кнопку выхода слева вверху. 15-секундная анимация пропускается, а покемон уже в сумке (или снова на карте, если вырвался)!'
              })}
            </p>
          </div>
        </div>
      </div>

      {/* Pre-Event Readiness Checklist */}
      <div className="event-card-panel">
        <div className="panel-title-bar">
          <CheckSquare size={20} color="#22c55e" />
          <h3>
            {lang === 'cs' ? 'Před-eventový Checklist pro Community Day' :
             lang === 'ja' ? 'コミュニティ・デイ事前準備チェックリスト' :
             lang === 'ru' ? 'Чек-лист готовности к Community Day' :
             'Community Day Pre-Event Readiness Checklist'}
          </h3>
        </div>

        <div className="checklist-items-grid">
          <div 
            className={`checklist-item-card ${checklist.storage ? 'done' : ''}`}
            onClick={() => toggleChecklist('storage')}
          >
            {checklist.storage ? <CheckSquare size={20} color="#22c55e" /> : <Square size={20} />}
            <div className="item-text">
              <strong>{pick({ cs: 'Vyčištěný Pokémon Storage', en: 'Cleaned Pokémon Storage', ja: 'ポケモンボックスの空き確保', ru: 'Очищенное хранилище покемонов' })}</strong>
              <span>{pick({ cs: 'Alespoň 300–500 volných míst v batohu před startem.', en: 'At least 300–500 free inventory slots prior to event start.', ja: '開始前に最低300〜500枠の空き容量を確保しておきましょう。', ru: 'Минимум 300–500 свободных слотов в хранилище до старта события.' })}</span>
            </div>
          </div>

          <div 
            className={`checklist-item-card ${checklist.balls ? 'done' : ''}`}
            onClick={() => toggleChecklist('balls')}
          >
            {checklist.balls ? <CheckSquare size={20} color="#22c55e" /> : <Square size={20} />}
            <div className="item-text">
              <strong>{pick({ cs: 'Zásoba 200+ Ultra Ballů', en: '200+ Ultra Balls Stockpiled', ja: 'ハイパーボール200個以上を確保', ru: 'Запас 200+ Ultra Ball' })}</strong>
              <span>{pick({ cs: 'Zaručuje 1-hodový odchyt bez zdlouhavého vyskakování.', en: 'Guarantees 1-throw catches with Fast Catch without runaways.', ja: 'ファストキャッチ時の1投捕獲率を高め、逃げられるロスを防ぎます。', ru: 'Гарантирует поимку с первого броска при Fast Catch без лишних побегов.' })}</span>
            </div>
          </div>

          <div 
            className={`checklist-item-card ${checklist.mega ? 'done' : ''}`}
            onClick={() => toggleChecklist('mega')}
          >
            {checklist.mega ? <CheckSquare size={20} color="#22c55e" /> : <Square size={20} />}
            <div className="item-text">
              <strong>{pick({ cs: 'Aktivní Mega Level 3 Pokémon', en: 'Matching Mega Level 3 Active', ja: '同タイプ・メガレベル3を発動', ru: 'Активный Мега-покемон 3-го уровня' })}</strong>
              <span>{pick({ cs: 'Stejný typ jako eventový Pokémon pro +25 % Candy XL šanci.', en: 'Matching elemental typing for the +25% Candy XL boost.', ja: '対象と同じタイプをメガシンカさせ、アメXLドロップ率+25%を確保。', ru: 'Совпадающий тип даёт бонус +25% к шансу выпадения Candy XL.' })}</span>
            </div>
          </div>

          <div 
            className={`checklist-item-card ${checklist.items ? 'done' : ''}`}
            onClick={() => toggleChecklist('items')}
          >
            {checklist.items ? <CheckSquare size={20} color="#22c55e" /> : <Square size={20} />}
            <div className="item-text">
              <strong>{pick({ cs: 'Připravené Star Pieces & Lucky Eggs', en: 'Star Pieces & Lucky Eggs Ready', ja: 'ほしのかけら＆しあわせタマゴ準備', ru: 'Готовые Star Piece и Lucky Egg' })}</strong>
              <span>{pick({ cs: 'Alespoň 6 kusů na celou dobu 3hodinového eventu.', en: 'At least 6 items to cover the entire 3-hour duration.', ja: '3時間の開催時間すべてをカバーするために各6個以上用意。', ru: 'Минимум по 6 штук, чтобы покрыть все 3 часа события.' })}</span>
            </div>
          </div>

          <div 
            className={`checklist-item-card ${checklist.tags ? 'done' : ''}`}
            onClick={() => toggleChecklist('tags')}
          >
            {checklist.tags ? <CheckSquare size={20} color="#22c55e" /> : <Square size={20} />}
            <div className="item-text">
              <strong>{pick({ cs: 'Označené Pokémony pro 2× Transfer', en: 'Pre-Tagged Species for 2× Transfer', ja: '博士送り2倍用の事前タグ付け', ru: 'Помеченные покемоны для 2× Transfer' })}</strong>
              <span>{pick({ cs: 'Předpřipravený tag na promazání legend a vzácných druhů.', en: 'Pre-tagged junk legendaries and rare species for transfer hour.', ja: '伝説・レアポケモンの整理用タグを事前に作成しておきましょう。', ru: 'Заранее создайте тег для массовой отправки лишних легенд и редких видов.' })}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Storage Cleanup Pro Search Strings */}
      <div className="event-card-panel">
        <div className="panel-title-bar">
          <Copy size={20} color="#facc15" />
          <h3>
            {lang === 'cs' ? 'Vyhledávací Filtry pro Rychlý Úklid po Eventu' :
             lang === 'ja' ? 'イベント後の一括整理用プロ検索コマンド' :
             lang === 'ru' ? 'Поисковые фильтры для чистки после ивента' :
             'Post-Event Storage Cleanup Search Strings'}
          </h3>
        </div>

        <div className="event-searches-grid">
          <div className="search-code-card">
            <div className="search-meta">
              <strong>age0 & !shiny & !4*</strong>
              <span>{pick({ cs: 'Chyceno dnes, vyloučí Shiny a 100% IV Hundo', en: 'Caught today, excludes shinies and 100% IV Hundos', ja: '今日捕獲した個体（色違い・100%個体を除外）', ru: 'Поймано сегодня, исключая шайни и 100% IV Hundo' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopySearch('age0 & !shiny & !4*', 'age0')}
            >
              {copiedKey === 'age0' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'age0' ? onOff.copied : onOff.copy}</span>
            </button>
          </div>

          <div className="search-code-card">
            <div className="search-meta">
              <strong>0*,1*,2* & !shiny & !favorite</strong>
              <span>{pick({ cs: 'Bezpečný filtr pro hromadný přesun smetí k profesorovi', en: 'Safe bulk trash transfer to Professor Willow', ja: '博士送り用の安全な一括整理フィルタ（色違い・お気に入り除外）', ru: 'Безопасный фильтр для массовой отправки профессору' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopySearch('0*,1*,2* & !shiny & !favorite', 'trash')}
            >
              {copiedKey === 'trash' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'trash' ? onOff.copied : onOff.copy}</span>
            </button>
          </div>

          <div className="search-code-card">
            <div className="search-meta">
              <strong>0-1attack & 3-4defense & 3-4hp</strong>
              <span>{pick({ cs: 'Kandidáti s ideálními PvP staty do Great a Ultra League', en: 'Prime Great & Ultra League PvP candidates', ja: 'スーパー・ハイパーリーグ向けの優良PvP個体候補', ru: 'Кандидаты с отличными PvP статами для Great и Ultra League' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopySearch('0-1attack & 3-4defense & 3-4hp', 'pvp')}
            >
              {copiedKey === 'pvp' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'pvp' ? onOff.copied : onOff.copy}</span>
            </button>
          </div>

          <div className="search-code-card">
            <div className="search-meta">
              <strong>evolvenew & 2*</strong>
              <span>{pick({ cs: 'Nové položky do Pokédexu pro 2× Evolve XP bonus', en: 'New Pokédex entries for 2× Evolve XP bonus', ja: '進化XP 2倍イベント向けの図鑑未登録ポケモン', ru: 'Новые записи Покедекса для бонуса 2× XP за эволюцию' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopySearch('evolvenew & 2*', 'evolve')}
            >
              {copiedKey === 'evolve' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'evolve' ? onOff.copied : onOff.copy}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
