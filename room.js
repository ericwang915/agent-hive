// A group's chat: its log put together into what is shown. Whoever speaks has a face and a name once, however much they say in a row. The work that is handed out is one list,
// and what a bee reports goes under its task there instead of being a message of its own
'use strict'
const TALK_GAP = 10 * 60000                              // after this long the same speaker is introduced again
// The log → [{k: 'day', t} | {k: 'me', e, to} | {k: 'note', text, bad} | {k: 'say', who, name, color, t, parts: [{e} | {tasks: [{e, done}]}]}]
function talkOf(list) {
  const out = [], open = new Map(), day = t => new Date(t).toDateString()          // open: who was given work → what has no report yet
  let cur = null, today = ''
  const block = (e, who) => {
    if (!cur || cur.who !== who || e.t - cur.last > TALK_GAP) out.push(cur = { k: 'say', who, name: e.name, color: e.color, t: e.t, parts: [] })
    cur.last = e.t
    return cur
  }
  const said = name => { const b = out[out.length - 1]; return b && b.k === 'say' && b.name === name ? b.parts.map(p => (p.e ? p.e.text : '')).join(' ').toLowerCase() : '' }
  for (const e of list) {
    const owed = open.get(e.kind === 'squad-done' ? e.flow : e.kind === 'result' && !e.direct ? e.who : '')
    if (owed && owed.length) { owed.shift().done = e; cur = null; continue }
    const text = e.text || ''
    if (e.kind === 'system') {                           // what the chat shows by itself needs no line of its own
      if (text === 'Queen looked at the bees in the group') continue
      const last = out[out.length - 1], to = text.match(/^For (.+)$/), hand = text.match(/^(.+) → (.+)$/)
      if (to && last && last.k === 'me') { last.to = to[1]; continue }
      if (hand && said(hand[1]).includes('@' + hand[2].toLowerCase())) continue
    }
    if (day(e.t) !== today) { today = day(e.t); out.push({ k: 'day', t: e.t }); cur = null }
    if (e.kind === 'system' || e.kind === 'error') { out.push({ k: 'note', text, bad: e.kind === 'error' }); cur = null }
    else if (e.kind === 'dispatch' || e.kind === 'squad') {
      const key = e.kind === 'squad' ? e.flow : e.to, t = { e, done: null }, b = block(e, e.kind === 'squad' && e.by !== 'queen' ? '' : 'queen'), last = b.parts[b.parts.length - 1]
      if (last && last.tasks) last.tasks.push(t); else b.parts.push({ tasks: [t] })
      open.set(key, [...(open.get(key) || []), t])
    }
    else if (e.who === 'user') { out.push({ k: 'me', e, to: e.to && e.to.length && !text.includes('@') ? e.to.join(', ') : '' }); cur = null }
    else block(e, e.who).parts.push({ e })
  }
  return out
}
const spanOf = ms => { const m = Math.round(ms / 60000); return ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))}s` : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` }
// @names stand out in a text, but not in code or inside a tag (html and names both escaped)
function atHtml(html, names) {
  if (!names.length || !html.includes('@')) return html
  const re = new RegExp(`@(${[...names].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w-])`, 'gi')
  let code = 0
  return html.split(/(<[^>]+>)/).map((s, i) => { if (i % 2) { if (/^<(pre|code|a)\b/i.test(s)) code++; else if (/^<\/(pre|code|a)\b/i.test(s)) code--; return s } return code ? s : s.replace(re, '<span class="at">$&</span>') }).join('')
}

// ───────── Drawing it ─────────
const RLABEL = { DONE: 'Done', BLOCKED: 'Blocked', NEED_INPUT: 'Needs your call', ERROR: 'Error', STOPPED: 'Stopped', INTERRUPTED: 'Interrupted' }
const RTONE = { DONE: 'ok', BLOCKED: 'ask', NEED_INPUT: 'ask', ERROR: 'bad' }
const LONG = 900                                         // characters a message may have before it is cut
const SQ_MARK = { running: ['run', ' (working)'], done: ['ok', ' (done)'], changes: ['ask', ' (asked for changes)'], failed: ['bad', ' (failed)'] }
const roomIcon = (r, size = 20) => { const b = roomBees(r)[0]; return r.queen ? queenSvg(size) : b ? beeFace(b, size) : ICON.users }          // in a list, in the room of a small icon
const whoIs = (id, color) => byId(id) || { color: color || '#ccc' }
const roomNames = r => [...roomBees(r).map(a => a.name), ...squadList().map(s => s.name.replace(/\s+/g, '-')), 'all', ...(r.queen ? ['Queen'] : [])].map(esc)
const filesOf = (id, n) => (n ? `<button class="rlk" data-act="chat" data-id="${esc(id)}" title="Open the chat of the bee that changed them">${plural(n, 'file')} changed</button>` : '')
const squadRun = (r, flow) => (r.squads || []).find(x => x.flow === flow)
const chainHtml = steps => steps.map(s => { const k = SQ_MARK[s.state] || ['', '']; return `<button class="rlk ${k[0]}" data-act="chat" data-id="${esc(s.id)}" title="${esc(s.name)}${s.role ? ', ' + esc(s.role) : ''}${k[1]}${s.rounds > 1 ? `, ${s.rounds} rounds` : ''}">${s.state === 'done' ? ICON.check : s.state === 'running' ? '<i class="spin"></i>' : s.state === 'changes' ? ICON.undo : s.state === 'failed' ? ICON.x : ''}${esc(s.name)}</button>` }).join(`<span class="to">${ICON.caretR}</span>`)
// One task: who has it, what it is, how it stands, and below that what came back
function taskHtml(t, r) {
  const e = t.e, d = t.done, sq = e.kind === 'squad', id = sq ? e.flow : e.to, key = `${e.t}:${id}`, open = R.openTasks.has(key), run = sq && squadRun(r, e.flow), bee = sq ? null : byId(id), owed = r.pending.some(p => p.id === id)
  const busy = !d && (run || (owed && bee && bee.status === 'running' && bee.ctx && bee.ctx.room === r.id)), tone = d ? RTONE[d.status] || '' : ''
  const st = d ? `${d.status === 'DONE' ? ICON.check : ''}${d.status === 'DONE' ? spanOf(d.t - e.t) : RLABEL[d.status] || esc(d.status)}` : busy ? `<i class="spin"></i>${spanOf(Date.now() - e.t)}` : owed ? 'Waiting' : ''
  const text = d ? d.text || '' : '', steps = sq ? (d && d.steps) || (run && run.steps) || e.steps || [] : []
  return `<div class="job${open ? ' open' : ''}">
    <div class="job-h" role="button" tabindex="0" data-act="room-task" data-key="${esc(key)}" title="${open ? 'Show less' : 'Show the whole task and report'}">${sq ? `<span class="fi">${ICON.hive}</span>` : `<span class="fi">${beeFace(whoIs(id, e.toColor), 20, tone === 'bad' ? 'sad' : 'happy')}</span>`}<b>${esc(sq ? e.squad : e.toName)}</b><span class="what ell">${open ? '' : esc((e.text || '').split('\n')[0])}</span><span class="st ${tone}"${d ? ` title="${RLABEL[d.status] || ''} ${hm(d.t)}"` : ''}>${st}</span>${ICON.caret}</div>
    ${sq ? `<div class="rlinks">${chainHtml(steps)}</div>` : ''}
    ${open ? `<div class="full">${esc(e.text || '')}</div>` : ''}
    ${text ? `<div class="back${open ? ' md' : tone && tone !== 'ok' ? ' all' : ''}">${open ? atHtml(renderMd(text), roomNames(r)) : esc(text.replace(/[*`#]/g, ''))}</div>` : ''}
    ${sq && d && (d.notes || []).length && open ? `<div class="rlinks">${esc(d.notes.join(' · '))}</div>` : ''}
    ${open && !sq ? `<div class="rlinks">${filesOf(id, d && d.files)}<button class="rlk" data-act="chat" data-id="${esc(id)}">Open ${esc(e.toName)}'s chat</button></div>` : ''}</div>`
}
const roomSticker = (name, who) => `<div class="sticker" title="${esc(STICKER[name] ? STICKER[name][0] : '')}">${stickerSvg(name, who, 64)}</div>`
function sayHtml(e, r) {
  const text = e.text || '', long = text.length > LONG, key = `${e.t}:${e.who}`, open = R.openTasks.has(key), tone = RTONE[e.status]
  const foot = [e.kind === 'result' && e.status !== 'DONE' ? `<span class="st ${tone || ''}">${e.status === 'ERROR' ? 'Ended with an error' : RLABEL[e.status] || esc(e.status)}</span>` : '', filesOf(e.who, e.files), long ? `<button class="rlk" data-act="room-task" data-key="${esc(key)}">${open ? 'Show less' : 'Show all'}</button>` : ''].join('')
  return (text ? `<div class="md${long && !open ? ' cut' : ''}">${atHtml(e.md || (e.md = renderMd(text)), roomNames(r))}</div>` : '') + (e.sticker ? roomSticker(e.sticker, byId(e.who) || e.color) : '') + (foot ? `<div class="rlinks">${foot}</div>` : '')
}
function blockHtml(b, r) {
  if (b.k === 'day') return `<div class="rm-day">${dayText(b.t)}</div>`
  if (b.k === 'note') return `<div class="rm-note${b.bad ? ' bad' : ''}">${b.bad ? ICON.ask : ''}<span>${esc(b.text)}</span></div>`
  if (b.k === 'me') return `<div class="rm me"><time>${hm(b.e.t)}</time><div class="col">${b.e.text ? `<div class="bubble">${atHtml(esc(b.e.text), roomNames(r))}</div>` : ''}${b.e.sticker ? roomSticker(b.e.sticker) : ''}${b.to ? `<div class="for">To ${esc(b.to)}</div>` : ''}</div></div>`
  const parts = b.parts.map(p => (p.tasks ? `<div class="jobs">${p.tasks.map(t => taskHtml(t, r)).join('')}</div>` : sayHtml(p.e, r))).join('')
  if (!b.who) return `<div class="rm"><span class="av"></span><div class="col">${parts}</div></div>`
  return `<div class="rm"><span class="av">${b.who === 'queen' ? queenSvg(28) : beeFace(whoIs(b.who, b.color), 28)}</span><div class="col"><div class="nm">${b.who === 'queen' ? '<b>Queen</b>' : `<button data-act="chat" data-id="${esc(b.who)}" title="Open ${esc(b.name)}'s chat">${esc(b.name)}</button>`}<time>${hm(b.t)}</time></div>${parts}</div></div>`
}
const dayText = t => { const n = Math.round((new Date(dayKey() + 'T12:00') - new Date(dayKey(new Date(t)) + 'T12:00')) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) }
// An empty chat says what to do with it
const STARTERS = ['What is everyone doing?', 'What changed today, and what is not finished?', 'Split this up and get it done: ']
const emptyHtml = r => { const own = queens(r), bees = roomBees(r)
  return `<div class="room-empty"><span class="fs">${r.queen ? queenSvg(56) : bees.slice(0, 3).map(a => beeFace(a, 44)).join('')}</span><b>${r.queen ? 'Tell Queen what you want' : 'Talk to the group'}</b><span>${r.queen ? `She picks the bees, hands out the work and sums it up. Write <span class="at">@name</span> to speak to one of them yourself.` : 'A message goes to the bee it is about. Write <span class="at">@name</span> for one of them, or <span class="at">@all</span> for everyone.'}</span>${own ? `<div class="st-l">${STARTERS.map(s => `<button data-act="room-starter">${esc(s.trim())}</button>`).join('')}</div>` : ''}</div>` }
const workText = l => (l.length === 1 ? `${l[0].name} is working…` : l.length === 2 ? `${l[0].name} and ${l[1].name} are working…` : `${l.length} bees are working…`)

// Only what is different is drawn again: every block keeps its own element
function paintTalk() {
  const box = $('#room-list'), r = curRoom(), list = (r && R.entries[r.id]) || []
  if (!box || !r) return
  R.blocks = talkOf(list)
  const html = R.blocks.length ? R.blocks.map(b => blockHtml(b, r)) : [emptyHtml(r)]
  while (box.children.length > html.length) box.lastChild.remove()
  html.forEach((h, i) => setHtml(box.children[i] || box.appendChild(document.createElement('div')), h))
}
// Work that is going on: its lines show how long it has been, and the bees no line stands for are named at the end
function paintLive() {
  const r = curRoom(), box = $('#room-list'), think = $('#room-think')
  if (!r || !box || !think) return
  const on = new Set()
  ;(R.blocks || []).forEach((b, i) => {
    const wait = (b.parts || []).flatMap(p => p.tasks || []).filter(t => !t.done)
    if (!wait.length) return
    if (box.children[i]) setHtml(box.children[i], blockHtml(b, r))
    for (const t of wait) if (t.e.kind === 'squad') ((squadRun(r, t.e.flow) || {}).steps || []).forEach(s => on.add(s.id)); else on.add(t.e.to)
  })
  const busy = roomBusy(r).filter(a => !on.has(a.id)), was = think.hidden
  const line = r.status === 'running' ? [queenSvg(28, 'happy', 'running'), 'Queen is thinking…'] : r.routing ? ['', 'Picking who this is for…'] : busy.length ? [busy.slice(0, 3).map(a => beeFace(a, busy.length > 1 ? 20 : 28)).join(''), workText(busy)] : null
  think.hidden = !line
  if (line) setHtml(think, `<span class="av">${line[0]}</span><span class="tw">${esc(line[1])}</span>`)
  if (was && line) { const tl = $('#room-tl'); tl.scrollTop = tl.scrollHeight }
}
const nearEnd = tl => tl.scrollHeight - tl.scrollTop - tl.clientHeight < 140
function renderRoom(scroll) {
  const tl = $('#room-tl')
  if (!tl || !curRoom()) return
  const stick = scroll || nearEnd(tl)
  paintTalk(); renderRoomMeta()
  if (stick) tl.scrollTop = tl.scrollHeight
}
function addRoomEntry({ room, entry }) {
  const list = R.entries[room]
  if (list) { list.push(entry); if (list.length > 500) list.shift() }
  if (!R.open || R.cur !== room) { if (entry.who !== 'user' && entry.kind !== 'system') R.unread[room] = (R.unread[room] || 0) + 1; return renderRooms() }
  if (list) renderRoom(entry.who === 'user')
}
const taskToggle = key => { R.openTasks.has(key) ? R.openTasks.delete(key) : R.openTasks.add(key); paintTalk() }

// ───────── Its head, its message box, and what waits for an OK ─────────
function buildRoom() {
  $('#room').innerHTML = `
  <div class="room-head"><span id="room-bee"></span><div class="grow"><b class="ell" id="room-name"></b><div class="sub ell" id="room-sub"></div></div><div id="room-bees"></div>
    <button class="ib" data-act="room-more" title="More">${ICON.more}</button><button class="ib" data-act="room-wide" id="room-widebtn"></button><button class="ib" data-act="room-toggle" title="Close ⌘J">${ICON.x}</button></div>
  <div class="room-tl" id="room-tl"><div id="room-list"></div><div id="room-think" class="rm rm-think" hidden></div></div>
  <div id="room-cards"></div>
  <div class="room-compose"><div id="room-at" hidden></div><div id="room-stickers" hidden>${stickersHtml()}</div><textarea id="room-input" rows="1" spellcheck="false"></textarea>
    <div class="row"><button class="ib" data-act="room-mention" title="Mention a bee">${ICON.at}</button><button class="ib" id="room-stick" data-act="room-stickers" title="Stickers">${ICON.smile}</button><span class="grow"></span><button id="room-send"></button></div></div>`
  const input = $('#room-input')
  input.addEventListener('input', () => { growRoom(); updAt() })
  input.addEventListener('keydown', e => {
    if (e.isComposing) return
    if (!$('#room-at').hidden) {
      if (e.key === 'ArrowDown') { e.preventDefault(); atSel = (atSel + 1) % atList.length; return renderAt() }
      if (e.key === 'ArrowUp') { e.preventDefault(); atSel = (atSel + atList.length - 1) % atList.length; return renderAt() }
      if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); return pickAt(atSel) }
      if (e.key === 'Escape') { e.stopPropagation(); return void ($('#room-at').hidden = true) }
    }
    if (e.key === 'Enter' && onEnter(e, S.settings.enterLine)) sendRoom()
  })
  $('#room-send').addEventListener('click', e => (e.currentTarget.classList.contains('stop') ? ACT['room-stop']() : sendRoom()))
  $('.room-compose').addEventListener('mousedown', e => { if (!e.target.closest('button, textarea, #room-at, #room-stickers')) { e.preventDefault(); input.focus() } })
  input.addEventListener('focus', () => { $('#room-stickers').hidden = true })
  growRoom()
}
function growRoom() {
  const input = $('#room-input')
  if (R.cur) input.value.trim() ? keep('text:room:' + R.cur, input.value) : dropText('room:' + R.cur)          // each group keeps what was being written to it
  input.style.height = 'auto'; input.style.height = Math.min(200, input.scrollHeight) + 'px'; input.style.overflowY = input.scrollHeight > 200 ? 'auto' : 'hidden'
  roomSendBtn()
}
const roomAtWork = r => !!r && (r.status === 'running' || r.pending.length > 0 || roomBusy(r).length > 0 || !!r.routing || (r.squads || []).length > 0)
// As in a bee's chat: it sends, and stops the work while there is nothing to send
function roomSendBtn() {
  const b = $('#room-send'), text = $('#room-input').value.trim(), stop = !text && roomAtWork(curRoom())
  b.classList.toggle('stop', stop); b.disabled = !text && !stop; b.title = stop ? 'Stop what this group is working on' : 'Send'
  setHtml(b, stop ? ICON.stop : ICON.send)
}
async function sendRoom() {
  const input = $('#room-input'), text = input.value.trim(), id = R.cur
  if (!text || !id || !await call('roomSend', id, text)) return
  dropText('room:' + id)
  if (R.cur === id) { input.value = ''; $('#room-at').hidden = true; growRoom() }
}
// Words put where the cursor is, as if they were typed
function typeRoom(text) {
  const input = $('#room-input'), at = input.selectionStart, before = input.value.slice(0, at)
  input.focus(); input.setRangeText((before && !/\s$/.test(before) && text[0] === '@' ? ' ' : '') + text, at, input.selectionEnd, 'end')
  growRoom(); updAt()
}
// How full a session is, once that is worth knowing: " · 42% full"
const ctxPct = c => (c && c.used && c.window ? Math.round(c.used / c.window * 100) : 0)
const ctxNote = (c, lead = '') => (ctxPct(c) >= 20 ? `${lead}${ctxPct(c)}% full` : '')
function roomLine(r, bees) {
  const busy = roomBusy(r), pend = r.pending
  if (r.queen && !r.installed) return 'Queen needs an agent CLI installed'
  if (r.status === 'running') return 'Queen is thinking…'
  if (pend.length) return `Waiting for ${pend.map(p => p.name).join(', ')}`
  if ((r.squads || []).length) return `${r.squads.map(q => q.name).join(', ')} at work`
  if (busy.length) return `${busy.map(a => a.name).join(', ')} at work`
  return (queens(r) ? (bees.length ? `Leads ${bees.length === 1 ? 'your bee' : `all ${bees.length} bees`}` : 'No bees yet; she can hatch some') : plural(bees.length, 'bee') + (r.queen ? ', led by Queen' : '')) + ctxNote(r.context, ' · ')
}
// Who is in it: a few faces, each with what the bee is doing; the rest are behind a number
function facesHtml(r, bees) {
  const own = queens(r), n = R.wide ? 8 : 4, show = bees.length > n ? bees.slice(0, n - 1) : bees, task = id => (r.pending.find(p => p.id === id) || {}).task
  return show.map(a => `<button class="fc" data-act="chat" data-id="${a.id}" title="${esc(`${a.name} · ${STATUS[a.status] || a.status}${ctxNote(a.context, ' · ')}${task(a.id) ? '\n' + String(task(a.id)).slice(0, 200) : ''}`)}">${beeFace(a, 22)}${(a.approvals || []).length || (a.asks || []).length ? '<i class="ask"></i>' : a.status === 'running' ? '<i class="run"></i>' : ''}</button>`).join('')
    + (bees.length > n ? `<button class="fc n" data-act="room-who" title="Everyone in it">+${bees.length - show.length}</button>` : '')
    + (own ? (bees.length ? '' : '<button class="btn sm" data-act="hatch">New bee</button>') : `<button class="fc n" data-act="group-edit" title="Add or remove bees">${ICON.plus}</button>`)
}
const askActs = (attrs, yes, no) => `<div class="acts"><button class="btn sm primary" ${attrs} data-ok="1">${yes}</button><button class="btn sm" ${attrs}>${no}</button></div>`
function roomAskHtml(r, k) {
  const d = k.data, attrs = `data-act="room-ask" data-id="${k.id}"`
  if (k.kind === 'plan') return `<div class="ask-card"><div class="ttl">Queen's plan</div>${d.note ? `<div class="kv">${esc(d.note)}</div>` : ''}<div class="plan">${d.steps.map(s => { const a = roomBees(r).find(x => x.name.toLowerCase() === s.bee.toLowerCase()); return `<div><span class="fi">${a ? beeFace(a, 20) : ICON.hive}</span><b>${esc(s.bee)}</b><span>${esc(s.task)}</span></div>` }).join('')}</div>${askActs(attrs, 'Approve', 'Decline')}</div>`
  return `<div class="ask-card"><div class="ttl">Queen wants to hatch ${esc(d.name)}</div><div class="kv">${[eng(d.engine).label, tilde(d.workspace, S.home), d.isolate && 'Own branch', 'Allow all'].filter(Boolean).map(esc).join(' · ')}${d.why ? `<br>${esc(d.why)}` : ''}</div>${askActs(attrs, 'Approve', 'Decline')}</div>`
}
const roomApproveHtml = (a, x) => { const b = `data-act="room-approve" data-bee="${a.id}" data-id="${x.id}"`
  return `<div class="ask-card"><div class="ttl">${esc(a.name)} wants to use ${esc(x.tool)}${x.desc ? ` <span>· ${esc(x.desc)}</span>` : ''}</div><pre>${esc(x.input)}</pre><div class="acts"><button class="btn sm primary" ${b} data-ok="1">Allow</button>${x.once ? '' : `<button class="btn sm" ${b} data-ok="1" data-always="1">Always allow ${esc(x.tool)}</button>`}<button class="btn sm danger" ${b}>Deny</button></div></div>` }
function renderRoomMeta() {
  renderRooms()
  const r = curRoom()
  if (!r || !$('#room-tl') || !R.open) return
  const bees = roomBees(r), tl = $('#room-tl'), stick = nearEnd(tl)
  setHtml($('#room-bee'), roomPic(r, true))
  $('#room-name').textContent = r.name; $('#room-name').title = queens(r) ? '' : 'Double-click to rename'
  $('#room-sub').textContent = roomLine(r, bees)
  $('#room-input').placeholder = r.queen ? 'Tell Queen what you want, @ for one bee' : 'Message the group, @ for one bee'
  setHtml($('#room-bees'), facesHtml(r, bees))
  setHtml($('#room-cards'), [...(r.asks || []).map(k => roomAskHtml(r, k)), ...bees.flatMap(a => (a.approvals || []).map(x => roomApproveHtml(a, x)))].join(''))
  roomSendBtn(); paintLive()
  if (stick) tl.scrollTop = tl.scrollHeight          // a question above the message box does not push the last words out of sight
}
if (typeof module !== 'undefined') module.exports = { talkOf, atHtml, spanOf }
