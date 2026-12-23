
import { createClient } from '@supabase/supabase-js'

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  TMDB_TOKEN
} = process.env

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !TMDB_TOKEN) {
  throw new Error('Missing .env.import credentials')
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const headers = {
  Authorization: `Bearer ${TMDB_TOKEN.trim()}`,
  Accept: 'application/json'
}

async function tmdb(path) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetch(
        `https://api.themoviedb.org/3${path}`,
        { headers, signal: AbortSignal.timeout(30000) }
      )

      if (response.ok) return response.json()

      if (![429, 500, 502, 503, 504].includes(response.status)) {
        throw new Error(`TMDB ${response.status}: ${await response.text()}`)
      }

      if (attempt === 5) throw new Error(`TMDB failed: ${response.status}`)
    } catch (error) {
      if (attempt === 5) throw error
    }

    await sleep(1500 * attempt)
  }
}

function check(result) {
  if (result.error) throw result.error
  return result.data
}

function normalise(value) {
  return value.toLowerCase().replace(/\bfour\b/g, '4').replace(/[^a-z0-9]/g, '')
}

// Curated released Marvel theatrical movie catalogue.
// Add more titles here as the catalogue is expanded.
const MOVIES = [
  ['Iron Man', 2008, 'MCU', 'Iron Man'],
  ['The Incredible Hulk', 2008, 'MCU', 'Hulk'],
  ['Iron Man 2', 2010, 'MCU', 'Iron Man'],
  ['Thor', 2011, 'MCU', 'Thor'],
  ['Captain America: The First Avenger', 2011, 'MCU', 'Captain America'],
  ['The Avengers', 2012, 'MCU', 'Avengers'],
  ['Iron Man 3', 2013, 'MCU', 'Iron Man'],
  ['Thor: The Dark World', 2013, 'MCU', 'Thor'],
  ['Captain America: The Winter Soldier', 2014, 'MCU', 'Captain America'],
  ['Guardians of the Galaxy', 2014, 'MCU', 'Guardians of the Galaxy'],
  ['Avengers: Age of Ultron', 2015, 'MCU', 'Avengers'],
  ['Ant-Man', 2015, 'MCU', 'Ant-Man'],
  ['Captain America: Civil War', 2016, 'MCU', 'Captain America'],
  ['Doctor Strange', 2016, 'MCU', 'Doctor Strange'],
  ['Guardians of the Galaxy Vol. 2', 2017, 'MCU', 'Guardians of the Galaxy'],
  ['Spider-Man: Homecoming', 2017, 'MCU', 'Spider-Man'],
  ['Thor: Ragnarok', 2017, 'MCU', 'Thor'],
  ['Black Panther', 2018, 'MCU', 'Black Panther'],
  ['Avengers: Infinity War', 2018, 'MCU', 'Avengers'],
  ['Ant-Man and the Wasp', 2018, 'MCU', 'Ant-Man'],
  ['Captain Marvel', 2019, 'MCU', 'Captain Marvel'],
  ['Avengers: Endgame', 2019, 'MCU', 'Avengers'],
  ['Spider-Man: Far From Home', 2019, 'MCU', 'Spider-Man'],
  ['Black Widow', 2021, 'MCU', 'Black Widow'],
  ['Shang-Chi and the Legend of the Ten Rings', 2021, 'MCU', 'Shang-Chi'],
  ['Eternals', 2021, 'MCU', 'Eternals'],
  ['Spider-Man: No Way Home', 2021, 'MCU', 'Spider-Man'],
  ['Doctor Strange in the Multiverse of Madness', 2022, 'MCU', 'Doctor Strange'],
  ['Thor: Love and Thunder', 2022, 'MCU', 'Thor'],
  ['Black Panther: Wakanda Forever', 2022, 'MCU', 'Black Panther'],
  ['Ant-Man and the Wasp: Quantumania', 2023, 'MCU', 'Ant-Man'],
  ['Guardians of the Galaxy Vol. 3', 2023, 'MCU', 'Guardians of the Galaxy'],
  ['The Marvels', 2023, 'MCU', 'Captain Marvel'],
  ['Deadpool & Wolverine', 2024, 'MCU', 'X-Men'],
  ['Captain America: Brave New World', 2025, 'MCU', 'Captain America'],
  ['Thunderbolts*', 2025, 'MCU', 'Avengers'],
  ['The Fantastic Four: First Steps', 2025, 'MCU', 'Fantastic Four'],

  ['X-Men', 2000, 'X-Men', 'X-Men'],
  ['X2', 2003, 'X-Men', 'X-Men'],
  ['X-Men: The Last Stand', 2006, 'X-Men', 'X-Men'],
  ['X-Men Origins: Wolverine', 2009, 'X-Men', 'X-Men'],
  ['X-Men: First Class', 2011, 'X-Men', 'X-Men'],
  ['The Wolverine', 2013, 'X-Men', 'X-Men'],
  ['X-Men: Days of Future Past', 2014, 'X-Men', 'X-Men'],
  ['Deadpool', 2016, 'X-Men', 'X-Men'],
  ['X-Men: Apocalypse', 2016, 'X-Men', 'X-Men'],
  ['Logan', 2017, 'X-Men', 'X-Men'],
  ['Deadpool 2', 2018, 'X-Men', 'X-Men'],
  ['Dark Phoenix', 2019, 'X-Men', 'X-Men'],
  ['The New Mutants', 2020, 'X-Men', 'X-Men'],

  ['Spider-Man', 2002, 'Sony Spider-Man', 'Spider-Man'],
  ['Spider-Man 2', 2004, 'Sony Spider-Man', 'Spider-Man'],
  ['Spider-Man 3', 2007, 'Sony Spider-Man', 'Spider-Man'],
  ['The Amazing Spider-Man', 2012, 'Sony Spider-Man', 'Spider-Man'],
  ['The Amazing Spider-Man 2', 2014, 'Sony Spider-Man', 'Spider-Man'],
  ['Venom', 2018, 'Sony Spider-Man', 'Venom'],
  ['Venom: Let There Be Carnage', 2021, 'Sony Spider-Man', 'Venom'],
  ['Morbius', 2022, 'Sony Spider-Man', 'Spider-Man'],
  ['Madame Web', 2024, 'Sony Spider-Man', 'Spider-Man'],
  ['Venom: The Last Dance', 2024, 'Sony Spider-Man', 'Venom'],
  ['Kraven the Hunter', 2024, 'Sony Spider-Man', 'Spider-Man'],
  ['Spider-Man: Into the Spider-Verse', 2018, 'Sony Spider-Man', 'Spider-Man'],
  ['Spider-Man: Across the Spider-Verse', 2023, 'Sony Spider-Man', 'Spider-Man'],

  ['Blade', 1998, 'Marvel Legacy', 'Blade'],
  ['Blade II', 2002, 'Marvel Legacy', 'Blade'],
  ['Blade: Trinity', 2004, 'Marvel Legacy', 'Blade'],
  ['Daredevil', 2003, 'Marvel Legacy', 'Daredevil'],
  ['Elektra', 2005, 'Marvel Legacy', 'Daredevil'],
  ['Fantastic Four', 2005, 'Marvel Legacy', 'Fantastic Four'],
  ['Fantastic Four: Rise of the Silver Surfer', 2007, 'Marvel Legacy', 'Fantastic Four'],
  ['Fantastic Four', 2015, 'Marvel Legacy', 'Fantastic Four'],
  ['The Punisher', 2004, 'Marvel Legacy', 'Punisher'],
  ['Punisher: War Zone', 2008, 'Marvel Legacy', 'Punisher'],
  ['Ghost Rider', 2007, 'Marvel Legacy', 'Ghost Rider'],
  ['Ghost Rider: Spirit of Vengeance', 2011, 'Marvel Legacy', 'Ghost Rider'],
  ['Hulk', 2003, 'Marvel Legacy', 'Hulk']
]

// Curated Marvel TV series catalogue.
const SERIES = [
  ['Agents of S.H.I.E.L.D.', 2013, 'MCU', 'Agents of S.H.I.E.L.D.'],
  ['Agent Carter', 2015, 'MCU', 'Captain America'],
  ['Daredevil', 2015, 'Marvel Television', 'Daredevil'],
  ['Jessica Jones', 2015, 'Marvel Television', 'Jessica Jones'],
  ['Luke Cage', 2016, 'Marvel Television', 'Luke Cage'],
  ['Iron Fist', 2017, 'Marvel Television', 'Iron Fist'],
  ['The Defenders', 2017, 'Marvel Television', 'Defenders'],
  ['The Punisher', 2017, 'Marvel Television', 'Punisher'],
  ['Inhumans', 2017, 'Marvel Television', 'Inhumans'],
  ['Runaways', 2017, 'Marvel Television', 'Runaways'],
  ['Cloak & Dagger', 2018, 'Marvel Television', 'Cloak & Dagger'],
  ['WandaVision', 2021, 'MCU', 'Avengers'],
  ['The Falcon and the Winter Soldier', 2021, 'MCU', 'Captain America'],
  ['Loki', 2021, 'MCU', 'Avengers'],
  ['What If...?', 2021, 'Marvel Animation', 'Avengers'],
  ['Hawkeye', 2021, 'MCU', 'Avengers'],
  ['Moon Knight', 2022, 'MCU', 'Moon Knight'],
  ['Ms. Marvel', 2022, 'MCU', 'Captain Marvel'],
  ['She-Hulk: Attorney at Law', 2022, 'MCU', 'Hulk'],
  ['Secret Invasion', 2023, 'MCU', 'Avengers'],
  ['Echo', 2024, 'MCU', 'Daredevil'],
  ['Agatha All Along', 2024, 'MCU', 'WandaVision'],
  ['Your Friendly Neighborhood Spider-Man', 2025, 'Marvel Animation', 'Spider-Man'],
  ['Daredevil: Born Again', 2025, 'MCU', 'Daredevil'],
  ['Ironheart', 2025, 'MCU', 'Iron Man'],
  ['Eyes of Wakanda', 2025, 'Marvel Animation', 'Black Panther'],
  ['Marvel Zombies', 2025, 'Marvel Animation', 'Avengers'],
  ['Wonder Man', 2026, 'MCU', 'Wonder Man'],
  ['X-Men: The Animated Series', 1992, 'Marvel Animation', 'X-Men'],
  ['X-Men: Evolution', 2000, 'Marvel Animation', 'X-Men'],
  ['Wolverine and the X-Men', 2009, 'Marvel Animation', 'X-Men'],
  ['The Spectacular Spider-Man', 2008, 'Marvel Animation', 'Spider-Man'],
  ['Ultimate Spider-Man', 2012, 'Marvel Animation', 'Spider-Man'],
  ['Avengers Assemble', 2013, 'Marvel Animation', 'Avengers'],
  ['Hulk and the Agents of S.M.A.S.H.', 2013, 'Marvel Animation', 'Hulk'],
  ["Marvel's Spider-Man", 2017, 'Marvel Animation', 'Spider-Man']
]

async function getLabel(table, name) {
  let result = await db.from(table).select('id').eq('name', name).maybeSingle()

  if (result.error) throw result.error
  if (result.data) return result.data.id

  result = await db.from(table).insert({ name }).select('id').single()
  if (result.error) throw result.error

  return result.data.id
}

async function findMovie(title, year) {
  const query = new URLSearchParams({
    query: title,
    year: String(year)
  })

  const data = await tmdb(`/search/movie?${query}`)
  return data.results?.find(movie =>
    normalise(movie.title) === normalise(title) &&
    movie.release_date?.startsWith(String(year))
  )
}

async function findSeries(title, year) {
  const query = new URLSearchParams({
    query: title,
    first_air_date_year: String(year)
  })

  const data = await tmdb(`/search/tv?${query}`)
  return data.results?.find(series =>
    normalise(series.name) === normalise(title) &&
    series.first_air_date?.startsWith(String(year))
  )
}

async function saveActor(person) {
  const actor = check(await db.from('actors').upsert({
    tmdb_id: person.id,
    name: person.name,
    profile_path: person.profile_path
  }, {
    onConflict: 'tmdb_id'
  }).select('id').single())

  return actor.id
}

async function importMovie(item) {
  const [title, year, universe, franchise] = item

  console.log(`\nMovie: ${title}`)

  const hit = await findMovie(title, year)

  if (!hit) {
    console.log(`Not found on TMDB: ${title}`)
    return
  }

  const details = await tmdb(
    `/movie/${hit.id}?append_to_response=credits,videos`
  )

  const universeId = await getLabel('universes', universe)
  const franchiseId = await getLabel('franchises', franchise)

  const { data: old, error } = await db
    .from('movies')
    .select('id')
    .or(`tmdb_id.eq.${details.id},and(title.eq.${title},release_date.eq.${details.release_date})`)
    .limit(1)
    .maybeSingle()

  if (error) throw error

  const payload = {
    tmdb_id: details.id,
    title: details.title,
    release_date: details.release_date || null,
    runtime_min: details.runtime || null,
    synopsis: details.overview || null,
    universe_id: universeId,
    franchise_id: franchiseId,
    poster_path: details.poster_path,
    backdrop_path: details.backdrop_path,
    genres: details.genres?.map(g => g.name) || [],
    director: details.credits?.crew?.find(p => p.job === 'Director')?.name || null,
    writers: [...new Set(
      (details.credits?.crew || [])
        .filter(p => ['Writer', 'Screenplay', 'Story'].includes(p.job))
        .map(p => p.name)
    )],
    trailer_key: details.videos?.results?.find(
      v => v.site === 'YouTube' && v.type === 'Trailer'
    )?.key || null
  }

  let movieId

  if (old) {
    movieId = old.id
    check(await db.from('movies').update(payload).eq('id', movieId))
  } else {
    const inserted = check(await db.from('movies').insert(payload).select('id').single())
    movieId = inserted.id
  }

  for (const person of (details.credits?.cast || []).slice(0, 20)) {
    const actorId = await saveActor(person)

    check(await db.from('movie_cast').upsert({
      movie_id: movieId,
      actor_id: actorId,
      character_name: person.character || 'Unknown',
      billing: person.order
    }, { onConflict: 'movie_id,actor_id,character_name' }))
  }

  console.log(`Imported movie: ${title}`)
}

async function importSeries(item) {
  const [title, year, universe, franchise] = item

  console.log(`\nSeries: ${title}`)

  const hit = await findSeries(title, year)

  if (!hit) {
    console.log(`Not found on TMDB: ${title}`)
    return
  }

  const details = await tmdb(
    `/tv/${hit.id}?append_to_response=credits,videos`
  )

  const universeId = await getLabel('universes', universe)
  const franchiseId = await getLabel('franchises', franchise)

  const { data: old, error } = await db
    .from('tv_series')
    .select('id')
    .eq('tmdb_id', details.id)
    .maybeSingle()

  if (error) throw error

  const payload = {
    tmdb_id: details.id,
    title: details.name,
    first_air_date: details.first_air_date || null,
    last_air_date: details.last_air_date || null,
    synopsis: details.overview || null,
    poster_path: details.poster_path,
    backdrop_path: details.backdrop_path,
    genres: details.genres?.map(g => g.name) || [],
    creator: details.created_by?.map(p => p.name).join(', ') || null,
    trailer_key: details.videos?.results?.find(
      v => v.site === 'YouTube' && v.type === 'Trailer'
    )?.key || null,
    universe_id: universeId,
    franchise_id: franchiseId,
    number_of_seasons: details.number_of_seasons,
    number_of_episodes: details.number_of_episodes,
    status: details.status
  }

  let seriesId

  if (old) {
    seriesId = old.id
    check(await db.from('tv_series').update(payload).eq('id', seriesId))
  } else {
    const inserted = check(
      await db.from('tv_series').insert(payload).select('id').single()
    )
    seriesId = inserted.id
  }

  for (const person of (details.credits?.cast || []).slice(0, 20)) {
    const actorId = await saveActor(person)

    check(await db.from('series_cast').upsert({
      series_id: seriesId,
      actor_id: actorId,
      character_name: person.character || 'Unknown',
      billing: person.order
    }, {
      onConflict: 'series_id,actor_id,character_name'
    }))
  }

  console.log(`Imported series: ${title}`)
}

async function main() {
  console.log('Starting Marvel catalogue import...')

  let failed = 0

  for (const movie of MOVIES) {
    try {
      await importMovie(movie)
    } catch (error) {
      failed++
      console.error(`Movie error: ${movie[0]}: ${error.message}`)
    }
    await sleep(300)
  }

  for (const series of SERIES) {
    try {
      await importSeries(series)
    } catch (error) {
      failed++
      console.error(`Series error: ${series[0]}: ${error.message}`)
    }
    await sleep(300)
  }

  console.log('\nMarvel catalogue import finished.')
  console.log('Movies in input list:', MOVIES.length)
  console.log('Series in input list:', SERIES.length)
  console.log('Failed items:', failed)
  console.log('Check Supabase before running again.')
}

main().catch(error => {
  console.error('Import stopped:', error)
  process.exitCode = 1
})
