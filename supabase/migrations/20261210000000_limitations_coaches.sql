-- Limitations (Progress > Body) and the coach list.
-- Mirrors the local tables in src/db/schema.ts. Both are single rows with no children, so
-- the app saves them with a plain upsert by id (no database function needed).
--
-- How to apply: Supabase dashboard > SQL Editor > New query > paste this file > Run.
-- Run it BEFORE using the new app build, which expects these tables.

create table public.limitations (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  area text not null,
  -- JSON array text of muscle groups to spare.
  muscle_groups text,
  avoid text,
  note text,
  since date not null,
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.coaches (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- One coach per name, ignoring case, removed ones included (as on the phone).
create unique index coaches_name_unique on public.coaches (user_id, lower(name));

-- Server clock owns updated_at, as everywhere else.
create trigger limitations_updated_at before insert or update on public.limitations
  for each row execute function public.set_updated_at();
create trigger coaches_updated_at before insert or update on public.coaches
  for each row execute function public.set_updated_at();

alter table public.limitations enable row level security;
alter table public.coaches enable row level security;

create policy "limitations own" on public.limitations
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "coaches own" on public.coaches
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
