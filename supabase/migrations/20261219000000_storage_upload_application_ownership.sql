-- Restrict student-document uploads to folders for applications owned by the
-- authenticated student. This forward-only migration changes only the named
-- Storage INSERT policy; download and delete policies are left untouched.
begin;

do $$
begin
  if to_regclass('storage.objects') is null
     or to_regclass('public.student_applications') is null
     or to_regprocedure('auth.uid()') is null
     or to_regprocedure('storage.foldername(text)') is null then
    raise exception 'Storage upload policy prerequisites are missing; apply and verify the base student portal and Supabase Storage setup first.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'storage'
      and table_name = 'objects'
      and column_name in ('bucket_id', 'name')
    group by table_schema, table_name
    having count(distinct column_name) = 2
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'student_applications'
      and column_name in ('id', 'student_id')
    group by table_schema, table_name
    having count(distinct column_name) = 2
  ) then
    raise exception 'Storage upload policy prerequisites have incompatible table columns.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_class c
    where c.oid = 'storage.objects'::regclass
      and c.relrowsecurity
  ) then
    raise exception 'Row-level security is not enabled on storage.objects; refusing to replace the upload policy.';
  end if;
end;
$$;

drop policy if exists "Students upload documents to their own applications"
  on storage.objects;

create policy "Students upload documents to their own applications"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'student-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1
      from public.student_applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.student_id = (select auth.uid())
    )
  );

commit;
