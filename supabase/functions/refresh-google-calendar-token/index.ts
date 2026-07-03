import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCorsPreflight, jsonResponse } from "../_shared/cors.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const googleClientId =
  Deno.env.get("GOOGLE_CLIENT_ID") ??
  Deno.env.get("SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID") ??
  "";
const googleClientSecret =
  Deno.env.get("GOOGLE_CLIENT_SECRET") ??
  Deno.env.get("SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET") ??
  "";

interface RefreshResponse {
  access_token?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: "Missing authorization" }, 401);
  }

  if (!googleClientId || !googleClientSecret) {
    return jsonResponse({ error: "Google OAuth is not configured" }, 500);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();
  if (userError || !user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("google_calendar_connected, google_refresh_token")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile?.google_calendar_connected || !profile.google_refresh_token) {
    return jsonResponse({ error: "Google Calendar is not connected" }, 400);
  }

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: profile.google_refresh_token,
      grant_type: "refresh_token",
    }),
  });

  const tokenJson = (await tokenResponse.json()) as RefreshResponse;
  if (!tokenResponse.ok || !tokenJson.access_token) {
    const message =
      tokenJson.error_description ??
      tokenJson.error ??
      "Could not refresh Google Calendar access";
    return jsonResponse({ error: message }, 401);
  }

  if (tokenJson.refresh_token && tokenJson.refresh_token !== profile.google_refresh_token) {
    await admin
      .from("profiles")
      .update({ google_refresh_token: tokenJson.refresh_token })
      .eq("id", user.id);
  }

  return jsonResponse({ access_token: tokenJson.access_token });
});
