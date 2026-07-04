/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { Bell } from "lucide-react";
import { useMemo, useState } from "react";
import { useUpdateFamilySettings } from "../../../hooks/family/useFamilyData";
import {
  formatReminderOffsetsSummary,
  normalizeReminderOffsets,
  REMINDER_PRESETS,
  reminderOffsetsOrDefault,
  toggleReminderOffset,
} from "../../../lib/reminders";
import { ListRow } from "../common/ListRow";

interface ReminderDefaultsPickerProps {
  offsets: number[] | null | undefined;
}

export function ReminderDefaultsPicker({ offsets }: ReminderDefaultsPickerProps) {
  const updateSettings = useUpdateFamilySettings();
  const [optimisticOffsets, setOptimisticOffsets] = useState<number[] | null>(null);
  const savedOffsets = useMemo(
    () => reminderOffsetsOrDefault(offsets),
    [offsets],
  );
  const displayOffsets = optimisticOffsets ?? savedOffsets;

  const commitOffsets = async (next: number[]) => {
    const normalized = normalizeReminderOffsets(next);
    setOptimisticOffsets(normalized);
    try {
      await updateSettings.mutateAsync({ default_reminder_offset_minutes: normalized });
    } catch {
      setOptimisticOffsets(null);
      return;
    }
    setOptimisticOffsets(null);
  };

  const toggle = (minutes: number) => {
    void commitOffsets(toggleReminderOffset(displayOffsets, minutes));
  };

  return (
    <>
      <ListRow
        icon={Bell}
        label="Default shift reminders"
        value="Applied to new shifts and Google Calendar events"
      />
      <div className="reminder-defaults" role="group" aria-label="Default reminder times">
        {REMINDER_PRESETS.map((preset) => {
          const selected = displayOffsets.includes(preset.minutes);
          return (
            <button
              key={preset.minutes}
              type="button"
              className={[
                "reminder-defaults__option",
                selected ? "reminder-defaults__option--selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={selected}
              disabled={updateSettings.isPending}
              onClick={() => toggle(preset.minutes)}
            >
              <span className="reminder-defaults__check" aria-hidden>
                {selected ? "✓" : ""}
              </span>
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>
      <p className="muted reminder-defaults__hint">
        {displayOffsets.length
          ? `Remind ${formatReminderOffsetsSummary(displayOffsets).toLowerCase()}.`
          : "No default reminders — turn on at least one option above."}
      </p>
    </>
  );
}
