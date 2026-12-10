-- Daily AI use per user, for the Ask feature's Edge Function (supabase/functions/ask).
-- The function counts the tokens each answer used (from the provider's usage field) and
-- refuses new requests once the day's budget is spent. The day is a UTC date, so it resets
-- at midnight UTC. No training text is stored here, only counts.
--
-- How to apply: Supabase dashboard > SQL Editor > New query > paste this file > Run.

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  tokens_used integer not null default 0,
  requests integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;

-- The athlete can read their own row. Nobody but the service role (the Edge Function)
-- can write: there are deliberately no insert, update or delete policies.
create policy "read own ai usage" on public.ai_usage
  for select to authenticated
  using (user_id = auth.uid());

-- Adds one request's tokens to today's row in one atomic statement.
create function public.ai_add_usage(p_user uuid, p_day date, p_tokens integer)
returns table (tokens_used integer, requests integer)
language sql
security definer
set search_path = public
as $$
  insert into public.ai_usage as u (user_id, day, tokens_used, requests)
  values (p_user, p_day, greatest(p_tokens, 0), 1)
  on conflict (user_id, day) do update
    set tokens_used = u.tokens_used + greatest(p_tokens, 0),
        requests = u.requests + 1,
        updated_at = now()
  returning u.tokens_used, u.requests;
$$;

-- Only the service role may call it (a signed-in user must not add to their own count).
revoke all on function public.ai_add_usage(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.ai_add_usage(uuid, date, integer) to service_role;
