-- Pay referrers a 10% commission on every approved plan purchase made by their invitees.
create table if not exists public.referral_commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  referred_user_id uuid not null references auth.users(id) on delete cascade,
  order_amount numeric(12,2) not null,
  commission_percent numeric(5,2) not null default 10,
  commission_amount numeric(12,2) not null,
  status text not null default 'pending' check (status in ('pending','approved','paid','rejected')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table public.referral_commissions enable row level security;
drop policy if exists "Users view own referral commissions" on public.referral_commissions;
create policy "Users view own referral commissions" on public.referral_commissions
for select to authenticated using (referrer_user_id = auth.uid());
drop policy if exists "Admins manage referral commissions" on public.referral_commissions;
create policy "Admins manage referral commissions" on public.referral_commissions
for all to authenticated using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));
create or replace function public.record_referral_purchase_commission()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  referral_row public.referrals%rowtype;
  purchase_amount numeric(12,2);
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    select * into referral_row from public.referrals where referred_user_id = new.user_id limit 1;
    if found and referral_row.referrer_user_id <> new.user_id then
      purchase_amount := greatest(coalesce(new.amount, 0), 0);
      if purchase_amount > 0 then
        insert into public.referral_commissions
          (order_id, referrer_user_id, referred_user_id, order_amount, commission_percent, commission_amount)
        values
          (new.id, referral_row.referrer_user_id, new.user_id, purchase_amount, 10, round(purchase_amount * 0.10, 2))
        on conflict (order_id) do nothing;
        update public.referrals
           set status = case when status = 'registered' then 'qualified' else status end,
               qualified_at = coalesce(qualified_at, now())
         where id = referral_row.id;
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists qualify_referral_on_order_approval on public.orders;
drop trigger if exists record_referral_commission_on_order_approval on public.orders;
create trigger record_referral_commission_on_order_approval
after insert or update of status on public.orders
for each row execute function public.record_referral_purchase_commission();
