import { GEMINI_PRIMARY_MODEL } from '../ai/aiFallbackIngest';
import {
  CHANNEL_META,
  SocialChannelKey,
  SocialCopyBundle,
  SocialLanguage,
  SocialQualityReport,
  SocialSceneSprite,
  SocialSummaryMeta,
  SocialVideoSceneSpec,
  SocialWave,
} from '../types/social';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const SITE_ORIGIN = 'https://pogoevents.app';

export interface SocialEventInput {
  eventID: string;
  name: string;
  eventType?: string;
  heading?: string;
  start?: string | null;
  end?: string | null;
  image?: string;
  localizedName?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  editorialSummary?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  localizedBonuses?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string[]>>;
  extraData?: any;
}

export interface SocialEventDetailsInput {
  bonuses?: any[];
  spawns?: any[];
  debuts?: any[];
  raids?: any[];
  eggs?: any[];
  research?: any[];
  featuredAttacks?: any[];
  localizedName?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  editorialSummary?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string>>;
  localizedBonuses?: Partial<Record<'cs' | 'en' | 'ja' | 'ru', string[]>>;
}

function getLocalizedTitle(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage
): string {
  if (lang === 'ja') {
    return (
      event.localizedName?.ja ||
      details?.localizedName?.ja ||
      event.localizedName?.en ||
      event.name ||
      ''
    ).trim();
  }
  return (
    event.localizedName?.en ||
    details?.localizedName?.en ||
    event.name ||
    ''
  ).trim();
}

function getLocalizedBonuses(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage
): string[] {
  const fromEvent = event.localizedBonuses?.[lang];
  if (Array.isArray(fromEvent) && fromEvent.length > 0) {
    return fromEvent.map((b) => String(b).trim()).filter(Boolean).slice(0, 5);
  }
  const fromDetails = details?.localizedBonuses?.[lang];
  if (Array.isArray(fromDetails) && fromDetails.length > 0) {
    return fromDetails.map((b) => String(b).trim()).filter(Boolean).slice(0, 5);
  }
  if (Array.isArray(details?.bonuses) && details.bonuses.length > 0) {
    return details.bonuses
      .map((b: any) => {
        if (typeof b === 'string') return b;
        if (b?.text && typeof b.text === 'object') return b.text[lang] || b.text.en || '';
        return b?.text || '';
      })
      .map((s: string) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
  }
  return [];
}

function extractDexIdFromUrl(url?: string): number | null {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/\/(\d+)\.(?:png|webp)(?:\?|$)/i);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return Number.isFinite(num) && num > 0 && num < 2000 ? num : null;
}

export function extractFeaturedSprites(
  event: SocialEventInput,
  details?: SocialEventDetailsInput
): SocialSceneSprite[] {
  const sprites: SocialSceneSprite[] = [];
  const seen = new Set<number>();

  const pushSprite = (name?: string, image?: string, dexId?: number | null, tag?: string) => {
    const resolvedDex = dexId && dexId > 0 ? dexId : extractDexIdFromUrl(image);
    if (!resolvedDex || seen.has(resolvedDex)) return;
    seen.add(resolvedDex);
    sprites.push({
      name: (name || `Pokémon #${resolvedDex}`).replace(/\s+wearing.*$/i, '').trim(),
      dexId: resolvedDex,
      tag: tag || 'Featured ✨',
    });
  };

  const previewList = event.extraData?.summaryPreview?.featuredPokemon;
  if (Array.isArray(previewList)) {
    for (const p of previewList) {
      pushSprite(p.name, p.image, p.dexId || p.meta?.dexId, p.badge || (p.isShinyAvailable ? 'Shiny ✨' : 'Featured'));
    }
  }

  for (const list of [details?.debuts, details?.raids, details?.spawns]) {
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      pushSprite(p.name, p.image, p.meta?.dexId || p.dexId, p.isShinyAvailable || p.canBeShiny ? 'Shiny ✨' : 'Featured');
    }
  }

  if (Array.isArray(details?.eggs)) {
    for (const group of details.eggs) {
      const contents = Array.isArray(group?.contents) ? group.contents : [];
      for (const p of contents) {
        pushSprite(p.name, p.image, p.meta?.dexId || p.dexId, `${group.distance || 'Egg'} ✨`);
      }
    }
  }

  if (Array.isArray(details?.research)) {
    for (const r of details.research) {
      const items = Array.isArray(r?.rewardItems) ? r.rewardItems : [];
      for (const item of items) {
        if (item?.kind === 'pokemon') {
          pushSprite(item.name, item.image, item.meta?.dexId, item.isShinyAvailable ? 'Research ✨' : 'Research');
        }
      }
    }
  }

  if (sprites.length === 0) {
    sprites.push({ name: 'Pikachu', dexId: 25, tag: 'Event ✨' });
  }

  return sprites.slice(0, 8);
}

/**
 * Deterministic Data Quality Gate for unattended auto-post.
 * Rejects incomplete, expired, or low-signal events before rendering or publishing.
 */
export function evaluateEventSocialQuality(
  event: SocialEventInput,
  details?: SocialEventDetailsInput,
  nowMs: number = Date.now()
): SocialQualityReport {
  const reasons: string[] = [];
  let score = 1.0;

  if (!event.eventID || !event.name || event.name.trim().length < 3) {
    reasons.push('Missing eventID or title');
    score -= 0.5;
  }

  const startMs = event.start ? Date.parse(event.start) : NaN;
  const endMs = event.end ? Date.parse(event.end) : NaN;
  if (Number.isNaN(startMs)) {
    reasons.push('Missing or invalid start date');
    score -= 0.35;
  }

  if (!Number.isNaN(endMs) && endMs <= nowMs) {
    reasons.push('Event already ended');
    score -= 0.8;
  }

  const bonuses = getLocalizedBonuses(event, details, 'en');
  const sprites = extractFeaturedSprites(event, details);
  const hasRealContent =
    bonuses.length > 0 ||
    (details?.spawns?.length || 0) > 0 ||
    (details?.raids?.length || 0) > 0 ||
    (details?.eggs?.length || 0) > 0 ||
    (details?.research?.length || 0) > 0 ||
    (event.extraData?.summaryPreview?.featuredPokemon?.length || 0) > 0;

  if (!hasRealContent) {
    reasons.push('No structured bonuses, spawns, raids, eggs, or research found');
    score -= 0.45;
  }

  if (sprites.length === 0) {
    reasons.push('No featured Pokémon sprites resolved');
    score -= 0.25;
  }

  // Skip noisy GBL weekly cup rotations from main feed unless manually enqueued
  if ((event.eventType || '').toLowerCase() === 'go-battle-league') {
    reasons.push('GBL rotation excluded from default auto-post feed');
    score -= 0.4;
  }

  const clamped = Math.max(0, Math.min(1, Number(score.toFixed(2))));
  return {
    passed: clamped >= 0.75 && reasons.length === 0,
    score: clamped,
    reasons,
  };
}

export function buildSocialTargetUrl(
  eventID: string,
  channel: SocialChannelKey,
  lang: SocialLanguage,
  wave?: SocialWave
): string {
  const utmSource = channel;
  const isSummary = wave === 'weekly_summary' || wave === 'monthly_summary';
  const basePath =
    channel === 'instagram_en' || channel === 'tiktok_en'
      ? `/${lang}/links`
      : isSummary
        ? `/${lang}/events`
        : `/${lang}/events/${encodeURIComponent(eventID)}`;
  return `${SITE_ORIGIN}${basePath}?utm_source=${encodeURIComponent(utmSource)}&utm_medium=social&utm_campaign=${encodeURIComponent(eventID)}`;
}

export function formatEventDateRange(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  lang: SocialLanguage,
  options?: { calendarDateOnly?: boolean }
): string {
  if (!startIso) return lang === 'ja' ? 'まもなく開催' : 'Coming Soon';
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return lang === 'ja' ? 'まもなく開催' : 'Coming Soon';

  const calendarDateOnly = Boolean(options?.calendarDateOnly);
  const locale = lang === 'ja' ? 'ja-JP' : 'en-US';
  const timeZone = calendarDateOnly ? 'UTC' : lang === 'ja' ? 'Asia/Tokyo' : 'UTC';
  const suffix = lang === 'ja' && !calendarDateOnly ? ' (JST)' : '';
  const fmt = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    timeZone,
  });

  if (endIso) {
    const end = new Date(endIso);
    if (!Number.isNaN(end.getTime())) {
      const startStr = fmt.format(start);
      const endStr = fmt.format(end);
      if (startStr === endStr) return `${startStr}${suffix}`;
      return lang === 'ja' ? `${startStr}〜${endStr}${suffix}` : `${startStr} – ${endStr}`;
    }
  }
  return `${fmt.format(start)}${suffix}`;
}

function formatSummaryMonthLabel(referenceDate: string, lang: SocialLanguage): string {
  const match = referenceDate.match(/^(\d{4})-(\d{2})/);
  if (!match) return lang === 'ja' ? '今月' : 'This Month';
  const year = parseInt(match[1], 10);
  const monthIdx = parseInt(match[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return lang === 'ja' ? '今月' : 'This Month';
  if (lang === 'ja') {
    return `${year}年${monthIdx + 1}月`;
  }
  const d = new Date(Date.UTC(year, monthIdx, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

function buildPeriodicSummaryVideoScenes(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  lang: SocialLanguage,
  wave: 'weekly_summary' | 'monthly_summary',
  summaryMeta?: SocialSummaryMeta
): SocialVideoSceneSpec[] {
  const isMonthly = wave === 'monthly_summary';
  const dateRange = formatEventDateRange(event.start, event.end, lang, { calendarDateOnly: true });
  const referenceDate = summaryMeta?.referenceDate || (event.start ? event.start.slice(0, 10) : '');
  const monthLabel = formatSummaryMonthLabel(referenceDate, lang);
  const headlines =
    getLocalizedBonuses(event, details, lang).length > 0
      ? getLocalizedBonuses(event, details, lang)
      : summaryMeta?.headlineEvents || [];
  const eventCount = summaryMeta?.eventCount ?? headlines.length;
  const sprites = extractFeaturedSprites(event, details);

  const s1Sprites = sprites.slice(0, 2);
  const s2Sprites = sprites.slice(1, 4).length > 0 ? sprites.slice(1, 4) : sprites.slice(0, 2);
  const s3Sprites = sprites.slice(2, 5).length > 0 ? sprites.slice(2, 5) : sprites.slice(0, 3);
  const s4Sprites = sprites.slice(0, 2);

  if (lang === 'ja') {
    const h1 = headlines[0] || '注目イベント＆限定ボーナスが登場';
    const h2 = headlines[1] || 'レイドボス＆色違いピックアップ';
    const h3 = headlines[2] || 'スポットライトアワー＆マックスマンデー';
    const h4 = headlines[3] || '限定リサーチや報酬もお見逃しなく';
    const periodLabel = isMonthly ? monthLabel : dateRange.replace(' (JST)', '');
    const countLabel = eventCount > 0 ? `${eventCount}件` : '注目多数';

    return [
      {
        id: 'scene1',
        badge: isMonthly ? `${monthLabel} 月間まとめ` : `今週のまとめ • ${periodLabel}`,
        headline: isMonthly ? `${monthLabel}のポケモンGO` : '今週のポケモンGO予定',
        subline: `注目イベント全${countLabel}を30秒で総まとめ`,
        voiceover: isMonthly
          ? `${monthLabel}のポケモンGO月間スケジュールをお届けします！今月は「${h1.slice(0, 28)}」をはじめ、全${countLabel}の注目イベントが登場します！`
          : `${periodLabel}のポケモンGO週間スケジュールをまとめました！今週は「${h1.slice(0, 28)}」など、全${countLabel}の注目イベントが開催されます！`,
        caption: isMonthly ? `${monthLabel} ポケモンGO月間まとめ` : `今週のポケモンGO（${periodLabel}）`,
        accent: '#facc15',
        sprites: s1Sprites,
        stats: [
          { label: isMonthly ? '対象月' : '対象期間', value: periodLabel.slice(0, 14) },
          { label: '注目イベント', value: countLabel },
        ],
        aiPrompt:
          'Vertical 9:16 ultra-vibrant anime-inspired Tokyo night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        badge: isMonthly ? '今月の目玉イベント' : '今週の目玉イベント',
        headline: '最優先でチェックしたい回',
        subline: h1.slice(0, 34),
        voiceover: `まず絶対に逃せない注目イベントはこちら。「${h1.slice(0, 42)}」、そして「${h2.slice(0, 42)}」です！`,
        caption: `${h1.slice(0, 22)} / ${h2.slice(0, 20)}`,
        accent: '#38bdf8',
        sprites: s2Sprites,
        stats: [
          { label: '注目 #1', value: h1.slice(0, 12) },
          { label: '注目 #2', value: h2.slice(0, 12) },
        ],
        aiPrompt:
          'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        badge: 'レイド・スポットライト・限定企画',
        headline: 'その他の注目スケジュール',
        subline: h3.slice(0, 34),
        voiceover: `さらに「${h3.slice(0, 42)}」や「${h4.slice(0, 42)}」も開催予定。色違いや限定ボーナスをしっかり狙いましょう！`,
        caption: h3.slice(0, 44),
        accent: '#a855f7',
        sprites: s3Sprites,
        stats: [
          { label: '対策＆個体値', value: '全イベント対応' },
          { label: '色違い狙い', value: 'チェック必須 ✨' },
        ],
        aiPrompt:
          'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene4',
        badge: '無料イベント攻略サイト',
        headline: 'POGOEVENTS.APP',
        subline: isMonthly
          ? '月間カレンダー・検索文字列・個体値100%表'
          : '週間カレンダー・検索文字列・個体値100%表',
        voiceover: '全イベントのカウントダウン、検索文字列のワンタップコピー、個体値100パーセントCP表はポゴイベンツ・ドット・アップで今すぐチェック！',
        caption: '詳しいスケジュール＆攻略 → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: s4Sprites,
        stats: [
          { label: '日本語完全対応', value: 'pogoevents.app' },
          { label: 'プロフから開く', value: '無料ツール公開中' },
        ],
        aiPrompt:
          'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  const h1 = headlines[0] || 'Featured Events & Active Bonuses';
  const h2 = headlines[1] || '5-Star & Mega Raid Rotation';
  const h3 = headlines[2] || 'Spotlight Hour & Max Battles';
  const h4 = headlines[3] || 'Special Research & Shiny Hunts';
  const countLabel = eventCount > 0 ? `${eventCount} Events` : 'Full Lineup';

  return [
    {
      id: 'scene1',
      badge: isMonthly
        ? `${monthLabel.toUpperCase()} • POKÉMON GO`
        : `WEEKLY RECAP • ${dateRange.toUpperCase()}`,
      headline: isMonthly
        ? `${monthLabel.toUpperCase()} SCHEDULE`.slice(0, 42)
        : 'THIS WEEK IN POKÉMON GO',
      subline: isMonthly
        ? `${countLabel} & Raid Highlights`
        : `${countLabel} • ${dateRange}`,
      voiceover: isMonthly
        ? `Welcome to your ${monthLabel} Pokémon GO monthly schedule! We have ${eventCount || 'multiple'} events lined up, headlined by ${h1.slice(0, 50)} and ${h2.slice(0, 50)}.`
        : `Here is your Pokémon GO weekly roundup for ${dateRange}! ${eventCount || 'Several'} events are coming up, headlined by ${h1.slice(0, 50)} and ${h2.slice(0, 50)}.`,
      caption: isMonthly ? `${monthLabel} Pokémon GO Calendar` : `This Week in Pokémon GO • ${dateRange}`,
      accent: '#facc15',
      sprites: s1Sprites,
      stats: [
        { label: isMonthly ? 'MONTH' : 'WEEK', value: (isMonthly ? monthLabel : dateRange).slice(0, 16) },
        { label: 'LINEUP', value: countLabel },
      ],
      aiPrompt:
        'Vertical 9:16 ultra-vibrant anime-inspired night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      badge: isMonthly ? 'BIGGEST MONTHLY HIGHLIGHTS' : 'TOP EVENTS THIS WEEK',
      headline: 'HEADLINE EVENTS',
      subline: h1.slice(0, 56),
      voiceover: `First up, don’t miss ${h1.slice(0, 65)} along with ${h2.slice(0, 65)}. Plan your passes and stardust bonuses early!`,
      caption: `${h1.slice(0, 32)} • ${h2.slice(0, 30)}`,
      accent: '#38bdf8',
      sprites: s2Sprites,
      stats: [
        { label: 'PRIORITY #1', value: 'Top Events' },
        { label: 'SHINY HUNT', value: 'Check Odds ✨' },
      ],
      aiPrompt:
        'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      badge: 'RAIDS, SPOTLIGHTS & MAX BATTLES',
      headline: 'MARK YOUR CALENDAR',
      subline: h3.slice(0, 56),
      voiceover: `Also coming up: ${h3.slice(0, 65)} and ${h4.slice(0, 65)}. Save this recap so you never miss a raid hour or bonus window!`,
      caption: h3.slice(0, 68),
      accent: '#a855f7',
      sprites: s3Sprites,
      stats: [
        { label: 'RAID COUNTERS', value: 'Live Guides' },
        { label: 'HUNDO CP', value: '100% IV Tables' },
      ],
      aiPrompt:
        'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene4',
      badge: 'FREE LIVE TRACKER',
      headline: 'POGOEVENTS.APP',
      subline: isMonthly
        ? 'Full Monthly Calendar • Search Strings • 100% IVs'
        : 'Full Weekly Calendar • Search Strings • 100% IVs',
      voiceover: 'Track every countdown, copy ready-made search strings, and check 100% IV tables anytime at Pogo Events dot app!',
      caption: 'Full Event Calendar & Guides → pogoevents.app',
      accent: '#22c55e',
      sprites: s4Sprites,
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

export function buildDefaultVideoScenes(
  event: SocialEventInput,
  details?: SocialEventDetailsInput,
  lang: SocialLanguage = 'en',
  wave?: SocialWave,
  summaryMeta?: SocialSummaryMeta
): SocialVideoSceneSpec[] {
  if (wave === 'weekly_summary' || wave === 'monthly_summary') {
    return buildPeriodicSummaryVideoScenes(event, details, lang, wave, summaryMeta);
  }
  const title = getLocalizedTitle(event, details, lang);
  const dateRange = formatEventDateRange(event.start, event.end, lang);
  const bonuses = getLocalizedBonuses(event, details, lang);
  const sprites = extractFeaturedSprites(event, details);

  const s1Sprites = sprites.slice(0, 2);
  const s2Sprites = sprites.slice(1, 4).length > 0 ? sprites.slice(1, 4) : sprites.slice(0, 2);
  const s3Sprites = sprites.slice(2, 5).length > 0 ? sprites.slice(2, 5) : sprites.slice(0, 3);
  const s4Sprites = sprites.slice(0, 2);

  if (lang === 'ja') {
    const bonus1 = bonuses[0] || 'イベント限定ボーナス＆ピックアップポケモンが登場！';
    const bonus2 = bonuses[1] || '出現ポケモン・レイド対策・色違い確率をチェックしよう。';
    const bonus3 = bonuses[2] || '限定リサーチや報酬もお見逃しなく！';

    return [
      {
        id: 'scene1',
        badge: `${dateRange} • ポケモンGO`,
        headline: title.slice(0, 26),
        subline: 'イベント重要ポイントまとめ',
        voiceover: `ポケモンGOの「${title}」が${dateRange}に開催されます！絶対に逃せない注目ポイントを30秒でまとめました！`,
        caption: `${title}（${dateRange}）`,
        accent: '#facc15',
        sprites: s1Sprites,
        stats: [
          { label: '開催期間', value: dateRange.replace(' (JST)', '').slice(0, 14) },
          { label: 'ピックアップ', value: `${sprites.length}種以上` },
        ],
        aiPrompt:
          'Vertical 9:16 ultra-vibrant anime-inspired Tokyo night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene2',
        badge: '注目イベントボーナス',
        headline: '絶対に狙いたいボーナス',
        subline: bonus1.slice(0, 34),
        voiceover: `まずは一番重要なイベントボーナスです。${bonus1.slice(0, 75)}。`,
        caption: bonus1.slice(0, 44),
        accent: '#38bdf8',
        sprites: s2Sprites,
        stats: [
          { label: '最優先ポイント', value: '限定ボーナス' },
          { label: '色違い狙い', value: '確率チェック ✨' },
        ],
        aiPrompt:
          'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene3',
        badge: 'タマゴ・リサーチ・レイド',
        headline: '色違い＆報酬も要チェック',
        subline: bonus2.slice(0, 34),
        voiceover: `さらに注目したいのがこちら。${bonus2.slice(0, 70)}。${bonus3.slice(0, 50)}。`,
        caption: bonus2.slice(0, 44),
        accent: '#a855f7',
        sprites: s3Sprites,
        stats: [
          { label: '対戦・レイド', value: '最強評価対応' },
          { label: '個体値100%', value: 'CP早見表あり' },
        ],
        aiPrompt:
          'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
      {
        id: 'scene4',
        badge: '無料イベント攻略サイト',
        headline: 'POGOEVENTS.APP',
        subline: '開催カウントダウン・検索文字列・個体値100%表',
        voiceover: '検索フィルターのワンタップコピーや個体値100パーセントCP表は、ポゴイベンツ・ドット・アップで今すぐチェック！',
        caption: '詳しい攻略＆検索フィルター → pogoevents.app/ja',
        accent: '#22c55e',
        sprites: s4Sprites,
        stats: [
          { label: '日本語完全対応', value: 'pogoevents.app' },
          { label: 'プロフから開く', value: '無料ツール公開中' },
        ],
        aiPrompt:
          'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
      },
    ];
  }

  const bonus1 = bonuses[0] || 'Boosted event bonuses & featured encounters active!';
  const bonus2 = bonuses[1] || 'Check full spawn pool, raid counters, and shiny odds.';
  const bonus3 = bonuses[2] || 'Don’t miss exclusive research & limited-time rewards.';

  return [
    {
      id: 'scene1',
      badge: `${dateRange.toUpperCase()} • POKÉMON GO`,
      headline: title.toUpperCase().slice(0, 42),
      subline: 'Event Breakdown & Key Priorities',
      voiceover: `Pokémon GO ${title} is live from ${dateRange}. Here is everything you need to prioritize before it ends!`,
      caption: `${title} • ${dateRange}`,
      accent: '#facc15',
      sprites: s1Sprites,
      stats: [
        { label: 'DATES', value: dateRange.slice(0, 16) },
        { label: 'FEATURED', value: `${sprites.length}+ Pokémon` },
      ],
      aiPrompt:
        'Vertical 9:16 ultra-vibrant anime-inspired night skyline celebration with golden energy particles floating in dark midnight blue and violet sky, cinematic lighting, clean dark composition, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene2',
      badge: 'TOP EVENT BONUSES',
      headline: 'KEY BONUSES TO FARM',
      subline: bonus1.slice(0, 56),
      voiceover: `First up, focus on the biggest event bonus: ${bonus1.slice(0, 110)}.`,
      caption: bonus1.slice(0, 68),
      accent: '#38bdf8',
      sprites: s2Sprites,
      stats: [
        { label: 'PRIORITY #1', value: 'Active Bonus' },
        { label: 'SHINY HUNT', value: 'Check Odds ✨' },
      ],
      aiPrompt:
        'Vertical 9:16 magical cosmic stardust nebula glowing in cyan, electric blue and purple, sparkling energy crystals swirling dynamically in deep space atmosphere, dramatic depth of field, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene3',
      badge: 'SPAWNS, RAIDS & RESEARCH',
      headline: 'DON’T MISS THESE REWARDS',
      subline: bonus2.slice(0, 56),
      voiceover: `Also make sure you take advantage of this: ${bonus2.slice(0, 100)}. ${bonus3.slice(0, 70)}.`,
      caption: bonus2.slice(0, 68),
      accent: '#a855f7',
      sprites: s3Sprites,
      stats: [
        { label: 'META CHECK', value: 'PvP & PvE' },
        { label: 'HUNDO CP', value: 'Live Tables' },
      ],
      aiPrompt:
        'Vertical 9:16 luminous neon violet and electric indigo fantasy crystal landscape at night with glowing translucent light orbs floating upward, soft bokeh light rays, vibrant anime aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
    {
      id: 'scene4',
      badge: 'FREE LIVE TRACKER',
      headline: 'POGOEVENTS.APP',
      subline: 'Live Countdown • Search Strings • 100% IVs',
      voiceover: 'Copy ready-made search strings, check hundo C P tables, and track the live countdown now at Pogo Events dot app!',
      caption: 'Full Guide & Search Strings → pogoevents.app',
      accent: '#22c55e',
      sprites: s4Sprites,
      stats: [
        { label: 'LANGUAGES', value: 'EN • JA • CS • RU' },
        { label: 'LINK IN BIO', value: 'pogoevents.app' },
      ],
      aiPrompt:
        'Vertical 9:16 sleek futuristic esports stadium arena glowing with neon purple, cyan and emerald laser beams, dynamic perspective grid floor fading into starry sky, high-energy gaming outro aesthetic, NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO CHARACTERS',
    },
  ];
}

export function buildTemplateCopy(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  channel: SocialChannelKey,
  wave: SocialWave,
  options?: { xOmitUrlInTweet?: boolean; summaryMeta?: SocialSummaryMeta }
): SocialCopyBundle {
  const { lang } = CHANNEL_META[channel];
  const title = getLocalizedTitle(event, details, lang);
  const isBreaking = wave === 'breaking';
  const isWeekly = wave === 'weekly_summary';
  const isMonthly = wave === 'monthly_summary';
  const isSummary = isWeekly || isMonthly;
  const dateRange = formatEventDateRange(event.start, event.end, lang, {
    calendarDateOnly: isSummary,
  });
  const bonuses = getLocalizedBonuses(event, details, lang);
  const targetUrl = buildSocialTargetUrl(event.eventID, channel, lang, wave);
  const omitXUrl = Boolean(options?.xOmitUrlInTweet);
  const summaryMeta = options?.summaryMeta;
  const referenceDate = summaryMeta?.referenceDate || (event.start ? event.start.slice(0, 10) : '');
  const monthLabel = formatSummaryMonthLabel(referenceDate, lang);
  const summaryHighlights =
    bonuses.length > 0 ? bonuses : summaryMeta?.headlineEvents || [];

  if (isSummary) {
    const videoScenes = buildDefaultVideoScenes(event, details, lang, wave, summaryMeta);

    if (channel === 'x_ja') {
      const header = isMonthly
        ? `🗓️【${monthLabel}のポケモンGO】月間スケジュールまとめ`
        : `🗓️【今週のポケモンGO】${dateRange.replace(' (JST)', '')}`;
      const bulletLines = summaryHighlights
        .slice(0, 3)
        .map((h) => `・${h.slice(0, 36)}`)
        .join('\n');
      const hashtags = ['#ポケモンGO', '#PokemonGO'];
      const ctaLine = omitXUrl
        ? '👇 全イベント詳細・対策・検索文字列はプロフのリンクから！'
        : `👇 全イベント詳細・対策まとめ\n${targetUrl}`;
      const rawBody = [header, bulletLines, ctaLine, hashtags.join(' ')]
        .filter(Boolean)
        .join('\n');
      return {
        channel,
        lang: 'ja',
        text: rawBody.slice(0, 260),
        hashtags,
        targetUrl,
        videoScenes,
        generatedBy: 'template',
      };
    }

    if (channel === 'x_en') {
      const header = isMonthly
        ? `🗓️ ${monthLabel.toUpperCase()} POKÉMON GO SCHEDULE:`
        : `🗓️ THIS WEEK IN POKÉMON GO (${dateRange}):`;
      const bulletLines = summaryHighlights
        .slice(0, 3)
        .map((h) => `• ${h.slice(0, 48)}`)
        .join('\n');
      const hashtags = ['#PokemonGO', '#PoGoEvents'];
      const ctaLine = omitXUrl
        ? 'Full calendar, search strings & 100% IVs via link in bio! 👇'
        : `Full calendar, search strings & 100% IVs 👇\n${targetUrl}`;
      const rawBody = [header, bulletLines, '', ctaLine, '', hashtags.join(' ')]
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n');
      return {
        channel,
        lang: 'en',
        text: rawBody.slice(0, 275),
        hashtags,
        targetUrl,
        videoScenes,
        generatedBy: 'template',
      };
    }

    if (channel === 'instagram_en') {
      const hook = isMonthly
        ? `🗓️ ${monthLabel} Pokémon GO Monthly Event Calendar!`
        : `🗓️ This Week in Pokémon GO (${dateRange})!`;
      const bullets =
        summaryHighlights.length > 0
          ? summaryHighlights
              .slice(0, 5)
              .map((h) => `✨ ${h}`)
              .join('\n')
          : '✨ Swipe through the slides for every event, raid boss, spotlight hour, and bonus!';
      const hashtags = [
        '#PokemonGO',
        '#PokemonGOEvents',
        '#PokemonGOSchedule',
        '#PoGo',
        '#ShinyPokemon',
        '#PokemonGOGuide',
        '#PoGoEvents',
      ];
      const text = [
        hook,
        isMonthly
          ? `📅 ${summaryMeta?.eventCount || summaryHighlights.length || 'All'} Events in ${monthLabel}`
          : `📅 ${dateRange}`,
        '',
        bullets,
        '',
        '💾 Save & share this schedule with your local raid group! Tap the link in bio (pogoevents.app/en/links) for live countdowns, search strings & 100% IV tables.',
        '',
        hashtags.join(' '),
      ].join('\n');

      return {
        channel,
        lang: 'en',
        text,
        hashtags,
        targetUrl,
        generatedBy: 'template',
      };
    }

    // tiktok_en
    const hashtags = ['#PokemonGO', '#PoGo', '#PokemonGOEvents', '#PokemonGOSchedule', '#Gaming'];
    const lead = summaryHighlights[0] ? ` — ${summaryHighlights[0].slice(0, 38)}` : '';
    const tiktokTitle = (
      isMonthly
        ? `${monthLabel} Pokémon GO Schedule${lead}! ${hashtags.join(' ')}`
        : `This Week in Pokémon GO (${dateRange})${lead}! ${hashtags.join(' ')}`
    ).slice(0, 150);

    return {
      channel,
      lang: 'en',
      text: tiktokTitle,
      tiktokTitle,
      hashtags,
      targetUrl,
      videoScenes,
      generatedBy: 'template',
    };
  }

  if (channel === 'x_ja') {
    const prefix = isBreaking ? '🚨【速報】' : '⏰【まもなく開催】';
    const topBonus = bonuses[0] ? `\n✨ ${bonuses[0].slice(0, 55)}` : '';
    const hashtags = ['#ポケモンGO', '#PokemonGO'];
    const ctaLine = omitXUrl
      ? '👇 詳細・個体値100%・検索フィルターはプロフのリンクから！'
      : `👇 詳細・個体値100%・対策まとめ\n${targetUrl}`;
    const rawBody = `${prefix}${title}\n📅 ${dateRange}${topBonus}\n${ctaLine}\n${hashtags.join(' ')}`;
    return {
      channel,
      lang: 'ja',
      text: rawBody.slice(0, 260),
      hashtags,
      targetUrl,
      videoScenes: buildDefaultVideoScenes(event, details, 'ja'),
      generatedBy: 'template',
    };
  }

  if (channel === 'x_en') {
    const prefix = isBreaking ? '🚨 NEW EVENT:' : '⏰ STARTING SOON:';
    const topBonus = bonuses[0] ? `\n✨ ${bonuses[0].slice(0, 80)}` : '';
    const hashtags = ['#PokemonGO', '#PoGoEvents'];
    const ctaLine = omitXUrl
      ? 'Full countdown, search strings & 100% IV tables via link in bio! 👇'
      : `Live countdown, search strings & 100% IVs 👇\n${targetUrl}`;
    const text = `${prefix} ${title} (${dateRange})${topBonus}\n\n${ctaLine}\n\n${hashtags.join(' ')}`;
    return {
      channel,
      lang: 'en',
      text: text.slice(0, 275),
      hashtags,
      targetUrl,
      videoScenes: buildDefaultVideoScenes(event, details, 'en'),
      generatedBy: 'template',
    };
  }

  if (channel === 'instagram_en') {
    const hook = isBreaking
      ? `🚨 Just Announced: ${title}!`
      : `⏰ Get Ready for ${title}!`;
    const bullets =
      bonuses.length > 0
        ? bonuses.slice(0, 3).map((b) => `✨ ${b}`).join('\n')
        : '✨ Check the slides for featured Pokémon, shiny odds, and active bonuses!';
    const hashtags = [
      '#PokemonGO',
      '#PokemonGOEvents',
      '#PoGo',
      '#ShinyPokemon',
      '#PokemonGOCommunity',
      '#PokemonGOGuide',
      '#PoGoEvents',
    ];
    const text = [
      hook,
      `📅 ${dateRange}`,
      '',
      bullets,
      '',
      '💾 Save this infographic for quick reference & tap the link in bio (pogoevents.app/en/links) for copy-paste search strings, 100% IV tables, and live countdowns!',
      '',
      hashtags.join(' '),
    ].join('\n');

    return {
      channel,
      lang: 'en',
      text,
      hashtags,
      targetUrl,
      generatedBy: 'template',
    };
  }

  // tiktok_en (Format B video)
  const hashtags = ['#PokemonGO', '#PoGo', '#PokemonGOEvents', '#ShinyPokemon', '#Gaming'];
  const tiktokTitle = `${title} (${dateRange}) — Don't Miss These Bonuses! ${hashtags.join(' ')}`.slice(0, 150);
  const videoScenes = buildDefaultVideoScenes(event, details);
  return {
    channel,
    lang: 'en',
    text: tiktokTitle,
    tiktokTitle,
    hashtags,
    targetUrl,
    videoScenes,
    generatedBy: 'template',
  };
}

/**
 * Generates platform-optimized copy (and Format B TikTok scenes) via Gemini 2.5 Flash
 * grounded strictly in verified event facts, with deterministic template fallback.
 */
export async function generateSocialCopyBundle(
  event: SocialEventInput,
  details: SocialEventDetailsInput | undefined,
  channel: SocialChannelKey,
  wave: SocialWave,
  options?: { disableGemini?: boolean; xOmitUrlInTweet?: boolean; summaryMeta?: SocialSummaryMeta }
): Promise<SocialCopyBundle> {
  const omitXUrl = Boolean(options?.xOmitUrlInTweet);
  const summaryMeta = options?.summaryMeta;
  const fallback = buildTemplateCopy(event, details, channel, wave, {
    xOmitUrlInTweet: omitXUrl,
    summaryMeta,
  });
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (options?.disableGemini || !apiKey) {
    return fallback;
  }

  const isWeekly = wave === 'weekly_summary';
  const isMonthly = wave === 'monthly_summary';
  const isSummary = isWeekly || isMonthly;
  const { lang } = CHANNEL_META[channel];
  const title = getLocalizedTitle(event, details, lang);
  const dateRange = formatEventDateRange(event.start, event.end, lang, {
    calendarDateOnly: isSummary,
  });
  const bonuses = getLocalizedBonuses(event, details, lang);
  const sprites = extractFeaturedSprites(event, details);
  const targetUrl = fallback.targetUrl;
  const summaryKindLabel = isMonthly ? 'monthly calendar roundup' : 'weekly schedule roundup';

  const factBlock = JSON.stringify({
    eventID: event.eventID,
    title,
    eventType: event.eventType || 'event',
    dateRange,
    wave,
    summaryMeta: summaryMeta || undefined,
    bonuses,
    featuredPokemon: sprites.map((s) => `${s.name} (${s.tag})`),
    summary: (event.editorialSummary?.[lang] || details?.editorialSummary?.[lang] || '').slice(0, 400),
    targetUrl: omitXUrl && (channel === 'x_en' || channel === 'x_ja') ? '(omit URL - mention link in bio)' : targetUrl,
  });

  let instruction = '';
  if (channel === 'x_ja') {
    const urlRule = omitXUrl
      ? '- Do NOT include any https:// or http:// URL in the tweet text (direct users to link in bio instead to avoid X link throttling).'
      : `- Include exact URL "${targetUrl}".`;
    const topicLine = isSummary
      ? `Write BOTH a natural Japanese X (Twitter) ${summaryKindLabel} post AND a 4-scene (~28s) Japanese voiceover video script summarizing the upcoming Pokémon GO events listed in the JSON.`
      : `Write BOTH a natural Japanese X (Twitter) video post AND a 4-scene (~28s) Japanese voiceover video script for Pokémon GO players.`;
    instruction = `${topicLine}
Rules:
- Polite gaming news tone (です/ます), use Japanese Pokémon names.
- Tweet text under 120 Japanese characters, include "#ポケモンGO #PokemonGO".
${urlRule}
- 4 video scenes (~45-65 Japanese chars of spoken voiceover per scene, headline <= 22 chars, subline <= 32 chars, caption <= 42 chars).
- Only use facts from the JSON input. Never invent dates or bonuses.
Return ONLY valid JSON:
{
  "text": string,
  "hashtags": string[],
  "scenes": [
    { "headline": string, "subline": string, "voiceover": string, "caption": string }
  ]
}`;
  } else if (channel === 'x_en') {
    const urlRule = omitXUrl
      ? '- Do NOT include any https:// or http:// URL in the tweet text (direct users to link in bio instead).'
      : `- Include exact URL "${targetUrl}".`;
    const topicLine = isSummary
      ? `Write BOTH a punchy English X (Twitter) ${summaryKindLabel} post AND a 4-scene (~28s) English voiceover video script summarizing the week's/month's top Pokémon GO events from the JSON.`
      : `Write BOTH a punchy English X (Twitter) video post AND a 4-scene (~28s) English voiceover video script for Pokémon GO players.`;
    instruction = `${topicLine}
Rules:
- Tweet text max 255 characters including "#PokemonGO #PoGoEvents".
${urlRule}
- 4 video scenes (~15-20 spoken words per scene, headline <= 32 chars, subline <= 48 chars, caption <= 64 chars).
- Only use facts from the JSON input.
Return ONLY valid JSON:
{
  "text": string,
  "hashtags": string[],
  "scenes": [
    { "headline": string, "subline": string, "voiceover": string, "caption": string }
  ]
}`;
  } else if (channel === 'instagram_en') {
    const topicLine = isSummary
      ? `Write an engaging English Instagram carousel caption for a Pokémon GO ${summaryKindLabel} listing the top headline events from the JSON.`
      : `Write an engaging English Instagram carousel caption for Pokémon GO players.`;
    instruction = `${topicLine}
Rules:
- Strong scroll-stopping first line, clean bullet points of verified ${isSummary ? 'events/highlights' : 'bonuses'}, CTA to Save the post and visit pogoevents.app/en/links (link in bio) for search strings & 100% IVs, plus 7 relevant hashtags.
- Only use facts from the JSON input.
Return ONLY valid JSON: { "text": string, "hashtags": string[] }`;
  } else {
    const topicLine = isSummary
      ? `Write a high-retention 28-second English TikTok ${summaryKindLabel} video script (4 scenes, ~15-20 spoken words per scene) highlighting the top Pokémon GO events from the JSON.`
      : `Write a high-retention 28-second English TikTok video script (4 scenes, ~15-20 spoken words per scene) for Pokémon GO players.`;
    const sceneRule = isSummary
      ? '- Scene 1: bold weekly/monthly hook + date range; Scene 2: top 2 headline events; Scene 3: more raids/spotlights/highlights; Scene 4: CTA to pogoevents.app.'
      : '- Scene 1: bold hook + dates; Scene 2: top bonus; Scene 3: featured Pokémon / eggs / raids / research; Scene 4: CTA to pogoevents.app.';
    instruction = `${topicLine}
Rules:
${sceneRule}
- Keep headlines under 32 chars, sublines under 48 chars, captions under 64 chars.
- Only use facts from the JSON input.
Return ONLY valid JSON:
{
  "tiktokTitle": string,
  "hashtags": string[],
  "scenes": [
    { "headline": string, "subline": string, "voiceover": string, "caption": string }
  ]
}`;
  }

  try {
    const res = await fetch(
      `${GEMINI_API_BASE}/${GEMINI_PRIMARY_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${instruction}\n\nFACTS:\n${factBlock}` }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      return fallback;
    }

    const data: any = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText || typeof rawText !== 'string') {
      return fallback;
    }

    const parsed = JSON.parse(rawText);

    if (channel === 'tiktok_en') {
      const baseScenes = fallback.videoScenes || [];
      const aiScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      const mergedScenes = baseScenes.map((base, idx) => {
        const ai = aiScenes[idx];
        if (!ai || typeof ai !== 'object') return base;
        return {
          ...base,
          headline: typeof ai.headline === 'string' && ai.headline.trim() ? ai.headline.trim().slice(0, 44).toUpperCase() : base.headline,
          subline: typeof ai.subline === 'string' && ai.subline.trim() ? ai.subline.trim().slice(0, 64) : base.subline,
          voiceover: typeof ai.voiceover === 'string' && ai.voiceover.trim() ? ai.voiceover.trim().slice(0, 220) : base.voiceover,
          caption: typeof ai.caption === 'string' && ai.caption.trim() ? ai.caption.trim().slice(0, 76) : base.caption,
        };
      });
      const titleOut =
        typeof parsed.tiktokTitle === 'string' && parsed.tiktokTitle.trim()
          ? parsed.tiktokTitle.trim().slice(0, 150)
          : fallback.tiktokTitle || fallback.text;
      const hashtags =
        Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
          ? parsed.hashtags.map((h: any) => String(h).trim()).filter(Boolean).slice(0, 8)
          : fallback.hashtags;

      return {
        ...fallback,
        text: titleOut,
        tiktokTitle: titleOut,
        hashtags,
        videoScenes: mergedScenes,
        generatedBy: 'gemini',
      };
    }

    if (typeof parsed.text === 'string' && parsed.text.trim().length > 10) {
      let text = parsed.text.trim();
      if (channel === 'x_en' || channel === 'x_ja') {
        if (omitXUrl) {
          text = text.replace(/https?:\/\/\S+/gi, '').replace(/\n{3,}/g, '\n\n').trim();
        } else if (!text.includes(targetUrl)) {
          text = `${text}\n${targetUrl}`;
        }
      }
      const hashtags =
        Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
          ? parsed.hashtags.map((h: any) => String(h).trim()).filter(Boolean).slice(0, 10)
          : fallback.hashtags;

      let videoScenes = fallback.videoScenes;
      if ((channel === 'x_en' || channel === 'x_ja') && Array.isArray(parsed.scenes) && fallback.videoScenes) {
        const isJa = channel === 'x_ja';
        videoScenes = fallback.videoScenes.map((base, idx) => {
          const ai = parsed.scenes[idx];
          if (!ai || typeof ai !== 'object') return base;
          return {
            ...base,
            headline:
              typeof ai.headline === 'string' && ai.headline.trim()
                ? (isJa ? ai.headline.trim().slice(0, 26) : ai.headline.trim().slice(0, 44).toUpperCase())
                : base.headline,
            subline:
              typeof ai.subline === 'string' && ai.subline.trim()
                ? ai.subline.trim().slice(0, isJa ? 38 : 64)
                : base.subline,
            voiceover:
              typeof ai.voiceover === 'string' && ai.voiceover.trim()
                ? ai.voiceover.trim().slice(0, 220)
                : base.voiceover,
            caption:
              typeof ai.caption === 'string' && ai.caption.trim()
                ? ai.caption.trim().slice(0, isJa ? 48 : 76)
                : base.caption,
          };
        });
      }

      return {
        ...fallback,
        text: channel === 'x_en' ? text.slice(0, 280) : text,
        hashtags,
        videoScenes,
        generatedBy: 'gemini',
      };
    }
  } catch (err) {
    console.warn(`[SocialCopy] Falling back to deterministic template for ${channel}:`, (err as Error).message);
  }

  return fallback;
}
