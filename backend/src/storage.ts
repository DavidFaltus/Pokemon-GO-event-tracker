import { dataStore, withResourceLock } from './dataStore';
import { GUIDES_DATA, GuideArticle, GuideSection } from './data/defaultGuidesData';
import type { CustomCostumeEntry } from './assets/assetResolver';
import type { RaidTier } from './types';

export { GuideArticle, GuideSection };

export interface CustomGuideArticle extends GuideArticle {
  isDeleted?: boolean;
  isCustom?: boolean;
  isModified?: boolean;
}

export async function loadCustomGuides(): Promise<CustomGuideArticle[]> {
  return await dataStore.get<CustomGuideArticle[]>('custom_guides', { defaultValue: [] }) || [];
}

export async function saveCustomGuides(guides: CustomGuideArticle[]): Promise<boolean> {
  return await dataStore.set('custom_guides', guides);
}

export async function getEnrichedGuidesList(includeHidden = false): Promise<CustomGuideArticle[]> {
  const customOverrides = await loadCustomGuides();
  const guidesMap = new Map<string, CustomGuideArticle>();

  // 1. Seed defaults
  for (const def of GUIDES_DATA) {
    guidesMap.set(def.slug, {
      ...JSON.parse(JSON.stringify(def)),
      isCustom: false,
      isDeleted: false,
      isModified: false,
    });
  }

  // 2. Apply custom overrides / additions
  for (const c of customOverrides) {
    if (!c.slug) continue;
    const existing = guidesMap.get(c.slug);
    if (existing) {
      guidesMap.set(c.slug, {
        ...existing,
        ...c,
        isCustom: false,
        isModified: true,
      });
    } else {
      guidesMap.set(c.slug, {
        ...c,
        isCustom: true,
        isModified: false,
      });
    }
  }

  const all = Array.from(guidesMap.values());
  if (!includeHidden) {
    return all.filter(g => !g.isDeleted);
  }
  return all;
}


export interface CustomEvent {
  eventID: string;
  name: string;
  eventType: string;
  heading: string;
  link: string;
  image: string;
  start: string | null;
  end: string | null;
  localizedName?: Record<'cs' | 'en' | 'ja' | 'ru', string>;
  editorialSummary?: Record<'cs' | 'en' | 'ja' | 'ru', string>;
  localizedBonuses?: Record<'cs' | 'en' | 'ja' | 'ru', string[]>;
  extraData?: any;
  isDeleted?: boolean;
  isCustom?: boolean;
}

export async function loadCustomEvents(): Promise<CustomEvent[]> {
  return await dataStore.get<CustomEvent[]>('custom_events', { defaultValue: [] }) || [];
}

export async function saveCustomEvents(events: CustomEvent[]): Promise<boolean> {
  return await dataStore.set('custom_events', events);
}

export async function loadPokemonIconOverrides(): Promise<Record<string, string>> {
  return await dataStore.get<Record<string, string>>('pokemon_icons', { defaultValue: {} }) || {};
}

export async function savePokemonIconOverrides(overrides: Record<string, string>): Promise<boolean> {
  return await dataStore.set('pokemon_icons', overrides);
}

export async function loadCustomCostumes(): Promise<Record<string, CustomCostumeEntry>> {
  return await dataStore.get<Record<string, CustomCostumeEntry>>('custom_costumes', { defaultValue: {} }) || {};
}

export async function saveCustomCostumes(costumes: Record<string, CustomCostumeEntry>): Promise<boolean> {
  return await dataStore.set('custom_costumes', costumes);
}

export interface CustomRaidBoss {
  id?: string;
  name: string;
  tier: RaidTier;
  image?: string;
  canBeShiny?: boolean;
  cpRange?: string;
  boostedCpRange?: string;
  weatherBoosts?: string[];
  types?: string[];
  isDeleted?: boolean;
  isCustom?: boolean;
  playersRecommended?: string;
  difficultyTier?: 'solo' | 'duo' | 'trio' | 'group' | 'hard-group';
  difficultyNotes?: { cs: string; en: string };
  pokebattlerUrl?: string;
}

export async function loadCustomRaidBosses(): Promise<CustomRaidBoss[]> {
  return await dataStore.get<CustomRaidBoss[]>('custom_raids', { defaultValue: [] }) || [];
}

export async function saveCustomRaidBosses(raids: CustomRaidBoss[]): Promise<boolean> {
  return await dataStore.set('custom_raids', raids);
}

export async function loadEventDetailsCache(): Promise<Record<string, any>> {
  return await dataStore.get<Record<string, any>>('event_details_cache', { defaultValue: {} }) || {};
}

export async function saveEventDetailsCache(detailsMap: Record<string, any>): Promise<boolean> {
  return await dataStore.set('event_details_cache', detailsMap);
}

export async function loadVerifiedImagesCache(): Promise<Record<string, string>> {
  return await dataStore.get<Record<string, string>>('verified_images_cache', { defaultValue: {} }) || {};
}

export async function saveVerifiedImagesCache(imagesMap: Record<string, string>): Promise<boolean> {
  return await dataStore.set('verified_images_cache', imagesMap);
}

export async function loadEventsListCache(): Promise<any[]> {
  return await dataStore.get<any[]>('events_list_cache', { defaultValue: [] }) || [];
}

export async function saveEventsListCache(events: any[]): Promise<boolean> {
  return await dataStore.set('events_list_cache', events);
}

export async function loadRocketLineupsCache(): Promise<any | null> {
  return await dataStore.get<any>('rocket_lineups_cache', { defaultValue: null });
}

export async function saveRocketLineupsCache(rocketData: any): Promise<boolean> {
  return await dataStore.set('rocket_lineups_cache', rocketData);
}

export async function loadEggPoolCache(): Promise<any[]> {
  return await dataStore.get<any[]>('eggs_cache', { defaultValue: [] }) || [];
}

export async function saveEggPoolCache(eggs: any[]): Promise<boolean> {
  return await dataStore.set('eggs_cache', eggs);
}

export async function loadResearchCache(): Promise<any[]> {
  return await dataStore.get<any[]>('research_cache', { defaultValue: [] }) || [];
}

export async function saveResearchCache(research: any[]): Promise<boolean> {
  return await dataStore.set('research_cache', research);
}

export async function loadRaidBossesCache(): Promise<any[]> {
  return await dataStore.get<any[]>('raids_cache', { defaultValue: [] }) || [];
}

export async function saveRaidBossesCache(raids: any[]): Promise<boolean> {
  return await dataStore.set('raids_cache', raids);
}

export interface FriendListing {
  id: string;
  trainerCode: string;
  trainerName: string;
  vivillonPattern: string;
  team: 'mystic' | 'valor' | 'instinct' | 'any';
  purpose: 'all' | 'vivillon' | 'raids' | 'xp' | 'trades';
  country?: string;
  note?: string;
  createdAt: number;
  expiresAt: number;
  ownerToken?: string;
}

import crypto from 'crypto';
import { SEED_COMMUNITY_FRIENDS } from './data/seedFriends';

export class FriendListingOwnershipError extends Error {
  public readonly statusCode = 403;
  constructor(message = 'This trainer code is already registered. A valid owner token is required to update it.') {
    super(message);
    this.name = 'FriendListingOwnershipError';
  }
}

function timingSafeTokenEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bHash = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

export function mergeFriendListings(...lists: (FriendListing[] | null | undefined)[]): FriendListing[] {
  const map = new Map<string, FriendListing>();

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item.trainerCode !== 'string') continue;
      const digits = item.trainerCode.replace(/\D/g, '');
      if (digits.length !== 12) continue;

      const formattedCode = digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
      const existing = map.get(digits);
      if (!existing || (item.createdAt || 0) >= (existing.createdAt || 0)) {
        map.set(digits, {
          ...existing,
          ...item,
          trainerCode: formattedCode,
          ownerToken: item.ownerToken || existing?.ownerToken,
          expiresAt: 0
        });
      } else if (!existing.ownerToken && item.ownerToken) {
        existing.ownerToken = item.ownerToken;
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 1000);
}

export async function loadFriendListings(options?: {
  forceCloud?: boolean;
  includeOwnerTokens?: boolean;
}): Promise<FriendListing[]> {
  const localList = await dataStore.get<FriendListing[]>('friends_listings', {
    defaultValue: SEED_COMMUNITY_FRIENDS
  });

  let merged: FriendListing[];
  if (options?.forceCloud) {
    const cloudList = await dataStore.get<FriendListing[]>('friends_listings', {
      defaultValue: SEED_COMMUNITY_FRIENDS,
      forceCloud: true
    });
    merged = mergeFriendListings(cloudList, localList, SEED_COMMUNITY_FRIENDS);
  } else {
    merged = mergeFriendListings(localList, SEED_COMMUNITY_FRIENDS);
  }

  if (options?.includeOwnerTokens) {
    return merged;
  }

  return merged.map(({ ownerToken, ...publicListing }) => publicListing);
}

export async function saveFriendListings(listings: FriendListing[]): Promise<boolean> {
  return await dataStore.set('friends_listings', listings);
}

export async function addFriendListing(data: {
  trainerCode: string;
  trainerName: string;
  vivillonPattern: string;
  team: 'mystic' | 'valor' | 'instinct' | 'any';
  purpose: 'all' | 'vivillon' | 'raids' | 'xp' | 'trades';
  country?: string;
  note?: string;
  ownerToken?: string;
}): Promise<FriendListing | null> {
  const cleanDigits = data.trainerCode.replace(/\D/g, '');
  if (cleanDigits.length !== 12) {
    return null;
  }
  const cleanCode = cleanDigits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();

  return withResourceLock('friends_listings', async () => {
    const now = Date.now();
    // Always read & merge with cloud before writing so cold-started instances never overwrite existing listings
    const currentList = await loadFriendListings({ forceCloud: true, includeOwnerTokens: true });
    const existing = currentList.find(item => item.trainerCode.replace(/\D/g, '') === cleanDigits);
    const providedToken = typeof data.ownerToken === 'string' ? data.ownerToken.trim() : '';

    if (existing) {
      // Never allow overwriting an existing listing without proving ownership via matching ownerToken
      if (!existing.ownerToken || !providedToken || !timingSafeTokenEqual(providedToken, existing.ownerToken)) {
        throw new FriendListingOwnershipError();
      }
    }

    const effectiveOwnerToken =
      existing?.ownerToken ||
      (providedToken.length >= 8 ? providedToken : crypto.randomBytes(16).toString('hex'));

    const newListing: FriendListing = {
      id: existing?.id || `trainer-${now}-${crypto.randomBytes(4).toString('hex')}`,
      trainerCode: cleanCode,
      trainerName: (data.trainerName || 'Trainer').trim().substring(0, 30),
      vivillonPattern: (data.vivillonPattern || 'continental').toLowerCase().trim(),
      team: data.team || 'any',
      purpose: data.purpose || 'all',
      country: (data.country || '').trim().substring(0, 50),
      note: (data.note || '').trim().substring(0, 150),
      createdAt: now,
      expiresAt: 0, // Permanent — no automatic expiration
      ownerToken: effectiveOwnerToken
    };

    const merged = mergeFriendListings([newListing], currentList);
    await saveFriendListings(merged);
    return newListing;
  });
}

export async function deleteFriendListing(
  trainerCode: string,
  options?: { ownerToken?: string; isAdmin?: boolean }
): Promise<boolean> {
  const cleanDigits = trainerCode.replace(/\D/g, '');
  if (cleanDigits.length !== 12) {
    return false;
  }

  return withResourceLock('friends_listings', async () => {
    const currentList = await loadFriendListings({ forceCloud: true, includeOwnerTokens: true });
    const target = currentList.find(item => item.trainerCode.replace(/\D/g, '') === cleanDigits);
    if (!target) {
      return false;
    }

    // Enforce ownership check whenever caller is not admin (fail closed if target has no ownerToken)
    if (!options?.isAdmin) {
      const providedToken = typeof options?.ownerToken === 'string' ? options.ownerToken.trim() : '';
      if (!target.ownerToken || !providedToken || !timingSafeTokenEqual(providedToken, target.ownerToken)) {
        return false;
      }
    }

    const filtered = currentList.filter(
      item => item.trainerCode.replace(/\D/g, '') !== cleanDigits
    );

    await saveFriendListings(filtered);
    return true;
  });
}

export async function importFriendListings(
  incoming: FriendListing[],
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ total: number; added: number }> {
  const currentList = mode === 'replace'
    ? []
    : await loadFriendListings({ forceCloud: true, includeOwnerTokens: true });

  const beforeCount = currentList.length;
  const merged = mergeFriendListings(incoming, currentList);
  await saveFriendListings(merged);

  return {
    total: merged.length,
    added: Math.max(0, merged.length - beforeCount)
  };
}
