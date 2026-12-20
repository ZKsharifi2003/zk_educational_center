-- Restore staff-wide event reads and staff-note inserts while keeping student
-- reads limited to their own public events. Supports both pre-boundary staff
-- policies and the Admin-only policies from 20261220000000.
begin;

do $$
declare
  policy_row record;
  unexpected_select_policies text;
  unexpected_insert_policies text;
  recognized_select_count integer;
  recognized_insert_count integer;
  admin_helper_body text;
  staff_helper_body text;
begin
  if to_regclass('public.application_events') is null
     or to_regclass('public.student_applications') is null
     or to_regclass('public.staff_members') is null
     or to_regprocedure('auth.uid()') is null
     or to_regprocedure('cms_private.is_admin()') is null
     or to_regprocedure('cms_private.is_staff()') is null then
    raise exception 'Application-event prerequisites are missing; apply and verify the student-portal and staff-permission migrations first.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'application_events'
      and column_name in ('id', 'application_id', 'actor_id', 'event_type', 'detail', 'is_internal')
    group by table_schema, table_name having count(distinct column_name) = 6
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'student_applications'
      and column_name in ('id', 'student_id')
    group by table_schema, table_name having count(distinct column_name) = 2
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'staff_members'
      and column_name in ('user_id', 'role')
    group by table_schema, table_name having count(distinct column_name) = 2
  ) then
    raise exception 'Application-event prerequisites have incompatible table columns.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_class
    where oid = 'public.application_events'::regclass and relrowsecurity
  ) then
    raise exception 'Row-level security is not enabled on public.application_events.';
  end if;

  if not has_table_privilege('authenticated', 'public.application_events', 'SELECT')
     or not has_table_privilege('authenticated', 'public.application_events', 'INSERT')
     or not has_table_privilege('authenticated', 'public.student_applications', 'SELECT')
     or not has_schema_privilege('authenticated', 'cms_private', 'USAGE')
     or not has_function_privilege('authenticated', 'cms_private.is_admin()', 'EXECUTE')
     or not has_function_privilege('authenticated', 'cms_private.is_staff()', 'EXECUTE') then
    raise exception 'Required authenticated table, schema, or helper privileges are missing.';
  end if;

  select p.prosrc into admin_helper_body
  from pg_catalog.pg_proc p
  where p.oid = to_regprocedure('cms_private.is_admin()')
    and p.pronargs = 0 and p.prorettype = 'boolean'::regtype
    and p.provolatile = 's' and p.prosecdef
    and coalesce(p.proconfig, array[]::text[]) @> array['search_path=""']::text[];
  if admin_helper_body is null
     or regexp_replace(lower(admin_helper_body), '[[:space:]()]', '', 'g')
        <> 'selectexistsselect1frompublic.staff_memberswhereuser_id=selectauth.uidandrole=''admin'';' then
    raise exception 'cms_private.is_admin() is not the expected stable, search_path-empty helper.';
  end if;

  select p.prosrc into staff_helper_body
  from pg_catalog.pg_proc p
  where p.oid = to_regprocedure('cms_private.is_staff()')
    and p.pronargs = 0 and p.prorettype = 'boolean'::regtype
    and p.provolatile = 's' and p.prosecdef
    and coalesce(p.proconfig, array[]::text[]) @> array['search_path=""']::text[];
  if staff_helper_body is null
     or regexp_replace(lower(staff_helper_body), '[[:space:]()]', '', 'g')
        <> 'selectexistsselect1frompublic.staff_memberswhereuser_id=selectauth.uid;' then
    raise exception 'cms_private.is_staff() is not the expected stable, search_path-empty helper.';
  end if;

  -- Accept only the named policies from the portal/staff migrations and the
  -- prior access-boundary migration. Check their role and expected predicate
  -- components before replacing them; leave unrelated policies untouched.
  select count(*) into recognized_select_count
  from pg_catalog.pg_policies p
  where p.schemaname = 'public' and p.tablename = 'application_events'
    and p.cmd = 'SELECT' and p.permissive = 'PERMISSIVE'
    and p.roles = array['authenticated']::name[]
    and p.policyname in (
      'Students see public application events and staff see all',
      'Students see public application events and admins see all'
    )
    and p.qual is not null
    and position('is_internal' in lower(p.qual)) > 0
    and position('student_applications' in lower(p.qual)) > 0
    and position('student_id' in lower(p.qual)) > 0
    and position('auth.uid' in lower(p.qual)) > 0
    and (
      (p.policyname = 'Students see public application events and staff see all'
        and position('cms_private.is_staff' in lower(p.qual)) > 0)
      or
      (p.policyname = 'Students see public application events and admins see all'
        and position('cms_private.is_admin' in lower(p.qual)) > 0)
    );

  select string_agg(format('%I [roles=%s, using=%s]', p.policyname, p.roles, coalesce(p.qual, '<none>')), '; ' order by p.policyname)
    into unexpected_select_policies
  from pg_catalog.pg_policies p
  where p.schemaname = 'public' and p.tablename = 'application_events'
    and p.cmd = 'SELECT' and p.permissive = 'PERMISSIVE'
    and not (
      p.roles = array['authenticated']::name[]
      and p.policyname in (
        'Students see public application events and staff see all',
        'Students see public application events and admins see all'
      )
      and p.qual is not null
      and position('is_internal' in lower(p.qual)) > 0
      and position('student_applications' in lower(p.qual)) > 0
      and position('student_id' in lower(p.qual)) > 0
      and position('auth.uid' in lower(p.qual)) > 0
      and (
        (p.policyname = 'Students see public application events and staff see all'
          and position('cms_private.is_staff' in lower(p.qual)) > 0)
        or
        (p.policyname = 'Students see public application events and admins see all'
          and position('cms_private.is_admin' in lower(p.qual)) > 0)
      )
    );

  if recognized_select_count = 0 or unexpected_select_policies is not null then
    raise exception 'Unrecognized application_events SELECT policy state. Recognized=%; unexpected=%',
      recognized_select_count, coalesce(unexpected_select_policies, '<none>');
  end if;

  select count(*) into recognized_insert_count
  from pg_catalog.pg_policies p
  where p.schemaname = 'public' and p.tablename = 'application_events'
    and p.cmd = 'INSERT' and p.permissive = 'PERMISSIVE'
    and p.roles = array['authenticated']::name[] and p.qual is null
    and regexp_replace(
      regexp_replace(lower(coalesce(p.with_check, '')), '[[:space:]()]', '', 'g'),
      'as(is_staff|is_admin|uid)', '', 'g'
    ) in (
      'selectcms_private.is_staffandactor_id=selectauth.uid',
      'selectcms_private.is_staffandactor_id=auth.uid',
      'cms_private.is_staffandactor_id=selectauth.uid',
      'cms_private.is_staffandactor_id=auth.uid',
      'selectcms_private.is_adminandactor_id=selectauth.uid',
      'selectcms_private.is_adminandactor_id=auth.uid',
      'cms_private.is_adminandactor_id=selectauth.uid',
      'cms_private.is_adminandactor_id=auth.uid'
    );

  select string_agg(format('%I [roles=%s, with_check=%s]', p.policyname, p.roles, coalesce(p.with_check, '<none>')), '; ' order by p.policyname)
    into unexpected_insert_policies
  from pg_catalog.pg_policies p
  where p.schemaname = 'public' and p.tablename = 'application_events'
    and p.cmd = 'INSERT' and p.permissive = 'PERMISSIVE'
    and not (
      p.roles = array['authenticated']::name[] and p.qual is null
      and regexp_replace(
        regexp_replace(lower(coalesce(p.with_check, '')), '[[:space:]()]', '', 'g'),
        'as(is_staff|is_admin|uid)', '', 'g'
      ) in (
        'selectcms_private.is_staffandactor_id=selectauth.uid',
        'selectcms_private.is_staffandactor_id=auth.uid',
        'cms_private.is_staffandactor_id=selectauth.uid',
        'cms_private.is_staffandactor_id=auth.uid',
        'selectcms_private.is_adminandactor_id=selectauth.uid',
        'selectcms_private.is_adminandactor_id=auth.uid',
        'cms_private.is_adminandactor_id=selectauth.uid',
        'cms_private.is_adminandactor_id=auth.uid'
      )
    );

  if recognized_insert_count = 0 or unexpected_insert_policies is not null then
    raise exception 'Unrecognized application_events INSERT policy state. Recognized=%; unexpected=%',
      recognized_insert_count, coalesce(unexpected_insert_policies, '<none>');
  end if;

  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'application_events'
      and (cmd = 'ALL' or (cmd in ('SELECT', 'INSERT') and permissive = 'RESTRICTIVE'))
  ) then
    raise exception 'FOR ALL or restrictive application_events SELECT/INSERT policies require manual review.';
  end if;

  for policy_row in
    select policyname from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'application_events'
      and cmd in ('SELECT', 'INSERT') and permissive = 'PERMISSIVE'
  loop
    execute format('drop policy %I on public.application_events', policy_row.policyname);
  end loop;
end;
$$;

create policy "Admins and staff see all; students see own public events"
  on public.application_events for select to authenticated
  using (
    (select cms_private.is_admin())
    or (select cms_private.is_staff())
    or (
      not is_internal
      and exists (
        select 1 from public.student_applications a
        where a.id = application_id and a.student_id = (select auth.uid())
      )
    )
  );

create policy "Admins can add application events"
  on public.application_events for insert to authenticated
  with check (
    (select cms_private.is_admin())
    and actor_id = (select auth.uid())
  );

create policy "Staff can add internal application notes"
  on public.application_events for insert to authenticated
  with check (
    (select cms_private.is_staff())
    and actor_id = (select auth.uid())
    and event_type = 'staff_note'
    and is_internal
  );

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
         and roles = array['authenticated']::name[]
         and position('cms_private.is_admin' in lower(coalesce(qual, ''))) > 0
         and position('cms_private.is_staff' in lower(coalesce(qual, ''))) > 0
         and position('is_internal' in lower(coalesce(qual, ''))) > 0
         and position('student_applications' in lower(coalesce(qual, ''))) > 0
         and position('student_id' in lower(coalesce(qual, ''))) > 0
         and position('auth.uid' in lower(coalesce(qual, ''))) > 0
     ) then
    raise exception 'Postcondition failed: expected Admin/staff all-event access and own-public-student reads only.';
  end if;

  if (select count(*) from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = 'application_events'
        and cmd = 'INSERT' and permissive = 'PERMISSIVE') <> 2
     or not exists (
       select 1 from pg_catalog.pg_policies
       where schemaname = 'public' and tablename = 'application_events'
         and policyname = 'Admins can add application events'
         and cmd = 'INSERT' and permissive = 'PERMISSIVE'
         and roles = array['authenticated']::name[]
         and position('cms_private.is_admin' in lower(coalesce(with_check, ''))) > 0
         and position('actor_id' in lower(coalesce(with_check, ''))) > 0
         and position('auth.uid' in lower(coalesce(with_check, ''))) > 0
     )
     or not exists (
       select 1 from pg_catalog.pg_policies
       where schemaname = 'public' and tablename = 'application_events'
         and policyname = 'Staff can add internal application notes'
         and cmd = 'INSERT' and permissive = 'PERMISSIVE'
         and roles = array['authenticated']::name[]
         and position('cms_private.is_staff' in lower(coalesce(with_check, ''))) > 0
         and position('actor_id' in lower(coalesce(with_check, ''))) > 0
         and position('auth.uid' in lower(coalesce(with_check, ''))) > 0
         and position('staff_note' in lower(coalesce(with_check, ''))) > 0
         and position('is_internal' in lower(coalesce(with_check, ''))) > 0
     ) then
    raise exception 'Postcondition failed: expected Admin event inserts and actor-bound internal staff-note inserts only.';
  end if;
end;
$$;

commit;
