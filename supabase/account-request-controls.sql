begin;

alter table public.gc_accounts
  add column if not exists outgoing_paused boolean not null default false;

create or replace function public.gc_set_outgoing_pause(customer_account uuid, paused boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.gc_admins where id = auth.uid()) then
    raise exception 'Administrator access required';
  end if;
  if paused is null then raise exception 'Choose an account status'; end if;
  update public.gc_accounts set outgoing_paused = paused where id = customer_account;
  if not found then raise exception 'Account not found'; end if;
end;
$$;

create or replace function public.gc_check_outgoing_pause()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
  paused boolean;
begin
  if tg_table_name = 'gc_transfers' then owner_id := new.sender;
  else owner_id := new.account_id;
  end if;
  select outgoing_paused into paused from public.gc_accounts where id = owner_id for share;
  if paused then raise exception 'New transfers and withdrawals are paused for this account'; end if;
  return new;
end;
$$;

drop trigger if exists gc_check_outgoing_pause on public.gc_transfers;
create trigger gc_check_outgoing_pause before insert on public.gc_transfers
  for each row execute function public.gc_check_outgoing_pause();
drop trigger if exists gc_check_outgoing_pause on public.gc_withdrawals;
create trigger gc_check_outgoing_pause before insert on public.gc_withdrawals
  for each row execute function public.gc_check_outgoing_pause();

revoke execute on function public.gc_check_outgoing_pause(), public.gc_set_outgoing_pause(uuid,boolean)
  from public, anon, authenticated;
grant execute on function public.gc_set_outgoing_pause(uuid,boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
