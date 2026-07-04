/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Bell, ChevronRight } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { AnimatedListItem } from "./AnimatedListItem";
import { Button } from "./Button";
import { Card } from "./Card";
import { NotificationSwipeRow } from "./NotificationSwipeRow";
import { Stack } from "./Stack";
import { EmptyState, ErrorState, LoadingState } from "./AsyncStates";
import { useSheetNavigation } from "../../../hooks/ui/useSheetNavigation";
import { ROUTES } from "../../../lib/constants";
import { formatError } from "../../../lib/errors";
import {
  BULK_DISMISS_STAGGER_S,
  MICRO_TRANSITION,
  NOTIFICATION_LIST_EXIT_SPRING,
  SWIPE_DISMISS_DURATION_S,
} from "../../../lib/motion";
import type { AppNotification } from "../../../lib/database.types";
import { playClickSound } from "../../../lib/sound/interactionSounds";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "../../../hooks/family/useFamilyData";

function formatNotificationWhen(createdAt: string): string {
  return new Date(createdAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

interface NotificationsListProps {
  onNotificationOpened?: () => void;
}

export function NotificationsList({ onNotificationOpened }: NotificationsListProps) {
  const reduceMotion = useReducedMotion();
  const { openSheet } = useSheetNavigation();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const notificationsQuery = useNotifications();
  const [bulkClearing, setBulkClearing] = useState(false);
  const [dismissingIds, setDismissingIds] = useState<Set<string>>(() => new Set());
  const [bulkDismissOrders, setBulkDismissOrders] = useState<Map<string, number>>(() => new Map());
  const bulkClearingRef = useRef(false);
  const bulkTargetCountRef = useRef(0);
  const bulkExitedCountRef = useRef(0);

  const addDismissedId = useCallback((id: string) => {
    setDismissingIds((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }, []);

  const finishBulkClear = useCallback(() => {
    bulkClearingRef.current = false;
    markAllRead.mutate(undefined, {
      onSettled: () => {
        setBulkClearing(false);
        setDismissingIds(new Set());
        setBulkDismissOrders(new Map());
        bulkExitedCountRef.current = 0;
      },
    });
  }, [markAllRead]);

  const onNotificationExitComplete = useCallback(
    (notificationId: string) => {
      if (bulkClearingRef.current) {
        bulkExitedCountRef.current += 1;
        if (bulkExitedCountRef.current >= bulkTargetCountRef.current) {
          finishBulkClear();
        }
        return;
      }

      markRead.mutate(notificationId);
    },
    [finishBulkClear, markRead],
  );

  if (notificationsQuery.isLoading) {
    return <LoadingState label="Loading notifications…" />;
  }

  if (notificationsQuery.error) {
    return <ErrorState message={formatError(notificationsQuery.error)} />;
  }

  const unreadNotifications = (notificationsQuery.data ?? []).filter(
    (notification) => !notification.read,
  );

  const visibleNotifications = unreadNotifications.filter(
    (notification) => !dismissingIds.has(notification.id),
  );

  const onNotificationClick = (notification: AppNotification) => {
    if (bulkClearing) return;
    markRead.mutate(notification.id);
    if (notification.shift_id) {
      onNotificationOpened?.();
      openSheet(ROUTES.shiftView(notification.shift_id));
    }
  };

  const onDismissStart = (notificationId: string) => {
    addDismissedId(notificationId);
  };

  const onClearAll = () => {
    if (unreadNotifications.length === 0 || bulkClearing || markAllRead.isPending) return;

    if (reduceMotion) {
      markAllRead.mutate();
      return;
    }

    playClickSound();
    navigator.vibrate?.(16);
    bulkTargetCountRef.current = unreadNotifications.length;
    bulkExitedCountRef.current = 0;
    bulkClearingRef.current = true;
    setBulkDismissOrders(new Map(unreadNotifications.map((notification, index) => [notification.id, index])));
    setBulkClearing(true);
  };

  const showToolbar = visibleNotifications.length > 0 || bulkClearing;
  const bulkClearDurationMs =
    Math.max(0, unreadNotifications.length - 1) * BULK_DISMISS_STAGGER_S * 1000 +
    SWIPE_DISMISS_DURATION_S * 1000;

  return (
    <Stack className={bulkClearing ? "notifications-list notifications-list--clearing" : "notifications-list"}>
      <AnimatePresence initial={false}>
        {showToolbar ? (
          <motion.div
            key="notifications-toolbar"
            className="notifications-list__toolbar"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: bulkClearing ? 0.55 : 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: MICRO_TRANSITION }}
          >
            <Button
              variant="secondary"
              disabled={bulkClearing || markAllRead.isPending}
              onClick={onClearAll}
            >
              {bulkClearing ? "Clearing…" : "Clear all"}
            </Button>
            {bulkClearing ? (
              <motion.span
                className="notifications-list__sweep"
                aria-hidden
                initial={{ scaleX: 0, opacity: 0.5 }}
                animate={{ scaleX: 1, opacity: 0 }}
                transition={{ duration: bulkClearDurationMs / 1000, ease: [0.33, 1, 0.68, 1] }}
              />
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <LayoutGroup>
        <AnimatePresence initial={false} mode="popLayout">
          {visibleNotifications.length === 0 && !bulkClearing ? (
            <AnimatedListItem key="notifications-empty">
              <EmptyState icon={Bell} title="No notifications yet">
                Shift changes and coverage alerts will show up here.
              </EmptyState>
            </AnimatedListItem>
          ) : (
            visibleNotifications.map((notification) => (
              <AnimatedListItem
                key={notification.id}
                layout
                skipContentExit
                shellExitTransition={NOTIFICATION_LIST_EXIT_SPRING}
                onExitComplete={() => onNotificationExitComplete(notification.id)}
              >
                <NotificationSwipeRow
                  bulkDismiss={
                    bulkClearing
                      ? { active: true, order: bulkDismissOrders.get(notification.id) ?? 0 }
                      : undefined
                  }
                  onDismissStart={() => onDismissStart(notification.id)}
                >
                  <Card
                    variant="accent"
                    interactive
                    onClick={() => onNotificationClick(notification)}
                    className="notification-item-card"
                  >
                    <div className="notification-banner">
                      <span className="notification-banner__icon">
                        <Bell size={22} aria-hidden />
                      </span>
                      <span className="notification-banner__content">
                        <span className="notification-banner__title">{notification.title}</span>
                        <span className="notification-banner__body">{notification.body}</span>
                        <span className="notification-banner__when">
                          {formatNotificationWhen(notification.created_at)}
                        </span>
                      </span>
                      {notification.shift_id ? (
                        <ChevronRight className="notification-banner__chevron" size={20} aria-hidden />
                      ) : null}
                    </div>
                  </Card>
                </NotificationSwipeRow>
              </AnimatedListItem>
            ))
          )}
        </AnimatePresence>
      </LayoutGroup>
    </Stack>
  );
}
