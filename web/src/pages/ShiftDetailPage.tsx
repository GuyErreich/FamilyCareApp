/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/ui/common/AsyncStates";
import { Button } from "../components/ui/common/Button";
import { Card } from "../components/ui/common/Card";
import { FormActionBar } from "../components/ui/common/FormActionBar";
import { FormPage } from "../components/ui/common/FormPage";
import { FormStack } from "../components/ui/common/FormStack";
import { MemberAvatar } from "../components/ui/common/MemberAvatar";
import { useSheetNavigation } from "../hooks/ui/useSheetNavigation";
import { useFamilyMembers, useShift } from "../hooks/family/useFamilyData";
import { ROUTES } from "../lib/constants";
import { formatShiftRange } from "../lib/dates";

function DetailField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="detail-field__value">{children}</div>
    </div>
  );
}

export function ShiftDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { closeSheet, openSheet } = useSheetNavigation();
  const shiftQuery = useShift(id);
  const membersQuery = useFamilyMembers();

  if (!id) {
    return <ErrorState message="Shift not found." />;
  }

  if (shiftQuery.isLoading || membersQuery.isLoading) {
    return <LoadingState label="Loading shift…" />;
  }

  if (shiftQuery.error) {
    return <ErrorState message={shiftQuery.error.message} />;
  }

  const shift = shiftQuery.data;
  if (!shift) {
    return <ErrorState message="Shift not found." />;
  }

  const member = (membersQuery.data ?? []).find((m) => m.id === shift.assigned_member_id);
  const when = formatShiftRange(
    shift.shift_date,
    shift.start_hour,
    shift.start_minute,
    shift.duration_minutes,
  );

  return (
    <FormPage>
      <Card>
        <FormStack gap="lg">
          <div className="shift-detail-header">
            <MemberAvatar
              name={member?.name ?? "Companion"}
              colorHex={member?.color_hex}
              size="lg"
            />
            <div className="shift-detail-header__body">
              <div className="shift-detail-header__name">{member?.name ?? "Companion"}</div>
              <div className="shift-detail-header__when">{when}</div>
            </div>
          </div>
          <DetailField label="Duration">{shift.duration_minutes} minutes</DetailField>
          {shift.notes?.trim() ? <DetailField label="Notes">{shift.notes}</DetailField> : null}
        </FormStack>
      </Card>

      <FormActionBar>
        <Button variant="secondary" onClick={closeSheet}>
          Close
        </Button>
        <Button onClick={() => openSheet(ROUTES.shiftEdit(id))}>Edit shift</Button>
      </FormActionBar>
    </FormPage>
  );
}
