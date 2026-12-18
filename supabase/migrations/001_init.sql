-- Vykora HubSpot demo: submission log + HubSpot webhook inbox.
-- Run in the Supabase SQL editor (or `supabase db push`).
--
-- Security model: RLS is ON and there are NO policies, so the anon /
-- publishable key can do nothing. Only the server, with the secret key,
-- reads and writes. No personal data beyond a first name and an email
-- domain is stored here: the CRM is HubSpot, this is just an audit trail.

create table if not exists public.submissions (
  submission_id uuid primary key,
  status        text not null check (status in ('processing', 'synced', 'failed')),
  email_domain  text,
  first_name    text,
  service_id    text,
  state         text,
  contact_id    text,
  company_id    text,
  deal_id       text,
  attempts      integer not null default 0,
  last_error    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.webhook_events (
  event_id          text primary key,          -- HubSpot eventId: dedupes redeliveries
  subscription_type text not null,
  object_id         text,
  property_name     text,
  property_value    text,
  occurred_at       timestamptz,
  attempt_number    integer,
  payload           jsonb not null,
  received_at       timestamptz not null default now()
);

create index if not exists submissions_created_at_idx on public.submissions (created_at desc);
create index if not exists webhook_events_received_at_idx on public.webhook_events (received_at desc);

alter table public.submissions enable row level security;
alter table public.webhook_events enable row level security;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists submissions_touch on public.submissions;
create trigger submissions_touch before update on public.submissions
  for each row execute function public.touch_updated_at();

-- Insert the row on the first attempt, bump `attempts` on every retry.
-- An already synced submission stays synced.
create or replace function public.start_submission_attempt(
  p_submission_id uuid,
  p_email_domain  text,
  p_first_name    text,
  p_service_id    text,
  p_state         text
) returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.submissions as s
    (submission_id, status, email_domain, first_name, service_id, state, attempts)
  values
    (p_submission_id, 'processing', p_email_domain, p_first_name, p_service_id, p_state, 1)
  on conflict (submission_id) do update
    set attempts = s.attempts + 1,
        status   = case when s.status = 'synced' then 'synced' else 'processing' end;
$$;

revoke execute on function public.start_submission_attempt(uuid, text, text, text, text) from public, anon, authenticated;
