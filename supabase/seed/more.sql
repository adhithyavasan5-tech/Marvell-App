insert into franchises(name) values ('Ant-Man'),('Black Panther'),('Black Widow'),('Doctor Strange'),('Guardians of the Galaxy'),('Thor'),('Captain America') on conflict do nothing;
insert into movies(title,release_date,universe_id,franchise_id)
select t,d::date,(select id from universes where name='MCU'),f.id from (values
('Ant-Man','2015-07-17','Ant-Man'),('Black Panther','2018-02-16','Black Panther'),('Black Widow','2021-07-09','Black Widow'),
('Doctor Strange','2016-11-04','Doctor Strange'),('Doctor Strange in the Multiverse of Madness','2022-05-06','Doctor Strange'),
('Guardians of the Galaxy','2014-08-01','Guardians of the Galaxy'),('Thor','2011-05-06','Thor'),('Captain America: The First Avenger','2011-07-22','Captain America')
) v(t,d,fr) join franchises f on f.name=v.fr on conflict do nothing;
