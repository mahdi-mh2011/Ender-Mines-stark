import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { computePlayerLevel, createInitialPlayerState, ORES, SKINS } from '../data/gameConfig';
import {
  LeaderboardEntry,
  MarketListing,
  OreId,
  OwnedSkin,
  PlayerState,
  SiteConfig,
  SkinId,
  ZoneId,
} from '../types/game';

const app = initializeApp(firebaseConfig);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

// ============================================================================
// Local Storage Fallback (before user signs in)
// ============================================================================

const LOCAL_STATE_KEY = 'ender_mines_3d_local_state_v2';
const LOCAL_MARKET_KEY = 'ender_mines_3d_local_market_v2';

export function loadLocalState(): PlayerState {
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (!raw) return createInitialPlayerState();
    const parsed = JSON.parse(raw) as Partial<PlayerState>;
    const base = createInitialPlayerState();
    return {
      ...base,
      ...parsed,
      // Security: non-admin local state cannot self-grant a paid subscription
      autoMinerExpiresAt: 0,
      autoMinerPausedRemainingMs: 0,
      autoMinerActive: false,
      banned: false,
      banReason: '',
      skills: { ...base.skills, ...(parsed.skills || {}) },
      altarSlots: { ...base.altarSlots, ...(parsed.altarSlots || {}) },
      skins: { ...base.skins, ...(parsed.skins || {}) },
      inventory: { ...(parsed.inventory || {}) },
      unlockedZones: parsed.unlockedZones?.length ? parsed.unlockedZones : ['surface'],
    };
  } catch {
    return createInitialPlayerState();
  }
}

export function saveLocalState(state: PlayerState): void {
  try {
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

const DEFAULT_DEMO_LISTINGS: MarketListing[] = [
  {
    id: 'demo-1',
    seller_id: 'npc-miner-1',
    seller_name: 'حفار_الماس',
    ore_id: 'diamond',
    quantity: 3,
    price: 2100,
    created_at: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: 'demo-2',
    seller_id: 'npc-miner-2',
    seller_name: 'فارس_الإندر',
    ore_id: 'raw_netherite',
    quantity: 1,
    price: 1850,
    created_at: new Date(Date.now() - 1800_000).toISOString(),
  },
];

export function loadLocalMarketListings(): MarketListing[] {
  try {
    const raw = localStorage.getItem(LOCAL_MARKET_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_MARKET_KEY, JSON.stringify(DEFAULT_DEMO_LISTINGS));
      return DEFAULT_DEMO_LISTINGS;
    }
    return JSON.parse(raw) as MarketListing[];
  } catch {
    return DEFAULT_DEMO_LISTINGS;
  }
}

export function saveLocalMarketListings(listings: MarketListing[]): void {
  try {
    localStorage.setItem(LOCAL_MARKET_KEY, JSON.stringify(listings));
  } catch {
    // Ignore
  }
}

// ============================================================================
// Authentication Actions (Google + Email/Password) & Arabic Error Formatting
// ============================================================================

export function formatFirebaseAuthError(err: unknown): {
  message: string;
  suggestNewTab: boolean;
  unauthorizedDomain?: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code || '';
  const full = `${code} ${raw}`;

  if (full.includes('auth/popup-closed-by-user') || full.includes('auth/cancelled-popup-request')) {
    return {
      message: 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. اضغط للمحاولة مرة أخرى.',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/popup-blocked')) {
    return {
      message: 'المتصفح حظر النافذة المنبثقة. اسمح بالنوافذ المنبثقة أو افتح اللعبة في تبويب متصفح مستقل.',
      suggestNewTab: true,
    };
  }
  if (full.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;
    return {
      message: `النطاق الحالي (${host}) غير مضاف بعد في قائمة النطاقات المصرح بها (Authorized Domains) داخل Firebase Authentication لتفعيل دخول Google.`,
      suggestNewTab: inIframe,
      unauthorizedDomain: host,
    };
  }
  if (full.includes('auth/operation-not-allowed')) {
    return {
      message: 'طريقة تسجيل الدخول هذه غير مفعّلة في Firebase Console (فعّل Google أو Email/Password من Authentication -> Sign-in method).',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/internal-error') || full.includes('auth/web-storage-unsupported')) {
    return {
      message: 'تعذر إتمام المصادقة داخل الإطار الحالي (قد يمنع المتصفح ملفات تعريف الارتباط للجهات الخارجية). جرّب فتح اللعبة في نافذة متصفح مستقلة.',
      suggestNewTab: true,
    };
  }
  if (full.includes('auth/network-request-failed')) {
    return {
      message: 'تعذر الاتصال بخوادم Google / Firebase. تحقق من اتصال الإنترنت وحاول مجدداً.',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/email-already-in-use')) {
    return {
      message: 'هذا البريد الإلكتروني مسجل مسبقاً. اختر "تسجيل الدخول".',
      suggestNewTab: false,
    };
  }
  if (
    full.includes('auth/invalid-credential') ||
    full.includes('auth/wrong-password') ||
    full.includes('auth/user-not-found')
  ) {
    return {
      message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/invalid-email')) {
    return {
      message: 'صيغة البريد الإلكتروني غير صحيحة.',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/weak-password')) {
    return {
      message: 'كلمة المرور ضعيفة جداً (يجب أن تكون 6 أحرف على الأقل).',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/account-exists-with-different-credential')) {
    return {
      message: 'يوجد حساب مسجل بنفس البريد الإلكتروني بطريقة دخول مختلفة.',
      suggestNewTab: false,
    };
  }
  if (full.includes('auth/too-many-requests')) {
    return {
      message: 'محاولات دخول كثيرة متتالية. انتظر قليلاً ثم أعد المحاولة.',
      suggestNewTab: false,
    };
  }

  return {
    message: raw || 'تعذر تسجيل الدخول. أعد المحاولة.',
    suggestNewTab: true,
  };
}

export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch {
    return null;
  }
}

export async function signInWithGooglePopup(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  username: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const cleanName = username.trim().slice(0, 32) || 'معدّن الإندر';
  await updateProfile(cred.user, { displayName: cleanName });
  sendEmailVerification(cred.user).catch(() => {});
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

// ============================================================================
// Firestore Profile, Site Config & Leaderboard Sync
// ============================================================================

function mapDocToPlayerState(
  uid: string,
  fallbackName: string,
  d: Record<string, unknown>
): PlayerState {
  const base = createInitialPlayerState(uid, String(d.username || fallbackName || 'معدّن الإندر'));
  const skillsRaw = (d.skills as Record<string, unknown>) || {};
  const altarRaw = (d.altarSlots as Record<string, unknown>) || {};
  const skinsRaw = (d.skins as Record<string, OwnedSkin | undefined>) || {};

  return {
    ...base,
    coins: Number(d.coins ?? 0),
    points: Number(d.points ?? 0),
    blocksBroken: Number(d.blocksBroken ?? 0),
    pickaxeLevel: Number(d.pickaxeLevel ?? 1),
    unlockedZones: (d.unlockedZones as ZoneId[])?.length ? (d.unlockedZones as ZoneId[]) : ['surface'],
    currentZone: (d.currentZone as ZoneId) || 'surface',
    skills: {
      speed: Number(skillsRaw.speed ?? 0),
      crit: Number(skillsRaw.crit ?? 0),
      luck: Number(skillsRaw.luck ?? 0),
    },
    inventory: (d.inventory as Partial<Record<OreId, number>>) || {},
    altarSlots: {
      raw_netherite: Boolean(altarRaw.raw_netherite),
      ender_crystal: Boolean(altarRaw.ender_crystal),
      star_shard: Boolean(altarRaw.star_shard),
    },
    skins: {
      steve: skinsRaw.steve,
      villager: skinsRaw.villager,
      enderman: skinsRaw.enderman,
      dragon: skinsRaw.dragon,
    },
    equippedSkin: (d.equippedSkin as SkinId | null) || null,
    autoMinerActive: Boolean(d.autoMinerActive),
    autoMinerExpiresAt: Number(d.autoMinerExpiresAt ?? 0),
    autoMinerPausedRemainingMs: Number(d.autoMinerPausedRemainingMs ?? 0),
    banned: Boolean(d.banned),
    banReason: String(d.banReason ?? ''),
    soundMuted: Boolean(d.soundMuted),
    soundVolume: Number(d.soundVolume ?? 0.8),
  };
}

function safeNonNegInt(n: unknown): number {
  const val = Number(n);
  return Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
}

function sanitizeStateForFirestore(state: PlayerState, uid: string) {
  const safeUsername = (state.username || 'معدّن الإندر').trim().slice(0, 32) || 'معدّن الإندر';
  const safeCoins = safeNonNegInt(state.coins);
  const safePoints = safeNonNegInt(state.points);
  const safeBlocks = safeNonNegInt(state.blocksBroken);
  const { level, rank } = computePlayerLevel(safePoints);

  const cleanInventory: Record<string, number> = {};
  (Object.entries(state.inventory || {}) as [OreId, number][]).forEach(([k, v]) => {
    const qty = safeNonNegInt(v);
    if (ORES[k] && qty > 0) cleanInventory[k] = qty;
  });

  const cleanSkins: Record<string, OwnedSkin> = {};
  (Object.entries(state.skins || {}) as [SkinId, OwnedSkin | undefined][]).forEach(([k, v]) => {
    if (SKINS[k] && v) {
      cleanSkins[k] = {
        skinId: k,
        stars: Math.max(1, safeNonNegInt(v.stars) || 1),
        equipped: Boolean(v.equipped),
      };
    }
  });

  const equippedSkin = state.equippedSkin && SKINS[state.equippedSkin] ? state.equippedSkin : null;
  const equippedSkinStars = equippedSkin ? cleanSkins[equippedSkin]?.stars ?? 1 : 0;
  const validZones = (state.unlockedZones || []).filter(
    (z): z is ZoneId => z === 'surface' || z === 'cavern' || z === 'ender'
  );
  const unlockedZones: ZoneId[] = validZones.length > 0 ? validZones.slice(0, 3) : ['surface'];
  const currentZone: ZoneId =
    state.currentZone === 'surface' || state.currentZone === 'cavern' || state.currentZone === 'ender'
      ? state.currentZone
      : 'surface';

  return {
    userDoc: {
      uid,
      username: safeUsername,
      coins: safeCoins,
      points: safePoints,
      blocksBroken: safeBlocks,
      level,
      rankTier: rank.name,
      pickaxeLevel: Math.min(8, Math.max(1, safeNonNegInt(state.pickaxeLevel) || 1)),
      unlockedZones,
      currentZone,
      skills: {
        speed: safeNonNegInt(state.skills?.speed),
        crit: safeNonNegInt(state.skills?.crit),
        luck: safeNonNegInt(state.skills?.luck),
      },
      inventory: cleanInventory,
      altarSlots: {
        raw_netherite: Boolean(state.altarSlots?.raw_netherite),
        ender_crystal: Boolean(state.altarSlots?.ender_crystal),
        star_shard: Boolean(state.altarSlots?.star_shard),
      },
      skins: cleanSkins,
      equippedSkin,
      autoMinerActive: Boolean(state.autoMinerActive),
      autoMinerExpiresAt: safeNonNegInt(state.autoMinerExpiresAt),
      autoMinerPausedRemainingMs: safeNonNegInt(state.autoMinerPausedRemainingMs),
      banned: Boolean(state.banned),
      banReason: (state.banReason || '').trim().slice(0, 200),
      soundMuted: Boolean(state.soundMuted),
      soundVolume: Number.isFinite(Number(state.soundVolume))
        ? Math.min(1, Math.max(0, Number(state.soundVolume)))
        : 0.8,
      updatedAt: serverTimestamp(),
    },
    leaderboardDoc: {
      uid,
      username: safeUsername,
      points: safePoints,
      level,
      rankTier: rank.name,
      pickaxeLevel: Math.min(8, Math.max(1, safeNonNegInt(state.pickaxeLevel) || 1)),
      equippedSkin,
      equippedSkinStars,
      blocksBroken: safeBlocks,
      updatedAt: serverTimestamp(),
    },
  };
}

export async function loadOrCreateCloudPlayer(
  user: User,
  localFallback?: PlayerState
): Promise<PlayerState> {
  const userPath = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      return mapDocToPlayerState(
        user.uid,
        user.displayName || 'معدّن الإندر',
        snap.data() as Record<string, unknown>
      );
    }

    // Create new cloud account seeded with local progress (but never unpaid subscription)
    const displayName =
      user.displayName?.trim() ||
      localFallback?.username ||
      user.email?.split('@')[0] ||
      'معدّن الإندر';
    const initial: PlayerState = localFallback
      ? {
          ...localFallback,
          id: user.uid,
          username: displayName.slice(0, 32),
          autoMinerActive: false,
          autoMinerExpiresAt: 0,
          autoMinerPausedRemainingMs: 0,
          banned: false,
          banReason: '',
        }
      : createInitialPlayerState(user.uid, displayName.slice(0, 32));

    await syncCloudPlayerState(initial, user.uid);
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function syncCloudPlayerState(state: PlayerState, uid: string): Promise<void> {
  const { userDoc, leaderboardDoc } = sanitizeStateForFirestore(state, uid);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), userDoc, { merge: false });
    batch.set(doc(db, 'leaderboard', uid), leaderboardDoc, { merge: false });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export function subscribeUserProfile(
  uid: string,
  fallbackName: string,
  onRemoteData: (remote: PlayerState) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      onRemoteData(
        mapDocToPlayerState(uid, fallbackName, snap.data() as Record<string, unknown>)
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged
      }
    }
  );
}

export function subscribeSiteConfig(onData: (config: SiteConfig) => void): () => void {
  const path = 'app_config/site';
  return onSnapshot(
    doc(db, 'app_config', 'site'),
    (snap) => {
      if (!snap.exists()) {
        onData({ maintenanceMode: false, maintenanceMessage: '' });
        return;
      }
      const d = snap.data();
      onData({
        maintenanceMode: Boolean(d.maintenanceMode),
        maintenanceMessage: String(d.maintenanceMessage || ''),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged
      }
    }
  );
}

// ============================================================================
// Live Leaderboard Subscription (Every account appears here!)
// ============================================================================

export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'leaderboard';
  const q = query(
    collection(db, path),
    where('points', '>=', 0),
    orderBy('points', 'desc'),
    limit(35)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: LeaderboardEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          username: String(d.username || 'معدّن الإندر'),
          points: Number(d.points ?? 0),
          level: Number(d.level ?? 1),
          rank_tier: String(d.rankTier || 'برونزي'),
          pickaxe_level: Number(d.pickaxeLevel ?? 1),
          equipped_skin: (d.equippedSkin as SkinId | null) || null,
          equipped_skin_stars: Number(d.equippedSkinStars ?? 0),
          blocks_broken: Number(d.blocksBroken ?? 0),
        };
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

// ============================================================================
// Firestore Player Marketplace (Transactions + Claimable Payouts)
// ============================================================================

export function subscribeMarketListings(
  uid: string,
  onData: (listings: MarketListing[]) => void
): () => void {
  if (!uid) return () => {};
  const path = 'market_listings';
  const q = query(collection(db, path), where('status', '==', 'active'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items: MarketListing[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const createdIso = d.createdAt?.toDate
          ? d.createdAt.toDate().toISOString()
          : new Date().toISOString();
        return {
          id: docSnap.id,
          seller_id: String(d.sellerId),
          seller_name: String(d.sellerName),
          ore_id: d.oreId as OreId,
          quantity: Number(d.quantity),
          price: Number(d.price),
          created_at: createdIso,
        };
      });
      items.sort((a, b) => b.created_at.localeCompare(a.created_at));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged
      }
    }
  );
}

export async function createCloudMarketListing(
  uid: string,
  username: string,
  oreId: OreId,
  quantity: number,
  price: number
): Promise<void> {
  const listingRef = doc(collection(db, 'market_listings'));
  try {
    await setDoc(listingRef, {
      sellerId: uid,
      sellerName: username.trim().slice(0, 32) || 'معدّن الإندر',
      oreId,
      quantity: Math.floor(quantity),
      price: Math.floor(price),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `market_listings/${listingRef.id}`);
  }
}

export async function buyCloudMarketListing(
  buyerUid: string,
  listing: MarketListing
): Promise<void> {
  const listingRef = doc(db, 'market_listings', listing.id);
  const payoutRef = doc(db, 'market_payouts', listing.id);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(listingRef);
      if (!snap.exists()) throw new Error('العرض غير موجود');
      const d = snap.data();
      if (d.status !== 'active') throw new Error('تم شراء هذا العرض بالفعل');
      if (d.sellerId === buyerUid) throw new Error('لا يمكنك شراء عرضك الخاص');

      tx.update(listingRef, {
        status: 'sold',
        buyerId: buyerUid,
        updatedAt: serverTimestamp(),
      });
      tx.set(payoutRef, {
        listingId: listing.id,
        sellerId: d.sellerId,
        buyerId: buyerUid,
        amount: d.price,
        claimed: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `market_listings/${listing.id}`);
  }
}

export async function cancelCloudMarketListing(listingId: string): Promise<void> {
  const listingRef = doc(db, 'market_listings', listingId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(listingRef);
      if (!snap.exists()) throw new Error('العرض غير موجود');
      if (snap.data().status !== 'active') throw new Error('لا يمكن إلغاء عرض مكتمل');
      tx.update(listingRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `market_listings/${listingId}`);
  }
}

export async function claimCloudSellerPayouts(uid: string): Promise<number> {
  const path = 'market_payouts';
  try {
    const q = query(
      collection(db, path),
      where('sellerId', '==', uid),
      where('claimed', '==', false),
      limit(20)
    );
    const snap = await getDocs(q);
    if (snap.empty) return 0;

    let totalClaimed = 0;
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      totalClaimed += Number(docSnap.data().amount ?? 0);
      batch.update(docSnap.ref, { claimed: true });
    });
    await batch.commit();
    return totalClaimed;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
