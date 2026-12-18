import { useEffect, useRef } from 'react';
import type React from 'react';

export interface MapCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface UseMapGesturesOptions {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  targetCamRef: React.MutableRefObject<MapCamera>;
  currentCamRef: React.MutableRefObject<MapCamera>;
  minZoom: number;
  maxZoom: number;
  clampPan: (x: number, y: number, zoom: number) => { x: number; y: number };
  /** CSS pixels per 1 camera translation unit (1 for pixel-space stage, svgScale for SVG viewBox) */
  getCoordScale?: (rect: DOMRect) => number;
  onCameraTransform?: (cam: MapCamera) => void;
  onHoverMove?: (clientX: number, clientY: number) => void;
}

interface TouchPoint {
  x: number;
  y: number;
}

function isMapControlTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-map-control="true"]'));
}

export function useMapGestures({
  viewportRef,
  targetCamRef,
  currentCamRef,
  minZoom,
  maxZoom,
  clampPan,
  getCoordScale,
  onCameraTransform,
  onHoverMove,
}: UseMapGesturesOptions) {
  const dragRef = useRef<{
    active: boolean;
    pinching: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    moved: boolean;
    hadMultiTouch: boolean;
  }>({
    active: false,
    pinching: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
    moved: false,
    hadMultiTouch: false,
  });

  const pinchRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
  } | null>(null);

  const mouseActiveRef = useRef(false);

  // Latest callbacks in refs so native listeners stay bound once without churn
  const optsRef = useRef({
    minZoom,
    maxZoom,
    clampPan,
    getCoordScale,
    onCameraTransform,
    onHoverMove,
  });
  optsRef.current = {
    minZoom,
    maxZoom,
    clampPan,
    getCoordScale,
    onCameraTransform,
    onHoverMove,
  };

  // Damped spring / 1:1 touch-locked animation loop
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let prevMs = performance.now();

    optsRef.current.onCameraTransform?.(currentCamRef.current);

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - prevMs) / 1000));
      prevMs = nowMs;

      const t = targetCamRef.current;
      const c = currentCamRef.current;

      if (reducedMotion || dragRef.current.pinching) {
        if (c.x !== t.x || c.y !== t.y || c.zoom !== t.zoom) {
          c.x = t.x;
          c.y = t.y;
          c.zoom = t.zoom;
          optsRef.current.onCameraTransform?.(c);
        }
      } else {
        const stiffness = dragRef.current.active ? 44 : 11.5;
        const alpha = 1 - Math.exp(-stiffness * dt);
        const dx = t.x - c.x;
        const dy = t.y - c.y;
        const dz = t.zoom - c.zoom;
        if (Math.abs(dx) > 0.04 || Math.abs(dy) > 0.04 || Math.abs(dz) > 0.00015) {
          c.x += dx * alpha;
          c.y += dy * alpha;
          c.zoom += dz * alpha;
          optsRef.current.onCameraTransform?.(c);
        } else if (c.x !== t.x || c.y !== t.y || c.zoom !== t.zoom) {
          c.x = t.x;
          c.y = t.y;
          c.zoom = t.zoom;
          optsRef.current.onCameraTransform?.(c);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [currentCamRef, targetCamRef]);

  // Native non-passive TouchEvent engine for rock-solid mobile 1-finger pan + 2-finger pinch/pan
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const getScale = () => {
      const rect = vp.getBoundingClientRect();
      const s = optsRef.current.getCoordScale?.(rect) ?? 1;
      return { rect, scale: s > 0 ? s : 1 };
    };

    const readTouchPair = (touches: TouchList): [TouchPoint, TouchPoint] => [
      { x: touches[0].clientX, y: touches[0].clientY },
      { x: touches[1].clientX, y: touches[1].clientY },
    ];

    const onTouchStart = (e: TouchEvent) => {
      if (isMapControlTarget(e.target)) return;

      const d = dragRef.current;
      const nowMs = performance.now();

      if (e.touches.length >= 2) {
        if (e.cancelable) e.preventDefault();
        const [p0, p1] = readTouchPair(e.touches);
        pinchRef.current = {
          dist: Math.hypot(p1.x - p0.x, p1.y - p0.y),
          midX: (p0.x + p1.x) * 0.5,
          midY: (p0.y + p1.y) * 0.5,
        };
        d.active = false;
        d.pinching = true;
        d.hadMultiTouch = true;
        d.moved = true;
        d.vx = 0;
        d.vy = 0;
        return;
      }

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        pinchRef.current = null;
        d.active = true;
        d.pinching = false;
        d.hadMultiTouch = false;
        d.moved = false;
        d.startX = touch.clientX;
        d.startY = touch.clientY;
        d.lastX = touch.clientX;
        d.lastY = touch.clientY;
        d.lastTime = nowMs;
        d.vx = 0;
        d.vy = 0;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isMapControlTarget(e.target) && !dragRef.current.active && !dragRef.current.pinching) {
        return;
      }

      const d = dragRef.current;
      const { minZoom: zMin, maxZoom: zMax, clampPan: clamp } = optsRef.current;

      if (e.touches.length >= 2) {
        if (e.cancelable) e.preventDefault();
        const [p0, p1] = readTouchPair(e.touches);
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const midX = (p0.x + p1.x) * 0.5;
        const midY = (p0.y + p1.y) * 0.5;
        const prev = pinchRef.current;

        d.pinching = true;
        d.active = false;
        d.hadMultiTouch = true;
        d.moved = true;

        if (prev && prev.dist > 6 && dist > 6) {
          const { rect, scale } = getScale();
          const t = targetCamRef.current;
          const zoomRatio = dist / prev.dist;
          const nextZoom = Math.max(zMin, Math.min(zMax, t.zoom * zoomRatio));
          const effectiveRatio = nextZoom / t.zoom;

          const centerX = rect.left + rect.width * 0.5;
          const centerY = rect.top + rect.height * 0.5;
          const prevCx = (prev.midX - centerX) / scale;
          const prevCy = (prev.midY - centerY) / scale;
          const cx = (midX - centerX) / scale;
          const cy = (midY - centerY) / scale;

          // Keep the world point under the previous pinch midpoint anchored under the new midpoint
          const nextX = cx - (prevCx - t.x) * effectiveRatio;
          const nextY = cy - (prevCy - t.y) * effectiveRatio;
          const clamped = clamp(nextX, nextY, nextZoom);
          targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
        }

        pinchRef.current = { dist, midX, midY };
        return;
      }

      if (e.touches.length === 1 && d.active) {
        if (e.cancelable) e.preventDefault();
        const touch = e.touches[0];
        const totalDist = Math.hypot(touch.clientX - d.startX, touch.clientY - d.startY);
        if (totalDist > 6) {
          d.moved = true;
        }

        const { scale } = getScale();
        const stepDx = (touch.clientX - d.lastX) / scale;
        const stepDy = (touch.clientY - d.lastY) / scale;
        const nowMs = performance.now();
        const dtSec = Math.max(0.008, (nowMs - d.lastTime) / 1000);

        d.vx = d.vx * 0.45 + (stepDx / dtSec) * 0.55;
        d.vy = d.vy * 0.45 + (stepDy / dtSec) * 0.55;
        d.lastX = touch.clientX;
        d.lastY = touch.clientY;
        d.lastTime = nowMs;

        const t = targetCamRef.current;
        const clamped = clamp(t.x + stepDx, t.y + stepDy, t.zoom);
        targetCamRef.current = { ...t, x: clamped.x, y: clamped.y };
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const d = dragRef.current;

      if (e.touches.length >= 2) {
        const [p0, p1] = readTouchPair(e.touches);
        pinchRef.current = {
          dist: Math.hypot(p1.x - p0.x, p1.y - p0.y),
          midX: (p0.x + p1.x) * 0.5,
          midY: (p0.y + p1.y) * 0.5,
        };
        d.pinching = true;
        d.active = false;
        d.moved = true;
        return;
      }

      if (e.touches.length === 1) {
        // Seamless transition from 2 fingers back to 1-finger pan without jump
        const remaining = e.touches[0];
        pinchRef.current = null;
        d.pinching = false;
        d.active = true;
        d.moved = true;
        d.startX = remaining.clientX;
        d.startY = remaining.clientY;
        d.lastX = remaining.clientX;
        d.lastY = remaining.clientY;
        d.lastTime = performance.now();
        d.vx = 0;
        d.vy = 0;
        return;
      }

      // All fingers lifted
      pinchRef.current = null;
      const wasActivePan = d.active && !d.hadMultiTouch && d.moved;
      d.active = false;
      d.pinching = false;

      if (wasActivePan && Math.hypot(d.vx, d.vy) > 75 && performance.now() - d.lastTime < 90) {
        const t = targetCamRef.current;
        const clamped = optsRef.current.clampPan(
          t.x + d.vx * 0.14,
          t.y + d.vy * 0.14,
          t.zoom
        );
        targetCamRef.current = { ...t, x: clamped.x, y: clamped.y };
      }
      d.vx = 0;
      d.vy = 0;
    };

    vp.addEventListener('touchstart', onTouchStart, { passive: false });
    vp.addEventListener('touchmove', onTouchMove, { passive: false });
    vp.addEventListener('touchend', onTouchEnd, { passive: true });
    vp.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      vp.removeEventListener('touchstart', onTouchStart);
      vp.removeEventListener('touchmove', onTouchMove);
      vp.removeEventListener('touchend', onTouchEnd);
      vp.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [targetCamRef, viewportRef]);

  const stepZoomAnchored = (deltaZoom: number, clientX?: number, clientY?: number) => {
    const t = targetCamRef.current;
    const nextZoom = Math.max(minZoom, Math.min(maxZoom, Number((t.zoom + deltaZoom).toFixed(3))));
    if (nextZoom === t.zoom) return;

    const vp = viewportRef.current;
    const ratio = nextZoom / t.zoom;
    if (vp && clientX !== undefined && clientY !== undefined) {
      const rect = vp.getBoundingClientRect();
      const scale = getCoordScale?.(rect) ?? 1;
      const cx = (clientX - (rect.left + rect.width * 0.5)) / scale;
      const cy = (clientY - (rect.top + rect.height * 0.5)) / scale;
      const nextX = cx - (cx - t.x) * ratio;
      const nextY = cy - (cy - t.y) * ratio;
      const clamped = clampPan(nextX, nextY, nextZoom);
      targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
    } else {
      const clamped = clampPan(t.x * ratio, t.y * ratio, nextZoom);
      targetCamRef.current = { x: clamped.x, y: clamped.y, zoom: nextZoom };
    }
  };

  // Mouse / Pen pointer handlers (touch is handled strictly by native TouchEvent engine above)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isMapControlTarget(e.target)) return;

    mouseActiveRef.current = true;
    const d = dragRef.current;
    d.active = true;
    d.pinching = false;
    d.hadMultiTouch = false;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastTime = performance.now();
    d.vx = 0;
    d.vy = 0;
    d.moved = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (!mouseActiveRef.current) {
      onHoverMove?.(e.clientX, e.clientY);
      return;
    }

    const d = dragRef.current;
    if (!d.active) return;

    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 5) {
      d.moved = true;
    }

    const vp = viewportRef.current;
    const scale = vp ? getCoordScale?.(vp.getBoundingClientRect()) ?? 1 : 1;
    const stepDx = (e.clientX - d.lastX) / scale;
    const stepDy = (e.clientY - d.lastY) / scale;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastTime = performance.now();

    const t = targetCamRef.current;
    const clamped = clampPan(t.x + stepDx, t.y + stepDy, t.zoom);
    targetCamRef.current = { ...t, x: clamped.x, y: clamped.y };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    mouseActiveRef.current = false;
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isMapControlTarget(e.target)) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    stepZoomAnchored(delta, e.clientX, e.clientY);
  };

  const canTap = () => !dragRef.current.moved && !dragRef.current.hadMultiTouch;

  return {
    dragRef,
    canTap,
    stepZoomAnchored,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
  };
}
