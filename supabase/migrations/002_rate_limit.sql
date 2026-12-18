-- Rate limit for the public form: at most N distinct submissions per IP per window.
-- Retries of the same submission (same submission_id) count once, so a user
-- pressing "try again" is never locked out by our own idempotent retries.
-- Only a salted SHA-256 of the IP is stored, and rows older than a day are pruned.

create table if not exists public.submission_ips (
  ip_hash       text        not null,
  submission_id uuid        not null,
  created_at    timestamptz not null default now(),
  primary key (ip_hash, submission_id)
);

create index if not exists submission_ips_recent_idx on public.submission_ips (ip_hash, created_at desc);

alter table public.submission_ips enable row level security;  -- no policies: server only

-- Returns true when the request is allowed.
create or replace function public.check_rate_limit(
  p_ip_hash        text,
  p_submission_id  uuid,
  p_max            integer,
  p_window_minutes integer
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  recent integer;
begin
  delete from public.submission_ips where created_at < now() - interval '1 day';

  insert into public.submission_ips (ip_hash, submission_id)
  values (p_ip_hash, p_submission_id)
  on conflict (ip_hash, submission_id) do nothing;

  select count(*) into recent
  from public.submission_ips
  where ip_hash = p_ip_hash
    and created_at > now() - make_interval(mins => p_window_minutes);

  return recent <= p_max;
end;
$$;

revoke execute on function public.check_rate_limit(text, uuid, integer, integer) from public, anon, authenticated;
