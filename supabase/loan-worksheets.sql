begin;

create table if not exists public.gc_loan_worksheets (
  user_id uuid not null references auth.users(id) on delete cascade,
  loan_type text not null,
  purpose text not null,
  amount_cents bigint not null check (amount_cents between 100 and 10000000000),
  term_months integer not null,
  primary key (user_id, loan_type),
  check (
    (loan_type = 'personal' and purpose in ('Household expense', 'Home improvement', 'Debt consolidation')
      and term_months in (12, 24, 36, 48, 60))
    or (loan_type = 'auto' and purpose in ('New vehicle purchase', 'Used vehicle purchase')
      and term_months in (24, 36, 48, 60, 72))
    or (loan_type = 'home' and purpose in ('Home purchase', 'Mortgage refinance')
      and term_months in (180, 240, 360))
  )
);

alter table public.gc_loan_worksheets enable row level security;
revoke all on public.gc_loan_worksheets from public, anon, authenticated;
grant select, insert, update on public.gc_loan_worksheets to authenticated;

drop policy if exists gc_loan_worksheets_owner on public.gc_loan_worksheets;
create policy gc_loan_worksheets_owner on public.gc_loan_worksheets
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

notify pgrst, 'reload schema';
commit;
