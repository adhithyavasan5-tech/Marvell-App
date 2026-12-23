import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TMDB_TOKEN } = process.env
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !TMDB_TOKEN) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and TMDB_TOKEN in .env.import')
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
const headers = { Authorization: `Bearer ${TMDB_TOKEN.trim()}`, Accept: 'application/json' }
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const check = result => { if (result.error) throw result.error; return result.data }
const key = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')

// These aliases only merge names already present in TMDB cast credits.
const aliases = new Map()
for (const [canonical, names] of [
  ['Iron Man', ['Tony Stark', 'Iron Man']], ['Captain America', ['Steve Rogers', 'Captain America']],
  ['Winter Soldier', ['Bucky Barnes', 'James Buchanan Barnes', 'Winter Soldier']],
  ['Hulk', ['Bruce Banner', 'Hulk']], ['Black Widow', ['Natasha Romanoff', 'Black Widow']],
  ['Hawkeye', ['Clint Barton', 'Hawkeye']], ['Scarlet Witch', ['Wanda Maximoff', 'Scarlet Witch']],
  ['Falcon', ['Sam Wilson', 'Falcon']], ['Spider-Man', ['Peter Parker', 'Spider-Man']],
  ['Black Panther', ['T’Challa', "T'Challa", 'Black Panther']], ['Doctor Strange', ['Stephen Strange', 'Doctor Strange']],
  ['Star-Lord', ['Peter Quill', 'Star-Lord', 'Star Lord']], ['Ant-Man', ['Scott Lang', 'Ant-Man']],
  ['Wasp', ['Hope van Dyne', 'Hope Pym', 'Wasp']], ['Captain Marvel', ['Carol Danvers', 'Captain Marvel']],
  ['Daredevil', ['Matt Murdock', 'Daredevil']], ['Punisher', ['Frank Castle', 'Punisher']],
  ['Wolverine', ['Logan', 'James Howlett', 'Wolverine']], ['Deadpool', ['Wade Wilson', 'Deadpool']],
  ['Professor X', ['Charles Xavier', 'Professor X']], ['Magneto', ['Erik Lehnsherr', 'Max Eisenhardt', 'Magneto']],
  ['Cyclops', ['Scott Summers', 'Cyclops']], ['Jean Grey', ['Jean Grey', 'Phoenix']],
  ['Mystique', ['Raven Darkhölme', 'Mystique']], ['Venom', ['Eddie Brock', 'Venom']],
  ['Green Goblin', ['Norman Osborn', 'Green Goblin']], ['Doctor Octopus', ['Otto Octavius', 'Doctor Octopus']],
  ['Black Cat', ['Felicia Hardy', 'Black Cat']], ['Kingpin', ['Wilson Fisk', 'Kingpin']],
  ['Loki', ['Loki']], ['Thanos', ['Thanos']], ['Ultron', ['Ultron']], ['Red Skull', ['Johann Schmidt', 'Red Skull']],
  ['Ronan', ['Ronan the Accuser', 'Ronan']], ['Killmonger', ['Erik Killmonger', 'N’Jadaka', "N'Jadaka", 'Killmonger']],
  ['Agatha Harkness', ['Agatha Harkness']], ['Moon Knight', ['Marc Spector', 'Steven Grant', 'Moon Knight']],
  ['Ms. Marvel', ['Kamala Khan', 'Ms. Marvel']], ['Shang-Chi', ['Shang-Chi']], ['She-Hulk', ['Jennifer Walters', 'She-Hulk']],
  ['Miles Morales', ['Miles Morales']], ['Gwen Stacy', ['Gwen Stacy', 'Spider-Gwen']],
  ['Spider-Man 2099', ['Miguel O’Hara', "Miguel O'Hara", 'Spider-Man 2099']],
]) for (const name of names) aliases.set(key(name), canonical)

const alignments = new Map()
for (const [type, names] of [
  ['hero', ['Iron Man','Captain America','Winter Soldier','Hulk','Black Widow','Hawkeye','Scarlet Witch','Falcon','Spider-Man','Black Panther','Doctor Strange','Star-Lord','Ant-Man','Wasp','Captain Marvel','Daredevil','Professor X','Cyclops','Jean Grey','Miles Morales','Gwen Stacy','Shang-Chi','She-Hulk','Ms. Marvel']],
  ['villain', ['Thanos','Ultron','Red Skull','Ronan','Killmonger','Green Goblin','Doctor Octopus','Kingpin','Magneto']],
  ['antihero', ['Deadpool','Punisher','Venom','Wolverine','Loki','Moon Knight','Black Cat']]
]) for (const name of names) alignments.set(key(name), type)

async function tmdb(path) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(`https://api.themoviedb.org/3${path}`, { headers, signal: AbortSignal.timeout(30000) })
    if (response.ok) return response.json()
    if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 4) {
      throw new Error(`TMDB ${response.status}: ${await response.text()}`)
    }
    await delay(Math.min(1500 * 2 ** attempt, 20000))
  }
}

const existing = check(await db.from('characters').select('id,name').limit(10000))
const characterIds = new Map(existing.map(row => [key(row.name), row.id]))
const actorIds = new Map()
const versionIds = new Map()
const nonCharacterRoles = new Set(['himself','herself','themselves','self','uncredited','additional voices','various'])

async function characterVersion(role, universeId) {
  const canonical = aliases.get(key(role)) || role.trim()
  const charKey = key(canonical)
  let characterId = characterIds.get(charKey)
  if (!characterId) {
    const found = check(await db.from('characters').select('id').ilike('name', canonical).limit(1).maybeSingle())
    if (found) characterId = found.id
    else characterId = check(await db.from('characters').insert({ name: canonical }).select('id').single()).id
    characterIds.set(charKey, characterId)
  }
  const versionKey = `${characterId}:${universeId}`
  if (versionIds.has(versionKey)) return { id: versionIds.get(versionKey), canonical }
  const payload = { character_id: characterId, universe_id: universeId }
  const roleType = alignments.get(charKey)
  if (roleType) payload.role_type = roleType
  const version = check(await db.from('character_versions').upsert(payload, { onConflict: 'character_id,universe_id' }).select('id').single())
  versionIds.set(versionKey, version.id)
  return { id: version.id, canonical }
}

async function saveActor(person) {
  if (actorIds.has(person.id)) return actorIds.get(person.id)
  const actor = check(await db.from('actors').upsert({ tmdb_id: person.id, name: person.name, profile_path: person.profile_path }, { onConflict: 'tmdb_id' }).select('id').single())
  actorIds.set(person.id, actor.id)
  return actor.id
}

const movies = check(await db.from('movies').select('id,tmdb_id,universe_id,title').not('tmdb_id', 'is', null).order('id'))
const series = check(await db.from('tv_series').select('id,tmdb_id,universe_id,title').not('tmdb_id', 'is', null).order('id'))
console.log(`TMDB credits: ${movies.length} movies, ${series.length} series`)
let errors = 0

async function importCredits(media, kind) {
  for (const item of media) {
    try {
      const endpoint = kind === 'movie' ? `/movie/${item.tmdb_id}/credits` : `/tv/${item.tmdb_id}/aggregate_credits`
      const credits = await tmdb(endpoint)
      const cast = (credits.cast || []).slice(0, 60)
      for (const person of cast) {
        const roles = kind === 'movie' ? [person.character] : (person.roles || []).map(entry => entry.character)
        const validRoles = [...new Set(roles.map(role => (role || '').trim()).filter(role => role && !nonCharacterRoles.has(key(role))))]
        if (!person.id || !person.name?.trim() || !validRoles.length) continue
        const actorId = await saveActor(person)
        for (const role of validRoles) {
          const version = await characterVersion(role, item.universe_id)
          if (kind === 'movie') {
            check(await db.from('movie_cast').upsert({ movie_id: item.id, actor_id: actorId, version_id: version.id, character_name: role, billing: person.order ?? null },{ onConflict: 'movie_id,actor_id' }))
            check(await db.from('character_appearances').upsert({ version_id: version.id, movie_id: item.id, character_name: role }, { onConflict: 'version_id,movie_id' }))
          } else {
            check(await db.from('series_cast').upsert({ series_id: item.id, actor_id: actorId, version_id: version.id, character_name: role, billing: person.order ?? null }, { onConflict: 'series_id,actor_id,character_name' }))
            check(await db.from('series_appearances').upsert({ version_id: version.id, series_id: item.id, character_name: role }, { onConflict: 'version_id,series_id,character_name' }))
          }
        }
      }
      console.log(`Imported ${kind}: ${item.title} (${cast.length} TMDB credits checked)`)
    } catch (error) {
      errors++
      console.error(`Failed ${kind} ${item.title}: ${error.message}`)
    }
    await delay(250)
  }
}

await importCredits(movies, 'movie')
await importCredits(series, 'tv')
console.log(`Character import complete. Failures: ${errors}. Reruns upsert the same media, actors and character versions.`)
if (errors) process.exitCode = 1
