import React, { useEffect, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  FlaskConical,
  Hammer,
  Layers,
  LogOut,
  MessageSquare,
  Pickaxe,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Trees,
  Volume2,
  VolumeX,
  Warehouse,
  Wheat,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { LegalPoliciesModal } from './LegalPoliciesModal';
import {
  CommandButton,
  CommandDivider,
  CommandGroup,
  CommandMetricRow,
  CommandOpRow,
  CommandSectionBar,
  CommandStatusTag,
  CommandTabRail,
  CommandTagTone,
  CommandTelemetryStrip,
} from './PanelPrimitives';
import {
  BUILDINGS_META,
  RESEARCH_TREE,
  SMART_BOT_PLANS,
  SPEEDUP_CARDS_META,
  formatDuration,
  formatDurationArabic,
  formatNumber,
  resolveApiBaseUrl,
  resolveGameGraphicUrl,
  BotConfig,
  GameState,
  NavSection,
  ResourceBundle,
  SmartBotPlanId,
  SpeedUpTierId,
} from '@enginora/shared';
import {
  ADVISOR_QUICK_CATEGORIES,
  AdvisorActionLink,
  AdvisorQaResponse,
  FREE_ADVISOR_PORTRAIT,
  SMART_ADVISOR_PORTRAIT,
  StrategicPlanStep,
  answerPlayerQuestion,
  buildSmartStrategicPlan,
} from '../engine/advisorEngine';

export type AdvisorModalTab = 'qa' | 'strategy' | 'delegation' | 'tiers';

interface ChatMessage {
  id: string;
  sender: 'player' | 'advisor';
  text?: string;
  qa?: AdvisorQaResponse;
}

const InlineStepCost: React.FC<{
  cost: ResourceBundle;
  currentResources: ResourceBundle;
}> = ({ cost, currentResources }) => {
  const hasWheat = currentResources.wheat >= cost.wheat;
  const hasWood = currentResources.wood >= cost.wood;
  const hasIron = currentResources.iron >= cost.iron;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-num pt-0.5">
      <span
        className={`inline-flex items-center gap-1 ${
          hasWheat ? 'text-amber-300' : 'text-rose-400'
        }`}
      >
        <Wheat className="w-3 h-3 shrink-0" />
        <span>{formatNumber(cost.wheat)}</span>
      </span>
      <span
        className={`inline-flex items-center gap-1 ${
          hasWood ? 'text-emerald-300' : 'text-rose-400'
        }`}
      >
        <Trees className="w-3 h-3 shrink-0" />
        <span>{formatNumber(cost.wood)}</span>
      </span>
      <span
        className={`inline-flex items-center gap-1 ${
          hasIron ? 'text-sky-300' : 'text-rose-400'
        }`}
      >
        <Pickaxe className="w-3 h-3 shrink-0" />
        <span>{formatNumber(cost.iron)}</span>
      </span>
    </div>
  );
};

function computeResourceReadinessPct(
  cost: ResourceBundle | undefined,
  res: ResourceBundle
): number | undefined {
  if (!cost) return undefined;
  const ratios: number[] = [];
  if (cost.wheat > 0) ratios.push(Math.min(1, res.wheat / cost.wheat));
  if (cost.wood > 0) ratios.push(Math.min(1, res.wood / cost.wood));
  if (cost.iron > 0) ratios.push(Math.min(1, res.iron / cost.iron));
  if (ratios.length === 0) return 100;
  return Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);
}

export const BotModal: React.FC<{
  state: GameState;
  now: number;
  initialTab?: AdvisorModalTab;
  onClose: () => void;
  onToggleSmartBot: () => void;
  onUpdateBotConfig: (patch: Partial<BotConfig>) => void;
  onRunBotPlanStep: () => void;
  onRunSmartCycle: () => void;
  onExecuteStep: (step: StrategicPlanStep) => void;
  onRunBotResourceRaid: () => void;
  onNavigateAndFocus: (section: NavSection, plotId?: string) => void;
  onOpenStore?: () => void;
}> = ({
  state,
  now,
  initialTab = 'qa',
  onClose,
  onToggleSmartBot,
  onUpdateBotConfig,
  onRunBotPlanStep,
  onRunSmartCycle,
  onExecuteStep,
  onRunBotResourceRaid,
  onNavigateAndFocus,
  onOpenStore,
}) => {
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [tab, setTab] = useState<AdvisorModalTab>(initialTab);
  const [selectedQaCategory, setSelectedQaCategory] = useState(
    ADVISOR_QUICK_CATEGORIES[0].id
  );
  const [questionInput, setQuestionInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'init-greeting',
      sender: 'advisor',
      qa: answerPlayerQuestion('ملخص', state),
    },
  ]);

  const apiBase = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
  const hasPaidHakim = Boolean(
    state.hakimSubscription?.active &&
      typeof state.hakimSubscription?.expiresAt === 'number' &&
      state.hakimSubscription.expiresAt > now
  );
  const isSmart = hasPaidHakim && state.smartBotActive;

  const freePortraitUrl = resolveGameGraphicUrl(
    'free_advisor_portrait',
    FREE_ADVISOR_PORTRAIT,
    state.adminConfig,
    apiBase
  );
  const smartPortraitUrl = resolveGameGraphicUrl(
    'smart_advisor_portrait',
    SMART_ADVISOR_PORTRAIT,
    state.adminConfig,
    apiBase
  );
  const portraitSrc = isSmart ? smartPortraitUrl : freePortraitUrl;

  useEffect(() => {
    setPortraitFailed(false);
  }, [portraitSrc]);

  const speakerName = isSmart
    ? 'كبير المستشارين الاستراتيجيين: حكيم'
    : 'المستشار الميداني: طارق';

  const analysis = buildSmartStrategicPlan(state, now);
  const activePlan =
    SMART_BOT_PLANS[state.botConfig.planId] ?? SMART_BOT_PLANS.balanced_economy;

  const readySteps = analysis.steps.filter((s) => s.status === 'ready');
  const pendingSteps = analysis.steps.filter((s) => s.status !== 'ready');
  const activeQueueCount = state.buildQueue.length + state.researchQueue.length;
  const completedMilestonesCount = analysis.milestones.filter((m) => m.completed).length;
  const milestoneCompletionPct =
    analysis.milestones.length > 0
      ? Math.round((completedMilestonesCount / analysis.milestones.length) * 100)
      : 0;

  const handleOpenStoreOrNavigate = () => {
    if (onOpenStore) {
      onOpenStore();
    } else {
      onNavigateAndFocus('store');
      onClose();
    }
  };

  const handleAskQuestion = (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    const response = answerPlayerQuestion(trimmed, state);
    const stamp = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${stamp}`, sender: 'player', text: trimmed },
      { id: `a-${stamp + 1}`, sender: 'advisor', qa: response },
    ]);
    setQuestionInput('');
  };

  const handleActionLink = (action?: AdvisorActionLink) => {
    if (!action) return;
    if (action.runStep) {
      onRunBotPlanStep();
      return;
    }
    if (action.openModalTab) {
      setTab(action.openModalTab);
      return;
    }
    if (action.section) {
      onNavigateAndFocus(action.section, action.plotId);
      onClose();
    }
  };

  const stepCategoryMeta = (
    cat: StrategicPlanStep['category']
  ): { label: string; icon: React.ComponentType<{ className?: string }>; tone: CommandTagTone } => {
    switch (cat) {
      case 'hq':
        return { label: 'المقر الرئيسي', icon: Compass, tone: 'gold' };
      case 'research':
        return { label: 'أبحاث', icon: FlaskConical, tone: 'royal' };
      case 'maritime':
        return { label: 'عمليات بحرية', icon: Anchor, tone: 'royal' };
      case 'military':
      case 'raid':
        return { label: 'عمليات عسكرية', icon: Swords, tone: 'danger' };
      default:
        return { label: 'تشييد وبناء', icon: Hammer, tone: 'economy' };
    }
  };

  const activeCategoryObj =
    ADVISOR_QUICK_CATEGORIES.find((c) => c.id === selectedQaCategory) ??
    ADVISOR_QUICK_CATEGORIES[0];

  const navalVesselsTotal = state.maritime.cargoShips + state.maritime.surveyVessels;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#02060E]/82 flex items-stretch sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="غرفة عمليات المستشار الاستراتيجي"
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-5xl eci-console-frame border-0 sm:border sm:rounded-[4px] flex flex-col overflow-hidden"
      >
        {/* Top Command Header Bar */}
        <header className="eci-console-bar px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!portraitFailed ? (
              <img
                src={portraitSrc}
                alt={speakerName}
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[3px] object-cover shrink-0 border ${
                  isSmart ? 'border-[#D4A338]/75' : 'border-blue-500/70'
                }`}
              />
            ) : (
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-[3px] bg-[#0B172C] border border-[#D4A338]/55 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-[#D4A338]" />
              </div>
            )}

            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                  {speakerName}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                <span className={`font-bold ${isSmart ? 'text-amber-300' : 'text-sky-300'}`}>
                  {isSmart ? 'الوضع الذكي (4 بناء · 2 بحث)' : 'الوضع المجاني (2 بناء · 1 بحث)'}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="truncate">{analysis.currentPhaseLabel}</span>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-slate-300 truncate">
                  الخطة: {activePlan.name}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center rounded-[3px] border border-slate-800 bg-[#0B162B] hover:bg-[#132340] text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Connected Operational Tab Rail */}
        <CommandTabRail<AdvisorModalTab>
          accent={isSmart ? 'gold' : 'royal'}
          activeId={tab}
          onChange={setTab}
          className="shrink-0"
          items={[
            {
              id: 'strategy',
              label: 'العمليات والخطط',
              icon: Compass,
              badge: readySteps.length > 0 ? readySteps.length : undefined,
            },
            {
              id: 'qa',
              label: 'الاستشارات والقواعد',
              icon: MessageSquare,
            },
            {
              id: 'delegation',
              label: 'تفويض القطاعات',
              icon: Wrench,
            },
            {
              id: 'tiers',
              label: 'مقارنة الصلاحيات',
              icon: Sparkles,
            },
          ]}
        />

        {/* TAB 1: Strategy & Operations Console */}
        {tab === 'strategy' && (
          <div className="flex-1 min-h-0 overflow-y-auto text-xs bg-[#060D1A]">
            {/* Horizontal Operational Telemetry Strip */}
            <CommandTelemetryStrip
              items={[
                {
                  id: 'build-slots',
                  label: 'خانات البناء',
                  icon: Hammer,
                  value: `${analysis.buildSlotsUsed}/${analysis.buildSlotsMax}`,
                  tone: 'gold',
                  progressPct:
                    analysis.buildSlotsMax > 0
                      ? (analysis.buildSlotsUsed / analysis.buildSlotsMax) * 100
                      : 0,
                },
                {
                  id: 'research-slots',
                  label: 'خانات الأبحاث',
                  icon: FlaskConical,
                  value: `${analysis.researchSlotsUsed}/${analysis.researchSlotsMax}`,
                  tone: 'royal',
                  progressPct:
                    analysis.researchSlotsMax > 0
                      ? (analysis.researchSlotsUsed / analysis.researchSlotsMax) * 100
                      : 0,
                },
                {
                  id: 'warehouse-fill',
                  label: 'امتلاء المخزن',
                  icon: Warehouse,
                  value: `${analysis.warehouseFillPct}%`,
                  unit:
                    analysis.exposedExcessTotal > 0
                      ? `(${formatNumber(analysis.exposedExcessTotal)} فائض)`
                      : undefined,
                  tone: analysis.warehouseFillPct >= 85 ? 'danger' : 'economy',
                  progressPct: analysis.warehouseFillPct,
                },
                {
                  id: 'maritime-fleet',
                  label: 'الأسطول البحري',
                  icon: Anchor,
                  value: navalVesselsTotal,
                  unit: 'سفن',
                  tone: navalVesselsTotal > 0 ? 'royal' : 'neutral',
                },
              ]}
            />

            {/* Critical-Path Directive Strip (Flush — No Cards-in-Cards) */}
            <section className="bg-[#091428] border-b border-slate-800/90 px-3.5 sm:px-5 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Compass className="w-4 h-4 text-[#D4A338] shrink-0" />
                  <h4 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                    تشخيص المسار الحرج — {activePlan.name}
                  </h4>
                </div>
                <CommandButton
                  variant="economy"
                  size="xs"
                  icon={Play}
                  onClick={onRunSmartCycle}
                >
                  {isSmart ? 'تنفيذ حزمة الخطة الذكية' : 'تنفيذ الخطوة المثلى الآن'}
                </CommandButton>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {analysis.bottleneckSummary}
              </p>
              {state.botConfig.lastActionSummary && (
                <div className="flex items-center gap-2 pt-1.5 border-t border-slate-800/70 text-[11px] text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>آخر تنفيذ مسجّل: {state.botConfig.lastActionSummary}</span>
                </div>
              )}
            </section>

            {/* Section A: Running Live Operations (Build & Research Queues) */}
            {activeQueueCount > 0 && (
              <section>
                <CommandSectionBar
                  icon={Clock}
                  title="المهام الجارية حاليًا"
                  meta={`${activeQueueCount} قيد التنفيذ`}
                />
                <div className="divide-y divide-slate-800/75 border-b border-slate-800/90">
                  {state.buildQueue.map((item, idx) => {
                    const totalMs = Math.max(1000, item.endsAt - item.startedAt);
                    const elapsedMs = Math.max(0, now - item.startedAt);
                    const pct = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
                    const remainSec = Math.max(0, Math.ceil((item.endsAt - now) / 1000));
                    const bName = BUILDINGS_META[item.buildingType]?.name ?? item.buildingType;

                    return (
                      <CommandOpRow
                        key={item.id}
                        index={idx + 1}
                        icon={Hammer}
                        iconTone="gold"
                        categoryLabel="بناء جاري"
                        title={`${bName} (${item.fromLevel} ← ${item.toLevel})`}
                        subtitle={`القطاع ${item.plotId} · نسبة الإنجاز ${pct}%`}
                        progressPct={pct}
                        progressTone="gold"
                        actionSlot={
                          <span className="font-num text-[11px] font-bold text-amber-300 inline-flex items-center gap-1.5 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>{formatDurationArabic(remainSec)}</span>
                          </span>
                        }
                      />
                    );
                  })}
                  {state.researchQueue.map((item, idx) => {
                    const totalMs = Math.max(1000, item.endsAt - item.startedAt);
                    const elapsedMs = Math.max(0, now - item.startedAt);
                    const pct = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
                    const remainSec = Math.max(0, Math.ceil((item.endsAt - now) / 1000));
                    const techName =
                      RESEARCH_TREE.find((t) => t.id === item.techId)?.name ?? item.techId;

                    return (
                      <CommandOpRow
                        key={item.id}
                        index={state.buildQueue.length + idx + 1}
                        icon={FlaskConical}
                        iconTone="royal"
                        categoryLabel="بحث جاري"
                        title={`${techName} (المستوى ${item.toLevel})`}
                        subtitle={`مركز الأبحاث · نسبة الإنجاز ${pct}%`}
                        progressPct={pct}
                        progressTone="royal"
                        actionSlot={
                          <span className="font-num text-[11px] font-bold text-sky-300 inline-flex items-center gap-1.5 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span>{formatDurationArabic(remainSec)}</span>
                          </span>
                        }
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Section B: Ready-to-Execute Strategic Operations */}
            <section>
              <CommandSectionBar
                icon={Play}
                title="أوامر جاهزة للتنفيذ الفوري"
                meta={`${readySteps.length} متاح`}
              />
              {readySteps.length > 0 ? (
                <div className="divide-y divide-slate-800/75 border-b border-slate-800/90">
                  {readySteps.map((step, idx) => {
                    const meta = stepCategoryMeta(step.category);
                    return (
                      <CommandOpRow
                        key={step.id}
                        index={idx + 1}
                        icon={meta.icon}
                        iconTone={meta.tone}
                        categoryLabel={meta.label}
                        title={step.title}
                        subtitle={step.reason}
                        metaSlot={
                          step.cost ? (
                            <InlineStepCost
                              cost={step.cost}
                              currentResources={state.resources}
                            />
                          ) : undefined
                        }
                        actionSlot={
                          <CommandButton
                            variant="economy"
                            size="xs"
                            icon={Play}
                            onClick={() => onExecuteStep(step)}
                          >
                            تنفيذ
                          </CommandButton>
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="px-3.5 sm:px-5 py-3 border-b border-slate-800/90 text-[11px] text-slate-400">
                  لا توجد أوامر فورية متاحة حاليًا — راجع العمليات المؤجلة أو المهام الجارية أعلاه.
                </div>
              )}
            </section>

            {/* Section C: Blocked / Queued Operations */}
            {pendingSteps.length > 0 && (
              <section>
                <CommandSectionBar
                  icon={ShieldAlert}
                  title="أوامر متوقفة أو بانتظار الموارد"
                  meta={`${pendingSteps.length} قيد الانتظار`}
                />
                <div className="divide-y divide-slate-800/75 border-b border-slate-800/90">
                  {pendingSteps.map((step, idx) => {
                    const meta = stepCategoryMeta(step.category);
                    const readiness = computeResourceReadinessPct(
                      step.cost,
                      state.resources
                    );
                    const statusLabel =
                      step.status === 'queue_full'
                        ? 'الخانات مشغولة'
                        : step.missingText ?? 'بانتظار الموارد';

                    return (
                      <CommandOpRow
                        key={step.id}
                        index={readySteps.length + idx + 1}
                        icon={meta.icon}
                        iconTone={meta.tone}
                        categoryLabel={meta.label}
                        title={step.title}
                        subtitle={step.reason}
                        dimmed
                        progressPct={readiness}
                        progressTone={readiness === 100 ? 'gold' : 'danger'}
                        metaSlot={
                          step.cost ? (
                            <InlineStepCost
                              cost={step.cost}
                              currentResources={state.resources}
                            />
                          ) : undefined
                        }
                        actionSlot={
                          <span
                            className={`text-[11px] font-bold whitespace-nowrap ${
                              step.status === 'queue_full'
                                ? 'text-amber-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        }
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {/* Section D: Strategic Doctrine Selection (Border-Divided Matrix) */}
            <section>
              <CommandSectionBar
                icon={Layers}
                title="المذهب الاستراتيجي طويل المدى"
                rightSlot={
                  <span
                    className={`text-[11px] font-bold ${
                      isSmart && state.botConfig.autoDevelopCity
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {isSmart && state.botConfig.autoDevelopCity
                      ? 'ينفذ تلقائيًا فور الاختيار'
                      : 'اختر المذهب وفعّل الذكي للتنفيذ الآلي'}
                  </span>
                }
              />

              {!isSmart && (
                <div className="bg-[#120E05] border-b border-amber-500/30 px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-amber-200">
                    {hasPaidHakim
                      ? 'اشتراكك في المستشار الذكي «حكيم» نشط — يمكنك استئناف التشغيل التلقائي ليتولى البناء والأبحاث والأسطول فورًا.'
                      : 'ميزة التشغيل التلقائي للمدينة (4 بناء · 2 بحث) متاحة حصريًا لمشتركي باقة «المستشار الذكي حكيم» من المتجر الرسمي.'}
                  </span>
                  <CommandButton
                    variant="primary"
                    size="xs"
                    icon={Zap}
                    onClick={() => {
                      if (hasPaidHakim) {
                        onToggleSmartBot();
                      } else {
                        handleOpenStoreOrNavigate();
                      }
                    }}
                  >
                    {hasPaidHakim
                      ? 'استئناف العمل التلقائي'
                      : 'اشترك في المستشار الذكي من المتجر'}
                  </CommandButton>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-slate-800/90 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/85">
                {(Object.keys(SMART_BOT_PLANS) as SmartBotPlanId[]).map((pid, idx) => {
                  const p = SMART_BOT_PLANS[pid];
                  const selected = state.botConfig.planId === pid;
                  const topRowDivider = idx >= 2 ? 'sm:border-t sm:border-slate-800/85' : '';
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        onUpdateBotConfig({ planId: pid, autoDevelopCity: true });
                      }}
                      className={`px-3.5 sm:px-5 py-3 text-right transition-colors space-y-1 cursor-pointer ${topRowDivider} ${
                        selected
                          ? 'bg-[#0B1932] shadow-[inset_0_2px_0_#D4A338] text-slate-100'
                          : 'bg-[#060D1A] hover:bg-[#091529] text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-300 text-xs">{p.name}</span>
                        <span
                          className={`text-[10px] font-bold ${
                            selected ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          {selected
                            ? isSmart
                              ? 'قيد التنفيذ الآلي'
                              : 'المذهب المحدد'
                            : 'اعتماد وتشغيل'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {p.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section E: 3-Horizon Timeline & Milestones */}
            <section>
              <CommandSectionBar
                icon={CheckCircle2}
                title="الأفق التنفيذي ومؤشرات الإنجاز"
                meta={`${completedMilestonesCount}/${analysis.milestones.length} منجز`}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 border-b border-slate-800/90 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-800/85 bg-[#071020]">
                {activePlan.horizons.map((h, i) => (
                  <div key={h.phase} className="px-3.5 sm:px-5 py-2.5 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                      <span className="font-num text-[10px] text-slate-500">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span>{h.phase}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{h.goal}</p>
                  </div>
                ))}
              </div>

              <div className="h-[2px] w-full bg-slate-900">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${milestoneCompletionPct}%` }}
                />
              </div>

              <div className="divide-y divide-slate-800/65">
                {analysis.milestones.map((m) => (
                  <div
                    key={m.label}
                    className="px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          m.completed ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                      <span
                        className={`text-[11px] truncate ${
                          m.completed ? 'text-emerald-200 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {m.label}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-bold shrink-0 ${
                        m.completed ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {m.completed ? 'مكتمل' : 'قيد التقدم'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: Knowledge Base & Field Briefings */}
        {tab === 'qa' && (
          <div className="flex-1 min-h-0 flex flex-col text-xs bg-[#060D1A]">
            {/* Topic Filter Sub-Rail */}
            <div className="bg-[#071020] border-b border-slate-800/90 flex items-stretch overflow-x-auto no-scrollbar shrink-0">
              {ADVISOR_QUICK_CATEGORIES.map((cat) => {
                const active = selectedQaCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedQaCategory(cat.id)}
                    className={`min-h-[40px] px-3.5 py-2 text-[11px] font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-b-sky-400 text-sky-200 bg-[#0B172C]'
                        : 'border-b-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Quick-Dispatch Questions Index */}
            <div className="border-b border-slate-800/90 divide-y divide-slate-800/65 shrink-0 max-h-40 overflow-y-auto">
              {activeCategoryObj.questions.map((qText, i) => (
                <button
                  key={qText}
                  type="button"
                  onClick={() => handleAskQuestion(qText)}
                  className="w-full px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2 text-right hover:bg-[#0A162B] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-num text-[10px] font-bold text-slate-500 w-4 shrink-0">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[11px] text-slate-200 truncate">{qText}</span>
                  </div>
                  <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>
              ))}
            </div>

            {/* Chronological Briefings Feed */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-800/75">
              {messages.map((msg) =>
                msg.sender === 'player' ? (
                  <div
                    key={msg.id}
                    className="px-3.5 sm:px-5 py-2.5 bg-[#0B1B36] flex items-center gap-2.5"
                  >
                    <span className="text-[10px] font-bold text-sky-300 shrink-0">
                      [القائد]
                    </span>
                    <span className="text-xs font-semibold text-white">{msg.text}</span>
                  </div>
                ) : (
                  msg.qa && (
                    <div
                      key={msg.id}
                      className="px-3.5 sm:px-5 py-3 bg-[#071020] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={freePortraitUrl}
                            alt="المستشار طارق"
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-[2px] object-cover border border-sky-400/60 shrink-0"
                          />
                          <span className="font-bold text-amber-300 text-xs truncate">
                            {msg.qa.topicTitle}
                          </span>
                        </div>
                        {msg.qa.action && (
                          <CommandButton
                            variant="economy"
                            size="xs"
                            icon={Compass}
                            onClick={() => handleActionLink(msg.qa?.action)}
                          >
                            {msg.qa.action.label}
                          </CommandButton>
                        )}
                      </div>

                      <div className="space-y-1 text-slate-200 leading-relaxed ps-8">
                        {msg.qa.answerLines.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>

                      {msg.qa.tips.length > 0 && (
                        <div className="ps-8 pt-1.5 border-t border-slate-800/70 space-y-1">
                          {msg.qa.tips.map((tip, i) => (
                            <div key={i} className="text-[11px] text-emerald-300">
                              · {tip}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                )
              )}
            </div>

            {/* Docked Command Inquiry Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskQuestion(questionInput);
              }}
              className="shrink-0 bg-[#081224] border-t border-slate-800/90 px-3.5 sm:px-5 py-2.5 flex items-center gap-2"
            >
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="استفسر عن المبنى الرئيسي، المخزن، الميناء، النفط، السوق، أو الجيش..."
                className="flex-1 min-h-[42px] px-3 py-2 rounded-[3px] bg-[#050B16] border border-slate-700/85 focus:border-[#D4A338]/75 outline-none text-slate-100 text-xs"
              />
              <CommandButton type="submit" variant="primary" size="md" icon={Send}>
                إرسال
              </CommandButton>
            </form>
          </div>
        )}

        {/* TAB 3: Sector Delegation Controls */}
        {tab === 'delegation' && (
          <div className="flex-1 min-h-0 overflow-y-auto text-xs bg-[#060D1A]">
            <CommandSectionBar
              icon={Wrench}
              title="ضبط تفويض القطاعات التشغيلية"
              meta={isSmart ? 'التشغيل الآلي مفعل' : 'تفعيل يدوي'}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 border-b border-slate-800/90 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-800/85">
              {/* Sector 1: City Development & Maritime */}
              <div className="px-3.5 sm:px-5 py-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Wrench className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="font-bold text-slate-100 text-xs sm:text-sm truncate">
                        تطوير المدينة والأبحاث والميناء
                      </span>
                    </div>
                    <CommandButton
                      size="xs"
                      variant={state.botConfig.autoDevelopCity ? 'economy' : 'secondary'}
                      selected={state.botConfig.autoDevelopCity}
                      icon={state.botConfig.autoDevelopCity ? Check : undefined}
                      onClick={() =>
                        onUpdateBotConfig({
                          autoDevelopCity: !state.botConfig.autoDevelopCity,
                        })
                      }
                    >
                      {state.botConfig.autoDevelopCity ? 'مفوّض' : 'معطّل'}
                    </CommandButton>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    ينفذ خطوات المسار الحرج للمبنى الرئيسي، يوسع المخزن لتقليل الفائض المكشوف، يطلق الأبحاث المتوافقة مع «{activePlan.name}»، ويشغّل القوافل البحرية ومسح النفط.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/75">
                  <CommandButton
                    variant="primary"
                    size="sm"
                    fullWidth
                    icon={Play}
                    onClick={onRunSmartCycle}
                  >
                    تشغيل دورة تنفيذ ذكية الآن
                  </CommandButton>
                </div>
              </div>

              {/* Sector 2: Resource Field Raids */}
              <div className="px-3.5 sm:px-5 py-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="font-bold text-slate-100 text-xs sm:text-sm truncate">
                        حملات حقول الموارد الاستراتيجية
                      </span>
                    </div>
                    <CommandButton
                      size="xs"
                      variant={
                        state.botConfig.autoRaidResourceFields ? 'economy' : 'secondary'
                      }
                      selected={state.botConfig.autoRaidResourceFields}
                      icon={state.botConfig.autoRaidResourceFields ? Check : undefined}
                      onClick={() =>
                        onUpdateBotConfig({
                          autoRaidResourceFields:
                            !state.botConfig.autoRaidResourceFields,
                        })
                      }
                    >
                      {state.botConfig.autoRaidResourceFields ? 'مفوّض' : 'معطّل'}
                    </CommandButton>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    يرسل حملات آلية إلى حقول الموارد الاستراتيجية لجلب القمح والخشب والحديد دون المساس بمدن اللاعبين.
                  </p>

                  {/* Segmented Reserve Bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">نسبة الحامية الدفاعية المحجوزة</span>
                      <span className="font-num font-bold text-amber-300">
                        {state.botConfig.minGarrisonReservePct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border border-slate-800 rounded-[3px] overflow-hidden divide-x divide-x-reverse divide-slate-800">
                      {[30, 50, 70].map((pct) => {
                        const active = state.botConfig.minGarrisonReservePct === pct;
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() =>
                              onUpdateBotConfig({ minGarrisonReservePct: pct })
                            }
                            className={`min-h-[38px] font-num font-bold text-xs transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-[#071020] text-slate-400 hover:bg-[#0D1A33] hover:text-slate-200'
                            }`}
                          >
                            {pct}%
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/75">
                  <CommandButton
                    variant="military"
                    size="sm"
                    fullWidth
                    icon={Swords}
                    onClick={onRunBotResourceRaid}
                  >
                    إرسال حملة حقول موارد الآن
                  </CommandButton>
                </div>
              </div>
            </div>

            {!isSmart && (
              <div className="bg-[#120E05] border-b border-amber-500/30 px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-200 text-[11px]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    {hasPaidHakim
                      ? 'اشتراكك نشط — يمكنك تشغيل المستشار الذكي (4 خانات بناء · 2 بحث) الآن.'
                      : 'التشغيل التلقائي المستمر و(4 خانات بناء · 2 بحث) يتطلب الاشتراك المدفوع في «المستشار الذكي حكيم» من المتجر.'}
                  </span>
                </div>
                <CommandButton
                  variant="primary"
                  size="xs"
                  icon={Sparkles}
                  onClick={() => {
                    if (hasPaidHakim) {
                      onToggleSmartBot();
                    } else {
                      handleOpenStoreOrNavigate();
                    }
                  }}
                >
                  {hasPaidHakim ? 'تشغيل المستشار الذكي' : 'الانتقال للمتجر للاشتراك'}
                </CommandButton>
              </div>
            )}

            {/* Sovereign Limits Footer */}
            <div className="px-3.5 sm:px-5 py-3.5 bg-[#071020] space-y-1.5">
              <div className="font-bold text-slate-200 flex items-center gap-1.5 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>حدود التفويض السيادي (تتطلب أمر القائد المباشر دائمًا)</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                صفقات البيع والشراء في السوق · الهجوم على مدن اللاعبين · إعلان الحروب التحالفية · اختيار التخصص الرئيسي والثانوي.
              </p>
            </div>
          </div>
        )}

        {/* TAB 4: Advisor Clearance Comparison Matrix */}
        {tab === 'tiers' && (
          <div className="flex-1 min-h-0 flex flex-col justify-between text-xs bg-[#060D1A]">
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-slate-800/90 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/85">
                {/* Free Advisor Column */}
                <div
                  className={`px-3.5 sm:px-5 py-4 space-y-3 ${
                    !isSmart ? 'bg-[#081429]' : 'bg-[#060D1A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={freePortraitUrl}
                        alt="المساعد المجاني طارق"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-[3px] object-cover border border-blue-500/70 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sky-300 text-sm truncate">
                          المستشار طارق (دائم)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          مرشد الأساسيات وإدارة المدينة
                        </div>
                      </div>
                    </div>
                    {!isSmart && (
                      <span className="text-[10px] font-bold text-sky-300 shrink-0">
                        نشط الآن
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-800/65 text-slate-300">
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-slate-400">السعة التشغيلية</span>
                      <span className="font-num font-bold text-sky-300">
                        2 بناء · 1 بحث
                      </span>
                    </div>
                    <div className="py-2">
                      إجابات تفاعلية كاملة عن كل قوانين وأساسيات ENGINORA CITY
                    </div>
                    <div className="py-2">
                      قراءة لحظية لنواقص المبنى الرئيسي والمخزن والميناء والأبحاث
                    </div>
                    <div className="py-2">
                      تنفيذ فوري لخطوة الخطة يدويًا بضغطة زر
                    </div>
                  </div>
                </div>

                {/* Smart Advisor Column */}
                <div
                  className={`px-3.5 sm:px-5 py-4 space-y-3 ${
                    isSmart
                      ? 'bg-[#0C1931] shadow-[inset_0_2px_0_#D4A338]'
                      : 'bg-[#060D1A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={smartPortraitUrl}
                        alt="المستشار الذكي حكيم"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-[3px] object-cover border border-[#D4A338]/75 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-amber-300 text-sm truncate">
                          المستشار حكيم ({state.adminConfig.hakimDurationDays} يومًا)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          مخطط استراتيجي ومنفذ ذاتي
                        </div>
                      </div>
                    </div>
                    {isSmart && state.smartBotExpiresAt && (
                      <span className="font-num text-[10px] font-bold text-amber-300 shrink-0">
                        متبقي {formatDuration((state.smartBotExpiresAt - now) / 1000)}
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-800/65 text-slate-300">
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-slate-400">السعة التشغيلية</span>
                      <span className="font-num font-bold text-amber-300">
                        4 بناء · 2 بحث
                      </span>
                    </div>
                    <div className="py-2">
                      تحليل المسار الحرج ومنع امتلاء المخزن تلقائيًا
                    </div>
                    <div className="py-2">
                      تشغيل آلي للبناء، الأبحاث، القوافل البحرية، ومسح النفط
                    </div>
                    <div className="py-2">
                      تفويض حملات حقول الموارد وحفظ الحامية (بدون تجديد تلقائي)
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <footer className="eci-console-bar border-t border-b-0 border-slate-800/90 px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="text-slate-300 text-[11px]">
                {hasPaidHakim
                  ? 'حالة اشتراكك في المستشار الذكي حكيم: مفعّل ونشط.'
                  : `اشتراك المستشار الذكي حكيم (${state.adminConfig.hakimPriceSar} ريال / ${state.adminConfig.hakimDurationDays} يومًا) متاح عبر المتجر الرسمي فقط.`}
              </span>
              {hasPaidHakim ? (
                <CommandButton
                  variant={isSmart ? 'secondary' : 'economy'}
                  size="sm"
                  icon={Check}
                  onClick={onToggleSmartBot}
                >
                  {isSmart
                    ? 'إيقاف التشغيل التلقائي مؤقتًا'
                    : 'استئناف عمل المستشار الذكي (4/2)'}
                </CommandButton>
              ) : (
                <CommandButton
                  variant="primary"
                  size="sm"
                  icon={Sparkles}
                  onClick={handleOpenStoreOrNavigate}
                >
                  اشترك في المستشار الذكي حكيم من المتجر
                </CommandButton>
              )}
            </footer>
          </div>
        )}
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  state: GameState;
  now?: number;
  onClose: () => void;
  onUpdateProfile: (commanderName: string, cityName: string) => void;
  onToggleSound: () => void;
  onResetCity: () => void;
  onGenerateTelegramCode?: () => void;
  onLinkTelegram?: (username: string) => void;
  onUnlinkTelegram?: () => void;
  onUpdateTelegramAlerts?: (patch: Partial<GameState['telegram']['alerts']>) => void;
  onLogout?: () => void;
}> = ({
  state,
  now = Date.now(),
  onClose,
  onUpdateProfile,
  onToggleSound,
  onResetCity,
  onGenerateTelegramCode,
  onLinkTelegram,
  onUnlinkTelegram,
  onUpdateTelegramAlerts,
  onLogout,
}) => {
  const [cmdName, setCmdName] = useState(state.commanderName);
  const [cityName, setCityName] = useState(state.cityName);
  const [tgUsername, setTgUsername] = useState(state.telegram.username || '');
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPoliciesModal, setShowPoliciesModal] = useState(false);

  const tgCodeRemainingSec =
    state.telegram.codeExpiresAt && state.telegram.codeExpiresAt > now
      ? Math.ceil((state.telegram.codeExpiresAt - now) / 1000)
      : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-lg rounded-lg eci-surface-elevated border border-slate-700/80 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#081224] shrink-0">
          <h3 className="text-base font-bold text-slate-100">إعدادات المدينة والحساب</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-100"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 text-xs overflow-y-auto flex-1">
          {/* Commander & City Rename */}
          <div className="space-y-3">
            <div>
              <label className="block text-slate-400 mb-1">اسم القائد</label>
              <input
                type="text"
                value={cmdName}
                onChange={(e) => setCmdName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700/85 focus:border-amber-400/70 outline-none text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">اسم المدينة</label>
              <input
                type="text"
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700/85 focus:border-amber-400/70 outline-none text-slate-100"
              />
            </div>
            <CommandButton
              variant="primary"
              size="md"
              icon={Check}
              onClick={() => {
                onUpdateProfile(cmdName.trim() || 'القائد سيف', cityName.trim() || 'عاصمة التاج');
                onClose();
              }}
            >
              حفظ البيانات
            </CommandButton>
          </div>

          <CommandDivider />

          {/* Account-bound Speed-Up Cards (7 Tiers) */}
          <CommandGroup
            title="بطاقات التسريع المرتبطة بالحساب (7 فئات)"
            subtitle="غير قابلة للتداول في السوق"
            icon={Zap}
          >
            <div className="eci-surface-inset rounded-md border border-slate-800/85 divide-y divide-slate-800/70">
              {(Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).map((tier) => (
                <CommandMetricRow
                  key={tier}
                  className="px-3"
                  label={SPEEDUP_CARDS_META[tier].name}
                  value={`×${state.speedUpCards[tier] ?? 0}`}
                  valueTone={(state.speedUpCards[tier] ?? 0) > 0 ? 'gold' : 'neutral'}
                />
              ))}
            </div>
          </CommandGroup>

          {/* Telegram Linking & Notification Preferences (§52-§54) */}
          {onGenerateTelegramCode && onLinkTelegram && onUnlinkTelegram && onUpdateTelegramAlerts && (
            <>
              <CommandDivider />
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Send className="w-4 h-4 text-sky-400" />
                    <span>ربط حساب تيليغرام والتنبيهات</span>
                  </div>
                  <CommandStatusTag tone={state.telegram.linked ? 'economy' : 'neutral'}>
                    {state.telegram.linked ? `مربوط (${state.telegram.username})` : 'غير مربوط'}
                  </CommandStatusTag>
                </div>

                {state.telegram.linked ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(
                        [
                          { key: 'market', label: 'تنبيهات السوق والصفقات' },
                          { key: 'purchases', label: 'اعتماد المدفوعات والمشتريات' },
                          { key: 'offerExpiry', label: 'انتهاء مهلة عروض السوق' },
                          { key: 'construction', label: 'اكتمال البناء والترقية' },
                          { key: 'research', label: 'اكتمال الأبحاث التقنية' },
                          { key: 'army', label: 'تحركات الجيش والهجمات' },
                          { key: 'important', label: 'التنبيهات الأمنية الهامة' },
                        ] as const
                      ).map((item) => {
                        const active = state.telegram.alerts[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onUpdateTelegramAlerts({ [item.key]: !active })}
                            className={`px-3 py-2 rounded-md border text-right flex items-center justify-between text-[11px] font-semibold transition-colors ${
                              active
                                ? 'bg-[#0F2140] border-sky-400/50 text-sky-100'
                                : 'eci-surface-inset border-slate-800 text-slate-400'
                            }`}
                          >
                            <span>{item.label}</span>
                            <span className={active ? 'text-emerald-300' : 'text-slate-500'}>
                              {active ? 'مفعّل' : 'معطّل'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <CommandButton
                      variant="danger"
                      size="xs"
                      onClick={onUnlinkTelegram}
                    >
                      إلغاء ربط تيليغرام
                    </CommandButton>
                  </div>
                ) : (
                  <div className="p-3 rounded-md eci-surface-inset border border-slate-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CommandButton
                        variant="primary"
                        size="xs"
                        onClick={onGenerateTelegramCode}
                      >
                        توليد كود ربط مؤقت (15 دقيقة)
                      </CommandButton>
                      {state.telegram.verificationCode && tgCodeRemainingSec > 0 && (
                        <div className="font-num text-amber-300 font-bold">
                          {state.telegram.verificationCode}{' '}
                          <span className="text-[10px] text-slate-400">
                            ({formatDuration(tgCodeRemainingSec)})
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tgUsername}
                        onChange={(e) => setTgUsername(e.target.value)}
                        placeholder="@username"
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-md bg-[#050B16] border border-slate-700/85 font-num text-slate-100"
                      />
                      <CommandButton
                        variant="economy"
                        size="sm"
                        onClick={() => onLinkTelegram(tgUsername)}
                      >
                        تأكيد الربط
                      </CommandButton>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          <CommandDivider />

          {/* Audio, Policies & City Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <CommandButton
                variant="secondary"
                size="sm"
                icon={state.soundEnabled ? Volume2 : VolumeX}
                onClick={onToggleSound}
              >
                {state.soundEnabled ? 'الأصوات مفعلة' : 'الأصوات مكتومة'}
              </CommandButton>

              <CommandButton
                variant="secondary"
                size="sm"
                icon={FileText}
                onClick={() => setShowPoliciesModal(true)}
              >
                سياسة الخصوصية والشروط
              </CommandButton>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onLogout && (
                <CommandButton
                  variant="secondary"
                  size="sm"
                  icon={LogOut}
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                >
                  تسجيل الخروج
                </CommandButton>
              )}

              {!confirmReset ? (
                <CommandButton
                  variant="danger"
                  size="sm"
                  icon={RotateCcw}
                  onClick={() => setConfirmReset(true)}
                >
                  إعادة ضبط المدينة (المستوى 1)
                </CommandButton>
              ) : (
                <div className="flex items-center gap-2">
                  <CommandButton
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      onResetCity();
                      onClose();
                    }}
                  >
                    تأكيد البدء من المستوى 1
                  </CommandButton>
                  <CommandButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    إلغاء
                  </CommandButton>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showPoliciesModal && (
        <LegalPoliciesModal onClose={() => setShowPoliciesModal(false)} />
      )}
    </div>
  );
};
