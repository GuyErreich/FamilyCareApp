/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const LONG_PRESS_MS = 450;
const DRAG_THRESHOLD_COARSE_PX = 8;
const DRAG_THRESHOLD_FINE_PX = 18;

export type GestureOutcome = "tap" | "long-press" | "drag-start" | "drag-move" | "drag-end";

interface UsePlannerPointerGestureOptions {
  onTap: () => void;
  onLongPress: () => void;
  onDragStart: () => void;
  onDragMove: (deltaY: number) => void;
  onDragEnd: () => void;
  disabled?: boolean;
  /** Touch uses a lower drag threshold; mouse needs more slack so clicks do not move the block. */
  coarsePointer?: boolean;
  /** When false, pointer movement opens edit/tap only — drag requires a selected event. */
  canDrag?: boolean;
}

export function usePlannerPointerGesture({
  onTap,
  onLongPress,
  onDragStart,
  onDragMove,
  onDragEnd,
  disabled = false,
  coarsePointer = false,
  canDrag = false,
}: UsePlannerPointerGestureOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const originRef = useRef({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const longPressFiredRef = useRef(false);
  const didDragRef = useRef(false);
  const suppressClickRef = useRef(false);
  const pointerActiveRef = useRef(false);
  const canDragRef = useRef(canDrag);
  const [isDragging, setIsDragging] = useState(false);
  const dragThresholdPx = coarsePointer ? DRAG_THRESHOLD_COARSE_PX : DRAG_THRESHOLD_FINE_PX;

  useEffect(() => {
    canDragRef.current = canDrag;
  }, [canDrag]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerActiveRef.current = true;
    originRef.current = { x: e.clientX, y: e.clientY };
    draggingRef.current = false;
    longPressFiredRef.current = false;
    didDragRef.current = false;
    suppressClickRef.current = false;

    clearTimer();
    timerRef.current = setTimeout(() => {
      if (!draggingRef.current) {
        longPressFiredRef.current = true;
        suppressClickRef.current = true;
        navigator.vibrate?.(12);
        onLongPress();
      }
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (disabled || !pointerActiveRef.current) return;
    const dy = e.clientY - originRef.current.y;
    const dx = e.clientX - originRef.current.x;
    const dist = Math.hypot(dx, dy);

    if (!draggingRef.current && dist > dragThresholdPx) {
      if (!canDragRef.current) {
        suppressClickRef.current = true;
        return;
      }
      clearTimer();
      draggingRef.current = true;
      didDragRef.current = true;
      suppressClickRef.current = true;
      setIsDragging(true);
      onDragStart();
    }

    if (draggingRef.current) {
      e.preventDefault();
      onDragMove(dy);
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    if (disabled) return;
    pointerActiveRef.current = false;
    clearTimer();

    if (draggingRef.current) {
      draggingRef.current = false;
      setIsDragging(false);
      onDragEnd();
    } else if (coarsePointer && !longPressFiredRef.current) {
      const dy = Math.abs(e.clientY - originRef.current.y);
      const dx = Math.abs(e.clientX - originRef.current.x);
      if (dy < dragThresholdPx && dx < dragThresholdPx) {
        onTap();
      }
    }

    longPressFiredRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  const onPointerCancel = () => {
    pointerActiveRef.current = false;
    clearTimer();
    if (draggingRef.current) {
      draggingRef.current = false;
      setIsDragging(false);
      onDragEnd();
    }
    longPressFiredRef.current = false;
  };

  const handleClick = useCallback(() => {
    if (suppressClickRef.current || didDragRef.current) return;
    onTap();
  }, [onTap]);

  return {
    isDragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      ...(coarsePointer ? {} : { onClick: handleClick }),
    },
  };
}
