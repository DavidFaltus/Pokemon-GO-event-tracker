import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CustomCostumeEntry,
  getCustomCostumeOverride,
  getCustomCostumeOverrides,
  isProhibitedAssetUrl,
  PROHIBITED_ASSET_HOST_RE,
  resolvePokeApiId,
  resolvePokemonAsset,
  setCustomCostumeOverrides,
} from './assetResolver';
import {
  deleteCustomCostumeEntry,
  parseImageDataUri,
  upsertCustomCostumeEntry,
} from './costumeRegistry';
import { resolveCleanPokemonSprite } from '../ingest/pokemonStatsEngine';

describe('Option A — PokeAPI Mainline Costume/Cap, Special Forms & Furfrou Mapping', () => {
  afterEach(() => {
    setCustomCostumeOverrides({});
    delete process.env.SPRITES_CDN_BASE;
    vi.restoreAllMocks();
  });

  it('resolves all 14 verified PokeAPI Pikachu Cosplay & Cap IDs before stripping wearing/with', () => {
    const cases: Array<[string, number]> = [
      ['Pikachu Rock Star', 10080],
      ['Pikachu (Rock Star)', 10080],
      ['Pikachu Belle', 10081],
      ['Belle Pikachu', 10081],
      ['Pikachu Pop Star', 10082],
      ['Pop Star Pikachu', 10082],
      ['Pikachu Ph.D.', 10083],
      ['Pikachu PhD', 10083],
      ['Pikachu Libre', 10084],
      ['Libre Pikachu', 10084],
      ['Cosplay Pikachu', 10085],
      ['Pikachu Cosplay', 10085],
      ['Pikachu wearing an Original Cap', 10094],
      ['Original Cap Pikachu', 10094],
      ['Pikachu wearing a Hoenn Cap', 10095],
      ['Pikachu wearing a Sinnoh Cap', 10096],
      ['Pikachu wearing a Unova Cap', 10097],
      ['Pikachu wearing a Kalos Cap', 10098],
      ['Pikachu wearing an Alola Cap', 10099],
      ['Pikachu wearing a Partner Cap', 10148],
      ['Pikachu wearing a World Cap', 10160],
      ['Shiny Pikachu wearing a World Cap ✨', 10160],
      ['Pikachu with a World Cap', 10160],
      ['World Cap Pikachu', 10160],
    ];

    for (const [name, expectedId] of cases) {
      expect(resolvePokeApiId(name), `Failed for "${name}"`).toBe(expectedId);
    }

    expect(resolvePokemonAsset('Pikachu wearing a World Cap')).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10160.png'
    );
    expect(resolvePokemonAsset('Pikachu wearing a World Cap', true)).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/10160.png'
    );
    expect(resolvePokemonAsset('Pikachu Libre')).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10084.png'
    );
  });

  it('resolves Ash-Greninja, Starter Pikachu/Eevee, Spiky-eared Pichu, and all 9 Furfrou trims', () => {
    expect(resolvePokeApiId('Ash-Greninja')).toBe(10117);
    expect(resolvePokeApiId('Greninja (Ash)')).toBe(10117);
    expect(resolvePokeApiId('Starter Pikachu')).toBe(10158);
    expect(resolvePokeApiId('Partner Pikachu')).toBe(10158);
    expect(resolvePokeApiId('Starter Eevee')).toBe(10159);
    expect(resolvePokeApiId('Spiky-eared Pichu')).toBe('172-spiky-eared');
    expect(resolvePokeApiId('Pichu (Spiky-eared)')).toBe('172-spiky-eared');

    const trims: Array<[string, string]> = [
      ['Furfrou Heart Trim', '676-heart'],
      ['Furfrou (Star Trim)', '676-star'],
      ['Diamond Trim Furfrou', '676-diamond'],
      ['Furfrou Debutante Trim', '676-debutante'],
      ['Furfrou Matron Trim', '676-matron'],
      ['Furfrou Dandy Trim', '676-dandy'],
      ['Furfrou (La Reine Trim)', '676-la-reine'],
      ['Furfrou Kabuki Trim', '676-kabuki'],
      ['Pharaoh Trim Furfrou', '676-pharaoh'],
    ];

    for (const [name, expectedSlug] of trims) {
      expect(resolvePokeApiId(name), `Failed for "${name}"`).toBe(expectedSlug);
      expect(resolvePokemonAsset(name)).toContain(`/official-artwork/${expectedSlug}.png`);
    }

    expect(resolvePokemonAsset('Spiky-eared Pichu')).toContain('/official-artwork/172-spiky-eared.png');
  });

  it('still falls back cleanly for unmapped GO-exclusive costumes and preserves regional forms', () => {
    expect(resolvePokeApiId('Sudowoodo wearing holiday attire')).toBe(185);
    expect(resolvePokeApiId('Charjabug wearing holiday attire')).toBe(737);
    expect(resolvePokeApiId('Pikachu wearing a party top hat')).toBe(25);
    expect(resolvePokeApiId('Paldean Wooper wearing holiday attire')).toBe(10253);
  });
});

describe('Option B — Custom Costume Override Registry, Precedence & Prohibited CDN Guard', () => {
  afterEach(() => {
    setCustomCostumeOverrides({});
    delete process.env.SPRITES_CDN_BASE;
    vi.restoreAllMocks();
  });

  it('gives custom costume overrides precedence over base species without affecting plain base species', () => {
    const entry: CustomCostumeEntry = {
      key: '185:holiday-attire',
      dexId: 185,
      costumeSlug: 'holiday-attire',
      label: 'Holiday Attire',
      imageUrl: 'https://storage.googleapis.com/pogo-cdn/costumes/185-holiday-attire.webp',
      shinyImageUrl: 'https://storage.googleapis.com/pogo-cdn/costumes/185-holiday-attire-shiny.webp',
      debutEvent: 'Winter Holiday 2026',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };

    setCustomCostumeOverrides({ '185:holiday-attire': entry });

    expect(getCustomCostumeOverride('Sudowoodo wearing holiday attire')?.key).toBe('185:holiday-attire');
    expect(getCustomCostumeOverride('Sudowoodo')).toBeNull();

    // Custom costume takes precedence over base species 185
    expect(resolvePokemonAsset('Sudowoodo wearing holiday attire')).toBe(entry.imageUrl);
    expect(resolvePokemonAsset('Sudowoodo wearing holiday attire', true)).toBe(entry.shinyImageUrl);
    expect(resolveCleanPokemonSprite('Sudowoodo wearing holiday attire')).toBe(entry.imageUrl);

    // Plain base Sudowoodo still resolves to standard PokeAPI artwork
    expect(resolvePokemonAsset('Sudowoodo')).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/185.png'
    );
  });

  it('supports explicit dexId + costumeSlug lookup and regional costume matching', () => {
    setCustomCostumeOverrides({
      '194:holiday-attire': {
        key: '194:holiday-attire',
        dexId: 194,
        costumeSlug: 'holiday-attire',
        label: 'Holiday Attire',
        imageUrl: 'https://storage.googleapis.com/pogo-cdn/costumes/194-holiday-attire.webp',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
      '25:world-cap': {
        key: '25:world-cap',
        dexId: 25,
        costumeSlug: 'world-cap',
        imageUrl: 'https://storage.googleapis.com/pogo-cdn/costumes/25-world-cap.webp',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    });

    expect(resolvePokemonAsset('Paldean Wooper wearing holiday attire')).toBe(
      'https://storage.googleapis.com/pogo-cdn/costumes/194-holiday-attire.webp'
    );
    expect(resolvePokemonAsset('Pikachu wearing a World Cap')).toBe(
      'https://storage.googleapis.com/pogo-cdn/costumes/25-world-cap.webp'
    );
    expect(resolvePokemonAsset('', false, { dexId: 194, costumeSlug: 'holiday-attire' })).toBe(
      'https://storage.googleapis.com/pogo-cdn/costumes/194-holiday-attire.webp'
    );
  });

  it('rejects every prohibited third-party CDN host in assetResolver and upsertCustomCostumeEntry', async () => {
    const prohibitedUrls = [
      'https://cdn.leekduck.com/assets/img/pokemon_icons/pm185.fHOLIDAY.icon.png',
      'https://img.pokemondb.net/artwork/sudowoodo.jpg',
      'https://static.wikia.nocookie.net/pokemongo/images/sudowoodo.png',
      'https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Images/Pokemon/185.png',
      'https://raw.githubusercontent.com/ZeChrales/PogoAssets/master/pokemon_icons/185.png',
      'https://raw.githubusercontent.com/pokemon-go-api/assets/main/185.png',
      'https://raw.githubusercontent.com/duiker101/pokemon-type-svg-icons/master/icons/rock.svg',
      'https://local.pokemon.jp/img/lid/001.png',
      'https://images.unsplash.com/photo-12345',
    ];

    for (const badUrl of prohibitedUrls) {
      expect(PROHIBITED_ASSET_HOST_RE.test(badUrl), `Regex should reject ${badUrl}`).toBe(true);
      expect(isProhibitedAssetUrl(badUrl), `isProhibitedAssetUrl should reject ${badUrl}`).toBe(true);

      // setCustomCostumeOverrides silently drops prohibited entries
      setCustomCostumeOverrides({
        '185:holiday-attire': {
          key: '185:holiday-attire',
          dexId: 185,
          costumeSlug: 'holiday-attire',
          imageUrl: badUrl,
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      });
      expect(getCustomCostumeOverrides()['185:holiday-attire']).toBeUndefined();

      // upsertCustomCostumeEntry returns HTTP 400
      const res = await upsertCustomCostumeEntry(
        { dexId: 185, costumeSlug: 'holiday-attire', imageUrl: badUrl },
        {
          loadCostumes: async () => ({}),
          saveCostumes: async () => true,
          store: {
            uploadBinary: async () => ({ uploaded: false, bucketName: null, objectPath: '', publicUrl: null }),
          },
          localAssetsDir: os.tmpdir(),
        }
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(400);
      }
    }
  });

  it('uploads base64 WebP images to GCS when configured and deletes entries cleanly', async () => {
    const memoryDb: Record<string, CustomCostumeEntry> = {};
    const uploadedCalls: Array<{ objectPath: string; contentType: string; size: number }> = [];
    process.env.SPRITES_CDN_BASE = 'https://cdn.pogoevents.app/sprites';

    const tinyWebpBase64 = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const parsed = parseImageDataUri(tinyWebpBase64);
    expect(parsed.valid).toBe(true);

    const upsertRes = await upsertCustomCostumeEntry(
      {
        dexId: 737,
        costumeSlug: 'Holiday Attire',
        label: 'Holiday Attire',
        debutEvent: 'Winter Holiday 2026',
        imageBase64: tinyWebpBase64,
      },
      {
        loadCostumes: async () => ({ ...memoryDb }),
        saveCostumes: async (next) => {
          Object.keys(memoryDb).forEach((k) => delete memoryDb[k]);
          Object.assign(memoryDb, next);
          return true;
        },
        store: {
          uploadBinary: async (objectPath, buffer, contentType) => {
            uploadedCalls.push({ objectPath, contentType, size: buffer.length });
            return {
              uploaded: true,
              bucketName: 'pogo-bucket',
              objectPath,
              publicUrl: `https://storage.googleapis.com/pogo-bucket/${objectPath}`,
            };
          },
        },
        localAssetsDir: os.tmpdir(),
      }
    );

    expect(upsertRes.ok).toBe(true);
    expect(uploadedCalls).toHaveLength(1);
    expect(uploadedCalls[0].objectPath).toBe('costumes/737-holiday-attire.webp');
    expect(uploadedCalls[0].contentType).toBe('image/webp');
    if (upsertRes.ok) {
      expect(upsertRes.entry.key).toBe('737:holiday-attire');
      expect(upsertRes.entry.imageUrl).toBe('https://cdn.pogoevents.app/sprites/costumes/737-holiday-attire.webp');
    }
    expect(resolvePokemonAsset('Charjabug wearing holiday attire')).toBe(
      'https://cdn.pogoevents.app/sprites/costumes/737-holiday-attire.webp'
    );

    const deleteRes = await deleteCustomCostumeEntry('737:holiday-attire', {
      loadCostumes: async () => ({ ...memoryDb }),
      saveCostumes: async (next) => {
        Object.keys(memoryDb).forEach((k) => delete memoryDb[k]);
        Object.assign(memoryDb, next);
        return true;
      },
    });
    expect(deleteRes.ok).toBe(true);
    expect(getCustomCostumeOverride('Charjabug wearing holiday attire')).toBeNull();
  });

  it('falls back to local disk storage when GCS is unavailable', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pogo-costume-test-'));
    try {
      const tinyPngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const res = await upsertCustomCostumeEntry(
        {
          dexId: 25,
          costumeSlug: 'party-top-hat',
          label: 'Party Top Hat',
          imageBase64: tinyPngBase64,
        },
        {
          loadCostumes: async () => ({}),
          saveCostumes: async () => true,
          store: {
            uploadBinary: async () => ({ uploaded: false, bucketName: null, objectPath: '', publicUrl: null }),
          },
          localAssetsDir: tmpDir,
        }
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.entry.imageUrl).toBe('/api/costumes/assets/25-party-top-hat.png');
      }
      expect(fs.existsSync(path.join(tmpDir, '25-party-top-hat.png'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
