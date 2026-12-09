export type JsonObject = Record<string, unknown>;

export const GAME_GRAPHIC_ASSET_KEYS = [
  'building_hq',
  'building_warehouse',
  'building_farm',
  'building_sawmill',
  'building_iron_mine',
  'building_research_center',
  'building_barracks',
  'building_fortifications',
  'building_hospital',
  'building_alliance_center',
  'building_seaport',
  'building_offshore_rig',
  'city_urban_base',
  'world_map_terrain',
  'login_hero',
  'commander_avatar',
  'free_advisor_portrait',
  'smart_advisor_portrait',
] as const;

export const GAME_GRAPHIC_ASSET_KEYS_SET = new Set<string>(GAME_GRAPHIC_ASSET_KEYS);

const KSA_OFFSET_MS = 3 * 60 * 60 * 1000;
const PROTECTION_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

function getKsaDayKey(ts: number): string {
  const d = new Date(ts + KSA_OFFSET_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function getKsaWeekKey(ts: number): string {
  const d = new Date(ts + KSA_OFFSET_MS);
  const day = d.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday));
  return `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
}

function getKsaMonthKey(ts: number): string {
  const d = new Date(ts + KSA_OFFSET_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function isLegacyPlateauMonthlyRewards(list: unknown): boolean {
  if (!Array.isArray(list) || list.length !== 30) return true;
  const rows = list as JsonObject[];
  if (rows.some((r) => Number(r?.day ?? 0) < 30 && Number(r?.vipGems ?? 0) > 0)) {
    return true;
  }
  const d1 = rows[0];
  const d5 = rows[4];
  const d6 = rows[5];
  const d10 = rows[9];
  if (!d1 || !d5 || !d6 || !d10) return true;
  return (
    Number(d1.freeWheat) === Number(d5.freeWheat) &&
    Number(d6.freeWheat) === Number(d10.freeWheat) &&
    Number(d1.vipWheat) === Number(d5.vipWheat)
  );
}

export function createDefaultMonthlyRewards() {
  const speedLabelMap: Record<string, string> = {
    '1m': '1 دقيقة',
    '5m': '5 دقائق',
    '30m': '30 دقيقة',
    '1h': 'ساعة واحدة',
    '24h': '24 ساعة',
    '3d': '3 أيام',
    '7d': '7 أيام',
  };

  const days: JsonObject[] = [];
  for (let d = 1; d <= 30; d++) {
    const isDay30 = d === 30;
    const isMajorMilestone = d % 10 === 0;
    const isMinorMilestone = d % 5 === 0;
    const step = d - 1;

    const freeSpeed = isDay30
      ? '1h'
      : d === 10 || d === 20 || d === 25
        ? '30m'
        : isMinorMilestone || (d >= 16 && d % 2 === 0)
          ? '5m'
          : d % 3 === 0 || d >= 22
            ? '1m'
            : undefined;

    const vipSpeed = isDay30 || d === 25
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

export function createDefaultAdminConfig(): JsonObject {
  return {
    gemPackages: [
      { id: 'pack-starter', name: 'الباقة المبتدئة', baseGems: 100, bonusGems: 0, priceSar: 10 },
      { id: 'pack-small', name: 'الباقة الصغيرة', baseGems: 250, bonusGems: 0, priceSar: 25 },
      { id: 'pack-medium', name: 'الباقة المتوسطة', baseGems: 500, bonusGems: 25, priceSar: 50 },
      { id: 'pack-advanced', name: 'الباقة المتقدمة', baseGems: 1000, bonusGems: 100, priceSar: 100 },
      { id: 'pack-large', name: 'الباقة الكبيرة', baseGems: 2000, bonusGems: 300, priceSar: 200 },
      { id: 'pack-royal', name: 'الباقة الملكية', baseGems: 5000, bonusGems: 1000, priceSar: 500 },
    ],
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
    servers: [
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
    ],
    paymentMethods: {
      apple_pay: {
        id: 'apple_pay',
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
      mada: {
        id: 'mada',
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
      bank_transfer: {
        id: 'bank_transfer',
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
    uiTheme: {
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
    },
  };
}

export const WORLD_CENTER_X = 412;
export const WORLD_CENTER_Y = 288;
export const WORLD_MIN_X = 376;
export const WORLD_MAX_X = 448;
export const WORLD_MIN_Y = 260;
export const WORLD_MAX_Y = 316;

export function getDeterministicTerrainAt(x: number, y: number): string {
  const terrainPattern = ['plains', 'forest', 'plains', 'mountains', 'coast', 'desert', 'forest'] as const;
  const idx = Math.abs(x * 7 + y * 13) % terrainPattern.length;
  return terrainPattern[idx];
}

function buildApiResourceStock(siteCategory: string, level: number, seed: number) {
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
    default:
      return { wheat: scale(1400), wood: scale(950), iron: scale(900) };
  }
}

export function generateWorldResourceSites(): Array<{
  x: number;
  y: number;
  name: string;
  siteCategory: string;
  terrain: string;
  level: number;
  stock: { wheat: number; wood: number; iron: number };
}> {
  const sites: Array<{
    x: number;
    y: number;
    name: string;
    siteCategory: string;
    terrain: string;
    level: number;
    stock: { wheat: number; wood: number; iron: number };
  }> = [];
  const usedKeys = new Set<string>();

  const starters = [
    { x: 413, y: 286, name: 'محطة إمداد التل الشمالي', siteCategory: 'مورد استراتيجي', terrain: 'mountains', level: 2 },
    { x: 411, y: 286, name: 'مزرعة وغابة الإمداد', siteCategory: 'مورد استراتيجي', terrain: 'forest', level: 2 },
    { x: 413, y: 290, name: 'مستودع الوادي التجاري', siteCategory: 'موقع تجاري', terrain: 'plains', level: 2 },
    { x: 410, y: 290, name: 'منجم ومخزن القوافل', siteCategory: 'موقع عسكري', terrain: 'desert', level: 3 },
  ];

  for (const s of starters) {
    usedKeys.add(`${s.x},${s.y}`);
    sites.push({
      ...s,
      stock: buildApiResourceStock(s.siteCategory, s.level, s.x * 17 + s.y * 31),
    });
  }

  const categories = [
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
      if ((x === WORLD_CENTER_X && y === WORLD_CENTER_Y) || usedKeys.has(key)) continue;
      usedKeys.add(key);

      const catEntry = categories[hash % categories.length];
      const title = catEntry.titles[(hash >> 3) % catEntry.titles.length];
      const dist = Math.hypot(x - WORLD_CENTER_X, y - WORLD_CENTER_Y);
      const level = Math.min(5, Math.max(1, Math.round(1 + dist / 10)));
      sites.push({
        x,
        y,
        name: `${title} (م${level})`,
        siteCategory: catEntry.cat,
        terrain: getDeterministicTerrainAt(x, y),
        level,
        stock: buildApiResourceStock(catEntry.cat, level, hash),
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
      if (!tooClose) return { x: cand.x, y: cand.y };
    }
  }

  return { x: WORLD_CENTER_X, y: WORLD_CENTER_Y };
}

export function generateInitialWorldMap(now: number): JsonObject[] {
  const tiles: JsonObject[] = [
    {
      id: `tile-${WORLD_CENTER_X}-${WORLD_CENTER_Y}`,
      x: WORLD_CENTER_X,
      y: WORLD_CENTER_Y,
      terrain: getDeterministicTerrainAt(WORLD_CENTER_X, WORLD_CENTER_Y),
      kind: 'player_city',
      name: 'عاصمة التاج',
      ownerName: 'أنت',
      hqLevel: 1,
      points: 120,
      protectedUntil: now + PROTECTION_DURATION_MS,
      scouted: true,
      isRealPlayer: true,
    },
  ];

  for (const site of generateWorldResourceSites()) {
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

function createInitialMarketOffers(now: number): JsonObject[] {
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

export function buildInitialPlayerState(params: {
  accountId: string;
  commanderName: string;
  email: string | null;
  phone: string | null;
  serverId: string;
  adminConfig: JsonObject;
  now: number;
  registration?: JsonObject;
  paymentOrders?: JsonObject[];
}): JsonObject {
  const { accountId, commanderName, email, phone, serverId, adminConfig, now } = params;
  const registrationFeeSar =
    typeof adminConfig.registrationFeeSar === 'number' ? adminConfig.registrationFeeSar : 200;

  return {
    version: 3,
    accountId,
    commanderName,
    cityName: 'عاصمة التاج',
    cityCoords: { x: 412, y: 288 },
    cityTerrain: 'plains',
    createdAt: now,
    lastTickAt: now,
    protectionEndsAt: now + PROTECTION_DURATION_MS,
    shieldEndsAt: null,
    combatBuffs: {
      attackBoostEndsAt: null,
      defenseBoostEndsAt: null,
    },
    resources: { wheat: 600, wood: 600, iron: 600 },
    gemLedger: {
      chargedGems: 0,
      bonusGems: 0,
      marketGems: 0,
    },
    ledger: {
      paidGems: 0,
      tradeBalance: 0,
      achievementPoints: 0,
    },
    specialization: null,
    smartBotActive: false,
    smartBotExpiresAt: null,
    hakimSubscription: {
      active: false,
      startedAt: null,
      expiresAt: null,
      renewCount: 0,
    },
    vipSubscription: {
      active: false,
      startedAt: null,
      expiresAt: null,
      renewCount: 0,
    },
    monthlyRewards: {
      claimedDays: [],
      lastClaimKsaDayKey: null,
      vipClaimsByDay: [],
    },
    botConfig: {
      planId: 'balanced_economy',
      autoDevelopCity: false,
      autoRaidResourceFields: false,
      minGarrisonReservePct: 50,
    },
    maritime: {
      cargoShips: 0,
      surveyVessels: 0,
      discoveredOilWells: 0,
      discoveredGasFields: 0,
      crudeOilStock: 0,
      naturalGasStock: 0,
      activeExpeditions: [],
    },
    buildings: [
      { id: 'b-hq', plotId: 'p-hq', type: 'hq', level: 1, targetLevel: 1, status: 'COMPLETED' },
      { id: 'b-wh', plotId: 'p-wh', type: 'warehouse', level: 1, targetLevel: 1, status: 'COMPLETED' },
      { id: 'b-wall', plotId: 'p-wall', type: 'fortifications', level: 0, targetLevel: 0, status: 'EMPTY' },
    ],
    buildQueue: [],
    researchLevels: {},
    researchQueue: [],
    units: { infantry: 0, tank: 0, aircraft: 0, scout: 0 },
    trainingQueue: [],
    marches: [],
    speedUpCards: { '1m': 2, '5m': 2, '30m': 0, '1h': 0, '24h': 0, '3d': 0, '7d': 0 },
    questClaims: {},
    coopQuestClaims: {},
    dailyResetKey: getKsaDayKey(now),
    weeklyResetKey: getKsaWeekKey(now),
    reports: [
      {
        id: 'rep-welcome',
        category: 'bot',
        title: 'توجيه المساعد المجاني: تأسيس مدينتك في ENGINORA CITY',
        summary: 'بدأت مدينتك عند المبنى الرئيسي مستوى 1 بمخزن مركزي مستوى 1 وحماية مبتدئ لمدة 14 يومًا.',
        details: [
          'تم تخصيص 600 قمح، 600 خشب، و600 حديد كبداية متساوية لجميع اللاعبين.',
          'التوقيت الرسمي داخل اللعبة هو التوقيت العالمي (UTC)، وتبدأ دورة اليوم الجديد عند الساعة 21:00 UTC.',
          'ترقية المبنى الرئيسي إلى المستوى 2 تتطلب وجود المزرعة والمنشرة والمنجم بمستوى 1.',
        ],
        createdAt: now,
        read: false,
      },
    ],
    worldMap: generateInitialWorldMap(now),
    market: {
      offers: createInitialMarketOffers(now),
      pendingBuys: [],
      tradeLedger: [],
      purchasedBatches: [],
      quotaMonthKey: getKsaMonthKey(now),
      monthlyStockSnapshot: 1800,
      usedQuotaUnits: 0,
      marketFrozenForPlayer: false,
      marketBanUntil: null,
      playerInternalDebtGems: 0,
    },
    paymentOrders: params.paymentOrders ?? [],
    financialLogs: [],
    adminAuditLogs: [],
    supportTickets: [
      {
        id: 'TKT-1001',
        accountId,
        playerName: commanderName,
        subject: 'استفسار تجريبي حول باقة الجواهر والتجارة',
        category: 'المدفوعات والمتجر',
        status: 'replied',
        createdAt: now - 3600 * 1000,
        updatedAt: now - 1800 * 1000,
        unreadByPlayer: true,
        unreadBySupport: false,
        messages: [
          {
            id: 'msg-1',
            senderRole: 'player',
            senderName: commanderName,
            text: 'مرحبًا، أين أستطيع متابعة حالة طلبات التحويل البنكي الخاصة بي؟',
            attachments: [],
            createdAt: now - 3600 * 1000,
          },
          {
            id: 'msg-2',
            senderRole: 'support',
            senderName: 'فريق الدعم الفني',
            text: 'أهلاً بك يا قائد! جميع طلبات الدفع (Apple Pay / مدى / التحويل البنكي) تظهر في قسم «المتجر والجواهر» وتتم مراجعتها يدويًا من المؤسس قبل تفعيل الجواهر.',
            attachments: [],
            createdAt: now - 1800 * 1000,
          },
        ],
      },
    ],
    telegram: {
      linked: false,
      username: '',
      verificationCode: '',
      codeExpiresAt: null,
      alerts: {
        market: true,
        purchases: true,
        offerExpiry: true,
        construction: true,
        research: true,
        army: true,
        important: true,
      },
    },
    allianceMeta: {
      currentAlliance: null,
      lastCreatedAllianceAt: null,
    },
    adminConfig,
    selectedServerId: serverId,
    registration: params.registration ?? {
      status: 'unregistered',
      nickname: commanderName,
      fullName: '',
      nationalId: '',
      email: email ?? '',
      phone: phone ?? '',
      feeAmountSar: registrationFeeSar,
      acceptedPolicies: false,
    },
    soundEnabled: true,
  };
}

export interface ApiCoopQuestDef {
  id: string;
  title: string;
  description: string;
  metricKey:
    | 'total_building_upgrades'
    | 'hq10_players'
    | 'alliance_center_levels'
    | 'total_research_levels'
    | 'total_army_units'
    | 'maritime_energy_stock';
  unitLabel: string;
  targetValue: number;
  minHqRequired: number;
  requiresAllianceCenter: boolean;
  rewards: {
    wheat: number;
    wood: number;
    iron: number;
    achievementPoints: number;
    speedUp?: { tier: string; count: number };
  };
}

export const COOP_QUESTS_CATALOG: ApiCoopQuestDef[] = [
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

