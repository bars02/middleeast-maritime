create extension if not exists pgcrypto;
create table if not exists public.lab_scenarios (
 id text primary key, title text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.lab_vulnerabilities (
 id text primary key, scenario_id text not null references public.lab_scenarios(id) on delete cascade,
 name text not null, severity text not null check (severity in ('low','medium','high','critical')),
 status text not null default 'vulnerable' check (status in ('vulnerable','patched')), updated_at timestamptz not null default now()
);
create table if not exists public.lab_remediations (
 id uuid primary key default gen_random_uuid(), scenario_id text not null references public.lab_scenarios(id) on delete cascade,
 vulnerability_id text not null references public.lab_vulnerabilities(id), package_id text not null, package_version text not null,
 result text not null check (result in ('accepted','rejected','applied')), created_at timestamptz not null default now()
);
create table if not exists public.lab_events (
 id uuid primary key default gen_random_uuid(), scenario_id text not null references public.lab_scenarios(id) on delete cascade,
 event_type text not null, description text not null, result text, created_at timestamptz not null default now()
);
insert into public.lab_scenarios(id,title) values('cyberlab-demo','CyberLab Demo Application') on conflict do nothing;
insert into public.lab_vulnerabilities(id,scenario_id,name,severity,status)
values('SQLI-001','cyberlab-demo','SQL Injection','high','vulnerable') on conflict do nothing;
alter table public.lab_scenarios enable row level security;
alter table public.lab_vulnerabilities enable row level security;
alter table public.lab_remediations enable row level security;
alter table public.lab_events enable row level security;
-- Add reviewed RLS policies and server-side trusted writes during implementation.
