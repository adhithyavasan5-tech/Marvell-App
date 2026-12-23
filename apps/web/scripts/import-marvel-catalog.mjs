
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TMDB_TOKEN } = process.env

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !TMDB_TOKEN) {
  throw new Error('Missing .env.import values')
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

const headers = {
  Authorization: `Bearer ${TMDB_TOKEN.trim()}`,
  Accept: 'application/json'
}

async function tmdb(path) {
  const response = await fetch(`https://api.themoviedb.org/3${path}`, { headers })
  if (!response.ok) throw new Error(`TMDB error: ${response.status}`)
  return response.json()
}

const search = await tmdb('/search/keyword?query=Marvel%20Comics')

const candidates = new Map()

for (const keyword of search.results) {
  if (!/marvel/i.test(keyword.name)) continue

  const data = await tmdb(
    `/discover/movie?with_keywords=${keyword.id}&primary_release_date.lte=2026-12-22&page=1`
  )

  for (const movie of data.results) {
    if (movie.release_date) candidates.set(movie.id, movie)
  }
}

const { data: existing, error } = await db
  .from('movies')
  .select('tmdb_id')

if (error) throw error

const existingIds = new Set(existing.map(m => m.tmdb_id).filter(Boolean))

console.log('\n--- MARVEL MOVIE DRY RUN ---')

for (const movie of [...candidates.values()].sort(
  (a, b) => a.release_date.localeCompare(b.release_date)
)) {
  console.log(
    `${existingIds.has(movie.id) ? 'EXISTS' : 'NEW'} | ${movie.release_date} | ${movie.title} | ${movie.id}`
  )
}

console.log('\nExisting movies:', existingIds.size)
console.log('Candidates:', candidates.size)
console.log('DRY RUN COMPLETE - No database changes made.')
