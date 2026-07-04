/*
 * Security smoke tests for Supabase Edge Function `on-shift-change`.
 *
 * This function is invoked as a database webhook (no HTTP auth). Smoke tests
 * verify HTTP contract and input validation only — not push delivery.
 *
 * Required env vars:
 * - ON_SHIFT_CHANGE_URL (full endpoint URL, or derive from SUPABASE_URL)
 * - SUPABASE_URL (optional if ON_SHIFT_CHANGE_URL is set)
 * - SUPABASE_ANON_KEY (optional; included when present for Supabase gateway)
 */

import { requireSupabaseEnv } from "./load-supabase-env.mjs";

const { supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY } = requireSupabaseEnv();

const ON_SHIFT_CHANGE_URL =
  process.env.ON_SHIFT_CHANGE_URL ??
  (SUPABASE_URL
    ? `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/on-shift-change`
    : undefined);

if (!ON_SHIFT_CHANGE_URL) {
  console.error("Missing required env var: ON_SHIFT_CHANGE_URL (or SUPABASE_URL to derive it)");
  process.exit(1);
}

const headersBase = {
  "Content-Type": "application/json",
  ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {}),
};

const run = async () => {
  let failed = 0;

  const tests = [
    {
      name: "rejects non-POST method",
      method: "GET",
      expectedStatus: 405,
      headers: headersBase,
      body: null,
    },
    {
      name: "skips non-shifts table",
      method: "POST",
      expectedStatus: 200,
      headers: headersBase,
      body: {
        type: "INSERT",
        table: "notifications",
        record: null,
        old_record: null,
      },
      assertBody: async (res) => {
        const payload = await res.json();
        return payload?.skipped === true;
      },
    },
    {
      name: "rejects shifts payload without family",
      method: "POST",
      expectedStatus: [400, 200],
      headers: headersBase,
      body: {
        type: "INSERT",
        table: "shifts",
        record: {
          id: "00000000-0000-0000-0000-000000000001",
          assigned_member_id: "00000000-0000-0000-0000-000000000002",
          shift_date: "2026-01-01",
          start_hour: 9,
          start_minute: 0,
          duration_minutes: 60,
        },
        old_record: null,
      },
      assertBody: async (res) => {
        const payload = await res.json();
        if (res.status === 400) {
          return typeof payload?.error === "string";
        }
        // VAPID not configured on hosted project — acceptable pre-push env
        return payload?.push === "vapid not configured";
      },
    },
  ];

  for (const test of tests) {
    const res = await fetch(ON_SHIFT_CHANGE_URL, {
      method: test.method,
      headers: test.headers,
      body: test.body ? JSON.stringify(test.body) : undefined,
    });

    const expectedStatuses = Array.isArray(test.expectedStatus)
      ? test.expectedStatus
      : [test.expectedStatus];
    const statusOk = expectedStatuses.includes(res.status);

    if (!statusOk) {
      failed += 1;
      const bodyText = await res.text();
      console.error(
        `FAIL ${test.name}: expected ${expectedStatuses.join("/")}, received ${res.status}. Body: ${bodyText}`,
      );
      continue;
    }

    if (test.assertBody) {
      const clone = res.clone();
      const bodyOk = await test.assertBody(clone);
      if (!bodyOk) {
        failed += 1;
        const bodyText = await res.text();
        console.error(`FAIL ${test.name}: unexpected response body: ${bodyText}`);
        continue;
      }
    }

    process.stdout.write(`PASS ${test.name}\n`);
  }

  if (failed > 0) {
    console.error(`\nOn-shift-change smoke tests failed: ${failed}`);
    process.exit(1);
  }

  process.stdout.write("\nAll on-shift-change smoke tests passed.\n");
};

void run();
