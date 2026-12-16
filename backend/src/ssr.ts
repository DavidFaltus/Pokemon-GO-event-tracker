import * as cheerio from 'cheerio';
import { EventData, SpecialEventDetails, ScrapedRaidBoss, RocketMember } from './types';
import { CANONICAL_RAID_TIER_ORDER, sortRaidBossesDescending } from './ingest/enrichmentPipelines';
import { isProhibitedAssetUrl } from './assets/assetResolver';

const DEFAULT_OG_IMAGE_URL = 'https://pogoevents.app/logo-banner.jpg';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

export function escapeAttr(value: unknown): string {
  return escapeHtml(value);
}

export function sanitizeSsrImageUrl(rawUrl?: unknown): string {
  if (typeof rawUrl !== 'string') return DEFAULT_OG_IMAGE_URL;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\s"'<>\\]/.test(trimmed)) return DEFAULT_OG_IMAGE_URL;
  if (isProhibitedAssetUrl(trimmed)) return DEFAULT_OG_IMAGE_URL;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) return DEFAULT_OG_IMAGE_URL;
    return `https://pogoevents.app${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return DEFAULT_OG_IMAGE_URL;
    if (parsed.username || parsed.password) return DEFAULT_OG_IMAGE_URL;
    if (isProhibitedAssetUrl(parsed.toString())) return DEFAULT_OG_IMAGE_URL;
    return parsed.toString();
  } catch {
    return DEFAULT_OG_IMAGE_URL;
  }
}

export type Language = 'cs' | 'en' | 'ja' | 'ru';

export interface RouteTarget {
  type: 'home' | 'events' | 'event-detail' | 'pokemon-detail' | 'rankings' | 'ranking-category' | 'types' | 'raids' | 'raid-counters' | 'rocket' | 'rocket-leader' | 'guides' | 'guide-detail' | 'friends' | 'ditto' | 'eggs' | 'filter' | 'download';
  lang: Language;
  canonicalPath: string;
  param?: string;
  subParam?: string;
}

interface BotTranslations {
  title: string;
  description: string;
  h1: string;
  intro: string;
  events: string;
  raids: string;
  rocket: string;
  ditto: string;
  eggs: string;
  rankings: string;
  filter: string;
  active: string;
  upcoming: string;
  ends: string;
  starts: string;
  noEvents: string;
  noRaids: string;
  noRocket: string;
  bonuses: string;
  debuts: string;
  spawns: string;
  eggTitle: string;
  research: string;
  counters: string;
  weaknesses: string;
  shinyAvailable: string;
  reward: string;
  worthGrinding: string;
  lineup: string;
  viewDetails: string;
  privacyPolicy: string;
  rightsReserved: string;
  guidesHeading: string;
  raidsGuideText: string;
  rocketGuideText: string;
}

const botTranslations: Record<Language, BotTranslations> = {
  en: {
    title: "Pokémon GO Event Tracker - Active Events, Raids, Rocket & Guides",
    description: "Track live and upcoming Pokémon GO events, raid bosses, Team GO Rocket lineups, egg hatches, Ditto disguises, and PvP rankings in real time.",
    h1: "Pokémon GO Event Tracker",
    intro: "Welcome to the ultimate Pokémon GO Event Tracker. Access live event schedules, countdowns, raid boss counters, Team GO Rocket guides, egg hatch pools, and search filters.",
    events: "Events & Timers",
    raids: "Raid Bosses & Counters",
    rocket: "Team GO Rocket Lineups",
    ditto: "Ditto Disguises",
    eggs: "Egg Hatch Pools",
    rankings: "PvP & Raid Rankings",
    filter: "Search Filter Generator",
    active: "Active Now",
    upcoming: "Upcoming",
    ends: "Ends",
    starts: "Starts",
    noEvents: "No events active or upcoming.",
    noRaids: "No raid boss information available right now.",
    noRocket: "No Rocket lineup information available right now.",
    bonuses: "Event Bonuses",
    debuts: "Debuts & New Releases",
    spawns: "Wild Spawns",
    eggTitle: "Egg Hatches",
    research: "Field Research Tasks",
    counters: "Best Counters",
    weaknesses: "Type Weaknesses",
    shinyAvailable: "Shiny Available",
    reward: "Reward",
    worthGrinding: "High Priority",
    lineup: "Battle Lineup",
    viewDetails: "View Full Event Details",
    privacyPolicy: "Privacy Policy & Terms",
    rightsReserved: "All rights reserved. Not affiliated with Niantic, Inc. or Nintendo.",
    guidesHeading: "Pokémon GO Guides & Tips",
    raidsGuideText: "Defeating Raid Bosses efficiently requires utilizing Super Effective type matchups and Mega Evolutions. Coordinate with local communities or remote raid apps during Raid Hours to secure Legendary and Mythical Pokémon with exclusive moves.",
    rocketGuideText: "Team GO Rocket Leaders Arlo, Cliff, and Sierra use rotated Shadow lineups. Defeat them to receive Rocket Radar components, encounter high-IV Shadow Pokémon, and face Boss Giovanni for Legendary Shadow encounters."
  },
  cs: {
    title: "Pokémon GO Event Tracker - Živé události, Raidy, Rakeťáci & Průvodce",
    description: "Sledujte aktuální a nadcházející události v Pokémon GO, raid bossy, sestavy Team GO Rocket, líhnutí z vajec, maskování Ditto a PvP žebříčky v reálném čase.",
    h1: "Pokémon GO Event Tracker",
    intro: "Vítejte v přehledném sledovači událostí Pokémon GO. Získejte přehled o živých a nadcházejících událostech, doporučených protihráčích na raid bossy, sestavách Rakeťáků a herních bonusech.",
    events: "Události & Odpočty",
    raids: "Raid Bossi & Counters",
    rocket: "Sestavy Team GO Rocket",
    ditto: "Ditto Maskování",
    eggs: "Líhnutí z vajec",
    rankings: "PvP & Raid Žebříčky",
    filter: "Generátor vyhledávacích filtrů",
    active: "Právě probíhá",
    upcoming: "Nadcházející",
    ends: "Končí",
    starts: "Začíná",
    noEvents: "Momentálně nejsou žádné aktivní ani nadcházející události.",
    noRaids: "Žádné informace o raid bossech.",
    noRocket: "Žádné informace o sestavách Rakeťáků.",
    bonuses: "Eventové bonusy",
    debuts: "Debuty a noví Pokémoni",
    spawns: "Divocí Pokémoni (Wild Spawns)",
    eggTitle: "Líhnutí z vajec (Eggs)",
    research: "Terénní výzkum (Field Research)",
    counters: "Doporučení protihráči (Counters)",
    weaknesses: "Slabosti Pokémona",
    shinyAvailable: "Možnost Shiny verze",
    reward: "Odměna",
    worthGrinding: "Vysoká priorita",
    lineup: "Sestava pro souboj",
    viewDetails: "Zobrazit detail události",
    privacyPolicy: "Ochrana soukromí a podmínky",
    rightsReserved: "Všechna práva vyhrazena. Aplikace není spjata s Niantic, Inc. ani Nintendo.",
    guidesHeading: "Návody a strategie pro Pokémon GO",
    raidsGuideText: "Pro rychlé poražení Raid Bossů používejte správné typové slabosti a Mega evoluce. Během Raid Hours (Raidových hodin) využívejte koordinaci s komunitou pro získání Legendárních Pokémonů s exkluzivními útoky.",
    rocketGuideText: "Lídři Team GO Rocket (Arlo, Cliff, Sierra) obměňují své Shadow Pokémony. Jejich poražením získáte přístup k Bossi Giovannimu a šanci chytit vzácné Shadow Pokémony."
  },
  ja: {
    title: "Pokémon GO イベントトラッカー - イベント、レイド、ロケット団 & ガイド",
    description: "Pokémon GOのイベント、レイドボス、GOロケット団の編成、タマゴ孵化、メタモン、PvPランキングをリアルタイムで確認できます。",
    h1: "Pokémon GO イベントトラッカー",
    intro: "Pokémon GOのイベントトラッカーへようこそ。開催中および今後のイベント、レイドボスの対策、ロケット団の対策ガイド、ボーナス情報を一目で確認できます。",
    events: "イベント & タイマー",
    raids: "レイドボス & 対策",
    rocket: "GOロケット団編成",
    ditto: "メタモンのへんしん姿",
    eggs: "タマゴ孵化一覧",
    rankings: "PvP & レイドランキング",
    filter: "検索フィルター作成",
    active: "開催中",
    upcoming: "まもなく開始",
    ends: "終了:",
    starts: "開始:",
    noEvents: "現在開催中または予定されているイベントはありません。",
    noRaids: "レイドボスの情報はありません。",
    noRocket: "ロケット団の情報はありません。",
    bonuses: "イベントボーナス",
    debuts: "新登場ポケモン",
    spawns: "野生での出現",
    eggTitle: "タマゴ孵化",
    research: "フィールドリサーチタスク",
    counters: "対策ポケモン",
    weaknesses: "タイプ弱点",
    shinyAvailable: "色違い出現可能性あり",
    reward: "報酬",
    worthGrinding: "おすすめ",
    lineup: "手持ちポケモン",
    viewDetails: "イベントの詳細を見る",
    privacyPolicy: "プライバシーポリシー & 利用規約",
    rightsReserved: "All rights reserved. Niantic, Inc. または 任天堂 との提携はありません。",
    guidesHeading: "Pokémon GO ガイド & 攻略情報",
    raidsGuideText: "レイドボスを効率よく倒すには、弱点タイプやメガシンカの活用が重要です。レイドアワーを活用して伝説のポケモンをゲットしましょう。",
    rocketGuideText: "GOロケット団のリーダー（アルロ、クリフ、シエラ）の手持ちポケモンを対策し、サカキとのバトルに備えましょう。"
  },
  ru: {
    title: "Трекер событий Pokémon GO - События, Рейды, Команда R и Руководства",
    description: "Отслеживайте текущие и предстоящие события Pokémon GO, боссов рейдов, составы Команды R, вылупление яиц и маскировки Дитто в реальном времени.",
    h1: "Трекер событий Pokémon GO",
    intro: "Добро пожаловать в трекер событий Pokémon GO. Здесь вы найдете актуальную информацию о внутриигровых событиях, контр-покемонах для рейдов и битвах с Командой R.",
    events: "События и таймеры",
    raids: "Боссы рейдов и контр-покемоны",
    rocket: "Составы Команды GO Rocket",
    ditto: "Маскировки Дитто",
    eggs: "Вылупление яиц",
    rankings: "Рейтинги PvP и рейдов",
    filter: "Генератор фильтров",
    active: "Активно",
    upcoming: "Предстоит",
    ends: "Заканчивается",
    starts: "Начинается",
    noEvents: "Нет активных или предстоящих событий.",
    noRaids: "Информация о боссах рейдов недоступна.",
    noRocket: "Информация о составах Команды R недоступна.",
    bonuses: "Бонусы события",
    debuts: "Дебюты и новые покемоны",
    spawns: "Покемоны в дикой природе",
    eggTitle: "Яйца",
    research: "Полевые исследования",
    counters: "Контр-покемоны",
    weaknesses: "Уязвимости",
    shinyAvailable: "Может быть сияющим",
    reward: "Награда",
    worthGrinding: "Высокий приоритет",
    lineup: "Состав битвы",
    viewDetails: "Подробности события",
    privacyPolicy: "Политика конфиденциальности",
    rightsReserved: "Все права защищены. Не связано с Niantic, Inc. или Nintendo.",
    guidesHeading: "Руководства и советы Pokémon GO",
    raidsGuideText: "Эффективная победа над боссами рейдов требует использования суперэффективных атак и Мега-эволюций. Координируйтесь во время Часа Рейдов.",
    rocketGuideText: "Лидеры Команды R (Арло, Клифф, Сиерра) меняют своих Shadow покемонов. Победите их, чтобы сразиться с Боссом Джованни."
  }
};

export function extractSpaScriptTags(spaShell: string): string[] {
  if (!spaShell) return [];
  const $ = cheerio.load(spaShell);
  const tags: string[] = [];
  $('script[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src === undefined) return;
    if ($(el).text().length > 0) return;
    const outerHtml = $.html(el);
    if (outerHtml) tags.push(outerHtml);
  });
  return tags;
}

export function generate404Html(lang: Language): string {
  const isCs = lang === 'cs';
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${isCs ? '404 - Stránka nenalezena' : '404 - Page Not Found'} | Pokémon GO Event Tracker</title>
  <meta name="robots" content="noindex, nofollow">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body {
      background-color: #0b0c10;
      color: #c5c6c7;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
      text-align: center;
    }
    h1 { font-size: 4rem; color: #66fcf1; margin: 0 0 10px 0; }
    p { font-size: 1.2rem; margin-bottom: 25px; }
    .btn {
      background: #45a29e;
      color: #fff;
      padding: 12px 24px;
      border-radius: 8px;
      text-decoration: none;
      font-weight: bold;
      transition: background 0.2s;
    }
    .btn:hover { background: #66fcf1; color: #000; }
  </style>
</head>
<body>
  <h1>404</h1>
  <p>${isCs ? 'Omlouváme se, ale tato stránka neexistuje nebo byla přesunuta.' : 'Sorry, the requested page does not exist or has been moved.'}</p>
  <a href="/${lang}" class="btn">${isCs ? 'Zpět na hlavní stránku' : 'Back to Home'}</a>
</body>
</html>`;
}

export async function generateBotHtml(
  target: RouteTarget,
  events: any[],
  raids: any[],
  rocket: any,
  getDetails: (eventId: string) => SpecialEventDetails | null,
  guides: any[] = []
): Promise<string> {
  const { lang, type, canonicalPath, param } = target;
  const t = botTranslations[lang] || botTranslations.en;
  
  // Format current date
  const nowStr = new Date().toLocaleDateString(lang === 'cs' ? 'cs-CZ' : 'en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  const canonicalUrl = `https://pogoevents.app${canonicalPath}`;
  // Extract path suffix after /:lang for hreflang matching
  const pathSuffix = canonicalPath.replace(/^\/(cs|en|ja|ru)\b/, '');

  let pageTitle = t.title;
  let pageDesc = t.description;
  let targetEvent: any = null;

  if (type === 'event-detail' && param) {
    targetEvent = events.find(e => e.eventID === param);
    if (targetEvent) {
      pageTitle = `${targetEvent.name} | Pokémon GO Event Tracker`;
      pageDesc = `${targetEvent.name} (${new Date(targetEvent.start).toLocaleDateString()} – ${new Date(targetEvent.end).toLocaleDateString()}) — Spawns, bonuses, raids, and research details.`;
    }
  } else if (type === 'pokemon-detail' && param) {
    pageTitle = `Pokémon #${param} - Stats, Best Moves & Max CP | Pokémon GO`;
    pageDesc = `Complete Pokémon GO stats, best fast and charged movesets, max CP values, and raid counters for Pokémon #${param}.`;
  } else if (type === 'rankings') {
    pageTitle = lang === 'cs' ? 'PvP & PvE Žebříčky Pokémonů | Pokémon GO' : 'PvP & PvE Pokémon Rankings | Pokémon GO';
    pageDesc = lang === 'cs' ? 'Kompletní žebříčky PvP Pokémonů pro Great, Ultra a Master League a nejlepší útočníci do raidů.' : 'Complete PvP & PvE Pokémon tier lists and rankings for Pokémon GO.';
  } else if (type === 'ranking-category' && param) {
    const cleanCat = param.replace(/-/g, ' ').toUpperCase();
    pageTitle = `${cleanCat} - Rankings & Tier List | Pokémon GO`;
    pageDesc = `Top ranked Pokémon for ${cleanCat} in Pokémon GO with optimal movesets and stats.`;
  } else if (type === 'raids') {
    pageTitle = lang === 'cs' ? 'Aktuální Raid Bossi & Přehled Counterů | Pokémon GO' : 'Current Raid Bosses & Counters Guide | Pokémon GO';
    pageDesc = lang === 'cs' ? 'Aktuální 1, 3, 5-star, Mega a Shadow raid bossi v Pokémon GO s nejlepšími counters.' : 'Active raid bosses in Pokémon GO with top counters and weaknesses.';
  } else if (type === 'raid-counters' && param) {
    const cleanBoss = param.replace(/-counters$/i, '').replace(/-/g, ' ').toUpperCase();
    pageTitle = `${cleanBoss} Raid Counters & Weaknesses | Pokémon GO`;
    pageDesc = `Best raid counters, weaknesses, 100% IV CP chart, and guide to defeat ${cleanBoss} in Pokémon GO.`;
  } else if (type === 'rocket') {
    pageTitle = lang === 'cs' ? 'Team GO Rocket Sestavy & Průvodce | Pokémon GO' : 'Team GO Rocket Lineups & Counters | Pokémon GO';
    pageDesc = lang === 'cs' ? 'Sestavy Giovanniho, lídrů (Cliff, Sierra, Arlo) a hlášky řadových Rakeťáků.' : 'Complete Team GO Rocket guide with Giovanni, Leaders, and Grunts lineups.';
  } else if (type === 'rocket-leader' && param) {
    const leaderName = param.toUpperCase();
    pageTitle = `${leaderName} Lineup & Counters Guide | Pokémon GO`;
    pageDesc = `How to beat Team GO Rocket Leader ${leaderName} in Pokémon GO with optimal counter lineups.`;
  } else if (type === 'types' && param) {
    const typeName = param.toUpperCase();
    pageTitle = `${typeName} Type - Weakness & Counters Guide | Pokémon GO`;
    pageDesc = `${typeName} type weakness, resistance chart, and best attackers in Pokémon GO.`;
  } else if (type === 'friends') {
    pageTitle = lang === 'cs'
      ? '👥 Pokémon GO Přátelé & Trainer Kódy (2026) – Vivillon dárky & Remote Raidy'
      : '👥 Pokémon GO Friend Codes & Matchmaker (2026) – Vivillon Gifts & Remote Raids';
    pageDesc = lang === 'cs'
      ? 'Najděte aktivní přátele v Pokémon GO pro výměnu dárků, sběr všech 18 vzorů Vivillona, XP grind na Best Friends a pozvánky na Remote Raidy.'
      : 'Find active Pokémon GO trainer friend codes for Vivillon postcards, XP grinding to Best Friends, and Remote Raid invites.';
  } else if (type === 'guides') {
    const titles: Record<Language, string> = {
      cs: 'Pokémon GO Strategické Průvodce & Návody (2026) | PoGo Events',
      en: 'Pokémon GO Strategy Guides & Tutorials (2026) | PoGo Events',
      ja: 'Pokémon GO 攻略ガイド・戦略マニュアル一覧 (2026) | PoGo Events',
      ru: 'Стратегические гайды и руководства Pokémon GO (2026) | PoGo Events',
    };
    const descriptions: Record<Language, string> = {
      cs: 'Detailní návody pro Pokémon GO: jak porazit Giovanniho a lídry Team GO Rocket, nejlepší countery na Raidy, líhnutí vajec, maskování Ditto, Stardust pokémoni a 100% IV hodnoty.',
      en: 'In-depth Pokémon GO strategy guides: defeating Team GO Rocket Leaders & Giovanni, best Raid counters, Egg hatching pools, Ditto disguises, extra Stardust Pokémon, and 100% IV charts.',
      ja: 'Pokémon GOの詳細攻略ガイド：GOロケット団（サカキ・リーダー）対策、最強レイド対策、タマゴ孵化一覧、メタモン変装、ほしのすなボーナス、100% IV早見表。',
      ru: 'Подробные гайды по Pokémon GO: как победить Джованни и лидеров Команды R, лучшие контр-покемоны для рейдов, вылупление яиц, маскировки Дитто и бонусная звездная пыль.',
    };
    pageTitle = titles[lang] || titles.en;
    pageDesc = descriptions[lang] || descriptions.en;
  } else if (type === 'guide-detail' && param) {
    const guide = guides.find((g: any) => g.slug === param);
    if (guide) {
      const gTitle = (guide.title && (guide.title[lang] || guide.title.cs || guide.title.en)) || guide.slug;
      const gSubtitle = (guide.subtitle && (guide.subtitle[lang] || guide.subtitle.cs || guide.subtitle.en)) || '';
      pageTitle = `${gTitle} | Pokémon GO Guide`;
      pageDesc = gSubtitle || `Detailní návod pro Pokémon GO: ${gTitle}. Strategie, tipy a doporučení.`;
    } else {
      pageTitle = `Pokémon GO Guide | PoGo Events`;
      pageDesc = `Strategic Pokémon GO guide and tutorial.`;
    }
  }

  let mainContentHtml = '';

  if (type === 'guide-detail' && param) {
    const guide = guides.find((g: any) => g.slug === param);
    if (guide) {
      const gTitle = (guide.title && (guide.title[lang] || guide.title.cs || guide.title.en)) || guide.slug;
      const gSubtitle = (guide.subtitle && (guide.subtitle[lang] || guide.subtitle.cs || guide.subtitle.en)) || '';
      const gCategory = (guide.category && (guide.category[lang] || guide.category.cs || guide.category.en)) || 'Guide';
      
      let sectionsHtml = '';
      if (Array.isArray(guide.sections)) {
        sectionsHtml = guide.sections.map((sec: any) => {
          const sHeading = sec.heading ? (sec.heading[lang] || sec.heading.cs || sec.heading.en) : '';
          const sContent = sec.content ? (sec.content[lang] || sec.content.cs || sec.content.en) : '';
          const sTips = sec.tips ? (sec.tips[lang] || sec.tips.cs || sec.tips.en || []) : [];
          const sPokemon = Array.isArray(sec.pokemon) ? sec.pokemon : [];

          const paragraphs = (sContent || '').split('\n').filter((p: string) => p.trim()).map((p: string) => `<p>${escapeHtml(p.trim())}</p>`).join('');

          let tipsHtml = '';
          if (Array.isArray(sTips) && sTips.length > 0) {
            tipsHtml = `
              <div class="tips-box" style="background: rgba(168, 85, 247, 0.1); border-left: 3px solid #a855f7; padding: 12px 16px; margin: 16px 0; border-radius: 6px;">
                <h4 style="margin: 0 0 8px 0; color: #c084fc;">💡 ${lang === 'cs' ? 'Tipy pro maximální efektivitu' : 'Pro Tips'}</h4>
                <ul style="margin: 0; padding-left: 20px;">
                  ${sTips.map((tip: string) => `<li>${escapeHtml(tip)}</li>`).join('')}
                </ul>
              </div>
            `;
          }

          let pokeChips = '';
          if (sPokemon.length > 0) {
            pokeChips = `
              <div style="display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0;">
                ${sPokemon.map((pName: string) => `<span style="background: rgba(255,255,255,0.08); padding: 3px 8px; border-radius: 6px; font-size: 0.85rem;">✨ ${escapeHtml(pName)}</span>`).join('')}
              </div>
            `;
          }

          return `
            <section class="guide-section" style="margin-top: 30px;">
              <h2>${escapeHtml(sHeading)}</h2>
              ${pokeChips}
              <div class="article-text">${paragraphs}</div>
              ${tipsHtml}
            </section>
          `;
        }).join('');
      }

      mainContentHtml = `
        <article class="guide-article-view">
          <p><a href="/${lang}/guides" style="color: var(--accent-color); font-weight: bold;">&larr; ${lang === 'cs' ? 'Zpět na všechny průvodce' : 'Back to all guides'}</a></p>
          <div class="guide-hero" style="background: var(--card-bg); border: 1px solid var(--border-color); border-radius: 12px; padding: 24px; margin: 20px 0;">
            <span style="color: #a855f7; font-weight: bold; font-size: 0.85rem; text-transform: uppercase;">${escapeHtml(gCategory)}</span>
            <h1 style="font-size: 2rem; margin: 10px 0;">${escapeHtml(gTitle)}</h1>
            ${gSubtitle ? `<p style="font-size: 1.1rem; color: #cbd5e1; margin-bottom: 16px;">${escapeHtml(gSubtitle)}</p>` : ''}
            <div style="font-size: 0.85rem; color: #94a3b8; display: flex; gap: 15px; flex-wrap: wrap;">
              <span>👤 ${escapeHtml(guide.author || 'PoGo Events Team')}</span>
              <span>⏱️ ${escapeHtml(guide.readTime || '8 min')}</span>
              <span>📅 ${escapeHtml(guide.updatedAt || '2026')}</span>
            </div>
          </div>
          ${sectionsHtml}
        </article>
      `;
    }
  } else if (type === 'guides') {
    mainContentHtml = `
      <section class="guides-catalog">
        <h2>${escapeHtml(t.guidesHeading)}</h2>
        <div class="guides-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; margin-top: 20px;">
          ${guides.map((g: any) => {
            const gTitle = (g.title && (g.title[lang] || g.title.cs || g.title.en)) || g.slug;
            const gSubtitle = (g.subtitle && (g.subtitle[lang] || g.subtitle.cs || g.subtitle.en)) || '';
            const gCategory = (g.category && (g.category[lang] || g.category.cs || g.category.en)) || 'Guide';
            const safeSlug = encodeURIComponent(String(g.slug || ''));
            return `
              <div class="guide-card" style="background: var(--card-bg); border: 1px solid var(--border-color); border-radius: 12px; padding: 18px; display: flex; flex-direction: column;">
                <span style="font-size: 0.75rem; color: #a855f7; font-weight: bold; text-transform: uppercase;">${escapeHtml(gCategory)}</span>
                <h3 style="margin: 8px 0; font-size: 1.15rem;"><a href="/${lang}/guides/${escapeAttr(safeSlug)}" style="color: #ffffff; text-decoration: none;">${escapeHtml(gTitle)}</a></h3>
                <p style="font-size: 0.9rem; color: var(--text-color); flex: 1; margin: 0 0 12px 0;">${escapeHtml(gSubtitle)}</p>
                <div style="font-size: 0.8rem; color: #888; display: flex; justify-content: space-between; align-items: center;">
                  <span>⏱️ ${escapeHtml(g.readTime || '8 min')}</span>
                  <a href="/${lang}/guides/${escapeAttr(safeSlug)}" style="color: var(--accent-color); font-weight: bold;">Číst &rarr;</a>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  } else {
    // Process Events
    const now = Date.now();
    let sortedEvents = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    
    if (targetEvent) {
      sortedEvents = [targetEvent, ...sortedEvents.filter(e => e.eventID !== param)];
    }

    let eventsHtml = '';
    if (sortedEvents.length === 0) {
      eventsHtml = `<p class="empty-state">${t.noEvents}</p>`;
    } else {
      sortedEvents.forEach(event => {
        const startMs = new Date(event.start).getTime();
        const endMs = new Date(event.end).getTime();
        const isActive = now >= startMs && now <= endMs;
        const isUpcoming = now < startMs;
        
        if (now > endMs && event.eventID !== param) return;

        const statusLabel = isActive ? t.active : isUpcoming ? t.upcoming : (lang === 'cs' ? 'Ukončeno' : 'Ended');
        const timeLabel = isActive 
          ? `${t.ends}: ${new Date(event.end).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US')}`
          : `${t.starts}: ${new Date(event.start).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US')}`;

        const safeEventId = encodeURIComponent(String(event.eventID || ''));
        const eventUrl = `/${lang}/events/${safeEventId}`;

        eventsHtml += `
        <article class="event-card ${isActive ? 'active-card' : 'upcoming-card'}" id="event-${escapeAttr(event.eventID)}">
          <div class="event-header">
            <span class="event-status-badge">${escapeHtml(statusLabel)}</span>
            <span class="event-type">${escapeHtml(event.eventType)}</span>
          </div>
          <h3 class="event-title">
            <a href="${escapeAttr(eventUrl)}" title="${escapeAttr(event.name)}">${escapeHtml(event.name)}</a>
          </h3>
          <p class="event-time">${escapeHtml(timeLabel)}</p>
          ${event.heading ? `<p class="event-summary">${escapeHtml(event.heading)}</p>` : ''}
      `;

        const details = getDetails(event.eventID);
        if (details) {
          eventsHtml += `<div class="event-details-section">`;

          if (details.debuts && details.debuts.length > 0) {
            eventsHtml += `
            <div class="detail-block">
              <h4>${escapeHtml(t.debuts)}</h4>
              <ul>
                ${details.debuts.map(d => `
                  <li><strong>${escapeHtml(d.name)}</strong>: ${escapeHtml(lang === 'cs' ? d.description?.cs : d.description?.en)}</li>
                `).join('')}
              </ul>
            </div>
          `;
          }

          if (details.bonuses && details.bonuses.length > 0) {
            eventsHtml += `
            <div class="detail-block">
              <h4>${escapeHtml(t.bonuses)}</h4>
              <ul>
                ${details.bonuses.map(b => `
                  <li><span class="bonus-icon">${escapeHtml(b.icon || '🎁')}</span> ${escapeHtml(lang === 'cs' ? b.text?.cs : b.text?.en)}</li>
                `).join('')}
              </ul>
            </div>
          `;
          }

          if (details.spawns && details.spawns.length > 0) {
            eventsHtml += `
            <div class="detail-block">
              <h4>${escapeHtml(t.spawns)}</h4>
              <p>${details.spawns.map(s => `${escapeHtml(s.name)}${s.isShinyAvailable ? ' ✨' : ''}`).join(', ')}</p>
            </div>
          `;
          }

          if (details.eggs && details.eggs.length > 0) {
            eventsHtml += `
            <div class="detail-block">
              <h4>${escapeHtml(t.eggTitle)}</h4>
              <ul>
                ${details.eggs.map(e => `
                  <li><strong>${escapeHtml(e.distance)}:</strong> ${(e.contents || []).map(c => `${escapeHtml(c.name)}${c.isShinyAvailable ? ' ✨' : ''}`).join(', ')}</li>
                `).join('')}
              </ul>
            </div>
          `;
          }

          if (details.research && details.research.length > 0) {
            eventsHtml += `
            <div class="detail-block">
              <h4>${escapeHtml(t.research)}</h4>
              <ul>
                ${details.research.map(r => `
                  <li><strong>${escapeHtml(lang === 'cs' ? r.task?.cs : r.task?.en)}</strong> &rarr; ${escapeHtml(t.reward)}: ${escapeHtml(r.reward)}${r.isShinyAvailable ? ' ✨' : ''}</li>
                `).join('')}
              </ul>
            </div>
          `;
          }
          eventsHtml += `</div>`;
        }

        eventsHtml += `
        <div class="event-card-actions">
          <a href="${escapeAttr(eventUrl)}" class="btn-event-detail">${escapeHtml(t.viewDetails)} &rarr;</a>
        </div>
      </article>`;
      });
    }

    // Process Raids
    let raidsHtml = '';
    if (!raids || raids.length === 0) {
      raidsHtml = `<p class="empty-state">${t.noRaids}</p>`;
    } else {
      const sortedRaids = sortRaidBossesDescending(raids);
      const bossesByTier: Record<string, ScrapedRaidBoss[]> = {};
      sortedRaids.forEach((boss: ScrapedRaidBoss) => {
        const tier = boss.tier || 'Other';
        if (!bossesByTier[tier]) bossesByTier[tier] = [];
        bossesByTier[tier].push(boss);
      });

      const tierNames: Record<string, string> = {
        '6': lang === 'cs' ? '6-Star / Mega Legendární Raidy' : '6-Star / Mega Legendary Raids',
        'super-mega': lang === 'cs' ? 'Super Mega Raidy (6★)' : 'Super Mega Raids (6★)',
        'primal': lang === 'cs' ? 'Primal Raidy (6★)' : 'Primal Raids (6★)',
        '5': lang === 'cs' ? '5-Star Raidy' : '5-Star Raids',
        'shadow-5': lang === 'cs' ? 'Shadow 5-Star Raidy' : 'Shadow 5-Star Raids',
        '4': lang === 'cs' ? '4-Star Raidy' : '4-Star Raids',
        'mega': lang === 'cs' ? 'Mega Raidy (4★)' : 'Mega Raids (4★)',
        '3': lang === 'cs' ? '3-Star Raidy' : '3-Star Raids',
        'shadow-3': lang === 'cs' ? 'Shadow 3-Star Raidy' : 'Shadow 3-Star Raids',
        '1': lang === 'cs' ? '1-Star Raidy' : '1-Star Raids',
        'shadow-1': lang === 'cs' ? 'Shadow 1-Star Raidy' : 'Shadow 1-Star Raids'
      };

      const orderedTiers = [...CANONICAL_RAID_TIER_ORDER];
      
      orderedTiers.forEach(tier => {
        const bosses = bossesByTier[tier];
        if (!bosses || bosses.length === 0) return;

        raidsHtml += `<section class="raid-tier-section"><h3>${escapeHtml(tierNames[tier] || `${tier}-Star Raids`)}</h3><div class="raid-grid">`;
        
        bosses.forEach(boss => {
          raidsHtml += `
          <div class="raid-card">
            <h4 class="boss-name">${escapeHtml(boss.name)} ${boss.canBeShiny ? '✨' : ''}</h4>
            ${boss.cpRange ? `<p class="cp-range">CP: <strong>${escapeHtml(boss.cpRange)}</strong> ${boss.boostedCpRange ? `(Weather: <strong>${escapeHtml(boss.boostedCpRange)}</strong>)` : ''}</p>` : ''}
            ${boss.counters ? `
              <div class="boss-counters">
                <p><strong>${escapeHtml(t.weaknesses)}:</strong> ${escapeHtml(boss.counters.weaknesses?.join(', ') || 'N/A')}</p>
                ${boss.counters.megaCounters?.length ? `<p><strong>Mega ${escapeHtml(t.counters)}:</strong> ${escapeHtml(boss.counters.megaCounters.join(', '))}</p>` : ''}
                ${boss.counters.advancedCounters?.length ? `<p><strong>Best ${escapeHtml(t.counters)}:</strong> ${escapeHtml(boss.counters.advancedCounters.join(', '))}</p>` : ''}
              </div>
            ` : ''}
          </div>
        `;
        });
        
        raidsHtml += `</div></section>`;
      });
    }

    // Process Rocket Sestavy
    let rocketHtml = '';
    if (!rocket || (!rocket.giovanni && (!rocket.leaders || rocket.leaders.length === 0) && (!rocket.grunts || rocket.grunts.length === 0))) {
      rocketHtml = `<p class="empty-state">${escapeHtml(t.noRocket)}</p>`;
    } else {
      if (rocket.giovanni) {
        const boss = rocket.giovanni;
        rocketHtml += `
        <div class="rocket-card shadow-boss">
          <h3 class="rocket-name">${escapeHtml(boss.name)} <span class="badge-boss">Boss</span></h3>
          ${boss.reward ? `
            <div class="rocket-reward">
              <p><strong>${escapeHtml(t.reward)}:</strong> ${escapeHtml(boss.reward.name)} ${boss.reward.worthGrinding ? `🎉 (${escapeHtml(t.worthGrinding)})` : ''}</p>
            </div>
          ` : ''}
          <div class="rocket-lineup">
            <h4>${escapeHtml(t.lineup)}:</h4>
            <ol>
              <li>Slot 1: ${escapeHtml((boss.lineup?.slot1 || []).map((p: any) => p.name).join(', '))}</li>
              <li>Slot 2: ${escapeHtml((boss.lineup?.slot2 || []).map((p: any) => p.name).join(', '))}</li>
              <li>Slot 3: ${escapeHtml((boss.lineup?.slot3 || []).map((p: any) => p.name).join(', '))}</li>
            </ol>
          </div>
        </div>
      `;
      }

      if (rocket.leaders && rocket.leaders.length > 0) {
        rocket.leaders.forEach((leader: any) => {
          rocketHtml += `
          <div class="rocket-card">
            <h3 class="rocket-name">${escapeHtml(leader.name)} <span class="badge-leader">Leader</span></h3>
            ${leader.reward ? `<p class="rocket-reward"><strong>${escapeHtml(t.reward)}:</strong> ${escapeHtml(leader.reward.name)}</p>` : ''}
            <div class="rocket-lineup">
              <h4>${escapeHtml(t.lineup)}:</h4>
              <ol>
                <li>Slot 1: ${escapeHtml((leader.lineup?.slot1 || []).map((p: any) => p.name).join(', '))}</li>
                <li>Slot 2: ${escapeHtml((leader.lineup?.slot2 || []).map((p: any) => p.name).join(', '))}</li>
                <li>Slot 3: ${escapeHtml((leader.lineup?.slot3 || []).map((p: any) => p.name).join(', '))}</li>
              </ol>
            </div>
          </div>
        `;
        });
      }

      if (rocket.grunts && rocket.grunts.length > 0) {
        rocketHtml += `<h3>Team GO Rocket Grunts</h3><div class="grunt-grid">`;
        rocket.grunts.forEach((grunt: any) => {
          rocketHtml += `
          <div class="grunt-card">
            <h4 class="grunt-phrase">&quot;${escapeHtml(lang === 'cs' ? grunt.phraseCs : grunt.phraseEn)}&quot;</h4>
            <p class="grunt-info"><strong>Type:</strong> ${escapeHtml(grunt.type)} | <strong>Shadow:</strong> ${escapeHtml(grunt.shadowPokemon?.join(', ') || 'N/A')}</p>
          </div>
        `;
        });
        rocketHtml += `</div>`;
      }
    }

    mainContentHtml = `
      <h2>${escapeHtml(t.events)}</h2>
      ${eventsHtml}

      <h2>${escapeHtml(t.raids)}</h2>
      ${raidsHtml}

      <h2>${escapeHtml(t.rocket)}</h2>
      ${rocketHtml}

      <section class="guide-section">
        <h2>${escapeHtml(t.guidesHeading)}</h2>
        <h3>${escapeHtml(t.raids)}</h3>
        <p>${escapeHtml(t.raidsGuideText)}</p>
        <h3>${escapeHtml(t.rocket)}</h3>
        <p>${escapeHtml(t.rocketGuideText)}</p>
      </section>
    `;
  }

  const safeTitle = escapeHtml(pageTitle);
  const safeDesc = escapeAttr(pageDesc);
  const safeCanonicalUrl = escapeAttr(canonicalUrl);
  const safePathSuffix = escapeAttr(pathSuffix);
  const safeOgImage = escapeAttr(sanitizeSsrImageUrl(targetEvent?.image));

  // Generate complete HTML page with structured internal navigation (<a href>)
  return `<!DOCTYPE html>
<html lang="${escapeAttr(lang)}">
<head>
  <meta charset="utf-8">
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${safeCanonicalUrl}">
  <link rel="alternate" hreflang="cs" href="https://pogoevents.app/cs${safePathSuffix}">
  <link rel="alternate" hreflang="en" href="https://pogoevents.app/en${safePathSuffix}">
  <link rel="alternate" hreflang="ja" href="https://pogoevents.app/ja${safePathSuffix}">
  <link rel="alternate" hreflang="ru" href="https://pogoevents.app/ru${safePathSuffix}">
  <link rel="alternate" hreflang="x-default" href="https://pogoevents.app/en${safePathSuffix}">
  <link rel="describedby" href="/llms.txt" type="text/plain">
  <link rel="alternate" type="text/markdown" href="https://pogoevents.app/api/agent/events.md">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeAttr(pageTitle)}">
  <meta property="og:description" content="${safeDesc}">
  <meta property="og:url" content="${safeCanonicalUrl}">
  <meta property="og:image" content="${safeOgImage}">
  <style>
    :root {
      --bg-color: #0b0c10;
      --card-bg: rgba(22, 26, 35, 0.95);
      --text-color: #c5c6c7;
      --title-color: #ffffff;
      --accent-color: #66fcf1;
      --accent-dim: #45a29e;
      --border-color: #1f2833;
    }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      background-color: var(--bg-color);
      color: var(--text-color);
      padding: 20px 15px;
      line-height: 1.6;
      max-width: 960px;
      margin: 0 auto;
    }
    a, a:hover, a:focus, a:active {
      text-decoration: none;
    }
    header {
      border-bottom: 2px solid var(--border-color);
      padding-bottom: 15px;
      margin-bottom: 25px;
    }
    h1 {
      font-size: 2rem;
      color: var(--title-color);
      margin: 0 0 10px 0;
    }
    h1 a {
      color: inherit;
      text-decoration: none;
    }
    .site-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 15px;
    }
    .site-nav a {
      background: var(--border-color);
      color: var(--title-color);
      padding: 8px 14px;
      border-radius: 8px;
      text-decoration: none;
      font-size: 0.9rem;
      font-weight: 500;
      transition: background 0.2s;
    }
    .site-nav a:hover, .site-nav a.active {
      background: var(--accent-dim);
      color: #fff;
    }
    .lang-switcher {
      display: flex;
      gap: 8px;
      margin-top: 10px;
    }
    .lang-switcher a {
      color: var(--accent-color);
      text-decoration: none;
      font-size: 0.85rem;
      font-weight: bold;
      padding: 2px 6px;
      border: 1px solid var(--border-color);
      border-radius: 4px;
    }
    .intro-box {
      background: rgba(31, 40, 51, 0.4);
      border-left: 4px solid var(--accent-color);
      padding: 15px 20px;
      border-radius: 6px;
      margin-bottom: 30px;
    }
    .intro-box p {
      margin: 0;
      font-size: 1rem;
    }
    h2 {
      font-size: 1.5rem;
      color: var(--accent-color);
      border-bottom: 1px solid var(--border-color);
      padding-bottom: 8px;
      margin-top: 40px;
      margin-bottom: 20px;
    }
    .event-card {
      background: var(--card-bg);
      border: 1px solid var(--border-color);
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 25px;
    }
    .event-title {
      font-size: 1.35rem;
      margin: 8px 0;
    }
    .event-title a {
      color: #ffffff;
      text-decoration: none;
    }
    .event-title a:hover {
      color: var(--accent-color);
      text-decoration: underline;
    }
    .btn-event-detail {
      display: inline-block;
      margin-top: 15px;
      background: rgba(102, 252, 241, 0.15);
      color: var(--accent-color);
      padding: 8px 16px;
      border-radius: 6px;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
    }
    .btn-event-detail:hover {
      background: var(--accent-color);
      color: #000;
    }
    .guide-section {
      background: var(--card-bg);
      border: 1px solid var(--border-color);
      border-radius: 12px;
      padding: 25px;
      margin-top: 40px;
    }
    footer {
      margin-top: 60px;
      border-top: 1px solid var(--border-color);
      padding-top: 25px;
      text-align: center;
      font-size: 0.85rem;
      color: #888;
    }
    footer a {
      color: var(--accent-color);
      text-decoration: none;
    }
  </style>
</head>
<body>
  <header>
    <h1><a href="/${escapeAttr(lang)}">${escapeHtml(t.h1)}</a></h1>
    <div class="lang-switcher">
      <a href="/cs${safePathSuffix}">CS</a>
      <a href="/en${safePathSuffix}">EN</a>
      <a href="/ja${safePathSuffix}">JA</a>
      <a href="/ru${safePathSuffix}">RU</a>
    </div>
    <nav class="site-nav">
      <a href="/${escapeAttr(lang)}" class="${type === 'events' || type === 'event-detail' ? 'active' : ''}">${escapeHtml(t.events)}</a>
      <a href="/${escapeAttr(lang)}/raids" class="${type === 'raids' || type === 'raid-counters' ? 'active' : ''}">${escapeHtml(t.raids)}</a>
      <a href="/${escapeAttr(lang)}/rankings" class="${type === 'rankings' || type === 'ranking-category' || type === 'pokemon-detail' ? 'active' : ''}">${escapeHtml(t.rankings)}</a>
      <a href="/${escapeAttr(lang)}/rocket" class="${type === 'rocket' || type === 'rocket-leader' ? 'active' : ''}">${escapeHtml(t.rocket)}</a>
      <a href="/${escapeAttr(lang)}/guides" class="${type === 'guides' || type === 'guide-detail' ? 'active' : ''}">Guides</a>
      <a href="/${escapeAttr(lang)}/friends" class="${type === 'friends' ? 'active' : ''}">${lang === 'cs' ? 'Přátelé &amp; Kódy' : 'Friend Codes'}</a>
      <a href="/${escapeAttr(lang)}/guides/ditto-disguises-guide" class="${type === 'ditto' ? 'active' : ''}">${escapeHtml(t.ditto)}</a>
      <a href="/${escapeAttr(lang)}/guides/egg-hatching-guide" class="${type === 'eggs' ? 'active' : ''}">${escapeHtml(t.eggs)}</a>
      <a href="/${escapeAttr(lang)}/filter" class="${type === 'filter' ? 'active' : ''}">${escapeHtml(t.filter)}</a>
    </nav>
  </header>

  <main>
    <div class="intro-box">
      <p>${escapeHtml(pageDesc || t.intro)}</p>
      <small style="display:block; margin-top: 8px; color: var(--accent-color);">Data updated: ${escapeHtml(nowStr)}</small>
    </div>

    ${mainContentHtml}
  </main>

  <footer>
    <p>&copy; ${new Date().getFullYear()} Pokémon GO Event Tracker. ${escapeHtml(t.rightsReserved)}</p>
    <p><a href="/${escapeAttr(lang)}/privacy">${escapeHtml(t.privacyPolicy)}</a></p>
  </footer>
</body>
</html>`;
}
