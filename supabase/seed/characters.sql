insert into characters(name) values ('Iron Man'),('Captain America') on conflict do nothing;
insert into character_versions(character_id,universe_id,biography,origin,strength,speed,durability,intelligence,combat_skills,strengths,weaknesses,teams)
select c.id,u.id,v.bio,v.origin,v.str,v.spd,v.dur,v.iq,v.cmb,v.pro,v.con,array['Avengers'] from (values
('Iron Man','Inventor Tony Stark, who fights in armour of his own design.','Builds his first suit to escape captivity.','Greatly increased by the armour','Flies using the armour','High in armour, ordinary human without it','Genius engineer','Repulsors and suit targeting','Invention and adaptability','Depends on his technology'),
('Captain America','Steve Rogers, a soldier from the Second World War.','Volunteers for the Super Soldier Serum.','Peak human and beyond','Much faster than an ordinary person','Very resilient, heals quickly','Skilled tactician','Hand-to-hand and shield fighting','Leadership and resolve','Physically vulnerable to heavy weapons')
) v(name,bio,origin,str,spd,dur,iq,cmb,pro,con) join characters c on c.name=v.name join universes u on u.name='MCU' on conflict do nothing;
insert into character_powers(version_id,name)
select v.id,x.p from (values ('Iron Man','Powered armour'),('Iron Man','Repulsor blasts'),('Captain America','Enhanced physiology'),('Captain America','Vibranium shield')) x(h,p)
join characters c on c.name=x.h join character_versions v on v.character_id=c.id;
insert into character_appearances(version_id,movie_id,look)
select v.id,m.id,x.look from (values
('Iron Man','Iron Man','The rough grey Mark I, later the red and gold Mark III.'),
('Iron Man','The Avengers','The Mark VI, then the Mark VII.'),
('Captain America','Captain America: The First Avenger','Wartime combat uniform and round shield.'),
('Captain America','The Avengers','A brighter, modern star and stripes suit.')
) x(h,f,look) join characters c on c.name=x.h join character_versions v on v.character_id=c.id join movies m on m.title=x.f and m.universe_id=v.universe_id on conflict do nothing;
insert into character_relationships(a,b,kind)
select x.id,y.id,'Teammate' from character_versions x join character_versions y on x.id<>y.id and x.universe_id=y.universe_id on conflict do nothing;
