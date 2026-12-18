import {
  ActivePaymentMethodId,
  AdminConfig,
  BuildingType,
  CityPlotDef,
  CoopQuestDef,
  GameGraphicAssetMeta,
  GameServerConfig,
  GameUiThemeConfig,
  GemPackageConfig,
  LegacyPaymentMethodId,
  MarketOffer,
  MarketResourceId,
  MonthlyRewardDayConfig,
  PaymentMethodConfig,
  PaymentMethodId,
  ResourceBundle,
  SmartBotPlanId,
  SpecializationId,
  SpeedUpTierId,
  TerrainType,
  TicketStatus,
  UiVisualPresetId,
  UnitType,
  WorldTile,
} from '../types/game';

export const GAME_BRAND_NAME = 'ENGINORA CITY';
export const GAME_STATUS_BADGE = 'نسخة قيد التطوير (v3.1)';
export const MAIN_BUILDING_LABEL = 'المبنى الرئيسي';

export const PROTECTION_DURATION_MS = 14 * 24 * 60 * 60 * 1000; // 14 days / 336 hours
export const KSA_OFFSET_MS = 3 * 60 * 60 * 1000; // UTC+3 Saudi Arabia Standard Time

export const SAR_PER_USD = 3.75;
export const GEMS_PER_SAR = 10;
export const SAR_PER_GEM = 0.1;

export const INITIAL_RESOURCES: ResourceBundle = {
  wheat: 600,
  wood: 600,
  iron: 600,
};

// Production rate per hour (Levels 1-10) - GDD v2.0 §6
export const PRODUCTION_RATES_PER_HOUR: readonly number[] = [
  0,
  100,
  150,
  220,
  310,
  420,
  550,
  700,
  870,
  1060,
  1280,
];

// Production facility costs & duration (Levels 1-10)
export const PRODUCTION_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
}[] = [
  { level: 1, cost: { wheat: 100, wood: 80, iron: 50 }, durationSec: 2 * 60 },
  { level: 2, cost: { wheat: 150, wood: 110, iron: 70 }, durationSec: 5 * 60 },
  { level: 3, cost: { wheat: 230, wood: 170, iron: 110 }, durationSec: 10 * 60 },
  { level: 4, cost: { wheat: 340, wood: 250, iron: 170 }, durationSec: 20 * 60 },
  { level: 5, cost: { wheat: 500, wood: 370, iron: 250 }, durationSec: 35 * 60 },
  { level: 6, cost: { wheat: 720, wood: 530, iron: 360 }, durationSec: 55 * 60 },
  { level: 7, cost: { wheat: 1000, wood: 740, iron: 500 }, durationSec: 80 * 60 },
  { level: 8, cost: { wheat: 1400, wood: 1030, iron: 700 }, durationSec: 110 * 60 },
  { level: 9, cost: { wheat: 1900, wood: 1400, iron: 950 }, durationSec: 150 * 60 },
  { level: 10, cost: { wheat: 2600, wood: 1900, iron: 1300 }, durationSec: 200 * 60 },
];

// Central Warehouse shared protected capacity (Levels 1-10) - §35-36 v3.1
export const WAREHOUSE_CAPACITIES: readonly number[] = [
  0,
  6000,
  9000,
  13000,
  18000,
  24000,
  31000,
  39000,
  48000,
  58000,
  70000,
];

export const WAREHOUSE_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
}[] = [
  { level: 1, cost: { wheat: 100, wood: 100, iron: 60 }, durationSec: 2 * 60 },
  { level: 2, cost: { wheat: 160, wood: 180, iron: 100 }, durationSec: 8 * 60 },
  { level: 3, cost: { wheat: 260, wood: 290, iron: 170 }, durationSec: 20 * 60 },
  { level: 4, cost: { wheat: 420, wood: 460, iron: 270 }, durationSec: 40 * 60 },
  { level: 5, cost: { wheat: 660, wood: 720, iron: 430 }, durationSec: 70 * 60 },
  { level: 6, cost: { wheat: 1020, wood: 1100, iron: 680 }, durationSec: 110 * 60 },
  { level: 7, cost: { wheat: 1550, wood: 1680, iron: 1020 }, durationSec: 160 * 60 },
  { level: 8, cost: { wheat: 2300, wood: 2450, iron: 1500 }, durationSec: 220 * 60 },
  { level: 9, cost: { wheat: 3300, wood: 3500, iron: 2150 }, durationSec: 300 * 60 },
  { level: 10, cost: { wheat: 4700, wood: 4900, iron: 3000 }, durationSec: 400 * 60 },
];

export interface MainBuildingRequirementSpec {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  summary: string;
  requirements: {
    farmMinLevel?: number;
    sawmillMinLevel?: number;
    ironMineMinLevel?: number;
    anyTwoProductionAtLevel?: number;
    warehouseMinLevel?: number;
    researchCenterMinLevel?: number;
    barracksMinLevel?: number;
  };
}

// Main Building Levels 2 - 10 (Strict compliance with §3: no "HQ" exposed to players)
export const HQ_UPGRADE_TABLE: readonly MainBuildingRequirementSpec[] = [
  {
    level: 2,
    cost: { wheat: 200, wood: 150, iron: 100 },
    durationSec: 10 * 60,
    summary: 'مزرعة 1 · منشرة 1 · منجم حديد 1',
    requirements: { farmMinLevel: 1, sawmillMinLevel: 1, ironMineMinLevel: 1 },
  },
  {
    level: 3,
    cost: { wheat: 350, wood: 250, iron: 180 },
    durationSec: 45 * 60,
    summary: 'مبنيان إنتاج بمستوى 2 · مخزن مستوى 2 (يفتح التحالفات والميناء)',
    requirements: { anyTwoProductionAtLevel: 2, warehouseMinLevel: 2 },
  },
  {
    level: 4,
    cost: { wheat: 600, wood: 450, iron: 300 },
    durationSec: 2 * 3600,
    summary: 'منشآت الإنتاج الثلاثة بمستوى 2',
    requirements: { farmMinLevel: 2, sawmillMinLevel: 2, ironMineMinLevel: 2 },
  },
  {
    level: 5,
    cost: { wheat: 900, wood: 700, iron: 500 },
    durationSec: 5 * 3600,
    summary: 'منشآت الإنتاج الثلاثة بمستوى 3 (يفتح اختيار التخصص ومنصة النفط)',
    requirements: { farmMinLevel: 3, sawmillMinLevel: 3, ironMineMinLevel: 3 },
  },
  {
    level: 6,
    cost: { wheat: 1400, wood: 1000, iron: 750 },
    durationSec: 8 * 3600,
    summary: 'مركز أبحاث 1 · مخزن مستوى 3 (يفتح شجرة الأبحاث)',
    requirements: { researchCenterMinLevel: 1, warehouseMinLevel: 3 },
  },
  {
    level: 7,
    cost: { wheat: 2100, wood: 1600, iron: 1200 },
    durationSec: 12 * 3600,
    summary: 'منشآت الإنتاج الثلاثة بمستوى 4 · مخزن مستوى 4',
    requirements: {
      farmMinLevel: 4,
      sawmillMinLevel: 4,
      ironMineMinLevel: 4,
      warehouseMinLevel: 4,
    },
  },
  {
    level: 8,
    cost: { wheat: 3000, wood: 2300, iron: 1800 },
    durationSec: 18 * 3600,
    summary: 'مركز أبحاث 2 · مخزن مستوى 4',
    requirements: { researchCenterMinLevel: 2, warehouseMinLevel: 4 },
  },
  {
    level: 9,
    cost: { wheat: 4300, wood: 3300, iron: 2600 },
    durationSec: 24 * 3600,
    summary: 'منشآت الإنتاج الثلاثة بمستوى 5 · مخزن مستوى 5 (يفتح الثكنة الأرضية)',
    requirements: {
      farmMinLevel: 5,
      sawmillMinLevel: 5,
      ironMineMinLevel: 5,
      warehouseMinLevel: 5,
    },
  },
  {
    level: 10,
    cost: { wheat: 6000, wood: 4600, iron: 3600 },
    durationSec: 30 * 3600,
    summary: 'الثكنة مستوى 2 · مركز الأبحاث مستوى 3 · مخزن مستوى 6 (يفتح سوق التجارة)',
    requirements: {
      barracksMinLevel: 2,
      researchCenterMinLevel: 3,
      warehouseMinLevel: 6,
    },
  },
];

// Fortifications (Levels 0-5)
export const FORTIFICATION_DEFENSE_POINTS: readonly number[] = [
  0, 100, 220, 360, 520, 700,
];

export const FORTIFICATION_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
}[] = [
  { level: 1, cost: { wheat: 180, wood: 240, iron: 220 }, durationSec: 12 * 60, requiredHq: 2 },
  { level: 2, cost: { wheat: 320, wood: 420, iron: 390 }, durationSec: 30 * 60, requiredHq: 4 },
  { level: 3, cost: { wheat: 560, wood: 740, iron: 680 }, durationSec: 75 * 60, requiredHq: 6 },
  { level: 4, cost: { wheat: 940, wood: 1220, iron: 1140 }, durationSec: 140 * 60, requiredHq: 8 },
  { level: 5, cost: { wheat: 1500, wood: 1950, iron: 1820 }, durationSec: 240 * 60, requiredHq: 9 },
];

export const RESEARCH_CENTER_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
}[] = [
  { level: 1, cost: { wheat: 360, wood: 420, iron: 340 }, durationSec: 25 * 60, requiredHq: 5 },
  { level: 2, cost: { wheat: 680, wood: 780, iron: 620 }, durationSec: 65 * 60, requiredHq: 7 },
  { level: 3, cost: { wheat: 1250, wood: 1400, iron: 1120 }, durationSec: 140 * 60, requiredHq: 9 },
  { level: 4, cost: { wheat: 2100, wood: 2300, iron: 1850 }, durationSec: 220 * 60, requiredHq: 10 },
];

export const BARRACKS_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
}[] = [
  { level: 1, cost: { wheat: 850, wood: 900, iron: 1100 }, durationSec: 45 * 60, requiredHq: 9 },
  { level: 2, cost: { wheat: 1550, wood: 1650, iron: 1950 }, durationSec: 110 * 60, requiredHq: 9 },
  { level: 3, cost: { wheat: 2600, wood: 2700, iron: 3200 }, durationSec: 200 * 60, requiredHq: 10 },
];

export const HOSPITAL_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
  capacity: number;
}[] = [
  { level: 1, cost: { wheat: 220, wood: 240, iron: 200 }, durationSec: 10 * 60, requiredHq: 2, capacity: 500 },
  { level: 2, cost: { wheat: 420, wood: 460, iron: 380 }, durationSec: 28 * 60, requiredHq: 4, capacity: 1200 },
  { level: 3, cost: { wheat: 780, wood: 840, iron: 720 }, durationSec: 65 * 60, requiredHq: 6, capacity: 2500 },
  { level: 4, cost: { wheat: 1350, wood: 1450, iron: 1250 }, durationSec: 130 * 60, requiredHq: 8, capacity: 4500 },
  { level: 5, cost: { wheat: 2200, wood: 2350, iron: 2050 }, durationSec: 220 * 60, requiredHq: 9, capacity: 7500 },
];

export const ALLIANCE_CENTER_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
  embassySlots: number;
}[] = [
  { level: 1, cost: { wheat: 620, wood: 720, iron: 640 }, durationSec: 25 * 60, requiredHq: 10, embassySlots: 2 },
  { level: 2, cost: { wheat: 980, wood: 1100, iron: 960 }, durationSec: 50 * 60, requiredHq: 10, embassySlots: 4 },
  { level: 3, cost: { wheat: 1450, wood: 1620, iron: 1400 }, durationSec: 95 * 60, requiredHq: 10, embassySlots: 6 },
  { level: 4, cost: { wheat: 2050, wood: 2250, iron: 1950 }, durationSec: 160 * 60, requiredHq: 10, embassySlots: 8 },
  { level: 5, cost: { wheat: 2700, wood: 2950, iron: 2550 }, durationSec: 240 * 60, requiredHq: 10, embassySlots: 12 },
];

export const SEAPORT_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
  maxFleet: number;
  tradeFeeDiscountPct: number;
}[] = [
  { level: 1, cost: { wheat: 240, wood: 360, iron: 260 }, durationSec: 12 * 60, requiredHq: 3, maxFleet: 2, tradeFeeDiscountPct: 10 },
  { level: 2, cost: { wheat: 460, wood: 680, iron: 480 }, durationSec: 32 * 60, requiredHq: 5, maxFleet: 4, tradeFeeDiscountPct: 20 },
  { level: 3, cost: { wheat: 840, wood: 1200, iron: 860 }, durationSec: 75 * 60, requiredHq: 7, maxFleet: 6, tradeFeeDiscountPct: 30 },
  { level: 4, cost: { wheat: 1450, wood: 1950, iron: 1450 }, durationSec: 140 * 60, requiredHq: 9, maxFleet: 8, tradeFeeDiscountPct: 40 },
  { level: 5, cost: { wheat: 2350, wood: 3100, iron: 2300 }, durationSec: 220 * 60, requiredHq: 10, maxFleet: 12, tradeFeeDiscountPct: 50 },
];

export const OFFSHORE_RIG_UPGRADE_TABLE: readonly {
  level: number;
  cost: ResourceBundle;
  durationSec: number;
  requiredHq: number;
  oilYieldPerSurvey: number;
  gasYieldPerSurvey: number;
}[] = [
  { level: 1, cost: { wheat: 420, wood: 560, iron: 680 }, durationSec: 25 * 60, requiredHq: 5, oilYieldPerSurvey: 120, gasYieldPerSurvey: 95 },
  { level: 2, cost: { wheat: 780, wood: 980, iron: 1200 }, durationSec: 60 * 60, requiredHq: 6, oilYieldPerSurvey: 220, gasYieldPerSurvey: 180 },
  { level: 3, cost: { wheat: 1350, wood: 1650, iron: 2050 }, durationSec: 120 * 60, requiredHq: 8, oilYieldPerSurvey: 360, gasYieldPerSurvey: 300 },
  { level: 4, cost: { wheat: 2200, wood: 2600, iron: 3250 }, durationSec: 190 * 60, requiredHq: 9, oilYieldPerSurvey: 540, gasYieldPerSurvey: 460 },
  { level: 5, cost: { wheat: 3400, wood: 3900, iron: 4900 }, durationSec: 280 * 60, requiredHq: 10, oilYieldPerSurvey: 780, gasYieldPerSurvey: 680 },
];

export const MARITIME_VESSELS_META = {
  cargo_ship: {
    id: 'cargo_ship',
    name: 'سفينة شحن تجارية',
    desc: 'تنقل البضائع والقمح والحديد عبر الممرات البحرية وتدعم خطوط الإمداد.',
    cost: { wheat: 180, wood: 320, iron: 220 } as ResourceBundle,
    voyageSec: 45,
  },
  survey_vessel: {
    id: 'survey_vessel',
    name: 'سفينة مسح وتنقيب بحري',
    desc: 'تستكشف قاع البحر لاكتشاف آبار النفط وحقول الغاز الطبيعي البحرية.',
    cost: { wheat: 200, wood: 260, iron: 360 } as ResourceBundle,
    voyageSec: 55,
  },
} as const;

export interface BuildingMeta {
  type: BuildingType;
  name: string;
  shortDesc: string;
  category: 'core' | 'production' | 'tech_military';
  maxLevel: number;
  allowMultiple: boolean;
  maxInstances: number;
  minHqToBuild: number;
}

export const BUILDINGS_META: Record<BuildingType, BuildingMeta> = {
  hq: {
    type: 'hq',
    name: 'المبنى الرئيسي',
    shortDesc: 'مركز القيادة والإدارة الحضرية؛ يفتح ترقيات المدينة والتخصص والمراحل المتقدمة.',
    category: 'core',
    maxLevel: 10,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 1,
  },
  warehouse: {
    type: 'warehouse',
    name: 'المخزن المركزي',
    shortDesc: 'مستودع حماية مشترك للقمح والخشب والحديد يحمي السعة الأساسية من النهب.',
    category: 'core',
    maxLevel: 10,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 1,
  },
  fortifications: {
    type: 'fortifications',
    name: 'التحصينات الدفاعية',
    shortDesc: 'أسوار وبوابات وأبراج مراقبة حديثة تضيف نقاط دفاع مباشرة للمدينة.',
    category: 'core',
    maxLevel: 5,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 2,
  },
  farm: {
    type: 'farm',
    name: 'المزرعة الذكية',
    shortDesc: 'بيوت محمية وحقول زراعية حديثة لإنتاج القمح بالساعة.',
    category: 'production',
    maxLevel: 10,
    allowMultiple: true,
    maxInstances: 4,
    minHqToBuild: 1,
  },
  sawmill: {
    type: 'sawmill',
    name: 'المنشرة الحديثة',
    shortDesc: 'محطة معالجة أخشاب آلية مرتبطة بغابات الإمداد لإنتاج الخشب بالساعة.',
    category: 'production',
    maxLevel: 10,
    allowMultiple: true,
    maxInstances: 4,
    minHqToBuild: 1,
  },
  iron_mine: {
    type: 'iron_mine',
    name: 'منجم الحديد',
    shortDesc: 'مجمع استخراج ومعالجة خامات الحديد بالساعة لتغذية البناء والصناعة.',
    category: 'production',
    maxLevel: 10,
    allowMultiple: true,
    maxInstances: 4,
    minHqToBuild: 1,
  },
  research_center: {
    type: 'research_center',
    name: 'مركز الأبحاث',
    shortDesc: 'مختبر تقني لرفع كفاءة الإنتاج وفتح المسارات التخصصية والعسكرية والاستطلاع.',
    category: 'tech_military',
    maxLevel: 4,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 5,
  },
  barracks: {
    type: 'barracks',
    name: 'الثكنة العسكرية',
    shortDesc: 'منشأة التدريب العسكري لإعداد جنود المشاة والدبابات والطيران وكشافة الاستطلاع.',
    category: 'tech_military',
    maxLevel: 3,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 9,
  },
  hospital: {
    type: 'hospital',
    name: 'المستشفى الحديث',
    shortDesc: 'مركز طبي متكامل لعلاج الجرحى ورفع الجاهزية الطبية واستدامة القوات في المدينة.',
    category: 'tech_military',
    maxLevel: 5,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 2,
  },
  alliance_center: {
    type: 'alliance_center',
    name: 'مركز التحالف',
    shortDesc: 'مقر دبلوماسي يُفتح عند المبنى الرئيسي مستوى 10 لتأسيس التحالفات والمشاركة في المهام الجماعية المشتركة.',
    category: 'core',
    maxLevel: 5,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 10,
  },
  seaport: {
    type: 'seaport',
    name: 'الميناء البحري التجاري',
    shortDesc: 'رصيف شحن بحري لبناء السفن التجارية وإطلاق القوافل البحرية عبر الساحل.',
    category: 'production',
    maxLevel: 5,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 3,
  },
  offshore_rig: {
    type: 'offshore_rig',
    name: 'منصة النفط والغاز البحرية',
    shortDesc: 'منصة استكشاف بحرية لإرسال سفن المسح السيزمي واكتشاف آبار النفط وحقول الغاز.',
    category: 'tech_military',
    maxLevel: 5,
    allowMultiple: false,
    maxInstances: 1,
    minHqToBuild: 5,
  },
};

export const CITY_PLOTS: CityPlotDef[] = [
  { id: 'p-hq', gx: 2, gy: 2, districtName: 'الساحة المركزية', fixedType: 'hq' },
  { id: 'p-wh', gx: 1, gy: 2, districtName: 'المنطقة اللوجستية', fixedType: 'warehouse' },
  { id: 'p-hospital', gx: 3, gy: 1, districtName: 'الحي الطبي (موقع المستشفى)', suggestedType: 'hospital' },
  { id: 'p-alliance', gx: 3, gy: 2, districtName: 'الساحة الدبلوماسية (مركز التحالف)', suggestedType: 'alliance_center' },
  { id: 'p-wall', gx: 2, gy: 6, districtName: 'البوابة الأمنية وجسر المدينة', fixedType: 'fortifications', isPerimeter: true },

  // Interactive Coastal & Deep-Sea Zone Plots
  { id: 'p-seaport', gx: 5, gy: 0, districtName: 'خليج الميناء البحري (الساحل)', suggestedType: 'seaport', isCoastal: true },
  { id: 'p-offshore', gx: 5, gy: 1, districtName: 'المياه الإقليمية العميقة (آبار النفط والغاز)', suggestedType: 'offshore_rig', isCoastal: true },

  // Open buildable plots across city districts
  { id: 'p-1', gx: 1, gy: 0, districtName: 'الحي الشمالي الغربي' },
  { id: 'p-2', gx: 2, gy: 0, districtName: 'الضاحية الساحلية' },
  { id: 'p-3', gx: 1, gy: 1, districtName: 'مرتفع الخامات' },
  { id: 'p-4', gx: 2, gy: 1, districtName: 'القطاع الشرقي العلوي' },
  { id: 'p-5', gx: 0, gy: 2, districtName: 'سهل الغرب' },
  { id: 'p-6', gx: 4, gy: 2, districtName: 'ساحة الأبحاث' },
  { id: 'p-7', gx: 4, gy: 1, districtName: 'المنطقة الصناعية' },
  { id: 'p-8', gx: 1, gy: 3, districtName: 'الواحة الزراعية' },
  { id: 'p-9', gx: 2, gy: 3, districtName: 'الحي الأوسط الغربي' },
  { id: 'p-10', gx: 3, gy: 3, districtName: 'البوليفارد المركزي' },
  { id: 'p-11', gx: 4, gy: 3, districtName: 'الحي الأوسط الشرقي' },
  { id: 'p-12', gx: 2, gy: 4, districtName: 'قطاع الإمداد الجنوبي' },
  { id: 'p-13', gx: 3, gy: 4, districtName: 'القاعدة الجنوبية' },
  { id: 'p-14', gx: 4, gy: 4, districtName: 'مجمع الواجهة البحرية' },
];

export interface SpecializationMeta {
  id: SpecializationId;
  name: string;
  tagline: string;
  description: string;
  futureProducts: string[];
  tradeRole: string;
}

export const SPECIALIZATIONS: Record<SpecializationId, SpecializationMeta> = {
  agriculture: {
    id: 'agriculture',
    name: 'الزراعة',
    tagline: 'الأمن الغذائي والمنتجات الحيوية',
    description: 'يركز على سلاسل الغذاء المتقدمة، الصوامع الذكية، وتوريد المحاصيل الاستراتيجية لبقية المدن.',
    futureProducts: ['محاصيل مهجنة', 'وقود حيوي', 'حصص إعاشة عسكرية'],
    tradeRole: 'مورّد أساسي للغذاء والإمداد اللوجستي للجيوش والمدن الصناعية.',
  },
  industry: {
    id: 'industry',
    name: 'الصناعة',
    tagline: 'التصنيع المتقدم والمعدات',
    description: 'يركز على خطوط التجميع والمكونات الهندسية وتحويل المواد الخام إلى معدات مدنية وعسكرية.',
    futureProducts: ['مكونات هندسية', 'هياكل مدرعة', 'أنظمة أتمتة'],
    tradeRole: 'محور تحويل خامات التعدين والطاقة إلى منتجات عالية القيمة.',
  },
  mining: {
    id: 'mining',
    name: 'التعدين',
    tagline: 'استخراج المعادن والخامات الثقيلة',
    description: 'يركز على المناجم العميقة وصهر المعادن النادرة وتزويد المدن الصناعية بالسبائك.',
    futureProducts: ['سبائك فولاذية', 'معادن نادرة', 'خامات تيتانيوم'],
    tradeRole: 'المغذي الرئيسي لقطاع الصناعة والتحصينات والعتاد العسكري.',
  },
  energy: {
    id: 'energy',
    name: 'الطاقة',
    tagline: 'محطات التوليد والشبكات الذكية',
    description: 'يركز على الطاقة المتجددة والمحطات الكهربائية عالية الكفاءة لدعم المصانع ومراكز الأبحاث.',
    futureProducts: ['خلايا طاقة عالية الكثافة', 'وقود مكرر', 'بطاريات استراتيجية'],
    tradeRole: 'عصب التشغيل للمنشآت المتقدمة والمصانع الكبرى في السوق التجاري.',
  },
};

export interface ResearchTechDef {
  id: string;
  name: string;
  description: string;
  path: 'shared' | SpecializationId | 'military';
  maxLevel: number;
  requiredResearchCenterLevel: number;
  requiredHq: number;
  baseCost: ResourceBundle;
  baseDurationSec: number;
  effectLabel: string;
  lockedFuture?: boolean;
}

export const RESEARCH_TREE: ResearchTechDef[] = [
  {
    id: 'logistics_opt',
    name: 'تحسين سلاسل الإمداد',
    description: 'رفع كفاءة تدفق الموارد بين منشآت الإنتاج والمخزن المركزي.',
    path: 'shared',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 300, wood: 260, iron: 220 },
    baseDurationSec: 20 * 60,
    effectLabel: '+4% كفاءة إنتاج لكل مستوى',
  },
  {
    id: 'urban_engineering',
    name: 'الهندسة العمرانية الحديثة',
    description: 'تنظيم التخطيط الحضري واستقرار البنية التحتية للمدينة.',
    path: 'shared',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 250, wood: 350, iron: 280 },
    baseDurationSec: 25 * 60,
    effectLabel: 'تحسين متطلبات البنية التحتية وتقليل الفاقد',
  },
  {
    id: 'agri_hydroponics',
    name: 'الزراعة المائية الدقيقة',
    description: 'بحث مخصص لتخصص الزراعة يرفع إنتاج القمح ويمهد لخطوط الغذاء.',
    path: 'agriculture',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 420, wood: 280, iron: 180 },
    baseDurationSec: 30 * 60,
    effectLabel: '+6% إنتاج القمح لكل مستوى',
  },
  {
    id: 'ind_automation',
    name: 'الأتمتة الصناعية',
    description: 'بحث مخصص لتخصص الصناعة لتهيئة خطوط التصنيع المتقدمة بعد المستوى 10 من المبنى الرئيسي.',
    path: 'industry',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 260, wood: 380, iron: 360 },
    baseDurationSec: 30 * 60,
    effectLabel: '+6% إنتاج الأخشاب والجاهزية الصناعية',
  },
  {
    id: 'min_deep_shaft',
    name: 'تقنيات الحفر العميق',
    description: 'بحث مخصص لتخصص التعدين لتعزيز استخراج الحديد والمعادن.',
    path: 'mining',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 240, wood: 320, iron: 440 },
    baseDurationSec: 30 * 60,
    effectLabel: '+6% إنتاج الحديد لكل مستوى',
  },
  {
    id: 'eng_smart_grid',
    name: 'الشبكات الكهربائية الذكية',
    description: 'بحث مخصص لتخصص الطاقة لتحسين كفاءة التشغيل الشاملة.',
    path: 'energy',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 300, wood: 300, iron: 360 },
    baseDurationSec: 30 * 60,
    effectLabel: '+5% كفاءة عامة للمنشآت',
  },
  {
    id: 'maritime_logistics',
    name: 'الملاحة والتجارة البحرية',
    description: 'تحسين خطوط الشحن البحري بالميناء لرفع عائد التجارة البحرية وسرعة السفن.',
    path: 'shared',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 320, wood: 420, iron: 300 },
    baseDurationSec: 25 * 60,
    effectLabel: '+8% عوائد رحلات السفن التجارية لكل مستوى',
  },
  {
    id: 'offshore_seismic',
    name: 'المسح الجيوفيزيائي البحري',
    description: 'تقنيات متقدمة لرصد مكامن النفط والغاز الطبيعي تحت قاع البحر.',
    path: 'energy',
    maxLevel: 5,
    requiredResearchCenterLevel: 2,
    requiredHq: 6,
    baseCost: { wheat: 350, wood: 390, iron: 520 },
    baseDurationSec: 35 * 60,
    effectLabel: '+12% كمية استكشاف النفط والغاز البحري لكل مستوى',
  },
  {
    id: 'mil_recon_doctrine',
    name: 'تطوير الاستطلاع الميداني',
    description: 'رفع دقة كشافة الاستطلاع لكشف نسبة أكبر من موارد ومستويات مباني المدن المستطلعة.',
    path: 'military',
    maxLevel: 5,
    requiredResearchCenterLevel: 1,
    requiredHq: 6,
    baseCost: { wheat: 280, wood: 260, iron: 240 },
    baseDurationSec: 20 * 60,
    effectLabel: '+10 نقاط مئوية لنسبة الكشف لكل مستوى (من 20% إلى 70%)',
  },
  {
    id: 'mil_infantry_tactics',
    name: 'عقيدة المشاة والعمليات البرية',
    description: 'تطوير قدرات المشاة والدبابات والتنسيق التكتيكي في الميدان.',
    path: 'military',
    maxLevel: 3,
    requiredResearchCenterLevel: 2,
    requiredHq: 9,
    baseCost: { wheat: 500, wood: 420, iron: 540 },
    baseDurationSec: 45 * 60,
    effectLabel: 'تعزيز الجاهزية القتالية للمشاة والدبابات',
  },
  {
    id: 'mil_armor_division',
    name: 'عقيدة الدفاع الجوي المتقدم',
    description: 'تطوير تكتيكي للمراحل المتقدمة بعد المستوى 10 من المبنى الرئيسي.',
    path: 'military',
    maxLevel: 3,
    requiredResearchCenterLevel: 4,
    requiredHq: 11,
    baseCost: { wheat: 1500, wood: 1400, iron: 2000 },
    baseDurationSec: 120 * 60,
    effectLabel: 'يفتح بعد المبنى الرئيسي مستوى 10 ضمن المرحلة المتقدمة',
    lockedFuture: true,
  },
];

export interface SmartBotPlanMeta {
  id: SmartBotPlanId;
  name: string;
  tagline: string;
  targetSpec: SpecializationId;
  focusBuildings: BuildingType[];
  horizons: {
    phase: string;
    goal: string;
  }[];
}

export const SMART_BOT_PLANS: Record<SmartBotPlanId, SmartBotPlanMeta> = {
  balanced_economy: {
    id: 'balanced_economy',
    name: 'خطة الاقتصاد المتوازن',
    tagline: 'نمو متناغم للموارد الثلاثة والمخزن والميناء للوصول الآمن إلى المبنى الرئيسي مستوى 10.',
    targetSpec: 'agriculture',
    focusBuildings: ['farm', 'sawmill', 'iron_mine', 'warehouse', 'seaport', 'hq'],
    horizons: [
      { phase: 'المدى القصير (مستوى 1–4)', goal: 'تشييد المزرعة والمنشرة والمنجم ثم رفع المخزن للمستوى 2 وفتح الميناء البحري.' },
      { phase: 'المدى المتوسط (مستوى 5–7)', goal: 'اعتماد التخصص وتفعيل مركز الأبحاث وتحسين سلاسل الإمداد.' },
      { phase: 'المدى الطويل (مستوى 8–10)', goal: 'بناء الثكنة العسكرية والجاهزية للتداول في السوق عند المستوى 10.' },
    ],
  },
  industrial_mining: {
    id: 'industrial_mining',
    name: 'خطة الصناعة والتعدين الثقيل',
    tagline: 'تعظيم إنتاج الحديد والخشب لقيادة سلاسل التصنيع والتحصينات.',
    targetSpec: 'mining',
    focusBuildings: ['iron_mine', 'sawmill', 'warehouse', 'research_center', 'hq'],
    horizons: [
      { phase: 'المدى القصير (مستوى 1–4)', goal: 'تأسيس منجمَي حديد ومنشرة وتوسيع المخزن المركزي مبكرًا.' },
      { phase: 'المدى المتوسط (مستوى 5–7)', goal: 'اختيار تخصص التعدين أو الصناعة وتطوير أبحاث الحفر العميق.' },
      { phase: 'المدى الطويل (مستوى 8–10)', goal: 'دعم السوق التجاري بالسبائك والخشب وتشغيل خطوط الإنتاج المتقدمة.' },
    ],
  },
  military_defense: {
    id: 'military_defense',
    name: 'خطة الدفاع والردع الاستراتيجي',
    tagline: 'أولوية قصوى للتحصينات والمستشفى الحديث وحماية حقول الموارد.',
    targetSpec: 'industry',
    focusBuildings: ['fortifications', 'hospital', 'alliance_center', 'barracks', 'hq'],
    horizons: [
      { phase: 'المدى القصير (مستوى 1–4)', goal: 'بناء التحصينات المستوى 1 والمستشفى الحديث ومركز التحالف لتأمين المدينة.' },
      { phase: 'المدى المتوسط (مستوى 5–7)', goal: 'رفع التحصينات للمستوى 3 وتعزيز الإنتاج لدعم التدريب المستقبلي.' },
      { phase: 'المدى الطويل (مستوى 8–10)', goal: 'تشغيل الثكنة العسكرية وحملات حقول الموارد مع حامية دفاعية صلبة.' },
    ],
  },
  maritime_energy: {
    id: 'maritime_energy',
    name: 'خطة التجارة البحرية والطاقة',
    tagline: 'استثمار الساحل عبر الميناء البحري ومنصة استكشاف النفط والغاز.',
    targetSpec: 'energy',
    focusBuildings: ['seaport', 'offshore_rig', 'warehouse', 'research_center', 'hq'],
    horizons: [
      { phase: 'المدى القصير (مستوى 1–4)', goal: 'بناء الميناء البحري عند المستوى 3 وإطلاق أسطول سفن الشحن التجاري.' },
      { phase: 'المدى المتوسط (مستوى 5–7)', goal: 'تشييد منصة النفط والغاز عند المستوى 5 واعتماد تخصص الطاقة.' },
      { phase: 'المدى الطويل (مستوى 8–10)', goal: 'تكثيف مسح آبار النفط والغاز لتغذية السوق العالمي بالموارد.' },
    ],
  },
};

export interface UnitMeta {
  type: UnitType;
  name: string;
  roleDesc: string;
  attack: number;
  defense: number;
  speed: number;
  carry: number;
  cost: ResourceBundle;
  trainTimeSec: number;
  requiredBarracksLevel: number;
}

// GDD §39 Active Troop Types: جنود مشاة · دبابات · طيران + كشافة الاستطلاع
export const UNITS_META: Record<UnitType, UnitMeta> = {
  infantry: {
    type: 'infantry',
    name: 'جنود مشاة',
    roleDesc: 'القوة الأساسية للدفاع عن المدينة وحمل الموارد في العمليات الميدانية.',
    attack: 10,
    defense: 12,
    speed: 10,
    carry: 10,
    cost: { wheat: 5, wood: 3, iron: 2 },
    trainTimeSec: 30,
    requiredBarracksLevel: 1,
  },
  tank: {
    type: 'tank',
    name: 'دبابات',
    roleDesc: 'قوة برية مدرعة ثقيلة ذات قدرة اختراق عالية وحماية صلبة لخطوط القتال.',
    attack: 42,
    defense: 38,
    speed: 7,
    carry: 35,
    cost: { wheat: 18, wood: 14, iron: 36 },
    trainTimeSec: 75,
    requiredBarracksLevel: 1,
  },
  aircraft: {
    type: 'aircraft',
    name: 'طيران',
    roleDesc: 'وحدات جوية هجومية فائقة السرعة لفرض السيطرة والضربات السريعة.',
    attack: 68,
    defense: 24,
    speed: 18,
    carry: 18,
    cost: { wheat: 24, wood: 26, iron: 48 },
    trainTimeSec: 110,
    requiredBarracksLevel: 2,
  },
  scout: {
    type: 'scout',
    name: 'كشافة استطلاع',
    roleDesc: 'وحدة سريعة لكشف المدن ومواقع الموارد (20% أساسي وحتى 70% مع التطوير، ولا يلغي الدرع).',
    attack: 1,
    defense: 3,
    speed: 16,
    carry: 0,
    cost: { wheat: 4, wood: 2, iron: 1 },
    trainTimeSec: 25,
    requiredBarracksLevel: 1,
  },
};

export interface SpeedUpCardMeta {
  id: SpeedUpTierId;
  name: string;
  seconds: number;
  gemCost: number;
}

// GDD v3.1 §13: Exact 7 tiers (5h removed), starting 10 Gems then ×5 per tier
export const SPEEDUP_CARDS_META: Record<SpeedUpTierId, SpeedUpCardMeta> = {
  '1m': { id: '1m', name: 'دقيقة واحدة', seconds: 60, gemCost: 10 },
  '5m': { id: '5m', name: '5 دقائق', seconds: 5 * 60, gemCost: 50 },
  '30m': { id: '30m', name: '30 دقيقة', seconds: 30 * 60, gemCost: 250 },
  '1h': { id: '1h', name: 'ساعة واحدة', seconds: 60 * 60, gemCost: 1250 },
  '24h': { id: '24h', name: '24 ساعة', seconds: 24 * 3600, gemCost: 6250 },
  '3d': { id: '3d', name: '3 أيام', seconds: 3 * 24 * 3600, gemCost: 31250 },
  '7d': { id: '7d', name: 'أسبوع', seconds: 7 * 24 * 3600, gemCost: 156250 },
};

export const SHIELD_PACKAGES: readonly {
  id: '24h' | '3d' | '7d' | '30d';
  name: string;
  durationSec: number;
  defaultGems: number;
}[] = [
  { id: '24h', name: 'درع حماية 24 ساعة', durationSec: 24 * 3600, defaultGems: 150 },
  { id: '3d', name: 'درع حماية 3 أيام', durationSec: 3 * 24 * 3600, defaultGems: 400 },
  { id: '7d', name: 'درع حماية أسبوع', durationSec: 7 * 24 * 3600, defaultGems: 850 },
  { id: '30d', name: 'درع حماية شهر', durationSec: 30 * 24 * 3600, defaultGems: 2500 },
];

// GDD v3.1 §12 Gem Packages
export const DEFAULT_GEM_PACKAGES: GemPackageConfig[] = [
  { id: 'pack-starter', name: 'الباقة المبتدئة', baseGems: 100, bonusGems: 0, priceSar: 10 },
  { id: 'pack-small', name: 'الباقة الصغيرة', baseGems: 250, bonusGems: 0, priceSar: 25 },
  { id: 'pack-medium', name: 'الباقة المتوسطة', baseGems: 500, bonusGems: 25, priceSar: 50 },
  { id: 'pack-advanced', name: 'الباقة المتقدمة', baseGems: 1000, bonusGems: 100, priceSar: 100 },
  { id: 'pack-large', name: 'الباقة الكبيرة', baseGems: 2000, bonusGems: 300, priceSar: 200 },
  { id: 'pack-royal', name: 'الباقة الملكية', baseGems: 5000, bonusGems: 1000, priceSar: 500 },
];

export const ACTIVE_PAYMENT_METHOD_IDS: ActivePaymentMethodId[] = ['tap', 'binance'];

export const PAYMENT_METHODS_META: Record<
  ActivePaymentMethodId,
  { id: ActivePaymentMethodId; name: string; subtitle: string; requiresReceipt: boolean }
> = {
  tap: {
    id: 'tap',
    name: 'Tap Payments',
    subtitle:
      'الدفع الإلكتروني الآمن عبر صفحة Tap (مدى / Apple Pay / البطاقات الائتمانية) بالريال السعودي.',
    requiresReceipt: false,
  },
  binance: {
    id: 'binance',
    name: 'بايننس (Binance Pay)',
    subtitle: 'تحويل عبر Binance Pay أو USDT مع إرفاق صورة إيصال التحويل للمراجعة.',
    requiresReceipt: true,
  },
};

export const LEGACY_PAYMENT_METHODS_META: Record<
  LegacyPaymentMethodId,
  { id: LegacyPaymentMethodId; name: string; subtitle: string; requiresReceipt: boolean }
> = {
  apple_pay: {
    id: 'apple_pay',
    name: 'Apple Pay (سجل سابق)',
    subtitle: 'وسيلة دفع تاريخية مسجلة قبل الترقية إلى Tap Payments.',
    requiresReceipt: false,
  },
  mada: {
    id: 'mada',
    name: 'بطاقة مدى (سجل سابق)',
    subtitle: 'وسيلة دفع تاريخية مسجلة قبل الترقية إلى Tap Payments.',
    requiresReceipt: false,
  },
  bank_transfer: {
    id: 'bank_transfer',
    name: 'التحويل البنكي (سجل سابق)',
    subtitle: 'وسيلة دفع تاريخية مسجلة قبل الترقية إلى Tap Payments.',
    requiresReceipt: true,
  },
};

export function getPaymentMethodMeta(id: PaymentMethodId | string): {
  id: string;
  name: string;
  subtitle: string;
  requiresReceipt: boolean;
} {
  if (id in PAYMENT_METHODS_META) {
    return PAYMENT_METHODS_META[id as ActivePaymentMethodId];
  }
  if (id in LEGACY_PAYMENT_METHODS_META) {
    return LEGACY_PAYMENT_METHODS_META[id as LegacyPaymentMethodId];
  }
  return {
    id: String(id),
    name: String(id || 'وسيلة دفع'),
    subtitle: '',
    requiresReceipt: false,
  };
}

export const DEFAULT_GAME_SERVERS: GameServerConfig[] = [
  {
    id: 'srv-1',
    code: 'S1',
    name: 'السيرفر الأول — عاصمة التاج',
    capacity: 150,
    isOpen: false,
    note: 'السيرفر الافتتاحي (مغلق لحين فتحه لجميع اللاعبين من الإدارة)',
  },
  {
    id: 'srv-2',
    code: 'S2',
    name: 'السيرفر الثاني — آفاق الطاقة',
    capacity: 150,
    isOpen: false,
    note: 'سيرفر توسعي جديد بسعة 150 لاعبًا',
  },
];

export const DEFAULT_PAYMENT_METHODS: Record<ActivePaymentMethodId, PaymentMethodConfig> = {
  tap: {
    id: 'tap',
    enabled: true,
    discountPct: 0,
    mode: 'test',
    note: '',
    bankOrNetwork: 'Tap Payments',
    accountTitle: '',
    accountNumber: '',
    ibanOrAddress: '',
    paymentLink: '',
    instructions: '',
  },
  binance: {
    id: 'binance',
    enabled: true,
    discountPct: 0,
    note: '',
    bankOrNetwork: '',
    accountTitle: '',
    accountNumber: '',
    ibanOrAddress: '',
    paymentLink: '',
    instructions: '',
  },
};

export const MARKET_RESOURCES_META: Record<
  MarketResourceId,
  {
    id: MarketResourceId;
    name: string;
    unit: string;
    category: 'مورد أساسي' | 'طاقة بحرية';
    defaultMinPrice: number;
    defaultMaxPrice: number;
    suggestedFairPrice: number; // Reference price per 1,000 units (Gems)
  }
> = {
  wheat: {
    id: 'wheat',
    name: 'القمح الاستراتيجي',
    unit: 'وحدة',
    category: 'مورد أساسي',
    defaultMinPrice: 13.3,
    defaultMaxPrice: 28.5,
    suggestedFairPrice: 19,
  },
  wood: {
    id: 'wood',
    name: 'الأخشاب المعالجة',
    unit: 'وحدة',
    category: 'مورد أساسي',
    defaultMinPrice: 9.8,
    defaultMaxPrice: 21,
    suggestedFairPrice: 14,
  },
  iron: {
    id: 'iron',
    name: 'خام الحديد',
    unit: 'وحدة',
    category: 'مورد أساسي',
    defaultMinPrice: 7,
    defaultMaxPrice: 15,
    suggestedFairPrice: 10,
  },
  crude_oil: {
    id: 'crude_oil',
    name: 'النفط الخام البحري',
    unit: 'برميل',
    category: 'طاقة بحرية',
    defaultMinPrice: 28,
    defaultMaxPrice: 60,
    suggestedFairPrice: 40,
  },
  natural_gas: {
    id: 'natural_gas',
    name: 'الغاز الطبيعي',
    unit: 'وحدة',
    category: 'طاقة بحرية',
    defaultMinPrice: 22.4,
    defaultMaxPrice: 48,
    suggestedFairPrice: 32,
  },
};

export function isLegacyPlateauMonthlyRewards(
  list: MonthlyRewardDayConfig[] | undefined | null
): boolean {
  if (!Array.isArray(list) || list.length !== 30) return true;
  if (list.some((r) => r.day < 30 && Number(r.vipGems) > 0)) return true;
  const d1 = list[0];
  const d5 = list[4];
  const d6 = list[5];
  const d10 = list[9];
  if (!d1 || !d5 || !d6 || !d10) return true;
  return (
    Number(d1.freeWheat) === Number(d5.freeWheat) &&
    Number(d6.freeWheat) === Number(d10.freeWheat) &&
    Number(d1.vipWheat) === Number(d5.vipWheat)
  );
}

export function createDefaultMonthlyRewards(): MonthlyRewardDayConfig[] {
  const days: MonthlyRewardDayConfig[] = [];
  const speedLabelMap: Record<SpeedUpTierId, string> = {
    '1m': '1 دقيقة',
    '5m': '5 دقائق',
    '30m': '30 دقيقة',
    '1h': 'ساعة واحدة',
    '24h': '24 ساعة',
    '3d': '3 أيام',
    '7d': '7 أيام',
  };

  for (let d = 1; d <= 30; d++) {
    const isDay30 = d === 30;
    const isMajorMilestone = d % 10 === 0;
    const isMinorMilestone = d % 5 === 0;
    const step = d - 1;

    // Free track: strictly increasing daily resources + escalating speed-up cards (no gems)
    const freeSpeed: SpeedUpTierId | undefined = isDay30
      ? '1h'
      : d === 10 || d === 20 || d === 25
        ? '30m'
        : isMinorMilestone || (d >= 16 && d % 2 === 0)
          ? '5m'
          : d % 3 === 0 || d >= 22
            ? '1m'
            : undefined;

    // Paid VIP track: rich strictly increasing daily resources + escalating speed-ups; Day 30 grants +100 gems
    const vipSpeed: SpeedUpTierId = isDay30 || d === 25
      ? '24h'
      : d === 7 || d === 14 || d === 20 || d === 21 || d === 28
        ? '1h'
        : isMajorMilestone || isMinorMilestone || d >= 22
          ? '30m'
          : d >= 11 || d % 2 === 0
            ? '5m'
            : '1m';

    const freeWheat = Math.round((100 + step * 18 + Math.pow(step, 1.35) * 2.5) / 5) * 5;
    const freeWood = Math.round((85 + step * 16 + Math.pow(step, 1.35) * 2.1) / 5) * 5;
    const freeIron = Math.round((70 + step * 14 + Math.pow(step, 1.35) * 1.8) / 5) * 5;

    const vipWheat = Math.round((300 + step * 55 + Math.pow(step, 1.38) * 7.5) / 5) * 5;
    const vipWood = Math.round((260 + step * 48 + Math.pow(step, 1.38) * 6.5) / 5) * 5;
    const vipIron = Math.round((220 + step * 42 + Math.pow(step, 1.38) * 5.6) / 5) * 5;

    days.push({
      day: d,
      freeLabel: isDay30
        ? `ختام الشهر المجاني (${freeWheat} قمح · ${freeWood} خشب · ${freeIron} حديد)`
        : freeSpeed
          ? `حزمة اليوم ${d} + تسريع ${speedLabelMap[freeSpeed]}`
          : `حزمة إمداد اليوم ${d} (${freeWheat} قمح / ${freeWood} خشب / ${freeIron} حديد)`,
      freeWheat,
      freeWood,
      freeIron,
      ...(freeSpeed ? { freeSpeedUpTier: freeSpeed } : {}),
      vipLabel: isDay30
        ? 'الجائزة الكبرى (اليوم 30): 100 جوهرة + إمداد ملكي + تسريع 24 ساعة'
        : `حزمة VIP اليوم ${d} + بطاقة تسريع ${speedLabelMap[vipSpeed]}`,
      vipGems: isDay30 ? 100 : 0,
      vipWheat,
      vipWood,
      vipIron,
      vipSpeedUpTier: vipSpeed,
    });
  }
  return days;
}

export const DEFAULT_GAME_UI_THEME: GameUiThemeConfig = {
  presetId: 'sovereign_blue',
  menuLayout: 'classic_side',
  sidebarPosition: 'right',
  topbarStyle: 'standard',
  cardStyle: 'glass_dark',
  buttonShape: 'rounded',
  primaryColor: '#1D4ED8',
  accentColor: '#F59E0B',
  surfaceBgColor: '#090F1E',
  panelBgColor: '#101B33',
  borderColor: '#334155',
  textColor: '#F1F5F9',
  panelRadiusPx: 16,
  buttonRadiusPx: 12,
  glassBlurPx: 14,
  uiScalePct: 100,
  customCss: '',
};

export const GAME_UI_THEME_PRESETS: Record<
  UiVisualPresetId,
  {
    id: UiVisualPresetId;
    name: string;
    subtitle: string;
    patch: Partial<GameUiThemeConfig>;
  }
> = {
  sovereign_blue: {
    id: 'sovereign_blue',
    name: 'القيادة الزرقاء (الافتراضي)',
    subtitle: 'المظهر الملكي الكلاسيكي بدرجات الأزرق الداكن والذهب.',
    patch: {
      presetId: 'sovereign_blue',
      cardStyle: 'glass_dark',
      primaryColor: '#1D4ED8',
      accentColor: '#F59E0B',
      surfaceBgColor: '#090F1E',
      panelBgColor: '#101B33',
      borderColor: '#334155',
      textColor: '#F1F5F9',
    },
  },
  royal_gold: {
    id: 'royal_gold',
    name: 'الأوبسيديان الذهبي الملكي',
    subtitle: 'فخامة داكنة بحدود ذهبية دافئة وتوهج إمبراطوري.',
    patch: {
      presetId: 'royal_gold',
      cardStyle: 'obsidian_gold',
      primaryColor: '#B45309',
      accentColor: '#FBBF24',
      surfaceBgColor: '#0C0A09',
      panelBgColor: '#1C1917',
      borderColor: '#92400E',
      textColor: '#FEF3C7',
    },
  },
  emerald_empire: {
    id: 'emerald_empire',
    name: 'الإمبراطورية الزمردية',
    subtitle: 'واجهة تكتيكية حديثة بألوان الزمرد والفيروز المعدني.',
    patch: {
      presetId: 'emerald_empire',
      cardStyle: 'emerald_steel',
      primaryColor: '#047857',
      accentColor: '#34D399',
      surfaceBgColor: '#041210',
      panelBgColor: '#0B231E',
      borderColor: '#065F46',
      textColor: '#ECFDF5',
    },
  },
  crimson_command: {
    id: 'crimson_command',
    name: 'غرفة العمليات القرمزية',
    subtitle: 'طابع قيادي حربي بألوان الياقوت الداكن والنحاسي.',
    patch: {
      presetId: 'crimson_command',
      cardStyle: 'solid_royal',
      primaryColor: '#BE123C',
      accentColor: '#FB923C',
      surfaceBgColor: '#14080E',
      panelBgColor: '#230F19',
      borderColor: '#881337',
      textColor: '#FFF1F2',
    },
  },
};

export const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  gemPackages: DEFAULT_GEM_PACKAGES.map((p) => ({ ...p })),
  speedUpGemCosts: {
    '1m': 10,
    '5m': 50,
    '30m': 250,
    '1h': 1250,
    '24h': 6250,
    '3d': 31250,
    '7d': 156250,
  },
  instantFinishGemsPerBlock: 100,
  instantFinishBlockMinutes: 3,
  marchSpeedUpGemsPerMin: 50,
  attackBoostGems: 100,
  defenseBoostGems: 100,
  shieldPricesGems: {
    '24h': 150,
    '3d': 400,
    '7d': 850,
    '30d': 2500,
  },
  hakimPriceSar: 3000,
  hakimDurationDays: 90,
  vipPriceSar: 37.5,
  vipPriceUsd: 10,
  vipDurationDays: 30,
  marketFeePct: 5,
  marketOfferDurationDays: 7,
  marketResaleHoldDays: 14,
  marketMaxQuotaPct: 30,
  hakimBonusQuotaPct: 5,
  tradePointsPer100NetGems: 80,
  registrationFeeSar: 200,
  servers: DEFAULT_GAME_SERVERS.map((s) => ({ ...s })),
  paymentMethods: {
    tap: { ...DEFAULT_PAYMENT_METHODS.tap },
    binance: { ...DEFAULT_PAYMENT_METHODS.binance },
  },
  resourcePriceBounds: {
    wheat: { referencePrice: 19, min: 13.3, max: 28.5, enabled: true },
    wood: { referencePrice: 14, min: 9.8, max: 21, enabled: true },
    iron: { referencePrice: 10, min: 7, max: 15, enabled: true },
    crude_oil: { referencePrice: 40, min: 28, max: 60, enabled: true },
    natural_gas: { referencePrice: 32, min: 22.4, max: 48, enabled: true },
  },
  monthlyRewards: createDefaultMonthlyRewards(),
  notificationsEnabled: true,
  graphicOverrides: {},
  uiTheme: { ...DEFAULT_GAME_UI_THEME },
};

export const GAME_GRAPHIC_ASSETS_CATALOG: GameGraphicAssetMeta[] = [
  {
    key: 'building_hq',
    title: 'المقر الرئيسي (HQ)',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_hq_modern_1795465324228.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'يظهر في وسط المدينة وفي دليل البناء ولوحة الترقية.',
  },
  {
    key: 'building_warehouse',
    title: 'المستودع الاستراتيجي',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_warehouse_modern_1795465325097.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى تخزين الموارد وحماية المخزون على خريطة المدينة.',
  },
  {
    key: 'building_farm',
    title: 'المزرعة الاستراتيجية',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_farm_modern_1795465325989.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى إنتاج القمح داخل المدينة.',
  },
  {
    key: 'building_sawmill',
    title: 'المنشرة',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_sawmill_modern_1795465326460.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى إنتاج الخشب داخل المدينة.',
  },
  {
    key: 'building_iron_mine',
    title: 'منجم الحديد',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_mine_modern_1795465325866.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى إنتاج الحديد داخل المدينة.',
  },
  {
    key: 'building_research_center',
    title: 'مركز الأبحاث',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_research_modern_1795465326624.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى الأبحاث التقنية والعلوم داخل المدينة.',
  },
  {
    key: 'building_barracks',
    title: 'الثكنة العسكرية',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_barracks_modern_1795465327351.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى تدريب الجنود والمشاة والدبابات والطائرات.',
  },
  {
    key: 'building_fortifications',
    title: 'التحصينات الدفاعية والسور',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_fort_modern_1795466492259.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'السور والحصون الدفاعية المحيطة بالمدينة.',
  },
  {
    key: 'building_hospital',
    title: 'المستشفى الميداني',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_hospital_modern_1795466490862.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مبنى علاج الجرحى واستعادة القوات بعد المعارك.',
  },
  {
    key: 'building_alliance_center',
    title: 'مركز التحالف',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_alliance_modern_1795466491819.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'مقر التحالف والمهام المشتركة للسيرفر.',
  },
  {
    key: 'building_seaport',
    title: 'الميناء البحري',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_port_modern_1795467181672.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'الميناء التجاري الساحلي ومقر السفن.',
  },
  {
    key: 'building_offshore_rig',
    title: 'منصة النفط والغاز البحرية',
    category: 'buildings',
    defaultPath: '/src/assets/images/iso_offshore_rig_1795467182259.jpg',
    recommendedSize: '1024×1024 (PNG شفاف أو JPG بخلفية بيضاء)',
    maxCompressDim: 1024,
    preserveAlpha: true,
    usageNote: 'المنصة البحرية لاستخراج النفط الخام والغاز الطبيعي.',
  },
  {
    key: 'city_urban_base',
    title: 'أرضية وخريطة المدينة الرئيسية',
    category: 'maps',
    defaultPath: '/src/assets/images/city_urban_base_1795466490514.jpg',
    recommendedSize: '1920×1080 (JPG أو WEBP)',
    maxCompressDim: 1920,
    preserveAlpha: false,
    usageNote: 'الخلفية الكاملة للمدينة — يُفضّل الحفاظ على مواقع المربعات لتطابق المباني.',
  },
  {
    key: 'world_map_terrain',
    title: 'خلفية خريطة العالم',
    category: 'maps',
    defaultPath: '/src/assets/images/world_map_iso_terrain_1795466063027.jpg',
    recommendedSize: '1920×1080 (JPG أو WEBP)',
    maxCompressDim: 1920,
    preserveAlpha: false,
    usageNote: 'خلفية التضاريس في شاشة خريطة العالم والقطاعات.',
  },
  {
    key: 'login_hero',
    title: 'خلفية شاشة تسجيل الدخول',
    category: 'maps',
    defaultPath: '/src/assets/images/login_sovereign_command_1795519264931.jpg',
    recommendedSize: '1920×1080 (JPG أو WEBP)',
    maxCompressDim: 1920,
    preserveAlpha: false,
    usageNote: 'الصورة الرئيسية التي تظهر للاعبين عند فتح اللعبة وتسجيل الدخول.',
  },
  {
    key: 'commander_avatar',
    title: 'صورة القائد (الشريط العلوي)',
    category: 'characters',
    defaultPath: '/src/assets/images/commander_avatar_1795464217803.jpg',
    recommendedSize: '512×512 (JPG أو PNG)',
    maxCompressDim: 768,
    preserveAlpha: true,
    usageNote: 'أيقونة القائد الظاهرة في الشريط العلوي داخل اللعبة.',
  },
  {
    key: 'free_advisor_portrait',
    title: 'صورة المستشار المجاني (طارق)',
    category: 'characters',
    defaultPath: '/src/assets/images/free_advisor_portrait_1795468631637.jpg',
    recommendedSize: '512×512 (JPG أو PNG)',
    maxCompressDim: 768,
    preserveAlpha: true,
    usageNote: 'صورة المساعد المجاني في الزر العائم ونافذة الاستشارة.',
  },
  {
    key: 'smart_advisor_portrait',
    title: 'صورة المستشار الذكي (حكيم)',
    category: 'characters',
    defaultPath: '/src/assets/images/smart_advisor_portrait_1795468632002.jpg',
    recommendedSize: '512×512 (JPG أو PNG)',
    maxCompressDim: 768,
    preserveAlpha: true,
    usageNote: 'صورة المستشار الذكي حكيم لمشتركي الباقة الذكية.',
  },
];

export function createInitialMarketOffers(now: number): MarketOffer[] {
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  return [
    {
      id: 'offer-seed-1',
      sellerId: 'npc-iron-citadel',
      sellerName: 'القائدة نورة',
      sellerCity: 'حصن الفولاذ',
      sellerMainLevel: 10,
      resource: 'iron',
      initialQty: 1200,
      remainingQty: 1200,
      reservedQty: 0,
      unitPriceGems: 10.5,
      createdAt: now - 3 * 3600 * 1000,
      expiresAt: now - 3 * 3600 * 1000 + sevenDays,
      status: 'active',
    },
    {
      id: 'offer-seed-2',
      sellerId: 'npc-glory-city',
      sellerName: 'القائد طارق',
      sellerCity: 'مدينة المجد',
      sellerMainLevel: 10,
      resource: 'wheat',
      initialQty: 2500,
      remainingQty: 2500,
      reservedQty: 0,
      unitPriceGems: 19,
      createdAt: now - 6 * 3600 * 1000,
      expiresAt: now - 6 * 3600 * 1000 + sevenDays,
      status: 'active',
    },
    {
      id: 'offer-seed-3',
      sellerId: 'npc-gulf-port',
      sellerName: 'المهندس راشد',
      sellerCity: 'ميناء الخليج',
      sellerMainLevel: 11,
      resource: 'crude_oil',
      initialQty: 400,
      remainingQty: 400,
      reservedQty: 0,
      unitPriceGems: 40,
      createdAt: now - 9 * 3600 * 1000,
      expiresAt: now - 9 * 3600 * 1000 + sevenDays,
      status: 'active',
    },
    {
      id: 'offer-seed-4',
      sellerId: 'npc-light-gate',
      sellerName: 'الأمير سيف',
      sellerCity: 'بوابة النور',
      sellerMainLevel: 10,
      resource: 'wood',
      initialQty: 1500,
      remainingQty: 1500,
      reservedQty: 0,
      unitPriceGems: 14,
      createdAt: now - 2 * 3600 * 1000,
      expiresAt: now - 2 * 3600 * 1000 + sevenDays,
      status: 'active',
      suspiciousFlag: true,
      flagReason: 'مؤشر تداول متكرر على نفس النطاق (للمراجعة الإدارية دون حظر تلقائي)',
    },
  ];
}

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'جديدة',
  in_review: 'قيد المراجعة',
  awaiting_player: 'بانتظار رد اللاعب',
  replied: 'تم الرد',
  closed: 'مغلقة',
};

export interface QuestDef {
  id: string;
  category: 'daily' | 'weekly' | 'achievement';
  title: string;
  description: string;
  rewards: {
    wheat: number;
    wood: number;
    iron: number;
    achievementPoints: number;
    speedUp?: { tier: SpeedUpTierId; count: number };
  };
}

export const QUESTS_CATALOG: QuestDef[] = [
  {
    id: 'ach_first_farm',
    category: 'achievement',
    title: 'تأمين الغذاء الأول',
    description: 'قم ببناء مزرعة ذكية واحدة على الأقل في مدينتك.',
    rewards: {
      wheat: 180,
      wood: 120,
      iron: 90,
      achievementPoints: 20,
      speedUp: { tier: '5m', count: 1 },
    },
  },
  {
    id: 'ach_all_three_prod',
    category: 'achievement',
    title: 'ثلاثية الإنتاج الأساسية',
    description: 'امتلك مزرعة ومنشرة ومنجم حديد مكتملة البناء.',
    rewards: {
      wheat: 260,
      wood: 260,
      iron: 220,
      achievementPoints: 40,
      speedUp: { tier: '5m', count: 2 },
    },
  },
  {
    id: 'ach_hq2',
    category: 'achievement',
    title: 'توسيع المبنى الرئيسي',
    description: 'قم بترقية المبنى الرئيسي إلى المستوى 2.',
    rewards: {
      wheat: 320,
      wood: 280,
      iron: 240,
      achievementPoints: 50,
      speedUp: { tier: '30m', count: 1 },
    },
  },
  {
    id: 'ach_warehouse2',
    category: 'achievement',
    title: 'توسيع المخزن المركزي',
    description: 'طوّر المخزن المركزي إلى المستوى 2 لحماية 9,000 وحدة من الموارد.',
    rewards: {
      wheat: 300,
      wood: 300,
      iron: 200,
      achievementPoints: 45,
    },
  },
  {
    id: 'ach_fort1',
    category: 'achievement',
    title: 'درع المدينة الأول',
    description: 'شيّد التحصينات الدفاعية إلى المستوى 1.',
    rewards: {
      wheat: 280,
      wood: 320,
      iron: 300,
      achievementPoints: 60,
    },
  },
  {
    id: 'ach_hq5_spec',
    category: 'achievement',
    title: 'تحديد هوية الاقتصاد',
    description: 'صل إلى المستوى 5 من المبنى الرئيسي واختر التخصص الرئيسي لمدينتك.',
    rewards: {
      wheat: 800,
      wood: 800,
      iron: 650,
      achievementPoints: 120,
      speedUp: { tier: '1h', count: 1 },
    },
  },
  // Daily Quests (21:00 UTC daily reset)
  {
    id: 'daily_build_action',
    category: 'daily',
    title: 'حركة البناء اليومية',
    description: 'امتلك عملية بناء أو تطوير نشطة أو منشأة إنتاج واحدة على الأقل (يتجدد الساعة 21:00 بتوقيت UTC العالمي).',
    rewards: { wheat: 140, wood: 140, iron: 100, achievementPoints: 15 },
  },
  {
    id: 'daily_prod_200',
    category: 'daily',
    title: 'تدفق الموارد المستمر',
    description: 'حقق معدل إنتاج إجمالي لا يقل عن 200 وحدة/ساعة.',
    rewards: { wheat: 200, wood: 180, iron: 160, achievementPoints: 20 },
  },
  // Weekly Quests (Sunday 21:00 UTC reset)
  {
    id: 'weekly_infra_push',
    category: 'weekly',
    title: 'خطة التطوير الأسبوعية',
    description: 'حقق إجمالي مستويات مبانٍ لا يقل عن 6 مستويات في مدينتك (يبدأ الأسبوع الساعة 21:00 مساء الأحد بتوقيت UTC العالمي).',
    rewards: {
      wheat: 550,
      wood: 500,
      iron: 420,
      achievementPoints: 75,
      speedUp: { tier: '30m', count: 1 },
    },
  },
];

export const COOP_QUESTS_CATALOG: CoopQuestDef[] = [
  {
    id: 'coop_builds_30',
    title: 'حملة الإعمار الجماعية',
    description:
      'يتعاون جميع لاعبي السيرفر لإنجاز 30 ترقية مبنى إضافية إجمالاً (تُحتسب المستويات المطوّرة فوق مستوى البداية).',
    metricKey: 'total_building_upgrades',
    unitLabel: 'ترقية مبنى',
    targetValue: 30,
    minHqRequired: 10,
    requiresAllianceCenter: true,
    rewards: {
      wheat: 1500,
      wood: 1500,
      iron: 1200,
      achievementPoints: 120,
      speedUp: { tier: '30m', count: 2 },
    },
  },
  {
    id: 'coop_hq10_3',
    title: 'قادة النخبة — المستوى 10',
    description:
      'وصول 3 قادة على الأقل في نفس السيرفر إلى المبنى الرئيسي مستوى 10 لفتح عصر التحالفات الكبرى.',
    metricKey: 'hq10_players',
    unitLabel: 'قائد (HQ 10)',
    targetValue: 3,
    minHqRequired: 10,
    requiresAllianceCenter: true,
    rewards: {
      wheat: 3200,
      wood: 3200,
      iron: 2800,
      achievementPoints: 250,
      speedUp: { tier: '1h', count: 1 },
    },
  },
  {
    id: 'coop_alliance_10',
    title: 'الركيزة الدبلوماسية للسيرفر',
    description:
      'رفع مجموع مستويات مباني «مركز التحالف» لدى جميع لاعبي السيرفر إلى 10 مستويات مشتركة.',
    metricKey: 'alliance_center_levels',
    unitLabel: 'مستوى مركز تحالف',
    targetValue: 10,
    minHqRequired: 10,
    requiresAllianceCenter: true,
    rewards: {
      wheat: 2800,
      wood: 2800,
      iron: 2400,
      achievementPoints: 220,
      speedUp: { tier: '1h', count: 1 },
    },
  },
  {
    id: 'coop_research_20',
    title: 'مبادرة التفوق التقني',
    description:
      'إتمام 20 مستوى بحث علمي بشكل تراكمي بين جميع لاعبي السيرفر في مراكز الأبحاث.',
    metricKey: 'total_research_levels',
    unitLabel: 'مستوى بحث',
    targetValue: 20,
    minHqRequired: 10,
    requiresAllianceCenter: true,
    rewards: {
      wheat: 2200,
      wood: 2200,
      iron: 2600,
      achievementPoints: 180,
      speedUp: { tier: '30m', count: 2 },
    },
  },
  {
    id: 'coop_army_500',
    title: 'الجاهزية العسكرية المشتركة',
    description:
      'حشد وتدريب 500 وحدة عسكرية واستطلاعية في مجموع حاميات لاعبي السيرفر.',
    metricKey: 'total_army_units',
    unitLabel: 'وحدة عسكرية',
    targetValue: 500,
    minHqRequired: 10,
    requiresAllianceCenter: true,
    rewards: {
      wheat: 2400,
      wood: 2000,
      iron: 3000,
      achievementPoints: 200,
      speedUp: { tier: '1h', count: 1 },
    },
  },
  {
    id: 'coop_energy_1500',
    title: 'تحالف الطاقة البحرية',
    description:
      'تكوين مخزون مشترك قدره 1,500 وحدة من النفط الخام والغاز الطبيعي لدى لاعبي السيرفر.',
    metricKey: 'maritime_energy_stock',
    unitLabel: 'برميل/وحدة طاقة',
    targetValue: 1500,
    minHqRequired: 10,
    requiresAllianceCenter: true,
    rewards: {
      wheat: 3600,
      wood: 3400,
      iron: 3400,
      achievementPoints: 350,
      speedUp: { tier: '24h', count: 1 },
    },
  },
];

export const TERRAIN_LABELS: Record<TerrainType, string> = {
  plains: 'سهول زراعية',
  forest: 'غابات',
  mountains: 'جبال',
  desert: 'صحاري',
  coast: 'سواحل',
};

export const WORLD_CENTER_X = 412;
export const WORLD_CENTER_Y = 288;
export const WORLD_MIN_X = 376;
export const WORLD_MAX_X = 448;
export const WORLD_MIN_Y = 260;
export const WORLD_MAX_Y = 316;

export function getDeterministicTerrainAt(x: number, y: number): TerrainType {
  const terrainPattern: TerrainType[] = [
    'plains',
    'forest',
    'plains',
    'mountains',
    'coast',
    'desert',
    'forest',
  ];
  const idx = Math.abs(x * 7 + y * 13) % terrainPattern.length;
  return terrainPattern[idx];
}

export function createWildernessTileAt(x: number, y: number): WorldTile {
  const terrain = getDeterministicTerrainAt(x, y);
  return {
    id: `tile-${x}-${y}`,
    x,
    y,
    terrain,
    kind: 'wilderness',
    name: TERRAIN_LABELS[terrain],
    scouted: false,
  };
}

interface ResourceSiteTemplate {
  x: number;
  y: number;
  name: string;
  siteCategory: NonNullable<WorldTile['siteCategory']>;
  terrain: TerrainType;
  level: number;
  stock: ResourceBundle;
}

const STARTER_RESOURCE_SITES: Array<{
  x: number;
  y: number;
  name: string;
  siteCategory: NonNullable<WorldTile['siteCategory']>;
  terrain: TerrainType;
  level: number;
}> = [
  { x: 413, y: 286, name: 'محطة إمداد التل الشمالي', siteCategory: 'مورد استراتيجي', terrain: 'mountains', level: 2 },
  { x: 411, y: 286, name: 'مزرعة وغابة الإمداد', siteCategory: 'مورد استراتيجي', terrain: 'forest', level: 2 },
  { x: 413, y: 290, name: 'مستودع الوادي التجاري', siteCategory: 'موقع تجاري', terrain: 'plains', level: 2 },
  { x: 410, y: 290, name: 'منجم ومخزن القوافل', siteCategory: 'موقع عسكري', terrain: 'desert', level: 3 },
];

function buildResourceStockForCategory(
  siteCategory: NonNullable<WorldTile['siteCategory']>,
  level: number,
  seed: number
): ResourceBundle {
  const mult = 1 + (level - 1) * 0.45;
  const jitter = 0.9 + ((Math.abs(seed) % 5) * 0.06);
  const scale = (v: number) => Math.round((v * mult * jitter) / 10) * 10;

  switch (siteCategory) {
    case 'مورد استراتيجي':
      return { wheat: scale(1350), wood: scale(1550), iron: scale(650) };
    case 'موقع عسكري':
      return { wheat: scale(700), wood: scale(800), iron: scale(1650) };
    case 'موقع تجاري':
      return { wheat: scale(1250), wood: scale(1150), iron: scale(1100) };
    case 'موقع مراقبة':
      return { wheat: scale(950), wood: scale(1050), iron: scale(1050) };
    case 'ممر استراتيجي':
    default:
      return { wheat: scale(1400), wood: scale(950), iron: scale(900) };
  }
}

export function generateWorldResourceSites(): ResourceSiteTemplate[] {
  const sites: ResourceSiteTemplate[] = [];
  const usedKeys = new Set<string>();

  for (const s of STARTER_RESOURCE_SITES) {
    usedKeys.add(`${s.x},${s.y}`);
    sites.push({
      ...s,
      stock: buildResourceStockForCategory(s.siteCategory, s.level, s.x * 17 + s.y * 31),
    });
  }

  const categories: Array<{
    cat: NonNullable<WorldTile['siteCategory']>;
    titles: string[];
  }> = [
    { cat: 'مورد استراتيجي', titles: ['منشرة غابات الإمداد', 'صومعة الحبوب الإقليمية', 'واحة الحصاد الكبرى'] },
    { cat: 'موقع عسكري', titles: ['منجم الحديد المحصن', 'مستودع الذخيرة والمعدن', 'محجر الفولاذ الشمالي'] },
    { cat: 'موقع تجاري', titles: ['مستودع القوافل التجارية', 'سوق التبادل الإقليمي', 'محطة تموين الطرق'] },
    { cat: 'ممر استراتيجي', titles: ['مزرعة المعبر الحيوي', 'مخزن الوادي اللوجستي', 'نقطة إمداد الممر'] },
    { cat: 'موقع مراقبة', titles: ['برج تموين المرتفعات', 'مركز إمداد الاستطلاع', 'قاعدة الرصد والتموين'] },
  ];

  for (let gy = WORLD_MIN_Y + 3; gy <= WORLD_MAX_Y - 2; gy += 5) {
    for (let gx = WORLD_MIN_X + 1; gx <= WORLD_MAX_X - 1; gx += 7) {
      const hash = Math.abs(gx * 37 + gy * 73);
      const ox = gx === WORLD_CENTER_X && gy === WORLD_CENTER_Y ? 2 : ((hash % 3) - 1);
      const oy = gx === WORLD_CENTER_X && gy === WORLD_CENTER_Y ? 0 : (((hash >> 2) % 3) - 1);
      const x = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, gx + ox));
      const y = Math.max(WORLD_MIN_Y, Math.min(WORLD_MAX_Y, gy + oy));
      const key = `${x},${y}`;

      if ((x === WORLD_CENTER_X && y === WORLD_CENTER_Y) || usedKeys.has(key)) {
        continue;
      }
      usedKeys.add(key);

      const catEntry = categories[hash % categories.length];
      const title = catEntry.titles[(hash >> 3) % catEntry.titles.length];
      const dist = Math.hypot(x - WORLD_CENTER_X, y - WORLD_CENTER_Y);
      const level = Math.min(5, Math.max(1, Math.round(1 + dist / 10)));
      const terrain = getDeterministicTerrainAt(x, y);

      sites.push({
        x,
        y,
        name: `${title} (م${level})`,
        siteCategory: catEntry.cat,
        terrain,
        level,
        stock: buildResourceStockForCategory(catEntry.cat, level, hash),
      });
    }
  }

  return sites;
}

export function assignNextServerCityCoords(
  occupiedCityCoords: Array<{ x: number; y: number }>,
  resourceCoords: Array<{ x: number; y: number }>,
  seedKey = ''
): { x: number; y: number } {
  const blocked = new Set(resourceCoords.map((c) => `${c.x},${c.y}`));
  const citySet = new Set(occupiedCityCoords.map((c) => `${c.x},${c.y}`));

  let seedHash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    seedHash = (seedHash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  const preferredAngle = ((seedHash % 360) * Math.PI) / 180;

  const candidates: Array<{ x: number; y: number; ringScore: number }> = [];
  for (let y = WORLD_MIN_Y; y <= WORLD_MAX_Y; y++) {
    for (let x = WORLD_MIN_X; x <= WORLD_MAX_X; x++) {
      const key = `${x},${y}`;
      if (blocked.has(key) || citySet.has(key)) continue;
      const dx = x - WORLD_CENTER_X;
      const dy = y - WORLD_CENTER_Y;
      const distSq = dx * dx + dy * dy;
      const angle = Math.atan2(dy, dx);
      const angularBias = Math.abs(Math.atan2(Math.sin(angle - preferredAngle), Math.cos(angle - preferredAngle)));
      candidates.push({ x, y, ringScore: distSq + angularBias * 0.35 });
    }
  }
  candidates.sort((a, b) => a.ringScore - b.ringScore);

  for (const minDistSq of [9, 4, 1]) {
    for (const cand of candidates) {
      let tooClose = false;
      for (const occ of occupiedCityCoords) {
        const dx = cand.x - occ.x;
        const dy = cand.y - occ.y;
        if (dx * dx + dy * dy < minDistSq) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        return { x: cand.x, y: cand.y };
      }
    }
  }

  return { x: WORLD_CENTER_X, y: WORLD_CENTER_Y };
}

export function generateInitialWorldMap(
  now: number,
  options?: {
    playerCoords?: { x: number; y: number };
    cityName?: string;
    commanderName?: string;
  }
): WorldTile[] {
  const playerX = options?.playerCoords?.x ?? WORLD_CENTER_X;
  const playerY = options?.playerCoords?.y ?? WORLD_CENTER_Y;
  const cityName = options?.cityName ?? 'عاصمة التاج';

  const tiles: WorldTile[] = [
    {
      id: `tile-${playerX}-${playerY}`,
      x: playerX,
      y: playerY,
      terrain: getDeterministicTerrainAt(playerX, playerY),
      kind: 'player_city',
      name: cityName,
      ownerName: options?.commanderName ?? 'أنت',
      hqLevel: 1,
      points: 120,
      protectedUntil: now + PROTECTION_DURATION_MS,
      scouted: true,
      isRealPlayer: true,
    },
  ];

  const sites = generateWorldResourceSites();
  for (const site of sites) {
    if (site.x === playerX && site.y === playerY) continue;
    tiles.push({
      id: `tile-${site.x}-${site.y}`,
      x: site.x,
      y: site.y,
      terrain: site.terrain,
      kind: 'strategic_site',
      name: site.name,
      siteCategory: site.siteCategory,
      resourceLevel: site.level,
      scouted: false,
      mockLootStock: { ...site.stock },
      maxLootStock: { ...site.stock },
      lastReplenishAt: now,
    });
  }

  return tiles;
}
