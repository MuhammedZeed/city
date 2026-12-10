import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Binoculars,
  ChevronDown,
  ChevronUp,
  Compass,
  Maximize2,
  MapPin,
  PackageOpen,
  Shield,
  Sparkles,
  Swords,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BuildingType,
  GameState,
  TERRAIN_LABELS,
  TerrainType,
  UNITS_META,
  WORLD_MAX_X,
  WORLD_MAX_Y,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  WorldTile,
  createWildernessTileAt,
  formatDuration,
  formatNumber,
  getDeterministicTerrainAt,
  getMainBuildingLevel,
  getReconRevealPct,
  isShieldActive,
  resolveApiBaseUrl,
  resolveGameGraphicUrl,
} from '@enginora/shared';
import {
  WorldPropKey,
  useSeamlessUprightTerrain,
  useTransparentBuildingSprites,
  useWorldMapProps,
} from '../utils/spriteProcessor';

interface WorldMapViewProps {
  state: GameState;
  now: number;
  onDispatchRecon: (tileId: string, scoutCount: number) => void;
  onDispatchAttack?: (
    tileId: string,
    units: { infantry: number; tank: number; aircraft: number }
  ) => void;
}

const WORLD_TERRAIN_BG = '/src/assets/images/world_map_iso_terrain_1795466063027.jpg';

const CENTER_X = 412;
const CENTER_Y = 288;
const SECTOR_W = 118;
const SECTOR_H = 74;

const VIEWBOX_W = 1040;
const VIEWBOX_H = 580;

function sectorToPos(x: number, y: number): { x: number; y: number } {
  const staggerX = ((y - CENTER_Y) % 2 === 0 ? 0 : 12) + (((x * 13 + y * 7) % 5) - 2) * 3;
  const staggerY = (((x * 11 + y * 17) % 5) - 2) * 2;
  return {
    x: (x - CENTER_X) * SECTOR_W + staggerX,
    y: (y - CENTER_Y) * SECTOR_H + staggerY,
  };
}

function siteSpriteType(cat?: WorldTile['siteCategory']): BuildingType {
  switch (cat) {
    case 'مورد استراتيجي':
      return 'sawmill';
    case 'موقع مراقبة':
      return 'research_center';
    case 'موقع تجاري':
      return 'warehouse';
    case 'موقع عسكري':
      return 'barracks';
    default:
      return 'iron_mine';
  }
}

function renderRealisticBiomeProp(
  terrain: TerrainType,
  hash: number,
  worldProps: Partial<Record<WorldPropKey, string>>
) {
  const variant = Math.abs(hash) % 100;
  if (variant >= 32) return null;

  const dx = ((hash >> 3) % 15) - 7;
  const dy = ((hash >> 7) % 9) - 4;
  const scale = 0.85 + ((hash >> 11) % 3) * 0.11;

  let propKey: WorldPropKey = 'plains_grove';
  let baseSize = 72;
  if (terrain === 'forest') {
    propKey = variant % 3 === 0 ? 'plains_grove' : 'pine_cluster';
    baseSize = 78;
  } else if (terrain === 'mountains') {
    propKey = 'mountain_crag';
    baseSize = 76;
  } else if (terrain === 'desert') {
    propKey = 'desert_oasis';
    baseSize = 82;
  } else if (terrain === 'coast') {
    propKey = 'coastal_rocks';
    baseSize = 72;
  } else {
    propKey = variant % 4 === 0 ? 'pine_cluster' : 'plains_grove';
    baseSize = 68;
  }

  const spriteSrc = worldProps[propKey];
  if (!spriteSrc) return null;

  const w = Math.round(baseSize * scale);
  const h = Math.round(baseSize * scale);

  return (
    <g transform={`translate(${dx}, ${dy})`} pointerEvents="none">
      <ellipse cx="2" cy="8" rx={w * 0.34} ry={h * 0.14} fill="url(#softContactShadow)" />
      <image
        href={spriteSrc}
        x={-w / 2}
        y={-h + 18}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMax meet"
      />
    </g>
  );
}

export const WorldMapView: React.FC<WorldMapViewProps> = ({
  state,
  now,
  onDispatchRecon,
  onDispatchAttack,
}) => {
  const sprites = useTransparentBuildingSprites(state.adminConfig);
  const worldProps = useWorldMapProps();
  const worldTerrainBgSrc = resolveGameGraphicUrl(
    'world_map_terrain',
    WORLD_TERRAIN_BG,
    state.adminConfig,
    resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)
  );
  const seamlessTerrainSrc = useSeamlessUprightTerrain(worldTerrainBgSrc);

  const initialTile =
    state.worldMap.find((t) => t.kind === 'strategic_site') ??
    state.worldMap.find((t) => t.kind === 'npc_city') ??
    state.worldMap[0];

  const [selectedTileId, setSelectedTileId] = useState<string>(
    initialTile?.id ?? `tile-${state.cityCoords.x}-${state.cityCoords.y}`
  );
  const [selectedWildernessFallback, setSelectedWildernessFallback] =
    useState<WorldTile | null>(null);
  const [hoveredTileId, setHoveredTileId] = useState<string | null>(null);
  const [scoutCount, setScoutCount] = useState(1);
  const [attackCounts, setAttackCounts] = useState({
    infantry: 0,
    tank: 0,
    aircraft: 0,
  });
  const [jumpX, setJumpX] = useState<string>(String(state.cityCoords.x));
  const [jumpY, setJumpY] = useState<string>(String(state.cityCoords.y));
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const playerOrigin = useMemo(
    () => sectorToPos(state.cityCoords.x, state.cityCoords.y),
    [state.cityCoords.x, state.cityCoords.y]
  );

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const cameraGroupRef = useRef<SVGGElement | null>(null);
  const initialCam = { x: -playerOrigin.x, y: -playerOrigin.y, zoom: 1.0 };
  const targetCamRef = useRef({ ...initialCam });
  const currentCamRef = useRef({ ...initialCam });
  const lastCullCamRef = useRef({ ...initialCam });
  const [cullCam, setCullCam] = useState({ ...initialCam });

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

  React.useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let prevMs = performance.now();

    const applyTransform = (cam: { x: number; y: number; zoom: number }) => {
      const g = cameraGroupRef.current;
      if (!g) return;
      g.setAttribute(
        'transform',
        `translate(${cam.x.toFixed(2)}, ${cam.y.toFixed(2)}) scale(${cam.zoom.toFixed(4)})`
      );
      const last = lastCullCamRef.current;
      if (
        Math.hypot(cam.x - last.x, cam.y - last.y) > 75 ||
        Math.abs(cam.zoom - last.zoom) > 0.06
      ) {
        lastCullCamRef.current = { x: cam.x, y: cam.y, zoom: cam.zoom };
        setCullCam({ x: cam.x, y: cam.y, zoom: cam.zoom });
      }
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
        const stiffness = dragRef.current.active ? 26 : 11.5;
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

  const playerHq = getMainBuildingLevel(state);
  const reconRevealPct = getReconRevealPct(state);
  const playerHasShield = isShieldActive(state, now);

  const selectedTile: WorldTile = useMemo(() => {
    const found = state.worldMap.find((t) => t.id === selectedTileId);
    if (found) return found;
    if (selectedWildernessFallback && selectedWildernessFallback.id === selectedTileId) {
      return selectedWildernessFallback;
    }
    const match = selectedTileId.match(/^tile-(\d+)-(\d+)$/);
    if (match) {
      const x = Number(match[1]);
      const y = Number(match[2]);
      if (x >= WORLD_MIN_X && x <= WORLD_MAX_X && y >= WORLD_MIN_Y && y <= WORLD_MAX_Y) {
        return createWildernessTileAt(x, y);
      }
    }
    return state.worldMap[0] ?? createWildernessTileAt(state.cityCoords.x, state.cityCoords.y);
  }, [state.worldMap, state.cityCoords.x, state.cityCoords.y, selectedTileId, selectedWildernessFallback]);

  const realCitiesCount = useMemo(
    () =>
      state.worldMap.filter(
        (t) => t.kind === 'player_city' || (t.kind === 'npc_city' && t.isRealPlayer)
      ).length,
    [state.worldMap]
  );

  const resourceSitesCount = useMemo(
    () => state.worldMap.filter((t) => t.kind === 'strategic_site').length,
    [state.worldMap]
  );

  const occupiedCoordSet = useMemo(() => {
    const set = new Set<string>();
    for (const t of state.worldMap) {
      if (t.kind !== 'wilderness') {
        set.add(`${t.x},${t.y}`);
      }
    }
    return set;
  }, [state.worldMap]);

  const visibleBounds = useMemo(() => {
    const padX = 240;
    const padY = 200;
    const minWorldX = (-VIEWBOX_W * 0.65 - cullCam.x) / cullCam.zoom - padX;
    const maxWorldX = (VIEWBOX_W * 0.65 - cullCam.x) / cullCam.zoom + padX;
    const minWorldY = (-VIEWBOX_H * 0.72 - cullCam.y) / cullCam.zoom - padY;
    const maxWorldY = (VIEWBOX_H * 0.72 - cullCam.y) / cullCam.zoom + padY;
    return { minWorldX, maxWorldX, minWorldY, maxWorldY };
  }, [cullCam]);

  const visibleProjectedEntities = useMemo(() => {
    const { minWorldX, maxWorldX, minWorldY, maxWorldY } = visibleBounds;
    return state.worldMap
      .filter((t) => t.kind !== 'wilderness')
      .map((tile) => ({
        tile,
        pos: sectorToPos(tile.x, tile.y),
      }))
      .filter(
        ({ tile, pos }) =>
          tile.id === selectedTileId ||
          (pos.x >= minWorldX &&
            pos.x <= maxWorldX &&
            pos.y >= minWorldY &&
            pos.y <= maxWorldY)
      )
      .sort((a, b) => a.pos.y - b.pos.y);
  }, [state.worldMap, visibleBounds, selectedTileId]);

  const visibleWildernessSectors = useMemo(() => {
    if (cullCam.zoom < 0.52) return [];
    const { minWorldX, maxWorldX, minWorldY, maxWorldY } = visibleBounds;
    const gx0 = Math.max(WORLD_MIN_X, Math.floor(minWorldX / SECTOR_W + CENTER_X) - 1);
    const gx1 = Math.min(WORLD_MAX_X, Math.ceil(maxWorldX / SECTOR_W + CENTER_X) + 1);
    const gy0 = Math.max(WORLD_MIN_Y, Math.floor(minWorldY / SECTOR_H + CENTER_Y) - 1);
    const gy1 = Math.min(WORLD_MAX_Y, Math.ceil(maxWorldY / SECTOR_H + CENTER_Y) + 1);

    const sectors: Array<{ x: number; y: number; id: string; pos: { x: number; y: number } }> = [];
    for (let y = gy0; y <= gy1; y++) {
      for (let x = gx0; x <= gx1; x++) {
        if (occupiedCoordSet.has(`${x},${y}`)) continue;
        sectors.push({
          x,
          y,
          id: `tile-${x}-${y}`,
          pos: sectorToPos(x, y),
        });
      }
    }
    return sectors;
  }, [cullCam.zoom, visibleBounds, occupiedCoordSet]);

  const dist = Math.hypot(
    selectedTile.x - state.cityCoords.x,
    selectedTile.y - state.cityCoords.y
  );
  const outboundSec = Math.max(15, Math.round((dist * 160) / UNITS_META.scout.speed));
  const returnSec = Math.max(12, Math.round(outboundSec * 0.8));
  const isSelectedProtected = Boolean(
    selectedTile.protectedUntil && selectedTile.protectedUntil > now
  );

  const clampPan = (x: number, y: number, z: number) => {
    const maxX = Math.max(2400, 4800 * z);
    const maxY = Math.max(1400, 2600 * z);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const stepZoom = (delta: number) => {
    const t = targetCamRef.current;
    const nextZoom = Math.max(0.32, Math.min(1.95, Number((t.zoom + delta).toFixed(3))));
    const ratio = nextZoom / t.zoom;
    const clamped = clampPan(t.x * ratio, t.y * ratio, nextZoom);
    targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
  };

  const focusCameraOnSector = (x: number, y: number, zoom = 1.0) => {
    const clampedX = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, Math.round(x)));
    const clampedY = Math.max(WORLD_MIN_Y, Math.min(WORLD_MAX_Y, Math.round(y)));
    const pos = sectorToPos(clampedX, clampedY);
    const cam = clampPan(-pos.x * zoom, -pos.y * zoom, zoom);
    targetCamRef.current = { x: cam.x, y: cam.y, zoom };
    const existing = state.worldMap.find((t) => t.x === clampedX && t.y === clampedY);
    if (existing) {
      setSelectedTileId(existing.id);
      setSelectedWildernessFallback(null);
    } else {
      const wTile = createWildernessTileAt(clampedX, clampedY);
      setSelectedTileId(wTile.id);
      setSelectedWildernessFallback(wTile);
    }
    setJumpX(String(clampedX));
    setJumpY(String(clampedY));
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
      const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = {
        dist: d,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      dragRef.current.active = false;
      dragRef.current.moved = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const prev = pinchRef.current;

      if (prev && prev.dist > 8) {
        const ratio = d / prev.dist;
        const t = targetCamRef.current;
        const nextZoom = Math.max(0.32, Math.min(1.95, Number((t.zoom * ratio).toFixed(3))));
        const mdx = midX - prev.midX;
        const mdy = midY - prev.midY;
        const clamped = clampPan(t.x + mdx * 1.4, t.y + mdy * 1.4, nextZoom);
        targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
      }
      dragRef.current.moved = true;
      pinchRef.current = { dist: d, midX, midY };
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
    const clamped = clampPan(t.x + stepDx * 1.35, t.y + stepDy * 1.35, t.zoom);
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

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    stepZoom(e.deltaY < 0 ? 0.12 : -0.12);
  };

  const selectedInf = Math.min(attackCounts.infantry, state.units.infantry ?? 0);
  const selectedTnk = Math.min(attackCounts.tank, state.units.tank ?? 0);
  const selectedAir = Math.min(attackCounts.aircraft, state.units.aircraft ?? 0);
  const totalSelectedTroops = selectedInf + selectedTnk + selectedAir;
  const armyCarryCapacity =
    selectedInf * UNITS_META.infantry.carry +
    selectedTnk * UNITS_META.tank.carry +
    selectedAir * UNITS_META.aircraft.carry;

  const siteStock = selectedTile.mockLootStock ?? { wheat: 0, wood: 0, iron: 0 };
  const siteMaxStock = selectedTile.maxLootStock ?? siteStock;
  const totalSiteLoot = siteStock.wheat + siteStock.wood + siteStock.iron;

  return (
    <div className="flex flex-col lg:flex-row h-full overflow-hidden">
      {/* Borderless Open-World Isometric 2.5D Strategy Map */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={() => {
          const t = targetCamRef.current;
          if (t.zoom > 1.25) {
            focusCameraOnSector(state.cityCoords.x, state.cityCoords.y, 1.0);
          } else {
            stepZoom(0.32);
          }
        }}
        className="relative flex-1 min-h-0 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing bg-[#2A4C1F]"
      >
        {/* Top Right Title & Live Server Stats Overlay */}
        <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 pointer-events-none px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-[#090F1E]/88 backdrop-blur-md border border-amber-500/35 shadow-lg space-y-1">
          <div className="text-xs sm:text-sm font-bold text-amber-300">
            خريطة العالم المفتوحة
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-200">
            <span className="inline-flex items-center gap-1 font-num text-emerald-300">
              <Users className="w-3.5 h-3.5" />
              <span>المدن الحقيقية: {realCitiesCount} / 150</span>
            </span>
            <span className="text-slate-500">·</span>
            <span className="inline-flex items-center gap-1 font-num text-amber-200">
              <PackageOpen className="w-3.5 h-3.5" />
              <span>مباني الموارد: {resourceSitesCount}</span>
            </span>
          </div>
        </div>

        {/* Selected Sector Readout + Coordinate Quick-Jump (Top-Left on Desktop) */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="hidden lg:flex absolute top-3 left-3 z-20 items-center gap-2 px-3 py-1.5 rounded-xl bg-[#090F1E]/90 backdrop-blur-md border border-slate-700/90 text-xs text-slate-200 shadow-lg"
        >
          <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="font-num font-bold text-amber-300">
            X: {selectedTile.x} | Y: {selectedTile.y}
          </span>
          <span className="text-slate-400 max-w-[140px] truncate">
            · {selectedTile.kind === 'player_city' ? state.cityName : selectedTile.name}
          </span>
          <span className="text-slate-600">|</span>
          <input
            type="number"
            aria-label="إحداثي X"
            min={WORLD_MIN_X}
            max={WORLD_MAX_X}
            value={jumpX}
            onChange={(e) => setJumpX(e.target.value)}
            className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs font-num text-center text-slate-100"
          />
          <input
            type="number"
            aria-label="إحداثي Y"
            min={WORLD_MIN_Y}
            max={WORLD_MAX_Y}
            value={jumpY}
            onChange={(e) => setJumpY(e.target.value)}
            className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs font-num text-center text-slate-100"
          />
          <button
            type="button"
            onClick={() =>
              focusCameraOnSector(
                Number(jumpX) || state.cityCoords.x,
                Number(jumpY) || state.cityCoords.y,
                Math.max(0.85, targetCamRef.current.zoom)
              )
            }
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold transition-colors"
          >
            انتقال
          </button>
        </div>

        {/* Camera Zoom & Center Controls */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-[#090F1E]/90 backdrop-blur-md border border-slate-700/90 shadow-lg"
        >
          <button
            type="button"
            title="تكبير"
            aria-label="تكبير"
            onClick={() => stepZoom(0.16)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-200 hover:text-amber-300"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="تصغير"
            aria-label="تصغير"
            onClick={() => stepZoom(-0.16)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-200 hover:text-amber-300"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => focusCameraOnSector(state.cityCoords.x, state.cityCoords.y, 1.0)}
            className="min-h-[40px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-xs font-semibold text-slate-200 hover:text-amber-300 whitespace-nowrap"
          >
            <Maximize2 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">توسيط على مدينتي</span>
            <span className="sm:hidden">مدينتي</span>
          </button>
        </div>

        <svg
          viewBox={`${-VIEWBOX_W / 2} ${-VIEWBOX_H / 2} ${VIEWBOX_W} ${VIEWBOX_H}`}
          className="w-full h-full block"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            {/* 100% Upright seamless terrain pattern (zero vertical/horizontal mirror flips) */}
            <pattern
              id="seamlessWorldTerrain"
              patternUnits="userSpaceOnUse"
              width="1280"
              height="720"
            >
              <image
                href={seamlessTerrainSrc}
                x="0"
                y="0"
                width="1280"
                height="720"
                preserveAspectRatio="none"
              />
            </pattern>
            <radialGradient id="shieldDomeGrad" cx="46%" cy="34%" r="58%">
              <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.16" />
              <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.68" />
            </radialGradient>
            <radialGradient id="softContactShadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#09110A" stopOpacity="0.52" />
              <stop offset="72%" stopColor="#09110A" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#09110A" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g ref={cameraGroupRef} transform={`translate(${initialCam.x}, ${initialCam.y}) scale(1)`}>
            {/* 1. Infinite Borderless Upright Terrain Surface */}
            <rect
              x="-32000"
              y="-32000"
              width="64000"
              height="64000"
              fill="url(#seamlessWorldTerrain)"
            />

            {/* 2. Viewport-Culled Interactive Wilderness Sectors + Upright Biome Landmarks */}
            {visibleWildernessSectors.map((sec) => {
              const isSelected = selectedTileId === sec.id;
              const isHovered = hoveredTileId === sec.id;
              const terrain = getDeterministicTerrainAt(sec.x, sec.y);
              const sectorHash = (sec.x * 73856093) ^ (sec.y * 19349663);

              return (
                <g
                  key={sec.id}
                  transform={`translate(${sec.pos.x}, ${sec.pos.y})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!dragRef.current.moved) {
                      setSelectedTileId(sec.id);
                      setSelectedWildernessFallback(createWildernessTileAt(sec.x, sec.y));
                      setJumpX(String(sec.x));
                      setJumpY(String(sec.y));
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setMobileInspectorOpen(true);
                      }
                    }
                  }}
                  onMouseEnter={() => setHoveredTileId(sec.id)}
                  onMouseLeave={() =>
                    setHoveredTileId((prev) => (prev === sec.id ? null : prev))
                  }
                  className="cursor-pointer"
                >
                  <polygon
                    points="0,-36 60,0 0,36 -60,0"
                    fill={
                      isSelected
                        ? 'rgba(245, 158, 11, 0.14)'
                        : isHovered
                          ? 'rgba(56, 189, 248, 0.10)'
                          : 'transparent'
                    }
                    stroke={
                      isSelected
                        ? '#F59E0B'
                        : isHovered
                          ? 'rgba(253, 230, 138, 0.72)'
                          : 'transparent'
                    }
                    strokeWidth={isSelected ? 2 : isHovered ? 1.3 : 0}
                  />
                  {renderRealisticBiomeProp(terrain, sectorHash, worldProps)}
                </g>
              );
            })}

            {/* 3. Active March Trajectories */}
            {state.marches.map((march) => {
              const target = sectorToPos(march.targetCoords.x, march.targetCoords.y);
              let progress = 0;
              if (march.phase === 'OUTBOUND') {
                progress = Math.max(
                  0,
                  Math.min(
                    1,
                    (now - march.startedAt) / Math.max(1, march.arrivalAt - march.startedAt)
                  )
                );
              } else {
                progress =
                  1 -
                  Math.max(
                    0,
                    Math.min(
                      1,
                      (now - march.arrivalAt) / Math.max(1, march.returnAt - march.arrivalAt)
                    )
                  );
              }
              const sx = playerOrigin.x + (target.x - playerOrigin.x) * progress;
              const sy = playerOrigin.y + (target.y - playerOrigin.y) * progress;
              const angleDeg =
                (Math.atan2(target.y - playerOrigin.y, target.x - playerOrigin.x) * 180) /
                Math.PI;

              return (
                <g key={march.id} pointerEvents="none">
                  <line
                    x1={playerOrigin.x}
                    y1={playerOrigin.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={
                      march.mission === 'player_attack'
                        ? '#F43F5E'
                        : march.phase === 'OUTBOUND'
                          ? '#F59E0B'
                          : '#38BDF8'
                    }
                    strokeWidth="2.8"
                    strokeDasharray="8 6"
                    opacity="0.92"
                  />
                  <g
                    transform={`translate(${sx}, ${sy}) rotate(${
                      march.phase === 'OUTBOUND' ? angleDeg : angleDeg + 180
                    })`}
                  >
                    <polygon
                      points="12,0 -8,-7 -4,0 -8,7"
                      fill={march.mission === 'player_attack' ? '#FDA4AF' : '#FDE68A'}
                      stroke={march.mission === 'player_attack' ? '#9F1239' : '#1D4ED8'}
                      strokeWidth="1.6"
                    />
                  </g>
                  <g transform={`translate(${sx}, ${sy - 20})`}>
                    <rect
                      x="-28"
                      y="-9"
                      width="56"
                      height="15"
                      rx="3"
                      fill="#090F1E"
                      fillOpacity="0.92"
                      stroke={march.phase === 'OUTBOUND' ? '#F59E0B' : '#38BDF8'}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="1.5"
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight="700"
                    >
                      {formatDuration(
                        ((march.phase === 'OUTBOUND' ? march.arrivalAt : march.returnAt) - now) /
                          1000
                      )}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* 4. Viewport-Culled Real Player Cities & Lootable Resource Buildings */}
            {visibleProjectedEntities.map(({ tile, pos }) => {
              const isPlayer = tile.kind === 'player_city';
              const isCity = isPlayer || tile.kind === 'npc_city';
              const isProtected = Boolean(
                (isPlayer ? Math.max(state.protectionEndsAt ?? 0, state.shieldEndsAt ?? 0) : tile.protectedUntil ?? 0) >
                  now
              );
              const hqLvl = isPlayer ? playerHq : tile.hqLevel ?? 1;
              const displayCityName = isPlayer ? state.cityName : tile.name;
              const displayOwner = isPlayer ? state.commanderName : tile.ownerName;

              const spriteKey: BuildingType = isCity
                ? 'hq'
                : siteSpriteType(tile.siteCategory);
              const spriteUrl = sprites[spriteKey];
              const flankLeftUrl = isCity ? sprites.warehouse : undefined;
              const flankRightUrl = isCity ? sprites.barracks : undefined;
              const isSelected = selectedTileId === tile.id;

              const lootTotal = tile.mockLootStock
                ? tile.mockLootStock.wheat + tile.mockLootStock.wood + tile.mockLootStock.iron
                : 0;
              const maxLootRef = tile.maxLootStock
                ? tile.maxLootStock.wheat + tile.maxLootStock.wood + tile.maxLootStock.iron
                : lootTotal;
              const lootRatio = maxLootRef > 0 ? Math.max(0, Math.min(1, lootTotal / maxLootRef)) : 0;
              const shortCityLabel =
                displayCityName.length > 14
                  ? `${displayCityName.slice(0, 13)}…`
                  : displayCityName;

              return (
                <g
                  key={`ent-${tile.id}`}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!dragRef.current.moved) {
                      setSelectedTileId(tile.id);
                      setSelectedWildernessFallback(null);
                      setJumpX(String(tile.x));
                      setJumpY(String(tile.y));
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setMobileInspectorOpen(true);
                      }
                    }
                  }}
                  onMouseEnter={() => setHoveredTileId(tile.id)}
                  onMouseLeave={() =>
                    setHoveredTileId((prev) => (prev === tile.id ? null : prev))
                  }
                  className="cursor-pointer"
                >
                  {/* Soft Ground Ambient Shadow */}
                  <ellipse
                    cx="2"
                    cy="9"
                    rx={isCity ? 68 : 46}
                    ry={isCity ? 33 : 22}
                    fill="url(#softContactShadow)"
                  />

                  {/* Crisp Isometric Selection Ring */}
                  {isSelected && (
                    <polygon
                      points={isCity ? '0,-39 72,0 0,39 -72,0' : '0,-27 52,0 0,27 -52,0'}
                      fill="rgba(251, 191, 36, 0.14)"
                      stroke="#FBBF24"
                      strokeWidth="2.4"
                      strokeDasharray="6 4"
                    />
                  )}

                  {/* Photorealistic Isometric Military Base Pad / Quarry Footprint */}
                  {isCity ? (
                    worldProps.city_pad ? (
                      <image
                        href={worldProps.city_pad}
                        x="-78"
                        y="-40"
                        width="156"
                        height="96"
                        preserveAspectRatio="xMidYMid meet"
                      />
                    ) : (
                      <polygon
                        points="0,-32 60,0 0,32 -60,0"
                        fill="rgba(55, 65, 81, 0.72)"
                        stroke={isPlayer ? '#F59E0B' : '#475569'}
                        strokeWidth="1.4"
                      />
                    )
                  ) : spriteKey === 'iron_mine' && worldProps.quarry_pad ? (
                    <image
                      href={worldProps.quarry_pad}
                      x="-52"
                      y="-40"
                      width="104"
                      height="76"
                      preserveAspectRatio="xMidYMid meet"
                    />
                  ) : worldProps.city_pad ? (
                    <image
                      href={worldProps.city_pad}
                      x="-52"
                      y="-26"
                      width="104"
                      height="64"
                      preserveAspectRatio="xMidYMid meet"
                      opacity="0.92"
                    />
                  ) : null}

                  {/* Left & Right Compound Buildings */}
                  {isCity && flankLeftUrl && (
                    <image
                      href={flankLeftUrl}
                      x="-48"
                      y="-38"
                      width="42"
                      height="42"
                      preserveAspectRatio="xMidYMax meet"
                    />
                  )}
                  {isCity && flankRightUrl && (
                    <image
                      href={flankRightUrl}
                      x="6"
                      y="-38"
                      width="42"
                      height="42"
                      preserveAspectRatio="xMidYMax meet"
                    />
                  )}

                  {/* Primary Center Building Sprite */}
                  {spriteUrl ? (
                    <image
                      href={spriteUrl}
                      x={isCity ? -48 : -38}
                      y={isCity ? -86 : -64}
                      width={isCity ? 96 : 76}
                      height={isCity ? 96 : 76}
                      preserveAspectRatio="xMidYMax meet"
                    />
                  ) : (
                    <polygon
                      points="0,-24 40,0 0,24 -40,0"
                      fill="#1D4ED8"
                      stroke="#F59E0B"
                      strokeWidth="1.5"
                    />
                  )}

                  {/* Player City Beacon Crest */}
                  {isPlayer && (
                    <g transform="translate(0, -92)" pointerEvents="none">
                      <rect
                        x="-26"
                        y="-9"
                        width="52"
                        height="15"
                        rx="4"
                        fill="#B45309"
                        stroke="#FDE68A"
                        strokeWidth="1.2"
                      />
                      <text
                        x="0"
                        y="1.5"
                        textAnchor="middle"
                        fill="#FEF3C7"
                        fontSize="8"
                        fontFamily="Cairo, sans-serif"
                        fontWeight="800"
                      >
                        ★ مدينتك
                      </text>
                    </g>
                  )}

                  {/* Realistic Tactical Energy Shield Perimeter */}
                  {isProtected && (
                    <g pointerEvents="none">
                      <ellipse
                        cx="0"
                        cy="6"
                        rx="64"
                        ry="32"
                        fill="rgba(56, 189, 248, 0.08)"
                        stroke="#38BDF8"
                        strokeWidth="1.4"
                        strokeDasharray="6 4"
                        opacity="0.88"
                      />
                      <ellipse
                        cx="0"
                        cy="-18"
                        rx="62"
                        ry="48"
                        fill="url(#shieldDomeGrad)"
                        stroke="#BAE6FD"
                        strokeWidth="1"
                        opacity="0.28"
                      />
                    </g>
                  )}

                  {/* Nameplate & Crest */}
                  {isCity ? (
                    <g transform="translate(0, 36)" pointerEvents="none">
                      <rect
                        x="-74"
                        y="-10"
                        width="148"
                        height="20"
                        rx="4"
                        fill="#090F1E"
                        fillOpacity="0.94"
                        stroke={isPlayer ? '#F59E0B' : '#3B82F6'}
                        strokeWidth="1.2"
                      />
                      <text
                        x="-9"
                        y="3.2"
                        textAnchor="middle"
                        fill={isPlayer ? '#FDE68A' : '#E2E8F0'}
                        fontSize="9.2"
                        fontFamily="Cairo, sans-serif"
                        fontWeight="700"
                      >
                        {shortCityLabel}
                        {displayOwner ? ` · ${displayOwner}` : ''}
                      </text>

                      <g transform="translate(65, 0)">
                        <polygon
                          points="0,-13 13,0 0,13 -13,0"
                          fill={isPlayer ? '#B45309' : '#1D4ED8'}
                          stroke="#FDE68A"
                          strokeWidth="1.5"
                        />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="9.5"
                          fontFamily="IBM Plex Mono, monospace"
                          fontWeight="700"
                        >
                          {hqLvl}
                        </text>
                      </g>
                    </g>
                  ) : (
                    <g transform="translate(0, 27)" pointerEvents="none">
                      <rect
                        x="-68"
                        y="-10"
                        width="136"
                        height="21"
                        rx="4"
                        fill="#090F1E"
                        fillOpacity="0.93"
                        stroke={lootTotal > 0 ? '#10B981' : '#F59E0B'}
                        strokeWidth="1"
                      />
                      <text
                        x="-6"
                        y="1.5"
                        textAnchor="middle"
                        fill={lootTotal > 0 ? '#6EE7B7' : '#FCD34D'}
                        fontSize="8.3"
                        fontFamily="Cairo, sans-serif"
                        fontWeight="700"
                      >
                        {tile.name} · {formatNumber(lootTotal)}
                      </text>
                      <rect x="-56" y="5.5" width="96" height="2.6" rx="1.3" fill="#1E293B" />
                      <rect
                        x="-56"
                        y="5.5"
                        width={Math.max(4, Math.round(96 * lootRatio))}
                        height="2.6"
                        rx="1.3"
                        fill={lootTotal > 0 ? '#10B981' : '#F59E0B'}
                      />
                      <g transform="translate(60, 0)">
                        <polygon
                          points="0,-10 10,0 0,10 -10,0"
                          fill={lootTotal > 0 ? '#047857' : '#92400E'}
                          stroke="#A7F3D0"
                          strokeWidth="1.1"
                        />
                        <text
                          x="0"
                          y="3"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="8"
                          fontFamily="IBM Plex Mono, monospace"
                          fontWeight="700"
                        >
                          {tile.resourceLevel ?? 1}
                        </text>
                      </g>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Sector Inspector Drawer */}
      <aside className="w-full lg:w-[360px] shrink-0 bg-[#0B1222]/98 backdrop-blur-xl border-t lg:border-t-0 lg:border-r border-slate-800 flex flex-col max-h-[56dvh] lg:max-h-full">
        {/* Mobile Toggle Bar */}
        <button
          type="button"
          onClick={() => setMobileInspectorOpen((v) => !v)}
          className="lg:hidden min-h-[44px] w-full px-4 py-2 flex items-center justify-between gap-2 bg-slate-900/90 border-b border-slate-800 text-right"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs font-bold text-slate-100 truncate">
              {selectedTile.kind === 'player_city' ? state.cityName : selectedTile.name}
            </span>
            <span className="text-[11px] font-num text-amber-300 shrink-0">
              ({selectedTile.x} | {selectedTile.y})
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 shrink-0">
            <span>{mobileInspectorOpen ? 'إخفاء التفاصيل' : 'تفاصيل وعمليات'}</span>
            {mobileInspectorOpen ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </span>
        </button>

        <div
          className={`${
            mobileInspectorOpen ? 'block' : 'hidden'
          } lg:block p-4 sm:p-5 overflow-y-auto space-y-4`}
        >
          {/* Mobile Coordinate Quick-Jump */}
          <div className="lg:hidden flex items-center gap-2 p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <Compass className="w-4 h-4 text-amber-400 shrink-0" />
            <input
              type="number"
              aria-label="إحداثي X"
              min={WORLD_MIN_X}
              max={WORLD_MAX_X}
              value={jumpX}
              onChange={(e) => setJumpX(e.target.value)}
              className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-base font-num text-center text-slate-100"
            />
            <input
              type="number"
              aria-label="إحداثي Y"
              min={WORLD_MIN_Y}
              max={WORLD_MAX_Y}
              value={jumpY}
              onChange={(e) => setJumpY(e.target.value)}
              className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-base font-num text-center text-slate-100"
            />
            <button
              type="button"
              onClick={() =>
                focusCameraOnSector(
                  Number(jumpX) || state.cityCoords.x,
                  Number(jumpY) || state.cityCoords.y,
                  Math.max(0.85, targetCamRef.current.zoom)
                )
              }
              className="flex-1 min-h-[36px] px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold transition-colors"
            >
              انتقال
            </button>
          </div>
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <div className="text-xs text-amber-400 font-semibold flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                <span>
                  قطاع ({selectedTile.x} | {selectedTile.y})
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-100 mt-1">
                {selectedTile.kind === 'player_city' ? state.cityName : selectedTile.name}
              </h3>
              <p className="text-xs text-slate-400">
                التضاريس: {TERRAIN_LABELS[selectedTile.terrain]}
                {selectedTile.siteCategory ? ` · ${selectedTile.siteCategory}` : ''}
              </p>
            </div>
          </div>

          {(selectedTile.kind === 'npc_city' || selectedTile.kind === 'player_city') && (
            <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">الحاكم</span>
                <span className="font-bold text-slate-100">
                  {selectedTile.kind === 'player_city'
                    ? state.commanderName
                    : selectedTile.ownerName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">مستوى المبنى الرئيسي</span>
                <span className="font-num font-bold text-sky-300">
                  مستوى {selectedTile.kind === 'player_city' ? playerHq : selectedTile.hqLevel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">نقاط المدينة</span>
                <span className="font-num font-bold text-amber-300">
                  {formatNumber(selectedTile.points ?? 0)}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-800">
                <span className="text-slate-400">حالة الحماية</span>
                <span
                  className={
                    (selectedTile.kind === 'player_city'
                      ? playerHasShield
                      : isSelectedProtected)
                      ? 'text-sky-300 font-semibold'
                      : 'text-amber-300 font-semibold'
                  }
                >
                  {selectedTile.kind === 'player_city'
                    ? playerHasShield
                      ? 'محمية'
                      : 'غير محمية'
                    : isSelectedProtected
                      ? `محمية (${formatDuration((selectedTile.protectedUntil! - now) / 1000)})`
                      : 'غير محمية'}
                </span>
              </div>
            </div>
          )}

          {/* Resource Building Stored Stock + Attack & Loot Panel */}
          {selectedTile.kind === 'strategic_site' && (
            <div className="p-3.5 rounded-lg bg-emerald-950/20 border border-emerald-500/35 space-y-3 text-xs text-slate-200">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{selectedTile.siteCategory || 'مبنى موارد'}</span>
                </span>
                <span className="text-[11px] font-num px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-500/30">
                  مستوى {selectedTile.resourceLevel ?? 1}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded bg-slate-950/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400">القمح</div>
                  <div className="font-num font-bold text-amber-300 mt-0.5">
                    {formatNumber(siteStock.wheat)}
                  </div>
                  <div className="text-[9px] text-slate-500 font-num">
                    / {formatNumber(siteMaxStock.wheat)}
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-950/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400">الخشب</div>
                  <div className="font-num font-bold text-emerald-300 mt-0.5">
                    {formatNumber(siteStock.wood)}
                  </div>
                  <div className="text-[9px] text-slate-500 font-num">
                    / {formatNumber(siteMaxStock.wood)}
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-950/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400">الحديد</div>
                  <div className="font-num font-bold text-sky-300 mt-0.5">
                    {formatNumber(siteStock.iron)}
                  </div>
                  <div className="text-[9px] text-slate-500 font-num">
                    / {formatNumber(siteMaxStock.iron)}
                  </div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-400">
                هاجم هذا المبنى بقواتك لنهب الموارد المتوفرة ونقلها إلى مدينتك. تتجدد الموارد تلقائيًا بمرور الوقت ولا يُلغي هذا الهجوم درع حماية مدينتك.
              </p>

              {onDispatchAttack && (
                <div className="space-y-2.5 pt-2 border-t border-emerald-500/20">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-emerald-400" />
                      <span>إرسال قوة لنهب الموارد</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttackCounts({
                          infantry: state.units.infantry ?? 0,
                          tank: state.units.tank ?? 0,
                          aircraft: state.units.aircraft ?? 0,
                        })
                      }
                      className="text-[10px] font-bold text-amber-300 hover:text-amber-200 underline"
                    >
                      تحديد كل الجيش
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(['infantry', 'tank', 'aircraft'] as const).map((uType) => {
                      const maxAvail = state.units[uType] ?? 0;
                      return (
                        <div key={uType} className="space-y-1">
                          <label className="text-[10px] text-slate-400 block truncate">
                            {UNITS_META[uType].name} ({maxAvail})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={maxAvail}
                            value={Math.min(attackCounts[uType], maxAvail)}
                            onChange={(e) =>
                              setAttackCounts((prev) => ({
                                ...prev,
                                [uType]: Math.max(
                                  0,
                                  Math.min(maxAvail, Number(e.target.value) || 0)
                                ),
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-num text-slate-100 text-center"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-300 bg-slate-950/75 px-2.5 py-1.5 rounded border border-slate-800">
                    <span>سعة الحمل المختارة</span>
                    <span className="font-num font-bold text-emerald-300">
                      {formatNumber(armyCarryCapacity)} / {formatNumber(totalSiteLoot)} متاح
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={totalSelectedTroops <= 0 || totalSiteLoot <= 0}
                    onClick={() =>
                      onDispatchAttack(selectedTile.id, {
                        infantry: selectedInf,
                        tank: selectedTnk,
                        aircraft: selectedAir,
                      })
                    }
                    className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Swords className="w-4 h-4" />
                    <span>
                      {totalSiteLoot <= 0
                        ? 'المخزون فارغ حاليًا (قيد التجدد)'
                        : 'هجوم ونهب الموارد (يحفظ الدرع)'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedTile.scouted && selectedTile.lastScoutInfo && (
            <div className="p-3.5 rounded-lg bg-blue-950/35 border border-blue-500/30 space-y-1.5 text-xs">
              <div className="font-bold text-blue-200">آخر معلومات الاستطلاع</div>
              <p className="text-slate-300">{selectedTile.lastScoutInfo}</p>
            </div>
          )}

          {selectedTile.kind !== 'player_city' && (
            <div className="p-4 rounded-lg bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200 flex items-center gap-1.5">
                  <Binoculars className="w-4 h-4 text-amber-400" />
                  <span>إرسال حملة استطلاع</span>
                </span>
                <span className="text-slate-400 font-num">
                  المسافة: {dist.toFixed(1)} قطاع
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">نسبة الكشف الاستخباراتي</span>
                  <span className="font-num font-bold text-amber-300">{reconRevealPct}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">كشافة الاستطلاع المتاحون</span>
                  <span className="font-num font-bold text-sky-300">{state.units.scout}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">زمن الوصول</span>
                  <span className="font-num">{formatDuration(outboundSec)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">زمن العودة (أسرع 20%)</span>
                  <span className="font-num text-emerald-300">{formatDuration(returnSec)}</span>
                </div>
              </div>

              {state.units.scout > 0 ? (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-2">
                    <label htmlFor="scout-count" className="text-xs text-slate-400 shrink-0">
                      عدد الكشافة:
                    </label>
                    <input
                      id="scout-count"
                      type="number"
                      min={1}
                      max={state.units.scout}
                      value={scoutCount}
                      onChange={(e) =>
                        setScoutCount(
                          Math.max(1, Math.min(state.units.scout, Number(e.target.value) || 1))
                        )
                      }
                      className="w-full px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-num text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onDispatchRecon(selectedTile.id, scoutCount)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>إرسال استطلاع الآن (يحافظ على درع الحماية)</span>
                  </button>
                </div>
              ) : (
                <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
                  <Shield className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    لا تملك كشافة استطلاع حاليًا. تُفتح الثكنة العسكرية لتدريب الكشافة عند المبنى الرئيسي مستوى 9.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Military Attack Panel on Unprotected Rival Player Cities */}
          {selectedTile.kind === 'npc_city' && onDispatchAttack && (
            <div className="p-4 rounded-lg bg-rose-950/20 border border-rose-500/35 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-200 flex items-center gap-1.5">
                  <Swords className="w-4 h-4 text-rose-400" />
                  <span>شن هجوم عسكري على المدينة</span>
                </span>
              </div>

              {isSelectedProtected ? (
                <p className="text-[11px] text-sky-300">
                  هذه المدينة محمية بدرع حماية حاليًا ولا يمكن مهاجمتها حتى انتهاء الدرع.
                </p>
              ) : (
                <>
                  {playerHasShield && (
                    <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/50 text-[11px] text-amber-200 flex items-start gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        تنبيه هام: إرسال هجوم عسكري على مدينة لاعب أخرى سيُبطل درع الحماية الخاص بك فورًا دون أي تعويض!
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {(['infantry', 'tank', 'aircraft'] as const).map((uType) => {
                      const maxAvail = state.units[uType] ?? 0;
                      return (
                        <div key={uType} className="space-y-1">
                          <label className="text-[10px] text-slate-400 block truncate">
                            {UNITS_META[uType].name} ({maxAvail})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={maxAvail}
                            value={Math.min(attackCounts[uType], maxAvail)}
                            onChange={(e) =>
                              setAttackCounts((prev) => ({
                                ...prev,
                                [uType]: Math.max(
                                  0,
                                  Math.min(maxAvail, Number(e.target.value) || 0)
                                ),
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-num text-slate-100 text-center"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={totalSelectedTroops <= 0}
                    onClick={() =>
                      onDispatchAttack(selectedTile.id, {
                        infantry: selectedInf,
                        tank: selectedTnk,
                        aircraft: selectedAir,
                      })
                    }
                    className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Swords className="w-4 h-4" />
                    <span>إرسال حملة الهجوم</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
