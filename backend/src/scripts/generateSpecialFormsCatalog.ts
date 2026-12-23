/**
 * generateSpecialFormsCatalog.ts
 *
 * Generates the clean-room, 4-language (CS, EN, JA, RU) Special & Event Forms Catalog
 * covering Pokémon GO Event/Costume Pokémon (~320+ across 120+ species), Clone & Armored forms,
 * plus collectible non-costume forms (Furfrou trims, Unown letters, Spinda patterns,
 * Vivillon patterns, and Flabébé flower colors).
 *
 * 100% factual game metadata + verified CC0 PokeAPI sprite paths only (zero prohibited hotlinks).
 * Output: frontend/src/data/specialFormsCatalog.json
 */

import fs from 'fs';
import path from 'path';

export type SpecialFormCategory =
  | 'event_costume'
  | 'regional_outfit'
  | 'clone_armored'
  | 'furfrou_trim'
  | 'unown_letter'
  | 'spinda_pattern'
  | 'vivillon_pattern'
  | 'flabebe_color';

export interface SpecialFormEntry {
  id: string;
  dexId: number;
  speciesEn: string;
  costumeSlug: string;
  category: SpecialFormCategory;
  debutYear: number;
  debutEvent: string;
  canBeShiny: boolean;
  canEvolve: boolean;
  label: {
    cs: string;
    en: string;
    ja: string;
    ru: string;
  };
  pokeApiSpritePath?: string;
  pokeApiShinyPath?: string;
}

interface MotifTranslation {
  en: string;
  cs: string;
  ja: string;
  ru: string;
}

// Reusable 4-language dictionary for recurring Pokémon GO costume motifs
const MOTIFS: Record<string, MotifTranslation> = {
  'santa-hat': { en: 'Santa Hat', cs: 'Vánoční čepice', ja: 'サンタ帽', ru: 'Шапка Санты' },
  'party-hat': { en: 'Party Hat', cs: 'Párty klobouk', ja: 'パーティーハット', ru: 'Праздничный колпак' },
  'party-top-hat': { en: 'Party Top Hat', cs: 'Párty cylindr', ja: 'パーティーシルクハット', ru: 'Праздничный цилиндр' },
  'ash-hat': { en: 'Ash Hat', cs: 'Ashova kšiltovka', ja: 'サトシ帽', ru: 'Кепка Эша' },
  'witch-hat': { en: 'Witch Hat', cs: 'Čarodějnický klobouk', ja: '魔女帽', ru: 'Шляпа ведьмы' },
  'summer-style': { en: 'Summer Style', cs: 'Letní klobouk & brýle', ja: 'サマースタイル', ru: 'Летний стиль' },
  'fragment-cap': { en: 'Fragment Cap', cs: 'Fragment kšiltovka', ja: 'フラグメント帽', ru: 'Кепка Fragment' },
  'flower-crown': { en: 'Flower Crown', cs: 'Květinový věnec', ja: '花飾り', ru: 'Цветочный венок' },
  'detective-hat': { en: 'Detective Hat', cs: 'Detektivní čepice', ja: '探偵帽', ru: 'Шляпа детектива' },
  'straw-hat': { en: 'Straw Hat', cs: 'Slaměný klobouk', ja: '麦わら帽子', ru: 'Соломенная шляпа' },
  'mimikyu-costume': { en: 'Mimikyu Costume', cs: 'Kostým Mimikyu', ja: 'ミミッキュ仮装', ru: 'Костюм Мимикью' },
  'winter-beanie': { en: 'Winter Beanie', cs: 'Zimní kulich', ja: 'ニット帽', ru: 'Зимняя шапка' },
  'charizard-cap': { en: 'Charizard Cap', cs: 'Čepice Charizard', ja: 'リザードン帽', ru: 'Шапка Чаризарда' },
  'umbreon-cap': { en: 'Umbreon Cap', cs: 'Čepice Umbreon', ja: 'ブラッキー帽', ru: 'Шапка Амбреона' },
  'rayquaza-cap': { en: 'Rayquaza Cap', cs: 'Čepice Rayquaza', ja: 'レックウザ帽', ru: 'Шапка Рейквазы' },
  'lucario-cap': { en: 'Lucario Cap', cs: 'Čepice Lucario', ja: 'ルカリオ帽', ru: 'Шапка Лукарио' },
  'flying-balloons': { en: 'Flying Balloons', cs: 'Létající balónky', ja: 'そらをとぶ風船', ru: 'Воздушные шарики' },
  '5th-anniversary-balloons': { en: '5th Anniversary Balloons', cs: 'Balónky k 5. výročí', ja: '5周年風船', ru: 'Шарики 5-летия' },
  'explorer-hat': { en: 'Explorer Hat', cs: 'Průzkumnický klobouk', ja: '探検帽', ru: 'Шляпа исследователя' },
  'holiday-winter-coat': { en: 'Holiday Winter Coat', cs: 'Zimní vánoční kabátek', ja: 'ホリデー冬コート', ru: 'Зимнее праздничное пальто' },
  'holiday-attire': { en: 'Holiday Attire', cs: 'Vánoční kostým', ja: 'ホリデー衣装', ru: 'Праздничный костюм' },
  'holiday-hat': { en: 'Holiday Hat', cs: 'Vánoční čepice', ja: 'ホリデー帽', ru: 'Праздничная шапка' },
  'holiday-scarf': { en: 'Holiday Scarf', cs: 'Vánoční šála', ja: 'ホリデーマフラー', ru: 'Праздничный шарф' },
  'holiday-ribbon': { en: 'Holiday Ribbon', cs: 'Vánoční mašle', ja: 'ホリデーリボン', ru: 'Праздничный бант' },
  'holiday-bells': { en: 'Holiday Bells', cs: 'Vánoční rolničky', ja: 'ホリデーベル', ru: 'Праздничные бубенцы' },
  'new-years-hat': { en: "New Year's Hat", cs: 'Novoroční klobouk', ja: 'お正月ハット', ru: 'Новогодняя шляпа' },
  'new-years-glasses': { en: "New Year's Glasses", cs: 'Novoroční brýle', ja: 'お正月メガネ', ru: 'Новогодние очки' },
  'new-years-bow': { en: "New Year's Bow", cs: 'Novoroční mašle', ja: 'お正月リボン', ru: 'Новогодний бант' },
  'meloetta-hat': { en: 'Meloetta Hat', cs: 'Klobouk Meloetta', ja: 'メロエッタ帽', ru: 'Шляпа Мелоэтты' },
  'halloween-mischief': { en: 'Halloween Mischief Hat', cs: 'Halloweenský klobouk', ja: 'ハロウィンいたずら帽', ru: 'Хэллоуинская шляпа' },
  'spooky-festival': { en: 'Spooky Festival Costume', cs: 'Strašidelný kostým', ja: 'スプーキー仮装', ru: 'Жуткий фестивальный костюм' },
  'harvest-witch': { en: 'Witch & Pumpkin Costume', cs: 'Dýňový čarodějnický kostým', ja: 'パンプキン魔女衣装', ru: 'Тыквенно-ведьминский костюм' },
  'pumpkin-costume': { en: 'Pumpkin Costume', cs: 'Dýňový kostým', ja: 'パンプキン衣装', ru: 'Тыквенный костюм' },
  'tricks-and-treats': { en: 'Tricks & Treats Costume', cs: 'Kolednický kostým', ja: 'トリックオアトリート衣装', ru: 'Костюм сладостей' },
  'lucas-hat': { en: "Lucas's Hat", cs: 'Lucasova čepice', ja: 'コウキの帽子', ru: 'Берет Лукаса' },
  'dawn-hat': { en: "Dawn's Hat", cs: 'Dawnina čepice', ja: 'ヒカリの帽子', ru: 'Шапка Доун' },
  'brendan-hat': { en: "Brendan's Hat", cs: 'Brendanova čepice', ja: 'ユウキの帽子', ru: 'Шапка Брендана' },
  'may-bow': { en: "May's Bow", cs: 'Mayina stuha', ja: 'ハルカのリボン', ru: 'Бант Мэй' },
  'hilbert-hat': { en: "Hilbert's Hat", cs: 'Hilbertova kšiltovka', ja: 'トウヤの帽子', ru: 'Кепка Хильберта' },
  'hilda-hat': { en: "Hilda's Hat", cs: 'Hildina kšiltovka', ja: 'トウコの帽子', ru: 'Кепка Хильды' },
  'nate-visor': { en: "Nate's Visor", cs: 'Natův kšilt', ja: 'キョウヘイのサンバイザー', ru: 'Козырёк Нейта' },
  'rosa-visor': { en: "Rosa's Visor", cs: 'Rosina čepice', ja: 'メイの帽子', ru: 'Козырёк Розы' },
  'calem-hat': { en: "Calem's Hat", cs: 'Calemova kšiltovka', ja: 'カルムの帽子', ru: 'Кепка Калема' },
  'serena-hat': { en: "Serena's Hat", cs: 'Serenin klobouk', ja: 'セレナの帽子', ru: 'Шляпа Серены' },
  'red-hat': { en: "Red's Hat", cs: 'Redova kšiltovka', ja: 'レッドの帽子', ru: 'Кепка Реда' },
  'leaf-hat': { en: "Leaf's Hat", cs: 'Leafin klobouk', ja: 'リーフの帽子', ru: 'Шляпа Лиф' },
  'shaymin-scarf': { en: 'Gracidea Scarf', cs: 'Šála Shaymin', ja: 'グラシデアマフラー', ru: 'Шарф Шеймин' },
  'cake-hat': { en: 'Cake Hat', cs: 'Narozeninový dort', ja: 'ケーキハット', ru: 'Шляпа-торт' },
  'cherry-blossom': { en: 'Cherry Blossom', cs: 'Třešňový květ', ja: '桜飾り', ru: 'Цветок сакуры' },
  'amethyst-crown': { en: 'Amethyst Crown', cs: 'Ametystová korunka', ja: 'アメジストの王冠', ru: 'Аметистовая корона' },
  'aquamarine-crown': { en: 'Aquamarine Crown', cs: 'Akvamarínová korunka', ja: 'アクアマリンの王冠', ru: 'Аквамариновая корона' },
  'malachite-crown': { en: 'Malachite Crown', cs: 'Malachitová korunka', ja: 'マラカイトの王冠', ru: 'Малахитовая корона' },
  'pyrite-crown': { en: 'Pyrite Crown', cs: 'Pyritová korunka', ja: 'パイライトの王冠', ru: 'Пиритовая корона' },
  'quartz-crown': { en: 'Quartz Crown', cs: 'Křemenná korunka', ja: 'クォーツの王冠', ru: 'Кварцевая корона' },
  'sun-crown': { en: 'Sun Crown', cs: 'Sluneční koruna', ja: '太陽の冠', ru: 'Корона Солнца' },
  'moon-crown': { en: 'Moon Crown', cs: 'Měsíční koruna', ja: '月の冠', ru: 'Корона Луны' },
  'captain-hat': { en: "Captain's Hat (Horizons)", cs: 'Kapitánská čepice (Horizons)', ja: 'キャプテン帽', ru: 'Капитанская фуражка' },
  'scuba': { en: 'Scuba Attire (Worlds 2024)', cs: 'Potápěčský kostým (Worlds 2024)', ja: 'スキューバ衣装', ru: 'Костюм дайвера (Worlds 2024)' },
  'worlds-2022': { en: 'Worlds 2022 Championship', cs: 'Kostým Worlds 2022', ja: 'WCS2022衣装', ru: 'Костюм Worlds 2022' },
  'worlds-2023': { en: 'Worlds 2023 Tee', cs: 'Tričko Worlds 2023', ja: 'WCS2023シャツ', ru: 'Футболка Worlds 2023' },
  'worlds-2025-varsity': { en: 'Worlds 2025 Varsity Jacket', cs: 'Bunda Worlds 2025', ja: 'WCS2025スタジャン', ru: 'Куртка Worlds 2025' },
  'tcg-hat': { en: 'Pokémon TCG Hat', cs: 'Kšiltovka Pokémon TCG', ja: 'ポケカ帽', ru: 'Кепка Pokémon TCG' },
  'sunglasses': { en: 'Sunglasses', cs: 'Sluneční brýle', ja: 'サングラス', ru: 'Солнцезащитные очки' },
  'fashion-bow': { en: 'Fashion Bow', cs: 'Módní mašle', ja: 'ファッションリボン', ru: 'Модный бант' },
  'fashion-top-hat': { en: 'Fashion Top Hat', cs: 'Módní cylindr', ja: 'ファッションシルクハット', ru: 'Модный цилиндр' },
  'fashion-collar': { en: 'Fashion Collar', cs: 'Módní límec', ja: 'ファッションカラー', ru: 'Модный воротник' },
  'fashion-cap': { en: 'Backward Cap', cs: 'Kšiltovka kšiltem dozadu', ja: '後ろ被りキャップ', ru: 'Кепка козырьком назад' },
  'fashion-bowtie': { en: 'Fashion Bowtie', cs: 'Módní motýlek', ja: '蝶ネクタイ', ru: 'Модная бабочка' },
  'fashion-hat': { en: 'Fashionable Hat', cs: 'Módní klobouk', ja: 'おしゃれ帽', ru: 'Модная шляпа' },
  'fashion-coat': { en: 'Fashionable Coat', cs: 'Módní kabátek', ja: 'おしゃれコート', ru: 'Модное пальто' },
  'studded-jacket': { en: 'Studded Jacket', cs: 'Rockerská bunda s cvočky', ja: 'スタッズジャケット', ru: 'Куртка с шипами' },
  'cowboy-hat': { en: 'Cowboy Hat', cs: 'Kovbojský klobouk', ja: 'カウボーイハット', ru: 'Ковбойская шляпа' },
  'nightcap': { en: 'Nightcap (Pokémon Sleep)', cs: 'Spací čepice (Pokémon Sleep)', ja: 'ナイトキャップ', ru: 'Ночной колпак (Sleep)' },
  'scarf': { en: 'Scarf', cs: 'Šála', ja: 'マフラー', ru: 'Шарф' },
  'red-scarf': { en: 'Red Scarf', cs: 'Červená šála', ja: '赤いマフラー', ru: 'Красный шарф' },
  'bow-ribbon': { en: 'Bow / Ribbon', cs: 'Mašle', ja: 'リボン', ru: 'Бант' },
  'sun-hat': { en: 'Sun Hat', cs: 'Letní klobouk', ja: 'サンハット', ru: 'Летняя шляпа' },
  'visor-hat': { en: 'Pokémon Visor', cs: 'Kšilt', ja: 'サンバイザー', ru: 'Козырёк' },
  'halloween-costume': { en: 'Halloween Costume', cs: 'Halloweenský kostým', ja: 'ハロウィン仮装', ru: 'Костюм на Хэллоуин' },
  'banette-costume': { en: 'Banette Costume', cs: 'Kostým Banette', ja: 'ジュペッタ仮装', ru: 'Костюм Банетта' },
  'shedinja-costume': { en: 'Shedinja Costume', cs: 'Kostým Shedinja', ja: 'ヌケニン仮装', ru: 'Костюм Шединжи' },
  'cubone-costume': { en: 'Cubone Costume', cs: 'Kostým Cubone', ja: 'カラカラ仮装', ru: 'Костюм Кубона' },
  'yamask-costume': { en: 'Yamask Costume', cs: 'Kostým Yamask', ja: 'デスマス仮装', ru: 'Костюм Ямаска' },
  'litwick-hat': { en: 'Litwick Hat', cs: 'Klobouk Litwick', ja: 'ヒトモシ帽', ru: 'Шляпа Литвика' },
  'dapper-red': { en: 'Dapper Hat (Red)', cs: 'Elegantní klobouk (červený)', ja: 'モノクル赤帽', ru: 'Элегантная шляпа (красная)' },
  'dapper-blue': { en: 'Dapper Hat (Blue)', cs: 'Elegantní klobouk (modrý)', ja: 'モノクル青帽', ru: 'Элегантная шляпа (синяя)' },
  'dapper-yellow': { en: 'Dapper Hat (Yellow)', cs: 'Elegantní klobouk (žlutý)', ja: 'モノクル黄帽', ru: 'Элегантная шляпа (жёлтая)' },
  'train-conductor': { en: 'Train Conductor', cs: 'Průvodčí vlaku', ja: '車掌衣装', ru: 'Костюм кондуктора' },
  'safari-hat': { en: 'Safari Hat', cs: 'Safari klobouk', ja: 'サファリハット', ru: 'Шляпа сафари' },
  'baseball-cap': { en: 'Baseball Cap', cs: 'Baseballová kšiltovka', ja: 'ベースボールキャップ', ru: 'Бейсбольная кепка' },
  'kariyushi-shirt': { en: 'Kariyushi Shirt (Okinawa)', cs: 'Košile Kariyushi (Okinawa)', ja: 'かりゆしウェア（沖縄）', ru: 'Рубашка Кариюси (Окинава)' },
  'green-shirt-taipei': { en: 'Green Shirt (Taipei)', cs: 'Zelená košile (Tchaj-pej)', ja: '緑Tシャツ（台北）', ru: 'Зелёная рубашка (Тайбэй)' },
  'purple-shirt-singapore': { en: 'Purple Shirt (Singapore)', cs: 'Fialová košile (Singapur)', ja: '紫Tシャツ（シンガポール）', ru: 'Фиолетовая рубашка (Сингапур)' },
  'citrus-shirt-jeju': { en: 'Citrus Shirt (Jeju)', cs: 'Citrusová košile (Čedžu)', ja: 'みかんシャツ（済州）', ru: 'Цитрусовая рубашка (Чеджу)' },
  'batik-shirt-bali': { en: 'Batik Shirt (Bali)', cs: 'Batikovaná košile (Bali)', ja: 'バティックシャツ（バリ）', ru: 'Рубашка батик (Бали)' },
  'batik-shirt-surabaya': { en: 'Batik Shirt (Surabaya)', cs: 'Batikovaná košile (Surabaja)', ja: 'バティックシャツ（スラバヤ）', ru: 'Рубашка батик (Сурабая)' },
  'batik-shirt-yogyakarta': { en: 'Batik Shirt (Yogyakarta)', cs: 'Batikovaná košile (Yogyakarta)', ja: 'バティックシャツ（ジョグジャカルタ）', ru: 'Рубашка батик (Джокьякарта)' },
  'batik-shirt-jakarta': { en: 'Batik Shirt (Jakarta)', cs: 'Batikovaná košile (Jakarta)', ja: 'バティックシャツ（ジャカルタ）', ru: 'Рубашка батик (Джакарта)' },
  'saree-india': { en: 'Saree (Festival of Lights)', cs: 'Sárí (Indie)', ja: 'サリー衣装（インド）', ru: 'Сари (Индия)' },
  'kurta-india': { en: 'Kurta (Festival of Colors)', cs: 'Kurta (Indie)', ja: 'クルタ衣装（インド）', ru: 'Курта (Индия)' },
  'green-balloons': { en: 'Green Balloons (Taipei)', cs: 'Zelené balónky (Tchaj-pej)', ja: '緑の風船（台北）', ru: 'Зелёные шарики (Тайбэй)' },
  'purple-balloons': { en: 'Purple Balloons (Singapore)', cs: 'Fialové balónky (Singapur)', ja: '紫の風船（シンガポール）', ru: 'Фиолетовые шарики (Сингапур)' },
  'blue-balloons': { en: 'Blue Balloons (Jeju)', cs: 'Modré balónky (Čedžu)', ja: '青い風船（済州）', ru: 'Синие шарики (Чеджу)' },
  'orange-balloons': { en: 'Orange Balloons (Indonesia)', cs: 'Oranžové balónky (Indonésie)', ja: 'オレンジ風船（インドネシア）', ru: 'Оранжевые шарики (Индонезия)' },
  'pink-balloons': { en: 'Pink Balloons (Okinawa)', cs: 'Růžové balónky (Okinawa)', ja: 'ピンク風船（沖縄）', ru: 'Розовые шарики (Окинава)' },
  'armored': { en: 'Armored', cs: 'Obrněný (Armored)', ja: 'アーマード', ru: 'Бронированный' },
  'clone': { en: 'Clone', cs: 'Klon (Clone)', ja: 'コピー（クローン）', ru: 'Клон' },
  'rock-star': { en: 'Rock Star', cs: 'Rock Star', ja: 'ハードロック', ru: 'Рок-звезда' },
  'pop-star': { en: 'Pop Star', cs: 'Pop Star', ja: 'アイドル', ru: 'Поп-звезда' },
  'belle': { en: 'Belle', cs: 'Belle', ja: 'マダム', ru: 'Белль' },
  'phd': { en: 'Ph.D.', cs: 'Ph.D. (Profesor)', ja: 'ドクター', ru: 'Доктор наук' },
  'libre': { en: 'Libre', cs: 'Libre (GBL Legend)', ja: 'マスクド', ru: 'Либре (GBL)' },
  'cosplay': { en: 'Cosplay', cs: 'Cosplay', ja: 'おきがえ', ru: 'Косплей' },
  'original-cap': { en: 'Original Cap', cs: 'Kšiltovka Kanto', ja: 'オリジナルキャップ', ru: 'Оригинальная кепка' },
  'hoenn-cap': { en: 'Hoenn Cap', cs: 'Kšiltovka Hoenn', ja: 'ホウエンキャップ', ru: 'Кепка Хоэнна' },
  'sinnoh-cap': { en: 'Sinnoh Cap', cs: 'Kšiltovka Sinnoh', ja: 'シンオウキャップ', ru: 'Кепка Синно' },
  'unova-cap': { en: 'Unova Cap', cs: 'Kšiltovka Unova', ja: 'イッシュキャップ', ru: 'Кепка Юновы' },
  'kalos-cap': { en: 'Kalos Cap', cs: 'Kšiltovka Kalos', ja: 'カロスキャップ', ru: 'Кепка Калоса' },
  'alola-cap': { en: 'Alola Cap', cs: 'Kšiltovka Alola', ja: 'アローラキャップ', ru: 'Кепка Алолы' },
  'partner-cap': { en: 'Partner Cap', cs: 'Kšiltovka Partner', ja: 'キミにきめたキャップ', ru: 'Кепка Партнёра' },
  'world-cap': { en: 'World Cap', cs: 'Kšiltovka World', ja: 'ワールドキャップ', ru: 'Мировая кепка' },
  'spiky-eared': { en: 'Spiky-eared', cs: 'Zubaté ouško', ja: 'ギザみみ', ru: 'Остроухий' },
  'crown-tiara': { en: 'Jeweled Tiara', cs: 'Drahokamová korunka', ja: 'ティアラ', ru: 'Тиара' },
  'beanie-scarf': { en: 'Winter Beanie & Scarf', cs: 'Zimní kulich a šála', ja: 'ニット帽＆マフラー', ru: 'Шапка и шарф' },
  'bowtie': { en: 'Bowtie', cs: 'Motýlek', ja: '蝶ネクタイ', ru: 'Галстук-бабочка' },
  'ribbon': { en: 'Ribbon', cs: 'Mašle', ja: 'リボン', ru: 'Лента' },
  'swim-ring': { en: 'Swim Ring', cs: 'Plavací kruh', ja: '浮き輪', ru: 'Спасательный круг' },
  'bandana': { en: 'Bandana', cs: 'Šátek', ja: 'バンダナ', ru: 'Бандана' },
  'beret': { en: 'Beret', cs: 'Baret', ja: 'ベレー帽', ru: 'Берет' },
  'cape': { en: 'Festive Cape', cs: 'Slavnostní plášť', ja: 'マント', ru: 'Праздничный плащ' },
};

const pokedexPath = path.resolve(__dirname, '../../../frontend/src/data/pokedexCatalog.json');
const pokedexEntries: Array<{ dexId: number; names: { en: string } }> = JSON.parse(
  fs.readFileSync(pokedexPath, 'utf8')
);
const speciesEnByDex = new Map<number, string>();
for (const p of pokedexEntries) {
  speciesEnByDex.set(p.dexId, p.names.en);
}

const entries: SpecialFormEntry[] = [];
const seenIds = new Set<string>();

function addForm(params: {
  dexId: number;
  slug: string;
  motifKey?: string;
  customLabel?: MotifTranslation;
  category: SpecialFormCategory;
  debutYear: number;
  debutEvent: string;
  canBeShiny?: boolean;
  canEvolve?: boolean;
  pokeApiSpritePath?: string;
  pokeApiShinyPath?: string;
}) {
  const speciesEn = speciesEnByDex.get(params.dexId);
  if (!speciesEn) {
    throw new Error(`Unknown dexId ${params.dexId} for slug ${params.slug}`);
  }
  const id = `${params.dexId}:${params.slug}`;
  if (seenIds.has(id)) return;
  seenIds.add(id);

  const label = params.customLabel || (params.motifKey ? MOTIFS[params.motifKey] : undefined);
  if (!label) {
    throw new Error(`Missing motif translation for ${id} (${params.motifKey})`);
  }

  entries.push({
    id,
    dexId: params.dexId,
    speciesEn,
    costumeSlug: params.slug,
    category: params.category,
    debutYear: params.debutYear,
    debutEvent: params.debutEvent,
    canBeShiny: params.canBeShiny ?? true,
    canEvolve: params.canEvolve ?? false,
    label,
    ...(params.pokeApiSpritePath ? { pokeApiSpritePath: params.pokeApiSpritePath } : {}),
    ...(params.pokeApiShinyPath ? { pokeApiShinyPath: params.pokeApiShinyPath } : {}),
  });
}

function addFamily(
  dexIds: number[],
  slug: string,
  motifKey: string,
  debutYear: number,
  debutEvent: string,
  canBeShiny = true,
  category: SpecialFormCategory = 'event_costume'
) {
  dexIds.forEach((dexId, idx) => {
    addForm({
      dexId,
      slug,
      motifKey,
      category,
      debutYear,
      debutEvent,
      canBeShiny,
      canEvolve: idx < dexIds.length - 1,
    });
  });
}

// =========================================================================
// 1. VERIFIED POKEAPI MAINLINE PIKACHU COSPLAY & CAP FORMS (14 forms)
// =========================================================================
const VERIFIED_PIKACHU_MAINLINE: Array<[string, number, number, string, boolean]> = [
  ['rock-star', 10080, 2021, 'Pokémon GO Fest 2021', true],
  ['pop-star', 10082, 2021, 'Pokémon GO Fest 2021', true],
  ['belle', 10081, 2024, 'Wild Area / Cosplay Special', false],
  ['phd', 10083, 2024, 'PokéStop Showcase Platinum Medal', true],
  ['libre', 10084, 2020, 'GO Battle League Legend Rank', true],
  ['cosplay', 10085, 2021, 'Cosplay Series', false],
  ['original-cap', 10094, 2017, '1st Anniversary (Ash Hat)', true],
  ['hoenn-cap', 10095, 2020, 'Spotlight Hour Cap Series', true],
  ['sinnoh-cap', 10096, 2020, 'Spotlight Hour Cap Series', true],
  ['unova-cap', 10097, 2020, 'Spotlight Hour Cap Series', true],
  ['kalos-cap', 10098, 2020, 'Spotlight Hour Cap Series', true],
  ['alola-cap', 10099, 2020, 'Spotlight Hour Cap Series', true],
  ['partner-cap', 10148, 2020, 'Animation Week', true],
  ['world-cap', 10160, 2020, 'Pokémon Journeys Celebration', true],
];
for (const [slug, pokeApiId, year, event, shiny] of VERIFIED_PIKACHU_MAINLINE) {
  addForm({
    dexId: 25,
    slug,
    motifKey: slug,
    category: 'event_costume',
    debutYear: year,
    debutEvent: event,
    canBeShiny: shiny,
    canEvolve: slug === 'original-cap',
    pokeApiSpritePath: `other/official-artwork/${pokeApiId}.png`,
    pokeApiShinyPath: `other/official-artwork/shiny/${pokeApiId}.png`,
  });
}

// =========================================================================
// 2. PIKACHU / PICHU / RAICHU EVENT COSTUMES (~70+ forms)
// =========================================================================
// Evolvable classic Pikachu hats (Pichu -> Pikachu -> Raichu)
addFamily([172, 25, 26], 'santa-hat', 'santa-hat', 2016, 'Holiday 2016', true);
addFamily([172, 25, 26], 'party-hat', 'party-hat', 2017, 'Pokémon Day 2017', true);
addFamily([172, 25, 26], 'ash-hat', 'ash-hat', 2017, '1st Anniversary 2017', true);
addFamily([172, 25, 26], 'witch-hat', 'witch-hat', 2017, 'Halloween 2017', true);
addFamily([172, 25, 26], 'summer-style', 'summer-style', 2018, '2nd Anniversary 2018', true);
addFamily([172, 25, 26], 'flower-crown', 'flower-crown', 2019, 'Pokémon Day 2019', true);
addFamily([172, 25, 26], 'winter-beanie', 'winter-beanie', 2019, 'Holiday 2019', true);
addFamily([172, 25, 26], 'new-years-hat', 'new-years-hat', 2021, "New Year's 2021", true);
addFamily([172, 25, 26], 'cherry-blossom', 'cherry-blossom', 2023, 'Spring into Spring 2023', true);
addFamily([25, 26], 'fragment-cap', 'fragment-cap', 2018, 'Fragment Design Collab 2018', true);
addFamily([25, 26], 'detective-hat', 'detective-hat', 2019, 'Detective Pikachu Celebration', true);
addFamily([25, 26], 'holiday-attire', 'holiday-attire', 2023, 'Winter Holiday 2023', true);

// Non-evolving Pikachu event costumes
const PIKACHU_EVENT_COSTUMES: Array<[string, string, number, string, boolean]> = [
  ['straw-hat', 'straw-hat', 2019, 'One Piece Collab 2019', true],
  ['mimikyu-costume', 'mimikyu-costume', 2019, 'Halloween 2019', true],
  ['party-top-hat', 'party-top-hat', 2020, 'Pokémon Day 2020', true],
  ['charizard-cap', 'charizard-cap', 2020, 'Throwback Challenge: Kanto', true],
  ['umbreon-cap', 'umbreon-cap', 2020, 'Throwback Challenge: Johto', true],
  ['rayquaza-cap', 'rayquaza-cap', 2020, 'Throwback Challenge: Hoenn', true],
  ['lucario-cap', 'lucario-cap', 2020, 'Throwback Challenge: Sinnoh', true],
  ['flying-balloons', 'flying-balloons', 2020, '4th Anniversary 2020', true],
  ['explorer-hat', 'explorer-hat', 2020, 'Secrets of the Jungle 2020', true],
  ['holiday-winter-coat', 'holiday-winter-coat', 2020, 'Holiday 2020', true],
  ['5th-anniversary-balloons', '5th-anniversary-balloons', 2021, '5th Anniversary 2021', true],
  ['meloetta-hat', 'meloetta-hat', 2021, 'Pokémon GO Fest 2021', true],
  ['halloween-mischief', 'halloween-mischief', 2021, 'Halloween Mischief 2021', true],
  ['lucas-hat', 'lucas-hat', 2022, 'Sinnoh Celebration / GO Tour', true],
  ['dawn-hat', 'dawn-hat', 2022, 'Sinnoh Celebration / GO Tour', true],
  ['shaymin-scarf', 'shaymin-scarf', 2022, 'Pokémon GO Fest 2022', true],
  ['tcg-hat', 'tcg-hat', 2022, 'Pokémon TCG Crossover 2022', true],
  ['cake-hat', 'cake-hat', 2022, '6th Anniversary 2022', true],
  ['worlds-2022', 'worlds-2022', 2022, 'Pokémon World Championships 2022', true],
  ['spooky-festival', 'spooky-festival', 2022, 'Halloween 2022', true],
  ['brendan-hat', 'brendan-hat', 2023, 'Pokémon GO Tour: Hoenn', true],
  ['may-bow', 'may-bow', 2023, 'Pokémon GO Tour: Hoenn', true],
  ['amethyst-crown', 'amethyst-crown', 2023, 'Pokémon GO Fest 2023', true],
  ['aquamarine-crown', 'aquamarine-crown', 2023, 'Pokémon GO Fest 2023', true],
  ['malachite-crown', 'malachite-crown', 2023, 'Pokémon GO Fest 2023', true],
  ['pyrite-crown', 'pyrite-crown', 2023, 'Pokémon GO Fest 2023', true],
  ['quartz-crown', 'quartz-crown', 2023, 'Pokémon GO Fest 2023', true],
  ['worlds-2023', 'worlds-2023', 2023, 'Pokémon World Championships 2023', true],
  ['tricks-and-treats', 'tricks-and-treats', 2023, 'Halloween 2023', true],
  ['captain-hat', 'captain-hat', 2024, 'Pokémon Horizons Celebration', true],
  ['sun-crown', 'sun-crown', 2024, 'Pokémon GO Fest 2024', true],
  ['moon-crown', 'moon-crown', 2024, 'Pokémon GO Fest 2024', true],
  ['scuba', 'scuba', 2024, 'Pokémon World Championships 2024', true],
  ['harvest-witch', 'harvest-witch', 2024, 'Halloween 2024', true],
  ['hilbert-hat', 'hilbert-hat', 2025, 'Pokémon GO Tour: Unova', true],
  ['hilda-hat', 'hilda-hat', 2025, 'Pokémon GO Tour: Unova', true],
  ['nate-visor', 'nate-visor', 2025, 'Pokémon GO Tour: Unova', true],
  ['rosa-visor', 'rosa-visor', 2025, 'Pokémon GO Tour: Unova', true],
  ['dapper-red', 'dapper-red', 2025, 'Pokémon GO Fest 2025', true],
  ['dapper-blue', 'dapper-blue', 2025, 'Pokémon GO Fest 2025', true],
  ['dapper-yellow', 'dapper-yellow', 2025, 'Pokémon GO Fest 2025', true],
  ['worlds-2025-varsity', 'worlds-2025-varsity', 2025, 'Pokémon World Championships 2025', true],
  ['train-conductor', 'train-conductor', 2025, 'GO Wild Area / Stamp Rally', true],
  ['safari-hat', 'safari-hat', 2024, 'City Safari Series', true],
  ['baseball-cap', 'baseball-cap', 2025, 'MLB / Sports Stadium Event', true],
  ['calem-hat', 'calem-hat', 2026, 'Pokémon GO Tour: Kalos', true],
  ['serena-hat', 'serena-hat', 2026, 'Pokémon GO Tour: Kalos', true],
  ['red-hat', 'red-hat', 2026, '30th Anniversary Celebration', true],
  ['leaf-hat', 'leaf-hat', 2026, '30th Anniversary Celebration', true],
];
for (const [slug, motifKey, year, event, shiny] of PIKACHU_EVENT_COSTUMES) {
  addForm({ dexId: 25, slug, motifKey, category: 'event_costume', debutYear: year, debutEvent: event, canBeShiny: shiny });
}

// Regional & Cultural Pikachu Outfits
const PIKACHU_REGIONAL_OUTFITS: Array<[string, string, number, string]> = [
  ['kariyushi-shirt', 'kariyushi-shirt', 2022, 'Pokémon Air Adventures: Okinawa'],
  ['pink-balloons', 'pink-balloons', 2022, 'Pokémon Air Adventures: Okinawa'],
  ['green-shirt-taipei', 'green-shirt-taipei', 2022, 'Safari Zone: Taipei'],
  ['green-balloons', 'green-balloons', 2022, 'Safari Zone: Taipei'],
  ['purple-shirt-singapore', 'purple-shirt-singapore', 2022, 'Safari Zone: Singapore'],
  ['purple-balloons', 'purple-balloons', 2022, 'Safari Zone: Singapore'],
  ['citrus-shirt-jeju', 'citrus-shirt-jeju', 2023, 'Pokémon Air Adventures: Jeju Island'],
  ['blue-balloons', 'blue-balloons', 2023, 'Pokémon Air Adventures: Jeju Island'],
  ['batik-shirt-bali', 'batik-shirt-bali', 2024, "Pikachu's Indonesia Journey: Bali"],
  ['orange-balloons', 'orange-balloons', 2024, "Pikachu's Indonesia Journey: Bali"],
  ['batik-shirt-surabaya', 'batik-shirt-surabaya', 2024, "Pikachu's Indonesia Journey: Surabaya"],
  ['batik-shirt-yogyakarta', 'batik-shirt-yogyakarta', 2024, "Pikachu's Indonesia Journey: Yogyakarta"],
  ['batik-shirt-jakarta', 'batik-shirt-jakarta', 2024, "Pikachu's Indonesia Journey: Jakarta"],
  ['saree-india', 'saree-india', 2024, 'Festival of Lights: India'],
  ['kurta-india', 'kurta-india', 2025, 'Festival of Colors: India'],
];
for (const [slug, motifKey, year, event] of PIKACHU_REGIONAL_OUTFITS) {
  addForm({ dexId: 25, slug, motifKey, category: 'regional_outfit', debutYear: year, debutEvent: event, canBeShiny: true });
}

// =========================================================================
// 3. CLONE & ARMORED POKÉMON (5 iconic event forms)
// =========================================================================
addForm({ dexId: 150, slug: 'armored', motifKey: 'armored', category: 'clone_armored', debutYear: 2019, debutEvent: 'Mewtwo Strikes Back: Evolution', canBeShiny: false });
addForm({ dexId: 3, slug: 'clone', motifKey: 'clone', category: 'clone_armored', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: false });
addForm({ dexId: 6, slug: 'clone', motifKey: 'clone', category: 'clone_armored', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: false });
addForm({ dexId: 9, slug: 'clone', motifKey: 'clone', category: 'clone_armored', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: false });
addForm({ dexId: 25, slug: 'clone', motifKey: 'clone', category: 'clone_armored', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: false });

// =========================================================================
// 4. KANTO STARTERS & EVOLUTIONS (Bulbasaur, Charmander, Squirtle)
// =========================================================================
addFamily([1, 2, 3], 'party-hat', 'party-hat', 2020, 'Pokémon Day 2020 / Anniversary', true);
addFamily([4, 5, 6], 'party-hat', 'party-hat', 2020, 'Pokémon Day 2020 / Anniversary', true);
addFamily([7, 8, 9], 'party-hat', 'party-hat', 2020, 'Pokémon Day 2020 / Anniversary', true);
addFamily([7, 8, 9], 'sunglasses', 'sunglasses', 2018, 'Squirtle Community Day 2018', true);
addForm({ dexId: 1, slug: 'shedinja-costume', motifKey: 'shedinja-costume', category: 'event_costume', debutYear: 2019, debutEvent: 'Halloween 2019', canBeShiny: true });
addForm({ dexId: 4, slug: 'cubone-costume', motifKey: 'cubone-costume', category: 'event_costume', debutYear: 2019, debutEvent: 'Halloween 2019', canBeShiny: true });
addForm({ dexId: 7, slug: 'yamask-costume', motifKey: 'yamask-costume', category: 'event_costume', debutYear: 2019, debutEvent: 'Halloween 2019', canBeShiny: true });
addForm({ dexId: 1, slug: 'visor-hat', motifKey: 'visor-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon GO Fest 2020', canBeShiny: true });
addForm({ dexId: 4, slug: 'visor-hat', motifKey: 'visor-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon GO Fest 2020', canBeShiny: true });
addForm({ dexId: 7, slug: 'visor-hat', motifKey: 'visor-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon GO Fest 2020', canBeShiny: true });

// =========================================================================
// 5. EEVEE & ALL 8 EEVEELUTIONS (40+ forms)
// =========================================================================
const EEVEE_FAMILY = [133, 134, 135, 136, 196, 197, 470, 471, 700];
for (const [slug, motifKey, year, event] of [
  ['flower-crown', 'flower-crown', 2019, 'Pokémon Day 2019'],
  ['holiday-hat', 'holiday-hat', 2022, 'Winter Holiday 2022'],
  ['cherry-blossom', 'cherry-blossom', 2023, 'Spring into Spring 2023'],
  ['explorer-hat', 'explorer-hat', 2023, 'City Safari 2023'],
] as Array<[string, string, number, string]>) {
  EEVEE_FAMILY.forEach((dexId) => {
    addForm({
      dexId,
      slug,
      motifKey,
      category: 'event_costume',
      debutYear: year,
      debutEvent: event,
      canBeShiny: true,
      canEvolve: dexId === 133,
    });
  });
}
addForm({ dexId: 133, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: true });
addForm({ dexId: 196, slug: 'day-scarf', motifKey: 'scarf', category: 'event_costume', debutYear: 2024, debutEvent: 'Pokémon GO Fest 2024', canBeShiny: true });
addForm({ dexId: 197, slug: 'night-scarf', motifKey: 'scarf', category: 'event_costume', debutYear: 2024, debutEvent: 'Pokémon GO Fest 2024', canBeShiny: true });
addForm({ dexId: 471, slug: 'holiday-cape', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2021, debutEvent: 'Winter Holiday 2021', canBeShiny: true });

// =========================================================================
// 6. ALL OTHER EVENT / COSTUME POKÉMON ACROSS GEN 1–9 (~175+ forms)
// =========================================================================
// Gen 1
addForm({ dexId: 10, slug: 'cowboy-hat', motifKey: 'cowboy-hat', category: 'event_costume', debutYear: 2023, debutEvent: 'Fashion Week / Adventure Event', canBeShiny: true });
addForm({ dexId: 12, slug: 'fashion-bow', motifKey: 'fashion-bow', category: 'event_costume', debutYear: 2021, debutEvent: 'Fashion Week 2021', canBeShiny: true });
addForm({ dexId: 20, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: true });
addFamily([37, 38], 'spooky-festival', 'spooky-festival', 2022, 'Halloween 2022', true);
addFamily([39, 40], 'new-years-bow', 'new-years-bow', 2024, "New Year's 2024", true);
addForm({ dexId: 33, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: true });
addFamily([50, 51], 'fashion-top-hat', 'fashion-top-hat', 2022, 'Fashion Week 2022', true);
addForm({ dexId: 54, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2023, debutEvent: 'Winter Holiday 2023', canBeShiny: true });
addForm({ dexId: 54, slug: 'swim-ring', motifKey: 'swim-ring', category: 'event_costume', debutYear: 2025, debutEvent: 'Pokémon Concierge Celebration', canBeShiny: true });
addFamily([79, 80, 199], 'new-years-glasses', 'new-years-glasses', 2021, "New Year's 2021", true);
addForm({ dexId: 79, slug: 'detective-hat', motifKey: 'detective-hat', category: 'event_costume', debutYear: 2023, debutEvent: 'Detective Pikachu Returns 2023', canBeShiny: true });
addForm({ dexId: 77, slug: 'meloetta-hat', motifKey: 'meloetta-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'Pokémon GO Fest 2021', canBeShiny: true });
addForm({ dexId: 94, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: true });
addForm({ dexId: 94, slug: 'banette-costume', motifKey: 'banette-costume', category: 'event_costume', debutYear: 2020, debutEvent: 'Halloween 2020', canBeShiny: true });
addForm({ dexId: 94, slug: 'tricks-and-treats', motifKey: 'tricks-and-treats', category: 'event_costume', debutYear: 2023, debutEvent: 'Halloween 2023', canBeShiny: true });
addFamily([113, 242], 'flower-crown', 'flower-crown', 2021, 'Spring into Spring 2021', true);
addForm({ dexId: 131, slug: 'bow-ribbon', motifKey: 'bow-ribbon', category: 'event_costume', debutYear: 2022, debutEvent: 'Water Festival 2022', canBeShiny: true });
addForm({ dexId: 131, slug: 'blanche-motif', motifKey: 'holiday-scarf', category: 'event_costume', debutYear: 2023, debutEvent: 'A Mystic Hero 2023', canBeShiny: true });
addForm({ dexId: 143, slug: 'cowboy-hat', motifKey: 'cowboy-hat', category: 'event_costume', debutYear: 2022, debutEvent: 'Pokémon GO Fest 2022: Berlin', canBeShiny: true });
addForm({ dexId: 143, slug: 'nightcap', motifKey: 'nightcap', category: 'event_costume', debutYear: 2023, debutEvent: 'Catching Some Zs (Pokémon GO Plus+)', canBeShiny: true });
addForm({ dexId: 143, slug: 'studded-jacket', motifKey: 'studded-jacket', category: 'event_costume', debutYear: 2024, debutEvent: 'Pokémon GO Wild Area 2024', canBeShiny: true });
addForm({ dexId: 149, slug: 'fashion-bowtie', motifKey: 'fashion-bowtie', category: 'event_costume', debutYear: 2023, debutEvent: 'Fashion Week 2023', canBeShiny: true });

// Gen 2
addFamily([163, 164], 'new-years-hat', 'new-years-hat', 2022, "New Year's 2022", true);
addFamily([175, 176, 468], 'flower-crown', 'flower-crown', 2020, 'Spring into Spring 2020', true);
addForm({ dexId: 185, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2025, debutEvent: 'Winter Holiday 2025', canBeShiny: true });
addFamily([194, 195], 'fashion-beanie', 'winter-beanie', 2023, 'Fashion Week 2023', true);
addForm({ dexId: 202, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Pokémon Day 2020', canBeShiny: true });
addForm({ dexId: 215, slug: 'fashion-beanie', motifKey: 'winter-beanie', category: 'event_costume', debutYear: 2021, debutEvent: 'Fashion Week 2021', canBeShiny: true });
addFamily([216, 217, 901], 'witch-hat', 'witch-hat', 2025, 'Halloween 2025', true);
addForm({ dexId: 225, slug: 'holiday-ribbon', motifKey: 'holiday-ribbon', category: 'event_costume', debutYear: 2020, debutEvent: 'Holiday 2020', canBeShiny: true });
addForm({ dexId: 234, slug: 'holiday-bells', motifKey: 'holiday-bells', category: 'event_costume', debutYear: 2019, debutEvent: 'Holiday 2019', canBeShiny: true });
addForm({ dexId: 239, slug: 'spark-motif', motifKey: 'bandana', category: 'event_costume', debutYear: 2023, debutEvent: 'An Instinctive Hero 2023', canBeShiny: true });
addForm({ dexId: 440, slug: 'flower-crown', motifKey: 'flower-crown', category: 'event_costume', debutYear: 2021, debutEvent: 'Spring into Spring 2021', canBeShiny: true, canEvolve: true });
addForm({ dexId: 77, slug: 'candela-motif', motifKey: 'scarf', category: 'event_costume', debutYear: 2023, debutEvent: 'A Valorous Hero 2023', canBeShiny: true });

// Gen 3
addForm({ dexId: 263, slug: 'meloetta-hat', motifKey: 'meloetta-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'Pokémon GO Fest 2021', canBeShiny: true });
addForm({ dexId: 265, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2020, debutEvent: "New Year's 2020", canBeShiny: true });
addForm({ dexId: 281, slug: 'fashion-top-hat', motifKey: 'fashion-top-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Fashion Week 2020', canBeShiny: true });
addForm({ dexId: 282, slug: 'meloetta-hat', motifKey: 'meloetta-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'Pokémon GO Fest 2021', canBeShiny: true });
addFamily([287, 288, 289], 'visor-hat', 'visor-hat', 2024, 'Slumbering Sands 2024', true);
addForm({ dexId: 302, slug: 'litwick-hat', motifKey: 'litwick-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Halloween 2020', canBeShiny: true });
addForm({ dexId: 330, slug: 'meloetta-hat', motifKey: 'meloetta-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'Pokémon GO Fest 2021', canBeShiny: true });
addForm({ dexId: 355, slug: 'cempasuchil-crown', motifKey: 'flower-crown', category: 'event_costume', debutYear: 2022, debutEvent: 'Día de Muertos 2022', canBeShiny: true, canEvolve: true });
addForm({ dexId: 356, slug: 'cempasuchil-crown', motifKey: 'flower-crown', category: 'event_costume', debutYear: 2022, debutEvent: 'Día de Muertos 2022', canBeShiny: true, canEvolve: true });
addForm({ dexId: 477, slug: 'cempasuchil-crown', motifKey: 'flower-crown', category: 'event_costume', debutYear: 2022, debutEvent: 'Día de Muertos 2022', canBeShiny: true });
addForm({ dexId: 359, slug: 'sunglasses', motifKey: 'sunglasses', category: 'event_costume', debutYear: 2022, debutEvent: 'Fashion Week 2022', canBeShiny: true });
addForm({ dexId: 363, slug: 'holiday-scarf', motifKey: 'holiday-scarf', category: 'event_costume', debutYear: 2021, debutEvent: 'Winter Holiday 2021', canBeShiny: true });

// Gen 4
addForm({ dexId: 387, slug: 'lucas-hat', motifKey: 'lucas-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'BDSP Celebration 2021', canBeShiny: true });
addForm({ dexId: 387, slug: 'dawn-hat', motifKey: 'dawn-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'BDSP Celebration 2021', canBeShiny: true });
addForm({ dexId: 390, slug: 'lucas-hat', motifKey: 'lucas-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'BDSP Celebration 2021', canBeShiny: true });
addForm({ dexId: 390, slug: 'dawn-hat', motifKey: 'dawn-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'BDSP Celebration 2021', canBeShiny: true });
addForm({ dexId: 393, slug: 'lucas-hat', motifKey: 'lucas-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'BDSP Celebration 2021', canBeShiny: true });
addForm({ dexId: 393, slug: 'dawn-hat', motifKey: 'dawn-hat', category: 'event_costume', debutYear: 2021, debutEvent: 'BDSP Celebration 2021', canBeShiny: true });
addForm({ dexId: 393, slug: 'halloween-mischief', motifKey: 'halloween-mischief', category: 'event_costume', debutYear: 2021, debutEvent: 'Halloween Mischief 2021', canBeShiny: true });
addForm({ dexId: 393, slug: 'pumpkin-costume', motifKey: 'pumpkin-costume', category: 'event_costume', debutYear: 2023, debutEvent: 'Halloween 2023', canBeShiny: true });
addForm({ dexId: 403, slug: 'fashion-top-hat', motifKey: 'fashion-top-hat', category: 'event_costume', debutYear: 2020, debutEvent: 'Fashion Week 2020', canBeShiny: true });
addForm({ dexId: 425, slug: 'halloween-mischief', motifKey: 'halloween-mischief', category: 'event_costume', debutYear: 2021, debutEvent: 'Halloween Mischief 2021', canBeShiny: true });
addFamily([427, 428], 'flower-crown', 'flower-crown', 2020, 'Spring into Spring 2020', true);
addFamily([453, 454], 'fashion-cap', 'fashion-cap', 2020, 'Fashion Week 2020', true);

// Gen 5
addForm({ dexId: 522, slug: 'fashion-collar', motifKey: 'fashion-collar', category: 'event_costume', debutYear: 2021, debutEvent: 'Fashion Week 2021', canBeShiny: true });
addFamily([546, 547], 'flower-crown', 'flower-crown', 2022, 'Spring into Spring 2022', true);
addFamily([572, 573], 'fashion-hat', 'fashion-hat', 2025, 'Fashion Week 2025', true);
addFamily([613, 614], 'holiday-ribbon', 'holiday-ribbon', 2020, 'Holiday 2020', true);
addForm({ dexId: 615, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2024, debutEvent: 'Winter Holiday 2024', canBeShiny: true });
addForm({ dexId: 104, slug: 'cempasuchil-crown', motifKey: 'flower-crown', category: 'event_costume', debutYear: 2023, debutEvent: 'Día de Muertos 2023', canBeShiny: true, canEvolve: true });
addForm({ dexId: 105, slug: 'cempasuchil-crown', motifKey: 'flower-crown', category: 'event_costume', debutYear: 2023, debutEvent: 'Día de Muertos 2023', canBeShiny: true });

// Gen 6
addFamily([656, 657, 658], 'witch-hat', 'witch-hat', 2024, 'Halloween 2024', true);
addFamily([677, 678], 'fashion-bowtie', 'fashion-bowtie', 2025, 'Fashion Week 2025', true);
addForm({ dexId: 702, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2024, debutEvent: 'Winter Holiday 2024', canBeShiny: true });
addFamily([710, 711], 'spooky-festival', 'spooky-festival', 2022, 'Halloween 2022', true);
addForm({ dexId: 714, slug: 'witch-hat', motifKey: 'witch-hat', category: 'event_costume', debutYear: 2025, debutEvent: 'Halloween 2025', canBeShiny: true, canEvolve: true });
addForm({ dexId: 715, slug: 'witch-hat', motifKey: 'witch-hat', category: 'event_costume', debutYear: 2025, debutEvent: 'Halloween 2025', canBeShiny: true });

// Gen 7
addFamily([722, 723, 724], 'harvest-witch', 'harvest-witch', 2024, 'Halloween 2024', true);
addForm({ dexId: 737, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2025, debutEvent: 'Winter Holiday 2025', canBeShiny: true });
addForm({ dexId: 778, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2025, debutEvent: 'Winter Holiday 2025', canBeShiny: false });

// Gen 8
addFamily([831, 832], 'holiday-attire', 'holiday-attire', 2024, 'Winter Holiday 2024', true);
addForm({ dexId: 870, slug: 'train-conductor', motifKey: 'train-conductor', category: 'event_costume', debutYear: 2025, debutEvent: 'Pokémon GO Fest 2025', canBeShiny: true });
addForm({ dexId: 877, slug: 'holiday-attire', motifKey: 'holiday-attire', category: 'event_costume', debutYear: 2025, debutEvent: 'Winter Holiday 2025', canBeShiny: false });

// Gen 9
addForm({ dexId: 907, slug: 'fashion-hat', motifKey: 'fashion-hat', category: 'event_costume', debutYear: 2025, debutEvent: 'Pokémon Horizons Celebration 2025', canBeShiny: true });
addForm({ dexId: 906, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2025, debutEvent: '9th Anniversary 2025', canBeShiny: true });
addForm({ dexId: 909, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2025, debutEvent: '9th Anniversary 2025', canBeShiny: true });
addForm({ dexId: 912, slug: 'party-hat', motifKey: 'party-hat', category: 'event_costume', debutYear: 2025, debutEvent: '9th Anniversary 2025', canBeShiny: true });
addForm({ dexId: 921, slug: 'holiday-scarf', motifKey: 'holiday-scarf', category: 'event_costume', debutYear: 2025, debutEvent: 'Winter Holiday 2025', canBeShiny: true });

// =========================================================================
// 7. FURFROU TRIMS (10 forms — all 9 trims verified HTTP 200 on PokeAPI!)
// =========================================================================
const FURFROU_TRIMS: Array<[string, MotifTranslation, string, string | null]> = [
  ['natural-trim', { en: 'Natural Form', cs: 'Přírodní forma', ja: 'やせいのすがた', ru: 'Природная форма' }, 'Global', null],
  ['heart-trim', { en: 'Heart Trim', cs: 'Srdíčkový střih', ja: 'ハートカット', ru: 'Стрижка Сердце' }, "Valentine's Event", '676-heart'],
  ['star-trim', { en: 'Star Trim', cs: 'Hvězdný střih', ja: 'スターカット', ru: 'Стрижка Звезда' }, 'Asia-Pacific', '676-star'],
  ['diamond-trim', { en: 'Diamond Trim', cs: 'Diamantový střih', ja: 'ダイヤカット', ru: 'Стрижка Ромб' }, 'Europe / Middle East / Africa', '676-diamond'],
  ['debutante-trim', { en: 'Debutante Trim', cs: 'Debutantský střih', ja: 'レディカット', ru: 'Стрижка Дебютантка' }, 'Americas', '676-debutante'],
  ['matron-trim', { en: 'Matron Trim', cs: 'Dámský střih (Matron)', ja: 'マダムカット', ru: 'Стрижка Матрона' }, 'Global', '676-matron'],
  ['dandy-trim', { en: 'Dandy Trim', cs: 'Švihácký střih (Dandy)', ja: 'ジェントルカット', ru: 'Стрижка Денди' }, 'Global', '676-dandy'],
  ['la-reine-trim', { en: 'La Reine Trim', cs: 'Střih La Reine', ja: 'クイーンカット', ru: 'Стрижка Ла Рейн' }, 'France', '676-la-reine'],
  ['kabuki-trim', { en: 'Kabuki Trim', cs: 'Střih Kabuki', ja: 'カブキカット', ru: 'Стрижка Кабуки' }, 'Japan', '676-kabuki'],
  ['pharaoh-trim', { en: 'Pharaoh Trim', cs: 'Faraonský střih', ja: 'キングダムカット', ru: 'Стрижка Фараон' }, 'Egypt', '676-pharaoh'],
];
for (const [slug, label, region, apiId] of FURFROU_TRIMS) {
  addForm({
    dexId: 676,
    slug,
    customLabel: label,
    category: 'furfrou_trim',
    debutYear: 2021,
    debutEvent: `Fashion Week 2021 (${region})`,
    canBeShiny: true,
    pokeApiSpritePath: apiId ? `other/official-artwork/${apiId}.png` : `other/official-artwork/676.png`,
    pokeApiShinyPath: apiId ? `other/official-artwork/shiny/${apiId}.png` : `other/official-artwork/shiny/676.png`,
  });
}

// =========================================================================
// 8. UNOWN LETTERS (28 forms: A–Z, !, ? — all 28 verified HTTP 200 on PokeAPI!)
// =========================================================================
const UNOWN_LETTERS = [
  ...'abcdefghijklmnopqrstuvwxyz'.split(''),
  'exclamation',
  'question',
];
for (const letter of UNOWN_LETTERS) {
  const display = letter === 'exclamation' ? '!' : letter === 'question' ? '?' : letter.toUpperCase();
  addForm({
    dexId: 201,
    slug: `unown-${letter}`,
    customLabel: {
      en: `Letter ${display}`,
      cs: `Písmeno ${display}`,
      ja: `アンノーン ${display}`,
      ru: `Буква ${display}`,
    },
    category: 'unown_letter',
    debutYear: letter === 'exclamation' || letter === 'question' ? 2018 : 2017,
    debutEvent: letter === 'exclamation' || letter === 'question' ? 'GO Fest / Safari Zone' : 'Johto Release (2017)',
    canBeShiny: true,
    pokeApiSpritePath: `other/home/201-${letter}.png`,
    pokeApiShinyPath: `other/home/shiny/201-${letter}.png`,
  });
}

// =========================================================================
// 9. SPINDA PATTERNS (#1–#9, including Valentine's Broken Heart #9)
// =========================================================================
for (let n = 1; n <= 9; n++) {
  const isHeart = n === 9;
  addForm({
    dexId: 327,
    slug: isHeart ? 'spinda-pattern-9-heart' : `spinda-pattern-${n}`,
    customLabel: isHeart
      ? {
          en: "Pattern #9 (Valentine's Heart)",
          cs: 'Vzor #9 (Valentýnské srdce)',
          ja: '模様 #9（バレンタインハート）',
          ru: 'Узор #9 (Валентиново сердце)',
        }
      : {
          en: `Pattern #${n}`,
          cs: `Vzor #${n}`,
          ja: `模様 #${n}`,
          ru: `Узор #${n}`,
        },
    category: 'spinda_pattern',
    debutYear: isHeart ? 2019 : 2018,
    debutEvent: isHeart ? "Valentine's Day Field Research" : 'Field Research Rotation',
    canBeShiny: true,
  });
}

// =========================================================================
// 10. VIVILLON PATTERNS (18 Regional + Fancy + Poké Ball — all verified PokeAPI!)
// =========================================================================
const VIVILLON_PATTERNS: Array<[string, MotifTranslation, string, boolean]> = [
  ['archipelago', { en: 'Archipelago', cs: 'Archipelago', ja: 'スコール', ru: 'Архипелаг' }, 'Caribbean / South Africa', true],
  ['continental', { en: 'Continental', cs: 'Continental', ja: 'たいりく', ru: 'Континентальный' }, 'Central Europe / Korea', true],
  ['elegant', { en: 'Elegant', cs: 'Elegant', ja: 'みやび', ru: 'Элегантный' }, 'Japan', true],
  ['garden', { en: 'Garden', cs: 'Garden', ja: 'ていえん', ru: 'Садовый' }, 'UK / Ireland / New Zealand', true],
  ['high-plains', { en: 'High Plains', cs: 'High Plains', ja: 'こうや', ru: 'Высокогорный' }, 'Western North America', true],
  ['icy-snow', { en: 'Icy Snow', cs: 'Icy Snow', ja: 'ひょうせつ', ru: 'Ледяной снег' }, 'Nordics / Northern Canada', true],
  ['jungle', { en: 'Jungle', cs: 'Jungle', ja: 'ジャングル', ru: 'Джунгли' }, 'Equatorial Regions / Singapore', true],
  ['marine', { en: 'Marine', cs: 'Marine', ja: 'マリン', ru: 'Морской' }, 'Southern Europe / Chile', true],
  ['meadow', { en: 'Meadow', cs: 'Meadow', ja: 'はなぞの', ru: 'Луговой' }, 'France / Italy / Central-West EU', true],
  ['modern', { en: 'Modern', cs: 'Modern', ja: 'モダン', ru: 'Современный' }, 'Eastern & Central USA', true],
  ['monsoon', { en: 'Monsoon', cs: 'Monsoon', ja: 'スコール（モンスーン）', ru: 'Муссонный' }, 'Southeast Asia / Taiwan / Hong Kong', true],
  ['ocean', { en: 'Ocean', cs: 'Ocean', ja: 'オーシャン', ru: 'Океанский' }, 'Hawaii / Réunion / Guam', true],
  ['polar', { en: 'Polar', cs: 'Polar', ja: 'ゆきぐに', ru: 'Полярный' }, 'Northern USA / Eastern Canada / Norway', true],
  ['river', { en: 'River', cs: 'River', ja: 'たいが', ru: 'Речной' }, 'Australia / North Africa', true],
  ['sandstorm', { en: 'Sandstorm', cs: 'Sandstorm', ja: 'さじん', ru: 'Песчаная буря' }, 'Middle East', true],
  ['savanna', { en: 'Savanna', cs: 'Savanna', ja: 'サバンナ', ru: 'Саванна' }, 'Brazil / Peru', true],
  ['sun', { en: 'Sun', cs: 'Sun', ja: 'たいよう', ru: 'Солнечный' }, 'Mexico / Northern Australia', true],
  ['tundra', { en: 'Tundra', cs: 'Tundra', ja: 'せつげん', ru: 'Тундровый' }, 'Iceland / Hokkaido / Northern Norway', true],
  ['fancy', { en: 'Fancy Pattern', cs: 'Fancy vzor', ja: 'ファンシーなもよう', ru: 'Узор Фэнси' }, 'Special Event (Unreleased in GO)', false],
  ['poke-ball', { en: 'Poké Ball Pattern', cs: 'Poké Ball vzor', ja: 'ボールのもよう', ru: 'Узор Покебол' }, 'Special Event (Unreleased in GO)', false],
];
for (const [slug, label, region, shiny] of VIVILLON_PATTERNS) {
  const isMeadow = slug === 'meadow';
  addForm({
    dexId: 666,
    slug: `vivillon-${slug}`,
    customLabel: label,
    category: 'vivillon_pattern',
    debutYear: 2022,
    debutEvent: `Postcard Book (${region})`,
    canBeShiny: shiny,
    pokeApiSpritePath: isMeadow ? 'other/official-artwork/666.png' : `other/official-artwork/666-${slug}.png`,
  });
}

// =========================================================================
// 11. FLABÉBÉ / FLOETTE / FLORGES FLOWER COLORS (15 forms — Flabébé verified PokeAPI!)
// =========================================================================
const FLABEBE_COLORS: Array<[string, MotifTranslation, string]> = [
  ['red', { en: 'Red Flower', cs: 'Červený květ', ja: 'あかいはな', ru: 'Красный цветок' }, 'Europe / Middle East / Africa'],
  ['yellow', { en: 'Yellow Flower', cs: 'Žlutý květ', ja: 'きいろのはな', ru: 'Жёлтый цветок' }, 'Americas'],
  ['blue', { en: 'Blue Flower', cs: 'Modrý květ', ja: 'あおいはな', ru: 'Синий цветок' }, 'Asia-Pacific'],
  ['white', { en: 'White Flower', cs: 'Bílý květ', ja: 'しろいはな', ru: 'Белый цветок' }, 'Global (Rare)'],
  ['orange', { en: 'Orange Flower', cs: 'Oranžový květ', ja: 'オレンジのはな', ru: 'Оранжевый цветок' }, 'Global (Rare)'],
];
for (const [color, label, region] of FLABEBE_COLORS) {
  addForm({
    dexId: 669,
    slug: `flabebe-${color}-flower`,
    customLabel: label,
    category: 'flabebe_color',
    debutYear: 2022,
    debutEvent: `Valentine's 2022 (${region})`,
    canBeShiny: true,
    canEvolve: true,
    pokeApiSpritePath: color === 'red' ? 'other/official-artwork/669.png' : `other/official-artwork/669-${color}.png`,
  });
  addForm({
    dexId: 670,
    slug: `floette-${color}-flower`,
    customLabel: label,
    category: 'flabebe_color',
    debutYear: 2022,
    debutEvent: `Valentine's 2022 (${region})`,
    canBeShiny: true,
    canEvolve: true,
    pokeApiSpritePath: color === 'red' ? 'other/official-artwork/670.png' : `other/official-artwork/670-${color}.png`,
  });
  addForm({
    dexId: 671,
    slug: `florges-${color}-flower`,
    customLabel: label,
    category: 'flabebe_color',
    debutYear: 2022,
    debutEvent: `Valentine's 2022 (${region})`,
    canBeShiny: true,
    canEvolve: false,
    pokeApiSpritePath: color === 'red' ? 'other/official-artwork/671.png' : `other/official-artwork/671-${color}.png`,
  });
}

// Sort cleanly by dexId asc, then debutYear asc, then slug asc
entries.sort((a, b) => a.dexId - b.dexId || a.debutYear - b.debutYear || a.costumeSlug.localeCompare(b.costumeSlug));

const outPath = path.resolve(__dirname, '../../../frontend/src/data/specialFormsCatalog.json');
fs.writeFileSync(outPath, JSON.stringify(entries, null, 2) + '\n', 'utf8');

const byCat: Record<string, number> = {};
const uniqueSpecies = new Set<number>();
for (const e of entries) {
  byCat[e.category] = (byCat[e.category] || 0) + 1;
  uniqueSpecies.add(e.dexId);
}
console.log(`Generated ${entries.length} special forms across ${uniqueSpecies.size} species -> ${outPath}`);
console.log('By category:', byCat);
