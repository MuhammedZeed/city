import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coins,
  FileText,
  Flame,
  Gem,
  Hammer,
  Info,
  Landmark,
  Lock,
  Pencil,
  Pickaxe,
  PlusCircle,
  RefreshCw,
  Scale,
  Search,
  Shield,
  Ship,
  Store,
  Swords,
  Trees,
  TrendingUp,
  Undo2,
  Users,
  Vote,
  Wheat,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  ALLIANCE_CENTER_UPGRADE_TABLE,
  COOP_QUESTS_CATALOG,
  MARKET_RESOURCES_META,
  QUESTS_CATALOG,
  SPECIALIZATIONS,
  SPEEDUP_CARDS_META,
  calculateMarketDealMetrics,
  formatDecimal,
  formatDuration,
  formatKsaDateTime,
  formatNumber,
  getAllianceCenterLevel,
  getCityAttackPower,
  getCityDefensePower,
  getCityPoints,
  getExposedExcessResources,
  getLockedResourceQty,
  getMainBuildingLevel,
  getPlayerMonthlyQuotaInfo,
  getProductionRates,
  getProtectedWarehouseCapacity,
  getSeaportLevel,
  getSecondsUntilKsaMidnight,
  getSecondsUntilKsaMonday,
  getSellableResourceQty,
  getTotalGems,
  getTotalStoredResources,
  isQuestConditionMet,
  CoopQuestLiveStatus,
  GameReport,
  GameState,
  MarketResourceId,
} from '@enginora/shared';
import {
  CommandButton,
  CommandDivider,
  CommandGroup,
  CommandMetricRow,
  CommandStatusTag,
  PanelHeader,
} from './PanelPrimitives';

/* -------------------------------------------------------------------------- */
/*  1. QuestsView (KSA UTC+3 Daily/Weekly Reset + Trade Points Reference)     */
/* -------------------------------------------------------------------------- */

export const QuestsView: React.FC<{
  state: GameState;
  now?: number;
  onClaimQuest: (questId: string) => void;
  onOpenCoopQuests?: () => void;
}> = ({ state, now = Date.now(), onClaimQuest, onOpenCoopQuests }) => {
  const [tab, setTab] = useState<'all' | 'daily' | 'weekly' | 'achievement'>('all');
  const filtered = QUESTS_CATALOG.filter((q) =>
    tab === 'all' ? true : q.category === tab
  );

  const readyCount = QUESTS_CATALOG.filter(
    (q) => !state.questClaims[q.id] && isQuestConditionMet(state, q.id)
  ).length;
  const completedCount = QUESTS_CATALOG.filter((q) => Boolean(state.questClaims[q.id])).length;

  const dailyResetSec = getSecondsUntilKsaMidnight(now);
  const weeklyResetSec = getSecondsUntilKsaMonday(now);

  const categoryLabels: Record<string, string> = {
    daily: 'مهمة يومية',
    weekly: 'مهمة أسبوعية',
    achievement: 'إنجاز دائم',
  };

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-4xl mx-auto space-y-5 pb-6">
        <PanelHeader
          icon={ClipboardCheck}
          title="المهام والإنجازات"
          subtitle="أكمل المهام اليومية والأسبوعية وفق التوقيت العالمي (UTC) — يبدأ اليوم الجديد الساعة 21:00 UTC واجمع الموارد وبطاقات التسريع."
          rightSlot={
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'daily', label: 'يومية' },
                { id: 'weekly', label: 'أسبوعية' },
                { id: 'achievement', label: 'إنجازات' },
              ].map((t) => (
                <CommandButton
                  key={t.id}
                  size="sm"
                  variant={tab === t.id ? 'primary' : 'secondary'}
                  selected={tab === t.id}
                  onClick={() => setTab(t.id as typeof tab)}
                >
                  {t.label}
                </CommandButton>
              ))}
            </div>
          }
        />

        {/* Unified Telemetry & Trade Points Bar */}
        <section className="eci-surface rounded-lg border border-slate-800/90 overflow-hidden text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/85">
            <div className="p-3.5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>جاهزة للاستلام</span>
                <Zap className="w-4 h-4 text-amber-300" />
              </div>
              <div className="text-lg font-num font-bold text-amber-300">{readyCount}</div>
            </div>
            <div className="p-3.5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>مهام مكتملة</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              </div>
              <div className="text-lg font-num font-bold text-emerald-300">
                {completedCount} / {QUESTS_CATALOG.length}
              </div>
            </div>
            <div className="p-3.5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>تصفير اليومي (21:00 UTC)</span>
                <Clock className="w-4 h-4 text-sky-300" />
              </div>
              <div className="text-base font-num font-bold text-sky-300">
                {formatDuration(dailyResetSec)}
              </div>
            </div>
            <div className="p-3.5 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>تصفير الأسبوعي (الأحد)</span>
                <Gem className="w-4 h-4 text-emerald-300" />
              </div>
              <div className="text-base font-num font-bold text-slate-200">
                {formatDuration(weeklyResetSec)}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-800/85 px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#081224]">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Coins className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-emerald-200">
                  نقاط التجارة (Trade Points) — دفتر منفصل عن ENGINORA GEMS
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  تُحتسب نقاط التجارة وفق مبيعات الموارد الأساسية في سوق التجارة (القمح والخشب والحديد) ولا تشمل تجارة الميناء أو النفط والغاز، وتبقى منفصلة تمامًا عن رصيد الجواهر.
                </p>
              </div>
            </div>
            <div className="font-num text-left shrink-0">
              <div className="text-[10px] text-slate-400">نقاط الإنجاز / التجارة</div>
              <div className="font-bold text-emerald-300">
                {formatNumber(state.ledger.achievementPoints)} إنجاز ·{' '}
                {formatNumber(state.ledger.tradeBalance)} تجارة
              </div>
            </div>
          </div>
        </section>

        {onOpenCoopQuests && (
          <div className="eci-surface p-4 rounded-lg border border-sky-500/40 border-r-[3px] border-r-sky-400 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Users className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-sky-200">
                  المهام الجماعية المشتركة للسيرفر (تُفتح من التحالفات عند المستوى 10)
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  أهداف ضخمة يتعاون جميع لاعبي السيرفر على تحقيقها سويًا، وعند اكتمال الهدف يحصل كل مؤهل (المبنى الرئيسي 10 + مركز التحالف) على الجائزة.
                </p>
              </div>
            </div>
            <CommandButton
              variant="primary"
              size="sm"
              icon={Users}
              onClick={onOpenCoopQuests}
            >
              عرض المهام المشتركة
            </CommandButton>
          </div>
        )}

        {/* De-carded Quests Ledger */}
        <div className="eci-surface rounded-lg border border-slate-800/90 divide-y divide-slate-800/80 overflow-hidden">
          {filtered.map((q) => {
            const claimed = Boolean(state.questClaims[q.id]);
            const ready = !claimed && isQuestConditionMet(state, q.id);

            return (
              <div
                key={q.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  ready ? 'bg-amber-500/[0.04] border-r-[3px] border-r-amber-400' : ''
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <ClipboardCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{categoryLabels[q.category]}</span>
                    {ready && <CommandStatusTag tone="gold">جاهزة للاستلام</CommandStatusTag>}
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-100">
                    {q.title}
                  </h3>
                  <p className="text-xs text-slate-300/90 leading-relaxed">{q.description}</p>

                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-num pt-1">
                    {q.rewards.wheat > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <Wheat className="w-3.5 h-3.5" />+{formatNumber(q.rewards.wheat)}
                      </span>
                    )}
                    {q.rewards.wood > 0 && (
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                        <Trees className="w-3.5 h-3.5" />+{formatNumber(q.rewards.wood)}
                      </span>
                    )}
                    {q.rewards.iron > 0 && (
                      <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                        <Pickaxe className="w-3.5 h-3.5" />+{formatNumber(q.rewards.iron)}
                      </span>
                    )}
                    <span className="text-slate-300">
                      +{q.rewards.achievementPoints} نقطة إنجاز
                    </span>
                    {q.rewards.speedUp && (
                      <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        {SPEEDUP_CARDS_META[q.rewards.speedUp.tier].name} (×{q.rewards.speedUp.count})
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {claimed ? (
                    <CommandStatusTag tone="economy" icon={CheckCircle2}>
                      تم الاستلام
                    </CommandStatusTag>
                  ) : (
                    <CommandButton
                      variant={ready ? 'economy' : 'disabled'}
                      disabled={!ready}
                      size="sm"
                      icon={ready ? Check : Clock}
                      onClick={() => onClaimQuest(q.id)}
                    >
                      {ready ? 'استلام المكافأة' : 'قيد التنفيذ'}
                    </CommandButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  2. ReportsView (KSA Timezone + Military/Market Filters)                   */
/* -------------------------------------------------------------------------- */

export const ReportsView: React.FC<{
  state: GameState;
  onMarkAllRead: () => void;
}> = ({ state, onMarkAllRead }) => {
  const [filter, setFilter] = useState<'all' | 'unread' | GameReport['category']>('all');
  const unreadCount = state.reports.filter((r) => !r.read).length;

  const filteredReports = state.reports.filter((rep) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !rep.read;
    return rep.category === filter;
  });

  const categoryIcon = (cat: GameReport['category']) => {
    switch (cat) {
      case 'construction':
        return <Hammer className="w-4 h-4 text-amber-300 shrink-0" />;
      case 'maritime':
        return <Ship className="w-4 h-4 text-cyan-300 shrink-0" />;
      case 'bot':
        return <Bot className="w-4 h-4 text-amber-300 shrink-0" />;
      case 'recon':
        return <Shield className="w-4 h-4 text-emerald-300 shrink-0" />;
      case 'military':
        return <Swords className="w-4 h-4 text-rose-300 shrink-0" />;
      case 'market':
        return <Store className="w-4 h-4 text-emerald-300 shrink-0" />;
      default:
        return <FileText className="w-4 h-4 text-sky-300 shrink-0" />;
    }
  };

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-4xl mx-auto space-y-5 pb-6">
        <PanelHeader
          icon={FileText}
          title="التقارير والسجلات"
          subtitle="كل ما يحدث في مدينتك من بناء واستكشاف بحري وأبحاث ومعارك وتجارة بالتوقيت العالمي (UTC)."
          rightSlot={
            unreadCount > 0 ? (
              <CommandButton
                variant="primary"
                size="sm"
                icon={Check}
                onClick={onMarkAllRead}
              >
                تحديد الكل كمقروء ({unreadCount})
              </CommandButton>
            ) : undefined
          }
        />

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'all', label: `الكل (${state.reports.length})` },
            { id: 'unread', label: `غير مقروءة (${unreadCount})` },
            { id: 'construction', label: 'البناء' },
            { id: 'research', label: 'الأبحاث' },
            { id: 'maritime', label: 'الميناء والنفط' },
            { id: 'recon', label: 'الاستطلاع' },
            { id: 'military', label: 'العسكرية والهجوم' },
            { id: 'market', label: 'السوق والتجارة' },
            { id: 'bot', label: 'المستشار' },
          ].map((f) => (
            <CommandButton
              key={f.id}
              size="xs"
              variant={filter === f.id ? 'primary' : 'secondary'}
              selected={filter === f.id}
              onClick={() => setFilter(f.id as typeof filter)}
            >
              {f.label}
            </CommandButton>
          ))}
        </div>

        {filteredReports.length === 0 ? (
          <div className="eci-surface p-8 rounded-lg border border-slate-800/90 text-center text-xs text-slate-300">
            لا توجد تقارير ضمن هذا التصنيف حاليًا.
          </div>
        ) : (
          <div className="eci-surface rounded-lg border border-slate-800/90 divide-y divide-slate-800/80 overflow-hidden">
            {filteredReports.map((rep) => (
              <article
                key={rep.id}
                className={`p-4 space-y-2 transition-colors ${
                  rep.read ? '' : 'bg-amber-500/[0.04] border-r-[3px] border-r-amber-400'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded bg-[#071122] border border-slate-800 flex items-center justify-center shrink-0">
                      {categoryIcon(rep.category)}
                    </div>
                    <h3 className="text-sm font-bold text-slate-100 leading-snug">
                      {rep.title}
                    </h3>
                    {!rep.read && <CommandStatusTag tone="gold">جديد</CommandStatusTag>}
                  </div>
                  <span className="text-[10px] font-num text-slate-400 shrink-0">
                    {formatKsaDateTime(rep.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-200/95 leading-relaxed">{rep.summary}</p>
                {rep.details.length > 0 && (
                  <ul className="space-y-1 text-xs text-slate-400 pt-2 border-t border-slate-800/75 leading-relaxed">
                    {rep.details.map((d, i) => (
                      <li key={i}>· {d}</li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  3. StatisticsView (Separated Ledgers + Uncapped Warehouse Exposure)       */
/* -------------------------------------------------------------------------- */

export const StatisticsView: React.FC<{ state: GameState; now?: number }> = ({
  state,
  now = Date.now(),
}) => {
  const mainLv = getMainBuildingLevel(state);
  const rates = getProductionRates(state);
  const cap = getProtectedWarehouseCapacity(state);
  const stored = getTotalStoredResources(state.resources);
  const { excessTotal, maxLootablePerAttack } = getExposedExcessResources(state);
  const storagePct = Math.min(100, Math.round((stored / Math.max(1, cap)) * 100));
  const maxRate = Math.max(1, rates.wheat, rates.wood, rates.iron);
  const atk = getCityAttackPower(state, now);
  const def = getCityDefensePower(state, now);
  const pts = getCityPoints(state);
  const totalGems = getTotalGems(state);

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-4xl mx-auto space-y-5 pb-6">
        <PanelHeader
          icon={BarChart3}
          title="إحصائيات المدينة والاقتصاد"
          subtitle="نظرة واضحة على قوة مدينتك، معدلات الإنتاج المستمر، الحماية المخزنية، وفصل دفاتر الجواهر ونقاط التجارة."
        />

        {/* Unified Key Metrics Strip */}
        <section className="eci-surface rounded-lg border border-slate-800/90 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/85">
          {[
            { label: 'المبنى الرئيسي', val: `مستوى ${mainLv}`, color: 'text-amber-300', icon: Landmark },
            { label: 'نقاط المدينة', val: formatNumber(pts), color: 'text-slate-100', icon: TrendingUp },
            { label: 'القوة الدفاعية', val: formatNumber(def), color: 'text-sky-300', icon: Shield },
            { label: 'القوة الهجومية', val: formatNumber(atk), color: 'text-rose-300', icon: Flame },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{stat.label}</span>
                  <Icon className={`w-4 h-4 ${stat.color}`} />
                </div>
                <div className={`text-xl font-bold font-num ${stat.color}`}>
                  {stat.val}
                </div>
              </div>
            );
          })}
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="eci-surface p-5 rounded-lg border border-slate-800/90">
            <CommandGroup title="معدل الإنتاج والحماية المخزنية" icon={TrendingUp}>
              <div className="space-y-3.5 text-xs">
                {[
                  { label: 'إنتاج القمح', val: rates.wheat, color: 'bg-amber-400', text: 'text-amber-300', icon: Wheat },
                  { label: 'إنتاج الخشب', val: rates.wood, color: 'bg-emerald-400', text: 'text-emerald-300', icon: Trees },
                  { label: 'إنتاج الحديد', val: rates.iron, color: 'bg-sky-400', text: 'text-sky-300', icon: Pickaxe },
                ].map((item) => {
                  const ResIcon = item.icon;
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-200 flex items-center gap-1.5">
                          <ResIcon className={`w-3.5 h-3.5 ${item.text}`} />
                          <span>{item.label}</span>
                        </span>
                        <span className={`font-num font-bold ${item.text}`}>
                          +{formatNumber(item.val)} / ساعة
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                        <div
                          className={`h-full ${item.color}`}
                          style={{ width: `${Math.round((item.val / maxRate) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}

                <CommandDivider />

                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-200">المخزون / السعة المحمية ({storagePct}%)</span>
                    <span className="font-num font-bold text-slate-100">
                      {formatNumber(stored)} / {formatNumber(cap)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className={`h-full ${
                        excessTotal > 0 ? 'bg-amber-400' : 'bg-blue-500'
                      }`}
                      style={{ width: `${storagePct}%` }}
                    />
                  </div>
                  {excessTotal > 0 ? (
                    <div className="text-[11px] text-amber-300 leading-relaxed">
                      فائض غير محمي: <span className="font-num font-bold">{formatNumber(excessTotal)}</span> (أقصى نهب لكل هجوم 50% = <span className="font-num font-bold">{formatNumber(maxLootablePerAttack)}</span>). الإنتاج لا يتوقف أبدًا.
                    </div>
                  ) : (
                    <div className="text-[11px] text-emerald-300">
                      جميع مواردك الحالية محمية بالكامل داخل سعة المخزن.
                    </div>
                  )}
                </div>
              </div>
            </CommandGroup>
          </div>

          <div className="eci-surface p-5 rounded-lg border border-slate-800/90">
            <CommandGroup title="التخصص والدفاتر المالية المنفصلة" icon={Gem}>
              <div className="divide-y divide-slate-800/75 text-xs">
                <CommandMetricRow
                  label="تخصص المدينة"
                  value={
                    state.specialization
                      ? SPECIALIZATIONS[state.specialization].name
                      : 'يُختار عند المبنى الرئيسي 5'
                  }
                  valueTone="gold"
                />
                <CommandMetricRow
                  label="إجمالي ENGINORA GEMS"
                  value={`${formatNumber(totalGems)} جوهرة`}
                  valueTone="gold"
                />
                <div className="py-2 flex justify-between text-[11px] text-slate-400 font-num">
                  <span>مشحونة: {formatNumber(state.gemLedger.chargedGems)}</span>
                  <span>مكافآت: {formatNumber(state.gemLedger.bonusGems)}</span>
                  <span>سوق: {formatNumber(state.gemLedger.marketGems)}</span>
                </div>
                <CommandMetricRow
                  label="نقاط التجارة (دفتر منفصل)"
                  value={`${formatNumber(state.ledger.tradeBalance)} نقطة`}
                  valueTone="economy"
                />
                <CommandMetricRow
                  label="مخزون النفط والغاز البحري"
                  value={`${formatNumber(state.maritime.crudeOilStock)} نفط · ${formatNumber(state.maritime.naturalGasStock)} غاز`}
                  valueTone="royal"
                />
              </div>
            </CommandGroup>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  4. MarketView (v3.1 Trade Market §24-§34)                                 */
/* -------------------------------------------------------------------------- */

const RESOURCE_ICON_MAP: Record<
  MarketResourceId,
  { icon: React.ComponentType<{ className?: string }>; tint: string }
> = {
  wheat: { icon: Wheat, tint: 'text-amber-300' },
  wood: { icon: Trees, tint: 'text-emerald-300' },
  iron: { icon: Pickaxe, tint: 'text-sky-300' },
  crude_oil: { icon: Flame, tint: 'text-amber-400' },
  natural_gas: { icon: Zap, tint: 'text-cyan-300' },
};

export interface MarketViewProps {
  state: GameState;
  now: number;
  onPublishOffer: (
    resource: MarketResourceId,
    quantity: number,
    unitPriceGems: number
  ) => void;
  onEditOffer: (offerId: string, newUnitPriceGems: number) => void;
  onCancelOffer: (offerId: string) => void;
  onInitiateBuy: (offerId: string, quantity: number) => void;
  onCancelPendingBuy: (pendingId: string) => void;
  onFinalizePendingBuy: (pendingId: string) => void;
}

export const MarketView: React.FC<MarketViewProps> = ({
  state,
  now,
  onPublishOffer,
  onEditOffer,
  onCancelOffer,
  onInitiateBuy,
  onCancelPendingBuy,
  onFinalizePendingBuy,
}) => {
  const [tab, setTab] = useState<'exchange' | 'publish' | 'ledger'>('exchange');
  const [resourceFilter, setResourceFilter] = useState<'all' | MarketResourceId>('all');
  const [buyQtys, setBuyQtys] = useState<Record<string, number>>({});
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [editPriceVal, setEditPriceVal] = useState<number>(1);
  const [ledgerQuery, setLedgerQuery] = useState('');

  const [pubResource, setPubResource] = useState<MarketResourceId>('wheat');
  const [pubQty, setPubQty] = useState<number>(1000);
  const [pubPrice, setPubPrice] = useState<number>(
    () => state.adminConfig.resourcePriceBounds.wheat.referencePrice
  );

  const mainLv = getMainBuildingLevel(state);
  const seaportLv = getSeaportLevel(state);
  const unlocked = mainLv >= 10;
  const isFrozen = Boolean(
    state.market.marketFrozenForPlayer ||
      (state.market.marketBanUntil && state.market.marketBanUntil > now)
  );
  const totalGems = getTotalGems(state);
  const quota = getPlayerMonthlyQuotaInfo(state);
  const activePlayerOffers = state.market.offers.filter(
    (o) => o.sellerId === state.accountId && o.status === 'active'
  );

  const bounds = state.adminConfig.resourcePriceBounds[pubResource];
  const suggestedFairPrice = bounds.referencePrice;
  const sellableSelected = getSellableResourceQty(state, pubResource, now);
  const publishMetrics = calculateMarketDealMetrics(state, pubResource, pubQty, pubPrice);

  const activeOffers = state.market.offers.filter(
    (o) =>
      o.status === 'active' &&
      o.remainingQty > 0 &&
      (resourceFilter === 'all' || o.resource === resourceFilter)
  );

  const filteredLedger = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    if (!q) return state.market.tradeLedger;
    return state.market.tradeLedger.filter((entry) => {
      const resName = MARKET_RESOURCES_META[entry.resource]?.name ?? entry.resource;
      return (
        resName.toLowerCase().includes(q) ||
        entry.sellerName.toLowerCase().includes(q) ||
        entry.buyerName.toLowerCase().includes(q) ||
        (entry.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [state.market.tradeLedger, ledgerQuery]);

  const handleSelectPubResource = (res: MarketResourceId) => {
    setPubResource(res);
    const b = state.adminConfig.resourcePriceBounds[res];
    setPubPrice(b.referencePrice);
  };

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-5 pb-6">
        <PanelHeader
          icon={Store}
          title="سوق التجارة العالمي (ENGINORA MARKET)"
          subtitle="بيع وشراء الموارد بالجواهر ضمن السقف الرسمي للإدارة، مع مهلة إلغاء 5 ثوانٍ وحظر إعادة البيع 14 يومًا."
          rightSlot={
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              {[
                { id: 'exchange', label: 'عروض السوق', icon: ArrowLeftRight },
                { id: 'publish', label: 'نشر عرض بيع', icon: PlusCircle },
                { id: 'ledger', label: `السجل التجاري (${state.market.tradeLedger.length})`, icon: FileText },
              ].map((t) => (
                <CommandButton
                  key={t.id}
                  size="sm"
                  variant={tab === t.id ? 'primary' : 'secondary'}
                  selected={tab === t.id}
                  icon={t.icon}
                  onClick={() => setTab(t.id as typeof tab)}
                >
                  {t.label}
                </CommandButton>
              ))}
            </div>
          }
        />

        {/* Pending Buys 5-Second Cancel Countdown Banner (§29) */}
        {state.market.pendingBuys.length > 0 && (
          <div className="space-y-2">
            {state.market.pendingBuys.map((pb) => {
              const secLeft = Math.max(0, Math.ceil((pb.confirmAt - now) / 1000));
              const rMeta = MARKET_RESOURCES_META[pb.resource];
              return (
                <div
                  key={pb.id}
                  className="p-3.5 rounded-lg bg-amber-950/40 border border-amber-400/70 border-r-[3px] border-r-amber-400 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-amber-300 animate-pulse shrink-0" />
                    <div>
                      <div className="font-bold text-amber-200">
                        طلب شراء قيد التأكيد: {formatNumber(pb.quantity)} {rMeta.name} مقابل{' '}
                        {formatNumber(pb.grossGems)} جوهرة
                      </div>
                      <div className="text-[11px] text-slate-300">
                        يمكنك التراجع مجانًا خلال{' '}
                        <span className="font-num font-bold text-amber-300">{secLeft}</span> ثوانٍ قبل التنفيذ النهائي.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <CommandButton
                      variant="danger"
                      size="sm"
                      icon={Undo2}
                      onClick={() => onCancelPendingBuy(pb.id)}
                    >
                      تراجع وإلغاء الشراء
                    </CommandButton>
                    <CommandButton
                      variant="economy"
                      size="sm"
                      icon={Check}
                      onClick={() => onFinalizePendingBuy(pb.id)}
                    >
                      تأكيد فوري
                    </CommandButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Unified Unlock, Freeze & Quota Command Strip */}
        <section
          className={`eci-surface rounded-lg border overflow-hidden text-xs ${
            isFrozen
              ? 'border-rose-500/55 border-r-[3px] border-r-rose-500'
              : unlocked
                ? 'border-slate-800/90 border-r-[3px] border-r-emerald-500'
                : 'border-amber-500/45 border-r-[3px] border-r-amber-400'
          }`}
        >
          <div className="p-4 flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-md bg-[#081224] border border-slate-800 flex items-center justify-center shrink-0">
                {isFrozen ? (
                  <AlertTriangle className="w-5 h-5 text-rose-400" />
                ) : unlocked ? (
                  <Store className="w-5 h-5 text-emerald-300" />
                ) : (
                  <Lock className="w-5 h-5 text-amber-300" />
                )}
              </div>
              <div className="space-y-0.5">
                <div className="font-bold text-sm text-slate-100">
                  {isFrozen
                    ? 'حسابك مجمّد مؤقتًا عن التداول بانتظار المراجعة الإدارية'
                    : unlocked
                      ? 'سوق التجارة مفتوح الآن — تنفيذ يدوي مباشر بين اللاعبين'
                      : `يفتح السوق عند المبنى الرئيسي مستوى 10 (مستواك الحالي: ${mainLv} / 10)`}
                </div>
                <p className="text-[11px] text-slate-300/90 leading-relaxed">
                  عمولة المنصة الرسمية: <span className="font-num font-bold">{state.adminConfig.marketFeePct}%</span> · صلاحية العرض: <span className="font-num font-bold">{state.adminConfig.marketOfferDurationDays}</span> أيام · حظر إعادة البيع: <span className="font-num font-bold">{state.adminConfig.marketResaleHoldDays}</span> يومًا · الميناء (مستوى {seaportLv}).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-x-4 gap-y-2 font-num shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-800/80">
              <div>
                <div className="text-[10px] text-slate-400">ENGINORA GEMS</div>
                <div className="font-bold text-amber-300">{formatNumber(totalGems)}</div>
              </div>
              <div className="hidden sm:block h-6 w-px bg-slate-800" />
              <div>
                <div className="text-[10px] text-slate-400">نقاط التجارة (منفصل)</div>
                <div className="font-bold text-emerald-300">{formatDecimal(state.ledger.tradeBalance)}</div>
              </div>
              <div className="hidden sm:block h-6 w-px bg-slate-800" />
              <div>
                <div className="text-[10px] text-slate-400">الحصة الشهرية ({quota.totalPct}%)</div>
                <div className="font-bold text-sky-300">
                  {formatNumber(quota.remainingUnits)} / {formatNumber(quota.capUnits)}
                </div>
              </div>
              <div className="hidden sm:block h-6 w-px bg-slate-800" />
              <div>
                <div className="text-[10px] text-slate-400">عروضك النشطة</div>
                <div className="font-bold text-slate-100">
                  {activePlayerOffers.length} / {quota.maxActiveOffers}
                </div>
              </div>
            </div>
          </div>

          {/* 5 Commodities Hairline Horizontal Strip */}
          <div className="border-t border-slate-800/85 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/80 bg-[#071020]">
            {(Object.keys(MARKET_RESOURCES_META) as MarketResourceId[]).map((resId) => {
              const meta = MARKET_RESOURCES_META[resId];
              const iconCfg = RESOURCE_ICON_MAP[resId];
              const Icon = iconCfg.icon;
              const sellable = getSellableResourceQty(state, resId, now);
              const locked = getLockedResourceQty(state, resId, now);
              const rBounds = state.adminConfig.resourcePriceBounds[resId];

              return (
                <div
                  key={resId}
                  className={`p-3 space-y-1 ${rBounds.enabled ? '' : 'opacity-65'}`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-200 font-bold flex items-center gap-1">
                      <Icon className={`w-3.5 h-3.5 ${iconCfg.tint}`} />
                      <span>{meta.name}</span>
                    </span>
                    <CommandStatusTag tone={rBounds.enabled ? 'economy' : 'danger'}>
                      {rBounds.enabled ? 'مفعّل' : 'متوقف'}
                    </CommandStatusTag>
                  </div>
                  <div className="flex items-baseline justify-between text-[10px] text-slate-400 font-num">
                    <span>
                      مرجعي / 1k: <strong className="text-amber-300">{rBounds.referencePrice}</strong>
                    </span>
                    <span>
                      ({rBounds.min}–{rBounds.max})
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-0.5 text-[11px]">
                    <span className="text-slate-400">قابل للبيع:</span>
                    <span className="font-num font-bold text-emerald-300">
                      {formatNumber(sellable)}
                    </span>
                  </div>
                  {locked > 0 && (
                    <div className="flex items-baseline justify-between text-[10px] text-amber-300">
                      <span>محجوز 14 يومًا:</span>
                      <span className="font-num font-bold">{formatNumber(locked)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* TAB 1: Active Market Order Book */}
        {tab === 'exchange' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 eci-surface rounded-lg border border-slate-800/90 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800/85 flex flex-wrap items-center justify-between gap-2 bg-[#081224]">
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-sky-300" />
                  <span>العروض النشطة ({activeOffers.length})</span>
                </h3>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  <CommandButton
                    size="xs"
                    variant={resourceFilter === 'all' ? 'primary' : 'secondary'}
                    selected={resourceFilter === 'all'}
                    onClick={() => setResourceFilter('all')}
                  >
                    الكل
                  </CommandButton>
                  {(Object.keys(MARKET_RESOURCES_META) as MarketResourceId[]).map((rid) => (
                    <CommandButton
                      key={rid}
                      size="xs"
                      variant={resourceFilter === rid ? 'primary' : 'secondary'}
                      selected={resourceFilter === rid}
                      onClick={() => setResourceFilter(rid)}
                    >
                      {MARKET_RESOURCES_META[rid].name}
                    </CommandButton>
                  ))}
                </div>
              </div>

              {activeOffers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  لا توجد عروض نشطة مطابقة للفلتر حاليًا.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {activeOffers.map((offer) => {
                    const isMine = offer.sellerId === state.accountId;
                    const rMeta = MARKET_RESOURCES_META[offer.resource];
                    const rIcon = RESOURCE_ICON_MAP[offer.resource];
                    const Icon = rIcon.icon;
                    const offerBounds = state.adminConfig.resourcePriceBounds[offer.resource];
                    const qtyInput = Math.max(
                      1,
                      Math.min(offer.remainingQty, buyQtys[offer.id] ?? Math.min(1000, offer.remainingQty))
                    );
                    const dealMetrics = calculateMarketDealMetrics(
                      state,
                      offer.resource,
                      qtyInput,
                      offer.unitPriceGems
                    );
                    const totalCostGems = dealMetrics.grossGems;
                    const isEditing = editingOfferId === offer.id;
                    const canBuy =
                      unlocked &&
                      !isFrozen &&
                      offerBounds.enabled &&
                      totalGems + 1e-6 >= totalCostGems;

                    return (
                      <div key={offer.id} className="p-4 space-y-2.5 hover:bg-slate-900/30 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Icon className={`w-4 h-4 ${rIcon.tint}`} />
                            <span className="font-bold text-slate-100 text-sm">
                              {rMeta.name}
                            </span>
                            <CommandStatusTag tone="gold">
                              <span className="font-num">
                                المتاح: {formatNumber(offer.remainingQty)} {rMeta.unit}
                              </span>
                            </CommandStatusTag>
                            {isMine && <CommandStatusTag tone="royal">عرضك</CommandStatusTag>}
                            {!offerBounds.enabled && (
                              <CommandStatusTag tone="danger">متوقف إداريًا</CommandStatusTag>
                            )}
                          </div>

                          <div className="font-num font-bold text-amber-300 text-sm">
                            {offer.unitPriceGems} جوهرة / 1,000 {rMeta.unit}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span>
                            البائع: <strong className="text-slate-200">{offer.sellerName}</strong> ({offer.sellerCity} · رئيسي {offer.sellerMainLevel})
                          </span>
                          <span className="font-num">
                            المرجعي: {offerBounds.referencePrice} · ينتهي خلال:{' '}
                            {formatDuration(Math.max(0, (offer.expiresAt - now) / 1000))}
                          </span>
                        </div>

                        {isMine ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {isEditing ? (
                              <>
                                <input
                                  type="number"
                                  step={0.1}
                                  min={offerBounds.min}
                                  max={offerBounds.max}
                                  value={editPriceVal}
                                  onChange={(e) => setEditPriceVal(Number(e.target.value) || offerBounds.min)}
                                  className="w-28 min-h-[34px] px-2.5 py-1 rounded-md bg-[#050B16] border border-slate-700 font-num text-slate-100"
                                />
                                <CommandButton
                                  variant="economy"
                                  size="xs"
                                  icon={Check}
                                  onClick={() => {
                                    onEditOffer(offer.id, editPriceVal);
                                    setEditingOfferId(null);
                                  }}
                                >
                                  حفظ السعر
                                </CommandButton>
                                <CommandButton
                                  variant="secondary"
                                  size="xs"
                                  icon={X}
                                  onClick={() => setEditingOfferId(null)}
                                >
                                  إلغاء
                                </CommandButton>
                              </>
                            ) : (
                              <>
                                <CommandButton
                                  variant="secondary"
                                  size="xs"
                                  icon={Pencil}
                                  onClick={() => {
                                    setEditingOfferId(offer.id);
                                    setEditPriceVal(offer.unitPriceGems);
                                  }}
                                >
                                  تعديل السعر
                                </CommandButton>
                                <CommandButton
                                  variant="danger"
                                  size="xs"
                                  disabled={offer.reservedQty > 0}
                                  icon={XCircle}
                                  onClick={() => onCancelOffer(offer.id)}
                                >
                                  إلغاء العرض وإرجاع الكمية
                                </CommandButton>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <label className="text-[11px] text-slate-400">الكمية:</label>
                            <input
                              type="number"
                              min={1}
                              max={offer.remainingQty}
                              value={qtyInput}
                              onChange={(e) =>
                                setBuyQtys((prev) => ({
                                  ...prev,
                                  [offer.id]: Math.max(
                                    1,
                                    Math.min(offer.remainingQty, Number(e.target.value) || 1)
                                  ),
                                }))
                              }
                              className="w-24 min-h-[38px] px-2.5 py-1 rounded-md bg-[#050B16] border border-slate-700 font-num text-slate-100 text-center"
                            />
                            <CommandButton
                              variant={canBuy ? 'economy' : 'disabled'}
                              disabled={!canBuy}
                              size="sm"
                              icon={ArrowLeftRight}
                              onClick={() => onInitiateBuy(offer.id, qtyInput)}
                            >
                              {!offerBounds.enabled
                                ? 'التداول متوقف إداريًا'
                                : !unlocked
                                  ? 'يفتح عند المبنى الرئيسي 10'
                                  : totalGems + 1e-6 < totalCostGems
                                    ? `تحتاج ${formatDecimal(totalCostGems)} جوهرة`
                                    : `شراء (${formatDecimal(totalCostGems)} جوهرة · 5ث إلغاء)`}
                            </CommandButton>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Market Rules & Hakim Advisory Column */}
            <div className="space-y-4">
              <div className="eci-surface p-4 rounded-lg border border-slate-800/90 text-xs">
                <CommandGroup title="ضوابط السوق العادل ونقاط التجارة" icon={Scale}>
                  <ul className="space-y-2 text-slate-300 leading-relaxed">
                    <li>· التسعير لكل <strong className="text-slate-100">1,000 وحدة</strong> ضمن النطاق المعتمد إداريًا (70% – 150% من المرجعي).</li>
                    <li>· نقاط التجارة عند المستوى 10+: <strong className="text-emerald-300">{state.adminConfig.tradePointsPer100NetGems} نقطة لكل 100 جوهرة صافية</strong> على القيمة الأقل من البيع أو المرجعي بعد خصم 5% عمولة.</li>
                    <li>· حصة البيع الشهرية: 1% لكل مستوى مبنى رئيسي (حتى 30%، وحكيم يرفعها +5% حتى 35%).</li>
                    <li>· صلاحية العرض 7 أيام، والمشتريات محظورة من إعادة البيع 14 يومًا، مع 5 ثوانٍ لإلغاء الشراء.</li>
                  </ul>
                </CommandGroup>
              </div>

              <div className="eci-surface p-4 rounded-lg border border-amber-500/35 border-r-[3px] border-r-amber-400 text-xs">
                <CommandGroup title="دور المستشار حكيم في السوق" icon={Bot}>
                  <p className="text-slate-300 leading-relaxed">
                    {state.smartBotActive
                      ? 'المستشار الذكي حكيم يرفع سقف حصتك الشهرية +5% ويسمح بعرضين نشطين متزامنين، ويقترح السعر المرجعي العادل فقط دون أي بيع أو شراء تلقائي.'
                      : 'جميع صفقات البيع والشراء تُنفذ يدويًا بقرارك المباشر؛ يمكنك تفعيل حكيم لرفع حصتك الشهرية +5% والحصول على عرضين نشطين.'}
                  </p>
                </CommandGroup>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Publish Market Offer */}
        {tab === 'publish' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="eci-surface p-5 rounded-lg border border-slate-800/90 space-y-4">
              <h3 className="text-sm font-bold text-slate-100 pb-2 border-b border-slate-800/80">
                نشر عرض بيع جديد بالجواهر
              </h3>

              <div>
                <label className="block text-slate-300 mb-1.5">المورد المراد بيعه</label>
                <select
                  value={pubResource}
                  onChange={(e) => handleSelectPubResource(e.target.value as MarketResourceId)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700 text-slate-100"
                >
                  {(Object.keys(MARKET_RESOURCES_META) as MarketResourceId[]).map((rid) => {
                    const m = MARKET_RESOURCES_META[rid];
                    const avail = getSellableResourceQty(state, rid, now);
                    return (
                      <option key={rid} value={rid}>
                        {m.name} — المتاح للبيع: {formatNumber(avail)} {m.unit}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1.5">
                    الكمية (أقصاه {formatNumber(Math.min(sellableSelected, quota.remainingUnits))})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, Math.min(sellableSelected, quota.remainingUnits))}
                    value={pubQty}
                    onChange={(e) => setPubQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700 font-num text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1.5">
                    السعر لكل 1,000 وحدة ({bounds.min} – {bounds.max} جوهرة)
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    min={bounds.min}
                    max={bounds.max}
                    value={pubPrice}
                    onChange={(e) => setPubPrice(Number(e.target.value) || bounds.min)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700 font-num text-slate-100"
                  />
                </div>
              </div>

              <div className="p-3 rounded-md eci-surface-inset border border-sky-500/35 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sky-200">
                  <Info className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>
                    السعر المرجعي الرسمي لكل 1,000 وحدة:{' '}
                    <strong className="font-num text-amber-300">{suggestedFairPrice} جوهرة</strong>
                  </span>
                </div>
                <CommandButton
                  variant="secondary"
                  size="xs"
                  onClick={() => setPubPrice(suggestedFairPrice)}
                >
                  تطبيق
                </CommandButton>
              </div>
            </div>

            <div className="eci-surface p-5 rounded-lg border border-slate-800/90 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-100 pb-2 border-b border-slate-800/80">
                  ملخص العرض والعمولة ونقاط التجارة
                </h3>
                <div className="divide-y divide-slate-800/75">
                  <CommandMetricRow
                    label="إجمالي قيمة البيع الفعلية"
                    value={`${formatDecimal(publishMetrics.grossGems)} جوهرة`}
                  />
                  <CommandMetricRow
                    label="القيمة المؤهلة للنقاط (الأقل من الفعلي أو المرجعي)"
                    value={`${formatDecimal(publishMetrics.eligibleGrossGems)} جوهرة`}
                    valueTone="royal"
                  />
                  <CommandMetricRow
                    label={`عمولة المنصة (${state.adminConfig.marketFeePct}%)`}
                    value={`${formatDecimal(publishMetrics.commissionGems)} جوهرة`}
                    valueTone="gold"
                  />
                  <CommandMetricRow
                    label="صافي العائد (جواهر سوق)"
                    value={`${formatDecimal(publishMetrics.netSellerGems)} جوهرة`}
                    valueTone="economy"
                  />
                  <CommandMetricRow
                    label={
                      pubResource === 'crude_oil' || pubResource === 'natural_gas'
                        ? 'نقاط التجارة (النفط والغاز خارج دفتر نقاط التجارة)'
                        : `نقاط التجارة المتوقعة (${state.adminConfig.tradePointsPer100NetGems} / 100 صافي مرجعي)`
                    }
                    value={`+${formatDecimal(publishMetrics.tradePointsEarned)} نقطة`}
                    valueTone="economy"
                  />
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                  العروض النشطة: {activePlayerOffers.length} / {quota.maxActiveOffers} · متبقي من الحصة الشهرية: {formatNumber(quota.remainingUnits)} وحدة.
                </p>
              </div>

              <CommandButton
                variant={
                  !unlocked ||
                  isFrozen ||
                  !bounds.enabled ||
                  activePlayerOffers.length >= quota.maxActiveOffers ||
                  pubQty > sellableSelected ||
                  pubQty > quota.remainingUnits
                    ? 'disabled'
                    : 'economy'
                }
                disabled={
                  !unlocked ||
                  isFrozen ||
                  !bounds.enabled ||
                  activePlayerOffers.length >= quota.maxActiveOffers ||
                  pubQty > sellableSelected ||
                  pubQty > quota.remainingUnits
                }
                size="md"
                fullWidth
                icon={PlusCircle}
                onClick={() => {
                  onPublishOffer(pubResource, pubQty, pubPrice);
                  setTab('exchange');
                }}
              >
                {!bounds.enabled
                  ? 'تم إيقاف تداول هذا المنتج إداريًا'
                  : unlocked
                    ? 'نشر عرض البيع الآن'
                    : `يفتح عند المبنى الرئيسي 10 (حاليًا ${mainLv})`}
              </CommandButton>
            </div>
          </div>
        )}

        {/* TAB 3: Searchable Trade Ledger (السجل التجاري) */}
        {tab === 'ledger' && (
          <div className="eci-surface rounded-lg border border-slate-800/90 overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-800/85 flex flex-wrap items-center justify-between gap-3 bg-[#081224]">
              <h3 className="text-sm font-bold text-slate-100">السجل التجاري الموثق</h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  placeholder="بحث بالمورد أو التاجر..."
                  className="w-full min-h-[38px] pr-9 pl-3 py-1.5 rounded-md bg-[#050B16] border border-slate-700 text-slate-100"
                />
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                لا توجد عمليات مسجلة مطابقة للبحث في السجل التجاري حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right min-w-[640px]">
                  <thead className="bg-[#070E1C] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">العملية</th>
                      <th className="py-2.5 px-3">السلعة والكمية</th>
                      <th className="py-2.5 px-3">السعر (/1,000)</th>
                      <th className="py-2.5 px-3">العمولة / الصافي</th>
                      <th className="py-2.5 px-3">الأطراف</th>
                      <th className="py-2.5 px-3">التوقيت (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredLedger.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-bold text-amber-300">
                          {row.note}
                        </td>
                        <td className="py-2.5 px-3 font-num text-slate-100">
                          {formatNumber(row.quantity)} {MARKET_RESOURCES_META[row.resource]?.name}
                        </td>
                        <td className="py-2.5 px-3 font-num text-sky-300">
                          {row.unitPriceGems} ج
                        </td>
                        <td className="py-2.5 px-3 font-num text-emerald-300">
                          {row.grossGems > 0
                            ? `عمولة ${row.commissionGems} · صافي ${row.netGems}${
                                row.tradePointsEarned ? ` · +${row.tradePointsEarned} نقطة` : ''
                              }`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <span>{row.sellerName}</span>
                            <ArrowLeft className="w-3 h-3 text-slate-500" />
                            <span>{row.buyerName}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-num text-[11px] text-slate-400">
                          {formatKsaDateTime(row.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  5. AlliancesView (10-Member Cap, Free First Creation, 30d Cooldown §61)   */
/* -------------------------------------------------------------------------- */

const REGIONAL_ALLIANCES = [
  {
    id: 'al-1',
    tag: 'SHLD',
    name: 'ائتلاف درع الشمال',
    leader: 'الأمير سيف',
    members: '8 / 10',
    power: 42850,
    perk: '+8% كفاءة الشحن البحري وحماية الممرات',
    minMainLv: 10,
  },
  {
    id: 'al-2',
    tag: 'IRON',
    name: 'اتحاد التعدين والصناعة',
    leader: 'القائدة نورة',
    members: '7 / 10',
    power: 38120,
    perk: '+6% توريد الخامات وتأمين القوافل البرية',
    minMainLv: 10,
  },
  {
    id: 'al-3',
    tag: 'GULF',
    name: 'تحالف موانئ الخليج للطاقة',
    leader: 'المهندس راشد',
    members: '9 / 10',
    power: 51900,
    perk: '+10% تنسيق آبار النفط والغاز البحرية',
    minMainLv: 10,
  },
];

const COUNCIL_PROPOSALS = [
  {
    id: 'prop-1',
    title: 'تنسيق خطوط الإمداد والدفاع المشترك بين المدن المتحالفة',
    endsIn: '18 ساعة متبقية',
    yesPct: 78,
    noPct: 22,
  },
  {
    id: 'prop-2',
    title: 'توحيد دوريات الاستطلاع حول المواقع الاستراتيجية',
    endsIn: '6 ساعات متبقية',
    yesPct: 64,
    noPct: 36,
  },
];

export interface CoopQuestsViewData {
  serverId: string;
  serverName: string;
  serverPlayersCount: number;
  eligibleForCoop: boolean;
  mainLevel: number;
  allianceCenterLevel: number;
  quests: CoopQuestLiveStatus[];
}

export interface AlliancesViewProps {
  state: GameState;
  now?: number;
  initialTab?: 'directory' | 'coop_quests' | 'council' | 'treasury';
  coopQuestsData?: CoopQuestsViewData | null;
  coopLoading?: boolean;
  claimingCoopQuestId?: string | null;
  onRefreshCoopQuests?: () => void;
  onClaimCoopQuest?: (questId: string) => void;
  onCreateAlliance?: (name: string, tag: string) => void;
  onLeaveAlliance?: () => void;
}

export const AlliancesView: React.FC<AlliancesViewProps> = ({
  state,
  now = Date.now(),
  initialTab = 'directory',
  coopQuestsData,
  coopLoading = false,
  claimingCoopQuestId = null,
  onRefreshCoopQuests,
  onClaimCoopQuest,
  onCreateAlliance,
  onLeaveAlliance,
}) => {
  const [tab, setTab] = useState<'directory' | 'coop_quests' | 'council' | 'treasury'>(
    initialTab
  );
  const [votedProposals, setVotedProposals] = useState<Record<string, 'yes' | 'no'>>({});
  const [allianceName, setAllianceName] = useState('');
  const [allianceTag, setAllianceTag] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const mainLv = getMainBuildingLevel(state);
  const acLv = getAllianceCenterLevel(state);
  const cityPts = getCityPoints(state);
  const embassySlots =
    ALLIANCE_CENTER_UPGRADE_TABLE.find((r) => r.level === acLv)?.embassySlots ?? 0;
  const centerReady = mainLv >= 10 && acLv >= 1;

  const currentAlliance = state.allianceMeta.currentAlliance;
  const cooldownMs = 30 * 24 * 60 * 60 * 1000;
  const cooldownRemainingMs = state.allianceMeta.lastCreatedAllianceAt
    ? Math.max(0, cooldownMs - (now - state.allianceMeta.lastCreatedAllianceAt))
    : 0;

  const fallbackCoopList: CoopQuestLiveStatus[] = useMemo(
    () =>
      COOP_QUESTS_CATALOG.map((q) => ({
        quest: q,
        currentValue: 0,
        targetValue: q.targetValue,
        progressPct: 0,
        completed: false,
        claimed: Boolean(state.coopQuestClaims?.[q.id]),
        canClaim: false,
        contributorsCount: 0,
      })),
    [state.coopQuestClaims]
  );
  const coopQuestsList = coopQuestsData?.quests ?? fallbackCoopList;

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-5 pb-6">
        <PanelHeader
          icon={Users}
          title="التحالفات والمهام المشتركة"
          subtitle="يُفتح مركز التحالف عند المبنى الرئيسي مستوى 10 — حد التحالف 10 لاعبين مع مهام جماعية مشتركة على مستوى السيرفر."
          rightSlot={
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              {[
                { id: 'directory', label: 'دليل وتأسيس التحالف', icon: Users },
                { id: 'coop_quests', label: 'المهام المشتركة', icon: ClipboardCheck },
                { id: 'council', label: 'التصويت والتنسيق', icon: Vote },
                { id: 'treasury', label: 'الدفاع والوفود', icon: Landmark },
              ].map((t) => (
                <CommandButton
                  key={t.id}
                  size="sm"
                  variant={tab === t.id ? 'primary' : 'secondary'}
                  selected={tab === t.id}
                  icon={t.icon}
                  onClick={() => setTab(t.id as typeof tab)}
                >
                  {t.label}
                </CommandButton>
              ))}
            </div>
          }
        />

        {/* Status & Unlock Prerequisites Banner */}
        <section
          className={`eci-surface p-4 rounded-lg border flex flex-wrap items-center justify-between gap-3.5 text-xs ${
            centerReady
              ? 'border-sky-500/40 border-r-[3px] border-r-sky-400 text-sky-100'
              : 'border-amber-500/40 border-r-[3px] border-r-amber-400 text-amber-100'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#081224] border border-slate-800 flex items-center justify-center shrink-0">
              {centerReady ? (
                <Landmark className="w-5 h-5 text-sky-300" />
              ) : (
                <Lock className="w-5 h-5 text-amber-300" />
              )}
            </div>
            <div className="space-y-0.5">
              <div className="font-bold text-sm">
                {centerReady
                  ? `مركز التحالف نشط (مستوى ${acLv}) — متاح ${embassySlots} مكاتب بعثات للدعم والمهام المشتركة`
                  : `تُفتح التحالفات والمهام المشتركة عند المبنى الرئيسي 10 وبناء مركز التحالف (الحالي: ${mainLv} · المركز: ${acLv})`}
              </div>
              <p className="text-slate-300/90 leading-relaxed">
                الحد الأقصى لأعضاء التحالف الواحد هو 10 لاعبين. التأسيس الأول مجاني بالكامل مع فاصل 30 يومًا بين كل تأسيس وآخر.
              </p>
            </div>
          </div>

          <div className="font-num text-right shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
            <div className="text-[10px] text-slate-400">نقاط مدينتك</div>
            <div className="font-bold text-amber-300">{formatNumber(cityPts)} نقطة</div>
          </div>
        </section>

        {/* Active Player Alliance Strip */}
        {currentAlliance && (
          <div className="eci-surface-elevated p-4 rounded-lg border border-emerald-500/45 border-r-[3px] border-r-emerald-400 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CommandStatusTag tone="economy">
                  <span className="font-num">[{currentAlliance.tag}]</span>
                </CommandStatusTag>
                <h3 className="text-base font-bold text-slate-100">
                  {currentAlliance.name}
                </h3>
                <span className="text-[11px] font-num text-sky-300">
                  ({currentAlliance.memberCount} / {currentAlliance.maxMembers} أعضاء)
                </span>
              </div>
              <div className="text-slate-300">
                القائد: <strong className="text-amber-300">{currentAlliance.leaderName}</strong> · تأسس في {formatKsaDateTime(currentAlliance.createdAt)}
              </div>
            </div>
            {onLeaveAlliance && (
              <CommandButton
                variant="danger"
                size="sm"
                onClick={onLeaveAlliance}
              >
                مغادرة التحالف
              </CommandButton>
            )}
          </div>
        )}

        {/* TAB 1: Directory & Create Alliance */}
        {tab === 'directory' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 eci-surface rounded-lg border border-slate-800/90 divide-y divide-slate-800/80 overflow-hidden">
              {REGIONAL_ALLIANCES.map((al) => {
                const canJoin = centerReady && mainLv >= al.minMainLv && !currentAlliance;
                return (
                  <div
                    key={al.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:bg-slate-900/30"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <CommandStatusTag tone="royal">
                          <span className="font-num">[{al.tag}]</span>
                        </CommandStatusTag>
                        <h3 className="text-sm sm:text-base font-bold text-slate-100">
                          {al.name}
                        </h3>
                      </div>
                      <div className="text-xs text-slate-300/85 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>القائد: {al.leader}</span>
                        <span>·</span>
                        <span className="font-num">الأعضاء: {al.members}</span>
                        <span>·</span>
                        <span className="font-num text-amber-300">
                          القوة: {formatNumber(al.power)}
                        </span>
                      </div>
                      <div className="text-xs text-emerald-300 font-medium">{al.perk}</div>
                    </div>

                    <CommandButton
                      variant={canJoin ? 'primary' : 'disabled'}
                      disabled={!canJoin}
                      size="sm"
                    >
                      {currentAlliance
                        ? 'منضم لتحالف حاليًا'
                        : !centerReady
                          ? 'يتطلب مركز التحالف'
                          : mainLv < al.minMainLv
                            ? `يتطلب المبنى الرئيسي ${al.minMainLv}`
                            : 'إرسال طلب انضمام'}
                    </CommandButton>
                  </div>
                );
              })}
            </div>

            <div className="eci-surface p-5 rounded-lg border border-slate-800/90 space-y-3.5 text-xs h-fit">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                  <Users className="w-4 h-4" />
                  <span>تأسيس تحالف جديد</span>
                </div>
                <CommandStatusTag tone="economy">مجاني (10 أعضاء)</CommandStatusTag>
              </div>
              <p className="text-slate-300/85 leading-relaxed">
                أنشئ تحالفك الخاص مجانًا وادعُ حتى 9 قادة آخرين لتنسيق الدفاع والمشروعات المشتركة.
              </p>
              {cooldownRemainingMs > 0 && (
                <div className="p-2.5 rounded-md bg-amber-950/35 border border-amber-500/40 text-[11px] text-amber-200 font-num">
                  مهلة التأسيس التالي: متبقي{' '}
                  {Math.ceil(cooldownRemainingMs / (24 * 60 * 60 * 1000))} يومًا من أصل 30 يومًا.
                </div>
              )}
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={allianceName}
                  onChange={(e) => setAllianceName(e.target.value)}
                  placeholder="اسم التحالف (3 أحرف على الأقل)"
                  className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700 text-slate-100"
                />
                <input
                  type="text"
                  maxLength={4}
                  value={allianceTag}
                  onChange={(e) => setAllianceTag(e.target.value.toUpperCase())}
                  placeholder="اختصار التحالف (مثل ENGN)"
                  className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700 font-num text-slate-100"
                />
                <CommandButton
                  variant={
                    centerReady && !currentAlliance && cooldownRemainingMs <= 0
                      ? 'economy'
                      : 'disabled'
                  }
                  disabled={
                    !centerReady ||
                    Boolean(currentAlliance) ||
                    cooldownRemainingMs > 0 ||
                    !onCreateAlliance
                  }
                  size="md"
                  fullWidth
                  onClick={() => {
                    if (onCreateAlliance) {
                      onCreateAlliance(allianceName, allianceTag);
                    }
                  }}
                >
                  {currentAlliance
                    ? 'غادر تحالفك الحالي أولًا'
                    : cooldownRemainingMs > 0
                      ? 'ضمن فترة الـ 30 يومًا'
                      : centerReady
                        ? 'إنشاء التحالف مجانًا'
                        : 'ابنِ مركز التحالف أولًا (رئيسي 10)'}
                </CommandButton>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Server-Wide Cooperative Shared Quests */}
        {tab === 'coop_quests' && (
          <div className="space-y-4">
            <div className="eci-surface p-4 rounded-lg border border-sky-500/40 border-r-[3px] border-r-sky-400 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-sm text-sky-200 flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-amber-300" />
                  <span>
                    المهام التعاونية المشتركة — {coopQuestsData?.serverName ?? 'السيرفر الحالي'}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  يُحتسب التقدم من مجموع إنجازات جميع لاعبي السيرفر ({formatNumber(coopQuestsData?.serverPlayersCount ?? 1)} قائد). عند اكتمال أي هدف جماعي يحصل كل لاعب بنى مركز التحالف (المبنى الرئيسي 10+) على الجائزة كاملة.
                </p>
              </div>
              {onRefreshCoopQuests && (
                <CommandButton
                  variant="secondary"
                  size="sm"
                  disabled={coopLoading}
                  loading={coopLoading}
                  icon={RefreshCw}
                  onClick={onRefreshCoopQuests}
                >
                  {coopLoading ? 'جاري التحديث...' : 'تحديث التقدم'}
                </CommandButton>
              )}
            </div>

            {!centerReady && (
              <div className="p-3.5 rounded-lg bg-amber-950/35 border border-amber-500/45 border-r-[3px] border-r-amber-400 text-amber-100 text-xs flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  أنت تساهم بتطوير مدينتك تلقائيًا في المهام المشتركة، ولكن استلام المكافآت يُفتح بعد ترقية المبنى الرئيسي إلى المستوى 10 وبناء «مركز التحالف».
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {coopQuestsList.map((item) => {
                const { quest } = item;
                const isClaimingThis = claimingCoopQuestId === quest.id;
                return (
                  <div
                    key={quest.id}
                    className={`eci-surface p-5 rounded-lg border flex flex-col justify-between gap-4 text-xs transition-colors ${
                      item.canClaim
                        ? 'border-amber-400/70 border-r-[3px] border-r-amber-400'
                        : item.claimed
                          ? 'border-emerald-500/45 border-r-[3px] border-r-emerald-400'
                          : 'border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-slate-100">
                          {quest.title}
                        </h3>
                        <CommandStatusTag tone="royal">
                          <span className="font-num">المساهمون: {item.contributorsCount}</span>
                        </CommandStatusTag>
                      </div>

                      <p className="text-slate-300 leading-relaxed">{quest.description}</p>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between font-num text-[11px]">
                          <span className="text-slate-400">
                            التقدم الجماعي ({quest.unitLabel})
                          </span>
                          <span
                            className={`font-bold ${
                              item.completed ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {formatNumber(item.currentValue)} / {formatNumber(item.targetValue)} ({item.progressPct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                          <div
                            className={`h-full transition-all duration-300 ${
                              item.completed ? 'bg-emerald-500' : 'bg-amber-400'
                            }`}
                            style={{ width: `${Math.min(100, item.progressPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-num pt-1">
                        <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                          <Wheat className="w-3.5 h-3.5" />+{formatNumber(quest.rewards.wheat)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <Trees className="w-3.5 h-3.5" />+{formatNumber(quest.rewards.wood)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                          <Pickaxe className="w-3.5 h-3.5" />+{formatNumber(quest.rewards.iron)}
                        </span>
                        <span className="text-slate-300">
                          +{quest.rewards.achievementPoints} نقطة إنجاز
                        </span>
                        {quest.rewards.speedUp && (
                          <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                            <Zap className="w-3.5 h-3.5 text-amber-400" />
                            {SPEEDUP_CARDS_META[quest.rewards.speedUp.tier].name} (×{quest.rewards.speedUp.count})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-1">
                      {item.claimed ? (
                        <CommandStatusTag tone="economy" icon={CheckCircle2}>
                          تم استلام مكافأة السيرفر
                        </CommandStatusTag>
                      ) : item.canClaim && onClaimCoopQuest ? (
                        <CommandButton
                          variant="economy"
                          size="md"
                          fullWidth
                          loading={isClaimingThis}
                          disabled={isClaimingThis}
                          icon={Check}
                          onClick={() => onClaimCoopQuest(quest.id)}
                        >
                          {isClaimingThis ? 'جاري الصرف...' : 'استلام المكافأة المشتركة'}
                        </CommandButton>
                      ) : item.completed && !centerReady ? (
                        <div className="w-full min-h-[38px] px-3 py-2 rounded-md eci-surface-inset border border-slate-700 text-amber-200 font-bold flex items-center justify-center gap-1.5">
                          <Lock className="w-4 h-4 text-amber-300" />
                          <span>مكتمل — يتطلب رئيسي 10 ومركز التحالف للاستلام</span>
                        </div>
                      ) : (
                        <div className="w-full min-h-[38px] px-3 py-2 rounded-md eci-surface-inset border border-slate-800 text-slate-400 font-bold flex items-center justify-center">
                          قيد الإنجاز الجماعي في السيرفر
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Diplomatic Council & Coalition Voting */}
        {tab === 'council' && (
          <div className="eci-surface rounded-lg border border-slate-800/90 divide-y divide-slate-800/80 overflow-hidden">
            {COUNCIL_PROPOSALS.map((prop) => {
              const vote = votedProposals[prop.id];
              return (
                <div key={prop.id} className="p-5 space-y-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                      <Vote className="w-4 h-4 text-sky-300 shrink-0" />
                      <span>{prop.title}</span>
                    </div>
                    <CommandStatusTag tone="gold">
                      <span className="font-num">{prop.endsIn}</span>
                    </CommandStatusTag>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-900/90 overflow-hidden flex">
                    <div className="h-full bg-emerald-500" style={{ width: `${prop.yesPct}%` }} />
                    <div className="h-full bg-rose-500" style={{ width: `${prop.noPct}%` }} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="font-num text-slate-300">
                      موافق: <span className="text-emerald-300 font-bold">{prop.yesPct}%</span> · معارض:{' '}
                      <span className="text-rose-300 font-bold">{prop.noPct}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CommandButton
                        variant={centerReady ? 'economy' : 'disabled'}
                        disabled={!centerReady}
                        selected={vote === 'yes'}
                        size="sm"
                        icon={Check}
                        onClick={() =>
                          setVotedProposals((p) => ({ ...p, [prop.id]: 'yes' }))
                        }
                      >
                        موافق
                      </CommandButton>
                      <CommandButton
                        variant={centerReady ? 'danger' : 'disabled'}
                        disabled={!centerReady}
                        selected={vote === 'no'}
                        size="sm"
                        icon={X}
                        onClick={() =>
                          setVotedProposals((p) => ({ ...p, [prop.id]: 'no' }))
                        }
                      >
                        معارض
                      </CommandButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: Shared Defense Reinforcements & Coordination */}
        {tab === 'treasury' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="eci-surface p-5 rounded-lg border border-slate-800/90">
              <CommandGroup
                title="دعم الحلفاء وحماية المدينة"
                icon={Shield}
                rightSlot={
                  <CommandStatusTag tone="gold">
                    <span className="font-num">{embassySlots} بعثات</span>
                  </CommandStatusTag>
                }
              >
                <div className="space-y-3">
                  <p className="text-slate-300 leading-relaxed">
                    يستقبل مركز التحالف قوات المساعدة من أعضاء التحالف (حد أقصى 10 أعضاء) لحماية المدينة وقت الخطر.
                  </p>
                  <div className="divide-y divide-slate-800/75">
                    <CommandMetricRow label="مستوى مركز التحالف" value={`${acLv} / 5`} />
                    <CommandMetricRow
                      label="سعة البعثات المتاحة"
                      value={`${embassySlots} وفود`}
                      valueTone="royal"
                    />
                  </div>
                </div>
              </CommandGroup>
            </div>

            <div className="eci-surface p-5 rounded-lg border border-slate-800/90">
              <CommandGroup
                title="ضوابط العضوية والتأسيس"
                icon={Landmark}
                rightSlot={<CommandStatusTag tone="economy">مفعّل</CommandStatusTag>}
              >
                <ul className="space-y-2 text-slate-300 leading-relaxed">
                  <li>
                    · الحد الأقصى لأعضاء التحالف: <strong className="font-num text-amber-300">10</strong> لاعبين.
                  </li>
                  <li>
                    · تأسيس أول تحالف: <strong className="text-emerald-300">مجاني بالكامل</strong>.
                  </li>
                  <li>
                    · مهلة التبريد بين كل إنشاء تحالف جديد: <strong className="font-num text-sky-300">30 يومًا</strong>.
                  </li>
                </ul>
              </CommandGroup>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
