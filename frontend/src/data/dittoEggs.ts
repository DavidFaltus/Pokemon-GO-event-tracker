import { getOfficialArtworkUrl } from '../utils/imageResolver';

export interface DittoDisguise {
  name: string;
  image: string;
  types: string[];
  isShiny: boolean;
}

export interface EggHatch {
  name: string;
  image: string;
  isShinyAvailable: boolean;
  rarityTier: number; // 1 to 5
  cpMax?: number;
}

export interface EggPool {
  distance: string; // e.g. "2 km", "5 km", "7 km", "10 km", "12 km"
  color: string; // Hex color for styling
  contents: EggHatch[];
}

export const dittoDisguises: DittoDisguise[] = [
  // Original / Season disguises
  { name: 'Mankey', image: getOfficialArtworkUrl(56), types: ['fighting'], isShiny: true },
  { name: 'Growlithe', image: getOfficialArtworkUrl(58), types: ['fire'], isShiny: true },
  { name: 'Magnemite', image: getOfficialArtworkUrl(81), types: ['electric'], isShiny: true },
  { name: 'Voltorb', image: getOfficialArtworkUrl(100), types: ['electric'], isShiny: true },
  { name: 'Sentret', image: getOfficialArtworkUrl(161), types: ['normal'], isShiny: true },
  { name: 'Teddiursa', image: getOfficialArtworkUrl(216), types: ['normal'], isShiny: true },
  { name: 'Seedot', image: getOfficialArtworkUrl(273), types: ['grass'], isShiny: true },
  { name: 'Surskit', image: getOfficialArtworkUrl(283), types: ['bug', 'water'], isShiny: true },
  { name: 'Slakoth', image: getOfficialArtworkUrl(287), types: ['normal'], isShiny: true },
  { name: 'Whismur', image: getOfficialArtworkUrl(293), types: ['normal'], isShiny: true },
  { name: 'Duskull', image: getOfficialArtworkUrl(355), types: ['ghost'], isShiny: true },
  // Pokopia Event additions
  { name: 'Bulbasaur', image: getOfficialArtworkUrl(1), types: ['grass', 'poison'], isShiny: true },
  { name: 'Charmander', image: getOfficialArtworkUrl(4), types: ['fire'], isShiny: true },
  { name: 'Squirtle', image: getOfficialArtworkUrl(7), types: ['water'], isShiny: true },
  { name: 'Pikachu', image: getOfficialArtworkUrl(25), types: ['electric'], isShiny: true },
  { name: 'Hitmonchan', image: getOfficialArtworkUrl(107), types: ['fighting'], isShiny: true },
  { name: 'Marill', image: getOfficialArtworkUrl(183), types: ['water', 'fairy'], isShiny: true },
  { name: 'Drilbur', image: getOfficialArtworkUrl(529), types: ['ground'], isShiny: true },
  { name: 'Goomy', image: getOfficialArtworkUrl(704), types: ['dragon'], isShiny: true },
  { name: 'Combee', image: getOfficialArtworkUrl(415), types: ['bug', 'flying'], isShiny: true },
  { name: 'Scyther', image: getOfficialArtworkUrl(123), types: ['bug', 'flying'], isShiny: true },
  { name: 'Sudowoodo', image: getOfficialArtworkUrl(185), types: ['rock'], isShiny: true },
  { name: 'Timburr', image: getOfficialArtworkUrl(532), types: ['fighting'], isShiny: true },
];

export const eggPools: EggPool[] = [
  {
    distance: '2 km',
    color: '#4ade80', // Light Green
    contents: [
      { name: 'Exeggcute', image: getOfficialArtworkUrl(102), isShinyAvailable: true, rarityTier: 1, cpMax: 671 },
      { name: 'Pichu', image: getOfficialArtworkUrl(172), isShinyAvailable: true, rarityTier: 1, cpMax: 270 },
      { name: 'Cleffa', image: getOfficialArtworkUrl(173), isShinyAvailable: true, rarityTier: 1, cpMax: 383 },
      { name: 'Togepi', image: getOfficialArtworkUrl(175), isShinyAvailable: true, rarityTier: 1, cpMax: 375 },
      { name: 'Corphish', image: getOfficialArtworkUrl(341), isShinyAvailable: true, rarityTier: 1, cpMax: 703 },
      { name: 'Wynaut', image: getOfficialArtworkUrl(360), isShinyAvailable: true, rarityTier: 1, cpMax: 305 },
      { name: 'Larvesta', image: getOfficialArtworkUrl(636), isShinyAvailable: true, rarityTier: 4, cpMax: 855 },
    ],
  },
  {
    distance: '5 km',
    color: '#facc15', // Yellow
    contents: [
      { name: 'Riolu', image: getOfficialArtworkUrl(447), isShinyAvailable: true, rarityTier: 1, cpMax: 567 },
      { name: 'Mantyke', image: getOfficialArtworkUrl(458), isShinyAvailable: true, rarityTier: 1, cpMax: 713 },
      { name: 'Snom', image: getOfficialArtworkUrl(872), isShinyAvailable: false, rarityTier: 1, cpMax: 302 },
      { name: 'Indeedee (Male)', image: getOfficialArtworkUrl(876), isShinyAvailable: true, rarityTier: 1, cpMax: 1396 },
      { name: 'Indeedee (Female)', image: getOfficialArtworkUrl(10186), isShinyAvailable: true, rarityTier: 1, cpMax: 1370 },
      { name: 'Flittle', image: getOfficialArtworkUrl(955), isShinyAvailable: false, rarityTier: 1, cpMax: 401 },
      { name: 'Larvesta', image: getOfficialArtworkUrl(636), isShinyAvailable: true, rarityTier: 3, cpMax: 855 },
    ],
  },
  {
    distance: '5 km (Adventure Sync)',
    color: '#eab308', // Golden Yellow
    contents: [
      { name: 'Budew', image: getOfficialArtworkUrl(406), isShinyAvailable: true, rarityTier: 1, cpMax: 489 },
      { name: 'Chingling', image: getOfficialArtworkUrl(433), isShinyAvailable: true, rarityTier: 1, cpMax: 574 },
      { name: 'Sableye', image: getOfficialArtworkUrl(302), isShinyAvailable: true, rarityTier: 1, cpMax: 843 },
      { name: 'Tyrogue', image: getOfficialArtworkUrl(236), isShinyAvailable: true, rarityTier: 1, cpMax: 281 },
      { name: 'Happiny', image: getOfficialArtworkUrl(440), isShinyAvailable: true, rarityTier: 1, cpMax: 212 },
    ],
  },
  {
    distance: '7 km',
    color: '#f472b6', // Pink
    contents: [
      { name: 'Galarian Meowth', image: getOfficialArtworkUrl(10161), isShinyAvailable: true, rarityTier: 1, cpMax: 591 },
      { name: 'Galarian Corsola', image: getOfficialArtworkUrl(10173), isShinyAvailable: true, rarityTier: 1, cpMax: 855 },
      { name: 'Galarian Zigzagoon', image: getOfficialArtworkUrl(10174), isShinyAvailable: true, rarityTier: 1, cpMax: 290 },
      { name: 'Galarian Darumaka', image: getOfficialArtworkUrl(10176), isShinyAvailable: true, rarityTier: 1, cpMax: 823 },
      { name: 'Galarian Stunfisk', image: getOfficialArtworkUrl(10180), isShinyAvailable: true, rarityTier: 1, cpMax: 1235 },
      { name: 'Alolan Geodude', image: getOfficialArtworkUrl(10109), isShinyAvailable: true, rarityTier: 1, cpMax: 739 },
      { name: 'Alolan Diglett', image: getOfficialArtworkUrl(10105), isShinyAvailable: true, rarityTier: 1, cpMax: 389 },
    ],
  },
  {
    distance: '7 km ( Mateo Route )',
    color: '#ec4899', // Deep Pink
    contents: [
      { name: 'Galarian Corsola', image: getOfficialArtworkUrl(10173), isShinyAvailable: true, rarityTier: 1, cpMax: 855 },
      { name: 'Galarian Slowpoke', image: getOfficialArtworkUrl(10164), isShinyAvailable: true, rarityTier: 1, cpMax: 700 },
      { name: 'Hisuian Sneasel', image: getOfficialArtworkUrl(10235), isShinyAvailable: true, rarityTier: 1, cpMax: 1172 },
      { name: 'Hisuian Growlithe', image: getOfficialArtworkUrl(10229), isShinyAvailable: true, rarityTier: 1, cpMax: 755 },
      { name: 'Basculin (White Striped)', image: getOfficialArtworkUrl(10247), isShinyAvailable: true, rarityTier: 1, cpMax: 1194 },
    ],
  },
  {
    distance: '10 km',
    color: '#c084fc', // Purple
    contents: [
      { name: 'Mawile', image: getOfficialArtworkUrl(303), isShinyAvailable: true, rarityTier: 1, cpMax: 934 },
      { name: 'Absol', image: getOfficialArtworkUrl(359), isShinyAvailable: true, rarityTier: 1, cpMax: 1443 },
      { name: 'Honedge', image: getOfficialArtworkUrl(679), isShinyAvailable: true, rarityTier: 1, cpMax: 794 },
      { name: 'Charcadet', image: getOfficialArtworkUrl(935), isShinyAvailable: true, rarityTier: 1, cpMax: 418 },
      { name: 'Tinkatink', image: getOfficialArtworkUrl(957), isShinyAvailable: true, rarityTier: 1, cpMax: 491 },
      { name: 'Frigibax', image: getOfficialArtworkUrl(996), isShinyAvailable: true, rarityTier: 1, cpMax: 712 },
      { name: 'Larvesta', image: getOfficialArtworkUrl(636), isShinyAvailable: true, rarityTier: 3, cpMax: 855 },
    ],
  },
  {
    distance: '10 km (Adventure Sync)',
    color: '#a855f7', // Deep Purple
    contents: [
      { name: 'Druddigon', image: getOfficialArtworkUrl(621), isShinyAvailable: true, rarityTier: 1, cpMax: 1561 },
      { name: 'Toxel', image: getOfficialArtworkUrl(848), isShinyAvailable: true, rarityTier: 1, cpMax: 415 },
      { name: 'Bagon', image: getOfficialArtworkUrl(371), isShinyAvailable: true, rarityTier: 1, cpMax: 660 },
      { name: 'Drampa', image: getOfficialArtworkUrl(780), isShinyAvailable: true, rarityTier: 1, cpMax: 1665 },
      { name: 'Gible', image: getOfficialArtworkUrl(443), isShinyAvailable: true, rarityTier: 1, cpMax: 635 },
    ],
  },
  {
    distance: '12 km',
    color: '#f87171', // Red (Strange Egg)
    contents: [
      { name: 'Sandile', image: getOfficialArtworkUrl(551), isShinyAvailable: true, rarityTier: 1, cpMax: 592 },
      { name: 'Vullaby', image: getOfficialArtworkUrl(629), isShinyAvailable: true, rarityTier: 1, cpMax: 726 },
      { name: 'Shroodle', image: getOfficialArtworkUrl(944), isShinyAvailable: false, rarityTier: 1, cpMax: 531 },
      { name: 'Pancham', image: getOfficialArtworkUrl(674), isShinyAvailable: true, rarityTier: 1, cpMax: 850 },
      { name: 'Salandit', image: getOfficialArtworkUrl(757), isShinyAvailable: true, rarityTier: 1, cpMax: 641 },
      { name: 'Varoom', image: getOfficialArtworkUrl(965), isShinyAvailable: true, rarityTier: 1, cpMax: 650 },
    ],
  },
];
