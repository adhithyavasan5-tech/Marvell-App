insert into universes(name) values ('MCU'),('X-Men'),('Sony Spider-Man');
insert into franchises(name) values ('Iron Man'),('Avengers'),('X-Men'),('Spider-Man');
insert into movies(title,release_date,runtime_min,universe_id,franchise_id) values
('Iron Man','2008-05-02',126,1,1),('The Avengers','2012-05-04',143,1,2),('X-Men','2000-07-14',104,2,3),('Spider-Man','2002-05-03',121,3,4);
insert into characters(name) values ('Iron Man');
insert into knowledge_chunks(title,content,category,universe_id,movie_id,character_id,verified) values
('Iron Man origin (MCU)','Tony Stark, a weapons maker, is taken captive and builds an armoured suit to escape. Back home he refines it and becomes Iron Man.','origin',1,1,1,true);
