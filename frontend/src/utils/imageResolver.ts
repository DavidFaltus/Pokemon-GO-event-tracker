import { pokemonRankings, type PokemonRankData } from '../data/pokemonRankings';
import { POKEDEX_CATALOG } from '../data/pokedexCatalog';
import { apiFetch, CLOUD_RUN_BACKEND_URL } from '../config';

let basePokemonNamesCache: string[] | null = null;
let pokedexNameLookupCache: Record<string, number> | null = null;

export const DEFAULT_SPRITES_CDN_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
export const SPRITES_CDN_BASE = (
  process.env.NEXT_PUBLIC_SPRITES_CDN_BASE || DEFAULT_SPRITES_CDN_BASE
).replace(/\/+$/, '');

export const LOCAL_POKEBALL_FALLBACK = '/images/items/poke-ball.svg';

export const EVENT_BANNER_MAP = {
  rocket: '/images/banners/rocket.svg',
  raidHour: '/images/banners/raid-hour.svg',
  spotlight: '/images/banners/spotlight.svg',
  communityDay: '/images/banners/community-day.svg',
  mega: '/images/banners/mega.svg',
  maxBattle: '/images/banners/max-battle.svg',
  pokelid: '/images/banners/pokelid-japan.svg',
  default: '/images/banners/default.svg',
} as const;

export const LOCAL_ITEM_ICON_MAP: Record<string, string> = {
  'poke-ball': '/images/items/poke-ball.svg',
  'pokeball': '/images/items/poke-ball.svg',
  'super-incubator': '/images/items/super-incubator.svg',
  'incubator': '/images/items/super-incubator.svg',
  'premium-battle-pass': '/images/items/premium-battle-pass.svg',
  'raid-pass': '/images/items/premium-battle-pass.svg',
  'rare-candy': '/images/items/rare-candy.svg',
  'rare-candy-xl': '/images/items/rare-candy.svg',
  'mega-energy': '/images/items/mega-energy.svg',
  'lucky-egg': '/images/items/lucky-egg.svg',
  'star-piece': '/images/items/star-piece.svg',
  'incense': '/images/items/incense.svg',
  'lure-module': '/images/items/lure-module.svg',
  'stardust': '/images/items/stardust.svg',
};

function getPokemonRankings(): PokemonRankData[] {
  return pokemonRankings;
}

function getPokedexNameLookup(): Record<string, number> {
  if (pokedexNameLookupCache) return pokedexNameLookupCache;
  const map: Record<string, number> = {};
  for (const entry of POKEDEX_CATALOG) {
    if (!entry || !entry.dexId) continue;
    const en = (entry.names?.en || '').toLowerCase().trim();
    const slug = (entry.slug || '').toLowerCase().trim();
    if (en) {
      map[en] = entry.dexId;
      map[en.replace(/[^a-z0-9]/g, '')] = entry.dexId;
    }
    if (slug) {
      map[slug] = entry.dexId;
      map[slug.replace(/-/g, ' ')] = entry.dexId;
    }
  }
  pokedexNameLookupCache = map;
  return map;
}

/**
 * Converts any image URL to a Base64 data URI for safe html-to-image exports.
 */
async function _fetchImageAsBase64Internal(url: string, imgElement?: HTMLImageElement): Promise<string> {
  if (!url || typeof url !== 'string' || url.startsWith('data:')) return url || '';

  // 1. Canvas conversion if DOM image is completely loaded
  if (imgElement && imgElement.complete && imgElement.naturalWidth > 0) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = imgElement.naturalWidth;
      canvas.height = imgElement.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(imgElement, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        if (dataUrl && dataUrl.startsWith('data:image') && dataUrl.length > 100) {
          return dataUrl;
        }
      }
    } catch {
      // Tainted canvas -> continue to network fetch
    }
  }

  // 2. Direct fetch for relative/same-origin assets
  if (url.startsWith('/') || (typeof window !== 'undefined' && url.startsWith(window.location.origin))) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        return await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string) || url);
          reader.onerror = () => resolve(url);
          reader.readAsDataURL(blob);
        });
      }
    } catch {
      // Continue to proxy
    }
  }

  // 3. Backend Proxy with Cloud Run fallback
  try {
    const res = await apiFetch(`/api/proxy-image?url=${encodeURIComponent(url)}`);
    if (res.ok) {
      const blob = await res.blob();
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string) || url);
        reader.onerror = () => resolve(url);
        reader.readAsDataURL(blob);
      });
    }
  } catch {
    // Continue
  }

  // 4. Direct Cloud Run proxy fallback if apiFetch failed
  try {
    const directCloudRunUrl = `${CLOUD_RUN_BACKEND_URL}/api/proxy-image?url=${encodeURIComponent(url)}`;
    const res = await fetch(directCloudRunUrl);
    if (res.ok) {
      const blob = await res.blob();
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string) || url);
        reader.onerror = () => resolve(url);
        reader.readAsDataURL(blob);
      });
    }
  } catch {
    // Continue
  }

  // 5. Direct cross-origin fetch
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string) || url);
        reader.onerror = () => resolve(url);
        reader.readAsDataURL(blob);
      });
    }
  } catch {
    // Return original
  }

  return url;
}

export async function fetchImageAsBase64(url: string, imgElement?: HTMLImageElement): Promise<string> {
  const timeoutPromise = new Promise<string>((resolve) =>
    setTimeout(() => resolve(url || ''), 2500)
  );
  return Promise.race([_fetchImageAsBase64Internal(url, imgElement), timeoutPromise]);
}

// Local original SVG badges (zero external hotlinks)
export const SHADOW_ICON_URL = '/images/items/shadow-badge.svg';
export const SHADOW_ICON_FALLBACK = '/images/items/shadow-badge.svg';
export const SHADOW_ICON_FINAL = LOCAL_POKEBALL_FALLBACK;

export const MEGA_ICON_URL = '/images/items/mega-badge.svg';
export const MEGA_ICON_FALLBACK = '/images/items/mega-energy.svg';
export const MEGA_ICON_FINAL = LOCAL_POKEBALL_FALLBACK;

export const PRIMAL_ICON_URL = '/images/items/primal-badge.svg';
export const PRIMAL_ICON_FALLBACK = '/images/items/mega-energy.svg';
export const PRIMAL_ICON_FINAL = LOCAL_POKEBALL_FALLBACK;

export function handleShadowIconError(img: HTMLImageElement): void {
  img.onerror = null;
  img.src = SHADOW_ICON_FINAL;
}

export function handleMegaIconError(img: HTMLImageElement): void {
  img.onerror = null;
  img.src = MEGA_ICON_FINAL;
}

export function handlePrimalIconError(img: HTMLImageElement): void {
  img.onerror = null;
  img.src = PRIMAL_ICON_FINAL;
}

export function getOfficialArtworkUrl(dexId: number, isShiny: boolean = false): string {
  const folder = isShiny ? 'official-artwork/shiny' : 'official-artwork';
  return `${SPRITES_CDN_BASE}/pokemon/other/${folder}/${dexId}.png`;
}

export function getHomeSpriteUrl(dexId: number, isShiny: boolean = false): string {
  const folder = isShiny ? 'home/shiny' : 'home';
  return `${SPRITES_CDN_BASE}/pokemon/other/${folder}/${dexId}.png`;
}

export function getDefaultSpriteUrl(dexId: number, isShiny: boolean = false): string {
  const folder = isShiny ? 'shiny/' : '';
  return `${SPRITES_CDN_BASE}/pokemon/${folder}${dexId}.png`;
}

// Explicit mapping of special forms, fusions, Megas and regional variants to exact PokeAPI IDs
export const SPECIAL_FORM_ARTWORK_MAP: Record<string, { pokeApiId: number; formSlug: string }> = {
  // Necrozma Fusions & Ultra Form
  'dusk mane necrozma': { pokeApiId: 10155, formSlug: 'necrozma-dusk-mane' },
  'necrozma (dusk mane)': { pokeApiId: 10155, formSlug: 'necrozma-dusk-mane' },
  'necrozma-dusk-mane': { pokeApiId: 10155, formSlug: 'necrozma-dusk-mane' },
  'dawn wings necrozma': { pokeApiId: 10156, formSlug: 'necrozma-dawn-wings' },
  'necrozma (dawn wings)': { pokeApiId: 10156, formSlug: 'necrozma-dawn-wings' },
  'necrozma-dawn-wings': { pokeApiId: 10156, formSlug: 'necrozma-dawn-wings' },
  'ultra necrozma': { pokeApiId: 10157, formSlug: 'necrozma-ultra' },
  'necrozma (ultra)': { pokeApiId: 10157, formSlug: 'necrozma-ultra' },

  // Kyurem Fusions
  'black kyurem': { pokeApiId: 10022, formSlug: 'kyurem-black' },
  'kyurem (black)': { pokeApiId: 10022, formSlug: 'kyurem-black' },
  'kyurem-black': { pokeApiId: 10022, formSlug: 'kyurem-black' },
  'white kyurem': { pokeApiId: 10023, formSlug: 'kyurem-white' },
  'kyurem (white)': { pokeApiId: 10023, formSlug: 'kyurem-white' },
  'kyurem-white': { pokeApiId: 10023, formSlug: 'kyurem-white' },

  // Origin Formes
  'dialga (origin)': { pokeApiId: 10245, formSlug: 'dialga-origin' },
  'dialga (origin forme)': { pokeApiId: 10245, formSlug: 'dialga-origin' },
  'origin dialga': { pokeApiId: 10245, formSlug: 'dialga-origin' },
  'origin forme dialga': { pokeApiId: 10245, formSlug: 'dialga-origin' },
  'palkia (origin)': { pokeApiId: 10246, formSlug: 'palkia-origin' },
  'palkia (origin forme)': { pokeApiId: 10246, formSlug: 'palkia-origin' },
  'origin palkia': { pokeApiId: 10246, formSlug: 'palkia-origin' },
  'origin forme palkia': { pokeApiId: 10246, formSlug: 'palkia-origin' },
  'giratina (origin)': { pokeApiId: 10007, formSlug: 'giratina-origin' },
  'giratina (origin forme)': { pokeApiId: 10007, formSlug: 'giratina-origin' },
  'origin giratina': { pokeApiId: 10007, formSlug: 'giratina-origin' },
  'origin forme giratina': { pokeApiId: 10007, formSlug: 'giratina-origin' },

  // Therian Formes
  'landorus (therian)': { pokeApiId: 10021, formSlug: 'landorus-therian' },
  'landorus (therian forme)': { pokeApiId: 10021, formSlug: 'landorus-therian' },
  'therian landorus': { pokeApiId: 10021, formSlug: 'landorus-therian' },
  'thundurus (therian)': { pokeApiId: 10020, formSlug: 'thundurus-therian' },
  'thundurus (therian forme)': { pokeApiId: 10020, formSlug: 'thundurus-therian' },
  'therian thundurus': { pokeApiId: 10020, formSlug: 'thundurus-therian' },
  'tornadus (therian)': { pokeApiId: 10019, formSlug: 'tornadus-therian' },
  'tornadus (therian forme)': { pokeApiId: 10019, formSlug: 'tornadus-therian' },
  'therian tornadus': { pokeApiId: 10019, formSlug: 'tornadus-therian' },
  'enamorus (therian)': { pokeApiId: 10249, formSlug: 'enamorus-therian' },
  'enamorus (therian forme)': { pokeApiId: 10249, formSlug: 'enamorus-therian' },

  // Megas & Primals
  'mega mewtwo x': { pokeApiId: 10043, formSlug: 'mewtwo-mega-x' },
  'mega mewtwo y': { pokeApiId: 10044, formSlug: 'mewtwo-mega-y' },
  'mega charizard x': { pokeApiId: 10034, formSlug: 'charizard-mega-x' },
  'mega charizard y': { pokeApiId: 10035, formSlug: 'charizard-mega-y' },
  'mega metagross': { pokeApiId: 10076, formSlug: 'metagross-mega' },
  'mega rayquaza': { pokeApiId: 10079, formSlug: 'rayquaza-mega' },
  'primal kyogre': { pokeApiId: 10077, formSlug: 'kyogre-primal' },
  'kyogre (primal)': { pokeApiId: 10077, formSlug: 'kyogre-primal' },
  'primal groudon': { pokeApiId: 10078, formSlug: 'groudon-primal' },
  'groudon (primal)': { pokeApiId: 10078, formSlug: 'groudon-primal' },
  'mega lucario': { pokeApiId: 10059, formSlug: 'lucario-mega' },
  'mega garchomp': { pokeApiId: 10058, formSlug: 'garchomp-mega' },
  'mega tyranitar': { pokeApiId: 10049, formSlug: 'tyranitar-mega' },
  'mega salamence': { pokeApiId: 10089, formSlug: 'salamence-mega' },
  'mega gardevoir': { pokeApiId: 10051, formSlug: 'gardevoir-mega' },
  'mega gallade': { pokeApiId: 10068, formSlug: 'gallade-mega' },
  'mega gengar': { pokeApiId: 10038, formSlug: 'gengar-mega' },
  'mega heracross': { pokeApiId: 10047, formSlug: 'heracross-mega' },
  'mega pinsir': { pokeApiId: 10040, formSlug: 'pinsir-mega' },
  'mega scizor': { pokeApiId: 10046, formSlug: 'scizor-mega' },
  'mega alakazam': { pokeApiId: 10037, formSlug: 'alakazam-mega' },
  'mega blaziken': { pokeApiId: 10050, formSlug: 'blaziken-mega' },
  'mega sceptile': { pokeApiId: 10065, formSlug: 'sceptile-mega' },
  'mega swampert': { pokeApiId: 10064, formSlug: 'swampert-mega' },
  'mega venusaur': { pokeApiId: 10033, formSlug: 'venusaur-mega' },
  'mega blastoise': { pokeApiId: 10036, formSlug: 'blastoise-mega' },
  'mega houndoom': { pokeApiId: 10048, formSlug: 'houndoom-mega' },
  'mega aggron': { pokeApiId: 10053, formSlug: 'aggron-mega' },
  'mega gyarados': { pokeApiId: 10041, formSlug: 'gyarados-mega' },
  'mega aerodactyl': { pokeApiId: 10042, formSlug: 'aerodactyl-mega' },
  'mega ampharos': { pokeApiId: 10045, formSlug: 'ampharos-mega' },
  'mega banette': { pokeApiId: 10056, formSlug: 'banette-mega' },
  'mega absol': { pokeApiId: 10057, formSlug: 'absol-mega' },
  'mega manectric': { pokeApiId: 10055, formSlug: 'manectric-mega' },
  'mega glalie': { pokeApiId: 10074, formSlug: 'glalie-mega' },
  'mega abomasnow': { pokeApiId: 10060, formSlug: 'abomasnow-mega' },
  'mega beedrill': { pokeApiId: 10090, formSlug: 'beedrill-mega' },
  'mega pidgeot': { pokeApiId: 10073, formSlug: 'pidgeot-mega' },
  'mega kangaskhan': { pokeApiId: 10039, formSlug: 'kangaskhan-mega' },
  'mega lopunny': { pokeApiId: 10088, formSlug: 'lopunny-mega' },
  'mega altaria': { pokeApiId: 10067, formSlug: 'altaria-mega' },
  'mega latios': { pokeApiId: 10063, formSlug: 'latios-mega' },
  'mega latias': { pokeApiId: 10062, formSlug: 'latias-mega' },
  'mega diancie': { pokeApiId: 10075, formSlug: 'diancie-mega' },
  'mega sableye': { pokeApiId: 10066, formSlug: 'sableye-mega' },
  'mega mawile': { pokeApiId: 10052, formSlug: 'mawile-mega' },
  'mega medicham': { pokeApiId: 10054, formSlug: 'medicham-mega' },
  'mega sharpedo': { pokeApiId: 10070, formSlug: 'sharpedo-mega' },
  'mega camerupt': { pokeApiId: 10087, formSlug: 'camerupt-mega' },
  'mega audino': { pokeApiId: 10069, formSlug: 'audino-mega' },
  'mega slowbro': { pokeApiId: 10071, formSlug: 'slowbro-mega' },
  'mega steelix': { pokeApiId: 10072, formSlug: 'steelix-mega' },
  'mega greninja': { pokeApiId: 10117, formSlug: 'greninja-ash' },
  'mega delphox': { pokeApiId: 655, formSlug: 'delphox' },
  'mega dragonite': { pokeApiId: 149, formSlug: 'dragonite' },
  'mega skarmory': { pokeApiId: 10284, formSlug: 'skarmory-mega' },
  'mega clefable': { pokeApiId: 10278, formSlug: 'clefable-mega' },
  'mega falinks': { pokeApiId: 10303, formSlug: 'falinks-mega' },
  'mega starmie': { pokeApiId: 121, formSlug: 'starmie' },
  'mega froslass': { pokeApiId: 478, formSlug: 'froslass' },
  'mega hawlucha': { pokeApiId: 701, formSlug: 'hawlucha' },
  'mega malamar': { pokeApiId: 687, formSlug: 'malamar' },
  'mega dragalge': { pokeApiId: 691, formSlug: 'dragalge' },
  'mega drampa': { pokeApiId: 780, formSlug: 'drampa' },
  'mega pyroar': { pokeApiId: 668, formSlug: 'pyroar' },
  'mega chandelure': { pokeApiId: 609, formSlug: 'chandelure' },
  'mega excadrill': { pokeApiId: 530, formSlug: 'excadrill' },
  'mega scolipede': { pokeApiId: 545, formSlug: 'scolipede' },
  'mega scrafty': { pokeApiId: 560, formSlug: 'scrafty' },
  'mega eelektross': { pokeApiId: 604, formSlug: 'eelektross' },
  'mega chesnaught': { pokeApiId: 652, formSlug: 'chesnaught' },
  'mega victreebel': { pokeApiId: 71, formSlug: 'victreebel' },
  'mega meganium': { pokeApiId: 154, formSlug: 'meganium' },
  'mega feraligatr': { pokeApiId: 160, formSlug: 'feraligatr' },
  'mega emboar': { pokeApiId: 500, formSlug: 'emboar' },

  // Gigantamax Formes
  'gigantamax venusaur': { pokeApiId: 10195, formSlug: 'venusaur-gmax' },
  'gigantamax charizard': { pokeApiId: 10196, formSlug: 'charizard-gmax' },
  'gigantamax blastoise': { pokeApiId: 10197, formSlug: 'blastoise-gmax' },
  'gigantamax butterfree': { pokeApiId: 10198, formSlug: 'butterfree-gmax' },
  'gigantamax pikachu': { pokeApiId: 10199, formSlug: 'pikachu-gmax' },
  'gigantamax meowth': { pokeApiId: 10200, formSlug: 'meowth-gmax' },
  'gigantamax machamp': { pokeApiId: 10201, formSlug: 'machamp-gmax' },
  'gigantamax gengar': { pokeApiId: 10202, formSlug: 'gengar-gmax' },
  'gigantamax kingler': { pokeApiId: 10203, formSlug: 'kingler-gmax' },
  'gigantamax lapras': { pokeApiId: 10204, formSlug: 'lapras-gmax' },
  'gigantamax eevee': { pokeApiId: 10205, formSlug: 'eevee-gmax' },
  'gigantamax snorlax': { pokeApiId: 10206, formSlug: 'snorlax-gmax' },
  'gigantamax garbodor': { pokeApiId: 10207, formSlug: 'garbodor-gmax' },
  'gigantamax melmetal': { pokeApiId: 10208, formSlug: 'melmetal-gmax' },
  'gigantamax rillaboom': { pokeApiId: 10209, formSlug: 'rillaboom-gmax' },
  'gigantamax cinderace': { pokeApiId: 10210, formSlug: 'cinderace-gmax' },
  'gigantamax inteleon': { pokeApiId: 10211, formSlug: 'inteleon-gmax' },
  'gigantamax corviknight': { pokeApiId: 10212, formSlug: 'corviknight-gmax' },
  'gigantamax orbeetle': { pokeApiId: 10213, formSlug: 'orbeetle-gmax' },
  'gigantamax drednaw': { pokeApiId: 10214, formSlug: 'drednaw-gmax' },
  'gigantamax coalossal': { pokeApiId: 10215, formSlug: 'coalossal-gmax' },
  'gigantamax flapple': { pokeApiId: 10216, formSlug: 'flapple-gmax' },
  'gigantamax appletun': { pokeApiId: 10217, formSlug: 'appletun-gmax' },
  'gigantamax sandaconda': { pokeApiId: 10218, formSlug: 'sandaconda-gmax' },
  'gigantamax toxtricity': { pokeApiId: 10219, formSlug: 'toxtricity-amped-gmax' },
  'gigantamax centiskorch': { pokeApiId: 10220, formSlug: 'centiskorch-gmax' },
  'gigantamax hatterene': { pokeApiId: 10221, formSlug: 'hatterene-gmax' },
  'gigantamax grimmsnarl': { pokeApiId: 10222, formSlug: 'grimmsnarl-gmax' },
  'gigantamax alcremie': { pokeApiId: 10223, formSlug: 'alcremie-gmax' },
  'gigantamax copperajah': { pokeApiId: 10224, formSlug: 'copperajah-gmax' },
  'gigantamax duraludon': { pokeApiId: 10225, formSlug: 'duraludon-gmax' },
  'gigantamax urshifu': { pokeApiId: 10226, formSlug: 'urshifu-single-strike-gmax' },

  // Special Battle Formes & Legendaries
  'urshifu (single strike)': { pokeApiId: 892, formSlug: 'urshifu-single-strike' },
  'urshifu (rapid strike)': { pokeApiId: 10191, formSlug: 'urshifu-rapid-strike' },
  'zacian (crowned sword)': { pokeApiId: 10188, formSlug: 'zacian-crowned' },
  'crowned sword zacian': { pokeApiId: 10188, formSlug: 'zacian-crowned' },
  'zamazenta (crowned shield)': { pokeApiId: 10189, formSlug: 'zamazenta-crowned' },
  'crowned shield zamazenta': { pokeApiId: 10189, formSlug: 'zamazenta-crowned' },
  'eternatus': { pokeApiId: 890, formSlug: 'eternatus' },
  'keldeo (resolute forme)': { pokeApiId: 10024, formSlug: 'keldeo-resolute' },
  'indeedee (female)': { pokeApiId: 10186, formSlug: 'indeedee-female' },
  'basculin (white striped)': { pokeApiId: 10247, formSlug: 'basculin-white-striped' },

  // Galarian Regional Forms
  'galarian meowth': { pokeApiId: 10161, formSlug: 'meowth-galar' },
  'galarian ponyta': { pokeApiId: 10162, formSlug: 'ponyta-galar' },
  'galarian rapidash': { pokeApiId: 10163, formSlug: 'rapidash-galar' },
  'galarian slowpoke': { pokeApiId: 10164, formSlug: 'slowpoke-galar' },
  'galarian slowbro': { pokeApiId: 10165, formSlug: 'slowbro-galar' },
  "galarian farfetch'd": { pokeApiId: 10166, formSlug: 'farfetchd-galar' },
  'galarian weezing': { pokeApiId: 10167, formSlug: 'weezing-galar' },
  'galarian mr. mime': { pokeApiId: 10168, formSlug: 'mr-mime-galar' },
  'galarian articuno': { pokeApiId: 10169, formSlug: 'articuno-galar' },
  'galarian zapdos': { pokeApiId: 10170, formSlug: 'zapdos-galar' },
  'galarian moltres': { pokeApiId: 10171, formSlug: 'moltres-galar' },
  'galarian slowking': { pokeApiId: 10172, formSlug: 'slowking-galar' },
  'galarian corsola': { pokeApiId: 10173, formSlug: 'corsola-galar' },
  'galarian zigzagoon': { pokeApiId: 10174, formSlug: 'zigzagoon-galar' },
  'galarian linoone': { pokeApiId: 10175, formSlug: 'linoone-galar' },
  'galarian darumaka': { pokeApiId: 10176, formSlug: 'darumaka-galar' },
  'galarian darmanitan': { pokeApiId: 10177, formSlug: 'darmanitan-galar' },
  'galarian darmanitan (zen mode)': { pokeApiId: 10178, formSlug: 'darmanitan-galar-zen' },
  'galarian yamask': { pokeApiId: 10179, formSlug: 'yamask-galar' },
  'galarian stunfisk': { pokeApiId: 10180, formSlug: 'stunfisk-galar' },

  // Hisuian Regional Forms
  'hisuian growlithe': { pokeApiId: 10229, formSlug: 'growlithe-hisui' },
  'hisuian arcanine': { pokeApiId: 10230, formSlug: 'arcanine-hisui' },
  'hisuian voltorb': { pokeApiId: 10231, formSlug: 'voltorb-hisui' },
  'hisuian electrode': { pokeApiId: 10232, formSlug: 'electrode-hisui' },
  'hisuian typhlosion': { pokeApiId: 10233, formSlug: 'typhlosion-hisui' },
  'hisuian qwilfish': { pokeApiId: 10234, formSlug: 'qwilfish-hisui' },
  'hisuian sneasel': { pokeApiId: 10235, formSlug: 'sneasel-hisui' },
  'hisuian samurott': { pokeApiId: 10236, formSlug: 'samurott-hisui' },
  'hisuian lilligant': { pokeApiId: 10237, formSlug: 'lilligant-hisui' },
  'hisuian zorua': { pokeApiId: 10238, formSlug: 'zorua-hisui' },
  'hisuian zoroark': { pokeApiId: 10239, formSlug: 'zoroark-hisui' },
  'hisuian braviary': { pokeApiId: 10240, formSlug: 'braviary-hisui' },
  'hisuian sliggoo': { pokeApiId: 10241, formSlug: 'sliggoo-hisui' },
  'hisuian goodra': { pokeApiId: 10242, formSlug: 'goodra-hisui' },
  'hisuian avalugg': { pokeApiId: 10243, formSlug: 'avalugg-hisui' },
  'hisuian decidueye': { pokeApiId: 10244, formSlug: 'decidueye-hisui' },

  // Alolan Regional Forms
  'alolan rattata': { pokeApiId: 10091, formSlug: 'rattata-alola' },
  'alolan raticate': { pokeApiId: 10092, formSlug: 'raticate-alola' },
  'alolan raichu': { pokeApiId: 10100, formSlug: 'raichu-alola' },
  'alolan sandshrew': { pokeApiId: 10101, formSlug: 'sandshrew-alola' },
  'alolan sandslash': { pokeApiId: 10102, formSlug: 'sandslash-alola' },
  'alolan vulpix': { pokeApiId: 10103, formSlug: 'vulpix-alola' },
  'vulpix-alolan': { pokeApiId: 10103, formSlug: 'vulpix-alola' },
  'alolan ninetales': { pokeApiId: 10104, formSlug: 'ninetales-alola' },
  'alolan diglett': { pokeApiId: 10105, formSlug: 'diglett-alola' },
  'alolan dugtrio': { pokeApiId: 10106, formSlug: 'dugtrio-alola' },
  'alolan meowth': { pokeApiId: 10107, formSlug: 'meowth-alola' },
  'meowth (alolan)': { pokeApiId: 10107, formSlug: 'meowth-alola' },
  'alolan persian': { pokeApiId: 10108, formSlug: 'persian-alola' },
  'persian (alolan)': { pokeApiId: 10108, formSlug: 'persian-alola' },
  'alolan geodude': { pokeApiId: 10109, formSlug: 'geodude-alola' },
  'alolan graveler': { pokeApiId: 10110, formSlug: 'graveler-alola' },
  'alolan golem': { pokeApiId: 10111, formSlug: 'golem-alola' },
  'alolan grimer': { pokeApiId: 10112, formSlug: 'grimer-alola' },
  'alolan muk': { pokeApiId: 10113, formSlug: 'muk-alola' },
  'alolan exeggutor': { pokeApiId: 10114, formSlug: 'exeggutor-alola' },
  'alolan marowak': { pokeApiId: 10115, formSlug: 'marowak-alola' },

  // Paldean Regional Forms
  'paldean tauros': { pokeApiId: 10250, formSlug: 'tauros-paldea' },
  'paldean wooper': { pokeApiId: 10253, formSlug: 'wooper-paldea' },
};

export function getBasePokemonNames(): string[] {
  if (basePokemonNamesCache) return basePokemonNamesCache;

  const namesSet = new Set<string>();

  const extraBaseNames = [
    'Solgaleo', 'Lunala', 'Necrozma', 'Kyurem', 'Zekrom', 'Reshiram', 'Palkia', 'Dialga', 'Giratina',
    'Raichu', 'Pikachu', 'Eevee', 'Charizard', 'Blastoise', 'Venusaur', 'Mewtwo', 'Mew', 'Celebi',
    'Jirachi', 'Deoxys', 'Darkrai', 'Arceus', 'Victini', 'Keldeo', 'Meloetta', 'Genesect', 'Xerneas',
    'Yveltal', 'Zygarde', 'Diancie', 'Hoopa', 'Tapu Koko', 'Tapu Lele', 'Tapu Bulu', 'Tapu Fini',
    'Cosmog', 'Cosmoem', 'Nihilego', 'Buzzwole', 'Pheromosa', 'Xurkitree', 'Celesteela', 'Kartana', 'Guzzlord',
    'Poipole', 'Naganadel', 'Stakataka', 'Blacephalon', 'Zeraora', 'Meltan', 'Melmetal', 'Zacian', 'Zamazenta',
    'Eternatus', 'Zarude', 'Regieleki', 'Regidrago', 'Roaring Moon', 'Iron Valiant', 'Koraidon', 'Miraidon',
    'Frigibax', 'Arctibax', 'Baxcalibur', 'Gimmighoul', 'Gholdengo', 'Rillaboom', 'Cinderace', 'Inteleon',
    'Groudon', 'Kyogre', 'Rayquaza', 'Vivillon'
  ];
  extraBaseNames.forEach((n) => namesSet.add(n));

  for (const entry of POKEDEX_CATALOG) {
    if (entry?.names?.en) {
      namesSet.add(entry.names.en);
    }
  }

  for (const p of getPokemonRankings()) {
    const simplest = p.name
      .replace(/^Shadow\s+/i, '')
      .replace(/^Mega\s+/i, '')
      .replace(/^Primal\s+/i, '')
      .replace(/\s*\(.*?\)\s*/g, '')
      .trim();
    if (simplest) {
      namesSet.add(simplest);
    }
  }

  basePokemonNamesCache = Array.from(namesSet).sort((a, b) => b.length - a.length);
  return basePokemonNamesCache;
}

/**
 * Strips cosmetic prefixes and costume suffixes (e.g. "Clone ", "Armored ", "Female ", "wearing holiday attire")
 * while preserving biological/battle forms (Mega, Primal, Alolan, Galarian, Hisuian, Paldean, Origin, Therian, Gigantamax).
 */
export function stripPokemonCostumeModifiers(name: string): string {
  if (!name || typeof name !== 'string') return '';
  return name
    .replace(/\s+wearing\s+.*$/i, '')
    .replace(/\s+in\s+(?:a\s+)?(?:holiday|winter|summer|party|festive|halloween|costume).*$/i, '')
    .replace(/\bg-max\s+/gi, 'Gigantamax ')
    .replace(/^(?:clone|armored|apex|dynamax|female|male|shiny)\s+/i, '')
    .replace(/^(?:clone|armored|apex|dynamax|female|male|shiny)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getBasePokemonName(name: string): string {
  if (!name || typeof name !== 'string') return '';
  let baseName = name.trim();

  if (baseName.includes(',')) {
    baseName = baseName.split(',')[0].trim();
  }
  if (baseName.includes(' and ')) {
    baseName = baseName.split(' and ')[0].trim();
  }
  if (baseName.includes(' & ')) {
    baseName = baseName.split(' & ')[0].trim();
  }
  if (baseName.includes(' / ')) {
    baseName = baseName.split(' / ')[0].trim();
  }

  baseName = stripPokemonCostumeModifiers(
    baseName
      .replace(/^max\s+monday:\s*/gi, '')
      .replace(/^max\s+battles:\s*/gi, '')
      .replace(/^spotlight\s+hour:\s*/gi, '')
      .replace(/^community\s+day:\s*/gi, '')
      .replace(/^raid\s+hour:\s*/gi, '')
      .replace(/^raid\s+day:\s*/gi, '')
      .replace(/\s+during\s+max\s+monday/gi, '')
      .replace(/\s+during\s+max\s+battles?/gi, '')
      .replace(/\s+during/gi, '')
      .replace(/\s+in\s+mega\s+raids?/gi, '')
      .replace(/\s+in\s+shadow\s+raids?/gi, '')
      .replace(/\s+in\s+raids?/gi, '')
      .replace(/\s+raid\s+day/gi, '')
      .replace(/\s+raid\s+hour/gi, '')
      .replace(/\s+raid\s+battles/gi, '')
      .replace(/\s+raid\s+rotation/gi, '')
      .replace(/\s+raids?/gi, '')
      .replace(/\s+spotlight\s+hour/gi, '')
      .replace(/\s+community\s+day/gi, '')
      .replace(/\s+max\s+monday/gi, '')
      .replace(/\s+takeover/gi, '')
      .replace(/\s+classic/gi, '')
      .trim()
  );

  const lowerName = baseName.toLowerCase();

  // 1. Check if the name matches a special form in our artwork map first (including Gigantamax & regionals)
  const cleanSpecialKey = lowerName.replace(/^shadow\s+/i, '').replace(/\s*\(.*?\)\s*/g, '').trim();
  if (SPECIAL_FORM_ARTWORK_MAP[lowerName] || SPECIAL_FORM_ARTWORK_MAP[cleanSpecialKey]) {
    return baseName.replace(/^shadow\s+/i, '').trim();
  }

  // Strip Gigantamax/G-Max now if it wasn't matched in SPECIAL_FORM_ARTWORK_MAP
  baseName = baseName
    .replace(/^gigantamax\s+/gi, '')
    .replace(/^g-max\s+/gi, '')
    .trim();
  const strippedLower = baseName.toLowerCase();

  const knownNames = getBasePokemonNames();

  for (const known of knownNames) {
    const lowerKnown = known.toLowerCase();
    if (strippedLower.includes(lowerKnown)) {
      const regionalMatch = strippedLower.match(/\b(alolan|galarian|hisuian|paldean)\b/i);
      if (regionalMatch) {
        const prefix = regionalMatch[1].charAt(0).toUpperCase() + regionalMatch[1].slice(1).toLowerCase();
        return `${prefix} ${known}`;
      }
      if (/mega/i.test(name)) {
        let suffix = '';
        if (/\s+x\b/i.test(name)) suffix = ' X';
        else if (/\s+y\b/i.test(name)) suffix = ' Y';
        return `Mega ${known}${suffix}`;
      }
      if (/primal/i.test(name)) {
        return `Primal ${known}`;
      }
      return known;
    }
  }

  baseName = baseName.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  baseName = baseName
    .replace(/^Shadow\s+/i, '')
    .replace(/^Apex\s+/i, '')
    .replace(/^Dynamax\s+/i, '')
    .replace(/^Gigantamax\s+/i, '')
    .replace(/^G-Max\s+/i, '')
    .trim();

  return baseName.trim();
}

const EXTRA_POKEDEX_IDS: Record<string, number> = {
  paras: 46,
  parasect: 47,
  meowth: 52,
  persian: 53,
  shellder: 90,
  cloyster: 91,
  staryu: 120,
  starmie: 121,
  delibird: 225,
  shroomish: 285,
  breloom: 286,
  sableye: 302,
  chimecho: 358,
  combee: 415,
  vespiquen: 416,
  audino: 531,
  trubbish: 568,
  garbodor: 569,
  foongus: 590,
  amoonguss: 591,
  vivillon: 666,
  morelull: 755,
  shiinotic: 756,
};

export function getBaseSpeciesDexId(name: string): number | null {
  if (!name) return null;
  const cleaned = stripPokemonCostumeModifiers(name)
    .toLowerCase()
    .replace(/^shadow\s+/i, '')
    .replace(/^(mega|primal|alolan|hisuian|galarian|paldean|gigantamax|g-max|origin|therian|crowned\s+sword|crowned\s+shield|dusk\s+mane|dawn\s+wings|ultra|black|white)\s+/i, '')
    .replace(/\s*\(.*?\)\s*/g, '')
    .replace(/\s+[xy]$/i, '')
    .trim();

  if (EXTRA_POKEDEX_IDS[cleaned]) return EXTRA_POKEDEX_IDS[cleaned];
  const catalogMap = getPokedexNameLookup();
  if (catalogMap[cleaned]) return catalogMap[cleaned];
  const compact = cleaned.replace(/[^a-z0-9]/g, '');
  if (catalogMap[compact]) return catalogMap[compact];
  return null;
}

export function getPokemonArtworkWithFallback(
  name: string,
  isShiny: boolean = false
): { imageUrl: string; fallbackUrl: string; dexId: number | null } {
  const imageUrl = getPokemonIconUrl(name, isShiny);
  const baseDexId = getBaseSpeciesDexId(name);
  const resolvedDexId = baseDexId || getPokedexIdByName(name);
  const fallbackUrl = baseDexId
    ? getOfficialArtworkUrl(baseDexId, false)
    : resolvedDexId
      ? getOfficialArtworkUrl(resolvedDexId, false)
      : LOCAL_POKEBALL_FALLBACK;
  return {
    imageUrl,
    fallbackUrl,
    dexId: resolvedDexId,
  };
}

export function getPokedexIdByName(name: string): number | null {
  if (!name) return null;
  const strippedCostume = stripPokemonCostumeModifiers(name).toLowerCase();
  const cleanName = getBasePokemonName(name).toLowerCase();
  const directKey = name.toLowerCase().trim();
  const directNoShadow = strippedCostume.replace(/^shadow\s+/i, '').trim();

  if (SPECIAL_FORM_ARTWORK_MAP[directKey]) {
    return SPECIAL_FORM_ARTWORK_MAP[directKey].pokeApiId;
  }
  if (SPECIAL_FORM_ARTWORK_MAP[strippedCostume]) {
    return SPECIAL_FORM_ARTWORK_MAP[strippedCostume].pokeApiId;
  }
  if (SPECIAL_FORM_ARTWORK_MAP[directNoShadow]) {
    return SPECIAL_FORM_ARTWORK_MAP[directNoShadow].pokeApiId;
  }
  if (SPECIAL_FORM_ARTWORK_MAP[cleanName]) {
    return SPECIAL_FORM_ARTWORK_MAP[cleanName].pokeApiId;
  }

  if (EXTRA_POKEDEX_IDS[directKey]) return EXTRA_POKEDEX_IDS[directKey];
  if (EXTRA_POKEDEX_IDS[directNoShadow]) return EXTRA_POKEDEX_IDS[directNoShadow];
  if (EXTRA_POKEDEX_IDS[cleanName]) return EXTRA_POKEDEX_IDS[cleanName];

  const catalogMap = getPokedexNameLookup();
  const strippedBase = cleanName
    .replace(/^(mega|primal|alolan|hisuian|galarian|paldean|gigantamax)\s+/i, '')
    .replace(/\s+[xy]$/i, '')
    .trim();

  if (catalogMap[directKey]) return catalogMap[directKey];
  if (catalogMap[directNoShadow]) return catalogMap[directNoShadow];
  if (catalogMap[cleanName]) return catalogMap[cleanName];
  if (catalogMap[strippedBase]) return catalogMap[strippedBase];
  if (catalogMap[strippedBase.replace(/[^a-z0-9]/g, '')]) {
    return catalogMap[strippedBase.replace(/[^a-z0-9]/g, '')];
  }

  const rankings = getPokemonRankings();
  let found = rankings.find((p) => p.name.toLowerCase() === cleanName);
  if (found) return found.pokedexId;

  found = rankings.find((p) => getBasePokemonName(p.name).toLowerCase() === cleanName);
  if (found) return found.pokedexId;

  return null;
}

let pokemonIconOverridesCache: Record<string, string> = {};

export function setPokemonIconOverrides(overrides: Record<string, string>): void {
  pokemonIconOverridesCache = { ...(overrides || {}) };
}

export function getPokemonIconUrl(name: string, isShiny?: boolean): string {
  if (!name) {
    return LOCAL_POKEBALL_FALLBACK;
  }

  const baseName = getBasePokemonName(name);
  const cleanKey = baseName.toLowerCase().trim();
  const directKey = name.toLowerCase().trim();

  if (isShiny) {
    if (pokemonIconOverridesCache[cleanKey + '_shiny']) {
      return pokemonIconOverridesCache[cleanKey + '_shiny'];
    }
    if (pokemonIconOverridesCache[directKey + '_shiny']) {
      return pokemonIconOverridesCache[directKey + '_shiny'];
    }
  }

  if (pokemonIconOverridesCache[cleanKey]) {
    return pokemonIconOverridesCache[cleanKey];
  }
  if (pokemonIconOverridesCache[directKey]) {
    return pokemonIconOverridesCache[directKey];
  }

  // 1. Check special form map (Dusk Mane, Dawn Wings, Mega Mewtwo X/Y, Regional & Gigantamax forms, etc.)
  const strippedDirect = stripPokemonCostumeModifiers(name).toLowerCase();
  const directNoShadow = strippedDirect.replace(/^shadow\s+/i, '').trim();
  const specialForm =
    SPECIAL_FORM_ARTWORK_MAP[directKey] ||
    SPECIAL_FORM_ARTWORK_MAP[strippedDirect] ||
    SPECIAL_FORM_ARTWORK_MAP[directNoShadow] ||
    SPECIAL_FORM_ARTWORK_MAP[cleanKey];

  if (specialForm) {
    return getOfficialArtworkUrl(specialForm.pokeApiId, Boolean(isShiny));
  }

  // 2. Unified PokeAPI/sprites resolution via Pokédex ID (supports NEXT_PUBLIC_SPRITES_CDN_BASE override)
  const pokedexId = getPokedexIdByName(name) || getPokedexIdByName(baseName);
  if (pokedexId) {
    return getOfficialArtworkUrl(pokedexId, Boolean(isShiny));
  }

  return LOCAL_POKEBALL_FALLBACK;
}

export function handlePokemonImageError(img: HTMLImageElement, name: string, isShiny?: boolean): void {
  if (!name) {
    img.onerror = null;
    img.src = LOCAL_POKEBALL_FALLBACK;
    return;
  }

  const baseName = getBasePokemonName(name);
  const cleanKey = baseName.toLowerCase().trim();
  const directKey = name.toLowerCase().trim();
  const strippedDirect = stripPokemonCostumeModifiers(name).toLowerCase();
  const directNoShadow = strippedDirect.replace(/^shadow\s+/i, '').trim();
  const specialForm =
    SPECIAL_FORM_ARTWORK_MAP[directKey] ||
    SPECIAL_FORM_ARTWORK_MAP[strippedDirect] ||
    SPECIAL_FORM_ARTWORK_MAP[directNoShadow] ||
    SPECIAL_FORM_ARTWORK_MAP[cleanKey];

  const resolvedId = specialForm?.pokeApiId || getPokedexIdByName(name) || getPokedexIdByName(baseName);
  const baseSpeciesId = getBaseSpeciesDexId(name);

  // Fallback Step 0: If a special form ID (>= 10000) failed to load, fall back to base species official artwork
  if (resolvedId && resolvedId >= 10000 && baseSpeciesId && baseSpeciesId !== resolvedId && !img.getAttribute('data-fb-base-art')) {
    img.setAttribute('data-fb-base-art', 'true');
    img.src = getOfficialArtworkUrl(baseSpeciesId, false);
    return;
  }

  // Fallback Step 1: PokeAPI Home 3D sprite
  if (resolvedId && !img.getAttribute('data-fb-home')) {
    img.setAttribute('data-fb-home', 'true');
    img.src = getHomeSpriteUrl(resolvedId, Boolean(isShiny));
    return;
  }

  // Fallback Step 2: PokeAPI Official Artwork (non-shiny if shiny failed)
  if (resolvedId && isShiny && !img.getAttribute('data-fb-normal-art')) {
    img.setAttribute('data-fb-normal-art', 'true');
    img.src = getOfficialArtworkUrl(resolvedId, false);
    return;
  }

  // Fallback Step 3: PokeAPI Front Default 2D Sprite
  if (resolvedId && !img.getAttribute('data-fb-default')) {
    img.setAttribute('data-fb-default', 'true');
    img.src = getDefaultSpriteUrl(resolvedId, Boolean(isShiny));
    return;
  }

  // Final Fallback: Clean local SVG Pokéball
  img.onerror = null;
  img.src = LOCAL_POKEBALL_FALLBACK;
}

function getBannerForEventType(eventType?: string, hintUrl?: string): string {
  const combined = `${eventType || ''} ${hintUrl || ''}`.toLowerCase();
  if (combined.includes('rocket')) return EVENT_BANNER_MAP.rocket;
  if (combined.includes('raid-hour') || combined.includes('raidhour') || combined.includes('raid')) {
    return EVENT_BANNER_MAP.raidHour;
  }
  if (combined.includes('spotlight')) return EVENT_BANNER_MAP.spotlight;
  if (combined.includes('community-day') || combined.includes('communityday') || combined.includes('community')) {
    return EVENT_BANNER_MAP.communityDay;
  }
  if (combined.includes('mega') || combined.includes('primal')) return EVENT_BANNER_MAP.mega;
  if (combined.includes('max-battle') || combined.includes('max-monday') || combined.includes('dynamax') || combined.includes('gigantamax')) {
    return EVENT_BANNER_MAP.maxBattle;
  }
  if (combined.includes('pokelid') || combined.includes('manhole')) return EVENT_BANNER_MAP.pokelid;
  return EVENT_BANNER_MAP.default;
}

function resolveLegacyItemUrl(url: string): string {
  const lower = decodeURIComponent(url).toLowerCase();
  for (const [key, localPath] of Object.entries(LOCAL_ITEM_ICON_MAP)) {
    if (lower.includes(key) || lower.includes(key.replace(/-/g, ' '))) {
      return localPath;
    }
  }
  return LOCAL_POKEBALL_FALLBACK;
}

const PROHIBITED_MEDIA_HOST_RE = /leekduck\.com|unsplash\.com|pokemondb\.net|zechrales|pogoassets|pokeminers|pokemon-go-api\/assets|local\.pokemon\.jp\/img|wikia\.nocookie\.net/i;

/**
 * Resolves any image URL cleanly to PokeAPI sprites (with NEXT_PUBLIC_SPRITES_CDN_BASE override)
 * or local self-hosted SVG banners & item icons. Never hotlinks prohibited third-party CDNs.
 */
export function resolveImage(url: string | undefined, eventType?: string, name?: string, isShiny?: boolean): string {
  if (isShiny && name) {
    return getPokemonIconUrl(name, true);
  }

  // Always prefer the featured Pokémon sprite when a known Pokémon name is present
  if (name) {
    const baseName = getBasePokemonName(name);
    const knownNames = getBasePokemonNames();
    const hasKnownPokemon = knownNames.some(
      (kn) =>
        name.toLowerCase().includes(kn.toLowerCase()) ||
        (baseName && baseName.toLowerCase().includes(kn.toLowerCase()))
    );

    if (hasKnownPokemon && baseName) {
      return getPokemonIconUrl(name, isShiny);
    }
  }

  if (!url) {
    return getFallbackImage(eventType, name, isShiny);
  }

  // Intercept any prohibited external asset host (legacy caches / external payloads)
  if (PROHIBITED_MEDIA_HOST_RE.test(url)) {
    const lowerUrl = url.toLowerCase();

    // Legacy Pokémon icon filename -> extract Pokédex number directly
    const dexMatch = lowerUrl.match(/pokemon_icon_(\d+)(?:_\d+)?/) || lowerUrl.match(/\/pm(\d+)[._]/);
    if (dexMatch) {
      const dexId = parseInt(dexMatch[1], 10);
      if (dexId > 0) {
        return getOfficialArtworkUrl(dexId, Boolean(isShiny));
      }
      return LOCAL_POKEBALL_FALLBACK;
    }

    if (lowerUrl.includes('/items/')) {
      return resolveLegacyItemUrl(url);
    }

    return getBannerForEventType(eventType, lowerUrl);
  }

  return url;
}

/**
 * Recursively strips/rewrites prohibited third-party URLs from SSR event/raid payloads
 * before serializing props into Next.js RSC HTML, ensuring zero hotlinks leak into static pages.
 */
export function sanitizeExternalMediaForSsr<T>(value: T): T {
  const walk = (val: any): any => {
    if (typeof val === 'string') {
      if (PROHIBITED_MEDIA_HOST_RE.test(val)) {
        if (/leekduck\.com\/events\//i.test(val)) {
          return '';
        }
        return resolveImage(val);
      }
      return val;
    }
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === 'object') {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        if ((k === 'image' || k === 'icon') && typeof v === 'string' && PROHIBITED_MEDIA_HOST_RE.test(v)) {
          const safeType = typeof val.eventType === 'string' ? val.eventType : undefined;
          const safeName =
            typeof val.name === 'string'
              ? val.name
              : typeof val.name?.en === 'string'
              ? val.name.en
              : undefined;
          out[k] = resolveImage(v, safeType, safeName);
        } else if (k === 'link' && typeof v === 'string' && /leekduck\.com/i.test(v)) {
          out[k] = '';
        } else {
          out[k] = walk(v);
        }
      }
      return out;
    }
    return val;
  };
  return walk(value);
}

/**
 * Returns a local SVG banner or Pokémon artwork fallback URL for a given event type or Pokémon name.
 */
export function getFallbackImage(eventType?: string, name?: string, isShiny?: boolean): string {
  if (name) {
    try {
      const baseName = getBasePokemonName(name);
      if (baseName) {
        const dexId = getPokedexIdByName(name) || getPokedexIdByName(baseName);
        if (dexId) {
          return getPokemonIconUrl(baseName, isShiny);
        }
      }
    } catch (e) {
      console.warn('Failed to resolve fallback icon using getPokemonIconUrl:', e);
    }
  }

  return getBannerForEventType(eventType);
}

/**
 * Returns the exact header avatar sprite URL for an event card.
 * For Spotlight Hours, Community Days, Max Mondays/Battles, and Raids, returns the Pokémon sprite photo.
 */
export function getEventHeaderAvatar(
  event: { eventType?: string; name?: string; image?: string; extraData?: any },
  bosses?: any[]
): string {
  const type = (event.eventType || '').toLowerCase();
  const name = event.name || '';
  const imgUrl = (event.image || '').toLowerCase();

  // 1. Spotlight Hours, Community Days, Max Mondays / Max Battles:
  if (
    type.includes('spotlight') ||
    type.includes('community') ||
    type.includes('max-monday') ||
    type.includes('max-battle') ||
    type.includes('dynamax') ||
    type.includes('gigantamax') ||
    imgUrl.includes('spotlight') ||
    imgUrl.includes('community') ||
    imgUrl.includes('max-battle')
  ) {
    let pName =
      event.extraData?.spotlight?.name ||
      event.extraData?.communityday?.name ||
      event.extraData?.communityday?.featuredPokemon;
    if (!pName) {
      pName = getBasePokemonName(name);
    }
    if (pName) {
      const knownNames = getBasePokemonNames();
      const isKnown = knownNames.some(
        (kn) =>
          name.toLowerCase().includes(kn.toLowerCase()) ||
          pName.toLowerCase().includes(kn.toLowerCase())
      );
      if (isKnown) {
        return getPokemonIconUrl(pName);
      }
    }
  }

  // 2. Raid Hours & Raid Battles with boss list
  if (bosses && bosses.length === 1 && bosses[0]?.name) {
    return getPokemonIconUrl(bosses[0].name, bosses[0].canBeShiny);
  }
  if (type.includes('raid')) {
    const pName = getBasePokemonName(name);
    if (pName) {
      const knownNames = getBasePokemonNames();
      if (knownNames.some((kn) => name.toLowerCase().includes(kn.toLowerCase()))) {
        return getPokemonIconUrl(pName);
      }
    }
  }

  // 3. Fallback to standard resolveImage for other event types
  return resolveImage(event.image, event.eventType, event.name);
}

/**
 * Robustly extracts all featured Pokémon names from an event object or title string.
 */
export function extractEventPokemonNames(event: { name?: string; eventType?: string; extraData?: any }): string[] {
  if (!event) return [];
  const foundNames: string[] = [];
  const addName = (n: string) => {
    if (!n || typeof n !== 'string') return;
    const base = getBasePokemonName(n);
    if (base && !foundNames.some((existing) => existing.toLowerCase() === base.toLowerCase())) {
      foundNames.push(base);
    }
  };

  const extra = event.extraData || {};

  if (extra.spotlight?.name) addName(extra.spotlight.name);
  if (extra.communityday?.name) addName(extra.communityday.name);
  if (extra.communityday?.featuredPokemon) addName(extra.communityday.featuredPokemon);

  const bossLists = [extra.raidbattles?.bosses, extra.raids, extra.bosses, extra.maxbattles?.bosses, extra.dynamax];
  bossLists.forEach((list) => {
    if (Array.isArray(list)) {
      list.forEach((item) => {
        if (typeof item === 'string') addName(item);
        else if (typeof item === 'object' && item?.name) addName(item.name);
      });
    }
  });

  const name = event.name || '';
  if (name) {
    const baseFromTitle = getBasePokemonName(name);
    if (baseFromTitle) {
      addName(baseFromTitle);
    }

    const known = getBasePokemonNames();
    const lowerName = name.toLowerCase();

    for (const pkmn of known) {
      const lowerPkmn = pkmn.toLowerCase();
      if (lowerName.includes(lowerPkmn)) {
        addName(pkmn);
      }
    }
  }

  return foundNames;
}
