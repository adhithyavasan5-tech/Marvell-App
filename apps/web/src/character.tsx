import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { db } from './db'
import { imageUrl } from './image-url'
import { Status, useQuery } from './discover'

const VERSION_BASE_SELECT =
  'id,character_id,universe_id,biography,origin,role_type,universes(name),character_appearances(version_id,movie_id,look,character_name,cutout_url,movies(id,title,release_date,poster_path,backdrop_path)),series_appearances(version_id,series_id,character_name,tv_series(id,title,first_air_date,poster_path,backdrop_path)),movie_cast(movie_id,actor_id,version_id,character_name,billing,actors(id,name,profile_path,biography,birthday,place_of_birth)),series_cast(series_id,actor_id,version_id,character_name,billing,actors(id,name,profile_path,biography,birthday,place_of_birth))'

const isMissingRelation = (code?: string) => code === '42703' || code === 'PGRST200' || code === 'PGRST205'

async function loadCharacter(id: string) {
  const current = await db.from('characters').select(`id,name,alias,story,image_url,display_order,character_versions(*,${VERSION_BASE_SELECT})`).eq('id', id).maybeSingle()
  if (!current.error || !isMissingRelation(current.error.code)) return current

  const selectLegacy =
    'id,name,alias,story,image_url,display_order,character_versions(*,universes(name),character_appearances(version_id,movie_id,look,cutout_url,movies(id,title,release_date,poster_path,backdrop_path)),movie_cast(movie_id,actor_id,version_id,character_name,actors(id,name,profile_path,biography,birthday,place_of_birth)))'

  const legacy = await db.from('characters').select(selectLegacy).eq('id', id).maybeSingle()
  if (legacy.error || !legacy.data) return legacy
  return {
    ...legacy,
    data: {
      ...legacy.data,
      character_versions: (legacy.data.character_versions ?? []).map((v: any) => ({
        ...v,
        role_type: v.role_type ?? null,
        series_appearances: [],
        series_cast: []
      }))
    }
  }
}

async function loadCharacterImages(characterId: string | number) {
  return db
    .from('character_images')
    .select('image_url, alt, display_order')
    .eq('character_id', characterId)
    .order('display_order', { ascending: true })
}

async function loadCharacterStories(characterId: string | number, universeId?: number | null) {
  let query = db
    .from('knowledge_chunks')
    .select('id,title,content,category,character_id,universe_id,verified')
    .eq('character_id', characterId)
    .eq('verified', true)
    .order('id', { ascending: true })
  if (universeId != null) query = query.eq('universe_id', universeId)
  return query
}

const none = () => Promise.resolve({ data: null, error: null })
const sameId = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b)
const cleanText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const storyParagraphs = (value: unknown) => cleanText(value)
  .replace(/<br\s*\/?>/gi, '\n\n')
  .replace(/<\/(?:p|div|li)\s*>/gi, '\n\n')
  .replace(/<[^>]*>/g, '')
  .split(/\n\s*\n/)
  .map(paragraph => paragraph.trim())
  .filter(Boolean)

const stableOrderHash = (value: string) => {
  let hash = 14695981039346656037n
  for (const char of value) hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0)!)) * 1099511628211n)
  return hash
}

const photo = (p: string) => `https://image.tmdb.org/t/p/w342${p}`

const imageKey = (src: string) => {
  try {
    return new URL(src).pathname.split('/').at(-1) || src
  } catch {
    return src
  }
}

type GalleryItem = {
  src: string
  caption: string
  fit: 'portrait' | 'landscape'
}

export function Character() {
  const { id } = useParams()
  const [i, setI] = useState(0)
  const [galleryIndex, setGalleryIndex] = useState(0)
  const [failedGalleryImages, setFailedGalleryImages] = useState<Set<string>>(() => new Set())
  const [isDragging, setIsDragging] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const dragState = useRef<{ active: boolean; pointerId: number | null; startX: number; startScrollLeft: number }>({
    active: false,
    pointerId: null,
    startX: 0,
    startScrollLeft: 0
  })

  useEffect(() => {
    setI(0)
    setGalleryIndex(0)
    if (rail.current) rail.current.scrollLeft = 0
  }, [id])

  const s = useQuery(() => (id ? loadCharacter(id) : none()), [id])
  const character = s.data && sameId(s.data.id, id) ? s.data : null
  const versions = (character?.character_versions ?? [])
    .filter((ver: any) => sameId(ver.character_id, character?.id))
    .sort((a: any, b: any) => (a.id ?? 0) - (b.id ?? 0))
  const v = versions[i] ?? versions[0]

  useEffect(() => {
    setGalleryIndex(0)
    if (rail.current) rail.current.scrollLeft = 0
  }, [v?.id])

  const chunksQuery = useQuery(
    () => (character?.id != null ? loadCharacterStories(character.id, v?.universe_id ?? null) : none()),
    [character?.id, v?.universe_id]
  )

  const characterImagesQuery = useQuery(
    () => (character?.id != null ? loadCharacterImages(character.id) : none()),
    [character?.id]
  )

  if (s.loading || s.error) return <Status s={s} />
  if (!character) return <p>Character not found.</p>
  if (!v) {
    return (
      <div className="character-detail">
        <header className="character-hero-card">
          {character.image_url && (
            <div className="character-hero-media">
              <img src={character.image_url} alt={character.name} />
            </div>
          )}
          <div className="character-hero-info">
            <h1 className="character-hero-name">{character.name}</h1>
            {character.alias && <p className="character-hero-alias">{character.alias}</p>}
          </div>
        </header>
        <div className="character-stories-grid">
          <section className="about character-story">
            <h2>{character.name} – Character Story</h2>
            {storyParagraphs(character.story).length > 0
              ? storyParagraphs(character.story).map((paragraph, index) => <p key={index}>{paragraph}</p>)
              : <p>Story coming soon</p>}
          </section>
          <section className="about actor-story">
            <h2>Actor Story</h2>
            <p>No credited actor information available.</p>
          </section>
        </div>
      </div>
    )
  }

  // Strictly validate actor credits against this exact character_version id and actor_id.
  const verifiedMovieCredits = (v.movie_cast ?? []).filter(
    (c: any) => sameId(c.version_id, v.id) && c.actors && sameId(c.actors.id, c.actor_id)
  )
  const verifiedSeriesCredits = (v.series_cast ?? []).filter(
    (c: any) => sameId(c.version_id, v.id) && c.actors && sameId(c.actors.id, c.actor_id)
  )
  const allVerifiedCredits = [...verifiedMovieCredits, ...verifiedSeriesCredits]

  const actorRecords = [
    ...new Map(allVerifiedCredits.map((c: any) => [String(c.actors.id), c.actors])).values()
  ]

  // Build billing maps strictly from this character's credited movies & series so primary appearances appear first.
  const movieBilling = new Map<string, { billing: number; characterName: string }>()
  for (const c of verifiedMovieCredits) {
    const key = String(c.movie_id)
    const billing = typeof c.billing === 'number' ? c.billing : 999
    const prev = movieBilling.get(key)
    if (!prev || billing < prev.billing) {
      movieBilling.set(key, { billing, characterName: c.character_name || '' })
    }
  }

  const seriesBilling = new Map<string, { billing: number; characterName: string }>()
  for (const c of verifiedSeriesCredits) {
    const key = String(c.series_id)
    const billing = typeof c.billing === 'number' ? c.billing : 999
    const prev = seriesBilling.get(key)
    if (!prev || billing < prev.billing) {
      seriesBilling.set(key, { billing, characterName: c.character_name || '' })
    }
  }

  const namePhrases = [character.name, character.alias]
    .filter(Boolean)
    .flatMap((text: string) => text.toLowerCase().split(/\s*\/\s*/))
    .map((phrase: string) => phrase.trim())
    .filter((phrase: string) => phrase.length >= 3)

  const titleMatchesCharacter = (title: string) => {
    const normalized = title.toLowerCase()
    return namePhrases.some((phrase: string) => {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(normalized)
    })
  }

  const journey = [
    ...(v.character_appearances ?? [])
      .filter((a: any) => sameId(a.version_id, v.id) && a.movies)
      .map((a: any) => {
        const meta = movieBilling.get(String(a.movie_id ?? a.movies.id))
        const title = a.movies.title || ''
        return {
          kind: 'Movie',
          id: a.movies.id,
          title,
          date: a.movies.release_date || '',
          poster_path: a.movies.poster_path,
          backdrop_path: a.movies.backdrop_path,
          cutout_url: a.cutout_url,
          billing: meta?.billing ?? 999,
          characterName: meta?.characterName || a.character_name || '',
          isTitleMatch: titleMatchesCharacter(title)
        }
      }),
    ...(v.series_appearances ?? [])
      .filter((a: any) => sameId(a.version_id, v.id) && a.tv_series)
      .map((a: any) => {
        const meta = seriesBilling.get(String(a.series_id ?? a.tv_series.id))
        const title = a.tv_series.title || ''
        return {
          kind: 'Series',
          id: a.tv_series.id,
          title,
          date: a.tv_series.first_air_date || '',
          poster_path: a.tv_series.poster_path,
          backdrop_path: a.tv_series.backdrop_path,
          cutout_url: null,
          billing: meta?.billing ?? 999,
          characterName: meta?.characterName || a.character_name || '',
          isTitleMatch: titleMatchesCharacter(title)
        }
      })
  ].sort((a: any, b: any) => {
    const aUncredited = /uncredited|archive footage/i.test(a.characterName) ? 1 : 0
    const bUncredited = /uncredited|archive footage/i.test(b.characterName) ? 1 : 0
    if (aUncredited !== bUncredited) return aUncredited - bUncredited
    if (a.isTitleMatch !== b.isTitleMatch) return a.isTitleMatch ? -1 : 1
    if (a.billing !== b.billing) return a.billing - b.billing
    return a.date.localeCompare(b.date)
  })

  // Prefer all stored character images, then fill remaining slots from verified character/actor appearances.
  const candidates: GalleryItem[] = []
  for (const image of characterImagesQuery.data ?? []) {
    if (image.image_url) candidates.push({ src: image.image_url, caption: image.alt || character.name, fit: 'portrait' })
  }
  if (character.image_url) {
    candidates.push({
      src: character.image_url,
      caption: character.alias ? `${character.name} (${character.alias})` : character.name,
      fit: 'portrait'
    })
  }
  for (const actor of actorRecords) {
    if (actor.profile_path) {
      candidates.push({
        src: imageUrl(actor.profile_path, 'w500'),
        caption: `${actor.name} as ${character.name}`,
        fit: 'portrait'
      })
    }
  }
  // Prefer character cutouts and landscape movie/series backdrops first, then posters to fill up to 5 unique images.
  for (const appearance of journey) {
    if (appearance.cutout_url) {
      candidates.push({ src: appearance.cutout_url, caption: `${character.name} in ${appearance.title}`, fit: 'portrait' })
    }
    if (appearance.backdrop_path) {
      candidates.push({
        src: imageUrl(appearance.backdrop_path, 'w1280'),
        caption: `${character.name} in ${appearance.title}`,
        fit: 'landscape'
      })
    }
  }
  for (const appearance of journey) {
    if (appearance.poster_path) {
      candidates.push({
        src: imageUrl(appearance.poster_path, 'w780'),
        caption: `${appearance.title} ${appearance.kind.toLowerCase()} poster`,
        fit: 'portrait'
      })
    }
  }

  const seenImages = new Set<string>()
  const gallery = candidates
    .filter(image => {
      const key = imageKey(image.src)
      if (!key || seenImages.has(key)) return false
      seenImages.add(key)
      return true
    })
    .slice(0, 5)

  const actorFallbackPhoto = actorRecords.find((x: any) => x.profile_path)?.profile_path
  const leadSrc = character.image_url || (actorFallbackPhoto ? `https://image.tmdb.org/t/p/w500${actorFallbackPhoto}` : gallery[0]?.src || null)

  // Character story strictly uses character-owned DB fields and verified knowledge_chunks for this exact character_id.
  const verifiedChunks = (chunksQuery.data ?? []).filter(
    (chunk: any) => sameId(chunk.character_id, character.id) && chunk.verified === true && cleanText(chunk.content)
  )
  const characterStoryParagraphs: string[] = []
  const seenStoryText = new Set<string>()
  const addStoryParagraph = (raw: unknown) => {
    const text = cleanText(raw)
    if (!text) return
    const normalized = text.toLowerCase()
    if (seenStoryText.has(normalized)) return
    seenStoryText.add(normalized)
    characterStoryParagraphs.push(text)
  }
  for (const paragraph of storyParagraphs(character.story)) addStoryParagraph(paragraph)
  addStoryParagraph(v.biography)
  addStoryParagraph(v.origin)
  addStoryParagraph(v.main_story)
  for (const chunk of verifiedChunks) addStoryParagraph(chunk.content)

  const clampIndex = (index: number) => Math.max(0, Math.min(Math.max(0, gallery.length - 1), index))

  const goToSlide = (index: number) => {
    const track = rail.current
    if (!track || !gallery.length) return
    const target = clampIndex(index)
    track.scrollTo({ left: target * track.clientWidth, behavior: 'smooth' })
    setGalleryIndex(target)
  }

  const updateSlide = () => {
    const track = rail.current
    if (!track || !track.clientWidth) return
    const next = clampIndex(Math.round(track.scrollLeft / track.clientWidth))
    setGalleryIndex(next)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || gallery.length <= 1) return
    const track = rail.current
    if (!track) return
    dragState.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: track.scrollLeft
    }
    track.setPointerCapture(event.pointerId)
    setIsDragging(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || dragState.current.pointerId !== event.pointerId) return
    const track = rail.current
    if (!track) return
    track.scrollLeft = dragState.current.startScrollLeft - (event.clientX - dragState.current.startX)
  }

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || dragState.current.pointerId !== event.pointerId) return
    const track = rail.current
    dragState.current.active = false
    dragState.current.pointerId = null
    setIsDragging(false)
    if (!track || !track.clientWidth) return
    if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId)
    const deltaX = event.clientX - dragState.current.startX
    const current = Math.round(dragState.current.startScrollLeft / track.clientWidth)
    const threshold = Math.min(80, track.clientWidth * 0.12)
    let target = Math.round(track.scrollLeft / track.clientWidth)
    if (deltaX <= -threshold && target === current) target = current + 1
    if (deltaX >= threshold && target === current) target = current - 1
    goToSlide(target)
  }

  const handleCarouselKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goToSlide(galleryIndex - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goToSlide(galleryIndex + 1)
    }
  }

  return (
    <div className="character-detail">
      <header className="character-hero-card">
        {leadSrc && (
          <div className="character-hero-media">
            <img src={leadSrc} alt={character.name} />
          </div>
        )}
        <div className="character-hero-info">
          <p className="character-hero-kicker">
            {v.universes?.name}
            {v.role_type ? ` · ${v.role_type}` : ''}
          </p>
          <h1 className="character-hero-name">{character.name}</h1>
          {character.alias && <p className="character-hero-alias">{character.alias}</p>}
          {actorRecords.length > 0 && (
            <p className="character-hero-actor">
              Portrayed by {actorRecords.map((a: any) => a.name).join(', ')}
            </p>
          )}
          {versions.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {versions.map((x: any, n: number) => (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={n === i}
                  className={`chip ${n === i ? 'on' : ''}`}
                  onClick={() => setI(n)}
                >
                  {x.universes?.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="character-stories-grid">
        <section className="about character-story" aria-labelledby="character-story-heading">
          <h2 id="character-story-heading">{character.name} – Character Story</h2>
          {characterStoryParagraphs.length > 0 ? (
            characterStoryParagraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)
          ) : (
            <p>Story coming soon</p>
          )}
        </section>

        <section className="about actor-story" aria-labelledby="actor-story-heading">
          {actorRecords.length > 0 ? (
            actorRecords.map((actor: any) => {
              const credits = allVerifiedCredits.filter((credit: any) => sameId(credit.actor_id, actor.id))
              const creditNames = [...new Set(credits.map((credit: any) => cleanText(credit.character_name)).filter(Boolean))]
              const actorBio = cleanText(actor.biography)
              const actorMeta = [actor.birthday, actor.place_of_birth].filter(Boolean).join(' · ')
              return (
                <article key={actor.id} className="actor-story-entry">
                  <h2 id={actor === actorRecords[0] ? 'actor-story-heading' : undefined}>{actor.name} – Actor Story</h2>
                  {actorMeta && <p className="actor-story-meta">{actorMeta}</p>}
                  <p>{actorBio || 'Actor biography unavailable'}</p>
                  {creditNames.length > 0 && (
                    <p className="actor-story-credit">
                      Marvel credits list {actor.name} as {creditNames.join(', ')}.
                    </p>
                  )}
                </article>
              )
            })
          ) : (
            <>
              <h2 id="actor-story-heading">Actor Story</h2>
              <p>No credited actor information available.</p>
            </>
          )}
        </section>
      </div>

      <section className="character-gallery-section" aria-labelledby="character-gallery-heading">
        <h2 id="character-gallery-heading">{character.name} Gallery</h2>
        {characterImagesQuery.loading ? <p className="text-white/60" role="status">Loading images…</p> : gallery.length > 0 ? (
          <div className="character-gallery" role="region" aria-roledescription="carousel" aria-label={`${character.name} images`}>
            <div className="character-gallery-viewport">
              <div
                ref={rail}
                key={v.id}
                className={`character-gallery-track${isDragging ? ' is-dragging' : ''}`}
                tabIndex={0}
                onScroll={updateSlide}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onKeyDown={handleCarouselKeyDown}
              >
                {gallery.map((image, index) => (
                  <figure key={imageKey(image.src)} className="character-gallery-slide">
                    <div className={`character-gallery-frame is-${image.fit}`}>
                      <img
                        className="character-gallery-backdrop"
                        src={image.src}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        draggable={false}
                      />
                      {failedGalleryImages.has(imageKey(image.src)) ? (
                        <span className="character-gallery-fallback" role="img" aria-label={`${character.name}: image unavailable`}>Image unavailable</span>
                      ) : (
                        <img
                          className="character-gallery-image"
                          src={image.src}
                          alt={`${character.name}: ${image.caption}`}
                          loading="lazy"
                          draggable={false}
                          onError={() => setFailedGalleryImages(previous => new Set(previous).add(imageKey(image.src)))}
                        />
                      )}
                    </div>
                    <figcaption className="character-gallery-caption">
                      <span>{image.caption}</span>
                      <span className="character-gallery-count">
                        {index + 1} / {gallery.length}
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    className="character-gallery-arrow is-prev"
                    disabled={galleryIndex === 0}
                    aria-label="Previous image"
                    onClick={() => goToSlide(galleryIndex - 1)}
                  >
                    <ChevronLeft size={22} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="character-gallery-arrow is-next"
                    disabled={galleryIndex >= gallery.length - 1}
                    aria-label="Next image"
                    onClick={() => goToSlide(galleryIndex + 1)}
                  >
                    <ChevronRight size={22} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="character-gallery-dots" aria-label={`Slide ${galleryIndex + 1} of ${gallery.length}`}>
                {gallery.map((image, index) => (
                  <button
                    key={imageKey(image.src)}
                    type="button"
                    className={`character-gallery-dot${galleryIndex === index ? ' active' : ''}`}
                    aria-label={`Show image ${index + 1} of ${gallery.length}`}
                    aria-current={galleryIndex === index ? 'true' : undefined}
                    onClick={() => goToSlide(index)}
                  />
                ))}
              </div>
            )}

          </div>
        ) : (
          <p className="text-white/60">Images coming soon</p>
        )}
      </section>
    </div>
  )
}
export function Characters() {
  const [q, setQ] = useState(''), [term, setTerm] = useState(''), [page, setPage] = useState(0)
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim().toLowerCase()), 250); return () => clearTimeout(t) }, [q])
  const s = useQuery(() => db.from('characters')
    .select('*,character_versions(id,universes(name),movie_cast(actors(name,profile_path)),series_cast(actors(name,profile_path)),character_appearances(movie_id),series_appearances(series_id),role_type)')
    .order('display_order', { ascending: true, nullsFirst: false }).limit(500), [])
  const ordered = [...(s.data ?? [])].sort((a: any, b: any) => {
    const aOrder = a.display_order, bOrder = b.display_order
    if (aOrder != null && bOrder == null) return -1
    if (aOrder == null && bOrder != null) return 1
    if (aOrder != null && bOrder != null && aOrder !== bOrder) return aOrder - bOrder
    if (aOrder == null && bOrder == null) {
      const aAppearances = (a.character_versions ?? []).reduce((n: number, v: any) => n + v.character_appearances.length + v.series_appearances.length, 0)
      const bAppearances = (b.character_versions ?? []).reduce((n: number, v: any) => n + v.character_appearances.length + v.series_appearances.length, 0)
      if (aAppearances !== bAppearances) return bAppearances - aAppearances
    }
    const aHash = stableOrderHash(a.name), bHash = stableOrderHash(b.name)
    return aHash < bHash ? -1 : aHash > bHash ? 1 : 0
  })
  const matches = ordered.filter((character: any) => {
    return !term || character.name.toLowerCase().includes(term) || (character.alias ?? '').toLowerCase().includes(term)
  })
  const pages = Math.max(1, Math.ceil(matches.length / 24)), list = matches.slice(page * 24, (page + 1) * 24)
  const cardImage = (character: any) => {
    if (character.image_url) return character.image_url
    const person = (character.character_versions ?? []).flatMap((v: any) => [...v.movie_cast, ...v.series_cast]).find((c: any) => c.actors?.profile_path)?.actors.profile_path
    return person ? photo(person) : null
  }
  const numberedCount = ordered.filter((c: any) => c.display_order != null).length
  const missingOrderNumbers = Array.from({ length: 100 }, (_, index) => index + 1).filter(order => !ordered.some((c: any) => c.display_order === order))
  return <div className="character-index"><header className="mb-6">
    <p className="mb-1 text-xs font-semibold uppercase tracking-[.25em] text-[#ed1d24]">MARVELVERSE DATABASE</p><h1 className="text-4xl font-bold md:text-5xl">Characters</h1>
    <p className="mt-2 text-white/60">Heroes, villains and stories across Marvel screen universes.</p></header>
    <div className="character-search"><input aria-label="Search characters by name or alias" placeholder="Search characters by name or alias" value={q} onChange={e => { setQ(e.target.value); setPage(0) }} />
      {q && <button type="button" className="character-search-clear" aria-label="Clear character search" onClick={() => { setQ(''); setTerm(''); setPage(0) }}>Clear</button>}</div>
    {missingOrderNumbers.length > 0 && <p className="mb-4 rounded-lg border border-white/10 bg-white/[.04] p-3 text-sm text-white/65">Supabase has display order values for {numberedCount} characters. Missing order numbers: {missingOrderNumbers.map(order => `#${order}`).join(', ')}. Characters without an order follow the numbered entries.</p>}
    <div className="mb-4 flex items-center justify-between text-sm text-white/60"><span>{matches.length} characters</span><Link to="/compare" className="text-white underline decoration-[#ed1d24] underline-offset-4">Compare characters</Link></div>
    <Status s={s} />{!s.loading && !s.error && !matches.length && <p>No characters match these filters.</p>}
    <div className="cards character-cards">{list.map((character: any) => {
      const versions = character.character_versions ?? []
      const actors = [...new Set(versions.flatMap((v: any) => [...v.movie_cast, ...v.series_cast].map((c: any) => c.actors?.name).filter(Boolean)))]
      const universes = [...new Set(versions.map((v: any) => v.universes?.name).filter(Boolean))]
      const roles = [...new Set(versions.map((v: any) => v.role_type).filter(Boolean))]
      const src = cardImage(character)
      return <Link key={character.id} to={`/characters/${character.id}`} className="card character-card" aria-label={`${character.name}${character.alias ? `, ${character.alias}` : ''}`}>
        {src ? <img className="character-card-photo" src={src} alt="" loading="lazy" /> : <span className="character-card-no-image">Image unavailable</span>}
        {character.display_order != null && <span className="character-card-order">#{character.display_order}</span>}
        {!src && <em aria-hidden="true">{character.name[0]}</em>}
        <div><b>{character.name}</b>{character.alias && <small>{character.alias}</small>}
          {actors.length > 0 && <small>{actors.join(', ')}</small>}
          {universes.length > 0 && <small>{universes.join(' · ')}</small>}
          {roles.length > 0 && <small>{roles.join(' · ')}</small>}</div></Link>
    })}</div>
    {pages > 1 && <nav aria-label="Character pages" className="mt-5 flex items-center justify-center gap-3"><button disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm text-white/60">{page + 1} / {pages}</span><button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button></nav>}
  </div>
}
