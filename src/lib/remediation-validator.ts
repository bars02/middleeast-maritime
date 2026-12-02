import {
  MAX_REMEDIATION_FILE_BYTES,
  REMEDIATION_PACKAGE_FORMAT,
  REMEDIATION_PACKAGE_ID,
  REMEDIATION_PACKAGE_VERSION,
  REMEDIATION_TYPE,
  SCENARIO_ID,
  VULNERABILITY_ID,
} from "./constants";
import type { ValidationCheck } from "./types";

const ALLOWED_KEYS = new Set([
  "format",
  "version",
  "packageId",
  "vulnerabilityId",
  "remediationType",
  "targetScenario",
  "description",
  "studentNote",
]);

export interface RemediationValidationInput {
  fileName: string;
  sizeBytes: number;
  rawText: string;
}

export interface RemediationValidationResult {
  valid: boolean;
  checks: ValidationCheck[];
  summary: string;
  extractedMetadata: {
    packageId: string;
    packageVersion: string;
  };
}

function asSafeString(value: unknown, fallback: string, maxLen = 120): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

/**
 * Pure declarative JSON validator for CyberLab remediation packages.
 * Strictly compares parsed JSON metadata against static allowlisted values.
 * Never executes uploaded file contents or dynamic code.
 */
export function validateRemediationUpload(
  input: RemediationValidationInput,
): RemediationValidationResult {
  const checks: ValidationCheck[] = [];

  // 1. Filename safety and extension check
  const trimmedName = input.fileName.trim();
  const hasPathTraversal =
    trimmedName.includes("/") ||
    trimmedName.includes("\\") ||
    trimmedName.includes("..");
  const hasValidExt =
    trimmedName.toLowerCase().endsWith(".cyberfix.json") ||
    trimmedName.toLowerCase().endsWith(".json");

  checks.push({
    id: "filename",
    label: "File name & extension",
    passed: trimmedName.length > 0 && !hasPathTraversal && hasValidExt,
    detail:
      trimmedName.length === 0
        ? "Missing filename."
        : hasPathTraversal
          ? "Filename contains invalid path characters."
          : hasValidExt
            ? `Accepted filename "${trimmedName}".`
            : `Expected a .cyberfix.json or .json file, got "${trimmedName}".`,
  });

  // 2. File size check
  const byteLength = Math.max(
    input.sizeBytes,
    new TextEncoder().encode(input.rawText).byteLength,
  );
  const sizeOk = byteLength > 0 && byteLength <= MAX_REMEDIATION_FILE_BYTES;
  checks.push({
    id: "size",
    label: `File size (1 B – ${MAX_REMEDIATION_FILE_BYTES} B)`,
    passed: sizeOk,
    detail:
      byteLength === 0
        ? "Uploaded file is empty (0 bytes)."
        : byteLength > MAX_REMEDIATION_FILE_BYTES
          ? `File size (${byteLength} bytes) exceeds maximum limit (${MAX_REMEDIATION_FILE_BYTES} bytes).`
          : `File size is ${byteLength} bytes (within 16 KB limit).`,
  });

  // 3. JSON parse & plain-object structure check
  let parsed: Record<string, unknown> | null = null;
  let parseError: string | null = null;

  if (sizeOk) {
    try {
      const value: unknown = JSON.parse(input.rawText);
      if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        parsed = value as Record<string, unknown>;
      } else {
        parseError = "JSON root must be a plain object, not an array or primitive.";
      }
    } catch {
      parseError = "File contents are not valid JSON.";
    }
  } else {
    parseError = "Skipped JSON parsing because file size validation failed.";
  }

  checks.push({
    id: "json_parse",
    label: "Valid declarative JSON object",
    passed: parsed !== null,
    detail: parsed
      ? "Parsed as a valid JSON object (declarative text only; never executed)."
      : parseError ?? "Unable to parse JSON object.",
  });

  if (!parsed) {
    const failed = checks.filter((c) => !c.passed);
    return {
      valid: false,
      checks,
      summary: failed.map((c) => c.detail).join(" "),
      extractedMetadata: {
        packageId: "invalid-json",
        packageVersion: "unknown",
      },
    };
  }

  // 4. Strict schema keys check (reject unexpected / potentially executable keys)
  const keys = Object.keys(parsed);
  const unknownKeys = keys.filter((key) => !ALLOWED_KEYS.has(key));
  const nonStringKeys = keys.filter((key) => typeof parsed[key] !== "string");
  const oversizedKeys = keys.filter(
    (key) => typeof parsed[key] === "string" && (parsed[key] as string).length > 500,
  );
  const schemaOk =
    unknownKeys.length === 0 &&
    nonStringKeys.length === 0 &&
    oversizedKeys.length === 0;

  checks.push({
    id: "schema",
    label: "Strict declarative JSON schema",
    passed: schemaOk,
    detail: schemaOk
      ? `All ${keys.length} fields match the allowlisted declarative string schema.`
      : [
          unknownKeys.length > 0
            ? `Unexpected field(s): ${unknownKeys.join(", ")}.`
            : "",
          nonStringKeys.length > 0
            ? `Non-string field(s): ${nonStringKeys.join(", ")}.`
            : "",
          oversizedKeys.length > 0
            ? `Field(s) exceed 500 chars: ${oversizedKeys.join(", ")}.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
  });

  // 5. Package format
  const formatOk = parsed.format === REMEDIATION_PACKAGE_FORMAT;
  checks.push({
    id: "format",
    label: "Package format",
    passed: formatOk,
    detail: formatOk
      ? `Matched "${REMEDIATION_PACKAGE_FORMAT}".`
      : `Expected format "${REMEDIATION_PACKAGE_FORMAT}", got "${asSafeString(parsed.format, "<missing>")}".`,
  });

  // 6. Package version
  const versionOk = parsed.version === REMEDIATION_PACKAGE_VERSION;
  checks.push({
    id: "version",
    label: "Package version",
    passed: versionOk,
    detail: versionOk
      ? `Matched version "${REMEDIATION_PACKAGE_VERSION}".`
      : `Expected version "${REMEDIATION_PACKAGE_VERSION}", got "${asSafeString(parsed.version, "<missing>")}".`,
  });

  // 7. Package ID
  const packageIdOk = parsed.packageId === REMEDIATION_PACKAGE_ID;
  checks.push({
    id: "packageId",
    label: "Package ID",
    passed: packageIdOk,
    detail: packageIdOk
      ? `Matched packageId "${REMEDIATION_PACKAGE_ID}".`
      : `Expected packageId "${REMEDIATION_PACKAGE_ID}", got "${asSafeString(parsed.packageId, "<missing>")}".`,
  });

  // 8. Vulnerability ID
  const vulnOk = parsed.vulnerabilityId === VULNERABILITY_ID;
  checks.push({
    id: "vulnerabilityId",
    label: "Vulnerability ID",
    passed: vulnOk,
    detail: vulnOk
      ? `Matched vulnerabilityId "${VULNERABILITY_ID}".`
      : `Expected vulnerabilityId "${VULNERABILITY_ID}", got "${asSafeString(parsed.vulnerabilityId, "<missing>")}".`,
  });

  // 9. Remediation type
  const typeOk = parsed.remediationType === REMEDIATION_TYPE;
  checks.push({
    id: "remediationType",
    label: "Remediation type",
    passed: typeOk,
    detail: typeOk
      ? `Matched remediationType "${REMEDIATION_TYPE}".`
      : `Expected remediationType "${REMEDIATION_TYPE}", got "${asSafeString(parsed.remediationType, "<missing>")}".`,
  });

  // 10. Target scenario
  const scenarioOk = parsed.targetScenario === SCENARIO_ID;
  checks.push({
    id: "targetScenario",
    label: "Target scenario",
    passed: scenarioOk,
    detail: scenarioOk
      ? `Matched targetScenario "${SCENARIO_ID}".`
      : `Expected targetScenario "${SCENARIO_ID}", got "${asSafeString(parsed.targetScenario, "<missing>")}".`,
  });

  // 11. Description presence
  const descOk =
    typeof parsed.description === "string" && parsed.description.trim().length > 0;
  checks.push({
    id: "description",
    label: "Remediation description",
    passed: descOk,
    detail: descOk
      ? "Non-empty declarative description present."
      : 'Field "description" must be a non-empty string.',
  });

  const failedChecks = checks.filter((check) => !check.passed);
  const valid = failedChecks.length === 0;

  return {
    valid,
    checks,
    summary: valid
      ? "All server-side package validation checks passed."
      : failedChecks.map((check) => `${check.label}: ${check.detail}`).join(" "),
    extractedMetadata: {
      packageId: asSafeString(parsed.packageId, "invalid-package", 120),
      packageVersion: asSafeString(parsed.version, "unknown", 40),
    },
  };
}
