import React from 'react';
import {
  Award,
  Coins,
  CreditCard,
  Gem,
  Hammer,
  Pickaxe,
  Settings,
  Sparkles,
  Store,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { computePlayerLevel, formatNum, ZONES } from '../data/gameConfig';
import { TabId, ZoneId } from '../types/game';

interface TopBarProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  coins: number;
  points: number;
  currentZone: ZoneId;
  username: string;
  isCloudUser: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAccount: () => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: { id: TabId; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'mine', label: 'التعدين', icon: Pickaxe },
  { id: 'upgrades', label: 'التطوير', icon: Hammer },
  { id: 'altar', label: 'المذبح', icon: Sparkles },
  { id: 'market', label: 'متجر اللاعبين', icon: Store },
  { id: 'cashshop', label: 'متجر الباقات', icon: CreditCard },
  { id: 'leaderboard', label: 'الترتيب', icon: Trophy },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onChangeTab,
  coins,
  points,
  currentZone,
  username,
  isCloudUser,
  muted,
  onToggleMute,
  onOpenAccount,
  onOpenSettings,
}) => {
  const zone = ZONES[currentZone];
  const { level, rank } = computePlayerLevel(points);

  return (
    <header className="relative z-30 border-b border-white/10 bg-[#131314]/95">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2 lg:px-6 lg:py-2.5">
        {/* Brand */}
        <button
          onClick={() => onChangeTab('mine')}
          className="flex min-h-[40px] items-center gap-2 text-right whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded-lg px-1"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#1b1c1f]"
            style={{ boxShadow: `0 0 16px ${zone.accentHex}33` }}
          >
            <Gem className="h-4 w-4" style={{ color: zone.accentHex }} />
          </span>
          <span className="text-sm sm:text-lg font-extrabold tracking-tight text-white">
            Ender Mines
          </span>
        </button>

        {/* Desktop Single-Line Navigation */}
        <nav className="hidden lg:flex items-center gap-1 rounded-xl border border-white/10 bg-[#1b1c1f] p-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeTab(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white/12 text-white'
                    : 'text-gray-400 hover:text-gray-100 hover:bg-white/5'
                }`}
                style={
                  isActive
                    ? { borderBottom: `2px solid ${zone.accentHex}` }
                    : undefined
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Balances + Level/Rank + Settings & Account */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact Mobile Balances */}
          <div className="flex sm:hidden items-center gap-2 rounded-lg border border-white/10 bg-[#1b1c1f] px-2 py-1 text-[11px] font-mono-num font-bold">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Coins className="h-3 w-3 text-amber-400 shrink-0" />
              {formatNum(coins)}
            </span>
            <span className="text-white/20">·</span>
            <span className="inline-flex items-center gap-1 text-purple-300">
              <Trophy className="h-3 w-3 text-purple-400 shrink-0" />
              {formatNum(points)}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1 text-amber-300 font-bold">
              <Coins className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="font-mono-num">{formatNum(coins)}</span>
            </div>
            <span className="text-white/20">·</span>
            <div className="flex items-center gap-1 text-purple-300 font-bold">
              <Trophy className="h-3.5 w-3.5 text-purple-400 shrink-0" />
              <span className="font-mono-num">{formatNum(points)}</span>
            </div>
            <span className="hidden xl:inline text-white/20">·</span>
            <div
              className="hidden xl:flex items-center gap-1 font-bold whitespace-nowrap"
              style={{ color: rank.color }}
            >
              <Award className="h-3.5 w-3.5 shrink-0" />
              <span>م.{level}</span>
              <span>·</span>
              <span>{rank.name}</span>
            </div>
          </div>

          <button
            onClick={onToggleMute}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 border-b-2 bg-[#1b1c1f] text-gray-300 hover:text-white hover:border-white/20 active:translate-y-[1px] active:border-b transition-all cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            onClick={onOpenSettings}
            aria-label="الإعدادات"
            title="الإعدادات"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 border-b-2 bg-[#1b1c1f] text-gray-300 hover:text-white hover:border-white/20 active:translate-y-[1px] active:border-b transition-all cursor-pointer shrink-0"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenAccount}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 border-b-2 bg-[#1b1c1f] px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white hover:border-white/30 active:translate-y-[1px] active:border-b transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="h-3.5 w-3.5" style={{ color: rank.color }} />
            <span className="max-w-[64px] sm:max-w-[85px] truncate">{username}</span>
            <span className="text-[10px] text-gray-400 font-normal hidden sm:inline">
              {isCloudUser ? 'حساب' : 'دخول'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
