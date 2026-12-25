import React from 'react';
import { Bot, Check, Lock, ShieldAlert, X } from 'lucide-react';
import { CASH_SHOP_ITEMS } from '../data/gameConfig';
import { PlayerState } from '../types/game';

interface CashShopPanelProps {
  player: PlayerState;
  onToggleAutoMiner: () => void;
  onClose: () => void;
}

function formatRemainingDuration(msLeft: number): string {
  const totalMinutes = Math.max(1, Math.ceil(msLeft / 60_000));
  if (totalMinutes < 60) {
    return `${totalMinutes} دقيقة متبقية`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) {
    const mins = totalMinutes % 60;
    return mins > 0 ? `${totalHours} ساعة و ${mins} دقيقة متبقية` : `${totalHours} ساعة متبقية`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days} يوم و ${remHours} ساعة متبقية` : `${days} يوم متبقي`;
}

export const CashShopPanel: React.FC<CashShopPanelProps> = ({
  player,
  onToggleAutoMiner,
  onClose,
}) => {
  const remainingMs = player.autoMinerExpiresAt - Date.now();
  const hasAutoMiner = remainingMs > 0;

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

      {/* Active Auto-Miner Status Banner (Only if Admin or Gateway granted active subscription) */}
      {hasAutoMiner && (
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-3">
            <Bot className="h-6 w-6 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-extrabold text-emerald-300">
                اشتراك التكسير التلقائي مفعّل ({formatRemainingDuration(remainingMs)})
              </div>
              <div className="text-xs text-gray-300 mt-0.5">
                الحالة الحالية: {player.autoMinerActive ? 'يعمل تلقائياً الآن' : 'متوقف مؤقتاً'}
              </div>
            </div>
          </div>
          <button
            onClick={onToggleAutoMiner}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              player.autoMinerActive
                ? 'bg-rose-500/20 border border-rose-500/40 text-rose-200 hover:bg-rose-500/30'
                : 'bg-emerald-500 text-black hover:bg-emerald-400'
            }`}
          >
            {player.autoMinerActive ? 'إيقاف التكسير التلقائي' : 'تشغيل التكسير التلقائي'}
          </button>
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
