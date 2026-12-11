
create type public.app_role as enum ('admin','user');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  country text not null default '',
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Own role or admin reads roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create policy "Own profile or admin reads" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Own profile insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "Own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone, country)
  values (new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'country', ''))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'user') on conflict do nothing;
  if lower(new.email) = 'nobleai90@gmail.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Product prices (admin-editable)
create table public.products (
  product_id text primary key,
  product_type text not null check (product_type in ('bot','signal','mentorship')),
  name text not null,
  price numeric(10,2) not null check (price > 0),
  updated_at timestamptz not null default now()
);
grant select on public.products to anon, authenticated;
grant update on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Anyone reads prices" on public.products for select to anon, authenticated using (true);
create policy "Admins update prices" on public.products for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
insert into public.products (product_id, product_type, name, price) values
 ('starter-bot','bot','Starter Bot',30),('pro-bot','bot','Pro Bot',70),('elite-bot','bot','Elite Bot',100),
 ('starter-signals','signal','Starter Signals',15),('pro-signals','signal','Pro Signals',30),('elite-vip-signals','signal','Elite VIP Signals',50),
 ('forex-mastery-mentorship','mentorship','Forex Mastery Mentorship',50);

-- Orders
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  user_email text not null default '',
  user_name text not null default '',
  product_id text not null references public.products(product_id),
  product_type text not null default '',
  product_name text not null default '',
  amount numeric(10,2) not null default 0,
  payment_method text not null,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);
grant select, insert, update on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Own or admin reads orders" on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Users create own orders" on public.orders for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Admins update orders" on public.orders for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.orders_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select * into p from public.products where product_id = new.product_id;
  new.amount := p.price; new.product_type := p.product_type; new.product_name := p.name;
  new.status := 'pending'; new.created_at := now();
  select email, full_name into new.user_email, new.user_name from public.profiles where id = new.user_id;
  new.user_email := coalesce(new.user_email,''); new.user_name := coalesce(new.user_name,'');
  return new;
end $$;
create trigger orders_before_insert before insert on public.orders for each row execute function public.orders_before_insert();

-- Account management requests
create table public.account_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  full_name text not null,
  whatsapp_number text not null,
  broker_name text not null,
  trading_server text not null,
  mt5_login_id text not null,
  mt5_investor_password text not null,
  account_balance numeric(14,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index account_requests_user_idx on public.account_requests (user_id, created_at desc);
grant select, insert, update on public.account_requests to authenticated;
grant all on public.account_requests to service_role;
alter table public.account_requests enable row level security;
create policy "Own or admin reads requests" on public.account_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Users submit own requests" on public.account_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');
create policy "Admins update requests" on public.account_requests for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));

-- News events & predictions (public)
create table public.news_events (
  id uuid primary key default gen_random_uuid(),
  external_key text unique,
  title text not null,
  currency text not null default 'USD',
  impact text not null default 'high',
  event_time timestamptz not null,
  forecast text not null default '',
  previous text not null default '',
  actual text not null default '',
  created_at timestamptz not null default now()
);
create index news_events_time_idx on public.news_events (event_time desc);
grant select on public.news_events to anon, authenticated;
grant all on public.news_events to service_role;
alter table public.news_events enable row level security;
create policy "Anyone reads events" on public.news_events for select to anon, authenticated using (true);

create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  news_event_id uuid not null references public.news_events(id) on delete cascade,
  pair text not null,
  bias text not null check (bias in ('Buy','Sell','Neutral')),
  current_price numeric,
  confidence int not null default 0 check (confidence between 0 and 100),
  entry_zone text not null default '',
  stop_loss text not null default '',
  tp1 text not null default '', tp2 text not null default '', tp3 text not null default '',
  macro_analysis text not null default '',
  market_sentiment text not null default '',
  technical_analysis text not null default '',
  risk_analysis text not null default '',
  source text not null default 'manual' check (source in ('manual','ai')),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (news_event_id, pair)
);
create index predictions_event_idx on public.predictions (news_event_id);
grant select on public.predictions to anon, authenticated;
grant insert, update, delete on public.predictions to authenticated;
grant all on public.predictions to service_role;
alter table public.predictions enable row level security;
create policy "Anyone reads predictions" on public.predictions for select to anon, authenticated using (true);
create policy "Admins insert predictions" on public.predictions for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins update predictions" on public.predictions for update to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete predictions" on public.predictions for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

-- Approved access helper
create or replace function public.has_product_type(_user_id uuid, _type text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders where user_id = _user_id and product_type = _type and status = 'approved')
$$;
revoke execute on function public.has_product_type(uuid, text) from public, anon;
grant execute on function public.has_product_type(uuid, text) to authenticated, service_role;

-- Smart signals
create table public.smart_signals (
  id uuid primary key default gen_random_uuid(),
  pair text not null,
  direction text not null check (direction in ('Buy','Sell')),
  entry text not null, stop_loss text not null, tp1 text not null, tp2 text not null,
  confidence int not null check (confidence between 0 and 100),
  reason text not null,
  status text not null default 'sent',
  recipients int not null default 0,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index smart_signals_time_idx on public.smart_signals (created_at desc);
grant select, insert on public.smart_signals to authenticated;
grant all on public.smart_signals to service_role;
alter table public.smart_signals enable row level security;
create policy "Subscribers and admins read signals" on public.smart_signals for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')) or (select public.has_product_type((select auth.uid()), 'signal')));
create policy "Admins create signals" on public.smart_signals for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));

-- Notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Own notifications read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Own notifications update" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own notifications delete" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.notify_order_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status then
    insert into public.notifications (user_id, title, body, link) values (new.user_id,
      case when new.status='approved' then 'Payment approved' else 'Payment rejected' end,
      new.product_name || case when new.status='approved' then ' is now unlocked.' else ' payment could not be verified.' end,
      case new.product_type when 'bot' then '/bots' when 'signal' then '/signals' else '/mentorship' end);
  end if; return new;
end $$;
create trigger orders_status_notify after update on public.orders for each row execute function public.notify_order_status();

create or replace function public.notify_account_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status then
    insert into public.notifications (user_id, title, body, link) values (new.user_id,
      'Account request ' || new.status, new.broker_name || ' — #' || new.mt5_login_id, '/account-management');
  end if; return new;
end $$;
create trigger account_status_notify after update on public.account_requests for each row execute function public.notify_account_status();

create or replace function public.notify_signal()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.notifications (user_id, title, body, link)
  select distinct o.user_id, 'New signal: ' || new.direction || ' ' || new.pair,
    'Entry ' || new.entry || ' · SL ' || new.stop_loss || ' · TP1 ' || new.tp1, '/signals'
  from public.orders o where o.product_type='signal' and o.status='approved';
  get diagnostics n = row_count;
  update public.smart_signals set recipients = n where id = new.id;
  return new;
end $$;
create trigger smart_signals_notify after insert on public.smart_signals for each row execute function public.notify_signal();

-- Paper trading bot engine
create table public.bots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  name text not null,
  plan_id text not null,
  strategy text not null check (strategy in ('sma_cross','rsi_reversion','breakout')),
  symbol text not null,
  timeframe text not null default '5m' check (timeframe in ('1m','5m','15m','1h')),
  lot_size numeric(8,2) not null default 0.01 check (lot_size > 0 and lot_size <= 10),
  stop_loss_pips numeric(10,1) not null default 20 check (stop_loss_pips > 0),
  take_profit_pips numeric(10,1) not null default 40 check (take_profit_pips > 0),
  max_open_trades int not null default 1 check (max_open_trades between 1 and 10),
  max_daily_loss numeric(12,2) not null default 50 check (max_daily_loss > 0),
  mode text not null default 'paper' check (mode = 'paper'),
  paper_balance numeric(14,2) not null default 10000,
  status text not null default 'stopped' check (status in ('running','paused','stopped')),
  last_tick_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index bots_user_idx on public.bots (user_id, created_at desc);
create index bots_status_idx on public.bots (status);
grant select, insert, update, delete on public.bots to authenticated;
grant all on public.bots to service_role;
alter table public.bots enable row level security;
create policy "Own or admin reads bots" on public.bots for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Own bots insert" on public.bots for insert to authenticated with check (user_id = (select auth.uid()) and (select public.has_product_type((select auth.uid()), 'bot')));
create policy "Own bots update" on public.bots for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own bots delete" on public.bots for delete to authenticated using (user_id = (select auth.uid()));

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  user_id uuid not null,
  symbol text not null,
  side text not null check (side in ('buy','sell')),
  lot_size numeric(8,2) not null,
  entry_price numeric(18,6) not null,
  stop_loss numeric(18,6) not null,
  take_profit numeric(18,6) not null,
  exit_price numeric(18,6),
  pnl numeric(14,2),
  status text not null default 'open' check (status in ('open','closed')),
  close_reason text,
  mode text not null default 'paper',
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);
create index trades_bot_idx on public.trades (bot_id, opened_at desc);
create index trades_user_idx on public.trades (user_id, opened_at desc);
grant select on public.trades to authenticated;
grant all on public.trades to service_role;
alter table public.trades enable row level security;
create policy "Own or admin reads trades" on public.trades for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create table public.bot_logs (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  user_id uuid not null,
  level text not null default 'info' check (level in ('info','warn','error','trade')),
  message text not null,
  created_at timestamptz not null default now()
);
create index bot_logs_bot_idx on public.bot_logs (bot_id, created_at desc);
create index bot_logs_user_idx on public.bot_logs (user_id);
grant select on public.bot_logs to authenticated;
grant all on public.bot_logs to service_role;
alter table public.bot_logs enable row level security;
create policy "Own or admin reads logs" on public.bot_logs for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
