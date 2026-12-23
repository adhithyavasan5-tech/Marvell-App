import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
const cors = { 'Access-Control-Allow-Origin': Deno.env.get('SITE_ORIGIN') ?? '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })
const valid = (x: unknown): x is number[] => Array.isArray(x) && x.length > 0 && x.length <= 6 && x.every(Number.isInteger)
const down = 'AI analysis is unavailable. The database comparison still applies.'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  try {
    const { a, b } = await req.json()
    if (!valid(a) || !valid(b)) return reply({ error: 'Choose 1 to 6 characters per side.' }, 400)
    const db = createClient(Deno.env.get('SUPABASE_URL')!, req.headers.get('apikey') ?? '', { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const credit = await db.rpc('take_ai_credit')
    if (!credit.data) return reply({ error: 'Log in to use AI analysis. The limit is 20 an hour.' }, 429)
    const { data, error } = await db.from('character_versions').select('id,strength,speed,durability,intelligence,combat_skills,strengths,weaknesses,characters(name),universes(name),character_powers(name)').in('id', [...a, ...b])
    if (error || !data?.length) return reply({ error: 'Not enough verified information.' }, 422)
    const cleanTier = (value: unknown) => typeof value === 'string' ? value.replace(/^\[tier:[a-z]+\]\s*/i, '') : value
    const facts = data.map(d => ({ ...d, strength: cleanTier(d.strength), speed: cleanTier(d.speed), durability: cleanTier(d.durability), intelligence: cleanTier(d.intelligence), combat_skills: cleanTier(d.combat_skills) }))
    const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.8-flash'
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '', 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Compare the two Marvel sides using only the supplied facts. Keep continuities separate. Say who would likely win and why, and call it your interpretation, not canon. Say what information is missing. Under 200 words, plain text.' }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify({ sideA: facts.filter(d => a.includes(d.id)), sideB: facts.filter(d => b.includes(d.id)) }) }] }]
      })
    })
    if (!r.ok) { console.error('Gemini', r.status); return reply({ error: down }, 502) }
    const text = (await r.json()).candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
    return text ? reply({ text }) : reply({ error: down }, 502)
  } catch (e) { console.error(e); return reply({ error: down }, 500) }
})
