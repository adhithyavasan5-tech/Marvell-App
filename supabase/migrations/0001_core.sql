create extension if not exists vector with schema extensions;
create table universes(id bigint generated always as identity primary key, name text not null unique);
create table franchises(id bigint generated always as identity primary key, name text not null unique);
create table movies(id bigint generated always as identity primary key, tmdb_id int unique, title text not null, release_date date, runtime_min int, synopsis text, universe_id bigint not null references universes, franchise_id bigint references franchises, unique(title,release_date));
create table characters(id bigint generated always as identity primary key, name text not null unique);
create table actors(id bigint generated always as identity primary key, name text not null);
create table character_versions(id bigint generated always as identity primary key, character_id bigint not null references characters on delete cascade, universe_id bigint not null references universes, biography text, origin text, unique(character_id,universe_id));
create table movie_cast(movie_id bigint references movies on delete cascade, actor_id bigint references actors, version_id bigint references character_versions, primary key(movie_id,actor_id,version_id));
create table character_appearances(version_id bigint references character_versions on delete cascade, movie_id bigint references movies on delete cascade, look text, cutout_url text, primary key(version_id,movie_id));
create table character_powers(id bigint generated always as identity primary key, version_id bigint not null references character_versions on delete cascade, name text not null, detail text);
create table character_relationships(a bigint references character_versions on delete cascade, b bigint references character_versions on delete cascade, kind text not null, primary key(a,b,kind));
create table movie_connections(a bigint references movies on delete cascade, b bigint references movies on delete cascade, note text not null, primary key(a,b));
create table movie_stories(movie_id bigint references movies on delete cascade, section text, body text not null, is_interpretation boolean not null default false, primary key(movie_id,section));
create table timeline_events(id bigint generated always as identity primary key, universe_id bigint not null references universes, movie_id bigint references movies, story_order numeric not null, title text not null);
create table sources(id bigint generated always as identity primary key, url text not null unique, type text not null, published_on date);
create table knowledge_chunks(id bigint generated always as identity primary key, title text not null, content text not null, category text not null, universe_id bigint not null references universes, movie_id bigint references movies, character_id bigint references characters, source_id bigint references sources, verified boolean not null default false, reviewed_at date, embedding extensions.vector(768), created_at timestamptz default now(), updated_at timestamptz default now(), fts tsvector generated always as (to_tsvector('english', title||' '||content)) stored);
create index on knowledge_chunks using gin(fts);
create index on movies(universe_id);
create index on movies(franchise_id);
create index on movies(release_date);

create table admins(user_id uuid primary key references auth.users on delete cascade);
alter table admins enable row level security;
create function is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.admins where user_id=auth.uid()) $$;

do $$ declare t text; begin
 foreach t in array array['universes','franchises','movies','characters','actors','character_versions','movie_cast','character_appearances','character_powers','character_relationships','movie_connections','movie_stories','timeline_events','sources','knowledge_chunks'] loop
  execute format('alter table %I enable row level security', t);
  execute format('grant select on %I to anon, authenticated', t);
  execute format('grant insert,update,delete on %I to authenticated', t);
  execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  execute format('create policy public_read on %I for select using (%s)', t, case when t='knowledge_chunks' then 'verified' else 'true' end);
 end loop; end $$;

create table profiles(id uuid primary key references auth.users on delete cascade, username text unique, full_name text);
alter table profiles enable row level security;
grant select,insert,update on profiles to authenticated;
create policy own on profiles for all to authenticated using (id=auth.uid()) with check (id=auth.uid());

create table fan_theories(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade, title text not null check(length(title)<=150), body text not null check(length(body)<=5000), universe_id bigint references universes, status text not null default 'pending' check(status in('pending','approved','rejected')), created_at timestamptz default now());
alter table fan_theories enable row level security;
grant select on fan_theories to anon;
grant select,insert,update,delete on fan_theories to authenticated;
create policy read on fan_theories for select using (status='approved' or user_id=auth.uid() or is_admin());
create policy submit on fan_theories for insert to authenticated with check (user_id=auth.uid() and status='pending');
create policy moderate on fan_theories for update to authenticated using (is_admin()) with check (is_admin());
create policy remove on fan_theories for delete to authenticated using (is_admin());
