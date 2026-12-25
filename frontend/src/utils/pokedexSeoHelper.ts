import { PokemonRankData, pokemonRankings, getPokemonByIdOrSlug } from '../data/pokemonRankings';
import type { PokedexCatalogEntry } from '../data/pokedexCatalog';
import metaIndexData from '../data/pokedexMetaIndex.json';
import { getPokemonName } from './pokemonTranslator';
import { TYPE_CHART } from './pokemonCountersHelper';
import { localizeTypeName } from './eventIntelligenceHelper';
import type { Language } from '../data/translations';

const META_INDEX = metaIndexData as Record<string, any>;

export interface PvpLeagueAnalysis {
  eligible: boolean;
  maxCpInLeague: number;
  bestLevel: number;
  optimalIvSpread: string;
  statProductScore: number;
  notes: Record<Language, string>;
}

const HIGH_SEARCH_POKEDEX_SLUGS = new Set<string>([
  'ditto',
  'zorua',
  'smeargle',
  'kecleon',
  'gimmighoul',
  'vaporeon',
  'jolteon',
  'flareon',
  'espeon',
  'leafeon',
  'glaceon',
  'sylveon',
  'bulbasaur',
  'charmander',
  'squirtle',
  'blissey',
  'chansey',
  'milotic',
  'arcanine',
  'electivire',
  'magmortar',
  'ceruledge',
  'luxray',
  'noivern',
  'quaquaval',
  'magikarp',
]);

/**
 * Determines whether a Pokédex entry belongs to the curated Top ~250–260 meta-relevant
 * and high-search Pokémon that should be indexed in sitemap-pokedex.xml and robots meta.
 * Excludes all unreleased Pokémon and low-relevance filler stages.
 */
export function isTopMetaPokedexEntry(entry: PokedexCatalogEntry): boolean {
  if (!entry || !entry.isReleasedInGo) return false;

  if (HIGH_SEARCH_POKEDEX_SLUGS.has(entry.slug)) return true;
  if (entry.hasMega || entry.hasGigantamax) return true;
  if (['legendary', 'mythical', 'ultra_beast'].includes(entry.rarityClass)) return true;

  const meta = META_INDEX[entry.slug];
  if (meta) {
    if (
      entry.maxCp.lv50 >= 2500 &&
      (meta.pve?.score >= 78 || (meta.pve?.typeRank?.rank && meta.pve.typeRank.rank <= 12))
    ) {
      return true;
    }
    if (
      entry.maxCp.lv50 >= 1350 &&
      ((meta.pvp?.great?.rank && meta.pvp.great.rank <= 40) ||
        (meta.pvp?.ultra?.rank && meta.pvp.ultra.rank <= 40) ||
        (meta.pvp?.master?.rank && meta.pvp.master.rank <= 40))
    ) {
      return true;
    }
    if (
      entry.maxCp.lv50 >= 2400 &&
      ((meta.maxBattle?.attackerRank?.rank && meta.maxBattle.attackerRank.rank <= 5) ||
        (meta.maxBattle?.tankRank?.rank && meta.maxBattle.tankRank.rank <= 12))
    ) {
      return true;
    }
  }

  return entry.maxCp.lv50 >= 3600;
}

/**
 * Analyzes suitability and stat product for Great League (CP <= 1500)
 */
export function analyzeGreatLeague(poke: PokemonRankData): PvpLeagueAnalysis {
  if (poke.maxCp < 1100) {
    return {
      eligible: false,
      maxCpInLeague: poke.maxCp,
      bestLevel: 50,
      optimalIvSpread: '15/15/15',
      statProductScore: 0,
      notes: {
        cs: 'Maximální CP nedosahuje konkurenceschopné úrovně pro Great League.',
        en: 'Max CP is too low to be competitive in Great League.',
        ja: '最大CPが低いため、スーパーリーグでの実用性は限定的です。',
        ru: 'Максимальный CP слишком мал для конкурентной игры в Великой Лиге.',
      },
    };
  }

  const isCapped = poke.maxCp > 1500;
  const bestLvl = isCapped
    ? Math.min(45, Math.max(15, Math.round((1500 / poke.maxCp) * 50)))
    : 50;

  return {
    eligible: true,
    maxCpInLeague: isCapped ? Math.min(1500, Math.floor(1500 * 0.998)) : poke.maxCp,
    bestLevel: bestLvl,
    optimalIvSpread: isCapped ? '0/15/14 nebo 1/15/15' : '15/15/15',
    statProductScore: isCapped ? 1850 : Math.round(poke.maxCp * 1.6),
    notes: isCapped
      ? {
          cs: 'Doporučeno nízké IV na útok (0–1) a maximální obrana/výdrž pro maximalizaci stat productu pod limitem 1500 CP.',
          en: 'Low Attack IV (0–1) with high Defense/Stamina is recommended to maximize bulk below the 1500 CP limit.',
          ja: 'CP1500制限内でステータス積を最大化するため、攻撃個体値0〜1・防御HP高めが推奨されます。',
          ru: 'Рекомендуется низкий IV атаки (0–1) и высокая защита/выносливость для максимизации характеристик до 1500 CP.',
        }
      : {
          cs: 'Vyžaduje maximální IV (15/15/15) a investici XL Candy na Level 50 pro dosažení stropu ligy.',
          en: 'Requires max IV (15/15/15) and XL Candy investment up to Level 50 to reach league cap.',
          ja: 'リーグ上限に達するために100% IV（15/15/15）とアメXL（PL50強化）が必要です。',
          ru: 'Требуется максимальный IV (15/15/15) и вложение XL конфет до 50-го уровня.',
        },
  };
}

/**
 * Analyzes suitability and stat product for Ultra League (CP <= 2500)
 */
export function analyzeUltraLeague(poke: PokemonRankData): PvpLeagueAnalysis {
  if (poke.maxCp < 2100) {
    return {
      eligible: false,
      maxCpInLeague: poke.maxCp,
      bestLevel: 50,
      optimalIvSpread: '15/15/15',
      statProductScore: 0,
      notes: {
        cs: 'Maximální CP nedosahuje konkurenceschopné úrovně pro Ultra League.',
        en: 'Max CP is too low to be competitive in Ultra League.',
        ja: '最大CPが低いため、ハイパーリーグでの実用性は限定的です。',
        ru: 'Максимальный CP слишком мал для конкурентной игры в Ультра Лиге.',
      },
    };
  }

  const isCapped = poke.maxCp > 2500;
  const bestLvl = isCapped
    ? Math.min(50, Math.max(25, Math.round((2500 / poke.maxCp) * 50)))
    : 50;

  return {
    eligible: true,
    maxCpInLeague: isCapped ? Math.min(2500, Math.floor(2500 * 0.998)) : poke.maxCp,
    bestLevel: bestLvl,
    optimalIvSpread: isCapped ? '0/15/15 nebo 1/15/14' : '15/15/15',
    statProductScore: isCapped ? 3450 : Math.round(poke.maxCp * 1.4),
    notes: isCapped
      ? {
          cs: 'Skvělá volba pro Ultra League; maximalizujte stat product s nízkým útočným IV.',
          en: 'Strong choice for Ultra League; optimize stat product with low Attack IV.',
          ja: 'ハイパーリーグで強力です。攻撃個体値を抑えて耐久ステータスを優先しましょう。',
          ru: 'Отличный выбор для Ультра Лиги; оптимизируйте выживаемость низким показателем атаки.',
        }
      : {
          cs: 'Dosahuje stropu ligy s 100% IV blízko Levelu 50.',
          en: 'Reaches the league threshold with 100% IV close to Level 50.',
          ja: 'PL50近くの100%個体値でリーグ上限付近に到達します。',
          ru: 'Достигает порога лиги со 100% IV около 50-го уровня.',
        },
  };
}

/**
 * Finds neighboring Pokédex entries and Mega forms
 */
export function getEvolutionFamily(poke: PokemonRankData): {
  prev: PokemonRankData | null;
  next: PokemonRankData | null;
  megaVariants: PokemonRankData[];
} {
  const prev = poke.pokedexId > 1 ? getPokemonByIdOrSlug((poke.pokedexId - 1).toString()) || null : null;
  const next = poke.pokedexId < 1025 ? getPokemonByIdOrSlug((poke.pokedexId + 1).toString()) || null : null;

  const megaVariants = pokemonRankings.filter(
    (p) => p.pokedexId === poke.pokedexId && (p.isMega || p.isPrimal) && p.name !== poke.name
  );

  return { prev, next, megaVariants };
}

export interface PokedexEditorialReport {
  paragraphs: { heading: string; text: string }[];
  faqs: { question: string; answer: string }[];
}

type TacticalArchetype =
  | 'unreleased_preview'
  | 'developmental_stage'
  | 'baby_collector'
  | 'glass_cannon'
  | 'fortress_tank'
  | 'apex_powerhouse'
  | 'pvp_specialist'
  | 'balanced_fighter';

function detectTacticalArchetype(entry: PokedexCatalogEntry, meta: any): TacticalArchetype {
  if (!entry.isReleasedInGo) return 'unreleased_preview';
  if (entry.rarityClass === 'baby') return 'baby_collector';
  if (entry.evolutions.length > 0 && entry.maxCp.lv50 < 1850) return 'developmental_stage';

  const { attack, defense, stamina } = entry.stats;
  const glRank = meta?.pvp?.great?.rank;
  const ulRank = meta?.pvp?.ultra?.rank;
  const pveTypeRank = meta?.pve?.typeRank?.rank;

  if (entry.maxCp.lv50 >= 3800 || entry.hasMega || entry.hasFusions) return 'apex_powerhouse';
  if (attack >= 220 && defense < 170) return 'glass_cannon';
  if ((glRank && glRank <= 80) || (ulRank && ulRank <= 80)) {
    if (!pveTypeRank || pveTypeRank > 20) return 'pvp_specialist';
  }
  if (defense >= 200 || stamina >= 235) return 'fortress_tank';
  return 'balanced_fighter';
}

/**
 * Generates genuinely differentiated, role-adaptive tactical commentary & FAQs
 * tailored to the Pokémon's actual combat archetype, meta role (PvE/PvP/Max Battle),
 * special forms (Mega/Primal/Shadow/Fusion), evolution breakpoints, and type matchups.
 */
export function generatePokedexEditorialAnalysis(
  entry: PokedexCatalogEntry,
  lang: Language
): PokedexEditorialReport {
  const localName = lang === 'ja' ? entry.names.ja : lang === 'ru' ? entry.names.ru : getPokemonName(entry.names.en, lang);
  const typesStr = entry.types.map((t) => localizeTypeName(t, lang)).join(lang === 'ja' ? '・' : ' / ');
  const meta = META_INDEX[entry.slug];
  const { attack, defense, stamina } = entry.stats;
  const statTotal = attack + defense + stamina;
  const archetype = detectTacticalArchetype(entry, meta);

  const allTypes = Object.keys(TYPE_CHART);
  const doubleWeakList: string[] = [];
  const singleWeakList: string[] = [];
  const resistList: string[] = [];

  allTypes.forEach((atkType) => {
    let mult = 1.0;
    entry.types.forEach((defType) => {
      const m = TYPE_CHART[atkType]?.[defType];
      if (m !== undefined) mult *= m;
    });
    const loc = localizeTypeName(atkType, lang);
    if (mult >= 2.0) doubleWeakList.push(`${loc} (2.56×)`);
    else if (mult > 1.05) singleWeakList.push(`${loc} (1.6×)`);
    else if (mult < 0.95) resistList.push(loc);
  });

  const weakList = [...doubleWeakList, ...singleWeakList];
  const bestFast = meta?.pve?.bestMoveset?.fast || entry.quickMoves[0]?.name || 'Tackle';
  const bestCharged = meta?.pve?.bestMoveset?.charged || entry.cinematicMoves[0]?.name || 'Struggle';
  const hasEliteFast = entry.quickMoves.some((m) => m.name === bestFast && m.isElite);
  const hasEliteCharged = entry.cinematicMoves.some((m) => m.name === bestCharged && m.isElite);
  const needsEliteTm = hasEliteFast || hasEliteCharged;

  const pveDps = meta?.pve?.dps ? `${meta.pve.dps} DPS` : '';
  const pveTypeRank = meta?.pve?.typeRank
    ? `#${meta.pve.typeRank.rank} (${localizeTypeName(meta.pve.typeRank.type, lang)})`
    : null;

  const scoreWord: Record<Language, string> = {
    cs: 'skóre',
    en: 'score',
    ja: 'スコア',
    ru: 'очков',
  };
  const glRank = meta?.pvp?.great?.rank ? `#${meta.pvp.great.rank} (${scoreWord[lang]} ${meta.pvp.great.score})` : null;
  const ulRank = meta?.pvp?.ultra?.rank ? `#${meta.pvp.ultra.rank} (${scoreWord[lang]} ${meta.pvp.ultra.score})` : null;
  const mlRank = meta?.pvp?.master?.rank ? `#${meta.pvp.master.rank} (${scoreWord[lang]} ${meta.pvp.master.score})` : null;

  const isMaxHealer = Boolean(meta?.maxBattle?.tankRank?.isHealer);
  const gmaxVariant = entry.variants.find((v) => v.category === 'gigantamax');
  const fusionVariants = entry.variants.filter((v) => v.category === 'fusion');
  const nextEvoCandy = entry.evolutions[0]?.candies || 25;

  const paragraphs: { heading: string; text: string }[] = [];
  const faqs: { question: string; answer: string }[] = [];

  if (lang === 'cs') {
    // Paragraph 1 — Role-adapted archetype & stat breakdown
    const p1HeadingByArchetype: Record<TacticalArchetype, string> = {
      unreleased_preview: `Předběžná taktická projekce: ${localName} (#${entry.dexId})`,
      developmental_stage: `Vývojový potenciál a investice Candy: ${localName}`,
      baby_collector: `Líhnutí z vajec a optimalizace před evolucí: ${localName}`,
      glass_cannon: `Profil útočného „skleněného kanónu“: ${localName}`,
      fortress_tank: `Obranná pevnost a výdrž v bitvách: ${localName}`,
      apex_powerhouse: `Elitní bojový profil a klíčové milníky CP: ${localName}`,
      pvp_specialist: `Stat product a ligová specializace: ${localName}`,
      balanced_fighter: `Rozbor statistik a univerzální profil: ${localName}`,
    };

    let p1Body = '';
    if (archetype === 'unreleased_preview') {
      p1Body = `${localName} (#${entry.dexId}, Generace ${entry.generation}, typ ${typesStr}) zatím v Pokémon GO oficiálně nedebitoval. Na základě přepočtu základních hodnot (${attack} ATK, ${defense} DEF, ${stamina} HP; součet ${statTotal}) bude při uvedení cílit na ${entry.maxCp.lv40} CP na úrovni 40 a ${entry.maxCp.lv50} CP na úrovni 50. Pro 100% IV kusy z budoucích raidů si pamatujte hodnoty ${entry.maxCp.lv20} CP (Lv 20) a ${entry.maxCp.lv25} CP s Weather Boostem.`;
    } else if (archetype === 'developmental_stage') {
      p1Body = `${localName} (#${entry.dexId}, ${typesStr}) je přechodné vývojové stádium se statistikami ${attack}/${defense}/${stamina} a maximálním stropem ${entry.maxCp.lv50} CP na Lv 50. Do raidů v této formě neinvestujte Stardust — místo toho šetřete kvalitní jedince (100% IV z Field Research má ${entry.maxCp.lv15} CP, z vajec/raidů ${entry.maxCp.lv20} CP) a připravte si alespoň ${nextEvoCandy} Candy na vývoj, ideálně během akcí s exkluzivním útokem.`;
    } else if (archetype === 'baby_collector') {
      p1Body = `Jako mládě líhnuté převážně z vajec (${typesStr}, součet statistik ${statTotal}) dosahuje ${localName} stropu ${entry.maxCp.lv50} CP. Klíčový taktický trik spočívá v odemčení druhého nabíjecího útoku ještě před evolucí, kdy stojí výrazně méně Stardustu i Candy než u dospělých forem. Z vajec (Level 20) značí 100% IV přesně ${entry.maxCp.lv20} CP.`;
    } else if (archetype === 'glass_cannon') {
      p1Body = `S ostrým útokem ${attack} ATK při skromnější obraně ${defense} DEF je ${localName} (${typesStr}) učebnicovým „skleněným kanónem“. Na Lv 40 vystoupá na ${entry.maxCp.lv40} CP a na Lv 50 až na ${entry.maxCp.lv50} CP (100% IV z raidu: ${entry.maxCp.lv20} CP / Weather Boost ${entry.maxCp.lv25} CP). Při nasazení maximalizuje rychlost úbytku HP bosse, ale vyžaduje včasné uhýbání nabíjecím útokům.`;
    } else if (archetype === 'fortress_tank') {
      p1Body = `${localName} (${typesStr}, #${entry.dexId}) staví na nadprůměrné odolnosti (${defense} DEF a ${stamina} HP při ${attack} ATK), což z něj činí vytrvalého obránce a stabilní kotvu týmu. Na úrovni 50 dosahuje ${entry.maxCp.lv50} CP (Lv 40: ${entry.maxCp.lv40} CP), zatímco 100% IV kusy z Field Research mají ${entry.maxCp.lv15} CP a z raidů ${entry.maxCp.lv20} CP.`;
    } else if (archetype === 'pvp_specialist') {
      p1Body = `${localName} (${typesStr}) patří k taktickým specialistům pro omezené PvP ligy díky poměru statistik ${attack} ATK / ${defense} DEF / ${stamina} HP (součet ${statTotal}). Přestože jeho Lv 50 strop je ${entry.maxCp.lv50} CP, pro Great nebo Ultra League je výhodnější hledat kusy s nižším útočným IV, které se pod limit CP vejdou na vyšším levelu s vyšší celkovou výdrží.`;
    } else {
      p1Body = `${localName} (#${entry.dexId}, Generace ${entry.generation}) spojuje kombinaci typů ${typesStr} se silným rozložením statistik ${attack} ATK, ${defense} DEF a ${stamina} HP (celkem ${statTotal}). Na Lv 40 dosahuje ${entry.maxCp.lv40} CP a na Lv 50 se 100% IV plných ${entry.maxCp.lv50} CP (raid 100% IV: ${entry.maxCp.lv20} CP, Weather Boost: ${entry.maxCp.lv25} CP, Field Research: ${entry.maxCp.lv15} CP).`;
    }
    paragraphs.push({ heading: p1HeadingByArchetype[archetype], text: p1Body });

    // Paragraph 2 — Combat ecosystem (PvE, Elite TM, Mega/Shadow/Fusion/Max Battles)
    const p2Heading =
      entry.hasGigantamax || entry.hasDynamax
        ? `Raidová ofenziva, moveset a Power Spot Max Battles`
        : entry.hasMega || entry.hasFusions
          ? `Speciální transformace, raidový strop a optimální útoky`
          : `Efektivita v raidech, volba útoků a využití surovin`;

    const eliteNoteCs = needsEliteTm
      ? ` Pozor: optimální sada vyžaduje Legacy/Community Day útok, takže bez čekání na event bude potřeba Elite TM.`
      : ` Oba doporučené útoky jsou dostupné ze standardního TM fondu bez nutnosti utrácet vzácné Elite TM.`;

    const specialFormCs = entry.hasMega
      ? ` Mega/Primal evoluce navíc v raidech násobí poškození spojenců shodných typů o 30 % a na Mega Levelu 3 výrazně zvedá drop XL Candy.`
      : fusionVariants.length > 0
        ? ` Klíčovým tahákem jsou fúzní formy (${fusionVariants.map((f) => f.name.en).join(', ')}), které posouvají DPS na absolutní špičku a odemykají exkluzivní Adventure Efekty.`
        : entry.hasShadow
          ? ` Shadow varianta od Team GO Rocket přináší +20 % k útoku za cenu nižší obrany; jakmile během Rocket Takeoveru odstraníte Frustration, výrazně překoná běžnou verzi v rychlosti raidů.`
          : '';

    const maxBattleCs = gmaxVariant
      ? ` V Power Spot Max Battles nastupuje s exkluzivním útokem ${gmaxVariant.gmaxMoveName}, který přebíjí běžné Dynamax útoky.`
      : entry.hasDynamax
        ? ` Jako Dynamax kandidát se v Max Battles uplatní jako ${isMaxHealer ? 'léčivý tank s Max Spirit' : 'specializovaný Max útočník'}.`
        : '';

    paragraphs.push({
      heading: p2Heading,
      text: `Pro maximální PvE efektivitu sáhněte po kombinaci rychlého útoku ${bestFast} a nabíjecího útoku ${bestCharged}${pveDps ? ` (${pveDps})` : ''}${pveTypeRank ? `, což ${localName} řadí na ${pveTypeRank} v rámci svého živlu` : ''}.${eliteNoteCs}${specialFormCs}${maxBattleCs}`,
    });

    // Paragraph 3 — PvP standings & defensive type chart analysis
    const doubleWeakCs =
      doubleWeakList.length > 0
        ? ` Největší pozor si dejte na dvojitou slabost (${doubleWeakList.join(', ')}), která dokáže ${localName} vyřadit jediným nabíjecím útokem.`
        : '';
    const pvpSummaryCs = [
      glRank ? `Great League: ${glRank}` : null,
      ulRank ? `Ultra League: ${ulRank}` : null,
      mlRank ? `Master League: ${mlRank}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    paragraphs.push({
      heading: `Obranné slabosti, rezistence a postavení v GO Battle League`,
      text: `Typová kombinace ${typesStr} inkasuje zvýšené poškození od typů ${weakList.length > 0 ? weakList.join(', ') : 'žádného běžného typu'}, zatímco bezpečně tlumí útoky typu ${resistList.length > 0 ? resistList.join(', ') : 'žádného'}.${doubleWeakCs} ${pvpSummaryCs ? `Aktuální ligová pozice dle PvPoke: ${pvpSummaryCs}.` : `V otevřených ligách GBL jde spíše o okrajovou volbu, která může překvapit v omezených tematických pohárech.`} Pro ligy do 1500 a 2500 CP preferujte nízký útok IV, pokud max CP přesahuje strop; do Master League a raidů vždy cílete na 100% IV.`,
    });

    faqs.push(
      {
        question: `Jaký je nejlepší moveset pro ${localName} v Pokémon GO?`,
        answer: `V PvE raidech a gymech podává ${localName} nejlepší výkon s útoky ${bestFast} a ${bestCharged}${pveDps ? ` (${pveDps})` : ''}.${needsEliteTm ? ' Tato kombinace zahrnuje exkluzivní Elite útok.' : ''}`,
      },
      {
        question: `Jaké má ${localName} slabosti a čím ho porazit?`,
        answer: `${localName} (${typesStr}) je nejzranitelnější vůči typům ${weakList.join(', ')}. Nasazení Mega a Shadow útočníků těchto typů dramaticky zkrátí dobu boje.`,
      },
      {
        question: `Jaké jsou 100% IV (Hundo) hodnoty CP pro ${localName}?`,
        answer: `Z úkolů Field Research (Level 15) má 100% IV ${localName} přesně ${entry.maxCp.lv15} CP, z raidů a vajec ${entry.maxCp.lv20} CP (Level 20), s Weather Boostem ${entry.maxCp.lv25} CP (Level 25), na Levelu 40 dosahuje ${entry.maxCp.lv40} CP a na maximálním Levelu 50 přesně ${entry.maxCp.lv50} CP.`,
      }
    );
  } else if (lang === 'ja') {
    const p1Heading =
      archetype === 'unreleased_preview'
        ? `${localName}（No.${entry.dexId}）の事前性能予測と種族値`
        : archetype === 'glass_cannon'
          ? `高火力アタッカー ${localName} の種族値とCPライン`
          : archetype === 'fortress_tank'
            ? `高耐久タンク ${localName} の防御性能と最大CP`
            : `${localName}（図鑑No.${entry.dexId}）のステータス設計と育成指針`;

    const p1Text =
      archetype === 'developmental_stage'
        ? `${localName}（第${entry.generation}世代・${typesStr}タイプ）は種族値 攻撃${attack}・防御${defense}・HP${stamina}（最大CP ${entry.maxCp.lv50}）の進化前段階です。ほしのすなの強化は進化先を見据えて温存し、フィールドリサーチ（PL15: ${entry.maxCp.lv15}）やレイド・タマゴ（PL20: ${entry.maxCp.lv20}）から高個体値を確保しましょう。`
        : `${localName}（全国図鑑No.${entry.dexId}・第${entry.generation}世代）は${typesStr}タイプに属し、攻撃${attack}・防御${defense}・HP${stamina}（合計${statTotal}）の種族値バランスを持ちます。最大CPはPL40で${entry.maxCp.lv40}、PL50で${entry.maxCp.lv50}に達し、100%個体値CPはPL15で${entry.maxCp.lv15}、PL20で${entry.maxCp.lv20}、天候ブースト（PL25）で${entry.maxCp.lv25}となります。`;

    paragraphs.push({ heading: p1Heading, text: p1Text });

    const specialJa = entry.hasMega
      ? 'メガシンカ／ゲンシカイキによってレイド味方全体の同タイプ技威力を30%引き上げ、捕獲アメXL効率も高めます。'
      : fusionVariants.length > 0
        ? '専用合体フォルムとフィールド効果により、PvEとマスターリーグの双方で別格の戦力を発揮します。'
        : entry.hasShadow
          ? 'シャドウ個体は攻撃+20%の補正でレイド討伐速度を大きく短縮できるため、「やつあたり」消去イベントでの育成が有力です。'
          : '';
    const maxJa = gmaxVariant
      ? `パワースポットのキョダイマックス戦では専用技「${gmaxVariant.gmaxMoveName}」が大きな武器になります。`
      : entry.hasDynamax
        ? `マックスバトルでは${isMaxHealer ? 'ダイリカバリー対応の回復タンク' : 'ダイマックスアタッカー'}として起用できます。`
        : '';

    paragraphs.push({
      heading: `最適技構成・レイド（PvE）適正と特殊フォーム`,
      text: `レイド・ジム攻撃における${localName}のおすすめ技は「${bestFast}」と「${bestCharged}」の組み合わせです${pveDps ? `（${pveDps}）` : ''}${pveTypeRank ? `、同タイプ内ランクは${pveTypeRank}` : ''}。${needsEliteTm ? '特別技を含むため、イベント進化またはすごいわざマシンの活用を検討してください。' : '通常のわざマシンで揃えられる点も扱いやすい強みです。'}${specialJa}${maxJa}`,
    });

    const pvpPartsJa = [
      glRank ? `スーパーリーグ ${glRank}` : null,
      ulRank ? `ハイパーリーグ ${ulRank}` : null,
      mlRank ? `マスターリーグ ${mlRank}` : null,
    ]
      .filter(Boolean)
      .join('／');

    paragraphs.push({
      heading: `GOバトルリーグ（PvP）評価と弱点・耐性チャート`,
      text: `${typesStr}タイプの${localName}は${weakList.join('・')}タイプを弱点とし${doubleWeakList.length > 0 ? `（特に二重弱点の${doubleWeakList.join('・')}には要注意）` : ''}、${resistList.length > 0 ? resistList.join('・') : '特定のタイプなし'}に耐性を持ちます。${pvpPartsJa ? `PvPoke基準の評価は${pvpPartsJa}です。` : '通常リーグでは限定的ですが、特殊レギュレーションカップでの起用余地があります。'}`,
    });

    faqs.push(
      {
        question: `${localName}のレイド向け最強技構成は？`,
        answer: `最適技はノーマルアタック「${bestFast}」とスペシャルアタック「${bestCharged}」です${pveDps ? `（${pveDps}）` : ''}。`,
      },
      {
        question: `${localName}の弱点と対策ポケモンは？`,
        answer: `弱点は${weakList.join('、')}です。これらのタイプを持つメガシンカ・シャドウアタッカーで固めると効率よく攻略できます。`,
      },
      {
        question: `${localName}の個体値100%CP一覧は？`,
        answer: `PL15（リサーチ）は${entry.maxCp.lv15}、PL20（レイド・タマゴ）は${entry.maxCp.lv20}、PL25（天候ブースト）は${entry.maxCp.lv25}、PL50最大は${entry.maxCp.lv50}です。`,
      }
    );
  } else if (lang === 'ru') {
    const p1Heading =
      archetype === 'glass_cannon'
        ? `Взрывной профиль и ключевые CP: ${localName}`
        : archetype === 'fortress_tank'
          ? `Защитный потенциал и характеристики: ${localName}`
          : archetype === 'developmental_stage'
            ? `Эволюционный этап и стратегия конфет: ${localName}`
            : `Тактический профиль и базовые параметры: ${localName} (#${entry.dexId})`;

    const p1Text =
      archetype === 'developmental_stage'
        ? `${localName} (#${entry.dexId}, ${typesStr}) — промежуточная форма с параметрами ${attack}/${defense}/${stamina} и максимумом ${entry.maxCp.lv50} CP. Рекомендуется копить звёздную пыль для финальной эволюции (от ${nextEvoCandy} конфет), отбирая 100% IV из квестов (${entry.maxCp.lv15} CP) или яиц/рейдов (${entry.maxCp.lv20} CP).`
        : `${localName} (#${entry.dexId}, Поколение ${entry.generation}, тип ${typesStr}) обладает суммой характеристик ${statTotal} (Атака ${attack}, Защита ${defense}, Выносливость ${stamina}). На 40-м уровне достигает ${entry.maxCp.lv40} CP, на 50-м — ${entry.maxCp.lv50} CP; 100% IV при поимке составляет ${entry.maxCp.lv15} CP (квесты, ур. 15), ${entry.maxCp.lv20} CP (рейды, ур. 20) и ${entry.maxCp.lv25} CP (погодный буст, ур. 25).`;

    paragraphs.push({ heading: p1Heading, text: p1Text });

    const specialRu = entry.hasMega
      ? ' Мега/Первобытная эволюция усиливает атаки союзников тех же типов в рейде на 30% и увеличивает шанс выпадения XL-конфет.'
      : fusionVariants.length > 0
        ? ' Особые формы слияния выводят урон в абсолютный топ рейдов и открывают эффекты приключений.'
        : entry.hasShadow
          ? ' Теневая версия получает +20% к атаке за счёт снижения защиты — после снятия Frustration она существенно ускоряет прохождение рейдов.'
          : '';
    const maxRu = gmaxVariant
      ? ` В Макс-Битвах форма Гигантамакс использует усиленную атаку ${gmaxVariant.gmaxMoveName}.`
      : entry.hasDynamax
        ? ` В Макс-Битвах выступает как ${isMaxHealer ? 'опорный лекарь с Max Spirit' : 'специализированный Динамакс-атакующий'}.`
        : '';

    paragraphs.push({
      heading: `Оптимальный набор атак, рейды и особые механики`,
      text: `Наибольшую отдачу в PvE для ${localName} приносит связка быстрой атаки ${bestFast} и заряженной ${bestCharged}${pveDps ? ` (${pveDps})` : ''}${pveTypeRank ? ` — позиция ${pveTypeRank}` : ''}.${needsEliteTm ? ' Комбинация включает эксклюзивную атаку (потребуется ивент или Elite TM).' : ' Обе атаки доступны через обычные TM.'}${specialRu}${maxRu}`,
    });

    const pvpPartsRu = [
      glRank ? `Великая лига ${glRank}` : null,
      ulRank ? `Ультра-лига ${ulRank}` : null,
      mlRank ? `Мастер-лига ${mlRank}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    paragraphs.push({
      heading: `Уязвимости, сопротивления и позиции в GO Battle League`,
      text: `Сочетание типов ${typesStr} уязвимо к атакам стихий ${weakList.join(', ')}${doubleWeakList.length > 0 ? ` (особую опасность представляет двойная уязвимость: ${doubleWeakList.join(', ')})` : ''} и снижает урон от типов ${resistList.length > 0 ? resistList.join(', ') : 'нет'}. ${pvpPartsRu ? `Текущие позиции PvPoke: ${pvpPartsRu}.` : 'В открытых лигах встречается ситуативно, чаще раскрываясь в тематических кубках.'}`,
    });

    faqs.push(
      {
        question: `Какие лучшие атаки для ${localName} в Pokémon GO?`,
        answer: `Оптимальная PvE-связка для ${localName} — ${bestFast} и ${bestCharged}${pveDps ? ` (${pveDps})` : ''}.`,
      },
      {
        question: `Какие уязвимости у ${localName}?`,
        answer: `${localName} (${typesStr}) получает повышенный урон от атак типов: ${weakList.join(', ')}.`,
      },
      {
        question: `Какой CP у 100% IV (Hundo) ${localName}?`,
        answer: `100% IV ${localName}: ${entry.maxCp.lv15} CP (квесты, ур. 15), ${entry.maxCp.lv20} CP (рейд, ур. 20), ${entry.maxCp.lv25} CP (погода, ур. 25), ${entry.maxCp.lv40} CP (ур. 40) и ${entry.maxCp.lv50} CP (ур. 50).`,
      }
    );
  } else {
    // English — deeply archetype-adapted tactical editorial
    const p1HeadingByArchetype: Record<TacticalArchetype, string> = {
      unreleased_preview: `Pre-Release Tactical Projection: ${entry.names.en} (#${entry.dexId})`,
      developmental_stage: `Evolution Planning & Candy Economy: ${entry.names.en}`,
      baby_collector: `Egg Hatch Value & Pre-Evolution Tip: ${entry.names.en}`,
      glass_cannon: `High-Burst Glass Cannon Breakdown: ${entry.names.en}`,
      fortress_tank: `Defensive Bulk & Anchor Profile: ${entry.names.en}`,
      apex_powerhouse: `Apex Stat Ceiling & Hundo CP Benchmarks: ${entry.names.en}`,
      pvp_specialist: `Stat-Product Efficiency & League Role: ${entry.names.en}`,
      balanced_fighter: `Combat Stats & Progression Profile: ${entry.names.en}`,
    };

    let p1Body = '';
    if (archetype === 'unreleased_preview') {
      p1Body = `${entry.names.en} (#${entry.dexId}, Generation ${entry.generation}, ${typesStr}) has not yet debuted in Pokémon GO. Based on its converted base stats (${attack} ATK, ${defense} DEF, ${stamina} HP; total ${statTotal}), it projects to ${entry.maxCp.lv40} CP at Level 40 and ${entry.maxCp.lv50} CP at Level 50, with future 100% IV raid catches landing at ${entry.maxCp.lv20} CP (Lv 20) and ${entry.maxCp.lv25} CP (Weather Boosted).`;
    } else if (archetype === 'developmental_stage') {
      p1Body = `As an early evolutionary stage (${typesStr}, ${attack}/${defense}/${stamina}), ${entry.names.en} caps at ${entry.maxCp.lv50} CP and should not receive Stardust for raids. Instead, focus on banking ${nextEvoCandy}+ Candy and saving 100% IV Field Research (${entry.maxCp.lv15} CP) or Raid/Egg (${entry.maxCp.lv20} CP) catches for Community Day or legacy move evolution windows.`;
    } else if (archetype === 'baby_collector') {
      p1Body = `Hatched primarily from Eggs (${typesStr}, stat total ${statTotal}), ${entry.names.en} tops out at ${entry.maxCp.lv50} CP with a 100% IV hatch CP of ${entry.maxCp.lv20}. Its biggest strategic advantage is the discounted Baby second Charged Move unlock cost—always add the extra move before evolving to save Stardust and Candy.`;
    } else if (archetype === 'glass_cannon') {
      p1Body = `Built for speed over durability (${attack} ATK vs. ${defense} DEF), ${entry.names.en} (${typesStr}) operates as a pure glass cannon reaching ${entry.maxCp.lv40} CP at Level 40 and ${entry.maxCp.lv50} CP at Level 50. Watch for ${entry.maxCp.lv20} CP (Lv 20) or ${entry.maxCp.lv25} CP (Weather Boosted) Hundos from raids, and time dodges on boss nukes to stretch its high DPS window.`;
    } else if (archetype === 'fortress_tank') {
      p1Body = `${entry.names.en} (#${entry.dexId}, ${typesStr}) prioritizes staying power with ${defense} Defense and ${stamina} Stamina alongside ${attack} Attack. Reaching ${entry.maxCp.lv50} CP at Level 50 (${entry.maxCp.lv40} at Level 40), it excels at absorbing damage in gyms and drawn-out PvP matchups, with 100% IV catches sitting at ${entry.maxCp.lv15} CP (Research) and ${entry.maxCp.lv20} CP (Raids).`;
    } else if (archetype === 'pvp_specialist') {
      p1Body = `With a ${attack}/${defense}/${stamina} stat distribution (${typesStr}, total ${statTotal}), ${entry.names.en} shines brightest in CP-capped PvP formats. Although its Level 50 ceiling hits ${entry.maxCp.lv50} CP, trainers targeting Great or Ultra League should hunt low-Attack IV spreads to squeeze extra power-ups and bulk under the cap.`;
    } else {
      p1Body = `${entry.names.en} (National Pokédex #${entry.dexId}, Generation ${entry.generation}) pairs ${typesStr} typing with a ${statTotal} base stat total (${attack} ATK, ${defense} DEF, ${stamina} HP). It scales to ${entry.maxCp.lv40} CP at Level 40 and ${entry.maxCp.lv50} CP at Level 50, while perfect 100% IV encounters hit ${entry.maxCp.lv15} CP (Research), ${entry.maxCp.lv20} CP (Raids), and ${entry.maxCp.lv25} CP (Weather Boost).`;
    }
    paragraphs.push({ heading: p1HeadingByArchetype[archetype], text: p1Body });

    const eliteNoteEn = needsEliteTm
      ? ' Note that this optimal setup requires an Event/Legacy move—either evolve during a featured event or budget an Elite TM.'
      : ' Both recommended moves come from the standard TM pool, making it easy to build without spending an Elite TM.';
    const specialEn = entry.hasMega
      ? ` Mega/Primal Evolution further multiplies matching-type raid ally damage by 30% while boosting Catch Candy XL yields at Mega Level 3.`
      : fusionVariants.length > 0
        ? ` Its Fusion forms (${fusionVariants.map((f) => f.name.en).join(', ')}) elevate it to apex raid DPS alongside exclusive Adventure Effects.`
        : entry.hasShadow
          ? ` Rescuing a Shadow specimen adds +20% Attack at the cost of lower Defense—removing Frustration during a Rocket Takeover unlocks significantly faster raid clear times.`
          : '';
    const maxEn = gmaxVariant
      ? ` In Power Spot Max Battles, its Gigantamax form deploys the exclusive ${gmaxVariant.gmaxMoveName} attack for top burst damage.`
      : entry.hasDynamax
        ? ` In Power Spot Max Battles, it can be deployed as a ${isMaxHealer ? 'Max Spirit healing anchor' : 'dedicated Dynamax attacker'}.`
        : '';

    paragraphs.push({
      heading:
        entry.hasGigantamax || entry.hasDynamax
          ? `Raid DPS, Optimal Moveset & Power Spot Max Battles`
          : entry.hasMega || entry.hasFusions
            ? `Special Transformations, Raid Output & Moveset Synergy`
            : `PvE Raid Utility, Moveset Priority & Investment Value`,
      text: `For PvE raids and gym offense, ${entry.names.en} achieves peak efficiency with ${bestFast} and ${bestCharged}${pveDps ? ` (${pveDps})` : ''}${pveTypeRank ? `, ranking ${pveTypeRank} in its elemental class` : ''}.${eliteNoteEn}${specialEn}${maxEn}`,
    });

    const doubleWeakEn =
      doubleWeakList.length > 0
        ? ` Be especially wary of its double weakness (${doubleWeakList.join(', ')}), which can erase shields or force rapid switches.`
        : '';
    const pvpListEn = [
      glRank ? `Great League ${glRank}` : null,
      ulRank ? `Ultra League ${ulRank}` : null,
      mlRank ? `Master League ${mlRank}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    paragraphs.push({
      heading: `Defensive Matchups, Weaknesses & GO Battle League Standing`,
      text: `Defensively, ${entry.names.en} (${typesStr}) takes super-effective damage from ${weakList.length > 0 ? weakList.join(', ') : 'no standard types'} while resisting ${resistList.length > 0 ? resistList.join(', ') : 'none'}.${doubleWeakEn} ${pvpListEn ? `Current PvPoke standings: ${pvpListEn}.` : `In open GO Battle League formats it serves as a niche pick, occasionally gaining value in restricted seasonal cups.`}`,
    });

    faqs.push(
      {
        question: `What is the best moveset for ${entry.names.en} in Pokémon GO?`,
        answer: `The highest-output PvE moveset for ${entry.names.en} is ${bestFast} (Fast) paired with ${bestCharged} (Charged)${pveDps ? `, delivering ${pveDps}` : ''}.${needsEliteTm ? ' This combination includes an Elite/Legacy move.' : ''}`,
      },
      {
        question: `What are ${entry.names.en}'s weaknesses and top counters?`,
        answer: `${entry.names.en} (${typesStr}) is vulnerable to ${weakList.join(', ')} attacks. Prioritize Shadow and Mega counters matching those types to minimize raid clear time.`,
      },
      {
        question: `What is the 100% IV Hundo CP for ${entry.names.en}?`,
        answer: `A 100% IV ${entry.names.en} has ${entry.maxCp.lv15} CP from Field Research (Lv 15), ${entry.maxCp.lv20} CP from Raids/Eggs (Lv 20), ${entry.maxCp.lv25} CP when Weather Boosted (Lv 25), ${entry.maxCp.lv40} CP at Lv 40, and ${entry.maxCp.lv50} CP at Lv 50.`,
      }
    );
  }

  return { paragraphs, faqs };
}
