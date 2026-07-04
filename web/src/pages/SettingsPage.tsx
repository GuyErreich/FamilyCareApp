/*
 * Copyright (c) 2026 Guy Erreich
 *
 * SPDX-License-Identifier: MIT
 */

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  Bell,
  Calendar,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  KeyRound,
  LogOut,
  User,
  UserMinus,
  Users,
} from "lucide-react";
import { Button } from "../components/ui/common/Button";
import { ListRow } from "../components/ui/common/ListRow";
import { IconButton } from "../components/ui/common/IconButton";
import { Stack } from "../components/ui/common/Stack";
import { ThemePicker } from "../components/ui/common/ThemePicker";
import { SettingsSection } from "../components/ui/common/SettingsSection";
import { ErrorState, LoadingState } from "../components/ui/common/AsyncStates";
import { useInstallPrompt } from "../components/ui/common/InstallPrompt";
import { ReminderDefaultsPicker } from "../components/ui/settings/ReminderDefaultsPicker";
import { useAuth } from "../hooks/auth/useAuth";
import { useGoogleCalendar } from "../hooks/calendar/useGoogleCalendar";
import {
  useFamily,
  useFamilyMembers,
  useFamilySettings,
  useUpdateFamilySettings,
} from "../hooks/family/useFamilyData";
import { usePushNotifications } from "../hooks/notifications/usePushNotifications";
import { formatError } from "../lib/errors";
import { clearCalendarConnectIntent, hasCalendarConnectIntent } from "../lib/googleCalendarTokens";
import {
  formatReminderOffsetsSummary,
  reminderOffsetsOrDefault,
} from "../lib/reminders";
import { useThemePalette } from "../hooks/useThemePalette";
import { AnimatedListItem } from "../components/ui/common/AnimatedListItem";

export function SettingsPage() {
  const { profile, session, signOut } = useAuth();
  const familyQuery = useFamily();
  const membersQuery = useFamilyMembers();
  const settingsQuery = useFamilySettings();
  const updateSettings = useUpdateFamilySettings();
  const push = usePushNotifications();
  const installPrompt = useInstallPrompt();
  const calendar = useGoogleCalendar();
  const { palette } = useThemePalette();
  const [message, setMessage] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [optimisticIds, setOptimisticIds] = useState<string[] | null>(null);

  const orderedIds = useMemo(
    () => settingsQuery.data?.coverage_fallback_member_ids ?? [],
    [settingsQuery.data?.coverage_fallback_member_ids],
  );
  const reminderOffsets = useMemo(
    () => reminderOffsetsOrDefault(settingsQuery.data?.default_reminder_offset_minutes),
    [settingsQuery.data?.default_reminder_offset_minutes],
  );
  const displayIds = useMemo(() => {
    if (!optimisticIds) return orderedIds;
    if (orderedIds.join("|") === optimisticIds.join("|")) return orderedIds;
    return optimisticIds;
  }, [optimisticIds, orderedIds]);
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data]);

  const orderedMembers = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    return displayIds.map((id) => byId.get(id)).filter(Boolean);
  }, [members, displayIds]);

  useEffect(() => {
    if (!hasCalendarConnectIntent()) return;
    if (!session?.provider_token || profile?.google_calendar_connected) return;

    void calendar.markConnected
      .mutateAsync()
      .then(() => {
        clearCalendarConnectIntent();
      })
      .catch((err: unknown) => {
        clearCalendarConnectIntent();
        setCalendarError(formatError(err));
      });
  }, [session?.provider_token, profile?.google_calendar_connected, calendar.markConnected]);

  const commitFallback = async (next: string[]) => {
    setOptimisticIds(next);
    try {
      await updateSettings.mutateAsync({ coverage_fallback_member_ids: next });
    } catch {
      setOptimisticIds(null);
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const next = [...displayIds];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await commitFallback(next);
  };

  const addToFallback = async (memberId: string) => {
    if (displayIds.includes(memberId)) return;
    await commitFallback([...displayIds, memberId]);
  };

  const removeFromFallback = async (memberId: string) => {
    await commitFallback(displayIds.filter((id) => id !== memberId));
  };

  const connectCalendar = async () => {
    setCalendarError(null);
    try {
      await calendar.connect();
    } catch (err) {
      setCalendarError(formatError(err));
    }
  };

  const disconnectCalendar = async () => {
    setCalendarError(null);
    try {
      await calendar.disconnect.mutateAsync();
      setMessage("Google Calendar disconnected.");
    } catch (err) {
      setCalendarError(formatError(err));
    }
  };

  const copyInviteCode = async () => {
    const code = familyQuery.data?.invite_code;
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (familyQuery.isLoading || settingsQuery.isLoading) {
    return <LoadingState label="Loading settings…" />;
  }

  return (
    <Stack gap="lg" staggerFromEdge="end">
      <SettingsSection title="Appearance" summary={palette.description}>
        <ThemePicker />
      </SettingsSection>

      <SettingsSection title="Account" summary={profile?.email ?? "Signed in"}>
        <ListRow icon={User} label={profile?.email ?? "Signed in"} />
        <Button variant="danger" fullWidth icon={LogOut} onClick={() => void signOut()}>
          Sign out
        </Button>
      </SettingsSection>

      <SettingsSection title="Family" summary="Invite code">
        <ListRow icon={KeyRound} label="Invite code" value="Share with family members" />
        <div className="invite-pill">
          <span>{familyQuery.data?.invite_code}</span>
          <IconButton
            icon={Copy}
            label={copied ? "Copied" : "Copy invite code"}
            variant="ghost"
            onClick={() => void copyInviteCode()}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title="Coverage fallback"
        summary={
          orderedMembers.length
            ? `${orderedMembers.length} member${orderedMembers.length === 1 ? "" : "s"}`
            : "No fallback order yet"
        }
      >
        <AnimatePresence initial={false}>
          {orderedMembers.length === 0 ? (
            <AnimatedListItem key="fallback-empty">
              <p className="muted">Add members to the fallback list below.</p>
            </AnimatedListItem>
          ) : (
            orderedMembers.map((member, index) =>
              member ? (
                <AnimatedListItem key={member.id}>
                  <ListRow
                    icon={Users}
                    label={member.name}
                    actions={
                      <>
                        <IconButton
                          icon={ChevronUp}
                          label="Move up"
                          onClick={() => void move(index, -1)}
                          disabled={index === 0}
                        />
                        <IconButton
                          icon={ChevronDown}
                          label="Move down"
                          onClick={() => void move(index, 1)}
                          disabled={index === orderedMembers.length - 1}
                        />
                        <IconButton
                          icon={UserMinus}
                          label={`Remove ${member.name} from fallback`}
                          variant="ghost"
                          onClick={() => void removeFromFallback(member.id)}
                        />
                      </>
                    }
                  />
                </AnimatedListItem>
              ) : null,
            )
          )}
        </AnimatePresence>
        <Stack>
          <AnimatePresence initial={false}>
            {members
              .filter((m) => !displayIds.includes(m.id))
              .map((m) => (
                <AnimatedListItem key={m.id}>
                  <Button variant="secondary" onClick={() => void addToFallback(m.id)}>
                    Add {m.name} to fallback
                  </Button>
                </AnimatedListItem>
              ))}
          </AnimatePresence>
        </Stack>
      </SettingsSection>

      <SettingsSection
        title="App"
        summary={installPrompt.installed ? "Installed" : "Install on this device"}
      >
        <ListRow
          icon={Download}
          label="Install app"
          value={
            installPrompt.installed
              ? "Running as an installed app on this device"
              : "Add to your home screen for quick access"
          }
        />
        {installPrompt.installed ? (
          <p className="muted">You&apos;re using the installed app.</p>
        ) : installPrompt.ios ? (
          <p className="muted">
            On iPhone: open this page in Safari, tap Share, then Add to Home Screen. Push
            notifications work from the home screen icon (iOS 16.4+).
          </p>
        ) : installPrompt.deferredPrompt ? (
          <Button icon={Download} fullWidth onClick={() => void installPrompt.install()}>
            Install app
          </Button>
        ) : (
          <p className="muted">
            Open your browser menu and choose Install app or Add to Home Screen.
          </p>
        )}
      </SettingsSection>

      <SettingsSection title="Notifications" summary={push.subscribed ? "Push enabled" : "Shift alerts"}>
        <ListRow
          icon={Bell}
          label="Push notifications"
          value="Install the app, then enable shift alerts"
        />
        {push.supported ? (
          <Button onClick={() => void push.subscribe()} fullWidth>
            Enable push notifications
          </Button>
        ) : (
          <p className="muted">Push not supported in this browser.</p>
        )}
        {push.error ? <ErrorState message={push.error} /> : null}
        {push.subscribed ? <p className="muted">Push enabled.</p> : null}
      </SettingsSection>

      <SettingsSection
        title="Calendar"
        summary={
          calendar.connected
            ? formatReminderOffsetsSummary(reminderOffsets)
            : "Connect Google Calendar"
        }
      >
        <ListRow
          icon={Calendar}
          label="Google Calendar"
          value={
            calendar.connected
              ? calendar.hasProviderToken
                ? "Connected — toggle sync when saving shifts"
                : "Connected — reconnect to refresh calendar access"
              : "Connect to sync companion shifts"
          }
        />
        {calendar.connected ? (
          <Button variant="secondary" fullWidth onClick={() => void disconnectCalendar()}>
            Disconnect calendar
          </Button>
        ) : (
          <Button fullWidth onClick={() => void connectCalendar()}>
            Connect Google Calendar
          </Button>
        )}
        {calendarError ? <ErrorState message={calendarError} /> : null}
        {message ? <p className="muted">{message}</p> : null}
        <ReminderDefaultsPicker offsets={settingsQuery.data?.default_reminder_offset_minutes} />
      </SettingsSection>
    </Stack>
  );
}
