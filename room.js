// A group's chat: its log put together into what is shown. Whoever speaks has a face and a name once, however much they say in a row. The work that is handed out is one list,
// and what a bee reports goes under its task there instead of being a message of its own
'use strict'
const TALK_GAP = 10 * 60000                              // after this long the same speaker is introduced again
// The log → [{k: 'day', t} | {k: 'cut', text} | {k: 'me', e, to} | {k: 'note', text, bad} | {k: 'say', who, name, color, t, re, parts: [{e} | {tasks: [{e, done, off}]}]}]
// off: the group was stopped, or a new conversation began, before a report came
// re: what it answers, when that is not simply the message above it
function talkOf(list) {
  const out = [], open = new Map(), asked = new Map(), day = t => new Date(t).toDateString()          // open: who was given work → what has no report yet; asked: when a message was sent → its block
  let cur = null, today = '', mine = 0
  const block = (e, who) => {
    if (!cur || cur.who !== who || e.t - cur.last > TALK_GAP || e.ms !== undefined) out.push(cur = { k: 'say', who, name: e.name, color: e.color, t: e.t, parts: [] })
    cur.last = e.t
    return cur
  }
  const said = name => { const b = out[out.length - 1]; return b && b.k === 'say' && b.name === name ? b.parts.map(p => (p.e ? p.e.text : '')).join(' ').toLowerCase() : '' }
  for (const e of list) {
    const owed = open.get(e.kind === 'squad-done' ? e.flow : e.kind === 'result' && !e.direct ? e.who : '')
    if (owed && owed.length) { owed.shift().done = e; cur = null; continue }
    const text = e.text || ''
    if (e.kind === 'system') {                           // what the chat shows by itself needs no line of its own
      if (e.stop || e.cut || /^Stopped( \d+ bees?)?$/.test(text)) { for (const l of open.values()) for (const t of l) t.off = true; open.clear() }
      if (text === 'Queen looked at the bees in the group') continue
      const last = out[out.length - 1], to = text.match(/^For (.+)$/), hand = text.match(/^(.+) → (.+)$/), whose = e.ask ? asked.get(e.ask) : last
      if (to && whose && whose.k === 'me') { whose.to = to[1]; continue }
      if (hand && said(hand[1]).includes('@' + hand[2].toLowerCase())) continue
    }
    if (day(e.t) !== today) { today = day(e.t); out.push({ k: 'day', t: e.t }); cur = null }
    if (e.cut) { out.push({ k: 'cut', text }); cur = null }
    else if (e.kind === 'system' || e.kind === 'error') { out.push({ k: 'note', text, bad: e.kind === 'error' }); cur = null }
    else if (e.kind === 'dispatch' || e.kind === 'squad') {
      const key = e.kind === 'squad' ? e.flow : e.to, t = { e, done: null }, b = block(e, e.kind === 'squad' && e.by !== 'queen' ? '' : 'queen'), last = b.parts[b.parts.length - 1]
      if (last && last.tasks) last.tasks.push(t); else b.parts.push({ tasks: [t] })
      open.set(key, [...(open.get(key) || []), t])
    }
    else if (e.who === 'user') { const b = { k: 'me', e, to: e.to && e.to.length && !text.includes('@') ? e.to.join(', ') : '' }; out.push(b); asked.set(mine = e.t, b); cur = null }
    else { const b = block(e, e.who); if (e.q && !b.parts.length && (e.q.who !== 'user' || e.q.t !== mine)) b.re = e.q; b.parts.push({ e }) }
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
const LONG = 1600                                        // characters a message may have before it is cut
const SQ_MARK = { running: ['run', ' (working)'], done: ['ok', ' (done)'], changes: ['ask', ' (asked for changes)'], failed: ['bad', ' (failed)'] }
const roomIcon = (r, size = 20) => { const b = roomBees(r)[0]; return r.queen ? queenSvg(size) : b ? beeFace(b, size) : ICON.users }          // in a list, in the room of a small icon
const whoIs = (id, color) => byId(id) || { color: color || '#ccc' }
const roomNames = r => [...roomBees(r).map(a => a.name), ...squadList().map(s => s.name.replace(/\s+/g, '-')), 'all', 'everyone', ...(r.queen ? ['Queen'] : [])].map(esc)
const filesOf = (id, n) => (n ? `<button class="rlk" data-act="chat" data-id="${esc(id)}" title="Open the chat of the bee that changed them">${plural(n, 'file')} changed</button>` : '')
const squadRun = (r, flow) => (r.squads || []).find(x => x.flow === flow)
const chainHtml = steps => steps.map(s => { const k = SQ_MARK[s.state] || ['', '']; return `<button class="rlk ${k[0]}" data-act="chat" data-id="${esc(s.id)}" title="${esc(s.name)}${s.role ? ', ' + esc(s.role) : ''}${k[1]}${s.rounds > 1 ? `, ${s.rounds} rounds` : ''}">${s.state === 'done' ? ICON.check : s.state === 'running' ? '<i class="spin"></i>' : s.state === 'changes' ? ICON.undo : s.state === 'failed' ? ICON.x : ''}${esc(s.name)}</button>` }).join(`<span class="to">${ICON.caretR}</span>`)
// The CLI a bee answered with, beside its name: in one group there can be several
const cliMark = (id, model) => { const e = eng(id); return e && id ? `<span class="cli" title="${esc([e.label || id, model && modelName(e, model)].filter(Boolean).join(' · '))}">${engineIcon(e.id ? e : { id, label: id }, 13)}</span>` : '' }

// ── What it did on the way ──
// Lines as in its own chat (doing.js); what it said meanwhile stands between them
function stepsHtml(list) {
  const bad = new Set(list.filter(e => e.role === 'out' && (e.bad || /^\s*(<tool_use_error>|Error:|Exit code [1-9])/.test(e.text || ''))).map(e => e.tid))
  const rows = list.map(e => {
    if (e.role === 'tool') { const w = isHelper(e) ? { icon: 'users', kind: 'helper', did: 'Sent a helper:', now: '1', what: String(inputOf(e).description || e.desc || '').split('\n')[0].slice(0, 200) } : doing(e); return `<div class="stp${e.tid && bad.has(e.tid) ? ' bad' : ''}">${cellOf(w.kind, w.icon)}<span class="ell">${esc(w.did)}${whatHtml({ ...w, file: '' })}</span>${e.tid && bad.has(e.tid) ? '<span class="bad1">failed</span>' : ''}</div>` }
    if (e.role === 'think') return `<div class="stp">${cellOf('think', 'think')}<span class="ell">${e.ms ? `Thought for ${fmtDur(e.ms)}` : 'Thought it over'}</span></div>`
    return e.role === 'assistant' ? `<div class="stp say">${esc(String(e.text || '').replace(/[*`#]/g, '').trim().slice(0, 600))}</div>` : ''
  }).filter(Boolean)
  return rows.join('') || '<div class="stp say">Nothing kept of this one</div>'
}
// The steps of an answer are fetched when they are unfolded. The last thing it said is the answer itself
function foldSteps(key, chat, from, to) {
  if (R.openTasks.has(key)) R.openTasks.delete(key)
  else {
    R.openTasks.add(key)
    const r = curRoom()
    if (!R.steps[key] && r && to) hive.call('roomSteps', r.id, chat, from, to).then(l => { l = Array.isArray(l) ? l : []; const at = l.map(e => e.role).lastIndexOf('assistant'); if (at >= 0) l.splice(at, 1); R.steps[key] = l; paintTalk() })
  }
  paintTalk(); paintLive()
}
const spentHtml = e => {
  if (e.ms === undefined || (!e.steps && e.ms < 10000)) return ''
  const key = `steps:${e.chat}:${e.from}`, open = R.openTasks.has(key), text = `Worked for ${fmtDur(Math.max(1000, e.ms))}${e.steps ? ` · ${plural(e.steps, 'step')}` : ''}`
  return e.steps ? `<button class="spent${open ? ' open' : ''}" data-act="room-steps" data-key="${esc(key)}" data-chat="${esc(e.chat)}" data-from="${e.from}" data-to="${e.t}" title="${open ? 'Hide' : 'Show'} what it did">${text}${ICON.caretR}</button>` : `<span class="spent">${text}</span>`
}
const openSteps = e => { const key = `steps:${e.chat}:${e.from}`; return e.steps && R.openTasks.has(key) ? `<div class="stps">${R.steps[key] ? stepsHtml(R.steps[key]) : '<div class="stp say">Loading…</div>'}</div>` : '' }
// A line over an answer that stands away from what it answers; a click goes there
const quoteHtml = q => `<button class="rq ell" data-act="room-jump" data-t="${q.t}" title="Go to that message">${ICON.quote}<b>${esc(q.who === 'user' ? 'You' : q.name)}</b><span class="ell">${esc(String(q.text || '').replace(/[*`#]/g, '') || '…')}</span></button>`

// One task: who has it, what it is, how it stands, and below that what came back
function taskHtml(t, r) {
  const e = t.e, d = t.done || (t.off ? { off: true, status: 'STOPPED' } : null), sq = e.kind === 'squad', id = sq ? e.flow : e.to, key = `${e.t}:${id}`, open = R.openTasks.has(key), run = sq && !d && squadRun(r, e.flow), bee = sq ? null : byId(id), seat = bee && seatHere(r, id), owed = !d && r.pending.some(p => p.id === id)
  const at = !d && owed && [seat, bee].find(c => c && c.status === 'running' && c.ctx && c.ctx.room === r.id), busy = !d && (run || at), tone = d ? RTONE[d.status] || '' : ''
  const st = d ? `${d.status === 'DONE' ? ICON.check : ''}${d.status === 'DONE' ? spanOf(d.t - e.t) : RLABEL[d.status] || esc(d.status)}` : busy ? `<i class="spin"></i><span data-since="${e.t}"></span>` : owed ? esc(stateOf(seat || bee) || 'Waiting') : ''
  const text = d && d.text !== RLABEL[d.status] ? d.text || '' : '', steps = sq ? (d && d.steps) || (run && run.steps) || e.steps || [] : []
  return `<div class="job${open ? ' open' : ''}">
    <div class="job-h" role="button" tabindex="0" data-act="room-task" data-key="${esc(key)}" title="${open ? 'Show less' : 'Show the whole task and report'}">${sq ? `<span class="fi">${ICON.hive}</span>` : `<span class="fi">${beeFace(whoIs(id, e.toColor), 20, tone === 'bad' ? 'sad' : 'happy')}</span>`}<b>${esc(sq ? e.squad : e.toName)}</b><span class="what ell">${open ? '' : esc((e.text || '').split('\n')[0])}</span><span class="st ${tone}"${d && !d.off ? ` title="${RLABEL[d.status] || ''} ${hm(d.t)}"` : ''}>${st}</span>${ICON.caret}</div>
    ${sq ? `<div class="rlinks">${chainHtml(steps)}</div>` : ''}
    ${at && at.bee ? `<div class="now">${nowHtml(at)}</div>` : ''}
    ${open ? `<div class="full">${esc(e.text || '')}</div>` : ''}
    ${open && d && spentHtml(d) ? `<div class="rlinks">${spentHtml(d)}</div>${openSteps(d)}` : ''}
    ${text ? `<div class="back${open ? ' md' : tone && tone !== 'ok' ? ' all' : ''}">${open ? atHtml(renderMd(text), roomNames(r)) : esc(text.replace(/[*`#]/g, ''))}</div>` : ''}
    ${sq && d && (d.notes || []).length && open ? `<div class="rlinks">${esc(d.notes.join(' · '))}</div>` : ''}
    ${open && !sq ? `<div class="rlinks">${filesOf((d && d.chat) || id, d && d.files)}<button class="rlk" data-act="chat" data-id="${esc((d && d.chat && chatById(d.chat) && d.chat) || (seat || {}).id || id)}">Open ${esc(e.toName)}'s chat</button></div>` : ''}</div>`
}
const roomSticker = (name, who) => `<div class="sticker" title="${esc(STICKER[name] ? STICKER[name][0] : '')}">${stickerSvg(name, who, 64)}</div>`
const isPic = p => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(p)
const attHtml = list => (list && list.length ? `<div class="ratt">${list.map(f => `<button data-act="room-file" data-p="${esc(f.path)}" title="${esc(f.name)}"${isPic(f.path) ? ' class="pic1"' : ''}>${isPic(f.path) ? `<img src="${esc(fileUrl(f.path))}" alt="${esc(f.name)}">` : `${ICON.doc}<span class="ell">${esc(f.name)}</span>`}</button>`).join('')}</div>` : '')
function sayHtml(e, r) {
  const text = e.text || '', long = text.length > LONG, key = `${e.t}:${e.who}`, open = R.openTasks.has(key), tone = RTONE[e.status], err = e.err ? gentle(e.err) : ''
  const foot = [e.kind === 'result' && e.status !== 'DONE' ? `<span class="st ${tone || ''}"${e.err ? ` title="${esc(e.err)}"` : ''}>${e.status === 'ERROR' ? esc(err ? err[0].toUpperCase() + err.slice(1) : 'Ended with an error') : RLABEL[e.status] || esc(e.status)}</span>` : '', filesOf(e.chat && chatById(e.chat) ? e.chat : e.who, e.files), long ? `<button class="rlk" data-act="room-task" data-key="${esc(key)}">${open ? 'Show less' : 'Show all'}</button>` : ''].join('')
  const none = e.kind === 'result' && e.ms !== undefined && !text && !e.sticker && e.status === 'DONE' ? '<div class="rlinks">Ended without a reply</div>' : ''
  return openSteps(e) + (text ? `<div class="md${long && !open ? ' cut' : ''}">${atHtml(e.md || (e.md = renderMd(text)), roomNames(r))}</div>` : none) + (e.sticker ? roomSticker(e.sticker, byId(e.who) || e.color) : '') + (foot ? `<div class="rlinks">${foot}</div>` : '')
}
// What can be done with a message, when the pointer is on it
const msgActs = (e, r) => { const c = e.who !== 'queen' && e.who !== 'user' && ((e.chat && chatById(e.chat) && e.chat) || ((seatHere(r, e.who) || byId(e.who) || {}).id)), at = `data-t="${e.t}" data-who="${esc(e.who)}"`
  return `<span class="acts1">${e.who === 'user' || (e.who !== 'queen' && !roomBees(r).some(a => a.id === e.who)) ? '' : `<button class="ib" data-act="room-re" ${at} title="Reply">${ICON.undo}</button>`}<button class="ib" data-act="room-copy" ${at} title="Copy">${ICON.copy}</button>${c ? `<button class="ib" data-act="chat" data-id="${esc(c)}" title="Open ${esc(e.name)}'s side of it">${ICON.window}</button>` : ''}</span>` }
function blockHtml(b, r) {
  if (b.k === 'day') return `<div class="rm-day">${dayText(b.t)}</div>`
  if (b.k === 'cut') return `<div class="rm-day" title="${esc(b.text)}">New conversation</div>`
  if (b.k === 'note') return `<div class="rm-note${b.bad ? ' bad' : ''}">${b.bad ? ICON.ask : ''}<span>${esc(b.text)}</span></div>`
  if (b.k === 'me') return `<div class="rm me" data-ts="${b.e.t}">${b.e.text ? msgActs(b.e, r) : ''}<time>${hm(b.e.t)}</time><div class="col">${b.e.re ? quoteHtml(b.e.re) : ''}${attHtml(b.e.att)}${b.e.text ? `<div class="bubble">${atHtml(esc(b.e.text), roomNames(r))}</div>` : ''}${b.e.sticker ? roomSticker(b.e.sticker) : ''}${b.to ? `<div class="for">To ${esc(b.to)}</div>` : ''}</div></div>`
  const parts = b.parts.map(p => (p.tasks ? `<div class="jobs">${p.tasks.map(t => taskHtml(t, r)).join('')}</div>` : sayHtml(p.e, r))).join(''), last = (b.parts.filter(p => p.e).pop() || {}).e, e = (b.parts[0] || {}).e || {}
  if (!b.who) return `<div class="rm"><span class="av"></span><div class="col">${parts}</div></div>`
  return `<div class="rm" data-ts="${b.parts.map(p => (p.e ? p.e.t : '')).join(' ').trim()}"><span class="av">${b.who === 'queen' ? queenSvg(28) : beeFace(whoIs(b.who, b.color), 28, last && last.status === 'ERROR' ? 'sad' : 'happy')}</span><div class="col">${b.re ? quoteHtml(b.re) : ''}<div class="nm">${b.who === 'queen' ? '<b>Queen</b>' : `<button data-act="chat" data-id="${esc((e.chat && chatById(e.chat) && e.chat) || b.who)}" title="Open ${esc(b.name)}'s chat">${esc(b.name)}</button>${cliMark(e.on, e.model)}`}<time>${hm(b.t)}</time>${spentHtml(e)}${last ? msgActs(last, r) : ''}</div>${parts}</div></div>`
}
const dayText = t => { const n = Math.round((new Date(dayKey() + 'T12:00') - new Date(dayKey(new Date(t)) + 'T12:00')) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) }
// An empty chat says what to do with it
const emptyHtml = r => { const own = queens(r), bees = roomBees(r)
  return `<div class="room-empty"><span class="fs">${r.queen ? queenSvg(56) : bees.slice(0, 5).map(a => beeFace(a, 44)).join('')}</span><b>${r.queen ? 'Tell Queen what you want' : 'Talk to the group'}</b><span>${own ? esc(COURT.queen.what('Queen')) : r.queen ? `She picks the bees, hands out the work and sums it up. Write <span class="at">@name</span> to speak to one of them yourself.` : bees.length > 1 ? 'Everyone asked answers at the same time, each in a conversation of its own. Write <span class="at">@name</span> for one of them; a message without a name goes to the bee it is about.' : 'It answers here, apart from its other chats.'}</span>${own ? `${courtCan('queen')}<div class="st-l">${COURT.queen.ask.map(s => `<button data-act="room-starter">${esc(s.trim())}</button>`).join('')}</div>` : bees.length > 1 ? `<div class="ats">${bees.slice(0, 8).map(a => `<button data-act="room-name" data-n="${esc(a.name)}">${beeFace(a, 18)}@${esc(a.name)}</button>`).join('')}<button data-act="room-name" data-n="all">${ICON.users}@all</button></div>` : ''}</div>` }

// ── Who is at it ──
const seatsHere = r => (S.chats || []).filter(c => c.kind === 'room' && c.room === r.id), seatHere = (r, id) => seatsHere(r).find(c => c.bee === id)
// How it stands with a bee that is not simply working; '' when there is nothing to say
function stateOf(c) {
  if (!c) return ''
  if ((c.approvals || []).length) return 'Needs your OK'
  if ((c.asks || []).length) return 'Has a question for you'
  if (c.status === 'paused') return 'Paused'
  if (c.status === 'sleeping') return 'Asleep, goes on by itself'
  if (c.limit && c.limit.until) return `Usage limit · ${c.limit.auto ? `goes on ${midText(new Date(c.limit.until))}` : 'waits for you'}`
  if (c.again > Date.now() - 60000 && c.status === 'idle') return 'Could not get through, tries again'
  return c.status !== 'running' && (c.queue || []).length ? 'Waits for its turn' : ''
}
const atIt = c => c.status === 'running' || !!stateOf(c)
// The step it is at: the tool that is running, else the last one that did; or that it writes by now. With the steps unfolded above it, what is done stands there already
const running = list => { const t = [...list].reverse().find(x => x.role === 'tool'); return t && t.tid && !list.some(x => x.role === 'out' && x.tid === t.tid) ? t : null }
function nowHtml(c, open) {
  const list = R.live[c.id] || [], on = running(list), t = on || (!open && list.length && list[list.length - 1].role !== 'think' && [...list].reverse().find(x => x.role === 'tool'))
  const w = R.writing[c.id] ? { kind: 'edit', icon: 'edit', now: 'Writing its answer', what: '' } : !t ? { kind: 'think', icon: 'think', now: 'Thinking', what: '' } : isHelper(t) ? { kind: 'helper', icon: 'users', now: 'A helper is at it:', did: 'A helper was at it:', what: String(t.desc || '').split('\n')[0] } : doing(t), say = on || !t || R.writing[c.id] ? w.now : w.did
  return `${cellOf(w.kind, w.icon)}<span class="ell"><span class="sweep">${esc(say || w.what)}</span>${say ? whatHtml({ ...w, file: '' }) : ''}</span>`
}
function liveHtml(c, r, last) {
  const b = byId(c.bee) || c, q = (c.ctx || {}).q, run = c.status === 'running', wait = stateOf(c), key = `live:${c.id}`, open = R.openTasks.has(key), list = R.live[c.id] || [], n = list.filter(e => e.role === 'tool').length, more = (c.queue || []).filter(x => x.room).length
  const line = wait && wait !== 'Waits for its turn' ? wait : run ? `Working for <span data-since="${c.runStart || Date.now()}"></span>${n ? ` · ${plural(n, 'step')}` : ''}` : wait
  return `<div class="rm live"><span class="av">${beeFace(b, 28, run || !wait ? 'happy' : c.status === 'sleeping' || c.limit ? 'sleep' : 'happy')}</span><div class="col">${q && (q.who !== 'user' || q.t !== last) ? quoteHtml(q) : ''}<div class="nm"><button data-act="chat" data-id="${esc(c.id)}" title="Open ${esc(b.name)}'s side of it">${esc(b.name)}</button>${cliMark(c.engine, c.model)}${n ? `<button class="spent${open ? ' open' : ''}" data-act="room-steps" data-key="${key}" data-chat="${esc(c.id)}" title="${open ? 'Hide' : 'Show'} what it did so far">${line}${ICON.caretR}</button>` : `<span class="spent">${line}</span>`}${more && run ? `<span class="spent">${plural(more, 'message')} waiting</span>` : ''}<span class="grow"></span><button class="ib stop1" data-act="room-stop1" data-id="${esc(b.id)}" title="Stop ${esc(b.name)}">${ICON.stop}</button></div>${open && n ? `<div class="stps">${stepsHtml(list.filter(e => e !== running(list)))}</div>` : ''}${run && !wait ? `<div class="stp now">${nowHtml(c, open && n)}</div>` : ''}</div></div>`
}
// Steps as they come in, for the bees of the groups. What a round did before this window looked is fetched once
function addStep(id, e) {
  const c = chatById(id)
  if (!c || c.kind !== 'room') return
  if (e.role === 'user') { R.live[id] = []; R.whole.add(id) }
  else if (['tool', 'out', 'think', 'assistant'].includes(e.role) && !e.by) (R.live[id] = R.live[id] || []).push(e)
  else return
  const r = curRoom()
  if (r && R.open && c.room === r.id) paintLive()
}
function addWriting({ id, end, text }) {
  const on = !end && !!text, c = on !== !!R.writing[id] && chatById(id)
  if (!c || c.kind !== 'room') return
  R.writing[id] = on
  if (R.open && R.cur === c.room) paintLive()
}
function catchUp(r) {
  for (const c of seatsHere(r)) if (c.status === 'running' && !R.whole.has(c.id)) {
    R.whole.add(c.id); R.live[c.id] = R.live[c.id] || []
    hive.call('roomSteps', r.id, c.id, c.runStart || 0, 0).then(l => {
      if (!Array.isArray(l) || !l.length) return
      R.live[c.id] = [...l, ...R.live[c.id].filter(e => e.t > l[l.length - 1].t)]
      if (R.cur === r.id) paintLive()
    })
  }
}

// Only what is different is drawn again: every block keeps its own element
function paintTalk() {
  const box = $('#room-list'), r = curRoom(), list = (r && R.entries[r.id]) || []
  if (!box || !r) return
  R.blocks = talkOf(list)
  const html = R.blocks.length ? R.blocks.map(b => blockHtml(b, r)) : [emptyHtml(r)]
  while (box.children.length > html.length) box.lastChild.remove()
  html.forEach((h, i) => setHtml(box.children[i] || box.appendChild(document.createElement('div')), h))
  tickRoom()
}
// Work that is going on: a block for every bee that was asked, below what was said; what Queen handed out shows in the lines of her list
function paintLive() {
  const r = curRoom(), box = $('#room-list'), live = $('#room-live')
  if (!r || !box || !live) return
  const on = new Set()
  ;(R.blocks || []).forEach((b, i) => {
    const wait = (b.parts || []).flatMap(p => p.tasks || []).filter(t => !t.done && !t.off)
    if (!wait.length) return
    if (box.children[i]) morph(box.children[i], blockHtml(b, r))
    for (const t of wait) if (t.e.kind === 'squad') ((squadRun(r, t.e.flow) || {}).steps || []).forEach(s => on.add(s.id)); else if (r.pending.some(p => p.id === t.e.to)) { on.add(t.e.to); const s = seatHere(r, t.e.to); if (s && (s.ctx || {}).why === 'queen') on.add(s.id) }
  })
  catchUp(r)
  const last = ((R.blocks || []).filter(b => b.k === 'me').pop() || { e: {} }).e.t
  const seats = seatsHere(r).filter(c => !on.has(c.id) && atIt(c)).sort((x, y) => (x.runStart || Infinity) - (y.runStart || Infinity)), home = roomBusy(r).filter(a => !a.bee && !on.has(a.id))
  const html = [...(r.status === 'running' ? [`<div class="rm rm-think"><span class="av">${queenSvg(28, 'happy', 'running')}</span><span class="tw">Queen is thinking…</span></div>`] : r.routing ? ['<div class="rm rm-think"><span class="av"></span><span class="tw">Picking who this is for…</span></div>'] : []),
    ...seats.map(c => [c.id, liveHtml(c, r, last)]), ...home.map(a => `<div class="rm rm-think"><span class="av">${beeFace(a, 28)}</span><span class="tw">${esc(a.name)} is working…</span></div>`)]
  const tl = $('#room-tl'), stick = nearEnd(tl)
  const had = new Map([...live.children].map(n => [n._k, n]))
  html.forEach((x, i) => {
    const [k, h] = Array.isArray(x) ? x : ['-' + i, x], n = had.get(k) || Object.assign(document.createElement('div'), { _k: k }), steps = n.querySelector('.stps'), end = !steps || steps.scrollHeight - steps.scrollTop - steps.clientHeight < 30
    had.delete(k)
    if (live.children[i] !== n) live.insertBefore(n, live.children[i] || null)
    morph(n, h)
    const now = n.querySelector('.stps'); if (now && end) now.scrollTop = now.scrollHeight          // the newest step stays in sight, unless the user reads further up
  })
  for (const n of had.values()) n.remove()
  tickRoom()
  if (stick) tl.scrollTop = tl.scrollHeight
}
// The seconds run on without drawing anything again
function tickRoom() { document.querySelectorAll('#room [data-since]').forEach(n => { const t = fmtDur(Math.max(1000, Date.now() - +n.dataset.since)); if (n.textContent !== t) n.textContent = t }) }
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
function jumpTo(t) {
  const n = document.querySelector(`#room-list [data-ts~="${t}"]`)
  if (!n) return toast('That message is further up than what is shown')
  n.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.classList.remove('hit'); void n.offsetWidth; n.classList.add('hit')
}
const saidAt = (t, who) => (R.entries[R.cur] || []).find(e => e.t === +t && e.who === who)

// ───────── Its head, its message box, and what waits for an OK ─────────
function buildRoom() {
  $('#room').innerHTML = `<div class="room-main">
  <div class="room-head"><span id="room-bee"></span><div class="grow"><b class="ell" id="room-name"></b><div class="sub ell" id="room-sub"></div></div><div id="room-bees"></div>
    <button class="ib" data-act="room-side" id="room-sidebtn" title="Who is in it">${ICON.users}</button><button class="ib" data-act="room-more" title="More">${ICON.more}</button><button class="ib" data-act="room-wide" id="room-widebtn"></button><button class="ib" data-act="room-toggle" title="Close ⌘J">${ICON.x}</button></div>
  <div class="room-tl" id="room-tl"><div id="room-list"></div><div id="room-live"></div></div>
  <div id="room-cards"></div>
  <div class="room-compose"><div id="room-at" hidden></div><div id="room-stickers" hidden>${stickersHtml()}</div><div id="room-re" hidden></div><div id="room-atts" hidden></div><textarea id="room-input" rows="1" spellcheck="false"></textarea>
    <div class="row"><button class="ib" data-act="room-attach" title="Attach files">${ICON.plus}</button><button class="ib" data-act="room-mention" title="Mention a bee">${ICON.at}</button><button class="ib" id="room-stick" data-act="room-stickers" title="Stickers">${ICON.smile}</button><span class="grow"></span><button id="room-who" data-act="room-replies" title="Who answers a message that names nobody"></button><button id="room-send"></button></div></div></div>
  <aside id="room-side"></aside>`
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
    if (e.key === 'Escape' && R.re) { e.stopPropagation(); return replyTo(null) }
    if (e.key === 'Enter' && onEnter(e, S.settings.enterLine)) sendRoom()
  })
  input.addEventListener('paste', e => {
    const d = e.clipboardData, fs = [...(d ? d.files : [])], text = d ? d.getData('text/plain') : ''
    if (fs.length) { e.preventDefault(); return roomFiles(fs) }
    if (text.length > 6000 || text.split('\n').length > 100) { e.preventDefault(); roomFiles([new File([text], 'pasted.txt', { type: 'text/plain' })]); toast('Long text: attached as a file') }
  })
  const main = $('.room-main'), comp = $('.room-compose'), files = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files')
  main.addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); comp.classList.add('drop') } })
  main.addEventListener('dragleave', e => { if (!main.contains(e.relatedTarget)) comp.classList.remove('drop') })
  main.addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); comp.classList.remove('drop'); roomFiles([...e.dataTransfer.files]) })
  $('#room-send').addEventListener('click', e => (e.currentTarget.classList.contains('stop') ? ACT['room-stop']() : sendRoom()))
  comp.addEventListener('mousedown', e => { if (!e.target.closest('button, textarea, #room-at, #room-stickers, #room-atts, #room-re')) { e.preventDefault(); input.focus() } })
  input.addEventListener('focus', () => { $('#room-stickers').hidden = true })
  // who reads the last words keeps seeing them when the window gets narrower, or the message box taller
  const tl = $('#room-tl'); let end = true
  tl.addEventListener('scroll', () => { end = nearEnd(tl) }, { passive: true })
  new ResizeObserver(() => { if (end) tl.scrollTop = tl.scrollHeight }).observe(tl)
  growRoom()
}
function growRoom() {
  const input = $('#room-input')
  if (R.cur) input.value.trim() ? keep('text:room:' + R.cur, input.value) : dropText('room:' + R.cur)          // each group keeps what was being written to it
  input.style.height = 'auto'; input.style.height = Math.min(200, input.scrollHeight) + 'px'; input.style.overflowY = input.scrollHeight > 200 ? 'auto' : 'hidden'
  roomSendBtn(); paintWho()
}
const roomAtWork = r => !!r && (r.status === 'running' || r.pending.length > 0 || roomBusy(r).length > 0 || seatsHere(r).some(c => atIt(c) && c.status !== 'sleeping') || !!r.routing || (r.squads || []).length > 0)
// As in a bee's chat: it sends, and stops the work while there is nothing to send
function roomSendBtn() {
  const b = $('#room-send'), text = $('#room-input').value.trim() || R.att.length, stop = !text && roomAtWork(curRoom())
  b.classList.toggle('stop', stop); b.disabled = !text && !stop; b.title = stop ? 'Stop everyone in this group' : 'Send'
  setHtml(b, stop ? ICON.stop : ICON.send)
}
async function sendRoom() {
  const input = $('#room-input'), text = input.value.trim(), id = R.cur, re = R.re
  if ((!text && !R.att.length && !adding.n) || !id || sendRoom.busy) return
  sendRoom.busy = true
  await adding.done                                      // files that are still being read go with it
  const att = [...partsOf(id).att]
  const ok = await call('roomSend', id, text, { re: re && { t: re.t, who: re.who }, att: att.map(f => f.path) })
  sendRoom.busy = false
  if (!ok) return
  dropText('room:' + id)
  const p = partsOf(id); p.att = p.att.filter(f => !att.includes(f)); if (p.re === re) p.re = null
  if (R.cur === id) { if (input.value.trim() === text) input.value = ''; $('#room-at').hidden = true; replyTo(p.re); paintAtts(); growRoom() }
}
// Words put where the cursor is, as if they were typed
function typeRoom(text) {
  const input = $('#room-input'), at = input.selectionStart, before = input.value.slice(0, at)
  input.focus(); input.setRangeText((before && !/\s$/.test(before) && text[0] === '@' ? ' ' : '') + text, at, input.selectionEnd, 'end')
  growRoom(); updAt()
}
// ── What goes with a message ──
function replyTo(e) {
  R.re = e; const box = $('#room-re')
  box.hidden = !e
  setHtml(box, e ? `${ICON.undo}<span class="ell">Reply to <b>${esc(e.name || 'You')}</b> ${esc(String(e.text || (e.sticker ? 'a sticker' : '')).replace(/[*`#]/g, '').slice(0, 200))}</span><button class="ib" data-act="room-re-off" title="No reply, a new message">${ICON.x}</button>` : '')
  paintWho()
  if (e) $('#room-input').focus()
}
function paintAtts() {
  const box = $('#room-atts')
  box.hidden = !R.att.length
  setHtml(box, R.att.map((f, i) => `<span class="ra" title="${esc(f.name)}">${isPic(f.path) ? `<img src="${esc(fileUrl(f.path))}" alt="">` : ICON.doc}<span class="ell">${esc(f.name)}</span><button data-act="room-unattach" data-i="${i}" title="Remove">${ICON.x}</button></span>`).join(''))
  roomSendBtn()
}
const b64of = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s) }
// What goes with the next message of a group, kept while another group is open
const partsOf = id => (id === R.cur ? R : (R.kept[id] = R.kept[id] || { re: null, att: [] }))
const ATT_MAX = 10                                       // as roomSend takes
function addAtt(id, got) {
  const p = partsOf(id), room = ATT_MAX - p.att.length
  if (got.length > room) toast(`A message takes up to ${ATT_MAX} files`, 'err')
  p.att.push(...got.slice(0, Math.max(0, room)))
  if (R.cur === id) paintAtts()
}
const adding = { done: Promise.resolve(), n: 0 }         // files being read, one batch after the other
function roomFiles(list) {
  const id = R.cur, files = [...list]
  adding.n++
  return (adding.done = adding.done.then(async () => {
    for (const f of files) {
      if (partsOf(id).att.length >= ATT_MAX) { toast(`A message takes up to ${ATT_MAX} files`, 'err'); break }
      if (f.size > 50 * 1024 * 1024) { toast(`${f.name} is over 50MB, not added`, 'err'); continue }
      let data
      try { data = b64of(await f.arrayBuffer()) } catch { toast(`${f.name} could not be read. A folder cannot be attached`, 'err'); continue }
      const got = await call('roomAttach', id, f.name || 'pasted.png', data)
      if (got) addAtt(id, [got])
    }
  }).catch(() => {}).then(() => { adding.n--; if (R.open && R.cur === id) $('#room-input').focus() }))
}
async function pickRoomFiles() { const id = R.cur, got = await call('roomPick', id); if (Array.isArray(got)) addAtt(id, got); $('#room-input').focus() }
// Who is going to answer: the ones the draft names, else the one it is a reply to, else what the group is set to
const replyName = r => { const m = replyOf1(r); return m === 'all' ? 'Everyone' : m === 'at' ? 'Only who I @' : m ? byId(m).name : r.queen ? 'Queen' : 'Whoever it is for' }
function namedIn(text, r) {
  const names = roomNames(r).filter(n => n !== 'Queen' || r.queen), hit = new Set()
  atHtml(esc(text), names).replace(/<span class="at">@([^<]+)<\/span>/g, (_, n) => hit.add(names.find(x => x.toLowerCase() === n.toLowerCase()) || n))
  if (!hit.size) {                                       // "Wasabi, send me the report" is for Wasabi, with or without the @ (parseMentions in queen.js)
    const s = text.trim(), b = roomBees(r).filter(a => s.toLowerCase().startsWith(a.name.toLowerCase()) && /^[\s,，:：、]+\S/.test(s.slice(a.name.length))).sort((x, y) => y.name.length - x.name.length)[0]
    if (b) hit.add(esc(b.name))
  }
  return [...new Set([...hit].map(n => (/^(all|everyone)$/.test(n) ? 'Everyone' : n)))]
}
function paintWho() {
  const r = curRoom(), b = $('#room-who')
  if (!r || !b) return
  const bees = roomBees(r), named = namedIn($('#room-input').value, r), back = !named.length && R.re && (R.re.who === 'queen' ? 'Queen' : bees.some(a => a.id === R.re.who) && R.re.name)
  b.hidden = queens(r) || (bees.length < 2 && !r.queen)
  setHtml(b, `<span class="ell">${named.length || back ? 'To' : 'Replies:'} ${named.length ? named.map(n => (n === 'Everyone' ? 'everyone' : n)).join(', ') : esc(back || replyName(r))}</span>${ICON.caret}`)
  b.classList.toggle('set', !!(named.length || back))
}
function whoMenu(e) {
  const r = curRoom(), set = m => call('roomReply', r.id, m), on = m => (replyOf1(r) === m ? ICON.check : '')
  showCtx(e, [{ head: 'Who answers a message that names nobody' }, { label: r.queen ? 'Queen, who hands it on' : 'Whoever it is for', icon: on(''), run: () => set('') }, { label: 'Everyone at once', icon: on('all'), run: () => set('all') }, { label: 'Only who I @', icon: on('at'), run: () => set('at') }, '-', ...roomBees(r).map(a => ({ label: a.name, icon: on(a.id) || beeFace(a, 18), run: () => set(a.id) }))])
}
const replyOf1 = r => (['all', 'at'].includes(r.reply) || roomBees(r).some(a => a.id === r.reply) ? r.reply : '')
// How full a session is, once that is worth knowing: " · 42% full"
const ctxPct = c => (c && c.used && c.window ? Math.round(c.used / c.window * 100) : 0)
const ctxNote = (c, lead = '') => (ctxPct(c) >= 20 ? `${lead}${ctxPct(c)}% full` : '')
function roomLine(r, bees) {
  const busy = [...new Set(roomBusy(r).map(a => a.name))], pend = r.pending
  if (r.queen && !r.installed) return 'Queen needs an agent CLI installed'
  if (r.status === 'running') return 'Queen is thinking…'
  if (pend.length) return `Waiting for ${pend.map(p => p.name).join(', ')}`
  if ((r.squads || []).length) return `${r.squads.map(q => q.name).join(', ')} at work`
  if (busy.length) return `${busy.join(', ')} at work`
  return (queens(r) ? (bees.length ? `${COURT.queen.job} to ${bees.length === 1 ? 'your bee' : `all ${bees.length} bees`}` : 'No bees yet; she can hatch some') : plural(bees.length, 'bee') + (r.queen ? ', led by Queen' : '')) + ctxNote(r.context, ' · ')
}
// Who is in it: a few faces, each with what the bee is doing; the rest are behind a number
const beeHere = (r, a) => { const c = seatHere(r, a.id), run = (c && c.status === 'running') || (a.status === 'running' && a.ctx && a.ctx.room === r.id), wait = stateOf(c); return { c, run, wait, say: wait || (run ? 'Working' : '') } }
function facesHtml(r, bees) {
  const own = queens(r), n = R.wide ? 8 : 4, show = bees.length > n ? bees.slice(0, n - 1) : bees, task = id => (r.pending.find(p => p.id === id) || {}).task
  return show.map(a => { const h = beeHere(r, a), c = h.c && h.c.lastRunAt ? h.c : a; return `<button class="fc" data-act="chat" data-id="${c.id}" title="${esc(`${a.name} · ${h.say || STATUS[a.status] || a.status}${ctxNote(c.context, ' · ')}${task(a.id) ? '\n' + String(task(a.id)).slice(0, 200) : ''}`)}">${beeFace(a, 22)}${/^(Needs|Has)/.test(h.wait) ? '<i class="ask"></i>' : h.run ? '<i class="run"></i>' : ''}</button>` }).join('')
    + (bees.length > n ? `<button class="fc n" data-act="room-who" title="Everyone in it">+${bees.length - show.length}</button>` : '')
    + (own ? (bees.length ? '' : '<button class="btn sm" data-act="hatch">New bee</button>') : `<button class="fc n" data-act="group-edit" title="Add or remove bees">${ICON.plus}</button>`)
}
// The column beside a group that fills the window: who is in it, on which CLI and model, and how each is doing
function sideHtml(r, bees) {
  const row = a => { const h = beeHere(r, a), e = eng(a.engine), c = h.c || a, tone = /^(Needs|Has)/.test(h.wait) ? 'ask' : h.run ? 'run' : ''
    return `<div class="mb"><button class="main" data-act="chat" data-id="${esc(h.c && h.c.lastRunAt ? h.c.id : a.id)}" title="Open ${esc(a.name)}'s side of it"><span class="fi">${beeFace(a, 26)}${tone ? `<i class="${tone}"></i>` : ''}</span><span class="tx"><b class="ell">${esc(a.name)}</b><span>${h.say ? '' : engineIcon(e.id ? e : { id: a.engine, label: a.engine }, 12)}<span class="ell">${esc(h.say || [e.label || a.engine, c.model && modelName(e, c.model)].filter(Boolean).join(' · '))}</span></span></span></button><button class="ib" data-act="room-name" data-n="${esc(a.name)}" title="Mention ${esc(a.name)}">${ICON.at}</button></div>` }
  const files = (R.entries[r.id] || []).flatMap(e => e.att || []).reverse().slice(0, 12), sqs = r.queen ? squadList().filter(s => s.team.every(m => bees.includes(m))) : []
  return (r.queen ? sec('Lead', `<div class="mb"><div class="main"><span class="fi">${queenSvg(26)}</span><span class="tx"><b>Queen</b><span class="ell">${r.status === 'running' ? 'Thinking' : esc(r.engine ? eng(r.engine).label || r.engine : 'Automatic')}</span></span></div><button class="ib" data-act="group-edit" title="Settings">${ICON.gear}</button></div>`) : '')
    + sec(`Members <span class="cnt">${bees.length}</span>`, bees.map(row).join('') || '<div class="mute pad">No bees yet</div>', queens(r) ? '' : `<button class="btn sm icon ghost" data-act="group-edit" title="Add or remove bees">${ICON.plus}</button>`)
    + (sqs.length ? sec('Squads', sqs.map(s => prow(ICON.hive, esc(s.name), esc(s.team.map(m => m.name).join(' → ')), `data-act="room-name" data-n="${esc(s.name.replace(/\s+/g, '-'))}" title="Hand a job to ${esc(s.name)}"`)).join('')) : '')
    + (files.length ? sec('Files', files.map(f => prow(isPic(f.path) ? ICON.image : ICON.doc, esc(f.name), '', `data-act="room-file" data-p="${esc(f.path)}" title="${esc(f.name)}"`)).join('')) : '')
}
const askActs = (attrs, yes, no) => `<div class="acts"><button class="btn sm primary" ${attrs} data-ok="1">${yes}</button><button class="btn sm" ${attrs}>${no}</button></div>`
function roomAskHtml(r, k) {
  const d = k.data, attrs = `data-act="room-ask" data-id="${k.id}"`
  if (k.kind === 'plan') return `<div class="ask-card"><div class="ttl">Queen's plan</div>${d.note ? `<div class="kv">${esc(d.note)}</div>` : ''}<div class="plan">${d.steps.map(s => { const a = roomBees(r).find(x => x.name.toLowerCase() === s.bee.toLowerCase()); return `<div><span class="fi">${a ? beeFace(a, 20) : ICON.hive}</span><b>${esc(s.bee)}</b><span>${esc(s.task)}</span></div>` }).join('')}</div>${askActs(attrs, 'Approve', 'Decline')}</div>`
  return `<div class="ask-card"><div class="ttl">Queen wants to hatch ${esc(d.name)}</div><div class="kv">${[eng(d.engine).label, tilde(d.workspace, S.home), d.isolate && 'Own branch', 'Allow all'].filter(Boolean).map(esc).join(' · ')}${d.why ? `<br>${esc(d.why)}` : ''}</div>${askActs(attrs, 'Approve', 'Decline')}</div>`
}
// Who is in it, in a column of its own; only where the group has the window to itself
function paintSide(r, bees = roomBees(r)) {
  const on = R.wide && R.side
  setHtml($('#room-side'), on ? sideHtml(r, bees) : '')
  $('#room').classList.toggle('with-side', on); $('#room-sidebtn').classList.toggle('on', R.side)
}
function renderRoomMeta() {
  renderRooms()
  const r = curRoom()
  if (!r || !$('#room-tl') || !R.open) return
  const bees = roomBees(r), tl = $('#room-tl'), stick = nearEnd(tl)
  setHtml($('#room-bee'), roomPic(r, true))
  $('#room-name').textContent = r.name; $('#room-name').title = queens(r) ? '' : 'Double-click to rename'
  $('#room-sub').textContent = roomLine(r, bees)
  $('#room-input').placeholder = r.queen && !replyOf1(r) ? 'Tell Queen what you want, @ for one bee' : 'Message the group, @ for one bee'
  setHtml($('#room-bees'), facesHtml(r, bees))
  paintSide(r, bees)
  setHtml($('#room-cards'), [...(r.asks || []).map(k => roomAskHtml(r, k)), ...[...seatsHere(r), ...bees.filter(a => a.ctx && a.ctx.room === r.id)].map(askCard)].join(''))
  roomSendBtn(); paintWho(); paintLive()
  if (stick) tl.scrollTop = tl.scrollHeight          // a question above the message box does not push the last words out of sight
}
if (typeof module !== 'undefined') module.exports = { talkOf, atHtml, spanOf }
