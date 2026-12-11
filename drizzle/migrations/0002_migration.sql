create table public.sync_state (key text primary key, synced_at timestamptz not null default now());
grant all on public.sync_state to service_role;
alter table public.sync_state enable row level security;