-- Reassert the application_events read boundary and normalize the event
-- INSERT rule to the established Admin-only boundary.
begin;

do $$
declare
  policy_row record;
  all_policy_names text;
  restrictive_policy_names text;
  unexpected_insert_policies text;
  recognized_insert_count integer;
  admin_helper_oid oid;
  admin_helper_body text;
  staff_helper_oid oid;
  staff_helper_body text;
begin
  -- Check schema, columns, RLS, and the secure Admin helper before any policy
  -- changes. This migration follows 20261215000000_staff_permission_boundary.
  if to_regclass('public.application_events') is null
     or to_regclass('public.student_applications') is null
     or to_regclass('public.staff_members') is null
     or to_regprocedure('auth.uid()') is null
     or to_regprocedure('cms_private.is_admin()') is null
     or to_regprocedure('cms_private.is_staff()') is null then
    raise exception 'Application-event boundary prerequisites are missing; apply and verify the student-portal and staff-permission migrations first.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'application_events'
      and column_name in ('id', 'application_id', 'actor_id', 'event_type', 'detail', 'is_internal')
    group by table_schema, table_name
    having count(distinct column_name) = 6
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'student_applications'
      and column_name in ('id', 'student_id')
    group by table_schema, table_name
    having count(distinct column_name) = 2
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'staff_members'
      and column_name in ('user_id', 'role')
    group by table_schema, table_name
    having count(distinct column_name) = 2
  ) then
    raise exception 'Application-event boundary prerequisites have incompatible table columns.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class c
    where c.oid = 'public.application_events'::regclass
      and c.relrowsecurity
  ) then
    raise exception 'Row-level security is not enabled on public.application_events; refusing to change policies.';
  end if;

  if not has_table_privilege('authenticated', 'public.application_events', 'SELECT')
     or not has_table_privilege('authenticated', 'public.application_events', 'INSERT')
     or not has_table_privilege('authenticated', 'public.student_applications', 'SELECT')
     or not has_schema_privilege('authenticated', 'cms_private', 'USAGE')
     or not has_function_privilege('authenticated', 'cms_private.is_admin()', 'EXECUTE')
     or not has_function_privilege('authenticated', 'cms_private.is_staff()', 'EXECUTE') then
    raise exception 'Required authenticated privileges for application-event reads, staff/Admin helpers, or Admin inserts are missing.';
  end if;

  -- Validate catalog properties and the helper's normalized SQL body. The
  -- body check ignores whitespace and parentheses but requires the actual
  -- staff_members.user_id = auth.uid() AND role = 'admin' predicate.
  admin_helper_oid := to_regprocedure('cms_private.is_admin()');
  select p.prosrc
    into admin_helper_body
  from pg_catalog.pg_proc p
  where p.oid = admin_helper_oid
    and p.pronargs = 0
    and p.prorettype = 'boolean'::regtype
    and p.provolatile = 's'
    and p.prosecdef
    and coalesce(p.proconfig, array[]::text[]) @> array['search_path=""']::text[];

  if admin_helper_body is null
     or regexp_replace(lower(admin_helper_body), '[[:space:]()]', '', 'g')
        <> 'selectexistsselect1frompublic.staff_memberswhereuser_id=selectauth.uidandrole=''admin'';' then
    raise exception 'cms_private.is_admin() is not the expected stable, search_path-empty SECURITY DEFINER helper for staff_members.user_id = auth.uid() and role = admin.';
  end if;

  staff_helper_oid := to_regprocedure('cms_private.is_staff()');
  select p.prosrc
    into staff_helper_body
  from pg_catalog.pg_proc p
  where p.oid = staff_helper_oid
    and p.pronargs = 0
    and p.prorettype = 'boolean'::regtype
    and p.provolatile = 's'
    and p.prosecdef
    and coalesce(p.proconfig, array[]::text[]) @> array['search_path=""']::text[];

  if staff_helper_body is null
     or regexp_replace(lower(staff_helper_body), '[[:space:]()]', '', 'g')
        <> 'selectexistsselect1frompublic.staff_memberswhereuser_id=selectauth.uid;' then
    raise exception 'cms_private.is_staff() is not the expected stable, search_path-empty SECURITY DEFINER helper for staff_members.user_id = auth.uid().';
  end if;

  -- The base migration's known policy is Staff can add application events,
  -- with is_staff() AND actor_id = auth.uid(). The staff-boundary migration
  -- replaces it with Admins can add application events using is_admin().
  -- Recognize both by their complete command, roles, permissiveness, and
  -- normalized WITH CHECK expression; policy names alone are not trusted.
  -- pg_policies.with_check is rendered by pg_get_expr and may retain or omit
  -- scalar-SELECT wrappers and generated output aliases. Accept only those
  -- known equivalent renderings; anything else fails with its actual text.
  select count(*)
    into recognized_insert_count
  from pg_catalog.pg_policies p
  where p.schemaname = 'public'
    and p.tablename = 'application_events'
    and p.cmd = 'INSERT'
    and p.permissive = 'PERMISSIVE'
    and p.roles = array['authenticated']::name[]
    and p.qual is null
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

  select string_agg(
           format('%I [roles=%s, using=%s, with_check=%s]', p.policyname, p.roles, coalesce(p.qual, '<none>'), coalesce(p.with_check, '<none>')),
           '; ' order by p.policyname
         )
    into unexpected_insert_policies
  from pg_catalog.pg_policies p
  where p.schemaname = 'public'
    and p.tablename = 'application_events'
    and p.cmd = 'INSERT'
    and p.permissive = 'PERMISSIVE'
    and not (
      p.roles = array['authenticated']::name[]
      and p.qual is null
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
    raise exception 'Cannot safely recognize all permissive application_events INSERT policies. Recognized=%; unexpected policy definitions: %',
      recognized_insert_count, coalesce(unexpected_insert_policies, '<none>');
  end if;

  -- FOR ALL policies also apply to SELECT and may carry unrelated write rules.
  -- Fail closed instead of deleting or silently preserving one.
  select string_agg(p.policyname, ', ' order by p.policyname)
    into all_policy_names
  from pg_catalog.pg_policies p
  where p.schemaname = 'public'
    and p.tablename = 'application_events'
    and p.cmd = 'ALL';

  if all_policy_names is not null then
    raise exception 'FOR ALL application_events policies found (%); review/split them before applying this migration so non-SELECT protections are preserved.', all_policy_names;
  end if;

  -- Preserve restrictive policies rather than weakening them. Their presence
  -- requires manual review because they could change the required read behavior.
  select string_agg(p.policyname, ', ' order by p.policyname)
    into restrictive_policy_names
  from pg_catalog.pg_policies p
  where p.schemaname = 'public'
    and p.tablename = 'application_events'
    and p.cmd in ('SELECT', 'INSERT')
    and p.permissive = 'RESTRICTIVE';

  if restrictive_policy_names is not null then
    raise exception 'Restrictive application_events SELECT or INSERT policies found (%); review them before changing the event boundary.', restrictive_policy_names;
  end if;

  -- Remove every permissive SELECT policy, including unexpected names. The
  -- NOTICE records each replaced policy; INSERT/UPDATE/DELETE policies remain.
  for policy_row in
    select p.policyname
    from pg_catalog.pg_policies p
    where p.schemaname = 'public'
      and p.tablename = 'application_events'
      and p.cmd = 'SELECT'
      and p.permissive = 'PERMISSIVE'
    order by p.policyname
  loop
    raise notice 'Replacing permissive application_events SELECT policy: %', policy_row.policyname;
    execute format('drop policy %I on public.application_events', policy_row.policyname);
  end loop;
end;
$$;

-- Replace only the recognized legacy staff-only or boundary Admin-only
-- permissive INSERT policies. The result tightens the legacy policy to the
-- already established Admin-only behavior; it never grants editors access.
do $$
declare
  policy_row record;
begin
  for policy_row in
    select p.policyname
    from pg_catalog.pg_policies p
    where p.schemaname = 'public'
      and p.tablename = 'application_events'
      and p.cmd = 'INSERT'
      and p.permissive = 'PERMISSIVE'
      and p.roles = array['authenticated']::name[]
      and p.qual is null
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
    order by p.policyname
  loop
    execute format('drop policy %I on public.application_events', policy_row.policyname);
  end loop;
end;
$$;

create policy "Admins can add application events"
  on public.application_events
  for insert
  to authenticated
  with check ((select cms_private.is_admin()) and actor_id = (select auth.uid()));

do $$
declare
  admin_insert_policy_count integer;
begin
  select count(*)
    into admin_insert_policy_count
  from pg_catalog.pg_policies p
  where p.schemaname = 'public'
    and p.tablename = 'application_events'
    and p.cmd = 'INSERT'
    and p.permissive = 'PERMISSIVE'
    and p.roles = array['authenticated']::name[]
    and p.policyname = 'Admins can add application events'
    and p.qual is null
    and regexp_replace(
      regexp_replace(lower(coalesce(p.with_check, '')), '[[:space:]()]', '', 'g'),
      'as(is_admin|uid)', '', 'g'
    ) in (
      'selectcms_private.is_adminandactor_id=selectauth.uid',
      'selectcms_private.is_adminandactor_id=auth.uid',
      'cms_private.is_adminandactor_id=selectauth.uid',
      'cms_private.is_adminandactor_id=auth.uid'
    );

  if admin_insert_policy_count <> 1 or (
    select count(*)
    from pg_catalog.pg_policies p
    where p.schemaname = 'public'
      and p.tablename = 'application_events'
      and p.cmd = 'INSERT'
      and p.permissive = 'PERMISSIVE'
  ) <> 1 then
    raise exception 'Postcondition failed: expected exactly one permissive authenticated Admin-only application_events INSERT policy; found % matching Admin policy definitions.', admin_insert_policy_count;
  end if;
end;
$$;

create policy "Students see public application events and admins see all"
  on public.application_events
  for select
  to authenticated
  using (
    (select cms_private.is_admin())
    or (
      not (select cms_private.is_staff())
      and
      not is_internal
      and exists (
        select 1
        from public.student_applications a
        where a.id = application_id
          and a.student_id = (select auth.uid())
      )
    )
  );

commit;
