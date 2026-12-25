import React, { useEffect, useState } from 'react';
import { Bot, Check, Lock, Pause, Play, ShieldAlert, X } from 'lucide-react';
import {
  CASH_SHOP_ITEMS,
  formatRemainingDuration,
  getAutoMinerRemainingMs,
} from '../data/gameConfig';
import { PlayerState } from '../types/game';

interface CashShopPanelProps {
  player: PlayerState;
  onTurnOnAutoMiner: () => void;
  onTurnOffAutoMiner: () => void;
  onClose: () => void;
}

export const CashShopPanel: React.FC<CashShopPanelProps> = ({
  player,
  onTurnOnAutoMiner,
  onTurnOffAutoMiner,
  onClose,
}) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    if (!player.autoMinerActive) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [player.autoMinerActive, player.autoMinerExpiresAt, player.autoMinerPausedRemainingMs]);

  const remainingMs = getAutoMinerRemainingMs(player, now);
  const hasAutoMiner = remainingMs > 0;
  const isRunning = player.autoMinerActive && hasAutoMiner;

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-white/10 bg-[#131314]/96 p-4 sm:p-6 shadow-2xl">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">
            متجر الباقات واشتراك التكسير التلقائي
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-gray-400">
            اشتراك التكسير التلقائي (٥٠٠ د.ع شهرياً) وحزم العملات والمعادن النادرة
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

      {/* Strict No Payment Gateway Lock Notice */}
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs sm:text-sm text-rose-100">
        <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
        <div>
          <div className="font-extrabold text-rose-300">
            الشراء مقفل — لا توجد بوابة دفع مفعّلة حالياً
          </div>
          <p className="mt-1 text-xs text-rose-100/85 leading-relaxed">
            يُمنع الحصول على الاشتراك التلقائي أو حزم المتجر بدون إتمام الدفع عبر بوابة دفع إلكترونية
            معتمدة أو التفعيل المباشر من حساب الإدارة. جميع أزرار الشراء المباشر مقفلة تلقائياً ومحمية
            بقواعد قاعدة البيانات.
          </p>
        </div>
      </div>

      {/* Active Auto-Miner Controls (Separate Turn On & Turn Off buttons; pausing freezes remaining time!) */}
      {hasAutoMiner && (
        <div className="mb-5 flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-3">
            <Bot className="h-6 w-6 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-extrabold text-emerald-300 font-mono-num">
                اشتراك التكسير التلقائي ({formatRemainingDuration(remainingMs)})
              </div>
              <div className="text-xs text-gray-200 mt-0.5">
                {isRunning
                  ? 'الحالة: يعمل الآن — الوقت يتناقص أثناء التشغيل'
                  : 'الحالة: متوقف — الوقت محفوظ ولا ينقص عند الإيقاف'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTurnOnAutoMiner}
              disabled={isRunning}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-b-[3px] px-4 py-2 text-xs font-extrabold whitespace-nowrap transition-all ${
                isRunning
                  ? 'bg-emerald-500/25 border-emerald-600/40 text-emerald-200 opacity-60 cursor-default'
                  : 'bg-emerald-500 border-emerald-700 text-black hover:bg-emerald-400 active:border-b-0 active:translate-y-[2px] cursor-pointer'
              }`}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>تشغيل</span>
            </button>
            <button
              type="button"
              onClick={onTurnOffAutoMiner}
              disabled={!isRunning}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-b-[3px] px-4 py-2 text-xs font-extrabold whitespace-nowrap transition-all ${
                !isRunning
                  ? 'border-white/10 border-b-black/70 bg-[#131314] text-gray-400 opacity-60 cursor-default'
                  : 'border-rose-500/50 border-b-rose-800 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 active:border-b active:translate-y-[2px] cursor-pointer'
              }`}
            >
              <Pause className="h-3.5 w-3.5 fill-current" />
              <span>إيقاف</span>
            </button>
          </div>
        </div>
      )}

      {/* Cash Shop Cards (Strictly Locked without Payment Gateway) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CASH_SHOP_ITEMS.map((item) => {
          const isSub = item.id === 'auto_miner_monthly';
          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#1b1c1f] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-extrabold"
                    style={{ color: item.accentHex }}
                  >
                    {isSub ? 'اشتراك شهري' : 'حزمة متجر'}
                  </span>
                  <span className="font-mono-num text-sm font-extrabold text-white">
                    {item.billingLabel}
                  </span>
                </div>

                <h3 className="mt-1.5 text-lg font-extrabold text-white">{item.name}</h3>
                <p className="mt-1 text-xs text-gray-400 leading-relaxed">{item.description}</p>

                <ul className="mt-4 space-y-2 border-t border-white/10 pt-3">
                  {item.rewards.map((reward, i) => (
                    <li key={i} className="flex items-center gap-2 text-xs text-gray-200">
                      <Check className="h-3.5 w-3.5 shrink-0" style={{ color: item.accentHex }} />
                      <span>{reward}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled
                aria-disabled="true"
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#131314] px-4 py-2.5 text-xs font-extrabold text-gray-400 cursor-not-allowed opacity-80"
              >
                <Lock className="h-4 w-4 text-rose-400" />
                <span>مقفل — يتطلب بوابة دفع إلكترونية ({item.billingLabel})</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
