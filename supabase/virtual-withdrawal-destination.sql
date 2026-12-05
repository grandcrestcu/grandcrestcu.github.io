begin;

alter table public.gc_withdrawals
  add column if not exists virtual_routing_number text,
  add column if not exists virtual_account_number text;

alter table public.gc_withdrawals
  drop constraint if exists gc_withdrawal_virtual_destination,
  add constraint gc_withdrawal_virtual_destination check (
    (virtual_routing_number is null and virtual_account_number is null)
    or (
      method in ('wire', 'ach')
      and virtual_routing_number is not distinct from 'VR000742001'
      and virtual_account_number is not distinct from 'VA1000000000'
    )
  );

create or replace function public.gc_request_bank_withdrawal(source_kind text, method_name text, bank_name text, amount bigint, request_id uuid)
returns void language plpgsql security definer set search_path = '' as $function$
declare
  actor uuid := auth.uid();
  bank text := trim(bank_name);
begin
  if actor is null then raise exception 'Sign in first'; end if;
  if source_kind is null or source_kind not in ('checking', 'savings') then raise exception 'Choose a source account'; end if;
  if method_name is null or method_name not in ('wire', 'ach') then raise exception 'Choose wire or ACH'; end if;
  if amount is null or amount not between 1 and 1000000000000 then raise exception 'Invalid amount'; end if;
  if bank is null or char_length(bank) not between 2 and 120 or bank !~ '[[:alpha:]]'
    or bank !~ $pattern$^[[:alnum:]][[:alnum:] .,&'â€™()/+-]*$$pattern$ or bank ~ '[0-9]{5,}'
    then raise exception 'Enter the bank name only'; end if;
  insert into public.gc_withdrawals(id, account_id, product, method, destination, cents, destination_bank_name,
    virtual_routing_number, virtual_account_number)
    values (request_id, actor, source_kind, method_name, 'desk', amount, bank, 'VR000742001', 'VA1000000000') on conflict (id) do nothing;
end;
$function$;

commit;
