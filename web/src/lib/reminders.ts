/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { DEFAULT_REMINDER_OFFSETS_MINUTES } from "./constants";

export interface ReminderPreset {
  minutes: number;
  label: string;
}

/** Preset reminder offsets shown in Settings and applied to new shifts. */
export const REMINDER_PRESETS: ReminderPreset[] = [
  { minutes: 24 * 60, label: "24 hours before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 15, label: "15 minutes before" },
];

export function normalizeReminderOffsets(offsets: number[]): number[] {
  const allowed = new Set(REMINDER_PRESETS.map((preset) => preset.minutes));
  return [...new Set(offsets.filter((minutes) => allowed.has(minutes)))].sort(
    (a, b) => b - a,
  );
}

export function reminderOffsetsOrDefault(offsets: number[] | null | undefined): number[] {
  if (!offsets?.length) return DEFAULT_REMINDER_OFFSETS_MINUTES;
  const normalized = normalizeReminderOffsets(offsets);
  return normalized.length ? normalized : DEFAULT_REMINDER_OFFSETS_MINUTES;
}

export function formatReminderOffsetsSummary(offsets: number[]): string {
  const normalized = normalizeReminderOffsets(offsets);
  if (!normalized.length) return "No reminders";
  return normalized
    .map((minutes) => REMINDER_PRESETS.find((preset) => preset.minutes === minutes)?.label)
    .filter(Boolean)
    .join(", ");
}

export function toggleReminderOffset(current: number[], minutes: number): number[] {
  const normalized = normalizeReminderOffsets(current);
  if (normalized.includes(minutes)) {
    return normalized.filter((value) => value !== minutes);
  }
  return normalizeReminderOffsets([...normalized, minutes]);
}
