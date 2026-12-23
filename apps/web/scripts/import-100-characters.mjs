
import { createClient } from '@supabase/supabase-js';

const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const TOKEN = process.env.TMDB_TOKEN;
const API = 'https://api.themoviedb.org/3';
const IMAGE = 'https://image.tmdb.org/t/p/w500';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const rawCharacters = `
1|Tony Stark|Iron Man|Robert Downey Jr.|hero|1
2|Steve Rogers|Captain America|Chris Evans|hero|1
3|Thor Odinson|Thor|Chris Hemsworth|hero|1
4|Bruce Banner|Hulk|Mark Ruffalo|hero|1
5|Natasha Romanoff|Black Widow|Scarlett Johansson|hero|1
6|Clint Barton|Hawkeye|Jeremy Renner|hero|1
7|James Rhodes|War Machine|Don Cheadle|hero|1
8|Nick Fury|S.H.I.E.L.D. Director|Samuel L. Jackson|hero|1
9|Phil Coulson|S.H.I.E.L.D. Agent|Clark Gregg|hero|1
10|Maria Hill|S.H.I.E.L.D. Agent|Cobie Smulders|hero|1
11|Peggy Carter|Agent Carter|Hayley Atwell|hero|1
12|Bucky Barnes|Winter Soldier|Sebastian Stan|antihero|1
13|Sam Wilson|Falcon / Captain America|Anthony Mackie|hero|1
14|Wanda Maximoff|Scarlet Witch|Elizabeth Olsen|hero|1
15|Pietro Maximoff|Quicksilver|Aaron Taylor-Johnson|hero|1
16|Vision|Vision|Paul Bettany|hero|1
17|Scott Lang|Ant-Man|Paul Rudd|hero|1
18|Hope van Dyne|Wasp|Evangeline Lilly|hero|1
19|Peter Parker|Spider-Man|Tom Holland|hero|1
20|Stephen Strange|Doctor Strange|Benedict Cumberbatch|hero|1
21|Wong|Sorcerer Supreme|Benedict Wong|hero|1
22|T'Challa|Black Panther|Chadwick Boseman|hero|1
23|Shuri|Black Panther|Letitia Wright|hero|1
24|Okoye|Dora Milaje General|Danai Gurira|hero|1
25|Nakia|Wakandan Spy|Lupita Nyong'o|hero|1
26|M'Baku|Jabari Leader|Winston Duke|hero|1
27|Pepper Potts|Rescue|Gwyneth Paltrow|hero|1
28|Happy Hogan|Stark's Ally|Jon Favreau|hero|1
29|Carol Danvers|Captain Marvel|Brie Larson|hero|1
30|Monica Rambeau|Photon|Teyonah Parris|hero|1
31|Peter Quill|Star-Lord|Chris Pratt|hero|1
32|Gamora|Guardian|Zoe Saldana|hero|1
33|Drax|Destroyer|Dave Bautista|hero|1
34|Rocket|Rocket Raccoon|Bradley Cooper|hero|1
35|Groot|Flora Colossus|Vin Diesel|hero|1
36|Nebula|Guardian|Karen Gillan|antihero|1
37|Mantis|Empath|Pom Klementieff|hero|1
38|Yondu Udonta|Ravager Leader|Michael Rooker|antihero|1
39|Kraglin|Ravager|Sean Gunn|hero|1
40|Adam Warlock|Cosmic Being|Will Poulter|hero|1
41|Valkyrie|King of New Asgard|Tessa Thompson|hero|1
42|Loki|God of Mischief|Tom Hiddleston|antihero|1
43|Odin|All-Father|Anthony Hopkins|hero|1
44|Heimdall|Guardian of Bifrost|Idris Elba|hero|1
45|Jane Foster|Mighty Thor|Natalie Portman|hero|1
46|Thanos|Mad Titan|Josh Brolin|villain|1
47|Ebony Maw|Black Order|Tom Vaughan-Lawlor|villain|1
48|Ultron|Artificial Intelligence|James Spader|villain|1
49|Erik Killmonger|Killmonger|Michael B. Jordan|villain|1
50|Hela|Goddess of Death|Cate Blanchett|villain|1
51|Red Skull|HYDRA Leader|Hugo Weaving|villain|1
52|Obadiah Stane|Iron Monger|Jeff Bridges|villain|1
53|Ivan Vanko|Whiplash|Mickey Rourke|villain|1
54|Aldrich Killian|Extremis|Guy Pearce|villain|1
55|Malekith|Dark Elf|Christopher Eccleston|villain|1
56|Ronan|Accuser|Lee Pace|villain|1
57|Ego|Living Planet|Kurt Russell|villain|1
58|Adrian Toomes|Vulture|Michael Keaton|villain|1
59|Quentin Beck|Mysterio|Jake Gyllenhaal|villain|1
60|Namor|Talokanil King|Tenoch Huerta|antihero|1
61|Matt Murdock|Daredevil|Charlie Cox|hero|4
62|Wilson Fisk|Kingpin|Vincent D'Onofrio|villain|4
63|Frank Castle|Punisher|Jon Bernthal|antihero|4
64|Jessica Jones|Jessica Jones|Krysten Ritter|hero|4
65|Luke Cage|Power Man|Mike Colter|hero|4
66|Danny Rand|Iron Fist|Finn Jones|hero|4
67|Elektra Natchios|Elektra|Elodie Yung|antihero|4
68|Maya Lopez|Echo|Alaqua Cox|hero|1
69|Marc Spector|Moon Knight|Oscar Isaac|hero|1
70|Jennifer Walters|She-Hulk|Tatiana Maslany|hero|1
71|Kamala Khan|Ms. Marvel|Iman Vellani|hero|1
72|Kate Bishop|Hawkeye|Hailee Steinfeld|hero|1
73|Yelena Belova|Black Widow|Florence Pugh|antihero|1
74|Alexei Shostakov|Red Guardian|David Harbour|hero|1
75|John Walker|U.S. Agent|Wyatt Russell|antihero|1
76|Shang-Chi|Master of Kung Fu|Simu Liu|hero|1
77|Xu Xialing|Ten Rings Leader|Meng'er Zhang|hero|1
78|Sersi|Eternal|Gemma Chan|hero|1
79|Ikaris|Eternal|Richard Madden|villain|1
80|Thena|Eternal|Angelina Jolie|hero|1
81|Kingo|Eternal|Kumail Nanjiani|hero|1
82|Phastos|Eternal|Brian Tyree Henry|hero|1
83|Druig|Eternal|Barry Keoghan|hero|1
84|Makkari|Eternal|Lauren Ridloff|hero|1
85|Ajak|Eternal|Salma Hayek|hero|1
86|Sprite|Eternal|Lia McHugh|hero|1
87|Riri Williams|Ironheart|Dominique Thorne|hero|1
88|Cassie Lang|Stature|Kathryn Newton|hero|1
89|America Chavez|Multiverse Traveler|Xochitl Gomez|hero|1
90|Agatha Harkness|Witch|Kathryn Hahn|villain|1
91|Talos|Skrull Leader|Ben Mendelsohn|hero|1
92|Sylvie|Loki Variant|Sophia Di Martino|antihero|1
93|Mobius M. Mobius|TVA Agent|Owen Wilson|hero|1
94|Ravonna Renslayer|TVA Judge|Gugu Mbatha-Raw|villain|1
95|Gorr|God Butcher|Christian Bale|villain|1
96|Wenwu|Mandarin / Ten Rings|Tony Leung Chiu-wai|villain|1
97|Eros|Starfox|Harry Styles|hero|1
98|Trevor Slattery|Actor / Fake Mandarin|Ben Kingsley|hero|1
99|Valentina Allegra de Fontaine|CIA Director|Julia Louis-Dreyfus|villain|1
100|Thaddeus Ross|President / Red Hulk|Harrison Ford|villain|1
`;

const characters = rawCharacters.trim().split('\n').map(line => {
  const [order, name, alias, actor, role_type, universe_id] = line.split('|');
  return {
    order: Number(order),
    name,
    alias,
    actor,
    role_type,
    universe_id: Number(universe_id)
  };
});

function normalize(value = '') {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function tmdb(path) {
  let lastError;

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(`${API}${path}`, {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          accept: 'application/json'
        }
      });

      if (response.status === 429 || response.status >= 500) {
        throw new Error(`TMDB HTTP ${response.status}`);
      }

      if (!response.ok) {
        throw new Error(`TMDB HTTP ${response.status}: ${path}`);
      }

      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < 4) {
        console.log(`TMDB retry ${attempt}/3...`);
        await sleep(attempt * 1500);
      }
    }
  }

  throw lastError;
}

function matchesCharacter(credit, item) {
  const role = normalize(credit.character || '');
  const terms = [item.name, item.alias];

  // Handle some alternate character-credit formats.
  if (item.name === 'Mobius M. Mobius') terms.push('Mobius');
  if (item.name === 'Adrian Toomes') terms.push('Vulture');
  if (item.name === 'Quentin Beck') terms.push('Mysterio');

  return terms.some(term => {
    const normalized = normalize(term);
    return normalized.length >= 4 && role.includes(normalized);
  });
}

async function saveAppearances(item, actorId, versionId, credits, movieMap, seriesMap) {
  let saved = 0;

  for (const credit of credits || []) {
    if (!matchesCharacter(credit, item)) continue;

    const characterName = credit.character || item.name;

    if (credit.media_type === 'movie') {
      const movie = movieMap.get(Number(credit.id));
      if (!movie) continue;

      const { error: castError } = await db
        .from('movie_cast')
        .upsert({
          movie_id: movie.id,
          actor_id: actorId,
          version_id: versionId,
          character_name: characterName,
          billing: credit.order ?? null
        }, { onConflict: 'movie_id,actor_id' });

      if (castError) throw castError;

      const { error: appearanceError } = await db
        .from('character_appearances')
        .upsert({
          version_id: versionId,
          movie_id: movie.id,
          character_name: characterName
        }, { onConflict: 'version_id,movie_id' });

      if (appearanceError) throw appearanceError;
      saved++;
    }

    if (credit.media_type === 'tv') {
      const series = seriesMap.get(Number(credit.id));
      if (!series) continue;

      const { error: castError } = await db
        .from('series_cast')
        .upsert({
          series_id: series.id,
          actor_id: actorId,
          version_id: versionId,
          character_name: characterName,
          billing: credit.order ?? null
        }, { onConflict: 'series_id,actor_id,character_name' });

      if (castError) throw castError;

      const { error: appearanceError } = await db
        .from('series_appearances')
        .upsert({
          version_id: versionId,
          series_id: series.id,
          character_name: characterName
        }, { onConflict: 'version_id,series_id,character_name' });

      if (appearanceError) throw appearanceError;
      saved++;
    }
  }

  return saved;
}

async function main() {
  if (!TOKEN || !process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Missing .env.import variables.');
  }

  console.log('Loading existing movies and TV series...');

  const { data: movies, error: movieError } = await db
    .from('movies')
    .select('id,tmdb_id')
    .not('tmdb_id', 'is', null);

  if (movieError) throw movieError;

  const { data: series, error: seriesError } = await db
    .from('tv_series')
    .select('id,tmdb_id')
    .not('tmdb_id', 'is', null);

  if (seriesError) throw seriesError;

  const movieMap = new Map(movies.map(m => [Number(m.tmdb_id), m]));
  const seriesMap = new Map(series.map(s => [Number(s.tmdb_id), s]));

  console.log(`Database movies: ${movies.length}`);
  console.log(`Database TV series: ${series.length}`);
  console.log(`Characters to process: ${characters.length}`);

  let success = 0;
  let failed = 0;
  let appearanceCount = 0;

  for (const item of characters) {
    try {
      console.log(`\n[${item.order}/100] ${item.name}`);

      // Search for the actor.
      const search = await tmdb(
        `/search/person?query=${encodeURIComponent(item.actor)}`
      );

      const person = search.results?.find(
        p => normalize(p.name) === normalize(item.actor)
      ) || search.results?.[0];

      if (!person) {
        throw new Error(`Actor not found: ${item.actor}`);
      }

      if (normalize(person.name) !== normalize(item.actor)) {
        console.log(`Warning: TMDB matched ${person.name}, not ${item.actor}`);
      }

      // Fetch actor biography, image and credits.
      const details = await tmdb(
        `/person/${person.id}?append_to_response=combined_credits`
      );

      const profilePath = details.profile_path || null;
      const characterImage = profilePath
        ? `${IMAGE}${profilePath}`
        : null;

      // Save actor.
      const { data: actor, error: actorError } = await db
        .from('actors')
        .upsert({
          tmdb_id: person.id,
          name: details.name,
          profile_path: profilePath,
          biography: details.biography || null,
          birthday: details.birthday || null,
          place_of_birth: details.place_of_birth || null
        }, { onConflict: 'tmdb_id' })
        .select('id')
        .single();

      if (actorError) throw actorError;

      // Save character.
      const { data: character, error: characterError } = await db
        .from('characters')
        .upsert({
          name: item.name,
          alias: item.alias,
          image_url: characterImage,
          display_order: item.order
        }, { onConflict: 'name' })
        .select('id')
        .single();

      if (characterError) throw characterError;

      // Save the character's universe-specific version.
      const { data: version, error: versionError } = await db
        .from('character_versions')
        .upsert({
          character_id: character.id,
          universe_id: item.universe_id,
          role_type: item.role_type
        }, { onConflict: 'character_id,universe_id' })
        .select('id')
        .single();

      if (versionError) throw versionError;

      // Match TMDB movie and TV credits against this character.
      const credits = details.combined_credits || {};
      const allCredits = [
        ...(credits.cast || []).filter(c => c.media_type === 'movie'),
        ...(credits.cast || []).filter(c => c.media_type === 'tv')
      ];

      const appearances = await saveAppearances(
        item,
        actor.id,
        version.id,
        allCredits,
        movieMap,
        seriesMap
      );

      appearanceCount += appearances;
      success++;

      console.log(`Saved: ${details.name}`);
      console.log(`Matched appearances: ${appearances}`);
      if (!profilePath) console.log('No TMDB actor profile image available.');

    } catch (error) {
      failed++;
      console.error(`FAILED ${item.name}: ${error.message}`);
    }

    await sleep(500);
  }

  console.log('\n========== IMPORT SUMMARY ==========');
  console.log(`Successful characters: ${success}`);
  console.log(`Failed characters: ${failed}`);
  console.log(`Matched appearances saved: ${appearanceCount}`);
  console.log('====================================');
}

main().catch(error => {
  console.error('IMPORT STOPPED:', error.message);
  process.exitCode = 1;
});
