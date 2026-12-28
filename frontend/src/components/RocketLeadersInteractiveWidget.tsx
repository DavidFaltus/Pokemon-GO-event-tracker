'use client';

import React, { useState, useEffect } from 'react';
import type { Language } from '../data/translations';
import { apiFetch } from '../config';
import { getPokemonIconUrl } from '../utils/imageResolver';
import { 
  Shield, 
  Zap, 
  Swords, 
  Flame, 
  Sparkles, 
  Copy, 
  Check, 
  Timer, 
  RotateCcw, 
  Award, 
  AlertTriangle,
  Clock,
  ChevronRight,
  Info
} from 'lucide-react';
import './RocketLeadersInteractiveWidget.css';

interface RocketLeadersInteractiveWidgetProps {
  lang: Language;
}

type RocketLeaderTab = 'giovanni' | 'sierra' | 'cliff' | 'arlo' | 'stun';

interface PokemonDetail {
  name: string;
  dexId: number;
  imageUrl?: string;
  types: string[];
  isCatchable?: boolean;
  canBeShiny?: boolean;
  counters: {
    name: string;
    dexId: number;
    fastMove: string;
    chargedMove: string;
    type: string;
  }[];
}

interface LeaderConfig {
  id: 'giovanni' | 'sierra' | 'cliff' | 'arlo';
  name: Record<Language, string>;
  title: Record<Language, string>;
  radarType: Record<Language, string>;
  radarIcon: string;
  avatarColor: string;
  borderColor: string;
  quote: Record<Language, string>;
  slot1: PokemonDetail[];
  slot2: PokemonDetail[];
  slot3: PokemonDetail[];
  bestTeamRecommendation: {
    lead: { name: string; dexId: number; role: Record<Language, string> };
    shieldBreaker: { name: string; dexId: number; role: Record<Language, string> };
    anchor: { name: string; dexId: number; role: Record<Language, string> };
  };
  strategyTip: Record<Language, string>;
}

const LEADERS_DATA: Record<'giovanni' | 'sierra' | 'cliff' | 'arlo', LeaderConfig> = {
  giovanni: {
    id: 'giovanni',
    name: {
      cs: 'Šéf Giovanni',
      en: 'Boss Giovanni',
      ja: 'ボス サカキ',
      ru: 'Босс Джованни'
    },
    title: {
      cs: 'Nejvyšší šéf Team GO Rocket',
      en: 'Supreme Leader of Team GO Rocket',
      ja: 'GOロケット団 最高幹部',
      ru: 'Верховный босс Команды GO Ракета'
    },
    radarType: {
      cs: 'Super Rocket Radar',
      en: 'Super Rocket Radar',
      ja: 'スーパーロケットレーダー',
      ru: 'Super Rocket Radar'
    },
    radarIcon: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-radar.png',
    avatarColor: '#b91c1c',
    borderColor: 'rgba(239, 68, 68, 0.45)',
    quote: {
      cs: '„Odvážil ses postavit Team GO Rocket? Poznej naši skutečnou sílu!“',
      en: '"You dare challenge Team GO Rocket? Experience our true supremacy!"',
      ja: '「このサカキ様に挑もうというのか…後悔させてやろう！」',
      ru: '«Ты посмел бросить вызов Команде GO Ракета? Узри нашу истинную силу!»'
    },
    slot1: [
      {
        name: 'Persian',
        dexId: 53,
        types: ['Normal'],
        isCatchable: false,
        counters: [
          { name: 'Lucario', dexId: 448, fastMove: 'Counter', chargedMove: 'Power-Up Punch', type: 'Fighting' },
          { name: 'Machamp', dexId: 68, fastMove: 'Counter', chargedMove: 'Cross Chop', type: 'Fighting' },
          { name: 'Terrakion', dexId: 639, fastMove: 'Double Kick', chargedMove: 'Sacred Sword', type: 'Fighting' }
        ]
      }
    ],
    slot2: [
      {
        name: 'Machamp',
        dexId: 68,
        types: ['Fighting'],
        counters: [
          { name: 'Togekiss', dexId: 468, fastMove: 'Charm', chargedMove: 'Dazzling Gleam', type: 'Fairy' },
          { name: 'Gardevoir', dexId: 282, fastMove: 'Charm', chargedMove: 'Psychic', type: 'Fairy' },
          { name: 'Mewtwo', dexId: 150, fastMove: 'Psycho Cut', chargedMove: 'Psystrike', type: 'Psychic' }
        ]
      },
      {
        name: 'Kangaskhan',
        dexId: 115,
        types: ['Normal'],
        counters: [
          { name: 'Lucario', dexId: 448, fastMove: 'Force Palm', chargedMove: 'Power-Up Punch', type: 'Fighting' },
          { name: 'Terrakion', dexId: 639, fastMove: 'Double Kick', chargedMove: 'Sacred Sword', type: 'Fighting' }
        ]
      },
      {
        name: 'Rhyperior',
        dexId: 464,
        types: ['Ground', 'Rock'],
        counters: [
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' },
          { name: 'Kartana', dexId: 798, fastMove: 'Razor Leaf', chargedMove: 'Leaf Blade', type: 'Grass' },
          { name: 'Kyogre', dexId: 382, fastMove: 'Waterfall', chargedMove: 'Surf', type: 'Water' }
        ]
      }
    ],
    slot3: [
      {
        name: 'Shadow Zekrom',
        dexId: 644,
        types: ['Dragon', 'Electric'],
        isCatchable: true,
        counters: [
          { name: 'Garchomp', dexId: 445, fastMove: 'Mud Shot', chargedMove: 'Earth Power', type: 'Ground' },
          { name: 'Mamoswine', dexId: 473, fastMove: 'Powder Snow', chargedMove: 'Avalanche', type: 'Ice' },
          { name: 'Groudon', dexId: 383, fastMove: 'Mud Shot', chargedMove: 'Precipice Blades', type: 'Ground' }
        ]
      }
    ],
    bestTeamRecommendation: {
      lead: {
        name: 'Lucario',
        dexId: 448,
        role: {
          cs: 'Spamování Power-Up Punch pro spálení obou štítů Persianovi a poražení Kangaskhana',
          en: 'Shield burner with rapid Power-Up Punch spam against Persian & Kangaskhan',
          ja: 'グロウパンチ連打でペルシアンのシールドを2枚即時破壊',
          ru: 'Сбивание 2 щитов Персиану быстрыми Power-Up Punch'
        }
      },
      shieldBreaker: {
        name: 'Togekiss',
        dexId: 468,
        role: {
          cs: 'Odolá Machampovi v 2. slotu a zasáhne Zekroma Fairy útoky',
          en: 'Walls Machamp in slot 2 and hits Zekrom super-effectively with Fairy',
          ja: '2枠目のカイリキーを完封し、ゼクロムにもフェアリー技で対抗',
          ru: 'Контрит Machamp во 2-м слоте и бьет Zekrom феечными атаками'
        }
      },
      anchor: {
        name: 'Garchomp',
        dexId: 445,
        role: {
          cs: 'Resistence na elektrické útoky a Earth Power / Outrage finiš na Shadow Zekroma',
          en: 'Triple-resists Electric moves and closes out Shadow Zekrom with Earth Power',
          ja: 'でんき技に圧倒的耐性を持ち、だいちのちからでシャドウゼクロムを撃破',
          ru: 'Сопротивление электричеству и добивание Shadow Zekrom атакой Earth Power'
        }
      }
    },
    strategyTip: {
      cs: '⚡ Klíč k vítězství: Persian dává extrémní Scratch damage. Nikdy nezačínejte s Lucariem na 1. pozici! Dejte ho do 2. slotu a v 0:00 ho okamžitě vyměňte do boje – Persian na 2 sekundy ztuhne a vy získáte energii zdarma.',
      en: '⚡ Win Condition: Persian deals lethal Scratch damage. Never start Lucario in slot 1! Put him in slot 2 and instantly switch to him at 0:00 to trigger the 2-second AI freeze.',
      ja: '⚡ 必勝テクニック：ペルシアンの「ひっかく」は超高火力です。ルカリオを1番目に置かず、2番目に配置してバトル開始直後に即交代！2秒の硬直中に一方的に攻撃して突破しましょう。',
      ru: '⚡ Ключ к победе: У Персиана огромный урон от Scratch. Не ставьте Лукарио в 1-й слот! Поставьте во 2-й и сменитесь на него на 0:00 — бот замрет на 2 секунды.'
    }
  },
  sierra: {
    id: 'sierra',
    name: {
      cs: 'Lídr Sierra',
      en: 'Leader Sierra',
      ja: 'リーダー シエラ',
      ru: 'Лидер Сиерра'
    },
    title: {
      cs: 'Mistryně taktiky Team GO Rocket',
      en: 'Master Tactician of Team GO Rocket',
      ja: 'ロケット団きっての知性派幹部',
      ru: 'Тактический лидер Команды GO Ракета'
    },
    radarType: {
      cs: 'Rocket Radar',
      en: 'Rocket Radar',
      ja: 'ロケットレーダー',
      ru: 'Rocket Radar'
    },
    radarIcon: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/dowsing-machine.png',
    avatarColor: '#a855f7',
    borderColor: 'var(--border-color, #2F456B)',
    quote: {
      cs: '„Mé schopnosti jsou dokonalé. Nemáš sebemenší šanci!“',
      en: '"My preparation is flawless. You never stood a chance!"',
      ja: '「私の計算に狂いはないわ。あなたに勝ち目はないの。」',
      ru: '«Мои расчеты безупречны. У тебя нет ни единого шанса!»'
    },
    slot1: [
      {
        name: 'Pancham',
        dexId: 674,
        types: ['Fighting'],
        isCatchable: true,
        canBeShiny: true,
        counters: [
          { name: 'Togekiss', dexId: 468, fastMove: 'Charm', chargedMove: 'Aura Sphere', type: 'Fairy' },
          { name: 'Gardevoir', dexId: 282, fastMove: 'Charm', chargedMove: 'Dazzling Gleam', type: 'Fairy' },
          { name: 'Primarina', dexId: 730, fastMove: 'Charm', chargedMove: 'Disarming Voice', type: 'Fairy' }
        ]
      }
    ],
    slot2: [
      {
        name: 'Blastoise',
        dexId: 9,
        types: ['Water'],
        counters: [
          { name: 'Kartana', dexId: 798, fastMove: 'Razor Leaf', chargedMove: 'Leaf Blade', type: 'Grass' },
          { name: 'Magnezone', dexId: 462, fastMove: 'Volt Switch', chargedMove: 'Wild Charge', type: 'Electric' }
        ]
      },
      {
        name: 'Flygon',
        dexId: 330,
        types: ['Ground', 'Dragon'],
        counters: [
          { name: 'Mamoswine', dexId: 473, fastMove: 'Powder Snow', chargedMove: 'Avalanche', type: 'Ice' },
          { name: 'Togekiss', dexId: 468, fastMove: 'Charm', chargedMove: 'Dazzling Gleam', type: 'Fairy' }
        ]
      },
      {
        name: 'Ferrothorn',
        dexId: 598,
        types: ['Grass', 'Steel'],
        counters: [
          { name: 'Charizard', dexId: 6, fastMove: 'Fire Spin', chargedMove: 'Blast Burn', type: 'Fire' },
          { name: 'Lucario', dexId: 448, fastMove: 'Force Palm', chargedMove: 'Aura Sphere', type: 'Fighting' }
        ]
      }
    ],
    slot3: [
      {
        name: 'Steelix',
        dexId: 208,
        types: ['Steel', 'Ground'],
        counters: [
          { name: 'Lucario', dexId: 448, fastMove: 'Force Palm', chargedMove: 'Aura Sphere', type: 'Fighting' },
          { name: 'Charizard', dexId: 6, fastMove: 'Fire Spin', chargedMove: 'Blast Burn', type: 'Fire' }
        ]
      },
      {
        name: 'Houndoom',
        dexId: 229,
        types: ['Dark', 'Fire'],
        counters: [
          { name: 'Lucario', dexId: 448, fastMove: 'Force Palm', chargedMove: 'Aura Sphere', type: 'Fighting' },
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' }
        ]
      },
      {
        name: 'Milotic',
        dexId: 350,
        types: ['Water'],
        counters: [
          { name: 'Magnezone', dexId: 462, fastMove: 'Volt Switch', chargedMove: 'Wild Charge', type: 'Electric' },
          { name: 'Kartana', dexId: 798, fastMove: 'Razor Leaf', chargedMove: 'Leaf Blade', type: 'Grass' }
        ]
      }
    ],
    bestTeamRecommendation: {
      lead: {
        name: 'Togekiss',
        dexId: 468,
        role: {
          cs: 'Rychle zničí Shadow Panchama v 1. slotu a hrozí i Flygonovi',
          en: 'Shreds Shadow Pancham in slot 1 and threatens Flygon',
          ja: '初手ヤンチャムをフェアリー技で突破しフライゴンにも対応',
          ru: 'Быстро сносит Shadow Pancham в 1-м слоте и опасен для Flygon'
        }
      },
      shieldBreaker: {
        name: 'Lucario',
        dexId: 448,
        role: {
          cs: 'Rychlé pálení štítů a krytí proti Ferrothornovi, Houndoomovi i Steelixovi',
          en: 'Shield breaker covering Ferrothorn, Houndoom & Steelix',
          ja: 'シールド剥がし兼ナットレイ・ヘルガー・ハガネール対策',
          ru: 'Сбивание щитов и контер против Ferrothorn, Houndoom и Steelix'
        }
      },
      anchor: {
        name: 'Magnezone',
        dexId: 462,
        role: {
          cs: 'Čistý Electric finiš na vodní tanky Blastoise a Milotica',
          en: 'Clean Electric sweep against Water tanks Blastoise & Milotic',
          ja: 'カメックスとミロカロスを一掃するでんきフィニッシャー',
          ru: 'Надежный электрический финишер против Blastoise и Milotic'
        }
      }
    },
    strategyTip: {
      cs: '⚡ Pozor na Ferrothorny a Steelixe: Ferrothorn má 4× slabost na Oheň, ale odolává Fairy. Vezměte si Lucaria nebo ohnivého countera pro rychlé vyřazení obou ocelových tanků.',
      en: '⚡ Watch for Ferrothorn & Steelix: Ferrothorn is doubly weak (4x) to Fire and resists Fairy. Pair a Fairy lead for Pancham with Lucario or a Fire attacker to handle her Steel options.',
      ja: '⚡ ナットレイ＆ハガネール注意：ナットレイはほのお4倍弱点ですがフェアリーに耐性があります。ルカリオやほのお枠を控えに入れておきましょう。',
      ru: '⚡ Осторожно с Ferrothorn и Steelix: У Ferrothorn двойная слабость (4x) к Огню, но он держит Fairy. Держите в команде Lucario или огненного бойца.'
    }
  },
  cliff: {
    id: 'cliff',
    name: {
      cs: 'Lídr Cliff',
      en: 'Leader Cliff',
      ja: 'リーダー クリフ',
      ru: 'Лидер Клифф'
    },
    title: {
      cs: 'Hrubá síla Team GO Rocket',
      en: 'Brute Strength of Team GO Rocket',
      ja: 'ロケット団の剛腕リーダー',
      ru: 'Тяжелая сила Команды GO Ракета'
    },
    radarType: {
      cs: 'Rocket Radar',
      en: 'Rocket Radar',
      ja: 'ロケットレーダー',
      ru: 'Rocket Radar'
    },
    radarIcon: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/dowsing-machine.png',
    avatarColor: '#0284c7',
    borderColor: 'rgba(56, 189, 248, 0.45)',
    quote: {
      cs: '„Má síla a svaly tě rozdrtí. Nezkoušej mi stát v cestě!“',
      en: '"My sheer power will crush you. Stand aside!"',
      ja: '「オレのパワーに敵う奴などいない！叩き潰してやる！」',
      ru: '«Моя мощь сокрушит тебя. Убирайся с дороги!»'
    },
    slot1: [
      {
        name: 'Cubone',
        dexId: 104,
        types: ['Ground'],
        isCatchable: true,
        canBeShiny: true,
        counters: [
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' },
          { name: 'Kyogre', dexId: 382, fastMove: 'Waterfall', chargedMove: 'Surf', type: 'Water' },
          { name: 'Kartana', dexId: 798, fastMove: 'Razor Leaf', chargedMove: 'Leaf Blade', type: 'Grass' }
        ]
      }
    ],
    slot2: [
      {
        name: 'Galarian Weezing',
        dexId: 10167,
        types: ['Poison', 'Fairy'],
        counters: [
          { name: 'Metagross', dexId: 376, fastMove: 'Bullet Punch', chargedMove: 'Meteor Mash', type: 'Steel' },
          { name: 'Excadrill', dexId: 530, fastMove: 'Mud-Slap', chargedMove: 'Drill Run', type: 'Ground' }
        ]
      },
      {
        name: 'Snorlax',
        dexId: 143,
        types: ['Normal'],
        counters: [
          { name: 'Lucario', dexId: 448, fastMove: 'Force Palm', chargedMove: 'Power-Up Punch', type: 'Fighting' },
          { name: 'Terrakion', dexId: 639, fastMove: 'Double Kick', chargedMove: 'Sacred Sword', type: 'Fighting' }
        ]
      },
      {
        name: 'Golurk',
        dexId: 623,
        types: ['Ground', 'Ghost'],
        counters: [
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' },
          { name: 'Kyogre', dexId: 382, fastMove: 'Waterfall', chargedMove: 'Surf', type: 'Water' }
        ]
      }
    ],
    slot3: [
      {
        name: 'Tyranitar',
        dexId: 248,
        types: ['Rock', 'Dark'],
        counters: [
          { name: 'Lucario', dexId: 448, fastMove: 'Force Palm', chargedMove: 'Aura Sphere', type: 'Fighting' },
          { name: 'Terrakion', dexId: 639, fastMove: 'Double Kick', chargedMove: 'Sacred Sword', type: 'Fighting' },
          { name: 'Machamp', dexId: 68, fastMove: 'Counter', chargedMove: 'Cross Chop', type: 'Fighting' }
        ]
      },
      {
        name: 'Camerupt',
        dexId: 323,
        types: ['Fire', 'Ground'],
        counters: [
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' },
          { name: 'Kyogre', dexId: 382, fastMove: 'Waterfall', chargedMove: 'Surf', type: 'Water' }
        ]
      },
      {
        name: 'Gallade',
        dexId: 475,
        types: ['Psychic', 'Fighting'],
        counters: [
          { name: 'Togekiss', dexId: 468, fastMove: 'Charm', chargedMove: 'Dazzling Gleam', type: 'Fairy' },
          { name: 'Metagross', dexId: 376, fastMove: 'Bullet Punch', chargedMove: 'Meteor Mash', type: 'Steel' }
        ]
      }
    ],
    bestTeamRecommendation: {
      lead: {
        name: 'Swampert',
        dexId: 260,
        role: {
          cs: 'Rychle spálí oba štíty na Cuboneovi a drtí Golurka i Camerupta (4× Water slabost)',
          en: 'Burns both shields on Cubone and crushes Golurk & 4x-weak Camerupt',
          ja: 'カラカラのシールドを高速破壊し、ゴルーグとバクーダも一掃',
          ru: 'Сбивает щиты на Cubone и уничтожает Golurk и Camerupt (4x урон водой)'
        }
      },
      shieldBreaker: {
        name: 'Lucario',
        dexId: 448,
        role: {
          cs: 'Double-weakness (4×) Fighting finiš na Tyranitara a Snorlaxe',
          en: '4x Fighting damage to erase Tyranitar and Snorlax',
          ja: 'バンギラスとカビゴンを格闘技で瞬殺',
          ru: '4x урон Fighting по Tyranitar и победа над Snorlax'
        }
      },
      anchor: {
        name: 'Metagross',
        dexId: 376,
        role: {
          cs: 'Ocelová zeď na Galarian Weezinga i Galladea s Meteor Mash',
          en: 'Steel wall against Galarian Weezing and Gallade',
          ja: 'ガラルマタドガスとエルレイドを受け切るコメットパンチ要塞',
          ru: 'Стальная стена против Galarian Weezing и Gallade'
        }
      }
    },
    strategyTip: {
      cs: '⚡ Vodní + Bojové kombo: Swampert s Hydro Cannon dokáže spálit oba štíty na Cuboneovi a navíc dává 4× poškození Cameruptovi. Lucario nebo Machamp pak vymaže Snorlaxe a Tyranitara.',
      en: '⚡ Water + Fighting Core: Swampert (Hydro Cannon) shreds shields against Cubone and 4x-melts Camerupt, while Lucario erases Snorlax and Tyranitar.',
      ja: '⚡ みず＋かくとう軸：ラグラージでカラカラのシールドを割り、バンギラスやカビゴンをルカリオで突破するのが王道です。',
      ru: '⚡ Связка Вода + Бой: Swampert с Hydro Cannon сжигает щиты на Cubone и сносит Camerupt, а Lucario закрывает Snorlax и Tyranitar.'
    }
  },
  arlo: {
    id: 'arlo',
    name: {
      cs: 'Lídr Arlo',
      en: 'Leader Arlo',
      ja: 'リーダー アルロ',
      ru: 'Лидер Арло'
    },
    title: {
      cs: 'Ambiciózní konstruktér Team GO Rocket',
      en: 'Ambitious Engineer of Team GO Rocket',
      ja: 'ロケット団の野心家メカニック',
      ru: 'Амбициозный инженер Команды GO Ракета'
    },
    radarType: {
      cs: 'Rocket Radar',
      en: 'Rocket Radar',
      ja: 'ロケットレーダー',
      ru: 'Rocket Radar'
    },
    radarIcon: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/dowsing-machine.png',
    avatarColor: '#ea580c',
    borderColor: 'rgba(249, 115, 22, 0.45)',
    quote: {
      cs: '„Vše mám propočtené do nejmenšího detailu. Tvá porážka je neodvratná!“',
      en: '"Everything is engineered to perfection. Your defeat is inevitable!"',
      ja: '「完璧に計算された私の布陣を崩せる者など存在しない！」',
      ru: '«Все просчитано до мелочей. Твое поражение неизбежно!»'
    },
    slot1: [
      {
        name: 'Alolan Grimer',
        dexId: 10112,
        types: ['Poison', 'Dark'],
        isCatchable: true,
        canBeShiny: true,
        counters: [
          { name: 'Groudon', dexId: 383, fastMove: 'Mud Shot', chargedMove: 'Precipice Blades', type: 'Ground' },
          { name: 'Excadrill', dexId: 530, fastMove: 'Mud-Slap', chargedMove: 'Drill Run', type: 'Ground' },
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Earthquake', type: 'Ground' }
        ]
      }
    ],
    slot2: [
      {
        name: 'Slowbro',
        dexId: 80,
        types: ['Water', 'Psychic'],
        counters: [
          { name: 'Hydreigon', dexId: 635, fastMove: 'Bite', chargedMove: 'Brutal Swing', type: 'Dark' },
          { name: 'Tyranitar', dexId: 248, fastMove: 'Bite', chargedMove: 'Brutal Swing', type: 'Dark' }
        ]
      },
      {
        name: 'Steelix',
        dexId: 208,
        types: ['Steel', 'Ground'],
        counters: [
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' },
          { name: 'Reshiram', dexId: 643, fastMove: 'Fire Fang', chargedMove: 'Fusion Flare', type: 'Fire' }
        ]
      },
      {
        name: 'Golurk',
        dexId: 623,
        types: ['Ground', 'Ghost'],
        counters: [
          { name: 'Swampert', dexId: 260, fastMove: 'Mud Shot', chargedMove: 'Hydro Cannon', type: 'Water' },
          { name: 'Hydreigon', dexId: 635, fastMove: 'Bite', chargedMove: 'Brutal Swing', type: 'Dark' }
        ]
      }
    ],
    slot3: [
      {
        name: 'Charizard',
        dexId: 6,
        types: ['Fire', 'Flying'],
        counters: [
          { name: 'Rhyperior', dexId: 464, fastMove: 'Smack Down', chargedMove: 'Rock Wrecker', type: 'Rock' },
          { name: 'Tyranitar', dexId: 248, fastMove: 'Smack Down', chargedMove: 'Stone Edge', type: 'Rock' }
        ]
      },
      {
        name: 'Alakazam',
        dexId: 65,
        types: ['Psychic'],
        counters: [
          { name: 'Tyranitar', dexId: 248, fastMove: 'Bite', chargedMove: 'Brutal Swing', type: 'Dark' },
          { name: 'Hydreigon', dexId: 635, fastMove: 'Bite', chargedMove: 'Brutal Swing', type: 'Dark' }
        ]
      },
      {
        name: 'Scizor',
        dexId: 212,
        types: ['Bug', 'Steel'],
        counters: [
          { name: 'Reshiram', dexId: 643, fastMove: 'Fire Fang', chargedMove: 'Fusion Flare', type: 'Fire' },
          { name: 'Charizard', dexId: 6, fastMove: 'Fire Spin', chargedMove: 'Blast Burn', type: 'Fire' }
        ]
      }
    ],
    bestTeamRecommendation: {
      lead: {
        name: 'Excadrill',
        dexId: 530,
        role: {
          cs: 'Jediná slabost Alolan Grimera (Ground) + rychlé pálení štítů přes Drill Run',
          en: 'Hits Alolan Grimer’s sole Ground weakness and burns shields with Drill Run',
          ja: 'アローラベトベター唯一の弱点「じめん」を突きシールドを剥がす',
          ru: 'Бьет единственную слабость Alolan Grimer (Земля) и быстро сжигает щиты'
        }
      },
      shieldBreaker: {
        name: 'Tyranitar',
        dexId: 248,
        role: {
          cs: 'Kryje Slowbro, Golurka, Alakazama i Charizarda (Dark / Rock)',
          en: 'Covers Slowbro, Golurk, Alakazam & Charizard',
          ja: 'ヤドラン・ゴルーグ・フーディン・リザードンに広く刺さる万能枠',
          ru: 'Закрывает Slowbro, Golurk, Alakazam и Charizard'
        }
      },
      anchor: {
        name: 'Reshiram',
        dexId: 643,
        role: {
          cs: '4× Fire double weakness na Scizora a silná odpověď na Steelixe',
          en: '4x Fire melt against Scizor plus strong coverage on Steelix',
          ja: 'ハッサムを4倍弱点のほのお技で瞬殺しハガネールにも対応',
          ru: '4x урон огнем по Scizor и отличный урон по Steelix'
        }
      }
    },
    strategyTip: {
      cs: '⚡ Alolan Grimer má pouze JEDINOU slabost — ZEMĚ (Ground)! Začněte s Excadrillem, Groudonem nebo Swampertem. Na 3. slotu si pohlídejte Scizora (4× slabost na Oheň).',
      en: '⚡ Alolan Grimer only has ONE weakness: Ground! Open with Excadrill, Groudon, or Swampert, and keep a Fire attacker ready for Scizor (4x weak to Fire) in slot 3.',
      ja: '⚡ アローラベトベターの弱点は「じめん」のみ！ドリュウズやグラードンで突破し、3枠目のハッサム対策にほのお枠を用意しましょう。',
      ru: '⚡ У Alolan Grimer только ОДНА слабость — ЗЕМЛЯ! Начинайте с Excadrill или Groudon, а для Scizor в 3-м слоте держите огненного атакующего.'
    }
  }
};

export const RocketLeadersInteractiveWidget: React.FC<RocketLeadersInteractiveWidgetProps> = ({ lang }) => {
  const [activeTab, setActiveTab] = useState<RocketLeaderTab>('giovanni');
  const [copiedQuery, setCopiedQuery] = useState<string | null>(null);
  const [leadersData, setLeadersData] = useState(LEADERS_DATA);

  // Hydrate slots dynamically from live /api/rocket so guide lineups never go stale
  useEffect(() => {
    let cancelled = false;
    const syncLiveLeaders = async () => {
      try {
        const res = await apiFetch('/api/rocket');
        if (!res.ok) return;
        const live = await res.json();
        if (cancelled || !live?.giovanni) return;

        const mergeSlot = (
          liveSlot: Array<{ name: string; types?: string[]; image?: string }> | undefined,
          fallbackSlot: PokemonDetail[],
          isCatchable: boolean,
          canBeShiny: boolean
        ): PokemonDetail[] => {
          if (!Array.isArray(liveSlot) || liveSlot.length === 0) return fallbackSlot;
          return liveSlot.map((p) => {
            const match = fallbackSlot.find(
              (f) => f.name.replace(/^Shadow\s+/i, '').toLowerCase() === p.name.replace(/^Shadow\s+/i, '').toLowerCase()
            );
            if (match) {
              return { ...match, imageUrl: p.image || match.imageUrl };
            }
            return {
              name: p.name,
              dexId: 0,
              imageUrl: p.image || getPokemonIconUrl(p.name),
              types: Array.isArray(p.types) ? p.types : [],
              isCatchable,
              canBeShiny,
              counters: fallbackSlot[0]?.counters || []
            };
          });
        };

        setLeadersData((prev) => {
          const next = { ...prev };
          const allLive = [live.giovanni, ...(Array.isArray(live.leaders) ? live.leaders : [])];
          for (const member of allLive) {
            const key = String(member?.name || '').toLowerCase() as 'giovanni' | 'sierra' | 'cliff' | 'arlo';
            if (!next[key] || !member?.lineup) continue;
            const isGio = key === 'giovanni';
            next[key] = {
              ...next[key],
              slot1: mergeSlot(member.lineup.slot1, next[key].slot1, !isGio, !isGio),
              slot2: mergeSlot(member.lineup.slot2, next[key].slot2, false, false),
              slot3: mergeSlot(member.lineup.slot3, next[key].slot3, isGio, false),
            };
          }
          return next;
        });
      } catch {
        // Keep static fallback LEADERS_DATA
      }
    };
    syncLiveLeaders();
    return () => {
      cancelled = true;
    };
  }, []);

  // Stun simulator state
  const [isStunSimActive, setIsStunSimActive] = useState(false);
  const [stunTimeLeft, setStunTimeLeft] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isStunSimActive && stunTimeLeft > 0) {
      timer = setTimeout(() => {
        setStunTimeLeft(prev => Math.max(0, +(prev - 0.1).toFixed(1)));
      }, 100);
    } else if (stunTimeLeft === 0) {
      setIsStunSimActive(false);
    }
    return () => clearTimeout(timer);
  }, [isStunSimActive, stunTimeLeft]);

  const handleStartStunSim = () => {
    setIsStunSimActive(true);
    setStunTimeLeft(2.5);
  };

  const handleCopySearch = async (query: string, key: string) => {
    try {
      await navigator.clipboard.writeText(query);
      setCopiedQuery(key);
      setTimeout(() => setCopiedQuery(null), 2500);
    } catch {
      setCopiedQuery(key);
      setTimeout(() => setCopiedQuery(null), 2500);
    }
  };

  const getLoc = (dict: Record<Language, string>) => {
    return dict[lang] || dict.en;
  };

  const currentLeader = activeTab !== 'stun' ? leadersData[activeTab] : null;

  return (
    <div className="rocket-interactive-widget">
      {/* 1. TOP NAVIGATION TABS */}
      <div className="rocket-nav-tabs">
        <button
          type="button"
          className={`rocket-tab-btn tab-giovanni ${activeTab === 'giovanni' ? 'active' : ''}`}
          onClick={() => setActiveTab('giovanni')}
        >
          <span className="tab-dot dot-giovanni"></span>
          <span>{lang === 'cs' ? 'Šéf Giovanni' : lang === 'ja' ? 'ボス サカキ' : lang === 'ru' ? 'Джованни' : 'Boss Giovanni'}</span>
        </button>
        <button
          type="button"
          className={`rocket-tab-btn tab-sierra ${activeTab === 'sierra' ? 'active' : ''}`}
          onClick={() => setActiveTab('sierra')}
        >
          <span className="tab-dot dot-sierra"></span>
          <span>{lang === 'cs' ? 'Lídr Sierra' : lang === 'ja' ? 'シエラ' : lang === 'ru' ? 'Сиерра' : 'Leader Sierra'}</span>
        </button>
        <button
          type="button"
          className={`rocket-tab-btn tab-cliff ${activeTab === 'cliff' ? 'active' : ''}`}
          onClick={() => setActiveTab('cliff')}
        >
          <span className="tab-dot dot-cliff"></span>
          <span>{lang === 'cs' ? 'Lídr Cliff' : lang === 'ja' ? 'クリフ' : lang === 'ru' ? 'Клифф' : 'Leader Cliff'}</span>
        </button>
        <button
          type="button"
          className={`rocket-tab-btn tab-arlo ${activeTab === 'arlo' ? 'active' : ''}`}
          onClick={() => setActiveTab('arlo')}
        >
          <span className="tab-dot dot-arlo"></span>
          <span>{lang === 'cs' ? 'Lídr Arlo' : lang === 'ja' ? 'アルロ' : lang === 'ru' ? 'Арло' : 'Leader Arlo'}</span>
        </button>
        <button
          type="button"
          className={`rocket-tab-btn tab-stun ${activeTab === 'stun' ? 'active' : ''}`}
          onClick={() => setActiveTab('stun')}
        >
          <Zap size={14} className="tab-icon-zap" />
          <span>{lang === 'cs' ? '⚡ Stun Trik & Balóny' : lang === 'ja' ? '⚡ スタン硬直＆気球' : lang === 'ru' ? '⚡ Стан и Шары' : '⚡ 2s Stun Engine'}</span>
        </button>
      </div>

      {/* 2. LEADER CONTENT VIEW */}
      {currentLeader && (
        <div className="rocket-leader-panel">
          {/* Header Banner */}
          <div className="leader-banner-card">
            <div className="leader-badge-pill">
              <img src={currentLeader.radarIcon} alt="Radar" className="radar-mini-icon" />
              <span>{getLoc(currentLeader.radarType)}</span>
            </div>
            <h2 className="leader-name" style={{ color: currentLeader.avatarColor }}>
              {getLoc(currentLeader.name)}
            </h2>
            <div className="leader-title">{getLoc(currentLeader.title)}</div>
            <div className="leader-quote">{getLoc(currentLeader.quote)}</div>
          </div>

          {/* 3 Slot Matrix */}
          <div className="slots-grid-container">
            {/* Slot 1: Lead (Fixed / Catchable Shadow) */}
            <div className="slot-card slot-card-catchable">
              <div className="slot-card-header">
                <span className="slot-num-badge">SLOT 1</span>
                <span className="slot-type-label">
                  {lang === 'cs' ? 'Garantovaný Lead (Odchyt) ✨' : 
                   lang === 'ja' ? '確定初手（捕獲対象）✨' : 
                   lang === 'ru' ? 'Первый босс (Поимка) ✨' : 
                   'Guaranteed Lead (Catchable) ✨'}
                </span>
              </div>
              <div className="slot-pokemon-list">
                {currentLeader.slot1.map(poke => (
                  <div key={poke.name} className="poke-item-card">
                    <div className="poke-image-col">
                      <div className="shadow-flame-wrap">
                        <img 
                          src={poke.imageUrl || (poke.dexId ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${poke.dexId}.png` : getPokemonIconUrl(poke.name))} 
                          alt={poke.name} 
                          className="poke-artwork-img"
                        />
                        <Flame size={16} className="shadow-flame-icon" />
                      </div>
                      <span className="poke-name-label">{poke.name}</span>
                      {poke.canBeShiny && (
                        <span className="shiny-shadow-badge">✨ Shiny Shadow</span>
                      )}
                    </div>
                    <div className="poke-counters-col">
                      <div className="counters-title">
                        {lang === 'cs' ? 'Nejlepší countery (Pálení štítů):' : 'Best Shield-Breaker Counters:'}
                      </div>
                      <div className="counters-chips-wrap">
                        {poke.counters.map(c => (
                          <div key={c.name} className="counter-chip">
                            <img 
                              src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${c.dexId}.png`} 
                              alt={c.name} 
                              className="chip-img"
                            />
                            <div className="chip-details">
                              <span className="chip-name">{c.name}</span>
                              <span className="chip-move">{c.fastMove} + <strong>{c.chargedMove}</strong></span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Slot 2: Middle (Dynamic) */}
            <div className="slot-card">
              <div className="slot-card-header">
                <span className="slot-num-badge">SLOT 2</span>
                <span className="slot-type-label">
                  {lang === 'cs' ? 'Náhodný výběr (1 ze 3)' : 
                   lang === 'ja' ? 'ランダム選出（3種より1匹）' : 
                   lang === 'ru' ? 'Случайный выбор (1 из 3)' : 
                   'Dynamic Pool (1 of 3)'}
                </span>
              </div>
              <div className="slot-pokemon-list">
                {currentLeader.slot2.map(poke => (
                  <div key={poke.name} className="poke-item-card">
                    <div className="poke-image-col">
                      <div className="shadow-flame-wrap">
                        <img 
                          src={poke.imageUrl || (poke.dexId ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${poke.dexId}.png` : getPokemonIconUrl(poke.name))} 
                          alt={poke.name} 
                          className="poke-artwork-img"
                        />
                      </div>
                      <span className="poke-name-label">{poke.name}</span>
                    </div>
                    <div className="poke-counters-col">
                      <div className="counters-chips-wrap">
                        {poke.counters.map(c => (
                          <div key={c.name} className="counter-chip">
                            <img 
                              src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${c.dexId}.png`} 
                              alt={c.name} 
                              className="chip-img"
                            />
                            <div className="chip-details">
                              <span className="chip-name">{c.name}</span>
                              <span className="chip-move">{c.fastMove} + {c.chargedMove}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Slot 3: Boss Anchor / Legendary */}
            <div className="slot-card slot-card-boss">
              <div className="slot-card-header">
                <span className="slot-num-badge">SLOT 3</span>
                <span className="slot-type-label">
                  {activeTab === 'giovanni' ? 
                    (lang === 'cs' ? 'Stínový Legendární Boss' : 'Shadow Legendary Boss') : 
                    (lang === 'cs' ? 'Finální těžký tank' : 'Heavy Anchor Boss')}
                </span>
              </div>
              <div className="slot-pokemon-list">
                {currentLeader.slot3.map(poke => (
                  <div key={poke.name} className="poke-item-card">
                    <div className="poke-image-col">
                      <div className="shadow-flame-wrap boss-flame">
                        <img 
                          src={poke.imageUrl || (poke.dexId ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${poke.dexId}.png` : getPokemonIconUrl(poke.name))} 
                          alt={poke.name} 
                          className="poke-artwork-img"
                        />
                        <Flame size={18} className="shadow-flame-icon flame-legendary" />
                      </div>
                      <span className="poke-name-label">{poke.name}</span>
                    </div>
                    <div className="poke-counters-col">
                      <div className="counters-chips-wrap">
                        {poke.counters.map(c => (
                          <div key={c.name} className="counter-chip counter-chip-boss">
                            <img 
                              src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${c.dexId}.png`} 
                              alt={c.name} 
                              className="chip-img"
                            />
                            <div className="chip-details">
                              <span className="chip-name">{c.name}</span>
                              <span className="chip-move">{c.fastMove} + <strong>{c.chargedMove}</strong></span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dream Team 3-Pokemon Composition */}
          <div className="dream-team-card">
            <div className="dream-team-header">
              <Swords size={18} className="dream-team-icon" />
              <h3>
                {lang === 'cs' ? 'Doporučená univerzální sestava 3 Pokémonů (Tým snů)' : 
                 lang === 'ja' ? '最適攻略おすすめ3体パーティ編成' : 
                 lang === 'ru' ? 'Рекомендуемый сетап из 3 покемонов' : 
                 'Recommended Universal 3-Pokémon Lineup'}
              </h3>
            </div>
            <div className="dream-team-grid">
              <div className="dream-slot">
                <span className="dream-slot-tag">{lang === 'cs' ? '1. Pozice (Lead)' : 'Slot 1 (Lead)'}</span>
                <img 
                  src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${currentLeader.bestTeamRecommendation.lead.dexId}.png`} 
                  alt={currentLeader.bestTeamRecommendation.lead.name}
                  className="dream-poke-img" 
                />
                <span className="dream-poke-name">{currentLeader.bestTeamRecommendation.lead.name}</span>
                <span className="dream-poke-role">{getLoc(currentLeader.bestTeamRecommendation.lead.role)}</span>
              </div>
              <div className="dream-slot">
                <span className="dream-slot-tag">{lang === 'cs' ? '2. Pozice (Shield Burn)' : 'Slot 2 (Shield Burn)'}</span>
                <img 
                  src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${currentLeader.bestTeamRecommendation.shieldBreaker.dexId}.png`} 
                  alt={currentLeader.bestTeamRecommendation.shieldBreaker.name}
                  className="dream-poke-img" 
                />
                <span className="dream-poke-name">{currentLeader.bestTeamRecommendation.shieldBreaker.name}</span>
                <span className="dream-poke-role">{getLoc(currentLeader.bestTeamRecommendation.shieldBreaker.role)}</span>
              </div>
              <div className="dream-slot">
                <span className="dream-slot-tag">{lang === 'cs' ? '3. Pozice (Anchor / Finisher)' : 'Slot 3 (Anchor / Finisher)'}</span>
                <img 
                  src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${currentLeader.bestTeamRecommendation.anchor.dexId}.png`} 
                  alt={currentLeader.bestTeamRecommendation.anchor.name}
                  className="dream-poke-img" 
                />
                <span className="dream-poke-name">{currentLeader.bestTeamRecommendation.anchor.name}</span>
                <span className="dream-poke-role">{getLoc(currentLeader.bestTeamRecommendation.anchor.role)}</span>
              </div>
            </div>
          </div>

          {/* Bottom Tactical Pro Tip */}
          <div className="leader-strategy-strip">
            <Zap size={18} className="strategy-strip-icon" />
            <div className="strategy-strip-text">{getLoc(currentLeader.strategyTip)}</div>
          </div>
        </div>
      )}

      {/* 3. STUN MECHANIC & BALLOONS ENGINE TAB */}
      {activeTab === 'stun' && (
        <div className="rocket-stun-panel">
          <div className="stun-hero-header">
            <Zap size={26} className="stun-hero-icon" />
            <h2>
              {lang === 'cs' ? 'Mechanika 2,5sekundového omráčení (Stun Lock) & Rakeťácké balóny' : 
               lang === 'ja' ? '2.5秒間の硬直時間（スタンループ）＆ロケット団気球仕様' : 
               lang === 'ru' ? 'Механика 2.5-секундного оглушения (Stun Lock) и Шары' : 
               'The 2.5-Second Stun Lock Engine & Balloon Rotation'}
            </h2>
          </div>

          <div className="stun-content-grid">
            {/* Interactive Stun Simulator */}
            <div className="stun-sim-card">
              <h3>
                <Timer size={18} />
                {lang === 'cs' ? 'Interaktivní simulátor Stun efektu' : 'Interactive Stun Simulator'}
              </h3>
              <p>
                {lang === 'cs' ? 'Vyzkoušejte si, jak dlouhé je 2,5sekundové okno, během kterého soupeř po Charged útoku nebo swapu vůbec neútočí:' : 
                 'Simulate how long the 2.5-second freeze window lasts after any charged move or swap:'}
              </p>

              <div className="stun-timer-display">
                <div className={`stun-meter-ring ${isStunSimActive ? 'active' : ''}`}>
                  <span className="stun-timer-value">
                    {isStunSimActive ? `${stunTimeLeft.toFixed(1)}s` : '2.5s'}
                  </span>
                  <span className="stun-timer-state">
                    {isStunSimActive ? (
                      <span className="badge-frozen">❄️ {lang === 'cs' ? 'PROTIVNÍK NEÚTOČÍ!' : 'AI FROZEN!'}</span>
                    ) : (
                      <span className="badge-ready">{lang === 'cs' ? 'Připraveno ke spuštění' : 'Ready'}</span>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  className={`stun-trigger-btn ${isStunSimActive ? 'btn-running' : ''}`}
                  onClick={handleStartStunSim}
                  disabled={isStunSimActive}
                >
                  <RotateCcw size={16} />
                  <span>
                    {isStunSimActive ? 
                      (lang === 'cs' ? 'Stun aktivní...' : 'Stun running...') : 
                      (lang === 'cs' ? 'Spustit simulaci Charged útoku / Swapu' : 'Simulate Charged Attack / Swap')}
                  </span>
                </button>
              </div>

              <div className="stun-calc-note">
                <Info size={14} />
                <span>
                  {lang === 'cs' ? 'Během těchto 2,5 s stihnete 3–4 Fast útoky (např. Counter nebo Mud Shot) a vygenerujete až 30 energie zcela bez poškození!' : 
                   'During these 2.5 seconds, you gain 3–4 free fast attacks (Counter / Mud Shot), generating up to 30 energy without taking a single hit!'}
                </span>
              </div>
            </div>

            {/* Balloon Spawn Timers Card */}
            <div className="balloon-schedule-card">
              <h3>
                <Clock size={18} />
                {lang === 'cs' ? 'Časový rozvrh balónů (6hodinová okna)' : 'Rocket Balloon Schedule (6-Hour Windows)'}
              </h3>
              <p>
                {lang === 'cs' ? 'Horkovzdušný balón přiletí při prvním otevření mapy v těchto 4 denních oknech:' : 
                 'Balloons spawn upon opening the game within these 4 daily timeframes:'}
              </p>

              <div className="balloon-times-grid">
                <div className="balloon-time-slot">
                  <span className="balloon-window-badge">Okno 1</span>
                  <span className="balloon-hour">00:00 – 05:59</span>
                  <span className="balloon-desc">{lang === 'cs' ? 'Noční balón' : 'Night spawn'}</span>
                </div>
                <div className="balloon-time-slot">
                  <span className="balloon-window-badge">Okno 2</span>
                  <span className="balloon-hour">06:00 – 11:59</span>
                  <span className="balloon-desc">{lang === 'cs' ? 'Ranní balón' : 'Morning spawn'}</span>
                </div>
                <div className="balloon-time-slot">
                  <span className="balloon-window-badge">Okno 3</span>
                  <span className="balloon-hour">12:00 – 17:59</span>
                  <span className="balloon-desc">{lang === 'cs' ? 'Odpolední balón' : 'Afternoon spawn'}</span>
                </div>
                <div className="balloon-time-slot">
                  <span className="balloon-window-badge">Okno 4</span>
                  <span className="balloon-hour">18:00 – 23:59</span>
                  <span className="balloon-desc">{lang === 'cs' ? 'Večerní balón' : 'Evening spawn'}</span>
                </div>
              </div>

              <div className="radar-math-pill">
                <Award size={15} />
                <span>
                  {lang === 'cs' ? 'Porážka 6 Gruntů = 1 Rocket Radar. Vypnutím radaru v batohu přinutíte balón spawnout běžného Grunta namísto Lídra.' : 
                   '6 Grunts = 1 Rocket Radar. Unequipping the radar forces balloons to spawn Grunts instead of Leaders.'}
                </span>
              </div>
            </div>
          </div>

          {/* Rocket Search Strings Box */}
          <div className="rocket-strings-box">
            <h3>
              <Copy size={18} />
              {lang === 'cs' ? 'Užitečné vyhledávací filtry pro inventář Pokémonů' : 'Essential In-Game Search Filters'}
            </h3>
            <div className="strings-grid">
              <div className="string-item">
                <div className="string-info">
                  <span className="string-label">{lang === 'cs' ? 'Odstranění Frustration (Takeover Event)' : 'Frustration Removal (Takeover)'}</span>
                  <code className="string-code">shadow&@frustration</code>
                </div>
                <button 
                  type="button" 
                  className={`string-copy-btn ${copiedQuery === 'frust' ? 'copied' : ''}`}
                  onClick={() => handleCopySearch('shadow&@frustration', 'frust')}
                >
                  {copiedQuery === 'frust' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedQuery === 'frust' ? (lang === 'cs' ? 'Zkopírováno' : 'Copied') : (lang === 'cs' ? 'Kopírovat' : 'Copy')}</span>
                </button>
              </div>

              <div className="string-item">
                <div className="string-info">
                  <span className="string-label">{lang === 'cs' ? 'Nejlepší 3★ a 4★ Shadow Pokémoni' : 'Top 3-Star & 4-Star Shadows'}</span>
                  <code className="string-code">shadow&!purified&3*,4*</code>
                </div>
                <button 
                  type="button" 
                  className={`string-copy-btn ${copiedQuery === '34star' ? 'copied' : ''}`}
                  onClick={() => handleCopySearch('shadow&!purified&3*,4*', '34star')}
                >
                  {copiedQuery === '34star' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedQuery === '34star' ? (lang === 'cs' ? 'Zkopírováno' : 'Copied') : (lang === 'cs' ? 'Kopírovat' : 'Copy')}</span>
                </button>
              </div>

              <div className="string-item">
                <div className="string-info">
                  <span className="string-label">{lang === 'cs' ? 'Levné čištění za 1 000 Stardustu' : 'Cheap 1,000 Stardust Purify'}</span>
                  <code className="string-code">shadow&13,16,19,41,129,304</code>
                </div>
                <button 
                  type="button" 
                  className={`string-copy-btn ${copiedQuery === 'cheap' ? 'copied' : ''}`}
                  onClick={() => handleCopySearch('shadow&13,16,19,41,129,304', 'cheap')}
                >
                  {copiedQuery === 'cheap' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedQuery === 'cheap' ? (lang === 'cs' ? 'Zkopírováno' : 'Copied') : (lang === 'cs' ? 'Kopírovat' : 'Copy')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
