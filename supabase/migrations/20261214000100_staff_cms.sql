create schema if not exists cms_private;

create table public.staff_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('editor', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.staff_members enable row level security;
grant select on public.staff_members to authenticated;

create policy "Staff can read their own access record"
  on public.staff_members for select to authenticated
  using ((select auth.uid()) = user_id);

create function cms_private.is_staff()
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
  );
$$;

revoke all on schema cms_private from public, anon, authenticated;
grant usage on schema cms_private to authenticated;
revoke all on function cms_private.is_staff() from public, anon;
grant execute on function cms_private.is_staff() to authenticated;

grant insert, update on public.site_translations, public.services, public.destinations, public.contact_details to authenticated;
grant select on public.site_translations, public.services, public.destinations, public.contact_details to authenticated;
grant select, update on public.enquiries to authenticated;

create policy "Staff can view all translations"
  on public.site_translations for select to authenticated
  using ((select cms_private.is_staff()));
create policy "Staff can view all services"
  on public.services for select to authenticated
  using ((select cms_private.is_staff()));
create policy "Staff can view all destinations"
  on public.destinations for select to authenticated
  using ((select cms_private.is_staff()));
create policy "Staff can view contact details"
  on public.contact_details for select to authenticated
  using ((select cms_private.is_staff()));

create policy "Staff can add translations"
  on public.site_translations for insert to authenticated
  with check ((select cms_private.is_staff()));
create policy "Staff can update translations"
  on public.site_translations for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));

create policy "Staff can add services"
  on public.services for insert to authenticated
  with check ((select cms_private.is_staff()));
create policy "Staff can update services"
  on public.services for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));

create policy "Staff can add destinations"
  on public.destinations for insert to authenticated
  with check ((select cms_private.is_staff()));
create policy "Staff can update destinations"
  on public.destinations for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));

create policy "Staff can add contact details"
  on public.contact_details for insert to authenticated
  with check ((select cms_private.is_staff()));
create policy "Staff can update contact details"
  on public.contact_details for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));

create policy "Staff can read enquiries"
  on public.enquiries for select to authenticated
  using ((select cms_private.is_staff()));
create policy "Staff can update enquiry status"
  on public.enquiries for update to authenticated
  using ((select cms_private.is_staff()))
  with check ((select cms_private.is_staff()));
