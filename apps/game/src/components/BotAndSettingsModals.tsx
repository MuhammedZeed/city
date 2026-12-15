import React, { useEffect, useState } from 'react';
import {
  Anchor,
  Bot,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  FlaskConical,
  Hammer,
  HelpCircle,
  LogOut,
  MessageSquare,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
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
  CommandStatusTag,
} from './PanelPrimitives';
import {
  SMART_BOT_PLANS,
  SPEEDUP_CARDS_META,
  formatDuration,
  resolveApiBaseUrl,
  resolveGameGraphicUrl,
  BotConfig,
  GameState,
  NavSection,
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

  const hasPaidHakim = Boolean(
    state.hakimSubscription?.active &&
      typeof state.hakimSubscription?.expiresAt === 'number' &&
      state.hakimSubscription.expiresAt > now
  );
  const isSmart = hasPaidHakim && state.smartBotActive;
  const portraitSrc = resolveGameGraphicUrl(
    isSmart ? 'smart_advisor_portrait' : 'free_advisor_portrait',
    isSmart ? SMART_ADVISOR_PORTRAIT : FREE_ADVISOR_PORTRAIT,
    state.adminConfig,
    resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)
  );
  useEffect(() => {
    setPortraitFailed(false);
  }, [portraitSrc]);
  const speakerName = isSmart
    ? 'كبير المستشارين الاستراتيجيين: حكيم'
    : 'المستشار الميداني: طارق (المساعد المجاني)';

  const analysis = buildSmartStrategicPlan(state, now);
  const activePlan =
    SMART_BOT_PLANS[state.botConfig.planId] ?? SMART_BOT_PLANS.balanced_economy;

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

  const stepCategoryMeta = (cat: StrategicPlanStep['category']) => {
    switch (cat) {
      case 'hq':
        return { label: 'المبنى الرئيسي', icon: Compass, tone: 'gold' as const };
      case 'research':
        return { label: 'أبحاث', icon: FlaskConical, tone: 'royal' as const };
      case 'maritime':
        return { label: 'بحري', icon: Anchor, tone: 'royal' as const };
      case 'military':
      case 'raid':
        return { label: 'عسكري', icon: Swords, tone: 'danger' as const };
      default:
        return { label: 'بناء', icon: Hammer, tone: 'economy' as const };
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl rounded-lg eci-surface-elevated border border-slate-700/80 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Character-Driven Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#081224] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!portraitFailed ? (
              <img
                src={portraitSrc}
                alt={speakerName}
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-md object-cover shrink-0 border-2 ${
                  isSmart ? 'border-amber-400' : 'border-sky-400'
                }`}
              />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-md bg-blue-950 border border-amber-400/50 flex items-center justify-center shrink-0">
                <Bot className="w-6 h-6 text-amber-300" />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                  {speakerName}
                </h3>
                <CommandStatusTag tone={isSmart ? 'gold' : 'royal'}>
                  {isSmart ? 'الوضع الذكي: 4 بناء · 2 بحث' : 'الوضع المجاني: 2 بناء · 1 بحث'}
                </CommandStatusTag>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                {analysis.currentPhaseLabel} · الخطة: {activePlan.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-100 shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hairline Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-3 sm:px-5 py-2 bg-[#060E1D] border-b border-slate-800 overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'qa', label: 'اسأل المستشار (أساسيات اللعبة)', icon: HelpCircle },
            { id: 'strategy', label: 'الخطط الاستراتيجية والتنفيذ', icon: Compass },
            { id: 'delegation', label: 'تفويض المهام وحقول الموارد', icon: Wrench },
            { id: 'tiers', label: 'المساعد المجاني مقابل الذكي', icon: Sparkles },
          ].map((t) => (
            <CommandButton
              key={t.id}
              size="sm"
              variant={tab === t.id ? 'primary' : 'secondary'}
              selected={tab === t.id}
              icon={t.icon}
              onClick={() => setTab(t.id as AdvisorModalTab)}
            >
              {t.label}
            </CommandButton>
          ))}
        </div>

        {/* Tab Bodies */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-xs flex-1">
          {/* TAB 1: Free Assistant Interactive Knowledge Q&A */}
          {tab === 'qa' && (
            <div className="space-y-4">
              {/* Quick Question Categories */}
              <div className="eci-surface-inset p-3.5 rounded-md border border-slate-800/85 space-y-2.5">
                <span className="font-bold text-sky-300 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4" />
                  <span>موسوعة القواعد والأساسيات — اختر سؤالاً أو اكتب استفسارك:</span>
                </span>

                <div className="flex flex-wrap gap-1.5">
                  {ADVISOR_QUICK_CATEGORIES.map((cat) => (
                    <CommandButton
                      key={cat.id}
                      size="xs"
                      variant={selectedQaCategory === cat.id ? 'primary' : 'secondary'}
                      selected={selectedQaCategory === cat.id}
                      onClick={() => setSelectedQaCategory(cat.id)}
                    >
                      {cat.label}
                    </CommandButton>
                  ))}
                </div>

                <CommandDivider />

                <div className="flex flex-wrap gap-1.5">
                  {(
                    ADVISOR_QUICK_CATEGORIES.find((c) => c.id === selectedQaCategory) ??
                    ADVISOR_QUICK_CATEGORIES[0]
                  ).questions.map((qText) => (
                    <button
                      key={qText}
                      type="button"
                      onClick={() => handleAskQuestion(qText)}
                      className="px-2.5 py-1.5 rounded bg-[#071020] hover:bg-[#10203D] border border-slate-700/80 hover:border-sky-400/70 text-[11px] text-slate-200 text-right transition-colors"
                    >
                      {qText}
                    </button>
                  ))}
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {messages.map((msg) =>
                  msg.sender === 'player' ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] px-3.5 py-2 rounded-md bg-[#1D4ED8] text-white font-semibold">
                        {msg.text}
                      </div>
                    </div>
                  ) : (
                    msg.qa && (
                      <div key={msg.id} className="flex items-start gap-2.5">
                        <img
                          src={FREE_ADVISOR_PORTRAIT}
                          alt="المستشار طارق"
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-md object-cover border border-sky-400/60 shrink-0 mt-0.5"
                        />
                        <div className="flex-1 p-3.5 rounded-md eci-surface-inset border border-sky-500/30 space-y-2">
                          <div className="font-bold text-amber-300 text-sm">
                            {msg.qa.topicTitle}
                          </div>
                          <div className="space-y-1.5 text-slate-200 leading-relaxed">
                            {msg.qa.answerLines.map((line, i) => (
                              <p key={i}>{line}</p>
                            ))}
                          </div>
                          {msg.qa.tips.length > 0 && (
                            <div className="pt-2 border-t border-slate-800 space-y-1">
                              {msg.qa.tips.map((tip, i) => (
                                <div key={i} className="text-[11px] text-emerald-300">
                                  · نصيحة: {tip}
                                </div>
                              ))}
                            </div>
                          )}
                          {msg.qa.action && (
                            <div className="pt-1">
                              <CommandButton
                                variant="economy"
                                size="xs"
                                icon={Compass}
                                onClick={() => handleActionLink(msg.qa?.action)}
                              >
                                {msg.qa.action.label}
                              </CommandButton>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {/* Free Text Question Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskQuestion(questionInput);
                }}
                className="flex items-center gap-2 pt-2 border-t border-slate-800"
              >
                <input
                  type="text"
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="اسأل المستشار عن المبنى الرئيسي، المخزن، الميناء، النفط، السوق، أو الجيش..."
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-md bg-[#050B16] border border-slate-700/85 focus:border-amber-400/70 outline-none text-slate-100"
                />
                <CommandButton type="submit" variant="primary" size="md" icon={Send}>
                  اسأل
                </CommandButton>
              </form>
            </div>
          )}

          {/* TAB 2: Smart Advisor Multi-Step Strategy & Execution */}
          {tab === 'strategy' && (
            <>
              {/* Unified Real-Time City Diagnostics Strip */}
              <div className="eci-surface rounded-lg border border-slate-800/90 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/85">
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">خانات البناء</div>
                  <div className="text-sm font-num font-bold text-amber-300 mt-0.5">
                    {analysis.buildSlotsUsed} / {analysis.buildSlotsMax}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">خانات الأبحاث</div>
                  <div className="text-sm font-num font-bold text-sky-300 mt-0.5">
                    {analysis.researchSlotsUsed} / {analysis.researchSlotsMax}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">امتلاء المخزن</div>
                  <div
                    className={`text-sm font-num font-bold mt-0.5 ${
                      analysis.warehouseFillPct >= 85 ? 'text-rose-400' : 'text-emerald-300'
                    }`}
                  >
                    {analysis.warehouseFillPct}%
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">العمليات البحرية</div>
                  <div className="text-sm font-num font-bold text-cyan-300 mt-0.5">
                    {state.maritime.cargoShips + state.maritime.surveyVessels} سفن
                  </div>
                </div>
              </div>

              {/* Critical-Path Bottleneck Diagnosis */}
              <div className="eci-surface-inset p-4 rounded-lg border border-sky-500/40 border-r-[3px] border-r-sky-400 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-sky-200">
                    <Compass className="w-4 h-4 text-amber-400" />
                    <span>تشخيص المسار الحرج ({activePlan.name})</span>
                  </div>
                  <CommandButton
                    variant="economy"
                    size="sm"
                    icon={Play}
                    onClick={onRunSmartCycle}
                  >
                    {isSmart ? 'تنفيذ حزمة الخطة الذكية' : 'تنفيذ الخطوة المثلى الآن'}
                  </CommandButton>
                </div>
                <p className="text-slate-200 leading-relaxed">{analysis.bottleneckSummary}</p>
                {state.botConfig.lastActionSummary && (
                  <div className="text-[11px] text-emerald-300 pt-1.5 border-t border-slate-800/80">
                    آخر تنفيذ: {state.botConfig.lastActionSummary}
                  </div>
                )}
              </div>

              {/* Prioritized Tactical Action Queue */}
              <CommandGroup title="جدول التنفيذ المرتب حسب الأولوية الاستراتيجية" icon={Hammer}>
                <div className="eci-surface rounded-lg border border-slate-800/90 divide-y divide-slate-800/80">
                  {analysis.steps.map((step, idx) => {
                    const meta = stepCategoryMeta(step.category);
                    return (
                      <div
                        key={step.id}
                        className="p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-num text-[11px] font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <CommandStatusTag tone={meta.tone} icon={meta.icon}>
                              {meta.label}
                            </CommandStatusTag>
                            <span className="font-bold text-slate-100">{step.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-400">{step.reason}</p>
                          {step.cost && (
                            <div className="text-[10px] font-num text-slate-400">
                              التكلفة: {step.cost.wheat} قمح · {step.cost.wood} خشب · {step.cost.iron} حديد
                            </div>
                          )}
                        </div>

                        <div className="shrink-0">
                          {step.status === 'ready' ? (
                            <CommandButton
                              variant="economy"
                              size="xs"
                              icon={Play}
                              onClick={() => onExecuteStep(step)}
                            >
                              تنفيذ
                            </CommandButton>
                          ) : (
                            <CommandStatusTag tone="gold">
                              {step.status === 'queue_full'
                                ? 'الخانات مشغولة'
                                : step.missingText ?? 'قيد الانتظار'}
                            </CommandStatusTag>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CommandGroup>

              {/* Selectable Long-Term Plans */}
              <CommandGroup
                title="خطط التطوير للمدى المتوسط والطويل"
                icon={Compass}
                rightSlot={
                  <CommandStatusTag
                    tone={isSmart && state.botConfig.autoDevelopCity ? 'economy' : 'neutral'}
                  >
                    {isSmart && state.botConfig.autoDevelopCity
                      ? 'تُنفذ تلقائيًا فور الاختيار'
                      : 'اختر خطة وفعّل الذكي للتشغيل التلقائي'}
                  </CommandStatusTag>
                }
              >
                <div className="space-y-3">
                  {!isSmart && (
                    <div className="p-3 rounded-md bg-amber-950/25 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-amber-200 text-[11px]">
                        {hasPaidHakim
                          ? 'اشتراكك في المستشار الذكي «حكيم» نشط — يمكنك استئناف التشغيل التلقائي ليتولى البناء والبحث والأسطول فورًا.'
                          : 'ميزة التشغيل التلقائي للمدينة (4 بناء · 2 بحث) متاحة حصريًا لمشتركي باقة «المستشار الذكي حكيم» من المتجر الرسمي.'}
                      </span>
                      <CommandButton
                        variant="primary"
                        size="xs"
                        icon={Zap}
                        onClick={() => {
                          if (hasPaidHakim) {
                            onToggleSmartBot();
                          } else if (onOpenStore) {
                            onOpenStore();
                          } else {
                            onNavigateAndFocus('store');
                            onClose();
                          }
                        }}
                      >
                        {hasPaidHakim
                          ? 'استئناف العمل التلقائي'
                          : 'اشترك في المستشار الذكي من المتجر'}
                      </CommandButton>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(Object.keys(SMART_BOT_PLANS) as SmartBotPlanId[]).map((pid) => {
                      const p = SMART_BOT_PLANS[pid];
                      const selected = state.botConfig.planId === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => {
                            onUpdateBotConfig({ planId: pid, autoDevelopCity: true });
                          }}
                          className={`p-3.5 rounded-lg border text-right transition-colors space-y-1.5 ${
                            selected
                              ? 'eci-surface-elevated border-amber-400/75 border-r-[3px] border-r-amber-400 text-slate-100'
                              : 'eci-surface border-slate-800 hover:border-slate-600 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-300">{p.name}</span>
                            {selected ? (
                              <CommandStatusTag tone="economy">
                                {isSmart ? 'قيد التنفيذ التلقائي' : 'خطة محددة'}
                              </CommandStatusTag>
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                اعتماد وتشغيل تلقائي
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {p.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CommandGroup>

              {/* Multi-Horizon Roadmap */}
              <div className="eci-surface rounded-lg border border-slate-800/90 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-800/80">
                {activePlan.horizons.map((h) => (
                  <div key={h.phase} className="p-3 space-y-1">
                    <div className="font-bold text-sky-300">{h.phase}</div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{h.goal}</p>
                  </div>
                ))}
              </div>

              {/* Strategic Milestones */}
              <CommandGroup title="مؤشرات التقدم في الخطة الاستراتيجية" icon={CheckCircle2}>
                <div className="space-y-1.5">
                  {analysis.milestones.map((m) => (
                    <div key={m.label} className="flex items-center gap-2 py-1 border-b border-slate-800/60 last:border-b-0">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          m.completed ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                      <span
                        className={
                          m.completed ? 'text-emerald-200 font-semibold' : 'text-slate-400'
                        }
                      >
                        {m.label}
                      </span>
                    </div>
                  ))}
                </div>
              </CommandGroup>
            </>
          )}

          {/* TAB 3: Execution Delegation Controls */}
          {tab === 'delegation' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Auto City Development Delegation */}
                <div className="eci-surface p-4 rounded-lg border border-slate-800/90 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="font-bold text-slate-100 text-sm">
                        تفويض تطوير المدينة والأبحاث والميناء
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
                      {state.botConfig.autoDevelopCity ? 'مفوض' : 'معطل'}
                    </CommandButton>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    ينفذ المستشار تلقائيًا خطوات المسار الحرج للمبنى الرئيسي، يوسع المخزن لتقليل الفائض المكشوف، يطلق الأبحاث المتوافقة مع «{activePlan.name}»، ويشغّل القوافل البحرية ومسح النفط.
                  </p>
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

                {/* Auto Resource Field Raids Delegation */}
                <div className="eci-surface p-4 rounded-lg border border-slate-800/90 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="font-bold text-slate-100 text-sm">
                        تفويض مهاجمة حقول الموارد
                      </span>
                    </div>
                    <CommandButton
                      size="xs"
                      variant={state.botConfig.autoRaidResourceFields ? 'economy' : 'secondary'}
                      selected={state.botConfig.autoRaidResourceFields}
                      icon={state.botConfig.autoRaidResourceFields ? Check : undefined}
                      onClick={() =>
                        onUpdateBotConfig({
                          autoRaidResourceFields:
                            !state.botConfig.autoRaidResourceFields,
                        })
                      }
                    >
                      {state.botConfig.autoRaidResourceFields ? 'مفوض' : 'معطل'}
                    </CommandButton>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    يرسل حملات آلية إلى حقول الموارد الاستراتيجية لجلب القمح والخشب والحديد دون المساس بمدن اللاعبين.
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-300">نسبة الحامية الدفاعية المحجوزة بالمدينة</span>
                      <span className="font-num font-bold text-amber-300">
                        {state.botConfig.minGarrisonReservePct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[30, 50, 70].map((pct) => (
                        <CommandButton
                          key={pct}
                          size="xs"
                          variant={
                            state.botConfig.minGarrisonReservePct === pct
                              ? 'primary'
                              : 'secondary'
                          }
                          selected={state.botConfig.minGarrisonReservePct === pct}
                          onClick={() =>
                            onUpdateBotConfig({ minGarrisonReservePct: pct })
                          }
                        >
                          <span className="font-num">{pct}%</span>
                        </CommandButton>
                      ))}
                    </div>
                  </div>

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

              {!isSmart && (
                <div className="p-3.5 rounded-lg bg-amber-950/25 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-200">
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
                      } else if (onOpenStore) {
                        onOpenStore();
                      } else {
                        onNavigateAndFocus('store');
                        onClose();
                      }
                    }}
                  >
                    {hasPaidHakim ? 'تشغيل المستشار الذكي' : 'الانتقال للمتجر للاشتراك'}
                  </CommandButton>
                </div>
              )}

              <div className="eci-surface-inset p-4 rounded-lg border border-slate-800/85 space-y-1.5">
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>حدود التفويض السيادي (لا ينفذها المستشار أبدًا دون أمر اللاعب):</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  صفقات البيع والشراء في السوق · الهجوم على مدن اللاعبين · إعلان الحروب التحالفية · اختيار التخصص الرئيسي والثانوي.
                </p>
              </div>
            </>
          )}

          {/* TAB 4: Free Advisor vs Smart Advisor Tiers */}
          {tab === 'tiers' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="eci-surface p-4 rounded-lg border border-sky-500/35 space-y-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={FREE_ADVISOR_PORTRAIT}
                      alt="المساعد المجاني طارق"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-md object-cover border border-sky-400"
                    />
                    <div>
                      <div className="font-bold text-sky-300 text-sm">
                        المستشار المجاني (طارق) — دائم
                      </div>
                      <div className="text-[11px] text-slate-400">
                        مرشد الأساسيات وإدارة المدينة
                      </div>
                    </div>
                  </div>
                  <ul className="space-y-1.5 text-slate-300">
                    <li>· خانتا بناء متزامنتان (2) + خانة بحث واحدة (1)</li>
                    <li>· إجابات تفاعلية كاملة عن كل قوانين وأساسيات ENGINORA CITY</li>
                    <li>· قراءة لحظية لنواقص المبنى الرئيسي والمخزن والميناء والأبحاث</li>
                    <li>· تنفيذ فوري لخطوة الخطة يدويًا بضغطة زر</li>
                  </ul>
                </div>

                <div
                  className={`p-4 rounded-lg border space-y-3 ${
                    state.smartBotActive
                      ? 'eci-surface-elevated border-amber-400/70 border-r-[3px] border-r-amber-400'
                      : 'eci-surface border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <img
                        src={SMART_ADVISOR_PORTRAIT}
                        alt="المستشار الذكي حكيم"
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-md object-cover border border-amber-400"
                      />
                      <div>
                        <div className="font-bold text-amber-300 text-sm">
                          المستشار الذكي (حكيم) — 3 أشهر
                        </div>
                        <div className="text-[11px] text-slate-400">
                          مخطط استراتيجي ومنفذ ذاتي
                        </div>
                      </div>
                    </div>
                    {state.smartBotActive && state.smartBotExpiresAt && (
                      <CommandStatusTag tone="gold">
                        <span className="font-num">
                          متبقي {formatDuration((state.smartBotExpiresAt - now) / 1000)}
                        </span>
                      </CommandStatusTag>
                    )}
                  </div>
                  <ul className="space-y-1.5 text-slate-300">
                    <li>· 4 خانات بناء متزامنة + خانتا أبحاث متزامنتان (2)</li>
                    <li>· تحليل المسار الحرج ومنع امتلاء المخزن تلقائيًا</li>
                    <li>· تشغيل آلي للبناء، الأبحاث، القوافل البحرية، ومسح النفط</li>
                    <li>· تفويض حملات حقول الموارد وحفظ الحامية (بدون تجديد تلقائي)</li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <span className="text-slate-300">
                  {hasPaidHakim
                    ? 'حالة اشتراكك في المستشار الذكي حكيم: مفعّل ونشط.'
                    : `اشتراك المستشار الذكي حكيم (${state.adminConfig.hakimPriceSar} ريال / ${state.adminConfig.hakimDurationDays} يومًا) متاح عبر المتجر الرسمي فقط.`}
                </span>
                {hasPaidHakim ? (
                  <CommandButton
                    variant={state.smartBotActive ? 'secondary' : 'economy'}
                    size="sm"
                    icon={Check}
                    onClick={onToggleSmartBot}
                  >
                    {state.smartBotActive
                      ? 'إيقاف التشغيل التلقائي مؤقتًا'
                      : 'استئناف عمل المستشار الذكي (4/2)'}
                  </CommandButton>
                ) : (
                  <CommandButton
                    variant="primary"
                    size="sm"
                    icon={Sparkles}
                    onClick={() => {
                      if (onOpenStore) {
                        onOpenStore();
                      } else {
                        onNavigateAndFocus('store');
                        onClose();
                      }
                    }}
                  >
                    اشترك في المستشار الذكي حكيم من المتجر
                  </CommandButton>
                )}
              </div>
            </>
          )}
        </div>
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
