-- Regression for application_events read and insert permissions.
-- Run only on a disposable Supabase database after the base, staff-boundary,
-- and application-events access-boundary migrations. Fixtures are rolled back.
begin;

do $$
begin
  if (select count(*) from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'application_events'
        and cmd = 'SELECT' and permissive = 'PERMISSIVE') <> 1
     or not exists (
       select 1 from pg_catalog.pg_policies
       where schemaname = 'public' and tablename = 'application_events'
         and policyname = 'Admins and staff see all; students see own public events'
         and cmd = 'SELECT' and permissive = 'PERMISSIVE'
     ) then
    raise exception 'Expected only the Admin/staff/own-public-student SELECT policy.';
  end if;

  if (select count(*) from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'application_events'
        and cmd = 'INSERT' and permissive = 'PERMISSIVE') <> 2
     or not exists (
       select 1 from pg_catalog.pg_policies
       where schemaname = 'public' and tablename = 'application_events'
         and policyname = 'Admins can add application events'
         and cmd = 'INSERT' and permissive = 'PERMISSIVE'
         and roles = array['authenticated']::name[] and qual is null
     )
     or not exists (
       select 1 from pg_catalog.pg_policies
       where schemaname = 'public' and tablename = 'application_events'
         and policyname = 'Staff can add internal application notes'
         and cmd = 'INSERT' and permissive = 'PERMISSIVE'
         and roles = array['authenticated']::name[] and qual is null
     ) then
    raise exception 'Expected separate Admin-event and staff-internal-note INSERT policies only.';
  end if;

  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'application_events'
      and (cmd = 'ALL' or (cmd in ('SELECT', 'INSERT') and permissive = 'RESTRICTIVE'))
  ) then
    raise exception 'Unexpected ALL or restrictive SELECT/INSERT policy requires review.';
  end if;
end;
$$;

insert into auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'event-boundary-admin@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'event-boundary-editor@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'event-boundary-student-a@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'event-boundary-student-b@example.test', '', '{}'::jsonb, '{}'::jsonb);

insert into public.staff_members (user_id, role) values
  ('10000000-0000-4000-8000-000000000001', 'admin'),
  ('10000000-0000-4000-8000-000000000002', 'editor');

insert into public.student_applications (id, student_id, destination, study_level, field_of_study, intake)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Germany', 'Undergraduate', 'Engineering', 'Fall 2027'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'Turkey', 'Graduate', 'Education', 'Spring 2028'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Canada', 'Undergraduate', 'Business', 'Fall 2028');

insert into public.application_events (id, application_id, actor_id, event_type, detail, is_internal)
values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'status_change', 'Student A public fixture event', false),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'staff_note', 'Student A internal fixture note', true),
  ('50000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'status_change', 'Student B public fixture event', false),
  ('50000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'staff_note', 'Editor application internal fixture note', true);

-- Anonymous users receive no event rows, even if table SELECT is granted.
set local role anon;
do $$
declare
  read_denied boolean := false;
  visible_event boolean := false;
begin
  begin
    select exists (select 1 from public.application_events
      where id = '50000000-0000-4000-8000-000000000001') into visible_event;
  exception when insufficient_privilege then
    read_denied := true;
  end;
  if not read_denied and visible_event then
    raise exception 'Anonymous user can read application events';
  end if;
end;
$$;

reset role;
set local role authenticated;

-- Admins can read every fixture event and insert both public events and notes.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
declare
  changed_rows integer;
begin
  if not cms_private.is_admin() then raise exception 'Admin role resolution failed'; end if;
  if (select count(*) from public.application_events where id in (
    '50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000004'
  )) <> 4 then raise exception 'Admin cannot read all fixture application events'; end if;

  insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
  values ('20000000-0000-4000-8000-000000000001', auth.uid(), 'staff_note', 'Admin internal note fixture', true);
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then raise exception 'Admin cannot insert an internal staff note'; end if;

  insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
  values ('20000000-0000-4000-8000-000000000001', auth.uid(), 'status_change', 'Admin public event fixture', false);
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then raise exception 'Admin cannot insert a non-note application event'; end if;
end;
$$;

-- Editors retain full read access and can insert their own internal staff notes.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
declare
  access_denied boolean := false;
begin
  if not cms_private.is_staff() or cms_private.is_admin() then raise exception 'Editor role resolution failed'; end if;
  if (select count(*) from public.application_events where id in (
    '50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000004'
  )) <> 4 then raise exception 'Editor cannot read all fixture application events'; end if;

  insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
  values ('20000000-0000-4000-8000-000000000001', auth.uid(), 'staff_note', 'Editor internal note fixture', true);

  begin
    insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
    values ('20000000-0000-4000-8000-000000000001', auth.uid(), 'status_change', 'Editor event attempt', false);
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Editor can insert a non-note application event'; end if;

  access_denied := false;
  begin
    insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
    values ('20000000-0000-4000-8000-000000000001', auth.uid(), 'staff_note', 'Editor public note attempt', false);
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Editor can insert a non-internal staff note'; end if;

  access_denied := false;
  begin
    insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
    values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'staff_note', 'Editor actor spoof attempt', true);
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Editor can insert a note for another actor'; end if;
end;
$$;

-- Student A sees only their own public event and cannot insert any event.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $$
declare
  access_denied boolean := false;
begin
  if cms_private.is_admin() or cms_private.is_staff() then raise exception 'Student A unexpectedly has staff access'; end if;
  if not exists (select 1 from public.application_events where id = '50000000-0000-4000-8000-000000000001') then
    raise exception 'Student A cannot read their own public event';
  end if;
  if exists (select 1 from public.application_events where id in (
    '50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000004'
  )) then raise exception 'Student A can read an internal or another user event'; end if;

  begin
    insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
    values ('20000000-0000-4000-8000-000000000001', auth.uid(), 'staff_note', 'Student A insert attempt', true);
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Student A can insert an application event'; end if;
end;
$$;

-- Student B has the symmetric ownership boundary.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
do $$
declare
  access_denied boolean := false;
begin
  if cms_private.is_admin() or cms_private.is_staff() then raise exception 'Student B unexpectedly has staff access'; end if;
  if not exists (select 1 from public.application_events where id = '50000000-0000-4000-8000-000000000003') then
    raise exception 'Student B cannot read their own public event';
  end if;
  if exists (select 1 from public.application_events where id in (
    '50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000004'
  )) then raise exception 'Student B can read an internal or another user event'; end if;

  begin
    insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
    values ('20000000-0000-4000-8000-000000000002', auth.uid(), 'staff_note', 'Student B insert attempt', true);
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Student B can insert an application event'; end if;
end;
$$;

rollback;
