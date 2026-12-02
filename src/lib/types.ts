export type VulnerabilityStatus = "vulnerable" | "patched";
export type VulnerabilitySeverity = "low" | "medium" | "high" | "critical";
export type RemediationResult = "accepted" | "rejected" | "applied";

export interface LabScenario {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface LabVulnerability {
  id: string;
  scenario_id: string;
  name: string;
  severity: VulnerabilitySeverity;
  status: VulnerabilityStatus;
  updated_at: string;
}

export interface LabRemediation {
  id: string;
  scenario_id: string;
  vulnerability_id: string;
  package_id: string;
  package_version: string;
  result: RemediationResult;
  created_at: string;
}

export interface LabEvent {
  id: string;
  scenario_id: string;
  event_type: string;
  description: string;
  result: string | null;
  created_at: string;
}

export interface LabStateResponse {
  configured: boolean;
  connected: boolean;
  serverWriteConfigured: boolean;
  checkedAt: string;
  error: string | null;
  missingEnvVars: string[];
  scenario: LabScenario | null;
  vulnerability: LabVulnerability | null;
  remediations: LabRemediation[];
  events: LabEvent[];
  siteCrashed: boolean;
  crashReason: string | null;
}

export interface LoginResponse {
  ok: boolean;
  authenticated: boolean;
  outcome:
    | "valid_login"
    | "invalid_credentials"
    | "sqli_bypass_simulated"
    | "sqli_blocked"
    | "validation_error"
    | "backend_unavailable"
    | "site_crashed";
  headline: string;
  message: string;
  persistedStatus?: VulnerabilityStatus;
  syntheticUser?: {
    username: string;
    role: string;
    loginMethod?: "supabase_auth" | "sqli_bypass" | "synthetic_demo";
    serverIp?: string;
  };
  simulatedQuery?: string;
  eventPersisted?: boolean;
  warning?: string;
}

export interface ValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface RemediationUploadResponse {
  ok: boolean;
  status: "applied" | "rejected" | "error";
  headline: string;
  message: string;
  checks: ValidationCheck[];
  remediationId?: string | null;
  previousStatus?: VulnerabilityStatus;
  newStatus?: VulnerabilityStatus;
  updatedAt?: string;
  persisted?: boolean;
  error?: string;
}

export type RealtimeChannelState =
  | "unconfigured"
  | "connecting"
  | "subscribed"
  | "polling_fallback"
  | "disconnected";
