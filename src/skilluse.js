// Pure logic: how often a skill is opened, which ones could go, and where those go that were put away. No Electron dependency.
// A skill nobody opens still stands in the list every new session starts with, and a stale one leads a bee astray. So the hive counts, and the user decides
'use strict'
const fs = require('fs'), path = require('path'), os = require('os')
const garden = require('./garden')

const DAY = 86400000
const NEVER = { days: 14, sessions: 5 }, IDLE = { days: 60, sessions: 15 }          // never opened, and not opened any more: this long, and by this many sessions that had it
const AGAIN = 30 * 60000                                   // opened again in the same chat within this time: one use, not two
const KINDS = ['duplicate', 'outdated', 'plain']
const dir = root => path.join(root, 'skills'), awayDir = root => path.join(dir(root), '.away')
const load = f => { try { const o = JSON.parse(fs.readFileSync(f, 'utf8')); return o && typeof o === 'object' ? o : {} } catch { return {} } }
function store(f, o) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(f + '.tmp', f) }

// ───────── What was opened ─────────
// skills/.use.json: name → {n: times opened, last, given: sessions that had it since then, m: the version they had, by, keep, ask}
const useFile = root => path.join(dir(root), '.use.json')
const book = root => { const o = load(useFile(root)); return { v: o.v || 0, skills: o.skills && typeof o.skills === 'object' ? o.skills : {} } }
const change = (root, f) => { const b = book(root); f(b.skills, b); store(useFile(root), b) }
const rec = (all, name) => all[name] = all[name] || { n: 0, last: 0, given: 0 }

const NOT_READ = /^(Write|Edit|MultiEdit|NotebookEdit|Task|Agent|TodoWrite)$/, NO_PATH = /content|prompt|description|text|string/i
const wordsOf = i => (typeof i === 'string' ? i : i && typeof i === 'object' ? Object.entries(i).filter(([k]) => !NO_PATH.test(k)).map(([, v]) => (Array.isArray(v) ? v.filter(x => typeof x === 'string').join(' ') : typeof v === 'string' ? v : '')).join('\n') : '')
// The skills that one step of a bee opened: a file tool or a shell command that reads its SKILL.md, or Claude Code's own Skill tool for one installed there
function opened(e, root, home = os.homedir()) {
  if (!e || e.role !== 'tool' || NOT_READ.test(e.name || '')) return []
  if (e.name === 'Skill') { const m = /^hive-([a-z0-9-]+)$/.exec(String((e.input && (e.input.skill || e.input.command)) || '')); return m ? [m[1]] : [] }
  const s = wordsOf(e.input), out = new Set()
  if (!s.includes('SKILL.md')) return []
  const at = dir(root) + '/', ways = [at, at.replace(/ /g, '\\ '), ...(at.startsWith(home + '/') ? ['~' + at.slice(home.length)] : []), path.join(home, '.claude', 'skills', 'hive-'), '~/.claude/skills/hive-']
  for (const w of new Set(ways)) for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) {
    const m = /^([a-z0-9][a-z0-9-]{1,48})\/SKILL\.md/.exec(s.slice(i + w.length)), before = s.slice(0, i)
    if (m && !/>\s*["']?$/.test(before) && !/(^|[\n;&|"'(]\s*)(rm|mv|cp|ls|stat|touch|test|mkdir|git)\b[^\n;&|]*$/.test(before)) out.add(m[1])          // written, listed or moved is not read
  }
  return [...out]
}
const near = new Map()                                     // chat and skill → when it was opened there last
function first(seen, chat, name, t) { const k = `${chat} ${name}`, was = seen.get(k); seen.set(k, t); return !(was && t - was < AGAIN) }

function noteUse(root, chat, names, t = Date.now()) {
  if (near.size > 2000) near.clear()
  const got = names.filter(n => garden.SKILL_NAME.test(n) && fs.existsSync(path.join(dir(root), n, 'SKILL.md')) && first(near, chat, n, t))
  if (got.length) change(root, all => { for (const n of got) { const r = rec(all, n); r.n++; r.last = t; r.given = 0 } })
  return got
}
// A new session has these in its list. One that was rewritten starts anew: the old text was the one nobody wanted
function noteGiven(root, skills) {
  if (skills.length) change(root, all => { for (const s of skills) { const r = rec(all, s.name); if (!(r.m >= s.mtime)) { r.m = s.mtime; r.given = 0 } r.given++ } })
}
// What was there before the hive counted. rows: one per chat, {id, uses: [{name, t}], starts: [t], gets: name => bool}
const counted = root => book(root).v >= 1
function seed(root, skills, rows) {
  change(root, (all, b) => {
    b.v = 1
    for (const s of skills) {
      const r = rec(all, s.name), live = r.last, seen = new Map()
      const at = rows.flatMap(c => c.uses.filter(u => u.name === s.name && first(seen, c.id, u.name, u.t)).map(u => u.t))
      r.n += at.length; r.last = Math.max(r.last, 0, ...at)
      if (!live) r.given += rows.reduce((n, c) => n + (c.gets(s.name) ? c.starts.filter(t => t > Math.max(r.last, s.mtime)).length : 0), 0)
      r.m = Math.max(r.m || 0, s.mtime)
    }
  })
}
const planted = (root, names) => { if (names.length) change(root, all => { for (const n of names) rec(all, n).by = 'gardener' }) }
const drop = (root, name) => change(root, all => { delete all[name] })
// The user keeps it: nothing is said about it again until it is rewritten, or has lain idle for long
const keep = (root, name) => { garden.checkName(name); change(root, all => { const r = rec(all, name); r.keep = Date.now(); r.given = 0; delete r.ask; delete r.by }) }
const mine = (root, name) => { if (book(root).skills[name]) change(root, all => { delete all[name].by }) }          // they wrote in it themselves, so it is no longer on trial

// ───────── Which could go ─────────
const day = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`), sessions = n => `${n} session${n === 1 ? '' : 's'}`
// → [{name, kind, why, into}]. Counted here; what it takes reading for comes from Gardener (propose)
function review(root, skills, now = Date.now()) {
  const all = book(root).skills, out = []
  for (const s of skills) {
    const r = all[s.name]
    if (!r) continue
    const kept = r.keep >= s.mtime, ask = r.ask
    if (ask && !kept && s.mtime <= ask.t && (!ask.into || skills.some(x => x.name === ask.into))) { out.push({ name: s.name, kind: ask.kind, why: ask.why, into: ask.into || '' }); continue }
    if (s.linked || !(r.m >= s.mtime)) continue            // Claude Code outside the hive may be using it, and that is not seen here
    const lim = r.n || kept ? IDLE : NEVER
    if (r.given >= lim.sessions && now - Math.max(s.mtime, r.last || 0, r.keep || 0) >= lim.days * DAY) out.push({ name: s.name, kind: 'unused', into: '', why: r.last ? `Last opened ${day(r.last)}. ${sessions(r.given)} had it since and did not need it` : `${sessions(r.given)} had it, and none opened it` })
  }
  return out
}
// What Gardener would take out, from its answer at night. It only asks: nothing goes before the user says so
function propose(root, list, skills, skip = []) {
  const all = book(root).skills, by = new Map(skills.map(s => [s.name, s])), names = new Set((Array.isArray(list) ? list : []).map(x => x && x.name)), got = []
  for (const x of (Array.isArray(list) ? list : []).slice(0, 5)) {
    const s = x && by.get(x.name), why = String((x && x.why) || '').replace(/\s+/g, ' ').trim().slice(0, 240), r = s && all[s.name]
    if (!s || !why || !KINDS.includes(x.kind) || skip.includes(s.name) || (r && (r.keep >= s.mtime || (r.ask && s.mtime <= r.ask.t)))) continue
    if (x.kind === 'duplicate' && (!by.has(x.into) || x.into === s.name || names.has(x.into))) continue
    got.push({ name: s.name, ask: { kind: x.kind, why, ...(x.kind === 'duplicate' ? { into: x.into } : {}), t: Date.now() } })
  }
  if (got.length) change(root, now => { for (const g of got) rec(now, g.name).ask = g.ask })
  return got.map(g => g.name)
}
const view = r => ({ n: (r && r.n) || 0, last: (r && r.last) || 0, given: (r && r.given) || 0, fresh: !!r && r.by === 'gardener' && !r.n && !r.keep })
const uses = root => Object.fromEntries(Object.entries(book(root).skills).map(([n, r]) => [n, view(r)]))
// For Gardener to read, behind the name of a skill
const noteOf = r => !r ? '' : [r.n ? `opened ${times(r.n)}, last ${day(r.last)}` : r.given ? `never opened, ${sessions(r.given)} had it` : '', r.keep && 'the user keeps it', r.ask && 'already proposed'].filter(Boolean).join('; ')
const notes = root => Object.fromEntries(Object.entries(book(root).skills).map(([n, r]) => [n, noteOf(r)]).filter(x => x[1]))

// ───────── Put away ─────────
// skills/.away/<name>/ is the whole folder as it was; .list.json says since when, why, and who had it
const listFile = root => path.join(awayDir(root), '.list.json')
function putAway(root, name, why = '', home) {
  garden.checkName(name)
  const from = path.join(dir(root), name), to = path.join(awayDir(root), name), s = garden.listSkills(root, home).find(x => x.name === name)
  if (!s) throw new Error('No such skill')
  garden.linkSkill(root, name, false, home)
  const list = load(listFile(root))
  if (fs.existsSync(to)) { garden.keepOld(path.join(dir(root), '.history'), name, path.join(to, 'SKILL.md')); fs.rmSync(to, { recursive: true, force: true }) }          // an earlier one of that name
  list[name] = { t: Date.now(), why: String(why || '').slice(0, 240), description: s.description, scope: s.scope, n: (book(root).skills[name] || {}).n || 0 }
  store(listFile(root), list)
  fs.renameSync(from, to)
  garden.setScope(root, name, null, home); drop(root, name)
}
const listAway = root => Object.entries(load(listFile(root))).filter(([n]) => garden.SKILL_NAME.test(n) && fs.existsSync(path.join(awayDir(root), n, 'SKILL.md'))).map(([name, x]) => ({ name, t: x.t || 0, why: x.why || '', description: x.description || '', n: x.n || 0 })).sort((a, b) => b.t - a.t)
// live: the bees and projects there still are. A skill that was for some that are gone is for nobody, not for everybody
function bringBack(root, name, live, home) {
  garden.checkName(name)
  const list = load(listFile(root)), x = list[name], from = path.join(awayDir(root), name), to = path.join(dir(root), name)
  if (!x || !fs.existsSync(path.join(from, 'SKILL.md'))) throw new Error('That skill is no longer there')
  if (fs.existsSync(to)) throw new Error(`There is another skill called ${name} now. Delete that one first`)
  fs.renameSync(from, to)
  if (x.scope) { const ok = ids => (ids || []).filter(id => !live || live.includes(id)); garden.setScope(root, name, { bees: ok(x.scope.bees), projects: ok(x.scope.projects) }, home) }
  delete list[name]; store(listFile(root), list)
  change(root, all => { Object.assign(rec(all, name), { n: x.n || 0, keep: Date.now(), given: 0 }) })          // brought back is kept: it is not asked about again tomorrow
}
function dropAway(root, name) {
  garden.checkName(name)
  const list = load(listFile(root)), at = path.join(awayDir(root), name)
  garden.keepOld(path.join(dir(root), '.history'), name, path.join(at, 'SKILL.md'))
  fs.rmSync(at, { recursive: true, force: true }); delete list[name]; store(listFile(root), list)
}

module.exports = { NEVER, IDLE, opened, noteUse, noteGiven, counted, seed, planted, drop, keep, mine, review, propose, uses, notes, noteOf, times, putAway, listAway, bringBack, dropAway }
