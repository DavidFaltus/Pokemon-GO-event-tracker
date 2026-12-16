import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { POKEDEX_CATALOG } from '../data/pokedexCatalog';
import { getPokemonName, getStatusTagName } from './pokemonTranslator';

describe('pokemonTranslator', () => {
  it('preserves exact English names for cs and en locales', () => {
    expect(getPokemonName('Pikachu', 'en')).toBe('Pikachu');
    expect(getPokemonName('Pikachu', 'cs')).toBe('Pikachu');
    expect(getPokemonName('Shadow Mewtwo', 'cs')).toBe('Shadow Mewtwo');
    expect(getPokemonName('Dynamax Bulbasaur', 'en')).toBe('Dynamax Bulbasaur');
    expect(getPokemonName('Alolan Persian', 'cs')).toBe('Alolan Persian');
  });

  it('covers all 1,025 Pokédex species in both ja and ru', () => {
    expect(POKEDEX_CATALOG.length).toBeGreaterThanOrEqual(1025);

    let jaTranslated = 0;
    let ruTranslated = 0;
    for (const entry of POKEDEX_CATALOG) {
      const ja = getPokemonName(entry.names.en, 'ja');
      const ru = getPokemonName(entry.names.en, 'ru');
      if (ja !== entry.names.en) jaTranslated += 1;
      if (ru !== entry.names.en) ruTranslated += 1;
    }

    expect(jaTranslated).toBe(POKEDEX_CATALOG.length);
    expect(ruTranslated).toBe(POKEDEX_CATALOG.length);
  });

  it('translates base species beyond the old 176-species subset (including Basculegion)', () => {
    expect(getPokemonName('Eevee', 'ja')).toBe('イーブイ');
    expect(getPokemonName('Eevee', 'ru')).toBe('Иви');
    expect(getPokemonName('Gengar', 'ja')).toBe('ゲンガー');
    expect(getPokemonName('Gengar', 'ru')).toBe('Генгар');
    expect(getPokemonName('Basculegion', 'ja')).toBe('イダイトウ');
    expect(getPokemonName('Basculegion', 'ru')).toBe('Баскулегион');
    expect(getPokemonName('Pecharunt', 'ja')).toBe('モモワロウ');
  });

  it('translates Shadow, Mega, Primal, Dynamax, and Gigantamax prefixes across ja and ru', () => {
    expect(getPokemonName('Shadow Mewtwo', 'ja')).toBe('シャドウミュウツー');
    expect(getPokemonName('Shadow Mewtwo', 'ru')).toBe('Теневой Мьюту');

    expect(getPokemonName('Mega Rayquaza', 'ja')).toBe('メガレックウザ');
    expect(getPokemonName('Mega Rayquaza', 'ru')).toBe('Мега Райкваза');

    expect(getPokemonName('Mega Charizard X', 'ja')).toBe('メガリザードン X');
    expect(getPokemonName('Mega Charizard X', 'ru')).toBe('Мега Чаризард X');

    expect(getPokemonName('Primal Groudon', 'ja')).toBe('ゲンシグラードン');
    expect(getPokemonName('Primal Groudon', 'ru')).toBe('Первобытный Граудон');

    expect(getPokemonName('Dynamax Bulbasaur', 'ja')).toBe('ダイマックス フシギダネ');
    expect(getPokemonName('Dynamax Bulbasaur', 'ru')).toBe('Динамакс Бульбазавр');

    expect(getPokemonName('Gigantamax Venusaur', 'ja')).toBe('キョダイマックス フシギバナ');
    expect(getPokemonName('Gigantamax Venusaur', 'ru')).toBe('Гигантамакс Венузавр');
  });

  it('translates Regional prefixes and stacked prefixes across ja and ru', () => {
    expect(getPokemonName('Alolan Persian', 'ja')).toBe('アローラペルシアン');
    expect(getPokemonName('Alolan Persian', 'ru')).toBe('Алольский Персиан');

    expect(getPokemonName('Galarian Articuno', 'ja')).toBe('ガラルフリーザー');
    expect(getPokemonName('Galarian Articuno', 'ru')).toBe('Галарский Артикуно');

    expect(getPokemonName('Hisuian Typhlosion', 'ja')).toBe('ヒスイバクフーン');
    expect(getPokemonName('Hisuian Typhlosion', 'ru')).toBe('Хисуйский Тайфложн');

    expect(getPokemonName('Paldean Wooper', 'ja')).toBe('パルデアウパー');
    expect(getPokemonName('Paldean Wooper', 'ru')).toBe('Палдейский Вупер');

    expect(getPokemonName('Shadow Alolan Marowak', 'ja')).toBe('シャドウアローラガラガラ');
    expect(getPokemonName('Shadow Alolan Marowak', 'ru')).toBe('Теневой Алольский Маровак');
  });

  it('translates Fusion prefixes, Crowned forms, parenthesized forms, and Rocket Leaders', () => {
    expect(getPokemonName('Dusk Mane Necrozma', 'ja')).toBe('たそがれのたてがみ ネクロズマ');
    expect(getPokemonName('Dusk Mane Necrozma', 'ru')).toBe('Сумеречная Грива Некрозма');

    expect(getPokemonName('Dawn Wings Necrozma', 'ja')).toBe('あかつきのつばさ ネクロズマ');
    expect(getPokemonName('Dawn Wings Necrozma', 'ru')).toBe('Крылья Рассвета Некрозма');

    expect(getPokemonName('Black Kyurem', 'ja')).toBe('ブラックキュレム');
    expect(getPokemonName('Black Kyurem', 'ru')).toBe('Чёрный Курем');

    expect(getPokemonName('Kyurem-White', 'ja')).toBe('ホワイトキュレム');
    expect(getPokemonName('Kyurem-White', 'ru')).toBe('Белый Курем');

    expect(getPokemonName('Zacian (Crowned Sword)', 'ja')).toBe('ザシアン（けんのおう）');
    expect(getPokemonName('Zacian (Crowned Sword)', 'ru')).toBe('Зэйшиан (Меч Короны)');

    expect(getPokemonName('Giratina (Origin)', 'ja')).toBe('ギラティナ（オリジン）');
    expect(getPokemonName('Giratina (Origin)', 'ru')).toBe('Гиратина (Оригинальный)');

    expect(getPokemonName('Giovanni', 'ja')).toBe('サカキ');
    expect(getPokemonName('Giovanni', 'ru')).toBe('Джованни');
  });

  it('falls back gracefully for unknown strings', () => {
    expect(getPokemonName('MissingNo', 'ja')).toBe('MissingNo');
    expect(getPokemonName('MissingNo', 'ru')).toBe('MissingNo');
    expect(getPokemonName('', 'ja')).toBe('');
  });

  it('translates status tags across all 4 languages', () => {
    expect(getStatusTagName('Shadow', 'cs')).toBe('Shadow');
    expect(getStatusTagName('Shadow', 'en')).toBe('Shadow');
    expect(getStatusTagName('Shadow', 'ja')).toBe('シャドウ');
    expect(getStatusTagName('Shadow', 'ru')).toBe('Теневой');

    expect(getStatusTagName('Mega', 'ja')).toBe('メガ');
    expect(getStatusTagName('Mega', 'ru')).toBe('Мега');

    expect(getStatusTagName('Primal', 'ja')).toBe('ゲンシカイキ');
    expect(getStatusTagName('Primal', 'ru')).toBe('Первобытный');

    expect(getStatusTagName('Dynamax', 'ja')).toBe('ダイマックス');
    expect(getStatusTagName('Dynamax', 'ru')).toBe('Динамакс');

    expect(getStatusTagName('Gigantamax', 'ja')).toBe('キョダイマックス');
    expect(getStatusTagName('Gigantamax', 'ru')).toBe('Гигантамакс');
  });

  it('uses slim pokemonLocalizedNames.json rather than importing the full 1.49 MB pokedexCatalog', () => {
    const src = fs.readFileSync(path.resolve(__dirname, 'pokemonTranslator.ts'), 'utf8');
    expect(src).toContain('pokemonLocalizedNames.json');
    expect(src).not.toContain('pokedexCatalog');
  });
});
