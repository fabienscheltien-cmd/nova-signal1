alter table public.contacts add column if not exists last_contacted_at timestamptz;
alter table public.contacts add column if not exists memory jsonb not null default '{}'::jsonb;

create table public.contact_interactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  kind text not null default 'note',
  occurred_at timestamptz not null default now(),
  audio_path text,
  raw_transcript text,
  summary text not null default '',
  insights jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index contact_interactions_contact_idx on public.contact_interactions (contact_id, occurred_at desc);
create index contact_interactions_owner_idx on public.contact_interactions (owner_id);
alter table public.contact_interactions enable row level security;
grant select, insert, update, delete on public.contact_interactions to authenticated;
create policy "own interactions" on public.contact_interactions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));