create table public.site_translations (
  locale text primary key check (locale in ('en', 'fa', 'ps')),
  dictionary jsonb not null,
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.services (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  sort_order integer not null default 0,
  translations jsonb not null default '{}'::jsonb,
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.destinations (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  country_code char(2) not null,
  sort_order integer not null default 0,
  translations jsonb not null default '{}'::jsonb,
  is_published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.contact_details (
  id smallint primary key default 1 check (id = 1),
  phone text,
  email text,
  whatsapp text,
  address jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  message text not null check (char_length(message) between 10 and 5000),
  locale text not null default 'en' check (locale in ('en', 'fa', 'ps')),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create index services_published_order_idx on public.services (sort_order) where is_published;
create index destinations_published_order_idx on public.destinations (sort_order) where is_published;
create index enquiries_created_at_idx on public.enquiries (created_at desc);

alter table public.site_translations enable row level security;
alter table public.services enable row level security;
alter table public.destinations enable row level security;
alter table public.contact_details enable row level security;
alter table public.enquiries enable row level security;

grant select on public.site_translations, public.services, public.destinations, public.contact_details to anon, authenticated;
grant insert on public.enquiries to anon, authenticated;

create policy "Published translations are public"
  on public.site_translations for select to anon, authenticated
  using (is_published);

create policy "Published services are public"
  on public.services for select to anon, authenticated
  using (is_published);

create policy "Published destinations are public"
  on public.destinations for select to anon, authenticated
  using (is_published);

create policy "Published contact details are public"
  on public.contact_details for select to anon, authenticated
  using (is_published);

create policy "Visitors can submit enquiries"
  on public.enquiries for insert to anon, authenticated
  with check (
    char_length(trim(name)) between 2 and 120
    and char_length(trim(email)) between 5 and 254
    and position('@' in email) > 1
    and char_length(trim(message)) between 10 and 5000
  );
