-- Focused RLS regression for the student-documents Storage INSERT policy.
-- Run only on a disposable Supabase database after the base, staff-boundary,
-- and storage-upload-ownership migrations. This inserts Storage metadata rows
-- directly to exercise storage.objects RLS; it does not create file bytes.
-- All fixtures and metadata rows are rolled back at the end.
begin;

do $$
begin
  if to_regclass('auth.users') is null
     or to_regclass('public.staff_members') is null
     or to_regclass('public.profiles') is null
     or to_regclass('public.student_applications') is null
     or to_regclass('storage.objects') is null
     or to_regclass('storage.buckets') is null
     or to_regprocedure('auth.uid()') is null
     or to_regprocedure('storage.foldername(text)') is null then
    raise exception 'Storage upload test prerequisites are missing; apply and verify the required migrations first.';
  end if;

  if not exists (
    select 1
    from storage.buckets
    where id = 'student-documents'
      and public = false
  ) then
    raise exception 'The private student-documents bucket is missing or public.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class c
    where c.oid = 'storage.objects'::regclass
      and c.relrowsecurity
  ) then
    raise exception 'Row-level security is not enabled on storage.objects.';
  end if;

  if not has_table_privilege('authenticated', 'storage.objects', 'INSERT') then
    raise exception 'authenticated lacks INSERT privilege on storage.objects; the test cannot distinguish grants from policy denial.';
  end if;
end;
$$;

-- Reuse the established disposable-test fixture IDs. Any collision aborts this
-- transaction; no existing account or row is updated or deleted.
insert into auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'storage-policy-admin@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'storage-policy-editor@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'storage-policy-student-a@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'storage-policy-student-b@example.test', '', '{}'::jsonb, '{}'::jsonb);

insert into public.staff_members (user_id, role) values
  ('10000000-0000-4000-8000-000000000001', 'admin'),
  ('10000000-0000-4000-8000-000000000002', 'editor');

insert into public.student_applications (id, student_id, destination, study_level, field_of_study, intake)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Germany', 'Undergraduate', 'Engineering', 'Fall 2027'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'Turkey', 'Graduate', 'Education', 'Spring 2028');

set local role authenticated;

do $$
declare
  changed_rows integer;
  access_denied boolean;
begin
  -- Student A can upload inside A's own application folder.
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
  insert into storage.objects (bucket_id, name)
  values (
    'student-documents',
    '10000000-0000-4000-8000-000000000003/20000000-0000-4000-8000-000000000001/storage-policy-a-own.pdf'
  );
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then raise exception 'Student A own-application upload was not allowed'; end if;

  -- Student B can upload inside B's own application folder.
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
  insert into storage.objects (bucket_id, name)
  values (
    'student-documents',
    '10000000-0000-4000-8000-000000000005/20000000-0000-4000-8000-000000000002/storage-policy-b-own.pdf'
  );
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then raise exception 'Student B own-application upload was not allowed'; end if;

  -- Matching the first folder alone must not allow access to another student's
  -- application ID in the second folder.
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
  access_denied := false;
  begin
    insert into storage.objects (bucket_id, name)
    values (
      'student-documents',
      '10000000-0000-4000-8000-000000000003/20000000-0000-4000-8000-000000000002/storage-policy-a-foreign-app.pdf'
    );
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Student A uploaded into Student B application folder'; end if;

  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
  access_denied := false;
  begin
    insert into storage.objects (bucket_id, name)
    values (
      'student-documents',
      '10000000-0000-4000-8000-000000000005/20000000-0000-4000-8000-000000000001/storage-policy-b-foreign-app.pdf'
    );
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Student B uploaded into Student A application folder'; end if;

  -- Neither editor nor admin receives upload access through this student policy.
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
  access_denied := false;
  begin
    insert into storage.objects (bucket_id, name)
    values (
      'student-documents',
      '10000000-0000-4000-8000-000000000002/20000000-0000-4000-8000-000000000001/storage-policy-editor.pdf'
    );
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Editor uploaded a student document'; end if;

  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
  access_denied := false;
  begin
    insert into storage.objects (bucket_id, name)
    values (
      'student-documents',
      '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001/storage-policy-admin.pdf'
    );
  exception when insufficient_privilege then
    access_denied := true;
  end;
  if not access_denied then raise exception 'Admin uploaded through the student Storage policy'; end if;
end;
$$;

rollback;
