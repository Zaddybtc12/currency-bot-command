-- Referral withdrawal requests with a $50 minimum and atomic balance reservation.
create table if not exists public.referral_withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 50),
  payout_method text not null,
  payout_details text not null,
  status text not null default 'pending' check (status in ('pending','approved','paid','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  paid_at timestamptz,
  admin_note text
);
create index if not exists referral_withdrawals_user_created_idx
  on public.referral_withdrawals(user_id, created_at desc);
alter table public.referral_withdrawals enable row level security;
drop policy if exists "Users view own referral withdrawals" on public.referral_withdrawals;
create policy "Users view own referral withdrawals" on public.referral_withdrawals
for select to authenticated using (user_id = auth.uid());
drop policy if exists "Admins manage referral withdrawals" on public.referral_withdrawals;
create policy "Admins manage referral withdrawals" on public.referral_withdrawals
for all to authenticated using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));

create or replace function public.request_referral_withdrawal(
  p_amount numeric,
  p_payout_method text,
  p_payout_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  requester uuid := auth.uid();
  available numeric(12,2);
  reserved numeric(12,2);
  request_id uuid;
begin
  if requester is null then
    raise exception 'You must be signed in to request a withdrawal.';
  end if;
  if p_amount is null or p_amount < 50 then
    raise exception 'Minimum referral withdrawal is $50.';
  end if;
  if coalesce(trim(p_payout_method), '') = '' or coalesce(trim(p_payout_details), '') = '' then
    raise exception 'Payout method and payout details are required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(requester::text, 0));

  select coalesce(sum(commission_amount), 0)
    into available
    from public.referral_commissions
   where referrer_user_id = requester and status in ('pending','approved');

  select coalesce(sum(amount), 0)
    into reserved
    from public.referral_withdrawals
   where user_id = requester and status in ('pending','approved','paid');

  available := greatest(available - reserved, 0);
  if p_amount > available then
    raise exception 'Requested amount exceeds your available referral balance of $%.', to_char(available, 'FM999999990.00');
  end if;

  insert into public.referral_withdrawals(user_id, amount, payout_method, payout_details)
  values (requester, round(p_amount, 2), trim(p_payout_method), trim(p_payout_details))
  returning id into request_id;

  return request_id;
end;
$$;
revoke all on function public.request_referral_withdrawal(numeric,text,text) from public;
grant execute on function public.request_referral_withdrawal(numeric,text,text) to authenticated;
