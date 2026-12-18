export interface TapEnv {
  TAP_LIVE_SECRET_KEY?: string;
  TAP_SECRET_KEY?: string;
  TAP_WEBHOOK_SECRET?: string;
  TAP_VAULT_ENCRYPTION_KEY?: string;
  ALLOWED_ORIGINS?: string;
}

export interface TapWorkerSecretsFlags {
  vaultEncryptionConfigured: boolean;
  liveSecretConfigured: boolean;
  webhookSecretConfigured: boolean;
  liveSecretKey: string;
  webhookSecretKey: string;
}

export interface TapChargeApiResponse {
  id: string;
  object?: string;
  live_mode?: boolean;
  livemode?: boolean;
  status: string;
  amount: number | string;
  currency: string;
  description?: string;
  metadata?: Record<string, string>;
  reference?: {
    transaction?: string;
    order?: string;
    gateway?: string;
    payment?: string;
  };
  transaction?: {
    url?: string;
    created?: string | number;
    amount?: number | string;
    currency?: string;
  };
  response?: {
    code?: string;
    message?: string;
  };
}

const DEFAULT_GAME_RETURN_URL = 'https://enginora-city-game.pages.dev/';
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function sha256TapHex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

async function deriveVaultAesKey(masterKey: string): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.digest(
    'SHA-256',
    textEncoder.encode(`ENGINORA_TAP_VAULT_AES_GCM_V1:${masterKey}`)
  );
  return crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptTapVaultSecret(
  masterKey: string,
  plaintext: string
): Promise<string> {
  const aesKey = await deriveVaultAesKey(masterKey);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    textEncoder.encode(plaintext)
  );
  return `v1:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuffer))}`;
}

export async function decryptTapVaultSecret(
  masterKey: string,
  encoded: string
): Promise<string> {
  const parts = encoded.split(':');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('صيغة البيانات المشفرة غير صالحة.');
  }
  const iv = hexToBytes(parts[1]);
  const cipherBytes = hexToBytes(parts[2]);
  if (!iv || iv.length !== 12 || !cipherBytes || cipherBytes.length < 16) {
    throw new Error('بيانات التشفير تالفة أو ناقصة.');
  }
  const aesKey = await deriveVaultAesKey(masterKey);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    cipherBytes
  );
  return textDecoder.decode(plainBuffer);
}

export function resolveVaultEncryptionMasterKey(
  env: TapEnv
): { ok: true; masterKey: string } | { ok: false; status: number; error: string } {
  const key = env.TAP_VAULT_ENCRYPTION_KEY?.trim() || '';
  if (!key || key.length < 16) {
    return {
      ok: false,
      status: 503,
      error:
        'مفتاح تشفير خزنة الإدارة (TAP_VAULT_ENCRYPTION_KEY) غير مهيأ في Cloudflare Worker Secrets بعد.',
    };
  }
  return { ok: true, masterKey: key };
}

export function getTapWorkerSecretsFlags(env: TapEnv): TapWorkerSecretsFlags {
  const dedicatedLive = env.TAP_LIVE_SECRET_KEY?.trim() || '';
  const generic = env.TAP_SECRET_KEY?.trim() || '';
  const liveCandidate =
    dedicatedLive || (generic && !generic.startsWith('sk_test_') ? generic : '');
  const liveConfigured = Boolean(liveCandidate && !liveCandidate.startsWith('sk_test_'));
  const webhookKey = env.TAP_WEBHOOK_SECRET?.trim() || '';
  const encryptionKey = env.TAP_VAULT_ENCRYPTION_KEY?.trim() || '';

  return {
    vaultEncryptionConfigured: encryptionKey.length >= 16,
    liveSecretConfigured: liveConfigured,
    webhookSecretConfigured: Boolean(webhookKey),
    liveSecretKey: liveConfigured ? liveCandidate : '',
    webhookSecretKey: webhookKey,
  };
}

export function resolveTapSecretKey(
  env: TapEnv
): { ok: true; secretKey: string } | { ok: false; status: number; error: string } {
  const dedicatedLive = env.TAP_LIVE_SECRET_KEY?.trim() || '';
  const generic = env.TAP_SECRET_KEY?.trim() || '';
  const candidate = dedicatedLive || generic;

  if (!candidate) {
    return {
      ok: false,
      status: 503,
      error:
        'بوابة Tap Payments غير مهيأة للتشغيل الحقيقي بعد (يرجى تثبيت TAP_LIVE_SECRET_KEY في Cloudflare Worker Secrets).',
    };
  }

  if (candidate.startsWith('sk_test_') || candidate.startsWith('pk_')) {
    return {
      ok: false,
      status: 500,
      error:
        'المفتاح المثبت في خادم الدفع غير صالح للتشغيل الحقيقي (يجب أن يكون مفتاح Live سريًا يبدأ بـ sk_live_).',
    };
  }

  return { ok: true, secretKey: candidate };
}

export function resolveSafeTapReturnUrl(
  rawReturnUrl: unknown,
  allowedOriginsRaw?: string
): string {
  const allowed = new Set<string>(['https://enginora-city-game.pages.dev']);
  if (allowedOriginsRaw) {
    for (const part of allowedOriginsRaw.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        const u = new URL(trimmed);
        if (u.protocol === 'https:' || u.protocol === 'http:') {
          allowed.add(u.origin);
        }
      } catch {
        // ignore invalid origin
      }
    }
  }

  if (typeof rawReturnUrl === 'string' && rawReturnUrl.trim()) {
    try {
      const parsed = new URL(rawReturnUrl.trim());
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        allowed.has(parsed.origin)
      ) {
        return `${parsed.origin}${parsed.pathname || '/'}`;
      }
    } catch {
      // fall through to safe default
    }
  }

  return DEFAULT_GAME_RETURN_URL;
}

export async function createTapCharge(params: {
  secretKey: string;
  amountSar: number;
  orderId: string;
  accountId: string;
  productType: string;
  productId: string;
  description: string;
  customerName: string;
  customerEmail?: string | null;
  webhookUrl: string;
  redirectUrl: string;
}): Promise<
  | { ok: true; charge: TapChargeApiResponse; transactionUrl: string }
  | { ok: false; status: number; error: string }
> {
  const customerObj: Record<string, string> = {
    first_name: (params.customerName || 'Commander').trim().slice(0, 60) || 'Commander',
  };
  if (params.customerEmail && params.customerEmail.includes('@')) {
    customerObj.email = params.customerEmail.trim();
  }

  const payload = {
    amount: Number(params.amountSar.toFixed(2)),
    currency: 'SAR',
    customer_initiated: true,
    threeDSecure: true,
    save_card: false,
    description: params.description.slice(0, 200),
    statement_descriptor: 'ENGINORA CITY',
    metadata: {
      orderId: params.orderId,
      accountId: params.accountId,
      productType: params.productType,
      productId: params.productId,
      mode: 'live',
    },
    reference: {
      transaction: params.orderId,
      order: params.orderId,
    },
    customer: customerObj,
    source: { id: 'src_all' },
    post: { url: params.webhookUrl },
    redirect: { url: params.redirectUrl },
  };

  try {
    const res = await fetch('https://api.tap.company/v2/charges', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => null)) as
      | (TapChargeApiResponse & { errors?: Array<{ description?: string; message?: string }> })
      | null;

    if (!res.ok || !data || typeof data.id !== 'string' || !data.id.startsWith('chg_')) {
      const apiMsg =
        data?.errors?.[0]?.description ||
        data?.errors?.[0]?.message ||
        data?.response?.message ||
        `HTTP ${res.status}`;
      return {
        ok: false,
        status: res.status >= 400 && res.status < 500 ? 400 : 502,
        error: `تعذر إنشاء عملية الدفع لدى Tap Payments (${apiMsg}).`,
      };
    }

    const rawUrl = data.transaction?.url;
    let safeRedirect = '';
    if (typeof rawUrl === 'string') {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:') {
          safeRedirect = parsed.toString();
        }
      } catch {
        safeRedirect = '';
      }
    }

    if (!safeRedirect) {
      return {
        ok: false,
        status: 502,
        error: 'لم تُرجع بوابة Tap رابط دفع صالحًا لإتمام العملية.',
      };
    }

    return { ok: true, charge: data, transactionUrl: safeRedirect };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'تعذر الاتصال بخادم Tap Payments حاليًا. يرجى المحاولة بعد قليل.',
    };
  }
}

export async function fetchTapCharge(params: {
  secretKey: string;
  chargeId: string;
}): Promise<
  | { ok: true; charge: TapChargeApiResponse }
  | { ok: false; status: number; error: string }
> {
  try {
    const res = await fetch(
      `https://api.tap.company/v2/charges/${encodeURIComponent(params.chargeId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${params.secretKey}`,
          Accept: 'application/json',
        },
      }
    );

    const data = (await res.json().catch(() => null)) as TapChargeApiResponse | null;
    if (!res.ok || !data || typeof data.id !== 'string') {
      return {
        ok: false,
        status: res.status === 404 ? 404 : 502,
        error: 'تعذر التحقق من حالة عملية الدفع لدى Tap Payments.',
      };
    }
    return { ok: true, charge: data };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'تعذر الاتصال بخادم Tap Payments للتحقق من العملية.',
    };
  }
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (cleanA.length !== cleanB.length || cleanA.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < cleanA.length; i++) {
    diff |= cleanA.charCodeAt(i) ^ cleanB.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = textEncoder;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyTapWebhookHashstring(params: {
  webhookSecret: string;
  hashstring: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const id = String(params.payload.id ?? '');
  const rawAmount = params.payload.amount;
  const numAmount = Number(rawAmount);
  const amountCandidates = new Set<string>();
  if (rawAmount !== undefined && rawAmount !== null) {
    amountCandidates.add(String(rawAmount));
    if (Number.isFinite(numAmount)) {
      amountCandidates.add(numAmount.toFixed(2));
      amountCandidates.add(numAmount.toFixed(3));
    }
  }
  const currency = String(params.payload.currency ?? '');
  const ref =
    params.payload.reference && typeof params.payload.reference === 'object'
      ? (params.payload.reference as Record<string, unknown>)
      : {};
  const gatewayRef = String(ref.gateway ?? '');
  const paymentRef = String(ref.payment ?? '');
  const status = String(params.payload.status ?? '');
  const tx =
    params.payload.transaction && typeof params.payload.transaction === 'object'
      ? (params.payload.transaction as Record<string, unknown>)
      : {};
  const created = String(tx.created ?? '');

  for (const amountStr of amountCandidates) {
    const toHash = `x_id${id}x_amount${amountStr}x_currency${currency}x_gateway_reference${gatewayRef}x_payment_reference${paymentRef}x_status${status}x_created${created}`;
    const digest = await hmacSha256Hex(params.webhookSecret, toHash);
    if (constantTimeHexEqual(digest, params.hashstring)) {
      return true;
    }
  }
  return false;
}
