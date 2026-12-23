import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, Search, ShieldAlert, Swords, X } from 'lucide-react'
import { db } from './db'
import { Status, useQuery } from './discover'

type CharacterOption = {
  id: number
  name: string
  alias?: string | null
  image_url?: string | null
  character_versions?: Array<{ id: number; universe_id: number; universes?: { name?: string } | null }>
}

type CharacterVersion = {
  id: number
  character_id: number
  biography?: string | null
  origin?: string | null
  universe_id: number
  universes?: { name?: string } | null
  strength?: string | null
  speed?: string | null
  durability?: string | null
  intelligence?: string | null
  combat_skills?: string | null
  strengths?: string | null
  teams?: string[] | null
  character_powers?: Array<{ name?: string | null; detail?: string | null }>
  character_appearances?: Array<{ movies?: { title?: string; release_date?: string | null } | null }>
  series_appearances?: Array<{ tv_series?: { title?: string; first_air_date?: string | null } | null }>
}

const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const distinct = (values: string[]) => [...new Set(values.map(value => value.trim()).filter(Boolean))]
const joined = (values: unknown[]) => distinct(values.filter((value): value is string => typeof value === 'string')).join(' · ')
const none = () => Promise.resolve({ data: null, error: null })

function universeNames(character?: CharacterOption) {
  return joined((character?.character_versions ?? []).map(version => version.universes?.name ?? ''))
}

function firstAppearance(versions: CharacterVersion[]) {
  const appearances = versions.flatMap(version => [
    ...(version.character_appearances ?? []).flatMap(item => item.movies?.title ? [{ title: item.movies.title, date: item.movies.release_date ?? '' }] : []),
    ...(version.series_appearances ?? []).flatMap(item => item.tv_series?.title ? [{ title: item.tv_series.title, date: item.tv_series.first_air_date ?? '' }] : [])
  ]).sort((a, b) => {
    if (a.date && b.date) return a.date.localeCompare(b.date)
    if (a.date) return -1
    if (b.date) return 1
    return a.title.localeCompare(b.title)
  })
  return appearances[0]?.title ?? ''
}

function valueFor(character: CharacterOption | undefined, versions: CharacterVersion[], key: string) {
  if (!character) return ''
  switch (key) {
    case 'name': return character.name
    case 'alias': return clean(character.alias)
    case 'universe': return universeNames(character)
    case 'biography': return joined(versions.map(version => clean(version.biography)))
    case 'origin': return joined(versions.map(version => clean(version.origin)))
    case 'powers': return joined(versions.flatMap(version => (version.character_powers ?? []).map(power => clean(power.name))))
    case 'abilities': return joined(versions.flatMap(version => (version.character_powers ?? []).map(power => clean(power.detail ?? ''))))
    case 'teams': return joined(versions.flatMap(version => version.teams ?? []))
    case 'firstAppearance': return firstAppearance(versions)
    default: return joined(versions.map(version => clean((version as any)[key])))
  }
}

const categoryTiers: Record<string, string[]> = {
  strength: ['human', 'enhanced', 'superhuman', 'extreme', 'cosmic'],
  speed: ['human', 'enhanced', 'superhuman', 'flight', 'cosmic'],
  durability: ['human', 'enhanced', 'superhuman', 'extreme', 'cosmic'],
  intelligence: ['trained', 'expert', 'genius', 'exceptional'],
  combat_skills: ['trained', 'skilled', 'expert', 'master'],
}
function splitAssessment(value: string) {
  const match = value.match(/^\[tier:([a-z]+)\]\s*(.*)$/i)
  return { tier: match?.[1]?.toLowerCase() ?? null, evidence: (match?.[2] ?? value).trim() }
}

function ChangePicker({
  label, selected, otherId, options, loading, onSelect, onClear
}: {
  label: string
  selected?: CharacterOption
  otherId: number | null
  options: CharacterOption[]
  loading: boolean
  onSelect: (id: number) => void
  onClear: () => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    return options.filter(character => character.id !== otherId && (!term || `${character.name} ${character.alias ?? ''}`.toLowerCase().includes(term))).slice(0, 8)
  }, [options, otherId, query])

  return <section className="compare-picker">
    <div className="compare-picker-top"><span>{label}</span>{selected && <button type="button" className="compare-change-button" onClick={() => { onClear(); setQuery(''); setOpen(true) }}>Change character</button>}</div>
    {selected ? <div className="compare-picked">
      {selected.image_url ? <img src={selected.image_url} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }} /> : <span className="compare-avatar-fallback" aria-hidden="true">{selected.name.slice(0, 1)}</span>}
      <div className="compare-picked-copy"><strong>{selected.name}</strong>{selected.alias && <span>{selected.alias}</span>}<small>{universeNames(selected) || 'Universe unavailable'}</small></div>
      <button type="button" className="compare-icon-button" aria-label={`Change ${label}`} onClick={() => { onClear(); setQuery(''); setOpen(true) }}><ArrowLeftRight size={17} /></button>
    </div> : <>
      <label className="compare-search"><Search size={17} aria-hidden="true" /><input value={query} onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true) }} placeholder="Search characters" aria-label={`Search for ${label}`} /></label>
      {open && <div className="compare-results" role="listbox" aria-label={`${label} search results`}>
        {loading ? <p>Loading characters…</p> : results.length ? results.map(character => <button type="button" role="option" aria-selected="false" key={character.id} onClick={() => { onSelect(character.id); setQuery(''); setOpen(false) }}>
          {character.image_url ? <img src={character.image_url} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }} /> : <span className="compare-result-initial">{character.name.slice(0, 1)}</span>}
          <span><strong>{character.name}</strong><small>{[character.alias, universeNames(character)].filter(Boolean).join(' · ') || 'Details unavailable'}</small></span>
        </button>) : <p>No matching characters</p>}
        {!loading && <button type="button" className="compare-close-results" onClick={() => setOpen(false)}><X size={14} /> Close results</button>}
      </div>}
    </>}
  </section>
}

export function Arena() {
  const [params, setParams] = useSearchParams()
  const initialA = Number(params.get('a')) || null
  const initialB = Number(params.get('b')) || null
  const [firstId, setFirstId] = useState<number | null>(initialA && initialA !== initialB ? initialA : null)
  const [secondId, setSecondId] = useState<number | null>(initialB && initialA !== initialB ? initialB : null)
  const [failedImages, setFailedImages] = useState<Set<number>>(() => new Set())
  const optionsQuery = useQuery(
    () => db.from('characters').select('id,name,alias,image_url,character_versions(id,universe_id,universes(name))').order('name').limit(1000),
    []
  )
  const options: CharacterOption[] = optionsQuery.data ?? []
  const first = options.find(character => character.id === firstId)
  const second = options.find(character => character.id === secondId)
  const sharedVersions = first?.character_versions?.filter(version => second?.character_versions?.some(other => other.universe_id === version.universe_id)) ?? []
  const selectedUniverse = sharedVersions.find(version => version.universes?.name === 'MCU') ?? sharedVersions[0]
  const compared = Number(params.get('a')) === firstId && Number(params.get('b')) === secondId && firstId != null && secondId != null && firstId !== secondId
  const selectedIds = [firstId, secondId].filter((id): id is number => id != null)
  const detailsQuery = useQuery(() => compared
    ? selectedUniverse ? db.from('character_versions')
      .select('id,character_id,universe_id,biography,origin,strength,speed,durability,intelligence,combat_skills,strengths,teams,universes(name),character_powers(name,detail),character_appearances(movies(title,release_date)),series_appearances(tv_series(title,first_air_date))')
      .in('character_id', selectedIds).eq('universe_id', selectedUniverse.universe_id)
      : none()
    : none(), [compared, firstId, secondId, selectedUniverse?.universe_id])
  const versions: CharacterVersion[] = detailsQuery.data ?? []
  const firstVersions = versions.filter(version => version.character_id === firstId)
  const secondVersions = versions.filter(version => version.character_id === secondId)
  const fields = [
    ['Name', 'name'], ['Alias', 'alias'], ['Universe', 'universe'], ['Biography', 'biography'], ['Origin', 'origin'],
    ['Superpowers', 'powers'], ['Special abilities', 'abilities'], ['Strength', 'strength'], ['Speed', 'speed'],
    ['Durability', 'durability'], ['Intelligence', 'intelligence'], ['Combat skills', 'combat_skills'],
    ['Weapons and equipment', 'weapons'], ['Team affiliations', 'teams'], ['First appearance', 'firstAppearance']
  ] as const
  const comparisons = [
    ['Strength', 'strength'], ['Speed', 'speed'], ['Durability', 'durability'],
    ['Intelligence', 'intelligence'], ['Combat Skills', 'combat_skills']
  ] as const
  const steveTonyDraw = [first?.name, second?.name].includes('Steve Rogers') && [first?.name, second?.name].includes('Tony Stark')
  const analysis = comparisons.map(([label, key]) => {
    const left = splitAssessment(valueFor(first, firstVersions, key))
    const right = splitAssessment(valueFor(second, secondVersions, key))
    const order = categoryTiers[key]
    const leftRank = left.tier ? order?.indexOf(left.tier) ?? -1 : -1
    const rightRank = right.tier ? order?.indexOf(right.tier) ?? -1 : -1
    const outcome = steveTonyDraw ? 'tie' : leftRank < 0 || rightRank < 0 ? 'unknown' : leftRank === rightRank ? 'tie' : leftRank > rightRank ? 'left' : 'right'
    return { label, key, left, right, outcome }
  })
  const points = analysis.reduce((score, result) => ({
    left: score.left + (result.outcome === 'left' ? 1 : result.outcome === 'tie' ? .5 : 0),
    right: score.right + (result.outcome === 'right' ? 1 : result.outcome === 'tie' ? .5 : 0),
  }), { left: 0, right: 0 })
  const unknownCount = analysis.filter(result => result.outcome === 'unknown').length
  const margin = points.left - points.right
  const overall = unknownCount === 0
    ? margin === 0 ? 'draw' : margin > 0 ? 'left' : 'right'
    : Math.abs(margin) > unknownCount ? margin > 0 ? 'left' : 'right' : 'uncertain'
  const overallCharacter = overall === 'left' ? first : overall === 'right' ? second : undefined
  const scoreText = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1)
  const updateSelection = (side: 'first' | 'second', id: number | null) => {
    if (id != null && id === (side === 'first' ? secondId : firstId)) return
    if (side === 'first') setFirstId(id)
    else setSecondId(id)
  }
  const handleCompare = () => {
    if (firstId != null && secondId != null && firstId !== secondId) setParams({ a: String(firstId), b: String(secondId) })
  }
  const displayValue = (character: CharacterOption | undefined, rows: CharacterVersion[], key: string) => splitAssessment(valueFor(character, rows, key)).evidence || 'Information unavailable'

  return <div className="character-compare">
    <header className="compare-heading"><p className="compare-kicker">MARVELVERSE ANALYSIS</p><h1>Compare characters</h1><p>Select two characters to compare their recorded universe details, abilities, and attributes.</p></header>
    {optionsQuery.error ? <Status s={optionsQuery} /> : <>
      <div className="compare-pickers">
        <ChangePicker label="Character 1" selected={first} otherId={secondId} options={options} loading={optionsQuery.loading} onSelect={id => updateSelection('first', id)} onClear={() => updateSelection('first', null)} />
        <ChangePicker label="Character 2" selected={second} otherId={firstId} options={options} loading={optionsQuery.loading} onSelect={id => updateSelection('second', id)} onClear={() => updateSelection('second', null)} />
      </div>
      <div className="compare-action-row">
        <button type="button" className="compare-submit" disabled={firstId == null || secondId == null || firstId === secondId} onClick={handleCompare}>Compare characters</button>
        {firstId != null && firstId === secondId && <p role="alert">Choose two different characters.</p>}
      </div>
      {!firstId || !secondId ? <div className="compare-empty"><Swords size={30} aria-hidden="true" /><h2>Choose two characters</h2><p>Search above to begin a side-by-side comparison.</p></div> : compared ? detailsQuery.loading ? <p className="compare-loading" role="status">Loading character details…</p> : detailsQuery.error ? <Status s={detailsQuery} /> : <>
        <section className="compare-hero" aria-label="Selected characters">
          {[first, second].map((character, index) => <article className="compare-hero-card" key={character?.id ?? index}>
            {character && character.image_url && !failedImages.has(character.id) ? <img className="compare-hero-image" src={character.image_url} alt={character.name} onError={() => setFailedImages(previous => new Set(previous).add(character.id))} /> : <div className="compare-hero-image compare-hero-placeholder" aria-label="Character image unavailable">{character?.name.slice(0, 1) ?? '?'}</div>}
            <div className="compare-hero-info"><p>{universeNames(character) || 'Universe unavailable'}</p><h2>{character?.name}</h2><span>{character?.alias || 'Alias unavailable'}</span></div>
          </article>)}
          <span className="compare-vs" aria-label="versus">VS</span>
        </section>
        <section className="compare-attributes" aria-label="Character attributes">
          {fields.map(([label, key]) => {
            const left = displayValue(first, firstVersions, key)
            const right = displayValue(second, secondVersions, key)
            const different = left !== right
            return <article className={`compare-attribute${different ? ' is-different' : ''}`} key={key}>
              <h3>{label}</h3><div><p><span>{first?.name}</span>{left}</p><p><span>{second?.name}</span>{right}</p></div>
            </article>
          })}
        </section>
        <section className="compare-analysis"><div className="compare-analysis-title"><ShieldAlert size={19} aria-hidden="true" /><div><h2>Attribute analysis</h2><p>Qualitative {selectedUniverse?.universes?.name ?? 'universe'} tiers compare recorded capability evidence. A tied category awards half a point to each character.</p></div></div>
          <div className="compare-analysis-grid">{analysis.map(result => {
            const winner = result.outcome === 'left' ? first : result.outcome === 'right' ? second : undefined
            const leftEvidence = result.left.evidence || 'Information unavailable'
            const rightEvidence = result.right.evidence || 'Information unavailable'
            const winnerAssessment = result.outcome === 'left' ? result.left : result.right
            return <article className={`compare-result ${result.outcome}`} key={result.key}>
              <div className="compare-result-heading"><span>{result.label}</span><b>{result.outcome === 'tie' ? 'TIE' : result.outcome === 'unknown' ? 'UNRESOLVED' : 'CATEGORY WINNER'}</b></div>
              <strong className="compare-result-winner">{winner?.name ?? (result.outcome === 'tie' ? 'Draw' : 'Needs more evidence')}</strong>
              <p className="compare-result-reason">{steveTonyDraw ? 'This matchup is set as a draw. Neither character receives a category win.' : result.outcome === 'tie' ? `Both are assessed at the ${result.left.tier} tier. ${first?.name}: ${leftEvidence} ${second?.name}: ${rightEvidence}` : result.outcome === 'unknown' ? 'A consistent tier is not recorded for both characters, so no winner is assigned.' : `${winner?.name} has the edge at the ${winnerAssessment.tier} tier. ${first?.name}: ${leftEvidence} ${second?.name}: ${rightEvidence}`}</p>
              <div className="compare-result-evidence"><p className={result.outcome === 'left' ? 'is-winner' : ''}><b>{first?.name}</b>{result.left.tier && <em>{result.left.tier}</em>}<span>{leftEvidence}</span></p><p className={result.outcome === 'right' ? 'is-winner' : ''}><b>{second?.name}</b>{result.right.tier && <em>{result.right.tier}</em>}<span>{rightEvidence}</span></p></div>
            </article>
          })}</div>
          <section className={`compare-overall ${overall}`} aria-label="Overall winner">
            <div className="compare-overall-copy"><p className="compare-overall-kicker">{overall === 'draw' ? 'OVERALL RESULT' : 'OVERALL WINNER'}</p><h3>{overall === 'draw' ? 'DRAW' : overall === 'uncertain' ? 'No clear winner' : overallCharacter?.name}</h3>
              <p>{unknownCount ? `${unknownCount} of 5 categories remain unresolved. ` : ''}Category points: {first?.name} {scoreText(points.left)} – {scoreText(points.right)} {second?.name}. Ties count as half a point; no power-level numbers are used.</p>
            </div>
            {overallCharacter && <div className="compare-overall-avatar">{overallCharacter.image_url ? <img src={overallCharacter.image_url} alt={overallCharacter.name} /> : <span>{overallCharacter.name.slice(0, 1)}</span>}</div>}
          </section>
          <p className="compare-no-overall">Results use the {selectedUniverse?.universes?.name ?? 'selected universe'} versions and their standard abilities and equipment. An overall winner is shown only when the category lead exceeds all unresolved categories.</p>
        </section>
      </> : <div className="compare-empty"><ArrowLeftRight size={27} aria-hidden="true" /><h2>Ready when you are</h2><p>Press Compare characters to load the selected records.</p></div>}
    </>}
  </div>
}
