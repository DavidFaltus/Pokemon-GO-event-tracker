import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { dataStore } from '../dataStore';
import {
  VISION_MONTHLY_FREE_CAP,
  detectAge0Filter,
  extractPokemonNamesFromLines,
  extractTextFromScreenshot,
  evaluateInventoryComboFromOcr,
  getOcrMonthlyUsage,
  runInventoryComboVerification,
} from './contestOcrService';

const FIXTURES_DIR = path.resolve(__dirname, '__fixtures__');
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

function makeVisionWord(description: string, x: number, y: number, w = 80, h = 28) {
  return {
    description,
    boundingPoly: {
      vertices: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
    },
  };
}

function makeVisionResponse(fullText: string, wordAnnotations: Array<ReturnType<typeof makeVisionWord>>) {
  return {
    data: {
      responses: [
        {
          textAnnotations: [
            { description: fullText },
            ...wordAnnotations,
          ],
        },
      ],
    },
  };
}

describe('Contest OCR & Inventory Combo Service', () => {
  // =========================================================================
  // 1. detectAge0Filter — POSITIVE VARIANTS (37 tests)
  // =========================================================================
  describe('detectAge0Filter — positive variants', () => {
    it('detects exact lowercase "age0"', () => {
      expect(detectAge0Filter('age0', ['age0'])).toBe(true);
    });

    it('detects uppercase O confusion "ageO"', () => {
      expect(detectAge0Filter('ageO', ['ageO'])).toBe(true);
    });

    it('detects lowercase o confusion "ageo"', () => {
      expect(detectAge0Filter('ageo', ['ageo'])).toBe(true);
    });

    it('detects all-caps "AGE0"', () => {
      expect(detectAge0Filter('AGE0', ['AGE0'])).toBe(true);
    });

    it('detects title-case "Age0"', () => {
      expect(detectAge0Filter('Age0', ['Age0'])).toBe(true);
    });

    it('detects spaced "age 0"', () => {
      expect(detectAge0Filter('age 0', ['age 0'])).toBe(true);
    });

    it('detects spaced range "age 0-0"', () => {
      expect(detectAge0Filter('age 0-0', ['age 0-0'])).toBe(true);
    });

    it('detects compact range "age0-0"', () => {
      expect(detectAge0Filter('age0-0', ['age0-0'])).toBe(true);
    });

    it('detects range "age0-1"', () => {
      expect(detectAge0Filter('age0-1', ['age0-1'])).toBe(true);
    });

    it('detects uppercase O range "ageO-1"', () => {
      expect(detectAge0Filter('ageO-1', ['ageO-1'])).toBe(true);
    });

    it('detects spaced hyphen range "age0 - 1"', () => {
      expect(detectAge0Filter('age0 - 1', ['age0 - 1'])).toBe(true);
    });

    it('detects zero read as uppercase D ("ageD")', () => {
      expect(detectAge0Filter('ageD', ['ageD'])).toBe(true);
    });

    it('detects zero read as uppercase Q ("ageQ")', () => {
      expect(detectAge0Filter('ageQ', ['ageQ'])).toBe(true);
    });

    it('detects zero read as slashed uppercase Ø ("ageØ")', () => {
      expect(detectAge0Filter('ageØ', ['ageØ'])).toBe(true);
    });

    it('detects zero read as slashed lowercase ø ("ageø")', () => {
      expect(detectAge0Filter('ageø', ['ageø'])).toBe(true);
    });

    it('detects zero read as empty parentheses ("age()")', () => {
      expect(detectAge0Filter('age()', ['age()'])).toBe(true);
    });

    it('detects zero read as empty brackets ("age[]")', () => {
      expect(detectAge0Filter('age[]', ['age[]'])).toBe(true);
    });

    it('detects zero read as degree symbol ("age°")', () => {
      expect(detectAge0Filter('age°', ['age°'])).toBe(true);
    });

    it('detects g->q OCR typo ("aqe0")', () => {
      expect(detectAge0Filter('aqe0', ['aqe0'])).toBe(true);
    });

    it('detects g->9 OCR typo ("a9e0")', () => {
      expect(detectAge0Filter('a9e0', ['a9e0'])).toBe(true);
    });

    it('detects g->6 OCR typo ("a6e0")', () => {
      expect(detectAge0Filter('a6e0', ['a6e0'])).toBe(true);
    });

    it('detects accented umlaut "äge0" (NFC)', () => {
      expect(detectAge0Filter('äge0', ['äge0'])).toBe(true);
    });

    it('detects accented acute "áge0" in both NFC and NFD forms', () => {
      expect(detectAge0Filter('áge0', ['áge0'])).toBe(true);
      expect(detectAge0Filter('a\u0301ge0', ['a\u0301ge0'])).toBe(true);
    });

    it('detects e->3 OCR typo with 0 ("ag30")', () => {
      expect(detectAge0Filter('ag30', ['ag30'])).toBe(true);
    });

    it('detects e->3 OCR typo with O ("ag3O")', () => {
      expect(detectAge0Filter('ag3O', ['ag3O'])).toBe(true);
    });

    it('detects glued magnifying glass "Qage0"', () => {
      expect(detectAge0Filter('Qage0', ['Qage0'])).toBe(true);
    });

    it('detects glued magnifying glass "Oage0"', () => {
      expect(detectAge0Filter('Oage0', ['Oage0'])).toBe(true);
    });

    it('detects glued at-sign icon "@age0"', () => {
      expect(detectAge0Filter('@age0', ['@age0'])).toBe(true);
    });

    it('detects glued digit icon "9age0" and "0age0"', () => {
      expect(detectAge0Filter('9age0', ['9age0'])).toBe(true);
      expect(detectAge0Filter('0age0', ['0age0'])).toBe(true);
    });

    it('detects glued magnifying glass emoji "🔍age0"', () => {
      expect(detectAge0Filter('🔍age0', ['🔍age0'])).toBe(true);
    });

    it('detects glued parenthesized icon "(Q)age0"', () => {
      expect(detectAge0Filter('(Q)age0', ['(Q)age0'])).toBe(true);
    });

    it('detects spaced magnifying glass "Q age0"', () => {
      expect(detectAge0Filter('Q age0', ['Q age0'])).toBe(true);
    });

    it('detects glued degree and bullet symbols "°age0" and "•age0"', () => {
      expect(detectAge0Filter('°age0', ['°age0'])).toBe(true);
      expect(detectAge0Filter('•age0', ['•age0'])).toBe(true);
    });

    it('detects trailing filter combinators "age0&shiny", "age0,4*", "age0;shadow"', () => {
      expect(detectAge0Filter('age0&shiny', ['age0&shiny'])).toBe(true);
      expect(detectAge0Filter('age0,4*', ['age0,4*'])).toBe(true);
      expect(detectAge0Filter('age0;shadow', ['age0;shadow'])).toBe(true);
    });

    it('detects trailing close-button & operator chars "age0x", "age0×", "age0+", "age0|"', () => {
      expect(detectAge0Filter('age0x', ['age0x'])).toBe(true);
      expect(detectAge0Filter('age0×', ['age0×'])).toBe(true);
      expect(detectAge0Filter('age0+', ['age0+'])).toBe(true);
      expect(detectAge0Filter('age0|', ['age0|'])).toBe(true);
    });

    it('detects age0 present only in top orderedLines when rawText is empty', () => {
      const lines = ['TAGS POKÉMON EGGS', 'Q(49) 12/12', '4 Q age0', 'Sprigatito Staryu Cottonee'];
      expect(detectAge0Filter('', lines)).toBe(true);
    });

    it('detects age0 present only in rawText when orderedLines is empty or real Tesseract "{ Q ageo ©,"', () => {
      expect(detectAge0Filter('TAGS\n{ Q ageo ©,\nSHOW EVOLUTIONARY LINE', [])).toBe(true);
      expect(detectAge0Filter('line1\nline2\nline3\nline4\nline5\nline6\nline7\nQ age0', [])).toBe(true);
    });

    it('detects Cyrillic O/o and circle homoglyphs from Google Cloud Vision ("ageО", "ageо", "age○", "Оage0", "age0Х")', () => {
      expect(detectAge0Filter('age\u041E', ['age\u041E'])).toBe(true);
      expect(detectAge0Filter('age\u043E', ['age\u043E'])).toBe(true);
      expect(detectAge0Filter('age\u25CB', ['age\u25CB'])).toBe(true);
      expect(detectAge0Filter('\u041Eage0', ['\u041Eage0'])).toBe(true);
      expect(detectAge0Filter('age0\u0425', ['age0\u0425'])).toBe(true);
    });
  });

  // =========================================================================
  // 2. detectAge0Filter — NEGATIVE / FALSE-POSITIVE GUARDS (22 tests)
  // =========================================================================
  describe('detectAge0Filter — negative & false-positive guards', () => {
    it('rejects "age1"', () => {
      expect(detectAge0Filter('age1', ['age1'])).toBe(false);
    });

    it('rejects "age2"', () => {
      expect(detectAge0Filter('age2', ['age2'])).toBe(false);
    });

    it('rejects "age3"', () => {
      expect(detectAge0Filter('age3', ['age3'])).toBe(false);
    });

    it('rejects "age10"', () => {
      expect(detectAge0Filter('age10', ['age10'])).toBe(false);
    });

    it('rejects "age01"', () => {
      expect(detectAge0Filter('age01', ['age01'])).toBe(false);
    });

    it('rejects "age20"', () => {
      expect(detectAge0Filter('age20', ['age20'])).toBe(false);
    });

    it('rejects "age00"', () => {
      expect(detectAge0Filter('age00', ['age00'])).toBe(false);
    });

    it('rejects "stage0"', () => {
      expect(detectAge0Filter('stage0', ['stage0'])).toBe(false);
    });

    it('rejects "damage0"', () => {
      expect(detectAge0Filter('damage0', ['damage0'])).toBe(false);
    });

    it('rejects "image0"', () => {
      expect(detectAge0Filter('image0', ['image0'])).toBe(false);
    });

    it('rejects "page0"', () => {
      expect(detectAge0Filter('page0', ['page0'])).toBe(false);
    });

    it('rejects "cage0"', () => {
      expect(detectAge0Filter('cage0', ['cage0'])).toBe(false);
    });

    it('rejects "cabbage0"', () => {
      expect(detectAge0Filter('cabbage0', ['cabbage0'])).toBe(false);
    });

    it('rejects "package0"', () => {
      expect(detectAge0Filter('package0', ['package0'])).toBe(false);
    });

    it('rejects "storage0"', () => {
      expect(detectAge0Filter('storage0', ['storage0'])).toBe(false);
    });

    it('rejects "language0"', () => {
      expect(detectAge0Filter('language0', ['language0'])).toBe(false);
    });

    it('rejects "message0"', () => {
      expect(detectAge0Filter('message0', ['message0'])).toBe(false);
    });

    it('rejects "voyage0"', () => {
      expect(detectAge0Filter('voyage0', ['voyage0'])).toBe(false);
    });

    it('rejects bare "age" without zero (including "{ Q age ©)")', () => {
      expect(detectAge0Filter('age', ['age'])).toBe(false);
      expect(detectAge0Filter('{ Q age ©)', ['{ Q age ©)'])).toBe(false);
    });

    it('rejects lowercase English word "aged" and trailing alphanumeric words like "age0xyz"', () => {
      expect(detectAge0Filter('aged cheese', ['aged cheese'])).toBe(false);
      expect(detectAge0Filter('age0xyz', ['age0xyz'])).toBe(false);
      expect(detectAge0Filter('ag31', ['ag31'])).toBe(false);
    });

    it('rejects non-zero starting ranges like "age1-2" and "age 1-0"', () => {
      expect(detectAge0Filter('age1-2', ['age1-2'])).toBe(false);
      expect(detectAge0Filter('age 1-0', ['age 1-0'])).toBe(false);
    });

    it('rejects empty inputs, plain Pokémon inventory, and cross-line "age" followed by "0"', () => {
      expect(detectAge0Filter('', [])).toBe(false);
      expect(detectAge0Filter('POKÉMON\nBulbasaur Caterpie Eevee', ['POKÉMON', 'Bulbasaur Caterpie Eevee'])).toBe(false);
      expect(detectAge0Filter('age\n0', ['age', '0'])).toBe(false);
    });
  });

  // =========================================================================
  // 3. extractPokemonNamesFromLines (22 tests)
  // =========================================================================
  describe('extractPokemonNamesFromLines', () => {
    it('extracts two-word "Mr. Mime"', () => {
      expect(extractPokemonNamesFromLines(['Mr. Mime'])).toEqual(['Mr. Mime']);
    });

    it('extracts two-word "Mime Jr." and "Mr. Rime"', () => {
      expect(extractPokemonNamesFromLines(['Mime Jr.  Mr. Rime'])).toEqual(['Mime Jr.', 'Mr. Rime']);
    });

    it('extracts Guardian Deity multi-word names ("Tapu Koko", "Tapu Lele")', () => {
      expect(extractPokemonNamesFromLines(['Tapu Koko  Tapu Lele'])).toEqual(['Tapu Koko', 'Tapu Lele']);
    });

    it('extracts hyphenated "Ho-Oh"', () => {
      expect(extractPokemonNamesFromLines(['Ho-Oh'])).toEqual(['Ho-Oh']);
    });

    it('extracts "Porygon-Z" and "Porygon2"', () => {
      expect(extractPokemonNamesFromLines(['Porygon-Z  Porygon2'])).toEqual(['Porygon-Z', 'Porygon2']);
    });

    it('extracts hyphenated dragon family "Jangmo-o", "Hakamo-o", "Kommo-o"', () => {
      expect(extractPokemonNamesFromLines(['Jangmo-o  Hakamo-o  Kommo-o'])).toEqual([
        'Jangmo-o',
        'Hakamo-o',
        'Kommo-o',
      ]);
    });

    it('extracts apostrophe names "Farfetch\'d" and "Sirfetch\'d"', () => {
      expect(extractPokemonNamesFromLines(["Farfetch'd  Sirfetch'd"])).toEqual([
        "Farfetch'd",
        "Sirfetch'd",
      ]);
    });

    it('extracts accented "Flabébé" and ASCII "Flabebe"', () => {
      expect(extractPokemonNamesFromLines(['Flabébé  Flabebe'])).toEqual(['Flabébé', 'Flabébé']);
    });

    it('extracts colon-separated "Type: Null"', () => {
      expect(extractPokemonNamesFromLines(['Type: Null'])).toEqual(['Type: Null']);
    });

    it('strips CP labels ("CP 420", "CP1234", "cp 93") and standalone numbers', () => {
      const lines = ['CP 420  CP1234  cp 93', '83  12/12  999', 'Bulbasaur  Caterpie  Eevee'];
      expect(extractPokemonNamesFromLines(lines)).toEqual(['Bulbasaur', 'Caterpie', 'Eevee']);
    });

    it('ignores "SHOW EVOLUTIONARY LINE" and header UI words (TAGS, POKÉMON, EGGS, EGG, TAG)', () => {
      const lines = ['TAGS  POKÉMON  EGGS', 'EGG  TAG', 'O SHOW EVOLUTIONARY LINE'];
      expect(extractPokemonNamesFromLines(lines)).toEqual([]);
    });

    it('ignores shiny, shadow, lucky, purified, dynamax, gigantamax, and mega UI noise', () => {
      const lines = ['SHINY SHADOW LUCKY PURIFIED DYNAMAX GIGANTAMAX MEGA'];
      expect(extractPokemonNamesFromLines(lines)).toEqual([]);
    });

    it('recovers 1-character OCR typos for Pokémon names >= 5 chars ("Dunsnarce", "Bulbasur")', () => {
      expect(extractPokemonNamesFromLines(['Dunsnarce  Bulbasur'])).toEqual([
        'Dunsparce',
        'Bulbasaur',
      ]);
    });

    it('does not fuzzy-match short (< 5 char) gibberish tokens', () => {
      expect(extractPokemonNamesFromLines(['xyz  qwe  zzzx  abqd'])).toEqual([]);
    });

    it('requires first letter match during 1-character typo tolerance', () => {
      expect(extractPokemonNamesFromLines(['Xulbasaur  Zikachu'])).toEqual([]);
    });

    it('handles digit-to-letter OCR substitution 0 -> o ("Sl0wpoke", "G0ssifleur")', () => {
      expect(extractPokemonNamesFromLines(['Sl0wpoke  G0ssifleur'])).toEqual([
        'Slowpoke',
        'Gossifleur',
      ]);
    });

    it('handles digit-to-letter OCR substitution 1 -> l ("C1efairy", "Bu1basaur")', () => {
      expect(extractPokemonNamesFromLines(['C1efairy  Bu1basaur'])).toEqual([
        'Clefairy',
        'Bulbasaur',
      ]);
    });

    it('handles digit-to-letter OCR substitution 5 -> s ("5taryu", "5nubbull")', () => {
      expect(extractPokemonNamesFromLines(['5taryu  5nubbull'])).toEqual([
        'Staryu',
        'Snubbull',
      ]);
    });

    it('ignores tokens shorter than 3 chars and pure numeric tokens', () => {
      expect(extractPokemonNamesFromLines(['a  ab  12  4567  Pikachu'])).toEqual(['Pikachu']);
    });

    it('ignores fake trainer nicknames and non-Pokédex strings', () => {
      expect(
        extractPokemonNamesFromLines(['SuperHundo100  FakeNickXYZ  BestBuddy98  Gengar'])
      ).toEqual(['Gengar']);
    });

    it('splits tokens across pipes, commas, semicolons, bullets, and middots', () => {
      expect(
        extractPokemonNamesFromLines(['Pikachu | Eevee, Vulpix; Munna • Staryu · Litten'])
      ).toEqual(['Pikachu', 'Eevee', 'Vulpix', 'Munna', 'Staryu', 'Litten']);
    });

    it('preserves visual row order and duplicate Pokémon across rows', () => {
      const lines = ['Clefairy  Clefairy  Clefairy', 'Munna  Taillow  Staryu'];
      expect(extractPokemonNamesFromLines(lines)).toEqual([
        'Clefairy',
        'Clefairy',
        'Clefairy',
        'Munna',
        'Taillow',
        'Staryu',
      ]);
    });
  });

  // =========================================================================
  // 4. Google Cloud Vision mocking, grid sorting & fallback (16 tests)
  // =========================================================================
  describe('extractTextFromScreenshot — Google Cloud Vision, grid sorting & fallbacks', () => {
    const origApiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
    const origKService = process.env.K_SERVICE;
    const origGcpProject = process.env.GOOGLE_CLOUD_PROJECT;

    beforeEach(() => {
      delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
      delete process.env.K_SERVICE;
      delete process.env.GOOGLE_CLOUD_PROJECT;
    });

    afterEach(() => {
      vi.restoreAllMocks();
      if (origApiKey !== undefined) process.env.GOOGLE_CLOUD_VISION_API_KEY = origApiKey;
      else delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
      if (origKService !== undefined) process.env.K_SERVICE = origKService;
      else delete process.env.K_SERVICE;
      if (origGcpProject !== undefined) process.env.GOOGLE_CLOUD_PROJECT = origGcpProject;
      else delete process.env.GOOGLE_CLOUD_PROJECT;
    });

    it('parses Google Cloud Vision textAnnotations into rawText, orderedLines, and words', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 5 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('age0\nBulbasaur Caterpie Eevee', [
          makeVisionWord('age0', 260, 120),
          makeVisionWord('Bulbasaur', 80, 400),
          makeVisionWord('Caterpie', 420, 400),
          makeVisionWord('Eevee', 760, 400),
        ]) as any
      );

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.provider).toBe('google_vision');
      expect(res.rawText).toContain('Bulbasaur');
      expect(res.orderedLines).toEqual(['age0', 'Bulbasaur Caterpie Eevee']);
      expect(res.words).toHaveLength(4);
    });

    it('sorts shuffled 3-column Vision words into strict left-to-right, top-to-bottom grid order', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('shuffled', [
          makeVisionWord('Staryu', 760, 700),
          makeVisionWord('Cottonee', 760, 400),
          makeVisionWord('Munna', 80, 700),
          makeVisionWord('Sprigatito', 80, 400),
          makeVisionWord('Vulpix', 420, 700),
          makeVisionWord('Staryu', 420, 400),
        ]) as any
      );

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.orderedLines).toEqual([
        'Sprigatito Staryu Cottonee',
        'Munna Vulpix Staryu',
      ]);
    });

    it('groups slightly skewed Y coordinates within rowTolerance onto the same row', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('skewed', [
          makeVisionWord('Sprigatito', 80, 400, 120, 30),
          makeVisionWord('Staryu', 420, 412, 90, 30),
          makeVisionWord('Cottonee', 760, 395, 110, 30),
        ]) as any
      );

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.orderedLines).toEqual(['Sprigatito Staryu Cottonee']);
    });

    it('separates rows whose Y difference exceeds rowTolerance', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('rows', [
          makeVisionWord('Clefairy', 80, 300, 100, 24),
          makeVisionWord('Munna', 80, 360, 100, 24),
          makeVisionWord('Vulpix', 80, 420, 100, 24),
        ]) as any
      );

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.orderedLines).toEqual(['Clefairy', 'Munna', 'Vulpix']);
    });

    it('increments monthly Vision usage counter in dataStore after a successful Vision call', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 41 });
      const setSpy = vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('age0', [makeVisionWord('age0', 200, 100)]) as any
      );

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.visionCallsThisMonth).toBe(42);
      expect(res.visionMonthlyLimit).toBe(VISION_MONTHLY_FREE_CAP);
      expect(setSpy).toHaveBeenCalledTimes(1);
      expect(setSpy.mock.calls[0][1]).toMatchObject({ count: 42 });
    });

    it('passes API key in query string when GOOGLE_CLOUD_VISION_API_KEY is configured', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'my-secret+key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      const postSpy = vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('age0', [makeVisionWord('age0', 100, 100)]) as any
      );

      await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(postSpy.mock.calls[0][0]).toBe(
        'https://vision.googleapis.com/v1/images:annotate?key=my-secret%2Bkey'
      );
    });

    it('fetches GCP metadata access token and sends Bearer Authorization header on Cloud Run', async () => {
      process.env.K_SERVICE = 'pogo-backend';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      const getSpy = vi.spyOn(axios, 'get').mockResolvedValue({
        data: { access_token: 'gcp-token-xyz' },
      } as any);
      const postSpy = vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse('age0', [makeVisionWord('age0', 100, 100)]) as any
      );

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.provider).toBe('google_vision');
      expect(getSpy).toHaveBeenCalledWith(
        'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
        expect.objectContaining({ headers: { 'Metadata-Flavor': 'Google' } })
      );
      expect(postSpy).toHaveBeenCalledWith(
        'https://vision.googleapis.com/v1/images:annotate',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Bearer gcp-token-xyz' }),
        })
      );
    });

    it('skips GCP metadata server when neither K_SERVICE nor GOOGLE_CLOUD_PROJECT is set', async () => {
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      const getSpy = vi.spyOn(axios, 'get');
      const postSpy = vi.spyOn(axios, 'post');

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(getSpy).not.toHaveBeenCalled();
      expect(postSpy).not.toHaveBeenCalled();
      expect(res.provider).toBe('tesseract');
    });

    it('falls back to Tesseract.js when Vision API throws a network error', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 10 });
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(axios, 'post').mockRejectedValue(new Error('Vision 503 Unavailable'));

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.provider).toBe('tesseract');
      expect(res.visionCallsThisMonth).toBe(10);
    });

    it('falls back to Tesseract.js when Vision API returns responses[0].error', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 12 });
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(axios, 'post').mockResolvedValue({
        data: {
          responses: [{ error: { code: 7, message: 'BILLING_DISABLED' } }],
        },
      } as any);

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.provider).toBe('tesseract');
      expect(res.visionCallsThisMonth).toBe(12);
    });

    it('enforces monthly free cap (950) by skipping Vision API and falling back to Tesseract', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: VISION_MONTHLY_FREE_CAP });
      const postSpy = vi.spyOn(axios, 'post');

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(postSpy).not.toHaveBeenCalled();
      expect(res.provider).toBe('tesseract');
      expect(res.visionCallsThisMonth).toBe(VISION_MONTHLY_FREE_CAP);
    });

    it('returns provider "none" with error for invalid image data URL', async () => {
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 3 });
      const res = await extractTextFromScreenshot('not-a-valid-data-url');
      expect(res.provider).toBe('none');
      expect(res.error).toContain('Neplatný formát');
      expect(res.orderedLines).toEqual([]);
      expect(res.visionCallsThisMonth).toBe(3);
    });

    it('handles empty textAnnotations array from Vision gracefully', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue({
        data: { responses: [{ textAnnotations: [] }] },
      } as any);

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.provider).toBe('google_vision');
      expect(res.rawText).toBe('');
      expect(res.orderedLines).toEqual([]);
      expect(res.words).toEqual([]);
    });

    it('handles Vision boundingPoly with omitted x/y vertex properties (defaults to 0)', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue({
        data: {
          responses: [
            {
              textAnnotations: [
                { description: 'Pikachu' },
                {
                  description: 'Pikachu',
                  boundingPoly: {
                    vertices: [{}, { x: 100 }, { x: 100, y: 25 }, { y: 25 }],
                  },
                },
              ],
            },
          ],
        },
      } as any);

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(res.words?.[0]).toEqual({
        text: 'Pikachu',
        x: 0,
        y: 0,
        width: 100,
        height: 25,
      });
    });

    it('falls back gracefully when GCP metadata token request fails', async () => {
      process.env.GOOGLE_CLOUD_PROJECT = 'my-gcp-project';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(axios, 'get').mockRejectedValue(new Error('Metadata unreachable'));
      const postSpy = vi.spyOn(axios, 'post');

      const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(postSpy).not.toHaveBeenCalled();
      expect(res.provider).toBe('tesseract');
    });

    it('getOcrMonthlyUsage returns current month usage and VISION_MONTHLY_FREE_CAP', async () => {
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 123 });
      const usage = await getOcrMonthlyUsage();
      expect(usage.visionCalls).toBe(123);
      expect(usage.visionLimit).toBe(950);
      expect(usage.month).toMatch(/^\d{4}-\d{2}$/);
    });
  });

  // =========================================================================
  // 5. evaluateInventoryComboFromOcr — RULES & AGE0 SEMANTICS (24 tests)
  // =========================================================================
  describe('evaluateInventoryComboFromOcr — rules & age0 semantics', () => {
    it('approves alphabetical combo of length 2 in forward direction', () => {
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: 'age0\nAbra Bulbasaur', orderedLines: ['age0', 'Abra Bulbasaur'] },
        { ruleMode: 'alphabetical', comboLength: 2, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('forward');
      expect(res.matchedSequence).toEqual(['Abra', 'Bulbasaur']);
    });

    it('approves alphabetical combo of length 3 in forward direction', () => {
      const res = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: 'age0\nBulbasaur Caterpie Eevee',
          orderedLines: ['age0', 'Bulbasaur Caterpie Eevee'],
        },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('forward');
      expect(res.matchedSequence).toEqual(['Bulbasaur', 'Caterpie', 'Eevee']);
    });

    it('approves alphabetical combo of length 3 in reverse chronological direction', () => {
      const res = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: 'age0\nEevee Caterpie Bulbasaur',
          orderedLines: ['age0', 'Eevee Caterpie Bulbasaur'],
        },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('reverse');
      expect(res.matchedSequence).toEqual(['Bulbasaur', 'Caterpie', 'Eevee']);
    });

    it('approves alphabetical combo of length 4 in forward direction', () => {
      const res = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: 'age0\nAbra Bulbasaur Caterpie Diglett',
          orderedLines: ['age0', 'Abra Bulbasaur Caterpie Diglett'],
        },
        { ruleMode: 'alphabetical', comboLength: 4, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedSequence).toEqual(['Abra', 'Bulbasaur', 'Caterpie', 'Diglett']);
    });

    it('approves alphabetical combo of length 5 in reverse direction', () => {
      const lines = ['age0', 'Vulpix Staryu Gossifleur Fuecoco Clefairy'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 5, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('reverse');
      expect(res.matchedSequence).toEqual(['Clefairy', 'Fuecoco', 'Gossifleur', 'Staryu', 'Vulpix']);
    });

    it('approves alphabetical combo of length 6 in forward direction', () => {
      const lines = ['age0', 'Abra Bulbasaur Caterpie Diglett Eevee Fearow'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 6, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedSequence).toHaveLength(6);
    });

    it('approves alphabetical combo of length 8 in forward direction', () => {
      const lines = [
        'age0',
        'Abra Bulbasaur Caterpie Diglett',
        'Eevee Fearow Gengar Horsea',
      ];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 8, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('forward');
      expect(res.matchedSequence).toEqual([
        'Abra',
        'Bulbasaur',
        'Caterpie',
        'Diglett',
        'Eevee',
        'Fearow',
        'Gengar',
        'Horsea',
      ]);
    });

    it('rejects alphabetical combo when adjacent Pokémon share the same initial letter (ties)', () => {
      const lines = ['age0', 'Clefairy Clefairy Caterpie'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('rejected');
      expect(res.matchedSequence).toBeUndefined();
    });

    it('rejects non-contiguous ascending Pokémon when no contiguous window of required length exists', () => {
      const lines = ['age0', 'Abra Zubat Bulbasaur Zubat Caterpie'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('rejected');
    });

    it('prefers forward direction when both forward and reverse combos exist', () => {
      const lines = ['age0', 'Abra Bulbasaur Caterpie Zubat Vulpix Staryu'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('forward');
      expect(res.matchedSequence).toEqual(['Abra', 'Bulbasaur', 'Caterpie']);
    });

    it('returns pending_review (NOT rejected) when alphabetical combo MATCHES but required age0 is missing', () => {
      const lines = ['POKÉMON', 'Bulbasaur Caterpie Eevee'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('pending_review');
      expect(res.age0Detected).toBe(false);
      expect(res.matchedSequence).toEqual(['Bulbasaur', 'Caterpie', 'Eevee']);
      expect(res.matchedDirection).toBe('forward');
      expect(res.reason).toContain('age0');
      expect(res.reason).toContain('ruční kontrole');
    });

    it('returns rejected when alphabetical combo FAILS and required age0 is also missing', () => {
      const lines = ['POKÉMON', 'Clefairy Clefairy Clefairy'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(res.status).toBe('rejected');
      expect(res.age0Detected).toBe(false);
      expect(res.matchedSequence).toBeUndefined();
      expect(res.reason).toContain('age0');
    });

    it('approves alphabetical combo without age0 when requireAge0 is false', () => {
      const lines = ['POKÉMON', 'Bulbasaur Caterpie Eevee'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: false }
      );
      expect(res.status).toBe('approved');
      expect(res.age0Detected).toBe(false);
      expect(res.matchedSequence).toEqual(['Bulbasaur', 'Caterpie', 'Eevee']);
    });

    it('approves word_cipher in forward direction (e.g. "POG")', () => {
      const lines = ['age0', 'Zubat Pikachu Oddish Gengar Rattata'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'word_cipher', comboLength: 3, targetWord: 'POG', requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('forward');
      expect(res.matchedSequence).toEqual(['Pikachu', 'Oddish', 'Gengar']);
    });

    it('approves word_cipher in reverse chronological direction (e.g. "POG")', () => {
      const lines = ['age0', 'Zubat Gengar Oddish Pikachu Rattata'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'word_cipher', comboLength: 3, targetWord: 'POG', requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('reverse');
      expect(res.matchedSequence).toEqual(['Pikachu', 'Oddish', 'Gengar']);
    });

    it('normalizes diacritics in word_cipher targetWord (e.g. "ČÁP" -> "CAP")', () => {
      const lines = ['age0', 'Caterpie Abra Pikachu'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'word_cipher', comboLength: 3, targetWord: 'ČÁP', requireAge0: true }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedSequence).toEqual(['Caterpie', 'Abra', 'Pikachu']);
    });

    it('returns pending_review when word_cipher MATCHES but required age0 is missing', () => {
      const lines = ['POKÉMON', 'Gengar Oddish Pikachu'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'word_cipher', comboLength: 3, targetWord: 'POG', requireAge0: true }
      );
      expect(res.status).toBe('pending_review');
      expect(res.age0Detected).toBe(false);
      expect(res.matchedDirection).toBe('reverse');
      expect(res.matchedSequence).toEqual(['Pikachu', 'Oddish', 'Gengar']);
      expect(res.reason).toContain('age0');
    });

    it('returns rejected when word_cipher FAILS and required age0 is missing', () => {
      const lines = ['POKÉMON', 'Bulbasaur Squirtle Charmander'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'word_cipher', comboLength: 3, targetWord: 'POG', requireAge0: true }
      );
      expect(res.status).toBe('rejected');
      expect(res.age0Detected).toBe(false);
      expect(res.reason).toContain('POG');
      expect(res.reason).toContain('age0');
    });

    it('returns pending_review when word_cipher targetWord is missing or non-alphabetic', () => {
      const lines = ['age0', 'Bulbasaur Caterpie Eevee'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        { ruleMode: 'word_cipher', comboLength: 3, targetWord: '   ', requireAge0: true }
      );
      expect(res.status).toBe('pending_review');
      expect(res.reason).toContain('cílové slovo');
    });

    it('approves specific_pokemon when all required Pokémon are present (case-insensitive)', () => {
      const lines = ['age0', 'Sprigatito  Staryu  Munchlax  Vulpix'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        {
          ruleMode: 'specific_pokemon',
          comboLength: 3,
          requiredPokemon: ['munchlax', 'SPRIGATITO', 'Vulpix'],
          requireAge0: true,
        }
      );
      expect(res.status).toBe('approved');
      expect(res.matchedSequence).toEqual(['munchlax', 'SPRIGATITO', 'Vulpix']);
    });

    it('rejects specific_pokemon when only a subset of required Pokémon is present', () => {
      const lines = ['age0', 'Sprigatito  Staryu  Vulpix'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        {
          ruleMode: 'specific_pokemon',
          comboLength: 3,
          requiredPokemon: ['Sprigatito', 'Munchlax', 'Pikachu'],
          requireAge0: true,
        }
      );
      expect(res.status).toBe('rejected');
      expect(res.reason).toContain('Munchlax');
      expect(res.reason).toContain('Pikachu');
    });

    it('returns pending_review when specific_pokemon MATCHES but required age0 is missing', () => {
      const lines = ['POKÉMON', 'Sprigatito  Munchlax  Vulpix'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        {
          ruleMode: 'specific_pokemon',
          comboLength: 2,
          requiredPokemon: ['Sprigatito', 'Munchlax'],
          requireAge0: true,
        }
      );
      expect(res.status).toBe('pending_review');
      expect(res.age0Detected).toBe(false);
      expect(res.matchedSequence).toEqual(['Sprigatito', 'Munchlax']);
      expect(res.reason).toContain('age0');
    });

    it('returns rejected when specific_pokemon FAILS and required age0 is missing', () => {
      const lines = ['POKÉMON', 'Sprigatito  Staryu  Vulpix'];
      const res = evaluateInventoryComboFromOcr(
        { provider: 'google_vision', rawText: lines.join('\n'), orderedLines: lines },
        {
          ruleMode: 'specific_pokemon',
          comboLength: 2,
          requiredPokemon: ['Sprigatito', 'Gengar'],
          requireAge0: true,
        }
      );
      expect(res.status).toBe('rejected');
      expect(res.age0Detected).toBe(false);
      expect(res.reason).toContain('Gengar');
      expect(res.reason).toContain('age0');
    });

    it('returns pending_review when provider is "none" or fewer Pokémon than required are detected, and caps rawTextSnippet at 500 chars', () => {
      const longText = 'x'.repeat(800);
      const resNone = evaluateInventoryComboFromOcr(
        { provider: 'none', rawText: longText, orderedLines: [] },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(resNone.status).toBe('pending_review');
      expect(resNone.rawTextSnippet).toHaveLength(500);

      const resFew = evaluateInventoryComboFromOcr(
        { provider: 'tesseract', rawText: 'age0\nPikachu', orderedLines: ['age0', 'Pikachu'] },
        { ruleMode: 'alphabetical', comboLength: 3, requireAge0: true }
      );
      expect(resFew.status).toBe('pending_review');
      expect(resFew.detectedPokemon).toEqual(['Pikachu']);
    });
  });

  // =========================================================================
  // 6. Real-image regression tests using __fixtures__/true.jpg & false.jpg (6 tests)
  // =========================================================================
  describe('Real-image regression tests (true.jpg & false.jpg)', () => {
    const origApiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
    const origKService = process.env.K_SERVICE;
    const origGcpProject = process.env.GOOGLE_CLOUD_PROJECT;

    afterEach(() => {
      vi.restoreAllMocks();
      if (origApiKey !== undefined) process.env.GOOGLE_CLOUD_VISION_API_KEY = origApiKey;
      else delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
      if (origKService !== undefined) process.env.K_SERVICE = origKService;
      else delete process.env.K_SERVICE;
      if (origGcpProject !== undefined) process.env.GOOGLE_CLOUD_PROJECT = origGcpProject;
      else delete process.env.GOOGLE_CLOUD_PROJECT;
    });

    const trueScreenshotVisionLines = [
      'TAGS POKÉMON EGGS',
      'Q (49) 12/12',
      '< Q age0 ×',
      'SHOW EVOLUTIONARY LINE',
      'CP 93 CP 793 CP 275',
      'Sprigatito Staryu Cottonee',
      'CP 1539 CP 1065 CP 667',
      'Cryogonal Munchlax Munna',
      'CP 719 CP 579 CP 321',
      'Munna Vulpix Staryu',
      'CP 300 CP 620 CP 390',
      'Gossifleur Fuecoco Clefairy',
      'CP 610 CP 113 CP 108',
      'Jigglypuff Purrloin Rhyhorn',
    ];

    const falseScreenshotVisionLines = [
      'TAGS POKÉMON EGGS',
      'Q (32) 12/12',
      '< Q age0 ×',
      'SHOW EVOLUTIONARY LINE',
      'CP 569 CP 1531 CP 726',
      'Snubbull Cryogonal Buizel',
      'CP 582 CP 806 CP 265',
      'Clefairy Clefairy Clefairy',
      'CP 719 CP 63 CP 321',
      'Munna Taillow Staryu',
      'CP 272 CP 694 CP 109',
      'Munna Litten Wingull',
      'CP 22 CP 483 CP 1091',
      'Dunsparce Jigglypuff Elgyem',
    ];

    it('simulated Vision payload for true.jpg approves 5-Pokémon alphabetical combo with age0', () => {
      const res = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: trueScreenshotVisionLines.join('\n'),
          orderedLines: trueScreenshotVisionLines,
        },
        { ruleMode: 'alphabetical', comboLength: 5, requireAge0: true }
      );
      expect(res.age0Detected).toBe(true);
      expect(res.status).toBe('approved');
      expect(res.matchedDirection).toBe('reverse');
      expect(res.matchedSequence).toEqual(['Clefairy', 'Fuecoco', 'Gossifleur', 'Staryu', 'Vulpix']);
      expect(res.detectedPokemon).toHaveLength(15);
    });

    it('simulated Vision payload for false.jpg rejects 5-Pokémon alphabetical combo (while approving 4-Pokémon combo) with age0', () => {
      const res5 = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: falseScreenshotVisionLines.join('\n'),
          orderedLines: falseScreenshotVisionLines,
        },
        { ruleMode: 'alphabetical', comboLength: 5, requireAge0: true }
      );
      expect(res5.age0Detected).toBe(true);
      expect(res5.status).toBe('rejected');
      expect(res5.detectedPokemon).toHaveLength(15);

      const res4 = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: falseScreenshotVisionLines.join('\n'),
          orderedLines: falseScreenshotVisionLines,
        },
        { ruleMode: 'alphabetical', comboLength: 4, requireAge0: true }
      );
      expect(res4.status).toBe('approved');
      expect(res4.matchedDirection).toBe('reverse');
      expect(res4.matchedSequence).toEqual(['Litten', 'Munna', 'Staryu', 'Taillow']);
    });

    it('simulated Vision payload for true.jpg with OCR-corrupted search bar ("QageO") still approves', () => {
      const corrupted = trueScreenshotVisionLines.map((l) => (l.includes('age0') ? '< QageO ×' : l));
      const res = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: corrupted.join('\n'),
          orderedLines: corrupted,
        },
        { ruleMode: 'alphabetical', comboLength: 5, requireAge0: true }
      );
      expect(res.age0Detected).toBe(true);
      expect(res.status).toBe('approved');
    });

    it('simulated Vision payload for true.jpg with missing age0 sends matched 5-combo to pending_review', () => {
      const noAge0 = trueScreenshotVisionLines.map((l) => (l.includes('age0') ? '< Q ×' : l));
      const res = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: noAge0.join('\n'),
          orderedLines: noAge0,
        },
        { ruleMode: 'alphabetical', comboLength: 5, requireAge0: true }
      );
      expect(res.age0Detected).toBe(false);
      expect(res.status).toBe('pending_review');
      expect(res.matchedDirection).toBe('reverse');
      expect(res.matchedSequence).toEqual(['Clefairy', 'Fuecoco', 'Gossifleur', 'Staryu', 'Vulpix']);
    });

    it(
      'runs real local Tesseract.js OCR on __fixtures__/true.jpg — detects age0, extracts grid Pokémon, and approves 5-combo',
      async () => {
        delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
        delete process.env.K_SERVICE;
        delete process.env.GOOGLE_CLOUD_PROJECT;
        vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });

        const imgBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'true.jpg'));
        const dataUrl = `data:image/jpeg;base64,${imgBuf.toString('base64')}`;

        const evaluation = await runInventoryComboVerification(dataUrl, {
          ruleMode: 'alphabetical',
          comboLength: 5,
          requireAge0: true,
        });

        expect(evaluation.provider).toBe('tesseract');
        expect(evaluation.age0Detected).toBe(true);
        expect(evaluation.status).toBe('approved');
        expect(evaluation.matchedDirection).toBe('reverse');
        expect(evaluation.matchedSequence).toEqual([
          'Clefairy',
          'Fuecoco',
          'Gossifleur',
          'Staryu',
          'Vulpix',
        ]);
        expect(evaluation.detectedPokemon).toEqual(
          expect.arrayContaining([
            'Sprigatito',
            'Staryu',
            'Cottonee',
            'Cryogonal',
            'Munchlax',
            'Munna',
            'Vulpix',
            'Gossifleur',
            'Fuecoco',
            'Clefairy',
            'Jigglypuff',
            'Rhyhorn',
          ])
        );
      },
      30000
    );

    it(
      'runs real local Tesseract.js OCR on __fixtures__/false.jpg — detects age0, extracts grid Pokémon, rejects 5-combo & approves 4-combo',
      async () => {
        delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
        delete process.env.K_SERVICE;
        delete process.env.GOOGLE_CLOUD_PROJECT;
        vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });

        const imgBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'false.jpg'));
        const dataUrl = `data:image/jpeg;base64,${imgBuf.toString('base64')}`;

        const ocr = await extractTextFromScreenshot(dataUrl);
        expect(ocr.provider).toBe('tesseract');
        expect(detectAge0Filter(ocr.rawText, ocr.orderedLines)).toBe(true);

        const eval5 = evaluateInventoryComboFromOcr(ocr, {
          ruleMode: 'alphabetical',
          comboLength: 5,
          requireAge0: true,
        });
        expect(eval5.age0Detected).toBe(true);
        expect(eval5.status).toBe('rejected');
        expect(eval5.detectedPokemon).toEqual(
          expect.arrayContaining([
            'Snubbull',
            'Cryogonal',
            'Buizel',
            'Clefairy',
            'Munna',
            'Taillow',
            'Staryu',
            'Litten',
            'Wingull',
            'Dunsparce',
          ])
        );

        const eval4 = evaluateInventoryComboFromOcr(ocr, {
          ruleMode: 'alphabetical',
          comboLength: 4,
          requireAge0: true,
        });
        expect(eval4.age0Detected).toBe(true);
        expect(eval4.status).toBe('approved');
        expect(eval4.matchedDirection).toBe('reverse');
        expect(eval4.matchedSequence).toEqual(['Litten', 'Munna', 'Staryu', 'Taillow']);
      },
      30000
    );

    // Exact textAnnotations captured from real Google Cloud Vision TEXT_DETECTION API
    // on __fixtures__/true.jpg and __fixtures__/false.jpg
    const realVisionTrueRawText =
      'Gill 83\nTAGS\nPOKÉMON\nEGGS\nQ(49)\n12/12\n<\nage0\nО\nCP 93\nSHOW EVOLUTIONARY LINE\nCP 793\nCP 275\nSprigatito\nStaryu\nCottonee\nCP 1539\n1065\nCP 667\nCryogonal\nMunchlax\nMunna\nCP 719\nCP 579\nCP 321\nMunna\nVulpix\nStaryu\nCP 300\nCP 620\nCP 390\nGossifleur\nFuecoco\nClefairy\nCP 610\nCP 113\nCP 108\nХ\nJigglypuff\nPurrloin\nRhyhorn';

    const realVisionTrueWords = [
      makeVisionWord('Gill', 806, 61, 98, 33),
      makeVisionWord('83', 932, 61, 43, 33),
      makeVisionWord('TAGS', 159, 121, 101, 27),
      makeVisionWord('POKÉMON', 437, 115, 203, 35),
      makeVisionWord('EGGS', 819, 122, 101, 27),
      makeVisionWord('Q', 473, 179, 30, 31),
      makeVisionWord('(', 505, 179, 16, 31),
      makeVisionWord('49', 516, 179, 43, 31),
      makeVisionWord(')', 557, 179, 14, 31),
      makeVisionWord('12/12', 817, 179, 107, 27),
      makeVisionWord('<', 86, 332, 35, 48),
      makeVisionWord('age0', 275, 340, 87, 33),
      makeVisionWord('\u041E', 209, 452, 79, 69),
      makeVisionWord('CP', 132, 560, 45, 44),
      makeVisionWord('93', 178, 554, 71, 46),
      makeVisionWord('SHOW', 324, 476, 117, 26),
      makeVisionWord('EVOLUTIONARY', 454, 476, 293, 26),
      makeVisionWord('LINE', 758, 476, 80, 26),
      makeVisionWord('CP', 462, 555, 37, 42),
      makeVisionWord('793', 506, 554, 99, 44),
      makeVisionWord('CP', 798, 557, 44, 45),
      makeVisionWord('275', 843, 551, 104, 49),
      makeVisionWord('Sprigatito', 110, 809, 175, 37),
      makeVisionWord('Staryu', 481, 811, 116, 33),
      makeVisionWord('Cottonee', 796, 810, 170, 30),
      makeVisionWord('CP', 97, 947, 48, 45),
      makeVisionWord('1539', 148, 939, 129, 51),
      makeVisionWord('1065', 490, 945, 129, 42),
      makeVisionWord('CP', 800, 946, 41, 46),
      makeVisionWord('667', 845, 941, 102, 48),
      makeVisionWord('Cryogonal', 106, 1199, 187, 35),
      makeVisionWord('Munchlax', 453, 1201, 174, 28),
      makeVisionWord('Munna', 821, 1201, 122, 29),
      makeVisionWord('CP', 126, 1336, 32, 42),
      makeVisionWord('719', 164, 1336, 96, 42),
      makeVisionWord('CP', 456, 1338, 46, 49),
      makeVisionWord('579', 501, 1328, 107, 55),
      makeVisionWord('CP', 798, 1339, 44, 48),
      makeVisionWord('321', 844, 1330, 100, 53),
      makeVisionWord('Munna', 137, 1591, 124, 27),
      makeVisionWord('Vulpix', 481, 1591, 115, 33),
      makeVisionWord('Staryu', 822, 1591, 116, 33),
      makeVisionWord('CP', 116, 1729, 44, 42),
      makeVisionWord('300', 163, 1723, 102, 46),
      makeVisionWord('CP', 458, 1728, 44, 46),
      makeVisionWord('620', 503, 1721, 106, 51),
      makeVisionWord('CP', 798, 1729, 46, 47),
      makeVisionWord('390', 845, 1720, 104, 52),
      makeVisionWord('Gossifleur', 108, 1980, 183, 29),
      makeVisionWord('Fuecoco', 465, 1980, 150, 29),
      makeVisionWord('Clefairy', 811, 1980, 140, 34),
      makeVisionWord('CP', 118, 2114, 42, 42),
      makeVisionWord('610', 163, 2114, 102, 43),
      makeVisionWord('CP', 455, 2118, 47, 48),
      makeVisionWord('113', 504, 2110, 101, 52),
      makeVisionWord('CP', 798, 2118, 45, 48),
      makeVisionWord('108', 847, 2109, 99, 52),
      makeVisionWord('\u0425', 521, 2266, 38, 32),
      makeVisionWord('Jigglypuff', 111, 2369, 174, 35),
      makeVisionWord('Purrloin', 468, 2369, 142, 30),
      makeVisionWord('Rhyhorn', 805, 2368, 153, 34),
    ];

    const realVisionFalseRawText =
      'TAGS\nPOKÉMON\nEGGS\nQ(32)\n12/12\n<\nQage0\n○ SHOW EVOLUTIONARY LINE\nCP 569\nCP 1531\nCP 726\nSnubbull\nCryogonal\nBuizel\nCP 582\nCP 806\nCP265\nClefairy\nClefairy\nClefairy\nCP 719\nCP 63\nCP 321\nMunna\nTaillow\nStaryu\nCP 272\nCP 694\nCP 109\nMunna\nLitten\nWingull\nCP 22\nCP 483\nCP 1091\nDunsparce\nJigglypuff\nElgvem';

    const realVisionFalseWords = [
      makeVisionWord('TAGS', 158, 120, 101, 26),
      makeVisionWord('POKÉMON', 437, 111, 202, 38),
      makeVisionWord('EGGS', 816, 117, 105, 32),
      makeVisionWord('Q', 475, 177, 30, 35),
      makeVisionWord('(', 510, 177, 13, 35),
      makeVisionWord('32', 521, 177, 39, 35),
      makeVisionWord(')', 557, 177, 14, 35),
      makeVisionWord('12/12', 821, 180, 101, 27),
      makeVisionWord('<', 86, 331, 33, 49),
      makeVisionWord('Qage0', 193, 326, 174, 52),
      makeVisionWord('\u25CB', 213, 457, 75, 62),
      makeVisionWord('SHOW', 319, 457, 118, 62),
      makeVisionWord('EVOLUTIONARY', 450, 457, 302, 62),
      makeVisionWord('LINE', 759, 457, 85, 62),
      makeVisionWord('CP', 115, 558, 43, 44),
      makeVisionWord('569', 159, 553, 105, 48),
      makeVisionWord('CP', 439, 557, 42, 44),
      makeVisionWord('1531', 486, 554, 134, 46),
      makeVisionWord('CP', 797, 559, 46, 46),
      makeVisionWord('726', 842, 552, 106, 50),
      makeVisionWord('Snubbull', 121, 809, 154, 30),
      makeVisionWord('Cryogonal', 447, 810, 186, 36),
      makeVisionWord('Buizel', 828, 811, 106, 28),
      makeVisionWord('CP', 114, 950, 43, 51),
      makeVisionWord('582', 158, 939, 107, 57),
      makeVisionWord('CP', 457, 948, 43, 50),
      makeVisionWord('806', 500, 938, 106, 56),
      makeVisionWord('CP265', 798, 943, 147, 50),
      makeVisionWord('Clefairy', 127, 1200, 145, 35),
      makeVisionWord('Clefairy', 469, 1202, 142, 32),
      makeVisionWord('Clefairy', 811, 1200, 141, 34),
      makeVisionWord('CP', 115, 1337, 43, 48),
      makeVisionWord('719', 160, 1331, 100, 52),
      makeVisionWord('CP', 474, 1341, 44, 46),
      makeVisionWord('63', 517, 1333, 74, 49),
      makeVisionWord('CP', 797, 1341, 43, 46),
      makeVisionWord('321', 842, 1331, 101, 52),
      makeVisionWord('Munna', 135, 1591, 125, 29),
      makeVisionWord('Taillow', 471, 1589, 127, 32),
      makeVisionWord('Staryu', 821, 1591, 117, 36),
      makeVisionWord('CP', 115, 1729, 46, 46),
      makeVisionWord('272', 158, 1724, 106, 49),
      makeVisionWord('CP', 456, 1730, 45, 46),
      makeVisionWord('694', 501, 1723, 107, 50),
      makeVisionWord('CP', 796, 1731, 48, 46),
      makeVisionWord('109', 844, 1722, 102, 51),
      makeVisionWord('Munna', 135, 1981, 125, 28),
      makeVisionWord('Litten', 488, 1982, 102, 27),
      makeVisionWord('Wingull', 808, 1978, 142, 38),
      makeVisionWord('CP', 132, 2119, 42, 45),
      makeVisionWord('22', 176, 2114, 73, 46),
      makeVisionWord('CP', 458, 2119, 39, 40),
      makeVisionWord('483', 500, 2118, 104, 40),
      makeVisionWord('CP', 779, 2118, 46, 48),
      makeVisionWord('1091', 827, 2109, 135, 55),
      makeVisionWord('Dunsparce', 103, 2372, 191, 24),
      makeVisionWord('Jigglypuff', 451, 2372, 179, 26),
      makeVisionWord('Elgvem', 818, 2372, 123, 25),
    ];

    it('replays exact real Google Cloud Vision TEXT_DETECTION fixture for true.jpg (live Cryogonal contest + 5-combo)', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse(realVisionTrueRawText, realVisionTrueWords) as any
      );

      const ocr = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(ocr.provider).toBe('google_vision');
      expect(ocr.orderedLines).toContain('< age0');
      expect(detectAge0Filter(ocr.rawText, ocr.orderedLines)).toBe(true);

      const liveCryogonal = evaluateInventoryComboFromOcr(ocr, {
        ruleMode: 'specific_pokemon',
        comboLength: 3,
        targetWord: 'POG',
        requiredPokemon: ['Cryogonal'],
        requireAge0: true,
      });
      expect(liveCryogonal.status).toBe('approved');
      expect(liveCryogonal.age0Detected).toBe(true);
      expect(liveCryogonal.matchedSequence).toEqual(['Cryogonal']);
      expect(liveCryogonal.detectedPokemon).toEqual([
        'Sprigatito',
        'Staryu',
        'Cottonee',
        'Cryogonal',
        'Munchlax',
        'Munna',
        'Munna',
        'Vulpix',
        'Staryu',
        'Gossifleur',
        'Fuecoco',
        'Clefairy',
        'Jigglypuff',
        'Purrloin',
        'Rhyhorn',
      ]);

      const combo5 = evaluateInventoryComboFromOcr(ocr, {
        ruleMode: 'alphabetical',
        comboLength: 5,
        requireAge0: true,
      });
      expect(combo5.status).toBe('approved');
      expect(combo5.matchedDirection).toBe('reverse');
      expect(combo5.matchedSequence).toEqual([
        'Clefairy',
        'Fuecoco',
        'Gossifleur',
        'Staryu',
        'Vulpix',
      ]);
    });

    it('replays exact real Google Cloud Vision TEXT_DETECTION fixture for false.jpg — detects glued "Qage0", recovers "Elgvem" -> "Elgyem", approves live Cryogonal contest & 4-combo, rejects 5-combo', async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-vision-key';
      vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 1 });
      vi.spyOn(dataStore, 'set').mockResolvedValue(undefined as any);
      vi.spyOn(axios, 'post').mockResolvedValue(
        makeVisionResponse(realVisionFalseRawText, realVisionFalseWords) as any
      );

      const ocr = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
      expect(ocr.provider).toBe('google_vision');
      expect(ocr.orderedLines).toContain('< Qage0');
      expect(ocr.orderedLines).toContain('Dunsparce Jigglypuff Elgvem');
      expect(detectAge0Filter(ocr.rawText, ocr.orderedLines)).toBe(true);

      const liveCryogonal = evaluateInventoryComboFromOcr(ocr, {
        ruleMode: 'specific_pokemon',
        comboLength: 3,
        targetWord: 'POG',
        requiredPokemon: ['Cryogonal'],
        requireAge0: true,
      });
      expect(liveCryogonal.status).toBe('approved');
      expect(liveCryogonal.age0Detected).toBe(true);
      expect(liveCryogonal.matchedSequence).toEqual(['Cryogonal']);
      expect(liveCryogonal.detectedPokemon).toEqual([
        'Snubbull',
        'Cryogonal',
        'Buizel',
        'Clefairy',
        'Clefairy',
        'Clefairy',
        'Munna',
        'Taillow',
        'Staryu',
        'Munna',
        'Litten',
        'Wingull',
        'Dunsparce',
        'Jigglypuff',
        'Elgyem',
      ]);

      const combo5 = evaluateInventoryComboFromOcr(ocr, {
        ruleMode: 'alphabetical',
        comboLength: 5,
        requireAge0: true,
      });
      expect(combo5.age0Detected).toBe(true);
      expect(combo5.status).toBe('rejected');

      const combo4 = evaluateInventoryComboFromOcr(ocr, {
        ruleMode: 'alphabetical',
        comboLength: 4,
        requireAge0: true,
      });
      expect(combo4.age0Detected).toBe(true);
      expect(combo4.status).toBe('approved');
      expect(combo4.matchedDirection).toBe('reverse');
      expect(combo4.matchedSequence).toEqual(['Litten', 'Munna', 'Staryu', 'Taillow']);

      const combo3 = evaluateInventoryComboFromOcr(ocr, {
        ruleMode: 'alphabetical',
        comboLength: 3,
        requireAge0: true,
      });
      expect(combo3.age0Detected).toBe(true);
      expect(combo3.status).toBe('approved');
      expect(combo3.matchedDirection).toBe('forward');
      expect(combo3.matchedSequence).toEqual(['Clefairy', 'Munna', 'Taillow']);
    });
  });

  // =========================================================================
  // 8. Live Vision Stress Test Regressions (100-shot real Google Vision API)
  // =========================================================================
  describe('live Google Cloud Vision stress-test regressions', () => {
    it('does not fuzzy-match "GOLDEN" (Item Bag GOLDEN RAZZ BERRY) as Goldeen — routes Item Bag screen to pending_review', () => {
      const realItemBagRaw =
        'ITEM BAG\n1,420 / 1,500\nMAX POTION\nx142\nMAX REVIVE\nx88\nULTRA BALL\nx310\nGOLDEN RAZZ BERRY\nx64\nSILVER PINAP BERRY\nx29\nPREMIUM BATTLE PASS\nx18\nSUPER INCUBATOR\nx12\nSTAR PIECE\nx15';
      const orderedLines = realItemBagRaw.split('\n');

      const ev = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: realItemBagRaw,
          orderedLines,
        },
        {
          ruleMode: 'specific_pokemon',
          comboLength: 3,
          requiredPokemon: ['Cryogonal'],
          requireAge0: true,
        }
      );

      expect(ev.detectedPokemon).toEqual([]);
      expect(ev.status).toBe('pending_review');
    });

    it('ignores Pokémon names typed inside the age0 compound search bar (anti-cheat against "age0,cryogonal" spoofing)', () => {
      // Valid screenshot with Cryogonal in BOTH search bar and grid: should detect Cryogonal only once (from grid)
      const validLines = [
        'TAGS POKÉMON EGGS',
        'age0,cryogonal',
        'SHOW EVOLUTIONARY LINE',
        'Sprigatito Staryu Cottonee',
        'Cryogonal Munchlax Munna',
      ];
      expect(extractPokemonNamesFromLines(validLines)).toEqual([
        'Sprigatito',
        'Staryu',
        'Cottonee',
        'Cryogonal',
        'Munchlax',
        'Munna',
      ]);

      // Spoofed screenshot: player typed "age0,cryogonal" in search bar, but grid has NO Cryogonal -> MUST be rejected!
      const spoofedLines = [
        'TAGS POKÉMON EGGS',
        'age0,cryogonal',
        'SHOW EVOLUTIONARY LINE',
        'Sprigatito Staryu Cottonee',
        'Spheal Munchlax Munna',
      ];
      const spoofEval = evaluateInventoryComboFromOcr(
        {
          provider: 'google_vision',
          rawText: spoofedLines.join('\n'),
          orderedLines: spoofedLines,
        },
        {
          ruleMode: 'specific_pokemon',
          comboLength: 3,
          requiredPokemon: ['Cryogonal'],
          requireAge0: true,
        }
      );
      expect(spoofEval.age0Detected).toBe(true);
      expect(spoofEval.detectedPokemon).not.toContain('Cryogonal');
      expect(spoofEval.status).toBe('rejected');
    });

    it('does not fuzzy-match notification word "minut" as Minun or type label "Steel" as Seel', () => {
      const lines = [
        'WhatsApp • PoGo Hradec',
        'Raid u katedrály za 5 minut!',
        'age0',
        'Steel Type Medal',
        'Sprigatito Staryu Cottonee',
        'Cryogonal Munchlax Munna',
      ];
      const detected = extractPokemonNamesFromLines(lines);
      expect(detected).not.toContain('Minun');
      expect(detected).not.toContain('Seel');
      expect(detected).toEqual([
        'Sprigatito',
        'Staryu',
        'Cottonee',
        'Cryogonal',
        'Munchlax',
        'Munna',
      ]);
    });

    it('keeps real exact Goldeen, Minun, and Seel matches intact despite UI noise list', () => {
      expect(extractPokemonNamesFromLines(['Goldeen Minun Seel'])).toEqual([
        'Goldeen',
        'Minun',
        'Seel',
      ]);
    });

    it('skips local GCP ADC during vitest runs so unit tests never contact real Vision API', async () => {
      const origApiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
      const origKService = process.env.K_SERVICE;
      const origGcpProject = process.env.GOOGLE_CLOUD_PROJECT;
      delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
      delete process.env.K_SERVICE;
      delete process.env.GOOGLE_CLOUD_PROJECT;

      try {
        vi.spyOn(dataStore, 'get').mockResolvedValue({ count: 0 });
        const postSpy = vi.spyOn(axios, 'post');

        const res = await extractTextFromScreenshot(TINY_PNG_DATA_URL);
        expect(postSpy).not.toHaveBeenCalled();
        expect(res.provider).toBe('tesseract');
      } finally {
        vi.restoreAllMocks();
        if (origApiKey !== undefined) process.env.GOOGLE_CLOUD_VISION_API_KEY = origApiKey;
        if (origKService !== undefined) process.env.K_SERVICE = origKService;
        if (origGcpProject !== undefined) process.env.GOOGLE_CLOUD_PROJECT = origGcpProject;
      }
    });
  });
});
