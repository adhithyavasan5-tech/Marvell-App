begin;

create table if not exists public.user_movie_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  title text not null
    check (length(trim(title)) between 1 and 120),
  description text
    check (description is null or length(description) <= 1000),
  cover_image text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_movie_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null
    references public.user_movie_lists(id) on delete cascade,
  movie_id bigint not null
    references public.movies(id) on delete cascade,
  position integer not null check (position >= 0),
  added_at timestamptz not null default now(),
  constraint user_movie_list_items_unique_movie
    unique (list_id, movie_id),
  constraint user_movie_list_items_unique_position
    unique (list_id, position) deferrable initially immediate
);

create index if not exists user_movie_lists_user_updated_idx
  on public.user_movie_lists (user_id, updated_at desc);

create index if not exists user_movie_list_items_list_position_idx
  on public.user_movie_list_items (list_id, position);

alter table public.user_movie_lists enable row level security;
alter table public.user_movie_list_items enable row level security;

grant select, insert, update, delete
  on public.user_movie_lists to authenticated;
grant select, insert, update, delete
  on public.user_movie_list_items to authenticated;
grant all
  on public.user_movie_lists, public.user_movie_list_items to service_role;

drop policy if exists user_movie_lists_owner
  on public.user_movie_lists;
create policy user_movie_lists_owner
  on public.user_movie_lists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists user_movie_list_items_owner_select
  on public.user_movie_list_items;
create policy user_movie_list_items_owner_select
  on public.user_movie_list_items
  for select to authenticated
  using (
    exists (
      select 1 from public.user_movie_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );

drop policy if exists user_movie_list_items_owner_insert
  on public.user_movie_list_items;
create policy user_movie_list_items_owner_insert
  on public.user_movie_list_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.user_movie_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );

drop policy if exists user_movie_list_items_owner_update
  on public.user_movie_list_items;
create policy user_movie_list_items_owner_update
  on public.user_movie_list_items
  for update to authenticated
  using (
    exists (
      select 1 from public.user_movie_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.user_movie_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );

drop policy if exists user_movie_list_items_owner_delete
  on public.user_movie_list_items;
create policy user_movie_list_items_owner_delete
  on public.user_movie_list_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.user_movie_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );

create or replace function public.touch_user_movie_list_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_movie_lists_touch_updated_at
  on public.user_movie_lists;
create trigger user_movie_lists_touch_updated_at
  before update on public.user_movie_lists
  for each row execute function public.touch_user_movie_list_updated_at();

create or replace function public.append_user_movie_list_movies(
  p_list_id uuid,
  p_movie_ids bigint[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_position integer;
  inserted_count integer := 0;
  movie_key bigint;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Sign in to edit movie lists';
  end if;

  perform 1
  from public.user_movie_lists
  where id = p_list_id and user_id = auth.uid()
  for update;
  if not found then
    raise insufficient_privilege
      using message = 'Movie list not found or access denied';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_movie_ids, array[]::bigint[])) requested(movie_id)
    where not exists (
      select 1 from public.movies m where m.id = requested.movie_id
    )
  ) then
    raise foreign_key_violation
      using message = 'One or more selected movies no longer exist';
  end if;

  select coalesce(max(position) + 1, 0)
  into next_position
  from public.user_movie_list_items
  where list_id = p_list_id;

  for movie_key in
    select requested.movie_id
    from unnest(coalesce(p_movie_ids, array[]::bigint[]))
      with ordinality requested(movie_id, ord)
    group by requested.movie_id
    order by min(requested.ord)
  loop
    if not exists (
      select 1
      from public.user_movie_list_items i
      where i.list_id = p_list_id and i.movie_id = movie_key
    ) then
      insert into public.user_movie_list_items (list_id, movie_id, position)
      values (p_list_id, movie_key, next_position);
      next_position := next_position + 1;
      inserted_count := inserted_count + 1;
    end if;
  end loop;

  update public.user_movie_lists
  set updated_at = now()
  where id = p_list_id;
  return inserted_count;
end;
$$;

create or replace function public.reorder_user_movie_list(
  p_list_id uuid,
  p_movie_ids bigint[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_count integer;
  requested_count integer;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Sign in to edit movie lists';
  end if;

  perform 1
  from public.user_movie_lists
  where id = p_list_id and user_id = auth.uid()
  for update;
  if not found then
    raise insufficient_privilege
      using message = 'Movie list not found or access denied';
  end if;

  select count(*) into item_count
  from public.user_movie_list_items where list_id = p_list_id;

  select count(distinct requested.movie_id) into requested_count
  from unnest(coalesce(p_movie_ids, array[]::bigint[])) requested(movie_id);

  if requested_count <> item_count
     or coalesce(cardinality(p_movie_ids), 0) <> item_count then
    raise check_violation
      using message = 'Submitted order must contain every list movie exactly once';
  end if;

  if exists (
    select 1
    from unnest(p_movie_ids) requested(movie_id)
    where not exists (
      select 1
      from public.user_movie_list_items i
      where i.list_id = p_list_id and i.movie_id = requested.movie_id
    )
  ) then
    raise check_violation
      using message = 'Submitted order contains a movie outside this list';
  end if;

  set constraints user_movie_list_items_unique_position deferred;
  update public.user_movie_list_items i
  set position = requested.ordinality::integer - 1
  from unnest(p_movie_ids) with ordinality requested(movie_id, ordinality)
  where i.list_id = p_list_id and i.movie_id = requested.movie_id;

  update public.user_movie_lists
  set updated_at = now()
  where id = p_list_id;
end;
$$;

create or replace function public.remove_user_movie_list_movie(
  p_list_id uuid,
  p_movie_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed boolean;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Sign in to edit movie lists';
  end if;

  perform 1
  from public.user_movie_lists
  where id = p_list_id and user_id = auth.uid()
  for update;
  if not found then
    raise insufficient_privilege
      using message = 'Movie list not found or access denied';
  end if;

  delete from public.user_movie_list_items
  where list_id = p_list_id and movie_id = p_movie_id;
  removed := found;

  update public.user_movie_lists
  set updated_at = now()
  where id = p_list_id;
  return removed;
end;
$$;

revoke all
  on function public.append_user_movie_list_movies(uuid, bigint[])
  from public;
revoke all
  on function public.reorder_user_movie_list(uuid, bigint[])
  from public;
revoke all
  on function public.remove_user_movie_list_movie(uuid, bigint)
  from public;

grant execute
  on function public.append_user_movie_list_movies(uuid, bigint[])
  to authenticated;
grant execute
  on function public.reorder_user_movie_list(uuid, bigint[])
  to authenticated;
grant execute
  on function public.remove_user_movie_list_movie(uuid, bigint)
  to authenticated;

notify pgrst, 'reload schema';

commit;
