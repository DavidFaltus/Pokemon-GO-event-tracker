'use client';

import React, { useState, useMemo } from 'react';
import type { Language } from '../data/translations';
import { 
  Clock, 
  Sparkles, 
  Zap, 
  Gift, 
  Award, 
  Copy, 
  Check, 
  HelpCircle, 
  Footprints, 
  Flame,
  Layers,
  Info
} from 'lucide-react';
import { getPokemonName } from '../utils/pokemonTranslator';
import './EggHatchingInteractiveWidget.css';

interface EggHatchingInteractiveWidgetProps {
  lang: Language;
}

type EggTier = '2km' | '5km' | '7km' | '10km' | '12km' | 'sync50km';

interface EggDetails {
  distanceKm: number;
  color: string;
  name: Record<Language, string>;
  source: Record<Language, string>;
  baseDustRange: [number, number];
  candyRange: [number, number];
  keyChases: { name: string; dexId: number; note: Record<Language, string> }[];
}

const EGG_DATA: Record<EggTier, EggDetails> = {
  '2km': {
    distanceKm: 2,
    color: '#22c55e',
    name: { cs: '2km Zelené Vejce', en: '2km Green Egg', ja: '2km タマゴ（緑）', ru: '2км Зеленое яйцо' },
    source: { cs: 'PokéStopy & Gymy', en: 'PokéStops & Gyms', ja: 'ポケストップ＆ジム', ru: 'Покестопы и гимы' },
    baseDustRange: [400, 800],
    candyRange: [5, 15],
    keyChases: [
      { name: 'Pichu', dexId: 172, note: { cs: 'Baby Pokémon • 1/64 Shiny', en: 'Baby Pokémon • 1/64 Shiny', ja: 'ベイビィ • 色違い1/64', ru: 'Бэби • Шайни 1/64' } },
      { name: 'Togepi', dexId: 175, note: { cs: 'Togekiss evoluce do Master League', en: 'Togekiss Master League meta', ja: 'トゲキッス進化先', ru: 'Для Master League' } },
      { name: 'Larvesta', dexId: 636, note: { cs: 'Ultra vzácný drop (Tier 5)', en: 'Ultra rare hatch (Tier 5)', ja: 'メラルバ（超激レア）', ru: 'Ультраредкий дроп' } }
    ]
  },
  '5km': {
    distanceKm: 5,
    color: '#eab308',
    name: { cs: '5km Žluté Vejce', en: '5km Yellow Egg', ja: '5km タマゴ（黄）', ru: '5км Желтое яйцо' },
    source: { cs: 'PokéStopy & Gymy', en: 'PokéStops & Gyms', ja: 'ポケストップ＆ジム', ru: 'Покестопы и гимы' },
    baseDustRange: [800, 1600],
    candyRange: [10, 21],
    keyChases: [
      { name: 'Machop', dexId: 66, note: { cs: 'Machamp raidový útočník', en: 'Machamp top PvE fighter', ja: 'カイリキー用高個体値', ru: 'Топ PvE боец' } },
      { name: 'Gligar', dexId: 207, note: { cs: 'Gliscor do Great League', en: 'Gliscor Great League meta', ja: 'グライオン対戦用', ru: 'Для Great League' } },
      { name: 'Larvesta', dexId: 636, note: { cs: 'Volcarona evoluce (400 Candy)', en: 'Volcarona evolution (400 Candy)', ja: 'ウルガモス進化（アメ400個）', ru: 'Для Volcarona (400 конфет)' } }
    ]
  },
  '7km': {
    distanceKm: 7,
    color: '#ec4899',
    name: { cs: '7km Růžové Vejce (Dárky)', en: '7km Pink Gift Egg', ja: '7km タマゴ（フレンドギフト）', ru: '7км Розовое яйцо (Подарки)' },
    source: { cs: 'Dárky od přátel', en: 'Gifts from Friends', ja: 'フレンドのギフト限定', ru: 'Подарки друзей' },
    baseDustRange: [800, 1600],
    candyRange: [10, 21],
    keyChases: [
      { name: 'Alolan Vulpix', dexId: 37, note: { cs: 'Alolan Ninetales (PvP Great)', en: 'Alolan Ninetales (Great League)', ja: 'アローラキュウコン（スーパーリーグ）', ru: 'Алольский Найнтейлс (Great League)' } },
      { name: 'Galarian Meowth', dexId: 52, note: { cs: 'Perrserker do raidů', en: 'Perrserker raid specialist', ja: 'ニャイキング進化（PvP・レイド）', ru: 'Эволюция в Персеркера' } },
      { name: 'Riolu', dexId: 447, note: { cs: 'Lucario evoluce • 1/64 Shiny', en: 'Lucario evolution • 1/64 Shiny', ja: 'リオル • 色違い1/64', ru: 'Эволюция в Lucario • 1/64 Shiny' } }
    ]
  },
  '10km': {
    distanceKm: 10,
    color: '#a855f7',
    name: { cs: '10km Fialové Vejce', en: '10km Purple Egg', ja: '10km タマゴ（紫）', ru: '10км Фиолетовое яйцо' },
    source: { cs: 'PokéStopy & Gymy', en: 'PokéStops & Gyms', ja: 'ポケストップ＆ジム', ru: 'Покестопы и гимы' },
    baseDustRange: [1600, 3200],
    candyRange: [16, 32],
    keyChases: [
      { name: 'Frigibax', dexId: 996, note: { cs: 'Baxcalibur dračí monstrum', en: 'Baxcalibur pseudo-legendary', ja: 'セビエ（セグレイブ進化）', ru: 'Baxcalibur дракон' } },
      { name: 'Larvitar', dexId: 246, note: { cs: 'Tyranitar Mega/Rock/Dark', en: 'Tyranitar Mega/Rock/Dark', ja: 'ヨーギラス（バンギラス進化）', ru: 'Для Mega Tyranitar' } },
      { name: 'Carbink', dexId: 703, note: { cs: 'Great League #1 Tank', en: 'Great League #1 Bulk Anchor', ja: 'メレシー（スーパーリーグ壁役）', ru: 'Топ танк Great League' } },
      { name: 'Jangmo-o', dexId: 782, note: { cs: 'Kommo-o PvP bojovník', en: 'Kommo-o Master/Ultra fighter', ja: 'ジャラコ（ジャラランガ進化）', ru: 'Kommo-o боец' } }
    ]
  },
  '12km': {
    distanceKm: 12,
    color: '#ef4444',
    name: { cs: '12km Červené Strange Vejce', en: '12km Red Strange Egg', ja: '12km 12キロタマゴ（ロケット団）', ru: '12км Красное Strange яйцо' },
    source: { cs: 'Lídři Team GO Rocket', en: 'Team GO Rocket Leaders', ja: 'リーダー（クリフ/シエラ/アルロ）', ru: 'Лидеры Команды R' },
    baseDustRange: [3200, 6400],
    candyRange: [24, 64],
    keyChases: [
      { name: 'Salandit', dexId: 757, note: { cs: 'POUZE SAMICE (12,5 %) se vyvíjí v Salazzle!', en: 'FEMALE ONLY (12.5%) evolves to Salazzle!', ja: 'メス（12.5%）のみエンニュートへ進化！', ru: 'ТОЛЬКО САМКА (12.5%) эволюционирует в Salazzle!' } },
      { name: 'Varoom', dexId: 965, note: { cs: 'Revavroom evoluce (50 Candy)', en: 'Revavroom evolution (50 Candy)', ja: 'ブロロン（ブロロローム進化）', ru: 'Revavroom эволюция' } },
      { name: 'Pawniard', dexId: 624, note: { cs: 'Bisharp / Kingambit příprava', en: 'Bisharp / Kingambit prep', ja: 'コマタナ（ドドゲザン待機）', ru: 'Подготовка к Kingambit' } },
      { name: 'Sandile', dexId: 551, note: { cs: 'Krookodile Dark/Ground', en: 'Krookodile Dark/Ground', ja: 'メグロコ（ワルビアル進化）', ru: 'Krookodile Dark/Ground' } }
    ]
  },
  'sync50km': {
    distanceKm: 10,
    color: '#38bdf8',
    name: { cs: 'Adventure Sync 50km Vejce', en: 'Adventure Sync 50km Egg', ja: 'いつでも冒険モード50kmタマゴ', ru: 'Adventure Sync 50км яйцо' },
    source: { cs: 'Pondělní odměna v 9:00 za 50 km', en: 'Monday 9:00 AM reward for 50km', ja: '月曜朝9時の週間50km達成報酬', ru: 'Награда в понедельник в 9:00 за 50км' },
    baseDustRange: [1600, 3200],
    candyRange: [16, 32],
    keyChases: [
      { name: 'Riolu', dexId: 447, note: { cs: 'Exkluzivní 1/64 Shiny pool', en: 'Exclusive 1/64 Shiny pool', ja: 'リオル（色違い確率1/64）', ru: 'Шайни пул 1/64' } },
      { name: 'Dratini', dexId: 147, note: { cs: 'Dragonite do Master League', en: 'Dragonite Master League meta', ja: 'ミニリュウ（カイリュー用）', ru: 'Dragonite для Master League' } },
      { name: 'Beldum', dexId: 374, note: { cs: 'Metagross ocelový král', en: 'Metagross Steel king', ja: 'ダンバル（メタグロス用）', ru: 'Metagross топ сталь' } }
    ]
  }
};

export const EggHatchingInteractiveWidget: React.FC<EggHatchingInteractiveWidgetProps> = ({ lang }) => {
  const [selectedTier, setSelectedTier] = useState<EggTier>('12km');
  const [incubatorType, setIncubatorType] = useState<'standard' | 'super'>('super');
  const [eventDiscount, setEventDiscount] = useState<number>(1); // 1 = normal, 0.5 = 1/2, 0.25 = 1/4
  const [starPieceActive, setStarPieceActive] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const numberLocale = lang === 'cs' ? 'cs-CZ' : lang === 'ja' ? 'ja-JP' : lang === 'ru' ? 'ru-RU' : 'en-US';
  const fmtNum = (n: number) => n.toLocaleString(numberLocale);
  const pick = (m: Record<Language, string>) => m[lang];
  const dustUnit = pick({ cs: 'Dust', en: 'Dust', ja: '砂', ru: 'пыли' });
  const candyUnit = pick({ cs: 'Candy', en: 'Candy', ja: 'アメ', ru: 'конфет' });
  const copiedLabel = pick({ cs: 'Zkopírováno!', en: 'Copied!', ja: 'コピー完了！', ru: 'Скопировано!' });
  const copyLabel = pick({ cs: 'Kopírovat', en: 'Copy', ja: 'コピー', ru: 'Копировать' });

  const tierData = EGG_DATA[selectedTier];

  // Calculate required walking distance
  const calculatedDistance = useMemo(() => {
    const incubatorFactor = incubatorType === 'super' ? (2 / 3) : 1;
    const finalDist = tierData.distanceKm * incubatorFactor * eventDiscount;
    return finalDist.toFixed(2);
  }, [tierData, incubatorType, eventDiscount]);

  // Calculate Stardust on hatch
  const dustYield = useMemo(() => {
    const [minD, maxD] = tierData.baseDustRange;
    const factor = starPieceActive ? 1.5 : 1;
    return {
      min: Math.floor(minD * factor),
      max: Math.floor(maxD * factor)
    };
  }, [tierData, starPieceActive]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    }
  };

  return (
    <div className="egg-hatching-widget-container">
      {/* Hero Header */}
      <div className="egg-widget-hero-header">
        <div className="egg-hero-title-group">
          <div className="egg-badge-pill">
            <Footprints size={16} />
            <span>{pick({ cs: 'SIMULÁTOR INKUBÁTORŮ & LÍHNUTÍ', en: 'INCUBATOR & HATCH ENGINE', ja: 'ふかそうち＆タマゴ孵化計算機', ru: 'СИМУЛЯТОР ИНКУБАТОРОВ И ВЫСИЖИВАНИЯ' })}</span>
          </div>
          <h2>
            {lang === 'cs' ? 'Líhnutí Vajec: Kalkulačka Vzdálenosti & Šance na Salandit' :
             lang === 'ja' ? 'タマゴ孵化攻略：距離短縮計算機＆ヤトウモリ厳選' :
             lang === 'ru' ? 'Высиживание яиц: Калькулятор дистанции и охота на Salandit' :
             'Egg Hatching Mastery: Distance Calculator & Salandit Chase Engine'}
          </h2>
          <p>
            {lang === 'cs' ? 'Optimalizace Super Inkubátorů, simulátor zkrácení vzdálenosti při eventech, výnosy Stardustu a šance na 12,5% samičku Salandita.' :
             lang === 'ja' ? 'スーパーふかそうちの倍率計算、イベント短縮重複シミュレータ、獲得すな計算、12.5%のメス限定ヤトウモリ厳選術。' :
             lang === 'ru' ? 'Оптимизация супер-инкубаторов, расчет сокращения дистанции на ивентах, награды пыли и охота на самку Salandit (12.5%).' :
             'Super Incubator efficiency math, event distance stacking simulator, Stardust yield ranges, and the 12.5% Female Salandit chase.'}
          </p>
        </div>

        {/* Tier Selector Buttons */}
        <div className="egg-tier-buttons-row">
          {(Object.keys(EGG_DATA) as EggTier[]).map((tierKey) => {
            const t = EGG_DATA[tierKey];
            return (
              <button
                key={tierKey}
                type="button"
                className={`egg-tier-btn ${selectedTier === tierKey ? 'selected' : ''}`}
                style={{ '--tier-accent': t.color } as React.CSSProperties}
                onClick={() => setSelectedTier(tierKey)}
              >
                <div className="tier-dot" style={{ backgroundColor: t.color }} />
                <span>{t.name[lang]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Distance & Incubator Simulator Card */}
      <div className="egg-card-panel">
        <div className="panel-title-bar">
          <Zap size={20} color="var(--accent-color, #4FC3F7)" />
          <h3>
            {lang === 'cs' ? 'Kalkulačka Zkrácení Vzdálenosti & Odměn z Líhnutí' :
             lang === 'ja' ? '距離短縮＆孵化リワード計算シミュレータ' :
             lang === 'ru' ? 'Калькулятор дистанции и наград за высиживание' :
             'Distance Discount & Hatch Rewards Simulator'}
          </h3>
        </div>

        {/* Incubator & Event Controls */}
        <div className="incubator-controls-grid">
          <div className="control-group">
            <label>{pick({ cs: 'Typ Inkubátoru:', en: 'Incubator Type:', ja: 'ふかそうちの種類：', ru: 'Тип инкубатора:' })}</label>
            <div className="btn-toggle-row">
              <button
                type="button"
                className={`toggle-option ${incubatorType === 'standard' ? 'active' : ''}`}
                onClick={() => setIncubatorType('standard')}
              >
                <span>{pick({ cs: 'Standardní (1,0×)', en: 'Standard (1.0×)', ja: '通常ふかそうち (1.0×)', ru: 'Обычный (1,0×)' })}</span>
              </button>
              <button
                type="button"
                className={`toggle-option super ${incubatorType === 'super' ? 'active' : ''}`}
                onClick={() => setIncubatorType('super')}
              >
                <span>{pick({ cs: 'Super Inkubátor (0,67×)', en: 'Super Incubator (0.67×)', ja: 'スーパーふかそうち (0.67×)', ru: 'Супер-инкубатор (0,67×)' })}</span>
              </button>
            </div>
          </div>

          <div className="control-group">
            <label>{pick({ cs: 'Eventový Bonus na Vzdálenost:', en: 'Event Hatch Distance Modifier:', ja: 'イベント孵化距離ボーナス：', ru: 'Ивентовый бонус дистанции:' })}</label>
            <div className="btn-toggle-row">
              <button
                type="button"
                className={`toggle-option ${eventDiscount === 1 ? 'active' : ''}`}
                onClick={() => setEventDiscount(1)}
              >
                <span>{pick({ cs: 'Standard (1×)', en: 'Standard (1×)', ja: '通常 (1×)', ru: 'Стандарт (1×)' })}</span>
              </button>
              <button
                type="button"
                className={`toggle-option discount ${eventDiscount === 0.5 ? 'active' : ''}`}
                onClick={() => setEventDiscount(0.5)}
              >
                <span>{pick({ cs: '1/2 Vzdálenost', en: '1/2 Distance', ja: '距離 1/2', ru: '1/2 дистанции' })}</span>
              </button>
              <button
                type="button"
                className={`toggle-option discount ${eventDiscount === 0.25 ? 'active' : ''}`}
                onClick={() => setEventDiscount(0.25)}
              >
                <span>{pick({ cs: '1/4 Vzdálenost 🔥', en: '1/4 Distance 🔥', ja: '距離 1/4 🔥', ru: '1/4 дистанции 🔥' })}</span>
              </button>
            </div>
          </div>

          <div className="control-group">
            <label>{pick({ cs: 'Aktivní Star Piece (+50 % Stardust):', en: 'Star Piece Active (+50% Stardust):', ja: 'ほしのかけら使用（すな+50%）：', ru: 'Активный Star Piece (+50% пыли):' })}</label>
            <button
              type="button"
              className={`toggle-option starpiece ${starPieceActive ? 'active' : ''}`}
              onClick={() => setStarPieceActive(!starPieceActive)}
            >
              <Sparkles size={16} />
              <span>
                {starPieceActive
                  ? pick({ cs: 'Star Piece ZAPNUT', en: 'Star Piece ON', ja: 'ほしのかけら ON', ru: 'Star Piece ВКЛ' })
                  : pick({ cs: 'Star Piece VYPNUT', en: 'Star Piece OFF', ja: 'ほしのかけら OFF', ru: 'Star Piece ВЫКЛ' })}
              </span>
            </button>
          </div>
        </div>

        {/* Live Calculation Display Box */}
        <div className="hatch-results-box" style={{ borderColor: tierData.color }}>
          <div className="hatch-distance-metric">
            <span className="dist-label">{pick({ cs: 'Potřebná Vzdálenost k Vylíhnutí:', en: 'Required Walking Distance:', ja: '孵化に必要な歩行距離：', ru: 'Необходимая дистанция ходьбы:' })}</span>
            <div className="dist-val-row">
              <strong className="dist-val" style={{ color: tierData.color }}>{calculatedDistance} km</strong>
              {calculatedDistance !== tierData.distanceKm.toFixed(2) && (
                <span className="dist-original">
                  {pick({
                    cs: `z původních ${tierData.distanceKm} km`,
                    en: `down from ${tierData.distanceKm} km`,
                    ja: `通常 ${tierData.distanceKm} km から短縮`,
                    ru: `вместо ${tierData.distanceKm} км`
                  })}
                </span>
              )}
            </div>
          </div>

          <div className="hatch-rewards-grid">
            <div className="reward-item">
              <span className="reward-title">{pick({ cs: 'Stardust z vylíhnutí:', en: 'Stardust on Hatch:', ja: '孵化時のほしのすな：', ru: 'Пыль за высиживание:' })}</span>
              <strong className="reward-val dust">
                +{fmtNum(dustYield.min)} – {fmtNum(dustYield.max)} {dustUnit}
              </strong>
            </div>

            <div className="reward-item">
              <span className="reward-title">{pick({ cs: 'Garantované Candy:', en: 'Guaranteed Candy:', ja: '確定獲得アメ：', ru: 'Гарантированные конфеты:' })}</span>
              <strong className="reward-val candy">
                +{tierData.candyRange[0]} – {tierData.candyRange[1]} {candyUnit}
              </strong>
            </div>

            <div className="reward-item">
              <span className="reward-title">{pick({ cs: 'Garantovaná IV Podlaha:', en: 'Guaranteed IV Floor:', ja: '最低個体値保証：', ru: 'Минимальный порог IV:' })}</span>
              <strong className="reward-val hundo">{pick({ cs: '10 / 10 / 10 (Min 67 %)', en: '10 / 10 / 10 (Min 67%)', ja: '10 / 10 / 10（最低67%）', ru: '10 / 10 / 10 (мин. 67%)' })}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Featured Chase Species in This Tier */}
      <div className="egg-card-panel">
        <div className="panel-title-bar">
          <Award size={20} color="#facc15" />
          <h3>
            {lang === 'cs' ? `Nejcennější Pokémoni z ${tierData.name[lang]}` :
             lang === 'ja' ? `${tierData.name[lang]}の目玉レアポケモン` :
             lang === 'ru' ? `Главные покемоны из ${tierData.name[lang]}` :
             `Top Chase Species in ${tierData.name[lang]}`}
          </h3>
        </div>

        <div className="chase-species-grid">
          {tierData.keyChases.map((chase) => (
            <div key={chase.name} className="chase-card">
              <img 
                src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${chase.dexId}.png`}
                alt={getPokemonName(chase.name, lang)}
                className="chase-artwork"
                loading="lazy"
              />
              <div className="chase-info">
                <strong>{getPokemonName(chase.name, lang)}</strong>
                <span className="chase-note">{chase.note[lang]}</span>
              </div>
            </div>
          ))}
        </div>

        {selectedTier === '12km' && (
          <div className="salandit-callout-strip">
            <Flame size={18} color="#ef4444" />
            <div className="callout-content">
              <strong>{pick({
                cs: 'POZOR NA POHLAVÍ SALANDITA (12,5 % Samice):',
                en: 'SALANDIT GENDER RATIO WARNING (12.5% Female):',
                ja: 'ヤトウモリの性別比率に注意（メスは12.5%のみ）：',
                ru: 'ВНИМАНИЕ К ПОЛУ SALANDIT (самка лишь 12,5%):'
              })}</strong>
              <span>
                {pick({
                  cs: 'Pouze SAMICE Salandita se může vyvinout v mocného Salazzle! Samec (87,5 % šance na vylíhnutí) se vyvinout NEMŮŽE a slouží pouze k transferu za Candy.',
                  en: 'Only FEMALE Salandit can evolve into the venomous Salazzle! Male Salandit (87.5% hatch rate) cannot evolve under any circumstances.',
                  ja: 'エンニュートへ進化できるのはメス（12.5%）のヤトウモリだけです！オス（87.5%）はいかなる場合も進化できません。',
                  ru: 'Только САМКА Salandit может эволюционировать в Salazzle! Самец (шанс 87,5%) не эволюционирует ни при каких условиях.'
                })}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Adventure Sync Weekly Strategy Card */}
      <div className="egg-card-panel">
        <div className="panel-title-bar">
          <Footprints size={20} color="#38bdf8" />
          <h3>
            {lang === 'cs' ? 'Adventure Sync: Pondělní Odměna v 9:00 & Star Piece Trik' :
             lang === 'ja' ? 'いつでも冒険モード：月曜朝9時の報酬＆ほしのかけら裏技' :
             lang === 'ru' ? 'Adventure Sync: Награды понедельника в 9:00 и трик со Star Piece' :
             'Adventure Sync: Monday 9:00 AM Reward Engine & Star Piece Trick'}
          </h3>
        </div>

        <div className="sync-milestones-row">
          <div className="sync-milestone-pill">
            <span className="km-badge">25 km</span>
            <div className="milestone-details">
              <strong>{pick({ cs: `5km Vejce + ${fmtNum(1000)} Dust`, en: `5km Egg + ${fmtNum(1000)} Dust`, ja: `5kmタマゴ＋砂${fmtNum(1000)}`, ru: `5км яйцо + ${fmtNum(1000)} пыли` })}</strong>
              <span>{pick({ cs: '+3 Rare Candy / Silver Pinap', en: '+3 Rare Candies / Silver Pinap', ja: 'ふしぎなアメ×3 / ぎんのパイルのみ', ru: '+3 редких конфеты / Silver Pinap' })}</span>
            </div>
          </div>

          <div className="sync-milestone-pill highlighted">
            <span className="km-badge gold">50 km 🏆</span>
            <div className="milestone-details">
              <strong>{pick({ cs: `Exkluzivní 10km Vejce + ${fmtNum(16000)} Dust!`, en: `Exclusive 10km Egg + ${fmtNum(16000)} Dust!`, ja: `限定10kmタマゴ＋砂${fmtNum(16000)}！`, ru: `Особое 10км яйцо + ${fmtNum(16000)} пыли!` })}</strong>
              <span>{pick({ cs: '+5 Rare Candy + 1/64 Riolu pool', en: '+5 Rare Candies + 1/64 Riolu pool', ja: 'ふしぎなアメ×5＋リオル色違い1/64枠', ru: '+5 редких конфет + пул Riolu (1/64)' })}</span>
            </div>
          </div>

          <div className="sync-milestone-pill">
            <span className="km-badge purple">100 km</span>
            <div className="milestone-details">
              <strong>{pick({ cs: `${fmtNum(24000)} Stardustu!`, en: `${fmtNum(24000)} Stardust!`, ja: `ほしのすな ${fmtNum(24000)}！`, ru: `${fmtNum(24000)} звёздной пыли!` })}</strong>
              <span>{pick({ cs: 'Pro grinding maraton', en: 'For hardcore walking weeks', ja: 'ガチ周回トレーナー向け', ru: 'Для марафона ходьбы' })}</span>
            </div>
          </div>
        </div>

        <div className="pro-tip-strip">
          <Sparkles size={16} />
          <span>
            {pick({
              cs: 'PONDĚLNÍ STAR PIECE TRIK: Nezapínejte hru před 9:00 v pondělí ráno. Zapněte aplikaci v 8:58, okamžitě aktivujte Star Piece! V 9:00 naskočí popup Adventure Sync a získáte 24 000 Stardustu namísto 16 000 za 50 km!',
              en: 'MONDAY STAR PIECE TRICK: Do not launch Pokémon GO before 9:00 AM on Monday. Boot the app at 8:58 AM, activate a Star Piece immediately! At 9:00 AM the Adventure Sync banner pops up, paying 24,000 Stardust instead of 16,000 for 50km!',
              ja: '月曜ほしのかけら裏技：月曜朝9時前にアプリを開かず、8:58に起動して即座に「ほしのかけら」を使用！9:00に週間リワードが表示され、50km報酬のほしのすなが16,000→24,000に増量します！',
              ru: 'ТРИК СО STAR PIECE В ПОНЕДЕЛЬНИК: Не открывайте игру до 9:00 утра в понедельник. Запустите её в 8:58 и сразу активируйте Star Piece! В 9:00 появится окно Adventure Sync, и за 50 км вы получите 24 000 пыли вместо 16 000!'
            })}
          </span>
        </div>
      </div>

      {/* 1-Click Search Operators */}
      <div className="egg-card-panel">
        <div className="panel-title-bar">
          <Copy size={20} color="#facc15" />
          <h3>
            {lang === 'cs' ? 'Vyhledávací Filtry pro Vylíhnuté Pokémony' :
             lang === 'ja' ? 'タマゴ孵化ポケモン専用検索コマンド' :
             lang === 'ru' ? 'Поисковые фильтры для вылупившихся покемонов' :
             'One-Click Hatched Pokémon Search Operators'}
          </h3>
        </div>

        <div className="egg-searches-grid">
          <div className="search-code-card">
            <div className="search-meta">
              <strong>hatched</strong>
              <span>{pick({ cs: 'Všichni Pokémoni vylíhnutí z vajec', en: 'All Pokémon hatched from eggs', ja: 'タマゴから孵化したすべてのポケモン', ru: 'Все покемоны, вылупившиеся из яиц' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopy('hatched', 'hatched')}
            >
              {copiedKey === 'hatched' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'hatched' ? copiedLabel : copyLabel}</span>
            </button>
          </div>

          <div className="search-code-card">
            <div className="search-meta">
              <strong>hatched & shiny</strong>
              <span>{pick({ cs: 'Vzácné Shiny úlovky z vajec (1/64 baby odds)', en: 'Rare Shiny egg hatches (1/64 baby odds)', ja: 'タマゴ孵化の色違い個体（ベイビィ確率1/64）', ru: 'Редкие шайни из яиц (шанс 1/64 для бэби)' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopy('hatched & shiny', 'hatchedshiny')}
            >
              {copiedKey === 'hatchedshiny' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'hatchedshiny' ? copiedLabel : copyLabel}</span>
            </button>
          </div>

          <div className="search-code-card">
            <div className="search-meta">
              <strong>hatched & 4*</strong>
              <span>{pick({ cs: '100% IV Hundo z vajec (1 z 216 šance)', en: '100% IV Hundos hatched from eggs (1 in 216 chance)', ja: 'タマゴ産の個体値100%（1/216の確率）', ru: '100% IV Hundo из яиц (шанс 1 из 216)' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopy('hatched & 4*', 'hatchedhundo')}
            >
              {copiedKey === 'hatchedhundo' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'hatchedhundo' ? copiedLabel : copyLabel}</span>
            </button>
          </div>

          <div className="search-code-card">
            <div className="search-meta">
              <strong>eggsonly</strong>
              <span>{pick({ cs: 'Baby Pokémoni dostupní výhradně z vajec', en: 'Baby Pokémon obtainable strictly through egg hatching', ja: 'タマゴ孵化限定で入手できるベイビィポケモン', ru: 'Бэби-покемоны, доступные только из яиц' })}</span>
            </div>
            <button 
              type="button" 
              className="copy-chip-btn"
              onClick={() => handleCopy('eggsonly', 'eggsonly')}
            >
              {copiedKey === 'eggsonly' ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              <span>{copiedKey === 'eggsonly' ? copiedLabel : copyLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
