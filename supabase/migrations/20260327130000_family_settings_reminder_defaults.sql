alter table public.family_settings
  add column if not exists default_reminder_offset_minutes integer[] not null
  default '{1440,60,15}';

comment on column public.family_settings.default_reminder_offset_minutes is
  'Minutes before shift start for default calendar/popup reminders on new shifts.';
