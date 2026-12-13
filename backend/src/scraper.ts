import axios from 'axios';
import * as cheerio from 'cheerio';
import { EventData, SpecialEventDetails, ScrapedRaidBoss, MaxBattleBoss, RaidTier, RocketMember, GruntData, RaidCounters, EnrichedEggGroup, EnrichedResearchTask } from './types';
import { 
  loadEventDetailsCache, 
  saveEventDetailsCache, 
  loadVerifiedImagesCache, 
  saveVerifiedImagesCache,
  loadEventsListCache,
  saveEventsListCache,
  loadRocketLineupsCache,
  saveRocketLineupsCache,
  loadEggPoolCache,
  saveEggPoolCache,
  loadResearchCache,
  saveResearchCache,
  loadRaidBossesCache,
  saveRaidBossesCache
} from './storage';
import {
  CANONICAL_RAID_TIER_ORDER,
  enrichRaids,
  enrichEggs,
  enrichResearch,
  enrichRocketLineups,
  mapRaidTier,
  sortRaidBossesDescending
} from './ingest/enrichmentPipelines';
import {
  extractScheduledMaxBattles,
  normalizeSpecialEventDetailsQuality,
  syncEventQualityAndMaxBattles
} from './ingest/eventDataNormalization';
import {
  extractPokemonNamesFromText,
  populateSpecialEventDetailsImages,
  resolveCleanPokemonSprite
} from './ingest/pokemonStatsEngine';
import { classifyDocumentSections } from './parsers/semanticClassifier';
import { parseSpawnsFromSections, isMetaRelevantPokemon } from './parsers/habitatParser';
import { parseFeaturedAttacksFromSections } from './parsers/moveParser';
import { parseGoPassFromSections } from './parsers/goPassParser';
import { parseCatchMasteryFromSections } from './parsers/catchMasteryParser';
import { parseMechanicsFromSections } from './parsers/mechanicsParser';
import { parseRocketMechanicsFromSections } from './parsers/rocketParser';
import { evaluateEventMetaAndHighlights } from './meta/metaEvaluator';
import { evaluateBonusImpact } from './meta/bonusWeights';
import { resolvePokemonAsset, verifyAndResolveImageOnBackend } from './assets/assetResolver';
import { evaluateParsingConfidence, runAiFallbackExtraction } from './ai/aiFallbackIngest';
import { fetchLiveCommunityRaids } from './ingest/pokebattlerRaidsIngest';
import {
  reconcileRaidRotation,
  saveLastRaidReconciliationReport
} from './services/raidReconciliationService';

export {
  classifyDocumentSections,
  parseSpawnsFromSections,
  isMetaRelevantPokemon,
  parseFeaturedAttacksFromSections,
  parseGoPassFromSections,
  parseCatchMasteryFromSections,
  parseMechanicsFromSections,
  extractScheduledMaxBattles,
  normalizeSpecialEventDetailsQuality,
  syncEventQualityAndMaxBattles,
  sortRaidBossesDescending,
  parseRocketMechanicsFromSections,
  evaluateEventMetaAndHighlights,
  evaluateBonusImpact,
  resolvePokemonAsset,
  verifyAndResolveImageOnBackend,
  evaluateParsingConfidence,
  runAiFallbackExtraction,
  enrichRaids,
  enrichEggs,
  enrichResearch,
  enrichRocketLineups
};


// ==========================================
// 1. Static Databases (Meta & Counters)
// ==========================================

export interface PokemonMetaInfo {
  name: string;
  evolution: string;
  pveRating: 'S' | 'A' | 'B' | 'C' | 'None';
  pvpRating: 'S' | 'A' | 'B' | 'C' | 'None';
  pveRankText: string;
  pvpRankText: string;
  bestFastMove: string;
  bestChargedMove: string;
  notes: string;
}

export const pokemonMetaDb: Record<string, PokemonMetaInfo> = {
  swinub: {
    name: "Swinub",
    evolution: "Mamoswine",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Nejlepší ledový a špičkový zemní útočník",
    pvpRankText: "Vynikající v Master League a Premier Cupu",
    bestFastMove: "Powder Snow (Ledový) / Mud-Slap (Zemní)",
    bestChargedMove: "Avalanche (Ledový) & High Horsepower (Zemní)",
    notes: "Absolutní nutnost pro raidy. Shadow Mamoswine je vůbec nejlepší ne-Mega ledový útočník ve hře. Vyplatí se chytat s vysokým útokem (PvE) i dobrým PvP IV."
  },
  frigibax: {
    name: "Frigibax",
    evolution: "Baxcalibur",
    pveRating: "A",
    pvpRating: "A",
    pveRankText: "Skvělý ledový a dračí útočník",
    pvpRankText: "Velmi silný v Master League",
    bestFastMove: "Dragon Breath (Dračí) / Ice Fang (Ledový)",
    bestChargedMove: "Avalanche (Ledový) & Outrage (Dračí)",
    notes: "Vzácný drak. Baxcalibur je vynikající v Master League a velmi užitečný v raidech jako ledový útočník. Hledejte 100% IV (Hundo) pro Master League."
  },
  necrozma: {
    name: "Necrozma",
    evolution: "Dusk Mane / Dawn Wings",
    pveRating: "S",
    pvpRating: "S",
    pveRankText: "Absolutní král ocelových a duchových útočníků",
    pvpRankText: "Dominantní meta v Master League",
    bestFastMove: "Shadow Claw (Duchový) / Metal Claw (Ocelový)",
    bestChargedMove: "Sunsteel Strike (Ocelový) / Moongeist Beam (Duchový)",
    notes: "Fúze s Solgaleo (Dusk Mane) and Lunala (Dawn Wings) jsou jedny z nejsilnějších forem v celé historii Pokémon GO. Dusk Mane vládne ocelovému typu, Dawn Wings duchovému. Hundo je prioritou."
  },
  zekrom: {
    name: "Zekrom",
    evolution: "Zekrom",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Špičkový elektrický a dračí útočník",
    pvpRankText: "Skvělý v Master League",
    bestFastMove: "Charge Beam (Elektrický) / Dragon Breath (Dračí)",
    bestChargedMove: "Fusion Bolt* (Elektrický) & Outrage (Dračí)",
    notes: "Fusion Bolt je Signature move (vyžaduje Elite TM, pokud není chycen během speciálního eventu). Velmi silný univerzál do raidů a dobrý do Master League."
  },
  machop: {
    name: "Machop",
    evolution: "Machamp",
    pveRating: "A",
    pvpRating: "A",
    pveRankText: "Dostupný a velmi silný bojový útočník",
    pvpRankText: "Stálice v Great a Ultra League",
    bestFastMove: "Counter (Bojový)",
    bestChargedMove: "Cross Chop (Bojový) & Rock Slide (Kamenný)",
    notes: "Machamp je nestárnoucí klasik. Shadow Machamp je ještě silnější (S-Tier PvE). Chytat s nízkým útokem a vysokou obranou/HP pro PvP (Great/Ultra) a vysoké IV pro PvE."
  },
  beldum: {
    name: "Beldum",
    evolution: "Metagross",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Nejlepší ne-Mega ocelový útočník",
    pvpRankText: "Nepřehlédnutelný v Master League",
    bestFastMove: "Bullet Punch (Ocelový)",
    bestChargedMove: "Meteor Mash* (Ocelový) & Earthquake (Zemní)",
    notes: "Klíčový je útok Meteor Mash (vyžaduje Elite TM nebo evoluci během eventu). Metagross je králem ocelového typu a skvěle si vede i v Master League. Shadow verze je extrémní monstrum."
  },
  larvitar: {
    name: "Larvitar",
    evolution: "Tyranitar",
    pveRating: "S",
    pvpRating: "B",
    pveRankText: "Nejlepší temný a skvělý kamenný útočník",
    pvpRankText: "Využitelný v Master League / Premier Cupu",
    bestFastMove: "Bite (Temný) / Smack Down* (Kamenný)",
    bestChargedMove: "Brutal Swing (Temný) / Stone Edge (Kamenný)",
    notes: "Mega Tyranitar a Shadow Tyranitar s Brutal Swing naprosto dominují temnému typu v raidech. Smack Down vyžaduje Elite Fast TM. Určitě grindovat sladkosti (Candy)!"
  },
  gible: {
    name: "Gible",
    evolution: "Garchomp",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Špičkový zemní a dračí útočník",
    pvpRankText: "Silný v Master League",
    bestFastMove: "Mud-Shot (Zemní) / Dragon Tail (Dračí)",
    bestChargedMove: "Earth Power* (Zemní) & Outrage (Dračí)",
    notes: "Mega Garchomp a Shadow Garchomp jsou elitní zemní útočníci. Earth Power vyžaduje Elite TM. Skvělý cíl pro grind."
  },
  bagon: {
    name: "Bagon",
    evolution: "Salamence",
    pveRating: "S",
    pvpRating: "B",
    pveRankText: "Elitní dračí útočník",
    pvpRankText: "Průměrný v PvP",
    bestFastMove: "Dragon Tail (Dračí)",
    bestChargedMove: "Outrage* (Dračí)",
    notes: "Outrage je nezbytný (Elite TM / event). Mega Salamence a Shadow Salamence jsou v raidech monstrózní. Pro PvP se moc nehodí, ale pro PvE je to top volba."
  },
  gastly: {
    name: "Gastly",
    evolution: "Gengar",
    pveRating: "A",
    pvpRating: "B",
    pveRankText: "Vysoké poškození duchovým/jedovým typem",
    pvpRankText: "Niche v Great/Ultra League",
    bestFastMove: "Shadow Claw (Duchový)",
    bestChargedMove: "Shadow Ball (Duchový) & Sludge Bomb (Jedový)",
    notes: "Mega Gengar má nejvyšší DPS mezi duchy, ale je velmi křehký. Shadow Gengar rozdává obrovské rány, ale rychle umírá."
  },
  riolu: {
    name: "Riolu",
    evolution: "Lucario",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Nejlepší bojový útočník",
    pvpRankText: "Velmi agresivní v PvP",
    bestFastMove: "Counter (Bojový)",
    bestChargedMove: "Aura Sphere (Bojový) & Shadow Ball (Duchový)",
    notes: "Mega Lucario a standardní Lucario s Aura Sphere mají neuvěřitelné poškození. V PvP je křehký, ale s Power-Up Punch dokáže bleskově navyšovat útok."
  },
  ralts: {
    name: "Ralts",
    evolution: "Gardevoir / Gallade",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Nejlepší vílí útočník (Gardevoir)",
    pvpRankText: "Velmi silný v PvP Premier pohárech",
    bestFastMove: "Charm (Vílí)",
    bestChargedMove: "Dazzling Gleam (Vílí) / Psychic (Psychický)",
    notes: "Mega Gardevoir je nejsilnější vílí pokémon pro raidy. Shadow Gardevoir s Charmem dokáže v PvP bleskově zničit draky a bojové typy."
  },
  kyogre: {
    name: "Kyogre",
    evolution: "Kyogre",
    pveRating: "S",
    pvpRating: "S",
    pveRankText: "Král vodních útočníků (Primal form)",
    pvpRankText: "Jeden z nejlepších v Master League",
    bestFastMove: "Waterfall (Vodní)",
    bestChargedMove: "Origin Pulse* (Vodní) & Surf (Vodní)",
    notes: "Primal Kyogre je absolutním vrcholem vodních pokémonů. Origin Pulse vyžaduje Elite TM. V Master League je stálou hrozbou."
  },
  groudon: {
    name: "Groudon",
    evolution: "Groudon",
    pveRating: "S",
    pvpRating: "S",
    pveRankText: "Král zemních útočníků (Primal form)",
    pvpRankText: "Dominantní síla v Master League",
    bestFastMove: "Mud-Shot (Zemní)",
    bestChargedMove: "Precipice Blades* (Zemní) & Fire Punch*",
    notes: "Primal Groudon s Precipice Blades je nejlepším zemním útočníkem ve hře. Shadow Groudon (z Giovanniho) je rovněž špička. Vyžaduje Elite TM."
  },
  rayquaza: {
    name: "Rayquaza",
    evolution: "Rayquaza",
    pveRating: "S",
    pvpRating: "S",
    pveRankText: "Nejsilnější Pokémon ve hře vůbec (Mega form)",
    pvpRankText: "Skvělý v Master League",
    bestFastMove: "Dragon Tail (Dračí)",
    bestChargedMove: "Dragon Ascent* (Létající) & Outrage (Dračí)",
    notes: "Mega Rayquaza s útokem Dragon Ascent je nejsilnějším útočníkem v historii hry. Rozhodně chytat a maxovat!"
  },
  kartana: {
    name: "Kartana",
    evolution: "Kartana",
    pveRating: "S",
    pvpRating: "C",
    pveRankText: "Nejlepší travní útočník s obrovským DPS",
    pvpRankText: "Příliš křehký pro PvP",
    bestFastMove: "Razor Leaf (Travní)",
    bestChargedMove: "Leaf Blade (Travní)",
    notes: "V raidech jako travní útočník naprosto dominuje a překonává i mnohé Shadow formy. Hledejte vysoké IV pro raidy."
  },
  xurkitree: {
    name: "Xurkitree",
    evolution: "Xurkitree",
    pveRating: "S",
    pvpRating: "C",
    pveRankText: "Nejlepší ne-stínový elektrický útočník",
    pvpRankText: "Špatný v PvP kvůli slabé obraně",
    bestFastMove: "Thunder Shock (Elektrický)",
    bestChargedMove: "Discharge (Elektrický) & Power Whip (Travní)",
    notes: "Má fantastický útok a skvělý moveset. Power Whip jako pokrytí proti zemním typům je skvělý bonus."
  },
  terrakion: {
    name: "Terrakion",
    evolution: "Terrakion",
    pveRating: "S",
    pvpRating: "A",
    pveRankText: "Elitní bojový a kamenný útočník",
    pvpRankText: "Velmi použitelný v Master League",
    bestFastMove: "Double Kick (Bojový)",
    bestChargedMove: "Sacred Sword* (Bojový) & Rock Slide (Kamenný)",
    notes: "Sacred Sword vyžaduje Elite TM. Jeden z nejkonzistentnějších bojových útočníků ve hře, překonávající i většinu stínových bojových pokémonů."
  }
};

export const raidCountersDb: Record<string, RaidCounters> = {
  "mesprit": {
    bossName: "Mesprit",
    weaknesses: ["Ghost", "Dark", "Bug"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Houndoom", "Mega Banette"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Darkrai (Dark Pulse)", "Giratina Origin (Shadow Ball)", "Tyranitar (Brutal Swing)", "Gengar (Shadow Ball)"],
    budgetCounters: ["Chandelure (Shadow Ball)", "Weavile (Foul Play)", "Houndoom (Foul Play)", "Gholdengo (Shadow Ball)", "Scizor (X-Scissor)"],
    minCp: 1669,
    maxCp: 1747,
    minBoostedCp: 2087,
    maxBoostedCp: 2184,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "uxie": {
    bossName: "Uxie",
    weaknesses: ["Ghost", "Dark", "Bug"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Houndoom", "Mega Banette"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Darkrai (Dark Pulse)", "Giratina Origin (Shadow Ball)", "Tyranitar (Brutal Swing)", "Gengar (Shadow Ball)"],
    budgetCounters: ["Chandelure (Shadow Ball)", "Weavile (Foul Play)", "Houndoom (Foul Play)", "Gholdengo (Shadow Ball)", "Scizor (X-Scissor)"],
    minCp: 1370,
    maxCp: 1442,
    minBoostedCp: 1713,
    maxBoostedCp: 1803,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "azelf": {
    bossName: "Azelf",
    weaknesses: ["Ghost", "Dark", "Bug"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Houndoom", "Mega Banette"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Darkrai (Dark Pulse)", "Giratina Origin (Shadow Ball)", "Tyranitar (Brutal Swing)", "Gengar (Shadow Ball)"],
    budgetCounters: ["Chandelure (Shadow Ball)", "Weavile (Foul Play)", "Houndoom (Foul Play)", "Gholdengo (Shadow Ball)", "Scizor (X-Scissor)"],
    minCp: 1752,
    maxCp: 1834,
    minBoostedCp: 2190,
    maxBoostedCp: 2293,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "larvitar": {
    bossName: "Larvitar",
    weaknesses: ["Water (2x)", "Grass (2x)", "Fighting", "Ground", "Steel", "Ice"],
    megaCounters: ["Primal Kyogre", "Mega Swampert", "Mega Sceptile"],
    advancedCounters: ["Kyogre (Origin Pulse)", "Kartana (Razor Leaf)", "Zarude (Vine Whip)", "Shadow Swampert"],
    budgetCounters: ["Swampert (Hydro Cannon)", "Roserade (Grass Knot)", "Gyarados (Hydro Pump)", "Excadrill (Drill Run)"],
    minCp: 594,
    maxCp: 640,
    minBoostedCp: 742,
    maxBoostedCp: 800,
    weatherBoosts: ["Slunečno (Sunny)", "Částečně oblačno (Partly Cloudy)"]
  },
  "cranidos": {
    bossName: "Cranidos",
    weaknesses: ["Water", "Grass", "Fighting", "Ground", "Steel"],
    megaCounters: ["Primal Kyogre", "Mega Swampert", "Mega Lucario"],
    advancedCounters: ["Kyogre (Origin Pulse)", "Kartana (Razor Leaf)", "Terrakion (Sacred Sword)", "Metagross (Meteor Mash)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Swampert (Hydro Cannon)", "Excadrill (Drill Run)", "Roserade (Grass Knot)"],
    minCp: 981,
    maxCp: 1040,
    minBoostedCp: 1227,
    maxBoostedCp: 1300,
    weatherBoosts: ["Částečně oblačno (Partly Cloudy)"]
  },
  "shieldon": {
    bossName: "Shieldon",
    weaknesses: ["Fighting (2x)", "Ground (2x)", "Water"],
    megaCounters: ["Mega Lucario", "Primal Groudon", "Primal Kyogre"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Lucario (Aura Sphere)", "Groudon (Precipice Blades)", "Kyogre (Origin Pulse)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Conkeldurr (Dynamic Punch)", "Excadrill (Earthquake)", "Swampert (Hydro Cannon)"],
    minCp: 462,
    maxCp: 508,
    minBoostedCp: 577,
    maxBoostedCp: 635,
    weatherBoosts: ["Částečně oblačno (Partly Cloudy)", "Sněžení (Snow)"]
  },
  "sinistea": {
    bossName: "Sinistea",
    weaknesses: ["Ghost", "Dark"],
    megaCounters: ["Mega Tyranitar", "Mega Gengar", "Mega Houndoom"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Darkrai (Dark Pulse)", "Giratina Origin (Shadow Ball)", "Chandelure (Shadow Ball)"],
    budgetCounters: ["Tyranitar (Crunch)", "Weavile (Foul Play)", "Houndoom (Foul Play)", "Gengar (Shadow Ball)"],
    minCp: 489,
    maxCp: 534,
    minBoostedCp: 611,
    maxBoostedCp: 668,
    weatherBoosts: ["Mlha (Fog)"]
  },
  "hisuian samurott": {
    bossName: "Hisuian Samurott",
    weaknesses: ["Electric", "Grass", "Fighting", "Bug", "Fairy"],
    megaCounters: ["Mega Manectric", "Mega Sceptile", "Mega Lucario", "Mega Rayquaza"],
    advancedCounters: ["Kartana (Razor Leaf)", "Terrakion (Sacred Sword)", "Xurkitree (Discharge)", "Lucario (Aura Sphere)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Electivire (Wild Charge)", "Roserade (Grass Knot)", "Tapu Koko (Thunderbolt)"],
    minCp: 1530,
    maxCp: 1613,
    minBoostedCp: 1913,
    maxBoostedCp: 2017,
    weatherBoosts: ["Deštivo (Rainy)", "Mlha (Fog)"]
  },
  "excadrill": {
    bossName: "Excadrill",
    weaknesses: ["Fire", "Water", "Fighting", "Ground"],
    megaCounters: ["Mega Blaziken", "Primal Kyogre", "Primal Groudon", "Mega Lucario"],
    advancedCounters: ["Reshiram (Fusion Flare)", "Kyogre (Origin Pulse)", "Groudon (Precipice Blades)", "Terrakion (Sacred Sword)"],
    budgetCounters: ["Chandelure (Overheat)", "Swampert (Hydro Cannon)", "Machamp (Dynamic Punch)", "Charizard (Blast Burn)"],
    minCp: 1785,
    maxCp: 1867,
    minBoostedCp: 2231,
    maxBoostedCp: 2334,
    weatherBoosts: ["Slunečno (Sunny)", "Sněžení (Snow)"]
  },
  "drampa": {
    bossName: "Drampa",
    weaknesses: ["Fighting", "Ice", "Dragon", "Fairy"],
    megaCounters: ["Mega Lucario", "Mega Gardevoir", "Mega Rayquaza", "Mega Glalie"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Rayquaza (Outrage)", "Palkia Origin (Spacial Rend)", "Lucario (Aura Sphere)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Dragonite (Outrage)", "Gardevoir (Dazzling Gleam)", "Mamoswine (Avalanche)"],
    minCp: 1642,
    maxCp: 1722,
    minBoostedCp: 2053,
    maxBoostedCp: 2153,
    weatherBoosts: ["Větrno (Windy)", "Částečně oblačno (Partly Cloudy)"]
  },
  "solgaleo": {
    bossName: "Solgaleo",
    weaknesses: ["Fire", "Ground", "Ghost", "Dark"],
    megaCounters: ["Mega Blaziken", "Mega Charizard Y", "Mega Tyranitar", "Mega Gengar"],
    advancedCounters: ["Reshiram (Fusion Flare)", "Hydreigon (Brutal Swing)", "Groudon (Precipice Blades)", "Darkrai (Dark Pulse)", "Shadow Chandelure"],
    budgetCounters: ["Charizard (Blast Burn)", "Tyranitar (Crunch)", "Excadrill (Earthquake)", "Chandelure (Shadow Ball)", "Darmanitan (Overheat)"],
    minCp: 2217,
    maxCp: 2307,
    minBoostedCp: 2771,
    maxBoostedCp: 2884,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  "lunala": {
    bossName: "Lunala",
    weaknesses: ["Ghost (2x)", "Dark (2x)"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Houndoom"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Tyranitar (Brutal Swing)", "Giratina Origin (Shadow Ball)", "Darkrai (Dark Pulse)"],
    budgetCounters: ["Chandelure (Shadow Ball)", "Weavile (Foul Play)", "Honchkrow (Dark Pulse)", "Gengar (Shadow Ball)"],
    minCp: 2217,
    maxCp: 2307,
    minBoostedCp: 2771,
    maxBoostedCp: 2884,
    weatherBoosts: ["Mlha (Fog)", "Větrno (Windy)"]
  },
  "mega aggron": {
    bossName: "Mega Aggron",
    weaknesses: ["Fighting", "Ground", "Fire"],
    megaCounters: ["Mega Blaziken", "Primal Groudon", "Mega Charizard Y", "Mega Heracross"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Reshiram (Fusion Flare)", "Groudon (Precipice Blades)", "Lucario (Aura Sphere)", "Shadow Excadrill"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Conkeldurr (Dynamic Punch)", "Excadrill (Earthquake)", "Chandelure (Overheat)", "Darmanitan (Overheat)"],
    minCp: 1636,
    maxCp: 1714,
    minBoostedCp: 2045,
    maxBoostedCp: 2143,
    weatherBoosts: ["Sněžení (Snow)"]
  },
  "aggron": {
    bossName: "Aggron",
    weaknesses: ["Fighting (2x)", "Ground (2x)", "Water"],
    megaCounters: ["Mega Lucario", "Primal Groudon", "Primal Kyogre", "Mega Heracross"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Lucario (Aura Sphere)", "Groudon (Precipice Blades)", "Kyogre (Origin Pulse)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Conkeldurr (Dynamic Punch)", "Excadrill (Earthquake)", "Rhyperior (High Horsepower)"],
    minCp: 1636,
    maxCp: 1714,
    minBoostedCp: 2045,
    maxBoostedCp: 2143,
    weatherBoosts: ["Částečně oblačno (Partly Cloudy)", "Sněžení (Snow)"]
  },
  // Necrozma forms
  "necrozma": {
    bossName: "Necrozma",
    weaknesses: ["Ghost", "Dark", "Bug"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Banette"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Darkrai (Dark Pulse)", "Giratina Origin (Shadow Ball)", "Gengar (Shadow Ball)"],
    budgetCounters: ["Chandelure (Shadow Ball)", "Tyranitar (Crunch)", "Houndoom (Foul Play)", "Weavile (Foul Play)"],
    minCp: 2009,
    maxCp: 2104,
    minBoostedCp: 2511,
    maxBoostedCp: 2630,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "necrozma (dusk mane)": {
    bossName: "Necrozma (Dusk Mane)",
    weaknesses: ["Fire", "Ground", "Ghost", "Dark"],
    megaCounters: ["Mega Blaziken", "Mega Charizard Y", "Mega Houndoom", "Primal Groudon"],
    advancedCounters: ["Reshiram (Overheat)", "Chandelure (Overheat)", "Groudon (Precipice Blades)", "Darkrai (Dark Pulse)", "Shadow Chandelure"],
    budgetCounters: ["Charizard (Blast Burn)", "Flareon (Overheat)", "Excadrill (Earthquake)", "Darmanitan (Overheat)", "Tyranitar (Crunch)"],
    minCp: 2009,
    maxCp: 2104,
    minBoostedCp: 2511,
    maxBoostedCp: 2630,
    weatherBoosts: ["Větrno (Windy)", "Slunečno (Sunny)"]
  },
  "necrozma (dawn wings)": {
    bossName: "Necrozma (Dawn Wings)",
    weaknesses: ["Ghost (2x)", "Dark (2x)"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Houndoom"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Tyranitar (Brutal Swing)", "Giratina Origin (Shadow Ball)", "Darkrai (Dark Pulse)"],
    budgetCounters: ["Chandelure (Shadow Ball)", "Weavile (Foul Play)", "Honchkrow (Dark Pulse)", "Houndoom (Foul Play)"],
    minCp: 2009,
    maxCp: 2104,
    minBoostedCp: 2511,
    maxBoostedCp: 2630,
    weatherBoosts: ["Větrno (Windy)", "Mlha (Fog)"]
  },
  // Kanto Legendaries
  "mewtwo": {
    bossName: "Mewtwo",
    weaknesses: ["Bug", "Ghost", "Dark"],
    megaCounters: ["Mega Gengar", "Mega Tyranitar", "Mega Houndoom"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Giratina Origin (Shadow Ball)", "Darkrai (Dark Pulse)", "Chandelure (Shadow Ball)"],
    budgetCounters: ["Tyranitar (Crunch)", "Weavile (Foul Play)", "Gengar (Shadow Ball)", "Houndoom (Foul Play)"],
    minCp: 2294,
    maxCp: 2387,
    minBoostedCp: 2868,
    maxBoostedCp: 2984,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "articuno": {
    bossName: "Articuno",
    weaknesses: ["Rock (2x)", "Fire", "Electric", "Steel"],
    megaCounters: ["Mega Diancie", "Mega Aerodactyl", "Mega Tyranitar"],
    advancedCounters: ["Rhyperior (Rock Wrecker)", "Rampardos (Rock Slide)", "Terrakion (Rock Slide)", "Tyrantrum (Meteor Beam)"],
    budgetCounters: ["Tyranitar (Stone Edge)", "Gigalith (Meteor Beam)", "Aerodactyl (Rock Slide)", "Aggron (Meteor Beam)"],
    minCp: 1665,
    maxCp: 1743,
    minBoostedCp: 2081,
    maxBoostedCp: 2179,
    weatherBoosts: ["Sněžení (Snow)", "Větrno (Windy)"]
  },
  "zapdos": {
    bossName: "Zapdos",
    weaknesses: ["Ice", "Rock"],
    megaCounters: ["Mega Diancie", "Mega Tyranitar", "Mega Glalie"],
    advancedCounters: ["Rhyperior (Rock Wrecker)", "Rampardos (Rock Slide)", "Mamoswine (Avalanche)", "Terrakion (Rock Slide)"],
    budgetCounters: ["Glaceon (Avalanche)", "Tyranitar (Stone Edge)", "Gigalith (Meteor Beam)", "Weavile (Avalanche)"],
    minCp: 1930,
    maxCp: 2015,
    minBoostedCp: 2413,
    maxBoostedCp: 2519,
    weatherBoosts: ["Deštivo (Rainy)", "Větrno (Windy)"]
  },
  "moltres": {
    bossName: "Moltres",
    weaknesses: ["Rock (2x)", "Water", "Electric"],
    megaCounters: ["Mega Diancie", "Mega Aerodactyl", "Mega Tyranitar"],
    advancedCounters: ["Rhyperior (Rock Wrecker)", "Rampardos (Rock Slide)", "Terrakion (Rock Slide)", "Tyrantrum (Meteor Beam)"],
    budgetCounters: ["Tyranitar (Stone Edge)", "Gigalith (Meteor Beam)", "Aerodactyl (Rock Slide)", "Omastar (Rock Slide)"],
    minCp: 1896,
    maxCp: 1980,
    minBoostedCp: 2370,
    maxBoostedCp: 2475,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  // Johto Legendaries
  "lugia": {
    bossName: "Lugia",
    weaknesses: ["Rock", "Ice", "Ghost", "Electric", "Dark"],
    megaCounters: ["Mega Tyranitar", "Mega Gengar", "Mega Manectric"],
    advancedCounters: ["Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Hydreigon (Brutal Swing)", "Gholdengo (Shadow Ball)"],
    budgetCounters: ["Tyranitar (Crunch)", "Electivire (Wild Charge)", "Glaceon (Avalanche)", "Chandelure (Shadow Ball)"],
    minCp: 2028,
    maxCp: 2115,
    minBoostedCp: 2535,
    maxBoostedCp: 2645,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "ho-oh": {
    bossName: "Ho-Oh",
    weaknesses: ["Rock (2x)", "Water", "Electric"],
    megaCounters: ["Mega Diancie", "Mega Aerodactyl", "Mega Tyranitar"],
    advancedCounters: ["Rhyperior (Rock Wrecker)", "Rampardos (Rock Slide)", "Terrakion (Rock Slide)", "Tyrantrum (Meteor Beam)"],
    budgetCounters: ["Tyranitar (Stone Edge)", "Gigalith (Meteor Beam)", "Aerodactyl (Rock Slide)", "Kyogre (Surf)"],
    minCp: 2130,
    maxCp: 2207,
    minBoostedCp: 2663,
    maxBoostedCp: 2759,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  // Hoenn Weather Trio & Eon Duo
  "kyogre": {
    bossName: "Kyogre / Primal Kyogre",
    weaknesses: ["Grass", "Electric"],
    megaCounters: ["Mega Sceptile", "Mega Venusaur", "Mega Manectric"],
    advancedCounters: ["Kartana (Leaf Blade)", "Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Zarude (Power Whip)"],
    budgetCounters: ["Sceptile (Frenzy Plant)", "Venusaur (Frenzy Plant)", "Electivire (Wild Charge)", "Magnezone (Wild Charge)"],
    minCp: 2260,
    maxCp: 2351,
    minBoostedCp: 2825,
    maxBoostedCp: 2939,
    weatherBoosts: ["Deštivo (Rainy)"]
  },
  "groudon": {
    bossName: "Groudon",
    weaknesses: ["Water", "Grass", "Ice"],
    megaCounters: ["Primal Kyogre", "Mega Swampert", "Mega Sceptile", "Mega Blastoise"],
    advancedCounters: ["White Kyurem (Ice Burn)", "Kyogre (Origin Pulse)", "Shadow Mamoswine (Avalanche)", "Baxcalibur (Avalanche)", "Kartana (Razor Leaf)", "Black Kyurem (Freeze Shock)"],
    budgetCounters: ["Swampert (Hydro Cannon)", "Gyarados (Hydro Pump)", "Glaceon (Avalanche)", "Mamoswine (Avalanche)"],
    minCp: 2260,
    maxCp: 2351,
    minBoostedCp: 2825,
    maxBoostedCp: 2939,
    weatherBoosts: ["Slunečno (Sunny)"]
  },
  "rayquaza": {
    bossName: "Rayquaza",
    weaknesses: ["Ice (2x)", "Dragon", "Rock", "Fairy"],
    megaCounters: ["Mega Glalie", "Mega Gardevoir", "Mega Abomasnow"],
    advancedCounters: ["White Kyurem (Ice Burn)", "Mamoswine (Avalanche)", "Baxcalibur (Avalanche)", "Galarian Darmanitan (Avalanche)", "Black Kyurem (Freeze Shock)", "Kyurem (Glaciate)"],
    budgetCounters: ["Glaceon (Avalanche)", "Weavile (Avalanche)", "Dragonite (Outrage)", "Sylveon (Dazzling Gleam)"],
    minCp: 2102,
    maxCp: 2191,
    minBoostedCp: 2627,
    maxBoostedCp: 2739,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "latias": {
    bossName: "Latias",
    weaknesses: ["Dragon", "Ice", "Bug", "Ghost", "Dark", "Fairy"],
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Mega Gardevoir", "Mega Tyranitar"],
    advancedCounters: ["Rayquaza (Outrage)", "Salamence (Outrage)", "Hydreigon (Brutal Swing)", "Dialga (Draco Meteor)"],
    budgetCounters: ["Dragonite (Outrage)", "Garchomp (Outrage)", "Glaceon (Avalanche)", "Gardevoir (Dazzling Gleam)"],
    minCp: 1921,
    maxCp: 2006,
    minBoostedCp: 2402,
    maxBoostedCp: 2507,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "latios": {
    bossName: "Latios",
    weaknesses: ["Dragon", "Ice", "Bug", "Ghost", "Dark", "Fairy"],
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Mega Gengar", "Mega Tyranitar"],
    advancedCounters: ["Rayquaza (Outrage)", "Hydreigon (Brutal Swing)", "Giratina Origin (Shadow Ball)", "Salamence (Outrage)"],
    budgetCounters: ["Dragonite (Outrage)", "Garchomp (Outrage)", "Glaceon (Avalanche)", "Chandelure (Shadow Ball)"],
    minCp: 2096,
    maxCp: 2178,
    minBoostedCp: 2620,
    maxBoostedCp: 2723,
    weatherBoosts: ["Větrno (Windy)"]
  },
  // Sinnoh Weather/Creation Trio
  "dialga": {
    bossName: "Dialga (regular & Shadow)",
    weaknesses: ["Fighting", "Ground"],
    megaCounters: ["Mega Lucario", "Mega Blaziken", "Mega Lopunny"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Lucario (Aura Sphere)", "Conkeldurr (Dynamic Punch)", "Groudon (Precipice Blades)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Hariyama (Dynamic Punch)", "Excadrill (Drill Run)", "Breloom (Dynamic Punch)"],
    minCp: 2045,
    maxCp: 2307,
    minBoostedCp: 2682,
    maxBoostedCp: 2884,
    weatherBoosts: ["Sněžení (Snow)", "Větrno (Windy)"]
  },
  "palkia": {
    bossName: "Palkia (regular & Origin)",
    weaknesses: ["Dragon", "Fairy"],
    megaCounters: ["Mega Rayquaza", "Mega Gardevoir", "Mega Garchomp"],
    advancedCounters: ["Rayquaza (Outrage)", "Palkia Origin (Spacial Rend)", "Dialga Origin (Roar of Time)", "Haxorus (Breaking Swipe)"],
    budgetCounters: ["Dragonite (Outrage)", "Gardevoir (Dazzling Gleam)", "Garchomp (Outrage)", "Sylveon (Dazzling Gleam)"],
    minCp: 2190,
    maxCp: 2280,
    minBoostedCp: 2737,
    maxBoostedCp: 2850,
    weatherBoosts: ["Větrno (Windy)", "Deštivo (Rainy)"]
  },
  "giratina": {
    bossName: "Giratina (Altered & Origin)",
    weaknesses: ["Ghost", "Dark", "Dragon", "Ice", "Fairy"],
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Mega Gengar", "Mega Tyranitar"],
    advancedCounters: ["Hydreigon (Brutal Swing)", "Rayquaza (Outrage)", "Giratina Origin (Shadow Ball)", "Darkrai (Dark Pulse)"],
    budgetCounters: ["Dragonite (Outrage)", "Garchomp (Outrage)", "Tyranitar (Crunch)", "Chandelure (Shadow Ball)"],
    minCp: 1848,
    maxCp: 2105,
    minBoostedCp: 2310,
    maxBoostedCp: 2631,
    weatherBoosts: ["Větrno (Windy)", "Mlha (Fog)"]
  },
  // Unova Tao Trio
  "reshiram": {
    bossName: "Reshiram",
    weaknesses: ["Dragon", "Ground", "Rock"],
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Mega Diancie"],
    advancedCounters: ["Groudon (Precipice Blades)", "Palkia Origin (Spacial Rend)", "Rayquaza (Outrage)", "Rhyperior (Rock Wrecker)"],
    budgetCounters: ["Dragonite (Outrage)", "Mamoswine (High Horsepower)", "Rampardos (Rock Slide)", "Excadrill (Drill Run)"],
    minCp: 2217,
    maxCp: 2307,
    minBoostedCp: 2771,
    maxBoostedCp: 2884,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  "zekrom": {
    bossName: "Zekrom",
    weaknesses: ["Dragon", "Ground", "Ice", "Fairy"],
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Mega Gardevoir"],
    advancedCounters: ["Rayquaza (Outrage)", "Garchomp (Outrage)", "Groudon (Precipice Blades)", "Palkia Origin (Spacial Rend)"],
    budgetCounters: ["Dragonite (Outrage)", "Mamoswine (Avalanche)", "Gardevoir (Dazzling Gleam)", "Excadrill (Drill Run)"],
    minCp: 2217,
    maxCp: 2307,
    minBoostedCp: 2771,
    maxBoostedCp: 2884,
    weatherBoosts: ["Větrno (Windy)", "Deštivo (Rainy)"]
  },
  "kyurem": {
    bossName: "Kyurem",
    weaknesses: ["Fighting", "Rock", "Steel", "Dragon", "Fairy"],
    megaCounters: ["Mega Lucario", "Mega Diancie", "Mega Rayquaza"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Metagross (Meteor Mash)", "Lucario (Aura Sphere)", "Shadow Metagross"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Conkeldurr (Dynamic Punch)", "Excadrill (Iron Head)", "Rampardos (Rock Slide)"],
    minCp: 1957,
    maxCp: 2042,
    minBoostedCp: 2446,
    maxBoostedCp: 2553,
    weatherBoosts: ["Slunečno (Sunny)", "Sněžení (Snow)"]
  },
  // Kalos Aura Trio
  "xerneas": {
    bossName: "Xerneas",
    weaknesses: ["Poison", "Steel"],
    megaCounters: ["Mega Gengar", "Mega Beedrill"],
    advancedCounters: ["Metagross (Meteor Mash)", "Nihilego (Sludge Bomb)", "Shadow Metagross", "Shadow Excadrill"],
    budgetCounters: ["Excadrill (Iron Head)", "Gengar (Sludge Bomb)", "Roserade (Sludge Bomb)", "Melmetal (Double Iron Bash)"],
    minCp: 2073,
    maxCp: 2160,
    minBoostedCp: 2591,
    maxBoostedCp: 2701,
    weatherBoosts: ["Zataženo (Cloudy)"]
  },
  "yveltal": {
    bossName: "Yveltal",
    weaknesses: ["Electric", "Ice", "Rock", "Fairy"],
    megaCounters: ["Mega Diancie", "Mega Manectric", "Mega Gardevoir"],
    advancedCounters: ["Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Rhyperior (Rock Wrecker)", "Mamoswine (Avalanche)"],
    budgetCounters: ["Electivire (Wild Charge)", "Glaceon (Avalanche)", "Tyranitar (Stone Edge)", "Sylveon (Dazzling Gleam)"],
    minCp: 2073,
    maxCp: 2160,
    minBoostedCp: 2591,
    maxBoostedCp: 2701,
    weatherBoosts: ["Větrno (Windy)", "Mlha (Fog)"]
  },
  // Ultra Beasts
  "celesteela": {
    bossName: "Celesteela",
    weaknesses: ["Fire", "Electric"],
    megaCounters: ["Mega Charizard Y", "Mega Blaziken", "Mega Manectric"],
    advancedCounters: ["Reshiram (Fusion Flare)", "Zekrom (Fusion Bolt)", "Xurkitree (Discharge)", "Raikou (Wild Charge)"],
    budgetCounters: ["Chandelure (Overheat)", "Charizard (Blast Burn)", "Electivire (Wild Charge)", "Magnezone (Wild Charge)"],
    minCp: 1694,
    maxCp: 1772,
    minBoostedCp: 2117,
    maxBoostedCp: 2216,
    weatherBoosts: ["Sněžení (Snow)", "Větrno (Windy)"]
  },
  "kartana": {
    bossName: "Kartana",
    weaknesses: ["Fire (2x)", "Fighting"],
    megaCounters: ["Mega Blaziken", "Mega Charizard Y", "Mega Houndoom"],
    advancedCounters: ["Reshiram (Overheat)", "Chandelure (Overheat)", "Darmanitan (Overheat)", "Heatran (Magma Storm)"],
    budgetCounters: ["Charizard (Blast Burn)", "Flareon (Overheat)", "Blaziken (Blast Burn)", "Entei (Overheat)"],
    minCp: 2010,
    maxCp: 2101,
    minBoostedCp: 2512,
    maxBoostedCp: 2626,
    weatherBoosts: ["Slunečno (Sunny)", "Sněžení (Snow)"]
  },
  "xurkitree": {
    bossName: "Xurkitree",
    weaknesses: ["Ground"],
    megaCounters: ["Primal Groudon", "Mega Garchomp"],
    advancedCounters: ["Groudon (Precipice Blades)", "Shadow Mamoswine", "Landorus Therian (Sandsear Storm)", "Garchomp (Earth Power)"],
    budgetCounters: ["Excadrill (Drill Run)", "Rhyperior (Earthquake)", "Mamoswine (High Horsepower)", "Krookodile (Earthquake)"],
    minCp: 2163,
    maxCp: 2249,
    minBoostedCp: 2704,
    maxBoostedCp: 2812,
    weatherBoosts: ["Deštivo (Rainy)"]
  },
  "nihilego": {
    bossName: "Nihilego",
    weaknesses: ["Ground (2x)", "Water", "Psychic", "Steel"],
    megaCounters: ["Primal Groudon", "Mega Garchomp", "Mega Alakazam"],
    advancedCounters: ["Groudon (Precipice Blades)", "Mewtwo (Psystrike)", "Shadow Mamoswine", "Excadrill (Drill Run)"],
    budgetCounters: ["Rhyperior (Earthquake)", "Mamoswine (High Horsepower)", "Espeon (Psychic)", "Alakazam (Psychic)"],
    minCp: 2165,
    maxCp: 2256,
    minBoostedCp: 2707,
    maxBoostedCp: 2821,
    weatherBoosts: ["Zataženo (Cloudy)", "Slunečno (Sunny)"]
  },
  "guzzlord": {
    bossName: "Guzzlord",
    weaknesses: ["Fairy (2x)", "Fighting", "Bug", "Ice", "Dragon"],
    megaCounters: ["Mega Gardevoir", "Mega Alakazam"],
    advancedCounters: ["Gardevoir (Dazzling Gleam)", "Shadow Gardevoir", "Granbull (Play Rough)", "Xerneas (Geomancy)"],
    budgetCounters: ["Sylveon (Dazzling Gleam)", "Togekiss (Dazzling Gleam)", "Clefable (Dazzling Gleam)", "Primarina (Moonblast)"],
    minCp: 1565,
    maxCp: 1650,
    minBoostedCp: 1956,
    maxBoostedCp: 2062,
    weatherBoosts: ["Mlha (Fog)", "Zataženo (Cloudy)"]
  },
  // Key Megas / Primals
  "mega charizard y": {
    bossName: "Mega Charizard Y",
    weaknesses: ["Rock (2x)", "Water", "Electric"],
    megaCounters: ["Mega Diancie", "Mega Aerodactyl", "Mega Tyranitar"],
    advancedCounters: ["Rhyperior (Rock Wrecker)", "Rampardos (Rock Slide)", "Terrakion (Rock Slide)", "Tyrantrum (Meteor Beam)"],
    budgetCounters: ["Tyranitar (Stone Edge)", "Gigalith (Meteor Beam)", "Aerodactyl (Rock Slide)", "Kyogre (Surf)"],
    minCp: 1578,
    maxCp: 1655,
    minBoostedCp: 1972,
    maxBoostedCp: 2069,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  "mega charizard x": {
    bossName: "Mega Charizard X",
    weaknesses: ["Dragon", "Ground", "Rock"],
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Mega Diancie"],
    advancedCounters: ["Rayquaza (Outrage)", "Groudon (Precipice Blades)", "Palkia Origin (Spacial Rend)", "Rhyperior (Rock Wrecker)"],
    budgetCounters: ["Dragonite (Outrage)", "Garchomp (Outrage)", "Tyranitar (Stone Edge)", "Excadrill (Drill Run)"],
    minCp: 1578,
    maxCp: 1655,
    minBoostedCp: 1972,
    maxBoostedCp: 2069,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  "mega swampert": {
    bossName: "Mega Swampert",
    weaknesses: ["Grass (2x)"],
    megaCounters: ["Mega Sceptile", "Mega Venusaur"],
    advancedCounters: ["Kartana (Leaf Blade)", "Zarude (Power Whip)", "Shadow Tangrowth", "Shadow Venusaur"],
    budgetCounters: ["Sceptile (Frenzy Plant)", "Venusaur (Frenzy Plant)", "Tangrowth (Power Whip)", "Roserade (Grass Knot)"],
    minCp: 1697,
    maxCp: 1777,
    minBoostedCp: 2121,
    maxBoostedCp: 2221,
    weatherBoosts: ["Deštivo (Rainy)", "Slunečno (Sunny)"]
  },
  "mega sceptile": {
    bossName: "Mega Sceptile",
    weaknesses: ["Ice (2x)", "Dragon", "Fairy", "Flying", "Poison", "Bug"],
    megaCounters: ["Mega Glalie", "Mega Gardevoir", "Mega Rayquaza"],
    advancedCounters: ["Mamoswine (Avalanche)", "Baxcalibur (Avalanche)", "Rayquaza (Outrage)", "Shadow Mamoswine"],
    budgetCounters: ["Glaceon (Avalanche)", "Weavile (Avalanche)", "Dragonite (Outrage)", "Sylveon (Dazzling Gleam)"],
    minCp: 1517,
    maxCp: 1593,
    minBoostedCp: 1897,
    maxBoostedCp: 1992,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  "mega blaziken": {
    bossName: "Mega Blaziken",
    weaknesses: ["Flying", "Ground", "Water", "Psychic"],
    megaCounters: ["Mega Rayquaza", "Primal Kyogre", "Mega Alakazam"],
    advancedCounters: ["Mewtwo (Psystrike)", "Kyogre (Origin Pulse)", "Groudon (Precipice Blades)", "Rayquaza (Dragon Ascent)"],
    budgetCounters: ["Swampert (Hydro Cannon)", "Espeon (Psychic)", "Alakazam (Psychic)", "Excadrill (Drill Run)"],
    minCp: 1548,
    maxCp: 1625,
    minBoostedCp: 1935,
    maxBoostedCp: 2031,
    weatherBoosts: ["Slunečno (Sunny)", "Zataženo (Cloudy)"]
  },
  "mega gardevoir": {
    bossName: "Mega Gardevoir",
    weaknesses: ["Poison", "Ghost", "Steel"],
    megaCounters: ["Mega Gengar", "Mega Banette", "Mega Scizor"],
    advancedCounters: ["Metagross (Meteor Mash)", "Nihilego (Sludge Bomb)", "Gholdengo (Shadow Ball)", "Shadow Metagross"],
    budgetCounters: ["Excadrill (Iron Head)", "Chandelure (Shadow Ball)", "Gengar (Shadow Ball)", "Roserade (Sludge Bomb)"],
    minCp: 1924,
    maxCp: 2012,
    minBoostedCp: 2405,
    maxBoostedCp: 2515,
    weatherBoosts: ["Zataženo (Cloudy)", "Větrno (Windy)"]
  },
  "mega gengar": {
    bossName: "Mega Gengar",
    weaknesses: ["Ghost", "Dark", "Ground", "Psychic"],
    megaCounters: ["Mega Tyranitar", "Primal Groudon", "Mega Alakazam"],
    advancedCounters: ["Mewtwo (Psystrike)", "Groudon (Precipice Blades)", "Hydreigon (Brutal Swing)", "Shadow Mewtwo"],
    budgetCounters: ["Tyranitar (Crunch)", "Excadrill (Drill Run)", "Espeon (Psychic)", "Chandelure (Shadow Ball)"],
    minCp: 1554,
    maxCp: 1629,
    minBoostedCp: 1942,
    maxBoostedCp: 2037,
    weatherBoosts: ["Mlha (Fog)", "Zataženo (Cloudy)"]
  },
  "mega garchomp": {
    bossName: "Mega Garchomp",
    weaknesses: ["Ice (2x)", "Dragon", "Fairy"],
    megaCounters: ["Mega Glalie", "Mega Gardevoir", "Mega Rayquaza"],
    advancedCounters: ["Mamoswine (Avalanche)", "Baxcalibur (Avalanche)", "Rayquaza (Outrage)", "Kyurem (Glaciate)"],
    budgetCounters: ["Glaceon (Avalanche)", "Weavile (Avalanche)", "Dragonite (Outrage)", "Sylveon (Dazzling Gleam)"],
    minCp: 2174,
    maxCp: 2264,
    minBoostedCp: 2718,
    maxBoostedCp: 2830,
    weatherBoosts: ["Slunečno (Sunny)", "Větrno (Windy)"]
  },
  "mega tyranitar": {
    bossName: "Mega Tyranitar",
    weaknesses: ["Fighting (2x)", "Water", "Grass", "Ground", "Bug", "Steel", "Fairy"],
    megaCounters: ["Mega Blaziken", "Mega Lopunny"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Keldeo (Sacred Sword)", "Lucario (Aura Sphere)", "Conkeldurr (Dynamic Punch)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Hariyama (Dynamic Punch)", "Breloom (Dynamic Punch)", "Sirfetch'd (Close Combat)"],
    minCp: 2114,
    maxCp: 2199,
    minBoostedCp: 2643,
    maxBoostedCp: 2749,
    weatherBoosts: ["Mlha (Fog)", "Částečně zataženo (Partly Cloudy)"]
  },
  "mega lucario": {
    bossName: "Mega Lucario",
    weaknesses: ["Fighting", "Ground", "Fire"],
    megaCounters: ["Mega Blaziken", "Primal Groudon", "Mega Charizard Y"],
    advancedCounters: ["Terrakion (Sacred Sword)", "Reshiram (Fusion Flare)", "Groudon (Precipice Blades)", "Mewtwo (Psystrike)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Excadrill (Drill Run)", "Chandelure (Overheat)", "Flareon (Overheat)"],
    minCp: 1750,
    maxCp: 1840,
    minBoostedCp: 2187,
    maxBoostedCp: 2300,
    weatherBoosts: ["Zataženo (Cloudy)", "Sněžení (Snow)"]
  },
  "primal kyogre": {
    bossName: "Primal Kyogre",
    weaknesses: ["Grass", "Electric"],
    megaCounters: ["Mega Sceptile", "Mega Venusaur", "Mega Manectric"],
    advancedCounters: ["Kartana (Leaf Blade)", "Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Zarude (Power Whip)"],
    budgetCounters: ["Sceptile (Frenzy Plant)", "Venusaur (Frenzy Plant)", "Electivire (Wild Charge)", "Magnezone (Wild Charge)"],
    minCp: 2260,
    maxCp: 2351,
    minBoostedCp: 2825,
    maxBoostedCp: 2939,
    weatherBoosts: ["Deštivo (Rainy)"]
  },
  "primal groudon": {
    bossName: "Primal Groudon",
    weaknesses: ["Water (2x)", "Ground"],
    megaCounters: ["Primal Kyogre", "Mega Swampert", "Mega Blastoise"],
    advancedCounters: ["Kyogre (Origin Pulse)", "Shadow Swampert", "Shadow Feraligatr", "Shadow Gyarados"],
    budgetCounters: ["Swampert (Hydro Cannon)", "Gyarados (Hydro Pump)", "Feraligatr (Hydro Cannon)", "Samurott (Hydro Cannon)"],
    minCp: 2260,
    maxCp: 2351,
    minBoostedCp: 2825,
    maxBoostedCp: 2939,
    weatherBoosts: ["Slunečno (Sunny)", "Mlha (Fog)"]
  },
  "mega pidgeot": {
    bossName: "Mega Pidgeot",
    weaknesses: ["Electric", "Ice", "Rock"],
    megaCounters: ["Mega Manectric", "Mega Aerodactyl", "Mega Abomasnow"],
    advancedCounters: ["Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Raikou (Wild Charge)", "Mamoswine (Avalanche)"],
    budgetCounters: ["Electivire (Wild Charge)", "Magnezone (Wild Charge)", "Glaceon (Avalanche)", "Rhyperior (Rock Wrecker)"],
    minCp: 1151,
    maxCp: 1216,
    minBoostedCp: 1439,
    maxBoostedCp: 1521,
    weatherBoosts: ["Částečně zataženo (Partly Cloudy)", "Větrno (Windy)"]
  },
  "mega lopunny": {
    bossName: "Mega Lopunny",
    weaknesses: ["Fighting", "Psychic", "Flying", "Fairy"],
    megaCounters: ["Mega Alakazam", "Mega Gardevoir", "Mega Rayquaza"],
    advancedCounters: ["Mewtwo (Psystrike)", "Terrakion (Sacred Sword)", "Lucario (Aura Sphere)", "Conkeldurr (Dynamic Punch)"],
    budgetCounters: ["Machamp (Dynamic Punch)", "Gardevoir (Psychic)", "Alakazam (Psychic)", "Gallade (Psychic)"],
    minCp: 1112,
    maxCp: 1177,
    minBoostedCp: 1390,
    maxBoostedCp: 1471,
    weatherBoosts: ["Zataženo (Cloudy)", "Částečně zataženo (Partly Cloudy)"]
  },
  "mega rayquaza": {
    bossName: "Mega Rayquaza",
    weaknesses: ["Ice (2x)", "Dragon", "Rock", "Fairy"],
    megaCounters: ["Mega Gardevoir", "Mega Glalie", "Mega Latios"],
    advancedCounters: ["Mamoswine (Avalanche)", "Baxcalibur (Avalanche)", "Galarian Darmanitan (Avalanche)", "Kyurem (Glaciate)"],
    budgetCounters: ["Glaceon (Avalanche)", "Weavile (Avalanche)", "Dragonite (Outrage)", "Sylveon (Dazzling Gleam)"],
    minCp: 2102,
    maxCp: 2191,
    minBoostedCp: 2627,
    maxBoostedCp: 2739,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "mega scizor": {
    bossName: "Mega Scizor",
    weaknesses: ["Fire (2x)"],
    megaCounters: ["Mega Blaziken", "Mega Charizard Y", "Mega Houndoom"],
    advancedCounters: ["Reshiram (Overheat)", "Chandelure (Overheat)", "Heatran (Magma Storm)", "Shadow Entei (Overheat)"],
    budgetCounters: ["Charizard (Blast Burn)", "Flareon (Overheat)", "Blaziken (Blast Burn)", "Arcanine (Flamethrower)"],
    minCp: 1636,
    maxCp: 1714,
    minBoostedCp: 2046,
    maxBoostedCp: 2143,
    weatherBoosts: ["Deštivo (Rainy)", "Sněžení (Snow)"]
  },
  "hisuian braviary": {
    bossName: "Hisuian Braviary",
    weaknesses: ["Rock", "Ice", "Ghost", "Electric", "Dark"],
    megaCounters: ["Mega Tyranitar", "Mega Gengar", "Mega Manectric"],
    advancedCounters: ["Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Hydreigon (Brutal Swing)", "Mamoswine (Avalanche)"],
    budgetCounters: ["Tyranitar (Crunch)", "Electivire (Wild Charge)", "Glaceon (Avalanche)", "Chandelure (Shadow Ball)"],
    minCp: 1531,
    maxCp: 1608,
    minBoostedCp: 1914,
    maxBoostedCp: 2010,
    weatherBoosts: ["Větrno (Windy)"]
  },
  "bombirdier": {
    bossName: "Bombirdier",
    weaknesses: ["Electric", "Ice", "Rock", "Fairy"],
    megaCounters: ["Mega Manectric", "Mega Diancie", "Mega Gardevoir"],
    advancedCounters: ["Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Rampardos (Rock Wrecker)", "Mamoswine (Avalanche)"],
    budgetCounters: ["Electivire (Wild Charge)", "Glaceon (Avalanche)", "Rhyperior (Rock Wrecker)", "Sylveon (Dazzling Gleam)"],
    minCp: 1351,
    maxCp: 1421,
    minBoostedCp: 1688,
    maxBoostedCp: 1777,
    weatherBoosts: ["Větrno (Windy)", "Mlha (Fog)"]
  }
};

export const typeAttackersDb: Record<string, { mega: string[]; advanced: string[]; budget: string[] }> = {
  normal: {
    mega: ["Mega Lopunny"],
    advanced: ["Regigigas (Giga Impact)", "Ursaluna (High Horsepower)", "Shadow Staraptor"],
    budget: ["Ursaring (Hyper Beam)", "Staraptor (Fly)", "Snorlax (Body Slam)"]
  },
  fire: {
    mega: ["Mega Blaziken", "Mega Charizard Y", "Mega Houndoom"],
    advanced: ["Reshiram (Fusion Flare)", "Shadow Chandelure", "Shadow Entei", "Shadow Moltres", "Heatran (Magma Storm)"],
    budget: ["Chandelure (Overheat)", "Charizard (Blast Burn)", "Flareon (Overheat)", "Darmanitan (Overheat)", "Blaziken (Blast Burn)"]
  },
  water: {
    mega: ["Primal Kyogre", "Mega Swampert", "Mega Blastoise"],
    advanced: ["Kyogre (Origin Pulse)", "Shadow Swampert", "Shadow Feraligatr", "Shadow Gyarados", "Greninja (Hydro Cannon)"],
    budget: ["Swampert (Hydro Cannon)", "Gyarados (Hydro Pump)", "Feraligatr (Hydro Cannon)", "Samurott (Hydro Cannon)"]
  },
  electric: {
    mega: ["Mega Manectric", "Mega Ampharos"],
    advanced: ["Xurkitree (Discharge)", "Zekrom (Fusion Bolt)", "Shadow Raikou", "Shadow Electivire", "Therian Thundurus"],
    budget: ["Electivire (Wild Charge)", "Magnezone (Wild Charge)", "Jolteon (Discharge)", "Luxray (Wild Charge)"]
  },
  grass: {
    mega: ["Mega Sceptile", "Mega Venusaur"],
    advanced: ["Kartana (Leaf Blade)", "Shadow Tangrowth", "Shadow Venusaur", "Zarude (Power Whip)", "Shaymin Sky"],
    budget: ["Sceptile (Frenzy Plant)", "Venusaur (Frenzy Plant)", "Tangrowth (Power Whip)", "Roserade (Grass Knot)"]
  },
  ice: {
    mega: ["Mega Abomasnow", "Mega Glalie"],
    advanced: ["Shadow Mamoswine", "Baxcalibur (Avalanche)", "Mamoswine (Avalanche)", "Shadow Weavile"],
    budget: ["Glaceon (Avalanche)", "Weavile (Avalanche)", "Beartic (Ice Punch)", "Aurorus (Weather Ball)"]
  },
  fighting: {
    mega: ["Mega Blaziken", "Mega Lopunny"],
    advanced: ["Terrakion (Sacred Sword)", "Keldeo (Sacred Sword)", "Lucario (Aura Sphere)", "Shadow Machamp", "Shadow Hariyama"],
    budget: ["Machamp (Dynamic Punch)", "Hariyama (Dynamic Punch)", "Conkeldurr (Dynamic Punch)", "Sirfetch'd (Close Combat)"]
  },
  poison: {
    mega: ["Mega Beedrill", "Mega Gengar"],
    advanced: ["Nihilego (Sludge Bomb)", "Shadow Victreebel", "Shadow Skuntank", "Overqwil (Gunk Shot)"],
    budget: ["Roserade (Sludge Bomb)", "Gengar (Sludge Bomb)", "Victreebel (Sludge Bomb)", "Toxicroak (Sludge Bomb)"]
  },
  ground: {
    mega: ["Primal Groudon", "Mega Garchomp"],
    advanced: ["Groudon (Precipice Blades)", "Shadow Mamoswine", "Shadow Garchomp", "Landorus Therian (Sandsear Storm)"],
    budget: ["Excadrill (Drill Run)", "Mamoswine (High Horsepower)", "Rhyperior (Earthquake)", "Krookodile (Earthquake)"]
  },
  flying: {
    mega: ["Mega Rayquaza", "Mega Pidgeot"],
    advanced: ["Rayquaza (Dragon Ascent)", "Shadow Moltres", "Shadow Staraptor", "Yveltal (Oblivion Wing)"],
    budget: ["Staraptor (Fly)", "Honchkrow (Sky Attack)", "Unfezant (Sky Attack)", "Togekiss (Air Slash)"]
  },
  psychic: {
    mega: ["Mega Alakazam", "Mega Latios", "Mega Gardevoir"],
    advanced: ["Mewtwo (Psystrike)", "Shadow Mewtwo", "Shadow Alakazam", "Shadow Metagross"],
    budget: ["Espeon (Psychic)", "Alakazam (Psychic)", "Gardevoir (Psychic)", "Metagross (Psychic)"]
  },
  bug: {
    mega: ["Mega Pinsir", "Mega Scizor"],
    advanced: ["Volcarona (Bug Buzz)", "Pheromosa (Bug Buzz)", "Shadow Scizor", "Vikavolt (X-Scissor)"],
    budget: ["Pinsir (X-Scissor)", "Scizor (X-Scissor)", "Yanmega (Bug Buzz)", "Accelgor (Bug Buzz)"]
  },
  rock: {
    mega: ["Mega Diancie", "Mega Tyranitar", "Mega Aerodactyl"],
    advanced: ["Shadow Tyranitar", "Shadow Rhyperior", "Rhyperior (Rock Wrecker)", "Terrakion (Rock Slide)", "Rampardos (Rock Slide)"],
    budget: ["Tyranitar (Stone Edge)", "Gigalith (Meteor Beam)", "Aerodactyl (Rock Slide)", "Archeops (Ancient Power)"]
  },
  ghost: {
    mega: ["Mega Gengar", "Mega Banette"],
    advanced: ["Giratina Origin (Shadow Ball)", "Shadow Gengar", "Shadow Chandelure", "Gholdengo (Shadow Ball)"],
    budget: ["Chandelure (Shadow Ball)", "Gengar (Shadow Ball)", "Banette (Shadow Ball)", "Drifblim (Shadow Ball)"]
  },
  dragon: {
    mega: ["Mega Rayquaza", "Mega Garchomp", "Mega Salamence", "Mega Latios"],
    advanced: ["Rayquaza (Outrage)", "Palkia Origin (Spacial Rend)", "Dialga Origin (Roar of Time)", "Shadow Salamence", "Shadow Garchomp"],
    budget: ["Dragonite (Outrage)", "Salamence (Outrage)", "Haxorus (Breaking Swipe)", "Garchomp (Outrage)"]
  },
  dark: {
    mega: ["Mega Tyranitar", "Mega Houndoom", "Mega Gyarados"],
    advanced: ["Tyranitar (Brutal Swing)", "Hydreigon (Brutal Swing)", "Shadow Tyranitar", "Darkrai (Dark Pulse)", "Yveltal (Dark Pulse)"],
    budget: ["Houndoom (Foul Play)", "Weavile (Foul Play)", "Honchkrow (Dark Pulse)", "Krookodile (Foul Play)"]
  },
  steel: {
    mega: ["Mega Scizor"],
    advanced: ["Dusk Mane Necrozma (Sunsteel Strike)", "Shadow Metagross", "Metagross (Meteor Mash)", "Shadow Scizor"],
    budget: ["Excadrill (Iron Head)", "Dialga (Iron Head)", "Melmetal (Double Iron Bash)", "Scizor (Iron Head)"]
  },
  fairy: {
    mega: ["Mega Gardevoir"],
    advanced: ["Gardevoir (Dazzling Gleam)", "Shadow Gardevoir", "Shadow Granbull", "Xerneas (Geomancy)"],
    budget: ["Sylveon (Dazzling Gleam)", "Togekiss (Dazzling Gleam)", "Granbull (Play Rough)", "Florges (Moonblast)"]
  }
};

const typeChart: Record<string, Record<string, number>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, fighting: 0.5, poison: 0.5, flying: 0.5, ghost: 0.5, steel: 0.5, grass: 2, psychic: 2, dark: 2, fairy: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 }
};

function parseCpString(cpStr?: string): { min: number; max: number } {
  if (!cpStr) return { min: 0, max: 0 };
  const parts = cpStr.split(/[–-]/).map(p => parseInt(p.replace(/[^\d]/g, ''), 10));
  if (parts.length === 2) {
    return { min: parts[0] || 0, max: parts[1] || 0 };
  }
  if (parts.length === 1) {
    return { min: 0, max: parts[0] || 0 };
  }
  return { min: 0, max: 0 };
}

export function generateDynamicCounters(
  bossName: string, 
  bossTypes: string[], 
  scrapedCpRange?: string, 
  scrapedBoostedCpRange?: string, 
  scrapedWeatherBoosts?: string[]
): RaidCounters {
  const vulnerabilities: { type: string; multiplier: number }[] = [];
  const cleanBossTypes = bossTypes.map(t => t.toLowerCase());

  for (const attackingType of Object.keys(typeChart)) {
    let multiplier = 1.0;
    for (const defenderType of cleanBossTypes) {
      const effect = typeChart[attackingType][defenderType];
      if (effect !== undefined) {
        multiplier *= effect;
      }
    }
    if (multiplier > 1.0) {
      vulnerabilities.push({ type: attackingType, multiplier });
    }
  }

  vulnerabilities.sort((a, b) => b.multiplier - a.multiplier);

  const weaknesses = vulnerabilities.map(v => {
    const capType = v.type.charAt(0).toUpperCase() + v.type.slice(1);
    return v.multiplier > 2.0 ? `${capType} (2x)` : capType;
  });

  const megaCounters: string[] = [];
  const advancedCounters: string[] = [];
  const budgetCounters: string[] = [];

  for (const vuln of vulnerabilities) {
    const attackers = typeAttackersDb[vuln.type];
    if (attackers) {
      attackers.mega.forEach(c => { if (!megaCounters.includes(c)) megaCounters.push(c); });
      attackers.advanced.forEach(c => { if (!advancedCounters.includes(c)) advancedCounters.push(c); });
      attackers.budget.forEach(c => { if (!budgetCounters.includes(c)) budgetCounters.push(c); });
    }
  }

  const regularCp = parseCpString(scrapedCpRange);
  const boostedCp = parseCpString(scrapedBoostedCpRange);

  return {
    bossName,
    weaknesses,
    megaCounters: megaCounters.slice(0, 3),
    advancedCounters: advancedCounters.slice(0, 4),
    budgetCounters: budgetCounters.slice(0, 4),
    minCp: regularCp.min,
    maxCp: regularCp.max,
    minBoostedCp: boostedCp.min,
    maxBoostedCp: boostedCp.max,
    weatherBoosts: scrapedWeatherBoosts || []
  };
}

const BOSS_COUNTERS_DB: Record<string, { bestCounters: string[]; details: string }> = {
  "persian": {
    bestCounters: ["Lucario (Counter/Aura Sphere)", "Terrakion (Double Kick/Sacred Sword)", "Machamp (Counter/Cross Chop)"],
    details: "Persian dává velké rychlé poškození. Bojový typ s rychlým nabíjením charged útoků je nutností pro zničení Giovanniho štítů."
  },
  "rhyperior": {
    bestCounters: ["Kyogre (Waterfall/Surf)", "Kartana (Razor Leaf/Leaf Blade)", "Zarude (Vine Whip/Power Whip)"],
    details: "Rhyperior má dvojitou slabost na travní a vodní útoky. Kartana nebo Kyogre ho zničí během pár sekund."
  },
  "kangaskhan": {
    bestCounters: ["Lucario (Counter/Aura Sphere)", "Terrakion (Double Kick/Sacred Sword)", "Machamp (Counter/Dynamic Punch)"],
    details: "Kangaskhan je čistě normální typ a má slabost pouze na bojové (Fighting) útoky. Lucario s Power-Up Punch ho zničí snadno."
  },
  "nidoking": {
    bestCounters: ["Kyogre (Waterfall/Surf)", "Mamoswine (Powder Snow/Avalanche)", "Mewtwo (Confusion/Psystrike)"],
    details: "Nidoking má slabost vůči vodě, ledu, zemi a psychickým útokům. Mamoswine nebo Kyogre ho vyřadí bez potíží."
  },
  "reshiram": {
    bestCounters: ["Primal Groudon (Mud-Shot/Precipice Blades)", "Mega Garchomp (Dragon Tail/Outrage)", "Rayquaza (Dragon Tail/Outrage)"],
    details: "Reshiram má slabost vůči drakům, zemi a kamenným útokům. Pozor na jeho silné ohnivé útoky."
  },
  "landorus": {
    bestCounters: ["Mamoswine (Powder Snow/Avalanche)", "Glaceon (Frost Breath/Avalanche)", "Kyogre (Waterfall/Surf)"],
    details: "Shadow Landorus je Ground/Flying typ, což znamená dvojitou slabost na led (Ice). Ledový Mamoswine ho zničí extrémně rychle."
  },
  "axew": {
    bestCounters: ["Mamoswine (Powder Snow/Avalanche)", "Togekiss (Charm/Ancient Power)", "Gardevoir (Charm/Dazzling Gleam)"],
    details: "Dračí slabost vůči ledu a vílím pokémonům. Mamoswine nebo vílí Charm ho vyřadí rychle."
  },
  "snorlax": {
    bestCounters: ["Machamp (Counter/Dynamic Punch)", "Lucario (Counter/Aura Sphere)", "Terrakion (Double Kick/Sacred Sword)"],
    details: "Snorlax je velmi tanky. Bojové typy jsou nutností. Pozor na útok Zen Headbutt, který ubližuje bojovým pokémonům."
  },
  "camerupt": {
    bestCounters: ["Kyogre (Waterfall/Surf)", "Swampert (Mud-Shot/Hydro Cannon)", "Gyarados (Waterfall/Hydro Pump)"],
    details: "Camerupt má dvojitou slabost na vodu. Jakýkoliv vodní útok ho vyřadí bleskově."
  },
  "gallade": {
    bestCounters: ["Mewtwo (Confusion/Psystrike)", "Togekiss (Charm/Dazzling Gleam)", "Gengar (Shadow Claw/Shadow Ball)"],
    details: "Psychic/Fighting typ. Má slabost vůči Flying, Ghost a Fairy. Togekiss nebo Gardevoir jsou ideální volbou."
  },
  "tyranitar": {
    bestCounters: ["Machamp (Counter/Dynamic Punch)", "Lucario (Counter/Aura Sphere)", "Terrakion (Double Kick/Sacred Sword)"],
    details: "Má dvojitou slabost na bojové útoky (Fighting). Libovolný bojový pokémon ho zničí extrémně rychle."
  },
  "tyrunt": {
    bestCounters: ["Mamoswine (Powder Snow/Avalanche)", "Metagross (Bullet Punch/Meteor Mash)", "Lucario (Counter/Aura Sphere)"],
    details: "Rock/Dragon typ. Má slabost na bojové, zemní, ledové, ocelové, dračí a vílí útoky. Velmi zranitelný."
  },
  "steelix": {
    bestCounters: ["Reshiram (Fire Fang/Overheat)", "Chandelure (Fire Spin/Overheat)", "Kyogre (Waterfall/Surf)", "Groudon (Precipice Blades)"],
    details: "Velmi vysoká obrana. Má slabost na oheň, vodu, boj a zemi. Ohniví nebo vodní útočníci jsou nejlepší."
  },
  "golurk": {
    bestCounters: ["Kyogre (Waterfall/Surf)", "Mamoswine (Powder Snow/Avalanche)", "Hydreigon (Bite/Brutal Swing)"],
    details: "Ground/Ghost typ. Slabosti: voda, tráva, led, duch, tma. Kyogre ho spláchne velmi rychle."
  },
  "slowbro": {
    bestCounters: ["Xurkitree (Thunder Shock/Discharge)", "Kartana (Razor Leaf/Leaf Blade)", "Hydreigon (Bite/Brutal Swing)"],
    details: "Water/Psychic typ. Slabý vůči elektrice, trávě, hmyzu, duchům a tmě. Kartana nebo Xurkitree ho vyřadí snadno."
  },
  "alakazam": {
    bestCounters: ["Tyranitar (Bite/Brutal Swing)", "Hydreigon (Bite/Brutal Swing)", "Chandelure (Fire Spin/Shadow Ball)"],
    details: "Čistě psychický typ s vysokým útokem, ale slabou obranou. Temní pokémoni (Tyranitar) ho zničí dřív, než nabije útok."
  },
  "charizard": {
    bestCounters: ["Rhyperior (Smack Down/Rock Wrecker)", "Rampardos (Smack Down/Rock Slide)", "Terrakion (Double Kick/Rock Slide)"],
    details: "Dvojitá slabost na kamenné (Rock) útoky. Smack Down od Rhyperiora ho sestřelí během okamžiku."
  },
  "scizor": {
    bestCounters: ["Reshiram (Fire Fang/Overheat)", "Charizard (Fire Spin/Blast Burn)", "Chandelure (Fire Spin/Overheat)"],
    details: "Má dvojitou slabost na oheň. Jakýkoliv ohnivý útok ho roztaví okamžitě."
  },
  "amaura": {
    bestCounters: ["Lucario (Counter/Aura Sphere)", "Machamp (Counter/Dynamic Punch)", "Metagross (Bullet Punch/Meteor Mash)"],
    details: "Rock/Ice typ. Má dvojitou slabost na ocel (Steel) a boj (Fighting). Metagross nebo Lucario ho zničí bleskově."
  },
  "blastoise": {
    bestCounters: ["Kartana (Razor Leaf/Leaf Blade)", "Xurkitree (Thunder Shock/Discharge)", "Zekrom (Charge Beam/Fusion Bolt)"],
    details: "Čistě vodní typ s dobrou obranou. Travní Kartana ho porazí bez potíží."
  },
  "flygon": {
    bestCounters: ["Mamoswine (Powder Snow/Avalanche)", "Glaceon (Frost Breath/Avalanche)", "Weavile (Snarl/Avalanche)"],
    details: "Ground/Dragon typ. Má dvojitou slabost na led (Ice). Ledový Mamoswine ho zničí na dvě rány."
  },
  "ferrothorn": {
    bestCounters: ["Reshiram (Fire Fang/Overheat)", "Charizard (Fire Spin/Blast Burn)", "Chandelure (Fire Spin/Overheat)"],
    details: "Grass/Steel typ. Má dvojitou slabost na oheň (Fire). Ohnivé útoky ho vyřadí extrémně rychle."
  },
  houndoom: {
    bestCounters: ["Kyogre (Waterfall/Surf)", "Terrakion (Double Kick/Sacred Sword)", "Machamp (Counter/Dynamic Punch)"],
    details: "Dark/Fire typ. Má slabost vůči vodě, boji, zemi a kameni. Terrakion nebo Kyogre ho zničí bez problémů."
  }
};

export const HUB_RATING_DB: Record<string, string> = {
  "bagon": "S",
  "dratini": "S",
  "swinub": "S",
  "larvitar": "S",
  "machop": "S",
  "ralts": "S",
  "beldum": "S",
  "gible": "S",
  "rhyhorn": "S",
  "magnemite": "A",
  "electabuzz": "A",
  "magmar": "A",
  "sneasel": "A",
  "murkrow": "A",
  "houndour": "A",
  "treecko": "A",
  "torchic": "A",
  "mudkip": "S",
  "turtwig": "B",
  "chimchar": "B",
  "piplup": "B",
  "snover": "B",
  "roggenrola": "B",
  "drilbur": "S",
  "timburr": "A",
  "venipede": "C",
  "dwebble": "C",
  "scraggy": "A",
  "litwick": "S",
  "axew": "A",
  "deino": "S",
  "goomy": "B",
  "zubat": "C",
  "rattata": "C",
  "pidgey": "C",
  "meowth": "C",
  "bellsprout": "C",
  "oddish": "C",
  "cacnea": "C",
  "seedot": "B",
  "nuzleaf": "B"
};

export const POKEMON_TYPES_DB: Record<string, string[]> = {
  "persian": ["Normal"],
  "rhyperior": ["Ground", "Rock"],
  "kangaskhan": ["Normal"],
  "nidoking": ["Poison", "Ground"],
  "landorus": ["Ground", "Flying"],
  "machop": ["Fighting"],
  "gallade": ["Psychic", "Fighting"],
  "aerodactyl": ["Rock", "Flying"],
  "kingler": ["Water"],
  "tyranitar": ["Rock", "Dark"],
  "cradily": ["Rock", "Grass"],
  "crobat": ["Poison", "Flying"],
  "bagon": ["Dragon"],
  "charizard": ["Fire", "Flying"],
  "hypno": ["Psychic"],
  "golurk": ["Ground", "Ghost"],
  "dragonite": ["Dragon", "Flying"],
  "scizor": ["Bug", "Steel"],
  "salamence": ["Dragon", "Flying"],
  "beldum": ["Steel", "Psychic"],
  "sableye": ["Dark", "Ghost"],
  "sharpedo": ["Water", "Dark"],
  "milotic": ["Water"],
  "houndoom": ["Dark", "Fire"],
  "gardevoir": ["Psychic", "Fairy"],
  "flygon": ["Ground", "Dragon"],
  "reshiram": ["Dragon", "Fire"],
  "snorlax": ["Normal"],
  "steelix": ["Steel", "Ground"],
  "slowbro": ["Water", "Psychic"],
  "alakazam": ["Psychic"],
  "blastoise": ["Water"],
  "ferrothorn": ["Grass", "Steel"],
  "camerupt": ["Fire", "Ground"],
  "tyrunt": ["Rock", "Dragon"],
  "amaura": ["Rock", "Ice"],
  "axew": ["Dragon"]
};

export function getPokemonImageUrl(name: string): string {
  return resolveCleanPokemonSprite(name);
}

export const LEADER_COUNTERS_DB: Record<string, { megaCounters: string[]; advancedCounters: string[]; budgetCounters: string[] }> = {
  "giovanni": {
    // Persian (Normal) + Kangaskhan/Rhyperior/Machamp + Reshiram (Dragon/Fire)
    megaCounters: ["Mega Rayquaza", "Mega Garchomp", "Primal Kyogre"],
    advancedCounters: ["Kyogre (Waterfall/Surf)", "Palkia (Dragon Tail/Spacial Rend)", "Terrakion (Double Kick/Sacred Sword)", "Zekrom (Dragon Breath/Outrage)"],
    budgetCounters: ["Dragonite (Dragon Breath/Outrage)", "Swampert (Water Gun/Hydro Cannon)", "Garchomp (Dragon Tail/Outrage)", "Machamp (Counter/Dynamic Punch)"]
  },
  "cliff": {
    // Axew (Dragon) + Snorlax/Golurk/Galarian Weezing + Tyranitar/Camerupt/Gallade
    megaCounters: ["Mega Gardevoir", "Mega Rayquaza", "Mega Salamence"],
    advancedCounters: ["Mamoswine (Powder Snow/Avalanche)", "Togekiss (Charm/Dazzling Gleam)", "Sylveon (Charm/Moonblast)", "Glaceon (Frost Breath/Avalanche)"],
    budgetCounters: ["Gardevoir (Charm/Dazzling Gleam)", "Clefable (Charm/Moonblast)", "Dragonite (Dragon Breath/Dragon Claw)", "Granbull (Charm/Play Rough)"]
  },
  "arlo": {
    // Tyrunt (Rock/Dragon) + Steelix/Golurk/Slowbro + Alakazam/Charizard/Scizor
    megaCounters: ["Mega Swampert", "Mega Gengar", "Mega Rayquaza"],
    advancedCounters: ["Kyogre (Waterfall/Surf)", "Mamoswine (Powder Snow/Avalanche)", "Tyranitar (Smack Down/Stone Edge)", "Garchomp (Dragon Tail/Outrage)"],
    budgetCounters: ["Swampert (Water Gun/Hydro Cannon)", "Glaceon (Frost Breath/Avalanche)", "Dragonite (Dragon Breath/Outrage)", "Machamp (Counter/Dynamic Punch)"]
  },
  "sierra": {
    // Amaura (Rock/Ice) + Blastoise/Flygon/Ferrothorn + Milotic/Houndoom/Steelix
    megaCounters: ["Mega Metagross", "Mega Lucario", "Primal Groudon"],
    advancedCounters: ["Lucario (Counter/Aura Sphere)", "Kartana (Razor Leaf/Leaf Blade)", "Terrakion (Double Kick/Sacred Sword)", "Conkeldurr (Counter/Dynamic Punch)"],
    budgetCounters: ["Machamp (Counter/Dynamic Punch)", "Hariyama (Counter/Dynamic Punch)", "Breloom (Counter/Dynamic Punch)", "Blaziken (Counter/Focus Blast)"]
  }
};

export const GRUNT_MAP: Record<string, {
  phraseCs: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  worthFighting: boolean;
  counters: string[];
}> = {
  "normal": {
    phraseCs: "Normální neznamená slabý!",
    difficulty: "Easy",
    worthFighting: false,
    counters: ["Lucario", "Terrakion", "Machamp"]
  },
  "fire": {
    phraseCs: "Víš, jak horký může být pokémoní dech?",
    difficulty: "Easy",
    worthFighting: true,
    counters: ["Kyogre", "Rhyperior", "Terrakion"]
  },
  "water": {
    phraseCs: "Tyto vody jsou zrádné!",
    difficulty: "Medium",
    worthFighting: true,
    counters: ["Kartana", "Xurkitree", "Zarude"]
  },
  "grass": {
    phraseCs: "Checkni mé travní Pokémony!",
    difficulty: "Easy",
    worthFighting: false,
    counters: ["Charizard", "Reshiram", "Mamoswine"]
  },
  "electric": {
    phraseCs: "Připrav se na pořádný šok!",
    difficulty: "Easy",
    worthFighting: true,
    counters: ["Groudon", "Landorus", "Garchomp"]
  },
  "ice": {
    phraseCs: "Zamrzneš na místě!",
    difficulty: "Medium",
    worthFighting: true,
    counters: ["Metagross", "Terrakion", "Reshiram"]
  },
  "fighting": {
    phraseCs: "Tahle vypracovaná postava není jen na ozdobu!",
    difficulty: "Medium",
    worthFighting: true,
    counters: ["Mewtwo", "Togekiss", "Gardevoir"]
  },
  "poison": {
    phraseCs: "Svinutý a připravený k úderu!",
    difficulty: "Easy",
    worthFighting: false,
    counters: ["Mewtwo", "Groudon", "Rhyperior"]
  },
  "ground": {
    phraseCs: "Zašlapu tě do země!",
    difficulty: "Easy",
    worthFighting: true,
    counters: ["Kyogre", "Kartana", "Mamoswine"]
  },
  "flying": {
    phraseCs: "Bojuj proti mým létajícím Pokémonům!",
    difficulty: "Easy",
    worthFighting: true,
    counters: ["Rampardos", "Rhyperior", "Mamoswine"]
  },
  "psychic": {
    phraseCs: "Bojíš se neviditelné psychické síly?",
    difficulty: "Easy",
    worthFighting: false,
    counters: ["Tyranitar", "Hydreigon", "Gengar"]
  },
  "bug": {
    phraseCs: "Vpřed, moji super hmyzí Pokémoni!",
    difficulty: "Easy",
    worthFighting: false,
    counters: ["Reshiram", "Charizard", "Chandelure"]
  },
  "rock": {
    phraseCs: "Rozbalíme to!",
    difficulty: "Easy",
    worthFighting: true,
    counters: ["Machamp", "Lucario", "Kyogre"]
  },
  "ghost": {
    phraseCs: "Ke-he-he-he-he!",
    difficulty: "Easy",
    worthFighting: true,
    counters: ["Hydreigon", "Tyranitar", "Darkrai"]
  },
  "dragon": {
    phraseCs: "Boj je předem vyhraný!",
    difficulty: "Hard",
    worthFighting: true,
    counters: ["Mamoswine", "Togekiss", "Gardevoir"]
  },
  "steel": {
    phraseCs: "Proti mé železné vůli nemáš šanci!",
    difficulty: "Medium",
    worthFighting: true,
    counters: ["Reshiram", "Terrakion", "Groudon"]
  },
  "fairy": {
    phraseCs: "Podívej se na mé roztomilé Pokémony!",
    difficulty: "Medium",
    worthFighting: true,
    counters: ["Metagross", "Nihilego", "Roselia"]
  },
  "dark": {
    phraseCs: "Kde je světlo, tam je i stín.",
    difficulty: "Medium",
    worthFighting: true,
    counters: ["Terrakion", "Machamp", "Togekiss"]
  }
};

// ==========================================
// 2. Translation & Helper Functions
// ==========================================

export function translateTextToCs(text: string): string {
  if (!text) return '';
  let translated = text.trim();

  // 1. Dynamic regex patterns for Research Tasks & Quests
  translated = translated.replace(/spin\s+(\d+)\s+pokéstops?/gi, 'Protoč $1 Pokéstopů');
  translated = translated.replace(/win\s+(\d+)\s+raids?/gi, 'Vyhraj $1 Raidy');
  translated = translated.replace(/catch\s+(\d+)\s+different\s+species\s+of\s+pokémon/gi, 'Chyť $1 různých druhů Pokémonů');
  translated = translated.replace(/catch\s+(\d+)\s+([a-zA-Z-]+)-type\s+pokémon/gi, 'Chyť $1 $2-type Pokémonů');
  translated = translated.replace(/catch\s+(\d+)\s+pokémon/gi, 'Chyť $1 Pokémonů');
  translated = translated.replace(/catch\s+a\s+([a-zA-Z-]+)-type\s+pokémon/gi, 'Chyť $1-type Pokémona');
  translated = translated.replace(/catch\s+a\s+pokémon/gi, 'Chyť Pokémona');
  translated = translated.replace(/evolve\s+(\d+)\s+pokémon/gi, 'Evolvuj $1 Pokémonů');
  translated = translated.replace(/power\s+up\s+pokémon\s+(\d+)\s+times?/gi, 'Vylepši Pokémona $1×');
  translated = translated.replace(/make\s+(\d+)\s+nice\s+throws?/gi, 'Hoď $1× Nice throw');
  translated = translated.replace(/make\s+(\d+)\s+great\s+throws?/gi, 'Hoď $1× Great throw');
  translated = translated.replace(/make\s+(\d+)\s+excellent\s+throws?/gi, 'Hoď $1× Excellent throw');
  translated = translated.replace(/earn\s+(\d+)\s+cand(?:y|ies)\s+walking\s+with\s+your\s+buddy/gi, 'Získej $1 Candy chozením s buddym');
  translated = translated.replace(/send\s+(\d+)\s+gifts?(?:\s+to\s+friends)?/gi, 'Pošli $1 dárků přátelům');
  translated = translated.replace(/explore\s+(\d+)\s+km/gi, 'Ujdi $1 km');

  // 2. Specific Habitats
  const habitatDict: Record<string, string> = {
    'meadow': 'Louka (Meadow)',
    'mountain': 'Hory (Mountain)',
    'forest': 'Les (Forest)',
    'city': 'Město (City)',
    'beach': 'Pláž (Beach)',
    'ocean': 'Oceán (Ocean)',
    'volcanic': 'Sopka (Volcanic)',
    'sky': 'Obloha (Sky)',
    'dark forest': 'Temný les (Dark Forest)'
  };
  const lowerTrimmed = translated.toLowerCase();
  if (habitatDict[lowerTrimmed]) {
    return habitatDict[lowerTrimmed];
  }

  // 3. Static Dictionary mappings
  const dict: Record<string, string> = {
    "1/2 Hatch Distance with Incubators": "1/2 vzdálenost na líhnutí vajec v inkubátorech",
    "1/2 Hatch Distance": "1/2 vzdálenost na líhnutí vajec",
    "1/4 Hatch Distance": "1/4 vzdálenost na líhnutí vajec",
    "2x Catch Candy": "2× bonbóny (Candy) za chytání",
    "3x Catch Candy": "3× bonbóny (Candy) za chytání",
    "2x Catch XP": "2× zkušenosti (XP) za chytání",
    "3x Catch XP": "3× zkušenosti (XP) za chytání",
    "2x Catch Stardust": "2× Stardust za chycení",
    "3x Catch Stardust": "3× Stardust za chycení",
    "2x Transfer Candy": "2× Candy za posílání (Transfer)",
    "2x Evolution XP": "2× XP za evoluci",
    "Increased Spawns": "Zvýšený výskyt pokémonů",
    "Increased Shiny rate": "Zvýšená šance na Shiny Pokémony",
    "Increased chance of encountering Shiny": "Zvýšená šance na setkání se Shiny",
    "Up to 9 free Raid Passes": "Až 9 bezplatných Raid Passů",
    "Up to 6 free Raid Passes": "Až 6 bezplatných Raid Passů",
    "Up to 2 free Raid Passes daily": "Až 2 bezplatné Raid Passy denně",
    "Remote Raid Pass limit increased to 20": "Limit na Remote Raidy navýšen na 20",
    "Remove Frustration with a Charged TM": "Lze odebrat útok Frustration pomocí Charged TM",
    "Team GO Rocket will appear more frequently at PokéStops and in balloons": "Team GO Rocket se objevuje častěji u Pokéstopů a v balónech",
    "Team GO Rocket Balloons are expected to appear every 2 hours": "Baloony Team GO Rocket se objevují každé 2 hodiny",
    "Trades made will require 50% less Stardust": "O 50 % méně Stardustu za tradování",
    "One additional Special Trade": "1 dodatečný Special Trade",
    "3-hour Incense": "Incense trvá 3 hodiny",
    "3-hour Lure": "Lure moduly trvají 3 hodiny",
    "1-hour Lures": "Lure moduly trvají 1 hodinu",
    "5x surprise encounters from snapshots": "5× překvapení z Snapshotu",
    "Wild Encounters": "Výskyt v divočině",
    "Wild Spawns": "Výskyt v divočině",
    "Field Research Tasks": "Úkoly v terénním výzkumu",
    "Event Bonuses": "Eventové bonusy",
    "Shiny Family": "Shiny rodina",
    "Exclusive Move": "Exkluzivní útok",
    "Featured Attacks": "Speciální útoky při evoluci",
    "PokéStop Showcases": "PokéStop Showcase soutěže",
    "Special Research": "Speciální výzkum",
    "Raid Battles": "Raidové souboje",
    "Raid Rotation": "Raidová rotace",
    "Active Bonus": "Aktivní bonus"
  };

  for (const [key, value] of Object.entries(dict)) {
    const regex = new RegExp(key, 'gi');
    translated = translated.replace(regex, value);
  }
  return translated;
}

export function findPokemonMeta(pokemonName: string) {
  if (!pokemonName) return null;
  const key = pokemonName.toLowerCase();
  if (pokemonMetaDb[key]) return pokemonMetaDb[key];
  
  // Fuzzy match
  for (const dbKey of Object.keys(pokemonMetaDb)) {
    if (key.includes(dbKey) || dbKey.includes(key)) {
      return pokemonMetaDb[dbKey];
    }
  }
  return null;
}

function isMetaRelevant(pokemonName: string): boolean {
  const meta = findPokemonMeta(pokemonName);
  if (!meta) return false;
  return (meta.pveRating === 'S' || meta.pveRating === 'A' || meta.pvpRating === 'S' || meta.pvpRating === 'A');
}

export function findRaidCounters(
  bossName: string, 
  bossTypes?: string[], 
  scrapedCpRange?: string, 
  scrapedBoostedCpRange?: string, 
  scrapedWeatherBoosts?: string[]
): RaidCounters | null {
  if (!bossName) return null;
  const cleanName = bossName.toLowerCase();
  
  for (const key of Object.keys(raidCountersDb)) {
    if (cleanName.includes(key) || key.includes(cleanName)) {
      return raidCountersDb[key];
    }
  }

  if (bossTypes && bossTypes.length > 0) {
    return generateDynamicCounters(
      bossName, 
      bossTypes, 
      scrapedCpRange, 
      scrapedBoostedCpRange, 
      scrapedWeatherBoosts
    );
  }

  return null;
}

// ==========================================
// 3. Clean Official News & Rotation Functions
// ==========================================

let inFlightScrapeEventsPromise: Promise<EventData[]> | null = null;

export async function scrapeEvents(): Promise<EventData[]> {
  if (inFlightScrapeEventsPromise) {
    return inFlightScrapeEventsPromise;
  }
  inFlightScrapeEventsPromise = runScrapeEventsInternal().finally(() => {
    inFlightScrapeEventsPromise = null;
  });
  return inFlightScrapeEventsPromise;
}

async function runScrapeEventsInternal(): Promise<EventData[]> {
  const {
    ingestOfficialPokemonGoNews,
    ingestOfficialSeasonPage
  } = await import('./ingest/officialNewsIngest');
  const {
    getMonthlySchedule,
    getRaidsRotation,
    sanitizeEventForPublic
  } = await import('./services/rotationManagerService');
  const {
    mergeAndDeduplicateOfficialEvents,
    synthesizeRecurringScheduleEvents
  } = await import('./ingest/scheduleExpander');

  let newsEvents: EventData[] = [];
  let seasonEvents: EventData[] = [];
  let recurringEvents: EventData[] = [];
  let hasVisionMonthlySchedule = false;

  try {
    const ingested = await ingestOfficialPokemonGoNews({ maxArticles: 30 });
    if (ingested.events && ingested.events.length > 0) {
      newsEvents = ingested.events;
    }
    if (ingested.monthlySchedules && ingested.monthlySchedules.length > 0) {
      hasVisionMonthlySchedule = true;
    }
    console.log(
      `[scrapeEvents] Official News stats: fetched=${ingested.stats.fetched}, cacheSkips=${ingested.stats.cacheSkips}, notModified=${ingested.stats.notModified}, hashHits=${ingested.stats.hashHits}, geminiCalls=${ingested.stats.geminiCalls}`
    );
  } catch (err: any) {
    console.warn(`[scrapeEvents] Official News ingest failed: ${err.message}. Checking local backup cache...`);
  }

  try {
    const seasonIngest = await ingestOfficialSeasonPage({
      skipIfCachedWithinMs: 24 * 60 * 60 * 1000
    });
    if (seasonIngest.events && seasonIngest.events.length > 0) {
      seasonEvents = seasonIngest.events;
    }
  } catch (err: any) {
    console.warn(`[scrapeEvents] Official Seasons page ingest failed: ${err.message}`);
  }

  try {
    // Only synthesize Admin-stored monthly schedule if one was explicitly saved (never fabricated defaults)
    const [monthlySchedule, activeRaids] = await Promise.all([
      getMonthlySchedule(),
      getRaidsRotation().catch(() => [])
    ]);
    const hasAdminSchedule =
      (monthlySchedule.spotlightHours?.length || 0) > 0 ||
      (monthlySchedule.raidHours?.length || 0) > 0 ||
      (monthlySchedule.maxMondays?.length || 0) > 0 ||
      (monthlySchedule.raidRotations?.length || 0) > 0;
    if (hasAdminSchedule && !hasVisionMonthlySchedule) {
      recurringEvents = synthesizeRecurringScheduleEvents(monthlySchedule, activeRaids);
    } else if (hasAdminSchedule && hasVisionMonthlySchedule) {
      // Admin-saved schedule overrides/supplements Vision schedule via merge deduplication
      recurringEvents = synthesizeRecurringScheduleEvents(monthlySchedule, activeRaids);
    }
  } catch (err: any) {
    console.warn(`[scrapeEvents] Recurring schedule synthesis failed: ${err.message}`);
  }

  // Fallback to disk cache for news stream if live official news fetch returned nothing
  if (newsEvents.length === 0) {
    const diskBackup = await loadEventsListCache().catch(() => []);
    if (diskBackup && Array.isArray(diskBackup) && diskBackup.length > 0) {
      console.warn(`[scrapeEvents] Loaded ${diskBackup.length} backup events from local disk cache.`);
      newsEvents = diskBackup;
    }
  }

  const merged = mergeAndDeduplicateOfficialEvents({
    newsEvents,
    seasonEvents,
    recurringEvents,
    filterExpired: true
  });

  if (merged.length > 0) {
    const cleaned = merged.map(sanitizeEventForPublic);
    await saveEventsListCache(cleaned).catch(() => {});
    return cleaned;
  }

  return [];
}

export async function scrapeEggPool(): Promise<EnrichedEggGroup[]> {
  const { getEggsRotation } = await import('./services/rotationManagerService');
  const eggs = await getEggsRotation();
  if (eggs.length > 0) {
    await saveEggPoolCache(eggs).catch(() => {});
    return eggs;
  }

  const cached = await loadEggPoolCache().catch(() => []);
  return Array.isArray(cached) ? cached : [];
}

export async function scrapeFieldResearch(): Promise<EnrichedResearchTask[]> {
  const { getResearchRotation } = await import('./services/rotationManagerService');
  const tasks = await getResearchRotation();
  if (tasks.length > 0) {
    await saveResearchCache(tasks).catch(() => {});
    return tasks;
  }

  const cached = await loadResearchCache().catch(() => []);
  return Array.isArray(cached) ? cached : [];
}

/**
 * Pure parser for complex Pokémon GO event detail HTML (Official Niantic/Pokémon GO News announcements).
 */
export function parseComplexEventHtml(html: string, eventID: string = 'event'): SpecialEventDetails {
  const $ = cheerio.load(html);
  
  // Find official pokemongolive.com or pokemongo.com link on the page
  let officialLink: string | undefined;
  $('a').each((_, aEl) => {
    const href = $(aEl).attr('href');
    if (!href) return;
    try {
      const parsed = new URL(href);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.toLowerCase();
      const isPokemonGoHost =
        host === 'pokemongo.com' ||
        host.endsWith('.pokemongo.com') ||
        host === 'pokemongolive.com' ||
        host.endsWith('.pokemongolive.com');
      const isNianticHost =
        host === 'nianticlabs.com' || host.endsWith('.nianticlabs.com');

      if (
        isPokemonGoHost &&
        (pathname.startsWith('/post') ||
          pathname.startsWith('/news') ||
          pathname.startsWith('/en/post') ||
          pathname.startsWith('/en/news'))
      ) {
        officialLink = parsed.toString();
      } else if (isPokemonGoHost && !officialLink) {
        officialLink = parsed.toString();
      } else if (isNianticHost && !officialLink) {
        officialLink = parsed.toString();
      }
    } catch {
      // Ignore relative or malformed hrefs
    }
  });

  const bonuses: any[] = [];
  const debuts: any[] = [];
  const spawns: any[] = [];
  const eggs: any[] = [];
  const research: any[] = [];
  const featuredAttacks: any[] = [];
  const showcases: any[] = [];
  let paidTicket: any = undefined;

  // 1. Run Semantic Section Classifier
  const classifiedSections = classifyDocumentSections($);

  // Helper to extract bonus icon
  const extractBonusIcon = (text: string, imgSrc?: string, imgAlt?: string): string => {
    if (imgSrc) {
      const srcLower = imgSrc.toLowerCase();
      if (srcLower.includes('candy')) return '🍬';
      if (srcLower.includes('stardust')) return '✨';
      if (srcLower.includes('egg') || srcLower.includes('hatch') || srcLower.includes('incubator')) return '🥚';
      if (srcLower.includes('xp') || srcLower.includes('experience')) return '⚡';
      if (srcLower.includes('raid') || srcLower.includes('pass')) return '🎟️';
      if (srcLower.includes('rocket')) return '🎈';
      if (srcLower.includes('trade')) return '🤝';
      if (srcLower.includes('tm') || srcLower.includes('charge')) return '🟣';
    }
    if (imgAlt) {
      const altLower = imgAlt.toLowerCase();
      if (altLower.includes('candy')) return '🍬';
      if (altLower.includes('stardust')) return '✨';
      if (altLower.includes('hatch') || altLower.includes('egg') || altLower.includes('incubator')) return '🥚';
      if (altLower.includes('xp') || altLower.includes('experience')) return '⚡';
      if (altLower.includes('raid') || altLower.includes('pass')) return '🎟️';
      if (altLower.includes('rocket')) return '🎈';
      if (altLower.includes('trade')) return '🤝';
    }
    return bonusTextToIcon(text);
  };

  // Helper to parse bonus items from an element
  const parseBonusItems = (container: cheerio.Cheerio<any>): any[] => {
    const list: any[] = [];
    container.find('.bonus-item, li').each((_, item) => {
      const textEl = $(item).find('.bonus-text');
      const text = textEl.length ? textEl.text().trim() : $(item).text().trim();
      if (!text || text.length < 3) return;

      const img = $(item).find('img');
      const imgSrc = img.attr('src');
      const imgAlt = img.attr('alt') || '';
      const icon = extractBonusIcon(text, imgSrc, imgAlt);

      list.push({
        text: {
          cs: translateTextToCs(text),
          en: text
        },
        icon
      });
    });
    return list;
  };

  // 2. Parse General Bonuses (outside tickets)
  $('.bonus-item').each((_, item) => {
    if ($(item).closest('.ticket-details, .paid-ticket, .ticket-info').length > 0) {
      return; // Skip ticket bonuses here
    }
    const textEl = $(item).find('.bonus-text');
    const text = textEl.length ? textEl.text().trim() : $(item).text().trim();
    if (!text) return;

    const img = $(item).find('img');
    const imgSrc = img.attr('src');
    const imgAlt = img.attr('alt') || '';
    const icon = extractBonusIcon(text, imgSrc, imgAlt);

    bonuses.push({
      text: {
        cs: translateTextToCs(text),
        en: text
      },
      icon
    });
  });

  // 3. Parse Paid Ticket Details
  $('.ticket-details, .paid-ticket, .ticket-info').each((_, tEl) => {
    const ticketTitle = $(tEl).find('h2, h3, h4, .ticket-title').first().text().trim() || 'Paid Ticket';
    const ticketBonuses = parseBonusItems($(tEl));
    paidTicket = {
      name: {
        cs: translateTextToCs(ticketTitle),
        en: ticketTitle
      },
      bonuses: ticketBonuses.length > 0 ? ticketBonuses : undefined
    };
  });

  // 4. Sub-parsers: Featured Attacks, Habitat Spawns, GO Pass & Rocket Mechanics
  const parsedAttacks = parseFeaturedAttacksFromSections(classifiedSections, $, translateTextToCs);
  parsedAttacks.forEach(att => featuredAttacks.push(att));

  const parsedSpawns = parseSpawnsFromSections(classifiedSections, $);
  parsedSpawns.forEach(sp => spawns.push(sp));

  const goPass = parseGoPassFromSections(classifiedSections, $, translateTextToCs);
  const catchMastery = parseCatchMasteryFromSections(classifiedSections, $, eventID);
  const mechanics = parseMechanicsFromSections(classifiedSections, $, eventID);
  const rocket = parseRocketMechanicsFromSections(classifiedSections, $, translateTextToCs);
  rocket.bonuses.forEach(b => bonuses.push(b));
  rocket.shadowDebuts.forEach(d => debuts.push(d));

  // 5. Parse Headings for Showcases, Debuts, Eggs & direct Spawns if not covered
  $('h2, h3, h4').each((_, heading) => {
    const title = $(heading).text().toLowerCase() || '';
    const sectionElements = $(heading).nextUntil('h2, h3, h4');
    
    let description = '';
    sectionElements.filter('p').each((_, p) => {
      description += $(p).text().trim() + ' ';
    });

    const isShowcaseSection = title.includes('showcase') || title.includes('soutěž');

    let ulList = sectionElements.filter('ul.pkmn-list-flex, ul');
    if (!ulList.length) {
      ulList = sectionElements.find('ul.pkmn-list-flex, ul');
    }

    if (ulList.length) {
      const contents: any[] = [];
      ulList.find('.pkmn-list-item, li').each((_, item) => {
        const nameEl = $(item).find('.pkmn-name');
        const name = nameEl.length ? nameEl.text().trim() : $(item).text().trim();
        const img = $(item).find('img');
        const imgEl = $(item).find('.pkmn-list-img img').length ? $(item).find('.pkmn-list-img img') : img;
        const image = imgEl.attr('src') || '';
        const isShinyAvailable = $(item).find('.shiny-icon, .sparkle').length > 0 || $(item).text().includes('✨');

        if (name && name.length < 50 && !name.toLowerCase().includes('pokémon')) {
          contents.push({ name: name.replace(/✨/g, '').trim(), image, isShinyAvailable });
        }
      });

      if (contents.length > 0) {
        if (isShowcaseSection) {
          contents.forEach(c => {
            showcases.push({
              pokemonName: c.name,
              pokemonImage: c.image || undefined,
              description: {
                cs: `${c.name} PokéStop Showcase soutěž`,
                en: `${c.name} PokéStop Showcase`
              }
            });
          });
        } else if (title.includes('debut') || title.includes('new shiny') || title.includes('save shadow')) {
          contents.forEach(c => {
            debuts.push({
              name: c.name,
              image: c.image,
              description: {
                cs: translateTextToCs(description.trim() || `${c.name} debutuje v Pokémon GO!`),
                en: description.trim() || `${c.name} debuts in Pokémon GO!`
              }
            });
          });
        } else if (title.includes('egg') || title.includes('hatch') || title.includes('vejce')) {
          let distance = '7km';
          const distMatch = title.match(/(\d+)\s*km/);
          if (distMatch) {
            distance = distMatch[0];
          }
          eggs.push({
            distance,
            contents
          });
        } else if (spawns.length === 0 && (title.includes('spawn') || title.includes('encounter') || title.includes('wild'))) {
          contents.forEach(c => {
            spawns.push({
              name: c.name,
              image: c.image,
              isShinyAvailable: c.isShinyAvailable,
              isHighPriority: isMetaRelevant(c.name)
            });
          });
        }
      }
    }
  });

  // 6. Parse Field Research
  $('.event-field-research-list li, .field-research-list li').each((_, li) => {
    const taskEl = $(li).find('.task');
    const taskText = taskEl.length ? taskEl.text().replace(/\s+/g, ' ').trim() : '???';

    const rewardEl = $(li).find('.reward-label').length ? $(li).find('.reward-label') : $(li).find('.reward');
    const rewardText = rewardEl.length ? rewardEl.text().replace(/\s+/g, ' ').trim() : '';

    const img = $(li).find('.reward-image').length ? $(li).find('.reward-image') : $(li).find('img');
    const image = img.attr('src') || '';
    const isShinyAvailable = $(li).find('.shiny-icon').length > 0;

    if (rewardText) {
      research.push({
        task: {
          cs: translateTextToCs(taskText),
          en: taskText
        },
        reward: rewardText,
        image,
        isShinyAvailable
      });
    }
  });

  const parsedDetails: SpecialEventDetails = {
    eventID,
    officialLink,
    bonuses: bonuses.length > 0 ? bonuses : undefined,
    debuts: debuts.length > 0 ? debuts : undefined,
    spawns: spawns.length > 0 ? spawns : undefined,
    eggs: eggs.length > 0 ? eggs : undefined,
    research: research.length > 0 ? research : undefined,
    featuredAttacks: featuredAttacks.length > 0 ? featuredAttacks : undefined,
    showcases: showcases.length > 0 ? showcases : undefined,
    paidTicket: paidTicket || undefined,
    goPass: goPass || undefined,
    catchMastery: catchMastery || undefined,
    mechanics: mechanics || undefined
  };

  parsedDetails.highlights = generateEventHighlights(parsedDetails, eventID);
  return parsedDetails;
}

// ==========================================
// 3a. Niantic Official Scraper (Axios/Cheerio)
// ==========================================

function bonusTextToIcon(text: string): string {
  const t = text.toLowerCase();
  if (t.includes('candy') || t.includes('bonbón')) return '🍬';
  if (t.includes('stardust') || t.includes('hvězdný prach')) return '✨';
  if (t.includes('hatch') || t.includes('egg') || t.includes('líhnutí') || t.includes('vejce')) return '🥚';
  if (t.includes('xp') || t.includes('experience') || t.includes('zkušenosti')) return '⚡';
  if (t.includes('raid pass') || t.includes('raid') || t.includes('pass')) return '🎟️';
  if (t.includes('rocket') || t.includes('balloon') || t.includes('balón')) return '🎈';
  if (t.includes('trade') || t.includes('tradovat')) return '🤝';
  if (t.includes('tm') || t.includes('charged tm') || t.includes('fast tm')) return '🟣';
  if (t.includes('incense') || t.includes('lure') || t.includes('modul')) return '🌸';
  if (t.includes('snapshot') || t.includes('photo')) return '📸';
  if (t.includes('shiny') || t.includes('leskl')) return '⭐';
  return '🎁';
}

// ==========================================
// 3c. News Listing Crawler & Matchers
// ==========================================

export interface NianticArticle {
  href: string;
  title: string;
}

let newsListingCache: NianticArticle[] | null = null;
let newsListingFetchedAt = 0;

/**
 * Pure parser for Niantic news HTML (supports pokemongolive.com & pokemongo.com).
 */
export function parseNianticNewsHtml(html: string): NianticArticle[] {
  const $ = cheerio.load(html);
  
  const articles = $('a')
    .map((_, a) => {
      const href = $(a).attr('href') || '';
      const text = $(a).find('h3, h2, h4, .title').length 
        ? $(a).find('h3, h2, h4, .title').text().trim()
        : $(a).text().trim();
      return { href, title: text };
    })
    .get()
    .filter(item => item.href.includes('/post/') || item.href.includes('/news/'))
    .map(item => {
      const titleClean = item.title.replace(/^[A-Za-z]{3}\s+\d{1,2},\s+\d{4}/, '').trim();
      let fullUrl = item.href;
      if (!fullUrl.startsWith('http')) {
        fullUrl = `https://pokemongolive.com${item.href}`;
      }
      return {
        href: fullUrl,
        title: titleClean
      };
    })
    .filter(item => item.title.length > 5);

  return articles;
}

export async function scrapeNianticNewsListing(): Promise<NianticArticle[]> {
  console.log('[Niantic] Fetching news listing from official Niantic news hubs...');
  const urls = [
    'https://pokemongolive.com/en/news/',
    'https://pokemongo.com/en/news/'
  ];

  const allArticles: NianticArticle[] = [];
  const seenHrefs = new Set<string>();

  for (const url of urls) {
    try {
      const response = await axios.get(url, {
        headers: { 'User-Agent': 'PoGoEventsBot/1.1 (+https://pogoevents.app)' },
        timeout: 12000
      });
      const parsed = parseNianticNewsHtml(response.data);
      for (const art of parsed) {
        if (!seenHrefs.has(art.href)) {
          seenHrefs.add(art.href);
          allArticles.push(art);
        }
      }
    } catch (err: any) {
      console.warn(`[Niantic] Could not fetch listing from ${url}: ${err.message}`);
    }
  }

  console.log(`[Niantic] Successfully indexed ${allArticles.length} news articles from official news hubs`);
  return allArticles;
}

export async function getNianticNewsListing(): Promise<NianticArticle[]> {
  const now = Date.now();
  if (newsListingCache && (now - newsListingFetchedAt < 15 * 60 * 1000)) {
    return newsListingCache;
  }
  newsListingCache = await scrapeNianticNewsListing();
  newsListingFetchedAt = now;
  return newsListingCache;
}

export function matchEventToArticle(eventName: string, articleTitle: string): boolean {
  const cleanEvent = eventName.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\b(event|edition|battles|in-game|global|makeup|special|celebration|day|version|part)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanArticle = articleTitle.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanArticle.includes(cleanEvent) || cleanEvent.includes(cleanArticle)) {
    return true;
  }

  const eventWords = cleanEvent.split(' ').filter(w => w.length > 3);
  if (eventWords.length > 0) {
    const matchingWords = eventWords.filter(word => cleanArticle.includes(word));
    if (matchingWords.length >= Math.min(eventWords.length, 2)) {
      return true;
    }
  }

  return false;
}

export function matchSlugToTitle(slug: string, articleTitle: string, articleUrl: string): boolean {
  const cleanSlug = slug.toLowerCase().replace(/-\d{4}$/, '');
  const cleanUrl = articleUrl.toLowerCase();
  
  if (cleanUrl.endsWith(`/${cleanSlug}`) || cleanUrl.endsWith(`/${cleanSlug.replace(/-/g, '')}`)) {
    return true;
  }

  const slugWords = cleanSlug.split('-').filter(w => w.length > 3 && !['event', 'edition', 'battles', 'june', 'july', 'august', '2026'].includes(w));
  const cleanTitle = articleTitle.toLowerCase();
  
  if (slugWords.length === 0) return false;
  const matches = slugWords.filter(w => cleanTitle.includes(w));
  return matches.length >= Math.min(slugWords.length, 2);
}



export async function mergeEventDetails(
  eventID: string,
  primaryData: SpecialEventDetails | null,
  supplementalData: SpecialEventDetails | null,
  officialLink?: string
): Promise<SpecialEventDetails> {
  const merged: SpecialEventDetails = {
    eventID,
    officialLink: officialLink || primaryData?.officialLink || supplementalData?.officialLink,
    localizedName: primaryData?.localizedName || supplementalData?.localizedName,
    editorialSummary: primaryData?.editorialSummary || supplementalData?.editorialSummary,
    localizedBonuses: primaryData?.localizedBonuses || supplementalData?.localizedBonuses,
    contentHash: primaryData?.contentHash || supplementalData?.contentHash,
    bonuses: [],
    debuts: [],
    spawns: [],
    eggs: [],
    research: [],
    raids: [],
    sourcesMerged: []
  };

  const sources: string[] = [];
  if (primaryData?.sourcesMerged) sources.push(...primaryData.sourcesMerged);
  if (supplementalData?.sourcesMerged) sources.push(...supplementalData.sourcesMerged);
  if (officialLink && !sources.includes('OfficialNews')) sources.push('OfficialNews');
  merged.sourcesMerged = Array.from(new Set(sources));

  const bonusMap = new Map<string, any>();
  const addBonus = (b: any) => {
    const key = (b.text?.en || b.text?.cs || '').toLowerCase().trim();
    if (key && !bonusMap.has(key)) {
      bonusMap.set(key, b);
    }
  };
  (primaryData?.bonuses || []).forEach(addBonus);
  (supplementalData?.bonuses || []).forEach(addBonus);
  merged.bonuses = Array.from(bonusMap.values());

  const debutMap = new Map<string, any>();
  const addDebut = (d: any) => {
    const key = (d.name || '').toLowerCase().trim();
    if (key && !debutMap.has(key)) {
      debutMap.set(key, d);
    }
  };
  (primaryData?.debuts || []).forEach(addDebut);
  (supplementalData?.debuts || []).forEach(addDebut);
  merged.debuts = Array.from(debutMap.values());

  const spawnMap = new Map<string, any>();
  const addSpawn = (s: any) => {
    const key = (s.name || '').toLowerCase().trim();
    if (key) {
      if (!spawnMap.has(key)) {
        spawnMap.set(key, s);
      } else {
        const existing = spawnMap.get(key);
        if (!existing.isShinyAvailable && s.isShinyAvailable) {
          existing.isShinyAvailable = true;
        }
      }
    }
  };
  (primaryData?.spawns || []).forEach(addSpawn);
  (supplementalData?.spawns || []).forEach(addSpawn);
  merged.spawns = Array.from(spawnMap.values());

  merged.eggs = primaryData?.eggs || supplementalData?.eggs || [];
  merged.raids = primaryData?.raids || supplementalData?.raids || [];

  const researchMap = new Map<string, any>();
  const addResearch = (r: any) => {
    const key = (r.task?.en || r.reward || '').toLowerCase().trim();
    if (key && !researchMap.has(key)) {
      researchMap.set(key, r);
    }
  };
  (primaryData?.research || []).forEach(addResearch);
  (supplementalData?.research || []).forEach(addResearch);
  merged.research = Array.from(researchMap.values());

  merged.featuredAttacks = primaryData?.featuredAttacks || supplementalData?.featuredAttacks || [];
  merged.showcases = primaryData?.showcases || supplementalData?.showcases || [];
  merged.paidTicket = primaryData?.paidTicket || supplementalData?.paidTicket;
  merged.goPass = primaryData?.goPass || supplementalData?.goPass;
  merged.catchMastery = primaryData?.catchMastery || supplementalData?.catchMastery;
  merged.mechanics = primaryData?.mechanics || supplementalData?.mechanics;

  const populated = populateSpecialEventDetailsImages(merged);

  // Automatically generate highlights and digest via meta evaluator
  populated.highlights = evaluateEventMetaAndHighlights(populated, pokemonMetaDb, eventID);

  return populated;
}

const SYNTHESIZED_EVENT_ID_RE =
  /^(spotlight-|raid-hour-|max-monday-|raid-rotation-|gbl-|save-the-date-|season-|monthly-event-|choose-your-path-)/i;

const PARENT_SCHEDULE_CONTAINER_RE =
  /\/(?:news|post)\/(?:monthly-content-update-|go-battle-league-|save-the-date-|choose-your-path-)|\/seasons\/?$/i;

export function isSynthesizedScheduleEventId(eventID?: string): boolean {
  if (!eventID) return false;
  return SYNTHESIZED_EVENT_ID_RE.test(eventID.trim());
}

export function isParentScheduleContainerUrl(link: string | undefined, eventID: string): boolean {
  if (!link) return false;
  if (!PARENT_SCHEDULE_CONTAINER_RE.test(link)) return false;
  // Allow only if eventID itself IS that parent slug (which normally doesn't exist as a standalone event)
  const slugFromUrl = link.split('/').filter(Boolean).pop()?.toLowerCase() || '';
  return slugFromUrl !== (eventID || '').toLowerCase();
}

export function isClobberedSynthesizedDetails(
  eventID: string,
  details: SpecialEventDetails | null | undefined
): boolean {
  if (!details || typeof details !== 'object') return false;
  if (!isSynthesizedScheduleEventId(eventID)) return false;

  const enName = (details.localizedName?.en || '').toLowerCase();
  const csName = (details.localizedName?.cs || '').toLowerCase();
  const hasParentContainerTitle =
    enName.includes('content update') ||
    csName.includes('content update') ||
    enName.includes('save the dates') ||
    enName.includes('explore freely with choose your path');
  const hasNoItems =
    (!details.bonuses || details.bonuses.length === 0) &&
    (!details.spawns || details.spawns.length === 0) &&
    (!details.raids || details.raids.length === 0) &&
    (!details.eggs || details.eggs.length === 0) &&
    (!details.research || details.research.length === 0);

  return (
    hasParentContainerTitle ||
    (hasNoItems && Boolean(details.sourcesMerged?.includes('DeterministicParser')))
  );
}

function inferBonusIcon(text: string): string {
  const lower = (text || '').toLowerCase();
  if (lower.includes('shiny')) return '✨';
  if (lower.includes('candy')) return '🍬';
  if (lower.includes('stardust')) return '✨';
  if (lower.includes('egg') || lower.includes('hatch')) return '🥚';
  if (lower.includes('raid') || lower.includes('pass')) return '🎟️';
  if (lower.includes('xp') || lower.includes('max') || lower.includes('power spot')) return '⚡';
  return '🎁';
}

function splitSpotlightPokemonNames(rawName: string): string[] {
  if (!rawName) return [];
  return rawName
    .split(/\s+and\s+|\s*&\s*|,/i)
    .map(s => s.trim())
    .filter(Boolean);
}

function inferSynthesizedRaidTier(eventID: string, name: string): string {
  const lower = `${eventID} ${name}`.toLowerCase();
  if (lower.includes('super-mega') || lower.includes('super mega')) return 'super-mega';
  if (lower.includes('primal raid') || lower.includes('raid-rotation-primal-')) return 'primal';
  if (lower.includes('gigantamax')) return 'gigantamax';
  if (lower.includes('raid-rotation-mega-') || lower.includes('mega raid')) return 'mega';
  if (lower.includes('raid-rotation-shadow-') || lower.includes('shadow raid')) return 'shadow-5';
  if (lower.includes('4-star') || lower.includes('raid-rotation-4-')) return '4';
  if (lower.includes('max-monday-') || lower.includes('max battle')) return 'max';
  return '5';
}

/**
 * Synthesizes clean, structured `SpecialEventDetails` directly from an `EventData` card
 * (Spotlight Hour, Raid Hour, Max Monday, Raid Rotation, GBL, Save-the-Date, Monthly Teaser,
 * Choose Your Path, Season, or GO Tour) with form-aware normal Pokémon artwork.
 */
export function buildSynthesizedEventDetails(event: EventData): SpecialEventDetails {
  const eventID = event.eventID;
  const extra = (event.extraData || {}) as Record<string, any>;

  const localizedName = event.localizedName || {
    cs: translateTextToCs(event.name) || event.name,
    en: event.name,
    ja: event.name,
    ru: event.name
  };

  const localizedBonuses = event.localizedBonuses || {
    cs: [],
    en: [],
    ja: [],
    ru: []
  };

  // Build structured bonuses from localizedBonuses (4 languages aligned by index)
  const maxBonusCount = Math.max(
    localizedBonuses.en?.length || 0,
    localizedBonuses.cs?.length || 0,
    localizedBonuses.ja?.length || 0,
    localizedBonuses.ru?.length || 0
  );
  const bonuses: SpecialEventDetails['bonuses'] = [];
  for (let i = 0; i < maxBonusCount; i++) {
    const en = localizedBonuses.en?.[i] || localizedBonuses.cs?.[i] || '';
    const cs = localizedBonuses.cs?.[i] || translateTextToCs(en) || en;
    const ja = localizedBonuses.ja?.[i] || en;
    const ru = localizedBonuses.ru?.[i] || en;
    if (!en && !cs) continue;
    bonuses.push({
      text: { cs, en, ja, ru },
      icon: inferBonusIcon(en || cs)
    });
  }

  const spawns: NonNullable<SpecialEventDetails['spawns']> = [];
  const raids: NonNullable<SpecialEventDetails['raids']> = [];

  // 1. Spotlight Hour -> featured wild spawn(s)
  if (extra.spotlight?.name) {
    const names = splitSpotlightPokemonNames(String(extra.spotlight.name));
    for (const pName of names) {
      if (/^unannounced$/i.test(pName) || /^\?+$/.test(pName)) continue;
      spawns.push({
        name: pName,
        image: resolveCleanPokemonSprite(pName, { isShiny: false }),
        isShinyAvailable: Boolean(extra.spotlight.canBeShiny),
        isHighPriority: true
      });
    }
  }

  // 2. Raid Hour & Raid Rotations -> raid boss list
  if (Array.isArray(extra.raidbattles?.bosses) && extra.raidbattles.bosses.length > 0) {
    const tier = inferSynthesizedRaidTier(eventID, event.name);
    const bossList = extra.raidbattles.bosses
      .filter((b: any) => b && typeof b.name === 'string' && b.name.trim().length > 0)
      .map((b: any) => ({
        name: b.name.trim(),
        image: resolveCleanPokemonSprite(b.name.trim(), { isShiny: false }),
        canBeShiny: Boolean(b.canBeShiny)
      }));
    if (bossList.length > 0) {
      raids.push({ tier, list: bossList });
    }
  }

  // 3. Max Mondays / Max Battles -> Max Battle boss list
  if (Array.isArray(extra.maxbattles?.bosses) && extra.maxbattles.bosses.length > 0) {
    const maxList = extra.maxbattles.bosses
      .filter((b: any) => b && typeof b.name === 'string' && b.name.trim().length > 0)
      .map((b: any) => ({
        name: b.name.trim(),
        image: resolveCleanPokemonSprite(b.name.trim(), { isShiny: false }),
        canBeShiny: Boolean(b.canBeShiny)
      }));
    if (maxList.length > 0) {
      const hasGmax = maxList.some((b: { name: string }) => /^(gigantamax|g-max)\s+/i.test(b.name));
      raids.push({ tier: hasGmax ? 'gigantamax' : 'max', list: maxList });
    }
  }

  // 4. Fallback: extract featured Pokémon explicitly mentioned in title / editorialSummary
  // (e.g. "Minior Shower", "Shadow Lugia", etc.) when structured extraData has no Pokémon yet
  if (spawns.length === 0 && raids.length === 0) {
    const titleText = `${event.name || ''} ${event.localizedName?.en || ''}`;
    const summaryText = event.editorialSummary?.en || '';
    const extracted = extractPokemonNamesFromText(titleText, 6);
    const fallbackExtracted =
      extracted.length > 0 ? extracted : extractPokemonNamesFromText(summaryText, 4);

    for (const pName of fallbackExtracted) {
      spawns.push({
        name: pName,
        image: resolveCleanPokemonSprite(pName, { isShiny: false }),
        isShinyAvailable: false,
        isHighPriority: true
      });
    }
  }

  const synthesized: SpecialEventDetails = normalizeSpecialEventDetailsQuality(
    {
      eventID,
      officialLink: event.link,
      localizedName,
      editorialSummary: event.editorialSummary,
      localizedBonuses,
      contentHash: event.contentHash,
      bonuses,
      debuts: [],
      spawns,
      eggs: [],
      research: [],
      raids,
      featuredAttacks: [],
      showcases: [],
      sourcesMerged: ['OfficialNews', 'ScheduleSynthesizer']
    },
    event
  );

  synthesized.highlights = evaluateEventMetaAndHighlights(synthesized, pokemonMetaDb, event.name);
  return synthesized;
}

/**
 * Automatically evaluates event data against meta databases and generates digest highlights and grind score.
 */
export function generateEventHighlights(
  details: SpecialEventDetails,
  eventName?: string
): { pveTopPicks: string[]; pvpTopPicks: string[]; mustDoBonuses: string[]; grindScore: 'S' | 'A' | 'B' | 'C' } {
  return evaluateEventMetaAndHighlights(details, pokemonMetaDb, eventName);
}

export async function scrapeEventDetails(
  eventID: string,
  link: string,
  name?: string,
  forceRescrape: boolean = false
): Promise<SpecialEventDetails | null> {
  if (!eventID) return null;

  const cacheMap: Record<string, any> = await loadEventDetailsCache().catch(() => ({}));
  const isSynthesizedCard =
    isSynthesizedScheduleEventId(eventID) || isParentScheduleContainerUrl(link, eventID);

  // Short-circuit synthesized schedule cards so they NEVER fetch or get clobbered by parent overview articles
  if (isSynthesizedCard) {
    const eventsList = await loadEventsListCache().catch(() => []);
    const matchedEvent = Array.isArray(eventsList)
      ? eventsList.find((e: any) => e && e.eventID === eventID)
      : null;

    const baseEvent: EventData = matchedEvent || {
      eventID,
      name: name || eventID,
      eventType: 'event',
      heading: 'Event',
      link: link || 'https://pokemongo.com/en/news',
      image: resolveCleanPokemonSprite(name || eventID, { isShiny: false }),
      start: null,
      end: null
    };

    const synthesized = buildSynthesizedEventDetails(baseEvent);
    cacheMap[eventID] = {
      details: synthesized,
      updatedAt: Date.now()
    };
    saveEventDetailsCache(cacheMap).catch(() => {});
    return synthesized;
  }

  if (
    !forceRescrape &&
    cacheMap[eventID] &&
    cacheMap[eventID].updatedAt &&
    Date.now() - cacheMap[eventID].updatedAt < 24 * 3600 * 1000 &&
    !isClobberedSynthesizedDetails(eventID, cacheMap[eventID].details)
  ) {
    return populateSpecialEventDetailsImages(cacheMap[eventID].details);
  }

  const {
    ingestSingleOfficialArticle,
    isOfficialArticleUrl
  } = await import('./ingest/officialNewsIngest');

  let officialLink: string | undefined = isOfficialArticleUrl(link) ? link : undefined;

  if (!officialLink) {
    try {
      const articles = await getNianticNewsListing();
      let matchedArticle: NianticArticle | undefined;

      if (name) {
        matchedArticle = articles.find(art => matchEventToArticle(name, art.title));
      }
      if (!matchedArticle) {
        matchedArticle = articles.find(art => matchSlugToTitle(eventID, art.title, art.href));
      }

      if (matchedArticle && isOfficialArticleUrl(matchedArticle.href)) {
        officialLink = matchedArticle.href;
      }
    } catch (err: any) {
      console.warn(`[scrapeEventDetails] Official news listing matching failed for ${eventID}: ${err.message}`);
    }
  }

  let officialResult: SpecialEventDetails | null = null;
  if (officialLink && isOfficialArticleUrl(officialLink)) {
    try {
      const ingested = await ingestSingleOfficialArticle(officialLink, eventID, {
        force: forceRescrape,
        skipIfCachedWithinMs: forceRescrape ? 0 : 12 * 60 * 60 * 1000,
        title: name
      });
      if (ingested?.details) {
        officialResult = ingested.details;
      }
    } catch (err: any) {
      console.warn(`[scrapeEventDetails] Official article ingest failed for ${eventID}: ${err.message}`);
    }
  }

  if (!officialResult && cacheMap[eventID]?.details) {
    return populateSpecialEventDetailsImages(cacheMap[eventID].details);
  }

  const mergedDetails = await mergeEventDetails(eventID, officialResult, null, officialLink);

  cacheMap[eventID] = {
    details: mergedDetails,
    updatedAt: Date.now()
  };
  saveEventDetailsCache(cacheMap).catch(() => {});

  return mergedDetails;
}

function getPokemonIconUrl(name: string, isShiny: boolean = false): string {
  return resolveCleanPokemonSprite(name, { isShiny });
}

export async function scrapeRaidBosses(
  scrapedEvents?: EventData[],
  options?: {
    forceRefreshExternal?: boolean;
    liveCommunityRaidsOverride?: Array<{ name: string; tier: string; canBeShiny?: boolean }>;
    eventDetailsOverride?: Record<string, SpecialEventDetails>;
    nowMs?: number;
  }
): Promise<ScrapedRaidBoss[]> {
  const {
    buildEventDetailsSnapshotMap,
    getMonthlySchedule,
    getRaidsRotation,
    saveRaidsRotation
  } = await import('./services/rotationManagerService');

  const nowMs = options?.nowMs ?? Date.now();
  const storedBosses: ScrapedRaidBoss[] = [...(await getRaidsRotation())];
  const eventsList = Array.isArray(scrapedEvents) && scrapedEvents.length > 0 ? scrapedEvents : [];

  // Load event details & monthly schedule so special global events (e.g. Celebration Events, Raid Days)
  // and monthly raid rotations contribute exact start/end timers.
  const [eventDetails, monthlySchedule] = await Promise.all([
    options?.eventDetailsOverride
      ? Promise.resolve(options.eventDetailsOverride)
      : eventsList.length > 0
        ? buildEventDetailsSnapshotMap(eventsList).catch(() => ({} as Record<string, SpecialEventDetails>))
        : Promise.resolve({} as Record<string, SpecialEventDetails>),
    getMonthlySchedule().catch(() => null)
  ]);

  // Fetch live upstream JSON (Pokébattler primary, pokemon-go-api fallback)
  let liveUpstream: {
    source: 'pokebattler' | 'pokemon-go-api' | 'cache' | 'override' | 'none';
    provider?: 'pokebattler' | 'pokemon-go-api' | 'override' | 'none';
    raids: Array<{
      name: string;
      tier: string;
      canBeShiny?: boolean;
      startTime?: string;
      endTime?: string;
    }>;
    upcomingRaids?: Array<{
      name: string;
      tier: string;
      canBeShiny?: boolean;
      startTime?: string;
      endTime?: string;
    }>;
  } = { source: 'none', provider: 'none', raids: [], upcomingRaids: [] };

  try {
    if (options?.liveCommunityRaidsOverride) {
      liveUpstream = {
        source: 'override',
        provider: 'override',
        raids: options.liveCommunityRaidsOverride,
        upcomingRaids: []
      };
    } else {
      const liveRes = await fetchLiveCommunityRaids({
        force: options?.forceRefreshExternal,
        nowMs
      });
      liveUpstream = {
        source: liveRes.source,
        provider: liveRes.provider,
        raids: liveRes.raids,
        upcomingRaids: liveRes.upcomingRaids || []
      };
    }
  } catch (err: any) {
    console.warn(`[scrapeRaidBosses] Error fetching live community raids: ${err.message}`);
  }

  // Run deterministic reconciliation: compares live JSON + active scheduled events against previous bosses,
  // auto-adds missing bosses, prunes expired bosses, and computes next transition timestamp.
  const { bosses: reconciledBosses, report } = reconcileRaidRotation({
    nowMs,
    previousBosses: storedBosses,
    liveUpstream,
    events: eventsList,
    eventDetails,
    monthlySchedule
  });

  // Ensure every boss has clean sprites & difficulty metadata
  const finalBosses: ScrapedRaidBoss[] = reconciledBosses.map(boss => {
    const diff = calculateRaidDifficulty(boss.name, boss.tier, boss.counters);
    return {
      ...boss,
      image: getPokemonIconUrl(boss.name),
      playersRecommended: boss.playersRecommended || diff.playersRecommended,
      difficultyTier: boss.difficultyTier || diff.difficultyTier,
      difficultyNotes: boss.difficultyNotes || diff.difficultyNotes,
      pokebattlerUrl: boss.pokebattlerUrl || diff.pokebattlerUrl
    };
  });

  const sortedBosses = sortRaidBossesDescending(finalBosses);

  // Persist reconciliation report & keep rotation store in sync so stale bosses (e.g. expired Megas)
  // never resurface from GCS/disk on subsequent cold starts.
  await saveLastRaidReconciliationReport(report).catch(() => {});

  if (report.added.length > 0 || report.removed.length > 0) {
    console.log(
      `[RaidReconciler] source=${report.upstreamSource} active=${report.activeCount} ` +
        `(+${report.added.length} added, -${report.removed.length} removed)` +
        (report.nextTransitionAt
          ? ` | next transition: ${report.nextTransitionAt} (${report.nextTransitionReason})`
          : '')
    );
  }

  if (sortedBosses.length > 0) {
    await saveRaidBossesCache(sortedBosses).catch(() => {});
    const isRealLiveOrScheduled =
      report.upstreamCount > 0 ||
      sortedBosses.some(b => b.rotationSource && b.rotationSource !== 'fallback');
    if (isRealLiveOrScheduled && !process.env.VITEST && process.env.NODE_ENV !== 'test') {
      await saveRaidsRotation(sortedBosses).catch(() => {});
    }
  }
  return sortedBosses;
}

export function calculateRaidDifficulty(
  bossName: string,
  tier: ScrapedRaidBoss['tier'],
  counters?: RaidCounters | null
): {
  playersRecommended: string;
  difficultyTier: 'solo' | 'duo' | 'trio' | 'group' | 'hard-group';
  difficultyNotes: { cs: string; en: string };
  pokebattlerUrl: string;
} {
  const isShadowTier = tier.startsWith('shadow-') || /^shadow\s+/i.test(bossName.trim());
  const baseForPokebattler = bossName
    .trim()
    .replace(/^shadow\s+/i, '')
    .replace(/^mega\s+(.+)$/i, '$1_MEGA')
    .replace(/^primal\s+(.+)$/i, '$1_PRIMAL')
    .replace(/^alolan\s+(.+)$/i, '$1_ALOLA_FORM')
    .replace(/^galarian\s+(.+)$/i, '$1_GALARIAN_FORM')
    .replace(/^hisuian\s+(.+)$/i, '$1_HISUIAN_FORM')
    .replace(/^paldean\s+(.+)$/i, '$1_PALDEA_FORM')
    .replace(/\s*\(female\)\s*$/i, '_FEMALE_FORM')
    .replace(/\s*\(male\)\s*$/i, '_MALE_FORM')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanName = isShadowTier
    ? `${baseForPokebattler.replace(/_FORM$/, '')}_SHADOW_FORM`
    : baseForPokebattler;
  let levelParam = 'RAID_LEVEL_5';
  if (tier === '1') levelParam = 'RAID_LEVEL_1';
  else if (tier === '3') levelParam = 'RAID_LEVEL_3';
  else if (tier === '4') levelParam = 'RAID_LEVEL_4';
  else if (tier === 'mega') levelParam = 'RAID_LEVEL_MEGA';
  else if (tier === '6' || tier === 'super-mega' || tier === 'primal') levelParam = 'RAID_LEVEL_6';
  else if (tier === 'shadow-1') levelParam = 'RAID_LEVEL_1_SHADOW';
  else if (tier === 'shadow-3') levelParam = 'RAID_LEVEL_3_SHADOW';
  else if (tier === 'shadow-5') levelParam = 'RAID_LEVEL_5_SHADOW';

  const pokebattlerUrl = `https://www.pokebattler.com/raids/defenders/${cleanName}/levels/${levelParam}/attackers/levels/40/strategies/CINEMATIC_ATTACK_WHEN_POSSIBLE/DEFENSE_RANDOM_MC`;
  const lower = bossName.toLowerCase().trim();

  // Tier 1 & Shadow Tier 1
  if (tier === '1' || tier === 'shadow-1') {
    return {
      playersRecommended: '1 hráč (Solo)',
      difficultyTier: 'solo',
      difficultyNotes: {
        cs: 'Velmi snadný raid. Zvládne 1 hráč s jakýmikoliv běžnými pokémony.',
        en: 'Very easy raid. Can be soloed by 1 player with any standard Pokémon.'
      },
      pokebattlerUrl
    };
  }

  // Shadow Tier 3 (enrages -> recommend 1-2 players with Purified Gems)
  if (tier === 'shadow-3') {
    return {
      playersRecommended: '1–2 hráči',
      difficultyTier: 'duo',
      difficultyNotes: {
        cs: 'Shadow 3★ bossové se během boje rozběsní (Enrage). Doporučujeme 2 hráče s Purified Gems nebo velmi silné L40+ countery pro sólo.',
        en: 'Shadow 3★ bosses become Enraged mid-battle. Recommend 2 players with Purified Gems, or top L40+ counters for a solo.'
      },
      pokebattlerUrl
    };
  }

  // Tier 3
  if (tier === '3') {
    if (lower.includes('shuckle') || lower.includes('blissey')) {
      return {
        playersRecommended: '2–3 hráči',
        difficultyTier: 'trio',
        difficultyNotes: {
          cs: 'Nezvykle vysoká obrana! Pro sólo vyžaduje špičkové pokémony na úrovni 40+.',
          en: 'Unusually high Defense! Requires top-tier Level 40+ counters for solo attempts.'
        },
        pokebattlerUrl
      };
    }
    return {
      playersRecommended: '1 hráč (Solo)',
      difficultyTier: 'solo',
      difficultyNotes: {
        cs: 'Vhodné pro 1 hráče s doporučenými countery na úrovni 30+.',
        en: 'Soloable by 1 player using recommended counters at Level 30+.'
      },
      pokebattlerUrl
    };
  }

  // 1. Extreme / 6-Star Raids (Primal, Super Mega, Mega Rayquaza, Mega Latios/Latias, Shadow Lugia, Shadow Mewtwo)
  if (
    tier === '6' ||
    tier === 'super-mega' ||
    tier === 'primal' ||
    lower.includes('primal') ||
    lower.includes('shadow lugia') ||
    lower.includes('shadow mewtwo') ||
    lower.includes('mega rayquaza') ||
    lower.includes('mega latios') ||
    lower.includes('mega latias')
  ) {
    return {
      playersRecommended: '5+ hráčů',
      difficultyTier: 'hard-group',
      difficultyNotes: {
        cs: 'Extrémně obtížný raid! Vyžaduje alespoň 5–8 hráčů s nejlepšími Mega evolucemi, Purified Gems a Party Play.',
        en: 'Extremely difficult raid! Recommend at least 5–8 players with Megas, Purified Gems, and Party Play.'
      },
      pokebattlerUrl
    };
  }

  // 2. High Defense / Tank Legendaries (Regis, Deoxys-Defense, Lugia, Cresselia)
  if (lower.includes('registeel') || lower.includes('regirock') || lower.includes('regice') || lower.includes('regigigas') || lower.includes('deoxys') || lower.includes('cresselia') || lower.includes('lugia') || lower.includes('armored mewtwo')) {
    return {
      playersRecommended: '3–5 hráčů',
      difficultyTier: 'group',
      difficultyNotes: {
        cs: 'Vysoká obrana (Defense stat)! Doporučujeme skupinu 3–5 hráčů s countery L35+.',
        en: 'High Defense stat! Recommend a group of 3–5 players with L35+ counters.'
      },
      pokebattlerUrl
    };
  }

  // 3. 4x Weakness 5-Star Bosses (Kartana, Rayquaza, Genesect, Heatran, Landorus, Guzzlord, Nihilego, Terrakion, Virizion, Moltres, Articuno)
  const is4xWeakness = lower.includes('kartana') || lower.includes('rayquaza') || lower.includes('landorus') || lower.includes('genesect') || lower.includes('heatran') || lower.includes('guzzlord') || lower.includes('nihilego') || lower.includes('terrakion') || lower.includes('virizion') || lower.includes('moltres') || lower.includes('articuno') || lower.includes('ho-oh');

  if (is4xWeakness) {
    return {
      playersRecommended: '1–2 hráči (Duo)',
      difficultyTier: 'duo',
      difficultyNotes: {
        cs: 'Tento boss má 4x typovou slabost! Dva hráči s countery L35+ ho porazí s velkou časovou rezervou. Pro pokročilé sólo vyžaduje Mega evoluce.',
        en: 'This boss has a 4x type weakness! Duoable with L35+ counters with plenty of time remaining.'
      },
      pokebattlerUrl
    };
  }

  // 4. Shadow 5-Star Raids (Raikou, Entei, Suicune, Zapdos etc.)
  if (tier === 'shadow-5' || lower.includes('shadow raikou') || lower.includes('shadow entei') || lower.includes('shadow suicune') || lower.includes('shadow zapdos')) {
    return {
      playersRecommended: '2–3 hráči (Trio)',
      difficultyTier: 'trio',
      difficultyNotes: {
        cs: 'Tento Shadow 5* raid je zvládnutelný ve 3 lidech (případně ve 2 se silnými Mega countery a Purified Gems).',
        en: 'This Shadow 5* raid is manageable with 3 players (or 2 with strong Megas and Purified Gems).'
      },
      pokebattlerUrl
    };
  }

  // 5. Regular Mega & Tier 4 Raids (Mega Charizard, Mega Lucario, Mega Gardevoir, Mega Tyranitar, Mega Swampert, Mega Gengar etc.)
  if (tier === 'mega' || tier === '4') {
    return {
      playersRecommended: '2–3 hráči',
      difficultyTier: 'trio',
      difficultyNotes: {
        cs: 'Zvládnutelné ve 2–3 hráčích se silnými countery a Mega evolucemi.',
        en: 'Manageable with 2–3 players using strong counters and Megas.'
      },
      pokebattlerUrl
    };
  }

  // 6. Standard 5-Star Legendary Raids (Xerneas, Yveltal, Dialga, Palkia, Reshiram, Zekrom, Kyurem, Giratina, Darkrai, Mewtwo, Kyogre, Groudon)
  return {
    playersRecommended: '2–3 hráči',
    difficultyTier: 'trio',
    difficultyNotes: {
      cs: 'Zvládnutelné ve 2–3 hráčích se silnými typovými countery L35+ a Mega evolucemi (ve 3-4 pro jistotu).',
      en: 'Manageable with 2–3 players using strong L35+ counters and Megas (3-4 for safety).'
    },
    pokebattlerUrl
  };
}

export async function scrapeRocketLineups(): Promise<{
  giovanni: RocketMember;
  leaders: RocketMember[];
  grunts: GruntData[];
}> {
  const { getRocketRotation } = await import('./services/rotationManagerService');
  const result = await getRocketRotation();
  await saveRocketLineupsCache(result).catch(() => {});
  return result;
}
