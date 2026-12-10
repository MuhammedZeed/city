import { useEffect, useMemo, useState } from 'react';
import { BUILDING_ARTWORK } from '../data/buildingArtwork';
import {
  AdminConfig,
  BuildingType,
  GameGraphicAssetKey,
  resolveApiBaseUrl,
  resolveGameGraphicUrl,
} from '@enginora/shared';

const processedCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string>>();

/**
 * Flood-fills from the outer 4 edges of the image to remove the uniform white
 * studio background while keeping white roofs/windows inside the building intact.
 * Preserves existing alpha transparency if an asset is already transparent PNG.
 */
export function stripOuterWhiteBackground(src: string): Promise<string> {
  const cached = processedCache.get(src);
  if (cached) return Promise.resolve(cached);

  const pending = inFlightCache.get(src);
  if (pending) return pending;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        const isNearWhite = (idx: number) => {
          // Pass flood-fill cleanly through already-transparent background pixels
          if (data[idx + 3] <= 12) return true;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          // Pure/near-white studio background check
          return r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 18;
        };

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const enqueue = (x: number, y: number) => {
          const pos = y * w + x;
          if (visited[pos]) return;
          const idx = pos * 4;
          if (!isNearWhite(idx)) return;
          visited[pos] = 1;
          queue[tail++] = pos;
        };

        // Seed from all 4 perimeter edges
        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (head < tail) {
          const pos = queue[head++];
          const px = pos % w;
          const py = (pos - px) / w;
          data[pos * 4 + 3] = 0;

          if (px > 0) enqueue(px - 1, py);
          if (px < w - 1) enqueue(px + 1, py);
          if (py > 0) enqueue(px, py - 1);
          if (py < h - 1) enqueue(px, py + 1);
        }

        // Soft 1px edge anti-aliasing on opaque pixels adjacent to cleared background
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const pos = y * w + x;
            if (visited[pos]) continue;
            const hasClearedNeighbor =
              visited[pos - 1] ||
              visited[pos + 1] ||
              visited[pos - w] ||
              visited[pos + w];
            if (hasClearedNeighbor) {
              const idx = pos * 4;
              const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
              if (data[idx + 3] > 20 && lum > 215) {
                data[idx + 3] = Math.min(data[idx + 3], 130);
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const outUrl = canvas.toDataURL('image/png');
        processedCache.set(src, outUrl);
        resolve(outUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  inFlightCache.set(src, promise);
  return promise;
}

export function useTransparentBuildingSprites(
  adminConfig?: AdminConfig | null
): Partial<Record<BuildingType, string>> {
  const apiBaseUrl = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

  const resolvedEntries = useMemo(() => {
    return (Object.entries(BUILDING_ARTWORK) as [BuildingType, string][]).map(
      ([type, defaultRaw]) => {
        const assetKey = `building_${type}` as GameGraphicAssetKey;
        const resolvedUrl = resolveGameGraphicUrl(
          assetKey,
          defaultRaw,
          adminConfig,
          apiBaseUrl
        );
        return [type, resolvedUrl] as [BuildingType, string];
      }
    );
  }, [adminConfig?.graphicOverrides, apiBaseUrl]);

  const signature = resolvedEntries.map(([t, u]) => `${t}=${u}`).join('|');

  const [sprites, setSprites] = useState<Partial<Record<BuildingType, string>>>(() => {
    const initial: Partial<Record<BuildingType, string>> = {};
    for (const [type, resolvedUrl] of resolvedEntries) {
      if (processedCache.has(resolvedUrl)) {
        initial[type] = processedCache.get(resolvedUrl)!;
      }
    }
    return initial;
  });

  useEffect(() => {
    let active = true;

    Promise.all(
      resolvedEntries.map(async ([type, raw]) => {
        const clean = await stripOuterWhiteBackground(raw);
        return [type, clean] as const;
      })
    ).then((results) => {
      if (!active) return;
      const next: Partial<Record<BuildingType, string>> = {};
      for (const [t, url] of results) {
        next[t] = url;
      }
      setSprites(next);
    });

    return () => {
      active = false;
    };
  }, [signature]);

  return sprites;
}

const terrainCache = new Map<string, string>();
const terrainInFlight = new Map<string, Promise<string>>();

export function createSeamlessUprightTerrainTile(src: string): Promise<string> {
  const cached = terrainCache.get(src);
  if (cached) return Promise.resolve(cached);

  const pending = terrainInFlight.get(src);
  if (pending) return pending;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const nw = img.naturalWidth || img.width;
        const nh = img.naturalHeight || img.height;
        const W = 1280;
        const H = 720;

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.drawImage(img, 0, 0, W, H);

        const makeFeatheredPatch = (
          sxRatio: number,
          syRatio: number,
          swRatio: number,
          shRatio: number,
          pw: number,
          ph: number
        ) => {
          const pc = document.createElement('canvas');
          pc.width = pw;
          pc.height = ph;
          const pctx = pc.getContext('2d');
          if (!pctx) return pc;

          pctx.drawImage(
            img,
            Math.round(nw * sxRatio),
            Math.round(nh * syRatio),
            Math.round(nw * swRatio),
            Math.round(nh * shRatio),
            0,
            0,
            pw,
            ph
          );

          pctx.globalCompositeOperation = 'destination-in';
          const grad = pctx.createRadialGradient(
            pw * 0.5,
            ph * 0.5,
            Math.min(pw, ph) * 0.14,
            pw * 0.5,
            ph * 0.5,
            Math.max(pw, ph) * 0.5
          );
          grad.addColorStop(0, 'rgba(255,255,255,1)');
          grad.addColorStop(0.55, 'rgba(255,255,255,0.92)');
          grad.addColorStop(0.85, 'rgba(255,255,255,0.4)');
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          pctx.fillStyle = grad;
          pctx.fillRect(0, 0, pw, ph);
          return pc;
        };

        const grassPatchA = makeFeatheredPatch(0.28, 0.24, 0.18, 0.24, 340, 220);
        const grassPatchB = makeFeatheredPatch(0.43, 0.39, 0.18, 0.22, 320, 210);

        const drawToroidal = (patch: HTMLCanvasElement, cx: number, cy: number, alpha = 1) => {
          ctx.save();
          ctx.globalAlpha = alpha;
          const x0 = cx - patch.width / 2;
          const y0 = cy - patch.height / 2;
          for (const ox of [-W, 0, W]) {
            for (const oy of [-H, 0, H]) {
              ctx.drawImage(patch, x0 + ox, y0 + oy);
            }
          }
          ctx.restore();
        };

        drawToroidal(grassPatchA, 130, 70, 0.92);
        drawToroidal(grassPatchB, 280, 40, 0.88);
        drawToroidal(grassPatchA, 380, 680, 0.94);
        drawToroidal(grassPatchB, 640, 690, 0.94);
        drawToroidal(grassPatchA, 920, 685, 0.94);
        drawToroidal(grassPatchB, 1140, 680, 0.94);

        for (let i = 0; i <= 5; i++) {
          const px = (i * W) / 5;
          drawToroidal(i % 2 === 0 ? grassPatchA : grassPatchB, px, 0, 0.95);
        }
        for (let j = 0; j <= 3; j++) {
          const py = (j * H) / 3;
          drawToroidal(j % 2 === 0 ? grassPatchB : grassPatchA, 0, py, 0.95);
        }

        const outUrl = canvas.toDataURL('image/jpeg', 0.9);
        terrainCache.set(src, outUrl);
        resolve(outUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  terrainInFlight.set(src, promise);
  return promise;
}

export function useSeamlessUprightTerrain(src: string): string {
  const [tileSrc, setTileSrc] = useState<string>(() => terrainCache.get(src) ?? src);

  useEffect(() => {
    let active = true;
    const cached = terrainCache.get(src);
    if (cached) {
      setTileSrc(cached);
      return;
    }
    createSeamlessUprightTerrainTile(src).then((out) => {
      if (active) setTileSrc(out);
    });
    return () => {
      active = false;
    };
  }, [src]);

  return tileSrc;
}

export type WorldPropKey =
  | 'pine_cluster'
  | 'mountain_crag'
  | 'desert_oasis'
  | 'coastal_rocks'
  | 'plains_grove'
  | 'city_pad'
  | 'quarry_pad';

const WORLD_PROP_SOURCES: Record<
  WorldPropKey,
  { src: string; clearGaps: boolean; featherEdge: boolean }
> = {
  pine_cluster: {
    src: '/src/assets/images/world_pine_cluster_1796919493056.jpg',
    clearGaps: true,
    featherEdge: false,
  },
  mountain_crag: {
    src: '/src/assets/images/world_mountain_crag_1796919494071.jpg',
    clearGaps: true,
    featherEdge: false,
  },
  desert_oasis: {
    src: '/src/assets/images/world_desert_oasis_1796919493884.jpg',
    clearGaps: true,
    featherEdge: true,
  },
  coastal_rocks: {
    src: '/src/assets/images/world_coastal_rocks_1796919494316.jpg',
    clearGaps: true,
    featherEdge: false,
  },
  plains_grove: {
    src: '/src/assets/images/generals_park_trees_1796377199650.jpg',
    clearGaps: true,
    featherEdge: false,
  },
  city_pad: {
    src: '/src/assets/images/world_city_pad_1796919494853.jpg',
    clearGaps: false,
    featherEdge: false,
  },
  quarry_pad: {
    src: '/src/assets/images/generals_quarry_site_1796377200228.jpg',
    clearGaps: false,
    featherEdge: false,
  },
};

const worldPropCache = new Map<string, string>();
const worldPropInFlight = new Map<string, Promise<string>>();

function processWorldPropSprite(
  src: string,
  clearGaps: boolean,
  featherEdge: boolean
): Promise<string> {
  const cacheKey = `${src}|${clearGaps ? 1 : 0}|${featherEdge ? 1 : 0}`;
  const cached = worldPropCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const pending = worldPropInFlight.get(cacheKey);
  if (pending) return pending;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.min(512, img.naturalWidth || img.width);
        const h = Math.round(((img.naturalHeight || img.height) * w) / (img.naturalWidth || img.width || 1));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        const isNearWhite = (idx: number) => {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          return r >= 230 && g >= 230 && b >= 230 && Math.max(r, g, b) - Math.min(r, g, b) <= 18;
        };

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const enqueue = (x: number, y: number) => {
          const pos = y * w + x;
          if (visited[pos]) return;
          if (!isNearWhite(pos * 4)) return;
          visited[pos] = 1;
          queue[tail++] = pos;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (head < tail) {
          const pos = queue[head++];
          const px = pos % w;
          const py = (pos - px) / w;
          data[pos * 4 + 3] = 0;
          if (px > 0) enqueue(px - 1, py);
          if (px < w - 1) enqueue(px + 1, py);
          if (py > 0) enqueue(px, py - 1);
          if (py < h - 1) enqueue(px, py + 1);
        }

        if (clearGaps) {
          for (let i = 0; i < w * h; i++) {
            if (visited[i]) continue;
            const idx = i * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            if (r >= 240 && g >= 240 && b >= 240 && Math.max(r, g, b) - Math.min(r, g, b) <= 12) {
              data[idx + 3] = 0;
              visited[i] = 1;
            }
          }
        }

        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const pos = y * w + x;
            if (visited[pos]) continue;
            const idx = pos * 4;
            const hasCleared =
              visited[pos - 1] || visited[pos + 1] || visited[pos - w] || visited[pos + w];
            if (hasCleared) {
              const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
              if (lum > 195 && Math.max(data[idx], data[idx + 1], data[idx + 2]) - Math.min(data[idx], data[idx + 1], data[idx + 2]) <= 22) {
                data[idx + 3] = Math.min(data[idx + 3], Math.max(15, Math.round((255 - lum) * 3)));
              }
            }
            if (featherEdge && y > h * 0.45) {
              const nx = (x - w * 0.5) / (w * 0.46);
              const ny = (y - h * 0.64) / (h * 0.34);
              const d = Math.hypot(nx, ny);
              if (d > 0.72) {
                const factor = Math.max(0, 1 - (d - 0.72) / 0.28);
                data[idx + 3] = Math.round(data[idx + 3] * factor);
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const outUrl = canvas.toDataURL('image/png');
        worldPropCache.set(cacheKey, outUrl);
        resolve(outUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  worldPropInFlight.set(cacheKey, promise);
  return promise;
}

export function useWorldMapProps(): Partial<Record<WorldPropKey, string>> {
  const [props, setProps] = useState<Partial<Record<WorldPropKey, string>>>(() => {
    const initial: Partial<Record<WorldPropKey, string>> = {};
    (Object.keys(WORLD_PROP_SOURCES) as WorldPropKey[]).forEach((k) => {
      const cfg = WORLD_PROP_SOURCES[k];
      const key = `${cfg.src}|${cfg.clearGaps ? 1 : 0}|${cfg.featherEdge ? 1 : 0}`;
      if (worldPropCache.has(key)) initial[k] = worldPropCache.get(key)!;
    });
    return initial;
  });

  useEffect(() => {
    let active = true;
    const entries = Object.entries(WORLD_PROP_SOURCES) as [
      WorldPropKey,
      { src: string; clearGaps: boolean; featherEdge: boolean },
    ][];

    Promise.all(
      entries.map(async ([k, cfg]) => {
        const clean = await processWorldPropSprite(cfg.src, cfg.clearGaps, cfg.featherEdge);
        return [k, clean] as const;
      })
    ).then((results) => {
      if (!active) return;
      const next: Partial<Record<WorldPropKey, string>> = {};
      for (const [k, url] of results) next[k] = url;
      setProps(next);
    });

    return () => {
      active = false;
    };
  }, []);

  return props;
}

