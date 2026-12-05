begin;

alter table public.gc_profiles
  add column if not exists first_name text not null default '' check (char_length(first_name) <= 60),
  add column if not exists middle_name text not null default '' check (char_length(middle_name) <= 60),
  add column if not exists last_name text not null default '' check (char_length(last_name) <= 60),
  add column if not exists suffix text not null default '' check (char_length(suffix) <= 12);

create or replace function public.gc_save_structured_profile(
  given_name text, middle_names text, family_name text, name_suffix text,
  profile_age text, profile_zone text, checking_name text, savings_name text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  first_part text := trim(coalesce(given_name, ''));
  middle_part text := trim(coalesce(middle_names, ''));
  last_part text := trim(coalesce(family_name, ''));
  suffix_part text := trim(coalesce(name_suffix, ''));
  full_name text;
begin
  if actor is null then raise exception 'Sign in first'; end if;
  if first_part = '' or last_part = '' then raise exception 'Enter your first and last name'; end if;
  if char_length(suffix_part) > 12 then raise exception 'Enter a suffix of 12 characters or fewer'; end if;
  full_name := concat_ws(' ', first_part, nullif(middle_part, ''), last_part, nullif(suffix_part, ''));
  if char_length(full_name) > 60 then raise exception 'Keep the combined name to 60 characters or fewer'; end if;

  perform public.gc_save_profile(full_name, profile_age, profile_zone, checking_name, savings_name);
  update public.gc_profiles
    set first_name = first_part, middle_name = middle_part, last_name = last_part, suffix = suffix_part
    where id = actor;
end;
$$;

revoke execute on function public.gc_save_structured_profile(text,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.gc_save_structured_profile(text,text,text,text,text,text,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
