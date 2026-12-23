'use client';

import React, { useState, useMemo } from 'react';
import type { Language } from '../data/translations';
import { Sparkles, Target, Swords, AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Info, HelpCircle } from 'lucide-react';
import './GalarianBirdsInteractiveWidget.css';

interface GalarianBirdsInteractiveWidgetProps {
  lang: Language;
}

interface BirdData {
  id: 'articuno' | 'zapdos' | 'moltres';
  name: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
  types: string[];
  baseAtk: number;
  baseDef: number;
  baseSta: number;
  maxCpL50: number;
  distance: string;
  weatherBoost: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
  hundoCpL30: number;
  hundoCpL35: number;
  regularImage: string;
  shinyImage: string;
  shinyLore: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
  circleLockTip: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
}

const BIRDS: BirdData[] = [
  {
    id: 'articuno',
    name: {
      cs: 'Galarian Articuno',
      en: 'Galarian Articuno',
      ja: 'ガラルフリーザー',
      ru: 'Galarian Articuno',
    },
    types: ['Psychic', 'Flying'],
    baseAtk: 250,
    baseDef: 197,
    baseSta: 207,
    maxCpL50: 4059,
    distance: '5.0 m (Střední vzdálenost)',
    weatherBoost: {
      cs: 'Větrno (Windy)',
      en: 'Windy',
      ja: '強風（Windy）',
      ru: 'Ветрено (Windy)',
    },
    hundoCpL30: 3077,
    hundoCpL35: 3334,
    regularImage: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10169.png',
    shinyImage: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/10169.png',
    shinyLore: {
      cs: 'Vzdává poctu původnímu Kanto Articunovi — magentové peří nahrazuje chladné ledově modré zbarvení.',
      en: 'Homages classic Kanto Articuno — swaps deep magenta plumage for crystalline pale ice-blue feathers.',
      ja: '初代カントーフリーザーへのオマージュ：紫の羽が淡いアイスブルーへと変化します。',
      ru: 'Отсылка к классическому Артикуно из Канто — глубокий пурпур сменяется ледяным голубым оперением.',
    },
    circleLockTip: {
      cs: 'Vznáší se ve vzduchu. Zamkněte kruh na 20 %, vyčkejte po útoku na pokles do spodní polohy a házejte na vrcholu máchnutí křídel.',
      en: 'Hovers in mid-air. Lock target circle to 20%, wait for lower resting recovery, and throw during peak wing sweep.',
      ja: '滞空型。サークルを20%で固定し、威嚇後の下降時に翼を大きく羽ばたかせた瞬間に投げてください。',
      ru: 'Парит в воздухе. Зафиксируйте круг на 20%, дождитесь опускания после атаки и бросайте на взмахе крыльев.',
    },
  },
  {
    id: 'zapdos',
    name: {
      cs: 'Galarian Zapdos',
      en: 'Galarian Zapdos',
      ja: 'ガラルサンダー',
      ru: 'Galarian Zapdos',
    },
    types: ['Fighting', 'Flying'],
    baseAtk: 252,
    baseDef: 189,
    baseSta: 207,
    maxCpL50: 4012,
    distance: '3.5 m (Velmi blízko!)',
    weatherBoost: {
      cs: 'Zataženo / Větrno (Cloudy / Windy)',
      en: 'Cloudy / Windy',
      ja: '曇り / 強風（Cloudy / Windy）',
      ru: 'Облачно / Ветрено (Cloudy / Windy)',
    },
    hundoCpL30: 3042,
    hundoCpL35: 3295,
    regularImage: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10170.png',
    shinyImage: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/10170.png',
    shinyLore: {
      cs: 'Odkaz na Kanto Zapdose — tmavé tělo běžce září elektricky žlutým peřím s jasně oranžovým zobákem a spáry.',
      en: 'Tribute to Kanto Zapdos — dark runner body transforms into vibrant electric yellow with bright orange beak and claws.',
      ja: '初代サンダーを再現：黒橙のボディが鮮やかなエレクトリックイエローと鮮烈なオレンジの嘴に輝きます。',
      ru: 'Дань уважения Канто Запдосу — темное оперение бегуна заменяется на ярко-желтое с оранжевым клювом и лапами.',
    },
    circleLockTip: {
      cs: 'Stojí na zemi velmi blízko kameře. Pozor na přehození! Vyžaduje krátký a rychlý švih ihned po jeho agresivním výpadu.',
      en: 'Ground runner extremely close to the camera. Do not overthrow! Requires a short, rapid flick right as its charge animation finishes.',
      ja: '手前接近型。奥に投げすぎると外れます！威嚇の突進モーション終了直後に短く鋭いフリックで投げましょう。',
      ru: 'Стоит очень близко к камере. Осторожно, не перебросьте! Нужен короткий резкий свайп сразу после выпада.',
    },
  },
  {
    id: 'moltres',
    name: {
      cs: 'Galarian Moltres',
      en: 'Galarian Moltres',
      ja: 'ガラルファイヤー',
      ru: 'Galarian Moltres',
    },
    types: ['Dark', 'Flying'],
    baseAtk: 202,
    baseDef: 231,
    baseSta: 207,
    maxCpL50: 3580,
    distance: '6.0 m (Nejvzdálenější)',
    weatherBoost: {
      cs: 'Mlha / Větrno (Fog / Windy)',
      en: 'Fog / Windy',
      ja: '霧 / 強風（Fog / Windy）',
      ru: 'Туман / Ветрено (Fog / Windy)',
    },
    hundoCpL30: 2715,
    hundoCpL35: 2941,
    regularImage: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10171.png',
    shinyImage: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/10171.png',
    shinyLore: {
      cs: 'Nádherná zlatá pocta Kanto Moltresovi — purpurově černé tělo září zlatem a je obklopeno zářivě neonově růžovým plamenem.',
      en: 'Breathtaking golden tribute to Kanto Moltres — dark plumage turns radiant gold enveloped in hot-pink fiery aura.',
      ja: '初代ファイヤーの究極進化：黒紫の炎から黄金色のボディとネオンピンクの神々しいオーラへと一変します。',
      ru: 'Потрясающая золотая дань Канто Молтресу — золотое тело, окутанное неоново-розовым пламенем.',
    },
    circleLockTip: {
      cs: 'Nejvzdálenější cíl. Oheň na křídlech není hitbox! Hoďte vysoký a silný oblouk mířený přímo do středu trupu.',
      en: 'Deepest target model. Flaming plumage does not count toward hitbox! Throw a high, powerful arc straight at the chest core.',
      ja: '最遠距離。翼の炎には当たり判定がありません！胸の中心部を狙って、高く力強い大きなアークを描いて投げてください。',
      ru: 'Самая дальняя цель. Огонь на крыльях не входит в хитбокс! Бросайте высоким сильным полукругом точно в центр груди.',
    },
  },
];

const CPM_TABLE: Record<number, number> = {
  1: 0.094, 2: 0.16639787, 3: 0.21573247, 4: 0.25572005, 5: 0.29024988,
  6: 0.3210876, 7: 0.34921268, 8: 0.37523559, 9: 0.39956728, 10: 0.42250001,
  11: 0.44310755, 12: 0.46279839, 13: 0.48168495, 14: 0.49985844, 15: 0.51739395,
  16: 0.53435433, 17: 0.55079269, 18: 0.56674736, 19: 0.5822464, 20: 0.59740001,
  21: 0.61222447, 22: 0.62673994, 23: 0.6409657, 24: 0.65492161, 25: 0.667934,
  26: 0.6807686, 27: 0.69342087, 28: 0.7058957, 29: 0.71819777, 30: 0.7317,
  31: 0.73776948, 32: 0.74378947, 33: 0.74976104, 34: 0.75568551, 35: 0.76156384,
};

interface IvCombination {
  lvl: number;
  ivA: number;
  ivD: number;
  ivS: number;
  pct: number;
}

export const GalarianBirdsInteractiveWidget: React.FC<GalarianBirdsInteractiveWidgetProps> = ({ lang }) => {
  const [selectedBirdId, setSelectedBirdId] = useState<'articuno' | 'zapdos' | 'moltres'>('articuno');
  const [isShiny, setIsShiny] = useState<boolean>(false);
  const [inputCp, setInputCp] = useState<string>('2450');
  const [weatherBoosted, setWeatherBoosted] = useState<boolean>(false);
  const [showAllCombinations, setShowAllCombinations] = useState<boolean>(false);

  const currentBird = useMemo(() => {
    return BIRDS.find(b => b.id === selectedBirdId) || BIRDS[0];
  }, [selectedBirdId]);

  // Real-time IV combinations calculation
  const analysisResult = useMemo(() => {
    const cpNum = parseInt(inputCp, 10);
    if (isNaN(cpNum) || cpNum < 10 || cpNum > 4100) {
      return null;
    }

    const minLvl = weatherBoosted ? 6 : 1;
    const maxLvl = weatherBoosted ? 35 : 30;
    const minIv = weatherBoosted ? 4 : 0;

    const matches: IvCombination[] = [];

    for (let lvl = minLvl; lvl <= maxLvl; lvl++) {
      const mult = CPM_TABLE[lvl] * CPM_TABLE[lvl];
      for (let ivA = minIv; ivA <= 15; ivA++) {
        for (let ivD = minIv; ivD <= 15; ivD++) {
          for (let ivS = minIv; ivS <= 15; ivS++) {
            const calculatedCp = Math.max(
              10,
              Math.floor(((currentBird.baseAtk + ivA) * Math.sqrt(currentBird.baseDef + ivD) * Math.sqrt(currentBird.baseSta + ivS) * mult) / 10)
            );
            if (calculatedCp === cpNum) {
              matches.push({
                lvl,
                ivA,
                ivD,
                ivS,
                pct: Math.round(((ivA + ivD + ivS) / 45) * 1000) / 10,
              });
            }
          }
        }
      }
    }

    if (matches.length === 0) {
      return { valid: false, count: 0, minPct: 0, maxPct: 0, minLvl: 0, maxLvl: 0, isHundoPossible: false, matches: [] };
    }

    matches.sort((a, b) => b.pct - a.pct);
    const minPct = Math.min(...matches.map(m => m.pct));
    const maxPct = Math.max(...matches.map(m => m.pct));
    const minLevelFound = Math.min(...matches.map(m => m.lvl));
    const maxLevelFound = Math.max(...matches.map(m => m.lvl));
    const isHundoPossible = matches.some(m => m.pct === 100);

    // Calculate approximate single-throw catch probability (Ultra Ball + Golden Razz + Curved Excellent + Platinum Medals)
    const midLvl = Math.round((minLevelFound + maxLevelFound) / 2);
    const cpmVal = CPM_TABLE[midLvl] || 0.65;
    const bcr = 0.003;
    const multiplier = 2.0 * 2.5 * 1.7 * 2.0 * 1.4; // 23.8x
    const singleCatchOdds = Math.round((1 - Math.pow(1 - (bcr / (2 * cpmVal)), multiplier)) * 1000) / 10;

    return {
      valid: true,
      count: matches.length,
      minPct,
      maxPct,
      minLvl: minLevelFound,
      maxLvl: maxLevelFound,
      isHundoPossible,
      singleCatchOdds,
      matches,
    };
  }, [inputCp, currentBird, weatherBoosted]);

  return (
    <div className="galarian-interactive-showroom card">
      {/* Background ambient glow */}
      <div
        className={`galarian-ambient-glow ${
          isShiny ? 'is-shiny' : `is-${selectedBirdId}`
        }`}
      />

      {/* Header Deck: Bird Selector Tabs */}
      <div className="galarian-header-deck">
        <div className="galarian-bird-tabs">
          {BIRDS.map(b => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBirdId(b.id)}
              className={`galarian-bird-tab-btn${selectedBirdId === b.id ? ' is-active' : ''}`}
            >
              {b.id === 'articuno' ? '❄️' : b.id === 'zapdos' ? '⚡' : '🔥'}
              {b.name[lang] || b.name.en}
            </button>
          ))}
        </div>

        {/* Normal vs Shiny Switcher */}
        <button
          type="button"
          onClick={() => setIsShiny(!isShiny)}
          className={`galarian-shiny-toggle-btn${isShiny ? ' is-shiny' : ''}`}
        >
          <Sparkles size={16} color={isShiny ? '#facc15' : '#94a3b8'} />
          {isShiny ? (lang === 'cs' ? '⭐ SHINY AKTIVNÍ (0% FLEE)' : '⭐ SHINY ACTIVE (0% FLEE)') : (lang === 'cs' ? 'Přepnout na Shiny' : 'Toggle Shiny')}
        </button>
      </div>

      {/* Main Grid: Bird Showcase Left, CP/IV Analyzer Right */}
      <div className="galarian-main-grid">
        {/* Left Card: High-Res Artwork & Species Field Intel */}
        <div className={`galarian-artwork-card${isShiny ? ' is-shiny' : ''}`}>
          {/* Official Artwork Display with Glow */}
          <div className="galarian-artwork-stage">
            <img
              src={isShiny ? currentBird.shinyImage : currentBird.regularImage}
              alt={currentBird.name[lang] || currentBird.name.en}
              className={`galarian-artwork-img${isShiny ? ' is-shiny' : ''}`}
            />
            {isShiny && (
              <span className="galarian-shiny-badge">
                SHINY 0% FLEE
              </span>
            )}
          </div>

          <h3 className={`galarian-bird-title${isShiny ? ' is-shiny' : ''}`}>
            {currentBird.name[lang] || currentBird.name.en}
          </h3>

          <div className="galarian-types-row">
            {currentBird.types.map(t => (
              <span key={t} className="galarian-type-pill">
                {t}
              </span>
            ))}
          </div>

          <p className={`galarian-bird-lore${isShiny ? ' is-shiny' : ''}`}>
            {isShiny
              ? (currentBird.shinyLore[lang] || currentBird.shinyLore.en)
              : (lang === 'cs'
                  ? `Základní BCR činí 0,3 % s 90% Flee Rate po každém neúspěšném hodu.`
                  : `Features a 0.3% Base Catch Rate and 90% Flee Rate on every breakout.`)}
          </p>

          {/* Quick Specs Pill Row */}
          <div className="galarian-specs-grid">
            <div>
              <span className="galarian-spec-label">Max CP (L50):</span>
              <strong className="galarian-spec-value-hundo">{currentBird.maxCpL50} CP</strong>
            </div>
            <div>
              <span className="galarian-spec-label">Vzdálenost hodu:</span>
              <strong className="galarian-spec-value-distance">{currentBird.distance}</strong>
            </div>
            <div>
              <span className="galarian-spec-label">L30 Hundo CP:</span>
              <strong className="galarian-spec-value-l30">{currentBird.hundoCpL30} CP</strong>
            </div>
            <div>
              <span className="galarian-spec-label">L35 WB Hundo:</span>
              <strong className="galarian-spec-value-l35">{currentBird.hundoCpL35} CP</strong>
            </div>
          </div>
        </div>

        {/* Right Card: Instant CP & IV Analyzer Tool */}
        <div className="galarian-analyzer-card">
          <div className="galarian-analyzer-header">
            <Target size={20} color="var(--accent-color, #4FC3F7)" />
            <h4 className="galarian-analyzer-title">
              {lang === 'cs' ? 'Kalkulačka odchytu: Zadej CP z obrazovky' : 'Catch Calculator: Enter Wild CP'}
            </h4>
          </div>

          <p className="galarian-analyzer-desc">
            {lang === 'cs'
              ? 'Narazil jsi na Galarian ptáka při chůzi? Zadej jeho CP a zjisti jeho možný IV rozsah a doporučení, zda hodit Master Ball.'
              : 'Encountered a wild Galarian Bird? Enter its CP to evaluate its IV percentage range and Master Ball recommendation.'}
          </p>

          {/* CP Input Field & Weather Boost Toggle */}
          <div className="galarian-cp-row">
            <div className="galarian-cp-input-wrap">
              <input
                type="number"
                min="10"
                max="4100"
                value={inputCp}
                onChange={(e) => setInputCp(e.target.value)}
                placeholder="Např. 2450"
                className="galarian-cp-input"
              />
              <span className="galarian-cp-unit">
                CP
              </span>
            </div>

            <label className="galarian-wb-label">
              <input
                type="checkbox"
                checked={weatherBoosted}
                onChange={(e) => setWeatherBoosted(e.target.checked)}
                className="galarian-wb-checkbox"
              />
              <span>{lang === 'cs' ? 'Weather Boost' : 'Weather Boost'}</span>
            </label>
          </div>

          {/* Quick Preset Buttons */}
          <div className="galarian-preset-row">
            <button
              type="button"
              onClick={() => setInputCp('45')}
              className="galarian-preset-btn"
            >
              Level 1 (45 CP)
            </button>
            <button
              type="button"
              onClick={() => setInputCp('1480')}
              className="galarian-preset-btn"
            >
              Great League (1480 CP)
            </button>
            <button
              type="button"
              onClick={() => setInputCp(currentBird.hundoCpL30.toString())}
              className="galarian-preset-btn is-l30"
            >
              L30 Hundo ({currentBird.hundoCpL30} CP)
            </button>
            <button
              type="button"
              onClick={() => { setInputCp(currentBird.hundoCpL35.toString()); setWeatherBoosted(true); }}
              className="galarian-preset-btn is-l35"
            >
              L35 WB ({currentBird.hundoCpL35} CP)
            </button>
          </div>

          {/* Result Output Card */}
          {analysisResult && analysisResult.valid ? (
            <div className={`galarian-result-box${analysisResult.isHundoPossible ? ' is-hundo' : ''}`}>
              {/* Strategic Catch Recommendation Alert */}
              {isShiny ? (
                <div className="galarian-alert-banner is-shiny">
                  <CheckCircle2 size={18} color="#facc15" />
                  <span>{lang === 'cs' ? '⭐ SHINY: 0% FLEE RATE! NEHÁZEJ MASTER BALL — chytej v klidu Ultra Ballem!' : '⭐ SHINY: 0% FLEE RATE! DO NOT THROW MASTER BALL — use Ultra Balls safely!'}</span>
                </div>
              ) : analysisResult.isHundoPossible ? (
                <div className="galarian-alert-banner is-hundo">
                  <AlertCircle size={18} color="#facc15" />
                  <span>{lang === 'cs' ? '🔥 MASTER BALL ALERT: Může to být 100% IV Hundo! Doporučeno hodit Master Ball!' : '🔥 MASTER BALL ALERT: Potential 100% IV Hundo! High recommendation for Master Ball!'}</span>
                </div>
              ) : parseInt(inputCp, 10) <= 50 ? (
                <div className="galarian-alert-banner is-level1">
                  <CheckCircle2 size={18} color="#4ade80" />
                  <span>{lang === 'cs' ? '🎯 Level 1 pták: Šance na chycení Ultra Ballem je přes 30 % — Master Ball není potřeba.' : '🎯 Level 1 spawn: Ultra Ball catch rate exceeds 30% — save your Master Ball.'}</span>
                </div>
              ) : parseInt(inputCp, 10) <= 1500 ? (
                <div className="galarian-alert-banner is-gl">
                  <Swords size={18} color="#38bdf8" />
                  <span>{lang === 'cs' ? '⚔️ Great League způsobilý (<1500 CP)! Zvaž Ultra Ball s Golden Razz.' : '⚔️ Great League eligible (<1500 CP)! Great candidate for PvP.'}</span>
                </div>
              ) : (
                <div className="galarian-alert-banner is-standard">
                  <Info size={18} color="#38bdf8" />
                  <span>{lang === 'cs' ? '👍 Běžné setkání: Zastav se, použij Golden Razz Berry + Ultra Ball.' : '👍 Standard encounter: Halt movement, feed Golden Razz Berry and throw curved Ultra Ball.'}</span>
                </div>
              )}

              {/* Data Metric Grid */}
              <div className="galarian-metrics-grid">
                <div className="galarian-metric-tile">
                  <span className="galarian-metric-label">Možné IV</span>
                  <strong className={`galarian-metric-value${analysisResult.maxPct >= 90 ? ' is-high-iv' : ''}`}>
                    {analysisResult.minPct}% – {analysisResult.maxPct}%
                  </strong>
                </div>

                <div className="galarian-metric-tile">
                  <span className="galarian-metric-label">Možný Level</span>
                  <strong className="galarian-metric-value is-level">
                    L{analysisResult.minLvl} – L{analysisResult.maxLvl}
                  </strong>
                </div>

                <div className="galarian-metric-tile">
                  <span className="galarian-metric-label">Šance 1 hodu</span>
                  <strong className="galarian-metric-value is-odds">
                    ~{analysisResult.singleCatchOdds}%
                  </strong>
                </div>
              </div>

              {/* Toggle to view all combination details */}
              <button
                type="button"
                onClick={() => setShowAllCombinations(!showAllCombinations)}
                className="galarian-combos-toggle-btn"
              >
                <span>{showAllCombinations ? (lang === 'cs' ? 'Skrýt detailní kombinace' : 'Hide Combinations') : (lang === 'cs' ? `Zobrazit všech ${analysisResult.count} kombinací IV` : `Show all ${analysisResult.count} IV combinations`)}</span>
                {showAllCombinations ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {/* Dropdown list of matching IV combos */}
              {showAllCombinations && (
                <div className="galarian-combos-list">
                  {analysisResult.matches.slice(0, 40).map((m, idx) => (
                    <div
                      key={idx}
                      className={`galarian-combo-item${m.pct === 100 ? ' is-hundo' : ''}`}
                    >
                      L{m.lvl} • {m.ivA}/{m.ivD}/{m.ivS} (<strong>{m.pct}%</strong>)
                    </div>
                  ))}
                  {analysisResult.matches.length > 40 && (
                    <div className="galarian-combos-more">
                      + dalších {analysisResult.matches.length - 40} kombinací...
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="galarian-invalid-box">
              <HelpCircle size={16} />
              <span>{lang === 'cs' ? 'Pro zadané CP neexistuje žádná platná kombinace pro divokého ptáka (Level 1–35).' : 'No valid wild level 1–35 combination exists for this CP value.'}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
