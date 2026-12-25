import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Award,
  Ban,
  Camera,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Hammer,
  Lock,
  LogOut,
  Pickaxe,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Store,
  Trophy,
  Wrench,
} from 'lucide-react';
import { AltarSkinsPanel } from './components/AltarSkinsPanel';
import { AuthSetupModal } from './components/AuthSetupModal';
import { CashShopPanel } from './components/CashShopPanel';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { MarketplacePanel } from './components/MarketplacePanel';
import { MiningCanvas } from './components/MiningCanvas';
import { TopBar } from './components/TopBar';
import { UpgradesPanel } from './components/UpgradesPanel';
import {
  ALTAR_ORE_IDS,
  computePlayerLevel,
  formatNum,
  getAutoMinerRemainingMs,
  getSkillCost,
  getSkinStarMultiplier,
  ORES,
  PICKAXES,
  SKILLS,
  SKIN_ORDER,
  SKINS,
  ZONE_ORDER,
  ZONES,
} from './data/gameConfig';
import {
  auth,
  buyCloudMarketListing,
  cancelCloudMarketListing,
  claimCloudSellerPayouts,
  completeGoogleRedirectSignIn,
  createCloudMarketListing,
  loadLocalMarketListings,
  loadLocalState,
  loadOrCreateCloudPlayer,
  saveLocalMarketListings,
  saveLocalState,
  signInWithEmail,
  signInWithGooglePopup,
  signOutFirebase,
  signUpWithEmail,
  subscribeLeaderboard,
  subscribeMarketListings,
  subscribeSiteConfig,
  subscribeUserProfile,
  syncCloudPlayerState,
  testFirestoreConnection,
} from './lib/firebase';
import {
  FloatingHit,
  LeaderboardEntry,
  MarketListing,
  OreId,
  PlayerState,
  SiteConfig,
  SkillId,
  SkinId,
  TabId,
  ZoneId,
} from './types/game';
import { soundEngine } from './utils/audio';

function rollOreForZone(zoneId: ZoneId, luckLevel: number, skinRareLuckPct: number): OreId {
  const oreIds = ZONES[zoneId].ores;
  const luckMult = 1 + luckLevel * 0.15 + skinRareLuckPct / 100;

  const weighted = oreIds.map((id) => {
    const def = ORES[id];
    const rareBoost =
      def.rarity === 'mythic'
        ? luckMult * 1.35
        : def.rarity === 'rare'
          ? luckMult * 1.15
          : def.rarity === 'uncommon'
            ? 1 + (luckMult - 1) * 0.45
            : 1;
    return { id, w: def.weight * rareBoost };
  });

  const total = weighted.reduce((acc, item) => acc + item.w, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) return item.id;
  }
  return weighted[0].id;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#131314] p-6 text-center text-white">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#1b1c1f] p-6">
            <h2 className="text-lg font-extrabold text-rose-400">حدث خطأ غير متوقع</h2>
            <p className="mt-2 text-xs text-gray-300 break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-purple-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              إعادة تحميل اللعبة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function EnderMinesApp() {
  const [player, setPlayer] = useState<PlayerState>(() => {
    const init = loadLocalState();
    soundEngine.muted = init.soundMuted;
    soundEngine.volume = init.soundVolume;
    return init;
  });
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>({
    maintenanceMode: false,
    maintenanceMessage: '',
  });

  const [activeTab, setActiveTab] = useState<TabId>('mine');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [holdMining, setHoldMining] = useState(false);
  const [cameraOrbitMode, setCameraOrbitMode] = useState(false);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalSection, setAuthModalSection] = useState<'account' | 'settings'>('account');

  // Active Ore block state
  const [currentOreId, setCurrentOreId] = useState<OreId>(() =>
    rollOreForZone(player.currentZone, player.skills.luck, 0)
  );
  const [oreHp, setOreHp] = useState<number>(() => ORES[currentOreId].hp);
  const [externalStrikeSeq, setExternalStrikeSeq] = useState(0);
  const [floatingHits, setFloatingHits] = useState<FloatingHit[]>([]);

  // Market & Leaderboard state
  const [marketListings, setMarketListings] = useState<MarketListing[]>(() =>
    loadLocalMarketListings()
  );
  const [marketBusyId, setMarketBusyId] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  // Altar pull state
  const [lastPullResult, setLastPullResult] = useState<{
    skinId: SkinId;
    stars: number;
    isDuplicate: boolean;
  } | null>(null);
  const [isPullingPack, setIsPullingPack] = useState(false);

  // Notification banner
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const hitCounterRef = useRef(1);
  const strikeBtnPointersRef = useRef<Set<number>>(new Set());
  const syncTimerRef = useRef<number | null>(null);
  const isDirtyRef = useRef(false);
  const skipNextSyncRef = useRef(false);
  const playerRef = useRef(player);
  playerRef.current = player;

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  // Derived stats
  const activeStats = useMemo(() => {
    const pickaxe = PICKAXES[Math.max(0, Math.min(PICKAXES.length - 1, player.pickaxeLevel - 1))];
    const skinDef = player.equippedSkin ? SKINS[player.equippedSkin] : null;
    const skinStars = player.equippedSkin ? player.skins[player.equippedSkin]?.stars ?? 1 : 1;
    const starMult = skinDef ? getSkinStarMultiplier(skinStars) : 1;

    const speedFactor =
      1 + player.skills.speed * 0.12 + ((skinDef?.speedBonus ?? 0) / 100) * starMult;
    const swingIntervalMs = Math.max(90, Math.round(360 / speedFactor));

    const powerMult = 1 + ((skinDef?.powerBonus ?? 0) / 100) * starMult;
    const critChance = Math.min(0.65, 0.05 + player.skills.crit * 0.035);
    const doubleStrikeChance = skinDef
      ? Math.min(0.85, skinDef.doubleStrikeChance * starMult)
      : 0;
    const rareLuckPct = (skinDef?.rareLuckBonus ?? 0) * starMult;
    const levelInfo = computePlayerLevel(player.points);
    const hasAutoMinerSub = getAutoMinerRemainingMs(player) > 0;

    return {
      pickaxe,
      skinDef,
      skinStars,
      starMult,
      swingIntervalMs,
      powerMult,
      critChance,
      doubleStrikeChance,
      rareLuckPct,
      levelInfo,
      hasAutoMinerSub,
    };
  }, [player]);

  const isAdminUser = Boolean(
    cloudUser?.email === 'mahdimhmd06mm@gmail.com' && cloudUser?.emailVerified
  );

  // Keep sound engine synced
  useEffect(() => {
    soundEngine.muted = player.soundMuted;
    soundEngine.volume = player.soundVolume;
  }, [player.soundMuted, player.soundVolume]);

  // Test Firestore connection & resolve any pending Google redirect login on boot
  useEffect(() => {
    testFirestoreConnection();
    completeGoogleRedirectSignIn().then((user) => {
      if (user) {
        showToast('تم تسجيل الدخول بحساب Google بنجاح!');
      }
    });
  }, [showToast]);

  // Global Site Maintenance Mode Subscription
  useEffect(() => {
    const unsub = subscribeSiteConfig((cfg) => {
      setSiteConfig(cfg);
    });
    return unsub;
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const loaded = await loadOrCreateCloudPlayer(user, playerRef.current);
          let claimedCoins = 0;
          if (!loaded.banned) {
            try {
              claimedCoins = await claimCloudSellerPayouts(user.uid);
            } catch {
              claimedCoins = 0;
            }
          }
          const finalState =
            claimedCoins > 0
              ? {
                  ...loaded,
                  coins:
                    loaded.coins +
                    (loaded.equippedSkin === 'villager'
                      ? Math.round(claimedCoins * 1.25)
                      : claimedCoins),
                }
              : loaded;

          skipNextSyncRef.current = true;
          isDirtyRef.current = false;
          setPlayer(finalState);
          const nextOre = rollOreForZone(finalState.currentZone, finalState.skills.luck, 0);
          setCurrentOreId(nextOre);
          setOreHp(ORES[nextOre].hp);
          if (claimedCoins > 0) {
            showToast(`تم استلام ${formatNum(claimedCoins)} عملة من مبيعاتك في المتجر!`);
          }
        } catch {
          // Handled inside firebase.ts
        }
      }
    });
    return unsub;
  }, [showToast]);

  // Live User Profile Subscription (receives admin bans, granted subscriptions, granted skins/heroes)
  useEffect(() => {
    if (!cloudUser) return;
    const unsub = subscribeUserProfile(
      cloudUser.uid,
      cloudUser.displayName || 'معدّن الإندر',
      (remote) => {
        setPlayer((prev) => {
          const nowMs = Date.now();
          const remoteRem = getAutoMinerRemainingMs(remote, nowMs);
          const prevRem = getAutoMinerRemainingMs(prev, nowMs);
          const subExtended = remoteRem > prevRem + 5000;
          const subChanged =
            remote.autoMinerExpiresAt !== prev.autoMinerExpiresAt ||
            remote.autoMinerPausedRemainingMs !== prev.autoMinerPausedRemainingMs;
          const banChanged =
            remote.banned !== prev.banned || remote.banReason !== prev.banReason;

          let mergedSkins = { ...prev.skins };
          let skinGranted = false;
          if (!isDirtyRef.current) {
            SKIN_ORDER.forEach((id) => {
              const rSkin = remote.skins[id];
              const lSkin = prev.skins[id];
              if (rSkin && (!lSkin || rSkin.stars !== lSkin.stars)) {
                skinGranted = true;
              }
            });
            mergedSkins = { ...remote.skins };
          } else {
            SKIN_ORDER.forEach((id) => {
              const rSkin = remote.skins[id];
              const lSkin = prev.skins[id];
              if (rSkin && (!lSkin || rSkin.stars > lSkin.stars)) {
                skinGranted = true;
                mergedSkins[id] = rSkin;
              }
            });
          }

          const nextUsername = !isDirtyRef.current ? remote.username : prev.username;
          const nextEquippedSkin = !isDirtyRef.current ? remote.equippedSkin : prev.equippedSkin;

          if (
            !subChanged &&
            !banChanged &&
            !skinGranted &&
            nextUsername === prev.username &&
            nextEquippedSkin === prev.equippedSkin
          ) {
            return prev;
          }

          if (subExtended) {
            showToast('تم تفعيل أو تمديد اشتراك التكسير التلقائي لحسابك!');
          } else if (skinGranted) {
            showToast('تمت إضافة سكن / بطل جديد لحسابك من الإدارة!');
          }

          skipNextSyncRef.current = true;
          const applyRemoteSub = !isDirtyRef.current || subExtended;
          const nextExpiresAt = applyRemoteSub ? remote.autoMinerExpiresAt : prev.autoMinerExpiresAt;
          const nextPausedMs = applyRemoteSub ? remote.autoMinerPausedRemainingMs : prev.autoMinerPausedRemainingMs;
          const nextAutoActive = applyRemoteSub
            ? remote.autoMinerExpiresAt <= nowMs
              ? false
              : subExtended
                ? true
                : remote.autoMinerActive
            : prev.autoMinerActive;

          return {
            ...prev,
            username: nextUsername,
            banned: remote.banned,
            banReason: remote.banReason,
            autoMinerExpiresAt: nextExpiresAt,
            autoMinerPausedRemainingMs: nextPausedMs,
            autoMinerActive: nextAutoActive,
            skins: mergedSkins,
            equippedSkin: nextEquippedSkin,
          };
        });
      }
    );
    return unsub;
  }, [cloudUser, showToast]);

  // Live Leaderboard Subscription (public non-PII collection)
  useEffect(() => {
    const unsub = subscribeLeaderboard((entries) => {
      setLeaderboard(entries);
    });
    return unsub;
  }, []);

  // Live Marketplace Subscription when authenticated
  useEffect(() => {
    if (!authReady || !cloudUser) {
      setMarketListings(loadLocalMarketListings());
      return;
    }
    const unsub = subscribeMarketListings(cloudUser.uid, (items) => {
      setMarketListings(items);
    });
    return unsub;
  }, [authReady, cloudUser]);

  // Local persistence + Debounced Firestore Sync (respects >= 1.5s debounce)
  useEffect(() => {
    saveLocalState(player);
    if (!cloudUser || player.banned) return;

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    isDirtyRef.current = true;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncCloudPlayerState(player, cloudUser.uid)
        .then(() => {
          isDirtyRef.current = false;
        })
        .catch(() => {});
    }, 1800);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [player, cloudUser]);

  const pushFloatingHit = useCallback((hit: Omit<FloatingHit, 'id'>) => {
    const id = hitCounterRef.current++;
    setFloatingHits((prev) => [...prev.slice(-14), { ...hit, id }]);
    window.setTimeout(() => {
      setFloatingHits((prev) => prev.filter((item) => item.id !== id));
    }, 760);
  }, []);

  // Core Mining Strike Handler
  const handleSwingStrike = useCallback(
    (screenX: number, screenY: number) => {
      const ore = ORES[currentOreId];
      const isCrit = Math.random() < activeStats.critChance;
      const isDouble = Math.random() < activeStats.doubleStrikeChance;

      let dmg = Math.round(activeStats.pickaxe.baseDamage * activeStats.powerMult);
      if (isCrit) dmg = Math.round(dmg * 2.4);
      if (isDouble) dmg = Math.round(dmg * 1.85);

      const nextHp = oreHp - dmg;
      const offsetX = screenX + (Math.random() - 0.5) * 44;
      const offsetY = screenY - 24 + (Math.random() - 0.5) * 18;

      if (nextHp > 0) {
        setOreHp(nextHp);
        soundEngine.playHit(isCrit || isDouble, 0.9 + (1 - nextHp / ore.hp) * 0.3);
        pushFloatingHit({
          text: `-${formatNum(dmg)}`,
          subtext: isDouble ? 'ضربة مزدوجة!' : isCrit ? 'ضربة حرجة!' : undefined,
          isCrit: isCrit || isDouble,
          isDouble,
          x: offsetX,
          y: offsetY,
          color: isDouble ? '#e879f9' : isCrit ? '#fbbf24' : '#f3f4f6',
        });
      } else {
        const gainedCoins = ore.coinValue;
        const gainedPoints = Math.round(ore.pointValue * activeStats.pickaxe.multiplier);
        const bonusDrop = Math.random() < Math.min(0.35, player.skills.luck * 0.02) ? 2 : 1;

        soundEngine.playBreak(ore.rarity === 'rare' || ore.rarity === 'mythic');

        pushFloatingHit({
          text: `+${formatNum(gainedCoins)} عملة`,
          subtext: `+${formatNum(gainedPoints)} نقطة · +${bonusDrop} ${ore.name}`,
          isCrit: true,
          isBreak: true,
          x: screenX,
          y: screenY - 36,
          color: ore.veinColor,
        });

        setPlayer((prev) => ({
          ...prev,
          coins: prev.coins + gainedCoins,
          points: prev.points + gainedPoints,
          blocksBroken: prev.blocksBroken + 1,
          inventory: {
            ...prev.inventory,
            [ore.id]: (prev.inventory[ore.id] || 0) + bonusDrop,
          },
        }));

        const nextOreId = rollOreForZone(
          player.currentZone,
          player.skills.luck,
          activeStats.rareLuckPct
        );
        setCurrentOreId(nextOreId);
        setOreHp(ORES[nextOreId].hp);
      }
    },
    [
      activeStats,
      currentOreId,
      oreHp,
      player.currentZone,
      player.skills.luck,
      pushFloatingHit,
    ]
  );

  // Auto-Miner Subscription Loop (500 IQD / month)
  const strikeRef = useRef(handleSwingStrike);
  strikeRef.current = handleSwingStrike;

  useEffect(() => {
    if (!player.autoMinerActive || !activeStats.hasAutoMinerSub) return;
    if (player.banned || (siteConfig.maintenanceMode && !isAdminUser)) return;
    if (activeTab !== 'mine' || authModalOpen) return;

    const timer = window.setInterval(() => {
      if (Date.now() >= playerRef.current.autoMinerExpiresAt) {
        setPlayer((prev) => ({
          ...prev,
          autoMinerActive: false,
          autoMinerExpiresAt: 0,
          autoMinerPausedRemainingMs: 0,
        }));
        showToast('انتهت مدة اشتراك التكسير التلقائي', 'error');
        return;
      }
      setExternalStrikeSeq((s) => s + 1);
      strikeRef.current(window.innerWidth / 2, window.innerHeight * 0.42);
    }, activeStats.swingIntervalMs);

    return () => window.clearInterval(timer);
  }, [
    player.autoMinerActive,
    player.banned,
    siteConfig.maintenanceMode,
    isAdminUser,
    activeStats.hasAutoMinerSub,
    activeStats.swingIntervalMs,
    activeTab,
    authModalOpen,
    showToast,
  ]);

  // Ensure hold-to-mine button tracks all fingers and releases cleanly only when last finger lifts
  useEffect(() => {
    const releasePointer = (e: PointerEvent) => {
      strikeBtnPointersRef.current.delete(e.pointerId);
      if (strikeBtnPointersRef.current.size === 0) {
        setHoldMining(false);
      }
    };
    const releaseAll = () => {
      strikeBtnPointersRef.current.clear();
      setHoldMining(false);
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('blur', releaseAll);
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'mine' || authModalOpen) {
      strikeBtnPointersRef.current.clear();
      setHoldMining(false);
    }
  }, [activeTab, authModalOpen]);

  // Zone selection / unlock
  const handleSelectZone = (zoneId: ZoneId) => {
    const zone = ZONES[zoneId];
    if (player.unlockedZones.includes(zoneId)) {
      if (player.currentZone === zoneId) return;
      const nextOre = rollOreForZone(zoneId, player.skills.luck, activeStats.rareLuckPct);
      setPlayer((prev) => ({ ...prev, currentZone: zoneId }));
      setCurrentOreId(nextOre);
      setOreHp(ORES[nextOre].hp);
      return;
    }

    if (player.coins < zone.unlockCost) {
      showToast(`تحتاج ${formatNum(zone.unlockCost)} عملة لفتح ${zone.name}`, 'error');
      return;
    }

    soundEngine.playUpgrade();
    const nextOre = rollOreForZone(zoneId, player.skills.luck, activeStats.rareLuckPct);
    setPlayer((prev) => ({
      ...prev,
      coins: prev.coins - zone.unlockCost,
      unlockedZones: [...prev.unlockedZones, zoneId],
      currentZone: zoneId,
    }));
    setCurrentOreId(nextOre);
    setOreHp(ORES[nextOre].hp);
    showToast(`تم فتح ${zone.name}!`);
  };

  // Pickaxe & Skills
  const handleUpgradePickaxe = () => {
    const nextPickaxe = PICKAXES[player.pickaxeLevel];
    if (!nextPickaxe) return;
    if (player.coins < nextPickaxe.upgradeCost) {
      showToast('رصيد العملات غير كافٍ للترقية', 'error');
      return;
    }
    soundEngine.playUpgrade();
    setPlayer((prev) => ({
      ...prev,
      coins: prev.coins - nextPickaxe.upgradeCost,
      pickaxeLevel: nextPickaxe.level,
    }));
    showToast(`تمت الترقية إلى ${nextPickaxe.name} (${nextPickaxe.multiplier}x)!`);
  };

  const handleUpgradeSkill = (skillId: SkillId) => {
    const def = SKILLS[skillId];
    const currLvl = player.skills[skillId] || 0;
    if (currLvl >= def.maxLevel) return;
    const cost = getSkillCost(skillId, currLvl);
    if (player.coins < cost) {
      showToast('رصيد العملات غير كافٍ', 'error');
      return;
    }
    soundEngine.playUpgrade();
    setPlayer((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      skills: {
        ...prev.skills,
        [skillId]: currLvl + 1,
      },
    }));
  };

  const handleQuickSellOre = (oreId: OreId, qty: number) => {
    const owned = player.inventory[oreId] || 0;
    if (owned < qty || qty <= 0) return;
    const mult = player.equippedSkin === 'villager' ? 1.25 : 1;
    const earned = Math.round(ORES[oreId].coinValue * qty * mult);

    soundEngine.playUpgrade();
    setPlayer((prev) => {
      const nextInv = { ...prev.inventory };
      const rem = (nextInv[oreId] || 0) - qty;
      if (rem <= 0) delete nextInv[oreId];
      else nextInv[oreId] = rem;
      return { ...prev, coins: prev.coins + earned, inventory: nextInv };
    });
    showToast(`تم بيع ${qty} × ${ORES[oreId].name} مقابل ${formatNum(earned)} عملة`);
  };

  const handleQuickSellAll = () => {
    const mult = player.equippedSkin === 'villager' ? 1.25 : 1;
    let earned = 0;
    (Object.entries(player.inventory) as [OreId, number][]).forEach(([id, qty]) => {
      if (qty > 0) earned += Math.round(ORES[id].coinValue * qty * mult);
    });
    if (earned <= 0) return;
    soundEngine.playUpgrade();
    setPlayer((prev) => ({ ...prev, coins: prev.coins + earned, inventory: {} }));
    showToast(`تم بيع جميع المعادن مقابل ${formatNum(earned)} عملة`);
  };

  // Altar & Skins
  const handlePlaceAltarOre = (oreId: OreId) => {
    if (!ALTAR_ORE_IDS.includes(oreId)) return;
    const slotKey = oreId as keyof PlayerState['altarSlots'];
    if (player.altarSlots[slotKey]) return;
    const owned = player.inventory[oreId] || 0;
    if (owned < 1) {
      showToast(`تحتاج إلى 1 ${ORES[oreId].name}`, 'error');
      return;
    }

    soundEngine.playHit(true, 1.3);
    setPlayer((prev) => {
      const nextInv = { ...prev.inventory };
      const rem = (nextInv[oreId] || 0) - 1;
      if (rem <= 0) delete nextInv[oreId];
      else nextInv[oreId] = rem;
      return {
        ...prev,
        inventory: nextInv,
        altarSlots: { ...prev.altarSlots, [slotKey]: true },
      };
    });
  };

  const handleOpenPack = async () => {
    const ready = ALTAR_ORE_IDS.every(
      (id) => player.altarSlots[id as keyof PlayerState['altarSlots']]
    );
    if (!ready || isPullingPack) return;

    setIsPullingPack(true);
    try {
      const totalW = SKIN_ORDER.reduce((s, id) => s + SKINS[id].dropWeight, 0);
      let r = Math.random() * totalW;
      let rolled: SkinId = 'steve';
      for (const id of SKIN_ORDER) {
        r -= SKINS[id].dropWeight;
        if (r <= 0) {
          rolled = id;
          break;
        }
      }
      soundEngine.playPackOpen();
      const existing = player.skins[rolled];
      const nextStars = existing ? existing.stars + 1 : 1;
      const isDup = Boolean(existing);

      setPlayer((prev) => ({
        ...prev,
        altarSlots: { raw_netherite: false, ender_crystal: false, star_shard: false },
        skins: {
          ...prev.skins,
          [rolled]: {
            skinId: rolled,
            stars: nextStars,
            equipped: prev.equippedSkin === rolled,
          },
        },
      }));
      setLastPullResult({ skinId: rolled, stars: nextStars, isDuplicate: isDup });
      showToast(
        isDup
          ? `ترقية نجوم! ${SKINS[rolled].name} أصبح ${nextStars}★`
          : `حصلت على سكن جديد: ${SKINS[rolled].name}!`
      );
    } finally {
      setIsPullingPack(false);
    }
  };

  const handleEquipSkin = (skinId: SkinId | null) => {
    setPlayer((prev) => {
      const nextSkins = { ...prev.skins };
      SKIN_ORDER.forEach((id) => {
        if (nextSkins[id]) {
          nextSkins[id] = { ...nextSkins[id]!, equipped: id === skinId };
        }
      });
      return { ...prev, skins: nextSkins, equippedSkin: skinId };
    });
  };

  // Auto-Miner explicit ON / OFF controls (pausing freezes remaining time so zero time is wasted!)
  const handleTurnOnAutoMiner = () => {
    const now = Date.now();
    const rem = getAutoMinerRemainingMs(playerRef.current, now);
    if (rem <= 0) {
      showToast('الاشتراك مقفل: يتطلب الدفع عبر بوابة دفع أو التفعيل من الإدارة', 'error');
      setActiveTab('cashshop');
      return;
    }
    if (playerRef.current.autoMinerActive && playerRef.current.autoMinerExpiresAt > now) {
      return;
    }
    setPlayer((prev) => {
      const currentNow = Date.now();
      const preserved = getAutoMinerRemainingMs(prev, currentNow);
      if (preserved <= 0) return prev;
      return {
        ...prev,
        autoMinerActive: true,
        autoMinerExpiresAt: currentNow + preserved,
        autoMinerPausedRemainingMs: 0,
      };
    });
    showToast('تم تشغيل التكسير التلقائي');
  };

  const handleTurnOffAutoMiner = () => {
    const now = Date.now();
    const rem = getAutoMinerRemainingMs(playerRef.current, now);
    if (!playerRef.current.autoMinerActive && playerRef.current.autoMinerPausedRemainingMs > 0) {
      return;
    }
    setPlayer((prev) => {
      const currentNow = Date.now();
      const preserved = getAutoMinerRemainingMs(prev, currentNow);
      return {
        ...prev,
        autoMinerActive: false,
        autoMinerExpiresAt: 0,
        autoMinerPausedRemainingMs: preserved,
      };
    });
    if (rem > 0) {
      showToast('تم إيقاف التكسير التلقائي وحفظ الوقت المتبقي');
    }
  };

  const handleToggleAutoMiner = () => {
    if (playerRef.current.autoMinerActive) {
      handleTurnOffAutoMiner();
    } else {
      handleTurnOnAutoMiner();
    }
  };

  const shortcutHandlersRef = useRef({ handleSelectZone, handleToggleAutoMiner });
  shortcutHandlersRef.current = { handleSelectZone, handleToggleAutoMiner };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'mine' || authModalOpen) return;
      if (playerRef.current.banned || (siteConfig.maintenanceMode && !isAdminUser)) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Digit1') {
        shortcutHandlersRef.current.handleSelectZone('surface');
      } else if (e.code === 'Digit2') {
        shortcutHandlersRef.current.handleSelectZone('cavern');
      } else if (e.code === 'Digit3') {
        shortcutHandlersRef.current.handleSelectZone('ender');
      } else if (e.code === 'KeyQ') {
        shortcutHandlersRef.current.handleToggleAutoMiner();
      } else if (e.code === 'KeyR') {
        setCameraOrbitMode(false);
        setResetCameraSeq((s) => s + 1);
      } else if (e.code === 'KeyC') {
        setCameraOrbitMode((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, authModalOpen, siteConfig.maintenanceMode, isAdminUser]);

  // Player Marketplace Actions
  const handleCreateListing = async (oreId: OreId, qty: number, price: number) => {
    const owned = player.inventory[oreId] || 0;
    if (owned < qty) return;

    if (cloudUser) {
      await createCloudMarketListing(cloudUser.uid, player.username, oreId, qty, price);
      setPlayer((prev) => {
        const nextInv = { ...prev.inventory };
        const rem = (nextInv[oreId] || 0) - qty;
        if (rem <= 0) delete nextInv[oreId];
        else nextInv[oreId] = rem;
        return { ...prev, inventory: nextInv };
      });
      showToast('تم نشر عرضك في متجر اللاعبين');
      return;
    }

    const nextListing: MarketListing = {
      id: `local-${Date.now()}`,
      seller_id: player.id,
      seller_name: player.username,
      ore_id: oreId,
      quantity: qty,
      price,
      created_at: new Date().toISOString(),
    };
    const nextListings = [nextListing, ...marketListings];
    saveLocalMarketListings(nextListings);
    setMarketListings(nextListings);
    setPlayer((prev) => {
      const nextInv = { ...prev.inventory };
      const rem = (nextInv[oreId] || 0) - qty;
      if (rem <= 0) delete nextInv[oreId];
      else nextInv[oreId] = rem;
      return { ...prev, inventory: nextInv };
    });
    showToast('تم عرض المعدن للبيع في المتجر');
  };

  const handleBuyListing = async (listing: MarketListing) => {
    if (player.coins < listing.price) {
      showToast('رصيد العملات غير كافٍ', 'error');
      return;
    }
    setMarketBusyId(listing.id);
    try {
      if (cloudUser) {
        await buyCloudMarketListing(cloudUser.uid, listing);
        soundEngine.playUpgrade();
        setPlayer((prev) => ({
          ...prev,
          coins: prev.coins - listing.price,
          inventory: {
            ...prev.inventory,
            [listing.ore_id]: (prev.inventory[listing.ore_id] || 0) + listing.quantity,
          },
        }));
        showToast(`تم شراء ${listing.quantity} × ${ORES[listing.ore_id].name}!`);
      } else {
        soundEngine.playUpgrade();
        const nextListings = marketListings.filter((l) => l.id !== listing.id);
        saveLocalMarketListings(nextListings);
        setMarketListings(nextListings);
        setPlayer((prev) => ({
          ...prev,
          coins: prev.coins - listing.price,
          inventory: {
            ...prev.inventory,
            [listing.ore_id]: (prev.inventory[listing.ore_id] || 0) + listing.quantity,
          },
        }));
        showToast(`تم شراء ${listing.quantity} × ${ORES[listing.ore_id].name}!`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشلت عملية الشراء', 'error');
    } finally {
      setMarketBusyId(null);
    }
  };

  const handleCancelListing = async (listing: MarketListing) => {
    setMarketBusyId(listing.id);
    try {
      if (cloudUser) {
        await cancelCloudMarketListing(listing.id);
      } else {
        const nextListings = marketListings.filter((l) => l.id !== listing.id);
        saveLocalMarketListings(nextListings);
        setMarketListings(nextListings);
      }
      setPlayer((prev) => ({
        ...prev,
        inventory: {
          ...prev.inventory,
          [listing.ore_id]: (prev.inventory[listing.ore_id] || 0) + listing.quantity,
        },
      }));
      showToast('تم إلغاء العرض واسترجاع المعادن');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إلغاء العرض', 'error');
    } finally {
      setMarketBusyId(null);
    }
  };

  const currentZoneDef = ZONES[player.currentZone];
  const currentOreDef = ORES[currentOreId];
  const hpPercent = Math.max(0, Math.min(100, (oreHp / currentOreDef.hp) * 100));

  // Banned Account Gate
  if (player.banned && !isAdminUser) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#131314] p-6 text-center text-gray-100">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#1b1c1f] p-6 shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/15 text-rose-400">
            <Ban className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-white">تم حظر هذا الحساب</h1>
          <p className="mt-2 text-xs sm:text-sm text-gray-300 leading-relaxed">
            {player.banReason || 'تم تعليق صلاحية الوصول إلى Ender Mines من قبل الإدارة.'}
          </p>
          {cloudUser && (
            <button
              onClick={async () => {
                await signOutFirebase();
                setCloudUser(null);
                setPlayer(loadLocalState());
              }}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#131314] px-4 py-2.5 text-xs font-extrabold text-gray-200 hover:bg-white/10 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Global Maintenance Gate (Controlled from Admin Dashboard -> app_config/site)
  if (siteConfig.maintenanceMode && !isAdminUser) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#131314] p-6 text-center text-gray-100">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/35 bg-[#1b1c1f] p-6 shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <Wrench className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-white">الموقع متوقف مؤقتاً للصيانة</h1>
          <p className="mt-2 text-xs sm:text-sm text-gray-300 leading-relaxed">
            {siteConfig.maintenanceMessage ||
              'نقوم حالياً بأعمال صيانة وتحديثات في Ender Mines. سنعود للعمل قريباً!'}
          </p>
          <div className="mt-5 border-t border-white/10 pt-4 text-[11px] text-gray-400">
            Ender Mines · مصنوعة من قبل شركة <strong className="text-gray-200">Stark</strong> · Firebase
          </div>
          <button
            onClick={() => {
              setAuthModalSection('account');
              setAuthModalOpen(true);
            }}
            className="mt-3 text-xs font-bold text-purple-300 hover:text-purple-200 underline cursor-pointer"
          >
            دخول حساب الإدارة
          </button>
        </div>

        <AuthSetupModal
          isOpen={authModalOpen}
          initialSection={authModalSection}
          player={player}
          isCloudUser={Boolean(cloudUser)}
          userEmail={cloudUser?.email ?? null}
          emailVerified={Boolean(cloudUser?.emailVerified)}
          onGoogleSignIn={async () => {
            const user = await signInWithGooglePopup();
            if (user) {
              setAuthModalOpen(false);
            }
            return user;
          }}
          onEmailSignIn={async (email, pw) => {
            await signInWithEmail(email, pw);
            setAuthModalOpen(false);
          }}
          onEmailSignUp={async (email, pw, name) => {
            await signUpWithEmail(email, pw, name);
            setAuthModalOpen(false);
          }}
          onSignOut={async () => {
            await signOutFirebase();
            setCloudUser(null);
            setPlayer(loadLocalState());
            setAuthModalOpen(false);
          }}
          onUpdateUsername={(name) => setPlayer((prev) => ({ ...prev, username: name }))}
          onToggleMute={() => setPlayer((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))}
          onChangeVolume={(vol) =>
            setPlayer((prev) => ({ ...prev, soundVolume: vol, soundMuted: vol <= 0.01 }))
          }
          onTurnOnAutoMiner={handleTurnOnAutoMiner}
          onTurnOffAutoMiner={handleTurnOffAutoMiner}
          onOpenCashShop={() => {}}
          onClose={() => setAuthModalOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#131314] text-gray-100">
      {isAdminUser && siteConfig.maintenanceMode && (
        <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200">
          <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
          <span>وضع الصيانة مفعّل حالياً للاعبين — تتصفح الموقع بصلاحية الإدارة</span>
        </div>
      )}

      <TopBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        coins={player.coins}
        points={player.points}
        currentZone={player.currentZone}
        username={player.username}
        isCloudUser={Boolean(cloudUser)}
        muted={player.soundMuted}
        onToggleMute={() =>
          setPlayer((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))
        }
        onOpenAccount={() => {
          setAuthModalSection('account');
          setAuthModalOpen(true);
        }}
        onOpenSettings={() => {
          setAuthModalSection('settings');
          setAuthModalOpen(true);
        }}
      />

      {/* Main 3D Viewport */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        <MiningCanvas
          zoneId={player.currentZone}
          oreId={currentOreId}
          oreHp={oreHp}
          oreMaxHp={currentOreDef.hp}
          blocksBroken={player.blocksBroken}
          externalStrikeSeq={externalStrikeSeq}
          externalHoldActive={holdMining}
          cameraOrbitMode={cameraOrbitMode}
          resetCameraSeq={resetCameraSeq}
          pickaxeLevel={player.pickaxeLevel}
          equippedSkin={player.equippedSkin}
          swingIntervalMs={activeStats.swingIntervalMs}
          isModalOpen={activeTab !== 'mine' || authModalOpen}
          floatingHits={floatingHits}
          onSwingStrike={handleSwingStrike}
        />

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none fixed top-16 sm:top-20 left-1/2 z-50 -translate-x-1/2 max-w-[92vw]">
            <div
              className={`rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold shadow-xl text-center ${
                toast.tone === 'error'
                  ? 'border-rose-500/40 bg-[#1b1c1f] text-rose-300'
                  : 'border-emerald-500/40 bg-[#1b1c1f] text-emerald-300'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Active Mining HUD */}
        {activeTab === 'mine' && (
          <>
            {/* Top-Center Compact Ore Health Bar */}
            <div className="pointer-events-none absolute top-2 sm:top-4 left-1/2 z-20 w-[min(410px,92vw)] -translate-x-1/2">
              <div className="rounded-xl border border-white/10 bg-[#131314]/90 px-3.5 py-2 sm:px-4 sm:py-2.5 shadow-lg">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <span
                      className="h-3 w-3 rounded-sm shrink-0"
                      style={{ backgroundColor: currentOreDef.veinColor }}
                    />
                    <span>{currentOreDef.name}</span>
                  </div>
                  <div className="font-mono-num text-[11px] text-gray-300">
                    {formatNum(oreHp)} / {formatNum(currentOreDef.hp)} HP
                  </div>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full transition-[width] duration-100"
                    style={{
                      width: `${hpPercent}%`,
                      backgroundColor: currentOreDef.veinColor,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-gray-400">
                  <span>
                    {currentZoneDef.name} ·{' '}
                    <span style={{ color: activeStats.levelInfo.rank.color }} className="font-bold">
                      م.{activeStats.levelInfo.level} {activeStats.levelInfo.rank.name}
                    </span>
                  </span>
                  <span className="font-semibold text-gray-300">
                    {cameraOrbitMode
                      ? 'وضع تدوير 3D'
                      : `فأس ${activeStats.pickaxe.multiplier}x`}
                  </span>
                </div>
              </div>
            </div>

            {/* Side Tactical Action Rail (Camera Orbit, Reset Camera, Collapse Controls) */}
            <div className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setCameraOrbitMode((m) => !m)}
                aria-label="تبديل تدوير الكاميرا 3D"
                title="تبديل تدوير الكاميرا 3D (C)"
                className={`flex min-h-[44px] min-w-[44px] sm:px-3 flex-col sm:flex-row items-center justify-center gap-1 rounded-xl border border-b-[3px] px-2 py-1.5 text-[10px] sm:text-xs font-extrabold shadow-lg active:border-b active:translate-y-[2px] transition-all cursor-pointer ${
                  cameraOrbitMode
                    ? 'border-purple-400 border-b-purple-600 bg-purple-500/30 text-white'
                    : 'border-white/15 border-b-black/80 bg-[#1b1c1f]/95 text-gray-200 hover:border-white/30 hover:text-white'
                }`}
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span className="leading-none">{cameraOrbitMode ? '3D نشط' : 'تدوير'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCameraOrbitMode(false);
                  setResetCameraSeq((s) => s + 1);
                }}
                aria-label="إعادة ضبط الكاميرا"
                title="إعادة ضبط الكاميرا (R)"
                className="flex min-h-[44px] min-w-[44px] sm:px-3 flex-col sm:flex-row items-center justify-center gap-1 rounded-xl border border-white/15 border-b-[3px] border-b-black/80 bg-[#1b1c1f]/95 px-2 py-1.5 text-[10px] sm:text-xs font-extrabold text-gray-200 shadow-lg hover:border-white/30 hover:text-white active:border-b active:translate-y-[2px] transition-all cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span className="leading-none">وسط</span>
              </button>

              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                aria-label={dockCollapsed ? 'إظهار لوحة التحكم' : 'إخفاء لوحة التحكم'}
                title={dockCollapsed ? 'إظهار لوحة التحكم' : 'إخفاء لوحة التحكم'}
                className="flex min-h-[44px] min-w-[44px] sm:px-3 flex-col sm:flex-row items-center justify-center gap-1 rounded-xl border border-white/15 border-b-[3px] border-b-black/80 bg-[#1b1c1f]/95 px-2 py-1.5 text-[10px] sm:text-xs font-extrabold text-gray-200 shadow-lg hover:border-white/30 hover:text-white active:border-b active:translate-y-[2px] transition-all cursor-pointer"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="h-4 w-4 shrink-0" />
                    <span className="leading-none">تحكم</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4 shrink-0" />
                    <span className="leading-none">إخفاء</span>
                  </>
                )}
              </button>
            </div>

            {/* Collapsible Bottom Tactile Mining Control Deck */}
            {!dockCollapsed && (
              <div className="absolute bottom-2.5 sm:bottom-4 left-1/2 z-20 w-[min(760px,95vw)] -translate-x-1/2">
                <div className="rounded-2xl border border-white/12 bg-[#1b1c1f]/95 p-2.5 sm:p-3.5 shadow-2xl space-y-2.5">
                  {/* Organized 3-Column Zone Grid + Optional Loadout Badge */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="grid flex-1 grid-cols-3 gap-1.5 sm:gap-2">
                      {ZONE_ORDER.map((zId, idx) => {
                        const z = ZONES[zId];
                        const unlocked = player.unlockedZones.includes(zId);
                        const active = player.currentZone === zId;
                        return (
                          <button
                            key={zId}
                            onClick={() => handleSelectZone(zId)}
                            className={`flex min-h-[42px] flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl border border-b-[3px] px-2 py-1.5 text-[11px] sm:text-xs font-extrabold transition-all active:border-b active:translate-y-[2px] cursor-pointer ${
                              active
                                ? 'border-white/35 bg-white/14 text-white shadow-md'
                                : unlocked
                                  ? 'border-white/10 border-b-black/80 bg-[#131314] text-gray-300 hover:text-white'
                                  : 'border-white/5 border-b-black/80 bg-[#131314]/80 text-gray-400 hover:border-white/20'
                            }`}
                            style={
                              active
                                ? {
                                    borderColor: z.accentHex,
                                    boxShadow: `0 0 14px ${z.accentHex}2a`,
                                  }
                                : undefined
                            }
                          >
                            <span className="flex items-center gap-1 truncate max-w-full">
                              <span className="hidden lg:inline font-mono-num text-[10px] text-gray-400">
                                [{idx + 1}]
                              </span>
                              {!unlocked && <Lock className="h-3 w-3 text-amber-400 shrink-0" />}
                              <span className="truncate">{z.name}</span>
                            </span>
                            {!unlocked && (
                              <span className="font-mono-num text-[10px] text-amber-300">
                                {formatNum(z.unlockCost)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Desktop Companion/Loadout Summary */}
                    <div className="hidden md:flex items-center gap-2 text-xs text-gray-300 shrink-0 pr-1">
                      {activeStats.skinDef ? (
                        <span className="flex items-center gap-1 text-purple-300 font-bold">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{activeStats.skinDef.name}</span>
                          <span className="font-mono-num text-amber-400 inline-flex items-center">
                            {activeStats.skinStars}
                            <Star className="h-3 w-3 fill-amber-400 mr-0.5" />
                          </span>
                        </span>
                      ) : (
                        <span
                          className="flex items-center gap-1 font-bold"
                          style={{ color: activeStats.levelInfo.rank.color }}
                        >
                          <Award className="h-3.5 w-3.5" />
                          <span>{activeStats.levelInfo.rank.name}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Full-Width Hero Tactile Strike Button (Multi-touch stays single-finger speed) */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      if (cameraOrbitMode) setCameraOrbitMode(false);
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore synthetic pointer events
                      }
                      strikeBtnPointersRef.current.add(e.pointerId);
                      setHoldMining(true);
                      if (strikeBtnPointersRef.current.size === 1) {
                        setExternalStrikeSeq((s) => s + 1);
                        handleSwingStrike(window.innerWidth / 2, window.innerHeight * 0.4);
                      }
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                      } catch {
                        // Ignore
                      }
                      strikeBtnPointersRef.current.delete(e.pointerId);
                      if (strikeBtnPointersRef.current.size === 0) {
                        setHoldMining(false);
                      }
                    }}
                    onPointerCancel={(e) => {
                      strikeBtnPointersRef.current.delete(e.pointerId);
                      if (strikeBtnPointersRef.current.size === 0) {
                        setHoldMining(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.code === 'Space' || e.code === 'Enter') {
                        e.preventDefault();
                        setHoldMining(true);
                      }
                    }}
                    onKeyUp={() => setHoldMining(false)}
                    className={`flex min-h-[56px] sm:min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border-b-4 px-5 py-2.5 text-sm sm:text-base font-black text-black touch-none select-none whitespace-nowrap cursor-pointer transition-all ${
                      holdMining
                        ? 'translate-y-[3px] border-b-0 brightness-110'
                        : 'hover:brightness-105 active:translate-y-[3px] active:border-b-0'
                    }`}
                    style={{
                      backgroundColor: currentZoneDef.accentHex,
                      borderBottomColor: 'rgba(0,0,0,0.45)',
                      boxShadow: holdMining
                        ? `0 0 24px ${currentZoneDef.accentHex}88`
                        : `0 6px 18px ${currentZoneDef.accentHex}44`,
                    }}
                  >
                    <Pickaxe
                      className={`h-5 w-5 shrink-0 transition-transform ${
                        holdMining ? '-rotate-12 scale-110' : ''
                      }`}
                    />
                    <span>{holdMining ? 'جاري التكسير...' : 'اضغط أو استمر للتكسير'}</span>
                    <span className="rounded-md bg-black/20 px-2 py-0.5 font-mono-num text-xs font-black">
                      {activeStats.pickaxe.multiplier}x
                    </span>
                  </button>

                  {/* Clean Controls Guide Line */}
                  <div className="hidden sm:flex items-center justify-between border-t border-white/5 pt-2 text-[11px] text-gray-400">
                    <span>
                      الكمبيوتر: كليك يسار أو <strong className="text-gray-200">Space / F</strong> للتكسير · كليك يمين للكاميرا
                    </span>
                    <span>
                      اختصارات: <strong className="text-gray-200">1-3</strong> المناطق · <strong className="text-gray-200">C</strong> تدوير · <strong className="text-gray-200">R</strong> الكاميرا
                    </span>
                  </div>
                  <div className="flex sm:hidden items-center justify-center text-[10px] text-gray-400">
                    <span>المس في أي مكان للتكسير · زر (تدوير) لتدوير الكاميرا 3D</span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Overlay Panels */}
        {activeTab !== 'mine' && (
          <div className="absolute inset-0 z-30 overflow-y-auto bg-black/55 p-3 sm:p-6">
            {activeTab === 'upgrades' && (
              <UpgradesPanel
                player={player}
                onUpgradePickaxe={handleUpgradePickaxe}
                onUpgradeSkill={handleUpgradeSkill}
                onQuickSellOre={handleQuickSellOre}
                onQuickSellAll={handleQuickSellAll}
                onClose={() => setActiveTab('mine')}
              />
            )}

            {activeTab === 'altar' && (
              <AltarSkinsPanel
                player={player}
                lastPullResult={lastPullResult}
                isPulling={isPullingPack}
                onPlaceAltarOre={handlePlaceAltarOre}
                onOpenPack={handleOpenPack}
                onEquipSkin={handleEquipSkin}
                onClose={() => setActiveTab('mine')}
              />
            )}

            {activeTab === 'market' && (
              <MarketplacePanel
                player={player}
                listings={marketListings}
                loading={false}
                busyId={marketBusyId}
                isCloudUser={Boolean(cloudUser)}
                onRefresh={() => {}}
                onCreateListing={handleCreateListing}
                onBuyListing={handleBuyListing}
                onCancelListing={handleCancelListing}
                onOpenAuth={() => {
                  setAuthModalSection('account');
                  setAuthModalOpen(true);
                }}
                onClose={() => setActiveTab('mine')}
              />
            )}

            {activeTab === 'cashshop' && (
              <CashShopPanel
                player={player}
                onTurnOnAutoMiner={handleTurnOnAutoMiner}
                onTurnOffAutoMiner={handleTurnOffAutoMiner}
                onClose={() => setActiveTab('mine')}
              />
            )}

            {activeTab === 'leaderboard' && (
              <LeaderboardPanel
                entries={leaderboard}
                player={player}
                isCloudUser={Boolean(cloudUser)}
                onOpenAuth={() => {
                  setAuthModalSection('account');
                  setAuthModalOpen(true);
                }}
                onClose={() => setActiveTab('mine')}
              />
            )}
          </div>
        )}
      </main>

      {/* Mobile & Tablet Thumb-Zone Bottom Navigation Bar */}
      <nav
        aria-label="التنقل الرئيسي"
        className="lg:hidden relative z-30 grid grid-cols-6 border-t border-white/10 bg-[#131314] pb-[env(safe-area-inset-bottom)]"
      >
        {(
          [
            { id: 'mine', label: 'التعدين', icon: Pickaxe },
            { id: 'upgrades', label: 'التطوير', icon: Hammer },
            { id: 'altar', label: 'المذبح', icon: Sparkles },
            { id: 'market', label: 'السوق', icon: Store },
            { id: 'cashshop', label: 'الباقات', icon: CreditCard },
            { id: 'leaderboard', label: 'الترتيب', icon: Trophy },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[10px] font-bold transition-colors cursor-pointer ${
                isActive ? 'bg-white/8 text-white' : 'text-gray-400 active:bg-white/5'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full"
                  style={{ backgroundColor: currentZoneDef.accentHex }}
                />
              )}
              <Icon
                className="h-4 w-4 shrink-0"
                style={isActive ? { color: currentZoneDef.accentHex } : undefined}
              />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AuthSetupModal
        isOpen={authModalOpen}
        initialSection={authModalSection}
        player={player}
        isCloudUser={Boolean(cloudUser)}
        userEmail={cloudUser?.email ?? null}
        emailVerified={Boolean(cloudUser?.emailVerified)}
        onGoogleSignIn={async () => {
          const user = await signInWithGooglePopup();
          if (user) {
            showToast('تم تسجيل الدخول بحساب Google بنجاح!');
          }
          return user;
        }}
        onEmailSignIn={async (email, pw) => {
          await signInWithEmail(email, pw);
          showToast('تم تسجيل الدخول بنجاح!');
        }}
        onEmailSignUp={async (email, pw, name) => {
          await signUpWithEmail(email, pw, name);
          showToast('تم إنشاء حسابك وحفظه في Firebase!');
        }}
        onSignOut={async () => {
          await signOutFirebase();
          setCloudUser(null);
          setPlayer(loadLocalState());
          setAuthModalOpen(false);
          showToast('تم تسجيل الخروج');
        }}
        onUpdateUsername={(name) => {
          setPlayer((prev) => ({ ...prev, username: name }));
          showToast('تم تحديث اسم اللاعب');
        }}
        onToggleMute={() =>
          setPlayer((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))
        }
        onChangeVolume={(vol) =>
          setPlayer((prev) => ({ ...prev, soundVolume: vol, soundMuted: vol <= 0.01 }))
        }
        onTurnOnAutoMiner={handleTurnOnAutoMiner}
        onTurnOffAutoMiner={handleTurnOffAutoMiner}
        onOpenCashShop={() => setActiveTab('cashshop')}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EnderMinesApp />
    </ErrorBoundary>
  );
}
