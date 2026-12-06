/**
 * generatePokedexDescriptions.ts — Generates 100% original, genuinely differentiated
 * 4-language (CS, EN, JA, RU) Pokédex & tactical field-guide descriptions for all
 * 1,025 National Pokédex species and their major forms (Mega, Primal, Gigantamax,
 * Regional, Fusion, Battle & Alternate forms).
 *
 * 100% original editorial text — zero verbatim game dumps and zero scraped third-party text dependencies!
 * Factual attributes sourced cleanly from:
 *   - `frontend/src/data/pokedexCatalog.json` (PvPoke MIT + PokéAPI BSD-3-Clause)
 *   - `frontend/src/data/pokedexMetaIndex.json` (PvPoke MIT + PoGo Events PvE engine)
 *   - PokéAPI factual CSV metadata (BSD-3-Clause: height, weight, genus, habitat, shape, color)
 *
 * Output (Server-only JSONs -> 0 KB client JS bundle impact):
 *   frontend/src/data/descriptions/{cs,en,ja,ru}.json
 *   Every entry carries `"source": "PoGo Events Editorial"`.
 *
 * Usage:
 *   cd backend && npm.cmd run generate:pokedex-descriptions
 */

import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';

export const EDITORIAL_SOURCE = 'PoGo Events Editorial';

export interface CatalogVariant {
  id: string;
  category: string;
  name?: Record<'cs' | 'en' | 'ja' | 'ru', string>;
  types?: string[];
  stats?: { attack: number; defense: number; stamina: number };
  maxCp?: number;
  regionalRegion?: 'alola' | 'galar' | 'hisui' | 'paldea';
  gmaxMoveName?: string;
  fusionPartner?: string;
  signatureMove?: { name: string; type: string; pvePower?: number; pvpPower?: number };
}

export interface CatalogEntry {
  dexId: number;
  slug: string;
  generation: number;
  names: { cs: string; en: string; ja: string; ru: string };
  types: string[];
  stats: { attack: number; defense: number; stamina: number };
  maxCp: { lv15: number; lv20: number; lv25: number; lv40: number; lv50: number };
  rarityClass: string;
  isReleasedInGo: boolean;
  canBeShinyInGo: boolean;
  hasDynamax: boolean;
  hasGigantamax: boolean;
  hasMega: boolean;
  hasShadow: boolean;
  hasRegionalVariants: boolean;
  hasFusions?: boolean;
  hasBattleForms?: boolean;
  hasAlternateForms?: boolean;
  variants: CatalogVariant[];
  evolutions: Array<{ targetDexId: number; targetName: string; candies: number }>;
  evolutionChainIds: number[];
  quickMoves: Array<{ name: string; type: string; isElite?: boolean }>;
  cinematicMoves: Array<{ name: string; type: string; isElite?: boolean }>;
}

export interface PokedexDescriptionVariantEntry {
  text: string;
  source: string;
}

export interface PokedexDescriptionEntry {
  text: string;
  source: string;
  variants?: Record<string, PokedexDescriptionVariantEntry>;
}

type Lang = 'cs' | 'en' | 'ja' | 'ru';
type DescriptionsMap = Record<string, PokedexDescriptionEntry>;

interface MetaEntry {
  pvp?: {
    great?: { rank: number; score: number } | null;
    ultra?: { rank: number; score: number } | null;
    master?: { rank: number; score: number } | null;
    little?: { rank: number; score: number } | null;
  };
  pve?: {
    overallRank: number;
    typeRank?: { type: string; rank: number };
    score: number;
    dps: number;
    bestMoveset?: { fast?: string; charged?: string };
  } | null;
  maxBattle?: {
    isMax: boolean;
    isGigantamax: boolean;
    attackerRank?: { type: string; rank: number; maxMove: string };
    tankRank?: { rank: number; isHealer: boolean };
  } | null;
}

export interface SpeciesFacts {
  heightM: number;
  weightKg: number;
  genusEn: string;
  genusJa: string;
  color: string;
  habitat: string;
  shape: string;
  evoStage: 1 | 2 | 3;
}

const POKEAPI_CACHE_DIR = path.resolve(__dirname, '../../.cache/pokeapi');
const CATALOG_PATH = path.resolve(__dirname, '../../../frontend/src/data/pokedexCatalog.json');
const META_INDEX_PATH = path.resolve(__dirname, '../../../frontend/src/data/pokedexMetaIndex.json');
const OUTPUT_DIR = path.resolve(__dirname, '../../../frontend/src/data/descriptions');

const POKEAPI_FACT_CSVS: Array<{ file: string; url: string }> = [
  { file: 'pokemon.csv', url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon.csv' },
  { file: 'pokemon_species.csv', url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv' },
  { file: 'pokemon_species_names.csv', url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv' },
  { file: 'pokemon_colors.csv', url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_colors.csv' },
  { file: 'pokemon_habitats.csv', url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_habitats.csv' },
  { file: 'pokemon_shapes.csv', url: 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_shapes.csv' },
];

// ─── LOCALIZATION DICTIONARIES ───────────────────────────────────────────────

const REGION_BY_GEN: Record<number, Record<Lang, string>> = {
  1: { cs: 'Kanto', en: 'Kanto', ja: 'カントー地方', ru: 'Канто' },
  2: { cs: 'Johto', en: 'Johto', ja: 'ジョウト地方', ru: 'Джото' },
  3: { cs: 'Hoenn', en: 'Hoenn', ja: 'ホウエン地方', ru: 'Хоэнн' },
  4: { cs: 'Sinnoh', en: 'Sinnoh', ja: 'シンオウ地方', ru: 'Синно' },
  5: { cs: 'Unova', en: 'Unova', ja: 'イッシュ地方', ru: 'Юнова' },
  6: { cs: 'Kalos', en: 'Kalos', ja: 'カロス地方', ru: 'Калос' },
  7: { cs: 'Alola', en: 'Alola', ja: 'アローラ地方', ru: 'Алола' },
  8: { cs: 'Galar a Hisui', en: 'Galar & Hisui', ja: 'ガラル・ヒスイ地方', ru: 'Галар и Хисуи' },
  9: { cs: 'Paldea', en: 'Paldea', ja: 'パルデア地方', ru: 'Палдея' },
};

const TYPE_NAMES: Record<string, Record<Lang, string>> = {
  Normal: { cs: 'Normální', en: 'Normal', ja: 'ノーマル', ru: 'Обычный' },
  Fire: { cs: 'Ohnivý', en: 'Fire', ja: 'ほのお', ru: 'Огненный' },
  Water: { cs: 'Vodní', en: 'Water', ja: 'みず', ru: 'Водный' },
  Grass: { cs: 'Travní', en: 'Grass', ja: 'くさ', ru: 'Травяной' },
  Electric: { cs: 'Elektrický', en: 'Electric', ja: 'でんき', ru: 'Электрический' },
  Ice: { cs: 'Ledový', en: 'Ice', ja: 'こおり', ru: 'Ледяной' },
  Fighting: { cs: 'Bojový', en: 'Fighting', ja: 'かくとう', ru: 'Боевой' },
  Poison: { cs: 'Jedovatý', en: 'Poison', ja: 'どく', ru: 'Ядовитый' },
  Ground: { cs: 'Zemní', en: 'Ground', ja: 'じめん', ru: 'Земляной' },
  Flying: { cs: 'Létající', en: 'Flying', ja: 'ひこう', ru: 'Летающий' },
  Psychic: { cs: 'Psychický', en: 'Psychic', ja: 'エスパー', ru: 'Психический' },
  Bug: { cs: 'Hmyzí', en: 'Bug', ja: 'むし', ru: 'Насекомый' },
  Rock: { cs: 'Kamenný', en: 'Rock', ja: 'いわ', ru: 'Каменный' },
  Ghost: { cs: 'Duší', en: 'Ghost', ja: 'ゴースト', ru: 'Призрачный' },
  Dragon: { cs: 'Dračí', en: 'Dragon', ja: 'ドラゴン', ru: 'Драконий' },
  Dark: { cs: 'Temný', en: 'Dark', ja: 'あく', ru: 'Тёмный' },
  Steel: { cs: 'Ocelový', en: 'Steel', ja: 'はがね', ru: 'Стальной' },
  Fairy: { cs: 'Vílí', en: 'Fairy', ja: 'フェアリー', ru: 'Волшебный' },
};

const HABITAT_LABELS: Record<string, Record<Lang, string>> = {
  cave: { cs: 'jeskynních a podzemních oblastí', en: 'subterranean caverns', ja: '洞窟や地下領域', ru: 'пещер и подземелий' },
  forest: { cs: 'hustých lesů a hájů', en: 'dense woodlands', ja: '深い森林地帯', ru: 'густых лесов' },
  grassland: { cs: 'otevřených luk a stepí', en: 'open grasslands', ja: '開けた草原', ru: 'открытых лугов' },
  mountain: { cs: 'vysokohorských hřebenů', en: 'rugged mountain peaks', ja: '険しい山岳地帯', ru: 'горных вершин' },
  rare: { cs: 'těžko dostupných a tajemných lokalit', en: 'remote, elusive territories', ja: '人跡未踏の秘境', ru: 'редких и труднодоступных мест' },
  'rough-terrain': { cs: 'kamenitého a nehostinného terénu', en: 'arid rocky badlands', ja: '荒涼とした岩場', ru: 'каменистых пустошей' },
  sea: { cs: 'hlubokých mořských proudů', en: 'open oceanic waters', ja: '広大な外洋', ru: 'морских глубин' },
  urban: { cs: 'městských čtvrtí a okolí lidských sídel', en: 'urban districts', ja: '市街地や人里近く', ru: 'городских кварталов' },
  'waters-edge': { cs: 'pobřeží, řek a mokřadů', en: 'riverbanks and coastlines', ja: '水辺や海岸線', ru: 'побережий и берегов рек' },
};

const SHAPE_LABELS: Record<string, Record<Lang, string>> = {
  ball: { cs: 'kulovitou stavbu těla', en: 'compact spherical frame', ja: '球体状のシルエット', ru: 'компактное сферическое телосложение' },
  squiggle: { cs: 'protáhlé hadovité tělo', en: 'serpentine silhouette', ja: 'しなやかな長胴の体格', ru: 'вытянутый змеевидный силуэт' },
  fish: { cs: 'hydrodynamický tvar s ploutvemi', en: 'streamlined aquatic build', ja: '流線型の水中適応フォルム', ru: 'обтекаемую водную форму' },
  arms: { cs: 'výrazné horní končetiny bez nohou', en: 'arm-dominant hovering frame', ja: '発達した腕部を持つ姿', ru: 'массивные верхние конечности' },
  blob: { cs: 'pružnou amorfní konstituci', en: 'malleable amorphous physique', ja: '不定形で柔軟なボディ', ru: 'пластичную аморфную форму' },
  upright: { cs: 'vzpřímený dvounohý postoj', en: 'upright bipedal stance', ja: '二足歩行の堂々たる体格', ru: 'прямоходящую стойку' },
  legs: { cs: 'silné nohy přizpůsobené rychlému pohybu', en: 'agile leg-driven build', ja: '機動力に優れた脚部構造', ru: 'выносливую конструкцию ног' },
  quadruped: { cs: 'stabilní čtyřnohý postoj', en: 'grounded quadrupedal build', ja: '安定した四足歩行の体躯', ru: 'устойчивую четвероногую стойку' },
  wings: { cs: 'rozpětí křídel stvořené k letu', en: 'winged aerial frame', ja: '飛翔に適した翼のフォルム', ru: 'крылатый воздушный силуэт' },
  tentacles: { cs: 'více chapadel či pružných končetin', en: 'multi-limbed grasping frame', ja: '複数の触手や肢体を持つ姿', ru: 'множество гибких конечностей' },
  heads: { cs: 'charakteristické spojení více hlav či těl', en: 'multi-headed composite body', ja: '複数の頭部・個体が連動する姿', ru: 'составное строение с несколькими головами' },
  humanoid: { cs: 'humanoidní bojovou siluetu', en: 'humanoid combat posture', ja: '人型に近い洗練された体格', ru: 'гуманоидную боевую стать' },
  'bug-wings': { cs: 'lehká křídla hmyzího typu', en: 'fluttering insectoid wings', ja: '軽快な翅を持つ昆虫型フォルム', ru: 'лёгкие крылья насекомого типа' },
  armor: { cs: 'článkované pancéřové tělo', en: 'segmented armored carapace', ja: '節構造と外骨格に守られた体', ru: 'сегментированный бронированный панцирь' },
};

const COLOR_LABELS: Record<string, Record<Lang, string>> = {
  black: { cs: 'temně černým zbarvením', en: 'obsidian-dark palette', ja: '漆黒の体色', ru: 'тёмно-чёрным окрасом' },
  blue: { cs: 'modrým odstínem', en: 'cobalt-blue coloration', ja: '青い体色', ru: 'синим окрасом' },
  brown: { cs: 'zemitě hnědým zabarvením', en: 'earthy brown tones', ja: '大地の茶色い体色', ru: 'землисто-коричневым окрасом' },
  gray: { cs: 'ocelově šedým povrchem', en: 'slate-gray exterior', ja: '落ち着いた灰色の体色', ru: 'серо-стальным окрасом' },
  green: { cs: 'zeleným přírodním zbarvením', en: 'verdant green hues', ja: '鮮やかな緑の体色', ru: 'зелёным природным окрасом' },
  pink: { cs: 'růžovým zbarvením', en: 'rose-pink coloring', ja: '柔らかなピンクの体色', ru: 'розовым окрасом' },
  purple: { cs: 'fialovým zbarvením', en: 'violet-purple pigment', ja: '神秘的な紫の体色', ru: 'фиолетовым окрасом' },
  red: { cs: 'výrazným červeným zbarvením', en: 'crimson-red coloration', ja: '情熱的な赤い体色', ru: 'ярким красным окрасом' },
  white: { cs: 'čistě bílým zbarvením', en: 'ivory-white exterior', ja: '純白の体色', ru: 'белоснежным окрасом' },
  yellow: { cs: 'zářivě žlutým odstínem', en: 'bright golden-yellow coat', ja: 'まばゆい黄色の体色', ru: 'ярко-жёлтым окрасом' },
};

const RARITY_LABELS: Record<string, Record<Lang, string>> = {
  legendary: { cs: 'legendární druh', en: 'Legendary species', ja: '伝説のポケモン', ru: 'легендарный вид' },
  mythical: { cs: 'mýtický druh', en: 'Mythical species', ja: '幻のポケモン', ru: 'мифический вид' },
  ultra_beast: { cs: 'Ultra Beast z jiné dimenze', en: 'extradimensional Ultra Beast', ja: '異次元由来のウルトラビースト', ru: 'Ультра-Чудовище из иного измерения' },
  paradox: { cs: 'Paradoxní druh mimo běžnou časovou linii', en: 'anomalous Paradox species', ja: '時空を超えたパラドックスポケモン', ru: 'парадоксальный вид вне времени' },
  starter: { cs: 'úvodní partnerský druh', en: 'first-partner starter lineage', ja: '最初のパートナー系統', ru: 'стартовая партнёрская линия' },
  baby: { cs: 'mladé vývojové stadium líhnuté z vajec', en: 'egg-hatched Baby stage', ja: 'タマゴから孵るベイビィポケモン', ru: 'детёныш, вылупляющийся из яиц' },
  standard: { cs: 'druh', en: 'species', ja: 'ポケモン', ru: 'вид' },
};

// Handcrafted bespoke editorial spotlights for flagship/iconic Pokédex entries (4 languages)
// Note: Every text is 100% original PoGo Events tactical field-guide prose (never copied from game dumps).
const BESPOKE_SPOTLIGHTS: Record<number, Record<Lang, string>> = {
  1: {
    cs: 'Klasický úvodní travně-jedovatý druh z regionu Kanto s nápadným semenným poupětem na zádech. V Pokémon GO slouží jako základ jedné z nejdostupnějších evolučních linií pro začátečníky a jeho finální stádium boduje s elitním útokem Frenzy Plant.',
    en: 'An iconic Kanto Grass/Poison starter carrying a photosynthetic bulb on its back. In Pokémon GO it anchors one of the most accessible beginner evolution lines, rewarding trainers who save high-IV catches for Frenzy Plant evolutions.',
    ja: '背中に栄養を蓄える種を背負ったカントー地方のくさ・どく御三家。Pokémon GOでは初心者でも育成しやすく、特別技ハードプラントを見据えた高個体確保の起点として親しまれています。',
    ru: 'Классический травяно-ядовитый стартовый покемон из Канто с питательной луковицей на спине. В Pokémon GO он открывает одну из самых доступных эволюционных линий, ценную для получения элитной атаки Frenzy Plant на финальной стадии.',
  },
  6: {
    cs: 'Ohnivě-létající ikona z regionu Kanto s dvojicí Mega evolucí (Mega X a Mega Y) i formou Gigantamax. S elitním útokem Blast Burn patří v Pokémon GO mezi nejuniverzálnější ohnivé útočníky pro raidy, Ultra League i Max Battles.',
    en: 'Kanto’s flagship Fire/Flying powerhouse, uniquely boasting dual Mega Evolutions (X and Y) alongside a Gigantamax form. Armed with its Elite Blast Burn charged move, it remains a perennial pillar across raids, Ultra League, and Power Spot battles.',
    ja: 'メガシンカ2種（X・Y）とキョダイマックスの両方を備えたカントー地方の象徴的ほのお・ひこうアタッカー。特別技ブラストバーンを軸に、レイドからハイパーリーグ、マックスバトルまで幅広く活躍します。',
    ru: 'Знаковый огненно-летающий хищник из Канто, обладающий сразу двумя Мега-эволюциями (X и Y) и формой Гигантамакс. С элитной атакой Blast Burn он остаётся опорой в рейдах, Ультра-лиге и Макс-Битвах.',
  },
  25: {
    cs: 'Nejznámější elektrický maskot z regionu Kanto, známý svými sezónními kostýmovanými variantami a rychlými elektrickými výboji. V Pokémon GO zaujme hlavně sběratele limitovaných eventů a omezené Little Cup formáty.',
    en: 'Kanto’s unmistakable Electric-type mascot, celebrated across Pokémon GO for dozens of event-exclusive costumed variants and nimble Thunderbolt pressure. While primarily a collector favorite, it also pops up in specialty 500 CP cups.',
    ja: 'カントー地方を代表するでんきタイプの象徴で、Pokémon GOでは多彩なイベント限定衣装バリエーションでも人気を博します。コレクション価値が高く、リトルカップなどの特殊ルールでも時折姿を見せます。',
    ru: 'Самый узнаваемый электрический символ из Канто, прославившийся в Pokémon GO десятками праздничных костюмированных версий. Прежде всего ценится коллекционерами, но также встречается в тематических кубках до 500 CP.',
  },
  94: {
    cs: 'Vysoce ofenzivní duší-jedovatý skleněný kanón z regionu Kanto s mimořádným DPS tempem. Díky Shadow, Mega i Gigantamax variantám je v Pokémon GO špičkovou volbou pro rychlé zdolávání psychických a duších raid bossů.',
    en: 'A blistering Ghost/Poison glass cannon from Kanto prized for raw raid DPS output. With access to Shadow, Mega, and Gigantamax forms, it dominates speed-clear lobbies against Psychic and Ghost raid bosses despite its fragile defenses.',
    ja: 'カントー地方屈指の超高火力ゴースト・どくアタッカー。耐久こそ控えめながら、シャドウ・メガシンカ・キョダイマックスの全強化形態を備え、エスパーやゴースト系レイドの高速周回で圧倒的な存在感を放ちます。',
    ru: 'Сверхбыстрый призрачно-ядовитый «стеклянный снаряд» из Канто с выдающимся уроном в секунду. Наличие Теневой, Мега и Гигантамакс форм делает его незаменимым для скоростного прохождения психических и призрачных рейдов.',
  },
  133: {
    cs: 'Mimořádně přizpůsobivý normální druh z Kanto s nestabilní genetickou strukturou, který se dokáže vyvinout do osmi různých živlů. V Pokémon GO nabízí novým trenérům nejrychlejší cestu k rozpočtovým raidovým týmům napříč typy.',
    en: 'Kanto’s famously adaptable Normal-type with unstable genetics branching into eight distinct elemental evolutions. For Pokémon GO trainers, catching high-level specimens provides the fastest budget path to filling raid rosters across multiple types.',
    ja: '不安定な遺伝子によって8つもの異なるタイプへ進化分岐するカントー地方のノーマルポケモン。Pokémon GOでは複数タイプの即戦力レイドアタッカーを低コストで揃えられる重要な起点です。',
    ru: 'Уникальный обычный покемон из Канто с изменчивой генетикой, способный эволюционировать в восемь разных стихий. В Pokémon GO это лучший бюджетный способ быстро собрать рейдовые отряды разных типов.',
  },
  150: {
    cs: 'Geneticky stvořený psychický kolos z Kanto s ohromující základní statistikou útoku (300 ATK) a signature útokem Psystrike. V Pokémon GO definuje špičku psychického PvE i Master League, zejména ve své Shadow podobě.',
    en: 'A bio-engineered Psychic titan from Kanto boasting a massive 300 base Attack and the blistering signature move Psystrike. In Pokémon GO it defines top-tier Psychic raid offense and Master League pressure, with its Shadow variant ranking among the highest DPS attackers ever released.',
    ja: '攻撃種族値300と専用技サイコブレイクを誇るカントー地方の伝説エスパーポケモン。Pokémon GOでは通常・シャドウともにレイド火力の頂点クラスに君臨し、マスターリーグでも抜群の制圧力を発揮します。',
    ru: 'Генетически созданный психический титан из Канто с колоссальной базовой атакой (300 ATK) и фирменной атакой Psystrike. В Pokémon GO он задаёт стандарт урона в рейдах и Мастер-лиге, особенно в Теневой форме.',
  },
  376: {
    cs: 'Ocelovo-psychický pseudo-legendární obr z Hoennu, jehož bojový potenciál dramaticky roste s elitním útokem Meteor Mash. V Pokémon GO patří jeho Shadow, Mega i Dynamax verze k nejcennějším dlouhodobým investicím pro raidy i Master League.',
    en: 'Hoenn’s Steel/Psychic pseudo-legendary powerhouse whose combat ceiling skyrockets with the Elite charged move Meteor Mash. Across Shadow, Mega, and Dynamax formats, it stands as one of Pokémon GO’s highest-value Steel-type investments.',
    ja: '特別技コメットパンチで真価を発揮するホウエン地方のはがね・エスパー600族。シャドウ・メガシンカ・ダイマックスのすべてに対応し、Pokémon GOにおけるはがねタイプ育成の最優先候補の一つです。',
    ru: 'Стальной и психический псевдолегендарный гигант из Хоэнна, чья мощь раскрывается с элитной атакой Meteor Mash. В Теневой, Мега и Динамакс версиях это одна из самых выгодных инвестиций в Pokémon GO.',
  },
  382: {
    cs: 'Prastarý vodní vládce oceánů z Hoennu s masivní celkovou statistikou a elitním útokem Origin Pulse. Jako Primal forma zvyšuje v Pokémon GO vodní, elektrické a hmyzí útoky celého raidového lobby o 30 % a přidává bonus k chytání Candy.',
    en: 'Hoenn’s ancient oceanic sovereign armed with colossal stats and the signature move Origin Pulse. Its Primal Reversion elevates every Water, Electric, and Bug attacker in a raid lobby by 30% while boosting matching-type Catch Candy.',
    ja: '広大な海を統べるホウエン地方の伝説みずポケモン。専用技こんげんのはどうとゲンシカイキを備え、レイド味方全体の水・電気・虫技を30%強化しつつ捕獲アメボーナスも提供する最高峰の存在です。',
    ru: 'Древний водный владыка океанов из Хоэнна с внушительными характеристиками и фирменной атакой Origin Pulse. Первобытная реверсия усиливает водные, электрические и насекомые атаки всего рейд-лобби на 30%.',
  },
  383: {
    cs: 'Kontinentální zemní titán z Hoennu vyzbrojený drtivým signature útokem Precipice Blades. Jeho Primal forma mění typ na Zemní/Ohnivý a v Pokémon GO patří mezi nejzásadnější raidové posily s celo-týmovým bonusem pro Zemní, Ohnivé a Travní typy.',
    en: 'Hoenn’s tectonic Ground-type colossus wielding the devastating signature move Precipice Blades. Upon Primal Reversion into Ground/Fire, it becomes one of Pokémon GO’s single most impactful raid anchors, boosting Ground, Fire, and Grass damage lobby-wide.',
    ja: '大地を形作るホウエン地方の伝説じめんポケモン。専用技だんがいのつるぎに加え、ゲンシカイキでじめん・ほのお複合となり、レイド全体の地面・炎・草技を30%底上げする最重要戦力です。',
    ru: 'Тектонический земляной титан из Хоэнна, владеющий сокрушительной атакой Precipice Blades. Первобытная форма добавляет огненный тип и усиливает земляные, огненные и травяные атаки всех участников рейда на 30%.',
  },
  384: {
    cs: 'Stratosférický dračí vládce z Hoennu, jehož Mega evoluce s útokem Dragon Ascent dosahuje jedněch z nejvyšších hodnot DPS v celé historii Pokémon GO. Současně poskytuje lobby bonus pro Létající, Dračí a Psychické typy.',
    en: 'Hoenn’s atmospheric Dragon/Flying apex legend whose Mega Evolution armed with Dragon Ascent posts some of the highest neutral and super-effective DPS ever recorded in Pokémon GO, boosting Flying, Dragon, and Psychic allies simultaneously.',
    ja: '成層圏を統べるホウエン地方の伝説ドラゴン・ひこうポケモン。ガリョウテンセイを習得したメガシンカはPokémon GO史上屈指の総合DPSを誇り、飛行・ドラゴン・エスパーの3タイプ同時ブーストも破格です。',
    ru: 'Стратосферный дракон из Хоэнна, чья Мега-эволюция с атакой Dragon Ascent демонстрирует один из высочайших показателей DPS в истории Pokémon GO, одновременно усиливая летающие, драконьи и психические атаки союзников.',
  },
  448: {
    cs: 'Rychlý bojovo-ocelový specialista ze Sinnohu proslulý precizním útokem Force Palm a Aura Sphere. V Pokémon GO exceluje jak v odklízení štítů Team GO Rocket, tak jako absolutní špička bojových raidů ve své Mega formě.',
    en: 'Sinnoh’s agile Fighting/Steel aura specialist famed for its rapid Force Palm and Aura Sphere combination. In Pokémon GO it excels at dismantling Team GO Rocket shields and stands atop Fighting-type raid charts through its Mega Evolution.',
    ja: 'はっけい＆はどうだんの高速高火力コンボで知られるシンオウ地方のかくとう・はがねアタッカー。GOロケット団戦のシールド割りからメガシンカによるかくとうレイド頂点まで万能に活躍します。',
    ru: 'Стремительный боевой и стальной мастер ауры из Синно, известный связкой Force Palm и Aura Sphere. В Pokémon GO он блестяще снимает щиты Команды GO R и возглавляет рейтинги боевых рейд-атакующих в Мега-форме.',
  },
  800: {
    cs: 'Hranolovitý psychický Ultra Beast z Aloly, který prostřednictvím fúze se Solgaleem nebo Lunalou odemyká špičkové formy Dusk Mane a Dawn Wings. V Pokémon GO patří jeho fúzní varianty s Adventure Efekty na samý vrchol ocelového a dušího meta.',
    en: 'Alola’s prism-bodied Psychic Ultra Beast that unlocks dominant Dusk Mane and Dawn Wings forms through Solar and Lunar Fusion. In Pokémon GO its fused forms sit atop the Steel and Ghost PvE leaderboards while providing exclusive daytime/nighttime Adventure Effects.',
    ja: '光を操るアローラ地方のエスパー系ウルトラビースト。ソルガレオ・ルナアーラとの合体で日食・月食フォルムへ変化し、Pokémon GOでははがね・ゴースト双方の頂点火力とフィールド効果をもたらします。',
    ru: 'Призматическое психическое Ультра-Чудовище из Алолы, открывающее элитные формы Dusk Mane и Dawn Wings через слияние с Солгалео и Луналой. В Pokémon GO эти слияния возглавляют стальную и призрачную мету с уникальными эффектами приключений.',
  },
  888: {
    cs: 'Legendární vílí válečník z regionu Galar, jehož forma Crowned Sword přidává ocelový typ a dosahuje 332 bodů útoku. V Pokémon GO patří k nejsilnějším volbám do Master League a ocelového PvE meta.',
    en: 'Galar’s legendary Fairy warrior whose Crowned Sword form adds Steel typing and surges to a staggering 332 base Attack. In Pokémon GO it commands Master League play with flexible coverage while threatening the top of Steel-type raid charts.',
    ja: 'ガラル地方の伝説フェアリー戦士。「けんのおう」フォルムでははがねタイプが加わり攻撃種族値332へ到達。Pokémon GOのマスターリーグと鋼タイプPvEの双方で圧倒的な決定力を誇ります。',
    ru: 'Легендарный волшебный воин из Галара, чья форма Crowned Sword получает стальной тип и феноменальные 332 очка атаки. В Pokémon GO он доминирует в Мастер-лиге и среди лучших стальных атакующих.',
  },
};

// ─── HELPERS ────────────────────────────────────────────────────────────────

export function normalizeFlavorText(raw: string): string {
  return raw
    .replace(/[\f\r\n]+/g, ' ')
    .replace(/\u00ad\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && content[i + 1] === '\n') i++;
      row.push(field);
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function ensurePokeApiFactCsvs(): Promise<void> {
  fs.mkdirSync(POKEAPI_CACHE_DIR, { recursive: true });
  for (const src of POKEAPI_FACT_CSVS) {
    const dest = path.join(POKEAPI_CACHE_DIR, src.file);
    if (!fs.existsSync(dest)) {
      console.log(`⬇️  Downloading PokéAPI factual CSV: ${src.file}...`);
      const res = await axios.get<string>(src.url, { timeout: 20000, responseType: 'text' });
      fs.writeFileSync(dest, res.data, 'utf-8');
    }
  }
}

function loadSpeciesFacts(): Map<number, SpeciesFacts> {
  const colorById = new Map<number, string>();
  for (const cols of parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_colors.csv'), 'utf-8')).slice(1)) {
    colorById.set(Number(cols[0]), cols[1]);
  }

  const habitatById = new Map<number, string>();
  for (const cols of parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_habitats.csv'), 'utf-8')).slice(1)) {
    habitatById.set(Number(cols[0]), cols[1]);
  }

  const shapeById = new Map<number, string>();
  for (const cols of parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_shapes.csv'), 'utf-8')).slice(1)) {
    shapeById.set(Number(cols[0]), cols[1]);
  }

  const hwBySpecies = new Map<number, { heightM: number; weightKg: number }>();
  for (const cols of parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon.csv'), 'utf-8')).slice(1)) {
    const speciesId = Number(cols[2]);
    const isDefault = cols[7] === '1';
    if (!speciesId || (!isDefault && hwBySpecies.has(speciesId))) continue;
    hwBySpecies.set(speciesId, {
      heightM: Number((Number(cols[3] || 10) / 10).toFixed(1)),
      weightKg: Number((Number(cols[4] || 100) / 10).toFixed(1)),
    });
  }

  const genusEnById = new Map<number, string>();
  const genusJaById = new Map<number, string>();
  for (const cols of parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_species_names.csv'), 'utf-8')).slice(1)) {
    const dexId = Number(cols[0]);
    const langId = Number(cols[1]);
    const genus = (cols[3] || '').trim();
    if (!dexId || !genus) continue;
    if (langId === 9) genusEnById.set(dexId, genus);
    if (langId === 11) genusJaById.set(dexId, genus);
  }

  const evolvesFrom = new Map<number, number | null>();
  const rawSpec = new Map<number, { color: string; habitat: string; shape: string }>();
  for (const cols of parseCsvRows(fs.readFileSync(path.join(POKEAPI_CACHE_DIR, 'pokemon_species.csv'), 'utf-8')).slice(1)) {
    const id = Number(cols[0]);
    if (!id || id > 1025) continue;
    evolvesFrom.set(id, cols[3] ? Number(cols[3]) : null);
    rawSpec.set(id, {
      color: colorById.get(Number(cols[5])) || 'gray',
      habitat: habitatById.get(Number(cols[7])) || '',
      shape: shapeById.get(Number(cols[6])) || 'upright',
    });
  }

  const facts = new Map<number, SpeciesFacts>();
  for (const [id, info] of rawSpec.entries()) {
    let stage = 1;
    let cur = evolvesFrom.get(id) ?? null;
    let guard = 0;
    while (cur && guard < 4) {
      stage++;
      cur = evolvesFrom.get(cur) ?? null;
      guard++;
    }
    const hw = hwBySpecies.get(id) || { heightM: 1.0, weightKg: 25.0 };
    facts.set(id, {
      heightM: hw.heightM,
      weightKg: hw.weightKg,
      genusEn: genusEnById.get(id) || 'Pokémon',
      genusJa: genusJaById.get(id) || 'ポケモン',
      color: info.color,
      habitat: info.habitat,
      shape: info.shape,
      evoStage: Math.min(3, Math.max(1, stage)) as 1 | 2 | 3,
    });
  }

  return facts;
}

function formatTypes(types: string[], lang: Lang): string {
  const sep = lang === 'ja' ? '・' : ' / ';
  return types.map((t) => TYPE_NAMES[t]?.[lang] || t).join(sep);
}

type CombatArchetype =
  | 'glass_cannon'
  | 'apex_titan'
  | 'fortress_tank'
  | 'bulky_bruiser'
  | 'developmental'
  | 'baby_hatchling'
  | 'balanced';

function classifyArchetype(entry: CatalogEntry): CombatArchetype {
  const { attack, defense, stamina } = entry.stats;
  const total = attack + defense + stamina;
  if (entry.rarityClass === 'baby') return 'baby_hatchling';
  if (entry.evolutions.length > 0 && entry.maxCp.lv50 < 1850) return 'developmental';
  if (entry.maxCp.lv50 >= 3900 || total >= 650) return 'apex_titan';
  if (attack >= 220 && defense < 170) return 'glass_cannon';
  if (defense >= 200 || stamina >= 235) return 'fortress_tank';
  if (total >= 540 && defense >= 170 && attack >= 175) return 'bulky_bruiser';
  return 'balanced';
}

function buildRoleClause(entry: CatalogEntry, meta: MetaEntry | undefined, archetype: CombatArchetype, lang: Lang): string {
  const bestFast = meta?.pve?.bestMoveset?.fast || entry.quickMoves[0]?.name;
  const bestCharged = meta?.pve?.bestMoveset?.charged || entry.cinematicMoves[0]?.name;
  const moveCombo = bestFast && bestCharged ? `${bestFast} / ${bestCharged}` : '';

  const glRank = meta?.pvp?.great?.rank;
  const ulRank = meta?.pvp?.ultra?.rank;
  const mlRank = meta?.pvp?.master?.rank;
  const pveRank = meta?.pve?.typeRank?.rank;
  const pveType = meta?.pve?.typeRank?.type;

  const isTopPve = Boolean(pveRank && pveRank <= 20 && entry.maxCp.lv50 >= 2500);
  const isTopGl = Boolean(glRank && glRank <= 80);
  const isTopUl = Boolean(ulRank && ulRank <= 80);
  const isTopMl = Boolean(mlRank && mlRank <= 50);

  if (!entry.isReleasedInGo) {
    if (lang === 'cs') {
      return `V Pokémon GO zatím čeká na své uvedení, nicméně jeho odhadovaný strop ${entry.maxCp.lv50} CP (Útok ${entry.stats.attack}, Obrana ${entry.stats.defense}) naznačuje zajímavý potenciál pro budoucí sezónní debut.`;
    }
    if (lang === 'ja') {
      return `Pokémon GOでは未実装ですが、想定最大CP ${entry.maxCp.lv50}（攻撃${entry.stats.attack}・防御${entry.stats.defense}）という基礎設計から将来の実装イベントでの活躍が期待されます。`;
    }
    if (lang === 'ru') {
      return `В Pokémon GO вид пока ожидает релиза, однако расчётный потолок ${entry.maxCp.lv50} CP (Атака ${entry.stats.attack}, Защита ${entry.stats.defense}) сулит заметный потенциал при будущем дебюте.`;
    }
    return `Still awaiting its official Pokémon GO debut, its projected ${entry.maxCp.lv50} CP ceiling (${entry.stats.attack} ATK / ${entry.stats.defense} DEF) signals intriguing meta prospects upon arrival.`;
  }

  if (isTopPve && (isTopMl || isTopUl || isTopGl)) {
    const leagueNote: Record<Lang, string> = {
      cs: isTopMl ? `Master League (#${mlRank})` : isTopUl ? `Ultra League (#${ulRank})` : `Great League (#${glRank})`,
      en: isTopMl ? `Master League (#${mlRank})` : isTopUl ? `Ultra League (#${ulRank})` : `Great League (#${glRank})`,
      ja: isTopMl ? `マスターリーグ(#${mlRank})` : isTopUl ? `ハイパーリーグ(#${ulRank})` : `スーパーリーグ(#${glRank})`,
      ru: isTopMl ? `Мастер-лиге (#${mlRank})` : isTopUl ? `Ультра-лиге (#${ulRank})` : `Великой лиге (#${glRank})`,
    };
    const tName = TYPE_NAMES[pveType || entry.types[0]]?.[lang] || entry.types[0];
    if (lang === 'cs') {
      return `Vyniká v obou herních režimech: patří mezi špičku ${tName.toLowerCase()} raidových útočníků (#${pveRank}${moveCombo ? ` s kombinací ${moveCombo}` : ''}) a zároveň sbírá body v ${leagueNote.cs}.`;
    }
    if (lang === 'ja') {
      return `PvEとPvPの両面で優秀で、${tName}タイプレイド上位（#${pveRank}${moveCombo ? `・推奨技 ${moveCombo}` : ''}）に加え${leagueNote.ja}でも主力級の働きを見せます。`;
    }
    if (lang === 'ru') {
      return `Проявляет себя сразу в двух форматах: входит в элиту рейд-атакующих стихии ${tName} (#${pveRank}${moveCombo ? `, связка ${moveCombo}` : ''}) и уверенно держится в ${leagueNote.ru}.`;
    }
    return `A rare dual-format standout, ranking #${pveRank} among ${tName}-type raid attackers${moveCombo ? ` with ${moveCombo}` : ''} while holding strong relevance in ${leagueNote.en}.`;
  }

  if (isTopPve) {
    const tName = TYPE_NAMES[pveType || entry.types[0]]?.[lang] || entry.types[0];
    if (lang === 'cs') {
      return `Na bitevním poli plní roli elitního ${tName.toLowerCase()} raidového specialisty (#${pveRank} v žebříčku) se stropem ${entry.maxCp.lv50} CP${moveCombo ? ` a tahounem ${moveCombo}` : ''}.`;
    }
    if (lang === 'ja') {
      return `レイドバトルでは${tName}タイプの主力アタッカー（#${pveRank}・最大CP ${entry.maxCp.lv50}）として位置づけられ${moveCombo ? `、${moveCombo}の組み合わせが強力です` : 'ます'}。`;
    }
    if (lang === 'ru') {
      return `В рейдах выступает сильным специалистом типа ${tName} (#${pveRank}, до ${entry.maxCp.lv50} CP)${moveCombo ? `, раскрывая урон через ${moveCombo}` : ''}.`;
    }
    return `In Raid Battles it shines as a #${pveRank}-ranked ${tName}-type attacker peaking at ${entry.maxCp.lv50} CP${moveCombo ? `, anchored by ${moveCombo}` : ''}.`;
  }

  if (isTopGl || isTopUl) {
    const bestLeague = isTopGl
      ? { cs: `Great League (#${glRank})`, en: `Great League (#${glRank})`, ja: `スーパーリーグ(#${glRank})`, ru: `Великой лиге (#${glRank})` }
      : { cs: `Ultra League (#${ulRank})`, en: `Ultra League (#${ulRank})`, ja: `ハイパーリーグ(#${ulRank})`, ru: `Ультра-лиге (#${ulRank})` };
    if (lang === 'cs') {
      return `Jeho hlavní parketou jsou taktické PvP souboje v ${bestLeague.cs}, kde těží z vyvážené odolnosti (${entry.stats.defense} DEF / ${entry.stats.stamina} HP) a silného stat productu.`;
    }
    if (lang === 'ja') {
      return `主戦場はGOバトルリーグの${bestLeague.ja}で、防御${entry.stats.defense}・HP${entry.stats.stamina}の耐久バランスと高いステータス積が強みです。`;
    }
    if (lang === 'ru') {
      return `Главная стихия этого бойца — тактический PvP в ${bestLeague.ru}, где его защита (${entry.stats.defense}) и выносливость (${entry.stats.stamina}) обеспечивают высокий stat product.`;
    }
    return `Its true niche lies in GO Battle League’s ${bestLeague.en}, where ${entry.stats.defense} Defense and ${entry.stats.stamina} Stamina deliver durable stat-product efficiency.`;
  }

  if (archetype === 'baby_hatchling') {
    if (lang === 'cs') {
      return `Trenéři jej získávají převážně z vajec, kde nabízí výhodnější cenu za odemčení druhého nabíjecího útoku ještě před samotnou evolucí.`;
    }
    if (lang === 'ja') {
      return `主にタマゴ孵化で入手でき、進化前にスペシャルアタックを解放することでほしのすなを節約できる育成メリットがあります。`;
    }
    if (lang === 'ru') {
      return `Тренеры получают его в основном из яиц — перед эволюцией стоит открыть вторую заряженную атаку со скидкой по звёздной пыли.`;
    }
    return `Obtained primarily through Egg hatches, it offers a discounted second Charged Move unlock cost before evolving into its battle-ready stages.`;
  }

  if (archetype === 'developmental') {
    const candyNote = entry.evolutions[0]?.candies || 25;
    if (lang === 'cs') {
      return `S maximem ${entry.maxCp.lv50} CP slouží především jako sběratelské a přechodné vývojové stádium (${candyNote} Candy na posun vpřed) či překvapivá volba pro omezené Little Cup turnaje.`;
    }
    if (lang === 'ja') {
      return `最大CPは${entry.maxCp.lv50}と成長途上の段階にあり、進化用アメ（目安${candyNote}個）の収集やCP500制限のリトルカップでの活躍が中心です。`;
    }
    if (lang === 'ru') {
      return `С потолком ${entry.maxCp.lv50} CP это переходная стадия роста (от ${candyNote} конфет до эволюции), полезная для сбора конфет и кубков до 500 CP.`;
    }
    return `Capping at ${entry.maxCp.lv50} CP, it serves primarily as a Candy-building stepping stone (${candyNote} Candy to evolve) with occasional utility in 500 CP Little Cup formats.`;
  }

  if (archetype === 'glass_cannon') {
    if (lang === 'cs') {
      return `Jako ofenzivní „skleněný kanón“ (${entry.stats.attack} ATK vs. ${entry.stats.defense} DEF) sází na rychlé nárazové poškození${moveCombo ? ` přes ${moveCombo}` : ''} a v delších bitvách vyžaduje aktivní uhýbání.`;
    }
    if (lang === 'ja') {
      return `攻撃${entry.stats.attack}に対して防御${entry.stats.defense}と極端な攻撃特化型で${moveCombo ? `、${moveCombo}による短期決戦` : '短期決戦'}を狙う立ち回りが向いています。`;
    }
    if (lang === 'ru') {
      return `Классический «стеклянный снаряд» (Атака ${entry.stats.attack} при Защите ${entry.stats.defense}), делающий ставку на взрывной темп${moveCombo ? ` с ${moveCombo}` : ''} и своевременные уклонения.`;
    }
    return `Built as a fragile glass cannon (${entry.stats.attack} ATK vs. ${entry.stats.defense} DEF), it trades survivability for burst damage${moveCombo ? ` via ${moveCombo}` : ''} and rewards sharp dodging.`;
  }

  if (archetype === 'fortress_tank') {
    if (lang === 'cs') {
      return `Díky masivní defenzivě (${entry.stats.defense} DEF, ${entry.stats.stamina} HP) se skvěle hodí k obraně gymů, absorpci poškození v tematických PvP pohárech i dlouhé výdrži bez spotřeby lektvarů.`;
    }
    if (lang === 'ja') {
      return `防御${entry.stats.defense}・HP${entry.stats.stamina}の堅牢な耐久を活かし、ジム防衛や特殊PvPカップでのクッション役として粘り強く戦えます。`;
    }
    if (lang === 'ru') {
      return `Благодаря крепкой обороне (Защита ${entry.stats.defense}, Выносливость ${entry.stats.stamina}) надёжно защищает гимы и держит удар в тематических PvP-кубках.`;
    }
    return `Anchored by sturdy bulk (${entry.stats.defense} DEF / ${entry.stats.stamina} HP), it excels at gym defense, absorbing shield pressure in themed PvP cups, and potion-efficient skirmishes.`;
  }

  if (lang === 'cs') {
    return `Se stropem ${entry.maxCp.lv50} CP a vyrovnaným profilem (${entry.stats.attack}/${entry.stats.defense}/${entry.stats.stamina}) poskytuje spolehlivou zálohu pro tematické ligy i každodenní výzvy${moveCombo ? ` se sadou ${moveCombo}` : ''}.`;
  }
  if (lang === 'ja') {
    return `最大CP ${entry.maxCp.lv50}（攻撃${entry.stats.attack}・防御${entry.stats.defense}・HP${entry.stats.stamina}）の扱いやすい性能を持ち、限定カップや普段使いの編成${moveCombo ? `（${moveCombo}）` : ''}で堅実な働きを見せます。`;
  }
  if (lang === 'ru') {
    return `С максимумом ${entry.maxCp.lv50} CP и ровным профилем (${entry.stats.attack}/${entry.stats.defense}/${entry.stats.stamina}) служит гибким вариантом для тематических лиг${moveCombo ? ` с набором ${moveCombo}` : ''}.`;
  }
  return `Reaching ${entry.maxCp.lv50} CP with balanced ${entry.stats.attack}/${entry.stats.defense}/${entry.stats.stamina} stats, it fills flexible roles across themed cups and everyday encounters${moveCombo ? ` using ${moveCombo}` : ''}.`;
}

function buildSpecialTraitClause(entry: CatalogEntry, lang: Lang): string {
  const traits: string[] = [];
  if (entry.hasMega) {
    traits.push(
      lang === 'cs' ? 'Mega/Primal evolucí (+30 % lobby bonus)' :
      lang === 'ja' ? 'メガシンカ／ゲンシカイキ対応' :
      lang === 'ru' ? 'Мега/Первобытной эволюцией' :
      'Mega/Primal Evolution (+30% lobby boost)'
    );
  }
  if (entry.hasGigantamax) {
    traits.push(
      lang === 'cs' ? 'formou Gigantamax pro Power Spoty' :
      lang === 'ja' ? 'キョダイマックス対応' :
      lang === 'ru' ? 'формой Гигантамакс для Макс-Битв' :
      'Gigantamax Power Spot form'
    );
  } else if (entry.hasDynamax) {
    traits.push(
      lang === 'cs' ? 'způsobilostí pro Dynamax Max Battles' :
      lang === 'ja' ? 'ダイマックスバトル対応' :
      lang === 'ru' ? 'поддержкой Динамакс-сражений' :
      'Dynamax Max Battle eligibility'
    );
  }
  if (entry.hasFusions) {
    traits.push(
      lang === 'cs' ? 'exkluzivní fúzní mechanikou' :
      lang === 'ja' ? '特別な合体フォルム' :
      lang === 'ru' ? 'уникальной механикой слияния' :
      'exclusive Fusion mechanics'
    );
  }
  if (entry.hasRegionalVariants) {
    traits.push(
      lang === 'cs' ? 'regionálními variantami s odlišnou typologií' :
      lang === 'ja' ? '異なるタイプを持つリージョンフォーム' :
      lang === 'ru' ? 'региональными формами с иной стихией' :
      'regional variants with distinct typing'
    );
  }
  if (traits.length === 0) return '';

  if (lang === 'cs') return ` Navíc rozšiřuje možnosti trenérů o ${traits.slice(0, 2).join(' a ')}.`;
  if (lang === 'ja') return ` さらに${traits.slice(0, 2).join('や')}も大きな魅力です。`;
  if (lang === 'ru') return ` Дополнительно выделяется ${traits.slice(0, 2).join(' и ')}.`;
  return ` It also adds long-term roster value through ${traits.slice(0, 2).join(' and ')}.`;
}

/**
 * Generates an original, species-differentiated editorial description in CS, EN, JA, or RU.
 * Uses 6 distinct narrative architectures per language driven by species facts, ecology,
 * combat archetype, and live Pokémon GO meta indices — never verbatim game text.
 */
export function generateOriginalSpeciesDescription(
  entry: CatalogEntry,
  facts: SpeciesFacts,
  meta: MetaEntry | undefined,
  lang: Lang
): string {
  // Bespoke handcrafted editorial text for iconic flagship species
  if (BESPOKE_SPOTLIGHTS[entry.dexId]?.[lang]) {
    return normalizeFlavorText(BESPOKE_SPOTLIGHTS[entry.dexId][lang]);
  }

  const region = REGION_BY_GEN[entry.generation]?.[lang] || REGION_BY_GEN[1][lang];
  const typesStr = formatTypes(entry.types, lang);
  const archetype = classifyArchetype(entry);
  const habitat = facts.habitat ? HABITAT_LABELS[facts.habitat]?.[lang] : '';
  const shape = SHAPE_LABELS[facts.shape]?.[lang] || SHAPE_LABELS.upright[lang];
  const color = COLOR_LABELS[facts.color]?.[lang] || COLOR_LABELS.gray[lang];
  const rarity = RARITY_LABELS[entry.rarityClass]?.[lang] || RARITY_LABELS.standard[lang];

  const roleSentence = buildRoleClause(entry, meta, archetype, lang);
  const traitSuffix = buildSpecialTraitClause(entry, lang);

  // Deterministic structural variation (6 distinct prose patterns) keyed by dexId + stats
  const pattern = (entry.dexId * 7 + entry.stats.attack + entry.generation) % 6;

  const evoTag: Record<1 | 2 | 3, Record<Lang, string>> = {
    1: {
      cs: entry.evolutions.length > 0 ? 'základní stádium evoluční řady' : 'samostatný nevyvíjející se druh',
      en: entry.evolutions.length > 0 ? 'opening stage of its evolutionary line' : 'standalone non-evolving species',
      ja: entry.evolutions.length > 0 ? '進化系統の出発点となる姿' : '進化しない単独系統',
      ru: entry.evolutions.length > 0 ? 'начальная ступень своей эволюционной линии' : 'самостоятельный неэволюционирующий вид',
    },
    2: {
      cs: entry.evolutions.length > 0 ? 'střední vývojový stupeň' : 'vyvinutá finální podoba',
      en: entry.evolutions.length > 0 ? 'middle evolutionary stage' : 'evolved final stage',
      ja: entry.evolutions.length > 0 ? '中間進化段階' : '進化を遂げた完成形',
      ru: entry.evolutions.length > 0 ? 'промежуточная ступень эволюции' : 'эволюционировавшая финальная форма',
    },
    3: {
      cs: 'vrcholná třetí evoluční fáze',
      en: 'fully realized third-stage evolution',
      ja: '最終進化段階',
      ru: 'высшая третья ступень эволюции',
    },
  };

  let opening = '';
  const sizeNoteCs = `${facts.heightM} m, ${facts.weightKg} kg`;
  const sizeNoteEn = `${facts.heightM} m / ${facts.weightKg} kg`;

  if (lang === 'cs') {
    switch (pattern) {
      case 0:
        opening = `${entry.rarityClass !== 'standard' ? `Vzácný ${rarity}` : `Představitel`} regionu ${region} s kombinací typů ${typesStr}, rozpoznatelný pro ${shape} a ${color} (${sizeNoteCs}).`;
        break;
      case 1:
        opening = `Tento ${typesStr.toLowerCase()} ${rarity} původem z ${region} představuje ${evoTag[facts.evoStage].cs}${habitat ? ` typický pro prostředí ${habitat}` : ''}.`;
        break;
      case 2:
        opening = `Při výšce ${facts.heightM} m a hmotnosti ${facts.weightKg} kg spojuje tento ${typesStr.toLowerCase()} zástupce regionu ${region} ${shape} s výraznou elementární identitou.`;
        break;
      case 3:
        opening = `Z generace ${entry.generation} (${region}) pochází ${evoTag[facts.evoStage].cs} typu ${typesStr} s ${color}${habitat ? `, jehož přirozeným domovem jsou prostory ${habitat}` : ''}.`;
        break;
      case 4:
        opening = `Jako ${rarity} (${typesStr}) z regionu ${region} zaujme na první pohled skrze ${color} a fyzické proporce ${sizeNoteCs}.`;
        break;
      default:
        opening = `Region ${region} obohatil o ${typesStr.toLowerCase()} druh (${evoTag[facts.evoStage].cs}), pro nějž je příznačná ${shape} (${sizeNoteCs}).`;
        break;
    }
  } else if (lang === 'ja') {
    const genusNote = facts.genusJa && facts.genusJa !== 'ポケモン' ? `「${facts.genusJa}」に分類される` : '';
    switch (pattern) {
      case 0:
        opening = `${region}出身の${typesStr}タイプ（${genusNote}${rarity}）で、${color}と${shape}（高さ${facts.heightM}m・重さ${facts.weightKg}kg）が特徴です。`;
        break;
      case 1:
        opening = `${genusNote}${typesStr}タイプの${evoTag[facts.evoStage].ja}として${region}で発見され${habitat ? `、主に${habitat}に適応しています` : 'ました'}。`;
        break;
      case 2:
        opening = `高さ${facts.heightM}m・重さ${facts.weightKg}kgの体格を持つ${region}の${typesStr}系${rarity}。${shape}を活かした動きが持ち味です。`;
        break;
      case 3:
        opening = `第${entry.generation}世代（${region}）を彩る${typesStr}タイプの${evoTag[facts.evoStage].ja}で、${color}が目を引きます。`;
        break;
      case 4:
        opening = `${habitat ? `${habitat}に生息する` : `${region}に伝わる`}${genusNote}${typesStr}タイプの${rarity}（${facts.heightM}m / ${facts.weightKg}kg）。`;
        break;
      default:
        opening = `${region}で確認された${typesStr}タイプの${rarity}（${evoTag[facts.evoStage].ja}）で、${color}と${shape}を兼ね備えています。`;
        break;
    }
  } else if (lang === 'ru') {
    switch (pattern) {
      case 0:
        opening = `Представитель региона ${region} (${typesStr}, ${rarity}), выделяющийся ${color} и ${shape} (${facts.heightM} м, ${facts.weightKg} кг).`;
        break;
      case 1:
        opening = `Этот ${rarity} типа ${typesStr} из ${region} представляет собой ${evoTag[facts.evoStage].ru}${habitat ? `, обитающую среди ${habitat}` : ''}.`;
        break;
      case 2:
        opening = `При росте ${facts.heightM} м и весе ${facts.weightKg} кг данный боец типа ${typesStr} из ${region} сочетает ${shape} с выраженной стихийной специализацией.`;
        break;
      case 3:
        opening = `Родом из ${entry.generation}-го поколения (${region}), этот ${typesStr} представитель (${evoTag[facts.evoStage].ru}) узнаваем по ${color}${habitat ? ` и привязанности к зонам ${habitat}` : ''}.`;
        break;
      case 4:
        opening = `Как ${rarity} стихии ${typesStr} из ${region}, он привлекает внимание ${color} и габаритами ${facts.heightM} м / ${facts.weightKg} кг.`;
        break;
      default:
        opening = `Регион ${region} подарил тренерам ${rarity} типа ${typesStr} (${evoTag[facts.evoStage].ru}), для которого характерны ${shape} и ${color}.`;
        break;
    }
  } else {
    const genusLabel = facts.genusEn && facts.genusEn !== 'Pokémon' ? `classified as the ${facts.genusEn}` : `${rarity}`;
    switch (pattern) {
      case 0:
        opening = `Hailing from ${region}, this ${typesStr}-type (${genusLabel}) is recognized by its ${shape} and ${color} (${sizeNoteEn}).`;
        break;
      case 1:
        opening = `Representing the ${evoTag[facts.evoStage].en} of its ${region} ${typesStr}-type line, it is ${genusLabel}${habitat ? ` commonly associated with ${habitat}` : ''}.`;
        break;
      case 2:
        opening = `Measuring ${facts.heightM} m tall and weighing ${facts.weightKg} kg, this ${region} ${typesStr}-type ${rarity} pairs a ${shape} with distinct elemental versatility.`;
        break;
      case 3:
        opening = `Introduced in Generation ${entry.generation} (${region}), this ${typesStr}-type (${evoTag[facts.evoStage].en}) stands out with its ${color}${habitat ? ` across ${habitat}` : ''}.`;
        break;
      case 4:
        opening = `${habitat ? `Thriving around ${habitat}, this ` : `Native to ${region}, this `}${typesStr}-type ${rarity} (${genusLabel}) combines a ${shape} at ${sizeNoteEn}.`;
        break;
      default:
        opening = `A ${region} ${typesStr}-type ${rarity} (${evoTag[facts.evoStage].en}) defined by its ${color}, ${shape}, and ${sizeNoteEn} stature.`;
        break;
    }
  }

  return normalizeFlavorText(`${opening} ${roleSentence}${traitSuffix}`);
}

/**
 * Generates an original, variant-specific 4-language editorial description highlighting
 * what distinguishes each Mega, Primal, Gigantamax, Regional, Fusion, Battle, or Alternate form.
 */
export function generateOriginalVariantDescription(
  entry: CatalogEntry,
  variant: CatalogVariant,
  lang: Lang
): string | null {
  if (variant.category === 'shadow' || variant.category === 'dynamax') {
    return null; // Handled directly by dedicated UI stat cards
  }

  const vTypes = formatTypes(variant.types || entry.types, lang);
  const vAtk = variant.stats?.attack || entry.stats.attack;
  const vDef = variant.stats?.defense || entry.stats.defense;
  const vCp = variant.maxCp || entry.maxCp.lv50;
  const atkDelta = vAtk - entry.stats.attack;
  const deltaStr = atkDelta > 0 ? `+${atkDelta}` : String(atkDelta);

  if (variant.category === 'mega' || variant.category === 'primal') {
    const isPrimal = variant.category === 'primal';
    const isX = variant.id.endsWith('_MEGA_X');
    const isY = variant.id.endsWith('_MEGA_Y');
    const formTag = isPrimal
      ? { cs: 'Primal forma', en: 'Primal Reversion', ja: 'ゲンシカイキ形態', ru: 'Первобытная реверсия' }
      : isX
        ? { cs: 'Mega evoluce X', en: 'Mega Evolution X', ja: 'メガシンカX', ru: 'Мега-эволюция X' }
        : isY
          ? { cs: 'Mega evoluce Y', en: 'Mega Evolution Y', ja: 'メガシンカY', ru: 'Мега-эволюция Y' }
          : { cs: 'Mega evoluce', en: 'Mega Evolution', ja: 'メガシンカ形態', ru: 'Мега-эволюция' };

    if (lang === 'cs') {
      return `${formTag.cs} (${vTypes}) navyšuje útočnou sílu na ${vAtk} ATK (${deltaStr}) a strop na ${vCp} CP. V raidech zvyšuje poškození spojenců shodných typů o 30 % a přidává bonus k zisku Candy i Candy XL při chytání.`;
    }
    if (lang === 'ja') {
      return `${formTag.ja}（${vTypes}タイプ）は攻撃を${vAtk}（${deltaStr}）、最大CPを${vCp}へ大幅に強化します。レイド中は同タイプ味方技の威力を30%上昇させ、捕獲時のアメ・アメXL獲得量も底上げします。`;
    }
    if (lang === 'ru') {
      return `${formTag.ru} (${vTypes}) поднимает базовую атаку до ${vAtk} (${deltaStr}) и потолок до ${vCp} CP. В рейдах усиливает совпавшие по стихии атаки всей команды на 30% и даёт бонус к конфетам и XL-конфетам.`;
    }
    return `This ${formTag.en} (${vTypes}) surges to ${vAtk} Attack (${deltaStr}) and ${vCp} max CP, empowering matching-type raid allies by 30% while granting bonus Catch Candy and XL Candy.`;
  }

  if (variant.category === 'gigantamax') {
    const move = variant.gmaxMoveName || 'G-Max Strike';
    if (lang === 'cs') {
      return `Gigantamax forma pro Power Spot Max Battles přeměňuje nabíjecí cyklus na exkluzivní útok ${move} s podstatně vyšším základním poškozením než běžné Dynamax tahy (${vTypes}, až ${vCp} CP).`;
    }
    if (lang === 'ja') {
      return `パワースポットのマックスバトル専用キョダイマックス形態。通常のダイマックス技を上回る高威力の専用技「${move}」を放つことができ、${vTypes}枠の切り札となります（最大CP ${vCp}）。`;
    }
    if (lang === 'ru') {
      return `Форма Гигантамакс для Макс-Битв на Power Spot открывает эксклюзивную атаку ${move}, превосходящую обычные Динамакс-удары по базовой мощности (${vTypes}, до ${vCp} CP).`;
    }
    return `Built exclusively for Power Spot Max Battles, this Gigantamax form replaces standard Max Attacks with the signature move ${move} for superior burst output (${vTypes}, up to ${vCp} CP).`;
  }

  if (variant.category === 'regional') {
    const regNames: Record<string, Record<Lang, string>> = {
      alola: { cs: 'Alola', en: 'Alola', ja: 'アローラ地方', ru: 'Алола' },
      galar: { cs: 'Galar', en: 'Galar', ja: 'ガラル地方', ru: 'Галар' },
      hisui: { cs: 'Hisui', en: 'Hisui', ja: 'ヒスイ地方', ru: 'Хисуи' },
      paldea: { cs: 'Paldea', en: 'Paldea', ja: 'パルデア地方', ru: 'Палдея' },
    };
    const rName = regNames[variant.regionalRegion || 'alola']?.[lang] || 'Regional';
    if (lang === 'cs') {
      return `Regionální adaptace z oblasti ${rName} mění elementární profil na ${vTypes} (${vAtk} ATK / ${vDef} DEF, max ${vCp} CP), čímž přináší zcela odlišné rezistence i taktické využití v GO Battle League a raidech.`;
    }
    if (lang === 'ja') {
      return `${rName}の環境に適応したリージョンフォーム。タイプが${vTypes}へ変化し（攻撃${vAtk}・防御${vDef}・最大CP ${vCp}）、原種とは異なる耐性とPvP・レイド適性を備えています。`;
    }
    if (lang === 'ru') {
      return `Региональная адаптация из области ${rName} меняет стихийный профиль на ${vTypes} (Атака ${vAtk}, Защита ${vDef}, до ${vCp} CP), открывая новые сопротивления и роль в GO Battle League и рейдах.`;
    }
    return `Adapted to ${rName}’s environment, this regional variant shifts its typing to ${vTypes} (${vAtk} ATK / ${vDef} DEF, ${vCp} max CP), creating distinct resistances and fresh GO Battle League coverage.`;
  }

  if (variant.category === 'fusion') {
    const partner = variant.fusionPartner || 'legendary partner';
    const sigMove = variant.signatureMove?.name;
    if (lang === 'cs') {
      return `Fúzní forma vzniklá spojením s ${partner} dosahuje typu ${vTypes} a elitních parametrů ${vAtk} ATK / ${vCp} CP${sigMove ? ` s exkluzivním útokem ${sigMove}` : ''}, čímž se řadí na samou špičku PvE i Master League.`;
    }
    if (lang === 'ja') {
      return `${partner}との合体によって生まれる特別フォルム（${vTypes}・攻撃${vAtk}・最大CP ${vCp}）${sigMove ? `。専用技「${sigMove}」を備え` : 'で'}、レイドとマスターリーグ双方で最上位クラスの破壊力を発揮します。`;
    }
    if (lang === 'ru') {
      return `Форма слияния с ${partner} объединяет стихии ${vTypes} и выходит на уровень ${vAtk} ATK / ${vCp} CP${sigMove ? ` с фирменной атакой ${sigMove}` : ''}, возглавляя элиту PvE и Мастер-лиги.`;
    }
    return `Forged through fusion with ${partner}, this ${vTypes} powerhouse reaches ${vAtk} Attack and ${vCp} max CP${sigMove ? ` alongside its signature move ${sigMove}` : ''}, dominating high-end raids and Master League.`;
  }

  // Battle Forms & Alternate Forms (Origin, Therian, Crowned, Rotom Appliances, Deoxys, Castform, etc.)
  const sig = variant.signatureMove?.name;
  if (lang === 'cs') {
    return `Alternativní bojová forma typu ${vTypes} upravuje rozložení statistik na ${vAtk} ATK a ${vDef} DEF (strop ${vCp} CP)${sig ? ` s přístupem k podpisovému útoku ${sig}` : ''}, což mění její optimální nasazení v raidech i PvP.`;
  }
  if (lang === 'ja') {
    return `${vTypes}タイプの別フォルムで、種族値配分が攻撃${vAtk}・防御${vDef}（最大CP ${vCp}）へ変化します${sig ? `。専用技「${sig}」を活かし` : '。これにより'}通常形態とは異なる戦術的役割を担います。`;
  }
  if (lang === 'ru') {
    return `Альтернативная боевая форма типа ${vTypes} перераспределяет характеристики до ${vAtk} ATK и ${vDef} DEF (до ${vCp} CP)${sig ? ` с доступом к особой атаке ${sig}` : ''}, меняя тактическое применение в рейдах и PvP.`;
  }
  return `This alternate ${vTypes} form rebalances stats to ${vAtk} Attack and ${vDef} Defense (${vCp} max CP)${sig ? ` with signature move ${sig}` : ''}, opening a distinct tactical profile compared to the base form.`;
}

async function main() {
  await ensurePokeApiFactCsvs();

  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8')) as CatalogEntry[];
  const metaIndex: Record<string, MetaEntry> = fs.existsSync(META_INDEX_PATH)
    ? JSON.parse(fs.readFileSync(META_INDEX_PATH, 'utf-8'))
    : {};
  const speciesFacts = loadSpeciesFacts();

  const out: Record<Lang, DescriptionsMap> = {
    cs: {},
    en: {},
    ja: {},
    ru: {},
  };

  let variantTotal = 0;

  for (const entry of catalog) {
    const dexKey = String(entry.dexId);
    const facts = speciesFacts.get(entry.dexId) || {
      heightM: 1.0,
      weightKg: 25.0,
      genusEn: 'Pokémon',
      genusJa: 'ポケモン',
      color: 'gray',
      habitat: '',
      shape: 'upright',
      evoStage: 1 as const,
    };
    const meta = metaIndex[entry.slug];

    for (const lang of ['cs', 'en', 'ja', 'ru'] as const) {
      const baseText = generateOriginalSpeciesDescription(entry, facts, meta, lang);
      out[lang][dexKey] = {
        text: baseText,
        source: EDITORIAL_SOURCE,
      };

      for (const variant of entry.variants || []) {
        const varText = generateOriginalVariantDescription(entry, variant, lang);
        if (!varText) continue;
        out[lang][dexKey].variants = out[lang][dexKey].variants || {};
        out[lang][dexKey].variants![variant.id] = {
          text: normalizeFlavorText(varText),
          source: EDITORIAL_SOURCE,
        };
        if (lang === 'en') variantTotal++;
      }
    }
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const lang of ['cs', 'en', 'ja', 'ru'] as const) {
    const dest = path.join(OUTPUT_DIR, `${lang}.json`);
    const json = JSON.stringify(out[lang]);
    fs.writeFileSync(dest, json, 'utf-8');
    console.log(`✅ Wrote ${dest} (${Object.keys(out[lang]).length} species, ${(Buffer.byteLength(json, 'utf-8') / 1024).toFixed(1)} KB)`);
  }
  console.log(`📊 Generated ${catalog.length} original editorial species descriptions + ${variantTotal} variant descriptions per locale (source: "${EDITORIAL_SOURCE}").`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('❌ Error generating Pokédex editorial descriptions:', err);
    process.exit(1);
  });
}
