import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Building2,
  Compass,
  Flame,
  HeartPulse,
  Landmark,
  Maximize2,
  Moon,
  Ship,
  Shield,
  Sparkles,
  Sun,
  Sunrise,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BUILDINGS_META,
  BuildingType,
  CITY_PLOTS,
  CityPlotDef,
  GameState,
  PRODUCTION_RATES_PER_HOUR,
  PlacedBuilding,
  formatDuration,
  getExposedExcessResources,
  resolveApiBaseUrl,
  resolveGameGraphicUrl,
} from '@enginora/shared';
import { useTransparentBuildingSprites } from '../utils/spriteProcessor';
import {
  AtmosphereMode,
  CityLivingEntityHover,
  CityLivingWorldLayer,
} from './CityLivingWorldLayer';
import {
  CoastalWaterLayer,
  STAGE_H,
  STAGE_W,
  WaterHoverEntity,
} from './CoastalWaterLayer';
import { CommandButton } from './PanelPrimitives';

interface RealisticCityCanvasProps {
  state: GameState;
  now: number;
  selectedPlotId: string | null;
  pendingBuildType: BuildingType | null;
  onSelectPlot: (plotId: string) => void;
  onCancelPendingBuild: () => void;
}

const CITY_URBAN_BASE = '/src/assets/images/city_urban_base_1795466490514.jpg';

// Exact pixel-measured (u, v) centers of the 6x6 green city blocks in city_urban_base
const CITY_BLOCK_UV: readonly (readonly [number, number])[] = [
  // Row gy=0
  [0.516, 0.194], [0.586, 0.259], [0.653, 0.323], [0.733, 0.397], [0.815, 0.473], [0.901, 0.551],
  // Row gy=1
  [0.445, 0.260], [0.515, 0.325], [0.583, 0.388], [0.662, 0.464], [0.745, 0.540], [0.829, 0.619],
  // Row gy=2
  [0.379, 0.324], [0.447, 0.388], [0.515, 0.451], [0.591, 0.531], [0.673, 0.607], [0.759, 0.687],
  // Row gy=3
  [0.303, 0.393], [0.370, 0.461], [0.435, 0.523], [0.517, 0.599], [0.589, 0.667], [0.676, 0.747],
  // Row gy=4
  [0.230, 0.460], [0.299, 0.526], [0.366, 0.590], [0.445, 0.667], [0.518, 0.735], [0.605, 0.815],
  // Row gy=5
  [0.158, 0.528], [0.226, 0.594], [0.293, 0.657], [0.373, 0.734], [0.457, 0.812], [0.545, 0.893],
];

function plotToUV(plot: CityPlotDef): { u: number; v: number } {
  if (plot.id === 'p-wall') {
    return { u: 0.278, v: 0.728 };
  }
  if (plot.id === 'p-seaport') {
    return { u: 0.748, v: 0.212 };
  }
  if (plot.id === 'p-offshore') {
    return { u: 0.892, v: 0.142 };
  }
  const gx = Math.max(0, Math.min(5, plot.gx));
  const gy = Math.max(0, Math.min(5, plot.gy));
  const pair = CITY_BLOCK_UV[gy * 6 + gx] ?? [0.5, 0.5];
  return { u: pair[0], v: pair[1] };
}

function getDefaultZoom(): number {
  if (typeof window !== 'undefined' && (window.innerWidth < 640 || window.innerHeight < 500)) {
    return 0.58;
  }
  return 0.92;
}

function clampCamPan(x: number, y: number, zoom: number): { x: number; y: number } {
  const maxX = Math.max(320, STAGE_W * zoom * 0.36);
  const maxY = Math.max(190, STAGE_H * zoom * 0.36);
  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y)),
  };
}

export const RealisticCityCanvas: React.FC<RealisticCityCanvasProps> = ({
  state,
  now,
  selectedPlotId,
  pendingBuildType,
  onSelectPlot,
  onCancelPendingBuild,
}) => {
  const sprites = useTransparentBuildingSprites(state.adminConfig);
  const cityUrbanBaseSrc = resolveGameGraphicUrl(
    'city_urban_base',
    CITY_URBAN_BASE,
    state.adminConfig,
    resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)
  );
  const initialZoom = useMemo(() => getDefaultZoom(), []);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const targetCamRef = useRef({ x: 0, y: 0, zoom: initialZoom });
  const currentCamRef = useRef({ x: 0, y: 0, zoom: initialZoom });

  const [atmosphereMode, setAtmosphereMode] = useState<AtmosphereMode>('auto');
  const [livePhase, setLivePhase] = useState<'day' | 'dusk' | 'night'>('day');

  const [hoveredPlotId, setHoveredPlotId] = useState<string | null>(null);
  const [hoveredWaterEntity, setHoveredWaterEntity] = useState<WaterHoverEntity | null>(null);
  const [hoveredLivingEntity, setHoveredLivingEntity] = useState<CityLivingEntityHover | null>(
    null
  );

  const livingHitTestRef = useRef<((x: number, y: number) => CityLivingEntityHover | null) | null>(
    null
  );
  const lastLivingHoverIdRef = useRef<string | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  // Smooth spring/damped RAF loop driving transform directly on stageRef
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let prevMs = performance.now();

    const applyTransform = (cam: { x: number; y: number; zoom: number }) => {
      const el = stageRef.current;
      if (!el) return;
      el.style.transform = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(
        2
      )}px, 0) scale(${cam.zoom.toFixed(4)})`;
    };

    applyTransform(currentCamRef.current);

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - prevMs) / 1000));
      prevMs = nowMs;

      const t = targetCamRef.current;
      const c = currentCamRef.current;

      if (reducedMotion) {
        c.x = t.x;
        c.y = t.y;
        c.zoom = t.zoom;
        applyTransform(c);
      } else {
        const stiffness = dragRef.current.active ? 28 : 11.5;
        const alpha = 1 - Math.exp(-stiffness * dt);
        const dx = t.x - c.x;
        const dy = t.y - c.y;
        const dz = t.zoom - c.zoom;
        if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05 || Math.abs(dz) > 0.0002) {
          c.x += dx * alpha;
          c.y += dy * alpha;
          c.zoom += dz * alpha;
          applyTransform(c);
        } else if (c.x !== t.x || c.y !== t.y || c.zoom !== t.zoom) {
          c.x = t.x;
          c.y = t.y;
          c.zoom = t.zoom;
          applyTransform(c);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const flyToUV = useCallback((u: number, v: number, zoom: number) => {
    const clampedZoom = Math.max(0.5, Math.min(1.85, zoom));
    const dxStage = (u - 0.5) * STAGE_W;
    const dyStage = (v - 0.5) * STAGE_H;
    const clamped = clampCamPan(-dxStage * clampedZoom, -dyStage * clampedZoom, clampedZoom);
    targetCamRef.current = {
      x: clamped.x,
      y: clamped.y,
      zoom: clampedZoom,
    };
  }, []);

  const stepZoomAnchored = useCallback((deltaZoom: number, clientX?: number, clientY?: number) => {
    const t = targetCamRef.current;
    const nextZoom = Math.max(0.5, Math.min(1.85, Number((t.zoom + deltaZoom).toFixed(3))));
    if (nextZoom === t.zoom) return;

    const vp = viewportRef.current;
    if (vp && clientX !== undefined && clientY !== undefined) {
      const rect = vp.getBoundingClientRect();
      const cx = clientX - (rect.left + rect.width * 0.5);
      const cy = clientY - (rect.top + rect.height * 0.5);
      const ratio = nextZoom / t.zoom;
      const nextX = cx - (cx - t.x) * ratio;
      const nextY = cy - (cy - t.y) * ratio;
      const clamped = clampCamPan(nextX, nextY, nextZoom);
      targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
    } else {
      const ratio = nextZoom / t.zoom;
      const clamped = clampCamPan(t.x * ratio, t.y * ratio, nextZoom);
      targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
    }
  }, []);

  // Keyboard Arrow / WASD smooth panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toUpperCase();
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
        return;
      }
      const step = 70;
      const t = targetCamRef.current;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dx = step;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dx = -step;
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dy = step;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dy = -step;
      else if (e.key === '=' || e.key === '+') {
        stepZoomAnchored(0.14);
        return;
      } else if (e.key === '-' || e.key === '_') {
        stepZoomAnchored(-0.14);
        return;
      } else {
        return;
      }
      e.preventDefault();
      const clamped = clampCamPan(t.x + dx, t.y + dy, t.zoom);
      targetCamRef.current = { ...t, x: clamped.x, y: clamped.y };
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepZoomAnchored]);

  const hasExposedExcess = getExposedExcessResources(state).excessTotal > 0;

  const buildingByPlot = useMemo(() => {
    const map = new Map<string, PlacedBuilding>();
    for (const b of state.buildings) {
      map.set(b.plotId, b);
    }
    return map;
  }, [state.buildings]);

  const queueByBuildingId = useMemo(() => {
    const map = new Map<string, (typeof state.buildQueue)[number]>();
    for (const q of state.buildQueue) {
      map.set(q.buildingId, q);
    }
    return map;
  }, [state.buildQueue]);

  // Depth-sorted plots (back-to-front by vertical UV coordinate)
  const sortedPlots = useMemo(() => {
    return CITY_PLOTS.map((plot) => ({
      plot,
      uv: plotToUV(plot),
    })).sort((a, b) => a.uv.v - b.uv.v);
  }, []);

  const resolveStagePoint = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_W,
      y: ((clientY - rect.top) / rect.height) * STAGE_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      pinchRef.current = null;
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    } else if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        dist,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      dragRef.current.active = false;
      dragRef.current.moved = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active && livingHitTestRef.current) {
      const stagePt = resolveStagePoint(e.clientX, e.clientY);
      if (stagePt) {
        const hit = livingHitTestRef.current(stagePt.x, stagePt.y);
        const nextId = hit?.id ?? null;
        if (nextId !== lastLivingHoverIdRef.current) {
          lastLivingHoverIdRef.current = nextId;
          setHoveredLivingEntity(hit);
        }
      }
    }

    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const prev = pinchRef.current;

      if (prev && prev.dist > 8) {
        const ratio = dist / prev.dist;
        const t = targetCamRef.current;
        const nextZoom = Math.max(0.5, Math.min(1.85, Number((t.zoom * ratio).toFixed(3))));
        const mdx = midX - prev.midX;
        const mdy = midY - prev.midY;
        const clamped = clampCamPan(t.x + mdx, t.y + mdy, nextZoom);
        targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
      }
      dragRef.current.moved = true;
      pinchRef.current = { dist, midX, midY };
      return;
    }

    if (!dragRef.current.active) return;
    const totalDx = e.clientX - dragRef.current.startX;
    const totalDy = e.clientY - dragRef.current.startY;
    if (Math.hypot(totalDx, totalDy) > 5) {
      dragRef.current.moved = true;
    }
    const stepDx = e.clientX - dragRef.current.lastX;
    const stepDy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    const t = targetCamRef.current;
    const clamped = clampCamPan(t.x + stepDx, t.y + stepDy, t.zoom);
    targetCamRef.current = { ...t, x: clamped.x, y: clamped.y };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      pinchRef.current = null;
      dragRef.current = {
        active: true,
        startX: remaining.x,
        startY: remaining.y,
        lastX: remaining.x,
        lastY: remaining.y,
        moved: true,
      };
    } else if (pointersRef.current.size === 0) {
      pinchRef.current = null;
      dragRef.current.active = false;
    }
  };

  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved || !livingHitTestRef.current) return;
    const stagePt = resolveStagePoint(e.clientX, e.clientY);
    if (!stagePt) return;
    const hit = livingHitTestRef.current(stagePt.x, stagePt.y);
    if (hit?.targetPlotId) {
      onSelectPlot(hit.targetPlotId);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const t = targetCamRef.current;
    if (t.zoom >= 1.15) {
      flyToUV(0.5, 0.5, getDefaultZoom());
      return;
    }
    stepZoomAnchored(0.32, e.clientX, e.clientY);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.11 : -0.11;
    stepZoomAnchored(delta, e.clientX, e.clientY);
  };

  const hoveredInfo = useMemo(() => {
    if (hoveredPlotId) {
      const plot = CITY_PLOTS.find((p) => p.id === hoveredPlotId);
      if (!plot) return null;
      const b = buildingByPlot.get(hoveredPlotId);
      if (!b || b.status === 'EMPTY') {
        return {
          title: plot.districtName,
          subtitle: pendingBuildType
            ? `اضغط لبناء ${BUILDINGS_META[pendingBuildType].name}`
            : plot.suggestedType === 'seaport'
              ? 'الرصيف التجاري البحري · اضغط لبناء الميناء وتشغيل سفن الشحن'
              : plot.suggestedType === 'offshore_rig'
                ? 'حقل النفط والغاز البحري · اضغط لتشييد منصة الاستكشاف'
                : plot.suggestedType
                  ? `موقع مخصص: ${BUILDINGS_META[plot.suggestedType].name}`
                  : plot.fixedType === 'fortifications'
                    ? 'موقع التحصينات الدفاعية'
                    : 'أرض متاحة للبناء',
        };
      }
      const meta = BUILDINGS_META[b.type];
      const rate =
        b.level > 0 && (b.type === 'farm' || b.type === 'sawmill' || b.type === 'iron_mine')
          ? ` · +${PRODUCTION_RATES_PER_HOUR[b.level]}/س`
          : '';
      return {
        title: meta.name,
        subtitle:
          b.status === 'CONSTRUCTING'
            ? 'قيد الإنشاء'
            : b.status === 'UPGRADING'
              ? `قيد التطوير إلى ${b.targetLevel}`
              : `المستوى ${b.level}${rate}`,
      };
    }

    if (hoveredLivingEntity) {
      return {
        title: hoveredLivingEntity.title,
        subtitle: hoveredLivingEntity.subtitle,
      };
    }

    if (hoveredWaterEntity) {
      return {
        title: hoveredWaterEntity.title,
        subtitle: hoveredWaterEntity.subtitle,
      };
    }

    return null;
  }, [hoveredPlotId, hoveredLivingEntity, hoveredWaterEntity, buildingByPlot, pendingBuildType]);

  const seaportBuilding = buildingByPlot.get('p-seaport');
  const offshoreBuilding = buildingByPlot.get('p-offshore');
  const seaportBuilt = Boolean(
    seaportBuilding &&
      seaportBuilding.status !== 'EMPTY' &&
      seaportBuilding.status !== 'CONSTRUCTING'
  );
  const offshoreBuilt = Boolean(
    offshoreBuilding &&
      offshoreBuilding.status !== 'EMPTY' &&
      offshoreBuilding.status !== 'CONSTRUCTING'
  );

  const spriteLightingFilter =
    livePhase === 'night'
      ? 'brightness(0.84) contrast(1.08) saturate(1.06) drop-shadow(0 10px 12px rgba(2,6,23,0.72))'
      : livePhase === 'dusk'
        ? 'brightness(0.95) sepia(0.08) saturate(1.12) drop-shadow(0 8px 12px rgba(15,23,42,0.56))'
        : 'brightness(1.01) contrast(1.04) saturate(1.06) drop-shadow(0 6px 10px rgba(15,23,42,0.42))';

  const cycleAtmosphere = () => {
    const order: AtmosphereMode[] = ['auto', 'day', 'dusk', 'night'];
    const idx = order.indexOf(atmosphereMode);
    setAtmosphereMode(order[(idx + 1) % order.length]);
  };

  const activeAtmoMeta = {
    auto: { label: 'تلقائي', Icon: Sparkles },
    day: { label: 'نهار', Icon: Sun },
    dusk: { label: 'غسق', Icon: Sunrise },
    night: { label: 'ليل', Icon: Moon },
  }[atmosphereMode];

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={(e) => {
        handlePointerUp(e);
        if (lastLivingHoverIdRef.current !== null) {
          lastLivingHoverIdRef.current = null;
          setHoveredLivingEntity(null);
        }
      }}
      onClick={handleViewportClick}
      onDoubleClick={handleDoubleClick}
      onWheel={handleWheel}
      className={`relative w-full h-full min-h-0 overflow-hidden select-none touch-none active:cursor-grabbing ${
        hoveredWaterEntity || hoveredLivingEntity ? 'cursor-pointer' : 'cursor-grab'
      }`}
      style={{
        // Seamless static atmospheric fog surround around the city horizon
        background:
          livePhase === 'night'
            ? 'radial-gradient(circle at 50% 50%, #0E1F33 0%, #0A1727 55%, #07101C 100%)'
            : livePhase === 'dusk'
              ? 'radial-gradient(circle at 50% 50%, #3A4B54 0%, #24333C 55%, #162229 100%)'
              : 'radial-gradient(circle at 50% 50%, #8CAAB0 0%, #5F8088 52%, #3D5962 100%)',
      }}
    >
      {/* Static Peripheral Horizon Mist Veil over Viewport Edges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            livePhase === 'night'
              ? 'radial-gradient(ellipse 88% 86% at 50% 50%, transparent 66%, rgba(8, 17, 29, 0.38) 86%, rgba(7, 15, 26, 0.78) 100%)'
              : livePhase === 'dusk'
                ? 'radial-gradient(ellipse 88% 86% at 50% 50%, transparent 66%, rgba(36, 51, 60, 0.34) 86%, rgba(22, 34, 41, 0.72) 100%)'
                : 'radial-gradient(ellipse 88% 86% at 50% 50%, transparent 66%, rgba(140, 170, 176, 0.32) 86%, rgba(84, 118, 126, 0.68) 100%)',
        }}
      />
      {/* Pending Build Banner */}
      {pendingBuildType && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-md flex items-center justify-between gap-2.5 px-3.5 py-2 eci-surface-elevated border border-sky-400/70 rounded-md">
          <span className="text-xs font-semibold text-sky-200 leading-snug">
            اختر قطعة أرض فارغة لبناء: {BUILDINGS_META[pendingBuildType].name}
          </span>
          <CommandButton
            variant="danger"
            size="xs"
            onClick={onCancelPendingBuild}
          >
            إلغاء
          </CommandButton>
        </div>
      )}

      {/* Coordinates Badge */}
      <div className="hidden md:flex absolute top-3 left-3 z-20 pointer-events-none items-center gap-2 px-3 py-1.5 rounded bg-[#060D1A]/92 eci-hairline border text-xs text-slate-200">
        <Compass className="w-3.5 h-3.5 text-amber-400" />
        <span>
          {state.cityName} · <span className="font-num text-amber-300">({state.cityCoords.x} | {state.cityCoords.y})</span>
        </span>
      </div>

      {/* Hover Tooltip */}
      {hoveredInfo && (
        <div className="hidden sm:block absolute top-3 right-3 z-30 pointer-events-none px-3 py-1.5 rounded eci-surface-elevated border border-amber-500/45 max-w-xs">
          <div className="text-xs font-bold text-amber-300">{hoveredInfo.title}</div>
          <div className="text-[11px] text-slate-300">{hoveredInfo.subtitle}</div>
        </div>
      )}

      {/* Unified Compact Single-Row Camera & Atmosphere Dock (Bottom-Left) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-20 flex items-center gap-1 p-1 rounded bg-[#060D1A]/94 eci-hairline border max-w-[calc(100vw-1.5rem)] overflow-x-auto no-scrollbar"
      >
        <button
          type="button"
          title="تكبير"
          aria-label="تكبير"
          onClick={() => stepZoomAnchored(0.14)}
          className="min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded hover:bg-[#0F1D35] text-slate-200 hover:text-amber-300 shrink-0"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="تصغير"
          aria-label="تصغير"
          onClick={() => stepZoomAnchored(-0.14)}
          className="min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded hover:bg-[#0F1D35] text-slate-200 hover:text-amber-300 shrink-0"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <span className="eci-divider-v h-4 shrink-0" />

        <button
          type="button"
          title="نظرة شاملة على المدينة"
          onClick={() => flyToUV(0.5, 0.5, getDefaultZoom())}
          className="min-h-[34px] sm:min-h-[36px] flex items-center gap-1 px-2 py-1 rounded hover:bg-[#0F1D35] text-xs font-semibold text-slate-200 hover:text-amber-300 whitespace-nowrap shrink-0"
        >
          <Maximize2 className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">المدينة</span>
        </button>
        <button
          type="button"
          title="الانتقال إلى مبنى القيادة الرئيسي"
          onClick={() => {
            flyToUV(0.515, 0.451, 1.18);
            onSelectPlot('p-hq');
          }}
          className="min-h-[34px] sm:min-h-[36px] flex items-center gap-1 px-2 py-1 rounded hover:bg-[#0F1D35] text-xs font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
        >
          <Building2 className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span className="hidden md:inline">القيادة</span>
        </button>
        <button
          type="button"
          title="الانتقال إلى الساحل والرصيف التجاري ومنطقة النفط"
          onClick={() => {
            const isCompact =
              typeof window !== 'undefined' &&
              (window.innerWidth < 640 || window.innerHeight < 500);
            flyToUV(0.79, 0.2, isCompact ? 0.78 : 1.08);
            onSelectPlot('p-seaport');
          }}
          className="min-h-[34px] sm:min-h-[36px] flex items-center gap-1 px-2 py-1 rounded bg-[#0F1D35] hover:bg-[#152542] border border-sky-500/35 text-xs font-semibold text-sky-200 whitespace-nowrap shrink-0"
        >
          <Anchor className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="hidden sm:inline">الساحل</span>
        </button>

        <span className="eci-divider-v h-4 shrink-0" />

        {/* Compact Cycle Toggle on Mobile, Full Segmented Control on lg+ */}
        <button
          type="button"
          onClick={cycleAtmosphere}
          title={`تبديل الإضاءة (الحالي: ${activeAtmoMeta.label})`}
          className="lg:hidden min-h-[34px] flex items-center gap-1 px-2 py-1 rounded bg-amber-500/12 border border-amber-500/40 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0"
        >
          <activeAtmoMeta.Icon className="w-3.5 h-3.5 shrink-0" />
          <span>{activeAtmoMeta.label}</span>
        </button>

        <div
          role="group"
          aria-label="إضاءة المدينة"
          className="hidden lg:flex items-center gap-0.5 shrink-0"
        >
          {(
            [
              { id: 'auto', label: 'تلقائي', Icon: Sparkles },
              { id: 'day', label: 'نهار', Icon: Sun },
              { id: 'dusk', label: 'غسق', Icon: Sunrise },
              { id: 'night', label: 'ليل', Icon: Moon },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = atmosphereMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setAtmosphereMode(id)}
                className={`min-h-[34px] flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1D4ED8]/25 text-amber-300 border border-amber-400/50'
                    : 'text-slate-300 hover:bg-[#0F1D35] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Explicit LTR 1920x1080 Stage so every UV coordinate anchors strictly from physical top-left */}
      <div
        ref={stageRef}
        dir="ltr"
        className="absolute left-1/2 top-1/2 will-change-transform"
        style={{
          width: `${STAGE_W}px`,
          height: `${STAGE_H}px`,
          marginLeft: `${-STAGE_W / 2}px`,
          marginTop: `${-STAGE_H / 2}px`,
          transformOrigin: 'center center',
        }}
      >
        {/* 1. Photorealistic 2.5D Isometric City Terrain & Asphalt Street Map with soft fog-feathered outer edges */}
        <img
          src={cityUrbanBaseSrc}
          alt="خريطة المدينة الواقعية"
          draggable={false}
          referrerPolicy="no-referrer"
          className="pointer-events-none block w-full h-full object-fill"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 90% 88% at 50% 50%, #000 64%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.18) 95%, transparent 100%)',
            maskImage:
              'radial-gradient(ellipse 90% 88% at 50% 50%, #000 64%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.18) 95%, transparent 100%)',
          }}
        />

        {/* 1b. Dynamic Animated Coastal & River Water + Commercial Pier + Offshore Zone + Ships */}
        <CoastalWaterLayer
          maritime={state.maritime}
          seaportBuilt={seaportBuilt}
          seaportLevel={seaportBuilding?.level ?? 0}
          offshoreBuilt={offshoreBuilt}
          offshoreLevel={offshoreBuilding?.level ?? 0}
          selectedPlotId={selectedPlotId}
          hoveredPlotId={hoveredPlotId}
          onHoverWaterEntity={setHoveredWaterEntity}
          onSelectPlot={onSelectPlot}
          canClick={() => !dragRef.current.moved}
        />

        {/* 1c. Living Strategic World: Perimeter Mist, Crosswalks, Day/Dusk/Night Lighting & Sidewalk Pedestrians */}
        <CityLivingWorldLayer
          buildings={state.buildings}
          blockUVs={CITY_BLOCK_UV}
          atmosphereMode={atmosphereMode}
          hoveredAgentId={hoveredLivingEntity?.id ?? null}
          hitTestRef={livingHitTestRef}
          onAtmospherePhaseChange={setLivePhase}
        />

        {/* Static Atmospheric Horizon Fog Borders around the 4 City Edges (no sharp or moving frame) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              livePhase === 'night'
                ? [
                    'radial-gradient(ellipse 82% 80% at 50% 50%, transparent 56%, rgba(12, 24, 41, 0.55) 78%, rgba(8, 17, 29, 0.96) 95%, #07101C 100%)',
                    'linear-gradient(to bottom, #07101C 0%, rgba(10, 23, 39, 0.75) 6%, transparent 15%, transparent 85%, rgba(10, 23, 39, 0.78) 94%, #07101C 100%)',
                    'linear-gradient(to right, #07101C 0%, rgba(10, 23, 39, 0.75) 5%, transparent 13%, transparent 87%, rgba(10, 23, 39, 0.75) 95%, #07101C 100%)',
                  ].join(', ')
                : livePhase === 'dusk'
                  ? [
                      'radial-gradient(ellipse 82% 80% at 50% 50%, transparent 56%, rgba(46, 63, 72, 0.48) 78%, rgba(28, 42, 50, 0.92) 95%, #1D2C35 100%)',
                      'linear-gradient(to bottom, #1D2C35 0%, rgba(44, 60, 68, 0.68) 6%, transparent 15%, transparent 85%, rgba(44, 60, 68, 0.72) 94%, #1D2C35 100%)',
                      'linear-gradient(to right, #1D2C35 0%, rgba(44, 60, 68, 0.68) 5%, transparent 13%, transparent 87%, rgba(44, 60, 68, 0.68) 95%, #1D2C35 100%)',
                    ].join(', ')
                  : [
                      'radial-gradient(ellipse 82% 80% at 50% 50%, transparent 56%, rgba(154, 182, 188, 0.46) 78%, rgba(106, 140, 148, 0.9) 95%, #5F8088 100%)',
                      'linear-gradient(to bottom, #6F9199 0%, rgba(140, 170, 176, 0.68) 6%, transparent 15%, transparent 85%, rgba(132, 162, 168, 0.72) 94%, #5F8088 100%)',
                      'linear-gradient(to right, #6F9199 0%, rgba(140, 170, 176, 0.68) 5%, transparent 13%, transparent 87%, rgba(132, 162, 168, 0.68) 95%, #5F8088 100%)',
                    ].join(', '),
          }}
        />

        {/* Live Sea Fleet Marker over the ocean */}
        <div
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            if (!dragRef.current.moved) {
              onSelectPlot(
                state.maritime.discoveredOilWells > 0 || offshoreBuilt
                  ? 'p-offshore'
                  : 'p-seaport'
              );
            }
          }}
          className="absolute cursor-pointer px-2.5 py-1 rounded-md bg-[#090F1E]/92 hover:bg-[#0F172A] border border-sky-400/65 text-[11px] text-sky-100 flex items-center gap-2 shadow-lg transition-colors"
          style={{ left: '84%', top: '4.8%', transform: 'translate(-50%, -50%)' }}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 coastal-beacon-pulse" />
          <Ship className="w-3.5 h-3.5 text-sky-300" />
          <span>
            أسطول البحر:{' '}
            <span className="font-num font-bold text-amber-300">
              {state.maritime.cargoShips + state.maritime.surveyVessels}
            </span>
            {(state.maritime.discoveredOilWells > 0 ||
              state.maritime.discoveredGasFields > 0) && (
              <>
                {' '}
                · نفط:{' '}
                <span className="font-num font-bold text-emerald-300">
                  {state.maritime.discoveredOilWells}
                </span>
                {' '}
                · غاز:{' '}
                <span className="font-num font-bold text-sky-300">
                  {state.maritime.discoveredGasFields}
                </span>
              </>
            )}
          </span>
        </div>

        {/* 2. Depth-Sorted 2.5D Isometric Architectural Foundation Plinths + Stylized Buildings */}
        {sortedPlots.map(({ plot, uv }) => {
          const building = buildingByPlot.get(plot.id);
          const isSelected = selectedPlotId === plot.id;
          const isHovered = hoveredPlotId === plot.id;
          const queueJob = building ? queueByBuildingId.get(building.id) : undefined;
          const spriteUrl = building ? sprites[building.type] : undefined;

          let progressPct = 0;
          let remainingText: string | undefined;
          if (queueJob) {
            const total = Math.max(1, queueJob.endsAt - queueJob.startedAt);
            const elapsed = Math.max(0, now - queueJob.startedAt);
            progressPct = Math.min(100, (elapsed / total) * 100);
            remainingText = formatDuration((queueJob.endsAt - now) / 1000);
          }

          const isBusy =
            building?.status === 'CONSTRUCTING' ||
            building?.status === 'UPGRADING';
          const isEmpty = !building || building.status === 'EMPTY';
          const isPendingHighlight = Boolean(
            pendingBuildType && !plot.fixedType && isEmpty
          );
          const isHq = building?.type === 'hq';

          // Proportioned cleanly to sit solidly INSIDE the 2.5D isometric foundation plinth
          const spriteSize =
            building?.type === 'seaport' || building?.type === 'offshore_rig'
              ? 176
              : isHq
                ? 166
                : building?.type === 'hospital' || building?.type === 'research_center'
                  ? 156
                  : 148;

          return (
            <div
              key={plot.id}
              onClick={(e) => {
                e.stopPropagation();
                if (!dragRef.current.moved) onSelectPlot(plot.id);
              }}
              onMouseEnter={() => setHoveredPlotId(plot.id)}
              onMouseLeave={() =>
                setHoveredPlotId((prev) => (prev === plot.id ? null : prev))
              }
              className="absolute cursor-pointer"
              style={{
                left: `${uv.u * 100}%`,
                top: `${uv.v * 100}%`,
                width: plot.isCoastal ? '138px' : '152px',
                height: plot.isCoastal ? '74px' : '84px',
                transform: 'translate(-50%, -50%)',
              }}
            >
              {/* True 2.5D Isometric Architectural Foundation Plinth (for land blocks) */}
              {!plot.isCoastal && (
                <svg
                  width="162"
                  height="94"
                  viewBox="-81 -46 162 94"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
                >
                  {isEmpty ? (
                    /* Recessed Surveyed Engineering Pad on Empty Plot */
                    <g>
                      <polygon
                        points="0,-36 70,0 0,36 -70,0"
                        fill={
                          isPendingHighlight
                            ? 'rgba(14, 116, 144, 0.34)'
                            : isSelected
                              ? 'rgba(180, 83, 9, 0.28)'
                              : 'rgba(15, 23, 42, 0.38)'
                        }
                        stroke={
                          isPendingHighlight
                            ? '#38BDF8'
                            : isSelected
                              ? '#F59E0B'
                              : isHovered
                                ? '#FDE68A'
                                : 'rgba(148, 163, 184, 0.45)'
                        }
                        strokeWidth={isPendingHighlight || isSelected ? '2' : '1.3'}
                        strokeDasharray={isPendingHighlight ? 'none' : '6 4'}
                      />
                      <polygon
                        points="0,-29 56,0 0,29 -56,0"
                        fill="none"
                        stroke="rgba(226, 232, 240, 0.16)"
                        strokeWidth="1"
                      />
                    </g>
                  ) : (
                    /* 2.5D Extruded Stepped Concrete & Slate Foundation Plinth under Built Structure */
                    <g>
                      {/* Soft ambient occlusion ground drop */}
                      <ellipse cx="0" cy="7" rx="72" ry="37" fill="rgba(2, 6, 23, 0.46)" />
                      {/* Left concrete bevel wall */}
                      <polygon points="-72,0 0,37 0,44 -72,7" fill="#1E293B" />
                      {/* Right concrete bevel wall */}
                      <polygon points="0,37 72,0 72,7 0,44" fill="#0F172A" />
                      {/* Top stone courtyard surface */}
                      <polygon
                        points="0,-37 72,0 0,37 -72,0"
                        fill={isHq ? '#475569' : '#334155'}
                        stroke={
                          isSelected
                            ? '#F59E0B'
                            : isHovered
                              ? '#FDE68A'
                              : isHq
                                ? '#D97706'
                                : '#64748B'
                        }
                        strokeWidth={isSelected || isHovered ? '2.2' : '1.4'}
                      />
                      {/* Inner bevel trim */}
                      <polygon
                        points="0,-31 60,0 0,31 -60,0"
                        fill="rgba(15, 23, 42, 0.35)"
                        stroke={isHq ? 'rgba(251, 191, 36, 0.48)' : 'rgba(203, 213, 225, 0.25)'}
                        strokeWidth="1"
                      />
                      {/* Four architectural corner plaza bollards (glow warmly in Dusk/Night) */}
                      {[
                        [0, -33],
                        [65, 0],
                        [0, 33],
                        [-65, 0],
                      ].map(([bx, by], idx) => (
                        <circle
                          key={idx}
                          cx={bx}
                          cy={by}
                          r={isHq ? '2.4' : '1.9'}
                          fill={
                            livePhase === 'day'
                              ? '#CBD5E1'
                              : isHq
                                ? '#FBBF24'
                                : '#FDE68A'
                          }
                        />
                      ))}
                    </g>
                  )}
                </svg>
              )}

              {/* Coastal Plot Highlight */}
              {plot.isCoastal && (isSelected || isHovered || isPendingHighlight) && (
                <svg
                  width="160"
                  height="88"
                  viewBox="-80 -44 160 88"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
                >
                  <polygon
                    points="0,-39 76,0 0,39 -76,0"
                    fill={
                      isSelected
                        ? 'rgba(245, 158, 11, 0.22)'
                        : isPendingHighlight
                          ? 'rgba(56, 189, 248, 0.24)'
                          : 'rgba(255, 255, 255, 0.14)'
                    }
                    stroke={
                      isSelected
                        ? '#F59E0B'
                        : isPendingHighlight
                          ? '#38BDF8'
                          : '#FDE68A'
                    }
                    strokeWidth="2.4"
                  />
                </svg>
              )}

              {/* Empty Plot Marker */}
              {isEmpty && (
                <div
                  dir="rtl"
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  {plot.suggestedType === 'seaport' ? (
                    <div className="px-2.5 py-1 rounded-md bg-[#090F1E]/92 border border-sky-400/85 text-sky-100 flex items-center gap-1.5 shadow-lg whitespace-nowrap">
                      <Anchor className="w-3.5 h-3.5 text-sky-300" />
                      <span className="text-[11px] font-bold">الرصيف التجاري والميناء</span>
                    </div>
                  ) : plot.suggestedType === 'offshore_rig' ? (
                    <div className="px-2.5 py-1 rounded-md bg-[#090F1E]/92 border border-amber-400/85 text-amber-100 flex items-center gap-1.5 shadow-lg whitespace-nowrap">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-[11px] font-bold">منطقة استكشاف النفط والغاز</span>
                    </div>
                  ) : plot.suggestedType === 'hospital' ? (
                    <div className="px-2 py-1 rounded-md bg-[#090F1E]/92 border border-sky-400/75 text-sky-200 flex items-center gap-1 shadow-lg whitespace-nowrap">
                      <HeartPulse className="w-3 h-3 text-rose-400" />
                      <span className="text-[10px] font-bold">موقع المستشفى</span>
                    </div>
                  ) : plot.suggestedType === 'alliance_center' ? (
                    <div className="px-2 py-1 rounded-md bg-[#090F1E]/92 border border-amber-400/80 text-amber-200 flex items-center gap-1 shadow-lg whitespace-nowrap">
                      <Landmark className="w-3 h-3 text-amber-400" />
                      <span className="text-[10px] font-bold">مركز التحالف</span>
                    </div>
                  ) : plot.fixedType === 'fortifications' ? (
                    <div className="px-2 py-1 rounded-md bg-[#090F1E]/92 border border-blue-400/75 text-blue-200 flex items-center gap-1 shadow-lg whitespace-nowrap">
                      <Shield className="w-3 h-3 text-blue-400" />
                      <span className="text-[10px] font-bold">بوابة التحصينات</span>
                    </div>
                  ) : (
                    <div
                      className={`w-7 h-7 rounded-md flex items-center justify-center border text-sm font-bold shadow-md transition-transform ${
                        isPendingHighlight
                          ? 'bg-sky-950/95 border-sky-400 text-sky-200 scale-110'
                          : 'bg-[#090F1E]/88 border-amber-400/70 text-amber-300'
                      }`}
                    >
                      +
                    </div>
                  )}
                </div>
              )}

              {/* Animated Initial Construction Site Crane */}
              {building && building.status === 'CONSTRUCTING' && (
                <svg
                  width="120"
                  height="100"
                  viewBox="-60 -70 120 100"
                  className="pointer-events-none overflow-visible absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                >
                  <polygon points="0,-24 48,0 0,24 -48,0" fill="#64748B" stroke="#CBD5E1" strokeWidth="1" />
                  <polygon points="-48,0 0,24 0,30 -48,6" fill="#475569" />
                  <polygon points="0,24 48,0 48,6 0,30" fill="#334155" />
                  <line x1="16" y1="2" x2="16" y2="-56" stroke="#F59E0B" strokeWidth="3.5" />
                  <g className="city-crane-sway">
                    <line x1="-28" y1="-48" x2="32" y2="-56" stroke="#FBBF24" strokeWidth="3" />
                    <line x1="-20" y1="-49" x2="-20" y2="-22" stroke="#E2E8F0" strokeWidth="1.4" />
                    <rect x="-25" y="-22" width="10" height="7" fill="#1D4ED8" rx="1" />
                  </g>
                </svg>
              )}

              {/* Stylized 3D Semi-Realistic Building Grounded onto its Isometric Plinth */}
              {building &&
                building.status !== 'EMPTY' &&
                building.status !== 'CONSTRUCTING' && (
                  <>
                    {spriteUrl ? (
                      <img
                        src={spriteUrl}
                        alt={BUILDINGS_META[building.type].name}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="pointer-events-none max-w-none absolute left-1/2 transition-[filter] duration-700"
                        style={{
                          width: `${spriteSize}px`,
                          height: `${spriteSize}px`,
                          bottom: plot.isCoastal ? '6px' : '11px',
                          transform: 'translateX(-50%)',
                          objectFit: 'contain',
                          objectPosition: 'bottom center',
                          filter: spriteLightingFilter,
                        }}
                      />
                    ) : (
                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-lg bg-blue-700/80 border border-amber-400" />
                    )}

                    {/* Active HQ Tactical Radar Sweep & Helipad Beacon */}
                    {isHq && (
                      <div className="pointer-events-none absolute left-1/2 -top-[88px] -translate-x-1/2 w-10 h-10 flex items-center justify-center">
                        <div className="w-7 h-7 rounded-full border border-sky-300/35 city-radar-sweep relative">
                          <span className="absolute left-1/2 top-0 w-1 h-1 -translate-x-1/2 rounded-full bg-amber-300 shadow-[0_0_8px_#FBBF24]" />
                        </div>
                      </div>
                    )}

                    {/* Active Research Dome Energy Pulse */}
                    {building.type === 'research_center' && (
                      <div className="pointer-events-none absolute left-1/2 -top-[54px] -translate-x-1/2 w-12 h-6 rounded-full bg-sky-300/20 blur-[5px] coastal-beacon-pulse" />
                    )}

                    {/* Active Upgrade Crane Overlay */}
                    {building.status === 'UPGRADING' && (
                      <svg
                        width="70"
                        height="80"
                        viewBox="-35 -75 70 80"
                        className="pointer-events-none overflow-visible absolute left-1/2 top-0 translate-x-2"
                      >
                        <line x1="0" y1="0" x2="0" y2="-66" stroke="#F59E0B" strokeWidth="3" />
                        <g style={{ transformOrigin: '0px -60px' }} className="city-crane-sway">
                          <line x1="-32" y1="-58" x2="18" y2="-65" stroke="#FBBF24" strokeWidth="2.6" />
                          <line x1="-22" y1="-60" x2="-22" y2="-35" stroke="#E2E8F0" strokeWidth="1.2" />
                        </g>
                      </svg>
                    )}
                  </>
                )}

              {/* Warehouse Unprotected Excess Indicator */}
              {hasExposedExcess &&
                building?.status === 'COMPLETED' &&
                (building.type === 'farm' ||
                  building.type === 'sawmill' ||
                  building.type === 'iron_mine') && (
                  <div
                    dir="rtl"
                    className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-12 px-2 py-0.5 rounded bg-orange-950/95 border border-amber-500 text-[10px] font-bold text-amber-200 whitespace-nowrap shadow"
                  >
                    فائض غير محمي
                  </div>
                )}

              {/* Active Construction / Upgrade Timer */}
              {isBusy && remainingText && (
                <div
                  dir="rtl"
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-10 w-[76px] px-1.5 py-0.5 rounded bg-slate-950/95 border border-amber-500 text-center shadow"
                >
                  <div className="text-[10px] font-num font-bold text-amber-200">
                    {remainingText}
                  </div>
                  <div className="w-full h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.max(6, progressPct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Architectural Level Plaque anchored neatly to front corner of plinth */}
              {building && building.level > 0 && (
                <div
                  dir="rtl"
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[-11px] px-2 py-0.5 rounded-sm text-[10px] font-bold whitespace-nowrap shadow-md border flex items-center gap-1 ${
                    isSelected
                      ? 'bg-amber-700/95 border-amber-200 text-white'
                      : 'bg-[#090F1E]/92 border-amber-500/45 text-slate-100'
                  }`}
                >
                  <span>{BUILDINGS_META[building.type].name.split(' ')[0]}</span>
                  <span className="font-num text-amber-300">{building.level}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
