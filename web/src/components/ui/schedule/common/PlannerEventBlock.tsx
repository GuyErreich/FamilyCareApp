/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { useEffect, useRef, type KeyboardEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useCoarsePointer } from "../../../../hooks/ui/useCoarsePointer";
import { usePlannerPointerGesture } from "../../../../hooks/schedule/usePlannerPointerGesture";
import { SCHEDULE } from "../../../../lib/constants";
import { PLANNER_DRAG_SPRING } from "../../../../lib/motion";
import { formatTimeRange } from "../../../../lib/slotOverlap";

export type PlannerItemKind = "shift" | "unavail";

export interface PlannerEventModel {
  key: string;
  kind: PlannerItemKind;
  id: string;
  label: string;
  color: string;
  startHour: number;
  startMinute: number;
  durationMinutes: number;
}

interface PlannerEventBlockProps {
  event: PlannerEventModel;
  marked: boolean;
  isDragging: boolean;
  hasConflict: boolean;
  displayStartHour?: number;
  displayStartMinute?: number;
  selectionMode: boolean;
  onTap: (event: PlannerEventModel) => void;
  onLongPress: (event: PlannerEventModel) => void;
  onDragStart: (event: PlannerEventModel) => void;
  onDragMove: (event: PlannerEventModel, deltaY: number) => void;
  onDragEnd: (event: PlannerEventModel) => void;
}

export function PlannerEventBlock({
  event,
  marked,
  isDragging,
  hasConflict,
  displayStartHour,
  displayStartMinute,
  selectionMode,
  onTap,
  onLongPress,
  onDragStart,
  onDragMove,
  onDragEnd,
}: PlannerEventBlockProps) {
  const reduceMotion = useReducedMotion();
  const coarsePointer = useCoarsePointer();
  const wasMarkedRef = useRef(marked);

  useEffect(() => {
    if (marked && !wasMarkedRef.current) {
      navigator.vibrate?.(8);
    }
    wasMarkedRef.current = marked;
  }, [marked]);

  const { handlers } = usePlannerPointerGesture({
    onTap: () => onTap(event),
    onLongPress: () => onLongPress(event),
    onDragStart: () => onDragStart(event),
    onDragMove: (deltaY) => onDragMove(event, deltaY),
    onDragEnd: () => onDragEnd(event),
    coarsePointer,
    canDrag: marked,
  });

  const labelHour = displayStartHour ?? event.startHour;
  const labelMinute = displayStartMinute ?? event.startMinute;
  const timeLabel = formatTimeRange(labelHour, labelMinute, event.durationMinutes);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onTap(event);
    }
  };

  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label={`${event.label}, ${timeLabel}`}
      className={[
        "planner-event",
        event.kind === "unavail" ? "planner-event--unavail" : "",
        marked ? "planner-event--marked" : "",
        isDragging ? "planner-event--dragging" : "",
        hasConflict ? "planner-event--conflict" : "",
        selectionMode ? "planner-event--selectable" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        ["--event-color" as string]: event.color,
      }}
      initial={false}
      animate={{
        filter: isDragging && !reduceMotion ? "brightness(1.05)" : "brightness(1)",
      }}
      transition={reduceMotion ? { duration: 0.12 } : PLANNER_DRAG_SPRING}
      onKeyDown={onKeyDown}
      {...handlers}
    >
      <span className="planner-event__accent" aria-hidden />
      <span className="planner-event__body">
        <span className="planner-event__name">{event.label}</span>
        <span className="planner-event__time">{timeLabel}</span>
      </span>
      {marked ? (
        <span className="planner-event__mark" aria-hidden>
          <Check size={14} strokeWidth={3} />
        </span>
      ) : null}
    </motion.div>
  );
}

export function eventTop(startHour: number, startMinute: number): number {
  return (startHour * 60 + startMinute) * SCHEDULE.heightPerMinute;
}

export function eventHeight(durationMinutes: number): number {
  return durationMinutes * SCHEDULE.heightPerMinute;
}
