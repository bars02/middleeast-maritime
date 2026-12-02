import { NextResponse } from "next/server";
import {
  MAX_REMEDIATION_FILE_BYTES,
  REMEDIATION_PACKAGE_ID,
  REMEDIATION_PACKAGE_VERSION,
} from "@/lib/constants";
import { validateRemediationUpload } from "@/lib/remediation-validator";
import {
  createServiceRoleClient,
  getSupabaseEnvStatus,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        headline: "Invalid upload request",
        message: "Expected multipart/form-data containing a remediation JSON file.",
        checks: [],
        persisted: false,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const uploaded = formData.get("file");
  if (!(uploaded instanceof File)) {
    return NextResponse.json(
      {
        ok: false,
        status: "rejected",
        headline: "No file selected",
        message:
          "Please select cyberlab-sqli-fix.cyberfix.json using the file picker before submitting.",
        checks: [
          {
            id: "file_present",
            label: "File upload presence",
            passed: false,
            detail: 'No file was provided in form field "file".',
          },
        ],
        persisted: false,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Never buffer oversized files; pass empty rawText so the validator cleanly reports size rejection.
  const rawText =
    uploaded.size > 0 && uploaded.size <= MAX_REMEDIATION_FILE_BYTES
      ? await uploaded.text()
      : "";

  // Pure declarative validation — uploaded contents are NEVER executed or written to disk.
  const validation = validateRemediationUpload({
    fileName: uploaded.name,
    sizeBytes: uploaded.size,
    rawText,
  });

  const env = getSupabaseEnvStatus();
  const serviceClient = createServiceRoleClient();

  // Rejected upload: record rejection in Supabase (when configured) and return detailed failure reasons.
  if (!validation.valid) {
    let remediationId: string | null = null;
    let persisted = false;

    if (serviceClient) {
      const { data, error } = await serviceClient.rpc(
        "record_rejected_remediation",
        {
          p_package_id: validation.extractedMetadata.packageId,
          p_package_version: validation.extractedMetadata.packageVersion,
          p_reason: validation.summary,
        },
      );
      if (!error) {
        persisted = true;
        remediationId = typeof data === "string" ? data : null;
      }
    }

    return NextResponse.json(
      {
        ok: false,
        status: "rejected",
        headline: "Remediation package rejected by server validation",
        message:
          "The uploaded file failed strict allowlist validation. No vulnerability state was changed and no file content was executed.",
        checks: validation.checks,
        remediationId,
        persisted,
      },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Valid package: require real Supabase service-role persistence — never fake success!
  if (!env.readConfigured) {
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        headline: "Package passed validation, but Supabase is not configured",
        message:
          "All 11 package schema checks passed, but the patch cannot be persisted until NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY are configured in .env.local.",
        checks: validation.checks,
        persisted: false,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!serviceClient) {
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        headline: "Package passed validation, but server write key is missing",
        message:
          "Add server-only SUPABASE_SERVICE_ROLE_KEY to .env.local so the Victim backend can execute the trusted allowlisted remediation transition in Supabase.",
        checks: validation.checks,
        persisted: false,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Invoke trusted server-side allowlisted transition using static allowlisted constants only.
  const { data, error } = await serviceClient.rpc("apply_sqli_remediation", {
    p_package_id: REMEDIATION_PACKAGE_ID,
    p_package_version: REMEDIATION_PACKAGE_VERSION,
  });

  if (error) {
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        headline: "Failed to persist remediation in Supabase",
        message: `Trusted transition apply_sqli_remediation() failed: ${error.message}. Verify migrations 0001_shared_lab_schema.sql and 0002_rls_realtime_and_rpc.sql have been applied once to Supabase.`,
        checks: validation.checks,
        persisted: false,
        error: error.message,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  const previousStatus =
    row?.previous_status === "patched" ? "patched" : "vulnerable";
  const newStatus = row?.new_status === "vulnerable" ? "vulnerable" : "patched";

  return NextResponse.json(
    {
      ok: true,
      status: "applied",
      headline:
        previousStatus === "patched"
          ? "Patch verified — SQLI-001 remains patched"
          : "Patch applied — SQLI-001 is now patched in Supabase",
      message:
        previousStatus === "patched"
          ? "The remediation package passed all checks. SQLI-001 was already patched, and this verification has been logged in Supabase."
          : "All server-side checks passed. The trusted backend updated SQLI-001 from vulnerable to patched in Supabase and recorded remediation and lab events. Switch to the Attacker Console to see the live update and run Retest.",
      checks: validation.checks,
      remediationId: row?.remediation_id ?? null,
      previousStatus,
      newStatus,
      updatedAt: row?.updated_at ?? new Date().toISOString(),
      persisted: true,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
