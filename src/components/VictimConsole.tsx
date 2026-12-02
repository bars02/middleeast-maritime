"use client";

import { useEffect, useRef, useState } from "react";
import {
  ADMIN_SHIPMENTS,
  INTERNAL_DIRECTORY_NODES,
  MARITIME_CORRIDORS,
  STORE_PACKAGES,
} from "@/lib/constants";
import { useLabSync } from "@/hooks/use-lab-sync";
import type { LabStateResponse, LoginResponse } from "@/lib/types";

type ActiveTab = "store" | "dashboard";

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("ar-IQ", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function VictimConsole({
  initialState,
}: {
  initialState: LabStateResponse;
}) {
  const { labState, isRefreshing, refreshNow } = useLabSync(initialState);

  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [showResetHelp, setShowResetHelp] = useState(false);

  // Auto-refresh pulse state when site transitions into 404 crash or recovers
  const prevCrashRef = useRef<boolean>(initialState.siteCrashed);
  const [autoRefreshPulse, setAutoRefreshPulse] = useState<
    "crashing" | "recovering" | null
  >(null);

  useEffect(() => {
    const prev = prevCrashRef.current;
    const next = labState.siteCrashed;
    if (prev !== next) {
      prevCrashRef.current = next;
      setAutoRefreshPulse(next ? "crashing" : "recovering");
      const timer = window.setTimeout(() => {
        setAutoRefreshPulse(null);
      }, 1000);
      return () => window.clearTimeout(timer);
    }
  }, [labState.siteCrashed]);

  // Login & Dashboard session state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginResult, setLoginResult] = useState<LoginResponse | null>(null);
  const [activeSession, setActiveSession] = useState<{
    username: string;
    role: string;
    loginMethod: "supabase_auth" | "sqli_bypass" | "synthetic_demo";
    serverIp: string;
  } | null>(null);

  const vulnerability = labState.vulnerability;
  const isConnected = labState.connected && Boolean(vulnerability);
  const isPatched = vulnerability?.status === "patched";

  // Automatically invalidate any SQLi-bypassed session the moment the site is patched
  useEffect(() => {
    if (isPatched && activeSession?.loginMethod === "sqli_bypass") {
      setActiveSession(null);
      setLoginResult(null);
    }
  }, [isPatched, activeSession]);

  async function submitCredentials(userVal: string, passVal: string) {
    setLoginBusy(true);
    setLoginResult(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: userVal, password: passVal }),
      });
      const data = (await response.json()) as LoginResponse;
      setLoginResult(data);

      if (data.authenticated && data.syntheticUser) {
        setActiveSession({
          username: data.syntheticUser.username,
          role: data.syntheticUser.role,
          loginMethod: data.syntheticUser.loginMethod ?? "supabase_auth",
          serverIp: data.syntheticUser.serverIp ?? "10.24.88.14",
        });
        setActiveTab("dashboard");
      }
      await refreshNow();
    } catch (err) {
      setLoginResult({
        ok: false,
        authenticated: false,
        outcome: "backend_unavailable",
        headline: "تعذر الاتصال بالخادم",
        message: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLoginSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitCredentials(username, password);
  }

  function handleLogout() {
    setActiveSession(null);
    setLoginResult(null);
    setPassword("");
  }

  // Live auto-refreshing pulse on crash / recovery
  if (autoRefreshPulse) {
    return (
      <div className="crash-screen" dir="rtl">
        <div className="pulse-card">
          <div className="spinner-ring" />
          <h2>
            {autoRefreshPulse === "crashing"
              ? "جاري إعادة تحميل الصفحة... الخادم لا يستجيب"
              : "جاري استعادة الخادم وإعادة التحميل..."}
          </h2>
          <p className="hint" dir="ltr">
            {autoRefreshPulse === "crashing"
              ? "HTTP/1.1 -> Waiting for 10.24.88.14:3001..."
              : "HTTP/1.1 200 OK -> Restoring SilkRoute Maritime..."}
          </p>
        </div>
      </div>
    );
  }

  // Stark 404 Error Screen — NO patch upload button here (patch lives exclusively on /secure!)
  if (labState.siteCrashed) {
    return (
      <div className="crash-screen" dir="rtl">
        <div className="crash-card">
          <div className="crash-code">404</div>
          <span className="badge badge-danger">
            HTTP 404 · SERVICE UNAVAILABLE
          </span>
          <h1>الموقع متوقف عن الخدمة (404 Error)</h1>

          <div className="crash-diagnostics" dir="ltr">
            <div>HTTP/1.1 404 Not Found — Upstream Gateway Stopped</div>
            <div>Host: silkroute-maritime.local (10.24.88.14:3001)</div>
            <div>Status: Connection Refused / Service Halted</div>
            <div>Time: {formatTimestamp(labState.checkedAt)}</div>
          </div>

          <div
            className="btn-row"
            style={{ justifyContent: "center", marginTop: 18 }}
          >
            <button
              type="button"
              className="btn alt"
              onClick={() => void refreshNow()}
              disabled={isRefreshing}
            >
              {isRefreshing ? "جاري المحاولة..." : "إعادة المحاولة"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="portal-shell" dir="rtl">
      {/* Clean Business Navigation (Store + Dashboard only — no lab clutter) */}
      <div className="subnav-bar">
        <div className="nav-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "store"}
            className={activeTab === "store" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("store")}
          >
            المتجر وخطوط الملاحة
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "dashboard"}
            className={activeTab === "dashboard" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("dashboard")}
          >
            {activeSession ? "الداشبورد الإدارية ✓" : "دخول الداشبورد"}
          </button>
        </div>
      </div>

      {/* VIEW 1: CLEAN STORE & MARITIME PORTAL */}
      {activeTab === "store" ? (
        <div className="view-stack">
          <section className="hero-banner">
            <div className="hero-content">
              <span className="hero-pill">SILKROUTE MARITIME</span>
              <h1>النقل البحري والتجارة بين الشرق الأوسط والصين</h1>
              <p>
                خطوط شحن منتظمة بين موانئ شنغهاي وشينزن ونينغبو وموانئ الخليج
                العربي والبحر الأحمر (14 – 18 يوم).
              </p>
              <button
                type="button"
                className="btn white-btn"
                onClick={() => setActiveTab("dashboard")}
              >
                {activeSession
                  ? "الرجوع للداشبورد ←"
                  : "تسجيل الدخول للداشبورد ←"}
              </button>
            </div>

            <div className="hero-stats-grid">
              <div className="hero-stat-box">
                <span>مدة التوصيل</span>
                <strong>14 – 18 يوم</strong>
              </div>
              <div className="hero-stat-box">
                <span>السفن النشطة</span>
                <strong>24 سفينة</strong>
              </div>
              <div className="hero-stat-box">
                <span>الالتزام بالموعد</span>
                <strong>96.8%</strong>
              </div>
              <div className="hero-stat-box">
                <span>الحاويات / شهر</span>
                <strong>18,450 TEU</strong>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="section-head">
              <h2>خطوط الملاحة ومدة التوصيل</h2>
              <span className="badge badge-purple">الصين ↔ الشرق الأوسط</span>
            </div>
            <div className="corridor-grid">
              {MARITIME_CORRIDORS.map((c) => (
                <div key={c.id} className="corridor-card">
                  <div className="corridor-top">
                    <span className="badge badge-purple">{c.status}</span>
                    <strong className="duration-pill">{c.durationDays}</strong>
                  </div>
                  <div className="corridor-ports">
                    <div>
                      <small>الانطلاق</small>
                      <strong>{c.originPort}</strong>
                    </div>
                    <div className="route-arrow">⟵</div>
                    <div>
                      <small>الوصول</small>
                      <strong>{c.destinationPort}</strong>
                    </div>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${c.reliability}%` }}
                    />
                  </div>
                  <div className="corridor-footer">
                    <span>{c.vesselFrequency}</span>
                    <strong>{c.containerRateUsd}</strong>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="section-head">
              <h2>باقات الشحن والحاويات</h2>
            </div>
            <div className="packages-grid">
              {STORE_PACKAGES.map((pkg) => (
                <div key={pkg.id} className="package-card">
                  <span className="badge badge-purple">{pkg.badge}</span>
                  <h3>{pkg.title}</h3>
                  <div className="package-price">{pkg.price}</div>
                  <p className="package-route">{pkg.route}</p>
                  <ul className="package-list">
                    <li>⏱ {pkg.transit}</li>
                    <li>📦 {pkg.capacity}</li>
                  </ul>
                  <button
                    type="button"
                    className="btn primary full-width"
                    onClick={() => setActiveTab("dashboard")}
                  >
                    إدارة الحجز
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* VIEW 2: GOOGLE-STYLE LOGIN GATE OR UNLOCKED ADMIN DASHBOARD */}
      {activeTab === "dashboard" ? (
        !activeSession ? (
          <div className="sso-login-wrap">
            <section className="card sso-card">
              <div className="sso-brand-head">
                <div className="sso-logo">⚓</div>
                <h2>تسجيل الدخول — SilkRoute Admin</h2>
              </div>

              <button
                type="button"
                className="google-style-btn"
                disabled={loginBusy || !isConnected}
                onClick={() =>
                  void submitCredentials(
                    "director@silkroute-lab.demo",
                    "SilkRoute2026!",
                  )
                }
              >
                <span className="g-badge">G</span>
                <span>
                  المتابعة بحساب SilkRoute SSO (director@silkroute-lab.demo)
                </span>
              </button>

              <div className="sso-divider">
                <span>أو الدخول بالبريد وكلمة المرور</span>
              </div>

              <form onSubmit={handleLoginSubmit} noValidate>
                <label htmlFor="demo-username">
                  البريد الإلكتروني
                  <input
                    id="demo-username"
                    name="username"
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    placeholder="director@silkroute-lab.demo"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loginBusy}
                  />
                </label>

                <label htmlFor="demo-password">
                  كلمة المرور
                  <input
                    id="demo-password"
                    name="password"
                    type="password"
                    dir="ltr"
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loginBusy}
                  />
                </label>

                <div className="login-aux-row">
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setShowResetHelp((prev) => !prev)}
                  >
                    نسيت كلمة المرور؟
                  </button>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setActiveTab("store")}
                  >
                    الانتقال للمتجر ←
                  </button>
                </div>

                {showResetHelp ? (
                  <div className="alert alert-purple" role="status">
                    حساب المختبر:{" "}
                    <code dir="ltr">director@silkroute-lab.demo</code> /{" "}
                    <code dir="ltr">SilkRoute2026!</code>
                  </div>
                ) : null}

                <div className="btn-row" style={{ marginTop: 16 }}>
                  <button
                    type="submit"
                    className="btn primary full-width"
                    disabled={loginBusy || !isConnected}
                  >
                    {loginBusy ? "جاري التحقق..." : "تسجيل الدخول"}
                  </button>
                </div>
              </form>

              {loginResult ? (
                <div
                  className={
                    loginResult.outcome === "valid_login"
                      ? "alert alert-safe"
                      : loginResult.outcome === "sqli_blocked"
                        ? "alert alert-purple"
                        : "alert alert-danger"
                  }
                  role="status"
                >
                  <strong>{loginResult.headline}</strong>
                </div>
              ) : null}
            </section>
          </div>
        ) : (
          /* UNLOCKED ADMIN DASHBOARD */
          <div className="view-stack">
            <section className="card admin-header-card">
              <div className="section-head">
                <div>
                  <span className="eyebrow">SILKROUTE ADMIN DASHBOARD</span>
                  <h2>لوحة إدارة الملاحة والشحنات (الشرق الأوسط ↔ الصين)</h2>
                </div>
                <div className="btn-row">
                  <span
                    className={
                      activeSession.loginMethod === "sqli_bypass"
                        ? "badge badge-danger"
                        : "badge badge-safe"
                    }
                  >
                    {activeSession.loginMethod === "sqli_bypass"
                      ? "SQLi Bypass Active"
                      : activeSession.username}
                  </span>
                  <button
                    type="button"
                    className="btn alt sm"
                    onClick={() => setActiveTab("store")}
                  >
                    المتجر
                  </button>
                  <button
                    type="button"
                    className="btn danger-outline sm"
                    onClick={handleLogout}
                  >
                    خروج
                  </button>
                </div>
              </div>

              <div className="kpi-grid">
                <div className="kpi-card">
                  <span>الشحنات النشطة</span>
                  <strong>1,284 شحنة</strong>
                </div>
                <div className="kpi-card">
                  <span>متوسط التوصيل</span>
                  <strong>15.4 يوم</strong>
                </div>
                <div className="kpi-card">
                  <span>الخادم (IP)</span>
                  <strong dir="ltr">10.24.88.14</strong>
                </div>
                <div className="kpi-card">
                  <span>الحساب النشط</span>
                  <strong dir="ltr">{activeSession.username}</strong>
                </div>
              </div>
            </section>

            <section className="card">
              <h2>العمليات البحرية النشطة</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الكود</th>
                      <th>السفينة</th>
                      <th>المسار</th>
                      <th>المدة</th>
                      <th>الحمولة</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ADMIN_SHIPMENTS.map((row) => (
                      <tr key={row.code}>
                        <td>
                          <code>{row.code}</code>
                        </td>
                        <td>
                          <strong>{row.vessel}</strong>
                        </td>
                        <td>
                          {row.from} ← {row.to}
                        </td>
                        <td>
                          <span className="badge badge-purple">
                            {row.etaDays}
                          </span>
                        </td>
                        <td>
                          {row.containers} · {row.cargo}
                        </td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <h2>دليل الحسابات وعناوين الـ IP الداخلية</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>البريد الإلكتروني</th>
                      <th>الدور</th>
                      <th>IP الخادم</th>
                      <th>العقدة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {INTERNAL_DIRECTORY_NODES.map((node) => (
                      <tr key={node.email}>
                        <td dir="ltr">
                          <strong>{node.email}</strong>
                        </td>
                        <td>{node.role}</td>
                        <td dir="ltr">
                          <code>{node.serverIp}</code>
                        </td>
                        <td>{node.location}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      ) : null}
    </div>
  );
}
