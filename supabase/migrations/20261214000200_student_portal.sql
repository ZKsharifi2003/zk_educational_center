create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '' check (char_length(email) <= 254),
  first_name text not null default '' check (char_length(first_name) <= 100),
  last_name text not null default '' check (char_length(last_name) <= 100),
  phone text check (phone is null or char_length(phone) <= 40),
  country text not null default '' check (char_length(country) <= 100),
  education_level text not null default '' check (char_length(education_level) <= 120),
  updated_at timestamptz not null default now()
);

create table public.student_applications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (user_id) on delete cascade,
  destination text not null check (char_length(destination) between 2 and 120),
  study_level text not null check (char_length(study_level) between 2 and 120),
  field_of_study text not null check (char_length(field_of_study) between 2 and 160),
  intake text not null check (char_length(intake) between 2 and 80),
  student_message text not null default '' check (char_length(student_message) <= 3000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'needs_documents', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.student_applications (id) on delete cascade,
  uploaded_by uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  document_type text not null check (document_type in ('passport', 'transcript', 'certificate', 'language_test', 'other')),
  status text not null default 'received' check (status in ('received', 'approved', 'rejected')),
  review_note text not null default '' check (char_length(review_note) <= 2000),
  created_at timestamptz not null default now()
);

create table public.application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.student_applications (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  event_type text not null check (event_type in ('submitted', 'status_change', 'staff_note', 'document_review')),
  detail text not null default '' check (char_length(detail) <= 3000),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index student_applications_owner_created_idx on public.student_applications (student_id, created_at desc);
create index student_applications_status_created_idx on public.student_applications (status, created_at desc);
create index application_documents_application_idx on public.application_documents (application_id, created_at desc);
create index application_events_application_idx on public.application_events (application_id, created_at);

alter table public.profiles enable row level security;
alter table public.student_applications enable row level security;
alter table public.application_documents enable row level security;
alter table public.application_events enable row level security;

grant select on public.profiles to authenticated;
grant update (first_name, last_name, phone, country, education_level, updated_at) on public.profiles to authenticated;
grant select on public.student_applications to authenticated;
grant insert (student_id, destination, study_level, field_of_study, intake, student_message) on public.student_applications to authenticated;
grant update (status) on public.student_applications to authenticated;
grant select on public.application_documents to authenticated;
grant insert (application_id, uploaded_by, storage_path, original_name, mime_type, size_bytes, document_type) on public.application_documents to authenticated;
grant update (status, review_note) on public.application_documents to authenticated;
grant select, insert on public.application_events to authenticated;

revoke insert on public.enquiries from anon, authenticated;
grant insert (name, email, phone, message, locale) on public.enquiries to anon, authenticated;

create policy "Students and staff can read profiles"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select cms_private.is_staff()));
create policy "Students can update their own profile"
  on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Students and staff can read applications"
  on public.student_applications for select to authenticated
  using (student_id = (select auth.uid()) or (select cms_private.is_staff()));
create policy "Students can submit applications"
  on public.student_applications for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can withdraw submitted applications"
  on public.student_applications for update to authenticated
  using (student_id = (select auth.uid()) and status = 'submitted')
  with check (student_id = (select auth.uid()) and status = 'withdrawn');
create policy "Staff can update application status"
  on public.student_applications for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));

create policy "Students and staff can read application documents"
  on public.application_documents for select to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (select cms_private.is_staff())
    or exists (
      select 1 from public.student_applications a
      where a.id = application_id and a.student_id = (select auth.uid())
    )
  );
create policy "Students can add documents to their applications"
  on public.application_documents for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1 from public.student_applications a
      where a.id = application_id and a.student_id = (select auth.uid())
    )
    and storage_path like (select auth.uid()::text) || '/' || application_id::text || '/%'
  );
create policy "Staff can review application documents"
  on public.application_documents for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));

create policy "Students see public application events and staff see all"
  on public.application_events for select to authenticated
  using (
    (select cms_private.is_staff())
    or (
      not is_internal
      and exists (
        select 1 from public.student_applications a
        where a.id = application_id and a.student_id = (select auth.uid())
      )
    )
  );
create policy "Staff can add application events"
  on public.application_events for insert to authenticated
  with check ((select cms_private.is_staff()) and actor_id = (select auth.uid()));

create function cms_private.create_student_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, email, first_name, last_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (user_id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row execute function cms_private.create_student_profile();

create trigger on_auth_user_email_updated_sync_profile
  after update of email on auth.users
  for each row execute function cms_private.create_student_profile();

create function cms_private.log_application_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
  values (new.id, new.student_id, 'submitted', 'Application submitted', false);
  return new;
end;
$$;

create trigger on_application_created_log_submission
  after insert on public.student_applications
  for each row execute function cms_private.log_application_submission();

create function cms_private.log_application_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status then
    insert into public.application_events (application_id, actor_id, event_type, detail, is_internal)
    values (new.id, (select auth.uid()), 'status_change', 'Application status changed to ' || new.status, false);
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger on_application_status_changed_log_event
  before update on public.student_applications
  for each row execute function cms_private.log_application_status_change();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'student-documents',
  'student-documents',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Students upload documents to their own applications"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'student-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1 from public.student_applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.student_id = (select auth.uid())
    )
  );

create policy "Students and staff can read application documents"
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
        (select cms_private.is_staff())
        and exists (
          select 1 from public.student_applications a
          where a.id::text = (storage.foldername(name))[2]
        )
      )
    )
  );

create policy "Students can remove their own application documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'student-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
