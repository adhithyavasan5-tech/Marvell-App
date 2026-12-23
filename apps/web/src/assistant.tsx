import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, History, LoaderCircle, MessageSquarePlus, MoreHorizontal, Pencil, Plus, Send, Sparkles, Trash2, X } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { db } from './db'
import marvelverseLogo from './marvelverse-logo.png'

type Src = { label: string; url?: string }
type Msg = { id: number; role: 'user' | 'assistant'; content: string; label?: string; mode?: string; sources?: Src[] }
type Conversation = { id: string; title: string }
const inline = (text: string) => text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => part.startsWith('**') && part.endsWith('**')
  ? <strong key={index}>{part.slice(2, -2)}</strong>
  : part.startsWith('`') && part.endsWith('`') ? <code key={index}>{part.slice(1, -1)}</code> : part)
function Md({ text }: { text: string }) {
  const lines = text.split('\n'), content = []
  for (let index = 0; index < lines.length;) {
    const line = lines[index]
    if (line.trim().startsWith('```')) {
      const code = []; index++
      while (index < lines.length && !lines[index].trim().startsWith('```')) code.push(lines[index++])
      if (index < lines.length) index++
      content.push(<pre key={`code-${index}`}><code>{code.join('\n')}</code></pre>); continue
    }
    if (line.trim().startsWith('|') && index + 1 < lines.length && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(lines[index + 1].trim())) {
      const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())
      const headers = cells(line); index += 2; const rows = []
      while (index < lines.length && lines[index].trim().startsWith('|')) rows.push(cells(lines[index++]))
      content.push(<div className="ai-table-scroll" key={`table-${index}`}><table><thead><tr>{headers.map((cell, cellIndex) => <th key={cellIndex}>{inline(cell)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headers.map((_, cellIndex) => <td key={cellIndex}>{inline(row[cellIndex] ?? '')}</td>)}</tr>)}</tbody></table></div>); continue
    }
    if (!line.trim()) { index++; continue }
    if (line.startsWith('#')) content.push(<h3 key={index}>{inline(line.replace(/^#+\s*/, ''))}</h3>)
    else if (/^[-*]\s+/.test(line)) content.push(<p className="ai-list-item" key={index}>• {inline(line.replace(/^[-*]\s+/, ''))}</p>)
    else content.push(<p key={index}>{inline(line)}</p>)
    index++
  }
  return <div className="ai-markdown">{content}</div>
}
function AiUpdateAnnouncement() {
  return <p className="ai-update-announcement">The complete AI experience will arrive in the next update.</p>
}
const SourceLink = ({ source }: { source: Src }) => source.url?.startsWith('/') ? <Link to={source.url}>{source.label}</Link>
  : source.url && /^https?:\/\//.test(source.url) ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a> : <span>{source.label}</span>

async function responseError(error: any) {
  let body: any = null
  try { body = await error?.context?.clone?.().json?.() } catch { /* the function may be unreachable */ }
  const status = error?.context?.status
  if (body?.error) return { message: body.requestId ? `${body.error} (Request ID: ${body.requestId})` : body.error, conversationId: body.conversationId as string | undefined }
  if (status === 404) return { message: 'The MARVELVERSE assistant function is not deployed to this Supabase project.' }
  if (status === 401 || status === 403) return { message: 'Your session could not be verified. Please sign in again and retry.' }
  if (!error?.context) return { message: 'Could not reach the assistant service. Check your connection and retry.' }
  return { message: error.message || 'The assistant request failed. Please retry.' }
}

export function Ask() {
  const [session, setSession] = useState<Session | null>(null)
  const [convs, setConvs] = useState<Conversation[]>([]), [cid, setCid] = useState<string | null>(null), [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [note, setNote] = useState('')
  const [hist, setHist] = useState(false), [renaming, setRenaming] = useState<string | null>(null), [title, setTitle] = useState('')
  const lastQ = useRef(''), inFlight = useRef(false), conversationRef = useRef<string | null>(null), scrollRef = useRef<HTMLDivElement>(null), inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = db.auth.onAuthStateChange((_, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])
  const loadConvs = useCallback(async () => {
    const { data, error } = await db.from('conversations').select('id,title').order('updated_at', { ascending: false })
    if (error) setErr(error.message)
    setConvs(data ?? [])
  }, [])
  useEffect(() => { if (session) void loadConvs(); else { setConvs([]); setMsgs([]); setCid(null); conversationRef.current = null } }, [session, loadConvs])
  useEffect(() => { conversationRef.current = cid }, [cid])
  useEffect(() => { const node = scrollRef.current; if (node) node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' }) }, [msgs, busy])

  async function open(id: string | null) {
    if (inFlight.current) return
    setCid(id); conversationRef.current = id; setErr(''); setNote(''); setHist(false)
    if (!id) { setMsgs([]); return }
    const { data, error } = await db.from('messages').select('*').eq('conversation_id', id).order('created_at')
    if (error) setErr(error.message)
    setMsgs(data ?? [])
  }
  async function ask(question: string, regenerate = false, retry = false) {
    if (inFlight.current || !question.trim()) return
    inFlight.current = true; setBusy(true); setErr(''); setNote(''); lastQ.current = question
    if (!regenerate && !retry) setMsgs(current => [...current, { id: -Date.now(), role: 'user', content: question }])
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    try {
      const call = db.functions.invoke('marvel-answer-engine', { body: { question, conversationId: conversationRef.current, regenerate } })
      const timeout = new Promise<never>((_, reject) => { timeoutId = setTimeout(() => reject(new Error('The assistant took too long. Please retry.')), 45000) })
      const { data, error } = await Promise.race([call, timeout])
      if (error) {
        const details = await responseError(error)
        if (details.conversationId) { setCid(details.conversationId); conversationRef.current = details.conversationId }
        throw new Error(details.message)
      }
      if (!data?.conversationId || !data?.message) throw new Error('The assistant returned an unexpected response. Please retry.')
      setCid(data.conversationId); conversationRef.current = data.conversationId
      const { data: rows, error: readError } = await db.from('messages').select('*').eq('conversation_id', data.conversationId).order('created_at')
      if (readError) throw new Error(`Reply received, but conversation history could not be refreshed: ${readError.message}`)
      setMsgs(rows ?? []); void loadConvs()
    } catch (cause) {
      setErr(cause instanceof Error ? cause.message : 'The assistant request failed. Please retry.')
    } finally { if (timeoutId) clearTimeout(timeoutId); inFlight.current = false; setBusy(false) }
  }
  async function regenerate() {
    if (inFlight.current) return
    const answer = [...msgs].reverse().find(message => message.role === 'assistant')
    const question = [...msgs].reverse().find(message => message.role === 'user')?.content
    if (!answer || !question) return
    const { error } = await db.from('messages').delete().eq('id', answer.id)
    if (error) { setErr(error.message); return }
    setMsgs(current => current.filter(message => message.id !== answer.id)); await ask(question, true)
  }
  async function save(message: Msg, index: number) {
    const question = msgs.slice(0, index).reverse().find(item => item.role === 'user')?.content ?? ''
    const { error } = await db.from('saved_answers').insert({ question, answer: message.content, label: message.label })
    setNote(error ? error.message : 'Saved to My Marvel Collection.')
  }
  async function rename(id: string) {
    const { error } = await db.from('conversations').update({ title: title.trim().slice(0, 120) || 'New chat' }).eq('id', id)
    if (error) setErr(error.message)
    setRenaming(null); void loadConvs()
  }
  async function remove(id: string) {
    const { error } = await db.from('conversations').delete().eq('id', id)
    if (error) { setErr(error.message); return }
    if (cid === id) await open(null)
    void loadConvs()
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    const question = text.trim()
    if (!question || inFlight.current) return
    setText(''); if (inputRef.current) inputRef.current.style.height = '' ; void ask(question)
  }
  function updateDraft(value: string) {
    setText(value)
    if (inputRef.current) { inputRef.current.style.height = 'auto'; inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 128)}px` }
  }
  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); inputRef.current?.form?.requestSubmit() }
  }

  if (!session) return <section className="ai-shell ai-signed-out"><img src={marvelverseLogo} alt="MARVELVERSE" /><h1>MARVELVERSE AI</h1><AiUpdateAnnouncement /><p>Sign in to ask questions and keep your conversations.</p><Link to="/login">Log in</Link></section>
  const lastAi = [...msgs].reverse().find(message => message.role === 'assistant')?.id
  return <section className="ai-shell" aria-label="MARVELVERSE AI Assistant">
    <header className="ai-header"><div className="ai-brand"><span className="ai-brand-mark"><img src={marvelverseLogo} alt="" /></span><div><p>MARVELVERSE / INTELLIGENCE</p><h1>AI Assistant</h1></div></div>
      <div className="ai-toolbar"><button type="button" className="ai-tool-button" onClick={() => void open(null)}><Plus size={16} />New chat</button><button type="button" className={`ai-tool-button${hist ? ' active' : ''}`} onClick={() => setHist(value => !value)}><History size={16} />History<span>{convs.length}</span></button></div>
    </header>
    <AiUpdateAnnouncement />
    {hist && <section className="ai-history" aria-label="Chat history"><div className="ai-history-heading"><strong>Previous conversations</strong><button type="button" className="ai-close-history" aria-label="Close history" onClick={() => setHist(false)}><X size={17} /></button></div>
      {convs.length ? convs.map(conversation => <div className={`ai-history-row${cid === conversation.id ? ' selected' : ''}`} key={conversation.id}>
        {renaming === conversation.id ? <><input aria-label="Conversation name" value={title} maxLength={120} onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void rename(conversation.id); if (event.key === 'Escape') setRenaming(null) }} /><button type="button" aria-label="Save title" onClick={() => void rename(conversation.id)}><Check size={15} /></button></>
          : <><button type="button" className="ai-history-title" onClick={() => void open(conversation.id)}>{conversation.title}</button><button type="button" aria-label={`Rename ${conversation.title}`} onClick={() => { setRenaming(conversation.id); setTitle(conversation.title) }}><Pencil size={14} /></button><button type="button" aria-label={`Delete ${conversation.title}`} onClick={() => void remove(conversation.id)}><Trash2 size={14} /></button></>}
      </div>) : <p className="ai-history-empty">No saved conversations yet.</p>}
    </section>}
    <div className="ai-conversation" ref={scrollRef} aria-live="polite">
      {!msgs.length && !busy && <div className="ai-empty-state"><span><MessageSquarePlus size={24} /></span><h2>What would you like to explore?</h2><p>Ask about Marvel characters, stories, movies, or universes.</p></div>}
      {msgs.map((message, index) => message.role === 'user'
        ? <article key={`${message.id}-${index}`} className="ai-message user"><div className="ai-message-content">{message.content}</div></article>
        : <article key={message.id} className="ai-message assistant"><div className="ai-assistant-label"><span><Sparkles size={14} />MARVELVERSE AI</span>{message.label && <em>{message.label}</em>}</div><Md text={message.content} />
          {message.mode === 'database' && <p className="ai-mode-note">Answered from the MARVELVERSE Knowledge Database.</p>}
          {!!message.sources?.length && <div className="ai-sources"><span>Sources</span>{message.sources.map((source, sourceIndex) => <span key={sourceIndex}><SourceLink source={source} /></span>)}</div>}
          <div className="ai-message-actions"><button type="button" onClick={() => { void navigator.clipboard.writeText(message.content); setNote('Copied response.') }}><Copy size={14} />Copy</button><button type="button" onClick={() => void save(message, index)}>Save</button>{message.id === lastAi && <button type="button" disabled={busy} onClick={() => void regenerate()}>Regenerate</button>}</div>
        </article>)}
      {busy && <div className="ai-typing" role="status"><span className="ai-typing-mark"><Sparkles size={14} /></span><span>MARVELVERSE AI is thinking</span><i /><i /><i /></div>}
    </div>
    {err && <div className="ai-error" role="alert"><span>{err}</span><button type="button" disabled={busy || !lastQ.current} onClick={() => void ask(lastQ.current, false, true)}>Retry</button></div>}
    {note && <p className="ai-note" role="status">{note}</p>}
    <form className="ai-composer" onSubmit={submit}><textarea ref={inputRef} rows={1} maxLength={1000} aria-label="Your question" placeholder="Ask about the Marvel universe…" value={text} onChange={event => updateDraft(event.target.value)} onKeyDown={onInputKeyDown} />
      <button className="ai-send" type="submit" aria-label="Send message" disabled={busy || !text.trim()}>{busy ? <LoaderCircle size={19} className="ai-spin" /> : <Send size={18} />}</button>
      <p>Enter to send · Shift + Enter for a new line</p>
    </form>
  </section>
}
