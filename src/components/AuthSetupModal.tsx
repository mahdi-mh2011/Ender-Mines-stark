import React, { useEffect, useState } from 'react';
import {
  Award,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LogIn,
  LogOut,
  Pause,
  Play,
  Settings,
  ShieldCheck,
  User,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  computePlayerLevel,
  formatNum,
  formatRemainingDuration,
  getAutoMinerRemainingMs,
  RANK_TIERS,
} from '../data/gameConfig';
import { FIREBASE_PROJECT_ID, formatFirebaseAuthError } from '../lib/firebase';
import { PlayerState } from '../types/game';

interface AuthSetupModalProps {
  isOpen: boolean;
  initialSection: 'account' | 'settings';
  player: PlayerState;
  isCloudUser: boolean;
  userEmail: string | null;
  emailVerified: boolean;
  onGoogleSignIn: () => Promise<unknown>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (email: string, password: string, username: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateUsername: (name: string) => void;
  onToggleMute: () => void;
  onChangeVolume: (vol: number) => void;
  onTurnOnAutoMiner: () => void;
  onTurnOffAutoMiner: () => void;
  onOpenCashShop: () => void;
  onClose: () => void;
}

export const AuthSetupModal: React.FC<AuthSetupModalProps> = ({
  isOpen,
  initialSection,
  player,
  isCloudUser,
  userEmail,
  emailVerified,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onSignOut,
  onUpdateUsername,
  onToggleMute,
  onChangeVolume,
  onTurnOnAutoMiner,
  onTurnOffAutoMiner,
  onOpenCashShop,
  onClose,
}) => {
  const [section, setSection] = useState<'account' | 'settings'>(initialSection);
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nameInput, setNameInput] = useState(player.username);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestNewTab, setSuggestNewTab] = useState(false);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setSection(initialSection);
    if (isOpen) {
      setErrorMsg(null);
      setSuggestNewTab(false);
      setUnauthorizedDomain(null);
      setCopiedDomain(false);
      setInfoMsg(null);
      setNow(Date.now());
    }
  }, [initialSection, isOpen]);

  useEffect(() => {
    if (!isOpen || !player.autoMinerActive) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen, player.autoMinerActive, player.autoMinerExpiresAt, player.autoMinerPausedRemainingMs]);

  useEffect(() => {
    setNameInput(player.username);
  }, [player.username]);

  if (!isOpen) return null;

  const { level, progressPct, nextLevelPoints, rank } = computePlayerLevel(player.points);
  const autoMinerRemainingMs = getAutoMinerRemainingMs(player, now);
  const hasAutoMiner = autoMinerRemainingMs > 0;
  const autoMinerRunning = player.autoMinerActive && hasAutoMiner;

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSuggestNewTab(false);
    setUnauthorizedDomain(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const user = await onGoogleSignIn();
      if (user === null) {
        setInfoMsg('جاري التحويل لإتمام تسجيل الدخول عبر Google...');
      } else {
        onClose();
      }
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
      setSuggestNewTab(formatted.suggestNewTab);
      setUnauthorizedDomain(formatted.unauthorizedDomain ?? null);
    } finally {
      setBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuggestNewTab(false);
    setUnauthorizedDomain(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await onEmailSignIn(email.trim(), password);
        onClose();
      } else {
        await onEmailSignUp(email.trim(), password, nameInput.trim() || 'معدّن الإندر');
        setInfoMsg('تم إنشاء حسابك وحفظه في Firebase بنجاح! تم إرسال رابط تأكيد لبريدك.');
      }
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
      setSuggestNewTab(formatted.suggestNewTab);
      setUnauthorizedDomain(formatted.unauthorizedDomain ?? null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#1b1c1f] p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2">
            {section === 'account' ? (
              <ShieldCheck className="h-5 w-5 text-purple-400" />
            ) : (
              <Settings className="h-5 w-5 text-purple-400" />
            )}
            <h2 className="text-lg font-extrabold text-white">
              {section === 'account' ? 'حسابك وتسجيل الدخول' : 'الإعدادات والصوت'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section Switcher */}
        <div className="mt-4 flex gap-1.5 rounded-xl bg-[#131314] p-1 border border-white/10">
          <button
            onClick={() => setSection('account')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              section === 'account' ? 'bg-white/12 text-white' : 'text-gray-400 hover:text-white'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>حسابك</span>
          </button>
          <button
            onClick={() => setSection('settings')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              section === 'settings' ? 'bg-white/12 text-white' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>الإعدادات والصوت</span>
          </button>
        </div>

        {/* Level & Rank Summary Card (shown in both tabs) */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#131314] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5" style={{ color: rank.color }} />
              <div>
                <div className="text-sm font-extrabold text-white">
                  المستوى <span className="font-mono-num">{level}</span> ·{' '}
                  <span style={{ color: rank.color }}>{rank.name}</span>
                </div>
                <div className="text-[11px] text-gray-400 font-mono-num">
                  {formatNum(player.points)} / {formatNum(nextLevelPoints)} نقطة للمستوى التالي
                </div>
              </div>
            </div>
            <span className="text-[11px] font-bold text-gray-400">
              {isCloudUser ? 'حساب Firebase متصل' : 'وضع محلي'}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full transition-[width] duration-200"
              style={{ width: `${progressPct}%`, backgroundColor: rank.color }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-gray-400">
            {RANK_TIERS.map((t) => (
              <span
                key={t.id}
                className={rank.id === t.id ? 'font-extrabold underline' : 'opacity-65'}
                style={{ color: t.color }}
              >
                {t.name} ({t.minLevel}+)
              </span>
            ))}
          </div>
        </div>

        {section === 'account' ? (
          <div className="mt-4 space-y-4">
            {isCloudUser ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-emerald-300 font-bold">
                      مسجّل الدخول ومرتبط بلوحة الترتيب
                    </span>
                    {emailVerified && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                  </div>
                  <div className="mt-1 text-base font-extrabold text-white">{player.username}</div>
                  {userEmail && (
                    <div className="mt-0.5 text-xs text-gray-300 font-mono-num">{userEmail}</div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1.5">
                    تغيير اسم العرض في الترتيب
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={24}
                      className="flex-1 rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-sm text-white focus:border-purple-400 focus:outline-none"
                    />
                    <button
                      onClick={() => onUpdateUsername(nameInput.trim() || 'معدّن الإندر')}
                      className="rounded-lg bg-purple-500 px-4 py-2 text-xs font-bold text-white hover:bg-purple-400 cursor-pointer"
                    >
                      حفظ
                    </button>
                  </div>
                </div>

                <button
                  onClick={onSignOut}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy}
                  className="flex w-full min-h-[46px] items-center justify-center gap-2.5 rounded-xl bg-white border-b-4 border-gray-300 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-black hover:bg-gray-100 active:border-b-0 active:translate-y-[2px] transition-all cursor-pointer disabled:opacity-50"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>{busy ? 'جاري الاتصال بـ Google...' : 'تسجيل الدخول السريع بحساب Google'}</span>
                </button>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-200 leading-relaxed space-y-2.5">
                    <div>{errorMsg}</div>
                    {unauthorizedDomain && (
                      <div className="rounded-lg border border-white/10 bg-[#131314] p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <code dir="ltr" className="text-[11px] font-mono-num text-amber-300 truncate">
                            {unauthorizedDomain}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyDomain(unauthorizedDomain)}
                            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-bold text-white hover:bg-white/20 shrink-0 cursor-pointer"
                          >
                            {copiedDomain ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span>تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>نسخ النطاق</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="text-[11px] text-gray-300">
                          الخطوات: Authentication ← Settings ← Authorized domains ← Add domain
                        </div>
                        <a
                          href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-black hover:bg-amber-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>فتح إعدادات النطاقات في Firebase</span>
                        </a>
                      </div>
                    )}
                    {suggestNewTab && typeof window !== 'undefined' && (
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#131314] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/10"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>فتح اللعبة في نافذة متصفح مستقلة</span>
                      </a>
                    )}
                  </div>
                )}

                {infoMsg && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                    {infoMsg}
                  </div>
                )}

                <div className="flex items-center gap-3 text-[11px] text-gray-500">
                  <div className="h-px flex-1 bg-white/10" />
                  <span>أو بالبريد الإلكتروني وكلمة المرور</span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('signup')}
                    className={`flex-1 flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                      mode === 'signup'
                        ? 'border-purple-400 bg-purple-500/15 text-white'
                        : 'border-white/10 bg-[#131314] text-gray-400'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>إنشاء حساب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('signin')}
                    className={`flex-1 flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                      mode === 'signin'
                        ? 'border-purple-400 bg-purple-500/15 text-white'
                        : 'border-white/10 bg-[#131314] text-gray-400'
                    }`}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>تسجيل الدخول</span>
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-3">
                  {mode === 'signup' && (
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">اسم اللاعب</label>
                      <input
                        type="text"
                        required
                        maxLength={24}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-sm text-white focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">البريد الإلكتروني</label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-sm text-white focus:border-purple-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">كلمة المرور</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#131314] px-3 py-2 text-sm text-white focus:border-purple-400 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[46px] rounded-xl bg-purple-500 border-b-4 border-purple-700 py-2.5 text-sm font-extrabold text-white hover:bg-purple-400 active:border-b-0 active:translate-y-[2px] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {busy
                      ? 'جاري التنفيذ...'
                      : mode === 'signup'
                        ? 'إنشاء حساب وحفظ التقدم'
                        : 'تسجيل الدخول'}
                  </button>
                </form>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Sound / Mute Controls (تلغي الصوت) */}
            <div className="rounded-xl border border-white/10 bg-[#131314] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {player.soundMuted ? (
                    <VolumeX className="h-5 w-5 text-rose-400" />
                  ) : (
                    <Volume2 className="h-5 w-5 text-emerald-400" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-white">المؤثرات الصوتية</div>
                    <div className="text-xs text-gray-400">
                      {player.soundMuted ? 'الصوت مكتوم حالياً' : 'الصوت مفعّل'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={onToggleMute}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                    player.soundMuted
                      ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                      : 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                  }`}
                >
                  {player.soundMuted ? 'تشغيل الصوت' : 'إلغاء الصوت (كتم)'}
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
                  <span>مستوى الصوت</span>
                  <span className="font-mono-num text-white font-bold">
                    {Math.round(player.soundVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(player.soundVolume * 100)}
                  onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                  className="w-full accent-purple-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Auto-Miner Subscription Controls (Separate ON / OFF with preserved paused time) */}
            <div className="rounded-xl border border-white/10 bg-[#131314] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Bot className="h-5 w-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-white">التكسير التلقائي</div>
                    <div className="text-xs text-gray-400 font-mono-num">
                      {hasAutoMiner
                        ? autoMinerRunning
                          ? `يعمل الآن · متبقي ${formatRemainingDuration(autoMinerRemainingMs)}`
                          : `متوقف — محفوظ ${formatRemainingDuration(autoMinerRemainingMs)}`
                        : 'غير مفعّل (٥٠٠ د.ع شهرياً)'}
                    </div>
                  </div>
                </div>
                {!hasAutoMiner && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCashShop();
                    }}
                    className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 whitespace-nowrap cursor-pointer"
                  >
                    عرض الباقة
                  </button>
                )}
              </div>

              {hasAutoMiner && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onTurnOnAutoMiner}
                    disabled={autoMinerRunning}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-b-[3px] px-3 py-2 text-xs font-extrabold transition-all ${
                      autoMinerRunning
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
                    disabled={!autoMinerRunning}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-b-[3px] px-3 py-2 text-xs font-extrabold transition-all ${
                      !autoMinerRunning
                        ? 'border-white/10 border-b-black/70 bg-[#1b1c1f] text-gray-400 opacity-60 cursor-default'
                        : 'border-rose-500/50 border-b-rose-800 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 active:border-b active:translate-y-[2px] cursor-pointer'
                    }`}
                  >
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    <span>إيقاف (حفظ الوقت)</span>
                  </button>
                </div>
              )}
            </div>

            {/* Stark Company + Firebase Credit */}
            <div className="rounded-xl border border-purple-500/25 bg-purple-950/20 p-4 text-center">
              <div className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
                <Building2 className="h-4 w-4 text-purple-400" />
                <span>Ender Mines · مصنوعة من قبل شركة Stark</span>
              </div>
              <div className="mt-1 text-xs text-gray-400">
                مدعومة بقاعدة بيانات ومصادقة <span className="text-amber-300 font-bold">Firebase</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
