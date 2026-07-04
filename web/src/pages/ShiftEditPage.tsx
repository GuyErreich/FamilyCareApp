/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { useParams } from "react-router-dom";
import { ShiftFormPage } from "./ShiftFormPage";

export function ShiftEditPage() {
  const { id } = useParams<{ id: string }>();
  return <ShiftFormPage shiftId={id} />;
}
