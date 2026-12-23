-- Unified, private favourites for the existing movie and TV-series catalogues.
create table if not exists public.user_favourites (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_id bigint not null,
  content_type text not null check (content_type in ('movie', 'series')),
  created_at timestamptz not null default now(),
  constraint user_favourites_owner_content_unique unique (user_id, content_id, content_type)
);

create index if not exists user_favourites_owner_created_idx
  on public.user_favourites (user_id, created_at desc);

create or replace function public.validate_favourite_content()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.content_type = 'movie' and not exists (
    select 1 from public.movies where id = new.content_id
  ) then
    raise foreign_key_violation using message = 'Favourite movie does not exist';
  elsif new.content_type = 'series' and not exists (
    select 1 from public.tv_series where id = new.content_id
  ) then
    raise foreign_key_violation using message = 'Favourite series does not exist';
  end if;
  return new;
end;
$$;

drop trigger if exists user_favourites_validate_content on public.user_favourites;
create trigger user_favourites_validate_content
  before insert or update of content_id, content_type on public.user_favourites
  for each row execute function public.validate_favourite_content();

alter table public.user_favourites enable row level security;
revoke all on public.user_favourites from anon;
grant select, insert, delete on public.user_favourites to authenticated;
grant usage, select on sequence public.user_favourites_id_seq to authenticated;

drop policy if exists user_favourites_owner on public.user_favourites;
create policy user_favourites_owner
  on public.user_favourites
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Preserve every existing movie favourite when moving the UI to the unified table.
insert into public.user_favourites (user_id, content_id, content_type)
select user_id, movie_id, 'movie'
from public.favourite_movies
on conflict (user_id, content_id, content_type) do nothing;

notify pgrst, 'reload schema';
