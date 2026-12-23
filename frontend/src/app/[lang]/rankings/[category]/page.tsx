import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PokemonRankingsView } from '@/components/PokemonRankingsView';
import { SectionEditorialGuide, EditorialByline } from '@/components/SectionEditorialGuide';
import type { Language } from '@/data/translations';
import { pokemonRankings, type PokemonRankData } from '@/data/pokemonRankings';
import { getPokemonName } from '@/utils/pokemonTranslator';
import { isPokemonReleasedInGo } from '@/utils/pokemonReleaseHelper';
import { buildAlternates, getBreadcrumbLabel, safeJsonLd } from '@/utils/seoHelper';
import { getPokedexEntryById, POKEDEX_MAP } from '@/data/pokedexCatalog';
import metaIndexData from '@/data/pokedexMetaIndex.json';

const META_INDEX = metaIndexData as Record<string, any>;
const NON_GYM_RARITIES = new Set(['legendary', 'mythical', 'ultra_beast', 'paradox']);

export const revalidate = 3600;

export const RANKING_CATEGORIES = [
  'great-league',
  'ultra-league',
  'master-league',
  'little-cup',
  'max-battles',
  'best-mega',
  'best-shadow',
  'max-cp',
  'best-gym-defenders',
  'attackers-fire',
  'attackers-water',
  'attackers-grass',
  'attackers-electric',
  'attackers-dragon',
  'attackers-ghost',
  'attackers-dark',
  'attackers-fairy',
  'attackers-steel',
  'attackers-fighting',
  'attackers-ice',
  'attackers-rock',
  'attackers-ground',
  'attackers-flying',
  'attackers-psychic',
  'attackers-poison',
  'attackers-bug',
  'attackers-normal',
] as const;

export type RankingCategory = typeof RANKING_CATEGORIES[number];

const CATEGORY_NAMES: Record<RankingCategory, Record<Language, { title: string; desc: string; filterType?: string }>> = {
  'great-league': {
    cs: { title: 'Great League Žebříček (CP ≤ 1500) | Pokémon GO', desc: 'Nejlepší Pokémoni a tier list pro PvP Great League v Pokémon GO s doporučenými útoky a counters.' },
    en: { title: 'Great League PvP Rankings (CP ≤ 1500) | Pokémon GO', desc: 'Top Pokémon rankings and tier list for Great League PvP in Pokémon GO with optimal movesets and counters.' },
    ja: { title: 'スーパーリーグ (CP 1500以下) 最強ランキング | Pokémon GO', desc: 'Pokémon GO スーパーリーグ (PvP) の最強ポケモンとおすすめ技構成ランキング。' },
    ru: { title: 'Рейтинг Великой Лиги (CP ≤ 1500) | Pokémon GO', desc: 'Лучшие покемоны и тир-лист для PvP Великой Лиги в Pokémon GO с лучшими атаками.' },
  },
  'ultra-league': {
    cs: { title: 'Ultra League Žebříček (CP ≤ 2500) | Pokémon GO', desc: 'Nejlepší Pokémoni pro PvP Ultra League v Pokémon GO včetně XL variant a ideálních útoků.' },
    en: { title: 'Ultra League PvP Rankings (CP ≤ 2500) | Pokémon GO', desc: 'Top Pokémon tier list and rankings for Ultra League PvP in Pokémon GO with movesets and XL stats.' },
    ja: { title: 'ハイパーリーグ (CP 2500以下) 最強ランキング | Pokémon GO', desc: 'Pokémon GO ハイパーリーグの最強ポケモンランキングとおすすめ対策。' },
    ru: { title: 'Рейтинг Ультра Лиги (CP ≤ 2500) | Pokémon GO', desc: 'Лучшие покемоны для PvP Ультра Лиги в Pokémon GO.' },
  },
  'master-league': {
    cs: { title: 'Master League Žebříček (Bez CP limitu) | Pokémon GO', desc: 'Nejsilnější Legendární a Master League Pokémoni v Pokémon GO (Level 50 Hundo meta).' },
    en: { title: 'Master League PvP Rankings (No CP Limit) | Pokémon GO', desc: 'Top Legendary and Master League Pokémon tier list in Pokémon GO at Level 50.' },
    ja: { title: 'マスターリーグ 最強ランキング | Pokémon GO', desc: 'Pokémon GO マスターリーグ (CP無制限) の最強伝説ポケモンランキング。' },
    ru: { title: 'Рейтинг Мастер Лиги | Pokémon GO', desc: 'Лучшие легендарные покемоны для Мастер Лиги в Pokémon GO.' },
  },
  'little-cup': {
    cs: { title: 'Little Cup Žebříček (CP ≤ 500) | Pokémon GO', desc: 'Nejlepší Pokémoni pro Little Cup (500 CP) formát v Pokémon GO.' },
    en: { title: 'Little Cup Rankings (CP ≤ 500) | Pokémon GO', desc: 'Best Pokémon and meta picks for Little Cup (500 CP) in Pokémon GO.' },
    ja: { title: 'リトルカップ (CP 500以下) 最強ランキング | Pokémon GO', desc: 'Pokémon GO リトルカップのおすすめ最強ポケモン一覧。' },
    ru: { title: 'Рейтинг Малого Кубка (CP ≤ 500) | Pokémon GO', desc: 'Лучшие покемоны для Малого Кубка (500 CP) в Pokémon GO.' },
  },
  'max-battles': {
    cs: { title: 'Max Battles Tier List (2026) – Dynamax & Gigantamax', desc: 'Nejlepší Dynamax a Gigantamax Pokémoni pro Max Battles v Pokémon GO (2026). Žebříček top útočníků a tanků do Power Spotů s optimálními útoky.' },
    en: { title: 'Max Battles Tier List (2026) – Dynamax & Gigantamax', desc: 'Best Dynamax & Gigantamax Pokémon for Power Spot Max Battles in Pokémon GO (2026). Ranked by Max Attack DPS, tank bulk, and optimal movesets.' },
    ja: { title: 'マックスバトル最強ランキング(2026)｜ダイマックス・キョダイマックス', desc: 'ポケモンGOのパワースポット「マックスバトル」最強ランキング（2026最新）。ダイマックス・キョダイマックスのおすすめアタッカー・タンクと最適技を解説。' },
    ru: { title: 'Тир-лист Макс-Битв (2026): Динамакс и Гигантамакс', desc: 'Лучшие Динамакс и Гигантамакс покемоны для Макс-Битв в Pokémon GO (2026): рейтинг атакующих и танков для Power Spot с лучшими атаками.' },
  },
  'best-mega': {
    cs: { title: 'Nejlepší Mega Evoluce Žebříček | Pokémon GO', desc: 'Žebříček nejlepších Mega a Primal Pokémonů v Pokémon GO podle DPS a raidové síly.' },
    en: { title: 'Best Mega Evolutions Tier List | Pokémon GO', desc: 'Top Mega & Primal Pokémon tier list in Pokémon GO ranked by raid DPS and power.' },
    ja: { title: '最強メガシンカ ランキング | Pokémon GO', desc: 'Pokémon GOの最強メガシンカ・ゲンシカイキポケモンのレイドDPSランキング。' },
    ru: { title: 'Лучшие Мега-эволюции | Pokémon GO', desc: 'Рейтинг лучших Мега-покемонов в Pokémon GO по урону в рейдах.' },
  },
  'best-shadow': {
    cs: { title: 'Nejlepší Shadow Pokémoni Žebříček | Pokémon GO', desc: 'Žebříček nejlepších Shadow (stínových) útočníků s +20% bonusem k útoku v Pokémon GO.' },
    en: { title: 'Best Shadow Pokémon Tier List | Pokémon GO', desc: 'Top Shadow Pokémon tier list with +20% Attack bonus in Pokémon GO ranked for Raids and PvP.' },
    ja: { title: '最強シャドウポケモン ランキング | Pokémon GO', desc: 'Pokémon GOの攻撃力1.2倍シャドウポケモンの最強レイドアタッカーランキング。' },
    ru: { title: 'Лучшие Shadow покемоны | Pokémon GO', desc: 'Рейтинг лучших теневых покемонов в Pokémon GO.' },
  },
  'max-cp': {
    cs: { title: 'Pokémoni s nejvyšším CP (Level 50) | Pokémon GO', desc: 'Kompletní tabulka Pokémonů s nejvyšším maximálním CP v Pokémon GO.' },
    en: { title: 'Highest Max CP Pokémon Chart (Level 50) | Pokémon GO', desc: 'Complete chart of highest Max CP Pokémon in Pokémon GO at Level 50.' },
    ja: { title: '最大CPランキング (Lv50) | Pokémon GO', desc: 'Pokémon GOで最もCPが高いポケモンの最大CPランキング一覧。' },
    ru: { title: 'Покемоны с максимальным CP (Ур. 50) | Pokémon GO', desc: 'Таблица покемонов с наивысшим CP в Pokémon GO.' },
  },
  'best-gym-defenders': {
    cs: { title: 'Nejlepší obránci gymů Žebříček | Pokémon GO', desc: 'Nejlepší Pokémoni na bránění gymů (Blissey, Chansey, Snorlax) s nejvyšší výdrží.' },
    en: { title: 'Best Gym Defenders Tier List | Pokémon GO', desc: 'Top gym defenders in Pokémon GO (Blissey, Chansey, Snorlax) ranked by bulk and stamina.' },
    ja: { title: 'ジム防衛 最強ポケモンランキング | Pokémon GO', desc: 'Pokémon GOのジム防衛におすすめの高耐久ポケモンランキング。' },
    ru: { title: 'Лучшие защитники гимов | Pokémon GO', desc: 'Лучшие покемоны для защиты гимов в Pokémon GO.' },
  },
  'attackers-fire': {
    cs: { title: 'Nejlepší Ohniví Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších ohnivých (Fire) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Fire' },
    en: { title: 'Best Fire Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Fire-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Fire' },
    ja: { title: 'ほのおタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのほのおタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Fire' },
    ru: { title: 'Лучшие огненные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших огненных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Fire' },
  },
  'attackers-water': {
    cs: { title: 'Nejlepší Vodní Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších vodních (Water) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Primal, Mega a Shadow variant i optimálních útoků.', filterType: 'Water' },
    en: { title: 'Best Water Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Water-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Primal, Mega & Shadow picks, and best movesets.', filterType: 'Water' },
    ja: { title: 'みずタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのみずタイプ最強PvEレイドアタッカーランキング（2026最新）。ゲンシカイキ・メガシンカ・シャドウ含むDPS・TDOと最適技を解説。', filterType: 'Water' },
    ru: { title: 'Лучшие водные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших водных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Праймал, Мега, Shadow покемонов и лучших атак.', filterType: 'Water' },
  },
  'attackers-grass': {
    cs: { title: 'Nejlepší Travní Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších travních (Grass) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Grass' },
    en: { title: 'Best Grass Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Grass-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Grass' },
    ja: { title: 'くさタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのくさタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Grass' },
    ru: { title: 'Лучшие травяные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших травяных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Grass' },
  },
  'attackers-electric': {
    cs: { title: 'Nejlepší Električtí Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších elektrických (Electric) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Electric' },
    en: { title: 'Best Electric Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Electric-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Electric' },
    ja: { title: 'でんきタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのでんきタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Electric' },
    ru: { title: 'Лучшие электрические рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших электрических рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Electric' },
  },
  'attackers-dragon': {
    cs: { title: 'Nejlepší Dračí Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších dračích (Dragon) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Dragon' },
    en: { title: 'Best Dragon Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Dragon-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Dragon' },
    ja: { title: 'ドラゴンタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのドラゴンタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Dragon' },
    ru: { title: 'Лучшие драконьи рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших драконьих рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Dragon' },
  },
  'attackers-ghost': {
    cs: { title: 'Nejlepší Duchoví Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších duchových (Ghost) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Ghost' },
    en: { title: 'Best Ghost Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Ghost-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Ghost' },
    ja: { title: 'ゴーストタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのゴーストタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Ghost' },
    ru: { title: 'Лучшие призрачные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших призрачных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Ghost' },
  },
  'attackers-dark': {
    cs: { title: 'Nejlepší Temní Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších temných (Dark) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Dark' },
    en: { title: 'Best Dark Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Dark-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Dark' },
    ja: { title: 'あくタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのあくタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Dark' },
    ru: { title: 'Лучшие тёмные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших тёмных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Dark' },
  },
  'attackers-fairy': {
    cs: { title: 'Nejlepší Vílí Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších vílích (Fairy) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Fairy' },
    en: { title: 'Best Fairy Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Fairy-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Fairy' },
    ja: { title: 'フェアリータイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのフェアリータイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Fairy' },
    ru: { title: 'Лучшие волшебные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших волшебных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Fairy' },
  },
  'attackers-steel': {
    cs: { title: 'Nejlepší Oceloví Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších ocelových (Steel) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Steel' },
    en: { title: 'Best Steel Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Steel-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Steel' },
    ja: { title: 'はがねタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのはがねタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Steel' },
    ru: { title: 'Лучшие стальные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших стальных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Steel' },
  },
  'attackers-fighting': {
    cs: { title: 'Nejlepší Bojoví Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších bojových (Fighting) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Fighting' },
    en: { title: 'Best Fighting Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Fighting-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Fighting' },
    ja: { title: 'かくとうタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのかくとうタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Fighting' },
    ru: { title: 'Лучшие боевые рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших боевых рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Fighting' },
  },
  'attackers-ice': {
    cs: { title: 'Nejlepší Ledoví Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších ledových (Ice) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Ice' },
    en: { title: 'Best Ice Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Ice-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Ice' },
    ja: { title: 'こおりタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのこおりタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Ice' },
    ru: { title: 'Лучшие ледяные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших ледяных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Ice' },
  },
  'attackers-rock': {
    cs: { title: 'Nejlepší Kamenní Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších kamenných (Rock) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Rock' },
    en: { title: 'Best Rock Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Rock-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Rock' },
    ja: { title: 'いわタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのいわタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Rock' },
    ru: { title: 'Лучшие каменные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших каменных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Rock' },
  },
  'attackers-ground': {
    cs: { title: 'Nejlepší Zemní Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších zemních (Ground) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Primal, Mega a Shadow variant i optimálních útoků.', filterType: 'Ground' },
    en: { title: 'Best Ground Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Ground-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Primal, Mega & Shadow picks, and best movesets.', filterType: 'Ground' },
    ja: { title: 'じめんタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのじめんタイプ最強PvEレイドアタッカーランキング（2026最新）。ゲンシカイキ・メガシンカ・シャドウ含むDPS・TDOと最適技を解説。', filterType: 'Ground' },
    ru: { title: 'Лучшие земляные рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших земляных рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Праймал, Мега, Shadow покемонов и лучших атак.', filterType: 'Ground' },
  },
  'attackers-flying': {
    cs: { title: 'Nejlepší Létající Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších létajících (Flying) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Flying' },
    en: { title: 'Best Flying Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Flying-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Flying' },
    ja: { title: 'ひこうタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのひこうタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Flying' },
    ru: { title: 'Лучшие летающие рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших летающих рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Flying' },
  },
  'attackers-psychic': {
    cs: { title: 'Nejlepší Psychičtí Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších psychických (Psychic) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Psychic' },
    en: { title: 'Best Psychic Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Psychic-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Psychic' },
    ja: { title: 'エスパータイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのエスパータイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Psychic' },
    ru: { title: 'Лучшие психические рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших психических рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Psychic' },
  },
  'attackers-poison': {
    cs: { title: 'Nejlepší Jedoví Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších jedových (Poison) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Poison' },
    en: { title: 'Best Poison Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Poison-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Poison' },
    ja: { title: 'どくタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのどくタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Poison' },
    ru: { title: 'Лучшие ядовитые рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших ядовитых рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Poison' },
  },
  'attackers-bug': {
    cs: { title: 'Nejlepší Hmyzí Raid Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších hmyzích (Bug) raid útočníků v Pokémon GO (2026) podle DPS, TDO, Mega a Shadow variant i optimálních útoků.', filterType: 'Bug' },
    en: { title: 'Best Bug Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Bug-type PvE Raid Attackers tier list in Pokémon GO (2026). Ranked by Level 50 DPS, TDO, Mega & Shadow picks, and best movesets.', filterType: 'Bug' },
    ja: { title: 'むしタイプ最強レイドアタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのむしタイプ最強PvEレイドアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50のDPS・TDOと最適技を解説。', filterType: 'Bug' },
    ru: { title: 'Лучшие насекомые рейд-атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших насекомых рейд-атакеров в Pokémon GO (2026) по DPS и TDO с учётом Мега, Shadow покемонов и лучших наборов атак.', filterType: 'Bug' },
  },
  'attackers-normal': {
    cs: { title: 'Nejlepší Normální Útočníci (2026) | Pokémon GO', desc: 'PvE tier list nejlepších normálních (Normal) Pokémonů v Pokémon GO (2026) podle Level 50 CP, DPS, TDO, Mega a Shadow variant i nejlepších útoků.', filterType: 'Normal' },
    en: { title: 'Best Normal Raid Attackers (2026) | Pokémon GO Tier List', desc: 'Top Normal-type PvE attackers tier list in Pokémon GO (2026). Ranked by Level 50 CP, DPS, TDO, Mega & Shadow picks, and optimal movesets.', filterType: 'Normal' },
    ja: { title: 'ノーマルタイプ最強アタッカー(2026)｜ポケモンGO', desc: 'ポケモンGOのノーマルタイプ最強PvEアタッカーランキング（2026最新）。メガシンカ・シャドウを含むPL50の最大CP・DPS・TDOと最適技を解説。', filterType: 'Normal' },
    ru: { title: 'Лучшие нормальные атакеры (2026) | Pokémon GO', desc: 'PvE тир-лист лучших нормальных покемонов в Pokémon GO (2026) по CP на 50 уровне, DPS, TDO, Мега и Shadow вариантам и лучшим атакам.', filterType: 'Normal' },
  },
};

export function generateStaticParams() {
  const languages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const params: { lang: Language; category: string }[] = [];

  languages.forEach((lang) => {
    RANKING_CATEGORIES.forEach((category) => {
      params.push({ lang, category });
    });
  });

  return params;
}

interface PageProps {
  params: Promise<{ lang: Language; category: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const unwrapped = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrapped.lang as Language) ? (unwrapped.lang as Language) : 'cs';
  const category = unwrapped.category as RankingCategory;

  const info = CATEGORY_NAMES[category]?.[lang] || CATEGORY_NAMES[category]?.en;
  if (!info) {
    return {
      title: 'Rankings Not Found | Pokémon GO Event Tracker',
      description: 'Category not found.',
      robots: { index: false, follow: false },
    };
  }

  const canonicalPath = `/rankings/${category}`;
  const canonicalUrl = `https://pogoevents.app/${lang}${canonicalPath}`;

  return {
    title: info.title,
    description: info.desc,
    robots: { index: true, follow: true },
    alternates: buildAlternates(lang, canonicalPath),
    openGraph: {
      title: info.title,
      description: info.desc,
      url: canonicalUrl,
      images: [{ url: 'https://pogoevents.app/logo-banner.jpg', width: 1200, height: 630, alt: info.title }]
    }
  };
}

function deduplicateByPokemonName(list: PokemonRankData[]): PokemonRankData[] {
  const bestByName = new Map<string, PokemonRankData>();
  for (const p of list) {
    const key = p.name.toLowerCase().trim();
    const existing = bestByName.get(key);
    if (!existing || p.pveScore * 10 + p.dps > existing.pveScore * 10 + existing.dps) {
      bestByName.set(key, p);
    }
  }
  return Array.from(bestByName.values());
}

function getCategoryTopPokemon(category: RankingCategory, filterType?: string): PokemonRankData[] {
  const released = pokemonRankings.filter(isPokemonReleasedInGo);

  if (filterType) {
    const filtered = deduplicateByPokemonName(
      released.filter((p) => p.types.includes(filterType) || p.bestChargedMove?.type === filterType)
    );
    return filtered
      .sort((a, b) => (b.pveScore * 10 + b.dps * 0.5) - (a.pveScore * 10 + a.dps * 0.5))
      .slice(0, 15);
  }

  // PvP Leagues backed by real PvPoke rankings in pokedexMetaIndex.json
  if (category === 'great-league' || category === 'ultra-league' || category === 'master-league') {
    const leagueKey = category === 'great-league' ? 'great' : category === 'ultra-league' ? 'ultra' : 'master';
    const baseCandidates = deduplicateByPokemonName(
      released.filter((p) => !p.isMega && !p.isPrimal && !p.isShadow)
    );
    const ranked = baseCandidates
      .map((p) => {
        const entry = POKEDEX_MAP[p.pokedexId];
        const meta = entry ? META_INDEX[entry.slug] : undefined;
        const pvpInfo = meta?.pvp?.[leagueKey];
        return { p, rank: pvpInfo?.rank ?? 99999, score: pvpInfo?.score ?? 0 };
      })
      .filter((item) => item.rank < 99999)
      .sort((a, b) => a.rank - b.rank || b.score - a.score);

    // Deduplicate by pokedexId so only one form per species occupies a PvP table row
    const seenIds = new Set<number>();
    const uniqueSpecies: PokemonRankData[] = [];
    for (const item of ranked) {
      if (!seenIds.has(item.p.pokedexId)) {
        seenIds.add(item.p.pokedexId);
        uniqueSpecies.push(item.p);
      }
      if (uniqueSpecies.length >= 15) break;
    }
    return uniqueSpecies;
  }

  if (category === 'little-cup') {
    const baseCandidates = deduplicateByPokemonName(
      released.filter((p) => {
        if (p.isMega || p.isPrimal || p.isShadow) return false;
        const entry = POKEDEX_MAP[p.pokedexId];
        if (!entry || NON_GYM_RARITIES.has(entry.rarityClass)) return false;
        // Little Cup uses unevolved / low-CP base species (exclude Chansey/Blissey/Shuckle)
        if ([113, 213, 242].includes(p.pokedexId)) return false;
        return p.maxCp >= 500 && p.maxCp <= 1350;
      })
    );
    return baseCandidates
      .sort((a, b) => (b.defense * b.stamina + b.attack * 50) - (a.defense * a.stamina + a.attack * 50))
      .slice(0, 15);
  }

  if (category === 'max-battles') {
    const maxCandidates = deduplicateByPokemonName(
      released.filter((p) => {
        if (p.isMega || p.isPrimal || p.isShadow) return false;
        const entry = POKEDEX_MAP[p.pokedexId];
        return Boolean(entry && (entry.hasDynamax || entry.hasGigantamax));
      })
    );
    const seenIds = new Set<number>();
    return maxCandidates
      .sort((a, b) => {
        const entryA = POKEDEX_MAP[a.pokedexId];
        const entryB = POKEDEX_MAP[b.pokedexId];
        const gmaxBonusA = entryA?.hasGigantamax ? 15 : 0;
        const gmaxBonusB = entryB?.hasGigantamax ? 15 : 0;
        return (b.pveScore + gmaxBonusB) - (a.pveScore + gmaxBonusA) || b.dps - a.dps;
      })
      .filter((p) => {
        if (seenIds.has(p.pokedexId)) return false;
        seenIds.add(p.pokedexId);
        return true;
      })
      .slice(0, 15);
  }

  if (category === 'best-mega') {
    return deduplicateByPokemonName(released.filter((p) => p.isMega || p.isPrimal))
      .sort((a, b) => (b.pveScore * 10 + b.dps * 0.5) - (a.pveScore * 10 + a.dps * 0.5))
      .slice(0, 15);
  }

  if (category === 'best-shadow') {
    return deduplicateByPokemonName(released.filter((p) => p.isShadow))
      .sort((a, b) => (b.pveScore * 10 + b.dps * 0.5) - (a.pveScore * 10 + a.dps * 0.5))
      .slice(0, 15);
  }

  if (category === 'best-gym-defenders') {
    // Legendaries, Mythicals, Ultra Beasts, Megas, and Shadows cannot defend Gyms
    const gymEligible = deduplicateByPokemonName(
      released.filter((p) => {
        if (p.isMega || p.isPrimal || p.isShadow) return false;
        const entry = POKEDEX_MAP[p.pokedexId];
        if (entry && NON_GYM_RARITIES.has(entry.rarityClass)) return false;
        return p.maxCp >= 1100;
      })
    );
    return gymEligible
      .sort((a, b) => (b.defense * b.stamina) - (a.defense * a.stamina) || b.maxCp - a.maxCp)
      .slice(0, 15);
  }

  // max-cp default
  return deduplicateByPokemonName(released)
    .sort((a, b) => b.maxCp - a.maxCp || b.pveScore - a.pveScore)
    .slice(0, 15);
}

export default async function CategoryRankingsPage({ params }: PageProps) {
  const unwrapped = await params;
  const validLanguages: Language[] = ['cs', 'en', 'ja', 'ru'];
  const lang: Language = validLanguages.includes(unwrapped.lang as Language) ? (unwrapped.lang as Language) : 'cs';
  const category = unwrapped.category as RankingCategory;

  const info = CATEGORY_NAMES[category]?.[lang] || CATEGORY_NAMES[category]?.en;
  if (!info) {
    notFound();
  }

  const filterType = CATEGORY_NAMES[category]?.en?.filterType;
  const canonicalUrl = `https://pogoevents.app/${lang}/rankings/${category}`;
  const topPokemon = getCategoryTopPokemon(category, filterType);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ItemList',
        name: info.title,
        description: info.desc,
        url: canonicalUrl,
        dateModified: '2026-11-28T12:00:00Z',
        author: { '@type': 'Person', name: 'David Faltus', url: `https://pogoevents.app/${lang}/about` },
        numberOfItems: topPokemon.length,
        itemListElement: topPokemon.map((poke, idx) => {
          const slug = getPokedexEntryById(poke.pokedexId)?.slug || String(poke.pokedexId);
          return {
            '@type': 'ListItem',
            position: idx + 1,
            name: `${getPokemonName(poke.name, lang)} (${poke.bestFastMove.name} + ${poke.bestChargedMove.name})`,
            url: `https://pogoevents.app/${lang}/pokedex/${slug}`,
          };
        }),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: getBreadcrumbLabel('home', lang), item: `https://pogoevents.app/${lang}` },
          { '@type': 'ListItem', position: 2, name: getBreadcrumbLabel('rankings', lang), item: `https://pogoevents.app/${lang}/rankings` },
          { '@type': 'ListItem', position: 3, name: info.title, item: canonicalUrl }
        ]
      }
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <article
        className="seo-entity-summary card"
        style={{
          marginBottom: '18px',
          padding: '20px 24px',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          background: 'var(--surface-card, var(--bg-card))',
          boxShadow: 'var(--surface-shadow)',
        }}
      >
        <h2 style={{ fontSize: '1.35rem', fontWeight: 850, margin: '0 0 8px 0', color: 'var(--text-primary)' }}>{info.title}</h2>
        <EditorialByline lang={lang} updatedAt="2026-11-28" />
        <p style={{ margin: '0 0 12px 0', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{info.desc}</p>
        <p style={{ margin: '0 0 14px 0', fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          {lang === 'cs'
            ? 'Metodika hodnocení: Žebříček zohledňuje pouze reálně vydané Pokémony v Pokémon GO a kombinuje základní statistiky na Levelu 50, optimální kombinaci Fast + Charged útoků (včetně Elite TM a STAB bonusu +20 %), celkový výstup poškození (TDO) a přežitelnost v boji.'
            : lang === 'ja'
              ? '評価方法：本ランキングはPokémon GOに実装済みのポケモンのみを対象とし、PL50ステータス、最適技構成（すごいわざマシン対象技およびタイプ一致STAB補正1.2倍を含む）、DPS、総ダメージ量（TDO）、耐久力を総合的に算出しています。'
              : lang === 'ru'
                ? 'Методология рейтинга: учитываются только выпущенные в Pokémon GO покемоны на основе их базовых статов на 50-м уровне, оптимальной связки Fast и Charged атак (включая Elite TM и STAB +20%), DPS и общей живучести (TDO).'
                : 'Ranking Methodology: This tier list evaluates released Pokémon in Pokémon GO based on Level 50 base stats, optimal Fast and Charged moveset combinations (including Elite TM moves and 1.2x STAB), Damage Per Second (DPS), and Total Damage Output (TDO).'}
        </p>
        {topPokemon.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '7px 10px' }}>#</th>
                  <th style={{ padding: '7px 10px' }}>Pokémon</th>
                  <th style={{ padding: '7px 10px' }}>Max CP (Lv50)</th>
                  <th style={{ padding: '7px 10px' }}>Fast / Charged Move</th>
                  <th style={{ padding: '7px 10px' }}>ATK / DEF / STA</th>
                </tr>
              </thead>
              <tbody>
                {topPokemon.map((p, i) => {
                  const slug = getPokedexEntryById(p.pokedexId)?.slug || String(p.pokedexId);
                  return (
                    <tr key={`${p.pokedexId}-${p.name}-${i}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '7px 10px', fontWeight: 800, color: i < 3 ? 'var(--accent-color)' : 'var(--text-muted)' }}>
                        #{i + 1}
                      </td>
                      <td style={{ padding: '7px 10px', fontWeight: 750 }}>
                        <Link
                          href={`/${lang}/pokedex/${slug}`}
                          style={{ color: 'var(--accent-color)', textDecoration: 'none' }}
                        >
                          {getPokemonName(p.name, lang)}
                        </Link>
                      </td>
                      <td style={{ padding: '7px 10px', color: 'var(--text-secondary)' }}>{p.maxCp} CP</td>
                      <td style={{ padding: '7px 10px', color: 'var(--text-secondary)' }}>
                        {p.bestFastMove.name} + <strong>{p.bestChargedMove.name}</strong>
                      </td>
                      <td style={{ padding: '7px 10px', color: 'var(--text-muted)' }}>
                        {p.attack} / {p.defense} / {p.stamina}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </article>
      <PokemonRankingsView
        lang={lang}
        initialCategory={filterType ? undefined : category}
        initialSelectedType={filterType}
      />
      <SectionEditorialGuide section="rankings" lang={lang} />
    </>
  );
}
