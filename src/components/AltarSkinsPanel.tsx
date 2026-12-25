import React from 'react';
import { Check, Sparkles, Star, X } from 'lucide-react';
import {
  ALTAR_ORE_IDS,
  formatNum,
  getSkinStarMultiplier,
  ORES,
  SKIN_ORDER,
  SKINS,
} from '../data/gameConfig';
import { OreId, PlayerState, SkinId } from '../types/game';

interface AltarSkinsPanelProps {
  player: PlayerState;
  lastPullResult: { skinId: SkinId; stars: number; isDuplicate: boolean } | null;
  isPulling: boolean;
  onPlaceAltarOre: (oreId: OreId) => void;
  onOpenPack: () => void;
  onEquipSkin: (skinId: SkinId | null) => void;
  onClose: () => void;
}

export const AltarSkinsPanel: React.FC<AltarSkinsPanelProps> = ({
  player,
  lastPullResult,
  isPulling,
  onPlaceAltarOre,
  onOpenPack,
  onEquipSkin,
  onClose,
}) => {
  const allPlaced = ALTAR_ORE_IDS.every(
    (id) => player.altarSlots[id as keyof PlayerState['altarSlots']]
  );

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-white/10 bg-[#131314]/96 p-4 sm:p-6 shadow-2xl">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">مذبح البكجات وسكنات ماين كرافت</h2>
          <p className="mt-1 text-xs sm:text-sm text-gray-400">
            اجمع المعادن النادرة الثلاثة وضعها في المذبح لسحب سكن 3D يظهر بجانب المنصة ويمنحك قدرات خارقة
          </p>
        </div>
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1b1c1f] px-3 py-2 text-xs font-bold text-gray-200 hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <X className="h-4 w-4" />
          <span>العودة للتعدين</span>
        </button>
      </div>

      {/* Section 1: Pack Altar */}
      <section className="mb-6 rounded-xl border border-purple-500/25 bg-[#1b1c1f] p-4 sm:p-5">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">مذبح الاستدعاء</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              يتطلب 1 نذرايت خام (منجم السطح) + 1 بلورة الإندر (الكهف العميق) + 1 شظية النجم (قلعة الإندر)
            </p>
          </div>
          <div className="text-xs text-purple-300 font-semibold">
            السكن المكرر يرفع مستواه بالنجوم (+12% قوة إضافية لكل نجمة)
          </div>
        </div>

        {/* 3 Altar Pedestal Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          {ALTAR_ORE_IDS.map((oreId) => {
            const ore = ORES[oreId];
            const placed = player.altarSlots[oreId as keyof PlayerState['altarSlots']];
            const ownedCount = player.inventory[oreId] || 0;

            return (
              <div
                key={oreId}
                className={`rounded-xl border p-4 transition-colors ${
                  placed
                    ? 'border-purple-400/60 bg-purple-950/25'
                    : 'border-white/10 bg-[#131314]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-9 w-9 rounded-lg border border-white/20 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${ore.baseColor} 35%, ${ore.veinColor} 100%)`,
                        boxShadow: placed ? `0 0 14px ${ore.veinColor}66` : undefined,
                      }}
                    />
                    <div>
                      <div className="text-sm font-bold text-white">{ore.name}</div>
                      <div className="text-[11px] text-gray-400 font-mono-num">
                        في الحقيبة: {formatNum(ownedCount)}
                      </div>
                    </div>
                  </div>
                  {placed && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-500/20 text-purple-300">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </div>

                <button
                  onClick={() => onPlaceAltarOre(oreId)}
                  disabled={placed || ownedCount < 1}
                  className={`mt-3 w-full rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                    placed
                      ? 'bg-purple-500/20 text-purple-200 cursor-default'
                      : ownedCount >= 1
                        ? 'bg-white text-black hover:bg-gray-200'
                        : 'bg-white/5 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  {placed ? 'موضوع في المذبح' : ownedCount >= 1 ? 'وضع في المذبح (1)' : 'غير متوفر'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Summon Action & Result Banner */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#131314] p-4">
          <div className="text-center sm:text-right">
            {lastPullResult ? (
              <div>
                <div className="text-xs text-purple-300 font-bold">
                  {lastPullResult.isDuplicate
                    ? 'تمت ترقية مستوى النجوم للسكن!'
                    : 'تم فتح سكن جديد!'}
                </div>
                <div className="mt-1 text-base font-extrabold text-white">
                  {SKINS[lastPullResult.skinId].name} · {lastPullResult.stars} ★
                </div>
              </div>
            ) : (
              <div className="text-xs text-gray-400">
                {allPlaced
                  ? 'المذبح مكتمل وجاهز لفتح البكج الأسطوري!'
                  : 'أكمل وضع المعادن النادرة الثلاثة لتفعيل السحب'}
              </div>
            )}
          </div>

          <button
            onClick={onOpenPack}
            disabled={!allPlaced || isPulling}
            className={`flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              allPlaced && !isPulling
                ? 'bg-purple-500 text-white hover:bg-purple-400'
                : 'bg-white/5 text-gray-500 cursor-not-allowed'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>{isPulling ? 'جاري السحب...' : 'فتح بكج السكنات'}</span>
          </button>
        </div>
      </section>

      {/* Section 2: Minecraft 3D Skins Roster */}
      <section>
        <h3 className="mb-3 text-base font-bold text-white">مجموعة السكنات المرافقة (3D)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SKIN_ORDER.map((skinId) => {
            const def = SKINS[skinId];
            const owned = player.skins[skinId];
            const isEquipped = player.equippedSkin === skinId;
            const stars = owned?.stars ?? 0;
            const starMult = owned ? getSkinStarMultiplier(stars) : 1;

            return (
              <div
                key={skinId}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  isEquipped
                    ? 'border-purple-400 bg-[#1f1c29]'
                    : owned
                      ? 'border-white/15 bg-[#1b1c1f]'
                      : 'border-white/5 bg-[#1b1c1f]/60 opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: def.accentHex }}>
                      {def.rarity}
                    </span>
                    {owned ? (
                      <div className="flex items-center gap-0.5 text-amber-400 font-mono-num text-xs font-bold">
                        <span>{stars}</span>
                        <Star className="h-3.5 w-3.5 fill-amber-400" />
                      </div>
                    ) : (
                      <span className="text-[11px] text-gray-500">مقفل</span>
                    )}
                  </div>

                  <h4 className="mt-1 text-lg font-extrabold text-white">{def.name}</h4>
                  <div className="text-xs text-gray-400">{def.title}</div>

                  <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
                    {def.bonusLabels.map((label, idx) => (
                      <li key={idx} className="text-xs text-gray-200 flex items-center gap-1.5">
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: def.accentHex }}
                        />
                        <span>{label}</span>
                      </li>
                    ))}
                  </ul>

                  {owned && stars > 1 && (
                    <div className="mt-2 text-[11px] font-bold text-amber-300">
                      مكافأة النجوم: +{Math.round((starMult - 1) * 100)}% فعالية
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  {owned ? (
                    <button
                      onClick={() => onEquipSkin(isEquipped ? null : skinId)}
                      className={`w-full rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                        isEquipped
                          ? 'border border-purple-400/50 bg-purple-500/20 text-purple-200 hover:bg-purple-500/30'
                          : 'bg-white text-black hover:bg-gray-200'
                      }`}
                    >
                      {isEquipped ? 'مُجهّز (إلغاء)' : 'تجهيز السكن 3D'}
                    </button>
                  ) : (
                    <div className="rounded-lg bg-white/5 py-2 text-center text-xs text-gray-500">
                      احصل عليه من المذبح
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
