import { NextResponse } from "next/server";
import {
  CONTROLLED_SQLI_PROBES,
  SYNTHETIC_DEMO_USERS,
  VULNERABILITY_ID,
} from "@/lib/constants";
import {
  createReadClient,
  fetchLabSnapshot,
  recordLabEvent,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

function isControlledSqliProbe(value: string): boolean {
  const normalized = value.trim().replace(/\s+/g, " ").toLowerCase();
  if (!normalized) return false;
  if (
    CONTROLLED_SQLI_PROBES.some(
      (probe) => probe.replace(/\s+/g, " ").toLowerCase() === normalized,
    )
  ) {
    return true;
  }
  return (
    normalized.includes("' or '1'='1") ||
    normalized.includes('" or "1"="1') ||
    normalized.includes("' or 1=1") ||
    normalized.startsWith("admin' --") ||
    normalized.startsWith("admin'--")
  );
}

export async function POST(request: Request) {
  let username = "";
  let password = "";

  try {
    const body = (await request.json()) as {
      username?: unknown;
      password?: unknown;
    };
    if (typeof body?.username === "string") username = body.username;
    if (typeof body?.password === "string") password = body.password;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        outcome: "validation_error",
        headline: "طلب تسجيل دخول غير صالح",
        message: "يرجى إدخال البيانات بشكل صحيح.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const trimmedUsername = username.trim();
  const sqliDetected =
    isControlledSqliProbe(trimmedUsername) || isControlledSqliProbe(password);

  // Require username always; require password only for normal (non-SQLi) logins
  if (!trimmedUsername || (!sqliDetected && !password)) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        outcome: "validation_error",
        headline: "بيانات الدخول ناقصة",
        message: "يرجى إدخال البريد الإلكتروني وكلمة المرور.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (trimmedUsername.length > 120 || password.length > 120) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        outcome: "validation_error",
        headline: "النص المدخل طويل جداً",
        message: "يجب ألا يتجاوز الحقل 120 حرفاً.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const snapshot = await fetchLabSnapshot();
  if (!snapshot.configured || !snapshot.connected || !snapshot.vulnerability) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        outcome: "backend_unavailable",
        headline: "قاعدة البيانات غير متصلة",
        message: snapshot.error ?? "تعذر الاتصال بـ Supabase.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (snapshot.siteCrashed) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        outcome: "site_crashed",
        headline: "404 — الموقع متوقف عن الخدمة",
        message: "الخادم متوقف حالياً (404 Service Unavailable).",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const vulnStatus = snapshot.vulnerability.status;

  // 1. Controlled SQL Injection bypass (works even if password field is left blank!)
  if (sqliDetected) {
    if (vulnStatus === "vulnerable") {
      const eventRes = await recordLabEvent({
        eventType: "victim_sqli_bypass_observed",
        description: `تم تجاوز تسجيل الدخول للداشبورد الإدارية عبر SQL Injection (${VULNERABILITY_ID}) بدون الحاجة لكلمة المرور.`,
        result: "vulnerable_bypass",
      });

      return NextResponse.json(
        {
          ok: true,
          authenticated: true,
          outcome: "sqli_bypass_simulated",
          headline: "تم تجاوز تسجيل الدخول عبر SQL Injection!",
          message:
            "تم فتح الداشبورد الإدارية مباشرة بتجاوز التحقق من كلمة المرور.",
          persistedStatus: vulnStatus,
          simulatedQuery: `SELECT id, email, role FROM maritime_admins WHERE email = '${trimmedUsername}' AND password = '${password}';\n-- Result: '1'='1' -> Admin session opened (director@silkroute-lab.demo)`,
          syntheticUser: {
            username: "director@silkroute-lab.demo",
            role: "المدير التنفيذي للمنصة الملاحية (SQLi Bypass)",
            loginMethod: "sqli_bypass",
            serverIp: "10.24.88.14",
          },
          eventPersisted: eventRes.persisted,
          warning: eventRes.error,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    const eventRes = await recordLabEvent({
      eventType: "victim_sqli_blocked",
      description: `تم حظر محاولة SQL Injection على بوابة الدخول لأن ${VULNERABILITY_ID} مُرقّعة (Patched).`,
      result: "blocked_patched",
    });

    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        outcome: "sqli_blocked",
        headline: "تم حظر محاولة SQL Injection — النظام محمي (Patched)",
        message:
          "الاستعلامات المُعلّمة ($1, $2) منعت تنفيذ كود الحقن ورفضت الدخول.",
        persistedStatus: vulnStatus,
        simulatedQuery: `SELECT id, email, role FROM maritime_admins WHERE email = $1 AND password_hash = $2;\n-- $1 = "${trimmedUsername}" -> 0 rows -> BLOCKED`,
        eventPersisted: eventRes.persisted,
        warning: eventRes.error,
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 2. Real Supabase Auth login
  const authClient = createReadClient();
  if (authClient && trimmedUsername.includes("@")) {
    const { data: authData, error: authError } =
      await authClient.auth.signInWithPassword({
        email: trimmedUsername,
        password,
      });

    if (!authError && authData?.user) {
      const userEmail = authData.user.email ?? trimmedUsername;
      const eventRes = await recordLabEvent({
        eventType: "normal_login_success",
        description: `تسجيل دخول نظامي ناجح عبر Supabase Auth (${userEmail}).`,
        result: "authenticated",
      });

      return NextResponse.json(
        {
          ok: true,
          authenticated: true,
          outcome: "valid_login",
          headline: "تم تسجيل الدخول بنجاح",
          message: `مرحباً بك (${userEmail}).`,
          persistedStatus: vulnStatus,
          syntheticUser: {
            username: userEmail,
            role: "مدير المنصة الملاحية",
            loginMethod: "supabase_auth",
            serverIp: "10.24.88.14",
          },
          eventPersisted: eventRes.persisted,
          warning: eventRes.error,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  // 3. Synthetic demo accounts
  const matchedUser = SYNTHETIC_DEMO_USERS.find(
    (user) =>
      user.username.toLowerCase() === trimmedUsername.toLowerCase() &&
      user.password === password,
  );

  if (matchedUser) {
    const eventRes = await recordLabEvent({
      eventType: "normal_login_success",
      description: `تسجيل دخول ناجح بحساب المختبر (${matchedUser.username}).`,
      result: "authenticated",
    });

    return NextResponse.json(
      {
        ok: true,
        authenticated: true,
        outcome: "valid_login",
        headline: "تم تسجيل الدخول بنجاح",
        message: `مرحباً بك ${matchedUser.username}.`,
        persistedStatus: vulnStatus,
        syntheticUser: {
          username: matchedUser.username,
          role: matchedUser.role,
          loginMethod: "synthetic_demo",
          serverIp: "10.24.88.14",
        },
        eventPersisted: eventRes.persisted,
        warning: eventRes.error,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  // 4. Reject invalid credentials
  const eventRes = await recordLabEvent({
    eventType: "victim_login_rejected",
    description: `رفض محاولة تسجيل دخول خاطئة للحساب "${trimmedUsername.slice(0, 40)}".`,
    result: "rejected",
  });

  return NextResponse.json(
    {
      ok: false,
      authenticated: false,
      outcome: "invalid_credentials",
      headline: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
      message: "تم رفض الدخول — تأكد من البيانات.",
      persistedStatus: vulnStatus,
      eventPersisted: eventRes.persisted,
      warning: eventRes.error,
    },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
