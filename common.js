// Shared by both pages: escaping, statuses, bee SVG, icons, Markdown, schedule copy, toast.
// The pure functions (schedText / nextRun / whenText) are also required by test.js under node.
'use strict'

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const pad2 = n => String(n).padStart(2, '0')

// Models: the name the CLI gives one, and the maker it is grouped under in a long list
const MODEL_FAMILY = [['Claude', /claude|opus|sonnet|haiku/], ['GPT', /gpt|codex|^o\d/], ['Gemini', /gemini/], ['Grok', /grok/], ['Cursor', /^auto$|composer/], ['DeepSeek', /deepseek/], ['Kimi', /kimi|moonshot/]]
const familyOf = m => (MODEL_FAMILY.find(([, re]) => re.test(String(m).toLowerCase())) || ['Other'])[0]
const modelName = (e, m) => (e.names && e.names[(e.alias && e.alias[m]) || m]) || String(m).replace(/^claude-([a-z])([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/, (_, a, b, x, y) => `${a.toUpperCase()}${b} ${x}${y ? '.' + y : ''}`)
// How hard a model thinks, from least to most
const LEVELS = ['off', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const levelName = l => (l === 'xhigh' ? 'XHigh' : l ? l[0].toUpperCase() + l.slice(1) : '')
const byLevel = list => [...list].sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b))
// What the model menu shows for a CLI. → [{id, name, levels, usual (its level when none was chosen), old, ultra, fam, vars}]
// "Gemini 4 Neon (High)" and its siblings are one model that is called by another name at each level: one row, and vars says which name
function modelRows(e) {
  const rows = [], fam = new Map()
  for (const id of e.models || []) {
    const name = modelName(e, id), mm = name.match(/^(.*\S)\s*\(([^()]+)\)$/), l = mm && mm[2].toLowerCase()
    if (l && LEVELS.includes(l)) {
      let r = fam.get(mm[1])
      if (!r) { r = { id, name: mm[1], levels: [], usual: '', old: false, ultra: false, fam: familyOf(id), vars: {} }; fam.set(mm[1], r); rows.push(r) }
      r.vars[l] = id; r.levels = byLevel([...new Set([...r.levels, l])])
    } else rows.push({ id, name, levels: byLevel((e.levels ? e.levels[id] : e.efforts) || []), usual: (e.usual || {})[id] || '', old: (e.old || []).includes(id), ultra: !!e.ultra && e.ultra[id] !== false && !!(e.levels[id] || []).length, fam: familyOf(id) })
  }
  return rows
}
// The row a bee is on, and its level there. A model that is not on the list gets a row of its own
function modelAt(e, rows, model, effort) {
  const m = (e.alias && e.alias[model]) || model, r = rows.find(x => (m ? (x.vars ? Object.values(x.vars).includes(m) : x.id === m) : x.id === e.def))
  if (!r && !m && !e.def && (e.efforts || []).length) return { row: { id: '', name: e.label, levels: e.efforts, usual: '' }, level: effort || '' }
  if (!r) return { row: m ? { id: m, name: modelName(e, m), levels: e.levels ? [] : e.efforts || [], usual: '', fam: familyOf(m), own: true } : null, level: effort || '' }
  return { row: r, level: r.vars ? Object.keys(r.vars).find(k => r.vars[k] === m) || '' : effort || '' }
}
// The level to go on with on another model: the same, or the strongest below it, or its weakest
const nearLevel = (levels, l) => (!l || !levels.length ? '' : levels.includes(l) ? l : [...levels].reverse().find(x => LEVELS.indexOf(x) <= LEVELS.indexOf(l)) || levels[0])
// The same list for a form
function modelOptions(e, cur) {
  const old = e.old || [], one = m => `<option value="${esc(m)}"${m === cur ? ' selected' : ''}>${esc(modelName(e, m))}</option>`, all = e.models || []
  return `<option value="">Default model</option>${cur && !all.includes(cur) ? one(cur) : ''}${all.filter(m => !old.includes(m)).map(one).join('')}${old.length ? `<optgroup label="Older">${all.filter(m => old.includes(m)).map(one).join('')}</optgroup>` : ''}`
}

const STATUS = {
  running: 'Running', paused: 'Paused', stopped: 'Stopped', idle: 'Idle', error: 'Error', sleeping: 'Sleeping', setup: 'Setting up',
}
const pill = (status, dotOnly) => `<span class="pill st-${status}${dotOnly ? ' dot-only' : ''}" title="${STATUS[status] || ''}"><i></i>${dotOnly ? '' : STATUS[status] || status}</span>`
const moodOf = status => (status === 'sleeping' || status === 'paused' ? 'sleep' : status === 'error' ? 'sad' : 'happy')

// Ranks: a bee climbs one rung at a time by finishing rounds, and its drawing changes with the rank
const RANKS = [
  { id: 'bronze', name: 'Bronze', at: 0, c: '#B9783F' },
  { id: 'silver', name: 'Silver', at: 5, c: '#8E9BAA' },
  { id: 'gold', name: 'Gold', at: 20, c: '#D99A1F' },
  { id: 'platinum', name: 'Platinum', at: 50, c: '#3FA79C' },
  { id: 'diamond', name: 'Diamond', at: 120, c: '#3F8FE6' },
  { id: 'master', name: 'Master', at: 300, c: '#9A5BDD' },
]
function rankOf(xp) {
  xp = Math.max(0, Math.floor(+xp || 0))
  let i = 0
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].at) i++
  const r = RANKS[i], nx = RANKS[i + 1]
  return { i, id: r.id, name: r.name, c: r.c, xp, next: nx ? nx.name : '', need: nx ? nx.at - xp : 0, pct: nx ? (xp - r.at) / (nx.at - r.at) : 1 }
}
const spark = (x, y, k, fill) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-4l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="${fill}"/>`
// What each rank wears: wing and antenna colours, and something drawn on top
const RANK_LOOK = [
  {},
  { tip: '#8E9BAA', wing: ['#fff', '#B4C0CC'], on: '<path d="M20 31.4l-3.6-2.1v4.2zM20 31.4l3.6-2.1v4.2z" fill="#AEB9C6" stroke="#6F7C8B" stroke-width=".7" stroke-linejoin="round"/><circle cx="20" cy="31.4" r="1.1" fill="#6F7C8B"/>' },
  { tip: '#E2A93A', wing: ['#FFF6DC', '#E2B95A'], on: '<path d="M20 28.3l1 2.2 2.4.3-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4-1.8-1.6 2.4-.3z" fill="#F4C445" stroke="#B9741A" stroke-width=".7" stroke-linejoin="round"/>' },
  { tip: '#3FA79C', wing: ['#DDF5F1', '#5FB8B0'], on: '<path d="M9 16.4q11-5 22 0" stroke="#3FA79C" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="13.9" r="1.9" fill="#BFF3EC" stroke="#2A857B" stroke-width=".7"/>' },
  { tip: '#3F8FE6', wing: ['#D9E9FF', '#5AA2EE'], on: '<path d="M20 10.6l3 3.4-3 4-3-4z" fill="#8CCBFF" stroke="#2F7FD6" stroke-width=".8" stroke-linejoin="round"/><path d="M17 14h6" stroke="#fff" stroke-opacity=".8" stroke-width=".7"/>' + spark(34, 26, .55, '#5AA2EE') + spark(5, 27, .4, '#5AA2EE') },
  { tip: '#9A5BDD', wing: ['#EBDDFB', '#A56BE0'], on: '<ellipse cx="20" cy="7.6" rx="7.4" ry="2.1" stroke="#F0A93B" stroke-width="1.5"/><path d="M20 11l2.6 3-2.6 3.6-2.6-3.6z" fill="#C79BF2" stroke="#7B3FC4" stroke-width=".8" stroke-linejoin="round"/>' + spark(35, 25, .6, '#F0A93B') + spark(4.5, 26, .45, '#A56BE0') + spark(33, 4, .4, '#A56BE0') },
]

// Bee: two antennae, rounded-rect body, a faint belly stripe, two eyes, two blush spots, a smile
// anim = status name: how the wings are held, and the z's of a bee that sleeps. Nothing moves
// ───────── Skins ─────────
// A skin is who the bees are drawn as. "classic" is the drawing below. The others that come with the app are sets of different characters, listed in
// FACES (the kind, and the bee colour that goes with it), one picture each: skins/<id>/<place in the list>.webp, and their Queen in skins/<id>/q.webp.
// A skin the user installed is one character in the eight bee colours instead, with a picture for each mood: skins/<id>/<colour>/<mood>.webp
const SKIN_COLORS = ['#F2A97E', '#9CC9F0', '#A9D8B8', '#B8A4E8', '#F5B8CF', '#FFD27A', '#E8C48F', '#D9C2A3']      // the same list as COLORS in main.js
const FACES = {
  bee: [['Honey bee', 5], ['Bumblebee', 6], ['Carpenter bee', 3], ['Orchid bee', 2], ['Blue-banded bee', 1], ['Leafcutter bee', 2], ['Mason bee', 1], ['Red-tailed bumblebee', 0], ['Teddy bear bee', 6], ['Neon cuckoo bee', 1], ['Sweat bee', 2], ['Ashy mining bee', 7], ['Drone', 7], ['Stingless bee', 5], ['Giant hornet', 0], ['Yellowjacket', 5], ['Long-horned bee', 0], ['Blossom bee', 4], ['Snow bee', 1], ['Night bee', 3], ['Wool carder bee', 5], ["Wallace's giant bee", 7], ['Jewel wasp', 3], ['Hoverfly', 0], ['Sunflower bee', 5], ['Masked bee', 6], ['Squash bee', 0], ['Blue carpenter bee', 1], ['Velvet ant', 0], ['Ruby wasp', 4], ['Hawk-moth', 2], ['Bee fly', 6], ['Bee grub', 7], ['Tree bumblebee', 0], ['Paper wasp', 5], ['Firefly', 5]],
  maid: [['Classic maid', 4], ['Victorian maid', 7], ['French maid', 1], ['Kimono maid', 3], ['Qipao maid', 0], ['Cat maid', 0], ['Bunny maid', 4], ['Gothic maid', 3], ['Café maid', 5], ['Steampunk maid', 6], ['Sailor maid', 1], ['Robot maid', 1], ['Fox shrine maid', 0], ['Knight maid', 7], ['Elf maid', 2], ['Baker maid', 6], ['Witch maid', 3], ['Dragon maid', 2], ['Angel maid', 5], ['Snow maid', 1], ['Flower maid', 4], ['Highland maid', 0], ['Flamenco maid', 0], ['Hanbok maid', 4], ['Sari maid', 5], ['Panda maid', 7], ['Bee maid', 5], ['Mushroom maid', 0], ['Dutch maid', 1], ['Ao dai maid', 2], ['Deer maid', 6], ['Space maid', 3], ['Vampire maid', 7], ['Sheep maid', 4], ['Pirate maid', 0]],
  butler: [['Classic butler', 7], ['Old steward', 7], ['Prince butler', 5], ['Samurai butler', 3], ['Changshan butler', 1], ['Fox butler', 0], ['Wolf butler', 1], ['Barista', 6], ['Bellhop', 0], ['Magician', 3], ['Steampunk butler', 6], ['Robot butler', 1], ['Vampire butler', 4], ['Chef', 5], ['Royal guard', 0], ['Gardener', 2], ['Detective', 6], ['Pirate', 0], ['Ship captain', 1], ['Wizard', 3], ['Highlander', 2], ['Cowboy', 6], ['Dragon butler', 2], ['Bear butler', 6], ['Sherwani butler', 5], ['Hanbok butler', 7], ['Viking', 0], ['Astronaut', 1], ['Crocodile butler', 2], ['Cat butler', 3], ['Pastry chef', 4], ['Jazz player', 5], ['Owl butler', 6], ['Skeleton butler', 7], ['Postman', 1]],
  witch: [['Classic witch', 0], ['Sea witch', 1], ['Fire witch', 0], ['Ice witch', 1], ['Candy witch', 4], ['Herb witch', 2], ['Pumpkin witch', 0], ['Cat witch', 3], ['Star witch', 5], ['Crow witch', 7], ['Swamp witch', 2], ['Rose witch', 4], ['Book witch', 6], ['Crystal witch', 3], ['Desert witch', 6], ['Granny witch', 7], ['Honey witch', 5], ['Potion witch', 2], ['Storm witch', 1], ['Moon witch', 3], ['Spider witch', 7], ['Leaf witch', 0], ['Paper witch', 7], ['Marigold witch', 5], ['Cloud witch', 4], ['Galaxy witch', 3]],
  wizard: [['Grey wizard', 7], ['Apprentice', 1], ['Fire mage', 0], ['Frost mage', 1], ['Alchemist', 6], ['Druid', 2], ['Shadow mage', 7], ['Storm mage', 1], ['Sun priest', 5], ['Genie', 1], ['Onmyoji', 7], ['Taoist', 5], ['Archivist', 6], ['Star wizard', 3], ['Rune dwarf', 0], ['Elf mage', 2], ['Frog wizard', 2], ['Owl wizard', 6], ['Cat wizard', 3], ['Dream wizard', 3], ['Viking seer', 6], ['Crystal mage', 3], ['Candy wizard', 4], ['Mushroom wizard', 0], ['Clock wizard', 5], ['Plague doctor', 7]],
  cat: [['Ginger tabby', 0], ['Russian blue', 1], ['Black cat', 7], ['Siamese', 6], ['Calico', 0], ['Garden cat', 2], ['Tuxedo cat', 7], ['Scottish fold', 1], ['Sphynx', 4], ['Persian', 5], ['Maine coon', 6], ['Ragdoll', 1], ['Library cat', 6], ['Bengal', 5], ['Devon rex', 3], ['Lucky cat', 5], ['Space cat', 1], ['Ninja cat', 7], ['Matcha cat', 2], ['Night cat', 3], ['Sakura cat', 4], ['Pumpkin cat', 0], ['Shark cat', 1], ['Frog cat', 2], ['Lion cat', 5], ['Grape cat', 3]],
  dog: [['Shiba', 0], ['Husky', 1], ['Golden retriever', 5], ['Dalmatian', 7], ['Pug', 6], ['Garden dog', 2], ['Poodle', 4], ['Corgi', 0], ['Samoyed', 7], ['French bulldog', 1], ['Beagle', 6], ['Dachshund', 0], ['Library dog', 7], ['Border collie', 7], ['Chow chow', 0], ['Yorkshire terrier', 5], ['Sheepdog', 1], ['Chihuahua', 6], ['Afghan hound', 5], ['Moon dog', 3], ['Shar pei', 6], ['Bull terrier', 4], ['Raincoat dog', 2], ['Basset hound', 3], ['Doberman', 3], ['Bernese', 2]],
  animal: [['Fox', 0], ['Koala', 1], ['Frog', 2], ['Panda', 7], ['Rabbit', 4], ['Tortoise', 2], ['Lion', 5], ['Hedgehog', 6], ['Red panda', 0], ['Elephant', 1], ['Crocodile', 2], ['Raccoon', 7], ['Goat', 7], ['Pig', 4], ['Duckling', 5], ['Owl', 6], ['Mole', 3], ['Tiger', 0], ['Blue bird', 1], ['Bat', 3], ['Flamingo', 4], ['Deer', 6], ['Giraffe', 5], ['Sloth', 7], ['Hippo', 3], ['Squirrel', 0]],
  sea: [['Clownfish', 0], ['Whale', 1], ['Octopus', 3], ['Starfish', 4], ['Pufferfish', 5], ['Sea turtle', 2], ['Otter', 6], ['Penguin', 7], ['Crab', 0], ['Shark', 1], ['Axolotl', 4], ['Seahorse', 5], ['Nautilus', 6], ['Seal', 7], ['Leaf slug', 2], ['Anglerfish', 7], ['Manta ray', 1], ['Lobster', 0], ['Squid', 4], ['Jellyfish', 3], ['Hermit crab', 6], ['Narwhal', 1], ['Blue tang', 3], ['Moray eel', 2], ['Walrus', 6], ['Butterflyfish', 5]],
  robot: [['Tin robot', 7], ['Helper bot', 1], ['TV robot', 0], ['Arcade robot', 3], ['Teapot robot', 4], ['Greenhouse robot', 2], ['Drone bee', 5], ['Cardboard robot', 6], ['Digger', 5], ['Gumball robot', 0], ['Radio robot', 4], ['Diver robot', 1], ['Library robot', 6], ['Knight robot', 7], ['Copper robot', 0], ['Crystal robot', 1], ['Cat robot', 4], ['Frog mech', 2], ['Camera robot', 7], ['Night light', 3], ['Puppet robot', 6], ['Washer robot', 1], ['Medic robot', 2], ['Magnet robot', 0], ['Pencil robot', 5], ['Saucer robot', 3]],
}
// The ones who work for the whole hive have a place of their own in every set, so that none of them looks like another.
// A new bee is not given one of these places as long as others are left, in whatever set: a place stays when the set is changed
const STAFF = { dreamer: { bee: 19, maid: 16, butler: 19 }, gardener: { bee: 5, maid: 20, butler: 15 }, keeper: { bee: 12, maid: 1, butler: 16 } }
for (const id of ['witch', 'wizard', 'cat', 'dog', 'animal', 'sea', 'robot']) for (const j of Object.values(STAFF)) j[id] = j.bee          // drawn for it: somebody who sleeps, who gardens and who reads, in the same places
// The Court: who looks after the hive, in the section on top of the sidebar. What each of them is for, as the user reads it when they open one.
// job: the line under the name · what: one sentence · can: what to come to them for · ask: a few things to begin with · hint: in the empty message box
const COURT = {
  queen: { job: 'Hands out the work', what: n => `${n} leads every bee. Tell her what you want done, and she sees to it.`,
    can: [['users', 'She picks the bees, hands out the work, waits for it and sums it up'], ['list', 'Ask her what everyone is doing, or what is not finished'], ['at', 'Write @name to speak to one bee yourself']],
    ask: ['What is everyone doing?', 'What changed today, and what is not finished?', 'Split this up and get it done: '] },
  dreamer: { job: 'Looks after the memories', what: n => `${n} looks after what the hive remembers: how you like things done, and what each bee knows about its work.`,
    can: [['moon', 'Every night it reads the new chats and keeps what will still matter weeks from now'], ['search', 'Ask what the hive remembers, and where a line comes from'], ['edit', 'Have it remember, correct or forget something, for one bee or for all of them']],
    ask: ['What do you remember about me?', 'Which memories are out of date, or say the same thing twice?', 'Remember for every bee: '], hint: 'Ask what the hive remembers, or say what it should remember' },
  gardener: { job: 'Looks after the skills', what: n => `${n} looks after the skills: written steps for work that comes up again, which the bees start with.`,
    can: [['moon', 'Every night it reads the new chats, writes down the steps that worked, and says which skills could go'], ['search', 'Ask which skills there are, who gets them and how often they are opened'], ['edit', 'Have it write, change or put one away, or turn what a bee just did into a skill']],
    ask: ['Which skills are there, and which does nobody use?', 'Look at the latest chats: is there a skill worth writing?', 'Write a skill for: '], hint: 'Ask about the skills, or say what should be written down' },
  keeper: { job: 'Looks after the wikis', what: n => `${n} looks after the wikis: what is known about a subject, with its sources.`,
    can: [['link', 'Give it a link, a file or a text, and it works that into the pages'], ['search', 'Ask anything the wikis cover. It answers from the pages and names them'], ['edit', 'Tell it what is wrong on a page, or have it check a whole wiki']],
    ask: ['What is in the wikis?', 'Check the wikis for things that contradict each other', 'Keep this in the wiki: '], hint: 'Ask the wikis, or hand over something to keep' },
}
const courtCan = k => `<div class="can">${COURT[k].can.map(([i, t]) => `<div>${ICON[i]}<span>${esc(t)}</span></div>`).join('')}</div>`
const SKINS = {
  bee: { name: 'Bees', about: 'Honey bee, bumblebee, orchid bee, hornet: every bee is another kind' },
  maid: { name: 'Maids', about: 'From the Victorian housekeeper to the fox shrine maid' },
  butler: { name: 'Butlers', about: 'Stewards, baristas, a magician, a samurai and a robot' },
  witch: { name: 'Witches', about: 'A moon witch, a herb witch, and one with a pumpkin for a hat' },
  wizard: { name: 'Wizards', about: 'A druid, an alchemist, a genie, and a frog in a pointed hat' },
  cat: { name: 'Cats', about: 'From the Siamese to the sphynx, and a few that dressed up' },
  dog: { name: 'Dogs', about: 'Shiba, husky, poodle, basset hound: every bee is another breed' },
  animal: { name: 'Animals', about: 'Fox, koala, lion, hedgehog and a very slow sloth' },
  sea: { name: 'Sea', about: 'Octopus, clownfish, axolotl and a narwhal' },
  robot: { name: 'Robots', about: 'Tin toys, a teapot, an arcade game and a gumball machine' },
  classic: { name: 'Classic', about: 'The simple bee Agent Hive started with', drawn: true },
}
const SKIN_DEFAULT = 'bee'
let SKIN = SKIN_DEFAULT
const setSkin = id => { SKIN = SKINS[id] ? id : SKIN_DEFAULT }
// Extra skins the user installed: the same pictures, read from the data folder (dir) instead of the app
const addSkins = list => {
  for (const id of Object.keys(SKINS)) if (SKINS[id].extra) delete SKINS[id]
  for (const k of list || []) if (k && k.id && !SKINS[k.id]) SKINS[k.id] = { name: k.name, about: k.about, dir: k.dir, extra: true }
  if (!SKINS[SKIN]) SKIN = SKIN_DEFAULT
}
const rgbOf = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) || 0)
const skinIdx = color => {
  const i = SKIN_COLORS.indexOf(color)
  if (i >= 0) return i
  const c = rgbOf(color); let best = 5, d = Infinity
  SKIN_COLORS.forEach((x, k) => { const r = rgbOf(x), e = (r[0] - c[0]) ** 2 + (r[1] - c[1]) ** 2 + (r[2] - c[2]) ** 2; if (e < d) { d = e; best = k } })
  return best
}
// A bee's face is '3', the third place in whatever skin is in use, or 'maid/3' when it was picked from another one. → [skin, place]
const FACE = /^(?:([a-z][a-z0-9-]{0,23})\/)?(\d{1,3})$/
function faceAt(who) {
  const m = FACE.exec(who.face || ''), own = m && m[1] && SKINS[m[1]], id = own ? m[1] : SKIN, set = FACES[id]
  if (!set) return [id, skinIdx(who.color)]
  const job = STAFF[who.staff || (who.keeper && 'keeper')]
  if (job && !m) return [id, job[id]]
  return [id, m && (own || !m[1]) ? +m[2] % set.length : Math.max(0, set.findIndex(f => f[1] === skinIdx(who.color)))]
}
// For a new bee: a kind nobody is yet, one that goes with its colour if there is one
function freeFace(agents, color, id = SKIN) {
  const set = FACES[id] || FACES.bee, used = new Set(agents.map(a => FACE.exec(a.face || '')).filter(m => m && (!m[1] || m[1] === id)).map(m => +m[2] % set.length))
  const free = set.map((f, i) => i).filter(i => !used.has(i)), kept = Object.values(STAFF).flatMap(j => Object.values(j)), own = free.filter(i => !kept.includes(i)), left = own.length ? own : free, fit = left.find(i => set[i][1] === skinIdx(color))
  return String(fit !== undefined ? fit : left.length ? left[0] : agents.length)
}
// The picture sits on a canvas a quarter larger than the bee's box, so an antenna is not cut off
function skinSvg(id, n, mood, size, crown, anim, extra, rank) {
  const set = FACES[id], file = (SKINS[id].dir || 'skins/' + id) + (set ? `/${crown ? 'q' : n}.webp` : `/${n}/${mood === 'sleep' && anim === 'paused' ? 'flat' : mood}.webp`)
  const gem = rank ? `<circle class="gem" cx="34" cy="34" r="4.2" fill="${RANKS[rank].c}" stroke="#fff" stroke-width="1.3"/>` : ''
  return `<svg class="bee img${anim ? ' a-' + anim : ''}" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
<g class="bee-all"><image href="${file}" x="-5" y="-7.6" width="50" height="50"/>
${crown && !set ? '<path transform="translate(20 1.5) scale(.7) translate(-20 -12.5)" d="M13.5 12.5l-1.2-6.2 4.3 3 3.4-4.6 3.4 4.6 4.3-3-1.2 6.2z" fill="#F0A93B" stroke="#B9741A" stroke-width="1.2" stroke-linejoin="round"/>' : ''}${gem}${extra}</g>
<g class="zzz" fill="#7C83C9" font-family="Nunito, sans-serif" font-weight="800"><text class="z1" x="32" y="7" font-size="7">z</text><text class="z2" x="36.5" y="2.5" font-size="5">z</text></g>
</svg>`
}
// who: the bee, or just a colour
function beeSvg(who, mood = 'happy', size = 44, crown = false, anim = '', extra = '', rank = 0) {
  if (typeof who === 'string') who = { color: who }
  const [id, n] = faceAt(who), color = who.color
  if (!SKINS[id].drawn) return skinSvg(id, n, mood, size, crown, anim, extra, rank)
  const look = RANK_LOOK[rank] || {}, wf = look.wing ? look.wing[0] : '#fff', ws = look.wing ? look.wing[1] : '#CFE3F2', tip = look.tip || '#3A2E22'
  const eyes = mood === 'sleep'
    ? '<path d="M12.6 21.5h4.4M23 21.5h4.4" stroke="#3A2E22" stroke-width="1.7" stroke-linecap="round"/>'
    : mood === 'grin' ? '<path d="M12.6 21.6q2.2-2.6 4.4 0M23 21.6q2.2-2.6 4.4 0" stroke="#3A2E22" stroke-width="1.7" stroke-linecap="round"/>'
    : mood === 'love' ? HEART_EYES
    : '<circle cx="14.8" cy="21" r="2" fill="#3A2E22"/><circle cx="25.2" cy="21" r="2" fill="#3A2E22"/><circle cx="15.5" cy="20.3" r=".6" fill="#fff"/><circle cx="25.9" cy="20.3" r=".6" fill="#fff"/>'
  const mouth = mood === 'sad' ? 'M17 28.2q3-2.8 6 0' : mood === 'wow' ? 'M20 25.2a1.7 2 0 1 0 .01 0' : mood === 'flat' ? 'M17.2 27h5.6' : mood === 'grin' ? 'M16 25.4q4 4.6 8 0' : 'M17 26q3 3 6 0'
  return `<svg class="bee${anim ? ' a-' + anim : ''}" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
<g class="bee-all">
<ellipse class="wing wing-l" cx="6.2" cy="16" rx="6.4" ry="4.1" transform="rotate(-28 6.2 16)" fill="${wf}" fill-opacity=".82" stroke="${ws}" stroke-width=".9"/>
<ellipse class="wing wing-r" cx="33.8" cy="16" rx="6.4" ry="4.1" transform="rotate(28 33.8 16)" fill="${wf}" fill-opacity=".82" stroke="${ws}" stroke-width=".9"/>
<g class="antennae"><path d="M15 12.5C14 8.5 12 6.5 9.5 6M25 12.5C26 8.5 28 6.5 30.5 6" stroke="#3A2E22" stroke-width="1.5" stroke-linecap="round"/>
<circle cx="9" cy="5.8" r="1.7" fill="${tip}"/><circle cx="31" cy="5.8" r="1.7" fill="${tip}"/></g>
<rect class="bee-body" x="6.5" y="10.5" width="27" height="25" rx="11.5" fill="${esc(color)}"/>
<path d="M9.5 31.2q10.5 3.6 21 0" stroke="#fff" stroke-opacity=".55" stroke-width="2.2" stroke-linecap="round"/>
${eyes}
<circle cx="11.6" cy="25.6" r="2.3" fill="#F28B82" fill-opacity=".5"/><circle cx="28.4" cy="25.6" r="2.3" fill="#F28B82" fill-opacity=".5"/>
<path d="${mouth}" stroke="#3A2E22" stroke-width="1.5" stroke-linecap="round"/>
${crown ? '<path d="M13.5 12.5l-1.2-6.2 4.3 3 3.4-4.6 3.4 4.6 4.3-3-1.2 6.2z" fill="#F0A93B" stroke="#B9741A" stroke-width=".9" stroke-linejoin="round"/>' : ''}
${look.on || ''}${extra}
</g>
<g class="zzz" fill="#7C83C9" font-family="Nunito, sans-serif" font-weight="800"><text class="z1" x="30" y="9" font-size="7">z</text><text class="z2" x="34.5" y="4.5" font-size="5">z</text></g>
</svg>`
}
const heart = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 3C-5-1-2.6-4.6 0-2 2.6-4.6 5-1 0 3z" fill="#E5484D"/>`
const HEART_EYES = heart(14.8, 21.4, .62) + heart(25.2, 21.4, .62)
const badge = (fill, d) => `<circle cx="32" cy="31" r="6.6" fill="${fill}" stroke="#fff" stroke-width="1.4"/>${d}`
const bold = (x, y, size, fill, t) => `<text x="${x}" y="${y}" font-size="${size}" font-family="Nunito, sans-serif" font-weight="800" fill="${fill}" text-anchor="middle">${t}</text>`
// Group-chat stickers: name → [label, mood, what is drawn on top of the bee]. The names are also in queen.js (STICKERS)
const STICKER = {
  ok: ['OK', 'happy', badge('#3FA66B', '<path d="M28.9 31.2l2.2 2.2 4-4.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')],
  thanks: ['Thanks', 'love', heart(33, 8, 1) + heart(6, 5, .6)],
  nice: ['Nice', 'grin', '<path d="M33 2l1.3 3.4 3.4 1.3-3.4 1.3L33 11.4l-1.3-3.4-3.4-1.3 3.4-1.3zM5.5 1.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#F0A93B"/>'],
  hmm: ['Hmm', 'flat', bold(33.5, 11, 13, '#7C83C9', '?')],
  oops: ['Oops', 'sad', '<path d="M31.5 12.5c1.9 2.6 2.8 4 2.8 5.2a2.8 2.8 0 0 1-5.6 0c0-1.2.9-2.6 2.8-5.2z" fill="#7EC4EA"/>'],
  wow: ['Wow', 'wow', bold(34, 11.5, 13, '#E5484D', '!')],
  party: ['Party', 'grin', '<path d="M14.5 12.4L20 1.2l5.5 11.2z" fill="#B8A4E8" stroke="#8E76CF" stroke-width=".8" stroke-linejoin="round"/><circle cx="20" cy="1.6" r="1.6" fill="#F0A93B"/><circle cx="3.5" cy="7" r="1.1" fill="#E5484D"/><circle cx="36" cy="5" r="1.1" fill="#3FA66B"/><circle cx="37" cy="24" r="1" fill="#F0A93B"/><circle cx="2.8" cy="26" r="1" fill="#7EC4EA"/>'],
  zzz: ['Zzz', 'sleep', bold(31, 9.5, 8, '#7C83C9', 'z') + bold(36, 4.8, 6, '#7C83C9', 'z')],
}
// who: the bee that sends it. The ones the user sends are a different character each
const stickerSvg = (name, who, size = 84) => (STICKER[name] ? beeSvg(who || { color: '#F6C86B', face: String(Object.keys(STICKER).indexOf(name)) }, STICKER[name][1], size, false, '', STICKER[name][2]) : '')
const queenSvg = (size = 44, mood = 'happy', anim = '') => beeSvg('#F6C86B', mood, size, true, anim)
// The bee drawing for a bee's current status
const beeOf = (a, size = 44) => a.plain ? beeFace(a, size) : beeSvg(a, moodOf(a.status), size, false, a.status, '', rankOf(a.xp).i)
// The same bee with a fixed expression, for avatars in conversations
// A chat in a project without a bee shows the CLI it runs on
const beeFace = (a, size = 28, mood = 'happy', anim = '') => a.plain ? `<span class="cli-f" style="width:${size}px;height:${size}px">${engineIcon({ id: a.engine }, Math.round(size * .78))}</span>` : beeSvg(a, mood, size, false, anim, '', rankOf(a.xp).i)
// The rank next to a bee's name
function rankChip(a) {
  if (a.staff) return ''          // ranks are for the user's own bees
  const r = rankOf(a.xp)
  return `<span class="rank" style="--rc:${r.c}" title="Rank ${r.name}: ${r.xp} round${r.xp === 1 ? '' : 's'} of work finished${r.next ? `, ${r.need} more to ${r.next}` : ', the highest there is'}"><i></i>${r.name}</span>`
}

const ic = (d, extra = '') => `<svg class="ic" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`
// Most of them are Lucide's (ISC licence), drawn on a grid of 24
const lu = d => ic(`<g transform="scale(.6667)" stroke-width="2">${d}</g>`)
const ICON = {
  more: lu('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
  play: ic('<path d="M5 3.2v9.6L12.5 8z" fill="currentColor" stroke="none"/>'),
  pause: ic('<path d="M5.5 3.5v9M10.5 3.5v9" stroke-width="2"/>'),
  stop: ic('<rect x="4" y="4" width="8" height="8" rx="1.6" fill="currentColor" stroke="none"/>'),
  resume: ic('<path d="M3 3.5v9M6.5 3.2v9.6L13.5 8z"/>'),
  chat: lu('<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/>'),
  gear: ic('<g transform="scale(.6667)" stroke-width="2.1"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></g>'),
  trash: lu('<path d="M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  branch: lu('<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>'),
  folder: lu('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>'),
  plus: lu('<path d="M5 12h14M12 5v14"/>'),
  caret: lu('<path d="M6 9l6 6 6-6"/>'),
  caretR: lu('<path d="M9 18l6-6-6-6"/>'),
  doc: lu('<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M10 9H8M16 13H8M16 17H8"/>'),
  image: lu('<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>'),
  codefile: lu('<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M10 12.5L8 15l2 2.5M14 12.5l2 2.5-2 2.5"/>'),
  newFile: lu('<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M9 15h6M12 18v-6"/>'),
  newFolder: lu('<path d="M12 10v6M9 13h6M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>'),
  x: lu('<path d="M18 6L6 18M6 6l12 12"/>'),
  check: lu('<path d="M20 6L9 17l-5-5"/>'),
  search: lu('<path d="M21 21l-4.34-4.34"/><circle cx="11" cy="11" r="8"/>'),
  hive: ic('<path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z"/><path d="M8 5.4l2.3 1.3v2.6L8 10.6 5.7 9.3V6.7z"/>'),
  chart: lu('<path d="M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3"/>'),
  sprout: ic('<path d="M8 14V7.5M8 9C8 6 6 4.2 2.8 4.2 2.8 7.2 4.8 9 8 9zM8 7.5c0-2.6 1.8-4.3 5.2-4.3 0 2.8-1.9 4.3-5.2 4.3z"/>'),
  think: lu('<path d="M17 15.5H8.6a5.6 5.6 0 1 1 5.37-7.2H17a3.6 3.6 0 1 1 0 7.2z"/><circle cx="7.4" cy="19.2" r="1.3"/><circle cx="3.9" cy="21.9" r=".5"/>'),
  brain: lu('<path d="M12 18V5M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5M17.997 5.125a4 4 0 0 1 2.526 5.77M18 18a4 4 0 0 0 2-7.464M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517M6 18a4 4 0 0 1-2-7.464M6.003 5.125a4 4 0 0 0-2.526 5.77"/>'),
  refresh: lu('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5"/>'),
  globe: lu('<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>'),
  target: lu('<circle cx="12" cy="12" r="9"/><path d="M22 12h-5M7 12H2M12 7V2M12 22v-5"/>'),
  phone: lu('<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>'),
  terminal: lu('<path d="M12 19h8M4 17l6-6-6-6"/>'),
  smile: ic('<circle cx="8" cy="8" r="6.2"/><path d="M5.6 9.6q2.4 2.4 4.8 0"/><circle cx="6" cy="6.6" r=".8" fill="currentColor" stroke="none"/><circle cx="10" cy="6.6" r=".8" fill="currentColor" stroke="none"/>'),
  send: lu('<path d="M5 12l7-7 7 7M12 19V5"/>'),
  link: lu('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'),
  merge: lu('<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>'),
  pr: lu('<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12"/>'),
  copy: lu('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
  at: lu('<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>'),
  undo: lu('<path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  house: lu('<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  bell: lu('<path d="M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>'),
  list: lu('<path d="M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13"/>'),
  calendar: lu('<path d="M16 14v2.2l1.6 1M16 2v4M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5M3 10h5M8 2v4"/><circle cx="16" cy="16" r="6"/>'),
  layers: lu('<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83zM2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>'),
  up: lu('<path d="M5 12l7-7 7 7M12 19V5"/>'),
  bulb: lu('<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4"/>'),
  ask: ic('<circle cx="8" cy="8" r="5.700"/><path d="M6.300 6.500a1.800 1.800 0 1 1 2.500 1.700c-.6.300-.8.600-.8 1.200M8 11.300v.1"/>'),
  spark: ic('<path d="M7 2.500l1.200 3.300L11.500 7 8.200 8.200 7 11.500 5.800 8.200 2.500 7l3.300-1.200zM12 10.200l.6 1.600 1.600.6-1.600.6-.6 1.600-.6-1.600-1.600-.6 1.600-.6z"/>'),
  split: lu('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>'),
  pin: lu('<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
  quote: lu('<path d="M20 18v-2a4 4 0 0 0-4-4H4M9 17l-5-5 5-5"/>'),
  clock: lu('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  crown: ic('<path d="M2.5 12h11M3 10.5l-.8-6 3.3 2.6L8 3.2l2.5 3.9 3.3-2.6-.8 6z"/>'),
  moon: lu('<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>'),
  eye: lu('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'),
  window: lu('<path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6M21 3l-9 9M15 3h6v6"/>'),
  dock: lu('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>'),
  edit: lu('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4"/>'),
  finder: lu('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2zM9 13l3 3 3-3M12 16v-6"/>'),
  sidebar: lu('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>'),
  left: lu('<path d="M12 19l-7-7 7-7M19 12H5"/>'),
  right: lu('<path d="M5 12h14M12 5l7 7-7 7"/>'),
  next: lu('<path d="m9 6 6 6-6 6"/>'),
  down: lu('<path d="M12 5v14M19 12l-7 7-7-7"/>'),
  archive: lu('<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>'),
  users: lu('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>'),
  sliders: lu('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  fork: lu('<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9M12 12v3"/>'),
  mic: lu('<path d="M12 19v3M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>'),
  shield: lu('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>'),
  fold: lu('<path d="M3 10l2.5-2.500L3 5M3 19l2.500-2.500L3 14M10 6h11M10 12h11M10 18h11"/>'),
  tree: lu('<path d="M8 5h13M13 12h8M13 19h8M3 10a2 2 0 0 0 2 2h3M3 5v12a2 2 0 0 0 2 2h3"/>'),
  cloudUp: lu('<path d="M12 13v8M4 14.899A7 7 0 1 1 15.710 8h1.790a4.500 4.500 0 0 1 2.500 8.242M8 17l4-4 4 4"/>'),
  cloudDown: lu('<path d="M12 13v8M8 17l4 4 4-4M4.393 15.269A7 7 0 1 1 15.710 8h1.790a4.500 4.500 0 0 1 2.436 8.284"/>'),
  commit: lu('<circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/>'),
  folderOpen: lu('<path d="M6 14l1.500-2.900A2 2 0 0 1 9.240 10H20a2 2 0 0 1 1.940 2.500l-1.540 6a2 2 0 0 1-1.950 1.500H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.900a2 2 0 0 1 1.690.900l.810 1.200a2 2 0 0 0 1.670.900H18a2 2 0 0 1 2 2v2"/>'),
  files: lu('<path d="M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706zM5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1"/>'),
  blocks: lu('<path d="M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2"/><rect x="14" y="2" width="8" height="8" rx="1"/>'),
  coffee: lu('<path d="M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2"/>'),
  pulse: lu('<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>'),
  mute: lu('<path d="M10.268 21a2 2 0 0 0 3.464 0M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742M2 2l20 20M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05"/>'),
  palette: lu('<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><path d="M13.5 6.5h.01M17.5 10.5h.01M6.5 12.5h.01M8.5 7.5h.01"/>'),
  checks: lu('<path d="M13 5h8M13 12h8M13 19h8M3 17l2 2 4-4M3 7l2 2 4-4"/>'),
  star: lu('<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>'),
  heart: lu('<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>'),
  zap: lu('<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>'),
  megaphone: lu('<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14M8 6v8"/>'),
  briefcase: lu('<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>'),
  book: lu('<path d="M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>'),
}
// The marks of the CLIs (most as in Orca, MIT licence), each in its maker's colour. One without a mark gets its first letter
const ENGINE_MARK = {
  claude: ['0 0 24 24', '<path fill="#D97757" d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/>'],
  codex: ['0 0 24 24', '<path fill="currentColor" d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/>'],
  gemini: ['0 0 24 24', '<path fill="#4A86F0" d="M12 1c.9 6.100 4.900 10.100 11 11-6.100.9-10.100 4.900-11 11-.9-6.100-4.900-10.100-11-11 6.100-.9 10.100-4.900 11-11z"/>'],
  'cursor-agent': ['0 0 24 24', '<path fill="currentColor" d="M12 1.500l9.200 5.250v10.500L12 22.500l-9.200-5.250V6.750zM4.600 7.300L12 11.600v8.900l7.400-13.200z" fill-rule="evenodd"/>'],
  grok: ['0 0 35 33', '<path fill="currentColor" d="M13.2371 21.0407L24.3186 12.8506C24.8619 12.4491 25.6384 12.6057 25.8973 13.2294C27.2597 16.5185 26.651 20.4712 23.9403 23.1851C21.2297 25.8989 17.4581 26.4941 14.0108 25.1386L10.2449 26.8843C15.6463 30.5806 22.2053 29.6665 26.304 25.5601C29.5551 22.3051 30.562 17.8683 29.6205 13.8673L29.629 13.8758C28.2637 7.99809 29.9647 5.64871 33.449 0.844576C33.5314 0.730667 33.6139 0.616757 33.6964 0.5L29.1113 5.09055V5.07631L13.2343 21.0436"/><path fill="currentColor" d="M10.9503 23.0313C7.07343 19.3235 7.74185 13.5853 11.0498 10.2763C13.4959 7.82722 17.5036 6.82767 21.0021 8.2971L24.7595 6.55998C24.0826 6.07017 23.215 5.54334 22.2195 5.17313C17.7198 3.31926 12.3326 4.24192 8.67479 7.90126C5.15635 11.4239 4.0499 16.8403 5.94992 21.4622C7.36924 24.9165 5.04257 27.3598 2.69884 29.826C1.86829 30.7002 1.0349 31.5745 0.36364 32.5L10.9474 23.0341"/>'],
  antigravity: ['0 0 24 24', '<path fill="none" stroke="url(#ag-g)" stroke-width="4.200" stroke-linecap="round" d="M3.400 20.500C7.600 18.800 7.700 4 12 4s4.400 14.800 8.600 16.500"/><defs><linearGradient id="ag-g" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#3F7DF0"/><stop offset=".45" stop-color="#F2A33A"/><stop offset=".65" stop-color="#E8553F"/><stop offset="1" stop-color="#3F7DF0"/></linearGradient></defs>'],
  // as in their own repositories (MIT licence), without the movement
  hermes: ['6 4 52 54', '<g fill="none" stroke-width="3" stroke-linecap="round"><path stroke="#E0A526" d="M32 48C22 44 20 38 26 34c-6 2-8 8-2 12-6-6-2-16 6-18-6 4-8 10-2 14"/><path stroke="#C98A14" d="M32 48c10-4 12-10 6-14 6 2 8 8 2 12 6-6 2-16-6-18 6 4 8 10 2 14"/></g><rect x="30" y="10" width="4" height="46" rx="2" fill="#D4961C"/><path fill="#E0A526" d="M30 18c-6-4-16-4-20 0 4-2 12-2 18 2zM34 18c6-4 16-4 20 0-4-2-12-2-18 2zM30 23c-4-3-12-3-16 0 4-2 10-2 14 2zM34 23c4-3 12-3 16 0-4-2-10-2-14 2z"/><circle cx="32" cy="10" r="4.500" fill="#E0A526"/>'],
  openclaw: ['0 0 120 120', '<g fill="#E23B3B"><path d="M60 10C30 10 15 35 15 55c0 20 15 40 30 45v10h10v-10s5 2 10 0v10h10v-10c15-5 30-25 30-45 0-20-15-45-45-45z"/><path d="M20 45C5 40 0 50 5 60s15 5 20-5c3-7 0-10-5-10zM100 45c15-5 20 5 15 15s-15 5-20-5c-3-7 0-10 5-10z"/></g><path fill="none" stroke="#E23B3B" stroke-width="5" stroke-linecap="round" d="M45 15Q35 5 30 8M75 15Q85 5 90 8"/><g fill="#0B1220"><circle cx="45" cy="38" r="7"/><circle cx="75" cy="38" r="7"/></g><g fill="#2DD4BF"><circle cx="46" cy="37" r="3"/><circle cx="76" cy="37" r="3"/></g>'],
}
function engineIcon(e, size = 16) {
  const m = ENGINE_MARK[e.id]
  return m ? `<svg class="em" width="${size}" height="${size}" viewBox="${m[0]}" aria-hidden="true">${m[1]}</svg>` : `<span class="em let" style="width:${size}px;height:${size}px">${esc(String(e.label || e.id || '?')[0])}</span>`
}

// What a bee on this CLI can be allowed, and what that means there. Only Claude Code asks about everything; Hermes asks about what it finds dangerous; OpenClaw goes by its own rules
const permsOf = e => (e.id === 'claude' ? ['plan', 'ask', 'safe', 'auto', 'full'] : e.away ? ['full'] : e.asks ? ['ask', 'safe', 'full'] : ['safe', 'full'])
const permAs = (e, p) => { const can = permsOf(e); return can.includes(p) ? p : can.includes('safe') ? 'safe' : can[0] }
function permHint(e, p) {
  if (e.away) return `${e.label} goes by the rules set in ${e.label} itself. This app cannot hold it back`
  if (e.asks && p === 'ask') return `Waits for your OK when ${e.label} finds a command dangerous. The rest it does without asking`
  if (e.asks && p === 'safe') return `Commands ${e.label} finds dangerous are turned down. The rest it does without asking`
  return { plan: 'Reads and proposes a plan, changes nothing', ask: 'Waits for your OK on every action', safe: 'Edits files without asking; the rest follows the CLI\'s own rules', auto: 'Claude Code checks each step and turns down risky ones', full: 'Never asks. Only use it in folders you trust' }[p] || ''
}

// ───────── Copy ─────────
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], DAYS_ON = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'], DAYS3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const fmtDur = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + 's' : s < 3600 ? `${Math.floor(s / 60)}m ${pad2(s % 60)}s` : `${Math.floor(s / 3600)}h ${pad2(Math.floor(s % 3600 / 60))}m` }
const fmtMin = ms => (ms < 60000 ? Math.round(ms / 1000) + ' s' : ms < 3600000 ? Math.round(ms / 60000) + ' min' : (ms / 3600000).toFixed(1) + ' h')
const fmtTok = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n || 0)) + ' tok'
const fmtUsd = n => '$' + (n || 0).toFixed(2)
const costText = t => (!t ? '' : t.usd ? fmtUsd(t.usd) : t.tok ? fmtTok(t.tok) : '')
const tilde = (p, home) => (home && p && p.startsWith(home) ? '~' + p.slice(home.length) : p || '')
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const hmOf = d => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
function ago(t, now = Date.now()) {
  const s = Math.max(0, now - t) / 1000
  return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' d ago'
}

const isWeekdays = s => s.mode === 'weekdays' || (s.mode === 'weekly' && (s.days || []).join() === '1,2,3,4,5')
const isWeekends = s => s.mode === 'weekly' && [...(s.days || [])].sort().join() === '0,6'
// An event trigger in a few words. nameOf: bee id → name (optional)
function eventText(e, nameOf) {
  if (!e) return 'On event'
  if (e.type === 'github') return `On GitHub: ${(e.what || []).map(w => ({ pr: 'new PR', comment: 'new comment', ci: 'CI failure' }[w])).filter(Boolean).join(', ')}`
  if (e.type === 'bee') { const n = (e.ids || []).map(id => (nameOf ? nameOf(id) : '')).filter(Boolean); return `When ${n.length ? n.join(' or ') : 'a bee'} ${e.on === 'error' ? 'fails' : e.on === 'any' ? 'ends a round' : 'finishes'}` }
  return `On commit${e.branch ? ` to ${e.branch}` : ''}${e.remote ? ' (remote)' : ''}`
}
function schedText(s) {
  if (!s) return 'Manual'
  switch (s.mode) {
    case 'event': return eventText(s.event)
    case 'adhoc': return `Once · ${String(s.at || '').slice(5).replace('T', ' ')}`
    case 'daily': return `Daily ${s.time}`
    case 'weekdays': return `Weekdays ${s.time}`
    case 'weekly': return isWeekdays(s) ? `Weekdays ${s.time}` : isWeekends(s) ? `Weekends ${s.time}` : (s.days || []).length === 1 ? `${DAYS_ON[s.days[0]]} ${s.time}` : `Weekly ${[...(s.days || [])].sort((a, b) => (a || 7) - (b || 7)).map(d => DAYS[d]).join(' ')} ${s.time}`
    case 'monthly': return `Monthly day ${s.dom} ${s.time}`
    case 'interval': return s.every % 60 === 0 ? `Every ${s.every / 60} h` : `Every ${s.every} min`
    default: return 'Manual'
  }
}
// Schedule category (for the second filter row); weekdays count as weekly
const schedKind = s => (!s || s.mode === 'manual' ? null : s.mode === 'weekdays' ? 'weekly' : s.mode)

// Whether this is a day to run (same rules as core.slotKey)
function dayMatch(s, d) {
  switch (s.mode) {
    case 'daily': return true
    case 'weekdays': return d.getDay() !== 0 && d.getDay() !== 6
    case 'weekly': return (s.days || []).includes(d.getDay())
    case 'monthly': return d.getDate() === Math.min(s.dom || 1, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())
    default: return false
  }
}
// Next run time (Date) or null
function nextRun(s, now = new Date()) {
  if (!s || s.mode === 'manual' || s.mode === 'event') return null
  if (s.mode === 'adhoc') { const d = new Date(s.at); return s.at && d > now ? d : null }
  if (s.mode === 'interval') { const ms = Math.max(1, s.every || 60) * 60000; return new Date((Math.floor(now.getTime() / ms) + 1) * ms) }
  const [h, m] = String(s.time || '09:00').split(':').map(Number)
  for (let i = 0; i < 400; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m, 0, 0)
    if (d > now && dayMatch(s, d)) return d
  }
  return null
}
function whenText(d, now = new Date()) {
  if (!d) return ''
  const day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day0(d) - day0(now)) / 86400000)
  const day = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff > 1 && diff < 7 ? DAYS3[d.getDay()] : `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  return `${day} ${hmOf(d)}`
}

// ───────── Browser only ─────────
const IMG_EXT = /\.(png|jpe?g|gif|webp|svg|bmp)$/i
const fileUrl = p => 'file://' + p.split('/').map(encodeURIComponent).join('/')
// Resolve a local path relative to the workspace
function resolvePath(p, base, home) {
  if (p.startsWith('~/') && home) return home + p.slice(1)
  if (p.startsWith('/')) return p
  const parts = (base + '/' + p).split('/'), out = []
  for (const x of parts) { if (x === '..') out.pop(); else if (x !== '.' && (x || !out.length)) out.push(x) }
  return out.join('/') || '/'
}
// A bee given a task by Queen ends its reply with "STATUS: …" and "SUMMARY: …" lines for Queen to read (queen.js parseReport).
// People see the reply without them and a small label instead: → {body, status, summary}, or null when the reply does not end with a report
const REPORT_ST = /^\s*[*_]*\s*STATUS\s*[*_]*\s*[:：]\s*[*_]*\s*(DONE|BLOCKED|NEED_INPUT)\b.*$/i
const REPORT_SUM = /^\s*[*_]*\s*SUMMARY\s*[*_]*\s*[:：]\s*[*_]*\s*(.*)$/i
const REPORT_LABEL = { DONE: 'Done', BLOCKED: 'Blocked', NEED_INPUT: 'Needs your call' }
function splitReport(text) {
  const lines = String(text || '').replace(/\s+$/, '').split('\n')
  let si = -1, mi = -1
  for (let i = lines.length - 1; i >= 0 && i >= lines.length - 40; i--) {
    if (si < 0 && REPORT_ST.test(lines[i])) si = i
    if (mi < 0 && REPORT_SUM.test(lines[i])) mi = i
  }
  if (si < 0) return null
  let start = si, sum = []
  if (mi > si) {                                         // STATUS, then SUMMARY to the end: the order asked for. A summary is a few lines, one paragraph
    const more = lines.slice(mi + 1)
    if (lines.slice(si + 1, mi).some(l => l.trim()) || more.length > 6 || more.some(l => !l.trim())) return null
    sum = [lines[mi].match(REPORT_SUM)[1], ...more]
  } else {                                               // otherwise STATUS has to be the last line, a SUMMARY just above it
    if (si !== lines.length - 1) return null
    if (mi >= 0 && si - mi <= 6) { start = mi; sum = [lines[mi].match(REPORT_SUM)[1], ...lines.slice(mi + 1, si)] }
  }
  const body = lines.slice(0, start).join('\n').replace(/\n\s*(-{3,}|\*{3,}|_{3,})\s*$/, '').replace(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/, '').trim()
  return { body, status: lines[si].match(REPORT_ST)[1].toUpperCase(), summary: sum.join('\n').replace(/^[\s*_]+|[\s*_]+$/g, '') }
}

// A bee that reviews another one ends with "VERDICT: …", which decides whether the work goes back (core.js verdictOf). People see a label: → {body, ok}, or null
function splitVerdict(text) {
  const m = /(?:^|\n)[ \t]*[*_]*[ \t]*VERDICT[ \t]*[:：][ \t*_]*(APPROVE|CHANGES)\b[^\n]*$/i.exec(String(text || '').trimEnd())
  return m && { body: text.slice(0, m.index).trim(), ok: m[1].toUpperCase() === 'APPROVE' }
}
const verdictTag = ok => `<div class="report"><span class="tagx s-${ok ? 'DONE' : 'NEED_INPUT'}">${ok ? 'Approved' : 'Sent back with changes'}</span></div>`

// The one mark for "this is the one": in the corner of a card, at the end of a row. soft: picked, but for another time
const tick = (title = '', soft) => `<span class="tick${soft ? ' soft' : ''}"${title ? ` title="${title}"` : ''}>${ICON.check}</span>`
// A bare link ends where Chinese or Japanese text goes on right after it: at its punctuation, or at a letter glued to a Latin one ("…/abc的说明").
// Letters after a slash stay, they are part of the address (zh.wikipedia.org/wiki/蜜蜂)
const CJK = '\u2e80-\u2fdf\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff'
const linkEnd = s => { const m = s.match(new RegExp(`[\u3000-\u303f\uff00-\uffef“”‘’…]|(?<=[A-Za-z0-9])[${CJK}]`)); return m ? m.index : s.length }
// Thousands of marks in one paragraph (a glob list, a minified file without a fence) take marked minutes, and the whole page stands still.
// Such a text is no emphasis and has no links: it stays as it is
const EMPH_MAX = 600, manyOf = (s, re, max) => s.length > max && (s.match(re) || []).length > max, tooMany = s => manyOf(s, /[*_~`[\]<&!\\]/g, 4000) || manyOf(s, /\]\(/g, 400) || manyOf(s, /~~|``/g, 800)
let emph = { s: null, many: false }
function mdRules(lib) {
  const base = lib.Tokenizer.prototype, inline = lib.Lexer.prototype.inlineTokens
  lib.Lexer.prototype.inlineTokens = function (src, tokens = []) {
    if (!tooMany(src)) return inline.call(this, src, tokens)
    src.split('\n').forEach((l, i) => { if (i) tokens.push({ type: 'br', raw: '\n' }); tokens.push({ type: 'text', raw: l, text: l, escaped: false }) })
    return tokens
  }
  lib.use({ tokenizer: {
    url(src) {
      const run = /^(?:(?:https?|ftp):\/\/|www\.)[^\s<]+/i.exec(src), end = run ? linkEnd(run[0]) : 0
      if (!run || end === run[0].length) return false
      return end > 8 ? base.url.call(this, src.slice(0, end)) : undefined
    },
    emStrong(src, masked) {
      if (emph.s !== masked) emph = { s: masked, many: manyOf(masked, /[*_]+/g, EMPH_MAX) }
      return emph.many ? undefined : false
    },
  } })
  return lib
}
if (typeof marked !== 'undefined') mdRules(marked)
// Links into other apps. The app asks before it opens one (main.js)
const APP_LINKS = ['mailto', 'obsidian', 'vscode', 'vscode-insiders', 'cursor', 'windsurf', 'zed', 'notion', 'figma', 'linear', 'things', 'bear', 'craftdocs', 'slack', 'zoommtg', 'msteams', 'spotify']
const MD_LINKS = new RegExp(`^(?:(?:https?|ftp|file|${APP_LINKS.join('|')}):|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))`, 'i')
// Markdown → sanitized HTML. Tables get a horizontally scrollable wrapper; local images resolve to file://
// The icon of a file, by its name
const fileIcon = n => (/\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|heic)$/i.test(n) ? ICON.image : /\.(m?[jt]sx?|cjs|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|sh|zsh|bash|css|scss|html?|vue|svelte|sql|json|ya?ml|toml|xml|lock|env.*)$/i.test(n) ? ICON.codefile : ICON.doc)
function renderMd(md, base, home) {
  if (typeof marked === 'undefined' || typeof DOMPurify === 'undefined') return `<p>${esc(md)}</p>`
  const tpl = document.createElement('template')
  let html = ''
  try { html = marked.parse(String(md || ''), { gfm: true, breaks: true }) } catch { html = `<p>${esc(md).replace(/\n/g, '<br>')}</p>` }          // a list in a list in a list, a thousand deep
  tpl.innerHTML = DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'], FORBID_ATTR: ['style', 'id'], ALLOW_DATA_ATTR: false, ALLOWED_URI_REGEXP: MD_LINKS })          // a click on [data-act] does something in this app, and only the app itself may put one there
  for (const t of tpl.content.querySelectorAll('table')) { const w = document.createElement('div'); w.className = 'tbl'; t.replaceWith(w); w.appendChild(t) }
  for (const a of tpl.content.querySelectorAll('a')) { a.target = '_blank'; a.rel = 'noreferrer' }
  for (const img of tpl.content.querySelectorAll('img')) {
    const src = img.getAttribute('src') || ''
    if (/^(https?:|data:)/i.test(src)) continue
    if (!base) { img.remove(); continue }
    let p = src.replace(/^file:\/\//, '')
    try { p = decodeURIComponent(p) } catch {}
    p = resolvePath(p, base, home)
    img.setAttribute('src', fileUrl(p)); img.dataset.img = p; img.classList.add('local-img')
  }
  return tpl.innerHTML
}

// The same text without its marks, for a notification or a line in a list
const noMarks = s => String(s || '').replace(/^\s*```[^\n]*$/gm, '').replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').replace(/^\s{0,3}(#{1,6}|>|[-*+])\s+/gm, '').replace(/(\*\*|__|~~)(?=\S)([^\n]*?\S)\1/g, '$2').replace(/(^|[^\w*])\*(?=\S)([^*\n]*\S)\*(?![\w*])/g, '$1$2').replace(/`([^`\n]+)`/g, '$1').replace(/^\s*\|?[\s:|-]{5,}$/gm, '').replace(/[ \t]*\n\s*/g, '\n').trim()

// What Enter does in a message box: 'send', 'now' (interrupts the round) or 'line'. lines: the user wants Enter to start a new line, ⌘Enter sends.
// Inside a code block that is still open, Enter is always a new line
const inFence = before => (before.match(/^[ \t]*(?:```|~~~)/gm) || []).length % 2 === 1
function enterDoes(e, before, lines) {
  if (lines) return e.metaKey ? (e.shiftKey ? 'now' : 'send') : 'line'
  return e.metaKey ? 'now' : e.shiftKey || inFence(before) ? 'line' : 'send'
}
// A new line in a list goes on with the list: the next dash or number. On an empty item it ends the list. → {cut, add}: letters to take away before the cursor, text to put in
function nextLine(before) {
  const l = before.slice(before.lastIndexOf('\n') + 1), m = inFence(before) ? null : /^(\s*)(?:([-*+])|(\d{1,4})([.)]))[ \t]+(\[[ xX]\][ \t]+)?(.*)$/.exec(l)
  if (!m) return { cut: 0, add: '\n' + (inFence(before) ? /^[ \t]*/.exec(l)[0] : '') }
  if (!m[6].trim()) return { cut: l.length, add: '' }
  return { cut: 0, add: `\n${m[1]}${m[2] || +m[3] + 1 + m[4]} ${m[5] ? '[ ] ' : ''}` }
}
// The key in a message box. Typed in as if by hand, so that ⌘Z takes it back. → 'send', 'now', or '' when it became a new line
function onEnter(e, lines) {
  const box = e.target, before = box.value.slice(0, box.selectionStart), does = enterDoes(e, before, lines)
  e.preventDefault()
  if (does !== 'line') return does
  const { cut, add } = nextLine(before)
  if (cut) box.setSelectionRange(box.selectionStart - cut, box.selectionEnd)
  if (!add) document.execCommand('delete'); else document.execCommand('insertText', false, add)
  return ''
}

let toastTimer = null
function toast(msg, kind) {
  let el = document.getElementById('toast')
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el) }
  el.textContent = msg
  if (el.showPopover) { el.popover = 'manual'; if (el.matches(':popover-open')) el.hidePopover(); el.showPopover() }          // also above an open dialog
  el.className = 'show' + (kind ? ' ' + kind : '')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.className = ''), kind === 'err' ? 5200 : 2600)
}
// A raw failure → a soft line for the Activity list (the raw text stays in the tooltip)
function gentle(text) {
  const s = String(text || ''), job = /^(Dreaming|Gardening) failed/i.exec(s), at = job ? ` while ${job[1].toLowerCase()}` : ''
  const d = s.replace(/^(Dreaming|Gardening) failed:\s*/i, '').replace(/^Failed( to start)?:?\s*/i, '')
  if (/exit code (143|130|137)|SIG(TERM|INT|KILL)|interrupted/i.test(s)) return `got interrupted${at}, will try again later`
  if (/took too long|timed? ?out/i.test(s)) return `took too long${at} and stopped for now`
  if (/command not found|ENOENT/i.test(s)) return `can't find its command. Is the CLI installed?`
  if (/rate.?limit|usage limit|overloaded|\b(429|529)\b/i.test(s)) return `ran into a rate limit${at} and is taking a breather`
  if (/log ?in|sign ?in|unauthori[sz]ed|\b401\b|api key|credential/i.test(s)) return `needs you to sign in again`
  return `hit a snag${at}${d ? ': ' + d.slice(0, 90) : ''}`
}
// Shared handling of hive.call results: {error} → toast and return null
async function call(ch, ...args) {
  const r = await window.hive.call(ch, ...args)
  if (r && r.error) { toast(r.error, 'err'); return null }
  return r === undefined || r === null ? true : r
}
// Animation phase: stays continuous across re-renders
const animT = () => `--t:${Math.round(performance.now())}`

// A picture that does not load is never left as a broken image: a skin's picture falls back to the same face of the
// built-in honey bee (an installed skin whose files went missing), a store preview to a drawn bee (offline)
const skinFallback = href => { const m = String(href || '').match(/\/(\d+|q)(?:\/[a-z]+)?\.webp$/); return m && !/^skins\/bee\//.test(href) ? `skins/bee/${m[1]}.webp` : '' }
// ⌘+ / ⌘− zoom the page but not the window's own buttons (close, minimize, zoom). --unzoom is 1 / the page zoom, so the room kept for them
// stays the same on screen: max(84px, calc(84px * var(--unzoom))). The window is as wide as its page, so outerWidth / innerWidth is the zoom
if (typeof document !== 'undefined' && window === window.top) {          // a chat inside the main window has no window buttons to keep clear of
  const unzoom = () => {
    const z = window.outerWidth / window.innerWidth
    document.documentElement.style.setProperty('--unzoom', z > 0.2 && z < 6 ? String(+(1 / z).toFixed(3)) : '1')
  }
  unzoom(); window.addEventListener('resize', unzoom); window.addEventListener('load', unzoom)
}

if (typeof document !== 'undefined') document.addEventListener('error', e => {
  const t = e.target
  if (!t || !t.getAttribute || t.dataset.fb) return
  if (t.tagName === 'image') { const f = skinFallback(t.getAttribute('href')); if (f) { t.dataset.fb = '1'; t.setAttribute('href', f) } }
  else if (t.tagName === 'IMG' && t.classList.contains('store-pv')) {
    const k = SKIN, sp = document.createElement('span'); sp.className = 'store-pv'
    SKIN = 'classic'; try { sp.innerHTML = beeSvg(SKIN_COLORS[4], 'happy', 36) } finally { SKIN = k }
    t.replaceWith(sp)
  }
}, true)

// ───────── Chats ─────────
// A bee's Home Chat is the bee itself. Every further chat is a record of its own that falls back to the bee for everything it does not
// say (engine, model, folder, role), so only what belongs to one conversation is kept apart: its session, its queue, how it is doing
const CHAT_OWN = ['sessionId', 'sessionCwd', 'context', 'given', 'costMark', 'queue', 'qhold', 'ctx', 'tail', 'approvals', 'asks', 'hand', 'runStart', 'lastRunAt', 'lastEndAt', 'lastCost', 'interrupted',
  'lastSchedKey', 'evt', 'inbox', 'after', 'chatRelay', 'needsSetup', 'startAfterSetup', 'squadName', 'prompt', 'limit', 'title', 'kind', 'space', 'fork', 'carry', 'auto', 'look', 'depth', 'from', 'back', 'told', 'quiet', 'pin', 'schedOff', 'ranOn', 'ran', 'knows', 'again']
function asChat(bee, rec) {
  const base = Object.create(bee)
  for (const k of CHAT_OWN) base[k] = undefined
  base.status = 'idle'; base.schedule = { mode: 'manual' }
  return Object.assign(Object.create(base), rec)
}
// The pages: the bees and chats as the main process sent them, each chat put back on top of its bee
function takeBees(S, d) {
  S.agents = d.agents; S.court = d.court || []; S.hosts = d.hosts || []; S.keeper = S.court.find(a => a.staff === 'keeper') || null          // those who look after the hive have chats like a bee but are none of the user's own
  const by = new Map([...d.agents, ...S.court, ...S.hosts].map(a => [a.id, a]))
  S.chats = (d.chats || []).filter(c => by.has(c.bee)).map(c => asChat(by.get(c.bee), c))
}
// What a chat is called until the user names it: the start of its first message
function titleFrom(text) {
  const l = String(text || '').split('\n').map(x => x.replace(/^[#>*\-\s]+/, '').replace(/[*`]/g, '').trim()).find(Boolean) || ''
  return l.length > 48 ? l.slice(0, 47).trimEnd() + '…' : l
}
// Which of a bee's chats the sidebar shows, in order: the ones that wait for the user, the ones at work, then the newest.
// A chat that has been quiet for a day folds away unless it is open in a tab. → {rows, older}
const CHAT_QUIET = 24 * 3600000
const chatWaits = c => !!((c.approvals && c.approvals.length) || (c.asks && c.asks.length) || c.hand)
const chatAt = c => (c.status === 'running' ? Date.now() : c.lastEndAt || c.lastRunAt || c.createdAt || 0)
function chatRows(list, open = [], now = Date.now()) {
  const rank = c => (chatWaits(c) ? 0 : c.status === 'running' ? 1 : 2)
  const sorted = [...list].sort((a, b) => rank(a) - rank(b) || chatAt(b) - chatAt(a))
  const live = c => rank(c) < 2 || open.includes(c.id) || (c.queue && c.queue.length)
  const shown = c => live(c) || (c.kind === 'chat' && now - chatAt(c) < CHAT_QUIET)
  const older = sorted.filter(c => !shown(c) && c.kind !== 'look')
  return older.length < 2 && older.every(c => c.kind === 'chat') ? { rows: sorted.filter(c => shown(c) || older.includes(c)), older: [] } : { rows: sorted.filter(shown), older }
}

// The same inside a sentence: "today 18:00"
const midText = d => whenText(d).replace(/^(Today|Tomorrow|Yesterday)/, m => m.toLowerCase())

// Small things a page keeps for itself between starts
const saved = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) || or } catch { return or } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// Text being written in a place that can close under it: kept until it is saved or given up, and put back if what it
// started from is still the same
const startedFrom = {}
const unsaved = (k, was) => { startedFrom[k] = was; const u = saved('text:' + k, null); return u && u.was === was ? u.text : was }
const keepText = (k, text) => keep('text:' + k, { was: startedFrom[k], text })
const dropText = k => { try { localStorage.removeItem('text:' + k) } catch {} }
// A form somebody typed in does not go away by one wrong key or a click beside it
function guard(d) {
  let typed = false, warned = 0
  const stays = () => { if (!typed || Date.now() - warned < 4000) return false; warned = Date.now(); toast('Press Esc again to close without saving'); return true }
  d.addEventListener('input', e => { if (e.target.matches('textarea, input[type=text], input:not([type])') && !e.target.dataset.text) typed = true })
  d.addEventListener('cancel', e => { if (e.target === d && !e.defaultPrevented && stays()) e.preventDefault() })
  d.addEventListener('close', () => { typed = false; warned = 0 })
  return () => typed
}

// A small dialog in the page. → {v: what the pressed button is called, and every named field} or null
function popup(html, onOpen) {
  return new Promise(resolve => {
    const d = document.createElement('dialog'), f = document.createElement('div')
    d.className = 'dlg1'; f.innerHTML = html; d.appendChild(f)
    document.body.appendChild(d)
    let out = null
    const typed = guard(d)
    d.addEventListener('mousedown', e => { d._down = e.target === d })          // a drag that ends outside does not close it
    d.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) { out = b.dataset.v; d.close() } else if (e.target === d && d._down && !typed()) d.close() })
    d.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && (e.metaKey || (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox'))) { e.preventDefault(); const b = d.querySelector('.btn.primary[data-v]'); if (b) b.click() } })
    d.addEventListener('close', () => { const vals = Object.fromEntries([...d.querySelectorAll('[name]')].map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value])); d.remove(); resolve(out ? { v: out, ...vals } : null) })
    d.showModal()
    if (onOpen) onOpen(d)
  })
}

// Words to begin with, put into a message box. What the user is writing stays, and they come after it; another suggestion, when that was not touched, takes the place of the last one
const hint = { own: '', all: null }
function withHint(now, text) {
  if (now !== hint.all) hint.own = now.trimEnd()
  return (hint.all = hint.own ? hint.own + '\n\n' + text : text)
}

if (typeof module !== 'undefined' && module.exports)
  module.exports = { splitVerdict, takeBees, beeFace, withHint, enterDoes, nextLine, mdRules, linkEnd, APP_LINKS, MD_LINKS, noMarks, permsOf, permAs, permHint, LEVELS, levelName, modelName, modelRows, modelAt, nearLevel, CHAT_OWN, asChat, titleFrom, chatRows, chatWaits, chatAt, esc, gentle, STATUS, RANKS, splitReport, REPORT_LABEL, rankOf, beeSvg, SKINS, COURT, SKIN_COLORS, FACES, FACE, faceAt, freeFace, setSkin, addSkins, skinFallback, skinIdx, STICKER, stickerSvg, schedText, schedKind, dayMatch, nextRun, whenText, fmtDur, fmtTok, fmtUsd, ago, tilde, resolvePath, isWeekdays, isWeekends, eventText }
