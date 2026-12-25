import {
  CashShopItem,
  OreDefinition,
  OreId,
  PickaxeDefinition,
  PlayerState,
  RankTierDefinition,
  SkillId,
  SkinDefinition,
  SkinId,
  ZoneDefinition,
  ZoneId,
} from '../types/game';

export const ZONES: Record<ZoneId, ZoneDefinition> = {
  surface: {
    id: 'surface',
    name: 'منجم السطح',
    subtitle: 'طبقات الصخر والذهب والزمرد الأولي',
    unlockCost: 0,
    accentHex: '#10b981',
    glowHex: '#34d399',
    fogHex: '#121816',
    skyHex: '#0e1312',
    keyLightHex: '#ffeedd',
    hemiSkyHex: '#5eead4',
    hemiGroundHex: '#1c1917',
    ores: ['coal', 'iron', 'gold', 'emerald', 'raw_netherite'],
  },
  cavern: {
    id: 'cavern',
    name: 'الكهف العميق',
    subtitle: 'أعماق الألماس واللازورد والبلورات المضيئة',
    unlockCost: 2500,
    accentHex: '#06b6d4',
    glowHex: '#22d3ee',
    fogHex: '#0e1722',
    skyHex: '#091018',
    keyLightHex: '#bae6fd',
    hemiSkyHex: '#38bdf8',
    hemiGroundHex: '#0f172a',
    ores: ['lapis', 'redstone', 'diamond', 'glowing_obsidian', 'ender_crystal'],
  },
  ender: {
    id: 'ender',
    name: 'قلعة الإندر',
    subtitle: 'أطلال الفراغ وجواهر النجم الأسطورية',
    unlockCost: 25000,
    accentHex: '#a855f7',
    glowHex: '#c084fc',
    fogHex: '#170f24',
    skyHex: '#0f0a17',
    keyLightHex: '#f3e8ff',
    hemiSkyHex: '#c084fc',
    hemiGroundHex: '#181024',
    ores: ['end_stone', 'ender_amethyst', 'void_gem', 'ender_star', 'star_shard'],
  },
};

export const ZONE_ORDER: ZoneId[] = ['surface', 'cavern', 'ender'];

export const RANK_TIERS: RankTierDefinition[] = [
  { id: 'bronze', name: 'برونزي', minLevel: 1, color: '#cd7f32' },
  { id: 'silver', name: 'فضي', minLevel: 5, color: '#cbd5e1' },
  { id: 'gold', name: 'ذهبي', minLevel: 10, color: '#fbbf24' },
  { id: 'platinum', name: 'بلاتيني', minLevel: 18, color: '#22d3ee' },
  { id: 'diamond', name: 'ألماسي', minLevel: 28, color: '#38bdf8' },
  { id: 'ender', name: 'أسطوري إندر', minLevel: 40, color: '#c084fc' },
];

export function computePlayerLevel(points: number): {
  level: number;
  progressPct: number;
  nextLevelPoints: number;
  rank: RankTierDefinition;
} {
  const safePts = Math.max(0, points);
  const level = Math.min(999, Math.floor(Math.sqrt(safePts / 150)) + 1);
  const currentThreshold = Math.pow(level - 1, 2) * 150;
  const nextThreshold = Math.pow(level, 2) * 150;
  const span = Math.max(1, nextThreshold - currentThreshold);
  const progressPct = Math.min(100, Math.max(0, ((safePts - currentThreshold) / span) * 100));

  let rank = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (level >= tier.minLevel) {
      rank = tier;
    }
  }

  return {
    level,
    progressPct,
    nextLevelPoints: nextThreshold,
    rank,
  };
}

export function getRankByName(name: string): RankTierDefinition {
  return RANK_TIERS.find((r) => r.name === name) || RANK_TIERS[0];
}

export const CASH_SHOP_ITEMS: CashShopItem[] = [
  {
    id: 'auto_miner_monthly',
    name: 'اشتراك التكسير التلقائي الشهري',
    description: 'يتأرجح الفأس تلقائياً ويكسر المعادن دون توقف لمدة 30 يوماً',
    priceIqd: 500,
    billingLabel: '٥٠٠ د.ع / شهر',
    accentHex: '#10b981',
    rewards: ['تكسير تلقائي مستمر 30 يوماً', 'مزامنة الأرباح والنقاط لحسابك', 'زر تشغيل وإيقاف سريع في الساحة'],
  },
  {
    id: 'bronze_starter',
    name: 'حزمة البداية البرونزية',
    description: 'دفعة عملات سريعة مع ترقية فورية للفأس الحديدي للمبتدئين',
    priceIqd: 1000,
    billingLabel: '١,٠٠٠ د.ع',
    accentHex: '#cd7f32',
    rewards: ['+5,000 عملة ذهبية', 'ترقية فورية للفأس الحديدي (3.5x)', 'دفعة +1,000 نقطة مستوى'],
  },
  {
    id: 'diamond_chest',
    name: 'صندوق الألماس الفاخر',
    description: 'موارد نادرة تساعدك على فتح الكهف العميق وتجهيز المذبح',
    priceIqd: 2500,
    billingLabel: '٢,٥٠٠ د.ع',
    accentHex: '#38bdf8',
    rewards: ['+35,000 عملة ذهبية', '1 نذرايت خام + 1 بلورة الإندر', '+5,000 نقطة مستوى'],
  },
  {
    id: 'dragon_royal',
    name: 'حزمة تنين الإندر الملكية',
    description: 'الحزمة الكاملة لفتح بكج المذبح فوراً مع رصيد ضخم',
    priceIqd: 5000,
    billingLabel: '٥,٠٠٠ د.ع',
    accentHex: '#a855f7',
    rewards: ['+150,000 عملة ذهبية', 'مكونات المذبح الثلاثة كاملة (نذرايت + بلورة + شظية)', '+15,000 نقطة مستوى'],
  },
];

export const ORES: Record<OreId, OreDefinition> = {
  coal: {
    id: 'coal',
    name: 'فحم صخري',
    zone: 'surface',
    hp: 30,
    coinValue: 18,
    pointValue: 12,
    weight: 42,
    rarity: 'common',
    baseColor: '#4b5563',
    veinColor: '#111827',
    metalness: 0.1,
    roughness: 0.9,
  },
  iron: {
    id: 'iron',
    name: 'حديد خام',
    zone: 'surface',
    hp: 55,
    coinValue: 38,
    pointValue: 26,
    weight: 28,
    rarity: 'common',
    baseColor: '#57534e',
    veinColor: '#e7d3c5',
    metalness: 0.45,
    roughness: 0.65,
  },
  gold: {
    id: 'gold',
    name: 'ذهب خام',
    zone: 'surface',
    hp: 90,
    coinValue: 85,
    pointValue: 55,
    weight: 16,
    rarity: 'uncommon',
    baseColor: '#52525b',
    veinColor: '#fbbf24',
    emissiveColor: '#b45309',
    emissiveIntensity: 0.25,
    metalness: 0.85,
    roughness: 0.28,
  },
  emerald: {
    id: 'emerald',
    name: 'زمرد صافي',
    zone: 'surface',
    hp: 145,
    coinValue: 180,
    pointValue: 120,
    weight: 10,
    rarity: 'rare',
    baseColor: '#3f3f46',
    veinColor: '#10b981',
    emissiveColor: '#059669',
    emissiveIntensity: 0.45,
    metalness: 0.3,
    roughness: 0.2,
  },
  raw_netherite: {
    id: 'raw_netherite',
    name: 'نذرايت خام',
    zone: 'surface',
    hp: 260,
    coinValue: 480,
    pointValue: 350,
    weight: 4,
    rarity: 'mythic',
    isAltarRare: true,
    baseColor: '#2c1e1e',
    veinColor: '#9a5b3c',
    emissiveColor: '#f97316',
    emissiveIntensity: 0.55,
    metalness: 0.78,
    roughness: 0.35,
  },
  lapis: {
    id: 'lapis',
    name: 'لازورد أزرق',
    zone: 'cavern',
    hp: 340,
    coinValue: 260,
    pointValue: 180,
    weight: 36,
    rarity: 'common',
    baseColor: '#334155',
    veinColor: '#2563eb',
    emissiveColor: '#1d4ed8',
    emissiveIntensity: 0.25,
    metalness: 0.35,
    roughness: 0.5,
  },
  redstone: {
    id: 'redstone',
    name: 'ريدستون متوهج',
    zone: 'cavern',
    hp: 460,
    coinValue: 390,
    pointValue: 270,
    weight: 28,
    rarity: 'uncommon',
    baseColor: '#27272a',
    veinColor: '#ef4444',
    emissiveColor: '#dc2626',
    emissiveIntensity: 0.75,
    metalness: 0.25,
    roughness: 0.45,
  },
  diamond: {
    id: 'diamond',
    name: 'ألماس نقي',
    zone: 'cavern',
    hp: 680,
    coinValue: 740,
    pointValue: 520,
    weight: 20,
    rarity: 'rare',
    baseColor: '#1e293b',
    veinColor: '#22d3ee',
    emissiveColor: '#06b6d4',
    emissiveIntensity: 0.65,
    metalness: 0.5,
    roughness: 0.15,
  },
  glowing_obsidian: {
    id: 'glowing_obsidian',
    name: 'أوبسيديان مشع',
    zone: 'cavern',
    hp: 960,
    coinValue: 1150,
    pointValue: 820,
    weight: 11,
    rarity: 'rare',
    baseColor: '#14121d',
    veinColor: '#8b5cf6',
    emissiveColor: '#6d28d9',
    emissiveIntensity: 0.7,
    metalness: 0.6,
    roughness: 0.25,
  },
  ender_crystal: {
    id: 'ender_crystal',
    name: 'بلورة الإندر',
    zone: 'cavern',
    hp: 1450,
    coinValue: 2400,
    pointValue: 1800,
    weight: 5,
    rarity: 'mythic',
    isAltarRare: true,
    baseColor: '#1f1235',
    veinColor: '#e879f9',
    emissiveColor: '#d946ef',
    emissiveIntensity: 0.95,
    metalness: 0.4,
    roughness: 0.12,
  },
  end_stone: {
    id: 'end_stone',
    name: 'حجر الإندر',
    zone: 'ender',
    hp: 2100,
    coinValue: 1750,
    pointValue: 1200,
    weight: 38,
    rarity: 'common',
    baseColor: '#d6d3a5',
    veinColor: '#6b4c8c',
    emissiveColor: '#581c87',
    emissiveIntensity: 0.2,
    metalness: 0.2,
    roughness: 0.75,
  },
  ender_amethyst: {
    id: 'ender_amethyst',
    name: 'أميثيست الإندر',
    zone: 'ender',
    hp: 3100,
    coinValue: 2900,
    pointValue: 2100,
    weight: 27,
    rarity: 'uncommon',
    baseColor: '#2e1065',
    veinColor: '#c084fc',
    emissiveColor: '#9333ea',
    emissiveIntensity: 0.7,
    metalness: 0.45,
    roughness: 0.2,
  },
  void_gem: {
    id: 'void_gem',
    name: 'جوهرة الفراغ',
    zone: 'ender',
    hp: 4600,
    coinValue: 4800,
    pointValue: 3500,
    weight: 19,
    rarity: 'rare',
    baseColor: '#09090b',
    veinColor: '#38bdf8',
    emissiveColor: '#818cf8',
    emissiveIntensity: 0.85,
    metalness: 0.8,
    roughness: 0.14,
  },
  ender_star: {
    id: 'ender_star',
    name: 'نجم الإندر',
    zone: 'ender',
    hp: 6500,
    coinValue: 7800,
    pointValue: 5800,
    weight: 10,
    rarity: 'rare',
    baseColor: '#1e1b4b',
    veinColor: '#fde047',
    emissiveColor: '#facc15',
    emissiveIntensity: 0.9,
    metalness: 0.88,
    roughness: 0.15,
  },
  star_shard: {
    id: 'star_shard',
    name: 'شظية النجم',
    zone: 'ender',
    hp: 9200,
    coinValue: 13500,
    pointValue: 9500,
    weight: 6,
    rarity: 'mythic',
    isAltarRare: true,
    baseColor: '#0f172a',
    veinColor: '#fef08a',
    emissiveColor: '#f472b6',
    emissiveIntensity: 1.1,
    metalness: 0.9,
    roughness: 0.1,
  },
};

export const ALTAR_ORE_IDS: OreId[] = ['raw_netherite', 'ender_crystal', 'star_shard'];

export const PICKAXES: PickaxeDefinition[] = [
  {
    level: 1,
    name: 'فأس خشبي',
    multiplier: 1,
    baseDamage: 12,
    upgradeCost: 0,
    headColor: '#9c6b3f',
    handleColor: '#5c3c20',
    accentColor: '#b58454',
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    metalness: 0.05,
    roughness: 0.88,
  },
  {
    level: 2,
    name: 'فأس حجري',
    multiplier: 2,
    baseDamage: 24,
    upgradeCost: 220,
    headColor: '#78716c',
    handleColor: '#5c3c20',
    accentColor: '#a8a29e',
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    metalness: 0.15,
    roughness: 0.78,
  },
  {
    level: 3,
    name: 'فأس حديدي',
    multiplier: 3.5,
    baseDamage: 48,
    upgradeCost: 900,
    headColor: '#d6d3d1',
    handleColor: '#4a3219',
    accentColor: '#f5f5f4',
    emissiveColor: '#38bdf8',
    emissiveIntensity: 0.08,
    metalness: 0.78,
    roughness: 0.28,
  },
  {
    level: 4,
    name: 'فأس ذهبي',
    multiplier: 6,
    baseDamage: 95,
    upgradeCost: 3400,
    headColor: '#fbbf24',
    handleColor: '#442615',
    accentColor: '#fef08a',
    emissiveColor: '#d97706',
    emissiveIntensity: 0.22,
    metalness: 0.92,
    roughness: 0.18,
  },
  {
    level: 5,
    name: 'فأس ألماسي',
    multiplier: 10,
    baseDamage: 195,
    upgradeCost: 11500,
    headColor: '#22d3ee',
    handleColor: '#27272a',
    accentColor: '#a5f3fc',
    emissiveColor: '#0891b2',
    emissiveIntensity: 0.45,
    metalness: 0.65,
    roughness: 0.14,
  },
  {
    level: 6,
    name: 'فأس النذرايت',
    multiplier: 16,
    baseDamage: 410,
    upgradeCost: 38000,
    headColor: '#443635',
    handleColor: '#18181b',
    accentColor: '#f97316',
    emissiveColor: '#ea580c',
    emissiveIntensity: 0.58,
    metalness: 0.85,
    roughness: 0.24,
  },
  {
    level: 7,
    name: 'فأس أسطوري',
    multiplier: 25,
    baseDamage: 880,
    upgradeCost: 120000,
    headColor: '#a855f7',
    handleColor: '#1e1b4b',
    accentColor: '#f0abfc',
    emissiveColor: '#9333ea',
    emissiveIntensity: 0.85,
    metalness: 0.88,
    roughness: 0.15,
  },
  {
    level: 8,
    name: 'فأس كوني',
    multiplier: 40,
    baseDamage: 1850,
    upgradeCost: 380000,
    headColor: '#38bdf8',
    handleColor: '#09090b',
    accentColor: '#fde047',
    emissiveColor: '#c084fc',
    emissiveIntensity: 1.1,
    metalness: 0.95,
    roughness: 0.1,
  },
];

export const SKILLS: Record<
  SkillId,
  {
    id: SkillId;
    name: string;
    description: string;
    maxLevel: number;
    baseCost: number;
    costScale: number;
    effectText: (level: number) => string;
  }
> = {
  speed: {
    id: 'speed',
    name: 'سرعة التكسير',
    description: 'يقلل زمن التأرجح ويزيد عدد الضربات في الثانية',
    maxLevel: 15,
    baseCost: 120,
    costScale: 1.55,
    effectText: (lvl) => `+${lvl * 12}% سرعة`,
  },
  crit: {
    id: 'crit',
    name: 'الضربة الحرجة',
    description: 'يرفع فرصة الضربة الحرجة (2.4x ضرر إضافي)',
    maxLevel: 15,
    baseCost: 150,
    costScale: 1.6,
    effectText: (lvl) => `${Math.min(5 + lvl * 3.5, 65).toFixed(1)}% فرصة`,
  },
  luck: {
    id: 'luck',
    name: 'حظ المعادن',
    description: 'يزيد فرصة ظهور المعادن النادرة ومعادن المذبح',
    maxLevel: 15,
    baseCost: 180,
    costScale: 1.65,
    effectText: (lvl) => `+${lvl * 15}% حظ`,
  },
};

export const SKINS: Record<SkinId, SkinDefinition> = {
  steve: {
    id: 'steve',
    name: 'ستيف',
    title: 'عامل المناجم الكلاسيكي',
    rarity: 'نادر',
    dropWeight: 42,
    speedBonus: 35,
    marketBonus: 0,
    doubleStrikeChance: 0,
    powerBonus: 0,
    rareLuckBonus: 0,
    accentHex: '#38bdf8',
    bonusLabels: ['سرعة التكسير +35%'],
  },
  villager: {
    id: 'villager',
    name: 'فلجر',
    title: 'تاجر القرية الذكي',
    rarity: 'ملحمي',
    dropWeight: 30,
    speedBonus: 55,
    marketBonus: 25,
    doubleStrikeChance: 0,
    powerBonus: 0,
    rareLuckBonus: 0,
    accentHex: '#10b981',
    bonusLabels: ['سرعة التكسير +55%', 'بيع بالمتجر +25%'],
  },
  enderman: {
    id: 'enderman',
    name: 'اندر مان',
    title: 'حارس أبعاد الإندر',
    rarity: 'أسطوري',
    dropWeight: 20,
    speedBonus: 85,
    marketBonus: 0,
    doubleStrikeChance: 0.45,
    powerBonus: 0,
    rareLuckBonus: 0,
    accentHex: '#a855f7',
    bonusLabels: ['سرعة التكسير +85%', 'ضربة مزدوجة (45%)'],
  },
  dragon: {
    id: 'dragon',
    name: 'التنين',
    title: 'تنين الإندر العظيم',
    rarity: 'كوني',
    dropWeight: 8,
    speedBonus: 140,
    marketBonus: 0,
    doubleStrikeChance: 0,
    powerBonus: 50,
    rareLuckBonus: 25,
    accentHex: '#f43f5e',
    bonusLabels: ['سرعة +140%', 'قوة التكسير +50%', 'حظ نادر +25%'],
  },
};

export const SKIN_ORDER: SkinId[] = ['steve', 'villager', 'enderman', 'dragon'];

export function getSkillCost(skillId: SkillId, currentLevel: number): number {
  const s = SKILLS[skillId];
  return Math.round(s.baseCost * Math.pow(s.costScale, currentLevel));
}

export function getSkinStarMultiplier(stars: number): number {
  return 1 + Math.max(0, stars - 1) * 0.12;
}

export function createInitialPlayerState(id = 'local-miner', username = 'معدّن الإندر'): PlayerState {
  return {
    id,
    username,
    coins: 0,
    points: 0,
    blocksBroken: 0,
    pickaxeLevel: 1,
    unlockedZones: ['surface'],
    currentZone: 'surface',
    skills: {
      speed: 0,
      crit: 0,
      luck: 0,
    },
    inventory: {},
    altarSlots: {
      raw_netherite: false,
      ender_crystal: false,
      star_shard: false,
    },
    skins: {
      steve: undefined,
      villager: undefined,
      enderman: undefined,
      dragon: undefined,
    },
    equippedSkin: null,
    autoMinerActive: false,
    autoMinerExpiresAt: 0,
    autoMinerPausedRemainingMs: 0,
    banned: false,
    banReason: '',
    soundMuted: false,
    soundVolume: 0.8,
  };
}

export function getAutoMinerRemainingMs(
  player: Pick<PlayerState, 'autoMinerActive' | 'autoMinerExpiresAt' | 'autoMinerPausedRemainingMs'>,
  now = Date.now()
): number {
  if (player.autoMinerActive) {
    return Math.max(0, player.autoMinerExpiresAt - now);
  }
  if ((player.autoMinerPausedRemainingMs || 0) > 0) {
    return Math.max(0, player.autoMinerPausedRemainingMs);
  }
  return Math.max(0, player.autoMinerExpiresAt - now);
}

export function formatRemainingDuration(msLeft: number): string {
  const totalSeconds = Math.max(0, Math.ceil(msLeft / 1000));
  if (totalSeconds <= 0) return '0 ثانية';
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (days > 0) {
    return hours > 0 ? `${days} يوم و ${hours} ساعة` : `${days} يوم`;
  }
  if (hours > 0) {
    return `${hours} س و ${mins} د و ${secs} ث`;
  }
  if (mins > 0) {
    return `${mins} دقيقة و ${secs} ثانية`;
  }
  return `${secs} ثانية`;
}

export function formatNum(n: number): string {
  return Math.floor(n).toLocaleString('en-US');
}
