-- User suspension and referral rewards for Financial Elevation Academy.
alter table public.profiles
  add column if not exists is_suspended boolean not null default false,
  add column if not exists referral_code text unique;

update public.profiles set referral_code = upper(substr(replace(id::text, '-', ''), 1, 10)) where referral_code is null;\n\ncreate table if not exists public.referral_settings (
  id boolean primary key default true check (id = true),
  cash_reward numeric(12,2) not null default 10,
  discount_percent numeric(5,2) not null default 10,
  updated_at timestamptz not null default now()
);
insert into public.referral_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  referred_user_id uuid not null unique references auth.users(id) on delete cascade,
  referral_code text not null,
  status text not null default 'registered' check (status in ('registered','qualified','rewarded')),
  cash_reward numeric(12,2) not null default 0,
  discount_percent numeric(5,2) not null default 0,
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  rewarded_at timestamptz,
  check (referrer_user_id <> referred_user_id)
);

create or replace function public.generate_profile_referral_code()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles
     set referral_code = coalesce(referral_code, upper(substr(replace(new.id::text, '-', ''), 1, 10)))
   where id = new.id;
  return new;
end;
$$;

drop trigger if exists set_profile_referral_code on public.profiles;
create trigger set_profile_referral_code
after insert on public.profiles
for each row execute function public.generate_profile_referral_code();

create or replace function public.capture_signup_referral()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  referrer uuid;
  code text;
begin
  code := upper(trim(coalesce(new.raw_user_meta_data->>'referral_code', '')));
  if code <> '' then
    select id into referrer from public.profiles where upper(referral_code) = code limit 1;
    if referrer is not null and referrer <> new.id then
      insert into public.referrals (referrer_user_id, referred_user_id, referral_code)
      values (referrer, new.id, code)
      on conflict (referred_user_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists capture_signup_referral on auth.users;
create trigger capture_signup_referral
after insert on auth.users
for each row execute function public.capture_signup_referral();

alter table public.referral_settings enable row level security;
alter table public.referrals enable row level security;

drop policy if exists "Admins manage referral settings" on public.referral_settings;
create policy "Admins manage referral settings" on public.referral_settings
for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Admins manage referrals" on public.referrals;
create policy "Admins manage referrals" on public.referrals
for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Users view own referral records" on public.referrals;
create policy "Users view own referral records" on public.referrals
for select to authenticated using (referrer_user_id = auth.uid() or referred_user_id = auth.uid());

drop policy if exists "Users view referral settings" on public.referral_settings;
create policy "Users view referral settings" on public.referral_settings
for select to authenticated using (true);

-- Allow administrators to update only the suspension flag through the admin portal.
drop policy if exists "Admins update user suspension" on public.profiles;
create policy "Admins update user suspension" on public.profiles
for update to authenticated using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));

-- A referred customer qualifies after their first approved subscription order.
create or replace function public.qualify_referral_after_approved_order()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  settings_row public.referral_settings%rowtype;
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    select * into settings_row from public.referral_settings where id = true;
    update public.referrals
       set status = 'qualified',
           cash_reward = coalesce(settings_row.cash_reward, 10),
           discount_percent = coalesce(settings_row.discount_percent, 10),
           qualified_at = now()
     where referred_user_id = new.user_id and status = 'registered';
  end if;
  return new;
end;
$$;

drop trigger if exists qualify_referral_on_order_approval on public.orders;
create trigger qualify_referral_on_order_approval
after insert or update of status on public.orders
for each row execute function public.qualify_referral_after_approved_order();
