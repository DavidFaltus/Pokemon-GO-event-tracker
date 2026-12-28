import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { dataStore } from '../dataStore';
import {
  fetchLiveRocketLineups,
  parseBulbapediaLeaderWikitext,
  parseFandomPsmSlot,
  parseFandomRocketGruntsWikitext,
  parseFandomRocketLeadersWikitext
} from './liveRocketIngest';

const SAMPLE_FANDOM_GIOVANNI = `
===Battle party===
{{LP|Giovanni|
{{GRP|h3=t|white=t|{{PSM|Persian|Normal}}
|{{PSM|Machamp|Fighting}}{{PSM|Kangaskhan|Normal}}{{PSM|Rhyperior|Ground|Rock}}
|{{PSM|Zekrom|Dragon|Electric|s}}
}}}}
`;

const SAMPLE_FANDOM_LEADERS = `
===Battle parties===
{{LP|Arlo|
{{GRP|white=t|h1=t|{{PSM|Grimer|Poison|Dark|ci=Grimer alolan|form=Alolan|s}}
|{{PSM|Slowbro|Water|Psychic}}{{PSM|Steelix|Steel|Ground}}{{PSM|Golurk|Ground|Ghost}}
|{{PSM|Charizard|Fire|Flying}}{{PSM|Alakazam|Psychic}}{{PSM|Scizor|Bug|Steel}}
}}}}
{{LP|Cliff|
{{GRP|white=t|h1=t|{{PSM|Cubone|Ground||s}}
|{{PSM|Weezing|Poison|Fairy|ci=Weezing galarian|form=Galarian}}{{PSM|Snorlax|Normal}}{{PSM|Golurk|Ground|Ghost}}
|{{PSM|Tyranitar|Rock|Dark}}{{PSM|Camerupt|Fire|Ground}}{{PSM|Gallade|Psychic|Fighting}}
}}}}
{{LP|Sierra|
{{GRP|white=t|h1=t|{{PSM|Pancham|Fighting||s}}
|{{PSM|Blastoise|Water}}{{PSM|Flygon|Ground|Dragon}}{{PSM|Ferrothorn|Grass|Steel}}
|{{PSM|Steelix|Steel|Ground}}{{PSM|Houndoom|Dark|Fire}}{{PSM|Milotic|Water}}
}}}}
`;

const SAMPLE_FANDOM_GRUNTS = `
{{GP|Dragon|g=female|1b=Female Grunt|ROAR! ...How'd that sound?|
{{GRP|white=t|h1=t|{{PSM|Axew|Dragon||s}}{{PSM|Deino|Dark|Dragon|s}}{{PSM|Noibat|Flying|Dragon|s}}
|{{PSM|Exeggutor|Grass|Dragon|ci=Exeggutor alolan|form=Alolan}}{{PSM|Dragonair|Dragon}}
|{{PSM|Dragonite|Dragon|Flying}}
}}}}
{{GP|Water|g=female|1b=Female Grunt|These waters are treacherous!|
{{GRP|white=t|h1=t|{{PSM|Mudkip|Water||s}}{{PSM|Tentacool|Water|Poison|s}}
|{{PSM|Poliwhirl|Water}}
|{{PSM|Swampert|Water|Ground}}
}}}}
{{GP||g=female|1b=Female Grunt|Winning is for winners.<br>Don't bother. I've already won.|
{{GRP|white=t|h1=t|{{PSM|Snorlax|Normal||s}}{{PSM|Lapras|Water|Ice|s}}
|{{PSM|Snorlax|Normal}}
|{{PSM|Dragonite|Dragon|Flying}}
}}}}
{{GP||g=female|1b=Decoy Grunt ([[Giovanni]])|Looking for the boss? HA. Try again!|
{{GRP|white=t|h1=t|{{PSM|Bellsprout|Grass|Poison|s}}
|{{PSM|Raticate|Normal}}{{PSM|Weepinbell|Grass|Poison}}
|{{PSM|Raticate|Normal}}{{PSM|Snorlax|Normal}}
}}}}
`;

const SAMPLE_BULBAPEDIA_SIERRA = `
{{go-lineup
|color={{yellow color}}|headcolor={{yellow color light}}|bordercolor=666
|title=Leader Sierra
|pokemon1={{MSP/GO|shadow=yes|size=80|0674|Pancham|shiny=yes}}
|pokemon2={{MSP/GO|shadow=yes|size=80|0009|Blastoise}}{{MSP/GO|shadow=yes|size=80|0330|Flygon}}{{MSP/GO|shadow=yes|size=80|0598|Ferrothorn}}
|pokemon3={{MSP/GO|shadow=yes|size=80|0208|Steelix}}{{MSP/GO|shadow=yes|size=80|0229|Houndoom}}{{MSP/GO|shadow=yes|size=80|0350|Milotic}}
|catch1=yes
}}
`;

const SAMPLE_BULBAPEDIA_ARLO = `
{{go-lineup
|pokemon1={{MSP/GO|shadow=yes|size=80|0088A|Grimer|Alolan Grimer|shiny=yes}}
|pokemon2={{MSP/GO|shadow=yes|size=80|0080|Slowbro}}{{MSP/GO|shadow=yes|size=80|0208|Steelix}}
|pokemon3={{MSP/GO|shadow=yes|size=80|0006|Charizard}}{{MSP/GO|shadow=yes|size=80|0212|Scizor}}
|catch1=yes
}}
`;

const SAMPLE_BULBAPEDIA_CLIFF = `
{{go-lineup
|pokemon1={{MSP/GO|shadow=yes|size=80|0104|Cubone|shiny=yes}}
|pokemon2={{MSP/GO|shadow=yes|size=80|0110G|Weezing|Galarian Weezing}}{{MSP/GO|shadow=yes|size=80|0143|Snorlax}}
|pokemon3={{MSP/GO|shadow=yes|size=80|0248|Tyranitar}}{{MSP/GO|shadow=yes|size=80|0475|Gallade}}
|catch1=yes
}}
`;

const SAMPLE_BULBAPEDIA_GIOVANNI = `
{{go-lineup
|catch3=yes
|pokemon1={{MSP/GO|size=80|shadow=yes|0053|Persian}}
|pokemon2={{MSP/GO|size=80|shadow=yes|0068|Machamp}}{{MSP/GO|size=80|shadow=yes|0115|Kangaskhan}}{{MSP/GO|size=80|shadow=yes|0464|Rhyperior}}
|pokemon3={{MSP/GO|size=80|shadow=yes|0644|Zekrom|shiny=yes}}
}}
`;

describe('liveRocketIngest', () => {
  const TEST_PREFIX = 'test_rocket_ingest_';

  beforeEach(async () => {
    process.env.ROTATION_STORE_PREFIX = TEST_PREFIX;
    await dataStore.delete(`${TEST_PREFIX}live_rocket_lineups_cache`);
  });

  afterEach(async () => {
    await dataStore.delete(`${TEST_PREFIX}live_rocket_lineups_cache`);
    delete process.env.ROTATION_STORE_PREFIX;
  });

  it('parses regional forms, types, and shiny flags from Fandom PSM templates', () => {
    const slot = parseFandomPsmSlot(
      '{{PSM|Grimer|Poison|Dark|ci=Grimer alolan|form=Alolan|s}}{{PSM|Weezing|Poison|Fairy|form=Galarian}}',
      true
    );
    expect(slot).toEqual([
      { name: 'Alolan Grimer', types: ['Poison', 'Dark'], isEncounter: true, canBeShiny: true },
      { name: 'Galarian Weezing', types: ['Poison', 'Fairy'], isEncounter: true }
    ]);
  });

  it('parses Giovanni, Cliff, Arlo, and Sierra accurately from Fandom wikitext', () => {
    const leaders = parseFandomRocketLeadersWikitext(SAMPLE_FANDOM_LEADERS, SAMPLE_FANDOM_GIOVANNI);
    expect(leaders.map(l => l.name)).toEqual(['Giovanni', 'Cliff', 'Arlo', 'Sierra']);

    const sierra = leaders.find(l => l.name === 'Sierra')!;
    expect(sierra.firstPokemon?.map(p => p.name)).toEqual(['Pancham']);
    expect(sierra.firstPokemon?.[0].isEncounter).toBe(true);
    expect(sierra.firstPokemon?.[0].canBeShiny).toBe(true);
    expect(sierra.secondPokemon?.map(p => p.name)).toEqual(['Blastoise', 'Flygon', 'Ferrothorn']);
    expect(sierra.thirdPokemon?.map(p => p.name)).toEqual(['Steelix', 'Houndoom', 'Milotic']);

    const arlo = leaders.find(l => l.name === 'Arlo')!;
    expect(arlo.firstPokemon?.map(p => p.name)).toEqual(['Alolan Grimer']);

    const cliff = leaders.find(l => l.name === 'Cliff')!;
    expect(cliff.firstPokemon?.map(p => p.name)).toEqual(['Cubone']);
    expect(cliff.secondPokemon?.map(p => p.name)).toContain('Galarian Weezing');

    const giovanni = leaders.find(l => l.name === 'Giovanni')!;
    expect(giovanni.thirdPokemon?.map(p => p.name)).toEqual(['Zekrom']);
    expect(giovanni.thirdPokemon?.[0].isEncounter).toBe(true);
  });

  it('parses Grunt types, real quotes, and catchable Shadow Pokémon from Fandom wikitext', () => {
    const grunts = parseFandomRocketGruntsWikitext(SAMPLE_FANDOM_GRUNTS);
    expect(grunts).toHaveLength(4);

    const dragon = grunts.find(g => g.type === 'Dragon')!;
    expect(dragon.quote).toBe("ROAR! ...How'd that sound?");
    expect(dragon.firstPokemon?.map(p => p.name)).toEqual(['Axew', 'Deino', 'Noibat']);
    expect(dragon.secondPokemon?.map(p => p.name)).toContain('Alolan Exeggutor');

    const typeless = grunts.find(g => g.quote === 'Winning is for winners.')!;
    expect(typeless.firstPokemon?.map(p => p.name)).toEqual(['Snorlax', 'Lapras']);

    const decoy = grunts.find(g => g.name === 'Decoy Grunt')!;
    expect(decoy).toBeDefined();
    expect(decoy.name).not.toContain('Giovanni');
    expect(decoy.firstPokemon?.map(p => p.name)).toEqual(['Bellsprout']);
  });

  it('parses Bulbapedia go-lineup templates accurately including regional forms', () => {
    const sierra = parseBulbapediaLeaderWikitext('Sierra', SAMPLE_BULBAPEDIA_SIERRA)!;
    expect(sierra.firstPokemon?.[0].name).toBe('Pancham');
    expect(sierra.firstPokemon?.[0].canBeShiny).toBe(true);
    expect(sierra.secondPokemon?.map(p => p.name)).toEqual(['Blastoise', 'Flygon', 'Ferrothorn']);
    expect(sierra.thirdPokemon?.map(p => p.name)).toEqual(['Steelix', 'Houndoom', 'Milotic']);

    const arlo = parseBulbapediaLeaderWikitext('Arlo', SAMPLE_BULBAPEDIA_ARLO)!;
    expect(arlo.firstPokemon?.[0].name).toBe('Alolan Grimer');

    const cliff = parseBulbapediaLeaderWikitext('Cliff', SAMPLE_BULBAPEDIA_CLIFF)!;
    expect(cliff.secondPokemon?.map(p => p.name)).toContain('Galarian Weezing');
  });

  it('fetches from primary Fandom MediaWiki API, caches in dataStore, and falls back to Bulbapedia if primary fails', async () => {
    const now = Date.parse('2026-12-28T14:00:00Z');
    let callCount = 0;

    const fandomMock = async (url: string) => {
      callCount++;
      if (url.includes('Team_GO_Rocket_Leaders')) return { parse: { wikitext: { '*': SAMPLE_FANDOM_LEADERS } } };
      if (url.includes('page=Giovanni')) return { parse: { wikitext: { '*': SAMPLE_FANDOM_GIOVANNI } } };
      if (url.includes('Team_GO_Rocket_Grunts')) return { parse: { wikitext: { '*': SAMPLE_FANDOM_GRUNTS } } };
      throw new Error('Unexpected URL ' + url);
    };

    const first = await fetchLiveRocketLineups({ nowMs: now, httpGet: fandomMock });
    expect(first.source).toBe('fandom-wiki');
    expect(first.lineups.length).toBe(8); // 4 leaders + 4 grunts
    expect(callCount).toBe(3);

    // Second call within TTL uses cache
    const second = await fetchLiveRocketLineups({ nowMs: now + 60_000, httpGet: fandomMock });
    expect(second.source).toBe('cache');
    expect(second.provider).toBe('fandom-wiki');
    expect(callCount).toBe(3);

    // Force refresh where Fandom fails -> falls back to Bulbapedia
    const fallbackMock = async (url: string) => {
      if (url.includes('fandom.com')) throw new Error('503 Unavailable');
      if (url.includes('Giovanni_(GO)')) return { parse: { wikitext: { '*': SAMPLE_BULBAPEDIA_GIOVANNI } } };
      if (url.includes('Cliff_(GO)')) return { parse: { wikitext: { '*': SAMPLE_BULBAPEDIA_CLIFF } } };
      if (url.includes('page=Arlo')) return { parse: { wikitext: { '*': SAMPLE_BULBAPEDIA_ARLO } } };
      if (url.includes('page=Sierra')) return { parse: { wikitext: { '*': SAMPLE_BULBAPEDIA_SIERRA } } };
      throw new Error('Unexpected URL ' + url);
    };

    const fallback = await fetchLiveRocketLineups({
      force: true,
      nowMs: now + 120_000,
      httpGet: fallbackMock
    });
    expect(fallback.source).toBe('bulbapedia');
    expect(fallback.lineups.find(l => l.name === 'Sierra')?.firstPokemon?.[0].name).toBe('Pancham');
    // Cached grunts preserved on Bulbapedia fallback
    expect(fallback.lineups.some(l => l.type === 'Dragon')).toBe(true);
  });
});
