create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile select" on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  name text not null,
  domain text,
  industry text,
  linkedin_url text,
  notes text,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.companies to authenticated;
grant all on public.companies to service_role;
alter table public.companies enable row level security;
create policy "own companies" on public.companies for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  company_id uuid references public.companies(id) on delete set null,
  full_name text not null,
  title text,
  email text,
  phone text,
  linkedin_url text,
  status text not null default 'lead',
  notes text,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.contacts to authenticated;
grant all on public.contacts to service_role;
alter table public.contacts enable row level security;
create policy "own contacts" on public.contacts for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  title text not null,
  amount numeric not null default 0,
  currency text not null default 'EUR',
  stage text not null default 'nouveau',
  close_date date,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.deals to authenticated;
grant all on public.deals to service_role;
alter table public.deals enable row level security;
create policy "own deals" on public.deals for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table public.news_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  source text not null default 'linkedin',
  author text,
  content text not null,
  url text,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.news_items to authenticated;
grant all on public.news_items to service_role;
alter table public.news_items enable row level security;
create policy "own news" on public.news_items for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table public.email_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  contact_id uuid references public.contacts(id) on delete set null,
  news_item_id uuid references public.news_items(id) on delete set null,
  to_email text,
  subject text not null default '',
  body text not null default '',
  tone text not null default 'commercial',
  status text not null default 'brouillon',
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.email_drafts to authenticated;
grant all on public.email_drafts to service_role;
alter table public.email_drafts enable row level security;
create policy "own drafts" on public.email_drafts for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());