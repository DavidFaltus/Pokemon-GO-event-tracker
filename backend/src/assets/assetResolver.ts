import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { loadVerifiedImagesCache, saveVerifiedImagesCache } from '../storage';

let verifiedImagesMemoryCache: Record<string, string> | null = null;
let speciesDexIdMapCache: Record<string, number> | null = null;

export const DEFAULT_SPRITES_CDN_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
export const LOCAL_POKEBALL_FALLBACK = '/images/items/poke-ball.svg';

export const PROHIBITED_ASSET_HOST_RE = /img\.pokemondb\.net|cdn\.leekduck\.com|leekduck\.com|local\.pokemon\.jp\/img|static\.wikia\.nocookie\.net|ZeChrales|PogoAssets|PokeMiners|pokemon-go-api\/assets|duiker101|pokemongohub\.net|images\.unsplash\.com/i;

export function isProhibitedAssetUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return PROHIBITED_ASSET_HOST_RE.test(url);
}

export function isSafeCustomAssetUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (PROHIBITED_ASSET_HOST_RE.test(trimmed)) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface CustomCostumeEntry {
  key: string;
  dexId: number;
  costumeSlug: string;
  label?: string;
  imageUrl: string;
  shinyImageUrl?: string;
  debutEvent?: string;
  updatedAt: string;
}

let customCostumeOverridesMap: Record<string, CustomCostumeEntry> = {};

export function normalizeCostumeSlug(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/✨/g, '')
    .replace(/^(?:wearing|with)\s+/i, '')
    .replace(/^(?:a|an|the)\s+/i, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildCostumeKey(dexId: number, costumeSlug: string): string {
  return `${dexId}:${normalizeCostumeSlug(costumeSlug)}`;
}

export function setCustomCostumeOverrides(entries: Record<string, CustomCostumeEntry> | null | undefined): void {
  const next: Record<string, CustomCostumeEntry> = {};
  if (entries && typeof entries === 'object') {
    for (const [rawKey, entry] of Object.entries(entries)) {
      if (!entry || typeof entry !== 'object') continue;
      if (!entry.imageUrl || !isSafeCustomAssetUrl(entry.imageUrl)) continue;
      const safeShiny = entry.shinyImageUrl && isSafeCustomAssetUrl(entry.shinyImageUrl)
        ? entry.shinyImageUrl.trim()
        : undefined;
      const normalizedSlug = normalizeCostumeSlug(entry.costumeSlug || rawKey.split(':')[1] || '');
      const dexId = Number(entry.dexId);
      if (!Number.isFinite(dexId) || dexId <= 0 || !normalizedSlug) continue;
      const key = buildCostumeKey(dexId, normalizedSlug);
      next[key] = {
        key,
        dexId,
        costumeSlug: normalizedSlug,
        ...(entry.label ? { label: entry.label.trim() } : {}),
        imageUrl: entry.imageUrl.trim(),
        ...(safeShiny ? { shinyImageUrl: safeShiny } : {}),
        ...(entry.debutEvent ? { debutEvent: entry.debutEvent.trim() } : {}),
        updatedAt: entry.updatedAt || new Date().toISOString(),
      };
    }
  }
  customCostumeOverridesMap = next;
}

export function getCustomCostumeOverrides(): Record<string, CustomCostumeEntry> {
  return { ...customCostumeOverridesMap };
}

export function extractCostumeSlugFromPokemonName(name: string): string | null {
  if (!name) return null;
  const cleaned = name
    .replace(/✨/g, '')
    .replace(/\s+encounter\b.*$/i, '')
    .replace(/^shiny\s+/i, '')
    .replace(/^shadow\s+/i, '')
    .replace(/^apex\s+/i, '')
    .replace(/^dynamax\s+/i, '')
    .trim();

  const wearingMatch = cleaned.match(/\bwearing\s+(?:a\s+|an\s+|the\s+)?(.+)$/i);
  if (wearingMatch) {
    const slug = normalizeCostumeSlug(wearingMatch[1]);
    return slug || null;
  }

  const withMatch = cleaned.match(/\bwith\s+(?:a\s+|an\s+|the\s+)?(.+)$/i);
  if (withMatch) {
    const slug = normalizeCostumeSlug(withMatch[1]);
    return slug || null;
  }

  const costumeSuffixMatch = cleaned.match(/\bcostume\s+(.+)$/i);
  if (costumeSuffixMatch) {
    const slug = normalizeCostumeSlug(costumeSuffixMatch[1]);
    return slug || null;
  }

  if (/^armored\s+/i.test(cleaned)) return 'armored';
  if (/^clone\s+/i.test(cleaned)) return 'clone';

  const crownPrefixMatch = cleaned.match(/^((?:sun|moon)\s+crown)\s+/i);
  if (crownPrefixMatch) {
    return normalizeCostumeSlug(crownPrefixMatch[1]);
  }

  // Known Pikachu Cosplay / Cap names without "wearing"
  const pikachuCosplayMatch = cleaned.match(
    /^pikachu[\s_-]+(rock[\s_-]+star|belle|pop[\s_-]+star|ph\.?d\.?|libre|cosplay|original[\s_-]+cap|hoenn[\s_-]+cap|sinnoh[\s_-]+cap|unova[\s_-]+cap|kalos[\s_-]+cap|alola[\s_-]+cap|partner[\s_-]+cap|world[\s_-]+cap|party[\s_-]+top[\s_-]+hat|party[\s_-]+hat)$/i
  );
  if (pikachuCosplayMatch) {
    return normalizeCostumeSlug(pikachuCosplayMatch[1]);
  }

  // Parenthetical costume modifier e.g. "Sudowoodo (Holiday Attire)" — ignore standard non-costume form labels
  const parenMatch = cleaned.match(/\(([^)]+)\)\s*$/);
  if (parenMatch) {
    const inner = parenMatch[1].trim();
    const nonCostumeFormRe = /^(alolan?|galarian?|hisuian?|paldean?|mega(\s+[xy])?|primal|shadow|shiny|origin(\s+forme?)?|therian(\s+forme?)?|incarnate(\s+forme?)?|altered(\s+forme?)?|aria|pirouette|attack|defense|speed|normal|plant|sandy|trash|sunny|rainy|snowy|heat|wash|frost|fan|mow|overcast|sunshine|west|east|red|blue|white|zen|standard|female|male|small|average|large|super|single\s+strike|rapid\s+strike|ice\s+rider|shadow\s+rider|dusk\s+mane|dawn\s+wings|ultra|crowned\s+(?:sword|shield)|hero|school|midday|midnight|dusk|pom-?pom|pa'?u|sensu|baile|amped|low\s+key|full\s+belly|hangry|ice|noice|10%|50%|complete|unbound|confined|blade|shield|resolute|ordinary|sky|land)$/i;
    if (!nonCostumeFormRe.test(inner)) {
      const slug = normalizeCostumeSlug(inner);
      return slug || null;
    }
  }

  return null;
}

export function getSpritesCdnBase(): string {
  const configured = process.env.SPRITES_CDN_BASE || process.env.NEXT_PUBLIC_SPRITES_CDN_BASE || DEFAULT_SPRITES_CDN_BASE;
  return configured.replace(/\/+$/, '');
}

export const SPECIAL_FORM_POKEAPI_IDS: Record<string, number | string> = {
  // Alolan forms
  'alolan rattata': 10091, 'rattata-alolan': 10091, 'rattata-alola': 10091,
  'alolan raticate': 10092, 'raticate-alolan': 10092, 'raticate-alola': 10092,
  'alolan raichu': 10100, 'raichu-alolan': 10100, 'raichu-alola': 10100,
  'alolan sandshrew': 10101, 'sandshrew-alolan': 10101, 'sandshrew-alola': 10101,
  'alolan sandslash': 10102, 'sandslash-alolan': 10102, 'sandslash-alola': 10102,
  'alolan vulpix': 10103, 'vulpix-alolan': 10103, 'vulpix-alola': 10103,
  'alolan ninetales': 10104, 'ninetales-alolan': 10104, 'ninetales-alola': 10104,
  'alolan diglett': 10105, 'diglett-alolan': 10105, 'diglett-alola': 10105,
  'alolan dugtrio': 10106, 'dugtrio-alolan': 10106, 'dugtrio-alola': 10106,
  'alolan meowth': 10107, 'meowth-alolan': 10107, 'meowth-alola': 10107,
  'alolan persian': 10108, 'persian-alolan': 10108, 'persian-alola': 10108,
  'alolan geodude': 10109, 'geodude-alolan': 10109, 'geodude-alola': 10109,
  'alolan graveler': 10110, 'graveler-alolan': 10110, 'graveler-alola': 10110,
  'alolan golem': 10111, 'golem-alolan': 10111, 'golem-alola': 10111,
  'alolan grimer': 10112, 'grimer-alolan': 10112, 'grimer-alola': 10112,
  'alolan muk': 10113, 'muk-alolan': 10113, 'muk-alola': 10113,
  'alolan exeggutor': 10114, 'exeggutor-alolan': 10114, 'exeggutor-alola': 10114,
  'alolan marowak': 10115, 'marowak-alolan': 10115, 'marowak-alola': 10115,

  // Galarian forms
  'galarian meowth': 10161, 'meowth-galarian': 10161, 'meowth-galar': 10161,
  'galarian ponyta': 10162, 'ponyta-galarian': 10162,
  'galarian rapidash': 10163, 'rapidash-galarian': 10163,
  'galarian slowpoke': 10164, 'slowpoke-galarian': 10164,
  'galarian slowbro': 10165, 'slowbro-galarian': 10165,
  'galarian farfetchd': 10166, "galarian farfetch'd": 10166,
  'galarian weezing': 10167, 'weezing-galarian': 10167,
  'galarian mr mime': 10168, 'galarian mr. mime': 10168,
  'galarian articuno': 10169, 'articuno-galarian': 10169,
  'galarian zapdos': 10170, 'zapdos-galarian': 10170,
  'galarian moltres': 10171, 'moltres-galarian': 10171,
  'galarian slowking': 10172, 'slowking-galarian': 10172,
  'galarian corsola': 10173, 'corsola-galarian': 10173,
  'galarian zigzagoon': 10174, 'zigzagoon-galarian': 10174,
  'galarian linoone': 10175, 'linoone-galarian': 10175,
  'galarian darumaka': 10176, 'darumaka-galarian': 10176,
  'galarian darmanitan': 10177, 'darmanitan-galarian': 10177,
  'galarian yamask': 10179, 'yamask-galarian': 10179,
  'galarian stunfisk': 10180, 'stunfisk-galarian': 10180,

  // Hisuian forms
  'hisuian growlithe': 10229, 'growlithe-hisuian': 10229, 'growlithe-hisui': 10229,
  'hisuian arcanine': 10230, 'arcanine-hisuian': 10230, 'arcanine-hisui': 10230,
  'hisuian voltorb': 10231, 'voltorb-hisuian': 10231,
  'hisuian electrode': 10232, 'electrode-hisuian': 10232,
  'hisuian typhlosion': 10233, 'typhlosion-hisuian': 10233,
  'hisuian qwilfish': 10234, 'qwilfish-hisuian': 10234,
  'hisuian sneasel': 10235, 'sneasel-hisuian': 10235,
  'hisuian samurott': 10236, 'samurott-hisuian': 10236,
  'hisuian lilligant': 10237, 'lilligant-hisuian': 10237,
  'hisuian zorua': 10238, 'zorua-hisuian': 10238,
  'hisuian zoroark': 10239, 'zoroark-hisuian': 10239,
  'hisuian braviary': 10240, 'braviary-hisuian': 10240,
  'hisuian sliggoo': 10241, 'sliggoo-hisuian': 10241,
  'hisuian goodra': 10242, 'goodra-hisuian': 10242,
  'hisuian avalugg': 10243, 'avalugg-hisuian': 10243,
  'hisuian decidueye': 10244, 'decidueye-hisuian': 10244,

  // Paldean forms
  'paldean tauros': 10250, 'tauros-paldean': 10250, 'tauros-paldea': 10250,
  'paldean wooper': 10253, 'wooper-paldean': 10253, 'wooper-paldea': 10253,

  // Megas & Primals
  'mega venusaur': 10033, 'mega charizard x': 10034, 'mega charizard y': 10035,
  'mega blastoise': 10036, 'mega alakazam': 10037, 'mega gengar': 10038,
  'mega kangaskhan': 10039, 'mega pinsir': 10040, 'mega gyarados': 10041,
  'mega aerodactyl': 10042, 'mega mewtwo x': 10043, 'mega mewtwo y': 10044,
  'mega ampharos': 10045, 'mega scizor': 10046, 'mega heracross': 10047,
  'mega houndoom': 10048, 'mega tyranitar': 10049, 'mega blaziken': 10050,
  'mega gardevoir': 10051, 'mega mawile': 10052, 'mega aggron': 10053,
  'mega medicham': 10054, 'mega manectric': 10055, 'mega banette': 10056,
  'mega absol': 10057, 'mega garchomp': 10058, 'mega lucario': 10059,
  'mega abomasnow': 10060, 'mega latias': 10062, 'mega latios': 10063,
  'mega swampert': 10064, 'mega sceptile': 10065, 'mega sableye': 10066,
  'mega altaria': 10067, 'mega gallade': 10068, 'mega audino': 10069,
  'mega sharpedo': 10070, 'mega slowbro': 10071, 'mega steelix': 10072,
  'mega pidgeot': 10073, 'mega glalie': 10074, 'mega diancie': 10075,
  'mega metagross': 10076, 'primal kyogre': 10077, 'primal groudon': 10078,
  'mega rayquaza': 10079, 'mega camerupt': 10087, 'mega lopunny': 10088,
  'mega salamence': 10089, 'mega beedrill': 10090,
  // Legends Z-A Megas verified on PokeAPI official-artwork (others safely fall back to base species)
  'mega clefable': 10278, 'clefable-mega': 10278,
  'mega skarmory': 10284, 'skarmory-mega': 10284,
  'mega falinks': 10303, 'falinks-mega': 10303,

  // Gigantamax forms (verified PokeAPI official-artwork IDs)
  'gigantamax venusaur': 10195, 'g-max venusaur': 10195, 'venusaur-gmax': 10195,
  'gigantamax charizard': 10196, 'g-max charizard': 10196, 'charizard-gmax': 10196,
  'gigantamax blastoise': 10197, 'g-max blastoise': 10197, 'blastoise-gmax': 10197,
  'gigantamax butterfree': 10198, 'g-max butterfree': 10198, 'butterfree-gmax': 10198,
  'gigantamax pikachu': 10199, 'g-max pikachu': 10199, 'pikachu-gmax': 10199,
  'gigantamax meowth': 10200, 'g-max meowth': 10200, 'meowth-gmax': 10200,
  'gigantamax machamp': 10201, 'g-max machamp': 10201, 'machamp-gmax': 10201,
  'gigantamax gengar': 10202, 'g-max gengar': 10202, 'gengar-gmax': 10202,
  'gigantamax kingler': 10203, 'g-max kingler': 10203, 'kingler-gmax': 10203,
  'gigantamax lapras': 10204, 'g-max lapras': 10204, 'lapras-gmax': 10204,
  'gigantamax eevee': 10205, 'g-max eevee': 10205, 'eevee-gmax': 10205,
  'gigantamax snorlax': 10206, 'g-max snorlax': 10206, 'snorlax-gmax': 10206,
  'gigantamax garbodor': 10207, 'g-max garbodor': 10207, 'garbodor-gmax': 10207,
  'gigantamax melmetal': 10208, 'g-max melmetal': 10208, 'melmetal-gmax': 10208,
  'gigantamax rillaboom': 10209, 'g-max rillaboom': 10209, 'rillaboom-gmax': 10209,
  'gigantamax cinderace': 10210, 'g-max cinderace': 10210, 'cinderace-gmax': 10210,
  'gigantamax inteleon': 10211, 'g-max inteleon': 10211, 'inteleon-gmax': 10211,
  'gigantamax corviknight': 10212, 'g-max corviknight': 10212, 'corviknight-gmax': 10212,
  'gigantamax orbeetle': 10213, 'g-max orbeetle': 10213, 'orbeetle-gmax': 10213,
  'gigantamax drednaw': 10214, 'g-max drednaw': 10214, 'drednaw-gmax': 10214,
  'gigantamax coalossal': 10215, 'g-max coalossal': 10215, 'coalossal-gmax': 10215,
  'gigantamax flapple': 10216, 'g-max flapple': 10216, 'flapple-gmax': 10216,
  'gigantamax appletun': 10217, 'g-max appletun': 10217, 'appletun-gmax': 10217,
  'gigantamax sandaconda': 10218, 'g-max sandaconda': 10218, 'sandaconda-gmax': 10218,
  'gigantamax toxtricity': 10219, 'g-max toxtricity': 10219, 'toxtricity-gmax': 10219,
  'gigantamax centiskorch': 10220, 'g-max centiskorch': 10220, 'centiskorch-gmax': 10220,
  'gigantamax hatterene': 10221, 'g-max hatterene': 10221, 'hatterene-gmax': 10221,
  'gigantamax grimmsnarl': 10222, 'g-max grimmsnarl': 10222, 'grimmsnarl-gmax': 10222,
  'gigantamax alcremie': 10223, 'g-max alcremie': 10223, 'alcremie-gmax': 10223,
  'gigantamax copperajah': 10224, 'g-max copperajah': 10224, 'copperajah-gmax': 10224,
  'gigantamax duraludon': 10225, 'g-max duraludon': 10225, 'duraludon-gmax': 10225,
  'gigantamax urshifu': 10226, 'g-max urshifu': 10226, 'urshifu-gmax': 10226,

  // Fusions, Origins, Therians & Special Formes
  'giratina origin': 10007, 'origin giratina': 10007, 'origin forme giratina': 10007, 'giratina origin forme': 10007,
  'tornadus therian': 10019, 'therian tornadus': 10019, 'tornadus therian forme': 10019, 'therian forme tornadus': 10019,
  'thundurus therian': 10020, 'therian thundurus': 10020, 'thundurus therian forme': 10020, 'therian forme thundurus': 10020,
  'landorus therian': 10021, 'therian landorus': 10021, 'landorus therian forme': 10021, 'therian forme landorus': 10021,
  'black kyurem': 10022, 'kyurem black': 10022, 'kyurem-black': 10022,
  'white kyurem': 10023, 'kyurem white': 10023, 'kyurem-white': 10023,
  'keldeo resolute': 10024, 'keldeo resolute forme': 10024,
  'dusk mane necrozma': 10155, 'necrozma dusk mane': 10155, 'necrozma-dusk-mane': 10155,
  'dawn wings necrozma': 10156, 'necrozma dawn wings': 10156, 'necrozma-dawn-wings': 10156,
  'ultra necrozma': 10157, 'necrozma ultra': 10157,
  'galarian darmanitan zen mode': 10178, 'darmanitan-galar-zen': 10178,
  'indeedee female': 10186, 'female indeedee': 10186,
  'crowned sword zacian': 10188, 'zacian crowned sword': 10188,
  'crowned shield zamazenta': 10189, 'zamazenta crowned shield': 10189,
  'urshifu rapid strike': 10191, 'rapid strike urshifu': 10191,
  'dialga origin': 10245, 'origin dialga': 10245, 'origin forme dialga': 10245, 'dialga origin forme': 10245,
  'palkia origin': 10246, 'origin palkia': 10246, 'origin forme palkia': 10246, 'palkia origin forme': 10246,
  'basculin white striped': 10247, 'white striped basculin': 10247,
  'enamorus therian': 10249, 'therian enamorus': 10249, 'enamorus therian forme': 10249,

  // Verified PokeAPI Mainline Pikachu Cosplay & Cap Forms (14 forms — all HTTP 200 on normal & shiny official-artwork)
  'pikachu rock star': 10080, 'pikachu-rock-star': 10080, 'rock star pikachu': 10080, 'cosplay pikachu rock star': 10080,
  'pikachu belle': 10081, 'pikachu-belle': 10081, 'belle pikachu': 10081, 'cosplay pikachu belle': 10081,
  'pikachu pop star': 10082, 'pikachu-pop-star': 10082, 'pop star pikachu': 10082, 'cosplay pikachu pop star': 10082,
  'pikachu phd': 10083, 'pikachu-phd': 10083, 'pikachu ph.d.': 10083, 'pikachu ph.d': 10083, 'phd pikachu': 10083, 'ph.d. pikachu': 10083, 'cosplay pikachu phd': 10083,
  'pikachu libre': 10084, 'pikachu-libre': 10084, 'libre pikachu': 10084, 'cosplay pikachu libre': 10084,
  'pikachu cosplay': 10085, 'pikachu-cosplay': 10085, 'cosplay pikachu': 10085,
  'pikachu original cap': 10094, 'pikachu-original-cap': 10094, 'original cap pikachu': 10094, 'pikachu ash cap': 10094, 'ash cap pikachu': 10094,
  'pikachu hoenn cap': 10095, 'pikachu-hoenn-cap': 10095, 'hoenn cap pikachu': 10095,
  'pikachu sinnoh cap': 10096, 'pikachu-sinnoh-cap': 10096, 'sinnoh cap pikachu': 10096,
  'pikachu unova cap': 10097, 'pikachu-unova-cap': 10097, 'unova cap pikachu': 10097,
  'pikachu kalos cap': 10098, 'pikachu-kalos-cap': 10098, 'kalos cap pikachu': 10098,
  'pikachu alola cap': 10099, 'pikachu-alola-cap': 10099, 'alola cap pikachu': 10099, 'pikachu alolan cap': 10099, 'alolan cap pikachu': 10099,
  'pikachu partner cap': 10148, 'pikachu-partner-cap': 10148, 'partner cap pikachu': 10148,
  'pikachu world cap': 10160, 'pikachu-world-cap': 10160, 'world cap pikachu': 10160,

  // Verified PokeAPI Mainline Special Cosmetic Forms
  'ash-greninja': 10117, 'ash greninja': 10117, 'greninja ash': 10117, 'greninja-ash': 10117,
  'starter pikachu': 10158, 'pikachu starter': 10158, 'pikachu-starter': 10158, 'partner pikachu': 10158,
  'starter eevee': 10159, 'eevee starter': 10159, 'eevee-starter': 10159, 'partner eevee': 10159,

  // Verified PokeAPI Spiky-eared Pichu & 9 Furfrou Trims (HTTP 200 on official-artwork)
  'spiky-eared pichu': '172-spiky-eared', 'spiky eared pichu': '172-spiky-eared', 'pichu spiky-eared': '172-spiky-eared', 'pichu spiky eared': '172-spiky-eared', 'pichu-spiky-eared': '172-spiky-eared',
  'furfrou heart': '676-heart', 'furfrou heart trim': '676-heart', 'heart trim furfrou': '676-heart', 'heart furfrou': '676-heart', 'furfrou-heart': '676-heart',
  'furfrou star': '676-star', 'furfrou star trim': '676-star', 'star trim furfrou': '676-star', 'star furfrou': '676-star', 'furfrou-star': '676-star',
  'furfrou diamond': '676-diamond', 'furfrou diamond trim': '676-diamond', 'diamond trim furfrou': '676-diamond', 'diamond furfrou': '676-diamond', 'furfrou-diamond': '676-diamond',
  'furfrou debutante': '676-debutante', 'furfrou debutante trim': '676-debutante', 'debutante trim furfrou': '676-debutante', 'debutante furfrou': '676-debutante', 'furfrou-debutante': '676-debutante',
  'furfrou matron': '676-matron', 'furfrou matron trim': '676-matron', 'matron trim furfrou': '676-matron', 'matron furfrou': '676-matron', 'furfrou-matron': '676-matron',
  'furfrou dandy': '676-dandy', 'furfrou dandy trim': '676-dandy', 'dandy trim furfrou': '676-dandy', 'dandy furfrou': '676-dandy', 'furfrou-dandy': '676-dandy',
  'furfrou la reine': '676-la-reine', 'furfrou la reine trim': '676-la-reine', 'la reine trim furfrou': '676-la-reine', 'la reine furfrou': '676-la-reine', 'furfrou-la-reine': '676-la-reine',
  'furfrou kabuki': '676-kabuki', 'furfrou kabuki trim': '676-kabuki', 'kabuki trim furfrou': '676-kabuki', 'kabuki furfrou': '676-kabuki', 'furfrou-kabuki': '676-kabuki',
  'furfrou pharaoh': '676-pharaoh', 'furfrou pharaoh trim': '676-pharaoh', 'pharaoh trim furfrou': '676-pharaoh', 'pharaoh furfrou': '676-pharaoh', 'furfrou-pharaoh': '676-pharaoh',
};

function loadSpeciesDexIdMap(): Record<string, number> {
  if (speciesDexIdMapCache) return speciesDexIdMapCache;
  const map: Record<string, number> = {
    bulbasaur: 1, charmander: 4, squirtle: 7, pikachu: 25, raichu: 26,
    vulpix: 37, growlithe: 58, gengar: 94, eevee: 133, mewtwo: 150,
    lugia: 249, rayquaza: 384, beldum: 374, metang: 375, metagross: 376,
    dialga: 483, palkia: 484, giratina: 487, reshiram: 643, zekrom: 644,
    kyurem: 646, necrozma: 800, zacian: 888, zamazenta: 889, eternatus: 890,
  };

  try {
    const candidates = [
      path.resolve(__dirname, '../../data/pokedexMetaIndex.json'),
      path.resolve(process.cwd(), 'data/pokedexMetaIndex.json'),
      path.resolve(process.cwd(), 'backend/data/pokedexMetaIndex.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, { dexId?: number }>;
        for (const [slug, entry] of Object.entries(raw)) {
          if (entry && typeof entry.dexId === 'number' && entry.dexId > 0) {
            const normSlug = slug.toLowerCase().trim();
            map[normSlug] = entry.dexId;
            map[normSlug.replace(/-/g, ' ')] = entry.dexId;
            map[normSlug.replace(/[^a-z0-9]/g, '')] = entry.dexId;
          }
        }
        break;
      }
    }
  } catch {
    // Fallback to built-in minimal map
  }

  speciesDexIdMapCache = map;
  return map;
}

export function resolvePokeApiId(name: string): number | string | null {
  if (!name) return null;

  // Step 0: Pre-strip matching for verified PokeAPI mainline costumes, caps, cosplay, and trims
  // BEFORE stripping "wearing ...", "with ...", or "costume ..." so e.g. "Pikachu wearing a World Cap"
  // resolves to 10160 instead of base Pikachu (25).
  const preStripBase = name
    .replace(/✨/g, '')
    .replace(/\s+encounter\b.*$/i, '')
    .replace(/^shadow\s+/i, '')
    .replace(/^shiny\s+/i, '')
    .replace(/^apex\s+/i, '')
    .replace(/^dynamax\s+/i, '')
    .trim();

  const preStripLower = preStripBase.toLowerCase().replace(/_/g, ' ');
  const preStripSpaces = preStripLower.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  const preStripNoDots = preStripSpaces.replace(/\./g, '').replace(/\s+/g, ' ').trim();
  const preStripNoWearing = preStripNoDots
    .replace(/\b(?:wearing|with)\s+(?:a\s+|an\s+|the\s+)?/g, ' ')
    .replace(/['’]s\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const preStripNoTrim = preStripNoWearing.replace(/\btrim\b/g, '').replace(/\s+/g, ' ').trim();

  const preStripCandidates = [
    preStripLower,
    preStripSpaces,
    preStripNoDots,
    preStripNoWearing,
    preStripNoTrim,
    preStripSpaces.replace(/\s+/g, '-'),
    preStripNoDots.replace(/\s+/g, '-'),
    preStripNoWearing.replace(/\s+/g, '-'),
    preStripNoTrim.replace(/\s+/g, '-'),
  ];
  for (const cand of preStripCandidates) {
    if (cand && SPECIAL_FORM_POKEAPI_IDS[cand] !== undefined) {
      return SPECIAL_FORM_POKEAPI_IDS[cand];
    }
  }

  // Strip cosmetic/costume suffixes & non-form prefixes, preserving form prefixes (Mega, Alolan, Gigantamax, etc.)
  const cleanName = preStripBase
    .replace(/\s+wearing\b.*$/i, '')
    .replace(/\s+with\b.*$/i, '')
    .replace(/\s+costume\b.*$/i, '')
    .replace(/^(sun|moon)\s+crown\s+/i, '')
    .replace(/^clone\s+/i, '')
    .replace(/^armored\s+/i, '')
    .trim();

  const lower = cleanName.toLowerCase();
  const normalizedSpaces = lower.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  const withoutForme = normalizedSpaces.replace(/\bformes?\b/g, '').replace(/\s+/g, ' ').trim();
  const hyphenated = normalizedSpaces.replace(/\s+/g, '-');
  const hyphenatedNoForme = withoutForme.replace(/\s+/g, '-');

  // Normalize suffix regional forms e.g. "exeggutor alolan" / "vulpix alola" -> "alolan exeggutor"
  let regionalPrefixSwap = '';
  const suffixRegionalMatch = withoutForme.match(/^(.+?)\s+(alolan|alola|galarian|galar|hisuian|hisui|paldean|paldea)$/i);
  if (suffixRegionalMatch) {
    const regRaw = suffixRegionalMatch[2].toLowerCase();
    const regFull =
      regRaw === 'alola' ? 'alolan' :
      regRaw === 'galar' ? 'galarian' :
      regRaw === 'hisui' ? 'hisuian' :
      regRaw === 'paldea' ? 'paldean' : regRaw;
    regionalPrefixSwap = `${regFull} ${suffixRegionalMatch[1].trim()}`;
  }

  const specialCandidates = [
    lower,
    normalizedSpaces,
    withoutForme,
    hyphenated,
    hyphenatedNoForme,
    regionalPrefixSwap,
  ];
  for (const cand of specialCandidates) {
    if (cand && SPECIAL_FORM_POKEAPI_IDS[cand] !== undefined) {
      return SPECIAL_FORM_POKEAPI_IDS[cand];
    }
  }

  // Strip gender/gigantamax/regional/mega modifiers for base-species fallback
  const baseNoParens = lower
    .replace(/^(gigantamax|g-max|female|male)\s+/i, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^(alolan|alola|hisuian|hisui|galarian|galar|paldean|paldea|mega|primal)\s+/i, '')
    .replace(/\s+(alolan|alola|hisuian|hisui|galarian|galar|paldean|paldea|mega|primal|x|y)$/i, '')
    .trim();

  const speciesMap = loadSpeciesDexIdMap();
  const lookupKeys = [
    lower,
    normalizedSpaces,
    withoutForme,
    hyphenated,
    baseNoParens,
    baseNoParens.replace(/\s+/g, '-'),
    baseNoParens.replace(/[^a-z0-9]/g, ''),
  ];

  for (const key of lookupKeys) {
    if (key && speciesMap[key]) return speciesMap[key];
  }

  return null;
}

function resolveBaseSpeciesDexId(name: string): number | null {
  if (!name) return null;
  const stripped = name
    .replace(/✨/g, '')
    .replace(/\s+wearing\b.*$/i, '')
    .replace(/\s+with\b.*$/i, '')
    .replace(/\s+costume\b.*$/i, '')
    .replace(/\s+encounter\b.*$/i, '')
    .replace(/^(sun|moon)\s+crown\s+/i, '')
    .replace(/^(shadow|shiny|apex|dynamax|clone|armored|gigantamax|g-max|female|male)\s+/i, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^(alolan|alola|hisuian|hisui|galarian|galar|paldean|paldea|mega|primal)\s+/i, '')
    .replace(/\s+(alolan|alola|hisuian|hisui|galarian|galar|paldean|paldea|mega|primal|x|y)$/i, '')
    .toLowerCase()
    .trim();

  const speciesMap = loadSpeciesDexIdMap();
  const keys = [
    stripped,
    stripped.replace(/\s+/g, '-'),
    stripped.replace(/[^a-z0-9]/g, ''),
    stripped.split(/\s+/)[0] || '',
  ];
  for (const k of keys) {
    if (k && speciesMap[k]) return speciesMap[k];
  }
  return null;
}

/**
 * Looks up a registered custom costume override (Option B) for a given Pokémon name / dexId / costumeSlug.
 * Plain base species names without costume modifiers never accidentally match a costume override.
 */
export function getCustomCostumeOverride(
  pokemonName: string,
  dexId?: number,
  costumeSlug?: string
): CustomCostumeEntry | null {
  const keysCount = Object.keys(customCostumeOverridesMap).length;
  if (keysCount === 0) return null;

  // 1. Direct canonical key check (e.g. "185:holiday-attire")
  const trimmedName = (pokemonName || '').trim().toLowerCase();
  if (trimmedName && customCostumeOverridesMap[trimmedName]) {
    return customCostumeOverridesMap[trimmedName];
  }

  // 2. Explicit dexId + costumeSlug check
  const normalizedExplicitSlug = costumeSlug ? normalizeCostumeSlug(costumeSlug) : '';
  if (dexId && Number.isFinite(dexId) && normalizedExplicitSlug) {
    const exact = customCostumeOverridesMap[buildCostumeKey(dexId, normalizedExplicitSlug)];
    if (exact) return exact;
  }

  // 3. Extract costume slug from pokemonName (or fall back to explicit costumeSlug)
  const effectiveSlug = normalizedExplicitSlug || extractCostumeSlugFromPokemonName(pokemonName);
  if (!effectiveSlug) return null;

  const candidateIds = new Set<number>();
  if (dexId && Number.isFinite(dexId) && dexId > 0) candidateIds.add(dexId);
  const pokeApiId = resolvePokeApiId(pokemonName);
  if (typeof pokeApiId === 'number' && pokeApiId > 0) candidateIds.add(pokeApiId);
  const baseDexId = resolveBaseSpeciesDexId(pokemonName);
  if (baseDexId && baseDexId > 0) candidateIds.add(baseDexId);

  for (const id of candidateIds) {
    const direct = customCostumeOverridesMap[buildCostumeKey(id, effectiveSlug)];
    if (direct) return direct;
  }

  // 4. Match against normalized label for the same dexId
  for (const entry of Object.values(customCostumeOverridesMap)) {
    if (!candidateIds.has(entry.dexId)) continue;
    if (entry.costumeSlug === effectiveSlug) return entry;
    if (entry.label && normalizeCostumeSlug(entry.label) === effectiveSlug) return entry;
  }

  return null;
}

/**
 * Resolves a Pokémon name to a clean sprite URL:
 *   1. Registered Custom Costume Override (Option B)
 *   2. PokeAPI official-artwork sprite URL (Option A mainline costume/cap/trim or base species)
 *      (or custom CDN via SPRITES_CDN_BASE / NEXT_PUBLIC_SPRITES_CDN_BASE)
 * Zero unauthorized hotlinks (no img.pokemondb.net, ZeChrales, PokeMiners, duiker101, or LeekDuck).
 */
export function resolvePokemonAsset(
  name: string,
  isShiny: boolean = false,
  options?: { dexId?: number; costumeSlug?: string }
): string {
  if (!name && !options?.dexId) return LOCAL_POKEBALL_FALLBACK;

  const isActuallyShiny = isShiny || /\bshiny\b/i.test(name || '') || (name || '').includes('✨');

  // Tier 0: Consult Custom Costume Registry FIRST before PokeAPI fallback
  const customOverride = getCustomCostumeOverride(name || '', options?.dexId, options?.costumeSlug);
  if (customOverride) {
    const chosenUrl = isActuallyShiny && customOverride.shinyImageUrl
      ? customOverride.shinyImageUrl
      : customOverride.imageUrl;
    if (isSafeCustomAssetUrl(chosenUrl)) {
      return chosenUrl;
    }
  }

  const id = resolvePokeApiId(name) ?? (options?.dexId && options.dexId > 0 ? options.dexId : null);

  if (!id) {
    return LOCAL_POKEBALL_FALLBACK;
  }

  const base = getSpritesCdnBase();
  const folder = isActuallyShiny ? 'official-artwork/shiny' : 'official-artwork';
  return `${base}/pokemon/other/${folder}/${id}.png`;
}

/**
 * Multi-tier image verification on backend using only compliant self-hosted or CC0 PokeAPI assets.
 */
export async function verifyAndResolveImageOnBackend(
  url: string | undefined,
  category: string,
  name: string,
  isShiny: boolean = false
): Promise<string> {
  if (verifiedImagesMemoryCache === null) {
    verifiedImagesMemoryCache = await loadVerifiedImagesCache();
  }

  const cacheKey = `${category}__${(name || '').toLowerCase().trim()}__${isShiny ? 'shiny' : 'normal'}`;
  const cached = verifiedImagesMemoryCache[cacheKey];
  if (cached && !PROHIBITED_ASSET_HOST_RE.test(cached)) {
    return cached;
  }

  let finalUrl = url && !PROHIBITED_ASSET_HOST_RE.test(url) ? url : '';

  // Tier 1: Verify provided compliant URL
  if (finalUrl && finalUrl.startsWith('http')) {
    try {
      const res = await axios.head(finalUrl, {
        timeout: 2500,
        headers: {
          'User-Agent': 'PoGoEventsTracker/2.0'
        }
      });
      if (res.status !== 200) {
        finalUrl = '';
      }
    } catch {
      finalUrl = '';
    }
  }

  // Tier 2: PokeAPI Official Artwork (or custom SPRITES_CDN_BASE)
  if (!finalUrl && name) {
    const resolved = resolvePokemonAsset(name, isShiny);
    if (resolved.startsWith('http')) {
      try {
        const res = await axios.head(resolved, {
          timeout: 2500,
          headers: {
            'User-Agent': 'PoGoEventsTracker/2.0'
          }
        });
        if (res.status === 200) {
          finalUrl = resolved;
        }
      } catch {
        finalUrl = '';
      }
    } else {
      finalUrl = resolved;
    }
  }

  // Tier 3: Deterministic compliant fallback
  if (!finalUrl) {
    if (category === 'research' || category === 'item') {
      finalUrl = LOCAL_POKEBALL_FALLBACK;
    } else {
      finalUrl = resolvePokemonAsset(name, isShiny);
    }
  }

  verifiedImagesMemoryCache[cacheKey] = finalUrl;
  saveVerifiedImagesCache(verifiedImagesMemoryCache).catch(() => {});
  return finalUrl;
}
