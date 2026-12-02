import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SCENARIO_ID, VULNERABILITY_ID } from "./constants";
import type {
  LabEvent,
  LabRemediation,
  LabScenario,
  LabStateResponse,
  LabVulnerability,
} from "./types";

export interface SupabaseEnvStatus {
  url: string | null;
  anonKey: string | null;
  serviceRoleKey: string | null;
  readConfigured: boolean;
  writeConfigured: boolean;
  missingReadVars: string[];
}

function cleanEnv(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceRoleKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);

  const missingReadVars: string[] = [];
  if (!url) missingReadVars.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!anonKey) missingReadVars.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  return {
    url,
    anonKey,
    serviceRoleKey,
    readConfigured: Boolean(url && anonKey),
    writeConfigured: Boolean(url && serviceRoleKey),
    missingReadVars,
  };
}

export function createReadClient(): SupabaseClient | null {
  const env = getSupabaseEnvStatus();
  if (!env.url) return null;
  const key = env.anonKey ?? env.serviceRoleKey;
  if (!key) return null;

  return createClient(env.url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function createServiceRoleClient(): SupabaseClient | null {
  const env = getSupabaseEnvStatus();
  if (!env.url || !env.serviceRoleKey) return null;

  return createClient(env.url, env.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function deriveCrashStatus(
  vulnerability: LabVulnerability | null,
  events: LabEvent[],
): { siteCrashed: boolean; crashReason: string | null } {
  if (!vulnerability || vulnerability.status === "patched") {
    return { siteCrashed: false, crashReason: null };
  }

  const relevant = events.find((e) =>
    [
      "site_crash_simulated",
      "site_restored",
      "remediation_applied",
      "scenario_reset",
    ].includes(e.event_type),
  );

  if (relevant && relevant.event_type === "site_crash_simulated") {
    return {
      siteCrashed: true,
      crashReason: relevant.description,
    };
  }

  return { siteCrashed: false, crashReason: null };
}

export async function fetchLabSnapshot(): Promise<LabStateResponse> {
  const checkedAt = new Date().toISOString();
  const env = getSupabaseEnvStatus();

  if (!env.readConfigured) {
    return {
      configured: false,
      connected: false,
      serverWriteConfigured: env.writeConfigured,
      checkedAt,
      error:
        "Supabase environment variables are not configured. Copy .env.example to .env.local and add your shared Supabase URL and keys.",
      missingEnvVars: env.missingReadVars,
      scenario: null,
      vulnerability: null,
      remediations: [],
      events: [],
      siteCrashed: false,
      crashReason: null,
    };
  }

  const client = createReadClient();
  if (!client) {
    return {
      configured: false,
      connected: false,
      serverWriteConfigured: env.writeConfigured,
      checkedAt,
      error: "Unable to initialize Supabase read client.",
      missingEnvVars: env.missingReadVars,
      scenario: null,
      vulnerability: null,
      remediations: [],
      events: [],
      siteCrashed: false,
      crashReason: null,
    };
  }

  try {
    const [scenarioRes, vulnRes, eventsRes, remRes] = await Promise.all([
      client
        .from("lab_scenarios")
        .select("id, title, created_at, updated_at")
        .eq("id", SCENARIO_ID)
        .maybeSingle<LabScenario>(),
      client
        .from("lab_vulnerabilities")
        .select("id, scenario_id, name, severity, status, updated_at")
        .eq("scenario_id", SCENARIO_ID)
        .eq("id", VULNERABILITY_ID)
        .maybeSingle<LabVulnerability>(),
      client
        .from("lab_events")
        .select("id, scenario_id, event_type, description, result, created_at")
        .eq("scenario_id", SCENARIO_ID)
        .order("created_at", { ascending: false })
        .limit(30)
        .returns<LabEvent[]>(),
      client
        .from("lab_remediations")
        .select(
          "id, scenario_id, vulnerability_id, package_id, package_version, result, created_at",
        )
        .eq("scenario_id", SCENARIO_ID)
        .eq("vulnerability_id", VULNERABILITY_ID)
        .order("created_at", { ascending: false })
        .limit(15)
        .returns<LabRemediation[]>(),
    ]);

    const firstError =
      scenarioRes.error || vulnRes.error || eventsRes.error || remRes.error;

    if (firstError) {
      return {
        configured: true,
        connected: false,
        serverWriteConfigured: env.writeConfigured,
        checkedAt,
        error: `Supabase query failed: ${firstError.message}. Verify migrations 0001 and 0002 have been applied.`,
        missingEnvVars: [],
        scenario: null,
        vulnerability: null,
        remediations: [],
        events: [],
        siteCrashed: false,
        crashReason: null,
      };
    }

    if (!vulnRes.data) {
      return {
        configured: true,
        connected: false,
        serverWriteConfigured: env.writeConfigured,
        checkedAt,
        error:
          "Connected to Supabase, but SQLI-001 for scenario cyberlab-demo was not readable. Verify migrations 0001_shared_lab_schema.sql and 0002_rls_realtime_and_rpc.sql (read RLS policies) are applied.",
        missingEnvVars: [],
        scenario: scenarioRes.data ?? null,
        vulnerability: null,
        remediations: remRes.data ?? [],
        events: eventsRes.data ?? [],
        siteCrashed: false,
        crashReason: null,
      };
    }

    const events = eventsRes.data ?? [];
    const { siteCrashed, crashReason } = deriveCrashStatus(vulnRes.data, events);

    return {
      configured: true,
      connected: true,
      serverWriteConfigured: env.writeConfigured,
      checkedAt,
      error: null,
      missingEnvVars: [],
      scenario: scenarioRes.data ?? null,
      vulnerability: vulnRes.data,
      remediations: remRes.data ?? [],
      events,
      siteCrashed,
      crashReason,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected network or Supabase error";
    return {
      configured: true,
      connected: false,
      serverWriteConfigured: env.writeConfigured,
      checkedAt,
      error: `Failed to reach Supabase: ${message}`,
      missingEnvVars: [],
      scenario: null,
      vulnerability: null,
      remediations: [],
      events: [],
      siteCrashed: false,
      crashReason: null,
    };
  }
}

export async function recordLabEvent(params: {
  eventType: string;
  description: string;
  result: string;
}): Promise<{ persisted: boolean; error?: string }> {
  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return {
      persisted: false,
      error:
        "SUPABASE_SERVICE_ROLE_KEY is not set in .env.local; server-side event logging is disabled.",
    };
  }

  const { error } = await serviceClient.from("lab_events").insert({
    scenario_id: SCENARIO_ID,
    event_type: params.eventType,
    description: params.description,
    result: params.result,
  });

  if (error) {
    return {
      persisted: false,
      error: error.message,
    };
  }

  return { persisted: true };
}
