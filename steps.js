/* What a bee does on the way to its answer, in lines: the tools it uses, its thoughts, and the helpers (sub-agents) it sends out.
   Each line starts with a honeycomb cell, in a colour of its kind; a helper has a face instead. Steps that follow each other are one line, which opens to the steps */

// The same tools under the names other CLIs give them
const ALIAS = {
  run_shell_command: 'Bash', run_command: 'Bash', shell: 'Bash', bash: 'Bash', read_file: 'Read', view_file: 'Read', read: 'Read', read_many_files: 'Read', write_file: 'Write', write_to_file: 'Write', write: 'Write',
  replace: 'Edit', edit: 'Edit', edit_file: 'Edit', replace_file_content: 'Edit', multi_replace_file_content: 'Edit', search_file_content: 'Grep', grep_search: 'Grep', grep: 'Grep', glob: 'Glob', find_by_name: 'Glob', list_directory: 'Glob', list_dir: 'Glob', ls: 'Glob',
  google_web_search: 'WebSearch', search_web: 'WebSearch', web_search: 'WebSearch', web_fetch: 'WebFetch', read_url_content: 'WebFetch',
}
// What a tool did, in words: [icon, while it goes on, once it is done, what several of them are counted as]
const DOING = {
  Bash: ['terminal', 'Running', 'Ran', 'command'], Read: ['doc', 'Reading', 'Read', 'file'], Write: ['edit', 'Writing', 'Wrote', 'edit'], Edit: ['edit', 'Editing', 'Edited', 'edit'], MultiEdit: ['edit', 'Editing', 'Edited', 'edit'], NotebookEdit: ['edit', 'Editing', 'Edited', 'edit'],
  Grep: ['search', 'Searching for', 'Searched for', 'search'], Glob: ['search', 'Looking for', 'Looked for', 'search'], ToolSearch: ['search', 'Looking for a tool', 'Looked for a tool', 'search'], WebSearch: ['globe', 'Searching the web for', 'Searched the web for', 'search'], WebFetch: ['globe', 'Reading', 'Read', 'page'],
  Skill: ['book', 'Using the skill', 'Used the skill', 'skill'],
  TodoWrite: ['checks', 'Updating its steps', 'Updated its steps', ''], TaskCreate: ['checks', 'Adding a step:', 'Added a step:', ''], TaskUpdate: ['checks', 'Updating its steps', 'Updated its steps', ''],
}
const COUNTS = { command: ['Ran', 'command'], file: ['read', 'file'], edit: ['edited', 'file'], page: ['read', 'page'], skill: ['used', 'skill'], tool: ['used', 'tool'] }
const TINT = { command: 'run', file: 'look', search: 'look', page: 'look', edit: 'edit', skill: 'tool', tool: 'tool', think: 'think', helper: 'help' }
const isHelper = e => /^(Agent|Task)$/.test(e.name || '')
const inputOf = e => (e.input && typeof e.input === 'object' ? e.input : {})

const cellOf = (kind, icon) => `<i class="cell c-${TINT[kind] || 'plan'}">${ICON[icon] || ICON.blocks}</i>`
// Several kinds of steps: a small honeycomb, a cell in the colour of each
const HEX = 'M0-4.3L3.72-2.15V2.15L0 4.3L-3.72 2.15V-2.15Z'
const combOf = kinds => { const k = [...new Set(kinds.map(x => TINT[x] || 'plan'))].slice(0, 3), c = [0, 1, 2].map(i => k[i % k.length]); return `<i class="cell comb"><svg width="20" height="20" viewBox="0 0 20 20">${[[5.4, 6.3], [14.6, 6.3], [10, 14.2]].map(([x, y], i) => `<path class="c-${c[i]}" transform="translate(${x} ${y})" d="${HEX}"/>`).join('')}</svg></i>` }
const OK1 = `<i class="ok1">${ICON.check}</i>`
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const capital = s => s.replace(/^./, c => c.toUpperCase())
const tokText = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n)) + ' tokens'

function doing(e) {
  const i = inputOf(e), name = ALIAS[e.name] || e.name, d = DOING[name], first = String(e.desc || '').split('\n')[0].slice(0, 300), mcp = /^mcp__(.+)__(.+?)$/.exec(e.name || '')
  if (mcp) return { icon: 'blocks', now: 'Using', did: 'Used', kind: 'tool', what: `${mcp[2].replace(/_+/g, ' ')}`, more: mcp[1].replace(/^claude_ai_/, '').replace(/_+/g, ' ') }
  if (!d) return { icon: 'blocks', now: `${e.name}`, did: `${e.name}`, kind: 'tool', what: first }
  const path = i.file_path || i.notebook_path || i.absolute_path || i.AbsolutePath || i.TargetFile || (d[3] === 'file' && i.path), file = typeof path === 'string' && path
  if (name === 'Bash' && i.description) return { icon: d[0], now: '', did: '', kind: d[3], what: String(i.description).slice(0, 200) }          // said by the bee itself: "Run the tests"
  return { icon: d[0], now: d[1], did: d[2], kind: d[3], file, code: !file && /^(Bash|Grep|Glob)$/.test(name),
    what: /^(TodoWrite|TaskUpdate|ToolSearch)$/.test(name) ? '' : file ? baseOf(file) : name === 'TaskCreate' ? String(i.subject || '') : name === 'Skill' ? String(i.skill || i.name || first) : first }
}
const whatHtml = w => (w.what ? `${w.now ? ' ' : ''}<b class="${w.code ? 'mono' : ''}"${w.file ? ` data-fp="${esc(w.file)}"` : ''}>${esc(w.what)}</b>` : '') + (w.more ? ` · ${esc(w.more)}` : '')
function toolNode(e) {
  const w = doing(e), i = inputOf(e), diff = editDiff(e.name, i), n = document.createElement('details')
  const add = /p"/.test(diff) ? countLines(i, 'new') : 0, del = countLines(i, 'old')
  n.className = 'tool wait'; n._w = w; n.dataset.tid = e.tid || ''; n.title = String(e.desc || '').slice(0, 1200)
  n.innerHTML = `<summary>${cellOf(w.kind, w.icon)}<span class="ell"><span class="vb sweep">${esc(w.now)}</span>${whatHtml(w)}</span>${diff ? `<span class="n"><i>+${add}</i> <u>−${del}</u></span>` : ''}${ICON.caretR}</summary>${w.kind === 'command' && e.desc ? `<div class="out cmd">${esc(String(e.desc).slice(0, 4000))}</div>` : ''}${diff}`
  n.classList.toggle('bare', n.children.length === 1)
  return n
}
function countLines(i, k) {
  const len = s => (typeof s === 'string' && s ? s.replace(/\n$/, '').split('\n').length : 0), key = k + '_string'
  return Array.isArray(i.edits) ? i.edits.reduce((n, x) => n + len(x && x[key]), 0) : k === 'new' ? len(i.new_string != null ? i.new_string : i.content) : len(i.old_string)
}
// A thought: how long it took, and what it was when the model shows it. Some models show only the heads of their thoughts, each in bold
function thinkNode(e) {
  const n = document.createElement('details'), text = String(e.text || ''), head = e.ms ? '' : (/^\*\*(.+?)\*\*/.exec(text) || ['', ''])[1]
  n.className = 'tool think' + (text ? '' : ' bare'); n._w = { kind: 'think', icon: 'think', ms: e.ms || 0 }
  n.innerHTML = `<summary>${cellOf('think', 'think')}<span class="ell">${e.ms ? `Thought for ${fmtDur(e.ms)}` : 'Thought it over'}${head ? ` · ${esc(head)}` : ''}</span>${ICON.caretR}</summary>${text ? `<div class="mind md">${renderMd(text, baseDir(), S.home)}</div>` : ''}`
  return n
}

// ───────── Helpers ─────────
// A sub-agent is a little one of the same set as the bees, with a face none of them has. The same call gets the same face each time the chat is opened
function helperFace(tid, near) {
  const set = FACES[SKIN], mine = (S.agents || []).map(faceAt).filter(f => f[0] === SKIN).map(f => f[1]), kept = Object.values(STAFF).map(j => j[SKIN])
  const all = set ? set.map((_, i) => i) : SKIN_COLORS.map((_, i) => i), free = all.filter(i => !mine.includes(i) && !kept.includes(i)), left = free.length ? free : all
  let at = [...String(tid || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % left.length
  for (let k = 0; k < left.length && near.includes(left[at]); k++) at = (at + 1) % left.length
  return left[at]
}
const faceHtml = i => beeSvg(FACES[SKIN] ? { face: String(i), color: FACES[SKIN][i] ? SKIN_COLORS[FACES[SKIN][i][1]] : SKIN_COLORS[0] } : { color: SKIN_COLORS[i] }, 'happy', 22)
function helpNode(e, near) {
  const i = inputOf(e), n = document.createElement('details'), face = helperFace(e.tid, near), type = String(i.subagent_type || '').replace(/^general-purpose$/, ''), ask = String(i.prompt || '').trim()
  n.className = 'tool help wait'; n._w = { kind: 'helper', icon: 'users' }; n._face = face; n._t = e.t; n.dataset.tid = e.tid || ''
  n.innerHTML = `<summary><span class="wee">${faceHtml(face)}</span><span class="ell"><b>${esc(String(i.description || e.desc || 'Helper').split('\n')[0].slice(0, 200))}</b>${type ? ` · ${esc(type)}` : ''}<span class="now1"></span></span><span class="st1"><i class="go1"></i></span>${ICON.caretR}</summary><div class="in1">${ask ? `<div class="out ask1">${esc(ask.slice(0, 4000))}</div>` : ''}</div>`
  n.classList.toggle('bare', !ask)
  helpSay(n)
  return n
}
// Beside its name: what it is at and for how long; once it is back, how long it took and what it used
function helpSay(n) {
  const at = n.querySelector('.now1'), wait = n.classList.contains('wait'), t = (wait ? [n._at || 'at work', n._t && Date.now() - n._t >= 1000 && fmtDur(Date.now() - n._t)] : [n._bad, n._ms && fmtDur(Math.max(1000, n._ms)), n._tok && tokText(n._tok)]).filter(Boolean).map(x => ' · ' + x).join('')
  if (at.textContent !== t) at.textContent = t
}
const saidNode = text => { const d = document.createElement('div'); d.innerHTML = `<div class="md said1">${renderMd(text, baseDir(), S.home)}</div>`; markPaths(d); return d.firstElementChild }
function helpDone(n, e) {
  if (!n.classList.contains('wait')) return
  if (e.away) return void (n._far = true)          // it works on by itself; its report comes later
  n.classList.remove('wait')
  n._end = e.t; n._ms = e.ms || (n._t && e.t > n._t ? e.t - n._t : 0); n._tok = e.tok || 0
  n._bad = e.bad ? (/^(stopped|killed|cancel)/.test(e.bad) ? 'stopped' : 'failed') : ''
  n.classList.toggle('bad', n._bad === 'failed')
  n.querySelector('.st1').innerHTML = n._bad ? '' : OK1
  const said = String(e.text || '').trim()
  if (said) { n.lastElementChild.appendChild(saidNode(said)); n.classList.remove('bare') }
  helpSay(n); sumUp(n.closest('.runs'))
}
const helperOf = tid => tid && [...tl.querySelectorAll('.help')].find(n => n.dataset.tid === tid)
const helpTick = () => tl.querySelectorAll('.help.wait').forEach(helpSay)

// ───────── Lines ─────────
// Steps that follow each other are one line: what is going on, or how much was done. box: the conversation, or what a helper did
function putTool(node, sub, box = tl) {
  const crew = node.matches('.help')
  let g = box.lastElementChild
  if (!g || !g.matches('.runs') || g.classList.contains('sub') !== sub || g.classList.contains('crew') !== crew) { g = el('runs one' + (sub ? ' sub step' : '') + (crew ? ' crew open' : ''), `<button class="sum"></button><div class="in1"></div>`); box.appendChild(g) }
  g.lastElementChild.appendChild(node); g.classList.toggle('one', g.lastElementChild.children.length === 1)
  sumUp(g)
}
// The helpers sent out together
const crewNear = box => { const g = box.lastElementChild; return g && g.matches('.crew') ? [...g.lastElementChild.children].map(n => n._face) : [] }
function crewHtml(all) {
  const out = all.filter(n => n.classList.contains('wait')).length, bad = all.filter(n => n._bad === 'failed').length, cut = all.filter(n => n._bad === 'stopped').length, cell = cellOf('helper', 'users')
  if (out) return `${cell}<span class="ell">${many(all.length, 'helper')} at work${out < all.length ? ` · ${all.length - out} back` : ''}</span>`
  const t0 = Math.min(...all.map(n => n._t || Infinity)), t1 = Math.max(...all.map(n => n._end || 0)), tok = all.reduce((s, n) => s + (n._tok || 0), 0)
  return `${cell}<span class="ell">${[many(all.length, 'helper'), cut && `${cut} stopped`, t1 > t0 && fmtDur(Math.max(1000, t1 - t0)), tok && tokText(tok)].filter(Boolean).join(' · ')}</span>${bad ? `<span class="bad1">${bad} failed</span>` : cut ? '' : OK1}`
}
function sumUp(g) {
  if (!g || g.classList.contains('one')) return
  const all = [...g.lastElementChild.children], sum = g.firstElementChild
  let html
  if (g.classList.contains('crew')) html = crewHtml(all)
  else {
    const did = all.filter(n => n._w.kind !== 'think'), now = did.filter(n => n.classList.contains('wait')).pop(), ms = all.reduce((s, n) => s + (n._w.ms || 0), 0), mind = ms ? `<span class="mind1"> · thought for ${fmtDur(ms)}</span>` : ''
    if (now) html = `${cellOf(now._w.kind, now._w.icon)}<span class="ell sweep">${esc(`${now._w.now} ${now._w.what}`.trim())}</span>`
    else if (!did.length) html = `${cellOf('think', 'think')}<span class="ell">${ms ? `Thought for ${fmtDur(ms)}` : 'Thought it over'}</span>`
    else {
      const bad = did.filter(x => x.classList.contains('bad')).length, end = bad ? `<span class="bad1">${did.length > 1 ? bad + ' ' : ''}failed</span>` : OK1
      if (did.length === 1) html = `${cellOf(did[0]._w.kind, did[0]._w.icon)}<span class="ell">${esc(did[0]._w.did)}${whatHtml({ ...did[0]._w, file: '' })}${mind}</span>${end}`
      else {
        const n = {}, files = {}
        for (const x of did) { const k = x._w.kind; if (!k) continue; (files[k] = files[k] || new Set()).add(x._w.file || x._w.what); n[k] = (n[k] || 0) + 1 }
        const only = Object.keys(n), mixed = new Set(only.map(k => TINT[k])).size > 1, lead = did.find(x => x._w.kind) || did[0], parts = only.map(k => { const c = k === 'file' || k === 'edit' ? files[k].size : n[k], [v, w] = COUNTS[k] || []; return k === 'search' ? 'searched ' + (['', 'once', 'twice'][c] || c + ' times') : `${v.toLowerCase()} ${many(c, w)}` })
        html = `${mixed ? combOf(only) : cellOf(lead._w.kind, lead._w.icon)}<span class="ell">${esc(capital(parts.join(', ') || 'updated its steps'))}${parts.length > 2 ? '' : mind}</span>${end}`
      }
    }
  }
  html += ICON.caretR
  if (sum._h !== html) { sum._h = html; sum.innerHTML = html }
}
function toolDone(t, text, bad) {
  if (!t.classList.contains('wait')) return
  t.classList.remove('wait')
  const vb = t.querySelector('.vb'); vb.classList.remove('sweep'); vb.textContent = t._w.did
  if (bad || /^\s*(<tool_use_error>|Error:|Exit code [1-9])/.test(text || '')) { t.classList.add('bad'); t.querySelector('summary > .ic:last-child').insertAdjacentHTML('beforebegin', '<span class="bad1">failed</span>') }
  sumUp(t.closest('.runs'))
}
// What a helper does goes under its name. False when the helper is not in this part of the conversation
function underHelper(e) {
  const h = helperOf(e.by), box = h && h.lastElementChild
  if (!h) return false
  if (e.role === 'tool') {
    const n = isHelper(e) ? helpNode(e, crewNear(box)) : toolNode(e)
    putTool(n, false, box)
    if (!isHelper(e)) { queuePaths(n); h._at = `${n._w.now} ${n._w.what}`.trim().replace(/^./, c => c.toLowerCase()) }
  } else if (e.role === 'assistant') box.appendChild(saidNode(e.text))
  else return false
  h.classList.remove('bare'); helpSay(h)
  return true
}
// What a round was made of, for the line it folds into
function workText(steps) {
  const all = steps.flatMap(s => [...s.querySelectorAll('.tool:not(.think)')]).filter(n => !n.parentElement.closest('.help')), help = all.filter(n => n.matches('.help')).length, n = all.length - help
  return [n && many(n, 'step'), help && many(help, 'helper')].filter(Boolean).map(x => ' · ' + x).join('')
}
