import { findPokemonMeta } from './pokemonMeta';
import { getPokemonIconUrl, getOfficialArtworkUrl, LOCAL_POKEBALL_FALLBACK } from '../utils/imageResolver';
import type { Language } from './translations';
import type {
  BonusCategory,
  EventDaySchedule,
  EventScope,
  EventValueMeter,
  PokemonStatSnapshot,
  PriorityTarget,
  SpecialEventResearchRewardItem,
  SummaryArchetype,
} from '../types';

export type {
  BonusCategory,
  EventDaySchedule,
  EventScope,
  EventValueMeter,
  PokemonStatSnapshot,
  PriorityTarget,
  SpecialEventResearchRewardItem,
  SummaryArchetype,
};

export interface LocalizedString {
  cs: string;
  en: string;
  ja?: string;
  ru?: string;
}

export interface SpecialEventBonus {
  text: LocalizedString;
  icon: string;
  shortLabel?: Partial<Record<Language, string>>;
  valueBadge?: string;
  category?: BonusCategory;
  iconAsset?: string;
  tier?: 'free' | 'ticket' | 'deluxe';
}

export interface SpecialEventSpawn {
  name: string;
  image: string;
  isShinyAvailable?: boolean;
  isHighPriority?: boolean; // Highlight in UI if it's meta relevant
  habitat?: LocalizedString; // Optional habitat name (e.g. Forest, Meadow)
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventEgg {
  distance: string; // e.g. "2km", "7km", "10km"
  contents: {
    name: string;
    image: string;
    isShinyAvailable?: boolean;
    meta?: PokemonStatSnapshot;
  }[];
}

export interface SpecialEventResearch {
  task: LocalizedString;
  reward: string;
  image?: string;
  isShinyAvailable?: boolean;
  rewardItems?: SpecialEventResearchRewardItem[];
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventAttack {
  pokemonName: string;
  moveName: string;
  isEliteMove?: boolean;
  description?: LocalizedString;
  moveType?: string;
  pokemonImage?: string;
  acquisition?: 'evolve' | 'catch' | 'super-max' | 'tm';
}

export interface SpecialEventShowcase {
  pokemonName: string;
  pokemonImage?: string;
  description?: LocalizedString;
}

export interface SpecialEventPaidTicket {
  name?: LocalizedString;
  price?: string;
  bonuses?: SpecialEventBonus[];
}

export interface EventHighlights {
  pveTopPicks: string[];
  pvpTopPicks: string[];
  mustDoBonuses: string[];
  grindScore: 'S' | 'A' | 'B' | 'C';
  priorityTargets?: PriorityTarget[];
  valueMeter?: EventValueMeter;
}

export interface SpecialEventRaidBoss {
  name: string;
  image?: string;
  canBeShiny?: boolean;
  types?: string[];
  weaknesses?: string[];
  counters?: string[];
  cpRange?: string;
  boostedCpRange?: string;
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventRaidTier {
  tier: 'mega' | '5' | '3' | '1' | 'shadow' | 'primal' | 'dynamax' | string;
  list: SpecialEventRaidBoss[];
}

export interface SpecialEventGoPass {
  featuredEncounter?: string;
  canBeShiny?: boolean;
  deluxeHighlight?: Partial<Record<Language, string>>;
  ranks?: {
    rank: number;
    pointsRequired?: number;
    freeReward?: { name: string; image?: string };
    deluxeReward?: { name: string; image?: string };
  }[];
  milestones?: SpecialEventBonus[];
}

export interface SpecialEventDebut {
  name: LocalizedString;
  image: string;
  description: LocalizedString;
  debutKind?: 'species' | 'shiny' | 'costume' | 'mega' | 'shadow' | 'dynamax' | 'gigantamax';
  meta?: PokemonStatSnapshot;
}

export interface SpecialEventDetails {
  eventID: string;
  officialLink?: string;
  shortTagline?: Partial<Record<Language, string>>;
  summaryArchetype?: SummaryArchetype;
  scope?: EventScope;
  enrichmentVersion?: number;
  bonuses?: SpecialEventBonus[];
  spawns?: SpecialEventSpawn[];
  eggs?: SpecialEventEgg[];
  research?: SpecialEventResearch[];
  raids?: SpecialEventRaidTier[];
  debuts?: SpecialEventDebut[];
  featuredAttacks?: SpecialEventAttack[];
  showcases?: SpecialEventShowcase[];
  paidTicket?: SpecialEventPaidTicket;
  goPass?: SpecialEventGoPass;
  daySchedules?: EventDaySchedule[];
  highlights?: EventHighlights;
  sourcesMerged?: string[];
}

export const SPECIAL_EVENTS_DATABASE: Record<string, SpecialEventDetails> = {
  'pokemon-go-fest-2026-global': {
    eventID: 'pokemon-go-fest-2026-global',
    bonuses: [
      { text: { cs: '1/2 vzdálenost na líhnutí vajec', en: '1/2 Hatch Distance' }, icon: '🥚' },
      { text: { cs: 'Až 9 bezplatných Raid Passů z Gymů', en: 'Up to 9 free Raid Passes from Gyms' }, icon: '🎟️' },
      { text: { cs: 'Dvojnásobné bonbóny za chytání (Catch Candy)', en: '2x Catch Candy' }, icon: '🍬' },
      { text: { cs: 'Zvýšená šance na Shiny Pokémony', en: 'Increased Shiny rate' }, icon: '✨' },
      { text: { cs: 'Speciální 7km vejce s exkluzivním obsahem', en: 'Special 7km Eggs' }, icon: '🍳' },
    ],
    spawns: [
      // Meadow Habitat
      { name: 'Pikachu (Sun Crown)', image: getOfficialArtworkUrl(25), isShinyAvailable: true, habitat: { cs: 'Louka (Meadow)', en: 'Meadow' } },
      { name: 'Marill', image: getOfficialArtworkUrl(183), isShinyAvailable: true, habitat: { cs: 'Louka (Meadow)', en: 'Meadow' } },
      { name: 'Ralts', image: getOfficialArtworkUrl(280), isShinyAvailable: true, isHighPriority: true, habitat: { cs: 'Louka (Meadow)', en: 'Meadow' } },
      { name: 'Jangmo-o', image: getOfficialArtworkUrl(782), isShinyAvailable: true, isHighPriority: true, habitat: { cs: 'Louka (Meadow)', en: 'Meadow' } },
      // Mountain Habitat
      { name: 'Pikachu (Moon Crown)', image: getOfficialArtworkUrl(25), isShinyAvailable: true, habitat: { cs: 'Hory (Mountain)', en: 'Mountain' } },
      { name: 'Larvitar', image: getOfficialArtworkUrl(246), isShinyAvailable: true, isHighPriority: true, habitat: { cs: 'Hory (Mountain)', en: 'Mountain' } },
      { name: 'Bagon', image: getOfficialArtworkUrl(371), isShinyAvailable: true, isHighPriority: true, habitat: { cs: 'Hory (Mountain)', en: 'Mountain' } },
      { name: 'Carbink', image: getOfficialArtworkUrl(703), isShinyAvailable: true, isHighPriority: true, habitat: { cs: 'Hory (Mountain)', en: 'Mountain' } },
      // Forest Habitat
      { name: 'Scyther', image: getOfficialArtworkUrl(123), isShinyAvailable: true, habitat: { cs: 'Les (Forest)', en: 'Forest' } },
      { name: 'Beldum', image: getOfficialArtworkUrl(374), isShinyAvailable: true, isHighPriority: true, habitat: { cs: 'Les (Forest)', en: 'Forest' } },
      { name: 'Phantump', image: getOfficialArtworkUrl(708), isShinyAvailable: true, habitat: { cs: 'Les (Forest)', en: 'Forest' } },
    ],
    raids: [
      {
        tier: 'mega',
        list: [
          { name: 'Mega Rayquaza', canBeShiny: true, types: ['Dragon', 'Flying'], weaknesses: ['Ice', 'Rock', 'Dragon', 'Fairy'] },
          { name: 'Mega Lucario', canBeShiny: true, types: ['Fighting', 'Steel'], weaknesses: ['Fire', 'Fighting', 'Ground'] },
          { name: 'Mega Garchomp', canBeShiny: true, types: ['Dragon', 'Ground'], weaknesses: ['Ice', 'Dragon', 'Fairy'] },
        ],
      },
      {
        tier: '5',
        list: [
          { name: 'Necrozma (Dusk Mane)', canBeShiny: true, types: ['Psychic', 'Steel'], weaknesses: ['Fire', 'Dark', 'Ghost', 'Ground'] },
          { name: 'Necrozma (Dawn Wings)', canBeShiny: true, types: ['Psychic', 'Ghost'], weaknesses: ['Ghost', 'Dark'] },
        ],
      },
    ],
    eggs: [
      {
        distance: '7km',
        contents: [
          { name: 'Larvesta', image: getOfficialArtworkUrl(636), isShinyAvailable: true },
          { name: 'Jangmo-o', image: getOfficialArtworkUrl(782), isShinyAvailable: true },
          { name: 'Carbink', image: getOfficialArtworkUrl(703) },
        ],
      },
    ],
    debuts: [
      {
        name: { cs: 'Marshadow', en: 'Marshadow' },
        image: getOfficialArtworkUrl(802),
        description: { cs: 'Speciální výzkum zpřístupní mýtického Pokémona Marshadow', en: 'Special Research unlocks the Mythical Pokémon Marshadow' },
      },
      {
        name: { cs: 'Necrozma (Dusk Mane & Dawn Wings)', en: 'Necrozma (Dusk Mane & Dawn Wings)' },
        image: getOfficialArtworkUrl(10155),
        description: { cs: 'Fúzování pomocí Solgaleo/Lunala energie', en: 'Fusion using Solar/Lunar energy debuts globally' },
      },
    ],
    research: [
      { task: { cs: 'Protoč 10 Pokéstopů', en: 'Spin 10 PokéStops' }, reward: 'Carbink Encounter', isShinyAvailable: true },
      { task: { cs: 'Vyhraj 3 Raidy', en: 'Win 3 Raids' }, reward: 'Jangmo-o Encounter', isShinyAvailable: true },
    ],
  },
  'flying-taxi-2026': {
    eventID: 'flying-taxi-2026',
    bonuses: [
      { text: { cs: '2x Zkušenosti (XP) za chycení létajících Pokémonů', en: '2x Catch XP for Flying-type Pokémon' }, icon: '⚡' },
      { text: { cs: '1/2 vzdálenost na vylíhnutí 2km vajec', en: '1/2 Hatch Distance for 2km eggs' }, icon: '🥚' },
    ],
    spawns: [
      { name: 'Rookidee', image: getOfficialArtworkUrl(821), isShinyAvailable: true },
      { name: 'Skarmory', image: getOfficialArtworkUrl(227), isShinyAvailable: true, isHighPriority: true },
      { name: 'Aerodactyl', image: getOfficialArtworkUrl(142), isShinyAvailable: true, isHighPriority: true },
      { name: 'Noibat', image: getOfficialArtworkUrl(714), isShinyAvailable: true },
      { name: 'Pidgey', image: getOfficialArtworkUrl(16), isShinyAvailable: true },
    ],
    eggs: [
      {
        distance: '2km',
        contents: [
          { name: 'Rookidee', image: getOfficialArtworkUrl(821), isShinyAvailable: true },
          { name: 'Zubat', image: getOfficialArtworkUrl(41), isShinyAvailable: true },
          { name: 'Noibat', image: getOfficialArtworkUrl(714), isShinyAvailable: true },
        ],
      },
    ],
    debuts: [
      {
        name: { cs: 'Shiny Rookidee', en: 'Shiny Rookidee' },
        image: getOfficialArtworkUrl(821, true),
        description: { cs: 'Poprvé ve hře lze chytit zářivou (Shiny) verzi Rookidee!', en: 'Shiny Rookidee family debuts in Pokémon GO!' },
      },
    ],
    research: [
      { task: { cs: 'Chyť 10 Pokémonů létajícího typu', en: 'Catch 10 Flying-type Pokémon' }, reward: 'Rookidee Encounter', isShinyAvailable: true },
      { task: { cs: 'Evolvuj 3 Pokémony', en: 'Evolve 3 Pokémon' }, reward: 'Pidgeot Mega Energy x50' },
    ],
  },
  'road-of-legends-2026': {
    eventID: 'road-of-legends-2026',
    bonuses: [
      { text: { cs: 'Až 2 bezplatné Raid Passy denně z Gymů', en: 'Up to 2 free Raid Passes daily from Gyms' }, icon: '🎟️' },
      { text: { cs: 'Garantované Candy XL za tradování (od Lvl 31)', en: 'Guaranteed Candy XL for trading (Lvl 31+)' }, icon: '🍬' },
      { text: { cs: 'Zrušen denní limit na Remote Raidy (6.–12. července)', en: 'No Remote Raid Pass limit (July 6–12)' }, icon: '📡' },
      { text: { cs: 'Možnost naučit Origin Forme Dialgu / Palkiu jejich podpisové útoky pomocí Elite Charged TM!', en: 'Origin Forme Dialga & Palkia can learn Roar of Time / Spacial Rend using Elite Charged TM!' }, icon: '⚔️' },
      { text: { cs: 'Šance na získání speciálních suvenýrových pozadí z 5*, Primal a Mega raidů', en: 'Chance to receive special souvenir backgrounds from 5-star, Primal, and Mega raids' }, icon: '🖼️' },
    ],
    debuts: [
      {
        name: { cs: 'Origin Forme Dialga / Palkia signature moves', en: 'Origin Forme Dialga / Palkia signature moves' },
        image: getOfficialArtworkUrl(10245),
        description: {
          cs: 'Během tohoto eventu můžete použít Elite Charged TM k naučení Roar of Time / Spacial Rend u Origin forem Dialgy a Palkii!',
          en: 'During this event, use an Elite Charged TM to teach Roar of Time / Spacial Rend to Origin Forme Dialga and Palkia!',
        },
      },
    ],
  },
  'go-pass-june-2026': {
    eventID: 'go-pass-june-2026',
    bonuses: [
      { text: { cs: 'Sbírejte GO body za aktivity: Chytání (5 b.), Líhnutí (40 b.), Raidy (100 b.)', en: 'Earn GO Points: Catch (5 pts), Hatch (40 pts), Raid (100 pts)' }, icon: '⭐' },
      { text: { cs: 'Odměna za 100. úroveň: Setkání s Lugia!', en: 'Rank 100 Reward: Encounter with Lugia!' }, icon: '👾' },
      { text: { cs: 'Deluxe verze obsahuje extra časový inkubátor s neomezeným použitím do 14. července!', en: 'Deluxe track rewards include a Timed Incubator with unlimited uses until July 14!' }, icon: '🥚' },
      { text: { cs: 'Deluxe verze zvyšuje kapacitu dárků a dropy z PokéStopů', en: 'Deluxe track upgrades gift capacity and PokéStop drop limits' }, icon: '🎁' },
    ],
  },
  'skarmory-super-mega-raid-day-2026': {
    eventID: 'skarmory-super-mega-raid-day-2026',
    bonuses: [
      { text: { cs: 'Až 6 bezplatných Raid Passů denně z protáčení fotodisků Gymů během akce', en: 'Receive up to 6 free Raid Passes by spinning Gym Photo Discs' }, icon: '🎟️' },
      { text: { cs: 'Zvýšená šance na chycení Shiny Skarmory', en: 'Increased chance of encountering Shiny Skarmory' }, icon: '✨' },
      { text: { cs: 'Navýšení denního limitu na Remote Raidy na 20 (26.6. 17:00 PDT – 27.6. 20:00 PDT)', en: 'Remote Raid Pass limit increased to 20 (Friday, June 26, at 5:00 p.m. PDT to Saturday, June 27, at 8:00 p.m. PDT)' }, icon: '📡' },
      { text: { cs: 'Držitelé vstupenky (4.99 USD): +8 bezplatných Raid Passů (celkem 14), vyšší šance na Rare Candy XL z raidů, o 5 000 XP a 5 000 Stardust více z raidů', en: 'Ticket holders (US$4.99) get: +8 free Raid Passes (14 total), increased chance of Rare Candy XL from raids, 5,000 extra XP, and 5,000 extra Stardust from raids' }, icon: '🎫' },
    ],
    debuts: [
      {
        name: { cs: 'Mega Skarmory', en: 'Mega Skarmory' },
        image: getOfficialArtworkUrl(227),
        description: { cs: 'Debut Mega Skarmory v Super Mega Raidech! Chycený Skarmory bude mít odemčený Mega Level 1.', en: 'Mega Skarmory debuts in Super Mega Raids! Caught Skarmory will have Mega Level 1 unlocked.' },
      },
    ],
    research: [
      { task: { cs: 'Exkluzivní časově omezený výzkum', en: 'Event Timed Research' }, reward: 'Premium Battle Pass & Houndoom encounter' },
    ],
  },
  'flying-taxi-taken-over-2026': {
    eventID: 'flying-taxi-taken-over-2026',
    bonuses: [
      { text: { cs: 'Team GO Rocket se objevuje častěji u Pokéstopů a v balónech (každé 2 hodiny)', en: 'Team GO Rocket will appear more frequently at PokéStops and in balloons (every 2 hours)' }, icon: '🎈' },
      { text: { cs: 'Lze použít Charged TM k zapomenutí útočného útoku Frustration u Shadow Pokémonů', en: 'You can use a Charged TM to help a Shadow Pokémon forget the Charged Attack Frustration' }, icon: '🟣' },
      { text: { cs: 'Pokémoni chycení v 1-hvězdičkových a 3-hvězdičkových Shadow raidech budou mít větší rozptyl IV statů (Attack, Defense, HP)', en: 'Pokémon caught via 1-star and 3-star Shadow Raids will have a wider variance of Attack, Defense, and HP stats' }, icon: '💀' },
      { text: { cs: 'GO Pass: Flying Taxi (zdarma) přináší Super Rocket Radar na chycení Shadow Reshirama, Mysterious Components a Shadow Shardy', en: 'GO Pass: Flying Taxi (free) offers a Super Rocket Radar to encounter Shadow Reshiram, Mysterious Components, and Shadow Shards' }, icon: '🎟️' },
    ],
    debuts: [
      {
        name: { cs: 'Shadow Reshiram', en: 'Shadow Reshiram' },
        image: getOfficialArtworkUrl(643),
        description: { cs: 'Giovanni přichází s Shadow Reshiram (může být i Shiny)! Porazte ho pomocí Super Rocket Radaru z GO Passu.', en: 'Defeat Giovanni using the Super Rocket Radar from the GO Pass to rescue Shadow Reshiram (can be Shiny)!' },
      },
    ],
    spawns: [
      { name: 'Shadow Seel', image: getOfficialArtworkUrl(86), isShinyAvailable: true, isHighPriority: true },
      { name: 'Shadow Hoothoot', image: getOfficialArtworkUrl(163), isShinyAvailable: true },
      { name: 'Shadow Noibat', image: getOfficialArtworkUrl(714), isShinyAvailable: true, isHighPriority: true },
      { name: 'Shadow Rookidee', image: getOfficialArtworkUrl(821), isShinyAvailable: true, isHighPriority: true },
    ],
    research: [
      { task: { cs: 'Tematické úkoly ve Field Research', en: 'Event Field Research Tasks' }, reward: 'Fast TM / Charged TM / Mysterious Component' },
    ],
  },
};

/**
 * Returns ONLY exact-ID curated special event metadata from SPECIAL_EVENTS_DATABASE.
 * Never triggers wildcard pattern fallbacks.
 */
export function getExactSpecialEventDetails(eventID: string): SpecialEventDetails | null {
  if (!eventID) return null;
  return SPECIAL_EVENTS_DATABASE[eventID] || null;
}

/**
 * Returns wildcard-generated fallback metadata for common event archetypes
 * (GO Pass, GO Fest, Anniversary, Rocket, Community Day).
 * Should ONLY be used as a fallback when no live/SSG event-details exist.
 */
export function getWildcardSpecialEventDetails(eventID: string, eventName: string): SpecialEventDetails | null {
  const cleanID = (eventID || '').toLowerCase();
  const safeName = eventName || '';

  // GO Pass Wildcard
  if (cleanID.includes('go-pass') || safeName.toLowerCase().includes('go pass')) {
    return {
      eventID,
      bonuses: [
        {
          text: {
            cs: 'Získávejte GO body za chytání (5 b.), líhnutí (40 b.) a raidy (100 b.)',
            en: 'Earn GO Points: Catch (5 pts), Hatch (40 pts), Raid (100 pts)',
            ja: '捕獲（5pt）・孵化（40pt）・レイド（100pt）でGOポイントを獲得',
            ru: 'Получайте очки GO: поимка (5), вылупление (40), рейды (100)',
          },
          icon: '⭐',
        },
        {
          text: {
            cs: 'Odměna za 100. úroveň: Setkání s hlavním Legendárním Pokémonem',
            en: 'Rank 100 Reward: Encounter with a featured Legendary Pokémon',
            ja: 'ランク100報酬：注目の伝説のポケモンと出会える',
            ru: 'Награда 100 ранга: встреча с главным легендарным покемоном',
          },
          icon: '👾',
        },
        {
          text: {
            cs: 'Deluxe verze: Extra časový inkubátor a zvýšené dárkové limity',
            en: 'Deluxe Pass: Extra Timed Incubator & upgraded gift limits',
            ja: 'デラックスパス：追加ふかそうち＆ギフト上限アップ',
            ru: 'Deluxe-пропуск: дополнительный инкубатор и повышенные лимиты подарков',
          },
          icon: '🎁',
        },
      ],
    };
  }

  // Go Fest Wildcard
  if (cleanID.includes('go-fest') || safeName.toLowerCase().includes('go fest')) {
    return {
      eventID,
      bonuses: [
        { text: { cs: 'Až 9 bezplatných Raid Passů z Gymů', en: 'Up to 9 free Raid Passes from Gyms' }, icon: '🎟️' },
        { text: { cs: 'Dvojnásobné bonbóny za chytání', en: '2x Catch Candy' }, icon: '🍬' },
        { text: { cs: 'Zvýšená šance na Shiny Pokémony', en: 'Increased Shiny rate' }, icon: '✨' },
      ],
      debuts: [
        {
          name: { cs: 'Mýtický Pokémon / Fúze', en: 'Mythical Pokémon / Fusion' },
          image: getOfficialArtworkUrl(802),
          description: { cs: 'Exkluzivní výzkum a raidové debuty', en: 'Exclusive research and raid debuts' },
        },
      ],
    };
  }

  // Anniversary Wildcard (e.g. 10th Anniversary)
  if (cleanID.includes('anniversary') || cleanID.includes('vyroci') || safeName.toLowerCase().includes('anniversary') || safeName.toLowerCase().includes('výročí')) {
    return {
      eventID,
      bonuses: [
        { text: { cs: 'Zvýšená šance na Lucky Trade', en: 'Increased Lucky Trade chance' }, icon: '🤝' },
        { text: { cs: 'Častější výskyt Star Starter Pokémonů', en: 'Starter Pokémon spawning more often' }, icon: '⭐' },
        { text: { cs: 'Speciální časově omezený výzkum k výročí', en: 'Special Anniversary Timed Research' }, icon: '⏱️' },
      ],
      spawns: [
        { name: 'Bulbasaur', image: getOfficialArtworkUrl(1), isShinyAvailable: true },
        { name: 'Charmander', image: getOfficialArtworkUrl(4), isShinyAvailable: true, isHighPriority: true },
        { name: 'Squirtle', image: getOfficialArtworkUrl(7), isShinyAvailable: true },
        { name: 'Pikachu (Party Hat)', image: getOfficialArtworkUrl(25), isShinyAvailable: true, isHighPriority: true },
      ],
      debuts: [
        {
          name: { cs: 'Speciální kostýmový Pikachu', en: 'Special costume Pikachu' },
          image: getOfficialArtworkUrl(25),
          description: { cs: 'Exkluzivní výroční Pikachu debutuje ve hře', en: 'Exclusive anniversary Pikachu makes its debut' },
        },
      ],
    };
  }

  // Generic Event Smart Scanner (based on name text)
  if (cleanID.includes('rocket') || safeName.toLowerCase().includes('rocket') || safeName.toLowerCase().includes('takeover') || cleanID.includes('taken-over') || safeName.toLowerCase().includes('taken over')) {
    return {
      eventID,
      bonuses: [
        { text: { cs: 'Lze zapomenout útok Frustration pomocí Charged TM', en: 'Remove Frustration with a Charged TM' }, icon: '🟣' },
        { text: { cs: 'Častější balóny Team GO Rocket (každé 3 hodiny)', en: 'Team GO Rocket balloons appear every 3 hours' }, icon: '🎈' },
      ],
    };
  }

  // Community Day Wildcard Scanner
  if (cleanID.includes('community-day') || cleanID.includes('communityday') || safeName.toLowerCase().includes('community day')) {
    let featuredPokemon = 'Featured Pokémon';
    const cdMatch = safeName.match(/([A-Za-z-'\s]+?)\s+(?:Community\s+Day|Classic)/i);
    if (cdMatch) {
      featuredPokemon = cdMatch[1].trim();
    } else {
      featuredPokemon = safeName.replace(/community\s*day/gi, '').replace(/classic/gi, '').trim();
    }

    const meta = findPokemonMeta(featuredPokemon);
    const evolution = meta ? meta.evolution : featuredPokemon;
    const dexImage = getPokemonImage(featuredPokemon);

    let specialMove = '';
    let catchBonus = { cs: '3× XP za chycení Pokémona', en: '3× Catch XP' };

    if (featuredPokemon.toLowerCase() === 'frigibax' || safeName.toLowerCase().includes('frigibax')) {
      specialMove = 'Glaive Rush (Charged Move)';
      catchBonus = { cs: '3× Stardust za chycení Pokémona', en: '3× Catch Stardust' };
    } else if (featuredPokemon.toLowerCase() === 'bagon' || safeName.toLowerCase().includes('bagon')) {
      specialMove = 'Outrage (Charged Move)';
      catchBonus = { cs: '3× XP za chycení Pokémona', en: '3× Catch XP' };
    } else if (featuredPokemon.toLowerCase() === 'beldum' || safeName.toLowerCase().includes('beldum')) {
      specialMove = 'Meteor Mash (Charged Move)';
      catchBonus = { cs: '1/4 Hatch Distance na vejce', en: '1/4 Hatch Distance' };
    } else if (featuredPokemon.toLowerCase() === 'goomy' || safeName.toLowerCase().includes('goomy')) {
      specialMove = 'Thunder Punch (Charged Move)';
      catchBonus = { cs: '2× Candy za chycení Pokémona', en: '2× Catch Candy' };
    }

    const specialMoveTextCs = specialMove
      ? `Vyviňte Arctibax/druhou fázi na ${evolution} během eventu nebo do 5 hodin po něm a získá exkluzivní útok: ${specialMove}.`
      : `Vyviňte druhou fázi na ${evolution} během eventu nebo do 5 hodin po něm a získá exkluzivní útok (Special Charged Attack).`;

    const specialMoveTextEn = specialMove
      ? `Evolve second stage into ${evolution} during the event or up to 5 hours after to get the exclusive featured move: ${specialMove}.`
      : `Evolve second stage into ${evolution} during the event or up to 5 hours after to get the exclusive featured move.`;

    const details: SpecialEventDetails = {
      eventID,
      bonuses: [
        { text: { cs: specialMoveTextCs, en: specialMoveTextEn }, icon: '⚔️' },
        { text: catchBonus, icon: '🎁' },
        { text: { cs: '2× Candy za chycení Pokémona a 2× šance na XL Candy (od Lvl 31)', en: '2× Catch Candy & 2× chance for XL Candy (Lvl 31+)' }, icon: '🍬' },
        { text: { cs: 'Incense a Lure moduly aktivované během eventu trvají 3 hodiny', en: 'Incense & Lure Modules activated during the event last 3 hours' }, icon: '⏱️' },
        { text: { cs: '1 dodatečný Special Trade (max 2 denně) a o 50% méně stardustu na tradování (do 22:00)', en: '1 extra Special Trade (max 2/day) & 50% less Stardust for Trades (until 10 PM)' }, icon: '🤝' },
        { text: { cs: '5× překvapení z fotky (Snapshot photobomb)', en: '5× surprise encounters from snapshots' }, icon: '📸' },
      ],
      spawns: [
        {
          name: featuredPokemon,
          image: dexImage,
          isShinyAvailable: true,
          isHighPriority: true,
        },
      ],
      debuts: [
        {
          name: { cs: `Shiny ${featuredPokemon}`, en: `Shiny ${featuredPokemon}` },
          image: dexImage,
          description: {
            cs: `Máte šanci chytit Shiny ${featuredPokemon} se zvýšeným poměrem ~1:25!`,
            en: `High chance of encountering Shiny ${featuredPokemon} with boosted rates (~1 in 25)!`,
          },
        },
      ],
      research: [
        {
          task: { cs: `Chyť 3 ${featuredPokemon}`, en: `Catch 3 ${featuredPokemon}` },
          reward: `${featuredPokemon} Encounter / Stardust / Great Balls`,
          isShinyAvailable: true,
        },
      ],
      eggs: [
        {
          distance: '2km',
          contents: [
            { name: featuredPokemon, image: dexImage, isShinyAvailable: true },
          ],
        },
      ],
    };

    const secondStage = meta
      ? meta.name === 'Frigibax'
        ? 'Arctibax'
        : meta.name === 'Bagon'
        ? 'Shelgon'
        : meta.name === 'Beldum'
        ? 'Metang'
        : meta.name === 'Goomy'
        ? 'Sliggoo'
        : 'druhou fázi'
      : 'druhou fázi';
    details.debuts?.push({
      name: {
        cs: `Speciální 4-hvězdičkové Raidy (${secondStage})`,
        en: `Special 4-Star Raids (${secondStage})`,
      },
      image: getPokemonImage(secondStage),
      description: {
        cs: `Od 17:00 do 22:00 probíhají 4* raidy. Po jejich poražení se v okolí Gymu na 30 minut zvýší výskyt ${featuredPokemon} se stejnou shiny šancí.`,
        en: `From 5:00 PM to 10:00 PM, fight ${secondStage} in 4-star raids. Defeating it spawns ${featuredPokemon} nearby for 30 minutes.`,
      },
    });

    return details;
  }

  return null;
}

function hasAnyEventDetailsContent(d?: SpecialEventDetails | null): boolean {
  if (!d || typeof d !== 'object') return false;
  return Boolean(
    (Array.isArray(d.bonuses) && d.bonuses.length > 0) ||
    (Array.isArray(d.spawns) && d.spawns.length > 0) ||
    (Array.isArray(d.raids) && d.raids.length > 0) ||
    (Array.isArray(d.eggs) && d.eggs.length > 0) ||
    (Array.isArray(d.research) && d.research.length > 0) ||
    (Array.isArray(d.debuts) && d.debuts.length > 0) ||
    (Array.isArray(d.featuredAttacks) && d.featuredAttacks.length > 0) ||
    (Array.isArray(d.showcases) && d.showcases.length > 0) ||
    d.paidTicket ||
    d.goPass ||
    d.highlights
  );
}

/**
 * Resolves event details with strict data precedence:
 * 1. Exact-ID curated entries in SPECIAL_EVENTS_DATABASE (merged with live/SSG so live populated arrays win and curated fields fill gaps)
 * 2. Live / SSG event details (`event-details.json` / `/api/events/:id/details`)
 * 3. Wildcard fallbacks (ONLY when neither live/SSG nor exact-ID details exist)
 */
export function resolveSpecialEventDetails(
  eventID: string,
  eventName: string,
  liveOrSsrDetails?: SpecialEventDetails | null
): SpecialEventDetails | null {
  const exact = getExactSpecialEventDetails(eventID);
  const hasLive = hasAnyEventDetailsContent(liveOrSsrDetails);

  if (hasLive && liveOrSsrDetails) {
    if (!exact) return liveOrSsrDetails;
    return {
      ...exact,
      ...liveOrSsrDetails,
      bonuses: liveOrSsrDetails.bonuses?.length ? liveOrSsrDetails.bonuses : exact.bonuses,
      spawns: liveOrSsrDetails.spawns?.length ? liveOrSsrDetails.spawns : exact.spawns,
      raids: liveOrSsrDetails.raids?.length ? liveOrSsrDetails.raids : exact.raids,
      eggs: liveOrSsrDetails.eggs?.length ? liveOrSsrDetails.eggs : exact.eggs,
      research: liveOrSsrDetails.research?.length ? liveOrSsrDetails.research : exact.research,
      debuts: liveOrSsrDetails.debuts?.length ? liveOrSsrDetails.debuts : exact.debuts,
      featuredAttacks: liveOrSsrDetails.featuredAttacks?.length ? liveOrSsrDetails.featuredAttacks : exact.featuredAttacks,
      showcases: liveOrSsrDetails.showcases?.length ? liveOrSsrDetails.showcases : exact.showcases,
      paidTicket: liveOrSsrDetails.paidTicket || exact.paidTicket,
      goPass: liveOrSsrDetails.goPass || exact.goPass,
      daySchedules: liveOrSsrDetails.daySchedules?.length ? liveOrSsrDetails.daySchedules : exact.daySchedules,
      highlights: liveOrSsrDetails.highlights || exact.highlights,
    };
  }

  if (exact) {
    return exact;
  }

  return getWildcardSpecialEventDetails(eventID, eventName);
}

/**
 * Returns special event metadata if found (exact match first, then wildcard fallback).
 * Prefer `resolveSpecialEventDetails(eventID, eventName, liveDetails)` whenever live/SSG details may exist.
 */
export function getSpecialEventDetails(eventID: string, eventName: string): SpecialEventDetails | null {
  return getExactSpecialEventDetails(eventID) || getWildcardSpecialEventDetails(eventID, eventName);
}

export function getPokemonImage(name: string): string {
  if (!name) return LOCAL_POKEBALL_FALLBACK;
  return getPokemonIconUrl(name);
}
