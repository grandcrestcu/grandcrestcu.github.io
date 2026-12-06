begin;

create sequence if not exists public.gc_membership_id_seq
  as bigint start with 600000000001 maxvalue 699999999999;

alter table public.gc_accounts
  add column if not exists membership_id bigint;

alter sequence public.gc_membership_id_seq owned by public.gc_accounts.membership_id;

alter table public.gc_accounts
  alter column membership_id set default nextval('public.gc_membership_id_seq'::regclass);

update public.gc_accounts
  set membership_id = nextval('public.gc_membership_id_seq'::regclass)
  where membership_id is null;

alter table public.gc_accounts alter column membership_id set not null;
create unique index if not exists gc_accounts_membership_id_unique
  on public.gc_accounts (membership_id);

revoke all on sequence public.gc_membership_id_seq from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
