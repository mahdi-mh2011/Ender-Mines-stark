import React from 'react';
import { Award, Crown, Pickaxe, Star, UserPlus, X } from 'lucide-react';
import { computePlayerLevel, formatNum, getRankByName, PICKAXES, SKINS } from '../data/gameConfig';
import { LeaderboardEntry, PlayerState } from '../types/game';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  player: PlayerState;
  isCloudUser: boolean;
  onOpenAuth: () => void;
  onClose: () => void;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  entries,
  player,
  isCloudUser,
  onOpenAuth,
  onClose,
}) => {
  const { level: myLevel, rank: myRank } = computePlayerLevel(player.points);

  const mergedEntries: LeaderboardEntry[] = React.useMemo(() => {
    const exists = entries.some((e) => e.id === player.id);
    if (exists) return entries;
    const localEntry: LeaderboardEntry = {
      id: player.id,
      username: player.username,
      points: player.points,
      level: myLevel,
      rank_tier: myRank.name,
      pickaxe_level: player.pickaxeLevel,
      equipped_skin: player.equippedSkin,
      equipped_skin_stars: player.equippedSkin
        ? player.skins[player.equippedSkin]?.stars ?? 1
        : 0,
      blocks_broken: player.blocksBroken,
    };
    return [...entries, localEntry].sort((a, b) => b.points - a.points);
  }, [entries, myLevel, myRank.name, player]);

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-white/10 bg-[#131314]/96 p-4 sm:p-6 shadow-2xl">
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">لوحة الترتيب العالمية (Firebase)</h2>
          <p className="mt-1 text-xs sm:text-sm text-gray-400">
            كل لاعب ينشئ حساباً يظهر هنا تلقائياً مع مستواه وتقييمه (برونزي، فضي، ذهبي، بلاتيني، ألماسي، أسطوري)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isCloudUser && (
            <button
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 rounded-lg bg-purple-500 px-3 py-2 text-xs font-extrabold text-white hover:bg-purple-400 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>أنشئ حساباً للظهور عالمياً</span>
            </button>
          )}
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1b1c1f] px-3 py-2 text-xs font-bold text-gray-200 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>العودة للتعدين</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#1b1c1f]">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-gray-400">
              <th className="px-4 py-3 font-semibold">المركز</th>
              <th className="px-4 py-3 font-semibold">اللاعب</th>
              <th className="px-4 py-3 font-semibold">المستوى والتقييم</th>
              <th className="px-4 py-3 font-semibold">الفأس</th>
              <th className="px-4 py-3 font-semibold">السكن</th>
              <th className="px-4 py-3 font-semibold">الكتل</th>
              <th className="px-4 py-3 font-semibold text-left">النقاط</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {mergedEntries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-gray-400">
                  لا توجد حسابات مسجلة بعد. أنشئ حسابك لتتصدر القائمة!
                </td>
              </tr>
            ) : (
              mergedEntries.map((row, idx) => {
                const rankPos = idx + 1;
                const isMe = row.id === player.id;
                const pk =
                  PICKAXES[Math.max(0, Math.min(PICKAXES.length - 1, row.pickaxe_level - 1))];
                const skin = row.equipped_skin ? SKINS[row.equipped_skin] : null;
                const tier = getRankByName(row.rank_tier);

                return (
                  <tr
                    key={row.id}
                    className={isMe ? 'bg-purple-500/12' : 'hover:bg-white/[0.02]'}
                  >
                    <td className="px-4 py-3 font-mono-num font-bold">
                      {rankPos === 1 ? (
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <Crown className="h-4 w-4" />1
                        </span>
                      ) : rankPos === 2 ? (
                        <span className="text-gray-300">#2</span>
                      ) : rankPos === 3 ? (
                        <span className="text-amber-600">#3</span>
                      ) : (
                        <span className="text-gray-500">#{rankPos}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                      {row.username}
                      {isMe && <span className="mr-2 text-[11px] text-purple-300">(أنت)</span>}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className="inline-flex items-center gap-1.5 font-bold"
                        style={{ color: tier.color }}
                      >
                        <Award className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono-num">م.{row.level || 1}</span>
                        <span>·</span>
                        <span>{tier.name}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-300 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Pickaxe className="h-3.5 w-3.5" style={{ color: pk.headColor }} />
                        <span>{pk.name}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {skin ? (
                        <span className="inline-flex items-center gap-1 text-gray-200">
                          <span>{skin.name}</span>
                          <span className="font-mono-num text-amber-400 inline-flex items-center">
                            {row.equipped_skin_stars || 1}
                            <Star className="h-3 w-3 fill-amber-400 mr-0.5" />
                          </span>
                        </span>
                      ) : (
                        <span className="text-gray-500">بدون سكن</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-gray-400">
                      {formatNum(row.blocks_broken)}
                    </td>
                    <td className="px-4 py-3 text-left font-mono-num font-extrabold text-purple-300">
                      {formatNum(row.points)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
