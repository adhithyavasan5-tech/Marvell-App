update movie_cast mc set version_id=v.id from movies m, character_versions v, characters c
where mc.movie_id=m.id and v.universe_id=m.universe_id and c.id=v.character_id and
((c.name='Iron Man' and mc.character_name ilike '%Tony Stark%') or (c.name='Captain America' and mc.character_name ilike '%Steve Rogers%'));
