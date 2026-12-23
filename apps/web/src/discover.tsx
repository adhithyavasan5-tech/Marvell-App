import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Globe, Heart, Instagram, Linkedin, Play, Search, User } from 'lucide-react'
import { db } from './db'
import { imageUrl } from './image-url'
export { imageUrl } from './image-url'
const bg = (path?: string | null, width = 'w780') => {
  const url = imageUrl(path, width)
  return url ? { backgroundImage: `url("${url.replaceAll('"', '%22')}")` } : undefined
}

function ImageAsset({ title, path, width = 'w500', alt, className, fallback }: { title: string; path?: string | null; width?: string; alt: string; className?: string; fallback?: ReactNode }) {
  const url = imageUrl(path, width)
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [url])
  if (!url || failed) return fallback ? <>{fallback}</> : null
  const report = (result: 'loaded' | 'failed') => {
    if (import.meta.env.DEV) console.info('[MARVELVERSE image]', { title, originalPath: path ?? null, finalUrl: url, result })
  }
  return <img src={url} alt={alt} className={className} loading="lazy" onLoad={() => report('loaded')} onError={() => { report('failed'); setFailed(true) }} />
}

export function useQuery(run: () => PromiseLike<{ data: any; error: { message: string } | null }>, deps: unknown[]) {
  const [s, set] = useState<{ data?: any; error?: string; loading: boolean }>({ loading: true })
  useEffect(() => {
    let stale = false
    set({ loading: true })
    run().then(({ data, error }) => { if (!stale) set({ data, error: error?.message, loading: false }) })
    return () => { stale = true }
  }, deps)
  return s
}
export const Status = ({ s }: { s: { loading: boolean; error?: string } }) =>
  s.error ? <p role="alert" className="p-5">{s.error}</p> : s.loading ? <p className="p-5">Loading…</p> : null

const Poster = ({ m, className = '', to, title }: { m: any; className?: string; to?: string; title?: string }) => {
  const label = title ?? m.title
  return <Link to={to ?? `/movies/${m.id}`} aria-label={label} className={`poster ${className}`}>
    <div className="art">{m.poster_path
      ? <ImageAsset title={label} path={m.poster_path} width="w342" alt={`${label} poster`} className="poster-art-image" fallback={<span className="poster-art-fallback">Poster unavailable</span>} />
      : label}</div></Link>
}

const homeMovieOrder = [
  'Avengers: Infinity War', 'The Avengers', 'Avengers: Endgame', 'X-Men', 'Avengers: Age of Ultron',
  'Captain America: The First Avenger', 'Iron Man', 'Thor', 'The Incredible Hulk', 'Spider-Man: Homecoming',
  'Captain Marvel', 'Black Panther', 'Doctor Strange', 'Ant-Man', 'Deadpool & Wolverine', 'Spider-Man', 'The Amazing Spider-Man'
]

function HomeMovieCard({ movie }: { movie: any }) {
  return <Link to={`/movies/${movie.id}`} className="home-movie-card" aria-label={`View ${movie.title}`}>
    <div className="home-movie-image">{movie.backdrop_path
      ? <ImageAsset title={movie.title} path={movie.backdrop_path} width="w1280" alt={`Scene from ${movie.title}`} />
      : <span className="home-movie-image-fallback">Scene image unavailable</span>}
      <span className="home-movie-title">{movie.title}</span>
    </div>
  </Link>
}

export function Home() {
  const showcase = useQuery(() => db.from('movies').select('*').in('title', homeMovieOrder), [])
  const orderedMovies = homeMovieOrder.map(title => showcase.data?.find((movie: any) => movie.title === title)).filter(Boolean)
  const hero = orderedMovies.find((movie: any) => movie.title === 'Avengers: Infinity War')
  const galleryMovies = orderedMovies.filter((movie: any) => movie.title !== 'Avengers: Infinity War')
  return <><Status s={showcase} />
    {hero && <header className="hero" style={bg(hero.backdrop_path, 'original')}>
      <div className="bar"><Link to="/movies" className="icon-btn" aria-label="Search movies"><Search size={20} /></Link><Link to="/settings" className="icon-btn" aria-label="Account"><User size={20} /></Link></div>
      <h1>{hero.backdrop_path ? hero.title : 'Every story, every universe'}</h1>
      <p>{hero.backdrop_path ? hero.release_date?.slice(0, 4) : 'Films, characters and connections'}</p>
      <Link to={hero.backdrop_path ? `/movies/${hero.id}` : '/movies'} className="btn">{hero.backdrop_path ? 'View details' : 'Browse movies'}</Link></header>}
    <section className="home-movie-section p-5 md:p-10"><h2>Movies</h2>
      {showcase.error ? <p role="alert">{showcase.error}</p> : !showcase.loading && !orderedMovies.length ? <p>No showcase movies are available.</p> : <div className="home-movie-grid">{galleryMovies.map((movie: any) => <HomeMovieCard key={movie.id} movie={movie} />)}</div>}
    </section>
    <footer className="home-creator-credit">
      <p className="home-creator-label">Created by</p>
      <p className="home-creator-name">Adhithyavasan R</p>
      <nav className="home-creator-links" aria-label="Creator social links">
        <a href="https://www.instagram.com/hht__adhithya__18?gwpx=emR0and4ZXB3cWY0" target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram"><Instagram aria-hidden="true" /></a>
        <a href="https://www.linkedin.com/in/adhithyavasan-r" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn"><Linkedin aria-hidden="true" /></a>
        <a href="https://profectional-portfolio-two.vercel.app/" target="_blank" rel="noopener noreferrer" aria-label="Portfolio" title="Portfolio"><Globe aria-hidden="true" /></a>
      </nav>
      <p className="home-creator-copyright">© MARVELVERSE | All rights reserved.</p>
    </footer>
  </>
}

const uniqueMovies = (items: any[]) => [...new Map(items.map(m => [m.id, m])).values()]
const byReleaseOldest = (a: any, b: any) => {
  if (!a.release_date) return b.release_date ? 1 : a.title.localeCompare(b.title)
  if (!b.release_date) return -1
  return a.release_date.localeCompare(b.release_date) || a.title.localeCompare(b.title)
}

const chronologicalTitles: Array<{ title: string; type: 'movie' | 'series'; alias?: string; season?: number }> = [
  { title: 'Captain America: The First Avenger', type: 'movie' },
  { title: 'Captain Marvel', type: 'movie' },
  { title: 'Iron Man', type: 'movie' },
  { title: 'Iron Man 2', type: 'movie' },
  { title: 'The Incredible Hulk', type: 'movie' },
  { title: 'Thor', type: 'movie' },
  { title: 'The Avengers', type: 'movie' },
  { title: 'Thor: The Dark World', type: 'movie' },
  { title: 'Iron Man 3', type: 'movie' },
  { title: 'Captain America: The Winter Soldier', type: 'movie' },
  { title: 'Guardians of the Galaxy', type: 'movie' },
  { title: 'Guardians of the Galaxy Vol. 2', type: 'movie' },
  { title: 'Avengers: Age of Ultron', type: 'movie' },
  { title: 'Ant-Man', type: 'movie' },
  { title: 'Captain America: Civil War', type: 'movie' },
  { title: 'Black Widow', type: 'movie' },
  { title: 'Black Panther', type: 'movie' },
  { title: 'Spider-Man: Homecoming', type: 'movie' },
  { title: 'Doctor Strange', type: 'movie' },
  { title: 'Thor: Ragnarok', type: 'movie' },
  { title: 'Ant-Man and the Wasp', type: 'movie' },
  { title: 'Avengers: Infinity War', type: 'movie' },
  { title: 'Avengers: Endgame', type: 'movie' },
  { title: 'Loki (Season 1)', type: 'series', alias: 'Loki', season: 1 },
  { title: 'WandaVision', type: 'series' },
  { title: 'Shang-Chi and the Legend of the Ten Rings', type: 'movie' },
  { title: 'The Falcon and the Winter Soldier', type: 'series' },
  { title: 'Spider-Man: Far From Home', type: 'movie' },
  { title: 'Eternals', type: 'movie' },
  { title: 'Spider-Man: No Way Home', type: 'movie' },
  { title: 'Doctor Strange in the Multiverse of Madness', type: 'movie' },
  { title: 'Hawkeye', type: 'series' },
  { title: 'Moon Knight', type: 'series' },
  { title: 'Black Panther: Wakanda Forever', type: 'movie' },
  { title: 'She-Hulk: Attorney at Law', type: 'series' },
  { title: 'Ms. Marvel', type: 'series' },
  { title: 'Thor: Love and Thunder', type: 'movie' },
  { title: 'Ironheart', type: 'series' },
  { title: 'Ant-Man and the Wasp: Quantumania', type: 'movie' },
  { title: 'Guardians of the Galaxy Vol. 3', type: 'movie' },
  { title: 'The Marvels', type: 'movie' },
  { title: 'Loki (Season 2)', type: 'series', alias: 'Loki', season: 2 },
  { title: 'Agatha All Along', type: 'series' },
  { title: 'Deadpool & Wolverine', type: 'movie' },
  { title: 'Captain America: Brave New World', type: 'movie' },
  { title: 'Thunderbolts*', type: 'movie' },
  { title: 'The Fantastic Four: First Steps', type: 'movie', alias: 'The Fantastic 4: First Steps' },
  { title: 'VisionQuest', type: 'series' },
  { title: 'Spider-Man: Brand New Day', type: 'movie' },
  { title: 'Avengers: Doomsday', type: 'movie' },
]

const titleKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
function ChronologicalGallery({ movies, series, universe }: { movies: any[]; series: any[]; universe: number }) {
  const rowRef = useRef<HTMLDivElement>(null)
  const visibleMovies = movies.filter((movie: any) => !universe || movie.universe_id === universe)
  const visibleSeries = series.filter((show: any) => !universe || show.universe_id === universe)
  const movieByTitle = new Map(visibleMovies.map((movie: any) => [titleKey(movie.title), movie]))
  const seriesByTitle = new Map(visibleSeries.map((show: any) => [titleKey(show.title), show]))
  const ordered = chronologicalTitles.flatMap(entry => {
    if (entry.type === 'movie') {
      const movie = movieByTitle.get(titleKey(entry.alias ?? entry.title))
      return movie ? [{ ...movie, type: 'movie' as const, displayTitle: entry.title, key: `movie-${movie.id}` }] : []
    }
    const show = seriesByTitle.get(titleKey(entry.alias ?? entry.title))
    if (!show || (entry.season && Number(show.number_of_seasons ?? 0) < entry.season)) return []
    return [{ ...show, type: 'series' as const, displayTitle: entry.title, key: `series-${show.id}-season-${entry.season ?? 1}` }]
  })
  const missing = chronologicalTitles.filter(entry => {
    if (entry.type === 'movie') return !movieByTitle.has(titleKey(entry.alias ?? entry.title))
    const show = seriesByTitle.get(titleKey(entry.alias ?? entry.title))
    return !show || (entry.season !== undefined && Number(show.number_of_seasons ?? 0) < entry.season)
  }).map(entry => entry.title)
  return <section className="movie-section"><h2>Chronological Order</h2>
    <div className="chrono-carousel">
      <button type="button" className="chrono-arrow is-left" aria-label="Scroll chronological movies left" onClick={() => rowRef.current?.scrollBy({ left: -rowRef.current.clientWidth * .8, behavior: 'smooth' })}><ChevronLeft size={21} /></button>
      <div className="row chronology-row" ref={rowRef}>{ordered.map((item: any) => <Poster key={item.key} m={item} to={item.type === 'movie' ? `/movies/${item.id}` : `/series/${item.id}`} title={item.displayTitle} />)}</div>
      <button type="button" className="chrono-arrow is-right" aria-label="Scroll chronological movies right" onClick={() => rowRef.current?.scrollBy({ left: rowRef.current.clientWidth * .8, behavior: 'smooth' })}><ChevronRight size={21} /></button>
    </div>
    {missing.length > 0 && <p className="chrono-missing">Not in the current database: {missing.join('; ')}.</p>}
  </section>
}

function MovieRow({ title, movies, note }: { title: string; movies: any[]; note?: string }) {
  return <section className="movie-section"><h2>{title}</h2>{note && <p className="mb-3 text-sm text-white/55">{note}</p>}
    {movies.length ? <div className="row">{movies.map(m => <Poster key={m.id} m={m} />)}</div> : <p className="text-sm text-white/50">No movies in this section for the selected universe.</p>}
  </section>
}

function Browse({ universe = 0 }: { universe?: number }) {
  const movies = useQuery(async () => {
    const all: any[] = []; const batch = 1000; let offset = 0
    while (true) {
      const { data, error } = await db.from('movies').select('*,franchises(name),universes(name),timeline_events(story_order)').order('release_date', { ascending: false, nullsFirst: false }).order('id').range(offset, offset + batch - 1)
      if (error) return { data: null, error }
      all.push(...(data ?? []))
      if ((data?.length ?? 0) < batch) break
      offset += batch
    }
    return { data: all, error: null }
  }, [])
  const series = useQuery(() => db.from('tv_series').select('id,title,first_air_date,poster_path,universe_id,number_of_seasons').order('id'), [])
  const all = uniqueMovies((movies.data ?? []).filter((m: any) => !universe || m.universe_id === universe))
  const franchise = (m: any) => (Array.isArray(m.franchises) ? m.franchises[0]?.name : m.franchises?.name) ?? ''
  const avengers = all.filter((m: any) => /avengers/i.test(m.title) || /avengers/i.test(franchise(m))).sort(byReleaseOldest)
  const xmen = all.filter((m: any) => /x-men|x men/i.test(m.title) || /x-men|x men/i.test(franchise(m)) || /x-men/i.test(m.universes?.name ?? '')).sort(byReleaseOldest)
  const fantasticFour = all.filter((m: any) => /fantastic four/i.test(m.title) || /fantastic four/i.test(franchise(m))).sort(byReleaseOldest)
  const recentCutoff = new Date()
  recentCutoff.setUTCFullYear(recentCutoff.getUTCFullYear() - 5)
  const cutoff = recentCutoff.toISOString().slice(0, 10)
  const latest = all.filter((m: any) => m.release_date && m.release_date >= cutoff).sort((a: any, b: any) =>
    b.release_date.localeCompare(a.release_date) || a.title.localeCompare(b.title))
  return <><Status s={movies} />
    {!movies.loading && !movies.error && <>
      <MovieRow title="Latest Releases" movies={latest} />
      <MovieRow title="Avengers" movies={avengers} />
      <MovieRow title="X-Men" movies={xmen} />
      <MovieRow title="Fantastic Four" movies={fantasticFour} />
      {!series.loading && !series.error && <ChronologicalGallery movies={all} series={series.data ?? []} universe={universe} />}
      {series.error && <section className="movie-section"><h2>Chronological Order</h2><p role="alert">Could not load series for the chronological gallery: {series.error}</p></section>}
    </>}
  </>
}

function Results({ term }: { term: string }) {
  const [params] = useSearchParams(), franchise = params.get('franchise'), universe = params.get('universe')
  const [page, setPage] = useState(0)
  useEffect(() => setPage(0), [term, franchise, universe])
  const s = useQuery(() => {
    let r = db.from('movies').select('*').ilike('title', `%${term}%`).order('title').range(page * 24, page * 24 + 23)
    if (franchise) r = r.eq('franchise_id', franchise)
    if (universe) r = r.eq('universe_id', universe)
    return r
  }, [term, page, franchise, universe])
  return <><Status s={s} />{s.data?.length === 0 && <p>Nothing found.</p>}
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-4">{s.data?.map((m: any) => <Poster key={m.id} m={m} />)}</div>
    <button disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
    <button disabled={(s.data?.length ?? 0) < 24} onClick={() => setPage(page + 1)}>Next</button></>
}

export function Movies() {
  const [params] = useSearchParams(), franchise = params.get('franchise'), universe = Number(params.get('universe')) || 0
  const [q, setQ] = useState(params.get('q') ?? ''), [term, setTerm] = useState(q)
  useEffect(() => { const t = setTimeout(() => setTerm(q), 300); return () => clearTimeout(t) }, [q])
  const unis = useQuery(() => db.from('universes').select('id,name').order('name'), [])
  return <section className="movies-page"><h1>Movies</h1>
    <input className="movies-search" aria-label="Search movies" placeholder="Search movies" value={q} onChange={e => setQ(e.target.value)} />
    <div className="chips movies-filters mb-2"><Link to="/movies" className={`chip ${universe ? '' : 'on'}`}>All</Link>
      {unis.data?.map((u: any) => <Link key={u.id} to={`/movies?universe=${u.id}`} className={`chip ${universe === u.id ? 'on' : ''}`}>{u.name}</Link>)}</div>
    {term || franchise ? <Results term={term} /> : <Browse universe={universe} />}</section>
}

function useFavourite(contentType: 'movie' | 'series', contentId?: number) {
  const [saved, setSaved] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    setSaved(false); setMessage('')
    if (!contentId) return () => { active = false }
    void db.from('user_favourites').select('id').eq('content_id', contentId).eq('content_type', contentType).maybeSingle()
      .then(({ data, error }) => { if (active) { setSaved(Boolean(data)); if (error) setMessage(`Could not load favourite status: ${error.message}`) } })
    return () => { active = false }
  }, [contentId, contentType])
  async function toggle() {
    if (!contentId || busy) return
    setBusy(true); setMessage('')
    const { data: { user }, error: authError } = await db.auth.getUser()
    if (authError || !user) { setBusy(false); setMessage('Sign in to save favourites.'); return }
    const result = saved
      ? await db.from('user_favourites').delete().eq('user_id', user.id).eq('content_id', contentId).eq('content_type', contentType)
      : await db.from('user_favourites').upsert({ user_id: user.id, content_id: contentId, content_type: contentType }, { onConflict: 'user_id,content_id,content_type', ignoreDuplicates: true })
    setBusy(false)
    if (result.error) { setMessage(`Could not ${saved ? 'remove' : 'add'} favourite: ${result.error.message}`); return }
    setSaved(!saved); setMessage(saved ? 'Removed from favourites.' : 'Added to favourites.')
  }
  return { saved, busy, message, toggle }
}

export function Series() {
  const { id } = useParams()
  const s = useQuery(() => db.from('tv_series').select('*').eq('id', id!).maybeSingle(), [id])
  const series = s.data
  const favourite = useFavourite('series', series?.id)
  if (s.loading || s.error) return <Status s={s} />
  if (!series) return <p className="p-5">Series not found.</p>
  return <div className="min-h-screen overflow-x-hidden bg-black">
    <section className="relative min-h-[min(100svh,56rem)] w-full overflow-hidden bg-black">
      <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={bg(series.backdrop_path, 'original')} />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/20" />
      <div className="relative z-10 flex min-h-[min(100svh,56rem)] items-end"><div className="w-full p-5 pb-8 md:pl-[15.5rem] md:pr-10 md:pb-12 md:pt-10"><div className="md:max-w-4xl">
        <p className="mb-2 text-sm text-white/65">Marvel series</p><h1 className="text-4xl">{series.title}</h1>
        <p className="mb-3 flex flex-wrap gap-3"><span className="text-gold">{series.first_air_date?.slice(0, 4) ?? 'Release year unavailable'}</span>{series.number_of_seasons && <span>{series.number_of_seasons} season{series.number_of_seasons === 1 ? '' : 's'}</span>}</p>
        <p>{series.synopsis || 'Series details are not available yet.'}</p>
        <button type="button" className={`movie-favourite mt-5 inline-flex items-center gap-2 rounded-md px-4 py-2.5 font-semibold ${favourite.saved ? 'is-saved' : ''}`} aria-pressed={favourite.saved} disabled={favourite.busy} onClick={() => void favourite.toggle()}><Heart size={18} fill={favourite.saved ? 'currentColor' : 'none'} aria-hidden="true" />{favourite.saved ? 'Added to Favourites' : 'Add to Favourites'}</button>
        <p role="status" className="mt-2 text-sm text-white/65">{favourite.message}</p>
      </div></div></div>
    </section>
  </div>
}

type FavouriteItem = { id: number; content_id: number; content_type: 'movie' | 'series'; title: string; date: string | null; poster_path: string | null }
export function Favourites() {
  const [items, setItems] = useState<FavouriteItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState(''), [query, setQuery] = useState(''), [filter, setFilter] = useState<'all' | 'movie' | 'series'>('all'), [removingId, setRemovingId] = useState<number | null>(null)
  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true); setError('')
      const { data: { user }, error: authError } = await db.auth.getUser()
      if (authError || !user) { if (active) { setError('Sign in to view your favourites.'); setLoading(false) }; return }
      const { data: rows, error: favouriteError } = await db.from('user_favourites').select('id,content_id,content_type').eq('user_id', user.id).order('created_at', { ascending: false })
      if (favouriteError) { if (active) { setError(`Could not load favourites: ${favouriteError.message}`); setLoading(false) }; return }
      const movieIds = (rows ?? []).filter(row => row.content_type === 'movie').map(row => row.content_id)
      const seriesIds = (rows ?? []).filter(row => row.content_type === 'series').map(row => row.content_id)
      const [movies, series] = await Promise.all([
        movieIds.length ? db.from('movies').select('id,title,release_date,poster_path').in('id', movieIds) : Promise.resolve({ data: [], error: null }),
        seriesIds.length ? db.from('tv_series').select('id,title,first_air_date,poster_path').in('id', seriesIds) : Promise.resolve({ data: [], error: null })
      ])
      const contentError = movies.error || series.error
      if (contentError) { if (active) { setError(`Could not load saved titles: ${contentError.message}`); setLoading(false) }; return }
      const byKey = new Map<string, FavouriteItem>()
      for (const movie of movies.data ?? []) byKey.set(`movie:${movie.id}`, { id: 0, content_id: movie.id, content_type: 'movie', title: movie.title, date: movie.release_date, poster_path: movie.poster_path })
      for (const show of series.data ?? []) byKey.set(`series:${show.id}`, { id: 0, content_id: show.id, content_type: 'series', title: show.title, date: show.first_air_date, poster_path: show.poster_path })
      const result = (rows ?? []).flatMap(row => { const found = byKey.get(`${row.content_type}:${row.content_id}`); return found ? [{ ...found, id: row.id }] : [] })
      if (active) { setItems(result); setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [])
  async function remove(item: FavouriteItem) {
    if (removingId !== null) return
    setRemovingId(item.id); setError(''); setNotice('')
    const { error: removeError } = await db.from('user_favourites').delete().eq('id', item.id)
    setRemovingId(null)
    if (removeError) { setError(`Could not remove ${item.title}: ${removeError.message}`); return }
    setItems(current => current.filter(saved => saved.id !== item.id)); setNotice(`${item.title} removed from favourites.`)
  }
  const visible = items.filter(item => (filter === 'all' || filter === item.content_type) && item.title.toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="settings-page favourites-page">
    <header className="favourites-heading"><p>MARVELVERSE / COLLECTION</p><h1>Favourites</h1></header>
    <label className="favourites-search-label" htmlFor="favourites-search">Search favourites</label><input id="favourites-search" className="movies-search favourites-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by title" />
    <div className="favourites-filters" role="group" aria-label="Filter favourites">
      {([['all', 'All'], ['movie', 'Movies'], ['series', 'Series']] as const).map(([key, label]) => <button key={key} type="button" className={filter === key ? 'is-active' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
    </div>
    {error && <p className="account-feedback" role="alert">{error}</p>}
    {notice && <p className="account-feedback success" role="status">{notice}</p>}
    {loading ? <p className="account-hint">Loading favourites…</p> : !visible.length ? <div className="favourites-empty"><Heart size={25} aria-hidden="true" /><h2>{items.length ? 'No matching favourites' : 'Your collection is empty'}</h2><p>{items.length ? 'Try another title or filter.' : 'Add a movie or series from its detail page and it will appear here.'}</p><Link to="/movies" className="account-primary inline">Browse movies</Link></div> : <div className="favourites-grid">{visible.map(item => <article key={item.id} className="favourite-card">
      <div className="favourite-poster-wrap">
        <Link className="favourite-poster-link" to={item.content_type === 'movie' ? `/movies/${item.content_id}` : `/series/${item.content_id}`} aria-label={`Open ${item.title}`}>
          <ImageAsset title={item.title} path={item.poster_path} width="w500" alt={`${item.title} poster`} fallback={<div className="favourite-poster-fallback">Poster unavailable</div>} />
        </Link>
        <button type="button" className="favourite-remove" disabled={removingId !== null} onClick={() => void remove(item)} aria-label={`Remove ${item.title} from favourites`} title="Remove from favourites"><Heart size={18} fill="currentColor" aria-hidden="true" /></button>
      </div>
      <Link className="favourite-title" to={item.content_type === 'movie' ? `/movies/${item.content_id}` : `/series/${item.content_id}`}>{item.title}</Link>
    </article>)}</div>}
  </section>
}

export function Movie() {
  const { id } = useParams()
  const s = useQuery(() => db.from('movies').select('*,movie_cast(character_name,billing,actors(id,name,profile_path))').eq('id', id!).order('billing', { referencedTable: 'movie_cast' }).maybeSingle(), [id])
  const m = s.data, t = m?.runtime_min
  const favourite = useFavourite('movie', m?.id)
  if (s.loading || s.error) return <Status s={s} />
  if (!m) return <p className="p-5">Movie not found.</p>
  return <div className="min-h-screen overflow-x-hidden bg-black">
    <section className="relative h-[100svh] w-full overflow-hidden bg-black md:-ml-52 md:w-screen">
    <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={bg(m.backdrop_path, 'original')} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/20" />
    <div className="relative z-10 flex h-full items-end">
    <div className="max-h-full w-full overflow-y-auto p-5 pb-8 md:pl-[15.5rem] md:pr-10 md:pb-12 md:pt-10"><div className="md:max-w-4xl"><h1 className="text-4xl">{m.title}</h1>
      <p className="mb-3 flex flex-wrap gap-3"><span className="text-gold">{m.release_date}</span>{t && <span>{Math.floor(t / 60)}h {t % 60}m</span>}<span className="opacity-70">{m.genres?.join(', ')}</span></p>
      <p>{m.synopsis}</p>
      <dl className="grid grid-cols-[6rem_1fr] my-4"><dt>Director</dt><dd>{m.director ?? 'Not available'}</dd><dt>Writers</dt><dd>{m.writers?.join(', ') || 'Not available'}</dd></dl>
      <div className="mt-5 flex flex-wrap items-center gap-3">
      {m.trailer_key ? <a className="movie-trailer inline-flex items-center gap-2 rounded-md px-4 py-2.5 font-semibold text-white" href={`https://www.youtube.com/watch?v=${m.trailer_key}`} target="_blank" rel="noreferrer"><Play size={17} fill="currentColor" aria-hidden="true" />Watch Trailer</a> : <span className="mr-3 text-white/65">No trailer available</span>}
      <button type="button" className={`movie-favourite inline-flex items-center gap-2 rounded-md px-4 py-2.5 font-semibold ${favourite.saved ? 'is-saved' : ''}`} aria-pressed={favourite.saved} disabled={favourite.busy} onClick={() => void favourite.toggle()}><Heart size={18} fill={favourite.saved ? 'currentColor' : 'none'} aria-hidden="true" />{favourite.saved ? 'Added to Favourites' : 'Add to Favourites'}</button>
      </div><p role="status" className="mt-2 text-sm text-white/65">{favourite.message}</p></div></div></div>
    </section>
    <section className="px-5 pb-8 md:px-10">
      <h2 className="mt-10">Cast</h2>{!m.movie_cast.length && <p>No cast added yet.</p>}
      <div className="flex gap-5 overflow-x-auto md:gap-6 md:pb-3">{m.movie_cast.map((c: any) => <div key={c.actors.id} className="shrink-0 w-28 md:w-36 text-center">
        <div className="aspect-square rounded-full bg-panel bg-cover bg-center" style={bg(c.actors.profile_path, 'w185')} />
        <p>{c.actors.name}</p><small className="opacity-60">{c.character_name}</small></div>)}</div>
    </section></div>
}
