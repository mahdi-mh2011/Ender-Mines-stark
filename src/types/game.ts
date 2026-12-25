export type ZoneId = 'surface' | 'cavern' | 'ender';

export type OreId =
  | 'coal'
  | 'iron'
  | 'gold'
  | 'emerald'
  | 'raw_netherite'
  | 'lapis'
  | 'redstone'
  | 'diamond'
  | 'glowing_obsidian'
  | 'ender_crystal'
  | 'end_stone'
  | 'ender_amethyst'
  | 'void_gem'
  | 'ender_star'
  | 'star_shard';

export type SkinId = 'steve' | 'villager' | 'enderman' | 'dragon';

export type SkillId = 'speed' | 'crit' | 'luck';

export type TabId = 'mine' | 'upgrades' | 'altar' | 'market' | 'cashshop' | 'leaderboard';

export type RankTierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'ender';

export interface RankTierDefinition {
  id: RankTierId;
  name: string;
  minLevel: number;
  color: string;
}

export interface CashShopItem {
  id: 'auto_miner_monthly' | 'bronze_starter' | 'diamond_chest' | 'dragon_royal';
  name: string;
  description: string;
  priceIqd: number;
  billingLabel: string;
  accentHex: string;
  rewards: string[];
}

export interface OreDefinition {
  id: OreId;
  name: string;
  zone: ZoneId;
  hp: number;
  coinValue: number;
  pointValue: number;
  weight: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'mythic';
  isAltarRare?: boolean;
  baseColor: string;
  veinColor: string;
  emissiveColor?: string;
  emissiveIntensity?: number;
  metalness: number;
  roughness: number;
}

export interface ZoneDefinition {
  id: ZoneId;
  name: string;
  subtitle: string;
  unlockCost: number;
  accentHex: string;
  glowHex: string;
  fogHex: string;
  skyHex: string;
  keyLightHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  ores: OreId[];
}

export interface PickaxeDefinition {
  level: number;
  name: string;
  multiplier: number;
  baseDamage: number;
  upgradeCost: number;
  headColor: string;
  handleColor: string;
  accentColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
}

export interface SkinDefinition {
  id: SkinId;
  name: string;
  title: string;
  rarity: 'نادر' | 'ملحمي' | 'أسطوري' | 'كوني';
  dropWeight: number;
  speedBonus: number;
  marketBonus: number;
  doubleStrikeChance: number;
  powerBonus: number;
  rareLuckBonus: number;
  accentHex: string;
  bonusLabels: string[];
}

export interface OwnedSkin {
  skinId: SkinId;
  stars: number;
  equipped: boolean;
}

export interface MarketListing {
  id: string;
  seller_id: string;
  seller_name: string;
  ore_id: OreId;
  quantity: number;
  price: number;
  created_at: string;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  points: number;
  level: number;
  rank_tier: string;
  pickaxe_level: number;
  equipped_skin: SkinId | null;
  equipped_skin_stars: number;
  blocks_broken: number;
}

export interface PlayerState {
  id: string;
  username: string;
  coins: number;
  points: number;
  blocksBroken: number;
  pickaxeLevel: number;
  unlockedZones: ZoneId[];
  currentZone: ZoneId;
  skills: Record<SkillId, number>;
  inventory: Partial<Record<OreId, number>>;
  altarSlots: {
    raw_netherite: boolean;
    ender_crystal: boolean;
    star_shard: boolean;
  };
  skins: Record<SkinId, OwnedSkin | undefined>;
  equippedSkin: SkinId | null;
  autoMinerActive: boolean;
  autoMinerExpiresAt: number; // epoch ms when running
  autoMinerPausedRemainingMs: number; // frozen ms when paused
  banned: boolean;
  banReason: string;
  soundMuted: boolean;
  soundVolume: number; // 0..1
}

export interface SiteConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface FloatingHit {
  id: number;
  text: string;
  subtext?: string;
  isCrit: boolean;
  isDouble?: boolean;
  isBreak?: boolean;
  x: number;
  y: number;
  color: string;
}
