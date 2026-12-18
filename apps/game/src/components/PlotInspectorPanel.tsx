import React, { useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  Clock,
  Flame,
  Gem,
  HeartPulse,
  Lock,
  Ship,
  Shield,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ALLIANCE_CENTER_UPGRADE_TABLE,
  BUILDINGS_META,
  BuildingType,
  canAfford,
  CITY_PLOTS,
  formatDuration,
  formatDurationArabic,
  formatNumber,
  FORTIFICATION_DEFENSE_POINTS,
  GameState,
  getExposedExcessResources,
  getHospitalCapacity,
  getInstantFinishBuildCost,
  getMainBuildingLevel,
  getMaxBuildSlots,
  getNextBuildingUpgradeSpec,
  getProtectedWarehouseCapacity,
  getTotalGems,
  getTotalWoundedUnits,
  getUnitHealCost,
  getUnitHealTimeSec,
  HOSPITAL_UPGRADE_TABLE,
  MARITIME_VESSELS_META,
  OFFSHORE_RIG_UPGRADE_TABLE,
  PRODUCTION_RATES_PER_HOUR,
  SEAPORT_UPGRADE_TABLE,
  SPECIALIZATIONS,
  SpecializationId,
  SPEEDUP_CARDS_META,
  SpeedUpTierId,
  UNITS_META,
  UnitType,
  WAREHOUSE_CAPACITIES,
} from '@enginora/shared';
import { BuildingArtPreview } from './BuildingArtPreview';
import {
  CommandButton,
  CommandDivider,
  CommandGroup,
  CommandMetricRow,
  CommandStatusTag,
  ResourceCostRow,
} from './PanelPrimitives';

interface PlotInspectorPanelProps {
  state: GameState;
  plotId: string;
  now: number;
  onClose: () => void;
  onBuildNew: (plotId: string, type: BuildingType) => void;
  onUpgrade: (buildingId: string) => void;
  onUseSpeedUp: (queueId: string, tierId: SpeedUpTierId) => void;
  onInstantFinishBuild?: (queueId: string) => void;
  onSelectSpecialization: (specId: SpecializationId) => void;
  onBuildNavalVessel: (vesselType: 'cargo_ship' | 'survey_vessel') => void;
  onDispatchMaritimeTrade: () => void;
  onDispatchOffshoreSurvey: () => void;
  onStartHealUnits?: (unitType: UnitType, count: number) => void;
  onUseSpeedUpHealing?: (queueId: string, tierId: SpeedUpTierId) => void;
}

const BUILDABLE_TYPES: BuildingType[] = [
  'farm',
  'sawmill',
  'iron_mine',
  'hospital',
  'alliance_center',
  'research_center',
  'barracks',
];

export const PlotInspectorPanel: React.FC<PlotInspectorPanelProps> = ({
  state,
  plotId,
  now,
  onClose,
  onBuildNew,
  onUpgrade,
  onUseSpeedUp,
  onInstantFinishBuild,
  onSelectSpecialization,
  onBuildNavalVessel,
  onDispatchMaritimeTrade,
  onDispatchOffshoreSurvey,
  onStartHealUnits,
  onUseSpeedUpHealing,
}) => {
  const [confirmInstantId, setConfirmInstantId] = useState<string | null>(null);
  const [healCounts, setHealCounts] = useState<Record<UnitType, number>>({
    infantry: 1,
    tank: 1,
    aircraft: 1,
    scout: 1,
  });

  const plot = CITY_PLOTS.find((p) => p.id === plotId);
  if (!plot) return null;

  const building = state.buildings.find((b) => b.plotId === plotId);
  const hqLv = getMainBuildingLevel(state);
  const maxSlots = getMaxBuildSlots(state);
  const slotsFull = state.buildQueue.length >= maxSlots;

  // Empty buildable plot
  if (!building || building.status === 'EMPTY') {
    const isWallPlot = plot.fixedType === 'fortifications';
    const typesToShow: BuildingType[] = isWallPlot
      ? ['fortifications']
      : plot.isCoastal
        ? [plot.suggestedType ?? 'seaport']
        : plot.suggestedType
          ? [
              plot.suggestedType,
              ...BUILDABLE_TYPES.filter((t) => t !== plot.suggestedType),
            ]
          : BUILDABLE_TYPES;

    return (
      <aside className="w-full lg:w-[375px] landscape-phone:w-[272px] shrink-0 eci-surface-elevated border-t lg:border-t-0 lg:border-r landscape-phone:border-t-0 landscape-phone:border-r border-slate-800 rounded-t-xl lg:rounded-none landscape-phone:rounded-none max-h-[82dvh] lg:max-h-full landscape-phone:max-h-full lg:h-full landscape-phone:h-full flex flex-col overflow-hidden">
        <div className="lg:hidden landscape-phone:hidden w-12 h-1 rounded bg-slate-600/80 mx-auto mt-2 shrink-0" />
        <div className="flex items-center justify-between px-4 py-3 landscape-phone:px-3 landscape-phone:py-2 eci-hairline-b shrink-0">
          <div>
            <h3 className="text-sm landscape-phone:text-xs font-bold text-slate-100">
              {isWallPlot
                ? 'التحصينات الدفاعية'
                : plot.isCoastal
                  ? 'موقع بحري تفاعلي'
                  : 'موقع بناء جديد'}
            </h3>
            <p className="text-[11px] landscape-phone:text-[10px] text-slate-400">
              {plot.districtName} · متاح للبناء
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 landscape-phone:w-7 landscape-phone:h-7 flex items-center justify-center rounded hover:bg-[#152542] text-slate-400 hover:text-slate-100"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 landscape-phone:p-3 divide-y divide-slate-800/85 overflow-y-auto flex-1">
          {slotsFull && (
            <div className="pb-3 mb-1 text-xs text-amber-300">
              خانات البناء ممتلئة حاليًا ({state.buildQueue.length}/{maxSlots}). انتظر انتهاء عملية جارية أو استخدم بطاقة تسريع.
            </div>
          )}

          {typesToShow.map((type, idx) => {
            const meta = BUILDINGS_META[type];
            const existingCount = state.buildings.filter((b) => b.type === type).length;
            const reachedLimit = !meta.allowMultiple
              ? existingCount >= 1
              : existingCount >= meta.maxInstances;

            const spec = getNextBuildingUpgradeSpec(state, type, 0);
            const hqLocked = hqLv < meta.minHqToBuild;
            const affordable = canAfford(state.resources, spec.cost);
            const canBuild =
              !slotsFull && !reachedLimit && !hqLocked && spec.canUpgrade && affordable;

            return (
              <div
                key={type}
                className={`${idx > 0 ? 'pt-3.5' : ''} pb-3.5 last:pb-0 space-y-2.5`}
              >
                <div className="flex items-start gap-3">
                  <BuildingArtPreview
                    type={type}
                    adminConfig={state.adminConfig}
                    className="w-20 aspect-[4/3] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-bold text-slate-100">
                        {meta.name}
                      </div>
                      {meta.allowMultiple && (
                        <CommandStatusTag tone="neutral">
                          <span className="font-num">{existingCount}/{meta.maxInstances}</span>
                        </CommandStatusTag>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      {meta.shortDesc}
                    </div>
                  </div>
                </div>

                <ResourceCostRow
                  cost={spec.cost}
                  currentResources={state.resources}
                  durationSec={spec.durationSec}
                />

                {(hqLocked || reachedLimit || !spec.canUpgrade) && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-300">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {reachedLimit
                        ? 'مبني بالفعل في المدينة'
                        : hqLocked
                          ? `يفتح عند المبنى الرئيسي مستوى ${meta.minHqToBuild}`
                          : spec.lockReasons[0]}
                    </span>
                  </div>
                )}

                <CommandButton
                  variant={canBuild ? 'primary' : 'disabled'}
                  size="md"
                  fullWidth
                  disabled={!canBuild}
                  onClick={() => onBuildNew(plot.id, type)}
                >
                  {reachedLimit
                    ? 'موجود في المدينة'
                    : hqLocked
                      ? `يفتح عند المبنى الرئيسي ${meta.minHqToBuild}`
                      : !affordable
                        ? 'الموارد غير كافية'
                        : slotsFull
                          ? 'خانات البناء ممتلئة'
                          : `إنشاء ${meta.name}`}
                </CommandButton>
              </div>
            );
          })}
        </div>
      </aside>
    );
  }

  const meta = BUILDINGS_META[building.type];
  const queueJob = state.buildQueue.find((q) => q.buildingId === building.id);
  const nextSpec = getNextBuildingUpgradeSpec(state, building.type, building.level);
  const affordable = canAfford(state.resources, nextSpec.cost);
  const isMaxLevel = building.level >= meta.maxLevel;
  const isBusy = building.status === 'CONSTRUCTING' || building.status === 'UPGRADING';
  const canUpgrade =
    !isBusy && !isMaxLevel && !slotsFull && nextSpec.canUpgrade && affordable;

  const ownedSpeedUps = (Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).filter(
    (tier) => (state.speedUpCards[tier] ?? 0) > 0
  );

  const renderBuildingStats = () => {
    if (
      building.type === 'farm' ||
      building.type === 'sawmill' ||
      building.type === 'iron_mine'
    ) {
      const currRate = PRODUCTION_RATES_PER_HOUR[building.level] ?? 0;
      const nextRate = PRODUCTION_RATES_PER_HOUR[building.level + 1];
      return (
        <CommandGroup title="معدلات الإنتاج">
          <CommandMetricRow label="الإنتاج الأساسي الحالي" value={`${currRate} / ساعة`} valueTone="economy" />
          {nextRate !== undefined && (
            <CommandMetricRow
              label={`بعد الترقية (مستوى ${building.level + 1})`}
              value={`+${nextRate} / ساعة`}
              valueTone="gold"
            />
          )}
        </CommandGroup>
      );
    }

    if (building.type === 'warehouse') {
      const currCap = getProtectedWarehouseCapacity(state);
      const nextCap = WAREHOUSE_CAPACITIES[building.level + 1];
      const { excessTotal, maxLootablePerAttack } = getExposedExcessResources(state);
      return (
        <CommandGroup title="سعة الحماية والتخزين">
          <CommandMetricRow
            label="السعة المحمية من النهب"
            value={formatNumber(currCap)}
            valueTone="royal"
          />
          {nextCap !== undefined && (
            <CommandMetricRow
              label={`سعة الحماية بالمستوى ${building.level + 1}`}
              value={formatNumber(nextCap)}
              valueTone="gold"
            />
          )}
          {excessTotal > 0 && (
            <CommandMetricRow
              label="فائض مكشوف حاليًا (معرّض حتى 50% نهب)"
              value={`${formatNumber(excessTotal)} (حد النهب ${formatNumber(maxLootablePerAttack)})`}
              valueTone="danger"
            />
          )}
          <p className="text-[11px] text-slate-400 pt-2 leading-relaxed">
            الإنتاج والغارات والمهام والسوق لا تتوقف أبدًا؛ المخزن يحمي مواردك حتى سعته فقط، وما يزيد عن ذلك يكون عرضة لنهب حتى 50% عند الهجوم.
          </p>
        </CommandGroup>
      );
    }

    if (building.type === 'fortifications') {
      const currDef = FORTIFICATION_DEFENSE_POINTS[building.level] ?? 0;
      const nextDef = FORTIFICATION_DEFENSE_POINTS[building.level + 1];
      return (
        <CommandGroup title="التحصينات الدفاعية" icon={Shield}>
          <CommandMetricRow label="نقاط التحصين الحالية" value={`+${currDef} دفاع`} valueTone="royal" />
          {nextDef !== undefined && (
            <CommandMetricRow
              label={`عند المستوى ${building.level + 1}`}
              value={`+${nextDef} دفاع`}
              valueTone="gold"
            />
          )}
        </CommandGroup>
      );
    }

    if (building.type === 'hospital') {
      const currCap = getHospitalCapacity(state);
      const nextCap = HOSPITAL_UPGRADE_TABLE.find(
        (r) => r.level === building.level + 1
      )?.capacity;
      const totalWounded = getTotalWoundedUnits(state);
      const wounded = state.woundedUnits ?? { infantry: 0, tank: 0, aircraft: 0, scout: 0 };
      const healingQueue = state.healingQueue ?? [];
      const unitOrder: UnitType[] = ['infantry', 'tank', 'aircraft', 'scout'];

      return (
        <div className="space-y-4">
          <CommandGroup title="سعة المستشفى" icon={HeartPulse}>
            <CommandMetricRow
              label="الأسرة المشغولة / الإجمالية"
              value={`${formatNumber(totalWounded)} / ${formatNumber(currCap)} سرير`}
              valueTone="economy"
            />
            {nextCap !== undefined && (
              <CommandMetricRow
                label={`عند المستوى ${building.level + 1}`}
                value={`${formatNumber(nextCap)} سرير`}
                valueTone="gold"
              />
            )}
            <p className="text-[11px] text-slate-400 pt-2 leading-relaxed">
              تستقبل الأسرة الجرحى العائدين من المعارك الميدانية لعلاجهم بتكلفة أقل من التدريب الجديد.
            </p>
          </CommandGroup>

          {building.level > 0 && (
            <CommandGroup
              title="قسم الطوارئ وعلاج الجرحى"
              icon={HeartPulse}
              rightSlot={<CommandStatusTag tone={totalWounded > 0 ? 'danger' : 'neutral'}>{totalWounded} جريح</CommandStatusTag>}
            >
              {totalWounded === 0 ? (
                <div className="text-[11px] text-slate-400 py-1">
                  لا توجد وحدات مصابة حاليًا في المستشفى.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {unitOrder.map((uType) => {
                    const availWounded = wounded[uType] ?? 0;
                    if (availWounded <= 0) return null;
                    const chosen = Math.max(1, Math.min(availWounded, healCounts[uType] ?? 1));
                    const cost = getUnitHealCost(uType, chosen);
                    const durationSec = getUnitHealTimeSec(state, uType) * chosen;
                    const isHealAffordable = canAfford(state.resources, cost);

                    return (
                      <div key={uType} className="py-2.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-100">
                            {UNITS_META[uType].name}
                          </span>
                          <span className="text-[11px] font-num text-rose-300">
                            مصاب: {formatNumber(availWounded)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={availWounded}
                            value={chosen}
                            onChange={(e) =>
                              setHealCounts((prev) => ({
                                ...prev,
                                [uType]: Math.max(1, Math.min(availWounded, Number(e.target.value) || 1)),
                              }))
                            }
                            className="w-20 min-h-[38px] px-2 rounded bg-[#070E1C] border border-slate-700 text-xs font-num text-white text-center"
                          />
                          <CommandButton
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setHealCounts((prev) => ({ ...prev, [uType]: availWounded }))
                            }
                          >
                            الكل
                          </CommandButton>
                          <CommandButton
                            variant={isHealAffordable && onStartHealUnits ? 'economy' : 'disabled'}
                            size="sm"
                            className="flex-1"
                            disabled={!isHealAffordable || !onStartHealUnits}
                            onClick={() => onStartHealUnits?.(uType, chosen)}
                          >
                            بدء العلاج
                          </CommandButton>
                        </div>
                        <ResourceCostRow
                          cost={cost}
                          currentResources={state.resources}
                          durationSec={durationSec}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {healingQueue.length > 0 && (
                <div className="space-y-2 pt-3 eci-hairline-t mt-2">
                  <div className="text-[11px] font-bold text-emerald-300">
                    عمليات العلاج الجارية ({healingQueue.length})
                  </div>
                  {healingQueue.map((hq) => (
                    <div
                      key={hq.id}
                      className="p-2.5 rounded eci-surface-inset space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-200">
                          علاج {hq.count - hq.completedCount} {UNITS_META[hq.unitType].name}
                        </span>
                        <span className="font-num font-bold text-emerald-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDuration((hq.endsAt - now) / 1000)}
                        </span>
                      </div>
                      {ownedSpeedUps.length > 0 && onUseSpeedUpHealing && (
                        <div className="flex flex-wrap items-center gap-1 pt-1 eci-hairline-t">
                          <Zap className="w-3 h-3 text-amber-400 shrink-0" />
                          {ownedSpeedUps.map((tier) => (
                            <CommandButton
                              key={tier}
                              variant="economy"
                              size="xs"
                              onClick={() => onUseSpeedUpHealing(hq.id, tier)}
                            >
                              {SPEEDUP_CARDS_META[tier].name} ({state.speedUpCards[tier]})
                            </CommandButton>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CommandGroup>
          )}
        </div>
      );
    }

    if (building.type === 'alliance_center') {
      const currSlots =
        ALLIANCE_CENTER_UPGRADE_TABLE.find((r) => r.level === building.level)
          ?.embassySlots ?? 0;
      const nextSlots = ALLIANCE_CENTER_UPGRADE_TABLE.find(
        (r) => r.level === building.level + 1
      )?.embassySlots;
      return (
        <CommandGroup title="التنسيق والبعثات">
          <CommandMetricRow label="مكاتب الوفود والتنسيق" value={`${currSlots} بعثات`} valueTone="royal" />
          {nextSlots !== undefined && (
            <CommandMetricRow
              label={`بعد الترقية (مستوى ${building.level + 1})`}
              value={`${nextSlots} بعثات`}
              valueTone="gold"
            />
          )}
        </CommandGroup>
      );
    }

    if (building.type === 'seaport') {
      const currRow = SEAPORT_UPGRADE_TABLE.find((r) => r.level === building.level);
      const nextRow = SEAPORT_UPGRADE_TABLE.find((r) => r.level === building.level + 1);
      const activeTrade = state.maritime.activeExpeditions.find(
        (e) => e.kind === 'maritime_trade'
      );
      const cargoMeta = MARITIME_VESSELS_META.cargo_ship;
      const canBuildShip = canAfford(state.resources, cargoMeta.cost);

      return (
        <div className="space-y-4">
          <CommandGroup title="سعة الميناء والخصومات" icon={Anchor}>
            <CommandMetricRow label="سعة الأسطول بالميناء" value={`${currRow?.maxFleet ?? 0} سفن`} valueTone="royal" />
            <CommandMetricRow label="خصم رسوم الشحن البحري" value={`${currRow?.tradeFeeDiscountPct ?? 0}%`} valueTone="economy" />
            {nextRow && (
              <CommandMetricRow
                label={`عند المستوى ${building.level + 1}`}
                value={`${nextRow.maxFleet} سفن · خصم ${nextRow.tradeFeeDiscountPct}%`}
                valueTone="gold"
              />
            )}
          </CommandGroup>

          {building.level > 0 && (
            <CommandGroup
              title="أسطول التجارة البحرية"
              icon={Ship}
              rightSlot={<CommandStatusTag tone="gold">{state.maritime.cargoShips} سفينة شحن</CommandStatusTag>}
            >
              <div className="space-y-2.5 text-xs">
                <div className="text-[11px] text-slate-400">
                  تكلفة سفينة الشحن: {cargoMeta.cost.wheat} قمح · {cargoMeta.cost.wood} خشب · {cargoMeta.cost.iron} حديد
                </div>
                <CommandButton
                  variant={canBuildShip ? 'primary' : 'disabled'}
                  size="md"
                  fullWidth
                  icon={Ship}
                  disabled={!canBuildShip}
                  onClick={() => onBuildNavalVessel('cargo_ship')}
                >
                  بناء سفينة شحن تجارية
                </CommandButton>

                {activeTrade ? (
                  <div className="p-2.5 rounded eci-surface-inset flex items-center justify-between">
                    <span className="text-sky-200">{activeTrade.title}</span>
                    <span className="font-num font-bold text-amber-300">
                      {formatDuration((activeTrade.endsAt - now) / 1000)}
                    </span>
                  </div>
                ) : (
                  <CommandButton
                    variant={state.maritime.cargoShips >= 1 ? 'economy' : 'disabled'}
                    size="md"
                    fullWidth
                    disabled={state.maritime.cargoShips < 1}
                    onClick={onDispatchMaritimeTrade}
                  >
                    إطلاق قافلة تجارة بحرية (عائد موارد + رصيد تجارة)
                  </CommandButton>
                )}
              </div>
            </CommandGroup>
          )}
        </div>
      );
    }

    if (building.type === 'offshore_rig') {
      const currRow = OFFSHORE_RIG_UPGRADE_TABLE.find((r) => r.level === building.level);
      const activeSurvey = state.maritime.activeExpeditions.find(
        (e) => e.kind === 'offshore_survey'
      );
      const surveyMeta = MARITIME_VESSELS_META.survey_vessel;
      const canBuildSurvey = canAfford(state.resources, surveyMeta.cost);

      return (
        <div className="space-y-4">
          <CommandGroup title="ثروات النفط والغاز" icon={Flame}>
            <CommandMetricRow label="آبار النفط البحرية المكتشفة" value={`${state.maritime.discoveredOilWells} بئر`} valueTone="gold" />
            <CommandMetricRow label="حقول الغاز الطبيعي البحرية" value={`${state.maritime.discoveredGasFields} حقل`} valueTone="royal" />
            <CommandMetricRow
              label="المخزون النفطي / الغاز"
              value={`${formatNumber(state.maritime.crudeOilStock)} نفط · ${formatNumber(state.maritime.naturalGasStock)} غاز`}
              valueTone="economy"
            />
            {currRow && (
              <CommandMetricRow
                label={`عائد البعثة للمستوى ${building.level}`}
                value={`+${currRow.oilYieldPerSurvey} نفط / +${currRow.gasYieldPerSurvey} غاز`}
              />
            )}
          </CommandGroup>

          {building.level > 0 && (
            <CommandGroup
              title="أسطول التنقيب والمسح السيزمي"
              icon={Ship}
              rightSlot={<CommandStatusTag tone="royal">{state.maritime.surveyVessels} سفينة مسح</CommandStatusTag>}
            >
              <div className="space-y-2.5 text-xs">
                <div className="text-[11px] text-slate-400">
                  تكلفة سفينة المسح: {surveyMeta.cost.wheat} قمح · {surveyMeta.cost.wood} خشب · {surveyMeta.cost.iron} حديد
                </div>
                <CommandButton
                  variant={canBuildSurvey ? 'primary' : 'disabled'}
                  size="md"
                  fullWidth
                  icon={Ship}
                  disabled={!canBuildSurvey}
                  onClick={() => onBuildNavalVessel('survey_vessel')}
                >
                  بناء سفينة مسح وتنقيب بحري
                </CommandButton>

                {activeSurvey ? (
                  <div className="p-2.5 rounded eci-surface-inset flex items-center justify-between">
                    <span className="text-amber-200">{activeSurvey.title}</span>
                    <span className="font-num font-bold text-sky-300">
                      {formatDuration((activeSurvey.endsAt - now) / 1000)}
                    </span>
                  </div>
                ) : (
                  <CommandButton
                    variant={state.maritime.surveyVessels >= 1 ? 'economy' : 'disabled'}
                    size="md"
                    fullWidth
                    disabled={state.maritime.surveyVessels < 1}
                    onClick={onDispatchOffshoreSurvey}
                  >
                    إرسال بعثة استكشاف آبار نفط وغاز
                  </CommandButton>
                )}
              </div>
            </CommandGroup>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <aside className="w-full lg:w-[375px] landscape-phone:w-[272px] shrink-0 eci-surface-elevated border-t lg:border-t-0 lg:border-r landscape-phone:border-t-0 landscape-phone:border-r border-slate-800 rounded-t-xl lg:rounded-none landscape-phone:rounded-none max-h-[82dvh] lg:max-h-full landscape-phone:max-h-full lg:h-full landscape-phone:h-full flex flex-col overflow-hidden">
      <div className="lg:hidden landscape-phone:hidden w-12 h-1 rounded bg-slate-600/80 mx-auto mt-2 shrink-0" />
      <div className="flex items-center justify-between px-4 py-3 landscape-phone:px-3 landscape-phone:py-2 eci-hairline-b shrink-0">
        <div>
          <h3 className="text-sm landscape-phone:text-xs font-bold text-slate-100">
            {meta.name} · مستوى <span className="font-num text-amber-300">{building.level}</span>
          </h3>
          <p className="text-[11px] landscape-phone:text-[10px] text-slate-400">{plot.districtName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 landscape-phone:w-7 landscape-phone:h-7 flex items-center justify-center rounded hover:bg-[#152542] text-slate-400 hover:text-slate-100"
          aria-label="إغلاق"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 landscape-phone:p-3 space-y-4 landscape-phone:space-y-3 overflow-y-auto flex-1">
        <BuildingArtPreview
          type={building.type}
          adminConfig={state.adminConfig}
          className="aspect-[4/3] landscape-phone:aspect-[16/9] w-full"
        />
        <p className="text-xs text-slate-300 leading-relaxed">{meta.shortDesc}</p>

        {renderBuildingStats()}

        {/* Active Construction / Upgrade Progress + Speed-up Cards */}
        {isBusy && queueJob && (
          <CommandGroup
            title={
              building.status === 'CONSTRUCTING'
                ? 'قيد الإنشاء (مستوى 1)'
                : `قيد التطوير إلى المستوى ${queueJob.toLevel}`
            }
            icon={Clock}
            rightSlot={
              <span className="font-num font-bold text-xs text-amber-300">
                {formatDuration((queueJob.endsAt - now) / 1000)}
              </span>
            }
          >
            <div className="space-y-3">
              <div className="w-full h-1.5 rounded-sm bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#D4A338] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      ((now - queueJob.startedAt) /
                        Math.max(1, queueJob.endsAt - queueJob.startedAt)) *
                        100
                    )}%`,
                  }}
                />
              </div>

              {ownedSpeedUps.length > 0 && (
                <div className="space-y-1.5 pt-2 eci-hairline-t">
                  <div className="text-[11px] text-slate-300 font-semibold flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>بطاقات التسريع المتوفرة:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ownedSpeedUps.map((tier) => (
                      <CommandButton
                        key={tier}
                        variant="economy"
                        size="xs"
                        onClick={() => onUseSpeedUp(queueJob.id, tier)}
                      >
                        {SPEEDUP_CARDS_META[tier].name} ({state.speedUpCards[tier]})
                      </CommandButton>
                    ))}
                  </div>
                </div>
              )}

              {/* Instant Finish Build Job with ENGINORA GEMS + Pre-Confirm Dialog */}
              {onInstantFinishBuild && (() => {
                const { remainingMinutes, gemCost } = getInstantFinishBuildCost(
                  queueJob,
                  now,
                  state.adminConfig
                );
                const hasEnoughGems = getTotalGems(state) >= gemCost;
                const isConfirming = confirmInstantId === queueJob.id;

                return (
                  <div className="pt-2 eci-hairline-t space-y-2">
                    {isConfirming ? (
                      <div className="p-2.5 rounded eci-surface-inset border border-amber-400/50 space-y-2">
                        <div className="text-[11px] text-amber-200 leading-relaxed">
                          تأكيد الإنهاء الفوري للترقية خلال{' '}
                          <span className="font-num font-bold">{Math.ceil(remainingMinutes)}</span> دقيقة متبقية مقابل{' '}
                          <span className="font-num font-bold text-amber-300">{formatNumber(gemCost)}</span> جوهرة؟
                        </div>
                        <div className="flex items-center gap-2">
                          <CommandButton
                            variant={hasEnoughGems ? 'economy' : 'disabled'}
                            size="sm"
                            className="flex-1"
                            disabled={!hasEnoughGems}
                            onClick={() => {
                              onInstantFinishBuild(queueJob.id);
                              setConfirmInstantId(null);
                            }}
                          >
                            تأكيد الخصم ({formatNumber(gemCost)})
                          </CommandButton>
                          <CommandButton
                            variant="secondary"
                            size="sm"
                            onClick={() => setConfirmInstantId(null)}
                          >
                            إلغاء
                          </CommandButton>
                        </div>
                      </div>
                    ) : (
                      <CommandButton
                        variant={hasEnoughGems ? 'secondary' : 'disabled'}
                        size="sm"
                        fullWidth
                        icon={Gem}
                        disabled={!hasEnoughGems}
                        onClick={() => setConfirmInstantId(queueJob.id)}
                      >
                        إنهاء فوري بالجواهر ({formatNumber(gemCost)} جوهرة)
                      </CommandButton>
                    )}
                  </div>
                );
              })()}
            </div>
          </CommandGroup>
        )}

        {/* Specialization Selection inside Main Building when level >= 5 */}
        {building.type === 'hq' && hqLv >= 5 && !state.specialization && (
          <CommandGroup title="اختيار التخصص الرئيسي (مستوى 5)" icon={Sparkles}>
            <div className="space-y-2.5">
              <p className="text-xs text-slate-300 leading-relaxed">
                اختر تخصص مدينتك الرئيسي. يحتفظ التخصص بإنتاج القمح والخشب والحديد ويفتح مسار أبحاثك ومنتجاتك المستقبلية.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(SPECIALIZATIONS) as SpecializationId[]).map((sid) => {
                  const sp = SPECIALIZATIONS[sid];
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => onSelectSpecialization(sid)}
                      className="p-2.5 rounded eci-surface-inset hover:border-amber-400 text-right transition-colors"
                    >
                      <div className="text-xs font-bold text-amber-300">{sp.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                        {sp.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CommandGroup>
        )}

        {/* Upgrade Action Section */}
        {!isBusy && (
          <>
            <CommandDivider label="الترقية والتطوير" />
            <div className="space-y-3">
              {isMaxLevel ? (
                <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>وصل المبنى إلى أقصى مستوى متاح في هذه المرحلة ({meta.maxLevel}).</span>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">
                      الترقية إلى المستوى {nextSpec.nextLevel}
                    </span>
                    <span className="text-slate-400 font-num">
                      {formatDurationArabic(nextSpec.durationSec)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-0 eci-surface-inset rounded divide-x divide-x-reverse divide-slate-800 text-xs font-num text-center py-2">
                    <div className="px-2">
                      <div className="text-[10px] text-slate-400">قمح</div>
                      <div className={state.resources.wheat >= nextSpec.cost.wheat ? 'text-amber-300 font-bold' : 'text-rose-400 font-bold'}>
                        {formatNumber(nextSpec.cost.wheat)}
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[10px] text-slate-400">خشب</div>
                      <div className={state.resources.wood >= nextSpec.cost.wood ? 'text-emerald-300 font-bold' : 'text-rose-400 font-bold'}>
                        {formatNumber(nextSpec.cost.wood)}
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[10px] text-slate-400">حديد</div>
                      <div className={state.resources.iron >= nextSpec.cost.iron ? 'text-sky-300 font-bold' : 'text-rose-400 font-bold'}>
                        {formatNumber(nextSpec.cost.iron)}
                      </div>
                    </div>
                  </div>

                  {!nextSpec.canUpgrade && nextSpec.lockReasons.length > 0 && (
                    <div className="p-2.5 rounded eci-surface-inset border border-amber-500/30 space-y-1">
                      <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" />
                        <span>متطلبات الترقية غير المكتملة:</span>
                      </div>
                      {nextSpec.lockReasons.map((reason, idx) => (
                        <div key={idx} className="text-[11px] text-slate-300">
                          · {reason}
                        </div>
                      ))}
                    </div>
                  )}

                  <CommandButton
                    variant={canUpgrade ? 'primary' : 'disabled'}
                    size="md"
                    fullWidth
                    icon={Wrench}
                    disabled={!canUpgrade}
                    onClick={() => onUpgrade(building.id)}
                  >
                    {slotsFull
                      ? 'خانات البناء ممتلئة'
                      : !nextSpec.canUpgrade
                        ? 'استكمل المتطلبات أولًا'
                        : !affordable
                          ? 'الموارد غير كافية'
                          : `ترقية إلى المستوى ${nextSpec.nextLevel}`}
                  </CommandButton>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
