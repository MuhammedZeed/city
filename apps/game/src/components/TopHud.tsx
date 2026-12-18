import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Coins,
  Crown,
  Gem,
  Gift,
  Pickaxe,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Swords,
  Trees,
  Warehouse,
  Wheat,
} from 'lucide-react';
import {
  GAME_BRAND_NAME,
  GAME_STATUS_BADGE,
  QUESTS_CATALOG,
  formatDuration,
  formatKsaTime,
  formatNumber,
  getActiveShieldEndsAt,
  getCityPoints,
  getExposedExcessResources,
  getKsaDayKey,
  getMainBuildingLevel,
  getProductionRates,
  getProtectedWarehouseCapacity,
  getTotalGems,
  getTotalStoredResources,
  isAttackBoostActive,
  isDefenseBoostActive,
  isQuestConditionMet,
  normalizeGameUiTheme,
  resolveApiBaseUrl,
  resolveGameGraphicUrl,
  GameState,
  NavSection,
} from '@enginora/shared';
import {
  FREE_ADVISOR_PORTRAIT,
  SMART_ADVISOR_PORTRAIT,
} from '../engine/advisorEngine';
import { CommandButton, CommandStatusTag } from './PanelPrimitives';

interface TopHudProps {
  state: GameState;
  now: number;
  activeSection?: NavSection;
  onOpenSettings: () => void;
  onOpenBotModal: () => void;
  onOpenStore?: () => void;
  onOpenMonthly?: () => void;
  onNavigate?: (section: NavSection) => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  state,
  now,
  activeSection,
  onOpenSettings,
  onOpenBotModal,
  onOpenStore,
  onOpenMonthly,
  onNavigate,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const apiBaseUrl = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
  const commanderAvatarUrl = resolveGameGraphicUrl(
    'commander_avatar',
    '/src/assets/images/commander_avatar_1795464217803.jpg',
    state.adminConfig,
    apiBaseUrl
  );
  const advisorPortraitUrl = resolveGameGraphicUrl(
    state.smartBotActive ? 'smart_advisor_portrait' : 'free_advisor_portrait',
    state.smartBotActive ? SMART_ADVISOR_PORTRAIT : FREE_ADVISOR_PORTRAIT,
    state.adminConfig,
    apiBaseUrl
  );

  useEffect(() => {
    setAvatarFailed(false);
  }, [commanderAvatarUrl]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const mainLv = getMainBuildingLevel(state);
  const rates = getProductionRates(state);
  const warehouseCap = getProtectedWarehouseCapacity(state);
  const storedTotal = getTotalStoredResources(state.resources);
  const { excessTotal, maxLootablePerAttack } = getExposedExcessResources(state);
  const storagePct = Math.min(100, Math.round((storedTotal / Math.max(1, warehouseCap)) * 100));
  const activeShieldEnd = getActiveShieldEndsAt(state, now);
  const protectionRemainingSec = activeShieldEnd
    ? Math.max(0, (activeShieldEnd - now) / 1000)
    : 0;
  const atkBuff = isAttackBoostActive(state, now);
  const defBuff = isDefenseBoostActive(state, now);
  const cityPoints = getCityPoints(state);
  const totalGems = getTotalGems(state);
  const canClaimDailyMonthly = state.monthlyRewards.lastClaimKsaDayKey !== getKsaDayKey(now);

  const unreadReports = state.reports.filter((r) => !r.read).length;
  const unreadSupport = state.supportTickets.filter((t) => t.unreadByPlayer).length;
  const claimableQuests = QUESTS_CATALOG.filter(
    (q) => !state.questClaims[q.id] && isQuestConditionMet(state, q.id)
  ).length;
  const totalNotifications =
    unreadReports + unreadSupport + claimableQuests + (canClaimDailyMonthly ? 1 : 0);

  const uiTheme = normalizeGameUiTheme(state.adminConfig?.uiTheme);
  const topbarStyleClass =
    uiTheme.topbarStyle === 'compact'
      ? 'py-1'
      : uiTheme.topbarStyle === 'elevated'
        ? 'py-2 shadow-xl shadow-slate-950/60 border-b-2'
        : 'py-1.5';

  return (
    <header
      className={`eng-topbar w-full bg-[#060D1A]/98 eci-hairline-b px-2.5 sm:px-4 landscape-phone:px-2 ${topbarStyleClass} landscape-phone:py-1 shrink-0 z-30`}
    >
      <div className="flex flex-col lg:flex-row landscape-phone:flex-row lg:items-center landscape-phone:items-center lg:justify-between landscape-phone:justify-between gap-1.5 lg:gap-2 landscape-phone:gap-1.5">
        {/* Top Mobile Row / Desktop & Landscape Left + Right Groups */}
        <div className="flex items-center justify-between gap-2 lg:contents landscape-phone:contents">
          {/* Group 1: Game Identity & Commander */}
          <div className="flex items-center gap-2 sm:gap-2.5 landscape-phone:gap-1.5 shrink-0 min-w-0 lg:order-1 landscape-phone:order-1">
            <div className="flex items-center gap-2 landscape-phone:gap-1.5">
              <div className="w-8 h-8 landscape-phone:w-6 landscape-phone:h-6 rounded bg-[#0F1D35] border border-amber-500/45 border-r-[3px] border-r-amber-400 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4 landscape-phone:w-3.5 landscape-phone:h-3.5 text-amber-300" />
              </div>
              <div className="leading-none landscape-phone:hidden">
                <span className="font-display text-xs sm:text-sm font-bold tracking-wide text-amber-300 whitespace-nowrap block">
                  {GAME_BRAND_NAME}
                </span>
                <span className="text-[9px] text-slate-400 font-semibold hidden sm:block">
                  {GAME_STATUS_BADGE}
                </span>
              </div>
            </div>

            <span className="eci-divider-v h-6 hidden sm:block landscape-phone:hidden" />

            <div className="flex items-center gap-1.5 min-w-0">
              {!avatarFailed ? (
                <img
                  src={commanderAvatarUrl}
                  alt={state.commanderName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-7 h-7 rounded object-cover border border-blue-500/50 shrink-0 hidden sm:block landscape-phone:hidden"
                />
              ) : (
                <div className="w-7 h-7 rounded bg-[#0F1D35] border border-blue-500/50 hidden sm:flex landscape-phone:hidden items-center justify-center text-[11px] font-bold text-amber-300 shrink-0">
                  ق
                </div>
              )}
              <div className="leading-tight min-w-0">
                <div className="text-[11px] sm:text-xs font-bold text-slate-100 whitespace-nowrap max-w-[90px] sm:max-w-[130px] landscape-phone:hidden truncate">
                  {state.commanderName}
                </div>
                <div className="text-[10px] text-slate-400 font-num whitespace-nowrap">
                  رئيسي {mainLv} <span className="landscape-phone:hidden">· <span className="text-amber-300/90">{formatNumber(cityPoints)}</span> ن</span>
                </div>
              </div>
            </div>
          </div>

          {/* Groups 3, 4, 5, 6: Treasury, Time/Alerts, Advisor, Settings */}
          <div className="flex items-center gap-1.5 sm:gap-2 landscape-phone:gap-1 shrink-0 lg:order-3 landscape-phone:order-3">
            {/* Group 3: Currencies, Gems, Store & Monthly */}
            <div className="flex items-center gap-1 sm:gap-1.5 landscape-phone:gap-1">
              <div
                className="hidden xl:flex landscape-phone:hidden items-center gap-1 px-2 py-1 text-xs whitespace-nowrap"
                title="رصيد نقاط التجارة (Trade Points)"
              >
                <Coins className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-num text-emerald-300 font-bold">
                  {formatNumber(state.ledger.tradeBalance)}
                </span>
                <span className="text-[10px] text-slate-400">تجارة</span>
              </div>

              {onOpenStore && (
                <button
                  type="button"
                  onClick={onOpenStore}
                  className={`h-8 landscape-phone:h-7 flex items-center gap-1.5 landscape-phone:gap-1 px-2 sm:px-2.5 landscape-phone:px-1.5 rounded text-[11px] font-bold whitespace-nowrap transition-colors shrink-0 border ${
                    activeSection === 'store'
                      ? 'bg-[#D4A338] border-amber-200 text-slate-950'
                      : 'bg-[#0A1426] hover:bg-[#0F1D35] border-amber-500/40 text-amber-200'
                  }`}
                  title={`المتجر الرسمي والجواهر — رصيدك: ${formatNumber(totalGems)} جوهرة (10 جواهر = 1 ر.س)`}
                >
                  <Gem
                    className={`w-3.5 h-3.5 shrink-0 ${
                      activeSection === 'store' ? 'text-slate-950' : 'text-amber-400'
                    }`}
                  />
                  <span className="font-num">{formatNumber(totalGems)}</span>
                  <span className="hidden sm:inline landscape-phone:hidden text-slate-400/80">|</span>
                  <ShoppingBag
                    className={`w-3 h-3 hidden sm:inline landscape-phone:hidden shrink-0 ${
                      activeSection === 'store' ? 'text-slate-950' : 'text-amber-300'
                    }`}
                  />
                  <span className="hidden sm:inline landscape-phone:hidden">المتجر</span>
                </button>
              )}

              {onOpenMonthly && (
                <button
                  type="button"
                  onClick={onOpenMonthly}
                  className={`relative h-8 landscape-phone:h-7 flex items-center gap-1 px-2 landscape-phone:px-1.5 rounded text-[11px] font-bold whitespace-nowrap transition-colors shrink-0 border ${
                    activeSection === 'monthly'
                      ? 'bg-[#1D4ED8] border-blue-400 text-white'
                      : 'bg-transparent hover:bg-[#0F1D35] border-transparent hover:border-slate-700 text-sky-200'
                  }`}
                  title="الباقات الشهرية والمكافآت اليومية (30 يومًا)"
                >
                  <Gift
                    className={`w-3.5 h-3.5 shrink-0 ${
                      activeSection === 'monthly' ? 'text-amber-300' : 'text-sky-300'
                    }`}
                  />
                  <span className="hidden md:inline landscape-phone:hidden">الباقات</span>
                  {canClaimDailyMonthly && (
                    <span
                      className="w-2 h-2 rounded-sm bg-emerald-400 animate-pulse shrink-0"
                      title="مكافأة اليوم جاهزة للاستلام"
                    />
                  )}
                </button>
              )}
            </div>

            <span className="eci-divider-v h-5 hidden sm:block landscape-phone:hidden" />

            {/* Group 4: Time, Status & Notifications */}
            <div className="flex items-center gap-1.5 landscape-phone:gap-1 relative" ref={notifRef}>
              <div
                className="hidden xl:flex landscape-phone:hidden items-center gap-1 px-1.5 text-[11px] text-slate-300 whitespace-nowrap"
                title="التوقيت الرسمي للعبة: التوقيت العالمي (UTC) — بداية اليوم الجديد 21:00 UTC"
              >
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                <span className="font-num font-bold text-slate-200">{formatKsaTime(now)}</span>
                <span className="text-[10px] text-slate-500">UTC</span>
              </div>

              {(atkBuff || defBuff) && (
                <div className="hidden lg:flex landscape-phone:hidden items-center gap-1.5 px-1.5 text-[10px] font-bold whitespace-nowrap">
                  {atkBuff && (
                    <span className="inline-flex items-center gap-0.5 text-rose-300" title="تعزيز هجوم +10% فعّال">
                      <Swords className="w-3 h-3" />
                      <span>+10%</span>
                    </span>
                  )}
                  {defBuff && (
                    <span className="inline-flex items-center gap-0.5 text-sky-300" title="تعزيز دفاع +10% فعّال">
                      <ShieldAlert className="w-3 h-3" />
                      <span>+10%</span>
                    </span>
                  )}
                </div>
              )}

              {protectionRemainingSec > 0 && (
                <div
                  className="hidden 2xl:flex landscape-phone:hidden items-center gap-1 px-1.5 text-[11px] text-sky-300 whitespace-nowrap"
                  title="درع حماية فعّال (يُبطل فور شن هجوم لاعب دون تعويض)"
                >
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-num">{formatDuration(protectionRemainingSec)}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className={`relative w-8 h-8 landscape-phone:w-7 landscape-phone:h-7 flex items-center justify-center rounded transition-colors border ${
                  notifOpen
                    ? 'bg-[#1D4ED8]/25 border-blue-400/50 text-amber-300'
                    : 'bg-transparent hover:bg-[#0F1D35] border-transparent hover:border-slate-700 text-slate-300 hover:text-amber-300'
                }`}
                aria-label="الإشعارات والتقارير"
                title="الإشعارات والتنبيهات"
              >
                <Bell className="w-4 h-4 landscape-phone:w-3.5 landscape-phone:h-3.5" />
                {totalNotifications > 0 && (
                  <span className="absolute -top-0.5 -left-0.5 min-w-[16px] h-4 px-1 rounded-sm bg-[#D4A338] text-slate-950 font-num text-[9px] font-extrabold flex items-center justify-center">
                    {totalNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute left-0 top-10 landscape-phone:top-8 w-64 eci-surface-elevated rounded-md p-2.5 z-50 space-y-2 text-xs max-h-[calc(100dvh-54px)] overflow-y-auto">
                  <div className="flex items-center justify-between pb-1.5 eci-hairline-b">
                    <span className="font-bold text-amber-300">مركز الإشعارات</span>
                    <CommandStatusTag tone={totalNotifications > 0 ? 'gold' : 'neutral'}>
                      {totalNotifications} تنبيه
                    </CommandStatusTag>
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate?.('reports');
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-[#152542] text-slate-200 transition-colors"
                    >
                      <span>التقارير غير المقروءة</span>
                      <span className="font-num font-bold text-amber-300">{unreadReports}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate?.('quests');
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-[#152542] text-slate-200 transition-colors"
                    >
                      <span>مهام جاهزة للاستلام</span>
                      <span className="font-num font-bold text-emerald-300">{claimableQuests}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate?.('support');
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-[#152542] text-slate-200 transition-colors"
                    >
                      <span>ردود الدعم الفني</span>
                      <span className="font-num font-bold text-sky-300">{unreadSupport}</span>
                    </button>
                    {canClaimDailyMonthly && onOpenMonthly && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onOpenMonthly();
                        }}
                        className="w-full flex items-center justify-between px-2 py-1.5 rounded bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-200 transition-colors"
                      >
                        <span>مكافأة الدخول اليومية</span>
                        <span className="font-bold text-emerald-300">جاهزة</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <span className="eci-divider-v h-5 hidden sm:block landscape-phone:hidden" />

            {/* Group 5: Strategic Advisor (Strictly inside Top HUD) */}
            <CommandButton
              variant={state.smartBotActive ? 'economy' : 'secondary'}
              size="xs"
              onClick={onOpenBotModal}
              title="مركز المستشار الاستراتيجي"
              className="!h-8 landscape-phone:!h-7 !px-2 sm:!px-2.5 landscape-phone:!px-1.5"
            >
              <img
                src={advisorPortraitUrl}
                alt="المستشار"
                referrerPolicy="no-referrer"
                className="w-4 h-4 rounded-sm object-cover border border-amber-300/60 shrink-0"
              />
              <span className="hidden 2xl:inline landscape-phone:hidden">
                {state.smartBotActive ? 'المستشار الذكي حكيم' : 'المستشار طارق'}
              </span>
              <span className="hidden sm:inline 2xl:hidden landscape-phone:hidden">
                {state.smartBotActive ? 'حكيم' : 'المستشار'}
              </span>
            </CommandButton>

            {/* Group 6: Settings */}
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-8 h-8 landscape-phone:w-7 landscape-phone:h-7 flex items-center justify-center rounded bg-transparent hover:bg-[#0F1D35] border border-transparent hover:border-slate-700 text-slate-300 hover:text-amber-300 transition-colors shrink-0"
              aria-label="الإعدادات"
              title="الإعدادات وتيليغرام وبطاقات التسريع"
            >
              <Settings className="w-4 h-4 landscape-phone:w-3.5 landscape-phone:h-3.5" />
            </button>
          </div>
        </div>

        {/* Group 2: Core Resources & Production Rates (Single-row inline in desktop & landscape phone) */}
        <div className="w-full lg:w-auto landscape-phone:w-auto lg:order-2 landscape-phone:order-2 grid grid-cols-4 lg:flex landscape-phone:flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 landscape-phone:gap-2 eci-hairline-t lg:border-t-0 landscape-phone:border-t-0 pt-1 lg:pt-0 landscape-phone:pt-0 lg:px-3 landscape-phone:px-2 lg:border-x landscape-phone:border-x lg:border-slate-800/80 landscape-phone:border-slate-800/80 min-w-0">
          {/* Wheat */}
          <div
            className="flex items-center justify-center lg:justify-start landscape-phone:justify-start gap-1.5 landscape-phone:gap-1 min-w-0"
            title="القمح ومعدل الإنتاج بالساعة"
          >
            <Wheat className="w-3.5 h-3.5 landscape-phone:w-3 landscape-phone:h-3 text-amber-400 shrink-0" />
            <div className="leading-none min-w-0">
              <div className="text-[11px] font-bold font-num text-slate-100 truncate">
                {formatNumber(state.resources.wheat)}
              </div>
              <div className="text-[9px] sm:text-[10px] font-num text-[#4ADE80] truncate landscape-phone:hidden">
                +{formatNumber(rates.wheat)}/س
              </div>
            </div>
          </div>

          <span className="eci-divider-v h-5 hidden lg:block landscape-phone:block landscape-phone:h-3.5" />

          {/* Wood */}
          <div
            className="flex items-center justify-center lg:justify-start landscape-phone:justify-start gap-1.5 landscape-phone:gap-1 min-w-0 border-r lg:border-r-0 landscape-phone:border-r-0 border-slate-800/80 pr-1 lg:pr-0 landscape-phone:pr-0"
            title="الخشب ومعدل الإنتاج بالساعة"
          >
            <Trees className="w-3.5 h-3.5 landscape-phone:w-3 landscape-phone:h-3 text-emerald-400 shrink-0" />
            <div className="leading-none min-w-0">
              <div className="text-[11px] font-bold font-num text-slate-100 truncate">
                {formatNumber(state.resources.wood)}
              </div>
              <div className="text-[9px] sm:text-[10px] font-num text-[#4ADE80] truncate landscape-phone:hidden">
                +{formatNumber(rates.wood)}/س
              </div>
            </div>
          </div>

          <span className="eci-divider-v h-5 hidden lg:block landscape-phone:block landscape-phone:h-3.5" />

          {/* Iron */}
          <div
            className="flex items-center justify-center lg:justify-start landscape-phone:justify-start gap-1.5 landscape-phone:gap-1 min-w-0 border-r lg:border-r-0 landscape-phone:border-r-0 border-slate-800/80 pr-1 lg:pr-0 landscape-phone:pr-0"
            title="الحديد ومعدل الإنتاج بالساعة"
          >
            <Pickaxe className="w-3.5 h-3.5 landscape-phone:w-3 landscape-phone:h-3 text-sky-400 shrink-0" />
            <div className="leading-none min-w-0">
              <div className="text-[11px] font-bold font-num text-slate-100 truncate">
                {formatNumber(state.resources.iron)}
              </div>
              <div className="text-[9px] sm:text-[10px] font-num text-[#4ADE80] truncate landscape-phone:hidden">
                +{formatNumber(rates.iron)}/س
              </div>
            </div>
          </div>

          <span className="eci-divider-v h-5 hidden lg:block landscape-phone:block landscape-phone:h-3.5" />

          {/* Protected Warehouse Capacity */}
          <div
            className="flex items-center gap-1.5 landscape-phone:gap-1 min-w-0 border-r lg:border-r-0 landscape-phone:border-r-0 border-slate-800/80 pr-1.5 lg:pr-0 landscape-phone:pr-0 lg:min-w-[114px] landscape-phone:min-w-[58px]"
            title={
              excessTotal > 0
                ? `السعة المحمية: ${formatNumber(warehouseCap)} | فائض مكشوف: ${formatNumber(excessTotal)} (قد يُنهب منه حتى 50% = ${formatNumber(maxLootablePerAttack)}). الإنتاج مستمر بلا توقف.`
                : `المخزن يحمي حتى ${formatNumber(warehouseCap)} وحدة من النهب والإنتاج لا يتوقف.`
            }
          >
            <Warehouse className="w-3.5 h-3.5 landscape-phone:w-3 landscape-phone:h-3 text-amber-300 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-1 text-[9px] sm:text-[10px] font-num leading-none mb-1 landscape-phone:mb-0.5">
                <span className={excessTotal > 0 ? 'text-amber-300 font-bold truncate' : 'text-slate-300 truncate'}>
                  {formatNumber(storedTotal)}
                </span>
                <span className="hidden sm:inline landscape-phone:hidden text-slate-500 shrink-0">
                  {formatNumber(warehouseCap)}
                </span>
              </div>
              <div className="w-full h-1 rounded-sm bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    excessTotal > 0 ? 'bg-amber-400' : 'bg-[#1D4ED8]'
                  }`}
                  style={{ width: `${storagePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
