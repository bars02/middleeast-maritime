-- Shared CyberLab migration: RLS read policies, Realtime publication, and trusted server-side RPCs.
-- Apply 0001_shared_lab_schema.sql and this file ONCE to the shared Supabase project
-- (from either cyberlab-attacker or cyberlab-victim, not twice).

-- 1. Helpful indexes for event and remediation feeds
create index if not exists idx_lab_events_scenario_created
  on public.lab_events (scenario_id, created_at desc);

create index if not exists idx_lab_remediations_scenario_created
  on public.lab_remediations (scenario_id, created_at desc);

-- 2. Strict read-only RLS policies scoped to the allowlisted demo scenario.
-- Direct INSERT / UPDATE / DELETE from anon or authenticated clients remain denied by RLS.
-- All writes must execute through trusted Next.js server-side routes using SUPABASE_SERVICE_ROLE_KEY.

drop policy if exists "lab_scenarios_select_demo" on public.lab_scenarios;
create policy "lab_scenarios_select_demo"
  on public.lab_scenarios
  for select
  to anon, authenticated
  using (id = 'cyberlab-demo');

drop policy if exists "lab_vulnerabilities_select_demo" on public.lab_vulnerabilities;
create policy "lab_vulnerabilities_select_demo"
  on public.lab_vulnerabilities
  for select
  to anon, authenticated
  using (scenario_id = 'cyberlab-demo' and id = 'SQLI-001');

drop policy if exists "lab_remediations_select_demo" on public.lab_remediations;
create policy "lab_remediations_select_demo"
  on public.lab_remediations
  for select
  to anon, authenticated
  using (scenario_id = 'cyberlab-demo' and vulnerability_id = 'SQLI-001');

drop policy if exists "lab_events_select_demo" on public.lab_events;
create policy "lab_events_select_demo"
  on public.lab_events
  for select
  to anon, authenticated
  using (scenario_id = 'cyberlab-demo');

-- 3. Trusted atomic server-side transition functions (executable ONLY by service_role)

create or replace function public.apply_sqli_remediation(
  p_package_id text,
  p_package_version text
)
returns table (
  remediation_id uuid,
  vulnerability_id text,
  previous_status text,
  new_status text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev_status text;
  v_updated_at timestamptz;
  v_rem_id uuid;
begin
  -- Enforce allowlisted remediation metadata only; never execute arbitrary payloads.
  if p_package_id is distinct from 'cyberlab-sqli-fix' or p_package_version is distinct from '1.0' then
    raise exception 'Allowlist violation: unsupported remediation package metadata';
  end if;

  select lv.status
    into v_prev_status
  from public.lab_vulnerabilities lv
  where lv.id = 'SQLI-001'
    and lv.scenario_id = 'cyberlab-demo'
  for update;

  if not found then
    raise exception 'Allowlisted finding SQLI-001 for cyberlab-demo not found';
  end if;

  update public.lab_vulnerabilities
     set status = 'patched',
         updated_at = now()
   where id = 'SQLI-001'
     and scenario_id = 'cyberlab-demo'
  returning public.lab_vulnerabilities.updated_at into v_updated_at;

  insert into public.lab_remediations (
    scenario_id,
    vulnerability_id,
    package_id,
    package_version,
    result
  ) values (
    'cyberlab-demo',
    'SQLI-001',
    p_package_id,
    p_package_version,
    'applied'
  )
  returning id into v_rem_id;

  insert into public.lab_events (
    scenario_id,
    event_type,
    description,
    result
  ) values (
    'cyberlab-demo',
    'remediation_applied',
    case
      when v_prev_status = 'patched' then
        'Valid package cyberlab-sqli-fix (v1.0) re-verified on Victim Demo App; SQLI-001 remains patched with parameterized queries.'
      else
        'Valid package cyberlab-sqli-fix (v1.0) applied on Victim Demo App. Trusted server transition updated SQLI-001 from vulnerable to patched.'
    end,
    'patched'
  );

  return query
    select v_rem_id, 'SQLI-001'::text, v_prev_status, 'patched'::text, v_updated_at;
end;
$$;

create or replace function public.record_rejected_remediation(
  p_package_id text,
  p_package_version text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rem_id uuid;
  v_safe_pkg text;
  v_safe_ver text;
  v_safe_reason text;
begin
  v_safe_pkg := left(coalesce(nullif(trim(p_package_id), ''), 'invalid-package'), 120);
  v_safe_ver := left(coalesce(nullif(trim(p_package_version), ''), 'unknown'), 40);
  v_safe_reason := left(coalesce(nullif(trim(p_reason), ''), 'Package failed server-side schema validation.'), 500);

  insert into public.lab_remediations (
    scenario_id,
    vulnerability_id,
    package_id,
    package_version,
    result
  ) values (
    'cyberlab-demo',
    'SQLI-001',
    v_safe_pkg,
    v_safe_ver,
    'rejected'
  )
  returning id into v_rem_id;

  insert into public.lab_events (
    scenario_id,
    event_type,
    description,
    result
  ) values (
    'cyberlab-demo',
    'remediation_rejected',
    'Uploaded remediation package was rejected by server validation: ' || v_safe_reason,
    'rejected'
  );

  return v_rem_id;
end;
$$;

create or replace function public.reset_lab_scenario()
returns table (
  vulnerability_id text,
  new_status text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_at timestamptz;
begin
  update public.lab_vulnerabilities
     set status = 'vulnerable',
         updated_at = now()
   where id = 'SQLI-001'
     and scenario_id = 'cyberlab-demo'
  returning public.lab_vulnerabilities.updated_at into v_updated_at;

  insert into public.lab_events (
    scenario_id,
    event_type,
    description,
    result
  ) values (
    'cyberlab-demo',
    'scenario_reset',
    'Lab scenario reset to initial vulnerable baseline for SQLI-001 so the learning workflow can be replayed.',
    'vulnerable'
  );

  return query
    select 'SQLI-001'::text, 'vulnerable'::text, v_updated_at;
end;
$$;

revoke all on function public.apply_sqli_remediation(text, text) from public, anon, authenticated;
grant execute on function public.apply_sqli_remediation(text, text) to service_role;

revoke all on function public.record_rejected_remediation(text, text, text) from public, anon, authenticated;
grant execute on function public.record_rejected_remediation(text, text, text) to service_role;

revoke all on function public.reset_lab_scenario() from public, anon, authenticated;
grant execute on function public.reset_lab_scenario() to service_role;

-- 4. Enable Supabase Realtime for shared live status updates across both apps
alter table public.lab_vulnerabilities replica identity full;
alter table public.lab_events replica identity full;
alter table public.lab_remediations replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'lab_vulnerabilities'
    ) then
      alter publication supabase_realtime add table public.lab_vulnerabilities;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'lab_events'
    ) then
      alter publication supabase_realtime add table public.lab_events;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'lab_remediations'
    ) then
      alter publication supabase_realtime add table public.lab_remediations;
    end if;
  end if;
end
$$;
