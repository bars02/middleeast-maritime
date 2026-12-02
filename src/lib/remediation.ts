export const remediationPackage = {
  format: "cyberlab-remediation-package",
  version: "1.0",
  packageId: "cyberlab-sqli-fix",
  vulnerabilityId: "SQLI-001",
  remediationType: "parameterized-query",
  targetScenario: "cyberlab-demo",
  description: "Apply the predefined SQL Injection remediation to the CyberLab demo scenario."
} as const;
