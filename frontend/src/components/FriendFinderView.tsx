'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { translations, type Language } from '../data/translations';
import { apiFetch } from '../config';
import { trackCopyCode, trackFriendCodePublish } from '../utils/analytics';
import { copyTextToClipboard } from '../utils/clipboard';
import { 
  Users, 
  Copy, 
  Check, 
  Plus, 
  QrCode, 
  X, 
  Search, 
  Send, 
  Swords, 
  Sparkles, 
  Gift, 
  Globe, 
  Clock, 
  ShieldCheck, 
  Flame, 
  Zap, 
  Shield,
  ChevronRight,
  Edit3,
  Trash2
} from 'lucide-react';
import './FriendFinderView.css';
import { SEED_COMMUNITY_FRIENDS } from '../data/seedFriends';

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
}

export const VIVILLON_PATTERNS = [
  { id: 'continental', name: { cs: 'Continental (Střední Evropa)', en: 'Continental (Central EU)', ja: 'たいりく（中欧）', ru: 'Continental' }, emoji: '🏰', rare: false },
  { id: 'sandstorm', name: { cs: 'Sandstorm (Blízký východ)', en: 'Sandstorm (Middle East)', ja: 'さじん（中東）', ru: 'Sandstorm' }, emoji: '🏜️', rare: true },
  { id: 'sun', name: { cs: 'Sun (Mexiko/Madagaskar)', en: 'Sun (Mexico/Madagascar)', ja: 'たいよう（メキシコ等）', ru: 'Sun' }, emoji: '☀️', rare: true },
  { id: 'ocean', name: { cs: 'Ocean (Havaj/Galapágy)', en: 'Ocean (Hawaii)', ja: 'オーシャン（ハワイ）', ru: 'Ocean' }, emoji: '🌊', rare: true },
  { id: 'tundra', name: { cs: 'Tundra (Island/Norsko)', en: 'Tundra (Iceland/Norway)', ja: 'つんどら（アイスランド）', ru: 'Tundra' }, emoji: '🏔️', rare: true },
  { id: 'icy-snow', name: { cs: 'Icy Snow (Grónsko/Finsko)', en: 'Icy Snow (Greenland)', ja: 'ひょうせつ（北欧）', ru: 'Icy Snow' }, emoji: '❄️', rare: true },
  { id: 'meadow', name: { cs: 'Meadow (Francie/Itálie)', en: 'Meadow (France/Italy)', ja: 'はなぞの（フランス）', ru: 'Meadow' }, emoji: '🌸', rare: false },
  { id: 'garden', name: { cs: 'Garden (Velká Británie/NZ)', en: 'Garden (UK/NZ)', ja: 'ていえん（イギリス）', ru: 'Garden' }, emoji: '🌿', rare: false },
  { id: 'marine', name: { cs: 'Marine (Španělsko/Řecko)', en: 'Marine (Spain/Greece)', ja: 'まりん（スペイン）', ru: 'Marine' }, emoji: '⛵', rare: false },
  { id: 'elegant', name: { cs: 'Elegant (Japonsko)', en: 'Elegant (Japan)', ja: 'みやび（日本）', ru: 'Elegant' }, emoji: '🗾', rare: false },
  { id: 'jungle', name: { cs: 'Jungle (Kolumbie/Singapur)', en: 'Jungle (Singapore/LatAm)', ja: 'ジャングル（熱帯）', ru: 'Jungle' }, emoji: '🌴', rare: false },
  { id: 'monsoon', name: { cs: 'Monsoon (Tchaj-wan/Hongkong)', en: 'Monsoon (Taiwan/HK)', ja: 'モンスーン（台湾等）', ru: 'Monsoon' }, emoji: '🌧️', rare: true },
  { id: 'savanna', name: { cs: 'Savanna (Brazílie)', en: 'Savanna (Brazil)', ja: 'サバンナ（ブラジル）', ru: 'Savanna' }, emoji: '🦒', rare: true },
  { id: 'archipelago', name: { cs: 'Archipelago (Karibik)', en: 'Archipelago (Caribbean)', ja: 'ぐんとう（カリブ）', ru: 'Archipelago' }, emoji: '🏝️', rare: true },
  { id: 'river', name: { cs: 'River (Austrálie/Egypt)', en: 'River (Australia/Egypt)', ja: 'たいが（豪州）', ru: 'River' }, emoji: '🐊', rare: false },
  { id: 'high-plains', name: { cs: 'High Plains (Západ USA)', en: 'High Plains (West US)', ja: 'こうや（米西部）', ru: 'High Plains' }, emoji: '🌾', rare: false },
  { id: 'modern', name: { cs: 'Modern (Jihovýchod USA)', en: 'Modern (Southeast US)', ja: 'モダン（米南部）', ru: 'Modern' }, emoji: '🏙️', rare: false },
  { id: 'polar', name: { cs: 'Polar (Kanada/Aljaška)', en: 'Polar (Canada/Alaska)', ja: 'せつげん（カナダ）', ru: 'Polar' }, emoji: '🧊', rare: false },
];

const VIVILLON_PALETTES: Record<string, [string, string, string]> = {
  continental: ['#facc15', '#eab308', '#78350f'],
  sandstorm: ['#fde68a', '#d97706', '#92400e'],
  sun: ['#facc15', '#f97316', '#dc2626'],
  ocean: ['#38bdf8', '#f97316', '#facc15'],
  tundra: ['#bae6fd', '#38bdf8', '#1d4ed8'],
  'icy-snow': ['#f8fafc', '#cbd5e1', '#64748b'],
  meadow: ['#f9a8d4', '#ec4899', '#be185d'],
  garden: ['#86efac', '#16a34a', '#166534'],
  marine: ['#38bdf8', '#2563eb', '#1e3a8a'],
  elegant: ['#c084fc', '#9333ea', '#581c87'],
  jungle: ['#4ade80', '#15803d', '#14532d'],
  monsoon: ['#94a3b8', '#38bdf8', '#334155'],
  savanna: ['#38bdf8', '#facc15', '#15803d'],
  archipelago: ['#fb923c', '#b45309', '#fde047'],
  river: ['#fbbf24', '#0284c7', '#92400e'],
  'high-plains': ['#fb923c', '#ea580c', '#451a03'],
  modern: ['#f87171', '#2563eb', '#f8fafc'],
  polar: ['#1e3a8a', '#3b82f6', '#e0f2fe'],
};

/**
 * Generates a crisp, 100% self-contained SVG butterfly emblem tinted to each Vivillon region pattern.
 * Zero external image hotlinks.
 */
export const getVivillonSpriteUrl = (patternId: string): string => {
  const clean = patternId.toLowerCase().trim();
  const [c1, c2, c3] = VIVILLON_PALETTES[clean] || ['#a855f7', '#38bdf8', '#1e293b'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M32 30C24 14 10 10 6 20c-3 8 4 16 14 16-8 4-10 12-4 17 6 5 14-2 16-14 2 12 10 19 16 14 6-5 4-13-4-17 10 0 17-8 14-16-4-10-18-6-26 10z" fill="${c1}" stroke="${c3}" stroke-width="2.5"/><path d="M32 30C25 19 15 16 12 22c-1.5 3.5 2 8 8 9 4-1 8-1 12-1zm0 0c7-11 17-14 20-8 1.5 3.5-2 8-8 9-4-1-8-1-12-1z" fill="${c2}" opacity="0.85"/><rect x="30" y="20" width="4" height="26" rx="2" fill="#0f172a"/><circle cx="32" cy="18" r="3.5" fill="#0f172a"/><rect x="14" y="23" width="5" height="5" rx="1" fill="#ffffff" opacity="0.75"/><rect x="45" y="23" width="5" height="5" rx="1" fill="#ffffff" opacity="0.75"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

interface FriendFinderViewProps {
  lang: Language;
}

export const FriendFinderView: React.FC<FriendFinderViewProps> = ({ lang }) => {
  const t = translations[lang] || translations.en;

  const [hasMounted, setHasMounted] = useState(false);

  // Stored own trainer code (hydrated from localStorage after mount)
  const [myTrainerCode, setMyTrainerCode] = useState<string | null>(null);

  // Listings initialized with verified community seed data to match SSR render exactly
  const [listings, setListings] = useState<FriendListing[]>(SEED_COMMUNITY_FRIENDS);

  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showQrModal, setShowQrModal] = useState<FriendListing | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showPostModal, setShowPostModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Filters
  const [selectedPattern, setSelectedPattern] = useState<string>('all');
  const [selectedPurpose, setSelectedPurpose] = useState<string>('all');
  const [selectedTeam, setSelectedTeam] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Form State
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formPattern, setFormPattern] = useState('continental');
  const [formTeam, setFormTeam] = useState<'mystic' | 'valor' | 'instinct' | 'any'>('mystic');
  const [formPurpose, setFormPurpose] = useState<'all' | 'vivillon' | 'raids' | 'xp' | 'trades'>('vivillon');
  const [formCountry, setFormCountry] = useState('');
  const [formNote, setFormNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Lock background body scroll when any modal is open
  useEffect(() => {
    if (showPostModal || Boolean(showQrModal)) {
      const originalOverflow = document.body.style.overflow;
      const originalTouchAction = document.body.style.touchAction;
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.touchAction = originalTouchAction;
      };
    }
  }, [showPostModal, showQrModal]);

  // 100% client-side offline QR code generation (zero third-party QR API calls)
  useEffect(() => {
    if (!showQrModal) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    const digits = showQrModal.trainerCode.replace(/\s/g, '');
    import('qrcode')
      .then((mod) => {
        const QRCode = mod.default || mod;
        return QRCode.toDataURL(digits, {
          width: 240,
          margin: 2,
          color: {
            dark: '#0f1015',
            light: '#ffffff',
          },
          errorCorrectionLevel: 'M',
        });
      })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [showQrModal]);

  // Generate a CSPRNG client owner token with safe fallback when Web Crypto is unavailable
  const generateOwnerToken = (): string => {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `owner-${crypto.randomUUID()}`;
      }
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        return `owner-${hex}`;
      }
    } catch {
      // Fallback below when Web Crypto is unavailable
    }
    return `owner-${Date.now()}-${Math.random().toString(36).substring(2, 12)}`;
  };

  // Helper to get or generate a persistent client owner token for managing own listing
  const getOrCreateOwnerToken = (): string => {
    try {
      let token = localStorage.getItem('pogo_my_owner_token');
      if (!token || token.length < 8) {
        token = generateOwnerToken();
        localStorage.setItem('pogo_my_owner_token', token);
      }
      return token;
    } catch {
      return generateOwnerToken();
    }
  };

  // Deduplicate and merge listings by 12-digit trainer code (user submissions override seeds, newest entry wins)
  const mergeClientListings = (...lists: (FriendListing[] | undefined)[]): FriendListing[] => {
    const map = new Map<string, FriendListing>();
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || !item.trainerCode) continue;
        const digits = item.trainerCode.replace(/\D/g, '');
        if (digits.length !== 12) continue;
        const existing = map.get(digits);
        if (!existing) {
          map.set(digits, item);
        } else {
          const itemIsSeed = Boolean(item.id?.startsWith('seed-'));
          const existingIsSeed = Boolean(existing.id?.startsWith('seed-'));
          if (existingIsSeed && !itemIsSeed) {
            map.set(digits, item);
          } else if (!existingIsSeed && !itemIsSeed && (item.createdAt || 0) >= (existing.createdAt || 0)) {
            map.set(digits, item);
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aIsSeed = a.id?.startsWith('seed-') ? 1 : 0;
      const bIsSeed = b.id?.startsWith('seed-') ? 1 : 0;
      if (aIsSeed !== bIsSeed) return aIsSeed - bIsSeed;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  };

  // Fetch live active friends from backend with automatic local cache backup & self-healing sync
  useEffect(() => {
    setHasMounted(true);

    let storedMyCode: string | null = null;
    let storedMyProfile: FriendListing | null = null;
    let localCachedList: FriendListing[] = [];

    // Read stored user's trainer code & profile from localStorage post-mount
    try {
      storedMyCode = localStorage.getItem('pogo_my_trainer_code');
      if (storedCodeIsValid(storedMyCode)) {
        setMyTrainerCode(storedMyCode);
      }
      const rawProfile = localStorage.getItem('pogo_my_trainer_profile');
      if (rawProfile) {
        storedMyProfile = JSON.parse(rawProfile);
      }
    } catch {}

    // Read cached listings from localStorage if available
    try {
      const cached = localStorage.getItem('pogo_cached_friend_listings');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localCachedList = parsed;
          const mergedInitial = mergeClientListings(parsed, SEED_COMMUNITY_FRIENDS);
          setListings(mergedInitial);
        }
      }
    } catch {}

    function storedCodeIsValid(code: string | null): code is string {
      return Boolean(code && code.replace(/\D/g, '').length === 12);
    }

    let isMounted = true;
    const fetchFriends = async () => {
      setLoading(true);
      try {
        const res = await apiFetch('/api/friends');
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.listings && Array.isArray(data.listings)) {
            const serverList: FriendListing[] = data.listings;
            const serverCodes = new Set(serverList.map(l => l.trainerCode.replace(/\D/g, '')));

            // Identify if user's own code or offline-submitted codes are missing on server and auto-sync them
            const myCleanDigits = storedMyCode ? storedMyCode.replace(/\D/g, '') : '';
            const myLocalListing =
              storedMyProfile ||
              (myCleanDigits ? localCachedList.find(l => l.trainerCode.replace(/\D/g, '') === myCleanDigits) || null : null);

            const codesToRecover: FriendListing[] = [];
            if (myLocalListing && !serverCodes.has(myLocalListing.trainerCode.replace(/\D/g, ''))) {
              codesToRecover.push(myLocalListing);
            }
            for (const item of localCachedList) {
              const digits = item.trainerCode.replace(/\D/g, '');
              if (item.id?.startsWith('local-') && !serverCodes.has(digits) && !codesToRecover.some(c => c.trainerCode.replace(/\D/g, '') === digits)) {
                codesToRecover.push(item);
              }
            }

            // Merge server list with recovered local codes and fallback community seeds
            const mergedList = mergeClientListings(codesToRecover, serverList, localCachedList, SEED_COMMUNITY_FRIENDS);
            setListings(mergedList);
            try {
              localStorage.setItem('pogo_cached_friend_listings', JSON.stringify(mergedList));
            } catch {}

            // Background auto-sync missing own/offline listings back to server so they persist in GCS
            if (codesToRecover.length > 0) {
              const ownerToken = getOrCreateOwnerToken();
              for (const recoverItem of codesToRecover) {
                try {
                  const syncRes = await apiFetch('/api/friends', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      trainerCode: recoverItem.trainerCode,
                      trainerName: recoverItem.trainerName,
                      vivillonPattern: recoverItem.vivillonPattern,
                      team: recoverItem.team,
                      purpose: recoverItem.purpose,
                      country: recoverItem.country || '',
                      note: recoverItem.note || '',
                      ownerToken
                    })
                  });
                  if (syncRes.ok) {
                    const syncJson = await syncRes.json();
                    if (syncJson.ownerToken) {
                      try { localStorage.setItem('pogo_my_owner_token', syncJson.ownerToken); } catch {}
                    }
                  }
                } catch {}
              }
            }
          }
        }
      } catch (err) {
        console.debug('Could not load friends from API, using fallback:', err);
        const fallbackList = mergeClientListings(localCachedList, SEED_COMMUNITY_FRIENDS);
        if (isMounted) {
          setListings(fallbackList);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchFriends();
    return () => { isMounted = false; };
  }, []);

  // Format Trainer Code input as XXXX XXXX XXXX
  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').substring(0, 12);
    const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
    setFormCode(formatted);
  };

  const copyToClipboard = (listing: FriendListing) => {
    const plainCode = listing.trainerCode.replace(/\s/g, '');
    void copyTextToClipboard(plainCode);
    trackCopyCode({
      codeType: 'friend',
      source: 'friend_finder',
      context: listing.purpose || listing.vivillonPattern,
    });
    setCopiedId(listing.id);
    setToastMessage(`${listing.trainerName}: ${plainCode} ${t.friends_copied_toast}`);
    setTimeout(() => setCopiedId(null), 2500);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Find user's own listing if published (client-only after mount to guarantee identical SSR DOM)
  const myListing = useMemo(() => {
    if (!hasMounted || !myTrainerCode) return null;
    const cleanMy = myTrainerCode.replace(/\s/g, '');
    return listings.find(f => f.trainerCode.replace(/\s/g, '') === cleanMy) || null;
  }, [hasMounted, listings, myTrainerCode]);

  // Open edit modal for user's code
  const handleOpenEdit = (listing: FriendListing) => {
    setFormCode(listing.trainerCode);
    setFormName(listing.trainerName);
    setFormPattern(listing.vivillonPattern);
    setFormTeam(listing.team);
    setFormPurpose(listing.purpose);
    setFormCountry(listing.country || '');
    setFormNote(listing.note || '');
    setFormError(null);
    setShowPostModal(true);
  };

  // Delete user's own code from central API and local storage
  const handleDeleteMyCode = async (codeToDelete: string) => {
    const confirmMsg = t.friends_my_code_delete_confirm || 'Opravdu chcete svůj kód trvale odstranit z veřejného katalogu?';
    if (!window.confirm(confirmMsg)) {
      return;
    }
    const clean = codeToDelete.replace(/\D/g, '');
    const ownerToken = getOrCreateOwnerToken();
    try {
      await apiFetch(`/api/friends/${clean}?ownerToken=${encodeURIComponent(ownerToken)}`, {
        method: 'DELETE',
        headers: { 'x-owner-token': ownerToken }
      });
    } catch (err) {
      console.warn('Failed to delete on server:', err);
    }
    setListings(prev => {
      const updated = prev.filter(f => f.trainerCode.replace(/\s/g, '') !== clean);
      try {
        localStorage.setItem('pogo_cached_friend_listings', JSON.stringify(updated));
      } catch {}
      return updated;
    });
    setMyTrainerCode(null);
    try {
      localStorage.removeItem('pogo_my_trainer_code');
      localStorage.removeItem('pogo_my_trainer_profile');
    } catch {}
    setToastMessage(t.friends_delete_success || 'Váš kód byl úspěšně odstraněn.');
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const clean = formCode.replace(/\D/g, '');
    if (clean.length !== 12) {
      setFormError('Trainer code must be exactly 12 digits (e.g. 1234 5678 9012).');
      return;
    }
    if (!formName.trim()) {
      setFormError('Please enter your in-game Trainer Name.');
      return;
    }

    const formattedCode = clean.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
    const ownerToken = getOrCreateOwnerToken();
    setIsSubmitting(true);
    try {
      const res = await apiFetch('/api/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainerCode: formattedCode,
          trainerName: formName,
          vivillonPattern: formPattern,
          team: formTeam,
          purpose: formPurpose,
          country: formCountry,
          note: formNote,
          ownerToken
        })
      });

      const json = await res.json();
      if (res.ok && json.listing) {
        const newListing: FriendListing = json.listing;
        trackFriendCodePublish({
          purpose: newListing.purpose,
          vivillonPattern: newListing.vivillonPattern,
          team: newListing.team,
        });
        if (json.ownerToken) {
          try {
            localStorage.setItem('pogo_my_owner_token', json.ownerToken);
          } catch {}
        }
        setListings(prev => {
          const filtered = prev.filter(f => f.trainerCode.replace(/\s/g, '') !== clean);
          const updated = [newListing, ...filtered];
          try {
            localStorage.setItem('pogo_cached_friend_listings', JSON.stringify(updated));
          } catch {}
          return updated;
        });

        // Remember own code and full profile for self-healing sync
        setMyTrainerCode(newListing.trainerCode);
        try {
          localStorage.setItem('pogo_my_trainer_code', newListing.trainerCode);
          localStorage.setItem('pogo_my_trainer_profile', JSON.stringify(newListing));
        } catch {}

        setShowPostModal(false);
        setToastMessage(t.friends_copied_toast || 'Code published successfully!');
        setTimeout(() => setToastMessage(null), 3000);
      } else {
        setFormError(json.error || 'Failed to submit code.');
      }
    } catch (err) {
      // Local optimistic fallback if offline
      const localListing: FriendListing = {
        id: `local-${Date.now()}`,
        trainerCode: formattedCode,
        trainerName: formName,
        vivillonPattern: formPattern,
        team: formTeam,
        purpose: formPurpose,
        country: formCountry,
        note: formNote,
        createdAt: Date.now(),
        expiresAt: 0
      };
      setListings(prev => {
        const filtered = prev.filter(f => f.trainerCode.replace(/\s/g, '') !== clean);
        const updated = [localListing, ...filtered];
        try {
          localStorage.setItem('pogo_cached_friend_listings', JSON.stringify(updated));
        } catch {}
        return updated;
      });
      setMyTrainerCode(localListing.trainerCode);
      try {
        localStorage.setItem('pogo_my_trainer_code', localListing.trainerCode);
        localStorage.setItem('pogo_my_trainer_profile', JSON.stringify(localListing));
      } catch {}

      setShowPostModal(false);
      setToastMessage(t.friends_copied_toast || 'Code added successfully!');
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Vivillon filter picker popup
  const [showPatternPicker, setShowPatternPicker] = useState(false);

  const selectedPatternData = selectedPattern !== 'all'
    ? VIVILLON_PATTERNS.find(p => p.id === selectedPattern)
    : null;

  // ... rest of component continues

  const filteredListings = useMemo(() => {
    return listings.filter(item => {
      if (selectedPattern !== 'all' && item.vivillonPattern.toLowerCase() !== selectedPattern.toLowerCase()) {
        return false;
      }
      if (selectedPurpose !== 'all' && item.purpose !== selectedPurpose && item.purpose !== 'all') {
        return false;
      }
      if (selectedTeam !== 'all' && item.team !== selectedTeam && item.team !== 'any') {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = item.trainerName.toLowerCase().includes(q);
        const matchesCode = item.trainerCode.replace(/\s/g, '').includes(q.replace(/\s/g, ''));
        const matchesCountry = item.country?.toLowerCase().includes(q);
        const matchesNote = item.note?.toLowerCase().includes(q);
        const matchesPattern = item.vivillonPattern.toLowerCase().includes(q);
        if (!matchesName && !matchesCode && !matchesCountry && !matchesNote && !matchesPattern) {
          return false;
        }
      }
      return true;
    });
  }, [listings, selectedPattern, selectedPurpose, selectedTeam, searchQuery]);

  const formatHoursAgo = (timestamp: number) => {
    const diffHours = Math.max(0, Math.floor((Date.now() - timestamp) / (1000 * 3600)));
    if (diffHours < 1) return t.friends_posted_just_now;
    return (t.friends_posted_hours_ago || '{h}h ago').replace('{h}', diffHours.toString());
  };

  const getTeamBadge = (team: string) => {
    switch (team) {
      case 'mystic':
        return <span className="team-badge mystic"><Shield size={12} /> Mystic</span>;
      case 'valor':
        return <span className="team-badge valor"><Flame size={12} /> Valor</span>;
      case 'instinct':
        return <span className="team-badge instinct"><Zap size={12} /> Instinct</span>;
      default:
        return null;
    }
  };

  const getPurposeLabel = (purpose: string) => {
    switch (purpose) {
      case 'vivillon': return <span className="purpose-pill vivillon"><Gift size={11} /> {t.friends_purpose_vivillon}</span>;
      case 'raids': return <span className="purpose-pill raids"><Swords size={11} /> {t.friends_purpose_raids}</span>;
      case 'xp': return <span className="purpose-pill xp"><Sparkles size={11} /> {t.friends_purpose_xp}</span>;
      case 'trades': return <span className="purpose-pill trades"><ShieldCheck size={11} /> {t.friends_purpose_trades}</span>;
      default: return null;
    }
  };

  return (
    <div className="friend-finder-container">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="friend-toast-alert animate-pop">
          <Check size={18} className="toast-icon" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="friend-header-card guides-header">
        <div className="friend-header-content">
          <div className="guides-title-badge">
            <Users size={14} />
            <span>COMMUNITY MATCHMAKER 2026</span>
          </div>
          <h1 className="friend-title">{t.friends_title}</h1>
          <p className="friend-subtitle">{t.friends_subtitle}</p>

          <div className="friend-actions-bar">
            <button 
              className="btn-share-code"
              onClick={() => setShowPostModal(true)}
            >
              <Plus size={18} />
              <span>{t.friends_share_btn}</span>
            </button>
            <div className="auto-expire-tag active-community">
              <Globe size={13} />
              <span>{t.friends_auto_expire_notice}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="friend-controls-panel">
        <div className="friend-search-row">
          <div className="friend-search-input-wrapper">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder={t.friends_search_placeholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="friend-search-input"
            />
            {searchQuery && (
              <button className="clear-search-btn" onClick={() => setSearchQuery('')}>
                <X size={16} />
              </button>
            )}
          </div>

          {/* Purpose Tabs */}
          <div className="purpose-filter-tabs">
            {[
              { id: 'all', label: t.friends_purpose_all, icon: Users },
              { id: 'vivillon', label: t.friends_purpose_vivillon, icon: Gift },
              { id: 'raids', label: t.friends_purpose_raids, icon: Swords },
              { id: 'xp', label: t.friends_purpose_xp, icon: Sparkles },
            ].map(p => {
              const Icon = p.icon;
              return (
                <button
                  key={p.id}
                  className={`purpose-tab-btn ${selectedPurpose === p.id ? 'active' : ''}`}
                  onClick={() => setSelectedPurpose(p.id)}
                >
                  <Icon size={14} />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Vivillon Pattern Picker Dropdown */}
        <div className="pattern-picker-wrapper">
          <button
            className={`pattern-picker-trigger ${selectedPattern !== 'all' ? 'has-selection' : ''}`}
            onClick={() => setShowPatternPicker(prev => !prev)}
            type="button"
          >
            {selectedPatternData ? (
              <>
                <img
                  src={getVivillonSpriteUrl(selectedPatternData.id)}
                  alt={selectedPatternData.id}
                  className="picker-trigger-sprite"
                  width={24}
                  height={24}
                />
                <span>{selectedPatternData.name[lang] || selectedPatternData.name.en}</span>
              </>
            ) : (
              <>
                <Globe size={16} />
                <span>{t.friends_filter_pattern_all}</span>
              </>
            )}
            <ChevronRight size={14} className={`picker-chevron ${showPatternPicker ? 'open' : ''}`} />
          </button>

          {selectedPattern !== 'all' && (
            <button
              className="pattern-picker-clear"
              onClick={() => { setSelectedPattern('all'); setShowPatternPicker(false); }}
              title="Clear filter"
              type="button"
            >
              <X size={14} />
            </button>
          )}

          {showPatternPicker && (
            <>
              <div className="pattern-picker-backdrop" onClick={() => setShowPatternPicker(false)} />
              <div className="pattern-picker-popover">
                <div className="picker-popover-header">
                  <span>{lang === 'cs' ? 'Vyberte vzor Vivillona' : lang === 'ja' ? 'ビビヨンの模様を選択' : lang === 'ru' ? 'Выберите узор Вивиллона' : 'Select Vivillon Pattern'}</span>
                  <button className="modal-close-btn" onClick={() => setShowPatternPicker(false)} type="button">
                    <X size={16} />
                  </button>
                </div>
                <div className="picker-popover-grid">
                  <button
                    className={`picker-popover-tile ${selectedPattern === 'all' ? 'selected' : ''}`}
                    onClick={() => { setSelectedPattern('all'); setShowPatternPicker(false); }}
                    type="button"
                  >
                    <Globe size={28} className="picker-all-icon" />
                    <span>{t.friends_filter_pattern_all}</span>
                  </button>
                  {VIVILLON_PATTERNS.map(pat => (
                    <button
                      key={pat.id}
                      className={`picker-popover-tile ${pat.rare ? 'rare' : ''} ${selectedPattern === pat.id ? 'selected' : ''}`}
                      onClick={() => { setSelectedPattern(pat.id); setShowPatternPicker(false); }}
                      type="button"
                    >
                      <img
                        src={getVivillonSpriteUrl(pat.id)}
                        alt={pat.id}
                        className="picker-tile-sprite"
                        loading="lazy"
                        width={40}
                        height={40}
                      />
                      <span>{pat.id.replace(/-/g, ' ')}</span>
                      {pat.rare && <span className="picker-tile-rare-dot" />}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Pinned Card: User's Own Trainer Code */}
      {hasMounted && myListing && (
        <div className="my-code-pinned-banner animate-fade-in">
          <div className="my-code-pinned-header">
            <div className="my-code-badge-title">
              <Sparkles size={16} className="my-code-sparkle-icon" />
              <span>{t.friends_my_code_title || 'Váš zveřejněný Trainer Code'}</span>
            </div>
            <div className="my-code-btn-group">
              <button 
                type="button" 
                className="btn-my-action edit" 
                onClick={() => handleOpenEdit(myListing)}
                title={t.friends_my_code_edit}
              >
                <Edit3 size={14} />
                <span>{t.friends_my_code_edit}</span>
              </button>
              <button 
                type="button" 
                className="btn-my-action delete" 
                onClick={() => handleDeleteMyCode(myListing.trainerCode)}
                title={t.friends_my_code_delete}
              >
                <Trash2 size={14} />
                <span>{t.friends_my_code_delete}</span>
              </button>
            </div>
          </div>
          <div className="my-code-pinned-body">
            <div className="my-code-display-group">
              <div className="my-trainer-code-digits">{myListing.trainerCode}</div>
              <div className="my-trainer-name-row">
                <span className="my-trainer-name">{myListing.trainerName}</span>
                {getTeamBadge(myListing.team)}
                {myListing.country && <span className="trainer-location"><Globe size={12} /> {myListing.country}</span>}
              </div>
            </div>
            <div className="my-code-actions-row">
              <button
                type="button"
                className={`btn-copy-code ${copiedId === myListing.id ? 'copied' : ''}`}
                onClick={() => copyToClipboard(myListing)}
              >
                {copiedId === myListing.id ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedId === myListing.id ? t.friends_copied_toast : t.friends_copy_btn}</span>
              </button>
              <button
                type="button"
                className="btn-qr-code"
                title={t.friends_show_qr}
                onClick={() => setShowQrModal(myListing)}
              >
                <QrCode size={18} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Listings Grid */}
      <div className="friend-cards-grid">
        {filteredListings.length === 0 ? (
          <div className="friend-empty-card">
            <Users size={48} className="empty-icon" />
            <h3>{t.friends_empty}</h3>
            <button className="btn-share-code" onClick={() => setShowPostModal(true)}>
              <Plus size={16} /> {t.friends_share_btn}
            </button>
          </div>
        ) : (
          filteredListings.map(listing => {
            const isCopied = copiedId === listing.id;
            const pat = VIVILLON_PATTERNS.find(p => p.id === listing.vivillonPattern);
            const isMyCode = hasMounted && Boolean(myTrainerCode && (myTrainerCode.replace(/\s/g, '') === listing.trainerCode.replace(/\s/g, '')));
            const isNew = hasMounted && (Date.now() - listing.createdAt < 48 * 3600 * 1000 && listing.createdAt > 1770000020000);

            return (
              <div key={listing.id} className={`friend-card animate-fade-in ${isMyCode ? 'is-my-code' : ''}`}>
                <div className="card-top-row">
                  <div className="trainer-info">
                    <div className="trainer-name-row">
                      <span className="trainer-name">{listing.trainerName}</span>
                      {getTeamBadge(listing.team)}
                      {isMyCode && <span className="badge-my-code">{t.friends_badge_my}</span>}
                      {isNew && <span className="badge-new-code">{t.friends_badge_new}</span>}
                    </div>
                    {listing.country && (
                      <span className="trainer-location">
                        <Globe size={12} /> {listing.country}
                      </span>
                    )}
                  </div>
                  <div className="card-top-right">
                    <span className="posted-time" suppressHydrationWarning>
                      <Clock size={11} /> {formatHoursAgo(listing.createdAt)}
                    </span>
                    {isMyCode && (
                      <div className="card-owner-quick-actions">
                        <button className="owner-quick-btn edit" onClick={() => handleOpenEdit(listing)} title={t.friends_my_code_edit}>
                          <Edit3 size={13} />
                        </button>
                        <button className="owner-quick-btn delete" onClick={() => handleDeleteMyCode(listing.trainerCode)} title={t.friends_my_code_delete}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="card-tags-row">
                  {pat && (
                    <span className={`pattern-badge ${pat.rare ? 'rare' : ''}`}>
                      <img 
                        src={getVivillonSpriteUrl(pat.id)} 
                        alt={pat.id} 
                        className="badge-vivillon-sprite" 
                        loading="lazy"
                        width={20}
                        height={20}
                      />
                      {pat.name[lang] || pat.name.en}
                    </span>
                  )}
                  {getPurposeLabel(listing.purpose)}
                </div>

                {listing.note && (
                  <div className="trainer-note-box">
                    "{listing.note}"
                  </div>
                )}

                <div className="card-code-section">
                  <div className="trainer-code-display">
                    {listing.trainerCode}
                  </div>
                  <div className="card-buttons-row">
                    <button
                      className={`btn-copy-code ${isCopied ? 'copied' : ''}`}
                      onClick={() => copyToClipboard(listing)}
                    >
                      {isCopied ? <Check size={16} /> : <Copy size={16} />}
                      <span>{isCopied ? t.friends_copied_toast : t.friends_copy_btn}</span>
                    </button>
                    <button
                      className="btn-qr-code"
                      title={t.friends_show_qr}
                      onClick={() => setShowQrModal(listing)}
                    >
                      <QrCode size={18} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: Post Trainer Code */}
      {showPostModal && (
        <div className="friend-modal-overlay animate-fade-in" onClick={() => setShowPostModal(false)}>
          <form 
            onSubmit={handleSubmit} 
            className="friend-modal-card" 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title-row">
                <Users size={20} className="modal-header-icon" />
                <h2>{t.friends_form_title}</h2>
              </div>
              <button 
                type="button" 
                className="modal-close-btn" 
                onClick={() => setShowPostModal(false)}
                title={t.friends_form_cancel_btn || 'Close'}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-form-scrollable">
              {formError && (
                <div className="form-error-banner">
                  {formError}
                </div>
              )}

                <div className="form-group">
                  <label>{t.friends_form_code_label} *</label>
                  <input
                    type="text"
                    required
                    placeholder="1234 5678 9012"
                    value={formCode}
                    onChange={handleCodeChange}
                    className="form-input code-input"
                    maxLength={14}
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>{t.friends_form_name_label} *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. AshKetchum99"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="form-input"
                      maxLength={30}
                    />
                  </div>

                  <div className="form-group">
                    <label>{t.friends_form_team_label}</label>
                    <select
                      value={formTeam}
                      onChange={(e) => setFormTeam(e.target.value as any)}
                      className="form-select"
                    >
                      <option value="mystic">Mystic (Blue)</option>
                      <option value="valor">Valor (Red)</option>
                      <option value="instinct">Instinct (Yellow)</option>
                      <option value="any">Any / Other</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>{t.friends_form_purpose_label}</label>
                  <select
                    value={formPurpose}
                    onChange={(e) => setFormPurpose(e.target.value as any)}
                    className="form-select"
                  >
                    <option value="vivillon">{t.friends_purpose_vivillon}</option>
                    <option value="raids">{t.friends_purpose_raids}</option>
                    <option value="xp">{t.friends_purpose_xp}</option>
                    <option value="trades">{t.friends_purpose_trades}</option>
                    <option value="all">{t.friends_purpose_all}</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>{t.friends_form_pattern_label}</label>
                  <div className="form-vivillon-picker-grid">
                    {VIVILLON_PATTERNS.map(pat => (
                      <button
                        key={pat.id}
                        type="button"
                        className={`vivillon-picker-tile ${formPattern === pat.id ? 'selected' : ''} ${pat.rare ? 'rare' : ''}`}
                        onClick={() => setFormPattern(pat.id)}
                        title={pat.name[lang] || pat.name.en}
                      >
                        <img
                          src={getVivillonSpriteUrl(pat.id)}
                          alt={pat.id}
                          className="picker-tile-sprite"
                          loading="lazy"
                          width={36}
                          height={36}
                        />
                        <span className="picker-tile-label">{pat.id.replace(/-/g, ' ')}</span>
                        {pat.rare && <span className="picker-tile-rare-dot" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label>{t.friends_form_country_label}</label>
                  <input
                    type="text"
                    placeholder="e.g. Prague, Czechia or Dubai, UAE"
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className="form-input"
                    maxLength={50}
                  />
                </div>

                <div className="form-group">
                  <label>{t.friends_form_note_label}</label>
                  <input
                    type="text"
                    placeholder="e.g. Daily gifts & raid invites! Looking for Sandstorm."
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    className="form-input"
                    maxLength={120}
                  />
                </div>
              </div>

              <div className="form-actions-row">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => setShowPostModal(false)}
                >
                  {t.friends_form_cancel_btn}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-submit"
                >
                  <Send size={16} />
                  <span>{isSubmitting ? 'Posting...' : t.friends_form_submit_btn}</span>
                </button>
              </div>
            </form>
          </div>
        )}

      {/* Modal: QR Code Scanner */}
      {showQrModal && (
        <div className="friend-modal-overlay animate-fade-in" onClick={() => setShowQrModal(null)}>
          <div className="qr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-row">
                <QrCode size={20} className="modal-header-icon" />
                <h2>{t.friends_qr_title}</h2>
              </div>
              <button className="modal-close-btn" onClick={() => setShowQrModal(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="qr-box-container">
              <div className="qr-code-canvas-wrapper">
                {/* 100% offline client-side QR code rendered via qrcode */}
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code for ${showQrModal.trainerName}`}
                    className="qr-image"
                    width={220}
                    height={220}
                  />
                ) : (
                  <div
                    className="qr-image"
                    style={{
                      width: 220,
                      height: 220,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: '#ffffff',
                      color: '#0f172a',
                      borderRadius: 12,
                      fontWeight: 700,
                    }}
                  >
                    {showQrModal.trainerCode}
                  </div>
                )}
              </div>
              <div className="qr-trainer-name">{showQrModal.trainerName}</div>
              <div className="qr-code-number">{showQrModal.trainerCode}</div>
              <p className="qr-instructions">{t.friends_qr_desc}</p>

              <button
                className="btn-copy-code-qr"
                onClick={() => copyToClipboard(showQrModal)}
              >
                <Copy size={16} /> {t.friends_copy_btn}
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};
