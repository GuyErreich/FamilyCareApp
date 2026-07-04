/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import {
  BULK_DISMISS_STAGGER_S,
  EASE_IN,
  SWIPE_DISMISS_DURATION_S,
  SWIPE_DISMISS_PX,
  SWIPE_DISMISS_VELOCITY,
} from "../../../lib/motion";
import { playClickSound } from "../../../lib/sound/interactionSounds";

interface NotificationSwipeRowProps {
  children: ReactNode;
  onDismissStart: () => void;
  bulkDismiss?: {
    active: boolean;
    order: number;
  };
}

export function NotificationSwipeRow({
  children,
  onDismissStart,
  bulkDismiss,
}: NotificationSwipeRowProps) {
  const reduceMotion = useReducedMotion();
  const didDragRef = useRef(false);
  const dismissingRef = useRef(false);
  const x = useMotionValue(0);
  const opacity = useMotionValue(1);

  const runDismiss = useCallback(
    (direction: 1 | -1, withFeedback = true) => {
      if (dismissingRef.current) return;
      dismissingRef.current = true;
      onDismissStart();

      if (withFeedback) {
        playClickSound();
        navigator.vibrate?.(12);
      }

      const exitDistance = typeof window !== "undefined" ? window.innerWidth : 400;
      void Promise.all([
        animate(x, direction * exitDistance, { duration: SWIPE_DISMISS_DURATION_S, ease: EASE_IN }),
        animate(opacity, 0, { duration: SWIPE_DISMISS_DURATION_S, ease: EASE_IN }),
      ]);
    },
    [onDismissStart, opacity, x],
  );

  useEffect(() => {
    if (!bulkDismiss?.active || reduceMotion || dismissingRef.current) return;

    const direction: 1 | -1 = bulkDismiss.order % 2 === 0 ? -1 : 1;
    const delayMs = bulkDismiss.order * BULK_DISMISS_STAGGER_S * 1000;
    const timer = window.setTimeout(() => {
      runDismiss(direction, false);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [bulkDismiss?.active, bulkDismiss?.order, reduceMotion, runDismiss]);

  if (reduceMotion) {
    return <>{children}</>;
  }

  const onDragStart = () => {
    if (bulkDismiss?.active) return;
    didDragRef.current = false;
  };

  const onDrag = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 8) {
      didDragRef.current = true;
    }
  };

  const onDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (dismissingRef.current || bulkDismiss?.active) return;

    const { offset, velocity } = info;
    const shouldDismiss =
      Math.abs(offset.x) > SWIPE_DISMISS_PX ||
      Math.abs(velocity.x) > SWIPE_DISMISS_VELOCITY;

    if (shouldDismiss) {
      const direction: 1 | -1 = offset.x >= 0 ? 1 : -1;
      runDismiss(direction);
      return;
    }

    didDragRef.current = false;
    void animate(x, 0, { type: "spring", stiffness: 420, damping: 32 });
  };

  return (
    <div className="notification-swipe-row">
      <div className="notification-swipe-row__underlay" aria-hidden>
        <X size={20} />
      </div>
      <motion.div
        className="notification-swipe-row__surface"
        style={{ x, opacity, touchAction: "pan-y" }}
        drag={bulkDismiss?.active ? false : "x"}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.4}
        onDragStart={onDragStart}
        onDrag={onDrag}
        onDragEnd={onDragEnd}
      >
        <div
          className="notification-swipe-row__content"
          onClickCapture={(event) => {
            if (didDragRef.current) {
              event.preventDefault();
              event.stopPropagation();
              didDragRef.current = false;
            }
          }}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
}
