import React, { useEffect, useMemo, useRef } from 'react';
import { BUILDINGS_META, CITY_PLOTS, PlacedBuilding } from '@enginora/shared';
import { STAGE_H, STAGE_W } from './CoastalWaterLayer';

export type AtmosphereMode = 'auto' | 'day' | 'dusk' | 'night';

export interface CityLivingEntityHover {
  id: string;
  title: string;
  subtitle: string;
  targetPlotId?: string;
}

interface CityLivingWorldLayerProps {
  buildings: PlacedBuilding[];
  blockUVs: readonly (readonly [number, number])[];
  atmosphereMode: AtmosphereMode;
  hoveredAgentId: string | null;
  hitTestRef: React.MutableRefObject<((x: number, y: number) => CityLivingEntityHover | null) | null>;
  onAtmospherePhaseChange?: (phase: 'day' | 'dusk' | 'night') => void;
}

type AgentRole = 'engineer' | 'courier' | 'patrol' | 'medic';

interface UVPoint {
  u: number;
  v: number;
}

interface Waypoint {
  u: number;
  v: number;
  pauseSec?: number;
  isPlaza?: boolean;
}

interface LivingAgent {
  id: string;
  role: AgentRole;
  title: string;
  subtitle: string;
  waypoints: Waypoint[];
  segIdx: number;
  segProgress: number;
  baseSpeedPx: number;
  pauseLeft: number;
  phaseOffset: number;
  targetPlotId?: string;
  laneOffsetPx: number;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  warm?: boolean;
}

interface AgentHitbox {
  id: string;
  x: number;
  y: number;
  radius: number;
  entity: CityLivingEntityHover;
}

/**
 * Computes the 7x7 isometric street-intersection lattice (ix: 0..6, iy: 0..6)
 * directly from the calibrated 6x6 city block centers.
 */
function buildRoadIntersections(
  blockUVs: readonly (readonly [number, number])[]
): UVPoint[][] {
  const b = (gx: number, gy: number) => {
    const cgx = Math.max(0, Math.min(5, gx));
    const cgy = Math.max(0, Math.min(5, gy));
    return blockUVs[cgy * 6 + cgx] ?? [0.5, 0.5];
  };

  const grid: UVPoint[][] = Array.from({ length: 7 }, () =>
    Array.from({ length: 7 }, () => ({ u: 0.5, v: 0.5 }))
  );

  for (let iy = 1; iy <= 5; iy++) {
    for (let ix = 1; ix <= 5; ix++) {
      const p00 = b(ix - 1, iy - 1);
      const p10 = b(ix, iy - 1);
      const p01 = b(ix - 1, iy);
      const p11 = b(ix, iy);
      grid[iy][ix] = {
        u: (p00[0] + p10[0] + p01[0] + p11[0]) * 0.25,
        v: (p00[1] + p10[1] + p01[1] + p11[1]) * 0.25,
      };
    }
  }

  for (let iy = 1; iy <= 5; iy++) {
    grid[iy][0] = {
      u: grid[iy][1].u - (grid[iy][2].u - grid[iy][1].u),
      v: grid[iy][1].v - (grid[iy][2].v - grid[iy][1].v),
    };
    grid[iy][6] = {
      u: grid[iy][5].u + (grid[iy][5].u - grid[iy][4].u),
      v: grid[iy][5].v + (grid[iy][5].v - grid[iy][4].v),
    };
  }
  for (let ix = 0; ix <= 6; ix++) {
    grid[0][ix] = {
      u: grid[1][ix].u - (grid[2][ix].u - grid[1][ix].u),
      v: grid[1][ix].v - (grid[2][ix].v - grid[1][ix].v),
    };
    grid[6][ix] = {
      u: grid[5][ix].u + (grid[5][ix].u - grid[4][ix].u),
      v: grid[5][ix].v + (grid[5][ix].v - grid[4][ix].v),
    };
  }

  return grid;
}

/**
 * Builds a true continuous rectangular closed circuit around multiple city blocks
 * so pedestrians walk naturally around districts without walking back-and-forth or resetting.
 */
function buildCircuitPath(
  grid: UVPoint[][],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  clockwise: boolean,
  pauseStops?: Array<{ ix: number; iy: number; pauseSec: number }>
): Waypoint[] {
  const x0 = Math.max(0, Math.min(5, minX));
  const x1 = Math.max(x0 + 1, Math.min(6, maxX));
  const y0 = Math.max(0, Math.min(5, minY));
  const y1 = Math.max(y0 + 1, Math.min(6, maxY));

  const ring: Array<{ ix: number; iy: number }> = [];
  for (let ix = x0; ix <= x1; ix++) ring.push({ ix, iy: y0 });
  for (let iy = y0 + 1; iy <= y1; iy++) ring.push({ ix: x1, iy });
  for (let ix = x1 - 1; ix >= x0; ix--) ring.push({ ix, iy: y1 });
  for (let iy = y1 - 1; iy > y0; iy--) ring.push({ ix: x0, iy });

  const ordered = clockwise ? ring : [...ring].reverse();
  return ordered.map((node) => {
    const pt = grid[node.iy][node.ix];
    const stop = pauseStops?.find((s) => s.ix === node.ix && s.iy === node.iy);
    return stop ? { ...pt, pauseSec: stop.pauseSec, isPlaza: true } : { ...pt };
  });
}

export function resolveAtmosphereWeights(mode: AtmosphereMode, nowSec: number): {
  phase: 'day' | 'dusk' | 'night';
  duskWeight: number;
  nightWeight: number;
} {
  if (mode === 'day') return { phase: 'day', duskWeight: 0, nightWeight: 0 };
  if (mode === 'dusk') return { phase: 'dusk', duskWeight: 1, nightWeight: 0.18 };
  if (mode === 'night') return { phase: 'night', duskWeight: 0.25, nightWeight: 1 };

  const cycle = ((nowSec + 18) % 110) / 110;
  if (cycle < 0.38) {
    return { phase: 'day', duskWeight: 0.08, nightWeight: 0 };
  }
  if (cycle < 0.62) {
    const t = Math.sin(((cycle - 0.38) / 0.24) * Math.PI);
    return { phase: 'dusk', duskWeight: 0.35 + t * 0.65, nightWeight: t * 0.28 };
  }
  if (cycle < 0.88) {
    const t = Math.sin(((cycle - 0.62) / 0.26) * Math.PI);
    return {
      phase: 'night',
      duskWeight: 0.22,
      nightWeight: 0.45 + t * 0.55,
    };
  }
  const dawnT = 1 - (cycle - 0.88) / 0.12;
  return { phase: 'dusk', duskWeight: dawnT * 0.75, nightWeight: dawnT * 0.2 };
}

function drawStylizedPedestrian(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    dx: number;
    role: AgentRole;
    isPaused: boolean;
    tSec: number;
    phaseOffset: number;
    isHovered: boolean;
  }
) {
  const { x, y, dx, role, isPaused, tSec, phaseOffset, isHovered } = opts;
  const facingLeft = dx < -0.05;

  ctx.save();
  ctx.translate(x, y);

  if (isHovered) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 14, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#FBBF24';
    ctx.stroke();
    ctx.restore();
  }

  const stride = isPaused ? 0 : Math.sin(tSec * 9.0 + phaseOffset);
  const bob = isPaused
    ? Math.sin(tSec * 2.8 + phaseOffset) * 0.45
    : Math.abs(Math.sin(tSec * 9.0 + phaseOffset)) * 1.25;

  ctx.fillStyle = 'rgba(4, 10, 22, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 2.2, 5.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  if (facingLeft) ctx.scale(-1, 1);
  ctx.translate(0, -bob);

  const coatColor =
    role === 'engineer'
      ? '#334155'
      : role === 'courier'
        ? '#1E3A5F'
        : role === 'patrol'
          ? '#3F4E3B'
          : '#F1F5F9';
  const accentColor =
    role === 'engineer'
      ? '#F59E0B'
      : role === 'courier'
        ? '#38BDF8'
        : role === 'patrol'
          ? '#65A30D'
          : '#0EA5E9';
  const hatColor =
    role === 'engineer'
      ? '#FBBF24'
      : role === 'courier'
        ? '#0284C7'
        : role === 'patrol'
          ? '#1E293B'
          : '#F8FAFC';

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.4);
  ctx.lineTo(-1.2 + stride * 2.0, 1.6);
  ctx.moveTo(1.2, -2.4);
  ctx.lineTo(1.2 - stride * 2.0, 1.6);
  ctx.stroke();

  ctx.fillStyle = coatColor;
  ctx.beginPath();
  ctx.roundRect(-3.3, -8.7, 6.6, 6.5, 2);
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.fillRect(-2.5, -7.7, 5, 2.1);

  if (role === 'courier') {
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 0.7;
    ctx.fillRect(1.6, -7.5, 4.2, 3.6);
    ctx.strokeRect(1.6, -7.5, 4.2, 3.6);
  } else if (role === 'engineer' && isPaused) {
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(2.0, -7.5, 2.6, 2);
  }

  ctx.fillStyle = '#E5B48C';
  ctx.beginPath();
  ctx.arc(0, -11.2, 3.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hatColor;
  ctx.beginPath();
  ctx.arc(0, -12.0, 3.2, Math.PI, 0);
  ctx.fill();
  if (role === 'engineer') {
    ctx.fillRect(-3.5, -12.2, 7.4, 1.1);
  }

  ctx.restore();
  ctx.restore();
}

export const CityLivingWorldLayer: React.FC<CityLivingWorldLayerProps> = ({
  buildings,
  blockUVs,
  atmosphereMode,
  hoveredAgentId,
  hitTestRef,
  onAtmospherePhaseChange,
}) => {
  const groundFxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skyEntityCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitboxesRef = useRef<AgentHitbox[]>([]);
  const hoveredAgentIdRef = useRef<string | null>(hoveredAgentId);
  hoveredAgentIdRef.current = hoveredAgentId;
  const lastPhaseRef = useRef<'day' | 'dusk' | 'night' | null>(null);

  const intersections = useMemo(() => buildRoadIntersections(blockUVs), [blockUVs]);

  // Stable key so resource ticks never disturb or reset walking characters
  const builtSignature = useMemo(
    () =>
      buildings
        .filter((b) => b.status !== 'EMPTY')
        .map((b) => `${b.plotId}:${b.type}`)
        .sort()
        .join('|'),
    [buildings]
  );

  // Build continuous closed-circuit city pedestrians (zero vehicles)
  const initialAgents = useMemo<LivingAgent[]>(() => {
    const grid = intersections;
    const active = buildings.filter((b) => b.status !== 'EMPTY');
    const list: LivingAgent[] = [
      {
        id: 'ped-hq-loop',
        role: 'engineer',
        title: 'مهندس صيانة المنطقة المركزية',
        subtitle: 'يتفقد شبكات الطاقة والمباني على المحيط المركزي',
        waypoints: buildCircuitPath(grid, 1, 4, 1, 4, true, [
          { ix: 3, iy: 1, pauseSec: 1.4 },
          { ix: 2, iy: 4, pauseSec: 1.6 },
        ]),
        segIdx: 0,
        segProgress: 0.2,
        baseSpeedPx: 29,
        pauseLeft: 0,
        phaseOffset: 0.4,
        targetPlotId: 'p-hq',
        laneOffsetPx: -8.5,
      },
      {
        id: 'ped-outer-patrol',
        role: 'patrol',
        title: 'دورية الحرس الميداني',
        subtitle: 'دورية أمنية مستمرة على الأرصفة الخارجية للمدينة',
        waypoints: buildCircuitPath(grid, 1, 5, 1, 5, false, [
          { ix: 5, iy: 1, pauseSec: 1.5 },
          { ix: 1, iy: 5, pauseSec: 1.8 },
        ]),
        segIdx: 4,
        segProgress: 0.35,
        baseSpeedPx: 33,
        pauseLeft: 0,
        phaseOffset: 1.5,
        targetPlotId: 'p-wall',
        laneOffsetPx: 8.5,
      },
      {
        id: 'ped-supply-courier',
        role: 'courier',
        title: 'مندوب إمدادات المخزن',
        subtitle: 'يتنقل بين المخازن وقطاعات الإنتاج عبر الشوارع الداخلية',
        waypoints: buildCircuitPath(grid, 1, 3, 2, 5, true, [
          { ix: 2, iy: 2, pauseSec: 1.8 },
          { ix: 3, iy: 4, pauseSec: 1.4 },
        ]),
        segIdx: 2,
        segProgress: 0.5,
        baseSpeedPx: 30,
        pauseLeft: 0,
        phaseOffset: 2.3,
        targetPlotId: 'p-wh',
        laneOffsetPx: -8.0,
      },
      {
        id: 'ped-east-medic',
        role: 'medic',
        title: 'أخصائي الخدمات والطوارئ',
        subtitle: 'يقوم بجولة تفقدية مستمرة في الأحياء الشرقية',
        waypoints: buildCircuitPath(grid, 3, 5, 1, 4, false, [
          { ix: 4, iy: 2, pauseSec: 1.6 },
          { ix: 3, iy: 4, pauseSec: 1.5 },
        ]),
        segIdx: 1,
        segProgress: 0.65,
        baseSpeedPx: 28,
        pauseLeft: 0,
        phaseOffset: 3.1,
        targetPlotId: 'p-hospital',
        laneOffsetPx: 8.0,
      },
    ];

    // Add up to 3 extra building-linked engineers on wider multi-block circuits
    active.slice(0, 6).forEach((b, idx) => {
      const plot = CITY_PLOTS.find((p) => p.id === b.plotId);
      if (!plot || plot.isCoastal || idx % 2 !== 0) return;

      const minX = Math.max(0, Math.min(3, plot.gx));
      const maxX = Math.min(5, minX + 2);
      const minY = Math.max(0, Math.min(3, plot.gy));
      const maxY = Math.min(5, minY + 2);

      const role: AgentRole =
        b.type === 'barracks' || b.type === 'fortifications'
          ? 'patrol'
          : b.type === 'hospital' || b.type === 'research_center'
            ? 'medic'
            : b.type === 'farm' || b.type === 'warehouse'
              ? 'courier'
              : 'engineer';

      list.push({
        id: `ped-sector-${b.plotId}`,
        role,
        title: `فريق ${BUILDINGS_META[b.type].name}`,
        subtitle: `جولة مستمرة حول ${plot.districtName}`,
        waypoints: buildCircuitPath(grid, minX, maxX, minY, maxY, idx % 4 === 0),
        segIdx: idx % 4,
        segProgress: 0.15,
        baseSpeedPx: 27 + (idx % 3) * 2,
        pauseLeft: 0,
        phaseOffset: idx * 0.9,
        targetPlotId: b.plotId,
        laneOffsetPx: idx % 4 === 0 ? -8.5 : 8.5,
      });
    });

    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builtSignature, intersections]);

  const agentsRef = useRef<LivingAgent[]>(initialAgents);

  // Merge by ID so active walking progress is preserved smoothly across any update
  useEffect(() => {
    const prevMap = new Map<string, LivingAgent>();
    agentsRef.current.forEach((a) => prevMap.set(a.id, a));

    agentsRef.current = initialAgents.map((nextAgent) => {
      const prev = prevMap.get(nextAgent.id);
      if (prev && prev.waypoints.length === nextAgent.waypoints.length) {
        return {
          ...nextAgent,
          segIdx: prev.segIdx % nextAgent.waypoints.length,
          segProgress: prev.segProgress,
          pauseLeft: prev.pauseLeft,
        };
      }
      return {
        ...nextAgent,
        waypoints: nextAgent.waypoints.map((w) => ({ ...w })),
      };
    });
  }, [initialAgents]);

  const latestPropsRef = useRef({
    buildings,
    atmosphereMode,
    intersections,
    blockUVs,
    onAtmospherePhaseChange,
  });
  latestPropsRef.current = {
    buildings,
    atmosphereMode,
    intersections,
    blockUVs,
    onAtmospherePhaseChange,
  };

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const smokePuffs: SmokePuff[] = [];
    let rafId = 0;
    let lastMs = performance.now();

    const stepAndDraw = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const groundCanvas = groundFxCanvasRef.current;
      const skyCanvas = skyEntityCanvasRef.current;
      if (!groundCanvas || !skyCanvas) {
        rafId = requestAnimationFrame(stepAndDraw);
        return;
      }
      const gCtx = groundCanvas.getContext('2d');
      const sCtx = skyCanvas.getContext('2d');
      if (!gCtx || !sCtx) return;

      const tSec = reducedMotion ? 10 : nowMs / 1000;
      const {
        buildings: liveBuildings,
        atmosphereMode: mode,
        intersections: grid,
        blockUVs: uvs,
        onAtmospherePhaseChange: reportPhase,
      } = latestPropsRef.current;

      const { phase, duskWeight, nightWeight } = resolveAtmosphereWeights(mode, tSec);
      if (lastPhaseRef.current !== phase) {
        lastPhaseRef.current = phase;
        reportPhase?.(phase);
      }

      // 1. GROUND GRAPHICS & LIGHTING
      gCtx.clearRect(0, 0, STAGE_W, STAGE_H);

      gCtx.save();
      const cTL = grid[0][0];
      const cTR = grid[0][6];
      const cBR = grid[6][6];
      const cBL = grid[6][0];
      gCtx.strokeStyle =
        nightWeight > 0.5 ? 'rgba(245, 158, 11, 0.28)' : 'rgba(226, 232, 240, 0.22)';
      gCtx.lineWidth = 2.2;
      gCtx.setLineDash([12, 8]);
      gCtx.beginPath();
      gCtx.moveTo(cTL.u * STAGE_W, cTL.v * STAGE_H);
      gCtx.lineTo(cTR.u * STAGE_W, cTR.v * STAGE_H);
      gCtx.lineTo(cBR.u * STAGE_W, cBR.v * STAGE_H);
      gCtx.lineTo(cBL.u * STAGE_W, cBL.v * STAGE_H);
      gCtx.closePath();
      gCtx.stroke();
      gCtx.setLineDash([]);

      gCtx.strokeStyle =
        nightWeight > 0.5 ? 'rgba(226, 232, 240, 0.25)' : 'rgba(248, 250, 252, 0.34)';
      gCtx.lineWidth = 1.6;
      for (let iy = 2; iy <= 4; iy++) {
        for (let ix = 2; ix <= 4; ix++) {
          const cx = grid[iy][ix].u * STAGE_W;
          const cy = grid[iy][ix].v * STAGE_H;
          for (let s = -1; s <= 1; s++) {
            gCtx.beginPath();
            gCtx.moveTo(cx + s * 4 - 8, cy - 4);
            gCtx.lineTo(cx + s * 4 - 4, cy - 6);
            gCtx.moveTo(cx + s * 4 + 4, cy + 6);
            gCtx.lineTo(cx + s * 4 + 8, cy + 4);
            gCtx.stroke();
          }
        }
      }
      gCtx.restore();

      if (duskWeight > 0.01) {
        const duskGrad = gCtx.createLinearGradient(0, 0, STAGE_W, STAGE_H);
        duskGrad.addColorStop(0, `rgba(217, 119, 6, ${0.15 * duskWeight})`);
        duskGrad.addColorStop(0.55, `rgba(180, 83, 9, ${0.09 * duskWeight})`);
        duskGrad.addColorStop(1, `rgba(30, 41, 82, ${0.19 * duskWeight})`);
        gCtx.fillStyle = duskGrad;
        gCtx.fillRect(0, 0, STAGE_W, STAGE_H);
      }
      if (nightWeight > 0.01) {
        gCtx.fillStyle = `rgba(9, 17, 38, ${0.44 * nightWeight})`;
        gCtx.fillRect(0, 0, STAGE_W, STAGE_H);
      }

      if (!reducedMotion) {
        for (let c = 0; c < 3; c++) {
          const prog = ((tSec * 0.016 + c * 0.34) % 1.35) - 0.18;
          const cx = prog * STAGE_W;
          const cy = (0.18 + c * 0.28 + Math.sin(tSec * 0.1 + c) * 0.03) * STAGE_H;
          const cloudGrad = gCtx.createRadialGradient(cx, cy, 40, cx, cy, 340);
          cloudGrad.addColorStop(0, `rgba(12, 22, 42, ${0.085 - nightWeight * 0.04})`);
          cloudGrad.addColorStop(0.6, 'rgba(12, 22, 42, 0.03)');
          cloudGrad.addColorStop(1, 'rgba(12, 22, 42, 0)');
          gCtx.fillStyle = cloudGrad;
          gCtx.beginPath();
          gCtx.ellipse(cx, cy, 340, 155, -0.35, 0, Math.PI * 2);
          gCtx.fill();
        }
      }

      const lampStrength = Math.max(0.18, duskWeight * 0.65 + nightWeight * 0.95);
      for (const b of liveBuildings) {
        if (b.status === 'EMPTY') continue;
        const plot = CITY_PLOTS.find((p) => p.id === b.plotId);
        if (!plot) continue;
        let u = 0.5;
        let v = 0.5;
        if (plot.id === 'p-wall') {
          u = 0.278;
          v = 0.728;
        } else if (plot.id === 'p-seaport') {
          u = 0.748;
          v = 0.212;
        } else if (plot.id === 'p-offshore') {
          u = 0.892;
          v = 0.142;
        } else {
          const pair = uvs[plot.gy * 6 + plot.gx] ?? [0.5, 0.5];
          u = pair[0];
          v = pair[1];
        }
        const bx = u * STAGE_W;
        const by = v * STAGE_H;
        const isCore = b.type === 'hq' || b.type === 'research_center' || b.type === 'seaport';
        const rad = isCore ? 128 : 96;
        const glowColor =
          b.type === 'research_center'
            ? `rgba(125, 211, 252, ${0.3 * lampStrength})`
            : b.type === 'hospital'
              ? `rgba(248, 250, 252, ${0.25 * lampStrength})`
              : `rgba(251, 191, 36, ${(isCore ? 0.38 : 0.26) * lampStrength})`;

        const pool = gCtx.createRadialGradient(bx, by + 4, 8, bx, by + 4, rad);
        pool.addColorStop(0, glowColor);
        pool.addColorStop(0.55, `rgba(245, 158, 11, ${0.1 * lampStrength})`);
        pool.addColorStop(1, 'rgba(245, 158, 11, 0)');
        gCtx.fillStyle = pool;
        gCtx.beginPath();
        gCtx.ellipse(bx, by + 4, rad, rad * 0.54, 0, 0, Math.PI * 2);
        gCtx.fill();
      }

      if (lampStrength > 0.22) {
        for (let iy = 1; iy <= 5; iy++) {
          for (let ix = 1; ix <= 5; ix++) {
            const pt = grid[iy][ix];
            const lx = pt.u * STAGE_W;
            const ly = pt.v * STAGE_H;
            const lGrad = gCtx.createRadialGradient(lx, ly, 2, lx, ly, 36);
            lGrad.addColorStop(0, `rgba(254, 240, 138, ${0.42 * lampStrength})`);
            lGrad.addColorStop(0.5, `rgba(251, 191, 36, ${0.14 * lampStrength})`);
            lGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
            gCtx.fillStyle = lGrad;
            gCtx.beginPath();
            gCtx.ellipse(lx, ly, 36, 20, 0, 0, Math.PI * 2);
            gCtx.fill();

            gCtx.fillStyle = `rgba(255, 251, 235, ${0.75 * lampStrength})`;
            gCtx.beginPath();
            gCtx.arc(lx, ly - 1.5, 1.8, 0, Math.PI * 2);
            gCtx.fill();
          }
        }
      }

      // 2. CONTINUOUS CLOSED-CIRCUIT SIDEWALK PEDESTRIANS (ZERO VEHICLES)
      sCtx.clearRect(0, 0, STAGE_W, STAGE_H);
      const hitboxes: AgentHitbox[] = [];

      const activeAgents = agentsRef.current;
      for (let i = 0; i < activeAgents.length; i++) {
        const ag = activeAgents[i];
        const count = ag.waypoints.length;
        if (count < 2) continue;

        const curIdx = ag.segIdx % count;
        const nextIdx = (curIdx + 1) % count;
        const wpA = ag.waypoints[curIdx];
        const wpB = ag.waypoints[nextIdx];

        const ax0 = wpA.u * STAGE_W;
        const ay0 = wpA.v * STAGE_H;
        const bx0 = wpB.u * STAGE_W;
        const by0 = wpB.v * STAGE_H;
        const segDx = bx0 - ax0;
        const segDy = by0 - ay0;
        const segLen = Math.max(1, Math.hypot(segDx, segDy));

        if (!reducedMotion) {
          if (ag.pauseLeft > 0) {
            ag.pauseLeft -= dt;
          } else {
            ag.segProgress += (ag.baseSpeedPx / segLen) * dt;
            while (ag.segProgress >= 1) {
              ag.segProgress -= 1;
              ag.segIdx = (ag.segIdx + 1) % count;
              const arrivedWp = ag.waypoints[ag.segIdx];
              if (arrivedWp.pauseSec && arrivedWp.pauseSec > 0) {
                ag.pauseLeft = arrivedWp.pauseSec;
                ag.segProgress = 0;
                break;
              }
            }
          }
        }

        const nx = -segDy / segLen;
        const ny = segDx / segLen;
        const px = ax0 + segDx * ag.segProgress + nx * ag.laneOffsetPx;
        const py = ay0 + segDy * ag.segProgress + ny * ag.laneOffsetPx;

        drawStylizedPedestrian(sCtx, {
          x: px,
          y: py,
          dx: segDx,
          role: ag.role,
          isPaused: ag.pauseLeft > 0,
          tSec,
          phaseOffset: ag.phaseOffset,
          isHovered: hoveredAgentIdRef.current === ag.id,
        });

        hitboxes.push({
          id: ag.id,
          x: px,
          y: py - 5,
          radius: 15,
          entity: {
            id: ag.id,
            title: ag.title,
            subtitle: ag.subtitle,
            targetPlotId: ag.targetPlotId,
          },
        });
      }
      hitboxesRef.current = hitboxes;

      if (!reducedMotion) {
        if (Math.random() < 0.24) {
          for (const b of liveBuildings) {
            const shouldEmit =
              b.status === 'CONSTRUCTING' ||
              b.status === 'UPGRADING' ||
              (b.status === 'COMPLETED' &&
                (b.type === 'iron_mine' ||
                  b.type === 'sawmill' ||
                  b.type === 'offshore_rig'));
            if (!shouldEmit) continue;
            const plot = CITY_PLOTS.find((p) => p.id === b.plotId);
            if (!plot) continue;
            const uv =
              plot.id === 'p-offshore'
                ? [0.892, 0.142]
                : (uvs[plot.gy * 6 + plot.gx] ?? [0.5, 0.5]);
            smokePuffs.push({
              x: uv[0] * STAGE_W + (Math.random() - 0.5) * 14,
              y: uv[1] * STAGE_H - 42,
              vx: 7 + Math.random() * 6,
              vy: -15 - Math.random() * 9,
              age: 0,
              life: 2.1 + Math.random() * 1.1,
              size: 4 + Math.random() * 4,
              warm: b.type === 'offshore_rig' || b.status !== 'COMPLETED',
            });
          }
        }

        for (let p = smokePuffs.length - 1; p >= 0; p--) {
          const puff = smokePuffs[p];
          puff.age += dt;
          if (puff.age >= puff.life) {
            smokePuffs.splice(p, 1);
            continue;
          }
          puff.x += puff.vx * dt;
          puff.y += puff.vy * dt;
          const prog = puff.age / puff.life;
          const alpha = Math.sin(prog * Math.PI) * 0.28;
          const rad = puff.size * (1 + prog * 1.8);
          sCtx.fillStyle = puff.warm
            ? `rgba(253, 224, 175, ${alpha})`
            : `rgba(226, 232, 240, ${alpha})`;
          sCtx.beginPath();
          sCtx.arc(puff.x, puff.y, rad, 0, Math.PI * 2);
          sCtx.fill();
        }
      }

      if (lampStrength > 0.2) {
        const lhX = 0.654 * STAGE_W;
        const lhY = 0.056 * STAGE_H;
        const sweepAngle = -0.35 + Math.sin(tSec * 0.45) * 0.75;
        const beamLen = 280;
        const spread = 0.16;

        sCtx.save();
        sCtx.translate(lhX, lhY);
        sCtx.rotate(sweepAngle);
        const beamGrad = sCtx.createLinearGradient(0, 0, beamLen, 0);
        beamGrad.addColorStop(0, `rgba(254, 243, 199, ${0.42 * lampStrength})`);
        beamGrad.addColorStop(0.65, `rgba(253, 230, 138, ${0.12 * lampStrength})`);
        beamGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
        sCtx.fillStyle = beamGrad;
        sCtx.beginPath();
        sCtx.moveTo(0, 0);
        sCtx.lineTo(beamLen, -Math.tan(spread) * beamLen);
        sCtx.lineTo(beamLen, Math.tan(spread) * beamLen);
        sCtx.closePath();
        sCtx.fill();

        sCtx.fillStyle = `rgba(255, 251, 235, ${0.85 * lampStrength})`;
        sCtx.beginPath();
        sCtx.arc(0, 0, 3.2, 0, Math.PI * 2);
        sCtx.fill();
        sCtx.restore();
      }

      for (let b = 0; b < 3; b++) {
        const orbit = tSec * (0.22 + b * 0.04) + b * 2.1;
        const bx = (0.77 + Math.cos(orbit) * 0.095) * STAGE_W;
        const by = (0.11 + Math.sin(orbit * 1.3) * 0.045) * STAGE_H;
        const wingFlap = Math.sin(tSec * 6.5 + b * 1.9) * 2.6;
        sCtx.save();
        sCtx.strokeStyle =
          nightWeight > 0.65 ? 'rgba(203, 213, 225, 0.45)' : 'rgba(248, 250, 252, 0.85)';
        sCtx.lineWidth = 1.4;
        sCtx.lineCap = 'round';
        sCtx.beginPath();
        sCtx.moveTo(bx - 5.5, by - wingFlap);
        sCtx.quadraticCurveTo(bx - 2.2, by - 2.2, bx, by);
        sCtx.quadraticCurveTo(bx + 2.2, by - 2.2, bx + 5.5, by - wingFlap);
        sCtx.stroke();
        sCtx.restore();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(stepAndDraw);
      }
    };

    rafId = requestAnimationFrame(stepAndDraw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    hitTestRef.current = (x: number, y: number): CityLivingEntityHover | null => {
      for (let i = hitboxesRef.current.length - 1; i >= 0; i--) {
        const h = hitboxesRef.current[i];
        if (Math.hypot(x - h.x, y - h.y) <= h.radius) {
          return h.entity;
        }
      }
      return null;
    };
    return () => {
      hitTestRef.current = null;
    };
  }, [hitTestRef]);

  return (
    <>
      <canvas
        ref={groundFxCanvasRef}
        width={STAGE_W}
        height={STAGE_H}
        className="pointer-events-none absolute inset-0 w-full h-full"
      />
      <canvas
        ref={skyEntityCanvasRef}
        width={STAGE_W}
        height={STAGE_H}
        className="pointer-events-none absolute inset-0 w-full h-full"
      />
    </>
  );
};
