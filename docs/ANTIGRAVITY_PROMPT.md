# Build prompt — Victim app (App B)

This folder is an independent Next.js application (`cyberlab-victim`). Keep all code and dependencies isolated inside this folder; connect to the same Supabase project as `cyberlab-attacker` (`cyberlab-demo` / `SQLI-001`).

## Scenario & Design System
- **Theme**: Clean, modern, accessible **Purple (`#6D28D9` / `#7C3AED`), Light Lavender (`#F5F3FF` / `#EDE9FE`), and White (`#FFFFFF`)** design system.
- **Domain**: **SilkRoute Maritime & Global Trade (بوابة الملاحة والتجارة العالمية بين الشرق الأوسط والصين)** — tracking shipping corridors, container rates, transit durations (14–18 days between Gulf/Middle East ports and Chinese ports), and administrative operations.
- **Navigation Views**:
  1. **Public Store & Shipping Portal (المتجر وبوابة الشحن)**: Clean mock data for China ↔ Middle East routes, transit durations, container booking packages, and vessel metrics, with navigation to Admin Login / Dashboard.
  2. **Admin Login Gate (تسجيل الدخول للداشبورد)**:
     - Authenticates real users registered in **Supabase Authentication** (`supabase.auth.signInWithPassword`, e.g. `bs.pro.good@gmail.com`) as well as the fallback synthetic lab user.
     - Rejects normal invalid credentials (`401`).
     - When `SQLI-001` in Supabase is `vulnerable`, entering the controlled SQL Injection payload (`' OR '1'='1' --`) bypasses password check and unlocks the Admin Dashboard. When `patched`, the SQLi payload is blocked (`401`).
     - Includes password-reset helper and quick switch buttons between Store and Dashboard.
  3. **Admin Dashboard (لوحة التحكم الإدارية)**:
     - Displays Middle East ↔ China shipment operations, delivery durations, customs metrics, and internal server/account directory (emails, internal IPs, roles).
     - Includes the declarative **Security Patch Center** to upload and validate `remediation/cyberlab-sqli-fix.cyberfix.json` (never executing file contents) and transition `SQLI-001` to `patched`.
  4. **Realtime 404 Service Crash Simulation**:
     - Subscribes via Supabase Realtime (with 7s polling fallback). When the Attacker Console triggers a simulated service outage (`site_crash_simulated`) while unpatched, the app automatically switches to a `404 Service Unavailable / Crashed` screen until restored or patched.
