import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
const cors = { 'Access-Control-Allow-Origin': Deno.env.get('SITE_ORIGIN') ?? '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-request-id', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Expose-Headers': 'x-request-id', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' }
type Trace = { requestId: string; startedAt: number }
const reply = (b: unknown, s = 200, requestId?: string) => Response.json(b, { status: s, headers: { ...cors, ...(requestId ? { 'x-request-id': requestId } : {}) } })
const sanitize = (value: unknown) => String(value ?? '').replace(/AIza[\w-]{20,}/g, '[redacted-key]').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').replace(/(?:api[_-]?key|authorization)\s*[:=]\s*\S+/gi, '[redacted-credential]').replace(/[\r\n\t]+/g, ' ').slice(0, 320)
function providerCategory(message: unknown) {
  const text = String(message ?? '').toLowerCase()
  if (/api.?key|credential|permission|unauthor/.test(text)) return 'credential_or_permission_rejected'
  if (/quota|rate.?limit|resource.?exhausted|billing|spend.?cap/.test(text)) return 'quota_or_billing_limit'
  if (/model.*(not found|unsupported|not available)|not found.*model/.test(text)) return 'model_unavailable'
  if (/invalid argument|invalid request|malformed/.test(text)) return 'request_rejected'
  if (/overload|unavailable|internal server|temporar|backend error/.test(text)) return 'upstream_unavailable'
  return 'provider_error'
}
async function timedDb<T>(trace: Trace, operation: string, run: () => Promise<T>): Promise<T> {
  const startedAt = performance.now()
  try {
    const result = await run() as any
    console.info('assistant.database', { requestId: trace.requestId, operation, durationMs: Math.round(performance.now() - startedAt), status: result?.error ? 'error' : 'ok', ...(result?.error ? { errorCode: result.error.code ?? null, errorClass: providerCategory(result.error.message) } : {}) })
    return result
  } catch (error) {
    console.error('assistant.database', { requestId: trace.requestId, operation, durationMs: Math.round(performance.now() - startedAt), status: 'error', errorCode: sanitize((error as any)?.code ?? ''), errorClass: providerCategory((error as Error)?.message) })
    throw error
  }
}
const LABELS = ['Confirmed', 'Interpretation', 'Fan theory', 'Unverified', 'Insufficient information']
type Src = { label: string; url?: string }
type Hit = { text: string; src: Src; theory?: boolean }
type Answer = { text: string; label: string; mode: string; sources: Src[] }
const NONLATIN = /[^\x00-\x7F]/
const longest = (xs: any[], key: string, q: string) => xs.filter(x => q.includes(String(x[key]).toLowerCase())).sort((a, b) => b[key].length - a[key].length)

type Intent = 'casual' | 'marvel' | 'versus'
function classifyIntent(q: string, past: any[]): Intent {
  if (/\b(?:vs\.?|versus|who\s+would\s+win|who\s+wins|fight\s+between|battle\s+between)\b/i.test(q)) return 'versus'
  if (/^\s*(?:hi|hello|hey(?:\s+bro)?|good\s+morning|good\s+afternoon|good\s+evening|how are you\??|what'?s up\??|sup\??|thanks|thank you|who are you\??|what can you do\??|tell me something interesting\.?)[!.\s]*$/i.test(q)) return 'casual'
  const prior = past.slice(-4).map(m => String(m.content ?? '')).join(' ')
  const marvelSignal = /\b(?:marvel|mcu|comics?|avengers?|x-men|fantastic four|infinity stones?|multiverse|tva|stan lee|superhero(?:es)?|villain|spider-man|iron man|captain america|thor|hulk|thanos|wanda|scarlet witch|doctor strange|vision|sentry|wolverine|deadpool|batman|superman|loki|guardians of the galaxy|black panther|captain marvel)\b/i
  if (marvelSignal.test(q) || marvelSignal.test(prior)) return 'marvel'
  return 'casual'
}

function battleNames(q: string): [string, string] | null {
  const match = q.match(/^\s*(?:compare\s+)?(.+?)\s+(?:vs\.?|versus|against)\s+(.+?)(?:\s*[?!.,].*)?\s*$/i)
  if (match) return [match[1].trim(), match[2].trim()]
  const who = q.match(/who\s+(?:would\s+)?win\s+(?:in\s+)?(?:a\s+)?(?:fight|battle)?\s*(?:between\s+)?(.+?)\s+and\s+(.+?)(?:\s*[?!.,].*)?\s*$/i)
  return who ? [who[1].trim(), who[2].trim()] : null
}

async function directLookup(db: any, q: string, trace: Trace): Promise<Answer | null> {
  const lq = q.toLowerCase(), ok = (text: string, sources: Src[]): Answer => ({ text, label: 'Confirmed', mode: 'direct', sources })
  const movies = await timedDb(trace, 'direct_movie_lookup', () => db.from('movies').select('id,title,release_date,runtime_min,director').limit(500))
  if (movies.error) throw movies.error
  const m = longest(movies.data ?? [], 'title', lq)[0]
  if (m) {
    const s = [{ label: `Movie record: ${m.title}`, url: `/movies/${m.id}` }]
    if (/\b(runtime|how long)\b/.test(lq) && m.runtime_min) return ok(`${m.title} runs ${m.runtime_min} minutes.`, s)
    if (/\b(release|released|when)\b/.test(lq) && m.release_date) return ok(`${m.title} was released on ${m.release_date}.`, s)
    if (/\bdirect/.test(lq) && m.director) return ok(`${m.title} was directed by ${m.director}.`, s)
    if (/\b(cast|actor|who played)\b/.test(lq)) {
      const { data, error } = await timedDb(trace, 'direct_movie_cast_lookup', () => db.from('movie_cast').select('character_name,actors(name)').eq('movie_id', m.id).order('billing').limit(10))
      if (error) throw error
      if (data?.length) return ok(`Cast of ${m.title}: ${data.map((c: any) => `${c.actors.name} as ${c.character_name ?? 'unlisted role'}`).join(', ')}.`, s)
    }
  }
  const characters = await timedDb(trace, 'direct_character_lookup', () => db.from('characters').select('id,name').limit(500))
  if (characters.error) throw characters.error
  const c = longest(characters.data ?? [], 'name', lq)[0]
  if (c && /\b(appear|appearances|movies)\b/.test(lq)) {
    const { data, error } = await timedDb(trace, 'direct_character_appearance_lookup', () => db.from('character_versions').select('universes(name),character_appearances(movies(title,release_date))').eq('character_id', c.id))
    if (error) throw error
    const lines = (data ?? []).filter((v: any) => v.character_appearances.length).map((v: any) => `${v.universes.name}: ${v.character_appearances.map((a: any) => `${a.movies.title} (${a.movies.release_date?.slice(0, 4) ?? 'n.d.'})`).join(', ')}`)
    if (lines.length) return ok(`${c.name} appears in:\n- ${lines.join('\n- ')}`, [{ label: `Character record: ${c.name}`, url: `/characters/${c.id}` }])
  }
  return null
}

async function databaseSearch(db: any, q: string, trace: Trace): Promise<{ hits: Hit[]; exact: boolean }> {
  const hits: Hit[] = [], row = (k: any): Hit => ({ text: k.content, src: { label: k.title, url: k.url ?? k.sources?.url } })
  let { data, error } = await timedDb(trace, 'verified_knowledge_search', () => db.from('knowledge_chunks').select('id,title,content,sources(url)').eq('verified', true).textSearch('fts', q, { type: 'plain', config: 'english' }).limit(5))
  if (error) throw error
  let exact = Boolean(data?.length)
  if (!exact) {
    const fallback = await timedDb(trace, 'knowledge_search_rpc', () => db.rpc('search_knowledge', { q, n: 5 }))
    if (fallback.error) throw fallback.error
    data = fallback.data
  }
  hits.push(...(data ?? []).map(row))
  const characters = await timedDb(trace, 'character_name_search', () => db.from('characters').select('id,name').limit(500))
  if (characters.error) throw characters.error
  const named = longest(characters.data ?? [], 'name', q.toLowerCase()).slice(0, 3)
  if (named.length) {
    const { data: vs, error: versionsError } = await timedDb(trace, 'character_profile_search', () => db.from('character_versions').select('character_id,biography,origin,main_story,strength,speed,durability,intelligence,combat_skills,strengths,weaknesses,characters(name),universes(name),character_powers(name)').in('character_id', named.map((c: any) => c.id)))
    if (versionsError) throw versionsError
    for (const v of vs ?? []) {
      const cleanTier = (value: unknown) => typeof value === 'string' ? value.replace(/^\[tier:[a-z]+\]\s*/i, '') : value
      const facts = { biography: v.biography, origin: v.origin, story: v.main_story, powers: v.character_powers.map((p: any) => p.name).join(', '), strength: cleanTier(v.strength), speed: cleanTier(v.speed), durability: cleanTier(v.durability), intelligence: cleanTier(v.intelligence), combat: cleanTier(v.combat_skills), strengths: v.strengths, weaknesses: v.weaknesses }
      hits.push({ text: Object.entries(facts).filter(([, x]) => x).map(([k, x]) => `${k}: ${x}`).join('. '), src: { label: `${v.characters.name} (${v.universes.name}) profile`, url: `/characters/${v.character_id}` } })
      exact = true
    }
  }
  const w = (q.match(/[a-z0-9]{4,}/gi) ?? []).sort((a, b) => b.length - a.length)[0]
  if (w && /theor/i.test(q)) {
    const { data: ts, error: theoryError } = await timedDb(trace, 'approved_theory_search', () => db.from('fan_theories').select('id,title,body').eq('status', 'approved').or(`title.ilike.%${w}%,body.ilike.%${w}%`).limit(3))
    if (theoryError) throw theoryError
    hits.push(...(ts ?? []).map((t: any) => ({ text: t.body, src: { label: `Fan theory: ${t.title}` }, theory: true })))
  }
  return { hits, exact }
}

async function gemini(system: string, contents: unknown[], trace: Trace): Promise<string> {
  const key = Deno.env.get('GEMINI_API_KEY')
  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.8-flash'
  if (!key) {
    console.error('assistant.gemini.configuration', { requestId: trace.requestId, model, keyConfigured: false, status: 503, durationMs: 0 })
    throw Object.assign(new Error('GEMINI_API_KEY is not configured'), { fatal: true, status: 503, publicMessage: 'The Gemini API key is missing from this Edge Function’s Supabase secrets.' })
  }
  for (let attempt = 0; ; attempt++) {
    const startedAt = performance.now()
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents }) })
      if (!r.ok) {
        const durationMs = Math.round(performance.now() - startedAt)
        const rawBody = await r.text()
        let providerError: any = null
        try { providerError = JSON.parse(rawBody)?.error ?? null } catch { /* avoid logging an unstructured provider body */ }
        const providerCode = sanitize(providerError?.status ?? providerError?.code ?? '') || null
        const detail = providerCategory(providerError?.message)
        console.error('assistant.gemini.error', { requestId: trace.requestId, model, status: r.status, providerCode, durationMs, attempt: attempt + 1, detail })
        if (r.status >= 500 && attempt < 1) { await new Promise(resolve => setTimeout(resolve, 500)); continue }
        const publicMessage = r.status === 429
          ? `Gemini returned HTTP 429 (${providerCode ?? detail}). Check Gemini API quota or billing.`
          : r.status === 401 || r.status === 403
            ? `Gemini rejected its configured credentials (HTTP ${r.status}, ${detail}). Replace or verify GEMINI_API_KEY.`
            : r.status === 404
              ? `Gemini returned HTTP 404 (${detail}) for model ${model}. Verify GEMINI_MODEL availability.`
              : `Gemini returned HTTP ${r.status}${providerCode ? ` (${providerCode})` : ''} (${detail}).`
        throw Object.assign(new Error(`Gemini HTTP ${r.status}${providerCode ? ` ${providerCode}` : ''}`), { fatal: true, status: r.status === 429 ? 429 : r.status === 401 || r.status === 403 ? 503 : 502, publicMessage })
      }
      const durationMs = Math.round(performance.now() - startedAt)
      let response: any
      try { response = await r.json() } catch (error) {
        console.error('assistant.gemini.parse_error', { requestId: trace.requestId, model, status: r.status, durationMs, error: sanitize((error as Error).message) })
        throw Object.assign(new Error('Gemini returned invalid JSON'), { fatal: true, status: 502, publicMessage: `Gemini returned HTTP ${r.status} but its response was not valid JSON.` })
      }
      const text = response?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('').trim()
      if (!text) {
        const finishReason = sanitize(response?.candidates?.[0]?.finishReason ?? 'no candidate')
        console.error('assistant.gemini.empty_response', { requestId: trace.requestId, model, status: r.status, durationMs, finishReason })
        throw Object.assign(new Error(`Gemini returned no text (${finishReason})`), { fatal: true, status: 502, publicMessage: `Gemini returned HTTP ${r.status} without answer text (${finishReason}).` })
      }
      console.info('assistant.gemini.success', { requestId: trace.requestId, model, status: r.status, durationMs, attempt: attempt + 1 })
      return text
    } catch (e) {
      if ((e as any).fatal) throw e
      const durationMs = Math.round(performance.now() - startedAt)
      console.error('assistant.gemini.transport_error', { requestId: trace.requestId, model, status: null, durationMs, attempt: attempt + 1, errorName: sanitize((e as any)?.name ?? 'Error'), error: sanitize((e as any)?.message ?? 'Gemini transport failed') })
      if (attempt >= 1) throw Object.assign(e instanceof Error ? e : new Error('Gemini request failed'), { status: 502, publicMessage: `Gemini request failed after ${attempt + 1} attempts: ${sanitize((e as any)?.name ?? 'network error')}.` })
      await new Promise(r => setTimeout(r, 600))
    }
  }
}

const generateWithGemini = async (q: string, hits: Hit[], past: any[], trace: Trace, intent: Intent) => {
  const context = hits.map((h, i) => `[${i + 1}] (${h.theory ? 'FAN THEORY, not canon' : 'VERIFIED'}) ${h.src.label}: ${h.text}`).join('\n')
  const base = 'You are MARVELVERSE, a warm, natural conversational assistant and knowledgeable Marvel expert. Respond naturally to greetings, small talk, identity questions, and general topics; never answer casual conversation with an insufficient-information disclaimer. Maintain follow-up context. Reply in the language and tone the user uses (including Tamil or Tanglish). Keep MCU, comics, Sony, and other continuities distinct. Treat provided verified context as the preferred evidence and never present fan theories as canon. Never invent specific feats, issue numbers, quotes, sources, or canon claims. If evidence is incomplete, explain the uncertainty conversationally and distinguish established facts from interpretation.'
  const battle = intent === 'versus'
  const system = `${base}${battle ? `\nFor a versus question, explicitly state the assumed versions (use MCU for MCU characters and mainstream comics versions for comic characters when unspecified; clearly flag this assumption and invite another version). Compare actual demonstrated feats and explain both sides fairly. Do not invent numeric power levels or default to a tie. Select a winner when evidence supports one; if genuinely condition-dependent, explain the conditions and give the most likely outcome under the stated assumptions. Use exactly these concise sections: **Winner**, **Strength comparison**, **Speed comparison**, **Durability comparison**, **Special abilities**, **Combat experience**, **Final verdict**, **Difficulty** (low, moderate, high, or extreme).` : ''}`
  const contextBlock = context ? `RETRIEVED VERIFIED KNOWLEDGE (use where relevant; distinguish canon and theory):\n${context}` : 'No matching verified database entries were retrieved. Use reliable general knowledge cautiously; do not claim database verification, and be transparent if a specific feat is uncertain.'
  const contents = [...past.map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: String(m.content).slice(0, 1500) }] })), { role: 'user', parts: [{ text: `${contextBlock}\n\nQUESTION: ${q}` }] }]
  return gemini(system, contents, trace)
}

const validateSources = (hits: Hit[]): Src[] => [...new Map(hits.filter(h => !h.theory).map(h => [h.src.label, h.src])).values()]
function classifyAnswer(raw: string, hits: Hit[]) {
  const m = /^LABEL:\s*(.+)$/im.exec(raw)
  let label = LABELS.find(l => m?.[1].toLowerCase().startsWith(l.toLowerCase())) ?? 'Interpretation'
  if (hits.some(h => h.theory) && label === 'Confirmed') label = 'Interpretation'
  return { label, text: raw.replace(/^LABEL:.*\n?/im, '').trim() }
}
function fallbackAnswer(hits: Hit[], exact: boolean, mode: string): Answer {
  if (!hits.length) return { text: 'MARVELVERSE does not have enough verified information to answer this yet.', label: 'Insufficient information', mode, sources: [] }
  const facts = hits.filter(h => !h.theory), theories = hits.filter(h => h.theory)
  const text = [facts.length && `${exact ? '## Verified information' : "## I couldn't find an exact match. Closest verified entries"}\n${facts.slice(0, 3).map(h => `**${h.src.label}**\n${h.text}`).join('\n\n')}`,
    theories.length && `## Fan theories (not canon)\n${theories.map(h => `**${h.src.label}**\n${h.text}`).join('\n\n')}`].filter(Boolean).join('\n\n')
  return { text, label: !facts.length ? 'Fan theory' : exact ? 'Confirmed' : 'Insufficient information', mode, sources: validateSources(hits) }
}

async function answerEngine(db: any, q: string, past: any[], trace: Trace): Promise<Answer> {
  const intent = classifyIntent(q, past)
  if (intent === 'marvel') {
    const direct = await directLookup(db, q, trace)
    if (direct) return direct
  }
  let hits: Hit[] = []
  if (intent !== 'casual') {
    const battle = intent === 'versus' ? battleNames(q) : null
    if (battle) {
      const results = await Promise.all(battle.map(name => databaseSearch(db, name, trace)))
      hits = results.flatMap(result => result.hits)
      if (hits.length < 2) {
        const broad = await databaseSearch(db, q, trace)
        hits.push(...broad.hits)
      }
    } else {
      hits = (await databaseSearch(db, q, trace)).hits
    }
    hits = [...new Map(hits.map(h => [`${h.src.label}\n${h.text}`, h])).values()].slice(0, 12)
  }
  const credit = await timedDb(trace, 'ai_quota_check', () => db.rpc('take_ai_credit'))
  if (credit.error) throw Object.assign(new Error('Could not check the AI request limit.'), { status: 503, publicMessage: 'The AI request limit could not be checked. Please retry.' })
  if (!credit.data) throw Object.assign(new Error('AI request limit reached'), { status: 429, publicMessage: 'You have reached the limit of 20 AI answers per hour. Please retry later.' })
  const generated = classifyAnswer(await generateWithGemini(q, hits, past, trace, intent), hits)
  if (!generated.text) throw Object.assign(new Error('Empty generated answer'), { status: 502, publicMessage: 'The AI provider returned an empty answer. Please retry.' })
  const label = generated.label === 'Insufficient information' && intent === 'casual' ? 'Unverified' : generated.label
  return { ...generated, label, mode: intent === 'casual' ? 'conversation' : intent, sources: validateSources(hits) }
}

Deno.serve(async req => {
  const trace: Trace = { requestId: crypto.randomUUID(), startedAt: performance.now() }
  let conversationId: string | null = null
  try {
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'x-request-id': trace.requestId } })
    if (req.method !== 'POST') return reply({ error: 'Use POST to send a chat message.', requestId: trace.requestId }, 405, trace.requestId)
    const body = await req.json(), question = String(body.question ?? '').trim()
    if (!question || question.length > 1000) return reply({ error: 'Ask a question of up to 1000 characters.', requestId: trace.requestId }, 400, trace.requestId)
    const supabaseUrl = Deno.env.get('SUPABASE_URL'), apikey = req.headers.get('apikey'), authorization = req.headers.get('Authorization') ?? ''
    if (!supabaseUrl || !apikey) return reply({ error: 'The assistant function is missing its Supabase configuration.', requestId: trace.requestId }, 503, trace.requestId)
    const db = createClient(supabaseUrl, apikey, { global: { headers: { Authorization: authorization } } })
    const token = authorization.replace(/^Bearer\s+/i, '')
    const { data: { user }, error: authError } = await timedDb(trace, 'auth_user_verify', () => db.auth.getUser(token))
    if (authError) console.error('assistant.auth.failed', { requestId: trace.requestId, status: 401, error: sanitize(authError.message) })
    if (!user) return reply({ error: 'Log in to use the assistant.', requestId: trace.requestId }, 401, trace.requestId)
    conversationId = /^[0-9a-f-]{36}$/i.test(body.conversationId ?? '') ? body.conversationId : null
    if (!conversationId) {
      const c = await timedDb(trace, 'conversation_create', () => db.from('conversations').insert({ title: question.slice(0, 60) }).select('id').single())
      if (c.error) throw c.error
      conversationId = c.data.id
    }
    const history = await timedDb(trace, 'conversation_history_load', () => db.from('messages').select('role,content').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(7))
    if (history.error) throw Object.assign(history.error, { status: 404, publicMessage: 'Conversation not found or not accessible.' })
    const past = (history.data ?? []).reverse()
    if (body.regenerate) past.pop()
    else if (past.at(-1)?.role === 'user' && past.at(-1)?.content === question) past.pop()
    else {
      const m = await timedDb(trace, 'user_message_insert', () => db.from('messages').insert({ conversation_id: conversationId, role: 'user', content: question }))
      if (m.error) return reply({ error: 'Conversation not found or not accessible.', conversationId, requestId: trace.requestId }, 404, trace.requestId)
    }
    const a = await answerEngine(db, question, past, trace)
    const saved = await timedDb(trace, 'assistant_message_insert', () => db.from('messages').insert({ conversation_id: conversationId, role: 'assistant', content: a.text, label: a.label, mode: a.mode, sources: a.sources }).select().single())
    if (saved.error) throw saved.error
    const updated = await timedDb(trace, 'conversation_timestamp_update', () => db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId))
    if (updated.error) throw updated.error
    return reply({ conversationId, message: saved.data, requestId: trace.requestId }, 200, trace.requestId)
  } catch (e) {
    const error = e as any
    const status = error.status ?? 500
    console.error('assistant.request.failed', { requestId: trace.requestId, status, errorCode: sanitize(error.code ?? ''), errorClass: providerCategory(error.message) })
    return reply({ error: error.publicMessage ?? 'The assistant could not complete this request. Check the Edge Function logs and retry.', ...(conversationId ? { conversationId } : {}), requestId: trace.requestId }, status, trace.requestId)
  } finally {
    console.info('assistant.request.completed', { requestId: trace.requestId, totalDurationMs: Math.round(performance.now() - trace.startedAt) })
  }
})
