import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowDown, ArrowUp, Check, Film, GripVertical, ImagePlus, ListPlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { arrayMove } from '@dnd-kit/helpers'
import { db } from './db'
import { imageUrl } from './image-url'

type Movie = { id: number; title: string; poster_path: string | null; release_date?: string | null }
type MovieList = { id: string; user_id: string; title: string; description: string | null; cover_image: string | null; created_at: string; updated_at: string }
type ListItem = { id: string; list_id: string; movie_id: number; position: number; movies: Movie | Movie[] | null }
type OverviewList = MovieList & { movieCount: number; coverUrl: string; previewPosters: string[] }
const posterUrl = (path?: string | null) => imageUrl(path, 'w500')
const dbError = (error: { code?: string; message?: string } | null, fallback: string) => {
  if (!error) return fallback
  if (error.code === 'PGRST205' || error.code === '42P01') return 'The My Lists database migration has not been applied to this Supabase project.'
  if (error.code === '42501' || error.code === 'PGRST301') return 'Supabase denied this request. Check the signed-in account and My Lists RLS policies.'
  return error.message || fallback
}
function relatedMovie(item: ListItem): Movie | null { return Array.isArray(item.movies) ? item.movies[0] ?? null : item.movies }
async function resolveCover(value: string | null, ttl = 60 * 60) {
  if (!value) return ''
  if (value.startsWith('storage:')) {
    const { data, error } = await db.storage.from('user-avatars').createSignedUrl(value.slice('storage:'.length), ttl)
    return error ? '' : data.signedUrl
  }
  return value
}

function Feedback({ text, success = false }: { text: string; success?: boolean }) {
  return text ? <p className={`account-feedback${success ? ' success' : ''}`} role={success ? 'status' : 'alert'}>{text}</p> : null
}

function SortableMovieItem({ item, index, itemCount, listId, reordering, onMoveUp, onMoveDown, onRemove }: {
  item: ListItem; index: number; itemCount: number; listId: string; reordering: boolean
  onMoveUp: () => void; onMoveDown: () => void; onRemove: () => void
}) {
  const { ref, handleRef, isDragging, isDropTarget } = useSortable({ id: item.id, index, group: listId, disabled: reordering })
  const movie = relatedMovie(item)
  if (!movie) return null
  return <article ref={ref} className={`ml-movie-card${isDropTarget ? ' is-drop-target' : ''}${isDragging ? ' is-dragging' : ''}`}>
    <Link to={`/movies/${movie.id}`} className="ml-movie-poster">{movie.poster_path ? <img src={posterUrl(movie.poster_path)} alt={`${movie.title} poster`} loading="lazy" /> : <div><Film size={24} /><span>Poster unavailable</span></div>}</Link>
    <div className="ml-movie-title-row"><button ref={handleRef} type="button" className="ml-drag-handle" disabled={reordering} aria-label={`Drag ${movie.title} to reorder`} title="Drag to reorder"><GripVertical size={17} /></button><Link to={`/movies/${movie.id}`} className="ml-movie-title">{movie.title}</Link></div>
    <div className="ml-movie-controls"><button type="button" disabled={index === 0 || reordering} aria-label={`Move ${movie.title} up`} onClick={onMoveUp}><ArrowUp size={16} />Move up</button><button type="button" disabled={index === itemCount - 1 || reordering} aria-label={`Move ${movie.title} down`} onClick={onMoveDown}><ArrowDown size={16} />Move down</button></div>
    <button type="button" className="ml-remove-movie" disabled={reordering} aria-label={`Remove ${movie.title} from list`} onClick={onRemove}><X size={16} /></button>
  </article>
}

function ListEditor({ list, onClose, onSaved }: { list: OverviewList | MovieList | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState(list?.title ?? ''), [description, setDescription] = useState(list?.description ?? '')
  const [coverMode, setCoverMode] = useState<'keep' | 'none' | 'poster' | 'upload'>(list?.cover_image ? 'keep' : 'none')
  const [posterMovies, setPosterMovies] = useState<Movie[]>([]), [selectedPoster, setSelectedPoster] = useState(''), [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [preview, setPreview] = useState('')
  useEffect(() => {
    let active = true
    void db.from('movies').select('id,title,poster_path').not('poster_path', 'is', null).order('title').limit(1000)
      .then(({ data, error: movieError }) => { if (active) { if (!movieError) setPosterMovies(data ?? []); else setError(dbError(movieError, 'Could not load movie posters.')) } })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file); setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const pickedMovie = posterMovies.find(movie => String(movie.id) === selectedPoster)
  const currentCover = list?.cover_image ? 'coverUrl' in list ? list.coverUrl : '' : ''
  const visiblePreview = coverMode === 'upload' ? preview : coverMode === 'poster' ? posterUrl(pickedMovie?.poster_path) : coverMode === 'keep' ? currentCover : ''
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    let coverImage: string | null = coverMode === 'keep' ? list?.cover_image ?? null : null
    let newStoragePath = ''
    if (coverMode === 'poster') coverImage = posterUrl(pickedMovie?.poster_path) || null
    if (coverMode === 'upload') {
      if (!file) { setBusy(false); setError('Choose an image to upload.'); return }
      const { data: { user }, error: authError } = await db.auth.getUser()
      if (authError || !user) { setBusy(false); setError('Your session could not be verified. Sign in again and retry.'); return }
      const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : ''
      if (!ext || file.size > 5 * 1024 * 1024) { setBusy(false); setError('Use a JPG, PNG, or WEBP image smaller than 5 MB.'); return }
      newStoragePath = `${user.id}/movie-lists/${crypto.randomUUID()}.${ext}`
      const { error: uploadError } = await db.storage.from('user-avatars').upload(newStoragePath, file, { upsert: false, contentType: file.type, cacheControl: '3600' })
      if (uploadError) { setBusy(false); setError(dbError(uploadError, 'Could not upload the cover image.')); return }
      coverImage = `storage:${newStoragePath}`
    }
    const values = { title: title.trim(), description: description.trim() || null, cover_image: coverImage }
    const result = list
      ? await db.from('user_movie_lists').update(values).eq('id', list.id).select('*').maybeSingle()
      : await db.from('user_movie_lists').insert(values).select('*').single()
    if (result.error || !result.data) {
      if (newStoragePath) await db.storage.from('user-avatars').remove([newStoragePath])
      setBusy(false); setError(dbError(result.error, 'Could not save this list.')); return
    }
    if (list?.cover_image?.startsWith('storage:') && list.cover_image !== coverImage) {
      await db.storage.from('user-avatars').remove([list.cover_image.slice('storage:'.length)])
    }
    await onSaved(); setBusy(false); onClose()
  }
  return <div className="ml-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <section className="ml-modal" role="dialog" aria-modal="true" aria-labelledby="ml-editor-heading">
      <header className="ml-modal-heading"><h2 id="ml-editor-heading">{list ? 'Edit list' : 'Create a list'}</h2><button type="button" className="ml-icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X size={19} /></button></header>
      <form className="ml-form" onSubmit={event => void save(event)}>
        <label>List title<input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Give your list a name" /></label>
        <label>Description <span className="ml-optional">Optional</span><textarea maxLength={1000} rows={3} value={description} onChange={event => setDescription(event.target.value)} placeholder="What brings these movies together?" /></label>
        <label>Cover image<select value={coverMode} onChange={event => { setCoverMode(event.target.value as typeof coverMode); setFile(null) }}><option value="none">No cover image</option>{list?.cover_image && <option value="keep">Keep current cover</option>}<option value="poster">Choose a movie poster</option><option value="upload">Upload an image</option></select></label>
        {coverMode === 'poster' && <label>Movie poster<select value={selectedPoster} onChange={event => setSelectedPoster(event.target.value)}><option value="">Select a movie</option>{posterMovies.map(movie => <option key={movie.id} value={movie.id}>{movie.title}</option>)}</select></label>}
        {coverMode === 'upload' && <label className="ml-file-label"><ImagePlus size={18} />Choose JPG, PNG, or WEBP<input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>}
        {visiblePreview && <img className="ml-cover-preview" src={visiblePreview} alt="List cover preview" />}
        <Feedback text={error} />
        <div className="ml-dialog-actions"><button type="button" className="ml-secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button className="ml-primary-button" disabled={busy || !title.trim()}>{busy ? 'Saving…' : list ? 'Save changes' : 'Create list'}</button></div>
      </form>
    </section>
  </div>
}

export function MyLists() {
  const navigate = useNavigate()
  const [lists, setLists] = useState<OverviewList[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<OverviewList | null | undefined>(undefined)
  async function load() {
    setError('')
    const { data: { user }, error: authError } = await db.auth.getUser()
    if (authError || !user) { setLoading(false); setError('Sign in to view your movie lists.'); return }
    const { data, error: listError } = await db.from('user_movie_lists').select('*').eq('user_id', user.id).order('updated_at', { ascending: false })
    if (listError) { setLoading(false); setError(dbError(listError, 'Could not load your lists.')); return }
    const { data: rows, error: itemError } = data?.length ? await db.from('user_movie_list_items').select('list_id,position,movies(id,title,poster_path)').in('list_id', data.map(item => item.id)).order('position') : { data: [], error: null }
    if (itemError) { setLoading(false); setError(dbError(itemError, 'Could not load list contents.')); return }
    const grouped = new Map<string, ListItem[]>()
    for (const row of rows ?? []) grouped.set(row.list_id, [...(grouped.get(row.list_id) ?? []), row as ListItem])
    const result = await Promise.all((data ?? []).map(async list => {
      const listItems = grouped.get(list.id) ?? []
      const previewPosters = listItems
        .map(item => relatedMovie(item)?.poster_path)
        .filter((path): path is string => Boolean(path))
        .slice(0, 4)
        .map(path => posterUrl(path))
      return { ...list, movieCount: listItems.length, coverUrl: await resolveCover(list.cover_image), previewPosters }
    }))
    setLists(result); setLoading(false)
  }
  useEffect(() => { void load() }, [])
  async function deleteList(list: OverviewList) {
    if (!window.confirm(`Delete “${list.title}” and remove its movies from this list?`)) return
    setError(''); setNotice('')
    const { error: deleteError } = await db.from('user_movie_lists').delete().eq('id', list.id)
    if (deleteError) { setError(dbError(deleteError, 'Could not delete this list.')); return }
    if (list.cover_image?.startsWith('storage:')) await db.storage.from('user-avatars').remove([list.cover_image.slice('storage:'.length)])
    setLists(current => current.filter(item => item.id !== list.id)); setNotice(`“${list.title}” was deleted.`)
  }
  return <section className="settings-page ml-page">
    <header className="settings-heading"><p className="settings-kicker">MARVELVERSE / COLLECTION</p><h1>My Lists</h1><p>Build and arrange personal movie collections.</p></header>
    <div className="ml-toolbar"><Link to="/settings" className="settings-back"><ArrowLeft size={16} /> Settings</Link><button type="button" className="ml-primary-button" onClick={() => setEditing(null)}><Plus size={17} />Create New List</button></div>
    <Feedback text={error} /><Feedback text={notice} success />
    {loading ? <p className="account-hint">Loading your lists…</p> : !lists.length ? <div className="ml-empty"><ListPlus size={28} /><h2>Your movie lists will appear here.</h2><button className="ml-primary-button" onClick={() => setEditing(null)}><Plus size={17} />Create Your First List</button></div> : <div className="ml-lists-grid">{lists.map(list => <article key={list.id} className="ml-list-card">
      <Link to={`/settings/lists/${list.id}`} className="ml-list-preview" aria-label={`Open ${list.title}`}>
        <div className="ml-list-cover">
          {list.coverUrl ? <img src={list.coverUrl} alt={`${list.title} cover`} loading="lazy" /> : list.previewPosters.length
            ? <div className={`ml-list-collage${list.previewPosters.length === 1 ? ' is-single' : ''}`} aria-label={`${list.previewPosters.length} movie poster preview${list.previewPosters.length === 1 ? '' : 's'}`}>{list.previewPosters.map((url, index) => <img key={`${list.id}-${index}`} src={url} alt="" loading="lazy" />)}</div>
            : <div className="ml-list-cover-empty"><Film size={28} /><span>No movies in this list yet</span></div>}
        </div>
        <div className="ml-list-card-copy"><strong className="ml-list-title">{list.title}</strong>{list.description && <p>{list.description}</p>}<span>{list.movieCount} {list.movieCount === 1 ? 'movie' : 'movies'}</span></div>
      </Link>
      <div className="ml-list-actions"><button type="button" className="ml-icon-button" aria-label={`Edit ${list.title}`} onClick={() => setEditing(list)}><Pencil size={16} /></button><button type="button" className="ml-icon-button is-danger" aria-label={`Delete ${list.title}`} onClick={() => void deleteList(list)}><Trash2 size={16} /></button></div>
    </article>)}</div>}
    {editing !== undefined && <ListEditor list={editing} onClose={() => setEditing(undefined)} onSaved={load} />}
  </section>
}

function AddMoviesDialog({ listId, existingIds, onClose, onAdded }: { listId: string; existingIds: number[]; onClose: () => void; onAdded: (count: number) => Promise<void> }) {
  const [movies, setMovies] = useState<Movie[]>([]), [loading, setLoading] = useState(true), [query, setQuery] = useState(''), [selected, setSelected] = useState<number[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void db.from('movies').select('id,title,poster_path,release_date').order('title').limit(1000).then(({ data, error: movieError }) => {
      if (active) { setLoading(false); if (movieError) setError(dbError(movieError, 'Could not load movies.')); else setMovies(data ?? []) }
    })
    return () => { active = false }
  }, [])
  const visible = useMemo(() => movies.filter(movie => movie.title.toLowerCase().includes(query.trim().toLowerCase())), [movies, query])
  function toggle(id: number) { if (existingIds.includes(id)) return; setSelected(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]) }
  async function addSelected() {
    if (!selected.length || busy) return
    setBusy(true); setError('')
    const { data, error: addError } = await db.rpc('append_user_movie_list_movies', { p_list_id: listId, p_movie_ids: selected })
    if (addError) { setBusy(false); setError(dbError(addError, 'Could not add selected movies.')); return }
    await onAdded(Number(data) || 0); setBusy(false); onClose()
  }
  return <div className="ml-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <section className="ml-modal ml-add-modal" role="dialog" aria-modal="true" aria-labelledby="ml-add-heading">
      <header className="ml-modal-heading"><h2 id="ml-add-heading">Add movies</h2><button type="button" className="ml-icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X size={19} /></button></header>
      <label className="ml-search"><Search size={17} /><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search movies" aria-label="Search movies to add" /></label>
      <Feedback text={error} />
      {loading ? <p className="account-hint">Loading movies…</p> : !visible.length ? <p className="ml-empty-inline">No movies match that search.</p> : <div className="ml-picker-grid">{visible.map(movie => {
        const added = existingIds.includes(movie.id), checked = selected.includes(movie.id)
        return <article key={movie.id} className={`ml-picker-item${checked ? ' is-selected' : ''}${added ? ' is-added' : ''}`}>
          <Link className="ml-picker-poster" to={`/movies/${movie.id}`} aria-label={`View ${movie.title}`}>
            {movie.poster_path ? <img src={posterUrl(movie.poster_path)} alt={`${movie.title} poster`} loading="lazy" /> : <Film size={22} />}
            {checked && <span className="ml-picker-check"><Check size={16} /></span>}{added && <span className="ml-picker-added">Added</span>}
          </Link>
          <Link className="ml-picker-title" to={`/movies/${movie.id}`}>{movie.title}</Link>
          <button type="button" className="ml-picker-select" disabled={added} onClick={() => toggle(movie.id)} aria-pressed={checked}>{added ? 'Added' : checked ? 'Selected' : 'Add'}</button>
        </article>
      })}</div>}
      <div className="ml-dialog-actions"><button type="button" className="ml-secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="ml-primary-button" disabled={busy || !selected.length} onClick={() => void addSelected()}>{busy ? 'Adding…' : `Add ${selected.length || ''} movie${selected.length === 1 ? '' : 's'}`}</button></div>
    </section>
  </div>
}

export function MyMovieList() {
  const { listId } = useParams(), navigate = useNavigate()
  const [list, setList] = useState<MovieList | null>(null), [coverUrl, setCoverUrl] = useState(''), [items, setItems] = useState<ListItem[]>([])
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState(''), [addOpen, setAddOpen] = useState(false), [editing, setEditing] = useState(false), [reordering, setReordering] = useState(false)
  const reorderLock = useRef(false)
  async function load() {
    setError('')
    const { data, error: listError } = await db.from('user_movie_lists').select('*').eq('id', listId).maybeSingle()
    if (listError || !data) { setLoading(false); setError(dbError(listError, 'This list was not found or is not available to your account.')); setList(null); setItems([]); return }
    const { data: rows, error: itemError } = await db.from('user_movie_list_items').select('id,list_id,movie_id,position,movies(id,title,poster_path,release_date)').eq('list_id', listId).order('position', { ascending: true })
    if (itemError) { setLoading(false); setError(dbError(itemError, 'Could not load this list’s movies.')); return }
    setList(data); setItems((rows ?? []) as ListItem[]); setCoverUrl(await resolveCover(data.cover_image)); setLoading(false)
  }
  useEffect(() => { setLoading(true); void load() }, [listId])
  const movies = items.map(item => relatedMovie(item)).filter((movie): movie is Movie => Boolean(movie))
  async function removeMovie(item: ListItem) {
    setError(''); setNotice('')
    const { error: removeError } = await db.rpc('remove_user_movie_list_movie', { p_list_id: item.list_id, p_movie_id: item.movie_id })
    if (removeError) { setError(dbError(removeError, 'Could not remove this movie.')); return }
    setItems(current => current.filter(value => value.id !== item.id)); setNotice(`${relatedMovie(item)?.title ?? 'Movie'} removed from this list.`)
  }
  async function saveOrder(next: ListItem[]) {
    if (reorderLock.current || !list) return
    const previous = items
    reorderLock.current = true
    setItems(next); setReordering(true); setError(''); setNotice('Saving movie order…')
    const { error: reorderError } = await db.rpc('reorder_user_movie_list', { p_list_id: list.id, p_movie_ids: next.map(item => item.movie_id) })
    reorderLock.current = false; setReordering(false)
    if (reorderError) { setItems(previous); setError(dbError(reorderError, 'Could not save the movie order. Your previous order has been restored.')); setNotice(''); return }
    setNotice('Movie order saved.')
  }
  function moveBy(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= items.length || reordering) return
    const next = [...items], [moving] = next.splice(index, 1); next.splice(target, 0, moving)
    void saveOrder(next)
  }
  async function deleteCurrentList() {
    if (!list || !window.confirm(`Delete “${list.title}” and all its list items?`)) return
    const { error: deleteError } = await db.from('user_movie_lists').delete().eq('id', list.id)
    if (deleteError) { setError(dbError(deleteError, 'Could not delete this list.')); return }
    if (list.cover_image?.startsWith('storage:')) await db.storage.from('user-avatars').remove([list.cover_image.slice('storage:'.length)])
    navigate('/settings/lists', { replace: true })
  }
  if (loading) return <section className="settings-page ml-page"><p className="account-hint">Loading list…</p></section>
  if (!list) return <section className="settings-page ml-page"><Link className="settings-back" to="/settings/lists"><ArrowLeft size={16} /> My Lists</Link><Feedback text={error || 'This list was not found.'} /></section>
  return <section className="settings-page ml-page ml-detail-page">
    <Link className="settings-back" to="/settings/lists"><ArrowLeft size={16} /> Back to My Lists</Link>
    <header className="ml-detail-heading">{coverUrl && <img src={coverUrl} alt="" />}<div><p className="settings-kicker">MARVELVERSE / MY LISTS</p><h1>{list.title}</h1>{list.description && <p>{list.description}</p>}<span>{items.length} {items.length === 1 ? 'movie' : 'movies'}</span></div><div className="ml-detail-heading-actions"><button type="button" className="ml-primary-button" onClick={() => setAddOpen(true)}><Plus size={17} />Add Movies</button></div></header>
    <div className="ml-toolbar"><div className="ml-toolbar-actions"><button type="button" className="ml-secondary-button" onClick={() => setEditing(true)}><Pencil size={16} />Edit List</button><button type="button" className="ml-icon-button is-danger" aria-label="Delete list" onClick={() => void deleteCurrentList()}><Trash2 size={16} /></button></div></div>
    <Feedback text={error} /><Feedback text={notice} success />
    {!items.length ? <div className="ml-empty"><Film size={28} /><h2>This list is empty</h2><p>Use Add Movies above to add titles from the MARVELVERSE catalogue.</p></div> : <DragDropProvider onDragEnd={event => {
      if (event.canceled || reorderLock.current) return
      const source = event.operation.source
      if (isSortable(source) && source.initialIndex !== source.index) void saveOrder(arrayMove(items, source.initialIndex, source.index))
    }}><div className="ml-movie-grid">{items.map((item, index) => <SortableMovieItem key={item.id} item={item} index={index} itemCount={items.length} listId={list.id} reordering={reordering} onMoveUp={() => moveBy(index, -1)} onMoveDown={() => moveBy(index, 1)} onRemove={() => void removeMovie(item)} />)}</div></DragDropProvider>}
    {addOpen && <AddMoviesDialog listId={list.id} existingIds={items.map(item => item.movie_id)} onClose={() => setAddOpen(false)} onAdded={async count => { await load(); setNotice(`${count} movie${count === 1 ? '' : 's'} added.`) }} />}
    {editing && <ListEditor list={{ ...list, movieCount: items.length, coverUrl }} onClose={() => setEditing(false)} onSaved={load} />}
  </section>
}
