// Main window: sidebar, Hive, Dashboard, Skills, Memory, the settings of a bee, ⌘K palette
'use strict'
const $ = s => document.querySelector(s)
let S = { agents: [], chats: [], autos: [], spaces: [], tasks: [], ideas: [], projects: [], engines: [], settings: {}, max: 40, home: '', colors: [], presets: {}, maxRounds: 3, teamMax: 6, feed: [], spend: {}, night: {} }
let view = 'hive', filter = 'all', sub = 'all', query = '', queenLine = '', queenBusy = false
let F = null                      // the form in the #hatch dialog: a new bee, the settings of one, or an automation
let G = null, skillOpen = new Set(), skillEdit = null, memOpen = new Set(), memEdit = null, memEv = '', memQ = '', memAll = new Set()   // Skills / Memory
let dashDate = dayKey(), dashData = null

const byId = id => S.agents.find(a => a.id === id)
const eng = id => S.engines.find(e => e.id === id) || { label: id, models: [] }
const upNames = a => Team.upIds(a).map(byId).filter(Boolean).map(x => x.name)
// Skip the repaint when nothing changed (keeps hover / clicks intact); on repaint, update --t so animations stay in phase
function setHtml(el, html) {
  if (el._h === html) return
  el._h = html
  el.style.setProperty('--t', Math.round(performance.now()))
  el.innerHTML = html
}

// The sidebar is in sidebar.js
function show(v) {
  if (R.open && R.wide) closeRoom(true)                   // a group that fills the window makes room for the page asked for
  if (v !== 'bee') try { localStorage.removeItem('last-bee') } catch {}
  if (view !== v) { memEdit = null; const t = $('#mem-text'); if (t) t.remove() }      // one editor at a time, on the page in front
  view = v
  if (v !== 'bee') tellView()                             // openBee does it for a chat, once it is in front
  for (const id of [...VIEWS.map(x => x[0]), 'settings', 'bee', 'project']) $('#v-' + id).hidden = id !== v
  $('#app').classList.toggle('on-bee', v === 'bee')
  renderSide()
  if (v === 'hive') renderHive()
  if (v === 'dash') loadDash()
  if (v === 'bee') renderBee()
  if (v === 'project') renderProject()
  if (v === 'activity') renderActivity()
  if (v === 'autos') renderAutos()
  if (v === 'tasks') { renderTasks(); loadGh() }
  if (['skills', 'memory', 'bee', 'project'].includes(v)) loadGarden()
  if (['files', 'bee', 'project'].includes(v)) loadOutputs()
  if (v === 'settings') { prefsNote = ''; renderSettings() }
  $('#main').scrollTop = 0
  markPlace()
}

// ───────── Hive ─────────
function buildHive() {
  $('#v-hive').innerHTML = `
  <div class="page-head">
    <div class="grow"><h1 class="round" id="hello"></h1><div class="sub" id="hive-sub"></div></div>
    <div class="seg" id="hive-view"></div>
    <div class="search">${ICON.search}<input type="search" id="q" placeholder="Search bees, skills, memory, chats" spellcheck="false"></div>
    <button class="btn primary" data-act="hatch">${ICON.plus}New bee</button>
  </div>
  <div class="queen-card">
    <span id="queen-bee"></span>
    <div class="who"><b class="round">Daily report</b> <span class="mute" id="queen-when"></span><div class="line" id="queen-line"></div></div>
    <button class="btn sm" data-act="view-report">View</button>
  </div>
  <div class="chips" id="chips"></div><div class="chips sub" id="chips2"></div>
  <div class="grid" id="grid"></div><div id="found"></div>`
  $('#q').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); renderHive(); searchMore(e.target.value, renderFound) })
}

const scheduled = a => a.schedule && a.schedule.mode !== 'manual'
const FILTERS = [['all', 'All', () => true], ['running', 'Running', a => statusOf(a) === 'running' || a.status === 'setup'], ['paused', 'Paused', a => a.status === 'paused' || a.status === 'sleeping'],
  ['sched', 'Scheduled', scheduled], ['error', 'Error', a => a.status === 'error'], ['stopped', 'Stopped', a => a.status === 'stopped']]
const KINDS = [['adhoc', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['interval', 'Interval'], ['event', 'On event']]
const matches = a => !query || [a.name, a.task, a.workspace, eng(a.engine).label, a.engine, a.model].some(x => String(x || '').toLowerCase().includes(query))

function renderHive() {
  if (view !== 'hive') return
  if (document.activeElement && document.activeElement.id === 'sq-input') return      // a squad is being renamed: leave the cards alone
  const A = S.agents, n = f => A.filter(FILTERS.find(x => x[0] === f)[2]).length
  $('#hello').textContent = 'Hive'
  $('#hive-sub').textContent = A.length ? [[n('running'), 'running'], [n('paused'), 'paused'], [n('error'), n('error') === 1 ? 'error' : 'errors']].filter(x => x[0]).map(x => `${x[0]} ${x[1]}`).join(' · ') || `${A.length} bee${A.length === 1 ? '' : 's'}, all idle` : 'No bees yet'
  setHtml($('#queen-bee'), queenSvg(34, 'happy', queenBusy ? 'running' : 'idle'))
  $('#queen-when').textContent = `Daily ${S.settings.reportTime || '18:00'}`
  $('#queen-line').textContent = queenBusy ? 'Queen is writing…' : queenLine || 'None yet'
  setHtml($('#chips'), FILTERS.filter(([id]) => id === 'all' || id === filter || n(id)).map(([id, label]) => `<button class="chip${filter === id ? ' on' : ''}" data-act="filter" data-f="${id}">${label}<span class="n">${n(id)}</span></button>`).join(''))
  const used = KINDS.filter(([k]) => A.some(a => schedKind(a.schedule) === k))
  if (!used.some(([k]) => k === sub)) sub = 'all'
  setHtml($('#chips2'), filter === 'sched' && used.length ? [['all', 'All scheduled'], ...used].map(([k, label]) => `<button class="chip${sub === k ? ' on' : ''}" data-act="sub" data-k="${k}">${label}<span class="n">${k === 'all' ? n('sched') : A.filter(a => schedKind(a.schedule) === k).length}</span></button>`).join('') : '')

  setHtml($('#hive-view'), [['comb', 'Honeycomb'], ['cards', 'Cards']].map(([k, l]) => `<button class="${hiveView === k ? 'on' : ''}" data-act="hive-view" data-k="${k}">${l}</button>`).join(''))
  const grid = $('#grid'), cols = Math.max(1, Math.floor((grid.clientWidth + GAP) / (300 + GAP))), colW = (grid.clientWidth - (cols - 1) * GAP) / cols
  let list = A.filter(FILTERS.find(x => x[0] === filter)[2]).filter(matches), html = ''
  grid.classList.toggle('comb', hiveView === 'comb')
  if (hiveView === 'comb') { if (filter === 'sched' && sub !== 'all') list = list.filter(a => schedKind(a.schedule) === sub); return setHtml(grid, combHtml(list, grid.clientWidth)) }
  if (filter === 'sched') {
    if (sub !== 'all') list = list.filter(a => schedKind(a.schedule) === sub)
    const t = a => { const d = nextRun(a.schedule); return d ? d.getTime() : Infinity }
    list = [...list].sort((x, y) => t(x) - t(y))
    html = list.length ? list.map(cardHtml).join('') : `<div class="guide">${A.some(scheduled) ? 'No scheduled bees match' : 'No scheduled bees yet. Pick a schedule in the settings of a bee.'}</div>`
  } else {
    const done = new Set()
    for (const a of list) {
      if (done.has(a.id)) continue
      const team = Team.teamOf(A, a.id)
      if (team.length > 1) { team.forEach(m => done.add(m.id)); html += teamHtml(team, cols, colW) } else html += cardHtml(a)
    }
    if (filter === 'all' && !query && A.length < S.max) html += `<button class="empty-slot" data-act="hatch">${ICON.plus}<span>New bee</span></button>`
    else if (!list.length) html = query ? '' : `<div class="guide">No bees match</div>`
  }
  setHtml(grid, html)
}

// ───────── Honeycomb view ─────────
// The same bees as cells of a comb: each squad is one cluster shaped by its relay, the rest sit together.
// A cell holds only who and how it is doing; the bee picked shows as a full card beside the comb
let hiveView = 'comb', combSel = ''                   // the honeycomb is what a new hive opens with; Cards stays one click away
try { hiveView = localStorage.getItem('hive-view') === 'cards' ? 'cards' : 'comb' } catch {}
const HX = { W: 138, H: 159, G: 8 }, HX_ROW = HX.H * 0.75 + HX.G, HX_HALF = (HX.W + HX.G) / 2
// Where a squad's bees go. A bee sits next to the bee it follows: the only follower straight to the right, several followers fanned out
// above and below, a bee that merges several to the right of them, in the middle. So a branch reads as a branch, whatever its length.
// Cells are (xh, row): xh counts half cells, and a comb only has cells where xh and row are both even or both odd
function combPlace(layers) {
  const at = new Map(), taken = new Set(), key = (xh, row) => xh + ',' + row
  const put = (id, xh, row) => {
    if ((xh + row) % 2) xh++
    if (taken.has(key(xh, row))) {                          // somebody is there already: the nearest free cell, never to the left
      let best = null
      for (let dx = 0; dx <= 8; dx++) for (let dr = -8; dr <= 8; dr++) {
        const x = xh + dx, r = row + dr
        if ((x + r) % 2 || taken.has(key(x, r))) continue
        const d = dx / 2 + Math.abs(dr)
        if (!best || d < best.d) best = { d, x, r }
      }
      if (best) { xh = best.x; row = best.r }
    }
    taken.add(key(xh, row)); at.set(id, { xh, row })
  }
  const FAN = [[1, -1], [1, 1], [2, 0], [-1, -1], [-1, 1], [1, -3], [1, 3]]           // where the 1st, 2nd, 3rd… follower of one bee goes
  const fanned = new Map()
  layers.forEach((layer, li) => layer.forEach((b, i) => {
    const ups = Team.upIds(b).filter(id => at.has(id)).map(id => at.get(id))
    if (!ups.length) return put(b.id, 0, [0, 2, -2, 4, -4, 6][i % 6] + (li ? 2 : 0))
    if (ups.length > 1) return put(b.id, Math.max(...ups.map(p => p.xh)) + 1, Math.round(ups.reduce((n, p) => n + p.row, 0) / ups.length))
    const up = Team.upIds(b).find(id => at.has(id)), sibs = S.agents.filter(x => Team.upIds(x).length === 1 && Team.upIds(x)[0] === up).length
    if (sibs <= 1) return put(b.id, ups[0].xh + 2, ups[0].row)
    const k = fanned.get(up) || 0, [dx, dr] = FAN[k % FAN.length]
    fanned.set(up, k + 1)
    put(b.id, ups[0].xh + dx, ups[0].row + dr)
  }))
  const minRow = Math.min(...[...at.values()].map(p => p.row)), minX = Math.min(...[...at.values()].map(p => p.xh))
  for (const p of at.values()) { p.x = (p.xh - minX) * HX_HALF; p.y = (p.row - minRow) * HX_ROW }
  return at
}
// A squad in one line. "A → B ∥ C → D" when every bee of a step follows every bee of the step before; a squad that branches is written branch by branch
function squadLine(team, fmt = m => esc(m.name), sep = x => x) {
  const A = S.agents, layers = Team.layersOf(A, team[0].id)
  const full = layers.every((l, i) => !i || l.every(m => { const u = Team.upIds(m).filter(id => byId(id)); return u.length === layers[i - 1].length && layers[i - 1].every(p => u.includes(p.id)) }))
  if (full) return layers.map(l => l.map(fmt).join(sep(' ∥ '))).join(sep(' → '))
  const paths = [], walk = (m, path) => { const d = path.includes(m) ? [] : Team.downOf(A, m.id); if (!d.length) paths.push([...path, m]); else d.forEach(x => walk(x, [...path, m])) }
  layers[0].forEach(r => walk(r, []))
  return paths.slice(0, 6).map(p => p.map(fmt).join(sep(' → '))).join(sep('  ·  '))
}
// The engine in one word, for the small places
const ENG_SHORT = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', 'cursor-agent': 'Cursor', antigravity: 'Antigravity', dsh: 'DeepSeek', grok: 'Grok' }
const engShort = a => ENG_SHORT[a.engine] || String(a.template || '').trim().split(/\s+/)[0].split('/').pop() || 'Custom'
function combCell(a, p) {
  const live = statusOf(a) === 'running', sched = scheduled(a), mood = a.status === 'error' ? 'sad' : a.status === 'sleeping' || a.status === 'paused' ? 'sleep' : 'happy'
  return `<div class="hx${live ? ' live' : ''}${a.id === combSel ? ' sel' : ''}${a.status === 'error' ? ' bad' : ''}" style="left:${p.x}px;top:${p.y}px;--bee:${esc(a.color)}" data-act="comb-pick" data-id="${a.id}" data-bee="${a.id}" draggable="true" title="${esc(a.name)} · ${esc(subline(a))} · ${esc(a.task)}${sched ? ' · ' + esc(schedText(a.schedule)) : ''}"><div class="hx-in${sched ? ' timed' : ''}">
    ${beeFace(a, sched ? 44 : 54, mood, live ? 'running' : a.status)}<div class="hx-nm round ell">${esc(a.name)}</div><div class="hx-task ell">${esc(engShort(a))}</div>${sched ? `<div class="hx-when">${ICON.clock}<span class="ell">${esc(schedText(a.schedule))}</span></div>` : ''}${pill(statusOf(a))}${waitsOf(a).length ? '<i class="hx-ask" title="Waits for you"></i>' : ''}</div></div>`
}
// The badge on a link is a button: click or right-click it to take that link out
const combLink = (p, q, sym, label, up, down) => `<div class="hx-link" data-link="${down.id}" data-up="${up.id}" data-act="link-menu" title="${esc(up.name)} → ${esc(down.name)} · click to remove this link" style="left:${(p.x + q.x) / 2 + HX.W / 2}px;top:${(p.y + q.y) / 2 + HX.H / 2}px"><span style="transform:rotate(${Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI}deg)">${sym}</span>${label ? `<em>${label}</em>` : ''}</div>`
const combBox = at => { const ps = [...at.values()]; return { w: Math.max(...ps.map(p => p.x)) + HX.W, h: Math.max(...ps.map(p => p.y)) + HX.H } }
function combSquad(team) {
  const lead = team[0], layers = Team.layersOf(S.agents, lead.id), at = combPlace(layers), box = combBox(at), last = layers[layers.length - 1]
  let links = ''
  for (const b of team) {
    const ups = Team.upIds(b).filter(id => at.has(id))
    ups.forEach((id, i) => { links += combLink(at.get(id), at.get(b.id), b.after && b.after.loop && ups.length === 1 ? '⇄' : '→', ups.length > 1 && i === ups.length - 1 ? 'merge' : '', byId(id), b) })
  }
  const busy = team.some(m => ['running', 'paused'].includes(m.status) || (m.queue && m.queue.length))
  const shape = [team.some(m => m.after && m.after.loop) ? 'review loop' : '', layers.some(l => l.length > 1) ? `${Math.max(...layers.map(l => l.length))} in parallel${team.some(m => Team.upIds(m).length > 1) ? ', then a merge' : ''}` : ''].filter(Boolean).join(' · ') || 'relay'
  return `<div class="hx-group" style="width:${Math.max(box.w, 236)}px"><div class="hx-gh"><button class="sq-name" data-act="squad-rename" data-id="${lead.id}" title="The squad's name: Queen and @mentions use it. Click to rename">${esc(squadNameOf(lead))}</button>
    ${busy ? `<button class="btn sm icon ghost danger" data-act="team-stop" data-id="${lead.id}" title="Stop the squad">${ICON.stop}</button>` : ''}${team.length < S.teamMax ? `<button class="btn sm relay-add" data-act="relay" data-id="${last.length === 1 ? last[0].id : lead.id}" title="Add a bee to the end of this squad">${ICON.plus}Relay</button>` : ''}</div>
    <div class="hx-gs ell">${esc(lead.task)} · ${shape}</div><div class="hx-area" style="width:${box.w}px;height:${box.h}px">${team.map(b => combCell(b, at.get(b.id))).join('')}${links}</div></div>`
}
// few: a handful of bees next to squads stay two wide, so the group fits beside the last squad instead of under it
function combSolo(bees, width, withHatch, few) {
  const n = bees.length + (withHatch ? 1 : 0), cols = Math.max(2, Math.min(n, few ? 2 : 99, Math.floor((width - HX_HALF + HX.G) / (HX.W + HX.G))))
  const pos = i => { const r = Math.floor(i / cols), c = i % cols; return { x: c * (HX.W + HX.G) + (r % 2 ? HX_HALF : 0), y: r * HX_ROW } }
  const rows = Math.ceil(n / cols), w = Math.min(n, cols) * (HX.W + HX.G) - HX.G + (rows > 1 ? HX_HALF : 0), h = HX.H + (rows - 1) * HX_ROW
  const hatch = withHatch ? (() => { const p = pos(bees.length); return `<button class="hx add" style="left:${p.x}px;top:${p.y}px" data-act="hatch"><span class="hx-in"><span class="plus">+</span><span class="hx-task">New bee</span></span></button>` })() : ''
  return `<div class="hx-group" style="width:${w}px"><div class="hx-gh"><b class="round">${bees.length ? 'On their own' : S.agents.length ? 'A new bee' : 'No bees yet'}</b></div><div class="hx-gs">${bees.length || !S.agents.length ? `${bees.length} bee${bees.length === 1 ? '' : 's'}` : 'on its own, or into a relay'}</div><div class="hx-area" style="width:${w}px;height:${h}px">${bees.map((b, i) => combCell(b, pos(i))).join('')}${hatch}</div></div>`
}
function combHtml(list, width) {
  const A = S.agents, done = new Set(), squads = [], solo = []
  for (const a of list) {
    if (done.has(a.id)) continue
    const team = Team.teamOf(A, a.id)
    if (team.length > 1) { team.forEach(m => done.add(m.id)); squads.push(team) } else solo.push(a)
  }
  const shown = [...squads.flat(), ...solo]
  if (!shown.some(a => a.id === combSel)) combSel = (shown.find(a => a.status === 'running') || shown[0] || {}).id || ''
  const sel = byId(combSel), narrow = width < 760, leftW = narrow ? width : width - 340 - 20
  const hatch = filter === 'all' && !query && A.length < S.max
  if (!shown.length && !hatch) return query ? '' : '<div class="guide">No bees match</div>'
  const team = sel ? Team.teamOf(A, sel.id) : []
  const side = sel ? `<div class="hx-side">${cardHtml(sel)}${team.length > 1 ? `<div class="hx-where">${esc(squadNameOf(team[0]))} · ${squadLine(team, m => (m.id === sel.id ? `<b>${esc(m.name)}</b>` : esc(m.name)))}</div>` : ''}<div class="hx-hint">Click a cell to see it here · drag it onto another bee to follow that one (onto a second one to merge both) · double-click opens its chat</div></div>` : ''
  return `<div class="hx-page${narrow ? ' narrow' : ''}"><div class="hx-left">${squads.map(combSquad).join('')}${solo.length || hatch ? combSolo(solo, Math.max(HX.W * 2 + HX_HALF, leftW), hatch, squads.length > 0 && solo.length + (hatch ? 1 : 0) <= 6) : ''}</div>${side}</div>`
}

const GAP = 18          // grid gap, keep in sync with .grid in style.css
const subline = a => [eng(a.engine).label, a.model, a.queue && a.queue.length ? `${a.queue.length} queued` : ''].filter(Boolean).join(' · ')
const tailHtml = a => `<button class="tail" data-act="chat" data-id="${a.id}" title="Open chat">${a.tail && a.tail.length ? a.tail.map(l => `<div>${esc(l)}</div>`).join('') : '<div class="empty">No output yet</div>'}</button>`
function schedMeta(a) {
  if (!scheduled(a)) return 'Manual'
  if (a.schedule.mode === 'event') return eventText(a.schedule.event, id => (byId(id) || {}).name) + (a.status === 'paused' || a.status === 'stopped' ? ' · off' : '')
  const t = schedText(a.schedule)
  if (a.status === 'paused' || a.status === 'stopped') return t + ' · off'
  const d = nextRun(a.schedule)
  return d ? `${t} · next ${whenText(d)}` : t
}
function badgesHtml(a, short) {
  const b = [], c = a.changes, cost = a.today && a.today.day === dayKey() ? costText(a.today) : ''
  const wait = waitsOf(a)[0], n = busyOf(a).filter(x => x !== a).length
  if (wait) b.push(`<button class="badge approve" data-act="chat" data-id="${wait.id}"><i class="blink"></i>${(wait.approvals || []).length ? 'Needs approval' : 'Has a question'}</button>`)
  if (n) b.push(`<span class="badge">${n} more chat${n === 1 ? '' : 's'} working</span>`)
  if (c && c.files) b.push(`<button class="badge" data-act="chat" data-id="${a.id}" data-tab="changes" title="View changes">${c.files}${short ? '' : c.files === 1 ? ' file' : ' files'} <span class="add">+${c.add}</span> <span class="del">−${c.del}</span></button>`)
  if (a.isolate && a.branch) b.push(`<span class="badge" title="Own branch ${esc(a.branch)}">${ICON.branch}${short ? '' : esc(a.branch)}</span>`)
  if (cost) b.push(`<span class="badge" title="Today's spend">${cost}</span>`)
  const cx = a.context, pct = cx && cx.used && cx.window ? Math.round(cx.used / cx.window * 100) : 0, big = cx && cx.used >= 100000
  if (pct >= 30 || big) b.push(`<button class="badge${pct >= 50 || big ? ' hot' : ''}" data-act="chat" data-id="${a.id}" title="This session holds ${fmtTok(cx.used)}. Every round re-reads it; /compact or /new in the chat makes it small again">${short ? '' : 'Context '}${pct ? pct + '%' : fmtTok(cx.used)}</button>`)
  if (a.lastCost >= 1) b.push(`<span class="badge hot" title="What the last round cost">${short ? '' : 'Last round '}${fmtUsd(a.lastCost)}</span>`)
  return b.join('')
}
// Main button: run / pause / resume
function mainBtn(a, mini) {
  const b = (act, icon, label, cls = '') => `<button class="btn sm ${mini ? 'icon' : ''} ${cls}" data-act="${act}" data-id="${a.id}" title="${label}">${ICON[icon]}${mini ? '' : label}</button>`
  let out = ''
  if (a.status === 'running') out += b('pause', 'pause', 'Pause')
  else if (a.status === 'paused') out += b('continue', 'play', 'Resume', 'primary')
  else if (a.status !== 'setup' && a.prompt) out += b('run', 'play', 'Run', 'primary')
  if (a.needsSetup && a.status !== 'setup') out += b('continue', 'refresh', 'Retry clone')
  else if (['stopped', 'error', 'sleeping'].includes(a.status) && a.lastRunAt) out += b('continue', 'resume', 'Resume')
  if (['running', 'paused', 'setup'].includes(a.status) || (a.queue && a.queue.length)) out += `<button class="btn sm icon ghost" data-act="stop" data-id="${a.id}" title="Stop">${ICON.stop}</button>`
  return out
}
// Settings has its own button; delete and the rest live in the "more" menu (same as right-click)
const iconBtns = a => `<button class="btn sm icon ghost" data-act="edit" data-id="${a.id}" title="Settings">${ICON.gear}</button><button class="btn sm icon ghost" data-act="more" data-id="${a.id}" title="More">${ICON.more}</button>`

function cardHtml(a) {
  const g = a.git ? `<div class="gitline">${ICON.branch}<span class="ell">${esc(a.git.url.replace(/^.*[:/]([^/:]+\/[^/]+?)(\.git)?$/, '$1'))}${a.git.branch ? '@' + esc(a.git.branch) : ''}</span></div>` : ''
  return `<div class="card${statusOf(a) === 'running' ? ' running' : ''}" data-bee="${a.id}" style="--bee:${esc(a.color)}">
  <div class="card-head">${beeOf(a, 44)}<div class="grow"><div class="nmrow"><span class="nm round ell">${esc(a.name)}</span>${rankChip(a)}</div><div class="eng ell">${esc(subline(a))}</div></div>${pill(statusOf(a))}</div>
  ${tailHtml(a)}
  <div class="badges">${badgesHtml(a)}</div>
  <div class="meta"><span class="task ell">${esc(projOf(a) ? projOf(a).name : 'Its own folder')}</span><span class="sched">${esc(schedMeta(a))}</span></div>
  <div class="path ell" title="${esc(a.workspace)}">${esc(tilde(a.workspace, S.home))}</div>
  ${g}
  <div class="card-actions">${mainBtn(a)}<span class="sp"></span>
    ${!a.isolate && a.status !== 'setup' ? `<button class="btn sm relay-add" data-act="relay" data-id="${a.id}" title="Add a bee that picks up when this one is done: a reviewer, a tester…">${ICON.plus}Relay</button>` : ''}<button class="btn sm" data-act="chat" data-id="${a.id}">Chat →</button>${iconBtns(a)}</div>
</div>`
}

function relHtml(a, A) {
  const ups = upNames(a), out = []
  if (ups.length === 1) out.push(`↳ after ${esc(ups[0])}${a.after.loop ? ' · sends feedback back' : ''}`)
  if (ups.length > 1) out.push(`⇉ merges ${esc(ups.join(', '))}`)
  if (a.inbox && a.inbox.got) {
    const got = Object.values(a.inbox.got).map(g => g.name), wait = Team.upIds(a).filter(id => !a.inbox.got[id]).map(id => (byId(id) || {}).name).filter(Boolean)
    if (got.length && wait.length) out.push(`got ${esc(got.join(', '))}, waiting for ${esc(wait.join(', '))}`)
  }
  if (Team.isParallel(A, a.id) && a.worktree) out.push('own worktree')
  return out.map(t => `<span class="badge rel">${t}</span>`).join('')
}
function miniHtml(a, tight) {
  return `<div class="mini${a.status === 'running' ? ' running' : ''}" data-bee="${a.id}" style="--bee:${esc(a.color)}">
  <div class="card-head">${beeOf(a, 30)}<div class="grow"><div class="nmrow"><span class="nm round ell">${esc(a.name)}</span>${rankChip(a)}</div><div class="eng ell">${esc(subline(a))}</div></div>${pill(a.status, tight)}</div>
  ${tailHtml(a)}
  <div class="badges">${badgesHtml(a, true)}${relHtml(a, S.agents)}</div>
  <div class="card-actions">${mainBtn(a, true)}<span class="sp"></span><button class="btn sm icon ghost" data-act="chat" data-id="${a.id}" title="Chat">${ICON.chat}</button>${iconBtns(a)}</div>
</div>`
}
// Team box: 2 bees span 2 cells, 3 or more span 3 (capped at the column count); one column per layer
// Squads: a relay team under one name (kept on its first bee). "@Mochi-squad" in a group starts the whole chain
const squadNameOf = lead => String(lead.squadName || '').trim() || `${lead.name} squad`
const squadList = () => S.agents.filter(a => Team.isLead(S.agents, a)).map(lead => ({ lead, name: squadNameOf(lead), team: Team.teamOf(S.agents, lead.id) }))
function renameSquad(el) {
  const id = el.dataset.id, lead = byId(id), inp = document.createElement('input')
  inp.id = 'sq-input'; inp.type = 'text'; inp.maxLength = 30; inp.value = squadNameOf(lead); inp.spellcheck = false
  el.replaceWith(inp); inp.focus(); inp.select()
  let done = false
  const end = async save => { if (done) return; done = true; const v = inp.value.trim(); inp.blur(); inp.id = ''; if (save && v !== squadNameOf(lead)) await call('squadName', id, v === `${lead.name} squad` ? '' : v); $('#grid')._h = ''; renderHive() }
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) end(true); else if (e.key === 'Escape') end(false) })
  inp.addEventListener('blur', () => end(true))
}
function teamHtml(team, cols, colW) {
  const layers = Team.layersOf(S.agents, team[0].id), span = Math.min(cols, team.length === 2 ? 2 : 3)
  const W = span * colW + (span - 1) * GAP - 30, n = Math.max(1, Math.min(layers.length, Math.floor((W + 28) / (220 + 28))))
  const stacked = n < layers.length, w = (W - (n - 1) * 28) / n, tight = w < 250, dag = layers.some(l => l.length > 1)
  const chain = squadLine(team, m => `<span class="m"><span class="dot" style="background:${esc(m.color)}"></span>${esc(m.name)}</span>`, x => `<span class="sep">${x.trim()}</span>`)
  const busy = team.some(m => ['running', 'paused'].includes(m.status) || (m.queue && m.queue.length))
  const last = layers[layers.length - 1]
  return `<div class="team" style="grid-column:span ${span}">
  <div class="team-head"><button class="sq-name" data-act="squad-rename" data-id="${team[0].id}" title="The squad's name: Queen and @mentions use it. Click to rename">${esc(squadNameOf(team[0]))}</button><div class="chain grow">${chain}<span class="folder">· ${esc(team[0].task)}</span></div>
    ${busy ? `<button class="btn sm danger" data-act="team-stop" data-id="${team[0].id}">${ICON.stop}Stop</button>` : ''}
    ${team.length < S.teamMax ? `<button class="btn sm relay-add" data-act="relay" data-id="${last.length === 1 ? last[0].id : team[0].id}" title="Add a bee to the end of this squad">${ICON.plus}Relay<span class="faint">${team.length}/${S.teamMax}</span></button>` : `<span class="faint" style="font-size:12px">${team.length}/${S.teamMax}</span>`}</div>
  <div class="team-body${stacked ? ' stacked' : ''}${tight ? ' tight' : ''}${dag ? ' dag' : ''}" style="--cols:${n}">${layers.map(l => `<div class="layer">${l.map(m => miniHtml(m, tight)).join('')}</div>`).join('')}</div>
</div>`
}

// ───────── The settings of a bee ─────────
const firstInstalled = () => (S.engines.find(e => e.installed && !e.custom) || S.engines[0]).id
const defaultAt = () => { const d = new Date(Date.now() + 3600000); return `${dayKey(d)}T${hmOf(d)}` }

// The settings of a bee. A new one is made in newbee.js
function openHatch(pre = {}) {
  if (!pre.edit) return openNew(pre)
  const a = byId(pre.edit)
  F = {
    mode: 'edit', id: a.id, name: a.name, task: a.task, wsCustom: a.workspace, color: a.color, face: a.face, engine: a.engine, model: a.model || '', template: a.template || '', prompt: a.prompt || '',
    sched: formSched(a.schedule),
    sleepResume: a.sleepResume !== false, permission: a.permission, isolate: !!a.isolate, freshSchedule: a.freshSchedule !== false, noMcp: !!a.noMcp, mcpOff: a.mcpOff || [], noSkills: !!a.noSkills, chrome: !!a.chrome, browser: a.browser !== false,
    after: a.after ? { ids: Team.upIds(a), prompt: a.after.prompt, loop: !!a.after.loop, when: a.after.when || '', unsure: a.after.unsure === 'start' ? 'start' : 'skip' } : null, inRelay: Team.inTeam(S.agents, a.id), git: a.git,
  }
  buildForm()
  $('#hatch').showModal()
  $('#f-name').focus(); $('#f-name').select()
}

function buildForm() {
  $('#hatch-form').innerHTML = `
  <div class="dlg-head"><button type="button" class="nb-face sm" data-act="f-look" title="Change how it looks"><span id="f-bee"></span><i>${ICON.edit}</i></button><div class="grow"><h2 class="round">Settings · ${esc(F.name)}</h2><div class="mute" style="font-size:12.5px">${esc(tilde(F.wsCustom, S.home))}</div></div>
    <button type="button" class="btn icon ghost" data-act="hatch-close" title="Close">${ICON.x}</button></div>
  <div class="dlg-body">
    <div class="field"><div class="lab">Name</div><input type="text" id="f-name" maxlength="24" spellcheck="false" style="width:100%" value="${esc(F.name)}"></div>
    <div class="field" id="sec-relay"></div>
    ${F.git ? `<div class="field"><div class="lab">Remote Git</div><div class="ro ell sel">${esc(F.git.url)}${F.git.branch ? ' @ ' + esc(F.git.branch) : ''}</div></div>` : ''}
    <div class="field"><div class="lab">Color</div><div class="swatches" id="sec-color"></div></div>
    <div class="field"><div class="lab">Engine</div><div class="engines" id="sec-engine"></div><div id="sec-model" style="margin-top:10px"></div></div>
    <div class="field"><div class="lab">Prompt <span class="opt">optional, required for schedules</span></div><textarea id="f-prompt" rows="4" placeholder="What should it do">${esc(F.prompt)}</textarea></div>
    <div class="two">
      <div class="field"><div class="lab">Schedule</div><div id="sec-sched"></div></div>
      <div class="field"><div class="lab">Behaviour</div><div class="beh" id="sec-beh"></div></div>
    </div>
  </div>
  <div class="dlg-foot"><div class="preview grow ell" id="f-preview"></div><button type="button" class="btn" data-act="hatch-close">Cancel</button><button type="submit" class="btn primary" id="f-submit">Save</button></div>`
  updHead(); updRelay(); updColor(); updEngine(); updSched(); updBeh(); updPreview()
}

const updHead = () => { $('#f-bee').innerHTML = beeSvg(F, 'happy', 40); $('.nb-face').style.setProperty('--bee', F.color) }
const updPreview = () => {
  const e = eng(F.engine), cmd = e.template === null ? e.cmd : (F.template || e.template || '').trim().split(/\s+/)[0] || '(no command yet)'
  $('#f-preview').innerHTML = `<code>${esc(cmd)}</code> @ <code>${esc(tilde(F.wsCustom, S.home))}</code>`
}
const updColor = () => { $('#sec-color').innerHTML = S.colors.map(c => `<button type="button" class="swatch${F.color === c ? ' on' : ''}" data-act="f-color" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('') }

// "Only when": the handoff happens only if this sentence is true of what the bee before said
function whenHtml(when, unsure, input, act, from) {
  const EG = ['tests failed', 'the conversion rate is below 5%', 'it found new P0 issues', 'more than 3 files changed']
  return `<div class="when"><div class="lab" style="font-size:12px;font-weight:600;margin-bottom:6px">Only when <span class="opt" style="font-weight:400;color:var(--faint)">optional · a condition on ${esc(from)}'s reply</span></div>
    <input type="text" ${input} value="${esc(when || '')}" maxlength="500" placeholder="Leave empty to always hand off" spellcheck="false" style="width:100%">
    <div class="when-eg">e.g. ${EG.map(x => `<button type="button" data-act="when-eg">${esc(x)}</button>`).join('')}</div>
    <label class="check when-more" style="margin-top:6px"${when ? '' : ' hidden'}><input type="checkbox" data-change="${act}" ${unsure === 'start' ? 'checked' : ''}><span>Start anyway if the reply does not say</span></label></div>`
}
const whenMore = el => { const m = el.closest('.when').querySelector('.when-more'); if (m) m.hidden = !el.value.trim() }
function updRelay() {
  const el = $('#sec-relay'), par = Team.isParallel(S.agents, F.id)
  if (!F.after) { el.innerHTML = F.inRelay ? '<div class="lab">Relay</div><div class="ro">Team lead</div>' : ''; return }
  el.innerHTML = `<div class="lab">Relay</div><div class="relay-box" style="margin-top:0"><div>${F.after.ids.length > 1 ? 'Merges' : 'After'} <b>${esc(upNames(byId(F.id)).join(', '))}</b> <span class="faint">· fixed</span></div>
    ${whenHtml(F.after.when, F.after.unsure, 'id="f-after-when"', 'f-unsure', upNames(byId(F.id)).join(', '))}
    <div><div class="lab" style="font-size:12px;font-weight:600;margin-bottom:6px">Prompt on handoff <span class="opt" style="font-weight:400;color:var(--faint)">{from} upstream name · {reply} upstream summary</span></div><textarea id="f-after-prompt" rows="4">${esc(F.after.prompt)}</textarea></div>
    ${loopCheck(par)}</div>`
}
function loopCheck(parallel) {
  const lead = Team.leadOf(S.agents, F.id)
  return `<label class="check${parallel ? ' off' : ''}"><input type="checkbox" data-change="f-loop" ${F.after.loop && !parallel ? 'checked' : ''} ${parallel ? 'disabled' : ''}><span>If it fails, send back to <b>${esc(lead ? lead.name : '')}</b> to fix (up to ${S.maxRounds} rounds)${parallel ? '<span class="faint"> · not available in parallel</span>' : ''}</span></label>`
}

function updEngine() {
  $('#sec-engine').innerHTML = S.engines.map(e => `<button type="button" class="engine${F.engine === e.id ? ' on' : ''}${e.installed && !e.custom ? ' ok' : ''}" data-act="f-engine" data-e="${e.id}" ${e.installed ? '' : `disabled title="${esc(e.install ? 'Not found. Install: ' + e.install : e.url ? 'Not found. See ' + e.url : 'Not found on this Mac')}"`}><b>${esc(e.label)}</b><span>${e.custom ? 'Your own CLI' : e.installed ? 'Installed' : 'Not found'}</span></button>`).join('')
  const e = eng(F.engine), el = $('#sec-model')
  if (e.template !== null) {
    if (!F.template) F.template = e.template || ''
    el.innerHTML = `<div class="lab" style="font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:6px">Command template</div><input type="text" id="f-template" style="width:100%" class="mono" spellcheck="false" placeholder="mycli run {prompt}" value="${esc(F.template)}"><div class="hint"><code>{prompt}</code> becomes the prompt; no shell involved</div>`
  } else if (e.noModel) {
    el.innerHTML = `<div class="hint">${esc(e.label)} takes its model from its own settings</div>`
  } else {
    // A bee starts on the CLI's default model; the model button under the chat box changes it at any time
    el.innerHTML = `<div class="hint">${F.model ? `Model: <b>${esc(e.names?.[F.model] || F.model)}</b>` : 'Starts on the default model'} · change it in the chat, with the model button under the message box</div>`
  }
  updBeh(); updPreview()
}

const MODES = [['manual', 'Manual'], ['adhoc', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['interval', 'Interval'], ['event', 'Event']]
const EV_TYPES = [['commit', 'Git commit'], ['github', 'GitHub'], ['bee', 'A bee finishes']], EV_WHAT = [['pr', 'New pull request'], ['comment', 'New comment'], ['ci', 'CI failure']], EV_ON = [['done', 'Finishes'], ['error', 'Fails'], ['any', 'Either']]
// "On event": what the bee waits for
function eventFormHtml(e) {
  const seg = (list, cur, act) => `<div class="seg sm">${list.map(([k, l]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-act="${act}" data-k="${k}">${l}</button>`).join('')}</div>`
  const others = S.agents.filter(a => !F.id || a.id !== F.id)
  const body = {
    commit: `<input type="text" data-input="f-ev-branch" value="${esc(e.branch)}" placeholder="Branch (current one if empty)" spellcheck="false" style="width:210px">${seg([['local', 'In this folder'], ['remote', 'On the remote']], e.remote ? 'remote' : 'local', 'f-ev-remote')}
      <div class="hint" style="width:100%;margin:0">${e.remote ? 'Fetches origin every 5 minutes and runs when the branch has new commits.' : 'Runs when the branch in this bee\'s folder gets new commits.'} The bee's own commits do not count.</div>`,
    github: `${EV_WHAT.map(([k, l]) => `<label class="check" style="align-items:center"><input type="checkbox" data-change="f-ev-what" data-k="${k}" ${e.what.includes(k) ? 'checked' : ''} style="margin:0">${l}</label>`).join('')}
      <div class="hint${S.hasGh ? '' : ' warn'}" style="width:100%;margin:0">${S.hasGh ? 'Asks GitHub every 5 minutes through the gh CLI, for the repository in this bee\'s folder.' : 'Needs the gh CLI, which was not found on this Mac. Install it and run "gh auth login".'}</div>`,
    bee: `${others.length ? `<div class="ev-bees">${others.map(a => `<label class="check" style="align-items:center"><input type="checkbox" data-change="f-ev-bee" data-k="${a.id}" ${e.ids.includes(a.id) ? 'checked' : ''} style="margin:0"><span class="dot" style="background:${esc(a.color)}"></span>${esc(a.name)}</label>`).join('')}</div>` : '<span class="hint" style="margin:0">No other bees yet</span>'}${seg(EV_ON, e.on, 'f-ev-on')}
      <div class="hint" style="width:100%;margin:0">Runs with that bee's last reply attached. Works across folders and squads.</div>
      <div style="width:100%">${whenHtml(e.when, e.unsure, 'data-input="f-ev-when"', 'f-ev-unsure', 'that bee')}</div>`,
  }[e.type]
  return `${seg(EV_TYPES, e.type, 'f-ev-type')}<div class="ev-body">${body}</div><div class="ev-cool">At most once every <input type="number" min="0" max="1440" data-input="f-ev-cool" value="${e.cooldown}" style="width:70px"> min</div>`
}
// Daily also covers "weekdays only" and "weekends only": stored as a weekly schedule with those days, shown under Daily
const onlyOf = s => (s.mode !== 'weekly' ? '' : isWeekdays(s) ? 'weekdays' : isWeekends(s) ? 'weekends' : '')
function updSched() {
  const s = F.sched, time = `<input type="time" data-input="f-time" value="${esc(s.time)}">`
  const only = s.asDaily ? onlyOf(s) : '', shown = only ? 'daily' : s.mode
  const which = `<div class="seg sm">${[['', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends']].map(([k, l]) => `<button type="button" class="${only === k ? 'on' : ''}" data-act="f-only" data-k="${k}">${l}</button>`).join('')}</div>`
  const extra = {
    manual: '', adhoc: `<input type="datetime-local" data-input="f-at" value="${esc(s.at)}">`, daily: `${time}${which}`,
    weekly: `<div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="${(s.days || []).includes(d) ? 'on' : ''}" data-act="f-day" data-d="${d}">${DAYS[d]}</button>`).join('')}<button type="button" class="wk" data-act="f-weekdays">Weekdays</button><button type="button" class="wk" data-act="f-weekends">Weekends</button></div>${time}`,
    monthly: `Day <input type="number" min="1" max="31" data-input="f-dom" value="${s.dom || 1}" style="width:70px"> ${time}<div class="hint" style="width:100%;margin:0">Shorter months run on their last day</div>`,
    interval: `Every <input type="number" min="5" max="1440" data-input="f-every" value="${s.every || 60}" style="width:84px"> min`,
    event: eventFormHtml(s.event),
  }[shown]
  $('#sec-sched').innerHTML = `<div class="seg">${MODES.map(([k, l]) => `<button type="button" class="${shown === k ? 'on' : ''}" data-act="f-mode" data-k="${k}">${l}</button>`).join('')}</div><div class="sched-extra">${extra}</div>`
}
const PERM = {
  ask: ['Ask', 'Waits for your OK on every action'],
  safe: ['Auto-edit', 'Edits files without asking; everything else follows the CLI\'s rules'],
  full: ['Allow all', 'Never asks. Only use in folders you trust'],
  plan: ['Plan', 'Reads and proposes a plan without changing anything'],
}
// The MCP servers from the user's Claude Code setup, ticked = this bee may use it
let CS = null
async function loadSetup(force) { const r = await hive.call('claudeSetup', force); if (r && !r.error) CS = r; if (F && $('#sec-beh')) updBeh(); if (view === 'skills') renderGarden() }
// every server off = start the session without MCP at all, which saves the most
function setMcpOff(off) { F.mcpOff = off; F.noMcp = !!CS && CS.servers.length > 0 && CS.servers.every(s => off.includes(s.name)); updBeh() }
const MCP_ST = { connected: '', 'needs-auth': 'needs sign-in', failed: 'failed', pending: 'connecting' }
function mcpHtml() {
  if (!CS) { loadSetup(); return '<div class="mcp-box"><div class="mute" style="font-size:12px">Looking up your MCP servers…</div></div>' }
  if (!CS.servers.length) return ''
  const off = name => F.noMcp || F.mcpOff.includes(name), on = CS.servers.filter(s => !off(s.name))
  return `<div class="mcp-box"><div class="row"><span class="mute grow" style="font-size:12px">MCP servers this bee may use · ${on.length} of ${CS.servers.length}, ${on.reduce((n, s) => n + s.tools, 0)} tools</span>
    <button type="button" class="btn sm ghost" data-act="f-mcp-all">All</button><button type="button" class="btn sm ghost" data-act="f-mcp-none">None</button><button type="button" class="btn sm ghost" data-act="f-mcp-refresh" title="Look again">${ICON.refresh}</button></div>
  <div class="mcp-list">${CS.servers.map(s => `<label class="check" title="${esc(s.name)}"><input type="checkbox" data-change="f-mcp" data-n="${esc(s.name)}" ${off(s.name) ? '' : 'checked'}><span class="ell">${esc(s.label)}<span class="faint"> · ${esc(s.source)}${s.tools ? ` · ${s.tools} tool${s.tools === 1 ? '' : 's'}` : ''}${MCP_ST[s.status] ? ' · ' + MCP_ST[s.status] : ''}</span></span></label>`).join('')}</div>
  <div class="hint">Unticked servers are left out of this bee's sessions, so their tool lists do not ride along on every round.</div></div>`
}
function updBeh() {
  const el = $('#sec-beh')
  if (!el) return
  el.innerHTML = `<label class="check"><input type="checkbox" data-change="f-sleep" ${F.sleepResume ? 'checked' : ''}><span>Pause on lid close, resume on open</span></label>
  <label class="check"><input type="checkbox" data-change="f-fresh" ${F.freshSchedule ? 'checked' : ''}><span>Scheduled runs start a new session<span class="faint"> · keeps the cost of each run flat; memory and skills still carry over</span></span></label>
  <label class="check"><input type="checkbox" data-change="f-browser" ${F.browser ? 'checked' : ''}><span>Built-in browser<span class="faint"> · opens pages, clicks and fills in forms in the Browser tab beside its chat, signed in only where you signed in there. Asks before it pays, sends or deletes${F.engine === 'claude' ? '' : '. With this engine it needs the permission "Allow all" below'}</span></span></label>
  ${F.engine === 'claude' ? `<label class="check"><input type="checkbox" data-change="f-chrome" ${F.chrome ? 'checked' : ''}><span>Use my Chrome<span class="faint"> · this bee can open pages, click, fill in forms and read the console in your own Chrome, signed in as you. Needs the <a href="https://claude.ai/chrome" target="_blank" rel="noreferrer">Claude in Chrome</a> extension. Every browser action waits for your OK, whatever the permission level below</span></span></label><div class="hint warn" id="f-chrome-hint" style="margin:-2px 0 6px 26px" hidden></div>` : ''}
  ${F.engine === 'claude' ? `<label class="check"><input type="checkbox" data-change="f-noskills" ${F.noSkills ? 'checked' : ''}><span>No Claude Code skills<span class="faint"> · this bee cannot use any of the skills listed on the Skills page under "From Claude Code"</span></span></label>` + mcpHtml() : ''}
  <div><div class="row"><span class="mute" style="font-size:12px">Permissions</span><div class="seg">${Object.entries(PERM).map(([k, v]) => `<button type="button" class="${F.permission === k ? 'on' : ''}" data-act="f-perm" data-k="${k}">${v[0]}</button>`).join('')}</div></div>
    <div class="hint">${PERM[F.permission][1]}</div>${(F.permission === 'ask' || F.permission === 'plan') && F.engine !== 'claude' ? '<div class="hint warn">Only works with Claude Code; this engine runs as Auto-edit</div>' : ''}</div>
  ${F.inRelay ? '' : `<label class="check"><input type="checkbox" data-change="f-isolate" ${F.isolate ? 'checked' : ''}><span>Own branch<span class="faint"> · changes stay on its branch until you merge; switching starts a new session</span></span></label>`}`
  // Use my Chrome is on and the extension is nowhere to be found: say so here, before the bee finds out mid-task
  if (F.engine === 'claude' && F.chrome) hive.call('chromeExt').then(ok => { const h = $('#f-chrome-hint'); if (h && !ok) { h.hidden = false; h.innerHTML = 'The Claude in Chrome extension was not found in your browser. <a href="https://claude.ai/chrome" target="_blank" rel="noreferrer">Install it</a>, sign in with the same account as Claude Code, then restart Chrome. Until then this bee has no browser.' } }).catch(() => {})
}

async function submitForm() {
  const cfg = {
    name: F.name.trim(), color: F.color, face: F.face, engine: F.engine, model: F.model.trim(), template: F.template,
    prompt: F.prompt, permission: F.permission, sleepResume: F.sleepResume, isolate: F.isolate, freshSchedule: F.freshSchedule, noMcp: F.noMcp, mcpOff: F.mcpOff, noSkills: F.noSkills, chrome: F.engine === 'claude' && F.chrome, browser: F.browser,
    schedule: cfgSched(F.sched),
    after: F.after && F.after.ids.length ? { ids: F.after.ids, prompt: F.after.prompt, loop: F.after.loop, when: F.after.when || '', unsure: F.after.unsure } : null,
  }
  if (!cfg.name) return toast('Give the bee a name', 'err')
  $('#f-submit').disabled = true
  const r = await call('update', F.id, cfg)
  if ($('#f-submit')) $('#f-submit').disabled = false
  if (!r) return
  $('#hatch').close()
  toast('Saved')
}

// Form inputs
const INPUT = {
  'f-name': v => { F.name = v; if (F.mode === 'create') newReady() },
  'f-template': v => { F.template = v; if (F.mode === 'edit') updPreview() },
  'f-prompt': v => { F.prompt = v }, 'f-soul': v => { F.soul = v },
  'f-after-when': (v, el) => { F.after.when = v; if (el) whenMore(el) },
  'f-ev-when': (v, el) => { F.sched.event.when = v; if (el) whenMore(el) },
  'f-after-prompt': v => { F.after.prompt = v },
  'f-ev-branch': v => { F.sched.event.branch = v }, 'f-ev-cool': v => { F.sched.event.cooldown = Math.max(0, +v || 0) },
  'f-time': v => { F.sched.time = v }, 'f-at': v => { F.sched.at = v }, 'f-dom': v => { F.sched.dom = v }, 'f-every': v => { F.sched.every = v },
}
const CHANGE = {
  'f-loop': el => { F.after.loop = el.checked },
  'f-unsure': el => { F.after.unsure = el.checked ? 'start' : 'skip' }, 'f-ev-unsure': el => { F.sched.event.unsure = el.checked ? 'start' : 'skip' },
  'f-ev-what': el => { const s = new Set(F.sched.event.what); el.checked ? s.add(el.dataset.k) : s.delete(el.dataset.k); F.sched.event.what = [...s] },
  'f-ev-bee': el => { const s = new Set(F.sched.event.ids); el.checked ? s.add(el.dataset.k) : s.delete(el.dataset.k); F.sched.event.ids = [...s] },
  'f-sleep': el => { F.sleepResume = el.checked },
  'f-fresh': el => { F.freshSchedule = el.checked },
  'f-noskills': el => { F.noSkills = el.checked },
  'f-browser': el => { F.browser = el.checked },
  'f-chrome': el => { F.chrome = el.checked; updBeh() },
  'f-mcp': el => { const n = el.dataset.n, off = new Set(F.noMcp && CS ? CS.servers.map(s => s.name) : F.mcpOff); el.checked ? off.delete(n) : off.add(n); setMcpOff([...off]) },
  'f-isolate': el => { F.isolate = el.checked },
}

// ───────── Dashboard ─────────
function buildDash() {
  $('#v-dash').innerHTML = `
  <div class="page-head"><div class="grow"><h1 class="round">Dashboard</h1></div>
    <div class="dash-ctl"><input type="date" id="d-date"> Budget $<input type="number" id="d-budget" min="0" step="1" placeholder="No limit"> Report <input type="time" id="d-time">
    <span title="A Claude Code bee whose session is fuller than this is compacted before its next round. With a 1M-token window the percentage counts against 200k. 0 turns it off">Compact at <input type="number" id="d-compact" min="0" max="95" step="5">%</span>
    <label class="check" style="align-items:center" title="A session over 100k tokens that sat idle for an hour has lost its prompt cache; compact it before the next round instead of re-reading all of it"><input type="checkbox" id="d-cold">and when idle</label>
    <span title="Model for the daily report, Dreamer and Gardener">Chores <select id="d-chore"><option value="">Default</option><option value="haiku">haiku</option><option value="sonnet">sonnet</option><option value="opus">opus</option></select></span>
    <button class="btn primary" data-act="queen-report" id="d-go">Generate report</button></div></div>
  <div id="dash-body"></div>`
  $('#d-date').addEventListener('change', e => { dashDate = e.target.value || dayKey(); loadDash() })
  $('#d-budget').addEventListener('change', async e => { const r = await call('settings', { budget: +e.target.value || 0 }); if (r) { S.settings = r; renderDash() } })
  const set = async patch => { const r = await call('settings', patch); if (r) S.settings = r }
  $('#d-compact').addEventListener('change', e => set({ compactAt: +e.target.value || 0 }))
  $('#d-cold').addEventListener('change', e => set({ compactCold: e.target.checked }))
  $('#d-chore').addEventListener('change', e => set({ choreModel: e.target.value }))
  $('#d-time').addEventListener('change', async e => { const r = await call('settings', { reportTime: e.target.value }); if (r) { S.settings = r; renderHive() } })
}
async function loadDash() {
  if (view !== 'dash') return
  $('#d-date').value = dashDate; $('#d-date').max = dayKey()
  if (document.activeElement !== $('#d-budget')) $('#d-budget').value = S.settings.budget || ''
  $('#d-time').value = S.settings.reportTime || '18:00'
  if (document.activeElement !== $('#d-compact')) $('#d-compact').value = S.settings.compactAt || 0
  $('#d-cold').checked = S.settings.compactCold !== false; $('#d-chore').value = S.settings.choreModel || ''
  const r = await call('stats', dashDate)
  if (r) { dashData = r; renderDash() }
}
const loadDashSoon = debounce(loadDash, 1500)
function renderDash() {
  const d = dashData
  if (view !== 'dash' || !d) return
  const A = S.agents, st = id => d.agents.find(x => x.id === id) || { runs: 0, ms: 0, usd: 0, tok: 0, segs: [], week: [], last: '' }
  const sum = k => d.agents.reduce((n, x) => n + x[k], 0), today = d.date === dayKey()
  const active = d.agents.filter(x => x.runs || x.segs.length).length, need = A.filter(a => a.status === 'error' || a.status === 'paused' || (a.approvals && a.approvals.length))
  const budget = S.settings.budget, usd = today ? Math.max(sum('usd'), S.spend.day === d.date ? S.spend.usd : 0) : sum('usd')
  $('#d-go').disabled = queenBusy; $('#d-go').textContent = queenBusy ? 'Writing…' : 'Generate report'
  const kpi = (k, v, s, cls = '') => `<div class="kpi ${cls}"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`
  const now = Date.now(), pct = t => Math.max(0, Math.min(100, (t - d.start) / 864000))
  const rows = A.filter(a => st(a.id).segs.length)
  setHtml($('#dash-body'), `
  <div class="kpis">
    ${kpi('Active', `${active} <small>/ ${A.length}</small>`, '')}
    ${kpi('Runtime', fmtMin(sum('ms')), `${sum('runs')} runs`)}
    ${kpi('Spend', fmtUsd(usd), `${fmtTok(sum('tok'))} · budget ${budget ? '$' + budget : 'none'}`, budget && usd >= budget ? 'alert' : '')}
    ${kpi('Scheduled', A.filter(scheduled).length, '')}
    ${kpi('Needs you', need.length, need.length ? esc(need.map(a => a.name).join(', ')) : '', need.length ? 'alert' : '')}
  </div>
  <div class="panel report"><h3 class="round">${queenSvg(26)}Report</h3>${d.report ? `<div class="md">${reportHtml(d.report)}</div>` : `<div class="mute">${queenBusy ? 'Writing…' : 'None yet'}</div>`}</div>
  <div class="panel"><h3 class="round">Activity</h3>${rows.length ? `<div class="tl">${rows.map(a => `<div class="who"><span class="dot" style="background:${esc(a.color)}"></span><span class="ell">${esc(a.name)}</span></div><div class="track">${st(a.id).segs.map(g => `<i style="left:${pct(g[0])}%;width:${Math.max(.15, pct(g[1]) - pct(g[0]))}%"></i>`).join('')}${today ? `<span class="now" style="left:${pct(now)}%"></span>` : ''}</div>`).join('')}
    <div></div><div class="axis">${[0, 6, 12, 18, 24].map(h => `<span style="left:${h / 24 * 100}%">${h}:00</span>`).join('')}</div></div>` : '<div class="mute">No activity</div>'}</div>
  <div class="panel"><h3 class="round">Bees</h3>${A.length ? `<div class="atable-wrap"><table class="atable"><thead><tr><th>Name</th><th>Task</th><th>Status</th><th>Runtime</th><th>Spend</th><th>7 days</th><th>Last message</th></tr></thead><tbody>${A.map(a => {
    const x = st(a.id), mx = Math.max(1, ...x.week)
    return `<tr data-act="chat" data-id="${a.id}"><td><div class="row">${beeOf(a, 24)}<b>${esc(a.name)}</b></div></td><td>${esc(a.task)}</td><td>${pill(a.status)}</td><td>${x.runs ? `${x.runs} run${x.runs === 1 ? '' : 's'} · ${fmtMin(x.ms)}` : '<span class="faint">—</span>'}</td><td>${x.usd ? fmtUsd(x.usd) : x.tok ? fmtTok(x.tok) : '<span class="faint">—</span>'}</td><td>${x.week.some(Boolean) ? `<span class="spark">${x.week.map(v => `<i style="height:${Math.round(v / mx * 100)}%"></i>`).join('')}</span>` : '<span class="faint">—</span>'}</td><td class="said"><div class="ell">${esc(x.last) || '<span class="faint">—</span>'}</div></td></tr>`
  }).join('')}</tbody></table></div>` : '<div class="mute">No bees yet</div>'}</div>`)
}

// ───────── Skills / Memory ─────────
async function loadGarden() {
  const r = await call('garden')
  if (r) { G = r; renderGarden() }
}
function nightHtml(k) {
  const m = G.meta[k], n = G.night[k], busy = G.busy.includes(k), l = n.last
  const what = !l ? '' : k === 'gardener' ? (l.changed.length ? `skills: ${l.changed.join(', ')}` : 'no new skills') : (l.changed.length ? `updated ${l.changed.length} memor${l.changed.length === 1 ? 'y' : 'ies'}` : 'no memory changes')
  const duty = k === 'gardener' ? 'Distills reusable skills from new conversations' : 'Tidies shared memory and each bee\'s memory'
  return `<div class="night ${k}">${beeSvg({ color: m.color, face: k === 'dreamer' ? '19' : '5' }, k === 'dreamer' ? 'sleep' : 'happy', 46, false, busy ? 'running' : k === 'dreamer' ? 'sleeping' : 'idle')}
  <div class="info"><b class="round">${m.name}</b><span class="when">Daily <input type="time" data-night="${k}" value="${esc(n.time)}"></span>
    <div class="last">${l ? `Last ${whenText(new Date(l.t)) || ''} · ${l.review ? 'reviewed the memories' : `${l.agents} bee${l.agents === 1 ? '' : 's'}`} · ${esc(what)}${l.summary ? `<br>${esc(l.summary)}` : ''}` : duty}</div></div>
  <button class="btn" data-act="night-now" data-k="${k}" ${busy ? 'disabled' : ''}>${busy ? `${m.verb[0].toUpperCase()}${m.verb.slice(1)}…` : 'Run now'}</button></div>`
}
// Skills page: what Claude Code itself brings to every Claude bee, apart from the hive's own skills
function setupHtml() {
  if (!CS) { loadSetup(); return '<div class="setup-sec"><h2 class="round">From Claude Code</h2><div class="mute">Looking…</div></div>' }
  if (CS.missing) return ''
  const groups = {}
  for (const s of CS.skills) { const i = s.indexOf(':'), g = i > 0 ? s.slice(0, i) : 'Your own and built-in'; (groups[g] = groups[g] || []).push(i > 0 ? s.slice(i + 1) : s) }
  const usedBy = s => S.agents.filter(a => a.engine === 'claude' && !a.noMcp && !(a.mcpOff || []).includes(s.name)).length, bees = S.agents.filter(a => a.engine === 'claude').length
  return `<div class="setup-sec"><div class="row"><h2 class="round grow">From Claude Code</h2><button class="btn sm ghost" data-act="setup-refresh">${ICON.refresh}Refresh</button></div>
  <div class="mute" style="margin:-4px 0 10px">Every Claude Code bee starts with these, on top of the hive's skills above. Choose a bee's MCP servers in its settings.</div>
  <div class="setup-mod"><div class="hd">MCP servers <span class="faint">${CS.servers.length}</span></div>${CS.servers.length ? `<div class="setup-rows">${CS.servers.map(s => `<div class="r"><span class="nm ell">${esc(s.label)}</span><span class="faint ell">${esc(s.source)}</span><span class="faint">${s.tools ? s.tools + ' tools' : MCP_ST[s.status] || '—'}</span><span class="faint">${bees ? `${usedBy(s)} of ${bees} bee${bees === 1 ? '' : 's'}` : ''}</span></div>`).join('')}</div>` : '<div class="faint">None</div>'}</div>
  <div class="setup-mod"><div class="hd">Skills <span class="faint">${CS.skills.length}${bees ? ` · used by ${S.agents.filter(a => a.engine === 'claude' && !a.noSkills).length} of ${bees} bee${bees === 1 ? '' : 's'}; switch them off per bee in its settings` : ''}</span></div>${Object.entries(groups).map(([g, list]) => `<div class="grp"><span class="g">${esc(g)}</span>${list.map(n => `<span class="chip">${esc(n)}</span>`).join('')}</div>`).join('') || '<div class="faint">None</div>'}</div></div>`
}
// Shown at the top right of an opened card, and it stays in view while the card scrolls by
const foldBtn = (act, attr) => `<button class="btn sm fold" data-act="${act}" ${attr} title="Collapse">Collapse<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg></button>`
// One memory: a bee's, the shared one, or a project's notes
function memCard(key, head, md, hint) {
  const editing = memEdit === key, open = memOpen.has(key), lay = G.layers && G.layers[key]
  if (lay && !editing && (lay.on.length || lay.kept.length || lay.replaced.length)) return layCard(key, head, lay, open)
  return `<div class="mem${open && md && !editing ? ' open' : ''}"><div class="top">${head}${open && md && !editing ? `<span class="grow"></span>${foldBtn('mem-open', `data-k="${key}"`)}` : ''}</div>
      ${editing ? `<textarea id="mem-text" spellcheck="false">${esc(md)}</textarea><div class="acts"><button class="btn sm primary" data-act="mem-save" data-k="${key}">Save</button><button class="btn sm" data-act="mem-cancel">Cancel</button></div>`
    : `${md ? `<div class="body md${open ? '' : ' clip'}">${renderMd(md)}</div>` : `<div class="faint">${hint || 'Empty'}</div>`}
      <div class="acts">${md ? `<button class="btn sm ghost" data-act="mem-open" data-k="${key}">${open ? 'Collapse' : 'Expand'}</button>` : ''}<button class="btn sm ghost" data-act="mem-edit" data-k="${key}">${md ? 'Edit' : 'Write'}</button>${G.versions && G.versions[key] ? `<button class="btn sm ghost" data-act="mem-history" data-k="${key}" title="Earlier versions of this memory">History<span class="faint" style="margin-left:5px">${G.versions[key]}</span></button>` : ''}</div>`}</div>`
}
function renderGarden() {
  if (!G) return
  if (memEdit && ['bee', 'project'].includes(view) && $('#mem-text')) return
  if (view === 'bee') { $('#bee-body')._h = ''; const s = $('#bee-body').scrollTop; if (memEdit) $('#bee-body').innerHTML = ''; renderBee(); $('#bee-body').scrollTop = s }
  if (view === 'project') { const el = $('#v-project'); el._h = ''; if (memEdit) el.innerHTML = ''; renderProject() }
  if (view === 'skills') {
    const card = s => {
      const editing = false, open = skillOpen.has(s.name)                  // editing happens in a window of its own (openSkillEditor)
      return `<div class="skill${editing || open ? ' wide' : ''}${open ? ' open' : ''}"><div class="top">${ICON.sprout}<span class="nm ell grow">${esc(s.name)}</span><span class="faint" style="font-size:11.5px">${dayKey(new Date(s.mtime)).slice(5)}</span><button class="who${s.scope ? ' some' : ''}" data-act="skill-edit" data-n="${esc(s.name)}" title="Who gets this skill">${esc(scopeText(s))}</button>${open ? foldBtn('skill-open', `data-n="${esc(s.name)}"`) : ''}</div>
      ${editing ? `<textarea id="skill-text" spellcheck="false">${esc(s.raw)}</textarea><div class="acts"><button class="btn sm primary" data-act="skill-save" data-n="${esc(s.name)}">Save</button><button class="btn sm" data-act="skill-cancel">Cancel</button></div>`
    : `<div class="desc">${esc(s.description) || '<span class="faint">No description</span>'}</div>${open ? `<div class="body md">${renderMd(s.body)}</div>` : ''}
      <div class="acts"><button class="btn sm ghost" data-act="skill-open" data-n="${esc(s.name)}">${open ? 'Hide' : 'View'}</button><button class="btn sm ghost" data-act="skill-edit" data-n="${esc(s.name)}">Edit</button>
      <label class="check" ${s.scope ? 'hidden ' : ''}style="font-size:12.5px;align-items:center" title="Symlinks it at ~/.claude/skills/hive-${esc(s.name)}"><input type="checkbox" data-link="${esc(s.name)}" ${s.linked ? 'checked' : ''} style="margin:0">Install in Claude Code</label><span class="sp"></span>
      <button class="btn sm icon ghost danger" data-act="skill-del" data-n="${esc(s.name)}" title="Delete">${ICON.trash}</button></div>`}</div>`
    }
    const fresh = false ? `<div class="skill wide"><div class="top">${ICON.sprout}<input type="text" id="skill-name" class="grow mono" placeholder="skill-name" spellcheck="false"></div>
      <textarea id="skill-text" spellcheck="false">---\nname: \ndescription: One line on when to use it\n---\n\n## Steps\n\n1. </textarea><div class="acts"><button class="btn sm primary" data-act="skill-save" data-n="+">Save</button><button class="btn sm" data-act="skill-cancel">Cancel</button></div></div>` : ''
    $('#v-skills').innerHTML = `<div class="page-head"><div class="grow"><h1 class="round">Skills</h1></div>
      <button class="btn" data-act="open-garden" data-k="skills">${ICON.folder}Folder</button><button class="btn primary" data-act="skill-new">${ICON.plus}New</button></div>
      ${nightHtml('gardener')}<div class="sgrid">${fresh}${[...G.skills].sort((x, y) => !!x.scope - !!y.scope).map(card).join('')}</div>${G.skills.length || fresh ? '' : '<div class="guide">No skills yet</div>'}${setupHtml()}`
  }
  if (view === 'memory') {
    const card = memCard
    $('#v-memory').innerHTML = `<div class="page-head"><div class="grow"><h1 class="round">Memory</h1></div>
      <label class="check" style="align-items:center"><input type="checkbox" id="mem-inject" ${G.memoryInject ? 'checked' : ''}>Give new sessions memory and skills</label>
      <button class="btn" data-act="open-garden" data-k="memory">${ICON.folder}Folder</button></div>
      ${nightHtml('dreamer')}${memSearchHtml()}<div class="sgrid" id="mem-grid"${memQ.trim() ? ' hidden' : ''}>${card('hive', `<span class="mem-hive">${ICON.hive || ''}</span><b class="round">Shared memory</b><span class="faint ell" style="font-size:12px">drawn from every bee, given to every bee</span>`, G.hive)}
      ${S.agents.map(a => card(a.id, `<span class="dot" style="background:${esc(a.color)}"></span><b class="round">${esc(a.name)}</b>`, G.agents[a.id] || '')).join('')}</div>`
  }
}

// ───────── Memory: the observations under a page, and the facts under those ─────────
const mmdd = d => String(d || '').slice(5)
const memRow = (key, o, cls = '') => `<div class="mx-row${memEv === key + ':' + o.id ? ' on' : ''} ${cls}" data-act="mem-ev" data-k="${key}" data-o="${o.id}"><span class="t">${esc(o.text)}${o.state === 'user' ? '<span class="mx-tag">yours</span>' : ''}</span><span class="n${o.n > 1 ? '' : ' one'}" title="Supported by ${o.n} fact${o.n === 1 ? '' : 's'}">×${o.n}</span><span class="d">${o.state === 'replaced' ? (o.until ? 'until ' + mmdd(o.until) : '') : o.last && o.last !== o.first ? 'confirmed ' + mmdd(o.last) : mmdd(o.first)}</span></div>`
const memFact = f => { const a = byId(f.bee); return `<div class="e"><span class="w"><span class="dot" style="background:${esc(a ? a.color : '#C9C4BA')}"></span>${esc(f.name || (a && a.name) || 'the user')} · ${mmdd(f.t)}</span><span class="q">${f.quote ? '“' + esc(f.quote) + '”' : esc(f.text)}</span>${a && f.quote ? `<a data-act="mem-fact" data-b="${esc(f.bee)}" data-q="${esc(f.quote.slice(0, 60))}">Open chat →</a>` : ''}</div>` }
function memEvHtml(key, o) {
  if (memEv !== key + ':' + o.id) return ''
  if (o.state === 'replaced') return `<div class="mx-ev old"><div class="by">${o.by ? `Replaced${o.until ? ' on ' + mmdd(o.until) : ''} by “${esc(o.by)}”${o.because ? `, after ${esc(o.because.name || 'a bee')} said: “${esc(o.because.quote)}”` : ''}` : esc(o.why || 'Replaced') + (o.until ? ' on ' + mmdd(o.until) : '')}</div>${o.facts.map(memFact).join('')}</div>`
  const head = o.facts.length ? `Why the hive believes this · ${o.n} fact${o.n === 1 ? '' : 's'}` : o.state === 'user' ? 'You wrote this. Dreamer does not change or remove it' : 'From before the hive kept its sources'
  return `<div class="mx-ev"><div class="h">${head}</div>${o.facts.map(memFact).join('')}${o.more ? `<div class="by">and ${o.more} earlier</div>` : ''}
    <div class="by">First learned ${esc(o.first)}${o.last && o.last !== o.first ? ' · last confirmed ' + esc(o.last) : ''} · <a data-act="mem-wrong" data-k="${key}" data-o="${o.id}">This is wrong</a></div></div>`
}
function layCard(key, head, lay, open) {
  const rows = (list, cls) => list.map(o => memRow(key, o, cls) + memEvHtml(key, o)).join('')
  const all = memAll.has(key), kept = all ? lay.kept : lay.kept.slice(0, 5)
  const body = open
    ? `<div class="mx-sec">On the page · given to every new session</div>${rows(lay.on) || '<div class="faint" style="padding:6px 8px">Nothing yet</div>'}
      ${lay.kept.length ? `<div class="mx-sec">Kept, not on the page</div>${rows(kept)}${lay.kept.length > kept.length ? `<div class="mx-row more" data-act="mem-all" data-k="${key}"><span class="t faint">${lay.kept.length - kept.length} more</span></div>` : ''}` : ''}
      ${lay.replaced.length ? `<div class="mx-sec">Replaced</div>${rows(lay.replaced, 'old')}` : ''}`
    : rows(lay.on.slice(0, 5)) + (lay.on.length > 5 ? `<div class="mx-row more" data-act="mem-open" data-k="${key}"><span class="t faint">${lay.on.length - 5} more</span></div>` : '')
  return `<div class="mem lay${open ? ' open' : ''}"><div class="top">${head}<span class="faint" style="font-size:12px;white-space:nowrap">· ${lay.on.length} on the page${lay.kept.length ? ` · ${lay.kept.length} kept` : ''}</span>${open ? `<span class="grow"></span>${foldBtn('mem-open', `data-k="${key}"`)}` : ''}</div>
    <div class="mx-list">${body}</div>
    <div class="acts"><button class="btn sm ghost" data-act="mem-open" data-k="${key}">${open ? 'Collapse' : 'Expand'}</button><button class="btn sm ghost" data-act="mem-edit" data-k="${key}">Edit</button>${G.versions && G.versions[key] ? `<button class="btn sm ghost" data-act="mem-history" data-k="${key}" title="Earlier versions of this page">History<span class="faint" style="margin-left:5px">${G.versions[key]}</span></button>` : ''}</div></div>`
}
// Search goes through everything that was learned, also what is not on a page: every word has to be there
function memSearchHtml() {
  const L = Object.entries(G.layers || {}).filter(([, l]) => l)
  if (!L.length) return ''
  const facts = L.reduce((n, [, l]) => n + l.facts, 0), obs = L.reduce((n, [, l]) => n + l.obs, 0)
  return `<div class="mx-search"><input type="text" id="mem-q" value="${esc(memQ)}" placeholder="Search everything the bees have learned, not only what is on the pages" spellcheck="false"><span class="faint">${facts} fact${facts === 1 ? '' : 's'} · ${obs} observation${obs === 1 ? '' : 's'}</span></div><div id="mem-found">${memFoundHtml()}</div>`
}
function memFoundHtml() {
  const ws = memQ.toLowerCase().split(/\s+/).filter(Boolean)
  if (!ws.length) return ''
  const hit = s => { s = String(s || '').toLowerCase(); return ws.every(w => s.includes(w)) }
  const out = []
  for (const [key, l] of Object.entries(G.layers || {})) {
    if (!l) continue
    const a = byId(key), title = key === 'hive' ? 'Shared memory' : a ? a.name : ''
    if (!title) continue
    const obs = [...l.on, ...l.kept, ...l.replaced].filter(o => hit(o.text + ' ' + o.facts.map(f => f.text + ' ' + f.quote).join(' ')))
    const inObs = new Set(obs.flatMap(o => o.facts.map(f => f.t + f.text))), loose = l.loose.filter(f => !inObs.has(f.t + f.text) && hit(f.text + ' ' + f.quote + ' ' + f.words)).slice(-12).reverse()
    if (!obs.length && !loose.length) continue
    out.push(`<div class="mem lay open"><div class="top" style="position:static">${key === 'hive' ? `<span class="mem-hive">${ICON.hive || ''}</span>` : `<span class="dot" style="background:${esc(a.color)}"></span>`}<b class="round">${esc(title)}</b><span class="faint" style="font-size:12px">· ${obs.length + loose.length} found</span></div>
      <div class="mx-list">${obs.slice(0, 30).map(o => memRow(key, o, o.state === 'replaced' ? 'old' : o.state === 'kept' ? 'kept' : '') + memEvHtml(key, o)).join('')}${loose.length ? `<div class="mx-ev" style="margin-top:6px"><div class="h">Facts</div>${loose.map(memFact).join('')}</div>` : ''}</div></div>`)
  }
  return out.length ? `<div class="sgrid one">${out.join('')}</div>` : '<div class="guide">Nothing found</div>'
}

// A skill is written and edited in a window of its own
let skillFor = null                       // who a new skill is for, when it was started from a bee's or a project's page
function openSkillEditor() {
  const isNew = skillEdit === '+', s = isNew ? null : G.skills.find(x => x.name === skillEdit)
  if (!isNew && !s) { skillEdit = null; return }
  $('#editor').innerHTML = `
  <div class="dlg-head"><span class="ed-ic">${ICON.sprout}</span><div class="grow"><h2 class="round">${isNew ? 'New skill' : 'Edit skill'}</h2>${isNew ? '' : `<div class="mono faint" style="font-size:12.5px">${esc(s.name)}</div>`}</div><button type="button" class="btn icon ghost" data-act="skill-cancel">${ICON.x}</button></div>
  <div class="dlg-body">${isNew ? `<div class="field"><div class="lab">Name <span class="opt">lowercase letters, digits and hyphens</span></div><input type="text" id="skill-name" class="mono" style="width:100%" placeholder="skill-name" spellcheck="false"></div>` : ''}
    ${scopeForm(isNew ? skillFor : s.scope)}
    <textarea id="skill-text" spellcheck="false">${esc(isNew ? '---\nname: \ndescription: One line on when to use it\n---\n\n## Steps\n\n1. ' : s.raw)}</textarea></div>
  <div class="dlg-foot"><span class="hint grow">⌘↩ to save</span><button type="button" class="btn" data-act="skill-cancel">Cancel</button><button type="button" class="btn primary" data-act="skill-save" data-n="${esc(isNew ? '+' : s.name)}">Save</button></div>`
  if (!$('#editor').open) $('#editor').showModal()
  ;(isNew ? $('#skill-name') : $('#skill-text')).focus()
}
// Earlier versions of one memory: pick one on the left, read it on the right, bring it back if Dreamer or an edit dropped something
let MH = null
async function openMemHistory(key) {
  const list = await hive.call('memoryHistory', key)
  if (!Array.isArray(list) || !list.length) return toast('No earlier versions', 'err')
  MH = { key, list, i: 0 }
  renderMemHistory()
  if (!$('#editor').open) $('#editor').showModal()
}
function renderMemHistory() {
  const a = byId(MH.key), v = MH.list[MH.i], when = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  $('#editor').innerHTML = `
  <div class="dlg-head"><span class="ed-ic" style="color:var(--team-ink)">${ICON.brain}</span><div class="grow"><h2 class="round">Memory history</h2><div class="faint" style="font-size:12.5px">${MH.key === 'hive' ? 'Shared memory' : esc(a ? a.name : (projById(MH.key) || {}).name || MH.key)} · the last ${MH.list.length} version${MH.list.length === 1 ? '' : 's'} before the current one</div></div><button type="button" class="btn icon ghost" data-act="mem-hist-close">${ICON.x}</button></div>
  <div class="dlg-body"><div class="mh"><div class="mh-list">${MH.list.map((x, i) => `<button type="button" class="${i === MH.i ? 'on' : ''}" data-act="mem-hist-pick" data-i="${i}"><b>${when(x.t)}</b><span>${x.text.split('\n').length} lines</span></button>`).join('')}</div>
    <div class="mh-body md">${renderMd(v.text)}</div></div></div>
  <div class="dlg-foot"><span class="hint grow">Restoring keeps today's version here, so it can be undone</span><button type="button" class="btn" data-act="mem-hist-close">Close</button><button type="button" class="btn primary" data-act="mem-hist-restore">Restore this version</button></div>`
}
$('#editor').addEventListener('close', () => { skillEdit = null; MH = null; if (['skills', 'bee', 'project'].includes(view)) loadGarden() })
$('#editor').addEventListener('keydown', e => { if (e.metaKey && e.key === 'Enter') { e.preventDefault(); $('#editor [data-act="skill-save"]')?.click() } })

// The report's bee headings read "Name · project · what it does": the name stays bold, the rest steps back; a known bee gets its colour dot
function reportHtml(md) {
  return renderMd(md).replace(/<h3>([^<]*?) · ([^<]*)<\/h3>/g, (m, name, rest) => {
    const bee = S.agents.find(a => a.name === name.trim()), parts = rest.split(' · ')
    return `<h3 class="rp-bee">${bee ? `<span class="dot" style="background:${esc(bee.color)}"></span>` : ''}${name}<span class="proj">${parts[0]}</span>${parts.length > 1 ? `<span class="job">${parts.slice(1).join(' · ')}</span>` : ''}</h3>`
  })
}
// ───────── Files page ─────────
// What the bees produced: files they wrote or named, and links they gave. Newest first, by bee and by kind
const OUT = { items: null, shown: [], type: 'main', bee: '', q: '' }
const OUT_TYPES = [['main', 'Documents & links', x => x.type !== 'code'], ['doc', 'Documents', x => x.type === 'doc'], ['image', 'Images', x => x.type === 'image' || x.type === 'media'], ['link', 'Links', x => x.kind === 'link'], ['code', 'Code', x => x.type === 'code'], ['all', 'All', () => true]]
async function loadOutputs() {
  const r = await hive.call('outputs')
  OUT.items = Array.isArray(r) ? r : []
  if (view === 'files') renderOutputs()
  if (view === 'bee' && beeTab !== 'files') renderBee()
  if (view === 'project') renderProject()
}
const loadOutputsSoon = debounce(() => { if (['files', 'bee', 'project'].includes(view)) loadOutputs() }, 2500)
const dayLabel = t => { const k = dayKey(new Date(t)), d = new Date(); if (k === dayKey(d)) return 'Today'; d.setDate(d.getDate() - 1); return k === dayKey(d) ? 'Yesterday' : new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) }
const outSize = n => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB')
function renderOutputs() {
  const el = $('#v-files'), all = OUT.items
  if (!el.querySelector('#out-q')) {
    el.innerHTML = `<div class="page-head"><div class="grow"><h1 class="round">Files</h1><div class="mute" id="out-sub"></div></div>
      <div class="search">${ICON.search}<input type="search" id="out-q" placeholder="File name, link, bee or project" spellcheck="false"></div><button class="btn" data-act="out-refresh">${ICON.refresh}Refresh</button></div>
      <div class="chips" id="out-types"></div><div class="chips sub" id="out-bees"></div><div id="out-list"></div>`
    $('#out-q').addEventListener('input', e => { OUT.q = e.target.value.trim().toLowerCase(); renderOutputs() })
  }
  if (!all) return setHtml($('#out-list'), '<div class="guide">Looking through the bees\' work…</div>')
  const beeOfItem = x => byId(x.bee), q = OUT.q
  const text = x => { const b = beeOfItem(x) || {}; return [x.name, x.dir, x.url, x.label, x.site, b.name, b.task].join(' ').toLowerCase() }
  const inQ = all.filter(x => !q || text(x).includes(q)), inBee = inQ.filter(x => !OUT.bee || x.bee === OUT.bee)
  const pick = OUT_TYPES.find(t => t[0] === OUT.type) || OUT_TYPES[0]
  OUT.shown = inBee.filter(x => (x.kind === 'link' ? ['main', 'link', 'all'].includes(pick[0]) : pick[2](x)))
  $('#out-sub').textContent = all.length ? `${all.filter(x => x.kind === 'file').length} files and ${all.filter(x => x.kind === 'link').length} links from ${new Set(all.map(x => x.bee)).size} bee${new Set(all.map(x => x.bee)).size === 1 ? '' : 's'}` : ''
  setHtml($('#out-types'), OUT_TYPES.map(([k, l, f]) => `<button class="chip${OUT.type === k ? ' on' : ''}" data-act="out-type" data-k="${k}">${l}<span class="n">${inBee.filter(x => (x.kind === 'link' ? ['main', 'link', 'all'].includes(k) : f(x))).length}</span></button>`).join(''))
  const counts = new Map()
  for (const x of inQ) counts.set(x.bee, (counts.get(x.bee) || 0) + 1)
  setHtml($('#out-bees'), [...counts].map(([id, n]) => [byId(id), n]).filter(([a]) => a).sort((x, y) => y[1] - x[1]).map(([a, n]) => `<button class="chip${OUT.bee === a.id ? ' on' : ''}" data-act="out-bee" data-id="${a.id}" title="${esc(a.task)}"><span class="dot" style="background:${esc(a.color)}"></span>${esc(a.name)}<span class="n">${n}</span></button>`).join(''))
  if (!OUT.shown.length) return setHtml($('#out-list'), `<div class="guide">${all.length ? 'Nothing matches' : 'Nothing yet. Files a bee writes or names in a reply, and links it gives, show up here.'}</div>`)
  let day = '', html = ''
  OUT.shown.slice(0, 400).forEach((x, i) => {
    const d = dayLabel(x.t), b = beeOfItem(x) || { name: 'Gone', color: '#ccc', task: '' }
    if (d !== day) { day = d; html += `<div class="out-day">${d}</div>` }
    const icon = x.kind === 'link' ? ICON.link : x.type === 'doc' ? ICON.doc : x.type === 'code' ? ICON.codefile : ICON.image
    const ext = x.kind === 'link' ? x.site : (x.name.includes('.') ? x.name.split('.').pop().toUpperCase() : 'FILE')
    html += `<div class="out-row k-${x.kind === 'link' ? 'link' : x.type}"><button class="main" data-act="out-open" data-i="${i}" title="${esc(x.kind === 'link' ? x.url : x.abs)}">
      <span class="ico">${icon}</span><span class="tx"><span class="nm ell">${esc(x.kind === 'link' ? x.label || x.url.replace(/^https?:\/\//, '') : x.name)}</span><span class="sub ell">${esc(x.kind === 'link' ? x.url : x.dir)}</span></span></button>
      <span class="tag">${esc(ext)}</span>
      <button class="who" data-act="out-bee-open" data-i="${i}" title="${x.kind === 'link' ? `Open ${esc(b.name)}'s chat where this link came up` : `Open in ${esc(b.name)}'s window`}"><span class="dot" style="background:${esc(b.color)}"></span><b>${esc(b.name)}</b><span class="ell">${esc(b.task)}</span></button>
      <span class="when">${hm(x.t)}${x.kind === 'file' ? `<span class="sz"> · ${outSize(x.size)}</span>` : ''}</span>
      <span class="acts">${x.kind === 'file' ? `<button class="btn sm icon ghost" data-act="out-reveal" data-i="${i}" title="Show in Finder">${ICON.finder}</button>` : ''}<button class="btn sm icon ghost" data-act="out-copy" data-i="${i}" title="${x.kind === 'link' ? 'Copy link' : 'Copy path'}">${ICON.link}</button></span></div>`
  })
  setHtml($('#out-list'), html + (OUT.shown.length > 400 ? `<div class="guide">Showing the newest 400 of ${OUT.shown.length}. Search or pick a bee to narrow it down.</div>` : ''))
}

// ───────── Search everywhere ─────────
// Beyond bee names: skills, memory, conversations and groups that mention the text. Used by the Hive search box and by ⌘K
let FOUND = { q: '', items: [], busy: false }, foundSeq = 0, foundTimer = null
const markSnip = h => (h ? `${esc(h.text.slice(0, h.at))}<b>${esc(h.text.slice(h.at, h.at + h.len))}</b>${esc(h.text.slice(h.at + h.len))}` : '')
const dotOf = c => `<span class="dot" style="background:${esc(c || '#ccc')}"></span>`
function foundItems(r) {
  const reveal = (v, sel) => { show(v); setTimeout(() => { const el = document.querySelector(sel); if (el) { const c = el.closest('.skill, .mem'); c.scrollIntoView({ block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1600) } }, 350) }
  return [
    ...r.skills.map(s => ({ group: 'Skills', icon: ICON.sprout, label: s.name, snip: s.hit ? markSnip(s.hit) : esc(s.description), run: () => { skillOpen.add(s.name); reveal('skills', `[data-act="skill-open"][data-n="${CSS.escape(s.name)}"]`) } })),
    ...r.memory.map(m => ({ group: 'Memory', icon: m.key === 'hive' ? ICON.hive : dotOf(m.color), label: m.title, snip: markSnip(m.hit), run: () => { if (PROJECT_KEY.test(m.key)) return openProject(m.key); memOpen.add(m.key); reveal('memory', `[data-act="mem-edit"][data-k="${CSS.escape(m.key)}"]`) } })),
    ...r.chats.map(c => ({ group: 'Conversations', icon: dotOf(c.color), label: c.name, who: c.role === 'user' ? 'You' : c.name, t: c.t, snip: markSnip(c.hit), run: () => openBee(c.id, { find: r.q }) })),
    ...r.rooms.map(g => ({ group: 'Groups', icon: ICON.chat, label: g.name, who: g.who, t: g.t, snip: markSnip(g.hit), run: () => openRoom(g.id, true) })),
  ]
}
function searchMore(q, done) {
  clearTimeout(foundTimer)
  q = String(q || '').trim()
  const seq = ++foundSeq
  if (q.length < 2) { FOUND = { q, items: [], busy: false }; return done() }
  FOUND = { q, items: FOUND.q === q ? FOUND.items : [], busy: true }; done()
  foundTimer = setTimeout(async () => {
    const r = await hive.call('searchAll', q)
    if (seq !== foundSeq) return
    FOUND = { q, items: r && !r.error ? foundItems(r) : [], busy: false }
    done()
  }, 220)
}
const foundRow = (x, i, act) => `<button class="found-row" data-act="${act}" data-i="${i}">${x.icon}<span class="lb">${esc(x.label)}</span><span class="sn ell">${x.who && x.who !== x.label ? `<i>${esc(x.who)}:</i> ` : ''}${x.snip}</span>${x.t ? `<span class="ago">${ago(x.t)}</span>` : ''}</button>`
function renderFound() {
  const el = $('#found')
  if (!el) return
  if (!query || FOUND.q.toLowerCase() !== query || (!FOUND.items.length && FOUND.busy)) return setHtml(el, '')
  const none = !FOUND.items.length && !S.agents.some(matches)
  let html = '', group = ''
  FOUND.items.forEach((x, i) => { if (x.group !== group) { group = x.group; html += `<div class="found-h">${group}</div>` } html += foundRow(x, i, 'found') })
  setHtml(el, none ? `<div class="guide">Nothing matches “${esc(FOUND.q)}” in bees, skills, memory or conversations</div>` : html)
}

// ───────── ⌘K ─────────
let palItems = [], palSel = 0
function palAll() {
  return [
    { label: 'New bee', icon: ICON.plus, kbd: '⌘N', run: () => openNew() }, { label: 'Bee templates', icon: ICON.layers, run: () => openNew({ templates: true }) },
    ...(byId(beeId) ? [{ label: `New chat with ${byId(beeId).name}`, icon: ICON.chat, kbd: '⌘T', run: () => newChat(beeId) }] : []),
    ...VIEWS.map(([id, label, icon]) => ({ label, icon: ICON[icon], run: () => show(id) })),
    { label: 'New automation', icon: ICON.calendar, run: () => openAuto() },
    { label: 'Chat with Queen', icon: ICON.crown, kbd: '⌘J', run: () => openQueenRoom() },
    { label: 'New group', icon: ICON.plus, run: () => openGroup() }, { label: 'Add a project folder', icon: ICON.plus, run: () => ACT['project-new']() },
    ...(S.projects || []).map(p => ({ label: `Project: ${p.name}`, icon: ICON.folder, st: tilde(p.path, S.home), run: () => openProject(p.id) })),
    ...R.rooms.map(r => ({ label: `Group: ${r.name}`, icon: ICON.chat, st: r.queen ? 'Queen leads' : 'No Queen', run: () => openRoom(r.id, true) })),
    { label: 'Generate daily report', icon: ICON.crown, run: () => { dashDate = dayKey(); show('dash'); ACT['queen-report']() } },
    { label: 'Run Gardener now', icon: ICON.sprout, run: () => { show('skills'); call('nightNow', 'gardener') } },
    { label: 'Run Dreamer now', icon: ICON.moon, run: () => { show('memory'); call('nightNow', 'dreamer') } },
    ...S.agents.map((a, i) => ({ label: a.name, icon: `<span class="dot" style="background:${esc(a.color)}"></span>`, st: STATUS[statusOf(a)], kbd: i < 9 ? '⌘' + (i + 1) : '', run: () => openLast(a.id) })),
    ...S.chats.filter(c => c.kind === 'chat').sort((x, y) => chatAt(y) - chatAt(x)).slice(0, 60).map(c => ({ label: chatName(c), icon: `<span class="dot" style="background:${esc(c.color)}"></span>`, st: c.name, run: () => openBee(c.id) })),
    ...S.spaces.filter(x => spaceChats(x)[0]).map(x => ({ label: `Workspace: ${x.name}`, icon: ICON.branch, st: x.branch, run: () => openBee(spaceChats(x)[0].id) })),
  ]
}
function renderPal() {
  const q = $('#pal-input').value.trim().toLowerCase()
  const more = q && FOUND.q.toLowerCase() === q ? FOUND.items : []
  palItems = [...palAll().filter(x => !q || (x.label + ' ' + (x.st || '')).toLowerCase().includes(q)), ...more]
  palSel = Math.min(palSel, Math.max(0, palItems.length - 1))
  let group = ''
  $('#pal-list').innerHTML = palItems.length ? palItems.map((x, i) => {
    const head = x.group && x.group !== group ? `<div class="found-h">${x.group}</div>` : ''
    group = x.group || ''
    return head + `<button class="item${i === palSel ? ' on' : ''}" data-act="pal" data-i="${i}">${x.icon}<span class="lb">${esc(x.label)}</span>${x.snip ? `<span class="st sn ell">${x.who && x.who !== x.label ? `<i>${esc(x.who)}:</i> ` : ''}${x.snip}</span>` : x.st ? `<span class="st ell">${esc(x.st)}</span>` : ''}${x.kbd ? `<kbd>${x.kbd}</kbd>` : ''}</button>`
  }).join('') : `<div class="none">${q && FOUND.busy ? 'Searching…' : 'No results'}</div>`
  const on = $('#pal-list .item.on')
  if (on) on.scrollIntoView({ block: 'nearest' })
}
function togglePal(open = $('#palette').hidden) {
  $('#palette').hidden = !open
  if (open) { $('#pal-input').value = ''; palSel = 0; renderPal(); $('#pal-input').focus() }
}
const palRun = i => { const x = palItems[i]; togglePal(false); if (x) x.run() }
const foundRun = i => { const x = FOUND.items[i]; if (x) x.run() }

// ───────── Click actions ─────────
const act = (id, name, text, opts) => call('action', id, name, text, opts)
const ACT = {
  ...BEE_ACT, ...PAGE_ACT, ...NEW_ACT, ...SIDE_ACT,
  'ui-scale': el => call('uiScale', +el.dataset.d),
  palette: () => togglePal(true),
  'room-main': el => openRoom(el.dataset.id, true),
  'room-wide': () => { R.wide = !R.wide; layRoom() },
  'copy-install': async () => { try { await navigator.clipboard.writeText(eng('claude').install); toast('Copied') } catch { toast('Could not copy', 'err') } },
  recheck: async () => { const list = await call('recheck'); if (!list) return; S.engines = list; const got = list.find(x => x.installed && !x.custom); toast(got ? `${got.label} found` : 'Still not found. Open a new Terminal window and check that the command runs there', got ? '' : 'err'); if (got && F && F.mode === 'create') { F.engine = got.id; drawNew() } },
  view: el => show(el.dataset.view),
  filter: el => { filter = el.dataset.f; renderHive() },
  sub: el => { sub = el.dataset.k; renderHive() },
  hatch: () => openHatch(),
  // a new bee, or one that is already here (a squad comes along with its lead)
  relay: (el, e) => {
    const u = byId(el.dataset.id), team = u ? Team.teamOf(S.agents, u.id) : []
    const free = !u || team.some(m => m.isolate) ? [] : S.agents.map(b => ({ b, sq: Team.teamOf(S.agents, b.id) })).filter(({ b, sq }) => !Team.upIds(b).length && !team.includes(b) && team.length + sq.length <= S.teamMax && !sq.some(m => m.isolate || m.status === 'setup'))
    if (!e || !free.length) return openHatch({ after: el.dataset.id })
    showCtx(e, [
      { label: `New bee after ${u.name}…`, icon: ICON.plus, run: () => openHatch({ after: u.id }) },
      '-',
      { head: `Or one that is here picks up after ${u.name}` },
      ...free.map(({ b, sq }) => ({ label: sq.length > 1 ? `${b.name}, with ${sq.filter(m => m !== b).map(m => m.name).join(' and ')}` : b.name, icon: `<span class="ic"><span class="dot" style="background:${esc(b.color)}"></span></span>`,
        run: async () => { const same = b.workspace === u.workspace; if (await call('joinRelay', b.id, u.id)) toast(same ? `${b.name} now follows ${u.name}` : `${b.name} now follows ${u.name} and works in ${u.task}`) } })),
    ])
  },
  edit: el => openHatch({ edit: el.dataset.id }),
  'hatch-close': () => { $('#hatch').close(); F = null },
  chat: el => { beeFrom = el.closest('#side-projects') ? 'project' : ''; chatSeen[el.dataset.id] = Date.now(); saveChats(); renderChats(); openBee(el.dataset.id, { tab: el.dataset.tab || '' }) },
  run: el => act(el.dataset.id, 'run'),
  pause: el => act(el.dataset.id, 'pause'),
  continue: el => act(el.dataset.id, 'continue'),
  stop: el => { const a = byId(el.dataset.id); if (a && confirm(`Stop ${a.name}?`)) act(a.id, 'stop') },
  delete: el => {
    const a = byId(el.dataset.id)
    if (!a) return
    const extra = a.isolate && a.worktree ? `\nIts worktree is removed; the branch is kept.${a.changes && a.changes.files ? '\n\nIt has changes that were never committed. They are LOST.' : ' Changes that were never committed are lost.'}` : Team.inTeam(S.agents, a.id) ? '\nIts relay team is relinked or disbanded.' : ''
    if (confirm(`Delete ${a.name}? Its chat history is deleted; the folder is untouched.${extra}`)) act(a.id, 'delete')
  },
  'team-stop': el => {
    const team = Team.teamOf(S.agents, el.dataset.id)
    if (!confirm('Stop this team?')) return
    for (const m of team) act(m.id, ['running', 'paused'].includes(m.status) ? 'stop' : 'unqueue')
  },
  'view-report': () => { dashDate = dayKey(); show('dash') },
  'queen-report': () => { queenBusy = true; renderDash(); call('queenReport', dashDate) },
  // Form
  'f-color': el => { F.color = el.dataset.c; updColor(); updHead() },
  'f-engine': el => { if (el.dataset.e === F.engine) return; F.engine = el.dataset.e; F.model = ''; F.template = ''; updEngine() },   // another engine: its models are different ones
  'f-mode': el => { F.sched.mode = el.dataset.k; F.sched.asDaily = false; updSched() },
  'f-day': el => { const d = +el.dataset.d, s = new Set(F.sched.days || []); s.has(d) ? s.delete(d) : s.add(d); F.sched.days = [...s].sort(); updSched() },
  'f-weekdays': () => { F.sched.days = [1, 2, 3, 4, 5]; updSched() },
  'f-weekends': () => { F.sched.days = [0, 6]; updSched() },
  'f-ev-type': el => { F.sched.event.type = el.dataset.k; updSched() },
  'f-ev-remote': el => { F.sched.event.remote = el.dataset.k === 'remote'; updSched() },
  'f-ev-on': el => { F.sched.event.on = el.dataset.k; updSched() },
  'when-eg': el => { const i = el.closest('.when').querySelector('input[type=text]'); i.value = el.textContent; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus() },
  'f-only': el => { const k = el.dataset.k; Object.assign(F.sched, k ? { mode: 'weekly', days: k === 'weekdays' ? [1, 2, 3, 4, 5] : [0, 6], asDaily: true } : { mode: 'daily', asDaily: false }); updSched() },
  'f-perm': el => { F.permission = el.dataset.k; updBeh() },
  // Garden
  'night-now': el => call('nightNow', el.dataset.k),
  'open-garden': el => call('openGarden', el.dataset.k),
  'skill-new': el => { const d = el.dataset; skillFor = d.beeFor ? { bees: [d.beeFor], projects: [] } : d.projectFor ? { bees: [], projects: [d.projectFor] } : null; skillEdit = '+'; openSkillEditor() },
  'skill-open': el => { const n = el.dataset.n; skillOpen.has(n) ? skillOpen.delete(n) : skillOpen.add(n); renderGarden() },
  'skill-edit': el => { skillEdit = el.dataset.n; openSkillEditor() },
  'skill-cancel': () => $('#editor').close(),
  'skill-save': async el => {
    const name = el.dataset.n === '+' ? $('#skill-name').value.trim() : el.dataset.n
    if (await call('saveSkill', name, $('#skill-text').value, readScope(), el.dataset.n === '+')) { $('#editor').close(); toast('Saved'); loadGarden() }
  },
  'skill-del': async el => { if (confirm(`Delete ${el.dataset.n}?`) && await call('deleteSkill', el.dataset.n)) loadGarden() },
  'mem-ev': el => { const k = el.dataset.k + ':' + el.dataset.o; memEv = memEv === k ? '' : k; if (!memQ.trim()) memOpen.add(el.dataset.k); renderGarden() },
  'mem-all': el => { memAll.add(el.dataset.k); renderGarden() },
  'mem-fact': el => openBee(el.dataset.b, { find: el.dataset.q }),
  'mem-wrong': async el => { if (!confirm('Take this off the page? It is kept under Replaced, and Dreamer will not bring it back.')) return; if (await call('memWrong', el.dataset.k, el.dataset.o)) { memEv = ''; await loadGarden() } },
  'mem-open': el => { const k = el.dataset.k; memOpen.has(k) ? memOpen.delete(k) : memOpen.add(k); renderGarden() },
  'mem-edit': el => { memEdit = el.dataset.k; renderGarden(); $('#mem-text').focus() },
  'mem-cancel': () => { memEdit = null; renderGarden() },
  'mem-history': el => openMemHistory(el.dataset.k),
  'mem-hist-pick': el => { MH.i = +el.dataset.i; renderMemHistory() },
  'mem-hist-close': () => $('#editor').close(),
  'mem-hist-restore': async () => { const key = MH.key; if (await call('restoreMemory', key, MH.list[MH.i].id)) { $('#editor').close(); memOpen.add(key); toast('Restored'); loadGarden() } },
  'mem-save': async el => { if (await call('saveMemory', el.dataset.k, $('#mem-text').value)) { memEdit = null; toast('Saved'); loadGarden() } },
  pal: el => palRun(+el.dataset.i),
  'link-menu': (el, e) => { e.stopPropagation(); linkMenu(e, el.dataset.link, el.dataset.up) },
  more: el => { const r = el.getBoundingClientRect(); beeMenu({ clientX: r.right - 190, clientY: r.bottom + 4, preventDefault() {} }, el.dataset.id) },
  upgrade: () => doUpgrade(),
  'rm-more': el => { const c = el.closest('.rm-card'), open = c.classList.toggle('open'); el.textContent = open ? 'Show less' : 'Show all'; if (!open) c.scrollIntoView({ block: 'nearest' }) },
  'hive-view': el => { hiveView = el.dataset.k; try { localStorage.setItem('hive-view', hiveView) } catch {} $('#grid')._h = ''; renderHive() },
  'comb-pick': el => { combSel = el.dataset.id; renderHive() },
  'out-type': el => { OUT.type = el.dataset.k; renderOutputs() },
  'out-bee': el => { OUT.bee = OUT.bee === el.dataset.id ? '' : el.dataset.id; renderOutputs() },
  'out-refresh': () => loadOutputs(),
  'out-open': el => { const x = OUT.shown[+el.dataset.i]; if (x) x.kind === 'link' ? call('openLink', x.url) : call('openOutput', x.bee, x.abs, 'open') },
  'out-reveal': el => { const x = OUT.shown[+el.dataset.i]; if (x) call('openOutput', x.bee, x.abs, 'reveal') },
  'out-bee-open': el => { const x = OUT.shown[+el.dataset.i]; if (x) x.kind === 'link' ? openBee(x.bee, { find: x.url }) : openBee(x.bee, { tab: 'files', file: x.abs }) },
  'out-copy': async el => { const x = OUT.shown[+el.dataset.i]; if (!x) return; try { await navigator.clipboard.writeText(x.kind === 'link' ? x.url : x.abs); toast('Copied') } catch { toast('Could not copy', 'err') } },
  'squad-rename': el => renameSquad(el),
  found: el => foundRun(+el.dataset.i),
  prefs: () => show('settings'),
  skin: el => pickSkin(el.dataset.id),
  'skin-offer': () => skinOffer(),
  'skin-install': el => skinInstall(el.dataset.id),
  'skin-remove': el => skinRemove(el.dataset.id),
  'prefs-check': () => checkNow(),
  'f-mcp-all': () => setMcpOff([]),
  'f-mcp-none': () => CS && setMcpOff(CS.servers.map(s => s.name)),
  'f-mcp-refresh': () => { CS = null; updBeh() },
  'setup-refresh': () => { CS = null; renderGarden(); loadSetup(true) },
  'room-toggle': () => toggleRoom(),
  'room-open': el => (R.open && R.wide && R.cur === el.dataset.id ? closeRoom() : openRoom(el.dataset.id, true)),
  'queen-room': () => openQueenRoom(),
  'group-new': () => openGroup(),
  'group-edit': () => openGroup(R.cur),
  'group-close': () => { $('#group').close(); GF = null },
  'group-delete': async () => { const id = GF.id; $('#group').close(); GF = null; deleteRoom(id) },
  'room-stop': () => { if (confirm('Stop what this group is working on?')) call('roomStop', R.cur) },
  'room-new': () => { if (confirm('Make Queen forget this conversation and start over?')) call('roomNew', R.cur) },
  'room-ask': el => call('roomDecide', el.dataset.id, !!el.dataset.ok),
  'room-approve': el => call('decide', el.dataset.bee, el.dataset.id, !!el.dataset.ok, !!el.dataset.always),
  'room-at': el => pickAt(+el.dataset.i),
  'room-stickers': () => { $('#room-stickers').hidden = !$('#room-stickers').hidden },
  'room-sticker': el => { $('#room-stickers').hidden = true; call('roomSend', R.cur, `[sticker:${el.dataset.id}]`); $('#room-input').focus() },
}

document.addEventListener('click', e => {
  if (e.target.id === 'palette') return togglePal(false)
  const el = e.target.closest('[data-act]')
  if (!el || el.disabled) return
  const inner = e.target.closest('button, a, input, label')            // buttons inside a table row win
  if (inner && inner !== el && el.contains(inner) && !inner.dataset.act) return
  ACT[el.dataset.act] && ACT[el.dataset.act](el, e)
})
document.addEventListener('input', e => {
  const t = e.target
  if (t.id === 'mem-q') { memQ = t.value; $('#mem-found').innerHTML = memFoundHtml(); $('#mem-grid').hidden = !!memQ.trim(); return }
  if (t.id === 'pal-input') { palSel = 0; renderPal(); return searchMore(t.value, renderPal) }
  if (!F) return
  const k = t.id && INPUT[t.id] ? t.id : t.dataset.input
  if (k && INPUT[k]) INPUT[k](t.value, t)
})
document.addEventListener('change', async e => {
  const t = e.target
  if (F && t.dataset.change && CHANGE[t.dataset.change]) return CHANGE[t.dataset.change](t)
  if (t.dataset.night) { const r = await call('settings', { night: t.dataset.night, time: t.value }); if (r) { S.settings = r; if (G) G.night = r.night; toast('Saved') } }
  if (t.dataset.link) { if (!(await call('linkSkill', t.dataset.link, t.checked))) t.checked = !t.checked; else toast(t.checked ? 'Installed in Claude Code' : 'Removed') }
  if (t.id === 'mem-inject') { const r = await call('settings', { memoryInject: t.checked }); if (r) { S.settings = r; if (G) G.memoryInject = r.memoryInject } }
})
$('#hatch-form').addEventListener('submit', e => { e.preventDefault(); if (F) ({ auto: submitAuto, create: submitNew, edit: submitForm })[F.mode]() })
$('#hatch').addEventListener('close', () => { F = null; $('#hatch').className = '' })
$('#hatch').addEventListener('cancel', e => { if ($('#ctx')) { e.preventDefault(); closeCtx() } })          // Esc closes the menu first
let hatchDown = false
$('#hatch').addEventListener('mousedown', e => { hatchDown = e.target === $('#hatch') })          // a drag that ends outside does not close it
$('#hatch').addEventListener('click', e => { if (e.target === $('#hatch') && hatchDown) $('#hatch').close() })
$('#hatch-form').addEventListener('keydown', e => { if (e.key === 'Enter' && e.metaKey && !e.isComposing) { e.preventDefault(); return $('#f-submit') && $('#hatch-form').requestSubmit() } if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') e.preventDefault() })

document.addEventListener('keydown', e => {
  const pal = !$('#palette').hidden
  if (e.metaKey && e.key.toLowerCase() === 'k') { e.preventDefault(); return togglePal() }
  if (e.metaKey && e.key.toLowerCase() === 'j') { e.preventDefault(); return toggleRoom() }
  if (pal) {
    if (e.key === 'Escape') togglePal(false)
    else if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); renderPal() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); renderPal() }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); palRun(palSel) }
    return
  }
  if (e.key === 'Escape') closeCtx()
  if ($('#hatch').open || $('#group').open) return
  if (document.querySelector('dialog[open]')) return
  if (e.metaKey && e.key.toLowerCase() === 'n') { e.preventDefault(); openHatch() }
  if (e.metaKey && e.key.toLowerCase() === 't' && view === 'bee' && beeId) { e.preventDefault(); return newChat(beeId) }
  if (e.key === 'Enter' && e.target.matches && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click() }
  if (e.metaKey && e.key.toLowerCase() === 'i' && view === 'bee') { e.preventDefault(); return togglePanel() }
  if (e.metaKey && /^[1-9]$/.test(e.key)) { const a = S.agents[+e.key - 1]; if (a) { e.preventDefault(); openLast(a.id) } }
})

// ───────── Groups: with or without Queen ─────────
// ───────── Upgrade ─────────
function renderUpdate() {
  const u = S.update, el = $('#upd')
  el.hidden = !u
  if (!u) return
  const busy = u.state !== 'available'
  // the first line of the release notes that says something: not a heading, not an empty line
  const what = String(u.notes || '').split('\n').map(l => l.replace(/^[\s#>*-]+/, '').replace(/[*_`]/g, '').trim()).find(l => l.length > 12 && !/^(install|already on)/i.test(l)) || ''
  setHtml(el, `<div class="upd-card"><div class="t"><i></i><b class="round">Version ${esc(u.version)} is out</b></div>
    <div class="s">You have ${esc(u.current)}${what ? ` · ${esc(what.slice(0, 90))}` : ''}</div>
    <button class="btn primary" data-act="upgrade"${busy ? ' disabled' : ''} title="${esc(u.inPlace ? 'Downloads it, checks the signature and restarts the app' : 'Opens the download page')}">${u.state === 'downloading' ? 'Downloading…' : u.state === 'installing' ? 'Restarting…' : u.inPlace ? 'Upgrade now' : 'Get the new version'}</button></div>`)
}
async function doUpgrade() {
  const u = S.update
  if (!u || u.state !== 'available') return
  const n = S.agents.filter(a => a.status === 'running').length
  if (u.inPlace && !confirm(`Upgrade Agent Hive from ${u.current} to ${u.version}?\n\nThe app restarts when the download is done.${n ? ` ${n} running bee${n === 1 ? '' : 's'} will pause and pick up where ${n === 1 ? 'it' : 'they'} left off.` : ''}`)) return
  await call('upgrade')
}
// ───────── Settings (the gear at the bottom of the sidebar) ─────────
let prefsNote = ''
// A bee drawn in a skin other than the one in use, for the previews
const PREVIEW = { bee: [1, 4, 0, 3], maid: [0, 12, 3, 11], butler: [0, 9, 7, 3] }          // the faces on the card of a skin
const beeAs = (id, ...a) => { const k = SKIN; SKIN = id; try { return beeSvg(...a) } finally { SKIN = k } }
function renderSettings() {
  if (view !== 'settings') return
  const u = S.update, st = S.settings, busy = u && u.state !== 'available', c = S.colors.length ? S.colors : SKIN_COLORS
  const status = u ? (u.state === 'downloading' ? `Downloading ${esc(u.version)}…` : u.state === 'installing' ? 'Restarting…' : `Version ${esc(u.version)} is out`) : prefsNote || 'You have the latest version'
  const skin = ([id, k]) => `<button class="skin${SKIN === id ? ' on' : ''}" data-act="skin" data-id="${id}">
    <div class="skin-pv">${(PREVIEW[id] || [4, 1, 2, 5]).map((n, i) => beeAs(id, FACES[id] ? { face: String(n), color: c[FACES[id][n][1]] } : c[n], ['happy', 'grin', 'sleep', 'love'][i], 50)).join('')}</div>
    <div class="skin-nm"><b class="round">${esc(k.name)}</b>${SKIN === id ? `<span class="skin-on">${ICON.check}In use</span>` : ''}</div><div class="sub">${esc(k.about)}</div></button>`
  const row = (label, sub, ctl) => `<div class="set-row"><div class="grow"><b>${label}</b><div class="sub">${sub}</div></div>${ctl}</div>`
  const chk = (key, on, label, sub, dis) => `<label class="set-row"><div class="grow"><b>${label}</b><div class="sub">${sub}</div></div><input type="checkbox" class="sw" data-pref="${key}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`
  setHtml($('#v-settings'), `
  <div class="page-head"><div class="grow"><h1 class="round">Settings</h1></div></div>
  <div class="set-sec"><h3 class="round">Appearance</h3><div class="sub">Who the bees are drawn as, everywhere in the app. Every bee is a character of its own; right-click one to give it another look.</div>
    <div class="skins">${Object.entries(SKINS).map(skin).join('')}</div>
    ${storeHtml()}
    ${row('Size of everything', 'Text, bees and buttons, in every window. ⌘+ and ⌘− do the same.', `<div class="seg"><button data-act="ui-scale" data-d="-1" title="Smaller">−</button><button data-act="ui-scale" data-d="0" title="Back to normal">${Math.round((st.uiScale || 1.1) * 100)}%</button><button data-act="ui-scale" data-d="1" title="Larger">+</button></div>`)}</div>
  <div class="set-sec"><h3 class="round">Daily report and spending</h3>
    ${row('Daily report', 'The Queen writes up the day at this time.', `<input type="time" data-set="reportTime" value="${esc(st.reportTime || '18:00')}">`)}
    ${row('Daily budget', 'Bees stop starting new rounds once the day has cost this much. Empty means no limit.', `<span class="set-unit">$<input type="number" data-set="budget" min="0" step="1" placeholder="No limit" value="${st.budget || ''}"></span>`)}</div>
  <div class="set-sec"><h3 class="round">Sessions</h3>
    ${row('Compact a session when it is this full', 'A Claude Code bee over this share of its context window is compacted before its next round. With a 1M-token window the share counts against 200k. 0 turns it off.', `<span class="set-unit"><input type="number" data-set="compactAt" min="0" max="95" step="5" value="${st.compactAt || 0}">%</span>`)}
    ${chk('compactCold', st.compactCold !== false, 'Also compact after a long pause', 'A session over 100k tokens that sat idle for an hour has lost its prompt cache; compacting it first is cheaper than reading all of it again.')}
    ${chk('limitGo', st.limitGo !== false, 'Go on after a usage limit', 'When a CLI says its limit is used up, the bee waits and picks up by itself once it is over.')}
    ${row('Model for chores', 'The daily report, the Dreamer and the Gardener use this model.', `<select data-set="choreModel">${[['', 'Default'], ['haiku', 'haiku'], ['sonnet', 'sonnet'], ['opus', 'opus']].map(([v, l]) => `<option value="${v}"${(st.choreModel || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}</div>
  <div class="set-sec"><h3 class="round">Notifications</h3><div class="sub">Only while you are looking at something else. Everything also stands under Activity.</div>
    ${chk('notifyDone', st.notifyDone !== false, 'A bee is done', 'With the first lines of what it said.')}
    ${chk('notifyAsk', st.notifyAsk !== false, 'A bee needs you', 'It asks a question or wants your OK for something.')}
    ${chk('notifyError', st.notifyError !== false, 'Something went wrong', 'A round failed, or a usage limit was reached.')}</div>
  <div class="set-sec"><h3 class="round">Updates</h3>
    ${row(`Agent Hive ${esc(S.version || '')}`, `<span class="${u ? 'new' : ''}">${status}</span>`, u ? `<button class="btn primary" data-act="upgrade"${busy ? ' disabled' : ''}>${S.canSwap ? 'Upgrade now' : 'Open download page'}</button>` : `<button class="btn" data-act="prefs-check">Check now</button>`)}
    ${chk('autoUpdate', st.autoUpdate, 'Install new versions automatically', S.canSwap ? 'Downloads the release, checks that it is signed by the same developer and restarts, once no bee is working.' : 'Not available for this copy: it cannot replace itself. Use the download page.', !S.canSwap)}
    ${chk('updateNotify', st.updateNotify !== false, 'Tell me when a new version is out', 'A notification, once per version. The Upgrade button in the sidebar appears either way.')}</div>`)
}
// More skins: nothing is fetched until the list is opened, and a skin is downloaded only on Install
const STORE = { list: null, busy: '', loading: false }
const fmtMb = n => (n ? (n / 1048576).toFixed(1) + ' MB' : '')
function storeHtml() {
  const mine = Object.entries(SKINS).filter(([, k]) => k.extra).map(([id, k]) => ({ id, ...k, have: true }))
  const more = (STORE.list || []).filter(k => !SKINS[k.id])
  const row = k => `<div class="set-row store-row">${k.have ? `<span class="store-pv">${beeAs(k.id, SKIN_COLORS[4], 'happy', 40)}</span>` : `<img class="store-pv" src="${esc(k.preview)}" alt="">`}
    <div class="grow"><b>${esc(k.name)}</b><div class="sub">${esc(k.about)}${!k.have && k.size ? ` · ${fmtMb(k.size)}` : ''}</div></div>
    ${k.have ? `<button class="btn sm ghost" data-act="skin-remove" data-id="${k.id}" ${STORE.busy ? 'disabled' : ''}>Remove</button>` : `<button class="btn sm" data-act="skin-install" data-id="${k.id}" ${STORE.busy ? 'disabled' : ''}>${STORE.busy === k.id ? 'Installing…' : 'Install'}</button>`}</div>`
  const note = STORE.loading ? 'Looking…' : STORE.list && !more.length ? (mine.length ? 'You have every skin there is.' : 'No more skins yet. New ones show up here.') : ''
  return `<div class="set-row"><div class="grow"><b>More skins</b><div class="sub">Not part of the app: a skin is downloaded from the project’s GitHub releases when you install it, and can be removed again.</div></div>
    <button class="btn sm" data-act="skin-offer" ${STORE.loading ? 'disabled' : ''}>${STORE.list ? 'Look again' : 'See more skins'}</button></div>
    ${mine.map(row).join('')}${more.map(row).join('')}${note ? `<div class="set-row"><div class="sub">${note}</div></div>` : ''}`
}
async function skinOffer() {
  STORE.loading = true; renderSettings()
  const r = await call('skinOffer')
  STORE.loading = false; if (r) STORE.list = r
  renderSettings()
}
async function skinInstall(id) {
  if (STORE.busy) return
  STORE.busy = id; renderSettings()
  const r = await call('skinInstall', id)
  STORE.busy = ''
  if (r) { toast('Installed'); await pickSkin(id) }
  renderSettings()
}
async function skinRemove(id) {
  if (!SKINS[id] || !confirm(`Remove the ${SKINS[id].name} skin?${SKIN === id ? '\n\nThe bees go back to the Bees skin.' : ''}`)) return
  await call('skinRemove', id)
}
// Main says which extra skins there are now (after an install or a removal) and which skin is in use
function skinsNow(o) { S.skins = o.list; addSkins(o.list); applySkin(o.skin); renderSettings() }
async function pickSkin(id) {
  if (id === SKIN || !SKINS[id]) return
  const r = await call('settings', { skin: id })
  if (r) S.settings = r               // the windows redraw when main says "skin"
}
const stickersHtml = () => Object.keys(STICKER).map(n => `<button data-act="room-sticker" data-id="${n}" title="${STICKER[n][0]}">${stickerSvg(n, '', 52)}</button>`).join('')
// Every picture of a bee is redrawn in the new skin
function applySkin(id) {
  setSkin(id); S.settings.skin = SKIN
  if ($('#room-stickers')) $('#room-stickers').innerHTML = stickersHtml()
  buildHive(); buildDash(); reloadFrames(); show(view); renderRoomMeta(); if (R.open && curRoom()) renderRoom()
}
async function checkNow() {
  prefsNote = 'Checking…'; renderSettings()
  const r = await hive.call('checkUpdate')
  if (r && r.error) prefsNote = `Could not check: ${r.error}`; else { prefsNote = ''; S.update = r || null; renderUpdate() }
  renderSettings()
}
$('#v-settings').addEventListener('change', async e => {
  const t = e.target, k = t.dataset.pref || t.dataset.set
  if (!k) return
  const r = await call('settings', { [k]: t.dataset.pref ? t.checked : t.type === 'number' ? +t.value || 0 : t.value })
  if (r) S.settings = r
  if (k === 'reportTime') renderHive()
  renderSettings()
})
let R = { rooms: [], cur: null, open: false, wide: false, entries: {}, unread: {} }
let GF = null                                             // new / edit group form
const RLABEL = { DONE: 'Done', BLOCKED: 'Blocked', NEED_INPUT: 'Needs your call', ERROR: 'Error', STOPPED: 'Stopped', INTERRUPTED: 'Interrupted' }
const hm = t => hmOf(new Date(t))
const curRoom = () => R.rooms.find(r => r.id === R.cur)
const roomBees = r => r.members.map(byId).filter(Boolean)
// Bees currently working on this group's tasks
const roomBusy = r => roomBees(r).filter(a => a.status === 'running' && a.ctx && a.ctx.room === r.id)
const roomIcon = (r, size = 28) => { const b = roomBees(r)[0]; return r.queen ? queenSvg(size, 'happy', r.status === 'running' ? 'running' : '') : b ? beeSvg(b, 'happy', size, false, roomBusy(r).length ? 'running' : '') : ICON.hive }

function buildRoom() {
  $('#room').innerHTML = `
  <div class="room-head"><span id="room-bee"></span><div class="grow"><b class="round ell" id="room-name" style="display:block" title="Double-click to rename"></b><div class="sub ell" id="room-sub"></div></div>
    <button class="btn sm icon ghost" data-act="group-edit" title="Group settings">${ICON.gear}</button>
    <button class="btn sm icon ghost" data-act="room-new" id="room-newbtn" title="New conversation">${ICON.refresh}</button>
    <button class="btn sm icon ghost danger" data-act="room-stop" id="room-stop" title="Stop">${ICON.stop}</button>
    <button class="btn sm icon ghost" data-act="room-wide" id="room-widebtn"></button>
    <button class="btn sm icon ghost" data-act="room-toggle" title="Close ⌘J">${ICON.x}</button></div>
  <div class="room-bees" id="room-bees"></div>
  <div class="room-tl" id="room-tl"></div>
  <div id="room-cards"></div>
  <div class="room-compose"><div id="room-at" hidden></div><div id="room-stickers" hidden>${stickersHtml()}</div><textarea id="room-input" rows="1" spellcheck="false"></textarea><button id="room-stick" data-act="room-stickers" title="Stickers">${ICON.smile}</button><button id="room-send" title="Send">${ICON.send}</button></div>`
  const input = $('#room-input')
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight) + 'px'; input.style.overflowY = input.scrollHeight > 160 ? 'auto' : 'hidden'; $('#room-send').disabled = !input.value.trim() }
  input.addEventListener('input', () => { grow(); updAt() })
  input.addEventListener('keydown', e => {
    if (e.isComposing) return
    if (!$('#room-at').hidden) {
      if (e.key === 'ArrowDown') { e.preventDefault(); atSel = (atSel + 1) % atList.length; return renderAt() }
      if (e.key === 'ArrowUp') { e.preventDefault(); atSel = (atSel + atList.length - 1) % atList.length; return renderAt() }
      if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); return pickAt(atSel) }
      if (e.key === 'Escape') { e.stopPropagation(); return void ($('#room-at').hidden = true) }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendRoom() }
  })
  $('#room-send').addEventListener('click', sendRoom)
  input.addEventListener('focus', () => { $('#room-stickers').hidden = true })
  grow()
}
async function sendRoom() {
  const input = $('#room-input'), text = input.value.trim()
  if (!text || !R.cur) return
  if (await call('roomSend', R.cur, text)) { input.value = ''; input.style.height = 'auto'; $('#room-send').disabled = true; $('#room-at').hidden = true }
}
// @ mention completion (only bees in the group)
let atList = [], atSel = 0
function updAt() {
  const input = $('#room-input'), r = curRoom(), mm = input.value.slice(0, input.selectionStart).match(/(^|\s)@([^\s@]*)$/)
  if (!mm || !r) return void ($('#room-at').hidden = true)
  const q = mm[2].toLowerCase(), bees = roomBees(r)
  atList = [...bees.filter(a => a.name.toLowerCase().startsWith(q)).map(a => ({ name: a.name, a })), ...squadList().filter(s => s.name.toLowerCase().replace(/\s+/g, '-').startsWith(q)).map(s => ({ name: s.name.replace(/\s+/g, '-'), sq: s })), ...('all'.startsWith(q) && bees.length > 1 ? [{ name: 'all' }] : [])]
  if (!atList.length) return void ($('#room-at').hidden = true)
  atSel = Math.min(atSel, atList.length - 1)
  renderAt()
}
function renderAt() {
  $('#room-at').innerHTML = atList.map((x, i) => `<button class="${i === atSel ? 'on' : ''}" data-act="room-at" data-i="${i}">${x.sq ? `${ICON.relay || ICON.hive}${esc(x.sq.name)}<span class="st">Squad · ${esc(x.sq.team.map(m => m.name).join(' → '))}</span>` : x.a ? `<span class="dot" style="background:${esc(x.a.color)}"></span>${esc(x.a.name)}<span class="st">${STATUS[x.a.status]}</span>` : `${ICON.hive}all<span class="st">Every bee in the group</span>`}</button>`).join('')
  $('#room-at').hidden = false
}
function pickAt(i) {
  const input = $('#room-input'), x = atList[i]
  if (!x) return
  const pos = input.selectionStart, before = input.value.slice(0, pos).replace(/@([^\s@]*)$/, '@' + x.name + ' ')
  input.value = before + input.value.slice(pos)
  input.selectionStart = input.selectionEnd = before.length
  $('#room-at').hidden = true
  input.focus()
}

// A squad's chain with each bee's state. Live while it runs (from the room's state), frozen once it is over
const SQ_MARK = { waiting: ['', 'Waiting'], running: ['run', 'Working'], done: ['ok', 'Done'], changes: ['chg', 'Asked for changes'], failed: ['bad', 'Failed'] }
const liveSquad = flow => { const r = curRoom(), q = r && (r.squads || []).find(x => x.flow === flow); return q ? q.steps : null }
const squadChain = (steps, plain) => steps.map(s => { const k = SQ_MARK[s.state] || SQ_MARK.waiting; return `<button class="sq-step ${plain ? '' : k[0]}" data-act="chat" data-id="${esc(s.id)}" title="${esc(s.name)} (${esc(s.role || '')})${plain ? '' : ': ' + k[1]}${s.rounds > 1 ? `, ${s.rounds} rounds` : ''}"><span class="dot${s.state === 'running' && !plain ? ' blink' : ''}" style="background:${esc(s.color || '#ccc')}"></span>${esc(s.name)}${plain ? '' : s.state === 'done' ? '<i>✓</i>' : s.state === 'changes' ? '<i>↺</i>' : s.state === 'failed' ? '<i>✕</i>' : ''}</button>` }).join('<span class="sq-arrow">→</span>')
function roomEntryHtml(e) {
  const txt = esc(e.text || '')
  if (e.kind === 'system') return `<div class="rm-sys">${txt}</div>`
  if (e.kind === 'error') return `<div class="rm-sys err">${txt}</div>`
  if (e.kind === 'squad') return `<div class="rm"><span class="av"></span><div class="rm-card squad col"><div class="hd">${e.by === 'queen' ? 'Queen' : 'You'} <span class="arrow">→</span>${ICON.hive}${esc(e.squad)}<span class="tagx">Squad</span><time style="margin-left:auto">${hm(e.t)}</time></div>${e.by === 'queen' ? `<div class="tx">${txt}</div>` : ''}<div class="sq-chain" data-flow="${esc(e.flow)}">${squadChain(liveSquad(e.flow) || e.steps || [], !liveSquad(e.flow))}</div></div></div>`
  if (e.kind === 'squad-done') return `<div class="rm"><span class="av">${beeFace(byId(e.who) || { color: e.color || '#ccc' }, 28, e.status === 'DONE' ? 'grin' : 'sad')}</span><div class="rm-card result col${(e.text || '').length > 700 ? ' long' : ''}"><div class="hd">${esc(e.name)}<span class="tagx s-${esc(e.status)}">${RLABEL[e.status] || esc(e.status)}</span>${e.files ? `<span class="tagx">${e.files} file${e.files === 1 ? '' : 's'} changed</span>` : ''}<time style="margin-left:auto">${hm(e.t)}</time></div><div class="sq-chain">${squadChain(e.steps || [])}</div><div class="tx">${txt}</div>${(e.notes || []).length ? `<div class="sq-note">${esc(e.notes.join(' · '))}</div>` : ''}</div></div>`
  if (e.who === 'user' && e.sticker && !e.text) return `<div class="rm me"><div class="sticker" title="${esc(STICKER[e.sticker] ? STICKER[e.sticker][0] : '')}">${stickerSvg(e.sticker)}</div><time>${hm(e.t)}</time></div>`
  if (e.who === 'user') return `<div class="rm me">${e.to && e.to.length ? `<span class="to">→ ${esc(e.to.join(', '))}</span>` : ''}<div class="bubble">${txt}</div><time>${hm(e.t)}</time></div>`
  if (e.kind === 'dispatch') return `<div class="rm"><span class="av"></span><button class="rm-card dispatch col" data-act="chat" data-id="${esc(e.to)}" title="Open ${esc(e.toName)}'s chat"><div class="hd">Queen <span class="arrow">→</span><span class="dot" style="background:${esc(e.toColor)}"></span>${esc(e.toName)}${e.ask ? '<span class="tagx">Ask</span>' : ''}<span class="grow"></span><time>${hm(e.t)}</time></div><div class="tx">${txt}</div></button></div>`
  if (e.kind === 'result') {
    const tag = e.direct && e.status === 'DONE' ? '' : `<span class="tagx s-${esc(e.status)}">${RLABEL[e.status] || esc(e.status)}</span>`
    const body = e.direct ? `<div class="md">${renderMd(e.text || '')}</div>` : `<div class="tx">${txt}</div>`
    const stick = e.sticker ? `<div class="sticker" title="${esc(STICKER[e.sticker] ? STICKER[e.sticker][0] : '')}">${stickerSvg(e.sticker, byId(e.who) || e.color)}</div>` : ''
    if (stick && !e.text) return `<div class="rm"><span class="av">${beeFace(byId(e.who) || { color: e.color || '#ccc' })}</span><div class="col"><div class="nm"><button class="btn sm ghost" data-act="chat" data-id="${esc(e.who)}" style="height:20px;padding:0 4px;margin-left:-4px;font-weight:700">${esc(e.name)}</button><time>${hm(e.t)}</time></div>${stick}</div></div>`
    return `<div class="rm"><span class="av">${beeFace(byId(e.who) || { color: e.color || '#ccc' }, 28, e.status === 'ERROR' ? 'sad' : 'happy')}</span><div class="rm-card result col${e.direct ? ' direct' : ''}${(e.text || '').length > 700 ? ' long' : ''}"><div class="hd"><button class="btn sm ghost" data-act="chat" data-id="${esc(e.who)}" title="Open ${esc(e.name)}'s full chat" style="height:20px;padding:0 4px;margin-left:-4px;font-weight:700">${esc(e.name)}</button>${tag}${e.files ? `<span class="tagx">${e.files} file${e.files === 1 ? '' : 's'}</span>` : ''}<span class="grow"></span><time>${hm(e.t)}</time></div>${body}${(e.text || '').length > (e.direct ? 700 : 350) ? '<button class="rm-more" data-act="rm-more">Show all</button>' : ''}${stick}</div></div>`
  }
  return `<div class="rm"><span class="av">${queenSvg(28)}</span><div class="col"><div class="nm">Queen<time>${hm(e.t)}</time></div><div class="md">${renderMd(e.text || '')}</div></div></div>`
}
function renderRoom(scroll) {
  const tl = $('#room-tl'), r = curRoom()
  if (!tl || !r) return
  const list = R.entries[r.id] || [], stick = scroll || tl.scrollHeight - tl.scrollTop - tl.clientHeight < 140
  const empty = r.queen
    ? `${queenSvg(60)}Tell Queen what to do; she picks the bees. <code>@name</code> to mention, <code>@all</code> for everyone.`
    : `${roomIcon(r, 60)}Just talk: the message goes to the bee it concerns. <code>@name</code> sends straight to that one, <code>@all</code> to everyone.`
  tl.innerHTML = (list.length ? list.map(roomEntryHtml).join('') : `<div class="room-empty">${empty}</div>`) + '<div id="room-think" class="rm-think" hidden></div>'
  if (stick) tl.scrollTop = tl.scrollHeight
  renderRoomMeta()
}
function addRoomEntry({ room, entry }) {
  const list = R.entries[room]
  if (list) { list.push(entry); if (list.length > 500) list.shift() }
  if (!R.open || R.cur !== room) { if (entry.who !== 'user' && entry.kind !== 'system') R.unread[room] = (R.unread[room] || 0) + 1; return renderRooms() }
  const tl = $('#room-tl'), think = $('#room-think')
  if (!list || list.length === 1 || !think) return renderRoom(true)
  const stick = tl.scrollHeight - tl.scrollTop - tl.clientHeight < 140 || entry.who === 'user'
  think.insertAdjacentHTML('beforebegin', roomEntryHtml(entry))
  if (stick) tl.scrollTop = tl.scrollHeight
}
// How full a session is, once that is worth knowing: " · 42% full"
const ctxPct = c => (c && c.used && c.window ? Math.round(c.used / c.window * 100) : 0)
const ctxNote = (c, lead = '') => (ctxPct(c) >= 20 ? `${lead}${ctxPct(c)}% full` : '')
// Header, member strip, and cards waiting for your OK
function renderRoomMeta() {
  renderRooms()
  const r = curRoom()
  if (!r || !$('#room-tl') || !R.open) return
  const running = r.status === 'running', pend = r.pending || [], bees = roomBees(r), busy = roomBusy(r)
  setHtml($('#room-bee'), roomIcon(r, 34))
  $('#room-name').textContent = r.name
  $('#room-sub').textContent = r.queen && !r.installed ? 'Queen needs an agent CLI installed' : running ? 'Queen is thinking…' : pend.length ? `Waiting for ${pend.map(p => p.name).join(', ')}` : (r.squads || []).length ? `${r.squads.map(q => q.name).join(', ')} running` : busy.length ? `${busy.map(a => a.name).join(', ')} working` : `${bees.length} bee${bees.length === 1 ? '' : 's'}${r.queen ? ' · Queen leads' : ''}${ctxNote(r.context, ' · ')}`
  $('#room-stop').hidden = !running && !pend.length && !busy.length && !r.routing && !(r.squads || []).length
  $('#room-newbtn').hidden = !r.queen
  $('#room-input').placeholder = r.queen ? 'Message Queen, @ to mention' : 'Message the group, @ to mention'
  const think = $('#room-think')
  if (think) {
    const text = running ? 'Queen is thinking…' : r.routing ? 'Picking who this is for…' : busy.length ? `${busy.map(a => a.name).join(', ')} working…` : ''
    const was = think.hidden
    think.hidden = !text; think.textContent = text
    if (was && text) { const tl = $('#room-tl'); tl.scrollTop = tl.scrollHeight }
  }
  const task = id => (pend.find(p => p.id === id) || {}).task
  for (const el of document.querySelectorAll('#room-tl .sq-chain[data-flow]')) { const live = liveSquad(el.dataset.flow); if (live) setHtml(el, squadChain(live)); else if (el._h) { const e0 = (R.entries[r.id] || []).find(x => x.kind === 'squad' && x.flow === el.dataset.flow); el._h = ''; el.innerHTML = squadChain((e0 && e0.steps) || [], true) } }
  setHtml($('#room-bees'), (r.queen ? `<span class="who">${queenSvg(24, 'happy', running ? 'running' : '')}Queen</span>` : '')
    + bees.map(a => `<button data-act="chat" data-id="${a.id}" title="${esc(task(a.id) || `Open ${a.name}'s chat${ctxNote(a.context, ' · session ')}`)}">${beeOf(a, 24)}${esc(a.name)}${ctxPct(a.context) >= 40 ? `<span class="ctx${ctxPct(a.context) >= 70 ? ' hot' : ''}">${ctxPct(a.context)}%</span>` : ''}${task(a.id) ? `<span class="task ell">${esc(String(task(a.id)).split('\n')[0])}</span>` : ''}</button>`).join('')
    + `<button class="add" data-act="group-edit">+ Add</button>`)
  const asks = (r.asks || []).map(k => k.kind === 'plan'
    ? `<div class="ask-card"><div class="ttl">Queen's plan</div>${k.data.note ? `<div class="kv">${esc(k.data.note)}</div>` : ''}<ol>${k.data.steps.map(s => `<li><b>${esc(s.bee)}</b>: ${esc(s.task)}</li>`).join('')}</ol>
      <div class="acts"><button class="btn primary" data-act="room-ask" data-id="${k.id}" data-ok="1">Approve</button><button class="btn" data-act="room-ask" data-id="${k.id}">Decline</button></div></div>`
    : `<div class="ask-card"><div class="ttl">Queen wants to hatch</div><div class="kv"><b>${esc(k.data.name)}</b> · ${esc(eng(k.data.engine).label)} · ${esc(tilde(k.data.workspace, S.home))}${k.data.isolate ? ' · Own branch' : ''} · Allow all${k.data.why ? `<br>${esc(k.data.why)}` : ''}</div>
      <div class="acts"><button class="btn primary" data-act="room-ask" data-id="${k.id}" data-ok="1">Approve</button><button class="btn" data-act="room-ask" data-id="${k.id}">Decline</button></div></div>`)
  const appr = bees.flatMap(a => (a.approvals || []).map(x => `<div class="ask-card"><div class="ttl">${esc(a.name)} wants to use ${esc(x.tool)}${x.desc ? ` <span>· ${esc(x.desc)}</span>` : ''}</div><pre>${esc(x.input)}</pre>
      <div class="acts"><button class="btn primary" data-act="room-approve" data-bee="${a.id}" data-id="${x.id}" data-ok="1">Allow</button>${x.once ? '' : `<button class="btn" data-act="room-approve" data-bee="${a.id}" data-id="${x.id}" data-ok="1" data-always="1">Always allow ${esc(x.tool)}</button>`}<button class="btn danger" data-act="room-approve" data-bee="${a.id}" data-id="${x.id}">Deny</button></div></div>`))
  setHtml($('#room-cards'), [...asks, ...appr].join(''))
}
// A group fills the window when it is picked in the sidebar; ⌘J and the button in its head dock it beside the page
function layRoom(moving) {
  $('#app').classList.toggle('room-wide', R.open && R.wide); $('#app').classList.toggle('room-dock', R.open && !R.wide)
  const b = $('#room-widebtn')
  if (!moving) { tellView(); renderBee() }                // the page behind is what the user looks at again, or no longer
  if (b) { b.innerHTML = ICON.dock; b.title = R.wide ? 'Dock beside the page' : 'Fill the window'; b.classList.toggle('on', !R.wide) }
  if (!moving) markPlace()
  renderSide(); renderHive(); renderProject()
}
async function openRoom(id, wide) {
  if (!R.rooms.some(r => r.id === id)) return
  if (wide !== undefined) R.wide = wide
  R.cur = id; R.open = true; R.unread[id] = 0
  $('#room').hidden = false
  layRoom()
  try { localStorage.setItem('room-open', R.wide ? '' : id) } catch {}
  if (!R.entries[id]) { const got = await hive.call('room', id); R.entries[id] = got && !got.error ? got.entries || [] : [] }
  if (R.cur !== id) return
  renderRoom(true); renderHive()
  $('#room-input').focus()
}
function closeRoom(moving) {
  R.open = false
  $('#room').hidden = true
  layRoom(moving)
  try { localStorage.setItem('room-open', '') } catch {}
  renderRooms(); renderHive()
}
// ⌘J: toggle the current (or most recent) group; with no groups, create one
function toggleRoom(open = !R.open) {
  if (!open) return closeRoom()
  const r = curRoom() || [...R.rooms].sort((x, y) => (y.lastAt || 0) - (x.lastAt || 0))[0]
  if (r) openRoom(r.id, false); else openGroup()
}
// "Chat with Queen": open the main Queen group, or create one with every bee
async function openQueenRoom() {
  let r = R.rooms.find(x => x.main)
  if (!r) {
    const made = await call('roomCreate', { name: 'Chat with Queen', members: S.agents.map(a => a.id), queen: true, main: true })
    if (!made) return
    R.rooms = await hive.call('rooms'); r = R.rooms.find(x => x.id === made.id)
  }
  if (r) openRoom(r.id)
}

// New group / group settings
function openGroup(id) {
  const r = id ? R.rooms.find(x => x.id === id) : null
  GF = r ? { id: r.id, name: r.name, members: new Set(r.members), queen: r.queen, engine: r.engine || (r.model ? 'claude' : ''), model: r.model || '' } : { name: '', members: new Set(), queen: true, engine: '', model: '' }
  $('#group-form').innerHTML = `
  <div class="dlg-head">${queenSvg(40)}<div class="grow"><h2 class="round">${r ? 'Group settings' : 'New group'}</h2></div><button type="button" class="btn icon ghost" data-act="group-close">${ICON.x}</button></div>
  <div class="dlg-body">
    <div class="field"><div class="lab">Name</div><input type="text" id="g-name" maxlength="30" style="width:100%" placeholder="Group name" value="${esc(GF.name)}"></div>
    <label class="g-queen"><input type="checkbox" id="g-queen" ${GF.queen ? 'checked' : ''}>${queenSvg(34)}<span><b>Queen leads</b><span class="sub" style="display:block">She picks bees, dispatches work and sums up. Unchecked: messages go to every member.</span></span></label>
    <div class="field" id="g-model-row" ${GF.queen ? '' : 'hidden'}><div class="lab">Queen runs on</div><div class="row" style="gap:8px"><select id="g-engine" class="grow"><option value="">Automatic: the first CLI that works</option>${S.engines.filter(e => e.brain && (e.installed || e.id === GF.engine)).map(e => `<option value="${e.id}" ${GF.engine === e.id ? 'selected' : ''}>${esc(e.label)}${e.installed ? '' : ' (not installed)'}</option>`).join('')}</select><select id="g-model" class="grow"></select></div><div class="hint" id="g-engine-hint"></div></div>
    <div class="field"><div class="lab">Members <span class="opt" id="g-count"></span></div><div class="g-list">${S.agents.length ? S.agents.map(a => `<label class="g-row"><input type="checkbox" data-g="${a.id}" ${GF.members.has(a.id) ? 'checked' : ''}>${beeOf(a, 28)}<span class="grow"><b>${esc(a.name)}</b><span class="sub ell" style="display:block">${esc(a.task)} · ${esc(eng(a.engine).label)}</span></span>${pill(a.status)}</label>`).join('') : '<div class="hint">No bees yet</div>'}</div></div>
  </div>
  <div class="dlg-foot">${r ? `<button type="button" class="btn danger" data-act="group-delete">Delete group</button>` : ''}<span class="grow"></span><button type="button" class="btn" data-act="group-close">Cancel</button><button type="submit" class="btn primary">${r ? 'Save' : 'New group'}</button></div>`
  const count = () => { $('#g-count').textContent = `${GF.members.size} selected` }
  $('#group-form').onchange = e => { const t = e.target; if (t.dataset.g) { t.checked ? GF.members.add(t.dataset.g) : GF.members.delete(t.dataset.g); count() } if (t.id === 'g-queen') $('#g-model-row').hidden = !t.checked
    if (t.id === 'g-queen') GF.queen = t.checked
    if (t.id === 'g-engine') { GF.engine = t.value; GF.model = ''; models() }
    if (t.id === 'g-model') GF.model = t.value }
  // the models of the chosen CLI; with Automatic, or a CLI that takes no model, there is nothing to choose
  const models = () => {
    const e = GF.engine ? eng(GF.engine) : null, list = e && !e.noModel ? e.models || [] : [], sel = $('#g-model')
    if (!e || e.noModel) GF.model = ''
    sel.innerHTML = `<option value="">Default model</option>${GF.model && !list.includes(GF.model) ? `<option value="${esc(GF.model)}" selected>${esc(GF.model)}</option>` : ''}${list.map(m => `<option value="${esc(m)}" ${GF.model === m ? 'selected' : ''}>${esc(e.names?.[m] || m)}</option>`).join('')}`
    sel.hidden = !e || e.noModel
    $('#g-engine-hint').textContent = e ? `If ${e.label} does not answer, Queen carries on with the next CLI that works.` : 'Claude Code first, then the next one that answers.'
  }
  models(); count()
  $('#group').showModal()
  $('#g-name').focus()
}
async function submitGroup() {
  const cfg = { queenEngine: GF.engine || '', queenModel: GF.engine ? GF.model || '' : '', name: $('#g-name').value.trim() || (GF.queen ? 'Queen and the bees' : [...GF.members].map(id => (byId(id) || {}).name).filter(Boolean).slice(0, 3).join(', ')), members: [...GF.members], queen: GF.queen }
  const made = GF.id ? await call('roomUpdate', GF.id, cfg) : await call('roomCreate', cfg)
  if (!made) return
  const id = GF.id || made.id
  $('#group').close(); GF = null
  R.rooms = await hive.call('rooms')
  openRoom(id)
}
$('#group-form').addEventListener('submit', e => { e.preventDefault(); submitGroup() })
$('#group').addEventListener('click', e => { if (e.target === $('#group')) $('#group').close() })

// Inline rename of a group in the sidebar (right-click → Rename, or double-click the panel title)
function renameRoom(id) {
  R.renaming = id
  renderRooms()
  const input = $('#room-rename')
  if (!input) return
  input.focus(); input.select()
  let done = false
  const finish = async save => {
    if (done) return
    done = true
    const name = input.value.trim(), r = R.rooms.find(x => x.id === id)
    R.renaming = null
    if (save && r && name && name !== r.name && await call('roomUpdate', id, { name })) r.name = name
    renderRoomMeta()
  }
  input.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); finish(true) } if (e.key === 'Escape') { e.stopPropagation(); finish(false) } })
  input.addEventListener('blur', () => finish(true))
}
async function deleteRoom(id) {
  const r = R.rooms.find(x => x.id === id)
  if (r && confirm(`Delete "${r.name}"? Its chat history will be removed.`)) await call('roomDelete', id)
}

// ───────── Context menus ─────────
// items: {label, icon, run, danger, sub: a menu beside it}, '-' for a line, {head} for a title
let ctxNew = false          // the click that opens a menu does not close it again
function showCtx(e, items, side) {
  e.preventDefault()
  closeCtx(side)
  // no line at either end, and never two in a row
  const list = items.filter(Boolean).filter((x, i, l) => x !== '-' || (i && i < l.length - 1 && l[i + 1] !== '-'))
  const m = document.createElement('div')
  m.className = 'ctx'
  if (!side) { m.id = 'ctx'; ctxNew = true; setTimeout(() => { ctxNew = false }) }
  m.innerHTML = list.map((x, i) => (x === '-' ? '<hr>' : x.head ? `<div class="ctx-h">${esc(x.head)}</div>` : `<button data-i="${i}" class="${x.danger ? 'danger' : ''}">${x.icon || '<span class="ic"></span>'}<span class="grow">${esc(x.label)}</span>${x.sub ? ICON.caretR : ''}</button>`)).join('')
  ;($('dialog[open]') || document.body).appendChild(m)          // over a dialog, not behind it
  const w = m.offsetWidth, h = m.offsetHeight, x = side && side.right + w > innerWidth - 6 ? side.left - w + 4 : side ? side.right - 4 : e.clientX
  m.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px'
  m.style.top = Math.max(6, Math.min(side ? side.top - 6 : e.clientY, innerHeight - h - 6)) + 'px'
  const open = b => { const x = list[+b.dataset.i]; if (!x.sub) return closeCtx(true); if (b.classList.contains('on')) return; b.classList.add('on'); showCtx(e, x.sub, b.getBoundingClientRect()) }
  if (!side) m.addEventListener('mouseover', ev => { const b = ev.target.closest('[data-i]'); if (b) { m.querySelectorAll('.on').forEach(k => k !== b && k.classList.remove('on')); open(b) } })
  m.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b) return; ev.stopPropagation(); if (list[+b.dataset.i].sub) return open(b); closeCtx(); list[+b.dataset.i].run() })
}
const closeCtx = onlySide => document.querySelectorAll('.ctx').forEach(m => { if (!onlySide || m.id !== 'ctx') m.remove() })
function roomMenu(e, id) {
  const r = R.rooms.find(x => x.id === id)
  if (!r) return
  const busy = r.status === 'running' || r.pending.length || roomBusy(r).length
  showCtx(e, [
    { label: 'Open', icon: ICON.chat, run: () => openRoom(id, true) },
    { label: 'Open beside the page', icon: ICON.dock, run: () => openRoom(id, false) }, '-',
    { label: 'Rename', icon: ICON.edit, run: () => renameRoom(id) }, pinItem('r:' + id), moveItem('r:' + id),
    { label: 'Members and settings…', icon: ICON.gear, run: () => openGroup(id) },
    busy && { label: 'Stop', icon: ICON.stop, run: () => call('roomStop', id) },
    '-',
    { label: 'Delete group', icon: ICON.trash, danger: true, run: () => deleteRoom(id) },
  ])
}
function chatMenu(e, id) {
  const c = chatById(id)
  if (!c || !c.bee) return c && beeMenu(e, id)
  const busy = ['running', 'paused'].includes(c.status)
  showCtx(e, [
    { label: 'Open', icon: ICON.chat, run: () => openBee(id) }, { label: 'Open beside this chat', icon: ICON.split, run: () => { if (view !== 'bee') openBee(c.bee); splitWith(id) } }, { label: 'Open in its own window', icon: ICON.window, run: () => call('openWindow', id) },
    c.kind !== 'chat' && !c.pin && { label: 'Keep it among the chats', icon: ICON.pin, run: () => call('chatPin', id, true) }, '-',
    busy && { label: 'Stop', icon: ICON.stop, run: () => act(id, 'stop') },
    { label: 'Rename…', icon: ICON.edit, run: async () => { const t = await askText('Rename the chat', c.title || '', 80); if (t) call('chatRename', id, t) } },
    { label: 'Fork', icon: ICON.branch, run: async () => { const r = await call('fork', id, 0); if (r) openBee(r.id) } }, '-',
    { label: 'Delete chat', icon: ICON.trash, danger: true, run: () => { if (confirm(`Delete the chat "${chatName(c)}"? What was said in it is lost; files are untouched.`)) act(id, 'delete') } },
  ])
}
function beeMenu(e, id) {
  const a = byId(id)
  if (!a) return
  const el = { dataset: { id } }, setup = a.status === 'setup', key = keyOf(id), squad = Team.inTeam(S.agents, id), work = allOf(a).filter(c => c.lastEndAt)
  showCtx(e, [
    { label: 'New chat', icon: ICON.plus, run: () => newChat(id) },
    { label: 'Open in its own window', icon: ICON.window, run: () => call('openWindow', id) }, '-',
    { label: 'Rename…', icon: ICON.edit, run: async () => { const n = await askText('Rename the bee', a.name, 24); if (n && n !== a.name) call('beeRename', id, n) } },
    { label: 'Change look…', icon: ICON.smile, run: () => changeLook(id) },
    pinItem(key), moveItem(key),
    { label: 'Bee settings…', icon: ICON.gear, run: () => ACT.edit(el) }, '-',
    !setup && a.status !== 'running' && a.status !== 'paused' && a.prompt && { label: 'Run', icon: ICON.play, run: () => ACT.run(el) },
    a.status === 'running' && { label: 'Pause', icon: ICON.pause, run: () => ACT.pause(el) },
    (a.status === 'paused' || (['stopped', 'error', 'sleeping'].includes(a.status) && a.lastRunAt)) && { label: 'Resume', icon: ICON.resume, run: () => ACT.continue(el) },
    ['running', 'paused', 'setup'].includes(a.status) && { label: 'Stop', icon: ICON.stop, run: () => ACT.stop(el) },
    { label: 'New automation…', icon: ICON.calendar, run: () => openAuto({ bee: id }) },
    !a.isolate && Team.teamOf(S.agents, id).length < S.teamMax && { label: 'Add relay bee…', icon: ICON.link, run: () => ACT.relay(el, e) },
    squad && { label: 'Leave the relay', icon: ICON.branch, run: async () => { if (await call('leaveRelay', id)) toast(`${a.name} works on its own now`) } }, '-',
    { label: 'View changes', icon: ICON.pr, run: () => openBee(id, { tab: 'changes' }) },
    { label: 'Copy path', icon: ICON.copy, run: async () => { try { await navigator.clipboard.writeText(a.workspace); toast('Copied') } catch { toast('Could not copy', 'err') } } },
    { label: 'Show in Finder', icon: ICON.finder, run: () => call('reveal', id) },
    work.length && !work.some(chatFresh) && { label: 'Mark unread', icon: ICON.chat, run: () => { const c = work.sort((x, y) => y.lastEndAt - x.lastEndAt)[0]; chatSeen[c.id] = c.lastEndAt - 1; saveChats(); renderChats() } },
    { label: a.mute ? 'Unmute notifications' : 'Mute notifications', icon: a.mute ? ICON.bell : ICON.mute, run: () => call('mute', id, !a.mute) }, '-',
    { label: 'Delete bee', icon: ICON.trash, danger: true, run: () => ACT.delete(el) },
  ])
}
// A link between two bees of a relay: taking it out leaves both bees alive
function linkMenu(e, down, up) {
  const b = byId(down), u = byId(up)
  if (!b || !u) return
  const alone = [Team.upIds(b).length === 1 && !Team.downOf(S.agents, b.id).length && b, Team.upIds(u).length === 0 && Team.downOf(S.agents, u.id).length === 1 && u].filter(Boolean)
  showCtx(e, [
    { label: `Remove link ${u.name} → ${b.name}`, icon: ICON.trash, danger: true, run: async () => { if (await call('unlink', down, up)) toast(alone.length ? `${alone.map(x => x.name).join(' and ')} work${alone.length === 1 ? 's' : ''} on ${alone.length === 1 ? 'its' : 'their'} own now` : 'Link removed') } },
    '-',
    { label: `Open ${u.name}'s chat`, icon: ICON.chat, run: () => openBee(up) },
    { label: `Open ${b.name}'s chat`, icon: ICON.chat, run: () => openBee(down) },
  ])
}
document.addEventListener('contextmenu', e => {
  if (e.target.closest('input, textarea, .sel, .md')) return closeCtx()          // keep the native menu for text
  const chat = e.target.closest('[data-chat]'); if (chat) return chatMenu(e, chat.dataset.chat)
  const dir = e.target.closest('[data-dir]'); if (dir) return dirMenu(e, dir.dataset.dir)
  const space = e.target.closest('[data-space]'); if (space) return spaceMenu(e, space.dataset.space)
  const proj = e.target.closest('[data-project]'); if (proj) return projectMenu(e, proj.dataset.project)
  const room = e.target.closest('[data-room]'), bee = e.target.closest('[data-bee]'), link = e.target.closest('[data-link]')
  if (link) return linkMenu(e, link.dataset.link, link.dataset.up)
  if (room) return roomMenu(e, room.dataset.room)
  if (bee) return beeMenu(e, bee.dataset.bee)
  closeCtx()
})
document.addEventListener('click', () => { if (!ctxNew) closeCtx() })
window.addEventListener('blur', () => closeCtx())
document.addEventListener('scroll', e => { if (!(e.target.classList && e.target.classList.contains('ctx'))) closeCtx() }, true)
// ───────── Drag a bee onto another: it picks up after that one ─────────
// Same rules as the Relay menu. A squad's lead brings its squad along; a bee that already follows another cannot be dragged into a second relay
let dragBee = null
function joinWhy(b, u) {
  if (!b || !u || b.id === u.id) return 'x'
  const team = Team.teamOf(S.agents, u.id), sq = Team.teamOf(S.agents, b.id), also = team.includes(b)
  if (also && Team.alsoWhy(S.agents, b, u)) return Team.alsoWhy(S.agents, b, u)          // same squad: b takes u as one more bee to wait for
  if (!also && Team.upIds(b).length) return `${b.name} already follows ${Team.upIds(b).map(byId).filter(Boolean).map(x => x.name).join(' and ') || 'another bee'}. Remove that link first`
  if (!also && team.length + sq.length > S.teamMax) return `A squad has at most ${S.teamMax} bees`
  if ([...team, ...sq].some(m => m.isolate)) return 'Own-branch bees cannot be in a relay'
  if ([...team, ...sq].some(m => m.status === 'setup')) return 'The repo is still setting up'
  if ([...team, ...sq].some(m => ['running', 'paused'].includes(m.status))) return 'Not while one of them is at work'
  return ''
}
const dragTip = (e, html, bad) => { let t = $('#drag-tip'); if (!html) { if (t) t.remove(); return } if (!t) { t = document.createElement('div'); t.id = 'drag-tip'; document.body.appendChild(t) } t.className = bad ? 'bad' : ''; t.innerHTML = html; t.style.left = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = e.clientY + 18 + 'px' }
const dragClear = () => { document.querySelectorAll('.hx.drop-on, .hx.drop-no, .hx.dragging').forEach(x => x.classList.remove('drop-on', 'drop-no', 'dragging')); document.body.classList.remove('bee-drag'); dragTip() }
document.addEventListener('dragstart', e => {
  const hx = e.target.closest && e.target.closest('.hx[data-bee]')
  if (!hx) return
  dragBee = hx.dataset.bee; closeCtx()
  e.dataTransfer.effectAllowed = 'link'; e.dataTransfer.setData('application/x-hive-bee', dragBee)      // not text: a drop on a text field must not type the name
  hx.addEventListener('dragend', () => { dragClear(); dragBee = null }, { once: true })                   // the hive redraws while bees work: a cell that was replaced still gets its dragend, the document does not
  setTimeout(() => { const el = document.querySelector(`.hx[data-bee="${dragBee}"]`); if (el) el.classList.add('dragging'); document.body.classList.add('bee-drag') })
})
document.addEventListener('dragover', e => {
  if (!dragBee) return
  const hx = e.target.closest && e.target.closest('.hx[data-bee]'), b = byId(dragBee), u = hx && byId(hx.dataset.bee)
  document.querySelectorAll('.hx.drop-on, .hx.drop-no').forEach(x => x !== hx && x.classList.remove('drop-on', 'drop-no'))
  if (!u || !b || u.id === b.id) return dragTip(e, b ? `Drop ${esc(b.name)} on the bee it should follow` : '')
  const why = joinWhy(b, u), also = Team.teamOf(S.agents, u.id).includes(b), n = also ? 0 : Team.teamOf(S.agents, b.id).length - 1
  const had = also ? Team.upIds(b).map(byId).filter(Boolean) : []
  hx.classList.toggle('drop-on', !why); hx.classList.toggle('drop-no', !!why)
  if (!why) { e.preventDefault(); e.dataTransfer.dropEffect = 'link' }
  dragTip(e, why ? esc(why) : had.length ? `<div><b>${had.map(p => esc(p.name)).join('</b> + <b>')}</b> + <b>${esc(u.name)}</b> → <b>${esc(b.name)}</b></div><div class="sub">${esc(b.name)} also waits for ${esc(u.name)} and starts when all of them are done</div>` : `<div><b>${esc(u.name)}</b> → <b>${esc(b.name)}</b>${n ? ` and its squad` : ''}</div><div class="sub">${esc(b.name)} picks up when ${esc(u.name)} is done${b.workspace !== u.workspace ? `, in the folder ${esc(u.task)}` : ''}</div>`, !!why)
})
document.addEventListener('drop', async e => {
  const hx = e.target.closest && e.target.closest('.hx[data-bee]'), b = byId(dragBee), u = hx && byId(hx.dataset.bee)
  dragClear(); dragBee = null
  if (!b || !u || joinWhy(b, u)) return
  e.preventDefault()
  const same = b.workspace === u.workspace, r = await call('joinRelay', b.id, u.id)
  if (r && r.also) return toast(`${b.name} now waits for ${u.name} too`)
  if (r) toast(same ? `${b.name} now follows ${u.name}` : `${b.name} now follows ${u.name} and works in ${u.task}`)
})
document.addEventListener('dragend', () => { dragClear(); dragBee = null })
document.addEventListener('dblclick', e => { if (e.target.id === 'room-name' && R.cur) renameRoom(R.cur); const hx = e.target.closest && e.target.closest('.hx[data-id]'); if (hx) openBee(hx.dataset.id) })

async function bootRoom() {
  buildRoom()
  R.rooms = S.rooms || []
  hive.on('update', u => { S.update = u; renderUpdate(); renderSettings() })
  hive.on('show-settings', () => show('settings'))
  hive.on('skin', id => applySkin(id))
  hive.on('skins', o => skinsNow(o))
  hive.on('engines', list => { S.engines = list })
  renderUpdate()
  hive.on('room-entry', addRoomEntry)
  hive.on('rooms', list => {
    R.rooms = list
    if (R.cur && !curRoom()) { R.cur = null; if (R.open) closeRoom() }
    renderRoomMeta()
  })
  let last = ''
  try { last = localStorage.getItem('room-open') || '' } catch {}
  if (last && R.rooms.some(r => r.id === last)) openRoom(last, false); else renderRooms()
}

// ───────── Startup and broadcasts ─────────
async function loadQueenLine() {
  const md = await hive.call('report', dayKey())
  queenLine = typeof md === 'string' ? (md.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) || '').replace(/[*_`]/g, '') : ''
  renderHive()
}
async function boot() {
  S = await hive.call('init')
  takeBees(S, S)
  queenBusy = !!S.queenBusy
  addSkins(S.skins); setSkin(S.settings.skin)
  buildHive(); buildDash()
  let last = ''          // the chat that was in front when the window closed
  try { last = localStorage.getItem('last-bee') || '' } catch {}
  if (chatById(last)) openBee(last); else show('hive')
  loadQueenLine()
  hive.on('agents', d => {
    takeBees(S, d)
    for (const k of [...frames.keys()]) if (!chatById(k)) dropFrame(k)
    beeTabs = beeTabs.filter(chatById)
    renderSide(); renderHive(); renderRoomMeta(); renderBee(); renderProject(); renderActivity(); renderAutos(); renderTasks()
    if (view === 'dash') { renderDash(); loadDashSoon() }
    if (view === 'memory' && !memEdit) renderGarden()
    loadOutputsSoon()
  })
  hive.on('tasks', x => { S.tasks = x; renderTasks(); renderBee() })
  hive.on('ideas', x => { S.ideas = x; renderSide(); renderTasks(); renderBee() })
  hive.on('autos', x => { S.autos = x; renderAutos(); renderBee(); renderSide() })
  hive.on('side', l => { S.side = l; renderChats() })
  hive.on('spaces', x => { S.spaces = x; renderProjects(); renderProject(); renderBee(); renderTasks() })
  hive.on('say', t => toast(t))
  hive.on('projects', p => { S.projects = p; renderProjects(); renderProject(); renderBee() })
  hive.on('ui-scale', v => { S.settings.uiScale = v; renderSettings() })
  hive.on('open-bee', id => openBee(id))
  hive.call('beeWanted').then(id => { if (id && chatById(id)) openBee(id) })
  hive.on('feed', f => { S.feed = f; renderActivity(); renderSide() })
  hive.on('spend', s => { S.spend = s; renderSide(); renderDash() })
  hive.on('report', r => { if (r.date === dayKey()) loadQueenLine(); if (r.date === dashDate) loadDash(); toast('Report ready') })
  hive.on('queen-busy', b => { queenBusy = b; renderHive(); renderDash() })
  hive.on('queen-error', m => toast('Queen: ' + m, 'err'))
  hive.on('night-busy', b => { if (G) { G.busy = b; if (!skillEdit && !memEdit) renderGarden() } })
  hive.on('garden-changed', () => { if ((view === 'skills' && !skillEdit) || (['memory', 'bee', 'project'].includes(view) && !memEdit)) loadGarden() })
  hive.on('show', v => (String(v).startsWith('room:') ? openRoom(v.slice(5), true) : show(v)))
  hive.on('edit-bee', id => { if (byId(id)) openHatch({ edit: id }) })
  hive.call('editWanted').then(id => { if (id && byId(id)) openHatch({ edit: id }) })
  bootRoom()
  window.addEventListener('focus', () => loadBranches())
  window.addEventListener('resize', debounce(() => { renderHive(); renderProject(); renderBee() }, 80))
  setInterval(() => { renderSide(); renderHive(); renderBee(); renderActivity(); renderAutos() }, 60000)          // "3 min ago", "next …"
}
dragWidth($('#side-grip'), 'side-w', x => x - $('#rail').offsetWidth, 220, 650)
$('#app').classList.toggle('slim', slim); sideSplit()
dragWidth($('#panel-grip'), 'panel-w', x => innerWidth - x, 300, 620, () => !(beeTab === 'browser' && Web.has(chatId)))
dragWidth($('#panel-grip'), 'web-w', x => innerWidth - x, 340, 1400, () => beeTab === 'browser' && Web.has(chatId))
boot()
