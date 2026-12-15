import React, { useState } from 'react';
import {
  Anchor,
  Binoculars,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Crosshair,
  FlaskConical,
  Flame,
  Gem,
  HeartPulse,
  Lock,
  Navigation,
  OctagonX,
  Pickaxe,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sprout,
  Swords,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  canAfford,
  formatDuration,
  formatNumber,
  FORTIFICATION_DEFENSE_POINTS,
  GameState,
  getBarracksLevel,
  getCityAttackPower,
  getCityDefensePower,
  getFortificationLevel,
  getHospitalCapacity,
  getMainBuildingLevel,
  getMaxResearchSlots,
  getReconRevealPct,
  getResearchCenterLevel,
  getTotalWoundedUnits,
  isAttackBoostActive,
  isDefenseBoostActive,
  RESEARCH_TREE,
  SPECIALIZATIONS,
  SPEEDUP_CARDS_META,
  SpeedUpTierId,
  UNITS_META,
  UnitType,
} from '@enginora/shared';
import {
  CommandButton,
  CommandButtonVariant,
  CommandGroup,
  CommandStatusTag,
  PanelHeader,
  ResourceCostRow,
} from './PanelPrimitives';

interface MilitaryViewProps {
  state: GameState;
  now: number;
  onTrainUnits: (unitType: UnitType, count: number) => void;
  onUpgradeFortifications: () => void;
  onUseSpeedUpTraining?: (queueId: string, tierId: SpeedUpTierId) => void;
  onSpeedUpMarch?: (marchId: string, minutes: number) => void;
  onOpenHospital?: () => void;
}

const UNIT_ORDER: UnitType[] = ['infantry', 'tank', 'aircraft', 'scout'];

type TacticalOrderId =
  | 'move'
  | 'attack'
  | 'stop'
  | 'patrol'
  | 'defend'
  | 'follow'
  | 'hold_position'
  | 'retreat';

interface TacticalOrderDef {
  id: TacticalOrderId;
  label: string;
  missionText: string;
  variant: CommandButtonVariant;
  icon: React.ComponentType<{ className?: string }>;
}

const TACTICAL_ORDERS: TacticalOrderDef[] = [
  {
    id: 'move',
    label: 'تحرك',
    missionText: 'تحرك تكتيكي نحو القطاع المستهدف',
    variant: 'primary',
    icon: Navigation,
  },
  {
    id: 'attack',
    label: 'هجوم',
    missionText: 'وضع اشتباك وهجوم مباشر',
    variant: 'military',
    icon: Swords,
  },
  {
    id: 'stop',
    label: 'توقف',
    missionText: 'توقف فوري وانتظار الأوامر',
    variant: 'secondary',
    icon: OctagonX,
  },
  {
    id: 'patrol',
    label: 'دورية',
    missionText: 'دورية استطلاع وتأمين محيط القطاع',
    variant: 'primary',
    icon: RefreshCw,
  },
  {
    id: 'defend',
    label: 'دفاع',
    missionText: 'تشكيل دفاعي لحماية القاعدة',
    variant: 'economy',
    icon: Shield,
  },
  {
    id: 'follow',
    label: 'متابعة',
    missionText: 'مرافقة الرتل الرئيسي وملاحقة الهدف',
    variant: 'primary',
    icon: Users,
  },
  {
    id: 'hold_position',
    label: 'تثبيت الموقع',
    missionText: 'ثبات كامل في الموقع الحالي دون تقدم',
    variant: 'secondary',
    icon: Anchor,
  },
  {
    id: 'retreat',
    label: 'تراجع',
    missionText: 'انسحاب تكتيكي منظم إلى المدينة',
    variant: 'danger',
    icon: RotateCcw,
  },
];

export const MilitaryView: React.FC<MilitaryViewProps> = ({
  state,
  now,
  onTrainUnits,
  onUpgradeFortifications,
  onUseSpeedUpTraining,
  onSpeedUpMarch,
  onOpenHospital,
}) => {
  const [counts, setCounts] = useState<Record<UnitType, number>>({
    infantry: 5,
    tank: 2,
    aircraft: 1,
    scout: 2,
  });

  // Local Preview Tactical Command Console state (simulation only — zero mutation to real game marches/combat)
  const [selectedUnit, setSelectedUnit] = useState<UnitType>('infantry');
  const [simOrders, setSimOrders] = useState<Record<UnitType, TacticalOrderId>>({
    infantry: 'defend',
    tank: 'hold_position',
    aircraft: 'patrol',
    scout: 'patrol',
  });
  const [simTargetSector, setSimTargetSector] = useState<{ x: number; y: number }>(() => {
    const firstTarget = state.worldMap.find((t) => t.kind !== 'player_city');
    return firstTarget
      ? { x: firstTarget.x, y: firstTarget.y }
      : { x: state.cityCoords.x + 2, y: state.cityCoords.y + 1 };
  });

  const mainLv = getMainBuildingLevel(state);
  const barLv = getBarracksLevel(state);
  const fortLv = getFortificationLevel(state);
  const totalWounded = getTotalWoundedUnits(state);
  const hospitalCap = getHospitalCapacity(state);
  const healingActiveCount = state.healingQueue?.length ?? 0;
  const fortBuilding = state.buildings.find((b) => b.type === 'fortifications');
  const fortBusy =
    fortBuilding?.status === 'CONSTRUCTING' || fortBuilding?.status === 'UPGRADING';

  const atkPower = getCityAttackPower(state, now);
  const defPower = getCityDefensePower(state, now);
  const fortDef = FORTIFICATION_DEFENSE_POINTS[fortLv] ?? 0;
  const atkBuff = isAttackBoostActive(state, now);
  const defBuff = isDefenseBoostActive(state, now);
  const reconPct = getReconRevealPct(state);

  const totalUnits =
    (state.units.infantry ?? 0) +
    (state.units.tank ?? 0) +
    (state.units.aircraft ?? 0) +
    (state.units.scout ?? 0);

  const ownedSpeedUps = (Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).filter(
    (tier) => (state.speedUpCards[tier] ?? 0) > 0
  );

  // Selected Unit Telemetry (Preview Console)
  const selMeta = UNITS_META[selectedUnit];
  const selActiveCount = state.units[selectedUnit] ?? 0;
  const selWoundedCount = state.woundedUnits?.[selectedUnit] ?? 0;
  const selHealthPct =
    selActiveCount + selWoundedCount > 0
      ? Math.max(15, Math.round((selActiveCount / (selActiveCount + selWoundedCount)) * 100))
      : 100;
  const activeSimOrderId = simOrders[selectedUnit] ?? 'defend';
  const activeSimOrder =
    TACTICAL_ORDERS.find((o) => o.id === activeSimOrderId) ?? TACTICAL_ORDERS[4];

  const simPositionText =
    activeSimOrderId === 'attack' || activeSimOrderId === 'move' || activeSimOrderId === 'follow'
      ? `${Math.round((state.cityCoords.x + simTargetSector.x) / 2)} | ${Math.round(
          (state.cityCoords.y + simTargetSector.y) / 2
        )}`
      : `${state.cityCoords.x} | ${state.cityCoords.y}`;

  const simTargetText =
    activeSimOrderId === 'retreat' || activeSimOrderId === 'defend' || activeSimOrderId === 'hold_position'
      ? `قاعدة ${state.cityName} (${state.cityCoords.x} | ${state.cityCoords.y})`
      : `القطاع (${simTargetSector.x} | ${simTargetSector.y})`;

  const nearbyTargets = state.worldMap
    .filter((t) => t.kind !== 'player_city')
    .slice(0, 6);

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-6 pb-8">
        <PanelHeader
          icon={Swords}
          title="مركز القيادة العسكرية والدفاع"
          subtitle="إدارة القوة القتالية، الأوامر التكتيكية الميدانية، التدريب في الثكنة، وتحصينات المدينة."
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              <CommandStatusTag tone="royal" icon={Binoculars}>
                كشف الاستطلاع <span className="font-num">{reconPct}%</span>
              </CommandStatusTag>
              <CommandStatusTag tone="gold" icon={Shield}>
                إجمالي القوات <span className="font-num">{formatNumber(totalUnits)}</span>
              </CommandStatusTag>
            </div>
          }
        />

        {(totalWounded > 0 || healingActiveCount > 0) && (
          <div className="eci-surface px-4 py-3 rounded flex flex-wrap items-center justify-between gap-3 text-xs border-r-[3px] border-r-emerald-500">
            <div className="flex items-center gap-2.5 text-emerald-100">
              <HeartPulse className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="font-bold">
                  حالة المستشفى: {formatNumber(totalWounded)} / {formatNumber(hospitalCap)} جريح
                </div>
                <div className="text-[11px] text-slate-400">
                  {healingActiveCount > 0
                    ? `يوجد ${healingActiveCount} عملية علاج جارية حاليًا.`
                    : 'افتح المستشفى في خريطة المدينة لبدء علاج الجرحى وإعادتهم للجيش.'}
                </div>
              </div>
            </div>
            {onOpenHospital && (
              <CommandButton variant="economy" size="sm" onClick={onOpenHospital}>
                فتح المستشفى
              </CommandButton>
            )}
          </div>
        )}

        {/* Unified Combat Readiness Strip (De-carded 3-column tactical summary) */}
        <section className="eci-tactical-panel rounded p-4 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x md:divide-x-reverse md:divide-slate-800">
          <div className="md:pl-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-rose-400" />
                <span>القوة الهجومية</span>
              </span>
              {atkBuff && <CommandStatusTag tone="danger">+10% هجوم</CommandStatusTag>}
            </div>
            <div className="text-2xl font-bold font-num text-amber-300">
              {formatNumber(atkPower)}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              تُحسب تلقائيًا للمشاة والدبابات والطائرات عند إرسال الهجمات أو الغارات.
            </p>
          </div>

          <div className="md:px-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-sky-400" />
                <span>القوة الدفاعية</span>
              </span>
              {defBuff && <CommandStatusTag tone="royal">+10% دفاع</CommandStatusTag>}
            </div>
            <div className="text-2xl font-bold font-num text-sky-300">
              {formatNumber(defPower)}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              دفاع القوات المتمركزة مضافًا إليه{' '}
              <span className="font-num text-sky-300 font-semibold">{fortDef}</span> من الأسوار.
            </p>
          </div>

          <div className="md:pr-4 flex flex-col justify-between gap-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">التحصينات الدفاعية</span>
                <span className="font-num font-bold text-amber-300">{fortLv} / 5</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((lv) => (
                  <div
                    key={lv}
                    className={`h-1.5 rounded-sm ${
                      fortLv >= lv ? 'bg-[#D4A338]' : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>

            {fortBusy ? (
              <div className="text-xs text-amber-300 font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>جارٍ تطوير الأسوار حاليًا</span>
              </div>
            ) : fortLv < 5 ? (
              <CommandButton
                variant="military"
                size="sm"
                fullWidth
                icon={Wrench}
                onClick={onUpgradeFortifications}
              >
                ترقية التحصينات للمستوى {fortLv + 1}
              </CommandButton>
            ) : (
              <div className="text-xs text-[#4ADE80] font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>التحصينات في أعلى مستوى (700 دفاع)</span>
              </div>
            )}
          </div>
        </section>

        {/* Tactical Unit Console & 8 Quick Orders (Local Preview Simulation ONLY) */}
        <CommandGroup
          title="غرفة العمليات التكتيكية للوحدات (معاينة محلية)"
          subtitle="استعرض بيانات أي وحدة واختبر أوامر الحركة الثمانية في المعاينة دون تغيير حسابات المعارك أو المسيرات الحقيقية."
          icon={Crosshair}
          rightSlot={<CommandStatusTag tone="gold">محاكاة واجهة فقط</CommandStatusTag>}
        >
          <div className="eci-surface rounded p-4 space-y-4">
            {/* Unit Selector Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 eci-hairline-b">
              <div className="flex flex-wrap items-center gap-1.5">
                {UNIT_ORDER.map((uType) => {
                  const meta = UNITS_META[uType];
                  const active = selectedUnit === uType;
                  return (
                    <CommandButton
                      key={uType}
                      variant={active ? 'primary' : 'secondary'}
                      size="sm"
                      selected={active}
                      onClick={() => setSelectedUnit(uType)}
                    >
                      <span>{meta.name}</span>
                      <span className="font-num text-amber-300">
                        ({formatNumber(state.units[uType] ?? 0)})
                      </span>
                    </CommandButton>
                  );
                })}
              </div>

              {nearbyTargets.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <label htmlFor="sim-target-select" className="text-slate-400 shrink-0">
                    هدف المعاينة:
                  </label>
                  <select
                    id="sim-target-select"
                    value={`${simTargetSector.x},${simTargetSector.y}`}
                    onChange={(e) => {
                      const [nx, ny] = e.target.value.split(',').map(Number);
                      if (!Number.isNaN(nx) && !Number.isNaN(ny)) {
                        setSimTargetSector({ x: nx, y: ny });
                      }
                    }}
                    className="px-2.5 py-1.5 rounded bg-[#070E1C] border border-slate-700 text-xs text-slate-100"
                  >
                    {nearbyTargets.map((t) => (
                      <option key={t.id} value={`${t.x},${t.y}`}>
                        {t.name} ({t.x} | {t.y})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 9 Required Tactical Readout Fields (De-carded hairline grid) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-2.5 text-xs pb-3 eci-hairline-b">
              <div>
                <div className="text-[10px] text-slate-500">نوع الوحدة</div>
                <div className="font-bold text-slate-100 mt-0.5">{selMeta.name}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">العدد المتوفر</div>
                <div className="font-num font-bold text-amber-300 mt-0.5">
                  {formatNumber(selActiveCount)} وحدة
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الصحة والجاهزية</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-num font-bold text-[#4ADE80]">{selHealthPct}%</span>
                  <div className="flex-1 h-1.5 rounded-sm bg-slate-800 overflow-hidden max-w-[70px]">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${selHealthPct}%` }}
                    />
                  </div>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">القوة</div>
                <div className="font-num font-bold text-rose-300 mt-0.5">
                  {selMeta.attack} {atkBuff ? '(+10%)' : ''}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الدفاع</div>
                <div className="font-num font-bold text-sky-300 mt-0.5">
                  {selMeta.defense} {defBuff ? '(+10%)' : ''}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">السرعة</div>
                <div className="font-num font-bold text-emerald-300 mt-0.5">
                  {selMeta.speed} قطاع/د
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[10px] text-slate-500">المهمة الحالية</div>
                <div className="font-semibold text-amber-200 mt-0.5 truncate">
                  {activeSimOrder.label}: {activeSimOrder.missionText}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الموقع الحالي</div>
                <div className="font-num font-bold text-slate-200 mt-0.5">
                  ({simPositionText})
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الهدف</div>
                <div className="font-num font-bold text-sky-200 mt-0.5 truncate">
                  {simTargetText}
                </div>
              </div>
            </div>

            {/* 8 Tactical Orders Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-300">شريط الأوامر التكتيكية السريعة (8 أوامر)</span>
                <span className="text-slate-500">الأمر النشط: {activeSimOrder.label}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                {TACTICAL_ORDERS.map((order) => {
                  const isActive = activeSimOrderId === order.id;
                  return (
                    <CommandButton
                      key={order.id}
                      variant={order.variant}
                      size="md"
                      icon={order.icon}
                      selected={isActive}
                      onClick={() =>
                        setSimOrders((prev) => ({
                          ...prev,
                          [selectedUnit]: order.id,
                        }))
                      }
                    >
                      {order.label}
                    </CommandButton>
                  );
                })}
              </div>
            </div>
          </div>
        </CommandGroup>

        {/* Barracks Training Section */}
        <CommandGroup
          title="تدريب الوحدات في الثكنة العسكرية"
          icon={Swords}
          rightSlot={
            <CommandStatusTag tone="neutral">
              مستوى الثكنة: <span className="font-num">{barLv}</span>
            </CommandStatusTag>
          }
        >
          {mainLv < 9 || barLv < 1 ? (
            <div className="eci-surface p-4 rounded flex items-start sm:items-center gap-3.5 text-sm text-slate-200">
              <Lock className="w-5 h-5 text-amber-300 shrink-0" />
              <div className="space-y-1">
                <div className="font-bold">تُفتح الثكنة عند المبنى الرئيسي مستوى 9</div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {mainLv < 9
                    ? `مستواك الحالي: المبنى الرئيسي ${mainLv}. طوّر مدينتك حتى المبنى الرئيسي 9 لتتمكن من بناء الثكنة وتدريب المشاة والدبابات والطائرات والكشافة.`
                    : 'وصلت إلى المبنى الرئيسي 9! ابنِ الثكنة من خريطة المدينة أو قائمة البناء لتبدأ التدريب فورًا.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {UNIT_ORDER.map((uType) => {
                const u = UNITS_META[uType];
                const qty = counts[uType] ?? 1;
                const totalCost = {
                  wheat: u.cost.wheat * qty,
                  wood: u.cost.wood * qty,
                  iron: u.cost.iron * qty,
                };
                const barLocked = barLv < u.requiredBarracksLevel;
                const affordable = canAfford(state.resources, totalCost);
                const canTrain = !barLocked && affordable;

                return (
                  <div
                    key={uType}
                    className={`eci-surface p-4 rounded space-y-3.5 ${
                      barLocked ? 'opacity-80' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                          <span>{u.name}</span>
                          {barLocked && (
                            <CommandStatusTag tone="gold" icon={Lock}>
                              ثكنة {u.requiredBarracksLevel}
                            </CommandStatusTag>
                          )}
                        </h4>
                        <p className="text-xs text-slate-400 leading-relaxed">{u.roleDesc}</p>
                      </div>
                      <div className="eci-surface-inset px-3 py-1 rounded text-center shrink-0">
                        <div className="text-[10px] text-slate-500">المتوفر</div>
                        <div className="text-sm font-num font-bold text-amber-300">
                          {formatNumber(state.units[uType] ?? 0)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-0 text-center text-xs eci-surface-inset py-2 rounded divide-x divide-x-reverse divide-slate-800">
                      <div>
                        <div className="text-[10px] text-slate-500">هجوم</div>
                        <div className="font-num font-bold text-rose-300">{u.attack}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">دفاع</div>
                        <div className="font-num font-bold text-sky-300">{u.defense}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">سرعة</div>
                        <div className="font-num font-bold text-[#4ADE80]">{u.speed}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">حمولة</div>
                        <div className="font-num font-bold text-slate-200">{u.carry}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {[1, 5, 10, 25].map((preset) => (
                        <CommandButton
                          key={preset}
                          variant={qty === preset ? 'primary' : 'secondary'}
                          size="xs"
                          selected={qty === preset}
                          onClick={() =>
                            setCounts((prev) => ({ ...prev, [uType]: preset }))
                          }
                          className="font-num"
                        >
                          ×{preset}
                        </CommandButton>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={qty}
                        onChange={(e) =>
                          setCounts((prev) => ({
                            ...prev,
                            [uType]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="ms-auto w-20 min-h-[34px] px-2 py-1 rounded bg-[#070E1C] border border-slate-700 text-xs font-num text-slate-100 text-center"
                      />
                    </div>

                    <div className="pt-2.5 eci-hairline-t space-y-2.5">
                      <ResourceCostRow
                        cost={totalCost}
                        currentResources={state.resources}
                        durationSec={u.trainTimeSec * qty}
                      />

                      <CommandButton
                        variant={canTrain ? 'military' : 'disabled'}
                        size="md"
                        fullWidth
                        icon={Swords}
                        disabled={!canTrain}
                        onClick={() => onTrainUnits(uType, qty)}
                      >
                        {barLocked
                          ? `يتطلب ثكنة مستوى ${u.requiredBarracksLevel}`
                          : affordable
                            ? `بدء تدريب ${qty} ${u.name}`
                            : 'الموارد غير كافية للتدريب'}
                      </CommandButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CommandGroup>

        {/* Active Training & Marches */}
        {(state.trainingQueue.length > 0 || state.marches.length > 0) && (
          <CommandGroup title="العمليات والتحركات الحالية" icon={Clock}>
            <div className="eci-surface rounded divide-y divide-slate-800/85">
              {state.trainingQueue.map((tq) => (
                <div key={tq.id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-slate-200">
                      جارٍ تدريب {tq.count - tq.completedCount} {UNITS_META[tq.unitType].name}
                    </span>
                    <span className="font-num font-bold text-[#4ADE80] flex items-center gap-1.5 shrink-0">
                      <Clock className="w-3.5 h-3.5" />
                      {formatDuration((tq.endsAt - now) / 1000)}
                    </span>
                  </div>
                  {ownedSpeedUps.length > 0 && onUseSpeedUpTraining && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 eci-hairline-t">
                      <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      {ownedSpeedUps.map((tier) => (
                        <CommandButton
                          key={tier}
                          variant="economy"
                          size="xs"
                          onClick={() => onUseSpeedUpTraining(tq.id, tier)}
                        >
                          {SPEEDUP_CARDS_META[tier].name} ({state.speedUpCards[tier]})
                        </CommandButton>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {state.marches.map((m) => {
                const missionLabel =
                  m.mission === 'player_attack'
                    ? 'حملة هجوم'
                    : m.mission === 'pve_camp'
                      ? 'غارة معسكر (PvE)'
                      : m.mission === 'gather_node'
                        ? 'قافلة جمع موارد'
                        : 'بعثة استطلاع';
                const phaseText =
                  m.phase === 'OUTBOUND'
                    ? 'في الطريق إلى'
                    : m.phase === 'GATHERING'
                      ? 'جاري الحصاد في'
                      : 'عائد من';
                const targetEdge =
                  m.phase === 'OUTBOUND'
                    ? m.arrivalAt
                    : m.phase === 'GATHERING'
                      ? m.gatherEndsAt ?? m.returnAt
                      : m.returnAt;
                return (
                  <div
                    key={m.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-semibold text-slate-200">
                      {missionLabel} · {phaseText} {m.targetName} ({m.targetCoords.x}|{m.targetCoords.y})
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-num font-bold text-amber-300 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDuration((targetEdge - now) / 1000)}
                      </span>
                      {onSpeedUpMarch && (
                        <CommandButton
                          variant="military"
                          size="xs"
                          icon={Gem}
                          onClick={() => onSpeedUpMarch(m.id, 1)}
                          title="تسريع المسيرة بمقدار دقيقة مقابل 50 جوهرة"
                        >
                          -1د (50 جوهرة)
                        </CommandButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CommandGroup>
        )}
      </div>
    </div>
  );
};

interface ResearchViewProps {
  state: GameState;
  now: number;
  onStartResearch: (techId: string) => void;
  onUseSpeedUpResearch?: (queueId: string, tierId: SpeedUpTierId) => void;
}

const BRANCH_GROUPS: {
  id: 'shared' | 'agriculture' | 'industry' | 'mining' | 'energy' | 'military';
  title: string;
  subtitle: string;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'shared',
    title: 'الأبحاث الأساسية والملاحة البحرية',
    subtitle: 'متاحة لجميع المدن فور فتح مركز الأبحاث عند المبنى الرئيسي مستوى 6',
    accent: 'text-sky-300',
    icon: FlaskConical,
  },
  {
    id: 'agriculture',
    title: 'تخصص الزراعة والغذاء',
    subtitle: 'تُفتح عند اختيار تخصص الزراعة في المبنى الرئيسي (مستوى 5)',
    accent: 'text-emerald-300',
    icon: Sprout,
  },
  {
    id: 'industry',
    title: 'تخصص الصناعة والهندسة',
    subtitle: 'تُفتح عند اختيار تخصص الصناعة في المبنى الرئيسي (مستوى 5)',
    accent: 'text-amber-300',
    icon: Cpu,
  },
  {
    id: 'mining',
    title: 'تخصص التعدين والمعادن',
    subtitle: 'تُفتح عند اختيار تخصص التعدين في المبنى الرئيسي (مستوى 5)',
    accent: 'text-orange-300',
    icon: Pickaxe,
  },
  {
    id: 'energy',
    title: 'تخصص الطاقة والنفط البحري',
    subtitle: 'تُفتح عند اختيار تخصص الطاقة لرفع عوائد آبار النفط والغاز',
    accent: 'text-cyan-300',
    icon: Flame,
  },
  {
    id: 'military',
    title: 'الأبحاث العسكرية والاستطلاع',
    subtitle: 'ترفع كفاءة القوات، دقة كشف الاستطلاع (20% إلى 70%)، وقوة دفاع المدينة',
    accent: 'text-rose-300',
    icon: Swords,
  },
];

export const ResearchView: React.FC<ResearchViewProps> = ({
  state,
  now,
  onStartResearch,
  onUseSpeedUpResearch,
}) => {
  const [selectedBranch, setSelectedBranch] = useState<'all' | (typeof BRANCH_GROUPS)[number]['id']>('all');
  const mainLv = getMainBuildingLevel(state);
  const rcLv = getResearchCenterLevel(state);
  const maxSlots = getMaxResearchSlots(state);
  const slotsFull = state.researchQueue.length >= maxSlots;
  const centerUnlocked = mainLv >= 6 && rcLv >= 1;

  const ownedSpeedUps = (Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).filter(
    (tier) => (state.speedUpCards[tier] ?? 0) > 0
  );

  const visibleBranches =
    selectedBranch === 'all'
      ? BRANCH_GROUPS
      : BRANCH_GROUPS.filter((b) => b.id === selectedBranch);

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-6 pb-8">
        <PanelHeader
          icon={FlaskConical}
          title="الأبحاث والتقنية"
          subtitle={`خانات البحث النشطة: ${state.researchQueue.length} من ${maxSlots} · التخصص الحالي: ${state.specialization ? SPECIALIZATIONS[state.specialization].name : 'يُختار عند المبنى الرئيسي 5'}`}
          rightSlot={
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              <CommandButton
                variant={selectedBranch === 'all' ? 'primary' : 'secondary'}
                size="xs"
                selected={selectedBranch === 'all'}
                onClick={() => setSelectedBranch('all')}
              >
                الكل
              </CommandButton>
              {BRANCH_GROUPS.map((bg) => (
                <CommandButton
                  key={bg.id}
                  variant={selectedBranch === bg.id ? 'primary' : 'secondary'}
                  size="xs"
                  icon={bg.icon}
                  selected={selectedBranch === bg.id}
                  onClick={() => setSelectedBranch(bg.id)}
                >
                  {bg.id === 'shared'
                    ? 'الأساسية'
                    : bg.id === 'military'
                      ? 'العسكرية'
                      : SPECIALIZATIONS[bg.id].name}
                </CommandButton>
              ))}
            </div>
          }
        />

        {!centerUnlocked && (
          <div className="eci-surface p-4 rounded border-r-[3px] border-r-[#D4A338] flex items-start sm:items-center gap-3 text-xs text-amber-100">
            <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
            <div className="space-y-0.5">
              <div className="font-bold text-sm">
                تصفّح شجرة الأبحاث الكاملة — يبدأ التشغيل عند المبنى الرئيسي 6 وبناء مركز الأبحاث
              </div>
              <p className="text-slate-400 leading-relaxed">
                يمكنك مراجعة جميع المسارات ومزاياها من الآن لتخطط لتخصص مدينتك القادم بوضوح.
              </p>
            </div>
          </div>
        )}

        {/* De-carded Multi-branch Research Tree */}
        <div className="space-y-6">
          {visibleBranches.map((branch) => {
            const branchTechs = RESEARCH_TREE.filter((t) => t.path === branch.id);
            const BranchIcon = branch.icon;
            const isSpecBranch =
              branch.id !== 'shared' && branch.id !== 'military';
            const specMismatch =
              isSpecBranch &&
              state.specialization !== null &&
              state.specialization !== branch.id;
            const specUnchosen = isSpecBranch && state.specialization === null;

            return (
              <CommandGroup
                key={branch.id}
                title={branch.title}
                subtitle={branch.subtitle}
                icon={BranchIcon}
                rightSlot={
                  specMismatch ? (
                    <CommandStatusTag tone="neutral" icon={Lock}>
                      مرتبط بتخصص آخر
                    </CommandStatusTag>
                  ) : specUnchosen ? (
                    <CommandStatusTag tone="gold" icon={Lock}>
                      يُختار عند المبنى الرئيسي 5
                    </CommandStatusTag>
                  ) : undefined
                }
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {branchTechs.map((tech) => {
                    const currentLv = state.researchLevels[tech.id] ?? 0;
                    const activeJob = state.researchQueue.find(
                      (r) => r.techId === tech.id
                    );
                    const isMax = currentLv >= tech.maxLevel;
                    const multiplier = Math.pow(1.45, currentLv);
                    const cost = {
                      wheat: Math.round(tech.baseCost.wheat * multiplier),
                      wood: Math.round(tech.baseCost.wood * multiplier),
                      iron: Math.round(tech.baseCost.iron * multiplier),
                    };
                    const durationSec = Math.round(
                      tech.baseDurationSec * Math.pow(1.35, currentLv)
                    );

                    const lockReasons: string[] = [];
                    if (tech.lockedFuture) lockReasons.push('متاح في المراحل المتقدمة بعد المبنى الرئيسي 10');
                    if (mainLv < tech.requiredHq) lockReasons.push(`يتطلب المبنى الرئيسي مستوى ${tech.requiredHq}`);
                    if (rcLv < tech.requiredResearchCenterLevel) {
                      lockReasons.push(`يتطلب مركز أبحاث مستوى ${tech.requiredResearchCenterLevel}`);
                    }
                    if (specUnchosen) lockReasons.push('اختر هذا التخصص عند المبنى الرئيسي 5');
                    if (specMismatch) lockReasons.push('مخصص لمسار آخر');

                    const reqLocked = lockReasons.length > 0;
                    const affordable = canAfford(state.resources, cost);
                    const canResearch =
                      centerUnlocked &&
                      !activeJob &&
                      !isMax &&
                      !slotsFull &&
                      !reqLocked &&
                      affordable;

                    const activePct = activeJob
                      ? Math.min(
                          100,
                          Math.max(
                            4,
                            Math.round(
                              ((now - activeJob.startedAt) /
                                Math.max(1, activeJob.endsAt - activeJob.startedAt)) *
                                100
                            )
                          )
                        )
                      : 0;

                    return (
                      <div
                        key={tech.id}
                        className={`eci-surface p-4 rounded flex flex-col justify-between gap-3 ${
                          reqLocked ? 'opacity-80' : ''
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-100 flex items-center gap-2">
                              <BranchIcon className={`w-4 h-4 shrink-0 ${branch.accent}`} />
                              <span>{tech.name}</span>
                            </span>
                            <span className="text-xs font-num text-amber-300 font-bold">
                              {currentLv}/{tech.maxLevel}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {Array.from({ length: tech.maxLevel }).map((_, i) => (
                              <div
                                key={i}
                                className={`h-1 flex-1 rounded-sm ${
                                  i < currentLv ? 'bg-[#D4A338]' : 'bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>

                          <p className="text-xs text-slate-400 leading-relaxed">
                            {tech.description}
                          </p>
                          <div className="text-xs text-[#4ADE80] font-semibold">
                            الفائدة: {tech.effectLabel}
                          </div>
                        </div>

                        {activeJob ? (
                          <div className="p-3 rounded eci-surface-inset border border-sky-500/35 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-sky-200 font-semibold">
                                جارٍ التطوير إلى المستوى {activeJob.toLevel}
                              </span>
                              <span className="font-num text-sky-300 font-bold">
                                {formatDuration((activeJob.endsAt - now) / 1000)}
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-sm bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-[#1D4ED8] transition-all"
                                style={{ width: `${activePct}%` }}
                              />
                            </div>
                            {ownedSpeedUps.length > 0 && onUseSpeedUpResearch && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 eci-hairline-t">
                                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                {ownedSpeedUps.map((tier) => (
                                  <CommandButton
                                    key={tier}
                                    variant="economy"
                                    size="xs"
                                    onClick={() => onUseSpeedUpResearch(activeJob.id, tier)}
                                  >
                                    {SPEEDUP_CARDS_META[tier].name} ({state.speedUpCards[tier]})
                                  </CommandButton>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : isMax ? (
                          <div className="pt-2 eci-hairline-t text-xs text-[#4ADE80] font-semibold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>اكتمل هذا البحث بالكامل</span>
                          </div>
                        ) : (
                          <div className="space-y-2.5 pt-2.5 eci-hairline-t">
                            <ResourceCostRow
                              cost={cost}
                              currentResources={state.resources}
                              durationSec={durationSec}
                            />

                            {reqLocked && (
                              <div className="text-[11px] text-amber-300 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span>{lockReasons[0]}</span>
                              </div>
                            )}

                            <CommandButton
                              variant={canResearch ? 'primary' : 'disabled'}
                              size="md"
                              fullWidth
                              disabled={!canResearch}
                              onClick={() => onStartResearch(tech.id)}
                            >
                              {reqLocked
                                ? 'الشروط غير مكتملة بعد'
                                : slotsFull
                                  ? 'خانات البحث مشغولة حاليًا'
                                  : !affordable
                                    ? 'الموارد غير كافية'
                                    : `بدء البحث (مستوى ${currentLv + 1})`}
                            </CommandButton>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CommandGroup>
            );
          })}
        </div>
      </div>
    </div>
  );
};
