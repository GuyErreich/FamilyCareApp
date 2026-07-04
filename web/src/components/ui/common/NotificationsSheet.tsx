/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { useNavigate } from "react-router-dom";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { NotificationsList } from "./NotificationsList";
import { usePushNotifications } from "../../../hooks/notifications/usePushNotifications";
import { ROUTES } from "../../../lib/constants";

interface NotificationsSheetProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationsSheet({ open, onClose }: NotificationsSheetProps) {
  const navigate = useNavigate();
  const push = usePushNotifications();

  const onEnablePush = () => {
    onClose();
    navigate(ROUTES.settings);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Notifications"
      actions={
        push.supported && !push.subscribed ? (
          <Button fullWidth onClick={onEnablePush}>
            Enable push alerts in Settings
          </Button>
        ) : null
      }
    >
      <NotificationsList onNotificationOpened={onClose} />
    </BottomSheet>
  );
}
