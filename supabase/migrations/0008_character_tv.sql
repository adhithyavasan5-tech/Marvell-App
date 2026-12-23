-- TV catalog and character appearances, plus an explicit classification field.
create table tv_series (
  id bigint generated always as identity primary key,
  tmdb_id int unique,
  title text not null,
  first_air_date date,
  last_air_date date,
  synopsis text,
  poster_path text,
  backdrop_path text,
  genres text[] not null default '{}',
  creator text,
  trailer_key text,
  universe_id bigint not null references universes,
  franchise_id bigint references franchises,
  number_of_seasons int,
  number_of_episodes int,
  status text,
  unique(title, first_air_date)
);

alter table character_versions
  add column role_type text check (role_type in ('hero','villain','antihero'));
alter table character_appearances add column character_name text;

update movie_cast mc set character_name = coalesce(nullif(mc.character_name, ''), a.name)
from actors a where a.id = mc.actor_id and mc.character_name is null;
alter table movie_cast alter column character_name set not null;
alter table movie_cast drop constraint movie_cast_pkey;
alter table movie_cast add primary key(movie_id, actor_id, character_name);

create table series_cast (
  series_id bigint not null references tv_series on delete cascade,
  actor_id bigint not null references actors on delete cascade,
  version_id bigint references character_versions on delete set null,
  character_name text not null,
  billing int,
  primary key(series_id, actor_id, character_name)
);

create table series_appearances (
  version_id bigint not null references character_versions on delete cascade,
  series_id bigint not null references tv_series on delete cascade,
  character_name text not null,
  primary key(version_id, series_id, character_name)
);

create index on character_appearances(version_id);
create index on series_appearances(version_id);
create index on movie_cast(version_id);
create index on series_cast(version_id);

alter table tv_series enable row level security;
alter table series_cast enable row level security;
alter table series_appearances enable row level security;
grant select on tv_series,series_cast,series_appearances to anon,authenticated;
grant insert,update,delete on tv_series,series_cast,series_appearances to authenticated;
grant all on tv_series,series_cast,series_appearances,characters,character_versions,actors,movie_cast,character_appearances to service_role;
grant usage,select on sequence tv_series_id_seq,characters_id_seq,character_versions_id_seq,actors_id_seq to service_role;
create policy tv_series_public_read on tv_series for select using (true);
create policy tv_series_admin_write on tv_series for all to authenticated using (is_admin()) with check (is_admin());
create policy series_cast_public_read on series_cast for select using (true);
create policy series_cast_admin_write on series_cast for all to authenticated using (is_admin()) with check (is_admin());
create policy series_appearances_public_read on series_appearances for select using (true);
create policy series_appearances_admin_write on series_appearances for all to authenticated using (is_admin()) with check (is_admin());
