-- Phase 1 staff boundary: retain editor access to public CMS content while
-- restricting student data, enquiries, and staff administration to admins.

-- This repository applies migrations as complete SQL scripts in Supabase
-- Studio. Keep the script rerunnable: policy changes below use DROP/CREATE,
-- functions use CREATE OR REPLACE, and the trigger block validates a same-name
-- trigger before creating it. Do not remove the existing CMS policies.

-- Fail before any DDL if this is not the expected Phase 1 schema. This makes
-- partial/wrong-order installations visible instead of silently applying only
-- part of the permission boundary.
do $$
declare
  missing_objects text[] := array[]::text[];
begin
  if to_regclass('public.staff_members') is null then missing_objects := array_append(missing_objects, 'public.staff_members'); end if;
  if to_regclass('public.enquiries') is null then missing_objects := array_append(missing_objects, 'public.enquiries'); end if;
  if to_regclass('public.profiles') is null then missing_objects := array_append(missing_objects, 'public.profiles'); end if;
  if to_regclass('public.student_applications') is null then missing_objects := array_append(missing_objects, 'public.student_applications'); end if;
  if to_regclass('public.application_documents') is null then missing_objects := array_append(missing_objects, 'public.application_documents'); end if;
  if to_regclass('public.application_events') is null then missing_objects := array_append(missing_objects, 'public.application_events'); end if;
  if to_regclass('storage.objects') is null then missing_objects := array_append(missing_objects, 'storage.objects'); end if;
  if to_regprocedure('cms_private.is_staff()') is null then missing_objects := array_append(missing_objects, 'cms_private.is_staff()'); end if;
  if to_regprocedure('auth.uid()') is null then missing_objects := array_append(missing_objects, 'auth.uid()'); end if;
  if to_regprocedure('storage.foldername(text)') is null then missing_objects := array_append(missing_objects, 'storage.foldername(text)'); end if;

  if cardinality(missing_objects) > 0 then
    raise exception 'Staff permission migration prerequisites missing: %. Apply and verify the three base migrations and Supabase Auth/Storage setup first.', array_to_string(missing_objects, ', ');
  end if;

  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff_members' and column_name = 'user_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff_members' and column_name = 'role') then
    raise exception 'Staff permission migration requires public.staff_members(user_id, role).';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'enquiries' and column_name = 'status')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'user_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'student_applications' and column_name = 'student_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'student_applications' and column_name = 'id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'application_documents' and column_name = 'application_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'application_documents' and column_name = 'uploaded_by')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'application_events' and column_name = 'application_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'application_events' and column_name = 'is_internal')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'application_events' and column_name = 'actor_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'objects' and column_name = 'name')
     or not exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'objects' and column_name = 'bucket_id') then
    raise exception 'Staff permission migration prerequisites have incompatible table columns; inspect the Phase 1 schema before continuing.';
  end if;

  -- If a prior/partial run left the named trigger, only accept it when it is
  -- already attached to the expected function. Never replace an unknown one.
  if exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.staff_members'::regclass
      and t.tgname = 'protect_last_staff_admin'
      and not t.tgisinternal
      and (
        t.tgfoid <> coalesce(to_regprocedure('cms_private.protect_last_admin()')::oid, 0::oid)
        or t.tgtype <> 27
        or t.tgenabled not in ('O', 'A')
      )
  ) then
    raise exception 'A different trigger named protect_last_staff_admin already exists on public.staff_members; inspect it before continuing.';
  end if;
end;
$$;

-- Refuse to proceed if this database has not yet been bootstrapped with an
-- administrator. This avoids locking an installation out of its admin tools.
do $$
begin
  if exists (select 1 from public.staff_members)
     and not exists (select 1 from public.staff_members where role = 'admin') then
    raise exception 'Create at least one administrator in public.staff_members before applying the staff permission boundary migration.';
  end if;
end;
$$;

-- Keep application-facing roles from bypassing row-level boundaries through
-- bulk table truncation, trigger changes, or foreign-key definition changes.
-- These are separate from normal DML privileges and are not needed by the
-- student, staff, CMS, or Storage workflows.
revoke truncate, trigger, references on table
  public.staff_members,
  public.profiles,
  public.student_applications,
  public.application_documents,
  public.application_events,
  public.enquiries
from anon, authenticated;

create or replace function cms_private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_members
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function cms_private.is_admin() from public, anon;
grant execute on function cms_private.is_admin() to authenticated;

-- Admins can maintain the staff allowlist. A signed-in admin cannot remove or
-- demote their own row, so the application cannot remove its last active admin.
grant select, insert, delete on public.staff_members to authenticated;
grant update (role) on public.staff_members to authenticated;

create or replace function cms_private.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_count bigint;
begin
  -- Serialize changes to admin membership so concurrent requests cannot remove
  -- or demote the last administrator at the same time.
  perform pg_catalog.pg_advisory_xact_lock(92014, 1);

  if tg_op = 'DELETE' then
    if old.role = 'admin' then
      select count(*) into admin_count from public.staff_members where role = 'admin';
      if admin_count <= 1 then
        raise exception using errcode = '23514', message = 'At least one administrator must remain.';
      end if;
    end if;
    return old;
  end if;

  if old.role = 'admin' and new.role <> 'admin' then
    select count(*) into admin_count from public.staff_members where role = 'admin';
    if admin_count <= 1 then
      raise exception using errcode = '23514', message = 'At least one administrator must remain.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function cms_private.protect_last_admin() from public, anon, authenticated;
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.staff_members'::regclass
      and t.tgname = 'protect_last_staff_admin'
      and not t.tgisinternal
  ) then
    execute 'create trigger protect_last_staff_admin before update or delete on public.staff_members for each row execute function cms_private.protect_last_admin()';
  end if;
end;
$$;

drop policy if exists "Admins can read all staff members" on public.staff_members;
create policy "Admins can read all staff members"
  on public.staff_members for select to authenticated
  using ((select cms_private.is_admin()));
drop policy if exists "Admins can add staff members" on public.staff_members;
create policy "Admins can add staff members"
  on public.staff_members for insert to authenticated
  with check ((select cms_private.is_admin()));
drop policy if exists "Admins can change other staff roles" on public.staff_members;
create policy "Admins can change other staff roles"
  on public.staff_members for update to authenticated
  using ((select cms_private.is_admin()) and user_id <> (select auth.uid()))
  with check ((select cms_private.is_admin()));
drop policy if exists "Admins can remove other staff members" on public.staff_members;
create policy "Admins can remove other staff members"
  on public.staff_members for delete to authenticated
  using ((select cms_private.is_admin()) and user_id <> (select auth.uid()));

-- Keep the existing editor CMS policies, but do not let an editor read or
-- update enquiries, which contain visitor contact information.
drop policy if exists "Staff can read enquiries" on public.enquiries;
drop policy if exists "Staff can update enquiry status" on public.enquiries;
drop policy if exists "Admins can read enquiries" on public.enquiries;
create policy "Admins can read enquiries"
  on public.enquiries for select to authenticated
  using ((select cms_private.is_admin()));
drop policy if exists "Admins can update enquiry status" on public.enquiries;
create policy "Admins can update enquiry status"
  on public.enquiries for update to authenticated
  using ((select cms_private.is_admin()))
  with check ((select cms_private.is_admin()));
revoke update on public.enquiries from authenticated;
grant update (status) on public.enquiries to authenticated;

drop policy if exists "Students and staff can read profiles" on public.profiles;
drop policy if exists "Students and admins can read profiles" on public.profiles;
create policy "Students and admins can read profiles"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select cms_private.is_admin()));

drop policy if exists "Students and staff can read applications" on public.student_applications;
drop policy if exists "Students and admins can read applications" on public.student_applications;
create policy "Students and admins can read applications"
  on public.student_applications for select to authenticated
  using (student_id = (select auth.uid()) or (select cms_private.is_admin()));

drop policy if exists "Staff can update application status" on public.student_applications;
drop policy if exists "Admins can update application status" on public.student_applications;
create policy "Admins can update application status"
  on public.student_applications for update to authenticated
  using ((select cms_private.is_admin()))
  with check ((select cms_private.is_admin()));

drop policy if exists "Students and staff can read application documents" on public.application_documents;
drop policy if exists "Students and admins can read application documents" on public.application_documents;
create policy "Students and admins can read application documents"
  on public.application_documents for select to authenticated
  using (
    (select cms_private.is_admin())
    or exists (
      select 1 from public.student_applications a
      where a.id = application_documents.application_id
        and a.student_id = (select auth.uid())
    )
  );

drop policy if exists "Staff can review application documents" on public.application_documents;
drop policy if exists "Admins can review application documents" on public.application_documents;
create policy "Admins can review application documents"
  on public.application_documents for update to authenticated
  using ((select cms_private.is_admin()))
  with check ((select cms_private.is_admin()));

drop policy if exists "Students see public application events and staff see all" on public.application_events;
drop policy if exists "Students see public application events and admins see all" on public.application_events;
create policy "Students see public application events and admins see all"
  on public.application_events for select to authenticated
  using (
    (select cms_private.is_admin())
    or (
      not is_internal
      and exists (
        select 1 from public.student_applications a
        where a.id = application_id and a.student_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Staff can add application events" on public.application_events;
drop policy if exists "Admins can add application events" on public.application_events;
create policy "Admins can add application events"
  on public.application_events for insert to authenticated
  with check ((select cms_private.is_admin()) and actor_id = (select auth.uid()));

drop policy if exists "Students and staff can read application documents" on storage.objects;
drop policy if exists "Students and admins can read application documents" on storage.objects;
create policy "Students and admins can read application documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'student-documents'
    and (
      (
        (storage.foldername(name))[1] = (select auth.uid()::text)
        and exists (
          select 1 from public.student_applications a
          where a.id::text = (storage.foldername(name))[2]
            and a.student_id = (select auth.uid())
        )
      )
      or (
        (select cms_private.is_admin())
        and exists (
          select 1 from public.student_applications a
          where a.id::text = (storage.foldername(name))[2]
        )
      )
    )
  );
