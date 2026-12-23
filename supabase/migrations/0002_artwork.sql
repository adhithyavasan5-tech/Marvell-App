alter table movies add poster_path text, add backdrop_path text, add genres text[], add director text, add writers text[], add trailer_key text;
alter table actors add tmdb_id int unique, add profile_path text;
alter table movie_cast drop constraint movie_cast_pkey;
alter table movie_cast alter version_id drop not null, add character_name text, add billing int, add primary key(movie_id,actor_id);
create table favourite_movies(user_id uuid references auth.users on delete cascade, movie_id bigint references movies on delete cascade, primary key(user_id,movie_id));
alter table favourite_movies enable row level security;
grant select,insert,delete on favourite_movies to authenticated;
create policy own on favourite_movies for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
grant select,insert,update on movies,actors,movie_cast to service_role;
