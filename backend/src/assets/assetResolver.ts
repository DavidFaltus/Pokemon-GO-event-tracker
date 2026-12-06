import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { loadVerifiedImagesCache, saveVerifiedImagesCache } from '../storage';

let verifiedImagesMemoryCache: Record<string, string> | null = null;
let speciesDexIdMapCache: Record<string, number> | null = null;

export const DEFAULT_SPRITES_CDN_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
export const LOCAL_POKEBALL_FALLBACK = '/images/items/poke-ball.svg';

export function getSpritesCdnBase(): string {
  const configured = process.env.SPRITES_CDN_BASE || process.env.NEXT_PUBLIC_SPRITES_CDN_BASE || DEFAULT_SPRITES_CDN_BASE;
  return configured.replace(/\/+$/, '');
}

export const SPECIAL_FORM_POKEAPI_IDS: Record<string, number> = {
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

export function resolvePokeApiId(name: string): number | null {
  if (!name) return null;

  // Strip cosmetic/costume suffixes & non-form prefixes first, preserving form prefixes (Mega, Alolan, Gigantamax, etc.)
  const cleanName = name
    .replace(/✨/g, '')
    .replace(/\s+wearing\b.*$/i, '')
    .replace(/\s+with\b.*$/i, '')
    .replace(/\s+costume\b.*$/i, '')
    .replace(/\s+encounter\b.*$/i, '')
    .replace(/^(sun|moon)\s+crown\s+/i, '')
    .replace(/^shadow\s+/i, '')
    .replace(/^shiny\s+/i, '')
    .replace(/^apex\s+/i, '')
    .replace(/^dynamax\s+/i, '')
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
    if (cand && SPECIAL_FORM_POKEAPI_IDS[cand]) {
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

/**
 * Resolves a Pokémon name to a clean PokeAPI official-artwork sprite URL
 * (or custom CDN via SPRITES_CDN_BASE / NEXT_PUBLIC_SPRITES_CDN_BASE).
 * Zero unauthorized hotlinks (no img.pokemondb.net, ZeChrales, PokeMiners, or LeekDuck).
 */
export function resolvePokemonAsset(name: string, isShiny: boolean = false): string {
  if (!name) return LOCAL_POKEBALL_FALLBACK;

  const isActuallyShiny = isShiny || /\bshiny\b/i.test(name) || name.includes('✨');
  const id = resolvePokeApiId(name);

  if (!id) {
    return LOCAL_POKEBALL_FALLBACK;
  }

  const base = getSpritesCdnBase();
  const folder = isActuallyShiny ? 'official-artwork/shiny' : 'official-artwork';
  return `${base}/pokemon/other/${folder}/${id}.png`;
}

const PROHIBITED_ASSET_HOST_RE = /img\.pokemondb\.net|cdn\.leekduck\.com|leekduck\.com|local\.pokemon\.jp\/img|static\.wikia\.nocookie\.net|ZeChrales|PogoAssets|PokeMiners|pokemon-go-api\/assets|images\.unsplash\.com/i;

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
