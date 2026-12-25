import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { createInitialPlayerState, ORES, SKINS } from '../data/gameConfig';
import {
  LeaderboardEntry,
  MarketListing,
  OreId,
  OwnedSkin,
  PlayerState,
  SkinId,
  ZoneId,
} from '../types/game';

const ENV_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const ENV_SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const LOCAL_STATE_KEY = 'ender_mines_3d_local_state_v1';
const LOCAL_MARKET_KEY = 'ender_mines_3d_local_market_v1';

function isValidHttpUrl(url: string | undefined): url is string {
  if (!url) return false;
  if (url.includes('your-project-id') || url.startsWith('MY_')) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = Boolean(
  isValidHttpUrl(ENV_SUPABASE_URL) &&
    ENV_SUPABASE_ANON_KEY &&
    !ENV_SUPABASE_ANON_KEY.includes('your-supabase-anon-key') &&
    !ENV_SUPABASE_ANON_KEY.startsWith('MY_')
);

let clientInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured || !ENV_SUPABASE_URL || !ENV_SUPABASE_ANON_KEY) return null;
  if (!clientInstance) {
    try {
      clientInstance = createClient(ENV_SUPABASE_URL, ENV_SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      });
    } catch {
      return null;
    }
  }
  return clientInstance;
}

// ============================================================================
// Local Fallback Persistence (used automatically when Supabase env is not set)
// ============================================================================

export function loadLocalState(): PlayerState {
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (!raw) return createInitialPlayerState();
    const parsed = JSON.parse(raw) as Partial<PlayerState>;
    const base = createInitialPlayerState();
    return {
      ...base,
      ...parsed,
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
    // Ignore storage quota errors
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
  {
    id: 'demo-3',
    seller_id: 'npc-miner-3',
    seller_name: 'تاجر_الكهف',
    ore_id: 'ender_crystal',
    quantity: 1,
    price: 4900,
    created_at: new Date(Date.now() - 900_000).toISOString(),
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

export const DEMO_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'demo-top-1',
    username: 'تنين_الفراغ',
    points: 485200,
    level: 57,
    rank_tier: 'أسطوري إندر',
    pickaxe_level: 8,
    equipped_skin: 'dragon',
    equipped_skin_stars: 3,
    blocks_broken: 1940,
  },
  {
    id: 'demo-top-2',
    username: 'صائد_النذرايت',
    points: 214900,
    level: 38,
    rank_tier: 'ألماسي',
    pickaxe_level: 7,
    equipped_skin: 'enderman',
    equipped_skin_stars: 2,
    blocks_broken: 1120,
  },
  {
    id: 'demo-top-3',
    username: 'تاجر_الألماس',
    points: 98400,
    level: 26,
    rank_tier: 'بلاتيني',
    pickaxe_level: 6,
    equipped_skin: 'villager',
    equipped_skin_stars: 2,
    blocks_broken: 730,
  },
  {
    id: 'demo-top-4',
    username: 'ستيف_الأسطوري',
    points: 34200,
    level: 16,
    rank_tier: 'ذهبي',
    pickaxe_level: 4,
    equipped_skin: 'steve',
    equipped_skin_stars: 1,
    blocks_broken: 410,
  },
];

// ============================================================================
// Supabase Cloud Operations
// ============================================================================

export async function fetchCloudPlayerState(user: User): Promise<PlayerState> {
  const sb = getSupabase();
  if (!sb) return loadLocalState();

  const fallbackName =
    (user.user_metadata?.username as string | undefined) ||
    user.email?.split('@')[0] ||
    'معدّن الإندر';

  // Ensure profile exists
  const { data: profileData, error: profileErr } = await sb
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  let profile = profileData;
  if (!profile && !profileErr) {
    const { data: inserted } = await sb
      .from('profiles')
      .upsert({ id: user.id, username: fallbackName })
      .select('*')
      .single();
    profile = inserted;
  }

  const [{ data: invRows }, { data: skinRows }] = await Promise.all([
    sb.from('inventory').select('ore_id, quantity').eq('user_id', user.id),
    sb.from('skins').select('skin_id, stars, equipped').eq('user_id', user.id),
  ]);

  const inventory: Partial<Record<OreId, number>> = {};
  (invRows || []).forEach((r) => {
    if (r.quantity > 0 && ORES[r.ore_id as OreId]) {
      inventory[r.ore_id as OreId] = Number(r.quantity);
    }
  });

  const skins: Record<SkinId, OwnedSkin | undefined> = {
    steve: undefined,
    villager: undefined,
    enderman: undefined,
    dragon: undefined,
  };
  let equippedSkin: SkinId | null = (profile?.equipped_skin as SkinId | null) || null;
  (skinRows || []).forEach((r) => {
    const sId = r.skin_id as SkinId;
    if (SKINS[sId]) {
      skins[sId] = {
        skinId: sId,
        stars: Number(r.stars),
        equipped: Boolean(r.equipped),
      };
      if (r.equipped) equippedSkin = sId;
    }
  });

  const base = createInitialPlayerState(user.id, profile?.username || fallbackName);
  return {
    ...base,
    coins: Number(profile?.coins ?? 0),
    points: Number(profile?.points ?? 0),
    blocksBroken: Number(profile?.blocks_broken ?? 0),
    pickaxeLevel: Number(profile?.pickaxe_level ?? 1),
    unlockedZones: (profile?.unlocked_zones as ZoneId[]) || ['surface'],
    currentZone: (profile?.current_zone as ZoneId) || 'surface',
    skills: {
      speed: Number(profile?.skills?.speed ?? 0),
      crit: Number(profile?.skills?.crit ?? 0),
      luck: Number(profile?.skills?.luck ?? 0),
    },
    altarSlots: {
      raw_netherite: Boolean(profile?.altar_slots?.raw_netherite),
      ender_crystal: Boolean(profile?.altar_slots?.ender_crystal),
      star_shard: Boolean(profile?.altar_slots?.star_shard),
    },
    inventory,
    skins,
    equippedSkin,
  };
}

export async function syncCloudProfileAndInventory(state: PlayerState): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;

  const equippedStars = state.equippedSkin
    ? state.skins[state.equippedSkin]?.stars ?? 1
    : 0;

  await sb
    .from('profiles')
    .update({
      username: state.username,
      coins: Math.floor(state.coins),
      points: Math.floor(state.points),
      blocks_broken: Math.floor(state.blocksBroken),
      pickaxe_level: state.pickaxeLevel,
      unlocked_zones: state.unlockedZones,
      current_zone: state.currentZone,
      skills: state.skills,
      altar_slots: state.altarSlots,
      equipped_skin: state.equippedSkin,
      equipped_skin_stars: equippedStars,
      updated_at: new Date().toISOString(),
    })
    .eq('id', state.id);

  const invEntries = Object.entries(state.inventory).map(([ore_id, qty]) => ({
    user_id: state.id,
    ore_id,
    quantity: Math.max(0, Math.floor(qty ?? 0)),
    updated_at: new Date().toISOString(),
  }));

  if (invEntries.length > 0) {
    await sb.from('inventory').upsert(invEntries, { onConflict: 'user_id,ore_id' });
  }
}

export async function syncCloudEquippedSkin(
  userId: string,
  skinId: SkinId | null,
  stars: number
): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;

  await sb.from('skins').update({ equipped: false }).eq('user_id', userId);
  if (skinId) {
    await sb
      .from('skins')
      .update({ equipped: true })
      .eq('user_id', userId)
      .eq('skin_id', skinId);
  }
  await sb
    .from('profiles')
    .update({
      equipped_skin: skinId,
      equipped_skin_stars: skinId ? stars : 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);
}

export async function fetchMarketListings(): Promise<MarketListing[]> {
  const sb = getSupabase();
  if (!sb) return loadLocalMarketListings();
  const { data, error } = await sb
    .from('market_listings')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []) as MarketListing[];
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const sb = getSupabase();
  if (!sb) return DEMO_LEADERBOARD;
  const { data, error } = await sb
    .from('profiles')
    .select('id, username, points, pickaxe_level, equipped_skin, equipped_skin_stars, blocks_broken')
    .order('points', { ascending: false })
    .limit(25);
  if (error) throw error;
  return (data || []).map((row) => ({
    ...row,
    level: Math.floor(Math.sqrt(Math.max(0, Number(row.points || 0)) / 150)) + 1,
    rank_tier: 'برونزي',
  })) as LeaderboardEntry[];
}
