/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, it } from "vitest";
import {
  formatReminderOffsetsSummary,
  normalizeReminderOffsets,
  reminderOffsetsOrDefault,
  toggleReminderOffset,
} from "./reminders";

describe("reminders", () => {
  it("normalizes and sorts preset offsets", () => {
    expect(normalizeReminderOffsets([15, 1440, 60, 999])).toEqual([1440, 60, 15]);
  });

  it("falls back to defaults when empty", () => {
    expect(reminderOffsetsOrDefault([])).toEqual([1440, 60, 15]);
    expect(reminderOffsetsOrDefault(null)).toEqual([1440, 60, 15]);
  });

  it("toggles preset offsets", () => {
    expect(toggleReminderOffset([1440, 60, 15], 60)).toEqual([1440, 15]);
    expect(toggleReminderOffset([1440, 15], 60)).toEqual([1440, 60, 15]);
  });

  it("formats summary labels", () => {
    expect(formatReminderOffsetsSummary([1440, 60, 15])).toBe(
      "24 hours before, 1 hour before, 15 minutes before",
    );
  });
});
