-- Goals, milestones and the sessions a milestone is linked to.
-- Mirrors the local tables in src/db/schema.ts. A goal is synced as one unit: the goal,
-- all its milestones and their links go up together through push_goal, so a dropped
-- connection can never leave a goal with half its path.
--
-- How to apply: Supabase dashboard > SQL Editor > New query > paste this file > Run.
-- Run it BEFORE using the new app build, which expects these tables.

create table public.goals (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title text not null,
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.milestones (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  position integer not null default 0,
  title text not null,
  kind text not null check (kind in ('measurable', 'skill')),
  -- JSON text, measurable milestones only (see src/features/goals/criteria.ts).
  criteria text,
  completed_at timestamptz,
  completed_by text check (completed_by is null or completed_by in ('auto', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index milestones_goal_idx on public.milestones (goal_id);

create table public.milestone_sessions (
  milestone_id uuid not null references public.milestones (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  primary key (milestone_id, session_id)
);
create index milestone_sessions_session_idx on public.milestone_sessions (session_id);

-- Server clock owns updated_at, as everywhere else. Pushing a goal always updates its
-- row, so a change to a milestone or a link moves the goal's updated_at too, which is
-- what the phone's pull looks at.
create trigger goals_updated_at before insert or update on public.goals
  for each row execute function public.set_updated_at();
create trigger milestones_updated_at before insert or update on public.milestones
  for each row execute function public.set_updated_at();

alter table public.goals enable row level security;
alter table public.milestones enable row level security;
alter table public.milestone_sessions enable row level security;

create policy "goals own" on public.goals
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "milestones own" on public.milestones
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "milestone_sessions own" on public.milestone_sessions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- push_goal: saves one whole goal in a single all-or-nothing step. Idempotent: the goal
-- and milestones are upserted by id, and the links of the pushed milestones are replaced
-- as a whole (the phone always sends the complete list). Soft-deleted milestones are
-- sent too, so a deletion reaches the server. Runs as the signed-in user, so Row Level
-- Security still applies.
create or replace function public.push_goal(p jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_id uuid := (p -> 'goal' ->> 'id')::uuid;
begin
  if v_id is null then
    raise exception 'push_goal: the goal needs an id';
  end if;

  insert into public.goals (id, title, position, archived_at, created_at, deleted_at)
  select r.id, r.title, coalesce(r.position, 0), r.archived_at, coalesce(r.created_at, now()), r.deleted_at
  from jsonb_populate_record(null::public.goals, p -> 'goal') as r
  on conflict (id) do update set
    title = excluded.title,
    position = excluded.position,
    archived_at = excluded.archived_at,
    deleted_at = excluded.deleted_at;

  insert into public.milestones (
    id, goal_id, position, title, kind, criteria, completed_at, completed_by, created_at, deleted_at
  )
  select
    m.id, v_id, coalesce(m.position, 0), m.title, m.kind, m.criteria, m.completed_at,
    m.completed_by, coalesce(m.created_at, now()), m.deleted_at
  from jsonb_populate_recordset(null::public.milestones, coalesce(p -> 'milestones', '[]'::jsonb)) as m
  on conflict (id) do update set
    goal_id = excluded.goal_id,
    position = excluded.position,
    title = excluded.title,
    kind = excluded.kind,
    criteria = excluded.criteria,
    completed_at = excluded.completed_at,
    completed_by = excluded.completed_by,
    deleted_at = excluded.deleted_at;

  -- Links are replaced as a whole for the milestones that were sent.
  delete from public.milestone_sessions
  where milestone_id in (
    select (m ->> 'id')::uuid from jsonb_array_elements(coalesce(p -> 'milestones', '[]'::jsonb)) as m
  );
  insert into public.milestone_sessions (milestone_id, session_id)
  select l.milestone_id, l.session_id
  from jsonb_populate_recordset(null::public.milestone_sessions, coalesce(p -> 'links', '[]'::jsonb)) as l;

  return (select jsonb_build_object('updated_at', updated_at) from public.goals where id = v_id);
end;
$$;

revoke all on function public.push_goal(jsonb) from public, anon;
grant execute on function public.push_goal(jsonb) to authenticated;
