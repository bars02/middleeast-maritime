"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  MAX_REMEDIATION_FILE_BYTES,
  REMEDIATION_FILENAME,
  REMEDIATION_PACKAGE_ID,
  SCENARIO_ID,
  VULNERABILITY_ID,
} from "@/lib/constants";
import { useLabSync } from "@/hooks/use-lab-sync";
import type { LabStateResponse, RemediationUploadResponse } from "@/lib/types";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

export function SecurePatchConsole({
  initialState,
}: {
  initialState: LabStateResponse;
}) {
  const { labState, refreshNow } = useLabSync(initialState);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadResult, setUploadResult] =
    useState<RemediationUploadResponse | null>(null);
  const [uploadClientError, setUploadClientError] = useState<string | null>(
    null,
  );

  const isPatched = labState.vulnerability?.status === "patched";
  const isCrashed = labState.siteCrashed;

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setUploadResult(null);
    setUploadClientError(null);
  }

  function handleClearFile() {
    setSelectedFile(null);
    setUploadResult(null);
    setUploadClientError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleUploadSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadClientError(null);

    if (!selectedFile) {
      setUploadClientError(`اختر ملف التحديث ${REMEDIATION_FILENAME} أولاً.`);
      return;
    }

    setUploadBusy(true);
    setUploadResult(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch("/api/remediation/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as RemediationUploadResponse;
      setUploadResult(data);
      await refreshNow();
    } catch (err) {
      setUploadClientError(
        err instanceof Error ? err.message : "خطأ أثناء رفع ملف التحديث.",
      );
    } finally {
      setUploadBusy(false);
    }
  }

  return (
    <div className="portal-shell" dir="rtl">
      <section className="card">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              /SECURE · بوابة الطوارئ ورفع تحديثات الحماية
            </span>
            <h2>استعادة الموقع وتطبيق ملف التحديث الأمني</h2>
          </div>
          <div className="btn-row">
            <span
              className={
                isCrashed ? "badge badge-danger" : "badge badge-safe"
              }
            >
              {isCrashed ? "HTTP 404 · الموقع متوقف" : "HTTP 200 OK · الموقع يعمل"}
            </span>
            <span
              className={
                isPatched ? "badge badge-safe" : "badge badge-danger"
              }
            >
              {isPatched ? "SQLI-001: PATCHED ✓" : "SQLI-001: VULNERABLE"}
            </span>
          </div>
        </div>

        {/* 1-2-3 Recovery Checklist */}
        <div className="secure-steps-grid">
          <div className={isCrashed ? "secure-step bad" : "secure-step ok"}>
            <span className="step-num">1</span>
            <div>
              <strong>حالة الخادم</strong>
              <span>
                {isCrashed
                  ? "الموقع متوقف الآن (404 Service Unavailable)"
                  : "الموقع عاد للعمل الطبيعي (HTTP 200 OK)"}
              </span>
            </div>
          </div>
          <div className={isPatched ? "secure-step ok" : "secure-step bad"}>
            <span className="step-num">2</span>
            <div>
              <strong>حالة الثغرة ({VULNERABILITY_ID})</strong>
              <span>
                {isPatched
                  ? "تم إغلاق الثغرة وتفعيل الاستعلامات المُعلّمة"
                  : "الثغرة مفتوحة — بحاجة إلى رفع ملف التحديث"}
              </span>
            </div>
          </div>
          <div className={isPatched ? "secure-step ok" : "secure-step"}>
            <span className="step-num">3</span>
            <div>
              <strong>رفع ملف التحديثات</strong>
              <span>{REMEDIATION_FILENAME}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleUploadSubmit} className="upload-box">
          <div className="upload-meta">
            <strong>ارفع ملف التحديث الرسمي: {REMEDIATION_FILENAME}</strong>
            <span className="hint">
              {REMEDIATION_PACKAGE_ID} · {VULNERABILITY_ID} · {SCENARIO_ID} ·{" "}
              Max {formatBytes(MAX_REMEDIATION_FILE_BYTES)}
            </span>
          </div>

          <input
            ref={fileInputRef}
            id="secure-remediation-file"
            name="file"
            type="file"
            accept=".json,.cyberfix.json,application/json"
            onChange={handleFileChange}
            disabled={uploadBusy}
          />

          {selectedFile ? (
            <div className="file-chip" style={{ marginTop: 10 }}>
              <div>
                <strong>{selectedFile.name}</strong>
                <span className="hint">
                  {" "}
                  · {formatBytes(selectedFile.size)}
                </span>
              </div>
              <button
                type="button"
                className="btn alt sm"
                onClick={handleClearFile}
                disabled={uploadBusy}
              >
                مسح
              </button>
            </div>
          ) : null}

          <div className="btn-row" style={{ marginTop: 14 }}>
            <button
              type="submit"
              className="btn primary"
              disabled={uploadBusy || !selectedFile}
            >
              {uploadBusy
                ? "جاري التحقق وتطبيق التحديث..."
                : "تطبيق ملف التحديث واستعادة الموقع"}
            </button>
            <Link href="/" className="btn alt">
              العودة إلى الموقع الرئيسي (/)
            </Link>
          </div>
        </form>

        {uploadClientError ? (
          <div className="alert alert-danger" role="alert">
            {uploadClientError}
          </div>
        ) : null}

        {uploadResult ? (
          <div
            className={
              uploadResult.status === "applied"
                ? "alert alert-safe"
                : uploadResult.status === "rejected"
                  ? "alert alert-danger"
                  : "alert alert-warn"
            }
            role="status"
          >
            <strong>{uploadResult.headline}</strong>
            {uploadResult.status === "applied" ? (
              <div style={{ marginTop: 10 }}>
                <Link href="/" className="btn primary sm">
                  ✓ الموقع يعمل الآن — فتح الصفحة الرئيسية (200 OK)
                </Link>
              </div>
            ) : null}

            {uploadResult.checks.length > 0 ? (
              <ul className="check-list">
                {uploadResult.checks.map((check) => (
                  <li
                    key={check.id}
                    className={
                      check.passed ? "check-item pass" : "check-item fail"
                    }
                  >
                    <span className="check-icon">
                      {check.passed ? "✓" : "✕"}
                    </span>
                    <div>
                      <strong>{check.label}</strong>
                      <span>{check.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
