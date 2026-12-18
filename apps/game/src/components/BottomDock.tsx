import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Gem,
  Hammer,
  Shield,
  Target,
  Zap,
} from 'lucide-react';
import {
  BUILDINGS_META,
  QUESTS_CATALOG,
  RESEARCH_TREE,
  SPECIALIZATIONS,
  SPEEDUP_CARDS_META,
  UNITS_META,
  formatDuration,
  formatNumber,
  getCityAttackPower,
  getCityDefensePower,
  getMaxBuildSlots,
  getMaxResearchSlots,
  getProductionRates,
  isQuestConditionMet,
  GameState,
  NavSection,
  SpeedUpTierId,
} from '@enginora/shared';
import { CommandButton } from './PanelPrimitives';

interface BottomDockProps {
  state: GameState;
  now: number;
  onNavigate: (section: NavSection) => void;
  onClaimQuest: (questId: string) => void;
  onUseSpeedUp: (queueId: string, tierId: SpeedUpTierId) => void;
  onUseSpeedUpResearch?: (queueId: string, tierId: SpeedUpTierId) => void;
  onUseSpeedUpTraining?: (queueId: string, tierId: SpeedUpTierId) => void;
  onSpeedUpMarch?: (marchId: string, minutes: number) => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  state,
  now,
  onNavigate,
  onClaimQuest,
  onUseSpeedUp,
  onUseSpeedUpResearch,
  onUseSpeedUpTraining,
  onSpeedUpMarch,
}) => {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [desktopMinimized, setDesktopMinimized] = useState(false);

  const maxBuild = getMaxBuildSlots(state);
  const maxRes = getMaxResearchSlots(state);
  const rates = getProductionRates(state);
  const totalRate = rates.wheat + rates.wood + rates.iron;
  const defPower = getCityDefensePower(state, now);
  const atkPower = getCityAttackPower(state, now);

  const firstAvailableSpeedUp = (Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).find(
    (t) => (state.speedUpCards[t] ?? 0) > 0
  );

  const priorityQuest =
    QUESTS_CATALOG.find(
      (q) => !state.questClaims[q.id] && isQuestConditionMet(state, q.id)
    ) ?? QUESTS_CATALOG.find((q) => !state.questClaims[q.id]);

  const questReady = priorityQuest
    ? isQuestConditionMet(state, priorityQuest.id)
    : false;

  const activeJobsCount =
    state.buildQueue.length +
    state.researchQueue.length +
    state.trainingQueue.length +
    state.marches.length;

  const hasActiveJobs = activeJobsCount > 0;

  const panelsContent = (
    <>
      {/* Column 1: Active Operations */}
      <div className="py-1.5 lg:pl-3 flex flex-col justify-between min-h-[52px]">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="font-bold text-slate-200 flex items-center gap-1.5">
            <Hammer className="w-3.5 h-3.5 text-amber-400" />
            <span>الأعمال الجارية</span>
          </span>
          <span className="text-[10px] font-num text-slate-400">
            بناء {state.buildQueue.length}/{maxBuild} · أبحاث {state.researchQueue.length}/{maxRes}
          </span>
        </div>

        {!hasActiveJobs ? (
          <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
            <span className="truncate">لا توجد أعمال بناء أو تحركات جارية حاليًا.</span>
            <CommandButton
              variant="primary"
              size="xs"
              onClick={() => {
                setMobileExpanded(false);
                onNavigate('build');
              }}
            >
              ابدأ البناء
            </CommandButton>
          </div>
        ) : (
          <div className="space-y-1 max-h-24 lg:max-h-14 overflow-y-auto pr-0.5">
            {state.buildQueue.map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between gap-2 text-xs py-1 eci-hairline-b last:border-b-0"
              >
                <span className="text-slate-200 truncate">
                  {BUILDINGS_META[job.buildingType].name} (م {job.toLevel})
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-num text-amber-300 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDuration((job.endsAt - now) / 1000)}
                  </span>
                  {firstAvailableSpeedUp && (
                    <CommandButton
                      variant="economy"
                      size="xs"
                      icon={Zap}
                      onClick={() => onUseSpeedUp(job.id, firstAvailableSpeedUp)}
                      title={`استخدام ${SPEEDUP_CARDS_META[firstAvailableSpeedUp].name}`}
                      className="!min-h-[24px] !px-2 !py-0.5 !text-[10px]"
                    >
                      تسريع
                    </CommandButton>
                  )}
                </div>
              </div>
            ))}
            {state.researchQueue.map((rq) => {
              const tech = RESEARCH_TREE.find((t) => t.id === rq.techId);
              return (
                <div
                  key={rq.id}
                  className="flex items-center justify-between gap-2 text-xs py-1 eci-hairline-b last:border-b-0"
                >
                  <span className="text-sky-200 truncate">
                    بحث: {tech?.name ?? rq.techId} ({rq.toLevel})
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-num text-sky-300">
                      {formatDuration((rq.endsAt - now) / 1000)}
                    </span>
                    {firstAvailableSpeedUp && onUseSpeedUpResearch && (
                      <CommandButton
                        variant="economy"
                        size="xs"
                        icon={Zap}
                        onClick={() => onUseSpeedUpResearch(rq.id, firstAvailableSpeedUp)}
                        title={`استخدام ${SPEEDUP_CARDS_META[firstAvailableSpeedUp].name}`}
                        className="!min-h-[24px] !px-2 !py-0.5 !text-[10px]"
                      >
                        تسريع
                      </CommandButton>
                    )}
                  </div>
                </div>
              );
            })}
            {state.trainingQueue.map((tq) => (
              <div
                key={tq.id}
                className="flex items-center justify-between gap-2 text-xs py-1 eci-hairline-b last:border-b-0"
              >
                <span className="text-emerald-200 truncate">
                  تدريب: {tq.count - tq.completedCount} {UNITS_META[tq.unitType].name}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-num text-emerald-300">
                    {formatDuration((tq.endsAt - now) / 1000)}
                  </span>
                  {firstAvailableSpeedUp && onUseSpeedUpTraining && (
                    <CommandButton
                      variant="economy"
                      size="xs"
                      icon={Zap}
                      onClick={() => onUseSpeedUpTraining(tq.id, firstAvailableSpeedUp)}
                      title={`استخدام ${SPEEDUP_CARDS_META[firstAvailableSpeedUp].name}`}
                      className="!min-h-[24px] !px-2 !py-0.5 !text-[10px]"
                    >
                      تسريع
                    </CommandButton>
                  )}
                </div>
              </div>
            ))}
            {state.marches.map((m) => {
              const endTs =
                m.phase === 'OUTBOUND'
                  ? m.arrivalAt
                  : m.phase === 'GATHERING'
                    ? m.gatherEndsAt ?? m.returnAt
                    : m.returnAt;
              const actionWord =
                m.mission === 'player_attack'
                  ? 'هجوم نحو'
                  : m.mission === 'pve_camp'
                    ? 'غارة على'
                    : m.mission === 'gather_node'
                      ? 'حصاد في'
                      : 'استطلاع نحو';
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 text-xs py-1 eci-hairline-b last:border-b-0"
                >
                  <span className="text-amber-200 truncate">
                    {m.phase === 'OUTBOUND'
                      ? actionWord
                      : m.phase === 'GATHERING'
                        ? 'جاري الحصاد في'
                        : 'عودة من'}{' '}
                    {m.targetName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-num text-amber-300">
                      {formatDuration((endTs - now) / 1000)}
                    </span>
                    {onSpeedUpMarch && (
                      <CommandButton
                        variant="military"
                        size="xs"
                        icon={Gem}
                        onClick={() => onSpeedUpMarch(m.id, 1)}
                        title="تسريع المسيرة 1 دقيقة مقابل 50 جوهرة"
                        className="!min-h-[24px] !px-2 !py-0.5 !text-[10px]"
                      >
                        50
                      </CommandButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Column 2: City Summary */}
      <div className="py-1.5 lg:px-3 lg:border-r lg:border-slate-800/80 flex flex-col justify-between min-h-[52px]">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="font-bold text-slate-200 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-sky-400" />
            <span>ملخص المدينة</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setMobileExpanded(false);
              onNavigate('stats');
            }}
            className="text-[11px] text-sky-300 hover:text-amber-300 font-semibold inline-flex items-center gap-0.5 transition-colors"
          >
            <span>التفاصيل</span>
            <ChevronLeft className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <div className="text-[10px] text-slate-500">الإنتاج/س</div>
            <div className="font-num font-bold text-[#4ADE80] leading-tight">
              +{formatNumber(totalRate)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">الدفاع</div>
            <div className="font-num font-bold text-sky-300 leading-tight">
              {formatNumber(defPower)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">التخصص</div>
            <div className="font-bold text-amber-300 truncate leading-tight">
              {state.specialization
                ? SPECIALIZATIONS[state.specialization].name
                : atkPower > 0
                  ? `هجوم ${atkPower}`
                  : 'التأسيس'}
            </div>
          </div>
        </div>
      </div>

      {/* Column 3: Priority Mission */}
      <div className="py-1.5 lg:pr-3 lg:border-r lg:border-slate-800/80 flex flex-col justify-between min-h-[52px]">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="font-bold text-slate-200 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>المهمة التالية</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setMobileExpanded(false);
              onNavigate('quests');
            }}
            className="text-[11px] text-amber-300 hover:text-amber-200 font-semibold inline-flex items-center gap-0.5 transition-colors"
          >
            <span>كل المهام</span>
            <ChevronLeft className="w-3 h-3" />
          </button>
        </div>

        {priorityQuest ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-100 truncate leading-tight">
                {priorityQuest.title}
              </div>
              <div className="text-[10px] text-slate-400 truncate leading-tight">
                {priorityQuest.description}
              </div>
            </div>
            {questReady ? (
              <CommandButton
                variant="economy"
                size="xs"
                onClick={() => onClaimQuest(priorityQuest.id)}
              >
                استلام
              </CommandButton>
            ) : (
              <Bot className="w-4 h-4 text-sky-400 shrink-0" />
            )}
          </div>
        ) : (
          <div className="text-[11px] text-[#4ADE80] truncate">
            أنجزت جميع المهام المتاحة حاليًا.
          </div>
        )}
      </div>
    </>
  );

  return (
    <footer className="w-full bg-[#060D1A]/98 eci-hairline-t px-2.5 sm:px-4 landscape-phone:px-2 py-1 pb-safe landscape-phone:py-0.5 landscape-phone:pb-0.5 shrink-0 z-30 relative">
      {/* Mobile, Tablet & Landscape Phone (< lg or landscape-phone): Compact 1-row bar with expandable drawer */}
      <div className="lg:hidden landscape-phone:block">
        {mobileExpanded && (
          <>
            <div
              onClick={() => setMobileExpanded(false)}
              className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs"
            />
            <div className="fixed inset-x-2.5 bottom-12 landscape-phone:bottom-9 z-40 rounded-md eci-surface-elevated p-3 landscape-phone:p-2.5 space-y-2.5 max-h-[64dvh] landscape-phone:max-h-[calc(100dvh-76px)] overflow-y-auto">
              <div className="flex items-center justify-between pb-1.5 eci-hairline-b">
                <span className="text-xs font-bold text-amber-300">
                  لوحة العمليات والملخص السريع
                </span>
                <CommandButton
                  variant="secondary"
                  size="xs"
                  icon={ChevronDown}
                  onClick={() => setMobileExpanded(false)}
                >
                  إغلاق
                </CommandButton>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 landscape-phone:grid-cols-3 gap-3 landscape-phone:gap-2 divide-y sm:divide-y-0 landscape-phone:divide-y-0 divide-slate-800/80">
                {panelsContent}
              </div>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-2 landscape-phone:gap-1.5">
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="h-9 landscape-phone:h-7 flex items-center gap-2 landscape-phone:gap-1.5 px-2.5 landscape-phone:px-2 rounded bg-[#0A1426] border border-slate-800 text-xs landscape-phone:text-[11px] text-slate-200 min-w-0 flex-1"
          >
            <Hammer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-bold truncate">
              {hasActiveJobs
                ? `العمليات الجارية (${activeJobsCount})`
                : 'ملخص المدينة والعمليات'}
            </span>
            <span className="hidden xs:inline landscape-phone:inline text-[11px] font-num text-[#4ADE80] shrink-0">
              +{formatNumber(totalRate)}/س
            </span>
            <span className="hidden landscape-phone:inline text-[10px] font-num text-sky-300 shrink-0">
              · دفاع {formatNumber(defPower)}
            </span>
            {mobileExpanded ? (
              <ChevronDown className="w-4 h-4 text-slate-400 mr-auto shrink-0" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-400 mr-auto shrink-0" />
            )}
          </button>

          {priorityQuest && questReady ? (
            <CommandButton
              variant="economy"
              size="sm"
              icon={Target}
              onClick={() => onClaimQuest(priorityQuest.id)}
              className="landscape-phone:!min-h-[28px] landscape-phone:!py-0.5 landscape-phone:!px-2.5 landscape-phone:!text-[11px]"
            >
              استلام
            </CommandButton>
          ) : (
            <CommandButton
              variant="primary"
              size="sm"
              onClick={() => onNavigate('build')}
              className="landscape-phone:!min-h-[28px] landscape-phone:!py-0.5 landscape-phone:!px-2.5 landscape-phone:!text-[11px]"
            >
              البناء
            </CommandButton>
          )}
        </div>
      </div>

      {/* Desktop (lg+ & non-landscape-phone): Collapsible 3-column hairline-divided command dock */}
      <div className="hidden lg:block landscape-phone:hidden">
        {desktopMinimized ? (
          <div className="flex items-center justify-between py-0.5 text-xs">
            <div className="flex items-center gap-4 text-slate-300">
              <span className="font-bold text-amber-300 inline-flex items-center gap-1.5">
                <Hammer className="w-3.5 h-3.5" />
                العمليات: <span className="font-num">{activeJobsCount}</span>
              </span>
              <span className="eci-divider-v h-3.5" />
              <span className="font-num text-[#4ADE80]">+{formatNumber(totalRate)}/س</span>
              <span className="eci-divider-v h-3.5" />
              <span className="font-num text-sky-300">دفاع {formatNumber(defPower)}</span>
              {priorityQuest && (
                <>
                  <span className="eci-divider-v h-3.5" />
                  <span className="text-slate-400 truncate max-w-xs">
                    المهمة: {priorityQuest.title}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDesktopMinimized(false)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300 transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>إظهار الشريط</span>
            </button>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <div className="flex-1 grid grid-cols-3 gap-0">{panelsContent}</div>
            <button
              type="button"
              onClick={() => setDesktopMinimized(true)}
              className="mt-1 p-1 rounded text-slate-500 hover:text-amber-300 hover:bg-[#0F1D35] transition-colors shrink-0"
              title="تصغير الشريط السفلي لتوسيع الخريطة"
              aria-label="تصغير الشريط السفلي"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </footer>
  );
};
