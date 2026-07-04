/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { startOfDay } from "./dates";

const VIEW_KEY = "familycare-calendar-view";

export type CalendarView = "month" | "day";

/** First day of the current month — month grid anchor. */
export function currentCalendarMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

/** Start of today — selected day in month grid and day planner. */
export function currentCalendarSelectedDate(): Date {
  return startOfDay(new Date());
}

export function readCalendarView(): CalendarView {
  const stored = sessionStorage.getItem(VIEW_KEY);
  return stored === "day" ? "day" : "month";
}

export function writeCalendarView(view: CalendarView): void {
  sessionStorage.setItem(VIEW_KEY, view);
}

/** Tab bar Calendar tap always opens the month grid. */
export function resetCalendarSessionView(): void {
  writeCalendarView("month");
}
