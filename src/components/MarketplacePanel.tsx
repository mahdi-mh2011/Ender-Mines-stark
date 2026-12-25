import React, { useState } from 'react';
import { Coins, PlusCircle, RefreshCw, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatNum, ORES } from '../data/gameConfig';
import { MarketListing, OreId, PlayerState } from '../types/game';

interface MarketplacePanelProps {
  player: PlayerState;
  listings: MarketListing[];
  loading: boolean;
  busyId: string | null;
  isCloudUser: boolean;
  onRefresh: () => void;
  onCreateListing: (oreId: OreId, quantity: number, price: number) => Promise<void>;
  onBuyListing: (listing: MarketListing) => Promise<void>;
  onCancelListing: (listing: MarketListing) => Promise<void>;
  onOpenAuth: () => void;
  onClose: () => void;
}

export const MarketplacePanel: React.FC<MarketplacePanelProps> = ({
  player,
  listings,
  loading,
  busyId,
  isCloudUser,
  onRefresh,
  onCreateListing,
  onBuyListing,
  onCancelListing,
  onOpenAuth,
  onClose,
}) => {
  const ownedOres = (Object.entries(player.inventory) as [OreId, number][]).filter(
    ([, qty]) => qty > 0
  );

  const [selectedOre, setSelectedOre] = useState<OreId>(ownedOres[0]?.[0] || 'coal');
  const [quantity, setQuantity] = useState<number>(1);
  const [price, setPrice] = useState<number>(150);
  const [filterOre, setFilterOre] = useState<'all' | OreId>('all');
  const [submitting, setSubmitting] = useState(false);

  const activeOreId =
    ownedOres.find(([id]) => id === selectedOre)?.[0] || ownedOres[0]?.[0] || null;
  const maxQty = activeOreId ? player.inventory[activeOreId] || 0 : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOreId || quantity <= 0 || quantity > maxQty || price <= 0) return;
    setSubmitting(true);
    try {
      await onCreateListing(activeOreId, quantity, price);
      setQuantity(1);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredListings =
    filterOre === 'all' ? listings : listings.filter((l) => l.ore_id === filterOre);

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-white/10 bg-[#131314]/96 p-4 sm:p-6 shadow-2xl">
      {/* Header */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">متجر اللاعبين الحقيقي</h2>
          <p className="mt-1 text-xs sm:text-sm text-gray-400">
            اعرض معادنك النادرة للبيع بالسعر الذي تختاره، أو اشترِ من اللاعبين الآخرين عبر معاملات فورية آمنة
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onRefresh}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1b1c1f] px-3 py-2 text-xs font-bold text-gray-200 hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1b1c1f] px-3 py-2 text-xs font-bold text-gray-200 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>العودة للتعدين</span>
          </button>
        </div>
      </div>

      {!isCloudUser && (
        <div className="mb-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <div>
            أنت تتصفح المتجر في الوضع المحلي التجريبي. سجّل الدخول بحسابك للتداول الحقيقي مع جميع اللاعبين.
          </div>
          <button
            onClick={onOpenAuth}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            تسجيل الدخول / إنشاء حساب
          </button>
        </div>
      )}

      {/* Create Listing Form */}
      <section className="mb-6 rounded-xl border border-white/10 bg-[#1b1c1f] p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
          <PlusCircle className="h-4 w-4 text-emerald-400" />
          <span>إضافة عرض بيع جديد</span>
        </h3>

        {ownedOres.length === 0 ? (
          <div className="text-xs text-gray-400 py-2">
            لا تملك معادن في حقيبتك حالياً لعرضها للبيع. كسّر المزيد من الكتل أولاً.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-gray-400 mb-1">المعدن</label>
              <select
                value={activeOreId || ''}
                onChange={(e) => {
                  const nextId = e.target.value as OreId;
                  setSelectedOre(nextId);
                  setQuantity(1);
                  setPrice(ORES[nextId].coinValue * 2);
                }}
                className="w-full rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-xs font-bold text-white focus:border-purple-400 focus:outline-none"
              >
                {ownedOres.map(([id, qty]) => (
                  <option key={id} value={id}>
                    {ORES[id].name} (متوفر: {qty})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">
                الكمية (الأقصى {formatNum(maxQty)})
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, maxQty)}
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(1, Math.min(maxQty, Number(e.target.value) || 1)))
                }
                className="w-full rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-xs font-mono-num font-bold text-white focus:border-purple-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">السعر الإجمالي (عملة)</label>
              <input
                type="number"
                min={1}
                value={price}
                onChange={(e) => setPrice(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-xs font-mono-num font-bold text-amber-300 focus:border-purple-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !activeOreId || maxQty < 1}
              className="rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-black hover:bg-emerald-400 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'جاري النشر...' : 'عرض في المتجر'}
            </button>
          </form>
        )}
      </section>

      {/* Filter & Listings */}
      <section>
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">
            العروض المتاحة ({filteredListings.length})
          </h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">تصفية:</span>
            <select
              value={filterOre}
              onChange={(e) => setFilterOre(e.target.value as 'all' | OreId)}
              className="rounded-lg border border-white/10 bg-[#1b1c1f] px-3 py-1.5 text-xs text-white focus:outline-none"
            >
              <option value="all">جميع المعادن</option>
              {Object.values(ORES).map((ore) => (
                <option key={ore.id} value={ore.id}>
                  {ore.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && listings.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#1b1c1f] py-12 text-center text-sm text-gray-400">
            جاري تحميل عروض السوق...
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-[#1b1c1f] py-12 text-center text-sm text-gray-500">
            لا توجد عروض مطابقة حالياً. كن أول من يعرض معدناً للبيع!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredListings.map((listing) => {
              const ore = ORES[listing.ore_id];
              const isMine = listing.seller_id === player.id;
              const canAfford = player.coins >= listing.price;
              const isBusy = busyId === listing.id;

              if (!ore) return null;

              return (
                <div
                  key={listing.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#1b1c1f] p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-11 w-11 rounded-lg border border-white/20 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${ore.baseColor} 35%, ${ore.veinColor} 100%)`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white truncate">
                          {ore.name}
                        </span>
                        <span className="font-mono-num text-xs font-bold text-purple-300">
                          ×{formatNum(listing.quantity)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-gray-400 truncate">
                        البائع: {listing.seller_name} ·{' '}
                        <span className="font-mono-num text-amber-300 font-bold">
                          {formatNum(listing.price)}
                        </span>{' '}
                        عملة
                      </div>
                    </div>
                  </div>

                  {isMine ? (
                    <button
                      onClick={() => onCancelListing(listing)}
                      disabled={isBusy}
                      className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isBusy ? '...' : 'إلغاء العرض'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onBuyListing(listing)}
                      disabled={!canAfford || isBusy}
                      className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        canAfford
                          ? 'bg-amber-400 text-black hover:bg-amber-300'
                          : 'bg-white/5 text-gray-500 cursor-not-allowed'
                      }`}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>{isBusy ? 'جاري الشراء...' : 'شراء'}</span>
                      <span className="font-mono-num">{formatNum(listing.price)}</span>
                      <Coins className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
