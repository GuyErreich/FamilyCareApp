/*
 * Security smoke tests for Supabase Edge Function `refresh-google-calendar-token`.
 *
 * Required env vars:
 * - GOOGLE_CALENDAR_TOKEN_URL (full endpoint URL, or derive from SUPABASE_URL)
 * - SUPABASE_URL
 * - SUPABASE_ANON_KEY
 * - SUPABASE_SERVICE_ROLE_KEY (for creating/deleting test users)
 */

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseEnv } from "./load-supabase-env.mjs";

const GOOGLE_CALENDAR_TOKEN_URL =
  process.env.GOOGLE_CALENDAR_TOKEN_URL ??
  (process.env.SUPABASE_URL
    ? `${process.env.SUPABASE_URL.replace(/\/$/, "")}/functions/v1/refresh-google-calendar-token`
    : undefined);

const {
  supabaseUrl: SUPABASE_URL,
  supabaseAnonKey: SUPABASE_ANON_KEY,
  supabaseServiceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
} = requireSupabaseEnv({ requireServiceRole: true });

if (!GOOGLE_CALENDAR_TOKEN_URL) {
  console.error("Missing required env var: GOOGLE_CALENDAR_TOKEN_URL (or SUPABASE_URL to derive it)");
  process.exit(1);
}

const headersBase = {
  "Content-Type": "application/json",
  apikey: SUPABASE_ANON_KEY,
};

const randomSuffix = () => `${Date.now()}-${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const randomStrongPassword = () => `CalSmoke!${randomSuffix()}#A9`;

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const createUserAndToken = async ({ email, password }) => {
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error || !data.user) {
    throw new Error(`Failed to create test user ${email}: ${error?.message ?? "unknown error"}`);
  }

  const { data: sessionData, error: signInError } = await anonClient.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError || !sessionData.session?.access_token) {
    throw new Error(
      `Failed to sign in test user ${email}: ${signInError?.message ?? "missing access token"}`,
    );
  }

  return {
    userId: data.user.id,
    accessToken: sessionData.session.access_token,
  };
};

const run = async () => {
  let failed = 0;
  const createdUserIds = [];

  try {
    const userEmail = `cal-token-smoke-${randomSuffix()}@example.com`;
    const userPassword = randomStrongPassword();

    const { userId, accessToken } = await createUserAndToken({
      email: userEmail,
      password: userPassword,
    });
    createdUserIds.push(userId);

    const tests = [
      {
        name: "OPTIONS preflight returns 204",
        method: "OPTIONS",
        expectedStatus: 204,
        headers: headersBase,
        body: null,
      },
      {
        name: "rejects non-POST method",
        method: "GET",
        expectedStatus: 405,
        headers: headersBase,
        body: null,
      },
      {
        name: "rejects missing authorization",
        method: "POST",
        expectedStatus: 401,
        headers: headersBase,
        body: null,
      },
      {
        name: "rejects invalid bearer token",
        method: "POST",
        expectedStatus: 401,
        headers: { ...headersBase, Authorization: "Bearer invalid-token" },
        body: null,
      },
      {
        name: "rejects authed user without Google Calendar connected",
        method: "POST",
        expectedStatus: 400,
        headers: { ...headersBase, Authorization: `Bearer ${accessToken}` },
        body: null,
      },
    ];

    for (const test of tests) {
      const res = await fetch(GOOGLE_CALENDAR_TOKEN_URL, {
        method: test.method,
        headers: test.headers,
        body: test.body !== null ? JSON.stringify(test.body) : undefined,
      });

      const expectedStatuses = Array.isArray(test.expectedStatus)
        ? test.expectedStatus
        : [test.expectedStatus];
      const ok = expectedStatuses.includes(res.status);
      if (!ok) {
        failed += 1;
        const bodyText = await res.text();
        console.error(
          `FAIL ${test.name}: expected ${expectedStatuses.join("/")}, received ${res.status}. Body: ${bodyText}`,
        );
        continue;
      }

      process.stdout.write(`PASS ${test.name}\n`);
    }
  } catch (e) {
    failed += 1;
    console.error(`FAIL setup/runtime: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    for (const userId of createdUserIds) {
      const { error } = await adminClient.auth.admin.deleteUser(userId);
      if (error) {
        failed += 1;
        console.error(`FAIL cleanup for user ${userId}: ${error.message}`);
        continue;
      }

      process.stdout.write(`PASS cleanup deleted user ${userId}\n`);
    }
  }

  if (failed > 0) {
    console.error(`\nGoogle calendar token smoke tests failed: ${failed}`);
    process.exit(1);
  }

  process.stdout.write("\nAll refresh-google-calendar-token smoke tests passed.\n");
};

void run();
