import { AdminConfig, GameGraphicAssetKey, GameState } from '../types/game';
import { API_ENDPOINTS, AdminGraphicUpdateResponse } from './contracts';

export const DEFAULT_API_BASE_URL = 'https://enginora-city-api.mohastore32.workers.dev';

export function resolveApiBaseUrl(explicit?: string): string {
  const candidate = explicit?.trim();
  if (candidate) {
    return candidate.replace(/\/+$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

export class ApiClientError extends Error {
  status: number;
  code?: string;
  payload?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    payload?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  token?: string | null;
  body?: unknown;
  keepalive?: boolean;
  signal?: AbortSignal;
  baseUrl?: string;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const baseUrl = resolveApiBaseUrl(options.baseUrl);
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      keepalive: options.keepalive,
      signal: options.signal,
    });
  } catch (err) {
    throw new ApiClientError(
      'تعذر الاتصال بخادم اللعبة حاليًا. تحقق من اتصال الإنترنت أو رابط الخادم.',
      0,
      'NETWORK_ERROR',
      { cause: err instanceof Error ? err.message : String(err) }
    );
  }

  let parsed: Record<string, unknown> = {};
  try {
    const text = await response.text();
    if (text) {
      const json = JSON.parse(text);
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        parsed = json as Record<string, unknown>;
      }
    }
  } catch {
    // non-JSON response fallback
  }

  if (!response.ok || parsed.ok === false) {
    const errMsg =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message
          : `فشل الطلب برمز الحالة (${response.status}).`;
    const code = typeof parsed.code === 'string' ? parsed.code : undefined;
    throw new ApiClientError(errMsg, response.status, code, parsed);
  }

  return parsed as unknown as T;
}

export function newReceiptId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `rcp-${hex}`;
}

export async function compressReceiptFile(
  file: File
): Promise<{ name: string; dataUrl: string }> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('صيغة الفاتورة غير مدعومة — يُسمح فقط بصور PNG أو JPG أو WEBP.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('حجم صورة الفاتورة يتجاوز الحد الأقصى المسموح (4MB).');
  }

  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });

  if (rawUrl.length <= 420_000) {
    return { name: file.name, dataUrl: rawUrl };
  }

  return await new Promise<{ name: string; dataUrl: string }>((resolve) => {
    const img = new Image();
    img.onerror = () => resolve({ name: file.name, dataUrl: rawUrl });
    img.onload = () => {
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ name: file.name, dataUrl: rawUrl });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      let compressed = canvas.toDataURL('image/jpeg', 0.8);
      if (compressed.length > 520_000) {
        compressed = canvas.toDataURL('image/jpeg', 0.65);
      }
      resolve({ name: file.name, dataUrl: compressed });
    };
    img.src = rawUrl;
  });
}

export async function uploadReceiptImage(
  token: string,
  id: string,
  dataUrl: string,
  baseUrl?: string
): Promise<boolean> {
  if (!token || !id || !dataUrl.startsWith('data:image/')) return false;
  try {
    await apiRequest<{ ok: true; id: string }>('/api/receipts', {
      method: 'POST',
      token,
      baseUrl,
      body: { id, dataUrl },
    });
    return true;
  } catch {
    return false;
  }
}

export async function fetchReceiptBlobUrl(
  token: string,
  id: string,
  baseUrl?: string
): Promise<string | null> {
  if (!token || !id) return null;
  const resolved = resolveApiBaseUrl(baseUrl);
  try {
    const res = await fetch(`${resolved}/api/receipts/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export function stripInlineReceiptPreviews(state: GameState): GameState {
  const reg =
    state.registration && state.registration.receiptId
      ? {
          ...state.registration,
          receiptPreviewUrl: undefined,
        }
      : state.registration;

  const paymentOrders = Array.isArray(state.paymentOrders)
    ? state.paymentOrders.map((ord) =>
        ord.receiptId
          ? {
              ...ord,
              receiptPreviewUrl: undefined,
            }
          : ord
      )
    : state.paymentOrders;

  return {
    ...state,
    registration: reg,
    paymentOrders,
  };
}

export function resolveGameGraphicUrl(
  assetKey: GameGraphicAssetKey,
  defaultSrc: string,
  adminConfig?: AdminConfig | null,
  baseUrl?: string
): string {
  const meta = adminConfig?.graphicOverrides?.[assetKey];
  if (meta && typeof meta.version === 'number' && Number.isFinite(meta.version) && meta.version > 0) {
    const resolvedBase = resolveApiBaseUrl(baseUrl);
    return `${resolvedBase}${API_ENDPOINTS.graphicByKey(assetKey, meta.version)}`;
  }
  return defaultSrc;
}

export async function compressGraphicAssetFile(
  file: File,
  opts: { maxDim?: number; preserveAlpha?: boolean } = {}
): Promise<{
  dataUrl: string;
  mime: string;
  width: number;
  height: number;
  byteSize: number;
}> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('صيغة الصورة غير مدعومة — يُسمح فقط بصور PNG أو JPG أو WEBP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح للرفع (10MB).');
  }

  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });

  const maxDim = Math.max(256, Math.min(2048, opts.maxDim ?? 1280));
  const keepPng = Boolean(opts.preserveAlpha) && file.type === 'image/png';

  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('تعذر معالجة ملف الصورة المختار.'));
    img.onload = () => {
      const naturalW = img.naturalWidth || img.width || 512;
      const naturalH = img.naturalHeight || img.height || 512;
      let scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
      let w = Math.max(1, Math.round(naturalW * scale));
      let h = Math.max(1, Math.round(naturalH * scale));

      const renderCanvas = (targetW: number, targetH: number) => {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        return canvas;
      };

      let canvas = renderCanvas(w, h);
      if (!canvas) {
        reject(new Error('تعذر تهيئة أداة معالجة الصورة.'));
        return;
      }

      let outMime = keepPng ? 'image/png' : 'image/webp';
      let outUrl = '';

      if (keepPng) {
        outUrl = canvas.toDataURL('image/png');
        // If transparent PNG is huge, step down resolution cleanly so it fits D1 limits
        let factor = 0.85;
        while (outUrl.length > 900_000 && Math.max(w, h) > 384) {
          w = Math.max(256, Math.round(w * factor));
          h = Math.max(256, Math.round(h * factor));
          const resized = renderCanvas(w, h);
          if (!resized) break;
          canvas = resized;
          outUrl = canvas.toDataURL('image/png');
        }
        if (outUrl.length > 980_000) {
          outMime = 'image/webp';
          outUrl = canvas.toDataURL('image/webp', 0.88);
        }
      } else {
        outUrl = canvas.toDataURL('image/webp', 0.88);
        if (!outUrl.startsWith('data:image/webp')) {
          outMime = 'image/jpeg';
          outUrl = canvas.toDataURL('image/jpeg', 0.86);
        }
        const qualities = [0.8, 0.72, 0.62];
        for (const q of qualities) {
          if (outUrl.length <= 850_000) break;
          outUrl = canvas.toDataURL(outMime, q);
        }
      }

      if (outUrl.length > 1_100_000) {
        reject(new Error('حجم الصورة بعد الضغط لا يزال كبيرًا. جرب صورة بأبعاد أصغر.'));
        return;
      }

      const b64 = outUrl.split(',')[1] ?? '';
      const byteSize = Math.floor((b64.length * 3) / 4);
      resolve({
        dataUrl: outUrl,
        mime: outMime,
        width: w,
        height: h,
        byteSize,
      });
    };
    img.src = rawUrl;
  });
}

export async function uploadAdminGraphicAsset(
  token: string,
  assetKey: GameGraphicAssetKey,
  payload: { dataUrl: string; width?: number; height?: number },
  baseUrl?: string
): Promise<AdminGraphicUpdateResponse> {
  return apiRequest<AdminGraphicUpdateResponse>(API_ENDPOINTS.adminGraphicByKey(assetKey), {
    method: 'POST',
    token,
    baseUrl,
    body: payload,
  });
}

export async function resetAdminGraphicAsset(
  token: string,
  assetKey: GameGraphicAssetKey,
  baseUrl?: string
): Promise<AdminGraphicUpdateResponse> {
  return apiRequest<AdminGraphicUpdateResponse>(API_ENDPOINTS.adminGraphicByKey(assetKey), {
    method: 'DELETE',
    token,
    baseUrl,
  });
}

