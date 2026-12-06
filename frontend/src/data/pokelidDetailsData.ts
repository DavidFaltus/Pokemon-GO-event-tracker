// Auto-generated Pokélids detailed data with official GPS coordinates
export interface PokelidDetailItem {
  id: string;
  descId: string;
  city: string;
  cityEn: string;
  prefectureId: string;
  officialUrl: string;
  lat: number;
  lng: number;
}

export interface JapanRegionInfo {
  id: string;
  name: { cs: string; en: string; ja: string; ru: string };
  prefectures: string[];
  center: { x: number; y: number };
}

export const JAPAN_REGIONS: JapanRegionInfo[] = [
  {
    "id": "hokkaido",
    "name": {
      "cs": "Hokkaidó",
      "en": "Hokkaido",
      "ja": "北海道",
      "ru": "Хоккайдо"
    },
    "prefectures": [
      "hokkaido"
    ],
    "center": {
      "x": 80,
      "y": 18
    }
  },
  {
    "id": "tohoku",
    "name": {
      "cs": "Tóhoku",
      "en": "Tohoku",
      "ja": "東北地方",
      "ru": "Тохоку"
    },
    "prefectures": [
      "aomori",
      "iwate",
      "miyagi",
      "akita",
      "yamagata",
      "fukushima"
    ],
    "center": {
      "x": 74,
      "y": 44
    }
  },
  {
    "id": "kanto",
    "name": {
      "cs": "Kanto",
      "en": "Kanto",
      "ja": "関東地方",
      "ru": "Канто"
    },
    "prefectures": [
      "ibaraki",
      "tochigi",
      "saitama",
      "chiba",
      "tokyo",
      "kanagawa"
    ],
    "center": {
      "x": 67,
      "y": 58
    }
  },
  {
    "id": "chubu",
    "name": {
      "cs": "Čúbu / Hokuriku",
      "en": "Chubu / Hokuriku",
      "ja": "中部・北陸地方",
      "ru": "Тюбу / Хокурику"
    },
    "prefectures": [
      "niigata",
      "toyama",
      "ishikawa",
      "fukui",
      "nagano",
      "gifu",
      "shizuoka",
      "aichi"
    ],
    "center": {
      "x": 55,
      "y": 55
    }
  },
  {
    "id": "kansai",
    "name": {
      "cs": "Kansai",
      "en": "Kansai",
      "ja": "近畿地方",
      "ru": "Кансай"
    },
    "prefectures": [
      "mie",
      "shiga",
      "kyoto",
      "osaka",
      "hyogo",
      "nara",
      "wakayama"
    ],
    "center": {
      "x": 52,
      "y": 64
    }
  },
  {
    "id": "chugoku",
    "name": {
      "cs": "Čúgoku",
      "en": "Chugoku",
      "ja": "中国地方",
      "ru": "Тюгоку"
    },
    "prefectures": [
      "tottori",
      "shimane",
      "okayama",
      "yamaguchi"
    ],
    "center": {
      "x": 40,
      "y": 62
    }
  },
  {
    "id": "shikoku",
    "name": {
      "cs": "Šikoku",
      "en": "Shikoku",
      "ja": "四国地方",
      "ru": "Сикоку"
    },
    "prefectures": [
      "tokushima",
      "kagawa",
      "ehime",
      "kochi"
    ],
    "center": {
      "x": 42,
      "y": 73
    }
  },
  {
    "id": "kyushu",
    "name": {
      "cs": "Kjúšú",
      "en": "Kyushu",
      "ja": "九州地方",
      "ru": "Кюсю"
    },
    "prefectures": [
      "fukuoka",
      "saga",
      "nagasaki",
      "miyazaki",
      "kagoshima"
    ],
    "center": {
      "x": 26,
      "y": 75
    }
  },
  {
    "id": "okinawa",
    "name": {
      "cs": "Okinawa",
      "en": "Okinawa",
      "ja": "沖縄地方",
      "ru": "Окинава"
    },
    "prefectures": [
      "okinawa"
    ],
    "center": {
      "x": 18,
      "y": 92
    }
  }
];

export const ALL_POKELIDS: Record<string, PokelidDetailItem[]> = {
  "hokkaido": [
    {
      "id": "hokkaido-445",
      "descId": "445",
      "city": "別海町",
      "cityEn": "Betsukai",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/445/",
      "lat": 43.533265,
      "lng": 145.23697
    },
    {
      "id": "hokkaido-444",
      "descId": "444",
      "city": "湧別町",
      "cityEn": "Yubetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/444/",
      "lat": 44.18466,
      "lng": 143.594848
    },
    {
      "id": "hokkaido-443",
      "descId": "443",
      "city": "津別町",
      "cityEn": "Tsubetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/443/",
      "lat": 43.69494344,
      "lng": 144.029683
    },
    {
      "id": "hokkaido-442",
      "descId": "442",
      "city": "幌延町",
      "cityEn": "Horonobe",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/442/",
      "lat": 45.040817,
      "lng": 141.8612
    },
    {
      "id": "hokkaido-441",
      "descId": "441",
      "city": "厚沢部町",
      "cityEn": "Assabu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/441/",
      "lat": 41.916775,
      "lng": 140.216556
    },
    {
      "id": "hokkaido-440",
      "descId": "440",
      "city": "由仁町",
      "cityEn": "Yuni",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/440/",
      "lat": 43.01186,
      "lng": 141.78697
    },
    {
      "id": "hokkaido-439",
      "descId": "439",
      "city": "砂川市",
      "cityEn": "Sunagawa",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/439/",
      "lat": 43.493037,
      "lng": 141.907367
    },
    {
      "id": "hokkaido-438",
      "descId": "438",
      "city": "札幌市",
      "cityEn": "Sapporo",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/438/",
      "lat": 42.96615624,
      "lng": 141.1669585
    },
    {
      "id": "hokkaido-324",
      "descId": "324",
      "city": "美瑛町",
      "cityEn": "Biei",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/324/",
      "lat": 43.59198,
      "lng": 142.46372
    },
    {
      "id": "hokkaido-307",
      "descId": "307",
      "city": "美幌町",
      "cityEn": "Bihoro",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/307/",
      "lat": 43.836455,
      "lng": 144.105878
    },
    {
      "id": "hokkaido-306",
      "descId": "306",
      "city": "猿払村",
      "cityEn": "Sarufutsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/306/",
      "lat": 45.329186,
      "lng": 142.177267
    },
    {
      "id": "hokkaido-305",
      "descId": "305",
      "city": "木古内町",
      "cityEn": "Kikonai",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/305/",
      "lat": 41.678024,
      "lng": 140.43558
    },
    {
      "id": "hokkaido-304",
      "descId": "304",
      "city": "歌志内市",
      "cityEn": "Utashinai",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/304/",
      "lat": 43.503206,
      "lng": 142.005914
    },
    {
      "id": "hokkaido-303",
      "descId": "303",
      "city": "北見市",
      "cityEn": "Kitami",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/303/",
      "lat": 43.75359,
      "lng": 143.500587
    },
    {
      "id": "hokkaido-302",
      "descId": "302",
      "city": "室蘭市",
      "cityEn": "Muroran",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/302/",
      "lat": 42.313837,
      "lng": 140.973986
    },
    {
      "id": "hokkaido-278",
      "descId": "278",
      "city": "当別町",
      "cityEn": "Tobetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/278/",
      "lat": 43.17716187047716,
      "lng": 141.4485234
    },
    {
      "id": "hokkaido-221",
      "descId": "221",
      "city": "えりも町",
      "cityEn": "Erimo",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/221/",
      "lat": 42.01782,
      "lng": 143.14619
    },
    {
      "id": "hokkaido-220",
      "descId": "220",
      "city": "斜里町",
      "cityEn": "Shari",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/220/",
      "lat": 44.06884,
      "lng": 144.99062
    },
    {
      "id": "hokkaido-219",
      "descId": "219",
      "city": "東川町",
      "cityEn": "Higashikawa",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/219/",
      "lat": 43.698404,
      "lng": 142.507039
    },
    {
      "id": "hokkaido-218",
      "descId": "218",
      "city": "赤井川村",
      "cityEn": "Akaigawa",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/218/",
      "lat": 43.05125,
      "lng": 140.844262
    },
    {
      "id": "hokkaido-217",
      "descId": "217",
      "city": "網走市",
      "cityEn": "Abashiri",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/217/",
      "lat": 44.021949,
      "lng": 144.274423
    },
    {
      "id": "hokkaido-216",
      "descId": "216",
      "city": "帯広市",
      "cityEn": "Obihiro",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/216/",
      "lat": 42.918205,
      "lng": 143.202563
    },
    {
      "id": "hokkaido-215",
      "descId": "215",
      "city": "釧路市",
      "cityEn": "Kushiro",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/215/",
      "lat": 43.144027,
      "lng": 144.14549
    },
    {
      "id": "hokkaido-214",
      "descId": "214",
      "city": "旭川市",
      "cityEn": "Asahikawa",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/214/",
      "lat": 43.7595958,
      "lng": 142.3485094
    },
    {
      "id": "hokkaido-193",
      "descId": "193",
      "city": "中標津町",
      "cityEn": "Nakashibetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/193/",
      "lat": 43.554566,
      "lng": 144.969609
    },
    {
      "id": "hokkaido-192",
      "descId": "192",
      "city": "陸別町",
      "cityEn": "Rikubetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/192/",
      "lat": 43.467701,
      "lng": 143.742721
    },
    {
      "id": "hokkaido-191",
      "descId": "191",
      "city": "本別町",
      "cityEn": "Honbetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/191/",
      "lat": 43.125781,
      "lng": 143.613441
    },
    {
      "id": "hokkaido-190",
      "descId": "190",
      "city": "登別市",
      "cityEn": "Noboribetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/190/",
      "lat": 42.452786,
      "lng": 141.180999
    },
    {
      "id": "hokkaido-189",
      "descId": "189",
      "city": "根室市",
      "cityEn": "Nemuro",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/189/",
      "lat": 43.335936,
      "lng": 145.598194
    },
    {
      "id": "hokkaido-188",
      "descId": "188",
      "city": "小樽市",
      "cityEn": "Otaru",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/188/",
      "lat": 43.195544,
      "lng": 140.998285
    },
    {
      "id": "hokkaido-187",
      "descId": "187",
      "city": "函館市",
      "cityEn": "Hakodate",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/187/",
      "lat": 41.755926,
      "lng": 140.715684
    },
    {
      "id": "hokkaido-143",
      "descId": "143",
      "city": "剣淵町",
      "cityEn": "Kembuchi",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/143/",
      "lat": 44.1000303,
      "lng": 142.3593096
    },
    {
      "id": "hokkaido-142",
      "descId": "142",
      "city": "上富良野町",
      "cityEn": "Kamifurano",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/142/",
      "lat": 43.462246,
      "lng": 142.479068
    },
    {
      "id": "hokkaido-141",
      "descId": "141",
      "city": "三笠市",
      "cityEn": "Mikasa",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/141/",
      "lat": 43.2613165,
      "lng": 141.9626673
    },
    {
      "id": "hokkaido-140",
      "descId": "140",
      "city": "苫小牧市",
      "cityEn": "Tomakomai",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/140/",
      "lat": 42.635755,
      "lng": 141.61009
    },
    {
      "id": "hokkaido-73",
      "descId": "73",
      "city": "足寄町",
      "cityEn": "Ashoro",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/73/",
      "lat": 43.244229,
      "lng": 143.546753
    },
    {
      "id": "hokkaido-72",
      "descId": "72",
      "city": "新得町",
      "cityEn": "Shintoku",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/72/",
      "lat": 43.082684,
      "lng": 142.832927
    },
    {
      "id": "hokkaido-71",
      "descId": "71",
      "city": "大空町",
      "cityEn": "Ohzora",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/71/",
      "lat": 43.915555,
      "lng": 144.17137
    },
    {
      "id": "hokkaido-70",
      "descId": "70",
      "city": "遠軽町",
      "cityEn": "Engaru",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/70/",
      "lat": 44.021878,
      "lng": 143.497131
    },
    {
      "id": "hokkaido-69",
      "descId": "69",
      "city": "紋別市",
      "cityEn": "Mombetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/69/",
      "lat": 44.334641,
      "lng": 143.372211
    },
    {
      "id": "hokkaido-68",
      "descId": "68",
      "city": "豊富町",
      "cityEn": "Toyotomi",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/68/",
      "lat": 45.103245,
      "lng": 141.778643
    },
    {
      "id": "hokkaido-67",
      "descId": "67",
      "city": "稚内市",
      "cityEn": "Wakkanai",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/67/",
      "lat": 45.417236,
      "lng": 141.677095
    },
    {
      "id": "hokkaido-66",
      "descId": "66",
      "city": "天塩町",
      "cityEn": "Teshio",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/66/",
      "lat": 44.88452,
      "lng": 141.74797
    },
    {
      "id": "hokkaido-65",
      "descId": "65",
      "city": "比布町",
      "cityEn": "Pippu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/65/",
      "lat": 43.875033,
      "lng": 142.471699
    },
    {
      "id": "hokkaido-64",
      "descId": "64",
      "city": "士別市",
      "cityEn": "Shibetsu",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/64/",
      "lat": 44.175974,
      "lng": 142.392417
    },
    {
      "id": "hokkaido-63",
      "descId": "63",
      "city": "上ノ国町",
      "cityEn": "Kaminokuni",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/63/",
      "lat": 41.808398,
      "lng": 140.095409
    },
    {
      "id": "hokkaido-62",
      "descId": "62",
      "city": "森町",
      "cityEn": "Mori",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/62/",
      "lat": 42.108855,
      "lng": 140.572941
    },
    {
      "id": "hokkaido-61",
      "descId": "61",
      "city": "洞爺湖町",
      "cityEn": "Toyako",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/61/",
      "lat": 42.566111,
      "lng": 140.819072
    },
    {
      "id": "hokkaido-60",
      "descId": "60",
      "city": "恵庭市",
      "cityEn": "Eniwa",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/60/",
      "lat": 42.897132,
      "lng": 141.585789
    },
    {
      "id": "hokkaido-59",
      "descId": "59",
      "city": "石狩市",
      "cityEn": "Ishikari",
      "prefectureId": "hokkaido",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/59/",
      "lat": 43.585848,
      "lng": 141.423898
    }
  ],
  "aomori": [
    {
      "id": "aomori-158",
      "descId": "158",
      "city": "階上町",
      "cityEn": "Hashikami",
      "prefectureId": "aomori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/158/",
      "lat": 40.458437,
      "lng": 141.608335
    },
    {
      "id": "aomori-157",
      "descId": "157",
      "city": "八戸市",
      "cityEn": "Hachinohe",
      "prefectureId": "aomori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/157/",
      "lat": 40.537937,
      "lng": 141.558034
    }
  ],
  "iwate": [
    {
      "id": "iwate-467",
      "descId": "467",
      "city": "盛岡市",
      "cityEn": "Morioka",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/467/",
      "lat": 39.694005,
      "lng": 141.128421
    },
    {
      "id": "iwate-466",
      "descId": "466",
      "city": "金ケ崎町",
      "cityEn": "Kanegasaki",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/466/",
      "lat": 39.200006,
      "lng": 141.112971
    },
    {
      "id": "iwate-465",
      "descId": "465",
      "city": "矢巾町",
      "cityEn": "Yahaba",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/465/",
      "lat": 39.6135292,
      "lng": 141.1498184
    },
    {
      "id": "iwate-464",
      "descId": "464",
      "city": "雫石町",
      "cityEn": "Shizukuishi",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/464/",
      "lat": 39.706964,
      "lng": 140.874287
    },
    {
      "id": "iwate-463",
      "descId": "463",
      "city": "奥州市",
      "cityEn": "Oshu",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/463/",
      "lat": 39.138288,
      "lng": 141.137353
    },
    {
      "id": "iwate-426",
      "descId": "426",
      "city": "葛巻町",
      "cityEn": "Kuzumaki",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/426/",
      "lat": 39.984472,
      "lng": 141.339917
    },
    {
      "id": "iwate-398",
      "descId": "398",
      "city": "盛岡市",
      "cityEn": "Morioka",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/398/",
      "lat": 39.846667,
      "lng": 141.173111
    },
    {
      "id": "iwate-397",
      "descId": "397",
      "city": "北上市",
      "cityEn": "Kitakami",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/397/",
      "lat": 39.27362,
      "lng": 141.1282
    },
    {
      "id": "iwate-323",
      "descId": "323",
      "city": "北上市",
      "cityEn": "Kitakami",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/323/",
      "lat": 39.281115,
      "lng": 141.122747
    },
    {
      "id": "iwate-299",
      "descId": "299",
      "city": "久慈市",
      "cityEn": "Kuji",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/299/",
      "lat": 40.225538,
      "lng": 141.781703
    },
    {
      "id": "iwate-270",
      "descId": "270",
      "city": "一戸町",
      "cityEn": "Ichinohe",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/270/",
      "lat": 40.20885,
      "lng": 141.30468
    },
    {
      "id": "iwate-269",
      "descId": "269",
      "city": "九戸村",
      "cityEn": "Kunohe",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/269/",
      "lat": 40.24854,
      "lng": 141.416759
    },
    {
      "id": "iwate-268",
      "descId": "268",
      "city": "軽米町",
      "cityEn": "Karumai",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/268/",
      "lat": 40.322649,
      "lng": 141.381779
    },
    {
      "id": "iwate-267",
      "descId": "267",
      "city": "平泉町",
      "cityEn": "Hiraizumi",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/267/",
      "lat": 38.986635,
      "lng": 141.108167
    },
    {
      "id": "iwate-266",
      "descId": "266",
      "city": "西和賀町",
      "cityEn": "Nishiwaga",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/266/",
      "lat": 39.31446,
      "lng": 140.77649
    },
    {
      "id": "iwate-265",
      "descId": "265",
      "city": "紫波町",
      "cityEn": "Shiwa",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/265/",
      "lat": 39.554641,
      "lng": 141.158293
    },
    {
      "id": "iwate-264",
      "descId": "264",
      "city": "岩手町",
      "cityEn": "Iwate",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/264/",
      "lat": 39.968579,
      "lng": 141.213736
    },
    {
      "id": "iwate-263",
      "descId": "263",
      "city": "滝沢市",
      "cityEn": "Takizawa",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/263/",
      "lat": 39.734,
      "lng": 141.07829
    },
    {
      "id": "iwate-262",
      "descId": "262",
      "city": "八幡平市",
      "cityEn": "Hachimantai",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/262/",
      "lat": 39.87958,
      "lng": 141.099388
    },
    {
      "id": "iwate-261",
      "descId": "261",
      "city": "二戸市",
      "cityEn": "Ninohe",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/261/",
      "lat": 40.320335,
      "lng": 141.318849
    },
    {
      "id": "iwate-260",
      "descId": "260",
      "city": "一関市",
      "cityEn": "Ichinoseki",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/260/",
      "lat": 38.98958,
      "lng": 141.25527
    },
    {
      "id": "iwate-259",
      "descId": "259",
      "city": "遠野市",
      "cityEn": "Tono",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/259/",
      "lat": 39.330638,
      "lng": 141.528872
    },
    {
      "id": "iwate-258",
      "descId": "258",
      "city": "花巻市",
      "cityEn": "Hanamaki",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/258/",
      "lat": 39.392034,
      "lng": 141.11169
    },
    {
      "id": "iwate-22",
      "descId": "22",
      "city": "住田町",
      "cityEn": "Sumita",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/22/",
      "lat": 39.242903,
      "lng": 141.68432
    },
    {
      "id": "iwate-21",
      "descId": "21",
      "city": "陸前高田市",
      "cityEn": "Rikuzentakata",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/21/",
      "lat": 39.01675,
      "lng": 141.628694
    },
    {
      "id": "iwate-20",
      "descId": "20",
      "city": "大船渡市",
      "cityEn": "Ofunato",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/20/",
      "lat": 39.085906,
      "lng": 141.710256
    },
    {
      "id": "iwate-19",
      "descId": "19",
      "city": "釜石市",
      "cityEn": "Kamaishi",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/19/",
      "lat": 39.326865,
      "lng": 141.887862
    },
    {
      "id": "iwate-18",
      "descId": "18",
      "city": "大槌町",
      "cityEn": "Otsuchi",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/18/",
      "lat": 39.357255,
      "lng": 141.90316
    },
    {
      "id": "iwate-17",
      "descId": "17",
      "city": "山田町",
      "cityEn": "Yamada",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/17/",
      "lat": 39.464186,
      "lng": 141.951043
    },
    {
      "id": "iwate-16",
      "descId": "16",
      "city": "宮古市",
      "cityEn": "Miyako",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/16/",
      "lat": 39.639471,
      "lng": 141.969701
    },
    {
      "id": "iwate-15",
      "descId": "15",
      "city": "田野畑村",
      "cityEn": "Tanohata",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/15/",
      "lat": 39.916682,
      "lng": 141.938688
    },
    {
      "id": "iwate-14",
      "descId": "14",
      "city": "岩泉町",
      "cityEn": "Iwaizumi",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/14/",
      "lat": 39.86044,
      "lng": 141.796532
    },
    {
      "id": "iwate-13",
      "descId": "13",
      "city": "普代村",
      "cityEn": "Fudai",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/13/",
      "lat": 40.002821,
      "lng": 141.885736
    },
    {
      "id": "iwate-12",
      "descId": "12",
      "city": "野田村",
      "cityEn": "Noda",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/12/",
      "lat": 40.082726,
      "lng": 141.828678
    },
    {
      "id": "iwate-11",
      "descId": "11",
      "city": "久慈市",
      "cityEn": "Kuji",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/11/",
      "lat": 40.189742,
      "lng": 141.765832
    },
    {
      "id": "iwate-10",
      "descId": "10",
      "city": "洋野町",
      "cityEn": "Hirono",
      "prefectureId": "iwate",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/10/",
      "lat": 40.406101,
      "lng": 141.719531
    }
  ],
  "miyagi": [
    {
      "id": "miyagi-474",
      "descId": "474",
      "city": "仙台市",
      "cityEn": "Sendai",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/474/",
      "lat": 38.182602,
      "lng": 140.956528
    },
    {
      "id": "miyagi-447",
      "descId": "447",
      "city": "加瀬沼公園",
      "cityEn": "Kasenuma Park",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/447/",
      "lat": 38.311641,
      "lng": 140.983236
    },
    {
      "id": "miyagi-139",
      "descId": "139",
      "city": "美里町",
      "cityEn": "Misato",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/139/",
      "lat": 38.489061,
      "lng": 141.133053
    },
    {
      "id": "miyagi-138",
      "descId": "138",
      "city": "涌谷町",
      "cityEn": "Wakuya",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/138/",
      "lat": 38.5392702,
      "lng": 141.1267433
    },
    {
      "id": "miyagi-137",
      "descId": "137",
      "city": "加美町",
      "cityEn": "Kami",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/137/",
      "lat": 38.57215,
      "lng": 140.72859
    },
    {
      "id": "miyagi-136",
      "descId": "136",
      "city": "色麻町",
      "cityEn": "shikam",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/136/",
      "lat": 38.530136,
      "lng": 140.86142
    },
    {
      "id": "miyagi-135",
      "descId": "135",
      "city": "大衡村",
      "cityEn": "Ohira",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/135/",
      "lat": 38.46943814,
      "lng": 140.8902292
    },
    {
      "id": "miyagi-134",
      "descId": "134",
      "city": "大郷町",
      "cityEn": "Osato",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/134/",
      "lat": 38.424016,
      "lng": 140.992673
    },
    {
      "id": "miyagi-133",
      "descId": "133",
      "city": "大和町",
      "cityEn": "Taiwa",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/133/",
      "lat": 38.437364,
      "lng": 140.885648
    },
    {
      "id": "miyagi-132",
      "descId": "132",
      "city": "丸森町",
      "cityEn": "Marumori",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/132/",
      "lat": 37.913873,
      "lng": 140.762531
    },
    {
      "id": "miyagi-131",
      "descId": "131",
      "city": "川崎町",
      "cityEn": "Kawasaki",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/131/",
      "lat": 38.177534,
      "lng": 140.643653
    },
    {
      "id": "miyagi-130",
      "descId": "130",
      "city": "柴田町",
      "cityEn": "Shibata",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/130/",
      "lat": 38.059143,
      "lng": 140.768239
    },
    {
      "id": "miyagi-129",
      "descId": "129",
      "city": "村田町",
      "cityEn": "Murata",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/129/",
      "lat": 38.119071,
      "lng": 140.717821
    },
    {
      "id": "miyagi-128",
      "descId": "128",
      "city": "大河原町",
      "cityEn": "Ogawara",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/128/",
      "lat": 38.0485032,
      "lng": 140.738089
    },
    {
      "id": "miyagi-127",
      "descId": "127",
      "city": "七ヶ宿町",
      "cityEn": "Shichikashuku",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/127/",
      "lat": 37.982523,
      "lng": 140.46662
    },
    {
      "id": "miyagi-126",
      "descId": "126",
      "city": "蔵王町",
      "cityEn": "Zao",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/126/",
      "lat": 38.123663,
      "lng": 140.577192
    },
    {
      "id": "miyagi-125",
      "descId": "125",
      "city": "富谷市",
      "cityEn": "Tomiya",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/125/",
      "lat": 38.398336,
      "lng": 140.8875
    },
    {
      "id": "miyagi-124",
      "descId": "124",
      "city": "大崎市",
      "cityEn": "Osaki",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/124/",
      "lat": 38.571356,
      "lng": 140.967465
    },
    {
      "id": "miyagi-123",
      "descId": "123",
      "city": "栗原市",
      "cityEn": "Kurihara",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/123/",
      "lat": 38.794479,
      "lng": 140.844403
    },
    {
      "id": "miyagi-122",
      "descId": "122",
      "city": "登米市",
      "cityEn": "Tome",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/122/",
      "lat": 38.616649,
      "lng": 141.235491
    },
    {
      "id": "miyagi-121",
      "descId": "121",
      "city": "角田市",
      "cityEn": "Kakuda",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/121/",
      "lat": 37.968694,
      "lng": 140.807077
    },
    {
      "id": "miyagi-120",
      "descId": "120",
      "city": "白石市",
      "cityEn": "Shiroishi",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/120/",
      "lat": 38.002511,
      "lng": 140.61735
    },
    {
      "id": "miyagi-58",
      "descId": "58",
      "city": "山元町",
      "cityEn": "Yamamoto",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/58/",
      "lat": 37.923988,
      "lng": 140.900996
    },
    {
      "id": "miyagi-57",
      "descId": "57",
      "city": "亘理町",
      "cityEn": "Watari",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/57/",
      "lat": 38.04217,
      "lng": 140.915724
    },
    {
      "id": "miyagi-56",
      "descId": "56",
      "city": "岩沼市",
      "cityEn": "Iwanuma",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/56/",
      "lat": 38.105296,
      "lng": 140.866325
    },
    {
      "id": "miyagi-55",
      "descId": "55",
      "city": "名取市",
      "cityEn": "Natori",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/55/",
      "lat": 38.17213,
      "lng": 140.954044
    },
    {
      "id": "miyagi-54",
      "descId": "54",
      "city": "仙台市",
      "cityEn": "Sendai",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/54/",
      "lat": 38.258587,
      "lng": 140.872666
    },
    {
      "id": "miyagi-53",
      "descId": "53",
      "city": "多賀城市",
      "cityEn": "Tagajo",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/53/",
      "lat": 38.291943,
      "lng": 141.007158
    },
    {
      "id": "miyagi-52",
      "descId": "52",
      "city": "七ヶ浜町",
      "cityEn": "Shichigahama",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/52/",
      "lat": 38.304315,
      "lng": 141.083342
    },
    {
      "id": "miyagi-51",
      "descId": "51",
      "city": "利府町",
      "cityEn": "Rifu",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/51/",
      "lat": 38.329512,
      "lng": 140.975248
    },
    {
      "id": "miyagi-50",
      "descId": "50",
      "city": "塩竈市",
      "cityEn": "Shiogama",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/50/",
      "lat": 38.318226,
      "lng": 141.023075
    },
    {
      "id": "miyagi-49",
      "descId": "49",
      "city": "松島町",
      "cityEn": "Matsushima",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/49/",
      "lat": 38.368987,
      "lng": 141.061207
    },
    {
      "id": "miyagi-48",
      "descId": "48",
      "city": "東松島市",
      "cityEn": "Higashimatsushima",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/48/",
      "lat": 38.379414,
      "lng": 141.15671
    },
    {
      "id": "miyagi-47",
      "descId": "47",
      "city": "石巻市",
      "cityEn": "Ishinomaki",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/47/",
      "lat": 38.433844,
      "lng": 141.303041
    },
    {
      "id": "miyagi-46",
      "descId": "46",
      "city": "女川町",
      "cityEn": "Onagawa",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/46/",
      "lat": 38.445695,
      "lng": 141.44623
    },
    {
      "id": "miyagi-45",
      "descId": "45",
      "city": "南三陸町",
      "cityEn": "Minamisanriku",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/45/",
      "lat": 38.717061,
      "lng": 141.52115
    },
    {
      "id": "miyagi-44",
      "descId": "44",
      "city": "気仙沼市",
      "cityEn": "Kesennuma",
      "prefectureId": "miyagi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/44/",
      "lat": 38.905694,
      "lng": 141.574667
    }
  ],
  "akita": [
    {
      "id": "akita-322",
      "descId": "322",
      "city": "仙北市",
      "cityEn": "Senboku",
      "prefectureId": "akita",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/322/",
      "lat": 39.699992,
      "lng": 140.662631
    },
    {
      "id": "akita-321",
      "descId": "321",
      "city": "鹿角市",
      "cityEn": "Kazuno",
      "prefectureId": "akita",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/321/",
      "lat": 40.181213,
      "lng": 140.785474
    },
    {
      "id": "akita-320",
      "descId": "320",
      "city": "男鹿市",
      "cityEn": "Oga",
      "prefectureId": "akita",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/320/",
      "lat": 39.88201,
      "lng": 139.84772
    },
    {
      "id": "akita-319",
      "descId": "319",
      "city": "横手市",
      "cityEn": "Yokote",
      "prefectureId": "akita",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/319/",
      "lat": 39.293561,
      "lng": 140.545941
    },
    {
      "id": "akita-318",
      "descId": "318",
      "city": "秋田市",
      "cityEn": "Akita",
      "prefectureId": "akita",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/318/",
      "lat": 39.752642,
      "lng": 140.061295
    }
  ],
  "yamagata": [
    {
      "id": "yamagata-403",
      "descId": "403",
      "city": "鶴岡市",
      "cityEn": "Tsuruoka",
      "prefectureId": "yamagata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/403/",
      "lat": 38.721151,
      "lng": 139.684635
    },
    {
      "id": "yamagata-402",
      "descId": "402",
      "city": "小国町",
      "cityEn": "Oguni",
      "prefectureId": "yamagata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/402/",
      "lat": 38.072713,
      "lng": 139.73128
    },
    {
      "id": "yamagata-401",
      "descId": "401",
      "city": "大蔵村",
      "cityEn": "Okura",
      "prefectureId": "yamagata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/401/",
      "lat": 38.611083,
      "lng": 140.169653
    },
    {
      "id": "yamagata-400",
      "descId": "400",
      "city": "寒河江市",
      "cityEn": "Sagae",
      "prefectureId": "yamagata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/400/",
      "lat": 38.363842,
      "lng": 140.26637
    },
    {
      "id": "yamagata-399",
      "descId": "399",
      "city": "山形市",
      "cityEn": "Yamagata",
      "prefectureId": "yamagata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/399/",
      "lat": 38.248477,
      "lng": 140.325854
    }
  ],
  "fukushima": [
    {
      "id": "fukushima-462",
      "descId": "462",
      "city": "大熊町",
      "cityEn": "Okuma",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/462/",
      "lat": 37.4099576,
      "lng": 140.983206
    },
    {
      "id": "fukushima-461",
      "descId": "461",
      "city": "小野町",
      "cityEn": "Ono",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/461/",
      "lat": 37.279216,
      "lng": 140.633912
    },
    {
      "id": "fukushima-460",
      "descId": "460",
      "city": "浅川町",
      "cityEn": "Asakawa",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/460/",
      "lat": 37.0802942,
      "lng": 140.4146001
    },
    {
      "id": "fukushima-459",
      "descId": "459",
      "city": "鮫川村",
      "cityEn": "Samegawa",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/459/",
      "lat": 37.040242,
      "lng": 140.50677
    },
    {
      "id": "fukushima-458",
      "descId": "458",
      "city": "泉崎村",
      "cityEn": "Izumizaki",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/458/",
      "lat": 37.157384,
      "lng": 140.314605
    },
    {
      "id": "fukushima-457",
      "descId": "457",
      "city": "西会津町",
      "cityEn": "Nishiaizu",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/457/",
      "lat": 37.585568,
      "lng": 139.642677
    },
    {
      "id": "fukushima-456",
      "descId": "456",
      "city": "下郷町",
      "cityEn": "Shimogo",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/456/",
      "lat": 37.203534,
      "lng": 139.916146
    },
    {
      "id": "fukushima-455",
      "descId": "455",
      "city": "天栄村",
      "cityEn": "Tenei",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/455/",
      "lat": 37.243406,
      "lng": 140.243722
    },
    {
      "id": "fukushima-454",
      "descId": "454",
      "city": "須賀川市",
      "cityEn": "Sukagawa",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/454/",
      "lat": 37.291536,
      "lng": 140.382947
    },
    {
      "id": "fukushima-376",
      "descId": "376",
      "city": "白河市",
      "cityEn": "Shirakawa",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/376/",
      "lat": 37.1296,
      "lng": 140.212974
    },
    {
      "id": "fukushima-375",
      "descId": "375",
      "city": "平田村",
      "cityEn": "Hirata",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/375/",
      "lat": 37.262128,
      "lng": 140.547538
    },
    {
      "id": "fukushima-374",
      "descId": "374",
      "city": "広野町",
      "cityEn": "Hirono",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/374/",
      "lat": 37.23297,
      "lng": 141.0018
    },
    {
      "id": "fukushima-373",
      "descId": "373",
      "city": "国見町",
      "cityEn": "Kunimi",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/373/",
      "lat": 37.872639,
      "lng": 140.546861
    },
    {
      "id": "fukushima-372",
      "descId": "372",
      "city": "湯川村",
      "cityEn": "Yugawa",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/372/",
      "lat": 37.55742,
      "lng": 139.862167
    },
    {
      "id": "fukushima-371",
      "descId": "371",
      "city": "棚倉町",
      "cityEn": "Tanagura",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/371/",
      "lat": 37.029237,
      "lng": 140.387151
    },
    {
      "id": "fukushima-370",
      "descId": "370",
      "city": "鏡石町",
      "cityEn": "Kagamiishi",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/370/",
      "lat": 37.251117,
      "lng": 140.347153
    },
    {
      "id": "fukushima-369",
      "descId": "369",
      "city": "会津坂下町",
      "cityEn": "Aizubange",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/369/",
      "lat": 37.56046,
      "lng": 139.821186
    },
    {
      "id": "fukushima-287",
      "descId": "287",
      "city": "三春町",
      "cityEn": "Miharu",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/287/",
      "lat": 37.4433,
      "lng": 140.49124
    },
    {
      "id": "fukushima-286",
      "descId": "286",
      "city": "古殿町",
      "cityEn": "Furudono",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/286/",
      "lat": 37.092891,
      "lng": 140.529308
    },
    {
      "id": "fukushima-285",
      "descId": "285",
      "city": "矢吹町",
      "cityEn": "Yabuki",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/285/",
      "lat": 37.21842,
      "lng": 140.335635
    },
    {
      "id": "fukushima-284",
      "descId": "284",
      "city": "西郷村",
      "cityEn": "Nishigo",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/284/",
      "lat": 37.1399,
      "lng": 140.15467
    },
    {
      "id": "fukushima-283",
      "descId": "283",
      "city": "会津美里町",
      "cityEn": "Aizumisato",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/283/",
      "lat": 37.455169,
      "lng": 139.840297
    },
    {
      "id": "fukushima-282",
      "descId": "282",
      "city": "猪苗代町",
      "cityEn": "Iwanashiro",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/282/",
      "lat": 37.538088,
      "lng": 140.107569
    },
    {
      "id": "fukushima-281",
      "descId": "281",
      "city": "北塩原村",
      "cityEn": "Kitashiobara",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/281/",
      "lat": 37.656148,
      "lng": 140.089446
    },
    {
      "id": "fukushima-280",
      "descId": "280",
      "city": "伊達市",
      "cityEn": "Date",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/280/",
      "lat": 37.760799,
      "lng": 140.691402
    },
    {
      "id": "fukushima-279",
      "descId": "279",
      "city": "二本松市",
      "cityEn": "Nihonmatsu",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/279/",
      "lat": 37.593347,
      "lng": 140.464001
    },
    {
      "id": "fukushima-254",
      "descId": "254",
      "city": "飯舘村",
      "cityEn": "Iitate",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/254/",
      "lat": 37.698145,
      "lng": 140.735552
    },
    {
      "id": "fukushima-253",
      "descId": "253",
      "city": "双葉町",
      "cityEn": "Futaba",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/253/",
      "lat": 37.45745,
      "lng": 141.02692
    },
    {
      "id": "fukushima-252",
      "descId": "252",
      "city": "昭和村",
      "cityEn": "Showa",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/252/",
      "lat": 37.325691,
      "lng": 139.630641
    },
    {
      "id": "fukushima-251",
      "descId": "251",
      "city": "柳津町",
      "cityEn": "Yanaizu",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/251/",
      "lat": 37.528189,
      "lng": 139.722662
    },
    {
      "id": "fukushima-250",
      "descId": "250",
      "city": "南会津町",
      "cityEn": "Minamiaizu",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/250/",
      "lat": 37.2057204,
      "lng": 139.7778739
    },
    {
      "id": "fukushima-249",
      "descId": "249",
      "city": "郡山市",
      "cityEn": "Koriyama",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/249/",
      "lat": 37.396784,
      "lng": 140.35612
    },
    {
      "id": "fukushima-248",
      "descId": "248",
      "city": "会津若松市",
      "cityEn": "Aizuwakamatsu",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/248/",
      "lat": 37.461098,
      "lng": 139.927545
    },
    {
      "id": "fukushima-247",
      "descId": "247",
      "city": "福島市",
      "cityEn": "Fukushima",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/247/",
      "lat": 37.80441,
      "lng": 140.41091
    },
    {
      "id": "fukushima-96",
      "descId": "96",
      "city": "川内村",
      "cityEn": "Kawauchi",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/96/",
      "lat": 37.329458,
      "lng": 140.82162
    },
    {
      "id": "fukushima-95",
      "descId": "95",
      "city": "田村市",
      "cityEn": "Tamura",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/95/",
      "lat": 37.344423,
      "lng": 140.674289
    },
    {
      "id": "fukushima-94",
      "descId": "94",
      "city": "川俣町",
      "cityEn": "Kawamata",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/94/",
      "lat": 37.667671,
      "lng": 140.57675
    },
    {
      "id": "fukushima-93",
      "descId": "93",
      "city": "いわき市",
      "cityEn": "Iwaki",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/93/",
      "lat": 37.1073084,
      "lng": 140.9932743
    },
    {
      "id": "fukushima-92",
      "descId": "92",
      "city": "楢葉町",
      "cityEn": "Naraha",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/92/",
      "lat": 37.2501442,
      "lng": 140.9975789
    },
    {
      "id": "fukushima-91",
      "descId": "91",
      "city": "浪江町",
      "cityEn": "Namie",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/91/",
      "lat": 37.496395,
      "lng": 141.000919
    },
    {
      "id": "fukushima-90",
      "descId": "90",
      "city": "南相馬市",
      "cityEn": "Minamisoma",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/90/",
      "lat": 37.63577,
      "lng": 140.983041
    },
    {
      "id": "fukushima-89",
      "descId": "89",
      "city": "相馬市",
      "cityEn": "Soma",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/89/",
      "lat": 37.827708,
      "lng": 140.963244
    },
    {
      "id": "fukushima-88",
      "descId": "88",
      "city": "新地町",
      "cityEn": "Shinchi",
      "prefectureId": "fukushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/88/",
      "lat": 37.878748,
      "lng": 140.925027
    }
  ],
  "ibaraki": [
    {
      "id": "ibaraki-413",
      "descId": "413",
      "city": "水戸市",
      "cityEn": "Mito",
      "prefectureId": "ibaraki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/413/",
      "lat": 36.372273,
      "lng": 140.452358
    },
    {
      "id": "ibaraki-412",
      "descId": "412",
      "city": "常陸太田市",
      "cityEn": "Hitachiota",
      "prefectureId": "ibaraki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/412/",
      "lat": 36.510672,
      "lng": 140.525632
    },
    {
      "id": "ibaraki-411",
      "descId": "411",
      "city": "つくば市",
      "cityEn": "Tsukuba",
      "prefectureId": "ibaraki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/411/",
      "lat": 36.08581,
      "lng": 140.110839
    },
    {
      "id": "ibaraki-410",
      "descId": "410",
      "city": "筑西市",
      "cityEn": "Chikusei",
      "prefectureId": "ibaraki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/410/",
      "lat": 36.322445,
      "lng": 139.994116
    },
    {
      "id": "ibaraki-409",
      "descId": "409",
      "city": "神栖市",
      "cityEn": "Kamisu",
      "prefectureId": "ibaraki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/409/",
      "lat": 35.897341,
      "lng": 140.649095
    }
  ],
  "tochigi": [
    {
      "id": "tochigi-228",
      "descId": "228",
      "city": "宇都宮市",
      "cityEn": "Utsunomiya",
      "prefectureId": "tochigi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/228/",
      "lat": 36.57228,
      "lng": 139.88722
    },
    {
      "id": "tochigi-227",
      "descId": "227",
      "city": "宇都宮市",
      "cityEn": "Utsunomiya",
      "prefectureId": "tochigi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/227/",
      "lat": 36.63422,
      "lng": 139.83102
    },
    {
      "id": "tochigi-226",
      "descId": "226",
      "city": "宇都宮市",
      "cityEn": "Utsunomiya",
      "prefectureId": "tochigi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/226/",
      "lat": 36.56077,
      "lng": 139.909489
    }
  ],
  "saitama": [
    {
      "id": "saitama-213",
      "descId": "213",
      "city": "所沢市",
      "cityEn": "Tokorozawa",
      "prefectureId": "saitama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/213/",
      "lat": 35.798734,
      "lng": 139.471991
    },
    {
      "id": "saitama-212",
      "descId": "212",
      "city": "所沢市",
      "cityEn": "Tokorozawa",
      "prefectureId": "saitama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/212/",
      "lat": 35.786887,
      "lng": 139.472881
    },
    {
      "id": "saitama-211",
      "descId": "211",
      "city": "所沢市",
      "cityEn": "Tokorozawa",
      "prefectureId": "saitama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/211/",
      "lat": 35.797482,
      "lng": 139.505528
    }
  ],
  "chiba": [
    {
      "id": "chiba-225",
      "descId": "225",
      "city": "香取市",
      "cityEn": "Katori",
      "prefectureId": "chiba",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/225/",
      "lat": 35.896204,
      "lng": 140.506419
    },
    {
      "id": "chiba-224",
      "descId": "224",
      "city": "香取市",
      "cityEn": "Katori",
      "prefectureId": "chiba",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/224/",
      "lat": 35.928206,
      "lng": 140.523401
    },
    {
      "id": "chiba-223",
      "descId": "223",
      "city": "香取市",
      "cityEn": "Katori",
      "prefectureId": "chiba",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/223/",
      "lat": 35.888376,
      "lng": 140.497568
    },
    {
      "id": "chiba-222",
      "descId": "222",
      "city": "香取市",
      "cityEn": "Katori",
      "prefectureId": "chiba",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/222/",
      "lat": 35.894417,
      "lng": 140.493902
    }
  ],
  "tokyo": [
    {
      "id": "tokyo-448",
      "descId": "448",
      "city": "ポケパーク カントー",
      "cityEn": "PokéPark KANTO",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/448/",
      "lat": 35.62637,
      "lng": 139.521513
    },
    {
      "id": "tokyo-173",
      "descId": "173",
      "city": "台東区上野",
      "cityEn": "Ueno",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/173/",
      "lat": 35.717715,
      "lng": 139.775397
    },
    {
      "id": "tokyo-172",
      "descId": "172",
      "city": "台東区上野",
      "cityEn": "Ueno",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/172/",
      "lat": 35.71681,
      "lng": 139.776399
    },
    {
      "id": "tokyo-156",
      "descId": "156",
      "city": "小笠原村",
      "cityEn": "Ogasawara",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/156/",
      "lat": 27.09448,
      "lng": 142.19235
    },
    {
      "id": "tokyo-155",
      "descId": "155",
      "city": "小笠原村",
      "cityEn": "Ogasawara",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/155/",
      "lat": 27.094596,
      "lng": 142.192781
    },
    {
      "id": "tokyo-154",
      "descId": "154",
      "city": "小笠原村",
      "cityEn": "Ogasawara",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/154/",
      "lat": 27.094708,
      "lng": 142.193279
    },
    {
      "id": "tokyo-153",
      "descId": "153",
      "city": "小笠原村",
      "cityEn": "Ogasawara",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/153/",
      "lat": 27.094863,
      "lng": 142.194033
    },
    {
      "id": "tokyo-103",
      "descId": "103",
      "city": "町田市",
      "cityEn": "Machida",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/103/",
      "lat": 35.546713,
      "lng": 139.45398
    },
    {
      "id": "tokyo-102",
      "descId": "102",
      "city": "町田市",
      "cityEn": "Machida",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/102/",
      "lat": 35.545645,
      "lng": 139.45488
    },
    {
      "id": "tokyo-101",
      "descId": "101",
      "city": "町田市",
      "cityEn": "Machida",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/101/",
      "lat": 35.546111,
      "lng": 139.45436
    },
    {
      "id": "tokyo-100",
      "descId": "100",
      "city": "町田市",
      "cityEn": "Machida",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/100/",
      "lat": 35.545302,
      "lng": 139.45501
    },
    {
      "id": "tokyo-99",
      "descId": "99",
      "city": "町田市",
      "cityEn": "Machida",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/99/",
      "lat": 35.548171,
      "lng": 139.4513
    },
    {
      "id": "tokyo-98",
      "descId": "98",
      "city": "町田市",
      "cityEn": "Machida",
      "prefectureId": "tokyo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/98/",
      "lat": 35.548108,
      "lng": 139.45034
    }
  ],
  "kanagawa": [
    {
      "id": "kanagawa-314",
      "descId": "314",
      "city": "横浜市",
      "cityEn": "Yokohama",
      "prefectureId": "kanagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/314/",
      "lat": 35.453319,
      "lng": 139.631688
    },
    {
      "id": "kanagawa-313",
      "descId": "313",
      "city": "横浜市",
      "cityEn": "Yokohama",
      "prefectureId": "kanagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/313/",
      "lat": 35.458698,
      "lng": 139.638331
    },
    {
      "id": "kanagawa-312",
      "descId": "312",
      "city": "横浜市",
      "cityEn": "Yokohama",
      "prefectureId": "kanagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/312/",
      "lat": 35.443707,
      "lng": 139.650904
    },
    {
      "id": "kanagawa-311",
      "descId": "311",
      "city": "横浜市",
      "cityEn": "Yokohama",
      "prefectureId": "kanagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/311/",
      "lat": 35.451037,
      "lng": 139.644154
    },
    {
      "id": "kanagawa-23",
      "descId": "23",
      "city": "横浜市",
      "cityEn": "Yokohama",
      "prefectureId": "kanagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/23/",
      "lat": 35.451167,
      "lng": 139.631501
    }
  ],
  "niigata": [
    {
      "id": "niigata-147",
      "descId": "147",
      "city": "小千谷市",
      "cityEn": "Ojiya",
      "prefectureId": "niigata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/147/",
      "lat": 37.314301,
      "lng": 138.7835
    },
    {
      "id": "niigata-146",
      "descId": "146",
      "city": "小千谷市",
      "cityEn": "Ojiya",
      "prefectureId": "niigata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/146/",
      "lat": 37.311028,
      "lng": 138.795653
    },
    {
      "id": "niigata-145",
      "descId": "145",
      "city": "小千谷市",
      "cityEn": "Ojiya",
      "prefectureId": "niigata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/145/",
      "lat": 37.309883,
      "lng": 138.812939
    },
    {
      "id": "niigata-144",
      "descId": "144",
      "city": "小千谷市",
      "cityEn": "Ojiya",
      "prefectureId": "niigata",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/144/",
      "lat": 37.314216,
      "lng": 138.794792
    }
  ],
  "toyama": [
    {
      "id": "toyama-277",
      "descId": "277",
      "city": "富山市",
      "cityEn": "Toyama",
      "prefectureId": "toyama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/277/",
      "lat": 36.692325,
      "lng": 137.210281
    },
    {
      "id": "toyama-276",
      "descId": "276",
      "city": "富山市",
      "cityEn": "Toyama",
      "prefectureId": "toyama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/276/",
      "lat": 36.70987,
      "lng": 137.213161
    },
    {
      "id": "toyama-275",
      "descId": "275",
      "city": "富山市",
      "cityEn": "Toyama",
      "prefectureId": "toyama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/275/",
      "lat": 36.715615,
      "lng": 137.164366
    }
  ],
  "ishikawa": [
    {
      "id": "ishikawa-475",
      "descId": "475",
      "city": "輪島市・のと里山空港",
      "cityEn": "Wajima",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/475/",
      "lat": 37.295752,
      "lng": 136.957244
    },
    {
      "id": "ishikawa-473",
      "descId": "473",
      "city": "能登町",
      "cityEn": "Noto",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/473/",
      "lat": 37.333975,
      "lng": 137.138718
    },
    {
      "id": "ishikawa-472",
      "descId": "472",
      "city": "穴水町",
      "cityEn": "Anamizu",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/472/",
      "lat": 37.228298,
      "lng": 136.905007
    },
    {
      "id": "ishikawa-471",
      "descId": "471",
      "city": "志賀町",
      "cityEn": "Shika",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/471/",
      "lat": 37.139152,
      "lng": 136.724847
    },
    {
      "id": "ishikawa-470",
      "descId": "470",
      "city": "珠洲市",
      "cityEn": "Suzu",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/470/",
      "lat": 37.39454,
      "lng": 137.240367
    },
    {
      "id": "ishikawa-469",
      "descId": "469",
      "city": "輪島市",
      "cityEn": "Wajima",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/469/",
      "lat": 37.388972,
      "lng": 136.90625
    },
    {
      "id": "ishikawa-468",
      "descId": "468",
      "city": "七尾市",
      "cityEn": "Nanao",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/468/",
      "lat": 37.087801,
      "lng": 136.923564
    },
    {
      "id": "ishikawa-301",
      "descId": "301",
      "city": "金沢市",
      "cityEn": "Kanazawa",
      "prefectureId": "ishikawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/301/",
      "lat": 36.559162,
      "lng": 136.661926
    }
  ],
  "fukui": [
    {
      "id": "fukui-421",
      "descId": "421",
      "city": "越前町",
      "cityEn": "Echizen-cho",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/421/",
      "lat": 35.93468,
      "lng": 136.05872
    },
    {
      "id": "fukui-420",
      "descId": "420",
      "city": "若狭町",
      "cityEn": "Wakasa",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/420/",
      "lat": 35.461441,
      "lng": 135.860204
    },
    {
      "id": "fukui-419",
      "descId": "419",
      "city": "鯖江市",
      "cityEn": "Sabae",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/419/",
      "lat": 35.950098,
      "lng": 136.181116
    },
    {
      "id": "fukui-418",
      "descId": "418",
      "city": "おおい町",
      "cityEn": "Ohi",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/418/",
      "lat": 35.48179,
      "lng": 135.62838
    },
    {
      "id": "fukui-417",
      "descId": "417",
      "city": "福井市",
      "cityEn": "Fukui",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/417/",
      "lat": 36.061483,
      "lng": 136.223635
    },
    {
      "id": "fukui-416",
      "descId": "416",
      "city": "坂井市",
      "cityEn": "Sakai",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/416/",
      "lat": 36.161806,
      "lng": 136.333313
    },
    {
      "id": "fukui-368",
      "descId": "368",
      "city": "池田町",
      "cityEn": "Ikeda",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/368/",
      "lat": 35.890505,
      "lng": 136.339213
    },
    {
      "id": "fukui-367",
      "descId": "367",
      "city": "小浜市",
      "cityEn": "Obama",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/367/",
      "lat": 35.494981,
      "lng": 135.741761
    },
    {
      "id": "fukui-366",
      "descId": "366",
      "city": "南越前町",
      "cityEn": "Minami Echizen",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/366/",
      "lat": 35.831454,
      "lng": 136.201365
    },
    {
      "id": "fukui-365",
      "descId": "365",
      "city": "敦賀市",
      "cityEn": "Tsuruga",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/365/",
      "lat": 35.661865,
      "lng": 136.074281
    },
    {
      "id": "fukui-364",
      "descId": "364",
      "city": "大野市",
      "cityEn": "Ono",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/364/",
      "lat": 35.9845016,
      "lng": 136.4859314
    },
    {
      "id": "fukui-341",
      "descId": "341",
      "city": "美浜町",
      "cityEn": "Mihama",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/341/",
      "lat": 35.604507,
      "lng": 135.936876
    },
    {
      "id": "fukui-340",
      "descId": "340",
      "city": "高浜町",
      "cityEn": "Takahama",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/340/",
      "lat": 35.492951,
      "lng": 135.54556
    },
    {
      "id": "fukui-339",
      "descId": "339",
      "city": "永平寺町",
      "cityEn": "Eiheiji-cho",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/339/",
      "lat": 36.079891,
      "lng": 136.399312
    },
    {
      "id": "fukui-338",
      "descId": "338",
      "city": "越前市",
      "cityEn": "Echizen-shi",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/338/",
      "lat": 35.895286,
      "lng": 136.198727
    },
    {
      "id": "fukui-337",
      "descId": "337",
      "city": "あわら市",
      "cityEn": "Awara",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/337/",
      "lat": 36.215613,
      "lng": 136.234226
    },
    {
      "id": "fukui-336",
      "descId": "336",
      "city": "勝山市",
      "cityEn": "Katsuyama",
      "prefectureId": "fukui",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/336/",
      "lat": 36.056787,
      "lng": 136.492007
    }
  ],
  "nagano": [
    {
      "id": "nagano-486",
      "descId": "486",
      "city": "山ノ内町",
      "cityEn": "Yamanouchi",
      "prefectureId": "nagano",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/486/",
      "lat": 36.74156,
      "lng": 138.41505
    },
    {
      "id": "nagano-485",
      "descId": "485",
      "city": "木祖村",
      "cityEn": "Kiso",
      "prefectureId": "nagano",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/485/",
      "lat": 35.935271,
      "lng": 137.784559
    },
    {
      "id": "nagano-484",
      "descId": "484",
      "city": "南牧村",
      "cityEn": "Minamimaki",
      "prefectureId": "nagano",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/484/",
      "lat": 35.955351,
      "lng": 138.474215
    },
    {
      "id": "nagano-483",
      "descId": "483",
      "city": "大町市",
      "cityEn": "Omachi",
      "prefectureId": "nagano",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/483/",
      "lat": 36.506032,
      "lng": 137.859702
    },
    {
      "id": "nagano-482",
      "descId": "482",
      "city": "伊那市",
      "cityEn": "Ina",
      "prefectureId": "nagano",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/482/",
      "lat": 35.882479,
      "lng": 137.919057
    },
    {
      "id": "nagano-481",
      "descId": "481",
      "city": "岡谷市",
      "cityEn": "Okaya",
      "prefectureId": "nagano",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/481/",
      "lat": 36.06648,
      "lng": 138.0511
    }
  ],
  "gifu": [
    {
      "id": "gifu-363",
      "descId": "363",
      "city": "高山市",
      "cityEn": "Takayama",
      "prefectureId": "gifu",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/363/",
      "lat": 36.144911,
      "lng": 137.257235
    },
    {
      "id": "gifu-362",
      "descId": "362",
      "city": "関ケ原町",
      "cityEn": "Sekigahara",
      "prefectureId": "gifu",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/362/",
      "lat": 35.36402,
      "lng": 136.46842
    },
    {
      "id": "gifu-361",
      "descId": "361",
      "city": "関市",
      "cityEn": "Seki",
      "prefectureId": "gifu",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/361/",
      "lat": 35.490472,
      "lng": 136.91225
    },
    {
      "id": "gifu-360",
      "descId": "360",
      "city": "下呂市",
      "cityEn": "Gero",
      "prefectureId": "gifu",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/360/",
      "lat": 35.807771,
      "lng": 137.242963
    },
    {
      "id": "gifu-359",
      "descId": "359",
      "city": "各務原市",
      "cityEn": "Kakamigahara",
      "prefectureId": "gifu",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/359/",
      "lat": 35.37067,
      "lng": 136.807773
    }
  ],
  "shizuoka": [
    {
      "id": "shizuoka-351",
      "descId": "351",
      "city": "伊豆市",
      "cityEn": "Izu",
      "prefectureId": "shizuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/351/",
      "lat": 34.970285,
      "lng": 138.92774
    },
    {
      "id": "shizuoka-350",
      "descId": "350",
      "city": "富士市",
      "cityEn": "Fuji",
      "prefectureId": "shizuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/350/",
      "lat": 35.161532,
      "lng": 138.617705
    },
    {
      "id": "shizuoka-349",
      "descId": "349",
      "city": "沼津市",
      "cityEn": "Numazu",
      "prefectureId": "shizuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/349/",
      "lat": 35.081579,
      "lng": 138.854731
    },
    {
      "id": "shizuoka-348",
      "descId": "348",
      "city": "浜松市",
      "cityEn": "Hamamatsu",
      "prefectureId": "shizuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/348/",
      "lat": 34.704017,
      "lng": 137.732587
    },
    {
      "id": "shizuoka-347",
      "descId": "347",
      "city": "静岡市",
      "cityEn": "Shizuoka",
      "prefectureId": "shizuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/347/",
      "lat": 34.977499,
      "lng": 138.382564
    }
  ],
  "aichi": [
    {
      "id": "aichi-408",
      "descId": "408",
      "city": "西尾市",
      "cityEn": "Nishio",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/408/",
      "lat": 34.867221,
      "lng": 137.048298
    },
    {
      "id": "aichi-407",
      "descId": "407",
      "city": "刈谷市",
      "cityEn": "Kariya",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/407/",
      "lat": 35.04095,
      "lng": 137.0481
    },
    {
      "id": "aichi-406",
      "descId": "406",
      "city": "常滑市",
      "cityEn": "Tokoname",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/406/",
      "lat": 34.88566,
      "lng": 136.8231592
    },
    {
      "id": "aichi-405",
      "descId": "405",
      "city": "瀬戸市",
      "cityEn": "Seto",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/405/",
      "lat": 35.2257073,
      "lng": 137.1008385
    },
    {
      "id": "aichi-404",
      "descId": "404",
      "city": "名古屋市",
      "cityEn": "Nagoya",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/404/",
      "lat": 35.1831277,
      "lng": 136.9045981
    },
    {
      "id": "aichi-274",
      "descId": "274",
      "city": "豊橋市",
      "cityEn": "Toyohashi",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/274/",
      "lat": 34.72096,
      "lng": 137.429448
    },
    {
      "id": "aichi-273",
      "descId": "273",
      "city": "豊橋市",
      "cityEn": "Toyohashi",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/273/",
      "lat": 34.695901,
      "lng": 137.413953
    },
    {
      "id": "aichi-272",
      "descId": "272",
      "city": "豊橋市",
      "cityEn": "Toyohashi",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/272/",
      "lat": 34.762599,
      "lng": 137.382958
    },
    {
      "id": "aichi-271",
      "descId": "271",
      "city": "豊橋市",
      "cityEn": "Toyohashi",
      "prefectureId": "aichi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/271/",
      "lat": 34.768863,
      "lng": 137.393843
    }
  ],
  "mie": [
    {
      "id": "mie-415",
      "descId": "415",
      "city": "鈴鹿市",
      "cityEn": "Suzuka",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/415/",
      "lat": 34.852227,
      "lng": 136.538663
    },
    {
      "id": "mie-414",
      "descId": "414",
      "city": "鳥羽市",
      "cityEn": "Toba",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/414/",
      "lat": 34.490787,
      "lng": 136.844965
    },
    {
      "id": "mie-389",
      "descId": "389",
      "city": "御浜町",
      "cityEn": "Mihama",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/389/",
      "lat": 33.80391,
      "lng": 136.04345
    },
    {
      "id": "mie-388",
      "descId": "388",
      "city": "紀北町",
      "cityEn": "Kihoku",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/388/",
      "lat": 34.216869,
      "lng": 136.346376
    },
    {
      "id": "mie-387",
      "descId": "387",
      "city": "大紀町",
      "cityEn": "Taiki",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/387/",
      "lat": 34.297193,
      "lng": 136.399061
    },
    {
      "id": "mie-386",
      "descId": "386",
      "city": "菰野町",
      "cityEn": "Komono",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/386/",
      "lat": 35.019585,
      "lng": 136.506542
    },
    {
      "id": "mie-385",
      "descId": "385",
      "city": "いなべ市",
      "cityEn": "Inabe",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/385/",
      "lat": 35.15788,
      "lng": 136.51618
    },
    {
      "id": "mie-384",
      "descId": "384",
      "city": "尾鷲市",
      "cityEn": "Owase",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/384/",
      "lat": 34.06078,
      "lng": 136.216025
    },
    {
      "id": "mie-383",
      "descId": "383",
      "city": "桑名市",
      "cityEn": "Kuwana",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/383/",
      "lat": 35.08304,
      "lng": 136.703006
    },
    {
      "id": "mie-335",
      "descId": "335",
      "city": "南伊勢町",
      "cityEn": "Minamiise",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/335/",
      "lat": 34.268997,
      "lng": 136.54891
    },
    {
      "id": "mie-334",
      "descId": "334",
      "city": "玉城町",
      "cityEn": "Tamashiro",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/334/",
      "lat": 34.4678411,
      "lng": 136.5876056
    },
    {
      "id": "mie-333",
      "descId": "333",
      "city": "松阪市",
      "cityEn": "Matsusaka",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/333/",
      "lat": 34.578655,
      "lng": 136.519839
    },
    {
      "id": "mie-332",
      "descId": "332",
      "city": "多気町",
      "cityEn": "Taki",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/332/",
      "lat": 34.466166,
      "lng": 136.5537339
    },
    {
      "id": "mie-331",
      "descId": "331",
      "city": "川越町",
      "cityEn": "Kawagoe",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/331/",
      "lat": 35.01731,
      "lng": 136.659834
    },
    {
      "id": "mie-330",
      "descId": "330",
      "city": "鈴鹿市",
      "cityEn": "Suzuka",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/330/",
      "lat": 34.823065,
      "lng": 136.584609
    },
    {
      "id": "mie-310",
      "descId": "310",
      "city": "東員町",
      "cityEn": "Toin",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/310/",
      "lat": 35.073792,
      "lng": 136.581108
    },
    {
      "id": "mie-309",
      "descId": "309",
      "city": "木曽岬町",
      "cityEn": "Kisosaki",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/309/",
      "lat": 35.0755751,
      "lng": 136.7318048
    },
    {
      "id": "mie-308",
      "descId": "308",
      "city": "名張市",
      "cityEn": "Nabari",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/308/",
      "lat": 34.626212,
      "lng": 136.088911
    },
    {
      "id": "mie-297",
      "descId": "297",
      "city": "紀宝町",
      "cityEn": "Kiho",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/297/",
      "lat": 33.769742,
      "lng": 136.028632
    },
    {
      "id": "mie-296",
      "descId": "296",
      "city": "度会町",
      "cityEn": "Watarai",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/296/",
      "lat": 34.4320615,
      "lng": 136.6313249
    },
    {
      "id": "mie-295",
      "descId": "295",
      "city": "大台町",
      "cityEn": "Odai",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/295/",
      "lat": 34.356007,
      "lng": 136.34766
    },
    {
      "id": "mie-294",
      "descId": "294",
      "city": "明和町",
      "cityEn": "Meiwa",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/294/",
      "lat": 34.5399661,
      "lng": 136.6184925
    },
    {
      "id": "mie-293",
      "descId": "293",
      "city": "朝日町",
      "cityEn": "Asahi",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/293/",
      "lat": 35.037263,
      "lng": 136.658857
    },
    {
      "id": "mie-292",
      "descId": "292",
      "city": "亀山市",
      "cityEn": "Kameyama",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/292/",
      "lat": 34.8594415,
      "lng": 136.4474608
    },
    {
      "id": "mie-246",
      "descId": "246",
      "city": "伊賀市",
      "cityEn": "Iga",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/246/",
      "lat": 34.767543,
      "lng": 136.130081
    },
    {
      "id": "mie-245",
      "descId": "245",
      "city": "志摩市",
      "cityEn": "Shima",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/245/",
      "lat": 34.275988,
      "lng": 136.898317
    },
    {
      "id": "mie-244",
      "descId": "244",
      "city": "熊野市",
      "cityEn": "Kumano",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/244/",
      "lat": 33.891753,
      "lng": 136.116125
    },
    {
      "id": "mie-243",
      "descId": "243",
      "city": "鳥羽市",
      "cityEn": "Toba",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/243/",
      "lat": 34.48691,
      "lng": 136.844825
    },
    {
      "id": "mie-242",
      "descId": "242",
      "city": "伊勢市",
      "cityEn": "Ise",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/242/",
      "lat": 34.487787,
      "lng": 136.707097
    },
    {
      "id": "mie-241",
      "descId": "241",
      "city": "四日市市",
      "cityEn": "Yokkaichi",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/241/",
      "lat": 34.952407,
      "lng": 136.611964
    },
    {
      "id": "mie-240",
      "descId": "240",
      "city": "津市",
      "cityEn": "Tsu",
      "prefectureId": "mie",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/240/",
      "lat": 34.718493,
      "lng": 136.5108
    }
  ],
  "shiga": [
    {
      "id": "shiga-239",
      "descId": "239",
      "city": "甲賀市",
      "cityEn": "Koka",
      "prefectureId": "shiga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/239/",
      "lat": 34.900437,
      "lng": 136.229399
    },
    {
      "id": "shiga-238",
      "descId": "238",
      "city": "甲賀市",
      "cityEn": "Koka",
      "prefectureId": "shiga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/238/",
      "lat": 34.960528,
      "lng": 136.165168
    },
    {
      "id": "shiga-237",
      "descId": "237",
      "city": "甲賀市",
      "cityEn": "Koka",
      "prefectureId": "shiga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/237/",
      "lat": 34.919591,
      "lng": 136.170196
    },
    {
      "id": "shiga-105",
      "descId": "105",
      "city": "大津市",
      "cityEn": "Otsu",
      "prefectureId": "shiga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/105/",
      "lat": 34.9981,
      "lng": 135.8946
    },
    {
      "id": "shiga-104",
      "descId": "104",
      "city": "大津市",
      "cityEn": "Otsu",
      "prefectureId": "shiga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/104/",
      "lat": 35.0102,
      "lng": 135.8699
    }
  ],
  "kyoto": [
    {
      "id": "kyoto-382",
      "descId": "382",
      "city": "ニンテンドーミュージアム",
      "cityEn": "Uji",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/382/",
      "lat": 34.892561,
      "lng": 135.784525
    },
    {
      "id": "kyoto-353",
      "descId": "353",
      "city": "宇治市",
      "cityEn": "Uji",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/353/",
      "lat": 34.895547,
      "lng": 135.805962
    },
    {
      "id": "kyoto-352",
      "descId": "352",
      "city": "宇治市",
      "cityEn": "Uji",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/352/",
      "lat": 34.890627,
      "lng": 135.809787
    },
    {
      "id": "kyoto-163",
      "descId": "163",
      "city": "京都市",
      "cityEn": "Kyoto",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/163/",
      "lat": 34.987804,
      "lng": 135.743538
    },
    {
      "id": "kyoto-162",
      "descId": "162",
      "city": "京都市",
      "cityEn": "Kyoto",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/162/",
      "lat": 35.014858,
      "lng": 135.782013
    },
    {
      "id": "kyoto-161",
      "descId": "161",
      "city": "京都市",
      "cityEn": "Kyoto",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/161/",
      "lat": 34.994784,
      "lng": 135.714323
    },
    {
      "id": "kyoto-160",
      "descId": "160",
      "city": "京都市",
      "cityEn": "Kyoto",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/160/",
      "lat": 35.00337,
      "lng": 135.780573
    },
    {
      "id": "kyoto-159",
      "descId": "159",
      "city": "京都市",
      "cityEn": "Kyoto",
      "prefectureId": "kyoto",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/159/",
      "lat": 35.011863,
      "lng": 135.678745
    }
  ],
  "osaka": [
    {
      "id": "osaka-210",
      "descId": "210",
      "city": "東大阪市",
      "cityEn": "Higashiosaka",
      "prefectureId": "osaka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/210/",
      "lat": 34.669486,
      "lng": 135.630586
    },
    {
      "id": "osaka-209",
      "descId": "209",
      "city": "東大阪市",
      "cityEn": "Higashiosaka",
      "prefectureId": "osaka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/209/",
      "lat": 34.667678,
      "lng": 135.626309
    },
    {
      "id": "osaka-208",
      "descId": "208",
      "city": "東大阪市",
      "cityEn": "Higashiosaka",
      "prefectureId": "osaka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/208/",
      "lat": 34.680678,
      "lng": 135.650788
    },
    {
      "id": "osaka-207",
      "descId": "207",
      "city": "東大阪市",
      "cityEn": "Higashiosaka",
      "prefectureId": "osaka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/207/",
      "lat": 34.66771,
      "lng": 135.63989
    },
    {
      "id": "osaka-206",
      "descId": "206",
      "city": "東大阪市",
      "cityEn": "Higashiosaka",
      "prefectureId": "osaka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/206/",
      "lat": 34.679788,
      "lng": 135.601221
    }
  ],
  "hyogo": [
    {
      "id": "hyogo-205",
      "descId": "205",
      "city": "淡路市",
      "cityEn": "Awaji",
      "prefectureId": "hyogo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/205/",
      "lat": 34.482151,
      "lng": 134.873103
    },
    {
      "id": "hyogo-204",
      "descId": "204",
      "city": "淡路市",
      "cityEn": "Awaji",
      "prefectureId": "hyogo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/204/",
      "lat": 34.550436,
      "lng": 134.938094
    },
    {
      "id": "hyogo-203",
      "descId": "203",
      "city": "淡路市",
      "cityEn": "Awaji",
      "prefectureId": "hyogo",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/203/",
      "lat": 34.601828,
      "lng": 135.009441
    }
  ],
  "nara": [
    {
      "id": "nara-152",
      "descId": "152",
      "city": "斑鳩町",
      "cityEn": "Ikaruga",
      "prefectureId": "nara",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/152/",
      "lat": 34.60983,
      "lng": 135.73529
    },
    {
      "id": "nara-151",
      "descId": "151",
      "city": "斑鳩町",
      "cityEn": "Ikaruga",
      "prefectureId": "nara",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/151/",
      "lat": 34.60826,
      "lng": 135.73755
    },
    {
      "id": "nara-150",
      "descId": "150",
      "city": "斑鳩町",
      "cityEn": "Ikaruga",
      "prefectureId": "nara",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/150/",
      "lat": 34.60827,
      "lng": 135.73769
    },
    {
      "id": "nara-149",
      "descId": "149",
      "city": "斑鳩町",
      "cityEn": "Ikaruga",
      "prefectureId": "nara",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/149/",
      "lat": 34.60474,
      "lng": 135.7376
    },
    {
      "id": "nara-148",
      "descId": "148",
      "city": "斑鳩町",
      "cityEn": "Ikaruga",
      "prefectureId": "nara",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/148/",
      "lat": 34.60189,
      "lng": 135.73917
    }
  ],
  "wakayama": [
    {
      "id": "wakayama-346",
      "descId": "346",
      "city": "那智勝浦町",
      "cityEn": "Nachikatsuura",
      "prefectureId": "wakayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/346/",
      "lat": 33.668973,
      "lng": 135.902917
    },
    {
      "id": "wakayama-345",
      "descId": "345",
      "city": "串本町",
      "cityEn": "Kushimoto",
      "prefectureId": "wakayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/345/",
      "lat": 33.517997,
      "lng": 135.823074
    },
    {
      "id": "wakayama-344",
      "descId": "344",
      "city": "白浜町",
      "cityEn": "Shirahama",
      "prefectureId": "wakayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/344/",
      "lat": 33.675779,
      "lng": 135.387056
    },
    {
      "id": "wakayama-343",
      "descId": "343",
      "city": "高野町",
      "cityEn": "Koya",
      "prefectureId": "wakayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/343/",
      "lat": 34.212091,
      "lng": 135.583052
    },
    {
      "id": "wakayama-342",
      "descId": "342",
      "city": "和歌山市",
      "cityEn": "Wakayama",
      "prefectureId": "wakayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/342/",
      "lat": 34.2300173,
      "lng": 135.171405
    }
  ],
  "tottori": [
    {
      "id": "tottori-300",
      "descId": "300",
      "city": "鳥取市",
      "cityEn": "Tottori",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/300/",
      "lat": 35.53395,
      "lng": 134.224478
    },
    {
      "id": "tottori-110",
      "descId": "110",
      "city": "江府町",
      "cityEn": "Kofu",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/110/",
      "lat": 35.295841,
      "lng": 133.474089
    },
    {
      "id": "tottori-109",
      "descId": "109",
      "city": "日吉津村",
      "cityEn": "Hiezu",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/109/",
      "lat": 35.441126,
      "lng": 133.379578
    },
    {
      "id": "tottori-108",
      "descId": "108",
      "city": "北栄町",
      "cityEn": "Hokuei",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/108/",
      "lat": 35.49924,
      "lng": 133.81794
    },
    {
      "id": "tottori-107",
      "descId": "107",
      "city": "八頭町",
      "cityEn": "Yazu",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/107/",
      "lat": 35.366456,
      "lng": 134.339426
    },
    {
      "id": "tottori-106",
      "descId": "106",
      "city": "智頭町",
      "cityEn": "Chizu",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/106/",
      "lat": 35.265428,
      "lng": 134.226103
    },
    {
      "id": "tottori-87",
      "descId": "87",
      "city": "日野町",
      "cityEn": "Hino",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/87/",
      "lat": 35.24192,
      "lng": 133.441049
    },
    {
      "id": "tottori-86",
      "descId": "86",
      "city": "日南町",
      "cityEn": "Nichinan",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/86/",
      "lat": 35.170524,
      "lng": 133.31094
    },
    {
      "id": "tottori-85",
      "descId": "85",
      "city": "伯耆町",
      "cityEn": "Houki",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/85/",
      "lat": 35.383395,
      "lng": 133.458512
    },
    {
      "id": "tottori-84",
      "descId": "84",
      "city": "南部町",
      "cityEn": "Nanbu",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/84/",
      "lat": 35.347474,
      "lng": 133.423398
    },
    {
      "id": "tottori-83",
      "descId": "83",
      "city": "大山町",
      "cityEn": "Daisen",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/83/",
      "lat": 35.504584,
      "lng": 133.502093
    },
    {
      "id": "tottori-82",
      "descId": "82",
      "city": "琴浦町",
      "cityEn": "Kotoura",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/82/",
      "lat": 35.506942,
      "lng": 133.661612
    },
    {
      "id": "tottori-81",
      "descId": "81",
      "city": "湯梨浜町",
      "cityEn": "Yurihama",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/81/",
      "lat": 35.478166,
      "lng": 133.88401
    },
    {
      "id": "tottori-80",
      "descId": "80",
      "city": "三朝町",
      "cityEn": "Misasa",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/80/",
      "lat": 35.409324,
      "lng": 133.894397
    },
    {
      "id": "tottori-79",
      "descId": "79",
      "city": "若桜町",
      "cityEn": "Wakasa",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/79/",
      "lat": 35.343951,
      "lng": 134.400345
    },
    {
      "id": "tottori-78",
      "descId": "78",
      "city": "岩美町",
      "cityEn": "Iwami",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/78/",
      "lat": 35.590938,
      "lng": 134.321556
    },
    {
      "id": "tottori-77",
      "descId": "77",
      "city": "境港市",
      "cityEn": "Sakaiminato",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/77/",
      "lat": 35.521481,
      "lng": 133.258356
    },
    {
      "id": "tottori-76",
      "descId": "76",
      "city": "倉吉市",
      "cityEn": "Kurayoshi",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/76/",
      "lat": 35.454272,
      "lng": 133.850116
    },
    {
      "id": "tottori-75",
      "descId": "75",
      "city": "米子市",
      "cityEn": "Yonago",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/75/",
      "lat": 35.456258,
      "lng": 133.361525
    },
    {
      "id": "tottori-74",
      "descId": "74",
      "city": "鳥取市",
      "cityEn": "Tottori",
      "prefectureId": "tottori",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/74/",
      "lat": 35.539668,
      "lng": 134.237266
    }
  ],
  "shimane": [
    {
      "id": "shimane-381",
      "descId": "381",
      "city": "隠岐の島町",
      "cityEn": "Okinoshima",
      "prefectureId": "shimane",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/381/",
      "lat": 36.17725248,
      "lng": 133.3302467
    },
    {
      "id": "shimane-380",
      "descId": "380",
      "city": "安来市",
      "cityEn": "Yasugi",
      "prefectureId": "shimane",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/380/",
      "lat": 35.428407,
      "lng": 133.259012
    },
    {
      "id": "shimane-379",
      "descId": "379",
      "city": "大田市",
      "cityEn": "Oda",
      "prefectureId": "shimane",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/379/",
      "lat": 35.145782,
      "lng": 132.413128
    },
    {
      "id": "shimane-378",
      "descId": "378",
      "city": "出雲市",
      "cityEn": "Izumo",
      "prefectureId": "shimane",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/378/",
      "lat": 35.4330088,
      "lng": 132.629353
    },
    {
      "id": "shimane-377",
      "descId": "377",
      "city": "浜田市",
      "cityEn": "Hamada",
      "prefectureId": "shimane",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/377/",
      "lat": 34.88924,
      "lng": 132.07129
    }
  ],
  "okayama": [
    {
      "id": "okayama-197",
      "descId": "197",
      "city": "倉敷市",
      "cityEn": "Kurashiki",
      "prefectureId": "okayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/197/",
      "lat": 34.59829,
      "lng": 133.77029
    },
    {
      "id": "okayama-196",
      "descId": "196",
      "city": "倉敷市",
      "cityEn": "Kurashiki",
      "prefectureId": "okayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/196/",
      "lat": 34.59274,
      "lng": 133.77046
    },
    {
      "id": "okayama-195",
      "descId": "195",
      "city": "倉敷市",
      "cityEn": "Kurashiki",
      "prefectureId": "okayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/195/",
      "lat": 34.59556,
      "lng": 133.76888
    },
    {
      "id": "okayama-194",
      "descId": "194",
      "city": "倉敷市",
      "cityEn": "Kurashiki",
      "prefectureId": "okayama",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/194/",
      "lat": 34.43427,
      "lng": 133.81388
    }
  ],
  "yamaguchi": [
    {
      "id": "yamaguchi-291",
      "descId": "291",
      "city": "下関市",
      "cityEn": "Shimonoseki",
      "prefectureId": "yamaguchi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/291/",
      "lat": 33.935457,
      "lng": 130.929705
    },
    {
      "id": "yamaguchi-290",
      "descId": "290",
      "city": "下関市",
      "cityEn": "Shimonoseki",
      "prefectureId": "yamaguchi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/290/",
      "lat": 33.934094,
      "lng": 130.930909
    },
    {
      "id": "yamaguchi-289",
      "descId": "289",
      "city": "下関市",
      "cityEn": "Shimonoseki",
      "prefectureId": "yamaguchi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/289/",
      "lat": 33.954627,
      "lng": 130.9416769
    },
    {
      "id": "yamaguchi-288",
      "descId": "288",
      "city": "下関市",
      "cityEn": "Shimonoseki",
      "prefectureId": "yamaguchi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/288/",
      "lat": 33.958211,
      "lng": 130.948691
    }
  ],
  "tokushima": [
    {
      "id": "tokushima-329",
      "descId": "329",
      "city": "鳴門市",
      "cityEn": "Naruto",
      "prefectureId": "tokushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/329/",
      "lat": 34.168084,
      "lng": 134.616371
    },
    {
      "id": "tokushima-328",
      "descId": "328",
      "city": "鳴門市",
      "cityEn": "Naruto",
      "prefectureId": "tokushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/328/",
      "lat": 34.181955,
      "lng": 134.601709
    },
    {
      "id": "tokushima-327",
      "descId": "327",
      "city": "鳴門市",
      "cityEn": "Naruto",
      "prefectureId": "tokushima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/327/",
      "lat": 34.224106,
      "lng": 134.636196
    }
  ],
  "kagawa": [
    {
      "id": "kagawa-298",
      "descId": "298",
      "city": "綾川町",
      "cityEn": "Ayagawa",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/298/",
      "lat": 34.247395,
      "lng": 133.9327735
    },
    {
      "id": "kagawa-97",
      "descId": "97",
      "city": "宇多津町",
      "cityEn": "Utazu",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/97/",
      "lat": 34.3134259,
      "lng": 133.8075257
    },
    {
      "id": "kagawa-43",
      "descId": "43",
      "city": "まんのう町",
      "cityEn": "Manno",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/43/",
      "lat": 34.173339,
      "lng": 133.871387
    },
    {
      "id": "kagawa-42",
      "descId": "42",
      "city": "多度津町",
      "cityEn": "Tadotsu",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/42/",
      "lat": 34.272282,
      "lng": 133.757247
    },
    {
      "id": "kagawa-41",
      "descId": "41",
      "city": "琴平町",
      "cityEn": "Kotohira",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/41/",
      "lat": 34.187735,
      "lng": 133.819896
    },
    {
      "id": "kagawa-40",
      "descId": "40",
      "city": "綾川町",
      "cityEn": "Ayagawa",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/40/",
      "lat": 34.250399,
      "lng": 133.917073
    },
    {
      "id": "kagawa-39",
      "descId": "39",
      "city": "直島町",
      "cityEn": "Naoshima",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/39/",
      "lat": 34.455827,
      "lng": 133.975492
    },
    {
      "id": "kagawa-38",
      "descId": "38",
      "city": "三木町",
      "cityEn": "Miki",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/38/",
      "lat": 34.268586,
      "lng": 134.134567
    },
    {
      "id": "kagawa-37",
      "descId": "37",
      "city": "小豆島町",
      "cityEn": "Shodoshima",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/37/",
      "lat": 34.4708542,
      "lng": 134.2358695
    },
    {
      "id": "kagawa-36",
      "descId": "36",
      "city": "土庄町",
      "cityEn": "Tonosho",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/36/",
      "lat": 34.482694,
      "lng": 134.187512
    },
    {
      "id": "kagawa-35",
      "descId": "35",
      "city": "三豊市",
      "cityEn": "Mitoyo",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/35/",
      "lat": 34.2687992,
      "lng": 133.6322219
    },
    {
      "id": "kagawa-34",
      "descId": "34",
      "city": "東かがわ市",
      "cityEn": "Higashikagawa",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/34/",
      "lat": 34.251174,
      "lng": 134.333457
    },
    {
      "id": "kagawa-33",
      "descId": "33",
      "city": "さぬき市",
      "cityEn": "Sanuki",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/33/",
      "lat": 34.321305,
      "lng": 134.173241
    },
    {
      "id": "kagawa-32",
      "descId": "32",
      "city": "観音寺市",
      "cityEn": "KAN-ONJI",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/32/",
      "lat": 34.125275,
      "lng": 133.655211
    },
    {
      "id": "kagawa-31",
      "descId": "31",
      "city": "善通寺市",
      "cityEn": "Zentsuji",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/31/",
      "lat": 34.22531,
      "lng": 133.7773
    },
    {
      "id": "kagawa-30",
      "descId": "30",
      "city": "坂出市",
      "cityEn": "Sakaide",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/30/",
      "lat": 34.312992,
      "lng": 133.856292
    },
    {
      "id": "kagawa-29",
      "descId": "29",
      "city": "丸亀市",
      "cityEn": "Marugame",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/29/",
      "lat": 34.292014,
      "lng": 133.793951
    },
    {
      "id": "kagawa-28",
      "descId": "28",
      "city": "高松市",
      "cityEn": "Takamatsu",
      "prefectureId": "kagawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/28/",
      "lat": 34.338888,
      "lng": 134.049052
    }
  ],
  "ehime": [
    {
      "id": "ehime-326",
      "descId": "326",
      "city": "松山市",
      "cityEn": "Matsuyama",
      "prefectureId": "ehime",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/326/",
      "lat": 33.84426,
      "lng": 132.74078
    },
    {
      "id": "ehime-325",
      "descId": "325",
      "city": "松山市",
      "cityEn": "Matsuyama",
      "prefectureId": "ehime",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/325/",
      "lat": 33.84106,
      "lng": 132.77024
    }
  ],
  "kochi": [
    {
      "id": "kochi-453",
      "descId": "453",
      "city": "仁淀川町",
      "cityEn": "Niyodogawa",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/453/",
      "lat": 33.561104,
      "lng": 133.129433
    },
    {
      "id": "kochi-452",
      "descId": "452",
      "city": "本山町",
      "cityEn": "Motoyama",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/452/",
      "lat": 33.75877,
      "lng": 133.59448
    },
    {
      "id": "kochi-451",
      "descId": "451",
      "city": "安田町",
      "cityEn": "Yasuda",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/451/",
      "lat": 33.47986,
      "lng": 133.99983
    },
    {
      "id": "kochi-450",
      "descId": "450",
      "city": "土佐清水市",
      "cityEn": "Tosashimizu",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/450/",
      "lat": 32.791142,
      "lng": 132.862367
    },
    {
      "id": "kochi-449",
      "descId": "449",
      "city": "高知市",
      "cityEn": "Kochi",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/449/",
      "lat": 33.56701662,
      "lng": 133.5431367
    },
    {
      "id": "kochi-437",
      "descId": "437",
      "city": "東洋町",
      "cityEn": "Toyo",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/437/",
      "lat": 33.543168839356774,
      "lng": 134.29495896722574
    },
    {
      "id": "kochi-436",
      "descId": "436",
      "city": "香南市",
      "cityEn": "Konan",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/436/",
      "lat": 33.534367,
      "lng": 133.75346
    },
    {
      "id": "kochi-435",
      "descId": "435",
      "city": "宿毛市",
      "cityEn": "Sukumo",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/435/",
      "lat": 32.915754,
      "lng": 132.712575
    },
    {
      "id": "kochi-434",
      "descId": "434",
      "city": "須崎市",
      "cityEn": "Susaki",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/434/",
      "lat": 33.39238098,
      "lng": 133.2926446
    },
    {
      "id": "kochi-433",
      "descId": "433",
      "city": "安芸市",
      "cityEn": "Aki",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/433/",
      "lat": 33.5043207,
      "lng": 133.9065445
    },
    {
      "id": "kochi-432",
      "descId": "432",
      "city": "室戸市",
      "cityEn": "Muroto",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/432/",
      "lat": 33.325698,
      "lng": 134.195181
    },
    {
      "id": "kochi-396",
      "descId": "396",
      "city": "三原村",
      "cityEn": "Mihara",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/396/",
      "lat": 32.922536,
      "lng": 132.83982
    },
    {
      "id": "kochi-395",
      "descId": "395",
      "city": "大月町",
      "cityEn": "Otsuki",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/395/",
      "lat": 32.767739,
      "lng": 132.627259
    },
    {
      "id": "kochi-394",
      "descId": "394",
      "city": "津野町",
      "cityEn": "Tsuno",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/394/",
      "lat": 33.476856,
      "lng": 133.004184
    },
    {
      "id": "kochi-393",
      "descId": "393",
      "city": "日高村",
      "cityEn": "Hidaka",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/393/",
      "lat": 33.5335561,
      "lng": 133.3712561
    },
    {
      "id": "kochi-392",
      "descId": "392",
      "city": "大豊町",
      "cityEn": "Otoyo",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/392/",
      "lat": 33.749067,
      "lng": 133.684166
    },
    {
      "id": "kochi-391",
      "descId": "391",
      "city": "奈半利町",
      "cityEn": "Nahari",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/391/",
      "lat": 33.425249,
      "lng": 134.017781
    },
    {
      "id": "kochi-390",
      "descId": "390",
      "city": "香美市",
      "cityEn": "Kami",
      "prefectureId": "kochi",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/390/",
      "lat": 33.695608,
      "lng": 133.874784
    }
  ],
  "fukuoka": [
    {
      "id": "fukuoka-317",
      "descId": "317",
      "city": "太宰府市",
      "cityEn": "Dazaifu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/317/",
      "lat": 33.505199,
      "lng": 130.516571
    },
    {
      "id": "fukuoka-316",
      "descId": "316",
      "city": "太宰府市",
      "cityEn": "Dazaifu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/316/",
      "lat": 33.519356,
      "lng": 130.531372
    },
    {
      "id": "fukuoka-315",
      "descId": "315",
      "city": "太宰府市",
      "cityEn": "Dazaifu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/315/",
      "lat": 33.513335,
      "lng": 130.515174
    },
    {
      "id": "fukuoka-202",
      "descId": "202",
      "city": "北九州市",
      "cityEn": "Kitakyushu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/202/",
      "lat": 33.957206,
      "lng": 130.96161
    },
    {
      "id": "fukuoka-201",
      "descId": "201",
      "city": "北九州市",
      "cityEn": "Kitakyushu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/201/",
      "lat": 33.946285,
      "lng": 130.964119
    },
    {
      "id": "fukuoka-200",
      "descId": "200",
      "city": "北九州市",
      "cityEn": "Kitakyushu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/200/",
      "lat": 33.87192,
      "lng": 130.807892
    },
    {
      "id": "fukuoka-199",
      "descId": "199",
      "city": "北九州市",
      "cityEn": "Kitakyushu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/199/",
      "lat": 33.890528,
      "lng": 130.884609
    },
    {
      "id": "fukuoka-198",
      "descId": "198",
      "city": "北九州市",
      "cityEn": "Kitakyushu",
      "prefectureId": "fukuoka",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/198/",
      "lat": 33.884982,
      "lng": 130.876213
    }
  ],
  "saga": [
    {
      "id": "saga-257",
      "descId": "257",
      "city": "佐賀市",
      "cityEn": "Saga",
      "prefectureId": "saga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/257/",
      "lat": 33.24900974,
      "lng": 130.3003128
    },
    {
      "id": "saga-256",
      "descId": "256",
      "city": "佐賀市",
      "cityEn": "Saga",
      "prefectureId": "saga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/256/",
      "lat": 33.24833583,
      "lng": 130.3089011
    },
    {
      "id": "saga-255",
      "descId": "255",
      "city": "佐賀市",
      "cityEn": "Saga",
      "prefectureId": "saga",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/255/",
      "lat": 33.25075645,
      "lng": 130.2989299
    }
  ],
  "nagasaki": [
    {
      "id": "nagasaki-480",
      "descId": "480",
      "city": "波佐見町",
      "cityEn": "Hasami",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/480/",
      "lat": 33.141048,
      "lng": 129.910858
    },
    {
      "id": "nagasaki-479",
      "descId": "479",
      "city": "西海市",
      "cityEn": "Saikai",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/479/",
      "lat": 33.036768,
      "lng": 129.637485
    },
    {
      "id": "nagasaki-478",
      "descId": "478",
      "city": "五島市",
      "cityEn": "Goto",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/478/",
      "lat": 32.641898,
      "lng": 128.847861
    },
    {
      "id": "nagasaki-477",
      "descId": "477",
      "city": "対馬市",
      "cityEn": "Tsushima",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/477/",
      "lat": 34.202685,
      "lng": 129.289139
    },
    {
      "id": "nagasaki-476",
      "descId": "476",
      "city": "諫早市",
      "cityEn": "Isahaya",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/476/",
      "lat": 32.851951,
      "lng": 130.042015
    },
    {
      "id": "nagasaki-431",
      "descId": "431",
      "city": "佐々町",
      "cityEn": "Saza",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/431/",
      "lat": 33.254897,
      "lng": 129.6589353
    },
    {
      "id": "nagasaki-430",
      "descId": "430",
      "city": "東彼杵町",
      "cityEn": "Higashisonogi",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/430/",
      "lat": 33.0357304,
      "lng": 129.9194868
    },
    {
      "id": "nagasaki-429",
      "descId": "429",
      "city": "時津町",
      "cityEn": "Togitsu",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/429/",
      "lat": 32.831977,
      "lng": 129.849052
    },
    {
      "id": "nagasaki-428",
      "descId": "428",
      "city": "壱岐市",
      "cityEn": "Iki",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/428/",
      "lat": 33.81196878,
      "lng": 129.6557033
    },
    {
      "id": "nagasaki-427",
      "descId": "427",
      "city": "島原市",
      "cityEn": "Shimabara",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/427/",
      "lat": 32.790222,
      "lng": 130.370593
    },
    {
      "id": "nagasaki-358",
      "descId": "358",
      "city": "新上五島町",
      "cityEn": "Shinkamigoto",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/358/",
      "lat": 32.986402,
      "lng": 129.112745
    },
    {
      "id": "nagasaki-357",
      "descId": "357",
      "city": "雲仙市",
      "cityEn": "Unzen",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/357/",
      "lat": 32.74085,
      "lng": 130.261106
    },
    {
      "id": "nagasaki-356",
      "descId": "356",
      "city": "大村市",
      "cityEn": "Omura",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/356/",
      "lat": 32.933111,
      "lng": 129.958278
    },
    {
      "id": "nagasaki-355",
      "descId": "355",
      "city": "佐世保市",
      "cityEn": "Sasebo",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/355/",
      "lat": 33.163987,
      "lng": 129.724169
    },
    {
      "id": "nagasaki-354",
      "descId": "354",
      "city": "長崎市",
      "cityEn": "Nagasaki",
      "prefectureId": "nagasaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/354/",
      "lat": 32.753712,
      "lng": 129.86735
    }
  ],
  "miyazaki": [
    {
      "id": "miyazaki-186",
      "descId": "186",
      "city": "五ヶ瀬町",
      "cityEn": "Gokase",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/186/",
      "lat": 32.679051,
      "lng": 131.210041
    },
    {
      "id": "miyazaki-185",
      "descId": "185",
      "city": "日之影町",
      "cityEn": "Hinokage",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/185/",
      "lat": 32.660643,
      "lng": 131.388639
    },
    {
      "id": "miyazaki-184",
      "descId": "184",
      "city": "高千穂町",
      "cityEn": "Takachiho",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/184/",
      "lat": 32.707748,
      "lng": 131.305889
    },
    {
      "id": "miyazaki-183",
      "descId": "183",
      "city": "椎葉村",
      "cityEn": "Shiiba",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/183/",
      "lat": 32.458153,
      "lng": 131.153831
    },
    {
      "id": "miyazaki-182",
      "descId": "182",
      "city": "諸塚村",
      "cityEn": "Morotsuka",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/182/",
      "lat": 32.509811,
      "lng": 131.331498
    },
    {
      "id": "miyazaki-181",
      "descId": "181",
      "city": "西米良村",
      "cityEn": "Nishimera",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/181/",
      "lat": 32.223238,
      "lng": 131.16329
    },
    {
      "id": "miyazaki-180",
      "descId": "180",
      "city": "綾町",
      "cityEn": "Aya",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/180/",
      "lat": 31.9989753,
      "lng": 131.2537536
    },
    {
      "id": "miyazaki-179",
      "descId": "179",
      "city": "国富町",
      "cityEn": "Kunitomi",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/179/",
      "lat": 31.988591,
      "lng": 131.321916
    },
    {
      "id": "miyazaki-178",
      "descId": "178",
      "city": "高原町",
      "cityEn": "Takaharu",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/178/",
      "lat": 31.907234,
      "lng": 130.960187
    },
    {
      "id": "miyazaki-171",
      "descId": "171",
      "city": "美郷町",
      "cityEn": "Misato",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/171/",
      "lat": 32.431976,
      "lng": 131.467551
    },
    {
      "id": "miyazaki-170",
      "descId": "170",
      "city": "門川町",
      "cityEn": "Kadogawa",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/170/",
      "lat": 32.487021,
      "lng": 131.676733
    },
    {
      "id": "miyazaki-169",
      "descId": "169",
      "city": "都農町",
      "cityEn": "Tsuno",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/169/",
      "lat": 32.2609016,
      "lng": 131.5575768
    },
    {
      "id": "miyazaki-168",
      "descId": "168",
      "city": "川南町",
      "cityEn": "Kawaminami",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/168/",
      "lat": 32.191491,
      "lng": 131.528984
    },
    {
      "id": "miyazaki-167",
      "descId": "167",
      "city": "木城町",
      "cityEn": "Kijo",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/167/",
      "lat": 32.168382,
      "lng": 131.478378
    },
    {
      "id": "miyazaki-166",
      "descId": "166",
      "city": "新富町",
      "cityEn": "Shintomi",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/166/",
      "lat": 32.073902,
      "lng": 131.495719
    },
    {
      "id": "miyazaki-165",
      "descId": "165",
      "city": "高鍋町",
      "cityEn": "Takanabe",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/165/",
      "lat": 32.115956,
      "lng": 131.532841
    },
    {
      "id": "miyazaki-164",
      "descId": "164",
      "city": "三股町",
      "cityEn": "Mimata",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/164/",
      "lat": 31.73375,
      "lng": 131.120309
    },
    {
      "id": "miyazaki-119",
      "descId": "119",
      "city": "えびの市",
      "cityEn": "ebino",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/119/",
      "lat": 32.050305,
      "lng": 130.80595
    },
    {
      "id": "miyazaki-118",
      "descId": "118",
      "city": "西都市",
      "cityEn": "Saito",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/118/",
      "lat": 32.106625,
      "lng": 131.404508
    },
    {
      "id": "miyazaki-117",
      "descId": "117",
      "city": "串間市",
      "cityEn": "Kushima",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/117/",
      "lat": 31.36627,
      "lng": 131.332809
    },
    {
      "id": "miyazaki-116",
      "descId": "116",
      "city": "日向市",
      "cityEn": "Hyuga",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/116/",
      "lat": 32.4253924,
      "lng": 131.6277364
    },
    {
      "id": "miyazaki-115",
      "descId": "115",
      "city": "小林市",
      "cityEn": "Kobayashi",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/115/",
      "lat": 31.95742,
      "lng": 131.12641
    },
    {
      "id": "miyazaki-114",
      "descId": "114",
      "city": "日南市",
      "cityEn": "Nichinan",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/114/",
      "lat": 31.58793,
      "lng": 131.4017058
    },
    {
      "id": "miyazaki-113",
      "descId": "113",
      "city": "延岡市",
      "cityEn": "Nobeoka",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/113/",
      "lat": 32.684711,
      "lng": 131.801103
    },
    {
      "id": "miyazaki-112",
      "descId": "112",
      "city": "都城市",
      "cityEn": "Miyakonojo",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/112/",
      "lat": 31.725213,
      "lng": 131.0661894
    },
    {
      "id": "miyazaki-111",
      "descId": "111",
      "city": "宮崎市",
      "cityEn": "Miyazaki",
      "prefectureId": "miyazaki",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/111/",
      "lat": 31.807505,
      "lng": 131.457839
    }
  ],
  "kagoshima": [
    {
      "id": "kagoshima-9",
      "descId": "9",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/9/",
      "lat": 31.235444,
      "lng": 130.641389
    },
    {
      "id": "kagoshima-8",
      "descId": "8",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/8/",
      "lat": 31.231056,
      "lng": 130.644611
    },
    {
      "id": "kagoshima-7",
      "descId": "7",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/7/",
      "lat": 31.263889,
      "lng": 130.662917
    },
    {
      "id": "kagoshima-6",
      "descId": "6",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/6/",
      "lat": 31.236833,
      "lng": 130.642188
    },
    {
      "id": "kagoshima-5",
      "descId": "5",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/5/",
      "lat": 31.238278,
      "lng": 130.645
    },
    {
      "id": "kagoshima-4",
      "descId": "4",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/4/",
      "lat": 31.229417,
      "lng": 130.651972
    },
    {
      "id": "kagoshima-3",
      "descId": "3",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/3/",
      "lat": 31.255278,
      "lng": 130.647639
    },
    {
      "id": "kagoshima-2",
      "descId": "2",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/2/",
      "lat": 31.228,
      "lng": 130.653028
    },
    {
      "id": "kagoshima-1",
      "descId": "1",
      "city": "指宿市",
      "cityEn": "Ibusuki",
      "prefectureId": "kagoshima",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/1/",
      "lat": 31.237194,
      "lng": 130.642861
    }
  ],
  "okinawa": [
    {
      "id": "okinawa-446",
      "descId": "446",
      "city": "那覇市",
      "cityEn": "Naha",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/446/",
      "lat": 26.22005,
      "lng": 127.71657
    },
    {
      "id": "okinawa-425",
      "descId": "425",
      "city": "久米島町",
      "cityEn": "Kumejima",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/425/",
      "lat": 26.373985,
      "lng": 126.788928
    },
    {
      "id": "okinawa-424",
      "descId": "424",
      "city": "座間味村",
      "cityEn": "Zamami",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/424/",
      "lat": 26.227878,
      "lng": 127.301424
    },
    {
      "id": "okinawa-423",
      "descId": "423",
      "city": "渡嘉敷村",
      "cityEn": "Tokashiki",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/423/",
      "lat": 26.14914,
      "lng": 127.34735
    },
    {
      "id": "okinawa-422",
      "descId": "422",
      "city": "北谷町",
      "cityEn": "Chatan",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/422/",
      "lat": 26.315733,
      "lng": 127.753613
    },
    {
      "id": "okinawa-236",
      "descId": "236",
      "city": "宮古島市",
      "cityEn": "Miyakojima",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/236/",
      "lat": 24.734962,
      "lng": 125.263088
    },
    {
      "id": "okinawa-235",
      "descId": "235",
      "city": "石垣市",
      "cityEn": "Ishigaki",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/235/",
      "lat": 24.337418,
      "lng": 124.156947
    },
    {
      "id": "okinawa-234",
      "descId": "234",
      "city": "南城市",
      "cityEn": "Nanjo",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/234/",
      "lat": 26.169111,
      "lng": 127.827083
    },
    {
      "id": "okinawa-233",
      "descId": "233",
      "city": "豊見城市",
      "cityEn": "Tomigusuku",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/233/",
      "lat": 26.15755646,
      "lng": 127.656121
    },
    {
      "id": "okinawa-232",
      "descId": "232",
      "city": "本部町",
      "cityEn": "Motobu",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/232/",
      "lat": 26.691694,
      "lng": 127.877972
    },
    {
      "id": "okinawa-231",
      "descId": "231",
      "city": "糸満市",
      "cityEn": "Itoman",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/231/",
      "lat": 26.13828,
      "lng": 127.661336
    },
    {
      "id": "okinawa-230",
      "descId": "230",
      "city": "名護市",
      "cityEn": "Nago",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/230/",
      "lat": 26.587352,
      "lng": 127.985744
    },
    {
      "id": "okinawa-229",
      "descId": "229",
      "city": "浦添市",
      "cityEn": "Urasoe",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/229/",
      "lat": 26.245559,
      "lng": 127.687899
    },
    {
      "id": "okinawa-177",
      "descId": "177",
      "city": "うるま市",
      "cityEn": "Uruma",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/177/",
      "lat": 26.436181,
      "lng": 127.826113
    },
    {
      "id": "okinawa-176",
      "descId": "176",
      "city": "沖縄市",
      "cityEn": "Okinawa",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/176/",
      "lat": 26.32766,
      "lng": 127.803001
    },
    {
      "id": "okinawa-175",
      "descId": "175",
      "city": "宜野湾市",
      "cityEn": "Ginowan",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/175/",
      "lat": 26.28139,
      "lng": 127.732215
    },
    {
      "id": "okinawa-174",
      "descId": "174",
      "city": "那覇市",
      "cityEn": "Naha",
      "prefectureId": "okinawa",
      "officialUrl": "https://local.pokemon.jp/en/manhole/desc/174/",
      "lat": 26.21641,
      "lng": 127.68942
    }
  ]
};

export function getAllPokelidsList(): PokelidDetailItem[] {
  return Object.values(ALL_POKELIDS).flat();
}

export function getPokelidsByPrefecture(prefId: string): PokelidDetailItem[] {
  return ALL_POKELIDS[prefId] || [];
}

export function getPokelidsByRegion(regionPrefectures: string[]): PokelidDetailItem[] {
  return regionPrefectures.flatMap(pref => ALL_POKELIDS[pref] || []);
}
