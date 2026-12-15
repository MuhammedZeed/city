import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Hammer,
  Lock,
  MapPin,
  Wrench,
} from 'lucide-react';
import {
  BUILDINGS_META,
  BuildingType,
  canAfford,
  CITY_PLOTS,
  formatDuration,
  formatDurationArabic,
  formatNumber,
  GameState,
  getHqLevel,
  getMaxBuildSlots,
  getNextBuildingUpgradeSpec,
  HQ_UPGRADE_TABLE,
  PRODUCTION_RATES_PER_HOUR,
} from '@enginora/shared';
import { BuildingArtPreview } from './BuildingArtPreview';
import {
  CommandButton,
  CommandStatusTag,
  PanelHeader,
  ResourceCostRow,
} from './PanelPrimitives';

interface BuildCatalogViewProps {
  state: GameState;
  now: number;
  onStartPlaceOnMap: (type: BuildingType) => void;
  onUpgradeBuilding: (buildingId: string) => void;
  onFocusPlotOnCity: (plotId: string) => void;
}

const CATALOG_ORDER: BuildingType[] = [
  'hq',
  'warehouse',
  'farm',
  'sawmill',
  'iron_mine',
  'seaport',
  'offshore_rig',
  'hospital',
  'alliance_center',
  'fortifications',
  'research_center',
  'barracks',
];

const NEW_BUILDING_GROUPS: Record<
  'all' | 'production' | 'city_sea' | 'military',
  { label: string; types: BuildingType[] }
> = {
  all: {
    label: 'الكل',
    types: [
      'farm',
      'sawmill',
      'iron_mine',
      'seaport',
      'offshore_rig',
      'hospital',
      'alliance_center',
      'research_center',
      'barracks',
    ],
  },
  production: {
    label: 'إنتاج الموارد',
    types: ['farm', 'sawmill', 'iron_mine'],
  },
  city_sea: {
    label: 'البحر والمدينة',
    types: ['seaport', 'offshore_rig', 'hospital', 'alliance_center', 'research_center'],
  },
  military: {
    label: 'الجيش',
    types: ['barracks'],
  },
};

export const BuildCatalogView: React.FC<BuildCatalogViewProps> = ({
  state,
  now,
  onStartPlaceOnMap,
  onUpgradeBuilding,
  onFocusPlotOnCity,
}) => {
  const [tab, setTab] = useState<'existing' | 'new' | 'roadmap'>('existing');
  const [newFilter, setNewFilter] = useState<keyof typeof NEW_BUILDING_GROUPS>('all');

  const hqLv = getHqLevel(state);
  const maxSlots = getMaxBuildSlots(state);
  const slotsFull = state.buildQueue.length >= maxSlots;

  const catalogTypes = NEW_BUILDING_GROUPS[newFilter].types.filter((t) =>
    CATALOG_ORDER.includes(t)
  );

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-5 pb-6">
        <PanelHeader
          icon={Hammer}
          title="البناء والتطوير"
          subtitle={`خانات البناء قيد العمل: ${state.buildQueue.length} من ${maxSlots} — اختر أي منشأة لترقيتها أو أنشئ منشأة جديدة في مدينتك.`}
          rightSlot={
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              {[
                { id: 'existing', label: `مبانيك (${state.buildings.length})` },
                { id: 'new', label: 'تشييد مبنى جديد' },
                { id: 'roadmap', label: 'ترقيات المبنى الرئيسي' },
              ].map((t) => (
                <CommandButton
                  key={t.id}
                  variant={tab === t.id ? 'primary' : 'secondary'}
                  size="sm"
                  selected={tab === t.id}
                  onClick={() => setTab(t.id as typeof tab)}
                >
                  {t.label}
                </CommandButton>
              ))}
            </div>
          }
        />

        {slotsFull && (
          <div className="eci-surface px-4 py-2.5 rounded border-r-[3px] border-r-[#D4A338] text-xs text-amber-200">
            جميع خانات البناء مشغولة حاليًا ({state.buildQueue.length}/{maxSlots}). انتظر انتهاء العمل الجاري أو سرّعه من الشريط السفلي.
          </div>
        )}

        {/* TAB 1: Active City Buildings (Clean hairline list rows / 2-col table surface) */}
        {tab === 'existing' && (
          <div className="eci-surface rounded divide-y divide-slate-800/85">
            {state.buildings.map((b) => {
              const meta = BUILDINGS_META[b.type];
              const plot = CITY_PLOTS.find((p) => p.id === b.plotId);
              const job = state.buildQueue.find((q) => q.buildingId === b.id);
              const isBusy = b.status === 'CONSTRUCTING' || b.status === 'UPGRADING';
              const nextSpec = getNextBuildingUpgradeSpec(state, b.type, b.level);
              const isMax = b.level >= meta.maxLevel;
              const affordable = canAfford(state.resources, nextSpec.cost);
              const canUpg =
                !isBusy && !isMax && !slotsFull && nextSpec.canUpgrade && affordable;
              const pct = job
                ? Math.min(
                    100,
                    Math.max(
                      4,
                      Math.round(
                        ((now - job.startedAt) /
                          Math.max(1, job.endsAt - job.startedAt)) *
                          100
                      )
                    )
                  )
                : 0;

              return (
                <div
                  key={b.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#0F1D35]/45 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-100">
                        {meta.name}
                      </h3>
                      <CommandStatusTag tone="gold">
                        مستوى <span className="font-num">{b.level}</span>
                      </CommandStatusTag>
                      <span className="text-xs text-slate-400">
                        {plot?.districtName ?? 'المدينة'}
                        {b.level > 0 &&
                        (b.type === 'farm' ||
                          b.type === 'sawmill' ||
                          b.type === 'iron_mine')
                          ? ` · إنتاج +${PRODUCTION_RATES_PER_HOUR[b.level]}/س`
                          : ''}
                      </span>
                    </div>

                    {isBusy && job ? (
                      <div className="pt-1.5 max-w-md space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-amber-300 font-semibold flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {b.status === 'CONSTRUCTING'
                              ? 'جارٍ البناء الأول'
                              : `جارٍ الترقية للمستوى ${job.toLevel}`}
                          </span>
                          <span className="font-num font-bold text-amber-300">
                            {formatDuration((job.endsAt - now) / 1000)}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-sm bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#D4A338] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    ) : isMax ? (
                      <div className="text-xs text-[#4ADE80] flex items-center gap-1.5 font-semibold pt-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>وصل هذا المبنى إلى الحد الأقصى ({meta.maxLevel})</span>
                      </div>
                    ) : (
                      <div className="pt-1 space-y-1">
                        <ResourceCostRow
                          cost={nextSpec.cost}
                          currentResources={state.resources}
                          durationSec={nextSpec.durationSec}
                        />
                        {!nextSpec.canUpgrade && nextSpec.lockReasons[0] && (
                          <div className="text-[11px] text-amber-300 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>{nextSpec.lockReasons[0]}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <CommandButton
                      variant="secondary"
                      size="sm"
                      icon={MapPin}
                      onClick={() => onFocusPlotOnCity(b.plotId)}
                    >
                      عرض بالمدينة
                    </CommandButton>

                    {!isBusy && !isMax && (
                      <CommandButton
                        variant={canUpg ? 'economy' : 'disabled'}
                        size="sm"
                        icon={Wrench}
                        disabled={!canUpg}
                        onClick={() => onUpgradeBuilding(b.id)}
                      >
                        {!nextSpec.canUpgrade
                          ? 'أكمل المتطلبات'
                          : !affordable
                            ? 'الموارد غير كافية'
                            : slotsFull
                              ? 'لا توجد خانة'
                              : `ترقية للمستوى ${nextSpec.nextLevel}`}
                      </CommandButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: New Buildings Catalog */}
        {tab === 'new' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2 eci-hairline-b">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
                {(Object.keys(NEW_BUILDING_GROUPS) as (keyof typeof NEW_BUILDING_GROUPS)[]).map(
                  (key) => (
                    <CommandButton
                      key={key}
                      variant={newFilter === key ? 'primary' : 'secondary'}
                      size="xs"
                      selected={newFilter === key}
                      onClick={() => setNewFilter(key)}
                    >
                      {NEW_BUILDING_GROUPS[key].label}
                    </CommandButton>
                  )
                )}
              </div>
              <span className="text-xs text-slate-400">
                اختر المبنى ثم حدد موقعه مباشرة على خريطة المدينة
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {catalogTypes.map((type) => {
                const meta = BUILDINGS_META[type];
                const count = state.buildings.filter((b) => b.type === type).length;
                const atLimit = !meta.allowMultiple
                  ? count >= 1
                  : count >= meta.maxInstances;
                const hqLocked = hqLv < meta.minHqToBuild;
                const spec = getNextBuildingUpgradeSpec(state, type, 0);
                const canPlace = !atLimit && !hqLocked && !slotsFull;

                return (
                  <div
                    key={type}
                    className="eci-surface p-4 rounded flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <BuildingArtPreview
                        type={type}
                        adminConfig={state.adminConfig}
                        className="aspect-[4/3] w-full"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-100">
                          {meta.name}
                        </h3>
                        <CommandStatusTag tone="neutral">
                          <span className="font-num">{count}/{meta.maxInstances}</span>
                        </CommandStatusTag>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {meta.shortDesc}
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-2.5 eci-hairline-t">
                      <ResourceCostRow
                        cost={spec.cost}
                        currentResources={state.resources}
                        durationSec={spec.durationSec}
                      />
                      <CommandButton
                        variant={canPlace ? 'primary' : 'disabled'}
                        size="md"
                        fullWidth
                        icon={hqLocked ? Lock : atLimit ? Check : Hammer}
                        disabled={!canPlace}
                        onClick={() => onStartPlaceOnMap(type)}
                      >
                        {hqLocked
                          ? `يفتح عند المبنى الرئيسي ${meta.minHqToBuild}`
                          : atLimit
                            ? 'الحد الأقصى مبني بالكامل'
                            : 'اختر موقعًا على الخريطة'}
                      </CommandButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: HQ Progression Roadmap */}
        {tab === 'roadmap' && (
          <div className="rounded eci-surface overflow-hidden">
            <div className="px-4 py-3 eci-hairline-b flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">
                دليل ترقية المبنى الرئيسي (من المستوى 2 حتى 10)
              </h3>
              <CommandStatusTag tone="gold">
                مستواك الحالي: <span className="font-num">{hqLv}</span>
              </CommandStatusTag>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-[#070E1C] text-slate-400 eci-hairline-b">
                  <tr>
                    <th className="py-3 px-4 font-semibold">المستوى</th>
                    <th className="py-3 px-4 font-semibold">الشروط والمزايا الجديدة</th>
                    <th className="py-3 px-4 font-semibold">التكلفة المطلوبة</th>
                    <th className="py-3 px-4 font-semibold">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/75">
                  {HQ_UPGRADE_TABLE.map((row) => {
                    const done = hqLv >= row.level;
                    const isNext = hqLv + 1 === row.level;
                    return (
                      <tr
                        key={row.level}
                        className={
                          isNext
                            ? 'bg-[#1D4ED8]/15 text-slate-100'
                            : done
                              ? 'text-[#4ADE80]/90'
                              : 'text-slate-400'
                        }
                      >
                        <td className="py-3 px-4 font-num font-bold whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span>المبنى الرئيسي {row.level}</span>
                            {done && <Check className="w-3.5 h-3.5 text-[#4ADE80]" />}
                            {isNext && (
                              <span className="inline-flex items-center gap-0.5 text-amber-300">
                                <ChevronLeft className="w-3.5 h-3.5" />
                                <span>التالي</span>
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4">{row.summary}</td>
                        <td className="py-3 px-4 font-num whitespace-nowrap">
                          {formatNumber(row.cost.wheat)} قمح · {formatNumber(row.cost.wood)} خشب · {formatNumber(row.cost.iron)} حديد
                        </td>
                        <td className="py-3 px-4 font-num whitespace-nowrap">
                          {formatDurationArabic(row.durationSec)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
