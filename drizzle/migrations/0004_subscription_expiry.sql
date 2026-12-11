-- Subscription access periods: start when an administrator approves payment.
alter table public.orders
  add column if not exists activated_at timestamptz,
  add column if not exists expires_at timestamptz;

create or replace function public.subscription_duration(_product_id text)
returns interval
language sql immutable
as $$
  select case _product_id
    when 'starter-signals' then interval '1 month'
    when 'pro-signals' then interval '4 months'
    when 'elite-vip-signals' then interval '12 months'
    when 'starter-bot' then interval '1 month'
    when 'pro-bot' then interval '4 months'
    when 'elite-bot' then interval '12 months'
    when 'forex-mastery-mentorship' then null
    else null
  end
$$;

-- Existing approved customers receive a fresh full term from this migration.
update public.orders
set activated_at = coalesce(activated_at, now()),
    expires_at = coalesce(expires_at, now() + public.subscription_duration(product_id))
where status = 'approved' and expires_at is null;

create or replace function public.set_order_subscription_dates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.activated_at := now();
    new.expires_at := now() + public.subscription_duration(new.product_id);
  elsif new.status <> 'approved' then
    new.activated_at := null;
    new.expires_at := null;
  end if;
  return new;
end
$$;

drop trigger if exists orders_subscription_dates on public.orders;
create trigger orders_subscription_dates
before update of status on public.orders
for each row execute function public.set_order_subscription_dates();

create or replace function public.has_product_type(_user_id uuid, _type text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.orders
    where user_id = _user_id
      and product_type = _type
      and status = 'approved'
      and (expires_at is null or expires_at > now())
  )
$$;

create or replace function public.notify_signal()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.notifications (user_id, title, body, link)
  select distinct o.user_id, 'New signal: ' || new.direction || ' ' || new.pair,
    'Entry ' || new.entry || ' · SL ' || new.stop_loss || ' · TP1 ' || new.tp1, '/signals'
  from public.orders o
  where o.product_type='signal' and o.status='approved' and o.expires_at > now();
  get diagnostics n = row_count;
  update public.smart_signals set recipients = n where id = new.id;
  return new;
end $$;
