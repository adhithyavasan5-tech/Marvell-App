
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TMDB_TOKEN } = process.env

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !TMDB_TOKEN) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and TMDB_TOKEN')
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// TMDB requests with automatic retry
const tmdb = async (p) => {
  const maxAttempts = 5

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(
        `https://api.themoviedb.org/3${p}`,
        {
          headers: {
            Authorization: `Bearer ${TMDB_TOKEN.trim()}`,
            Accept: 'application/json'
          },
          signal: AbortSignal.timeout(30000)
        }
      )

      if (response.ok) return await response.json()

      if (![429, 500, 502, 503, 504].includes(response.status)) {
        throw new Error(`TMDB ${response.status}: ${await response.text()}`)
      }

      if (attempt === maxAttempts) {
        throw new Error(`TMDB request failed after ${maxAttempts} attempts: ${response.status}`)
      }

      const retryAfter = Number(response.headers.get('retry-after'))
      const delay = retryAfter > 0
        ? Math.min(retryAfter * 1000, 60000)
        : Math.min(2000 * 2 ** (attempt - 1), 30000)

      console.log(`TMDB HTTP ${response.status}. Retrying in ${delay / 1000}s...`)
      await sleep(delay)

    } catch (error) {
      if (error.message.startsWith('TMDB ')) throw error

      if (attempt === maxAttempts) {
        throw new Error(`TMDB network request failed after ${maxAttempts} attempts: ${error.message}`)
      }

      const delay = Math.min(2000 * 2 ** (attempt - 1), 30000)
      console.log(`Network interruption. Retry ${attempt}/${maxAttempts} in ${delay / 1000}s...`)
      await sleep(delay)
    }
  }
}

const ok = result => {
  if (result.error) throw result.error
  return result.data
}

const movies = ok(
  await db.from('movies').select('id,title,release_date').order('id')
)

console.log(`Found ${movies.length} movies to process.`)

for (const movie of movies) {
  try {
    console.log(`\nProcessing: ${movie.title}`)

    const year = movie.release_date?.slice(0, 4)

    const search = await tmdb(
      `/search/movie?query=${encodeURIComponent(movie.title)}&primary_release_year=${year || ''}`
    )

    const hit = search.results?.find(
      result => result.title === movie.title
    )

    if (!hit) {
      console.warn(`No exact TMDB match: ${movie.title}`)
      continue
    }

    const details = await tmdb(
      `/movie/${hit.id}?append_to_response=credits,videos`
    )

    ok(
      await db.from('movies').update({
        tmdb_id: details.id,
        poster_path: details.poster_path,
        backdrop_path: details.backdrop_path,
        synopsis: details.overview,
        runtime_min: details.runtime,
        genres: details.genres.map(genre => genre.name),
        director: details.credits.crew.find(
          person => person.job === 'Director'
        )?.name,
        writers: [...new Set(
          details.credits.crew
            .filter(person => ['Writer', 'Screenplay'].includes(person.job))
            .map(person => person.name)
        )],
        trailer_key: details.videos.results.find(
          video => video.site === 'YouTube' && video.type === 'Trailer'
        )?.key ?? null
      }).eq('id', movie.id)
    )

    for (const cast of details.credits.cast.slice(0, 12)) {
      const actor = ok(
        await db.from('actors').upsert({
          tmdb_id: cast.id,
          name: cast.name,
          profile_path: cast.profile_path
        }, {
          onConflict: 'tmdb_id'
        }).select('id').single()
      )

      ok(
        await db.from('movie_cast').upsert({
          movie_id: movie.id,
          actor_id: actor.id,
          character_name: cast.character,
          billing: cast.order
        }, {
          onConflict: 'movie_id,actor_id,character_name'
        })
      )
    }

    console.log(`Successfully imported: ${movie.title}`)

    // Avoid sending requests too quickly
    await sleep(500)

  } catch (error) {
    console.error(`Failed: ${movie.title}`)
    console.error(error.message)
    throw error
  }
}

console.log('\nTMDB import completed.')
