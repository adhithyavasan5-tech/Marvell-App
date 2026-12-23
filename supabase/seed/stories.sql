update character_versions v set
 origin='Tony Stark, a billionaire weapons manufacturer, is wounded and captured by terrorists while demonstrating weapons in Afghanistan. Shrapnel near his heart is held back by an electromagnet. Forced to build a weapon, he instead builds a crude armoured suit and escapes, then returns home determined to stop his company''s weapons reaching the wrong hands.',
 main_story='After revealing his identity at the end of Iron Man (2008), Tony is recruited into the Avengers Initiative. In The Avengers (2012) he fights alongside Captain America, Thor, Hulk, Black Widow and Hawkeye against Loki''s invasion of New York.'
from characters c, universes u where c.id=v.character_id and u.id=v.universe_id and c.name='Iron Man' and u.name='MCU';
update character_versions v set
 origin='Steve Rogers is a frail young man from Brooklyn who keeps trying to enlist in the Second World War. He is chosen for an experimental programme, and the Super Soldier Serum turns him into a peak-human soldier.',
 main_story='In Captain America: The First Avenger (2011) he leads missions against Hydra and its leader, the Red Skull, before being frozen in ice after crashing a plane. He wakes decades later and, in The Avengers (2012), joins the team against Loki.'
from characters c, universes u where c.id=v.character_id and u.id=v.universe_id and c.name='Captain America' and u.name='MCU';
