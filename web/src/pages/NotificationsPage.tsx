/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { NotificationsList } from "../components/ui/common/NotificationsList";
import { Stack } from "../components/ui/common/Stack";

export function NotificationsPage() {
  return (
    <Stack staggerFromEdge="start">
      <NotificationsList />
    </Stack>
  );
}
