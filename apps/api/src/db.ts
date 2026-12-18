import {
  constantTimeEqualText,
  generateAccountId,
  generateId,
  generateSessionToken,
  generateSixDigitOtp,
  hashOtpCode,
  hashPassword,
  sha256Hex,
  validatePassword,
  verifyOtpCodeHash,
  verifyPassword,
} from './auth';
import {
  COOP_QUESTS_CATALOG,
  GAME_GRAPHIC_ASSET_KEYS_SET,
  JsonObject,
  WORLD_MAX_X,
  WORLD_MAX_Y,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  assignNextServerCityCoords,
  buildInitialPlayerState,
  createDefaultAdminConfig,
  generateWorldResourceSites,
  getDeterministicTerrainAt,
  isLegacyPlateauMonthlyRewards,
} from './defaults';
import { EmailPurpose } from './email';
import {
  TapEnv,
  createTapCharge,
  decryptTapVaultSecret,
  encryptTapVaultSecret,
  fetchTapCharge,
  getTapWorkerSecretsFlags,
  resolveTapSecretKey,
  resolveVaultEncryptionMasterKey,
  sha256TapHex,
  verifyTapWebhookHashstring,
} from './tap';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OTP_TTL_MS = 15 * 60 * 1000; // 15 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;

export interface PlayerRow {
  account_id: string;
  email: string | null;
  phone: string | null;
  email_verified: number;
  email_verified_at: number | null;
  password_hash: string;
  password_salt: string;
  commander_name: string;
  selected_server_id: string;
  registration_status: string;
  created_at: number;
  updated_at: number;
}

export interface PlayerStateRow {
  account_id: string;
  state_json: string;
  version: number;
  revision: number;
  last_tick_at: number;
  updated_at: number;
}

export interface ResolvedSession {
  tokenHash: string;
  subjectType: 'player' | 'admin';
  accountId: string | null;
  adminRole: string | null;
  expiresAt: number;
  player?: PlayerRow;
}

function asObject(val: unknown): JsonObject | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as JsonObject)
    : null;
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function clampNonNegativeFinite(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function normalizeAdminPaymentMethods(
  rawPm: unknown,
  defaultPm: JsonObject
): JsonObject {
  const parsedPm = asObject(rawPm) ?? {};
  const result: JsonObject = {};
  const textFields = [
    'note',
    'bankOrNetwork',
    'accountTitle',
    'accountNumber',
    'ibanOrAddress',
    'instructions',
  ] as const;

  for (const key of ['tap', 'binance'] as const) {
    const base = asObject(defaultPm[key]) ?? { id: key, enabled: true, discountPct: 0 };
    const incoming = asObject(parsedPm[key]) ?? {};
    const merged: JsonObject = {
      ...base,
      ...incoming,
      id: key,
      enabled: incoming.enabled !== undefined ? incoming.enabled !== false : base.enabled !== false,
      discountPct: Math.max(
        0,
        Math.min(90, clampNonNegativeFinite(incoming.discountPct ?? base.discountPct, 0))
      ),
    };
    if (key === 'tap') {
      delete merged.mode;
      delete merged.secretKey;
      delete merged.testSecretKey;
      delete merged.liveSecretKey;
      delete merged.webhookSecret;
      delete merged.hashString;
    }
    for (const field of textFields) {
      merged[field] =
        typeof merged[field] === 'string' ? merged[field].trim().slice(0, 400) : '';
    }
    if (typeof merged.paymentLink === 'string') {
      const trimmedLink = merged.paymentLink.trim();
      if (!trimmedLink) {
        merged.paymentLink = '';
      } else {
        const candidate = /^https?:\/\//i.test(trimmedLink)
          ? trimmedLink
          : !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmedLink)
            ? `https://${trimmedLink}`
            : trimmedLink;
        try {
          const parsedUrl = new URL(candidate);
          merged.paymentLink = parsedUrl.protocol === 'https:' ? parsedUrl.toString() : '';
        } catch {
          merged.paymentLink = '';
        }
      }
    } else {
      merged.paymentLink = '';
    }
    result[key] = merged;
  }
  return result;
}

export function redactAdminConfigForRole(
  adminConfig: JsonObject,
  role: string
): JsonObject {
  if (role === 'founder') return adminConfig;
  const pm = asObject(adminConfig.paymentMethods);
  if (!pm || !('binance' in pm)) return adminConfig;
  const nextPm: JsonObject = {};
  for (const [key, value] of Object.entries(pm)) {
    if (key !== 'binance') {
      nextPm[key] = value;
    }
  }
  return {
    ...adminConfig,
    paymentMethods: nextPm,
  };
}

function normalizeGraphicOverrides(raw: unknown): JsonObject {
  const obj = asObject(raw);
  if (!obj) return {};
  const result: JsonObject = {};
  for (const [key, val] of Object.entries(obj)) {
    if (!GAME_GRAPHIC_ASSET_KEYS_SET.has(key)) continue;
    const entry = asObject(val);
    if (!entry) continue;
    const version = Math.floor(Number(entry.version ?? 0));
    if (!Number.isFinite(version) || version < 1) continue;
    result[key] = {
      assetKey: key,
      version,
      mime: typeof entry.mime === 'string' ? entry.mime : 'image/webp',
      ...(typeof entry.width === 'number' && Number.isFinite(entry.width)
        ? { width: Math.floor(entry.width) }
        : {}),
      ...(typeof entry.height === 'number' && Number.isFinite(entry.height)
        ? { height: Math.floor(entry.height) }
        : {}),
      byteSize: Math.max(0, Math.floor(Number(entry.byteSize ?? 0) || 0)),
      updatedBy: typeof entry.updatedBy === 'string' ? entry.updatedBy : 'أ. محمد',
      updatedAt: Math.max(0, Math.floor(Number(entry.updatedAt ?? 0) || 0)),
    };
  }
  return result;
}

const UI_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;
const UI_LAYOUT_MODES = new Set(['classic_side', 'compact_side', 'top_dock', 'floating_cards']);
const UI_BUTTON_SHAPES = new Set(['rounded', 'sharp', 'pill']);
const UI_CARD_STYLES = new Set(['glass_dark', 'solid_royal', 'obsidian_gold', 'emerald_steel']);
const UI_PRESET_IDS = new Set(['sovereign_blue', 'royal_gold', 'emerald_empire', 'crimson_command']);

function sanitizeServerCustomCss(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let css = raw.slice(0, 16_000);
  css = css.replace(/[<>]/g, '');
  css = css.replace(/@(?:import|charset|namespace)\b[^;]*(?:;|$)/gi, '');
  css = css.replace(/expression\s*\(/gi, '/* blocked */(');
  css = css.replace(/behavior\s*:/gi, '/* blocked */:');
  css = css.replace(/-moz-binding\s*:/gi, '/* blocked */:');
  css = css.replace(/(?:javascript|vbscript)\s*:/gi, '/* blocked */:');
  css = css.replace(/url\s*\([^)]*\)/gi, 'none');
  return css;
}

function normalizeUiTheme(
  raw: unknown,
  fallbackTheme: JsonObject,
  stampActor?: { updatedBy?: string; updatedAt?: number }
): JsonObject {
  const src = asObject(raw) ?? {};
  const safeHex = (val: unknown, fb: unknown) =>
    typeof val === 'string' && UI_HEX_COLOR_REGEX.test(val.trim())
      ? val.trim()
      : String(fb ?? '#090F1E');
  const clamp = (val: unknown, min: number, max: number, fb: unknown) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return Number(fb ?? min);
    return Math.max(min, Math.min(max, n));
  };

  const presetId =
    typeof src.presetId === 'string' && UI_PRESET_IDS.has(src.presetId)
      ? src.presetId
      : String(fallbackTheme.presetId ?? 'sovereign_blue');
  const menuLayout =
    typeof src.menuLayout === 'string' && UI_LAYOUT_MODES.has(src.menuLayout)
      ? src.menuLayout
      : String(fallbackTheme.menuLayout ?? 'classic_side');
  const sidebarPosition = src.sidebarPosition === 'left' ? 'left' : 'right';
  const topbarStyle =
    src.topbarStyle === 'compact' || src.topbarStyle === 'elevated'
      ? src.topbarStyle
      : 'standard';
  const cardStyle =
    typeof src.cardStyle === 'string' && UI_CARD_STYLES.has(src.cardStyle)
      ? src.cardStyle
      : String(fallbackTheme.cardStyle ?? 'glass_dark');
  const buttonShape =
    typeof src.buttonShape === 'string' && UI_BUTTON_SHAPES.has(src.buttonShape)
      ? src.buttonShape
      : String(fallbackTheme.buttonShape ?? 'rounded');

  const updatedBy =
    stampActor?.updatedBy ??
    (typeof src.updatedBy === 'string' ? src.updatedBy.slice(0, 60) : undefined);
  const updatedAt =
    stampActor?.updatedAt ??
    (typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt)
      ? Math.floor(src.updatedAt)
      : undefined);

  return {
    presetId,
    menuLayout,
    sidebarPosition,
    topbarStyle,
    cardStyle,
    buttonShape,
    primaryColor: safeHex(src.primaryColor, fallbackTheme.primaryColor),
    accentColor: safeHex(src.accentColor, fallbackTheme.accentColor),
    surfaceBgColor: safeHex(src.surfaceBgColor, fallbackTheme.surfaceBgColor),
    panelBgColor: safeHex(src.panelBgColor, fallbackTheme.panelBgColor),
    borderColor: safeHex(src.borderColor, fallbackTheme.borderColor),
    textColor: safeHex(src.textColor, fallbackTheme.textColor),
    panelRadiusPx: clamp(src.panelRadiusPx, 0, 28, fallbackTheme.panelRadiusPx),
    buttonRadiusPx: clamp(src.buttonRadiusPx, 0, 24, fallbackTheme.buttonRadiusPx),
    glassBlurPx: clamp(src.glassBlurPx, 0, 24, fallbackTheme.glassBlurPx),
    uiScalePct: clamp(src.uiScalePct, 88, 115, fallbackTheme.uiScalePct),
    customCss: sanitizeServerCustomCss(src.customCss),
    ...(updatedBy ? { updatedBy } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export async function ensurePlatformConfig(
  db: D1Database,
  now: number
): Promise<JsonObject> {
  const defaultCfg = createDefaultAdminConfig();
  await db
    .prepare(
      'INSERT OR IGNORE INTO platform_config (id, config_json, updated_at) VALUES (?, ?, ?)'
    )
    .bind('default', JSON.stringify(defaultCfg), now)
    .run();

  const row = await db
    .prepare('SELECT config_json FROM platform_config WHERE id = ?')
    .bind('default')
    .first<{ config_json: string }>();

  if (!row?.config_json) return defaultCfg;
  try {
    const parsed = JSON.parse(row.config_json) as JsonObject;
    const upgradedRewards = isLegacyPlateauMonthlyRewards(parsed.monthlyRewards);
    const defaultUiTheme = asObject(defaultCfg.uiTheme) ?? {};
    const normalized: JsonObject = {
      ...defaultCfg,
      ...parsed,
      paymentMethods: normalizeAdminPaymentMethods(
        parsed.paymentMethods,
        asObject(defaultCfg.paymentMethods) ?? {}
      ),
      monthlyRewards: upgradedRewards ? defaultCfg.monthlyRewards : parsed.monthlyRewards,
      graphicOverrides: normalizeGraphicOverrides(parsed.graphicOverrides),
      uiTheme: normalizeUiTheme(parsed.uiTheme, defaultUiTheme),
    };
    if (upgradedRewards) {
      await db
        .prepare('UPDATE platform_config SET config_json = ?, updated_at = ? WHERE id = ?')
        .bind(JSON.stringify(normalized), now, 'default')
        .run();
    }
    return normalized;
  } catch {
    return defaultCfg;
  }
}

export async function updatePlatformConfig(
  db: D1Database,
  nextConfig: JsonObject,
  now: number,
  role: string = 'founder'
): Promise<JsonObject> {
  const defaultCfg = createDefaultAdminConfig();
  const current = await ensurePlatformConfig(db, now);
  const candidateRewards = nextConfig.monthlyRewards ?? current.monthlyRewards;

  const currentPm = asObject(current.paymentMethods) ?? {};
  const incomingPm = asObject(nextConfig.paymentMethods) ?? currentPm;
  const effectiveIncomingPm: JsonObject =
    role === 'founder'
      ? incomingPm
      : {
          ...incomingPm,
          ...(currentPm.binance ? { binance: currentPm.binance } : {}),
        };

  const defaultUiTheme = asObject(defaultCfg.uiTheme) ?? {};
  const hasIncomingTheme = 'uiTheme' in nextConfig && nextConfig.uiTheme !== undefined;
  const actorLabel = role === 'partner' ? 'أ. سامي' : 'أ. محمد';
  const resolvedUiTheme = hasIncomingTheme
    ? normalizeUiTheme(nextConfig.uiTheme, defaultUiTheme, {
        updatedBy: actorLabel,
        updatedAt: now,
      })
    : normalizeUiTheme(current.uiTheme, defaultUiTheme);

  const merged = {
    ...current,
    ...nextConfig,
    paymentMethods: normalizeAdminPaymentMethods(
      effectiveIncomingPm,
      asObject(defaultCfg.paymentMethods) ?? {}
    ),
    monthlyRewards: isLegacyPlateauMonthlyRewards(candidateRewards)
      ? defaultCfg.monthlyRewards
      : candidateRewards,
    graphicOverrides: normalizeGraphicOverrides(current.graphicOverrides),
    uiTheme: resolvedUiTheme,
  };
  await db
    .prepare(
      'UPDATE platform_config SET config_json = ?, updated_at = ? WHERE id = ?'
    )
    .bind(JSON.stringify(merged), now, 'default')
    .run();
  return merged;
}

export async function findPlayerByEmail(
  db: D1Database,
  email: string
): Promise<PlayerRow | null> {
  return (
    (await db
      .prepare('SELECT * FROM players WHERE email = ? LIMIT 1')
      .bind(email)
      .first<PlayerRow>()) ?? null
  );
}

export async function findPlayerByPhone(
  db: D1Database,
  phone: string
): Promise<PlayerRow | null> {
  return (
    (await db
      .prepare('SELECT * FROM players WHERE phone = ? LIMIT 1')
      .bind(phone)
      .first<PlayerRow>()) ?? null
  );
}

export async function findPlayerById(
  db: D1Database,
  accountId: string
): Promise<PlayerRow | null> {
  return (
    (await db
      .prepare('SELECT * FROM players WHERE account_id = ? LIMIT 1')
      .bind(accountId)
      .first<PlayerRow>()) ?? null
  );
}

export async function findPlayerByIdentifier(
  db: D1Database,
  rawIdentifier: string,
  normalizeEmailFn: (v: unknown) => string | null,
  normalizePhoneFn: (v: unknown) => string | null
): Promise<PlayerRow | null> {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return null;

  const asEmail = normalizeEmailFn(trimmed);
  if (asEmail) {
    return findPlayerByEmail(db, asEmail);
  }

  if (/^ENG-[0-9A-F]{4,16}$/i.test(trimmed)) {
    return findPlayerById(db, trimmed.toUpperCase());
  }

  const asPhone = normalizePhoneFn(trimmed);
  if (asPhone) {
    const byPhone = await findPlayerByPhone(db, asPhone);
    if (byPhone) return byPhone;
  }

  return (
    (await db
      .prepare('SELECT * FROM players WHERE LOWER(commander_name) = ? LIMIT 1')
      .bind(trimmed.toLowerCase())
      .first<PlayerRow>()) ?? null
  );
}

export async function createPlayerAccount(
  db: D1Database,
  params: {
    email: string | null;
    phone: string | null;
    passwordHash: string;
    passwordSalt: string;
    commanderName: string;
    serverId: string;
    adminConfig: JsonObject;
    now: number;
    registration?: JsonObject;
    paymentOrders?: JsonObject[];
  }
): Promise<{ ok: true; player: PlayerRow; state: JsonObject; revision: number } | { ok: false; status: number; error: string }> {
  if (params.email) {
    const dupEmail = await findPlayerByEmail(db, params.email);
    if (dupEmail) {
      return { ok: false, status: 409, error: 'البريد الإلكتروني مسجل مسبقًا.' };
    }
  }
  if (params.phone) {
    const dupPhone = await findPlayerByPhone(db, params.phone);
    if (dupPhone) {
      return { ok: false, status: 409, error: 'رقم الجوال مسجل مسبقًا.' };
    }
  }

  const servers = asArray(params.adminConfig.servers) as JsonObject[];
  const validServer =
    servers.find((s) => s.id === params.serverId)?.id ??
    servers[0]?.id ??
    'srv-1';
  const regStatus =
    typeof params.registration?.status === 'string' &&
    params.registration.status === 'pending'
      ? 'pending'
      : 'unregistered';

  for (let attempt = 0; attempt < 6; attempt++) {
    const accountId = generateAccountId();
    const initialState = buildInitialPlayerState({
      accountId,
      commanderName: params.commanderName,
      email: params.email,
      phone: params.phone,
      serverId: String(validServer),
      adminConfig: params.adminConfig,
      now: params.now,
      registration: params.registration,
      paymentOrders: params.paymentOrders,
    });

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO players (
              account_id, email, phone, email_verified, email_verified_at,
              password_hash, password_salt, commander_name, selected_server_id,
              registration_status, created_at, updated_at
            ) VALUES (?, ?, ?, 0, NULL, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            accountId,
            params.email,
            params.phone,
            params.passwordHash,
            params.passwordSalt,
            params.commanderName,
            String(validServer),
            regStatus,
            params.now,
            params.now
          ),
        db
          .prepare(
            `INSERT INTO player_states (
              account_id, state_json, version, revision, last_tick_at, updated_at
            ) VALUES (?, ?, 3, 1, ?, ?)`
          )
          .bind(accountId, JSON.stringify(initialState), params.now, params.now),
      ]);

      const player = await findPlayerById(db, accountId);
      if (!player) {
        return { ok: false, status: 500, error: 'تعذر قراءة الحساب بعد إنشائه.' };
      }
      return { ok: true, player, state: initialState, revision: 1 };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('players.email')) {
        return { ok: false, status: 409, error: 'البريد الإلكتروني مسجل مسبقًا.' };
      }
      if (msg.includes('players.phone')) {
        return { ok: false, status: 409, error: 'رقم الجوال مسجل مسبقًا.' };
      }
      if (msg.includes('players.account_id') || msg.includes('PRIMARY KEY')) {
        continue; // Retry with a fresh random account_id
      }
      throw err;
    }
  }

  return {
    ok: false,
    status: 500,
    error: 'تعذر توليد معرّف حساب فريد، يرجى إعادة المحاولة.',
  };
}

export async function createSession(
  db: D1Database,
  params: {
    subjectType: 'player' | 'admin';
    accountId: string | null;
    adminRole: string | null;
    now: number;
  }
): Promise<{ token: string; expiresAt: number }> {
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = params.now + SESSION_TTL_MS;

  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(params.now),
    db
      .prepare(
        `INSERT INTO sessions (token_hash, subject_type, account_id, admin_role, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(
        tokenHash,
        params.subjectType,
        params.accountId,
        params.adminRole,
        expiresAt,
        params.now
      ),
  ]);

  return { token, expiresAt };
}

export async function resolveSessionByToken(
  db: D1Database,
  token: string,
  now: number
): Promise<ResolvedSession | null> {
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT token_hash, subject_type, account_id, admin_role, expires_at
       FROM sessions
       WHERE token_hash = ? AND expires_at > ?
       LIMIT 1`
    )
    .bind(tokenHash, now)
    .first<{
      token_hash: string;
      subject_type: 'player' | 'admin';
      account_id: string | null;
      admin_role: string | null;
      expires_at: number;
    }>();

  if (!row) return null;

  if (row.subject_type === 'player') {
    if (!row.account_id) return null;
    const player = await findPlayerById(db, row.account_id);
    if (!player) return null;
    return {
      tokenHash: row.token_hash,
      subjectType: 'player',
      accountId: row.account_id,
      adminRole: null,
      expiresAt: row.expires_at,
      player,
    };
  }

  return {
    tokenHash: row.token_hash,
    subjectType: 'admin',
    accountId: null,
    adminRole: row.admin_role ?? 'founder',
    expiresAt: row.expires_at,
  };
}

export async function revokeSessionByToken(
  db: D1Database,
  token: string
): Promise<void> {
  const tokenHash = await sha256Hex(token);
  await db
    .prepare('DELETE FROM sessions WHERE token_hash = ?')
    .bind(tokenHash)
    .run();
}

export async function issueEmailCode(
  db: D1Database,
  params: {
    accountId: string;
    email: string;
    purpose: EmailPurpose;
    now: number;
  }
): Promise<
  | { ok: true; codeId: string; code: string; expiresAt: number }
  | { ok: false; status: number; retryAfterSec: number; error: string }
> {
  const recent = await db
    .prepare(
      `SELECT created_at FROM email_codes
       WHERE email = ? AND purpose = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(params.email, params.purpose)
    .first<{ created_at: number }>();

  if (recent && params.now - recent.created_at < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSec = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (params.now - recent.created_at)) / 1000
    );
    return {
      ok: false,
      status: 429,
      retryAfterSec,
      error: `يرجى الانتظار ${retryAfterSec} ثانية قبل طلب كود جديد.`,
    };
  }

  const code = generateSixDigitOtp();
  const { codeHash, codeSalt } = await hashOtpCode(code);
  const codeId = generateId('otp');
  const expiresAt = params.now + OTP_TTL_MS;

  await db.batch([
    db
      .prepare(
        `UPDATE email_codes
         SET used_at = ?
         WHERE account_id = ? AND purpose = ? AND used_at IS NULL`
      )
      .bind(params.now, params.accountId, params.purpose),
    db
      .prepare(
        `INSERT INTO email_codes (
          id, account_id, email, purpose, code_hash, code_salt, attempts, expires_at, used_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, NULL, ?)`
      )
      .bind(
        codeId,
        params.accountId,
        params.email,
        params.purpose,
        codeHash,
        codeSalt,
        expiresAt,
        params.now
      ),
  ]);

  return { ok: true, codeId, code, expiresAt };
}

export async function deleteEmailCodeById(
  db: D1Database,
  codeId: string
): Promise<void> {
  await db.prepare('DELETE FROM email_codes WHERE id = ?').bind(codeId).run();
}

export async function verifyAndConsumeEmailCode(
  db: D1Database,
  params: {
    email: string;
    purpose: EmailPurpose;
    code: string;
    now: number;
  }
): Promise<
  | { ok: true; accountId: string; email: string }
  | { ok: false; status: number; error: string }
> {
  const cleanCode = params.code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, status: 400, error: 'يجب إدخال كود مكون من 6 أرقام.' };
  }

  const row = await db
    .prepare(
      `SELECT id, account_id, email, code_hash, code_salt, attempts, expires_at, used_at
       FROM email_codes
       WHERE email = ? AND purpose = ? AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(params.email, params.purpose)
    .first<{
      id: string;
      account_id: string;
      email: string;
      code_hash: string;
      code_salt: string;
      attempts: number;
      expires_at: number;
      used_at: number | null;
    }>();

  if (!row) {
    return {
      ok: false,
      status: 400,
      error: 'لا يوجد كود نشط لهذا البريد الإلكتروني. اطلب كودًا جديدًا.',
    };
  }

  if (row.expires_at <= params.now) {
    return {
      ok: false,
      status: 400,
      error: 'انتهت صلاحية الكود (15 دقيقة). يرجى طلب كود جديد.',
    };
  }

  if (row.attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      error: 'تم تجاوز الحد الأقصى لمحاولات التحقق. يرجى طلب كود جديد.',
    };
  }

  const matched = await verifyOtpCodeHash(cleanCode, row.code_hash, row.code_salt);
  if (!matched) {
    const nextAttempts = row.attempts + 1;
    await db
      .prepare(
        `UPDATE email_codes
         SET attempts = ?, used_at = CASE WHEN ? >= ? THEN ? ELSE used_at END
         WHERE id = ? AND used_at IS NULL`
      )
      .bind(nextAttempts, nextAttempts, OTP_MAX_ATTEMPTS, params.now, row.id)
      .run();

    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `الكود غير صحيح. المحاولات المتبقية: ${remaining}.`
          : 'الكود غير صحيح وتم إبطاله لكثرة المحاولات. يرجى طلب كود جديد.',
    };
  }

  const consumeRes = await db
    .prepare(
      `UPDATE email_codes
       SET used_at = ?
       WHERE id = ? AND used_at IS NULL AND expires_at > ? AND attempts < ?`
    )
    .bind(params.now, row.id, params.now, OTP_MAX_ATTEMPTS)
    .run();

  if (!consumeRes.meta || consumeRes.meta.changes !== 1) {
    return {
      ok: false,
      status: 400,
      error: 'تم استخدام هذا الكود مسبقًا أو انتهت صلاحيته.',
    };
  }

  return { ok: true, accountId: row.account_id, email: row.email };
}

export async function getPlayerStateWithConfig(
  db: D1Database,
  accountId: string,
  now: number
): Promise<{
  state: JsonObject;
  revision: number;
  adminConfig: JsonObject;
} | null> {
  const adminConfig = await ensurePlatformConfig(db, now);
  const row = await db
    .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(accountId)
    .first<PlayerStateRow>();

  if (!row) return null;
  const parsed = JSON.parse(row.state_json) as JsonObject;
  const syncedState: JsonObject = {
    ...parsed,
    accountId,
    adminConfig,
  };
  return {
    state: syncedState,
    revision: row.revision,
    adminConfig,
  };
}

function sanitizeClientStateAgainstServer(params: {
  accountId: string;
  clientState: JsonObject;
  existingState: JsonObject;
  platformConfig: JsonObject;
  now: number;
}): JsonObject {
  const { accountId, clientState, existingState, platformConfig, now } = params;

  const existingGemLedger = asObject(existingState.gemLedger) ?? {
    chargedGems: 0,
    bonusGems: 0,
    marketGems: 0,
  };
  const clientGemLedger = asObject(clientState.gemLedger) ?? {};

  const serverCharged = clampNonNegativeFinite(existingGemLedger.chargedGems, 0);
  const serverBonus = clampNonNegativeFinite(existingGemLedger.bonusGems, 0);
  const requestedCharged = clampNonNegativeFinite(
    clientGemLedger.chargedGems,
    serverCharged
  );
  const requestedBonus = clampNonNegativeFinite(
    clientGemLedger.bonusGems,
    serverBonus
  );
  const requestedMarket = clampNonNegativeFinite(
    clientGemLedger.marketGems,
    clampNonNegativeFinite(existingGemLedger.marketGems, 0)
  );

  // Charged gems can only increase via Admin approval, never from client autosave
  const safeCharged = Math.min(serverCharged, requestedCharged);

  // Bonus gems can decrease on spending, or increase up to 100 ONLY on active VIP Day-30 monthly reward
  const existingVip = asObject(existingState.vipSubscription) ?? {};
  const vipActive =
    Boolean(existingVip.active) &&
    typeof existingVip.expiresAt === 'number' &&
    existingVip.expiresAt > now;
  const existingMonthly = asObject(existingState.monthlyRewards) ?? {};
  const clientMonthly = asObject(clientState.monthlyRewards) ?? {};
  const claimedVipDay30 =
    vipActive &&
    asArray(clientMonthly.vipClaimsByDay).includes(30) &&
    !asArray(existingMonthly.vipClaimsByDay).includes(30);
  const maxAllowedBonus = serverBonus + (claimedVipDay30 ? 100 : 0);
  const safeBonus = Math.min(maxAllowedBonus, requestedBonus);

  const existingLedger = asObject(existingState.ledger) ?? {};
  const clientLedger = asObject(clientState.ledger) ?? {};
  const safeTotalGems =
    Math.floor(safeCharged) + Math.floor(safeBonus) + Math.floor(requestedMarket);

  // Preserve Admin-reviewed registration status; allow resubmission when rejected with receipt
  const existingReg = asObject(existingState.registration) ?? {};
  const clientReg = asObject(clientState.registration) ?? {};
  const existingRegStatus = String(existingReg.status ?? 'unregistered');
  const clientRegStatus = String(clientReg.status ?? existingRegStatus);
  const clientHasReceipt =
    (typeof clientReg.receiptPreviewUrl === 'string' &&
      clientReg.receiptPreviewUrl.trim().length > 0) ||
    (typeof clientReg.receiptId === 'string' &&
      /^rcp-[a-f0-9]{16}$/.test(clientReg.receiptId));

  let mergedReg: JsonObject;
  if (existingRegStatus === 'approved') {
    mergedReg = {
      ...clientReg,
      ...existingReg,
      status: 'approved',
    };
  } else if (existingRegStatus === 'rejected') {
    if (clientRegStatus === 'pending' && clientHasReceipt) {
      mergedReg = {
        ...existingReg,
        ...clientReg,
        status: 'pending',
      };
      delete mergedReg.reviewedAt;
      delete mergedReg.reviewedBy;
      delete mergedReg.reviewNote;
    } else {
      mergedReg = {
        ...clientReg,
        ...existingReg,
        status: 'rejected',
      };
    }
  } else {
    const allowedStatus =
      clientRegStatus === 'pending' ? 'pending' : 'unregistered';
    mergedReg = {
      ...existingReg,
      ...clientReg,
      status: allowedStatus,
    };
    delete mergedReg.reviewedAt;
    delete mergedReg.reviewedBy;
    delete mergedReg.reviewNote;
  }

  // Preserve existing payment orders' statuses & admin reviews; allow only new pending orders
  const existingOrders = asArray(existingState.paymentOrders)
    .map(asObject)
    .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));
  const existingOrdersMap = new Map<string, JsonObject>();
  for (const ord of existingOrders) {
    existingOrdersMap.set(String(ord.id), ord);
  }

  const clientOrders = asArray(clientState.paymentOrders)
    .map(asObject)
    .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));

  const newPendingOrders: JsonObject[] = [];
  for (const ord of clientOrders) {
    const id = String(ord.id);
    if (!existingOrdersMap.has(id)) {
      newPendingOrders.push({
        ...ord,
        accountId,
        status: 'pending',
        reviewedAt: undefined,
        reviewedBy: undefined,
      });
    }
  }
  const mergedOrders = [...newPendingOrders, ...existingOrders];

  // Preserve market admin controls (freeze, ban, internal debt, admin_cancelled offers)
  const existingMarket = asObject(existingState.market) ?? {};
  const clientMarket = asObject(clientState.market) ?? {};
  const existingOffers = asArray(existingMarket.offers)
    .map(asObject)
    .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));
  const adminCancelledIds = new Set(
    existingOffers
      .filter((o) => o.status === 'admin_cancelled')
      .map((o) => String(o.id))
  );
  const clientOffers = asArray(clientMarket.offers)
    .map(asObject)
    .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));
  const seenOfferIds = new Set<string>();
  const mergedOffers = clientOffers.map((o) => {
    const id = String(o.id);
    seenOfferIds.add(id);
    if (adminCancelledIds.has(id)) {
      return existingOffers.find((e) => String(e.id) === id) ?? o;
    }
    return o;
  });
  for (const existingOffer of existingOffers) {
    const id = String(existingOffer.id);
    if (adminCancelledIds.has(id) && !seenOfferIds.has(id)) {
      mergedOffers.push(existingOffer);
    }
  }

  const mergedMarket: JsonObject = {
    ...existingMarket,
    ...clientMarket,
    offers: mergedOffers,
    marketFrozenForPlayer: Boolean(existingMarket.marketFrozenForPlayer),
    marketBanUntil: existingMarket.marketBanUntil ?? null,
    playerInternalDebtGems: clampNonNegativeFinite(
      existingMarket.playerInternalDebtGems,
      0
    ),
  };

  // Preserve Hakim / SmartBot & VIP subscription locks (SmartBot ONLY allowed when paid Hakim subscription is active)
  const existingHakim = asObject(existingState.hakimSubscription) ?? {};
  const existingHakimExpiresAt =
    typeof existingHakim.expiresAt === 'number' ? existingHakim.expiresAt : null;
  const hakimSubValid =
    Boolean(existingHakim.active) &&
    existingHakimExpiresAt !== null &&
    existingHakimExpiresAt > now;

  // Protect tradeBalance: oil ships, natural gas, crude oil, and maritime gathering NEVER add to tradeBalance.
  // Only verified new market sales of wheat/wood/iron for this player's commanderName can increase tradeBalance.
  const existingCommanderName = String(existingState.commanderName ?? '').trim();
  const existingTradeLedgerIds = new Set(
    asArray(existingMarket.tradeLedger)
      .map(asObject)
      .map((t) => String(t?.id ?? ''))
      .filter(Boolean)
  );
  const legitimateMarketTradePoints = asArray(clientMarket.tradeLedger)
    .map(asObject)
    .filter(
      (t): t is JsonObject =>
        Boolean(t && typeof t.id === 'string' && !existingTradeLedgerIds.has(String(t.id)))
    )
    .reduce((acc, entry) => {
      const resType = String(entry.resource ?? '');
      if (
        entry.action !== 'buy' ||
        resType === 'crude_oil' ||
        resType === 'natural_gas' ||
        String(entry.sellerName ?? '').trim() !== existingCommanderName
      ) {
        return acc;
      }
      const pts = Number(entry.tradePointsEarned ?? 0);
      return acc + (Number.isFinite(pts) && pts > 0 ? pts : 0);
    }, 0);
  const serverTradeBalance = clampNonNegativeFinite(existingLedger.tradeBalance, 0);
  const requestedTradeBalance = clampNonNegativeFinite(
    clientLedger.tradeBalance,
    serverTradeBalance
  );
  const safeTradeBalance = Number(
    Math.min(requestedTradeBalance, serverTradeBalance + legitimateMarketTradePoints).toFixed(2)
  );

  // Preserve existing server financialLogs & all adminAuditLogs
  const existingFinLogs = asArray(existingState.financialLogs)
    .map(asObject)
    .filter((f): f is JsonObject => Boolean(f && typeof f.id === 'string'));
  const existingFinIds = new Set(existingFinLogs.map((f) => String(f.id)));
  const clientFinLogs = asArray(clientState.financialLogs)
    .map(asObject)
    .filter(
      (f): f is JsonObject =>
        Boolean(f && typeof f.id === 'string' && !existingFinIds.has(String(f.id)))
    );

  // Validate selectedServerId
  const validServerIds = new Set(
    asArray(platformConfig.servers)
      .map(asObject)
      .map((s) => String(s?.id ?? ''))
      .filter(Boolean)
  );
  const requestedServerId =
    typeof clientState.selectedServerId === 'string'
      ? clientState.selectedServerId
      : String(existingState.selectedServerId ?? 'srv-1');
  const safeServerId = validServerIds.has(requestedServerId)
    ? requestedServerId
    : String(existingState.selectedServerId ?? 'srv-1');

  return {
    ...existingState,
    ...clientState,
    version: 3,
    accountId,
    createdAt: existingState.createdAt ?? now,
    protectionEndsAt: existingState.protectionEndsAt ?? now,
    adminConfig: platformConfig,
    selectedServerId: safeServerId,
    gemLedger: {
      chargedGems: Number(safeCharged.toFixed(2)),
      bonusGems: Number(safeBonus.toFixed(2)),
      marketGems: Number(requestedMarket.toFixed(2)),
    },
    ledger: {
      paidGems: safeTotalGems,
      tradeBalance: safeTradeBalance,
      achievementPoints: clampNonNegativeFinite(
        clientLedger.achievementPoints,
        clampNonNegativeFinite(existingLedger.achievementPoints, 0)
      ),
    },
    hakimSubscription: {
      ...existingHakim,
      active: hakimSubValid,
      expiresAt: hakimSubValid ? existingHakimExpiresAt : null,
    },
    vipSubscription: existingState.vipSubscription,
    smartBotActive: hakimSubValid ? Boolean(clientState.smartBotActive ?? true) : false,
    smartBotExpiresAt: hakimSubValid ? existingHakimExpiresAt : null,
    registration: mergedReg,
    paymentOrders: mergedOrders,
    coopQuestClaims: asObject(existingState.coopQuestClaims) ?? {},
    market: mergedMarket,
    adminAuditLogs: asArray(existingState.adminAuditLogs),
    financialLogs: [...clientFinLogs, ...existingFinLogs],
    ...(typeof existingState.lastAdminSyncAt === 'number'
      ? { lastAdminSyncAt: existingState.lastAdminSyncAt }
      : {}),
  };
}

export async function savePlayerStateSafely(
  db: D1Database,
  params: {
    accountId: string;
    clientState: JsonObject;
    expectedRevision: number;
    now: number;
  }
): Promise<
  | { ok: true; revision: number; state: JsonObject; adminConfig: JsonObject }
  | {
      ok: false;
      conflict: true;
      serverRevision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; conflict: false; status: number; error: string }
> {
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const row = await db
    .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(params.accountId)
    .first<PlayerStateRow>();

  if (!row) {
    return { ok: false, conflict: false, status: 404, error: 'حالة اللاعب غير موجودة.' };
  }

  const existingState = JSON.parse(row.state_json) as JsonObject;
  const existingAdminSyncAt = Number(existingState.lastAdminSyncAt ?? 0);
  const clientAdminSyncAt = Number(params.clientState.lastAdminSyncAt ?? 0);
  if (params.expectedRevision !== row.revision || existingAdminSyncAt > clientAdminSyncAt) {
    return {
      ok: false,
      conflict: true,
      serverRevision: row.revision,
      state: { ...existingState, accountId: params.accountId, adminConfig },
      adminConfig,
    };
  }

  const sanitizedState = sanitizeClientStateAgainstServer({
    accountId: params.accountId,
    clientState: params.clientState,
    existingState,
    platformConfig: adminConfig,
    now: params.now,
  });

  const serialized = JSON.stringify(sanitizedState);
  if (serialized.length > 1_600_000) {
    return {
      ok: false,
      conflict: false,
      status: 413,
      error: 'حجم بيانات الحالة كبير جدًا (يرجى ضغط صور الفواتير والمرفقات قبل الإرسال).',
    };
  }

  const commanderName =
    typeof sanitizedState.commanderName === 'string' &&
    sanitizedState.commanderName.trim()
      ? sanitizedState.commanderName.trim()
      : 'القائد سيف';
  const serverId = String(sanitizedState.selectedServerId ?? 'srv-1');
  const regObj = asObject(sanitizedState.registration);
  const regStatus = String(regObj?.status ?? 'unregistered');

  const updateRes = await db
    .prepare(
      `UPDATE player_states
       SET state_json = ?, version = 3, revision = revision + 1, last_tick_at = ?, updated_at = ?
       WHERE account_id = ? AND revision = ?`
    )
    .bind(serialized, params.now, params.now, params.accountId, params.expectedRevision)
    .run();

  if (!updateRes.meta || updateRes.meta.changes !== 1) {
    const latestRow = await db
      .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
      .bind(params.accountId)
      .first<PlayerStateRow>();
    const latestState = latestRow
      ? ({ ...(JSON.parse(latestRow.state_json) as JsonObject), accountId: params.accountId, adminConfig })
      : existingState;
    return {
      ok: false,
      conflict: true,
      serverRevision: latestRow?.revision ?? row.revision,
      state: latestState,
      adminConfig,
    };
  }

  await db
    .prepare(
      `UPDATE players
       SET commander_name = ?, selected_server_id = ?, registration_status = ?, updated_at = ?
       WHERE account_id = ?`
    )
    .bind(commanderName, serverId, regStatus, params.now, params.accountId)
    .run();

  return {
    ok: true,
    revision: row.revision + 1,
    state: sanitizedState,
    adminConfig,
  };
}

export async function submitPlayerPaymentOrderSafely(
  db: D1Database,
  params: {
    accountId: string;
    productType: 'gem_package' | 'hakim_sub' | 'vip_sub' | 'registration_fee';
    productId: string;
    paymentMethod: 'tap' | 'binance';
    transferRef?: string;
    receiptName?: string;
    receiptId?: string;
    now: number;
  }
): Promise<
  | {
      ok: true;
      order: JsonObject;
      revision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; status: number; error: string }
> {
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const player = await findPlayerById(db, params.accountId);
  if (!player) {
    return { ok: false, status: 404, error: 'الحساب غير موجود في قاعدة البيانات.' };
  }

  const paymentMethodsObj = asObject(adminConfig.paymentMethods) ?? {};
  const pmCfg = asObject(paymentMethodsObj[params.paymentMethod]);
  const pmEnabled = pmCfg ? pmCfg.enabled !== false : true;
  if (!pmEnabled) {
    return { ok: false, status: 400, error: 'وسيلة الدفع المختارة متوقفة حاليًا من الإدارة.' };
  }

  let title = '';
  let baseAmountSar = 0;
  if (params.productType === 'gem_package') {
    const gemPacks = asArray(adminConfig.gemPackages)
      .map(asObject)
      .filter((p): p is JsonObject => Boolean(p && typeof p.id === 'string'));
    const pack = gemPacks.find((p) => String(p.id) === params.productId);
    if (!pack) {
      return { ok: false, status: 400, error: 'باقة الجواهر المحددة غير موجودة.' };
    }
    const baseGems = clampNonNegativeFinite(pack.baseGems, 0);
    const bonusGems = clampNonNegativeFinite(pack.bonusGems, 0);
    baseAmountSar = clampNonNegativeFinite(pack.priceSar, 0);
    title = `${String(pack.name ?? 'باقة جواهر')} (${baseGems} + ${bonusGems} جوهرة)`;
  } else if (params.productType === 'hakim_sub') {
    const days = clampNonNegativeFinite(adminConfig.hakimDurationDays, 90);
    baseAmountSar = clampNonNegativeFinite(adminConfig.hakimPriceSar, 250);
    title = `اشتراك المساعد الذكي حكيم (${days} يومًا)`;
  } else if (params.productType === 'registration_fee') {
    baseAmountSar = clampNonNegativeFinite(adminConfig.registrationFeeSar, 200) || 200;
    title = `رسوم تسجيل وتفعيل حساب لاعب (${baseAmountSar} ريال)`;
  } else {
    const days = clampNonNegativeFinite(adminConfig.vipDurationDays, 30);
    baseAmountSar = clampNonNegativeFinite(adminConfig.vipPriceSar, 75);
    title = `اشتراك الباقة الشهرية VIP (${days} يومًا)`;
  }

  const rawDiscount = pmCfg ? Number(pmCfg.discountPct ?? 0) : 0;
  const discountPct = Math.max(0, Math.min(90, Number.isFinite(rawDiscount) ? rawDiscount : 0));
  const finalSar = Number((baseAmountSar * (1 - discountPct / 100)).toFixed(2));
  if (discountPct > 0) {
    title = `${title} — خصم وسيلة الدفع ${discountPct}%`;
  }

  const cleanReceiptId =
    typeof params.receiptId === 'string' && /^rcp-[a-f0-9]{16}$/.test(params.receiptId.trim())
      ? params.receiptId.trim()
      : undefined;

  if (params.paymentMethod === 'binance' && !cleanReceiptId) {
    return {
      ok: false,
      status: 400,
      error: 'يرجى إرفاق صورة إيصال تحويل بايننس (رقم العملية المرجعي اختياري).',
    };
  }

  if (cleanReceiptId) {
    const receiptOwner = await db
      .prepare('SELECT account_id FROM receipts WHERE id = ? LIMIT 1')
      .bind(cleanReceiptId)
      .first<{ account_id: string }>();
    if (!receiptOwner || receiptOwner.account_id !== params.accountId) {
      return {
        ok: false,
        status: 400,
        error: 'تعذر التحقق من صورة الفاتورة المرفقة. يرجى إعادة إرفاق الصورة ثم المحاولة مجددًا.',
      };
    }
  }

  const cleanTransferRef =
    typeof params.transferRef === 'string' ? params.transferRef.trim().slice(0, 120) : '';
  const cleanReceiptName =
    typeof params.receiptName === 'string' ? params.receiptName.trim().slice(0, 140) : '';

  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await db
      .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
      .bind(params.accountId)
      .first<PlayerStateRow>();

    if (!row) {
      return { ok: false, status: 404, error: 'حالة اللاعب غير موجودة.' };
    }

    const existingState = JSON.parse(row.state_json) as JsonObject;
    const existingOrders = asArray(existingState.paymentOrders)
      .map(asObject)
      .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));

    const order: JsonObject = {
      id: `ORD-${params.now}-${generateId('p').slice(-4).toUpperCase()}`,
      accountId: params.accountId,
      playerName:
        typeof existingState.commanderName === 'string' && existingState.commanderName.trim()
          ? existingState.commanderName.trim()
          : player.commander_name,
      productType: params.productType,
      productId: params.productId,
      productTitle: title,
      amountSar: finalSar,
      paymentMethod: params.paymentMethod,
      ...(cleanTransferRef ? { transferRef: cleanTransferRef } : {}),
      ...(cleanReceiptName ? { receiptName: cleanReceiptName } : {}),
      ...(cleanReceiptId ? { receiptId: cleanReceiptId } : {}),
      status: 'pending',
      createdAt: params.now,
    };

    const nextState: JsonObject = {
      ...existingState,
      accountId: params.accountId,
      adminConfig,
      paymentOrders: [order, ...existingOrders].slice(0, 100),
    };

    const serialized = JSON.stringify(nextState);
    if (serialized.length > 1_600_000) {
      return {
        ok: false,
        status: 413,
        error: 'حجم بيانات الحساب تجاوز الحد المسموح. يرجى التواصل مع الدعم الفني.',
      };
    }

    const updateRes = await db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
         WHERE account_id = ? AND revision = ?`
      )
      .bind(serialized, params.now, params.accountId, row.revision)
      .run();

    if (updateRes.meta && updateRes.meta.changes === 1) {
      return {
        ok: true,
        order,
        revision: row.revision + 1,
        state: nextState,
        adminConfig,
      };
    }
  }

  return {
    ok: false,
    status: 409,
    error: 'حدث تزامن متزامن على الحساب، يرجى المحاولة مرة أخرى خلال لحظة.',
  };
}

function hasServerGameplayProgress(state: JsonObject, revision: number): boolean {
  if (revision > 1) return true;
  const buildings = asArray(state.buildings).map(asObject).filter(Boolean) as JsonObject[];
  if (buildings.length > 3) return true;
  const hq = buildings.find((b) => b.type === 'hq');
  if (hq && Number(hq.level ?? 1) > 1) return true;
  if (asArray(state.buildQueue).length > 0) return true;
  if (asArray(state.researchQueue).length > 0) return true;
  if (asArray(state.trainingQueue).length > 0) return true;
  if (asArray(state.paymentOrders).length > 0) return true;
  const reg = asObject(state.registration);
  if (reg && reg.status === 'approved') return true;
  return false;
}

export async function migrateLocalStateSafely(
  db: D1Database,
  params: {
    accountId: string;
    localState: JsonObject;
    now: number;
  }
): Promise<
  | {
      ok: true;
      migrated: boolean;
      reason?: string;
      revision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; status: number; error: string }
> {
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const player = await findPlayerById(db, params.accountId);
  const row = await db
    .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(params.accountId)
    .first<PlayerStateRow>();

  if (!player || !row) {
    return { ok: false, status: 404, error: 'الحساب غير موجود.' };
  }

  const existingState = JSON.parse(row.state_json) as JsonObject;
  if (hasServerGameplayProgress(existingState, row.revision)) {
    return {
      ok: true,
      migrated: false,
      reason: 'SERVER_STATE_ALREADY_ACTIVE',
      revision: row.revision,
      state: { ...existingState, accountId: params.accountId, adminConfig },
      adminConfig,
    };
  }

  const version = Number(params.localState.version ?? 0);
  if ((version !== 2 && version !== 3) || !Array.isArray(params.localState.buildings)) {
    return { ok: false, status: 400, error: 'بيانات الحفظ المحلي غير صالحة للترحيل.' };
  }

  const sanitized = sanitizeClientStateAgainstServer({
    accountId: params.accountId,
    clientState: params.localState,
    existingState,
    platformConfig: adminConfig,
    now: params.now,
  });

  // Ensure verified email/phone identity on player record isn't clobbered by old local registration stub
  const regObj = asObject(sanitized.registration) ?? {};
  if (player.email) regObj.email = player.email;
  if (player.phone) regObj.phone = player.phone;
  sanitized.registration = regObj;

  const serialized = JSON.stringify(sanitized);
  if (serialized.length > 1_600_000) {
    return { ok: false, status: 413, error: 'حجم بيانات الحفظ المحلي يتجاوز الحد المسموح.' };
  }

  const updateRes = await db
    .prepare(
      `UPDATE player_states
       SET state_json = ?, version = 3, revision = revision + 1, last_tick_at = ?, updated_at = ?
       WHERE account_id = ? AND revision = ?`
    )
    .bind(serialized, params.now, params.now, params.accountId, row.revision)
    .run();

  if (!updateRes.meta || updateRes.meta.changes !== 1) {
    const latest = await getPlayerStateWithConfig(db, params.accountId, params.now);
    return {
      ok: true,
      migrated: false,
      reason: 'CONCURRENT_UPDATE',
      revision: latest?.revision ?? row.revision,
      state: latest?.state ?? existingState,
      adminConfig,
    };
  }

  const migratedCommander =
    typeof sanitized.commanderName === 'string' && sanitized.commanderName.trim()
      ? sanitized.commanderName.trim()
      : player.commander_name;
  const migratedServerId = String(sanitized.selectedServerId ?? player.selected_server_id);
  const migratedRegStatus = String(regObj.status ?? player.registration_status);
  await db
    .prepare(
      `UPDATE players
       SET commander_name = ?, selected_server_id = ?, registration_status = ?, updated_at = ?
       WHERE account_id = ?`
    )
    .bind(migratedCommander, migratedServerId, migratedRegStatus, params.now, params.accountId)
    .run();

  return {
    ok: true,
    migrated: true,
    revision: row.revision + 1,
    state: sanitized,
    adminConfig,
  };
}

export async function resetPlayerCitySafely(
  db: D1Database,
  params: { accountId: string; now: number }
): Promise<{
  ok: true;
  revision: number;
  state: JsonObject;
  adminConfig: JsonObject;
} | null> {
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const player = await findPlayerById(db, params.accountId);
  const row = await db
    .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(params.accountId)
    .first<PlayerStateRow>();

  if (!player || !row) return null;
  const prevState = JSON.parse(row.state_json) as JsonObject;

  const fresh = buildInitialPlayerState({
    accountId: params.accountId,
    commanderName: player.commander_name,
    email: player.email,
    phone: player.phone,
    serverId: player.selected_server_id,
    adminConfig,
    now: params.now,
    registration: asObject(prevState.registration) ?? undefined,
    paymentOrders: asArray(prevState.paymentOrders) as JsonObject[],
  });

  // Preserve chargedGems & PAID active subscriptions on city reset so paid account benefits aren't lost
  const prevHakim = asObject(prevState.hakimSubscription) ?? {};
  const prevHakimExp = typeof prevHakim.expiresAt === 'number' ? prevHakim.expiresAt : null;
  const hasPaidHakim = Boolean(prevHakim.active) && prevHakimExp !== null && prevHakimExp > params.now;
  fresh.gemLedger = prevState.gemLedger ?? fresh.gemLedger;
  fresh.ledger = prevState.ledger ?? fresh.ledger;
  fresh.hakimSubscription = {
    ...prevHakim,
    active: hasPaidHakim,
    expiresAt: hasPaidHakim ? prevHakimExp : null,
  };
  fresh.vipSubscription = prevState.vipSubscription ?? fresh.vipSubscription;
  fresh.smartBotActive = hasPaidHakim ? Boolean(prevState.smartBotActive) : false;
  fresh.smartBotExpiresAt = hasPaidHakim ? prevHakimExp : null;
  fresh.financialLogs = prevState.financialLogs ?? [];
  fresh.adminAuditLogs = prevState.adminAuditLogs ?? [];

  await db
    .prepare(
      `UPDATE player_states
       SET state_json = ?, version = 3, revision = revision + 1, last_tick_at = ?, updated_at = ?
       WHERE account_id = ?`
    )
    .bind(JSON.stringify(fresh), params.now, params.now, params.accountId)
    .run();

  return {
    ok: true,
    revision: row.revision + 1,
    state: fresh,
    adminConfig,
  };
}

export async function adminResetPlayerPassword(
  db: D1Database,
  params: {
    accountId: string;
    passwordHash: string;
    passwordSalt: string;
    actorRole: string;
    now: number;
  }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (params.actorRole !== 'founder' && params.actorRole !== 'partner') {
    return {
      ok: false,
      status: 403,
      error: 'تعديل كلمة مرور اللاعبين يدويًا متاح لـ أ. محمد و أ. سامي فقط.',
    };
  }

  const player = await findPlayerById(db, params.accountId);
  const stateRow = await db
    .prepare('SELECT state_json FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(params.accountId)
    .first<{ state_json: string }>();

  if (!player || !stateRow) {
    return { ok: false, status: 404, error: 'الحساب غير موجود في قاعدة البيانات.' };
  }

  let nextStateJson = stateRow.state_json;
  try {
    const parsed = JSON.parse(stateRow.state_json) as JsonObject;
    const prevAudit = asArray(parsed.adminAuditLogs);
    const actorName = params.actorRole === 'partner' ? 'أ. سامي' : 'أ. محمد';
    const auditEntry: JsonObject = {
      id: generateId('aud'),
      actorRole: params.actorRole,
      actorName,
      action: 'تعديل كلمة مرور اللاعب يدويًا',
      details: `تم تعيين كلمة مرور جديدة للحساب ${params.accountId} وإنهاء الجلسات السابقة`,
      createdAt: params.now,
    };
    parsed.adminAuditLogs = [auditEntry, ...prevAudit].slice(0, 200);
    nextStateJson = JSON.stringify(parsed);
  } catch {
    // keep state_json as-is if unexpected JSON
  }

  await db.batch([
    db
      .prepare(
        `UPDATE players
         SET password_hash = ?, password_salt = ?, updated_at = ?
         WHERE account_id = ?`
      )
      .bind(params.passwordHash, params.passwordSalt, params.now, params.accountId),
    db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(params.accountId),
    db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, revision = revision + 1, updated_at = ?
         WHERE account_id = ?`
      )
      .bind(nextStateJson, params.now, params.accountId),
  ]);

  return { ok: true };
}

export interface AdminBackupRow {
  id: string;
  label: string;
  createdBy: string;
  totalSarApproved: number;
  commanderName: string;
  backupType: 'server_snapshot_v1' | 'legacy_player_snapshot';
  serverId: string;
  serverName: string;
  playersCount: number;
  payloadJson: string;
  createdAt: number;
}

function parseBackupMetadata(
  payloadJson: string,
  fallbackCommander: string
): {
  backupType: 'server_snapshot_v1' | 'legacy_player_snapshot';
  serverId: string;
  serverName: string;
  playersCount: number;
} {
  try {
    const parsed = JSON.parse(payloadJson) as JsonObject;
    if (parsed.backupType === 'server_snapshot_v1' && Array.isArray(parsed.players)) {
      const srvId = typeof parsed.serverId === 'string' && parsed.serverId ? parsed.serverId : 'ALL';
      const srvName =
        typeof parsed.serverName === 'string' && parsed.serverName
          ? parsed.serverName
          : srvId === 'ALL'
            ? 'جميع السيرفرات'
            : srvId;
      return {
        backupType: 'server_snapshot_v1',
        serverId: srvId,
        serverName: srvName,
        playersCount: parsed.players.length,
      };
    }
    const srvId =
      typeof parsed.selectedServerId === 'string' && parsed.selectedServerId
        ? parsed.selectedServerId
        : 'legacy';
    return {
      backupType: 'legacy_player_snapshot',
      serverId: srvId,
      serverName: fallbackCommander ? `لاعب: ${fallbackCommander}` : 'نسخة فردية سابقة',
      playersCount: 1,
    };
  } catch {
    return {
      backupType: 'legacy_player_snapshot',
      serverId: 'unknown',
      serverName: fallbackCommander || 'غير معروف',
      playersCount: 0,
    };
  }
}

export async function ensureAdminBackupsTable(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS admin_backups (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        created_by TEXT NOT NULL,
        total_sar_approved REAL NOT NULL DEFAULT 0,
        commander_name TEXT NOT NULL DEFAULT '',
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_admin_backups_created ON admin_backups(created_at DESC)`
    ),
  ]);
}

export async function listAdminBackups(db: D1Database): Promise<AdminBackupRow[]> {
  await ensureAdminBackupsTable(db);
  const res = await db
    .prepare(
      `SELECT id, label, created_by, total_sar_approved, commander_name, payload_json, created_at
       FROM admin_backups
       ORDER BY created_at DESC
       LIMIT 15`
    )
    .all<{
      id: string;
      label: string;
      created_by: string;
      total_sar_approved: number;
      commander_name: string;
      payload_json: string;
      created_at: number;
    }>();

  return (res.results ?? []).map((r) => {
    const meta = parseBackupMetadata(r.payload_json, r.commander_name);
    return {
      id: r.id,
      label: r.label,
      createdBy: r.created_by,
      totalSarApproved: Number(r.total_sar_approved ?? 0),
      commanderName: r.commander_name,
      backupType: meta.backupType,
      serverId: meta.serverId,
      serverName: meta.serverName,
      playersCount: meta.playersCount,
      payloadJson: r.payload_json,
      createdAt: r.created_at,
    };
  });
}

export async function createAdminBackup(
  db: D1Database,
  params: {
    label: string;
    createdBy: string;
    totalSarApproved: number;
    commanderName: string;
    payloadJson: string;
    now: number;
  }
): Promise<
  | { ok: true; snapshot: AdminBackupRow; list: AdminBackupRow[] }
  | { ok: false; status: number; error: string }
> {
  await ensureAdminBackupsTable(db);
  if (params.payloadJson.length > 1_800_000) {
    return {
      ok: false,
      status: 413,
      error: 'حجم النسخة الاحتياطية يتجاوز الحد المسموح للحفظ في القاعدة.',
    };
  }

  const id = `BKP-${params.now}-${generateId('s').slice(-4).toUpperCase()}`;
  const label = params.label.trim() || `نسخة احتياطية (${new Date(params.now).toISOString().slice(0, 16)})`;

  await db
    .prepare(
      `INSERT INTO admin_backups (
        id, label, created_by, total_sar_approved, commander_name, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      label,
      params.createdBy,
      params.totalSarApproved,
      params.commanderName,
      params.payloadJson,
      params.now
    )
    .run();

  // Keep latest 15 snapshots cleanly
  await db
    .prepare(
      `DELETE FROM admin_backups
       WHERE id NOT IN (
         SELECT id FROM admin_backups ORDER BY created_at DESC LIMIT 15
       )`
    )
    .run();

  const list = await listAdminBackups(db);
  const meta = parseBackupMetadata(params.payloadJson, params.commanderName);
  const snapshot = list.find((item) => item.id === id) ?? {
    id,
    label,
    createdBy: params.createdBy,
    totalSarApproved: params.totalSarApproved,
    commanderName: params.commanderName,
    backupType: meta.backupType,
    serverId: meta.serverId,
    serverName: meta.serverName,
    playersCount: meta.playersCount,
    payloadJson: params.payloadJson,
    createdAt: params.now,
  };
  return { ok: true, snapshot, list };
}

export async function createServerBackup(
  db: D1Database,
  params: {
    serverId: string;
    label: string;
    createdBy: string;
    now: number;
  }
): Promise<
  | { ok: true; snapshot: AdminBackupRow; list: AdminBackupRow[] }
  | { ok: false; status: number; error: string }
> {
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const servers = asArray(adminConfig.servers)
    .map(asObject)
    .filter((s): s is JsonObject => Boolean(s && typeof s.id === 'string'));

  const targetServerId = params.serverId.trim() || 'ALL';
  const isAllServers = targetServerId === 'ALL';
  const matchedServer = isAllServers
    ? null
    : servers.find((s) => String(s.id) === targetServerId);

  if (!isAllServers && !matchedServer) {
    return { ok: false, status: 404, error: 'السيرفر المحدد غير موجود في الإعدادات.' };
  }

  const serverName = isAllServers
    ? 'جميع السيرفرات والمنصة بالكامل'
    : `[${String(matchedServer?.code ?? targetServerId)}] ${String(matchedServer?.name ?? targetServerId)}`;

  const query = isAllServers
    ? db.prepare(
        `SELECT p.account_id, p.commander_name, p.email, p.phone, p.email_verified,
                p.selected_server_id, p.registration_status, s.revision, s.state_json
         FROM players p
         JOIN player_states s ON s.account_id = p.account_id
         ORDER BY p.created_at ASC`
      )
    : db
        .prepare(
          `SELECT p.account_id, p.commander_name, p.email, p.phone, p.email_verified,
                  p.selected_server_id, p.registration_status, s.revision, s.state_json
           FROM players p
           JOIN player_states s ON s.account_id = p.account_id
           WHERE p.selected_server_id = ?
           ORDER BY p.created_at ASC`
        )
        .bind(targetServerId);

  const res = await query.all<PlayerRow & { state_json: string; revision: number }>();
  const rows = res.results ?? [];

  let totalSarApproved = 0;
  const serializedPlayers: JsonObject[] = [];
  for (const r of rows) {
    let parsedState: JsonObject = {};
    try {
      parsedState = JSON.parse(r.state_json) as JsonObject;
    } catch {
      parsedState = {};
    }
    const orders = asArray(parsedState.paymentOrders).map(asObject).filter(Boolean) as JsonObject[];
    for (const o of orders) {
      if (o.status === 'approved') {
        totalSarApproved += clampNonNegativeFinite(o.amountSar, 0);
      }
    }
    const reg = asObject(parsedState.registration);
    if (reg && reg.status === 'approved') {
      totalSarApproved += clampNonNegativeFinite(reg.feeAmountSar, 0);
    }
    serializedPlayers.push({
      accountId: r.account_id,
      commanderName: r.commander_name,
      email: r.email,
      phone: r.phone,
      emailVerified: r.email_verified === 1,
      selectedServerId: r.selected_server_id,
      registrationStatus: r.registration_status,
      revision: r.revision,
      state: parsedState,
    });
  }

  const snapshotPayload: JsonObject = {
    backupType: 'server_snapshot_v1',
    exportedAt: params.now,
    serverId: targetServerId,
    serverName,
    playersCount: serializedPlayers.length,
    serverConfig: matchedServer ?? null,
    adminConfig,
    players: serializedPlayers,
  };

  const payloadJson = JSON.stringify(snapshotPayload);
  const autoLabel =
    params.label.trim() ||
    `نسخة ${serverName} (${serializedPlayers.length} لاعب)`;

  return createAdminBackup(db, {
    label: autoLabel,
    createdBy: params.createdBy,
    totalSarApproved: Number(totalSarApproved.toFixed(2)),
    commanderName: `${serverName} (${serializedPlayers.length} لاعب)`,
    payloadJson,
    now: params.now,
  });
}

export async function restoreServerBackupSafely(
  db: D1Database,
  params: {
    backupId?: string;
    payloadJson?: string;
    now: number;
  }
): Promise<
  | {
      ok: true;
      serverId: string;
      serverName: string;
      restoredPlayersCount: number;
      adminConfig: JsonObject;
      players: Awaited<ReturnType<typeof listPlayersForAdmin>>['players'];
    }
  | { ok: false; status: number; error: string }
> {
  await ensureAdminBackupsTable(db);
  let rawJson = typeof params.payloadJson === 'string' ? params.payloadJson.trim() : '';
  if (!rawJson && params.backupId) {
    const row = await db
      .prepare('SELECT payload_json FROM admin_backups WHERE id = ? LIMIT 1')
      .bind(params.backupId)
      .first<{ payload_json: string }>();
    if (!row) {
      return { ok: false, status: 404, error: 'النسخة الاحتياطية المطلوبة غير موجودة.' };
    }
    rawJson = row.payload_json;
  }

  if (!rawJson) {
    return { ok: false, status: 400, error: 'يجب تحديد نسخة محفوظة أو لصق ملف JSON صالح للاستعادة.' };
  }

  let parsed: JsonObject;
  try {
    const obj = JSON.parse(rawJson);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, status: 400, error: 'ملف النسخة الاحتياطية غير صالح.' };
    }
    parsed = obj as JsonObject;
  } catch {
    return { ok: false, status: 400, error: 'تعذر قراءة ملف JSON للنسخة الاحتياطية.' };
  }

  // Branch A: Full server snapshot
  if (parsed.backupType === 'server_snapshot_v1' && Array.isArray(parsed.players)) {
    const serverId =
      typeof parsed.serverId === 'string' && parsed.serverId ? parsed.serverId : 'ALL';
    const serverName =
      typeof parsed.serverName === 'string' && parsed.serverName
        ? parsed.serverName
        : serverId;

    let adminConfig = await ensurePlatformConfig(db, params.now);
    const snapshotCfg = asObject(parsed.adminConfig);
    if (snapshotCfg) {
      if (serverId === 'ALL') {
        adminConfig = await updatePlatformConfig(db, snapshotCfg, params.now);
      } else {
        const snapshotServer = asObject(parsed.serverConfig);
        if (snapshotServer && typeof snapshotServer.id === 'string') {
          const currentServers = asArray(adminConfig.servers)
            .map(asObject)
            .filter((s): s is JsonObject => Boolean(s && typeof s.id === 'string'));
          const idx = currentServers.findIndex((s) => s.id === snapshotServer.id);
          const nextServers =
            idx >= 0
              ? currentServers.map((s, i) => (i === idx ? snapshotServer : s))
              : [...currentServers, snapshotServer];
          adminConfig = await updatePlatformConfig(
            db,
            { ...adminConfig, servers: nextServers },
            params.now
          );
        }
      }
    }

    const existingPlayersRes = await db
      .prepare('SELECT account_id FROM players')
      .all<{ account_id: string }>();
    const existingIds = new Set(
      (existingPlayersRes.results ?? []).map((r) => r.account_id)
    );

    const statements: D1PreparedStatement[] = [];
    let restoredPlayersCount = 0;

    for (const rawEntry of parsed.players) {
      const entry = asObject(rawEntry);
      if (!entry) continue;
      const accountId =
        typeof entry.accountId === 'string' ? entry.accountId.trim() : '';
      const entryState = asObject(entry.state);
      if (!accountId || !entryState || !existingIds.has(accountId)) continue;

      const sanitizedState: JsonObject = {
        ...entryState,
        version: 3,
        accountId,
        adminConfig,
        lastAdminSyncAt: params.now,
      };
      const serializedState = JSON.stringify(sanitizedState);
      if (serializedState.length > 1_600_000) continue;

      const commanderName =
        typeof sanitizedState.commanderName === 'string' && sanitizedState.commanderName.trim()
          ? sanitizedState.commanderName.trim()
          : typeof entry.commanderName === 'string' && entry.commanderName.trim()
            ? entry.commanderName.trim()
            : 'القائد سيف';
      const playerServerId =
        typeof sanitizedState.selectedServerId === 'string' && sanitizedState.selectedServerId
          ? sanitizedState.selectedServerId
          : typeof entry.selectedServerId === 'string'
            ? entry.selectedServerId
            : serverId === 'ALL'
              ? 'srv-1'
              : serverId;
      const reg = asObject(sanitizedState.registration);
      const regStatus = String(reg?.status ?? entry.registrationStatus ?? 'unregistered');

      statements.push(
        db
          .prepare(
            `UPDATE player_states
             SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
             WHERE account_id = ?`
          )
          .bind(serializedState, params.now, accountId),
        db
          .prepare(
            `UPDATE players
             SET commander_name = ?, selected_server_id = ?, registration_status = ?, updated_at = ?
             WHERE account_id = ?`
          )
          .bind(commanderName, playerServerId, regStatus, params.now, accountId)
      );
      restoredPlayersCount++;
    }

    for (let i = 0; i < statements.length; i += 40) {
      await db.batch(statements.slice(i, i + 40));
    }

    const overview = await listPlayersForAdmin(db, params.now, 'founder');
    return {
      ok: true,
      serverId,
      serverName,
      restoredPlayersCount,
      adminConfig: overview.adminConfig,
      players: overview.players,
    };
  }

  // Branch B: Backward compatibility with legacy single-player snapshot JSON
  const legacyVersion = Number(parsed.version ?? 0);
  const legacyAccountId =
    typeof parsed.accountId === 'string' ? parsed.accountId.trim() : '';
  if (
    (legacyVersion === 2 || legacyVersion === 3) &&
    Array.isArray(parsed.buildings) &&
    legacyAccountId
  ) {
    const saved = await adminSavePlayerState(db, {
      accountId: legacyAccountId,
      nextState: parsed,
      role: 'founder',
      now: params.now,
    });
    if (!saved.ok) {
      return { ok: false, status: saved.status, error: saved.error };
    }
    const overview = await listPlayersForAdmin(db, params.now, 'founder');
    return {
      ok: true,
      serverId: String(parsed.selectedServerId ?? 'srv-1'),
      serverName: `استعادة لاعب فردي (${legacyAccountId})`,
      restoredPlayersCount: 1,
      adminConfig: overview.adminConfig,
      players: overview.players,
    };
  }

  return {
    ok: false,
    status: 400,
    error: 'تنسيق النسخة الاحتياطية غير مدعوم. استخدم نسخة سيرفر صالحة.',
  };
}

export async function deleteAdminBackup(
  db: D1Database,
  id: string
): Promise<AdminBackupRow[]> {
  await ensureAdminBackupsTable(db);
  await db.prepare('DELETE FROM admin_backups WHERE id = ?').bind(id).run();
  return listAdminBackups(db);
}

function redactStateForSupport(
  state: JsonObject,
  accountId: string,
  adminConfig: JsonObject
): JsonObject {
  const reg = asObject(state.registration) ?? {};
  const redactedReg: JsonObject = {
    status: reg.status ?? 'unregistered',
    nickname: reg.nickname ?? state.commanderName ?? '',
    fullName: reg.fullName ?? '',
    nationalId: reg.nationalId ? '****' : '',
    email: reg.email ?? '',
    phone: reg.phone ?? '',
    feeAmountSar: 0,
    acceptedPolicies: Boolean(reg.acceptedPolicies),
  };

  return {
    ...state,
    accountId,
    adminConfig,
    registration: redactedReg,
    paymentOrders: [],
    financialLogs: [],
    adminAuditLogs: [],
  };
}

export async function listPlayersForAdmin(
  db: D1Database,
  now: number,
  role: string = 'founder'
): Promise<{
  adminConfig: JsonObject;
  players: Array<{
    accountId: string;
    commanderName: string;
    email: string | null;
    phone: string | null;
    emailVerified: boolean;
    registrationStatus: string;
    selectedServerId: string;
    revision: number;
    createdAt: number;
    updatedAt: number;
    state: JsonObject;
  }>;
}> {
  const fullAdminConfig = await ensurePlatformConfig(db, now);
  const roleAdminConfig = redactAdminConfigForRole(fullAdminConfig, role);
  const res = await db
    .prepare(
      `SELECT
         p.account_id, p.commander_name, p.email, p.phone, p.email_verified,
         p.registration_status, p.selected_server_id, p.created_at, p.updated_at,
         s.state_json, s.revision
       FROM players p
       JOIN player_states s ON s.account_id = p.account_id
       ORDER BY p.updated_at DESC
       LIMIT 200`
    )
    .all<PlayerRow & { state_json: string; revision: number }>();

  const players = (res.results ?? []).map((r) => {
    let parsedState: JsonObject = {};
    try {
      parsedState = JSON.parse(r.state_json) as JsonObject;
    } catch {
      parsedState = {};
    }
    const baseState: JsonObject = {
      ...parsedState,
      accountId: r.account_id,
      adminConfig: roleAdminConfig,
    };
    return {
      accountId: r.account_id,
      commanderName: r.commander_name,
      email: r.email,
      phone: r.phone,
      emailVerified: r.email_verified === 1,
      registrationStatus: r.registration_status,
      selectedServerId: r.selected_server_id,
      revision: r.revision,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      state:
        role === 'support'
          ? redactStateForSupport(baseState, r.account_id, roleAdminConfig)
          : baseState,
    };
  });

  return { adminConfig: roleAdminConfig, players };
}

export async function adminSavePlayerState(
  db: D1Database,
  params: { accountId: string; nextState: JsonObject; role?: string; now: number }
): Promise<
  | { ok: true; revision: number; state: JsonObject; adminConfig: JsonObject }
  | { ok: false; status: number; error: string }
> {
  const role = params.role ?? 'founder';

  const adminConfig = await ensurePlatformConfig(db, params.now);
  const player = await findPlayerById(db, params.accountId);
  const row = await db
    .prepare('SELECT revision, state_json FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(params.accountId)
    .first<{ revision: number; state_json: string }>();

  if (!player || !row) {
    return { ok: false, status: 404, error: 'اللاعب غير موجود في قاعدة البيانات.' };
  }

  let nextState: JsonObject;
  if (role === 'support') {
    // Support can ONLY update supportTickets and audit logs; never financial/registration/gem fields
    let existingState: JsonObject = {};
    try {
      existingState = JSON.parse(row.state_json) as JsonObject;
    } catch {
      existingState = {};
    }
    nextState = {
      ...existingState,
      version: 3,
      accountId: params.accountId,
      adminConfig,
      supportTickets: Array.isArray(params.nextState.supportTickets)
        ? params.nextState.supportTickets
        : existingState.supportTickets ?? [],
      adminAuditLogs: Array.isArray(params.nextState.adminAuditLogs)
        ? params.nextState.adminAuditLogs
        : existingState.adminAuditLogs ?? [],
    };
  } else {
    nextState = {
      ...params.nextState,
      version: 3,
      accountId: params.accountId,
      adminConfig,
      lastAdminSyncAt: params.now,
    };
  }

  const reg = asObject(nextState.registration);
  const regStatus = String(reg?.status ?? player.registration_status);
  const commanderName =
    typeof nextState.commanderName === 'string' && nextState.commanderName.trim()
      ? nextState.commanderName.trim()
      : player.commander_name;
  const serverId =
    typeof nextState.selectedServerId === 'string'
      ? nextState.selectedServerId
      : player.selected_server_id;

  if (regStatus === 'approved') {
    nextState = await ensureApprovedPlayerCoordsOnServer(
      db,
      params.accountId,
      serverId,
      nextState,
      params.now
    );
  }

  const serialized = JSON.stringify(nextState);
  if (serialized.length > 1_600_000) {
    return { ok: false, status: 413, error: 'حجم الحالة يتجاوز الحد المسموح.' };
  }

  await db.batch([
    db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
         WHERE account_id = ?`
      )
      .bind(serialized, params.now, params.accountId),
    db
      .prepare(
        `UPDATE players
         SET commander_name = ?, selected_server_id = ?, registration_status = ?, updated_at = ?
         WHERE account_id = ?`
      )
      .bind(commanderName, serverId, regStatus, params.now, params.accountId),
  ]);

  const roleAdminConfig = redactAdminConfigForRole(adminConfig, role);
  const returnedState =
    role === 'support'
      ? redactStateForSupport(nextState, params.accountId, roleAdminConfig)
      : { ...nextState, adminConfig: roleAdminConfig };

  return {
    ok: true,
    revision: row.revision + 1,
    state: returnedState,
    adminConfig: roleAdminConfig,
  };
}

function isValidCityCoordPair(coords: unknown): coords is { x: number; y: number } {
  const obj = asObject(coords);
  if (!obj) return false;
  const x = Number(obj.x);
  const y = Number(obj.y);
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= WORLD_MIN_X &&
    x <= WORLD_MAX_X &&
    y >= WORLD_MIN_Y &&
    y <= WORLD_MAX_Y
  );
}

function stampCityCoordsIntoPlayerState(
  state: JsonObject,
  coords: { x: number; y: number },
  now: number
): JsonObject {
  const terrain = getDeterministicTerrainAt(coords.x, coords.y);
  const hqLevel = Math.max(1, getBuildingLvFromState(state, 'hq'));
  const commanderName =
    typeof state.commanderName === 'string' && state.commanderName.trim()
      ? state.commanderName.trim()
      : 'قائد';
  const cityName =
    typeof state.cityName === 'string' && state.cityName.trim()
      ? state.cityName.trim()
      : 'عاصمة التاج';
  const protectionEndsAt = Number(state.protectionEndsAt ?? 0);
  const shieldEndsAt = Number(state.shieldEndsAt ?? 0);
  const activeShield = Math.max(protectionEndsAt, shieldEndsAt);

  const prevTiles = asArray(state.worldMap)
    .map(asObject)
    .filter((t): t is JsonObject => Boolean(t && t.kind !== 'player_city'));

  const playerCityTile: JsonObject = {
    id: `tile-${coords.x}-${coords.y}`,
    x: coords.x,
    y: coords.y,
    terrain,
    kind: 'player_city',
    name: cityName,
    ownerName: commanderName,
    hqLevel,
    points: Math.max(120, hqLevel * 45),
    ...(activeShield > now ? { protectedUntil: activeShield } : {}),
    scouted: true,
    isRealPlayer: true,
  };

  return {
    ...state,
    cityCoords: coords,
    cityCoordsAssigned: true,
    cityTerrain: terrain,
    worldMap: [playerCityTile, ...prevTiles],
  };
}

export async function ensureApprovedPlayerCoordsOnServer(
  db: D1Database,
  accountId: string,
  serverId: string,
  stateObj: JsonObject,
  now: number
): Promise<JsonObject> {
  const resourceSites = generateWorldResourceSites();
  const resourceCoords = resourceSites.map((s) => ({ x: s.x, y: s.y }));
  const resourceCoordSet = new Set(resourceCoords.map((c) => `${c.x},${c.y}`));

  const res = await db
    .prepare(
      `SELECT p.account_id, s.state_json
       FROM players p
       JOIN player_states s ON s.account_id = p.account_id
       WHERE p.selected_server_id = ? AND p.registration_status = 'approved'
       ORDER BY p.created_at ASC`
    )
    .bind(serverId)
    .all<{ account_id: string; state_json: string }>();

  const occupiedByOthers: Array<{ x: number; y: number }> = [];
  const otherSet = new Set<string>();

  for (const r of res.results ?? []) {
    if (r.account_id === accountId) continue;
    try {
      const parsed = JSON.parse(r.state_json) as JsonObject;
      if (parsed.cityCoordsAssigned === true && isValidCityCoordPair(parsed.cityCoords)) {
        const key = `${parsed.cityCoords.x},${parsed.cityCoords.y}`;
        if (!otherSet.has(key)) {
          otherSet.add(key);
          occupiedByOthers.push({ x: parsed.cityCoords.x, y: parsed.cityCoords.y });
        }
      }
    } catch {
      // ignore malformed state row
    }
  }

  const currentAssigned = stateObj.cityCoordsAssigned === true && isValidCityCoordPair(stateObj.cityCoords);
  const currentKey = isValidCityCoordPair(stateObj.cityCoords)
    ? `${stateObj.cityCoords.x},${stateObj.cityCoords.y}`
    : '';
  const needsReassign =
    !currentAssigned ||
    !currentKey ||
    otherSet.has(currentKey) ||
    resourceCoordSet.has(currentKey);

  const chosenCoords = needsReassign
    ? assignNextServerCityCoords(occupiedByOthers, resourceCoords, accountId)
    : { x: (stateObj.cityCoords as { x: number; y: number }).x, y: (stateObj.cityCoords as { x: number; y: number }).y };

  return stampCityCoordsIntoPlayerState(stateObj, chosenCoords, now);
}

export async function getServerWorldMapSnapshot(
  db: D1Database,
  accountId: string,
  now: number
): Promise<
  | {
      ok: true;
      serverId: string;
      serverName: string;
      capacity: number;
      playersCount: number;
      players: Array<{
        accountId: string;
        commanderName: string;
        cityName: string;
        x: number;
        y: number;
        hqLevel: number;
        points: number;
        protectedUntil?: number;
        lootStock?: { wheat: number; wood: number; iron: number };
      }>;
    }
  | { ok: false; status: number; error: string }
> {
  const adminConfig = await ensurePlatformConfig(db, now);
  const player = await findPlayerById(db, accountId);
  if (!player) {
    return { ok: false, status: 404, error: 'الحساب غير موجود.' };
  }

  const serverId = player.selected_server_id || 'srv-1';
  const servers = asArray(adminConfig.servers).map(asObject).filter(Boolean) as JsonObject[];
  const matchedSrv = servers.find((s) => String(s.id) === serverId);
  const serverName = matchedSrv
    ? `[${String(matchedSrv.code ?? serverId)}] ${String(matchedSrv.name ?? serverId)}`
    : serverId;
  const capacity = Math.max(150, Math.floor(Number(matchedSrv?.capacity ?? 150) || 150));

  const resourceSites = generateWorldResourceSites();
  const resourceCoords = resourceSites.map((s) => ({ x: s.x, y: s.y }));
  const resourceCoordSet = new Set(resourceCoords.map((c) => `${c.x},${c.y}`));

  const res = await db
    .prepare(
      `SELECT p.account_id, p.commander_name, s.state_json, s.revision
       FROM players p
       JOIN player_states s ON s.account_id = p.account_id
       WHERE p.selected_server_id = ? AND p.registration_status = 'approved'
       ORDER BY p.created_at ASC`
    )
    .bind(serverId)
    .all<{ account_id: string; commander_name: string; state_json: string; revision: number }>();

  const rows = res.results ?? [];
  const occupiedCoords: Array<{ x: number; y: number }> = [];
  const occupiedKeys = new Set<string>();
  const persistUpdates: D1PreparedStatement[] = [];
  const players: Array<{
    accountId: string;
    commanderName: string;
    cityName: string;
    x: number;
    y: number;
    hqLevel: number;
    points: number;
    protectedUntil?: number;
    lootStock?: { wheat: number; wood: number; iron: number };
  }> = [];

  for (const r of rows) {
    let parsed: JsonObject = {};
    try {
      parsed = JSON.parse(r.state_json) as JsonObject;
    } catch {
      continue;
    }

    const validExisting =
      parsed.cityCoordsAssigned === true &&
      isValidCityCoordPair(parsed.cityCoords) &&
      !occupiedKeys.has(`${parsed.cityCoords.x},${parsed.cityCoords.y}`) &&
      !resourceCoordSet.has(`${parsed.cityCoords.x},${parsed.cityCoords.y}`);

    const coords = validExisting
      ? {
          x: Number((parsed.cityCoords as { x: number }).x),
          y: Number((parsed.cityCoords as { y: number }).y),
        }
      : assignNextServerCityCoords(occupiedCoords, resourceCoords, r.account_id);

    occupiedCoords.push(coords);
    occupiedKeys.add(`${coords.x},${coords.y}`);

    if (!validExisting) {
      const updatedState = stampCityCoordsIntoPlayerState(parsed, coords, now);
      const serialized = JSON.stringify(updatedState);
      if (serialized.length <= 1_600_000) {
        persistUpdates.push(
          db
            .prepare(
              `UPDATE player_states
               SET state_json = ?, revision = revision + 1, updated_at = ?
               WHERE account_id = ? AND revision = ?`
            )
            .bind(serialized, now, r.account_id, r.revision)
        );
      }
    }

    const buildings = asArray(parsed.buildings).map(asObject).filter(Boolean) as JsonObject[];
    const hqLevel = Math.max(1, getBuildingLvFromState(parsed, 'hq'));
    const buildingPts = buildings.reduce(
      (sum, b) => sum + Math.max(0, Math.floor(Number(b.level ?? 0) || 0)) * 15,
      0
    );
    const unitsObj = asObject(parsed.units) ?? {};
    const armyPts = Math.floor(
      (Math.max(0, Number(unitsObj.infantry ?? 0) || 0) +
        Math.max(0, Number(unitsObj.tank ?? 0) || 0) * 3 +
        Math.max(0, Number(unitsObj.aircraft ?? 0) || 0) * 4) /
        2
    );
    const points = Math.max(120, buildingPts + armyPts);

    const activeShield = Math.max(
      Number(parsed.protectionEndsAt ?? 0) || 0,
      Number(parsed.shieldEndsAt ?? 0) || 0
    );

    const resObj = asObject(parsed.resources) ?? {};
    const lootStock = {
      wheat: Math.max(0, Math.floor(Number(resObj.wheat ?? 0) || 0)),
      wood: Math.max(0, Math.floor(Number(resObj.wood ?? 0) || 0)),
      iron: Math.max(0, Math.floor(Number(resObj.iron ?? 0) || 0)),
    };

    const reg = asObject(parsed.registration);
    const commanderName =
      typeof parsed.commanderName === 'string' && parsed.commanderName.trim()
        ? parsed.commanderName.trim()
        : typeof reg?.nickname === 'string' && reg.nickname.trim()
          ? reg.nickname.trim()
          : r.commander_name;
    const cityName =
      typeof parsed.cityName === 'string' && parsed.cityName.trim()
        ? parsed.cityName.trim()
        : `مدينة ${commanderName}`;

    players.push({
      accountId: r.account_id,
      commanderName,
      cityName,
      x: coords.x,
      y: coords.y,
      hqLevel,
      points,
      ...(activeShield > now ? { protectedUntil: activeShield } : {}),
      lootStock,
    });
  }

  if (persistUpdates.length > 0) {
    for (let i = 0; i < persistUpdates.length; i += 25) {
      await db.batch(persistUpdates.slice(i, i + 25));
    }
  }

  return {
    ok: true,
    serverId,
    serverName,
    capacity,
    playersCount: players.length,
    players,
  };
}

/* -------------------------------------------------------------------------- */
/*  Isolated Per-Role Admin Credentials (Founder / Partner / Support)         */
/* -------------------------------------------------------------------------- */

export type AdminRoleType = 'founder' | 'partner' | 'support';
const ADMIN_ROLES_LIST: AdminRoleType[] = ['founder', 'partner', 'support'];

export interface AdminRoleEnvSecrets {
  ADMIN_PASSWORD?: string;
  ADMIN_FOUNDER_PASSWORD?: string;
  ADMIN_PARTNER_PASSWORD?: string;
  ADMIN_SUPPORT_PASSWORD?: string;
}

export async function ensureAdminCredentialsTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS admin_credentials (
        role TEXT PRIMARY KEY CHECK (role IN ('founder', 'partner', 'support')),
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    )
    .run();
}

export function getEnvSecretForAdminRole(
  role: AdminRoleType,
  envSecrets: AdminRoleEnvSecrets
): string | null {
  if (role === 'founder') {
    const val =
      envSecrets.ADMIN_FOUNDER_PASSWORD?.trim() ||
      envSecrets.ADMIN_PASSWORD?.trim() ||
      '';
    return val || null;
  }
  if (role === 'partner') {
    const val = envSecrets.ADMIN_PARTNER_PASSWORD?.trim() || '';
    return val || null;
  }
  const val = envSecrets.ADMIN_SUPPORT_PASSWORD?.trim() || '';
  return val || null;
}

async function matchRoleSecretOrDb(
  db: D1Database,
  role: AdminRoleType,
  candidatePassword: string,
  envSecrets: AdminRoleEnvSecrets
): Promise<{ configured: boolean; matched: boolean }> {
  await ensureAdminCredentialsTable(db);
  const dbRow = await db
    .prepare(
      'SELECT password_hash, password_salt FROM admin_credentials WHERE role = ? LIMIT 1'
    )
    .bind(role)
    .first<{ password_hash: string; password_salt: string }>();

  if (dbRow) {
    const matched = await verifyPassword(
      candidatePassword,
      dbRow.password_hash,
      dbRow.password_salt
    );
    return { configured: true, matched };
  }

  const envSecret = getEnvSecretForAdminRole(role, envSecrets);
  if (!envSecret) {
    return { configured: false, matched: false };
  }
  const matched = await constantTimeEqualText(candidatePassword, envSecret);
  return { configured: true, matched };
}

export async function verifyAdminRolePassword(
  db: D1Database,
  params: {
    role: AdminRoleType;
    password: string;
    envSecrets: AdminRoleEnvSecrets;
  }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const res = await matchRoleSecretOrDb(
    db,
    params.role,
    params.password,
    params.envSecrets
  );
  if (!res.configured) {
    const roleLabel =
      params.role === 'founder'
        ? 'أ. محمد'
        : params.role === 'partner'
          ? 'أ. سامي'
          : 'الدعم الفني';
    return {
      ok: false,
      status: 503,
      error: `كلمة مرور صلاحية ${roleLabel} غير مهيأة بعد. يجب على أ. محمد تعيين كلمة مرور مستقلة لهذه الصلاحية أو إضافتها في إعدادات الخادم.`,
    };
  }
  if (!res.matched) {
    return {
      ok: false,
      status: 401,
      error: 'كلمة المرور غير صحيحة لهذه الصلاحية.',
    };
  }
  return { ok: true };
}

export async function getAdminCredentialsStatus(
  db: D1Database,
  envSecrets: AdminRoleEnvSecrets
): Promise<
  Array<{
    role: AdminRoleType;
    source: 'database' | 'env_secret' | 'unconfigured';
    updatedAt: number | null;
  }>
> {
  await ensureAdminCredentialsTable(db);
  const res = await db
    .prepare('SELECT role, updated_at FROM admin_credentials')
    .all<{ role: AdminRoleType; updated_at: number }>();
  const dbMap = new Map<AdminRoleType, number>();
  for (const row of res.results ?? []) {
    dbMap.set(row.role, Number(row.updated_at ?? 0));
  }

  return ADMIN_ROLES_LIST.map((role) => {
    const dbUpdated = dbMap.get(role);
    if (dbUpdated !== undefined) {
      return { role, source: 'database', updatedAt: dbUpdated };
    }
    const envSecret = getEnvSecretForAdminRole(role, envSecrets);
    if (envSecret) {
      return { role, source: 'env_secret', updatedAt: null };
    }
    return { role, source: 'unconfigured', updatedAt: null };
  });
}

export async function setAdminRoleCredential(
  db: D1Database,
  params: {
    targetRole: AdminRoleType;
    newPassword?: string;
    resetToEnv?: boolean;
    currentTokenHash?: string;
    envSecrets: AdminRoleEnvSecrets;
    now: number;
  }
): Promise<
  | {
      ok: true;
      credentials: Awaited<ReturnType<typeof getAdminCredentialsStatus>>;
    }
  | { ok: false; status: number; error: string }
> {
  await ensureAdminCredentialsTable(db);

  if (params.resetToEnv) {
    const envSecret = getEnvSecretForAdminRole(params.targetRole, params.envSecrets);
    if (params.targetRole === 'founder' && !envSecret) {
      return {
        ok: false,
        status: 400,
        error: 'لا يمكن إزالة كلمة مرور المؤسس لعدم وجود متغير ADMIN_FOUNDER_PASSWORD أو ADMIN_PASSWORD في الخادم.',
      };
    }
    const stmts: D1PreparedStatement[] = [
      db
        .prepare('DELETE FROM admin_credentials WHERE role = ?')
        .bind(params.targetRole),
    ];
    if (params.targetRole !== 'founder') {
      stmts.push(
        db
          .prepare(
            "DELETE FROM sessions WHERE subject_type = 'admin' AND admin_role = ?"
          )
          .bind(params.targetRole)
      );
    }
    await db.batch(stmts);
    return {
      ok: true,
      credentials: await getAdminCredentialsStatus(db, params.envSecrets),
    };
  }

  const pwCheck = validatePassword(params.newPassword);
  if (!pwCheck.valid) {
    return { ok: false, status: 400, error: pwCheck.error ?? 'كلمة المرور غير صالحة.' };
  }
  const plainPassword = String(params.newPassword);

  // Enforce strict role separation: reject if identical to another role's active password
  for (const otherRole of ADMIN_ROLES_LIST) {
    if (otherRole === params.targetRole) continue;
    const otherMatch = await matchRoleSecretOrDb(
      db,
      otherRole,
      plainPassword,
      params.envSecrets
    );
    if (otherMatch.configured && otherMatch.matched) {
      return {
        ok: false,
        status: 400,
        error: 'يجب أن تكون كلمة مرور كل صلاحية مختلفة ومستقلة تمامًا عن باقي الصلاحيات.',
      };
    }
  }

  const { hashHex, saltHex } = await hashPassword(plainPassword);
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO admin_credentials (role, password_hash, password_salt, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(role) DO UPDATE SET
           password_hash = excluded.password_hash,
           password_salt = excluded.password_salt,
           updated_at = excluded.updated_at`
      )
      .bind(params.targetRole, hashHex, saltHex, params.now),
  ];

  if (params.targetRole !== 'founder') {
    stmts.push(
      db
        .prepare(
          "DELETE FROM sessions WHERE subject_type = 'admin' AND admin_role = ?"
        )
        .bind(params.targetRole)
    );
  } else if (params.currentTokenHash) {
    stmts.push(
      db
        .prepare(
          "DELETE FROM sessions WHERE subject_type = 'admin' AND admin_role = 'founder' AND token_hash != ?"
        )
        .bind(params.currentTokenHash)
    );
  }

  await db.batch(stmts);
  return {
    ok: true,
    credentials: await getAdminCredentialsStatus(db, params.envSecrets),
  };
}

/* -------------------------------------------------------------------------- */
/*  Server-Wide Cooperative Shared Quests (HQ 10 + Alliance Center)           */
/* -------------------------------------------------------------------------- */

function getBuildingLvFromState(state: JsonObject, buildingType: string): number {
  const buildings = asArray(state.buildings).map(asObject).filter(Boolean) as JsonObject[];
  let maxLv = 0;
  for (const b of buildings) {
    if (b.type === buildingType) {
      const lv = Math.floor(Number(b.level ?? 0));
      if (Number.isFinite(lv) && lv > maxLv) maxLv = lv;
    }
  }
  return maxLv;
}

interface CoopMetricsSummary {
  serverPlayersCount: number;
  metrics: Record<
    | 'total_building_upgrades'
    | 'hq10_players'
    | 'alliance_center_levels'
    | 'total_research_levels'
    | 'total_army_units'
    | 'maritime_energy_stock',
    { value: number; contributorsCount: number }
  >;
}

async function computeServerCoopMetrics(
  db: D1Database,
  serverId: string
): Promise<CoopMetricsSummary> {
  const res = await db
    .prepare(
      `SELECT p.account_id, s.state_json
       FROM players p
       JOIN player_states s ON s.account_id = p.account_id
       WHERE p.selected_server_id = ?`
    )
    .bind(serverId)
    .all<{ account_id: string; state_json: string }>();

  const rows = res.results ?? [];
  const summary: CoopMetricsSummary = {
    serverPlayersCount: rows.length,
    metrics: {
      total_building_upgrades: { value: 0, contributorsCount: 0 },
      hq10_players: { value: 0, contributorsCount: 0 },
      alliance_center_levels: { value: 0, contributorsCount: 0 },
      total_research_levels: { value: 0, contributorsCount: 0 },
      total_army_units: { value: 0, contributorsCount: 0 },
      maritime_energy_stock: { value: 0, contributorsCount: 0 },
    },
  };

  for (const r of rows) {
    let st: JsonObject = {};
    try {
      st = JSON.parse(r.state_json) as JsonObject;
    } catch {
      continue;
    }

    const buildings = asArray(st.buildings).map(asObject).filter(Boolean) as JsonObject[];
    let playerUpgrades = 0;
    let hqLv = 0;
    let acLv = 0;
    for (const b of buildings) {
      const bType = String(b.type ?? '');
      const lv = Math.max(0, Math.floor(Number(b.level ?? 0) || 0));
      const baseLv = bType === 'hq' || bType === 'warehouse' ? 1 : 0;
      playerUpgrades += Math.max(0, lv - baseLv);
      if (bType === 'hq' && lv > hqLv) hqLv = lv;
      if (bType === 'alliance_center' && lv > acLv) acLv = lv;
    }
    if (playerUpgrades > 0) {
      summary.metrics.total_building_upgrades.value += playerUpgrades;
      summary.metrics.total_building_upgrades.contributorsCount += 1;
    }
    if (hqLv >= 10) {
      summary.metrics.hq10_players.value += 1;
      summary.metrics.hq10_players.contributorsCount += 1;
    }
    if (acLv > 0) {
      summary.metrics.alliance_center_levels.value += acLv;
      summary.metrics.alliance_center_levels.contributorsCount += 1;
    }

    const researchObj = asObject(st.researchLevels) ?? {};
    let researchSum = 0;
    for (const v of Object.values(researchObj)) {
      const n = Math.max(0, Math.floor(Number(v ?? 0) || 0));
      researchSum += n;
    }
    if (researchSum > 0) {
      summary.metrics.total_research_levels.value += researchSum;
      summary.metrics.total_research_levels.contributorsCount += 1;
    }

    const unitsObj = asObject(st.units) ?? {};
    const armySum =
      Math.max(0, Math.floor(Number(unitsObj.infantry ?? 0) || 0)) +
      Math.max(0, Math.floor(Number(unitsObj.tank ?? 0) || 0)) +
      Math.max(0, Math.floor(Number(unitsObj.aircraft ?? 0) || 0)) +
      Math.max(0, Math.floor(Number(unitsObj.scout ?? 0) || 0));
    if (armySum > 0) {
      summary.metrics.total_army_units.value += armySum;
      summary.metrics.total_army_units.contributorsCount += 1;
    }

    const maritimeObj = asObject(st.maritime) ?? {};
    const energySum =
      Math.max(0, Math.floor(Number(maritimeObj.crudeOilStock ?? 0) || 0)) +
      Math.max(0, Math.floor(Number(maritimeObj.naturalGasStock ?? 0) || 0));
    if (energySum > 0) {
      summary.metrics.maritime_energy_stock.value += energySum;
      summary.metrics.maritime_energy_stock.contributorsCount += 1;
    }
  }

  return summary;
}

function buildCoopQuestStatuses(
  summary: CoopMetricsSummary,
  playerState: JsonObject
) {
  const mainLevel = getBuildingLvFromState(playerState, 'hq');
  const allianceCenterLevel = getBuildingLvFromState(playerState, 'alliance_center');
  const claims = asObject(playerState.coopQuestClaims) ?? {};
  const eligibleForCoop = mainLevel >= 10 && allianceCenterLevel >= 1;

  const quests = COOP_QUESTS_CATALOG.map((quest) => {
    const m = summary.metrics[quest.metricKey];
    const currentValue = m?.value ?? 0;
    const progressPct = Math.min(
      100,
      Math.round((currentValue / Math.max(1, quest.targetValue)) * 100)
    );
    const completed = currentValue >= quest.targetValue;
    const claimed = Boolean(claims[quest.id]);
    const meetsBuildingGate =
      mainLevel >= quest.minHqRequired &&
      (!quest.requiresAllianceCenter || allianceCenterLevel >= 1);
    const canClaim = completed && !claimed && meetsBuildingGate;

    return {
      quest,
      currentValue,
      targetValue: quest.targetValue,
      progressPct,
      completed,
      claimed,
      canClaim,
      contributorsCount: m?.contributorsCount ?? 0,
    };
  });

  return { mainLevel, allianceCenterLevel, eligibleForCoop, quests };
}

export async function getPlayerCoopQuestsStatus(
  db: D1Database,
  accountId: string,
  now: number
): Promise<
  | {
      ok: true;
      serverId: string;
      serverName: string;
      serverPlayersCount: number;
      eligibleForCoop: boolean;
      mainLevel: number;
      allianceCenterLevel: number;
      quests: ReturnType<typeof buildCoopQuestStatuses>['quests'];
    }
  | { ok: false; status: number; error: string }
> {
  const player = await findPlayerById(db, accountId);
  const loaded = await getPlayerStateWithConfig(db, accountId, now);
  if (!player || !loaded) {
    return { ok: false, status: 404, error: 'بيانات اللاعب غير موجودة.' };
  }

  const serverId = String(
    loaded.state.selectedServerId ?? player.selected_server_id ?? 'srv-1'
  );
  const servers = asArray(loaded.adminConfig.servers).map(asObject).filter(Boolean) as JsonObject[];
  const matchedSrv = servers.find((s) => String(s.id) === serverId);
  const serverName = matchedSrv
    ? `[${String(matchedSrv.code ?? serverId)}] ${String(matchedSrv.name ?? serverId)}`
    : serverId;

  const summary = await computeServerCoopMetrics(db, serverId);
  const built = buildCoopQuestStatuses(summary, loaded.state);

  return {
    ok: true,
    serverId,
    serverName,
    serverPlayersCount: summary.serverPlayersCount,
    eligibleForCoop: built.eligibleForCoop,
    mainLevel: built.mainLevel,
    allianceCenterLevel: built.allianceCenterLevel,
    quests: built.quests,
  };
}

export async function claimPlayerCoopQuest(
  db: D1Database,
  params: { accountId: string; questId: string; now: number }
): Promise<
  | {
      ok: true;
      questId: string;
      state: JsonObject;
      revision: number;
      quests: ReturnType<typeof buildCoopQuestStatuses>['quests'];
    }
  | { ok: false; status: number; error: string }
> {
  const quest = COOP_QUESTS_CATALOG.find((q) => q.id === params.questId);
  if (!quest) {
    return { ok: false, status: 404, error: 'المهمة المشتركة المطلوبة غير موجودة.' };
  }

  const adminConfig = await ensurePlatformConfig(db, params.now);
  const player = await findPlayerById(db, params.accountId);
  const row = await db
    .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
    .bind(params.accountId)
    .first<PlayerStateRow>();

  if (!player || !row) {
    return { ok: false, status: 404, error: 'بيانات المدينة غير موجودة.' };
  }

  const currentState = JSON.parse(row.state_json) as JsonObject;
  const mainLevel = getBuildingLvFromState(currentState, 'hq');
  const allianceCenterLevel = getBuildingLvFromState(currentState, 'alliance_center');

  if (mainLevel < quest.minHqRequired) {
    return {
      ok: false,
      status: 403,
      error: `استلام جوائز المهام المشتركة يتطلب المبنى الرئيسي مستوى ${quest.minHqRequired}.`,
    };
  }
  if (quest.requiresAllianceCenter && allianceCenterLevel < 1) {
    return {
      ok: false,
      status: 403,
      error: 'يجب تشييد مبنى «مركز التحالف» أولًا قبل استلام مكافآت المهام المشتركة.',
    };
  }

  const prevClaims = asObject(currentState.coopQuestClaims) ?? {};
  if (prevClaims[quest.id]) {
    return {
      ok: false,
      status: 409,
      error: 'تم استلام مكافأة هذه المهمة المشتركة مسبقًا.',
    };
  }

  const serverId = String(
    currentState.selectedServerId ?? player.selected_server_id ?? 'srv-1'
  );
  const summary = await computeServerCoopMetrics(db, serverId);
  const metricVal = summary.metrics[quest.metricKey]?.value ?? 0;
  if (metricVal < quest.targetValue) {
    return {
      ok: false,
      status: 400,
      error: `لم يكتمل الهدف الجماعي للسيرفر بعد (${metricVal} / ${quest.targetValue}).`,
    };
  }

  const prevResources = asObject(currentState.resources) ?? {};
  const nextResources: JsonObject = {
    wheat: clampNonNegativeFinite(prevResources.wheat, 0) + quest.rewards.wheat,
    wood: clampNonNegativeFinite(prevResources.wood, 0) + quest.rewards.wood,
    iron: clampNonNegativeFinite(prevResources.iron, 0) + quest.rewards.iron,
  };

  const prevLedger = asObject(currentState.ledger) ?? {};
  const nextLedger: JsonObject = {
    ...prevLedger,
    achievementPoints:
      clampNonNegativeFinite(prevLedger.achievementPoints, 0) +
      quest.rewards.achievementPoints,
  };

  const prevCards = asObject(currentState.speedUpCards) ?? {};
  const nextCards: JsonObject = { ...prevCards };
  if (quest.rewards.speedUp) {
    const tier = quest.rewards.speedUp.tier;
    nextCards[tier] =
      clampNonNegativeFinite(prevCards[tier], 0) + quest.rewards.speedUp.count;
  }

  const prevReports = asArray(currentState.reports);
  const claimReport: JsonObject = {
    id: generateId('rep'),
    category: 'bot',
    title: `مكافأة المهمة المشتركة: ${quest.title}`,
    summary: `اكتمل الهدف الجماعي على السيرفر (${quest.targetValue} ${quest.unitLabel}) وتم صرف حصتك من المكافأة.`,
    details: [
      `+${quest.rewards.wheat} قمح، +${quest.rewards.wood} خشب، +${quest.rewards.iron} حديد`,
      `+${quest.rewards.achievementPoints} نقطة إنجاز${quest.rewards.speedUp ? ` + ${quest.rewards.speedUp.count} بطاقة تسريع (${quest.rewards.speedUp.tier})` : ''}`,
    ],
    createdAt: params.now,
    read: false,
  };

  const nextState: JsonObject = {
    ...currentState,
    accountId: params.accountId,
    adminConfig,
    resources: nextResources,
    ledger: nextLedger,
    speedUpCards: nextCards,
    coopQuestClaims: { ...prevClaims, [quest.id]: true },
    reports: [claimReport, ...prevReports].slice(0, 80),
  };

  const updateRes = await db
    .prepare(
      `UPDATE player_states
       SET state_json = ?, revision = revision + 1, updated_at = ?
       WHERE account_id = ? AND revision = ?`
    )
    .bind(JSON.stringify(nextState), params.now, params.accountId, row.revision)
    .run();

  if (!updateRes.meta || updateRes.meta.changes !== 1) {
    return {
      ok: false,
      status: 409,
      error: 'تحديث متزامن للبيانات، يرجى إعادة المحاولة.',
    };
  }

  const built = buildCoopQuestStatuses(summary, nextState);
  return {
    ok: true,
    questId: quest.id,
    state: nextState,
    revision: row.revision + 1,
    quests: built.quests,
  };
}

/* -------------------------------------------------------------------------- */
/*  Live Game Graphic Assets Storage & Manifest Sync (Dev & Maintenance)      */
/* -------------------------------------------------------------------------- */

let gameGraphicsTableReady = false;
export async function ensureGameGraphicsTable(db: D1Database): Promise<void> {
  if (gameGraphicsTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS game_graphics (
        asset_key TEXT PRIMARY KEY,
        mime TEXT NOT NULL,
        data_base64 TEXT NOT NULL,
        width INTEGER,
        height INTEGER,
        byte_size INTEGER NOT NULL,
        updated_by TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        version INTEGER NOT NULL DEFAULT 1
      )`
    )
    .run();
  gameGraphicsTableReady = true;
}

async function rebuildGraphicOverridesManifest(
  db: D1Database,
  now: number
): Promise<{ manifest: JsonObject; adminConfig: JsonObject }> {
  await ensureGameGraphicsTable(db);
  const res = await db
    .prepare(
      `SELECT asset_key, mime, width, height, byte_size, updated_by, updated_at, version
       FROM game_graphics`
    )
    .all<{
      asset_key: string;
      mime: string;
      width: number | null;
      height: number | null;
      byte_size: number;
      updated_by: string;
      updated_at: number;
      version: number;
    }>();

  const manifest: JsonObject = {};
  for (const row of res.results ?? []) {
    if (!GAME_GRAPHIC_ASSET_KEYS_SET.has(row.asset_key)) continue;
    manifest[row.asset_key] = {
      assetKey: row.asset_key,
      version: Math.max(1, Number(row.version ?? 1)),
      mime: row.mime,
      ...(row.width ? { width: Number(row.width) } : {}),
      ...(row.height ? { height: Number(row.height) } : {}),
      byteSize: Number(row.byte_size ?? 0),
      updatedBy: row.updated_by,
      updatedAt: Number(row.updated_at ?? now),
    };
  }

  const currentCfg = await ensurePlatformConfig(db, now);
  const updatedCfg: JsonObject = {
    ...currentCfg,
    graphicOverrides: manifest,
  };
  await db
    .prepare('UPDATE platform_config SET config_json = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(updatedCfg), now, 'default')
    .run();

  return { manifest, adminConfig: updatedCfg };
}

export async function upsertGameGraphicAsset(
  db: D1Database,
  params: {
    assetKey: string;
    mime: string;
    dataBase64: string;
    width?: number | null;
    height?: number | null;
    updatedBy: string;
    now: number;
  }
): Promise<{
  override: JsonObject | null;
  adminConfig: JsonObject;
}> {
  await ensureGameGraphicsTable(db);
  const existing = await db
    .prepare('SELECT version FROM game_graphics WHERE asset_key = ? LIMIT 1')
    .bind(params.assetKey)
    .first<{ version: number }>();

  const nextVersion = existing ? Math.max(1, Number(existing.version ?? 1)) + 1 : 1;
  const byteSize = Math.floor((params.dataBase64.length * 3) / 4);
  const cleanW =
    typeof params.width === 'number' && Number.isFinite(params.width) && params.width > 0
      ? Math.min(4096, Math.floor(params.width))
      : null;
  const cleanH =
    typeof params.height === 'number' && Number.isFinite(params.height) && params.height > 0
      ? Math.min(4096, Math.floor(params.height))
      : null;

  await db
    .prepare(
      `INSERT INTO game_graphics (
         asset_key, mime, data_base64, width, height, byte_size, updated_by, updated_at, version
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(asset_key) DO UPDATE SET
         mime = excluded.mime,
         data_base64 = excluded.data_base64,
         width = excluded.width,
         height = excluded.height,
         byte_size = excluded.byte_size,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at,
         version = excluded.version`
    )
    .bind(
      params.assetKey,
      params.mime,
      params.dataBase64,
      cleanW,
      cleanH,
      byteSize,
      params.updatedBy,
      params.now,
      nextVersion
    )
    .run();

  const synced = await rebuildGraphicOverridesManifest(db, params.now);
  return {
    override: asObject(synced.manifest[params.assetKey]),
    adminConfig: synced.adminConfig,
  };
}

export async function deleteGameGraphicAsset(
  db: D1Database,
  params: { assetKey: string; now: number }
): Promise<{ adminConfig: JsonObject }> {
  await ensureGameGraphicsTable(db);
  await db
    .prepare('DELETE FROM game_graphics WHERE asset_key = ?')
    .bind(params.assetKey)
    .run();
  const synced = await rebuildGraphicOverridesManifest(db, params.now);
  return { adminConfig: synced.adminConfig };
}

export async function getGameGraphicBinary(
  db: D1Database,
  assetKey: string
): Promise<{ mime: string; dataBase64: string; version: number; updatedAt: number } | null> {
  await ensureGameGraphicsTable(db);
  const row = await db
    .prepare(
      'SELECT mime, data_base64, version, updated_at FROM game_graphics WHERE asset_key = ? LIMIT 1'
    )
    .bind(assetKey)
    .first<{
      mime: string;
      data_base64: string;
      version: number;
      updated_at: number;
    }>();
  if (!row) return null;
  return {
    mime: row.mime,
    dataBase64: row.data_base64,
    version: Number(row.version ?? 1),
    updatedAt: Number(row.updated_at ?? 0),
  };
}

let tapChargesTableReady = false;
async function ensureTapChargesTable(db: D1Database): Promise<void> {
  if (tapChargesTableReady) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS tap_charges (
        charge_id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        account_id TEXT NOT NULL REFERENCES players(account_id) ON DELETE CASCADE,
        product_type TEXT NOT NULL,
        product_id TEXT NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('test', 'live')),
        amount_sar REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'SAR',
        status TEXT NOT NULL DEFAULT 'INITIATED',
        transaction_url TEXT,
        fulfilled_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_tap_charges_account ON tap_charges(account_id, created_at DESC)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_tap_charges_order ON tap_charges(order_id)'
    ),
  ]);
  tapChargesTableReady = true;
}

interface TapChargeRow {
  charge_id: string;
  order_id: string;
  account_id: string;
  product_type: 'gem_package' | 'hakim_sub' | 'vip_sub' | 'registration_fee';
  product_id: string;
  mode: 'live' | 'test';
  amount_sar: number;
  currency: string;
  status: string;
  transaction_url: string | null;
  fulfilled_at: number | null;
  created_at: number;
  updated_at: number;
}

export async function initiateTapChargeForPlayer(
  db: D1Database,
  env: TapEnv,
  params: {
    accountId: string;
    productType: 'gem_package' | 'hakim_sub' | 'vip_sub' | 'registration_fee';
    productId: string;
    webhookUrl: string;
    redirectUrl: string;
    now: number;
  }
): Promise<
  | {
      ok: true;
      chargeId: string;
      transactionUrl: string;
      order: JsonObject;
      revision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; status: number; error: string }
> {
  await ensureTapChargesTable(db);
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const player = await findPlayerById(db, params.accountId);
  if (!player) {
    return { ok: false, status: 404, error: 'الحساب غير موجود في قاعدة البيانات.' };
  }

  const paymentMethodsObj = asObject(adminConfig.paymentMethods) ?? {};
  const tapCfg = asObject(paymentMethodsObj.tap);
  if (tapCfg && tapCfg.enabled === false) {
    return { ok: false, status: 400, error: 'بوابة Tap Payments متوقفة حاليًا من الإدارة.' };
  }

  const keyRes = resolveTapSecretKey(env);
  if (!keyRes.ok) {
    return { ok: false, status: keyRes.status, error: keyRes.error };
  }

  let title = '';
  let baseAmountSar = 0;
  if (params.productType === 'gem_package') {
    const gemPacks = asArray(adminConfig.gemPackages)
      .map(asObject)
      .filter((p): p is JsonObject => Boolean(p && typeof p.id === 'string'));
    const pack = gemPacks.find((p) => String(p.id) === params.productId);
    if (!pack) {
      return { ok: false, status: 400, error: 'باقة الجواهر المحددة غير موجودة.' };
    }
    const baseGems = clampNonNegativeFinite(pack.baseGems, 0);
    const bonusGems = clampNonNegativeFinite(pack.bonusGems, 0);
    baseAmountSar = clampNonNegativeFinite(pack.priceSar, 0);
    title = `${String(pack.name ?? 'باقة جواهر')} (${baseGems} + ${bonusGems} جوهرة)`;
  } else if (params.productType === 'hakim_sub') {
    const days = clampNonNegativeFinite(adminConfig.hakimDurationDays, 90);
    baseAmountSar = clampNonNegativeFinite(adminConfig.hakimPriceSar, 250);
    title = `اشتراك المساعد الذكي حكيم (${days} يومًا)`;
  } else if (params.productType === 'registration_fee') {
    baseAmountSar = clampNonNegativeFinite(adminConfig.registrationFeeSar, 200) || 200;
    title = `رسوم تسجيل وتفعيل حساب لاعب (${baseAmountSar} ريال)`;
  } else {
    const days = clampNonNegativeFinite(adminConfig.vipDurationDays, 30);
    baseAmountSar = clampNonNegativeFinite(adminConfig.vipPriceSar, 75);
    title = `اشتراك الباقة الشهرية VIP (${days} يومًا)`;
  }

  const rawDiscount = tapCfg ? Number(tapCfg.discountPct ?? 0) : 0;
  const discountPct = Math.max(0, Math.min(90, Number.isFinite(rawDiscount) ? rawDiscount : 0));
  const finalSar = Number((baseAmountSar * (1 - discountPct / 100)).toFixed(2));
  if (finalSar <= 0) {
    return { ok: false, status: 400, error: 'قيمة الدفع غير صالحة لهذه الباقة.' };
  }
  if (discountPct > 0) {
    title = `${title} — خصم وسيلة الدفع ${discountPct}%`;
  }

  const prefix = params.productType === 'registration_fee' ? 'REG' : 'ORD';
  const orderId = `${prefix}-${params.now}-${generateId('t').slice(-4).toUpperCase()}`;

  const tapRes = await createTapCharge({
    secretKey: keyRes.secretKey,
    amountSar: finalSar,
    orderId,
    accountId: params.accountId,
    productType: params.productType,
    productId: params.productId,
    description: title,
    customerName: player.commander_name,
    customerEmail: player.email,
    webhookUrl: params.webhookUrl,
    redirectUrl: params.redirectUrl,
  });

  if (!tapRes.ok) {
    return { ok: false, status: tapRes.status, error: tapRes.error };
  }

  const chargeId = tapRes.charge.id;
  const chargeStatus = String(tapRes.charge.status || 'INITIATED').toUpperCase();

  await db
    .prepare(
      `INSERT INTO tap_charges (
         charge_id, order_id, account_id, product_type, product_id,
         mode, amount_sar, currency, status, transaction_url, fulfilled_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'live', ?, 'SAR', ?, ?, NULL, ?, ?)`
    )
    .bind(
      chargeId,
      orderId,
      params.accountId,
      params.productType,
      params.productId,
      finalSar,
      chargeStatus,
      tapRes.transactionUrl,
      params.now,
      params.now
    )
    .run();

  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await db
      .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
      .bind(params.accountId)
      .first<PlayerStateRow>();
    if (!row) {
      return { ok: false, status: 404, error: 'حالة اللاعب غير موجودة.' };
    }

    const existingState = JSON.parse(row.state_json) as JsonObject;
    const rawOrders = asArray(existingState.paymentOrders)
      .map(asObject)
      .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));

    const existingOrders =
      params.productType === 'registration_fee'
        ? rawOrders.filter(
            (o) =>
              !(
                o.productType === 'registration_fee' &&
                (o.status === 'pending' || o.status === 'rejected')
              )
          )
        : rawOrders;

    const order: JsonObject = {
      id: orderId,
      accountId: params.accountId,
      playerName:
        typeof existingState.commanderName === 'string' && existingState.commanderName.trim()
          ? existingState.commanderName.trim()
          : player.commander_name,
      productType: params.productType,
      productId: params.productId,
      productTitle: title,
      amountSar: finalSar,
      paymentMethod: 'tap',
      gatewayProvider: 'tap',
      gatewayMode: 'live',
      tapChargeId: chargeId,
      gatewayStatus: chargeStatus,
      status: 'pending',
      createdAt: params.now,
    };

    const nextState: JsonObject = {
      ...existingState,
      accountId: params.accountId,
      adminConfig,
      paymentOrders: [order, ...existingOrders].slice(0, 100),
    };

    const serialized = JSON.stringify(nextState);
    if (serialized.length > 1_600_000) {
      return {
        ok: false,
        status: 413,
        error: 'حجم بيانات الحساب تجاوز الحد المسموح. يرجى التواصل مع الدعم الفني.',
      };
    }

    const updateRes = await db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
         WHERE account_id = ? AND revision = ?`
      )
      .bind(serialized, params.now, params.accountId, row.revision)
      .run();

    if (updateRes.meta && updateRes.meta.changes === 1) {
      return {
        ok: true,
        chargeId,
        transactionUrl: tapRes.transactionUrl,
        order,
        revision: row.revision + 1,
        state: nextState,
        adminConfig,
      };
    }
  }

  return {
    ok: false,
    status: 409,
    error: 'حدث تعارض متزامن على الحساب، يرجى المحاولة مرة أخرى.',
  };
}

const TAP_TERMINAL_FAILURE_STATUSES = new Set([
  'DECLINED',
  'FAILED',
  'CANCELLED',
  'TIMEDOUT',
  'ABANDONED',
  'VOID',
  'RESTRICTED',
]);

export async function verifyAndFulfillTapCharge(
  db: D1Database,
  env: TapEnv,
  params: {
    chargeId: string;
    expectedAccountId?: string;
    webhookPayload?: JsonObject;
    webhookHashstring?: string;
    now: number;
  }
): Promise<
  | {
      ok: true;
      chargeId: string;
      chargeStatus: string;
      fulfilled: boolean;
      requiresManualReview: boolean;
      alreadyProcessed: boolean;
      order: JsonObject | null;
      revision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; status: number; error: string }
> {
  await ensureTapChargesTable(db);
  const cleanChargeId = params.chargeId.trim();
  if (!/^chg_[A-Za-z0-9_-]{6,64}$/.test(cleanChargeId)) {
    return { ok: false, status: 400, error: 'معرّف عملية Tap Payments غير صالح.' };
  }

  const chargeRow = await db
    .prepare('SELECT * FROM tap_charges WHERE charge_id = ? LIMIT 1')
    .bind(cleanChargeId)
    .first<TapChargeRow>();

  if (!chargeRow) {
    return { ok: false, status: 404, error: 'لم يتم العثور على سجل عملية الدفع.' };
  }

  if (params.expectedAccountId && chargeRow.account_id !== params.expectedAccountId) {
    return { ok: false, status: 403, error: 'هذه العملية لا تخص حسابك.' };
  }

  if (params.webhookPayload && env.TAP_WEBHOOK_SECRET?.trim()) {
    const hash = params.webhookHashstring?.trim() || '';
    const sigOk =
      hash.length > 0 &&
      (await verifyTapWebhookHashstring({
        webhookSecret: env.TAP_WEBHOOK_SECRET.trim(),
        hashstring: hash,
        payload: params.webhookPayload,
      }));
    if (!sigOk) {
      return { ok: false, status: 401, error: 'توقيع Webhook غير صالح.' };
    }
  }

  const adminConfig = await ensurePlatformConfig(db, params.now);

  // If Admin has already manually approved/fulfilled this Tap charge, return read-only state
  if (chargeRow.fulfilled_at !== null) {
    const loaded = await getPlayerStateWithConfig(db, chargeRow.account_id, params.now);
    const existingOrders = asArray(loaded?.state?.paymentOrders)
      .map(asObject)
      .filter((o): o is JsonObject => Boolean(o));
    const matchedOrder =
      existingOrders.find(
        (o) => o.tapChargeId === cleanChargeId || o.id === chargeRow.order_id
      ) ?? null;
    return {
      ok: true,
      chargeId: cleanChargeId,
      chargeStatus: chargeRow.status,
      fulfilled: true,
      requiresManualReview: false,
      alreadyProcessed: true,
      order: matchedOrder,
      revision: loaded?.revision ?? 1,
      state: loaded?.state ?? {},
      adminConfig: loaded?.adminConfig ?? adminConfig,
    };
  }

  const keyRes = resolveTapSecretKey(env);
  if (!keyRes.ok) {
    return { ok: false, status: keyRes.status, error: keyRes.error };
  }

  const remoteRes = await fetchTapCharge({
    secretKey: keyRes.secretKey,
    chargeId: cleanChargeId,
  });
  if (!remoteRes.ok) {
    return { ok: false, status: remoteRes.status, error: remoteRes.error };
  }

  const remote = remoteRes.charge;
  const remoteStatus = String(remote.status || 'UNKNOWN').toUpperCase();
  const remoteCurrency = String(remote.currency || '').toUpperCase();
  const remoteAmount = Number(remote.amount);
  const remoteLivemode = Boolean(remote.live_mode ?? remote.livemode ?? false);

  if (
    remoteCurrency !== 'SAR' ||
    !Number.isFinite(remoteAmount) ||
    Math.abs(remoteAmount - Number(chargeRow.amount_sar)) > 0.01
  ) {
    return {
      ok: false,
      status: 400,
      error: 'عدم تطابق العملة أو المبلغ مع قيمة الطلب المعتمدة.',
    };
  }

  if (!remoteLivemode) {
    return {
      ok: false,
      status: 400,
      error: 'لا يمكن اعتماد عمليات غير حقيقية؛ بوابة الدفع مخصصة للتشغيل الحقيقي (Live) فقط.',
    };
  }

  if (
    remote.metadata &&
    ((remote.metadata.accountId && remote.metadata.accountId !== chargeRow.account_id) ||
      (remote.metadata.orderId && remote.metadata.orderId !== chargeRow.order_id))
  ) {
    return {
      ok: false,
      status: 400,
      error: 'بيانات تعريف العملية لا تطابق سجل الطلب.',
    };
  }

  // Always update gateway status on tap_charges ONLY — NEVER set fulfilled_at or credit gems automatically
  await db
    .prepare('UPDATE tap_charges SET status = ?, updated_at = ? WHERE charge_id = ?')
    .bind(remoteStatus, params.now, cleanChargeId)
    .run();

  const tapPaymentRef =
    remote.reference?.payment || remote.reference?.gateway || cleanChargeId;
  const isFailed = TAP_TERMINAL_FAILURE_STATUSES.has(remoteStatus);
  const failureMsg =
    remote.response?.message || `لم تكتمل عملية الدفع عبر Tap (${remoteStatus})`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const player = await findPlayerById(db, chargeRow.account_id);
    const row = await db
      .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
      .bind(chargeRow.account_id)
      .first<PlayerStateRow>();
    if (!player || !row) break;

    const existingState = JSON.parse(row.state_json) as JsonObject;
    const existingOrders = asArray(existingState.paymentOrders)
      .map(asObject)
      .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));

    let targetOrder = existingOrders.find(
      (o) => o.tapChargeId === cleanChargeId || o.id === chargeRow.order_id
    );

    if (!targetOrder) {
      targetOrder = {
        id: chargeRow.order_id,
        accountId: chargeRow.account_id,
        playerName: player.commander_name,
        productType: chargeRow.product_type,
        productId: chargeRow.product_id,
        productTitle: remote.description || chargeRow.product_id,
        amountSar: chargeRow.amount_sar,
        paymentMethod: 'tap',
        gatewayProvider: 'tap',
        gatewayMode: 'live',
        tapChargeId: cleanChargeId,
        status: 'pending',
        createdAt: chargeRow.created_at,
      };
    }

    let nextOrder: JsonObject;
    if (remoteStatus === 'CAPTURED') {
      const hasReceipt = Boolean(targetOrder.receiptId || targetOrder.receiptPreviewUrl);
      nextOrder = {
        ...targetOrder,
        paymentMethod: 'tap',
        gatewayProvider: 'tap',
        gatewayMode: 'live',
        tapChargeId: cleanChargeId,
        gatewayStatus: 'CAPTURED',
        transferRef: String(tapPaymentRef).slice(0, 120),
        // Stay pending until Admin manually verifies Tap settlement & approves
        ...(targetOrder.status === 'pending'
          ? {
              status: 'pending',
              note: hasReceipt
                ? 'تم تأكيد السداد لدى Tap وإرفاق إثبات الدفع — بانتظار المراجعة والاعتماد اليدوي'
                : 'تم الدفع عبر Tap Payments — يرجى رفع صورة إثبات العملية للمراجعة والاعتماد اليدوي',
            }
          : {}),
      };
    } else if (isFailed && targetOrder.status === 'pending') {
      nextOrder = {
        ...targetOrder,
        gatewayStatus: remoteStatus,
        status: 'rejected',
        reviewedAt: params.now,
        reviewedBy: 'Tap Payments',
        note: failureMsg,
      };
    } else {
      nextOrder = {
        ...targetOrder,
        gatewayStatus: remoteStatus,
      };
    }

    const nextOrders = [
      nextOrder,
      ...existingOrders.filter(
        (o) => o.id !== nextOrder.id && o.tapChargeId !== cleanChargeId
      ),
    ].slice(0, 100);

    const nextState: JsonObject = {
      ...existingState,
      accountId: chargeRow.account_id,
      adminConfig,
      paymentOrders: nextOrders,
    };

    const serialized = JSON.stringify(nextState);
    if (serialized.length > 1_600_000) {
      return { ok: false, status: 413, error: 'حجم الحالة يتجاوز الحد المسموح.' };
    }

    const upd = await db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
         WHERE account_id = ? AND revision = ?`
      )
      .bind(serialized, params.now, chargeRow.account_id, row.revision)
      .run();

    if (upd.meta && upd.meta.changes === 1) {
      return {
        ok: true,
        chargeId: cleanChargeId,
        chargeStatus: remoteStatus,
        fulfilled: false,
        requiresManualReview: remoteStatus === 'CAPTURED',
        alreadyProcessed: false,
        order: nextOrder,
        revision: row.revision + 1,
        state: nextState,
        adminConfig,
      };
    }
  }

  const loaded = await getPlayerStateWithConfig(db, chargeRow.account_id, params.now);
  return {
    ok: true,
    chargeId: cleanChargeId,
    chargeStatus: remoteStatus,
    fulfilled: false,
    requiresManualReview: remoteStatus === 'CAPTURED',
    alreadyProcessed: false,
    order: null,
    revision: loaded?.revision ?? 1,
    state: loaded?.state ?? {},
    adminConfig: loaded?.adminConfig ?? adminConfig,
  };
}

export async function attachTapProofToPlayerOrder(
  db: D1Database,
  params: {
    accountId: string;
    orderId?: string;
    chargeId?: string;
    receiptId: string;
    receiptName?: string;
    transferRef?: string;
    now: number;
  }
): Promise<
  | {
      ok: true;
      order: JsonObject;
      revision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; status: number; error: string }
> {
  const cleanReceiptId =
    typeof params.receiptId === 'string' && /^rcp-[a-f0-9]{16}$/.test(params.receiptId.trim())
      ? params.receiptId.trim()
      : '';
  if (!cleanReceiptId) {
    return { ok: false, status: 400, error: 'معرّف صورة إثبات الدفع غير صالح.' };
  }

  const receiptOwner = await db
    .prepare('SELECT account_id FROM receipts WHERE id = ? LIMIT 1')
    .bind(cleanReceiptId)
    .first<{ account_id: string }>();
  if (!receiptOwner || receiptOwner.account_id !== params.accountId) {
    return {
      ok: false,
      status: 400,
      error: 'تعذر التحقق من ملكية صورة إثبات الدفع. يرجى إعادة رفع الصورة ثم المحاولة.',
    };
  }

  const cleanOrderId = typeof params.orderId === 'string' ? params.orderId.trim() : '';
  const cleanChargeId = typeof params.chargeId === 'string' ? params.chargeId.trim() : '';
  if (!cleanOrderId && !cleanChargeId) {
    return { ok: false, status: 400, error: 'يرجى تحديد الطلب المراد إرفاق إثبات الدفع له.' };
  }

  const cleanReceiptName =
    typeof params.receiptName === 'string' && params.receiptName.trim()
      ? params.receiptName.trim().slice(0, 140)
      : 'إثبات دفع Tap Payments';
  const cleanTransferRef =
    typeof params.transferRef === 'string' ? params.transferRef.trim().slice(0, 120) : '';

  const adminConfig = await ensurePlatformConfig(db, params.now);

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await db
      .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
      .bind(params.accountId)
      .first<PlayerStateRow>();
    if (!row) {
      return { ok: false, status: 404, error: 'بيانات اللاعب غير موجودة.' };
    }

    const existingState = JSON.parse(row.state_json) as JsonObject;
    const existingOrders = asArray(existingState.paymentOrders)
      .map(asObject)
      .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));

    const matchedOrder = existingOrders.find((o) => {
      if (o.paymentMethod !== 'tap' && o.gatewayProvider !== 'tap') return false;
      if (cleanOrderId && o.id === cleanOrderId) return true;
      if (cleanChargeId && o.tapChargeId === cleanChargeId) return true;
      return false;
    });

    if (!matchedOrder) {
      return { ok: false, status: 404, error: 'لم يتم العثور على طلب Tap المطلوب.' };
    }

    if (matchedOrder.status !== 'pending') {
      return {
        ok: false,
        status: 409,
        error: 'تمت معالجة هذا الطلب مسبقًا ولا يمكن تعديل مرفقاته.',
      };
    }

    const updatedOrder: JsonObject = {
      ...matchedOrder,
      receiptId: cleanReceiptId,
      receiptName: cleanReceiptName,
      ...(cleanTransferRef ? { transferRef: cleanTransferRef } : {}),
      note:
        matchedOrder.gatewayStatus === 'CAPTURED'
          ? 'تم تأكيد السداد لدى Tap وإرفاق إثبات الدفع — بانتظار المراجعة والاعتماد اليدوي'
          : 'تم إرفاق صورة إثبات الدفع عبر Tap — بانتظار المراجعة والاعتماد اليدوي',
    };

    const nextOrders = existingOrders.map((o) =>
      o.id === updatedOrder.id ? updatedOrder : o
    );

    let nextState: JsonObject = {
      ...existingState,
      accountId: params.accountId,
      adminConfig,
      paymentOrders: nextOrders,
    };

    if (updatedOrder.productType === 'registration_fee') {
      const existingReg = asObject(existingState.registration) ?? {};
      nextState = {
        ...nextState,
        registration: {
          ...existingReg,
          paymentMethod: 'tap',
          receiptId: cleanReceiptId,
          receiptName: cleanReceiptName,
          ...(cleanTransferRef ? { transferRef: cleanTransferRef } : {}),
          submittedAt: Number(existingReg.submittedAt) || params.now,
        },
      };
    }

    const serialized = JSON.stringify(nextState);
    if (serialized.length > 1_600_000) {
      return { ok: false, status: 413, error: 'حجم الحالة يتجاوز الحد المسموح.' };
    }

    const upd = await db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
         WHERE account_id = ? AND revision = ?`
      )
      .bind(serialized, params.now, params.accountId, row.revision)
      .run();

    if (upd.meta && upd.meta.changes === 1) {
      return {
        ok: true,
        order: updatedOrder,
        revision: row.revision + 1,
        state: nextState,
        adminConfig,
      };
    }
  }

  return {
    ok: false,
    status: 409,
    error: 'حدث تعارض متزامن أثناء حفظ صورة الإثبات، يرجى المحاولة مجددًا.',
  };
}

export async function adminReviewPaymentOrderSafely(
  db: D1Database,
  params: {
    accountId: string;
    orderId: string;
    decision: 'approve' | 'reject' | 'refund';
    actorRole: AdminRoleType;
    note?: string;
    now: number;
  }
): Promise<
  | {
      ok: true;
      accountId: string;
      orderId: string;
      decision: 'approve' | 'reject' | 'refund';
      revision: number;
      state: JsonObject;
      adminConfig: JsonObject;
    }
  | { ok: false; status: number; error: string }
> {
  if (params.actorRole !== 'founder' && params.actorRole !== 'partner') {
    return {
      ok: false,
      status: 403,
      error: 'صلاحية الاعتماد أو الرفض أو الاسترداد المالي متاحة لـ أ. محمد و أ. سامي فقط.',
    };
  }

  await ensureTapChargesTable(db);
  const reviewerLabel = params.actorRole === 'partner' ? 'أ. سامي' : 'أ. محمد';
  const cleanNote = typeof params.note === 'string' ? params.note.trim().slice(0, 240) : '';
  const adminConfig = await ensurePlatformConfig(db, params.now);
  const DAY_MS = 24 * 60 * 60 * 1000;

  let tapClaimedThisAttempt = false;

  for (let attempt = 0; attempt < 4; attempt++) {
    const player = await findPlayerById(db, params.accountId);
    const row = await db
      .prepare('SELECT * FROM player_states WHERE account_id = ? LIMIT 1')
      .bind(params.accountId)
      .first<PlayerStateRow>();
    if (!player || !row) {
      return { ok: false, status: 404, error: 'الحساب المستهدف غير موجود في قاعدة البيانات.' };
    }

    const existingState = JSON.parse(row.state_json) as JsonObject;
    const existingOrders = asArray(existingState.paymentOrders)
      .map(asObject)
      .filter((o): o is JsonObject => Boolean(o && typeof o.id === 'string'));

    const order = existingOrders.find((o) => o.id === params.orderId);
    if (!order) {
      return { ok: false, status: 404, error: 'طلب الدفع غير موجود.' };
    }

    const orderMethod = String(order.paymentMethod || '');
    const productType = String(order.productType || '');
    const productId = String(order.productId || '');
    const productTitle = String(order.productTitle || productId);
    const amountSar = clampNonNegativeFinite(order.amountSar, 0);
    const tapChargeId =
      typeof order.tapChargeId === 'string' && order.tapChargeId.trim()
        ? order.tapChargeId.trim()
        : '';

    if (params.decision === 'approve') {
      if (order.status !== 'pending') {
        return {
          ok: false,
          status: 409,
          error: 'تمت معالجة هذا الطلب مسبقًا ولا يمكن اعتماده مرة أخرى.',
        };
      }

      // Atomic idempotency claim on tap_charges so double-clicks or parallel reviews can NEVER double-credit
      if (tapChargeId && !tapClaimedThisAttempt) {
        const chargeRow = await db
          .prepare('SELECT fulfilled_at FROM tap_charges WHERE charge_id = ? LIMIT 1')
          .bind(tapChargeId)
          .first<{ fulfilled_at: number | null }>();
        if (chargeRow) {
          if (chargeRow.fulfilled_at !== null) {
            return {
              ok: false,
              status: 409,
              error: 'تم اعتماد وتنفيذ عملية Tap Payments هذه مسبقًا.',
            };
          }
          const claimRes = await db
            .prepare(
              `UPDATE tap_charges
               SET fulfilled_at = ?, updated_at = ?
               WHERE charge_id = ? AND fulfilled_at IS NULL`
            )
            .bind(params.now, params.now, tapChargeId)
            .run();
          if (!claimRes.meta || claimRes.meta.changes !== 1) {
            return {
              ok: false,
              status: 409,
              error: 'تم اعتماد عملية Tap Payments هذه للتو من جلسة أخرى.',
            };
          }
          tapClaimedThisAttempt = true;
        }
      }

      const defaultApproveNote =
        orderMethod === 'tap'
          ? 'تم التحقق من وصول المبلغ في حساب Tap والاعتماد اليدوي'
          : 'تمت المطابقة البنكية والاعتماد';

      const updatedOrder: JsonObject = {
        ...order,
        status: 'approved',
        reviewedAt: params.now,
        reviewedBy: reviewerLabel,
        note: cleanNote || defaultApproveNote,
      };

      const nextOrders = existingOrders.map((o) =>
        o.id === params.orderId ? updatedOrder : o
      );

      let nextState: JsonObject = {
        ...existingState,
        accountId: params.accountId,
        adminConfig,
        paymentOrders: nextOrders,
        lastAdminSyncAt: params.now,
      };

      let finCategory = 'gem_sales';
      let gemsDelta = 0;

      if (productType === 'gem_package') {
        const gemPacks = asArray(adminConfig.gemPackages)
          .map(asObject)
          .filter((p): p is JsonObject => Boolean(p && typeof p.id === 'string'));
        const pack = gemPacks.find((p) => String(p.id) === productId);
        if (!pack) {
          return { ok: false, status: 400, error: 'تعذر العثور على إعدادات باقة الجواهر المطلوبة.' };
        }
        const baseGems = clampNonNegativeFinite(pack.baseGems, 0);
        const bonusGems = clampNonNegativeFinite(pack.bonusGems, 0);
        const currentLedger = asObject(nextState.gemLedger) ?? {};
        const nextCharged = Number(
          (clampNonNegativeFinite(currentLedger.chargedGems, 0) + baseGems).toFixed(2)
        );
        const nextBonus = Number(
          (clampNonNegativeFinite(currentLedger.bonusGems, 0) + bonusGems).toFixed(2)
        );
        const nextMarket = clampNonNegativeFinite(currentLedger.marketGems, 0);
        const totalPaid = Number((nextCharged + nextBonus + nextMarket).toFixed(2));
        nextState = {
          ...nextState,
          gemLedger: {
            chargedGems: nextCharged,
            bonusGems: nextBonus,
            marketGems: nextMarket,
          },
          ledger: {
            ...(asObject(nextState.ledger) ?? {}),
            paidGems: totalPaid,
          },
        };
        gemsDelta = baseGems + bonusGems;
        finCategory = 'gem_sales';
      } else if (productType === 'hakim_sub') {
        const days = clampNonNegativeFinite(adminConfig.hakimDurationDays, 90);
        const dur = days * DAY_MS;
        const currentHakim = asObject(nextState.hakimSubscription) ?? {};
        const baseEnd = Math.max(
          params.now,
          Number(nextState.smartBotExpiresAt ?? currentHakim.expiresAt ?? 0) || 0
        );
        const nextExp = baseEnd + dur;
        nextState = {
          ...nextState,
          smartBotActive: true,
          smartBotExpiresAt: nextExp,
          hakimSubscription: {
            active: true,
            startedAt: currentHakim.startedAt ?? params.now,
            expiresAt: nextExp,
            renewCount: Number(currentHakim.renewCount ?? 0) + 1,
          },
          botConfig: {
            ...(asObject(nextState.botConfig) ?? {}),
            autoDevelopCity: true,
          },
        };
        finCategory = 'hakim_subscription';
      } else if (productType === 'vip_sub') {
        const days = clampNonNegativeFinite(adminConfig.vipDurationDays, 30);
        const dur = days * DAY_MS;
        const currentVip = asObject(nextState.vipSubscription) ?? {};
        const baseEnd = Math.max(params.now, Number(currentVip.expiresAt ?? 0) || 0);
        const nextExp = baseEnd + dur;
        nextState = {
          ...nextState,
          vipSubscription: {
            active: true,
            startedAt: currentVip.startedAt ?? params.now,
            expiresAt: nextExp,
            renewCount: Number(currentVip.renewCount ?? 0) + 1,
          },
        };
        finCategory = 'vip_subscription';
      } else if (productType === 'registration_fee') {
        const existingReg = asObject(nextState.registration) ?? {};
        const regNick =
          typeof existingReg.nickname === 'string' && existingReg.nickname.trim()
            ? existingReg.nickname.trim()
            : player.commander_name;
        const serverId =
          typeof nextState.selectedServerId === 'string'
            ? nextState.selectedServerId
            : player.selected_server_id;

        nextState = {
          ...nextState,
          commanderName: regNick,
          registration: {
            ...existingReg,
            status: 'approved',
            reviewedAt: params.now,
            reviewedBy: reviewerLabel,
            reviewNote: cleanNote || 'تمت مراجعة إثبات الدفع وقبول وتفعيل الحساب',
          },
        };
        nextState = await ensureApprovedPlayerCoordsOnServer(
          db,
          params.accountId,
          serverId,
          nextState,
          params.now
        );
        finCategory = 'admin_adjustment';
      }

      const prevFinLogs = asArray(nextState.financialLogs).slice(0, 199);
      const nextFinEntry: JsonObject = {
        id: `FIN-${params.now}-${generateId('f').slice(-4).toUpperCase()}`,
        accountId: params.accountId,
        category: finCategory,
        actionType: `اعتماد دفع: ${productTitle}`,
        amountGems: gemsDelta,
        amountSar,
        tradePointsDelta: 0,
        source: orderMethod || 'tap',
        referenceId: params.orderId,
        createdAt: params.now,
      };

      const prevAuditLogs = asArray(nextState.adminAuditLogs).slice(0, 199);
      const nextAuditEntry: JsonObject = {
        id: `AUD-${params.now}-${generateId('a').slice(-4).toUpperCase()}`,
        actorRole: params.actorRole,
        actorName: reviewerLabel,
        action: 'اعتماد طلب دفع',
        details: `${params.orderId} — ${productTitle} (${amountSar} ريال)`,
        createdAt: params.now,
      };

      nextState = {
        ...nextState,
        financialLogs: [nextFinEntry, ...prevFinLogs],
        adminAuditLogs: [nextAuditEntry, ...prevAuditLogs],
      };

      const serialized = JSON.stringify(nextState);
      if (serialized.length > 1_600_000) {
        return { ok: false, status: 413, error: 'حجم الحالة يتجاوز الحد المسموح.' };
      }

      const upd = await db
        .prepare(
          `UPDATE player_states
           SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
           WHERE account_id = ? AND revision = ?`
        )
        .bind(serialized, params.now, params.accountId, row.revision)
        .run();

      if (upd.meta && upd.meta.changes === 1) {
        if (productType === 'registration_fee') {
          const nextCommander =
            typeof nextState.commanderName === 'string' && nextState.commanderName.trim()
              ? nextState.commanderName.trim()
              : player.commander_name;
          await db
            .prepare(
              `UPDATE players
               SET commander_name = ?, registration_status = 'approved', updated_at = ?
               WHERE account_id = ?`
            )
            .bind(nextCommander, params.now, params.accountId)
            .run();
        }
        const roleAdminConfig = redactAdminConfigForRole(adminConfig, params.actorRole);
        return {
          ok: true,
          accountId: params.accountId,
          orderId: params.orderId,
          decision: 'approve',
          revision: row.revision + 1,
          state: { ...nextState, adminConfig: roleAdminConfig },
          adminConfig: roleAdminConfig,
        };
      }
      continue;
    }

    if (params.decision === 'reject') {
      if (order.status !== 'pending') {
        return {
          ok: false,
          status: 409,
          error: 'يمكن رفض الطلبات التي بانتظار المراجعة فقط.',
        };
      }

      const rejectNote = cleanNote || 'مرفوض لعدم مطابقة التحويل أو إثبات الدفع';
      const updatedOrder: JsonObject = {
        ...order,
        status: 'rejected',
        reviewedAt: params.now,
        reviewedBy: reviewerLabel,
        note: rejectNote,
      };
      const nextOrders = existingOrders.map((o) =>
        o.id === params.orderId ? updatedOrder : o
      );

      let nextState: JsonObject = {
        ...existingState,
        accountId: params.accountId,
        adminConfig,
        paymentOrders: nextOrders,
        lastAdminSyncAt: params.now,
      };

      if (productType === 'registration_fee') {
        const existingReg = asObject(existingState.registration) ?? {};
        nextState = {
          ...nextState,
          registration: {
            ...existingReg,
            status: 'rejected',
            reviewedAt: params.now,
            reviewedBy: reviewerLabel,
            reviewNote: cleanNote || 'مرفوض لعدم مطابقة فاتورة أو إثبات التفعيل',
          },
        };
      }

      const prevAuditLogs = asArray(nextState.adminAuditLogs).slice(0, 199);
      const nextAuditEntry: JsonObject = {
        id: `AUD-${params.now}-${generateId('a').slice(-4).toUpperCase()}`,
        actorRole: params.actorRole,
        actorName: reviewerLabel,
        action: 'رفض طلب دفع',
        details: `${params.orderId} — ${rejectNote}`,
        createdAt: params.now,
      };
      nextState = {
        ...nextState,
        adminAuditLogs: [nextAuditEntry, ...prevAuditLogs],
      };

      const serialized = JSON.stringify(nextState);
      if (serialized.length > 1_600_000) {
        return { ok: false, status: 413, error: 'حجم الحالة يتجاوز الحد المسموح.' };
      }

      const upd = await db
        .prepare(
          `UPDATE player_states
           SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
           WHERE account_id = ? AND revision = ?`
        )
        .bind(serialized, params.now, params.accountId, row.revision)
        .run();

      if (upd.meta && upd.meta.changes === 1) {
        if (productType === 'registration_fee') {
          await db
            .prepare(
              `UPDATE players
               SET registration_status = 'rejected', updated_at = ?
               WHERE account_id = ?`
            )
            .bind(params.now, params.accountId)
            .run();
        }
        const roleAdminConfig = redactAdminConfigForRole(adminConfig, params.actorRole);
        return {
          ok: true,
          accountId: params.accountId,
          orderId: params.orderId,
          decision: 'reject',
          revision: row.revision + 1,
          state: { ...nextState, adminConfig: roleAdminConfig },
          adminConfig: roleAdminConfig,
        };
      }
      continue;
    }

    // Refund
    if (order.status !== 'approved') {
      return {
        ok: false,
        status: 409,
        error: 'الاسترداد المالي متاح للطلبات المعتمدة فقط.',
      };
    }

    const updatedOrder: JsonObject = {
      ...order,
      status: 'refunded',
      reviewedAt: params.now,
      reviewedBy: reviewerLabel,
      note: cleanNote || 'تم استرداد العملية ماليًا',
    };
    const nextOrders = existingOrders.map((o) =>
      o.id === params.orderId ? updatedOrder : o
    );

    let nextState: JsonObject = {
      ...existingState,
      accountId: params.accountId,
      adminConfig,
      paymentOrders: nextOrders,
      lastAdminSyncAt: params.now,
    };

    if (productType === 'gem_package') {
      const gemPacks = asArray(adminConfig.gemPackages)
        .map(asObject)
        .filter((p): p is JsonObject => Boolean(p && typeof p.id === 'string'));
      const pack = gemPacks.find((p) => String(p.id) === productId);
      if (pack) {
        const baseGems = clampNonNegativeFinite(pack.baseGems, 0);
        const bonusGems = clampNonNegativeFinite(pack.bonusGems, 0);
        const currentLedger = asObject(nextState.gemLedger) ?? {};
        const curCharged = clampNonNegativeFinite(currentLedger.chargedGems, 0);
        const curBonus = clampNonNegativeFinite(currentLedger.bonusGems, 0);
        const curMarket = clampNonNegativeFinite(currentLedger.marketGems, 0);
        const nextCharged = Number(Math.max(0, curCharged - baseGems).toFixed(2));
        const nextBonus = Number(Math.max(0, curBonus - bonusGems).toFixed(2));
        const totalPaid = Number((nextCharged + nextBonus + curMarket).toFixed(2));
        nextState = {
          ...nextState,
          gemLedger: {
            chargedGems: nextCharged,
            bonusGems: nextBonus,
            marketGems: curMarket,
          },
          ledger: {
            ...(asObject(nextState.ledger) ?? {}),
            paidGems: totalPaid,
          },
        };
      }
    } else if (productType === 'hakim_sub') {
      const currentHakim = asObject(nextState.hakimSubscription) ?? {};
      nextState = {
        ...nextState,
        smartBotActive: false,
        smartBotExpiresAt: null,
        hakimSubscription: { ...currentHakim, active: false },
      };
    } else if (productType === 'registration_fee') {
      const existingReg = asObject(existingState.registration) ?? {};
      nextState = {
        ...nextState,
        registration: {
          ...existingReg,
          status: 'rejected',
          reviewedAt: params.now,
          reviewedBy: reviewerLabel,
          reviewNote: cleanNote || 'تم استرداد رسوم التسجيل',
        },
      };
    } else if (productType === 'vip_sub') {
      const currentVip = asObject(nextState.vipSubscription) ?? {};
      nextState = {
        ...nextState,
        vipSubscription: { ...currentVip, active: false },
      };
    }

    const prevFinLogs = asArray(nextState.financialLogs).slice(0, 199);
    const nextFinEntry: JsonObject = {
      id: `FIN-${params.now}-${generateId('f').slice(-4).toUpperCase()}`,
      accountId: params.accountId,
      category: 'payment_refund',
      actionType: `استرداد مالي: ${productTitle}`,
      amountGems: 0,
      amountSar: -amountSar,
      tradePointsDelta: 0,
      source: orderMethod || 'tap',
      referenceId: params.orderId,
      createdAt: params.now,
    };
    const prevAuditLogs = asArray(nextState.adminAuditLogs).slice(0, 199);
    const nextAuditEntry: JsonObject = {
      id: `AUD-${params.now}-${generateId('a').slice(-4).toUpperCase()}`,
      actorRole: params.actorRole,
      actorName: reviewerLabel,
      action: 'استرداد مالي لطلب دفع',
      details: `${params.orderId} (${amountSar} ريال)`,
      createdAt: params.now,
    };
    nextState = {
      ...nextState,
      financialLogs: [nextFinEntry, ...prevFinLogs],
      adminAuditLogs: [nextAuditEntry, ...prevAuditLogs],
    };

    const serialized = JSON.stringify(nextState);
    if (serialized.length > 1_600_000) {
      return { ok: false, status: 413, error: 'حجم الحالة يتجاوز الحد المسموح.' };
    }

    const upd = await db
      .prepare(
        `UPDATE player_states
         SET state_json = ?, version = 3, revision = revision + 1, updated_at = ?
         WHERE account_id = ? AND revision = ?`
      )
      .bind(serialized, params.now, params.accountId, row.revision)
      .run();

    if (upd.meta && upd.meta.changes === 1) {
      if (productType === 'registration_fee') {
        await db
          .prepare(
            `UPDATE players
             SET registration_status = 'rejected', updated_at = ?
             WHERE account_id = ?`
          )
          .bind(params.now, params.accountId)
          .run();
      }
      const roleAdminConfig = redactAdminConfigForRole(adminConfig, params.actorRole);
      return {
        ok: true,
        accountId: params.accountId,
        orderId: params.orderId,
        decision: 'refund',
        revision: row.revision + 1,
        state: { ...nextState, adminConfig: roleAdminConfig },
        adminConfig: roleAdminConfig,
      };
    }
  }

  return {
    ok: false,
    status: 409,
    error: 'حدث تعارض متزامن أثناء مراجعة الطلب، يرجى إعادة المحاولة.',
  };
}

let tapVaultTablesReady = false;
async function ensureTapVaultTables(db: D1Database): Promise<void> {
  if (tapVaultTablesReady) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS tap_vault_secrets (
        id TEXT PRIMARY KEY,
        secret_key_enc TEXT,
        webhook_secret_enc TEXT,
        secret_key_sha256 TEXT,
        webhook_secret_sha256 TEXT,
        updated_by_role TEXT NOT NULL CHECK (updated_by_role IN ('founder', 'partner')),
        updated_by_name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS tap_security_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL CHECK (action IN ('save', 'reveal')),
        actor_role TEXT NOT NULL CHECK (actor_role IN ('founder', 'partner')),
        actor_name TEXT NOT NULL,
        details TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_tap_security_logs_created ON tap_security_logs(created_at DESC)'
    ),
  ]);
  tapVaultTablesReady = true;
}

interface TapVaultSecretRow {
  id: string;
  secret_key_enc: string | null;
  webhook_secret_enc: string | null;
  secret_key_sha256: string | null;
  webhook_secret_sha256: string | null;
  updated_by_role: 'founder' | 'partner';
  updated_by_name: string;
  created_at: number;
  updated_at: number;
}

export interface TapSecurityLogRow {
  id: string;
  action: 'save' | 'reveal';
  actorRole: 'founder' | 'partner';
  actorName: string;
  details: string;
  createdAt: number;
}

export async function listTapSecurityLogs(
  db: D1Database,
  limit = 25
): Promise<TapSecurityLogRow[]> {
  await ensureTapVaultTables(db);
  const res = await db
    .prepare(
      `SELECT id, action, actor_role, actor_name, details, created_at
       FROM tap_security_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .bind(Math.max(1, Math.min(50, limit)))
    .all<{
      id: string;
      action: 'save' | 'reveal';
      actor_role: 'founder' | 'partner';
      actor_name: string;
      details: string;
      created_at: number;
    }>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    action: r.action,
    actorRole: r.actor_role,
    actorName: r.actor_name,
    details: r.details,
    createdAt: r.created_at,
  }));
}

export async function getTapVaultSavedSummary(
  db: D1Database
): Promise<{
  secretKeySavedInVault: boolean;
  webhookSecretSavedInVault: boolean;
  vaultUpdatedAt: number | null;
  vaultUpdatedByName: string | null;
}> {
  await ensureTapVaultTables(db);
  const vaultRow = await db
    .prepare('SELECT secret_key_enc, webhook_secret_enc, updated_at, updated_by_name FROM tap_vault_secrets WHERE id = ? LIMIT 1')
    .bind('default')
    .first<{
      secret_key_enc: string | null;
      webhook_secret_enc: string | null;
      updated_at: number;
      updated_by_name: string;
    }>();
  return {
    secretKeySavedInVault: Boolean(vaultRow?.secret_key_enc),
    webhookSecretSavedInVault: Boolean(vaultRow?.webhook_secret_enc),
    vaultUpdatedAt: vaultRow?.updated_at ?? null,
    vaultUpdatedByName: vaultRow?.updated_by_name ?? null,
  };
}

export async function getTapAdminGatewayStatus(
  db: D1Database,
  env: TapEnv,
  adminConfig?: JsonObject
): Promise<{
  vaultEncryptionConfigured: boolean;
  secretKeySavedInVault: boolean;
  webhookSecretSavedInVault: boolean;
  vaultUpdatedAt: number | null;
  vaultUpdatedByName: string | null;
  liveSecretConfigured: boolean;
  webhookSecretConfigured: boolean;
  matchesWorkerLiveSecret: boolean | null;
  matchesWorkerWebhookSecret: boolean | null;
  readyForLivePayments: boolean;
}> {
  await ensureTapVaultTables(db);
  const workerFlags = getTapWorkerSecretsFlags(env);
  const vaultRow = await db
    .prepare('SELECT * FROM tap_vault_secrets WHERE id = ? LIMIT 1')
    .bind('default')
    .first<TapVaultSecretRow>();

  const pm = asObject(adminConfig?.paymentMethods) ?? {};
  const tapCfg = asObject(pm.tap);
  const tapEnabled = tapCfg ? tapCfg.enabled !== false : true;

  const secretSaved = Boolean(vaultRow?.secret_key_enc);
  const webhookSaved = Boolean(vaultRow?.webhook_secret_enc);

  let matchesWorkerLiveSecret: boolean | null = null;
  if (workerFlags.liveSecretConfigured && vaultRow?.secret_key_sha256) {
    const workerLiveHash = await sha256TapHex(workerFlags.liveSecretKey);
    matchesWorkerLiveSecret = workerLiveHash === vaultRow.secret_key_sha256;
  }

  let matchesWorkerWebhookSecret: boolean | null = null;
  if (workerFlags.webhookSecretConfigured && vaultRow?.webhook_secret_sha256) {
    const workerWebhookHash = await sha256TapHex(workerFlags.webhookSecretKey);
    matchesWorkerWebhookSecret = workerWebhookHash === vaultRow.webhook_secret_sha256;
  }

  return {
    vaultEncryptionConfigured: workerFlags.vaultEncryptionConfigured,
    secretKeySavedInVault: secretSaved,
    webhookSecretSavedInVault: webhookSaved,
    vaultUpdatedAt: vaultRow?.updated_at ?? null,
    vaultUpdatedByName: vaultRow?.updated_by_name ?? null,
    liveSecretConfigured: workerFlags.liveSecretConfigured,
    webhookSecretConfigured: workerFlags.webhookSecretConfigured,
    matchesWorkerLiveSecret,
    matchesWorkerWebhookSecret,
    readyForLivePayments: Boolean(tapEnabled && workerFlags.liveSecretConfigured),
  };
}

export async function saveEncryptedTapVaultSecrets(
  db: D1Database,
  env: TapEnv,
  params: {
    actorRole: 'founder' | 'partner';
    secretKeyInput?: string;
    webhookSecretInput?: string;
    adminConfig?: JsonObject;
    now: number;
  }
): Promise<
  | {
      ok: true;
      tapSecretsStatus?: Awaited<ReturnType<typeof getTapAdminGatewayStatus>>;
      tapVaultSaved?: Awaited<ReturnType<typeof getTapVaultSavedSummary>>;
      tapSecurityLogs?: TapSecurityLogRow[];
    }
  | { ok: false; status: number; error: string }
> {
  const masterRes = resolveVaultEncryptionMasterKey(env);
  if (!masterRes.ok) {
    return { ok: false, status: masterRes.status, error: masterRes.error };
  }

  await ensureTapVaultTables(db);
  const existing = await db
    .prepare('SELECT * FROM tap_vault_secrets WHERE id = ? LIMIT 1')
    .bind('default')
    .first<TapVaultSecretRow>();

  const rawSecret = typeof params.secretKeyInput === 'string' ? params.secretKeyInput.trim() : '';
  const rawWebhook =
    typeof params.webhookSecretInput === 'string' ? params.webhookSecretInput.trim() : '';

  if (rawSecret) {
    if (rawSecret.startsWith('sk_test_') || rawSecret.startsWith('pk_test_')) {
      return {
        ok: false,
        status: 400,
        error: 'تم إلغاء الوضع التجريبي بالكامل؛ يرجى إدخال Tap Live Secret API Key فقط.',
      };
    }
    if (rawSecret.startsWith('pk_live_')) {
      return {
        ok: false,
        status: 400,
        error: 'المفتاح المدخل هو Public Key؛ يرجى إدخال Secret API Key السري (يبدأ بـ sk_live_).',
      };
    }
    if (rawSecret.length < 16 || rawSecret.length > 256) {
      return {
        ok: false,
        status: 400,
        error: 'صيغة Tap Secret API Key غير صالحة.',
      };
    }
  }

  if (rawWebhook && (rawWebhook.length < 8 || rawWebhook.length > 256)) {
    return {
      ok: false,
      status: 400,
      error: 'صيغة Tap Webhook Secret غير صالحة.',
    };
  }

  if (!rawSecret && !rawWebhook) {
    return {
      ok: false,
      status: 400,
      error: 'يرجى إدخال Tap Secret API Key أو Tap Webhook Secret قبل الحفظ.',
    };
  }

  if (!rawSecret && !existing?.secret_key_enc) {
    return {
      ok: false,
      status: 400,
      error: 'يجب إدخال Tap Secret API Key عند الإعداد الأول.',
    };
  }

  const nextSecretEnc = rawSecret
    ? await encryptTapVaultSecret(masterRes.masterKey, rawSecret)
    : existing?.secret_key_enc ?? null;
  const nextSecretHash = rawSecret
    ? await sha256TapHex(rawSecret)
    : existing?.secret_key_sha256 ?? null;

  const nextWebhookEnc = rawWebhook
    ? await encryptTapVaultSecret(masterRes.masterKey, rawWebhook)
    : existing?.webhook_secret_enc ?? null;
  const nextWebhookHash = rawWebhook
    ? await sha256TapHex(rawWebhook)
    : existing?.webhook_secret_sha256 ?? null;

  const actorName = params.actorRole === 'partner' ? 'أ. سامي' : 'أ. محمد';
  const updatedFields: string[] = [];
  if (rawSecret) updatedFields.push('Tap Secret API Key');
  if (rawWebhook) updatedFields.push('Tap Webhook Secret');

  const logId = `TSEC-${params.now}-${generateId('s').slice(-6).toUpperCase()}`;
  const details = `حفظ وتشفير (${updatedFields.join(' + ')}) داخل خزنة D1`;

  await db.batch([
    db
      .prepare(
        `INSERT INTO tap_vault_secrets (
           id, secret_key_enc, webhook_secret_enc, secret_key_sha256, webhook_secret_sha256,
           updated_by_role, updated_by_name, created_at, updated_at
         ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           secret_key_enc = excluded.secret_key_enc,
           webhook_secret_enc = excluded.webhook_secret_enc,
           secret_key_sha256 = excluded.secret_key_sha256,
           webhook_secret_sha256 = excluded.webhook_secret_sha256,
           updated_by_role = excluded.updated_by_role,
           updated_by_name = excluded.updated_by_name,
           updated_at = excluded.updated_at`
      )
      .bind(
        nextSecretEnc,
        nextWebhookEnc,
        nextSecretHash,
        nextWebhookHash,
        params.actorRole,
        actorName,
        existing?.created_at ?? params.now,
        params.now
      ),
    db
      .prepare(
        `INSERT INTO tap_security_logs (id, action, actor_role, actor_name, details, created_at)
         VALUES (?, 'save', ?, ?, ?, ?)`
      )
      .bind(logId, params.actorRole, actorName, details, params.now),
  ]);

  const tapVaultSaved: Awaited<ReturnType<typeof getTapVaultSavedSummary>> = {
    secretKeySavedInVault: Boolean(nextSecretEnc),
    webhookSecretSavedInVault: Boolean(nextWebhookEnc),
    vaultUpdatedAt: params.now,
    vaultUpdatedByName: actorName,
  };

  if (params.actorRole === 'founder') {
    const [tapSecretsStatus, tapSecurityLogs] = await Promise.all([
      getTapAdminGatewayStatus(db, env, params.adminConfig),
      listTapSecurityLogs(db, 25),
    ]);
    return {
      ok: true,
      tapSecretsStatus,
      tapVaultSaved,
      tapSecurityLogs,
    };
  }

  return {
    ok: true,
    tapVaultSaved,
  };
}

export async function revealEncryptedTapVaultSecrets(
  db: D1Database,
  env: TapEnv,
  params: {
    actorRole: 'founder' | 'partner';
    now: number;
    adminConfig?: JsonObject;
  }
): Promise<
  | {
      ok: true;
      secretKey: string;
      webhookSecret: string;
      updatedAt: number | null;
      updatedByName: string | null;
      tapSecretsStatus?: Awaited<ReturnType<typeof getTapAdminGatewayStatus>>;
      tapSecurityLogs?: TapSecurityLogRow[];
    }
  | { ok: false; status: number; error: string }
> {
  const masterRes = resolveVaultEncryptionMasterKey(env);
  if (!masterRes.ok) {
    return { ok: false, status: masterRes.status, error: masterRes.error };
  }

  await ensureTapVaultTables(db);
  const existing = await db
    .prepare('SELECT * FROM tap_vault_secrets WHERE id = ? LIMIT 1')
    .bind('default')
    .first<TapVaultSecretRow>();

  if (!existing || (!existing.secret_key_enc && !existing.webhook_secret_enc)) {
    return {
      ok: false,
      status: 404,
      error: 'لا توجد مفاتيح Tap محفوظة في الخزنة المشفرة حتى الآن.',
    };
  }

  let secretKey = '';
  let webhookSecret = '';
  try {
    if (existing.secret_key_enc) {
      secretKey = await decryptTapVaultSecret(masterRes.masterKey, existing.secret_key_enc);
    }
    if (existing.webhook_secret_enc) {
      webhookSecret = await decryptTapVaultSecret(
        masterRes.masterKey,
        existing.webhook_secret_enc
      );
    }
  } catch {
    return {
      ok: false,
      status: 500,
      error:
        'تعذر فك تشفير المفاتيح المحفوظة؛ تأكد من مطابقة مفتاح التشفير المستخدم عند الحفظ.',
    };
  }

  const actorName = params.actorRole === 'partner' ? 'أ. سامي' : 'أ. محمد';
  const roleDesc = params.actorRole === 'partner' ? 'الشريك' : 'المؤسس';
  const logId = `TSEC-${params.now}-${generateId('r').slice(-6).toUpperCase()}`;
  await db
    .prepare(
      `INSERT INTO tap_security_logs (id, action, actor_role, actor_name, details, created_at)
       VALUES (?, 'reveal', ?, ?, ?, ?)`
    )
    .bind(
      logId,
      params.actorRole,
      actorName,
      `فك تشفير وعرض مفاتيح Tap المحفوظة بصلاحية ${roleDesc}`,
      params.now
    )
    .run();

  if (params.actorRole === 'founder') {
    const [tapSecretsStatus, tapSecurityLogs] = await Promise.all([
      getTapAdminGatewayStatus(db, env, params.adminConfig),
      listTapSecurityLogs(db, 25),
    ]);
    return {
      ok: true,
      secretKey,
      webhookSecret,
      updatedAt: existing.updated_at,
      updatedByName: existing.updated_by_name,
      tapSecretsStatus,
      tapSecurityLogs,
    };
  }

  return {
    ok: true,
    secretKey,
    webhookSecret,
    updatedAt: existing.updated_at,
    updatedByName: existing.updated_by_name,
  };
}




