import { createClient } from '@supabase/supabase-js'

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

// Curated MCU facts for the five requested comparison matchups. Fields are
// descriptive because the catalogue has no consistent numeric rating scale.
const profiles = [
  {
    name: 'Tony Stark', biography: 'Genius inventor and industrialist Tony Stark built successive suits of powered armour and became the hero Iron Man.',
    origin: 'Human; born in New York City. His first armoured suit was built while he was held captive in Afghanistan.',
    strength: 'Human without armour; greatly increased by the Iron Man suit.', speed: 'Human without armour; suit enables high-speed flight.', durability: 'Human without armour; powered armour provides substantial protection.', intelligence: 'Genius-level engineering and scientific intelligence.',
    combat_skills: 'Armoured combat, rapid tactical adaptation and weapons systems operation.', strengths: 'Engineering, improvisation and advanced armour.', teams: ['Avengers'],
    powers: [['Powered armour', 'Repulsors, flight, enhanced strength and armour protection are provided by his suits.'], ['Repulsor blasts', 'Energy projections emitted by the suit gauntlets.']]
  },
  {
    name: 'Steve Rogers', biography: 'A determined but physically frail volunteer, Steve Rogers became Captain America after the Super-Soldier treatment and served in the Second World War.',
    origin: 'Born in Brooklyn, New York; transformed by the US Army Super-Soldier program.',
    strength: 'Enhanced beyond ordinary human limits by the Super-Soldier treatment.', speed: 'Enhanced speed, agility and reaction time.', durability: 'Enhanced endurance and resistance to injury; not invulnerable.', intelligence: 'High tactical judgement and battlefield leadership.',
    combat_skills: 'Expert hand-to-hand fighter, trained soldier and battlefield tactician.', strengths: 'Leadership, discipline and the ability to adapt under pressure.', teams: ['Avengers', 'Howling Commandos'],
    powers: [['Enhanced physiology', 'The Super-Soldier treatment enhanced strength, speed, stamina, agility and healing.'], ['Shield combat', 'Highly skilled use of his vibranium shield in defence and combat.']]
  },
  {
    name: 'Thor Odinson', biography: 'Thor is an Asgardian prince and warrior who protects the Nine Realms and later joins the Avengers.',
    origin: 'Asgardian, son of Odin; raised in Asgard and active across the Nine Realms.',
    strength: 'Asgardian strength far beyond human limits.', speed: 'Superhuman movement and reactions; can travel rapidly through flight and realm-traversal means.', durability: 'Highly durable Asgardian physiology; withstands extreme impacts and environments.', intelligence: 'Experienced strategic and combat knowledge, developed over centuries.',
    combat_skills: 'Centuries of close-quarters and armed combat experience.', strengths: 'Asgardian physique, battle experience and command of thunder and lightning.', teams: ['Avengers', 'Revengers'],
    powers: [['Thunder and lightning', 'Can summon and direct lightning and storm energy.'], ['Asgardian physiology', 'Superhuman strength, durability, longevity and stamina.'], ['Flight', 'Can fly with Stormbreaker and through his powers.']]
  },
  {
    name: 'Bruce Banner', biography: 'Scientist Bruce Banner was exposed to gamma radiation and transforms into the Hulk when overwhelmed by anger or stress.',
    origin: 'Human scientist; gamma-radiation accident created his Hulk transformations.',
    strength: 'Hulk strength is extraordinary and increases with emotional intensity; Banner is human when not transformed.', speed: 'Hulk can move and leap at superhuman speed; Banner is human.', durability: 'Hulk has exceptional durability and regenerative capacity; Banner is human.', intelligence: 'Genius-level scientist as Banner; retains varying levels of intellect in Hulk forms.',
    combat_skills: 'Hulk relies on immense physical force; Banner has scientific expertise rather than formal combat training.', strengths: 'Gamma-powered transformation, resilience and scientific knowledge.', teams: ['Avengers'],
    powers: [['Hulk transformation', 'Gamma exposure causes transformation into a powerful Hulk form.'], ['Gamma-enhanced strength', 'Hulk possesses immense physical strength and resilience.']]
  },
  {
    name: 'Wanda Maximoff', biography: 'Wanda Maximoff developed powerful abilities after exposure to the Mind Stone and became known as the Scarlet Witch.',
    origin: 'Born in Sokovia; her abilities were amplified by experiments involving the Mind Stone.',
    strength: 'Human physical strength; magical power can move or restrain objects and opponents.', speed: 'Human physical speed; magic enables rapid movement and reaction in combat.', durability: 'Human without magical protection; can create defensive energy barriers.', intelligence: 'High intelligence and strong intuitive understanding of her powers.',
    combat_skills: 'Experienced in ranged magical combat, battlefield control and defensive spellwork.', strengths: 'Powerful telekinesis, energy manipulation and reality-affecting magic.', teams: ['Avengers'],
    powers: [['Telekinesis', 'Moves, restrains and manipulates objects with magical force.'], ['Energy manipulation', 'Projects and shapes red magical energy.'], ['Chaos magic', 'Can alter reality through powerful magic.']]
  },
  {
    name: 'Vision', biography: 'Vision is an artificial being created from vibranium, advanced technology and the Mind Stone, allied with the Avengers.',
    origin: 'An android created by Ultron using vibranium, with the Mind Stone and a synthetic body.',
    strength: 'Superhuman strength from his synthetic body.', speed: 'Can fly at high speed and process information rapidly.', durability: 'Vibranium body and density control provide high durability.', intelligence: 'Advanced artificial intelligence with independent reasoning.',
    combat_skills: 'Precise energy projection and aerial combat; can phase through objects.', strengths: 'Flight, density manipulation, energy projection and analytical reasoning.', teams: ['Avengers'],
    powers: [['Density manipulation', 'Can alter his density, including becoming intangible or greatly increasing physical force.'], ['Flight', 'Uses his synthetic body and energy capabilities to fly.'], ['Mind Stone energy', 'Projects energy from the Mind Stone.']]
  },
  {
    name: 'Peter Parker', biography: 'Teenager Peter Parker gained spider-like abilities after being bitten by a genetically altered spider and became Spider-Man.',
    origin: 'Human teenager from Queens, New York; acquired abilities after a spider bite.',
    strength: 'Superhuman strength compared with an ordinary human.', speed: 'Enhanced agility, reflexes and rapid movement.', durability: 'More resilient than an ordinary human, but still vulnerable to serious injury.', intelligence: 'Highly intelligent student with strong scientific and engineering aptitude.',
    combat_skills: 'Agile close-quarters fighter who combines movement, spider-sense and web tactics.', strengths: 'Spider-sense, agility, wall-crawling and inventive web use.', teams: ['Avengers'],
    powers: [['Spider-like physiology', 'Enhanced strength, agility, reflexes and the ability to cling to surfaces.'], ['Spider-sense', 'A danger sense that warns him of imminent threats.'], ['Web-shooters', 'Uses self-made devices to fire webbing.']]
  },
  {
    name: 'Stephen Strange', biography: 'Former neurosurgeon Stephen Strange studied the mystic arts after a car accident ended his surgical career and became a Master of the Mystic Arts.',
    origin: 'Human surgeon from New York who trained at Kamar-Taj after a serious car accident.',
    strength: 'Human physical strength; magic can project force and restrain opponents.', speed: 'Human physical speed; spells and portals enable rapid repositioning.', durability: 'Human without magical protection; can create shields and other defences.', intelligence: 'Exceptional medical and scientific intellect, with extensive study of the mystic arts.',
    combat_skills: 'Skilled spellcaster using shields, bindings, portals and tactical magical constructs.', strengths: 'Broad magical knowledge, quick strategic thinking and portal creation.', teams: ['Avengers', 'Masters of the Mystic Arts'],
    powers: [['Mystic arts', 'Uses spells and magical energy for defence, binding and attack.'], ['Portal creation', 'Creates portals with a Sling Ring.'], ['Astral projection', 'Can separate and project his astral form.']]
  },
  {
    name: 'Carol Danvers', biography: 'Air Force pilot Carol Danvers gained cosmic energy powers after an encounter involving a Kree engine and became Captain Marvel.',
    origin: 'Human from Earth whose abilities were changed by exposure to energy from a Kree light-speed engine.',
    strength: 'Superhuman strength enhanced by her cosmic-energy powers.', speed: 'Can fly at extremely high speed, including through space.', durability: 'Highly durable and can absorb energy.', intelligence: 'Skilled pilot and military officer with strong tactical judgement.',
    combat_skills: 'Experienced military pilot and close-quarters combatant.', strengths: 'Flight, energy absorption and powerful energy projection.', teams: ['Avengers', 'Starforce'],
    powers: [['Cosmic energy manipulation', 'Absorbs and projects energy as powerful blasts.'], ['Flight', 'Flies through the atmosphere and space.'], ['Enhanced physiology', 'Cosmic energy grants superhuman strength and durability.']]
  },
  {
    name: 'Thanos', biography: 'Thanos is a powerful Titan who sought the Infinity Stones to eliminate half of all life, believing this would prevent universal scarcity.',
    origin: 'Titan; a powerful member of the Titan species.',
    strength: 'Naturally superhuman; greatly increased while wielding the Infinity Stones.', speed: 'Combat speed and reactions beyond ordinary humans.', durability: 'Extremely durable and able to withstand powerful attacks; the Infinity Stones add further power.', intelligence: 'Highly intelligent, patient and strategically capable.',
    combat_skills: 'Experienced hand-to-hand combatant and tactician who adapts to opponents.', strengths: 'Titan physiology, strategic planning and mastery of the Infinity Stones when assembled.', teams: [],
    powers: [['Titan physiology', 'Grants superhuman strength, durability and longevity.'], ['Infinity Stones', 'When wielded together, the Stones provide control over fundamental aspects of existence.']]
  }
]

// Qualitative, evidence-based comparisons. The ordered words are category
// rubrics, not numeric power levels; the evidence remains in the public fields.
const comparisonTiers = {
  'Tony Stark': { strength: 'superhuman', speed: 'flight', durability: 'extreme', intelligence: 'genius', combat_skills: 'skilled' },
  'Steve Rogers': { strength: 'enhanced', speed: 'enhanced', durability: 'enhanced', intelligence: 'expert', combat_skills: 'master' },
  'Thor Odinson': { strength: 'superhuman', speed: 'flight', durability: 'extreme', intelligence: 'expert', combat_skills: 'master' },
  'Bruce Banner': { strength: 'extreme', speed: 'enhanced', durability: 'extreme', intelligence: 'genius', combat_skills: 'expert' },
  'Wanda Maximoff': { strength: 'human', speed: 'enhanced', durability: 'enhanced', intelligence: 'expert', combat_skills: 'expert' },
  Vision: { strength: 'superhuman', speed: 'flight', durability: 'extreme', intelligence: 'genius', combat_skills: 'skilled' },
  'Peter Parker': { strength: 'superhuman', speed: 'enhanced', durability: 'enhanced', intelligence: 'genius', combat_skills: 'skilled' },
  'Stephen Strange': { strength: 'human', speed: 'human', durability: 'extreme', intelligence: 'genius', combat_skills: 'master' },
  'Carol Danvers': { strength: 'superhuman', speed: 'cosmic', durability: 'extreme', intelligence: 'expert', combat_skills: 'expert' },
  Thanos: { strength: 'extreme', speed: 'enhanced', durability: 'extreme', intelligence: 'exceptional', combat_skills: 'master' }
}
const comparisonEvidenceOverrides = {
  'Stephen Strange': { speed: 'Human physical speed; Sling Ring portals enable repositioning but do not establish faster running or reactions.' }
}

async function main() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.')
  for (const profile of profiles) {
    const { data: character, error: characterError } = await db.from('characters').select('id,name,character_versions(id,universes(name))').eq('name', profile.name).maybeSingle()
    if (characterError) throw characterError
    if (!character) throw new Error(`Character not found: ${profile.name}`)
    const version = character.character_versions?.find(v => v.universes?.name === 'MCU')
    if (!version) throw new Error(`MCU character version not found: ${profile.name}`)
    const { data: current, error: readError } = await db.from('character_versions').select('biography,origin,strength,speed,durability,intelligence,combat_skills,strengths,teams').eq('id', version.id).single()
    if (readError) throw readError
    const updates = Object.fromEntries(['biography','origin','strength','speed','durability','intelligence','combat_skills','strengths','teams'].filter(key => current[key] == null || current[key] === '' || (key === 'teams' && current[key].length === 0)).map(key => [key, profile[key]]))
    for (const [key, tier] of Object.entries(comparisonTiers[profile.name])) {
      const value = current[key]
      if (typeof value === 'string') {
        const evidence = comparisonEvidenceOverrides[profile.name]?.[key] ?? value.replace(/^\[tier:[a-z]+\]\s*/i, '')
        const assessed = `[tier:${tier}] ${evidence}`
        if (value !== assessed) updates[key] = assessed
      }
    }
    if (Object.keys(updates).length) {
      const { error } = await db.from('character_versions').update(updates).eq('id', version.id)
      if (error) throw error
    }
    const { data: powers, error: powersError } = await db.from('character_powers').select('name').eq('version_id', version.id)
    if (powersError) throw powersError
    const existing = new Set((powers ?? []).map(power => power.name))
    const missing = profile.powers.filter(([name]) => !existing.has(name)).map(([name, detail]) => ({ version_id: version.id, name, detail }))
    if (missing.length) { const { error } = await db.from('character_powers').insert(missing); if (error) throw error }
    console.log(`${profile.name}: profile ${Object.keys(updates).length ? 'updated' : 'already populated'}, ${missing.length} powers added`)
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
