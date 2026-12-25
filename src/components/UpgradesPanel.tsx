import React from 'react';
import { ArrowUpCircle, Coins, Flame, Pickaxe, Sparkles, X, Zap } from 'lucide-react';
import {
  formatNum,
  getSkillCost,
  ORES,
  PICKAXES,
  SKILLS,
  SKINS,
  ZONES,
} from '../data/gameConfig';
import { OreId, PlayerState, SkillId } from '../types/game';

interface UpgradesPanelProps {
  player: PlayerState;
  onUpgradePickaxe: () => void;
  onUpgradeSkill: (skillId: SkillId) => void;
  onQuickSellOre: (oreId: OreId, quantity: number) => void;
  onQuickSellAll: () => void;
  onClose: () => void;
}

export const UpgradesPanel: React.FC<UpgradesPanelProps> = ({
  player,
  onUpgradePickaxe,
  onUpgradeSkill,
  onQuickSellOre,
  onQuickSellAll,
  onClose,
}) => {
  const zone = ZONES[player.currentZone];
  const currentPickaxe = PICKAXES[player.pickaxeLevel - 1];
  const nextPickaxe = PICKAXES[player.pickaxeLevel] || null;
  const canAffordPickaxe = nextPickaxe ? player.coins >= nextPickaxe.upgradeCost : false;

  const villagerEquipped = player.equippedSkin === 'villager';
  const sellBonusMult = villagerEquipped ? 1.25 : 1;

  const inventoryItems = (Object.entries(player.inventory) as [OreId, number][])
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ ore: ORES[id], qty }));

  const totalQuickSellValue = inventoryItems.reduce(
    (sum, item) => sum + Math.round(item.ore.coinValue * item.qty * sellBonusMult),
    0
  );

  const skillMeta: Record<
    SkillId,
    { icon: React.FC<{ className?: string; style?: React.CSSProperties }>; color: string }
  > = {
    speed: { icon: Zap, color: '#38bdf8' },
    crit: { icon: Flame, color: '#f97316' },
    luck: { icon: Sparkles, color: '#10b981' },
  };

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-white/10 bg-[#131314]/96 p-4 sm:p-6 shadow-2xl">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">تطوير الفأس والمهارات</h2>
          <p className="mt-1 text-xs sm:text-sm text-gray-400">
            ارفع مستوى الفأس لزيادة القوة ومضاعف النقاط، وبِع معادنك للحصول على العملات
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

      {/* Section 1: 8-Tier Pickaxe Upgrade */}
      <section className="mb-6 rounded-xl border border-white/10 bg-[#1b1c1f] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#131314]"
              style={{ boxShadow: `0 0 22px ${currentPickaxe.headColor}44` }}
            >
              <Pickaxe className="h-7 w-7" style={{ color: currentPickaxe.headColor }} />
            </div>
            <div>
              <div className="text-xs text-gray-400">
                المستوى {currentPickaxe.level} من {PICKAXES.length} · مضاعف النقاط{' '}
                <span className="font-mono-num text-purple-300 font-bold">
                  {currentPickaxe.multiplier}x
                </span>
              </div>
              <h3 className="mt-0.5 text-lg font-extrabold text-white">{currentPickaxe.name}</h3>
              <div className="mt-1 text-xs text-gray-300">
                الضرر الأساسي:{' '}
                <span className="font-mono-num font-bold text-white">
                  {formatNum(currentPickaxe.baseDamage)}
                </span>
              </div>
            </div>
          </div>

          {nextPickaxe ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="rounded-lg border border-white/10 bg-[#131314] px-3.5 py-2 text-xs">
                <div className="text-gray-400">الفأس التالي: {nextPickaxe.name}</div>
                <div className="mt-0.5 text-emerald-400 font-bold">
                  ضرر <span className="font-mono-num">{formatNum(nextPickaxe.baseDamage)}</span> · مضاعف{' '}
                  <span className="font-mono-num">{nextPickaxe.multiplier}x</span>
                </div>
              </div>
              <button
                onClick={onUpgradePickaxe}
                disabled={!canAffordPickaxe}
                className={`flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  canAffordPickaxe
                    ? 'text-black hover:brightness-110'
                    : 'bg-white/5 text-gray-500 cursor-not-allowed'
                }`}
                style={canAffordPickaxe ? { backgroundColor: zone.accentHex } : undefined}
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>ترقية مقابل</span>
                <span className="font-mono-num">{formatNum(nextPickaxe.upgradeCost)}</span>
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-4 py-2.5 text-sm font-bold text-purple-300">
              وصلت إلى أقصى مستوى للفأس الكوني (40x)
            </div>
          )}
        </div>

        {/* 8-Tier Roadmap Bar */}
        <div className="mt-5 grid grid-cols-4 sm:grid-cols-8 gap-2">
          {PICKAXES.map((pk) => {
            const owned = player.pickaxeLevel >= pk.level;
            const current = player.pickaxeLevel === pk.level;
            return (
              <div
                key={pk.level}
                className={`rounded-lg border p-2 text-center transition-colors ${
                  current
                    ? 'border-white/40 bg-white/10'
                    : owned
                      ? 'border-white/15 bg-[#131314]'
                      : 'border-white/5 bg-[#131314]/60 opacity-50'
                }`}
              >
                <div
                  className="mx-auto mb-1 h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: pk.headColor }}
                />
                <div className="text-[11px] font-bold text-white truncate">{pk.name}</div>
                <div className="font-mono-num text-[10px] text-purple-300">{pk.multiplier}x</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: 3 Skills */}
      <section className="mb-6">
        <h3 className="mb-3 text-base font-bold text-white">المهارات القتالية والتعدينية</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(['speed', 'crit', 'luck'] as SkillId[]).map((skillId) => {
            const def = SKILLS[skillId];
            const level = player.skills[skillId] || 0;
            const isMax = level >= def.maxLevel;
            const cost = getSkillCost(skillId, level);
            const canBuy = !isMax && player.coins >= cost;
            const MetaIcon = skillMeta[skillId].icon;
            const iconColor = skillMeta[skillId].color;

            return (
              <div
                key={skillId}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#1b1c1f] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MetaIcon className="h-4 w-4" style={{ color: iconColor } as React.CSSProperties} />
                      <h4 className="font-bold text-white">{def.name}</h4>
                    </div>
                    <span className="font-mono-num text-xs text-gray-400">
                      Lv.{level}/{def.maxLevel}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-gray-400 leading-relaxed">{def.description}</p>
                  <div className="mt-3 text-xs font-bold" style={{ color: iconColor }}>
                    التأثير الحالي: {def.effectText(level)}
                  </div>
                </div>

                <button
                  onClick={() => onUpgradeSkill(skillId)}
                  disabled={!canBuy}
                  className={`mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                    isMax
                      ? 'bg-white/5 text-gray-400 cursor-default'
                      : canBuy
                        ? 'bg-white text-black hover:bg-gray-200'
                        : 'bg-white/5 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  {isMax ? (
                    <span>المستوى الأقصى</span>
                  ) : (
                    <>
                      <span>تطوير</span>
                      <span>·</span>
                      <span className="font-mono-num">{formatNum(cost)}</span>
                      <Coins className="h-3.5 w-3.5 text-amber-500" />
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Ore Inventory & Quick Sell */}
      <section className="rounded-xl border border-white/10 bg-[#1b1c1f] p-4 sm:p-5">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">حقيبة المعادن والبيع السريع</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              يمكنك بيع المعادن فوراً هنا أو عرض النادرة منها بأسعار أعلى في متجر اللاعبين
              {villagerEquipped && (
                <span className="text-emerald-400 font-bold">
                  {' '}
                  · مكافأة سكن {SKINS.villager.name} مفعّلة (+25%)
                </span>
              )}
            </p>
          </div>
          {inventoryItems.length > 0 && (
            <button
              onClick={onQuickSellAll}
              className="flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Coins className="h-4 w-4" />
              <span>بيع الكل</span>
              <span className="font-mono-num">({formatNum(totalQuickSellValue)})</span>
            </button>
          )}
        </div>

        {inventoryItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 bg-[#131314] py-8 text-center text-sm text-gray-500">
            حقيبة المعادن فارغة حالياً. كسّر بعض الكتل في ساحة التعدين لجمع المعادن!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {inventoryItems.map(({ ore, qty }) => {
              const unitCoin = Math.round(ore.coinValue * sellBonusMult);
              return (
                <div
                  key={ore.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#131314] p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-8 w-8 rounded-md shrink-0 border border-white/15"
                      style={{
                        background: `linear-gradient(135deg, ${ore.baseColor} 45%, ${ore.veinColor} 100%)`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{ore.name}</div>
                      <div className="text-xs text-gray-400 font-mono-num">
                        الكمية: {formatNum(qty)} · {formatNum(unitCoin)}/حبة
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onQuickSellOre(ore.id, qty)}
                    className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-400/20 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    بيع الكل
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
