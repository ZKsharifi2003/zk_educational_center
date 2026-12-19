-- Run against a disposable Supabase database after all migrations.
-- All fixtures and test writes are rolled back at the end.
begin;

insert into auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'phase1-admin@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'phase1-editor@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'phase1-student@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'phase1-target@example.test', '', '{}'::jsonb, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'phase1-other-student@example.test', '', '{}'::jsonb, '{}'::jsonb);

insert into public.staff_members (user_id, role) values
  ('10000000-0000-4000-8000-000000000001', 'admin'),
  ('10000000-0000-4000-8000-000000000002', 'editor'),
  ('10000000-0000-4000-8000-000000000004', 'editor');

insert into public.student_applications (id, student_id, destination, study_level, field_of_study, intake)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Germany', 'Undergraduate', 'Engineering', 'Fall 2027'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'Turkey', 'Graduate', 'Education', 'Spring 2028');

insert into public.application_documents
  (id, application_id, uploaded_by, storage_path, original_name, mime_type, size_bytes, document_type)
values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003/20000000-0000-4000-8000-000000000001/test.pdf', 'test.pdf', 'application/pdf', 100, 'transcript'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005/20000000-0000-4000-8000-000000000002/test.pdf', 'other.pdf', 'application/pdf', 100, 'transcript'),
  -- Simulate legacy/privileged-created metadata attributed to the editor.
  -- The row is fixture data only and is rolled back with this transaction.
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002/20000000-0000-4000-8000-000000000001/editor-attributed.pdf', 'editor-attributed.pdf', 'application/pdf', 100, 'other');

insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'staff_note', 'private test note', true);

insert into public.enquiries (id, name, email, message, locale)
values ('40000000-0000-4000-8000-000000000001', 'Test Visitor', 'phase1-visitor@example.test', 'A test enquiry message.', 'en');

set local role authenticated;

-- Editor: CMS access remains; student information and staff management are denied.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
declare
  changed_rows integer;
begin
  if not cms_private.is_staff() or cms_private.is_admin() then raise exception 'Editor role resolution failed'; end if;
  if exists (select 1 from public.profiles where user_id = '10000000-0000-4000-8000-000000000003') then raise exception 'Editor can read student profiles'; end if;
  if exists (select 1 from public.student_applications) then raise exception 'Editor can read applications'; end if;
  if exists (select 1 from public.application_documents) then raise exception 'Editor can read document metadata'; end if;
  if exists (select 1 from public.application_documents where id = '30000000-0000-4000-8000-000000000003' and uploaded_by = auth.uid()) then raise exception 'Editor can read metadata for a document attributed to them'; end if;
  if exists (select 1 from public.application_events) then raise exception 'Editor can read application events'; end if;
  if exists (select 1 from public.enquiries) then raise exception 'Editor can read enquiries'; end if;
  update public.student_applications
  set status = 'accepted'
  where id = '20000000-0000-4000-8000-000000000001'
    and status = 'submitted';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 0 then raise exception 'Editor can update application status'; end if;
  update public.enquiries
  set status = 'closed'
  where id = '40000000-0000-4000-8000-000000000001'
    and status = 'new';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 0 then raise exception 'Editor can update enquiries'; end if;

  insert into public.services (slug, sort_order, translations, is_published)
  values ('phase1-permission-test', 999, '{}'::jsonb, false);
  update public.services set is_published = true where slug = 'phase1-permission-test';
  insert into public.destinations (slug, country_code, sort_order, translations, is_published)
  values ('phase1-permission-test', 'ZZ', 999, '{}'::jsonb, false);
  update public.destinations set is_published = true where slug = 'phase1-permission-test';
  insert into public.site_translations (locale, dictionary, is_published)
  values ('fa', '{"phase1PermissionTest":true}'::jsonb, false);
  update public.site_translations set is_published = true where locale = 'fa';
  insert into public.contact_details (id, phone, email, whatsapp, address, is_published)
  values (1, '+000000000', 'phase1@example.test', null, '{}'::jsonb, false);
  update public.contact_details set is_published = true where id = 1;

  if (select count(*) from public.services where slug = 'phase1-permission-test' and is_published) <> 1 then raise exception 'Editor cannot manage service CMS content'; end if;
  if (select count(*) from public.destinations where slug = 'phase1-permission-test' and is_published) <> 1 then raise exception 'Editor cannot manage destination CMS content'; end if;
  if (select count(*) from public.site_translations where locale = 'fa' and is_published) <> 1 then raise exception 'Editor cannot manage translation CMS content'; end if;
  if (select count(*) from public.contact_details where id = 1 and is_published) <> 1 then raise exception 'Editor cannot manage contact CMS content'; end if;

  update public.staff_members set role = 'admin' where user_id = auth.uid();
  get diagnostics changed_rows = row_count;
  if changed_rows <> 0 then raise exception 'Editor promoted themself to admin'; end if;
  update public.staff_members set role = 'admin' where user_id = '10000000-0000-4000-8000-000000000004';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 0 then raise exception 'Editor changed another staff role'; end if;

  begin
    insert into public.staff_members (user_id, role)
    values ('10000000-0000-4000-8000-000000000005', 'admin');
    raise exception 'Editor unexpectedly added a staff member';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.application_documents
      (application_id, uploaded_by, storage_path, original_name, mime_type, size_bytes, document_type)
    values
      ('20000000-0000-4000-8000-000000000001', auth.uid(), auth.uid()::text || '/20000000-0000-4000-8000-000000000001/editor-upload.pdf', 'editor-upload.pdf', 'application/pdf', 100, 'other');
    raise exception 'Editor unexpectedly uploaded document metadata to a student application';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

-- Admin: can view and update protected records, and manage other staff roles.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
declare
  changed_rows integer;
begin
  if not cms_private.is_admin() then raise exception 'Admin role resolution failed'; end if;
  if (select count(*) from public.profiles where user_id = '10000000-0000-4000-8000-000000000003') <> 1 then raise exception 'Admin cannot read student profile'; end if;
  if (select count(*) from public.student_applications) <> 2 then raise exception 'Admin cannot read applications'; end if;
  if (select count(*) from public.application_documents) <> 3 then raise exception 'Admin cannot read document metadata'; end if;
  if not exists (select 1 from public.application_documents where id = '30000000-0000-4000-8000-000000000003') then raise exception 'Admin cannot read editor-attributed document metadata'; end if;
  if (select count(*) from public.application_events) <> 3 then raise exception 'Admin cannot read all application events'; end if;
  if (select count(*) from public.enquiries) <> 1 then raise exception 'Admin cannot read enquiries'; end if;

  update public.staff_members set role = 'admin' where user_id = '10000000-0000-4000-8000-000000000004';
  if not exists (select 1 from public.staff_members where user_id = '10000000-0000-4000-8000-000000000004' and role = 'admin') then raise exception 'Admin cannot manage another staff role'; end if;

  update public.student_applications set status = 'under_review' where id = '20000000-0000-4000-8000-000000000001';
  update public.student_applications set status = 'submitted' where id = '20000000-0000-4000-8000-000000000001';
  delete from public.staff_members where user_id = '10000000-0000-4000-8000-000000000004';
  if exists (select 1 from public.staff_members where user_id = '10000000-0000-4000-8000-000000000004') then raise exception 'Admin could not remove another staff member while another admin remains'; end if;
  begin
    update public.staff_members set role = 'editor' where user_id = auth.uid();
    get diagnostics changed_rows = row_count;
  exception when insufficient_privilege then
    changed_rows := 0;
  end;
  if changed_rows <> 0 then raise exception 'Admin can demote its own account'; end if;
  if not exists (select 1 from public.staff_members where user_id = auth.uid() and role = 'admin') then
    raise exception 'Admin self-demotion changed or removed its admin role';
  end if;

  begin
    delete from public.staff_members where user_id = auth.uid();
    get diagnostics changed_rows = row_count;
  exception when insufficient_privilege then
    changed_rows := 0;
  end;
  if changed_rows <> 0 then raise exception 'Admin can remove its own account'; end if;
  if not exists (select 1 from public.staff_members where user_id = auth.uid() and role = 'admin') then
    raise exception 'Admin self-deletion removed its admin role';
  end if;
end;
$$;

-- Exercise the database trigger as the original database-owner role, bypassing RLS.
-- Temporarily change the two pre-existing admins to editors so the fixture admin
-- is the sole admin for this assertion. Restore both before continuing; the final
-- ROLLBACK restores their original rows and roles regardless.
reset role;
do $$
declare
  existing_admin_ids uuid[];
  changed_rows integer;
begin
  select array_agg(user_id order by user_id)
    into existing_admin_ids
  from public.staff_members
  where role = 'admin'
    and user_id <> '10000000-0000-4000-8000-000000000001';

  if coalesce(cardinality(existing_admin_ids), 0) <> 2 then
    raise exception 'Expected exactly two pre-existing administrators; no existing roles were changed.';
  end if;

  update public.staff_members
  set role = 'editor'
  where user_id = existing_admin_ids[1]
    and role = 'admin';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then
    raise exception 'Could not temporarily isolate the first existing administrator.';
  end if;

  update public.staff_members
  set role = 'editor'
  where user_id = existing_admin_ids[2]
    and role = 'admin';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then
    raise exception 'Could not temporarily isolate the second existing administrator.';
  end if;

  if (select count(*) from public.staff_members where role = 'admin') <> 1 then
    raise exception 'Fixture administrator is not the only administrator for the trigger test.';
  end if;

  begin
    update public.staff_members
    set role = 'editor'
    where user_id = '10000000-0000-4000-8000-000000000001';
    raise exception 'Last-admin demotion unexpectedly succeeded';
  exception when check_violation then
    null;
  end;
  if not exists (
    select 1 from public.staff_members
    where user_id = '10000000-0000-4000-8000-000000000001'
      and role = 'admin'
  ) then
    raise exception 'Last-admin demotion changed the row';
  end if;

  begin
    delete from public.staff_members
    where user_id = '10000000-0000-4000-8000-000000000001';
    raise exception 'Last-admin deletion unexpectedly succeeded';
  exception when check_violation then
    null;
  end;
  if not exists (
    select 1 from public.staff_members
    where user_id = '10000000-0000-4000-8000-000000000001'
      and role = 'admin'
  ) then
    raise exception 'Last-admin deletion removed the row';
  end if;

  update public.staff_members
  set role = 'admin'
  where user_id = existing_admin_ids[1]
    and role = 'editor';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then
    raise exception 'Could not restore the first existing administrator.';
  end if;

  update public.staff_members
  set role = 'admin'
  where user_id = existing_admin_ids[2]
    and role = 'editor';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then
    raise exception 'Could not restore the second existing administrator.';
  end if;

  if (select count(*) from public.staff_members where role = 'admin') <> 3 then
    raise exception 'The two existing admins and fixture admin were not restored.';
  end if;
end;
$$;
set local role authenticated;

-- Student: sees and updates only their own permitted records.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $$
declare
  changed_rows integer;
begin
  if cms_private.is_admin() then raise exception 'Student unexpectedly has admin access'; end if;
  if (select count(*) from public.profiles where user_id = auth.uid()) <> 1 then raise exception 'Student cannot read own profile'; end if;
  if (select count(*) from public.profiles where user_id <> auth.uid()) <> 0 then raise exception 'Student can read another profile'; end if;
  if (select count(*) from public.student_applications where student_id = auth.uid()) <> 1 then raise exception 'Student cannot read own application'; end if;
  if (select count(*) from public.student_applications where student_id <> auth.uid()) <> 0 then raise exception 'Student can read another application'; end if;
  if (select count(*) from public.application_documents where application_id = '20000000-0000-4000-8000-000000000001') <> 2 then raise exception 'Student cannot read all own application document metadata'; end if;
  if not exists (select 1 from public.application_documents where id = '30000000-0000-4000-8000-000000000003' and uploaded_by = '10000000-0000-4000-8000-000000000002') then raise exception 'Student cannot read own document metadata when a different user uploaded it'; end if;
  if (select count(*) from public.application_documents where application_id <> '20000000-0000-4000-8000-000000000001') <> 0 then raise exception 'Student can read another document'; end if;
  if not exists (select 1 from public.application_events where application_id = '20000000-0000-4000-8000-000000000001' and not is_internal) then raise exception 'Student cannot read a public event for their own application'; end if;
  if (select count(*) from public.application_events where is_internal) <> 0 then raise exception 'Student can read an internal note'; end if;
  if exists (select 1 from public.application_events where application_id = '20000000-0000-4000-8000-000000000002') then raise exception 'Student can read events for another student application'; end if;
  if (select count(*) from public.enquiries) <> 0 then raise exception 'Student can read enquiries'; end if;

  insert into public.application_documents
    (application_id, uploaded_by, storage_path, original_name, mime_type, size_bytes, document_type)
  values
    ('20000000-0000-4000-8000-000000000001', auth.uid(), auth.uid()::text || '/20000000-0000-4000-8000-000000000001/extra.pdf', 'extra.pdf', 'application/pdf', 100, 'other');

  insert into public.student_applications (student_id, destination, study_level, field_of_study, intake)
  values (auth.uid(), 'Spain', 'Undergraduate', 'Science', 'Fall 2029');
  if not exists (select 1 from public.student_applications where student_id = auth.uid() and destination = 'Spain') then raise exception 'Student cannot submit their own application'; end if;

  begin
    insert into public.student_applications (student_id, destination, study_level, field_of_study, intake)
    values ('10000000-0000-4000-8000-000000000005', 'France', 'Undergraduate', 'Art', 'Fall 2028');
    raise exception 'Student unexpectedly submitted an application for another user';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.application_documents
      (application_id, uploaded_by, storage_path, original_name, mime_type, size_bytes, document_type)
    values ('20000000-0000-4000-8000-000000000002', auth.uid(), auth.uid()::text || '/20000000-0000-4000-8000-000000000002/forbidden.pdf', 'forbidden.pdf', 'application/pdf', 100, 'other');
    raise exception 'Student unexpectedly uploaded a document to another application';
  exception when insufficient_privilege then
    null;
  end;

  -- Test the forbidden transition while the application is still submitted.
  begin
    update public.student_applications
    set status = 'accepted'
    where id = '20000000-0000-4000-8000-000000000001';
    get diagnostics changed_rows = row_count;
  exception when insufficient_privilege then
    -- RLS WITH CHECK can reject this attempted status transition with 42501.
    changed_rows := 0;
  end;
  if changed_rows <> 0 then raise exception 'Student changed application to an unauthorized status'; end if;

  update public.student_applications
  set status = 'withdrawn'
  where id = '20000000-0000-4000-8000-000000000001'
    and status = 'submitted';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then raise exception 'Student cannot withdraw own submitted application'; end if;
  update public.profiles
  set first_name = 'Changed'
  where user_id = '10000000-0000-4000-8000-000000000005';
  get diagnostics changed_rows = row_count;
  if changed_rows <> 0 then raise exception 'Student updated another profile'; end if;

  begin
    insert into public.staff_members (user_id, role)
    values ('10000000-0000-4000-8000-000000000003', 'admin');
    raise exception 'Student unexpectedly added a staff member';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

rollback;
